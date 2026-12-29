// The sections of the map, and the walls between those that are open and those that are not. No drawing.
// The town is a circle in the middle. Around it, the land is cut like a cake. The caves below and the islands are sections too.
import { SLICES } from './atlas.js';
import { LAIRS } from './caves.js';

const DEGREE = Math.PI / 180;
const TOWN = 46; // its radius
const BODY = 0.55; // how far heroes stay from a wall

export const ZONES = ['town', ...SLICES.map(([name]) => name), 'crystal', 'shrooms', 'icecave', 'magma', 'goldmine', 'grotto', 'sky', 'snowsky', ...LAIRS];
/** All but the lairs of the bosses. Those open once the adventure has been finished. */
export const VALLEY = ZONES.filter((name) => !LAIRS.includes(name));

function zoneOnHills(x, z) {
  if (Math.hypot(x, z) < TOWN) return 'town';
  const [[, first]] = SLICES;
  const angle = ((Math.atan2(z, x) / DEGREE - first + 720) % 360) + first;
  return SLICES.find(([, from, to]) => angle >= from && angle < to)[0];
}

/** Which sections of a land are open. Everything is, until lock() is called. */
export function createGates(land) {
  let open = null; // a Set of names, or null for all of them
  let walls = [];

  const buried = (x, y, z) => land.under(x, y, z) && land.caves.sample(x, z).roofed;
  const zoneAt = (x, y, z) => (land.aloft(x, y, z) ?? (buried(x, y, z) ? land.caves.zoneAt(x, z) : zoneOnHills(x, z)));

  const gates = {
    version: 0, // changes whenever something opens or closes
    get walls() { return walls; },
    get locked() { return open !== null; },
    /** names: the sections that are open, or null for all. */
    set(names) {
      open = names && new Set(names);
      gates.version++;
      walls = [];
      if (!open) return;
      SLICES.forEach(([name, from], i) => {
        const before = SLICES.at(i - 1)[0], a = from * DEGREE;
        // side: 1 when the open part lies towards larger angles, or outside of the town
        if (open.has(name) !== open.has(before)) walls.push({ x: Math.cos(a), z: Math.sin(a), side: open.has(name) ? 1 : -1 });
      });
      for (const [name, from, to] of SLICES) {
        if (open.has(name) !== open.has('town')) walls.push({ from: from * DEGREE, to: to * DEGREE, side: open.has(name) ? 1 : -1 });
      }
      // Curtains across the cave openings
      for (const m of land.caves.mouths) {
        if (open.has(m.zone) !== open.has(zoneOnHills(m.x - m.dx * 4, m.z - m.dz * 4))) walls.push({ mouth: m });
      }
      // And across the tunnels from one section to another
      for (const d of land.caves.doors) if (open.has(d.between[0]) !== open.has(d.between[1])) walls.push({ mouth: d });
    },
    /** The section a point belongs to. */
    zoneAt,
    has: (name) => open === null || open.has(name),
    isOpen: (x, y, z) => open === null || open.has(zoneAt(x, y, z)),
    /** The section on top of the hills at a point, whatever lies below it. */
    zoneOutside: zoneOnHills,
    /** For a point on top of the hills. */
    isOpenOutside: (x, z) => open === null || open.has(zoneOnHills(x, z)),
    /** Keeps a hero out of closed sections. from: where they were before this step. Returns true if a wall held them. */
    hold(f, from) {
      if (!open) return false;
      let held = false;
      if (!buried(f.x, f.y, f.z) && !land.aloft(f.x, f.y, f.z)) {
        for (const w of walls) {
          if (w.mouth) continue;
          const out = Math.hypot(f.x, f.z);
          let gap, nx, nz; // metres to the wall on the open side, and the way there
          if (w.from === undefined) {
            if (f.x * w.x + f.z * w.z < TOWN - BODY) continue;
            [nx, nz] = [-w.z * w.side, w.x * w.side];
            gap = f.x * nx + f.z * nz;
          } else {
            const angle = ((Math.atan2(f.z, f.x) - w.from + Math.PI * 4) % (Math.PI * 2)) + w.from;
            if (angle > w.to || out === 0) continue;
            [nx, nz] = [(f.x / out) * w.side, (f.z / out) * w.side];
            gap = (out - TOWN) * w.side;
          }
          if (gap >= BODY || gap < -3) continue;
          f.x += nx * (BODY - gap);
          f.z += nz * (BODY - gap);
          held = true;
        }
      }
      if (!gates.isOpen(f.x, f.y, f.z) && gates.isOpen(from.x, from.y, from.z)) {
        Object.assign(f, from);
        held = true;
      }
      return held;
    },
  };
  return gates;
}

/** Points along a wall, for drawing: [[x, z], ...]. far: how far out the hills go. */
export function lineOf(wall, far) {
  const line = [];
  if (wall.mouth) {
    const { x, z, dx, dz, r } = wall.mouth, wide = r + 0.8;
    for (let s = -wide; s <= wide + 0.01; s += wide / 3) line.push([x - dz * s, z + dx * s]);
  } else if (wall.from === undefined) {
    for (let r = TOWN; r <= far; r += 1.5) line.push([wall.x * r, wall.z * r]);
  } else {
    const steps = Math.ceil(((wall.to - wall.from) * TOWN) / 1.5);
    for (let i = 0; i <= steps; i++) {
      const a = wall.from + ((wall.to - wall.from) * i) / steps;
      line.push([Math.cos(a) * TOWN, Math.sin(a) * TOWN]);
    }
  }
  return line;
}
