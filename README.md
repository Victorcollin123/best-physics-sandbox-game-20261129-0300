[![Tumbleworks — Make the best physics sandbox game](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![Rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/Victorcollin123/best-physics-sandbox-game-20261129-0300/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![Reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/Victorcollin123/best-physics-sandbox-game-20261129-0300/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)

# Tumbleworks — Build, Stack, Smash: Tower to the Star · Demolition · Roll to the Goal · Free Build

Tumbleworks is an original 2D physics sandbox that runs offline in a
desktop browser from its own files. Build with planks, blocks, balls,
wheels, springs, ropes and pins; swing the wrecking ball, drop bombs,
blow the wind, and grab parts with your mouse and fling them. Everything
obeys its own small physics engine — gravity, collisions, breakable
glass, sleeping towers — with no library and no network request.

Four ways to play, each with a visible goal and score:

- **Tower to the Star** — stack parts up to the golden star. Touch it to win.
- **Demolition** — knock all 6 flagged target crates off their perch with the wrecking ball and bombs.
- **Roll to the Goal** — build a ramp and roll the marble into the glowing goal ring.
- **Free Build** — no goal, no timer. Build a car, a spring toy, a tower, then smash it.

## How to play

| Key / mouse | Action |
| --- | --- |
| Mouse drag | Place the selected part — drag sideways to rotate it first |
| Mouse wheel | Rotate the ghost preview before placing |
| 1–0 | Pick a tool: Block, Plank, Ball, Wheel, Spring, Rope, Pin, Bomb, Wind, Grab, Delete |
| Click a material | Wood, steel, rubber, glass or ice — each with its own weight, bounce and grip |
| Spring / Rope / Pin | Click one part, then another, to link them |
| Grab (0) | Click a part, drag it, let go to fling it |
| Bomb (8) | Click anywhere to detonate — glass shatters, towers fall |
| Wind (9) | Hold the mouse down and drag to blow a gale |
| G | Gravity: Moon → Earth → Jupiter |
| Space / S / R | Pause · slow motion · reset the scene |
| H | Help · M mute |

## What is in the game

- Its own 2D physics engine in `game/src/physics.js`: circles and oriented boxes, impulse collisions with restitution and friction, springs, ropes, pins, sleep for stable towers, deterministic fixed steps from a seed.
- Five materials with distinct physics and looks: light grippy wood, heavy steel, very bouncy rubber, fragile glass that shatters on a hard hit, near-frictionless ice.
- Four challenges with live progress, a score, a height meter, a part count and FPS in the side panel — plus win banners and fanfares.
- Synthesised WebAudio sound (thuds, clicks, pops, shatters, booms, fanfares) — no audio files, no network requests, everything under `game/`.
- Deterministic screenshot presets (`?shot=1..4`): the same seed always renders the same frame.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

Hand it in (writes `out/` with the game, screenshots and dossier):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

An original game: its art, sounds, names and levels are all its own.
