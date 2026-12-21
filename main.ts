// Dawn Circuit — Ringrunner Ridge, handed in.
//
// The game itself is the game/ folder beside this file: plain static
// files a desktop browser loads offline (index.html plus two ES
// modules, no library, no network request). This program is the
// courier. It copies game/ and screenshots/ to the output directory
// and writes dossier.json — the summary the judge reads, screenshots
// and a source outline included — using the vendored make.fun
// library in vendor/makefun-game.ts, copied from the kit unchanged.
//
// Run it locally the same way the grader does:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Serve the game itself with any static server, or open
// game/index.html in Chrome. Add ?shot=title|play|ring|win to freeze
// one of the moments the screenshots were rendered from.

import { cpSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier, DossierError } from "./vendor/makefun-game.ts";
import type { DossierCaps } from "./vendor/makefun-game.ts";

const here = fileURLToPath(new URL(".", import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

// The scorer's caps for a game entry: four screenshots at most, each
// under 256 KiB, and a game folder that stays a reasonable size. The
// text cap shapes how much source the dossier outline carries.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function handIn(): void {
  mkdirSync(out, { recursive: true });
  cpSync(join(here, "game"), join(out, "game"), { recursive: true });
  mkdirSync(join(out, "screenshots"), { recursive: true });
  if (existsSync(join(here, "screenshots"))) {
    cpSync(join(here, "screenshots"), join(out, "screenshots"), { recursive: true });
  }
  try {
    writeFileSync(join(out, "dossier.json"), buildDossier(out, caps));
    console.log(`Dawn Circuit handed in: game, screenshots and dossier in ${out}`);
  } catch (err) {
    if (!(err instanceof DossierError)) throw err;
    // The grader keeps a run's output from us, so a local run is
    // where a refusal gets read. Say which cap, and how far over.
    console.error(`dossier refused: ${err.message}`);
    process.exitCode = 1;
  }
}

handIn();
