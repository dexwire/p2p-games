// The world below: tunnels and caverns under the hills. No rendering here, like land.js.
// Seen from above, no two of them cross, so every spot has at most one floor and one ceiling below the ground.
import { PLACES } from './atlas.js';
import { mix, noise, smooth } from './noise.js';

// r: half the width. h: height in the middle. y: the floor. kind: how it looks. zone: the section of the map, see zones.js.
export const ROOMS = [
  // Below the desert: the kobolds and their neighbours
  { name: 'crystal', kind: 'crystal', zone: 'crystal', x: 129.3, z: -35.7, r: 22, y: -12, h: 13 },
  { name: 'colony', kind: 'colony', zone: 'crystal', x: 155.1, z: 16.6, r: 15, y: -7, h: 8 },
  { name: 'mine', kind: 'colony', zone: 'crystal', x: 180.3, z: -21.4, r: 11, y: -9, h: 7 },
  // Below Frostpeak
  { name: 'icecave', kind: 'icecave', zone: 'icecave', x: 91.8, z: -112.1, r: 22, y: -2, h: 14 },
  { name: 'gallery', kind: 'icecave', zone: 'icecave', x: 68.5, z: -160.6, r: 13, y: 2, h: 9 },
  // Below the forest
  { name: 'shrooms', kind: 'shrooms', zone: 'shrooms', x: -146.7, z: -53.2, r: 22, y: -10, h: 12 },
  // Home of a small tribe of gnomes
  { name: 'grove', kind: 'shrooms', zone: 'shrooms', x: -181.9, z: -19.3, r: 13, y: -8, h: 9 },
  // Below the crater of Cinder Mountain
  { name: 'magma', kind: 'magma', zone: 'magma', x: -25.7, z: 145.8, r: 22, y: 0, h: 14 },
  { name: 'furnace', kind: 'magma', zone: 'magma', x: -1.7, z: 172.4, r: 11, y: -6, h: 7 },
  // Below the cliffs between the canyon and the volcano: the gold mine, and the home of the dark gnomes who dig there
  { name: 'goldmine', kind: 'goldmine', zone: 'goldmine', x: 77, z: 186, r: 20, y: -4, h: 13 },
  { name: 'delve', kind: 'goldmine', zone: 'goldmine', x: 112, z: 172, r: 13, y: -11, h: 8.5 },
  // Below the swamp: a hall full of falling water, and the goblins who fish there
  { name: 'grotto', kind: 'grotto', zone: 'grotto', x: -84, z: -158, r: 21, y: -14, h: 12 },
  { name: 'den', kind: 'grotto', zone: 'grotto', x: -44, z: -188, r: 12, y: -8, h: 8 },
  // Deeper than each cavern: the lair of its boss. These are sections of their own, which stay closed until the adventure is over.
  { name: 'shroomlair', kind: 'shrooms', zone: 'shroomlair', x: -178, z: -95, r: 14, y: -17, h: 11, lair: true },
  { name: 'grottolair', kind: 'grotto', zone: 'grottolair', x: -135, z: -150, r: 14.5, y: -21, h: 11, lair: true },
  { name: 'icelair', kind: 'icecave', zone: 'icelair', x: 128, z: -150, r: 15, y: -10, h: 11, lair: true },
  { name: 'crystallair', kind: 'crystal', zone: 'crystallair', x: 172, z: -75, r: 15, y: -21, h: 11, lair: true },
  { name: 'goldlair', kind: 'goldmine', zone: 'goldlair', x: 40, z: 142, r: 15.5, y: -18, h: 11, lair: true },
  { name: 'firelair', kind: 'magma', zone: 'firelair', x: -82, z: 168, r: 17, y: -14, h: 12, lair: true },
];
export const LAIRS = ROOMS.filter((r) => r.lair).map((r) => r.zone);
// Lava on the floor of a cavern, measured from its middle. fall: more of it pours down from the ceiling.
const LAKES = [
  { room: 'magma', x: -11.6, z: 0.1, r: 4.6, fall: true }, { room: 'magma', x: 12.2, z: -4.8, r: 3.8 }, { room: 'magma', x: 2.2, z: 14.3, r: 3.4, fall: true }, { room: 'magma', x: -4.2, z: -12.4, r: 2.8 },
  { room: 'furnace', x: -1.2, z: 5, r: 2.6, fall: true },
  { room: 'firelair', x: -13.4, z: -4.5, r: 2.8, fall: true }, { room: 'firelair', x: 2.5, z: 14.3, r: 2.6, fall: true }, { room: 'firelair', x: -7.5, z: 11.6, r: 2.2 }, { room: 'firelair', x: 11.5, z: 8, r: 2 },
];
// Shallow water that heroes wade through. fall: more of it pours down from the ceiling.
const PONDS = [
  { room: 'grotto', x: 2.5, z: 0.5, r: 3.8, fall: true }, { room: 'grotto', x: -5, z: 9.5, r: 2.6 }, { room: 'grotto', x: 8.5, z: -10.5, r: 2.8, fall: true }, { room: 'grotto', x: -11.5, z: -9, r: 2.4, fall: true },
  { room: 'den', x: -7.2, z: 0.8, r: 2.4, fall: true },
  { room: 'grottolair', x: -3, z: -11.3, r: 2.3, fall: true }, { room: 'grottolair', x: -8.5, z: 8, r: 2.2, fall: true },
];
// The gnomes have a tunnel of their own, from an opening in the trunk of their oak.
const { treehouse: TREE } = PLACES;
export const TRUNK_DOOR = { angle: 0.2, out: 2.9, r: 2.1, h: 3.9 };
const inTrunk = (out) => [TREE.x + Math.cos(TRUNK_DOOR.angle) * out, TREE.z + Math.sin(TRUNK_DOOR.angle) * out];
export const KINDS = [...new Set(ROOMS.map((r) => r.kind))];
const ZONES = [...new Set(ROOMS.map((r) => r.zone))];
// x, z: the middle of the opening. dx, dz: the way in.
const opening = (x, z, tx, tz, r) => { const l = Math.hypot(tx - x, tz - z); return { x, z, dx: (tx - x) / l, dz: (tz - z) / l, r }; };
export const MOUTHS = [
  { ...opening(75.1, -75.2, 78.6, -86.1, 2.9), look: 'snow', zone: 'icecave' },
  { ...opening(111, 14.9, 114, 3.2, 2.9), look: 'desert', zone: 'crystal' },
  { ...opening(129, 40.5, 136.7, 32.1, 1.75), look: 'kobold', zone: 'crystal' },
  { ...opening(179.1, 40.7, 172.9, 31.1, 1.75), look: 'kobold', zone: 'crystal' },
  { ...opening(36.4, -155.2, 47.2, -155.3, 2.9), look: 'snow', zone: 'icecave' },
  { ...opening(-100.1, -40.2, -112.1, -39.3, 2.9), look: 'forest', zone: 'shrooms' },
  { ...opening(-163.8, 6.2, -172.2, -2.6, 2.9), look: 'forest', zone: 'shrooms' },
  { ...opening(-12.6, 101.2, -18.3, 122.8, 2.9), look: 'volcano', zone: 'magma' },
  { ...opening(-48.6, 192.5, -40.1, 176.6, 2.9), look: 'volcano', zone: 'magma' },
  { ...opening(17.9, 168.3, 7.1, 167.7, 2.2), look: 'volcano', zone: 'magma' },
  { ...opening(...inTrunk(TRUNK_DOOR.out), TREE.x, TREE.z, TRUNK_DOOR.r), look: 'oak', zone: 'shrooms' },
  { ...opening(68.5, 156.5, 70.5, 167, 2.9), look: 'canyon', zone: 'goldmine' },
  { ...opening(41, 189, 52, 190.5, 2.9), look: 'mine', zone: 'goldmine' },
  // Behind a waterfall
  { ...opening(-34, -158, -37, -168, 2.9), look: 'waterfall', zone: 'grotto' },
  { ...opening(-88, -99, -94, -107, 2.9), look: 'marsh', zone: 'grotto' },
];
// from and to: number of a mouth, or the name of a room. Heights in between are spread evenly.
// dip: how far down it is at the first corner already. neck: { r, h } at the opening, where it has less room than further in.
const TUNNELS = [
  { from: 0, to: 'icecave', r: 2.9, h: 5.2, via: [[78.6, -86.1]] },
  { from: 1, to: 'crystal', r: 2.9, h: 5.2, via: [[114, 3.2], [108.1, -10.4]] },
  { from: 2, to: 'colony', r: 1.75, h: 3.1, via: [[136.7, 32.1]] },
  { from: 3, to: 'colony', r: 1.75, h: 3.1, via: [[172.9, 31.1]] },
  { from: 4, to: 'gallery', r: 2.9, h: 5.2, via: [[47.2, -155.3]] },
  { from: 5, to: 'shrooms', r: 2.9, h: 5.2, via: [[-112.1, -39.3], [-123.1, -44.7]] },
  { from: 6, to: 'grove', r: 2.9, h: 5.2, via: [[-172.2, -2.6]] },
  { from: 'colony', to: 'crystal', r: 2.1, h: 3.8, via: [[148.7, -4], [144.8, -16.4]] },
  { from: 'colony', to: 'mine', r: 2.1, h: 3.8, via: [[169.3, 2.7], [177.1, -6.6]] },
  { from: 'mine', to: 'crystal', r: 2.1, h: 3.8, via: [[165, -30.7], [154.9, -29.6]] },
  { from: 'gallery', to: 'icecave', r: 2.9, h: 5, via: [[78.7, -146.8], [82.7, -134.7]] },
  { from: 'grove', to: 'shrooms', r: 2.9, h: 5, via: [[-171.9, -33]] },
  { from: 7, to: 'magma', r: 2.9, h: 5.2, via: [[-16.3, 116]] },
  { from: 8, to: 'magma', r: 2.9, h: 5.2, via: [[-40.9, 178.5]] },
  { from: 9, to: 'furnace', r: 2.2, h: 4, via: [[10.7, 169.4]] },
  { from: 'furnace', to: 'magma', r: 2.9, h: 5, via: [[-9.1, 162.4]] },
  // Down through the trunk, below the roots
  { from: 10, to: 'shrooms', r: 2.8, h: 5, neck: TRUNK_DOOR, dip: 6, via: [inTrunk(-9.2), [-149, -87.5], [-151.5, -79.5]] },
  // The long way from the ice to the crystals
  { from: 'icecave', to: 'crystal', r: 2.9, h: 5, via: [[108, -92], [118, -68]], door: 1 },
  { from: 11, to: 'goldmine', r: 2.9, h: 5.2, via: [[70.5, 167]] },
  { from: 12, to: 'goldmine', r: 2.9, h: 5.2, via: [[52, 190.5]] },
  { from: 'goldmine', to: 'delve', r: 2.3, h: 4.2, via: [[98.5, 183]] },
  // From the fire to the gold
  { from: 'furnace', to: 'goldmine', r: 2.9, h: 5, via: [[9, 184], [15, 197], [40, 211], [67, 208]], door: 2 },
  { from: 13, to: 'den', r: 2.9, h: 5.2, via: [[-37, -168]] },
  { from: 14, to: 'grotto', r: 2.9, h: 5.2, via: [[-94, -107], [-95, -122]] },
  { from: 'den', to: 'grotto', r: 2.9, h: 5, via: [[-62, -176]] },
  // From the water to the mushrooms
  { from: 'grotto', to: 'shrooms', r: 2.9, h: 5, via: [[-106, -138], [-118, -112], [-115, -80], [-127, -62]], door: 2 },
  // Down to the bosses
  { from: 'shrooms', to: 'shroomlair', r: 2.9, h: 5, via: [[-162.5, -72.5], [-165.5, -81]], door: 0 },
  { from: 'grotto', to: 'grottolair', r: 2.9, h: 5, via: [[-104, -165], [-114, -161]], door: 1 },
  { from: 'icecave', to: 'icelair', r: 2.9, h: 5, via: [[106, -133], [113, -142]], door: 1 },
  { from: 'crystal', to: 'crystallair', r: 2.9, h: 5, via: [[146.5, -53], [156, -64]], door: 1 },
  { from: 'goldmine', to: 'goldlair', r: 2.9, h: 5, via: [[56.5, 174], [50.5, 162]], door: 1 },
  { from: 'magma', to: 'firelair', r: 2.9, h: 5, via: [[-52, 152], [-65, 153]], door: 1 },
];

const STEP = 0.5;
const BOX = { x0: -212, x1: 208, z0: -216, z1: 222 };
const ROOF = 1.2; // least thickness of the ground over a ceiling
const REACH = 14; // metres around the caves that matter
const NOWHERE = { d: 99, floor: 0, ceil: 0, roofed: false, inside: 0 };

/** surface(x, z): the height of the hills before the caves are dug. */
export function createCaves(surface) {
  const mouths = MOUTHS.map((m) => ({ ...m, y: surface(m.x - m.dx * 4, m.z - m.dz * 4) }));
  const roomOf = (name) => ROOMS.find((r) => r.name === name);
  const doors = []; // where one section of the map ends and another begins, in the middle of a tunnel
  const roads = TUNNELS.map((t) => {
    const end = (e, towards) => {
      if (typeof e === 'number') return { x: mouths[e].x, z: mouths[e].z, y: mouths[e].y };
      const room = roomOf(e);
      const l = Math.hypot(towards[0] - room.x, towards[1] - room.z);
      const k = (room.r - 3) / l; // flat from the edge of the room on
      return { x: mix(room.x, towards[0], k), z: mix(room.z, towards[1], k), y: room.y };
    };
    const points = [end(t.from, t.via[0]), ...t.via.map(([x, z]) => ({ x, z })), end(t.to, t.via.at(-1))];
    let along = 0;
    points.forEach((p, i) => { along += i ? Math.hypot(p.x - points[i - 1].x, p.z - points[i - 1].z) : 0; p.s = along; });
    const flat = typeof t.from === 'number' ? 2 : 0; // level just inside an opening
    for (const p of points) p.y = t.dip && p.s > 0 ? mix(points[0].y - t.dip, points.at(-1).y, (p.s - points[1].s) / (along - points[1].s)) : mix(points[0].y, points.at(-1).y, Math.max(0, (p.s - flat) / (along - flat)));
    const zone = ZONES.indexOf(roomOf(t.to).zone);
    const before = typeof t.from === 'number' ? zone : ZONES.indexOf(roomOf(t.from).zone);
    if (t.door !== undefined) {
      const a = points[t.door], b = points[t.door + 1], l = Math.hypot(b.x - a.x, b.z - a.z);
      doors.push({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, y: (a.y + b.y) / 2, dx: (b.x - a.x) / l, dz: (b.z - a.z) / l, r: t.r, between: [ZONES[before], ZONES[zone]] });
    }
    // Runs on into the open air, so the ground in front is level with it.
    if (typeof t.from === 'number') {
      const m = mouths[t.from];
      points.unshift({ x: m.x - m.dx * 4.5, z: m.z - m.dz * 4.5, y: m.y });
    }
    return { ...t, points, zones: [before, zone] };
  });

  const nx = (BOX.x1 - BOX.x0) / STEP + 1, nz = (BOX.z1 - BOX.z0) / STEP + 1;
  const edge = new Float32Array(nx * nz).fill(99), floors = new Float32Array(nx * nz), ceils = new Float32Array(nx * nz), depth = new Float32Array(nx * nz);
  const zoned = new Uint8Array(nx * nz);
  const toRoad = (t, x, z) => {
    let best = Infinity;
    for (let k = 1; k < t.points.length; k++) {
      const a = t.points[k - 1], b = t.points[k], vx = b.x - a.x, vz = b.z - a.z;
      const u = Math.min(1, Math.max(0, ((x - a.x) * vx + (z - a.z) * vz) / (vx * vx + vz * vz)));
      best = Math.min(best, Math.hypot(x - a.x - vx * u, z - a.z - vz * u));
    }
    return best;
  };
  // The map is looked over in blocks, each with only the rooms and tunnels close to it. Most have none.
  const BLOCK = 16;
  for (let bj = 0; bj < nz; bj += BLOCK) for (let bi = 0; bi < nx; bi += BLOCK) {
    const mx = BOX.x0 + (bi + BLOCK / 2) * STEP, mz = BOX.z0 + (bj + BLOCK / 2) * STEP;
    const far = REACH + 10 + BLOCK * STEP;
    const rooms = ROOMS.filter((c) => Math.hypot(mx - c.x, mz - c.z) - c.r < far);
    const tunnels = roads.filter((t) => toRoad(t, mx, mz) - t.r < far);
    if (rooms.length + tunnels.length === 0) continue;
    for (let j = bj; j < Math.min(nz, bj + BLOCK); j++) for (let i = bi; i < Math.min(nx, bi + BLOCK); i++) {
      const x = BOX.x0 + i * STEP, z = BOX.z0 + j * STEP;
      let d = 99, sum = 0, y = 0, h = 0, r = 0;
      let least = 99, mouth, zone = 0; // the opening of the closest tunnel, if it has one
      const add = (e, fy, fh, fr, from, section) => {
        if (e < least) { least = e; mouth = mouths[from]; zone = section; }
        const k = Math.max(3 - Math.abs(d - e), 0) / 3;
        d = Math.min(d, e) - k * k * 0.75 * (d < 90 ? 1 : 0);
        const w = Math.exp(-Math.max(-20, Math.min(20, e)) * 1.3);
        sum += w; y += fy * w; h += fh * w; r += fr * w;
      };
      for (const c of rooms) add(Math.hypot(x - c.x, z - c.z) - c.r + (noise(x * 0.16 + 90, z * 0.16 + 200) - 0.5) * 3.4, c.y, c.h, c.r, undefined, ZONES.indexOf(c.zone));
      for (const t of tunnels) {
        // Heights of all parts of the tunnel count, the close ones most. So there is no step on the inside of a bend.
        let best = Infinity, by = 0, all = 0, slim = 0;
        for (let k = 1; k < t.points.length; k++) {
          const a = t.points[k - 1], b = t.points[k];
          const vx = b.x - a.x, vz = b.z - a.z;
          const u = Math.min(1, Math.max(0, ((x - a.x) * vx + (z - a.z) * vz) / (vx * vx + vz * vz)));
          const e = Math.hypot(x - a.x - vx * u, z - a.z - vz * u);
          if (e < best) { best = e; slim = !t.neck || k > 2 ? 0 : k === 2 ? 1 - smooth(0.35, 0.9, u) : 1; }
          const w = Math.exp(-2.2 * Math.min(e, 60));
          all += w; by += w * mix(a.y, b.y, u);
        }
        let section = t.zones[1];
        if (t.zones[0] !== section) {
          const door = doors.find((o) => o.between[0] === ZONES[t.zones[0]] && o.between[1] === ZONES[section]);
          if ((x - door.x) * door.dx + (z - door.z) * door.dz < 0) section = t.zones[0];
        }
        const r = slim ? mix(t.r, t.neck.r, slim) : t.r, h = slim ? mix(t.h, t.neck.h, slim) : t.h;
        add(best - r + (noise(x * 0.4 + 100, z * 0.4 + 250) - 0.5) * r * 0.16, by / all, h, r, t.from, section);
      }
      if (d > REACH) continue;
      const k = j * nx + i;
      edge[k] = d;
      zoned[k] = zone;
      floors[k] = y / sum;
      h /= sum; r /= sum;
      const to = Math.min(1, Math.max(0, -d / Math.min(r, h)));
      ceils[k] = floors[k] + h * (0.52 + 0.48 * Math.sqrt(1 - (1 - to) ** 2));
      // How far in from the closest opening. Below 0 is the open air in front of it.
      depth[k] = 30;
      if (mouth) {
        const s = (x - mouth.x) * mouth.dx + (z - mouth.z) * mouth.dz;
        depth[k] = s < 6 ? s : Math.min(30, Math.max(6, Math.hypot(x - mouth.x, z - mouth.z)));
        if (s < 0) floors[k] = mouth.y; // whatever lies deeper below
      }
    }
  }

  const read = (values, k, u, v) => mix(mix(values[k], values[k + 1], u), mix(values[k + nx], values[k + nx + 1], u), v);
  /**
   * d: distance to the walls, below 0 between them. floor, ceil: heights.
   * roofed: false in the open air in front of an opening. inside: metres in from the closest opening.
   */
  function sample(x, z) {
    const px = (x - BOX.x0) / STEP, pz = (z - BOX.z0) / STEP;
    if (!(px >= 0 && pz >= 0 && px < nx - 1 && pz < nz - 1)) return NOWHERE;
    const i = Math.floor(px), j = Math.floor(pz), k = j * nx + i, u = px - i, v = pz - j;
    if (edge[k] > 90 || edge[k + 1] > 90 || edge[k + nx] > 90 || edge[k + nx + 1] > 90) return NOWHERE;
    const inside = read(depth, k, u, v);
    return { d: read(edge, k, u, v), floor: read(floors, k, u, v), ceil: read(ceils, k, u, v), inside, roofed: inside > 0 };
  }

  /**
   * How deep a point is in the rock that is seen: below 0 is air. The walls and ceilings are rougher than the ones heroes bump into.
   * c: from sample(), if it is there already.
   */
  function skin(x, y, z, c = sample(x, z)) {
    const rough = (noise(x * 0.5 + 100, y * 0.5 + 60, z * 0.5 + 100) - 0.5) * 0.9 + (noise(x * 1.3 + 250, y * 1.3 + 60, z * 1.3 + 250) - 0.5) * 0.35;
    return Math.max(c.d + 0.12 + rough * smooth(0, 1.5, y - c.floor), y - c.ceil + rough * 0.9);
  }

  const inRoom = ({ room, x, z, ...rest }, up) => { const { x: cx, z: cz, y } = roomOf(room); return { ...rest, x: cx + x, z: cz + z, y: y + up }; };
  const ponds = PONDS.map((p) => inRoom(p, 0.16));
  const lakes = LAKES.map((l) => inRoom(l, 0.06));
  /** Keeps clear of lava: the same point, or one beside the first lake in between, on the shorter way around it. */
  function around(from, to) {
    const vx = to.x - from.x, vz = to.z - from.z, l = Math.hypot(vx, vz) || 1;
    for (const k of lakes) {
      const dx = k.x - from.x, dz = k.z - from.z, far = Math.hypot(dx, dz), wide = k.r + 1.3;
      const s = (dx * vx + dz * vz) / l, aside = (dz * vx - dx * vz) / l;
      if (s < 0 || s > l || Math.abs(aside) > wide) continue;
      const turn = Math.atan2(dz, dx) + (aside > 0 ? -1 : 1) * (far > wide + 0.1 ? Math.asin(wide / far) + 0.05 : 1.8);
      const on = Math.max(3, Math.sqrt(Math.max(0, far * far - wide * wide)));
      return { x: from.x + Math.cos(turn) * on, z: from.z + Math.sin(turn) * on };
    }
    return to;
  }

  /** The way out of a wall: a short step that makes d smaller. */
  function away(x, z) {
    const gx = sample(x + 0.4, z).d - sample(x - 0.4, z).d, gz = sample(x, z + 0.4).d - sample(x, z - 0.4).d;
    const l = Math.hypot(gx, gz) || 1;
    return { x: -gx / l, z: -gz / l };
  }

  // Which way to go below the ground: the corners of the tunnels, joined up.
  const nodes = [], links = [];
  const node = (x, z, y, extra) => { nodes.push({ x, z, y, ...extra }); links.push([]); return nodes.length - 1; };
  const join = (a, b) => { links[a].push(b); links[b].push(a); };
  const hubs = ROOMS.map((c) => node(c.x, c.z, c.y));
  roads.forEach((t) => {
    const at = (e) => hubs[ROOMS.findIndex((c) => c.name === e)];
    let last = typeof t.from === 'number' ? null : at(t.from);
    t.points.forEach((p, i) => {
      const n = node(p.x, p.z, p.y, typeof t.from === 'number' && i === 0 ? { mouth: t.from } : {});
      if (last !== null) join(last, n);
      last = n;
    });
    join(last, at(t.to));
  });
  const open = (a, b) => {
    const l = Math.hypot(b.x - a.x, b.z - a.z), n = Math.ceil(l / 0.8);
    for (let i = 1; i < n; i++) if (sample(mix(a.x, b.x, i / n), mix(a.z, b.z, i / n)).d > -0.4) return false;
    return true;
  };
  // The closest corner that a spot leads straight to, or else the closest of all. The arrows ask for the same spots again and again.
  const asked = new Map();
  const closest = (p) => {
    const key = `${p.x},${p.z}`;
    if (asked.has(key)) return asked.get(key);
    const byWay = nodes.map((n, i) => ({ i, n, l: Math.hypot(n.x - p.x, n.z - p.z) })).sort((a, b) => a.l - b.l);
    const best = (byWay.find(({ n }) => open(p, n)) ?? byWay[0]).i;
    if (asked.size > 500) asked.clear();
    asked.set(key, best);
    return best;
  };
  // From every corner to every other: how far it is, and which one comes next. Two caves that are not joined are Infinity apart.
  const ways = nodes.map((_, goal) => {
    const far = nodes.map(() => Infinity), after = nodes.map(() => null), left = new Set(nodes.keys());
    far[goal] = 0; // from the goal back, so every corner knows what comes after it
    while (left.size) {
      let a = null;
      for (const i of left) if (a === null || far[i] < far[a]) a = i;
      left.delete(a);
      for (const b of links[a]) {
        const l = far[a] + Math.hypot(nodes[a].x - nodes[b].x, nodes[a].z - nodes[b].z);
        if (l < far[b]) { far[b] = l; after[b] = a; }
      }
    }
    return { far, after };
  });
  /** The last node on the way that is in sight in a straight line. */
  function reach(from, at, after) {
    while (after[at] !== null && open(from, nodes[after[at]])) at = after[at];
    return at;
  }
  /** Metres from one spot below to another. Infinity between caves that are not joined. */
  function far(from, to) {
    const a = closest(from), b = closest(to), way = ways[b].far[a];
    if (way === Infinity) return way;
    const straight = Math.hypot(from.x - to.x, from.z - to.z);
    if (a === b || open(from, to)) return straight;
    // Nobody goes back to the closest node first when a later one is in sight, at either end.
    const c = reach(from, a, ways[b].after), d = reach(to, b, ways[c].after);
    return Math.max(straight, ways[d].far[c] + Math.hypot(nodes[c].x - from.x, nodes[c].z - from.z) + Math.hypot(nodes[d].x - to.x, nodes[d].z - to.z));
  }
  /** The next corner on the way from one spot below to another. */
  const next = (from, to) => around(from, corner(from, to));
  function corner(from, to) {
    if (open(from, to)) return to;
    const { after } = ways[closest(to)], at = reach(from, closest(from), after);
    return Math.hypot(nodes[at].x - from.x, nodes[at].z - from.z) < 2 && after[at] !== null ? nodes[after[at]] : nodes[at];
  }

  // Spots for a light, now on one side of a tunnel and then on the other
  const lamps = roads.flatMap((t) => {
    const spots = [];
    let left = 4.5, side = 1;
    for (let k = 1; k < t.points.length; k++) {
      const a = t.points[k - 1], b = t.points[k], l = Math.hypot(b.x - a.x, b.z - a.z);
      let s = left;
      for (; s < l; s += 5.5, side = -side) {
        const out = (t.r - 0.35) * side;
        const x = mix(a.x, b.x, s / l) - ((b.z - a.z) / l) * out, z = mix(a.z, b.z, s / l) + ((b.x - a.x) / l) * out;
        const c = sample(x, z);
        if (c.roofed && c.inside > 1.5 && c.d < 0 && c.d > -0.9) spots.push({ x, z, r: t.r });
      }
      left = s - l;
    }
    return spots;
  });

  return {
    mouths, rooms: ROOMS, doors, lakes, ponds, roads, lamps, sample, skin, away, next, far, box: BOX,
    /** The section of the map that a spot below belongs to. */
    zoneAt: (x, z) => ZONES[zoned[Math.round((z - BOX.z0) / STEP) * nx + Math.round((x - BOX.x0) / STEP)] ?? 0],
    /** The lair that a spot below belongs to: its room, or null. */
    lairAt: (x, z) => ROOMS.find((c) => c.lair && Math.hypot(x - c.x, z - c.z) < c.r + 4) ?? null,
    /** True for a point between the floor and the ceiling. Nothing on the hills ever is. */
    holds(x, y, z) {
      const c = sample(x, z);
      return c.d < 0.4 && y < c.ceil + 0.6 && y > c.floor - 3;
    },
    /** The height of the hills once the caves are dug: level in front of the openings, thick enough everywhere else. */
    cover(x, z, h) {
      const c = sample(x, z);
      if (c.d > REACH) return h;
      const tree = Math.hypot(x - TREE.x, z - TREE.z);
      const back = Math.cos(TRUNK_DOOR.angle) * (x - TREE.x) + Math.sin(TRUNK_DOOR.angle) * (z - TREE.z) < 0; // where the tunnel leaves the trunk
      if (tree < 12) return tree < (back ? 2 : TRUNK_DOOR.out + 0.5) ? h : Math.max(h, back && c.d < 1.6 && c.roofed ? c.ceil + 0.8 : -99); // no hump below the oak
      if (!c.roofed) return mix(c.floor, h, smooth(0, 12, c.d));
      const roof = c.ceil + ROOF - Math.max(0, c.d - 1) * 1.05;
      return Math.max(h, roof);
    },
    /** The biome of a spot below: how much it belongs to each kind of room. The rest is plain tunnel. */
    shares(x, z) {
      const share = Object.fromEntries(KINDS.map((kind) => [kind, 0]));
      for (const c of ROOMS) share[c.kind] = Math.max(share[c.kind], smooth(c.r + 5, c.r - 3, Math.hypot(x - c.x, z - c.z)));
      return share;
    },
  };
}
