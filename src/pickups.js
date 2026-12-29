// The things to gather for a quest: they float, turn and shine until a hero walks into them. The rules are in quests.js.
import * as THREE from '../vendor/three.module.js';
import { flat } from './post.js';
import { Kit, ball, boulder, box, cone, lathe, limb, plume, ring, rod } from './kit.js';

const MODELS = {
  mushroom: () => {
    const kit = new Kit()
      .add(limb([[0, -0.3, 0], [0.03, -0.1, 0], [0, 0.1, 0]], [0.13, 0.09, 0.1], 12), '#f6ead0')
      .add(new THREE.SphereGeometry(1, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), '#d8362c', { at: [0, 0.05, 0], scale: [0.34, 0.28, 0.34], top: '#ff7a5a' })
      .add(rod(0.33, 0.2, 0.05, 24), '#f3dfba', { at: [0, 0.04, 0] });
    for (let i = 0; i < 7; i++) kit.add(ball(10, 6), '#fff6e2', { at: [Math.cos(i * 2.4) * (0.1 + i * 0.027), 0.32 - i * 0.03, Math.sin(i * 2.4) * (0.1 + i * 0.027)], scale: 0.045 });
    return kit;
  },
  herb: () => {
    const kit = new Kit();
    for (let i = 0; i < 9; i++) kit.add(plume(0.3), '#2f8a4a', { at: [0, -0.12 + (i % 3) * 0.08, 0], rot: [2.2 + (i % 3) * 0.3, i * 0.7, 0], order: 'YXZ', scale: [0.2, 0.46, 0.4], top: '#b4f08a', finish: 'cloth' });
    return kit.add(ring(0.07, 0.03), '#d8492f', { at: [0, -0.14, 0], rot: [Math.PI / 2, 0, 0] }).add(ball(10, 8), '#ffffff', { at: [0, 0.3, 0], scale: 0.05, finish: 'glow' });
  },
  ember: () => {
    const kit = new Kit().add(new THREE.OctahedronGeometry(1), '#ff5a1c', { scale: [0.22, 0.32, 0.22], top: '#ffe27a', finish: 'glow' });
    for (let i = 0; i < 5; i++) kit.add(cone(0.09, 0.26, 5), '#3a2f30', { at: [Math.cos(i * 1.26) * 0.18, -0.16, Math.sin(i * 1.26) * 0.18], rot: [Math.sin(i * 1.26) * 0.5, 0, -Math.cos(i * 1.26) * 0.5], finish: 'stone' });
    return kit;
  },
  ring: () => new Kit()
    .add(ring(0.24, 0.055), '#e8b440', { finish: 'metal' })
    .add(cone(0.1, 0.09, 6), '#e8b440', { at: [0, 0.28, 0], rot: [Math.PI, 0, 0], finish: 'metal' })
    .add(new THREE.OctahedronGeometry(1), '#d83ab0', { at: [0, 0.39, 0], scale: [0.13, 0.12, 0.13], top: '#ffc4f0', finish: 'crystal' }),
};

// Flowers, stars and books for the owls
Object.assign(MODELS, {
  sunflower: () => {
    const kit = new Kit().add(limb([[0, -0.42, 0], [0.04, -0.15, 0], [0, 0.12, 0.02]], [0.035, 0.03, 0.03], 7), '#4f8a3a');
    for (let i = 0; i < 14; i++) kit.add(plume(0.15), '#e89a1c', { at: [0, 0.16, -0.02], rot: [0, 0, (i / 14) * Math.PI * 2], scale: [0.13, 0.33, 0.12], top: '#ffd83c', finish: 'cloth' });
    kit.add(ball(18, 10), '#5a3420', { at: [0, 0.16, -0.03], scale: [0.15, 0.15, 0.07], top: '#8a5a34' });
    for (const s of [-1, 1]) kit.add(plume(0.2), '#4f8a3a', { at: [0, -0.22, 0], rot: [0, 0, s * 2], scale: [0.16, 0.26, 0.2], top: '#8fc05a', finish: 'cloth' });
    return kit;
  },
  star: () => {
    const shape = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.16 : 0.34;
      shape[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
    }
    const g = new THREE.ExtrudeGeometry(shape, { depth: 0.06, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 3 }).translate(0, 0, -0.03);
    return new Kit().add(g, '#ffb82c', { top: '#fff0a0', finish: 'glow' });
  },
  book: () => {
    const kit = new Kit().add(box(), '#fbf0d4', { scale: [0.38, 0.52, 0.12] });
    for (const s of [-1, 1]) kit.add(box(), '#2f5fa8', { at: [0.01, 0, s * 0.08], scale: [0.45, 0.6, 0.035], top: '#5a8ad8' });
    kit.add(rod(0.09, 0.09, 0.6, 10), '#2f5fa8', { at: [-0.2, 0, 0], scale: [0.6, 1, 1], top: '#5a8ad8' });
    for (const s of [-1, 1]) {
      kit.add(ball(14, 10), '#e8b440', { at: [0.03, 0.04, s * 0.1], scale: [0.09, 0.11, 0.02], finish: 'metal' });
      for (const y of [-0.24, 0.24]) kit.add(box(), '#e8b440', { at: [0.01, y, s * 0.1], scale: [0.4, 0.025, 0.012], finish: 'metal' });
    }
    return kit.add(plume(0.02), '#d8492f', { at: [0.08, -0.26, 0], scale: [0.07, 0.2, 0.1], finish: 'cloth' });
  },
});

// From the desert, the mushroom caverns and the ice
Object.assign(MODELS, {
  blossom: () => {
    const kit = new Kit().add(ball(14, 10), '#4a8450', { at: [0, -0.28, 0], scale: [0.16, 0.14, 0.16], top: '#a0c878' });
    for (let ring = 0; ring < 2; ring++) for (let i = 0; i < 8; i++) kit.add(plume(0.4), '#d82f6a', { at: [0, -0.18 + ring * 0.05, 0], rot: [1.05 - ring * 0.5, ((i + ring * 0.5) / 8) * Math.PI * 2, 0], order: 'YXZ', scale: [0.17, 0.4 - ring * 0.04, 0.3], top: '#ffa0c4', finish: 'cloth' });
    return kit.add(ball(12, 8), '#ffd83c', { at: [0, 0, 0], scale: [0.09, 0.12, 0.09], finish: 'glow' });
  },
  snail: () => {
    const kit = new Kit().add(limb([[0, -0.26, 0.36], [0, -0.24, 0.1], [0, -0.22, -0.2], [0, 0, -0.36]], [0.04, 0.1, 0.1, 0.09], 12), '#d8b088', { top: '#f8e0c0' });
    // The shell: a coil that gets smaller towards the middle
    for (let i = 0; i < 22; i++) {
      const a = i * 0.52, r = 0.2 * 0.93 ** i;
      kit.add(ball(12, 8), i % 4 < 2 ? '#2f9a8a' : '#7ae0c0', { at: [0, 0.06 + Math.sin(a) * r, 0.06 + Math.cos(a) * r], scale: [0.15 * 0.97 ** i, 0.11 * 0.95 ** i, 0.11 * 0.95 ** i], finish: 'gloss' });
    }
    for (const s of [-1, 1]) kit.add(limb([[s * 0.04, 0.04, -0.38], [s * 0.09, 0.2, -0.44]], [0.02, 0.012], 6), '#d8b088').add(ball(10, 8), '#ffffff', { at: [s * 0.09, 0.22, -0.44], scale: 0.05 }).add(ball(8, 6), '#2b2a24', { at: [s * 0.09, 0.225, -0.48], scale: 0.026 });
    return kit;
  },
  fish: () => {
    const kit = new Kit().add(ball(20, 14), '#2f8ad0', { scale: [0.13, 0.21, 0.36], top: '#b8f0ff', finish: 'gloss' });
    for (const s of [-1, 1]) {
      kit.add(plume(0.1), '#f08a3c', { at: [0, 0, 0.28], rot: [Math.PI / 2 - s * 0.55, 0, 0], scale: [0.12, 0.34, 0.3], top: '#ffd08a', finish: 'cloth' });
      kit.add(plume(0.1), '#f08a3c', { at: [s * 0.11, -0.04, 0], rot: [0.9, 0, -s * 1.1], scale: [0.12, 0.2, 0.2], top: '#ffd08a', finish: 'cloth' });
      kit.add(ball(10, 8), '#ffffff', { at: [s * 0.1, 0.05, -0.2], scale: 0.055 }).add(ball(8, 6), '#1f2a3a', { at: [s * 0.135, 0.05, -0.215], scale: 0.032 });
    }
    return kit.add(plume(0.1), '#f08a3c', { at: [0, 0.12, 0.05], rot: [0.7, 0, 0], scale: [0.14, 0.28, 0.2], top: '#ffd08a', finish: 'cloth' });
  },
});

// For the townspeople and the goblins in the hills
Object.assign(MODELS, {
  jar: () => new Kit()
    .add(lathe([[0.001, -0.32], [0.13, -0.32], [0.26, -0.05], [0.2, 0.16], [0.1, 0.24], [0.15, 0.34]], 22), '#b8623a', { top: '#e8a068' })
    .add(ring(0.25, 0.03), '#f3ead2', { at: [0, -0.02, 0], rot: [Math.PI / 2, 0, 0] }).add(ring(0.2, 0.025), '#2f7a8a', { at: [0, 0.14, 0], rot: [Math.PI / 2, 0, 0] })
    .add(ring(0.1, 0.028), '#b8623a', { at: [0.22, 0.17, 0], mirror: true }),
  egg: () => {
    const kit = new Kit().add(ball(22, 16), '#7ac4ec', { scale: [0.24, 0.32, 0.24], top: '#f4fcff', finish: 'gloss' });
    for (let i = 0; i < 9; i++) kit.add(ball(8, 6), '#3f8ad0', { at: [Math.cos(i * 2.4) * 0.215, -0.14 + (i % 4) * 0.09, Math.sin(i * 2.4) * 0.215], scale: 0.035 });
    return kit;
  },
  butterfly: () => {
    const kit = new Kit().add(limb([[0, -0.2, 0], [0, 0, 0], [0, 0.18, 0]], [0.02, 0.045, 0.035], 8), '#3a2f4a');
    kit.add(plume(0.05), '#2f8ae0', { at: [0.02, 0.02, 0], rot: [0, 0, 2.2], scale: [0.36, 0.42, 0.2], top: '#8af0ff', finish: 'cloth', mirror: true }).add(plume(0.05), '#7a4ae0', { at: [0.02, 0, 0], rot: [0, 0, 0.8], scale: [0.28, 0.32, 0.2], top: '#e0a0ff', finish: 'cloth', mirror: true });
    return kit.add(ball(8, 6), '#fff6c0', { at: [0.24, 0.17, -0.02], scale: 0.045, finish: 'glow', mirror: true }).add(limb([[0.01, 0.18, 0], [0.09, 0.34, 0]], [0.01, 0.007], 5), '#3a2f4a', { mirror: true });
  },
  key: () => new Kit()
    .add(ring(0.14, 0.045), '#e8b440', { at: [0, 0.22, 0], finish: 'metal' }).add(rod(0.04, 0.04, 0.5, 10), '#e8b440', { at: [0, -0.16, 0], finish: 'metal' })
    .add(box(), '#e8b440', { at: [0.09, -0.34, 0], scale: [0.16, 0.07, 0.06], finish: 'metal' }).add(box(), '#e8b440', { at: [0.075, -0.22, 0], scale: [0.12, 0.06, 0.06], finish: 'metal' })
    .add(new THREE.OctahedronGeometry(1), '#c22a0c', { at: [0, 0.22, 0], scale: [0.08, 0.08, 0.05], top: '#ffb03c', finish: 'crystal' }),
  lizard: () => {
    const kit = new Kit().add(limb([[0, -0.1, -0.24], [0.02, -0.08, 0], [-0.04, -0.12, 0.2], [0.1, -0.16, 0.42], [0.22, -0.14, 0.5]], [0.08, 0.12, 0.08, 0.04, 0.01], 12), '#d8421c', { top: '#ffb03c', finish: 'gloss' });
    kit.add(ball(16, 10), '#d8421c', { at: [0, -0.04, -0.34], scale: [0.12, 0.09, 0.16], top: '#ffb03c', finish: 'gloss' }).add(ball(8, 6), '#2b1a14', { at: [0.08, 0.02, -0.38], scale: 0.03, mirror: true });
    for (const z of [-0.16, 0.12]) kit.add(limb([[0.06, -0.1, z], [0.2, -0.1, z - 0.03], [0.24, -0.25, z - 0.07]], [0.04, 0.03, 0.025], 7), '#b8321c', { mirror: true });
    for (let i = 0; i < 5; i++) kit.add(cone(0.035, 0.12, 5), '#ffe27a', { at: [0, 0.05 - i * 0.012, -0.22 + i * 0.09], finish: 'glow' });
    return kit;
  },
  apple: () => new Kit()
    .add(lathe([[0.001, -0.22], [0.1, -0.25], [0.24, -0.1], [0.27, 0.06], [0.18, 0.2], [0.06, 0.19], [0.001, 0.13]], 24), '#c4282c', { top: '#ff7a4a', finish: 'gloss' })
    .add(rod(0.015, 0.022, 0.18, 6), '#5b3f2b', { at: [0, 0.24, 0], rot: [0, 0, 0.2] }).add(plume(0.3), '#4f8a3a', { at: [0, 0.27, 0], rot: [0, 0, -1.9], scale: [0.13, 0.24, 0.2], top: '#a0d060', finish: 'cloth' }),
  honey: () => {
    const kit = new Kit().add(lathe([[0.001, -0.3], [0.2, -0.3], [0.25, -0.15], [0.25, 0.08], [0.17, 0.18]], 22), '#e8941c', { top: '#ffd05a', finish: 'gloss' }).add(rod(0.2, 0.2, 0.09, 20), '#f3ead2', { at: [0, 0.22, 0] }).add(ring(0.18, 0.025), '#b8323a', { at: [0, 0.16, 0], rot: [Math.PI / 2, 0, 0] });
    return kit.add(box(), '#fff6dc', { at: [0, -0.08, -0.245], scale: [0.24, 0.18, 0.03] }).add(ball(10, 8), '#f0b02c', { at: [0, -0.08, -0.265], scale: [0.07, 0.05, 0.02] });
  },
});

// From the swamp, its cave and the canyon
Object.assign(MODELS, {
  frog: () => new Kit()
    .add(ball(20, 14), '#4f9a3c', { at: [0, 0, 0.02], scale: [0.25, 0.19, 0.28], top: '#a8d85c' })
    .add(ball(16, 12), '#5fae44', { at: [0, 0.1, -0.2], scale: [0.21, 0.14, 0.17], top: '#b8e468' })
    .add(ball(12, 8), '#fbf4e2', { at: [0.11, 0.24, -0.22], scale: 0.075, mirror: true }).add(ball(10, 8), '#22301c', { at: [0.12, 0.25, -0.285], scale: 0.036, mirror: true })
    .add(limb([[-0.14, 0.06, -0.34], [0, 0.03, -0.38], [0.14, 0.06, -0.34]], [0.012, 0.016, 0.012], 5), '#2f5a24')
    .add(limb([[0.18, -0.02, 0.16], [0.36, 0.06, 0.02], [0.26, -0.17, -0.02], [0.4, -0.18, -0.16]], [0.09, 0.07, 0.04, 0.05], 8), '#4f9a3c', { top: '#a8d85c', mirror: true })
    .add(limb([[0.15, -0.04, -0.18], [0.21, -0.17, -0.26]], [0.05, 0.05], 7), '#4f9a3c', { mirror: true }),
  lily: () => {
    const kit = new Kit().add(rod(0.36, 0.34, 0.04, 26), '#4f8a3f', { at: [0, -0.16, 0], top: '#8fbf58' });
    for (let row = 0; row < 3; row++) for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + row * 0.4, out = 0.22 - row * 0.07;
      kit.add(ball(10, 8), ['#f08ab8', '#f8b8d4', '#fff0f6'][row], { at: [Math.cos(a) * out, -0.06 + row * 0.06, Math.sin(a) * out], rot: [0, -a, 0.6 + row * 0.35], order: 'YXZ', scale: [0.16, 0.03, 0.08] });
    }
    return kit.add(ball(12, 8), '#ffd04a', { at: [0, 0.07, 0], scale: 0.07, finish: 'glow' });
  },
  cactus: () => {
    const ribs = (p, n, c) => { c.multiplyScalar(0.84 + 0.22 * Math.sin(Math.atan2(n.z, n.x) * 9)); };
    return new Kit()
      .add(limb([[0, -0.2, 0], [0, 0.1, 0], [0, 0.36, 0]], [0.13, 0.15, 0.1], 14), '#3f8a48', { top: '#9ad070', paint: ribs })
      .add(limb([[0.1, 0.02, 0], [0.27, 0.05, 0], [0.28, 0.24, 0]], [0.06, 0.07, 0.05], 10), '#3f8a48', { top: '#9ad070', mirror: true })
      .add(ball(10, 8), '#ff5a8a', { at: [0, 0.46, 0], scale: [0.1, 0.07, 0.1] }).add(ball(10, 8), '#ffd04a', { at: [0, 0.51, 0], scale: 0.04 })
      .add(rod(0.2, 0.15, 0.2, 14), '#b85c34', { at: [0, -0.24, 0], top: '#dc9a5e' });
  },
  nugget: () => {
    const kit = new Kit().add(boulder(3, 1, 0.55), '#d8901c', { scale: [0.3, 0.25, 0.26], top: '#ffcc3c', finish: 'crystal' });
    for (let i = 0; i < 4; i++) kit.add(boulder(i + 9, 1, 0.5), '#d8901c', { at: [Math.cos(i * 1.7) * 0.24, -0.1 + i * 0.07, Math.sin(i * 1.7) * 0.22], scale: 0.11, top: '#ffcc3c', finish: 'crystal' });
    return kit;
  },
  lantern: () => new Kit()
    .add(rod(0.19, 0.22, 0.06, 12), '#4a4a54', { at: [0, -0.28, 0], finish: 'metal' }).add(rod(0.05, 0.2, 0.12, 12), '#4a4a54', { at: [0, 0.18, 0], finish: 'metal' })
    .add(ball(14, 10), '#ffb02c', { at: [0, -0.06, 0], scale: [0.15, 0.2, 0.15], top: '#fff4c4', finish: 'glow' })
    .add(rod(0.015, 0.015, 0.4, 5), '#4a4a54', { at: [0.17, -0.06, 0.05], finish: 'metal', mirror: true }).add(rod(0.015, 0.015, 0.4, 5), '#4a4a54', { at: [0.1, -0.06, -0.16], finish: 'metal', mirror: true })
    .add(ring(0.11, 0.018), '#e8b440', { at: [0, 0.32, 0], finish: 'metal' }),
  pearl: () => {
    // Half of a shell, open, with a pearl in it
    const kit = new Kit(), ribs = (p, n, c) => { c.multiplyScalar(0.82 + 0.25 * Math.abs(Math.sin(Math.atan2(p.x, p.z + 0.35) * 9))); };
    kit.add(new THREE.SphereGeometry(1, 28, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), '#8a6ab8', { at: [0, -0.06, 0], scale: [0.34, 0.16, 0.3], top: '#f0d8f8', finish: 'gloss', paint: ribs });
    kit.add(new THREE.SphereGeometry(1, 28, 10, 0, Math.PI * 2, 0, Math.PI / 2), '#8a6ab8', { at: [0, 0.12, 0.26], rot: [1.15, 0, 0], scale: [0.34, 0.16, 0.3], top: '#f0d8f8', finish: 'gloss', paint: ribs });
    kit.add(rod(0.3, 0.3, 0.03, 26), '#ffe4ee', { at: [0, -0.06, 0], scale: [1, 1, 0.88], finish: 'gloss' });
    return kit.add(ball(20, 14), '#fff4fa', { at: [0, 0.07, -0.04], scale: 0.14, top: '#ffffff', finish: 'glow' });
  },
  shell: () => {
    // A long shell that winds up to a point
    const kit = new Kit();
    for (let i = 0; i < 26; i++) {
      const t = i / 26, a = i * 0.62, r = 0.17 * (1 - t);
      kit.add(ball(12, 8), i % 4 < 2 ? '#e87a5a' : '#ffd8b0', { at: [Math.cos(a) * r, -0.2 + t * 0.58, Math.sin(a) * r], scale: [0.17 * (1 - t * 0.85), 0.1 * (1 - t * 0.6), 0.17 * (1 - t * 0.85)], finish: 'gloss' });
    }
    return kit.add(limb([[0.12, -0.04, -0.16], [0.1, -0.2, -0.24], [0, -0.34, -0.12]], [0.07, 0.1, 0.03], 10), '#ffb8a8', { top: '#fff0e4', finish: 'gloss' });
  },
  feather: () => {
    const kit = new Kit().add(limb([[0, -0.36, 0], [0.02, 0, 0], [0.08, 0.4, 0]], [0.022, 0.018, 0.006], 6), '#fbf4e2');
    for (const s of [-1, 1]) for (let i = 0; i < 7; i++) kit.add(ball(8, 6), i > 4 ? '#c4503a' : i % 2 ? '#3a9ab0' : '#4fb8c4', { at: [0.02 + i * 0.008 + s * (0.085 - i * 0.006), -0.12 + i * 0.08, 0], rot: [0, 0, -s * 0.75], scale: [0.045, 0.12, 0.014], top: i > 4 ? '#f0a060' : '#a8eef0' });
    return kit;
  },
});

export function createPickups(scene, land) {
  const halo = flat(new THREE.MeshBasicMaterial({ color: '#ffd760', transparent: true, opacity: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
  const disc = new THREE.RingGeometry(0.42, 0.55, 32).rotateX(-Math.PI / 2);
  const up = new THREE.Vector3(0, 1, 0);
  const slope = new THREE.Vector3();
  const shown = new Map(); // item -> model
  const spare = Object.fromEntries(Object.keys(MODELS).map((name) => [name, []]));
  const models = {}; // one of each. All that lie about share its shape.
  const modelOf = (thing) => (models[thing] ??= MODELS[thing]().build());
  function create(thing) {
    const root = new THREE.Group();
    const model = modelOf(thing).clone();
    const mark = new THREE.Mesh(disc, halo);
    root.add(model, mark);
    model.scale.setScalar(1.45);
    root.userData = { thing, model, mark };
    return root;
  }
  return {
    /** Builds the next model that is not there yet, so that it does not have to be done when someone takes a quest. Returns it with its ring, or null if there are none left. */
    prepare() {
      const thing = Object.keys(MODELS).find((name) => !models[name]);
      if (!thing) return null;
      const root = create(thing);
      spare[thing].push(root);
      return root;
    },
    update(quests, seconds) {
      const lying = new Map(quests.flatMap((q) => (q.state === 'active' && q.items ? q.items.map((item) => [item, q.thing]) : [])));
      for (const [item, root] of shown) {
        if (lying.has(item)) continue;
        scene.remove(root);
        spare[root.userData.thing].push(root);
        shown.delete(item);
      }
      for (const [item, thing] of lying) {
        if (!shown.has(item)) {
          const root = spare[thing].pop() ?? create(thing);
          root.position.set(item.x, item.y + 0.08, item.z);
          // The golden ring lies flat on the slope
          const under = land.under(item.x, item.y + 0.1, item.z);
          const h = (dx, dz) => land.height(item.x + dx, item.z + dz, under);
          slope.set(h(-0.5, 0) - h(0.5, 0), 1, h(0, -0.5) - h(0, 0.5)).normalize();
          root.userData.mark.quaternion.setFromUnitVectors(up, slope);
          scene.add(root);
          shown.set(item, root);
        }
        const { model } = shown.get(item).userData;
        model.position.y = 0.72 + Math.sin(seconds * 2.6 + item.x) * 0.1;
        model.rotation.y = seconds * 1.6 + item.z;
      }
    },
  };
}
