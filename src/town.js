// The castle town in the middle of the valley: the wall with its seven gates, the castle, the houses, and who lives there.
// Only where things are. No drawing: masonry.js has the models.

/** Angles of the gates, in degrees from east over south: desert, canyon, volcano, hills, forest, swamp, snow. */
export const GATES = [0, 51, 100, 149, 199, 250, 303];
/** r: metres from the well. top: height of the walk. gate: half the width of a gate. */
export const WALL = { r: 37, deep: 2.2, top: 4.6, gate: 3.4, arch: 3.9, tower: 2, step: 0.28, tread: 0.55, wide: 1.5 };
/** The castle: its hall is open to the south. */
export const KEEP = { x: 0, z: -25, w: 17, d: 12, thick: 1.2, arch: 2.7, bottom: 5.6, top: 6.5, tower: 1.9, back: { w: 7, d: 5, top: 13 }, dais: [[6, 3.4, 0.28], [4.4, 2.5, 0.56]] };
/** The magic mirror in the hall, where players make a character. They stand on a low step in front of it, with their back to the glass. */
export const MIRROR = { x: 5.4, z: -23.2, yaw: Math.PI / 2, r: 1, up: 0.18, glass: 1.35 };

const RAD = Math.PI / 180;
const HOUSES = [-31, 17, 34, 68, 83, 124, 174, 225];

/** People of the town, numbered after everyone else in land.js. See PEOPLE in villagers.js and the quests. */
/** The trophies stand along the walls of the hall: one for each hero, the one for all quests across from the mirror, the one for the adventure beside it, across from that the one for the bosses, and beside the throne the one for buying everything. See trophies.js. */
const TROPHIES = [[-6.3, -26.1], [6.3, -26.1], [-6.3, -28.6], [6.3, -28.6], [-6.1, -23.4], [-6.3, -21.1], [6.3, -21.1], [4.8, -28.9]];
export const PLINTH = { r: 0.46, up: 0.9 };

const PEOPLE = [
  { x: 0, z: -27.6, y: 0.56, yaw: Math.PI, folk: 'gnome', stays: true }, // the king
  { x: 6.2, z: -3.4, folk: 'goblin', roam: 1.5 }, // captain of the guard
  { x: 13.6, z: 4.6, folk: 'kobold', roam: 1.5 }, // the trader
  { x: -18.5, z: 5.5, folk: 'owl', roam: 2 }, // the scholar
  { x: 10.6, z: -7, folk: 'gnome', roam: 1.5 }, // the cook
  { x: -4, z: 17, folk: 'goblin', roam: 3 },
  { x: -0.3, z: 31.4, yaw: Math.PI, folk: 'kobold', stays: true }, // guards at the south gate
  { x: -10.5, z: 29.6, yaw: Math.PI, folk: 'goblin', stays: true },
  { x: 24, z: -6.4, folk: 'gnome', roam: 4 },
  { x: -23, z: -4, folk: 'kobold', roam: 5 },
  { x: 20.5, z: 10, folk: 'owl', roam: 2 },
  { x: -15.5, z: -11.5, folk: 'owl', roam: 3 },
  { x: 4, z: 19, folk: 'kobold', roam: 3 },
  { x: -2.7, z: -23.6, yaw: Math.PI, folk: 'owl', stays: true }, // at court
  // The other two sellers. The first one has a stall with hats, see SHOPKEEPER in land.js. shop: which kinds of items
  { x: -10.3, z: 8.9, yaw: -2.2, folk: 'gnome', stays: true, shop: ['face', 'neck'] },
  { x: 12.7, z: 14.3, yaw: 2.4, folk: 'owl', stays: true, shop: ['trail'] },
];

/** Puts up what the trophies stand on. Returns the spots, on the floor. */
export const layTrophies = (put) => TROPHIES.map(([x, z], i) => {
  const yaw = Math.abs(x) < 5 ? Math.PI : x < 0 ? -Math.PI / 2 : Math.PI / 2; // they look into the hall
  const y = put({ kind: 'plinth', x, z, yaw, seed: i }, { r: PLINTH.r, tall: PLINTH.up + 1.2 });
  return { x, y, z, yaw };
});

/** Puts the mirror into the hall. Comes after everything else, so that nothing else in the valley moves. */
export function layMirror(put, colliders) {
  const { x, z, yaw, r, up, glass } = MIRROR;
  const floor = put({ kind: 'mirror', x, z, yaw }, { r, tall: up });
  colliders.push({ x: x + Math.sin(yaw) * glass, z: z + Math.cos(yaw) * glass, w: 1.9, d: 0.3, yaw, top: floor + 3.2 });
  return { ...MIRROR, y: floor + up };
}

/**
 * put(prop, collider): stands something on the ground, and returns the height there.
 * Returns { houses, drum: beside the castle, people }.
 */
export function layTown(put, colliders) {
  const { r, deep, top, gate, arch, tower } = WALL;

  // The wall: straight pieces from gate to gate, with a tower on each side of every gate
  const half = Math.asin(gate / r), long = r * 2;
  GATES.forEach((from, i) => {
    const a = from * RAD + half, b = (GATES[i + 1] ?? GATES[0] + 360) * RAD - half;
    const count = Math.ceil(((b - a) * r) / 6.6), turn = (b - a) / count;
    const w = long * Math.sin(turn / 2);
    for (let k = 0; k < count; k++) {
      const m = a + turn * (k + 0.5), out = r * Math.cos(turn / 2);
      const x = Math.cos(m) * out, z = Math.sin(m) * out, yaw = Math.PI / 2 - m;
      put({ kind: 'castlewall', x, z, yaw, w: Number((w + 0.5).toFixed(2)), seed: k % 2 }, { w: w + 0.5, d: deep, yaw, tall: top });
      // The battlements, on the outside
      const edge = out + deep / 2 - 0.2;
      colliders.push({ x: Math.cos(m) * edge, z: Math.sin(m) * edge, w: w + 0.5, d: 0.4, yaw, top: top + 1, bottom: top - 0.5, thin: true });
      if (k !== Math.floor(count / 2) || i % 2) continue;
      // Stairs up to the walk, along the inside
      const steps = Math.ceil(top / WALL.step), inner = out - deep / 2 - WALL.wide / 2;
      const along = { x: -Math.sin(m), z: Math.cos(m) };
      put({ kind: 'wallstairs', x: Math.cos(m) * inner, z: Math.sin(m) * inner, yaw });
      for (let s = 0; s < steps; s++) {
        const at = (s - (steps - 1) / 2) * WALL.tread, up = ((s + 1) * top) / steps;
        colliders.push({ x: Math.cos(m) * inner + along.x * at, z: Math.sin(m) * inner + along.z * at, w: WALL.tread, d: WALL.wide, yaw, top: up, thin: true });
      }
    }
    const g = from * RAD, yaw = Math.PI / 2 - g, x = Math.cos(g) * r, z = Math.sin(g) * r;
    put({ kind: 'gatehouse', x, z, yaw, seed: i });
    colliders.push({ x, z, w: gate * 2 + 1, d: deep, yaw, top, bottom: arch, thin: true });
    for (const side of [-1, 1]) {
      const out = r + 2.4, aside = (gate + tower + 0.2) * side;
      colliders.push({ x: Math.cos(g) * out - Math.sin(g) * aside, z: Math.sin(g) * out + Math.cos(g) * aside, r: tower, top: 9 });
    }
  });

  // The castle. Walls around an open hall, with a roof to walk on
  const { x, z, w, d, thick, bottom, back } = KEEP;
  put({ kind: 'castle', x, z, yaw: 0 });
  const wall = (dx, dz, sx, sz, more = {}) => colliders.push({ x: x + dx, z: z + dz, w: sx, d: sz, top: KEEP.top, ...more });
  wall(0, -(d - thick) / 2, w, thick);
  for (const s of [-1, 1]) {
    wall((s * (w - thick)) / 2, 0, thick, d);
    const front = w / 2 - KEEP.arch;
    wall(s * (KEEP.arch + front / 2), (d - thick) / 2, front, thick);
    for (const e of [-1, 1]) colliders.push({ x: x + (s * w) / 2, z: z + (e * d) / 2, r: KEEP.tower, top: 10.5 });
  }
  wall(0, 0, w, d, { bottom });
  wall(0, -(d - back.d) / 2, back.w, back.d, { bottom, top: back.top });
  for (const [sx, sz, up] of KEEP.dais) wall(0, -d / 2 + thick + sz / 2, sx, sz, { top: up });
  wall(0, -d / 2 + thick + 0.5, 1.3, 0.8, { top: 2.4 }); // the throne

  const houses = HOUSES.map((degrees, i) => {
    const a = degrees * RAD, out = 26.5;
    const house = { kind: 'cottage', x: Math.cos(a) * out, z: Math.sin(a) * out, yaw: Math.atan2(Math.cos(a), Math.sin(a)), scale: 1 + (i % 3) * 0.08, seed: i % 4 };
    put(house, { r: 2.6 * house.scale, roof: [2.6 * house.scale, 5.2 * house.scale] });
    return house;
  });

  // The market. The first three stalls are shops: hats, things for the face and neck, and trails.
  for (const [sx, sz, yaw, seed] of [[-8.5, -8, 0.8, 0], [-12.5, 9, 2.19, 4], [13, 16.5, -2.47, 5], [8.5, -9.5, -0.7, 1], [15.5, 7, -2.1, 2], [-16.5, 3.5, 1.7, 3]]) put({ kind: 'stall', x: sx, z: sz, yaw, seed }, { w: 3, d: 1.5, yaw, tall: 1.05 });
  for (const [bx, bz, s] of [[13.2, 9.8, 1], [14, 10.8, 0.8], [-17.8, 6.2, 0.9], [-11.5, -10.4, 0.9], [20.6, -9.6, 1], [21.5, -8.9, 0.75], [-29.5, -2, 0.9]]) put({ kind: 'barrel', x: bx, z: bz, scale: s }, { r: 0.45 * s, tall: s });
  for (const [lx, lz] of [[-6, 6], [6, 6], [-6, -4.5], [4.5, -9], [-19, 8], [19.5, 2], [-4.4, 21], [4.4, 21], [-20, -14], [16, -19]]) put({ kind: 'lantern', x: lx, z: lz, yaw: 0 }, { r: 0.18 });
  for (const s of [-1, 1]) for (const bz of [-12.5, -16.5]) put({ kind: 'banner', x: s * 4.2, z: bz, yaw: 0, seed: bz < -15 ? 1 : 0 }, { r: 0.18 });
  for (const [tx, tz, s] of [[-17.5, -20, 0.7], [12.5, -17, 0.72], [-27, 9.5, 0.75], [28.5, 13.5, 0.72], [-13, 28.5, 0.7], [30, -8, 0.7]]) put({ kind: 'tree', x: tx, z: tz, scale: s, seed: Math.abs(Math.round(tx)) % 4 }, { r: 0.35 * s });

  return { houses, drum: { x: 12.6, z: -23.5, speed: 19.5 }, people: PEOPLE.map((p, i) => ({ yaw: i * 1.9, ...p })) };
}
