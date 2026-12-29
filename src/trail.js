// Finds the way on foot over the hills: around cliffs, lava, trees, houses, walls and the hot spring. No drawing.
import { SPRING } from './island.js';

const RISE = 0.7; // the most a hero is led uphill per metre
const CLIFF = 1.15; // rise over run that is too much to climb, see STEEPEST in sim.js
const DROP = 2.5; // and downhill: a small jump down is fine
const SLIDE = 7; // whoever hangs in the side of a cliff already gets down all of it
const AHEAD = 8; // metres the arrow looks ahead
const KEPT = 12; // ways remembered at a time
const FAR = 1e9;
const AROUND = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]].map(([x, z]) => [x, z, Math.hypot(x, z)]);

const known = new WeakMap();

/** The ways of one land, see the end of createTrails. Looking over the whole land takes a moment, so it happens once. */
export function trailsOf(land) {
  if (!known.has(land)) known.set(land, createTrails(land));
  return known.get(land);
}

function createTrails(land) {
  const half = Math.ceil(land.radius), n = half * 2 + 1;
  const heights = new Float32Array(n * n);
  const clear = new Uint8Array(n * n); // where a hero can stand
  const steep = new Uint8Array(n * n); // on the side of a cliff: fine for jumping down, but nobody gets up there
  let free = clear; // the same without the closed sections
  let version = 0;
  let until = Infinity; // when to stop looking for now, see hurry()
  const cell = (x, z) => (Math.round(z) + half) * n + Math.round(x) + half;
  const inside = (x, z) => Math.abs(Math.round(x)) < half && Math.abs(Math.round(z)) < half;
  for (let z = -half; z <= half; z++) {
    for (let x = -half; x <= half; x++) {
      const at = cell(x, z), y = land.height(x, z);
      heights[at] = y;
      steep[at] = Math.hypot(land.height(x + 0.5, z) - land.height(x - 0.5, z), land.height(x, z + 0.5) - land.height(x, z - 0.5)) > CLIFF ? 1 : 0;
      const hot = [[0, 0], [1.2, 0], [-1.2, 0], [0, 1.2], [0, -1.2]].some(([dx, dz]) => land.lava(x + dx, land.height(x + dx, z + dz), z + dz));
      clear[at] = Math.hypot(x, z) < land.radius - 3 && !hot && !(land.ways && Math.hypot(x - SPRING.x, z - SPRING.z) < SPRING.r + 1.5)
        && [[0.5, 0.45], [1.4, 0.6]].every(([up, size]) => !land.solid(x, y + up, z, size)) ? 1 : 0;
    }
  }

  // Close to a drop of several metres, a small bump is enough to fall. A way only leads along there if there is no better one.
  const rim = new Uint8Array(n * n);
  for (let z = 1 - half; z < half; z++) {
    for (let x = 1 - half; x < half; x++) {
      const at = cell(x, z);
      if (!steep[at]) rim[at] = AROUND.some(([dx, dz]) => steep[at + dz * n + dx] && heights[at + dz * n + dx] < heights[at]) ? 1 : 0;
    }
  }

  /** Whether a hero gets from one cell to the next one. */
  const climbs = (from, to, up, long) => up <= RISE * long && up >= (steep[from] ? -SLIDE : -DROP) && (up < 0.15 || !(steep[from] || steep[to]));

  // Everywhere that can be walked to from the town. From the top of some rocks, there is only a way down.
  const reached = new Uint8Array(n * n);
  const edge = [cell(0, 8)];
  reached[edge[0]] = 1;
  while (edge.length) {
    const from = edge.pop();
    for (const [dx, dz, long] of AROUND) {
      const to = from + dz * n + dx;
      if (reached[to] || !clear[to] || !climbs(from, to, heights[to] - heights[from], long)) continue;
      reached[to] = 1;
      edge.push(to);
    }
  }

  // The section each cell is in, so that opening one takes no time in the middle of the game.
  const names = [], zones = new Uint8Array(n * n);
  if (land.gates) {
    for (let at = 0; at < zones.length; at++) {
      const name = land.gates.zoneOutside((at % n) - half, Math.floor(at / n) - half);
      if (!names.includes(name)) names.push(name);
      zones[at] = names.indexOf(name);
    }
  }

  // How far it is to the goal, spreading out from the goal in rings of a quarter metre.
  // It only spreads as far as someone needs: see reach().
  // ground: the cells that can be walked on.
  function spread(goal, ground) {
    const dist = new Float32Array(n * n).fill(FAR);
    const rings = [];
    const add = (at, d) => {
      if (d >= dist[at]) return;
      dist[at] = d;
      (rings[Math.floor(d * 4)] ??= []).push(at);
    };
    // A campfire or a doorstep is not free itself: start with the free ground around it.
    const reachable = inside(goal.x, goal.z) && ground[cell(goal.x, goal.z)];
    if (reachable) add(cell(goal.x, goal.z), 0);
    for (let dz = -3; dz <= 3 && !reachable; dz++) {
      for (let dx = -3; dx <= 3; dx++) {
        if (inside(goal.x + dx, goal.z + dz) && ground[cell(goal.x + dx, goal.z + dz)]) add(cell(goal.x + dx, goal.z + dz), Math.hypot(dx, dz) * 1.5);
      }
    }
    return { x: goal.x, z: goal.z, ground, dist, rings, add, done: 0 };
  }

  /** Spreads a way out until it is known everywhere around a cell, or there is nowhere left to go. Returns null if there was no time to finish: the next call goes on from there. */
  function reach(way, cell, stop = Infinity) {
    const { ground, dist, rings, add } = way;
    const enough = () => (dist[cell] === FAR ? Infinity : (dist[cell] + 12) * 4);
    for (; way.done < rings.length && way.done < enough(); way.done++) {
      const r = way.done;
      for (const at of rings[r] ?? []) { // grows while it runs
        const d = dist[at];
        if (Math.floor(d * 4) < r) continue; // found a shorter way since
        for (const [dx, dz, long] of AROUND) {
          const from = at + dz * n + dx;
          if (!ground[from]) continue;
          const up = heights[at] - heights[from];
          if (climbs(from, at, up, long)) add(from, d + long * (rim[from] ? 3 : 1));
        }
      }
      rings[r] = undefined;
      if (stop < Infinity && performance.now() > stop) {
        way.done++;
        return way.done < rings.length && way.done < enough() ? null : dist;
      }
    }
    return dist;
  }

  let ways = [];
  function wayTo(goal) {
    // Monsters and villagers wander about, so a way to close by will do.
    let way = ways.find((w) => Math.hypot(w.x - goal.x, w.z - goal.z) < 2.5);
    way ??= spread(goal, free);
    ways = [way, ...ways.filter((w) => w !== way)].slice(0, KEPT);
    return way;
  }

  /** True when a hero can walk from one point straight to another. */
  function open(a, b) {
    const long = Math.hypot(b.x - a.x, b.z - a.z), steps = Math.ceil(long * 2);
    let before = land.height(a.x, a.z), onRim = rim[cell(a.x, a.z)];
    for (let i = 1; i <= steps; i++) {
      const x = a.x + ((b.x - a.x) * i) / steps, z = a.z + ((b.z - a.z) * i) / steps, y = land.height(x, z);
      if (rim[cell(x, z)] && !onRim) return false;
      onRim &&= rim[cell(x, z)];
      if (!free[cell(x, z)] || y - before > (steep[cell(x, z)] ? 0.05 : 0.45) || y - before < -DROP || land.solid(x, y + 0.6, z, 0.55)) return false;
      before = y;
    }
    return true;
  }

  // Sections of the map may have opened or closed.
  function refresh() {
    if (!land.gates || version === land.gates.version) return;
    version = land.gates.version;
    ways = [];
    const isOpen = names.map((name) => land.gates.has(name));
    free = clear.map((ok, at) => (ok && isOpen[zones[at]] ? 1 : 0));
  }

  let home = null; // the last way that was asked for in joins()
  const led = new WeakMap(); // hero -> { goal, via }: where they were led last

  return {
    /** Whether there is a way up to a place, with all sections open. */
    leadsTo: (x, z) => reached[cell(x, z)] === 1,
    /** Whether a way leads from a place to another one, with all sections open. Null while it is still looking: ask again. */
    joins(from, to) {
      if (home?.x !== to.x || home.z !== to.z) home = spread(to, clear);
      const at = cell(from.x, from.z);
      const dist = reach(home, at, performance.now() + 1);
      return dist && dist[at] < FAR;
    },
    /** From now on, next() only looks for a way until this time, as of performance.now(), and goes on the next time it is asked. */
    hurry(time) { until = time; },
    /** Metres to walk, or Infinity where no way leads. */
    far(hero, goal) {
      refresh();
      const at = cell(hero.x, hero.z);
      const d = inside(hero.x, hero.z) ? reach(wayTo(goal), at)[at] : FAR;
      return d === FAR ? Infinity : d;
    },
    /** Where to walk now: a point a few steps further along the way, or the goal itself when it is close. */
    next(hero, goal) {
      const before = led.get(hero);
      // While it is still looking, the hero goes on as before, or else straight to the goal.
      const via = find(hero, goal) ?? (before && Math.hypot(before.goal.x - goal.x, before.goal.z - goal.z) < 10 ? before.via : goal);
      led.set(hero, { goal: { x: goal.x, z: goal.z }, via });
      return via;
    },
  };

  /** Where next() leads, or null while there was no time to find out. */
  function find(hero, goal) {
    refresh();
    if (!inside(hero.x, hero.z)) return goal;
    const straight = Math.hypot(goal.x - hero.x, goal.z - hero.z);
    if (straight < 1.6 || (straight < AHEAD && open(hero, goal))) return goal;
    let at = cell(hero.x, hero.z);
    const dist = reach(wayTo(goal), at, until);
    if (!dist) return null;
    if (dist[at] === FAR) {
      // In a bush or up on something: first to the closest ground that leads there.
      let best = FAR;
      for (let dz = -6; dz <= 6; dz++) {
        for (let dx = -6; dx <= 6; dx++) {
          if (!inside(hero.x + dx, hero.z + dz)) continue;
          const c = cell(hero.x + dx, hero.z + dz), d = dist[c] + Math.hypot(dx, dz) * 3 + Math.max(0, heights[c] - land.height(hero.x, hero.z) - 0.5) * 1000;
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
        if (dist[to] < dist[best] && climbs(at, to, up, long)) best = to;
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
  }
}
