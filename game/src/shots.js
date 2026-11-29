// Tumbleworks — deterministic screenshot presets (?shot=1..4&seed=…).
// Each preset builds a seeded scene, steps the real physics a fixed
// number of steps, and leaves the game in a photogenic state. The same
// seed always renders the same frame, so a re-shoot is byte-stable
// apart from the clock-driven cloud drift (kept tiny).

import { stepWorld, explode, removeBody } from './physics.js';
import {
  spawnBox, spawnBall, towerProgress, demolitionProgress,
  STAR, GROUND_Y,
} from './levels.js';
import { makeRng } from './rng.js';

const DT = 1 / 120;

export function presetChallenge(shot) {
  if (shot === '1') return 'tower';
  if (shot === '2') return 'demolition';
  if (shot === '3') return 'free';
  if (shot === '4') return 'tower';
  return 'free';
}

function stepShot(game, steps, seed) {
  const rng = makeRng(seed);
  for (let i = 0; i < steps; i++) {
    game.time += DT;
    stepWorld(game.world, DT, (a, b, impulse) => {
      for (const body of [a, b]) {
        if (body.material === 'glass' && !body.isStatic && !body.broken && impulse > 1400) {
          body.broken = true;
          removeBody(game.world, body);
          for (let k = 0; k < 10; k++) {
            game.particles.push({
              x: body.x, y: body.y,
              vx: (rng() - 0.5) * 400, vy: -rng() * 300,
              life: 0.8, maxLife: 0.8, size: 4 + rng() * 5,
              color: 'rgba(150, 210, 235, 0.9)', shape: 'rect',
              rot: rng() * 6, rotVel: (rng() - 0.5) * 10,
            });
          }
        }
      }
    });
    for (const p of game.particles) {
      p.life -= DT;
      p.x += p.vx * DT;
      p.y += p.vy * DT;
      p.vy += 500 * DT;
    }
    game.particles = game.particles.filter((p) => p.life > 0);
  }
  game.partCount = game.world.bodies.filter((b) => !b.isStatic && !b.broken).length;
}

function refreshProgress(game) {
  if (game.challenge.id === 'tower') game.progress = towerProgress(game.world);
  else if (game.challenge.id === 'demolition') game.progress = demolitionProgress(game.targets);
}

// Shot 1 — built parts in motion: a tower going up, balls mid-bounce.
function shotTowerMotion(game, seed) {
  game.tool = 'block';
  game.material = 'wood';
  game.score = 140;
  game.placed = 12;
  // Extend the starter tower two storeys higher.
  spawnBox(game.world, 560, 528, 24, 48, 'wood', 0, 'block');
  spawnBox(game.world, 620, 528, 24, 48, 'wood', 0, 'block');
  spawnBox(game.world, 590, 492, 130, 20, 'wood', 0, 'plank');
  spawnBox(game.world, 560, 456, 24, 48, 'steel', 0, 'block');
  spawnBox(game.world, 620, 456, 24, 48, 'steel', 0, 'block');
  spawnBox(game.world, 590, 420, 130, 20, 'wood', 0, 'plank');
  // Balls dropped from above, mid-flight and mid-bounce — kept clear
  // of the tower itself, so the tower stands and the balls fly free.
  const b1 = spawnBall(game.world, 320, 180, 26, 'rubber', 'ball');
  b1.vy = 300;
  const b2 = spawnBall(game.world, 960, 140, 22, 'rubber', 'ball');
  b2.vy = 240;
  b2.vx = -60;
  const b3 = spawnBall(game.world, 820, 90, 20, 'glass', 'ball');
  b3.vy = 420;
  const b4 = spawnBall(game.world, 200, 300, 24, 'ice', 'ball');
  b4.vx = 220;
  stepShot(game, 240, seed);
  refreshProgress(game);
}

// Shot 2 — a structure mid-collapse: the wrecking ball swings in and a
// bomb goes off at the base of the demolition stack.
function shotCollapse(game, seed) {
  game.tool = 'bomb';
  game.material = 'wood';
  game.score = 340;
  game.placed = 6;
  const ball = game.world.bodies.find((b) => b.label === 'wrecker');
  if (ball) {
    ball.vx = 620;
    ball.vy = -80;
  }
  explode(game.world, 880, 620, 200, 700);
  // Glass in the blast shatters into shards.
  for (const body of [...game.world.bodies]) {
    if (body.material === 'glass' && !body.isStatic && !body.broken) {
      if (Math.hypot(body.x - 880, body.y - 620) < 220) {
        body.broken = true;
        removeBody(game.world, body);
      }
    }
  }
  for (let i = 0; i < 22; i++) {
    game.particles.push({
      x: 880 + (i % 5) * 12 - 24, y: 620 - (i % 4) * 10,
      vx: (i - 11) * 40, vy: -200 - (i % 7) * 30,
      life: 0.9, maxLife: 0.9, size: 5 + (i % 4),
      color: i % 3 === 0 ? '#ff9d2e' : '#5a4630', shape: 'rect',
      rot: i, rotVel: 4,
    });
  }
  stepShot(game, 150, seed);
  refreshProgress(game);
}

// Shot 3 — the build toolbar, front and centre: a steel plank about to
// be placed over a half-built structure, with the car rolling below.
function shotToolbar(game, seed) {
  game.tool = 'plank';
  game.material = 'steel';
  game.score = 90;
  game.placed = 8;
  game.mouse = { x: 700, y: 430 };
  game.ghostAngle = 0.32;
  game.ghost = {
    shape: 'box', w: 124, h: 20, label: 'plank',
    x: 700, y: 430, angle: 0.32, material: 'steel', valid: true,
  };
  // A half-built bridge the ghost plank is about to finish.
  spawnBox(game.world, 560, 560, 110, 20, 'wood', 0.15, 'plank');
  spawnBox(game.world, 620, 500, 24, 90, 'steel', 0, 'block');
  const rolling = spawnBall(game.world, 300, 200, 24, 'rubber', 'ball');
  rolling.vy = 200;
  rolling.vx = 140;
  stepShot(game, 90, seed);
  refreshProgress(game);
  // Keep the ghost where the player left it after the step.
  game.ghost = {
    shape: 'box', w: 124, h: 20, label: 'plank',
    x: 700, y: 430, angle: 0.32, material: 'steel', valid: true,
  };
  game.mouse = { x: 700, y: 430 };
}

// Shot 4 — the visible result: a tall solid tower that genuinely
// reaches the star, settled and standing, with the win banner up.
// A solid column of wide flat boxes stands where a ladder of narrow
// columns buckles, so the scene is cleared first and the tower built
// alone, dead vertical, alternating wood and steel.
function shotResult(game, seed) {
  game.tool = 'grab';
  game.material = 'wood';
  for (const body of [...game.world.bodies]) {
    if (!body.isStatic) removeBody(game.world, body);
  }
  spawnBox(game.world, 640, 648, 240, 20, 'wood', 0, 'plank');
  for (let i = 0; i < 16; i++) {
    const y = 611 - i * 34;
    spawnBox(game.world, 640, y, 130, 34, i % 2 === 0 ? 'wood' : 'steel', 0, 'block');
  }
  // Loose balls at the edges, for colour and scale.
  spawnBall(game.world, 180, 630, 24, 'rubber', 'ball');
  spawnBall(game.world, 1080, 630, 22, 'ice', 'ball');
  spawnBox(game.world, 1080, 636, 90, 22, 'steel', 0, 'plank');
  // A crowning ball that touches the star.
  const crown = spawnBall(game.world, 640, 152, 22, 'rubber', 'ball');
  crown.vy = 10;
  stepShot(game, 360, seed);
  refreshProgress(game);
  game.score = 620;
  game.placed = 18;
  if (game.progress.done) {
    game.won = true;
    game.banner = { title: '★ STAR REACHED! ★', sub: 'Your tower touched the star — +500 points' };
    game.bannerUntil = game.time + 4;
  }
  void STAR;
  void GROUND_Y;
}

export function applyShot(game, shot, seed) {
  if (shot === '1') shotTowerMotion(game, seed);
  else if (shot === '2') shotCollapse(game, seed);
  else if (shot === '3') shotToolbar(game, seed);
  else if (shot === '4') shotResult(game, seed);
}
