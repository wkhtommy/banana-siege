// All tunable numbers live here.
const CONFIG = {
  world: {
    width: 4000,
    height: 4000,
    seed: null,            // null = new random map each game; set a number for a fixed map
  },

  map: {
    trees: 110,
    rocks: 50,
    bushes: 70,
    decor: 900,            // grass tufts, flowers, pebbles (visual only)
    clearRadius: 380,      // open area around the start point
    edgeMargin: 120,       // keep obstacles this far from the map edge
  },

  player: {
    radius: 18,
    speed: 230,            // pixels per second
    sprintMultiplier: 1.65,
    accel: 14,             // higher = snappier movement
    maxStamina: 100,
    staminaDrain: 28,      // per second while sprinting
    staminaRegen: 22,      // per second while not sprinting
    staminaRegenDelay: 0.8,
    exhaustRecover: 0.3,   // after running out, can sprint again at 30% stamina
    bushSlow: 0.55,        // speed multiplier inside bushes
    maxHealth: 100,
    invulnTime: 0.5,       // seconds of safety after being hit
    hitKnockback: 140,     // how hard a hit shoves you
    pickupRadius: 90,      // bananas inside this range fly to you
  },

  // Weapons. `slot` is the number key that selects it; `price` is in bananas.
  weapons: {
    slingshot: {
      name: 'Slingshot',
      desc: 'Reliable single shots.',
      slot: 1,
      price: 0,
      damage: 25,
      fireRate: 2.6,       // shots per second
      magazine: 8,
      reloadTime: 1.1,     // seconds
      projectileSpeed: 950,
      range: 750,
      spread: 0.03,        // radians of random aim wobble
      pellets: 1,          // projectiles per shot
      pierce: 0,           // extra monkeys a shot can pass through
      knockback: 160,
      radius: 5,
      color: '#a3a39a',
    },
    blaster: {
      name: 'Banana Blaster',
      desc: 'Rapid fire. Hold the trigger and hose them down.',
      slot: 2,
      price: 40,
      damage: 12,
      fireRate: 9,
      magazine: 36,
      reloadTime: 1.8,
      projectileSpeed: 1150,
      range: 650,
      spread: 0.09,
      pellets: 1,
      pierce: 0,
      knockback: 50,
      radius: 4,
      color: '#ffd83d',
    },
    spreader: {
      name: 'Peel Spreader',
      desc: 'Shotgun blast of 7 peels. Brutal up close.',
      slot: 3,
      price: 90,
      damage: 13,
      fireRate: 1.5,
      magazine: 6,
      reloadTime: 1.6,
      projectileSpeed: 850,
      range: 400,
      spread: 0.32,
      pellets: 7,
      pierce: 0,
      knockback: 150,
      radius: 4,
      color: '#f2e08a',
    },
    coconut: {
      name: 'Coconut Launcher',
      desc: 'Lobs coconuts that explode and hit every monkey nearby.',
      slot: 4,
      price: 160,
      damage: 40,          // direct hit
      splashRadius: 95,
      splashDamage: 45,    // to everything in the blast (less at the edge)
      fireRate: 1.1,
      magazine: 4,
      reloadTime: 2.2,
      projectileSpeed: 620,
      range: 620,
      spread: 0.02,
      pellets: 1,
      pierce: 0,
      knockback: 220,
      radius: 8,
      color: '#7a5230',
    },
  },

  shop: {
    maxLevel: 5,           // each upgrade can be bought this many times
    priceGrowth: 1.6,      // each level costs this much more than the last
    weaponUpgrades: {
      damage:   { label: 'Damage',    per: 0.2,  base: 15 },  // +20% per level
      fireRate: { label: 'Fire rate', per: 0.15, base: 15 },  // +15% per level
      magazine: { label: 'Ammo',      per: 0.25, base: 12 },  // +25% per level
    },
    // Better weapons cost more to upgrade.
    weaponPriceScale: { slingshot: 1, blaster: 1.4, spreader: 1.6, coconut: 2 },
    playerUpgrades: {
      health:  { label: 'Max health',    per: 25,   base: 20 },  // +25 health
      speed:   { label: 'Move speed',    per: 0.07, base: 20 },  // +7%
      stamina: { label: 'Stamina',       per: 0.25, base: 15 },  // +25%
      magnet:  { label: 'Banana magnet', per: 40,   base: 12 },  // +40 px pickup range
    },
    healAmount: 50,
    healPrice: 12,
    barricadePrice: 10,
  },

  barricades: {
    maxPlaced: 12,         // walls on the map plus walls in your pocket
    hp: 220,
    length: 96,
    radius: 12,            // half the wall's thickness
    placeRange: 240,       // how far from you a wall can go
  },

  pickups: {
    bananaLife: 30,        // seconds before a dropped banana disappears
    collectRadius: 26,
    pullAccel: 1600,       // how quickly bananas speed up toward you
    pullMaxSpeed: 900,
  },

  effects: {
    maxParticles: 1500,
    maxDamageNumbers: 80,
  },

  monkeys: {
    maxAlive: 600,         // extra monkeys wait in the wave queue
    separation: 0.5,       // how firmly monkeys push apart (0..1)
    losRange: 650,         // within this range, check for a clear straight line to the player
    // behavior: 'chase' runs at you, 'ranged' keeps its distance and throws,
    // 'leap' crouches then dashes, 'boss' slams the ground and calls for backup.
    scamp: {
      name: 'Scamp',
      behavior: 'chase',
      radius: 13,
      hp: 18,
      speed: 150,
      damage: 6,
      attackCooldown: 0.9,
      reach: 6,            // extra distance at which it can hit you
      bananas: 1,          // bananas dropped when defeated
      body: '#7b4a26',
      head: '#8a5530',
      face: '#e8c39e',
      dark: '#3b220f',
    },
    brute: {
      name: 'Brute',
      behavior: 'chase',
      radius: 22,
      hp: 140,
      speed: 85,
      damage: 18,
      attackCooldown: 1.3,
      reach: 6,
      playerKnock: 2.6,    // hits shove you this many times harder than normal
      bananas: 4,
      body: '#4f3322',
      head: '#3f281a',
      face: '#b9957a',
      dark: '#1e120a',
    },
    flinger: {
      name: 'Flinger',
      behavior: 'ranged',
      radius: 12,
      hp: 28,
      speed: 135,
      damage: 5,
      attackCooldown: 1,
      reach: 6,
      bananas: 2,
      throwRange: 430,     // starts throwing inside this range
      keepAway: 230,       // backs off if you get closer than this
      throwCooldown: 2.8,
      throwLead: 0.35,     // how far ahead of you it aims (0 = where you stand, 1 = where you'll be)
      windup: 0.45,        // pause before each throw
      throwDamage: 12,
      throwSpeed: 420,
      throwSplash: 32,     // coconut hits you if it lands this close
      holds: 'coconut',
      body: '#a8642c',
      head: '#b8743a',
      face: '#f0cfa6',
      dark: '#4a2a10',
    },
    leaper: {
      name: 'Leaper',
      behavior: 'leap',
      radius: 12,
      hp: 30,
      speed: 165,
      damage: 10,
      attackCooldown: 0.8,
      reach: 6,
      bananas: 2,
      leapRange: 250,      // crouches when you're this close
      leapCooldown: 2.8,
      crouchTime: 0.45,    // warning before the dash
      dashSpeed: 680,
      dashTime: 0.3,
      recoverTime: 0.5,
      band: '#d63a3a',
      body: '#6b5530',
      head: '#7a6238',
      face: '#e6d0a0',
      dark: '#2e2412',
    },
    boss: {
      name: 'Grumbleback',
      behavior: 'boss',
      isBoss: true,
      radius: 46,
      hp: 1000,
      speed: 75,
      damage: 25,
      attackCooldown: 1.2,
      reach: 8,
      playerKnock: 3,
      pushesPlayer: true,  // too big to be shoved around by you
      ignoresTerrain: true, // walks straight through trees and rocks (still smashes barricades)
      bananas: 40,
      slamTrigger: 210,    // starts a ground slam when you're this close
      slamWindup: 1.1,     // red warning circle time
      slamRadius: 170,
      slamDamage: 30,
      slamCooldown: 5,
      summonCooldown: 10,  // calls in Scamps this often
      summonCount: 5,
      maxSummons: 4,       // ...but only this many times per boss
      crown: true,
      back: '#c9c9d1',
      body: '#5f5f66',
      head: '#6e6e76',
      face: '#cfc6b8',
      dark: '#26262b',
    },
  },

  waves: {
    firstBreak: 3,         // seconds before wave 1
    breakTime: 20,         // seconds between waves
    // Monkeys in wave w = base + linear*(w-1) + quad*(w-1)^2
    countBase: 8,
    countLinear: 6,
    countQuad: 0.6,
    spawnIntervalStart: 1.4,
    spawnIntervalStep: 0.06,
    spawnIntervalMin: 0.25,
    groupBase: 2,          // monkeys per spawn burst = base + floor(wave / groupEvery)
    groupEvery: 3,
    hpGrowth: 0.12,        // +12% monkey health per wave
    speedGrowth: 0.02,     // +2% monkey speed per wave
    speedMaxMult: 1.5,
    damageGrowth: 0.06,    // +6% monkey damage per wave
    minSpawnDistance: 700, // never spawn closer than this to the player
    // Which other monkey types join the waves. Share = fraction of the wave,
    // starting at `share` on wave `from` and growing by `growth` per wave up to `max`.
    // Everything left over is Scamps.
    mix: [
      { type: 'brute',   from: 3, share: 0.06, growth: 0.012, max: 0.16 },
      { type: 'flinger', from: 4, share: 0.08, growth: 0.012, max: 0.18 },
      { type: 'leaper',  from: 6, share: 0.08, growth: 0.012, max: 0.2 },
    ],
    bossEvery: 5,          // boss on waves 5, 10, 15...
    bossWaveCount: 0.6,    // boss waves have this fraction of the normal monkeys
    bossDelay: 2,          // seconds into the wave before the boss shows up
    clearBonusBase: 5,     // bananas for clearing wave w = base + perWave * w
    clearBonusPerWave: 3,
  },

  flowField: {
    cell: 40,              // pathfinding grid size in pixels
    padding: 4,            // extra clearance around trees and rocks
    directRange: 110,      // this close, monkeys just run straight at you
  },

  lighting: {
    dayUntilWave: 2,       // full daylight up to this wave
    nightAtWave: 12,       // full night from this wave on (dusk is half-way)
    dusk: { color: [60, 25, 10], alpha: 0.32 },
    night: { color: [6, 10, 32], alpha: 0.62 },
    playerLight: 330,      // radius of the glow around you
    bananaGlow: 36,
  },

  camera: {
    smoothing: 9,          // higher = camera catches up faster
    lookAhead: 0.18,       // how far the camera leans toward the mouse
    edgeOverscroll: 140,   // how far past the map edge the camera may show
  },

  sim: {
    dt: 1 / 60,            // fixed update step
    maxFrameTime: 0.25,    // avoid a "spiral of death" after a long stall
  },
};
