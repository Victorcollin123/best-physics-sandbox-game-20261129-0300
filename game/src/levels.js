// Tumbleworks — the four play modes: what the player is asked to build,
// what counts as done, and the preset scenes each mode opens with.
// Every scene is built from a seed, so a screenshot preset replays
// exactly and the Node sim can check the same layouts.

import { makeBody, makeRope, makePin, makeSpring } from './physics.js';
import { materialPhysics } from './materials.js';
import { makeRng, range } from './rng.js';

export const WORLD_W = 1280;
export const WORLD_H = 720;
export const GROUND_Y = 660;
export const STAR = { x: 640, y: 118, r: 34 };

export const CHALLENGES = [
  {
    id: 'tower',
    name: 'Tower to the Star',
    tagline: 'Stack parts up to the golden star. Touch it to win.',
    goal: 'Reach the star at the top of the sky',
    hint: 'Planks bridge, steel anchors, glass is a gamble.',
  },
  {
    id: 'demolition',
    name: 'Demolition',
    tagline: 'Knock every target crate off its perch. Ball, bombs, gravity.',
    goal: 'Topple all 6 target crates',
    hint: 'Swing the wrecking ball — or drop a bomb behind the stack.',
  },
  {
    id: 'roll',
    name: 'Roll to the Goal',
    tagline: 'Build a ramp and roll the marble into the glowing goal.',
    goal: 'Roll the marble into the goal ring',
    hint: 'Ice slides far. Rubber bounces over gaps.',
  },
  {
    id: 'free',
    name: 'Free Build',
    tagline: 'No goal, no timer — just build, stack, smash and play.',
    goal: 'Build whatever you like',
    hint: 'Try a car: box + two wheels, pinned together.',
  },
];

export function challengeById(id) {
  return CHALLENGES.find((c) => c.id === id) || CHALLENGES[3];
}

// Spawn helpers shared by the scene builders.
export function spawnBox(world, x, y, w, h, material, angle = 0, label = '') {
  const p = materialPhysics(material);
  const body = makeBody({
    kind: 'box', x, y, w, h, material, angle, label,
    density: p.density, restitution: p.restitution, friction: p.friction,
  });
  world.bodies.push(body);
  return body;
}

export function spawnBall(world, x, y, r, material, label = '') {
  const p = materialPhysics(material);
  const body = makeBody({
    kind: 'circle', x, y, r, material, label,
    density: p.density, restitution: p.restitution, friction: p.friction,
  });
  world.bodies.push(body);
  return body;
}

// --- Tower to the Star: a starter stack and a few spare parts. ---
export function buildTowerScene(world, seed) {
  const rng = makeRng(seed);
  const parts = [];
  // A low starter tower the player extends: three planks, two blocks.
  parts.push(spawnBox(world, 590, 636, 120, 24, 'wood', 0, 'plank'));
  parts.push(spawnBox(world, 560, 600, 24, 48, 'wood', 0, 'block'));
  parts.push(spawnBox(world, 620, 600, 24, 48, 'wood', 0, 'block'));
  parts.push(spawnBox(world, 590, 564, 120, 24, 'wood', 0, 'plank'));
  parts.push(spawnBox(world, 590, 540, 48, 24, 'steel', 0, 'block'));
  // Loose parts to pick up and place.
  parts.push(spawnBox(world, 200, 636, 90, 22, 'wood', 0, 'plank'));
  parts.push(spawnBox(world, 330, 636, 90, 22, 'wood', 0.12, 'plank'));
  parts.push(spawnBox(world, 1080, 636, 90, 22, 'steel', 0, 'plank'));
  parts.push(spawnBall(world, 980, 630, 26, 'rubber', 'ball'));
  parts.push(spawnBall(world, 150, 630, 20, 'glass', 'ball'));
  // A couple of drifting planks, for colour — kept left of the tower
  // (x 380–500) so they never spawn overlapping its upper storeys:
  // two parts born interpenetrating explode apart on the first step.
  for (let i = 0; i < 3; i++) {
    const b = spawnBox(world, range(rng, 380, 500), range(rng, 300, 420), 70, 18, 'wood', range(rng, -0.4, 0.4), 'plank');
    b.vy = range(rng, -20, 20);
    parts.push(b);
  }
  return parts;
}

// --- Demolition: a crate tower with flagged targets + a wrecking ball. ---
export function buildDemolitionScene(world, seed) {
  const rng = makeRng(seed);
  const targets = [];
  const cx = 880;
  // Three-storey crate stack; the flagged crates are the targets.
  const rows = [
    [cx - 70, 636, 60, 'wood'],
    [cx, 636, 60, 'wood'],
    [cx + 70, 636, 60, 'wood'],
    [cx - 35, 588, 60, 'steel'],
    [cx + 35, 588, 60, 'glass'],
    [cx, 540, 60, 'wood'],
  ];
  for (const [x, y, size, mat] of rows) {
    targets.push(spawnBox(world, x, y, size, size, mat, 0, 'target'));
  }
  // A glass pane leaning on the stack, and a spare crate.
  targets.push(spawnBox(world, cx + 130, 620, 24, 90, 'glass', 0.25, 'target'));
  spawnBox(world, 1050, 636, 60, 60, 'wood', 0, 'crate');
  // The crane: a static arm with a wrecking ball on a rope.
  const arm = makeBody({
    kind: 'box', x: 300, y: 150, w: 260, h: 18, material: 'steel',
    restitution: 0.1, friction: 0.5, isStatic: true, label: 'crane',
  });
  world.bodies.push(arm);
  const ball = spawnBall(world, 420, 300, 34, 'steel', 'wrecker');
  world.constraints.push(makeRope(ball, null, 0, 0, 420, 150, 190));
  // A few loose balls to throw.
  spawnBall(world, 180, 630, 24, 'rubber', 'ball');
  spawnBall(world, 120, 630, 20, 'rubber', 'ball');
  void rng;
  return { targets, ball };
}

// --- Roll to the Goal: a marble, a goal ring, and a gap to bridge. ---
export function buildRollScene(world, seed) {
  const rng = makeRng(seed);
  // A high ledge on the left where the marble starts.
  const ledge = makeBody({
    kind: 'box', x: 170, y: 470, w: 220, h: 22, material: 'stone',
    restitution: 0.1, friction: 0.7, isStatic: true, label: 'ledge',
  });
  world.bodies.push(ledge);
  const marble = spawnBall(world, 150, 430, 22, 'rubber', 'marble');
  // The goal ring on the right, low.
  const goal = { x: 1130, y: 600, r: 46 };
  // A half-built ramp stub and loose planks to finish it.
  spawnBox(world, 420, 600, 130, 20, 'wood', -0.5, 'plank');
  spawnBox(world, 560, 636, 110, 20, 'wood', 0.15, 'plank');
  spawnBox(world, 700, 636, 110, 20, 'ice', -0.1, 'plank');
  spawnBox(world, 850, 636, 110, 20, 'wood', 0.1, 'plank');
  spawnBall(world, 950, 630, 20, 'rubber', 'ball');
  void rng;
  return { marble, goal };
}

// --- Free Build: a starter car, a spring toy, and loose parts. ---
export function buildFreeScene(world, seed) {
  const rng = makeRng(seed);
  // A little car: body + two wheels pinned on.
  const carBody = spawnBox(world, 420, 600, 110, 44, 'wood', 0, 'car');
  const wheelA = spawnBall(world, 385, 636, 20, 'rubber', 'wheel');
  const wheelB = spawnBall(world, 455, 636, 20, 'rubber', 'wheel');
  world.constraints.push(makePin(carBody, wheelA, -35, 18, 0, 0));
  world.constraints.push(makePin(carBody, wheelB, 35, 18, 0, 0));
  // A springy tower toy.
  const base = spawnBox(world, 850, 636, 90, 24, 'steel', 0, 'block');
  const top = spawnBox(world, 850, 560, 70, 22, 'wood', 0, 'block');
  world.constraints.push(makeSpring(base, top, 0, -10, 0, 8, 55, 0.05));
  // Loose parts scattered for play.
  spawnBox(world, 200, 636, 90, 22, 'wood', 0.2, 'plank');
  spawnBox(world, 1080, 636, 90, 22, 'glass', -0.15, 'plank');
  spawnBall(world, 1030, 630, 24, 'rubber', 'ball');
  spawnBall(world, 640, 630, 18, 'ice', 'ball');
  void rng;
  return { carBody, wheelA, wheelB };
}

// Progress checks, read by the HUD and the win banners.
export function towerProgress(world) {
  let top = GROUND_Y;
  let touching = false;
  for (const body of world.bodies) {
    if (body.isStatic || body.broken || body.label === 'ground') continue;
    // A part flung off the top of the screen is not part of a tower.
    if (body.y < 0) continue;
    const highest = body.kind === 'circle' ? body.y - body.r : body.y - Math.hypot(body.w, body.h) / 2;
    if (highest < top) top = highest;
    const d = Math.hypot(body.x - STAR.x, body.y - STAR.y);
    const reach = (body.kind === 'circle' ? body.r : Math.hypot(body.w, body.h) / 2) + STAR.r;
    if (d < reach) touching = true;
  }
  const height = Math.max(0, Math.round(GROUND_Y - top));
  return { height, done: touching, target: GROUND_Y - STAR.y };
}

export function demolitionProgress(targets) {
  let down = 0;
  for (const t of targets) {
    if (t.broken) {
      down++;
      continue;
    }
    const fell = t.y > GROUND_Y - 10 || Math.abs(t.angle) > 1.1 || t.x < 700 || t.x > 1080;
    if (fell) down++;
  }
  return { down, total: targets.length, done: down >= targets.length };
}

export function rollProgress(marble, goal) {
  if (!marble) return { done: false, dist: 999 };
  const d = Math.hypot(marble.x - goal.x, marble.y - goal.y);
  return { done: d < goal.r + 10, dist: Math.round(d) };
}
