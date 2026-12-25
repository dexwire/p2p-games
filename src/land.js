// The shape of the world: hills, biomes, paths, lava and everything that can be bumped into.
// No rendering here. environment.js draws what this file lays out, and sim.js walks on it.
import { edgeOf } from './sim.js';
import { mix, noise, random, smooth } from './noise.js';

const SIZE = 240; // the height map covers this many metres, one sample per metre
const HALF = SIZE / 2;
const CELL = 8;

export const PLACES = {
  village: { x: 0, z: 0, name: 'Pebblebrook' },
  forest: { x: -64, z: 26, name: 'The Old Oakwood' },
  snow: { x: -2, z: -74, name: 'Frostpeak' },
  volcano: { x: 74, z: 20, name: 'Cinder Mountain' },
};
const { forest: GROVE, snow: PEAK, volcano: VOLCANO } = PLACES;

/** Anything the game can be played on. The defaults make a small flat field, which the tests use. */
export class Land {
  #cells = new Map();
  #none = [];

  constructor({ radius = 18, height, lava, colliders = [], village = { x: 1e6, z: 1e6, r: 0 }, camps = [{ x: 0, z: 0 }], monsters = [], villagers = [], spawns = [] } = {}) {
    Object.assign(this, { radius, village, camps, monsters, villagers, spawns, colliders });
    if (height) this.height = height;
    if (lava) this.lava = lava;
    for (const c of colliders) {
      // Listed in every cell it comes close to, so one lookup finds it.
      const reach = (c.r ?? Math.hypot(c.w, c.d) / 2) + 1.5;
      for (let i = Math.floor((c.x - reach) / CELL); i <= Math.floor((c.x + reach) / CELL); i++) {
        for (let j = Math.floor((c.z - reach) / CELL); j <= Math.floor((c.z + reach) / CELL); j++) {
          const key = i * 1000 + j;
          if (!this.#cells.has(key)) this.#cells.set(key, []);
          this.#cells.get(key).push(c);
        }
      }
    }
  }

  height() { return 0; }

  /** In lava: the direction out of it. Otherwise null. */
  lava() { return null; }

  /** Obstacles around a point: { x, z, r } or { x, z, w, d, yaw }, and top, the height of the upper side. */
  near(x, z) {
    return this.#cells.get(Math.floor(x / CELL) * 1000 + Math.floor(z / CELL)) ?? this.#none;
  }

  /** True when a ball here would touch the ground or an obstacle. Used by the cameras. */
  solid(x, y, z, size) {
    if (y - size < this.height(x, z)) return true;
    return this.near(x, z).some((c) => y - size < c.top && edgeOf(c, x, z).dist < size);
  }
}

/** How much of each biome a point belongs to, from 0 to 1. What is left over is meadow. */
export function biomes(x, z) {
  const warp = (noise(x * 0.045 + 80, z * 0.045 + 80) - 0.5) * 26;
  const share = (p, r) => smooth(r + 6, r - 8, Math.hypot(x - p.x, z - p.z) + warp);
  const forest = share(GROVE, 54);
  const snow = share(PEAK, 52);
  const volcano = share(VOLCANO, 49);
  const total = Math.max(1, forest + snow + volcano);
  return { forest: forest / total, snow: snow / total, volcano: volcano / total };
}

// Waypoints. They leave the village and end in the middle of each biome.
export const PATHS = [
  [[-8, 3], [-22, 9], [-36, 12], [-48, 22], [-62, 27], [-76, 34], [-84, 48]],
  [[0, -9], [-3, -24], [6, -36], [16, -48], [10, -60], [-8, -62], [-14, -72], [-3, -76]],
  [[9, 2], [24, 6], [38, 6], [48, 16], [50, 30], [60, 40], [74, 44]],
  [[0, 10], [2, 26], [-4, 42], [6, 58], [0, 76]],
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
  const n = SIZE + 1;
  const map = new Float32Array(n * n);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = i - HALF, z = j - HALF;
      let h = rawHeight(x, z);
      for (const c of [...camps, ice]) {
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
  const height = (x, z) => {
    const px = Math.min(SIZE - 0.001, Math.max(0, x + HALF)), pz = Math.min(SIZE - 0.001, Math.max(0, z + HALF));
    const i = Math.floor(px), j = Math.floor(pz);
    const u = px - i, v = pz - j;
    const a = map[j * n + i], d = map[j * n + i + 1], b = map[(j + 1) * n + i], c = map[(j + 1) * n + i + 1];
    return u + v <= 1 ? a + u * (d - a) + v * (b - a) : c + (1 - u) * (b - c) + (1 - v) * (d - c);
  };
  // Where the stream's surface lies at each of its points.
  const stream = STREAM.map(([x, z], i) => ({ x, z, y: height(x, z) + (i === STREAM.length - 1 ? 0.1 : 0.3) }));
  return { height, pools, ice, camps, stream };
}

// ---------------------------------------------------------------- Things in the world

const HOUSES = [[-62, 17.5], [-24, 18.5], [42, 18], [125, 18], [186, 19.5], [228, 17.5]].map(([degrees, r], i) => {
  const a = (degrees * Math.PI) / 180;
  const x = Math.cos(a) * r, z = Math.sin(a) * r;
  // The door faces the well.
  return { kind: 'house', x, z, yaw: Math.atan2(x, z), w: 5.2 + (i % 3) * 0.7, d: 4.6 + (i % 2) * 0.6, seed: i };
});

const MONSTERS = [
  ['forest', -52, 32], ['forest', -66, 14], ['forest', -76, 42], ['forest', -60, 52], ['forest', -86, 20],
  ['snow', 12, -52], ['snow', -14, -66], ['snow', -32, -72], ['snow', 6, -84],
  ['volcano', 47, 22], ['volcano', 62, 46], ['volcano', 60, -12], ['volcano', 90, 30],
];

const VILLAGERS = [[-5, -5], [6, -4], [9, 9], [-9, 9], [-12, -1], [13, -1], [17, -3], [-3, 21], [2, 4]];
// Stays by the stall with the hats.
const SHOPKEEPER = { x: -9.8, z: -5.6 };

export function createLand() {
  const { height, pools, ice, camps, stream } = createHeights();
  const rand = random(2024);
  const props = []; // drawn by environment.js
  const colliders = [];
  const taken = []; // { x, z, r } that new things must keep clear of

  const free = (x, z, r) => taken.every((t) => Math.hypot(t.x - x, t.z - z) > t.r + r);
  const put = (prop, collider) => {
    const y = height(prop.x, prop.z);
    props.push({ y, yaw: rand() * Math.PI * 2, scale: 1, ...prop });
    if (collider) {
      colliders.push({ x: prop.x, z: prop.z, ...collider, top: collider.tall === undefined ? Infinity : y + collider.tall });
    }
    return y;
  };

  // Village
  taken.push({ x: 0, z: 0, r: VILLAGE_FLAT });
  put({ kind: 'well', x: 0, z: 0, yaw: 0 }, { r: 1.35, tall: 1 });
  for (const h of HOUSES) put(h, { w: h.w, d: h.d, yaw: h.yaw });
  put({ kind: 'windmill', x: 11, z: 23.5, yaw: Math.atan2(11, 23.5) }, { r: 2.5 });
  put({ kind: 'stall', x: -8.5, z: -8, yaw: 0.8, seed: 0 }, { w: 3, d: 1.5, yaw: 0.8, tall: 1.05 });
  put({ kind: 'stall', x: 8.5, z: -9.5, yaw: -0.7, seed: 1 }, { w: 3, d: 1.5, yaw: -0.7, tall: 1.05 });
  for (const [x, z, s] of [[-13, 6.5, 1], [12.5, 5.5, 0.8], [13.2, 6.6, 0.7], [-6.5, -12.5, 0.9]]) put({ kind: 'barrel', x, z, scale: s }, { r: 0.45 * s, tall: 1 * s });
  for (const [x, z] of [[-6, 6], [6, 6], [-6, -4.5], [6.5, -5.5], [-19, 7], [18, 4], [-1.5, -17], [3, 21]]) put({ kind: 'lantern', x, z, yaw: 0 }, { r: 0.18 });
  // Garden fences beside the south path
  for (let i = 0; i < 6; i++) {
    for (const [x, z, yaw] of [[-16 + i * 2, 25, 0], [-17, 26 + i * 2, Math.PI / 2], [-5, 28 + i * 2, Math.PI / 2]]) {
      put({ kind: 'fence', x, z, yaw }, { w: 2, d: 0.2, yaw, tall: 0.95 });
    }
  }
  taken.push({ x: -11, z: 31, r: 9 });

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

  const slope = (x, z) => Math.hypot(height(x + 1, z) - height(x - 1, z), height(x, z + 1) - height(x, z - 1)) / 2;

  // Scatter: tries random spots until enough of them suit. Nothing grows on a cliff.
  const scatter = (kind, count, gap, suits, make) => {
    let made = 0;
    for (let tries = 0; made < count && tries < count * 60; tries++) {
      const a = rand() * Math.PI * 2, r = Math.sqrt(rand()) * 104;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      const b = biomes(x, z);
      b.meadow = 1 - b.forest - b.snow - b.volcano;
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

  return Object.assign(new Land({
    radius: 109, height, lava, colliders,
    village: { x: 0, z: 0, r: VILLAGE_FLAT + 1 },
    // The village camp is in front of the well.
    camps: camps.map((c, i) => (i ? c : { ...c, z: 7 })),
    monsters: MONSTERS.map(([biome, x, z]) => ({ biome, x, z, yaw: Math.atan2(x, z) })),
    villagers: [...VILLAGERS.map(([x, z], i) => ({ x, z, yaw: i * 2.1 })), { ...SHOPKEEPER, yaw: Math.atan2(SHOPKEEPER.x, SHOPKEEPER.z), stays: true }],
    spawns: [-3.3, -1.1, 1.1, 3.3].map((x) => ({ x, y: 0, z: 10, yaw: 0 })),
  }), { props, pools, ice, stream, streamWidth: STREAM_WIDTH, size: SIZE });
}

/** The name of the place a point belongs to, or null in the meadows between. */
export function placeAt(x, z) {
  if (Math.hypot(x, z) < VILLAGE_FLAT) return 'village';
  const b = biomes(x, z);
  return ['forest', 'snow', 'volcano'].find((k) => b[k] > 0.6) ?? null;
}
