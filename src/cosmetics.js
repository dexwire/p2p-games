// Things to wear from the shop. They belong to the player and fit every hero.
import * as THREE from '../vendor/three.module.js';
import { Kit, ball, cone, lathe, limb, ring, rod } from './kit.js';

const GOLD = '#e8b440';
const tilt = [Math.PI / 2, 0, 0];

// Hats are drawn for a head with a radius of 1, standing on y = 0.
const HATS = {
  party(kit) {
    const colors = ['#e2574c', '#f6d365', '#4bb3a7', '#f3ead2'];
    for (let i = 0; i < 6; i++) kit.add(rod(0.85 - (i + 1) * 0.135, 0.85 - i * 0.135, 0.36, 20), colors[i % 4], { at: [0, 0.14 + i * 0.34, 0] });
    kit.add(ball(12, 8), '#f3ead2', { at: [0, 2.2, 0], scale: 0.24 });
  },
  flowers(kit) {
    kit.add(ring(1.02, 0.1), '#5c8a3c', { rot: tilt });
    const petals = ['#f08aa8', '#fff4e0', '#f6c945', '#b79be8'];
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2, x = Math.sin(a), z = Math.cos(a);
      for (let p = 0; p < 5; p++) {
        const b = (p / 5) * Math.PI * 2;
        kit.add(ball(8, 6), petals[i % 4], { at: [x * 1.12 + Math.cos(b) * 0.17 * z, 0.08 + Math.sin(b) * 0.17, z * 1.12 - Math.cos(b) * 0.17 * x], scale: 0.13 });
      }
      kit.add(ball(8, 6), i % 4 === 2 ? '#c4703c' : GOLD, { at: [x * 1.22, 0.08, z * 1.22], scale: 0.1 });
    }
  },
  cowboy(kit) {
    const felt = '#a06a3c';
    kit.add(lathe([[0.9, 0], [1.3, -0.03], [1.62, 0.06], [1.85, 0.3]], 32), felt, { scale: [1, 1, 0.86], finish: 'cloth', top: '#c48c58' });
    kit.add(lathe([[1.02, 0], [0.98, 0.45], [0.86, 0.9], [0.6, 1.02], [0.25, 0.9], [0.001, 0.86]], 28), felt, { scale: [0.96, 1, 1], finish: 'cloth', top: '#c48c58' });
    kit.add(ring(1.01, 0.07), '#5a3320', { at: [0, 0.14, 0], rot: tilt, scale: [0.97, 1, 1.6] });
    kit.add(new THREE.OctahedronGeometry(1), GOLD, { at: [0, 0.16, -1.08], scale: [0.13, 0.16, 0.05], finish: 'metal' });
  },
  tophat(kit) {
    kit.add(rod(1.6, 1.6, 0.09, 36), '#2d2a3a', { at: [0, 0.03, 0], scale: [1, 1, 0.9] });
    kit.add(ring(1.58, 0.06), '#3d394d', { at: [0, 0.05, 0], rot: tilt, scale: [1, 0.9, 1] });
    kit.add(rod(1.04, 0.96, 1.55, 32), '#2d2a3a', { at: [0, 0.8, 0], top: '#4a4560' });
    kit.add(rod(1.0, 0.98, 0.26, 32), '#b0344a', { at: [0, 0.22, 0], scale: [1.02, 1, 1.02] });
  },
  crown(kit) {
    kit.add(rod(1.0, 0.96, 0.4, 28), GOLD, { at: [0, 0.16, 0], finish: 'metal' });
    for (const y of [-0.03, 0.36]) kit.add(ring(1.0, 0.06), '#f6d47a', { at: [0, y, 0], rot: tilt, finish: 'metal' });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2, x = Math.sin(a), z = Math.cos(a);
      kit.add(cone(0.27, 0.62, 5), GOLD, { at: [x * 0.96, 0.62, z * 0.96], finish: 'metal' });
      kit.add(ball(10, 8), '#f6d47a', { at: [x * 0.96, 0.97, z * 0.96], scale: 0.1, finish: 'metal' });
      kit.add(ball(10, 8), ['#d83a52', '#3f8fd8', '#4bb36a'][i % 3], { at: [x * 1.02, 0.16, z * 1.02], scale: 0.13, finish: 'gloss' });
    }
  },
};

function hat(name) {
  return (fit) => {
    const model = new Kit();
    HATS[name](model);
    const { y, z, size } = fit.hat;
    return new Kit().include(model, { at: [0, y, z], rot: [-0.1, 0, 0], scale: size });
  };
}

// Frames that follow the eyes of the hero.
function glasses(dark) {
  return ({ eyes: { x, y, z, size, turn } }) => {
    const kit = new Kit();
    const out = size * (dark ? 1.02 : 1.12);
    const at = [x + Math.sin(turn) * out, y, z - Math.cos(turn) * out];
    const rim = dark ? '#23222b' : GOLD;
    const r = size * 1.22;
    kit.add(ring(r, size * (dark ? 0.16 : 0.12)), rim, { at, rot: [0, -turn, 0], finish: dark ? 'gloss' : 'metal', mirror: true });
    if (dark) kit.add(ball(18, 12), '#2a2f45', { at, rot: [0, -turn, 0], scale: [r, r, size * 0.3], finish: 'gloss', top: '#5a6a9a', mirror: true });
    const inner = at[0] - r * Math.cos(turn), front = at[2] - r * Math.sin(turn);
    kit.add(limb([[-inner, y + size * 0.3, front], [0, y + size * 0.55, front - size * 0.35], [inner, y + size * 0.3, front]], [size * 0.13, size * 0.13, size * 0.13], 6), rim, { finish: dark ? 'gloss' : 'metal' });
    kit.add(limb([[at[0] + r * Math.cos(turn), y, at[2] + r * Math.sin(turn)], [x + size * 2, y + 0.01, z + 0.15], [x + size * 1.9, y, 0.06]], [size * 0.13, size * 0.12, size * 0.08], 6), rim, { finish: dark ? 'gloss' : 'metal', mirror: true });
    return kit;
  };
}

function bow({ neck: { y, front } }) {
  const kit = new Kit();
  const at = (x, up = 0) => [x, y + up, front];
  kit.add(cone(0.075, 0.13, 10), '#d8405a', { at: at(0.075), rot: [0, 0, Math.PI / 2], scale: [1, 1, 0.55], top: '#f07a8c', mirror: true });
  kit.add(ball(12, 8), '#b02c46', { at: at(0), scale: [0.032, 0.036, 0.034] });
  for (const up of [-0.025, 0.03]) kit.add(ball(8, 6), '#fff4e0', { at: [0.1, y + up, front - 0.034], scale: 0.012, mirror: true });
  return kit;
}

function scarf({ neck: { y, r, front } }) {
  const kit = new Kit();
  const stripe = ['#c43c4a', '#f3ead2'];
  for (let i = 0; i < 14; i++) kit.add(ring(r, 0.07, (Math.PI * 2) / 14 + 0.02), stripe[i % 2], { at: [0, y, 0], rot: [Math.PI / 2 + 0.12, 0, (i / 14) * Math.PI * 2], order: 'XYZ' });
  for (let i = 0; i < 6; i++) kit.add(ball(12, 8), stripe[i % 2], { at: [0.12 + i * 0.006, y - 0.05 - i * 0.055, front + 0.03 - i * 0.004], rot: [0.05, 0, 0.1], scale: [0.066, 0.036, 0.028] });
  return kit;
}

// slot: hat, face, neck or trail. One of each can be worn. Trails are drawn by effects.js.
export const ITEMS = [
  { id: 'party', slot: 'hat', icon: '🎉', price: 20, build: hat('party') },
  { id: 'flowers', slot: 'hat', icon: '🌸', price: 25, build: hat('flowers') },
  { id: 'cowboy', slot: 'hat', icon: '🤠', price: 40, build: hat('cowboy') },
  { id: 'tophat', slot: 'hat', icon: '🎩', price: 60, build: hat('tophat') },
  { id: 'crown', slot: 'hat', icon: '👑', price: 120, build: hat('crown') },
  { id: 'glasses', slot: 'face', icon: '👓', price: 20, build: glasses(false) },
  { id: 'shades', slot: 'face', icon: '🕶️', price: 35, build: glasses(true) },
  { id: 'bow', slot: 'neck', icon: '🎀', price: 15, build: bow },
  { id: 'scarf', slot: 'neck', icon: '🧣', price: 30, build: scarf },
  { id: 'leaves', slot: 'trail', icon: '🍂', price: 30 },
  { id: 'stars', slot: 'trail', icon: '✨', price: 50 },
  { id: 'hearts', slot: 'trail', icon: '💕', price: 50 },
  { id: 'rainbow', slot: 'trail', icon: '🌈', price: 80 },
];

export const itemById = (id) => ITEMS.find((item) => item.id === id);
/** For the goods on the shop's stall. */
export const hatKit = (name) => {
  const kit = new Kit();
  HATS[name](kit);
  return kit;
};
