// The shape of the world: hills, biomes, paths, lava and everything that can be bumped into.
// No rendering here. environment.js draws what this file lays out, and sim.js walks on it.
import { createCaves } from './caves.js';
import { BALLOON_SPOT, ISLE, WHIRL, aloft, layIsland, layWays } from './island.js';
import { edgeOf, topOf } from './sim.js';
import { createGates } from './zones.js';
import { mix, noise, random, smooth } from './noise.js';

const SIZE = 240; // the height map covers this many metres, one sample per metre
const HALF = SIZE / 2;
const CELL = 8;

export const PLACES = {
  village: { x: 0, z: 0, name: 'Grubble Green' },
  forest: { x: -64, z: 26, name: 'The Old Oakwood' },
  snow: { x: -2, z: -74, name: 'Frostpeak' },
  volcano: { x: 74, z: 20, name: 'Cinder Mountain' },
  crystal: { x: 63, z: -51, name: 'The Crystal Hollow' },
  colony: { x: 36, z: -24, name: 'Emberden' },
  treehouse: { x: -62, z: 42, name: 'Acorn Keep' },
  sky: { x: ISLE.x, z: ISLE.z, name: 'Moonfeather Isle' },
};
const { forest: GROVE, snow: PEAK, volcano: VOLCANO, treehouse: TREE } = PLACES;

/** Anything the game can be played on. The defaults make a small flat field, which the tests use. */
export class Land {
  #cells = [new Map(), new Map()]; // on the hills, and below
  #none = [];

  constructor({ radius = 18, height, lava, colliders = [], village = { x: 1e6, z: 1e6, r: 0 }, havens = [village], caves = null, camps = [{ x: 0, z: 0 }], monsters = [], villagers = [], spawns = [], drums = [], waters = [] } = {}) {
    Object.assign(this, { radius, village, havens, caves, camps, monsters, villagers, spawns, drums, waters, colliders });
    if (height) this.height = height;
    if (lava) this.lava = lava;
    for (const c of colliders) {
      // Listed in every cell it comes close to, so one lookup finds it.
      const reach = (c.r ?? Math.hypot(c.w, c.d) / 2) + 1.5;
      for (let i = Math.floor((c.x - reach) / CELL); i <= Math.floor((c.x + reach) / CELL); i++) {
        for (let j = Math.floor((c.z - reach) / CELL); j <= Math.floor((c.z + reach) / CELL); j++) {
          const key = i * 1000 + j;
          // under: true below the ground, 'both' for the frame of an opening. The rest stands on the hills.
          this.#cells.forEach((cells, below) => {
            if (c.under !== 'both' && Boolean(c.under) !== Boolean(below)) return;
            if (!cells.has(key)) cells.set(key, []);
            cells.get(key).push(c);
          });
        }
      }
    }
  }

  /** under: the floor of the cave there, if there is one. */
  height() { return 0; }

  /** True for a point in a cave. */
  under(x, y, z) { return this.caves?.holds(x, y, z) ?? false; }

  /** True up on the owls' island, or in the air around it. */
  aloft() { return false; }

  /** The floor below a point, wherever it is. */
  floorAt(x, y, z) { return this.height(x, z, this.under(x, y, z)); }

  /** True where monsters never go. */
  safe(x, y, z, extra = 0) {
    return this.havens.some((h) => Math.hypot(x - h.x, z - h.z) < h.r + extra && (h.under ?? false) === (this.under(x, y, z) && this.caves.sample(x, z).roofed));
  }

  /** In lava: the direction out of it. Otherwise null. */
  lava() { return null; }

  /**
   * Obstacles around a point: { x, z, r } or { x, z, w, d, yaw }, and top and bottom, the heights of its sides.
   * endless: too high to stand on, like a tree. peak: a round, pointed roof, which is this high in the middle.
   */
  near(x, z, under = false) {
    return this.#cells[Number(under)].get(Math.floor(x / CELL) * 1000 + Math.floor(z / CELL)) ?? this.#none;
  }

  /** True when a ball here would touch the ground or an obstacle. see: for a camera, which looks past railings, stairs and the great trunk. */
  solid(x, y, z, size, see = false) {
    const under = this.under(x, y, z);
    if (under) {
      const c = this.caves.sample(x, z);
      if (y - size < c.floor || (c.roofed && (c.d > -size || y + size > c.ceil))) return true;
    } else if (y - size < this.height(x, z)) return true;
    return this.near(x, z, under).some((c) => !(see && c.thin) && y - size < topOf(c, x, z) && y + size > (c.bottom ?? -Infinity) && edgeOf(c, x, z).dist < size);
  }
}

/** How much of each biome a point belongs to, from 0 to 1. */
export function biomes(x, z) {
  const warp = (noise(x * 0.045 + 80, z * 0.045 + 80) - 0.5) * 26;
  const share = (p, r) => smooth(r + 6, r - 8, Math.hypot(x - p.x, z - p.z) + warp);
  const forest = share(GROVE, 54);
  const snow = share(PEAK, 52);
  const volcano = share(VOLCANO, 49);
  const total = Math.max(1, forest + snow + volcano);
  return { forest: forest / total, snow: snow / total, volcano: volcano / total, meadow: Math.max(0, 1 - (forest + snow + volcano) / total) };
}

// Waypoints. They leave the village and end in the middle of each biome.
export const PATHS = [
  [[-8, 3], [-22, 9], [-36, 12], [-48, 22], [-62, 27], [-76, 34], [-84, 48]],
  [[0, -9], [-3, -24], [6, -36], [16, -48], [10, -60], [-8, -62], [-14, -72], [-3, -76]],
  [[9, 2], [24, 6], [38, 6], [48, 16], [50, 30], [60, 40], [74, 44]],
  [[0, 10], [2, 26], [-4, 42], [6, 58], [0, 76]],
  // To the gnomes' oak, and to the openings of the caves
  [[-62, 27], [-62, 32]],
  [[16, -48], [24, -44], [28, -40.5]],
  [[38, 6], [45, -10], [58, -18], [71, -9], [77, -8.5]],
  [[9, 2], [12.3, -4], [13, -12], [15.5, -19.5]],
  [[38, 6], [38.5, 0]],
];

function toSegment(x, z, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
  const px = ax + dx * t, pz = az + dz * t;
  return { d: Math.hypot(x - px, z - pz), x: px, z: pz, t };
}

export function pathDistance(x, z) {
  let best = Infinity;
  for (const path of PATHS) {
    for (let i = 1; i < path.length; i++) best = Math.min(best, toSegment(x, z, ...path[i - 1], ...path[i]).d);
  }
  return best;
}

// ---------------------------------------------------------------- Heights

const VILLAGE_FLAT = 27;

function rawHeight(x, z) {
  const r = Math.hypot(x, z);
  const calm = smooth(VILLAGE_FLAT, 48, r);
  let h = ((noise(x * 0.028 + 30, z * 0.028 + 30) - 0.42) * 8 + (noise(x * 0.09 + 60, z * 0.09 + 60) - 0.5) * 1.6) * calm;

  // Frostpeak: a broad mountain with folds in its sides.
  const toPeak = Math.hypot(x - PEAK.x, z - PEAK.z);
  const rise = smooth(46, 3, toPeak);
  const folds = Math.abs(noise(x * 0.06 + 10, z * 0.06 + 10) - 0.5) * 2;
  h += rise * 23 + folds * 5 * smooth(48, 30, toPeak) * smooth(2, 14, toPeak);

  // Cinder Mountain: a cone with a crater.
  const toCone = Math.hypot(x - VOLCANO.x, z - VOLCANO.z);
  h += 19 * smooth(41, 8, toCone) - 5 * smooth(10.5, 6, toCone);

  // Cliffs all around close the valley.
  const edge = Math.max(0, r - 101 + (noise(x * 0.05, z * 0.05) - 0.5) * 7);
  h += Math.min(edge ** 1.5 * 0.85, 22 + noise(x * 0.06 + 5, z * 0.06 + 5) * 16);
  return h;
}

// Flat places cut into the slopes: lava pools, the crater lake, a frozen lake and the camps.
const POOLS = [
  { x: VOLCANO.x, z: VOLCANO.z, r: 6.2 },
  { x: 52, z: -4, r: 4.2 },
  { x: 41, z: 27, r: 3.4 },
  { x: 86, z: 52, r: 4.6 },
];
const ICE = { x: 24, z: -62, r: 9 };
const CAMPS = [{ x: 0, z: 0, r: 0 }, { x: -40, z: 7, r: 4 }, { x: 0, z: -34, r: 4 }, { x: 32, z: 8.5, r: 4 }, { x: 4, z: 50, r: 4 }];

// A stream from below the rim down to the pool at (52, -4).
const STREAM = Array.from({ length: 15 }, (_, i) => {
  const t = i / 14;
  return [mix(66.5, 54, t) + Math.sin(t * 7) * 1.6, mix(12, -1.5, t) + Math.sin(t * 5 + 1) * 0.8];
});
const STREAM_WIDTH = 1.15;

function toStream(x, z) {
  let best = { d: Infinity };
  for (let i = 1; i < STREAM.length; i++) {
    const s = toSegment(x, z, ...STREAM[i - 1], ...STREAM[i]);
    if (s.d < best.d) best = { ...s, i };
  }
  return best;
}

function createHeights() {
  const pools = POOLS.map((p) => ({ ...p, y: rawHeight(p.x, p.z) }));
  const ice = { ...ICE, y: rawHeight(ICE.x, ICE.z) };
  const camps = CAMPS.map((c) => ({ ...c, y: rawHeight(c.x, c.z) }));
  const lawn = { x: TREE.x, z: TREE.z, r: 9.5, y: rawHeight(TREE.x, TREE.z) }; // level ground for the gnomes
  const n = SIZE + 1;
  const map = new Float32Array(n * n);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = i - HALF, z = j - HALF;
      let h = rawHeight(x, z);
      for (const c of [...camps, ice, lawn]) {
        if (c.r) h = mix(c.y, h, smooth(c.r, c.r + 9, Math.hypot(x - c.x, z - c.z)));
      }
      const s = toStream(x, z);
      if (s.d < 3) h -= 0.6 * smooth(2.4, 0.9, s.d);
      for (const p of pools) {
        const d = Math.hypot(x - p.x, z - p.z);
        h = mix(p.y + 0.25, h, smooth(p.r + 0.6, p.r + 4, d)) - 1.1 * smooth(p.r + 0.4, p.r - 1, d);
      }
      map[j * n + i] = h;
    }
  }
  // The same triangles as the drawn ground, so feet meet it exactly.
  const hills = (x, z) => {
    const px = Math.min(SIZE - 0.001, Math.max(0, x + HALF)), pz = Math.min(SIZE - 0.001, Math.max(0, z + HALF));
    const i = Math.floor(px), j = Math.floor(pz);
    const u = px - i, v = pz - j;
    const a = map[j * n + i], d = map[j * n + i + 1], b = map[(j + 1) * n + i], c = map[(j + 1) * n + i + 1];
    return u + v <= 1 ? a + u * (d - a) + v * (b - a) : c + (1 - u) * (b - c) + (1 - v) * (d - c);
  };
  // Tunnels and caverns are dug into the finished hills.
  const caves = createCaves(hills);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) map[j * n + i] = caves.cover(i - HALF, j - HALF, map[j * n + i]);
  }
  const height = (x, z, under = false) => {
    if (under) {
      const c = caves.sample(x, z);
      if (c.d < 0.6 || (c.roofed && c.d < 14)) return c.floor;
    }
    return hills(x, z);
  };
  // Where the stream's surface lies at each of its points.
  const stream = STREAM.map(([x, z], i) => ({ x, z, y: height(x, z) + (i === STREAM.length - 1 ? 0.1 : 0.3) }));
  return { height, caves, pools, ice, camps, stream };
}

// ---------------------------------------------------------------- Things in the world

const HOUSES = [[-62, 17.5], [-24, 18.5], [42, 18], [125, 18], [186, 19.5], [228, 17.5]].map(([degrees, r], i) => {
  const a = (degrees * Math.PI) / 180;
  const x = Math.cos(a) * r, z = Math.sin(a) * r;
  // The door faces the well.
  return { kind: 'house', x, z, yaw: Math.atan2(x, z), scale: 1.05 + (i % 3) * 0.1, seed: i };
});

// What stands on the great oak of the gnomes: two round floors, each with stairs around the trunk.
// up: height of the floor. r: its size. stairs: how far out they run, where they start (an angle) and their width.
export const OAK_FORT = {
  trunk: 2.6,
  decks: [
    { up: 4.6, r: 6.8, steps: 17, stairs: { r: 7.75, from: -2.2, wide: 1.8 } },
    { up: 8.4, r: 4.5, steps: 14, stairs: { r: 5.3, from: 1.0, wide: 1.5 } },
  ],
  step: 0.76, // metres from one step to the next
  hut: { angle: 0.15, out: 4.55, r: 1.25 },
};

/** The way up the oak, from the foot of the stairs: [{ x, y, z, floor: its radius where one is reached }]. y: the ground at the tree. */
function oakStairs({ x, z }, y) {
  const way = [];
  const add = (r, a, up, floor = 0) => way.push({ x: x + Math.cos(a) * r, y: y + up, z: z + Math.sin(a) * r, floor });
  let base = 0;
  add(7.75, -2.42, 0);
  OAK_FORT.decks.forEach(({ up, r: edge, steps, stairs: { r, from } }, d) => {
    if (d) for (const [out, a] of [[3.3, -0.2], [3.3, 0.4], [4.6, 0.8]]) add(out, a, base); // past the hut
    const turn = OAK_FORT.step / r;
    for (let i = 0; i < steps; i++) add(r, from + turn * i, base + ((up - base) * (i + 1)) / steps);
    add(edge - 1.1, from + turn * (steps - 1) + 0.03, up, edge);
    base = up;
  });
  return way;
}

const MONSTERS = [
  ['forest', -52, 32], ['forest', -66, 14], ['forest', -76, 42], ['forest', -44, 48], ['forest', -86, 20],
  ['snow', 12, -52], ['snow', -14, -66], ['snow', -32, -72], ['snow', 6, -84],
  ['volcano', 47, 22], ['volcano', 62, 46], ['volcano', 60, -12], ['volcano', 90, 30],
];

const DRUM = 15.5; // how fast a drum throws heroes up: about 5 m
const HIGH_DRUM = 23.5; // the one at the windmill: about 11 m

/** Heights in the well above the ground, and the steps up to its rim. */
export const WELL = { floor: 0.2, water: 0.62, rim: 0.86, wide: 1.1, steps: [{ z: 2.31, top: 0.28 }, { z: 1.93, top: 0.57 }, { z: 1.55, top: 0.86 }] };

const VILLAGERS = [[-5, -5], [6, -4], [9, 9], [-9, 9], [-12, -1], [13, -1], [17, -3], [-3, 21], [2, 4]];
// Stays by the stall with the hats.
const SHOPKEEPER = { x: -9.8, z: -5.6 };
// Below the ground: what lives and stands in the caverns
const CRYSTAL_MONSTERS = [[64, -41.5], [74, -47], [72.5, -59], [61.5, -62]];
const CRYSTAL_CAMP = { x: 51, z: -50.5 };
const KOBOLDS = [[33.5, -21.5], [39.5, -21], [32, -27.5], [38.5, -28.5]];
const HUTS = [[30.2, -18.4, 1.7], [41.8, -18.6, 1.6], [29, -29.6, 1.7], [36.2, -32.2, 1.5]];

export function createLand() {
  const { height, caves, pools, ice, camps, stream } = createHeights();
  const rand = random(2024);
  const props = []; // drawn by environment.js
  const colliders = [];
  const drums = []; // { x, y, z, r, speed }: they throw heroes up onto the roofs
  const taken = []; // { x, z, r } that new things must keep clear of

  const free = (x, z, r) => taken.every((t) => Math.hypot(t.x - x, t.z - z) > t.r + r);
  const put = (prop, collider) => {
    const y = height(prop.x, prop.z);
    props.push({ y, yaw: rand() * Math.PI * 2, scale: 1, ...prop });
    if (collider) {
      // Tall things end somewhere, so that they are not in the way up on the owls' island.
      // roof: heights of the edge and the middle of a roof to stand on.
      const { roof, ...shape } = collider;
      const endless = shape.tall === undefined && !roof;
      colliders.push({ x: prop.x, z: prop.z, ...shape, endless, ...(roof && { peak: y + roof[1] }), top: roof ? y + roof[0] : endless ? Math.max(y + 14, ISLE.top - 6) : y + collider.tall });
    }
    return y;
  };

  // Village
  taken.push({ x: 0, z: 0, r: VILLAGE_FLAT });
  // The water in the well comes up to the waist. Three steps lead over the rim.
  const spring = put({ kind: 'well', x: 0, z: 0, yaw: 0 }, { r: 1, tall: WELL.floor });
  const waters = [{ x: 0, z: 0, r: 1.05, y: spring + WELL.water }];
  for (let i = 0; i < 12; i++) {
    const yaw = (i * Math.PI) / 6;
    colliders.push({ x: Math.sin(yaw) * 1.2, z: Math.cos(yaw) * 1.2, w: 0.74, d: 0.3, yaw, top: spring + WELL.rim, thin: true });
  }
  for (const { z, top } of WELL.steps) colliders.push({ x: 0, z, w: WELL.wide, d: 0.42, top: spring + top, thin: true });
  colliders.push({ x: 0, z: 0, w: 3.1, d: 2, bottom: spring + 2.75, top: spring + 3.3, thin: true });
  for (const h of HOUSES) put(h, { r: 2.6 * h.scale, roof: [2.5 * h.scale, 5.2 * h.scale] });
  const mill = { x: 11, z: 23.5 };
  const foot = put({ kind: 'windmill', ...mill, yaw: Math.atan2(11, 23.5) }, { r: 2.5, tall: 1.95 });
  colliders.push({ ...mill, r: 1.95, top: foot + 8.3, peak: foot + 10.4 });
  put({ kind: 'stall', x: -8.5, z: -8, yaw: 0.8, seed: 0 }, { w: 3, d: 1.5, yaw: 0.8, tall: 1.05 });
  put({ kind: 'stall', x: 8.5, z: -9.5, yaw: -0.7, seed: 1 }, { w: 3, d: 1.5, yaw: -0.7, tall: 1.05 });
  for (const [x, z, s] of [[-13, 6.5, 1], [12.5, 5.5, 0.8], [13.2, 6.6, 0.7], [-6.5, -12.5, 0.9]]) put({ kind: 'barrel', x, z, scale: s }, { r: 0.45 * s, tall: 1 * s });
  for (const [x, z] of [[-6, 6], [6, 6], [-6, -4.5], [6.5, -5.5], [-19, 7], [18, 4], [-1.5, -17], [3, 21]]) put({ kind: 'lantern', x, z, yaw: 0 }, { r: 0.18 });
  for (const [x, z, yaw] of [[-7.4, 14.2, 2.9], [7.4, 14.6, 3.4], [-15, 2, 1.5]]) put({ kind: 'totem', x, z, yaw, seed: x > 0 ? 1 : 0 }, { r: 0.4 });
  put({ kind: 'cauldron', x: 6.8, z: 3.2, yaw: 0.5 }, { r: 0.75, tall: 1.1 });
  // Garden fences beside the south path
  for (let i = 0; i < 6; i++) {
    for (const [x, z, yaw] of [[-16 + i * 2, 25, 0], [-17, 26 + i * 2, Math.PI / 2], [-5, 28 + i * 2, Math.PI / 2]]) {
      put({ kind: 'fence', x, z, yaw }, { w: 2, d: 0.2, yaw, tall: 0.95 });
    }
  }
  // A drum by each hut, on whichever side has room
  for (const h of [...HOUSES.map((h) => ({ ...h, r: 2.6 * h.scale, speed: DRUM })), { ...mill, r: 2.7, speed: HIGH_DRUM }]) {
    const r = h.r + 1.9, home = Math.atan2(-h.z, -h.x);
    const spots = [0.85, -0.85, 1.3, -1.3, 1.8, -1.8].map((a) => ({ x: h.x + Math.cos(home + a) * r, z: h.z + Math.sin(home + a) * r }));
    const busy = [...colliders, ...drums, { ...BALLOON_SPOT, r: 2.6 }];
    addDrum(spots.find((s) => busy.every((c) => edgeOf(c, s.x, s.z).dist > 1.7)), height, h.speed);
  }
  taken.push({ x: -11, z: 31, r: 9 });
  taken.push({ x: WHIRL.x, z: WHIRL.z, r: 9 }); // an open field for the whirlwind
  const isle = layIsland();
  props.push(...isle.props);
  for (const s of isle.drums) addDrum(s, () => ISLE.top, DRUM);
  const ways = layWays(height);
  for (const end of ways.balloon) props.push({ kind: 'landing', ...end, yaw: 0.5, scale: 1 });
  colliders.push(...isle.colliders);

  // Rocks frame every opening of the caves.
  for (const m of caves.mouths) {
    for (const out of [3, 8, 13]) taken.push({ x: m.x - m.dx * out, z: m.z - m.dz * out, r: m.r + 3 }); // room to look in
    taken.push({ x: m.x + m.dx * 3, z: m.z + m.dz * 3, r: m.r + 3 });
    props.push({ kind: 'cavemouth', x: m.x, y: m.y, z: m.z, yaw: Math.atan2(-m.dx, -m.dz), scale: m.r / 2.9, look: m.look });
    for (const s of [-1, 1]) colliders.push({ x: m.x - m.dz * s * (m.r + 0.85), z: m.z + m.dx * s * (m.r + 0.85), r: 0.95, top: m.y + 5, under: 'both' });
    if (m.look === 'kobold') props.push(...[-1, 1].map((s) => ({ kind: 'torch', x: m.x - m.dx * 1.6 - m.dz * s * (m.r + 0.7), y: m.y, z: m.z - m.dz * 1.6 + m.dx * s * (m.r + 0.7), yaw: 0, scale: 1 })));
  }
  for (const room of caves.rooms) taken.push({ x: room.x, z: room.z, r: room.r * 0.55 }); // no tall trees right on top

  buildFort();
  furnishCaves();

  // Camps, monsters' homes, lava and ice stay clear.
  for (const c of camps.slice(1)) {
    taken.push({ x: c.x, z: c.z, r: 4 });
    put({ kind: 'campfire', x: c.x, z: c.z }, { r: 0.6, tall: 0.4 });
    put({ kind: 'log', x: c.x + 2.6, z: c.z - 1.9, yaw: 0.6, scale: 0.55 }, { w: 2.4, d: 0.55, yaw: 0.6, tall: 0.5 });
  }
  for (const [, x, z] of MONSTERS) taken.push({ x, z, r: 3 });
  for (const p of [...pools, ice]) taken.push({ x: p.x, z: p.z, r: p.r + 1.5 });
  for (const s of stream) taken.push({ x: s.x, z: s.z, r: 2.6 });

  // Ruins in the forest, with steps to jump on
  const ruin = (x, z, w, d, tall) => {
    const y = height(x, z);
    colliders.push({ x, z, w, d, yaw: 0, top: y + tall });
    props.push({ kind: 'ruin', x, y, z, yaw: 0, scale: 1, w, d, tall });
  };
  taken.push({ x: -70, z: 58, r: 8 });
  ruin(-70, 58, 6, 6, 1);
  ruin(-70, 58, 3, 3, 2.1);
  ruin(-65, 61, 2, 2, 1.2);
  ruin(-75.5, 55, 2, 2.6, 1.6);

  // The gnomes' oak. Steps are boxes in the air: you can walk up them, and below the high ones.
  function buildFort() {
    const { x, z } = TREE, y = height(x, z);
    taken.push({ x, z, r: 13 });
    props.push({ kind: 'oakfort', x, y, z, yaw: 0, scale: 1 });
    colliders.push({ x, z, r: OAK_FORT.trunk, top: y + 30, thin: true });
    let base = y;
    for (const deck of OAK_FORT.decks) {
      const top = y + deck.up, { r, from, wide } = deck.stairs;
      colliders.push({ x, z, r: deck.r, top, bottom: top - 0.35 });
      const turn = OAK_FORT.step / r;
      for (let i = 0; i < deck.steps; i++) {
        const a = from + turn * i;
        const up = base + ((top - base) * (i + 1)) / deck.steps;
        colliders.push({ x: x + Math.cos(a) * r, z: z + Math.sin(a) * r, w: wide, d: 1, yaw: -a, top: up, bottom: up - 0.4, thin: true });
      }
      // A railing with a gap where the stairs arrive
      const arrive = from + turn * (deck.steps - 1);
      const posts = Math.round((deck.r * Math.PI * 2) / 1.3);
      for (let i = 0; i < posts; i++) {
        const a = arrive + ((i + 0.5) / posts) * Math.PI * 2;
        if (Math.min(i + 0.5, posts - i - 0.5) * 1.3 < 1.5) continue;
        const rail = { x: x + Math.cos(a) * (deck.r - 0.15), z: z + Math.sin(a) * (deck.r - 0.15), yaw: -a };
        colliders.push({ ...rail, w: 0.16, d: 1.32, top: top + 1, bottom: top - 0.35, thin: true });
        props.push({ kind: 'railing', y: top, scale: 1, ...rail });
      }
      base = top;
    }
    const { angle, out, r } = OAK_FORT.hut;
    const hut = { x: x + Math.cos(angle) * out, z: z + Math.sin(angle) * out };
    colliders.push({ ...hut, r, top: y + OAK_FORT.decks[0].up + 2.6, bottom: y + OAK_FORT.decks[0].up - 0.3 });
    props.push({ kind: 'gnomehut', y: y + OAK_FORT.decks[0].up, yaw: 1.7, scale: 1, ...hut });
    for (const [a, d, s] of [[2.2, 9.5, 1], [0.6, 10, 0.8], [3.4, 9.8, 0.9], [4.9, 11.2, 1.1]]) put({ kind: 'mushroom', x: x + Math.cos(a) * d, z: z + Math.sin(a) * d, scale: s * 1.7, seed: 1 });
    for (const a of [-2.75, -1.4]) put({ kind: 'lantern', x: x + Math.cos(a) * 10, z: z + Math.sin(a) * 10, yaw: a }, { r: 0.18 });
  }

  function furnishCaves() {
    const below = (prop, collider) => {
      const c = caves.sample(prop.x, prop.z);
      const y = prop.hangs ? c.ceil : c.floor;
      props.push({ yaw: rand() * Math.PI * 2, scale: 1, ...prop, y, under: true });
      if (collider) colliders.push({ x: prop.x, z: prop.z, under: true, ...collider, top: collider.tall === undefined ? Infinity : y + collider.tall });
    };
    const kept = [...CRYSTAL_MONSTERS.map(([x, z]) => ({ x, z, r: 2.4 })), { ...CRYSTAL_CAMP, r: 3.4 }];
    const clear = (x, z, r) => kept.every((k) => Math.hypot(k.x - x, k.z - z) > k.r + r);
    const [hall, town] = caves.rooms;
    below({ kind: 'campfire', ...CRYSTAL_CAMP }, { r: 0.6, tall: 0.4 });

    // The biggest crystal stands in the middle, by a glowing pool.
    below({ kind: 'crystals', x: hall.x + 1, z: hall.z - 1, scale: 2.5, seed: 0 }, { r: 2.1 });
    kept.push({ x: hall.x + 1, z: hall.z - 1, r: 3.5 });
    // Big clusters along the walls, small ones between
    for (let tries = 0, made = 0; tries < 3000 && made < 46; tries++) {
      const a = rand() * Math.PI * 2, out = Math.sqrt(rand()) * (hall.r + 2);
      const x = hall.x + Math.cos(a) * out, z = hall.z + Math.sin(a) * out;
      const { d, roofed } = caves.sample(x, z);
      const big = made < 15;
      const scale = big ? 0.95 + rand() * 0.75 : 0.28 + rand() * 0.3;
      if (!roofed || d > (big ? -0.5 : -0.4) || (big && d < -2.6) || !clear(x, z, scale) || (big && onRoad(x, z))) continue;
      below({ kind: 'crystals', x, z, scale, seed: made % 5 }, big ? { r: 0.85 * scale } : null);
      kept.push({ x, z, r: scale * 1.1 });
      made++;
    }
    for (let i = 0; i < 26; i++) {
      const a = i * 2.39996, out = Math.sqrt(i / 26) * (hall.r - 2.5);
      below({ kind: i % 3 ? 'stalactite' : 'crystals', hangs: true, x: hall.x + Math.cos(a) * out, z: hall.z + Math.sin(a) * out, scale: 0.7 + rand() * 0.9, seed: i % 5 });
    }
    // Light for the way through the tunnels
    for (const t of caves.lamps) {
      const kobold = t.r < 2.5;
      below({ kind: kobold ? 'torch' : 'crystals', x: t.x, z: t.z, scale: kobold ? 1 : 0.45, seed: Math.floor(rand() * 5) }, kobold ? { r: 0.15 } : null);
    }

    // The colony: round huts around a fire, a forge, treasure and lights
    below({ kind: 'campfire', x: town.x, z: town.z, scale: 1.3 }, { r: 0.8, tall: 0.5 });
    HUTS.forEach(([x, z, r], i) => {
      // The ceiling is low there, and a hero on the roof has to fit below it.
      const { floor, ceil } = caves.sample(x, z), peak = Math.min(2.35 * (r / 1.7), ceil - floor - 1.8);
      below({ kind: 'burrow', x, z, yaw: Math.atan2(x - town.x, z - town.z), scale: r / 1.7, seed: i }, { r, tall: Math.min(1.45, peak), peak: floor + peak });
    });
    below({ kind: 'forge', x: 43.4, z: -23.4, yaw: Math.PI / 2 }, { w: 1.6, d: 2.2, tall: 1.2 });
    below({ kind: 'treasure', x: 27.8, z: -24.6, yaw: 0 }, { r: 1.1, tall: 0.7 });
    for (const [x, z] of [[33.2, -31], [40.6, -30.6], [28.4, -21.2], [43.2, -20.6]]) below({ kind: 'torch', x, z }, { r: 0.15 });
    for (const [x, z, s] of [[42.2, -26.2, 0.9], [42.9, -26.9, 0.7], [31.6, -31.2, 0.8]]) below({ kind: 'barrel', x, z, scale: s }, { r: 0.45 * s, tall: s });
    for (let i = 0; i < 9; i++) {
      const a = i * 0.7 + 0.2, x = town.x + Math.cos(a) * 8.6, z = town.z + Math.sin(a) * 8.6;
      if (caves.sample(x, z).d < -0.3 && !onRoad(x, z)) below({ kind: 'glowshroom', x, z, scale: 0.7 + rand() * 0.5, seed: i % 2 });
    }
    for (let i = 0; i < 9; i++) below({ kind: 'stalactite', hangs: true, x: town.x + Math.cos(i * 2.4) * (2 + i * 0.6), z: town.z + Math.sin(i * 2.4) * (2 + i * 0.6), scale: 0.3 + rand() * 0.25, seed: i % 5 });
  }

  function addDrum({ x, z }, floor, speed) {
    const y = floor(x, z);
    props.push({ kind: 'drum', x, y, z, yaw: x, scale: 1, seed: drums.length % 3 });
    drums.push({ x, y: y + 0.28, z, r: 0.95, speed });
    colliders.push({ x, z, r: 0.95, top: y + 0.28, bottom: y - 0.4 });
  }

  // In the way of someone who walks through a cavern from one tunnel to another
  function onRoad(x, z) { return caves.roads.some((t) => t.points.some((p, i) => i && toSegment(x, z, t.points[i - 1].x, t.points[i - 1].z, p.x, p.z).d < t.r + 0.6)); }

  const slope = (x, z) => Math.hypot(height(x + 1, z) - height(x - 1, z), height(x, z + 1) - height(x, z - 1)) / 2;

  // Scatter: tries random spots until enough of them suit. Nothing grows on a cliff.
  const scatter = (kind, count, gap, suits, make) => {
    let made = 0;
    for (let tries = 0; made < count && tries < count * 60; tries++) {
      const a = rand() * Math.PI * 2, r = Math.sqrt(rand()) * 104;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      const b = biomes(x, z);
      if (rand() > suits(b) || !free(x, z, gap) || pathDistance(x, z) < gap * 0.6 + 1.4 || slope(x, z) > 0.8) continue;
      make(x, z, b);
      taken.push({ x, z, r: gap });
      made++;
    }
  };
  scatter('oak', 40, 5, (b) => (b.forest > 0.75 ? 1 : 0), (x, z) => {
    const scale = 0.85 + rand() * 0.45;
    put({ kind: 'oak', x, z, scale, seed: Math.floor(rand() * 4) }, { r: 1.1 * scale });
  });
  scatter('pine', 130, 1.9, (b) => (b.snow > 0.4 ? 0.9 : b.forest * 0.1), (x, z, b) => {
    const scale = 0.7 + rand() * 0.7;
    put({ kind: b.snow > 0.4 ? 'snowpine' : 'pine', x, z, scale, seed: Math.floor(rand() * 3) }, { r: 0.35 * scale });
  });
  scatter('tree', 75, 2.4, (b) => b.meadow * 0.6 + b.forest * 0.35, (x, z) => {
    const scale = 0.75 + rand() * 0.5;
    put({ kind: 'tree', x, z, scale, seed: Math.floor(rand() * 4) }, { r: 0.35 * scale });
  });
  scatter('deadtree', 26, 2.2, (b) => (b.volcano > 0.6 ? 0.8 : 0), (x, z) => {
    put({ kind: 'deadtree', x, z, scale: 0.8 + rand() * 0.6, seed: Math.floor(rand() * 2) }, { r: 0.3 });
  });
  scatter('basalt', 42, 1.7, (b) => (b.volcano > 0.6 ? 1 : 0), (x, z) => {
    const tall = 0.8 + rand() * 1.5;
    put({ kind: 'basalt', x, z, scale: 1, tall }, { r: 0.85, tall });
  });
  scatter('ice', 34, 1.8, (b) => (b.snow > 0.7 ? 1 : 0), (x, z) => {
    const scale = 0.6 + rand() * 0.9;
    put({ kind: 'ice', x, z, scale, seed: Math.floor(rand() * 3) }, { r: 0.6 * scale });
  });
  scatter('log', 9, 3, (b) => (b.forest > 0.7 ? 1 : 0), (x, z) => {
    const yaw = rand() * Math.PI;
    put({ kind: 'log', x, z, yaw }, { w: 4.4, d: 1, yaw, tall: 0.9 });
  });
  scatter('boulder', 120, 1.6, () => 0.7, (x, z, b) => {
    const scale = 0.4 + rand() ** 2 * 1.3;
    put({ kind: 'boulder', x, z, scale, seed: Math.floor(rand() * 4), look: b.snow > 0.5 ? 'snow' : b.volcano > 0.5 ? 'volcano' : 'moss' }, { r: scale * 0.85, tall: scale * 0.72 });
  });
  scatter('mushroom', 60, 0.8, (b) => (b.forest > 0.5 ? 1 : 0.03 * b.meadow), (x, z) => {
    put({ kind: 'mushroom', x, z, scale: 0.6 + rand() * 0.9, seed: Math.floor(rand() * 2) });
  });
  scatter('bush', 90, 1.1, (b) => b.forest * 0.7 + b.meadow * 0.4, (x, z) => {
    put({ kind: 'bush', x, z, scale: 0.6 + rand() * 0.7, seed: Math.floor(rand() * 3) });
  });

  // Trees on top of the cliffs. Nobody gets up there, so they have no colliders.
  for (let i = 0; i < 90; i++) {
    const a = i * 2.39996, r = 112 + rand() * 6;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    const b = biomes(x, z);
    put({ kind: b.volcano > 0.4 ? 'deadtree' : b.snow > 0.4 ? 'snowpine' : 'pine', x, z, scale: 0.9 + rand() * 0.6, seed: i % 2 });
  }

  const lava = (x, y, z) => {
    for (const p of pools) {
      const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz);
      if (d < p.r && y < p.y + 0.05) return d > 0 ? { x: dx / d, z: dz / d } : { x: 1, z: 0 };
    }
    if (Math.abs(x - 60) > 12 || Math.abs(z - 5) > 12) return null;
    const s = toStream(x, z);
    if (s.d > STREAM_WIDTH || y > mix(stream[s.i - 1].y, stream[s.i].y, s.t) + 0.1) return null;
    const dx = x - s.x || 0.01, dz = z - s.z, d = Math.hypot(dx, dz);
    return { x: dx / d, z: dz / d };
  };

  const [, town] = caves.rooms;
  const village = { x: 0, z: 0, r: VILLAGE_FLAT + 1 };
  const deck = height(TREE.x, TREE.z) + OAK_FORT.decks[0].up;
  const land = Object.assign(new Land({
    radius: 109, height, lava, colliders, caves, village, drums, waters,
    havens: [village, { x: town.x, z: town.z, r: town.r + 5, under: true }, { x: TREE.x, z: TREE.z, r: 11 }],
    // The village camp is in front of the well.
    camps: [...camps.map((c, i) => (i ? c : { ...c, z: 7 })), { ...CRYSTAL_CAMP, r: 4, under: true }],
    monsters: [
      ...MONSTERS.map(([biome, x, z]) => ({ biome, x, z, yaw: Math.atan2(x, z) })),
      ...CRYSTAL_MONSTERS.map(([x, z]) => ({ biome: 'crystal', x, z, yaw: Math.atan2(x - 52, z + 50), under: true })),
    ],
    // Their numbers matter: see createQuests and PEOPLE.
    villagers: [
      ...VILLAGERS.map(([x, z], i) => ({ x, z, yaw: i * 2.1, folk: 'goblin' })),
      { ...SHOPKEEPER, yaw: Math.atan2(SHOPKEEPER.x, SHOPKEEPER.z), stays: true, folk: 'goblin' },
      ...KOBOLDS.map(([x, z], i) => ({ x, z, yaw: i * 1.7, folk: 'kobold', under: true, roam: 2.5 })),
      { x: TREE.x - 3, z: TREE.z - 9.6, yaw: 0.3, folk: 'gnome', roam: 2 },
      { x: TREE.x + 0.3, z: TREE.z - 4.4, y: deck, yaw: 0, folk: 'gnome', roam: 1 },
      { x: TREE.x + 0.6, z: TREE.z + 3.4, y: deck + OAK_FORT.decks[1].up - OAK_FORT.decks[0].up, yaw: 3, folk: 'gnome', roam: 0.5 },
      ...isle.owls,
    ],
    spawns: [-3.3, -1.1, 1.1, 3.3].map((x) => ({ x, y: 0, z: 10, yaw: 0 })),
  }), { props, pools, ice, stream, stairs: oakStairs(TREE, height(TREE.x, TREE.z)), streamWidth: STREAM_WIDTH, size: SIZE, aloft, ways });
  land.gates = createGates(land); // which sections of the map are open
  return land;
}

/** The name of the place a point belongs to, or null in the meadows between. */
export function placeAt(x, z, caves = null) {
  if (caves) return Object.entries(caves.shares(x, z)).find(([, share]) => share > 0.6)?.[0] ?? null;
  if (Math.hypot(x - TREE.x, z - TREE.z) < 12) return 'treehouse';
  if (Math.hypot(x, z) < VILLAGE_FLAT) return 'village';
  const b = biomes(x, z);
  return ['forest', 'snow', 'volcano'].find((k) => b[k] > 0.6) ?? null;
}
