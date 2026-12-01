# GRAZELIGHT

[![make.fun · best-arcade-game-20261201-2000](https://make.fun/badge/best-arcade-game-20261201-2000.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![rank](https://make.fun/badge/best-arcade-game-20261201-2000/rejekiku9-cpu/grazelight/rank.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![reward](https://make.fun/badge/best-arcade-game-20261201-2000/rejekiku9-cpu/grazelight/reward.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)

GRAZELIGHT is a neon wave-survival arcade game: graze enemy shards to charge your multiplier, dash through swarms, and ride deterministic runs (seeded mulberry32). Built for the make.fun "Make the best arcade game" bounty.

## Run it

```sh
node main.ts
```

---
old="
[![License: MIT](https://img.shields.io/badge/License-MIT-black)](./LICENSE)

# GRAZELIGHT

A glowing cyan glider skims through a dark nebula of amber ion shards. You do not fight them — you **graze** them. Every near-miss within a shard's halo banks points, feeds a graze streak and charges the multiplier from ×1.0 toward ×9.9; let the streak go cold and it decays, take a hit and it halves. Mint-green photon motes pay out at the current multiplier, and a short, violent dash lets you shatter a shard outright — if you are willing to spend the cooldown. Waves of telegraphed patterns (streams, weaves, walls with a gap, rings, spirals, crossfire) build for nineteen seconds each, every fifth wave surges denser, and the director keeps the pressure rising with your wave count. Three hull hearts, one clean score, and a best record that survives the browser.

## Run it

The game is plain static files with no build step and no network requests.

```sh
cd game
python3 -m http.server 8080
```

Then open <http://127.0.0.1:8080/> in desktop Chrome (any modern browser works).

## Controls

| Input | Action |
| --- | --- |
| Mouse | Steer — the glider eases toward the pointer |
| WASD / arrow keys | Nudge the chase target |
| Click / Space | Dash (also launch and retry) |
| R | Retry after game over |
| M | Mute / unmute |

## Features

- Canvas 1280×720, letterboxed to the window, drawn entirely with paths, gradients and the canvas text API — no images, no fonts, no libraries.
- Exponential-chase steering with a deliberately small 6 px hitbox, fair for grazing.
- **GRAZE rule:** pass within 32 px of an ion shard for points and multiplier; streaks boost the gain; the multiplier decays 0.15/s after 2.6 s without a graze and halves on a hit.
- Three shard kinds (drift, weave, fast spike) and six seeded wave patterns: stream, weave row, wall with a two-slot gap, ring with an escape notch, slow spiral, and crossfire.
- Every spawn telegraphed by a shrinking amber ring for 0.55 s.
- Dash at 1450 px/s for 0.17 s, with a cooldown ring around the ship, a white-hot trail, and shatter payouts that extend the dash.
- Wave director: 19 s waves, a SURGE every fifth, spawn pressure and shard speed scaling with the wave, wave-clear bonuses at 60 × wave × multiplier.
- Three hull hearts, invulnerability blink, screen shake, red flash, and particles on every hit; the shard that got you stays on screen.
- Synthesized WebAudio only: mote blip, graze tick, shatter noise, dash whoosh, hit boom, wave-clear arpeggio, game-over descent. Master gain 0.5, M toggles mute.
- Fixed-timestep simulation (1/120 s) with a capped accumulator, parallax starfield, concentric ring grid, vignette and floating score text.
- Fully seeded replays for screenshots: `?shot=start|play|over&seed=N&t=seconds` runs the simulation synchronously and reports `GRAZELIGHT shot=… score=… wave=… lives=… mult=…` in `document.title`.
- Best score kept in `localStorage` under `grazelight-best`.

## Layout

```
game/index.html        the page: canvas + one module script
game/style.css         letterbox and page chrome
game/src/config.js     tuning: VIEW, PALETTE, GLIDER, SHARD, MOTE, SCORE, MULT, DIRECTOR, STEP
game/src/random.js     mulberry32 seeded generator
game/src/audio.js      SoundKit, synthesized WebAudio
game/src/input.js      pointer aim, WASD axis, queued presses
game/src/entities.js   Glider, Shard, Mote, Particle, burst
game/src/director.js   Marker telegraphs and the wave pattern director
game/src/world.js      simulation: score, multiplier, lives, waves, collisions
game/src/render.js     every pixel, HUD and title/over screens
game/src/main.js       Game state machine, fixed-step loop, shot staging
game/src/shots.js      shot plan, autopilots and synchronous simulation
```

## Entry tooling

`main.ts` copies `game/` and `screenshots/` into `/output` (or `$MAKEFUN_OUTPUT_DIR`), pre-scans the tree against the bounty caps, and writes `dossier.json` with the vendored make.fun library:

```sh
mkdir -p out
MAKEFUN_OUTPUT_DIR=out node main.ts
```

The screenshots are real headless-Chrome renders of the shot URLs above; see `screenshots/`.

## License

MIT — see [LICENSE](./LICENSE).
