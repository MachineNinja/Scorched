// Campaign mode (League ladder) for Scorched Redux
// Solo campaign: win 10 stages vs CPU, earn Scrap, buy passives, face a final boss.

(function () {
  'use strict';

  // --------- helpers ---------
  function $(id) { return document.getElementById(id); }

  function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }

  // JSON deep clone that preserves Infinity.
  function deepClone(obj) {
    return JSON.parse(
      JSON.stringify(obj, (k, v) => (v === Infinity ? '__INF__' : v)),
      (k, v) => (v === '__INF__' ? Infinity : v)
    );
  }

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function mixSeed(seed, salt) {
    // A simple integer mix (32-bit)
    let x = (seed ^ (salt * 0x9E3779B9)) >>> 0;
    x ^= x >>> 16;
    x = Math.imul(x, 0x7FEB352D) >>> 0;
    x ^= x >>> 15;
    x = Math.imul(x, 0x846CA68B) >>> 0;
    x ^= x >>> 16;
    return x >>> 0;
  }

  function pick(rng, arr) {
    return arr[Math.floor(rng() * arr.length)];
  }

  function fmtMoney(n) {
    const v = Math.floor(Number(n) || 0);
    return '$' + v.toString();
  }

  function plural(n, s, p) {
    return n === 1 ? s : (p || (s + 's'));
  }

  // --------- state ---------
  const CAMPAIGN = {
    active: false,
    season: 1,
    seasonSeed: 0,
    stage: 1,
    stageSeed: 0,
    scrap: 0,
    purchasesThisStage: 0,
    checkpoint: null,

    // meta
    sponsor: 'UNKNOWN',
    rival: 'UNKNOWN',
    bossVariant: 'SHOWBOAT',

    // persistent human blueprint
    humanName: 'COMMANDER',
    startingBudget: 2000,

    // stage runtime modifiers
    stageMods: {
      shopDiscounts: {}, // key -> mult
      shopPriceMult: 1,
      shopTier: 4,
      shopBan: new Set(),
      gravityMult: 1,
      windModeIdx: 1,
      shotClock: 30,
      wrap: false,
      cpuBudget: 1500,
      cpuCount: 1,
      cpuTypes: [],
      cpuTeamMode: 'NONE', // NONE | TEAM
      boss: false,
    },

    passives: {
      PLATING: 0,
      SPONSOR: 0,
      COUPONS: 0,
      SHIELD: 0,
      FUELCAP: 0,
      SELFDAMP: 0,
    },
  };

  window.CAMPAIGN = CAMPAIGN;

  const SPONSORS = [
    'Crater-Cola',
    'BoomCo',
    'SiltMart',
    'Obsidian Energy',
    'Wormwood Wireless',
    'Shrapnel Savings',
    'NapalmNosh',
    'RadRoast Coffee'
  ];

  const RIVALS = [
    'Captain Petty',
    'Sir Salty',
    'Princess Problems',
    'Dr. Overcompensate',
    'The Beige Menace',
    'Baron Von Tryhard',
    'The Spreadsheet Sniper',
    'Lieutenant Loudmouth'
  ];

  const BOSS_VARIANTS = ['BURIER', 'TRENCH_ARTIST', 'WALL_BUILDER'];

  // --------- stage definitions ---------
  function buildStageDefs() {
    const rng = mulberry32(CAMPAIGN.seasonSeed);
    const sponsor = CAMPAIGN.sponsor;
    const rival = CAMPAIGN.rival;

    // Small replayability: rotate a couple of “specials” each season.
    const seasonSpecials = [
      { key: 'DIRT', mult: 0.7, label: 'Terrain toys on sale' },
      { key: 'DIGGER', mult: 0.75, label: 'Digging equipment blowout' },
      { key: 'NAPALM', mult: 0.8, label: 'Arson appreciation week' },
      { key: 'CLUSTER', mult: 0.8, label: 'Shrapnel festival pricing' },
      { key: 'riot', mult: 0.75, label: 'Riot control clearance' },
      { key: 'LASER', mult: 0.75, label: 'Laser lease returns' },
    ];

    const s1 = pick(rng, seasonSpecials);
    const s2 = pick(rng, seasonSpecials);

    const defs = [
      {
        id: 1,
        name: 'Rookie Qualifier',
        format: '1v1',
        cpuTypes: [1],
        cpuTeamMode: 'NONE',
        windModeIdx: 1,
        shotClock: 35,
        wrap: false,
        gravityMult: 1,
        shopTier: 2,
        shopDiscounts: { [s1.key]: s1.mult },
        scrapReward: 6,
        pre: [
          `{SPONSOR} welcomes you to the League. They say you're “promising.” They also say that about mildew.`,
          `Your first opponent is basically a training dummy with opinions. Please disappoint them quickly.`,
        ],
        win: [
          `Congrats. The crowd clapped like it was a charity event.`,
          `{SPONSOR} is thrilled. They love winners, and you barely qualify.`,
        ],
        loss: [
          `You lost to the warm-up act. The League is already laughing.`,
          `Even the wind looked embarrassed for you. Retry.`,
        ]
      },
      {
        id: 2,
        name: 'Windy Audition',
        format: '1v1',
        cpuTypes: [2],
        cpuTeamMode: 'NONE',
        windModeIdx: 2,
        shotClock: 30,
        wrap: false,
        gravityMult: 1,
        shopTier: 2,
        shopDiscounts: { [s2.key]: s2.mult },
        scrapReward: 7,
        pre: [
          `The League crank-wrenched the wind machine to “annoying.” It's sponsored by {SPONSOR}, of course.`,
          `Aim like you mean it. Or don't, and become a cautionary tale.`,
        ],
        win: [
          `Nice. The wind tried to sabotage you and still failed.`,
          `{RIVAL} is in the stands taking notes. They're writing “lucky.”`,
        ],
        loss: [
          `You got outplayed by air. Literal air.`,
          `{RIVAL} just posted a clip titled “Gravity's Favorite Idiot.” Retry.`,
        ]
      },
      {
        id: 3,
        name: 'Double Trouble',
        format: '1v2 (team)',
        cpuTypes: [1, 1],
        cpuTeamMode: 'TEAM',
        windModeIdx: 1,
        shotClock: 30,
        wrap: false,
        gravityMult: 1,
        shopTier: 3,
        shopDiscounts: { 'PARACHUTE': 0.85 },
        scrapReward: 8,
        pre: [
          `Two opponents. One brain between them. Don't let them borrow yours.`,
          `The League calls this “content.” You call it “annoying.” Same thing.`,
        ],
        win: [
          `You beat the tag-team of disappointment. Excellent.`,
          `The announcer said “clinical.” The medic said “unnecessary.”`,
        ],
        loss: [
          `You got jumped by the bargain-bin duo. That's on you.`,
          `Retry. And maybe stop shooting your own face.`,
        ]
      },
      {
        id: 4,
        name: 'Wraparound Circus',
        format: '1v1',
        cpuTypes: [2],
        cpuTeamMode: 'NONE',
        windModeIdx: 1,
        shotClock: 28,
        wrap: true,
        gravityMult: 1,
        shopTier: 3,
        shopDiscounts: { 'GUIDANCE_LITE': 0.85 },
        scrapReward: 9,
        pre: [
          `The arena now wraps. Yes, shots can come back around. So can consequences.`,
          `If you don't understand wrap physics, the ground will teach you. Repeatedly.`,
        ],
        win: [
          `Wrap or no wrap, you still found their tank. Big brain moment.`,
          `{SPONSOR} wants a replay for the ad break. Smile while you explode people.`,
        ],
        loss: [
          `You got hit from behind. By your own incompetence.`,
          `Retry. Read the room. It's circular.`,
        ]
      },
      {
        id: 5,
        name: 'Hard Lessons',
        format: '1v1',
        cpuTypes: [3],
        cpuTeamMode: 'NONE',
        windModeIdx: 2,
        shotClock: 25,
        wrap: false,
        gravityMult: 1,
        shopTier: 4,
        shopPriceMult: 1.0,
        shopDiscounts: { 'FUEL': 0.85 },
        shopSurcharges: { 'SHIELD': 1.25 },
        scrapReward: 10,
        pre: [
          `Welcome to the part where the League stops pretending it's fair.`,
          `{RIVAL} says you're “overrated.” They spelled it right, sadly.`,
        ],
        win: [
          `You survived the first real opponent. The crowd can't decide if you're good or just stubborn.`,
          `Your sponsor is ecstatic. Mostly because they can charge more now.`,
        ],
        loss: [
          `That was a lesson. You paid tuition with your tank.`,
          `Retry. Try learning faster than you explode.`,
        ]
      },
      {
        id: 6,
        name: 'Free-for-All Night',
        format: '1v3 FFA',
        cpuTypes: [2, 2, 1],
        cpuTeamMode: 'NONE',
        windModeIdx: 1,
        shotClock: 28,
        wrap: false,
        gravityMult: 1,
        shopTier: 4,
        shopDiscounts: { 'CLUSTER': 0.85 },
        scrapReward: 11,
        pre: [
          `Three opponents. No teams. No mercy. No refunds.`,
          `The smart play is to let them fight. The fun play is to start problems. Choose wisely.`,
        ],
        win: [
          `You outlasted a pack of hooligans. Somehow you're the most stable person here.`,
          `{RIVAL} is furious. Good. Let it marinate.`,
        ],
        loss: [
          `You got third-partied. Like your dating life.`,
          `Retry. And maybe stop being the easiest target.`,
        ]
      },
      {
        id: 7,
        name: 'Terrain Terror',
        format: '1v2 (team)',
        cpuTypes: [2, 3],
        cpuTeamMode: 'TEAM',
        windModeIdx: 2,
        shotClock: 26,
        wrap: true,
        gravityMult: 1,
        shopTier: 4,
        shopDiscounts: { 'DIRT': 0.7, 'MEGA_DIRT': 0.75, 'DIGGER': 0.85 },
        scrapReward: 12,
        pre: [
          `Tonight's theme is “terrain abuse.” The dirt is the third player.`,
          `If they bury you, it's comedy. If you bury them, it's strategy. That's League logic.`,
        ],
        win: [
          `You made the landscape regret existing. Beautiful work.`,
          `{SPONSOR} asked for “less collateral.” You laughed. Correct response.`,
        ],
        loss: [
          `You died under two enemies and a metric ton of dirt. At least you're grounded.`,
          `Retry. Bring a shovel. Or a personality.`,
        ]
      },
      {
        id: 8,
        name: 'Low-Gravity Showcase',
        format: '1v1',
        cpuTypes: [3],
        cpuTeamMode: 'NONE',
        windModeIdx: 1,
        shotClock: 27,
        wrap: false,
        gravityMult: 0.75,
        shopTier: 4,
        shopDiscounts: { 'GUIDANCE': 0.85, 'LASER': 0.85 },
        scrapReward: 13,
        pre: [
          `Gravity's taking the night off. Your mistakes will travel farther.`,
          `The announcer says “graceful arcs.” You say “please don't hit me.”`,
        ],
        win: [
          `Nice. In low-g you still managed to land hits. That's called “competence.” Rare.`,
          `{RIVAL} is sweating. It might be fear. It might be grease.`,
        ],
        loss: [
          `You floated into disaster like it was a lifestyle choice.`,
          `Retry. Use the extra airtime to think.`,
        ]
      },
      {
        id: 9,
        name: 'Genius Hour',
        format: '1v2 (team)',
        cpuTypes: [3, 4],
        cpuTeamMode: 'TEAM',
        windModeIdx: 3,
        shotClock: 24,
        wrap: true,
        gravityMult: 1,
        shopTier: 4,
        shopDiscounts: { 'NAPALM': 0.85 },
        scrapReward: 14,
        pre: [
          `The League put two brains on the field. Unfair. You've only got one.`,
          `Hurricane wind, wrap walls, and {RIVAL} commentating live. This is a hate crime.`,
        ],
        win: [
          `You beat a hard and a genius. That's not luck. That's menace.`,
          `{RIVAL} is silent. That's your real trophy.`,
        ],
        loss: [
          `You got styled on. The highlight reel is meaner than I am.`,
          `Retry. And stop giving them free geometry lessons.`,
        ]
      },
      {
        id: 10,
        name: 'Finals: The Boss',
        format: '1v1 BOSS',
        cpuTypes: [4],
        cpuTeamMode: 'NONE',
        windModeIdx: 2,
        shotClock: 24,
        wrap: true,
        gravityMult: 1,
        shopTier: 4,
        shopDiscounts: { 'MEGA_NUKE': 0.85 },
        scrapReward: 20,
        boss: true,
        pre: [
          `Finals night. The cameras are rolling. So is {RIVAL}'s mouth.`,
          `The Boss does “exhibition plays.” That means they cheat with style.`,
          `Win this and {SPONSOR} will call you “family.” That's not a compliment.`,
        ],
        win: [
          `Champion. The League hates you for it. Perfect.`,
          `{RIVAL} tried to clap and pulled something.`,
        ],
        loss: [
          `The Boss turned you into a cautionary statistic.`,
          `Retry. You're one win away from being unbearable. Earn it.`,
        ]
      },
    ];

    // Store boss variant for season flavor.
    CAMPAIGN.bossVariant = pick(rng, BOSS_VARIANTS);

    // Minor: random “crowd mood” line injection (replayability).
    const crowdMood = pick(rng, [
      'The crowd is bloodthirsty.',
      'The crowd is bored. Fix that.',
      'The crowd is chanting your name wrong.',
      'The crowd is booing someone. Could be you.',
    ]);

    defs.forEach((d) => {
      d.pre = d.pre.concat([crowdMood]);
    });

    return defs;
  }

  let STAGES = [];

  function formatLines(lines) {
    const rep = {
      '{SPONSOR}': CAMPAIGN.sponsor,
      '{RIVAL}': CAMPAIGN.rival,
    };
    return lines.map((s) => {
      let out = String(s);
      for (const k in rep) out = out.split(k).join(rep[k]);
      return out;
    });
  }

  // --------- UI helpers ---------

// --------- Announcer chat bubbles ---------
const CHAT_SPEAKERS = {
  CHIP: { key: 'CHIP', cls: 'sp-chip', name: 'CHIP STATIC', initials: 'CS' },
  PENNY: { key: 'PENNY', cls: 'sp-penny', name: 'PENNY BLAST', initials: 'PB' },
  GLORIA: { key: 'GLORIA', cls: 'sp-gloria', name: 'GLORIA BLAMMO', initials: 'GB' },
  DUKE: { key: 'DUKE', cls: 'sp-duke', name: 'DUKE “ANGLE”', initials: 'DA' },
  COMMISSIONER: { key: 'COMMISSIONER', cls: 'sp-commissioner', name: 'COMMISSIONER', initials: 'CM' },
  ANNOUNCER: { key: 'ANNOUNCER', cls: 'sp-chip', name: 'BROADCAST', initials: 'TV' },
};

let chatToken = 0;
let chatFastForward = false;

function chatSpeakerCycle(context, stageDef) {
  const boss = stageDef && stageDef.boss;
  if (context === 'PRE') {
    if (boss) return ['CHIP', 'PENNY', 'COMMISSIONER', 'GLORIA'];
    return ['CHIP', 'PENNY', 'GLORIA'];
  }
  if (context === 'WIN') {
    if (boss) return ['CHIP', 'PENNY', 'GLORIA'];
    return ['CHIP', 'PENNY', 'GLORIA', 'DUKE'];
  }
  if (context === 'LOSS') return ['PENNY', 'CHIP', 'GLORIA', 'DUKE'];
  if (context === 'COMPLETE') return ['CHIP', 'PENNY', 'GLORIA'];
  return ['ANNOUNCER'];
}

function makeChatItems(lines, context, stageDef) {
  const cycle = chatSpeakerCycle(context, stageDef);
  return (lines || []).map((t, i) => {
    const text = String(t);
    // If the rival's name appears, force DUKE voice.
    const hasRival = CAMPAIGN && CAMPAIGN.rival && text.toLowerCase().includes(String(CAMPAIGN.rival).toLowerCase());
    // If commissioner/boss flavor is mentioned, force COMMISSIONER voice.
    const hasCommish = /commissioner|engagement|terrain will be|drama/i.test(text);

    let sp = cycle[i % cycle.length] || 'ANNOUNCER';
    if (hasRival) sp = 'DUKE';
    if (hasCommish) sp = 'COMMISSIONER';
    return { speaker: sp, text };
  });
}

function clearAndBuildChatContainer(targetEl) {
  if (!targetEl) return null;
  targetEl.innerHTML = '';
  const wrap = document.createElement('div');
  wrap.className = 'announcer-chat';
  targetEl.appendChild(wrap);

  const hint = document.createElement('div');
  hint.className = 'announcer-chat-hint';
  hint.textContent = 'Click to skip text animation';
  targetEl.appendChild(hint);

  // Install skip handler once per element
  if (!targetEl._chatSkipInstalled) {
    targetEl._chatSkipInstalled = true;
    targetEl.addEventListener('click', () => { chatFastForward = true; });
  }
  return wrap;
}

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

async function playChat(targetEl, chatItems, opts) {
  const token = ++chatToken;
  chatFastForward = false;

  const wrap = clearAndBuildChatContainer(targetEl);
  if (!wrap) return;

  const charDelay = (opts && opts.charDelay != null) ? opts.charDelay : 14;
  const linePause = (opts && opts.linePause != null) ? opts.linePause : 160;

  for (const item of (chatItems || [])) {
    if (token !== chatToken) return;

    const speaker = CHAT_SPEAKERS[item.speaker] || CHAT_SPEAKERS.ANNOUNCER;

    const row = document.createElement('div');
    row.className = `chat-line ${speaker.cls}`;

    const avatar = document.createElement('div');
    avatar.className = 'chat-avatar';
    avatar.textContent = speaker.initials;

    const bubble = document.createElement('div');
    bubble.className = 'chat-bubble';

    const name = document.createElement('div');
    name.className = 'chat-name';
    name.textContent = speaker.name;

    const text = document.createElement('div');
    text.className = 'chat-text typing';
    text.textContent = '';

    bubble.appendChild(name);
    bubble.appendChild(text);

    row.appendChild(avatar);
    row.appendChild(bubble);
    wrap.appendChild(row);

    // Typewriter
    const full = String(item.text);
    if (chatFastForward) {
      text.textContent = full;
      text.classList.remove('typing');
    } else {
      for (let i = 0; i < full.length; i++) {
        if (token !== chatToken) return;
        if (chatFastForward) break;
        text.textContent = full.slice(0, i + 1);
        await sleep(charDelay);
      }
      text.textContent = full;
      text.classList.remove('typing');
    }

    // Keep scrolled to bottom
    wrap.scrollTop = wrap.scrollHeight;
    await sleep(chatFastForward ? 0 : linePause);
  }
}

  function hideAllCampaignScreens() {
    const ids = [
      'campaign-briefing-screen',
      'campaign-interlude-screen',
      'campaign-workshop-screen',
      'campaign-complete-screen',
      'campaign-dev-screen'
    ];
    ids.forEach((id) => {
      const el = $(id);
      if (el) el.style.display = 'none';
    });
  }

  function showBriefing() {
    const stageDef = STAGES[CAMPAIGN.stage - 1];
    if (!stageDef) return;

    hideAllCampaignScreens();

    const meta = $ ('campaign-briefing-meta');
    const title = $('campaign-briefing-title');
    const subtitle = $('campaign-briefing-subtitle');
    const rules = $('campaign-briefing-rules');
    const story = $('campaign-briefing-story');

    const human = getHumanPlayer();
    const cash = human ? human.money : CAMPAIGN.startingBudget;

    if (meta) meta.textContent = `SEASON ${CAMPAIGN.season} • STAGE ${CAMPAIGN.stage}/10 • SCRAP ${CAMPAIGN.scrap} • CASH ${fmtMoney(cash)}`;
    if (title) title.textContent = `STAGE ${CAMPAIGN.stage}`;
    if (subtitle) subtitle.textContent = stageDef.name;

    const modLines = [];
    modLines.push(`FORMAT: ${stageDef.format}`);
    modLines.push(`WIND: ${windModeName(stageDef.windModeIdx)} • SHOT CLOCK: ${stageDef.shotClock}s • WRAP: ${stageDef.wrap ? 'ON' : 'OFF'}`);
    if (stageDef.gravityMult !== 1) modLines.push(`GRAVITY: x${stageDef.gravityMult.toFixed(2)}`);
    if (stageDef.boss) modLines.push(`BOSS VARIANT: ${CAMPAIGN.bossVariant.replace(/_/g, ' ')}`);

    // Shop specials text
    const specials = [];
    const disc = stageDef.shopDiscounts || {};
    for (const k of Object.keys(disc)) {
      specials.push(`${prettyKey(k)} ${Math.round((1 - disc[k]) * 100)}% OFF`);
    }
    const sur = stageDef.shopSurcharges || {};
    for (const k of Object.keys(sur)) {
      specials.push(`${prettyKey(k)} +${Math.round((sur[k] - 1) * 100)}%`);
    }
    if (specials.length) modLines.push(`ARMORY: ${specials.join(' • ')}`);

    if (rules) rules.innerHTML = '<b>Match Rules</b><br>' + modLines.map(escapeHtml).join('<br>');

    const preLines = formatLines(stageDef.pre);
    if (story) playChat(story, makeChatItems(preLines, 'PRE', stageDef), { charDelay: 14, linePause: 170 });

    // QA button visibility
    const qa = $('campaign-qa-open');
    if (qa) qa.style.display = (isGodMode ? 'inline-block' : 'none');

    const screen = $('campaign-briefing-screen');
    if (screen) screen.style.display = 'flex';

    // Make round-results screen message less wrong during campaign
    const rr = $('round-results-screen');
    if (rr) {
      const hint = rr.querySelector('div');
      if (hint) hint.textContent = 'PREPARING NEXT...';
    }
  }

  function showInterlude(outcome, lines, rewardText, primaryLabel, secondaryLabel) {
    hideAllCampaignScreens();

    const top = $('campaign-interlude-top');
    const meta = $('campaign-interlude-meta');
    const title = $('campaign-interlude-title');
    const story = $('campaign-interlude-story');
    const reward = $('campaign-interlude-reward');

    if (top) top.textContent = outcome === 'WIN' ? 'VICTORY' : 'DEFEAT';
    if (meta) meta.textContent = `SEASON ${CAMPAIGN.season} • STAGE ${CAMPAIGN.stage}/10 • SCRAP ${CAMPAIGN.scrap}`;
    if (title) title.textContent = outcome === 'WIN' ? 'YOU ADVANCE' : 'YOU FACEPLANTED';

    if (story) playChat(story, makeChatItems(lines, outcome === 'WIN' ? 'WIN' : 'LOSS', STAGES[CAMPAIGN.stage - 1]), { charDelay: 14, linePause: 170 });
    if (reward) reward.innerHTML = rewardText ? `<b>Rewards</b><br>${escapeHtml(rewardText)}` : '';

    const pBtn = $('campaign-interlude-primary');
    const sBtn = $('campaign-interlude-secondary');

    if (pBtn) pBtn.textContent = primaryLabel || 'CONTINUE';
    if (sBtn) sBtn.textContent = secondaryLabel || 'WORKSHOP';

    // QA button
    const qa = $('campaign-qa-open2');
    if (qa) qa.style.display = (isGodMode ? 'inline-block' : 'none');

    const screen = $('campaign-interlude-screen');
    if (screen) screen.style.display = 'flex';
  }

  function showWorkshop() {
    hideAllCampaignScreens();

    const meta = $('campaign-workshop-meta');
    const list = $('campaign-workshop-list');
    const limit = $('campaign-workshop-limit');

    if (meta) meta.textContent = `SCRAP ${CAMPAIGN.scrap}`;

    const perStage = getWorkshopBuyLimit();
    if (limit) limit.textContent = `Purchases this stage: ${CAMPAIGN.purchasesThisStage}/${perStage}`;

    if (list) {
      list.innerHTML = '';
      const defs = getPassiveDefs();
      defs.forEach((pd) => {
        const tier = CAMPAIGN.passives[pd.key] || 0;
        const atMax = tier >= pd.maxTier;
        const cost = atMax ? null : passiveCost(pd, tier + 1);
        const canBuy = !atMax && CAMPAIGN.scrap >= cost && CAMPAIGN.purchasesThisStage < perStage;

        const row = document.createElement('div');
        row.className = 'campaign-passive';

        const left = document.createElement('div');
        const right = document.createElement('div');
        right.className = 'right';

        left.innerHTML = `
          <div class="title">${escapeHtml(pd.name)}</div>
          <div class="desc">${escapeHtml(pd.desc(tier, tier + 1))}</div>
          <div class="tier">Tier ${tier}/${pd.maxTier}</div>
        `;

        const costLabel = document.createElement('div');
        costLabel.style.cssText = 'color:#fb0; font-family: ui-monospace, monospace; font-size:12px; min-width:110px; text-align:right;';
        costLabel.textContent = atMax ? 'MAXED' : `${cost} ${plural(cost, 'SCRAP')}`;

        const btn = document.createElement('button');
        btn.className = 'action-btn';
        btn.textContent = atMax ? 'DONE' : 'BUY';
        btn.disabled = !canBuy;
        btn.onclick = () => {
          if (!canBuy) return;
          CAMPAIGN.scrap -= cost;
          CAMPAIGN.passives[pd.key] = tier + 1;
          CAMPAIGN.purchasesThisStage++;
          applyPassivesToHuman();
          showWorkshop();
        };

        right.appendChild(costLabel);
        right.appendChild(btn);

        row.appendChild(left);
        row.appendChild(right);
        list.appendChild(row);
      });
    }

    const qa = $('campaign-qa-open3');
    if (qa) qa.style.display = (isGodMode ? 'inline-block' : 'none');

    const screen = $('campaign-workshop-screen');
    if (screen) screen.style.display = 'flex';
  }

  function showComplete() {
    hideAllCampaignScreens();

    const meta = $('campaign-complete-meta');
    const story = $('campaign-complete-story');

    if (meta) meta.textContent = `SEASON ${CAMPAIGN.season} • SCRAP ${CAMPAIGN.scrap}`;

    const lines = [
      `You won the League. Somewhere, a hundred CEOs are drafting sponsorship clauses with your name on them.`,
      `${CAMPAIGN.rival} tried to congratulate you and accidentally insulted themselves.`,
      `You are now officially “a problem.” Stay that way.`
    ];

    if (story) playChat(story, makeChatItems(lines, 'COMPLETE', { boss:false }), { charDelay: 14, linePause: 170 });

    const qa = $('campaign-qa-open4');
    if (qa) qa.style.display = (isGodMode ? 'inline-block' : 'none');

    const screen = $('campaign-complete-screen');
    if (screen) screen.style.display = 'flex';
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function prettyKey(k) {
    if (typeof WEAPON_DEFS === 'object' && WEAPON_DEFS && WEAPON_DEFS[k]) return WEAPON_DEFS[k].name;
    if (typeof ITEM_DEFS === 'object' && ITEM_DEFS && ITEM_DEFS[k]) return ITEM_DEFS[k].name;
    return String(k).replace(/_/g, ' ');
  }

  function windModeName(idx) {
    const names = ['BREEZE', 'BLUSTERY', 'GALE', 'HURRICANE'];
    return names[idx] || `MODE ${idx}`;
  }

  // --------- passives ---------
  function getPassiveDefs() {
    return [
      {
        key: 'PLATING',
        name: 'Hull Plating',
        maxTier: 5,
        desc: (t, n) => `Max HP +${n * 10}. (Currently +${t * 10})`,
        baseCost: 8,
        costStep: 6,
      },
      {
        key: 'SPONSOR',
        name: 'Sponsor Stipend',
        maxTier: 4,
        desc: (t, n) => `Start each stage with +$${n * 250}. (Currently +$${t * 250})`,
        baseCost: 9,
        costStep: 7,
      },
      {
        key: 'COUPONS',
        name: 'Coupon Clipper',
        maxTier: 6,
        desc: (t, n) => `Shop prices -${n * 3}%. (Currently -${t * 3}%)`,
        baseCost: 7,
        costStep: 5,
      },
      {
        key: 'SHIELD',
        name: 'Shield Coupler',
        maxTier: 5,
        desc: (t, n) => `Shield purchases grant +${n * 10} extra shield. (Currently +${t * 10})`,
        baseCost: 8,
        costStep: 6,
      },
      {
        key: 'FUELCAP',
        name: 'Overfilled Tank',
        maxTier: 5,
        desc: (t, n) => `Fuel cap +${n * 10}. (Currently +${t * 10})`,
        baseCost: 6,
        costStep: 5,
      },
      {
        key: 'SELFDAMP',
        name: 'Self-Respect Training',
        maxTier: 4,
        desc: (t, n) => `Self-damage -${n * 10}%. (Currently -${t * 10}%)`,
        baseCost: 10,
        costStep: 8,
      },
    ];
  }

  function passiveCost(pd, nextTier) {
    return pd.baseCost + (nextTier - 1) * pd.costStep;
  }

  function getWorkshopBuyLimit() {
    return 2;
  }

  // --------- roster & stage setup ---------
  function getHumanPlayer() {
    if (!Array.isArray(players)) return null;
    return players.find((p) => p && p.type === 0) || players[0] || null;
  }

  function applyPassivesToHuman() {
    const p = getHumanPlayer();
    if (!p) return;

    const plating = CAMPAIGN.passives.PLATING || 0;
    p.maxHealth = 100 + plating * 10;

    const fuelcap = CAMPAIGN.passives.FUELCAP || 0;
    p.fuelCap = 100 + fuelcap * 10;

    // If fuel exceeds cap, clamp
    if (typeof p.fuel === 'number' && typeof p.fuelCap === 'number') {
      p.fuel = Math.min(p.fuel, p.fuelCap);
    }
  }

  function stageCpuBudget(stageDef) {
    const base = stageDef.boss ? 3400 : (1400 + stageDef.id * 260);
    const count = stageDef.cpuTypes.length;
    // Spread budget slightly when multiple CPUs
    return Math.floor(base * (count >= 2 ? 0.92 : 1.0));
  }

  function rebuildRosterForStage(stageDef) {
    // Human settings from setup
    const name = (CAMPAIGN.humanName || 'COMMANDER').trim() || 'COMMANDER';

    const wrapRect = gameWrapper ? gameWrapper.getBoundingClientRect() : null;
    const maxPlayers = Math.max(2, 5);
    if (wrapRect && typeof WIDTH === 'number') {
      // Keep a stable arena size across stages so wrap math stays comfy.
      WIDTH = Math.max(2000, Math.floor(wrapRect.width), maxPlayers * 320);
      if (gameContainer) {
        gameContainer.style.width = WIDTH + 'px';
        gameContainer.style.height = HEIGHT + 'px';
      }
      if (canvas) {
        canvas.width = WIDTH;
        canvas.height = HEIGHT;
      }
      if (terrainCache) {
        terrainCache.width = WIDTH;
        terrainCache.height = HEIGHT;
        terrainDirty = true;
      }
    }

    // Build human (keep persistent money & inventory across stages)
    let human = getHumanPlayer();
    if (!human) {
      human = createPlayer(0, name, COLORS[0], 0, 0);
      human.money = CAMPAIGN.startingBudget;
    } else {
      human.id = 0;
      human.type = 0;
      human.team = 0;
      human.color = COLORS[0];
      human.name = name;
      if (typeof human.money !== 'number') human.money = CAMPAIGN.startingBudget;
    }

    // Stage stipend (only once per stage, captured by checkpoint)
    const stipend = (CAMPAIGN.passives.SPONSOR || 0) * 250;
    human.money += stipend;

    // Reset boss flags
    delete human.isBoss;
    delete human.bossVariant;

    const roster = [human];

    const cpuTeam = stageDef.cpuTeamMode === 'TEAM' ? 2 : 0;

    const cpuBudget = stageCpuBudget(stageDef);

    for (let i = 0; i < stageDef.cpuTypes.length; i++) {
      const type = stageDef.cpuTypes[i];
      const id = i + 1;
      const color = COLORS[id % COLORS.length];
      const cpuName = i === 0 && stageDef.boss ? `${CAMPAIGN.rival} (Boss)` : `CPU ${id}`;
      const cpu = createPlayer(id, cpuName, color, type, cpuTeam);
      cpu.money = cpuBudget;
      cpu.shield = stageDef.boss ? 150 : 0;
      cpu.fuel = stageDef.boss ? 40 : 5;

      if (stageDef.boss && i === 0) {
        cpu.isBoss = true;
        cpu.bossVariant = CAMPAIGN.bossVariant;
        cpu.bossTurns = 0;
        cpu.bossScript = 'SETUP';
        cpu.maxHealth = 140;
        cpu.health = cpu.maxHealth;
      }

      roster.push(cpu);
    }

    players = roster;
    roundNumber = 0; // campaign stages feel like "rounds"; we still use roundNumber for UI text

    applyPassivesToHuman();
  }

  function applyStageRules(stageDef) {
    CAMPAIGN.stageMods = {
      shopDiscounts: stageDef.shopDiscounts || {},
      shopSurcharges: stageDef.shopSurcharges || {},
      shopPriceMult: stageDef.shopPriceMult || 1,
      shopTier: stageDef.shopTier || 4,
      shopBan: new Set(stageDef.shopBan || []),
      gravityMult: stageDef.gravityMult || 1,
      windModeIdx: stageDef.windModeIdx || 1,
      shotClock: stageDef.shotClock || 30,
      wrap: !!stageDef.wrap,
      cpuBudget: stageCpuBudget(stageDef),
      boss: !!stageDef.boss,
    };

    // Apply global match settings
    if (typeof WIND_MODES === 'object' && WIND_MODES) {
      currentWindMode = WIND_MODES[CAMPAIGN.stageMods.windModeIdx] || WIND_MODES[1];
    }
    turnTimeLimit = CAMPAIGN.stageMods.shotClock;
    worldWrap = CAMPAIGN.stageMods.wrap;

    if (typeof gravityMultiplier === 'number') {
      gravityMultiplier = CAMPAIGN.stageMods.gravityMult;
    }
  }

  function createCheckpoint(stageDef) {
    const human = getHumanPlayer();
    CAMPAIGN.checkpoint = {
      stage: CAMPAIGN.stage,
      stageSeed: CAMPAIGN.stageSeed,
      human: human ? deepClone(human) : null,
      scrap: CAMPAIGN.scrap,
      passives: deepClone(CAMPAIGN.passives),
      purchasesThisStage: CAMPAIGN.purchasesThisStage,
      stageMods: deepClone(CAMPAIGN.stageMods),
      stageDef: deepClone(stageDef),
    };
  }

  function restoreCheckpoint() {
    const cp = CAMPAIGN.checkpoint;
    if (!cp) return false;

    CAMPAIGN.stage = cp.stage;
    CAMPAIGN.stageSeed = cp.stageSeed;
    CAMPAIGN.scrap = cp.scrap;
    CAMPAIGN.passives = deepClone(cp.passives);
    CAMPAIGN.purchasesThisStage = cp.purchasesThisStage;
    CAMPAIGN.stageMods = deepClone(cp.stageMods);

    // Restore roster with human state intact, rebuild CPUs from stageDef
    const stageDef = cp.stageDef;
    rebuildRosterForStage(stageDef);

    const human = getHumanPlayer();
    if (human && cp.human) {
      // Preserve the reference object used by the engine; copy fields.
      const restored = deepClone(cp.human);
      for (const k of Object.keys(restored)) human[k] = restored[k];
    }

    applyStageRules(stageDef);
    applyPassivesToHuman();

    return true;
  }

  // --------- shop integration ---------
  function weaponTierForPrice(price) {
    const p = Number(price) || 0;
    if (p <= 350) return 1;
    if (p <= 800) return 2;
    if (p <= 1600) return 3;
    return 4;
  }

  function campaignPriceFor(p, key, isWeapon) {
    const base = isWeapon ? (WEAPON_DEFS[key] ? WEAPON_DEFS[key].price : null) : (ITEM_DEFS[key] ? ITEM_DEFS[key].price : null);
    if (base == null) return null;

    // Non-campaign, no changes
    if (!CAMPAIGN.active) return base;

    // Dev bypass (keep prices sane, but allow buying locked stuff)
    const coupons = clamp(CAMPAIGN.passives.COUPONS || 0, 0, 10);
    const couponMult = 1 - (coupons * 0.03);

    let mult = CAMPAIGN.stageMods.shopPriceMult || 1;
    mult *= couponMult;

    const disc = CAMPAIGN.stageMods.shopDiscounts || {};
    if (disc && Object.prototype.hasOwnProperty.call(disc, key)) mult *= disc[key];

    const sur = CAMPAIGN.stageMods.shopSurcharges || {};
    if (sur && Object.prototype.hasOwnProperty.call(sur, key)) mult *= sur[key];

    // Boss stage: tiny inflation
    if (CAMPAIGN.stageMods.boss) mult *= 1.05;

    return Math.max(1, Math.round(base * mult));
  }

  function campaignCanBuy(p, key, isWeapon) {
    if (!CAMPAIGN.active) return true;
    if (isGodMode) return true;

    // Explicit bans
    if (CAMPAIGN.stageMods.shopBan && CAMPAIGN.stageMods.shopBan.has(key)) return false;

    // Tier gating for weapons only
    if (isWeapon) {
      const def = WEAPON_DEFS[key];
      if (!def) return false;
      const tier = weaponTierForPrice(def.price);
      return tier <= (CAMPAIGN.stageMods.shopTier || 4);
    }

    return true;
  }

  // Expose shop hooks
  window.getShopPrice = function (p, key, isWeapon) {
    return campaignPriceFor(p, key, isWeapon);
  };

  window.campaignCanBuy = campaignCanBuy;

  // Passive hooks
  window.campaignGetShieldBonus = function () {
    return (CAMPAIGN.active ? (CAMPAIGN.passives.SHIELD || 0) * 10 : 0);
  };

  window.campaignGetFuelCap = function () {
    return (CAMPAIGN.active ? (100 + (CAMPAIGN.passives.FUELCAP || 0) * 10) : null);
  };

  window.campaignGetSelfDamageMultiplier = function () {
    const t = CAMPAIGN.active ? (CAMPAIGN.passives.SELFDAMP || 0) : 0;
    return clamp(1 - t * 0.10, 0.5, 1);
  };

  // --------- stage random (terrain determinism on retries) ---------
  window.campaignBeginStageRandom = function () {
    if (!CAMPAIGN.active) return null;
    const seed = CAMPAIGN.stageSeed >>> 0;
    const rng = mulberry32(seed);
    const orig = Math.random;
    Math.random = rng;
    return function restore() { Math.random = orig; };
  };

  // --------- lifecycle ---------
  function ensureStageSeeds() {
    CAMPAIGN.stageSeed = mixSeed(CAMPAIGN.seasonSeed, CAMPAIGN.stage);
  }

  function startNewCampaign(opts) {
    CAMPAIGN.active = true;
    CAMPAIGN.seasonSeed = (opts && Number.isFinite(opts.seed)) ? (opts.seed >>> 0) : ((Date.now() ^ (Math.random() * 1e9)) >>> 0);
    CAMPAIGN.season = (opts && Number.isFinite(opts.season)) ? opts.season : 1;

    const rng = mulberry32(CAMPAIGN.seasonSeed);
    CAMPAIGN.sponsor = pick(rng, SPONSORS);
    CAMPAIGN.rival = pick(rng, RIVALS);

    CAMPAIGN.stage = 1;
    CAMPAIGN.scrap = 0;
    CAMPAIGN.purchasesThisStage = 0;
    CAMPAIGN.checkpoint = null;

    // reset passives
    for (const k of Object.keys(CAMPAIGN.passives)) CAMPAIGN.passives[k] = 0;

    STAGES = buildStageDefs();

    // Stage 1 setup
    enterStage(1);
  }

  function stopCampaign() {
    CAMPAIGN.active = false;
    CAMPAIGN.checkpoint = null;
    hideAllCampaignScreens();
  }

  function enterStage(n) {
    CAMPAIGN.stage = clamp(n, 1, 10);
    CAMPAIGN.purchasesThisStage = 0;

    ensureStageSeeds();

    const stageDef = STAGES[CAMPAIGN.stage - 1];
    rebuildRosterForStage(stageDef);
    applyStageRules(stageDef);

    // Save checkpoint right before shop (includes stipend)
    createCheckpoint(stageDef);

    showBriefing();
  }

  // --------- public entrypoints ---------
  window.onGameModeChanged = function () {
    const sel = $('game-mode-select');
    const note = $('campaign-setup-note');
    if (!sel || !note) return;
    note.style.display = sel.value === 'CAMPAIGN' ? 'block' : 'none';
  };

  window.startCampaignFromSetup = function () {
    // Pull human name from first slot if available
    if (Array.isArray(setupSlots) && setupSlots.length > 0) {
      const first = setupSlots.find(s => s && s.type === 0) || setupSlots[0];
      if (first && first.name) CAMPAIGN.humanName = String(first.name).trim() || CAMPAIGN.humanName;
    }

    const budgetElem = $('start-budget');
    CAMPAIGN.startingBudget = budgetElem ? (parseInt(budgetElem.value) || 2000) : 2000;

    // start campaign
    startNewCampaign({ seed: null, season: 1 });
  };

  window.campaignStop = stopCampaign;

  window.campaignBeginShop = function () {
    if (!CAMPAIGN.active) return;

    const screen = $('campaign-briefing-screen');
    if (screen) screen.style.display = 'none';

    // Restore checkpoint before shop in case player is re-opening
    restoreCheckpoint();

    // Proceed to shop
    if (typeof window.openShop === 'function') {
      window.openShop();
    }
  };

  // Called by input.js after win/loss screen; interlude chooses what to do next.
  let interludeMode = 'WIN';

  window.campaignInterludePrimary = function () {
    if (!CAMPAIGN.active) return;
    const screen = $('campaign-interlude-screen');
    if (screen) screen.style.display = 'none';

    if (interludeMode === 'LOSS') {
      // Retry stage
      restoreCheckpoint();
      // Go straight to shop so the player can re-tool.
      if (typeof window.openShop === 'function') window.openShop();
      return;
    }

    // WIN path
    if (CAMPAIGN.stage >= 10) {
      showComplete();
      return;
    }

    // After workshop or skip: next stage briefing
    enterStage(CAMPAIGN.stage + 1);
  };

  window.campaignInterludeSecondary = function () {
    if (!CAMPAIGN.active) return;
    // Open workshop (win only)
    if (interludeMode !== 'WIN') return;
    showWorkshop();
  };

  window.campaignCloseWorkshop = function () {
    if (!CAMPAIGN.active) return;
    const screen = $('campaign-workshop-screen');
    if (screen) screen.style.display = 'none';

    // Return to interlude (win) to continue
    const stageDef = STAGES[CAMPAIGN.stage - 1];
    const lines = formatLines(stageDef.win);
    const rewardText = `Scrap: ${CAMPAIGN.scrap}`;
    interludeMode = 'WIN';
    showInterlude('WIN', lines, rewardText, 'NEXT STAGE', 'WORKSHOP');
  };

  window.campaignNewSeason = function () {
    // Carry nothing over by default: new seed, new sponsor, new rival.
    startNewCampaign({ seed: null, season: CAMPAIGN.season + 1 });
  };

  // --------- campaign result hook (called from input.js) ---------
  window.campaignOnRoundEnd = function (payload) {
    if (!CAMPAIGN.active) return false;

    const stageDef = STAGES[CAMPAIGN.stage - 1];
    if (!stageDef) return false;

    const human = getHumanPlayer();
    const alive = Array.isArray(payload && payload.alive) ? payload.alive : [];

    // Determine win for human
    const humanAlive = !!(human && human.alive);
    let humanWon = false;
    if (humanAlive) {
      if (human.team > 0) {
        humanWon = payload.winningTeam === human.team;
      } else {
        // No teams: single survivor is the winner
        humanWon = alive.length === 1 && alive[0].id === human.id;
      }
    }

    // Hide the default results screen after a moment.
    setTimeout(() => {
      const rr = $('round-results-screen');
      if (rr) rr.style.display = 'none';
    }, 1000);

    if (humanWon) {
      const base = stageDef.scrapReward || 8;
      // Small bonus for not being a smoking crater.
      const hp = clamp(Math.floor(human.health || 0), 0, 200);
      const hpBonus = hp >= 80 ? 2 : (hp >= 40 ? 1 : 0);
      const gain = base + hpBonus;
      CAMPAIGN.scrap += gain;

      interludeMode = 'WIN';
      const lines = formatLines(stageDef.win);
      const rewardText = `Gained ${gain} Scrap. Total: ${CAMPAIGN.scrap}.`;
      showInterlude('WIN', lines, rewardText, (CAMPAIGN.stage >= 10 ? 'CLAIM TROPHY' : 'NEXT STAGE'), 'WORKSHOP');
      return true;
    }

    // LOSS: retry stage, no penalty
    interludeMode = 'LOSS';
    const lines = formatLines(stageDef.loss);
    const rewardText = 'No penalty. Retry the stage and try not to embarrass yourself again.';
    showInterlude('LOSS', lines, rewardText, 'RETRY STAGE', '');

    // Hide workshop button on loss
    const sBtn = $('campaign-interlude-secondary');
    if (sBtn) {
      sBtn.style.display = 'none';
    }

    return true;
  };

  // --------- boss AI hook ---------
  window.campaignBossThink = function (boss, turnId) {
    if (!CAMPAIGN.active) return null;
    if (!boss || !boss.isBoss) return null;

    const human = getHumanPlayer();
    if (!human) return null;

    boss.bossTurns = (boss.bossTurns || 0) + 1;

    // Every 3rd boss turn: do an exhibition setup play.
    const doExhibition = (boss.bossTurns % 3 === 0);

    const variant = (boss.bossVariant || 'SHOWBOAT');

    const pickWeapon = (keyCandidates) => {
      for (const k of keyCandidates) {
        if (k === 'MISSILE') return 'MISSILE';
        if (WEAPON_DEFS[k] && (boss.inventory[k] || 0) > 0) return k;
      }
      return 'MISSILE';
    };

    // Ensure boss has some toys (boss cheats, lightly)
    function ensureBossInventory() {
      const give = (k, n) => { boss.inventory[k] = (boss.inventory[k] || 0) + n; };
      if ((boss.inventory.DIRT || 0) < 2) give('DIRT', 2);
      if ((boss.inventory.MEGA_DIRT || 0) < 1) give('MEGA_DIRT', 1);
      if ((boss.inventory.DIGGER || 0) < 1) give('DIGGER', 1);
      if ((boss.inventory.riot || 0) < 1) give('riot', 1);
      if ((boss.inventory.NUKE || 0) < 1) give('NUKE', 1);
      if ((boss.inventory.MIRV || 0) < 1) give('MIRV', 1);
      if ((boss.inventory.DEATHS || 0) < 1) give('DEATHS', 1);
    }
    ensureBossInventory();

    // Helpers: pick an aim point
    const midX = boss.x + (aiTorusDeltaX(boss.x, human.x) * 0.55);
    const wallX = clamp(midX, 50, (WIDTH || 2000) - 50);

    let targetX = human.x;
    let targetY = human.y;
    let weapon = 'MISSILE';

    if (doExhibition) {
      if (variant === 'BURIER') {
        weapon = pickWeapon(['MEGA_DIRT', 'DIRT', 'riot', 'MISSILE']);
        targetX = human.x;
        targetY = human.y;
      } else if (variant === 'TRENCH_ARTIST') {
        weapon = pickWeapon(['DIGGER', 'riot', 'DIRT', 'MISSILE']);
        // Aim slightly in front of human to carve
        targetX = (human.x + Math.sign(aiTorusDeltaX(boss.x, human.x)) * 35);
        targetY = human.y;
      } else if (variant === 'WALL_BUILDER') {
        weapon = pickWeapon(['MEGA_DIRT', 'DIRT', 'MISSILE']);
        targetX = wallX;
        targetY = getTerrainHeight(targetX);
      } else {
        weapon = pickWeapon(['DIRT', 'riot', 'MISSILE']);
      }

      showTurnMsg('BOSS EXHIBITION PLAY', '#fb0');
    } else {
      // Punish turn
      weapon = pickWeapon(['MIRV', 'DEATHS', 'NUKE', 'MISSILE']);
      targetX = human.x;
      targetY = human.y;
    }

    // Use solver if available
    let sol = null;
    try {
      if (typeof window.findFiringSolution === 'function') {
        sol = window.findFiringSolution(boss, targetX, targetY);
      }
    } catch (_) { /* ignore */ }

    if (!sol) {
      // Fallback classic arc
      const dir = Math.sign(aiTorusDeltaX(boss.x, targetX)) || 1;
      const angle = dir > 0 ? 55 : 125;
      const power = clamp(60 + Math.floor(Math.random() * 30), 30, 100);
      sol = { angle, power };
    }

    return {
      angle: Math.floor((sol.angle + 360) % 360),
      power: clamp(Math.floor(sol.power), 0, 100),
      weapon,
      exhibition: doExhibition,
    };
  };

  // --------- dev panel ---------
  function showDevPanel() {
    if (!isGodMode) return;
    const scr = $('campaign-dev-screen');
    if (!scr) return;

    const seed = $('campaign-dev-seed');
    const stage = $('campaign-dev-stage');

    if (seed) seed.value = String(CAMPAIGN.seasonSeed >>> 0);
    if (stage) stage.value = String(CAMPAIGN.stage);

    scr.style.display = 'flex';
  }

  window.campaignOpenDevPanel = showDevPanel;

  window.campaignCloseDevPanel = function () {
    const scr = $('campaign-dev-screen');
    if (scr) scr.style.display = 'none';
  };

  window.campaignDevApplySeed = function () {
    if (!isGodMode) return;
    const seed = $('campaign-dev-seed');
    const v = seed ? (parseInt(seed.value) >>> 0) : null;
    if (!Number.isFinite(v)) return;

    startNewCampaign({ seed: v, season: CAMPAIGN.season });
  };

  window.campaignDevJumpStage = function () {
    if (!isGodMode) return;
    const stage = $('campaign-dev-stage');
    const n = stage ? parseInt(stage.value) : NaN;
    if (!Number.isFinite(n)) return;

    enterStage(clamp(n, 1, 10));
    window.campaignCloseDevPanel();
  };

  window.campaignDevGiveScrap = function () {
    if (!isGodMode) return;
    const el = $('campaign-dev-scrap');
    const n = el ? parseInt(el.value) : NaN;
    if (!Number.isFinite(n)) return;
    CAMPAIGN.scrap += Math.max(0, n);
    showTurnMsg(`SCRAP +${Math.max(0, n)}`, '#fb0');
    showWorkshop();
  };

  window.campaignDevGiveCash = function () {
    if (!isGodMode) return;
    const el = $('campaign-dev-cash');
    const n = el ? parseInt(el.value) : NaN;
    if (!Number.isFinite(n)) return;
    const h = getHumanPlayer();
    if (h) h.money += Math.max(0, n);
    showTurnMsg(`CASH +${Math.max(0, n)}`, '#4f4');
  };

  window.campaignDevMaxPassives = function () {
    if (!isGodMode) return;
    const defs = getPassiveDefs();
    defs.forEach((pd) => { CAMPAIGN.passives[pd.key] = pd.maxTier; });
    applyPassivesToHuman();
    showWorkshop();
  };

  window.campaignDevForceWin = function () {
    if (!isGodMode) return;
    // Mark all CPUs dead
    if (!Array.isArray(players)) return;
    const h = getHumanPlayer();
    players.forEach((p) => { if (p && p !== h) { p.alive = false; p.health = 0; } });
    if (typeof window.updateHUD === 'function') window.updateHUD();
    if (typeof window.checkWinCondition === 'function') window.checkWinCondition();
  };

  window.campaignDevForceLoss = function () {
    if (!isGodMode) return;
    const h = getHumanPlayer();
    if (!h) return;
    h.alive = false;
    h.health = 0;
    if (typeof window.updateHUD === 'function') window.updateHUD();
    if (typeof window.checkWinCondition === 'function') window.checkWinCondition();
  };

  // --------- save/load integration ---------
  window.campaignExport = function () {
    if (!CAMPAIGN.active) return null;
    return deepClone({
      active: CAMPAIGN.active,
      season: CAMPAIGN.season,
      seasonSeed: CAMPAIGN.seasonSeed,
      stage: CAMPAIGN.stage,
      stageSeed: CAMPAIGN.stageSeed,
      scrap: CAMPAIGN.scrap,
      purchasesThisStage: CAMPAIGN.purchasesThisStage,
      sponsor: CAMPAIGN.sponsor,
      rival: CAMPAIGN.rival,
      bossVariant: CAMPAIGN.bossVariant,
      humanName: CAMPAIGN.humanName,
      startingBudget: CAMPAIGN.startingBudget,
      passives: CAMPAIGN.passives,
      checkpoint: CAMPAIGN.checkpoint,
    });
  };

  window.campaignImport = function (obj) {
    if (!obj) return false;
    CAMPAIGN.active = !!obj.active;
    CAMPAIGN.season = obj.season || 1;
    CAMPAIGN.seasonSeed = (obj.seasonSeed >>> 0) || 0;
    CAMPAIGN.stage = obj.stage || 1;
    CAMPAIGN.stageSeed = (obj.stageSeed >>> 0) || 0;
    CAMPAIGN.scrap = obj.scrap || 0;
    CAMPAIGN.purchasesThisStage = obj.purchasesThisStage || 0;
    CAMPAIGN.sponsor = obj.sponsor || 'UNKNOWN';
    CAMPAIGN.rival = obj.rival || 'UNKNOWN';
    CAMPAIGN.bossVariant = obj.bossVariant || 'SHOWBOAT';
    CAMPAIGN.humanName = obj.humanName || 'COMMANDER';
    CAMPAIGN.startingBudget = obj.startingBudget || 2000;
    CAMPAIGN.passives = deepClone(obj.passives || CAMPAIGN.passives);
    CAMPAIGN.checkpoint = deepClone(obj.checkpoint || null);

    STAGES = buildStageDefs();

    // Restore checkpoint if present
    if (CAMPAIGN.checkpoint) {
      restoreCheckpoint();
    } else {
      enterStage(CAMPAIGN.stage);
    }

    return true;
  };

  // God mode activation hook
  window.campaignOnGodModeActivated = function () {
    // show QA buttons
    ['campaign-qa-open', 'campaign-qa-open2', 'campaign-qa-open3', 'campaign-qa-open4'].forEach((id) => {
      const el = $(id);
      if (el) el.style.display = 'inline-block';
    });
  };

  // Ensure the setup note reflects default mode on load
  setTimeout(() => {
    try { window.onGameModeChanged(); } catch (_) { /* ignore */ }
  }, 0);

})();
