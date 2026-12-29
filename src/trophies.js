// The trophies in the castle: one for finishing the adventure, one for each hero who then went through all of it as the only
// hero of the first player, one for every quest in the valley, one for all the bosses who come after the adventure,
// and one for everything there is to buy, from the sellers and at the magic mirror.
// Kept on this device, for all players together. No drawing: see trophyhall.js.
import { BOSS_NAMES } from './bosses.js';
import { EXTRAS } from './builds.js';
import { ITEMS } from './cosmetics.js';
import { QUESTS } from './quests.js';
import { isDone } from './unlocks.js';
import { isOwned } from './wallet.js';

const KEY = 'adventure-valley-trophies';
// Numbers of the trophies for all quests, for the adventure, for the bosses and for buying everything. 0 to 3 are the heroes.
export const GRAND = 4, FINISH = 5, BOSS = 6, SHOPPER = 7;

function load() {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY));
    // At first, whoever finished the adventure with everyone together got the statue of Muddletop for it.
    if (Array.isArray(kept)) return kept.length ? [FINISH, ...kept.filter((i) => i >= 0 && i < 3)] : [];
    return Array.isArray(kept?.won) ? kept.won.filter((i) => (i >= 0 && i < GRAND) || i === FINISH) : [];
  } catch {
    return []; // nothing saved, or not allowed to look
  }
}
const won = new Set(load());

function loadBeaten() {
  try {
    const { beaten } = JSON.parse(localStorage.getItem(KEY));
    return Array.isArray(beaten) ? beaten.filter((name) => BOSS_NAMES.includes(name)) : [];
  } catch {
    return [];
  }
}
const beaten = new Set(loadBeaten());

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify({ won: [...won], beaten: [...beaten] }));
  } catch {
    // Not allowed here. It lasts until the page closes.
  }
}

/** After the adventure. trophy: FINISH, or the hero it was played as. */
export function award(trophy) {
  won.add(trophy);
  save();
}

/** A boss fell. name: see bosses.js. */
export function beat(name) {
  beaten.add(name);
  save();
}
export const isBeaten = (name) => beaten.has(name);
export const bossesBeaten = () => beaten.size;

/** How many different quests have been done. Each one unlocks something, so doing them all also unlocks everything. */
export const questsDone = () => QUESTS.filter(isDone).length;

/** Everything that has a price. It counts as bought when any of the players has it. */
export const GOODS = [...ITEMS, ...EXTRAS].map(({ id }) => id);
export const goodsBought = () => GOODS.filter(isOwned).length;

export const isWon = (trophy) => (trophy === GRAND ? questsDone() === QUESTS.length : trophy === BOSS ? beaten.size === BOSS_NAMES.length : trophy === SHOPPER ? goodsBought() === GOODS.length : won.has(trophy));

/** What is written over a trophy, in emoji: what it is for, or how far it still is. heart: of its hero. */
export function wordsFor(trophy, heart) {
  if (trophy === GRAND) return isWon(GRAND) ? '🏆 📜 💯' : `📜 ${questsDone()} / ${QUESTS.length}`;
  if (trophy === FINISH) return isWon(FINISH) ? '🏆 🗺️ 🏁' : '🔒 🗺️ 🏁';
  if (trophy === BOSS) return isWon(BOSS) ? '🏆 💀 💯' : isWon(FINISH) ? `💀 ${beaten.size} / ${BOSS_NAMES.length}` : '🔒 💀';
  if (trophy === SHOPPER) return isWon(SHOPPER) ? '🏆 🛍️ 💯' : `🛍️ ${goodsBought()} / ${GOODS.length}`;
  return isWon(trophy) ? `🏆 ${heart}` : `🔒 🗺️ ${heart}`;
}
