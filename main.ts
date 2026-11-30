// Duneheart — the hand-in program (Node 22, standard library only).
//
// It copies this repository's game/ and screenshots/ into the output
// directory (the grader's /output, or $MAKEFUN_OUTPUT_DIR anywhere else)
// and writes /output/dossier.json with buildDossier from the vendored
// make.fun library, so the judge reads exactly the game that is handed in.
// The program runs twice and both runs must write the same bytes: the
// dossier is a pure function of the files, so it does.

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps for a game entry: the dossier text budget, at most
// four screenshots of 256 KiB each, and game/ within 993 files / 48 MiB.
const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  const dossierBytes = statSync(join(out, 'dossier.json')).size;
  const shotCount = existsSync(join(out, 'screenshots'))
    ? readdirSync(join(out, 'screenshots')).filter((f) => !f.startsWith('.')).length
    : 0;
  console.log(`Duneheart handed in: dossier.json (${dossierBytes} bytes), ${shotCount} screenshot(s).`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // buildDossier stops at its first refusal; say plainly what it refused.
  console.error(`dossier refused: ${err.message}`);
  process.exitCode = 1;
}
