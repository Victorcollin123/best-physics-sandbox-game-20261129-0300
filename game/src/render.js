// Tumbleworks — everything drawn: the workshop sky, material textures,
// springs and ropes, particles, and the whole HUD (toolbar, material
// picker, challenge panel, banners, title / help / pause screens).
// One canvas, no images: every texture is drawn from shapes.

import { MATERIALS } from './materials.js';
import { boxCorners, TAU } from './physics.js';
import { STAR, GROUND_Y, WORLD_W, WORLD_H } from './levels.js';

export const TOOLBAR_H = 64;
export const PANEL_X = 1024;
export const PANEL_W = 256;

// The build tools, in toolbar order. key: keyboard shortcut.
export const TOOLS = [
  { id: 'block', key: '1', name: 'Block', icon: 'block' },
  { id: 'plank', key: '2', name: 'Plank', icon: 'plank' },
  { id: 'ball', key: '3', name: 'Ball', icon: 'ball' },
  { id: 'wheel', key: '4', name: 'Wheel', icon: 'wheel' },
  { id: 'spring', key: '5', name: 'Spring', icon: 'spring' },
  { id: 'rope', key: '6', name: 'Rope', icon: 'rope' },
  { id: 'pin', key: '7', name: 'Pin', icon: 'pin' },
  { id: 'bomb', key: '8', name: 'Bomb', icon: 'bomb' },
  { id: 'wind', key: '9', name: 'Wind', icon: 'wind' },
  { id: 'grab', key: '0', name: 'Grab', icon: 'grab' },
  { id: 'delete', key: 'Delete', name: 'Delete', icon: 'delete' },
];

export function toolById(id) {
  return TOOLS.find((t) => t.id === id) || TOOLS[0];
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawBackground(ctx, time) {
  // Sky.
  const sky = ctx.createLinearGradient(0, 0, 0, WORLD_H);
  sky.addColorStop(0, '#7ec3ee');
  sky.addColorStop(0.55, '#bfe3f7');
  sky.addColorStop(1, '#e8f6e3');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);
  // Sun.
  ctx.fillStyle = '#ffd94d';
  ctx.beginPath();
  ctx.arc(1120, 92, 34, 0, TAU);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 217, 77, 0.35)';
  ctx.beginPath();
  ctx.arc(1120, 92, 48, 0, TAU);
  ctx.fill();
  // Drifting clouds.
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  for (let i = 0; i < 4; i++) {
    const cx = ((i * 340 + time * 6) % 1500) - 120;
    const cy = 70 + i * 42;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 58, 18, 0, 0, TAU);
    ctx.ellipse(cx + 34, cy + 6, 42, 15, 0, 0, TAU);
    ctx.fill();
  }
  // Distant hills.
  ctx.fillStyle = '#8fc98a';
  ctx.beginPath();
  ctx.moveTo(0, GROUND_Y);
  ctx.quadraticCurveTo(220, 540, 480, GROUND_Y);
  ctx.quadraticCurveTo(760, 560, 1020, GROUND_Y);
  ctx.quadraticCurveTo(1180, 600, WORLD_W, GROUND_Y);
  ctx.closePath();
  ctx.fill();
  // Ground: grass strip over packed earth.
  ctx.fillStyle = '#6fae5e';
  ctx.fillRect(0, GROUND_Y, WORLD_W, 16);
  ctx.fillStyle = '#8a6b48';
  ctx.fillRect(0, GROUND_Y + 16, WORLD_W, WORLD_H - GROUND_Y - 16);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.12)';
  for (let x = 20; x < WORLD_W; x += 90) {
    ctx.fillRect(x, GROUND_Y + 26, 34, 8);
    ctx.fillRect(x + 44, GROUND_Y + 44, 26, 7);
  }
  // Faint build grid above the ground.
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 40; x < WORLD_W; x += 40) {
    ctx.moveTo(x, TOOLBAR_H + 8);
    ctx.lineTo(x, GROUND_Y);
  }
  for (let y = TOOLBAR_H + 48; y < GROUND_Y; y += 40) {
    ctx.moveTo(0, y);
    ctx.lineTo(WORLD_W, y);
  }
  ctx.stroke();
}

function drawWoodGrain(ctx, body) {
  ctx.strokeStyle = 'rgba(125, 82, 34, 0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  const long = body.kind === 'box' ? body.w : body.r * 2;
  const steps = Math.max(2, Math.floor(long / 34));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    if (body.kind === 'box') {
      const y = -body.h / 2 + t * body.h;
      ctx.moveTo(-body.w / 2 + 6, y);
      ctx.lineTo(body.w / 2 - 6, y + (i % 2 === 0 ? 3 : -3));
    }
  }
  ctx.stroke();
}

export function drawBody(ctx, body) {
  if (body.broken) return;
  const mat = MATERIALS[body.material] || MATERIALS.wood;
  ctx.save();
  ctx.translate(body.x, body.y);
  ctx.rotate(body.angle);
  ctx.fillStyle = mat.fill;
  ctx.strokeStyle = mat.edge;
  ctx.lineWidth = 3;
  if (body.kind === 'circle') {
    ctx.beginPath();
    ctx.arc(0, 0, body.r, 0, TAU);
    ctx.fill();
    ctx.stroke();
    // Hub + spokes for wheels, shine for balls.
    if (body.label === 'wheel' || body.label === 'wrecker') {
      ctx.strokeStyle = mat.edge;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, body.r * 0.45, 0, TAU);
      ctx.stroke();
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * body.r * 0.45, Math.sin(a) * body.r * 0.45);
        ctx.lineTo(Math.cos(a) * body.r * 0.92, Math.sin(a) * body.r * 0.92);
        ctx.stroke();
      }
    } else {
      ctx.fillStyle = mat.light;
      ctx.beginPath();
      ctx.arc(-body.r * 0.35, -body.r * 0.4, body.r * 0.3, 0, TAU);
      ctx.fill();
    }
  } else {
    const w = body.w;
    const h = body.h;
    roundRect(ctx, -w / 2, -h / 2, w, h, Math.min(6, h / 3));
    ctx.fill();
    ctx.stroke();
    if (body.material === 'wood') drawWoodGrain(ctx, body);
    if (body.material === 'steel') {
      ctx.fillStyle = mat.detail;
      for (const [rx, ry] of [[-w / 2 + 10, -h / 2 + 9], [w / 2 - 10, -h / 2 + 9], [-w / 2 + 10, h / 2 - 9], [w / 2 - 10, h / 2 - 9]]) {
        ctx.beginPath();
        ctx.arc(rx, ry, 3, 0, TAU);
        ctx.fill();
      }
    }
    if (body.material === 'glass') {
      ctx.strokeStyle = mat.detail;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-w / 2 + 8, h / 2 - 8);
      ctx.lineTo(w / 2 - 8, -h / 2 + 8);
      ctx.stroke();
    }
    if (body.label === 'target') {
      // Flagged target crate: a bright star badge.
      ctx.fillStyle = '#e23b3b';
      ctx.beginPath();
      ctx.arc(0, 0, 13, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('★', 0, 1);
    }
  }
  ctx.restore();
  // Sleep shimmer: a faint dotted outline on sleeping parts.
  if (body.asleep) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.setLineDash([4, 5]);
    ctx.lineWidth = 1.5;
    ctx.translate(body.x, body.y);
    ctx.rotate(body.angle);
    if (body.kind === 'circle') {
      ctx.beginPath();
      ctx.arc(0, 0, body.r + 3, 0, TAU);
      ctx.stroke();
    } else {
      roundRect(ctx, -body.w / 2 - 3, -body.h / 2 - 3, body.w + 6, body.h + 6, 8);
      ctx.stroke();
    }
    ctx.restore();
  }
}

export function drawStar(ctx, time, reached) {
  const pulse = 1 + Math.sin(time * 3) * 0.08;
  ctx.save();
  ctx.translate(STAR.x, STAR.y);
  ctx.scale(pulse, pulse);
  ctx.fillStyle = reached ? '#ffe066' : '#ffd94d';
  ctx.strokeStyle = '#b8860b';
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? STAR.r : STAR.r * 0.45;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#fff8d6';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('STAR', 0, 1);
  ctx.restore();
}

export function drawGoal(ctx, goal, time) {
  const pulse = 1 + Math.sin(time * 4) * 0.06;
  ctx.save();
  ctx.translate(goal.x, goal.y);
  ctx.scale(pulse, pulse);
  ctx.strokeStyle = '#2fbf71';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(0, 0, goal.r, 0, TAU);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(47, 191, 113, 0.4)';
  ctx.lineWidth = 12;
  ctx.beginPath();
  ctx.arc(0, 0, goal.r + 8, 0, TAU);
  ctx.stroke();
  ctx.fillStyle = '#2fbf71';
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('GOAL', 0, 1);
  ctx.restore();
}

function coilPath(ctx, x1, y1, x2, y2, coils) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  ctx.moveTo(x1, y1);
  const steps = coils * 2;
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const off = (i % 2 === 0 ? 1 : -1) * 7;
    ctx.lineTo(x1 + dx * t + nx * off, y1 + dy * t + ny * off);
  }
  ctx.lineTo(x2, y2);
}

function worldPointOf(body, lx, ly) {
  if (!body) return { x: lx, y: ly };
  const c = Math.cos(body.angle);
  const s = Math.sin(body.angle);
  return { x: body.x + lx * c - ly * s, y: body.y + lx * s + ly * c };
}

export function drawConstraint(ctx, con) {
  const pa = worldPointOf(con.a, con.ax, con.ay);
  const pb = worldPointOf(con.b, con.bx, con.by);
  ctx.save();
  if (con.type === 'spring') {
    ctx.strokeStyle = '#c0392b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    coilPath(ctx, pa.x, pa.y, pb.x, pb.y, 5);
    ctx.stroke();
  } else if (con.type === 'rope') {
    ctx.strokeStyle = '#6b4a2b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(pa.x, pa.y);
    ctx.lineTo(pb.x, pb.y);
    ctx.stroke();
  } else if (con.type === 'pin') {
    ctx.fillStyle = '#2c3e50';
    ctx.beginPath();
    ctx.arc(pa.x, pa.y, 6, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#ecf0f1';
    ctx.beginPath();
    ctx.arc(pa.x, pa.y, 2.5, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

export function drawParticles(ctx, particles) {
  for (const p of particles) {
    const life = p.life / p.maxLife;
    ctx.save();
    ctx.globalAlpha = Math.max(0, life);
    if (p.shape === 'circle') {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * life + 1, 0, TAU);
      ctx.fill();
    } else if (p.shape === 'star') {
      ctx.fillStyle = p.color;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const r = i % 2 === 0 ? p.size : p.size * 0.45;
        const a = (i * Math.PI) / 4;
        const x = Math.cos(a) * r;
        const y = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillStyle = p.color;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.7);
    }
    ctx.restore();
  }
}

export function drawGhost(ctx, ghost) {
  if (!ghost) return;
  ctx.save();
  ctx.globalAlpha = ghost.valid ? 0.65 : 0.35;
  const mat = MATERIALS[ghost.material] || MATERIALS.wood;
  ctx.translate(ghost.x, ghost.y);
  ctx.rotate(ghost.angle || 0);
  ctx.fillStyle = mat.fill;
  ctx.strokeStyle = ghost.valid ? '#2fbf71' : '#e23b3b';
  ctx.lineWidth = 3;
  ctx.setLineDash([7, 5]);
  if (ghost.shape === 'circle') {
    ctx.beginPath();
    ctx.arc(0, 0, ghost.r, 0, TAU);
    ctx.fill();
    ctx.stroke();
  } else {
    roundRect(ctx, -ghost.w / 2, -ghost.h / 2, ghost.w, ghost.h, 5);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
  // Ghost label.
  ctx.save();
  ctx.fillStyle = 'rgba(20, 30, 40, 0.85)';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  const label = ghost.valid ? `Place ${ghost.label} — click to drop` : 'Too close to the edge';
  ctx.fillText(label, ghost.x, ghost.y - (ghost.shape === 'circle' ? ghost.r : ghost.h / 2) - 10);
  ctx.restore();
}

// --- Tool icons, drawn small inside toolbar buttons. ---
function drawToolIcon(ctx, icon, cx, cy) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = '#2c3e50';
  ctx.fillStyle = '#2c3e50';
  ctx.lineWidth = 2.5;
  ctx.lineCap = 'round';
  if (icon === 'block') {
    ctx.fillStyle = '#b07a3f';
    ctx.fillRect(-11, -9, 22, 18);
    ctx.strokeRect(-11, -9, 22, 18);
  } else if (icon === 'plank') {
    ctx.fillStyle = '#b07a3f';
    ctx.fillRect(-14, -4, 28, 8);
    ctx.strokeRect(-14, -4, 28, 8);
  } else if (icon === 'ball') {
    ctx.fillStyle = '#c94f4f';
    ctx.beginPath();
    ctx.arc(0, 0, 10, 0, TAU);
    ctx.fill();
    ctx.stroke();
  } else if (icon === 'wheel') {
    ctx.fillStyle = '#8d99a8';
    ctx.beginPath();
    ctx.arc(0, 0, 11, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 4, 0, TAU);
    ctx.stroke();
  } else if (icon === 'spring') {
    ctx.beginPath();
    coilPath(ctx, -12, 8, 12, -8, 3);
    ctx.stroke();
  } else if (icon === 'rope') {
    ctx.beginPath();
    ctx.moveTo(-12, 8);
    ctx.quadraticCurveTo(0, 16, 12, -8);
    ctx.stroke();
  } else if (icon === 'pin') {
    ctx.beginPath();
    ctx.arc(0, 0, 6, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(0, 0, 2.5, 0, TAU);
    ctx.fill();
  } else if (icon === 'bomb') {
    ctx.beginPath();
    ctx.arc(0, 2, 9, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(6, -5);
    ctx.quadraticCurveTo(12, -12, 8, -13);
    ctx.stroke();
    ctx.fillStyle = '#ffd94d';
    ctx.beginPath();
    ctx.arc(9, -13, 3, 0, TAU);
    ctx.fill();
  } else if (icon === 'wind') {
    ctx.beginPath();
    ctx.moveTo(-12, -4);
    ctx.quadraticCurveTo(0, -10, 12, -4);
    ctx.moveTo(-12, 3);
    ctx.quadraticCurveTo(2, -2, 12, 3);
    ctx.moveTo(-6, 10);
    ctx.quadraticCurveTo(4, 6, 10, 10);
    ctx.stroke();
  } else if (icon === 'grab') {
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.lineTo(0, 4);
    ctx.moveTo(-6, -2);
    ctx.lineTo(0, 4);
    ctx.lineTo(6, -2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 9, 4, 0, TAU);
    ctx.stroke();
  } else if (icon === 'delete') {
    ctx.beginPath();
    ctx.moveTo(-8, -8);
    ctx.lineTo(8, 8);
    ctx.moveTo(8, -8);
    ctx.lineTo(-8, 8);
    ctx.stroke();
  }
  ctx.restore();
}

// Toolbar geometry is shared with input hit-testing.
export function toolbarLayout() {
  const buttons = [];
  const bw = 62;
  const gap = 6;
  let x = 10;
  for (const tool of TOOLS) {
    buttons.push({ id: tool.id, x, y: 6, w: bw, h: 52 });
    x += bw + gap;
  }
  return { buttons, materialsX: x + 8 };
}

export const TOOLBAR_BRAND_W = 150;

// Toolbar geometry is shared with input hit-testing: absolute rects.
export function toolbarButtonRects() {
  const layout = toolbarLayout();
  return layout.buttons.map((b) => ({ ...b, x: b.x + TOOLBAR_BRAND_W }));
}

export function drawToolbar(ctx, state) {
  ctx.save();
  ctx.fillStyle = 'rgba(24, 34, 46, 0.94)';
  ctx.fillRect(0, 0, WORLD_W, TOOLBAR_H);
  ctx.fillStyle = '#ffd94d';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  // Brand block.
  ctx.fillText('TUMBLEWORKS', 12, 24);
  ctx.fillStyle = '#9fb4c8';
  ctx.font = '11px system-ui, sans-serif';
  ctx.fillText('build · stack · smash', 12, 42);
  const layout = toolbarLayout();
  const brandW = TOOLBAR_BRAND_W;
  // Tool buttons start after the brand.
  for (const b of toolbarButtonRects()) {
    const tool = toolById(b.id);
    const active = state.tool === b.id;
    const bx = b.x;
    ctx.fillStyle = active ? '#ffd94d' : 'rgba(255, 255, 255, 0.1)';
    roundRect(ctx, bx, b.y, b.w, b.h, 8);
    ctx.fill();
    if (active) {
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      roundRect(ctx, bx, b.y, b.w, b.h, 8);
      ctx.stroke();
    }
    drawToolIcon(ctx, tool.icon, bx + b.w / 2, b.y + 17);
    ctx.fillStyle = active ? '#1c2733' : '#e8f0f7';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(tool.name, bx + b.w / 2, b.y + 40);
    ctx.fillStyle = active ? '#5a4630' : '#8fa3b5';
    ctx.font = '9px system-ui, sans-serif';
    ctx.fillText(tool.key === 'Delete' ? 'Del' : tool.key, bx + b.w / 2, b.y + 51);
  }
  // Material picker at the right end of the toolbar.
  const mx = layout.materialsX + brandW;
  ctx.fillStyle = '#9fb4c8';
  ctx.font = 'bold 10px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('MATERIAL', mx, 18);
  const mats = ['wood', 'steel', 'rubber', 'glass', 'ice'];
  mats.forEach((name, i) => {
    const mat = MATERIALS[name];
    const sx = mx + i * 34;
    const active = state.material === name;
    ctx.fillStyle = mat.fill;
    roundRect(ctx, sx, 24, 28, 24, 6);
    ctx.fill();
    ctx.strokeStyle = active ? '#ffd94d' : mat.edge;
    ctx.lineWidth = active ? 3 : 2;
    roundRect(ctx, sx, 24, 28, 24, 6);
    ctx.stroke();
    ctx.fillStyle = active ? '#ffd94d' : '#c7d5e0';
    ctx.font = '9px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(mat.name.slice(0, 4), sx + 14, 60);
  });
  ctx.restore();
}

export function materialSwatchRects() {
  const layout = toolbarLayout();
  const mx = layout.materialsX + TOOLBAR_BRAND_W;
  const mats = ['wood', 'steel', 'rubber', 'glass', 'ice'];
  return mats.map((name, i) => ({ name, x: mx + i * 34, y: 24, w: 28, h: 24 }));
}

export function drawSidePanel(ctx, state) {
  const x = PANEL_X;
  const y = TOOLBAR_H + 10;
  const w = PANEL_W;
  ctx.save();
  ctx.fillStyle = 'rgba(24, 34, 46, 0.92)';
  roundRect(ctx, x, y, w, 296, 12);
  ctx.fill();
  ctx.fillStyle = '#ffd94d';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(state.challenge.name, x + 14, y + 26);
  ctx.fillStyle = '#c7d5e0';
  ctx.font = '12px system-ui, sans-serif';
  wrapText(ctx, state.challenge.tagline, x + 14, y + 46, w - 28, 16);
  let cy = y + 92;
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText(`SCORE  ${state.score}`, x + 14, cy);
  cy += 24;
  // Challenge progress, per mode.
  ctx.font = '12px system-ui, sans-serif';
  if (state.challenge.id === 'tower') {
    const pct = Math.min(1, state.progress.height / state.progress.target);
    ctx.fillStyle = '#c7d5e0';
    ctx.fillText(`Tower height  ${state.progress.height} / ${state.progress.target} px`, x + 14, cy);
    cy += 12;
    bar(ctx, x + 14, cy, w - 28, 10, pct, '#ffd94d');
    cy += 26;
    ctx.fillStyle = state.progress.done ? '#7be495' : '#c7d5e0';
    ctx.fillText(state.progress.done ? '★ STAR REACHED!' : '○ Reach the star', x + 14, cy);
  } else if (state.challenge.id === 'demolition') {
    ctx.fillStyle = '#c7d5e0';
    ctx.fillText(`Targets down  ${state.progress.down} / ${state.progress.total}`, x + 14, cy);
    cy += 12;
    bar(ctx, x + 14, cy, w - 28, 10, state.progress.down / state.progress.total, '#e23b3b');
    cy += 26;
    ctx.fillStyle = state.progress.done ? '#7be495' : '#c7d5e0';
    ctx.fillText(state.progress.done ? '✓ ALL TARGETS DOWN!' : '○ Topple every crate', x + 14, cy);
  } else if (state.challenge.id === 'roll') {
    ctx.fillStyle = '#c7d5e0';
    ctx.fillText(`Marble to goal  ${state.progress.dist} px away`, x + 14, cy);
    cy += 12;
    bar(ctx, x + 14, cy, w - 28, 10, 1 - Math.min(1, state.progress.dist / 1000), '#2fbf71');
    cy += 26;
    ctx.fillStyle = state.progress.done ? '#7be495' : '#c7d5e0';
    ctx.fillText(state.progress.done ? '✓ GOAL! The marble is in!' : '○ Roll the marble into the ring', x + 14, cy);
  } else {
    ctx.fillStyle = '#c7d5e0';
    ctx.fillText(`Parts placed  ${state.placed}`, x + 14, cy);
    cy += 22;
    ctx.fillText(`Parts in world  ${state.partCount}`, x + 14, cy);
  }
  cy += 30;
  ctx.fillStyle = '#9fb4c8';
  ctx.font = '11px system-ui, sans-serif';
  ctx.fillText(`Parts in world  ${state.partCount}   •   ${state.fps} FPS`, x + 14, cy);
  cy += 20;
  ctx.fillText(`Gravity  ${state.gravityName}  (G to change)`, x + 14, cy);
  cy += 20;
  ctx.fillText(`Tool  ${toolById(state.tool).name}  •  ${MATERIALS[state.material].name}`, x + 14, cy);
  cy += 24;
  ctx.fillStyle = '#8fa3b5';
  ctx.fillText('Space pause · S slow-mo · R reset', x + 14, cy);
  cy += 16;
  ctx.fillText('H help · 1–0 tools · Del delete', x + 14, cy);
  ctx.restore();
}

function bar(ctx, x, y, w, h, pct, color) {
  ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
  roundRect(ctx, x, y, w, h, h / 2);
  ctx.fill();
  ctx.fillStyle = color;
  roundRect(ctx, x, y, Math.max(h, w * Math.min(1, Math.max(0, pct))), h, h / 2);
  ctx.fill();
}

function wrapText(ctx, text, x, y, maxW, lineH) {
  const words = text.split(' ');
  let line = '';
  let cy = y;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, x, cy);
      line = word;
      cy += lineH;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, x, cy);
  return cy;
}

export function drawBottomBar(ctx, state) {
  ctx.save();
  ctx.fillStyle = 'rgba(24, 34, 46, 0.85)';
  ctx.fillRect(0, WORLD_H - 30, WORLD_W, 30);
  ctx.fillStyle = '#c7d5e0';
  ctx.font = '12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(state.hint, 14, WORLD_H - 15);
  ctx.textAlign = 'right';
  ctx.fillText(state.paused ? '⏸ PAUSED — Space to resume' : state.slowMo ? '🐢 SLOW-MO' : '▶ RUNNING', WORLD_W - 14, WORLD_H - 15);
  ctx.restore();
}

export function drawBanner(ctx, banner) {
  if (!banner) return;
  ctx.save();
  const w = 560;
  const x = (WORLD_W - w) / 2;
  const y = 92;
  ctx.fillStyle = 'rgba(24, 34, 46, 0.94)';
  roundRect(ctx, x, y, w, 64, 12);
  ctx.fill();
  ctx.strokeStyle = '#ffd94d';
  ctx.lineWidth = 3;
  roundRect(ctx, x, y, w, 64, 12);
  ctx.stroke();
  ctx.fillStyle = '#ffd94d';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(banner.title, WORLD_W / 2, y + 24);
  ctx.fillStyle = '#e8f0f7';
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText(banner.sub, WORLD_W / 2, y + 48);
  ctx.restore();
}

export function drawTitleScreen(ctx, state, time) {
  ctx.save();
  ctx.fillStyle = 'rgba(18, 28, 40, 0.72)';
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd94d';
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.fillText('TUMBLEWORKS', WORLD_W / 2, 150);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText('Build it. Stack it. Smash it.', WORLD_W / 2, 190);
  ctx.fillStyle = '#c7d5e0';
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText('A physics sandbox: planks, balls, wheels, springs, ropes, bombs and wind —', WORLD_W / 2, 222);
  ctx.fillText('all obeying real gravity, collisions and breakable glass.', WORLD_W / 2, 244);
  // Challenge cards.
  const cards = [
    { id: 'tower', title: 'Tower to the Star', desc: 'Stack a tower up to the golden star', key: '1' },
    { id: 'demolition', title: 'Demolition', desc: 'Topple all 6 target crates', key: '2' },
    { id: 'roll', title: 'Roll to the Goal', desc: 'Build a ramp, roll the marble home', key: '3' },
    { id: 'free', title: 'Free Build', desc: 'No goal — just build and play', key: '4' },
  ];
  const cw = 250;
  const gap = 18;
  const total = cards.length * cw + (cards.length - 1) * gap;
  let cx = (WORLD_W - total) / 2;
  const cy = 300;
  state.titleCards = [];
  for (const card of cards) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
    roundRect(ctx, cx, cy, cw, 130, 12);
    ctx.fill();
    ctx.strokeStyle = '#ffd94d';
    ctx.lineWidth = 3;
    roundRect(ctx, cx, cy, cw, 130, 12);
    ctx.stroke();
    ctx.fillStyle = '#1c2733';
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.fillText(card.title, cx + cw / 2, cy + 34);
    ctx.fillStyle = '#44586b';
    ctx.font = '13px system-ui, sans-serif';
    wrapTextCenter(ctx, card.desc, cx + cw / 2, cy + 62, cw - 24, 17);
    ctx.fillStyle = '#8a6b48';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.fillText(`press ${card.key}  or click`, cx + cw / 2, cy + 108);
    state.titleCards.push({ id: card.id, x: cx, y: cy, w: cw, h: 130 });
    cx += cw + gap;
  }
  ctx.fillStyle = '#e8f0f7';
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText('Mouse: drag to place · grab and fling parts · scroll to rotate', WORLD_W / 2, 480);
  ctx.fillText('Keys: 1–0 tools · G gravity · Space pause · S slow-mo · R reset · H help', WORLD_W / 2, 506);
  ctx.fillStyle = '#ffd94d';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText('Click a challenge — or press 1–4 — to start building', WORLD_W / 2, 548);
  ctx.restore();
}

function wrapTextCenter(ctx, text, cx, y, maxW, lineH) {
  const words = text.split(' ');
  let line = '';
  let cy = y;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, cx, cy);
      line = word;
      cy += lineH;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, cx, cy);
}

export function drawHelpScreen(ctx) {
  ctx.save();
  ctx.fillStyle = 'rgba(18, 28, 40, 0.88)';
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);
  ctx.fillStyle = '#ffd94d';
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('HOW TO PLAY', WORLD_W / 2, 110);
  const rows = [
    ['Mouse drag', 'Place the selected part — drag sideways to rotate planks'],
    ['Mouse wheel', 'Rotate the ghost preview before placing'],
    ['Grab tool (0)', 'Click a part, drag it, fling it — it follows your mouse'],
    ['Spring / Rope / Pin', 'Click one part, then another, to link them'],
    ['Bomb (8)', 'Click anywhere to detonate — glass shatters, towers fall'],
    ['Wind (9)', 'Hold the mouse down to blow a gale from your cursor'],
    ['Delete (Del)', 'Click a part to remove it (not the ground)'],
    ['1–0', 'Pick a tool'],
    ['G', 'Gravity: Moon → Earth → Jupiter'],
    ['Space / S / R', 'Pause · slow motion · reset the scene'],
    ['M', 'Mute the sound'],
  ];
  ctx.font = '15px system-ui, sans-serif';
  let y = 160;
  for (const [key, desc] of rows) {
    ctx.fillStyle = '#ffd94d';
    ctx.textAlign = 'right';
    ctx.fillText(key, WORLD_W / 2 - 130, y);
    ctx.fillStyle = '#e8f0f7';
    ctx.textAlign = 'left';
    ctx.fillText(desc, WORLD_W / 2 - 110, y);
    y += 30;
  }
  ctx.fillStyle = '#ffd94d';
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Press H or Esc to close', WORLD_W / 2, y + 30);
  ctx.restore();
}

export function drawPauseScreen(ctx) {
  ctx.save();
  ctx.fillStyle = 'rgba(18, 28, 40, 0.55)';
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 44px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('⏸ PAUSED', WORLD_W / 2, WORLD_H / 2 - 10);
  ctx.fillStyle = '#c7d5e0';
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillText('Space to resume · R to reset · H for help', WORLD_W / 2, WORLD_H / 2 + 30);
  ctx.restore();
}
