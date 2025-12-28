addEventListener('mousedown', e => {
        if(e.target.tagName === 'BUTTON' || e.target.tagName === 'SELECT' || e.target.tagName === 'INPUT') return;
        view.isDragging = true; view.lastX = e.clientX; view.lastY = e.clientY;
    });
    window.addEventListener('mouseup', () => { view.isDragging = false; });
    window.addEventListener('mousemove', e => {
        if(!view.isDragging) return;
        view.x += (e.clientX - view.lastX) / view.scale;
        view.y += (e.clientY - view.lastY) / view.scale;
        view.lastX = e.clientX; view.lastY = e.clientY;
        updateView();
    });
    gameWrapper.addEventListener('wheel', e => {
        e.preventDefault();
        view.scale += e.deltaY > 0 ? -0.05 : 0.05;
        view.scale = Math.min(Math.max(0.2, view.scale), 3);
        updateView();
    });
    
    // --- SCROLLABLE HUD ---
    hudContainer.addEventListener('wheel', (e) => {
        e.preventDefault();
        hudContainer.scrollLeft += e.deltaY;
    });

    function updateView() {
        gameContainer.style.transform = `scale(${view.scale}) translate(${view.x}px, ${view.y}px)`;
    }

    // --- GAMEPLAY ---


    // --- CPU NAMES ---
    // Assign fun call-signs to CPU players when their name is still a generic placeholder.
    const CPU_NAME_PARTS = {
        titles: ["Captain", "Major", "Colonel", "Commander", "Doctor", "Professor", "Sergeant", "Lieutenant", "Baron", "Duke", "Agent", "General", "Chief"],
        adjectives: ["Crater", "Cinder", "Dusty", "Wild", "Rogue", "Iron", "Lucky", "Wicked", "Feral", "Spicy", "Grim", "Neon", "Turbo", "Rusty", "Vicious", "Sly", "Mighty", "Nuclear", "Atomic", "Frost", "Storm", "Solar", "Lunar", "Shadow", "Blazing", "Shrapnel", "Rattling", "Howling", "Booming", "Sizzling", "Quaking", "Snappy", "Cheeky", "Sneaky", "Savage", "Prickly", "Bouncy", "Loopy", "Glorious", "Ridiculous"],
        nouns: ["Mortar", "Howitzer", "Cannon", "Shell", "Fuse", "Detonator", "Crater", "Comet", "Meteor", "Gopher", "Badger", "Wombat", "Vulture", "Raven", "Coyote", "Scorpion", "Mantis", "Golem", "Gremlin", "Gadget", "Wrench", "Anvil", "Tornado", "Avalanche", "Thunder", "Fireball", "Napalm", "Bouncer", "Ricochet", "Boomer", "Slinger", "Tunneler", "Digger", "Launcher", "Blaster", "Bunker", "Shield", "Radar", "Trickshot"],
        suffixes: ["Jr.", "Sr.", "III", "Esq.", "Mk II", "Mk III"]
    };

    function _randPick(arr) {
        return arr[Math.floor(Math.random() * arr.length)];
    }

    function _clampName(name, maxLen = 18) {
        name = (name || "").trim().replace(/\s+/g, " ");
        if (name.length <= maxLen) return name;
        return name.slice(0, Math.max(0, maxLen - 3)) + "...";
    }

    function generateCPUName(existingLowerNames = new Set()) {
        const patterns = [
            () => `${_randPick(CPU_NAME_PARTS.adjectives)} ${_randPick(CPU_NAME_PARTS.nouns)}`,
            () => `${_randPick(CPU_NAME_PARTS.titles)} ${_randPick(CPU_NAME_PARTS.adjectives)} ${_randPick(CPU_NAME_PARTS.nouns)}`,
            () => `${_randPick(CPU_NAME_PARTS.adjectives)} ${_randPick(CPU_NAME_PARTS.nouns)} ${_randPick(CPU_NAME_PARTS.suffixes)}`,
            () => `${_randPick(CPU_NAME_PARTS.titles)} ${_randPick(CPU_NAME_PARTS.nouns)}`
        ];

        for (let tries = 0; tries < 80; tries++) {
            const candidate = _clampName(patterns[Math.floor(Math.random() * patterns.length)]());
            const key = candidate.toLowerCase();
            if (!existingLowerNames.has(key)) return candidate;
        }
        // Fallback
        return _clampName(`CPU ${Math.floor(Math.random() * 9000 + 1000)}`);
    }

    function ensureCPUNames() {
        if (!Array.isArray(players)) return;
        const existing = new Set(players.map(pl => (pl && pl.name ? String(pl.name).trim().toLowerCase() : "")));
        const placeholder = /^(cpu|computer|bot|ai)(\s*#?\s*\d+)?(\s*\(.*\))?$/i;

        for (const p of players) {
            if (!p || p.type === 0) continue; // humans keep their names
            const nm = (p.name || "").trim();
            if (!nm || placeholder.test(nm)) {
                const newName = generateCPUName(existing);
                p.name = newName;
                existing.add(newName.toLowerCase());
            }
        }
    }

    function startRound() {
        const _restoreStageRng = (typeof campaignBeginStageRandom === 'function') ? campaignBeginStageRandom() : null;
        playSound('start');
        roundNumber++;
        currentTurnId++;
        gameState = 'IDLE';
        projectiles = [];
        explosions = [];
        particles = [];
        textEffects = [];
        lasers = [];
        napalmParticles = [];
        muzzleFlashes = [];
        shootingStars = [];
        shakeTimer = 0;
        lastActionLocation = null;
        settleTimeout = 0;
        stabilityStreak = 0;
        wind = 0;
        ensureCPUNames();
        
        players.forEach(p => { 
            p.trails = [];
            p.roundEarnings = 0;
            p.movingDir = 0;
        }); 
        roundDeathOrder = [];
        
        currentEnv = ENVIRONMENTS[Math.floor(Math.random() * ENVIRONMENTS.length)];
        if(currentEnv.name === 'Meadow') currentEnv.grass = true; else if(currentEnv.grass !== undefined) {} else currentEnv.grass = false;
        
        generateStars();
        generateClouds();
        generateTerrain();
		generateBackground();
        
        const margin = 100;
        const availableWidth = WIDTH - (margin * 2);
        const slice = availableWidth / players.length;
        
        players.forEach((p, idx) => {
            p.alive = true;
            p.health = 100;
            p.state = 'IDLE';
            p.vy = 0;
            p.fuel = Math.max(p.fuel, 5); 
            p.x = margin + (slice * idx) + (Math.random() * slice * 0.6) + (slice * 0.2);
            p.y = getTerrainHeight(p.x); 

            p.activeGuidance = 'NONE';
            if (p.inventory.GUIDANCE > 0) {
                p.inventory.GUIDANCE--;
                p.activeGuidance = 'FULL';
            } else if (p.inventory.GUIDANCE_LITE > 0) {
                p.inventory.GUIDANCE_LITE--;
                p.activeGuidance = 'LITE';
            }
        });

        currentPlayerIndex = (roundNumber - 1) % players.length;
        
        changeWind();
        updateHUD();
        updateUI();
        
        showTextEffect(WIDTH/2, HEIGHT - 400, `ROUND ${roundNumber}`, "#fff", 180);
        showTextEffect(WIDTH/2, HEIGHT - 350, currentEnv.name, "#aaa", 180);

        if(!window.loopStarted) {
            window.loopStarted = true;
            loop(); 
        }

        if (typeof _restoreStageRng === 'function') {
            try { _restoreStageRng(); } catch (_) { /* ignore */ }
        }

        setTimeout(checkTurn, 1000);
    }

    function checkTurn() {
        settleTimeout = 0; 
        stabilityStreak = 0;
        
        let loops = 0;
        // Basic cycle to find next living player
        while(!players[currentPlayerIndex].alive && loops < players.length) {
            currentPlayerIndex = (currentPlayerIndex + 1) % players.length;
            loops++;
        }

        const p = players[currentPlayerIndex];
        currentTurnId++; 
        
        timeLeft = turnTimeLimit;
        timerDisplay.style.display = 'flex';
        timerDisplay.innerText = timeLeft;
        timerDisplay.classList.remove('low');
        
        updateHUD();
        updateUI();
        updateWeaponDropdown();

        const badges = document.querySelectorAll('.player-badge');
        if(badges[currentPlayerIndex]) badges[currentPlayerIndex].scrollIntoView({behavior: "smooth", inline: "center", block: "nearest"});

        if (p.type === 0) {
            document.getElementById('fireBtn').disabled = false;
            showTurnMsg(`${p.name}'s Turn`, p.color);
        } else {
            document.getElementById('fireBtn').disabled = true;
            cpuThink(p, currentTurnId);
        }
    }
    
    function forceEndTurn() {
        if(gameState !== 'IDLE') return;
        const p = players[currentPlayerIndex];
        showTextEffect(p.x, p.y-60, "TIME UP!", "#f00", 120);
        
        p.angle = Math.random() * 180;
        p.power = Math.random() * 50; 
        p.selectedWeapon = 'MISSILE';
        fireProjectile(p, 'MISSILE');
    }

    // --- ROBUST SETTLE FUNCTION ---
    function forceWorldSettle() {
        // 1. Resolve Terrain Physics completely
        // Loop until no dirt moves (max 500 passes to prevent infinite loops)
        for(let k=0; k<500; k++) {
            let changed = false;
            // Scan left-to-right
            for(let x=1; x<WIDTH-1; x++) {
                if(terrain[x] < terrain[x+1] - 4) { 
                    terrain[x] += 1; terrain[x+1] -= 1; changed = true; 
                }
                if(terrain[x] < terrain[x-1] - 4) { 
                    terrain[x] += 1; terrain[x-1] -= 1; changed = true; 
                }
            }
            if(!changed) break; // Terrain is now rock solid
        }

        
// 2. Snap Tanks to the new solid ground (but do NOT auto-unbury).
players.forEach(p => {
    if(!p.alive) return;
    const ground = getTerrainHeight(p.x);
    const buryEps = (typeof BURY_THRESHOLD === 'number') ? BURY_THRESHOLD : 0.75;
    const depth = p.y - ground;

    // If terrain is above the tank (even a thin layer), keep it buried.
    if (depth > buryEps) {
        p.state = 'BURIED';
        p.movingDir = 0;
        p.vx = 0; p.vy = 0;
    } else {
        // Otherwise, let it rest on the surface.
        p.y = ground;
        p.vy = 0;
        p.state = 'IDLE';
    }
});

        // 3. Clear everything else
        napalmParticles = [];
        explosions = [];
        projectiles = [];
        isTerrainSettling = false;
    }

    // --- TIMEOUT SWITCH LOGIC ---
    function switchTurn() {
        settleTimeout++;
        
        // Hide timer
        timerDisplay.style.display = 'none';

        if(checkWinCondition()) return;
        
        // --- ACTIVE SNAP CHECK ---
        // Every frame, check if players are "close enough" to land
        players.forEach(p => {
            if(!p.alive) return;
            const ground = getTerrainHeight(p.x);
            
            
const buryEps = (typeof BURY_THRESHOLD === 'number') ? BURY_THRESHOLD : 0.75;
const diff = p.y - ground;

// If terrain overlaps the tank at all, keep it buried during settling.
if (diff > buryEps) {
    p.state = 'BURIED';
    p.movingDir = 0;
    p.vx = 0; p.vy = 0;
}
// If moving slow and near ground, force land immediately (but never lift through dirt).
else if (Math.abs(p.vy) < 0.5 && Math.abs(diff) < 3) {
    p.y = ground;
    p.vy = 0;
    p.state = 'IDLE';
}
            
            // Standard falling check
            if(p.y < ground - 1) { 
                p.state = 'FALLING'; 
            }
        });

        // Check if world is quiet
        const activeTanks = players.some(p => p.alive && p.state === 'FALLING');
        const isQuiet = (!activeTanks && !isTerrainSettling && napalmParticles.length === 0 && explosions.length === 0);
        
        // --- TIMEOUT OR QUIET ---
        // If 4 seconds pass (240 frames) OR the world is quiet...
        if (settleTimeout > 240 || (isQuiet && stabilityStreak > 10)) {
            
            // ONE FINAL FORCE SNAP to be 100% sure
            forceWorldSettle(); 

            // Next turn
            changeWind();
            currentPlayerIndex = (currentPlayerIndex + 1) % players.length;
            gameState = 'IDLE';
            checkTurn();
            return;
        }

        // Stability counter
        if (isQuiet) {
            stabilityStreak++;
        } else {
            stabilityStreak = 0;
        }

        gameState = 'SETTLING'; 
        requestAnimationFrame(switchTurn); 
    }

    function checkWinCondition() {
        const alive = players.filter(p => p.alive);
        if(alive.length === 0) {
             gameState = 'ROUND_OVER';
             // Campaign handles win/loss flow.
             if (typeof campaignOnRoundEnd === 'function') {
                 try {
                     if (campaignOnRoundEnd({ alive: alive, winningTeam: 0 })) return true;
                 } catch (_) { /* ignore */ }
             }

             setTimeout(openShop, 3000);
             return true;
        }

        const aliveTeams = new Set();
        let independents = 0;
        
        alive.forEach(p => {
            if (p.team > 0) aliveTeams.add(p.team);
            else independents++;
        });

        if ((aliveTeams.size === 1 && independents === 0) || (aliveTeams.size === 0 && independents === 1)) {
            gameState = 'ROUND_OVER';
            
            let winningTeam = aliveTeams.size === 1 ? [...aliveTeams][0] : 0;
            const survivalBonus = 1000;
            const teamBonus = 1000;
            
            alive.forEach(p => {
                p.money += survivalBonus;
                p.roundEarnings += survivalBonus;
            });
            
            if (winningTeam > 0) {
                alive.forEach(p => {
                    if (p.team === winningTeam) {
                        p.money += teamBonus;
                        p.roundEarnings += teamBonus;
                    }
                });
            }
            
            const screen = document.getElementById('round-results-screen');
            const title = document.getElementById('results-title');
            const subTitle = document.getElementById('results-winner');
            const list = document.getElementById('results-list');
            list.innerHTML = '';
            
            if (winningTeam > 0) {
                title.innerText = "TEAM VICTORY";
                subTitle.innerText = TEAM_NAMES[winningTeam] + " WINS";
                subTitle.style.color = TEAM_COLORS[winningTeam];
            } else {
                title.innerText = "ROUND WINNER";
                subTitle.innerText = alive[0].name;
                subTitle.style.color = alive[0].color;
            }

            let sortedPlayers = [...players].sort((a,b) => b.roundEarnings - a.roundEarnings);

            sortedPlayers.forEach(p => {
                const row = document.createElement('div');
                row.style.cssText = `
                    display: flex; justify-content: space-between; align-items: center;
                    background: linear-gradient(90deg, rgba(255,255,255,0.1), transparent);
                    padding: 10px 20px; border-left: 5px solid ${p.color}; border-radius: 4px;
                `;
                
                let label = "";
                if (!p.alive) label = "K.I.A.";
                else if (winningTeam > 0 && p.team === winningTeam) label = "WINNER";
                else if (alive.includes(p)) label = "SURVIVOR";

                row.innerHTML = `
                    <div>
                        <span style="color:#fff; font-size:20px; font-weight:bold; display:block;">${p.name}</span>
                        <span style="color:#888; font-size:10px;">${label}</span>
                    </div>
                    <span style="color:#4f4; font-family:monospace; font-size:22px; font-weight:bold;">+$${p.roundEarnings}</span>
                `;
                list.appendChild(row);
            });
            
            screen.style.display = 'flex';

            // Campaign handles win/loss flow.
            if (typeof campaignOnRoundEnd === 'function') {
                try {
                    if (campaignOnRoundEnd({ alive: alive, winningTeam: winningTeam })) return true;
                } catch (_) { /* ignore */ }
            }

            setTimeout(openShop, 5000); 
            return true;
        }
        return false;
    }

    // 1. New State to track who is currently shopping
let shopQueue = [];
let currentShopper = null;

    function openShop() { 
    document.getElementById('round-results-screen').style.display = 'none'; 
    gameState = 'SHOP'; 
    shopScreen.style.display = 'flex'; 

    // Build a queue of all living HUMAN players (type === 0)
    shopQueue = players.filter(p => p.type === 0 && p.alive);

    // Let CPUs buy their gear immediately
    players.forEach(p => { 
        if(p.type !== 0 && p.alive) cpuBuy(p); 
    }); 

    // Start the shopping loop for humans
    processNextShopper();
}

function processNextShopper() {
    // If no one is left in the queue, start the game
    if (shopQueue.length === 0) {
        shopScreen.style.display = 'none'; 
        startRound();
        return;
    }

    // Pull the next player from the list
    currentShopper = shopQueue.shift();
    
    // Render the shop for THIS specific player
    renderShop(currentShopper);
}

function finishShopping() { 
    // Instead of closing immediately, check if others need to shop
    processNextShopper();
}

    function renderShop(p) {
        document.getElementById('shop-player-name').innerText = p.name; document.getElementById('shop-money').innerText = "$" + p.money;
        const wDiv = document.getElementById('shop-weapons'); wDiv.innerHTML = '';
        for(let k in WEAPON_DEFS) {
            if(k === 'MINI_MISSILE') continue;
            const w = WEAPON_DEFS[k];
            const div = document.createElement('div'); div.className = 'shop-item';

            const canBuy = (typeof campaignCanBuy === 'function') ? !!campaignCanBuy(p, k, true) : true;
            const price = (typeof getShopPrice === 'function') ? (getShopPrice(p, k, true) ?? w.price) : w.price;
            
            let html = `<span onmouseover="showTooltip('${k}', 'w')" onmouseout="hideTooltip()">${w.name} <span style="color:#666">(${p.inventory[k]})</span></span>`;
            html += `<div class="shop-item-right"><span class="cost">$${w.price}</span>`;
            if (k !== 'MISSILE') {
                html += ` <button class="action-btn" onclick="buyItem('${k}', true)">BUY</button>`;
                if (p.inventory[k] > 0) {
                     html += ` <button class="action-btn" style="background:#422; border-color:#844;" onclick="sellItem('${k}', true)">SELL</button>`;
                }
            } else {
                html += ` <span style="font-size:10px; color:#666">FREE</span>`;
            }
            html += `</div>`;
            div.innerHTML = html;

            // Update price display for campaign.
            const costEl = div.querySelector('.cost');
            if (costEl && k !== 'MISSILE') costEl.textContent = `$${price}`;
            
            if((p.money < price || !canBuy) && k !== 'MISSILE') {
                const btn = div.querySelector('button');
                if(btn) btn.disabled = true;
                if (!canBuy && btn) btn.title = 'Locked in this stage';
            } 
            wDiv.appendChild(div);
        }
        const iDiv = document.getElementById('shop-items'); iDiv.innerHTML = '';
        for(let k in ITEM_DEFS) {
            const i = ITEM_DEFS[k];
            const count = k==='SHIELD' ? p.shield : (k==='FUEL' ? p.fuel : p.inventory[k]);
            const div = document.createElement('div'); div.className = 'shop-item';

            const canBuy = (typeof campaignCanBuy === 'function') ? !!campaignCanBuy(p, k, false) : true;
            const price = (typeof getShopPrice === 'function') ? (getShopPrice(p, k, false) ?? i.price) : i.price;
            
            let html = `<span onmouseover="showTooltip('${k}', 'i')" onmouseout="hideTooltip()">${i.name} <span style="color:#666">(${count})</span></span>`;
            html += `<div class="shop-item-right"><span class="cost">$${price}</span>`;
            html += ` <button class="action-btn" onclick="buyItem('${k}', false)">BUY</button>`;
            
            if (k !== 'SHIELD' && k !== 'FUEL' && count > 0) {
                 html += ` <button class="action-btn" style="background:#422; border-color:#844;" onclick="sellItem('${k}', false)">SELL</button>`;
            }
            html += `</div>`;
            div.innerHTML = html;
            
            if(p.money < price || !canBuy) {
                const b = div.querySelector('button');
                if (b) {
                    b.disabled = true;
                    if (!canBuy) b.title = 'Locked in this stage';
                }
            }
            iDiv.appendChild(div);
        }
    }
    function buyItem(k, isW) {
    // Use the tracked 'currentShopper' instead of players[0]
    const p = currentShopper; 
    if (!p) return;

    if (k === 'GUIDANCE' && p.inventory.GUIDANCE_LITE > 0) { alert("You already have Guidance Lite!"); return; }
    if (k === 'GUIDANCE_LITE' && p.inventory.GUIDANCE > 0) { alert("You already have Full Guidance!"); return; }
    if ((k === 'GUIDANCE' || k === 'GUIDANCE_LITE') && p.inventory[k] > 0) { alert("You already have this!"); return; }

    if (typeof campaignCanBuy === 'function' && !campaignCanBuy(p, k, isW)) return;

    const baseCost = isW ? WEAPON_DEFS[k].price : ITEM_DEFS[k].price;
    const cost = (typeof getShopPrice === 'function') ? (getShopPrice(p, k, isW) ?? baseCost) : baseCost;
    if(p.money >= cost) {
        p.money -= cost;
        if(isW) p.inventory[k]++;
        else if(k==='SHIELD') {
            let add = 50;
            if (typeof campaignGetShieldBonus === 'function') {
                try { add += (Number(campaignGetShieldBonus()) || 0); } catch (_) { /* ignore */ }
            }
            p.shield += add;
            p.maxShield = Math.max(p.shield, p.maxShield);
        }
        else if(k==='FUEL') {
            p.fuel += 20;
            if (typeof campaignGetFuelCap === 'function') {
                try {
                    const cap = campaignGetFuelCap();
                    if (Number.isFinite(cap)) p.fuel = Math.min(p.fuel, cap);
                } catch (_) { /* ignore */ }
            }
        }
        else if(k==='GUIDANCE') p.inventory[k]++;
        else if(k==='GUIDANCE_LITE') p.inventory[k]++;
        else p.inventory[k]++;
        
        // Re-render for the current shopper
        renderShop(p);
    }
}
    function sellItem(k, isW) {
    const p = currentShopper;
    if (!p) return;

    const cost = isW ? WEAPON_DEFS[k].price : ITEM_DEFS[k].price;
    p.money += cost;
    if(isW) p.inventory[k]--;
    else p.inventory[k]--;
    
    renderShop(p);
}
    
    function cpuBuy(p) {
        const priceW = (k) => {
            const base = WEAPON_DEFS[k] ? WEAPON_DEFS[k].price : 0;
            return (typeof getShopPrice === 'function') ? (getShopPrice(p, k, true) ?? base) : base;
        };
        const priceI = (k) => {
            const base = ITEM_DEFS[k] ? ITEM_DEFS[k].price : 0;
            return (typeof getShopPrice === 'function') ? (getShopPrice(p, k, false) ?? base) : base;
        };
        const canBuyW = (k) => (typeof campaignCanBuy === 'function' ? !!campaignCanBuy(p, k, true) : true);
        const canBuyI = (k) => (typeof campaignCanBuy === 'function' ? !!campaignCanBuy(p, k, false) : true);

        const buy = (cost, action) => {
            if (p.money >= cost) {
                p.money -= cost;
                action();
                return true;
            }
            return false;
        };

        const wKeys = Object.keys(WEAPON_DEFS).filter(k => k !== 'MISSILE' && k !== 'MINI_MISSILE');

        if (p.type === -1) { 
            if (Math.random() > 0.7) {
                 const randW = wKeys[Math.floor(Math.random() * wKeys.length)];
                 if (canBuyW(randW)) buy(priceW(randW), () => p.inventory[randW]++);
            }
        } else if (p.type === 1) { 
            if (p.inventory.PARACHUTE < 1 && canBuyI('PARACHUTE')) buy(priceI('PARACHUTE'), () => p.inventory.PARACHUTE++);
            if (p.fuel < 10 && canBuyI('FUEL')) buy(priceI('FUEL'), () => p.fuel += 20);
            if (p.money > 1000 && p.shield < 10 && canBuyI('SHIELD')) buy(priceI('SHIELD'), () => p.shield += 50);
        } else if (p.type === 2) { 
            if (p.inventory.PARACHUTE < 1 && canBuyI('PARACHUTE')) buy(priceI('PARACHUTE'), () => p.inventory.PARACHUTE++);
            if (p.shield < 50 && canBuyI('SHIELD')) buy(priceI('SHIELD'), () => p.shield += 50);
            for(let i=0; i<2; i++) {
                if(p.money > 500) {
                     const affordable = wKeys.filter(k => canBuyW(k) && priceW(k) <= p.money && WEAPON_DEFS[k].price > 200);
                     if (affordable.length) {
                         const w = affordable[Math.floor(Math.random() * affordable.length)];
                         buy(priceW(w), () => p.inventory[w]++);
                     }
                }
            }
        } else if (p.type >= 3) { 
            if (p.shield < 100 && canBuyI('SHIELD')) buy(priceI('SHIELD'), () => p.shield += 50);
            if (p.inventory.PARACHUTE < 2 && canBuyI('PARACHUTE')) buy(priceI('PARACHUTE'), () => p.inventory.PARACHUTE++);
            if (p.fuel < 30 && canBuyI('FUEL')) buy(priceI('FUEL'), () => p.fuel += 20);
            
            const heavyWeapons = ['NUKE', 'MEGA_NUKE', 'DEATHS', 'MIRV'];
            for (let hw of heavyWeapons) {
                if (p.inventory[hw] < 2 && p.money > 2000 && canBuyW(hw)) {
                    buy(priceW(hw), () => p.inventory[hw]++);
                }
            }
            while (p.money > 1000) {
                const w = wKeys[Math.floor(Math.random() * wKeys.length)];
                if (!canBuyW(w)) break;
                if (!buy(priceW(w), () => p.inventory[w]++)) break;
            }
        }
    }

    function showTooltip(key, type) {
        const item = type === 'w' ? WEAPON_DEFS[key] : ITEM_DEFS[key];
        let html = `<h4>${item.name}</h4>`;
        if (type === 'w') {
            html += `<div class="stat"><span>Damage:</span> <span>${item.damage}</span></div>`;
            html += `<div class="stat"><span>Radius:</span> <span>${item.radius}</span></div>`;
        }
        if (item.desc) html += `<div class="desc">${item.desc}</div>`;
        
        tooltip.innerHTML = html;
        tooltip.style.display = 'block';
    }

    function hideTooltip() { tooltip.style.display = 'none'; }
    window.addEventListener('mousemove', (e) => {
        if(tooltip.style.display === 'block' && !tooltip.dataset.locked) {
             tooltip.style.left = (e.clientX + 15) + 'px';
             tooltip.style.top = (e.clientY + 15) + 'px';
        }
    });

    // --- CPU AI ---
    function findFiringSolution(p, targetX, targetY) {
        let attempts = [45, 60, 70, 30]; 
        if (p.x > targetX) attempts = attempts.map(a => 180 - a); 

        for(let angle of attempts) {
             let minP = 0, maxP = 100;
             for(let i=0; i<10; i++) { 
                 let midP = (minP + maxP) / 2;
                 const rad = angle * (Math.PI / 180);
                 const v = midP / POWER_SCALAR; // Fixed: Use global scalar
                 let sx = p.x + Math.cos(rad) * 35;
                 let sy = (p.y - 15) - Math.sin(rad) * 35;
                 let vx = Math.cos(rad) * v;
                 let vy = -Math.sin(rad) * v;
                 let landedX = sx;
                 let hit = false;
                 
                 for(let s=0; s<200; s++) {
                     vy += gravityNow(); vx += wind;
                     sx += vx; sy += vy;
                     if(sy >= getTerrainHeight(sx)) { landedX = sx; break; } 
                     if(Math.abs(sx - targetX) < 20 && Math.abs(sy - targetY) < 20) {
                         hit = true; 
                         break;
                     }
                 }
                 
                 if(hit) return { angle: angle, power: midP };
                 
                 if (p.x < targetX) {
                     if (landedX < targetX) minP = midP; 
                     else maxP = midP; 
                 } else {
                     if (landedX > targetX) minP = midP; 
                     else maxP = midP;
                 }
             }
        }
        return null; 
    }


