// Tumbleworks — the game itself: state, the fixed-step loop, every tool's
// behaviour, the four challenges and their scoring, particles, breaking
// glass, and the deterministic screenshot presets (?shot=1..4).

import {
  createWorld, addGround, stepWorld, makeBody, makeSpring, makeRope, makePin,
  explode, removeBody, bodyAt, wakeBody, resetBodyIds,
} from './physics.js';
import { MATERIALS, MATERIAL_ORDER, materialPhysics, breakThreshold } from './materials.js';
import {
  CHALLENGES, challengeById, buildTowerScene, buildDemolitionScene,
  buildRollScene, buildFreeScene, towerProgress, demolitionProgress,
  rollProgress, STAR, GROUND_Y, WORLD_W, WORLD_H,
} from './levels.js';
import { createSoundBank } from './audio.js';
import {
  drawBackground, drawBody, drawConstraint, drawParticles, drawGhost,
  drawStar, drawGoal, drawToolbar, drawSidePanel, drawBottomBar, drawBanner,
  drawTitleScreen, drawHelpScreen, drawPauseScreen, toolbarButtonRects,
  materialSwatchRects, TOOLBAR_H, PANEL_X,
} from './render.js';
import { attachInput, hitRect, keyToTool, keyToChallenge } from './input.js';
import { makeRng, range } from './rng.js';
import { applyShot, presetChallenge } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = WORLD_W;
canvas.height = WORLD_H;

const GRAVITIES = [
  { name: 'Moon', g: 340 },
  { name: 'Earth', g: 900 },
  { name: 'Jupiter', g: 2200 },
];

const SHOT_SEED = 20261129;

// --- Game state -----------------------------------------------------------
const game = {
  screen: 'title', // 'title' | 'playing'
  helpOpen: false,
  paused: false,
  slowMo: false,
  muted: false,
  challenge: CHALLENGES[3],
  world: null,
  seed: SHOT_SEED,
  rng: makeRng(SHOT_SEED),
  tool: 'plank',
  material: 'wood',
  ghostAngle: 0,
  mouse: { x: 640, y: 360 },
  ghost: null,
  score: 0,
  placed: 0,
  partCount: 0,
  fps: 60,
  gravityIndex: 1,
  progress: { height: 0, done: false },
  targets: [],
  marble: null,
  goal: null,
  banner: null,
  bannerUntil: 0,
  won: false,
  particles: [],
  linkStart: null, // { body, lx, ly } for spring / rope / pin
  grabCon: null, // mouse spring while grabbing
  windOn: false,
  windDir: { x: 1, y: 0 },
  time: 0,
  titleCards: [],
  sound: createSoundBank(),
  countedDown: new Set(),
  lastImpactAt: 0,
};

function gravityName() {
  return GRAVITIES[game.gravityIndex].name;
}

function hintForTool() {
  const hints = {
    block: 'Click to drop a wooden block — drag sideways to rotate it first.',
    plank: 'Click to place a plank. Scroll to rotate the ghost preview.',
    ball: 'Click to drop a bouncy ball. Rubber bounces highest.',
    wheel: 'Click to drop a wheel. Pin two wheels to a block to make a car.',
    spring: 'Click one part, then another, to join them with a spring.',
    rope: 'Click one part, then another, to tie them with a rope.',
    pin: 'Click one part, then another, to bolt them together.',
    bomb: 'Click anywhere to detonate. Glass shatters, towers fall.',
    wind: 'Hold the mouse down and drag to blow a gale.',
    grab: 'Click a part, drag it around, let go to fling it.',
    delete: 'Click a part to remove it. The ground stays.',
  };
  return hints[game.tool] || '';
}

// --- Scene setup ----------------------------------------------------------
function newWorld() {
  resetBodyIds();
  const world = createWorld({ gravity: GRAVITIES[game.gravityIndex].g, width: WORLD_W, height: WORLD_H, groundY: GROUND_Y });
  addGround(world);
  return world;
}

function startChallenge(id, seed) {
  game.challenge = challengeById(id);
  game.seed = seed ?? SHOT_SEED;
  game.rng = makeRng(game.seed);
  game.world = newWorld();
  game.targets = [];
  game.marble = null;
  game.goal = null;
  game.score = 0;
  game.placed = 0;
  game.won = false;
  game.banner = null;
  game.particles = [];
  game.linkStart = null;
  game.grabCon = null;
  game.countedDown = new Set();
  game.screen = 'playing';
  game.paused = false;
  if (game.challenge.id === 'tower') {
    buildTowerScene(game.world, game.seed);
    game.progress = towerProgress(game.world);
  } else if (game.challenge.id === 'demolition') {
    const built = buildDemolitionScene(game.world, game.seed);
    game.targets = built.targets;
    game.progress = demolitionProgress(game.targets);
  } else if (game.challenge.id === 'roll') {
    const built = buildRollScene(game.world, game.seed);
    game.marble = built.marble;
    game.goal = built.goal;
    game.progress = rollProgress(game.marble, game.goal);
  } else {
    buildFreeScene(game.world, game.seed);
    game.progress = { height: 0, done: false };
  }
  updatePartCount();
  updateProgress();
}

function updatePartCount() {
  game.partCount = game.world.bodies.filter((b) => !b.isStatic && !b.broken).length;
}

function updateProgress() {
  if (game.challenge.id === 'tower') game.progress = towerProgress(game.world);
  else if (game.challenge.id === 'demolition') game.progress = demolitionProgress(game.targets);
  else if (game.challenge.id === 'roll') game.progress = rollProgress(game.marble, game.goal);
}

// --- Particles ------------------------------------------------------------
function burst(x, y, color, count, speed, shape) {
  for (let i = 0; i < count; i++) {
    const a = game.rng() * Math.PI * 2;
    const v = speed * (0.4 + game.rng() * 0.8);
    game.particles.push({
      x, y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v - speed * 0.3,
      life: 0.5 + game.rng() * 0.6,
      maxLife: 1.1,
      size: 3 + game.rng() * 6,
      color,
      shape: shape || 'rect',
      rot: game.rng() * Math.PI * 2,
      rotVel: (game.rng() - 0.5) * 10,
    });
  }
}

function updateParticles(dt) {
  for (const p of game.particles) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 500 * dt;
    p.rot += p.rotVel * dt;
  }
  game.particles = game.particles.filter((p) => p.life > 0);
}

// --- Breaking glass -------------------------------------------------------
function shatterGlass(body) {
  body.broken = true;
  removeBody(game.world, body);
  burst(body.x, body.y, 'rgba(150, 210, 235, 0.9)', 16, 260, 'rect');
  burst(body.x, body.y, '#ffffff', 6, 180, 'star');
  game.sound.shatter();
  game.score += 25;
  updatePartCount();
}

// --- Scoring events -------------------------------------------------------
function checkWin() {
  updateProgress();
  if (game.won || !game.progress.done) return;
  game.won = true;
  if (game.challenge.id === 'tower') {
    game.score += 500;
    game.banner = { title: '★ STAR REACHED! ★', sub: `Your tower touched the star — +500 points` };
    game.sound.fanfare();
    burst(STAR.x, STAR.y, '#ffd94d', 30, 320, 'star');
  } else if (game.challenge.id === 'demolition') {
    game.score += 400;
    game.banner = { title: '✓ DEMOLITION COMPLETE!', sub: 'Every target crate is down — +400 points' };
    game.sound.fanfare();
  } else if (game.challenge.id === 'roll') {
    game.score += 400;
    game.banner = { title: '✓ GOAL! THE MARBLE IS IN!', sub: 'A perfect roll — +400 points' };
    game.sound.fanfare();
    burst(game.goal.x, game.goal.y, '#2fbf71', 30, 300, 'star');
  }
  game.bannerUntil = game.time + 4;
}

// --- Placing parts --------------------------------------------------------
function ghostShape() {
  if (game.tool === 'block') return { shape: 'box', w: 52, h: 52, label: 'block' };
  if (game.tool === 'plank') return { shape: 'box', w: 124, h: 20, label: 'plank' };
  if (game.tool === 'ball') return { shape: 'circle', r: 26, label: 'ball' };
  if (game.tool === 'wheel') return { shape: 'circle', r: 24, label: 'wheel' };
  return null;
}

function updateGhost() {
  const shape = ghostShape();
  if (!shape) {
    game.ghost = null;
    return;
  }
  const { x, y } = game.mouse;
  const valid = x > 24 && x < PANEL_X - 24 && y > TOOLBAR_H + 16 && y < GROUND_Y + 30;
  game.ghost = { ...shape, x, y, angle: game.ghostAngle, material: game.material, valid };
}

function placeGhostPart() {
  const g = game.ghost;
  if (!g || !g.valid) return;
  const p = materialPhysics(game.material);
  const opts = {
    x: g.x, y: g.y, material: game.material, angle: g.angle || 0,
    density: p.density, restitution: p.restitution, friction: p.friction,
    label: g.label,
  };
  let body;
  if (g.shape === 'circle') body = makeBody({ ...opts, kind: 'circle', r: g.r });
  else body = makeBody({ ...opts, kind: 'box', w: g.w, h: g.h });
  game.world.bodies.push(body);
  game.placed++;
  game.score += 10;
  game.sound.place();
  burst(g.x, g.y, '#ffffff', 6, 120, 'circle');
  updatePartCount();
}

// --- Tools ----------------------------------------------------------------
function localPoint(body, x, y) {
  const c = Math.cos(-body.angle);
  const s = Math.sin(-body.angle);
  const dx = x - body.x;
  const dy = y - body.y;
  return { lx: dx * c - dy * s, ly: dx * s + dy * c };
}

function linkBodies(tool, a, aPt, b, bPt) {
  if (tool === 'spring') {
    const rest = Math.hypot(bPt.x - aPt.x, bPt.y - aPt.y);
    game.world.constraints.push(makeSpring(a, b, aPt.lx, aPt.ly, bPt.lx, bPt.ly, Math.max(20, rest), 0.05));
  } else if (tool === 'rope') {
    const len = Math.hypot(bPt.x - aPt.x, bPt.y - aPt.y);
    game.world.constraints.push(makeRope(a, b, aPt.lx, aPt.ly, bPt.lx, bPt.ly, Math.max(20, len)));
  } else if (tool === 'pin') {
    game.world.constraints.push(makePin(a, b, aPt.lx, aPt.ly, bPt.lx, bPt.ly));
  }
  game.sound.snap();
  game.score += 15;
}

function detonate(x, y) {
  explode(game.world, x, y, 190, 620);
  burst(x, y, '#ff9d2e', 26, 420, 'circle');
  burst(x, y, '#5a4630', 14, 240, 'rect');
  burst(x, y, '#ffd94d', 10, 520, 'star');
  game.sound.boom();
  // Glass caught in the blast shatters.
  for (const body of [...game.world.bodies]) {
    if (body.material === 'glass' && !body.isStatic && !body.broken) {
      if (Math.hypot(body.x - x, body.y - y) < 200) shatterGlass(body);
    }
  }
}

function onCanvasDown(x, y) {
  game.sound.ensure();
  if (game.screen === 'title') {
    for (const card of game.titleCards) {
      if (hitRect(x, y, card)) {
        game.sound.click();
        startChallenge(card.id);
        return;
      }
    }
    return;
  }
  if (game.helpOpen) {
    game.helpOpen = false;
    return;
  }
  // Toolbar buttons.
  for (const b of toolbarButtonRects()) {
    if (hitRect(x, y, b)) {
      game.tool = b.id;
      game.linkStart = null;
      game.sound.click();
      return;
    }
  }
  // Material swatches.
  for (const sw of materialSwatchRects()) {
    if (hitRect(x, y, sw)) {
      game.material = sw.name;
      game.sound.click();
      return;
    }
  }
  // Side panel: not interactive, ignore clicks there.
  if (x > PANEL_X) return;
  if (game.paused) return;

  if (game.tool === 'bomb') {
    detonate(x, y);
    return;
  }
  if (game.tool === 'wind') {
    game.windOn = true;
    game.windDir = { x: 1, y: 0 };
    return;
  }
  if (game.tool === 'delete') {
    const body = bodyAt(game.world, x, y);
    if (body) {
      burst(body.x, body.y, '#c7d5e0', 10, 160, 'rect');
      removeBody(game.world, body);
      game.sound.pop();
      updatePartCount();
    }
    return;
  }
  if (game.tool === 'grab') {
    const body = bodyAt(game.world, x, y);
    if (body) {
      const lp = localPoint(body, x, y);
      game.grabCon = makeSpring(null, body, x, y, lp.lx, lp.ly, 0, 0.12);
      game.world.constraints.push(game.grabCon);
      game.sound.click();
    }
    return;
  }
  if (game.tool === 'spring' || game.tool === 'rope' || game.tool === 'pin') {
    const body = bodyAt(game.world, x, y);
    if (!body) {
      game.linkStart = null;
      return;
    }
    const lp = localPoint(body, x, y);
    if (!game.linkStart) {
      game.linkStart = { body, lx: lp.lx, ly: lp.ly, x, y };
      game.sound.click();
    } else {
      const first = game.linkStart;
      game.linkStart = null;
      if (first.body === body) return;
      linkBodies(game.tool, first.body, { lx: first.lx, ly: first.ly, x: first.x, y: first.y }, body, { lx: lp.lx, ly: lp.ly, x, y });
    }
    return;
  }
  // Placement tools.
  updateGhost();
  placeGhostPart();
}

function onCanvasMove(x, y, dx, dy, down) {
  game.mouse.x = x;
  game.mouse.y = y;
  updateGhost();
  if (game.grabCon) {
    game.grabCon.ax = x;
    game.grabCon.ay = y;
  }
  if (game.windOn && down) {
    const len = Math.hypot(dx, dy) || 1;
    game.windDir = { x: dx / len, y: dy / len };
    game.world.windX = game.windDir.x * 1600;
    game.world.windY = game.windDir.y * 1600;
    if (game.rng() < 0.5) burst(x, y, 'rgba(255,255,255,0.7)', 1, 60, 'circle');
  }
}

function onCanvasUp() {
  if (game.grabCon) {
    const i = game.world.constraints.indexOf(game.grabCon);
    if (i !== -1) game.world.constraints.splice(i, 1);
    game.grabCon = null;
  }
  if (game.windOn) {
    game.windOn = false;
    game.world.windX = 0;
    game.world.windY = 0;
  }
}

function onWheel(deltaY) {
  game.ghostAngle += deltaY > 0 ? Math.PI / 12 : -Math.PI / 12;
  updateGhost();
}

function cycleGravity() {
  game.gravityIndex = (game.gravityIndex + 1) % GRAVITIES.length;
  if (game.world) game.world.gravity = GRAVITIES[game.gravityIndex].g;
  game.sound.click();
}

function onKey(code) {
  if (code === 'KeyM') {
    game.muted = !game.muted;
    game.sound.muted = game.muted;
    return;
  }
  if (code === 'KeyH' || code === 'Escape') {
    if (game.screen === 'playing') game.helpOpen = !game.helpOpen;
    return;
  }
  if (game.screen === 'title') {
    const id = keyToChallenge(code);
    if (id) {
      game.sound.click();
      startChallenge(id);
    }
    return;
  }
  if (code === 'Space') {
    game.paused = !game.paused;
    game.sound.click();
    return;
  }
  if (code === 'KeyS') {
    game.slowMo = !game.slowMo;
    return;
  }
  if (code === 'KeyR') {
    startChallenge(game.challenge.id, game.seed);
    return;
  }
  if (code === 'KeyG') {
    cycleGravity();
    return;
  }
  const tool = keyToTool(code);
  if (tool) {
    game.tool = tool;
    game.linkStart = null;
    game.sound.click();
  }
}

// --- Physics events -------------------------------------------------------
function onImpact(a, b, impulse) {
  if (game.time - game.lastImpactAt < 0.05) return;
  const strength = Math.min(1, impulse / 4000);
  if (impulse > 700) {
    game.lastImpactAt = game.time;
    game.sound.thud(strength);
    const cx = (a.x + b.x) / 2;
    const cy = (a.y + b.y) / 2;
    if (impulse > 1500) burst(cx, cy, '#d8cdb8', 5, 140, 'circle');
  }
  // Glass breaks on a hard hit.
  for (const body of [a, b]) {
    if (body.material === 'glass' && !body.isStatic && !body.broken && impulse > breakThreshold(body)) {
      shatterGlass(body);
    }
  }
}

// --- Fixed-step loop ------------------------------------------------------
const DT = 1 / 120;
let lastTs = 0;
let fpsFrames = 0;
let fpsTime = 0;

function frame(ts) {
  requestAnimationFrame(frame);
  const elapsed = Math.min(0.1, (ts - lastTs) / 1000 || 0.016);
  lastTs = ts;
  fpsFrames++;
  fpsTime += elapsed;
  if (fpsTime >= 0.5) {
    game.fps = Math.round(fpsFrames / fpsTime);
    fpsFrames = 0;
    fpsTime = 0;
  }
  if (game.screen !== 'playing' || game.paused || game.helpOpen) {
    render();
    return;
  }
  const scale = game.slowMo ? 0.35 : 1;
  const steps = Math.max(1, Math.round((elapsed * scale) / DT));
  for (let i = 0; i < Math.min(steps, 6); i++) {
    game.time += DT;
    stepWorld(game.world, DT, onImpact);
    updateParticles(DT);
  }
  // Demolition targets scored once each when they fall.
  if (game.challenge.id === 'demolition') {
    for (const t of game.targets) {
      if (!game.countedDown.has(t.id)) {
        const fell = t.broken || t.y > GROUND_Y - 10 || Math.abs(t.angle) > 1.1 || t.x < 700 || t.x > 1080;
        if (fell) {
          game.countedDown.add(t.id);
          game.score += 100;
          game.sound.pop();
        }
      }
    }
  }
  checkWin();
  if (game.banner && game.time > game.bannerUntil) game.banner = null;
  render();
}

// --- Render ---------------------------------------------------------------
function render() {
  drawBackground(ctx, game.time);
  if (game.screen === 'title') {
    drawTitleScreen(ctx, game, game.time);
    return;
  }
  if (game.challenge.id === 'tower') drawStar(ctx, game.time, game.progress.done);
  if (game.challenge.id === 'roll' && game.goal) drawGoal(ctx, game.goal, game.time);
  for (const con of game.world.constraints) {
    if (con === game.grabCon) continue;
    drawConstraint(ctx, con);
  }
  // Grab spring, drawn as a bright tether.
  if (game.grabCon && game.grabCon.b) {
    ctx.save();
    ctx.strokeStyle = '#ffd94d';
    ctx.lineWidth = 3;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.moveTo(game.grabCon.ax, game.grabCon.ay);
    ctx.lineTo(game.grabCon.b.x, game.grabCon.b.y);
    ctx.stroke();
    ctx.restore();
  }
  for (const body of game.world.bodies) drawBody(ctx, body);
  drawParticles(ctx, game.particles);
  // Link-in-progress: a line from the first clicked part to the cursor.
  if (game.linkStart) {
    ctx.save();
    ctx.strokeStyle = '#2fbf71';
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(game.linkStart.x, game.linkStart.y);
    ctx.lineTo(game.mouse.x, game.mouse.y);
    ctx.stroke();
    ctx.fillStyle = '#2fbf71';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Now click a second part to link it', game.mouse.x, game.mouse.y - 14);
    ctx.restore();
  }
  drawGhost(ctx, game.ghost);
  drawToolbar(ctx, game);
  drawSidePanel(ctx, { ...game, gravityName: gravityName() });
  drawBottomBar(ctx, { ...game, hint: hintForTool(), gravityName: gravityName() });
  drawBanner(ctx, game.banner);
  if (game.helpOpen) drawHelpScreen(ctx);
  if (game.paused) drawPauseScreen(ctx);
}

// --- Boot -----------------------------------------------------------------
attachInput(canvas, {
  onDown: onCanvasDown,
  onMove: onCanvasMove,
  onUp: onCanvasUp,
  onWheel,
  onKey,
});

// Debug handle for the play-test driver (and curious players).
window.TUMBLEWORKS_DEBUG = {
  get screen() { return game.screen; },
  get score() { return game.score; },
  get tool() { return game.tool; },
  get material() { return game.material; },
  get challenge() { return game.challenge.id; },
  get partCount() { return game.partCount; },
  get placed() { return game.placed; },
  get paused() { return game.paused; },
  get progress() { return game.progress; },
  get won() { return game.won; },
  get gravity() { return gravityName(); },
  get bodies() { return game.world ? game.world.bodies.length : 0; },
  start: (id) => startChallenge(id),
  state: () => ({
    screen: game.screen,
    score: game.score,
    tool: game.tool,
    challenge: game.challenge.id,
    partCount: game.partCount,
    progress: game.progress,
    won: game.won,
  }),
};

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
if (shot) {
  // Deterministic screenshot preset: build, step, render once, stop.
  startChallenge(presetChallenge(shot), SHOT_SEED);
  applyShot(game, shot, SHOT_SEED);
  render();
} else {
  startChallenge('free', SHOT_SEED);
  game.screen = 'title';
  render();
  requestAnimationFrame(frame);
}

export { game };
