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
  version: '1.5.0-bakery',
  saveKey: 'cloudNineCafe_master_v1',
  autosaveIntervalMs: 5000,
  maxOfflineSeconds: 86400, // 24 hours offline idle cap
  minOfflineModalSeconds: 10,
  maxManagerQueue: 6,
  // Set to true once you place PNGs named <key>.png inside ./assets/
  autoLoadFromAssetsFolder: false
};

/**
 * 2D Hand-Drawn Sprite Manifest
 * When `src` is null (and autoLoadFromAssetsFolder is false), the engine renders crisp
 * 2D storybook vector art automatically. Set `src: './assets/your_sprite.png'` anytime.
 */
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
  booth_empty:     { src: null, w: 120, h: 90,  label: 'Empty Diner Booth' },
  booth_dirty:     { src: null, w: 120, h: 90,  label: 'Booth with Dirty Dishes' },
  dish_tub:        { src: null, w: 76,  h: 82,  label: 'Crystal Bussing Station' },

  // Coffee Machines on Backwall Counter (64 x 64)
  machine_drip:    { src: null, w: 64, h: 64, label: 'Cloud Drip Brewer' },
  machine_espresso:{ src: null, w: 64, h: 64, label: 'Halo Espresso Press' },
  machine_steamer: { src: null, w: 64, h: 64, label: 'Starlight Steamer' },
  machine_coldbrew:{ src: null, w: 64, h: 64, label: 'Seraphim Cold-Brew Tower' },
  machine_foam:    { src: null, w: 64, h: 64, label: 'Cherubim Foam Crafter' },
  machine_nectar:  { src: null, w: 64, h: 64, label: 'Celestial Nectar Reactor' },

  // Signature Drinks & Bakery Menu Choices (40 x 40)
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
      desc: 'Glass-domed botanical bakery bathed in shimmering twilight.'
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
      desc: 'Marble colonnades, golden pastry cases, and warm morning rays.'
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
      desc: 'The crown jewel of the heavens with crystalline chandeliers.'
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
      brewSpeedBonus: 0.04,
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
      brewSpeedBonus: 0.05,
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
      brewSpeedBonus: 0.06,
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
      brewSpeedBonus: 0.07,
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
      brewSpeedBonus: 0.08,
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
      brewSpeedBonus: 0.1,
      initialLevel: 0,
      desc: 'Infuses pure astral harmony directly into every roast.'
    }
  ],

  furniture: [
    {
      id: 'booths',
      name: 'Velvet Cloud Booths',
      icon: '🛋️',
      baseCost: 60,
      costScale: 2.35,
      maxLevel: 4, // Starts at 2 booths + up to 4 upgrades = 6 total booths
      serenityPerSec: 2.2,
      desc: 'Adds a new diner booth (up to 6 booths) and boosts Serenity.'
    },
    {
      id: 'podium',
      name: 'Bakery Pastry Case Tier',
      icon: '🥐',
      baseCost: 85,
      costScale: 1.55,
      maxLevel: 15,
      serenityPerSec: 3.5,
      patienceBonus: 0.06,
      desc: 'Stocks the glass bakery case with fresh celestial pastries.'
    },
    {
      id: 'dishtub',
      name: 'Crystal Bussing Station',
      icon: '🫧',
      baseCost: 140,
      costScale: 1.58,
      maxLevel: 15,
      serenityPerSec: 5.0,
      busSpeedBonus: 0.08,
      desc: 'Auto-polishes dishes faster for quicker booth turnover.'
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
      desc: 'Plays gentle lullabies that multiply Serenity tips.'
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
      desc: 'Eager little angel who greets guests at the bakery counter.'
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
      desc: 'Graceful barista who runs drinks from the backwall counter.'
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
      desc: 'Dashes between booths and the bussing station at wind speed.'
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
      desc: 'Radiant floor leader maximizing idle tips and offline yield.'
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

  drinks: [
    { id: 'latte',      name: 'Cloud Latte',      icon: '☕', spriteKey: 'drink_latte',      baseVal: 12,  unlockCost: 0,    upgradeCost: 45 },
    { id: 'cappuccino', name: 'Halo Cappuccino',  icon: '🥐', spriteKey: 'drink_cappuccino', baseVal: 28,  unlockCost: 180,  upgradeCost: 160 },
    { id: 'matcha',     name: 'Starlight Matcha', icon: '🍵', spriteKey: 'drink_matcha',     baseVal: 65,  unlockCost: 850,  upgradeCost: 620 },
    { id: 'mocha',      name: 'Seraphim Mocha',   icon: '🍰', spriteKey: 'drink_mocha',      baseVal: 155, unlockCost: 4200, upgradeCost: 2600 },
    { id: 'frappe',     name: 'Ambrosia Frappé',  icon: '🍨', spriteKey: 'drink_frappe',     baseVal: 390, unlockCost: 19000,upgradeCost: 11000 }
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
    headwear: ['None', 'Café Visor', 'Mini Crown', 'Ribbon Bow', 'Star Clip'],
    halos: ['Classic Gold', 'Double Ring', 'Starry Halo', 'Heart Halo'],
    wings: ['Feathered Cherub', 'Seraph Tri-Wing', 'Starlight Gossamer', 'Mini Fluff'],
    expressions: ['Cheerful Smile', 'Wink & Sparkle', 'Cozy Calm', 'Determined']
  }
};
