// What the quests have unlocked on this device, for all players together. Unlocked things still have to be bought. No drawing.
import { COLORS, PARTS, faceOf } from './builds.js';
import { ITEMS } from './cosmetics.js';
import { BIOME_SIGNS, QUESTS, signOf } from './quests.js';

const KEY = 'adventure-valley-unlocked';
// What some quests got to give later, by what they gave before. Whoever has done those quests gets the new things too.
const LATER = { 'creature:0': ['move:0'], 'creature:1': ['move:1'], 'creature:3': ['move:3'], 'color:10': ['creature:4'] };

function load() {
  try {
    const ids = JSON.parse(localStorage.getItem(KEY));
    return Array.isArray(ids) ? ids.flatMap((id) => [id, ...(LATER[id] ?? [])]) : [];
  } catch {
    return []; // nothing saved, or not allowed to look
  }
}
const open = new Set(load());

export const isUnlocked = (id) => open.has(id);

/** Whether a quest was ever done on this device. Each one unlocks something. */
export const isDone = ({ gives }) => gives.every(isUnlocked);

/** Unlocks what a quest gives. Returns what is new. */
export function unlock({ gives }) {
  const fresh = gives.filter((id) => !open.has(id));
  fresh.forEach((id) => open.add(id));
  try {
    localStorage.setItem(KEY, JSON.stringify([...open]));
  } catch {
    // Not allowed here. It lasts until the page closes.
  }
  return fresh;
}

/** A thing as a picture, in HTML: its emoji, a dab of colour or a face. */
export function pictureOf(id) {
  const [part, at] = id.split(':');
  if (at === undefined) return ITEMS.find((i) => i.id === id).icon;
  if (part === 'color') return `<i class="dab" style="background:${COLORS[at]}"></i>`;
  return PARTS.find((p) => p.part === part).choices[at];
}

/** Which quest unlocks something, in HTML: who has it, where it leads, and what is wanted there. villagers: see land.js. */
export function hintOf(id, villagers) {
  const quest = QUESTS.find((q) => q.gives.includes(id));
  const { clan, folk } = villagers[quest.giver];
  return `${clan === 'dark' ? '🧔' : faceOf(folk)} ${BIOME_SIGNS[quest.biome]} ${signOf(quest)}`;
}
