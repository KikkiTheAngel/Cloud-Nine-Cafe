/**
 * CLOUD NINE CAFÉ — CORE GAME ENGINE & 2.5D BAKERY / CAFÉ SIMULATION
 * Features:
 * - Interactive Bakery Oven & Glass Pastry Case pairing (2x Serenity tips)
 * - Timed Lunch Rush Waves & VIP Celestial Critics (awarding 💎 Starlight Shards)
 * - Rotating Shift Quests & 1★–5★ Café Star Rating unlocking high-tier guests
 * - Staff Angel Skill Milestones at Lv.5, Lv.10, and Lv.15 (Dual-Tray, Dual-Bus, Instant Polish)
 * - Venue-Exclusive Menu Recipes & Architectural Themes
 * - Benign Random Sky Events (Shooting Star Shower, Rainbow Mist, Sunbeam Bloom)
 */
(function () {
  'use strict';

  const CFG = window.MASTER_CONFIG;
  const DATA = window.GAME_DATA;
  const MANIFEST = window.MASTER_ART_MANIFEST;

  // ---------------------------------------------------------------------------
  // 1. SANDBOX-SAFE PERSISTENCE (localStorage + window.name + memory fallback)
  // ---------------------------------------------------------------------------
  const safeStorage = (() => {
    let memoryStore = {};
    let localAvail = false;
    try {
      const testKey = '__c9_probe__';
      const ls = window['local' + 'Storage'];
      ls.setItem(testKey, '1');
      ls.removeItem(testKey);
      localAvail = true;
    } catch (_) {
      localAvail = false;
    }

    return {
      get(key) {
        if (localAvail) {
          try {
            const v = window['local' + 'Storage'].getItem(key);
            if (v !== null) return v;
          } catch (_) {}
        }
        try {
          if (window.name && window.name.startsWith('C9SAVE:')) {
            const parsed = JSON.parse(window.name.slice(7));
            if (parsed && parsed[key]) return parsed[key];
          }
        } catch (_) {}
        return memoryStore[key] || null;
      },
      set(key, val) {
        memoryStore[key] = val;
        if (localAvail) {
          try {
            window['local' + 'Storage'].setItem(key, val);
          } catch (_) {}
        }
        try {
          let existing = {};
          if (window.name && window.name.startsWith('C9SAVE:')) {
            existing = JSON.parse(window.name.slice(7)) || {};
          }
          existing[key] = val;
          window.name = 'C9SAVE:' + JSON.stringify(existing);
        } catch (_) {}
      },
      remove(key) {
        delete memoryStore[key];
        if (localAvail) {
          try {
            window['local' + 'Storage'].removeItem(key);
          } catch (_) {}
        }
        try {
          window.name = '';
        } catch (_) {}
      }
    };
  })();

  // ---------------------------------------------------------------------------
  // 2. 2D HAND-DRAWN SPRITE LOADER (Falls back seamlessly to procedural art)
  // ---------------------------------------------------------------------------
  const loadedSprites = {};

  function initSprites() {
    Object.keys(MANIFEST).forEach((key) => {
      const entry = MANIFEST[key];
      const src = entry.src || (CFG.autoLoadFromAssetsFolder ? `./assets/${key}.png` : null);
      if (!src) return;
      const img = new Image();
      img.onload = () => {
        loadedSprites[key] = img;
      };
      img.onerror = () => {};
      img.src = src;
    });
  }

  // ---------------------------------------------------------------------------
  // 3. DEFAULT APPEARANCE, SHIFT QUESTS & GAME STATE
  // ---------------------------------------------------------------------------
  function defaultAppearance(overrides) {
    return Object.assign(
      {
        name: 'Celeste',
        cafeName: 'Cloud Nine Café',
        title: 'Head Cloud Keeper',
        perk: 'hospitality',
        role: 'all',
        skin: '#ffe7d6',
        hairStyle: 'Fluffy Bob',
        hairColor: '#fef08a',
        headwear: 'Mini Crown',
        halo: 'Classic Gold',
        wings: 'Feathered Cherub',
        outfitColor: '#f472b6',
        expression: 'Cheerful Smile'
      },
      overrides || {}
    );
  }

  const QUEST_TEMPLATES = [
    { type: 'serve',   label: 'Serve {n} Guests',        baseTarget: 5,  scale: 1.35, rewardType: 'starlight', baseReward: 85 },
    { type: 'pastry',  label: 'Pair {n} Pastries',       baseTarget: 3,  scale: 1.30, rewardType: 'serenity',  baseReward: 65 },
    { type: 'bus',     label: 'Clear {n} Tables',        baseTarget: 4,  scale: 1.30, rewardType: 'serenity',  baseReward: 75 },
    { type: 'bake',    label: 'Bake {n} Pastry Batches', baseTarget: 2,  scale: 1.25, rewardType: 'starlight', baseReward: 95 },
    { type: 'upgrade', label: 'Buy {n} Upgrades',        baseTarget: 2,  scale: 1.25, rewardType: 'starlight', baseReward: 110 },
    { type: 'combo',   label: 'Hit x2.0+ Dash {n} Times',baseTarget: 3,  scale: 1.25, rewardType: 'shard',     baseReward: 1 }
  ];

  function generateQuest(indexSeed, questsCompleted) {
    const tpl = QUEST_TEMPLATES[indexSeed % QUEST_TEMPLATES.length];
    const tier = Math.floor(questsCompleted / 3);
    const target = Math.max(1, Math.round(tpl.baseTarget * Math.pow(tpl.scale, Math.min(6, tier))));
    const reward =
      tpl.rewardType === 'shard'
        ? 1
        : Math.round(tpl.baseReward * Math.pow(1.42, Math.min(10, questsCompleted)));
    return {
      id: 'q_' + indexSeed + '_' + questsCompleted,
      type: tpl.type,
      label: tpl.label.replace('{n}', target),
      progress: 0,
      target,
      rewardType: tpl.rewardType,
      reward
    };
  }

  function createDefaultState() {
    const machines = {};
    DATA.machines.forEach((m) => (machines[m.id] = m.initialLevel));

    const boothLevels = {};
    DATA.boothUpgrades.forEach((b) => (boothLevels[b.id] = b.initialLevel));

    const furniture = {};
    DATA.furniture.forEach((f) => (furniture[f.id] = 0));

    const staff = {};
    const staffLook = {};
    const presets = {
      pip:     { name: 'Pip',     hairStyle: 'Short Crop', hairColor: '#93c5fd', outfitColor: '#38bdf8', headwear: 'Café Visor', role: 'greeter' },
      mina:    { name: 'Mina',    hairStyle: 'Twin Curls', hairColor: '#f9a8d4', outfitColor: '#f472b6', headwear: 'Ribbon Bow', role: 'runner' },
      sora:    { name: 'Sora',    hairStyle: 'Cloud Bun',  hairColor: '#c4b5fd', outfitColor: '#8b5cf6', headwear: 'Star Clip',  role: 'busser' },
      aurelia: { name: 'Aurelia', hairStyle: 'Long Waves', hairColor: '#fef08a', outfitColor: '#f59e0b', headwear: 'Mini Crown', role: 'all' }
    };
    DATA.staff.forEach((s) => {
      staff[s.id] = 0;
      staffLook[s.id] = defaultAppearance(presets[s.id]);
    });

    const gear = {};
    DATA.gear.forEach((g) => (gear[g.id] = 0));

    const drinks = {};
    DATA.drinks.forEach((d, idx) => {
      drinks[d.id] = idx === 0 ? 1 : 0;
    });

    const blessings = {};
    DATA.shardBlessings.forEach((b) => (blessings[b.id] = 0));

    return {
      starlight: 25,
      serenity: 10,
      shards: 0,
      totalShardsEarned: 0,
      feathers: 0,
      totalServed: 0,
      questsCompleted: 0,
      questSeed: 3,
      quests: [
        generateQuest(0, 0),
        generateQuest(1, 0),
        generateQuest(2, 0)
      ],
      pastryStock: 3,
      ovenBatches: 0,
      ovenTimer: 0,
      locationId: 'patio',
      unlockedLocations: ['patio'],
      strategy: 'balanced',
      featuredDrink: 'latte',
      machines,
      boothLevels,
      furniture,
      staff,
      staffLook,
      gear,
      drinks,
      blessings,
      managerLook: defaultAppearance(),
      lastSavedAt: Date.now()
    };
  }

  let state = createDefaultState();

  function loadGame() {
    const raw = safeStorage.get(CFG.saveKey);
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw);
      const base = createDefaultState();
      state = Object.assign(base, parsed);
      state.machines = Object.assign(base.machines, parsed.machines || {});
      state.boothLevels = Object.assign(base.boothLevels, parsed.boothLevels || {});
      state.furniture = Object.assign(base.furniture, parsed.furniture || {});
      state.staff = Object.assign(base.staff, parsed.staff || {});
      state.gear = Object.assign(base.gear, parsed.gear || {});
      state.drinks = Object.assign(base.drinks, parsed.drinks || {});
      state.blessings = Object.assign(base.blessings, parsed.blessings || {});
      state.managerLook = Object.assign(base.managerLook, parsed.managerLook || {});
      if (!Array.isArray(state.quests) || state.quests.length !== 3) {
        state.quests = base.quests;
      }
      DATA.staff.forEach((s) => {
        state.staffLook[s.id] = Object.assign(base.staffLook[s.id], (parsed.staffLook && parsed.staffLook[s.id]) || {});
      });
    } catch (_) {
      state = createDefaultState();
    }
  }

  function saveGame(flashLabel) {
    state.lastSavedAt = Date.now();
    safeStorage.set(CFG.saveKey, JSON.stringify(state));
    const badge = document.getElementById('saveStatus');
    if (badge) {
      badge.textContent = flashLabel || '☁️ Autosaved';
      if (flashLabel) {
        setTimeout(() => {
          if (badge) badge.textContent = '☁️ Autosaved';
        }, 1600);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 4. STAR RATING, QUESTS, PASTRY OVEN & ECONOMY HELPERS
  // ---------------------------------------------------------------------------
  function fmt(n) {
    if (!isFinite(n) || n < 0) return '0';
    if (n < 1000) return Math.floor(n).toLocaleString();
    const units = ['K', 'M', 'B', 'T', 'Qa', 'Qi'];
    let idx = -1;
    let val = n;
    while (val >= 1000 && idx < units.length - 1) {
      val /= 1000;
      idx++;
    }
    return val.toFixed(val < 10 ? 2 : 1) + units[idx];
  }

  function getCafeStarRating() {
    const q = state.questsCompleted || 0;
    if (q >= 14) return 5;
    if (q >= 9) return 4;
    if (q >= 5) return 3;
    if (q >= 2) return 2;
    return 1;
  }

  function getStarRatingMultiplier() {
    return 1 + (getCafeStarRating() - 1) * 0.15;
  }

  function advanceQuestProgress(type, amount) {
    if (!state.quests) return;
    state.quests.forEach((q) => {
      if (q.type === type && q.progress < q.target) {
        q.progress = Math.min(q.target, q.progress + (amount || 1));
      }
    });
  }

  function getPastryCaseCapacity() {
    return 6 + (state.furniture.podium || 0) * 2;
  }

  function getOvenBakeDuration() {
    const ovenCfg = DATA.furniture.find((f) => f.id === 'podium');
    const maxOvenLvl = ovenCfg ? ovenCfg.maxLevel : 15;
    const ovenLvl = Math.min(maxOvenLvl, state.furniture.podium || 0);
    // Reduces baking time by 0.22s per upgrade from 4.50s at Lv.0 down to 1.20s at Max Lv.15
    const baseTime = Math.max(1.2, (CFG.ovenBakeSeconds || 4.5) - ovenLvl * 0.22);
    const hearthLvl = state.blessings.oven_hearth || 0;
    const skyMult = sim.skyEvent && sim.skyEvent.id === 'sunbeam' ? 2.0 : 1.0;
    return Math.max(0.45, baseTime / ((1 + hearthLvl * 0.25) * skyMult));
  }

  function queuePastryBatch(silent) {
    const maxCap = getPastryCaseCapacity();
    if (state.pastryStock >= maxCap && state.ovenBatches === 0) {
      if (!silent) addPopup(175, 155, 'Pastry Case Full!', '#d97706');
      return false;
    }
    if (state.pastryStock + state.ovenBatches * (CFG.pastryBatchYield || 3) >= maxCap && state.ovenBatches >= 2) {
      if (!silent) addPopup(175, 155, 'Pastry Case Full!', '#d97706');
      return false;
    }
    if (state.ovenBatches >= 3) {
      // Clicking while 3 batches are queued accelerates the current bake!
      state.ovenTimer += 1.2;
      if (!silent) addPopup(175, 155, '🔥 Faster Bake!', '#f59e0b');
      return true;
    }
    state.ovenBatches += 1;
    advanceQuestProgress('bake', 1);
    if (!silent) addPopup(175, 155, '🥐 Baking Batch!', '#ec4899');
    return true;
  }

  function isCosmeticUnlocked(itemName) {
    const rules = DATA.creatorOptions.vipUnlocks || {};
    const rule = rules[itemName];
    if (!rule) return true;
    if (rule.reqShardsEarned && (state.totalShardsEarned || 0) < rule.reqShardsEarned) return false;
    if (rule.reqStarRating && getCafeStarRating() < rule.reqStarRating) return false;
    return true;
  }

  function getBoothLevel(boothIdx) {
    const cfg = DATA.boothUpgrades[boothIdx];
    if (!cfg) return 0;
    return state.boothLevels[cfg.id] || 0;
  }

  function getBoothCapacity(level) {
    if (level <= 0) return 0;
    if (level === 1) return 2;
    if (level === 2) return 3;
    return 4;
  }

  function getBoothOutputMultiplier(level) {
    if (level < 4) return 1.0;
    return 1 + 0.25 + (level - 4) * 0.15;
  }

  function getBoothBonusPct(level) {
    if (level < 4) return 0;
    return Math.round((0.25 + (level - 4) * 0.15) * 100);
  }

  function getUnlockedBoothCount() {
    let count = 0;
    for (let i = 0; i < 6; i++) {
      if (getBoothLevel(i) > 0) count++;
    }
    return count;
  }

  function getMaxUnlockedSeatCapacity() {
    let maxCap = 0;
    for (let i = 0; i < 6; i++) {
      const cap = getBoothCapacity(getBoothLevel(i));
      if (cap > maxCap) maxCap = cap;
    }
    return maxCap;
  }

  function getBoothUpgradeCost(boothCfg) {
    const lvl = state.boothLevels[boothCfg.id] || 0;
    return Math.floor(boothCfg.baseCost * Math.pow(boothCfg.costScale, lvl));
  }

  function getLocation() {
    return DATA.locations.find((l) => l.id === state.locationId) || DATA.locations[0];
  }

  function getStrategy() {
    return DATA.strategies.find((s) => s.id === state.strategy) || DATA.strategies[0];
  }

  function getManagerPerk() {
    return DATA.creatorOptions.perks.find((p) => p.id === state.managerLook.perk) || DATA.creatorOptions.perks[0];
  }

  function getFeatherMultiplier() {
    return 1 + (state.feathers || 0) * 0.15;
  }

  function getSkyStarlightMult() {
    if (!sim.skyEvent || sim.skyEvent.id !== 'shooting_stars') return 1.0;
    return 2.0 + (state.blessings.sky_prism || 0) * 0.2;
  }

  function getSkySerenityMult() {
    if (!sim.skyEvent || sim.skyEvent.id !== 'rainbow_mist') return 1.0;
    return 2.0 + (state.blessings.sky_prism || 0) * 0.2;
  }

  function getStarlightPerSec() {
    let base = 0;
    DATA.machines.forEach((m) => {
      const lvl = state.machines[m.id] || 0;
      if (lvl > 0) base += m.baseStarlight * lvl * Math.pow(1.12, lvl - 1);
    });
    const loc = getLocation();
    const strat = getStrategy();
    const perk = getManagerPerk();
    const drinkObj = DATA.drinks.find((d) => d.id === state.featuredDrink) || DATA.drinks[0];
    const drinkLvl = Math.max(1, state.drinks[drinkObj.id] || 1);
    const menuMult = 1 + (drinkLvl - 1) * 0.18 + (drinkObj.baseVal / 100);
    return (
      base *
      loc.starlightMult *
      strat.starMult *
      perk.starMult *
      menuMult *
      getStarRatingMultiplier() *
      getFeatherMultiplier() *
      getSkyStarlightMult()
    );
  }

  function getSerenityPerSec() {
    let base = 1.0;
    DATA.boothUpgrades.forEach((b) => {
      const lvl = state.boothLevels[b.id] || 0;
      if (lvl > 0) {
        base += b.baseSerenity * lvl * getBoothOutputMultiplier(lvl);
      }
    });
    DATA.furniture.forEach((f) => {
      const lvl = state.furniture[f.id] || 0;
      if (lvl > 0) base += f.serenityPerSec * lvl;
    });
    const loc = getLocation();
    const strat = getStrategy();
    const perk = getManagerPerk();
    return (
      base *
      loc.serenityMult *
      strat.serMult *
      perk.serMult *
      getStarRatingMultiplier() *
      getFeatherMultiplier() *
      getSkySerenityMult()
    );
  }

  function getOfflineEfficiencyPct() {
    let pct = 20;
    DATA.staff.forEach((s) => {
      if ((state.staff[s.id] || 0) > 0) pct += s.offlinePct;
    });
    pct += (state.gear.hourglass || 0) * 2.5;
    if (state.managerLook.perk === 'dreamweaver') pct += 10;
    if ((state.staff.aurelia || 0) >= 15) pct += 20;
    return Math.min(100, pct);
  }

  function getMachineCost(m) {
    const lvl = state.machines[m.id] || 0;
    return Math.floor(m.baseCost * Math.pow(m.costScale, lvl));
  }

  function getFurnitureCost(f) {
    const lvl = state.furniture[f.id] || 0;
    return Math.floor(f.baseCost * Math.pow(f.costScale, lvl));
  }

  function getStaffCost(s) {
    const lvl = state.staff[s.id] || 0;
    return Math.floor(s.baseCost * Math.pow(s.costScale, lvl));
  }

  function getGearCost(g) {
    const lvl = state.gear[g.id] || 0;
    return Math.floor(g.baseCost * Math.pow(g.costScale, lvl));
  }

  function getDrinkUpgradeCost(d) {
    const lvl = state.drinks[d.id] || 0;
    if (lvl === 0) return d.unlockCost;
    return Math.floor(d.upgradeCost * Math.pow(1.48, lvl - 1));
  }

  function getBlessingCost(b) {
    const lvl = state.blessings[b.id] || 0;
    return Math.floor(b.baseCost * Math.pow(b.costScale, lvl));
  }

  function isDrinkAvailableInMenu(d) {
    if (!d.venueId) return true;
    return state.unlockedLocations.includes(d.venueId);
  }

  // ---------------------------------------------------------------------------
  // 5. BAKERY & CAFÉ FLOOR GEOMETRY + AISLE WAYPOINT PATHFINDING
  // ---------------------------------------------------------------------------
  const BAKERY_COUNTER_SPOT = { x: 70, y: 162 };
  const QUEUE_FRONT_Y = 258;
  const QUEUE_SPACING = 66;
  const ENTRANCE_POS = { x: 68, y: 506 };

  const DISHTUB_POS = { x: 774, y: 156 };
  const BOOTH_COORDS = [
    { id: 0, num: 1, x: 280, y: 278 },
    { id: 1, num: 2, x: 465, y: 278 },
    { id: 2, num: 3, x: 650, y: 278 },
    { id: 3, num: 4, x: 280, y: 418 },
    { id: 4, num: 5, x: 465, y: 418 },
    { id: 5, num: 6, x: 650, y: 418 }
  ];

  const COUNTER_SLOTS = Array.from({ length: 12 }, (_, i) => ({
    x: 262 + i * 40,
    y: 156
  }));

  const TIER1_SEATS = [
    { x: -31, y: 10 },
    { x: 31,  y: 10 }
  ];
  const TIER1_CUPS = [
    { x: -10, y: -2 },
    { x: 10,  y: -2 }
  ];

  const TIER2_SEATS = [
    { x: -27, y: -7 },
    { x: 27,  y: -7 },
    { x: 0,   y: 34 }
  ];
  const TIER2_CUPS = [
    { x: -13, y: -4 },
    { x: 13,  y: -4 },
    { x: 0,   y: 10 }
  ];

  const TIER3_SEATS = [
    { x: -24, y: -6 },
    { x: 24,  y: -6 },
    { x: -24, y: 34 },
    { x: 24,  y: 34 }
  ];
  const TIER3_CUPS = [
    { x: -24, y: -4 },
    { x: 24,  y: -4 },
    { x: -24, y: 11 },
    { x: 24,  y: 11 }
  ];

  const QUEUE_PARTY_OFFSETS = [
    { dx: 0,   dy: 0 },
    { dx: -15, dy: 12 },
    { dx: 15,  dy: 12 },
    { dx: 0,   dy: 23 }
  ];

  const FLOOR_OBSTACLES = [
    { kind: 'bakery', minX: 16, maxX: 232, minY: 168, maxY: 222 },
    ...BOOTH_COORDS.map((b) => ({
      kind: 'booth',
      id: b.id,
      minX: b.x - 58,
      maxX: b.x + 58,
      minY: b.y - 36,
      maxY: b.y + 38
    }))
  ];

  const AISLE_X = [146, 246, 372, 558, 742];
  const AISLE_Y = [162, 232, 349, 482];
  const AISLE_NODES = [];
  AISLE_Y.forEach((ay) => {
    AISLE_X.forEach((ax) => {
      if (!FLOOR_OBSTACLES.some((box) => ax > box.minX && ax < box.maxX && ay > box.minY && ay < box.maxY)) {
        AISLE_NODES.push({ x: ax, y: ay });
      }
    });
  });
  AISLE_NODES.push(
    { x: 70, y: 162 },
    { x: 112, y: 248 },
    { x: 146, y: 278 },
    { x: 146, y: 418 }
  );

  function isPointInBox(px, py, box) {
    return px > box.minX && px < box.maxX && py > box.minY && py < box.maxY;
  }

  function isPointInsideAnyObstacle(px, py) {
    return FLOOR_OBSTACLES.some((box) => isPointInBox(px, py, box));
  }

  function sanitizeTargetPoint(tx, ty) {
    for (let i = 0; i < FLOOR_OBSTACLES.length; i++) {
      const box = FLOOR_OBSTACLES[i];
      if (isPointInBox(tx, ty, box)) {
        const dLeft = Math.abs(tx - (box.minX - 6));
        const dRight = Math.abs(box.maxX + 6 - tx);
        const dTop = Math.abs(ty - (box.minY - 6));
        const dBot = Math.abs(box.maxY + 6 - ty);
        const m = Math.min(dLeft, dRight, dTop, dBot);
        if (m === dLeft) return { x: box.minX - 6, y: ty };
        if (m === dRight) return { x: box.maxX + 6, y: ty };
        if (m === dTop) return { x: tx, y: box.minY - 6 };
        return { x: tx, y: box.maxY + 6 };
      }
    }
    return { x: tx, y: ty };
  }

  function segmentIntersectsBox(x1, y1, x2, y2, box) {
    if (isPointInBox(x1, y1, box) && !isPointInBox(x2, y2, box)) {
      return false;
    }
    const dx = x2 - x1;
    const dy = y2 - y1;
    let t0 = 0;
    let t1 = 1;
    const p = [-dx, dx, -dy, dy];
    const q = [x1 - box.minX, box.maxX - x1, y1 - box.minY, box.maxY - y1];

    for (let i = 0; i < 4; i++) {
      if (Math.abs(p[i]) < 1e-8) {
        if (q[i] < 0) return false;
      } else {
        const r = q[i] / p[i];
        if (p[i] < 0) {
          if (r > t1) return false;
          if (r > t0) t0 = r;
        } else {
          if (r < t0) return false;
          if (r < t1) t1 = r;
        }
      }
    }
    return t0 <= t1;
  }

  function segmentIntersectsAnyObstacle(x1, y1, x2, y2) {
    for (let i = 0; i < FLOOR_OBSTACLES.length; i++) {
      if (segmentIntersectsBox(x1, y1, x2, y2, FLOOR_OBSTACLES[i])) {
        return true;
      }
    }
    return false;
  }

  function computePathPoints(startX, startY, rawGoalX, rawGoalY) {
    const goal = sanitizeTargetPoint(rawGoalX, rawGoalY);
    if (!segmentIntersectsAnyObstacle(startX, startY, goal.x, goal.y)) {
      return [goal];
    }

    const nodes = [{ x: startX, y: startY }, ...AISLE_NODES, goal];
    const n = nodes.length;
    const startIdx = 0;
    const goalIdx = n - 1;

    const dist = new Array(n).fill(Infinity);
    const prev = new Array(n).fill(-1);
    const visited = new Array(n).fill(false);
    dist[startIdx] = 0;

    for (let step = 0; step < n; step++) {
      let u = -1;
      let best = Infinity;
      for (let i = 0; i < n; i++) {
        if (!visited[i] && dist[i] < best) {
          best = dist[i];
          u = i;
        }
      }
      if (u === -1 || u === goalIdx) break;
      visited[u] = true;

      for (let v = 0; v < n; v++) {
        if (visited[v] || u === v) continue;
        if (!segmentIntersectsAnyObstacle(nodes[u].x, nodes[u].y, nodes[v].x, nodes[v].y)) {
          const w = Math.hypot(nodes[v].x - nodes[u].x, nodes[v].y - nodes[u].y);
          if (dist[u] + w < dist[v]) {
            dist[v] = dist[u] + w;
            prev[v] = u;
          }
        }
      }
    }

    if (prev[goalIdx] === -1) {
      return [goal];
    }

    const rawPath = [];
    let curr = goalIdx;
    while (curr !== -1) {
      rawPath.push(nodes[curr]);
      curr = prev[curr];
    }
    rawPath.reverse();

    const smoothed = [];
    let anchorIdx = 0;
    while (anchorIdx < rawPath.length - 1) {
      let furthest = anchorIdx + 1;
      for (let test = rawPath.length - 1; test > anchorIdx + 1; test--) {
        if (!segmentIntersectsAnyObstacle(rawPath[anchorIdx].x, rawPath[anchorIdx].y, rawPath[test].x, rawPath[test].y)) {
          furthest = test;
          break;
        }
      }
      smoothed.push({ x: rawPath[furthest].x, y: rawPath[furthest].y });
      anchorIdx = furthest;
    }

    return smoothed;
  }

  function getBoothStandPoint(booth, fromX, fromY) {
    const leftStand = { x: booth.x - 66, y: booth.y };
    const rightStand = { x: booth.x + 66, y: booth.y };
    const pathLeft = computePathPoints(fromX, fromY, leftStand.x, leftStand.y);
    const pathRight = computePathPoints(fromX, fromY, rightStand.x, rightStand.y);

    const pathLen = (sx, sy, pts) => {
      let total = 0;
      let cx = sx;
      let cy = sy;
      pts.forEach((p) => {
        total += Math.hypot(p.x - cx, p.y - cy);
        cx = p.x;
        cy = p.y;
      });
      return total;
    };

    return pathLen(fromX, fromY, pathLeft) <= pathLen(fromX, fromY, pathRight) ? leftStand : rightStand;
  }

  function moveAroundTables(actor, tx, ty, speed, dt) {
    const safeGoal = sanitizeTargetPoint(tx, ty);

    if (
      !actor._navGoal ||
      Math.hypot(actor._navGoal.x - safeGoal.x, actor._navGoal.y - safeGoal.y) > 4 ||
      !actor._navWaypoints ||
      actor._navWaypoints.length === 0
    ) {
      actor._navGoal = { x: safeGoal.x, y: safeGoal.y };
      actor._navWaypoints = computePathPoints(actor.x, actor.y, safeGoal.x, safeGoal.y);
    }

    let remainingDist = speed * dt;
    while (remainingDist > 0 && actor._navWaypoints.length > 0) {
      const wp = actor._navWaypoints[0];
      const dx = wp.x - actor.x;
      const dy = wp.y - actor.y;
      const dist = Math.hypot(dx, dy);

      if (dist <= remainingDist || dist < 1.5) {
        actor.x = wp.x;
        actor.y = wp.y;
        remainingDist -= dist;
        actor._navWaypoints.shift();
      } else {
        actor.x += (dx / dist) * remainingDist;
        actor.y += (dy / dist) * remainingDist;
        remainingDist = 0;
      }
    }

    const arrived = Math.hypot(safeGoal.x - actor.x, safeGoal.y - actor.y) < 3;
    if (arrived) {
      actor.x = safeGoal.x;
      actor.y = safeGoal.y;
      actor._navWaypoints = [];
      actor._navGoal = null;
    }
    return arrived;
  }

  // ---------------------------------------------------------------------------
  // 6. SIMULATION STATE (Parties, Pastries, VIP Critics, Rush Waves, Sky Events)
  // ---------------------------------------------------------------------------
  const sim = {
    booths: BOOTH_COORDS.map((b) => ({
      ...b,
      status: 'empty', // empty | walkingToBooth | waitingDrink | sipping | dirty
      partySize: 0,
      seatedCount: 0,
      members: [],
      remainingDrinks: [],
      deliveredDrinks: [],
      pairedPastries: 0,
      hasVip: false,
      archetypeMult: 1.0,
      timer: 0,
      claimedBy: null
    })),
    queueParties: [],
    walkingGuests: [],
    counterDrinks: [],
    wisps: [],
    popups: [],
    combo: 1.0,
    comboTimer: 0,
    spawnTimer: 1.2,
    wispTimer: 9.0,
    brewSurgeTimer: 0,
    minaAutoSurgeTimer: 18.0,

    // Events & Engagement Loops
    eventCharge: 75,         // 0..100 charge for manual VIP Critic / Rush Wave trigger
    nextTriggerMode: 'vip',  // alternates 'vip' | 'rush'
    vipPending: false,
    rushTimer: 0,
    rushServedCount: 0,
    skyEvent: null,          // { id, name, icon, timer }
    skyCooldown: 32.0,

    managerActor: {
      x: BAKERY_COUNTER_SPOT.x,
      y: BAKERY_COUNTER_SPOT.y,
      queue: [],
      hands: [],
      hopTimer: 0,
      statusText: 'At Bakery Counter',
      _navGoal: null,
      _navWaypoints: []
    },
    staffActors: {}
  };

  function syncStaffActors() {
    DATA.staff.forEach((s, idx) => {
      const lvl = state.staff[s.id] || 0;
      if (lvl > 0 && !sim.staffActors[s.id]) {
        sim.staffActors[s.id] = {
          id: s.id,
          x: 270 + idx * 110,
          y: 162,
          task: null,
          hands: [],
          _navGoal: null,
          _navWaypoints: []
        };
      } else if (lvl === 0 && sim.staffActors[s.id]) {
        delete sim.staffActors[s.id];
      }
    });
  }

  function addPopup(x, y, text, color) {
    sim.popups.push({ x, y, text, color: color || '#f59e0b', life: 1.4 });
  }

  function bumpCombo(x, y) {
    const step = sim.rushTimer > 0 ? 0.4 : 0.2;
    sim.combo = Math.min(3.0, +(sim.combo + step).toFixed(1));
    sim.comboTimer = 8.0;
    sim.managerActor.hopTimer = 0.45;
    if (sim.combo >= 2.0) {
      advanceQuestProgress('combo', 1);
    }
    if (sim.combo > 1.2) {
      addPopup(x, y - 24, `🔥 Dash x${sim.combo.toFixed(1)}!`, '#ea580c');
    }
  }

  function pickRandomUnlockedDrink() {
    const unlocked = DATA.drinks.filter((d) => isDrinkAvailableInMenu(d) && (state.drinks[d.id] || 0) > 0);
    if (unlocked.length === 0) return DATA.drinks[0];
    if (Math.random() < 0.45) {
      const feat = unlocked.find((d) => d.id === state.featuredDrink);
      if (feat) return feat;
    }
    return unlocked[Math.floor(Math.random() * unlocked.length)];
  }

  function rollPartySize() {
    const maxCap = Math.max(1, Math.min(CFG.maxPartySize || 4, getMaxUnlockedSeatCapacity()));
    if (maxCap === 1) return 1;
    const roll = Math.random();
    if (maxCap === 2) return roll < 0.45 ? 1 : 2;
    if (maxCap === 3) {
      if (roll < 0.35) return 1;
      if (roll < 0.68) return 2;
      return 3;
    }
    if (roll < 0.30) return 1;
    if (roll < 0.58) return 2;
    if (roll < 0.80) return 3;
    return 4;
  }

  function createGuestMemberAppearance(seedIdx, isVipLeader) {
    const stars = getCafeStarRating();
    const types = ['guest_cherub', 'guest_starling', 'guest_sprite'];
    if (stars >= 3) types.push('guest_seraph');

    const hairColors = ['#fef08a', '#93c5fd', '#f9a8d4', '#c4b5fd', '#ffffff'];
    const outfitColors = ['#60a5fa', '#a78bfa', '#34d399', '#f472b6', '#fbbf24'];
    const hairStyles = ['Cloud Bun', 'Fluffy Bob', 'Twin Curls', 'Long Waves', 'Short Crop'];
    const skinTones = ['#ffe7d6', '#f7d0b6', '#e0a986', '#b97a56'];
    const chosenDrink = pickRandomUnlockedDrink();

    // Higher Star Rating attracts High Seraphs (1.35x) & Comet Nobles (1.75x)
    let archetypeMult = 1.0;
    let headwear = 'None';
    let halo = 'Classic Gold';
    if (isVipLeader) {
      archetypeMult = 2.5;
      headwear = 'Mini Crown';
      halo = 'Astral Prism';
    } else if (stars >= 4 && Math.random() < 0.3) {
      archetypeMult = 1.75; // Comet Noble
      headwear = 'Comet Tiara';
      halo = 'Starry Halo';
    } else if (stars >= 3 && Math.random() < 0.35) {
      archetypeMult = 1.35; // High Seraph
      halo = 'Double Ring';
    }

    return {
      spriteKey: types[(seedIdx + Math.floor(Math.random() * types.length)) % types.length],
      skin: skinTones[Math.floor(Math.random() * skinTones.length)],
      hairColor: isVipLeader ? '#fef08a' : hairColors[(seedIdx + Math.floor(Math.random() * hairColors.length)) % hairColors.length],
      hairStyle: hairStyles[(seedIdx + Math.floor(Math.random() * hairStyles.length)) % hairStyles.length],
      outfitColor: isVipLeader ? '#f59e0b' : outfitColors[(seedIdx + Math.floor(Math.random() * outfitColors.length)) % outfitColors.length],
      headwear,
      halo,
      wings: isVipLeader ? 'Seraph Tri-Wing' : 'Mini Fluff',
      drinkId: chosenDrink.id,
      isVip: !!isVipLeader,
      archetypeMult
    };
  }

  function spawnParty(forceVip) {
    if (sim.queueParties.length >= 3) return;
    if (getUnlockedBoothCount() === 0) return;

    const isVip = !!forceVip || sim.vipPending;
    if (isVip) sim.vipPending = false;

    const size = isVip ? Math.min(2, rollPartySize()) : rollPartySize();
    const members = [];
    for (let i = 0; i < size; i++) {
      members.push(createGuestMemberAppearance(i, isVip && i === 0));
    }

    sim.queueParties.push({
      id: 'p_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      size,
      isVip,
      members,
      x: ENTRANCE_POS.x,
      y: ENTRANCE_POS.y,
      claimedBy: null
    });

    if (isVip) {
      addPopup(ENTRANCE_POS.x + 26, ENTRANCE_POS.y - 38, '⭐ VIP Critic Arrived!', '#f59e0b');
    }
  }

  function findAvailableBoothForParty(partySize) {
    let bestBooth = null;
    let bestCap = Infinity;

    for (let i = 0; i < 6; i++) {
      const lvl = getBoothLevel(i);
      const cap = getBoothCapacity(lvl);
      const b = sim.booths[i];
      if (lvl > 0 && b.status === 'empty' && !b.claimedBy && cap >= partySize) {
        if (cap < bestCap) {
          bestCap = cap;
          bestBooth = b;
        }
      }
    }
    return bestBooth;
  }

  function getServePayout(drinkId, booth) {
    const d = DATA.drinks.find((x) => x.id === drinkId) || DATA.drinks[0];
    const dLvl = Math.max(1, state.drinks[d.id] || 1);
    const loc = getLocation();
    const strat = getStrategy();
    const perk = getManagerPerk();
    const boothIdx = booth ? booth.id : 0;
    const boothLvl = getBoothLevel(boothIdx);
    const boothMult = getBoothOutputMultiplier(boothLvl);

    // Angel skill tree bonuses
    const minaBonus = (state.staff.mina || 0) >= 10 ? 1.25 : 1.0;
    const pipBonus = (state.staff.pip || 0) >= 5 ? 1.20 : 1.0;
    const aureliaBonus = (state.staff.aurelia || 0) >= 10 ? 1.30 : 1.0;
    const vipMult = booth && booth.hasVip ? 2.2 + (state.blessings.vip_bell || 0) * 0.2 : 1.0;
    const archMult = booth ? booth.archetypeMult || 1.0 : 1.0;

    // Pastry pairing doubles Serenity tips; Gilded Harp Jukebox adds +4% per level
    const hasPastry = booth && booth.pairedPastries > 0;
    const pastryMult = hasPastry ? 2.0 + (state.blessings.oven_hearth || 0) * 0.25 : 1.0;
    const harpMult = 1 + (state.furniture.harp || 0) * 0.04;

    const star =
      d.baseVal *
      (1 + (dLvl - 1) * 0.25) *
      loc.starlightMult *
      strat.starMult *
      perk.starMult *
      getStarRatingMultiplier() *
      getFeatherMultiplier() *
      boothMult *
      minaBonus *
      aureliaBonus *
      vipMult *
      archMult *
      getSkyStarlightMult() *
      sim.combo;

    const ser =
      (6 + d.baseVal * 0.22) *
      loc.serenityMult *
      strat.serMult *
      perk.serMult *
      getStarRatingMultiplier() *
      getFeatherMultiplier() *
      boothMult *
      pipBonus *
      aureliaBonus *
      pastryMult *
      harpMult *
      vipMult *
      archMult *
      getSkySerenityMult() *
      sim.combo;

    return { star, ser };
  }

  function enqueueManagerTask(task) {
    const mgr = sim.managerActor;
    if (mgr.queue.length >= CFG.maxManagerQueue) {
      addPopup(mgr.x, mgr.y - 34, 'Queue Full (6/6)!', '#ef4444');
      return false;
    }
    if (mgr.queue.some((q) => q.type === task.type && q.targetId === task.targetId)) {
      return false;
    }
    mgr.queue.push(task);
    return true;
  }

  function dispatchPartyFromCounterToBooth(party, booth) {
    // Pair stocked pastries from the glass pastry case (up to 1 per guest)
    const paired = Math.min(state.pastryStock, party.size);
    if (paired > 0) {
      state.pastryStock -= paired;
      advanceQuestProgress('pastry', paired);
    }

    const maxArch = party.members.reduce((acc, m) => Math.max(acc, m.archetypeMult || 1.0), 1.0);

    booth.status = 'walkingToBooth';
    booth.partySize = party.size;
    booth.seatedCount = 0;
    booth.members = party.members.slice();
    booth.remainingDrinks = party.members.map((m) => m.drinkId);
    booth.deliveredDrinks = [];
    booth.pairedPastries = paired;
    booth.hasVip = !!party.isVip;
    booth.archetypeMult = maxArch;
    booth.claimedBy = null;

    party.members.forEach((member) => {
      spawnCounterDrink(booth.id, member.drinkId);
    });

    party.members.forEach((member, seatIdx) => {
      const offset = QUEUE_PARTY_OFFSETS[seatIdx] || { dx: 0, dy: 0 };
      sim.walkingGuests.push({
        id: party.id + '_m' + seatIdx,
        member,
        seatIdx,
        boothId: booth.id,
        delay: seatIdx * 0.18,
        x: Math.min(126, party.x + 28 + offset.dx * 0.4),
        y: party.y + offset.dy * 0.5,
        _navGoal: null,
        _navWaypoints: []
      });
    });

    return paired;
  }

  function triggerHudEventAction() {
    if (sim.eventCharge < 100) return;
    sim.eventCharge = 0;
    if (sim.nextTriggerMode === 'vip') {
      sim.nextTriggerMode = 'rush';
      sim.vipPending = true;
      spawnParty(true);
    } else {
      sim.nextTriggerMode = 'vip';
      sim.rushTimer = 25.0;
      sim.rushServedCount = 0;
      addPopup(420, 220, '⚡ 25s HEAVENLY RUSH! Serve 5 Guests for 💎!', '#ea580c');
    }
    updateHud();
  }

  function handleCanvasClick(evt) {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const mx = (evt.clientX - rect.left) * scaleX;
    const my = (evt.clientY - rect.top) * scaleY;

    // 1. Check Golden Feather Wisps
    for (let i = 0; i < sim.wisps.length; i++) {
      const w = sim.wisps[i];
      if (Math.hypot(mx - w.x, my - w.y) <= 28) {
        const safePt = sanitizeTargetPoint(w.x, w.y);
        enqueueManagerTask({ type: 'wisp', targetId: w.id, x: safePt.x, y: safePt.y, label: 'Catch Wisp' });
        return;
      }
    }

    // 2. Check Glass Pastry Case / Hearth Oven (x=118..232, y=162..222) -> Bake Pastry Batch!
    if (mx >= 118 && mx <= 232 && my >= 162 && my <= 222) {
      queuePastryBatch(false);
      return;
    }

    // 3. Check Front Party at the Bakery Counter OR clicking the Register Counter (x=18..118)
    const clickedRegister = mx >= 18 && mx <= 118 && my >= 162 && my <= 235;
    if (sim.queueParties.length > 0) {
      const frontParty = sim.queueParties[0];
      const clickedFrontParty =
        Math.abs(mx - frontParty.x) <= 44 && Math.abs(my - (frontParty.y + 8)) <= 44;
      if (clickedFrontParty || clickedRegister) {
        if (frontParty.claimedBy && frontParty.claimedBy !== 'manager') {
          addPopup(frontParty.x, frontParty.y - 24, 'Staff Angel taking order!', '#8b5cf6');
          return;
        }
        const booth = findAvailableBoothForParty(frontParty.size);
        if (!booth) {
          const anyEmpty = sim.booths.some((b, idx) => getBoothLevel(idx) > 0 && b.status === 'empty' && !b.claimedBy);
          const msg = anyEmpty
            ? `Need Tier ${frontParty.size === 3 ? '2+ (3-Seat)' : '3+ (4-Seat)'} Table!`
            : 'All Tables Full!';
          addPopup(frontParty.x + 28, frontParty.y - 24, msg, '#ef4444');
          return;
        }
        frontParty.claimedBy = 'manager';
        booth.claimedBy = 'manager';
        const partyTag = frontParty.isVip
          ? '⭐ VIP Order'
          : frontParty.size > 1
          ? `Party of ${frontParty.size}`
          : 'Order';
        enqueueManagerTask({
          type: 'counter_order',
          targetId: frontParty.id,
          boothId: booth.id,
          x: BAKERY_COUNTER_SPOT.x,
          y: BAKERY_COUNTER_SPOT.y,
          label: `${partyTag} → #${booth.num}`
        });
        return;
      }
    }

    // 4. Check Prepared Drinks on the Backwall Counter Coasters
    for (let i = 0; i < sim.counterDrinks.length; i++) {
      const cd = sim.counterDrinks[i];
      if (Math.hypot(mx - cd.x, my - cd.y) <= 22) {
        if (cd.claimedBy && cd.claimedBy !== 'manager') {
          addPopup(cd.x, cd.y - 20, 'Staff Angel delivering!', '#8b5cf6');
          return;
        }
        cd.claimedBy = 'manager';
        enqueueManagerTask({
          type: 'pickup_deliver',
          targetId: cd.id,
          boothId: cd.boothId,
          x: cd.x,
          y: cd.y + 8,
          label: `Serve Table #${cd.boothId + 1}`
        });
        return;
      }
    }

    // 5. Check Unlocked Seating Spots (#1 - #6)
    const mgr = sim.managerActor;
    const refPos = mgr.queue.length > 0 ? mgr.queue[mgr.queue.length - 1] : mgr;

    for (let i = 0; i < 6; i++) {
      if (getBoothLevel(i) <= 0) continue;
      const b = sim.booths[i];
      if (Math.abs(mx - b.x) <= 58 && Math.abs(my - b.y) <= 44) {
        if (b.claimedBy && b.claimedBy !== 'manager') {
          addPopup(b.x, b.y - 30, 'Staff Angel handling!', '#8b5cf6');
          return;
        }
        const stand = getBoothStandPoint(b, refPos.x, refPos.y);

        if (b.status === 'waitingDrink' || b.status === 'walkingToBooth') {
          const heldIdx = mgr.hands.findIndex((h) => h.kind === 'drink' && h.boothId === b.id);
          if (heldIdx !== -1) {
            enqueueManagerTask({ type: 'deliver_only', targetId: b.id, x: stand.x, y: stand.y, label: `Deliver #${b.num}` });
            return;
          }
          const cd = sim.counterDrinks.find((c) => c.boothId === b.id && !c.claimedBy);
          if (cd) {
            cd.claimedBy = 'manager';
            enqueueManagerTask({ type: 'pickup_deliver', targetId: cd.id, boothId: b.id, x: cd.x, y: cd.y + 8, label: `Serve #${b.num}` });
          } else {
            const staffCarrying = Object.values(sim.staffActors).some((a) =>
              a.hands.some((h) => h.kind === 'drink' && h.boothId === b.id)
            );
            const mgrQueued = mgr.queue.some((q) => q.boothId === b.id || q.targetId === b.id);
            if (mgrQueued) {
              addPopup(b.x, b.y - 28, 'Already in Manager Queue!', '#d97706');
            } else if (staffCarrying) {
              addPopup(b.x, b.y - 28, 'Staff Angel on the way!', '#8b5cf6');
            } else {
              addPopup(b.x, b.y - 28, 'Preparing order...', '#d97706');
            }
          }
          return;
        }
        if (b.status === 'dirty') {
          b.claimedBy = 'manager';
          enqueueManagerTask({ type: 'bus_booth', targetId: b.id, x: stand.x, y: stand.y, label: `Clear #${b.num}` });
          return;
        }
      }
    }

    // 6. Check Backwall Coffee Machines (+25% Brew Surge)
    if (my >= 74 && my <= 145 && mx >= 245 && mx <= 720) {
      enqueueManagerTask({
        type: 'brew_surge',
        targetId: 'line',
        x: Math.min(700, Math.max(265, mx)),
        y: 162,
        label: 'Brew Surge'
      });
    }
  }

  function applyDrinkDeliveredToBooth(booth, drinkId) {
    const remIdx = booth.remainingDrinks.indexOf(drinkId);
    if (remIdx !== -1) {
      booth.remainingDrinks.splice(remIdx, 1);
    }
    booth.deliveredDrinks.push(drinkId);

    const pay = getServePayout(drinkId, booth);
    state.starlight += pay.star;
    state.serenity += pay.ser;
    state.totalServed += 1;
    advanceQuestProgress('serve', 1);

    if (sim.rushTimer > 0) {
      sim.rushServedCount += 1;
      if (sim.rushServedCount === 5) {
        state.shards = (state.shards || 0) + 1;
        state.totalShardsEarned = (state.totalShardsEarned || 0) + 1;
        const rushBonus = Math.max(60, getStarlightPerSec() * 8);
        state.starlight += rushBonus;
        addPopup(booth.x, booth.y - 44, `⚡ RUSH CHEST! +1 💎 +${fmt(rushBonus)} ✨`, '#ea580c');
      }
    }

    if (booth.remainingDrinks.length === 0) {
      booth.status = 'sipping';
      booth.timer = 4.4;
      booth.claimedBy = null;

      // VIP Critic payout when their entire table is served!
      if (booth.hasVip) {
        const vipShards = 1 + ((state.staff.pip || 0) >= 15 ? 1 : 0);
        state.shards = (state.shards || 0) + vipShards;
        state.totalShardsEarned = (state.totalShardsEarned || 0) + vipShards;
        addPopup(booth.x, booth.y - 42, `⭐ VIP DELIGHTED! +${vipShards} 💎`, '#f59e0b');
      }
    }
    return pay;
  }

  function updateManagerActor(dt) {
    const mgr = sim.managerActor;
    if (mgr.hopTimer > 0) mgr.hopTimer = Math.max(0, mgr.hopTimer - dt);

    const perk = getManagerPerk();
    const strat = getStrategy();
    const slipperMult = 1 + (state.gear.slippers || 0) * 0.12;
    const speed = 245 * perk.speedMult * strat.speedMult * slipperMult;

    const dirtyCount = mgr.hands.filter((h) => h.kind === 'dishes').length;
    if (dirtyCount >= 2 || (dirtyCount > 0 && mgr.queue.length === 0)) {
      mgr.statusText = 'Bussing to Dish Tub';
      if (moveAroundTables(mgr, DISHTUB_POS.x - 32, DISHTUB_POS.y + 6, speed, dt)) {
        mgr.hands = mgr.hands.filter((h) => h.kind !== 'dishes');
        addPopup(DISHTUB_POS.x, DISHTUB_POS.y - 16, '✨ Sparkle Clean!', '#06b6d4');
      }
      return;
    }

    if (mgr.queue.length === 0) {
      mgr.statusText = 'At Bakery Counter';
      moveAroundTables(mgr, BAKERY_COUNTER_SPOT.x, BAKERY_COUNTER_SPOT.y, speed * 0.85, dt);
      return;
    }

    const task = mgr.queue[0];
    mgr.statusText = task.label;

    if (task.type === 'wisp') {
      const wIdx = sim.wisps.findIndex((w) => w.id === task.targetId);
      if (wIdx === -1) {
        mgr.queue.shift();
        return;
      }
      const w = sim.wisps[wIdx];
      const safeWisp = sanitizeTargetPoint(w.x, w.y);
      task.x = safeWisp.x;
      task.y = safeWisp.y;
      if (moveAroundTables(mgr, safeWisp.x, safeWisp.y, speed, dt)) {
        sim.wisps.splice(wIdx, 1);
        const bonusStar = Math.max(15, getStarlightPerSec() * 8);
        const bonusSer = Math.max(10, getSerenityPerSec() * 6);
        state.starlight += bonusStar;
        state.serenity += bonusSer;
        bumpCombo(w.x, w.y);
        addPopup(w.x, w.y, `+${fmt(bonusStar)} ✨ +${fmt(bonusSer)} 💖`, '#f59e0b');
        mgr.queue.shift();
      }
      return;
    }

    if (task.type === 'counter_order') {
      const pIdx = sim.queueParties.findIndex((p) => p.id === task.targetId);
      const booth = sim.booths[task.boothId];
      if (pIdx === -1 || !booth || booth.status !== 'empty') {
        if (booth && booth.claimedBy === 'manager') booth.claimedBy = null;
        mgr.queue.shift();
        return;
      }
      if (moveAroundTables(mgr, BAKERY_COUNTER_SPOT.x, BAKERY_COUNTER_SPOT.y, speed, dt)) {
        const party = sim.queueParties.splice(pIdx, 1)[0];
        const icons = party.members
          .map((m) => (DATA.drinks.find((d) => d.id === m.drinkId) || DATA.drinks[0]).icon)
          .join('');
        const paired = dispatchPartyFromCounterToBooth(party, booth);
        bumpCombo(70, 210);
        const pastryNote = paired > 0 ? `+${paired}🥐` : '';
        const label = party.size > 1 ? `Party ${party.size} (${icons}${pastryNote}) → #${booth.num}` : `${icons}${pastryNote} → #${booth.num}`;
        addPopup(104, 195, label, '#8b5cf6');
        mgr.queue.shift();
      }
      return;
    }

    if (task.type === 'pickup_deliver') {
      const cdIdx = sim.counterDrinks.findIndex((c) => c.id === task.targetId);
      const booth = sim.booths[task.boothId];
      if (cdIdx === -1 || !booth || (booth.status !== 'waitingDrink' && booth.status !== 'walkingToBooth')) {
        if (booth && booth.claimedBy === 'manager') booth.claimedBy = null;
        mgr.queue.shift();
        return;
      }
      const cd = sim.counterDrinks[cdIdx];
      if (mgr.hands.length >= 2) {
        cd.claimedBy = null;
        addPopup(mgr.x, mgr.y - 24, 'Hands Full!', '#ef4444');
        mgr.queue.shift();
        return;
      }
      if (moveAroundTables(mgr, cd.x, cd.y + 8, speed, dt)) {
        sim.counterDrinks.splice(cdIdx, 1);
        mgr.hands.push({ kind: 'drink', boothId: cd.boothId, drinkId: cd.drinkId });
        const stand = getBoothStandPoint(booth, mgr.x, mgr.y);
        mgr.queue[0] = { type: 'deliver_only', targetId: booth.id, x: stand.x, y: stand.y, label: `Deliver #${booth.num}` };

        if (
          mgr.hands.length < 2 &&
          mgr.queue.length > 1 &&
          mgr.queue[1].type === 'pickup_deliver' &&
          mgr.queue[1].boothId === booth.id
        ) {
          const nextTask = mgr.queue[1];
          mgr.queue[1] = mgr.queue[0];
          mgr.queue[0] = nextTask;
        }
      }
      return;
    }

    if (task.type === 'deliver_only') {
      const booth = sim.booths[task.targetId];
      const matchingDrinks = mgr.hands.filter((h) => h.kind === 'drink' && h.boothId === task.targetId);
      if (!booth || (booth.status !== 'waitingDrink' && booth.status !== 'walkingToBooth') || matchingDrinks.length === 0) {
        mgr.queue.shift();
        return;
      }
      if (moveAroundTables(mgr, task.x, task.y, speed, dt)) {
        if (booth.status === 'walkingToBooth') return;

        let totalStar = 0;
        let totalSer = 0;
        for (let i = mgr.hands.length - 1; i >= 0; i--) {
          const h = mgr.hands[i];
          if (h.kind === 'drink' && h.boothId === task.targetId) {
            mgr.hands.splice(i, 1);
            const pay = applyDrinkDeliveredToBooth(booth, h.drinkId);
            totalStar += pay.star;
            totalSer += pay.ser;
          }
        }
        bumpCombo(booth.x, booth.y);
        addPopup(booth.x, booth.y - 24, `+${fmt(totalStar)} ✨ +${fmt(totalSer)} 💖`, '#f59e0b');
        mgr.queue.shift();
      }
      return;
    }

    if (task.type === 'bus_booth') {
      const booth = sim.booths[task.targetId];
      if (!booth || booth.status !== 'dirty') {
        if (booth && booth.claimedBy === 'manager') booth.claimedBy = null;
        mgr.queue.shift();
        return;
      }
      if (mgr.hands.length >= 2) {
        booth.claimedBy = null;
        mgr.queue.shift();
        return;
      }
      if (moveAroundTables(mgr, task.x, task.y, speed, dt)) {
        const partyMult = 1 + Math.max(0, (booth.partySize || 1) - 1) * 0.45;
        const boothMult = getBoothOutputMultiplier(getBoothLevel(booth.id));
        const dishtubMult = 1 + (state.furniture.dishtub || 0) * 0.15;
        booth.status = 'empty';
        booth.partySize = 0;
        booth.seatedCount = 0;
        booth.members = [];
        booth.remainingDrinks = [];
        booth.deliveredDrinks = [];
        booth.pairedPastries = 0;
        booth.hasVip = false;
        booth.archetypeMult = 1.0;
        booth.claimedBy = null;
        mgr.hands.push({ kind: 'dishes', boothId: booth.id });
        const tip = (8 + getSerenityPerSec() * 0.45) * partyMult * boothMult * dishtubMult * sim.combo;
        state.serenity += tip;
        advanceQuestProgress('bus', 1);
        bumpCombo(booth.x, booth.y);
        addPopup(booth.x, booth.y - 24, `Cleared! +${fmt(tip)} 💖`, '#ec4899');
        mgr.queue.shift();
      }
      return;
    }

    if (task.type === 'brew_surge') {
      if (moveAroundTables(mgr, task.x, task.y, speed, dt)) {
        sim.brewSurgeTimer = 8.0;
        bumpCombo(task.x, task.y - 20);
        addPopup(task.x, task.y - 28, '⚡ +25% Brew Surge!', '#f59e0b');
        mgr.queue.shift();
      }
    }
  }

  function spawnCounterDrink(boothId, drinkId) {
    const usedSlots = sim.counterDrinks.map((c) => c.slotIdx);
    let slotIdx = 0;
    while (usedSlots.includes(slotIdx) && slotIdx < COUNTER_SLOTS.length - 1) slotIdx++;
    const slot = COUNTER_SLOTS[slotIdx];
    const stackDepth = usedSlots.filter((idx) => idx === slotIdx).length;
    sim.counterDrinks.push({
      id: 'cd_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      boothId,
      drinkId,
      slotIdx,
      x: slot.x - stackDepth * 6,
      y: slot.y - stackDepth * 5,
      claimedBy: null
    });
  }

  // Autonomous Staff Angels (With Lv.5 / Lv.10 / Lv.15 Skill Tree Behavior!)
  function updateStaffActors(dt) {
    const slipperMult = 1 + (state.gear.slippers || 0) * 0.12;
    const strat = getStrategy();
    const aureliaTeamSpeed = (state.staff.aurelia || 0) >= 5 ? 1.15 : 1.0;

    DATA.staff.forEach((s) => {
      const lvl = state.staff[s.id] || 0;
      const actor = sim.staffActors[s.id];
      if (lvl <= 0 || !actor) return;

      const look = state.staffLook[s.id] || {};
      const role = look.role || 'all';
      const soraSpeedMult = s.id === 'sora' && lvl >= 5 ? 1.25 : 1.0;
      const speed = (s.speed + (lvl - 1) * 14) * slipperMult * strat.speedMult * aureliaTeamSpeed * soraSpeedMult;

      // Sora Lv.10 Dual-Bus Carry: waits until 2 dirty stacks (or no more dirty tables) before visiting Dish Tub
      const maxDishes = s.id === 'sora' && lvl >= 10 ? 2 : 1;
      const dishCount = actor.hands.filter((h) => h.kind === 'dishes').length;
      const anyDirtyLeft = sim.booths.some((x, idx) => getBoothLevel(idx) > 0 && x.status === 'dirty' && !x.claimedBy);

      if (dishCount >= maxDishes || (dishCount > 0 && !anyDirtyLeft && !actor.task)) {
        if (moveAroundTables(actor, DISHTUB_POS.x - 32, DISHTUB_POS.y + 6, speed, dt)) {
          actor.hands = actor.hands.filter((h) => h.kind !== 'dishes');
        }
        return;
      }

      // Deliver held drink(s) — Mina Lv.5 Dual-Tray carries up to 2 drinks for the same booth!
      const heldDrinks = actor.hands.filter((h) => h.kind === 'drink');
      if (heldDrinks.length > 0 && (!actor.task || actor.task.type !== 'deliver')) {
        const targetBoothId = heldDrinks[0].boothId;
        const booth = sim.booths[targetBoothId];
        if (!booth || (booth.status !== 'waitingDrink' && booth.status !== 'walkingToBooth')) {
          actor.hands = actor.hands.filter((h) => h.kind !== 'drink');
          return;
        }
        const stand = getBoothStandPoint(booth, actor.x, actor.y);
        if (moveAroundTables(actor, stand.x, stand.y, speed, dt)) {
          if (booth.status === 'walkingToBooth') return;
          let totalStar = 0;
          for (let i = actor.hands.length - 1; i >= 0; i--) {
            const h = actor.hands[i];
            if (h.kind === 'drink' && h.boothId === targetBoothId) {
              actor.hands.splice(i, 1);
              const pay = applyDrinkDeliveredToBooth(booth, h.drinkId);
              totalStar += pay.star;
            }
          }
          addPopup(booth.x, booth.y - 22, `+${fmt(totalStar)} ✨`, '#f59e0b');
        }
        return;
      }

      // Assign an unclaimed task matching station role
      if (!actor.task) {
        const orderOfOps =
          role === 'greeter'
            ? ['counter_order', 'deliver', 'bus']
            : role === 'runner'
            ? ['deliver', 'counter_order', 'bus']
            : role === 'busser'
            ? ['bus', 'deliver', 'counter_order']
            : ['deliver', 'counter_order', 'bus'];

        for (const op of orderOfOps) {
          if (op === 'deliver') {
            const cd = sim.counterDrinks.find((c) => !c.claimedBy);
            if (cd) {
              cd.claimedBy = s.id;
              actor.task = { type: 'deliver', cdId: cd.id, boothId: cd.boothId };
              break;
            }
          } else if (op === 'counter_order') {
            const p = sim.queueParties.length > 0 && !sim.queueParties[0].claimedBy ? sim.queueParties[0] : null;
            const b = p ? findAvailableBoothForParty(p.size) : null;
            if (p && b && Math.abs(p.y - QUEUE_FRONT_Y) < 18) {
              p.claimedBy = s.id;
              b.claimedBy = s.id;
              actor.task = { type: 'counter_order', partyId: p.id, boothId: b.id };
              break;
            }
          } else if (op === 'bus') {
            const b = sim.booths.find((x, idx) => getBoothLevel(idx) > 0 && x.status === 'dirty' && !x.claimedBy);
            if (b) {
              b.claimedBy = s.id;
              const stand = getBoothStandPoint(b, actor.x, actor.y);
              actor.task = { type: 'bus', boothId: b.id, stand };
              break;
            }
          }
        }
      }

      if (!actor.task) {
        const idx = DATA.staff.findIndex((x) => x.id === s.id);
        moveAroundTables(actor, 275 + idx * 110, 162, speed * 0.5, dt);
        return;
      }

      const t = actor.task;
      if (t.type === 'counter_order') {
        const pIdx = sim.queueParties.findIndex((p) => p.id === t.partyId);
        const b = sim.booths[t.boothId];
        if (pIdx === -1 || !b || b.status !== 'empty') {
          if (b && b.claimedBy === s.id) b.claimedBy = null;
          actor.task = null;
          return;
        }
        if (moveAroundTables(actor, BAKERY_COUNTER_SPOT.x + 26, BAKERY_COUNTER_SPOT.y, speed, dt)) {
          const party = sim.queueParties.splice(pIdx, 1)[0];
          dispatchPartyFromCounterToBooth(party, b);
          actor.task = null;
        }
      } else if (t.type === 'deliver') {
        const cdIdx = sim.counterDrinks.findIndex((c) => c.id === t.cdId);
        if (cdIdx === -1) {
          actor.task = null;
          return;
        }
        const cd = sim.counterDrinks[cdIdx];
        if (moveAroundTables(actor, cd.x, cd.y + 8, speed, dt)) {
          sim.counterDrinks.splice(cdIdx, 1);
          actor.hands.push({ kind: 'drink', boothId: cd.boothId, drinkId: cd.drinkId });
          actor.task = null;

          // Mina Lv.5 Dual-Tray Carry: grab a 2nd drink for the same booth if available!
          if (s.id === 'mina' && lvl >= 5 && actor.hands.length < 2) {
            const secondCd = sim.counterDrinks.find((c) => !c.claimedBy && c.boothId === cd.boothId);
            if (secondCd) {
              secondCd.claimedBy = s.id;
              actor.task = { type: 'deliver', cdId: secondCd.id, boothId: secondCd.boothId };
            }
          }
        }
      } else if (t.type === 'bus') {
        const b = sim.booths[t.boothId];
        if (!b || b.status !== 'dirty') {
          if (b && b.claimedBy === s.id) b.claimedBy = null;
          actor.task = null;
          return;
        }
        if (moveAroundTables(actor, t.stand.x, t.stand.y, speed, dt)) {
          const partyMult = 1 + Math.max(0, (b.partySize || 1) - 1) * 0.45;
          const boothMult = getBoothOutputMultiplier(getBoothLevel(b.id));
          const dishtubMult = 1 + (state.furniture.dishtub || 0) * 0.15;
          b.status = 'empty';
          b.partySize = 0;
          b.seatedCount = 0;
          b.members = [];
          b.remainingDrinks = [];
          b.deliveredDrinks = [];
          b.pairedPastries = 0;
          b.hasVip = false;
          b.archetypeMult = 1.0;
          b.claimedBy = null;
          state.serenity += (6 + getSerenityPerSec() * 0.35) * partyMult * boothMult * dishtubMult;
          advanceQuestProgress('bus', 1);

          // Sora Lv.15 Instant Polish: dishes vanish into sparkles without needing a Dish Tub run!
          if (s.id === 'sora' && lvl >= 15) {
            addPopup(b.x, b.y - 20, '✨ Instant Polish!', '#8b5cf6');
          } else {
            actor.hands.push({ kind: 'dishes', boothId: b.id });
          }
          actor.task = null;
        }
      }
    });
  }

  function stepSimulation(dt) {
    const surgeMult = sim.brewSurgeTimer > 0 ? 1.25 : 1.0;
    if (sim.brewSurgeTimer > 0) sim.brewSurgeTimer = Math.max(0, sim.brewSurgeTimer - dt);

    state.starlight += getStarlightPerSec() * surgeMult * dt;
    state.serenity += getSerenityPerSec() * dt;

    // 1. Bakery Oven Progression + Pip Lv.10 Auto-Bake
    const maxPastries = getPastryCaseCapacity();
    if ((state.staff.pip || 0) >= 10 && state.pastryStock < 2 && state.ovenBatches === 0) {
      queuePastryBatch(true);
    }
    if (state.ovenBatches > 0) {
      const bakeDur = getOvenBakeDuration();
      state.ovenTimer += dt;
      if (state.ovenTimer >= bakeDur) {
        state.ovenTimer = 0;
        state.ovenBatches = Math.max(0, state.ovenBatches - 1);
        const yieldCount = CFG.pastryBatchYield || 3;
        state.pastryStock = Math.min(maxPastries, state.pastryStock + yieldCount);
        addPopup(175, 155, `+${yieldCount} 🥐 Fresh!`, '#ec4899');
      }
    }

    // 2. Mina Lv.15 Auto-Brew Surge
    if ((state.staff.mina || 0) >= 15) {
      sim.minaAutoSurgeTimer -= dt;
      if (sim.minaAutoSurgeTimer <= 0) {
        sim.minaAutoSurgeTimer = 26.0;
        sim.brewSurgeTimer = Math.max(sim.brewSurgeTimer, 8.0);
        addPopup(480, 96, '⚡ Mina Auto-Surge!', '#f59e0b');
      }
    }

    // 3. Event Charge & Rush Timer
    if (sim.rushTimer > 0) {
      sim.rushTimer = Math.max(0, sim.rushTimer - dt);
    } else if (sim.eventCharge < 100) {
      sim.eventCharge = Math.min(100, sim.eventCharge + dt * 1.65); // Charges every ~60s
    }

    // 4. Benign Random Sky Events
    if (sim.skyEvent) {
      sim.skyEvent.timer -= dt;
      if (sim.skyEvent.timer <= 0) {
        sim.skyEvent = null;
        sim.skyCooldown = 48.0;
      }
    } else {
      sim.skyCooldown -= dt;
      if (sim.skyCooldown <= 0) {
        const events = [
          { id: 'shooting_stars', name: '🌠 Shooting Stars (2× ✨)', icon: '🌠' },
          { id: 'rainbow_mist',   name: '🌈 Rainbow Mist (2× 💖)',   icon: '🌈' },
          { id: 'sunbeam',        name: '☀️ Sunbeam Bloom (2× Oven)', icon: '☀️' }
        ];
        const chosen = events[Math.floor(Math.random() * events.length)];
        const extraDur = (state.blessings.sky_prism || 0) * 10;
        sim.skyEvent = Object.assign({}, chosen, { timer: 28 + extraDur });
        addPopup(420, 125, `${chosen.name}!`, '#7c3aed');
      }
    }

    if (sim.comboTimer > 0) {
      sim.comboTimer -= dt;
      if (sim.comboTimer <= 0) sim.combo = 1.0;
    }

    // 5. Spawn Solo / Group Parties (2x faster during Rush Wave)
    sim.spawnTimer -= dt;
    if (sim.spawnTimer <= 0) {
      spawnParty(false);
      const baseSpawn = Math.max(2.6, 5.5 - getUnlockedBoothCount() * 0.45);
      sim.spawnTimer = sim.rushTimer > 0 ? baseSpawn * 0.48 : baseSpawn;
    }

    sim.queueParties.forEach((p, idx) => {
      const targetY = QUEUE_FRONT_Y + idx * QUEUE_SPACING;
      if (p.y > targetY) {
        p.y = Math.max(targetY, p.y - 140 * dt);
      } else if (p.y < targetY) {
        p.y = Math.min(targetY, p.y + 140 * dt);
      }
    });

    const guestWalkSpeed = sim.skyEvent && sim.skyEvent.id === 'rainbow_mist' ? 195 : 155;
    for (let i = sim.walkingGuests.length - 1; i >= 0; i--) {
      const wg = sim.walkingGuests[i];
      if (wg.delay > 0) {
        wg.delay -= dt;
        continue;
      }
      const booth = sim.booths[wg.boothId];
      if (!booth) {
        sim.walkingGuests.splice(i, 1);
        continue;
      }
      const stand = getBoothStandPoint(booth, wg.x, wg.y);
      if (moveAroundTables(wg, stand.x, stand.y, guestWalkSpeed, dt)) {
        booth.seatedCount = Math.min(booth.partySize, (booth.seatedCount || 0) + 1);
        if (booth.seatedCount >= booth.partySize && booth.status === 'walkingToBooth') {
          booth.status = booth.remainingDrinks.length === 0 ? 'sipping' : 'waitingDrink';
          if (booth.status === 'sipping') booth.timer = 4.4;
        }
        sim.walkingGuests.splice(i, 1);
      }
    }

    // 6. Golden Feather Wisps (more frequent during Sunbeam Bloom)
    sim.wispTimer -= dt;
    if (sim.wispTimer <= 0 && sim.wisps.length < 2) {
      const aisleSpot = AISLE_NODES[Math.floor(Math.random() * Math.min(12, AISLE_NODES.length))];
      sim.wisps.push({
        id: 'w_' + Date.now(),
        x: aisleSpot.x + (Math.random() - 0.5) * 14,
        y: aisleSpot.y + (Math.random() - 0.5) * 10,
        vx: (Math.random() - 0.5) * 24,
        vy: (Math.random() - 0.5) * 16,
        life: 14
      });
      const sunbeamActive = sim.skyEvent && sim.skyEvent.id === 'sunbeam';
      sim.wispTimer = sunbeamActive ? 8 + Math.random() * 4 : 16 + Math.random() * 8;
    }

    for (let i = sim.wisps.length - 1; i >= 0; i--) {
      const w = sim.wisps[i];
      const nextX = Math.min(790, Math.max(150, w.x + w.vx * dt));
      const nextY = Math.min(490, Math.max(232, w.y + w.vy * dt));
      if (isPointInsideAnyObstacle(nextX, nextY)) {
        w.vx = -w.vx;
        w.vy = -w.vy;
      } else {
        w.x = nextX;
        w.y = nextY;
      }
      w.life -= dt;
      if (w.life <= 0) sim.wisps.splice(i, 1);
    }

    for (let i = 0; i < 6; i++) {
      if (getBoothLevel(i) <= 0) continue;
      const b = sim.booths[i];
      if (b.status === 'sipping') {
        b.timer -= dt;
        if (b.timer <= 0) {
          b.status = 'dirty';
          b.claimedBy = null;
        }
      }
    }

    syncStaffActors();
    updateManagerActor(dt);
    updateStaffActors(dt);

    for (let i = sim.popups.length - 1; i >= 0; i--) {
      const p = sim.popups[i];
      p.y -= 26 * dt;
      p.life -= dt;
      if (p.life <= 0) sim.popups.splice(i, 1);
    }
  }

  // ---------------------------------------------------------------------------
  // 7. 2.5D BAKERY, VENUE DÉCOR, SKY EVENTS & TIERED SEATING RENDERER
  // ---------------------------------------------------------------------------
  const canvas = document.getElementById('cafeCanvas');
  const ctx = canvas.getContext('2d');

  function shadeHexColor(hex, percent) {
    if (!hex || hex[0] !== '#' || (hex.length !== 7 && hex.length !== 4)) return '#cbd5e1';
    let full = hex;
    if (hex.length === 4) {
      full = '#' + hex[1] + hex[1] + hex[2] + hex[2] + hex[3] + hex[3];
    }
    const num = parseInt(full.slice(1), 16);
    const amt = Math.round(2.55 * percent);
    const r = Math.min(255, Math.max(0, (num >> 16) + amt));
    const g = Math.min(255, Math.max(0, ((num >> 8) & 0x00ff) + amt));
    const b = Math.min(255, Math.max(0, (num & 0x0000ff) + amt));
    return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
  }

  function drawChibiCharacter(targetCtx, x, y, look, opts) {
    const scale = (opts && opts.scale) || 1;
    const hop = (opts && opts.hop) || 0;
    const spriteKey = opts && opts.spriteKey;

    targetCtx.save();
    targetCtx.translate(x, y - hop);
    targetCtx.scale(scale, scale);

    if (spriteKey && loadedSprites[spriteKey]) {
      const img = loadedSprites[spriteKey];
      targetCtx.drawImage(img, -42, -92, 84, 98);
      targetCtx.restore();
      return;
    }

    const hairStyle = look.hairStyle || 'Fluffy Bob';
    const hairFill = look.hairColor || '#fef08a';
    const hairStroke = shadeHexColor(hairFill, -22);
    const hasBun = hairStyle === 'Cloud Bun';

    // 1. Soft Ground Shadow (Golden aura if VIP Critic)
    if (look.isVip) {
      targetCtx.fillStyle = 'rgba(250, 204, 21, 0.42)';
      targetCtx.beginPath();
      targetCtx.ellipse(0, 4, 24, 9, 0, 0, Math.PI * 2);
      targetCtx.fill();
    } else {
      targetCtx.fillStyle = 'rgba(59, 45, 74, 0.16)';
      targetCtx.beginPath();
      targetCtx.ellipse(0, 4, 20, 7, 0, 0, Math.PI * 2);
      targetCtx.fill();
    }

    // 2. Angel Wings
    const isSilkWings = look.wings === 'Seraphim Silk';
    targetCtx.fillStyle = isSilkWings ? '#fef3c7' : '#ffffff';
    targetCtx.strokeStyle = isSilkWings ? '#f59e0b' : '#ddd6fe';
    targetCtx.lineWidth = 2;
    const wingSpan = look.wings === 'Seraph Tri-Wing' || isSilkWings ? 32 : look.wings === 'Mini Fluff' ? 20 : 26;
    [-1, 1].forEach((dir) => {
      targetCtx.beginPath();
      targetCtx.ellipse(dir * (wingSpan * 0.65), -28, wingSpan * 0.55, 11, dir * -0.35, 0, Math.PI * 2);
      targetCtx.fill();
      targetCtx.stroke();
      if (look.wings === 'Seraph Tri-Wing' || isSilkWings) {
        targetCtx.beginPath();
        targetCtx.ellipse(dir * (wingSpan * 0.52), -20, wingSpan * 0.42, 8, dir * -0.15, 0, Math.PI * 2);
        targetCtx.fill();
        targetCtx.stroke();
      }
    });

    // 3. Back Hair Layer
    targetCtx.fillStyle = hairFill;
    targetCtx.strokeStyle = hairStroke;
    targetCtx.lineWidth = 1.6;

    if (hairStyle === 'Long Waves') {
      targetCtx.beginPath();
      targetCtx.moveTo(-17, -50);
      targetCtx.bezierCurveTo(-24, -36, -25, -20, -20, -11);
      targetCtx.quadraticCurveTo(-10, -8, 0, -11);
      targetCtx.quadraticCurveTo(10, -8, 20, -11);
      targetCtx.bezierCurveTo(25, -20, 24, -36, 17, -50);
      targetCtx.closePath();
      targetCtx.fill();
      targetCtx.stroke();
    } else if (hairStyle === 'Twin Curls') {
      [-1, 1].forEach((dir) => {
        targetCtx.beginPath();
        targetCtx.ellipse(dir * 18.5, -42, 6.5, 9, dir * 0.22, 0, Math.PI * 2);
        targetCtx.fill();
        targetCtx.stroke();

        targetCtx.beginPath();
        targetCtx.ellipse(dir * 20, -31, 6, 8.5, dir * 0.12, 0, Math.PI * 2);
        targetCtx.fill();
        targetCtx.stroke();
      });
    } else if (hairStyle === 'Fluffy Bob') {
      targetCtx.beginPath();
      targetCtx.arc(0, -47, 19.5, Math.PI * 0.12, Math.PI * 0.88);
      targetCtx.quadraticCurveTo(-21, -35, -18, -48);
      targetCtx.arc(0, -49, 18.5, Math.PI, 0);
      targetCtx.quadraticCurveTo(21, -35, 18, -48);
      targetCtx.closePath();
      targetCtx.fill();
      targetCtx.stroke();
    } else if (hairStyle === 'Cloud Bun') {
      targetCtx.beginPath();
      targetCtx.arc(-5.5, -66.5, 5.5, 0, Math.PI * 2);
      targetCtx.arc(5.5, -66.5, 5.5, 0, Math.PI * 2);
      targetCtx.arc(0, -69.5, 6.8, 0, Math.PI * 2);
      targetCtx.fill();
      targetCtx.stroke();
    } else {
      targetCtx.beginPath();
      targetCtx.arc(0, -48, 17.5, Math.PI * 0.85, Math.PI * 2.15);
      targetCtx.fill();
    }

    // 4. Dress / Café Apron Outfit
    targetCtx.fillStyle = look.outfitColor || '#f472b6';
    targetCtx.beginPath();
    targetCtx.moveTo(-15, -10);
    targetCtx.lineTo(-11, -34);
    targetCtx.lineTo(11, -34);
    targetCtx.lineTo(15, -10);
    targetCtx.closePath();
    targetCtx.fill();

    targetCtx.fillStyle = '#ffffff';
    targetCtx.beginPath();
    targetCtx.roundRect(-9, -29, 18, 17, 4);
    targetCtx.fill();

    // 5. Head
    targetCtx.fillStyle = look.skin || '#ffe7d6';
    targetCtx.beginPath();
    targetCtx.arc(0, -47, 16, 0, Math.PI * 2);
    targetCtx.fill();

    // 6. Facial Features
    targetCtx.fillStyle = '#3b2d4a';
    if (look.expression === 'Cozy Calm') {
      targetCtx.strokeStyle = '#3b2d4a';
      targetCtx.lineWidth = 1.8;
      targetCtx.beginPath();
      targetCtx.arc(-5.5, -46, 2.6, 0.1 * Math.PI, 0.9 * Math.PI);
      targetCtx.stroke();
      targetCtx.beginPath();
      targetCtx.arc(5.5, -46, 2.6, 0.1 * Math.PI, 0.9 * Math.PI);
      targetCtx.stroke();
    } else {
      targetCtx.beginPath();
      targetCtx.arc(-5.5, -46, 2.2, 0, Math.PI * 2);
      if (look.expression === 'Wink & Sparkle') {
        targetCtx.fillRect(3.5, -47, 5, 2);
      } else {
        targetCtx.arc(5.5, -46, 2.2, 0, Math.PI * 2);
      }
      targetCtx.fill();
    }

    targetCtx.fillStyle = 'rgba(244, 114, 182, 0.45)';
    targetCtx.beginPath();
    targetCtx.arc(-9, -42, 3, 0, Math.PI * 2);
    targetCtx.arc(9, -42, 3, 0, Math.PI * 2);
    targetCtx.fill();

    targetCtx.strokeStyle = '#3b2d4a';
    targetCtx.lineWidth = 1.6;
    targetCtx.beginPath();
    if (look.expression === 'Determined') {
      targetCtx.moveTo(-3, -41);
      targetCtx.lineTo(3, -41);
    } else {
      targetCtx.arc(0, -42, 3.5, 0.15 * Math.PI, 0.85 * Math.PI);
    }
    targetCtx.stroke();

    // 7. Front Hair Cap, Bangs & Side-Framing Locks
    targetCtx.fillStyle = hairFill;
    targetCtx.strokeStyle = hairStroke;
    targetCtx.lineWidth = 1.4;

    targetCtx.beginPath();
    targetCtx.arc(0, -49, 17, Math.PI * 1.02, Math.PI * 1.98);
    targetCtx.quadraticCurveTo(13, -49.5, 8.5, -52.5);
    targetCtx.quadraticCurveTo(4.5, -49.5, 0, -52.5);
    targetCtx.quadraticCurveTo(-4.5, -49.5, -8.5, -52.5);
    targetCtx.quadraticCurveTo(-13, -49.5, -17, -49);
    targetCtx.closePath();
    targetCtx.fill();
    targetCtx.stroke();

    if (hairStyle === 'Fluffy Bob') {
      [-1, 1].forEach((dir) => {
        targetCtx.beginPath();
        targetCtx.moveTo(dir * 15.5, -51);
        targetCtx.quadraticCurveTo(dir * 20.5, -42, dir * 14, -34);
        targetCtx.quadraticCurveTo(dir * 12.5, -41, dir * 14.5, -49);
        targetCtx.closePath();
        targetCtx.fill();
        targetCtx.stroke();
      });
    } else if (hairStyle === 'Long Waves') {
      [-1, 1].forEach((dir) => {
        targetCtx.beginPath();
        targetCtx.moveTo(dir * 15, -51);
        targetCtx.quadraticCurveTo(dir * 19.5, -36, dir * 15.5, -20);
        targetCtx.quadraticCurveTo(dir * 12.5, -34, dir * 14, -49);
        targetCtx.closePath();
        targetCtx.fill();
        targetCtx.stroke();
      });
    } else if (hairStyle === 'Short Crop') {
      [-1, 1].forEach((dir) => {
        targetCtx.beginPath();
        targetCtx.moveTo(dir * 15.5, -51);
        targetCtx.lineTo(dir * 17.5, -43);
        targetCtx.lineTo(dir * 14.5, -43);
        targetCtx.closePath();
        targetCtx.fill();
      });
    }

    // 8. Headwear (Includes VIP unlocks: Critic Beret & Comet Tiara)
    if (look.headwear === 'Mini Crown' || look.headwear === 'Comet Tiara') {
      const crownY = hasBun ? -59.5 : -63;
      const crownScale = hasBun ? 0.85 : 1;
      targetCtx.save();
      targetCtx.translate(0, crownY);
      targetCtx.scale(crownScale, crownScale);
      targetCtx.fillStyle = look.headwear === 'Comet Tiara' ? '#38bdf8' : '#fbbf24';
      targetCtx.strokeStyle = look.headwear === 'Comet Tiara' ? '#1d4ed8' : '#b45309';
      targetCtx.lineWidth = 1.2;
      targetCtx.beginPath();
      targetCtx.moveTo(-7, 0);
      targetCtx.lineTo(-4.5, -8);
      targetCtx.lineTo(0, -2.5);
      targetCtx.lineTo(4.5, -8);
      targetCtx.lineTo(7, 0);
      targetCtx.closePath();
      targetCtx.fill();
      targetCtx.stroke();
      targetCtx.restore();
    } else if (look.headwear === 'Critic Beret') {
      const beretY = hasBun ? -59 : -62;
      targetCtx.fillStyle = '#8b5cf6';
      targetCtx.strokeStyle = '#4c1d95';
      targetCtx.lineWidth = 1.2;
      targetCtx.beginPath();
      targetCtx.ellipse(2, beretY, 12, 5.5, 0.18, 0, Math.PI * 2);
      targetCtx.fill();
      targetCtx.stroke();
    } else if (look.headwear === 'Ribbon Bow') {
      const bowY = hasBun ? -61 : -63.5;
      targetCtx.fillStyle = '#ec4899';
      targetCtx.strokeStyle = '#9d174d';
      targetCtx.lineWidth = 1.1;
      targetCtx.beginPath();
      targetCtx.ellipse(-5.5, bowY, 5, 3, -0.25, 0, Math.PI * 2);
      targetCtx.ellipse(5.5, bowY, 5, 3, 0.25, 0, Math.PI * 2);
      targetCtx.fill();
      targetCtx.stroke();
      targetCtx.beginPath();
      targetCtx.arc(0, bowY, 2.2, 0, Math.PI * 2);
      targetCtx.fill();
    } else if (look.headwear === 'Café Visor') {
      targetCtx.fillStyle = '#ffffff';
      targetCtx.strokeStyle = '#cbd5e1';
      targetCtx.lineWidth = 1.2;
      targetCtx.beginPath();
      targetCtx.roundRect(-14.5, -58.5, 29, 5, 2.5);
      targetCtx.fill();
      targetCtx.stroke();
    } else if (look.headwear === 'Star Clip') {
      targetCtx.save();
      targetCtx.translate(-11.5, -54.5);
      targetCtx.fillStyle = '#fde047';
      targetCtx.strokeStyle = '#d97706';
      targetCtx.lineWidth = 1;
      targetCtx.beginPath();
      for (let i = 0; i < 5; i++) {
        const outerA = (i * 2 * Math.PI) / 5 - Math.PI / 2;
        const innerA = outerA + Math.PI / 5;
        const ox = Math.cos(outerA) * 4.5;
        const oy = Math.sin(outerA) * 4.5;
        const ix = Math.cos(innerA) * 2;
        const iy = Math.sin(innerA) * 2;
        if (i === 0) targetCtx.moveTo(ox, oy);
        else targetCtx.lineTo(ox, oy);
        targetCtx.lineTo(ix, iy);
      }
      targetCtx.closePath();
      targetCtx.fill();
      targetCtx.stroke();
      targetCtx.restore();
    }

    // 9. Floating Halo (Includes VIP Astral Prism)
    const haloY = hasBun ? -81 : -76;
    targetCtx.strokeStyle =
      look.halo === 'Starry Halo'
        ? '#38bdf8'
        : look.halo === 'Heart Halo'
        ? '#f472b6'
        : look.halo === 'Astral Prism'
        ? '#a855f7'
        : '#fbbf24';
    targetCtx.lineWidth = 2.5;
    targetCtx.beginPath();
    targetCtx.ellipse(0, haloY, 12, 3.8, 0, 0, Math.PI * 2);
    targetCtx.stroke();

    if (look.halo === 'Double Ring' || look.halo === 'Astral Prism') {
      targetCtx.lineWidth = 1.6;
      targetCtx.beginPath();
      targetCtx.ellipse(0, haloY - 4, 9, 2.8, 0, 0, Math.PI * 2);
      targetCtx.stroke();
    }
    if (look.halo === 'Starry Halo' || look.halo === 'Astral Prism') {
      targetCtx.fillStyle = '#fde047';
      targetCtx.beginPath();
      targetCtx.arc(-13, haloY, 2.2, 0, Math.PI * 2);
      targetCtx.arc(13, haloY, 2.2, 0, Math.PI * 2);
      targetCtx.fill();
    } else if (look.halo === 'Heart Halo') {
      targetCtx.fillStyle = '#ec4899';
      targetCtx.beginPath();
      targetCtx.arc(0, haloY - 3, 2.4, 0, Math.PI * 2);
      targetCtx.fill();
    }

    targetCtx.restore();
  }

  function drawMenuBoard() {
    const bx = 18;
    const by = 40;
    const bw = 208;
    const bh = 114;

    if (loadedSprites.menu_board) {
      ctx.drawImage(loadedSprites.menu_board, bx, by, bw, bh);
    } else {
      ctx.fillStyle = '#78350f';
      ctx.beginPath();
      ctx.roundRect(bx, by, bw, bh, 10);
      ctx.fill();
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      ctx.fillStyle = '#2e243b';
      ctx.beginPath();
      ctx.roundRect(bx + 5, by + 5, bw - 10, bh - 10, 7);
      ctx.fill();
    }

    ctx.fillStyle = '#fde68a';
    ctx.font = 'bold 9.5px Trebuchet MS, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('📋 BAKERY & VENUE MENU', bx + bw / 2, by + 16);

    // Show 5 core drinks + 2 venue-exclusive specials for current location
    const visibleDrinks = DATA.drinks.filter((d) => !d.venueId || d.venueId === state.locationId);
    visibleDrinks.forEach((d, idx) => {
      const rowY = by + 29 + idx * 12;
      const lvl = state.drinks[d.id] || 0;
      const unlocked = lvl > 0;
      const isFeatured = state.featuredDrink === d.id;

      ctx.textAlign = 'left';
      if (unlocked) {
        ctx.fillStyle = isFeatured ? '#fde047' : d.venueId ? '#c4b5fd' : '#fdf4ff';
        ctx.font = isFeatured ? 'bold 9.5px Trebuchet MS, sans-serif' : '9.5px Trebuchet MS, sans-serif';
        const label = `${d.icon} ${d.name}${isFeatured ? ' ★' : ''}`;
        ctx.fillText(label, bx + 10, rowY);

        ctx.textAlign = 'right';
        ctx.fillStyle = '#6ee7b7';
        ctx.font = 'bold 9px sans-serif';
        ctx.fillText(`${fmt(d.baseVal * lvl)}✨`, bx + bw - 10, rowY);
      } else {
        ctx.fillStyle = '#7c6f91';
        ctx.font = 'italic 9px Trebuchet MS, sans-serif';
        ctx.fillText(`🔒 ${d.venueId ? d.venueTag + ' Special' : '??? (Locked)'}`, bx + 12, rowY);
      }
    });
  }

  function drawBakeryCounterAndPastryCase() {
    // 1. Half-Height Bakery Order Counter (left side: x=20..118)
    if (loadedSprites.bakery_counter) {
      ctx.drawImage(loadedSprites.bakery_counter, 20, 170, 98, 52);
    } else {
      ctx.fillStyle = '#d97706';
      ctx.strokeStyle = '#92400e';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(20, 182, 98, 36, [4, 0, 0, 10]);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = '#b45309';
      ctx.lineWidth = 1.5;
      [42, 66, 90].forEach((sx) => {
        ctx.beginPath();
        ctx.moveTo(sx, 184);
        ctx.lineTo(sx, 216);
        ctx.stroke();
      });

      ctx.fillStyle = '#fffbeb';
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(18, 174, 100, 11, 5);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#f472b6';
      ctx.beginPath();
      ctx.roundRect(36, 162, 22, 13, 4);
      ctx.fill();
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(82, 171, 5, Math.PI, 0);
      ctx.fill();
    }

    // 2. Glass Baked Goods Display Case + Mini Cloud Oven (x=118..228)
    if (loadedSprites.pastry_case) {
      ctx.drawImage(loadedSprites.pastry_case, 118, 164, 110, 56);
    } else {
      // Base cabinet with mini glowing oven door on the right end
      ctx.fillStyle = '#f59e0b';
      ctx.strokeStyle = '#92400e';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(118, 198, 110, 20, [0, 4, 10, 0]);
      ctx.fill();
      ctx.stroke();

      // Oven window indicator
      ctx.fillStyle = state.ovenBatches > 0 ? '#fef08a' : '#451a03';
      ctx.beginPath();
      ctx.roundRect(194, 201, 28, 14, 3);
      ctx.fill();
      if (state.ovenBatches > 0) {
        const pct = Math.min(1, state.ovenTimer / getOvenBakeDuration());
        ctx.fillStyle = '#f97316';
        ctx.fillRect(195, 212, 26 * pct, 3);
      }

      // Glass display dome / case
      const glassGrad = ctx.createLinearGradient(118, 164, 228, 198);
      glassGrad.addColorStop(0, 'rgba(224, 242, 254, 0.88)');
      glassGrad.addColorStop(1, 'rgba(255, 255, 255, 0.72)');
      ctx.fillStyle = glassGrad;
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(118, 164, 110, 35, [4, 12, 2, 2]);
      ctx.fill();
      ctx.stroke();

      // Middle glass shelf
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(122, 182);
      ctx.lineTo(224, 182);
      ctx.stroke();

      // Render stocked pastries dynamically based on state.pastryStock!
      ctx.font = '13px sans-serif';
      ctx.textAlign = 'center';
      const pastryIcons = ['🥐', '🧁', '🍩', '🍰', '🥧', '🍪'];
      const displayCount = Math.min(6, state.pastryStock);
      for (let i = 0; i < displayCount; i++) {
        const px = 138 + (i % 3) * 34;
        const py = i < 3 ? 179 : 196;
        ctx.fillText(pastryIcons[i], px, py);
      }

      // Stock & Oven badge above case
      ctx.fillStyle = state.pastryStock > 0 ? '#92400e' : '#be123c';
      ctx.font = 'bold 9px sans-serif';
      const ovenTag = state.ovenBatches > 0 ? ` 🔥+${state.ovenBatches}` : '';
      ctx.fillText(`🥐 ${state.pastryStock}/${getPastryCaseCapacity()}${ovenTag}`, 173, 160);
    }
  }

  function drawDeliveredCups(b, cupPositions) {
    if (!b.deliveredDrinks || b.deliveredDrinks.length === 0) return;
    if (b.status !== 'waitingDrink' && b.status !== 'sipping') return;
    ctx.font = '12px sans-serif';
    ctx.textAlign = 'center';
    b.deliveredDrinks.forEach((dId, cIdx) => {
      const dObj = DATA.drinks.find((x) => x.id === dId) || DATA.drinks[0];
      const cp = cupPositions[cIdx] || { x: 0, y: 2 };
      ctx.fillText(dObj.icon, cp.x, cp.y);
    });
    // Show paired pastry on the table if stocked!
    if (b.pairedPastries > 0) {
      ctx.font = '11px sans-serif';
      ctx.fillText('🥐', 0, -5);
    }
  }

  function drawSingleBooth(b, idx) {
    const level = getBoothLevel(idx);
    ctx.save();
    ctx.translate(b.x, b.y);

    if (level <= 0) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.52)';
      ctx.strokeStyle = '#cbd5e1';
      ctx.setLineDash([5, 5]);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-54, -36, 108, 72, 14);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#64748b';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`Spot #${b.num} (Locked)`, 0, 4);
      ctx.restore();
      return;
    }

    const seatedTotal = b.status === 'walkingToBooth' ? (b.seatedCount || 0) : (b.partySize || 0);
    const hasGuests = b.status === 'walkingToBooth' || b.status === 'waitingDrink' || b.status === 'sipping';

    if (level === 1) {
      ctx.fillStyle = 'rgba(244, 114, 182, 0.14)';
      ctx.beginPath();
      ctx.ellipse(0, 6, 52, 26, 0, 0, Math.PI * 2);
      ctx.fill();

      [-31, 31].forEach((sx) => {
        ctx.fillStyle = '#f9a8d4';
        ctx.strokeStyle = '#db2777';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.ellipse(sx, 8, 12, 8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      });

      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(0, 2, 24, 17, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#92400e';
      ctx.font = 'bold 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`#${b.num}`, 0, 6);

      drawDeliveredCups(b, TIER1_CUPS);

      if (hasGuests) {
        for (let sIdx = 0; sIdx < Math.min(2, seatedTotal); sIdx++) {
          const member = b.members[sIdx];
          const seat = TIER1_SEATS[sIdx];
          if (member && seat) {
            drawChibiCharacter(ctx, seat.x, seat.y, member, { scale: 0.68, spriteKey: member.spriteKey });
          }
        }
      }
    } else if (level === 2) {
      ctx.fillStyle = 'rgba(139, 92, 246, 0.14)';
      ctx.beginPath();
      ctx.ellipse(0, 4, 55, 32, 0, 0, Math.PI * 2);
      ctx.fill();

      [-26, 26].forEach((cx, cIdx) => {
        ctx.fillStyle = '#c4b5fd';
        ctx.strokeStyle = '#7c3aed';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.ellipse(cx, -14, 13, 9, cIdx === 0 ? -0.35 : 0.35, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      });

      if (hasGuests) {
        for (let sIdx = 0; sIdx < Math.min(2, seatedTotal); sIdx++) {
          const member = b.members[sIdx];
          const seat = TIER2_SEATS[sIdx];
          if (member && seat) {
            drawChibiCharacter(ctx, seat.x, seat.y, member, { scale: 0.68, spriteKey: member.spriteKey });
          }
        }
      }

      ctx.fillStyle = '#fffbeb';
      ctx.strokeStyle = '#8b5cf6';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(-13, -4, 18, 0, Math.PI * 2);
      ctx.arc(13, -4, 18, 0, Math.PI * 2);
      ctx.arc(0, 10, 18, 0, Math.PI * 2);
      ctx.fill();

      ctx.beginPath();
      ctx.arc(-13, -4, 18, Math.PI * 0.62, Math.PI * 1.92);
      ctx.arc(13, -4, 18, Math.PI * 1.08, Math.PI * 0.38);
      ctx.arc(0, 10, 18, Math.PI * 0.08, Math.PI * 0.92);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#6d28d9';
      ctx.font = 'bold 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`#${b.num}`, 0, 5);

      drawDeliveredCups(b, TIER2_CUPS);

      ctx.fillStyle = '#c4b5fd';
      ctx.strokeStyle = '#7c3aed';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(0, 29, 14, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      if (hasGuests && seatedTotal >= 3 && b.members[2]) {
        const seat = TIER2_SEATS[2];
        drawChibiCharacter(ctx, seat.x, seat.y, b.members[2], { scale: 0.68, spriteKey: b.members[2].spriteKey });
      }
    } else {
      const isTier4Plus = level >= 4;
      const sofaFill = isTier4Plus ? '#ec4899' : '#f472b6';
      const tableBorder = isTier4Plus ? '#f59e0b' : '#e9d5ff';

      ctx.fillStyle = sofaFill;
      ctx.beginPath();
      ctx.roundRect(-52, -32, 104, 22, 8);
      ctx.fill();
      if (isTier4Plus) {
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 1.8;
        ctx.stroke();
      }

      if (hasGuests) {
        for (let sIdx = 0; sIdx < Math.min(2, seatedTotal); sIdx++) {
          const member = b.members[sIdx];
          const seat = TIER3_SEATS[sIdx];
          if (member && seat) {
            drawChibiCharacter(ctx, seat.x, seat.y, member, { scale: 0.68, spriteKey: member.spriteKey });
          }
        }
      }

      ctx.fillStyle = isTier4Plus ? '#fffbeb' : '#ffffff';
      ctx.strokeStyle = tableBorder;
      ctx.lineWidth = isTier4Plus ? 3 : 2.5;
      ctx.beginPath();
      ctx.roundRect(-48, -14, 96, 30, 8);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = isTier4Plus ? '#b45309' : '#6d28d9';
      ctx.font = 'bold 10px sans-serif';
      ctx.textAlign = 'center';
      if (isTier4Plus) {
        ctx.fillText(`#${b.num} ★+${getBoothBonusPct(level)}%`, 0, 4);
      } else {
        ctx.fillText(`#${b.num}`, 0, 4);
      }

      drawDeliveredCups(b, TIER3_CUPS);

      ctx.fillStyle = sofaFill;
      ctx.beginPath();
      ctx.roundRect(-52, 12, 104, 22, 8);
      ctx.fill();
      if (isTier4Plus) {
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 1.8;
        ctx.stroke();
      }

      if (hasGuests) {
        for (let sIdx = 2; sIdx < Math.min(4, seatedTotal); sIdx++) {
          const member = b.members[sIdx];
          const seat = TIER3_SEATS[sIdx];
          if (member && seat) {
            drawChibiCharacter(ctx, seat.x, seat.y, member, { scale: 0.68, spriteKey: member.spriteKey });
          }
        }
      }
    }

    // Status Comic Speech Bubble Above Table / Booth
    if (b.status === 'walkingToBooth') {
      const label = b.hasVip ? '⭐ VIP Seating' : b.partySize > 1 ? `👥${b.partySize} Seating` : 'Seating';
      const bw = b.hasVip || b.partySize > 1 ? 74 : 54;
      ctx.fillStyle = b.hasVip ? '#fef3c7' : '#f3e8ff';
      ctx.beginPath();
      ctx.roundRect(-bw / 2, -58, bw, 20, 9);
      ctx.fill();
      ctx.fillStyle = b.hasVip ? '#92400e' : '#6d28d9';
      ctx.font = 'bold 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(label, 0, -44);
    } else if (b.status === 'waitingDrink') {
      const icons = b.remainingDrinks
        .map((id) => (DATA.drinks.find((x) => x.id === id) || DATA.drinks[0]).icon)
        .join('');
      const prefix = b.hasVip ? '⭐' : '';
      const bw = Math.max(48, 24 + (b.remainingDrinks.length + (b.hasVip ? 1 : 0)) * 14);
      ctx.fillStyle = b.hasVip ? '#fffbeb' : '#ffffff';
      ctx.strokeStyle = b.hasVip ? '#f59e0b' : '#8b5cf6';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-bw / 2, -62, bw, 24, 10);
      ctx.fill();
      ctx.stroke();
      ctx.font = '13px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(prefix + icons, 0, -45);
    } else if (b.status === 'sipping') {
      const label = b.hasVip ? '⭐ VIP Yum!' : b.partySize > 1 ? `☕ Yum! ×${b.partySize}` : '☕ Yum!';
      const bw = b.hasVip || b.partySize > 1 ? 70 : 50;
      ctx.fillStyle = '#ecfdf5';
      ctx.beginPath();
      ctx.roundRect(-bw / 2, -58, bw, 20, 9);
      ctx.fill();
      ctx.fillStyle = '#059669';
      ctx.font = 'bold 10.5px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(label, 0, -44);
    } else if (b.status === 'dirty') {
      ctx.fillStyle = '#ffe4e6';
      ctx.strokeStyle = '#f43f5e';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-31, -60, 62, 24, 10);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#be123c';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('🍽️✨ Bus', 0, -44);
    }

    ctx.restore();
  }

  function renderVenueAndSkyDetails(loc, W, H, skyGrad) {
    // 1. Sky & Back Wall
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, W, 165);

    ctx.fillStyle = loc.wallColor;
    ctx.fillRect(0, 0, W, 165);

    // 2. Arched Sky Windows + Active Sky Event Visuals
    [330, 505, 680].forEach((wx, wIdx) => {
      ctx.save();
      ctx.beginPath();
      ctx.arc(wx, 68, 40, Math.PI, 0);
      ctx.lineTo(wx + 40, 120);
      ctx.lineTo(wx - 40, 120);
      ctx.closePath();
      ctx.fillStyle = skyGrad;
      ctx.fill();
      ctx.clip();

      // Sky Event effects inside the windows
      if (sim.skyEvent && sim.skyEvent.id === 'shooting_stars') {
        const t = (Date.now() * 0.0015 + wIdx * 0.35) % 1;
        const sx = wx + 35 - t * 75;
        const sy = 34 + t * 65;
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + 16, sy - 12);
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(sx, sy, 2.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (sim.skyEvent && sim.skyEvent.id === 'rainbow_mist') {
        ['rgba(244,114,182,0.55)', 'rgba(250,204,21,0.55)', 'rgba(56,189,248,0.55)'].forEach((col, rIdx) => {
          ctx.strokeStyle = col;
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(wx, 118, 34 - rIdx * 5, Math.PI, 0);
          ctx.stroke();
        });
      } else if (sim.skyEvent && sim.skyEvent.id === 'sunbeam') {
        ctx.fillStyle = 'rgba(254, 240, 138, 0.36)';
        ctx.beginPath();
        ctx.moveTo(wx - 15, 28);
        ctx.lineTo(wx + 25, 28);
        ctx.lineTo(wx + 42, 120);
        ctx.lineTo(wx - 35, 120);
        ctx.closePath();
        ctx.fill();
      }

      // Location-specific window accents
      if (loc.id === 'conservatory') {
        // Botanical vines & glowing star lantern
        ctx.strokeStyle = '#10b981';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(wx - 36, 40);
        ctx.quadraticCurveTo(wx, 58, wx + 36, 42);
        ctx.stroke();
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.arc(wx, 62, 4, 0, Math.PI * 2);
        ctx.fill();
      } else if (loc.id === 'palace') {
        // Crystal chandelier prism
        ctx.fillStyle = '#e0f2fe';
        ctx.beginPath();
        ctx.moveTo(wx, 34);
        ctx.lineTo(wx - 10, 52);
        ctx.lineTo(wx + 10, 52);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      ctx.strokeStyle = loc.id === 'sanctuary' || loc.id === 'palace' ? '#fbbf24' : '#ffffff';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(wx, 68, 40, Math.PI, 0);
      ctx.lineTo(wx + 40, 120);
      ctx.lineTo(wx - 40, 120);
      ctx.closePath();
      ctx.stroke();
    });

    // Marble pillars for Sunbeam Sanctuary
    if (loc.id === 'sanctuary') {
      [252, 418, 592, 748].forEach((px) => {
        ctx.fillStyle = '#fffbeb';
        ctx.fillRect(px - 6, 12, 12, 110);
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(px - 6, 12, 12, 110);
      });
    }

    // 3. Checkered 2.5D Floor
    const tileW = 60;
    const tileH = 44;
    for (let row = 0; row < 9; row++) {
      for (let col = 0; col < 15; col++) {
        ctx.fillStyle = (row + col) % 2 === 0 ? loc.floorA : loc.floorB;
        ctx.fillRect(col * tileW, 165 + row * tileH, tileW, tileH);
      }
    }
  }

  function renderCafe() {
    const loc = getLocation();
    const W = canvas.width;
    const H = canvas.height;

    if (loadedSprites[loc.spriteKey]) {
      ctx.drawImage(loadedSprites[loc.spriteKey], 0, 0, W, H);
    } else {
      const skyGrad = ctx.createLinearGradient(0, 0, 0, 165);
      skyGrad.addColorStop(0, loc.skyTop);
      skyGrad.addColorStop(1, loc.skyBot);
      renderVenueAndSkyDetails(loc, W, H, skyGrad);
    }

    // Wooden Café Signboard
    ctx.fillStyle = '#78350f';
    ctx.beginPath();
    ctx.roundRect(355, 8, 290, 32, 10);
    ctx.fill();
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = '#fef3c7';
    ctx.font = 'bold 14px Trebuchet MS, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`☕ ${state.managerLook.cafeName || 'Cloud Nine Café'} ☕`, 500, 29);

    // Wall Menu Board Behind Bakery Counter
    drawMenuBoard();

    // Backwall Counter & Coffee Machines
    ctx.fillStyle = '#fffbeb';
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(246, 112, 474, 56, 12);
    ctx.fill();
    ctx.stroke();

    DATA.machines.forEach((m, idx) => {
      const mx = 285 + idx * 78;
      const my = 98;
      const lvl = state.machines[m.id] || 0;
      ctx.globalAlpha = lvl > 0 ? 1.0 : 0.35;
      if (loadedSprites[m.spriteKey]) {
        ctx.drawImage(loadedSprites[m.spriteKey], mx - 24, my - 24, 48, 48);
      } else {
        ctx.fillStyle = '#fde68a';
        ctx.beginPath();
        ctx.roundRect(mx - 20, my - 18, 40, 35, 8);
        ctx.fill();
        ctx.strokeStyle = '#b45309';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.font = '19px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(m.icon, mx, my + 5);
      }
      if (lvl > 0) {
        ctx.fillStyle = '#6d28d9';
        ctx.font = 'bold 10px sans-serif';
        ctx.fillText(`Lv.${lvl}`, mx, my + 26);
      }
      ctx.globalAlpha = 1.0;
    });

    if (sim.brewSurgeTimer > 0) {
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 3;
      ctx.strokeRect(248, 76, 470, 46);
    }

    COUNTER_SLOTS.forEach((slot) => {
      ctx.fillStyle = '#fde68a';
      ctx.beginPath();
      ctx.ellipse(slot.x, slot.y, 13, 5.5, 0, 0, Math.PI * 2);
      ctx.fill();
    });

    sim.counterDrinks.forEach((cd) => {
      const d = DATA.drinks.find((x) => x.id === cd.drinkId) || DATA.drinks[0];
      ctx.font = '19px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(d.icon, cd.x, cd.y + 4);
      ctx.fillStyle = '#4c1d95';
      ctx.font = 'bold 9.5px sans-serif';
      ctx.fillText(`#${cd.boothId + 1}`, cd.x, cd.y - 12);
    });

    // Crystal Bussing Station
    ctx.fillStyle = '#cffafe';
    ctx.strokeStyle = '#06b6d4';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(DISHTUB_POS.x - 30, DISHTUB_POS.y - 22, 60, 44, 12);
    ctx.fill();
    ctx.stroke();
    ctx.font = '21px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('🫧', DISHTUB_POS.x, DISHTUB_POS.y + 6);
    ctx.fillStyle = '#0e7490';
    ctx.font = 'bold 10px sans-serif';
    ctx.fillText('Dish Tub', DISHTUB_POS.x, DISHTUB_POS.y + 32);

    // Left-Side Queue Line Leading Up to the Half-Height Bakery Counter
    ctx.fillStyle = '#fbcfe8';
    ctx.fillRect(34, 224, 68, 286);
    ctx.strokeStyle = '#f472b6';
    ctx.lineWidth = 2;
    ctx.strokeRect(34, 224, 68, 286);

    ctx.fillStyle = '#f43f5e';
    ctx.beginPath();
    ctx.roundRect(42, 494, 52, 14, 5);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 9px sans-serif';
    ctx.fillText('ENTER ▲', 68, 504);

    // Manager Aisle-Routed Queue Path & Numbered Golden Target Rings
    const mgr = sim.managerActor;
    if (mgr.queue.length > 0) {
      ctx.save();
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.moveTo(mgr.x, mgr.y);
      let legStartX = mgr.x;
      let legStartY = mgr.y;
      mgr.queue.forEach((q) => {
        const legPts = computePathPoints(legStartX, legStartY, q.x, q.y);
        legPts.forEach((pt) => ctx.lineTo(pt.x, pt.y));
        legStartX = q.x;
        legStartY = q.y;
      });
      ctx.stroke();
      ctx.setLineDash([]);

      mgr.queue.forEach((q, idx) => {
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.arc(q.x, q.y, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#78350f';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = '#451a03';
        ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(String(idx + 1), q.x, q.y + 4);
      });
      ctx.restore();
    }

    // 2.5D Y-Depth-Sorted Renderables
    const drawList = [];

    drawList.push({
      sortY: 196,
      draw: () => drawBakeryCounterAndPastryCase()
    });

    sim.booths.forEach((b, idx) => {
      drawList.push({
        sortY: b.y + 8,
        draw: () => drawSingleBooth(b, idx)
      });
    });

    sim.queueParties.forEach((p, idx) => {
      p.members.forEach((member, mIdx) => {
        const off = QUEUE_PARTY_OFFSETS[mIdx] || { dx: 0, dy: 0 };
        const mx = p.x + off.dx;
        const my = p.y + off.dy;
        drawList.push({
          sortY: my,
          draw: () => {
            drawChibiCharacter(ctx, mx, my, member, {
              scale: p.size > 1 ? 0.7 : 0.78,
              spriteKey: member.spriteKey
            });
          }
        });
      });

      drawList.push({
        sortY: p.y + 26,
        draw: () => {
          if (idx === 0 && Math.abs(p.y - QUEUE_FRONT_Y) < 16) {
            const icons = p.members
              .map((m) => (DATA.drinks.find((x) => x.id === m.drinkId) || DATA.drinks[0]).icon)
              .join('');
            const label = p.isVip
              ? `⭐VIP ${icons}`
              : p.size > 1
              ? `❗👥${p.size} ${icons}`
              : `❗${icons}`;
            const bw = Math.max(54, 30 + p.size * 16);
            ctx.fillStyle = p.isVip ? '#fde68a' : '#fef08a';
            ctx.strokeStyle = p.isVip ? '#b45309' : '#d97706';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.roundRect(p.x - bw / 2, p.y - 72, bw, 22, 9);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#92400e';
            ctx.font = 'bold 10.5px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(label, p.x, p.y - 57);
          } else if (p.isVip || p.size > 1) {
            ctx.fillStyle = p.isVip ? '#fef3c7' : 'rgba(255, 255, 255, 0.92)';
            ctx.strokeStyle = p.isVip ? '#f59e0b' : '#c4b5fd';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.roundRect(p.x - 24, p.y - 64, 48, 16, 8);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = p.isVip ? '#b45309' : '#6d28d9';
            ctx.font = 'bold 9.5px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(p.isVip ? '⭐ VIP' : `👥 ×${p.size}`, p.x, p.y - 52);
          }
        }
      });
    });

    sim.walkingGuests.forEach((wg) => {
      if (wg.delay > 0) return;
      drawList.push({
        sortY: wg.y,
        draw: () => {
          drawChibiCharacter(ctx, wg.x, wg.y, wg.member, {
            scale: 0.74,
            spriteKey: wg.member.spriteKey
          });
        }
      });
    });

    DATA.staff.forEach((s) => {
      const actor = sim.staffActors[s.id];
      if (!actor) return;
      const look = state.staffLook[s.id] || {};
      drawList.push({
        sortY: actor.y,
        draw: () => {
          drawChibiCharacter(ctx, actor.x, actor.y, look, { scale: 0.85, spriteKey: s.spriteKey });
          ctx.fillStyle = 'rgba(255,255,255,0.88)';
          ctx.beginPath();
          ctx.roundRect(actor.x - 24, actor.y + 6, 48, 14, 6);
          ctx.fill();
          ctx.fillStyle = '#5b21b6';
          ctx.font = 'bold 9px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(look.name || s.defaultName, actor.x, actor.y + 16);

          actor.hands.forEach((h, hIdx) => {
            const hx = actor.x + (hIdx === 0 ? -18 : 18);
            ctx.font = '15px sans-serif';
            ctx.fillText(h.kind === 'dishes' ? '🍽️' : '☕', hx, actor.y - 24);
          });
        }
      });
    });

    const hopOffset = mgr.hopTimer > 0 ? Math.sin((mgr.hopTimer / 0.45) * Math.PI) * 14 : 0;
    drawList.push({
      sortY: mgr.y,
      draw: () => {
        drawChibiCharacter(ctx, mgr.x, mgr.y, state.managerLook, {
          scale: 0.96,
          hop: hopOffset,
          spriteKey: 'manager'
        });
        ctx.fillStyle = '#fef08a';
        ctx.strokeStyle = '#d97706';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(mgr.x - 32, mgr.y + 7, 64, 15, 7);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#78350f';
        ctx.font = 'bold 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`👑 ${state.managerLook.name || 'Celeste'}`, mgr.x, mgr.y + 18);

        mgr.hands.forEach((h, hIdx) => {
          const hx = mgr.x + (hIdx === 0 ? -22 : 22);
          ctx.font = '16px sans-serif';
          ctx.fillText(h.kind === 'dishes' ? '🍽️' : '☕', hx, mgr.y - 28 - hopOffset);
        });
      }
    });

    drawList.sort((a, b) => a.sortY - b.sortY);
    drawList.forEach((item) => item.draw());

    // Drifting Golden Feather Wisps
    sim.wisps.forEach((w) => {
      ctx.save();
      ctx.translate(w.x, w.y + Math.sin(Date.now() * 0.006) * 5);
      ctx.fillStyle = 'rgba(254, 240, 138, 0.65)';
      ctx.beginPath();
      ctx.arc(0, 0, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = '20px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('🪶', 0, 7);
      ctx.restore();
    });

    // Floating Feedback Popups
    sim.popups.forEach((p) => {
      ctx.save();
      ctx.globalAlpha = Math.min(1, p.life);
      ctx.font = 'bold 13px Trebuchet MS, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(p.text, p.x + 1, p.y + 1);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, p.x, p.y);
      ctx.restore();
    });
  }

  // ---------------------------------------------------------------------------
  // 8. COMPACT SHIFT QUEST STRIP, UPGRADE MULTIPLIER & 5-TAB MANAGEMENT UI
  // ---------------------------------------------------------------------------
  let activeTab = 'machines';
  let furnitureFilter = 'all';
  let questsExpanded = false;
  let buyMultiplier = 1; // 1 | 2 | 5 | 10 | 25 | 'max'
  const MULT_OPTIONS = [1, 2, 5, 10, 25, 'max'];

  function getBulkUpgradePlan(baseCost, costScale, currentLvl, multMode, currency, maxLevel) {
    const maxRem = typeof maxLevel === 'number' ? Math.max(0, maxLevel - currentLvl) : Infinity;
    if (maxRem === 0) {
      return { count: 0, cost: 0, maxed: true, canBuy: false };
    }

    if (multMode === 'max') {
      let total = 0;
      let count = 0;
      const cap = Math.min(maxRem, 250);
      while (count < cap) {
        const stepCost = Math.floor(baseCost * Math.pow(costScale, currentLvl + count));
        if (total + stepCost <= currency) {
          total += stepCost;
          count++;
        } else {
          if (count === 0) total = stepCost;
          break;
        }
      }
      return {
        count: count > 0 ? count : 1,
        cost: total,
        maxed: false,
        canBuy: count >= 1
      };
    }

    const targetCount = Math.min(multMode, maxRem);
    let total = 0;
    for (let i = 0; i < targetCount; i++) {
      total += Math.floor(baseCost * Math.pow(costScale, currentLvl + i));
    }
    return {
      count: targetCount,
      cost: total,
      maxed: false,
      canBuy: targetCount > 0 && currency >= total
    };
  }

  function getTabMinNextCost() {
    if (activeTab === 'machines') {
      let minC = Infinity;
      DATA.machines.forEach((m, idx) => {
        const prevOk = idx === 0 || (state.machines[DATA.machines[idx - 1].id] || 0) > 0;
        if (prevOk) minC = Math.min(minC, getMachineCost(m));
      });
      return { currency: state.starlight, minCost: isFinite(minC) ? minC : 15 };
    }
    if (activeTab === 'furniture') {
      let minC = Infinity;
      DATA.boothUpgrades.forEach((b) => {
        if (isBoothSpotAvailable(b.boothIdx)) minC = Math.min(minC, getBoothUpgradeCost(b));
      });
      DATA.furniture.forEach((f) => {
        if ((state.furniture[f.id] || 0) < f.maxLevel) minC = Math.min(minC, getFurnitureCost(f));
      });
      return { currency: state.serenity, minCost: isFinite(minC) ? minC : 45 };
    }
    if (activeTab === 'staff') {
      let minC = Infinity;
      DATA.staff.forEach((s) => (minC = Math.min(minC, getStaffCost(s))));
      return { currency: state.starlight, minCost: isFinite(minC) ? minC : 50 };
    }
    if (activeTab === 'locations') {
      let minC = Infinity;
      DATA.shardBlessings.forEach((bl) => {
        if ((state.blessings[bl.id] || 0) < bl.maxLevel) minC = Math.min(minC, getBlessingCost(bl));
      });
      return { currency: state.shards || 0, minCost: isFinite(minC) ? minC : 2 };
    }
    // Menu tab
    let minC = Infinity;
    DATA.drinks.forEach((d, idx) => {
      const prevOk = idx === 0 || (state.drinks[DATA.drinks[idx - 1].id] || 0) > 0;
      if (isDrinkAvailableInMenu(d) && prevOk) minC = Math.min(minC, getDrinkUpgradeCost(d));
    });
    return { currency: state.starlight, minCost: isFinite(minC) ? minC : 45 };
  }

  function renderBuyMultBar() {
    const bar = document.getElementById('buyMultBar');
    if (!bar) return;

    const { currency, minCost } = getTabMinNextCost();
    const curLabel = buyMultiplier === 'max' ? 'Max' : `${buyMultiplier}x`;

    const pillsHtml = MULT_OPTIONS.map((opt) => {
      const label = opt === 'max' ? 'Max' : `${opt}x`;
      const isActive = buyMultiplier === opt;
      const numericReq = opt === 'max' ? 1 : opt;
      const likelyAffordable = currency >= minCost * numericReq;
      return `<button class="mult-pill ${isActive ? 'active' : ''} ${!likelyAffordable ? 'unaffordable' : ''}" data-mult="${opt}">${label}</button>`;
    }).join('');

    bar.innerHTML = `
      <button class="btn-mult-cycle" id="btnCycleMult" title="Click to cycle upgrade multiplier (1x, 2x, 5x, 10x, 25x, Max)">
        ⚡ Upgrade: <strong>${curLabel}</strong>
      </button>
      <div class="mult-pills">${pillsHtml}</div>
    `;
  }

  document.getElementById('buyMultBar').addEventListener('click', (evt) => {
    const pill = evt.target.closest('[data-mult]');
    if (pill) {
      const raw = pill.dataset.mult;
      buyMultiplier = raw === 'max' ? 'max' : parseInt(raw, 10);
      renderBuyMultBar();
      renderActiveTab();
      return;
    }
    if (evt.target.closest('#btnCycleMult')) {
      const idx = MULT_OPTIONS.indexOf(buyMultiplier);
      buyMultiplier = MULT_OPTIONS[(idx + 1) % MULT_OPTIONS.length];
      renderBuyMultBar();
      renderActiveTab();
    }
  });

  function renderQuestStrip() {
    const strip = document.getElementById('questStrip');
    if (!strip || !state.quests) return;

    const claimableIdx = state.quests.findIndex((q) => q.progress >= q.target);
    const featuredIdx = claimableIdx !== -1 ? claimableIdx : 0;
    const fq = state.quests[featuredIdx];
    const ready = fq.progress >= fq.target;
    const rewardLabel =
      fq.rewardType === 'shard'
        ? '+1 💎'
        : fq.rewardType === 'serenity'
        ? `+${fmt(fq.reward)} 💖`
        : `+${fmt(fq.reward)} ✨`;

    let html = `
      <div class="quest-row-main">
        <span class="quest-text">📋 ${fq.label} (${fq.progress}/${fq.target}) • <strong>${rewardLabel}</strong></span>
        <div class="quest-actions">
          ${
            ready
              ? `<button class="btn-quest-claim" data-qaction="claim" data-qidx="${featuredIdx}">Claim ${rewardLabel}!</button>`
              : ''
          }
          <button class="btn-quest-toggle" data-qaction="toggle">${questsExpanded ? 'Hide ▲' : 'All (3) ▾'}</button>
        </div>
      </div>`;

    if (questsExpanded) {
      html +=
        `<div class="quest-drawer">` +
        state.quests
          .map((q, idx) => {
            const qReady = q.progress >= q.target;
            const rLab =
              q.rewardType === 'shard'
                ? '+1 💎'
                : q.rewardType === 'serenity'
                ? `+${fmt(q.reward)} 💖`
                : `+${fmt(q.reward)} ✨`;
            return `
              <div class="quest-sub-item">
                <span>${qReady ? '✅' : '▫️'} ${q.label} <strong>(${q.progress}/${q.target})</strong></span>
                ${
                  qReady
                    ? `<button class="btn-quest-claim" data-qaction="claim" data-qidx="${idx}">Claim ${rLab}</button>`
                    : `<span>${rLab}</span>`
                }
              </div>`;
          })
          .join('') +
        `</div>`;
    }

    strip.innerHTML = html;
  }

  document.getElementById('questStrip').addEventListener('click', (evt) => {
    const btn = evt.target.closest('[data-qaction]');
    if (!btn) return;
    const act = btn.dataset.qaction;
    if (act === 'toggle') {
      questsExpanded = !questsExpanded;
      renderQuestStrip();
      return;
    }
    if (act === 'claim') {
      const idx = parseInt(btn.dataset.qidx, 10);
      const q = state.quests[idx];
      if (q && q.progress >= q.target) {
        if (q.rewardType === 'shard') {
          state.shards = (state.shards || 0) + q.reward;
          state.totalShardsEarned = (state.totalShardsEarned || 0) + q.reward;
        } else if (q.rewardType === 'serenity') {
          state.serenity += q.reward;
        } else {
          state.starlight += q.reward;
        }
        const prevStar = getCafeStarRating();
        state.questsCompleted = (state.questsCompleted || 0) + 1;
        state.questSeed = (state.questSeed || 3) + 1;
        state.quests[idx] = generateQuest(state.questSeed, state.questsCompleted);
        const newStar = getCafeStarRating();
        if (newStar > prevStar) {
          addPopup(420, 210, `⭐⭐ CAFÉ REACHED ${newStar}★ RATING! ⭐⭐`, '#f59e0b');
        }
        saveGame('⭐ Quest Claimed!');
        updateHud();
        renderQuestStrip();
      }
    }
  });

  function isBoothSpotAvailable(boothIdx) {
    if (boothIdx <= 1) return true;
    return getBoothLevel(boothIdx - 1) > 0;
  }

  function renderActiveTab() {
    renderBuyMultBar();
    const container = document.getElementById('tabContent');
    if (!container) return;
    const prevScroll = container.scrollTop;

    if (activeTab === 'machines') {
      container.innerHTML =
        `<div class="section-intro"><span>⚙️ Upgrade backwall coffee machines to boost <strong>✨ Starlight/s</strong>.</span></div>` +
        DATA.machines
          .map((m, mIdx) => {
            const lvl = state.machines[m.id] || 0;
            const prevUnlocked = mIdx === 0 || (state.machines[DATA.machines[mIdx - 1].id] || 0) > 0;
            const plan = getBulkUpgradePlan(m.baseCost, m.costScale, lvl, buyMultiplier, state.starlight, null);
            const canBuy = prevUnlocked && plan.canBuy;
            const stateClass = !prevUnlocked
              ? 'unavailable locked'
              : !canBuy
              ? 'unavailable'
              : 'available';
            const multTag = plan.count > 1 ? ` ${plan.count}x` : '';
            const btnLabel = !prevUnlocked
              ? `🔒 Req. ${DATA.machines[mIdx - 1].name.split(' ')[0]}`
              : lvl === 0
              ? `Unlock${multTag} • ${fmt(plan.cost)} ✨`
              : `Upgrade${multTag} • ${fmt(plan.cost)} ✨`;
            return `
              <div class="item-card ${stateClass}">
                <div class="item-info">
                  <div class="item-icon">${m.icon}</div>
                  <div>
                    <div class="item-title">${m.name} <span class="lvl-tag">${lvl > 0 ? 'Lv.' + lvl : 'Locked'}</span></div>
                    <div class="item-desc">${m.desc}</div>
                    <div class="item-stat">+${fmt(
                      m.baseStarlight * (lvl + plan.count) * Math.pow(1.12, lvl + plan.count - 1) -
                      (lvl > 0 ? m.baseStarlight * lvl * Math.pow(1.12, lvl - 1) : 0)
                    )} base ✨/s (${plan.count}x)</div>
                  </div>
                </div>
                <div class="item-actions">
                  <button class="btn-buy" data-action="buy-machine" data-id="${m.id}" ${canBuy ? '' : 'disabled'}>
                    ${btnLabel}
                  </button>
                </div>
              </div>`;
          })
          .join('');
      container.scrollTop = prevScroll;
      return;
    }

    if (activeTab === 'furniture') {
      let totalSeats = 0;
      let activeSpots = 0;
      DATA.boothUpgrades.forEach((_, idx) => {
        const lvl = getBoothLevel(idx);
        if (lvl > 0) {
          activeSpots++;
          totalSeats += getBoothCapacity(lvl);
        }
      });

      const filterBar = `
        <div class="subfilter-bar">
          <span class="subfilter-stats">🪑 ${totalSeats}/24 Seats • ${activeSpots}/6 Spots</span>
          <div class="subfilter-pills">
            <button class="filter-pill ${furnitureFilter === 'all' ? 'active' : ''}" data-action="set-furn-filter" data-id="all">All</button>
            <button class="filter-pill ${furnitureFilter === 'seating' ? 'active' : ''}" data-action="set-furn-filter" data-id="seating">Seating (6)</button>
            <button class="filter-pill ${furnitureFilter === 'decor' ? 'active' : ''}" data-action="set-furn-filter" data-id="decor">Décor (${DATA.furniture.length})</button>
          </div>
        </div>`;

      const boothTiles = DATA.boothUpgrades
        .map((b) => {
          const lvl = state.boothLevels[b.id] || 0;
          const spotAvailable = isBoothSpotAvailable(b.boothIdx);
          const plan = getBulkUpgradePlan(b.baseCost, b.costScale, lvl, buyMultiplier, state.serenity, null);
          const canBuy = spotAvailable && plan.canBuy;
          const icon = lvl <= 0 ? '⬜' : lvl === 1 ? '🪑' : lvl === 2 ? '🍀' : lvl === 3 ? '🛋️' : '👑';
          const serYield = lvl > 0 ? b.baseSerenity * lvl * getBoothOutputMultiplier(lvl) : b.baseSerenity;
          const targetLvl = lvl + plan.count;

          let tierBadge = 'Locked';
          let shortDesc = 'Empty Floor Spot';
          let btnText = `Unlock • ${fmt(plan.cost)} 💖`;

          if (!spotAvailable) {
            tierBadge = 'Locked';
            shortDesc = `Requires Spot #${b.num - 1}`;
            btnText = `🔒 Req. Spot #${b.num - 1}`;
          } else if (lvl === 0) {
            tierBadge = 'New';
            shortDesc = '2-Seat Round Table';
            btnText = plan.count > 1 ? `Build ${plan.count}x (T${targetLvl}) • ${fmt(plan.cost)} 💖` : `Build T1 • ${fmt(plan.cost)} 💖`;
          } else if (lvl === 1) {
            tierBadge = 'T1 • 2🪑';
            shortDesc = 'Round Bistro Table';
            btnText = plan.count > 1 ? `Upgrade ${plan.count}x (T${targetLvl}) • ${fmt(plan.cost)} 💖` : `T2 (3🪑) • ${fmt(plan.cost)} 💖`;
          } else if (lvl === 2) {
            tierBadge = 'T2 • 3🪑';
            shortDesc = 'Clover 3-Seat Table';
            btnText = plan.count > 1 ? `Upgrade ${plan.count}x (T${targetLvl}) • ${fmt(plan.cost)} 💖` : `T3 (4🪑) • ${fmt(plan.cost)} 💖`;
          } else if (lvl === 3) {
            tierBadge = 'T3 • 4🪑';
            shortDesc = 'Velvet 4-Seat Booth';
            btnText = plan.count > 1 ? `Upgrade ${plan.count}x (T${targetLvl}) • ${fmt(plan.cost)} 💖` : `T4 (+25%) • ${fmt(plan.cost)} 💖`;
          } else {
            const curPct = getBoothBonusPct(lvl);
            const nxtPct = getBoothBonusPct(targetLvl);
            tierBadge = `T${lvl} • +${curPct}%`;
            shortDesc = `Gilded 4-Seat Booth`;
            btnText = `T${targetLvl} (+${nxtPct}%) • ${fmt(plan.cost)} 💖`;
          }

          const dotsHtml = [1, 2, 3, 4]
            .map((step) => {
              const filled = lvl >= step;
              const gold = step === 4 && lvl >= 4;
              return `<span class="tier-dot ${filled ? 'filled' : ''} ${gold ? 'gold' : ''}"></span>`;
            })
            .join('');

          const tileStateClass = !spotAvailable
            ? 'unavailable locked'
            : !canBuy
            ? 'unavailable'
            : 'available';

          return `
            <div class="seat-tile ${tileStateClass} ${lvl >= 4 ? 'tier4-plus' : ''}">
              <div class="seat-tile-top">
                <span class="seat-num">Spot #${b.num}</span>
                <span class="lvl-tag">${tierBadge}</span>
              </div>
              <div class="seat-mid">
                <div class="seat-icon">${icon}</div>
                <div class="seat-meta">
                  <div class="seat-tier-name">${shortDesc}</div>
                  <div class="seat-yield">+${fmt(serYield)} 💖/s</div>
                  <div class="tier-dots" title="Tier 1 → Tier 2 → Tier 3 → Tier 4+">${dotsHtml}</div>
                </div>
              </div>
              <button class="btn-buy serenity-cost" data-action="upgrade-booth" data-id="${b.id}" ${canBuy ? '' : 'disabled'}>
                ${btnText}
              </button>
            </div>`;
        })
        .join('');

      const decorCards = DATA.furniture
        .map((f) => {
          const lvl = state.furniture[f.id] || 0;
          const plan = getBulkUpgradePlan(f.baseCost, f.costScale, lvl, buyMultiplier, state.serenity, f.maxLevel);
          const stateClass = plan.maxed ? 'unavailable' : !plan.canBuy ? 'unavailable' : 'available';
          const multTag = plan.count > 1 ? ` ${plan.count}x` : '';
          const extraInfo =
            f.id === 'podium'
              ? ` • Bake: ${getOvenBakeDuration().toFixed(2)}s${plan.maxed ? ' (MAX)' : ''}`
              : '';
          return `
            <div class="item-card ${stateClass}">
              <div class="item-info">
                <div class="item-icon">${f.icon}</div>
                <div>
                  <div class="item-title">${f.name} <span class="lvl-tag">Lv.${lvl}/${f.maxLevel}</span></div>
                  <div class="item-desc">${f.desc}</div>
                  <div class="item-stat">+${fmt(f.serenityPerSec)} base 💖/s${extraInfo}</div>
                </div>
              </div>
              <div class="item-actions">
                <button class="btn-buy serenity-cost" data-action="buy-furniture" data-id="${f.id}" ${plan.canBuy ? '' : 'disabled'}>
                  ${plan.maxed ? 'Maxed' : `Buy${multTag} • ${fmt(plan.cost)} 💖`}
                </button>
              </div>
            </div>`;
        })
        .join('');

      let html = filterBar;
      if (furnitureFilter === 'all' || furnitureFilter === 'seating') {
        html +=
          `<div class="subsection-label"><span>Seating Floor Plan</span><span>T1 (2🪑) → T2 (3🪑) → T3 (4🪑) → T4+ (+%)</span></div>` +
          `<div class="seating-grid">${boothTiles}</div>`;
      }
      if (furnitureFilter === 'all' || furnitureFilter === 'decor') {
        html +=
          `<div class="subsection-label"><span>Café Décor &amp; Stations</span><span>Passive 💖 &amp; Oven Speed</span></div>` +
          decorCards;
      }
      container.innerHTML = html;
      container.scrollTop = prevScroll;
      return;
    }

    if (activeTab === 'staff') {
      const staffCards = DATA.staff
        .map((s) => {
          const lvl = state.staff[s.id] || 0;
          const look = state.staffLook[s.id] || {};
          const plan = getBulkUpgradePlan(s.baseCost, s.costScale, lvl, buyMultiplier, state.starlight, null);
          const roleObj = DATA.creatorOptions.roles.find((r) => r.id === (look.role || 'all'));
          const stateClass = !plan.canBuy ? (lvl === 0 ? 'unavailable locked' : 'unavailable') : 'available';
          const multTag = plan.count > 1 ? ` ${plan.count}x` : '';
          const milestonesHtml = (s.milestones || [])
            .map(
              (ms) =>
                `<span class="ms-badge ${lvl >= ms.lvl ? 'unlocked' : ''}">${ms.label}</span>`
            )
            .join('');
          return `
            <div class="item-card ${stateClass}">
              <div class="item-info">
                <div class="item-icon">👼</div>
                <div>
                  <div class="item-title">${look.name || s.defaultName} <span class="lvl-tag">${lvl > 0 ? 'Lv.' + lvl : 'Unhired'}</span></div>
                  <div class="item-desc">${s.title} • Role: <strong>${roleObj ? roleObj.name : 'All-Rounder'}</strong></div>
                  <div class="milestone-row">${milestonesHtml}</div>
                </div>
              </div>
              <div class="item-actions">
                <button class="btn-buy" data-action="buy-staff" data-id="${s.id}" ${plan.canBuy ? '' : 'disabled'}>
                  ${lvl === 0 ? 'Hire' : 'Train'}${multTag} • ${fmt(plan.cost)} ✨
                </button>
                <button class="btn-sub" data-action="customize-staff" data-id="${s.id}">🎨 Wardrobe</button>
              </div>
            </div>`;
        })
        .join('');

      const gearCards = DATA.gear
        .map((g) => {
          const lvl = state.gear[g.id] || 0;
          const plan = getBulkUpgradePlan(g.baseCost, g.costScale, lvl, buyMultiplier, state.serenity, g.maxLevel);
          const stateClass = !plan.canBuy ? (lvl === 0 ? 'unavailable locked' : 'unavailable') : 'available';
          const multTag = plan.count > 1 ? ` ${plan.count}x` : '';
          return `
            <div class="item-card ${stateClass}">
              <div class="item-info">
                <div class="item-icon">${g.icon}</div>
                <div>
                  <div class="item-title">${g.name} <span class="lvl-tag">Lv.${lvl}/${g.maxLevel}</span></div>
                  <div class="item-desc">${g.desc}</div>
                </div>
              </div>
              <div class="item-actions">
                <button class="btn-buy serenity-cost" data-action="buy-gear" data-id="${g.id}" ${plan.canBuy ? '' : 'disabled'}>
                  ${plan.maxed ? 'Maxed' : `Craft${multTag} • ${fmt(plan.cost)} 💖`}
                </button>
              </div>
            </div>`;
        })
        .join('');

      container.innerHTML =
        `<div class="section-intro">
          <span>👑 Train Angels to Lv.5, 10 &amp; 15 to unlock floor skills!</span>
          <button class="btn-sub" data-action="customize-manager">👑 Edit Manager</button>
        </div>` +
        staffCards +
        `<div class="subsection-label"><span>Celestial Staff Gear</span><span>Speed &amp; Offline Boosts</span></div>` +
        gearCards;
      container.scrollTop = prevScroll;
      return;
    }

    if (activeTab === 'locations') {
      const featherGain = Math.floor(Math.sqrt((state.starlight + state.serenity) / 25000));
      const locCards = DATA.locations
        .map((loc, lIdx) => {
          const unlocked = state.unlockedLocations.includes(loc.id);
          const isCurrent = state.locationId === loc.id;
          const prevLocUnlocked = lIdx === 0 || state.unlockedLocations.includes(DATA.locations[lIdx - 1].id);
          const canUnlock = !unlocked && prevLocUnlocked && state.serenity >= loc.cost;
          const stateClass = isCurrent
            ? 'active-loc'
            : unlocked
            ? 'available'
            : !prevLocUnlocked
            ? 'unavailable locked'
            : !canUnlock
            ? 'unavailable'
            : 'available';
          return `
            <div class="item-card ${stateClass}">
              <div class="item-info">
                <div class="item-icon">${loc.icon}</div>
                <div>
                  <div class="item-title">${loc.name} <span class="lvl-tag">${isCurrent ? 'Active' : unlocked ? 'Unlocked' : 'Locked'}</span></div>
                  <div class="item-desc">${loc.desc}</div>
                  <div class="item-stat">${loc.starlightMult}x ✨ Starlight • ${loc.serenityMult}x 💖 Serenity</div>
                </div>
              </div>
              <div class="item-actions">
                ${
                  isCurrent
                    ? `<button class="btn-buy" disabled>Current Venue</button>`
                    : unlocked
                    ? `<button class="btn-buy" data-action="switch-loc" data-id="${loc.id}">Move Here</button>`
                    : !prevLocUnlocked
                    ? `<button class="btn-buy" disabled>🔒 Locked</button>`
                    : `<button class="btn-buy serenity-cost" data-action="unlock-loc" data-id="${loc.id}" ${canUnlock ? '' : 'disabled'}>Unlock • ${fmt(loc.cost)} 💖</button>`
                }
              </div>
            </div>`;
        })
        .join('');

      const blessingCards = DATA.shardBlessings
        .map((bl) => {
          const lvl = state.blessings[bl.id] || 0;
          const plan = getBulkUpgradePlan(bl.baseCost, bl.costScale, lvl, buyMultiplier, state.shards || 0, bl.maxLevel);
          const stateClass = !plan.canBuy ? (lvl === 0 ? 'unavailable locked' : 'unavailable') : 'available';
          const multTag = plan.count > 1 ? ` ${plan.count}x` : '';
          return `
            <div class="item-card ${stateClass}">
              <div class="item-info">
                <div class="item-icon">${bl.icon}</div>
                <div>
                  <div class="item-title">${bl.name} <span class="lvl-tag">Lv.${lvl}/${bl.maxLevel}</span></div>
                  <div class="item-desc">${bl.desc}</div>
                </div>
              </div>
              <div class="item-actions">
                <button class="btn-buy" data-action="buy-blessing" data-id="${bl.id}" ${plan.canBuy ? '' : 'disabled'}>
                  ${plan.maxed ? 'Maxed' : `Bless${multTag} • ${plan.cost} 💎`}
                </button>
              </div>
            </div>`;
        })
        .join('');

      container.innerHTML =
        `<div class="section-intro"><span>🏰 Higher venues multiply all output &amp; unlock 2 exclusive recipes each!</span></div>` +
        locCards +
        `<div class="subsection-label"><span>💎 Starlight Shard Blessings</span><span>Permanent VIP Upgrades</span></div>` +
        blessingCards +
        `<div class="ascend-box ${featherGain >= 1 ? '' : 'unavailable'}">
          <h4>🪶 Celestial Ascension</h4>
          <p>Ascend to reset currency, machines &amp; venues for <strong>+${featherGain} Golden Feathers</strong> (+15% permanent output each). Your Manager, Staff looks &amp; 💎 Shard Blessings stay forever.</p>
          <button class="btn-primary" data-action="ascend" ${featherGain >= 1 ? '' : 'disabled'}>
            ${featherGain >= 1 ? `Ascend for +${featherGain} 🪶` : 'Earn 25K total ✨+💖 to Ascend'}
          </button>
        </div>`;
      container.scrollTop = prevScroll;
      return;
    }

    if (activeTab === 'menu') {
      const maxPastries = getPastryCaseCapacity();
      const ovenDur = getOvenBakeDuration();
      const ovenLv = state.furniture.podium || 0;
      const bakePct = state.ovenBatches > 0 ? Math.round((state.ovenTimer / ovenDur) * 100) : 0;
      const ovenHtml = `
        <div class="oven-card">
          <div class="item-info">
            <div class="item-icon">🥐</div>
            <div>
              <div class="item-title">Bakery Oven &amp; Case <span class="lvl-tag">${state.pastryStock}/${maxPastries} Stocked</span></div>
              <div class="item-desc">Bake Time: <strong>${ovenDur.toFixed(2)}s</strong>${ovenLv >= 15 ? ' (MAX)' : ''} • <strong>2× 💖</strong> on paired orders!</div>
              ${
                state.ovenBatches > 0
                  ? `<div class="oven-bar-wrap"><div class="oven-bar-fill" style="width:${bakePct}%"></div></div>`
                  : `<div class="item-stat">Oven Idle • Free to bake</div>`
              }
            </div>
          </div>
          <div class="item-actions">
            <button class="btn-buy" data-action="bake-pastry">
              ${state.ovenBatches > 0 ? `🔥 Speed Bake (${state.ovenBatches} Q)` : '🥐 Bake +3 (Free)'}
            </button>
          </div>
        </div>`;

      const stratHtml = DATA.strategies
        .map(
          (st) => `
          <button class="strat-card ${state.strategy === st.id ? 'selected' : ''}" data-action="set-strategy" data-id="${st.id}">
            <strong>${st.name}</strong>
            <span>${st.desc}</span>
          </button>`
        )
        .join('');

      const drinkHtml = DATA.drinks
        .map((d, dIdx) => {
          const lvl = state.drinks[d.id] || 0;
          const venueUnlocked = isDrinkAvailableInMenu(d);
          const prevUnlocked = dIdx === 0 || (state.drinks[DATA.drinks[dIdx - 1].id] || 0) > 0;

          // If locked (lvl === 0), first level costs unlockCost, subsequent levels in bulk use upgradeCost
          let plan;
          if (lvl === 0) {
            if (buyMultiplier === 1) {
              plan = { count: 1, cost: d.unlockCost, maxed: false, canBuy: state.starlight >= d.unlockCost };
            } else {
              const extra = getBulkUpgradePlan(
                d.upgradeCost,
                1.48,
                0,
                buyMultiplier === 'max' ? 'max' : buyMultiplier - 1,
                Math.max(0, state.starlight - d.unlockCost),
                null
              );
              if (state.starlight >= d.unlockCost && extra.canBuy) {
                plan = { count: 1 + extra.count, cost: d.unlockCost + extra.cost, maxed: false, canBuy: true };
              } else if (buyMultiplier === 'max' && state.starlight >= d.unlockCost) {
                plan = { count: 1, cost: d.unlockCost, maxed: false, canBuy: true };
              } else {
                const reqExtra = buyMultiplier === 'max' ? 0 : buyMultiplier - 1;
                let reqCost = d.unlockCost;
                for (let i = 0; i < reqExtra; i++) reqCost += Math.floor(d.upgradeCost * Math.pow(1.48, i));
                plan = { count: 1 + reqExtra, cost: reqCost, maxed: false, canBuy: false };
              }
            }
          } else {
            plan = getBulkUpgradePlan(d.upgradeCost, 1.48, lvl - 1, buyMultiplier, state.starlight, null);
          }

          const canBuy = venueUnlocked && prevUnlocked && plan.canBuy;
          const isFeatured = state.featuredDrink === d.id;
          const stateClass = isFeatured
            ? 'featured-drink'
            : !venueUnlocked || !prevUnlocked
            ? 'unavailable locked'
            : !canBuy
            ? 'unavailable'
            : 'available';
          const multTag = plan.count > 1 ? ` ${plan.count}x` : '';
          const btnText = !venueUnlocked
            ? `🔒 Unlock ${d.venueTag}`
            : !prevUnlocked
            ? `🔒 Req. Prev. Recipe`
            : lvl === 0
            ? `Unlock${multTag} • ${fmt(plan.cost)} ✨`
            : `Refine${multTag} • ${fmt(plan.cost)} ✨`;
          return `
            <div class="item-card ${stateClass}">
              <div class="item-info">
                <div class="item-icon">${d.icon}</div>
                <div>
                  <div class="item-title">
                    ${d.name}
                    <span class="lvl-tag">${lvl > 0 ? 'Lv.' + lvl : 'Locked'}</span>
                    ${d.venueTag ? `<span class="venue-tag">${d.venueTag}</span>` : ''}
                  </div>
                  <div class="item-stat">Menu Board Value: ${fmt(d.baseVal * Math.max(1, lvl))} ✨</div>
                </div>
              </div>
              <div class="item-actions">
                <button class="btn-buy" data-action="upgrade-drink" data-id="${d.id}" ${canBuy ? '' : 'disabled'}>
                  ${btnText}
                </button>
                ${
                  lvl > 0
                    ? `<button class="btn-sub" data-action="feature-drink" data-id="${d.id}">${isFeatured ? '⭐ Featured' : 'Set Featured'}</button>`
                    : ''
                }
              </div>
            </div>`;
        })
        .join('');

      container.innerHTML =
        ovenHtml +
        `<div class="strategy-grid">${stratHtml}</div>` +
        `<div class="subsection-label"><span>Signature &amp; Venue Recipes</span><span>Live on Wall Board</span></div>` +
        drinkHtml;
      container.scrollTop = prevScroll;
    }
  }

  document.getElementById('tabContent').addEventListener('click', (evt) => {
    const btn = evt.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;
    const id = btn.dataset.id;

    if (action === 'set-furn-filter') {
      furnitureFilter = id;
      renderActiveTab();
      return;
    }

    if (action === 'bake-pastry') {
      queuePastryBatch(false);
      renderActiveTab();
      return;
    }

    let boughtLevels = 0;

    if (action === 'buy-machine') {
      const mIdx = DATA.machines.findIndex((x) => x.id === id);
      const m = DATA.machines[mIdx];
      const prevUnlocked = mIdx === 0 || (state.machines[DATA.machines[mIdx - 1].id] || 0) > 0;
      const lvl = m ? state.machines[id] || 0 : 0;
      const plan = m ? getBulkUpgradePlan(m.baseCost, m.costScale, lvl, buyMultiplier, state.starlight, null) : { canBuy: false };
      if (m && prevUnlocked && plan.canBuy) {
        state.starlight -= plan.cost;
        state.machines[id] = lvl + plan.count;
        boughtLevels = plan.count;
      }
    } else if (action === 'upgrade-booth') {
      const bCfg = DATA.boothUpgrades.find((x) => x.id === id);
      const lvl = bCfg ? state.boothLevels[id] || 0 : 0;
      const plan = bCfg ? getBulkUpgradePlan(bCfg.baseCost, bCfg.costScale, lvl, buyMultiplier, state.serenity, null) : { canBuy: false };
      if (bCfg && isBoothSpotAvailable(bCfg.boothIdx) && plan.canBuy) {
        state.serenity -= plan.cost;
        state.boothLevels[id] = lvl + plan.count;
        boughtLevels = plan.count;
        const coord = BOOTH_COORDS[bCfg.boothIdx];
        const newLvl = state.boothLevels[id];
        if (coord) {
          addPopup(coord.x, coord.y - 28, `✨ Tier ${newLvl}!`, '#ec4899');
        }
      }
    } else if (action === 'buy-furniture') {
      const f = DATA.furniture.find((x) => x.id === id);
      const lvl = f ? state.furniture[id] || 0 : 0;
      const plan = f ? getBulkUpgradePlan(f.baseCost, f.costScale, lvl, buyMultiplier, state.serenity, f.maxLevel) : { canBuy: false };
      if (f && plan.canBuy) {
        state.serenity -= plan.cost;
        state.furniture[id] = lvl + plan.count;
        boughtLevels = plan.count;
        if (id === 'podium') {
          addPopup(175, 155, `⏱️ Bake ${getOvenBakeDuration().toFixed(2)}s!`, '#8b5cf6');
        }
      }
    } else if (action === 'buy-staff') {
      const s = DATA.staff.find((x) => x.id === id);
      const lvl = s ? state.staff[id] || 0 : 0;
      const plan = s ? getBulkUpgradePlan(s.baseCost, s.costScale, lvl, buyMultiplier, state.starlight, null) : { canBuy: false };
      if (s && plan.canBuy) {
        state.starlight -= plan.cost;
        state.staff[id] = lvl + plan.count;
        boughtLevels = plan.count;
        syncStaffActors();
      }
    } else if (action === 'buy-gear') {
      const g = DATA.gear.find((x) => x.id === id);
      const lvl = g ? state.gear[id] || 0 : 0;
      const plan = g ? getBulkUpgradePlan(g.baseCost, g.costScale, lvl, buyMultiplier, state.serenity, g.maxLevel) : { canBuy: false };
      if (g && plan.canBuy) {
        state.serenity -= plan.cost;
        state.gear[id] = lvl + plan.count;
        boughtLevels = plan.count;
      }
    } else if (action === 'buy-blessing') {
      const bl = DATA.shardBlessings.find((x) => x.id === id);
      const lvl = bl ? state.blessings[id] || 0 : 0;
      const plan = bl ? getBulkUpgradePlan(bl.baseCost, bl.costScale, lvl, buyMultiplier, state.shards || 0, bl.maxLevel) : { canBuy: false };
      if (bl && plan.canBuy) {
        state.shards -= plan.cost;
        state.blessings[id] = lvl + plan.count;
        boughtLevels = plan.count;
      }
    } else if (action === 'unlock-loc') {
      const lIdx = DATA.locations.findIndex((x) => x.id === id);
      const loc = DATA.locations[lIdx];
      const prevUnlocked = lIdx === 0 || state.unlockedLocations.includes(DATA.locations[lIdx - 1].id);
      if (loc && prevUnlocked && !state.unlockedLocations.includes(id) && state.serenity >= loc.cost) {
        state.serenity -= loc.cost;
        state.unlockedLocations.push(id);
        state.locationId = id;
        boughtLevels = 1;
      }
    } else if (action === 'switch-loc') {
      if (state.unlockedLocations.includes(id)) state.locationId = id;
    } else if (action === 'upgrade-drink') {
      const dIdx = DATA.drinks.findIndex((x) => x.id === id);
      const d = DATA.drinks[dIdx];
      const venueUnlocked = d && isDrinkAvailableInMenu(d);
      const prevUnlocked = dIdx === 0 || (state.drinks[DATA.drinks[dIdx - 1].id] || 0) > 0;
      const lvl = d ? state.drinks[id] || 0 : 0;
      if (d && venueUnlocked && prevUnlocked) {
        if (lvl === 0) {
          if (state.starlight >= d.unlockCost) {
            state.starlight -= d.unlockCost;
            let gained = 1;
            if (buyMultiplier !== 1) {
              const extra = getBulkUpgradePlan(
                d.upgradeCost,
                1.48,
                0,
                buyMultiplier === 'max' ? 'max' : buyMultiplier - 1,
                state.starlight,
                null
              );
              if (extra.canBuy) {
                state.starlight -= extra.cost;
                gained += extra.count;
              }
            }
            state.drinks[id] = gained;
            state.featuredDrink = id;
            boughtLevels = gained;
          }
        } else {
          const plan = getBulkUpgradePlan(d.upgradeCost, 1.48, lvl - 1, buyMultiplier, state.starlight, null);
          if (plan.canBuy) {
            state.starlight -= plan.cost;
            state.drinks[id] = lvl + plan.count;
            boughtLevels = plan.count;
          }
        }
      }
    } else if (action === 'feature-drink') {
      if ((state.drinks[id] || 0) > 0) state.featuredDrink = id;
    } else if (action === 'set-strategy') {
      state.strategy = id;
    } else if (action === 'customize-manager') {
      openCreatorModal('manager');
      return;
    } else if (action === 'customize-staff') {
      openCreatorModal(id);
      return;
    } else if (action === 'ascend') {
      const gain = Math.floor(Math.sqrt((state.starlight + state.serenity) / 25000));
      if (gain >= 1) {
        const keepFeathers = (state.feathers || 0) + gain;
        const keepShards = state.shards || 0;
        const keepTotalShards = state.totalShardsEarned || 0;
        const keepBlessings = Object.assign({}, state.blessings);
        const keepMgr = Object.assign({}, state.managerLook);
        const keepStaffLook = JSON.parse(JSON.stringify(state.staffLook));
        state = createDefaultState();
        state.feathers = keepFeathers;
        state.shards = keepShards;
        state.totalShardsEarned = keepTotalShards;
        state.blessings = keepBlessings;
        state.managerLook = keepMgr;
        state.staffLook = keepStaffLook;
        sim.managerActor.queue = [];
        sim.managerActor.hands = [];
        sim.managerActor._navWaypoints = [];
        sim.counterDrinks = [];
        sim.queueParties = [];
        sim.walkingGuests = [];
        sim.booths.forEach((b) => {
          b.status = 'empty';
          b.partySize = 0;
          b.seatedCount = 0;
          b.members = [];
          b.remainingDrinks = [];
          b.deliveredDrinks = [];
          b.pairedPastries = 0;
          b.hasVip = false;
          b.archetypeMult = 1.0;
          b.claimedBy = null;
        });
      }
    }

    if (boughtLevels > 0) {
      advanceQuestProgress('upgrade', boughtLevels);
    }

    saveGame();
    updateHud();
    renderQuestStrip();
    renderActiveTab();
  });

  // ---------------------------------------------------------------------------
  // 9. MANAGER CREATOR & STAFF WARDROBE STUDIO (With VIP Cosmetic Unlocks)
  // ---------------------------------------------------------------------------
  let studioTarget = 'manager';
  const previewCanvas = document.getElementById('previewCanvas');
  const pCtx = previewCanvas.getContext('2d');

  function getStudioLookObj() {
    return studioTarget === 'manager' ? state.managerLook : state.staffLook[studioTarget];
  }

  function renderStudioPreview() {
    pCtx.clearRect(0, 0, previewCanvas.width, previewCanvas.height);
    const grad = pCtx.createLinearGradient(0, 0, 0, 270);
    grad.addColorStop(0, '#f3e8ff');
    grad.addColorStop(1, '#fffbeb');
    pCtx.fillStyle = grad;
    pCtx.fillRect(0, 0, 240, 270);

    const look = getStudioLookObj();
    const spriteKey = studioTarget === 'manager' ? 'manager' : `angel_${studioTarget}`;
    drawChibiCharacter(pCtx, 120, 218, look, { scale: 2.05, spriteKey });

    const caption = document.getElementById('previewCaption');
    if (caption) {
      caption.textContent =
        studioTarget === 'manager'
          ? `${look.name} • ${look.title}`
          : `${look.name} • Autonomous Staff`;
    }
  }

  function renderStudioControls() {
    const look = getStudioLookObj();
    const opts = DATA.creatorOptions;
    const isMgr = studioTarget === 'manager';

    const tabsEl = document.getElementById('studioTargetTabs');
    const targets = [{ id: 'manager', label: '👑 Manager' }].concat(
      DATA.staff.map((s) => ({ id: s.id, label: `👼 ${state.staffLook[s.id].name || s.defaultName}` }))
    );
    tabsEl.innerHTML = targets
      .map(
        (t) =>
          `<button class="target-pill ${studioTarget === t.id ? 'active' : ''}" data-target="${t.id}">${t.label}</button>`
      )
      .join('');

    const swatchHtml = (field, list) =>
      `<div class="swatch-row">${list
        .map(
          (c) =>
            `<button class="swatch ${look[field] === c ? 'active' : ''}" style="background:${c}" data-field="${field}" data-val="${c}"></button>`
        )
        .join('')}</div>`;

    const chipHtml = (field, list) =>
      `<div class="chip-row">${list
        .map((v) => {
          const unlocked = isCosmeticUnlocked(v);
          const rule = (opts.vipUnlocks || {})[v];
          const tip = unlocked ? v : `${v} — ${rule ? rule.label : 'VIP Unlock'}`;
          const label = unlocked ? v : `🔒 ${v}`;
          return `<button class="chip ${look[field] === v ? 'active' : ''} ${!unlocked ? 'vip-locked' : ''}" title="${tip}" data-field="${field}" data-val="${v}" ${unlocked ? '' : 'disabled'}>${label}</button>`;
        })
        .join('')}</div>`;

    const controlsEl = document.getElementById('studioControls');
    controlsEl.innerHTML = `
      <div class="ctrl-group">
        <label>${isMgr ? 'Manager Name' : 'Staff Angel Name'}</label>
        <input type="text" id="inpCharName" maxlength="18" value="${(look.name || '').replace(/"/g, '&quot;')}" />
      </div>
      ${
        isMgr
          ? `<div class="ctrl-group">
               <label>Café Signboard Name</label>
               <input type="text" id="inpCafeName" maxlength="24" value="${(look.cafeName || '').replace(/"/g, '&quot;')}" />
             </div>
             <div class="ctrl-group">
               <label>Manager Title</label>
               ${chipHtml('title', opts.titles)}
             </div>
             <div class="ctrl-group">
               <label>Leadership Perk</label>
               <select id="selMgrPerk">
                 ${opts.perks.map((p) => `<option value="${p.id}" ${look.perk === p.id ? 'selected' : ''}>${p.name}</option>`).join('')}
               </select>
             </div>`
          : `<div class="ctrl-group">
               <label>Autonomous Station Priority</label>
               <select id="selStaffRole">
                 ${opts.roles.map((r) => `<option value="${r.id}" ${look.role === r.id ? 'selected' : ''}>${r.name}</option>`).join('')}
               </select>
             </div>`
      }
      <div class="ctrl-group"><label>Skin Tone</label>${swatchHtml('skin', opts.skinTones)}</div>
      <div class="ctrl-group"><label>Hairstyle</label>${chipHtml('hairStyle', opts.hairStyles)}</div>
      <div class="ctrl-group"><label>Hair Color</label>${swatchHtml('hairColor', opts.hairColors)}</div>
      <div class="ctrl-group"><label>Uniform &amp; Apron Palette</label>${swatchHtml('outfitColor', opts.outfitColors)}</div>
      <div class="ctrl-group"><label>Headwear</label>${chipHtml('headwear', opts.headwear)}</div>
      <div class="ctrl-group"><label>Halo Style</label>${chipHtml('halo', opts.halos)}</div>
      <div class="ctrl-group"><label>Wing Style</label>${chipHtml('wings', opts.wings)}</div>
      <div class="ctrl-group"><label>Facial Expression</label>${chipHtml('expression', opts.expressions)}</div>
    `;

    renderStudioPreview();
  }

  function openCreatorModal(targetId) {
    studioTarget = targetId || 'manager';
    document.getElementById('creatorModal').classList.remove('hidden');
    renderStudioControls();
  }

  document.getElementById('studioTargetTabs').addEventListener('click', (evt) => {
    const btn = evt.target.closest('[data-target]');
    if (!btn) return;
    studioTarget = btn.dataset.target;
    renderStudioControls();
  });

  document.getElementById('studioControls').addEventListener('click', (evt) => {
    const btn = evt.target.closest('[data-field]');
    if (!btn || btn.disabled) return;
    const val = btn.dataset.val;
    if (!isCosmeticUnlocked(val)) return;
    const look = getStudioLookObj();
    look[btn.dataset.field] = val;
    renderStudioControls();
    updateHud();
  });

  document.getElementById('studioControls').addEventListener('input', (evt) => {
    const look = getStudioLookObj();
    if (evt.target.id === 'inpCharName') {
      look.name = evt.target.value.trim() || (studioTarget === 'manager' ? 'Celeste' : 'Angel');
      renderStudioPreview();
      updateHud();
    } else if (evt.target.id === 'inpCafeName' && studioTarget === 'manager') {
      look.cafeName = evt.target.value.trim() || 'Cloud Nine Café';
      updateHud();
    }
  });

  document.getElementById('studioControls').addEventListener('change', (evt) => {
    const look = getStudioLookObj();
    if (evt.target.id === 'selMgrPerk') {
      look.perk = evt.target.value;
      updateHud();
    } else if (evt.target.id === 'selStaffRole') {
      look.role = evt.target.value;
    }
  });

  document.getElementById('btnSyncUniforms').addEventListener('click', () => {
    const color = state.managerLook.outfitColor;
    DATA.staff.forEach((s) => {
      state.staffLook[s.id].outfitColor = color;
    });
    renderStudioPreview();
    saveGame('✨ Uniforms Synced!');
  });

  // ---------------------------------------------------------------------------
  // 10. OFFLINE IDLE PROGRESSION & HUD UPDATES
  // ---------------------------------------------------------------------------
  function checkOfflineProgress() {
    const now = Date.now();
    const elapsedSec = Math.floor((now - (state.lastSavedAt || now)) / 1000);
    if (elapsedSec < CFG.minOfflineModalSeconds) return;

    const cappedSec = Math.min(CFG.maxOfflineSeconds, elapsedSec);
    const eff = getOfflineEfficiencyPct() / 100;
    const earnedStar = getStarlightPerSec() * cappedSec * eff;
    const earnedSer = getSerenityPerSec() * cappedSec * eff;
    const estServed = Math.max(1, Math.floor((cappedSec / 14) * eff));

    state.starlight += earnedStar;
    state.serenity += earnedSer;
    state.totalServed += estServed;

    const mins = Math.floor(cappedSec / 60);
    const hrs = Math.floor(mins / 60);
    const remMins = mins % 60;
    const timeLabel = hrs > 0 ? `${hrs}h ${remMins}m` : mins > 0 ? `${mins}m` : `${cappedSec}s`;

    document.getElementById('offlineManagerName').textContent = state.managerLook.name || 'Cloud Keeper';
    document.getElementById('offlineDurationText').textContent =
      `While you were away (${timeLabel} at ${Math.round(eff * 100)}% offline rate), your café kept brewing!`;
    document.getElementById('offlineStarlight').textContent = `+${fmt(earnedStar)}`;
    document.getElementById('offlineSerenity').textContent = `+${fmt(earnedSer)}`;
    document.getElementById('offlineServed').textContent = fmt(estServed);
    saveGame();
    document.getElementById('offlineModal').classList.remove('hidden');
  }

  function updateHud() {
    const loc = getLocation();
    const stars = getCafeStarRating();
    document.getElementById('headerCafeTitle').textContent = state.managerLook.cafeName || 'Cloud Nine Café';
    document.getElementById('headerSubtitle').textContent = `${loc.name} • ${stars}★ Café • ${state.managerLook.name}`;

    document.getElementById('valStarlight').textContent = fmt(state.starlight);
    document.getElementById('rateStarlight').textContent = `(+${fmt(getStarlightPerSec())}/s)`;
    document.getElementById('valSerenity').textContent = fmt(state.serenity);
    document.getElementById('rateSerenity').textContent = `(+${fmt(getSerenityPerSec())}/s)`;
    document.getElementById('valShards').textContent = fmt(state.shards || 0);
    document.getElementById('valFeathers').textContent = fmt(state.feathers);

    document.getElementById('hudLocation').textContent = `${loc.icon} ${loc.name}`;
    document.getElementById('hudStarRating').textContent = `⭐ ${stars}★ Café`;
    document.getElementById('hudCombo').textContent = `🔥 x${sim.combo.toFixed(1)}`;

    // Single Dynamic Event / VIP / Rush / Sky Pill
    const evPill = document.getElementById('hudEventPill');
    if (evPill) {
      evPill.classList.remove('ready', 'active-sky', 'active-rush');
      if (sim.rushTimer > 0) {
        evPill.classList.add('active-rush');
        evPill.textContent = `⚡ Rush ${Math.ceil(sim.rushTimer)}s (${sim.rushServedCount}/5)`;
      } else if (sim.eventCharge >= 100) {
        evPill.classList.add('ready');
        evPill.textContent = sim.nextTriggerMode === 'vip' ? '⭐ Invite VIP!' : '⚡ Start Rush!';
      } else if (sim.skyEvent) {
        evPill.classList.add('active-sky');
        evPill.textContent = `${sim.skyEvent.name} (${Math.ceil(sim.skyEvent.timer)}s)`;
      } else {
        evPill.textContent = `🌤️ ${sim.nextTriggerMode === 'vip' ? 'VIP' : 'Rush'} ${Math.floor(sim.eventCharge)}%`;
      }
    }

    const mgr = sim.managerActor;
    document.getElementById('hudManagerStatus').textContent = `👑 Queue: ${mgr.queue.length}/${CFG.maxManagerQueue}`;
  }

  canvas.addEventListener('click', handleCanvasClick);
  document.getElementById('hudEventPill').addEventListener('click', triggerHudEventAction);

  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      activeTab = btn.dataset.tab;
      renderActiveTab();
    });
  });

  document.getElementById('btnClearQueue').addEventListener('click', () => {
    sim.managerActor.queue = [];
    sim.managerActor._navWaypoints = [];
    sim.booths.forEach((b) => {
      if (b.claimedBy === 'manager') b.claimedBy = null;
    });
    sim.queueParties.forEach((p) => {
      if (p.claimedBy === 'manager') p.claimedBy = null;
    });
    sim.counterDrinks.forEach((c) => {
      if (c.claimedBy === 'manager') c.claimedBy = null;
    });
  });

  document.getElementById('btnManualSave').addEventListener('click', () => saveGame('💾 Saved!'));
  document.getElementById('btnOpenCreator').addEventListener('click', () => openCreatorModal('manager'));
  document.getElementById('btnCloseCreator').addEventListener('click', () => {
    document.getElementById('creatorModal').classList.add('hidden');
    saveGame();
    renderActiveTab();
  });
  document.getElementById('btnDoneCreator').addEventListener('click', () => {
    document.getElementById('creatorModal').classList.add('hidden');
    saveGame('👑 Look Saved!');
    renderActiveTab();
  });
  document.getElementById('btnClaimOffline').addEventListener('click', () => {
    document.getElementById('offlineModal').classList.add('hidden');
    saveGame();
    updateHud();
    renderQuestStrip();
    renderActiveTab();
  });

  let resetArmed = false;
  let resetTimer = null;
  document.getElementById('btnResetGame').addEventListener('click', (evt) => {
    const btn = evt.currentTarget;
    if (!resetArmed) {
      resetArmed = true;
      btn.classList.add('confirming');
      btn.textContent = '⚠️ Confirm Reset?';
      resetTimer = setTimeout(() => {
        resetArmed = false;
        btn.classList.remove('confirming');
        btn.textContent = '🗑️ Reset';
      }, 3500);
      return;
    }
    clearTimeout(resetTimer);
    resetArmed = false;
    btn.classList.remove('confirming');
    btn.textContent = '🗑️ Reset';
    safeStorage.remove(CFG.saveKey);
    state = createDefaultState();
    sim.managerActor.queue = [];
    sim.managerActor.hands = [];
    sim.managerActor._navWaypoints = [];
    sim.counterDrinks = [];
    sim.queueParties = [];
    sim.walkingGuests = [];
    sim.booths.forEach((b) => {
      b.status = 'empty';
      b.partySize = 0;
      b.seatedCount = 0;
      b.members = [];
      b.remainingDrinks = [];
      b.deliveredDrinks = [];
      b.pairedPastries = 0;
      b.hasVip = false;
      b.archetypeMult = 1.0;
      b.claimedBy = null;
    });
    saveGame('🔄 Reset Complete');
    updateHud();
    renderQuestStrip();
    renderActiveTab();
  });

  setInterval(() => saveGame(), CFG.autosaveIntervalMs);
  window.addEventListener('beforeunload', () => saveGame());
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) saveGame();
  });

  // ---------------------------------------------------------------------------
  // 11. INITIALIZATION & MAIN LOOP
  // ---------------------------------------------------------------------------
  loadGame();
  initSprites();
  syncStaffActors();
  spawnParty(false);
  checkOfflineProgress();
  updateHud();
  renderQuestStrip();
  renderActiveTab();

  let lastTs = performance.now();
  let uiRefreshAcc = 0;

  function loop(now) {
    const dt = Math.min(0.1, (now - lastTs) / 1000);
    lastTs = now;

    try {
      stepSimulation(dt);
      renderCafe();
      updateHud();

      uiRefreshAcc += dt;
      if (uiRefreshAcc >= 0.45) {
        uiRefreshAcc = 0;
        renderQuestStrip();
        renderActiveTab();
      }
    } catch (err) {
      console.error('Cloud Nine Café frame error:', err);
    }

    requestAnimationFrame(loop);
  }

  requestAnimationFrame(loop);
})();
