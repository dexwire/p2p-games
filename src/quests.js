// Quests: some villagers ask for a few monsters in one biome and pay in gold. Rules only, no drawing.
// Everyone works on the same quests, and everyone gets the full pay.

export const BIOME_SIGNS = { forest: '🌳', snow: '❄️', volcano: '🌋', crystal: '💎' };
const COUNT_SIGNS = ['0️⃣', '1️⃣', '2️⃣', '3️⃣'];
const PAY = { forest: 10, snow: 15, volcano: 20, crystal: 25 }; // gold per monster
const REST = 12; // seconds until someone has a new quest

/** state: open (ask for it), active, ready (go back for the gold) or resting. giver: number of the villager. */
export function createQuests(random = Math.random) {
  return [[0, 'forest'], [2, 'snow'], [5, 'volcano'], [10, 'crystal']].map(([giver, biome]) => renew({ giver, biome, rest: 0 }, random));
}

function renew(quest, random) {
  return Object.assign(quest, { state: 'open', need: 1 + Math.floor(random() * 3), done: 0 });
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
      if (quest.state !== 'active' || event.type !== 'down' || event.fighter.biome !== quest.biome) continue;
      quest.done++;
      if (quest.done === quest.need) {
        quest.state = 'ready';
        ready.push(quest);
      }
    }
  }
  return ready;
}

export const payOf = (quest) => PAY[quest.biome] * quest.need;

/** What happens when a hero talks to the giver: 'accept', 'pay' or null. */
export function talkTo(quest) {
  if (quest.state === 'open') {
    quest.state = 'active';
    return 'accept';
  }
  if (quest.state === 'ready') {
    quest.state = 'resting';
    quest.rest = REST;
    return 'pay';
  }
  return null;
}

/** What the giver says, in emoji. Null for the usual words. */
export function wordsOf({ state, biome, need, done }) {
  const place = BIOME_SIGNS[biome];
  if (state === 'open') return `${place} 🗿 ${COUNT_SIGNS[need]} 💰`;
  if (state === 'active') return `👉 ${place} 🗿 ${COUNT_SIGNS[need - done]}`;
  if (state === 'ready') return `${place} 🎉 😍 💰`;
  return null;
}

// The way to a goal. via: where to walk now. beam: where the light stands, at the goal or at the cave opening before it.
function wayTo(hero, goal, land) {
  const below = land.under(hero.x, hero.y, hero.z), deep = land.under(goal.x, goal.y, goal.z);
  const straight = Math.hypot(goal.x - hero.x, goal.z - hero.z);
  if (below && deep) return { via: land.caves.next(hero, goal), beam: goal, dist: straight };
  if (below === deep) return { via: goal, beam: goal, dist: straight };
  const outer = below ? goal : hero;
  // From the hills, first to the front of the opening and not to its roof.
  const doors = land.caves.mouths.map((m) => ({ x: m.x - m.dx * 4.5, y: m.y, z: m.z - m.dz * 4.5 }));
  const total = (d) => Math.hypot(d.x - hero.x, d.z - hero.z) + Math.hypot(d.x - goal.x, d.z - goal.z);
  const door = doors.reduce((a, b) => (total(b) < total(a) ? b : a));
  const close = Math.hypot(outer.x - door.x, outer.z - door.z) < 3;
  return { via: below ? (Math.hypot(door.x - hero.x, door.z - hero.z) < 3 ? goal : land.caves.next(hero, door)) : door, beam: close && below ? goal : door, dist: total(door) };
}

/** Where a hero should go now: the closest wanted monster, or a villager who owes gold. Null without a quest. */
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
  for (const quest of quests) {
    if (quest.state === 'ready') offer(villagers[quest.giver], quest);
    if (quest.state !== 'active') continue;
    const wanted = fighters.filter((f) => f.kind === 'rock' && f.biome === quest.biome && f.down === 0);
    wanted.forEach((f) => offer(f, quest));
    // All of them are heaps right now. They only get up with nobody close, so wait at the campfire.
    if (!wanted.length) {
      const home = land.monsters.find((m) => m.biome === quest.biome);
      const camp = land.camps.slice(1).filter((c) => Boolean(c.under) === Boolean(home.under)).reduce((a, b) => (Math.hypot(a.x - home.x, a.z - home.z) < Math.hypot(b.x - home.x, b.z - home.z) ? a : b));
      offer({ x: camp.x, y: land.height(camp.x, camp.z, camp.under), z: camp.z }, quest);
    }
  }
  return goal;
}
