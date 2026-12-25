// Quests: some villagers ask for a few monsters in one biome and pay in gold. Rules only, no drawing.
// Everyone works on the same quests, and everyone gets the full pay.

export const BIOME_SIGNS = { forest: '🌳', snow: '❄️', volcano: '🌋' };
const COUNT_SIGNS = ['0️⃣', '1️⃣', '2️⃣', '3️⃣'];
const PAY = { forest: 10, snow: 15, volcano: 20 }; // gold per monster
const REST = 12; // seconds until someone has a new quest

/** state: open (ask for it), active, ready (go back for the gold) or resting. giver: number of the villager. */
export function createQuests(random = Math.random) {
  return [[0, 'forest'], [2, 'snow'], [5, 'volcano']].map(([giver, biome]) => renew({ giver, biome, rest: 0 }, random));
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

/** Where a hero should go now: the closest wanted monster, or a villager who owes gold. Null without a quest. */
export function goalOf(quests, hero, fighters, land) {
  const villagers = fighters.filter((f) => f.kind === 'villager');
  let goal = null;
  let best = Infinity;
  const offer = (at, quest) => {
    const dist = Math.hypot(at.x - hero.x, at.z - hero.z);
    if (dist < best) {
      best = dist;
      goal = { x: at.x, y: at.y, z: at.z, dist, quest };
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
      const camp = land.camps.slice(1).reduce((a, b) => (Math.hypot(a.x - home.x, a.z - home.z) < Math.hypot(b.x - home.x, b.z - home.z) ? a : b));
      offer({ x: camp.x, y: land.height(camp.x, camp.z), z: camp.z }, quest);
    }
  }
  return goal;
}
