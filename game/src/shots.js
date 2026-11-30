// Duneheart — screenshot staging. One clear job: given a `?shot=` name,
// put the real game into a real played-forward state, using the real
// rules and a fixed seed, so a screenshot shows the game at its best.
// Nothing here is fake scenery: every staged frame is produced by
// running the game's own update loop forward from a set-up position.

import { DAY_LENGTH, WORLD } from './config.js';
import { addStructure } from './world.js';

export function stageShot(game, name) {
  const seed = 20261130;
  game.reset(seed);
  game.state = 'playing';
  game.messages.length = 0;

  const p = game.player;
  const setStats = (health, hunger, thirst) => {
    p.health = health;
    p.hunger = hunger;
    p.thirst = thirst;
  };
  const setInv = (items) => {
    for (const [k, v] of Object.entries(items)) game.inventory[k] = v;
  };
  const place = (kind, dx, dy) => addStructure(game.world, kind, p.x + dx, p.y + dy);

  if (name === 'start') {
    // Morning on day one: the survivor on the oasis shore, everything ahead.
    game.clock.elapsed = 0.12 * DAY_LENGTH;
    setStats(100, 92, 88);
    setInv({ fruit: 0, water: 0, wood: 0, stone: 0, fiber: 0 });
    game.log('Day 1. The oasis glitters. Gather fruit and wood before the heat.');
    game.simulate(2.0);
  } else if (name === 'play') {
    // Midday: gathering in full swing, pockets filling, a cactus half-worked.
    game.clock.elapsed = 0.32 * DAY_LENGTH;
    // Stand beside a cactus.
    const cactus = game.world.nodes.find((n) => n.kind === 'cactus' && n.hitsLeft > 0);
    if (cactus) {
      p.x = cactus.x + 70;
      p.y = cactus.y + 40;
      cactus.hitsLeft = 1;
    }
    setStats(96, 78, 64);
    setInv({ fruit: 4, water: 1, wood: 3, stone: 0, fiber: 2 });
    p.gathered = 5;
    game.log('Gathered 2 cactus fruit. The sun is climbing — find shade soon.');
    game.simulate(2.5);
  } else if (name === 'night') {
    // Night: campfire burning, torch lit, scorpions closing in.
    game.clock.elapsed = 0.75 * DAY_LENGTH;
    p.x = WORLD.oasisX + WORLD.oasisRadius + 40;
    p.y = WORLD.oasisY + 120;
    place('campfire', -70, 60);
    place('tent', 110, -40);
    p.torch = 1;
    p.torchLit = true;
    setStats(78, 62, 55);
    setInv({ fruit: 2, water: 1, wood: 2, stone: 1, fiber: 1 });
    p.built = 2;
    // Two scorpions, already risen, stalking in from the dark.
    const quota = 2;
    game.threats.spawnedTonight = quota;
    for (let i = 0; i < quota; i++) {
      const angle = -0.6 + i * 1.1;
      game.threats.scorpions.push({
        x: p.x + Math.cos(angle) * 260,
        y: p.y + Math.sin(angle) * 260,
        hp: 1,
        speed: 118,
        biteTimer: 0,
        wiggle: i * 2,
        burrow: 0,
        flash: 0,
      });
    }
    game.log('Night falls. Scorpions rise from the sand — the torch holds them back.');
    game.simulate(3.0);
  } else if (name === 'build') {
    // Morning: a little camp already stands — tent, well, campfire — and
    // the crafting panel is open over a full pack.
    game.clock.elapsed = 0.18 * DAY_LENGTH;
    p.x = WORLD.oasisX + WORLD.oasisRadius + 40;
    p.y = WORLD.oasisY + 150;
    place('tent', -120, -60);
    place('well', 90, -70);
    place('campfire', -40, 90);
    p.built = 3;
    setStats(100, 88, 90);
    setInv({ fruit: 6, water: 3, wood: 4, stone: 2, fiber: 3 });
    game.craftOpen = true;
    game.log('Camp built: shade tent, stone well, campfire. Craft more, or explore.');
    game.simulate(2.0);
  } else {
    game.clock.elapsed = 0.12 * DAY_LENGTH;
    game.simulate(1.0);
  }

  // Freeze the simulation after staging: the screenshot shows exactly
  // this played-forward frame, with flames and water still animating.
  game.paused = true;
}

export const SHOT_NAMES = ['start', 'play', 'night', 'build'];
