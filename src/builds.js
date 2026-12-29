// The characters that players make in the castle: what there is to choose from, and one saved for each player. No drawing.
// A build is { creature, move, color, weapon, special, size }, all numbers. sim.js reads it when it makes a fighter.
import { SCALES } from './sim.js';

const KEY = 'adventure-valley-characters';

/** In the order of the heroes, and then the rock monster. */
export const CREATURES = ['kobold', 'owl', 'goblin', 'gnome', 'rock'];
/** The face of 'kobold', 'owl', 'goblin', 'gnome' or 'rock', in HTML. */
export const faceOf = (folk) => `<img class="face" src="./pictures/${folk}.webp" alt="${folk}">`;

/** One line of the builder for each part. The first four numbers stand for the heroes: Blinx, Sledge, Gimpers, Muddletop. The fifth creature is a rock monster, which has nothing else to give. A colour of null is the natural one. */
export const PARTS = [
  { part: 'creature', name: 'Creature', choices: CREATURES.map(faceOf) },
  { part: 'move', name: 'Movement', choices: ['⏫', '🪽', '🌀', '🐇'] },
  { part: 'color', name: 'Colour', choices: [null, '#d8392f', '#f0872a', '#f2c832', '#4fae48', '#2fb5a8', '#3a7be0', '#7a4fd0', '#ec6fae', '#f1ece2', '#3a3d4a'] },
  { part: 'weapon', name: 'Weapon', choices: ['⚔️', '🔨', '🎯', '✨'] },
  { part: 'special', name: 'Special', choices: ['🔥', '⚡', '💣', '🛡️'] },
  { part: 'size', name: 'Size', choices: ['🐭', '🐰', '🐺', '🐻', '🐘'].slice(0, SCALES.length) },
];
export const COLORS = PARTS.find(({ part }) => part === 'color').choices;

/** What everyone has from the start: a goblin that rolls, with a slingshot and bombs. */
export const STARTER = { creature: 2, move: 2, color: 0, weapon: 2, special: 2, size: SCALES.indexOf(1) };
const PRICES = { creature: 60, move: 40, color: 15, weapon: 45, special: 50, size: 30 };
/** One choice as something to buy. The id is also what quests.js calls it. brings: what comes with it. A creature can always move the way its hero does. A rock monster has no hero. */
export const partOf = (part, at) => ({ id: `${part}:${at}`, price: PRICES[part], free: STARTER[part] === at, brings: part === 'creature' && at < 4 ? [`move:${at}`] : [] });
/** All of them, apart from the free ones. */
export const EXTRAS = PARTS.flatMap(({ part, choices }) => choices.map((_, at) => partOf(part, at))).filter((p) => !p.free);

/** A hero as a build: the place to start from. */
export const likeHero = (hero) => ({ creature: hero, move: hero, color: 0, weapon: hero, special: hero, size: SCALES.indexOf(1) });

/** The build, or null if there is something wrong with it. */
export function checked(build) {
  // At first, the creature decided how a character moves.
  if (build && build.move === undefined) build = { ...build, move: build.creature };
  if (!build || !PARTS.every(({ part, choices }) => Number.isInteger(build[part]) && build[part] >= 0 && build[part] < choices.length)) return null;
  return Object.fromEntries(PARTS.map(({ part }) => [part, build[part]]));
}

/** The next choice for one part, round and round. */
export function turned(build, { part, choices }, by) {
  return { ...build, [part]: (build[part] + by + choices.length) % choices.length };
}

function loadAll() {
  try {
    const all = JSON.parse(localStorage.getItem(KEY));
    return Array.isArray(all) ? all : [];
  } catch {
    return []; // nothing saved, or not allowed to look
  }
}

/** The character of player number `slot`, or null. */
export const loadBuild = (slot) => checked(loadAll()[slot]);

export function saveBuild(slot, build) {
  const all = Array.from({ length: Math.max(slot + 1, loadAll().length) }, (_, i) => (i === slot ? build : loadBuild(i)));
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    // Not allowed here. The character lasts until the page closes.
  }
}
