// Tumbleworks — materials: what each part is made of, how heavy and
// bouncy it is, and how it looks. The material is the physics: steel
// holds a tower up, rubber bounces, glass shatters, ice slides.

export const MATERIALS = {
  wood: {
    name: 'Wood',
    density: 0.9,
    restitution: 0.15,
    friction: 0.55,
    fill: '#b07a3f',
    edge: '#7d5222',
    detail: '#8f5f2c',
    light: '#d9a55e',
    blurb: 'Light and grippy — the everyday builder.',
  },
  steel: {
    name: 'Steel',
    density: 2.6,
    restitution: 0.08,
    friction: 0.35,
    fill: '#8d99a8',
    edge: '#525d6b',
    detail: '#6b7684',
    light: '#c3cedb',
    blurb: 'Heavy and strong — anchors and counterweights.',
  },
  rubber: {
    name: 'Rubber',
    density: 0.8,
    restitution: 0.85,
    friction: 0.9,
    fill: '#c94f4f',
    edge: '#8f2f2f',
    detail: '#a03a3a',
    light: '#e88a7a',
    blurb: 'Very bouncy — balls that fly and rebound.',
  },
  glass: {
    name: 'Glass',
    density: 0.7,
    restitution: 0.3,
    friction: 0.15,
    fill: 'rgba(150, 210, 235, 0.55)',
    edge: '#5d93ad',
    detail: 'rgba(255, 255, 255, 0.65)',
    light: 'rgba(255, 255, 255, 0.85)',
    blurb: 'Fragile — shatters on a hard hit.',
  },
  ice: {
    name: 'Ice',
    density: 0.85,
    restitution: 0.25,
    friction: 0.04,
    fill: '#bfe8f2',
    edge: '#7fb8c9',
    detail: '#dff4fa',
    light: '#ffffff',
    blurb: 'Nearly frictionless — slides everywhere.',
  },
  stone: {
    name: 'Stone',
    density: 3.0,
    restitution: 0.05,
    friction: 0.9,
    fill: '#7a7f78',
    edge: '#4c514d',
    detail: '#5f645f',
    light: '#9aa09a',
    blurb: 'The ground itself. Immovable.',
  },
};

export const MATERIAL_ORDER = ['wood', 'steel', 'rubber', 'glass', 'ice'];

// Physics values for a material, for makeBody.
export function materialPhysics(name) {
  const m = MATERIALS[name] || MATERIALS.wood;
  return { density: m.density, restitution: m.restitution, friction: m.friction };
}

// A hard hit breaks glass: the impulse threshold scales with the part's
// size, so a big pane breaks easier than a small shard.
export function breakThreshold(body) {
  const size = body.kind === 'circle' ? body.r * 2 : Math.max(body.w, body.h);
  return 900 + size * 6;
}
