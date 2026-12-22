/**
 * CLOUD NINE CAFÉ — CORE GAME ENGINE & 2.5D BAKERY / CAFÉ SIMULATION
 * - Left-side queue leads to a half-height bakery counter + glass baked goods case,
 *   backed by a live chalkboard Menu Board displaying unlocked player choices.
 * - Coffee machines sit on a counter against the back wall.
 * - NPCs enter on the left, stop at the bakery counter to order, then walk around
 *   the booths to sit down and enjoy their order.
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
          window.name = 'C9SAVE:' + JSON.stringify({ [key]: val });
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
  // 3. DEFAULT APPEARANCE & GAME STATE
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

  function createDefaultState() {
    const machines = {};
    DATA.machines.forEach((m) => (machines[m.id] = m.initialLevel));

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

    return {
      starlight: 25,
      serenity: 10,
      feathers: 0,
      totalServed: 0,
      locationId: 'patio',
      unlockedLocations: ['patio'],
      strategy: 'balanced',
      featuredDrink: 'latte',
      machines,
      furniture,
      staff,
      staffLook,
      gear,
      drinks,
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
      state.furniture = Object.assign(base.furniture, parsed.furniture || {});
      state.staff = Object.assign(base.staff, parsed.staff || {});
      state.gear = Object.assign(base.gear, parsed.gear || {});
      state.drinks = Object.assign(base.drinks, parsed.drinks || {});
      state.managerLook = Object.assign(base.managerLook, parsed.managerLook || {});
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
  // 4. FORMATTING & ECONOMY CALCULATIONS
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

  function getLocation() {
    return DATA.locations.find((l) => l.id === state.locationId) || DATA.locations[0];
  }

  function getStrategy() {
    return DATA.strategies.find((s) => s.id === state.strategy) || DATA.strategies[0];
  }

  function getManagerPerk() {
    return DATA.creatorOptions.perks.find((p) => p.id === state.managerLook.perk) || DATA.creatorOptions.perks[0];
  }

  function getActiveBoothCount() {
    return Math.min(6, 2 + (state.furniture.booths || 0));
  }

  function getFeatherMultiplier() {
    return 1 + (state.feathers || 0) * 0.15;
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
    return base * loc.starlightMult * strat.starMult * perk.starMult * menuMult * getFeatherMultiplier();
  }

  function getSerenityPerSec() {
    let base = 1.0;
    DATA.furniture.forEach((f) => {
      const lvl = state.furniture[f.id] || 0;
      if (lvl > 0) base += f.serenityPerSec * lvl;
    });
    const loc = getLocation();
    const strat = getStrategy();
    const perk = getManagerPerk();
    return base * loc.serenityMult * strat.serMult * perk.serMult * getFeatherMultiplier();
  }

  function getOfflineEfficiencyPct() {
    let pct = 20;
    DATA.staff.forEach((s) => {
      if ((state.staff[s.id] || 0) > 0) pct += s.offlinePct;
    });
    pct += (state.gear.hourglass || 0) * 2.5;
    if (state.managerLook.perk === 'dreamweaver') pct += 10;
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

  // ---------------------------------------------------------------------------
  // 5. BAKERY & CAFÉ FLOOR GEOMETRY + AISLE WAYPOINT PATHFINDING
  // ---------------------------------------------------------------------------
  // Bakery counter on the left (half-height counter x:20..118 + pastry case x:118..228, y:168..218)
  const BAKERY_COUNTER_SPOT = { x: 70, y: 162 }; // Barista standing spot behind half-height counter
  const QUEUE_X = 68;
  const QUEUE_FRONT_Y = 258;
  const QUEUE_SPACING = 54;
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
  // Drink coaster slots along the front of the backwall counter (y = 156)
  const COUNTER_SLOTS = [
    { x: 275, y: 156 },
    { x: 350, y: 156 },
    { x: 425, y: 156 },
    { x: 500, y: 156 },
    { x: 575, y: 156 },
    { x: 650, y: 156 }
  ];

  // Solid floor obstacles: all 6 diner booths + the half-height bakery counter & pastry case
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

  // Collision-free aisle intersection grid around the bakery counter and all 6 booths
  const AISLE_X = [146, 246, 372, 558, 742];
  const AISLE_Y = [162, 232, 349, 482];
  const AISLE_NODES = [];
  AISLE_Y.forEach((ay) => {
    AISLE_X.forEach((ax) => {
      // Skip points that fall inside any obstacle
      if (!FLOOR_OBSTACLES.some((box) => ax > box.minX && ax < box.maxX && ay > box.minY && ay < box.maxY)) {
        AISLE_NODES.push({ x: ax, y: ay });
      }
    });
  });
  // Extra service nodes behind the bakery counter, in front of the queue, and at the dish tub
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

    // String-pulling smoothing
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
  // 6. BAKERY-TO-BOOTH SIMULATION (Manager Manual Queue + Autonomous Staff)
  // ---------------------------------------------------------------------------
  const sim = {
    booths: BOOTH_COORDS.map((b) => ({
      ...b,
      status: 'empty', // empty | walkingToBooth | waitingDrink | sipping | dirty
      guestType: null,
      drinkId: null,
      timer: 0,
      claimedBy: null
    })),
    queueGuests: [],     // NPCs entering on the left and lining up to the bakery counter
    walkingGuests: [],   // NPCs who finished ordering at the counter and are walking to their booth
    counterDrinks: [],   // Prepared drinks waiting on the backwall counter coasters
    wisps: [],
    popups: [],
    combo: 1.0,
    comboTimer: 0,
    spawnTimer: 1.2,
    wispTimer: 9.0,
    brewSurgeTimer: 0,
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
    sim.popups.push({ x, y, text, color: color || '#f59e0b', life: 1.35 });
  }

  function bumpCombo(x, y) {
    sim.combo = Math.min(3.0, +(sim.combo + 0.2).toFixed(1));
    sim.comboTimer = 7.5;
    sim.managerActor.hopTimer = 0.45;
    if (sim.combo > 1.2) {
      addPopup(x, y - 24, `🔥 Dash x${sim.combo.toFixed(1)}!`, '#ea580c');
    }
  }

  function pickRandomUnlockedDrink() {
    const unlocked = DATA.drinks.filter((d) => (state.drinks[d.id] || 0) > 0);
    if (unlocked.length === 0) return DATA.drinks[0];
    if (Math.random() < 0.45) {
      const feat = unlocked.find((d) => d.id === state.featuredDrink);
      if (feat) return feat;
    }
    return unlocked[Math.floor(Math.random() * unlocked.length)];
  }

  function spawnGuest() {
    if (sim.queueGuests.length >= 4) return;
    const types = ['guest_cherub', 'guest_starling', 'guest_sprite', 'guest_seraph'];
    const t = types[Math.floor(Math.random() * types.length)];
    const chosenDrink = pickRandomUnlockedDrink();
    sim.queueGuests.push({
      id: 'g_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      type: t,
      drinkId: chosenDrink.id,
      x: ENTRANCE_POS.x,
      y: ENTRANCE_POS.y,
      claimedBy: null
    });
  }

  function findAvailableBooth() {
    const activeCount = getActiveBoothCount();
    for (let i = 0; i < activeCount; i++) {
      if (sim.booths[i].status === 'empty' && !sim.booths[i].claimedBy) {
        return sim.booths[i];
      }
    }
    return null;
  }

  function getServePayout(drinkId) {
    const d = DATA.drinks.find((x) => x.id === drinkId) || DATA.drinks[0];
    const dLvl = Math.max(1, state.drinks[d.id] || 1);
    const loc = getLocation();
    const strat = getStrategy();
    const perk = getManagerPerk();
    const star = d.baseVal * (1 + (dLvl - 1) * 0.25) * loc.starlightMult * strat.starMult * perk.starMult * getFeatherMultiplier() * sim.combo;
    const ser = (6 + d.baseVal * 0.22) * loc.serenityMult * strat.serMult * perk.serMult * getFeatherMultiplier() * sim.combo;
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

  // Send an NPC from the front of the bakery counter to sit at an assigned booth
  function dispatchGuestFromCounterToBooth(guest, booth) {
    const drink = DATA.drinks.find((d) => d.id === guest.drinkId) || pickRandomUnlockedDrink();
    booth.status = 'walkingToBooth';
    booth.guestType = guest.type;
    booth.drinkId = drink.id;
    booth.claimedBy = null;

    // Place order onto the backwall coffee counter
    spawnCounterDrink(booth.id, drink.id);

    // NPC walks from the bakery counter around the tables to sit in their booth
    sim.walkingGuests.push({
      id: guest.id,
      type: guest.type,
      boothId: booth.id,
      x: guest.x + 28,
      y: guest.y,
      _navGoal: null,
      _navWaypoints: []
    });
  }

  function handleCanvasClick(evt) {
    const rect = canvas.getBoundingClientRect();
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

    // 2. Check Front Guest at the Bakery Counter OR clicking the Half-Height Bakery Counter itself
    const clickedCounterArea = mx >= 18 && mx <= 228 && my >= 165 && my <= 235;
    if (sim.queueGuests.length > 0) {
      const frontGuest = sim.queueGuests[0];
      const clickedFrontGuest = Math.hypot(mx - frontGuest.x, my - frontGuest.y) <= 36;
      if (clickedFrontGuest || clickedCounterArea) {
        if (frontGuest.claimedBy && frontGuest.claimedBy !== 'manager') {
          addPopup(frontGuest.x, frontGuest.y - 24, 'Staff Angel taking order!', '#8b5cf6');
          return;
        }
        const booth = findAvailableBooth();
        if (!booth) {
          addPopup(frontGuest.x + 20, frontGuest.y - 24, 'All Booths Full!', '#ef4444');
          return;
        }
        frontGuest.claimedBy = 'manager';
        booth.claimedBy = 'manager';
        enqueueManagerTask({
          type: 'counter_order',
          targetId: frontGuest.id,
          boothId: booth.id,
          x: BAKERY_COUNTER_SPOT.x,
          y: BAKERY_COUNTER_SPOT.y,
          label: `Counter → Booth #${booth.num}`
        });
        return;
      }
    }

    // 3. Check Prepared Drinks on the Backwall Counter Coasters
    for (let i = 0; i < sim.counterDrinks.length; i++) {
      const cd = sim.counterDrinks[i];
      if (Math.hypot(mx - cd.x, my - cd.y) <= 26) {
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
          label: `Serve Booth #${cd.boothId + 1}`
        });
        return;
      }
    }

    // 4. Check Active Diner Booths (#1 - #6)
    const activeCount = getActiveBoothCount();
    const mgr = sim.managerActor;
    const refPos = mgr.queue.length > 0 ? mgr.queue[mgr.queue.length - 1] : mgr;

    for (let i = 0; i < activeCount; i++) {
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
            b.claimedBy = 'manager';
            enqueueManagerTask({ type: 'deliver_only', targetId: b.id, x: stand.x, y: stand.y, label: `Deliver #${b.num}` });
            return;
          }
          const cd = sim.counterDrinks.find((c) => c.boothId === b.id && !c.claimedBy);
          if (cd) {
            cd.claimedBy = 'manager';
            b.claimedBy = 'manager';
            enqueueManagerTask({ type: 'pickup_deliver', targetId: cd.id, boothId: b.id, x: cd.x, y: cd.y + 8, label: `Serve #${b.num}` });
          } else {
            addPopup(b.x, b.y - 28, 'Brewing at backwall...', '#d97706');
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

    // 5. Check Backwall Coffee Machines (+25% Brew Surge)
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

    const perk = getManagerPerk();
    const strat = getStrategy();
    const slipperMult = 1 + (state.gear.slippers || 0) * 0.12;
    const speed = 245 * perk.speedMult * strat.speedMult * slipperMult;

    // Dump dirty dishes at Crystal Dish Tub via aisle route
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
      const gIdx = sim.queueGuests.findIndex((g) => g.id === task.targetId);
      const booth = sim.booths[task.boothId];
      if (gIdx === -1 || !booth || booth.status !== 'empty') {
        if (booth && booth.claimedBy === 'manager') booth.claimedBy = null;
        mgr.queue.shift();
        return;
      }
      if (moveAroundTables(mgr, BAKERY_COUNTER_SPOT.x, BAKERY_COUNTER_SPOT.y, speed, dt)) {
        const guest = sim.queueGuests.splice(gIdx, 1)[0];
        const drink = DATA.drinks.find((d) => d.id === guest.drinkId) || DATA.drinks[0];
        dispatchGuestFromCounterToBooth(guest, booth);
        bumpCombo(70, 210);
        addPopup(86, 195, `${drink.icon} → Booth #${booth.num}!`, '#8b5cf6');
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
        if (booth.claimedBy === 'manager') booth.claimedBy = null;
        addPopup(mgr.x, mgr.y - 24, 'Hands Full!', '#ef4444');
        mgr.queue.shift();
        return;
      }
      if (moveAroundTables(mgr, cd.x, cd.y + 8, speed, dt)) {
        sim.counterDrinks.splice(cdIdx, 1);
        mgr.hands.push({ kind: 'drink', boothId: cd.boothId, drinkId: cd.drinkId });
        const stand = getBoothStandPoint(booth, mgr.x, mgr.y);
        mgr.queue[0] = { type: 'deliver_only', targetId: booth.id, x: stand.x, y: stand.y, label: `Deliver #${booth.num}` };
      }
      return;
    }

    if (task.type === 'deliver_only') {
      const booth = sim.booths[task.targetId];
      const handIdx = mgr.hands.findIndex((h) => h.kind === 'drink' && h.boothId === task.targetId);
      if (!booth || (booth.status !== 'waitingDrink' && booth.status !== 'walkingToBooth') || handIdx === -1) {
        if (booth && booth.claimedBy === 'manager') booth.claimedBy = null;
        mgr.queue.shift();
        return;
      }
      if (moveAroundTables(mgr, task.x, task.y, speed, dt)) {
        // Wait briefly if guest is still walking into the booth
        if (booth.status === 'walkingToBooth') return;
        const item = mgr.hands.splice(handIdx, 1)[0];
        booth.status = 'sipping';
        booth.timer = 4.2;
        booth.claimedBy = null;
        const pay = getServePayout(item.drinkId);
        state.starlight += pay.star;
        state.serenity += pay.ser;
        state.totalServed += 1;
        bumpCombo(booth.x, booth.y);
        addPopup(booth.x, booth.y - 24, `+${fmt(pay.star)} ✨ +${fmt(pay.ser)} 💖`, '#f59e0b');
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
        booth.status = 'empty';
        booth.guestType = null;
        booth.drinkId = null;
        booth.claimedBy = null;
        mgr.hands.push({ kind: 'dishes', boothId: booth.id });
        const tip = (8 + getSerenityPerSec() * 0.45) * sim.combo;
        state.serenity += tip;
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
    sim.counterDrinks.push({
      id: 'cd_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      boothId,
      drinkId,
      slotIdx,
      x: slot.x,
      y: slot.y,
      claimedBy: null
    });
  }

  // Autonomous Staff Angels
  function updateStaffActors(dt) {
    const slipperMult = 1 + (state.gear.slippers || 0) * 0.12;
    const strat = getStrategy();

    DATA.staff.forEach((s) => {
      const lvl = state.staff[s.id] || 0;
      const actor = sim.staffActors[s.id];
      if (lvl <= 0 || !actor) return;

      const look = state.staffLook[s.id] || {};
      const role = look.role || 'all';
      const speed = (s.speed + (lvl - 1) * 14) * slipperMult * strat.speedMult;

      // Drop dirty dishes at Crystal Dish Tub via aisle route
      if (actor.hands.some((h) => h.kind === 'dishes')) {
        if (moveAroundTables(actor, DISHTUB_POS.x - 32, DISHTUB_POS.y + 6, speed, dt)) {
          actor.hands = [];
        }
        return;
      }

      // Deliver held drink to booth's aisle stand point
      const heldDrink = actor.hands.find((h) => h.kind === 'drink');
      if (heldDrink) {
        const booth = sim.booths[heldDrink.boothId];
        if (!booth || (booth.status !== 'waitingDrink' && booth.status !== 'walkingToBooth')) {
          actor.hands = [];
          return;
        }
        if (!heldDrink.stand) {
          heldDrink.stand = getBoothStandPoint(booth, actor.x, actor.y);
        }
        if (moveAroundTables(actor, heldDrink.stand.x, heldDrink.stand.y, speed, dt)) {
          if (booth.status === 'walkingToBooth') return;
          actor.hands = [];
          booth.status = 'sipping';
          booth.timer = 4.5;
          booth.claimedBy = null;
          const pay = getServePayout(heldDrink.drinkId);
          state.starlight += pay.star;
          state.serenity += pay.ser;
          state.totalServed += 1;
          addPopup(booth.x, booth.y - 22, `+${fmt(pay.star)} ✨`, '#f59e0b');
        }
        return;
      }

      // Assign an unclaimed task matching station role
      if (!actor.task) {
        const activeCount = getActiveBoothCount();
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
            const g = sim.queueGuests.length > 0 && !sim.queueGuests[0].claimedBy ? sim.queueGuests[0] : null;
            const b = findAvailableBooth();
            if (g && b && Math.abs(g.y - QUEUE_FRONT_Y) < 18) {
              g.claimedBy = s.id;
              b.claimedBy = s.id;
              actor.task = { type: 'counter_order', guestId: g.id, boothId: b.id };
              break;
            }
          } else if (op === 'bus') {
            const b = sim.booths.slice(0, activeCount).find((x) => x.status === 'dirty' && !x.claimedBy);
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
        const gIdx = sim.queueGuests.findIndex((g) => g.id === t.guestId);
        const b = sim.booths[t.boothId];
        if (gIdx === -1 || !b || b.status !== 'empty') {
          if (b && b.claimedBy === s.id) b.claimedBy = null;
          actor.task = null;
          return;
        }
        if (moveAroundTables(actor, BAKERY_COUNTER_SPOT.x + 26, BAKERY_COUNTER_SPOT.y, speed, dt)) {
          const guest = sim.queueGuests.splice(gIdx, 1)[0];
          dispatchGuestFromCounterToBooth(guest, b);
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
          const booth = sim.booths[cd.boothId];
          const stand = booth ? getBoothStandPoint(booth, actor.x, actor.y) : null;
          actor.hands.push({ kind: 'drink', boothId: cd.boothId, drinkId: cd.drinkId, stand });
          actor.task = null;
        }
      } else if (t.type === 'bus') {
        const b = sim.booths[t.boothId];
        if (!b || b.status !== 'dirty') {
          if (b && b.claimedBy === s.id) b.claimedBy = null;
          actor.task = null;
          return;
        }
        if (moveAroundTables(actor, t.stand.x, t.stand.y, speed, dt)) {
          b.status = 'empty';
          b.guestType = null;
          b.drinkId = null;
          b.claimedBy = null;
          actor.hands.push({ kind: 'dishes', boothId: b.id });
          state.serenity += 6 + getSerenityPerSec() * 0.35;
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

    if (sim.comboTimer > 0) {
      sim.comboTimer -= dt;
      if (sim.comboTimer <= 0) sim.combo = 1.0;
    }

    // Spawn celestial guests entering on the left
    sim.spawnTimer -= dt;
    if (sim.spawnTimer <= 0) {
      spawnGuest();
      sim.spawnTimer = Math.max(2.2, 5.2 - getActiveBoothCount() * 0.45);
    }

    // Smoothly advance left-side queue line up toward the bakery counter
    sim.queueGuests.forEach((g, idx) => {
      const targetY = QUEUE_FRONT_Y + idx * QUEUE_SPACING;
      if (g.y > targetY) {
        g.y = Math.max(targetY, g.y - 135 * dt);
      } else if (g.y < targetY) {
        g.y = Math.min(targetY, g.y + 135 * dt);
      }
    });

    // Advance NPCs walking from the bakery counter around the tables to their assigned booth
    for (let i = sim.walkingGuests.length - 1; i >= 0; i--) {
      const wg = sim.walkingGuests[i];
      const booth = sim.booths[wg.boothId];
      if (!booth) {
        sim.walkingGuests.splice(i, 1);
        continue;
      }
      const stand = getBoothStandPoint(booth, wg.x, wg.y);
      if (moveAroundTables(wg, stand.x, stand.y, 155, dt)) {
        booth.status = 'waitingDrink';
        sim.walkingGuests.splice(i, 1);
      }
    }

    // Spawn Golden Feather Wisps strictly in open aisle space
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
      sim.wispTimer = 16 + Math.random() * 8;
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

    const activeCount = getActiveBoothCount();
    for (let i = 0; i < activeCount; i++) {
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
  // 7. 2.5D BAKERY & DINER DASH CANVAS RENDERER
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

    // 1. Soft Ground Shadow
    targetCtx.fillStyle = 'rgba(59, 45, 74, 0.16)';
    targetCtx.beginPath();
    targetCtx.ellipse(0, 4, 20, 7, 0, 0, Math.PI * 2);
    targetCtx.fill();

    // 2. Angel Wings (Behind hair & body)
    targetCtx.fillStyle = '#ffffff';
    targetCtx.strokeStyle = '#ddd6fe';
    targetCtx.lineWidth = 2;
    const wingSpan = look.wings === 'Seraph Tri-Wing' ? 32 : look.wings === 'Mini Fluff' ? 20 : 26;
    [-1, 1].forEach((dir) => {
      targetCtx.beginPath();
      targetCtx.ellipse(dir * (wingSpan * 0.65), -28, wingSpan * 0.55, 11, dir * -0.35, 0, Math.PI * 2);
      targetCtx.fill();
      targetCtx.stroke();
      if (look.wings === 'Seraph Tri-Wing') {
        targetCtx.beginPath();
        targetCtx.ellipse(dir * (wingSpan * 0.52), -20, wingSpan * 0.42, 8, dir * -0.15, 0, Math.PI * 2);
        targetCtx.fill();
        targetCtx.stroke();
      }
    });

    // 3. Back Hair Layer (Rendered behind torso & head so it never clips across face/outfit)
    targetCtx.fillStyle = hairFill;
    targetCtx.strokeStyle = hairStroke;
    targetCtx.lineWidth = 1.6;

    if (hairStyle === 'Long Waves') {
      // Flowing back curtain reaching waist behind shoulders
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
      // Bouncy twin spiral curls anchored behind the ears/shoulders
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
      // Rounded voluminous back-bob silhouette hugging the lower head
      targetCtx.beginPath();
      targetCtx.arc(0, -47, 19.5, Math.PI * 0.12, Math.PI * 0.88);
      targetCtx.quadraticCurveTo(-21, -35, -18, -48);
      targetCtx.arc(0, -49, 18.5, Math.PI, 0);
      targetCtx.quadraticCurveTo(21, -35, 18, -48);
      targetCtx.closePath();
      targetCtx.fill();
      targetCtx.stroke();
    } else if (hairStyle === 'Cloud Bun') {
      // Soft 3-puff cloud bun perched cleanly on top of the crown
      targetCtx.beginPath();
      targetCtx.arc(-5.5, -66.5, 5.5, 0, Math.PI * 2);
      targetCtx.arc(5.5, -66.5, 5.5, 0, Math.PI * 2);
      targetCtx.arc(0, -69.5, 6.8, 0, Math.PI * 2);
      targetCtx.fill();
      targetCtx.stroke();
    } else {
      // Short Crop: neat tapered back nape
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

    // White frilly apron
    targetCtx.fillStyle = '#ffffff';
    targetCtx.beginPath();
    targetCtx.roundRect(-9, -29, 18, 17, 4);
    targetCtx.fill();

    // 5. Head
    targetCtx.fillStyle = look.skin || '#ffe7d6';
    targetCtx.beginPath();
    targetCtx.arc(0, -47, 16, 0, Math.PI * 2);
    targetCtx.fill();

    // 6. Facial Features (Eyes, Blush, Mouth)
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

    // Rosy cheeks
    targetCtx.fillStyle = 'rgba(244, 114, 182, 0.45)';
    targetCtx.beginPath();
    targetCtx.arc(-9, -42, 3, 0, Math.PI * 2);
    targetCtx.arc(9, -42, 3, 0, Math.PI * 2);
    targetCtx.fill();

    // Mouth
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

    // 7. Front Hair Cap, Bangs & Side-Framing Locks (Strictly above eyes at y=-46)
    targetCtx.fillStyle = hairFill;
    targetCtx.strokeStyle = hairStroke;
    targetCtx.lineWidth = 1.4;

    // Sculpted crown & scalloped bangs resting cleanly on the forehead (lowest tip y = -49.5)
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
      // Inward-curled cheek-framing bob tips outside the face contour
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
      // Slender face-framing front locks draping down past the collar outside the apron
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
      // Neat tapered sideburns tucked beside the temples
      [-1, 1].forEach((dir) => {
        targetCtx.beginPath();
        targetCtx.moveTo(dir * 15.5, -51);
        targetCtx.lineTo(dir * 17.5, -43);
        targetCtx.lineTo(dir * 14.5, -43);
        targetCtx.closePath();
        targetCtx.fill();
      });
    }

    // 8. Headwear (Adjusted cleanly so it never clips through Cloud Bun or bangs)
    if (look.headwear === 'Mini Crown') {
      const crownY = hasBun ? -59.5 : -63;
      const crownScale = hasBun ? 0.85 : 1;
      targetCtx.save();
      targetCtx.translate(0, crownY);
      targetCtx.scale(crownScale, crownScale);
      targetCtx.fillStyle = '#fbbf24';
      targetCtx.strokeStyle = '#b45309';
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
    } else if (look.headwear === 'Ribbon Bow') {
      // Placed at the base of the bun when Cloud Bun is active, or on the crown otherwise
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
      // Cute golden star hairpin clipped cleanly on the left temple fringe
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

    // 9. Floating Halo (Lifted slightly when Cloud Bun is active so it never clips the bun)
    const haloY = hasBun ? -81 : -76;
    targetCtx.strokeStyle = look.halo === 'Starry Halo' ? '#38bdf8' : look.halo === 'Heart Halo' ? '#f472b6' : '#fbbf24';
    targetCtx.lineWidth = 2.5;
    targetCtx.beginPath();
    targetCtx.ellipse(0, haloY, 12, 3.8, 0, 0, Math.PI * 2);
    targetCtx.stroke();

    if (look.halo === 'Double Ring') {
      targetCtx.lineWidth = 1.6;
      targetCtx.beginPath();
      targetCtx.ellipse(0, haloY - 4, 9, 2.8, 0, 0, Math.PI * 2);
      targetCtx.stroke();
    } else if (look.halo === 'Starry Halo') {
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
    const by = 46;
    const bw = 208;
    const bh = 104;

    if (loadedSprites.menu_board) {
      ctx.drawImage(loadedSprites.menu_board, bx, by, bw, bh);
    } else {
      // Gilded wooden frame + cozy chalkboard backing behind the bakery counter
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

    // Menu Board Header
    ctx.fillStyle = '#fde68a';
    ctx.font = 'bold 10px Trebuchet MS, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('📋 BAKERY & CAFÉ MENU', bx + bw / 2, by + 17);

    // List all 5 menu choices — highlighting unlocked items & showing locked slots
    DATA.drinks.forEach((d, idx) => {
      const rowY = by + 31 + idx * 14.5;
      const lvl = state.drinks[d.id] || 0;
      const unlocked = lvl > 0;
      const isFeatured = state.featuredDrink === d.id;

      ctx.textAlign = 'left';
      if (unlocked) {
        ctx.fillStyle = isFeatured ? '#fde047' : '#fdf4ff';
        ctx.font = isFeatured ? 'bold 10px Trebuchet MS, sans-serif' : '10px Trebuchet MS, sans-serif';
        const label = `${d.icon} ${d.name}${isFeatured ? ' ★' : ''}`;
        ctx.fillText(label, bx + 11, rowY);

        ctx.textAlign = 'right';
        ctx.fillStyle = '#6ee7b7';
        ctx.font = 'bold 9.5px sans-serif';
        ctx.fillText(`${fmt(d.baseVal * lvl)}✨`, bx + bw - 11, rowY);
      } else {
        ctx.fillStyle = '#7c6f91';
        ctx.font = 'italic 9.5px Trebuchet MS, sans-serif';
        ctx.fillText(`🔒 ??? (Locked)`, bx + 13, rowY);
      }
    });
  }

  function drawBakeryCounterAndPastryCase() {
    // 1. Half-Height Bakery Order Counter (left side: x=20..118, y=174..218)
    if (loadedSprites.bakery_counter) {
      ctx.drawImage(loadedSprites.bakery_counter, 20, 170, 98, 52);
    } else {
      // Half-height warm oak body
      ctx.fillStyle = '#d97706';
      ctx.strokeStyle = '#92400e';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(20, 182, 98, 36, [4, 0, 0, 10]);
      ctx.fill();
      ctx.stroke();

      // Vertical wood slats on half-height counter
      ctx.strokeStyle = '#b45309';
      ctx.lineWidth = 1.5;
      [42, 66, 90].forEach((sx) => {
        ctx.beginPath();
        ctx.moveTo(sx, 184);
        ctx.lineTo(sx, 216);
        ctx.stroke();
      });

      // Cream marble counter top
      ctx.fillStyle = '#fffbeb';
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(18, 174, 100, 11, 5);
      ctx.fill();
      ctx.stroke();

      // Cute pastel register & order bell on top
      ctx.fillStyle = '#f472b6';
      ctx.beginPath();
      ctx.roundRect(36, 162, 22, 13, 4);
      ctx.fill();
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(82, 171, 5, Math.PI, 0);
      ctx.fill();
    }

    // 2. Glass Baked Goods Display Case attached to the right (x=118..228, y=166..218)
    if (loadedSprites.pastry_case) {
      ctx.drawImage(loadedSprites.pastry_case, 118, 164, 110, 56);
    } else {
      // Base cabinet
      ctx.fillStyle = '#f59e0b';
      ctx.strokeStyle = '#92400e';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(118, 198, 110, 20, [0, 4, 10, 0]);
      ctx.fill();
      ctx.stroke();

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

      // Baked goods inside the case (top shelf & bottom shelf)
      ctx.font = '13px sans-serif';
      ctx.textAlign = 'center';
      const topPastries = ['🥐', '🧁', '🍩'];
      topPastries.forEach((icon, i) => ctx.fillText(icon, 138 + i * 34, 179));

      const botPastries = ['🍰', '🥧', '🍪'];
      botPastries.forEach((icon, i) => ctx.fillText(icon, 138 + i * 34, 196));
    }
  }

  function drawSingleBooth(b, idx, activeCount) {
    const unlocked = idx < activeCount;
    ctx.save();
    ctx.translate(b.x, b.y);

    if (!unlocked) {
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
      ctx.fillText(`Booth #${b.num} (Locked)`, 0, 4);
      ctx.restore();
      return;
    }

    // Plush Booth Sofas
    ctx.fillStyle = '#f472b6';
    ctx.beginPath();
    ctx.roundRect(-52, -32, 104, 22, 8);
    ctx.roundRect(-52, 12, 104, 22, 8);
    ctx.fill();

    // Table Top
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#e9d5ff';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(-48, -14, 96, 30, 8);
    ctx.fill();
    ctx.stroke();

    // Booth Number Badge
    ctx.fillStyle = '#6d28d9';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`#${b.num}`, 0, 5);

    // Seated Guest (appears once guest finishes walking from bakery counter to booth)
    if (b.status === 'waitingDrink' || b.status === 'sipping') {
      drawChibiCharacter(
        ctx,
        -24,
        -6,
        {
          skin: '#ffe7d6',
          hairColor: '#fef08a',
          hairStyle: 'Cloud Bun',
          outfitColor: '#60a5fa',
          halo: 'Classic Gold',
          wings: 'Mini Fluff'
        },
        { scale: 0.72, spriteKey: b.guestType }
      );
    }

    // Status Comic Speech Bubble
    if (b.status === 'walkingToBooth') {
      ctx.fillStyle = '#f3e8ff';
      ctx.beginPath();
      ctx.roundRect(-24, -56, 56, 20, 9);
      ctx.fill();
      ctx.fillStyle = '#6d28d9';
      ctx.font = 'bold 10px sans-serif';
      ctx.fillText('Reserved', 4, -43);
    } else if (b.status === 'waitingDrink') {
      const d = DATA.drinks.find((x) => x.id === b.drinkId) || DATA.drinks[0];
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#8b5cf6';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-18, -62, 54, 24, 10);
      ctx.fill();
      ctx.stroke();
      ctx.font = '14px sans-serif';
      ctx.fillText(d.icon, 9, -45);
    } else if (b.status === 'sipping') {
      ctx.fillStyle = '#ecfdf5';
      ctx.beginPath();
      ctx.roundRect(-16, -58, 48, 20, 9);
      ctx.fill();
      ctx.fillStyle = '#059669';
      ctx.font = 'bold 11px sans-serif';
      ctx.fillText('☕ Yum!', 8, -44);
    } else if (b.status === 'dirty') {
      ctx.fillStyle = '#ffe4e6';
      ctx.strokeStyle = '#f43f5e';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-24, -60, 62, 24, 10);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#be123c';
      ctx.font = 'bold 11px sans-serif';
      ctx.fillText('🍽️✨ Bus', 7, -44);
    }

    ctx.restore();
  }

  function renderCafe() {
    const loc = getLocation();
    const W = canvas.width;
    const H = canvas.height;

    // 1. Location Backdrop
    if (loadedSprites[loc.spriteKey]) {
      ctx.drawImage(loadedSprites[loc.spriteKey], 0, 0, W, H);
    } else {
      const skyGrad = ctx.createLinearGradient(0, 0, 0, 165);
      skyGrad.addColorStop(0, loc.skyTop);
      skyGrad.addColorStop(1, loc.skyBot);
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, W, 165);

      ctx.fillStyle = loc.wallColor;
      ctx.fillRect(0, 0, W, 165);

      // Arched Sky Windows along center-right back wall
      [330, 505, 680].forEach((wx) => {
        ctx.fillStyle = skyGrad;
        ctx.beginPath();
        ctx.arc(wx, 68, 40, Math.PI, 0);
        ctx.lineTo(wx + 40, 120);
        ctx.lineTo(wx - 40, 120);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 3.5;
        ctx.stroke();
      });

      // Checkered 2.5D Floor
      const tileW = 60;
      const tileH = 44;
      for (let row = 0; row < 9; row++) {
        for (let col = 0; col < 15; col++) {
          ctx.fillStyle = (row + col) % 2 === 0 ? loc.floorA : loc.floorB;
          ctx.fillRect(col * tileW, 165 + row * tileH, tileW, tileH);
        }
      }
    }

    // 2. Wooden Café Signboard (Top Center-Right)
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

    // 3. Menu Board Mounted Behind the Bakery Counter (Left Backwall)
    drawMenuBoard();

    // 4. Coffee Machines & Unlocks on a Counter Against the Backwall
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

    // Backwall Counter Coaster Slots & Prepared Drinks
    COUNTER_SLOTS.forEach((slot) => {
      ctx.fillStyle = '#fde68a';
      ctx.beginPath();
      ctx.ellipse(slot.x, slot.y, 15, 6, 0, 0, Math.PI * 2);
      ctx.fill();
    });

    sim.counterDrinks.forEach((cd) => {
      const d = DATA.drinks.find((x) => x.id === cd.drinkId) || DATA.drinks[0];
      ctx.font = '21px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(d.icon, cd.x, cd.y + 4);
      ctx.fillStyle = '#4c1d95';
      ctx.font = 'bold 10px sans-serif';
      ctx.fillText(`#${cd.boothId + 1}`, cd.x, cd.y - 13);
    });

    // 5. Right-Side Crystal Bussing Station / Dish Tub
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

    // 6. Left-Side Queue Line Leading Up to the Half-Height Bakery Counter
    ctx.fillStyle = '#fbcfe8';
    ctx.fillRect(36, 224, 64, 286);
    ctx.strokeStyle = '#f472b6';
    ctx.lineWidth = 2;
    ctx.strokeRect(36, 224, 64, 286);

    // Entrance welcome mat & directional chevron arrows leading to the bakery counter
    ctx.fillStyle = '#f43f5e';
    ctx.beginPath();
    ctx.roundRect(42, 494, 52, 14, 5);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 9px sans-serif';
    ctx.fillText('ENTER ▲', 68, 504);

    // 7. Manager Aisle-Routed Queue Path & Numbered Golden Target Rings (1, 2, 3...)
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

    // 8. 2.5D Y-Depth-Sorted Renderables (Bakery Counter + Booths + NPCs + Staff + Manager)
    const activeCount = getActiveBoothCount();
    const drawList = [];

    // Half-height bakery counter + baked goods case (depth-sorted so Manager behind it renders properly!)
    drawList.push({
      sortY: 196,
      draw: () => drawBakeryCounterAndPastryCase()
    });

    // 6 Diner Booths
    sim.booths.forEach((b, idx) => {
      drawList.push({
        sortY: b.y + 8,
        draw: () => drawSingleBooth(b, idx, activeCount)
      });
    });

    // Left-side Queue NPCs lining up to the bakery counter
    sim.queueGuests.forEach((g, idx) => {
      drawList.push({
        sortY: g.y,
        draw: () => {
          drawChibiCharacter(
            ctx,
            g.x,
            g.y,
            {
              skin: '#ffe7d6',
              hairColor: idx % 2 === 0 ? '#93c5fd' : '#f9a8d4',
              hairStyle: 'Fluffy Bob',
              outfitColor: idx % 2 === 0 ? '#a78bfa' : '#34d399',
              halo: 'Classic Gold',
              wings: 'Mini Fluff'
            },
            { scale: 0.78, spriteKey: g.type }
          );

          // Front NPC at the bakery counter shows their chosen menu order bubble
          if (idx === 0 && Math.abs(g.y - QUEUE_FRONT_Y) < 16) {
            const d = DATA.drinks.find((x) => x.id === g.drinkId) || DATA.drinks[0];
            ctx.fillStyle = '#fef08a';
            ctx.strokeStyle = '#d97706';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.roundRect(g.x - 26, g.y - 72, 54, 22, 9);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#92400e';
            ctx.font = 'bold 11px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(`❗${d.icon}`, g.x + 1, g.y - 57);
          }
        }
      });
    });

    // NPCs walking from the bakery counter around the tables to their assigned booth
    sim.walkingGuests.forEach((wg) => {
      drawList.push({
        sortY: wg.y,
        draw: () => {
          drawChibiCharacter(
            ctx,
            wg.x,
            wg.y,
            {
              skin: '#ffe7d6',
              hairColor: '#fef08a',
              hairStyle: 'Cloud Bun',
              outfitColor: '#60a5fa',
              halo: 'Classic Gold',
              wings: 'Mini Fluff'
            },
            { scale: 0.78, spriteKey: wg.type }
          );
        }
      });
    });

    // Autonomous Staff Angels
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

    // Custom Manager Avatar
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

    // 9. Drifting Golden Feather Wisps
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

    // 10. Floating Feedback Popups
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
  // 8. MANAGEMENT TABS UI
  // ---------------------------------------------------------------------------
  let activeTab = 'machines';

  function renderActiveTab() {
    const container = document.getElementById('tabContent');
    if (!container) return;

    if (activeTab === 'machines') {
      container.innerHTML =
        `<div class="section-intro"><span>⚙️ Upgrade coffee machines on the backwall counter to boost <strong>✨ Starlight/s</strong>.</span></div>` +
        DATA.machines
          .map((m) => {
            const lvl = state.machines[m.id] || 0;
            const cost = getMachineCost(m);
            const canBuy = state.starlight >= cost;
            return `
              <div class="item-card">
                <div class="item-info">
                  <div class="item-icon">${m.icon}</div>
                  <div>
                    <div class="item-title">${m.name} <span class="lvl-tag">Lv.${lvl}</span></div>
                    <div class="item-desc">${m.desc}</div>
                    <div class="item-stat">+${fmt(m.baseStarlight)} base ✨/s</div>
                  </div>
                </div>
                <div class="item-actions">
                  <button class="btn-buy" data-action="buy-machine" data-id="${m.id}" ${canBuy ? '' : 'disabled'}>
                    Upgrade • ${fmt(cost)} ✨
                  </button>
                </div>
              </div>`;
          })
          .join('');
      return;
    }

    if (activeTab === 'furniture') {
      container.innerHTML =
        `<div class="section-intro"><span>🛋️ Furnish your bakery &amp; dining room to unlock booths and grow <strong>💖 Serenity/s</strong>.</span></div>` +
        DATA.furniture
          .map((f) => {
            const lvl = state.furniture[f.id] || 0;
            const maxed = lvl >= f.maxLevel;
            const cost = getFurnitureCost(f);
            const canBuy = !maxed && state.serenity >= cost;
            return `
              <div class="item-card">
                <div class="item-info">
                  <div class="item-icon">${f.icon}</div>
                  <div>
                    <div class="item-title">${f.name} <span class="lvl-tag">Lv.${lvl}/${f.maxLevel}</span></div>
                    <div class="item-desc">${f.desc}</div>
                    <div class="item-stat">+${fmt(f.serenityPerSec)} base 💖/s</div>
                  </div>
                </div>
                <div class="item-actions">
                  <button class="btn-buy serenity-cost" data-action="buy-furniture" data-id="${f.id}" ${canBuy ? '' : 'disabled'}>
                    ${maxed ? 'Maxed' : `Buy • ${fmt(cost)} 💖`}
                  </button>
                </div>
              </div>`;
          })
          .join('');
      return;
    }

    if (activeTab === 'staff') {
      const staffCards = DATA.staff
        .map((s) => {
          const lvl = state.staff[s.id] || 0;
          const look = state.staffLook[s.id] || {};
          const cost = getStaffCost(s);
          const canBuy = state.starlight >= cost;
          const roleObj = DATA.creatorOptions.roles.find((r) => r.id === (look.role || 'all'));
          return `
            <div class="item-card">
              <div class="item-info">
                <div class="item-icon">👼</div>
                <div>
                  <div class="item-title">${look.name || s.defaultName} <span class="lvl-tag">${lvl > 0 ? 'Lv.' + lvl : 'Unhired'}</span></div>
                  <div class="item-desc">${s.title} • Role: <strong>${roleObj ? roleObj.name : 'All-Rounder'}</strong></div>
                  <div class="item-stat">+${s.offlinePct}% Offline Idle Rate when hired</div>
                </div>
              </div>
              <div class="item-actions">
                <button class="btn-buy" data-action="buy-staff" data-id="${s.id}" ${canBuy ? '' : 'disabled'}>
                  ${lvl === 0 ? 'Hire' : 'Train'} • ${fmt(cost)} ✨
                </button>
                <button class="btn-sub" data-action="customize-staff" data-id="${s.id}">🎨 Wardrobe</button>
              </div>
            </div>`;
        })
        .join('');

      const gearCards = DATA.gear
        .map((g) => {
          const lvl = state.gear[g.id] || 0;
          const maxed = lvl >= g.maxLevel;
          const cost = getGearCost(g);
          const canBuy = !maxed && state.serenity >= cost;
          return `
            <div class="item-card">
              <div class="item-info">
                <div class="item-icon">${g.icon}</div>
                <div>
                  <div class="item-title">${g.name} <span class="lvl-tag">Lv.${lvl}/${g.maxLevel}</span></div>
                  <div class="item-desc">${g.desc}</div>
                </div>
              </div>
              <div class="item-actions">
                <button class="btn-buy serenity-cost" data-action="buy-gear" data-id="${g.id}" ${canBuy ? '' : 'disabled'}>
                  ${maxed ? 'Maxed' : `Craft • ${fmt(cost)} 💖`}
                </button>
              </div>
            </div>`;
        })
        .join('');

      container.innerHTML =
        `<div class="section-intro">
          <span>👑 Manager handles manual clicks; hired Angels run idle automation.</span>
          <button class="btn-sub" data-action="customize-manager">👑 Edit Manager</button>
        </div>` +
        staffCards +
        gearCards;
      return;
    }

    if (activeTab === 'locations') {
      const featherGain = Math.floor(Math.sqrt((state.starlight + state.serenity) / 25000));
      container.innerHTML =
        `<div class="section-intro"><span>🏰 Unlock higher-tier celestial venues to multiply all café earnings.</span></div>` +
        DATA.locations
          .map((loc) => {
            const unlocked = state.unlockedLocations.includes(loc.id);
            const isCurrent = state.locationId === loc.id;
            const canUnlock = !unlocked && state.serenity >= loc.cost;
            return `
              <div class="item-card ${isCurrent ? 'active-loc' : ''}">
                <div class="item-info">
                  <div class="item-icon">${loc.icon}</div>
                  <div>
                    <div class="item-title">${loc.name} ${isCurrent ? '<span class="lvl-tag">Active</span>' : ''}</div>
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
                      : `<button class="btn-buy serenity-cost" data-action="unlock-loc" data-id="${loc.id}" ${canUnlock ? '' : 'disabled'}>Unlock • ${fmt(loc.cost)} 💖</button>`
                  }
                </div>
              </div>`;
          })
          .join('') +
        `<div class="ascend-box">
          <h4>🪶 Celestial Ascension</h4>
          <p>Ascend to reset café currency, machines &amp; venues in exchange for <strong>+${featherGain} Golden Feathers</strong> (+15% permanent output each). Your Manager &amp; Staff looks stay forever.</p>
          <button class="btn-primary" data-action="ascend" ${featherGain >= 1 ? '' : 'disabled'}>
            ${featherGain >= 1 ? `Ascend for +${featherGain} 🪶` : 'Earn 25K total ✨+💖 to Ascend'}
          </button>
        </div>`;
      return;
    }

    if (activeTab === 'menu') {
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
        .map((d) => {
          const lvl = state.drinks[d.id] || 0;
          const cost = getDrinkUpgradeCost(d);
          const canBuy = state.starlight >= cost;
          const isFeatured = state.featuredDrink === d.id;
          return `
            <div class="item-card ${isFeatured ? 'featured-drink' : ''}">
              <div class="item-info">
                <div class="item-icon">${d.icon}</div>
                <div>
                  <div class="item-title">${d.name} <span class="lvl-tag">${lvl > 0 ? 'Recipe Lv.' + lvl : 'Locked'}</span></div>
                  <div class="item-stat">Menu Board Value: ${fmt(d.baseVal * Math.max(1, lvl))} ✨</div>
                </div>
              </div>
              <div class="item-actions">
                <button class="btn-buy" data-action="upgrade-drink" data-id="${d.id}" ${canBuy ? '' : 'disabled'}>
                  ${lvl === 0 ? 'Unlock' : 'Refine'} • ${fmt(cost)} ✨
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
        `<div class="section-intro"><span>📜 Unlocked recipes appear live on the <strong>Menu Board</strong> behind your bakery counter!</span></div>
         <div class="strategy-grid">${stratHtml}</div>` +
        drinkHtml;
    }
  }

  document.getElementById('tabContent').addEventListener('click', (evt) => {
    const btn = evt.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;
    const id = btn.dataset.id;

    if (action === 'buy-machine') {
      const m = DATA.machines.find((x) => x.id === id);
      const cost = getMachineCost(m);
      if (m && state.starlight >= cost) {
        state.starlight -= cost;
        state.machines[id] = (state.machines[id] || 0) + 1;
      }
    } else if (action === 'buy-furniture') {
      const f = DATA.furniture.find((x) => x.id === id);
      const cost = getFurnitureCost(f);
      if (f && (state.furniture[id] || 0) < f.maxLevel && state.serenity >= cost) {
        state.serenity -= cost;
        state.furniture[id] = (state.furniture[id] || 0) + 1;
      }
    } else if (action === 'buy-staff') {
      const s = DATA.staff.find((x) => x.id === id);
      const cost = getStaffCost(s);
      if (s && state.starlight >= cost) {
        state.starlight -= cost;
        state.staff[id] = (state.staff[id] || 0) + 1;
        syncStaffActors();
      }
    } else if (action === 'buy-gear') {
      const g = DATA.gear.find((x) => x.id === id);
      const cost = getGearCost(g);
      if (g && (state.gear[id] || 0) < g.maxLevel && state.serenity >= cost) {
        state.serenity -= cost;
        state.gear[id] = (state.gear[id] || 0) + 1;
      }
    } else if (action === 'unlock-loc') {
      const loc = DATA.locations.find((x) => x.id === id);
      if (loc && !state.unlockedLocations.includes(id) && state.serenity >= loc.cost) {
        state.serenity -= loc.cost;
        state.unlockedLocations.push(id);
        state.locationId = id;
      }
    } else if (action === 'switch-loc') {
      if (state.unlockedLocations.includes(id)) state.locationId = id;
    } else if (action === 'upgrade-drink') {
      const d = DATA.drinks.find((x) => x.id === id);
      const cost = getDrinkUpgradeCost(d);
      if (d && state.starlight >= cost) {
        state.starlight -= cost;
        state.drinks[id] = (state.drinks[id] || 0) + 1;
        if (state.drinks[id] === 1) state.featuredDrink = id;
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
        const keepMgr = Object.assign({}, state.managerLook);
        const keepStaffLook = JSON.parse(JSON.stringify(state.staffLook));
        state = createDefaultState();
        state.feathers = keepFeathers;
        state.managerLook = keepMgr;
        state.staffLook = keepStaffLook;
        sim.managerActor.queue = [];
        sim.managerActor.hands = [];
        sim.managerActor._navWaypoints = [];
        sim.counterDrinks = [];
        sim.queueGuests = [];
        sim.walkingGuests = [];
        sim.booths.forEach((b) => {
          b.status = 'empty';
          b.claimedBy = null;
        });
      }
    }

    saveGame();
    updateHud();
    renderActiveTab();
  });

  // ---------------------------------------------------------------------------
  // 9. MANAGER CREATOR & STAFF WARDROBE STUDIO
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
        .map(
          (v) =>
            `<button class="chip ${look[field] === v ? 'active' : ''}" data-field="${field}" data-val="${v}">${v}</button>`
        )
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
    if (!btn) return;
    const look = getStudioLookObj();
    look[btn.dataset.field] = btn.dataset.val;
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
    document.getElementById('offlineModal').classList.remove('hidden');
  }

  function updateHud() {
    const loc = getLocation();
    document.getElementById('headerCafeTitle').textContent = state.managerLook.cafeName || 'Cloud Nine Café';
    document.getElementById('headerSubtitle').textContent = `${loc.name} • ${state.managerLook.title} (${state.managerLook.name})`;

    document.getElementById('valStarlight').textContent = fmt(state.starlight);
    document.getElementById('rateStarlight').textContent = `(+${fmt(getStarlightPerSec())}/s)`;
    document.getElementById('valSerenity').textContent = fmt(state.serenity);
    document.getElementById('rateSerenity').textContent = `(+${fmt(getSerenityPerSec())}/s)`;
    document.getElementById('valFeathers').textContent = fmt(state.feathers);

    document.getElementById('hudLocation').textContent = `${loc.icon} ${loc.name}`;
    document.getElementById('hudCombo').textContent = `🔥 Combo x${sim.combo.toFixed(1)}`;
    const mgr = sim.managerActor;
    document.getElementById('hudManagerStatus').textContent = `👑 Manager: ${mgr.statusText} (Queue: ${mgr.queue.length}/${CFG.maxManagerQueue})`;
  }

  canvas.addEventListener('click', handleCanvasClick);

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
    sim.queueGuests.forEach((g) => {
      if (g.claimedBy === 'manager') g.claimedBy = null;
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
    sim.queueGuests = [];
    sim.walkingGuests = [];
    sim.booths.forEach((b) => {
      b.status = 'empty';
      b.claimedBy = null;
    });
    saveGame('🔄 Reset Complete');
    updateHud();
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
  spawnGuest();
  checkOfflineProgress();
  updateHud();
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
        renderActiveTab();
      }
    } catch (err) {
      console.error('Cloud Nine Café frame error:', err);
    }

    requestAnimationFrame(loop);
  }

  requestAnimationFrame(loop);
})();
