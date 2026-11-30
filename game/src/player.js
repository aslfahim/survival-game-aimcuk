// Duneheart — the survivor. One clear job: the player's body and hands.
// Movement, gathering, drinking, eating, and the slow drains of hunger,
// thirst, heat, cold and storms all live here.

import { PLAYER, DRAIN, EAT, DRINK, NODES, WORLD } from './config.js';
import { clamp, distance } from './random.js';
import {
  nearestNode, inWater, inShade, isSheltered, nearFire, nearestWell,
} from './world.js';
import { isDay, isMiddayHeat, stormNow, temperature } from './daynight.js';
import { addItem } from './inventory.js';

export function createPlayer() {
  return {
    // Starts on the oasis shore, where the water is.
    x: WORLD.oasisX + WORLD.oasisRadius + 60,
    y: WORLD.oasisY + 40,
    vx: 0,
    vy: 0,
    facing: 1, // 1 = right, -1 = left
    health: PLAYER.maxHealth,
    hunger: PLAYER.maxHunger,
    thirst: PLAYER.maxThirst,
    torch: 0, // torches owned
    torchLit: false,
    attackTimer: 0,
    gatherTimer: 0,
    walkCycle: 0,
    moving: false,
    gathered: 0, // lifetime gathers, for the score
    built: 0, // lifetime structures, for the score
  };
}

export function updatePlayer(player, dt, game) {
  const { input, world, clock, inventory } = game;
  const day = isDay(clock);

  // ---- movement (WASD / arrows) ----
  let mx = 0;
  let my = 0;
  if (input.left) mx -= 1;
  if (input.right) mx += 1;
  if (input.up) my -= 1;
  if (input.down) my += 1;
  if (mx !== 0 || my !== 0) {
    const len = Math.hypot(mx, my);
    mx /= len;
    my /= len;
    player.x += mx * PLAYER.speed * dt;
    player.y += my * PLAYER.speed * dt;
    player.facing = mx < 0 ? -1 : mx > 0 ? 1 : player.facing;
    player.moving = true;
    player.walkCycle += dt * 9;
  } else {
    player.moving = false;
  }
  player.x = clamp(player.x, 30, WORLD.width - 30);
  player.y = clamp(player.y, 30, WORLD.height - 30);

  if (player.attackTimer > 0) player.attackTimer -= dt;
  if (player.gatherTimer > 0) player.gatherTimer -= dt;

  // ---- drains ----
  const shaded = inShade(world, player.x, player.y);
  const hot = day && isMiddayHeat(clock);
  const thirstRate = DRAIN.thirstPerSecond
    * (hot ? (shaded ? 1 : DRAIN.thirstHeatMultiplier) : 1)
    * (shaded ? DRAIN.thirstShadeMultiplier : 1);
  player.thirst = clamp(player.thirst - thirstRate * dt, 0, PLAYER.maxThirst);
  player.hunger = clamp(player.hunger - DRAIN.hungerPerSecond * dt, 0, PLAYER.maxHunger);

  // Starving or parched: health slips away.
  if (player.hunger <= 0 || player.thirst <= 0) {
    player.health = clamp(player.health - DRAIN.healthStarvingPerSecond * dt, 0, PLAYER.maxHealth);
  }

  // Cold nights: health slips unless near fire or torchlight.
  if (!day && !nearFire(world, player.x, player.y, player.torchLit)) {
    player.health = clamp(player.health - DRAIN.healthColdPerSecond * dt, 0, PLAYER.maxHealth);
  }

  // Sandstorms: shelter or suffer.
  const storm = stormNow(clock);
  if (storm && !isSheltered(world, player.x, player.y)) {
    player.health = clamp(player.health - DRAIN.healthStormPerSecond * dt, 0, PLAYER.maxHealth);
  }

  // A full belly and a full skin mend the body, slowly.
  if (player.hunger > 60 && player.thirst > 60 && player.health > 0 && player.health < PLAYER.maxHealth) {
    player.health = clamp(player.health + 0.9 * dt, 0, PLAYER.maxHealth);
  }

  // Remember the conditions for the HUD and the renderer.
  game.shaded = shaded;
  game.hot = hot;
  game.storm = storm;
  game.tempC = temperature(clock);
}

// Gather the nearest node in reach: one hit per press, node falls when spent.
export function gather(player, game) {
  if (player.gatherTimer > 0) return false;
  const { world, inventory } = game;
  const node = nearestNode(world, player.x, player.y, PLAYER.gatherRange);
  if (!node) {
    // No node in reach: try water instead — the oasis or a well.
    if (inWater(world, player.x, player.y) || nearestWell(world, player.x, player.y, 110)) {
      addItem(inventory, 'water', 1);
      player.gathered++;
      game.log('You fill your skin with cool water. (+1 Water)');
      game.playSound('gather');
      player.gatherTimer = 0.35;
      return true;
    }
    return false;
  }
  player.gatherTimer = 0.35;
  node.hitsLeft--;
  const spec = NODES[node.kind];
  if (node.hitsLeft <= 0) {
    addItem(inventory, spec.gives, spec.amount);
    player.gathered++;
    const names = { cactus: 'cactus fruit', palm: 'palm wood', rock: 'stone', grass: 'dry fiber' };
    game.log(`Gathered ${spec.amount} ${names[node.kind]}.`);
    game.playSound('gather');
  } else {
    game.log(`Working the ${node.kind}… (${node.hitsLeft} hit${node.hitsLeft === 1 ? '' : 's'} left)`);
    game.playSound('hit');
  }
  return true;
}

export function eatFruit(player, game) {
  if (game.inventory.fruit <= 0) {
    game.log('No cactus fruit to eat.');
    return false;
  }
  game.inventory.fruit--;
  player.hunger = clamp(player.hunger + EAT.fruitHunger, 0, PLAYER.maxHunger);
  game.log('You eat a cactus fruit. Sweet, with a bite of thorn. (+26 hunger)');
  game.playSound('eat');
  return true;
}

export function drinkWater(player, game) {
  if (game.inventory.water <= 0) {
    game.log('No water in your skin. Find the oasis or build a well.');
    return false;
  }
  game.inventory.water--;
  player.thirst = clamp(player.thirst + DRINK.waterThirst, 0, PLAYER.maxThirst);
  game.log('You drink deep. (+38 thirst)');
  game.playSound('drink');
  return true;
}

// A swat at (wx, wy): scorpions first, then a gather attempt.
export function actAt(player, game, wx, wy) {
  if (player.attackTimer > 0) return;
  player.attackTimer = PLAYER.attackCooldown;
  const hit = game.trySwat(wx, wy);
  if (hit) {
    addItem(game.inventory, 'fiber', 2);
    player.gathered++;
    game.log('Scorpion down! You salvage dry fiber from its husk. (+2 Fiber)');
    game.playSound('swat');
    return;
  }
  // Clicking close to the player gathers; clicking far away just walks
  // the eye there, so only gather when the click is near the player.
  if (distance(wx, wy, player.x, player.y) < PLAYER.gatherRange + 40) {
    gather(player, game);
  }
}
