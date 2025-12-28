// --- Gameplay balance helpers (local) ---
const BURY_THRESHOLD = 0.75;     // pixels of dirt over tank to count as buried
const UNBURY_MARGIN = 0.75;       // if terrain cleared to within this, pop to surface
const BURY_TUNNEL_FRAMES = 2;   // tiny grace so buried shots can detonate slightly forward

const BURY_SHALLOW_BLOCK = 3.0; // <= this depth means no tunneling (thin dirt should thunk)
function _wrapX(x) {
  if (!worldWrap) return x;
  x = x % WIDTH;
  if (x < 0) x += WIDTH;
  return x;
}
function _torusDeltaX(fromX, toX) {
  let dx = toX - fromX;
  if (!worldWrap) return dx;
  if (dx > WIDTH / 2) dx -= WIDTH;
  if (dx < -WIDTH / 2) dx += WIDTH;
  return dx;
}
function _torusDistX(a, b) { return Math.abs(_torusDeltaX(a, b)); }

function patchWeaponBalance() {
  if (typeof WEAPON_DEFS !== 'object' || !WEAPON_DEFS) return;

  // Dirt should be control, not damage.
  if (WEAPON_DEFS.DIRT) WEAPON_DEFS.DIRT.damage = 0;
  if (WEAPON_DEFS.MEGA_DIRT) WEAPON_DEFS.MEGA_DIRT.damage = 0;

  // Laser is a terrain cutter with low direct damage (handled in fireLaser).
  if (WEAPON_DEFS.LASER) {
    WEAPON_DEFS.LASER.damage = 15;
    WEAPON_DEFS.LASER.desc = "Terrain cutter (low direct damage).";
  }
}
patchWeaponBalance();


function fireProjectile(p, type) {
        playSound('fire');
        gameState = 'ANIMATING';
        document.getElementById('fireBtn').disabled = true;
        turnMsg.classList.remove('show-msg');

        const rad = p.angle * (Math.PI / 180);
        const barrelLen = 35;

        // Sample along the barrel to detect "thin dirt" covering the tank.
        // If ANY part of the barrel intersects terrain, the shot should collide and self-damage.
        const ox = p.x;
        const oy = (p.y - 15);

        const sampleDists = [6, 14, 22, barrelLen]; // includes muzzle
        let maxBarrelDepth = 0;
        let deepestPoint = null;

        for (const d of sampleDists) {
            const x = _wrapX(ox + Math.cos(rad) * d);
            const y = oy - Math.sin(rad) * d;
            const g = getTerrainHeight(x);
            const depth = (y - g); // >0 means "inside dirt" (y is below surface)
            if (depth > maxBarrelDepth) {
                maxBarrelDepth = depth;
                deepestPoint = { x, y };
            }
        }

        // Depth at the tank's position (used to keep "buried" consistent with physics).
        const tankGround = getTerrainHeight(p.x);
        const tankDepth = (p.y - tankGround);

        const isBlocked = (p.state === 'BURIED') || (maxBarrelDepth > BURY_THRESHOLD);

        // If blocked, spawn the projectile at the deepest barrel-intersection point (so it immediately hits dirt).
        // Otherwise, spawn at the muzzle.
        const muzzleX = _wrapX(ox + Math.cos(rad) * barrelLen);
        const muzzleY = oy - Math.sin(rad) * barrelLen;

        const sx = (isBlocked && deepestPoint) ? deepestPoint.x : muzzleX;
        const sy = (isBlocked && deepestPoint) ? deepestPoint.y : muzzleY;

        muzzleFlashes.push({x: sx, y: sy, life: 10, rad: rad});
        lastActionLocation = null;

        if (Math.random() > 0.6) {
            const quote = QUOTES.FIRE[Math.floor(Math.random() * QUOTES.FIRE.length)];
            showTextEffect(p.x, p.y - 50, quote, p.color, 180);
        }

        if (type === 'LASER') { fireLaser(p); return; }

        const v = p.power / POWER_SCALAR;

        // If the tank is buried, we always treat the shot as blocked by dirt.
        const effectiveDepth = Math.max(maxBarrelDepth, (p.state === 'BURIED' ? tankDepth : 0));

        // Allow "dig-out" technique only when truly deep, never for thin dirt.
        const terrainSafeFrames = (isBlocked && effectiveDepth > BURY_SHALLOW_BLOCK) ? BURY_TUNNEL_FRAMES : 0;

        projectiles.push({
            x: sx, y: sy,
            vx: Math.cos(rad) * v, vy: -Math.sin(rad) * v,
            owner: p.id, type: type,
            hasSplit: false, safeFrames: 10,
            terrainSafeFrames: terrainSafeFrames,
            bounces: type === 'LEAP' ? 3 : 0,
            trail: []
        });
    }

    function simulateTrajectory(p, steps=300) {
        const rad = p.angle * (Math.PI / 180);
        const v = p.power / POWER_SCALAR;
        const barrelLen = 35;
        let sx = p.x + Math.cos(rad) * barrelLen;
        let sy = (p.y - 15) - Math.sin(rad) * barrelLen;
        let vx = Math.cos(rad) * v;
        let vy = -Math.sin(rad) * v;
        
        const points = [];
        
        for(let i=0; i<steps; i++) { 
            vy += gravityNow();
            vx += wind;
            sx += vx;
            sy += vy;
            
            // --- FIX: Handle Wrapping in Simulation ---
            if (worldWrap) {
                if (sx < 0) { 
                    sx += WIDTH; 
                    points.push({gap: true}); // Mark a gap
                } else if (sx >= WIDTH) { 
                    sx -= WIDTH; 
                    points.push({gap: true}); // Mark a gap
                }
            } else {
                // If wrap is OFF, stop at walls
                if(sx < 0 || sx > WIDTH) break; 
            }
            
            if(sy > HEIGHT) break; // Bottom of world
            if(sy >= getTerrainHeight(sx)) break; // Hit ground
            
            points.push({x: sx, y: sy});
        }
        return points;
    }

    function fireLaser(p) {
        const rad = p.angle * (Math.PI / 180);
        const dx = Math.cos(rad); const dy = -Math.sin(rad);
        let cx = p.x + dx * 30; let cy = (p.y - 15) + dy * 30; let hit = false;
        let penetration = 150; 

        for(let i=0; i<WIDTH*2; i+=4) {
            cx += dx * 4; cy += dy * 4;
            if (worldWrap) { if(cx < 0) cx += WIDTH; if(cx >= WIDTH) cx -= WIDTH; }
            if(!worldWrap && (cx < 0 || cx > WIDTH || cy < 0 || cy > HEIGHT)) break;
            
            let hitTank = false;
            for(let tank of players) {
                if(!tank.alive || tank.id === p.id) continue;
                if(Math.hypot(tank.x-cx, (tank.y-10)-cy) < 15) {
                    applyDamage(tank, 15);
                    // Laser is utility: no AoE explosion damage on tank hit
                     
                    hitTank=true; break; 
                }
            }
            if(hitTank) { hit = true; break; }
            
            if(cy >= getTerrainHeight(cx)) {
                const center = Math.floor(cx);
                // Reduced Laser Width
                for(let k = center - 1; k <= center + 1; k++) {
                    if(worldWrap) { const kk = ((k%WIDTH)+WIDTH)%WIDTH; terrain[kk] += 5; } else { if(k>=0 && k<WIDTH) terrain[k] += 5; } 
                }
                for(let s=0; s<6; s++) particles.push({x:cx, y:cy, vx:(Math.random()-0.5)*6, vy:(Math.random()-0.5)*6, life:0.4, color:'#f44'});
                penetration -= 5;
                if(penetration <= 0) { hit = true; break; }
            }
        }
        lasers.push({ x1: p.x + dx*30, y1: (p.y-15)+dy*30, x2: cx, y2: cy, color: p.color, alpha: 1.0 });
    }
    
    function addTrail(ownerId, path) {
        if(!showTracers) return;
        const p = players.find(pl => pl.id === ownerId);
        if(p) {
            p.trails.push({path: [...path], color: p.color});
            if(p.trails.length > 2) p.trails.shift();
        }
    }

    function movePlayer(id, targetX, targetY) {
        const p = players.find(pl => pl.id === id);
        if(p && p.alive) {
            let bestY = targetY;
            const ground = getTerrainHeight(targetX);
            if(bestY > ground) bestY = ground;
            p.x = targetX;
            p.y = bestY;
            p.vx = 0; p.vy = 0;
            playSound('teleport');
            showTextEffect(p.x, p.y - 60, "TELEPORTED", "#0ff", 120);
            for(let i=0; i<30; i++) {
                particles.push({
                    x: p.x, y: p.y - 10,
                    vx: (Math.random()-0.5)*5, vy: (Math.random()-0.5)*5,
                    life: 1.0, color: '#0ff'
                });
            }
        }
    }

    // --- PHYSICS ---

    function update() {
        if(gameState === 'SETUP' || gameState === 'SHOP') return;
        
        isTerrainSettling = false; 

        // --- 0. SAFETY CHECK (NaN Killer) ---
        players.forEach(p => {
            if(!p.alive) return;
            if(!Number.isFinite(p.x) || !Number.isFinite(p.y)) {
                console.warn("NaN detected on player " + p.name + ". Resetting.");
                p.x = Math.max(10, Math.min(WIDTH-10, isNaN(p.x) ? WIDTH/2 : p.x));
                const ground = getTerrainHeight(p.x);

                // BURIED handling: stay put until terrain is cleared.
                if (p.state === 'BURIED') {
                    const depth = p.y - ground;
                    if (depth <= UNBURY_MARGIN) {
                        p.y = ground; p.vy = 0; p.state = 'IDLE';
                    } else if (p.y < ground) {
                        p.state = 'FALLING';
                    } else {
                        p.movingDir = 0;
                        p.vx = 0; p.vy = 0;
                    }
                }
                if(isNaN(ground)) {
                    terrain[Math.floor(p.x)] = HEIGHT - 200;
                    p.y = HEIGHT - 200;
                } else {
                    p.y = ground;
                }
                p.vy = 0;
                p.state = 'IDLE';
            }
        });

        // --- 1. TERRAIN PHYSICS FIRST ---
        for(let k=0; k<8; k++) { 
            let stable = true;
            for(let x=1; x<WIDTH-1; x++) {
                if(isNaN(terrain[x])) terrain[x] = HEIGHT - 100;
                if(terrain[x] < terrain[x+1] - 4) { 
                    terrain[x] += 1; terrain[x+1] -= 1; 
                    stable = false; isTerrainSettling = true; 
                }
                if(terrain[x] < terrain[x-1] - 4) { 
                    terrain[x] += 1; terrain[x-1] -= 1; 
                    stable = false; isTerrainSettling = true; 
                }
            }
            if(stable) break;
        }

        // --- TIMER LOGIC ---
        if(gameState === 'IDLE' && timeLeft > 0) {
            timeLeft -= 1/60; 
            if(timeLeft <= 0) { timeLeft = 0; forceEndTurn(); }
            if(timerDisplay) {
                timerDisplay.innerText = Math.ceil(timeLeft);
                if(timeLeft <= 5) timerDisplay.classList.add('low');
                else timerDisplay.classList.remove('low');
            }
        }
        if(shakeTimer > 0) shakeTimer--;

        // --- WEATHER LOGIC ---
        if(currentEnv.weather === 'RAIN') {
            // Spawn Rain
            for(let i=0; i<5; i++) {
                rainParticles.push({
                    x: Math.random() * WIDTH,
                    y: -10,
                    vx: 2 + wind * 10,
                    vy: 10 + Math.random() * 5,
                    len: 10 + Math.random() * 10
                });
            }
            // Lightning
            if(lightningTimer > 0) lightningTimer--;
            else if(Math.random() < 0.005) lightningTimer = 10;
        } else if (currentEnv.weather === 'SNOW') {
             for(let i=0; i<2; i++) { // Fewer particles than rain
                rainParticles.push({
                    x: Math.random() * WIDTH,
                    y: -10,
                    vx: wind * 5 + (Math.random()-0.5)*2,
                    vy: 1 + Math.random() * 2, // Slower
                    type: 'snow',
                    life: 200
                });
            }
        }
        
        // Move Rain/Snow
        for(let i=rainParticles.length-1; i>=0; i--) {
            let r = rainParticles[i];
            r.x += r.vx; r.y += r.vy; 
            if(r.type === 'snow') r.x += Math.sin(r.y * 0.05) * 0.5; // Flutter
            if(r.y > HEIGHT) rainParticles.splice(i, 1);
        }

        // --- CAMERA LOGIC ---
        let targetFound = false;
        if (projectiles.length > 0) { actionCamTarget = {x: projectiles[0].x, y: projectiles[0].y}; targetFound = true; } 
        else if (explosions.length > 0) { actionCamTarget = {x: explosions[0].x, y: explosions[0].y}; targetFound = true; } 
        else if (damageHighlight && damageHighlight.timer > 0) { actionCamTarget = {x: damageHighlight.x, y: damageHighlight.y}; damageHighlight.timer--; targetFound = true; }
        
        if (!targetFound) {
            if (lastActionLocation) actionCamTarget = lastActionLocation;
            else if (players[currentPlayerIndex]) actionCamTarget = {x: players[currentPlayerIndex].x, y: players[currentPlayerIndex].y};
        }

        // --- PLAYER MOVEMENT ---
        const activeP = players[currentPlayerIndex];
        if (activeP && activeP.movingDir !== 0 && activeP.type === 0 && gameState === 'IDLE' && activeP.state !== 'BURIED') {
             if (activeP.fuel > 0) {
                 let nextX = activeP.x + activeP.movingDir;
                 if(worldWrap) { if(nextX < 0) nextX += WIDTH; if(nextX >= WIDTH) nextX -= WIDTH; }
                 
                 if(worldWrap || (nextX >= 0 && nextX < WIDTH)) {
                     let nextY = getTerrainHeight(nextX);
                     if(Math.abs(nextY - activeP.y) < 10) {
                         // Check for tank collision
                         let blocked = false;
                         for(let other of players) {
                             if(other.alive && other.id !== activeP.id && Math.abs(nextX - other.x) < 15 && Math.abs(nextY - other.y) < 15) {
                                 blocked = true; break;
                             }
                         }
                         if(!blocked) {
                             activeP.x = nextX;
                             activeP.y = nextY;
                             activeP.fuel -= 0.1; 
                             if(activeP.fuel < 0) activeP.fuel = 0;
                             updateUI();
                             if (Math.random() > 0.8) playSound('move');
                         }
                     }
                 }
             }
        }

        // --- PARTICLES & CLOUDS ---
        for(let i=shootingStars.length-1; i>=0; i--) { let s = shootingStars[i]; s.x += s.vx; s.y += s.vy; s.life--; if(s.life <= 0) shootingStars.splice(i, 1); }
        if(Math.random() < 0.005) shootingStars.push({ x: Math.random() * WIDTH, y: Math.random() * (HEIGHT/2), vx: (Math.random()-0.5)*15, vy: 2 + Math.random()*5, life: 30 + Math.random()*20 });

        for(let n=napalmParticles.length-1; n>=0; n--) {
            let p = napalmParticles[n];
            p.vy += 0.2; p.x += p.vx; p.y += p.vy; p.life -= 4; 
            const ground = getTerrainHeight(p.x);
            if(p.y >= ground) {
                p.y = ground; p.vy = 0;
                let leftY = getTerrainHeight(p.x - 2); let rightY = getTerrainHeight(p.x + 2);
                if (leftY > ground && rightY > ground) p.vx *= 0.5; else if (leftY > ground) p.vx -= 0.5; else if (rightY > ground) p.vx += 0.5; else p.vx *= 0.5; 
                p.vx *= 0.8; 
                for(let tank of players) {
                    if(!tank.alive) continue;
                    if(Math.abs(p.x - tank.x) < 10 && Math.abs(p.y - tank.y) < 10) { applyDamage(tank, 1); p.life = 0; break; }
                }
            }
            if(p.life <= 0 || p.y > HEIGHT) napalmParticles.splice(n, 1);
        }

        // --- 2. PLAYER PHYSICS (VELCRO LOGIC) ---
        players.forEach(p => {
            const ground = getTerrainHeight(p.x);
            
            // CRUSH LOGIC
            players.forEach(other => {
                if (p.id !== other.id && other.alive) {
                    if (Math.abs(p.x - other.x) < 20 && Math.abs(p.y - other.y) < 20) {
                        if (p.y < other.y) {
                            p.y = other.y - 20; 
                            if (p.state === 'FALLING') {
                                const crushDmg = Math.floor(p.vy * 10);
                                if (crushDmg > 0) {
                                    applyDamage(other, crushDmg);
                                    showTextEffect(other.x, other.y-40, `CRUSHED -${crushDmg}`, "#f00", 120);
                                    p.vy = -3; 
                                    p.vx = (Math.random() > 0.5 ? 2 : -2);
                                }
                            } else {
                                p.x += (Math.random() - 0.5) * 2;
                            }
                        }
                    }
                }
            });


// BURIED handling: do not auto-rise; only unbury when terrain clears, or fall if opened below.
if (p.state === 'BURIED') {
    const depth = p.y - ground;
    if (p.y < ground - 1) {
        p.state = 'FALLING';
    } else if (depth <= UNBURY_MARGIN) {
        p.y = ground; p.vy = 0; p.state = 'IDLE';
    } else {
        p.movingDir = 0;
        p.vx = 0; p.vy = 0;
    }
}

            if(p.state === 'IDLE' || p.state === 'FALLING') {
                const diff = p.y - ground;
                
                // SNAP LOGIC: Only snap if close AND moving slow (vy <= 3)
                if (diff >= -4 && diff <= BURY_THRESHOLD && p.vy <= 3) {
                    p.y = ground; p.vy = 0; p.state = 'IDLE';
                } 
                else if (p.y < ground) {
                    p.state = 'FALLING'; 
                    p.vy += gravityNow(); 
                    p.y += p.vy; 
                    p.x += p.vx || 0; 
                    p.vx *= 0.9; 
                    
                    if(p.y >= ground) {
                        // IMPACT LOGIC
                        if (p.alive && p.vy > 3) {
                            if (p.inventory.PARACHUTE > 0) {
                                p.inventory.PARACHUTE--;
                                //showTextEffect(p.x, p.y - 40, `CHUTE USED (${p.inventory.PARACHUTE})`, "#fff", 120);
                            } else {
                                const dmg = Math.floor(p.vy * 5); 
                                applyDamage(p, dmg); 
                                showTextEffect(p.x, p.y - 40, `-${dmg} (Fall)`, "#f44", 120);
                            }
                        }
                        p.y = ground; p.vy = 0; p.state = 'IDLE';
                    }
                } else if (p.y > ground) {
                    const depth = p.y - ground;
                    if (depth > BURY_THRESHOLD) {

                        if (p.state !== 'BURIED') {
                            p.state = 'BURIED';
                            p.movingDir = 0;
                            p.vx = 0; p.vy = 0;
                            showTextEffect(p.x, p.y - 60, "BURIED!", "#fb4", 120);
                        } else {
                            p.movingDir = 0;
                            p.vx = 0; p.vy = 0;
                        }
                                        } else {
                        // Very small overlap: allow a tiny snap (numeric drift only).
                        p.y = ground; p.vy = 0; p.state = 'IDLE';
                    }
                }
            }
            
            // Fall out of world
            if (p.y > HEIGHT + 50) {
                if (p.alive) {
                    p.alive = false; p.health = 0;
                    if (!roundDeathOrder.includes(p.id)) roundDeathOrder.push(p.id);
                    showTextEffect(p.x, HEIGHT-100, "FELL OUT", "#f44", 150);
                }
                p.state = 'IDLE'; updateHUD();
            }
        });

        // --- 3. PROJECTILES ---
        for(let i=projectiles.length-1; i>=0; i--) {
            let p = projectiles[i];
            for(let step=0; step<gameSpeed; step++) {
                if(showTracers && step===0 && Math.floor(p.x)%4===0) p.trail.push({x:p.x, y:p.y});

                if(p.type === 'DIGGER' && p.digging) {
                    p.y += 2; p.life--; modTerrain(p.x, 10, 1);
                    if (!p.wobblePhase) p.wobblePhase = Math.random() * Math.PI * 2;
                    p.wobblePhase += 0.2;
                    p.x += Math.sin(p.wobblePhase) * 2 + (Math.random() - 0.5) * 2;
                    if(worldWrap) { if(p.x < 0) p.x += WIDTH; if(p.x >= WIDTH) p.x -= WIDTH; }
                    else { if(p.x < 0) p.x = 0; if(p.x >= WIDTH) p.x = WIDTH-1; }
                    particles.push({x:p.x, y:p.y, vx:(Math.random()-0.5)*5, vy:-2, life:0.5, color:'#864'});
                    if(p.y > HEIGHT || p.life <= 0) { addTrail(p.owner, p.trail); projectiles.splice(i, 1); break; }
                    continue;
                }
                if(p.type === 'ROLLER' && p.rolling) {
                    p.x += p.vx; 
                    if(worldWrap) { if(p.x < 0) p.x += WIDTH; if(p.x >= WIDTH) p.x -= WIDTH; }
                    if (p.y >= HEIGHT - 5) { createExplosion(p.x, p.y, p.type, p.owner); addTrail(p.owner, p.trail); projectiles.splice(i, 1); break; }
                    p.y = getTerrainHeight(p.x); p.vx *= 0.98; 
                    p.vx += (getTerrainHeight(p.x+2) - getTerrainHeight(p.x-2)) * 0.1;
                    p.life = (p.life || 100) - 1;
                    let hitTank = false;
                    for(let tank of players) {
                        if(!tank.alive || (tank.id === p.owner && p.safeFrames > 0)) continue;
                        if((_torusDistX(p.x, tank.x) < 15)) { createExplosion(p.x, p.y, p.type, p.owner); addTrail(p.owner, p.trail); projectiles.splice(i, 1); hitTank=true; break; }
                    }
                    if(hitTank || p.life <= 0 || Math.abs(p.vx) < 0.1) { if(!hitTank) {createExplosion(p.x, p.y, p.type, p.owner); addTrail(p.owner, p.trail); projectiles.splice(i, 1);} break; }
                    continue;
                }

                p.vy += gravityNow(); p.vx += wind; p.x += p.vx; p.y += p.vy;
                if(p.safeFrames > 0) p.safeFrames--;
                
                if(worldWrap) { if (p.x < 0) { p.x += WIDTH; p.trail.push({gap:true}); } else if (p.x >= WIDTH) { p.x -= WIDTH; p.trail.push({gap:true}); } } 
                else { if(p.x < 0 || p.x > WIDTH) { addTrail(p.owner, p.trail); projectiles.splice(i, 1); break; } }
                
                if (p.y > HEIGHT) { createExplosion(p.x, HEIGHT - 2, p.type, p.owner); addTrail(p.owner, p.trail); projectiles.splice(i, 1); break; }

                const wDef = WEAPON_DEFS[p.type];
                if(wDef.type === 'split' && !p.hasSplit && p.vy > 0) {
                    p.hasSplit = true; addTrail(p.owner, p.trail);
                    for(let k=0; k<wDef.splitCount; k++) {
                        let spread = wDef.spread;
                        projectiles.push({ ...p, vx: p.vx + (Math.random()-0.5)*spread, vy: p.vy + (Math.random()-0.5)*spread, type: 'MINI_MISSILE', color: wDef.color, safeFrames: 5, trail: [] });
                    }
                    p.type = 'MISSILE';
                }

                let hit = false;
                for(let tank of players) {
                    if(!tank.alive) continue;
                    if(tank.id === p.owner && p.safeFrames > 0) continue; 
                    if((_torusDistX(p.x, tank.x) < 14) && Math.abs(p.y - (tank.y-12)) < 18) {
                        // Single-source damage: explosion damage handles the hit (avoids double-dipping)
                        showTextEffect(tank.x, tank.y - 60, "DIRECT HIT!", "#f66", 60);
                        createExplosion(p.x, p.y, p.type, p.owner);
                        addTrail(p.owner, p.trail);
                        projectiles.splice(i, 1);
                        hit = true; break;
                    }
                }
                if(hit) break;

                if (p.terrainSafeFrames && p.terrainSafeFrames > 0) {
                    p.terrainSafeFrames--;
                } else if(p.y >= getTerrainHeight(p.x)) {
                    if(p.type === 'DIGGER') { p.digging = true; p.life = 60; p.vx = 0; p.vy = 0; } 
                    else if (p.type === 'ROLLER' && !p.rolling) { p.rolling = true; p.y = getTerrainHeight(p.x); p.safeFrames = 20; p.life = 100; } 
                    else if (p.type === 'LEAP' && p.bounces > 0) { p.bounces--; p.vy = -4; p.vx *= 0.8; p.y -= 5; createExplosion(p.x, p.y, 'MISSILE', p.owner); } 
                    else if (p.type === 'TELEPORT') { movePlayer(p.owner, p.x, p.y); addTrail(p.owner, p.trail); projectiles.splice(i, 1); } 
                    else { createExplosion(p.x, p.y, p.type, p.owner); addTrail(p.owner, p.trail); projectiles.splice(i, 1); }
                    break;
                }
            }
        }

        // --- EXPLOSIONS & FX ---
        for(let i=explosions.length-1; i>=0; i--) {
            let ex = explosions[i];
            if(ex.growing) { ex.r += ex.speed; applyExplosionToTerrain(ex); if(ex.r >= ex.maxR) { ex.growing = false; dealDamage(ex); playSound('explosion'); } } 
            else { ex.r -= 2; ex.alpha -= 0.05; if(ex.r <= 0 || ex.alpha <= 0) explosions.splice(i, 1); }
        }
        for(let i=lasers.length-1; i>=0; i--) { lasers[i].alpha -= 0.05; if(lasers[i].alpha <= 0) lasers.splice(i, 1); }
        for(let i=particles.length-1; i>=0; i--) { let pt = particles[i]; pt.x += pt.vx; pt.y += pt.vy; pt.vy += 0.1; pt.life -= 0.02; if(pt.life <= 0) particles.splice(i, 1); }
        for(let i=muzzleFlashes.length-1; i>=0; i--) { let mf = muzzleFlashes[i]; mf.life--; if(mf.life <= 0) muzzleFlashes.splice(i, 1); }
        for(let i=textEffects.length-1; i>=0; i--) { let t = textEffects[i]; t.y -= 0.8; t.life--; if(t.life <= 0) textEffects.splice(i, 1); }
        for(let c of clouds) { c.x += c.speed + (wind * 20); if(c.x > WIDTH + 50) c.x = -50; if(c.x < -50) c.x = WIDTH + 50; }

        if(gameState === 'ANIMATING' && projectiles.length === 0 && explosions.length === 0 && lasers.length === 0 && napalmParticles.length === 0) {
            gameState = 'SETTLING'; 
            setTimeout(switchTurn, 200);
        }
    }

    // --- DRAWING ---

    function loop() {
        update();
        draw();
        renderPIPs();
        requestAnimationFrame(loop);
    }
    
    function renderPIPs() {
        if (!pipEnabled) {
            cam1Box.classList.add('hidden');
            cam2Box.classList.add('hidden');
            return;
        } else {
            cam1Box.classList.remove('hidden');
            cam2Box.classList.remove('hidden');
        }

        const zoom = 0.8;
        const p1 = players[currentPlayerIndex];
        if (p1) {
            drawPIP(cam1Ctx, p1.x, p1.y, zoom);
        }
        drawPIP(cam2Ctx, actionCamTarget.x, actionCamTarget.y, zoom);
    }
    
    
