function drawPIP(ctx, cx, cy, zoom) {
        const w = 150;
        const h = 90;
        
        const srcW = w / zoom;
        const srcH = h / zoom;
        
        const viewCx = cx;
        const viewCy = cy - 60;
        
        const sx = viewCx - srcW/2;
        const sy = viewCy - srcH/2;
        
        ctx.fillStyle = "#000";
        ctx.fillRect(0,0,w,h);
        
        ctx.drawImage(canvas, sx, sy, srcW, srcH, 0, 0, w, h);
        
        ctx.strokeStyle = "rgba(255,255,255,0.3)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(w/2 - 10, h/2); ctx.lineTo(w/2 + 10, h/2);
        ctx.moveTo(w/2, h/2 - 10); ctx.lineTo(w/2, h/2 + 10);
        ctx.stroke();
    }

    function generateTerrainTexture() {
        const patCanvas = document.createElement('canvas');
        patCanvas.width = 64; patCanvas.height = 64;
        const pCtx = patCanvas.getContext('2d');
        pCtx.fillStyle = '#fff'; pCtx.fillRect(0,0,64,64);
        for(let i=0; i<400; i++) {
            pCtx.fillStyle = `rgba(0,0,0,${Math.random()*0.3})`;
            pCtx.fillRect(Math.random()*64, Math.random()*64, 2, 2);
        }
        return ctx.createPattern(patCanvas, 'repeat');
    }

    function draw() {
        let dx = 0, dy = 0;
        if(shakeTimer > 0) { dx = (Math.random()-0.5)*shakeTimer; dy = (Math.random()-0.5)*shakeTimer; }
        
        ctx.save();
        ctx.translate(dx, dy);

        // LIGHTNING FLASH
        if (lightningTimer > 0) {
            const g = ctx.createLinearGradient(0,0,0,HEIGHT);
            g.addColorStop(0, "#fff"); g.addColorStop(1, "#88a");
            ctx.fillStyle = g;
        } else {
            const g = ctx.createLinearGradient(0,0,0,HEIGHT);
            g.addColorStop(0, currentEnv.skyStart); g.addColorStop(1, currentEnv.skyEnd);
            ctx.fillStyle = g; 
        }
        ctx.fillRect(-10,-10,WIDTH+20,HEIGHT+20);
        
        const sunX = 150 + (view.x * -0.05); 
        const sunY = currentEnv.sunY || 150;
		
		// Stars
        stars.forEach(s => { 
            let sx = (s.x + (view.x * -0.1)) % WIDTH;
            if(sx < 0) sx += WIDTH;
            ctx.fillStyle = `rgba(255,255,255,${0.3 + Math.random()*0.5})`;
            ctx.beginPath(); ctx.arc(sx, s.y, s.size, 0, Math.PI*2); ctx.fill(); 
        });
        
        ctx.strokeStyle = "#fff"; ctx.lineWidth = 1;
        shootingStars.forEach(s => {
            let sx = (s.x + (view.x * -0.1)) % WIDTH;
            if(sx < 0) sx += WIDTH;
            ctx.beginPath(); ctx.moveTo(sx, s.y); ctx.lineTo(sx - s.vx*2, s.y - s.vy*2); ctx.stroke();
        });
		
        // SUN / MOON / ALIEN
if (currentEnv.celestial === "SUN") {
            const grad = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 80);
            grad.addColorStop(0, "#fff"); grad.addColorStop(0.4, "#fd0"); grad.addColorStop(1, "rgba(255, 200, 0, 0)");
            ctx.fillStyle = grad;
            ctx.beginPath(); ctx.arc(sunX, sunY, 80, 0, Math.PI*2); ctx.fill();
        } else if (currentEnv.celestial === "ALIEN_MOONS") {
             // Moon 1 (Small Purple)
             ctx.fillStyle = "#868"; ctx.beginPath(); ctx.arc(sunX - 50, 120, 20, 0, Math.PI*2); ctx.fill();
             
             // Moon 2 (Large Solid White - UPDATED)
             const m2x = sunX + 80; const m2y = 180;
             ctx.fillStyle = "#ddd"; // White color
             ctx.shadowBlur = 15; ctx.shadowColor = "#fff"; // White glow
             ctx.beginPath(); ctx.arc(m2x, m2y, 40, 0, Math.PI*2); ctx.fill(); ctx.shadowBlur = 0;
             
             // Craters for Moon 2
             ctx.fillStyle = "#ccc";
             ctx.beginPath(); ctx.arc(m2x-10, m2y-10, 8, 0, Math.PI*2); ctx.fill();
             ctx.beginPath(); ctx.arc(m2x+15, m2y+10, 12, 0, Math.PI*2); ctx.fill();
             ctx.beginPath(); ctx.arc(m2x+5, m2y-15, 5, 0, Math.PI*2); ctx.fill();
        } else {
            // Standard Moon
            ctx.fillStyle = "#ddd"; ctx.shadowBlur = 20; ctx.shadowColor = "#fff";
            ctx.beginPath(); ctx.arc(sunX, 150, 40, 0, Math.PI*2); ctx.fill(); ctx.shadowBlur = 0;
            ctx.fillStyle = "#ccc";
            ctx.beginPath(); ctx.arc(sunX-10, 140, 8, 0, Math.PI*2); ctx.fill();
            ctx.beginPath(); ctx.arc(sunX+15, 160, 12, 0, Math.PI*2); ctx.fill();
            ctx.beginPath(); ctx.arc(sunX+5, 130, 5, 0, Math.PI*2); ctx.fill();
        }

        // CLOUDS LAYER 1 (Back)
        for(let c of clouds) { 
            if(c.layer !== 0) continue;
            const parallaxX = c.x + (view.x * -0.1); 
            let drawX = parallaxX % (WIDTH + 100); if(drawX < -50) drawX += (WIDTH + 100);
            ctx.fillStyle = c.color; ctx.beginPath(); 
            ctx.arc(drawX, c.y, c.w/2, 0, Math.PI*2); ctx.arc(drawX+c.w/3, c.y+10, c.w/3, 0, Math.PI*2); ctx.arc(drawX-c.w/3, c.y+10, c.w/3, 0, Math.PI*2); ctx.fill(); 
        }

        // CLOUDS LAYER 2 (Mid)
        for(let c of clouds) { 
            if(c.layer !== 1) continue;
            const parallaxX = c.x + (view.x * -0.3); 
            let drawX = parallaxX % (WIDTH + 100); if(drawX < -50) drawX += (WIDTH + 100);
            ctx.fillStyle = c.color; ctx.beginPath(); 
            ctx.arc(drawX, c.y, c.w/2, 0, Math.PI*2); ctx.arc(drawX+c.w/3, c.y+10, c.w/3, 0, Math.PI*2); ctx.arc(drawX-c.w/3, c.y+10, c.w/3, 0, Math.PI*2); ctx.fill(); 
        }
		
		// 2. UPDATED BACKGROUND MOUNTAINS (Solid, Jagged, Opaque)
        if (bgTerrain.length > 0) {
            ctx.save();
            
            // Slow parallax (moves at 10% speed of foreground)
            const parallaxX = view.x * -0.1;
            ctx.translate(parallaxX, 0); 
            
            // Draw the Mountain Silhouette
            ctx.fillStyle = "#181818"; // Very dark grey, almost black
            ctx.beginPath();
            
            // Start at bottom-left
            if (bgTerrain.length > 0) {
                ctx.moveTo(bgTerrain[0].x, HEIGHT);
                
                // Trace the mountain points
                for (let pt of bgTerrain) {
                    ctx.lineTo(pt.x, pt.y);
                }
                
                // End at bottom-right
                ctx.lineTo(bgTerrain[bgTerrain.length - 1].x, HEIGHT);
            }
            
            ctx.fill();
            
            // Optional: A subtle highlight on the ridge to separate it from the sky
            ctx.lineWidth = 2;
            ctx.strokeStyle = "#252525"; 
            ctx.stroke();

            ctx.restore();
        }

        // CLOUDS LAYER 3 (Front)
        for(let c of clouds) { 
            if(c.layer !== 2) continue;
            const parallaxX = c.x + (view.x * -0.5); 
            let drawX = parallaxX % (WIDTH + 100); if(drawX < -50) drawX += (WIDTH + 100);
            ctx.fillStyle = c.color; ctx.beginPath(); 
            ctx.arc(drawX, c.y, c.w/2, 0, Math.PI*2); ctx.arc(drawX+c.w/3, c.y+10, c.w/3, 0, Math.PI*2); ctx.arc(drawX-c.w/3, c.y+10, c.w/3, 0, Math.PI*2); ctx.fill(); 
        }
        
        // RAIN / SNOW
        if(currentEnv.weather === 'RAIN') {
            ctx.strokeStyle = "rgba(150, 150, 255, 0.3)";
            ctx.lineWidth = 1;
            ctx.beginPath();
            for(let r of rainParticles) {
                ctx.moveTo(r.x, r.y);
                ctx.lineTo(r.x - r.vx, r.y - r.vy);
            }
            ctx.stroke();
        } else if (currentEnv.weather === 'SNOW') {
             ctx.fillStyle = "rgba(255, 255, 255, 0.8)";
             for(let r of rainParticles) {
                 ctx.beginPath(); ctx.arc(r.x, r.y, 2, 0, Math.PI*2); ctx.fill();
             }
        }

        if(!terrainCanvas) terrainCanvas = generateTerrainTexture();
        
        ctx.beginPath(); ctx.moveTo(0, HEIGHT);
        for(let x=0; x<WIDTH; x++) ctx.lineTo(x, terrain[x]);
        ctx.lineTo(WIDTH, HEIGHT); 
        ctx.closePath();
        
        ctx.save();
        ctx.clip(); 
        
        const tg = ctx.createLinearGradient(0,0,0,HEIGHT);
        tg.addColorStop(0, currentEnv.ground[0]); 
        tg.addColorStop(0.2, currentEnv.ground[1]); 
        tg.addColorStop(1, currentEnv.ground[2]);
        ctx.fillStyle = tg;
        ctx.fillRect(0,0,WIDTH,HEIGHT);
        
        ctx.globalCompositeOperation = 'multiply';
        ctx.fillStyle = terrainCanvas;
        ctx.fillRect(0,0,WIDTH,HEIGHT);
        
        ctx.globalCompositeOperation = 'source-over';
        for(let i=0; i<20; i++) {
            const y = 400 + i*40;
            ctx.fillStyle = `rgba(0,0,0,${0.1 + (i%3)*0.05})`;
            ctx.fillRect(0, y, WIDTH, 10 + (i%2)*10);
        }
        
        ctx.restore();
        
        if(currentEnv.grass) {
             ctx.strokeStyle = "#4d4"; ctx.lineWidth=4; ctx.beginPath();
             for(let x=0; x<WIDTH; x+=2) if(x%4!==0) ctx.moveTo(x, terrain[x]); else ctx.lineTo(x, terrain[x]-2);
             ctx.stroke();
        } else {
             ctx.strokeStyle = "rgba(255,255,255,0.3)"; ctx.lineWidth=2; ctx.stroke();
        }
        ctx.globalAlpha=1;

        ctx.lineWidth = 2;
        players.forEach(tank => {
            if(!tank.trails) return;
            tank.trails.forEach(pt => {
                // 1. Draw the Shadow/Outline
                ctx.beginPath(); 
                ctx.strokeStyle = "#000"; 
                ctx.shadowBlur = 4; 
                ctx.shadowColor = "#000";
                
                pt.path.forEach((p, i) => { 
                    // If gap, skip
                    if (p.gap) return; 
                    
                    // If first point OR previous point was a gap, MoveTo (Lift Pen)
                    if (i === 0 || (pt.path[i - 1] && pt.path[i - 1].gap)) {
                        ctx.moveTo(p.x, p.y);
                    } else {
                        // Otherwise, draw line
                        ctx.lineTo(p.x, p.y); 
                    }
                });
                ctx.stroke(); 
                ctx.shadowBlur = 0;

                // 2. Draw the Colored Line
                ctx.beginPath(); 
                ctx.strokeStyle = pt.color; 
                
                pt.path.forEach((p, i) => { 
                    // Same logic as above
                    if (p.gap) return; 
                    
                    if (i === 0 || (pt.path[i - 1] && pt.path[i - 1].gap)) {
                        ctx.moveTo(p.x, p.y);
                    } else {
                        ctx.lineTo(p.x, p.y); 
                    }
                });
                ctx.stroke();
            });
        });
        
        if((isGodMode && players[currentPlayerIndex] && players[currentPlayerIndex].type === 0 && gameState === 'IDLE') || 
           (players[currentPlayerIndex] && players[currentPlayerIndex].activeGuidance !== 'NONE' && gameState === 'IDLE')) {
            
            const type = players[currentPlayerIndex].activeGuidance;
            const steps = (isGodMode || type === 'FULL') ? 600 : 25; // Increased steps for wrap
            const path = simulateTrajectory(players[currentPlayerIndex], steps);
            
            ctx.beginPath(); ctx.strokeStyle = "#000"; ctx.lineWidth=3; ctx.globalAlpha = 0.5;
            ctx.setLineDash([5, 5]); 
            
            // Logic to skip drawing lines across the gap
            path.forEach((p, i) => { 
                if (p.gap) return;
                if (i===0 || (path[i-1] && path[i-1].gap)) ctx.moveTo(p.x, p.y);
                else ctx.lineTo(p.x, p.y);
            });
            
            ctx.stroke();
            ctx.beginPath(); ctx.strokeStyle = "#0f0"; ctx.lineWidth=1; 
            
            path.forEach((p, i) => { 
                if (p.gap) return;
                if (i===0 || (path[i-1] && path[i-1].gap)) ctx.moveTo(p.x, p.y);
                else ctx.lineTo(p.x, p.y);
            });
            
            ctx.stroke(); 
            ctx.setLineDash([]);
        }
        ctx.globalAlpha = 1;

        players.forEach(p => { 
            drawTank(p);
            if(p.alive && p.y > terrain[Math.floor(p.x)] + 5) { 
                 ctx.save();
                 ctx.fillStyle = currentEnv.ground[0];
                 ctx.globalAlpha = 0.5; 
                 ctx.beginPath(); ctx.arc(p.x, p.y-10, 15, 0, Math.PI*2); ctx.fill();
                 ctx.globalAlpha = 1.0;
                 ctx.strokeStyle = p.color; ctx.lineWidth=2; ctx.setLineDash([3,3]);
                 ctx.beginPath(); ctx.arc(p.x, p.y-10, 15, 0, Math.PI*2); ctx.stroke();
                 ctx.setLineDash([]);
                 ctx.restore();
            }
        });

        lasers.forEach(l => {
            ctx.globalCompositeOperation = 'lighter'; 
            ctx.strokeStyle = l.color; ctx.lineWidth = 4; ctx.globalAlpha = l.alpha;
            ctx.shadowBlur = 20; ctx.shadowColor = l.color;
            ctx.beginPath(); ctx.moveTo(l.x1, l.y1); ctx.lineTo(l.x2, l.y2); ctx.stroke();
            ctx.lineWidth = 1; ctx.strokeStyle = "#fff"; ctx.stroke();
            ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.shadowBlur = 0;
        });

        projectiles.forEach(p => {
            ctx.save();
            ctx.translate(p.x, p.y);
            const rot = Math.atan2(p.vy, p.vx); ctx.rotate(rot);
            if (p.type === 'TELEPORT') {
                 ctx.fillStyle = "#0ff";
                 ctx.beginPath(); ctx.arc(0, 0, 4, 0, Math.PI*2); ctx.fill();
                 ctx.strokeStyle="#fff"; ctx.lineWidth=1; ctx.stroke();
            } else {
                ctx.fillStyle = WEAPON_DEFS[p.type].color; ctx.fillRect(-4, -2, 8, 4); 
            }
            ctx.restore();
            
            // Draw Trail
            if(showTracers && p.trail && p.trail.length > 0) {
                ctx.beginPath(); 
                ctx.strokeStyle = players.find(pl=>pl.id===p.owner)?.color || "#fff"; 
                ctx.lineWidth=2;
                
                // Logic to skip drawing lines across the gap
                p.trail.forEach((t, i) => { 
                    if(t.gap) return; // Don't draw gaps
                    // Start a new line if it's the first point OR the previous point was a gap
                    if(i===0 || (p.trail[i-1] && p.trail[i-1].gap)) {
                        ctx.moveTo(t.x, t.y);
                    } else {
                        ctx.lineTo(t.x, t.y); 
                    }
                });
                ctx.stroke();
            }
        });
        
        muzzleFlashes.forEach(mf => {
             ctx.save();
             ctx.translate(mf.x, mf.y);
             ctx.rotate(-mf.rad); 
             ctx.globalCompositeOperation = 'lighter';
             ctx.fillStyle = `rgba(255, 200, 50, ${mf.life/10})`;
             ctx.shadowBlur = 20; ctx.shadowColor = "#f80";
             ctx.beginPath(); ctx.arc(0, 0, 10 + (10-mf.life), 0, Math.PI*2); ctx.fill();
             ctx.restore();
        });

        explosions.forEach(ex => {
            if (!Number.isFinite(ex.x) || !Number.isFinite(ex.y) || !Number.isFinite(ex.r) || ex.r <= 0) return;

            ctx.save(); 
            ctx.globalCompositeOperation = 'lighter'; 
            ctx.globalAlpha = ex.alpha;
            let col = ex.color; if(ex.type === 'funky') col = `hsl(${Date.now()%360}, 100%, 50%)`;
            
            ctx.shadowBlur = 30; ctx.shadowColor = col;
            ctx.beginPath(); ctx.arc(ex.x, ex.y, ex.r * 1.2, 0, Math.PI*2);
            ctx.strokeStyle = col; ctx.lineWidth = 4; ctx.stroke();

            const rad = ctx.createRadialGradient(ex.x, ex.y, 0, ex.x, ex.y, ex.r);
            rad.addColorStop(0, "#fff"); rad.addColorStop(0.3, col); rad.addColorStop(1, "#000");
            ctx.fillStyle = rad; ctx.fill(); 
            ctx.restore();
        });

        particles.forEach(p => {
            ctx.globalCompositeOperation = 'lighter';
            ctx.fillStyle = p.color; ctx.globalAlpha = p.life;
            if (p.scale) {
                p.scale += 0.1;
                ctx.beginPath(); ctx.arc(p.x, p.y, p.scale, 0, Math.PI*2); ctx.fill();
            } else {
                ctx.fillRect(p.x, p.y, 3, 3);
            }
        });
        napalmParticles.forEach(p => {
            ctx.globalCompositeOperation = 'lighter';
            ctx.fillStyle = `rgba(255, ${Math.random()*200}, 0, 0.8)`; 
            ctx.beginPath(); ctx.arc(p.x, p.y, 3, 0, Math.PI*2); ctx.fill();
        });
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';

        textEffects.forEach(t => {
            ctx.font = "900 18px 'Segoe UI', Arial, sans-serif"; 
            ctx.textAlign = "center";
            ctx.strokeStyle = "rgba(0,0,0,0.9)";
            ctx.lineWidth = 5;
            ctx.strokeText(t.text, t.x, t.y);
            ctx.fillStyle = t.color;
            ctx.fillText(t.text, t.x, t.y);
        });
        
        ctx.restore();
    }

    function drawTank(p) {
        ctx.save(); 
        
        // --- RECOIL CALCULATION ---
        let shakeX = 0;
        let shakeY = 0;
        if (p.recoil > 0) {
            const rad = p.angle * (Math.PI / 180);
            const kick = p.recoil * 0.5; 
            shakeX = -Math.cos(rad) * kick;
            shakeY = Math.sin(rad) * kick;
            p.recoil--; 
        }
        
        ctx.translate(p.x + shakeX, p.y + shakeY);
        // ---------------------------
        
        // Shadow
        ctx.fillStyle = "rgba(0,0,0,0.5)";
        ctx.beginPath(); ctx.ellipse(0, 2, 12, 4, 0, 0, Math.PI*2); ctx.fill();
        
        // Dead Tank
        if(!p.alive) {
            ctx.fillStyle = "#444";
            ctx.beginPath(); ctx.moveTo(-15, 0); ctx.lineTo(15, 0); ctx.lineTo(5, -10); ctx.lineTo(-5, -8); ctx.fill();
            ctx.restore();
            return;
        }

        // --- PARACHUTE GRAPHIC (THE FIX) ---
        // Only draw if falling fast enough to take damage (>3) AND has inventory
        if(p.state === 'FALLING' && p.inventory.PARACHUTE > 0 && p.vy > 3) {
            ctx.fillStyle = "#eee"; ctx.beginPath(); ctx.arc(0, -35, 20, Math.PI, 0); ctx.fill();
            ctx.strokeStyle = "#fff"; ctx.lineWidth = 1;
            ctx.beginPath(); ctx.moveTo(-20, -35); ctx.lineTo(-5, -15); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(20, -35); ctx.lineTo(5, -15); ctx.stroke();
        }

        // Shield
        if(p.shield > 0) {
            ctx.strokeStyle = `rgba(100, 220, 255, ${0.4 + Math.sin(Date.now()*0.005)*0.2})`;
            ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, -12, 20, 0, Math.PI*2); ctx.stroke();
        }
        
        // Tank Body
        ctx.fillStyle = "#222"; ctx.beginPath(); ctx.roundRect(-14, -6, 28, 8, 3); ctx.fill();
        ctx.fillStyle = "#444"; [-10, -4, 2, 8].forEach(x => { ctx.beginPath(); ctx.arc(x, -2, 2, 0, Math.PI*2); ctx.fill(); });
        ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(0, -10, 10, Math.PI, 0); ctx.lineTo(12, -6); ctx.lineTo(-12, -6); ctx.fill();
        ctx.fillStyle = "rgba(255,255,255,0.2)"; ctx.beginPath(); ctx.arc(-4, -13, 3, 0, Math.PI*2); ctx.fill();
        
        // Barrel
        const rad = p.angle * (Math.PI/180);
        ctx.strokeStyle = "#999"; ctx.lineWidth = 5; ctx.lineCap = "round";
        ctx.beginPath(); ctx.moveTo(0,-10);
        
        // Barrel recoil (compresses slightly when firing)
        const barrelLen = 22 - (p.recoil > 0 ? 4 : 0); 
        ctx.lineTo(Math.cos(rad)*barrelLen, -10 - Math.sin(rad)*barrelLen);
        ctx.stroke();

        // Health Bar
        const hpW = 26;
        ctx.fillStyle = "#300"; ctx.fillRect(-hpW/2, -30, hpW, 4);
        ctx.fillStyle = "#0f0"; ctx.fillRect(-hpW/2, -30, hpW * (p.health/100), 4);
        
        // Name
        ctx.font = "bold 10px sans-serif"; ctx.textAlign = "center";
        ctx.strokeStyle = "black"; ctx.lineWidth = 2;
        ctx.strokeText(p.name, 0, -35);
        ctx.fillStyle = "#fff"; 
        ctx.fillText(p.name, 0, -35);
        ctx.restore();
    }

    // --- UTILS & LISTENERS ---

    function generateStars() { stars = []; for(let i=0; i<150; i++) stars.push({x: Math.random()*WIDTH, y:Math.random()*HEIGHT*0.7, size:Math.random()*1.5}); }
    function generateClouds() {
        clouds = [];
        const isRainy = currentEnv.weather === 'RAIN' || currentEnv.weather === 'SNOW';
        const density = isRainy ? 1.0 : 0.3; // Less clouds if clear
        
        // Layer 0: Back (Small, Slow)
        for(let i=0; i<8*density; i++) clouds.push({
            x: Math.random()*WIDTH, y: Math.random()*HEIGHT*0.3,
            w: 60+Math.random()*40, h: 30+Math.random()*15,
            speed: 0.1+Math.random()*0.1, color: "rgba(255,255,255,0.15)", layer: 0
        });
        // Layer 1: Mid
        for(let i=0; i<5*density; i++) clouds.push({
            x: Math.random()*WIDTH, y: Math.random()*HEIGHT*0.2,
            w: 90+Math.random()*50, h: 40+Math.random()*20,
            speed: 0.3+Math.random()*0.3, color: "rgba(255,255,255,0.3)", layer: 1
        });
        // Layer 2: Front (Big, Fast)
        for(let i=0; i<3*density; i++) clouds.push({
            x: Math.random()*WIDTH, y: Math.random()*HEIGHT*0.1,
            w: 120+Math.random()*60, h: 50+Math.random()*25,
            speed: 0.6+Math.random()*0.4, color: "rgba(255,255,255,0.5)", layer: 2
        });
    }
    
    function generateTerrain() {
        terrain = new Array(WIDTH).fill(0);
        let y = 900, slope = 0;
        for (let x = 0; x < WIDTH; x++) {
            slope += (Math.random() - 0.5) * 0.8; slope *= 0.96;
            if (slope > 2) slope = 2;
            if (slope < -2) slope = -2;
            y += slope;
            if (y > HEIGHT - 60) { y = HEIGHT - 60; slope = -1; }
            if (y < 400) { y = 400; slope = 1; }
            terrain[x] = y;
        }

        // Smooth a bit
        for (let i = 0; i < 3; i++) {
            for (let x = 1; x < WIDTH - 1; x++) {
                terrain[x] = (terrain[x - 1] + terrain[x] + terrain[x + 1]) / 3;
            }
        }

        // Blend the seam so wrap mode feels continuous.
        const w = 32;
        for (let j = 0; j < w; j++) {
            const t = 1 - (j / (w - 1));
            const L = j;
            const R = WIDTH - 1 - j;
            const avg = (terrain[L] + terrain[R]) * 0.5;
            terrain[L] = terrain[L] * (1 - t) + avg * t;
            terrain[R] = terrain[R] * (1 - t) + avg * t;
        }
    }
    // --- TORUS / WRAP HELPERS (used when worldWrap is enabled) ---
    function wrapX(x) {
        if (!worldWrap) return x;
        x = x % WIDTH;
        if (x < 0) x += WIDTH;
        return x;
    }
    function wrapXi(i) {
        if (!worldWrap) return Math.max(0, Math.min(WIDTH - 1, i));
        i = i % WIDTH;
        if (i < 0) i += WIDTH;
        return i;
    }
    function terrainIndex(x) {
        return wrapXi(Math.floor(x));
    }

    function getTerrainHeight(x) {
        return terrain[terrainIndex(x)];
    }

    // Override terrain modification helpers so explosions/dirt carve correctly across the seam in wrap mode.
    function modTerrain(cx, r, dir) {
        const rSq = r * r;
        const rCeil = Math.ceil(r);
        const base = Math.floor(cx);
        for (let d = -rCeil; d <= rCeil; d++) {
            const iUnwrapped = base + d;
            const dx = iUnwrapped - cx;
            const inside = rSq - dx * dx;
            if (inside <= 0) continue;

            const idx = worldWrap ? wrapXi(iUnwrapped) : iUnwrapped;
            if (!worldWrap && (idx < 0 || idx >= WIDTH)) continue;

            const dy = Math.sqrt(inside);
            terrain[idx] += (dy * dir);
            if (terrain[idx] > HEIGHT) terrain[idx] = HEIGHT;
            if (terrain[idx] < 0) terrain[idx] = 0;
        }
    }

    function applyExplosionToTerrain(ex) {
        const r = ex.r;
        const rSq = r * r;
        const rCeil = Math.ceil(r);
        const base = Math.floor(ex.x);

        for (let d = -rCeil; d <= rCeil; d++) {
            const xUnwrapped = base + d;
            const dx = xUnwrapped - ex.x;
            const inside = rSq - dx * dx;
            if (inside <= 0) continue;

            const idx = worldWrap ? wrapXi(xUnwrapped) : xUnwrapped;
            if (!worldWrap && (idx < 0 || idx >= WIDTH)) continue;

            const dy = Math.sqrt(inside);

            if (ex.type === 'dirt') {
                const targetY = ex.y - dy;
                if (targetY < terrain[idx]) terrain[idx] = targetY;
            } else if (ex.type !== 'napalm') {
                const targetY = ex.y + dy;
                if (targetY > terrain[idx]) terrain[idx] = targetY;
            }

            if (terrain[idx] > HEIGHT) terrain[idx] = HEIGHT;
            if (terrain[idx] < 0) terrain[idx] = 0;
        }
    }

    
	function generateBackground() {
    bgTerrain = [];
    
    // Random offset so every round looks different
    const seed = Math.random() * 10000;
    
    // Generate a wide strip to allow for scrolling/parallax
    for(let x = -WIDTH; x < WIDTH * 2; x += 15) {
        
        // 1. The "Base" Shape (Low frequency, High Amplitude)
        // This creates the big rises and falls of the mountain range
        const baseShape = Math.sin((x + seed) * 0.0015) * 250; 
        
        // 2. The "Details" (Higher frequency, Lower Amplitude)
        // This adds the rocky crags on top of the big shapes
        const detail = Math.sin((x + seed) * 0.005) * 40;
        
        // 3. A tiny bit of roughness
        const noise = (Math.random() - 0.5) * 10;
        
        // Combine them. 
        // HEIGHT - 350 pushes the mountains up so they look "High"
        const y = (HEIGHT - 350) + baseShape + detail + noise;
        
        bgTerrain.push({x: x, y: y});
    }
}
	
    function changeWind() { 
        let vary = (Math.random() - 0.5) * currentWindMode.change; 
        wind += vary;
        if (wind > currentWindMode.max) wind = currentWindMode.max;
        if (wind < -currentWindMode.max) wind = -currentWindMode.max;
        
        const pct = (wind/MAX_POSSIBLE_WIND)*100; 
        windFill.style.left = (50+Math.min(0,pct/2))+"%"; windFill.style.width = Math.abs(pct/2)+"%";
        windFill.style.backgroundColor = wind>0?"#4f4":"#f44";
        windText.innerText = "WIND: " + Math.round(Math.abs(pct));
    }
    
    function showTurnMsg(msg, color) { turnMsg.innerText = msg; turnMsg.style.color = color; turnMsg.classList.add('show-msg'); setTimeout(() => turnMsg.classList.remove('show-msg'), 1500); }
    function showTextEffect(x, y, text, color, life=60) { textEffects.push({x, y, text, color, life}); }
    
    function getPlayerRoleLabel(p) {
        if (!p) return '';
        if (p.type === 0) return 'Human';
        const t = p.type;
        if (t === -1) return 'CPU L0 (Moron)';
        if (t === 1) return 'CPU L1 (Easy)';
        if (t === 2) return 'CPU L2 (Medium)';
        if (t === 3) return 'CPU L3 (Hard)';
        if (t >= 4) return `CPU L${t} (Genius)`;
        return `CPU L${t}`;
    }

    function updateHUD() {
        hudContainer.innerHTML = '';
        players.forEach((p, i) => {
            const div = document.createElement('div');
            div.className = `player-badge ${i === currentPlayerIndex ? 'active' : ''} ${!p.alive ? 'dead' : ''}`;
            div.style.borderTop = `3px solid ${p.color}`;
            div.onclick = (e) => { 
                e.stopPropagation(); 
                showInventory(i); 
            };

            let teamBar = '';
            if (p.team > 0) {
                 teamBar = `<div class="team-indicator" style="background:${TEAM_COLORS[p.team]}"></div>`;
            }

            div.innerHTML = `
                <span class="badge-name">${p.name}</span>
                <span class=\"badge-meta\">${getPlayerRoleLabel(p)}</span>
                <span class=\"badge-hp\">${p.health}</span>
                ${p.shield > 0 ? `<span style="font-size:10px; color:#4af">+${p.shield}</span>` : ''}
                ${teamBar}
            `;
            hudContainer.appendChild(div);
        });
    }
    
    let currentTooltipCloseHandler = null;

    function showInventory(idx) {
        const p = players[idx];
        if(!p) return;
        
        if (currentTooltipCloseHandler) {
             window.removeEventListener('click', currentTooltipCloseHandler);
             currentTooltipCloseHandler = null;
        }
        
        let invList = [];
        if (p.inventory.PARACHUTE > 0) invList.push(`Parachute: ${p.inventory.PARACHUTE}`);
        if (p.inventory.GUIDANCE > 0) invList.push(`Guidance: ${p.inventory.GUIDANCE}`);
        
        for(let k in WEAPON_DEFS) {
            if(k === 'MISSILE') continue;
            if(p.inventory[k] > 0) invList.push(`${WEAPON_DEFS[k].name}: ${p.inventory[k]}`);
        }
        
        const text = invList.length > 0 ? invList.join('<br>') : "Empty Inventory";
        
        tooltip.innerHTML = `
            <h4 style="border-bottom:1px solid #444; margin-bottom:5px;">${p.name}'s Inventory</h4>
            <div class=\"inv-meta\">${getPlayerRoleLabel(p)}</div>
            <div style="font-size:11px; line-height:1.4;">${text}</div>
            <div style="margin-top:5px; font-size:9px; color:#666;">(Click elsewhere to close)</div>
        `;
        tooltip.style.display = 'block';
        tooltip.style.left = (window.innerWidth/2 - 100) + 'px';
        tooltip.style.top = (window.innerHeight/2 - 50) + 'px';
        tooltip.dataset.locked = "true";
        
        currentTooltipCloseHandler = (e) => {
            if (tooltip.contains(e.target)) return;
            tooltip.style.display = 'none'; 
            delete tooltip.dataset.locked;
            window.removeEventListener('click', currentTooltipCloseHandler);
            currentTooltipCloseHandler = null;
        };
        
        setTimeout(() => {
             window.addEventListener('click', currentTooltipCloseHandler);
        }, 50);
    }
    
    
