// The people of the goblin village, the kobold colony, the gnomes' oak and the owls' island: how they look, move and what they say.
import * as THREE from '../vendor/three.module.js';
import { sculpt } from './heroes.js';
import { Kit, box, limb, rod } from './kit.js';
import { FOLK_POSES } from './poses.js';
import { createRig } from './rig.js';
import { GRAIN } from './sculpt.js';

const WOOD = '#8a5a34';

// say: emoji only, so that children who can't read yet understand it too. Four fit in a bubble.
// They stand in the order of the villagers in land.js. folk: which hero they are related to.
// cloth, leather, hair, skin: dyes. Without one, the colour stays as sculpted. wears: goods from the shop.
// feathers: for owls, all their feathers. hair is then the colour of the body below.
const KOBOLD = 0, OWL = 1, GOBLIN = 2, GNOME = 3;
const SNOWY = { BROWN: '#d8d4cc', LIGHT: '#ffffff', DARK: '#8a8f9a', COPPER: '#f0ece2', SLATE: '#b4bcc8', browns: ['#d8d4cc', '#efece4', '#c2c4ca'], coppers: ['#ffffff', '#e8e4da', '#cfd4dc'] };
const BARN = { BROWN: '#c08a4a', LIGHT: '#f4dca8', DARK: '#7a5230', COPPER: '#fbf0d8', SLATE: '#9a8468', browns: ['#c08a4a', '#d8a45c', '#a87440'], coppers: ['#fbf0d8', '#f0dcb4', '#fff8e8'] };
const STORM = { BROWN: '#5f6f88', LIGHT: '#b8c8dc', DARK: '#323c50', COPPER: '#8a9cb4', SLATE: '#3f4a60', browns: ['#5f6f88', '#6f8098', '#4c5a72'], coppers: ['#9cb0c8', '#8294ac', '#b8c8dc'] };
const RUST = { BROWN: '#9a4f34', LIGHT: '#e8a878', DARK: '#54281c', COPPER: '#d8885a', SLATE: '#6a4a44', browns: ['#9a4f34', '#b0623f', '#843f2a'], coppers: ['#e0986a', '#d8885a', '#f0b48a'] };
const PEOPLE = [
  // The oak forest is a sight to see
  { say: '👉 🌳 🌳 🍄', folk: GOBLIN, cloth: '#4f7a8a', hair: '#e8e4da', skin: '#8fb878', holds: 'cane', size: 0.8 },
  // Sledge calls down lightning, and the monsters see stars
  { say: '🦉 ⚡ 🗿 💫', folk: GOBLIN, cloth: '#a3473a', hair: '#3a2a22', holds: 'hammer', size: 0.92 },
  // Eat bread before the cold mountain
  { say: '🍞 😋 🏔️ 🥶', folk: GOBLIN, cloth: '#d8c49a', hair: '#c46a34', skin: '#b8d08a', holds: 'bread', size: 0.86, wears: { neck: 'bow' } },
  // Sledge flies up on the second jump
  { say: '🦉 ⬆️ ⬆️ 🤩', folk: GOBLIN, cloth: '#d0a03c', hair: '#5a8a3a', size: 0.56 },
  // Mind the carrots
  { say: '🥕 ❤️ 👣 🚫', folk: GOBLIN, cloth: '#6b8a3f', skin: '#9ac48a', holds: 'fork', size: 0.8, wears: { hat: 'cowboy' } },
  // Do not step in the lava
  { say: '🌋 🔥 👣 😱', folk: GOBLIN, cloth: '#8a4a7a', hair: '#e0582c', skin: '#a8b870', size: 0.74, wears: { face: 'glasses' } },
  // Monsters stay out, they do not like the bell
  { say: '🗿 🚫 🔔 😌', folk: GOBLIN, cloth: '#54699a', hair: '#8a8f98', skin: '#7fa88a', holds: 'cane', size: 0.88, wears: { neck: 'scarf' } },
  // A fallen hero wakes up at a campfire
  { say: '💔 😴 🔥 😊', folk: GOBLIN, cloth: '#c4566a', hair: '#f0e8d8', size: 0.76, wears: { hat: 'flowers' } },
  // Muddletop's magic bubble goes off with a bang
  { say: '🧙 🔮 💥 🤩', folk: GOBLIN, cloth: '#3f9a8a', hair: '#7a4a9a', skin: '#b4d69a', size: 0.52, wears: { hat: 'party' } },
  // The tailor sells things to wear
  { say: '🎩 👑 🧣 💰', folk: GOBLIN, cloth: '#7a4f9a', hair: '#2f2a3a', size: 0.84, wears: { hat: 'tophat' } },
  // Kobolds: monsters of crystal live next door
  { say: '👉 💎 🗿 😱', folk: KOBOLD, cloth: '#e0a03a', leather: '#5a4a6a', skin: '#e08a4a', holds: 'cane', size: 0.88 },
  // The smith makes swords by the fire
  { say: '🔥 🔨 🗡️ 😎', folk: KOBOLD, cloth: '#3a3f4a', leather: '#4a3a34', skin: '#a84a4a', holds: 'hammer', size: 0.94 },
  // Do not touch the treasure, it is ours
  { say: '👑 💰 ✋ 😠', folk: KOBOLD, cloth: '#4a8a9a', skin: '#6a9a8a', size: 0.72, wears: { hat: 'crown' } },
  // Blinx dashes and spins with fire, and we love them for it
  { say: '🐉 💨 🔥 😍', folk: KOBOLD, cloth: '#c4465a', skin: '#c8a04a', size: 0.52 },
  // Gnomes: come up, the stairs go round the tree
  { say: '👋 🌳 ⬆️ 😊', folk: GNOME, cloth: '#8a3f3a', hair: '#f2ede2', holds: 'cane', size: 0.76 },
  // We live on mushrooms and tea
  { say: '🍄 🍵 😋 🏠', folk: GNOME, cloth: '#5a7a3a', hair: '#c4703a', holds: 'bread', size: 0.7 },
  // You can see everything from up here
  { say: '🔭 🏔️ 🌋 🤩', folk: GNOME, cloth: '#4a5a9a', hair: '#5a4034', size: 0.66, wears: { face: 'glasses' } },
  // Owls: the open field below is full of flowers
  { say: '☁️ 🌻 😍 ❤️', folk: OWL, cloth: '#5a7fb0', hair: '#e4e0d8', feathers: SNOWY, holds: 'cane', size: 0.86 },
  // We count the stars at night
  { say: '🌙 ⭐ 🔭 🤩', folk: OWL, cloth: '#4a3f7a', hair: '#66768e', feathers: STORM, size: 0.8, wears: { face: 'glasses' } },
  // Reading makes you wise
  { say: '🦉 📘 🤓 ❤️', folk: OWL, cloth: '#7a3f3a', hair: '#c89452', feathers: BARN, size: 0.76, wears: { neck: 'scarf' } },
  // Up with the whirlwind or the balloon, down with a jump
  { say: '🌪️ 🎈 ⬆️ 😄', folk: OWL, cloth: '#3f7a6a', hair: '#a0553a', feathers: RUST, size: 0.72 },
  // Shh, the eggs are asleep
  { say: '🥚 😴 🤫 ❤️', folk: OWL, cloth: '#c4566a', hair: '#dcb070', feathers: BARN, size: 0.48, wears: { neck: 'bow' } },
];

function item(name) {
  const kit = new Kit();
  // Held like a weapon: -Z is the far end.
  if (name === 'cane') kit.add(limb([[0, 0, 0.55], [0, 0, -0.25], [0, 0.02, -0.36], [0, -0.06, -0.44]], [0.022, 0.026, 0.028, 0.02], 8), WOOD, { top: '#b88a5a' });
  if (name === 'hammer') kit.add(rod(0.02, 0.022, 0.46), WOOD, { at: [0, 0, -0.12], rot: [Math.PI / 2, 0, 0] }).add(box(), '#7e858f', { at: [0, 0, -0.34], scale: [0.1, 0.22, 0.1], finish: 'metal' });
  if (name === 'bread') kit.add(limb([[0, 0, 0.22], [0, 0.02, -0.05], [0, 0, -0.34]], [0.045, 0.07, 0.04], 10), '#c98a45', { top: '#eab672' });
  if (name === 'fork') {
    kit.add(rod(0.02, 0.02, 1.15), WOOD, { at: [0, 0, 0.02], rot: [Math.PI / 2, 0, 0] });
    for (const x of [-0.09, 0, 0.09]) kit.add(limb([[x * 0.3, 0, -0.54], [x, 0, -0.62], [x, 0, -0.82]], [0.014, 0.014, 0.006], 5), '#7e858f', { finish: 'metal' });
  }
  return kit;
}
const ENDS = { cane: [0.4, 0.55], fork: [0.82, 0.58] };

/** Colours the clothes, hair or skin of a sculpted body anew. Light and dark places stay lighter and darker. */
function dye(geometry, dyes) {
  const g = new THREE.BufferGeometry();
  for (const [name, attribute] of Object.entries(geometry.attributes)) g.setAttribute(name, attribute); // shared
  g.setIndex(geometry.index);
  const from = geometry.attributes.color.array, grain = geometry.attributes.grain.array;
  const colors = from.slice();
  for (const [name, color] of Object.entries(dyes)) {
    const kind = GRAIN[name], to = new THREE.Color(color);
    const light = (i) => from[i * 3] * 0.3 + from[i * 3 + 1] * 0.6 + from[i * 3 + 2] * 0.1;
    let sum = 0, n = 0;
    for (let i = 0; i < grain.length; i++) if (grain[i] === kind) { sum += light(i); n++; }
    const middle = sum / n;
    for (let i = 0; i < grain.length; i++) {
      if (grain[i] !== kind) continue;
      const l = light(i) / middle;
      if (name === 'cloth' && l > 3.2) continue; // linen stays white
      const k = 0.35 + 0.65 * Math.min(2, l);
      colors[i * 3] = Math.min(1, to.r * k); colors[i * 3 + 1] = Math.min(1, to.g * k); colors[i * 3 + 2] = Math.min(1, to.b * k);
    }
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}

/** The camera layer of bubbles and signs, so that a view can leave them out. */
export const SPEECH = 5;

// Speech bubble on a small canvas. It turns to face every camera by itself.
export function createBubble(layer = SPEECH) {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, toneMapped: false, fog: false }));
  sprite.center.set(0.5, 0);
  sprite.layers.set(layer);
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
  const signs = emoji.split(' ');
  const wide = Math.min(624, 142 * signs.length + 56);
  ctx.roundRect(320 - wide / 2, 56, wide, 170, 60);
  ctx.moveTo(285, 226);
  ctx.lineTo(320, 254);
  ctx.lineTo(355, 226);
  ctx.fill();
  ctx.fillStyle = '#2b2a24';
  ctx.font = '104px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  signs.forEach((sign, i) => ctx.fillText(sign, 320 + (i - (signs.length - 1) / 2) * 142, 146));
}

export function createVillager(index) {
  const person = PEOPLE[index % PEOPLE.length];
  const { cloth, leather, hair, skin, folk, size } = person;
  const base = sculpt(folk);
  const plumes = person.feathers && base.plumes(person.feathers);
  const dyes = Object.fromEntries(Object.entries({ cloth, leather, hair, [folk === KOBOLD ? 'scales' : 'skin']: skin }).filter(([, color]) => color));
  const rig = createRig(folk, cloth, {
    size, clay: base.clay, fit: base.fit, lids: base.lids,
    rigid: plumes ? plumes.rigid : base.tufts ? { ...base.rigid, head: base.tufts(hair) } : base.rigid,
    geometry: dye(base.geometry, dyes),
    hatGeometry: base.hatGeometry && dye(base.hatGeometry, { cloth: person.hair === '#f2ede2' ? '#b83a2c' : cloth }),
    hatRigid: base.hatRigid,
    wing: plumes?.wing, wingTip: plumes?.wingTip, wingAt: base.wingAt,
    weapon: item(person.holds), ends: ENDS[person.holds] ?? [0.3, 0.2],
    poses: { ...FOLK_POSES[folk], ...(ENDS[person.holds] ? FOLK_POSES[folk].leaning : person.holds ? FOLK_POSES[folk].carrying : {}) },
  });
  rig.wear(person.wears ?? {});
  const { sprite: bubble, say } = createBubble();
  say(person.say);
  // Above the head and whatever is on it
  bubble.position.y = (base.fit.hat.y + base.clay.bones.head.at[1] + 0.42) * size + 0.15;
  rig.root.add(bubble);
  let talk = 0;
  return {
    root: rig.root,
    /** How high the sign over the head floats. */
    tall: bubble.position.y + 0.35,
    /** words: up to four emoji, or null for the usual words. */
    say: (words) => say(words ?? person.say),
    detail: rig.detail,
    pose(f, dt, time) {
      rig.pose(f, dt, time + index * 1.3);
      talk += ((f.talking ? 1 : 0) - talk) * (1 - Math.exp(-9 * dt));
      bubble.visible = talk > 0.03;
      bubble.scale.set(3.1 * talk, 1.24 * talk, 1);
    },
  };
}
