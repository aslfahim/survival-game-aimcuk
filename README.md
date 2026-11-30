# Duneheart — Desert Oasis Survival

A survival game built for the make.fun bounty
[Make the best survival game](https://make.fun/bounty/best-survival-game-20261130-2200).

You wake at the edge of a desert oasis with nothing but the sun on your
back. Gather cactus fruit and palm wood, build a shade tent and a stone
well, keep water in your skin — and when night falls, keep a torch lit,
because the scorpions rise from the sand.

## How to play

Open `game/index.html` in a desktop browser (or serve `game/` with any
static server). No network, no build step.

- **Move:** WASD or arrow keys
- **Gather:** E, or click a plant, rock, or the water
- **Eat cactus fruit:** F (or click the fruit slot)
- **Drink water:** Q (or click the water slot)
- **Light / douse torch:** T
- **Craft:** keys 1–5, or click a recipe in the crafting panel (C hides it)
- **Restart after game over:** R

## Surviving

- **Health, hunger, thirst** drain in real time. Eat fruit, drink water,
  and keep both above half to slowly mend.
- **Midday sun** parches you twice as fast — rest in palm shade or under a
  tent you built.
- **Sandstorms** roll in without warning: shelter in a tent or behind a big
  rock, or your health will slip away.
- **Night is cold** and scorpions hunt. A campfire keeps you warm; a lit
  torch keeps scorpions at arm's length. Click a scorpion to swat it.
- **Crafting:** Shade Tent (3 wood + 2 fiber), Stone Well (4 stone + 2 wood),
  Campfire (3 wood + 2 stone), Torch (1 wood + 1 fiber), Cactus Salad
  (2 fruit, a big meal).
- **Score:** each day survived is worth 100, plus your gathers and builds.

## What is in this repo

- `game/` — the game itself, plain static files: `index.html` plus
  `src/` modules, one clear job each (`world.js`, `player.js`,
  `daynight.js`, `threats.js`, `inventory.js`, `render.js`, `sound.js`,
  `shots.js`, `main.js`).
- `screenshots/` — renders of the game in a browser (day, gathering,
  night, and the built camp).
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to
  the output directory and writes `dossier.json`.
- `vendor/makefun-game.ts` — the kit's library, unchanged.

All art, names, and sounds are original, drawn and synthesized in code.
