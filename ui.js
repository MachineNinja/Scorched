function updateUI() {
        const p = players[currentPlayerIndex]; if(!p) return;
        angleInput.value = p.angle;
        powerInput.value = p.power;
        fuelDisplay.innerText = "Fuel: " + Math.floor(p.fuel);
    }
    function adjustAngle(d) { const p = players[currentPlayerIndex]; if(p.type === 0 && gameState === 'IDLE') { p.angle = (p.angle + d + 360) % 360; updateUI(); } }
    function adjustPower(d) { const p = players[currentPlayerIndex]; if(p.type === 0 && gameState === 'IDLE') { p.power = Math.max(0, Math.min(100, p.power + d)); updateUI(); } }
    function changeWeapon() { const p = players[currentPlayerIndex]; if(p.type === 0 && gameState === 'IDLE') { p.selectedWeapon = weaponSelect.value; } }
    function updateWeaponDropdown() {
        const p = players[currentPlayerIndex]; if(!p || p.type !== 0) return;
        const old = weaponSelect.value; weaponSelect.innerHTML = '';
        for(let k in WEAPON_DEFS) {
            const count = p.inventory[k];
            if(k === 'MISSILE' || count > 0) {
                const opt = document.createElement('option');
                opt.value = k; opt.text = `${WEAPON_DEFS[k].name} (${k==='MISSILE'?'Inf':count})`;
                weaponSelect.appendChild(opt);
            }
        }
        weaponSelect.value = old; if(weaponSelect.selectedIndex === -1) weaponSelect.selectedIndex = 0;
        p.selectedWeapon = weaponSelect.value;
    }
    function saveGame() {
        const modeSel = document.getElementById('game-mode-select');
        const mode = modeSel ? modeSel.value : 'SKIRMISH';
        const campaign = (typeof campaignExport === 'function') ? campaignExport() : null;
        const blob = new Blob([JSON.stringify({ players, roundNumber, setupSlots, mode, campaign })], { type:'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob); a.download = 'scorched_save.json';
        a.click();
    }
    function loadGame(input) {
        const r = new FileReader();
        r.onload = e => {
            const d = JSON.parse(e.target.result);

            // Campaign save
            if (d && d.campaign && d.campaign.active && typeof campaignImport === 'function') {
                try {
                    const ok = campaignImport(d.campaign);
                    if (ok) {
                        const modeSel = document.getElementById('game-mode-select');
                        if (modeSel) modeSel.value = 'CAMPAIGN';
                        setupScreen.style.display = 'none';
                        gameState = 'CAMPAIGN';
                        // Resume at shop for the stage.
                        if (typeof campaignBeginShop === 'function') campaignBeginShop();
                        else if (typeof openShop === 'function') openShop();
                        return;
                    }
                } catch (_) { /* ignore */ }
            }

            // Skirmish save
            if (d && d.players) {
                players = d.players;
                roundNumber = d.roundNumber;
                setupSlots = d.setupSlots;
                startRound();
            }
        };
        if (input.files[0]) r.readAsText(input.files[0]);
    }
    function activateGodMode() { 
        isGodMode = true;
        players[0].money += 100000; players[0].shield = 1000; players[0].fuel = 100; for(let k in players[0].inventory) players[0].inventory[k] += 50; showTurnMsg("GOD MODE", "#f0f"); updateWeaponDropdown(); updateUI(); 
        try { if (typeof campaignOnGodModeActivated === 'function') campaignOnGodModeActivated(); } catch (_) { /* ignore */ }
    }

    // --- AUTO-INIT ---
    window.onload = function() {
        showSetup();
        
        const canvas = document.getElementById('gameCanvas');
        canvas.addEventListener('click', (e) => {
            const rect = canvas.getBoundingClientRect();
            const scaleX = canvas.width / rect.width;
            const scaleY = canvas.height / rect.height;
            const x = (e.clientX - rect.left) * scaleX;
            const y = (e.clientY - rect.top) * scaleY;
            
            const dx = x - 150;
            const dy = y - 150;
            if (dx*dx + dy*dy <= 50*50) {
                sunClicks++;
                showTextEffect(150, 150, "" + sunClicks, "#fff", 30);
                if (sunClicks >= 10) {
                    document.getElementById('dev-btn').style.display = 'block';
                    showTextEffect(150, 100, "DEV UNLOCKED", "#0f0", 120);
                    sunClicks = 0;
                }
            } else {
                sunClicks = 0;
            }
        });
        
        const hud = document.getElementById('hud-container');
        hud.addEventListener('wheel', (e) => {
            e.preventDefault();
            hud.scrollLeft += e.deltaY;
        });
    }


