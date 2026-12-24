// The four player characters. Each one faces -Z with its feet at y = 0.
// Every builder returns the kits for its moving parts; assembleHero puts them on joints.
import * as THREE from '../vendor/three.module.js';
import { Kit, ball, box, boulder, cone, lathe, limb, ring, rod, shell } from './kit.js';

export const HEROES = [
  { name: 'Kobold', color: '#e8613c', build: kobold },
  { name: 'Owlin', color: '#4c9be8', build: owlin },
  { name: 'Goblin', color: '#8cc63f', build: goblin },
  { name: 'Gnome', color: '#b07be0', build: gnome },
];

const LEATHER = '#6b4329', DARK_LEATHER = '#432a1c', WOOD = '#8a5a34', IRON = '#aab2bd', BRASS = '#d9a441', BONE = '#efe3c8';

// An eye with a pupil and a highlight, looking forward and slightly outward. Lids give it an expression.
function eyes(kit, { x, y, z, size, iris, pupil = [0.45, 0.6], lid, lidOpen = 0.35, lidTilt = 0.25, turn = 0.25 }) {
  const out = (d) => [x + Math.sin(turn) * d, z - Math.cos(turn) * d];
  const put = (geometry, color, d, dy, scale, finish) => {
    const [px, pz] = out(d);
    kit.add(geometry, color, { at: [px, y + dy, pz], rot: [0, -turn, 0], scale, finish, mirror: true });
  };
  put(ball(20, 14), iris, 0, 0, size, 'gloss');
  put(ball(14, 10), '#15121a', size * 0.72, 0, [size * pupil[0], size * pupil[1], size * 0.36], 'gloss');
  const [hx, hz] = out(size * 1.02);
  for (const s of [-1, 1]) {
    kit.add(ball(8, 6), '#ffffff', { at: [s * hx + size * 0.22, y + size * 0.3, hz], scale: size * 0.15, finish: 'glow' });
  }
  if (lid) {
    kit.add(new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), lid,
      { at: [x, y + size * 0.06, z], rot: [lidOpen, -turn, lidTilt], scale: size * 1.14, mirror: true });
  }
}

function belt(kit, y, radius, depth = 1) {
  kit.add(ring(radius, 0.035), DARK_LEATHER, { at: [0, y, 0], rot: [Math.PI / 2, 0, 0], scale: [1, depth, 1.5] });
  kit.add(box(), BRASS, { at: [0, y, -radius * depth - 0.025], scale: [0.12, 0.1, 0.04], finish: 'metal' });
  kit.add(box(), DARK_LEATHER, { at: [0, y, -radius * depth - 0.04], scale: [0.06, 0.045, 0.03] });
}

function pouch(kit, at, size = 0.09) {
  kit.add(ball(12, 8), LEATHER, { at, scale: [size, size * 1.1, size * 0.75] });
  kit.add(ball(12, 6), DARK_LEATHER, { at: [at[0], at[1] + size * 0.45, at[2]], scale: [size * 1.05, size * 0.6, size * 0.85] });
}

function shield(color, emblem) {
  const kit = new Kit();
  kit.add(rod(0.42, 0.42, 0.06, 28), WOOD, { rot: [Math.PI / 2, 0, 0] });
  for (const x of [-0.2, 0, 0.2]) kit.add(box(), '#5d3a21', { at: [x, 0, -0.035], scale: [0.012, 0.74, 0.012] });
  kit.add(ring(0.42, 0.045), IRON, { finish: 'metal' });
  kit.add(ring(0.29, 0.03), color, { at: [0, 0, -0.035] });
  kit.add(ball(18, 10), emblem, { at: [0, 0, -0.04], scale: [0.14, 0.14, 0.08], finish: 'metal' });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    kit.add(ball(8, 6), IRON, { at: [Math.cos(a) * 0.36, Math.sin(a) * 0.36, -0.045], scale: 0.025, finish: 'metal' });
  }
  return kit;
}

// ---------------------------------------------------------------- Kobold

function kobold({ color }) {
  const SCALE = '#b8452c', SCALE_LIGHT = '#e0794a', SCALE_DARK = '#7d2a20', BELLY = '#efc98f';
  const torso = new Kit()
    .add(ball(), SCALE, { at: [0, 0.74, 0.01], scale: [0.27, 0.36, 0.23], top: SCALE_LIGHT })
    .add(limb([[0, 0.95, 0.02], [0, 1.1, 0], [0, 1.24, -0.03]], [0.15, 0.12, 0.13]), SCALE);
  for (let i = 0; i < 6; i++) {
    const t = i / 5;
    torso.add(ball(16, 8), BELLY, { at: [0, 0.5 + t * 0.44, -0.15 - Math.sin(t * Math.PI) * 0.06], scale: [0.15 - t * 0.03, 0.055, 0.05] });
  }
  torso.add(shell(1.5, 0.5, 2.5), LEATHER, { at: [0, 0.76, 0.01], scale: [0.3, 0.37, 0.26], finish: 'cloth', top: '#8a5a38' });
  for (const [x, y] of [[-0.12, 0.92], [0.1, 0.72], [-0.05, 0.6]]) {
    torso.add(box(), DARK_LEATHER, { at: [x, y, 0.27], rot: [0, 0, x * 3], scale: [0.09, 0.012, 0.012] });
  }
  belt(torso, 0.55, 0.26, 0.9);
  pouch(torso, [0.24, 0.48, -0.08]);
  pouch(torso, [-0.22, 0.48, 0.12], 0.075);
  // Neckerchief in the player's colour.
  torso.add(ring(0.16, 0.06), color, { at: [0, 1.08, -0.01], rot: [Math.PI / 2 + 0.15, 0, 0], scale: [1.1, 1, 1] });
  torso.add(cone(0.15, 0.26, 4), color, { at: [0, 0.98, 0.21], rot: [Math.PI - 0.25, 0, 0], scale: [1.2, 1, 0.3] });

  const head = new Kit()
    .add(ball(), SCALE, { scale: [0.23, 0.21, 0.25], top: SCALE_LIGHT })
    .add(limb([[0, 0.0, -0.1], [0, -0.03, -0.3], [0, -0.05, -0.46]], [0.18, 0.13, 0.09], 16), SCALE_LIGHT)
    .add(limb([[0, -0.09, -0.08], [0, -0.115, -0.28], [0, -0.12, -0.42]], [0.14, 0.1, 0.06], 14), BELLY)
    .add(ball(8, 6), SCALE_DARK, { at: [0.04, 0.02, -0.53], scale: 0.017, mirror: true })
    .add(cone(0.016, 0.06, 6), BONE, { at: [0.075, -0.115, -0.44], rot: [Math.PI, 0, 0], mirror: true })
    .add(cone(0.014, 0.045, 6), BONE, { at: [0.105, -0.11, -0.34], rot: [Math.PI, 0, 0], mirror: true })
    .add(limb([[0.1, 0.13, 0.04], [0.15, 0.27, 0.16], [0.15, 0.34, 0.33], [0.12, 0.33, 0.46]], [0.06, 0.05, 0.035, 0.008]), '#5a4338', { top: BONE, mirror: true })
    .add(limb([[0.2, -0.02, 0.06], [0.31, 0.02, 0.17], [0.38, 0.06, 0.26]], [0.05, 0.03, 0.006], 8), SCALE_DARK, { mirror: true })
    .add(limb([[0.17, -0.09, 0.08], [0.26, -0.1, 0.18], [0.31, -0.1, 0.25]], [0.045, 0.026, 0.006], 8), SCALE_DARK, { mirror: true });
  for (let i = 0; i < 4; i++) head.add(cone(0.035, 0.11 - i * 0.012, 5), SCALE_DARK, { at: [0, 0.23 - i * i * 0.02, 0.02 + i * 0.075], rot: [0.4 + i * 0.35, 0, 0] });
  eyes(head, { x: 0.15, y: 0.055, z: -0.15, size: 0.075, iris: '#ffbf2f', pupil: [0.2, 0.75], lid: SCALE, lidOpen: 0.3, lidTilt: -0.35, turn: 0.6 });

  const tail = new Kit().add(limb([[0, 0, 0], [0, -0.17, 0.26], [0, -0.26, 0.55], [0, -0.15, 0.84], [0, 0.05, 1.02]], [0.15, 0.12, 0.08, 0.05, 0.012]), SCALE, { top: SCALE_LIGHT });
  for (let i = 0; i < 6; i++) {
    const t = i / 6;
    tail.add(cone(0.035 - t * 0.012, 0.1 - t * 0.04, 5), SCALE_DARK, { at: [0, 0.07 - Math.sin(t * 2.6) * 0.29 + t * 0.05, 0.12 + t * 0.72], rot: [0.5 - t * 0.8, 0, 0] });
  }

  const leg = new Kit()
    .add(limb([[0, 0.03, 0], [0.02, -0.14, -0.07], [0.01, -0.29, 0.07], [0, -0.42, 0.01]], [0.13, 0.11, 0.06, 0.06]), SCALE, { top: SCALE_LIGHT })
    .add(ball(14, 8), SCALE, { at: [0, -0.44, -0.06], scale: [0.09, 0.055, 0.14] });
  for (const x of [-0.05, 0, 0.05]) leg.add(cone(0.022, 0.08, 6), BONE, { at: [x, -0.455, -0.2], rot: [-Math.PI / 2, 0, 0] });

  const arm = new Kit()
    .add(limb([[0, 0, 0], [0.03, -0.17, 0.03], [0, -0.36, -0.03]], [0.075, 0.06, 0.05]), SCALE, { top: SCALE_LIGHT })
    .add(rod(0.066, 0.058, 0.11), LEATHER, { at: [0.012, -0.27, 0] })
    .add(ball(12, 8), SCALE, { at: [0, -0.39, -0.03], scale: 0.07 });

  // Pickaxe
  const weapon = new Kit()
    .add(rod(0.026, 0.03, 0.85), WOOD, { at: [0, 0, -0.3], rot: [Math.PI / 2, 0, 0] })
    .add(limb([[0, -0.32, -0.56], [0, -0.14, -0.68], [0, 0.06, -0.7], [0, 0.26, -0.62]], [0.01, 0.045, 0.045, 0.012], 8), IRON, { finish: 'metal' })
    .add(box(), '#6d747e', { at: [0, -0.03, -0.68], scale: [0.1, 0.12, 0.12], finish: 'metal' })
    .add(ring(0.034, 0.014), color, { at: [0, 0, -0.5], scale: [1, 1, 3] });

  return { torso, head, headAt: [0, 1.32, -0.05], leg, legAt: [0.14, 0.5, 0], arm, armAt: [0.29, 1.0, 0], weapon, shield: shield(color, IRON), tail, tailAt: [0, 0.56, 0.17] };
}

// ---------------------------------------------------------------- Owlin

function owlin({ color }) {
  const BROWN = '#7a5233', LIGHT = '#b98a58', DARK = '#4a2f20', CREAM = '#f1dfbf';
  const feather = ball(8, 6);
  const torso = new Kit().add(ball(), BROWN, { at: [0, 0.74, 0], scale: [0.31, 0.4, 0.28], top: LIGHT });
  // Overlapping breast feathers.
  for (let row = 0; row < 6; row++) {
    const y = 0.98 - row * 0.09;
    const r = Math.sqrt(Math.max(0.05, 1 - ((y - 0.74) / 0.4) ** 2));
    for (let i = -4; i <= 4; i++) {
      const a = (i + (row % 2) * 0.5) * 0.25;
      torso.add(feather, (i + row) % 3 ? CREAM : '#d8b98a', {
        at: [Math.sin(a) * 0.31 * r, y, -Math.cos(a) * 0.285 * r], rot: [0.25, -a, 0], scale: [0.055, 0.085, 0.022] });
    }
  }
  // Short cloak in the player's colour, with a clasp.
  torso.add(lathe([[0.17, 1.2], [0.25, 1.12], [0.36, 0.98], [0.41, 0.84]]), color, { finish: 'cloth' });
  torso.add(ring(0.41, 0.014), BRASS, { at: [0, 0.84, 0], rot: [Math.PI / 2, 0, 0], finish: 'metal' });
  torso.add(ring(0.2, 0.05), color, { at: [0, 1.15, 0.01], rot: [Math.PI / 2, 0, 0] });
  torso.add(ball(14, 10), '#7fe3ff', { at: [0, 1.08, -0.27], scale: [0.05, 0.06, 0.03], finish: 'gloss' });
  torso.add(ring(0.055, 0.014), BRASS, { at: [0, 1.08, -0.275], finish: 'metal' });
  belt(torso, 0.56, 0.3, 0.92);
  // A rolled map and tail feathers at the back.
  torso.add(rod(0.05, 0.05, 0.4), BONE, { at: [0, 0.6, 0.31], rot: [0, 0, Math.PI / 2] });
  torso.add(rod(0.054, 0.054, 0.05), color, { at: [0, 0.6, 0.31], rot: [0, 0, Math.PI / 2] });
  for (let i = -2; i <= 2; i++) torso.add(feather, i % 2 ? DARK : BROWN, { at: [i * 0.07, 0.36, 0.3], rot: [0.7, 0, i * 0.18], scale: [0.055, 0.2, 0.02] });

  const head = new Kit()
    .add(ball(), BROWN, { scale: [0.31, 0.28, 0.28], top: LIGHT })
    .add(ball(24, 12), DARK, { at: [0.115, 0.0, -0.17], rot: [0, -0.35, 0], scale: [0.175, 0.19, 0.1], mirror: true })
    .add(ball(24, 12), CREAM, { at: [0.115, 0.0, -0.19], rot: [0, -0.35, 0], scale: [0.155, 0.17, 0.1], mirror: true })
    .add(limb([[0, 0.02, -0.27], [0, -0.03, -0.36], [0, -0.12, -0.35]], [0.05, 0.04, 0.006], 10), '#e0a13a');
  // Ear tufts: a small fan of feathers over each brow.
  for (const [x, y, z, tilt, length, tone] of [[0.12, 0.2, -0.19, 0.95, 0.15, DARK], [0.19, 0.27, -0.12, 0.7, 0.17, BROWN], [0.22, 0.3, -0.05, 0.5, 0.16, DARK]]) {
    head.add(feather, tone, { at: [x, y, z], rot: [0.25, 0, -tilt], scale: [0.045, length, 0.03], top: LIGHT, mirror: true });
  }
  // Rows of feathers down the back of the head.
  for (let row = 0; row < 4; row++) {
    for (let i = -3; i <= 3; i++) {
      const a = (i + (row % 2) * 0.5) * 0.36;
      const y = 0.14 - row * 0.09;
      const r = Math.sqrt(1 - (y / 0.28) ** 2);
      head.add(feather, (i + row) % 2 ? BROWN : '#93663f', { at: [Math.sin(a) * 0.31 * r, y, Math.cos(a) * 0.275 * r], rot: [-0.2, a, 0], scale: [0.065, 0.085, 0.025], top: LIGHT });
    }
  }
  eyes(head, { x: 0.118, y: 0.015, z: -0.245, size: 0.082, iris: '#ff9d1f', pupil: [0.58, 0.58], lid: BROWN, lidOpen: 0.45, lidTilt: -0.3, turn: 0.25 });

  // One wing, spread along +X. Long flight feathers under shorter covering ones.
  const wing = new Kit().add(limb([[0, 0, 0], [0.25, 0.07, 0], [0.52, 0.02, 0]], [0.06, 0.05, 0.025], 10), BROWN);
  for (const [count, length, z, tone, tip] of [[9, 0.5, 0.02, DARK, '#8d6642'], [8, 0.32, -0.005, BROWN, LIGHT], [7, 0.19, -0.03, LIGHT, CREAM]]) {
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      const a = t * 1.15;
      const l = length * (0.8 + t * 0.35);
      wing.add(feather, tip, { at: [t * 0.52 + Math.sin(a) * l * 0.5, 0.04 - Math.cos(a) * l * 0.5, z], rot: [0, 0, a], scale: [0.05, l * 0.56, 0.016], top: tone });
    }
  }

  const leg = new Kit()
    .add(ball(16, 10), BROWN, { at: [0, -0.06, 0], scale: [0.14, 0.17, 0.15], top: LIGHT })
    .add(rod(0.035, 0.035, 0.25), '#d99a3c', { at: [0, -0.28, 0] });
  for (const a of [-0.45, 0, 0.45, Math.PI]) {
    leg.add(limb([[0, -0.38, 0], [Math.sin(a) * 0.08, -0.42, -Math.cos(a) * 0.08], [Math.sin(a) * 0.16, -0.46, -Math.cos(a) * 0.16]], [0.035, 0.032, 0.014], 8), '#d99a3c');
  }

  const arm = new Kit()
    .add(limb([[0, 0, 0], [0.04, -0.16, 0.02], [0, -0.34, -0.03]], [0.085, 0.075, 0.055]), BROWN, { top: LIGHT })
    .add(ball(12, 8), '#d99a3c', { at: [0, -0.38, -0.03], scale: 0.06 });

  // Crystal staff
  const weapon = new Kit()
    .add(limb([[0, 0, 0.35], [0.01, 0.01, 0], [-0.01, 0, -0.35], [0, 0, -0.62]], [0.02, 0.028, 0.026, 0.035], 8), WOOD)
    .add(limb([[0, 0, -0.6], [0.1, 0, -0.68], [0.09, 0, -0.84]], [0.028, 0.024, 0.01], 8), WOOD, { mirror: true })
    .add(new THREE.OctahedronGeometry(1), '#8fe9ff', { at: [0, 0, -0.76], scale: [0.065, 0.065, 0.12], finish: 'glow' })
    .add(ring(0.03, 0.014), color, { at: [0, 0, -0.5], scale: [1, 1, 3] });

  return { torso, head, headAt: [0, 1.38, -0.02], leg, legAt: [0.14, 0.47, 0], arm, armAt: [0.31, 1.0, -0.04], weapon, shield: shield(color, BRASS), wing, wingAt: [0.13, 1.02, 0.27] };
}

// ---------------------------------------------------------------- Goblin

function goblin({ color }) {
  const SKIN = '#6f9e3a', SKIN_LIGHT = '#9cc653', SKIN_DARK = '#4c7029';
  const torso = new Kit()
    .add(ball(), SKIN, { at: [0, 0.73, -0.01], scale: [0.26, 0.33, 0.24], top: SKIN_LIGHT })
    .add(shell(0.9, 0.35, 2.7), '#7d5a3c', { at: [0, 0.74, 0], scale: [0.295, 0.36, 0.265], finish: 'cloth', top: '#5a3d28' })
    // Ragged hem
    .add(lathe([[0.26, 0.62], [0.31, 0.5], [0.33, 0.42]], 9), '#5a3d28', { finish: 'cloth' })
    // Strap and patches
    .add(ring(0.33, 0.032), DARK_LEATHER, { at: [0, 0.78, 0], rot: [Math.PI / 2, 0.75, 0], scale: [1, 0.86, 1.3] })
    .add(box(), color, { at: [0.15, 0.62, -0.25], rot: [0.1, -0.5, 0.2], scale: [0.11, 0.1, 0.02] })
    // Shoulder guard with spikes
    .add(ball(16, 10), '#7e858f', { at: [0.3, 1.0, 0], scale: [0.14, 0.1, 0.14], finish: 'metal' })
    .add(cone(0.03, 0.11, 8), IRON, { at: [0.35, 1.11, 0], rot: [0, 0, -0.4], finish: 'metal' })
    .add(cone(0.026, 0.09, 8), IRON, { at: [0.42, 1.04, 0], rot: [0, 0, -1.1], finish: 'metal' })
    // Scarf
    .add(ring(0.17, 0.065), color, { at: [0, 1.06, 0], rot: [Math.PI / 2, 0, 0], scale: [1.1, 1, 1] })
    .add(limb([[0.06, 1.03, 0.17], [0.12, 0.9, 0.3], [0.1, 0.74, 0.33]], [0.05, 0.05, 0.03], 8), color)
    // Loot sack, not quite closed
    .add(boulder(4, 3, 0.25), '#a08358', { at: [-0.06, 0.76, 0.36], scale: [0.23, 0.26, 0.19], top: '#c4a574' })
    .add(ring(0.08, 0.025), DARK_LEATHER, { at: [-0.06, 0.99, 0.35], rot: [Math.PI / 2, 0, 0] })
    .add(ball(10, 8), BRASS, { at: [-0.09, 1.03, 0.34], scale: 0.05, finish: 'metal' })
    .add(ball(10, 8), '#e2585f', { at: [-0.01, 1.03, 0.37], scale: 0.042, finish: 'gloss' });
  belt(torso, 0.57, 0.29, 0.92);
  pouch(torso, [-0.26, 0.5, -0.06]);

  const head = new Kit()
    .add(ball(), SKIN, { scale: [0.28, 0.23, 0.24], top: SKIN_LIGHT })
    .add(ball(16, 10), SKIN, { at: [0, -0.12, -0.08], scale: [0.18, 0.11, 0.16] })
    // Long ears with a darker inside, a notch of gold in one
    .add(limb([[0.2, 0.0, 0.02], [0.37, 0.07, 0.05], [0.55, 0.13, 0.1], [0.7, 0.14, 0.17]], [0.075, 0.095, 0.055, 0.006]), SKIN, { mirror: true })
    .add(limb([[0.26, 0.02, -0.025], [0.38, 0.065, -0.015], [0.52, 0.115, 0.045]], [0.03, 0.06, 0.02], 10), '#c0785a', { mirror: true })
    .add(ring(0.045, 0.012), BRASS, { at: [0.45, 0.02, 0.07], finish: 'metal' })
    // Long nose
    .add(limb([[0, 0.05, -0.19], [0, 0.02, -0.34], [0, -0.05, -0.43], [0, -0.09, -0.44]], [0.045, 0.055, 0.05, 0.03]), SKIN_LIGHT)
    .add(ball(8, 6), SKIN_DARK, { at: [0.09, 0.0, -0.225], scale: 0.018 })
    // Crooked grin
    .add(ring(0.12, 0.014, Math.PI * 0.8), '#38231d', { at: [0.01, -0.06, -0.21], rot: [0.25, 0, Math.PI * 1.08] })
    .add(cone(0.02, 0.065, 6), BONE, { at: [0.085, -0.115, -0.225], rot: [0.15, 0, 0] })
    .add(cone(0.016, 0.045, 6), BONE, { at: [-0.075, -0.135, -0.225], rot: [0.15, 0, 0] })
    // Topknot
    .add(ring(0.04, 0.02), color, { at: [0, 0.23, 0.05], rot: [Math.PI / 2, 0, 0] })
    .add(limb([[0, 0.2, 0.05], [0, 0.33, 0.09], [0, 0.36, 0.22], [0, 0.26, 0.31]], [0.035, 0.05, 0.045, 0.006]), '#2d2430');
  eyes(head, { x: 0.115, y: 0.05, z: -0.17, size: 0.077, iris: '#ffe14d', pupil: [0.36, 0.5], lid: SKIN, lidOpen: 0.35, lidTilt: -0.3, turn: 0.3 });

  const leg = new Kit()
    .add(limb([[0, 0.02, 0], [0.02, -0.18, -0.03], [0, -0.36, 0.01]], [0.11, 0.085, 0.06]), '#54422f')
    .add(ring(0.062, 0.02), DARK_LEATHER, { at: [0, -0.3, 0], rot: [Math.PI / 2, 0, 0] })
    .add(ball(14, 8), SKIN, { at: [0, -0.42, -0.07], scale: [0.095, 0.06, 0.17], top: SKIN_LIGHT });
  for (const x of [-0.055, 0, 0.055]) leg.add(ball(8, 6), SKIN_LIGHT, { at: [x, -0.435, -0.22], scale: 0.035 });

  const arm = new Kit()
    .add(limb([[0, 0, 0], [0.04, -0.18, 0.03], [0, -0.38, -0.03]], [0.07, 0.055, 0.05]), SKIN, { top: SKIN_LIGHT })
    .add(rod(0.064, 0.058, 0.1), DARK_LEATHER, { at: [0.012, -0.3, -0.005] })
    .add(ball(12, 8), SKIN_LIGHT, { at: [0, -0.41, -0.03], scale: 0.07 });

  // Studded club
  const weapon = new Kit()
    .add(limb([[0, 0, 0.12], [0, 0, -0.2], [0, 0.01, -0.5], [0, 0, -0.76]], [0.03, 0.038, 0.09, 0.105], 10), WOOD)
    .add(ring(0.085, 0.022), IRON, { at: [0, 0.005, -0.46], finish: 'metal' });
  for (let i = 0; i < 10; i++) {
    const a = i * 2.4;
    weapon.add(cone(0.024, 0.07, 6), IRON, { at: [Math.cos(a) * 0.11, Math.sin(a) * 0.11, -0.54 - (i % 4) * 0.06], rot: [0, 0, a - Math.PI / 2], finish: 'metal' });
  }

  return { torso, head, headAt: [0, 1.27, -0.05], leg, legAt: [0.13, 0.48, 0], arm, armAt: [0.29, 0.97, -0.01], weapon, shield: shield(color, '#7e858f') };
}

// ---------------------------------------------------------------- Gnome

function gnome({ color }) {
  const SKIN = '#e9b08a', BEARD = '#d8743a', BEARD_LIGHT = '#f0a261', COAT = '#5f3f94', CREAM = '#efe0c2';
  const torso = new Kit()
    .add(lathe([[0.001, 1.06], [0.15, 1.04], [0.25, 0.9], [0.3, 0.7], [0.31, 0.55], [0.36, 0.36]]), COAT, { finish: 'cloth', top: color })
    .add(ring(0.36, 0.028), CREAM, { at: [0, 0.36, 0], rot: [Math.PI / 2, 0, 0] })
    .add(ring(0.17, 0.05), CREAM, { at: [0, 1.03, 0], rot: [Math.PI / 2, 0, 0] })
    // Backpack with bedroll, pan and a lit lantern
    .add(box(), LEATHER, { at: [0, 0.76, 0.35], scale: [0.36, 0.38, 0.2], top: '#8a5a38' })
    .add(box(), DARK_LEATHER, { at: [0, 0.89, 0.36], scale: [0.38, 0.15, 0.23] })
    .add(box(), BRASS, { at: [0, 0.8, 0.48], scale: [0.05, 0.07, 0.02], finish: 'metal' })
    .add(rod(0.08, 0.08, 0.46, 16), '#4f8a7a', { at: [0, 1.03, 0.35], rot: [0, 0, Math.PI / 2] })
    .add(ring(0.082, 0.014), DARK_LEATHER, { at: [0.13, 1.03, 0.35], rot: [0, Math.PI / 2, 0], mirror: true })
    .add(rod(0.05, 0.05, 0.1, 8), '#ffd673', { at: [-0.25, 0.68, 0.36], finish: 'glow' })
    .add(cone(0.065, 0.06, 8), BRASS, { at: [-0.25, 0.76, 0.36], finish: 'metal' })
    .add(rod(0.06, 0.06, 0.025, 8), BRASS, { at: [-0.25, 0.62, 0.36], finish: 'metal' })
    .add(ring(0.27, 0.025), DARK_LEATHER, { at: [0.12, 0.84, 0.03], rot: [0, Math.PI / 2, 0], scale: [1, 0.8, 1], mirror: true });
  belt(torso, 0.58, 0.32, 1);
  pouch(torso, [0.28, 0.5, -0.14]);

  const head = new Kit()
    .add(ball(), SKIN, { scale: [0.25, 0.22, 0.23] })
    .add(ball(12, 8), SKIN, { at: [0.25, -0.01, 0.01], scale: [0.05, 0.07, 0.04], mirror: true })
    .add(ball(12, 8), '#e08a72', { at: [0.15, -0.035, -0.165], scale: [0.055, 0.04, 0.04], mirror: true })
    .add(ball(16, 12), '#e2917a', { at: [0, -0.01, -0.25], scale: [0.075, 0.068, 0.075] })
    // Moustache, eyebrows
    .add(limb([[0, -0.065, -0.25], [0.1, -0.1, -0.25], [0.21, -0.08, -0.2], [0.26, -0.03, -0.17]], [0.04, 0.05, 0.032, 0.006], 10), BEARD_LIGHT, { mirror: true })
    .add(limb([[0.05, 0.105, -0.215], [0.12, 0.13, -0.2], [0.2, 0.095, -0.15]], [0.022, 0.03, 0.01], 8), BEARD, { mirror: true });
  // Beard: thick locks that meet in a point.
  for (let i = -3; i <= 3; i++) {
    const a = i * 0.33;
    const long = 0.4 - Math.abs(i) * 0.055;
    head.add(limb([[Math.sin(a) * 0.22, -0.07, -Math.cos(a) * 0.19], [Math.sin(a) * 0.2, -0.07 - long * 0.5, -0.05 - Math.cos(a) * 0.2], [Math.sin(a) * 0.09, -0.08 - long, -0.02 - Math.cos(a) * 0.21]], [0.075, 0.075, 0.012], 10),
      i % 2 ? BEARD : BEARD_LIGHT);
  }
  head.add(ring(0.035, 0.014), BRASS, { at: [0, -0.38, -0.235], rot: [Math.PI / 2, 0, 0], finish: 'metal' });
  // Hat with a tired tip, and goggles on the brim
  head.add(lathe([[0.36, 0.09], [0.31, 0.12], [0.26, 0.15], [0.25, 0.2]]), COAT, { finish: 'cloth' });
  head.add(limb([[0, 0.13, 0.01], [0, 0.32, 0.03], [0.01, 0.49, 0.09], [0.02, 0.56, 0.22], [0.02, 0.5, 0.33]], [0.255, 0.2, 0.13, 0.065, 0.02], 20), COAT, { top: color });
  head.add(ball(12, 8), BRASS, { at: [0.02, 0.48, 0.35], scale: 0.04, finish: 'metal' });
  head.add(ring(0.25, 0.026), DARK_LEATHER, { at: [0, 0.19, 0.015], rot: [Math.PI / 2, 0, 0], scale: [1, 1, 1.5] });
  head.add(rod(0.075, 0.075, 0.06, 18), BRASS, { at: [0.09, 0.2, -0.235], rot: [Math.PI / 2, 0, 0.1], finish: 'metal', mirror: true });
  head.add(ball(14, 8), '#6fd3d0', { at: [0.09, 0.2, -0.265], scale: [0.058, 0.058, 0.022], finish: 'gloss', mirror: true });
  eyes(head, { x: 0.095, y: 0.045, z: -0.175, size: 0.058, iris: '#f6f3ea', pupil: [0.55, 0.62], lid: SKIN, lidOpen: 0.4, lidTilt: 0.05, turn: 0.2 });

  const leg = new Kit()
    .add(limb([[0, 0.02, 0], [0, -0.16, 0], [0, -0.3, 0]], [0.12, 0.1, 0.09]), '#4a3a5e')
    .add(rod(0.11, 0.1, 0.14, 14), LEATHER, { at: [0, -0.3, 0] })
    .add(ring(0.11, 0.022), '#8a5a38', { at: [0, -0.24, 0], rot: [Math.PI / 2, 0, 0] })
    .add(ball(16, 10), LEATHER, { at: [0, -0.385, -0.06], scale: [0.115, 0.085, 0.18] })
    .add(box(), DARK_LEATHER, { at: [0, -0.445, -0.05], scale: [0.2, 0.03, 0.32] });

  const arm = new Kit()
    .add(limb([[0, 0, 0], [0.04, -0.15, 0.02], [0, -0.31, -0.03]], [0.09, 0.09, 0.08]), COAT, { top: color })
    .add(ring(0.075, 0.028), CREAM, { at: [0, -0.31, -0.03], rot: [Math.PI / 2, 0, 0] })
    .add(ball(12, 8), '#8a5a38', { at: [0, -0.38, -0.035], scale: 0.075 });

  // Tinker's hammer
  const weapon = new Kit()
    .add(rod(0.028, 0.032, 0.8), WOOD, { at: [0, 0, -0.27], rot: [Math.PI / 2, 0, 0] })
    .add(rod(0.11, 0.11, 0.34, 8), '#7e858f', { at: [0, 0, -0.68], finish: 'metal' })
    .add(rod(0.125, 0.125, 0.06, 8), BRASS, { at: [0, 0.15, -0.68], finish: 'metal' })
    .add(rod(0.125, 0.125, 0.06, 8), BRASS, { at: [0, -0.15, -0.68], finish: 'metal' })
    .add(ring(0.034, 0.014), color, { at: [0, 0, -0.48], scale: [1, 1, 3] });

  return { torso, head, headAt: [0, 1.22, -0.03], leg, legAt: [0.14, 0.46, 0], arm, armAt: [0.27, 0.93, 0], weapon, shield: shield(color, BRASS) };
}

// ---------------------------------------------------------------- Joints and movement

const ease = (from, to, dt, rate) => from + (to - from) * (1 - Math.exp(-rate * dt));

/** Builds hero number `index` and returns { root, pose(fighter, dt, time) }. */
export function createHero(index) {
  const hero = HEROES[index];
  const kits = hero.build(hero);
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const joint = (kit, [x, y, z], parent = body, mirrored = false) => {
    const group = new THREE.Group();
    group.position.set(mirrored ? -x : x, y, z);
    if (kit) {
      const model = kit.build();
      if (mirrored) model.scale.x = -1;
      group.add(model);
    }
    parent.add(group);
    return group;
  };

  const torso = joint(kits.torso, [0, 0, 0]);
  const head = joint(kits.head, kits.headAt);
  const legs = [joint(kits.leg, kits.legAt), joint(kits.leg, kits.legAt, body, true)];
  const armR = joint(kits.arm, kits.armAt);
  const armL = joint(kits.arm, kits.armAt, body, true);
  const weapon = joint(kits.weapon, [0, -0.39, -0.04], armR);
  const shieldJoint = joint(kits.shield, [-0.46, 0.72, -0.05]);
  const tail = kits.tail && joint(kits.tail, kits.tailAt);
  const wings = kits.wing && [joint(kits.wing, kits.wingAt), joint(kits.wing, kits.wingAt, body, true)];

  let walk = 0;
  let stride = 0;
  let guard = 0;
  let air = 0;
  let swingArm = 0.25;
  let swingWrist = 0.9;

  return {
    root,
    pose(f, dt, time) {
      const breathe = Math.sin(time * 2.2 + index * 1.7);
      walk += f.speed * dt * 1.9;
      stride = ease(stride, f.grounded ? Math.min(1, Math.abs(f.speed) / 5) : 0, dt, 14);
      guard = ease(guard, f.blocking ? 1 : 0, dt, 20);
      air = ease(air, f.grounded ? 0 : 1, dt, 14);
      const step = Math.sin(walk);

      legs[0].rotation.x = step * 0.8 * stride + air * 0.6;
      legs[1].rotation.x = -step * 0.8 * stride - air * 0.4;
      body.position.y = Math.abs(Math.cos(walk)) * 0.05 * stride;
      body.rotation.z = step * 0.04 * stride;
      torso.scale.y = 1 + breathe * 0.012;
      head.position.y = kits.headAt[1] + breathe * 0.012 - guard * 0.05;
      head.rotation.y = Math.sin(time * 0.7 + index * 2) * 0.12 * (1 - stride);
      head.rotation.z = -step * 0.03 * stride;

      if (f.down > 0) {
        const t = Math.min(1, (f.stats.downTime - f.down) * 3.5);
        body.rotation.x = t * t * 1.5;
        body.position.y = t * 0.24;
      } else {
        const lean = f.stun > 0 ? 0.35 : (-f.speed / 7) * 0.16;
        body.rotation.x = ease(body.rotation.x, lean, dt, 16);
      }

      // Swing: lift the weapon overhead, then bring it down in front.
      let arm = 0.25 - step * 0.35 * stride + air * 0.7;
      let wrist = 0.7;
      let spread = 0.38;
      let twist = 0;
      let rate = 16;
      if (f.attackTime >= 0) {
        const { windup, active } = f.stats;
        rate = 45;
        spread = 0.05;
        if (f.attackTime < windup) [arm, wrist, twist] = [2.6, -0.2, -0.35];
        else if (f.attackTime < windup + active + 0.08) [arm, wrist, twist] = [1.15, -1.5, 0.4];
      }
      swingArm = ease(swingArm, arm, dt, rate);
      swingWrist = ease(swingWrist, wrist, dt, rate);
      armR.rotation.set(swingArm, 0, ease(armR.rotation.z, spread, dt, rate));
      weapon.rotation.x = swingWrist;
      torso.rotation.y = ease(torso.rotation.y, twist, dt, rate);

      // Shield: carried at the side, raised in front to block.
      const kick = f.blockedFlash * 0.8;
      armL.rotation.set(0.25 + step * 0.35 * stride + guard * 1.05, -guard * 0.5, -0.12);
      shieldJoint.position.set(-0.46 + guard * 0.34, 0.72 + guard * 0.12, -0.05 - guard * 0.5 + kick);
      shieldJoint.rotation.y = (Math.PI / 2) * (1 - guard);

      if (tail) tail.rotation.set(air * 0.5, Math.sin(time * 1.8 + walk * 0.5) * (0.2 + stride * 0.15), 0);
      wings?.forEach((wing, i) => {
        // Folded down the back on the ground, spread and beating in the air.
        const side = i ? -1 : 1;
        const beat = Math.sin(time * 26) * 0.55 * air;
        wing.rotation.set(0.12 * (1 - air), side * (-0.5 + air * 0.35), side * (-0.95 - breathe * 0.02 + air * 1.25 + beat));
      });
    },
  };
}
