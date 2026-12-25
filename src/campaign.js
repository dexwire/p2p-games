// The adventure: chapter by chapter, everyone plays one hero, learns their moves, and opens the next part of the valley
// with one gathering and one combat quest. Rules only, no drawing.
import { createTask } from './quests.js';
import { NOVA } from './sim.js';

const KEY = 'adventure-valley-campaign';

const [BLINX, SLEDGE, RANG, MUDDLETOP] = [0, 1, 2, 3];

/**
 * hero: whom everyone plays, or null for a free choice. opens: the sections that are new. start: where it begins.
 * signs: what is new, for the chapter card. picture: from pictures/. lessons: see LESSONS.
 * tasks: [number of the villager, biome, what to gather or null for monsters, how many], one after the other.
 */
export const CHAPTERS = [
  {
    hero: MUDDLETOP, opens: ['field', 'forest'], signs: '🌼 🌳', picture: 'nova',
    start: { x: 6, z: 57, yaw: 0.35 }, lessons: ['walk', 'roll', 'shield', 'nova', 'magic'], practice: { x: 9, z: 45, yaw: Math.PI, calm: true },
    tasks: [[14, 'forest', 'mushroom', 3], [14, 'forest', null, 1]],
  },
  {
    hero: RANG, opens: ['town', 'snow'], signs: '🏘️ ❄️', picture: 'walk',
    start: { x: 0, z: 10, yaw: 0 }, lessons: ['roll', 'sling', 'bomb'],
    tasks: [[0, 'snow', 'herb', 3], [2, 'snow', null, 2]],
  },
  {
    hero: BLINX, opens: ['crystal'], signs: '💎', picture: 'blaze',
    start: { x: 36, z: -19.6, yaw: 0, under: true }, lessons: ['jump', 'sword', 'dash'],
    tasks: [[12, 'crystal', 'ring', 3], [10, 'crystal', null, 2]],
  },
  {
    hero: SLEDGE, opens: ['volcano'], signs: '🌋', picture: 'storm',
    start: { x: 7, z: 6, yaw: -1.2 }, lessons: ['hammer', 'storm', 'fly', 'skystorm'],
    tasks: [[6, 'volcano', 'ember', 3], [5, 'volcano', null, 2]],
  },
  { hero: null, opens: ['sky'], signs: '🌪️ 🎈 🏝️', picture: 'swap', start: null, lessons: [], tasks: [] },
];
export const BADGES = ['🌳', '❄️', '💎', '🌋', '🏝️'];

/** button: which one to press, or the stick. sign: what it does. flying: only counts in the air. charge: how far the dome is loaded, until it goes off. need: how often, or for how many metres or seconds. */
export const LESSONS = {
  walk: { button: 'stick', sign: '🚶', need: 9, dots: 3 },
  roll: { button: 'jump', sign: '🌀', need: 2, on: 'roll' },
  jump: { button: 'jump', twice: true, sign: '⬆️', need: 2, on: 'airjump' },
  fly: { button: 'jump', twice: true, sign: '🦉', need: 1, on: 'airjump' },
  magic: { button: 'attack', sign: '✨', need: 3, on: 'hit' },
  sling: { button: 'attack', sign: '🎯', need: 3, on: 'shoot' },
  sword: { button: 'attack', sign: '⚔️', need: 3, on: 'swing' },
  hammer: { button: 'attack', sign: '🔨', need: 3, on: 'swing' },
  shield: { button: 'block', hold: true, sign: '🛡️', need: 1.2, dots: 3 },
  nova: { button: 'block', hold: true, charge: true, sign: '🛡️ 💥', need: NOVA.hold, dots: 3, on: 'nova' },
  storm: { button: 'block', sign: '⚡', need: 2, on: 'storm' },
  skystorm: { button: 'block', flying: true, sign: '🦉 ⚡', need: 1, on: 'storm' },
  bomb: { button: 'block', sign: '💣', need: 2, on: 'throw' },
  dash: { button: 'block', sign: '💨 🔥', need: 2, on: 'blaze' },
};

/** The lessons of one player: { names, at: which one, done: how much of it }. */
export const createLessons = (names) => ({ names, at: 0, done: 0 });
export const lessonOf = (lessons) => LESSONS[lessons.names[lessons.at]] ?? null;

/** Counts what a hero did in this step. Returns true when a lesson is finished. */
export function learn(lessons, f, events, dt) {
  const lesson = lessonOf(lessons);
  if (!lesson) return false;
  if (lesson.charge) lessons.done = events.some((e) => e.type === lesson.on && e.fighter === f) ? lesson.need : Math.min(f.charge, lesson.need * 0.99);
  else if (lesson.on) lessons.done += events.filter((e) => e.type === lesson.on && (lesson.on === 'hit' ? e.by : e.fighter) === f && (!lesson.flying || e.high)).length;
  else if (lesson.hold) lessons.done += f.blocking ? dt : 0;
  else lessons.done += f.grounded ? Math.abs(f.speed) * dt : 0;
  if (lessons.done < lesson.need) return false;
  lessons.at++;
  lessons.done = 0;
  return true;
}

/** Everything that is open in a chapter. Null when that is all there is. */
export const openIn = (chapter) => (chapter === CHAPTERS.length - 1 ? null : CHAPTERS.slice(0, chapter + 1).flatMap((c) => c.opens));

/** The quest of a chapter that comes now. */
export const taskOf = ({ chapter, step }) => createTask(...CHAPTERS[chapter].tasks[step]);

/** After a quest was paid: the next quest, or the next chapter. Returns true for a new chapter. */
export function advance(progress) {
  progress.step++;
  if (progress.step < CHAPTERS[progress.chapter].tasks.length) return false;
  progress.chapter++;
  progress.step = 0;
  return true;
}

/** { chapter, step, done: finished at least once }, as saved on this device. */
export function loadProgress() {
  try {
    const { chapter, step, done } = JSON.parse(localStorage.getItem(KEY));
    if (CHAPTERS[chapter] && step >= 0 && step < Math.max(1, CHAPTERS[chapter].tasks.length)) return { chapter, step, done: done === true };
  } catch {
    // Nothing saved, or not allowed to look: start at the beginning.
  }
  return { chapter: 0, step: 0, done: false };
}

export function saveProgress(progress) {
  try {
    localStorage.setItem(KEY, JSON.stringify(progress));
  } catch {
    // Not allowed here. The adventure starts over next time.
  }
}
