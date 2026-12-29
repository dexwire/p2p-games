// The shape of the world: hills, biomes, paths, lava and everything that can be bumped into.
// No rendering here. environment.js draws what this file lays out, and sim.js walks on it.
import { CAMP_FLAT, PLACES, RADIUS, RIM, SIZE, TOWN_FLAT, VILLAGE_FLAT } from './atlas.js';
import { MOUTHS, createCaves } from './caves.js';
import { BALLOON_SPOT, ISLE, ISLES, SPRING, aloft, layIsland, layWays } from './island.js';
import { edgeOf, topOf } from './sim.js';
import { layMirror, layTown, layTrophies } from './town.js';
import { createGates } from './zones.js';
import { mix, noise, random, smooth } from './noise.js';

export { PLACES };
const HALF = SIZE / 2;
const CELL = 8;
const { town: TOWN, village: VILLAGE, farm: FARM, snowcamp: SNOWCAMP, redcamp: REDCAMP, redtop: REDTOP, forest: GROVE, swamp: MIRE, snow: PEAK, desert: DUNES, canyon: CANYON, volcano: VOLCANO, hills: DOWNS, treehouse: TREE } = PLACES;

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

  /** The name of the owls' island that a point is on, or in the air around. Otherwise null. */
  aloft() { return null; }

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

  /** True when a camera here would be in the rock of a cave, or so close that it looks through. */
  buried(x, y, z, size) {
    if (!this.under(x, y, z)) return false;
    const c = this.caves.sample(x, z);
    return c.roofed && this.caves.skin(x, y, z, c) > -size;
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

const BIOMES = [['forest', GROVE], ['swamp', MIRE], ['snow', PEAK], ['desert', DUNES], ['canyon', CANYON], ['volcano', VOLCANO], ['meadow', DOWNS]];

/** How much of each biome a point belongs to, from 0 to 1. The meadow covers the hills and the land around the town. */
export function biomes(x, z) {
  const share = { forest: 0, swamp: 0, snow: 0, desert: 0, canyon: 0, volcano: 0, meadow: 0 };
  const wild = smooth(52, 64, Math.hypot(x, z) + (noise(x * 0.06 + 20, z * 0.06 + 50) - 0.5) * 12);
  // Each point goes to the closest middle, with ragged edges.
  const far = BIOMES.map(([, p]) => Math.hypot(x - p.x, z - p.z));
  const close = Math.min(...far);
  let least = Infinity;
  far.forEach((d, i) => {
    if (d - close > 40) far[i] = Infinity;
    else least = Math.min(least, far[i] = d + (noise(x * 0.045 + 80 + i * 31, z * 0.045 + 80) - 0.5) * 24);
  });
  let total = 0;
  BIOMES.forEach(([name], i) => { total += share[name] = smooth(12, 0, far[i] - least); });
  for (const name in share) share[name] *= wild / total;
  share.meadow += 1 - wild;
  return share;
}

// Waypoints. They leave the town through its seven gates and end in the middle of each biome.
export const PATHS = [
  // Forest, and to the caves below it
  [[-9, -3], [-22, -8], [-35, -12], [-60, -20], [-84, -27.5], [-105.9, -25.1], [-129.8, -35.5], [-124.2, -64.7], [-117.4, -86], [-121.5, -99.6], [-133.7, -99.7]],
  [[-84, -27.5], [-89.6, -37.7], [-95.6, -40.6]],
  [[-117.4, -86], [-122.9, -89.2]],
  [[-105.9, -25.1], [-131.1, -5], [-149, 10], [-160.2, 9.7]],
  // Swamp, with the goblins, and from there to the forest and to the snow
  [[-5, -6], [-11, -17], [-12.7, -34.8], [-20, -56], [-34, -76], [-41, -98], [-50.5, -110], [-48, -128], [-56, -150], [-62, -168], [-50, -190], [-28, -194]],
  [[-34, -76], [-62, -92], [-92, -92], [-117.4, -86]],
  [[-56, -150], [-44, -149], [-32.7, -151]],
  [[-43, -101], [-20, -114], [4, -110], [14.7, -114.5]],
  // Snow
  [[7, -6], [14, -19], [20.2, -31], [34, -50], [52, -60], [84.8, -49.8], [107, -54.5], [113.9, -76.3], [106.4, -97.8], [102.2, -124.4], [83.4, -124.7]],
  [[52, -60], [61, -62], [64, -70.5], [73.8, -71.3]],
  [[34, -50], [45, -68], [50, -82], [35.5, -91.4], [14.7, -114.5], [16.6, -139.4], [31.4, -154.9]],
  // Desert
  [[9, 0], [22, 0], [37, 0], [60, 0], [84.1, 0.7], [98.1, -22.3], [117.2, -58.8], [145.6, -62.5], [178.5, -47.7]],
  [[84.1, 0.7], [97.3, 11.8], [103.5, 21.3], [110.1, 19.5]],
  [[103.5, 21.3], [115.2, 37.4], [125.7, 44.3], [145.9, 54], [165.9, 55.6], [181.6, 44.7]],
  // Canyon, with ways out to the desert and to the volcano
  [[5, 5], [7, 15.5], [14, 21.5], [23.3, 28.8], [38, 47], [52, 66], [61, 73], [66, 84], [80, 96], [94, 116], [92, 140], [104, 160], [112, 176]],
  [[80, 96], [104, 90], [112, 72], [120, 58], [125.7, 44.3]],
  [[104, 90], [126, 98], [146, 108]],
  [[94, 116], [118, 126]],
  [[92, 140], [66, 146], [44, 152], [26.9, 172.5]],
  // Volcano, and to the hot spring
  [[0, 5], [-4, 22], [-6.4, 36.4], [-11, 62], [-20, 80], [-32.4, 98.6], [-42.7, 115.9], [-54.7, 134.6], [-51.3, 160.4], [-36.4, 180.6], [-38.3, 191.8], [-45.7, 198.3], [-51.1, 198]],
  [[-20, 80], [-15, 90], [-11.7, 96.1]],
  [[-38.3, 191.8], [-21.6, 196.3], [0.7, 195.6], [20.2, 187], [26.9, 172.5], [23.2, 168.6]],
  [[-42.7, 115.9], [-60, 115], [-73, 114]],
  // Hills: the farm, and on to the open field below the island
  [[-8, 5], [-31.7, 19], [-52, 31], [-73.1, 43.2], [-91, 54.5]],
  [[-104, 59.6], [-125.7, 62.2], [-140.2, 71.1], [-152.3, 77.3]],
  [[-104, 62], [-100, 86], [-86, 106], [-80, 111]],
];

// The way up to the kobolds on the plateau: a ramp through the cliff. [x, height, z]
const RAMP = [[104, 0.4, 90.5], [95.5, 6.4, 81.5], [86, 13, 71]];

function toSegment(x, z, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
  const px = ax + dx * t, pz = az + dz * t;
  return { d: Math.hypot(x - px, z - pz), x: px, z: pz, t };
}

// Which pieces of the paths can be the closest one, for every square of the map. Worked out when first asked for.
const STRETCH = 16, stretches = new Map();
const pieces = PATHS.flatMap((path) => path.slice(1).map((to, i) => [...path[i], ...to]));
function piecesNear(i, j) {
  const far = pieces.map((p) => toSegment((i + 0.5) * STRETCH, (j + 0.5) * STRETCH, ...p).d);
  const most = Math.min(...far) + STRETCH * 1.42; // a square's diagonal
  return pieces.filter((_, k) => far[k] <= most);
}

export function pathDistance(x, z) {
  const i = Math.floor(x / STRETCH), j = Math.floor(z / STRETCH), key = i * 1000 + j;
  let close = stretches.get(key);
  if (!close) stretches.set(key, close = piecesNear(i, j));
  let best = Infinity;
  for (const [ax, az, bx, bz] of close) best = Math.min(best, toSegment(x, z, ax, az, bx, bz).d);
  return best;
}

/** The closest spot of the ramp: { d: metres to it, y: how high it is there }. */
function toRamp(x, z) {
  let best = { d: Infinity };
  if (x < 74 || x > 114 || z < 60 || z > 100) return best;
  for (let i = 1; i < RAMP.length; i++) {
    const [ax, ay, az] = RAMP[i - 1], [bx, by, bz] = RAMP[i], s = toSegment(x, z, ax, az, bx, bz);
    if (s.d < best.d) best = { d: s.d, y: mix(ay, by, s.t) };
  }
  return best;
}
/** Metres to the closest place where the ground is trodden. */
export const trodden = (x, z) => Math.min(pathDistance(x, z), toRamp(x, z).d);

// ---------------------------------------------------------------- Heights

// Wide places in the canyon, for monsters and camps
const HOLLOWS = [[56, 78, 8], [98, 149, 8], [84, 104, 9], [126, 98, 10], [66, 146, 9], [110, 170, 9], [118, 126, 17], [40, 50, 10], [148, 108, 9]].map(([x, z, r]) => ({ x, z, r }));

function rawHeight(x, z) {
  const r = Math.hypot(x, z);
  const calm = smooth(TOWN_FLAT, 72, r) * smooth(VILLAGE_FLAT, 58, Math.hypot(x - VILLAGE.x, z - VILLAGE.z)) * smooth(VILLAGE_FLAT, 58, Math.hypot(x - FARM.x, z - FARM.z));
  const b = biomes(x, z);
  let h = (noise(x * 0.028 + 30, z * 0.028 + 30) - 0.42) * 7 * (1 - b.desert * 0.7 - b.swamp * 0.8 - b.canyon * 0.6) + (noise(x * 0.09 + 60, z * 0.09 + 60) - 0.5) * 1.6 * (1 - b.desert);
  // Round hills, one behind the other
  h += b.meadow * Math.max(0, noise(x * 0.034 + 12, z * 0.034 + 71) - 0.2) * 17;
  if (b.desert > 0) {
    // Long dunes with a steep side, and tables of red rock between them. Those keep off the paths.
    const wave = x * 0.17 + z * 0.09 + noise(x * 0.025 + 7, z * 0.025 + 7) * 9;
    h += b.desert * (1.7 + 1.5 * Math.sin(wave + 0.5 * Math.sin(wave)));
    const table = smooth(0.66, 0.72, noise(x * 0.04 + 133, z * 0.04 + 17));
    if (table > 0) h += b.desert * table * 8 * smooth(8, 13, pathDistance(x, z)) * smooth(13, 20, Math.hypot(x - POND.x, z - POND.z));
  }
  // The swamp lies low.
  h -= b.swamp * 1.2;
  if (b.canyon > 0) {
    // Tables of red clay in two steps, with a winding canyon between them. The paths run along its floor.
    const spot = Math.min(...HOLLOWS.map((c) => Math.hypot(x - c.x, z - c.z) - c.r));
    const wall = Math.min(pathDistance(x, z), spot + 7) + (noise(x * 0.07 + 31, z * 0.07 + 88) - 0.5) * 7;
    h += b.canyon * (smooth(8, 10.5, wall) * 6 + smooth(14.5, 17, wall) * 6);
  }
  h *= calm;

  // Frostpeak: a broad mountain with folds in its sides.
  const toPeak = Math.hypot(x - PEAK.x, z - PEAK.z);
  const folds = Math.abs(noise(x * 0.05 + 10, z * 0.05 + 10) - 0.5) * 2;
  h += smooth(73, 4, toPeak) * 34 + folds * 6 * smooth(72, 46, toPeak) * smooth(3, 20, toPeak);

  // Cinder Mountain: a cone with a crater.
  const toCone = Math.hypot(x - VOLCANO.x, z - VOLCANO.z);
  h += 28 * smooth(62, 12, toCone) - 7 * smooth(15.5, 9.5, toCone);

  // Cliffs all around close the valley.
  const edge = Math.max(0, r - RIM + (noise(x * 0.05, z * 0.05) - 0.5) * 7);
  h += Math.min(edge ** 1.5 * 0.85, 22 + noise(x * 0.06 + 5, z * 0.06 + 5) * 16);
  return h;
}

// Flat places cut into the slopes: lava pools, the crater lake, a frozen lake, an oasis and the camps.
const POOLS = [
  { x: VOLCANO.x, z: VOLCANO.z, r: 9 },
  { x: 12.3, z: 128.2, r: 4.6 },
  { x: 1.7, z: 103.4, r: 3.6 },
  { x: -4.1, z: 182.4, r: 5 },
  { x: -74.9, z: 145, r: 3.6 },
];
const ICE = { x: 34.7, z: -115.8, r: 12 };
const POND = { x: 183.8, z: 9, r: 8 };
// Murky pools in the swamp. Heroes can wade through them.
const BOGS = [[-14, -92, 7.5], [-79, -112, 6], [-14, -166, 7], [-88, -172, 9], [-98, -136, 6.5], [-38, -208, 7], [4, -136, 6], [-56, -72, 5], [-8, -182, 6.5], [-68, -194, 6]].map(([x, z, r]) => ({ x, z, r }));
const CAMPS = [
  { ...TOWN, r: 0 }, { ...VILLAGE, r: 0 }, { ...SNOWCAMP, r: 0 }, { ...REDCAMP, r: 0 }, { ...REDTOP, r: 0 },
  { x: -94.8, z: -18.7, r: 4 }, { x: -167, z: -92.5, r: 4 }, // forest
  { x: -30, z: -84, r: 4 }, { x: -70, z: -160, r: 4 }, // swamp
  { x: 87.5, z: -57.6, r: 4 }, { x: 31, z: -139.6, r: 4 }, // snow
  { x: 96.8, z: -6.3, r: 4 }, { x: 155.2, z: 62.8, r: 4 }, // desert
  { x: 56, z: 78, r: 4 }, { x: 98, z: 149, r: 4 }, // canyon
  { x: -12.9, z: 90, r: 4 }, { x: -50.6, z: 182.8, r: 4 }, // volcano
  { x: -143.2, z: 83.8, r: 0 }, // hills, on the lawn
];
// Level ground: for the gnomes, to practise on, for the three small tribes and around the hot spring.
const LAWNS = [{ x: TREE.x, z: TREE.z, r: 9.5 }, { x: -151, z: 75.4, r: 13, soft: 20, y: 5 }, { x: SNOWCAMP.x, z: SNOWCAMP.z, r: CAMP_FLAT, soft: 24 }, { x: REDCAMP.x, z: REDCAMP.z, r: CAMP_FLAT, soft: 16 }, { x: REDTOP.x, z: REDTOP.z, r: 10, soft: 14, y: 13 }, { x: SPRING.x, z: SPRING.z, r: 5, soft: 14 }];

// A stream from below the rim down to the second pool.
const STREAM = Array.from({ length: 18 }, (_, i) => {
  const t = i / 17;
  return [mix(-12, 9.2, t) + Math.sin(t * 7) * 0.8, mix(140.1, 130.1, t) + Math.sin(t * 5 + 1) * 1.6];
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

const nearStream = (x, z) => x > -20 && x < 18 && z > 122 && z < 148;

function createHeights() {
  const pools = POOLS.map((p) => ({ ...p, y: rawHeight(p.x, p.z) }));
  const ice = { ...ICE, y: rawHeight(ICE.x, ICE.z) };
  const camps = CAMPS.map((c) => ({ ...c, y: rawHeight(c.x, c.z) }));
  const lawns = LAWNS.map((c) => ({ y: rawHeight(c.x, c.z), ...c }));
  const pond = { ...POND, y: rawHeight(POND.x, POND.z) };
  const bogs = BOGS.map((p) => ({ ...p, y: rawHeight(p.x, p.z) }));
  const flats = [...lawns, ...camps, ice, { ...pond, r: pond.r + 2 }, ...bogs.map((p) => ({ ...p, r: p.r + 1, soft: 7 }))];
  const n = SIZE + 1;
  const map = new Float32Array(n * n);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = i - HALF, z = j - HALF;
      let h = rawHeight(x, z);
      for (const c of flats) {
        const edge = c.soft ? Math.max(c.soft, c.r + 6) : c.r + 9;
        if (!c.r || Math.abs(x - c.x) > edge || Math.abs(z - c.z) > edge) continue;
        h = mix(c.y, h, smooth(c.r, edge, Math.hypot(x - c.x, z - c.z)));
      }
      const ramp = toRamp(x, z);
      if (ramp.d < 6) h = mix(ramp.y, h, smooth(3.2, 6, ramp.d));
      h -= smooth(pond.r, pond.r - 4, Math.hypot(x - pond.x, z - pond.z));
      for (const p of bogs) if (Math.abs(x - p.x) < 12 && Math.abs(z - p.z) < 12) h -= 0.8 * smooth(p.r, p.r - 3, Math.hypot(x - p.x, z - p.z));
      const s = nearStream(x, z) ? toStream(x, z) : { d: Infinity };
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
  return { height, caves, pools, ice, pond, bogs, camps, stream };
}

// ---------------------------------------------------------------- Things in the world

/** Around the goblins' fire. */
const near = (x, z) => ({ x: VILLAGE.x + x, z: VILLAGE.z + z });
const onFarm = (x, z) => ({ x: FARM.x + x, z: FARM.z + z });
const HOUSES = [[-62, 17.5], [-24, 18.5], [36, 18], [76, 19], [138, 18], [180, 19.5], [222, 17.5]].map(([degrees, r], i) => {
  const a = (degrees * Math.PI) / 180;
  const x = Math.cos(a) * r, z = Math.sin(a) * r;
  // The door faces the fire.
  return { kind: 'house', ...near(x, z), yaw: Math.atan2(x, z), scale: 1.05 + (i % 3) * 0.1, seed: i % 6 };
});
/** Houses of a small tribe in a ring around its fire. list: [angle, metres out, size] */
const ringOf = (kind, middle, list, look) => list.map(([degrees, out, scale], i) => {
  const a = (degrees * Math.PI) / 180, x = Math.cos(a) * out, z = Math.sin(a) * out;
  return { kind, x: middle.x + x, z: middle.z + z, yaw: Math.atan2(x, z), scale, seed: i, look };
});
const SNOW_HOUSES = ringOf('house', SNOWCAMP, [[-60, 10.5, 1], [10, 11, 0.95], [75, 10.5, 1.05]], 'snow');
const CLAY_HOUSES = ringOf('burrow', REDCAMP, [[-20, 11, 1.25], [50, 11, 1.1], [120, 10.8, 1.3]]);
const TOP_HOUSES = ringOf('burrow', REDTOP, [[178, 9.4, 1.15], [248, 9.6, 1.3], [322, 9.2, 1.05]]);
// The farm in the hills
const FARM_HOUSES = [[-13, 11, 1, 2], [17, 6, 0.9, 0]].map(([x, z, scale, seed]) => ({ kind: 'house', x: FARM.x + x, z: FARM.z + z, yaw: Math.atan2(x, z), scale, seed }));

// What stands on the great oak of the gnomes: two round floors, each with stairs around the trunk.
// up: height of the floor. r: its size. stairs: how far out they run, where they start (an angle) and their width.
export const OAK_FORT = {
  trunk: 2.6,
  foot: { r: 3.4, up: 3.9 }, // it is thicker at the bottom, up to this height
  decks: [
    { up: 4.6, r: 6.8, steps: 17, stairs: { r: 7.75, from: -2.2, wide: 1.8 } },
    { up: 8.4, r: 4.5, steps: 14, stairs: { r: 5.3, from: 1.0, wide: 1.5 } },
  ],
  step: 0.76, // metres from one step to the next
  hut: { angle: 0.15, out: 4.55, r: 1.25 },
  drum: { angle: -0.3, out: 8.4 }, // where the path arrives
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

const MONSTERS = Object.entries({
  forest: [[-116.5, -15.3], [-148.6, -26.5], [-107.8, -63.3], [-163.6, -70.8], [-147.4, -109.7], [-187.9, -44.7], [-185.5, -81.5]],
  swamp: [[-22, -72], [-58, -84], [-10, -113], [-88, -152], [-58, -186], [-18, -196], [-8, -152]],
  snow: [[112.9, -67.4], [51.4, -106], [115, -125.6], [57.8, -129.4], [133.9, -77.6], [96.2, -166.5], [42.9, -172.5]],
  desert: [[88, 27.1], [134, -10], [146, -48], [176.2, -67.9], [201.6, -11.6], [141.1, 39.5], [184, -41.2]],
  canyon: [[42, 52], [84, 104], [126, 98], [148, 108], [68, 146], [110, 170], [112, 74]],
  volcano: [[-36, 99.1], [-4, 120.6], [-55.2, 116.7], [0.6, 158.1], [-58.1, 170.4], [-29.7, 194.7], [19.1, 146.8]],
}).flatMap(([biome, spots]) => spots.map(([x, z]) => [biome, x, z]));

/** The pyramid: its lowest step is this wide, and each one further in. */
export const PYRAMID = { wide: 18, in: 2.4, steps: 7, step: 1 };

const DRUM = 15.5; // how fast a drum throws heroes up: about 5 m
const HIGH_DRUM = 23.5; // the one at the windmill: about 11 m
const OAK_DRUM = 19; // and the one at the gnomes' oak: about 7 m, over the railing of the lower floor

/** Heights in the well above the ground, and the steps up to its rim. */
export const WELL = { floor: 0.2, water: 0.62, rim: 0.86, wide: 1.1, steps: [{ z: 2.31, top: 0.28 }, { z: 1.93, top: 0.57 }, { z: 1.55, top: 0.86 }] };

// One of them stands at the foot of the volcano and warns everyone.
const LOOKOUT = { x: -19, z: 87, roam: 1.5 };
const VILLAGERS = [[-5, -5], [6, -4], [9, 9], [-9, 9], [-12, -1], [13, -1], [17, -3], [-3, 21], [2.4, 4]];
// Stays by the stall with the hats, in the town.
const SHOPKEEPER = { x: -9.8, z: -5.6 };
// Below the ground, measured from the middle of a room: what lives and stands in the caverns
const DEEP = {
  crystal: { monsters: [[-9, 14], [14, 9], [14, -9], [-3, -16], [-17, -2]], camp: [2, 19] },
  icecave: { monsters: [[-15, 1], [6.5, 13.8], [13.2, -9.3], [-8.8, -14]], camp: [-7.6, 13.5] },
  shrooms: { monsters: [[-13, 9], [10, -13], [-6, -16], [16, 0]], camp: [15, 13] },
  magma: { monsters: [[-12.3, -9.1], [9.1, -12.3], [12.3, 9.1], [-9.1, 12.3]], camp: [0, 0] },
  furnace: { monsters: [[-0.6, -5.8]] },
  gallery: { monsters: [[-0.6, -6.4]] },
  grotto: { monsters: [[-1, 15], [-15.5, 1], [-6, -16.5], [4, -16]], camp: [14.5, 5.5] },
  goldmine: { monsters: [[-11, 8], [3, 13.5], [12.5, 7], [-1, -12.5], [-13.5, -5]], camp: [9.5, -11.5] },
};
const KOBOLDS = [[-3.6, 3.8], [5.2, 4.4], [-5.8, -4.4], [3.6, -5.6]];
const HOLLOW_FOLK = [[-2.4, 3.6], [3.4, -2.6]]; // gnomes in their cavern
/** The cap of a giant mushroom: height of its edge, how far out that is, and how much higher the middle is. */
export const CAP = { up: 4.35, r: 2.35, tall: 1.5 };
const CAPS = [[12, 9, 1.15], [128, 8.6, 1], [178, 9, 1.2], [245, 8.8, 1.05]]; // and their houses: angle, metres out, size. The ways in are at 60 and 306 degrees
const DELVERS = [[-3.4, 3.4], [3.8, 3], [-3.6, -3.4], [3.2, -4]]; // the dark gnomes
const SLATES = [[20, 9.6, 1.15], [75, 9.8, 1], [212, 9.6, 1.2], [303, 9.6, 1.1], [338, 9.8, 1]]; // and their houses: angle, metres out, size. The way in is at 141 degrees
const FISHERS = [[-1.5, 4], [4, 1.4], [-2.8, -3.4], [2.6, -3.8]]; // the goblins by the water
const SHACKS = [[22, 8.6, 0.66], [232, 8.7, 0.7], [283, 8.9, 0.64], [334, 8.6, 0.68]]; // and their huts: angle, metres out, size
const HUTS = [[100, 10.6, 1.7], [182, 11, 1.8], [214, 11.2, 1.5], [280, 10.8, 1.7], [352, 11, 1.6]]; // angle, metres out, size

export function createLand() {
  const { height, caves, pools, ice, pond, bogs, camps, stream } = createHeights();
  let rand = random(2024);
  const deep = Object.entries(DEEP).map(([name, { monsters, camp }]) => {
    const { x, z, kind } = caves.rooms.find((c) => c.name === name);
    const from = ([dx, dz]) => ({ x: x + dx, z: z + dz });
    return { x, z, kind, monsters: monsters.map(from), camp: camp && from(camp) };
  });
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

  // Town. The water in the well comes up to the waist. Three steps lead over the rim.
  taken.push({ ...TOWN, r: TOWN_FLAT + 3 }, { ...VILLAGE, r: VILLAGE_FLAT }, { ...FARM, r: VILLAGE_FLAT }, { ...SNOWCAMP, r: CAMP_FLAT + 4 }, { ...REDCAMP, r: CAMP_FLAT + 4 }, { ...REDTOP, r: 12 });
  for (let i = 1; i < RAMP.length; i++) for (let t = 0; t <= 1; t += 0.125) taken.push({ x: mix(RAMP[i - 1][0], RAMP[i][0], t), z: mix(RAMP[i - 1][2], RAMP[i][2], t), r: 3.4 });
  const spring = put({ kind: 'well', x: 0, z: 0, yaw: 0 }, { r: 1, tall: WELL.floor });
  const waters = [{ x: 0, z: 0, r: 1.05, y: spring + WELL.water }, { x: pond.x, z: pond.z, r: pond.r - 1, y: pond.y - 0.2 }, ...bogs.map((p) => ({ x: p.x, z: p.z, r: p.r - 0.6, y: p.y - 0.18 })), ...caves.ponds.map((p) => ({ x: p.x, z: p.z, r: p.r - 0.2, y: p.y, under: true })), ...caves.mouths.filter((m) => m.look === 'waterfall').flatMap((m) => [false, true].map((under) => ({ x: m.x - m.dx * 3.3, z: m.z - m.dz * 3.3, r: 3, y: m.y + 0.12, under })))];
  for (let i = 0; i < 12; i++) {
    const yaw = (i * Math.PI) / 6;
    colliders.push({ x: Math.sin(yaw) * 1.2, z: Math.cos(yaw) * 1.2, w: 0.74, d: 0.3, yaw, top: spring + WELL.rim, thin: true });
  }
  for (const { z, top } of WELL.steps) colliders.push({ x: 0, z, w: WELL.wide, d: 0.42, top: spring + top, thin: true });
  colliders.push({ x: 0, z: 0, w: 3.1, d: 2, bottom: spring + 2.75, top: spring + 3.3, thin: true });
  const town = layTown(put, colliders);

  // The goblin village in the swamp
  for (const h of HOUSES) put(h, { r: 2.6 * h.scale, roof: [2.5 * h.scale, 5.2 * h.scale] });
  for (const [x, z, s] of [[-13, 6.5, 1], [12.5, 5.5, 0.8], [13.2, 6.6, 0.7], [-6.5, -12.5, 0.9]]) put({ kind: 'barrel', ...near(x, z), scale: s }, { r: 0.45 * s, tall: 1 * s });
  for (const [x, z] of [[-6, 6], [6, 6], [-6, -4.5], [6.5, -5.5], [-19, 7], [18, 4], [-1.5, -17], [3, 21]]) put({ kind: 'lantern', ...near(x, z), yaw: 0 }, { r: 0.18 });
  for (const [x, z, yaw] of [[-7.4, 14.2, 2.9], [7.4, 14.6, 3.4], [-15, 2, 1.5]]) put({ kind: 'totem', ...near(x, z), yaw, seed: x > 0 ? 1 : 0 }, { r: 0.4 });
  put({ kind: 'cauldron', ...near(6.8, 3.2), yaw: 0.5 }, { r: 0.75, tall: 1.1 });

  // The small tribes: goblins in the snow, and kobolds in the canyon and high above it
  for (const h of SNOW_HOUSES) put(h, { r: 2.6 * h.scale, roof: [2.5 * h.scale, 5.2 * h.scale] });
  for (const h of [...CLAY_HOUSES, ...TOP_HOUSES]) put(h, { r: 1.7 * h.scale, roof: [1.45 * h.scale, 2.35 * h.scale] });
  for (const [kind, camp, spots] of [['totem', SNOWCAMP, [[-5, -8.6]]], ['lantern', SNOWCAMP, [[-4, -4], [4.6, 4]]], ['barrel', SNOWCAMP, [[7, -4.4], [-1.5, -9.6]]], ['torch', REDCAMP, [[-5, -5], [5, -5], [0.5, 6]]], ['barrel', REDCAMP, [[5.8, 4.4], [-8.6, 3]]], ['torch', REDTOP, [[-4.6, 4.6], [5.4, 4.4]]], ['totem', REDTOP, [[9.6, 1.4]]], ['barrel', REDTOP, [[-8.4, 4.4], [-7.2, 5.4]]]]) {
    for (const [x, z] of spots) put({ kind, x: camp.x + x, z: camp.z + z, yaw: 2.6, scale: kind === 'barrel' ? 0.85 : 1, seed: 1 }, { r: kind === 'barrel' ? 0.38 : 0.2, ...(kind === 'barrel' && { tall: 0.85 }) });
  }

  // Coloured cloths on a rope, beside the way in and at the back
  for (const [x, z, yaw] of [[-7.5, 8.2, 0.5], [9.6, -1.6, 1.9], [-3.4, -10.4, 0.1]]) {
    const spot = { x: REDTOP.x + x, z: REDTOP.z + z };
    put({ kind: 'pennants', ...spot, yaw });
    for (const s of [-2.4, 2.4]) put({ kind: 'post', x: spot.x + Math.cos(yaw) * s, z: spot.z - Math.sin(yaw) * s, yaw: 0 }, { r: 0.16 });
  }

  // The farm in the hills: a windmill, two huts of the goblins who work there, and a garden with fences
  const mill = onFarm(11, 23.5);
  const foot = put({ kind: 'windmill', ...mill, yaw: Math.atan2(11, 23.5) }, { r: 2.5, tall: 1.95 });
  colliders.push({ ...mill, r: 1.95, top: foot + 8.3, peak: foot + 10.4 });
  for (const h of FARM_HOUSES) put(h, { r: 2.6 * h.scale, roof: [2.5 * h.scale, 5.2 * h.scale] });
  for (const [x, z, s] of [[14, 11, 1], [15, 12, 0.8], [-9, 14.5, 0.9]]) put({ kind: 'barrel', ...onFarm(x, z), scale: s }, { r: 0.45 * s, tall: s });
  for (const [x, z] of [[-6, 6], [8, 9]]) put({ kind: 'lantern', ...onFarm(x, z), yaw: 0 }, { r: 0.18 });
  for (let i = 0; i < 6; i++) {
    for (const [x, z, yaw] of [[-16 + i * 2, 25, 0], [-17, 26 + i * 2, Math.PI / 2], [-5, 28 + i * 2, Math.PI / 2]]) {
      put({ kind: 'fence', ...onFarm(x, z), yaw }, { w: 2, d: 0.2, yaw, tall: 0.95 });
    }
  }
  // A drum by each house, on whichever side has room
  for (const [homes, middle] of [[HOUSES, VILLAGE], [SNOW_HOUSES, SNOWCAMP], [FARM_HOUSES, FARM], [[{ ...mill, r: 2.7, speed: HIGH_DRUM }], FARM], [town.houses, TOWN]]) for (const h of homes) {
    const r = (h.r ?? 2.6 * h.scale) + 1.9, home = Math.atan2(middle.z - h.z, middle.x - h.x);
    const spots = [0.85, -0.85, 1.3, -1.3, 1.8, -1.8].map((a) => ({ x: h.x + Math.cos(home + a) * r, z: h.z + Math.sin(home + a) * r }));
    const busy = [...colliders, ...drums, { ...BALLOON_SPOT, r: 2.6 }];
    addDrum(spots.find((s) => busy.every((c) => edgeOf(c, s.x, s.z).dist > 1.7)), height, h.speed ?? DRUM);
  }
  addDrum({ x: TREE.x + Math.cos(OAK_FORT.drum.angle) * OAK_FORT.drum.out, z: TREE.z + Math.sin(OAK_FORT.drum.angle) * OAK_FORT.drum.out }, height, OAK_DRUM, 'drum', false);
  addDrum(town.drum, height, town.drum.speed, 'drum', false);
  taken.push({ ...onFarm(-11, 31), r: 9 });
  taken.push({ x: SPRING.x, z: SPRING.z, r: 8 }, { x: SPRING.x - 7, z: SPRING.z - 2, r: 5 }); // room to fly off
  props.push({ kind: 'hotspring', x: SPRING.x, y: height(SPRING.x, SPRING.z), z: SPRING.z, yaw: 0, scale: 1 });
  taken.push({ ...LAWNS[1], r: LAWNS[1].r - 2 });
  const isles = ISLES.map((isle) => {
    const laid = layIsland(isle);
    props.push(...laid.props);
    for (const spot of laid.drums) addDrum(spot, () => isle.top, DRUM);
    colliders.push(...laid.colliders);
    return laid;
  });
  const ways = layWays(height);
  for (const end of ways.balloon) props.push({ kind: 'landing', ...end, yaw: 0.5, scale: 1 });

  // Rocks frame every opening of the caves.
  for (const m of caves.mouths) {
    for (const out of [3, 8, 13]) taken.push({ x: m.x - m.dx * out, z: m.z - m.dz * out, r: m.r + 3 }); // room to look in
    taken.push({ x: m.x + m.dx * 3, z: m.z + m.dz * 3, r: m.r + 3 });
    if (m.look !== 'oak') props.push({ kind: 'cavemouth', x: m.x, y: m.y, z: m.z, yaw: Math.atan2(-m.dx, -m.dz), scale: m.r / 2.9, look: m.look }); // the trunk of the oak is a frame already
    for (const s of [-1, 1]) colliders.push({ x: m.x - m.dz * s * (m.r + 0.85), z: m.z + m.dx * s * (m.r + 0.85), r: 0.95, top: m.y + 5, under: 'both' });
    if (m.look === 'kobold') props.push(...[-1, 1].map((s) => ({ kind: 'torch', x: m.x - m.dx * 1.6 - m.dz * s * (m.r + 0.7), y: m.y, z: m.z - m.dz * 1.6 + m.dx * s * (m.r + 0.7), yaw: 0, scale: 1 })));
  }
  for (const room of caves.rooms) if (room.y > -9) taken.push({ x: room.x, z: room.z, r: room.r * 0.55 }); // no tall trees right on top

  let tools; // for the caves, handed on to the gold mine
  buildFort();
  furnishCaves();
  digGold();
  fillGrotto();

  // Camps, monsters' homes, lava and ice stay clear.
  for (const c of camps.slice(1)) {
    taken.push({ x: c.x, z: c.z, r: 4 });
    put({ kind: 'campfire', x: c.x, z: c.z }, { r: 0.6, tall: 0.4 });
    put({ kind: 'log', x: c.x + 2.6, z: c.z - 1.9, yaw: 0.6, scale: 0.55 }, { w: 2.4, d: 0.55, yaw: 0.6, tall: 0.5 });
  }
  for (const [, x, z] of MONSTERS) taken.push({ x, z, r: 3 });
  for (const p of [...pools, ice]) taken.push({ x: p.x, z: p.z, r: p.r + 1.5 });
  for (const p of bogs) taken.push({ x: p.x, z: p.z, r: p.r + 0.2 });
  for (const s of stream) taken.push({ x: s.x, z: s.z, r: 2.6 });

  // Ruins in the forest, with steps to jump on
  const ruin = (x, z, w, d, tall, kind = 'ruin') => {
    const y = height(x, z);
    colliders.push({ x, z, w, d, yaw: 0, top: y + tall });
    props.push({ kind, x, y, z, yaw: 0, scale: 1, w, d, tall });
  };
  for (const [x, z] of [[-196.9, -63.6], [-122, 3]]) {
    taken.push({ x, z, r: 8 });
    ruin(x, z, 6, 6, 1);
    ruin(x, z, 3, 3, 2.1);
    ruin(x + 5, z + 3, 2, 2, 1.2);
    ruin(x - 5.5, z - 3, 2, 2.6, 1.6);
  }
  // An old pyramid in the desert. Every step can be climbed with one jump.
  const tomb = { x: 160, z: -78, y: height(160, -78) };
  taken.push({ ...tomb, r: 13 });
  props.push({ kind: 'pyramid', ...tomb, yaw: 0, scale: 1 });
  for (let i = 0; i < PYRAMID.steps; i++) {
    const w = PYRAMID.wide - i * PYRAMID.in;
    colliders.push({ x: tomb.x, z: tomb.z, w, d: w, yaw: 0, top: tomb.y + 0.6 + i * PYRAMID.step });
  }
  // The oasis
  taken.push({ x: pond.x, z: pond.z, r: pond.r + 1 });
  props.push({ kind: 'pond', x: pond.x, y: pond.y - 0.2, z: pond.z, yaw: 0, scale: pond.r + 1 });
  for (let i = 0; i < 11; i++) {
    const a = i * 0.571 + rand() * 0.25, r = pond.r + 1.6 + rand() * 3, x = pond.x + Math.cos(a) * r, z = pond.z + Math.sin(a) * r;
    if (i % 4 !== 3) put({ kind: 'palm', x, z, scale: 0.85 + rand() * 0.4, seed: i % 3 }, { r: 0.35 });
    else put({ kind: 'bush', x, z, scale: 0.8, seed: 0 });
    taken.push({ x, z, r: 1.4 });
  }

  // The gnomes' oak. Steps are boxes in the air: you can walk up them, and below the high ones.
  function buildFort() {
    const { x, z } = TREE, y = height(x, z);
    taken.push({ x, z, r: 13 });
    props.push({ kind: 'oakfort', x, y, z, yaw: 0, scale: 1 });
    colliders.push({ x, z, r: OAK_FORT.trunk, top: y + 30, thin: true }, { x, z, r: OAK_FORT.foot.r, top: y + OAK_FORT.foot.up, thin: true });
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
        if (deck === OAK_FORT.decks[0] && Math.cos(a - OAK_FORT.drum.angle) > 0.96) continue; // and one where the drum throws heroes up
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
      const y = prop.hangs ? c.ceil : c.floor + (prop.lift ?? 0);
      props.push({ yaw: rand() * Math.PI * 2, scale: 1, ...prop, y, under: true });
      if (collider) colliders.push({ x: prop.x, z: prop.z, under: true, ...collider, top: collider.tall === undefined ? Infinity : y + collider.tall });
    };
    const kept = [];
    for (const { x, z, monsters, camp } of deep) {
      kept.push(...monsters.map((m) => ({ ...m, r: 2.4 })));
      if (!camp) continue;
      kept.push({ ...camp, r: 3.4 });
      below({ kind: 'campfire', ...camp }, { r: 0.6, tall: 0.4 });
    }
    const clear = (x, z, r) => kept.every((k) => Math.hypot(k.x - x, k.z - z) > k.r + r);
    const room = (name) => caves.rooms.find((c) => c.name === name);
    /** Puts many things into a room: big ones along the walls that are in the way, and small ones anywhere. make(x, z, big): its size. */
    const fill = (hall, big, small, sizes, make) => {
      for (let tries = 0, made = 0; tries < 4000 && made < big + small; tries++) {
        const a = rand() * Math.PI * 2, out = Math.sqrt(rand()) * (hall.r + 2);
        const x = hall.x + Math.cos(a) * out, z = hall.z + Math.sin(a) * out;
        const { d, roofed } = caves.sample(x, z);
        const large = made < big;
        const scale = large ? sizes[0] + rand() * sizes[1] : sizes[2] + rand() * sizes[3];
        if (!roofed || d > (large ? -0.5 : -0.4) || (large && d < -3.4) || !clear(x, z, large ? scale + 1 : scale) || (large && (onRoad(x, z) || onWay(x, z, scale)))) continue;
        make(x, z, scale, large, made);
        kept.push({ x, z, r: scale * 1.1 });
        made++;
      }
    };
    // The middle of a lair stays empty: room for the fight.
    const lair = (name) => { const hall = room(name); kept.push({ x: hall.x, z: hall.z, r: hall.r - 4.2 }); return hall; };
    const ceiling = (hall, count, make) => {
      for (let i = 0; i < count; i++) {
        const a = i * 2.39996, out = Math.sqrt(i / count) * (hall.r - 2.5);
        below({ hangs: true, x: hall.x + Math.cos(a) * out, z: hall.z + Math.sin(a) * out, seed: i % 5, ...make(i) });
      }
    };

    // The biggest crystal stands in the middle. Big clusters along the walls, small ones between
    const hall = room('crystal'), home = room('colony'), mine = room('mine');
    below({ kind: 'crystals', x: hall.x + 1, z: hall.z - 1, scale: 2.7, seed: 0 }, { r: 2.3 });
    kept.push({ x: hall.x + 1, z: hall.z - 1, r: 3.7 });
    fill(hall, 22, 44, [0.95, 0.85, 0.28, 0.3], (x, z, scale, big, i) => below({ kind: 'crystals', x, z, scale, seed: i % 5 }, big ? { r: 0.85 * scale } : null));
    ceiling(hall, 40, (i) => ({ kind: i % 3 ? 'stalactite' : 'crystals', scale: 0.7 + rand() * 0.9 }));
    const vault = lair('crystallair');
    fill(vault, 16, 24, [0.9, 0.7, 0.28, 0.3], (x, z, scale, big, i) => below({ kind: 'crystals', x, z, scale, seed: i % 5 }, big ? { r: 0.85 * scale } : null));
    ceiling(vault, 22, (i) => ({ kind: i % 2 ? 'stalactite' : 'crystals', scale: 0.6 + rand() * 0.6 }));

    // Ice: frozen pillars from the floor to the ceiling, spikes and icicles
    for (const cave of [room('icecave'), room('gallery'), lair('icelair')]) {
      const wide = cave.r > 15;
      for (const [x, z] of wide ? [[-6, -3], [7, 1], [-1, 8], [2, -9]] : cave.lair ? [] : [[6, -3.5]]) {
        below({ kind: 'icepillar', x: cave.x + x, z: cave.z + z, seed: 0, scale: cave.h / 14 }, { r: 1.5 * (cave.h / 14) });
        kept.push({ x: cave.x + x, z: cave.z + z, r: 2.6 });
      }
      fill(cave, wide ? 20 : cave.lair ? 14 : 8, wide ? 34 : 12, [0.8, 0.8, 0.25, 0.3], (x, z, scale, big, i) => below({ kind: 'icespikes', x, z, scale, seed: i % 3 }, big ? { r: 0.8 * scale } : null));
      ceiling(cave, wide ? 52 : 18, (i) => ({ kind: 'icicle', scale: 0.7 + rand() * 1.1, seed: i % 3 }));
    }

    // Mushrooms as big as trees, and flat ones that throw heroes into the air
    for (const cave of [room('shrooms'), room('grove'), lair('shroomlair')]) {
      if (cave.name === 'grove') buildHollow(cave);
      const wide = cave.r > 15;
      for (const [x, z, scale] of wide ? [[1, 0, 1.5], [-9, -3, 1.15], [7, 9, 1.1], [5, -7, 0.95], [-4, 9, 1]] : []) {
        plantShroom(cave.x + x, cave.z + z, scale, Math.abs(x) % 3);
        kept.push({ x: cave.x + x, z: cave.z + z, r: 2 * scale });
      }
      for (const [x, z] of wide ? [[-4, 3.5], [10, 1], [-10, -10], [0, 14]] : cave.lair ? [] : [[0.8, 6.4]]) {
        addDrum({ x: cave.x + x, z: cave.z + z }, (px, pz) => caves.sample(px, pz).floor, wide ? 18.5 : 14, 'bouncecap', false, true);
        kept.push({ x: cave.x + x, z: cave.z + z, r: 1.6 });
      }
      fill(cave, wide ? 20 : cave.lair ? 12 : 8, wide ? 60 : 22, [1.2, 0.9, 0.4, 0.5], (x, z, scale, big, i) => {
        if (big) plantShroom(x, z, scale * 0.42, i % 3);
        else below({ kind: i % 4 ? 'glowshroom' : 'mushroom', x, z, scale: scale * 1.3, seed: i % 2 });
      });
      ceiling(cave, wide ? 22 : 8, (i) => ({ kind: i % 2 ? 'stalactite' : 'glowvine', scale: 0.6 + rand() * 0.6 }));
    }

    // A stem in the way, and a round cap on it to walk on. The springy ones throw heroes up there.
    function plantShroom(x, z, scale, seed) {
      const { floor } = caves.sample(x, z), cap = CAP.up * scale;
      below({ kind: 'giantshroom', x, z, scale, seed }, { r: 0.62 * scale, tall: cap });
      colliders.push({ x, z, r: CAP.r * scale, bottom: floor + cap - 0.3 * scale, top: floor + cap, peak: floor + (CAP.up + CAP.tall) * scale, under: true });
    }

    // The small tribe of gnomes: houses in red caps around a fire
    function buildHollow(cave) {
      below({ kind: 'campfire', x: cave.x, z: cave.z }, { r: 0.6, tall: 0.4 });
      kept.push({ x: cave.x, z: cave.z, r: 3.4 });
      CAPS.forEach(([degrees, out, scale]) => {
        const a = (degrees * Math.PI) / 180, x = cave.x + Math.cos(a) * out, z = cave.z + Math.sin(a) * out;
        below({ kind: 'gnomehut', x, z, yaw: Math.atan2(x - cave.x, z - cave.z), scale }, { r: 1.25 * scale, tall: 2.6 * scale });
        kept.push({ x, z, r: 2 * scale });
      });
      for (const [x, z] of [[-3.4, -3], [3.2, 2.4]]) below({ kind: 'lantern', x: cave.x + x, z: cave.z + z, yaw: 0 }, { r: 0.18 });
    }

    // Fire: lakes of lava, some with more pouring in, black columns and crystals that glow like embers
    for (const lake of caves.lakes) {
      kept.push({ x: lake.x, z: lake.z, r: lake.r + 1.4 });
      if (lake.fall) colliders.push({ x: lake.x, z: lake.z, r: 1, under: true, top: Infinity });
    }
    for (const cave of [room('magma'), room('furnace'), lair('firelair')]) {
      const wide = cave.r > 15;
      fill(cave, wide ? 22 : 8, wide ? 30 : 10, [0.8, 0.8, 0.25, 0.3], (x, z, scale, big, i) => {
        const tall = 0.9 + rand() * 1.6;
        if (big && i % 2) below({ kind: 'basalt', x, z, tall }, { r: 0.85, tall });
        else below({ kind: 'crystals', x, z, scale, seed: 5 }, big ? { r: 0.85 * scale } : null);
      });
      ceiling(cave, wide ? 34 : 10, () => ({ kind: 'stalactite', scale: 0.7 + rand() * 0.8 }));
    }

    // Light for the way through the tunnels
    for (const t of caves.lamps) {
      const lit = caves.zoneAt(t.x, t.z), zone = caves.rooms.find((c) => c.zone === lit).kind, kobold = zone === 'crystal' && t.r < 2.5;
      const kind = kobold ? 'torch' : { crystal: 'crystals', icecave: 'icespikes', shrooms: 'glowshroom', magma: 'crystals', goldmine: 'goldvein', grotto: 'glowlily' }[zone];
      below({ kind, x: t.x, z: t.z, scale: kobold ? 1 : zone === 'shrooms' ? 0.9 : 0.45, seed: zone === 'magma' ? 5 : Math.floor(rand() * { crystals: 5, icespikes: 3, glowshroom: 2, torch: 1, goldvein: 3, glowlily: 3 }[kind]) });
    }

    // The colony: round huts around a fire, a forge, and lights
    const at = (degrees, out) => ({ x: home.x + Math.cos((degrees * Math.PI) / 180) * out, z: home.z + Math.sin((degrees * Math.PI) / 180) * out });
    below({ kind: 'campfire', x: home.x, z: home.z, scale: 1.3 }, { r: 0.8, tall: 0.5 });
    HUTS.forEach(([degrees, out, r], i) => {
      // The ceiling is low there, and a hero on the roof has to fit below it.
      const { x, z } = at(degrees, out);
      const { floor, ceil } = caves.sample(x, z), peak = Math.min(2.35 * (r / 1.7), ceil - floor - 1.8);
      below({ kind: 'burrow', x, z, yaw: Math.atan2(x - home.x, z - home.z), scale: r / 1.7, seed: i % 4 }, { r, tall: Math.min(1.45, peak), peak: floor + peak });
    });
    below({ kind: 'forge', ...at(62, 12), yaw: -1.08 }, { w: 1.6, d: 2.2, yaw: -1.08, tall: 1.2 });
    for (const a of [16, 78, 158, 198, 265, 296, 333]) below({ kind: 'torch', ...at(a, 12.6) }, { r: 0.15 });
    for (const [a, out, s] of [[70, 9, 0.9], [66, 8.4, 0.7], [165, 12, 0.8], [340, 8.4, 0.8]]) below({ kind: 'barrel', ...at(a, out), scale: s }, { r: 0.45 * s, tall: s });
    for (let i = 0; i < 18; i++) {
      const { x, z } = at(i * 21 + 9, 13.6);
      if (caves.sample(x, z).d < -0.3 && !onRoad(x, z)) below({ kind: 'glowshroom', x, z, scale: 0.7 + rand() * 0.5, seed: i % 2 });
    }
    ceiling(home, 16, () => ({ kind: 'stalactite', scale: 0.3 + rand() * 0.25 }));

    // The diggings: treasure, carts full of ore, and crystals still in the rock
    below({ kind: 'treasure', x: mine.x + 3, z: mine.z - 5, yaw: 0, scale: 1.5 }, { r: 1.6, tall: 1 });
    kept.push({ x: mine.x + 3, z: mine.z - 5, r: 2.4 });
    for (const [x, z, yaw] of [[5.5, 2, 0.4], [-2, -6.5, 1.9], [1, 5, 1.2]]) {
      below({ kind: 'orecart', x: mine.x + x, z: mine.z + z, yaw }, { w: 1.2, d: 1.8, yaw, tall: 1.1 });
      kept.push({ x: mine.x + x, z: mine.z + z, r: 1.6 });
    }
    for (const [x, z] of [[8, -2], [-5, 6.6], [-6, -5], [6, 7]]) below({ kind: 'torch', x: mine.x + x, z: mine.z + z }, { r: 0.15 });
    fill(mine, 5, 10, [0.6, 0.3, 0.25, 0.2], (x, z, scale, big, i) => below({ kind: 'crystals', x, z, scale, seed: i % 5 }, big ? { r: 0.85 * scale } : null));
    tools = { below, fill, ceiling, room, kept, lair };
  }

  // The gold mine, and the dark gnomes who dig there. Their rails run from the volcano through the great hall and down to their home.
  function digGold() {
    const { below, fill, ceiling, room, kept, lair } = tools;
    const hall = room('goldmine'), home = room('delve'), hoard = lair('goldlair');
    const way = caves.roads.find((t) => MOUTHS[t.from]?.look === 'mine'), down = caves.roads.find((t) => t.to === 'delve'), fire = caves.roads.find((t) => t.from === 'furnace' && t.to === 'goldmine');
    layRails([...way.points.slice(1), { x: hall.x - 2, z: hall.z + 1 }, ...down.points]);
    layRails([...fire.points].reverse());
    const cart = (x, z, yaw) => {
      below({ kind: 'goldcart', x, z, yaw }, { w: 1.2, d: 1.8, yaw, tall: 1.1 });
      kept.push({ x, z, r: 1.9 });
    };

    function layRails(line) {
      let left = 0;
      for (let k = 1; k < line.length; k++) {
        const a = line[k - 1], b = line[k], l = Math.hypot(b.x - a.x, b.z - a.z), dx = (b.x - a.x) / l, dz = (b.z - a.z) / l;
        let s = left;
        for (; s < l; s += 2) {
          const x = a.x + dx * s, z = a.z + dz * s, rise = caves.sample(x + dx, z + dz).floor - caves.sample(x - dx, z - dz).floor;
          below({ kind: 'rails', x, z, yaw: Math.atan2(-dx, -dz), tilt: Math.atan(rise / 2) });
        }
        left = s - l;
      }
    }

    // Timber holds up the tunnels.
    for (const t of caves.roads) {
      if (caves.rooms.find((c) => c.name === t.to).kind !== 'goldmine' && t.to !== 'delve') continue;
      let far = 5;
      for (let k = 1; k < t.points.length; k++) {
        const a = t.points[k - 1], b = t.points[k], l = Math.hypot(b.x - a.x, b.z - a.z);
        for (; far < l; far += 7) {
          const x = mix(a.x, b.x, far / l), z = mix(a.z, b.z, far / l), c = caves.sample(x, z);
          if (c.roofed && c.inside > 3) below({ kind: 'minegate', x, z, yaw: Math.atan2(b.x - a.x, b.z - a.z), wide: t.r, tall: t.h - 0.9 });
        }
        far -= l;
      }
    }

    // The great hall: platforms against the rock, carts beside the rails, and gold everywhere
    for (const [degrees, out] of [[75, 17], [46, 17.2], [283, 17], [322, 17.2]]) {
      const a = (degrees * Math.PI) / 180, x = hall.x + Math.cos(a) * out, z = hall.z + Math.sin(a) * out, yaw = Math.atan2(Math.cos(a), Math.sin(a));
      below({ kind: 'scaffold', x, z, yaw }, { w: 3.1, d: 1.8, yaw, tall: 1.81 });
      kept.push({ x, z, r: 2.6 });
    }
    for (const [x, z, yaw] of [[-7, 4.4, 1.3], [5, -5.6, 1.9], [7.5, 2.5, 0.5]]) cart(hall.x + x, hall.z + z, yaw);
    below({ kind: 'goldvein', x: hall.x + 1, z: hall.z + 6, scale: 2.3, seed: 0 }, { r: 2.2 });
    kept.push({ x: hall.x + 1, z: hall.z + 6, r: 3.4 });
    for (const [x, z] of [[-5, -2.4], [4, -2], [12, 0.6], [-11, 1.8]]) {
      below({ kind: 'lantern', x: hall.x + x, z: hall.z + z, yaw: 0 }, { r: 0.18 });
      kept.push({ x: hall.x + x, z: hall.z + z, r: 0.8 });
    }
    fill(hall, 16, 26, [0.8, 0.6, 0.3, 0.25], (x, z, scale, big, i) => below({ kind: 'goldvein', x, z, scale, seed: i % 3 }, big ? { r: 0.85 * scale } : null));
    ceiling(hall, 34, (i) => ({ kind: i % 4 ? 'stalactite' : 'goldvein', scale: 0.7 + rand() * 0.8, seed: i % (i % 4 ? 5 : 3) }));

    // Gloomdelve: houses hewn from slate around a fire, and the melting pot
    below({ kind: 'campfire', x: home.x, z: home.z, scale: 1.2 }, { r: 0.8, tall: 0.5 });
    kept.push({ x: home.x, z: home.z, r: 6.5 });
    SLATES.forEach(([degrees, out, scale], i) => {
      const a = (degrees * Math.PI) / 180, x = home.x + Math.cos(a) * out, z = home.z + Math.sin(a) * out;
      below({ kind: 'delvehut', x, z, yaw: Math.atan2(x - home.x, z - home.z), scale, seed: i }, { r: 1.35 * scale, tall: 3 * scale });
      kept.push({ x, z, r: 2.1 * scale });
    });
    below({ kind: 'smelter', x: home.x + 0.5, z: home.z - 9.4, yaw: Math.PI }, { r: 1.25, tall: 1.8 });
    kept.push({ x: home.x + 0.5, z: home.z - 9.4, r: 2.8 });
    for (const [x, z] of [[-3.4, -7], [5.6, -4.4], [6, 5.4], [-3.4, 7.4]]) below({ kind: 'lantern', x: home.x + x, z: home.z + z, yaw: 0 }, { r: 0.18 });
    fill(home, 4, 9, [0.5, 0.3, 0.25, 0.2], (x, z, scale, big, i) => below({ kind: 'goldvein', x, z, scale, seed: i % 3 }, big ? { r: 0.85 * scale } : null));
    ceiling(home, 14, () => ({ kind: 'stalactite', scale: 0.35 + rand() * 0.25 }));

    // The hoard that the last of them sits on
    fill(hoard, 12, 16, [0.85, 0.35, 0.3, 0.25], (x, z, scale, big, i) => below(big ? { kind: 'goldpile', x, z, scale, seed: i % 3 } : { kind: 'goldvein', x, z, scale, seed: i % 3 }, big ? { r: 1.2 * scale, tall: 0.8 * scale } : null));
    ceiling(hoard, 22, (i) => ({ kind: i % 3 ? 'stalactite' : 'goldvein', scale: 0.6 + rand() * 0.5, seed: i % 3 }));
  }

  // The grotto below the swamp: roots that hold up the ceiling, flowers that glow, falling water, and the huts of the goblins who fish there
  function fillGrotto() {
    const { below, fill, ceiling, room, kept, lair } = tools;
    for (const p of caves.ponds) {
      kept.push({ x: p.x, z: p.z, r: p.r + 0.3 });
      for (let i = 0; i < 5; i++) {
        const a = i * 1.257 + p.x, out = p.r * (i % 2 ? 0.98 : 0.66);
        below({ kind: i % 2 ? 'reeds' : 'lilypads', x: p.x + Math.cos(a) * out, z: p.z + Math.sin(a) * out, lift: i % 2 ? 0 : 0.17, scale: i % 2 ? 0.8 : 0.55, seed: i === 2 ? 1 : 0 });
      }
    }
    const hall = room('grotto'), home = room('den'), deep = lair('grottolair');
    for (const [x, z] of [[-5, -5], [9.5, 11.5], [-7, 14.5]]) {
      below({ kind: 'rootpillar', x: hall.x + x, z: hall.z + z, seed: Math.abs(x) % 2 }, { r: 1.15 });
      kept.push({ x: hall.x + x, z: hall.z + z, r: 2.4 });
    }
    fill(hall, 17, 40, [0.8, 0.7, 0.45, 0.5], (x, z, scale, big, i) => below(big ? { kind: i % 3 ? 'boulder' : 'stump', look: i % 3 ? 'moss' : undefined, x, z, scale, seed: i % 2 } : { kind: i % 3 ? 'glowlily' : 'reeds', x, z, scale, seed: i % 3 ? i % 3 : i % 2 }, big ? { r: 0.85 * scale, tall: 0.72 * scale } : null));
    ceiling(hall, 34, (i) => ({ kind: i % 3 ? 'hangroot' : 'glowvine', scale: 0.7 + rand() * 0.7, seed: i % (i % 3 ? 3 : 5) }));

    below({ kind: 'campfire', x: home.x, z: home.z, scale: 1.1 }, { r: 0.7, tall: 0.45 });
    kept.push({ x: home.x, z: home.z, r: 6 });
    SHACKS.forEach(([degrees, out, scale], i) => {
      const a = (degrees * Math.PI) / 180, x = home.x + Math.cos(a) * out, z = home.z + Math.sin(a) * out;
      below({ kind: 'house', x, z, yaw: Math.atan2(x - home.x, z - home.z), scale, seed: i + 1 }, { r: 2.6 * scale, tall: 5 * scale });
      kept.push({ x, z, r: 2.7 * scale });
    });
    for (const [x, z] of [[-4.6, 5.2], [5.4, 4.6], [5.6, -2.2], [-6, -3.6]]) below({ kind: 'lantern', x: home.x + x, z: home.z + z, yaw: 0 }, { r: 0.18 });
    for (const [x, z, s] of [[-3.4, 6.6, 0.75], [-4.9, -1.4, 0.65]]) below({ kind: 'barrel', x: home.x + x, z: home.z + z, scale: s }, { r: 0.45 * s, tall: s });
    fill(home, 0, 14, [0, 0, 0.4, 0.4], (x, z, scale, big, i) => below({ kind: i % 2 ? 'glowlily' : 'reeds', x, z, scale, seed: i % 2 }));
    ceiling(home, 12, (i) => ({ kind: 'hangroot', scale: 0.35 + rand() * 0.25, seed: i % 3 }));

    fill(deep, 9, 18, [0.85, 0.5, 0.5, 0.5], (x, z, scale, big, i) => below(big ? { kind: 'boulder', look: 'moss', x, z, scale, seed: i % 4 } : { kind: 'glowlily', x, z, scale, seed: i % 3 }, big ? { r: 0.85 * scale, tall: 0.72 * scale } : null));
    ceiling(deep, 22, (i) => ({ kind: i % 2 ? 'hangroot' : 'glowvine', scale: 0.6 + rand() * 0.6, seed: i % (i % 2 ? 3 : 5) }));
  }

  /** roof: it stands beside a house, to get onto its pointed roof. */
  function addDrum({ x, z }, floor, speed, kind = 'drum', roof = true, under = false) {
    const y = floor(x, z);
    props.push({ kind, x, y, z, yaw: x, scale: 1, seed: drums.length % 3, under });
    drums.push({ x, y: y + 0.28, z, r: 0.95, speed, roof });
    colliders.push({ x, z, r: 0.95, top: y + 0.28, bottom: y - 0.4, under });
  }

  // In the way of someone who walks through a cavern from one tunnel to another
  /** On a straight line through a room, between its middle and the ends of the tunnels, or from one tunnel into another. The arrow leads along there. */
  function onWay(x, z, size) {
    return caves.rooms.some((hall) => {
      const spots = [hall, ...caves.roads.flatMap((t) => [...(t.from === hall.name ? t.points.slice(0, 2) : []), ...(t.to === hall.name ? t.points.slice(-2) : [])])];
      return spots.some((a, i) => spots.slice(i + 1).some((b) => toSegment(x, z, a.x, a.z, b.x, b.z).d < size + 1.4));
    });
  }
  function onRoad(x, z) { return caves.roads.some((t) => t.points.some((p, i) => i && toSegment(x, z, t.points[i - 1].x, t.points[i - 1].z, p.x, p.z).d < t.r + 0.6)); }

  const slope = (x, z) => Math.hypot(height(x + 1, z) - height(x - 1, z), height(x, z + 1) - height(x, z - 1)) / 2;

  // Scatter: tries random spots until enough of them suit. Nothing grows on a cliff.
  const scatter = (kind, count, gap, suits, make) => {
    let made = 0;
    for (let tries = 0; made < count && tries < count * 60; tries++) {
      const a = rand() * Math.PI * 2, r = Math.sqrt(rand()) * (RIM + 3);
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      const b = biomes(x, z);
      if (rand() > suits(b) || !free(x, z, gap) || pathDistance(x, z) < gap * 0.6 + 1.4 || slope(x, z) > 0.8) continue;
      make(x, z, b);
      taken.push({ x, z, r: gap });
      made++;
    }
  };
  scatter('oak', 95, 5, (b) => (b.forest > 0.75 ? 1 : 0), (x, z) => {
    const scale = 0.85 + rand() * 0.45;
    put({ kind: 'oak', x, z, scale, seed: Math.floor(rand() * 4) }, { r: 1.1 * scale });
  });
  scatter('pine', 340, 1.9, (b) => (b.snow > 0.4 ? 0.9 : b.forest * 0.1), (x, z, b) => {
    const scale = 0.7 + rand() * 0.7;
    put({ kind: b.snow > 0.4 ? 'snowpine' : 'pine', x, z, scale, seed: Math.floor(rand() * 3) }, { r: 0.35 * scale });
  });
  scatter('tree', 200, 2.4, (b) => b.meadow * 0.6 + b.forest * 0.35, (x, z) => {
    const scale = 0.75 + rand() * 0.5;
    put({ kind: 'tree', x, z, scale, seed: Math.floor(rand() * 4) }, { r: 0.35 * scale });
  });
  scatter('deadtree', 65, 2.2, (b) => (b.volcano > 0.6 ? 0.8 : 0), (x, z) => {
    put({ kind: 'deadtree', x, z, scale: 0.8 + rand() * 0.6, seed: Math.floor(rand() * 2) }, { r: 0.3 });
  });
  scatter('basalt', 95, 1.7, (b) => (b.volcano > 0.6 ? 1 : 0), (x, z) => {
    const tall = 0.8 + rand() * 1.5;
    put({ kind: 'basalt', x, z, scale: 1, tall }, { r: 0.85, tall });
  });
  scatter('ice', 80, 1.8, (b) => (b.snow > 0.7 ? 1 : 0), (x, z) => {
    const scale = 0.6 + rand() * 0.9;
    put({ kind: 'ice', x, z, scale, seed: Math.floor(rand() * 3) }, { r: 0.6 * scale });
  });
  scatter('log', 20, 3, (b) => (b.forest > 0.7 ? 1 : 0), (x, z) => {
    const yaw = rand() * Math.PI;
    put({ kind: 'log', x, z, yaw }, { w: 4.4, d: 1, yaw, tall: 0.9 });
  });
  scatter('boulder', 360, 1.6, (b) => 0.7 - b.swamp * 0.5, (x, z, b) => {
    const scale = 0.4 + rand() ** 2 * 1.3;
    put({ kind: 'boulder', x, z, scale, seed: Math.floor(rand() * 4), look: b.snow > 0.5 ? 'snow' : b.volcano > 0.5 ? 'volcano' : b.desert > 0.5 ? 'desert' : b.canyon > 0.5 ? 'canyon' : 'moss' }, { r: scale * 0.85, tall: scale * 0.72 });
  });
  scatter('mushroom', 140, 0.8, (b) => (b.forest > 0.5 ? 1 : 0.03 * b.meadow), (x, z) => {
    put({ kind: 'mushroom', x, z, scale: 0.6 + rand() * 0.9, seed: Math.floor(rand() * 2) });
  });
  scatter('bush', 210, 1.1, (b) => b.forest * 0.7 + b.meadow * 0.4, (x, z) => {
    put({ kind: 'bush', x, z, scale: 0.6 + rand() * 0.7, seed: Math.floor(rand() * 3) });
  });

  scatter('cactus', 75, 2.2, (b) => (b.desert > 0.7 ? 1 : 0), (x, z) => {
    const scale = 0.7 + rand() * 0.7;
    put({ kind: 'cactus', x, z, scale, seed: Math.floor(rand() * 3) }, { r: 0.42 * scale });
  });
  scatter('palm', 16, 3, (b) => (b.desert > 0.8 ? 1 : 0), (x, z) => {
    put({ kind: 'palm', x, z, scale: 0.8 + rand() * 0.4, seed: Math.floor(rand() * 3) }, { r: 0.35 });
  });
  scatter('bones', 9, 3.4, (b) => (b.desert > 0.8 ? 1 : 0), (x, z) => {
    put({ kind: 'bones', x, z, scale: 0.9 + rand() * 0.5 });
  });
  scatter('drybush', 70, 1, (b) => (b.desert > 0.6 ? 1 : 0), (x, z) => {
    put({ kind: 'drybush', x, z, scale: 0.6 + rand() * 0.6 });
  });

  // Swamp: trees with long beards on stilts of roots, dead stumps, reeds around the pools and leaves on them
  scatter('mangrove', 62, 3.4, (b) => (b.swamp > 0.7 ? 1 : 0), (x, z) => {
    const scale = 0.8 + rand() * 0.45;
    put({ kind: 'mangrove', x, z, scale, seed: Math.floor(rand() * 3) }, { r: 0.75 * scale });
  });
  scatter('stump', 26, 1.6, (b) => (b.swamp > 0.7 ? 1 : 0), (x, z) => {
    const scale = 0.7 + rand() * 0.6;
    put({ kind: 'stump', x, z, scale, seed: Math.floor(rand() * 2) }, { r: 0.55 * scale, tall: 0.75 * scale });
  });
  scatter('reeds', 90, 0.9, (b) => (b.swamp > 0.6 ? 1 : 0), (x, z) => {
    put({ kind: 'reeds', x, z, scale: 0.7 + rand() * 0.6, seed: Math.floor(rand() * 2) });
  });
  for (const p of bogs) {
    props.push({ kind: 'bog', x: p.x, y: p.y - 0.18, z: p.z, yaw: 0, scale: p.r + 0.6 });
    const count = Math.round(p.r * 2);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + rand() * 0.3, out = p.r + 0.2 + rand() * 0.8;
      if (i % 3) put({ kind: 'reeds', x: p.x + Math.cos(a) * out, z: p.z + Math.sin(a) * out, scale: 0.8 + rand() * 0.6, seed: i % 2 });
      else props.push({ kind: 'lilypads', x: p.x + Math.cos(a) * out * 0.6, y: p.y - 0.16, z: p.z + Math.sin(a) * out * 0.6, yaw: a, scale: 0.8 + rand() * 0.5, seed: i % 2 });
    }
  }

  // Canyon: spires of red rock, arches of the same stone, and dry bushes
  scatter('spire', 66, 3, (b) => (b.canyon > 0.7 ? 1 : 0), (x, z) => {
    const scale = 0.7 + rand() * 0.75;
    put({ kind: 'spire', x, z, scale, seed: Math.floor(rand() * 4) }, { r: 1.35 * scale, tall: 11 * scale });
  });
  scatter('clay', 64, 1.8, (b) => (b.canyon > 0.6 ? 1 : 0), (x, z) => {
    const scale = 0.7 + rand() * 0.6;
    put({ kind: 'clay', x, z, scale, seed: Math.floor(rand() * 3) }, { r: 1.15 * scale, tall: 0.95 * scale });
  });
  scatter('drybush', 110, 1, (b) => (b.canyon > 0.6 ? 1 : 0), (x, z) => {
    put({ kind: 'drybush', x, z, scale: 0.6 + rand() * 0.5 });
  });

  // Trees on top of the cliffs. Nobody gets up there, so they have no colliders.
  for (let i = 0; i < 170; i++) {
    const a = i * 2.39996, r = RADIUS + 3 + rand() * 8;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    const b = biomes(x, z);
    if (b.desert > 0.4 || b.canyon > 0.4) continue;
    put({ kind: b.volcano > 0.4 ? 'deadtree' : b.swamp > 0.4 ? 'mangrove' : b.snow > 0.4 ? 'snowpine' : 'pine', x, z, scale: 0.9 + rand() * 0.6, seed: i % 2 });
  }

  const lava = (x, y, z) => {
    if (caves.holds(x, y, z)) {
      const lake = caves.lakes.find((k) => Math.hypot(x - k.x, z - k.z) < k.r && y < k.y + 0.05);
      if (!lake) return null;
      const dx = x - lake.x, dz = z - lake.z, d = Math.hypot(dx, dz) || 1;
      return { x: dx / d, z: dz / d };
    }
    for (const p of pools) {
      const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz);
      if (d < p.r && y < p.y + 0.05) return d > 0 ? { x: dx / d, z: dz / d } : { x: 1, z: 0 };
    }
    if (!nearStream(x, z)) return null;
    const s = toStream(x, z);
    if (s.d > STREAM_WIDTH || y > mix(stream[s.i - 1].y, stream[s.i].y, s.t) + 0.1) return null;
    const dx = x - s.x || 0.01, dz = z - s.z, d = Math.hypot(dx, dz);
    return { x: dx / d, z: dz / d };
  };

  const mirror = layMirror(put, colliders), trophies = layTrophies(put);
  const colony = caves.rooms.filter((c) => c.kind === 'colony').map((c) => ({ x: c.x, z: c.z, r: c.r + 4, under: true }));
  const [home] = colony, hollow = caves.rooms.find((c) => c.name === 'grove'), delve = caves.rooms.find((c) => c.name === 'delve'), den = caves.rooms.find((c) => c.name === 'den');
  const deck = height(TREE.x, TREE.z) + OAK_FORT.decks[0].up;
  const castle = { x: 0, z: 0, r: TOWN_FLAT + 1 };
  const land = Object.assign(new Land({
    radius: RADIUS, height, lava, colliders, caves, village: castle, drums, waters,
    havens: [castle, { x: VILLAGE.x, z: VILLAGE.z, r: VILLAGE_FLAT + 1 }, { x: FARM.x, z: FARM.z, r: VILLAGE_FLAT + 1 }, { x: SNOWCAMP.x, z: SNOWCAMP.z, r: CAMP_FLAT + 3 }, { x: REDCAMP.x, z: REDCAMP.z, r: CAMP_FLAT + 3 }, { x: REDTOP.x, z: REDTOP.z, r: 12 }, ...colony, { x: hollow.x, z: hollow.z, r: hollow.r + 4, under: true }, { x: delve.x, z: delve.z, r: delve.r + 3, under: true }, { x: den.x, z: den.z, r: den.r + 3, under: true }, { x: TREE.x, z: TREE.z, r: 11 }],
    // The town's camp is in front of the well.
    camps: [...camps.map((c, i) => (i ? c : { ...c, z: 7 })), { ...home, r: 0 }, { x: hollow.x, z: hollow.z, r: 4, under: true }, { x: delve.x, z: delve.z, r: 4, under: true }, { x: den.x, z: den.z, r: 4, under: true }, ...deep.filter((d) => d.camp).map((d) => ({ ...d.camp, r: 4, under: true }))],
    monsters: [
      ...MONSTERS.map(([biome, x, z]) => ({ biome, x, z, yaw: Math.atan2(x, z) })),
      ...deep.flatMap((d) => d.monsters.map(({ x, z }) => ({ biome: d.kind, x, z, yaw: Math.atan2(x - d.x, z - d.z), under: true }))),
      ...caves.rooms.filter((c) => c.lair).map(({ name, kind, x, z, r }) => ({ biome: kind, x, z, r, yaw: 0, under: true, boss: name })),
    ],
    // Their numbers matter: see createQuests and PEOPLE.
    villagers: [
      ...VILLAGERS.map(([x, z], i) => ({ ...near(x, z), yaw: i * 2.1, folk: 'goblin', ...(i === 5 && LOOKOUT) })),
      { ...SHOPKEEPER, yaw: Math.atan2(SHOPKEEPER.x, SHOPKEEPER.z), stays: true, shop: ['hat'], folk: 'goblin' },
      ...KOBOLDS.map(([x, z], i) => ({ x: home.x + x, z: home.z + z, yaw: i * 1.7, folk: 'kobold', under: true, roam: 2.5 })),
      { x: TREE.x - 3, z: TREE.z - 9.6, yaw: 0.3, folk: 'gnome', roam: 2 },
      { x: TREE.x + 0.3, z: TREE.z - 4.4, y: deck, yaw: 0, folk: 'gnome', roam: 1 },
      { x: TREE.x + 0.6, z: TREE.z + 3.4, y: deck + OAK_FORT.decks[1].up - OAK_FORT.decks[0].up, yaw: 3, folk: 'gnome', roam: 0.5 },
      ...isles[0].owls,
      ...town.people,
      ...[[-4, 4], [6, 13]].map(([x, z], i) => ({ ...onFarm(x, z), yaw: i * 2, folk: 'goblin' })),
      ...[[-4.6, 4.2], [4.4, -4.6], [5.2, 2.2]].map(([x, z], i) => ({ x: SNOWCAMP.x + x, z: SNOWCAMP.z + z, yaw: i * 2, folk: 'goblin', roam: 2.5 })),
      ...[[-4.4, 4], [4.2, -3.4]].map(([x, z], i) => ({ x: REDCAMP.x + x, z: REDCAMP.z + z, yaw: i * 2, folk: 'kobold', roam: 2.5 })),
      ...HOLLOW_FOLK.map(([x, z], i) => ({ x: hollow.x + x, z: hollow.z + z, yaw: i * 2, folk: 'gnome', under: true, roam: 1.8 })),
      ...isles[1].owls,
      ...DELVERS.map(([x, z], i) => ({ x: delve.x + x, z: delve.z + z, yaw: i * 1.7, folk: 'gnome', clan: 'dark', under: true, roam: 2 })),
      ...FISHERS.map(([x, z], i) => ({ x: den.x + x, z: den.z + z, yaw: i * 1.9, folk: 'goblin', under: true, roam: 1.8 })),
      ...[[-4, 2.6], [3.8, 3.4], [2.6, -4.4]].map(([x, z], i) => ({ x: REDTOP.x + x, z: REDTOP.z + z, yaw: i * 2, folk: 'kobold', roam: 2 })),
    ],
    spawns: [-3.3, -1.1, 1.1, 3.3].map((x) => ({ x, y: 0, z: 10, yaw: 0 })),
  }), { props, pools, ice, pond, bogs, stream, stairs: oakStairs(TREE, height(TREE.x, TREE.z)), streamWidth: STREAM_WIDTH, size: SIZE, aloft, ways, mirror, trophies });
  land.gates = createGates(land); // which sections of the map are open
  return land;
}

/** The name of the place a point belongs to, or null in the meadows between. */
export function placeAt(x, z, caves = null) {
  if (caves && Math.hypot(x - PLACES.hollow.x, z - PLACES.hollow.z) < 13) return 'hollow';
  if (caves && Math.hypot(x - PLACES.delve.x, z - PLACES.delve.z) < 13) return 'delve';
  if (caves && Math.hypot(x - PLACES.den.x, z - PLACES.den.z) < 13) return 'den';
  const lair = caves?.lairAt(x, z);
  if (lair) return lair.name;
  if (caves) return Object.entries(caves.shares(x, z)).find(([, share]) => share > 0.6)?.[0] ?? null;
  if (Math.hypot(x - TREE.x, z - TREE.z) < 12) return 'treehouse';
  if (Math.hypot(x, z) < TOWN_FLAT) return 'town';
  for (const [name, r] of [['village', VILLAGE_FLAT], ['farm', VILLAGE_FLAT], ['snowcamp', CAMP_FLAT], ['redcamp', CAMP_FLAT], ['redtop', 12]]) if (Math.hypot(x - PLACES[name].x, z - PLACES[name].z) < r) return name;
  const b = biomes(x, z);
  const wild = ['forest', 'swamp', 'snow', 'desert', 'canyon', 'volcano'].find((k) => b[k] > 0.6);
  return wild ?? (b.meadow > 0.6 && Math.hypot(x - DOWNS.x, z - DOWNS.z) < 90 && Math.hypot(x, z) > 62 ? 'hills' : null);
}
