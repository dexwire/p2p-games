// The people of the village: how they look, move and what they say.
import * as THREE from '../vendor/three.module.js';
import { Kit, ball, box, cone, lathe, limb, plume, ring, rod } from './kit.js';

const WOOD = '#8a5a34', LEATHER = '#6b4329', BRASS = '#d9a441';
const HUMAN = '#e8b48f', TAN = '#c98d63', DEEP = '#8a5a3c', GREEN = '#93b87a', SCALY = '#c9684a';

// say: emoji only, so that children who can't read yet understand it too. Four fit in a bubble.
// hat: straw, cap, hood, bun, chef or none. ears: round, long or none. holds: what is in the right hand.
const PEOPLE = [
  // The oak forest is a sight to see
  { say: '👉 🌳 🌳 🍄', skin: HUMAN, robe: '#4f7a8a', trim: '#e6d3a4', hat: 'hood', beard: '#d8d2c8', holds: 'cane', size: 1 },
  // Sledge can block, and it makes the monster angry
  { say: '🦉 🛡️ 🗿 💢', skin: DEEP, robe: '#8a4a3a', trim: '#c9c0b0', hat: 'none', hair: '#2f221c', holds: 'hammer', apron: LEATHER, size: 1.08 },
  // Eat bread before the cold mountain
  { say: '🍞 😋 🏔️ 🥶', skin: TAN, robe: '#e0d2b8', trim: '#c4703c', hat: 'chef', holds: 'bread', apron: '#fbf4e2', size: 1.02 },
  // Sledge flies up on the second jump
  { say: '🦉 ⬆️ ⬆️ 🤩', skin: GREEN, robe: '#c9a03c', trim: '#6f4a8a', hat: 'none', hair: '#4a6b2e', ears: 'long', size: 0.72 },
  // Mind the carrots
  { say: '🥕 ❤️ 👣 🚫', skin: HUMAN, robe: '#6b8a3f', trim: '#a8743c', hat: 'straw', holds: 'fork', size: 1 },
  // Do not step in the lava
  { say: '🌋 🔥 👣 😱', skin: SCALY, robe: '#7a4a6a', trim: '#e8a84a', hat: 'none', ears: 'horns', size: 0.86 },
  // Monsters stay out, they do not like the bell
  { say: '🗿 🚫 🔔 😌', skin: TAN, robe: '#54699a', trim: '#d9d2c0', hat: 'cap', holds: 'cane', size: 1.05, beard: '#6b4a34' },
  // A fallen hero wakes up at a campfire
  { say: '💔 😴 🔥 😊', skin: HUMAN, robe: '#a8506a', trim: '#f0dcc0', hat: 'bun', hair: '#c9c4bc', size: 0.94 },
  // Muddletop has a magic bubble. Can I have one?
  { say: '🧙 🔮 😍 🙏', skin: DEEP, robe: '#3f9a8a', trim: '#f2c14e', hat: 'none', hair: '#3a241a', ears: 'round', size: 0.68 },
  // The tailor sells things to wear
  { say: '🎩 👑 🧣 💰', skin: HUMAN, robe: '#7a4f9a', trim: '#f2c14e', hat: 'cap', holds: 'none', apron: '#f3ead2', size: 1.03 },
];

function build(p) {
  const body = new Kit()
    .add(lathe([[0.001, 1.08], [0.13, 1.06], [0.22, 0.94], [0.235, 0.74], [0.25, 0.55], [0.33, 0.24]]), p.robe, { finish: 'cloth' })
    .add(ring(0.33, 0.024), p.trim, { at: [0, 0.25, 0], rot: [Math.PI / 2, 0, 0] })
    .add(ring(0.24, 0.032), LEATHER, { at: [0, 0.66, 0], rot: [Math.PI / 2, 0, 0], scale: [1, 1, 1.4] })
    .add(ring(0.14, 0.045), p.trim, { at: [0, 1.06, 0], rot: [Math.PI / 2, 0, 0] });
  if (p.apron) {
    body.add(plume(0.03), p.apron, { at: [0, 0.98, -0.215], rot: [0.07, 0, 0], scale: [0.34, 0.75, 0.2], finish: 'cloth' });
  }
  body.add(box(), LEATHER, { at: [-0.22, 0.56, -0.14], rot: [0, 0.8, 0], scale: [0.14, 0.15, 0.08] });

  const head = new Kit()
    .add(ball(24, 18), p.skin, { scale: [0.235, 0.225, 0.22] })
    .add(ball(10, 8), p.skin, { at: [0, -0.02, -0.225], scale: p.ears === 'horns' ? [0.1, 0.07, 0.15] : [0.045, 0.045, 0.05] })
    .add(ball(12, 8), '#e2917a', { at: [0.12, -0.05, -0.165], scale: [0.05, 0.035, 0.035], mirror: true })
    .add(ball(12, 10), '#f6f3ea', { at: [0.085, 0.035, -0.185], scale: [0.05, 0.056, 0.04], finish: 'gloss', mirror: true })
    .add(ball(10, 8), '#2b2320', { at: [0.085, 0.035, -0.218], scale: [0.026, 0.034, 0.016], finish: 'gloss', mirror: true })
    .add(limb([[0.045, 0.115, -0.2], [0.09, 0.13, -0.195], [0.14, 0.11, -0.17]], [0.012, 0.017, 0.008], 6), p.hair ?? p.beard ?? '#5a4030', { mirror: true })
    .add(limb([[-0.07, -0.095, -0.195], [0, -0.12, -0.21], [0.07, -0.095, -0.195]], [0.007, 0.011, 0.007], 6), '#6b352c');
  if (p.ears === 'long') head.add(limb([[0.18, 0, 0.02], [0.32, 0.07, 0.04], [0.47, 0.1, 0.09]], [0.05, 0.075, 0.005]), p.skin, { scale: [1, 1, 0.6], mirror: true });
  else if (p.ears === 'horns') head.add(limb([[0.1, 0.16, 0.03], [0.15, 0.28, 0.1], [0.13, 0.34, 0.22]], [0.045, 0.035, 0.006]), '#efe3c8', { mirror: true });
  else head.add(ball(10, 8), p.skin, { at: [0.23, 0, 0], scale: [0.035, 0.055, 0.04], mirror: true });
  if (p.hair && p.hat !== 'chef') {
    head.add(new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), p.hair, { at: [0, 0.03, 0.025], rot: [0.45, 0, 0], scale: [0.25, 0.235, 0.24] });
  }
  if (p.beard) {
    for (let i = -2; i <= 2; i++) head.add(limb([[i * 0.075, -0.08, -0.19 + Math.abs(i) * 0.025], [i * 0.065, -0.2, -0.22 + Math.abs(i) * 0.02], [i * 0.03, -0.33 + Math.abs(i) * 0.05, -0.2]], [0.05, 0.052, 0.01], 8), p.beard);
  }
  if (p.hat === 'straw') {
    head.add(lathe([[0.42, 0.1], [0.3, 0.13], [0.22, 0.14], [0.2, 0.26], [0.12, 0.33], [0.001, 0.34]]), '#e0bd6a', { finish: 'cloth', top: '#f3dc98' });
    head.add(ring(0.215, 0.022), p.trim, { at: [0, 0.165, 0], rot: [Math.PI / 2, 0, 0] });
  } else if (p.hat === 'cap') {
    head.add(ball(20, 12), p.robe, { at: [0.03, 0.17, 0], rot: [0, 0, -0.15], scale: [0.27, 0.1, 0.26] });
    head.add(limb([[0.1, 0.22, 0.05], [0.2, 0.36, 0.1], [0.33, 0.42, 0.18]], [0.02, 0.035, 0.004], 6), '#c4503c');
  } else if (p.hat === 'hood') {
    head.add(new THREE.SphereGeometry(1, 24, 14, Math.PI * 1.5 + 0.85, Math.PI * 2 - 1.7), p.robe, { at: [0, 0.02, 0.02], scale: [0.275, 0.275, 0.275], finish: 'cloth' });
    head.add(limb([[0, 0.22, 0.1], [0, 0.26, 0.26], [0, 0.14, 0.38]], [0.12, 0.08, 0.01], 9), p.robe);
  } else if (p.hat === 'bun') {
    head.add(ball(14, 10), p.hair, { at: [0, 0.25, 0.1], scale: 0.11 });
  } else if (p.hat === 'chef') {
    head.add(rod(0.2, 0.19, 0.14, 18), '#fbf4e2', { at: [0, 0.2, 0] });
    for (let i = 0; i < 6; i++) head.add(ball(12, 8), '#fffaf0', { at: [Math.cos(i * 1.05) * 0.12, 0.34, Math.sin(i * 1.05) * 0.12], scale: 0.13 });
  }

  const arm = new Kit()
    .add(limb([[0, 0, 0], [0.04, -0.17, -0.01], [0.01, -0.34, -0.03]], [0.075, 0.08, 0.085]), p.robe)
    .add(ring(0.075, 0.02), p.trim, { at: [0.01, -0.34, -0.03], rot: [Math.PI / 2, 0, 0] })
    .add(ball(12, 8), p.skin, { at: [0.01, -0.4, -0.03], scale: 0.062 });
  const held = new Kit();
  if (p.holds === 'cane') held.add(limb([[0, -0.52, 0], [0, 0.3, 0], [0, 0.44, -0.05], [0, 0.4, -0.15]], [0.022, 0.026, 0.026, 0.018], 7), WOOD);
  if (p.holds === 'hammer') held.add(rod(0.02, 0.02, 0.45), WOOD).add(box(), '#7e858f', { at: [0, 0.22, 0], scale: [0.1, 0.1, 0.22], finish: 'metal' });
  if (p.holds === 'bread') held.add(limb([[0, -0.1, -0.1], [0, 0.14, -0.04], [0, 0.4, 0]], [0.05, 0.075, 0.045], 9), '#c98a45', { top: '#eab672' });
  if (p.holds === 'fork') {
    held.add(rod(0.022, 0.022, 1.4), WOOD, { at: [0, 0.15, 0] });
    for (const x of [-0.09, 0, 0.09]) held.add(limb([[x * 0.3, 0.84, 0], [x, 0.92, 0], [x, 1.12, 0]], [0.014, 0.014, 0.006], 5), '#7e858f', { finish: 'metal' });
  }
  const leg = new Kit()
    .add(rod(0.075, 0.075, 0.3, 10), '#4a3a30', { at: [0, -0.12, 0] })
    .add(ball(14, 8), LEATHER, { at: [0, -0.24, -0.05], scale: [0.09, 0.065, 0.15] });
  if (p.hat === 'hood') body.add(ball(8, 6), BRASS, { at: [0, 1.0, -0.17], scale: 0.035, finish: 'metal' });
  return { body, head, arm, held, leg };
}

/** The camera layer of bubbles and signs, so that a view can leave them out. */
export const SPEECH = 5;

// Speech bubble on a small canvas. It turns to face every camera by itself.
function createBubble() {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, toneMapped: false, fog: false }));
  sprite.center.set(0.5, 0);
  sprite.layers.set(SPEECH);
  let shown = null;
  const say = (emoji) => {
    if (emoji === shown) return;
    shown = emoji;
    drawBubble(ctx, emoji);
    map.needsUpdate = true;
  };
  return { sprite, say };
}

function drawBubble(ctx, emoji) {
  ctx.clearRect(0, 0, 640, 256);
  ctx.fillStyle = '#fbf4e2';
  ctx.beginPath();
  ctx.roundRect(8, 56, 624, 170, 60);
  ctx.moveTo(285, 226);
  ctx.lineTo(320, 254);
  ctx.lineTo(355, 226);
  ctx.fill();
  ctx.fillStyle = '#2b2a24';
  ctx.font = '104px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const signs = emoji.split(' ');
  signs.forEach((sign, i) => ctx.fillText(sign, 320 + (i - (signs.length - 1) / 2) * 142, 146));
}

export function createVillager(index) {
  const person = PEOPLE[index % PEOPLE.length];
  const kits = build(person);
  const root = new THREE.Group();
  const figure = new THREE.Group();
  figure.scale.setScalar(person.size);
  root.add(figure);
  const joint = (kit, x, y, z, mirrored = false) => {
    const group = new THREE.Group();
    group.position.set(mirrored ? -x : x, y, z);
    const model = kit.build();
    if (mirrored) model.scale.x = -1;
    group.add(model);
    figure.add(group);
    return group;
  };
  const body = joint(kits.body, 0, 0, 0);
  const head = joint(kits.head, 0, 1.27, 0);
  const armR = joint(kits.arm, 0.23, 0.98, 0);
  const armL = joint(kits.arm, 0.23, 0.98, 0, true);
  const legs = [joint(kits.leg, 0.1, 0.3, 0), joint(kits.leg, 0.1, 0.3, 0, true)];
  const held = kits.held.build();
  held.position.set(0.01, -0.4, -0.05);
  armR.add(held);
  const { sprite: bubble, say } = createBubble();
  say(person.say);
  bubble.position.y = 1.75 * person.size + 0.25;
  root.add(bubble);

  let walk = 0;
  let talk = 0;
  return {
    root,
    /** words: up to four emoji, or null for the usual words. */
    say: (words) => say(words ?? person.say),
    pose(f, dt, time) {
      const t = time + index * 1.3;
      walk += f.speed * dt * 4.2;
      const step = f.speed ? Math.sin(walk) : 0;
      talk += ((f.talking ? 1 : 0) - talk) * (1 - Math.exp(-9 * dt));
      legs[0].rotation.x = step * 0.5;
      legs[1].rotation.x = -step * 0.5;
      body.rotation.z = step * 0.04;
      figure.position.y = Math.abs(step) * 0.03;
      head.position.y = 1.27 + Math.sin(t * 2) * 0.008;
      head.rotation.set(Math.sin(t * 7) * 0.05 * talk, Math.sin(t * 0.6) * 0.3 * (1 - talk), Math.sin(t * 3) * 0.06 * talk);
      armR.rotation.set(0.35 - step * 0.4, 0, 0.12);
      // Waves the free hand while talking.
      armL.rotation.set(step * 0.4 + 0.1, 0, -0.12 - talk * (2.3 + Math.sin(t * 9) * 0.3));
      bubble.visible = talk > 0.03;
      bubble.scale.set(3.1 * talk, 1.24 * talk, 1);
    },
  };
}
