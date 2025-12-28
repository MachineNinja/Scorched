const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

// --- OPTIMIZATION GLOBALS ---
let terrainDirty = true;
const terrainCache = document.createElement('canvas');
const terrainCacheCtx = terrainCache.getContext('2d');

// --- WRAP / TORUS HELPERS ---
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
function _torusDist(ax, ay, bx, by) { return Math.hypot(_torusDeltaX(ax, bx), by - ay); }

// UI Refs
const turnMsg = document.getElementById('turnMessage');
const weaponSelect = document.getElementById('weapon-select');
const windFill = document.getElementById('wind-bar-fill');
const windText = document.getElementById('wind-val');
const shopScreen = document.getElementById('shop-screen');
const setupScreen = document.getElementById('setup-screen');
const hudContainer = document.getElementById('hud-container');
const fuelDisplay = document.getElementById('fuelDisplay');
const angleInput = document.getElementById('angleInput');
const powerInput = document.getElementById('powerInput');
const speedBtn = document.getElementById('speed-btn');
const tracerBtn = document.getElementById('tracer-btn');
const soundBtn = document.getElementById('sound-btn');
const pipBtn = document.getElementById('pip-btn');
const resumeBtn = document.getElementById('resume-btn');
const gameContainer = document.getElementById('game-container');
const gameWrapper = document.getElementById('game-wrapper');
const tooltip = document.getElementById('tooltip');
const timerDisplay = document.getElementById('timer-display');
const cam1Box = document.getElementById('cam1-box');
const cam2Box = document.getElementById('cam2-box');

// PIP Canvases
const cam1Canvas = document.getElementById('cam1');
const cam1Ctx = cam1Canvas.getContext('2d');
const cam2Canvas = document.getElementById('cam2');
const cam2Ctx = cam2Canvas.getContext('2d');

// Config
const HEIGHT = 1200; 
const GRAVITY = 0.2;
// Campaign can scale gravity per stage.
let gravityMultiplier = 1;
function gravityNow() { return GRAVITY * (typeof gravityMultiplier === 'number' ? gravityMultiplier : 1); }
const POWER_SCALAR = 3.8; 
const COLORS = ['#e55', '#4ef', '#5d5', '#fb4', '#d5e', '#aae', '#f8a', '#888']; 
const TEAM_COLORS = { 0: 'transparent', 1: '#f44', 2: '#48f', 3: '#4f4', 4: '#ff0' };
const TEAM_NAMES = { 0: 'No Team', 1: 'Red Team', 2: 'Blue Team', 3: 'Green Team', 4: 'Yellow Team' };
const MAX_POSSIBLE_WIND = 0.15; 

const WEAPON_DEFS = {
    MISSILE:    { name: "Missile", damage: 35, radius: 30, color: "#fff", price: 0, type: 'standard', desc: "Standard projectile." },
    NUKE:       { name: "Baby Nuke", damage: 90, radius: 140, color: "#f0f", price: 500, type: 'standard', desc: "Large blast radius." },
    MEGA_NUKE:  { name: "Mega Nuke", damage: 150, radius: 280, color: "#f8f", price: 2000, type: 'standard', desc: "Massive devastation." },
    MIRV:       { name: "MIRV", damage: 15, radius: 20, color: "#ff0", price: 350, type: 'split', splitCount: 4, spread: 2.0, desc: "Splits into 4 mini-missiles." },
    CLUSTER:    { name: "Cluster Bomb", damage: 8, radius: 15, color: "#0f0", price: 250, type: 'split', splitCount: 7, spread: 4.0, desc: "Splits into 7 mini-missiles." },
    NAPALM:     { name: "Napalm", damage: 15, radius: 60, color: "#f80", price: 400, type: 'napalm', desc: "Liquid fire flows downhill." }, 
    FUNKY:      { name: "Funky Bomb", damage: 55, radius: 70, color: "#f0f", price: 450, type: 'funky', desc: "Colorful explosion." },
    DEATHS:     { name: "Death's Head", damage: 120, radius: 45, color: "#444", price: 800, type: 'standard', desc: "High damage, small area." },
    DIRT:       { name: "Dirt Clod", damage: 5, radius: 50, color: "#864", price: 50, type: 'dirt', desc: "Creates land mass." },
    MEGA_DIRT:  { name: "Mega Dirt", damage: 10, radius: 100, color: "#642", price: 150, type: 'dirt', desc: "Creates a huge mountain." },
    DIGGER:     { name: "Digger", damage: 25, radius: 15, color: "#aaa", price: 150, type: 'digger', desc: "Tunnels through ground." },
    riot:       { name: "Riot Blast", damage: 0, radius: 90, color: "#fa0", price: 200, type: 'standard', desc: "Removes dirt, no damage." },
    LEAP:       { name: "LeapFrog", damage: 50, radius: 30, color: "#4f4", price: 400, type: 'leap', desc: "Bounces on impact." },
    ROLLER:     { name: "Roller", damage: 45, radius: 35, color: "#888", price: 300, type: 'roller', desc: "Rolls along the ground." },
    LASER:      { name: "Laser", damage: 60, radius: 4, color: "#f00", price: 200, type: 'laser', desc: "Focused beam of destruction." }, 
    TELEPORT:   { name: "Teleporter", damage: 0, radius: 0, color: "#0ff", price: 500, type: 'teleport', desc: "Move to impact location." },
    MINI_MISSILE: { name: "Mini", damage: 10, radius: 15, color: "#fff", price: 0, type: 'standard', desc: "Sub-munition." } 
};

const ITEM_DEFS = {
    SHIELD:    { name: "Shield Gen (+50)", price: 250, type: 'shield', amount: 50, desc: "Absorbs damage." },
    PARACHUTE: { name: "Parachute", price: 150, type: 'item', desc: "Prevents fall damage." },
    FUEL:      { name: "Fuel Tank (+20)", price: 100, type: 'fuel', amount: 20, desc: "More movement." },
    GUIDANCE_LITE: { name: "Trace (Lite)", price: 1500, type: 'item', desc: "Short trajectory preview. (1 Round)" },
    GUIDANCE:  { name: "Guidance (Full)", price: 6000, type: 'item', desc: "Full trajectory guide. (1 Round)" }
};

// Wind Configuration
const WIND_MODES = [
    { name: "BREEZE", max: 0.02, change: 0.005 },
    { name: "WINDY", max: 0.05, change: 0.02 },
    { name: "STORM", max: 0.08, change: 0.04 },
    { name: "HURRICANE", max: 0.15, change: 0.08 }
];

const QUOTES = {
    DEATH: ["Rest in Pieces", "System Failure", "Ouch.", "Blue Screen of Death", "Reformatting...", "Ashes to Ashes"],
    FIRE: ["Eat this!", "Incoming!", "Special Delivery", "Bye Bye", "Toasty!", "Catch!", "Sending Love"],
    HIT: ["Bullseye!", "Gotcha!", "Nailed it!", "Direct Hit!"]
};

const ENVIRONMENTS = [
    { name: "Classic", celestial: "MOON", skyStart: "#050a15", skyEnd: "#152030", ground: ["#2a8", "#642", "#211"], grass: false, weather: "CLEAR" }, 
    { name: "Sunset",  celestial: "SUN", skyStart: "#412", skyEnd: "#a52", ground: ["#321", "#532", "#111"], grass: false, weather: "CLEAR", sunY: 500 }, 
    { name: "Meadow",  celestial: "SUN", skyStart: "#4af", skyEnd: "#8df", ground: ["#4b4", "#763", "#432"], grass: true, weather: "CLEAR" },
    { name: "Tundra",  celestial: "SUN", skyStart: "#dde", skyEnd: "#aab", ground: ["#fff", "#aad", "#889"], grass: false, weather: "SNOW", iceCaps: true }, 
    { name: "Alien",   celestial: "ALIEN_MOONS", skyStart: "#101", skyEnd: "#202", ground: ["#828", "#414", "#202"], grass: false, weather: "RAIN" }, 
    { name: "Desert",  celestial: "SUN", skyStart: "#448", skyEnd: "#88d", ground: ["#db4", "#a93", "#642"], grass: false, weather: "CLEAR" },
    { name: "Midnight",celestial: "MOON", skyStart: "#000", skyEnd: "#112", ground: ["#334", "#112", "#001"], grass: false, weather: "CLEAR" },
    { name: "Rainy",   celestial: "MOON", skyStart: "#112", skyEnd: "#223", ground: ["#334", "#112", "#001"], grass: false, weather: "RAIN" }
];

const AI_DIFFICULTY_NAMES = {
    0: "HUMAN",
    "-1": "CPU (Moron)",
    1: "CPU (Easy)",
    2: "CPU (Med)",
    3: "CPU (Hard)",
    4: "CPU (Genius)"
};

// State
let WIDTH = 800;
let terrain = [];
let bgTerrain = [];
let players = [];
let projectiles = [];
let explosions = [];
let particles = [];
let stars = [];
let shootingStars = []; 
let clouds = [];
let rainParticles = []; 
let textEffects = [];
let lasers = []; 
let napalmParticles = [];
let muzzleFlashes = []; 
let currentPlayerIndex = 0;
let gameState = 'SETUP';
let lastGameState = 'IDLE';
let wind = 0; 
let shakeTimer = 0;
let lightningTimer = 0; 
let roundNumber = 0;
let currentTurnId = 0; 
let currentEnv = ENVIRONMENTS[0];
let gameSpeed = 1;
let holdInterval = null;
let view = { x: 0, y: 0, scale: 0.5, isDragging: false, lastX: 0, lastY: 0 }; 
let showTracers = true;
let terrainCanvas = null; 
let isGodMode = false;
let worldWrap = false;
let currentWindMode = WIND_MODES[1];
let soundEnabled = true;
let pipEnabled = true; 
let audioCtx = null;
let sunClicks = 0;
let roundDeathOrder = [];
let turnTimeLimit = 30;
let timeLeft = 0;
let isTerrainSettling = false;
let settleTimeout = 0; 
let stabilityStreak = 0;
let liquidPixels = []; 

// Action Cam State
let actionCamTarget = {x: 0, y: 0};
let damageHighlight = null;
let lastActionLocation = null;


// --- UTILS (Hoisted) ---
// Note: These are overridden in render.js to handle wrapping logic and updating the cache!
function modTerrain(cx, r, dir) {
    // See render.js for active implementation
}

function applyExplosionToTerrain(ex) {
    // See render.js for active implementation
}

function applyDamage(p, amount) {
    let hpDmg = amount;
    if(p.shield > 0) {
        const absorb = Math.min(p.shield, amount);
        p.shield -= absorb;
        hpDmg -= absorb;
    }
    p.health -= hpDmg;
    playSound('hit');
    
    damageHighlight = { x: p.x, y: p.y, timer: 120 };
    lastActionLocation = { x: p.x, y: p.y }; 
    
    if(p.health <= 0) {
        p.health = 0; 
        p.alive = false;
        p.trails = [];
        if (!roundDeathOrder.includes(p.id)) roundDeathOrder.push(p.id);
        const quote = QUOTES.DEATH[Math.floor(Math.random() * QUOTES.DEATH.length)];
        showTextEffect(p.x, p.y-50, quote, "#aaa", 180);
        createExplosion(p.x, p.y, 'DEATHS', -1);
        return true;
    } else {
        showTextEffect(p.x, p.y-40, `-${amount}`, "#f00", 120);
        return false;
    }
}

function createExplosion(x, y, type, ownerId) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;

    const stats = WEAPON_DEFS[type] || WEAPON_DEFS.MISSILE;
    shakeTimer = (type.includes('NUKE') || type === 'DEATHS') ? 25 : 6;

    lastActionLocation = { x: x, y: y };

    explosions.push({
        x: x, y: y, r: 1, maxR: stats.radius,
        speed: stats.type === 'napalm' ? 4 : 3,
        growing: true, color: stats.color,
        damage: stats.damage, ownerId: ownerId, alpha: 1, type: stats.type
    });

    if (stats.type === 'napalm') {
    // Spawn Cellular Automata Liquid Pixels
    for(let i=0; i<40; i++) {
        liquidPixels.push({
            x: x + (Math.random()-0.5) * 20, 
            y: y - 10, // Start slightly up
            life: 300 + Math.random() * 200, // Lasts 5-8 seconds
            color: `hsl(${10 + Math.random()*40}, 100%, 50%)` // Orange/Yellow variance
        });
    }
    } else if (type === 'MEGA_NUKE') {
            for(let i=0; i<40; i++) {
            particles.push({
                x: x + (Math.random()-0.5)*40,
                y: y,
                vx: (Math.random()-0.5)*2,
                vy: -2 - Math.random()*3,
                life: 100 + Math.random()*50,
                color: '#fff',
                scale: 2
            });
        }
    }

    // Call modTerrain (which is overridden in render.js to handle the dirty flag)
    if(stats.type === 'dirt') modTerrain(x, stats.radius, -1);
    else if(stats.type === 'napalm') { /* Flow only */ }
    else if (stats.type === 'teleport') { /* No terrain mod */ }
    else modTerrain(x, stats.radius, 1);

    const pCount = (type.includes('NUKE')) ? 50 : 20;
    for(let i=0; i<pCount; i++) {
        let col = stats.color;
        if(stats.type === 'funky') col = `hsl(${Math.random()*360}, 100%, 50%)`;
        particles.push({
            x:x, y:y, vx:(Math.random()-0.5)*10, vy:(Math.random()-1)*10,
            life:1.0, color: col
        });
    }
}

function dealDamage(ex) {
    if (ex.type === 'teleport') return;

    players.forEach(p => {
        if(!p.alive) return;
        const dist = _torusDist(ex.x, ex.y, p.x, p.y);
        if(dist < ex.r + 15) {
            let rawDmg = Math.floor(ex.damage * (1 - dist/(ex.r+20)));
            if (rawDmg > 0) {
                // Campaign passive: reduce self-damage.
                if (ex.ownerId !== undefined && ex.ownerId === p.id && typeof campaignGetSelfDamageMultiplier === 'function') {
                    try {
                        rawDmg = Math.floor(rawDmg * (Number(campaignGetSelfDamageMultiplier()) || 1));
                    } catch (_) { /* ignore */ }
                }

                const killed = applyDamage(p, rawDmg);
                if(ex.ownerId !== undefined && ex.ownerId !== p.id) {
                    const att = players.find(pl => pl.id === ex.ownerId);
                    if(att) {
                        if (p.team !== 0 && p.team === att.team) {
                        } else {
                            const earned = rawDmg * 15;
                            att.money += earned;
                            att.roundEarnings += earned;
                            if (killed) {
                                const bonus = 1000;
                                att.money += bonus;
                                att.roundEarnings += bonus;
                                showTextEffect(att.x, att.y - 70, `KILL BONUS +$${bonus}`, "#fb0", 180);
                            }
                        }
                    }
                }
            }
        }
    });
    updateHUD();
}


// --- SETUP ---
let setupSlots = [
    { name: "COMMANDER", type: 0, team: 0 },
    { name: "HAL-9000", type: 2, team: 0 }
];

function showSetup() {
    if(gameState !== 'SETUP') lastGameState = gameState; 
    gameState = 'SETUP';
    setupScreen.style.display = 'flex';
    shopScreen.style.display = 'none';
    resumeBtn.style.display = roundNumber > 0 ? 'block' : 'none';
    renderSetupSlots();
    try { if (typeof onGameModeChanged === 'function') onGameModeChanged(); } catch (_) { /* ignore */ }
}

function resumeGame() {
    gameState = lastGameState;
    setupScreen.style.display = 'none';
    if(gameState === 'SHOP') shopScreen.style.display = 'flex';
}

function renderSetupSlots() {
    const container = document.getElementById('setup-players-container');
    if(!container) return; 
    container.innerHTML = '';
    setupSlots.forEach((slot, idx) => {
        const div = document.createElement('div');
        div.className = 'setup-row';
        div.innerHTML = `
            <div style="width:24px; height:24px; background:${COLORS[idx % COLORS.length]}; border:1px solid #fff; box-shadow:0 0 5px ${COLORS[idx % COLORS.length]};"></div>
            <input type="text" class="setup-input" value="${slot.name}" onchange="updateSlot(${idx}, 'name', this.value)" style="width:140px;">
            <select class="setup-input" onchange="updateSlot(${idx}, 'type', this.value)" style="width:120px;">
                <option value="0" ${slot.type==0?'selected':''}>HUMAN</option>
                <option value="-1" ${slot.type==-1?'selected':''}>CPU (MORON)</option>
                <option value="1" ${slot.type==1?'selected':''}>CPU (EASY)</option>
                <option value="2" ${slot.type==2?'selected':''}>CPU (MED)</option>
                <option value="3" ${slot.type==3?'selected':''}>CPU (HARD)</option>
                <option value="4" ${slot.type==4?'selected':''}>CPU (GENIUS)</option>
            </select>
            <select class="setup-input" onchange="updateSlot(${idx}, 'team', this.value)" style="width:100px; color:${TEAM_COLORS[slot.team] || '#fff'}">
                <option value="0" style="color:#fff">NO TEAM</option>
                <option value="1" style="color:#f44">RED</option>
                <option value="2" style="color:#48f">BLUE</option>
                <option value="3" style="color:#4f4">GREEN</option>
                <option value="4" style="color:#ff0">YELLOW</option>
            </select>
        `;
        container.appendChild(div);
    });
}

function updateSlot(idx, field, val) {
    if(field === 'type') val = parseInt(val);
    if(field === 'team') val = parseInt(val);
    setupSlots[idx][field] = val;
    if(field === 'team') renderSetupSlots();
}

function addPlayerSlot() {
    if(setupSlots.length < 10) {
        setupSlots.push({ name: `CPU ${setupSlots.length}`, type: 2, team: 0 });
        renderSetupSlots();
    }
}

function removePlayerSlot() {
    if(setupSlots.length > 2) {
        setupSlots.pop();
        renderSetupSlots();
    }
}

function startGameFromSetup() {
    initAudio();

    // Campaign entry
    const modeSel = document.getElementById('game-mode-select');
    if (modeSel && modeSel.value === 'CAMPAIGN' && typeof startCampaignFromSetup === 'function') {
        setupScreen.style.display = 'none';
        gameState = 'CAMPAIGN';
        startCampaignFromSetup();
        return;
    }

    setupScreen.style.display = 'none';
    const budgetElem = document.getElementById('start-budget');
    const budget = budgetElem ? parseInt(budgetElem.value) || 1000 : 1000;
    
    const wModeIdx = parseInt(document.getElementById('wind-mode-select').value);
    currentWindMode = WIND_MODES[wModeIdx];
    
    const timerSetting = document.getElementById('shot-clock-setting');
    turnTimeLimit = timerSetting ? (parseInt(timerSetting.value) || 30) : 30;
    
    const wrapEl = document.getElementById('wrap-toggle');
    worldWrap = wrapEl ? wrapEl.checked : false;
    
    // --- VIEWPORT RESIZING ---
    const wrapRect = gameWrapper.getBoundingClientRect();
    WIDTH = Math.max(2000, Math.floor(wrapRect.width), setupSlots.length * 300);
    gameContainer.style.width = WIDTH + "px";
    gameContainer.style.height = HEIGHT + "px"; 
    canvas.width = WIDTH;
    canvas.height = HEIGHT;

    // --- OPTIMIZATION RESIZE ---
    terrainCache.width = WIDTH;
    terrainCache.height = HEIGHT;
    terrainDirty = true;
    
    // --- CAMERA SETUP ---
    view.scale = 0.5; // Default Zoom Out
    // Align ground level (bottom of map) with bottom of view
    const visibleHeight = wrapRect.height / view.scale;
    view.y = -(HEIGHT - visibleHeight);
    if(view.y > 0) view.y = 0; // Don't scroll past top
    
    // Center X
    const visibleWidth = wrapRect.width / view.scale;
    view.x = -((WIDTH / 2) - (visibleWidth / 2));
    
    updateView();

    players = setupSlots.map((slot, i) => {
        const p = createPlayer(i, slot.name, COLORS[i % COLORS.length], slot.type, slot.team);
        p.money = budget;
        return p;
    });
    
    roundNumber = 0;
    isGodMode = false;
    openShop();
}

function createPlayer(id, name, color, type, team) {
    const inv = { PARACHUTE: 0, GUIDANCE: 0, GUIDANCE_LITE: 0 };
    for(let k in WEAPON_DEFS) inv[k] = (k === 'MISSILE' ? Infinity : 0);

    return {
        id: id, name: name, color: color, type: type, team: team || 0,
        x: 0, y: 0, angle: type === 0 ? 45 : (id % 2 === 0 ? 45 : 135), power: 60,
        health: 100, shield: 0, maxShield: 0, money: 0, alive: true, fuel: 5,
        selectedWeapon: 'MISSILE',
        inventory: inv,
        state: 'IDLE', vy: 0,
        activeGuidance: 'NONE',
        roundEarnings: 0, // TRACKING
        trails: [],
        movingDir: 0 
    };
}

// --- AUDIO ---
function initAudio() {
    if (!audioCtx) {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (audioCtx.state === 'suspended') {
        audioCtx.resume();
    }
}

function toggleSound() {
    soundEnabled = !soundEnabled;
    soundBtn.className = soundEnabled ? 'active' : '';
    soundBtn.innerText = soundEnabled ? 'SOUND ON' : 'SOUND OFF';
}

function togglePIP() {
    pipEnabled = !pipEnabled;
    pipBtn.className = pipEnabled ? 'active' : '';
    pipBtn.innerText = pipEnabled ? 'CAMS ON' : 'CAMS OFF';
}

function playSound(type) {
    if (!soundEnabled || !audioCtx) return;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    const now = audioCtx.currentTime;

    if (type === 'fire') {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(150, now);
        osc.frequency.exponentialRampToValueAtTime(40, now + 0.3);
        gain.gain.setValueAtTime(0.3, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.3);
        osc.start(now);
        osc.stop(now + 0.3);
    } else if (type === 'explosion') {
        osc.type = 'square';
        osc.frequency.setValueAtTime(50, now);
        osc.frequency.exponentialRampToValueAtTime(10, now + 0.4);
        gain.gain.setValueAtTime(0.5, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.4);
        osc.start(now);
        osc.stop(now + 0.4);
    } else if (type === 'hit') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(600, now);
        gain.gain.setValueAtTime(0.2, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.1);
        osc.start(now);
        osc.stop(now + 0.1);
    } else if (type === 'move') { 
            osc.type = 'sine';
            osc.frequency.setValueAtTime(100, now);
            gain.gain.setValueAtTime(0.1, now);
            gain.gain.linearRampToValueAtTime(0, now + 0.05);
            osc.start(now);
            osc.stop(now + 0.05);
    } else if (type === 'ui') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(800, now);
        gain.gain.setValueAtTime(0.1, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.05);
        osc.start(now);
        osc.stop(now + 0.05);
    } else if (type === 'start') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(400, now);
        osc.frequency.linearRampToValueAtTime(600, now + 0.2);
        gain.gain.setValueAtTime(0.2, now);
        gain.gain.linearRampToValueAtTime(0, now + 0.4);
        osc.start(now);
        osc.stop(now + 0.4);
    } else if (type === 'teleport') {
        osc.type = 'square';
        osc.frequency.setValueAtTime(800, now);
        osc.frequency.linearRampToValueAtTime(200, now + 0.3);
        gain.gain.setValueAtTime(0.3, now);
        gain.gain.linearRampToValueAtTime(0, now + 0.3);
        osc.start(now);
        osc.stop(now + 0.3);
    }
}