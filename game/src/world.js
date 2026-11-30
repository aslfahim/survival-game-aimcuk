// Duneheart — the world. One clear job: build the desert from a seed
// (oasis pond, palms, cacti, rocks, dry grass, dunes) and answer the
// questions the rest of the game asks about it: what can be gathered
// here, is this spot shaded, is this spot water, is this spot sheltered.

import { WORLD, NODES } from './config.js';
import { makeRng, range, rangeInt, distance } from './random.js';

export function createWorld(seed) {
  const rng = makeRng(seed);
  const world = {
    seed,
    nodes: [], // gatherable resource nodes
    dunes: [], // decorative dune ridges
    structures: [], // built by the player: tent, well, campfire
    oasis: { x: WORLD.oasisX, y: WORLD.oasisY, r: WORLD.oasisRadius },
  };

  // Dune ridges: soft ellipses scattered away from the oasis.
  for (let i = 0; i < 26; i++) {
    const x = range(rng, 60, WORLD.width - 60);
    const y = range(rng, 60, WORLD.height - 60);
    if (distance(x, y, world.oasis.x, world.oasis.y) < world.oasis.r + 160) continue;
    world.dunes.push({
      x, y,
      rx: range(rng, 120, 320),
      ry: range(rng, 40, 90),
      shade: range(rng, 0.04, 0.12),
    });
  }

  const place = (kind, count, minOasisGap) => {
    let placed = 0;
    let guard = 0;
    while (placed < count && guard < count * 40) {
      guard++;
      const x = range(rng, 70, WORLD.width - 70);
      const y = range(rng, 70, WORLD.height - 70);
      if (distance(x, y, world.oasis.x, world.oasis.y) < minOasisGap) continue;
      if (world.nodes.some((n) => distance(x, y, n.x, n.y) < 70)) continue;
      const spec = NODES[kind];
      world.nodes.push({
        id: world.nodes.length,
        kind,
        x, y,
        hitsLeft: spec.hits,
        maxHits: spec.hits,
        sway: range(rng, 0, Math.PI * 2),
        size: range(rng, 0.85, 1.25),
      });
      placed++;
    }
  };

  // Palms ring the oasis; the rest of the desert holds cacti, rocks, grass.
  place('palm', 14, WORLD.oasisRadius + 30);
  place('cactus', 22, WORLD.oasisRadius - 40);
  place('rock', 18, WORLD.oasisRadius - 20);
  place('grass', 20, WORLD.oasisRadius - 60);
  // A few palms and cacti closer in, for the opening minutes.
  place('cactus', 4, WORLD.oasisRadius - 120);
  place('grass', 4, WORLD.oasisRadius - 100);
  return world;
}

// The nearest node the player can reach from (x, y), or null.
export function nearestNode(world, x, y, maxRange) {
  let best = null;
  let bestDist = maxRange;
  for (const node of world.nodes) {
    if (node.hitsLeft <= 0) continue;
    const d = distance(x, y, node.x, node.y);
    if (d < bestDist) {
      bestDist = d;
      best = node;
    }
  }
  return best;
}

// Is (x, y) inside the oasis pond? Drinking and water gathering happen here.
export function inWater(world, x, y) {
  return distance(x, y, world.oasis.x, world.oasis.y) < world.oasis.r - 12;
}

// Shade comes from a palm canopy or from a built tent.
export function inShade(world, x, y) {
  for (const node of world.nodes) {
    if (node.kind !== 'palm' || node.hitsLeft <= 0) continue;
    if (distance(x, y, node.x, node.y) < 74) return true;
  }
  for (const s of world.structures) {
    if (s.kind === 'tent' && distance(x, y, s.x, s.y) < 95) return true;
  }
  return false;
}

// Shelter from a sandstorm: a tent, or hugging a big rock.
export function isSheltered(world, x, y) {
  for (const s of world.structures) {
    if (s.kind === 'tent' && distance(x, y, s.x, s.y) < 95) return true;
  }
  for (const node of world.nodes) {
    if (node.kind === 'rock' && node.hitsLeft > 0 && distance(x, y, node.x, node.y) < 70) return true;
  }
  return false;
}

// Warmth at night: a lit campfire, or a lit torch in hand.
export function nearFire(world, x, y, torchLit) {
  if (torchLit) return true;
  for (const s of world.structures) {
    if (s.kind === 'campfire' && distance(x, y, s.x, s.y) < 170) return true;
  }
  return false;
}

// The nearest well, for drawing water away from the oasis.
export function nearestWell(world, x, y, maxRange) {
  let best = null;
  let bestDist = maxRange;
  for (const s of world.structures) {
    if (s.kind !== 'well') continue;
    const d = distance(x, y, s.x, s.y);
    if (d < bestDist) {
      bestDist = d;
      best = s;
    }
  }
  return best;
}

// A build spot is free ground: not in the pond, not on another structure.
export function canBuildHere(world, x, y) {
  if (inWater(world, x, y)) return false;
  if (distance(x, y, world.oasis.x, world.oasis.y) < world.oasis.r + 24) return false;
  for (const s of world.structures) {
    if (distance(x, y, s.x, s.y) < 90) return false;
  }
  for (const node of world.nodes) {
    if (node.hitsLeft > 0 && distance(x, y, node.x, node.y) < 60) return false;
  }
  return x > 60 && x < WORLD.width - 60 && y > 60 && y < WORLD.height - 60;
}

export function addStructure(world, kind, x, y) {
  const structure = { kind, x, y, builtAt: Date.now() };
  world.structures.push(structure);
  return structure;
}

// How many nodes of a kind are still standing (for the HUD's quiet tally).
export function standingCount(world, kind) {
  let n = 0;
  for (const node of world.nodes) if (node.kind === kind && node.hitsLeft > 0) n++;
  return n;
}
