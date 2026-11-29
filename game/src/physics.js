// Tumbleworks — a small original 2D rigid-body engine: circles and
// rectangles (oriented boxes) under gravity, with impulse collisions,
// springs, ropes, pins, sleep, and breakable glass. Fixed-step, so the
// same inputs always give the same world (the Node sim uses this file).

export const TAU = Math.PI * 2;

let nextBodyId = 1;

export function resetBodyIds() {
  nextBodyId = 1;
}

// A body is a circle (r > 0) or a box (w, h > 0). Static bodies have
// invMass 0 and never move. Material names tune restitution/friction.
export function makeBody(opts) {
  const body = {
    id: nextBodyId++,
    kind: opts.kind, // 'circle' | 'box'
    x: opts.x,
    y: opts.y,
    vx: 0,
    vy: 0,
    angle: opts.angle || 0,
    angVel: 0,
    r: opts.r || 0,
    w: opts.w || 0,
    h: opts.h || 0,
    material: opts.material || 'wood',
    restitution: opts.restitution ?? 0.2,
    friction: opts.friction ?? 0.5,
    density: opts.density ?? 1,
    isStatic: !!opts.isStatic,
    broken: false,
    asleep: false,
    sleepTime: 0,
    label: opts.label || '',
    hue: opts.hue ?? null,
  };
  body.mass = body.isStatic ? Infinity : bodyArea(body) * body.density;
  body.invMass = body.isStatic ? 0 : 1 / body.mass;
  body.inertia =
    body.kind === 'circle'
      ? 0.5 * body.mass * body.r * body.r
      : (body.mass * (body.w * body.w + body.h * body.h)) / 12;
  body.invInertia = body.isStatic || body.inertia === 0 ? 0 : 1 / body.inertia;
  return body;
}

export function bodyArea(body) {
  if (body.kind === 'circle') return Math.PI * body.r * body.r;
  return body.w * body.h;
}

// World corners of a box body, in order.
export function boxCorners(body) {
  const c = Math.cos(body.angle);
  const s = Math.sin(body.angle);
  const hw = body.w / 2;
  const hh = body.h / 2;
  const pts = [
    [-hw, -hh],
    [hw, -hh],
    [hw, hh],
    [-hw, hh],
  ];
  return pts.map(([px, py]) => ({
    x: body.x + px * c - py * s,
    y: body.y + px * s + py * c,
  }));
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

// Closest point on a box (as an oriented rectangle) to a point.
function closestOnBox(body, px, py) {
  const c = Math.cos(-body.angle);
  const s = Math.sin(-body.angle);
  const dx = px - body.x;
  const dy = py - body.y;
  const lx = dx * c - dy * s;
  const ly = dx * s + dy * c;
  const qx = clamp(lx, -body.w / 2, body.w / 2);
  const qy = clamp(ly, -body.h / 2, body.h / 2);
  const rc = Math.cos(body.angle);
  const rs = Math.sin(body.angle);
  return { x: body.x + qx * rc - qy * rs, y: body.y + qx * rs + qy * rc, lx, ly };
}

function applyImpulse(body, ix, iy, px, py, spin = true) {
  if (body.invMass === 0) return;
  body.vx += ix * body.invMass;
  body.vy += iy * body.invMass;
  if (spin) {
    const rx = px - body.x;
    const ry = py - body.y;
    body.angVel += body.invInertia * (rx * iy - ry * ix);
  }
  wakeBody(body);
}

export function wakeBody(body) {
  body.asleep = false;
  body.sleepTime = 0;
}

// One contact: normal from A to B, penetration depth, contact point.
// The impulse is solved at the contact point, including each body's
// angular velocity there — that is what makes a ball roll instead of
// sliding to a stop. Boxes keep the linear-only path (spin off) so
// towers stay calm; circles get the full rolling treatment.
function solveContact(a, b, nx, ny, depth, px, py) {
  const spin = a.kind === 'circle' || b.kind === 'circle';
  const rax = px - a.x;
  const ray = py - a.y;
  const rbx = px - b.x;
  const rby = py - b.y;
  // Relative velocity at the contact point, angular included.
  const avx = a.vx - a.angVel * ray;
  const avy = a.vy + a.angVel * rax;
  const bvx = b.vx - b.angVel * rby;
  const bvy = b.vy + b.angVel * rbx;
  const rvx = bvx - avx;
  const rvy = bvy - avy;
  const vn = rvx * nx + rvy * ny;
  // Bounce is the bouncier body's property: a rubber ball bounces off
  // dull ground, a steel block does not bounce off a rubber mat. But a
  // slow touch does not bounce at all: below a small impact speed the
  // contact is inelastic, so balls settle instead of micro-bouncing
  // forever on every step.
  const restitution = Math.abs(vn) > 120 ? Math.max(a.restitution, b.restitution) : 0;
  let invSum = a.invMass + b.invMass;
  if (spin) {
    const rnA = rax * ny - ray * nx;
    const rnB = rbx * ny - rby * nx;
    invSum += a.invInertia * rnA * rnA + b.invInertia * rnB * rnB;
  }
  if (invSum === 0) return 0;
  // Positional correction (split the overlap, linear masses only).
  const invLinear = a.invMass + b.invMass;
  const correction = invLinear === 0 ? 0 : depth / invLinear;
  a.x -= nx * correction * a.invMass;
  a.y -= ny * correction * a.invMass;
  b.x += nx * correction * b.invMass;
  b.y += ny * correction * b.invMass;
  // Restitution impulse, only when closing.
  let impact = 0;
  if (vn < 0) {
    const j = (-(1 + restitution) * vn) / invSum;
    impact = Math.abs(j);
    applyImpulse(a, -nx * j, -ny * j, px, py, spin);
    applyImpulse(b, nx * j, ny * j, px, py, spin);
    // Friction: tangent impulse clamped by the normal impulse.
    const tx = -ny;
    const ty = nx;
    const avx2 = a.vx - a.angVel * ray;
    const avy2 = a.vy + a.angVel * rax;
    const bvx2 = b.vx - b.angVel * rby;
    const bvy2 = b.vy + b.angVel * rbx;
    const vt = (bvx2 - avx2) * tx + (bvy2 - avy2) * ty;
    const mu = Math.sqrt(a.friction * b.friction);
    let invT = a.invMass + b.invMass;
    if (spin) {
      const rtA = rax * ty - ray * tx;
      const rtB = rbx * ty - rby * tx;
      invT += a.invInertia * rtA * rtA + b.invInertia * rtB * rtB;
    }
    const jt = clamp((-vt / invT) * 0.6, -j * mu, j * mu);
    applyImpulse(a, -tx * jt, -ty * jt, px, py, spin);
    applyImpulse(b, tx * jt, ty * jt, px, py, spin);
  }
  if (impact > 30) {
    wakeBody(a);
    wakeBody(b);
  }
  return impact;
}

function collideCircleCircle(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const distSq = dx * dx + dy * dy;
  const minDist = a.r + b.r;
  if (distSq >= minDist * minDist || distSq === 0) return 0;
  const dist = Math.sqrt(distSq);
  const nx = dx / dist;
  const ny = dy / dist;
  return solveContact(a, b, nx, ny, minDist - dist, a.x + nx * a.r, a.y + ny * a.r);
}

function collideCircleBox(circle, box) {
  const closest = closestOnBox(box, circle.x, circle.y);
  let dx = circle.x - closest.x;
  let dy = circle.y - closest.y;
  let distSq = dx * dx + dy * dy;
  if (distSq > circle.r * circle.r) return 0;
  // Circle centre inside the box: push out along the shallowest axis.
  if (distSq === 0) {
    const hw = box.w / 2;
    const hh = box.h / 2;
    const px = hw - Math.abs(closest.lx);
    const py = hh - Math.abs(closest.ly);
    const c = Math.cos(box.angle);
    const s = Math.sin(box.angle);
    if (px < py) {
      const sign = closest.lx >= 0 ? 1 : -1;
      dx = c * sign;
      dy = s * sign;
      distSq = 1;
      return solveContact(box, circle, dx, dy, px + circle.r, closest.x, closest.y);
    }
    const sign = closest.ly >= 0 ? 1 : -1;
    dx = -s * sign;
    dy = c * sign;
    return solveContact(box, circle, dx, dy, py + circle.r, closest.x, closest.y);
  }
  const dist = Math.sqrt(distSq);
  const nx = dx / dist;
  const ny = dy / dist;
  // Normal must point from the box (A) to the circle (B).
  return solveContact(box, circle, nx, ny, circle.r - dist, closest.x, closest.y);
}

function projectOntoAxis(corners, ax, ay) {
  let min = Infinity;
  let max = -Infinity;
  for (const p of corners) {
    const d = p.x * ax + p.y * ay;
    if (d < min) min = d;
    if (d > max) max = d;
  }
  return { min, max };
}

function collideBoxBox(a, b) {
  const ca = boxCorners(a);
  const cb = boxCorners(b);
  const axes = [];
  for (const angle of [a.angle, a.angle + Math.PI / 2, b.angle, b.angle + Math.PI / 2]) {
    axes.push({ x: Math.cos(angle), y: Math.sin(angle) });
  }
  let bestDepth = Infinity;
  let bestAxis = null;
  for (const axis of axes) {
    const pa = projectOntoAxis(ca, axis.x, axis.y);
    const pb = projectOntoAxis(cb, axis.x, axis.y);
    const overlap = Math.min(pa.max, pb.max) - Math.max(pa.min, pb.min);
    if (overlap <= 0) return 0;
    if (overlap < bestDepth) {
      bestDepth = overlap;
      bestAxis = axis;
    }
  }
  let nx = bestAxis.x;
  let ny = bestAxis.y;
  if ((b.x - a.x) * nx + (b.y - a.y) * ny < 0) {
    nx = -nx;
    ny = -ny;
  }
  // Contact point: average of the deepest corners of B inside A.
  let px = 0;
  let py = 0;
  let count = 0;
  for (const p of cb) {
    const rel = closestOnBox(a, p.x, p.y);
    if (Math.abs(rel.lx) <= a.w / 2 + 1 && Math.abs(rel.ly) <= a.h / 2 + 1) {
      px += p.x;
      py += p.y;
      count++;
    }
  }
  if (count === 0) {
    px = (a.x + b.x) / 2;
    py = (a.y + b.y) / 2;
  } else {
    px /= count;
    py /= count;
  }
  return solveContact(a, b, nx, ny, bestDepth, px, py);
}

export function collidePair(a, b) {
  if (a.asleep && b.asleep) return 0;
  if (a.kind === 'circle' && b.kind === 'circle') return collideCircleCircle(a, b);
  if (a.kind === 'circle' && b.kind === 'box') return collideCircleBox(a, b);
  if (a.kind === 'box' && b.kind === 'circle') return collideCircleBox(b, a);
  return collideBoxBox(a, b);
}

// A constraint links two bodies (or one body to a fixed point).
export function makeSpring(a, b, ax, ay, bx, by, restLength, stiffness) {
  return { type: 'spring', a, b, ax, ay, bx, by, restLength, stiffness: stiffness ?? 0.02 };
}

export function makeRope(a, b, ax, ay, bx, by, maxLength) {
  return { type: 'rope', a, b, ax, ay, bx, by, maxLength };
}

// Pin two bodies together at a shared point, or pin one body to the world.
export function makePin(a, b, ax, ay, bx, by) {
  return { type: 'pin', a, b, ax, ay, bx, by };
}

function worldPoint(body, lx, ly) {
  if (!body) return { x: lx, y: ly };
  const c = Math.cos(body.angle);
  const s = Math.sin(body.angle);
  return { x: body.x + lx * c - ly * s, y: body.y + lx * s + ly * c };
}

function solveConstraint(con, dt) {
  const pa = worldPoint(con.a, con.ax, con.ay);
  const pb = worldPoint(con.b, con.bx, con.by);
  let dx = pb.x - pa.x;
  let dy = pb.y - pa.y;
  const len = Math.hypot(dx, dy) || 0.0001;
  dx /= len;
  dy /= len;
  if (con.type === 'spring') {
    // A spring is an acceleration, not a mass-scaled impulse: pulled
    // apart it accelerates both ends together, damped along its axis.
    // (Applied once per step — see stepWorld — never per iteration.)
    const stretch = len - con.restLength;
    const relVx = (con.b ? con.b.vx : 0) - (con.a ? con.a.vx : 0);
    const relVy = (con.b ? con.b.vy : 0) - (con.a ? con.a.vy : 0);
    const along = relVx * dx + relVy * dy;
    const pull = con.stiffness * stretch * 60 + along * 2;
    const dv = pull * dt;
    if (con.a) {
      wakeBody(con.a);
      con.a.vx += dx * dv * 0.5;
      con.a.vy += dy * dv * 0.5;
    }
    if (con.b) {
      wakeBody(con.b);
      con.b.vx -= dx * dv * 0.5;
      con.b.vy -= dy * dv * 0.5;
    }
    return;
  }
  if (con.type === 'rope') {
    if (len <= con.maxLength) return;
    const invSum = (con.a ? con.a.invMass : 0) + (con.b ? con.b.invMass : 0);
    if (invSum === 0) return;
    const corr = (len - con.maxLength) / invSum;
    if (con.a) {
      con.a.x += dx * corr * con.a.invMass;
      con.a.y += dy * corr * con.a.invMass;
    }
    if (con.b) {
      con.b.x -= dx * corr * con.b.invMass;
      con.b.y -= dy * corr * con.b.invMass;
    }
    return;
  }
  // Pin: pull both anchor points together.
  const invSum = (con.a ? con.a.invMass : 0) + (con.b ? con.b.invMass : 0);
  if (invSum === 0) return;
  const corr = 0.5;
  if (con.a) {
    con.a.x += dx * len * corr * (con.a.invMass / invSum);
    con.a.y += dy * len * corr * (con.a.invMass / invSum);
  }
  if (con.b) {
    con.b.x -= dx * len * corr * (con.b.invMass / invSum);
    con.b.y -= dy * len * corr * (con.b.invMass / invSum);
  }
}

// The world: bodies, constraints, gravity, and one fixed step.
// Returns the strongest impact impulse this step (for sound / breaking).
export function createWorld(opts) {
  return {
    bodies: [],
    constraints: [],
    gravity: opts?.gravity ?? 900,
    width: opts?.width ?? 1280,
    height: opts?.height ?? 720,
    groundY: opts?.groundY ?? 660,
    windX: 0,
    windY: 0,
    maxImpact: 0,
  };
}

export function addGround(world) {
  const ground = makeBody({
    kind: 'box',
    x: world.width / 2,
    y: world.groundY + 30,
    w: world.width + 400,
    h: 60,
    material: 'stone',
    restitution: 0.1,
    friction: 0.9,
    isStatic: true,
    label: 'ground',
  });
  world.bodies.push(ground);
  const left = makeBody({
    kind: 'box',
    x: -30,
    y: world.height / 2,
    w: 60,
    h: world.height * 2,
    material: 'stone',
    restitution: 0.1,
    friction: 0.5,
    isStatic: true,
    label: 'wall',
  });
  const right = makeBody({
    kind: 'box',
    x: world.width + 30,
    y: world.height / 2,
    w: 60,
    h: world.height * 2,
    material: 'stone',
    restitution: 0.1,
    friction: 0.5,
    isStatic: true,
    label: 'wall',
  });
  world.bodies.push(left, right);
  return ground;
}

export function stepWorld(world, dt, onImpact) {
  world.maxImpact = 0;
  const bodies = world.bodies;
  for (const body of bodies) {
    if (body.isStatic || body.asleep || body.broken) continue;
    body.vy += world.gravity * dt;
    body.vx += world.windX * dt;
    body.vy += world.windY * dt;
    body.vx *= 0.999;
    body.vy *= 0.999;
    body.x += body.vx * dt;
    body.y += body.vy * dt;
    body.angle += body.angVel * dt;
    body.angVel *= 0.995;
    // Sleep: a body barely moving for a while freezes, which keeps
    // towers standing instead of jittering apart.
    const speedSq = body.vx * body.vx + body.vy * body.vy;
    if (speedSq < 64 && Math.abs(body.angVel) < 0.05) {
      body.sleepTime += dt;
      if (body.sleepTime > 0.6) {
        body.asleep = true;
        body.vx = 0;
        body.vy = 0;
        body.angVel = 0;
      }
    } else {
      body.sleepTime = 0;
    }
  }
  // Collisions run four passes per step: one pass leaves a tall stack
  // sagging, because the lower contacts never learn how much weight
  // the boxes above them carry until the next step. Later passes see
  // near-zero closing speed, so they only finish the separation.
  for (let pass = 0; pass < 4; pass++) {
    for (let i = 0; i < bodies.length; i++) {
      const a = bodies[i];
      if (a.broken) continue;
      for (let j = i + 1; j < bodies.length; j++) {
        const b = bodies[j];
        if (b.broken) continue;
        // Cheap broadphase: skip pairs far apart.
        const reach =
          (a.kind === 'circle' ? a.r : Math.hypot(a.w, a.h) / 2) +
          (b.kind === 'circle' ? b.r : Math.hypot(b.w, b.h) / 2);
        if (Math.abs(a.x - b.x) > reach || Math.abs(a.y - b.y) > reach) continue;
        const impact = collidePair(a, b);
        if (impact > world.maxImpact) world.maxImpact = impact;
        if (impact > 0 && onImpact && pass === 0) onImpact(a, b, impact);
      }
    }
  }
  for (let iter = 0; iter < 3; iter++) {
    for (const con of world.constraints) {
      // Springs are forces: apply once, on the first iteration only.
      if (con.type === 'spring' && iter > 0) continue;
      solveConstraint(con, dt);
    }
  }
}

// A radial blast: pushes bodies away from (x, y) and reports which
// glass bodies took a breaking hit. Returns the bodies it moved.
export function explode(world, x, y, radius, power) {
  const moved = [];
  for (const body of world.bodies) {
    if (body.isStatic || body.broken) continue;
    const dx = body.x - x;
    const dy = body.y - y;
    const dist = Math.hypot(dx, dy) || 1;
    if (dist > radius) continue;
    const falloff = 1 - dist / radius;
    const push = power * falloff;
    wakeBody(body);
    body.vx += (dx / dist) * push;
    body.vy += (dy / dist) * push - push * 0.35;
    body.angVel += (dx > 0 ? 1 : -1) * push * 0.002;
    moved.push(body);
  }
  return moved;
}

export function removeBody(world, body) {
  const i = world.bodies.indexOf(body);
  if (i !== -1) world.bodies.splice(i, 1);
  world.constraints = world.constraints.filter((c) => c.a !== body && c.b !== body);
}

export function bodyAt(world, x, y) {
  for (let i = world.bodies.length - 1; i >= 0; i--) {
    const body = world.bodies[i];
    if (body.isStatic || body.broken) continue;
    if (body.kind === 'circle') {
      if (Math.hypot(x - body.x, y - body.y) <= body.r) return body;
    } else {
      const rel = closestOnBox(body, x, y);
      if (Math.abs(rel.lx) <= body.w / 2 && Math.abs(rel.ly) <= body.h / 2) return body;
    }
  }
  return null;
}
