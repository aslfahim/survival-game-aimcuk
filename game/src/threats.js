// Duneheart — the threat. One clear job: scorpions. They sleep buried by
// day, rise at night, hunt the player, and die to a swat — unless a lit
// torch keeps them at bay.

import { SCORPION } from './config.js';
import { makeRng, range, distance } from './random.js';
import { WORLD } from './config.js';

export function createThreats(seed) {
  return {
    rng: makeRng(seed ^ 0x5c09),
    scorpions: [],
    spawnedTonight: 0,
    lastNight: 0,
  };
}

// How many scorpions tonight's dark should hold.
export function tonightQuota(dayNumber) {
  return Math.min(
    SCORPION.maxAlive,
    SCORPION.baseNightSpawn + (dayNumber - 1) * SCORPION.spawnPerNight,
  );
}

function spawnScorpion(threats, px, py) {
  const rng = threats.rng;
  // Rise from the sand at a distance: close enough to threaten, far
  // enough that the player sees them coming.
  const angle = rng() * Math.PI * 2;
  const dist = range(rng, 420, 620);
  const x = Math.max(40, Math.min(WORLD.width - 40, px + Math.cos(angle) * dist));
  const y = Math.max(40, Math.min(WORLD.height - 40, py + Math.sin(angle) * dist));
  threats.scorpions.push({
    x, y,
    hp: 1,
    speed: SCORPION.speed * range(rng, 0.9, 1.15),
    biteTimer: 0,
    wiggle: rng() * Math.PI * 2,
    burrow: 0.6, // rises out of the sand over 0.6 s
    flash: 0, // white flash when hit
  });
}

export function updateThreats(threats, dt, game) {
  const { player, clock } = game;
  const night = !game.isDay;
  const day = game.dayNumber;

  // A new night resets the spawn count.
  if (day !== threats.lastNight) {
    threats.lastNight = day;
    threats.spawnedTonight = 0;
  }

  // Spawn at dusk and through the night until tonight's quota is out.
  if (night && threats.spawnedTonight < tonightQuota(day)) {
    threats.spawnedTonight++;
    spawnScorpion(threats, player.x, player.y);
    game.log('Something stirs beneath the sand…');
  }

  // By day the survivors burrow away.
  if (!night && threats.scorpions.length > 0) {
    threats.scorpions.length = 0;
    game.log('Dawn breaks. The scorpions burrow away.');
  }

  for (const s of threats.scorpions) {
    if (s.burrow > 0) s.burrow = Math.max(0, s.burrow - dt);
    if (s.flash > 0) s.flash = Math.max(0, s.flash - dt * 4);
    if (s.biteTimer > 0) s.biteTimer -= dt;
    if (s.burrow > 0) continue;

    const d = distance(s.x, s.y, player.x, player.y);
    const torchLit = player.torchLit;
    const repel = torchLit && d < SCORPION.torchRepelRadius;

    // Chase, but skirt a lit torch; a scorpion inside the repel ring
    // backs off instead of closing in.
    let dx = player.x - s.x;
    let dy = player.y - s.y;
    const len = Math.hypot(dx, dy) || 1;
    dx /= len;
    dy /= len;
    if (repel) {
      dx = -dx;
      dy = -dy;
    }
    // A little sideways wiggle so they read as alive, not sliding dots.
    s.wiggle += dt * 6;
    const wx = Math.cos(s.wiggle) * 0.35;
    const wy = Math.sin(s.wiggle) * 0.35;
    s.x += (dx + wx * 0.4) * s.speed * dt;
    s.y += (dy + wy * 0.4) * s.speed * dt;
    s.x = Math.max(30, Math.min(WORLD.width - 30, s.x));
    s.y = Math.max(30, Math.min(WORLD.height - 30, s.y));

    // Bite when close, not repelled, and the bite timer has cooled.
    if (!repel && d < SCORPION.radius + 20 && s.biteTimer <= 0) {
      s.biteTimer = SCORPION.biteCooldown;
      game.hurtPlayer(SCORPION.biteDamage, 'A scorpion stings you!');
    }
  }

  threats.scorpions = threats.scorpions.filter((s) => s.hp > 0);
}

// The player's swat: the nearest scorpion inside attack range dies.
export function swatScorpion(threats, x, y, rangePx) {
  let best = null;
  let bestDist = rangePx;
  for (const s of threats.scorpions) {
    if (s.burrow > 0) continue;
    const d = distance(x, y, s.x, s.y);
    if (d < bestDist) {
      bestDist = d;
      best = s;
    }
  }
  if (!best) return false;
  best.hp = 0;
  best.flash = 1;
  return true;
}
