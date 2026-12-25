/**
 * CLOUD NINE CAFÉ — MASTER CONFIGURATION & 2D HAND-DRAWN ART MANIFEST
 * -------------------------------------------------------------------
 * Creator Maintenance File:
 * 1. Adjust balance constants, autosave intervals, and offline caps in MASTER_CONFIG.
 * 2. Add your 2D hand-drawn PNG sprites into ./assets/ and set `src` in MASTER_ART_MANIFEST
 *    (or set `autoLoadFromAssetsFolder: true` to load ./assets/<key>.png automatically).
 * 3. Players have zero access to file uploaders or dev tools; only your committed repository
 *    files are served.
 */

window.MASTER_CONFIG = {
  version: '2.5.0-live-update-alert',
  liveUrl: 'https://kikkitheangel.github.io/Cloud-Nine-Cafe/',
  saveKey: 'cloudNineCafe_master_v1',
  autosaveIntervalMs: 900000, // 15 minutes (15 * 60 * 1000 ms)
  maxOfflineSeconds: 86400,   // 24 hours offline/background idle cap
  minOfflineModalSeconds: 10,
  unfocusedFps: 12,           // Lightweight frame cap when window is unfocused
  maxManagerQueue: 6,
  maxPartySize: 4,
  ovenBakeSeconds: 4.5,
  pastryBatchYield: 3,
  // Set to true once you place PNGs named <key>.png inside ./assets/
  autoLoadFromAssetsFolder: false
};

window.MASTER_ART_MANIFEST = {
  // Locations (840 x 520)
  loc_patio:       { src: null, w: 840, h: 520, label: 'Cozy Cloud Patio Backdrop' },
  loc_conservatory:{ src: null, w: 840, h: 520, label: 'Starlight Conservatory Backdrop' },
  loc_sanctuary:   { src: null, w: 840, h: 520, label: 'Sunbeam Sanctuary Backdrop' },
  loc_palace:      { src: null, w: 840, h: 520, label: 'Astral Palace Café Backdrop' },

  // Characters (96 x 112, bottom-center anchored)
  manager:         { src: null, w: 96, h: 112, label: 'Manager (Cloud Keeper)' },
  angel_pip:       { src: null, w: 96, h: 112, label: 'Staff Angel: Pip' },
  angel_mina:      { src: null, w: 96, h: 112, label: 'Staff Angel: Mina' },
  angel_sora:      { src: null, w: 96, h: 112, label: 'Staff Angel: Sora' },
  angel_aurelia:   { src: null, w: 96, h: 112, label: 'Staff Angel: Aurelia' },

  // Bakery & Café Stations
  menu_board:      { src: null, w: 206, h: 102, label: 'Wall Menu Board' },
  bakery_counter:  { src: null, w: 98,  h: 52,  label: 'Half-Height Bakery Order Counter' },
  pastry_case:     { src: null, w: 110, h: 58,  label: 'Glass Baked Goods Display Case' },
  table_tier1:     { src: null, w: 110, h: 84,  label: 'Tier 1: Round 2-Seat Table' },
  table_tier2:     { src: null, w: 116, h: 88,  label: 'Tier 2: Clover 3-Seat Table' },
  booth_tier3:     { src: null, w: 120, h: 90,  label: 'Tier 3: Velvet 4-Seat Booth' },
  booth_tier4:     { src: null, w: 120, h: 90,  label: 'Tier 4+: Gilded 4-Seat Booth' },
  dish_tub:        { src: null, w: 76,  h: 82,  label: 'Crystal Bussing Station' },

  // Coffee Machines on Backwall Counter (64 x 64)
  machine_drip:    { src: null, w: 64, h: 64, label: 'Cloud Drip Brewer' },
  machine_espresso:{ src: null, w: 64, h: 64, label: 'Halo Espresso Press' },
  machine_steamer: { src: null, w: 64, h: 64, label: 'Starlight Steamer' },
  machine_coldbrew:{ src: null, w: 64, h: 64, label: 'Seraphim Cold-Brew Tower' },
  machine_foam:    { src: null, w: 64, h: 64, label: 'Cherubim Foam Crafter' },
  machine_nectar:  { src: null, w: 64, h: 64, label: 'Celestial Nectar Reactor' },

  // Signature & Location-Exclusive Drinks (40 x 40)
  drink_latte:     { src: null, w: 40, h: 40, label: 'Cloud Latte' },
  drink_cappuccino:{ src: null, w: 40, h: 40, label: 'Halo Cappuccino' },
  drink_matcha:    { src: null, w: 40, h: 40, label: 'Starlight Matcha' },
  drink_mocha:     { src: null, w: 40, h: 40, label: 'Seraphim Mocha' },
  drink_frappe:    { src: null, w: 40, h: 40, label: 'Ambrosia Frappé' },

  // Celestial Guests (80 x 96)
  guest_cherub:    { src: null, w: 80, h: 96, label: 'Guest: Dreamy Cherub' },
  guest_starling:  { src: null, w: 80, h: 96, label: 'Guest: Starling Traveler' },
  guest_sprite:    { src: null, w: 80, h: 96, label: 'Guest: Cloud Sprite' },
  guest_seraph:    { src: null, w: 80, h: 96, label: 'Guest: High Seraph' }
};

window.GAME_DATA = {
  locations: [
    {
      id: 'patio',
      name: 'Cozy Cloud Patio',
      icon: '☁️',
      spriteKey: 'loc_patio',
      cost: 0,
      starlightMult: 1.0,
      serenityMult: 1.0,
      skyTop: '#dbeafe',
      skyBot: '#fef3c7',
      floorA: '#fffbeb',
      floorB: '#fef3c7',
      wallColor: '#f5d0fe',
      desc: 'A sunlit starter bakery-café floating on soft cumulus clouds.'
    },
    {
      id: 'conservatory',
      name: 'Starlight Conservatory',
      icon: '🌟',
      spriteKey: 'loc_conservatory',
      cost: 1200,
      costType: 'serenity',
      starlightMult: 1.75,
      serenityMult: 1.6,
      skyTop: '#312e81',
      skyBot: '#818cf8',
      floorA: '#eef2ff',
      floorB: '#e0e7ff',
      wallColor: '#c7d2fe',
      desc: 'Glass-domed botanical bakery with hanging vines & twilight specials.'
    },
    {
      id: 'sanctuary',
      name: 'Sunbeam Sanctuary',
      icon: '🏛️',
      spriteKey: 'loc_sanctuary',
      cost: 15000,
      costType: 'serenity',
      starlightMult: 3.2,
      serenityMult: 2.8,
      skyTop: '#fed7aa',
      skyBot: '#fef08a',
      floorA: '#fff7ed',
      floorB: '#ffedd5',
      wallColor: '#fde68a',
      desc: 'Marble colonnades, golden sunbeams, and royal honey roasts.'
    },
    {
      id: 'palace',
      name: 'Astral Palace Café',
      icon: '👑',
      spriteKey: 'loc_palace',
      cost: 160000,
      costType: 'serenity',
      starlightMult: 6.5,
      serenityMult: 5.5,
      skyTop: '#4c1d95',
      skyBot: '#f472b6',
      floorA: '#fdf4ff',
      floorB: '#fae8ff',
      wallColor: '#f5d0fe',
      desc: 'Crystal chandeliers, nebula tiles, and celestial crown delicacies.'
    }
  ],

  machines: [
    {
      id: 'drip',
      name: 'Cloud Drip Brewer',
      icon: '☕',
      spriteKey: 'machine_drip',
      baseCost: 15,
      costScale: 1.38,
      baseStarlight: 2.5,
      initialLevel: 1,
      desc: 'Fluffy pour-over coffee filtered through cumulus mist.'
    },
    {
      id: 'espresso',
      name: 'Halo Espresso Press',
      icon: '⚡',
      spriteKey: 'machine_espresso',
      baseCost: 95,
      costScale: 1.42,
      baseStarlight: 11,
      initialLevel: 0,
      desc: 'High-pressure golden shots on the backwall counter.'
    },
    {
      id: 'steamer',
      name: 'Starlight Steamer',
      icon: '🥛',
      spriteKey: 'machine_steamer',
      baseCost: 480,
      costScale: 1.45,
      baseStarlight: 42,
      initialLevel: 0,
      desc: 'Whips stardust milk into velvety, glowing microfoam.'
    },
    {
      id: 'coldbrew',
      name: 'Seraphim Cold-Brew Tower',
      icon: '🧊',
      spriteKey: 'machine_coldbrew',
      baseCost: 2400,
      costScale: 1.48,
      baseStarlight: 165,
      initialLevel: 0,
      desc: 'Slow-drips glacial comet ice for crisp, refreshing pours.'
    },
    {
      id: 'foam',
      name: 'Cherubim Foam Crafter',
      icon: '🎨',
      spriteKey: 'machine_foam',
      baseCost: 12500,
      costScale: 1.5,
      baseStarlight: 620,
      initialLevel: 0,
      desc: 'Sculpts animated 3D latte-art wings atop every cup.'
    },
    {
      id: 'nectar',
      name: 'Celestial Nectar Reactor',
      icon: '✨',
      spriteKey: 'machine_nectar',
      baseCost: 68000,
      costScale: 1.54,
      baseStarlight: 2400,
      initialLevel: 0,
      desc: 'Infuses pure astral harmony directly into every roast.'
    }
  ],

  boothUpgrades: [
    { id: 'booth_1', boothIdx: 0, num: 1, name: 'Seating Spot #1', baseCost: 45,  costScale: 1.75, initialLevel: 1, baseSerenity: 1.8 },
    { id: 'booth_2', boothIdx: 1, num: 2, name: 'Seating Spot #2', baseCost: 65,  costScale: 1.78, initialLevel: 1, baseSerenity: 2.2 },
    { id: 'booth_3', boothIdx: 2, num: 3, name: 'Seating Spot #3', baseCost: 110, costScale: 1.80, initialLevel: 0, baseSerenity: 2.8 },
    { id: 'booth_4', boothIdx: 3, num: 4, name: 'Seating Spot #4', baseCost: 220, costScale: 1.82, initialLevel: 0, baseSerenity: 3.6 },
    { id: 'booth_5', boothIdx: 4, num: 5, name: 'Seating Spot #5', baseCost: 460, costScale: 1.85, initialLevel: 0, baseSerenity: 4.8 },
    { id: 'booth_6', boothIdx: 5, num: 6, name: 'Seating Spot #6', baseCost: 950, costScale: 1.88, initialLevel: 0, baseSerenity: 6.5 }
  ],

  furniture: [
    {
      id: 'podium',
      name: 'Bakery Pastry Case & Oven',
      icon: '🥐',
      baseCost: 85,
      costScale: 1.55,
      maxLevel: 15,
      serenityPerSec: 3.5,
      desc: '+2 case capacity & -0.22s bake time per level (down to 1.2s at Max Lv.15).'
    },
    {
      id: 'dishtub',
      name: 'Crystal Bussing Station',
      icon: '🫧',
      baseCost: 140,
      costScale: 1.58,
      maxLevel: 15,
      serenityPerSec: 5.0,
      desc: '+15% bussing 💖 tips per level & boosts passive Serenity.'
    },
    {
      id: 'windows',
      name: 'Sunlit Sky Windows',
      icon: '🪟',
      baseCost: 360,
      costScale: 1.62,
      maxLevel: 15,
      serenityPerSec: 11,
      desc: 'Panoramic heavenly vistas that keep every guest smiling.'
    },
    {
      id: 'harp',
      name: 'Gilded Harp Jukebox',
      icon: '🎵',
      baseCost: 1450,
      costScale: 1.65,
      maxLevel: 15,
      serenityPerSec: 34,
      desc: '+4% table 💖 tips per level & soothing lullaby Serenity.'
    },
    {
      id: 'fountain',
      name: 'Angelic Tip Fountain',
      icon: '⛲',
      baseCost: 6200,
      costScale: 1.7,
      maxLevel: 15,
      serenityPerSec: 105,
      desc: 'Wishing fountain overflowing with sparkling gratitude.'
    }
  ],

  staff: [
    {
      id: 'pip',
      defaultName: 'Pip',
      title: 'Bakery Counter Cashier',
      spriteKey: 'angel_pip',
      baseCost: 50,
      costScale: 1.52,
      speed: 145,
      offlinePct: 12,
      desc: 'Greets parties at the bakery counter.',
      milestones: [
        { lvl: 5,  label: 'Lv.5 Warm Greeting (+20% 💖)' },
        { lvl: 10, label: 'Lv.10 Auto-Stock Case (75%)' },
        { lvl: 15, label: 'Lv.15 VIP Charm (+1💎)' }
      ]
    },
    {
      id: 'mina',
      defaultName: 'Mina',
      title: 'Latte Art Prodigy',
      spriteKey: 'angel_mina',
      baseCost: 380,
      costScale: 1.56,
      speed: 175,
      offlinePct: 16,
      desc: 'Runs drinks from the backwall counter.',
      milestones: [
        { lvl: 5,  label: 'Lv.5 Dual-Tray (2 Cups)' },
        { lvl: 10, label: 'Lv.10 Latte Art (+25% ✨)' },
        { lvl: 15, label: 'Lv.15 Auto-Brew Surge' }
      ]
    },
    {
      id: 'sora',
      defaultName: 'Sora',
      title: 'Zephyr Express Courier',
      spriteKey: 'angel_sora',
      baseCost: 2200,
      costScale: 1.6,
      speed: 215,
      offlinePct: 20,
      desc: 'Dashes between tables and the bussing station.',
      milestones: [
        { lvl: 5,  label: 'Lv.5 Tailwind (+25% Spd)' },
        { lvl: 10, label: 'Lv.10 Dual-Bus Carry' },
        { lvl: 15, label: 'Lv.15 Instant Polish' }
      ]
    },
    {
      id: 'aurelia',
      defaultName: 'Aurelia',
      title: 'Archangel Floor Captain',
      spriteKey: 'angel_aurelia',
      baseCost: 14000,
      costScale: 1.65,
      speed: 255,
      offlinePct: 27,
      desc: 'Radiant floor leader maximizing tips & offline yield.',
      milestones: [
        { lvl: 5,  label: 'Lv.5 Team Tempo (+15%)' },
        { lvl: 10, label: 'Lv.10 Golden Tips (+30%)' },
        { lvl: 15, label: 'Lv.15 +20% Offline Rate' }
      ]
    }
  ],

  gear: [
    {
      id: 'slippers',
      name: 'Featherlight Slippers',
      icon: '👟',
      baseCost: 220,
      costScale: 1.85,
      maxLevel: 10,
      speedMult: 0.12,
      desc: '+12% flight speed for your Manager and all Staff Angels.'
    },
    {
      id: 'hourglass',
      name: 'Chrono Cloud Hourglass',
      icon: '⏳',
      baseCost: 950,
      costScale: 2.0,
      maxLevel: 10,
      offlineBonus: 2.5,
      desc: '+2.5% offline idle efficiency while the browser is closed.'
    }
  ],

  // 5 Core Recipes + 6 Venue-Exclusive Signature Recipes
  drinks: [
    { id: 'latte',      name: 'Cloud Latte',        icon: '☕', spriteKey: 'drink_latte',      baseVal: 12,   unlockCost: 0,     upgradeCost: 45,    venueId: null },
    { id: 'cappuccino', name: 'Halo Cappuccino',    icon: '🥐', spriteKey: 'drink_cappuccino', baseVal: 28,   unlockCost: 180,   upgradeCost: 160,   venueId: null },
    { id: 'matcha',     name: 'Starlight Matcha',   icon: '🍵', spriteKey: 'drink_matcha',     baseVal: 65,   unlockCost: 850,   upgradeCost: 620,   venueId: null },
    { id: 'mocha',      name: 'Seraphim Mocha',     icon: '🍰', spriteKey: 'drink_mocha',      baseVal: 155,  unlockCost: 4200,  upgradeCost: 2600,  venueId: null },
    { id: 'frappe',     name: 'Ambrosia Frappé',    icon: '🍨', spriteKey: 'drink_frappe',     baseVal: 390,  unlockCost: 19000, upgradeCost: 11000, venueId: null },
    // Venue-Exclusive Specials
    { id: 'moonberry',  name: 'Moonberry Tea',      icon: '🫐', spriteKey: 'drink_matcha',     baseVal: 520,  unlockCost: 24000, upgradeCost: 14000, venueId: 'conservatory', venueTag: '🌟 Conservatory' },
    { id: 'stardew',    name: 'Stardew Fizz',       icon: '🫧', spriteKey: 'drink_frappe',     baseVal: 980,  unlockCost: 48000, upgradeCost: 28000, venueId: 'conservatory', venueTag: '🌟 Conservatory' },
    { id: 'solstice',   name: 'Solstice Honey Brew',icon: '🍯', spriteKey: 'drink_latte',      baseVal: 2100, unlockCost: 110000,upgradeCost: 62000, venueId: 'sanctuary',    venueTag: '🏛️ Sanctuary' },
    { id: 'sunburst',   name: 'Sunburst Tartlet',   icon: '🥧', spriteKey: 'drink_cappuccino', baseVal: 4400, unlockCost: 240000,upgradeCost: 135000,venueId: 'sanctuary',    venueTag: '🏛️ Sanctuary' },
    { id: 'nebula',     name: 'Nebula Velvet Pour', icon: '🌌', spriteKey: 'drink_mocha',      baseVal: 9500, unlockCost: 520000,upgradeCost: 290000,venueId: 'palace',       venueTag: '👑 Palace' },
    { id: 'crown_elixir',name:'Crown Ambrosia',     icon: '👑', spriteKey: 'drink_frappe',     baseVal: 21000,unlockCost: 1200000,upgradeCost:680000,venueId: 'palace',       venueTag: '👑 Palace' }
  ],

  shardBlessings: [
    { id: 'vip_bell',    name: 'Golden VIP Bell',       icon: '🔔', baseCost: 2, costScale: 2, maxLevel: 5, desc: '+20% Starlight & Serenity from VIP Critics & Rush Waves.' },
    { id: 'oven_hearth', name: 'Eternal Hearth Flame',  icon: '🔥', baseCost: 2, costScale: 2, maxLevel: 5, desc: '+25% faster bakery oven baking & +25% pastry pairing bonus.' },
    { id: 'sky_prism',   name: 'Celestial Sky Prism',   icon: '🌈', baseCost: 3, costScale: 2, maxLevel: 5, desc: '+10s Sky Event duration & +20% Sky Event potency.' }
  ],

  strategies: [
    { id: 'balanced', name: '⚖️ Balanced',     starMult: 1.0,  serMult: 1.0,  speedMult: 1.0,  desc: 'Even flow' },
    { id: 'rush',     name: '⚡ Cloud Rush',   starMult: 1.25, serMult: 0.85, speedMult: 1.2,  desc: '+25% Starlight' },
    { id: 'artisan',  name: '💖 Artisan Pour', starMult: 0.9,  serMult: 1.35, speedMult: 0.92, desc: '+35% Serenity' }
  ],

  creatorOptions: {
    titles: ['Head Cloud Keeper', 'Starlight Baker', 'Archangel of Espresso', 'Cozy Café Founder', 'Celestial Host'],
    perks: [
      { id: 'hospitality', name: '💖 Warm Hospitality (+20% Serenity)', starMult: 1.0, serMult: 1.2, speedMult: 1.0 },
      { id: 'maestro',     name: '✨ Caffeine Maestro (+20% Starlight)', starMult: 1.2, serMult: 1.0, speedMult: 1.0 },
      { id: 'conductor',   name: '⚡ Dash Conductor (+22% Manager Speed)', starMult: 1.0, serMult: 1.0, speedMult: 1.22 },
      { id: 'dreamweaver', name: '🌙 Dreamweaver (+10% Offline Rate)', starMult: 1.05, serMult: 1.05, speedMult: 1.0 }
    ],
    roles: [
      { id: 'all',     name: 'All-Rounder' },
      { id: 'greeter', name: 'Bakery Counter' },
      { id: 'runner',  name: 'Express Runner' },
      { id: 'busser',  name: 'Busser & Closer' }
    ],
    skinTones: ['#ffe7d6', '#f7d0b6', '#e0a986', '#b97a56', '#7c4d34', '#f3e8ff'],
    hairColors: ['#fef08a', '#f9a8d4', '#93c5fd', '#c4b5fd', '#7c2d12', '#1e1b4b', '#ffffff'],
    outfitColors: ['#f472b6', '#8b5cf6', '#38bdf8', '#f59e0b', '#10b981', '#fb7185', '#6366f1'],
    hairStyles: ['Fluffy Bob', 'Twin Curls', 'Long Waves', 'Cloud Bun', 'Short Crop'],
    headwear: ['None', 'Café Visor', 'Mini Crown', 'Ribbon Bow', 'Star Clip', 'Critic Beret', 'Comet Tiara'],
    halos: ['Classic Gold', 'Double Ring', 'Starry Halo', 'Heart Halo', 'Astral Prism'],
    wings: ['Feathered Cherub', 'Seraph Tri-Wing', 'Starlight Gossamer', 'Mini Fluff', 'Seraphim Silk'],
    expressions: ['Cheerful Smile', 'Wink & Sparkle', 'Cozy Calm', 'Determined'],
    vipUnlocks: {
      'Critic Beret': { reqShardsEarned: 1, label: '⭐ Serve 1 VIP Critic' },
      'Astral Prism': { reqShardsEarned: 2, label: '⭐ Earn 2 💎 Shards' },
      'Seraphim Silk':{ reqShardsEarned: 4, label: '⭐ Earn 4 💎 Shards' },
      'Comet Tiara':  { reqStarRating: 4,   label: '⭐ Reach 4★ Café' }
    }
  }
};
