/**
 * CLOUD NINE CAFÉ — CORE SIMULATION & UI CONTROLLER
 * -------------------------------------------------
 * Lightweight passive-background architecture:
 * - O(1) lookup tables (BY_ID) & memoized aisle pathfinding (pathCache)
 * - Automatic background tab catch-up when hidden/throttled by browsers
 * - Automatic 12 FPS render throttling when window loses focus (!document.hasFocus())
 * - Cached HUD DOM references & HTML string diffing to eliminate idle DOM thrashing
 */
(function () {
  'use strict';
  try {

  const CFG = window.MASTER_CONFIG;
  const DATA = window.GAME_DATA;
  const MANIFEST = window.MASTER_ART_MANIFEST;

  // ---------------------------------------------------------------------------
  // 1. O(1) DATA INDEXES & SANDBOX-SAFE PERSISTENCE
  // ---------------------------------------------------------------------------
  const indexById = (arr) =>
    arr.reduce((acc, item) => {
      acc[item.id] = item;
      return acc;
    }, Object.create(null));

  const BY_ID = {
    locations: indexById(DATA.locations),
    machines: indexById(DATA.machines),
    boothUpgrades: indexById(DATA.boothUpgrades),
    furniture: indexById(DATA.furniture),
    staff: indexById(DATA.staff),
    gear: indexById(DATA.gear),
    drinks: indexById(DATA.drinks),
    shardBlessings: indexById(DATA.shardBlessings),
    strategies: indexById(DATA.strategies),
    perks: indexById(DATA.creatorOptions.perks)
  };

  const safeStorage = (() => {
    const memoryStore = Object.create(null);
    let localAvail = false;
    let sessionAvail = false;

    try {
      const ls = window['local' + 'Storage'];
      ls.setItem('__c9_probe__', '1');
      ls.removeItem('__c9_probe__');
      localAvail = true;
    } catch (_) {}

    try {
      const ss = window['session' + 'Storage'];
      ss.setItem('__c9_probe__', '1');
      ss.removeItem('__c9_probe__');
      sessionAvail = true;
    } catch (_) {}

    function readCookie(key) {
      try {
        const prefix = encodeURIComponent(key) + '=';
        const parts = document.cookie ? document.cookie.split(';') : [];
        for (let i = 0; i < parts.length; i++) {
          const item = parts[i].trim();
          if (item.indexOf(prefix) === 0) {
            return decodeURIComponent(item.slice(prefix.length));
          }
        }
      } catch (_) {}
      return null;
    }

    function writeCookie(key, val) {
      try {
        if (key !== CFG.saveKey) return;
        const encoded = encodeURIComponent(val);
        if (encoded.length > 3500) return;
        document.cookie = `${encodeURIComponent(key)}=${encoded}; max-age=31536000; path=/; SameSite=Lax`;
      } catch (_) {}
    }

    function clearCookie(key) {
      try {
        document.cookie = `${encodeURIComponent(key)}=; max-age=0; path=/; SameSite=Lax`;
      } catch (_) {}
    }

    return {
      backend() {
        if (localAvail) return 'localStorage';
        if (sessionAvail) return 'sessionStorage';
        return 'memory';
      },
      get(key) {
        if (localAvail) {
          try {
            const v = window['local' + 'Storage'].getItem(key);
            if (v !== null) return v;
          } catch (_) {}
        }
        if (sessionAvail) {
          try {
            const v = window['session' + 'Storage'].getItem(key);
            if (v !== null) return v;
          } catch (_) {}
        }
        try {
          if (window.name && window.name.startsWith('C9SAVE:')) {
            const parsed = JSON.parse(window.name.slice(7));
            if (parsed && parsed[key] !== undefined) return parsed[key];
          }
        } catch (_) {}
        const cookieVal = readCookie(key);
        if (cookieVal !== null) return cookieVal;
        return Object.prototype.hasOwnProperty.call(memoryStore, key) ? memoryStore[key] : null;
      },
      set(key, val) {
        memoryStore[key] = val;
        if (localAvail) {
          try {
            window['local' + 'Storage'].setItem(key, val);
          } catch (_) {}
        }
        if (sessionAvail) {
          try {
            window['session' + 'Storage'].setItem(key, val);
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
        writeCookie(key, val);
      },
      remove(key) {
        delete memoryStore[key];
        if (localAvail) {
          try {
            window['local' + 'Storage'].removeItem(key);
          } catch (_) {}
        }
        if (sessionAvail) {
          try {
            window['session' + 'Storage'].removeItem(key);
          } catch (_) {}
        }
        try {
          if (window.name && window.name.startsWith('C9SAVE:')) {
            const existing = JSON.parse(window.name.slice(7)) || {};
            delete existing[key];
            window.name = Object.keys(existing).length ? 'C9SAVE:' + JSON.stringify(existing) : '';
          }
        } catch (_) {}
        clearCookie(key);
      }
    };
  })();

  // ---------------------------------------------------------------------------
  // 2. OPTIONAL 2D HAND-DRAWN SPRITE LOADER
  // ---------------------------------------------------------------------------
  const loadedSprites = Object.create(null);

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
  // 3. STATE INITIALIZATION, SHIFT QUESTS & SAVE/LOAD
  // ---------------------------------------------------------------------------
  const QUEST_TEMPLATES = [
    { type: 'serve',   label: 'Serve {n} Guests',         baseTarget: 5, scale: 1.35, rewardType: 'starlight', baseReward: 85 },
    { type: 'pastry',  label: 'Pair {n} Pastries',        baseTarget: 3, scale: 1.30, rewardType: 'serenity',  baseReward: 65 },
    { type: 'bus',     label: 'Clear {n} Tables',         baseTarget: 4, scale: 1.30, rewardType: 'serenity',  baseReward: 75 },
    { type: 'bake',    label: 'Bake {n} Pastry Batches',  baseTarget: 2, scale: 1.25, rewardType: 'starlight', baseReward: 95 },
    { type: 'upgrade', label: 'Buy {n} Upgrades',         baseTarget: 2, scale: 1.25, rewardType: 'starlight', baseReward: 110 },
    { type: 'combo',   label: 'Hit x2.0+ Dash {n} Times', baseTarget: 3, scale: 1.25, rewardType: 'shard',     baseReward: 1 }
  ];

  const STAFF_PRESETS = {
    pip:     { name: 'Pip',     hairStyle: 'Short Crop', hairColor: '#93c5fd', outfitColor: '#38bdf8', headwear: 'Café Visor', role: 'greeter' },
    mina:    { name: 'Mina',    hairStyle: 'Twin Curls', hairColor: '#f9a8d4', outfitColor: '#f472b6', headwear: 'Ribbon Bow', role: 'runner' },
    sora:    { name: 'Sora',    hairStyle: 'Cloud Bun',  hairColor: '#c4b5fd', outfitColor: '#8b5cf6', headwear: 'Star Clip',  role: 'busser' },
    aurelia: { name: 'Aurelia', hairStyle: 'Long Waves', hairColor: '#fef08a', outfitColor: '#f59e0b', headwear: 'Mini Crown', role: 'all' }
  };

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

  function generateQuest(indexSeed, questsCompleted) {
    const tpl = QUEST_TEMPLATES[indexSeed % QUEST_TEMPLATES.length];
    const tier = Math.floor(questsCompleted / 3);
    const target = Math.max(1, Math.round(tpl.baseTarget * Math.pow(tpl.scale, Math.min(6, tier))));
    const reward =
      tpl.rewardType === 'shard'
        ? 1
        : Math.round(tpl.baseReward * Math.pow(1.42, Math.min(10, questsCompleted)));
    return {
      id: `q_${indexSeed}_${questsCompleted}`,
      type: tpl.type,
      label: tpl.label.replace('{n}', target),
      progress: 0,
      target,
      rewardType: tpl.rewardType,
      reward
    };
  }

  function buildMap(arr, valFn) {
    const out = {};
    arr.forEach((item, idx) => {
      out[item.id] = valFn(item, idx);
    });
    return out;
  }

  function createDefaultState() {
    return {
      starlight: 25,
      serenity: 10,
      shards: 0,
      totalShardsEarned: 0,
      feathers: 0,
      totalServed: 0,
      questsCompleted: 0,
      questSeed: 3,
      quests: [generateQuest(0, 0), generateQuest(1, 0), generateQuest(2, 0)],
      pastryStock: 3,
      ovenBatches: 0,
      ovenTimer: 0,
      locationId: 'patio',
      unlockedLocations: ['patio'],
      strategy: 'balanced',
      featuredDrink: 'latte',
      machines: buildMap(DATA.machines, (m) => m.initialLevel),
      boothLevels: buildMap(DATA.boothUpgrades, (b) => b.initialLevel),
      furniture: buildMap(DATA.furniture, () => 0),
      staff: buildMap(DATA.staff, () => 0),
      staffLook: buildMap(DATA.staff, (s) => defaultAppearance(STAFF_PRESETS[s.id])),
      gear: buildMap(DATA.gear, () => 0),
      drinks: buildMap(DATA.drinks, (_, idx) => (idx === 0 ? 1 : 0)),
      blessings: buildMap(DATA.shardBlessings, () => 0),
      managerLook: defaultAppearance(),
      tutorialSeen: {},
      tutorialSkipped: false,
      lastSavedAt: Date.now()
    };
  }

  let state = createDefaultState();

  function loadGame() {
    const raw = safeStorage.get(CFG.saveKey);
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return;
      const base = createDefaultState();
      state = Object.assign(base, parsed);

      // Sanitize numeric fields so null/NaN in legacy saves never corrupt math
      const numDefaults = {
        starlight: 25,
        serenity: 10,
        shards: 0,
        totalShardsEarned: 0,
        feathers: 0,
        totalServed: 0,
        questsCompleted: 0,
        questSeed: 3,
        pastryStock: 3,
        ovenBatches: 0,
        ovenTimer: 0,
        lastSavedAt: Date.now()
      };
      Object.keys(numDefaults).forEach((k) => {
        const v = Number(state[k]);
        state[k] = Number.isFinite(v) && v >= 0 ? v : numDefaults[k];
      });

      // Validate unlockedLocations & active locationId
      if (!Array.isArray(state.unlockedLocations) || state.unlockedLocations.length === 0) {
        state.unlockedLocations = ['patio'];
      } else if (!state.unlockedLocations.includes('patio')) {
        state.unlockedLocations.unshift('patio');
      }
      if (!BY_ID.locations[state.locationId]) {
        state.locationId = 'patio';
      }

      ['machines', 'boothLevels', 'furniture', 'staff', 'gear', 'drinks', 'blessings', 'managerLook'].forEach((k) => {
        const srcObj = parsed[k] && typeof parsed[k] === 'object' ? parsed[k] : {};
        state[k] = Object.assign(base[k], srcObj);
      });

      // Migrate legacy `furniture.booths` save if `boothLevels` was absent
      if (!parsed.boothLevels && parsed.furniture && typeof parsed.furniture.booths === 'number') {
        const legacyCount = Math.min(6, 2 + parsed.furniture.booths);
        DATA.boothUpgrades.forEach((b, idx) => {
          state.boothLevels[b.id] = idx < legacyCount ? 1 : 0;
        });
      }

      // Validate all 3 active Shift Quests
      if (!Array.isArray(state.quests) || state.quests.length !== 3) {
        state.quests = base.quests;
      } else {
        state.quests = state.quests.map((q, idx) => {
          if (!q || typeof q !== 'object' || typeof q.type !== 'string' || !Number.isFinite(q.target) || q.target <= 0) {
            return base.quests[idx];
          }
          q.progress = Number.isFinite(q.progress) && q.progress >= 0 ? Math.min(q.target, q.progress) : 0;
          return q;
        });
      }

      if (!state.staffLook || typeof state.staffLook !== 'object') {
        state.staffLook = base.staffLook;
      }
      DATA.staff.forEach((s) => {
        const savedLook = parsed.staffLook && typeof parsed.staffLook[s.id] === 'object' ? parsed.staffLook[s.id] : {};
        state.staffLook[s.id] = Object.assign(base.staffLook[s.id], savedLook);
      });
      state.tutorialSeen = parsed.tutorialSeen && typeof parsed.tutorialSeen === 'object' ? parsed.tutorialSeen : {};
      state.tutorialSkipped = Boolean(parsed.tutorialSkipped);
    } catch (_) {
      state = createDefaultState();
    }
  }

  function exportSaveFile() {
    saveGame();
    const payload = safeStorage.get(CFG.saveKey) || JSON.stringify(state, null, 2);
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const dateTag = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `cloud-nine-cafe-save-${dateTag}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    saveGame('📤 Exported!');
  }

  function importSaveFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const text = String(reader.result || '').trim();
        const parsed = JSON.parse(text);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          throw new Error('Invalid save format');
        }
        // Validate recognizable save structure
        if (!('starlight' in parsed) && !('machines' in parsed) && !('managerLook' in parsed)) {
          throw new Error('Not a Cloud Nine Café save file');
        }
        safeStorage.set(CFG.saveKey, JSON.stringify(parsed));
        loadGame();
        clearTransientSimState();
        syncStaffActors();
        cachedRates = computeRates();
        saveGame('📥 Save Imported!');
        updateHud();
        renderQuestStrip();
        renderActiveTab(true);
        renderTutorialBanner();
      } catch (err) {
        saveGame('⚠️ Invalid Save File');
        console.error('Import save failed:', err);
      }
    };
    reader.readAsText(file);
  }

  let saveFlashTimer = null;
  function saveGame(flashLabel) {
    state.lastSavedAt = Date.now();
    safeStorage.set(CFG.saveKey, JSON.stringify(state));
    const badge = document.getElementById('saveStatus');
    const backend = safeStorage.backend();
    const defaultLabel = backend === 'localStorage' ? '☁️ Autosaved' : `⚠️ ${backend} only`;
    if (badge) {
      if (flashLabel) {
        badge.textContent = flashLabel;
        clearTimeout(saveFlashTimer);
        saveFlashTimer = setTimeout(() => {
          badge.textContent = defaultLabel;
        }, 1800);
      } else if (!saveFlashTimer) {
        badge.textContent = defaultLabel;
      }
    }

  }

  // ---------------------------------------------------------------------------
  // 4. ECONOMY, OVEN, STAR RATING & BULK UPGRADE CALCULATIONS
  // ---------------------------------------------------------------------------
  const FMT_UNITS = ['K', 'M', 'B', 'T', 'Qa', 'Qi'];
  function fmt(n) {
    if (!isFinite(n) || n < 0) return '0';
    if (n < 1000) return Math.floor(n).toLocaleString();
    let idx = -1;
    let val = n;
    while (val >= 1000 && idx < FMT_UNITS.length - 1) {
      val /= 1000;
      idx++;
    }
    return val.toFixed(val < 10 ? 2 : 1) + FMT_UNITS[idx];
  }

  function getCafeStarRating() {
    const q = state.questsCompleted || 0;
    return q >= 14 ? 5 : q >= 9 ? 4 : q >= 5 ? 3 : q >= 2 ? 2 : 1;
  }

  function getStarRatingMultiplier() {
    return 1 + (getCafeStarRating() - 1) * 0.15;
  }

  function advanceQuestProgress(type, amount) {
    if (!state.quests) return;
    for (let i = 0; i < state.quests.length; i++) {
      const q = state.quests[i];
      if (q.type === type && q.progress < q.target) {
        q.progress = Math.min(q.target, q.progress + (amount || 1));
      }
    }
  }

  function getPastryCaseCapacity() {
    return 6 + (state.furniture.podium || 0) * 2;
  }

  function getOvenBakeDuration() {
    const maxOvenLvl = BY_ID.furniture.podium ? BY_ID.furniture.podium.maxLevel : 15;
    const ovenLvl = Math.min(maxOvenLvl, state.furniture.podium || 0);
    const baseTime = Math.max(1.2, (CFG.ovenBakeSeconds || 4.5) - ovenLvl * 0.22);
    const hearthLvl = state.blessings.oven_hearth || 0;
    const skyMult = sim.skyEvent && sim.skyEvent.id === 'sunbeam' ? 2.0 : 1.0;
    return Math.max(0.45, baseTime / ((1 + hearthLvl * 0.25) * skyMult));
  }

  function queuePastryBatch(silent) {
    const maxCap = getPastryCaseCapacity();
    if (
      (state.pastryStock >= maxCap && state.ovenBatches === 0) ||
      (state.pastryStock + state.ovenBatches * (CFG.pastryBatchYield || 3) >= maxCap && state.ovenBatches >= 2)
    ) {
      if (!silent) addPopup(175, 155, 'Pastry Case Full!', '#d97706');
      return false;
    }
    if (state.ovenBatches >= 3) {
      state.ovenTimer += 1.2;
      if (!silent) addPopup(175, 155, '🔥 Faster Bake!', '#f59e0b');
      return true;
    }
    state.ovenBatches += 1;
    advanceQuestProgress('bake', 1);
    if (!silent) addPopup(175, 155, '🥐 Baking Batch!', '#ec4899');
    triggerTutorialStep('pastry_case');
    return true;
  }

  function isCosmeticUnlocked(itemName) {
    const rule = (DATA.creatorOptions.vipUnlocks || {})[itemName];
    if (!rule) return true;
    if (rule.reqShardsEarned && (state.totalShardsEarned || 0) < rule.reqShardsEarned) return false;
    if (rule.reqStarRating && getCafeStarRating() < rule.reqStarRating) return false;
    return true;
  }

  const getBoothLevel = (idx) => (DATA.boothUpgrades[idx] ? state.boothLevels[DATA.boothUpgrades[idx].id] || 0 : 0);
  const getBoothCapacity = (lvl) => (lvl <= 0 ? 0 : lvl === 1 ? 2 : lvl === 2 ? 3 : 4);
  const getBoothOutputMultiplier = (lvl) => (lvl < 4 ? 1.0 : 1 + 0.25 + (lvl - 4) * 0.15);
  const getBoothBonusPct = (lvl) => (lvl < 4 ? 0 : Math.round((0.25 + (lvl - 4) * 0.15) * 100));
  const getLocation = () => BY_ID.locations[state.locationId] || DATA.locations[0];
  const getStrategy = () => BY_ID.strategies[state.strategy] || DATA.strategies[0];
  const getManagerPerk = () => BY_ID.perks[state.managerLook.perk] || DATA.creatorOptions.perks[0];
  const getFeatherMultiplier = () => 1 + (state.feathers || 0) * 0.15;
  const isDrinkAvailableInMenu = (d) => !d.venueId || state.unlockedLocations.includes(d.venueId);

  function getUnlockedBoothCount() {
    let count = 0;
    for (let i = 0; i < 6; i++) if (getBoothLevel(i) > 0) count++;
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

  function getSkyStarlightMult() {
    return sim.skyEvent && sim.skyEvent.id === 'shooting_stars' ? 2.0 + (state.blessings.sky_prism || 0) * 0.2 : 1.0;
  }

  function getSkySerenityMult() {
    return sim.skyEvent && sim.skyEvent.id === 'rainbow_mist' ? 2.0 + (state.blessings.sky_prism || 0) * 0.2 : 1.0;
  }

  function computeRates() {
    let starBase = 0;
    for (let i = 0; i < DATA.machines.length; i++) {
      const m = DATA.machines[i];
      const lvl = state.machines[m.id] || 0;
      if (lvl > 0) starBase += m.baseStarlight * lvl * Math.pow(1.12, lvl - 1);
    }

    let serBase = 1.0;
    for (let i = 0; i < DATA.boothUpgrades.length; i++) {
      const b = DATA.boothUpgrades[i];
      const lvl = state.boothLevels[b.id] || 0;
      if (lvl > 0) serBase += b.baseSerenity * lvl * getBoothOutputMultiplier(lvl);
    }
    for (let i = 0; i < DATA.furniture.length; i++) {
      const f = DATA.furniture[i];
      const lvl = state.furniture[f.id] || 0;
      if (lvl > 0) serBase += f.serenityPerSec * lvl;
    }

    const loc = getLocation();
    const strat = getStrategy();
    const perk = getManagerPerk();
    const sharedMult = getStarRatingMultiplier() * getFeatherMultiplier();
    const drinkObj = BY_ID.drinks[state.featuredDrink] || DATA.drinks[0];
    const drinkLvl = Math.max(1, state.drinks[drinkObj.id] || 1);
    const menuMult = 1 + (drinkLvl - 1) * 0.18 + drinkObj.baseVal / 100;

    return {
      starPerSec: starBase * loc.starlightMult * strat.starMult * perk.starMult * menuMult * sharedMult * getSkyStarlightMult(),
      serPerSec: serBase * loc.serenityMult * strat.serMult * perk.serMult * sharedMult * getSkySerenityMult()
    };
  }

  let cachedRates = { starPerSec: 0, serPerSec: 1 };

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

  function getBulkUpgradePlan(baseCost, costScale, currentLvl, multMode, currency, maxLevel) {
    const maxRem = typeof maxLevel === 'number' ? Math.max(0, maxLevel - currentLvl) : Infinity;
    if (maxRem === 0) return { count: 0, cost: 0, maxed: true, canBuy: false };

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
      return { count: count > 0 ? count : 1, cost: total, maxed: false, canBuy: count >= 1 };
    }

    const targetCount = Math.min(multMode, maxRem);
    let total = 0;
    for (let i = 0; i < targetCount; i++) {
      total += Math.floor(baseCost * Math.pow(costScale, currentLvl + i));
    }
    return { count: targetCount, cost: total, maxed: false, canBuy: targetCount > 0 && currency >= total };
  }

  // ---------------------------------------------------------------------------
  // 5. FLOOR GEOMETRY & MEMOIZED AISLE PATHFINDING
  // ---------------------------------------------------------------------------
  const BAKERY_COUNTER_SPOT = { x: 70, y: 162 };
  const QUEUE_FRONT_Y = 254;
  const QUEUE_SPACING = 60;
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

  const COUNTER_SLOTS = Array.from({ length: 12 }, (_, i) => ({ x: 262 + i * 40, y: 156 }));
  const TIER1_SEATS = [{ x: -31, y: 10 }, { x: 31, y: 10 }];
  const TIER1_CUPS  = [{ x: -10, y: -2 }, { x: 10, y: -2 }];
  const TIER2_SEATS = [{ x: -27, y: -7 }, { x: 27, y: -7 }, { x: 0, y: 34 }];
  const TIER2_CUPS  = [{ x: -13, y: -4 }, { x: 13, y: -4 }, { x: 0, y: 10 }];
  const TIER3_SEATS = [{ x: -24, y: -6 }, { x: 24, y: -6 }, { x: -24, y: 34 }, { x: 24, y: 34 }];
  const TIER3_CUPS  = [{ x: -24, y: -4 }, { x: 24, y: -4 }, { x: -24, y: 11 }, { x: 24, y: 11 }];
  const QUEUE_PARTY_OFFSETS = [{ dx: 0, dy: 0 }, { dx: -15, dy: 12 }, { dx: 15, dy: 12 }, { dx: 0, dy: 23 }];

  const FLOOR_OBSTACLES = [
    { minX: 16, maxX: 232, minY: 168, maxY: 222 },
    ...BOOTH_COORDS.map((b) => ({ minX: b.x - 58, maxX: b.x + 58, minY: b.y - 36, maxY: b.y + 38 }))
  ];

  const AISLE_NODES = [
    { x: 70, y: 162 },
    { x: 112, y: 248 },
    { x: 146, y: 278 },
    { x: 146, y: 418 }
  ];
  [162, 232, 349, 482].forEach((ay) => {
    [146, 246, 372, 558, 742].forEach((ax) => {
      if (!FLOOR_OBSTACLES.some((box) => ax > box.minX && ax < box.maxX && ay > box.minY && ay < box.maxY)) {
        AISLE_NODES.push({ x: ax, y: ay });
      }
    });
  });

  const isPointInBox = (px, py, box) => px > box.minX && px < box.maxX && py > box.minY && py < box.maxY;
  const isPointInsideAnyObstacle = (px, py) => FLOOR_OBSTACLES.some((box) => isPointInBox(px, py, box));

  function sanitizeTargetPoint(tx, ty) {
    for (let i = 0; i < FLOOR_OBSTACLES.length; i++) {
      const box = FLOOR_OBSTACLES[i];
      if (isPointInBox(tx, ty, box)) {
        const dL = Math.abs(tx - (box.minX - 6));
        const dR = Math.abs(box.maxX + 6 - tx);
        const dT = Math.abs(ty - (box.minY - 6));
        const dB = Math.abs(box.maxY + 6 - ty);
        const m = Math.min(dL, dR, dT, dB);
        if (m === dL) return { x: box.minX - 6, y: ty };
        if (m === dR) return { x: box.maxX + 6, y: ty };
        if (m === dT) return { x: tx, y: box.minY - 6 };
        return { x: tx, y: box.maxY + 6 };
      }
    }
    return { x: tx, y: ty };
  }

  function segmentIntersectsBox(x1, y1, x2, y2, box) {
    if (isPointInBox(x1, y1, box) && !isPointInBox(x2, y2, box)) return false;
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

  const segmentIntersectsAnyObstacle = (x1, y1, x2, y2) =>
    FLOOR_OBSTACLES.some((box) => segmentIntersectsBox(x1, y1, x2, y2, box));

  // Memoized path cache to avoid repeated Dijkstra allocations
  const pathCache = new Map();

  function computePathPoints(startX, startY, rawGoalX, rawGoalY) {
    const goal = sanitizeTargetPoint(rawGoalX, rawGoalY);
    if (!segmentIntersectsAnyObstacle(startX, startY, goal.x, goal.y)) {
      return [goal];
    }

    const key = `${Math.round(startX / 4)},${Math.round(startY / 4)}>${Math.round(goal.x / 4)},${Math.round(goal.y / 4)}`;
    const cached = pathCache.get(key);
    if (cached) return cached;

    const nodes = [{ x: startX, y: startY }, ...AISLE_NODES, goal];
    const n = nodes.length;
    const goalIdx = n - 1;
    const dist = new Array(n).fill(Infinity);
    const prev = new Array(n).fill(-1);
    const visited = new Array(n).fill(false);
    dist[0] = 0;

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

    if (prev[goalIdx] === -1) return [goal];

    const rawPath = [];
    for (let curr = goalIdx; curr !== -1; curr = prev[curr]) rawPath.push(nodes[curr]);
    rawPath.reverse();

    const smoothed = [];
    let anchor = 0;
    while (anchor < rawPath.length - 1) {
      let furthest = anchor + 1;
      for (let test = rawPath.length - 1; test > anchor + 1; test--) {
        if (!segmentIntersectsAnyObstacle(rawPath[anchor].x, rawPath[anchor].y, rawPath[test].x, rawPath[test].y)) {
          furthest = test;
          break;
        }
      }
      smoothed.push({ x: rawPath[furthest].x, y: rawPath[furthest].y });
      anchor = furthest;
    }

    if (pathCache.size >= 128) pathCache.clear();
    pathCache.set(key, smoothed);
    return smoothed;
  }

  function getBoothStandPoint(booth, fromX, fromY) {
    const left = { x: booth.x - 66, y: booth.y };
    const right = { x: booth.x + 66, y: booth.y };
    const pathLen = (pts) => {
      let total = 0;
      let cx = fromX;
      let cy = fromY;
      for (let i = 0; i < pts.length; i++) {
        total += Math.hypot(pts[i].x - cx, pts[i].y - cy);
        cx = pts[i].x;
        cy = pts[i].y;
      }
      return total;
    };
    return pathLen(computePathPoints(fromX, fromY, left.x, left.y)) <=
      pathLen(computePathPoints(fromX, fromY, right.x, right.y))
      ? left
      : right;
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
      actor._navWaypoints = computePathPoints(actor.x, actor.y, safeGoal.x, safeGoal.y).slice();
    }

    let rem = speed * dt;
    while (rem > 0 && actor._navWaypoints.length > 0) {
      const wp = actor._navWaypoints[0];
      const dx = wp.x - actor.x;
      const dy = wp.y - actor.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= rem || dist < 1.5) {
        actor.x = wp.x;
        actor.y = wp.y;
        rem -= dist;
        actor._navWaypoints.shift();
      } else {
        actor.x += (dx / dist) * rem;
        actor.y += (dy / dist) * rem;
        rem = 0;
      }
    }

    if (Math.hypot(safeGoal.x - actor.x, safeGoal.y - actor.y) < 3) {
      actor.x = safeGoal.x;
      actor.y = safeGoal.y;
      actor._navWaypoints = [];
      actor._navGoal = null;
      return true;
    }
    return false;
  }

  // ---------------------------------------------------------------------------
  // 6. SIMULATION & BACKGROUND TAB CATCH-UP
  // ---------------------------------------------------------------------------
  const sim = {
    booths: BOOTH_COORDS.map((b) => ({
      ...b,
      status: 'empty',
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
    pendingDrinks: [],
    wisps: [],
    popups: [],
    combo: 1.0,
    comboTimer: 0,
    spawnTimer: 1.2,
    wispTimer: 9.0,
    brewSurgeTimer: 0,
    minaAutoSurgeTimer: 18.0,
    eventCharge: 75,
    nextTriggerMode: 'vip',
    vipPending: false,
    rushTimer: 0,
    rushServedCount: 0,
    skyEvent: null,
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
    staffActors: Object.create(null)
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
    if (document.hidden) return; // Skip popup allocations when tab is hidden
    if (sim.popups.length >= 16) sim.popups.shift();
    sim.popups.push({ x, y, text, color: color || '#f59e0b', life: 1.4 });
  }

  function bumpCombo(x, y) {
    sim.combo = Math.min(3.0, +(sim.combo + (sim.rushTimer > 0 ? 0.4 : 0.2)).toFixed(1));
    sim.comboTimer = 8.0;
    sim.managerActor.hopTimer = 0.45;
    if (sim.combo >= 2.0) advanceQuestProgress('combo', 1);
    if (sim.combo > 1.2) addPopup(x, y - 24, `🔥 Dash x${sim.combo.toFixed(1)}!`, '#ea580c');
  }

  function pickRandomUnlockedDrink() {
    const unlocked = DATA.drinks.filter((d) => isDrinkAvailableInMenu(d) && (state.drinks[d.id] || 0) > 0);
    if (unlocked.length === 0) return DATA.drinks[0];
    if (Math.random() < 0.45 && BY_ID.drinks[state.featuredDrink] && (state.drinks[state.featuredDrink] || 0) > 0) {
      return BY_ID.drinks[state.featuredDrink];
    }
    return unlocked[Math.floor(Math.random() * unlocked.length)];
  }

  // Gradual increase in max queue & party sizes as Café Star Rating (1★–5★) increases
  const STAR_PARTY_WEIGHTS = {
    1: [0.72, 0.28, 0.00, 0.00],
    2: [0.50, 0.36, 0.14, 0.00],
    3: [0.34, 0.36, 0.22, 0.08],
    4: [0.22, 0.32, 0.28, 0.18],
    5: [0.14, 0.26, 0.34, 0.26]
  };

  function getMaxQueueParties() {
    const stars = getCafeStarRating();
    return stars >= 4 ? 4 : stars >= 2 ? 3 : 2;
  }

  function rollPartySize() {
    const maxCap = Math.max(1, Math.min(CFG.maxPartySize || 4, getMaxUnlockedSeatCapacity()));
    if (maxCap === 1) return 1;
    const weights = STAR_PARTY_WEIGHTS[getCafeStarRating()] || STAR_PARTY_WEIGHTS[1];
    let totalW = 0;
    for (let i = 0; i < maxCap; i++) totalW += weights[i];
    let r = Math.random() * totalW;
    for (let i = 0; i < maxCap; i++) {
      r -= weights[i];
      if (r <= 0) return i + 1;
    }
    return maxCap;
  }

  // Base guest arrival interval: gradually increases guest flow as Café Star Rating rises (1★ → 5★)
  function getBaseSpawnInterval() {
    const stars = getCafeStarRating();
    const starBase = [7.6, 6.4, 5.3, 4.3, 3.5][stars - 1] || 7.6;
    const extraBooths = Math.max(0, getUnlockedBoothCount() - 2);
    return Math.max(2.6, starBase - extraBooths * 0.18);
  }

  // Reduce rate of new guests when seating is tight or full to stagger wait times naturally
  function getSeatingSpawnMultiplier() {
    let totalBooths = 0;
    let freeBooths = 0;
    let totalSeats = 0;
    let freeSeats = 0;

    for (let i = 0; i < 6; i++) {
      const lvl = getBoothLevel(i);
      if (lvl <= 0) continue;
      const cap = getBoothCapacity(lvl);
      totalBooths++;
      totalSeats += cap;
      const b = sim.booths[i];
      if (b.status === 'empty' && !b.claimedBy) {
        freeBooths++;
        freeSeats += cap;
      }
    }

    if (totalBooths === 0) return 3.0;
    const queuedParties = sim.queueParties.length;
    const unreservedBooths = freeBooths - queuedParties;

    if (unreservedBooths <= 0) {
      return 2.4 + Math.max(0, queuedParties - freeBooths) * 0.65;
    }
    const freeSeatRatio = freeSeats / Math.max(1, totalSeats);
    if (unreservedBooths === 1 || freeSeatRatio <= 0.35) {
      return 1.65;
    }
    if (freeSeatRatio <= 0.6) {
      return 1.25;
    }
    return 1.0;
  }

  // Stagger guest order delay based on bakery pastry availability so stock has time to build up
  function computePartyOrderDelay(party) {
    const stock = state.pastryStock || 0;
    const needed = party.size || 1;

    if (stock >= needed && stock >= 3) {
      // Plenty of pastries in the case: brief natural menu glance
      return 0.9 + (needed - 1) * 0.25;
    }

    const baseWait =
      stock === 0
        ? 4.6 + (needed - 1) * 0.4
        : 2.6 + Math.max(1, 3 - stock) * 0.85;

    // If the oven is actively baking, align order timing with the incoming batch (capped at 6.4s)
    if (state.ovenBatches > 0) {
      const remBake = Math.max(0, getOvenBakeDuration() - state.ovenTimer);
      return Math.min(6.4, Math.max(baseWait * 0.85, remBake + 0.35));
    }

    return Math.min(6.4, baseWait);
  }

  function createGuestMemberAppearance(seedIdx, isVipLeader) {
    const stars = getCafeStarRating();
    const types = stars >= 3 ? ['guest_cherub', 'guest_starling', 'guest_sprite', 'guest_seraph'] : ['guest_cherub', 'guest_starling', 'guest_sprite'];
    const hairColors = ['#fef08a', '#93c5fd', '#f9a8d4', '#c4b5fd', '#ffffff'];
    const outfitColors = ['#60a5fa', '#a78bfa', '#34d399', '#f472b6', '#fbbf24'];
    const hairStyles = ['Cloud Bun', 'Fluffy Bob', 'Twin Curls', 'Long Waves', 'Short Crop'];
    const skinTones = ['#ffe7d6', '#f7d0b6', '#e0a986', '#b97a56'];

    let archetypeMult = 1.0;
    let headwear = 'None';
    let halo = 'Classic Gold';
    if (isVipLeader) {
      archetypeMult = 2.5;
      headwear = 'Mini Crown';
      halo = 'Astral Prism';
    } else if (stars >= 4 && Math.random() < 0.3) {
      archetypeMult = 1.75;
      headwear = 'Comet Tiara';
      halo = 'Starry Halo';
    } else if (stars >= 3 && Math.random() < 0.35) {
      archetypeMult = 1.35;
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
      drinkId: pickRandomUnlockedDrink().id,
      isVip: !!isVipLeader,
      archetypeMult
    };
  }

  function spawnParty(forceVip) {
    if (sim.queueParties.length >= getMaxQueueParties() || getUnlockedBoothCount() === 0) return;
    const isVip = !!forceVip || sim.vipPending;
    if (isVip) sim.vipPending = false;

    const size = isVip ? Math.min(2, rollPartySize()) : rollPartySize();
    const members = Array.from({ length: size }, (_, i) => createGuestMemberAppearance(i, isVip && i === 0));
    const party = {
      id: `p_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      size,
      isVip,
      members,
      x: ENTRANCE_POS.x,
      y: ENTRANCE_POS.y,
      orderTimer: 0,
      orderDelay: 1.0,
      orderReady: false,
      claimedBy: null
    };
    party.orderDelay = computePartyOrderDelay(party);
    sim.queueParties.push(party);

    if (isVip) addPopup(ENTRANCE_POS.x + 26, ENTRANCE_POS.y - 38, '⭐ VIP Critic Arrived!', '#f59e0b');
  }

  function findAvailableBoothForParty(partySize) {
    let bestBooth = null;
    let bestCap = Infinity;
    for (let i = 0; i < 6; i++) {
      const lvl = getBoothLevel(i);
      const cap = getBoothCapacity(lvl);
      const b = sim.booths[i];
      if (lvl > 0 && b.status === 'empty' && !b.claimedBy && cap >= partySize && cap < bestCap) {
        bestCap = cap;
        bestBooth = b;
      }
    }
    return bestBooth;
  }

  function getServePayout(drinkId, booth) {
    const d = BY_ID.drinks[drinkId] || DATA.drinks[0];
    const dLvl = Math.max(1, state.drinks[d.id] || 1);
    const loc = getLocation();
    const strat = getStrategy();
    const perk = getManagerPerk();
    const boothMult = getBoothOutputMultiplier(booth ? getBoothLevel(booth.id) : 0);

    const minaBonus = (state.staff.mina || 0) >= 10 ? 1.25 : 1.0;
    const pipBonus = (state.staff.pip || 0) >= 5 ? 1.20 : 1.0;
    const aureliaBonus = (state.staff.aurelia || 0) >= 10 ? 1.30 : 1.0;
    const vipMult = booth && booth.hasVip ? 2.2 + (state.blessings.vip_bell || 0) * 0.2 : 1.0;
    const archMult = booth ? booth.archetypeMult || 1.0 : 1.0;
    const pastryMult = booth && booth.pairedPastries > 0 ? 2.0 + (state.blessings.oven_hearth || 0) * 0.25 : 1.0;
    const harpMult = 1 + (state.furniture.harp || 0) * 0.04;
    const commonMult = getStarRatingMultiplier() * getFeatherMultiplier() * boothMult * aureliaBonus * vipMult * archMult * sim.combo;

    return {
      star: d.baseVal * (1 + (dLvl - 1) * 0.25) * loc.starlightMult * strat.starMult * perk.starMult * minaBonus * getSkyStarlightMult() * commonMult,
      ser: (6 + d.baseVal * 0.22) * loc.serenityMult * strat.serMult * perk.serMult * pipBonus * pastryMult * harpMult * getSkySerenityMult() * commonMult
    };
  }

  function spawnCounterDrink(boothId, drinkId) {
    const usedSlots = sim.counterDrinks.map((c) => c.slotIdx);
    let slotIdx = 0;
    while (usedSlots.includes(slotIdx) && slotIdx < COUNTER_SLOTS.length - 1) slotIdx++;
    const slot = COUNTER_SLOTS[slotIdx];
    const stackDepth = usedSlots.filter((idx) => idx === slotIdx).length;
    sim.counterDrinks.push({
      id: `cd_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      boothId,
      drinkId,
      slotIdx,
      x: slot.x - stackDepth * 6,
      y: slot.y - stackDepth * 5,
      claimedBy: null
    });
  }

  function dispatchPartyFromCounterToBooth(party, booth) {
    const paired = Math.min(state.pastryStock, party.size);
    if (paired > 0) {
      state.pastryStock -= paired;
      advanceQuestProgress('pastry', paired);
    }

    booth.status = 'walkingToBooth';
    booth.partySize = party.size;
    booth.seatedCount = 0;
    booth.members = party.members.slice();
    booth.remainingDrinks = party.members.map((m) => m.drinkId);
    booth.deliveredDrinks = [];
    booth.pairedPastries = paired;
    booth.hasVip = !!party.isVip;
    booth.archetypeMult = party.members.reduce((acc, m) => Math.max(acc, m.archetypeMult || 1.0), 1.0);
    booth.claimedBy = null;

    party.members.forEach((member, seatIdx) => {
      // Stagger drink orders slightly per guest so counter slots & prep pace smoothly
      if (seatIdx === 0) {
        spawnCounterDrink(booth.id, member.drinkId);
      } else {
        sim.pendingDrinks.push({
          boothId: booth.id,
          drinkId: member.drinkId,
          delay: seatIdx * 0.65
        });
      }
      const offset = QUEUE_PARTY_OFFSETS[seatIdx] || { dx: 0, dy: 0 };
      sim.walkingGuests.push({
        id: `${party.id}_m${seatIdx}`,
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

  function resetBooth(b) {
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
  }

  function applyDrinkDeliveredToBooth(booth, drinkId) {
    const remIdx = booth.remainingDrinks.indexOf(drinkId);
    if (remIdx !== -1) booth.remainingDrinks.splice(remIdx, 1);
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
        const rushBonus = Math.max(60, cachedRates.starPerSec * 8);
        state.starlight += rushBonus;
        addPopup(booth.x, booth.y - 44, `⚡ RUSH CHEST! +1 💎 +${fmt(rushBonus)} ✨`, '#ea580c');
      }
    }

    if (booth.remainingDrinks.length === 0) {
      booth.status = 'sipping';
      booth.timer = 4.4;
      booth.claimedBy = null;
      if (booth.hasVip) {
        const vipShards = 1 + ((state.staff.pip || 0) >= 15 ? 1 : 0);
        state.shards = (state.shards || 0) + vipShards;
        state.totalShardsEarned = (state.totalShardsEarned || 0) + vipShards;
        addPopup(booth.x, booth.y - 42, `⭐ VIP DELIGHTED! +${vipShards} 💎`, '#f59e0b');
      }
    }
    return pay;
  }

  function enqueueManagerTask(task) {
    const mgr = sim.managerActor;
    if (mgr.queue.length >= CFG.maxManagerQueue) {
      addPopup(mgr.x, mgr.y - 34, 'Queue Full (6/6)!', '#ef4444');
      return false;
    }
    if (mgr.queue.some((q) => q.type === task.type && q.targetId === task.targetId)) return false;
    mgr.queue.push(task);
    return true;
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
    const mx = (evt.clientX - rect.left) * (canvas.width / rect.width);
    const my = (evt.clientY - rect.top) * (canvas.height / rect.height);
    // Generous touch slop when canvas scales down on mobile / cover displays
    const touchPad = rect.width < 620 ? 14 : 0;

    // 1. Golden Feather Wisps
    for (let i = 0; i < sim.wisps.length; i++) {
      const w = sim.wisps[i];
      if (Math.hypot(mx - w.x, my - w.y) <= 28 + touchPad) {
        const safePt = sanitizeTargetPoint(w.x, w.y);
        enqueueManagerTask({ type: 'wisp', targetId: w.id, x: safePt.x, y: safePt.y, label: 'Catch Wisp' });
        return;
      }
    }

    // 2. Glass Pastry Case / Oven
    if (mx >= 118 && mx <= 232 && my >= 162 && my <= 222) {
      queuePastryBatch(false);
      return;
    }

    // 3. Front Party / Register Counter
    const clickedRegister = mx >= 18 && mx <= 118 && my >= 162 && my <= 235;
    if (sim.queueParties.length > 0) {
      const frontParty = sim.queueParties[0];
      if ((Math.abs(mx - frontParty.x) <= 44 + touchPad && Math.abs(my - (frontParty.y + 8)) <= 44 + touchPad) || clickedRegister) {
        if (frontParty.claimedBy && frontParty.claimedBy !== 'manager') {
          addPopup(frontParty.x, frontParty.y - 24, 'Staff Angel taking order!', '#8b5cf6');
          return;
        }
        const booth = findAvailableBoothForParty(frontParty.size);
        if (!booth) {
          const anyEmpty = sim.booths.some((b, idx) => getBoothLevel(idx) > 0 && b.status === 'empty' && !b.claimedBy);
          addPopup(
            frontParty.x + 28,
            frontParty.y - 24,
            anyEmpty ? `Need Tier ${frontParty.size === 3 ? '2+ (3-Seat)' : '3+ (4-Seat)'} Table!` : 'All Tables Full!',
            '#ef4444'
          );
          return;
        }
        frontParty.claimedBy = 'manager';
        booth.claimedBy = 'manager';
        const partyTag = frontParty.isVip ? '⭐ VIP Order' : frontParty.size > 1 ? `Party of ${frontParty.size}` : 'Order';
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

    // 4. Prepared Drinks on Backwall Coasters
    for (let i = 0; i < sim.counterDrinks.length; i++) {
      const cd = sim.counterDrinks[i];
      if (Math.hypot(mx - cd.x, my - cd.y) <= 22 + touchPad) {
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

    // 5. Seating Spots (#1 - #6)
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
          if (mgr.hands.some((h) => h.kind === 'drink' && h.boothId === b.id)) {
            enqueueManagerTask({ type: 'deliver_only', targetId: b.id, x: stand.x, y: stand.y, label: `Deliver #${b.num}` });
            return;
          }
          const cd = sim.counterDrinks.find((c) => c.boothId === b.id && !c.claimedBy);
          if (cd) {
            cd.claimedBy = 'manager';
            enqueueManagerTask({ type: 'pickup_deliver', targetId: cd.id, boothId: b.id, x: cd.x, y: cd.y + 8, label: `Serve #${b.num}` });
          } else {
            const staffCarrying = Object.values(sim.staffActors).some((a) => a.hands.some((h) => h.kind === 'drink' && h.boothId === b.id));
            const mgrQueued = mgr.queue.some((q) => q.boothId === b.id || q.targetId === b.id);
            addPopup(b.x, b.y - 28, mgrQueued ? 'Already in Manager Queue!' : staffCarrying ? 'Staff Angel on the way!' : 'Preparing order...', staffCarrying ? '#8b5cf6' : '#d97706');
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

    // 6. Backwall Coffee Machines (+25% Brew Surge)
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

  function updateManagerActor(dt) {
    const mgr = sim.managerActor;
    if (mgr.hopTimer > 0) mgr.hopTimer = Math.max(0, mgr.hopTimer - dt);

    const speed = 245 * getManagerPerk().speedMult * getStrategy().speedMult * (1 + (state.gear.slippers || 0) * 0.12);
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
        const bonusStar = Math.max(15, cachedRates.starPerSec * 8);
        const bonusSer = Math.max(10, cachedRates.serPerSec * 6);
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
        const icons = party.members.map((m) => (BY_ID.drinks[m.drinkId] || DATA.drinks[0]).icon).join('');
        const paired = dispatchPartyFromCounterToBooth(party, booth);
        bumpCombo(70, 210);
        const pastryNote = paired > 0 ? `+${paired}🥐` : '';
        addPopup(104, 195, party.size > 1 ? `Party ${party.size} (${icons}${pastryNote}) → #${booth.num}` : `${icons}${pastryNote} → #${booth.num}`, '#8b5cf6');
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
        if (mgr.hands.length < 2 && mgr.queue.length > 1 && mgr.queue[1].type === 'pickup_deliver' && mgr.queue[1].boothId === booth.id) {
          [mgr.queue[0], mgr.queue[1]] = [mgr.queue[1], mgr.queue[0]];
        }
      }
      return;
    }

    if (task.type === 'deliver_only') {
      const booth = sim.booths[task.targetId];
      if (!booth || (booth.status !== 'waitingDrink' && booth.status !== 'walkingToBooth') || !mgr.hands.some((h) => h.kind === 'drink' && h.boothId === task.targetId)) {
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
        const tip =
          (8 + cachedRates.serPerSec * 0.45) *
          (1 + Math.max(0, (booth.partySize || 1) - 1) * 0.45) *
          getBoothOutputMultiplier(getBoothLevel(booth.id)) *
          (1 + (state.furniture.dishtub || 0) * 0.15) *
          sim.combo;
        resetBooth(booth);
        mgr.hands.push({ kind: 'dishes', boothId: booth.id });
        state.serenity += tip;
        advanceQuestProgress('bus', 1);
        bumpCombo(booth.x, booth.y);
        addPopup(booth.x, booth.y - 24, `Cleared! +${fmt(tip)} 💖`, '#ec4899');
        mgr.queue.shift();
      }
      return;
    }

    if (task.type === 'brew_surge' && moveAroundTables(mgr, task.x, task.y, speed, dt)) {
      sim.brewSurgeTimer = 8.0;
      bumpCombo(task.x, task.y - 20);
      addPopup(task.x, task.y - 28, '⚡ +25% Brew Surge!', '#f59e0b');
      mgr.queue.shift();
    }
  }

  const ROLE_PRIORITIES = {
    greeter: ['counter_order', 'deliver', 'bus'],
    runner:  ['deliver', 'counter_order', 'bus'],
    busser:  ['bus', 'deliver', 'counter_order'],
    all:     ['deliver', 'counter_order', 'bus']
  };

  function updateStaffActors(dt) {
    const slipperMult = 1 + (state.gear.slippers || 0) * 0.12;
    const strat = getStrategy();
    const aureliaTeamSpeed = (state.staff.aurelia || 0) >= 5 ? 1.15 : 1.0;

    for (let sIdx = 0; sIdx < DATA.staff.length; sIdx++) {
      const s = DATA.staff[sIdx];
      const lvl = state.staff[s.id] || 0;
      const actor = sim.staffActors[s.id];
      if (lvl <= 0 || !actor) continue;

      const role = (state.staffLook[s.id] && state.staffLook[s.id].role) || 'all';
      const soraSpeedMult = s.id === 'sora' && lvl >= 5 ? 1.25 : 1.0;
      const speed = (s.speed + (lvl - 1) * 14) * slipperMult * strat.speedMult * aureliaTeamSpeed * soraSpeedMult;

      const maxDishes = s.id === 'sora' && lvl >= 10 ? 2 : 1;
      const dishCount = actor.hands.filter((h) => h.kind === 'dishes').length;
      const anyDirtyLeft = sim.booths.some((x, idx) => getBoothLevel(idx) > 0 && x.status === 'dirty' && !x.claimedBy);

      if (dishCount >= maxDishes || (dishCount > 0 && !anyDirtyLeft && !actor.task)) {
        if (moveAroundTables(actor, DISHTUB_POS.x - 32, DISHTUB_POS.y + 6, speed, dt)) {
          actor.hands = actor.hands.filter((h) => h.kind !== 'dishes');
        }
        continue;
      }

      const heldDrinks = actor.hands.filter((h) => h.kind === 'drink');
      if (heldDrinks.length > 0 && (!actor.task || actor.task.type !== 'deliver')) {
        const targetBoothId = heldDrinks[0].boothId;
        const booth = sim.booths[targetBoothId];
        if (!booth || (booth.status !== 'waitingDrink' && booth.status !== 'walkingToBooth')) {
          actor.hands = actor.hands.filter((h) => h.kind !== 'drink');
          continue;
        }
        const stand = getBoothStandPoint(booth, actor.x, actor.y);
        if (moveAroundTables(actor, stand.x, stand.y, speed, dt)) {
          if (booth.status === 'walkingToBooth') continue;
          let totalStar = 0;
          for (let i = actor.hands.length - 1; i >= 0; i--) {
            const h = actor.hands[i];
            if (h.kind === 'drink' && h.boothId === targetBoothId) {
              actor.hands.splice(i, 1);
              totalStar += applyDrinkDeliveredToBooth(booth, h.drinkId).star;
            }
          }
          addPopup(booth.x, booth.y - 22, `+${fmt(totalStar)} ✨`, '#f59e0b');
        }
        continue;
      }

      if (!actor.task) {
        const ops = ROLE_PRIORITIES[role] || ROLE_PRIORITIES.all;
        for (let o = 0; o < ops.length; o++) {
          const op = ops[o];
          if (op === 'deliver') {
            const cd = sim.counterDrinks.find((c) => !c.claimedBy);
            if (cd) {
              cd.claimedBy = s.id;
              actor.task = { type: 'deliver', cdId: cd.id, boothId: cd.boothId };
              break;
            }
          } else if (op === 'counter_order') {
            const p = sim.queueParties.length > 0 && !sim.queueParties[0].claimedBy ? sim.queueParties[0] : null;
            const b = p && p.orderReady ? findAvailableBoothForParty(p.size) : null;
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
              actor.task = { type: 'bus', boothId: b.id, stand: getBoothStandPoint(b, actor.x, actor.y) };
              break;
            }
          }
        }
      }

      if (!actor.task) {
        moveAroundTables(actor, 275 + sIdx * 110, 162, speed * 0.5, dt);
        continue;
      }

      const t = actor.task;
      if (t.type === 'counter_order') {
        const pIdx = sim.queueParties.findIndex((p) => p.id === t.partyId);
        const b = sim.booths[t.boothId];
        if (pIdx === -1 || !b || b.status !== 'empty') {
          if (b && b.claimedBy === s.id) b.claimedBy = null;
          actor.task = null;
          continue;
        }
        if (moveAroundTables(actor, BAKERY_COUNTER_SPOT.x + 26, BAKERY_COUNTER_SPOT.y, speed, dt)) {
          dispatchPartyFromCounterToBooth(sim.queueParties.splice(pIdx, 1)[0], b);
          actor.task = null;
        }
      } else if (t.type === 'deliver') {
        const cdIdx = sim.counterDrinks.findIndex((c) => c.id === t.cdId);
        if (cdIdx === -1) {
          actor.task = null;
          continue;
        }
        const cd = sim.counterDrinks[cdIdx];
        if (moveAroundTables(actor, cd.x, cd.y + 8, speed, dt)) {
          sim.counterDrinks.splice(cdIdx, 1);
          actor.hands.push({ kind: 'drink', boothId: cd.boothId, drinkId: cd.drinkId });
          actor.task = null;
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
          continue;
        }
        if (moveAroundTables(actor, t.stand.x, t.stand.y, speed, dt)) {
          const tip =
            (6 + cachedRates.serPerSec * 0.35) *
            (1 + Math.max(0, (b.partySize || 1) - 1) * 0.45) *
            getBoothOutputMultiplier(getBoothLevel(b.id)) *
            (1 + (state.furniture.dishtub || 0) * 0.15);
          resetBooth(b);
          state.serenity += tip;
          advanceQuestProgress('bus', 1);
          if (s.id === 'sora' && lvl >= 15) {
            addPopup(b.x, b.y - 20, '✨ Instant Polish!', '#8b5cf6');
          } else {
            actor.hands.push({ kind: 'dishes', boothId: b.id });
          }
          actor.task = null;
        }
      }
    }
  }

  // Catch up elapsed wall-clock seconds when browser suspends a background tab
  function applyBackgroundElapsed(elapsedSec) {
    const capped = Math.min(CFG.maxOfflineSeconds, elapsedSec);
    if (capped <= 0) return;

    cachedRates = computeRates();
    state.starlight += cachedRates.starPerSec * capped;
    state.serenity += cachedRates.serPerSec * capped;
    sim.eventCharge = Math.min(100, sim.eventCharge + capped * 1.65);

    const hiredCount = DATA.staff.reduce((n, s) => n + ((state.staff[s.id] || 0) > 0 ? 1 : 0), 0);
    if (hiredCount > 0) {
      const estServed = Math.floor((capped / 12) * Math.min(1, hiredCount * 0.35));
      if (estServed > 0) {
        state.totalServed += estServed;
        advanceQuestProgress('serve', estServed);
      }
      if ((state.staff.pip || 0) >= 10) {
        state.pastryStock = Math.min(getPastryCaseCapacity(), state.pastryStock + Math.floor(capped / getOvenBakeDuration()));
      }
    }

    if (state.ovenBatches > 0) {
      const bakeDur = getOvenBakeDuration();
      const totalOvenTime = state.ovenTimer + capped;
      const done = Math.min(state.ovenBatches, Math.floor(totalOvenTime / bakeDur));
      if (done > 0) {
        state.ovenBatches -= done;
        state.pastryStock = Math.min(getPastryCaseCapacity(), state.pastryStock + done * (CFG.pastryBatchYield || 3));
      }
      state.ovenTimer = state.ovenBatches > 0 ? totalOvenTime % bakeDur : 0;
    }
  }

  function stepSimulation(dt) {
    cachedRates = computeRates();
    const surgeMult = sim.brewSurgeTimer > 0 ? 1.25 : 1.0;
    if (sim.brewSurgeTimer > 0) sim.brewSurgeTimer = Math.max(0, sim.brewSurgeTimer - dt);

    state.starlight += cachedRates.starPerSec * surgeMult * dt;
    state.serenity += cachedRates.serPerSec * dt;

    // 1. Bakery Oven + Pip Lv.10 Auto-Bake (builds stock up to 75% of pastry case capacity)
    const maxPastries = getPastryCaseCapacity();
    const pipStockGoal = Math.max(4, Math.floor(maxPastries * 0.75));
    if ((state.staff.pip || 0) >= 10 && state.pastryStock < pipStockGoal && state.ovenBatches === 0) {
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
      sim.eventCharge = Math.min(100, sim.eventCharge + dt * 1.65);
    }

    // 4. Benign Sky Events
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
        sim.skyEvent = Object.assign({}, chosen, { timer: 28 + (state.blessings.sky_prism || 0) * 10 });
        addPopup(420, 125, `${chosen.name}!`, '#7c3aed');
      }
    }

    if (sim.comboTimer > 0) {
      sim.comboTimer -= dt;
      if (sim.comboTimer <= 0) sim.combo = 1.0;
    }

    // 5. Party Spawns (scales gradually with Star Rating & slows when seating is scarce)
    sim.spawnTimer -= dt;
    if (sim.spawnTimer <= 0) {
      spawnParty(false);
      const rushMult = sim.rushTimer > 0 ? 0.48 : 1.0;
      sim.spawnTimer = getBaseSpawnInterval() * getSeatingSpawnMultiplier() * rushMult;
    }

    for (let idx = 0; idx < sim.queueParties.length; idx++) {
      const p = sim.queueParties[idx];
      const targetY = QUEUE_FRONT_Y + idx * QUEUE_SPACING;
      p.y = p.y > targetY ? Math.max(targetY, p.y - 140 * dt) : Math.min(targetY, p.y + 140 * dt);

      // Front party staggers order readiness based on bakery pastry stock availability
      if (idx === 0 && Math.abs(p.y - QUEUE_FRONT_Y) < 16 && !p.orderReady) {
        p.orderTimer += dt;
        p.orderDelay = computePartyOrderDelay(p);
        if (p.orderTimer >= p.orderDelay) {
          p.orderReady = true;
        }
      }
    }

    // Release staggered drink orders onto backwall coasters
    for (let i = sim.pendingDrinks.length - 1; i >= 0; i--) {
      const pd = sim.pendingDrinks[i];
      pd.delay -= dt;
      if (pd.delay <= 0) {
        const booth = sim.booths[pd.boothId];
        if (booth && (booth.status === 'walkingToBooth' || booth.status === 'waitingDrink')) {
          spawnCounterDrink(pd.boothId, pd.drinkId);
        }
        sim.pendingDrinks.splice(i, 1);
      }
    }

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

    // 6. Golden Feather Wisps
    sim.wispTimer -= dt;
    if (sim.wispTimer <= 0 && sim.wisps.length < 2) {
      const spot = AISLE_NODES[Math.floor(Math.random() * Math.min(12, AISLE_NODES.length))];
      sim.wisps.push({
        id: `w_${Date.now()}`,
        x: spot.x + (Math.random() - 0.5) * 14,
        y: spot.y + (Math.random() - 0.5) * 10,
        vx: (Math.random() - 0.5) * 24,
        vy: (Math.random() - 0.5) * 16,
        life: 14
      });
      sim.wispTimer = sim.skyEvent && sim.skyEvent.id === 'sunbeam' ? 8 + Math.random() * 4 : 16 + Math.random() * 8;
    }

    for (let i = sim.wisps.length - 1; i >= 0; i--) {
      const w = sim.wisps[i];
      const nx = Math.min(790, Math.max(150, w.x + w.vx * dt));
      const ny = Math.min(490, Math.max(232, w.y + w.vy * dt));
      if (isPointInsideAnyObstacle(nx, ny)) {
        w.vx = -w.vx;
        w.vy = -w.vy;
      } else {
        w.x = nx;
        w.y = ny;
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
    evaluateContextualTutorials();
  }

  // ---------------------------------------------------------------------------
  // 7. RENDERER & UI STATE REFERENCES (INITIALIZED INSIDE startGame)
  // ---------------------------------------------------------------------------
  let canvas = null;
  let renderer = null;
  let previewCanvas = null;
  let pCtx = null;
  let hudEls = {};
  const hudCache = Object.create(null);

  function renderCafe() {
    if (!renderer) return;
    renderer.renderScene(state, sim, {
      loc: getLocation(),
      drinksById: BY_ID.drinks,
      bakeDur: getOvenBakeDuration(),
      pastryCap: getPastryCaseCapacity(),
      getBoothLevel,
      getBoothBonusPct
    });
  }


  // ---------------------------------------------------------------------------
  // 7B. FIRST-INSTANCE CONTEXTUAL TUTORIAL & HELP MODAL
  // ---------------------------------------------------------------------------
  const TUTORIAL_STEPS = {
    welcome: {
      title: 'Seat Your First Guests',
      body: 'Click a party at the bakery counter (or register) once their order is ready to assign them to an open table.'
    },
    pastry_case: {
      title: 'Bakery Oven & Pastry Pairing',
      body: 'Click the glass pastry case (🥐) or Menu tab to bake batches. Paired orders earn 2× 💖 Serenity!'
    },
    counter_drinks: {
      title: 'Deliver Drinks from Backwall Coasters',
      body: 'Click prepared drinks on the backwall counter (up to 2 at a time) and deliver them to the matching table.'
    },
    dirty_table: {
      title: 'Bus Dirty Tables',
      body: 'After guests finish sipping, click 🍽️✨ tables to clear them and earn Serenity tips.'
    },
    staff_angels: {
      title: 'Staff Angels Unlocked',
      body: 'You can now afford a Staff Angel! Open the 👼 Staff tab to hire helpers and unlock Lv.5/10/15 automation.'
    },
    event_gauge: {
      title: 'VIP Critics & Rush Waves Ready',
      body: 'The HUD event pill is at 100%! Click it to invite a VIP Critic (💎 Shards) or start a 25s Rush.'
    },
    venues_ascend: {
      title: 'New Venues & Ascension Available',
      body: 'Check the 🏰 Locations tab to expand into new venues with exclusive recipes, Blessings, and Ascension.'
    }
  };
  const TUTORIAL_ORDER = Object.keys(TUTORIAL_STEPS);
  const TUTORIAL_GLOBAL_KEY = 'cloudNineCafe_tutorial_done_v1';

  const tutorialSim = {
    queue: [],
    active: null,
    shownCount: 0
  };

  function isFirstInstanceTutorialAllowed() {
    if (state.tutorialSkipped) return false;
    if (safeStorage.get(TUTORIAL_GLOBAL_KEY) === '1') return false;
    return true;
  }

  function markTutorialFinished() {
    state.tutorialSkipped = true;
    tutorialSim.queue = [];
    tutorialSim.active = null;
    safeStorage.set(TUTORIAL_GLOBAL_KEY, '1');
    saveGame();
    renderTutorialBanner();
  }

  function triggerTutorialStep(stepId) {
    if (!TUTORIAL_STEPS[stepId]) return;
    if (!isFirstInstanceTutorialAllowed()) return;
    if (state.tutorialSeen && state.tutorialSeen[stepId]) return;
    if (tutorialSim.active && tutorialSim.active.id === stepId) return;
    if (tutorialSim.queue.some((s) => s.id === stepId)) return;

    state.tutorialSeen[stepId] = true;
    tutorialSim.queue.push({ id: stepId, ...TUTORIAL_STEPS[stepId] });
    if (!tutorialSim.active) {
      tutorialSim.active = tutorialSim.queue.shift();
      tutorialSim.shownCount += 1;
    }
    saveGame();
    renderTutorialBanner();
  }

  function evaluateContextualTutorials() {
    if (!isFirstInstanceTutorialAllowed()) return;
    if (!state.tutorialSeen.welcome) {
      triggerTutorialStep('welcome');
    }
    if (sim.counterDrinks.length > 0 && !state.tutorialSeen.counter_drinks) {
      triggerTutorialStep('counter_drinks');
    }
    if (sim.booths.some((b) => b.status === 'dirty') && !state.tutorialSeen.dirty_table) {
      triggerTutorialStep('dirty_table');
    }
    if (state.starlight >= 50 && !state.tutorialSeen.staff_angels) {
      triggerTutorialStep('staff_angels');
    }
    if (sim.eventCharge >= 100 && !state.tutorialSeen.event_gauge) {
      triggerTutorialStep('event_gauge');
    }
    if (state.serenity >= 1200 && !state.tutorialSeen.venues_ascend) {
      triggerTutorialStep('venues_ascend');
    }
  }

  function renderTutorialBanner() {
    const banner = document.getElementById('tutorialBanner');
    if (!banner) return;
    if (!tutorialSim.active || !isFirstInstanceTutorialAllowed()) {
      banner.classList.add('hidden');
      return;
    }
    banner.classList.remove('hidden');
    const badge = document.getElementById('tutorialStepBadge');
    const title = document.getElementById('tutorialTitle');
    const body = document.getElementById('tutorialBody');
    const total = Math.max(tutorialSim.shownCount, Object.keys(state.tutorialSeen || {}).length);
    if (badge) badge.textContent = `Tip ${tutorialSim.shownCount}/${Math.max(total, TUTORIAL_ORDER.length)}`;
    if (title) title.textContent = tutorialSim.active.title;
    if (body) body.textContent = tutorialSim.active.body;
  }

  function openHelpModal() {
    const modal = document.getElementById('helpModal');
    if (modal) modal.classList.remove('hidden');
  }

  function closeHelpModal() {
    const modal = document.getElementById('helpModal');
    if (modal) modal.classList.add('hidden');
  }

  // ---------------------------------------------------------------------------
  // 8. COMPACT SHIFT QUEST STRIP, BULK MULTIPLIER & 5-TAB UI (WITH HTML DIFFING)
  // ---------------------------------------------------------------------------
  let activeTab = 'machines';
  let furnitureFilter = 'all';
  let questsExpanded = false;
  let buyMultiplier = 1;
  const MULT_OPTIONS = [1, 2, 5, 10, 25, 'max'];

  let lastMultHtml = '';
  let lastQuestHtml = '';
  let lastTabHtml = '';

  const isBoothSpotAvailable = (idx) => idx <= 1 || getBoothLevel(idx - 1) > 0;

  function getTabMinNextCost() {
    if (activeTab === 'machines') {
      let minC = Infinity;
      DATA.machines.forEach((m, idx) => {
        if (idx === 0 || (state.machines[DATA.machines[idx - 1].id] || 0) > 0) {
          minC = Math.min(minC, Math.floor(m.baseCost * Math.pow(m.costScale, state.machines[m.id] || 0)));
        }
      });
      return { currency: state.starlight, minCost: isFinite(minC) ? minC : 15 };
    }
    if (activeTab === 'furniture') {
      let minC = Infinity;
      DATA.boothUpgrades.forEach((b) => {
        if (isBoothSpotAvailable(b.boothIdx)) minC = Math.min(minC, Math.floor(b.baseCost * Math.pow(b.costScale, state.boothLevels[b.id] || 0)));
      });
      DATA.furniture.forEach((f) => {
        const lvl = state.furniture[f.id] || 0;
        if (lvl < f.maxLevel) minC = Math.min(minC, Math.floor(f.baseCost * Math.pow(f.costScale, lvl)));
      });
      return { currency: state.serenity, minCost: isFinite(minC) ? minC : 45 };
    }
    if (activeTab === 'staff') {
      const minC = DATA.staff.reduce((m, s) => Math.min(m, Math.floor(s.baseCost * Math.pow(s.costScale, state.staff[s.id] || 0))), Infinity);
      return { currency: state.starlight, minCost: isFinite(minC) ? minC : 50 };
    }
    if (activeTab === 'locations') {
      let minC = Infinity;
      DATA.shardBlessings.forEach((bl) => {
        const lvl = state.blessings[bl.id] || 0;
        if (lvl < bl.maxLevel) minC = Math.min(minC, Math.floor(bl.baseCost * Math.pow(bl.costScale, lvl)));
      });
      return { currency: state.shards || 0, minCost: isFinite(minC) ? minC : 2 };
    }
    let minC = Infinity;
    DATA.drinks.forEach((d, idx) => {
      const prevOk = idx === 0 || (state.drinks[DATA.drinks[idx - 1].id] || 0) > 0;
      if (isDrinkAvailableInMenu(d) && prevOk) {
        const lvl = state.drinks[d.id] || 0;
        minC = Math.min(minC, lvl === 0 ? d.unlockCost : Math.floor(d.upgradeCost * Math.pow(1.48, lvl - 1)));
      }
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
      const affordable = currency >= minCost * (opt === 'max' ? 1 : opt);
      return `<button class="mult-pill ${isActive ? 'active' : ''} ${!affordable ? 'unaffordable' : ''}" data-mult="${opt}">${label}</button>`;
    }).join('');

    const html = `
      <button class="btn-mult-cycle" id="btnCycleMult" title="Click to cycle upgrade multiplier (1x, 2x, 5x, 10x, 25x, Max)">
        ⚡ Upgrade: <strong>${curLabel}</strong>
      </button>
      <div class="mult-pills">${pillsHtml}</div>`;
    if (html !== lastMultHtml) {
      bar.innerHTML = html;
      lastMultHtml = html;
    }
  }

  function formatQuestReward(q) {
    return q.rewardType === 'shard' ? '+1 💎' : q.rewardType === 'serenity' ? `+${fmt(q.reward)} 💖` : `+${fmt(q.reward)} ✨`;
  }

  function renderQuestStrip() {
    const strip = document.getElementById('questStrip');
    if (!strip || !state.quests) return;
    const claimableIdx = state.quests.findIndex((q) => q.progress >= q.target);
    const featuredIdx = claimableIdx !== -1 ? claimableIdx : 0;
    const fq = state.quests[featuredIdx];
    const ready = fq.progress >= fq.target;
    const rLab = formatQuestReward(fq);

    let html = `
      <div class="quest-row-main">
        <span class="quest-text">📋 ${fq.label} (${fq.progress}/${fq.target}) • <strong>${rLab}</strong></span>
        <div class="quest-actions">
          ${ready ? `<button class="btn-quest-claim" data-qaction="claim" data-qidx="${featuredIdx}">Claim ${rLab}!</button>` : ''}
          <button class="btn-quest-toggle" data-qaction="toggle">${questsExpanded ? 'Hide ▲' : 'All (3) ▾'}</button>
        </div>
      </div>`;

    if (questsExpanded) {
      html += `<div class="quest-drawer">` + state.quests.map((q, idx) => {
        const qReady = q.progress >= q.target;
        const subLab = formatQuestReward(q);
        return `
          <div class="quest-sub-item">
            <span>${qReady ? '✅' : '▫️'} ${q.label} <strong>(${q.progress}/${q.target})</strong></span>
            ${qReady ? `<button class="btn-quest-claim" data-qaction="claim" data-qidx="${idx}">Claim ${subLab}</button>` : `<span>${subLab}</span>`}
          </div>`;
      }).join('') + `</div>`;
    }

    if (html !== lastQuestHtml) {
      strip.innerHTML = html;
      lastQuestHtml = html;
    }
  }

  function formatBoothButton(lvl, plan, spotAvailable, num) {
    if (!spotAvailable) return { badge: 'Locked', desc: `Requires Spot #${num - 1}`, btn: `🔒 Req. Spot #${num - 1}` };
    const targetLvl = lvl + plan.count;
    const multi = plan.count > 1;
    if (lvl === 0) return { badge: 'New', desc: '2-Seat Round Table', btn: multi ? `Build ${plan.count}x (T${targetLvl}) • ${fmt(plan.cost)} 💖` : `Build T1 • ${fmt(plan.cost)} 💖` };
    if (lvl === 1) return { badge: 'T1 • 2🪑', desc: 'Round Bistro Table', btn: multi ? `Upgrade ${plan.count}x (T${targetLvl}) • ${fmt(plan.cost)} 💖` : `T2 (3🪑) • ${fmt(plan.cost)} 💖` };
    if (lvl === 2) return { badge: 'T2 • 3🪑', desc: 'Clover 3-Seat Table', btn: multi ? `Upgrade ${plan.count}x (T${targetLvl}) • ${fmt(plan.cost)} 💖` : `T3 (4🪑) • ${fmt(plan.cost)} 💖` };
    if (lvl === 3) return { badge: 'T3 • 4🪑', desc: 'Velvet 4-Seat Booth', btn: multi ? `Upgrade ${plan.count}x (T${targetLvl}) • ${fmt(plan.cost)} 💖` : `T4 (+25%) • ${fmt(plan.cost)} 💖` };
    return {
      badge: `T${lvl} • +${getBoothBonusPct(lvl)}%`,
      desc: 'Gilded 4-Seat Booth',
      btn: `T${targetLvl} (+${getBoothBonusPct(targetLvl)}%) • ${fmt(plan.cost)} 💖`
    };
  }

  function buildActiveTabHtml() {
    if (activeTab === 'machines') {
      return (
        `<div class="section-intro"><span>⚙️ Upgrade backwall coffee machines to boost <strong>✨ Starlight/s</strong>.</span></div>` +
        DATA.machines.map((m, idx) => {
          const lvl = state.machines[m.id] || 0;
          const prevOk = idx === 0 || (state.machines[DATA.machines[idx - 1].id] || 0) > 0;
          const plan = getBulkUpgradePlan(m.baseCost, m.costScale, lvl, buyMultiplier, state.starlight, null);
          const canBuy = prevOk && plan.canBuy;
          const multTag = plan.count > 1 ? ` ${plan.count}x` : '';
          const deltaStar =
            m.baseStarlight * (lvl + plan.count) * Math.pow(1.12, lvl + plan.count - 1) -
            (lvl > 0 ? m.baseStarlight * lvl * Math.pow(1.12, lvl - 1) : 0);
          const btnLabel = !prevOk
            ? `🔒 Req. ${DATA.machines[idx - 1].name.split(' ')[0]}`
            : `${lvl === 0 ? 'Unlock' : 'Upgrade'}${multTag} • ${fmt(plan.cost)} ✨`;

          return `
            <div class="item-card ${!prevOk ? 'unavailable locked' : !canBuy ? 'unavailable' : 'available'}">
              <div class="item-info">
                <div class="item-icon">${m.icon}</div>
                <div>
                  <div class="item-title">${m.name} <span class="lvl-tag">${lvl > 0 ? 'Lv.' + lvl : 'Locked'}</span></div>
                  <div class="item-desc">${m.desc}</div>
                  <div class="item-stat">+${fmt(deltaStar)} base ✨/s (${plan.count}x)</div>
                </div>
              </div>
              <div class="item-actions">
                <button class="btn-buy" data-action="buy-machine" data-id="${m.id}" ${canBuy ? '' : 'disabled'}>${btnLabel}</button>
              </div>
            </div>`;
        }).join('')
      );
    }

    if (activeTab === 'furniture') {
      let totalSeats = 0;
      let activeSpots = 0;
      for (let i = 0; i < 6; i++) {
        const lvl = getBoothLevel(i);
        if (lvl > 0) {
          activeSpots++;
          totalSeats += getBoothCapacity(lvl);
        }
      }

      const filterBar = `
        <div class="subfilter-bar">
          <span class="subfilter-stats">🪑 ${totalSeats}/24 Seats • ${activeSpots}/6 Spots</span>
          <div class="subfilter-pills">
            <button class="filter-pill ${furnitureFilter === 'all' ? 'active' : ''}" data-action="set-furn-filter" data-id="all">All</button>
            <button class="filter-pill ${furnitureFilter === 'seating' ? 'active' : ''}" data-action="set-furn-filter" data-id="seating">Seating (6)</button>
            <button class="filter-pill ${furnitureFilter === 'decor' ? 'active' : ''}" data-action="set-furn-filter" data-id="decor">Décor (${DATA.furniture.length})</button>
          </div>
        </div>`;

      const boothTiles = DATA.boothUpgrades.map((b) => {
        const lvl = state.boothLevels[b.id] || 0;
        const spotOk = isBoothSpotAvailable(b.boothIdx);
        const plan = getBulkUpgradePlan(b.baseCost, b.costScale, lvl, buyMultiplier, state.serenity, null);
        const canBuy = spotOk && plan.canBuy;
        const icon = lvl <= 0 ? '⬜' : lvl === 1 ? '🪑' : lvl === 2 ? '🍀' : lvl === 3 ? '🛋️' : '👑';
        const serYield = lvl > 0 ? b.baseSerenity * lvl * getBoothOutputMultiplier(lvl) : b.baseSerenity;
        const ui = formatBoothButton(lvl, plan, spotOk, b.num);
        const dots = [1, 2, 3, 4].map((step) => `<span class="tier-dot ${lvl >= step ? 'filled' : ''} ${step === 4 && lvl >= 4 ? 'gold' : ''}"></span>`).join('');

        return `
          <div class="seat-tile ${!spotOk ? 'unavailable locked' : !canBuy ? 'unavailable' : 'available'} ${lvl >= 4 ? 'tier4-plus' : ''}">
            <div class="seat-tile-top"><span class="seat-num">Spot #${b.num}</span><span class="lvl-tag">${ui.badge}</span></div>
            <div class="seat-mid">
              <div class="seat-icon">${icon}</div>
              <div class="seat-meta">
                <div class="seat-tier-name">${ui.desc}</div>
                <div class="seat-yield">+${fmt(serYield)} 💖/s</div>
                <div class="tier-dots" title="Tier 1 → Tier 2 → Tier 3 → Tier 4+">${dots}</div>
              </div>
            </div>
            <button class="btn-buy serenity-cost" data-action="upgrade-booth" data-id="${b.id}" ${canBuy ? '' : 'disabled'}>${ui.btn}</button>
          </div>`;
      }).join('');

      const decorCards = DATA.furniture.map((f) => {
        const lvl = state.furniture[f.id] || 0;
        const plan = getBulkUpgradePlan(f.baseCost, f.costScale, lvl, buyMultiplier, state.serenity, f.maxLevel);
        const multTag = plan.count > 1 ? ` ${plan.count}x` : '';
        const extraInfo = f.id === 'podium' ? ` • Bake: ${getOvenBakeDuration().toFixed(2)}s${plan.maxed ? ' (MAX)' : ''}` : '';
        return `
          <div class="item-card ${plan.maxed || !plan.canBuy ? 'unavailable' : 'available'}">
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
      }).join('');

      let html = filterBar;
      if (furnitureFilter === 'all' || furnitureFilter === 'seating') {
        html += `<div class="subsection-label"><span>Seating Floor Plan</span><span>T1 (2🪑) → T2 (3🪑) → T3 (4🪑) → T4+ (+%)</span></div><div class="seating-grid">${boothTiles}</div>`;
      }
      if (furnitureFilter === 'all' || furnitureFilter === 'decor') {
        html += `<div class="subsection-label"><span>Café Décor &amp; Stations</span><span>Passive 💖 &amp; Oven Speed</span></div>${decorCards}`;
      }
      return html;
    }

    if (activeTab === 'staff') {
      const staffCards = DATA.staff.map((s) => {
        const lvl = state.staff[s.id] || 0;
        const look = state.staffLook[s.id] || {};
        const plan = getBulkUpgradePlan(s.baseCost, s.costScale, lvl, buyMultiplier, state.starlight, null);
        const roleObj = DATA.creatorOptions.roles.find((r) => r.id === (look.role || 'all'));
        const multTag = plan.count > 1 ? ` ${plan.count}x` : '';
        const msHtml = (s.milestones || []).map((ms) => `<span class="ms-badge ${lvl >= ms.lvl ? 'unlocked' : ''}">${ms.label}</span>`).join('');
        return `
          <div class="item-card ${!plan.canBuy ? (lvl === 0 ? 'unavailable locked' : 'unavailable') : 'available'}">
            <div class="item-info">
              <div class="item-icon">👼</div>
              <div>
                <div class="item-title">${look.name || s.defaultName} <span class="lvl-tag">${lvl > 0 ? 'Lv.' + lvl : 'Unhired'}</span></div>
                <div class="item-desc">${s.title} • Role: <strong>${roleObj ? roleObj.name : 'All-Rounder'}</strong></div>
                <div class="milestone-row">${msHtml}</div>
              </div>
            </div>
            <div class="item-actions">
              <button class="btn-buy" data-action="buy-staff" data-id="${s.id}" ${plan.canBuy ? '' : 'disabled'}>${lvl === 0 ? 'Hire' : 'Train'}${multTag} • ${fmt(plan.cost)} ✨</button>
              <button class="btn-sub" data-action="customize-staff" data-id="${s.id}">🎨 Wardrobe</button>
            </div>
          </div>`;
      }).join('');

      const gearCards = DATA.gear.map((g) => {
        const lvl = state.gear[g.id] || 0;
        const plan = getBulkUpgradePlan(g.baseCost, g.costScale, lvl, buyMultiplier, state.serenity, g.maxLevel);
        const multTag = plan.count > 1 ? ` ${plan.count}x` : '';
        return `
          <div class="item-card ${!plan.canBuy ? (lvl === 0 ? 'unavailable locked' : 'unavailable') : 'available'}">
            <div class="item-info">
              <div class="item-icon">${g.icon}</div>
              <div>
                <div class="item-title">${g.name} <span class="lvl-tag">Lv.${lvl}/${g.maxLevel}</span></div>
                <div class="item-desc">${g.desc}</div>
              </div>
            </div>
            <div class="item-actions">
              <button class="btn-buy serenity-cost" data-action="buy-gear" data-id="${g.id}" ${plan.canBuy ? '' : 'disabled'}>${plan.maxed ? 'Maxed' : `Craft${multTag} • ${fmt(plan.cost)} 💖`}</button>
            </div>
          </div>`;
      }).join('');

      return (
        `<div class="section-intro"><span>👑 Train Angels to Lv.5, 10 &amp; 15 to unlock floor skills!</span><button class="btn-sub" data-action="customize-manager">👑 Edit Manager</button></div>` +
        staffCards +
        `<div class="subsection-label"><span>Celestial Staff Gear</span><span>Speed &amp; Offline Boosts</span></div>` +
        gearCards
      );
    }

    if (activeTab === 'locations') {
      const featherGain = Math.floor(Math.sqrt((state.starlight + state.serenity) / 25000));
      const locCards = DATA.locations.map((loc, idx) => {
        const unlocked = state.unlockedLocations.includes(loc.id);
        const isCurrent = state.locationId === loc.id;
        const prevOk = idx === 0 || state.unlockedLocations.includes(DATA.locations[idx - 1].id);
        const canUnlock = !unlocked && prevOk && state.serenity >= loc.cost;
        const stateClass = isCurrent ? 'active-loc' : unlocked ? 'available' : !prevOk ? 'unavailable locked' : !canUnlock ? 'unavailable' : 'available';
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
                  : !prevOk
                  ? `<button class="btn-buy" disabled>🔒 Locked</button>`
                  : `<button class="btn-buy serenity-cost" data-action="unlock-loc" data-id="${loc.id}" ${canUnlock ? '' : 'disabled'}>Unlock • ${fmt(loc.cost)} 💖</button>`
              }
            </div>
          </div>`;
      }).join('');

      const blessingCards = DATA.shardBlessings.map((bl) => {
        const lvl = state.blessings[bl.id] || 0;
        const plan = getBulkUpgradePlan(bl.baseCost, bl.costScale, lvl, buyMultiplier, state.shards || 0, bl.maxLevel);
        const multTag = plan.count > 1 ? ` ${plan.count}x` : '';
        return `
          <div class="item-card ${!plan.canBuy ? (lvl === 0 ? 'unavailable locked' : 'unavailable') : 'available'}">
            <div class="item-info">
              <div class="item-icon">${bl.icon}</div>
              <div>
                <div class="item-title">${bl.name} <span class="lvl-tag">Lv.${lvl}/${bl.maxLevel}</span></div>
                <div class="item-desc">${bl.desc}</div>
              </div>
            </div>
            <div class="item-actions">
              <button class="btn-buy" data-action="buy-blessing" data-id="${bl.id}" ${plan.canBuy ? '' : 'disabled'}>${plan.maxed ? 'Maxed' : `Bless${multTag} • ${plan.cost} 💎`}</button>
            </div>
          </div>`;
      }).join('');

      return (
        `<div class="section-intro"><span>🏰 Higher venues multiply all output &amp; unlock 2 exclusive recipes each!</span></div>` +
        locCards +
        `<div class="subsection-label"><span>💎 Starlight Shard Blessings</span><span>Permanent VIP Upgrades</span></div>` +
        blessingCards +
        `<div class="ascend-box ${featherGain >= 1 ? '' : 'unavailable'}">
          <h4>🪶 Celestial Ascension</h4>
          <p>Ascend to reset currency, machines &amp; venues for <strong>+${featherGain} Golden Feathers</strong> (+15% permanent output each). Your Manager, Staff looks &amp; 💎 Shard Blessings stay forever.</p>
          <button class="btn-primary" data-action="ascend" ${featherGain >= 1 ? '' : 'disabled'}>${featherGain >= 1 ? `Ascend for +${featherGain} 🪶` : 'Earn 25K total ✨+💖 to Ascend'}</button>
        </div>`
      );
    }

    // Menu Tab
    const ovenDur = getOvenBakeDuration();
    const ovenLv = state.furniture.podium || 0;
    const bakePct = state.ovenBatches > 0 ? Math.round((state.ovenTimer / ovenDur) * 100) : 0;
    const ovenHtml = `
      <div class="oven-card">
        <div class="item-info">
          <div class="item-icon">🥐</div>
          <div>
            <div class="item-title">Bakery Oven &amp; Case <span class="lvl-tag">${state.pastryStock}/${getPastryCaseCapacity()} Stocked</span></div>
            <div class="item-desc">Bake Time: <strong>${ovenDur.toFixed(2)}s</strong>${ovenLv >= 15 ? ' (MAX)' : ''} • <strong>2× 💖</strong> on paired orders!</div>
            ${state.ovenBatches > 0 ? `<div class="oven-bar-wrap"><div class="oven-bar-fill" style="width:${bakePct}%"></div></div>` : `<div class="item-stat">Oven Idle • Free to bake</div>`}
          </div>
        </div>
        <div class="item-actions">
          <button class="btn-buy" data-action="bake-pastry">${state.ovenBatches > 0 ? `🔥 Speed Bake (${state.ovenBatches} Q)` : '🥐 Bake +3 (Free)'}</button>
        </div>
      </div>`;

    const stratHtml = DATA.strategies.map((st) => `
      <button class="strat-card ${state.strategy === st.id ? 'selected' : ''}" data-action="set-strategy" data-id="${st.id}">
        <strong>${st.name}</strong><span>${st.desc}</span>
      </button>`).join('');

    const drinkHtml = DATA.drinks.map((d, idx) => {
      const lvl = state.drinks[d.id] || 0;
      const venueOk = isDrinkAvailableInMenu(d);
      const prevOk = idx === 0 || (state.drinks[DATA.drinks[idx - 1].id] || 0) > 0;
      let plan;
      if (lvl === 0) {
        if (buyMultiplier === 1) {
          plan = { count: 1, cost: d.unlockCost, maxed: false, canBuy: state.starlight >= d.unlockCost };
        } else {
          const extra = getBulkUpgradePlan(d.upgradeCost, 1.48, 0, buyMultiplier === 'max' ? 'max' : buyMultiplier - 1, Math.max(0, state.starlight - d.unlockCost), null);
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

      const canBuy = venueOk && prevOk && plan.canBuy;
      const isFeatured = state.featuredDrink === d.id;
      const multTag = plan.count > 1 ? ` ${plan.count}x` : '';
      const btnText = !venueOk
        ? `🔒 Unlock ${d.venueTag}`
        : !prevOk
        ? `🔒 Req. Prev. Recipe`
        : `${lvl === 0 ? 'Unlock' : 'Refine'}${multTag} • ${fmt(plan.cost)} ✨`;

      return `
        <div class="item-card ${isFeatured ? 'featured-drink' : !venueOk || !prevOk ? 'unavailable locked' : !canBuy ? 'unavailable' : 'available'}">
          <div class="item-info">
            <div class="item-icon">${d.icon}</div>
            <div>
              <div class="item-title">${d.name} <span class="lvl-tag">${lvl > 0 ? 'Lv.' + lvl : 'Locked'}</span>${d.venueTag ? `<span class="venue-tag">${d.venueTag}</span>` : ''}</div>
              <div class="item-stat">Menu Board Value: ${fmt(d.baseVal * Math.max(1, lvl))} ✨</div>
            </div>
          </div>
          <div class="item-actions">
            <button class="btn-buy" data-action="upgrade-drink" data-id="${d.id}" ${canBuy ? '' : 'disabled'}>${btnText}</button>
            ${lvl > 0 ? `<button class="btn-sub" data-action="feature-drink" data-id="${d.id}">${isFeatured ? '⭐ Featured' : 'Set Featured'}</button>` : ''}
          </div>
        </div>`;
    }).join('');

    return ovenHtml + `<div class="strategy-grid">${stratHtml}</div><div class="subsection-label"><span>Signature &amp; Venue Recipes</span><span>Live on Wall Board</span></div>` + drinkHtml;
  }

  function renderActiveTab(force) {
    renderBuyMultBar();
    const container = document.getElementById('tabContent');
    if (!container) return;
    const html = buildActiveTabHtml();
    if (force || html !== lastTabHtml) {
      const prevScroll = container.scrollTop;
      container.innerHTML = html;
      container.scrollTop = prevScroll;
      lastTabHtml = html;
    }
  }

  function clearTransientSimState() {
    sim.managerActor.queue = [];
    sim.managerActor.hands = [];
    sim.managerActor._navWaypoints = [];
    sim.counterDrinks = [];
    sim.pendingDrinks = [];
    sim.queueParties = [];
    sim.walkingGuests = [];
    sim.booths.forEach(resetBooth);
  }

  // ---------------------------------------------------------------------------
  // 9. MANAGER CREATOR & STAFF WARDROBE STUDIO
  // ---------------------------------------------------------------------------
  let studioTarget = 'manager';
  const getStudioLookObj = () => (studioTarget === 'manager' ? state.managerLook : state.staffLook[studioTarget]);

  function renderStudioPreview() {
    if (!pCtx || !previewCanvas || !renderer) return;
    pCtx.clearRect(0, 0, previewCanvas.width, previewCanvas.height);
    const grad = pCtx.createLinearGradient(0, 0, 0, 270);
    grad.addColorStop(0, '#f3e8ff');
    grad.addColorStop(1, '#fffbeb');
    pCtx.fillStyle = grad;
    pCtx.fillRect(0, 0, 240, 270);

    const look = getStudioLookObj();
    renderer.drawChibiCharacter(pCtx, 120, 218, look, {
      scale: 2.05,
      spriteKey: studioTarget === 'manager' ? 'manager' : `angel_${studioTarget}`
    });
    const cap = document.getElementById('previewCaption');
    if (cap) {
      cap.textContent = studioTarget === 'manager' ? `${look.name} • ${look.title}` : `${look.name} • Autonomous Staff`;
    }
  }

  function renderStudioControls() {
    const look = getStudioLookObj();
    const opts = DATA.creatorOptions;
    const isMgr = studioTarget === 'manager';

    document.getElementById('studioTargetTabs').innerHTML = [{ id: 'manager', label: '👑 Manager' }]
      .concat(DATA.staff.map((s) => ({ id: s.id, label: `👼 ${state.staffLook[s.id].name || s.defaultName}` })))
      .map((t) => `<button class="target-pill ${studioTarget === t.id ? 'active' : ''}" data-target="${t.id}">${t.label}</button>`)
      .join('');

    const swatchHtml = (field, list) =>
      `<div class="swatch-row">${list.map((c) => `<button class="swatch ${look[field] === c ? 'active' : ''}" style="background:${c}" data-field="${field}" data-val="${c}"></button>`).join('')}</div>`;

    const chipHtml = (field, list) =>
      `<div class="chip-row">${list.map((v) => {
        const unlocked = isCosmeticUnlocked(v);
        const rule = (opts.vipUnlocks || {})[v];
        const tip = unlocked ? v : `${v} — ${rule ? rule.label : 'VIP Unlock'}`;
        return `<button class="chip ${look[field] === v ? 'active' : ''} ${!unlocked ? 'vip-locked' : ''}" title="${tip}" data-field="${field}" data-val="${v}" ${unlocked ? '' : 'disabled'}>${unlocked ? v : '🔒 ' + v}</button>`;
      }).join('')}</div>`;

    document.getElementById('studioControls').innerHTML = `
      <div class="ctrl-group"><label>${isMgr ? 'Manager Name' : 'Staff Angel Name'}</label><input type="text" id="inpCharName" maxlength="18" value="${(look.name || '').replace(/"/g, '&quot;')}" /></div>
      ${
        isMgr
          ? `<div class="ctrl-group"><label>Café Signboard Name</label><input type="text" id="inpCafeName" maxlength="24" value="${(look.cafeName || '').replace(/"/g, '&quot;')}" /></div>
             <div class="ctrl-group"><label>Manager Title</label>${chipHtml('title', opts.titles)}</div>
             <div class="ctrl-group"><label>Leadership Perk</label><select id="selMgrPerk">${opts.perks.map((p) => `<option value="${p.id}" ${look.perk === p.id ? 'selected' : ''}>${p.name}</option>`).join('')}</select></div>`
          : `<div class="ctrl-group"><label>Autonomous Station Priority</label><select id="selStaffRole">${opts.roles.map((r) => `<option value="${r.id}" ${look.role === r.id ? 'selected' : ''}>${r.name}</option>`).join('')}</select></div>`
      }
      <div class="ctrl-group"><label>Skin Tone</label>${swatchHtml('skin', opts.skinTones)}</div>
      <div class="ctrl-group"><label>Hairstyle</label>${chipHtml('hairStyle', opts.hairStyles)}</div>
      <div class="ctrl-group"><label>Hair Color</label>${swatchHtml('hairColor', opts.hairColors)}</div>
      <div class="ctrl-group"><label>Uniform &amp; Apron Palette</label>${swatchHtml('outfitColor', opts.outfitColors)}</div>
      <div class="ctrl-group"><label>Headwear</label>${chipHtml('headwear', opts.headwear)}</div>
      <div class="ctrl-group"><label>Halo Style</label>${chipHtml('halo', opts.halos)}</div>
      <div class="ctrl-group"><label>Wing Style</label>${chipHtml('wings', opts.wings)}</div>
      <div class="ctrl-group"><label>Facial Expression</label>${chipHtml('expression', opts.expressions)}</div>`;
    renderStudioPreview();
  }

  function openCreatorModal(targetId) {
    studioTarget = targetId || 'manager';
    document.getElementById('creatorModal').classList.remove('hidden');
    renderStudioControls();
  }

  // ---------------------------------------------------------------------------
  // 10. OFFLINE PROGRESSION & DIFF-CACHED HUD UPDATES
  // ---------------------------------------------------------------------------
  function checkOfflineProgress() {
    const now = Date.now();
    const elapsedSec = Math.floor((now - (state.lastSavedAt || now)) / 1000);
    if (elapsedSec < CFG.minOfflineModalSeconds) return;

    cachedRates = computeRates();
    const cappedSec = Math.min(CFG.maxOfflineSeconds, elapsedSec);
    const eff = getOfflineEfficiencyPct() / 100;
    const earnedStar = cachedRates.starPerSec * cappedSec * eff;
    const earnedSer = cachedRates.serPerSec * cappedSec * eff;
    const estServed = Math.max(1, Math.floor((cappedSec / 14) * eff));

    state.starlight += earnedStar;
    state.serenity += earnedSer;
    state.totalServed += estServed;

    const mins = Math.floor(cappedSec / 60);
    const hrs = Math.floor(mins / 60);
    const remMins = mins % 60;
    const timeLabel = hrs > 0 ? `${hrs}h ${remMins}m` : mins > 0 ? `${mins}m` : `${cappedSec}s`;

    document.getElementById('offlineManagerName').textContent = state.managerLook.name || 'Cloud Keeper';
    document.getElementById('offlineDurationText').textContent = `While you were away (${timeLabel} at ${Math.round(eff * 100)}% offline rate), your café kept brewing!`;
    document.getElementById('offlineStarlight').textContent = `+${fmt(earnedStar)}`;
    document.getElementById('offlineSerenity').textContent = `+${fmt(earnedSer)}`;
    document.getElementById('offlineServed').textContent = fmt(estServed);
    saveGame();
    document.getElementById('offlineModal').classList.remove('hidden');
  }

  function setHudText(key, el, text) {
    if (el && hudCache[key] !== text) {
      el.textContent = text;
      hudCache[key] = text;
    }
  }

  function updateHud() {
    const loc = getLocation();
    const stars = getCafeStarRating();
    setHudText('title', hudEls.title, state.managerLook.cafeName || 'Cloud Nine Café');
    setHudText('sub', hudEls.sub, `${loc.name} • ${stars}★ Café • ${state.managerLook.name}`);
    setHudText('star', hudEls.star, fmt(state.starlight));
    setHudText('starRate', hudEls.starRate, `(+${fmt(cachedRates.starPerSec)}/s)`);
    setHudText('ser', hudEls.ser, fmt(state.serenity));
    setHudText('serRate', hudEls.serRate, `(+${fmt(cachedRates.serPerSec)}/s)`);
    setHudText('shards', hudEls.shards, fmt(state.shards || 0));
    setHudText('feathers', hudEls.feathers, fmt(state.feathers));
    setHudText('loc', hudEls.loc, `${loc.icon} ${loc.name}`);
    setHudText('rating', hudEls.rating, `⭐ ${stars}★ Café`);
    setHudText('combo', hudEls.combo, `🔥 x${sim.combo.toFixed(1)}`);
    setHudText('mgr', hudEls.mgr, `👑 Queue: ${sim.managerActor.queue.length}/${CFG.maxManagerQueue}`);

    const evPill = hudEls.evPill;
    if (evPill) {
      let evClass = 'badge-pill event-pill';
      let evText = `🌤️ ${sim.nextTriggerMode === 'vip' ? 'VIP' : 'Rush'} ${Math.floor(sim.eventCharge)}%`;
      if (sim.rushTimer > 0) {
        evClass += ' active-rush';
        evText = `⚡ Rush ${Math.ceil(sim.rushTimer)}s (${sim.rushServedCount}/5)`;
      } else if (sim.eventCharge >= 100) {
        evClass += ' ready';
        evText = sim.nextTriggerMode === 'vip' ? '⭐ Invite VIP!' : '⚡ Start Rush!';
      } else if (sim.skyEvent) {
        evClass += ' active-sky';
        evText = `${sim.skyEvent.name} (${Math.ceil(sim.skyEvent.timer)}s)`;
      }
      if (hudCache.evClass !== evClass) {
        evPill.className = evClass;
        hudCache.evClass = evClass;
      }
      setHudText('evText', evPill, evText);
    }
  }

  // ---------------------------------------------------------------------------
  // 10B. LIVE VERSION UPDATE CHECKER (POLLS ./version.json)
  // ---------------------------------------------------------------------------
  let dismissedRemoteVersion = null;
  let updateCheckInFlight = false;

  async function checkForRemoteUpdate() {
    if (updateCheckInFlight || typeof fetch !== 'function') return;
    if (window.location && window.location.protocol === 'file:') return;
    updateCheckInFlight = true;
    try {
      const res = await fetch(`./version.json?t=${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) return;
      const info = await res.json();
      if (!info || typeof info.version !== 'string') return;
      if (info.version !== CFG.version && info.version !== dismissedRemoteVersion) {
        const banner = document.getElementById('updateBanner');
        const titleEl = document.getElementById('updateBannerTitle');
        const notesEl = document.getElementById('updateBannerNotes');
        if (titleEl) titleEl.textContent = `Update ${info.version} is now live!`;
        if (notesEl && info.notes) notesEl.textContent = `${info.notes} — save and refresh to apply.`;
        if (banner) banner.classList.remove('hidden');
      }
    } catch (_) {
      // Fail silently when offline or in restricted sandboxes
    } finally {
      updateCheckInFlight = false;
    }
  }

  function bindDomAndEvents() {
    canvas = document.getElementById('cafeCanvas');
    previewCanvas = document.getElementById('previewCanvas');
    pCtx = previewCanvas ? previewCanvas.getContext('2d') : null;

    const rendererFactory =
      window.CafeRenderer && typeof window.CafeRenderer.createRenderer === 'function'
        ? window.CafeRenderer
        : {
            createRenderer(c) {
              const fallbackCtx = c.getContext('2d');
              return {
                drawChibiCharacter() {},
                renderScene(st) {
                  fallbackCtx.fillStyle = '#f3e8ff';
                  fallbackCtx.fillRect(0, 0, c.width, c.height);
                  fallbackCtx.fillStyle = '#4c1d95';
                  fallbackCtx.font = 'bold 16px sans-serif';
                  fallbackCtx.textAlign = 'center';
                  fallbackCtx.fillText(
                    `☕ ${st.managerLook.cafeName || 'Cloud Nine Café'}`,
                    c.width / 2,
                    c.height / 2
                  );
                }
              };
            }
          };

    renderer = rendererFactory.createRenderer(canvas, {
      DATA,
      COUNTER_SLOTS,
      DISHTUB_POS,
      TIER1_SEATS,
      TIER1_CUPS,
      TIER2_SEATS,
      TIER2_CUPS,
      TIER3_SEATS,
      TIER3_CUPS,
      QUEUE_FRONT_Y,
      QUEUE_PARTY_OFFSETS,
      loadedSprites,
      computePathPoints,
      fmt
    });

    hudEls = {
      title: document.getElementById('headerCafeTitle'),
      sub: document.getElementById('headerSubtitle'),
      star: document.getElementById('valStarlight'),
      starRate: document.getElementById('rateStarlight'),
      ser: document.getElementById('valSerenity'),
      serRate: document.getElementById('rateSerenity'),
      shards: document.getElementById('valShards'),
      feathers: document.getElementById('valFeathers'),
      loc: document.getElementById('hudLocation'),
      rating: document.getElementById('hudStarRating'),
      combo: document.getElementById('hudCombo'),
      evPill: document.getElementById('hudEventPill'),
      mgr: document.getElementById('hudManagerStatus')
    };

    canvas.addEventListener('click', handleCanvasClick);
    hudEls.evPill.addEventListener('click', triggerHudEventAction);

    document.getElementById('buyMultBar').addEventListener('click', (evt) => {
      const pill = evt.target.closest('[data-mult]');
      if (pill) {
        buyMultiplier = pill.dataset.mult === 'max' ? 'max' : parseInt(pill.dataset.mult, 10);
        renderActiveTab(true);
      evaluateContextualTutorials();
      renderTutorialBanner();
        return;
      }
      if (evt.target.closest('#btnCycleMult')) {
        buyMultiplier = MULT_OPTIONS[(MULT_OPTIONS.indexOf(buyMultiplier) + 1) % MULT_OPTIONS.length];
        renderActiveTab(true);
      }
    });

    document.getElementById('questStrip').addEventListener('click', (evt) => {
      const btn = evt.target.closest('[data-qaction]');
      if (!btn) return;
      if (btn.dataset.qaction === 'toggle') {
        questsExpanded = !questsExpanded;
        renderQuestStrip();
        return;
      }
      if (btn.dataset.qaction === 'claim') {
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
          if (newStar > prevStar) addPopup(420, 210, `⭐⭐ CAFÉ REACHED ${newStar}★ RATING! ⭐⭐`, '#f59e0b');
          saveGame('⭐ Quest Claimed!');
          updateHud();
          renderQuestStrip();
        }
      }
    });

    document.getElementById('tabContent').addEventListener('click', (evt) => {
      const btn = evt.target.closest('[data-action]');
      if (!btn) return;
      const action = btn.dataset.action;
      const id = btn.dataset.id;

      if (action === 'set-furn-filter') {
        furnitureFilter = id;
        renderActiveTab(true);
        return;
      }
      if (action === 'bake-pastry') {
        queuePastryBatch(false);
        renderActiveTab(true);
        return;
      }
      if (action === 'customize-manager') {
        openCreatorModal('manager');
        return;
      }
      if (action === 'customize-staff') {
        openCreatorModal(id);
        return;
      }

      let boughtLevels = 0;

      if (action === 'buy-machine') {
        const m = BY_ID.machines[id];
        const idx = DATA.machines.indexOf(m);
        const prevOk = idx === 0 || (state.machines[DATA.machines[idx - 1].id] || 0) > 0;
        const lvl = m ? state.machines[id] || 0 : 0;
        const plan = m ? getBulkUpgradePlan(m.baseCost, m.costScale, lvl, buyMultiplier, state.starlight, null) : { canBuy: false };
        if (m && prevOk && plan.canBuy) {
          state.starlight -= plan.cost;
          state.machines[id] = lvl + plan.count;
          boughtLevels = plan.count;
        }
      } else if (action === 'upgrade-booth') {
        const b = BY_ID.boothUpgrades[id];
        const lvl = b ? state.boothLevels[id] || 0 : 0;
        const plan = b ? getBulkUpgradePlan(b.baseCost, b.costScale, lvl, buyMultiplier, state.serenity, null) : { canBuy: false };
        if (b && isBoothSpotAvailable(b.boothIdx) && plan.canBuy) {
          state.serenity -= plan.cost;
          state.boothLevels[id] = lvl + plan.count;
          boughtLevels = plan.count;
          const coord = BOOTH_COORDS[b.boothIdx];
          if (coord) addPopup(coord.x, coord.y - 28, `✨ Tier ${state.boothLevels[id]}!`, '#ec4899');
        }
      } else if (action === 'buy-furniture') {
        const f = BY_ID.furniture[id];
        const lvl = f ? state.furniture[id] || 0 : 0;
        const plan = f ? getBulkUpgradePlan(f.baseCost, f.costScale, lvl, buyMultiplier, state.serenity, f.maxLevel) : { canBuy: false };
        if (f && plan.canBuy) {
          state.serenity -= plan.cost;
          state.furniture[id] = lvl + plan.count;
          boughtLevels = plan.count;
          if (id === 'podium') addPopup(175, 155, `⏱️ Bake ${getOvenBakeDuration().toFixed(2)}s!`, '#8b5cf6');
        }
      } else if (action === 'buy-staff') {
        const s = BY_ID.staff[id];
        const lvl = s ? state.staff[id] || 0 : 0;
        const plan = s ? getBulkUpgradePlan(s.baseCost, s.costScale, lvl, buyMultiplier, state.starlight, null) : { canBuy: false };
        if (s && plan.canBuy) {
          state.starlight -= plan.cost;
          state.staff[id] = lvl + plan.count;
          boughtLevels = plan.count;
          syncStaffActors();
        }
      } else if (action === 'buy-gear') {
        const g = BY_ID.gear[id];
        const lvl = g ? state.gear[id] || 0 : 0;
        const plan = g ? getBulkUpgradePlan(g.baseCost, g.costScale, lvl, buyMultiplier, state.serenity, g.maxLevel) : { canBuy: false };
        if (g && plan.canBuy) {
          state.serenity -= plan.cost;
          state.gear[id] = lvl + plan.count;
          boughtLevels = plan.count;
        }
      } else if (action === 'buy-blessing') {
        const bl = BY_ID.shardBlessings[id];
        const lvl = bl ? state.blessings[id] || 0 : 0;
        const plan = bl ? getBulkUpgradePlan(bl.baseCost, bl.costScale, lvl, buyMultiplier, state.shards || 0, bl.maxLevel) : { canBuy: false };
        if (bl && plan.canBuy) {
          state.shards -= plan.cost;
          state.blessings[id] = lvl + plan.count;
          boughtLevels = plan.count;
        }
      } else if (action === 'unlock-loc') {
        const loc = BY_ID.locations[id];
        const idx = DATA.locations.indexOf(loc);
        const prevOk = idx === 0 || state.unlockedLocations.includes(DATA.locations[idx - 1].id);
        if (loc && prevOk && !state.unlockedLocations.includes(id) && state.serenity >= loc.cost) {
          state.serenity -= loc.cost;
          state.unlockedLocations.push(id);
          state.locationId = id;
          boughtLevels = 1;
        }
      } else if (action === 'switch-loc') {
        if (state.unlockedLocations.includes(id)) state.locationId = id;
      } else if (action === 'upgrade-drink') {
        const d = BY_ID.drinks[id];
        const idx = DATA.drinks.indexOf(d);
        const prevOk = idx === 0 || (state.drinks[DATA.drinks[idx - 1].id] || 0) > 0;
        const lvl = d ? state.drinks[id] || 0 : 0;
        if (d && isDrinkAvailableInMenu(d) && prevOk) {
          if (lvl === 0 && state.starlight >= d.unlockCost) {
            state.starlight -= d.unlockCost;
            let gained = 1;
            if (buyMultiplier !== 1) {
              const extra = getBulkUpgradePlan(d.upgradeCost, 1.48, 0, buyMultiplier === 'max' ? 'max' : buyMultiplier - 1, state.starlight, null);
              if (extra.canBuy) {
                state.starlight -= extra.cost;
                gained += extra.count;
              }
            }
            state.drinks[id] = gained;
            state.featuredDrink = id;
            boughtLevels = gained;
          } else if (lvl > 0) {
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
      } else if (action === 'ascend') {
        const gain = Math.floor(Math.sqrt((state.starlight + state.serenity) / 25000));
        if (gain >= 1) {
          const keep = {
            feathers: (state.feathers || 0) + gain,
            shards: state.shards || 0,
            totalShardsEarned: state.totalShardsEarned || 0,
            blessings: Object.assign({}, state.blessings),
            managerLook: Object.assign({}, state.managerLook),
            staffLook: JSON.parse(JSON.stringify(state.staffLook))
          };
          state = Object.assign(createDefaultState(), keep);
          clearTransientSimState();
        }
      }

      if (boughtLevels > 0) advanceQuestProgress('upgrade', boughtLevels);
      cachedRates = computeRates();
      saveGame();
      updateHud();
      renderQuestStrip();
      renderActiveTab(true);
    });

    document.getElementById('studioTargetTabs').addEventListener('click', (evt) => {
      const btn = evt.target.closest('[data-target]');
      if (!btn) return;
      studioTarget = btn.dataset.target;
      renderStudioControls();
    });

    document.getElementById('studioControls').addEventListener('click', (evt) => {
      const btn = evt.target.closest('[data-field]');
      if (!btn || btn.disabled || !isCosmeticUnlocked(btn.dataset.val)) return;
      getStudioLookObj()[btn.dataset.field] = btn.dataset.val;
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
        cachedRates = computeRates();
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

    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        activeTab = btn.dataset.tab;
        renderActiveTab(true);
      });
    });

    document.getElementById('btnClearQueue').addEventListener('click', () => {
      sim.managerActor.queue = [];
      sim.managerActor._navWaypoints = [];
      sim.booths.forEach((b) => { if (b.claimedBy === 'manager') b.claimedBy = null; });
      sim.queueParties.forEach((p) => { if (p.claimedBy === 'manager') p.claimedBy = null; });
      sim.counterDrinks.forEach((c) => { if (c.claimedBy === 'manager') c.claimedBy = null; });
    });

    const saveDropdown = document.getElementById('saveDropdown');
    const btnSaveMenu = document.getElementById('btnSaveMenu');
    const inpImportSave = document.getElementById('inpImportSave');

    function closeSaveDropdown() {
      if (saveDropdown) saveDropdown.classList.add('hidden');
      if (btnSaveMenu) btnSaveMenu.setAttribute('aria-expanded', 'false');
    }

    if (btnSaveMenu && saveDropdown) {
      btnSaveMenu.addEventListener('click', (evt) => {
        evt.stopPropagation();
        const isOpen = !saveDropdown.classList.contains('hidden');
        if (isOpen) {
          closeSaveDropdown();
        } else {
          saveDropdown.classList.remove('hidden');
          btnSaveMenu.setAttribute('aria-expanded', 'true');
        }
      });
      document.addEventListener('click', (evt) => {
        if (!evt.target.closest('#saveMenuWrap')) closeSaveDropdown();
      });
    }

    document.getElementById('btnManualSave').addEventListener('click', () => {
      saveGame('💾 Saved!');
      closeSaveDropdown();
    });
    document.getElementById('btnExportSave').addEventListener('click', () => {
      exportSaveFile();
      closeSaveDropdown();
    });
    document.getElementById('btnImportSave').addEventListener('click', () => {
      closeSaveDropdown();
      if (inpImportSave) {
        inpImportSave.value = '';
        inpImportSave.click();
      }
    });
    if (inpImportSave) {
      inpImportSave.addEventListener('change', (evt) => {
        const file = evt.target.files && evt.target.files[0];
        if (file) importSaveFile(file);
      });
    }
    document.getElementById('btnOpenCreator').addEventListener('click', () => openCreatorModal('manager'));
    document.getElementById('btnOpenHelp').addEventListener('click', openHelpModal);
    document.getElementById('btnCloseHelp').addEventListener('click', closeHelpModal);
    document.getElementById('btnDoneHelp').addEventListener('click', closeHelpModal);
    document.getElementById('btnTutorialNext').addEventListener('click', () => {
      tutorialSim.active = tutorialSim.queue.length > 0 ? tutorialSim.queue.shift() : null;
      if (tutorialSim.active) tutorialSim.shownCount += 1;
      if (!tutorialSim.active && Object.keys(state.tutorialSeen || {}).length >= TUTORIAL_ORDER.length) {
        safeStorage.set(TUTORIAL_GLOBAL_KEY, '1');
      }
      renderTutorialBanner();
    });
    document.getElementById('btnTutorialSkip').addEventListener('click', markTutorialFinished);
    document.getElementById('btnCloseCreator').addEventListener('click', () => {
      document.getElementById('creatorModal').classList.add('hidden');
      saveGame();
      renderActiveTab(true);
    });
    document.getElementById('btnDoneCreator').addEventListener('click', () => {
      document.getElementById('creatorModal').classList.add('hidden');
      saveGame('👑 Look Saved!');
      renderActiveTab(true);
    });
    document.getElementById('btnClaimOffline').addEventListener('click', () => {
      document.getElementById('offlineModal').classList.add('hidden');
      saveGame();
      updateHud();
      renderQuestStrip();
      renderActiveTab(true);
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
          btn.textContent = '🗑️ Reset Progress';
        }, 3500);
        return;
      }
      clearTimeout(resetTimer);
      resetArmed = false;
      btn.classList.remove('confirming');
      btn.textContent = '🗑️ Reset Progress';
      closeSaveDropdown();
      safeStorage.remove(CFG.saveKey);
      safeStorage.remove(TUTORIAL_GLOBAL_KEY);
      state = createDefaultState();
      clearTransientSimState();
      cachedRates = computeRates();
      saveGame('🔄 Reset Complete');
      updateHud();
      renderQuestStrip();
      renderActiveTab(true);
    });

    // Mobile & Foldable View Switcher + Orientation / Hinge Change Redraw
    const mobileViewBar = document.getElementById('mobileViewBar');
    const workspaceRoot = document.getElementById('workspaceRoot');
    if (mobileViewBar && workspaceRoot) {
      mobileViewBar.addEventListener('click', (evt) => {
        const btn = evt.target.closest('[data-mview]');
        if (!btn) return;
        const mode = btn.dataset.mview;
        workspaceRoot.dataset.mview = mode;
        mobileViewBar.querySelectorAll('.mobile-view-btn').forEach((b) => {
          const active = b === btn;
          b.classList.toggle('active', active);
          b.setAttribute('aria-selected', active ? 'true' : 'false');
        });
        renderCafe();
      });
    }

    const handleViewportChange = () => {
      renderCafe();
    };
    window.addEventListener('resize', handleViewportChange, { passive: true });
    window.addEventListener('orientationchange', handleViewportChange, { passive: true });

    // Direct Live GitHub Pages button & Update Banner controls
    const btnLiveSite = document.getElementById('btnLiveSite');
    if (btnLiveSite && CFG.liveUrl) {
      btnLiveSite.href = CFG.liveUrl;
      const onLiveOrigin =
        window.location &&
        window.location.origin === 'https://kikkitheangel.github.io' &&
        window.location.pathname.toLowerCase().indexOf('/cloud-nine-cafe') === 0;
      if (onLiveOrigin) {
        btnLiveSite.target = '_self';
        btnLiveSite.title = 'You are playing on the official live GitHub Pages site';
      }
    }

    const btnUpdateRefresh = document.getElementById('btnUpdateRefresh');
    const btnUpdateDismiss = document.getElementById('btnUpdateDismiss');
    if (btnUpdateRefresh) {
      btnUpdateRefresh.addEventListener('click', () => {
        saveGame('💾 Saving...');
        const base = window.location.href.split('#')[0].split('?')[0];
        window.location.replace(`${base}?refresh=${Date.now()}`);
      });
    }
    if (btnUpdateDismiss) {
      btnUpdateDismiss.addEventListener('click', () => {
        const titleEl = document.getElementById('updateBannerTitle');
        if (titleEl) dismissedRemoteVersion = titleEl.textContent;
        const banner = document.getElementById('updateBanner');
        if (banner) banner.classList.add('hidden');
      });
    }
  }

  // ---------------------------------------------------------------------------
  // 11. LIGHTWEIGHT MAIN LOOP (BACKGROUND TAB CATCH-UP & UNFOCUSED THROTTLING)
  // ---------------------------------------------------------------------------
  function startGame() {
    try {
      loadGame();
      initSprites();
      syncStaffActors();
      cachedRates = computeRates();
      bindDomAndEvents();
      spawnParty(false);
      checkOfflineProgress();
      updateHud();
      renderQuestStrip();
      renderActiveTab(true);

      setInterval(() => saveGame(), CFG.autosaveIntervalMs);
      setInterval(() => checkForRemoteUpdate(), 300000); // Check every 5 minutes
      setTimeout(() => checkForRemoteUpdate(), 4000);
      window.addEventListener('beforeunload', () => saveGame());

      let lastTs = performance.now();
      let lastRenderTs = lastTs;
      let hudRefreshAcc = 0;
      let uiRefreshAcc = 0;

      document.addEventListener('visibilitychange', () => {
        const now = performance.now();
        if (document.hidden) {
          saveGame();
          lastTs = now;
        } else {
          const elapsedSec = (now - lastTs) / 1000;
          lastTs = now;
          if (elapsedSec > 2.0) applyBackgroundElapsed(elapsedSec);
          updateHud();
          renderQuestStrip();
          renderActiveTab(false);
          checkForRemoteUpdate();
        }
      });

      function loop(now) {
        requestAnimationFrame(loop);

        // Zero GPU/DOM work while tab is hidden; wall-clock time is caught up cleanly
        if (document.hidden) return;

        const rawDt = Math.max(0, (now - lastTs) / 1000);
        const focused = typeof document.hasFocus === 'function' ? document.hasFocus() : true;
        const minFrameSec = focused ? 0 : 1 / (CFG.unfocusedFps || 12);

        // Throttle simulation & canvas rendering when browser window is unfocused in background
        if (!focused && rawDt < minFrameSec) return;
        lastTs = now;

        try {
          if (rawDt > 2.0) {
            applyBackgroundElapsed(rawDt);
          } else {
            let rem = rawDt;
            while (rem > 0) {
              const step = Math.min(0.1, rem);
              stepSimulation(step);
              rem -= step;
            }
          }

          if (focused || now - lastRenderTs >= minFrameSec * 1000) {
            lastRenderTs = now;
            renderCafe();
          }

          hudRefreshAcc += rawDt;
          if (hudRefreshAcc >= 0.1) {
            hudRefreshAcc = 0;
            updateHud();
          }

          uiRefreshAcc += rawDt;
          if (uiRefreshAcc >= 0.5) {
            uiRefreshAcc = 0;
            renderQuestStrip();
            renderActiveTab(false);
          }
        } catch (err) {
          console.error('Cloud Nine Café frame error:', err);
        }
      }

      requestAnimationFrame(loop);
    } catch (err) {
      console.error('Cloud Nine Café boot error:', err);
      if (window.__showCafeBootError) window.__showCafeBootError(err, 'game.js:startGame');
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startGame);
  } else {
    startGame();
  }
  } catch (err) {
    console.error('Cloud Nine Café load error:', err);
    if (window.__showCafeBootError) window.__showCafeBootError(err, 'game.js');
  }
})();
