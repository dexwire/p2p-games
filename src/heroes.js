// The four player characters. Each one faces -Z with its feet at y = 0; +X is its right-hand side.
// Every builder returns the kits for its moving parts, and createHero puts them on joints.
import * as THREE from '../vendor/three.module.js';
import { BOMB, DASH, ROLL, swingOf } from './sim.js';
import { Kit, ball, box, cone, lathe, limb, plume, pointing, ring, rod, shell } from './kit.js';
import { random } from './noise.js';
import { bombKit } from './shots.js';
import { itemById } from './cosmetics.js';

// moves: what A, X and B do, shown on screen. The rules are in sim.js.
export const HEROES = [
  { name: 'Blinx', color: '#f0693c', moves: ['Jump', 'Sword', 'Dash'], build: blinx }, // kobold
  { name: 'Sledge', color: '#b06cff', moves: ['Jump, then fly', 'Hammer', 'Block'], build: sledge }, // owlin
  { name: 'Rang', color: '#d3cf45', moves: ['Roll', 'Slingshot', 'Bomb'], build: rang }, // goblin
  { name: 'Muddletop', color: '#3fc4b6', moves: ['Roll', 'Magic', 'Shield'], build: muddletop }, // gnome
];

// Players keep their own colour, whichever hero they play. Two can play the same one.
export const PLAYER_COLORS = HEROES.map((hero) => hero.color);

const LEATHER = '#6b4329', DARK_LEATHER = '#432a1c', WOOD = '#8a5a34', STEEL = '#c3cbd6', IRON = '#9aa3b0', BRASS = '#d9a441', BRONZE = '#b8793c', BONE = '#efe3c8';

const feather = plume();
const flatPlume = plume(0.02);

// An eye with a pupil and a highlight, looking forward and slightly outward. The lid gives it an expression.
function eyes(kit, { x, y, z, size, iris, white, pupil = [0.45, 0.6], lid, lidOpen = 0.35, lidTilt = 0.25, turn = 0.25, glowing = false }) {
  const out = (d) => [x + Math.sin(turn) * d, z - Math.cos(turn) * d];
  const put = (geometry, color, d, dy, scale, finish) => {
    const [px, pz] = out(d);
    kit.add(geometry, color, { at: [px, y + dy, pz], rot: [0, -turn, 0], scale, finish, mirror: true });
  };
  put(ball(20, 14), white ?? iris, 0, 0, size, 'gloss');
  if (white) put(ball(18, 12), iris, size * 0.5, 0, [size * 0.7, size * 0.74, size * 0.54], glowing ? 'glow' : 'gloss');
  put(ball(14, 10), '#15121a', size * 0.74, 0, [size * pupil[0], size * pupil[1], size * 0.36], 'gloss');
  const [hx, hz] = out(size * 1.06);
  for (const s of [-1, 1]) {
    kit.add(ball(8, 6), '#ffffff', { at: [s * hx + size * 0.2, y + size * 0.3, hz], scale: size * 0.16, finish: 'glow' });
  }
  if (lid) {
    kit.add(new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), lid,
      { at: [x, y + size * 0.06, z], rot: [lidOpen, -turn, lidTilt], scale: size * 1.14, mirror: true });
  }
}

/**
 * Rows of overlapping feathers, scales or rags around a body.
 * Each row: { y, rx, rz, count, length, width, flare }. from/to: angles covered, 0 is the front.
 */
function plumage(kit, rows, colors, { from = -Math.PI, to = Math.PI, z = 0, top, seed = 1, geometry = feather, ragged = 0 } = {}) {
  const rand = random(seed);
  rows.forEach(({ y, rx, rz, count, length, width, flare = 0.25 }, row) => {
    for (let i = 0; i < count; i++) {
      const a = from + ((i + 0.5 + (row % 2) * 0.5) / count) * (to - from);
      if (a > to) continue;
      const l = length * (1 - ragged * rand()) * (0.92 + rand() * 0.16);
      kit.add(geometry, colors[Math.floor(rand() * colors.length)], {
        at: [Math.sin(a) * rx, y, z - Math.cos(a) * rz], rot: [flare, -a, (rand() - 0.5) * 0.12], order: 'YXZ',
        scale: [width, l, l * 0.6], finish: 'cloth', top });
    }
  });
}

function belt(kit, y, radius, depth = 1, color = DARK_LEATHER) {
  kit.add(ring(radius, 0.036), color, { at: [0, y, 0], rot: [Math.PI / 2, 0, 0], scale: [1, depth, 1.6] });
}

function pouch(kit, at, size = 0.09, turn = 0) {
  kit.add(box(), LEATHER, { at, rot: [0, turn, 0], scale: [size * 1.8, size * 1.9, size * 1.1], top: '#8a5a38' });
  kit.add(ball(14, 8), DARK_LEATHER, { at: [at[0], at[1] + size * 0.75, at[2]], rot: [0, turn, 0], scale: [size * 1.05, size * 0.55, size * 0.75] });
  kit.add(ball(8, 6), BRASS, { at: [at[0] - Math.sin(turn) * size * 0.72, at[1] + size * 0.35, at[2] - Math.cos(turn) * size * 0.72], scale: size * 0.18, finish: 'metal' });
}

// ---------------------------------------------------------------- Blinx the kobold

function blinx({ color }) {
  const SCALE = '#b8452c', LIGHT = '#e0794a', DARK = '#7d2a20', BELLY = '#efc98f';
  const scales = [SCALE, '#c9522f', DARK];
  const torso = new Kit()
    .add(ball(), SCALE, { at: [0, 0.88, 0.0], scale: [0.29, 0.25, 0.23], top: LIGHT })
    .add(ball(), SCALE, { at: [0, 0.66, 0.01], scale: [0.25, 0.25, 0.22] })
    .add(limb([[0, 0.98, 0.02], [0, 1.12, 0], [0, 1.26, -0.03]], [0.16, 0.13, 0.13]), SCALE);
  for (let i = 0; i < 7; i++) {
    const t = i / 6;
    torso.add(ball(16, 8), BELLY, { at: [0, 0.5 + t * 0.5, -0.15 - Math.sin(t * Math.PI * 0.9) * 0.065], scale: [0.14 + Math.sin(t * 3) * 0.02, 0.05, 0.05] });
  }
  // Open leather jerkin with a stitched edge and a short skirt of straps.
  torso.add(shell(1.45, 0.5, 2.5), LEATHER, { at: [0, 0.8, 0.01], scale: [0.325, 0.37, 0.265], finish: 'cloth', top: '#8f5d3a' });
  plumage(torso, [{ y: 0.6, rx: 0.27, rz: 0.25, count: 13, length: 0.2, width: 0.13, flare: 0.22 }], [LEATHER, DARK_LEATHER, '#7d5034'], { from: 0.55, to: Math.PI * 2 - 0.55, geometry: flatPlume, ragged: 0.2 });
  belt(torso, 0.6, 0.27, 0.93);
  torso.add(ring(0.055, 0.016), BRASS, { at: [0, 0.6, -0.29], finish: 'metal' });
  // Baldric with studs
  torso.add(ring(0.33, 0.028), DARK_LEATHER, { at: [0, 0.83, 0], rot: [Math.PI / 2, -0.8, 0], scale: [1, 0.83, 1.5] });
  pouch(torso, [0.25, 0.52, -0.12], 0.07, -0.9);
  pouch(torso, [-0.24, 0.52, 0.1], 0.065, 2);
  // Layered shoulder guard on the leading side
  for (let i = 0; i < 3; i++) {
    torso.add(ball(18, 10), i % 2 ? '#8f97a4' : IRON, { at: [-0.29 - i * 0.035, 1.05 - i * 0.055, 0], rot: [0, 0, 0.5], scale: [0.13, 0.06, 0.14], finish: 'metal' });
  }
  // Scarf with two tails that hang down the back.
  torso.add(ring(0.165, 0.062), color, { at: [0, 1.1, -0.01], rot: [Math.PI / 2 + 0.15, 0, 0], scale: [1.12, 1, 1] });
  torso.add(flatPlume, color, { at: [0.06, 1.08, 0.2], rot: [-0.3, 0, 0.25], scale: [0.13, 0.42, 0.2], finish: 'cloth' });
  torso.add(flatPlume, '#c94f2b', { at: [-0.02, 1.08, 0.21], rot: [-0.22, 0, -0.1], scale: [0.12, 0.34, 0.2], finish: 'cloth' });

  const head = new Kit()
    .add(ball(28, 20), SCALE, { scale: [0.26, 0.235, 0.27], top: LIGHT })
    .add(limb([[0, 0.0, -0.1], [0, -0.03, -0.31], [0, -0.05, -0.46]], [0.2, 0.145, 0.1], 18), LIGHT)
    .add(limb([[0, -0.1, -0.08], [0, -0.125, -0.28], [0, -0.13, -0.42]], [0.155, 0.11, 0.07], 16), BELLY)
    .add(ball(8, 6), DARK, { at: [0.045, 0.025, -0.54], scale: 0.019, mirror: true })
    .add(cone(0.017, 0.065, 6), BONE, { at: [0.08, -0.125, -0.45], rot: [Math.PI, 0, 0], mirror: true })
    .add(cone(0.014, 0.045, 6), BONE, { at: [0.115, -0.12, -0.34], rot: [Math.PI, 0, 0], mirror: true })
    // Horns with darker growth rings
    .add(limb([[0.11, 0.15, 0.04], [0.17, 0.3, 0.16], [0.18, 0.38, 0.34], [0.14, 0.37, 0.48]], [0.068, 0.056, 0.038, 0.008]), '#5a4338', { top: BONE, mirror: true })
    .add(ring(0.066, 0.012), '#5a4338', { at: [0.135, 0.21, 0.08], rot: [0.95, 0.3, 0], mirror: true })
    .add(ring(0.06, 0.01), '#7a604d', { at: [0.158, 0.27, 0.13], rot: [0.85, 0.3, 0], mirror: true });
  // Frill of spines behind the jaw
  for (const [y, len, up] of [[0.05, 0.2, 0.35], [-0.03, 0.22, 0.05], [-0.1, 0.17, -0.25]]) {
    head.add(limb([[0.2, y, 0.08], [0.2 + len * 0.55, y + up * 0.1, 0.17], [0.2 + len, y + up * 0.25, 0.25]], [0.05, 0.032, 0.005], 8), DARK, { top: LIGHT, mirror: true });
  }
  for (let i = 0; i < 5; i++) {
    const a = i * 0.36;
    head.add(cone(0.036, 0.13 - i * 0.012, 5), DARK, { at: [0, Math.cos(a) * 0.255, Math.sin(a) * 0.28], rot: [a + 0.25, 0, 0] });
  }
  plumage(head, [0.17, 0.08, -0.01, -0.1].map((y) => ({ y, rx: 0.262 * Math.sqrt(1 - (y / 0.24) ** 2), rz: 0.272 * Math.sqrt(1 - (y / 0.24) ** 2), count: 7, length: 0.1, width: 0.095, flare: 0.05 })), scales, { from: 1.9, to: Math.PI * 2 - 1.9, geometry: flatPlume, top: LIGHT });
  eyes(head, { x: 0.155, y: 0.065, z: -0.17, size: 0.088, iris: '#ffbf2f', pupil: [0.22, 0.75], lid: SCALE, lidOpen: 0.36, lidTilt: 0.15, turn: 0.5 });

  const tail = new Kit().add(limb([[0, 0, 0], [0, -0.17, 0.26], [0, -0.26, 0.55], [0, -0.15, 0.84], [0, 0.05, 1.02]], [0.16, 0.13, 0.085, 0.05, 0.012]), SCALE, { top: LIGHT });
  for (let i = 0; i < 8; i++) {
    const t = i / 8;
    tail.add(cone(0.036 - t * 0.014, 0.11 - t * 0.05, 5), DARK, { at: [0, 0.09 - Math.sin(t * 2.6) * 0.29 + t * 0.05, 0.1 + t * 0.78], rot: [0.5 - t * 0.8, 0, 0] });
  }
  tail.add(ring(0.075, 0.018), BRASS, { at: [0, -0.24, 0.62], rot: [-0.15, 0, 0], finish: 'metal' });

  const leg = new Kit()
    .add(limb([[0, 0.03, 0], [0.02, -0.14, -0.07], [0.01, -0.29, 0.07], [0, -0.42, 0.01]], [0.14, 0.12, 0.065, 0.06]), SCALE, { top: LIGHT })
    .add(rod(0.075, 0.068, 0.12), LEATHER, { at: [0.005, -0.33, 0.045], rot: [0.25, 0, 0] })
    .add(ball(14, 8), SCALE, { at: [0, -0.44, -0.06], scale: [0.1, 0.055, 0.15] });
  plumage(leg, [{ y: 0.02, rx: 0.135, rz: 0.13, count: 7, length: 0.11, width: 0.1 }, { y: -0.06, rx: 0.13, rz: 0.17, count: 7, length: 0.1, width: 0.09, flare: 0.05 }], scales, { from: -0.4, to: 2.8, geometry: flatPlume, top: LIGHT, z: 0.03 });
  for (const x of [-0.055, 0, 0.055]) leg.add(cone(0.023, 0.085, 6), BONE, { at: [x, -0.455, -0.21], rot: [-Math.PI / 2, 0, 0] });

  const arm = new Kit()
    .add(limb([[0, 0.02, 0], [0.04, -0.17, 0.03], [0, -0.36, 0]], [0.085, 0.066, 0.052]), SCALE, { top: LIGHT })
    .add(rod(0.072, 0.06, 0.14), LEATHER, { at: [0.014, -0.27, 0.01] })
    .add(ring(0.068, 0.012), BRASS, { at: [0.018, -0.22, 0.012], rot: [Math.PI / 2, 0, 0], finish: 'metal' })
    .add(ball(12, 8), SCALE, { at: [0, -0.39, 0], scale: 0.07 });

  // Two-handed longsword. The edge points up and down (local Y).
  const weapon = new Kit()
    .add(rod(0.024, 0.026, 0.34), DARK_LEATHER, { at: [0, 0, 0.09], rot: [Math.PI / 2, 0, 0] })
    .add(ball(14, 10), BRASS, { at: [0, 0, 0.28], scale: 0.048, finish: 'metal' })
    .add(limb([[0, -0.2, -0.13], [0, -0.1, -0.1], [0, 0.1, -0.1], [0, 0.2, -0.13]], [0.026, 0.024, 0.024, 0.026], 8), BRASS, { finish: 'metal' })
    .add(ball(12, 8), color, { at: [0, 0, -0.1], scale: [0.034, 0.04, 0.04], finish: 'gloss' })
    .add(rod(0.05, 0.062, 0.92, 4), STEEL, { at: [0, 0, -0.56], rot: [-Math.PI / 2, 0, 0], scale: [0.32, 1, 1], finish: 'metal' })
    .add(cone(0.05, 0.16, 4), STEEL, { at: [0, 0, -1.1], rot: [-Math.PI / 2, 0, 0], scale: [0.32, 1, 1], finish: 'metal' })
    .add(box(), '#7f8896', { at: [0, 0, -0.45], scale: [0.042, 0.018, 0.62], finish: 'metal' });

  return { size: 1, torso, head, headAt: [0, 1.36, -0.05], leg, legAt: [0.14, 0.5, 0], arm, armAt: [0.3, 1.02, 0], weapon, tail, tailAt: [0, 0.56, 0.17], hold: LONGSWORD,
    fit: { eyes: { x: 0.155, y: 0.065, z: -0.17, size: 0.088, turn: 0.5 }, hat: { y: 0.15, z: 0.02, size: 0.225 }, neck: { y: 1.12, r: 0.185, front: -0.25 } } };
}

// ---------------------------------------------------------------- Sledge the owlin

const WRIST = [0.32, 0.11, 0];

function sledge({ color }) {
  const BROWN = '#6d4a31', LIGHT = '#a67c52', DARK = '#3c2820', COPPER = '#a8623a', SLATE = '#56606c', WHITE = '#d3d6d6';
  const browns = [BROWN, '#7d5638', '#5c3e2b'];
  const coppers = [COPPER, '#8f5232', '#c07a48'];
  // Broad chest, narrow waist.
  const torso = new Kit()
    .add(ball(), '#5a3a28', { at: [0, 0.98, 0], scale: [0.37, 0.27, 0.27] })
    .add(ball(), '#4a3024', { at: [0, 0.72, 0], scale: [0.26, 0.27, 0.21] });
  plumage(torso, [0.76, 0.84, 0.92, 1.0].map((y, i) => ({ y: y + 0.02, rx: 0.28 + i * 0.03, rz: 0.235 + i * 0.012, count: 12, length: 0.17, width: 0.13, flare: 0.12 })), coppers, { from: -1.25, to: 1.25, top: '#d99a62' });
  plumage(torso, [0.68, 0.8, 0.92, 1.02].map((y, i) => ({ y, rx: 0.27 + i * 0.03, rz: 0.225 + i * 0.015, count: 13, length: 0.2, width: 0.13 })), browns, { from: 1.25, to: Math.PI * 2 - 1.25, top: LIGHT, seed: 4 });
  // Shaggy mantle over neck and shoulders.
  plumage(torso, [
    { y: 1.07, rx: 0.41, rz: 0.26, count: 24, length: 0.24, width: 0.13, flare: 0.5 },
    { y: 1.14, rx: 0.36, rz: 0.24, count: 22, length: 0.23, width: 0.13, flare: 0.62 },
    { y: 1.21, rx: 0.29, rz: 0.22, count: 19, length: 0.22, width: 0.12, flare: 0.62 },
    { y: 1.28, rx: 0.22, rz: 0.19, count: 16, length: 0.2, width: 0.11, flare: 0.55 },
  ], [...browns, LIGHT], { top: LIGHT, seed: 9 });
  // Harness: crossed straps, a bronze brooch and an amber plate below it.
  torso.add(limb([[0.3, 1.13, -0.24], [0.14, 0.98, -0.34], [0, 0.93, -0.36]], [0.018, 0.02, 0.02], 8), DARK_LEATHER, { mirror: true });
  torso.add(limb([[0.27, 0.78, -0.22], [0.13, 0.87, -0.32], [0, 0.93, -0.35]], [0.018, 0.02, 0.02], 8), DARK_LEATHER, { mirror: true });
  torso.add(new THREE.TorusGeometry(0.09, 0.024, 6, 6), BRONZE, { at: [0, 0.95, -0.37], finish: 'metal' });
  torso.add(new THREE.TorusGeometry(0.05, 0.014, 6, 6), BRASS, { at: [0, 0.95, -0.385], finish: 'metal' });
  torso.add(ball(12, 8), color, { at: [0, 0.95, -0.375], scale: [0.04, 0.04, 0.025], finish: 'glow' });
  torso.add(flatPlume, '#d8792c', { at: [0, 0.85, -0.3], rot: [-0.25, 0, 0], scale: [0.17, 0.2, 0.25], finish: 'metal', top: '#f0a84e' });
  // Winged buckle, loincloth, and long feathers around the hips.
  belt(torso, 0.6, 0.25, 0.9);
  torso.add(limb([[0, 0.575, -0.27], [0.08, 0.61, -0.265], [0.17, 0.63, -0.21], [0.23, 0.68, -0.14]], [0.045, 0.035, 0.028, 0.006], 8), BRASS, { finish: 'metal', mirror: true });
  torso.add(flatPlume, LEATHER, { at: [0, 0.58, -0.24], rot: [0.06, 0, 0], scale: [0.24, 0.42, 0.2], finish: 'cloth', top: '#8a5a38' });
  plumage(torso, [{ y: 0.57, rx: 0.25, rz: 0.21, count: 14, length: 0.33, width: 0.12, flare: 0.28 }, { y: 0.6, rx: 0.25, rz: 0.21, count: 14, length: 0.2, width: 0.12, flare: 0.36 }], [DARK, BROWN, SLATE], { from: 0.6, to: Math.PI * 2 - 0.6, top: BROWN, seed: 3 });

  const head = new Kit()
    .add(ball(28, 20), BROWN, { scale: [0.31, 0.275, 0.28], top: LIGHT })
    // Dark facial discs with a white lower rim
    .add(ball(26, 14), WHITE, { at: [0.137, -0.024, -0.168], rot: [0, -0.42, 0], scale: [0.17, 0.174, 0.11], mirror: true })
    .add(ball(26, 14), '#5b3522', { at: [0.137, -0.002, -0.182], rot: [0, -0.42, 0], scale: [0.158, 0.162, 0.108], top: '#8a5a36', mirror: true })
    .add(limb([[0, 0.02, -0.27], [0, -0.03, -0.375], [0, -0.14, -0.365]], [0.048, 0.043, 0.006], 10), '#c9a04a', { finish: 'gloss' });
  // White brows that meet in a frown over the beak, and white whiskers beside it.
  for (let i = 0; i < 6; i++) {
    const t = i / 5;
    head.add(feather, WHITE, { at: [0.035 + t * 0.2, 0.05 + t * 0.12, -0.3 + t * 0.1], rot: [0.25, -0.2 - t * 0.6, 2.2 - t * 0.35], order: 'YXZ', scale: [0.065, 0.12, 0.07], finish: 'cloth', mirror: true });
  }
  for (let i = 0; i < 4; i++) head.add(feather, WHITE, { at: [0.035, 0.0 - i * 0.02, -0.29], rot: [0.35, -0.3, 0.3 + i * 0.3], order: 'YXZ', scale: [0.045, 0.13, 0.06], finish: 'cloth', mirror: true });
  // Crown feathers
  plumage(head, [0.24, 0.17, 0.09, 0.01, -0.08].map((y) => ({ y, rx: 0.315 * Math.sqrt(1 - (y / 0.285) ** 2), rz: 0.285 * Math.sqrt(1 - (y / 0.285) ** 2), count: 13, length: 0.13, width: 0.12, flare: 0.1 })), [...browns, LIGHT], { from: 1.15, to: Math.PI * 2 - 1.15, top: LIGHT, seed: 6 });
  plumage(head, [{ y: 0.26, rx: 0.07, rz: 0.12, count: 5, length: 0.14, width: 0.1, flare: 1.1 }], browns, { from: -0.8, to: 0.8, top: LIGHT });
  // Great swept-up tufts, like antlers made of feathers
  for (const [x, y, z, out, length, lift] of [[0.13, 0.17, -0.2, 0.62, 0.36, 0.42], [0.18, 0.19, -0.13, 0.42, 0.33, 0.6], [0.2, 0.17, -0.06, 0.62, 0.26, 0.3]]) {
    head.add(limb([[x, y, z], [x + length * out * 0.7, y + length * lift * 0.35, z + 0.01], [x + length * out, y + length * (lift + 0.35), z + 0.06]], [0.04, 0.036, 0.004], 8), COPPER, { top: '#dca06a', mirror: true });
  }
  eyes(head, { x: 0.128, y: 0.01, z: -0.245, size: 0.078, white: '#3a1d5c', iris: '#c04dff', pupil: [0.34, 0.36], lid: DARK, lidOpen: 0.3, lidTilt: 0.38, turn: 0.28, glowing: true });

  // One wing, spread along +X: slate flight feathers under copper and brown covers.
  // It is in two parts, so that it can bend at the wrist.
  const wing = new Kit().add(limb([[0, 0, 0], [0.17, 0.08, 0], [WRIST[0] + 0.02, WRIST[1], 0]], [0.07, 0.065, 0.05], 10), BROWN, { top: LIGHT });
  const wingTip = new Kit().add(limb([[-0.02, 0, 0], [0.12, 0.0, 0], [0.3, -0.03, 0]], [0.05, 0.045, 0.015], 10), BROWN, { top: LIGHT });
  for (const [count, length, z, tones, tip] of [[11, 0.68, 0.03, [SLATE, '#454d58', DARK], '#8d6642'], [10, 0.44, 0.0, [DARK, BROWN], COPPER], [9, 0.27, -0.03, [COPPER, BROWN], LIGHT], [8, 0.15, -0.055, [LIGHT, '#8d6642'], '#d3aa7c']]) {
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      const l = length * (0.75 + t * 0.4);
      const x = t * 0.6, y = 0.06 + Math.sin(t * 2.6) * 0.06;
      const outer = x > WRIST[0];
      (outer ? wingTip : wing).add(flatPlume, tones[i % tones.length], { at: outer ? [x - WRIST[0], y - WRIST[1], z] : [x, y, z], rot: [0, 0, t * 1.25], scale: [0.13, l, 0.15], finish: 'cloth', top: tip });
    }
  }

  const leg = new Kit()
    .add(limb([[0, 0.03, 0], [0.01, -0.12, -0.03], [0, -0.26, 0.02], [0, -0.42, 0]], [0.14, 0.13, 0.075, 0.045]), DARK, { top: BROWN })
    .add(ball(16, 10), SLATE, { at: [0, -0.16, -0.12], scale: [0.085, 0.1, 0.06], finish: 'metal' });
  plumage(leg, [{ y: 0.03, rx: 0.14, rz: 0.14, count: 9, length: 0.18, width: 0.12 }, { y: -0.09, rx: 0.125, rz: 0.13, count: 9, length: 0.19, width: 0.11 }], [DARK, BROWN, SLATE], { top: BROWN, seed: 8 });
  for (const a of [-0.45, 0, 0.45, Math.PI]) {
    leg.add(limb([[0, -0.4, 0], [Math.sin(a) * 0.09, -0.42, -Math.cos(a) * 0.09], [Math.sin(a) * 0.17, -0.455, -Math.cos(a) * 0.17]], [0.042, 0.038, 0.026], 8), '#a9773a');
    leg.add(cone(0.024, 0.08, 6), '#1c1a20', { at: [Math.sin(a) * 0.2, -0.462, -Math.cos(a) * 0.2], rot: [-Math.PI / 2, 0, -a], order: 'YXZ', finish: 'gloss' });
  }

  const arm = new Kit()
    .add(limb([[0, 0.03, 0], [0.05, -0.15, 0.02], [0, -0.36, 0]], [0.125, 0.1, 0.066]), DARK, { top: BROWN })
    .add(rod(0.1, 0.078, 0.17, 10), LEATHER, { at: [0.018, -0.26, 0.008], top: COPPER })
    .add(ring(0.095, 0.014), BRONZE, { at: [0.024, -0.19, 0.01], rot: [Math.PI / 2, 0, 0], finish: 'metal' })
    .add(ball(12, 8), '#4a3830', { at: [0, -0.39, 0], scale: 0.082 });
  plumage(arm, [{ y: 0.05, rx: 0.12, rz: 0.12, count: 9, length: 0.17, width: 0.11, flare: 0.3 }, { y: -0.05, rx: 0.12, rz: 0.115, count: 9, length: 0.16, width: 0.1, flare: 0.3 }], browns, { top: LIGHT, seed: 12 });
  for (const a of [-0.6, 0, 0.6]) arm.add(cone(0.017, 0.07, 6), '#1c1a20', { at: [Math.sin(a) * 0.06, -0.45, -0.045 * Math.cos(a) - 0.02], rot: [Math.PI, 0, 0], finish: 'gloss' });

  // Warhammer with glowing runes
  const weapon = new Kit()
    .add(rod(0.03, 0.034, 1.15), '#5b3b26', { at: [0, 0, -0.27], rot: [Math.PI / 2, 0, 0] })
    .add(rod(0.038, 0.038, 0.26), DARK_LEATHER, { at: [0, 0, 0.1], rot: [Math.PI / 2, 0, 0] })
    .add(ball(12, 8), BRONZE, { at: [0, 0, 0.32], scale: 0.05, finish: 'metal' })
    .add(box(), SLATE, { at: [0, 0, -0.82], scale: [0.21, 0.32, 0.21], finish: 'metal' })
    .add(rod(0.17, 0.14, 0.12, 8), '#6b7684', { at: [0, -0.21, -0.82], rot: [Math.PI, 0, 0], finish: 'metal' })
    .add(rod(0.17, 0.14, 0.12, 8), '#6b7684', { at: [0, 0.21, -0.82], finish: 'metal' })
    .add(box(), BRONZE, { at: [0, 0.11, -0.82], scale: [0.225, 0.04, 0.225], finish: 'metal' })
    .add(box(), BRONZE, { at: [0, -0.11, -0.82], scale: [0.225, 0.04, 0.225], finish: 'metal' })
    .add(cone(0.05, 0.14, 6), BRONZE, { at: [0, 0, -0.98], rot: [-Math.PI / 2, 0, 0], finish: 'metal' })
    .add(new THREE.OctahedronGeometry(1), color, { at: [0.105, 0, -0.82], scale: [0.02, 0.055, 0.04], finish: 'glow', mirror: true });

  return { size: 1.1, torso, head, headAt: [0, 1.46, -0.03], leg, legAt: [0.15, 0.48, 0], arm, armAt: [0.39, 1.08, -0.01], weapon, wing, wingTip, wingAt: [0.15, 1.1, 0.24], hold: WARHAMMER, lightning: [0, 0, -0.82],
    fit: { eyes: { x: 0.128, y: 0.01, z: -0.27, size: 0.09, turn: 0.28 }, hat: { y: 0.19, z: 0.02, size: 0.255 }, neck: { y: 1.27, r: 0.26, front: -0.4 } } };
}

// ---------------------------------------------------------------- Rang the goblin

// Where the tips of the slingshot are, from the hand that holds it.
const FORK = { x: 0.15, z: -0.36 };

function rang({ color }) {
  const SKIN = '#93bd7f', LIGHT = '#bddb9c', PINK = '#e8a08c', BLUSH = '#dba27c', COAT = '#7a5238', COAT_LIGHT = '#b0835a', SHIRT = '#d9c7a0', HAIR = '#dcc94c';
  const rags = [COAT, '#6e4931', '#865d40'];
  const torso = new Kit()
    .add(ball(), SHIRT, { at: [0, 0.76, -0.01], scale: [0.235, 0.29, 0.215], top: '#efe2c4' })
    .add(limb([[0, 0.96, 0.01], [0, 1.06, 0]], [0.12, 0.1]), SKIN)
    // Open coat, hanging in rags
    .add(shell(1.05, 0.45, 2.4), COAT, { at: [0, 0.8, 0.0], scale: [0.29, 0.29, 0.255], finish: 'cloth', top: COAT_LIGHT });
  plumage(torso, [{ y: 0.7, rx: 0.275, rz: 0.245, count: 13, length: 0.43, width: 0.18, flare: 0.17 }, { y: 0.74, rx: 0.285, rz: 0.25, count: 13, length: 0.3, width: 0.18, flare: 0.2 }], rags, { from: 0.5, to: Math.PI * 2 - 0.5, top: COAT_LIGHT, geometry: flatPlume, ragged: 0.12, seed: 21 });
  // Lapels, and a hood lying on the shoulders
  torso.add(flatPlume, COAT_LIGHT, { at: [0.12, 1.04, -0.2], rot: [0.12, -0.35, -0.12], scale: [0.16, 0.36, 0.2], finish: 'cloth', mirror: true });
  torso.add(ring(0.17, 0.07), COAT_LIGHT, { at: [0, 1.04, 0.0], rot: [Math.PI / 2 + 0.12, 0, 0], scale: [1.2, 1.05, 0.9] });
  torso.add(ball(18, 12), COAT, { at: [0, 0.98, 0.21], rot: [-0.3, 0, 0], scale: [0.2, 0.15, 0.11], top: COAT_LIGHT });
  torso.add(limb([[0, 0.96, 0.27], [0, 0.84, 0.33], [0.02, 0.72, 0.31]], [0.1, 0.06, 0.012], 10), COAT);
  // Patch in the player's colour, and a stitched one below
  torso.add(box(), color, { at: [-0.13, 0.76, 0.25], rot: [0.05, -0.45, 0.15], scale: [0.13, 0.12, 0.02] });
  torso.add(box(), SHIRT, { at: [0.12, 0.62, 0.27], rot: [0.12, 0.42, -0.2], scale: [0.11, 0.12, 0.02] });
  // Amulet: a red stone in a green frame
  torso.add(limb([[0.13, 1.02, -0.17], [0.07, 0.9, -0.25], [0, 0.83, -0.27]], [0.009, 0.009, 0.009], 6), BRASS, { finish: 'metal', mirror: true });
  torso.add(new THREE.TorusGeometry(0.052, 0.018, 8, 5), '#3f8f5c', { at: [0, 0.8, -0.265], rot: [0.1, 0, Math.PI / 10], finish: 'metal' });
  torso.add(new THREE.OctahedronGeometry(1), '#ff6a3c', { at: [0, 0.8, -0.27], scale: [0.038, 0.045, 0.025], finish: 'glow' });
  belt(torso, 0.57, 0.225, 0.97, '#7a3328');
  torso.add(ring(0.05, 0.016), BRASS, { at: [0, 0.57, -0.25], finish: 'metal' });
  torso.add(ball(12, 8), '#c8432f', { at: [0, 0.57, -0.25], scale: [0.04, 0.04, 0.02], finish: 'gloss' });
  torso.add(ball(18, 12), '#4a3030', { at: [0, 0.5, 0], scale: [0.225, 0.13, 0.205] });

  // A round, young face that narrows to the chin
  const head = new Kit()
    .add(ball(32, 24), SKIN, { at: [0, 0.03, 0], scale: [0.325, 0.29, 0.295], top: LIGHT })
    .add(ball(24, 16), SKIN, { at: [0, -0.115, -0.07], scale: [0.2, 0.14, 0.19] })
    .add(ball(16, 10), BLUSH, { at: [0.178, -0.082, -0.196], rot: [0.1, -0.72, 0], scale: [0.058, 0.04, 0.02], mirror: true })
    // Big cupped ears
    .add(limb([[0.24, 0.0, 0.02], [0.4, 0.06, 0.04], [0.57, 0.15, 0.07], [0.76, 0.2, 0.12]], [0.07, 0.13, 0.09, 0.005], 16), SKIN, { scale: [1, 1, 0.5], top: LIGHT, mirror: true })
    .add(limb([[0.31, 0.015, -0.055], [0.42, 0.06, -0.075], [0.56, 0.14, -0.03], [0.68, 0.175, 0.05]], [0.03, 0.09, 0.058, 0.005], 14), PINK, { scale: [1, 1, 0.5], mirror: true })
    .add(ring(0.036, 0.011), BRASS, { at: [-0.5, 0.03, 0.03], finish: 'metal' })
    // Button nose
    .add(ball(16, 12), '#d99a80', { at: [0, -0.045, -0.292], scale: [0.042, 0.034, 0.038], top: '#eab49a' })
    // A wide smile that curls up at the ends, with one small tooth
    .add(limb([[-0.135, -0.105, -0.232], [-0.075, -0.148, -0.258], [0, -0.162, -0.266], [0.075, -0.148, -0.258], [0.135, -0.105, -0.232]], [0.006, 0.011, 0.013, 0.011, 0.006], 8), '#5a2f2b')
    .add(cone(0.013, 0.03, 8), '#fff8e6', { at: [0.05, -0.146, -0.268] });
  // A soft mop of hair: a cap underneath, with tousled locks that sweep to one side
  head.add(ball(24, 16), '#c2ad3c', { at: [0, 0.075, 0.045], scale: [0.322, 0.28, 0.272], top: HAIR });
  const rand = random(33);
  for (let i = 0; i < 120; i++) {
    const u = i / 105;
    const a = i * 2.39996;
    const up = 1 - u * 1.05;
    const side = Math.sqrt(Math.max(0, 1 - up * up));
    const n = [Math.sin(a) * side, up, Math.cos(a) * side];
    if (n[2] < -0.62 || (up < 0.42 && n[2] < 0.15)) continue;
    const l = (0.12 + rand() * 0.05) * (0.8 + Math.max(0, up) * 0.6);
    const root = [n[0] * 0.31, 0.075 + n[1] * 0.265, 0.03 + n[2] * 0.265];
    // Out from the head, then over to the side and down.
    const point = (t, lift) => [root[0] + (n[0] * 0.75 + 0.5 * t) * l * t, root[1] + (n[1] * 0.8 + lift) * l * t, root[2] + (n[2] * 0.8 - 0.25 * t) * l * t];
    head.add(limb([root, point(0.6, 0.5), point(1.25, -0.05 + rand() * 0.35)], [0.05, 0.04, 0.003], 7), [HAIR, '#cdb840', '#e6d65e'][Math.floor(rand() * 3)], { top: '#f6ec98' });
  }
  // The fringe falls over his forehead.
  for (let i = 0; i < 9; i++) {
    const x = -0.2 + i * 0.047;
    const z = -Math.sqrt(0.29 ** 2 - x * x * 0.75);
    const l = 0.1 + (i % 3) * 0.025;
    head.add(limb([[x - 0.03, 0.31 - x * x * 1.6, z * 0.62], [x + 0.005, 0.285 - x * x * 1.6, z * 0.9], [x + 0.05, 0.27 - l - x * x, z * 0.99 - 0.005]], [0.05, 0.046, 0.003], 8), i % 2 ? HAIR : '#e6d65e', { top: '#f6ec98' });
  }
  // Raised, friendly eyebrows
  head.add(limb([[0.075, 0.168, -0.262], [0.13, 0.19, -0.243], [0.19, 0.17, -0.212]], [0.008, 0.015, 0.006], 8), '#b9a336', { mirror: true });
  eyes(head, { x: 0.12, y: 0.035, z: -0.21, size: 0.096, white: '#fbf8ee', iris: '#b8741c', pupil: [0.5, 0.54], turn: 0.27 });

  const leg = new Kit()
    .add(limb([[0, 0.02, 0], [0.02, -0.14, -0.02], [0, -0.3, 0]], [0.13, 0.12, 0.095]), '#4a3030', { top: '#5e4040' })
    .add(ring(0.085, 0.032), '#3b2626', { at: [0, -0.3, 0], rot: [Math.PI / 2, 0, 0] })
    .add(limb([[0, -0.3, 0], [0, -0.4, 0]], [0.06, 0.06]), SKIN)
    .add(ball(16, 10), SKIN, { at: [0, -0.41, -0.06], scale: [0.095, 0.062, 0.16], top: LIGHT });
  for (const [x, s] of [[-0.055, 0.036], [0, 0.04], [0.055, 0.044]]) leg.add(ball(12, 8), SKIN, { at: [x, -0.432, -0.2], scale: [s, s * 0.9, s * 1.2] });

  const arm = new Kit()
    .add(limb([[0, 0.02, 0], [0.04, -0.14, 0.02], [0, -0.28, 0]], [0.09, 0.1, 0.105]), COAT, { top: COAT_LIGHT })
    .add(limb([[0.01, -0.24, 0], [0, -0.37, 0]], [0.055, 0.05]), SKIN)
    .add(ball(12, 8), LIGHT, { at: [0, -0.4, 0], scale: 0.075 });
  plumage(arm, [{ y: -0.24, rx: 0.095, rz: 0.095, count: 8, length: 0.12, width: 0.09, flare: 0.2 }], rags, { geometry: flatPlume, ragged: 0.5, top: COAT_LIGHT });

  // Two bombs hang from his belt.
  for (const [x, z] of [[0.25, 0.1], [0.27, -0.08]]) torso.add(ball(14, 10), '#3a3644', { at: [x, 0.47, z], scale: 0.075, finish: 'gloss' }).add(rod(0.024, 0.03, 0.03, 8), BRASS, { at: [x, 0.55, z], finish: 'metal' });

  // Slingshot: a forked branch, bound with cord. The bands are drawn in pose().
  const weapon = new Kit()
    .add(limb([[0, 0, 0.2], [0.012, 0, 0.05], [0, 0, -0.12]], [0.04, 0.045, 0.05], 10), '#6b4630', { top: '#96683f' })
    .add(limb([[0, 0, -0.08], [0.09, 0.01, -0.18], [FORK.x, 0, FORK.z]], [0.048, 0.04, 0.03], 9), '#7a5236', { top: '#a87848', mirror: true })
    .add(ball(8, 6), '#a87848', { at: [FORK.x, 0, FORK.z], scale: 0.034, mirror: true })
    .add(ring(0.048, 0.018), color, { at: [0, 0, 0.0], scale: [1, 1, 2.4] })
    .add(ring(0.034, 0.013), DARK_LEATHER, { at: [FORK.x, 0, FORK.z + 0.05], scale: [1, 1, 1.8], mirror: true })
    .add(cone(0.02, 0.07, 6), BONE, { at: [0.055, 0, -0.12], rot: [0, 0, -Math.PI / 2], mirror: true });

  return { size: 0.97, torso, head, headAt: [0, 1.29, -0.04], leg, legAt: [0.13, 0.47, 0], arm, armAt: [0.28, 0.99, 0], weapon, hold: SLINGSHOT,
    fit: { eyes: { x: 0.12, y: 0.035, z: -0.21, size: 0.096, turn: 0.27 }, hat: { y: 0.24, z: 0.04, size: 0.335 }, neck: { y: 1.05, r: 0.21, front: -0.29 } } };
}

// ---------------------------------------------------------------- Muddletop the gnome

function muddletop({ color }) {
  const SKIN = '#e8ae8c', BLUSH = '#df8570', COAT = '#2f5f66', COAT_LIGHT = '#4a8a8c', BEARD = '#8a6b52', BEARD_LIGHT = '#bfa083', TEAL = '#2f7a72', GOLD = '#c79a3a', SILVER = '#d3dae2', CYAN = '#7ff0ff';
  const torso = new Kit()
    .add(lathe([[0.001, 1.0], [0.15, 0.98], [0.25, 0.86], [0.285, 0.7], [0.28, 0.58]]), COAT, { finish: 'cloth', top: COAT_LIGHT })
    .add(ball(18, 12), '#6b4a3a', { at: [0, 0.52, 0], scale: [0.25, 0.16, 0.23] });
  // Coat tails, open at the front
  plumage(torso, [{ y: 0.62, rx: 0.27, rz: 0.265, count: 9, length: 0.38, width: 0.27, flare: 0.2 }, { y: 0.62, rx: 0.265, rz: 0.26, count: 9, length: 0.37, width: 0.27, flare: 0.16 }], [COAT, '#35686e'], { from: 0.32, to: Math.PI * 2 - 0.32, geometry: flatPlume, top: COAT_LIGHT });
  // Leather collar, crossed straps with silver rings, wide belt and two satchels
  plumage(torso, [{ y: 1.0, rx: 0.17, rz: 0.16, count: 11, length: 0.18, width: 0.15, flare: 0.75 }], [LEATHER, '#7d5034'], { geometry: flatPlume, top: '#a06a42' });
  torso.add(ring(0.3, 0.03), LEATHER, { at: [0, 0.8, 0], rot: [Math.PI / 2, 0.7, 0], scale: [1, 0.93, 1.6] });
  torso.add(ring(0.045, 0.014), SILVER, { at: [-0.12, 0.9, -0.255], rot: [0.2, 0.3, 0], finish: 'metal' });
  torso.add(ring(0.04, 0.013), SILVER, { at: [0.13, 0.9, -0.25], rot: [0.2, -0.3, 0], finish: 'metal' });
  torso.add(rod(0.295, 0.295, 0.1, 28), LEATHER, { at: [0, 0.62, 0], top: '#8a5a38' });
  torso.add(ring(0.065, 0.02), SILVER, { at: [0, 0.62, -0.305], finish: 'metal' });
  pouch(torso, [0.23, 0.53, -0.21], 0.085, -0.75);
  pouch(torso, [-0.23, 0.53, -0.21], 0.085, 0.75);
  // On his back: a pack, a bedroll and rolled maps
  torso.add(box(), LEATHER, { at: [0, 0.76, 0.33], scale: [0.33, 0.32, 0.17], top: '#8a5a38' });
  torso.add(ball(18, 10), DARK_LEATHER, { at: [0, 0.89, 0.34], scale: [0.19, 0.08, 0.12] });
  torso.add(ring(0.032, 0.01), SILVER, { at: [0, 0.8, 0.43], finish: 'metal' });
  torso.add(rod(0.07, 0.07, 0.42, 16), '#7d8f4e', { at: [0, 0.57, 0.35], rot: [0, 0, Math.PI / 2] });
  torso.add(ring(0.072, 0.013), DARK_LEATHER, { at: [0.12, 0.57, 0.35], rot: [0, Math.PI / 2, 0], mirror: true });
  torso.add(rod(0.032, 0.032, 0.42, 10), BONE, { at: [0.12, 1.0, 0.33], rot: [0.1, 0, -0.3] });
  torso.add(rod(0.028, 0.028, 0.38, 10), '#d8c394', { at: [0.05, 0.98, 0.35], rot: [0.15, 0, -0.12] });

  const head = new Kit()
    .add(ball(28, 20), SKIN, { scale: [0.29, 0.255, 0.26] })
    .add(ball(14, 10), BLUSH, { at: [0.17, -0.055, -0.175], scale: [0.07, 0.052, 0.05], mirror: true })
    .add(ball(16, 12), BLUSH, { at: [0, -0.015, -0.275], scale: [0.066, 0.052, 0.06] })
    // Pointed ears
    .add(limb([[0.24, -0.01, 0.0], [0.36, 0.03, 0.02], [0.47, 0.055, 0.05], [0.57, 0.04, 0.09]], [0.05, 0.085, 0.05, 0.005], 12), SKIN, { scale: [1, 1, 0.6], mirror: true })
    .add(limb([[0.29, 0.0, -0.05], [0.37, 0.025, -0.055], [0.47, 0.05, -0.005]], [0.02, 0.055, 0.015], 10), BLUSH, { scale: [1, 1, 0.6], mirror: true })
    // Moustache and eyebrows
    .add(limb([[0, -0.07, -0.28], [0.09, -0.095, -0.28], [0.19, -0.13, -0.235], [0.26, -0.12, -0.19]], [0.035, 0.045, 0.032, 0.005], 10), BEARD_LIGHT, { mirror: true })
    .add(limb([[0.06, 0.115, -0.245], [0.13, 0.14, -0.225], [0.21, 0.1, -0.17]], [0.017, 0.024, 0.008], 8), BEARD, { mirror: true });
  // Beard in two layers of locks, and hair at the sides and back
  for (const [count, spread, length, radius, tone, out] of [[9, 0.36, 0.3, 0.062, BEARD, 0], [7, 0.34, 0.4, 0.06, BEARD_LIGHT, 0.02]]) {
    for (let i = 0; i < count; i++) {
      const k = i - (count - 1) / 2;
      const a = k * spread;
      const l = length * (1 - Math.abs(k) * 0.13);
      const x = Math.sin(a), z = Math.cos(a);
      const curl = i % 2 ? 0.02 : -0.02;
      head.add(limb([[x * 0.25, -0.09 + Math.abs(k) * 0.012, -z * (0.215 + out)], [x * 0.23 + curl, -0.1 - l * 0.5, -0.03 - z * (0.225 + out)], [x * 0.11, -0.1 - l, -0.02 - z * (0.225 + out)]], [radius, radius, 0.01], 9), tone, { top: BEARD_LIGHT });
    }
  }
  plumage(head, [{ y: 0.06, rx: 0.285, rz: 0.265, count: 11, length: 0.3, width: 0.14, flare: 0.05 }], [BEARD, '#7a5d47', BEARD_LIGHT], { from: 1.25, to: Math.PI * 2 - 1.25, top: BEARD_LIGHT });
  for (let i = -2; i <= 2; i++) head.add(feather, i % 2 ? BEARD : BEARD_LIGHT, { at: [i * 0.055, 0.2, -0.225], rot: [0.12, -i * 0.2, i * 0.25], order: 'YXZ', scale: [0.075, 0.12, 0.05], finish: 'cloth' });
  head.add(ring(0.032, 0.013), SILVER, { at: [0, -0.4, -0.27], rot: [Math.PI / 2, 0, 0], finish: 'metal' });
  // Floppy hat: gold on one side, teal on the other, with a striped tail that hangs to the side.
  const gold = new THREE.Color(GOLD), teal = new THREE.Color(TEAL), rust = new THREE.Color('#a8552c'), plum = new THREE.Color('#5a3344');
  const patch = (p, n, c) => {
    const side = Math.min(1, Math.max(0, (p.x + p.z * 0.25 - 0.01) * 12 + 0.5));
    c.copy(teal).lerp(gold, side).multiplyScalar(0.85 + n.y * 0.2);
    const along = Math.max(0, -p.x - 0.12);
    if (along > 0 && p.y > 0.3) c.lerp(Math.sin((along - p.y * 0.55) * 75) > 0 ? rust : plum, Math.min(1, along * 14));
  };
  const ownHat = new Kit(); // makes way for a hat from the shop
  ownHat.add(ring(0.262, 0.085), TEAL, { at: [0, 0.19, 0.01], rot: [Math.PI / 2 - 0.08, 0, 0], scale: [1.04, 1, 0.95], paint: patch });
  ownHat.add(limb([[0, 0.18, 0.01], [0.01, 0.36, 0.03], [-0.05, 0.53, 0.06], [-0.2, 0.64, 0.12], [-0.37, 0.58, 0.17], [-0.42, 0.42, 0.18]], [0.265, 0.235, 0.17, 0.12, 0.085, 0.05], 22), TEAL, { paint: patch });
  ownHat.add(ball(14, 10), '#b0306a', { at: [-0.425, 0.35, 0.18], scale: [0.06, 0.08, 0.06], finish: 'gloss' });
  // Silver brooch with a blue stone
  ownHat.add(ring(0.08, 0.018), SILVER, { at: [0, 0.23, -0.335], rot: [0.12, 0, 0], scale: [1, 1.12, 1], finish: 'metal' });
  ownHat.add(ball(14, 10), '#1d2c3a', { at: [0, 0.23, -0.325], scale: [0.072, 0.08, 0.02], finish: 'gloss' });
  ownHat.add(new THREE.OctahedronGeometry(1), CYAN, { at: [0, 0.23, -0.345], scale: [0.036, 0.055, 0.02], finish: 'glow' });
  eyes(head, { x: 0.115, y: 0.04, z: -0.195, size: 0.072, white: '#f6f3ea', iris: '#2f9fb8', pupil: [0.36, 0.38], lid: SKIN, lidOpen: 0.5, lidTilt: -0.1, turn: 0.25 });

  const leg = new Kit()
    .add(limb([[0, 0.02, 0], [0, -0.14, 0], [0, -0.3, 0]], [0.12, 0.11, 0.1]), '#4a332a', { top: '#5e4236' })
    .add(ring(0.098, 0.026), '#3a2720', { at: [0, -0.2, 0], rot: [Math.PI / 2, 0, 0] })
    .add(rod(0.112, 0.1, 0.15, 14), '#4d3426', { at: [0, -0.31, 0], top: LEATHER })
    .add(ball(18, 10), '#4d3426', { at: [0, -0.39, -0.06], scale: [0.115, 0.08, 0.18], top: LEATHER })
    .add(rod(0.115, 0.12, 0.03, 18), '#2e2019', { at: [0, -0.445, -0.055], scale: [1, 1, 1.55] });

  const arm = new Kit()
    .add(limb([[0, 0.02, 0], [0.04, -0.13, 0.02], [0, -0.28, 0]], [0.09, 0.095, 0.09]), COAT, { top: COAT_LIGHT })
    .add(rod(0.1, 0.112, 0.1, 14), LEATHER, { at: [0.005, -0.28, 0], top: '#8a5a38' })
    .add(ball(12, 8), SKIN, { at: [0, -0.38, 0], scale: 0.072 });

  // Twisted staff with a crystal. It is held in the middle.
  const twist = (phase) => Array.from({ length: 9 }, (_, i) => [Math.cos(i * 1.5 + phase) * 0.016, Math.sin(i * 1.5 + phase) * 0.016, 0.56 - i * 0.155]);
  const weapon = new Kit()
    .add(limb(twist(0), [0.022, 0.03, 0.03, 0.034], 8), '#5a3626')
    .add(limb(twist(Math.PI), [0.02, 0.028, 0.03, 0.034], 8), '#7a4c32')
    .add(limb(twist(1.6), [0.012, 0.018, 0.018, 0.02], 6), '#8fae3e');
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    weapon.add(limb([[Math.cos(a) * 0.03, Math.sin(a) * 0.03, -0.64], [Math.cos(a) * 0.085, Math.sin(a) * 0.085, -0.74], [Math.cos(a) * 0.065, Math.sin(a) * 0.065, -0.84]], [0.024, 0.022, 0.006], 7), '#7a4c32');
  }
  weapon.add(rod(0.055, 0.075, 0.12, 6), CYAN, { at: [0, 0, -0.8], rot: [-Math.PI / 2, 0, 0], finish: 'glow' });
  weapon.add(cone(0.075, 0.13, 6), '#d6fbff', { at: [0, 0, -0.925], rot: [-Math.PI / 2, 0, 0], finish: 'glow' });
  weapon.add(ring(0.036, 0.013), color, { at: [0, 0, -0.45], scale: [1, 1, 3] });

  // Map in the other hand
  const map = new Kit().add(box(), '#dcc48f', { scale: [0.3, 0.34, 0.012], top: '#f0e0b4' });
  for (const [x, y, w, h] of [[-0.06, 0.08, 0.1, 0.006], [-0.01, 0.03, 0.006, 0.1], [0.05, -0.02, 0.12, 0.006], [0.1, -0.07, 0.006, 0.1], [-0.05, -0.08, 0.006, 0.09], [-0.08, -0.04, 0.07, 0.006]]) {
    map.add(box(), '#7a5a34', { at: [x, y, 0], scale: [w, h, 0.016] });
  }
  map.add(ball(8, 6), '#c8432f', { at: [0.09, 0.09, 0], scale: [0.018, 0.018, 0.01] });

  return { size: 0.93, torso, head, headAt: [0, 1.2, -0.03], leg, legAt: [0.135, 0.46, 0], arm, armAt: [0.265, 0.91, 0], weapon, map, ownHat, hold: STAFF, dome: color,
    fit: { eyes: { x: 0.115, y: 0.04, z: -0.2, size: 0.076, turn: 0.25 }, hat: { y: 0.14, z: 0.01, size: 0.29 }, neck: { y: 0.96, r: 0.23, front: -0.36 } } };
}

// ---------------------------------------------------------------- Holding and swinging

// Where the right hand is, how the weapon points, and where the left hand goes.
// pitch: 0 points forward, 1.57 straight up. yaw: positive points to the hero's left.
// left: distance behind the right hand along the grip; negative is towards the head of the weapon.
// swings: the three swings of the combo, each from windup to strike.
const swipes = (y, reach, left) => [
  // From the right to the left, then back again
  { windup: { x: 0.32, y: y + 0.18, z: -0.18, pitch: 0.45, yaw: -1.75, left }, strike: { x: -0.08, y, z: -reach, pitch: -0.1, yaw: 1.35, left }, twist: 0.5 },
  { windup: { x: -0.18, y: y + 0.12, z: -0.26, pitch: 0.4, yaw: 1.75, left }, strike: { x: 0.24, y, z: -reach, pitch: -0.05, yaw: -1.35, left }, twist: -0.5 },
];
const LONGSWORD = {
  idle: { x: 0.17, y: 0.68, z: -0.33, pitch: 1.05, yaw: -0.4, left: 0.2 },
  swings: [...swipes(0.82, 0.48, 0.2), { windup: { x: 0.25, y: 0.95, z: -0.3, pitch: 0.2, yaw: -1.2, left: 0.2 }, strike: { x: 0.02, y: 0.85, z: -0.55, pitch: 0, yaw: 0.1, left: 0.2 }, spin: 1 }],
  dash: { x: 0.12, y: 0.8, z: -0.6, pitch: 0.12, yaw: 0, left: 0.2 },
};
const WARHAMMER = {
  idle: { x: 0.33, y: 0.84, z: -0.34, pitch: 2.05, yaw: -0.45, left: 0.24 },
  swings: [...swipes(0.84, 0.5, 0.24), { windup: { x: 0.08, y: 1.5, z: -0.05, pitch: 2.6, yaw: 0, left: 0.24 }, strike: { x: 0.02, y: 0.66, z: -0.6, pitch: -0.45, yaw: 0, left: 0.24 }, twist: 0 }],
  block: { x: 0.36, y: 0.8, z: -0.48, pitch: 0.42, yaw: 1.35, left: -0.6 },
  // Hangs under him, out of the way of the wings
  fly: { x: 0.1, y: 0.92, z: -0.42, pitch: -1.25, yaw: 0.05, left: 0.24 },
};
// Held upright in front, while the left hand pulls the pouch back.
const drawn = { x: 0.1, y: 0.86, z: -0.52, pitch: 1.5, yaw: 0 };
const SLINGSHOT = {
  idle: { x: 0.34, y: 0.72, z: -0.34, pitch: 1.25, yaw: -0.25 },
  swings: Array(3).fill({ windup: drawn, strike: { ...drawn, y: 0.9, pitch: 1.2 }, twist: -0.12 }),
};
// Points the crystal at the target with each spell.
const spell = (x, yaw) => ({ windup: { x: 0.34, y: 0.86, z: -0.05, pitch: 1.35, yaw: 0 }, strike: { x, y: 0.88, z: -0.52, pitch: 0.42, yaw }, twist: 0.25 });
const STAFF = {
  idle: { x: 0.44, y: 0.6, z: -0.22, pitch: 1.5, yaw: -0.2 },
  swings: [spell(0.2, 0.3), spell(0.3, -0.25), { windup: { x: 0.26, y: 1.2, z: -0.1, pitch: 1.7, yaw: 0 }, strike: { x: 0.14, y: 0.95, z: -0.55, pitch: 0.55, yaw: 0.1 }, twist: 0.3 }],
  block: { x: 0.3, y: 1.12, z: -0.3, pitch: 1.5, yaw: 0 },
};

const mix = (a, b, t) => a + (b - a) * t;
const ease = (from, to, dt, rate) => from + (to - from) * (1 - Math.exp(-rate * dt));
const smooth = (t) => { const x = Math.min(1, Math.max(0, t)); return x * x * (3 - 2 * x); };
const DOWN = new THREE.Vector3(0, -1, 0);
const UP = new THREE.Vector3(0, 1, 0);
const ARM_LENGTH = 0.39;

// Points an arm at a spot, stretching it a little if needed.
function reachFor(arm, target) {
  const d = target.clone().sub(arm.position);
  const length = d.length();
  arm.quaternion.setFromUnitVectors(DOWN, d.divideScalar(length));
  arm.scale.y = Math.min(1.45, Math.max(0.8, length / ARM_LENGTH));
}

function createDome(color) {
  const uniforms = { uTime: { value: 0 }, uPower: { value: 0 }, uFlash: { value: 0 }, uColor: { value: new THREE.Color(color) } };
  const material = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: `varying vec3 vNormal2; varying vec3 vView; varying vec3 vPos;
      void main() {
        vPos = position;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNormal2 = normalize(normalMatrix * normal);
        vView = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `uniform float uTime, uPower, uFlash; uniform vec3 uColor;
      varying vec3 vNormal2; varying vec3 vView; varying vec3 vPos;
      // Distance to the edge of a honeycomb cell.
      float comb(vec2 p) {
        const vec2 s = vec2(1.0, 1.7320508);
        vec2 a = mod(p, s) - s * 0.5;
        vec2 b = mod(p + s * 0.5, s) - s * 0.5;
        vec2 g = abs(dot(a, a) < dot(b, b) ? a : b);
        return 0.5 - max(dot(g, normalize(s)), g.x);
      }
      void main() {
        float rim = pow(1.0 - abs(dot(vNormal2, vView)), 2.2);
        vec2 uv = vec2(atan(vPos.x, vPos.z) * 3.1831, asin(clamp(vPos.y, -1.0, 1.0)) * 4.0);
        float lines = 1.0 - smoothstep(0.0, 0.07, comb(uv));
        float wave = 0.5 + 0.5 * sin(vPos.y * 9.0 - uTime * 5.0);
        float strength = rim * 0.85 + lines * (0.14 + 0.3 * wave) + 0.05 + uFlash * 0.8;
        gl_FragColor = vec4(mix(uColor, vec3(1.0), rim * 0.35 + uFlash * 0.6), strength * uPower);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 20, 0, Math.PI * 2, 0, Math.PI * 0.62), material);
  mesh.visible = false;
  return { mesh, uniforms };
}

// A few jagged bolts to flick between.
function createLightning() {
  const rand = random(77);
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  return Array.from({ length: 5 }, () => {
    const kit = new Kit();
    for (let b = 0; b < 3; b++) {
      const a = rand() * Math.PI * 2;
      let p = new THREE.Vector3(Math.cos(a) * 0.13, Math.sin(a) * 0.17, rand() * 0.16 - 0.08);
      const drift = p.clone().normalize();
      for (let i = 0; i < 5; i++) {
        const next = p.clone().addScaledVector(drift, 0.055).add(new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(0.13));
        const d = next.clone().sub(p);
        const middle = p.clone().add(next).multiplyScalar(0.5);
        const width = 0.013 * (1 - i / 6);
        kit.add(rod(width, width, d.length() * 1.1, 4), i < 2 ? '#f0dcff' : '#b06cff', { at: middle.toArray(), rot: pointing(...d.toArray()), finish: 'glow' });
        p = next;
      }
    }
    return kit.build({ glow: material });
  });
}

// The bands and pouch of the slingshot, stretched between the fork and wherever the pouch is.
function createBands() {
  const group = new THREE.Group();
  const band = new THREE.MeshStandardMaterial({ color: '#c9604a', roughness: 0.7 });
  const bands = [-1, 1].map(() => new THREE.Mesh(rod(0.013, 0.013, 1, 6), band));
  const pouch = new Kit().add(ball(12, 8), '#6b4329', { scale: [0.055, 0.045, 0.03] }).add(ball(10, 8), '#b9b2a4', { at: [0, 0, -0.03], scale: 0.036 }).build();
  group.add(...bands, pouch);
  const tip = new THREE.Vector3();
  return {
    group,
    stretch(weapon, to) {
      pouch.position.copy(to);
      bands.forEach((mesh, i) => {
        tip.set(i ? FORK.x : -FORK.x, 0, FORK.z).applyEuler(weapon.rotation).add(weapon.position);
        mesh.position.copy(tip).add(to).multiplyScalar(0.5);
        tip.sub(to);
        mesh.scale.y = Math.max(0.01, tip.length());
        mesh.quaternion.setFromUnitVectors(UP, tip.normalize());
      });
    },
  };
}

// The streak of light behind a dash.
function createStreak(color) {
  const material = new THREE.ShaderMaterial({
    uniforms: { uPower: { value: 0 }, uColor: { value: new THREE.Color(color) } },
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec2 vUv; uniform float uPower; uniform vec3 uColor;
      void main() {
        float across = abs(vUv.y - 0.5) * 2.0;
        float lines = 0.55 + 0.45 * sin(vUv.y * 46.0);
        float a = pow(1.0 - vUv.x, 1.6) * smoothstep(1.0, 0.3, across) * lines;
        gl_FragColor = vec4(mix(uColor, vec3(1.0, 0.9, 0.7), smoothstep(0.45, 0.0, across) * 0.7), a * uPower);
      }`,
  });
  const group = new THREE.Group();
  for (const turn of [0, Math.PI / 2, Math.PI / 4, -Math.PI / 4]) {
    // Runs from the hero backwards.
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 1.3).translate(2.1, 0, 0).rotateY(-Math.PI / 2).rotateZ(turn), material);
    plane.position.y = 0.8;
    plane.frustumCulled = false;
    group.add(plane);
  }
  group.visible = false;
  return { group, power: material.uniforms.uPower };
}

// The bright arc a weapon leaves behind. A swipe sweeps across, the finisher has its own shape.
function createTrail(color, index) {
  const group = new THREE.Group();
  const uniforms = { uHead: { value: 0 }, uPower: { value: 0 }, uColor: { value: new THREE.Color(color) }, uFlip: { value: 0 } };
  const material = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec2 place; varying vec2 vPlace;
      void main() { vPlace = place; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec2 vPlace; uniform float uHead, uPower, uFlip; uniform vec3 uColor;
      void main() {
        float along = mix(vPlace.x, 1.0 - vPlace.x, uFlip);
        float behind = uHead - along; // how long ago the weapon passed here
        float a = smoothstep(0.0, 0.05, behind) * smoothstep(0.75, 0.0, behind) * smoothstep(0.0, 0.35, vPlace.y) * smoothstep(1.0, 0.86, vPlace.y);
        gl_FragColor = vec4(mix(uColor, vec3(1.0), smoothstep(0.5, 0.95, vPlace.y) * 0.7), a * uPower);
      }`,
  });
  // A band around the hero from angle `from` to `to`, where 0 is ahead and positive is to the left.
  const band = (from, to, inner, outer) => {
    const positions = [], place = [], cells = [];
    const n = 36;
    for (let i = 0; i <= n; i++) {
      const a = from + ((to - from) * i) / n;
      for (const [k, r] of [[0, inner], [1, outer]]) {
        positions.push(-Math.sin(a) * r, 0, -Math.cos(a) * r);
        place.push(i / n, k);
      }
      if (i) cells.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute('place', new THREE.Float32BufferAttribute(place, 2));
    g.setIndex(cells);
    const mesh = new THREE.Mesh(g, material);
    mesh.position.y = 0.85;
    mesh.frustumCulled = false;
    group.add(mesh);
    return mesh;
  };
  const sweep = band(-1.6, 1.6, 0.75, 1.95);
  const finish = index === 0 ? band(0, Math.PI * 2, 0.8, 2.4) : band(-1.5, 1.2, 0.7, 2);
  // Sledge's finisher cuts downwards instead of across.
  if (index === 1) finish.rotation.z = Math.PI / 2;
  let fade = 0;
  return {
    group,
    /** t: 0 to 1 during the strike, more afterwards. */
    show(combo, t, dt) {
      if (t >= 0 && t < 1) {
        fade = 1;
        uniforms.uHead.value = t * 1.1;
        uniforms.uFlip.value = combo === 1 ? 1 : 0;
        sweep.visible = combo < 2;
        finish.visible = combo === 2;
        sweep.rotation.set(0.08, 0, combo ? -0.22 : 0.22);
      } else {
        fade = t < 0 ? 0 : Math.max(0, fade - dt * 7);
        uniforms.uHead.value += dt * 3;
      }
      uniforms.uPower.value = fade * 0.85;
      group.visible = fade > 0;
    },
  };
}

/** Builds hero number `index` and returns { root, pose(fighter, dt, time) }. */
export function createHero(index) {
  const hero = HEROES[index];
  const kits = hero.build(hero);
  const root = new THREE.Group();
  // Flips turn around the middle of the body, not the feet.
  const middle = new THREE.Group();
  middle.position.y = 0.8;
  middle.rotation.order = 'ZXY';
  middle.scale.setScalar(kits.size);
  middle.position.y *= kits.size;
  const body = new THREE.Group();
  middle.add(body);
  root.add(middle);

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
  const ownHat = kits.ownHat && joint(kits.ownHat, [0, 0, 0], head);
  const worn = new Map(); // slot -> { id, model }
  const armR = joint(kits.arm, kits.armAt);
  const armL = joint(kits.arm, kits.armAt, body, true);
  const weapon = joint(kits.weapon, [0, 0, 0]);
  weapon.rotation.order = 'YXZ';
  const map = kits.map && joint(kits.map, [0, 0, 0]);
  const tail = kits.tail && joint(kits.tail, kits.tailAt);
  // Each wing sits in a frame that is mirrored for the left side, so both take the same angles.
  const wings = kits.wing && [1, -1].map((side) => {
    const frame = new THREE.Group();
    frame.position.set(kits.wingAt[0] * side, kits.wingAt[1], kits.wingAt[2]);
    frame.scale.x = side;
    const arm = kits.wing.build();
    const tip = kits.wingTip.build();
    tip.position.set(...WRIST);
    arm.add(tip);
    frame.add(arm);
    body.add(frame);
    return { arm, tip };
  });
  const dome = kits.dome && createDome(kits.dome);
  if (dome) root.add(dome.mesh);
  const bolts = kits.lightning && createLightning();
  bolts?.forEach((bolt) => { bolt.position.set(...kits.lightning); weapon.add(bolt); });

  const trail = index < 2 ? createTrail(hero.color, index) : null; // the others shoot
  if (trail) root.add(trail.group);
  const streak = index === 0 ? createStreak(hero.color) : null;
  if (streak) root.add(streak.group);
  const bands = index === 2 ? createBands() : null;
  const bomb = index === 2 ? joint(bombKit(0.17), [0, 0, 0]) : null;
  if (bands) body.add(bands.group);
  const pouch = new THREE.Vector3(0, 0.9, -0.5);
  const { hold } = kits;
  const grip = { left: 0, ...hold.idle };
  const hand = new THREE.Vector3();
  const other = new THREE.Vector3();
  const goalHand = new THREE.Vector3();
  const goalPouch = new THREE.Vector3();
  let walk = 0;
  let stride = 0;
  let guard = 0;
  let air = 0;
  let flip = 0; // seconds left of the double-jump flip
  let airJumps = 1;
  let fly = 0;
  let level = 0; // 0 climbing, 1 gliding
  let bank = 0;
  let beat = 0; // where the wings are in their stroke
  let lastYaw = null;
  let lastAttack = -1;
  let from = null; // where the weapon was when the swing began
  let twist = 0;
  let drive = 0; // weight behind a swing: back, then forward
  let dash = 0;
  const axis = new THREE.Vector3();
  const FLIP = 0.45;

  return {
    root,
    /** wearing: slot -> item id, see cosmetics.js. */
    wear(wearing) {
      for (const slot of ['hat', 'face', 'neck']) {
        const id = wearing[slot];
        const old = worn.get(slot);
        if (old?.id === id) continue;
        if (old) {
          old.model.removeFromParent();
          old.model.traverse((o) => o.geometry?.dispose());
          worn.delete(slot);
        }
        const item = id && itemById(id);
        if (!item) continue;
        const model = item.build(kits.fit).build();
        (slot === 'neck' ? torso : head).add(model);
        worn.set(slot, { id, model });
      }
      if (ownHat) ownHat.visible = !worn.has('hat');
    },
    pose(f, dt, time) {
      const breathe = Math.sin(time * 2.2 + index * 1.7);
      walk += f.speed * dt * 1.9;
      stride = ease(stride, f.grounded ? Math.min(1, Math.abs(f.speed) / 5) : 0, dt, 14);
      guard = ease(guard, f.blocking ? 1 : 0, dt, 20);
      air = ease(air, f.grounded ? 0 : 1, dt, 14);
      const step = Math.sin(walk);

      if (f.airJumps < airJumps) flip = FLIP;
      airJumps = f.airJumps;
      flip = f.grounded ? 0 : Math.max(0, flip - dt);
      const turn = 1 - flip / FLIP;
      // Blinx flips, Sledge beats his wings.
      middle.rotation.set(0, 0, 0);
      if (flip > 0 && !wings) middle.rotation.x = -Math.PI * 2 * turn * turn * (3 - 2 * turn);

      // A roll tumbles over once, in the direction it goes.
      const rolling = f.dash > 0 && index >= 2;
      const curl = rolling ? Math.sin(Math.PI * Math.min(1, (f.dash / ROLL.time) * 1.15)) : 0;
      middle.position.y = 0.8 * kits.size * (1 - curl * 0.35);
      middle.scale.setScalar(kits.size * (1 - curl * 0.12));
      if (rolling) {
        const angle = Math.atan2(-f.dashX, -f.dashZ) - f.yaw;
        axis.set(-Math.cos(angle), 0, Math.sin(angle));
        middle.quaternion.setFromAxisAngle(axis, Math.PI * 2 * (1 - f.dash / ROLL.time));
      }
      dash = ease(dash, f.dash > 0 && !rolling ? 1 : 0, dt, f.dash > 0 ? 40 : 9);
      if (wings) {
        const swinging = f.attackTime >= 0;
        fly = ease(fly, f.gliding ? 1 : 0, dt, f.gliding ? 11 : 9);
        level = ease(level, smooth((9 - f.vy) / 10), dt, 6);
        // Leans into turns.
        const turning = lastYaw === null ? 0 : (f.yaw - lastYaw) / dt;
        lastYaw = f.yaw;
        bank = ease(bank, Math.max(-1, Math.min(1, turning / 2.8)) * 0.5 * fly, dt, 5);
        // Lies flat in the air like a bird, and straightens up to swing the hammer.
        middle.rotation.x = -fly * (0.55 + level * 0.6) * (1 - drive * drive * 0.5) * (swinging ? 0.6 : 1);
        middle.rotation.z = bank;
      }

      const tuck = (flip > 0 && !wings ? 0.9 : 0) + curl * 1.1;
      const spread = air * (1 - fly);
      legs[0].rotation.x = step * 0.8 * stride + spread * 0.6 + tuck + drive * 0.3 * (1 - stride);
      legs[1].rotation.x = -step * 0.8 * stride - spread * 0.4 + tuck * (rolling ? 1 : 2) - drive * 0.3 * (1 - stride);
      for (const leg of legs) leg.rotation.x -= fly * (0.12 + Math.sin(beat) * 0.06) + dash * 0.7; // trailing behind
      const bob = Math.abs(Math.cos(walk)) * 0.05 * stride;
      body.rotation.z = step * 0.04 * stride;
      torso.scale.y = 1 + breathe * 0.012;
      head.position.y = kits.headAt[1] + breathe * 0.012 - guard * 0.05;
      head.rotation.y = Math.sin(time * 0.7 + index * 2) * 0.12 * (1 - stride);
      head.rotation.z = -step * 0.03 * stride;
      if (wings) head.rotation.x = -middle.rotation.x * 0.8; // keeps looking ahead

      if (f.down > 0) {
        const t = Math.min(1, (f.stats.downTime - f.down) * 3.5);
        body.rotation.x = t * t * 1.5;
        body.position.set(0, -0.8 + t * 0.24, 0);
      } else {
        const lean = f.stun > 0 ? 0.35 : (-f.speed / 7) * 0.16 * (1 - fly) - drive * 0.2 - dash * 0.6 - curl * 0.5;
        body.rotation.x = ease(body.rotation.x, lean, dt, 16);
        body.position.set(0, -0.8 + bob, 0);
      }

      // Weapon: carried, lifted, brought down, or held up to block.
      let goal = f.blocking ? hold.block : dash > 0.4 ? hold.dash : fly > 0.3 ? hold.fly : hold.idle;
      if (f.attackTime >= 0) {
        // One flowing move: draw back, sweep through, and carry on a little past the end.
        const { windup, active, recover } = swingOf(f);
        const swing = hold.swings[f.combo];
        const turned = swing.twist ?? 0;
        if (f.attackTime < lastAttack || lastAttack < 0) from = { ...grip, twist, drive };
        const back = f.attackTime / windup;
        const through = (f.attackTime - windup) / active;
        if (through < 0) {
          const t = smooth(back);
          for (const key in swing.windup) grip[key] = mix(from[key], swing.windup[key], t);
          twist = mix(from.twist, -turned, t);
          drive = mix(from.drive, -0.5, t);
        } else {
          const t = smooth(through ** 0.85);
          const rest = Math.min(1, Math.max(0, (through - 1) * active / recover));
          const past = 0.09 * rest * (2 - rest);
          for (const key in swing.strike) {
            const carry = key === 'yaw' || key === 'pitch' ? past : 0;
            grip[key] = mix(swing.windup[key], swing.strike[key], t + carry);
          }
          twist = mix(-turned, turned, t + past);
          drive = mix(-0.5, 1, t) * (1 - rest * 0.3);
        }
        if (swing.spin && through >= 0 && through < 1) middle.rotation.y = Math.PI * 2 * smooth(through);
        trail?.show(f.combo, through < 0 || through >= 1 ? through : smooth(through ** 0.85), dt);
      } else {
        // Settles back without a hurry, unless there is something else to do.
        const rate = goal === hold.idle ? 8 : 16;
        for (const key in goal) grip[key] = ease(grip[key], goal[key], dt, rate);
        twist = ease(twist, 0, dt, 8);
        drive = ease(drive, 0, dt, 8);
        trail?.show(f.combo, Infinity, dt);
      }
      lastAttack = f.attackTime;
      // The whole body turns with the swing, the chest most of all.
      body.rotation.y = twist * 0.55;
      torso.rotation.y = twist * 0.45;
      const carried = goal === hold.idle ? 1 : 0;
      const kick = f.blockedFlash * 0.7;
      hand.set(grip.x, grip.y + breathe * 0.008 + bob * 0.5, grip.z + kick - step * 0.07 * stride * carried);
      weapon.position.copy(hand);
      weapon.rotation.set(grip.pitch + step * 0.05 * stride * carried, grip.yaw, 0);
      reachFor(armR, hand);

      if (bands) {
        const pulling = f.attackTime >= 0 && f.attackTime < swingOf(f).windup;
        const t = f.special / BOMB.throwTime;
        // At rest the pouch hangs behind the fork. Let go, and it snaps back there.
        goalPouch.set(0, -0.06, FORK.z + 0.02).applyEuler(weapon.rotation).add(hand);
        if (pulling) goalPouch.set(-0.08, 0.98, -0.1);
        pouch.lerp(goalPouch, 1 - Math.exp(-(pulling ? 24 : 60) * dt));
        bands.stretch(weapon, pouch);
        bomb.visible = t < 1;
        if (t < 2.5) {
          // Winds up over the shoulder, then lobs.
          if (t < 1) goalHand.set(-0.34, 1.42, 0.16);
          else goalHand.set(-0.2, 1.2, -0.5);
        } else if (pulling) goalHand.copy(pouch);
        else goalHand.set(-0.4, 0.62, -0.1 + step * 0.16 * stride);
        other.lerp(goalHand, 1 - Math.exp(-26 * dt));
        bomb.position.copy(other).y += 0.16;
      } else if (map) {
        // The free hand holds the map, and goes up when casting the dome.
        other.set(-0.4 + guard * 0.05, 0.6 + guard * 0.55, -0.2 + step * 0.1 * stride);
        map.position.set(other.x - 0.1, other.y - 0.02, other.z - 0.06);
        map.rotation.set(-0.2, -0.45, 0.2 + guard * 0.5);
      } else {
        // Second hand on the same weapon.
        other.set(0, 0, grip.left).applyEuler(weapon.rotation).add(hand);
      }
      reachFor(armL, other);

      if (tail) tail.rotation.set(air * 0.5, Math.sin(time * 1.8 + walk * 0.5) * (0.2 + stride * 0.15), 0);
      if (wings) {
        // Strong strokes while climbing, slow and shallow ones while gliding.
        beat = fly < 0.05 ? 0 : beat + dt * mix(17, 3.2, level);
        const depth = mix(0.85, 0.16, level);
        const up = Math.cos(beat);
        const falling = Math.sin(beat); // the tips trail behind the stroke
        // A plain jump half opens them, for balance.
        const hop = air * (1 - fly);
        for (const { arm, tip } of wings) {
          arm.rotation.set(0.12 * (1 - air), -0.55 + hop * 0.35 + fly * (0.38 - up * depth), -0.92 - breathe * 0.02 + hop * (0.75 + Math.sin(time * 9) * 0.12) + fly * 1.2);
          tip.rotation.set(0, -fly * falling * depth * 0.75, hop * 0.15 + fly * (0.2 - Math.max(0, -falling) * depth * 0.7));
          arm.scale.setScalar(1 + fly * 0.5 + hop * 0.15);
        }
        middle.position.y += fly * falling * depth * 0.1;
      }
      if (streak) {
        streak.group.visible = dash > 0.03;
        streak.power.value = dash * 0.9;
        streak.group.scale.z = 0.25 + 0.75 * Math.min(1, 1 - f.dash / DASH.time + 0.1);
      }
      if (dome) {
        const { mesh, uniforms } = dome;
        mesh.visible = guard > 0.02;
        mesh.scale.setScalar(0.3 + guard * 1.0);
        mesh.position.y = 0.52;
        uniforms.uTime.value = time;
        uniforms.uPower.value = guard;
        uniforms.uFlash.value = f.blockedFlash * 4;
      }
      if (bolts) {
        // Crackles now and then, and all the time while fighting.
        const busy = f.attackTime >= 0 || f.blocking || flip > 0;
        const tick = Math.floor(time * 16);
        const on = busy || tick % 23 < 7;
        bolts.forEach((bolt, i) => { bolt.visible = on && tick % bolts.length === i; });
      }
    },
  };
}
