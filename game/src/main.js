// Duneheart — the game itself. One clear job: own the game object, the
// loop, and the input. It wires the world, the player, the threats and the
// renderer together, and nothing else lives here.

import { WORLD, VIEW, PLAYER, RECIPES, SCORPION } from './config.js';
import { clamp } from './random.js';
import { createWorld, addStructure, canBuildHere, inWater, nearestNode, nearestWell } from './world.js';
import { createInventory, addItem, canAfford, missingFor, recipeById, recipeByKey, craft as spendForRecipe } from './inventory.js';
import {
  createClock, advanceClock, isDay, dayNumber, stormNow,
} from './daynight.js';
import { createThreats, updateThreats, swatScorpion } from './threats.js';
import { createPlayer, updatePlayer, gather, eatFruit, drinkWater, actAt } from './player.js';
import { render, hudZones } from './render.js';
import { playSound, unlockSound } from './sound.js';
import { stageShot } from './shots.js';

function createGame(seed) {
  const game = {
    seed,
    world: createWorld(seed),
    clock: createClock(seed),
    player: createPlayer(),
    inventory: createInventory(),
    threats: createThreats(seed),
    state: 'title', // title | playing | over
    paused: false,
    time: 0, // animation clock, always advances
    dayNumber: 1,
    isDay: true,
    score: 0,
    messages: [],
    camera: { x: 0, y: 0 },
    craftOpen: true,
    hintText: '',
    shaded: false,
    hot: false,
    storm: null,
    tempC: 30,
    hurtFlash: 0,
    stormWas: false,
    input: { left: false, right: false, up: false, down: false },

    log(text) {
      game.messages.push({ text, at: game.time });
      if (game.messages.length > 6) game.messages.shift();
    },

    playSound(name) {
      playSound(name);
    },

    hurtPlayer(damage, message) {
      if (game.state !== 'playing') return;
      game.player.health = clamp(game.player.health - damage, 0, PLAYER.maxHealth);
      game.hurtFlash = 0.4;
      game.log(message);
      playSound('hurt');
    },

    trySwat(wx, wy) {
      return swatScorpion(game.threats, wx, wy, PLAYER.attackRange);
    },

    // Run the real update loop forward by `seconds`, in 60 Hz steps.
    // Screenshot staging uses this: the staged frame is genuinely played.
    simulate(seconds) {
      const steps = Math.round(seconds * 60);
      for (let i = 0; i < steps; i++) game.step(1 / 60);
    },

    step(dt) {
      if (game.state !== 'playing' || game.paused) return;
      const prevDay = game.dayNumber;
      const prevIsDay = game.isDay;

      advanceClock(game.clock, dt);
      game.dayNumber = dayNumber(game.clock);
      game.isDay = isDay(game.clock);

      if (game.dayNumber !== prevDay) {
        game.log(`Day ${game.dayNumber} — you survived the night!`);
        playSound('dawn');
      } else if (prevIsDay && !game.isDay) {
        game.log('Night falls. The cold bites, and scorpions rise from the sand.');
      }

      const storm = stormNow(game.clock);
      if (storm && !game.stormWas) {
        game.log('A sandstorm rolls in! Find shelter — a tent, or hug a rock.');
        playSound('storm');
      }
      game.stormWas = !!storm;

      updatePlayer(game.player, dt, game);
      updateThreats(game.threats, dt, game);

      if (game.hurtFlash > 0) game.hurtFlash = Math.max(0, game.hurtFlash - dt);

      // Camera follows the survivor, clamped to the desert.
      const p = game.player;
      game.camera.x = clamp(p.x - VIEW.width / 2, 0, WORLD.width - VIEW.width);
      game.camera.y = clamp(p.y - VIEW.height / 2, 0, WORLD.height - VIEW.height);

      game.score = (game.dayNumber - 1) * 100 + p.gathered * 5 + p.built * 25;
      game.hintText = computeHint(game);

      if (p.health <= 0 && game.state === 'playing') {
        game.state = 'over';
        game.log('The desert claims you.');
      }
    },

    reset(nextSeed) {
      const seed = nextSeed ?? ((Date.now() % 90000) + 1000);
      game.seed = seed;
      game.world = createWorld(seed);
      game.clock = createClock(seed);
      game.player = createPlayer();
      game.inventory = createInventory();
      game.threats = createThreats(seed);
      game.state = 'playing';
      game.paused = false;
      game.dayNumber = 1;
      game.isDay = true;
      game.score = 0;
      game.messages = [];
      game.camera = { x: 0, y: 0 };
      game.craftOpen = true;
      game.hintText = '';
      game.hurtFlash = 0;
      game.stormWas = false;
      game.log('Day 1. The oasis glitters. Gather fruit and wood before the heat.');
    },
  };
  return game;
}

function computeHint(game) {
  const p = game.player;
  if (game.storm) return 'Sandstorm! Shelter in your tent or behind a rock.';
  if (p.thirst < 30) return 'You are parched — drink (Q) or fill your skin at the oasis (E).';
  if (p.hunger < 30) return 'You are hungry — eat cactus fruit (F).';
  if (!game.isDay && !game.player.torchLit) {
    const hasFire = game.world.structures.some((s) => s.kind === 'campfire');
    if (!hasFire && game.inventory.wood >= 3 && game.inventory.stone >= 2) return 'Night is cold — build a campfire (press 3).';
    if (!hasFire) return 'Night is cold — gather wood and stone for a campfire.';
  }
  if (game.isDay && game.hot && !game.shaded) return 'Midday sun! Rest in palm shade or build a tent (press 1).';
  if (game.inventory.fruit + game.inventory.wood + game.inventory.fiber < 3) {
    return 'Gather: cactus fruit, palm wood, dry fiber — press E near a plant.';
  }
  return 'Explore, gather, build — and be ready when night falls.';
}

// Craft a recipe. Structures land on the nearest free ground beside the
// player; food is eaten on the spot; a torch goes into the player's hand.
function craftRecipe(game, recipeId) {
  const recipe = recipeById(recipeId);
  if (!recipe) return;
  if (!canAfford(game.inventory, recipe.cost)) {
    game.log(`Cannot craft ${recipe.name}: need ${missingFor(game.inventory, recipe.cost).join(', ')}.`);
    return;
  }
  const p = game.player;
  if (recipe.id === 'salad') {
    spendForRecipe(game.inventory, recipeId);
    p.hunger = clamp(p.hunger + 55, 0, PLAYER.maxHunger);
    p.thirst = clamp(p.thirst + 8, 0, PLAYER.maxThirst);
    game.log('You cook a cactus salad over a small flame. (+55 hunger)');
    playSound('eat');
    return;
  }
  if (recipe.id === 'torch') {
    spendForRecipe(game.inventory, recipeId);
    p.torch += 1;
    p.torchLit = true;
    game.log('You light a torch. Its flame keeps the scorpions back.');
    playSound('craft');
    return;
  }
  // A structure: find free ground near the player, spiralling outward.
  let spot = null;
  for (let radius = 80; radius <= 320 && !spot; radius += 40) {
    for (let a = 0; a < 8; a++) {
      const angle = (a / 8) * Math.PI * 2;
      const x = p.x + Math.cos(angle) * radius;
      const y = p.y + Math.sin(angle) * radius;
      if (canBuildHere(game.world, x, y)) {
        spot = { x, y };
        break;
      }
    }
  }
  if (!spot) {
    game.log('No clear ground nearby to build on. Step away from the oasis and try again.');
    return;
  }
  spendForRecipe(game.inventory, recipeId);
  addStructure(game.world, recipe.id, spot.x, spot.y);
  p.built++;
  game.log(`Built a ${recipe.name}! ${recipe.blurb}`);
  playSound('craft');
}

// ---- input ----

function bindInput(game, canvas) {
  const input = game.input;
  const keys = {};

  const setMove = () => {
    input.left = keys.ArrowLeft || keys.KeyA || false;
    input.right = keys.ArrowRight || keys.KeyD || false;
    input.up = keys.ArrowUp || keys.KeyW || false;
    input.down = keys.ArrowDown || keys.KeyS || false;
  };

  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    keys[e.code] = true;
    setMove();
    unlockSound();

    if (game.state === 'title' && (e.code === 'Enter' || e.code === 'Space')) {
      game.state = 'playing';
      return;
    }
    if (game.state === 'over' && e.code === 'KeyR') {
      game.reset();
      return;
    }
    if (game.state !== 'playing') return;

    if (e.code === 'KeyE') gather(game.player, game);
    if (e.code === 'KeyF') eatFruit(game.player, game);
    if (e.code === 'KeyQ') drinkWater(game.player, game);
    if (e.code === 'KeyT') {
      const p = game.player;
      if (p.torch > 0) {
        p.torchLit = !p.torchLit;
        game.log(p.torchLit ? 'Torch lit.' : 'Torch doused.');
      } else {
        game.log('No torch yet — craft one (press 4: 1 wood + 1 fiber).');
      }
    }
    if (e.code === 'KeyC') game.craftOpen = !game.craftOpen;
    const recipe = recipeByKey(e.code.replace('Digit', ''));
    if (recipe) craftRecipe(game, recipe.id);
  });

  window.addEventListener('keyup', (e) => {
    keys[e.code] = false;
    setMove();
  });

  canvas.addEventListener('mousedown', (e) => {
    unlockSound();
    const rect = canvas.getBoundingClientRect();
    const cx = ((e.clientX - rect.left) / rect.width) * VIEW.width;
    const cy = ((e.clientY - rect.top) / rect.height) * VIEW.height;

    if (game.state === 'title') {
      game.state = 'playing';
      return;
    }
    if (game.state === 'over') return;
    if (game.paused) return;

    // HUD first: crafting buttons, then inventory slots.
    const zones = hudZones(game);
    for (const z of zones.craft) {
      if (game.craftOpen && cx >= z.x && cx <= z.x + z.w && cy >= z.y && cy <= z.y + z.h) {
        craftRecipe(game, z.id);
        return;
      }
    }
    for (const z of zones.slots) {
      if (cx >= z.x && cx <= z.x + z.w && cy >= z.y && cy <= z.y + z.h) {
        if (z.kind === 'fruit') eatFruit(game.player, game);
        else if (z.kind === 'water') drinkWater(game.player, game);
        return;
      }
    }

    // Otherwise the click lands in the world.
    const wx = cx + game.camera.x;
    const wy = cy + game.camera.y;
    actAt(game.player, game, wx, wy);
  });
}

// ---- boot ----

function boot() {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  const seedParam = Number.parseInt(params.get('seed') || '', 10);
  const seed = Number.isFinite(seedParam) ? seedParam : 20261130;

  const game = createGame(seed);
  game.log('Day 1. The oasis glitters. Gather fruit and wood before the heat.');
  bindInput(game, canvas);

  if (shot) {
    stageShot(game, shot);
  }

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    game.time += dt;
    game.step(dt);
    render(ctx, game);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

document.addEventListener('DOMContentLoaded', boot);
