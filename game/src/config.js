// Duneheart — tuning constants. One clear job: every number the game
// balances on lives here, so a balance pass touches this file only.

export const WORLD = {
  width: 2600,
  height: 1800,
  // The oasis pond sits near the middle of the dunes.
  oasisX: 1300,
  oasisY: 900,
  oasisRadius: 190,
};

export const VIEW = { width: 1280, height: 800 };

// A full day is 150 seconds of real play: 90 s of daylight, 60 s of night.
export const DAY_LENGTH = 150;
export const DAY_FRACTION = 0.6; // fraction of the cycle that is daylight

export const PLAYER = {
  radius: 18,
  speed: 185, // px per second
  gatherRange: 110,
  attackRange: 80,
  attackCooldown: 0.45, // seconds between swats
  maxHealth: 100,
  maxHunger: 100,
  maxThirst: 100,
};

// Per-second drains at rest. Heat and cold multiply them (see daynight.js).
export const DRAIN = {
  hungerPerSecond: 0.42,
  thirstPerSecond: 0.55,
  thirstHeatMultiplier: 2.1, // midday sun, out of shade
  thirstShadeMultiplier: 0.55, // under a palm canopy or a tent
  healthStarvingPerSecond: 2.2, // while hunger or thirst sits at zero
  healthColdPerSecond: 1.6, // at night, away from fire and torch
  healthStormPerSecond: 2.6, // inside a sandstorm, unsheltered
  healthStormShelteredPerSecond: 0.0,
};

export const EAT = { fruitHunger: 26, saladHunger: 55, saladThirst: 8 };
export const DRINK = { waterThirst: 38 };

export const SCORPION = {
  radius: 15,
  speed: 118,
  biteDamage: 9,
  biteCooldown: 1.1,
  // A lit torch keeps scorpions this far away.
  torchRepelRadius: 150,
  // Night spawns: 2 on night one, +1 each later night, capped.
  baseNightSpawn: 2,
  spawnPerNight: 1,
  maxAlive: 6,
};

// Crafting recipes. Each costs items from the 5-slot inventory.
export const RECIPES = [
  {
    id: 'tent',
    key: '1',
    name: 'Shade Tent',
    cost: { wood: 3, fiber: 2 },
    blurb: 'Shelter: blocks midday heat and sandstorms.',
  },
  {
    id: 'well',
    key: '2',
    name: 'Stone Well',
    cost: { stone: 4, wood: 2 },
    blurb: 'Draw water here any time, day or night.',
  },
  {
    id: 'campfire',
    key: '3',
    name: 'Campfire',
    cost: { wood: 3, stone: 2 },
    blurb: 'Warmth and light through the cold night.',
  },
  {
    id: 'torch',
    key: '4',
    name: 'Torch',
    cost: { wood: 1, fiber: 1 },
    blurb: 'Carried light. Scorpions keep their distance.',
  },
  {
    id: 'salad',
    key: '5',
    name: 'Cactus Salad',
    cost: { fruit: 2 },
    blurb: 'Cooked fruit: a big meal (+55 hunger).',
  },
];

// What a resource node gives, and how many hits it takes.
export const NODES = {
  cactus: { gives: 'fruit', amount: 2, hits: 2, color: '#3f9e4d' },
  palm: { gives: 'wood', amount: 3, hits: 3, color: '#2f7d3a' },
  rock: { gives: 'stone', amount: 2, hits: 3, color: '#8a8d94' },
  grass: { gives: 'fiber', amount: 2, hits: 1, color: '#c9a86a' },
};

export const COLORS = {
  sandDay: '#e8c98a',
  sandDusk: '#d9a05f',
  sandNight: '#2c2a4a',
  water: '#3fa7c9',
  waterDeep: '#2b7ea3',
  hudPanel: 'rgba(20, 16, 10, 0.72)',
  hudText: '#ffe9b8',
  hudGood: '#7ee081',
  hudWarn: '#ffb347',
  hudBad: '#ff6b5e',
};
