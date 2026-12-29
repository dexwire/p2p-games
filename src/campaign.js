// The adventure: chapter by chapter, the heroes walk through the valley and find each other again. Every chapter opens new land,
// with things to gather and monsters to beat in each new place. Nobody is carried anywhere: the players walk all of it themselves,
// and can take up any other quest along the way. Rules only, no drawing.
import { PLACES } from './atlas.js';
import { ISLE } from './island.js';
import { createBattle, createSearch, createTask } from './quests.js';
import { NOVA } from './sim.js';

const KEY = 'adventure-valley-campaign';

const [BLINX, SLEDGE, GIMPERS, MUDDLETOP] = [0, 1, 2, 3];

/** Where the friends wait to be found. yaw: which way they look. */
export const FRIENDS = {
  [GIMPERS]: { x: PLACES.village.x - 1, z: PLACES.village.z + 9, yaw: Math.PI, biome: 'swamp' },
  [BLINX]: { x: PLACES.colony.x - 2.6, z: PLACES.colony.z + 2.8, yaw: Math.PI, biome: 'crystal', under: true },
  [SLEDGE]: { x: -13.4, z: 85, yaw: 0, biome: 'volcano' },
};

// Two gnomes live high up in the oak. The climb is hard, so during the adventure they come down and wait beside the trunk.
// And two kobolds of the town go ahead to the foot of the volcano, so that nobody has to walk back for a quest. Villager number -> spot.
const DOWN = { 15: { x: PLACES.treehouse.x + 5, z: PLACES.treehouse.z + 6 }, 16: { x: PLACES.treehouse.x + 6.5, z: PLACES.treehouse.z - 5 }, 28: { x: -17, z: 81 }, 31: { x: -9.6, z: 82 } };

/** Brings these four to their spots for the adventure, or back home for free play. villagers: their fighters, in the order of land.js. */
export function callDown(villagers, land, down) {
  for (const [i, spot] of Object.entries(DOWN)) {
    const f = villagers[i], home = land.villagers[i], { x, z } = down ? spot : home;
    if (f.spawn.x === x && f.spawn.z === z) continue;
    f.spawn = { ...home, x, z, y: (down ? null : home.y) ?? land.height(x, z) };
    Object.assign(f, { x, z, y: f.spawn.y, vy: 0, wander: null });
  }
}

/**
 * hero: whom everyone learns to play here. signs: what is new, for the chapter card. picture: from pictures/. lessons: see LESSONS.
 * tasks: one after the other. Each is a quest from quests.js: quest: [number of the villager, biome, what to gather or null for monsters, how many],
 * or find: a hero to look for, or battle: the fight for the castle.
 * Before a task, there can be a film from scenes.js, and more of the map can open.
 */
export const CHAPTERS = [
  {
    hero: MUDDLETOP, signs: '🌼 🌳', picture: 'nova', lessons: ['walk', 'hop', 'nova', 'magic'],
    start: { x: ISLE.x - 6, z: ISLE.z - 15, yaw: -0.2 }, practice: { x: ISLE.x - 4, z: ISLE.z - 27, yaw: Math.PI, calm: true },
    tasks: [
      { film: 'muddletop', opens: ['hills', 'forest'], quest: [38, 'meadow', 'apple', 3] },
      { quest: [14, 'forest', 'mushroom', 3] }, { quest: [16, 'forest', null, 2] },
      { film: 'trunk', opens: ['shrooms'], quest: [46, 'shrooms', 'snail', 3] }, { quest: [45, 'shrooms', null, 2] },
    ],
  },
  {
    hero: GIMPERS, signs: '🐸 💧 🏰', picture: 'walk', lessons: ['roll', 'sling', 'bomb'],
    tasks: [
      { film: 'mire', opens: ['swamp', 'town'], find: GIMPERS },
      { film: 'gimpers', quest: [4, 'swamp', 'frog', 3] }, { quest: [1, 'swamp', null, 2] },
      { film: 'falls', opens: ['grotto'], quest: [55, 'grotto', 'pearl', 3] }, { quest: [54, 'grotto', null, 2] },
      { film: 'frost', opens: ['snow', 'snowsky'], quest: [40, 'snow', 'herb', 3] }, { quest: [41, 'snow', null, 2] }, { quest: [47, 'snow', 'star', 3] },
      { film: 'halls', opens: ['icecave'], quest: [48, 'icecave', 'egg', 3] }, { quest: [41, 'icecave', null, 2] },
    ],
  },
  {
    hero: BLINX, signs: '💎 🏜️ ⛏️', picture: 'blaze', lessons: ['jump', 'sword', 'dash'],
    tasks: [
      { film: 'dunes', opens: ['desert', 'crystal'], find: BLINX },
      { film: 'blinx', quest: [12, 'crystal', 'ring', 3] }, { quest: [10, 'crystal', null, 2] }, { quest: [12, 'desert', 'blossom', 3] }, { quest: [10, 'desert', null, 2] },
      { film: 'gorge', opens: ['canyon'], quest: [44, 'canyon', 'cactus', 3] }, { quest: [43, 'canyon', null, 2] },
      { film: 'lode', opens: ['goldmine'], quest: [51, 'goldmine', 'nugget', 3] }, { quest: [50, 'goldmine', null, 2] },
    ],
  },
  {
    hero: SLEDGE, signs: '🌋', picture: 'storm', lessons: ['hammer', 'storm', 'fly', 'skystorm'],
    tasks: [
      { film: 'cinder', opens: ['volcano'], find: SLEDGE },
      { film: 'sledge', quest: [5, 'volcano', null, 2] }, { quest: [28, 'volcano', 'ember', 3] },
      { film: 'depths', opens: ['magma'], quest: [31, 'magma', 'key', 3] }, { quest: [31, 'magma', null, 3] },
    ],
  },
  {
    // The hot spring carries everyone up to the owls. They send the heroes down again for flowers from the hills and books from the volcano. Then the giant comes back, and he is not alone.
    hero: null, signs: '♨️ ⬆️ 🏝️', picture: 'storm', lessons: ['swap'], // once they are up there, see canSwitch
    tasks: [
      { film: 'sky', opens: ['sky'], quest: [17, 'meadow', 'sunflower', 3] }, { quest: [19, 'volcano', 'book', 3] },
      { film: 'siege', battle: true },
    ],
  },
];
export const BADGES = ['🌳', '🐸', '🏜️', '🌋', '🏰'];

/** button: which one to press, or the stick. sign: what it does. flying: only counts in the air. charge: how far the dome is loaded, until it goes off. need: how often, or for how many metres or seconds. */
export const LESSONS = {
  walk: { button: 'stick', sign: '🚶', need: 9, dots: 3 },
  roll: { button: 'jump', sign: '🌀', need: 2, on: 'roll' },
  hop: { button: 'jump', sign: '🐇', need: 2, on: 'hop' },
  jump: { button: 'jump', twice: true, sign: '⏫', need: 2, on: 'airjump' },
  fly: { button: 'jump', twice: true, sign: '🪽', need: 1, on: 'airjump' },
  magic: { button: 'attack', sign: '✨', need: 3, on: 'hit' },
  sling: { button: 'attack', sign: '🎯', need: 3, on: 'shoot' },
  sword: { button: 'attack', sign: '⚔️', need: 3, on: 'swing' },
  hammer: { button: 'attack', sign: '🔨', need: 3, on: 'swing' },
  nova: { button: 'block', hold: true, charge: true, sign: '🛡️ 💥', need: NOVA.hold, dots: 3, on: 'nova' },
  storm: { button: 'block', sign: '⚡', need: 2, on: 'storm' },
  skystorm: { button: 'block', flying: true, sign: '🦉 ⚡', need: 1, on: 'storm' },
  bomb: { button: 'block', sign: '💣', need: 2, on: 'throw' },
  dash: { button: 'block', sign: '💨 🔥', need: 2, on: 'blaze' },
  swap: { button: 'swap', sign: '', need: 4, on: 'change' }, // to be each of the four once
};

/** The lessons of one player: { names, at: which one, done: how much of it, met: the heroes they have been, for the lesson about that }. */
export const createLessons = (names) => ({ names, at: 0, done: 0, met: [] });
export const lessonOf = (lessons) => LESSONS[lessons.names[lessons.at]] ?? null;

/** Counts what a hero did in this step. Returns true when a lesson is finished. */
export function learn(lessons, f, events, dt) {
  const lesson = lessonOf(lessons);
  if (!lesson) return false;
  if (lesson.on === 'change') {
    if (!f.build && !lessons.met.includes(f.hero)) lessons.met.push(f.hero);
    lessons.done = lessons.met.length;
  } else if (lesson.charge) lessons.done = events.some((e) => e.type === lesson.on && e.fighter === f) ? lesson.need : Math.min(f.charge, lesson.need * 0.99);
  else if (lesson.on) lessons.done += events.filter((e) => e.type === lesson.on && (lesson.on === 'hit' ? e.by : e.fighter) === f && (!lesson.flying || e.high)).length;
  else lessons.done += f.grounded ? Math.abs(f.speed) * dt : 0;
  if (lessons.done < lesson.need) return false;
  lessons.at++;
  lessons.done = 0;
  return true;
}

const stepsTo = (chapter, step) => CHAPTERS.slice(0, chapter + 1).flatMap(({ tasks }, i) => (i < chapter ? tasks : tasks.slice(0, step + 1)));

/** Everything that is open at one point of the adventure. */
export const openIn = (chapter, step = Infinity) => stepsTo(chapter, step).flatMap(({ opens = [] }) => opens);

/** The film that comes before the task of now, or undefined. */
export const filmBefore = ({ chapter, step }) => CHAPTERS[chapter].tasks[step].film;

/**
 * The story is about Muddletop, who looks for the others. When it is played as one hero, that one is in the lead:
 * then those two change places. Returns who plays the part of a hero.
 */
export const playedBy = (hero, lead = MUDDLETOP) => (hero === lead ? MUDDLETOP : hero === MUDDLETOP ? lead : hero);

/** The heroes who are together again, the newest one last. */
export const friendsIn = ({ chapter, step, lead }) => [MUDDLETOP, ...stepsTo(chapter, step - 1).map(({ find }) => find).filter((hero) => hero !== undefined)].map((hero) => playedBy(hero, lead));

/**
 * Through most of the adventure, everyone is the hero of the chapter. In the last one, on the island of the owls, they learn to
 * switch, and from then on they can be whoever they like. switching: they have been up there.
 */
export const canSwitch = ({ chapter, step, again, switching }) => again || (chapter === CHAPTERS.length - 1 && (step > 0 || switching));

/** Who can be played now, for all players but the first one of an adventure as one hero. */
export const playable = (progress) => (progress.again ? [BLINX, SLEDGE, GIMPERS, MUDDLETOP] : canSwitch(progress) ? friendsIn(progress) : friendsIn(progress).slice(-1));

/** What everyone learns now: the names of the lessons. */
export function lessonsNow(progress) {
  const { chapter, again } = progress;
  if (again || !isFresh(progress) || (chapter === CHAPTERS.length - 1 && !canSwitch(progress))) return [];
  return CHAPTERS[chapter].lessons;
}

/** True for the first task with a new hero: there is a card to show, and there are lessons. Also when the owls come. */
export function isFresh({ chapter, step }) {
  const { tasks } = CHAPTERS[chapter];
  return tasks[0].find === undefined ? step === 0 : step === 1;
}

/** The quest of a chapter that comes now. */
export function taskOf({ chapter, step, lead }) {
  const { quest, find, battle } = CHAPTERS[chapter].tasks[step];
  return quest ? createTask(...quest) : battle ? createBattle() : createSearch(playedBy(find, lead), FRIENDS[find]);
}

/** After a quest was paid: the next quest, or the next chapter. Returns 'task', 'chapter', or 'end' when that was the last one of all. */
export function advance(progress) {
  const last = progress.step === CHAPTERS[progress.chapter].tasks.length - 1;
  if (last && progress.chapter === CHAPTERS.length - 1) return 'end';
  if (last) Object.assign(progress, { chapter: progress.chapter + 1, step: 0 });
  else progress.step++;
  return last ? 'chapter' : 'task';
}

/**
 * A new adventure. lead: the hero it is about.
 * again: it has been finished before, and now the first player is that one hero all the way. Nobody needs lessons, and all heroes are there for the others.
 */
export const firstPage = (lead = MUDDLETOP, again = false) => ({ chapter: 0, step: 0, spot: null, lead, again, switching: false });

/** Whether an adventure was begun and is not over. */
export const isBegun = ({ chapter, step, spot }) => chapter > 0 || step > 0 || Boolean(spot);

/** { chapter, step, spot: where the players were, or null, lead, again, switching: see canSwitch, done: finished at least once }, as saved on this device. */
export function loadProgress() {
  try {
    const { version, chapter, step, spot, lead, again, switching, done } = JSON.parse(localStorage.getItem(KEY));
    // An adventure from before the map grew goes on at the beginning of its chapter.
    if (!(version >= 2) && CHAPTERS[chapter]) return { ...firstPage(), chapter, done: done === true };
    const sound = spot && [spot.x, spot.y, spot.z].every(Number.isFinite);
    // The grotto came into the second chapter later on.
    const at = version === 2 && chapter === 1 && step > 2 ? step + 2 : step;
    // And the last quest of the fourth one is gone: it led back to the gold mine.
    const over = version === 3 && chapter === 3 && step === CHAPTERS[3].tasks.length;
    if (over) return { ...firstPage(FRIENDS[lead] ? lead : MUDDLETOP, again === true), chapter: 4, spot: sound ? spot : null, done: done === true };
    if (CHAPTERS[chapter] && at >= 0 && at < CHAPTERS[chapter].tasks.length) return { ...firstPage(FRIENDS[lead] ? lead : MUDDLETOP, again === true), chapter, step: at, spot: sound ? spot : null, switching: switching === true, done: done === true };
  } catch {
    // Nothing saved, or not allowed to look: start at the beginning.
  }
  return { ...firstPage(), done: false };
}

export function saveProgress(progress) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...progress, version: 4 }));
  } catch {
    // Not allowed here. The adventure starts over next time.
  }
}
