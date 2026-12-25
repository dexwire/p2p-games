// Finds the way on foot over the hills: around cliffs, lava, trees, houses and the whirlwind. No drawing.
import { WHIRL } from './island.js';

const RISE = 0.7; // the most a hero is led uphill per metre
const DROP = 2.5; // and downhill: a small jump down is fine
const AHEAD = 8; // metres the arrow looks ahead
const KEPT = 12; // ways remembered at a time
const FAR = 1e9;
const AROUND = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]].map(([x, z]) => [x, z, Math.hypot(x, z)]);

const known = new WeakMap();

/** The ways of one land: { next(hero, goal) }. Looking over the whole land takes a moment, so it happens once. */
export function trailsOf(land) {
  if (!known.has(land)) known.set(land, createTrails(land));
  return known.get(land);
}

function createTrails(land) {
  const half = Math.ceil(land.radius), n = half * 2 + 1;
  const heights = new Float32Array(n * n);
  const clear = new Uint8Array(n * n); // where a hero can stand
  let free = clear; // the same without the closed sections
  let version = 0;
  const cell = (x, z) => (Math.round(z) + half) * n + Math.round(x) + half;
  const inside = (x, z) => Math.abs(Math.round(x)) < half && Math.abs(Math.round(z)) < half;
  for (let z = -half; z <= half; z++) {
    for (let x = -half; x <= half; x++) {
      const at = cell(x, z), y = land.height(x, z);
      heights[at] = y;
      const hot = [[0, 0], [1.2, 0], [-1.2, 0], [0, 1.2], [0, -1.2]].some(([dx, dz]) => land.lava(x + dx, land.height(x + dx, z + dz), z + dz));
      clear[at] = Math.hypot(x, z) < land.radius - 3 && !hot && !(land.ways && Math.hypot(x - WHIRL.x, z - WHIRL.z) < WHIRL.r + 2)
        && [[0.5, 0.45], [1.4, 0.6]].every(([up, size]) => !land.solid(x, y + up, z, size)) ? 1 : 0;
    }
  }

  // How far it is to the goal from everywhere, spreading out from the goal in rings of a quarter metre.
  function spread(goal) {
    const dist = new Float32Array(n * n).fill(FAR);
    const rings = [];
    const add = (at, d) => {
      if (d >= dist[at]) return;
      dist[at] = d;
      (rings[Math.floor(d * 4)] ??= []).push(at);
    };
    // A campfire or a doorstep is not free itself: start with the free ground around it.
    const reachable = inside(goal.x, goal.z) && free[cell(goal.x, goal.z)];
    if (reachable) add(cell(goal.x, goal.z), 0);
    for (let dz = -3; dz <= 3 && !reachable; dz++) {
      for (let dx = -3; dx <= 3; dx++) {
        if (inside(goal.x + dx, goal.z + dz) && free[cell(goal.x + dx, goal.z + dz)]) add(cell(goal.x + dx, goal.z + dz), Math.hypot(dx, dz) * 1.5);
      }
    }
    for (let r = 0; r < rings.length; r++) {
      for (const at of rings[r] ?? []) { // grows while it runs
        const d = dist[at];
        if (Math.floor(d * 4) < r) continue; // found a shorter way since
        for (const [dx, dz, long] of AROUND) {
          const from = at + dz * n + dx;
          if (!free[from]) continue;
          const up = heights[at] - heights[from];
          if (up <= RISE * long && up >= -DROP) add(from, d + long);
        }
      }
    }
    return { x: goal.x, z: goal.z, dist };
  }

  let ways = [];
  function wayTo(goal) {
    // Monsters and villagers wander about, so a way to close by will do.
    let way = ways.find((w) => Math.hypot(w.x - goal.x, w.z - goal.z) < 2.5);
    way ??= spread(goal);
    ways = [way, ...ways.filter((w) => w !== way)].slice(0, KEPT);
    return way;
  }

  /** True when a hero can walk from one point straight to another. */
  function open(a, b) {
    const long = Math.hypot(b.x - a.x, b.z - a.z), steps = Math.ceil(long * 2);
    let before = land.height(a.x, a.z);
    for (let i = 1; i <= steps; i++) {
      const x = a.x + ((b.x - a.x) * i) / steps, z = a.z + ((b.z - a.z) * i) / steps, y = land.height(x, z);
      if (!free[cell(x, z)] || y - before > 0.45 || y - before < -DROP || land.solid(x, y + 0.6, z, 0.55)) return false;
      before = y;
    }
    return true;
  }

  // Sections of the map may have opened or closed.
  function refresh() {
    if (!land.gates || version === land.gates.version) return;
    version = land.gates.version;
    ways = [];
    free = clear.map((ok, at) => (ok && land.gates.isOpenOutside((at % n) - half, Math.floor(at / n) - half) ? 1 : 0));
  }

  return {
    /** Metres to walk, or Infinity where no way leads. */
    far(hero, goal) {
      refresh();
      const d = inside(hero.x, hero.z) ? wayTo(goal).dist[cell(hero.x, hero.z)] : FAR;
      return d === FAR ? Infinity : d;
    },
    /** Where to walk now: a point a few steps further along the way, or the goal itself when it is close. */
    next(hero, goal) {
      refresh();
      if (!inside(hero.x, hero.z)) return goal;
      const straight = Math.hypot(goal.x - hero.x, goal.z - hero.z);
      if (straight < 1.6 || (straight < AHEAD && open(hero, goal))) return goal;
      const { dist } = wayTo(goal);
      let at = cell(hero.x, hero.z);
      if (dist[at] === FAR) {
        // In a bush or up on something: first to the closest ground that leads there.
        let best = FAR;
        for (let dz = -6; dz <= 6; dz++) {
          for (let dx = -6; dx <= 6; dx++) {
            if (!inside(hero.x + dx, hero.z + dz)) continue;
            const c = cell(hero.x + dx, hero.z + dz), d = dist[c] + Math.hypot(dx, dz) * 3;
            if (dist[c] < FAR && d < best) { best = d; at = c; }
          }
        }
        if (best === FAR) return goal;
      }
      const spot = (c) => ({ x: (c % n) - half, z: Math.floor(c / n) - half });
      let via = spot(at);
      for (let i = 0; i < AHEAD; i++) {
        let best = at;
        for (const [dx, dz, long] of AROUND) {
          const to = at + dz * n + dx;
          const up = heights[to] - heights[at];
          if (dist[to] < dist[best] && up <= RISE * long && up >= -DROP) best = to;
        }
        if (best === at) {
          if (i < 2) return goal; // at the end of the way, the rest is up to the hero
          break;
        }
        at = best;
        // Straight to the furthest point that can be reached that way. The first step always counts.
        if (i < 1 || open(hero, spot(at))) via = spot(at);
      }
      return via;
    },
  };
}
