// Tumbleworks — headless balance/function sim (Node, no browser).
// Imports the real game modules (physics.js, levels.js) and checks the
// behaviours the game promises: a tower stands, removing its support
// collapses it, a spring pulls back, a rope holds, a launched ball
// reaches the goal, glass breaks on a hard hit, a bomb moves bodies,
// and the same seed always gives the same world.
// Usage: node tools/sim.mjs

import {
  createWorld, addGround, stepWorld, makeBody, makeSpring, makeRope,
  makePin, explode, removeBody, resetBodyIds,
} from '../game/src/physics.js';
import {
  buildTowerScene, buildRollScene, spawnBox, spawnBall,
  GROUND_Y, WORLD_W, WORLD_H,
} from '../game/src/levels.js';
import { breakThreshold } from '../game/src/materials.js';

const DT = 1 / 120;
let failures = 0;
let checks = 0;

function check(name, ok, detail = '') {
  checks++;
  if (ok) console.log(`  ok   ${name}${detail ? ` — ${detail}` : ''}`);
  else {
    failures++;
    console.error(`  FAIL ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

function step(world, seconds, onImpact) {
  const n = Math.round(seconds / DT);
  for (let i = 0; i < n; i++) stepWorld(world, DT, onImpact);
}

function freshWorld() {
  resetBodyIds();
  const world = createWorld({ gravity: 900, width: WORLD_W, height: WORLD_H, groundY: GROUND_Y });
  addGround(world);
  return world;
}

function snapshot(world) {
  return world.bodies
    .filter((b) => !b.isStatic)
    .map((b) => `${b.id}:${b.x.toFixed(2)},${b.y.toFixed(2)},${b.angle.toFixed(3)}`)
    .join('|');
}

// 1. A tower stands under gravity.
{
  const world = freshWorld();
  buildTowerScene(world, 20261129);
  step(world, 5);
  const starter = world.bodies.filter((b) => !b.isStatic && (b.label === 'plank' || b.label === 'block'));
  const standing = starter.filter((b) => b.y < GROUND_Y - 5 && Math.abs(b.angle) < 0.5).length;
  check('tower stands after 5 s', standing >= 4, `${standing}/${starter.length} starter parts still up`);
}

// 2. Removing the support collapses the tower.
{
  const world = freshWorld();
  buildTowerScene(world, 20261129);
  const supports = world.bodies.filter((b) => b.label === 'block' && b.y > 580 && b.y < 620);
  const topPlank = world.bodies.find((b) => b.label === 'plank' && b.y > 550 && b.y < 575);
  const yBefore = topPlank ? topPlank.y : -1;
  for (const s of supports) removeBody(world, s);
  step(world, 2);
  check('removing support collapses the tower', topPlank && topPlank.y > yBefore + 40, `top plank ${yBefore.toFixed(0)} -> ${topPlank ? topPlank.y.toFixed(0) : 'gone'}`);
}

// 3. A spring pulls two bodies back together.
{
  const world = freshWorld();
  const a = spawnBox(world, 400, 300, 40, 40, 'wood');
  const b = spawnBox(world, 560, 300, 40, 40, 'wood');
  world.constraints.push(makeSpring(a, b, 0, 0, 0, 0, 60, 0.05));
  const d0 = Math.hypot(b.x - a.x, b.y - a.y);
  step(world, 2);
  const d1 = Math.hypot(b.x - a.x, b.y - a.y);
  check('spring pulls bodies toward rest length', d1 < d0 - 20, `${d0.toFixed(0)} -> ${d1.toFixed(0)} px`);
}

// 4. A rope holds a hanging ball.
{
  const world = freshWorld();
  const ball = spawnBall(world, 640, 400, 24, 'steel');
  world.constraints.push(makeRope(ball, null, 0, 0, 640, 150, 200));
  step(world, 3);
  const dist = Math.hypot(ball.x - 640, ball.y - 150);
  check('rope holds the ball within max length', dist <= 205, `anchor distance ${dist.toFixed(0)} px (max 200)`);
}

// 5. A pinned wheel stays attached to its car body.
{
  const world = freshWorld();
  const car = spawnBox(world, 420, 600, 110, 44, 'wood');
  const wheel = spawnBall(world, 385, 636, 20, 'rubber');
  world.constraints.push(makePin(car, wheel, -35, 18, 0, 0));
  wheel.vx = 300;
  step(world, 1.5);
  // Anchor world position, rotation included.
  const c = Math.cos(car.angle);
  const s = Math.sin(car.angle);
  const ax = car.x + -35 * c - 18 * s;
  const ay = car.y + -35 * s + 18 * c;
  const d = Math.hypot(wheel.x - ax, wheel.y - ay);
  check('pin keeps wheel on the car', d < 60, `pin-point drift ${d.toFixed(0)} px`);
}

// 6. A launched ball rolls down a pinned ramp into the goal.
{
  const world = freshWorld();
  const { marble, goal } = buildRollScene(world, 20261129);
  // A ramp of static planks from the ledge down to the goal.
  const ramp = [
    [360, 505, 0.19], [520, 535, 0.19], [680, 565, 0.19], [840, 595, 0.19], [1000, 620, 0.19],
  ];
  for (const [x, y, angle] of ramp) {
    const plank = makeBody({
      kind: 'box', x, y, w: 220, h: 18, material: 'wood', angle,
      density: 0.9, restitution: 0.15, friction: 0.55, isStatic: true, label: 'ramp',
    });
    world.bodies.push(plank);
  }
  marble.vx = 120;
  let reached = false;
  for (let i = 0; i < 12 * 120; i++) {
    stepWorld(world, DT);
    if (Math.hypot(marble.x - goal.x, marble.y - goal.y) < goal.r + 10) {
      reached = true;
      break;
    }
  }
  check('launched ball reaches the goal', reached, `marble at (${marble.x.toFixed(0)}, ${marble.y.toFixed(0)}), goal (${goal.x}, ${goal.y})`);
}

// 7. Glass breaks on a hard hit (impact above its threshold).
{
  const world = freshWorld();
  const glass = spawnBall(world, 640, 120, 22, 'glass');
  let maxImpact = 0;
  step(world, 3, (a, b, impact) => {
    if (a === glass || b === glass) maxImpact = Math.max(maxImpact, impact);
  });
  check('glass takes a breaking hit when dropped', maxImpact > breakThreshold(glass), `max impact ${maxImpact.toFixed(0)} vs threshold ${breakThreshold(glass).toFixed(0)}`);
}

// 8. A bomb moves bodies.
{
  const world = freshWorld();
  buildTowerScene(world, 20261129);
  const before = world.bodies.filter((b) => !b.isStatic).map((b) => b.x);
  explode(world, 590, 620, 200, 700);
  step(world, 1);
  const moved = world.bodies.filter((b, i) => !b.isStatic && Math.abs(b.x - before[i]) > 20).length;
  check('bomb blast moves bodies', moved >= 3, `${moved} bodies displaced > 20 px`);
}

// 9. Same seed, same world: determinism.
{
  const run = () => {
    const world = freshWorld();
    buildTowerScene(world, 20261129);
    const b = spawnBall(world, 500, 200, 24, 'rubber');
    b.vy = 300;
    step(world, 3);
    return snapshot(world);
  };
  const first = run();
  const second = run();
  check('deterministic: same seed gives the same world', first === second);
}

// 10. Rubber bounces: a dropped rubber ball rebounds high.
{
  const world = freshWorld();
  const ball = spawnBall(world, 640, 200, 24, 'rubber');
  let minYAfterBounce = Infinity;
  let bounced = false;
  for (let i = 0; i < 4 * 120; i++) {
    stepWorld(world, DT);
    if (ball.vy < 0 && ball.y > GROUND_Y - 120) bounced = true;
    if (bounced && ball.vy < 0) minYAfterBounce = Math.min(minYAfterBounce, ball.y);
  }
  check('rubber ball rebounds after hitting the ground', bounced && minYAfterBounce < GROUND_Y - 120, `rebound apex y=${minYAfterBounce.toFixed(0)} (ground ${GROUND_Y})`);
}

console.log(`\nsim: ${checks - failures}/${checks} checks passed`);
if (failures > 0) process.exit(1);
