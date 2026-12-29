// Quests: some villagers ask for a few monsters in one biome, or for things to be gathered there, and pay in gold.
// Rules only, no drawing.
// Everyone works on the same quests, and everyone gets the full pay.

import { KINDS } from './caves.js';
import { SPRING, isleAt, reachOf } from './island.js';
import { SLICES } from './atlas.js';
import { biomes } from './land.js';
import { GATES } from './town.js';
import { trailsOf } from './trail.js';

export const BIOME_SIGNS = { forest: '🌳', swamp: '🐸', snow: '❄️', desert: '🏜️', canyon: '🏞️', volcano: '🌋', crystal: '💎', shrooms: '🍄', icecave: '🧊', magma: '♨️', goldmine: '⛏️', grotto: '💧', meadow: '🌼', castle: '🏰' };
const BELOW = new Set(KINDS); // biomes under the ground
const PAY = { forest: 10, shrooms: 13, swamp: 12, grotto: 14, snow: 15, desert: 17, icecave: 19, crystal: 20, canyon: 21, goldmine: 23, volcano: 25, magma: 27 }; // gold per monster
export const THINGS = { mushroom: '🍄', herb: '🌿', ember: '🔥', ring: '💍', sunflower: '🌻', star: '⭐', book: '📘', blossom: '🌺', snail: '🐌', fish: '🐟', jar: '🏺', egg: '🥚', butterfly: '🦋', key: '🔑', lizard: '🦎', apple: '🍎', honey: '🍯', frog: '🐸', lily: '🪷', cactus: '🌵', feather: '🪶', nugget: '🪙', lantern: '🏮', pearl: '🦪', shell: '🐚' };
const THING_PAY = { mushroom: 5, herb: 7, ember: 11, ring: 9, sunflower: 5, star: 9, book: 10, blossom: 8, snail: 8, fish: 10, jar: 9, egg: 11, butterfly: 7, key: 13, lizard: 12, apple: 5, honey: 6, frog: 6, lily: 7, cactus: 9, feather: 10, nugget: 12, lantern: 11, pearl: 9, shell: 8 }; // gold each
const GRAB = 1.6; // metres from which a hero picks something up
const REST = 12; // seconds until someone has a new quest
const NEVER = () => false;

// [number of the villager in land.js, biome, what to gather there or null for a monster hunt, what it unlocks, 'edge' if one of the things lies far out].
// Everything in the shops and at the mirror is unlocked by one of these: an item by its id, see cosmetics.js, and a part of a character by its name, see builds.js.
export const QUESTS = [
  // Hills
  [38, 'meadow', 'apple', ['cowboy']], [39, 'meadow', 'honey', ['color:3']], [17, 'meadow', 'sunflower', ['creature:1', 'move:1']], [30, 'meadow', 'apple', ['bow', 'bunny']],
  // Forest, and below it
  [29, 'forest', null, ['leaves']], [14, 'forest', 'mushroom', ['size:0'], 'edge'], [16, 'forest', null, ['weapon:3', 'glasses']], [34, 'forest', 'butterfly', ['party', 'color:8'], 'edge'],
  [45, 'shrooms', null, ['special:3', 'wizard']], [46, 'shrooms', 'snail', ['creature:3', 'move:3']], [26, 'shrooms', 'mushroom', ['chef']], [15, 'shrooms', 'butterfly', ['hearts', 'heartglasses']],
  // Swamp
  [4, 'swamp', 'frog', ['color:4']], [1, 'swamp', null, ['size:3']], [7, 'swamp', 'lily', ['flowers'], 'edge'], [0, 'swamp', null, ['pumpkin']],
  // The grotto below the swamp
  [54, 'grotto', null, ['froghood']], [55, 'grotto', 'pearl', ['pearls']], [56, 'grotto', 'shell', ['snorkel']], [57, 'grotto', null, ['bubbles']],
  // Snow, and below it
  [40, 'snow', 'herb', ['size:1', 'scarf'], 'edge'], [41, 'snow', null, ['viking']], [47, 'snow', 'star', ['stars', 'starglasses'], 'edge'], [23, 'snow', null, ['santa']],
  [41, 'icecave', null, ['size:4']], [48, 'icecave', 'egg', ['color:9', 'snow']], [25, 'icecave', 'fish', ['color:6', 'tie']], [27, 'icecave', null, ['color:5', 'bell']],
  // Desert, and below it
  [10, 'desert', null, ['creature:0', 'move:0', 'color:2']], [12, 'desert', 'blossom', ['daisies'], 'edge'], [24, 'desert', 'jar', ['pirate'], 'edge'], [22, 'desert', null, ['crown']],
  [10, 'crystal', null, ['weapon:0']], [12, 'crystal', 'ring', ['color:7']], [13, 'crystal', 'lizard', ['bolts']], [11, 'crystal', 'key', ['monocle']],
  // Canyon
  [43, 'canyon', null, ['color:1']], [44, 'canyon', 'cactus', ['lei'], 'edge'], [59, 'canyon', 'feather', ['medal']], [58, 'canyon', 'jar', ['shades']],
  // The gold mine between the canyon and the volcano
  [50, 'goldmine', null, ['miner']], [51, 'goldmine', 'nugget', ['coins']], [52, 'goldmine', 'lantern', ['goggles']], [53, 'goldmine', null, ['chain']],
  // Volcano, and below it
  [5, 'volcano', null, ['special:0', 'flames']], [28, 'volcano', 'ember', ['notes'], 'edge'], [19, 'volcano', 'book', ['special:1'], 'edge'], [11, 'volcano', null, ['weapon:1']],
  [22, 'magma', null, ['creature:4', 'color:10']], [31, 'magma', 'key', ['patch']], [33, 'magma', 'lizard', ['rainbow']], [53, 'magma', null, ['tophat']],
].map(([giver, biome, thing, gives, edge]) => ({ giver, biome, thing, gives, edge: edge === 'edge' }));

/**
 * One for each villager who has any. Those with several take turns, a new one each time, and those never done before come first.
 * isDone(quest): whether it was ever done on this device, see unlocks.js.
 * state: open (ask for it), active, ready (go back for the gold), and then resting, or done in the adventure. giver: number of the villager.
 * thing: what to gather, or null for monsters. items: where the things still lie, [{ x, y, z }]. gives: what it unlocks.
 */
export function createQuests(random = Math.random, isDone = NEVER) {
  return [...new Set(QUESTS.map((q) => q.giver))].map((giver) => {
    const turns = QUESTS.filter((q) => q.giver === giver);
    return renew({ turns, turn: -1, rest: 0 }, random, isDone);
  });
}

/** A quest of the adventure: it is asked for only once, and the arrow leads to whoever has it. */
export function createTask(giver, biome, thing, need) {
  // Someone else may ask for it than in free play. What it unlocks stays the same.
  const fits = [(q) => q.giver === giver && q.biome === biome && q.thing === thing, (q) => q.biome === biome && q.thing === thing];
  const { gives, edge } = QUESTS.find(fits.find((fit) => QUESTS.some(fit)));
  return { giver, biome, thing, gives, edge, rest: 0, state: 'open', need, done: 0, items: null, once: true, main: true };
}

export const HEARTS = ['🧡', '💜', '💛', '💚']; // of the four heroes

/** Looking for a friend: done as soon as someone gets there. place: { x, z, under, biome } */
export const createSearch = (hero, place) => ({ find: hero, place, biome: place.biome, thing: null, gives: [], state: 'active', need: 1, done: 0, items: null, once: true, main: true });
const MEET = 4; // metres

/** The fight for the castle. foes: the fighters who are there now, see createSiege. */
export const createBattle = () => ({ battle: true, biome: 'castle', thing: null, gives: [], state: 'active', need: WAVES.flat().length, done: 0, wave: 0, foes: [], items: null, once: true, main: true });

/** One monster from each biome. First those from the hills at the gates of their own land, then those from below in the middle of the town, and last the giant. */
export const WAVES = [['desert', 'canyon', 'volcano', 'forest', 'swamp', 'snow'], ['shrooms', 'grotto', 'icecave', 'crystal', 'goldmine'], ['magma']];

/** Where the monsters of a wave stand: spawns for createFighter. They go for the heroes wherever those are, also in the town. */
export function createSiege(wave, land) {
  return WAVES[wave].map((biome, i) => {
    const slice = SLICES.findIndex(([name]) => name === biome);
    const a = slice >= 0 ? (GATES[slice] * Math.PI) / 180 : Math.PI * (0.2 + i * 0.24), out = slice >= 0 ? 41 : 12.5;
    const giant = biome === 'magma';
    const x = giant ? 0 : Math.cos(a) * out, z = giant ? 13 : Math.sin(a) * out;
    return { biome, x, z, y: land.height(x, z) + (slice >= 0 ? 0 : 15), yaw: Math.atan2(x, z), anywhere: true, siege: true, ...(giant && { giant: true, hearts: 22 }) };
  });
}

/** Seconds without new side quests after someone took or turned in the main quest. Whoever presses the button twice then does not take one by accident. */
export const HUSH = 8;
/** Whether a side quest is there in the adventure now. hush: how many of those seconds are left. Quests that were taken before go on, and are paid. */
export const isOffered = (quest, main, hush) => !main.battle && (quest.state !== 'open' || (hush === 0 && quest.giver !== main.giver));

/** For side quests in the adventure: moves on to another one of its villager if its biome is closed, or if one never done before can be had instead. Returns false if none is open. */
export function settle(quest, isOpen, random = Math.random, isDone = NEVER) {
  const isFresh = (q) => isOpen(q.biome) && !isDone(q);
  if (quest.state === 'open' && !isFresh(quest) && (!isOpen(quest.biome) || quest.turns.some(isFresh))) renew(quest, random, isDone, isOpen);
  return quest.state !== 'open' || isOpen(quest.biome);
}

function renew(quest, random, isDone, isOpen = () => true) {
  const { turns } = quest, next = turns.map((_, i) => turns[(quest.turn + 1 + i) % turns.length]), open = next.filter((q) => isOpen(q.biome));
  const now = open.find((q) => !isDone(q)) ?? open[0] ?? next[0], turn = turns.indexOf(now);
  return Object.assign(quest, now, { turn, state: 'open', need: (now.thing ? 2 : 1) + Math.floor(random() * 3), done: 0, items: null });
}

/** Counts the monsters that fell in this step. Returns the quests that became ready. */
export function stepQuests(quests, events, dt, random = Math.random, isDone = NEVER) {
  const ready = [];
  for (const quest of quests) {
    if (quest.state === 'resting') {
      quest.rest -= dt;
      if (quest.rest <= 0) renew(quest, random, isDone);
    }
    for (const event of events) {
      if (quest.state !== 'active' || quest.thing || quest.find !== undefined || quest.battle || event.type !== 'down' || event.fighter.biome !== quest.biome || event.fighter.boss) continue;
      quest.done++;
      if (quest.done === quest.need) {
        quest.state = 'ready';
        ready.push(quest);
      }
    }
  }
  return ready;
}

const OUT = 172; // metres from the middle of the map: from here on it is the edge
const known = new WeakMap(); // land -> biome -> { search, spots: null until the search is over }
function searchOf(biome, land) {
  if (!known.has(land)) known.set(land, {});
  return (known.get(land)[biome] ??= { search: search(biome, land), spots: null });
}
/** Goes on with a search until a time, as of performance.now(). Returns the spots, or null if they are not all found yet. */
function follow(found, until = Infinity) {
  while (!found.spots && (until === Infinity || performance.now() < until)) {
    const { done, value } = found.search.next();
    if (done) found.spots = value;
  }
  return found.spots;
}

const GATHERED = [...new Set(QUESTS.filter((q) => q.thing).map((q) => q.biome))];
/** Finding the spots takes far longer than one frame. So this does it bit by bit before anyone takes a quest, those of these quests first. Returns true when all are found. */
export function lookAhead(quests, land, until) {
  const soon = quests.filter((q) => q.thing).map((q) => q.biome);
  return [...soon, ...GATHERED].every((biome) => follow(searchOf(biome, land), until));
}

// Every spot of a biome that a hero can walk to from the campfire there. All sections count as open: gather() leaves out the closed ones.
// edge: far out, and maybe far from the camp. Pauses after each spot it looks at.
function* search(biome, land) {
  const under = BELOW.has(biome), trails = trailsOf(land);
  const start = campOf(biome, land);
  const height = (x, z) => land.height(x, z, under);
  const wide = biome === 'meadow' ? 38 : 60;
  const free = (x, z) => {
    const y = height(x, z);
    if (Math.hypot(x, z) > land.radius - 4 || (Math.hypot(x - start.x, z - start.z) > wide && (under || biome === 'meadow' || biomes(x, z)[biome] < 0.5))
      || land.caves?.mouths.some((m) => Math.hypot(x - m.x, z - m.z) < 7) // not on the rocks over a cave opening
      || Math.hypot(x - SPRING.x, z - SPRING.z) < 8 || // nobody should be thrown into the air while picking a flower
      land.under(x, y, z) !== under || land.lava(x, y, z)) return false;
    return [0.7, 1.4].every((up) => !land.solid(x, y + up, z, 0.6));
  };
  const queue = [];
  // The campfire itself is in the way, so set off from around it.
  for (const [dx, dz] of [[3, 0], [-3, 0], [0, 3], [0, -3]]) queue.push([Math.round(start.x) + dx, Math.round(start.z) + dz]);
  const seen = new Set(queue.map(String));
  const found = [];
  for (const [x, z] of queue) { // grows while it runs
    yield;
    if (!free(x, z)) continue;
    if (under && land.caves.lairAt?.(x, z)) continue; // nothing lies about where the bosses are
    const share = under ? land.caves.shares(x, z)[biome] : biomes(x, z)[biome];
    const y = height(x, z);
    const cool = [[2.5, 0], [-2.5, 0], [0, 2.5], [0, -2.5]].every(([dx, dz]) => !land.lava(x + dx, height(x + dx, z + dz), z + dz));
    const crater = !under && land.pools?.length && Math.hypot(land.pools[0].x - x, land.pools[0].z - z) < land.pools[0].r + 9; // easy to get into, hard to get out of
    const shade = under && land.near(x, z, true).some((c) => c.bottom > y + 1 && Math.hypot(c.x - x, c.z - z) < c.r + 0.8); // the cap of a mushroom, where heroes walk above it
    let joined = true;
    if (!under && share > 0.7) while ((joined = trails.joins({ x, z }, start)) === null) yield;
    if (share > 0.7 && cool && !crater && !shade && (under || (trails.leadsTo(x, z) && joined)) && !land.safe(x, y, z, 2) && land.monsters.every((m) => Math.hypot(m.x - x, m.z - z) > 4)) found.push({ x, y, z, edge: !under && Math.hypot(x, z) > OUT, near: Math.hypot(x - start.x, z - start.z) <= wide });
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const next = [x + dx, z + dz];
      if (seen.has(String(next)) || Math.abs(height(...next) - y) > 0.7) continue; // too steep
      seen.add(String(next));
      queue.push(next);
    }
  }
  return found;
}

/** True once a hero has reached the friend they look for. */
export function isFound(quest, heroes, land) {
  const { x, z, under = false } = quest.place, y = land.height(x, z, under);
  return heroes.some((f) => f.down === 0 && Math.abs(f.y - y) < 2.5 && Math.hypot(f.x - x, f.z - z) < MEET);
}

/**
 * Lays out what has to be gathered, and lets the heroes pick it up. Returns what they took: [{ x, y, z, quest }].
 * until: when to stop looking for places, as of performance.now(). Then the things are laid out in one of the next calls.
 */
export function gather(quests, heroes, land, random = Math.random, until = Infinity) {
  const taken = [];
  for (const quest of quests) {
    if (!quest.thing || quest.state !== 'active') continue;
    if (!quest.items) {
      const all = follow(searchOf(quest.biome, land), until);
      if (!all) continue;
      quest.items = [];
      const { gates } = land;
      const spots = all.filter((s) => !gates || gates.isOpen(s.x, s.y, s.z));
      const near = spots.filter((s) => s.near), edge = spots.filter((s) => s.edge);
      for (let apart = 14; quest.items.length < quest.need; apart *= 0.93) {
        const from = quest.edge && !quest.items.length && edge.length ? edge : near;
        const { x, y, z } = from[Math.floor(random() * from.length)], spot = { x, y, z };
        // Right beside a closed section, the only way there may lead through it.
        if (gates && [[1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5]].some(([dx, dz]) => !gates.isOpen(x + dx, y, z + dz))) continue;
        if (quest.items.every((i) => Math.hypot(i.x - spot.x, i.z - spot.z) > apart)) quest.items.push(spot);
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

/** The campfire closest to the first monster of a biome. The meadow has none, and its things lie in the open field. */
function campOf(biome, land) {
  const home = land.monsters.find((m) => m.biome === biome) ?? { x: -143, z: 84 };
  const far = (c) => Math.hypot(c.x - home.x, c.z - home.z);
  return land.camps.slice(1).filter((c) => Boolean(c.under) === Boolean(home.under)).reduce((a, b) => (far(a) < far(b) ? a : b));
}

export const signOf = (quest) => (quest.find !== undefined ? HEARTS[quest.find] : quest.thing ? THINGS[quest.thing] : '🗿');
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

/** What the giver says, in emoji. prize: there is something to unlock. Null for the usual words. */
export function wordsOf(quest, prize = false) {
  const { state, biome, need, done } = quest;
  const what = signOf(quest);
  const place = BIOME_SIGNS[biome];
  if (state === 'open') return `${place} ${what} ${need} ${prize ? '🔓' : '💰'}`;
  if (state === 'active') return `👉 ${place} ${what} ${need - done}`;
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
  const angleOf = (p) => Math.atan2(p.z - tree.z, p.x - tree.x);
  const on = (r, a) => ({ x: tree.x + Math.cos(a) * r, z: tree.z + Math.sin(a) * r });
  const turnTo = (p) => { const d = angleOf(p) - angleOf(hero); return Math.atan2(Math.sin(d), Math.cos(d)); }; // the short way round
  // On the same floor already: round the trunk
  if (Math.abs(stairs[last].y - hero.y) < 0.5 && out < stairs[last].floor - 0.7) return Math.abs(turnTo(goal)) < 0.8 ? goal : on(3.3, angleOf(hero) + Math.sign(turnTo(goal)) * 0.45);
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
  const foot = floor < 0 ? stairs[0] : stairs[floor + 3];
  const here = angleOf(hero);
  const left = turnTo(foot);
  const near = Math.abs(left) < 0.5;
  if (floor >= 0) return near ? (far(foot) < 0.8 ? stairs[floor + 4] : foot) : on(3.3, here + Math.sign(left) * 0.45);
  if (left > 0 && left < 1) return foot; // no steps on this side
  if (out > 8.6) return left > -0.25 && left <= 0 ? foot : on(10.5, here + Math.sign(left) * 0.45);
  // On the ground beneath: the lowest steps are in the way, so go out beside them.
  return left > -1.1 && left <= 0 ? on(5.5, here - 0.5) : on(11, here);
}

// Up in the oak with nothing left to do there: round the trunk to where the stairs arrive, and off the floor.
function downstairs(hero, land) {
  const { stairs } = land, tree = land.havens.at(-1);
  const out = Math.hypot(hero.x - tree.x, hero.z - tree.z);
  const floor = stairs.findIndex((s) => s.floor && Math.abs(s.y - hero.y) < 0.3 && out < s.floor + 0.3);
  if (floor < 0) return null;
  const angle = Math.atan2(stairs[floor - 1].z - tree.z, stairs[floor - 1].x - tree.x), here = Math.atan2(hero.z - tree.z, hero.x - tree.x);
  const left = Math.atan2(Math.sin(angle - here), Math.cos(angle - here));
  const [r, a] = Math.abs(left) < 0.3 ? [stairs[floor].floor + 3, angle] : [3.3, here + Math.sign(left) * 0.45];
  return { x: tree.x + Math.cos(a) * r, z: tree.z + Math.sin(a) * r };
}

// From the island to something on the ground: straight on, or if that lies right below, over the closest edge.
function overEdge(hero, goal) {
  const isle = isleAt(hero.x, hero.y, hero.z);
  const outside = (p, more) => Math.hypot(p.x - isle.x, p.z - isle.z) > reachOf(Math.atan2(p.z - isle.z, p.x - isle.x), isle) + more;
  if (hero.y < isle.top - 1 || outside(hero, 1) || outside(goal, 3)) return goal;
  const a = Math.atan2(hero.z - isle.z, hero.x - isle.x), r = reachOf(a, isle) + 4;
  return { x: isle.x + Math.cos(a) * r, z: isle.z + Math.sin(a) * r };
}

// The way to a goal. via: where to walk now. beam: where the light stands, at the goal or at the cave opening before it.
function wayTo(hero, goal, land) {
  // Looked up only for the goal that is chosen in the end.
  const trail = (to) => () => trailsOf(land).next(hero, to);
  const { caves } = land, deep = land.under(goal.x, goal.y, goal.z);
  let below = land.under(hero.x, hero.y, hero.z);
  const joined = below && deep && caves.far(hero, goal) < Infinity;
  // In the open cutting in front of a cave it is only a walk to everywhere else.
  if (below && !joined && !caves.sample(hero.x, hero.z).roofed) below = false;
  const straight = Math.hypot(goal.x - hero.x, goal.z - hero.z);
  const up = land.aloft(hero.x, hero.y, hero.z), high = land.aloft(goal.x, goal.y, goal.z);
  if (high && high !== up) {
    // To the owls: out of the caves or off the other island first, then to the hot spring or to the balloon.
    const way = wayTo(hero, high === 'sky' ? land.ways.spring[0] : land.ways.balloon[0], land);
    return { ...way, dist: way.dist + 60 };
  }
  // From an island, straight on and over the edge
  if (up && !deep) return { via: high ? goal : overEdge(hero, goal), beam: goal, dist: straight };
  // From one cave to another that it is not joined to, the way leads outside.
  if (joined) return { via: caves.next(hero, goal), beam: goal, dist: straight };
  // Up in the oak, or on the way there
  if (!below && !deep && goal.y > hero.y - 1 && goal.y > land.height(goal.x, goal.z) + 2) {
    const [foot] = land.stairs;
    if (Math.hypot(goal.x - hero.x, goal.z - hero.z) > 16) return { via: trail(foot), beam: goal, dist: straight };
    const via = upstairs(hero, goal, land);
    if (via) return { via, beam: goal, dist: straight };
  }
  const off = below || goal.y > hero.y - 2 ? null : downstairs(hero, land);
  if (off) return { via: off, beam: goal, dist: straight };
  if (!below && !deep) return { via: trail(goal), beam: goal, dist: straight };
  const outer = below ? goal : hero, inner = below ? hero : goal;
  // From the hills, first to the front of the opening and not to its roof.
  const doors = caves.mouths.filter((m) => !land.gates || land.gates.isOpenOutside(m.x - m.dx * 4, m.z - m.dz * 4)).map((m) => ({ x: m.x - m.dx * 4.5, y: m.y, z: m.z - m.dz * 4.5 }));
  const total = (d) => Math.hypot(d.x - outer.x, d.z - outer.z) + caves.far(d, inner);
  const door = doors.reduce((a, b) => (total(b) < total(a) ? b : a));
  const close = Math.hypot(outer.x - door.x, outer.z - door.z) < 3;
  return { via: below ? caves.next(hero, door) : trail(door), beam: close && below ? goal : door, dist: total(door) };
}

const KEEPING = 0.35; // the arrow stays with one thing or monster until another is this much closer, so that it does not turn back and forth

/**
 * Where a hero should go now: the closest wanted monster or thing, or a villager who owes gold. Null without a quest.
 * In the adventure also the villager who has the next one.
 * hero.quest: the one they took up or gathered for last. It comes first until it is paid, so that the arrow doesn't
 * lead off to another quest halfway through.
 */
export function goalOf(quests, hero, fighters, land) {
  const villagers = fighters.filter((f) => f.kind === 'villager');
  const aims = hero.aims ??= new WeakMap(); // quest -> where the arrow led a moment ago
  let goal = null, aim = null;
  let best = Infinity;
  const offer = (at, quest, what = at) => {
    const way = wayTo(hero, at, land), score = way.dist * (aims.get(quest) === what ? KEEPING : 1);
    if (score < best) {
      best = score;
      aim = what;
      goal = { x: at.x, y: at.y, z: at.z, ...way, quest };
    }
  };
  const going = quests.filter((q) => q.state === 'active' || q.state === 'ready' || (q.once && q.state === 'open'));
  for (const quest of going.includes(hero.quest) ? [hero.quest] : going) {
    if (quest.state === 'ready' || quest.state === 'open') offer(villagers[quest.giver], quest);
    if (quest.state !== 'active') continue;
    if (quest.find !== undefined) {
      const { x, z, under } = quest.place;
      offer({ x, y: land.height(x, z, under), z }, quest);
      continue;
    }
    if (quest.battle) {
      quest.foes.filter((f) => f.down === 0).forEach((f) => offer({ x: f.x, y: land.height(f.x, f.z), z: f.z }, quest, f)); // some of them drop out of the sky
      continue;
    }
    if (quest.thing) {
      quest.items?.forEach((item) => offer(item, quest));
      continue;
    }
    const wanted = fighters.filter((f) => f.kind === 'rock' && !f.spawn.siege && !f.boss && f.biome === quest.biome && f.down === 0);
    wanted.forEach((f) => offer(f, quest));
    // All of them are heaps right now. They only get up with nobody close, so wait at the campfire.
    if (!wanted.length) {
      const camp = campOf(quest.biome, land);
      offer({ x: camp.x, y: land.height(camp.x, camp.z, camp.under), z: camp.z }, quest);
    }
  }
  if (typeof goal?.via === 'function') goal.via = goal.via();
  if (goal) aims.set(goal.quest, aim);
  return goal;
}

/** The same for a place: { x, y, z }. */
export function goalAt(hero, place, land) {
  const way = wayTo(hero, place, land);
  return { ...place, ...way, via: typeof way.via === 'function' ? way.via() : way.via };
}
