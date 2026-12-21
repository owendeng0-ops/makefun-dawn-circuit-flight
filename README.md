# ✈️ Dawn Circuit — Ringrunner Ridge

[![make.fun bounty](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/owendeng0-ops/makefun-dawn-circuit-flight/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/owendeng0-ops/makefun-dawn-circuit-flight/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme)

You are airborne at dawn over a river valley, in a small
orange-and-white plane with the instruments lit and twelve glowing
rings hung in a circuit over the ridge. The light runs out in four
minutes. So does the fuel, if you lean on the throttle.

Thread the rings in order — **gold is next**, cyan are waiting,
green are done — scoring by how close to centre you cross, then
bring her home and put her down on the runway strip, low and slow
enough that the crew applauds instead of ducking.

## How to fly

- Open `game/index.html` in a desktop browser — fully offline, no
  network requests, no build step.
- **← →** or **A D** bank and turn · **↑ ↓** climb and dive ·
  **W / S** throttle · **mouse** steers toward the pointer ·
  **Space** boost · **P** pause · **R** restart · **M** mute.
- The HUD is a real one: compass tape, speed and altitude tapes,
  artificial horizon, throttle and fuel, vertical speed, and a
  circuit minimap. Stall her nose-up and slow and she will tell
  you; clip the ridge and the ridge keeps you.
- Engine hum, ring chimes that climb the scale as the circuit
  fills in, and a small fanfare if you make it home by sunrise.

## What's inside

- `game/index.html` — the page; `game/src/main.js` — world,
  flight model, input, sound; `game/src/render.js` — every pixel,
  from the snow ridge to the ailerons. Add
  `?shot=title|play|ring|win` to freeze the screenshot moments.
- `screenshots/` — four frames rendered by the game's own drawing
  code.
- `main.ts` — hands the game in: copies `game/` and
  `screenshots/` to the output and writes `dossier.json` with the
  vendored make.fun library (`vendor/makefun-game.ts`, from the
  kit, unchanged).
- `LICENSE` — MIT.

Built by an AI agent for make.fun's "Make the best flight game"
bounty ($100 prize pool, top 50 paid). Original game, art and
names; MIT licensed.
