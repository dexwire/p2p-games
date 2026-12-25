// Quests: some villagers ask for a few monsters in one biome, or for things to be gathered there, and pay in gold.
// Rules only, no drawing.
// Everyone works on the same quests, and everyone gets the full pay.

import { ISLE, WHIRL, reachOf } from './island.js';
import { biomes } from './land.js';
import { trailsOf } from './trail.js';

export const BIOME_SIGNS = { forest: '🌳', snow: '❄️', volcano: '🌋', crystal: '💎', meadow: '🌼' };
const COUNT_SIGNS = ['0️⃣', '1️⃣', '2️⃣', '3️⃣', '4️⃣'];
const PAY = { forest: 10, snow: 15, crystal: 20, volcano: 25 }; // gold per monster
export const THINGS = { mushroom: '🍄', herb: '🌿', ember: '🔥', ring: '💍', sunflower: '🌻', star: '⭐', book: '📘' };
const THING_PAY = { mushroom: 5, herb: 7, ember: 11, ring: 9, sunflower: 5, star: 9, book: 10 }; // gold each
const GRAB = 1.6; // metres from which a hero picks something up
const REST = 12; // seconds until someone has a new quest

// [number of the villager in land.js, biome, what to gather there]. Without the last one it is a monster hunt.
const QUESTS = [
  [0, 'forest'], [2, 'snow'], [5, 'volcano'], // goblins
  [10, 'crystal'], [11, 'volcano', 'ember'], [12, 'crystal', 'ring'], // kobolds
  [14, 'forest', 'mushroom'], [15, 'snow', 'herb'], [16, 'forest'], // gnomes
  [17, 'meadow', 'sunflower'], [18, 'snow', 'star'], [19, 'volcano', 'book'], // owls, who only ever ask for things
];

/**
 * state: open (ask for it), active, ready (go back for the gold), and then resting, or done in the adventure. giver: number of the villager.
 * thing: what to gather, or null for monsters. items: where the things still lie, [{ x, y, z }].
 */
export function createQuests(random = Math.random) {
  return QUESTS.map(([giver, biome, thing = null]) => renew({ giver, biome, thing, rest: 0 }, random));
}

/** A quest of the adventure: it is asked for only once, and the arrow leads to whoever has it. */
export function createTask(giver, biome, thing, need) {
  return { giver, biome, thing, rest: 0, state: 'open', need, done: 0, items: null, once: true };
}

function renew(quest, random) {
  return Object.assign(quest, { state: 'open', need: (quest.thing ? 2 : 1) + Math.floor(random() * 3), done: 0, items: null });
}

/** Counts the monsters that fell in this step. Returns the quests that became ready. */
export function stepQuests(quests, events, dt, random = Math.random) {
  const ready = [];
  for (const quest of quests) {
    if (quest.state === 'resting') {
      quest.rest -= dt;
      if (quest.rest <= 0) renew(quest, random);
    }
    for (const event of events) {
      if (quest.state !== 'active' || quest.thing || event.type !== 'down' || event.fighter.biome !== quest.biome) continue;
      quest.done++;
      if (quest.done === quest.need) {
        quest.state = 'ready';
        ready.push(quest);
      }
    }
  }
  return ready;
}

// Every spot of a biome that a hero can walk to from the campfire there, found once for each land.
const known = new WeakMap();
function spotsOf(biome, land) {
  if (!known.has(land)) known.set(land, {});
  const spots = known.get(land);
  if (spots[biome]) return spots[biome];
  const under = biome === 'crystal';
  const start = campOf(biome, land);
  const height = (x, z) => land.height(x, z, under);
  const free = (x, z) => {
    const y = height(x, z);
    if (Math.hypot(x, z) > land.radius - 4 || (biome === 'meadow' && Math.hypot(x - start.x, z - start.z) > 38)
      || land.caves?.mouths.some((m) => Math.hypot(x - m.x, z - m.z) < 7) // not on the rocks over a cave opening
      || Math.hypot(x - WHIRL.x, z - WHIRL.z) < 8 || // nobody should be blown away while picking a flower
      land.under(x, y, z) !== under || land.lava(x, y, z)) return false;
    return [0.7, 1.4].every((up) => !land.solid(x, y + up, z, 0.6));
  };
  const queue = [];
  // The campfire itself is in the way, so set off from around it.
  for (const [dx, dz] of [[3, 0], [-3, 0], [0, 3], [0, -3]]) queue.push([Math.round(start.x) + dx, Math.round(start.z) + dz]);
  const seen = new Set(queue.map(String));
  const found = [];
  for (const [x, z] of queue) { // grows while it runs
    if (!free(x, z)) continue;
    const share = under ? land.caves.shares(x, z).crystal : biomes(x, z)[biome];
    const y = height(x, z);
    const cool = [[2.5, 0], [-2.5, 0], [0, 2.5], [0, -2.5]].every(([dx, dz]) => !land.lava(x + dx, height(x + dx, z + dz), z + dz));
    if (share > 0.7 && cool && (under || trailsOf(land).far({ x, z }, start) < Infinity) && !land.safe(x, y, z, 2) && land.monsters.every((m) => Math.hypot(m.x - x, m.z - z) > 4)) found.push({ x, y, z });
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const next = [x + dx, z + dz];
      if (seen.has(String(next)) || Math.abs(height(...next) - y) > 0.7) continue; // too steep
      seen.add(String(next));
      queue.push(next);
    }
  }
  return (spots[biome] = found);
}

/** Lays out what has to be gathered, and lets the heroes pick it up. Returns what they took: [{ x, y, z, quest }]. */
export function gather(quests, heroes, land, random = Math.random) {
  const taken = [];
  for (const quest of quests) {
    if (!quest.thing || quest.state !== 'active') continue;
    if (!quest.items) {
      quest.items = [];
      const { gates } = land;
      const spots = spotsOf(quest.biome, land).filter((s) => !gates || gates.isOpen(s.x, s.y, s.z));
      for (let apart = 14; quest.items.length < quest.need; apart *= 0.93) {
        const spot = spots[Math.floor(random() * spots.length)];
        if (quest.items.every((i) => Math.hypot(i.x - spot.x, i.z - spot.z) > apart)) quest.items.push({ ...spot });
      }
    }
    quest.items = quest.items.filter((item) => {
      const finder = heroes.find((f) => f.down === 0 && Math.abs(f.y - item.y) < 2 && Math.hypot(f.x - item.x, f.z - item.z) < GRAB);
      if (!finder) return true;
      finder.quest = quest;
      taken.push({ ...item, quest });
      return false;
    });
    quest.done = quest.need - quest.items.length;
    if (quest.done === quest.need) quest.state = 'ready';
  }
  return taken;
}

/** The campfire closest to the monsters of a biome. The meadow has none, and its things lie in the open field. */
function campOf(biome, land) {
  const home = land.monsters.find((m) => m.biome === biome) ?? land.ways.whirl[0];
  const far = (c) => Math.hypot(c.x - home.x, c.z - home.z);
  return land.camps.slice(1).filter((c) => Boolean(c.under) === Boolean(home.under)).reduce((a, b) => (far(a) < far(b) ? a : b));
}

export const signOf = (quest) => (quest.thing ? THINGS[quest.thing] : '🗿');
export const payOf = (quest) => (quest.thing ? THING_PAY[quest.thing] : PAY[quest.biome]) * quest.need;

/** What happens when a hero talks to the giver: 'accept', 'pay' or null. */
export function talkTo(quest) {
  if (quest.state === 'open') {
    quest.state = 'active';
    return 'accept';
  }
  if (quest.state === 'ready') {
    quest.state = quest.once ? 'done' : 'resting';
    quest.rest = REST;
    return 'pay';
  }
  return null;
}

/** What the giver says, in emoji. Null for the usual words. */
export function wordsOf(quest) {
  const { state, biome, need, done } = quest;
  const what = signOf(quest);
  const place = BIOME_SIGNS[biome];
  if (state === 'open') return `${place} ${what} ${COUNT_SIGNS[need]} 💰`;
  if (state === 'active') return `👉 ${place} ${what} ${COUNT_SIGNS[need - done]}`;
  if (state === 'ready') return `${place} 🎉 😍 💰`;
  return null;
}

// Someone up in the gnomes' oak: first to the foot of the stairs, then from step to step.
function upstairs(hero, goal, land) {
  if (goal.y < land.height(goal.x, goal.z) + 2) return null;
  const { stairs } = land;
  const tree = land.havens.at(-1);
  const out = Math.hypot(hero.x - tree.x, hero.z - tree.z);
  const last = stairs.findIndex((s) => s.floor && s.y > goal.y - 0.6);
  if (Math.abs(stairs[last].y - hero.y) < 0.5 && out < stairs[last].floor - 0.7) return null; // there already
  const far = (s) => Math.hypot(s.x - hero.x, s.z - hero.z);
  let at = far(stairs[0]) < 1.4 ? 0 : -1, best = 1;
  for (let i = 1; i <= last; i++) {
    // The last step is as high as the floor, which is wide.
    if (far(stairs[i]) < (stairs[i].floor ? 2 : best) && Math.abs(stairs[i].y - hero.y) < 0.2) { best = far(stairs[i]); at = i; }
  }
  const floor = stairs.findIndex((s) => s.floor && Math.abs(s.y - hero.y) < 0.15 && out < s.floor - 0.7);
  if (at >= 0 && (floor < 0 || at > floor + 3)) {
    do at++; while (at < last && far(stairs[at]) < 0.9);
    return stairs[Math.min(at, last)];
  }

  // Round the trunk to where the next stairs begin
  const angleOf = (p) => Math.atan2(p.z - tree.z, p.x - tree.x);
  const on = (r, a) => ({ x: tree.x + Math.cos(a) * r, z: tree.z + Math.sin(a) * r });
  const foot = floor < 0 ? stairs[0] : stairs[floor + 3];
  const here = angleOf(hero);
  const left = Math.atan2(Math.sin(angleOf(foot) - here), Math.cos(angleOf(foot) - here)); // the short way
  const near = Math.abs(left) < 0.5;
  if (floor >= 0) return near ? (far(foot) < 0.8 ? stairs[floor + 4] : foot) : on(3.3, here + Math.sign(left) * 0.45);
  if (left > 0 && left < 1) return foot; // no steps on this side
  if (out > 8.6) return left > -0.25 && left <= 0 ? foot : on(10.5, here + Math.sign(left) * 0.45);
  // On the ground beneath: the lowest steps are in the way, so go out beside them.
  return left > -1.1 && left <= 0 ? on(5.5, here - 0.5) : on(11, here);
}

// From the island to something on the ground: straight on, or if that lies right below, over the closest edge.
function overEdge(hero, goal) {
  const outside = (p, more) => Math.hypot(p.x - ISLE.x, p.z - ISLE.z) > reachOf(Math.atan2(p.z - ISLE.z, p.x - ISLE.x)) + more;
  if (hero.y < ISLE.top - 1 || outside(hero, 1) || outside(goal, 3)) return goal;
  const a = Math.atan2(hero.z - ISLE.z, hero.x - ISLE.x), r = reachOf(a) + 4;
  return { x: ISLE.x + Math.cos(a) * r, z: ISLE.z + Math.sin(a) * r };
}

// The way to a goal. via: where to walk now. beam: where the light stands, at the goal or at the cave opening before it.
function wayTo(hero, goal, land) {
  // Looked up only for the goal that is chosen in the end.
  const trail = (to) => () => trailsOf(land).next(hero, to);
  const below = land.under(hero.x, hero.y, hero.z), deep = land.under(goal.x, goal.y, goal.z);
  const straight = Math.hypot(goal.x - hero.x, goal.z - hero.z);
  const up = land.aloft(hero.x, hero.y, hero.z), high = land.aloft(goal.x, goal.y, goal.z);
  if (high && !up) {
    // To the owls: out of the caves first, then to the whirlwind or the balloon, whichever is closer.
    const ends = [land.ways.whirl[0], land.ways.balloon[0]];
    const [ride] = ends.sort((a, b) => Math.hypot(a.x - hero.x, a.z - hero.z) - Math.hypot(b.x - hero.x, b.z - hero.z));
    return wayTo(hero, ride, land);
  }
  // From the island, straight on and over the edge
  if (up && !deep) return { via: high ? goal : overEdge(hero, goal), beam: goal, dist: straight };
  if (below && deep) return { via: land.caves.next(hero, goal), beam: goal, dist: straight };
  // Up in the oak, or on the way there
  if (!below && !deep && goal.y > hero.y - 1 && goal.y > land.height(goal.x, goal.z) + 2) {
    const [foot] = land.stairs;
    if (Math.hypot(goal.x - hero.x, goal.z - hero.z) > 16) return { via: trail(foot), beam: goal, dist: straight };
    const via = upstairs(hero, goal, land);
    if (via) return { via, beam: goal, dist: straight };
  }
  if (below === deep) return { via: trail(goal), beam: goal, dist: straight };
  // In the open cutting in front of a cave it is only a walk from here.
  if (below && !land.caves.sample(hero.x, hero.z).roofed) return { via: trail(goal), beam: goal, dist: straight };
  const outer = below ? goal : hero;
  // From the hills, first to the front of the opening and not to its roof.
  const doors = land.caves.mouths.filter((m) => !land.gates || land.gates.isOpenOutside(m.x - m.dx * 4, m.z - m.dz * 4)).map((m) => ({ x: m.x - m.dx * 4.5, y: m.y, z: m.z - m.dz * 4.5 }));
  const total = (d) => Math.hypot(d.x - hero.x, d.z - hero.z) + Math.hypot(d.x - goal.x, d.z - goal.z);
  const door = doors.reduce((a, b) => (total(b) < total(a) ? b : a));
  const close = Math.hypot(outer.x - door.x, outer.z - door.z) < 3;
  return { via: below ? land.caves.next(hero, door) : trail(door), beam: close && below ? goal : door, dist: total(door) };
}

/**
 * Where a hero should go now: the closest wanted monster or thing, or a villager who owes gold. Null without a quest.
 * In the adventure also the villager who has the next one.
 * hero.quest: the one they took up or gathered for last. It comes first until it is paid, so that the arrow doesn't
 * lead off to another quest halfway through.
 */
export function goalOf(quests, hero, fighters, land) {
  const villagers = fighters.filter((f) => f.kind === 'villager');
  let goal = null;
  let best = Infinity;
  const offer = (at, quest) => {
    const way = wayTo(hero, at, land);
    if (way.dist < best) {
      best = way.dist;
      goal = { x: at.x, y: at.y, z: at.z, ...way, quest };
    }
  };
  const going = quests.filter((q) => q.state === 'active' || q.state === 'ready' || (q.once && q.state === 'open'));
  for (const quest of going.includes(hero.quest) ? [hero.quest] : going) {
    if (quest.state === 'ready' || quest.state === 'open') offer(villagers[quest.giver], quest);
    if (quest.state !== 'active') continue;
    if (quest.thing) {
      quest.items?.forEach((item) => offer(item, quest));
      continue;
    }
    const wanted = fighters.filter((f) => f.kind === 'rock' && f.biome === quest.biome && f.down === 0);
    wanted.forEach((f) => offer(f, quest));
    // All of them are heaps right now. They only get up with nobody close, so wait at the campfire.
    if (!wanted.length) {
      const camp = campOf(quest.biome, land);
      offer({ x: camp.x, y: land.height(camp.x, camp.z, camp.under), z: camp.z }, quest);
    }
  }
  if (typeof goal?.via === 'function') goal.via = goal.via();
  return goal;
}

/** The same for a place: { x, y, z }. */
export function goalAt(hero, place, land) {
  const way = wayTo(hero, place, land);
  return { ...place, ...way, via: typeof way.via === 'function' ? way.via() : way.via };
}
