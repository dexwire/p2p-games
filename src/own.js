// Puts together the characters that players make in the castle: the body of one hero or of a rock monster, dyed, with the weapon and the special move of others.
import * as THREE from '../vendor/three.module.js';
import { COLORS } from './builds.js';
import { HEROES, modelOf } from './heroes.js';
import { Kit } from './kit.js';
import { POSES } from './poses.js';
import { createRig } from './rig.js';
import { ROCK, colorOf, rockBody } from './rockbody.js';
import { SCALES } from './sim.js';
import { dye } from './villagers.js';

const [BLINX, SLEDGE, GIMPERS, MUDDLETOP] = [0, 1, 2, 3];
const bodyOf = (creature) => (creature === ROCK ? rockBody() : modelOf(creature));

// ---------------------------------------------------------------- Colour

const light = (r, g, b) => r * 0.3 + g * 0.6 + b * 0.1;
const hsl = { h: 0, s: 0, l: 0 }, tint = new THREE.Color();

/** A copy of a kit with some of its colours changed. which({ h, s, l }, finish): the ones to change. Light and dark places stay lighter and darker. */
function dyeKit(kit, color, which) {
  const to = new THREE.Color(color), out = new Kit();
  const picked = [];
  let sum = 0, n = 0;
  for (const [finish, data] of kit.parts) {
    const colors = data.colors.slice();
    out.parts.set(finish, { ...data, colors });
    for (let i = 0; i < colors.length; i += 3) {
      tint.setRGB(colors[i], colors[i + 1], colors[i + 2]).getHSL(hsl);
      if (!which(hsl, finish)) continue;
      const l = light(tint.r, tint.g, tint.b);
      picked.push([colors, i, l]);
      sum += l;
      n++;
    }
  }
  for (const [colors, i, l] of picked) {
    const k = 0.35 + 0.65 * Math.min(2, (l * n) / sum);
    colors[i] = Math.min(1, to.r * k);
    colors[i + 1] = Math.min(1, to.g * k);
    colors[i + 2] = Math.min(1, to.b * k);
  }
  return out;
}

const dyeAll = (kits, color, which) => Object.fromEntries(Object.entries(kits).map(([name, kit]) => [name, dyeKit(kit, color, which)]));
const degrees = (h) => h * 360;

// What takes on the colour. grains: parts of the sculpted body, see GRAIN. kits: which of the small things, and which colours in them.
const DYES = [
  { grains: ['scales'], kits: ['head', 'tail1', 'tail2', 'tail3'], which: ({ h, s }) => degrees(h) < 24 && s > 0.55 },
  // The owl keeps its pale face.
  { grains: ['hair'], keeps: (x, y, z) => y > 1.42 && z < -0.17, kits: ['head', 'chest', 'hips', 'legR', 'armR'], which: (_, finish) => finish === 'cloth' || finish === 'matte' },
  { grains: ['skin'], kits: ['head'], which: ({ h }) => degrees(h) > 75 && degrees(h) < 140 },
  { grains: ['cloth'], kits: [], which: () => false },
  // The rock monster keeps its glow, its moss and its crystals.
  { grains: [], kits: ['head', 'chest', 'hips', 'armR', 'foreR', 'handR', 'legR', 'footR'], which: ({ h }, finish) => finish === 'stone' && degrees(h) < 50 },
];

/** The body of a hero in a colour, or as it is. */
function bodyIn(creature, color) {
  const body = bodyOf(creature);
  if (!color) return body;
  const { grains, kits, which, keeps } = DYES[creature];
  const paint = (geometry) => {
    const dyed = dye(geometry, Object.fromEntries(grains.map((grain) => [grain, color])));
    // A copy of its own, so that throwing it away leaves the hero alone
    const g = dyed.clone(), at = g.attributes.position, was = geometry.attributes.color;
    if (keeps) for (let i = 0; i < at.count; i++) if (keeps(at.getX(i), at.getY(i), at.getZ(i))) g.attributes.color.setXYZ(i, was.getX(i), was.getY(i), was.getZ(i));
    return g;
  };
  const all = () => true;
  return {
    ...body,
    geometry: body.geometry && paint(body.geometry),
    hatGeometry: body.hatGeometry && paint(body.hatGeometry),
    rigid: { ...body.rigid, ...dyeAll(Object.fromEntries(kits.map((name) => [name, body.rigid[name]])), color, which) },
    lids: creature === MUDDLETOP ? body.lids : dyeKit(body.lids, color, ({ l }) => l > 0.03),
    wing: body.wing && dyeKit(body.wing, color, all),
    wingTip: body.wingTip && dyeKit(body.wingTip, color, all),
  };
}

// ---------------------------------------------------------------- Poses

/** Heights and lengths that matter for a pose. */
function measure({ clay: { bones } }) {
  const far = (a, b) => Math.hypot(...bones[a].at.map((v, i) => v - bones[b].at[i]));
  return { shoulder: bones.armR.at[1], arm: far('armR', 'foreR') + far('foreR', 'handR'), leg: bones.legR.at[1] - bones.footR.at[1] };
}

/** A pose of one body for another: the hands as far from the shoulders, and the feet as far apart, for the length of their arms and legs. */
function fitted(pose, from, to, { twoHands }) {
  const arm = to.arm / from.arm, leg = to.leg / from.leg;
  const out = { ...pose };
  for (const k of ['x', 'z', 'lx', 'lz']) out[k] *= arm;
  for (const k of ['y', 'ly']) out[k] = to.shoulder + (pose[k] - from.shoulder) * arm;
  for (const k of ['dip', 'sx', 'sz', 'rx', 'ry', 'rz', 'fx', 'fy', 'fz']) if (out[k] !== undefined) out[k] *= leg;
  if (!twoHands) out.two = 0;
  return out;
}

function posesOf({ creature, move, weapon, special }) {
  const to = measure(bodyOf(creature)), twoHands = weapon === BLINX || weapon === SLEDGE;
  const poses = {};
  const take = (hero, names) => {
    const from = measure(modelOf(hero));
    const fit = (pose) => fitted(pose, from, to, { twoHands });
    for (const name of names) {
      const pose = POSES[hero][name];
      poses[name] = name === 'swings' ? pose.map((s) => ({ ...s, windup: fit(s.windup), middle: fit(s.middle), end: fit(s.end) })) : fit(pose);
    }
  };
  take(weapon, ['idle', 'ready', 'run', 'air', 'swings']);
  if (move === SLEDGE) take(SLEDGE, ['fly']);
  take(special, [['dash', 'spin'], ['call', 'storm'], ['windThrow', 'throw'], ['block']][special]);
  return poses;
}

// ---------------------------------------------------------------- All together

const tallOf = ({ clay, fit, size }) => (clay.bones.head.at[1] + fit.hat.y) * size;

/** The wings of the owl for another body that can fly: { wing, wingTip, wingAt, wingScale }. */
function wingsFor(body, color) {
  const owl = modelOf(SLEDGE), from = owl.clay.bones.chest.at, to = body.clay.bones.chest.at;
  const k = (measure(body).shoulder / measure(owl).shoulder) ** 0.6;
  const paint = (kit) => (color ? dyeKit(kit, color, () => true) : kit);
  return { wing: paint(owl.wing), wingTip: paint(owl.wingTip), wingAt: owl.wingAt.map((v, i) => to[i] + (v - from[i]) * k), wingScale: k };
}

/** Builds a character. Returns the same as createHero in heroes.js. */
export function createOwn(build) {
  const { creature, move, weapon, special } = build;
  const color = COLORS[build.color], body = bodyIn(creature, color), arms = modelOf(weapon);
  const scale = SCALES[build.size];
  // Weapons grow and shrink with whoever holds them, but not all the way: a small gnome with a big hammer is the fun of it.
  const k = ((measure(body).shoulder / measure(arms).shoulder) ** 0.75);
  return createRig(creature, color ?? colorOf(creature), {
    size: body.size * scale, clay: body.clay, geometry: body.geometry, hatGeometry: body.hatGeometry, hatRigid: body.hatRigid,
    rigid: body.rigid, lids: body.lids, fit: body.fit, map: body.map,
    ...(body.wing || move !== SLEDGE ? { wing: body.wing, wingTip: body.wingTip, wingAt: body.wingAt } : wingsFor(body, color)),
    weapon: arms.weapon, weaponScale: k, ends: arms.ends.map((v) => v * k), edge: arms.edge, lightning: arms.lightning,
    fork: arms.fork && { x: arms.fork.x * k, z: arms.fork.z * k },
    glow: HEROES[weapon].color,
    bomb: special === GIMPERS ? modelOf(GIMPERS).bomb : undefined,
    streak: special === BLINX ? HEROES[BLINX].color : undefined,
    dome: special === MUDDLETOP ? HEROES[MUDDLETOP].color : undefined,
    domeSize: Math.max(0.8, (tallOf(body) * scale) / tallOf(modelOf(MUDDLETOP))),
    poses: posesOf(build),
  });
}
