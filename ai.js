// AI and control helpers (split-file edition)
// Note: input.js defines cpuBuy/findFiringSolution too; these versions override them because ai.js loads after input.js.

function aiWrapX(x) {
  if (!worldWrap) return x;
  x = x % WIDTH;
  if (x < 0) x += WIDTH;
  return x;
}

// Signed shortest delta from -> to (wrap-aware)
function aiTorusDeltaX(fromX, toX) {
  let dx = toX - fromX;
  if (!worldWrap) return dx;
  if (dx > WIDTH / 2) dx -= WIDTH;
  if (dx < -WIDTH / 2) dx += WIDTH;
  return dx;
}

function aiTorusDistX(a, b) {
  return Math.abs(aiTorusDeltaX(a, b));
}

function aiTorusDist(ax, ay, bx, by) {
  return Math.hypot(aiTorusDeltaX(ax, bx), by - ay);
}

// Wrap-safe, "best miss" firing solver.
// Returns { angle, power, miss } or null.
function findFiringSolution(p, targetX, targetY) {
  const dir = Math.sign(aiTorusDeltaX(p.x, targetX)) || 1;
  const dist = aiTorusDistX(p.x, targetX);
  const dy = targetY - p.y;

  // A small set of classic-ish arcs
  let angles = [25, 35, 45, 55, 65, 75];
  if (dist > WIDTH * 0.25 || dy < -80) angles = [35, 45, 55, 65, 75, 80];
  if (dir < 0) angles = angles.map(a => 180 - a);

  const maxSteps = worldWrap ? 520 : 260;
  const hitTol = 18;

  function evalShot(angleDeg, power) {
    const rad = angleDeg * (Math.PI / 180);
    const v = power / POWER_SCALAR;

    const barrelLen = 35;
    let ux = p.x + Math.cos(rad) * barrelLen;  // unwrapped X
    let y  = (p.y - 15) - Math.sin(rad) * barrelLen;

    let vx = Math.cos(rad) * v;
    let vy = -Math.sin(rad) * v;

    let bestMiss = Infinity;
    let hit = false;

    for (let s = 0; s < maxSteps; s++) {
      vy += gravityNow();
      vx += wind;

      ux += vx;
      y  += vy;

      const sx = worldWrap ? aiWrapX(ux) : ux;
      if (!worldWrap && (sx < 0 || sx >= WIDTH)) break;
      if (y > HEIGHT) break;

      const dx = aiTorusDistX(sx, targetX);
      const ddy = Math.abs(y - targetY);
      const miss = Math.hypot(dx, ddy);
      if (miss < bestMiss) bestMiss = miss;

      if (dx < hitTol && ddy < hitTol) { hit = true; break; }

      // Terrain collision
      if (y >= getTerrainHeight(sx)) break;
    }

    return { hit, miss: bestMiss, angle: angleDeg, power };
  }

  const step = (p.type >= 4) ? 6 : (p.type === 3 ? 8 : 10);
  let best = null;

  for (const a of angles) {
    for (let pw = 20; pw <= 100; pw += step) {
      const r = evalShot(a, pw);
      if (r.hit) return r;
      if (!best || r.miss < best.miss) best = r;
    }
  }

  if (!best) return null;

  // Refine power locally
  let refine = Math.max(2, Math.floor(step / 2));
  while (refine >= 1) {
    const p1 = Math.max(0, Math.min(100, best.power - refine));
    const p2 = Math.max(0, Math.min(100, best.power + refine));

    const r1 = evalShot(best.angle, p1);
    const r2 = evalShot(best.angle, p2);

    const pick = (r1.miss <= r2.miss) ? r1 : r2;
    if (pick.hit) return pick;
    if (pick.miss < best.miss) best = pick;

    refine = Math.floor(refine / 2);
  }

  // If hopeless, give up so cpuThink can fall back.
  return (best.miss < 220) ? best : null;
}

function chooseCpuWeapon(p, target, miss) {
  // Buried behavior: prioritize safe dig-out tools
  if (p.state === 'BURIED') {
    if ((p.inventory.riot || 0) > 0) return 'riot';
    if ((p.inventory.DIGGER || 0) > 0) return 'DIGGER';
    return 'MISSILE';
  }

  // Candidate weapons (weapons only, not items)
  const candidates = ['MISSILE'];
  for (const k of Object.keys(p.inventory)) {
    if (k === 'MISSILE') continue;
    if (!WEAPON_DEFS[k]) continue;
    if ((p.inventory[k] || 0) <= 0) continue;
    candidates.push(k);
  }

  if (candidates.length === 1) return 'MISSILE';

  const dist = aiTorusDistX(p.x, target.x);
  const tgtHp = target.health;
  const chaos = (p.type === 2) ? 18 : (p.type === 3 ? 10 : 6);

  let bestKey = 'MISSILE';
  let bestScore = -1e9;

  for (const k of candidates) {
    const def = WEAPON_DEFS[k];
    let score = 0;

    // Base: damage + some radius value when missing
    score += def.damage || 0;
    score += Math.min(def.radius || 0, 220) * Math.min(1, (miss || 120) / 110) * 0.35;

    // Prefer finishers
    if ((def.damage || 0) >= tgtHp) score += 90;

    // Avoid suiciding (big radius at close range)
    const danger = Math.max(0, (def.radius + 25) - dist);
    score -= danger * 3.2;

    // Utilities are situational (dirt becomes valuable once bury works)
    if (def.type === 'dirt') score += ((miss || 120) > 120 ? 10 : -25);
    if (k === 'riot') score += ((miss || 120) > 120 ? 20 : -15);
    if (k === 'DIGGER') score += ((miss || 120) > 120 ? 10 : -10);

    // Laser should feel like utility; don't spam it as a finisher
    if (k === 'LASER') score -= 15;

    // Big toys: higher difficulties use them a bit more
    if ((def.price || 0) >= 800) score += (p.type >= 3 ? 12 : -12);
    if ((def.price || 0) >= 2000) score += (p.type >= 4 ? 8 : -40);

    // Human-like imperfection
    score += (Math.random() - 0.5) * chaos;

    if (score > bestScore) {
      bestScore = score;
      bestKey = k;
    }
  }

  // Conservative bias so CPUs still sometimes stick to missile
  const conservative = (p.type === 2) ? 0.28 : (p.type === 3 ? 0.18 : 0.12);
  if (bestKey !== 'MISSILE' && Math.random() < conservative) return 'MISSILE';
  return bestKey;
}

// Level-scaled shopping override (input.js calls cpuBuy; ai.js loads after input.js so this wins)
function cpuBuy(p) {
  const rawBuy = (cost, action) => {
    // Mild hidden advantage (per your preference): higher levels get a small effective discount
    const mult = (p.type >= 4) ? 0.92 : (p.type === 3 ? 0.96 : 1.0);
    const effCost = Math.ceil(cost * mult);
    if (p.money >= effCost) {
      p.money -= effCost;
      action();
      return true;
    }
    return false;
  };

  const buyWeapon = (key, qty = 1) => {
    const def = WEAPON_DEFS[key];
    if (!def) return false;
    let ok = true;
    for (let i = 0; i < qty; i++) {
      ok = rawBuy(def.price, () => { p.inventory[key] = (p.inventory[key] || 0) + 1; });
      if (!ok) return false;
    }
    return true;
  };

  const buyItem = (key, qty = 1) => {
    const def = ITEM_DEFS[key];
    if (!def) return false;
    let ok = true;
    for (let i = 0; i < qty; i++) {
      ok = rawBuy(def.price, () => { p.inventory[key] = (p.inventory[key] || 0) + 1; });
      if (!ok) return false;
    }
    return true;
  };

  // Baselines
  if (p.inventory.PARACHUTE < 1) buyItem('PARACHUTE', 1);

  if (p.type === -1) {
    // Moron: random cheap stuff
    const wKeys = Object.keys(WEAPON_DEFS).filter(k => (WEAPON_DEFS[k].price || 0) > 0 && (WEAPON_DEFS[k].price || 0) <= p.money);
    for (let i = 0; i < 2 && wKeys.length; i++) {
      const w = wKeys[Math.floor(Math.random() * wKeys.length)];
      buyWeapon(w, 1);
    }
    return;
  }

  if (p.type === 1) {
    // Easy: light defense and some fuel
    if (p.fuel < 10) rawBuy(ITEM_DEFS.FUEL.price, () => { p.fuel += 20; });
    if (p.money > 800 && p.shield < 10) rawBuy(ITEM_DEFS.SHIELD.price, () => { p.shield += 50; });
    return;
  }

  if (p.type === 2) {
    // Medium: modest defense, 2 mids, occasional utility
    if (p.shield < 50) rawBuy(ITEM_DEFS.SHIELD.price, () => { p.shield += 50; });

    if (Math.random() < 0.35 && (p.inventory.riot || 0) < 1) buyWeapon('riot', 1);
    if (Math.random() < 0.25 && (p.inventory.DIRT || 0) < 1) buyWeapon('DIRT', 1);

    const mids = ['CLUSTER', 'ROLLER', 'LEAP', 'FUNKY', 'NAPALM', 'DIGGER'];
    let buys = 0;
    while (p.money > 350 && buys < 2) {
      const w = mids[Math.floor(Math.random() * mids.length)];
      if (WEAPON_DEFS[w] && rawBuy(WEAPON_DEFS[w].price, () => { p.inventory[w] = (p.inventory[w] || 0) + 1; })) buys++;
      else break;
    }
    return;
  }

  // Hard / Genius
  if (p.shield < 100) rawBuy(ITEM_DEFS.SHIELD.price, () => { p.shield += 50; });
  if (p.inventory.PARACHUTE < 2) buyItem('PARACHUTE', 1);
  if (p.fuel < 30) rawBuy(ITEM_DEFS.FUEL.price, () => { p.fuel += 20; });

  // Utilities: makes AI feel smart
  if ((p.inventory.riot || 0) < 1) buyWeapon('riot', 1);
  if ((p.inventory.DIGGER || 0) < 1) buyWeapon('DIGGER', 1);
  if ((p.inventory.DIRT || 0) < 1) buyWeapon('DIRT', 1);

  // One heavy if affordable
  const heavies = ['NUKE', 'DEATHS', 'MIRV'];
  const heavyPick = heavies[Math.floor(Math.random() * heavies.length)];
  if (p.money > 1100 && WEAPON_DEFS[heavyPick]) buyWeapon(heavyPick, 1);
  if (p.type >= 4 && p.money > 2400 && WEAPON_DEFS.MEGA_NUKE && Math.random() < 0.35) buyWeapon('MEGA_NUKE', 1);

  // Fillers: 1-3 mids
  const mids = ['CLUSTER', 'ROLLER', 'LEAP', 'FUNKY', 'NAPALM'];
  let buys = 0;
  while (p.money > 500 && buys < 3) {
    const w = mids[Math.floor(Math.random() * mids.length)];
    if (WEAPON_DEFS[w] && rawBuy(WEAPON_DEFS[w].price, () => { p.inventory[w] = (p.inventory[w] || 0) + 1; })) buys++;
    else break;
  }
}

function cpuThink(p, turnId) {
        showTurnMsg(`${p.name} Thinking...`, p.color);
        const thinkTime = (1500 + Math.random() * 500) / (gameSpeed === 32 ? 100 : gameSpeed); 

        setTimeout(() => {
            try {
                if(gameState !== 'IDLE' || turnId !== currentTurnId) return;

                // Campaign boss override AI.
                if (typeof campaignBossThink === 'function' && p && p.isBoss) {
                    try {
                        const act = campaignBossThink(p, turnId);
                        if (act) {
                            p.angle = act.angle;
                            p.power = act.power;
                            let w = act.weapon || 'MISSILE';
                            if (w !== 'MISSILE') {
                                if ((p.inventory[w] || 0) > 0) {
                                    p.inventory[w]--;
                                } else {
                                    w = 'MISSILE';
                                }
                            }
                            fireProjectile(p, w);
                            return;
                        }
                    } catch (_) { /* ignore */ }
                }

                if(isGodMode && (p.type === -1 || p.type === 1) && p.health < 15 && Math.random() > 0.9) {
                    selfDestruct();
                    return;
                }

                let possibleTargets = players.filter(pl => pl.alive && pl.id !== p.id);
                if(p.team !== 0) { 
                    possibleTargets = possibleTargets.filter(pl => pl.team !== p.team);
                }

                if(possibleTargets.length === 0) {
                     p.angle = 90; p.power = 100;
                     fireProjectile(p, 'MISSILE');
                     return;
                }

                let target;
                if (p.type >= 3) {
                    possibleTargets.sort((a, b) => {
                      const sa = a.health + aiTorusDistX(p.x, a.x) * 0.08;
                      const sb = b.health + aiTorusDistX(p.x, b.x) * 0.08;
                      return sa - sb;
                    });
                    target = possibleTargets[0];
                } else if (p.type === 2) {
                    // Medium targets closest (wrap-aware), but considers HP slightly
                    possibleTargets.sort((a, b) => (aiTorusDistX(a.x, p.x) - (a.health/2)) - (aiTorusDistX(b.x, p.x) - (b.health/2)));
                    target = possibleTargets[0];
                } else {
                    target = possibleTargets[Math.floor(Math.random() * possibleTargets.length)];
                }

                let aimAngle = 0;
                let power = 0;
                let miss = 140;

                // Advanced solver for Medium+
                if (p.type >= 2) { 
                    const sol = findFiringSolution(p, target.x, target.y);
                    if (sol) {
                        aimAngle = sol.angle;
                        power = sol.power;
                        miss = sol.miss || miss;

                        // Add "Human" Error based on difficulty
                        if (p.type === 2) {
                            aimAngle += (Math.random() - 0.5) * 10; 
                            power += (Math.random() - 0.5) * 16;
                            power += (wind * 200) * (Math.random() - 0.5);
                            miss += 40;
                        } else if (p.type === 3) {
                            aimAngle += (Math.random()-0.5)*4;
                            power += (Math.random()-0.5)*4;
                            miss += 18;
                        }
                    } else {
                         // Fallback if no solution found
                         const dir = Math.sign(aiTorusDeltaX(p.x, target.x)) || 1;
                         aimAngle = (dir > 0) ? 45 : 135;
                         power = Math.random() * 60 + 40;
                    }
                } else {
                    // Moron / Easy
                    const dir = Math.sign(aiTorusDeltaX(p.x, target.x)) || 1;
                    aimAngle = (dir > 0) ? (Math.random()*30) : (180 - Math.random()*30); 
                    if(Math.random() > 0.5) aimAngle = (dir > 0) ? (60 + Math.random()*20) : (100 + Math.random()*20);

                    const range = aiTorusDistX(p.x, target.x);
                    power = (Math.sqrt(range) * 3.2);

                    let err = 0; let windComp = 0;
                    if (p.type === -1) { aimAngle = Math.random() * 180; power = Math.random() * 100; } 
                    else if (p.type === 1) { err = 25; windComp = 0; } 

                    power += (wind * 100 * windComp);
                    power += (Math.random() - 0.5) * err;
                }

                p.angle = Math.floor((aimAngle + 360) % 360);
                p.power = Math.max(0, Math.min(100, Math.floor(power)));

                let wKey = 'MISSILE';
                if(p.type > 1) {
                    wKey = chooseCpuWeapon(p, target, miss);
                } else if (p.type === 1) {
                    // Easy sometimes uses a non-missile
                    const invKeys = Object.keys(p.inventory).filter(k => WEAPON_DEFS[k] && (p.inventory[k]||0) > 0 && k !== 'MISSILE');
                    if(invKeys.length > 0 && Math.random() > 0.75) wKey = invKeys[Math.floor(Math.random() * invKeys.length)];
                }

                if(wKey !== 'MISSILE') {
                  if((p.inventory[wKey]||0) <= 0) wKey = 'MISSILE';
                  else p.inventory[wKey]--;
                }
                p.selectedWeapon = wKey;

                updateUI();
                fireProjectile(p, wKey);
            } catch (err) {
                console.error("CPU Error:", err);
                p.angle = Math.random() * 180;
                p.power = 50;
                fireProjectile(p, 'MISSILE');
            }
        }, thinkTime);
    }



    // --- CONTROLS ---

    function startHold(action, val) {
        action(val); 
        if(holdInterval) clearInterval(holdInterval);
        holdInterval = setInterval(() => action(val), 50); 
    }
    function stopHold() { if(holdInterval) clearInterval(holdInterval); holdInterval = null; }

    function manualInput(type, val) {
        const p = players[currentPlayerIndex];
        if(!p || p.type !== 0 || gameState !== 'IDLE') return;
        val = parseInt(val); if(isNaN(val)) return;
        if(type === 'angle') p.angle = (val % 360);
        if(type === 'power') p.power = Math.max(0, Math.min(100, val));
        updateUI();
    }

    function toggleSpeed() {
        if(gameSpeed === 1) gameSpeed = 2; else if(gameSpeed === 2) gameSpeed = 4; else if(gameSpeed === 4) gameSpeed = 8; else if(gameSpeed === 8) gameSpeed = 32; else gameSpeed = 1;
        speedBtn.innerText = gameSpeed === 32 ? "MAX" : "SPD " + gameSpeed + "x";
        speedBtn.className = gameSpeed > 1 ? (gameSpeed > 4 ? (gameSpeed > 8 ? "smax" : "s8") : "s4") : "";
    }
    function toggleTracers() { 
        showTracers = !showTracers; 
        tracerBtn.className = showTracers ? "active" : ""; 
        tracerBtn.innerText = showTracers ? "TRAIL ON" : "TRAIL OFF";
        if(!showTracers) players.forEach(p => p.trails = []);
    }

    function startMove(dir) {
        const p = players[currentPlayerIndex];
        if(!p || p.type !== 0 || gameState !== 'IDLE') return;
        if (p.state === 'BURIED') return;
        p.movingDir = dir;
    }
    function stopMove() {
        const p = players[currentPlayerIndex];
        if(p) p.movingDir = 0;
    }

    function humanFire() {
        const p = players[currentPlayerIndex];
        if(p.type !== 0 || gameState !== 'IDLE') return;
        const key = p.selectedWeapon;
        if(key !== 'MISSILE') { if(p.inventory[key] <= 0) return; p.inventory[key]--; }
        updateWeaponDropdown();
        fireProjectile(p, key);
    }
    
    function selfDestruct() {
        const p = players[currentPlayerIndex];
        if(gameState !== 'IDLE') return;
        if (!p) return;
        if (p.type !== 0 && !isGodMode) return; // no CPU "give up" outside dev mode
        
        showTextEffect(p.x, p.y-60, "GOODBYE WORLD", "#f00", 120);
        setTimeout(() => {
            createExplosion(p.x, p.y, 'DEATHS', p.id);
            setTimeout(() => createExplosion(p.x, p.y, 'DEATHS', p.id), 200);
            p.health = 0; p.alive = false;
            if (!roundDeathOrder.includes(p.id)) {
                roundDeathOrder.push(p.id);
            }
            updateHUD();
            gameState = 'ANIMATING';
        }, 500);
    }

    
