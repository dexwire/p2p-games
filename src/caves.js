// The world below: tunnels and caverns under the hills. No rendering here, like land.js.
// Seen from above, no two of them cross, so every spot has at most one floor and one ceiling below the ground.
import { mix, noise, smooth } from './noise.js';

// r: half the width. h: height in the middle. y: the floor.
export const ROOMS = [
  { name: 'crystal', x: 63, z: -51, r: 16, y: -10, h: 12 },
  { name: 'colony', x: 36, z: -24, r: 9.5, y: -4.5, h: 6.2 },
];
// x, z: the middle of the opening. dx, dz: the way in.
const opening = (x, z, tx, tz, r) => { const l = Math.hypot(tx - x, tz - z); return { x, z, dx: (tx - x) / l, dz: (tz - z) / l, r }; };
export const MOUTHS = [
  { ...opening(31, -44, 38, -52, 2.9), look: 'snow' },
  { ...opening(78, -13, 80.5, -23, 2.9), look: 'volcano' },
  { ...opening(20, -21, 28, -23, 1.75), look: 'kobold' },
  { ...opening(38, -5, 37, -15, 1.75), look: 'kobold' },
];
// from and to: number of a mouth, or the name of a room. Heights in between are spread evenly.
const TUNNELS = [
  { from: 0, to: 'crystal', r: 2.9, h: 5.2, via: [[38, -52], [44, -56]] },
  { from: 1, to: 'crystal', r: 2.9, h: 5.2, via: [[80.5, -23], [77, -32], [71, -38]] },
  { from: 2, to: 'colony', r: 1.75, h: 3.1, via: [[25, -23.5]] },
  { from: 3, to: 'colony', r: 1.75, h: 3.1, via: [[37, -12]] },
  { from: 'colony', to: 'crystal', r: 2.1, h: 3.8, via: [[45, -28], [51, -33], [53, -39]] },
];

const STEP = 0.5;
const BOX = { x0: 8, x1: 96, z0: -78, z1: 8 };
const ROOF = 1.2; // least thickness of the ground over a ceiling
const NOWHERE = { d: 99, floor: 0, ceil: 0, roofed: false, inside: 0 };

/** surface(x, z): the height of the hills before the caves are dug. */
export function createCaves(surface) {
  const mouths = MOUTHS.map((m) => ({ ...m, y: surface(m.x - m.dx * 4, m.z - m.dz * 4) }));
  const roads = TUNNELS.map((t) => {
    const end = (e, towards) => {
      if (typeof e === 'number') return { x: mouths[e].x, z: mouths[e].z, y: mouths[e].y };
      const room = ROOMS.find((r) => r.name === e);
      const l = Math.hypot(towards[0] - room.x, towards[1] - room.z);
      const k = (room.r - 3) / l; // flat from the edge of the room on
      return { x: mix(room.x, towards[0], k), z: mix(room.z, towards[1], k), y: room.y };
    };
    const points = [end(t.from, t.via[0]), ...t.via.map(([x, z]) => ({ x, z })), end(t.to, t.via.at(-1))];
    let along = 0;
    points.forEach((p, i) => { along += i ? Math.hypot(p.x - points[i - 1].x, p.z - points[i - 1].z) : 0; p.s = along; });
    const flat = typeof t.from === 'number' ? 2 : 0; // level just inside an opening
    for (const p of points) p.y = mix(points[0].y, points.at(-1).y, Math.max(0, (p.s - flat) / (along - flat)));
    // Runs on into the open air, so the ground in front is level with it.
    if (typeof t.from === 'number') {
      const m = mouths[t.from];
      points.unshift({ x: m.x - m.dx * 4.5, z: m.z - m.dz * 4.5, y: m.y });
    }
    return { ...t, points };
  });

  const nx = (BOX.x1 - BOX.x0) / STEP + 1, nz = (BOX.z1 - BOX.z0) / STEP + 1;
  const edge = new Float32Array(nx * nz).fill(99), floors = new Float32Array(nx * nz), ceils = new Float32Array(nx * nz), depth = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const x = BOX.x0 + i * STEP, z = BOX.z0 + j * STEP;
      let d = 99, sum = 0, y = 0, h = 0, r = 0;
      let least = 99, mouth; // the opening of the closest tunnel, if it has one
      const add = (e, fy, fh, fr, from) => {
        if (e < least) { least = e; mouth = mouths[from]; }
        const k = Math.max(3 - Math.abs(d - e), 0) / 3;
        d = Math.min(d, e) - k * k * 0.75 * (d < 90 ? 1 : 0);
        const w = Math.exp(-Math.max(-20, Math.min(20, e)) * 1.3);
        sum += w; y += fy * w; h += fh * w; r += fr * w;
      };
      for (const c of ROOMS) add(Math.hypot(x - c.x, z - c.z) - c.r + (noise(x * 0.16 + 9, z * 0.16 + 200) - 0.5) * 3.4, c.y, c.h, c.r);
      for (const t of roads) {
        // Heights of all parts of the tunnel count, the close ones most. So there is no step on the inside of a bend.
        let best = Infinity, by = 0, all = 0;
        for (let k = 1; k < t.points.length; k++) {
          const a = t.points[k - 1], b = t.points[k];
          const vx = b.x - a.x, vz = b.z - a.z;
          const u = Math.min(1, Math.max(0, ((x - a.x) * vx + (z - a.z) * vz) / (vx * vx + vz * vz)));
          const e = Math.hypot(x - a.x - vx * u, z - a.z - vz * u);
          best = Math.min(best, e);
          const w = Math.exp(-2.2 * e);
          all += w; by += w * mix(a.y, b.y, u);
        }
        add(best - t.r + (noise(x * 0.4 + 50, z * 0.4 + 250) - 0.5) * t.r * 0.16, by / all, t.h, t.r, t.from);
      }
      if (d > 14) continue;
      const k = j * nx + i;
      edge[k] = d;
      floors[k] = y / sum;
      h /= sum; r /= sum;
      const to = Math.min(1, Math.max(0, -d / Math.min(r, h)));
      ceils[k] = floors[k] + h * (0.52 + 0.48 * Math.sqrt(1 - (1 - to) ** 2));
      // How far in from the closest opening. Below 0 is the open air in front of it.
      depth[k] = 30;
      if (mouth) {
        const s = (x - mouth.x) * mouth.dx + (z - mouth.z) * mouth.dz;
        depth[k] = s < 6 ? s : Math.min(30, Math.max(6, Math.hypot(x - mouth.x, z - mouth.z)));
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
  const closest = (p) => {
    let best = 0, least = Infinity;
    nodes.forEach((n, i) => {
      const l = Math.hypot(n.x - p.x, n.z - p.z) + (open(p, n) ? 0 : 1000);
      if (l < least) { least = l; best = i; }
    });
    return best;
  };
  /** The next corner on the way from one spot below to another. */
  function next(from, to) {
    if (open(from, to)) return to;
    const start = closest(from), goal = closest(to);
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
    let at = start;
    while (after[at] !== null && open(from, nodes[after[at]])) at = after[at];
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
    mouths, rooms: ROOMS, roads, lamps, sample, away, next, box: BOX,
    /** True for a point between the floor and the ceiling. Nothing on the hills ever is. */
    holds(x, y, z) {
      const c = sample(x, z);
      return c.d < 0.4 && y < c.ceil + 0.6 && y > c.floor - 3;
    },
    /** The height of the hills once the caves are dug: level in front of the openings, thick enough everywhere else. */
    cover(x, z, h) {
      const c = sample(x, z);
      if (c.d > 14) return h;
      if (!c.roofed) return mix(c.floor, h, smooth(0, 5, c.d));
      const roof = c.ceil + ROOF - Math.max(0, c.d - 1) * 1.05;
      return Math.max(h, roof);
    },
    /** The biome of a spot below: how much crystal cavern and how much colony. The rest is plain tunnel. */
    shares(x, z) {
      const near = (room) => smooth(room.r + 5, room.r - 3, Math.hypot(x - room.x, z - room.z));
      return { crystal: near(ROOMS[0]), colony: near(ROOMS[1]) };
    },
  };
}
