import test from 'node:test';
import assert from 'node:assert/strict';
import { createLand } from '../src/land.js';
import { createFighter, createWorld, step } from '../src/sim.js';
import { board } from '../src/rides.js';
import { gather, goalAt, goalOf, stepQuests, talkTo } from '../src/quests.js';
import { CHAPTERS, advance, createLessons, learn, lessonOf, openIn, taskOf } from '../src/campaign.js';
import { ZONES } from '../src/zones.js';

const land = createLand();
const hero = (x, z, index = 0, y = land.height(x, z)) => createFighter('player', { x, y, z, yaw: 0 }, index);

test('every chapter opens something new, has one gathering and one combat quest, and in the end all is open', () => {
  const played = CHAPTERS.map((c) => c.hero);
  assert.deepEqual(played, [3, 2, 0, 1, null]);
  assert.deepEqual(CHAPTERS.flatMap((c) => c.opens).sort(), [...ZONES].sort());
  for (const { tasks } of CHAPTERS.slice(0, -1)) assert.deepEqual(tasks.map(([, , thing]) => thing === null), [false, true]);
  assert.equal(openIn(CHAPTERS.length - 1), null);
});

test('nobody gets into a closed section, whatever they do', () => {
  let seed = 11;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let chapter = 0; chapter < CHAPTERS.length - 1; chapter++) {
    land.gates.set(openIn(chapter));
    const { start } = CHAPTERS[chapter];
    for (let i = 0; i < 24; i++) {
      const f = hero(start.x, start.z, i % 4, land.height(start.x, start.z, start.under) + 0.1);
      const world = { fighters: [f], events: [], shots: [], balloon: createWorld(land).balloon, land };
      f.yaw = random() * 7;
      for (let t = 0; t < 60 * 60; t++) {
        f.hearts = 3;
        if (random() < 0.01) f.yaw += (random() - 0.5) * 3;
        step(world, new Map([[f, { x: 0, y: -1, jump: random() < 0.03, block: random() < 0.02, attack: random() < 0.02 }]]), 1 / 60);
        assert.ok(land.gates.isOpen(f.x, f.y, f.z), `chapter ${chapter}: got to ${f.x.toFixed()} ${f.y.toFixed()} ${f.z.toFixed()}`);
      }
    }
  }
  land.gates.set(null);
});

test('the whole adventure can be played by following the arrow', () => {
  const progress = { chapter: 0, step: 0 };
  const world = createWorld(land);
  const villagers = world.fighters.filter((f) => f.kind === 'villager');
  const f = hero(0, 0);
  for (; progress.chapter < CHAPTERS.length - 1;) {
    const { hero: index, start } = CHAPTERS[progress.chapter];
    land.gates.set(openIn(progress.chapter));
    if (progress.step === 0) Object.assign(f, createFighter('player', { ...start, y: land.height(start.x, start.z, start.under) }, index));
    const quest = taskOf(progress);
    const alone = { fighters: [f], events: [], shots: [], balloon: world.balloon, land };
    const name = `chapter ${progress.chapter + 1}, quest ${progress.step + 1}`;
    let before = null, aside = 0, turn = 1.2;
    for (let t = 0; t < 200 * 60 && quest.state !== 'done'; t++) {
      gather([quest], [f], land);
      f.hearts = 3;
      const goal = goalOf([quest], f, world.fighters, land);
      if (!goal) break;
      if (goal.dist < 2.5) {
        const giver = villagers[quest.giver];
        if (quest.state !== 'active' && Math.abs(giver.y - f.y) < 2) talkTo(quest);
        else if (!quest.thing) {
          const rock = world.fighters.find((r) => r.kind === 'rock' && r.x === goal.x && r.z === goal.z);
          rock.down = 60;
          stepQuests([quest], [{ type: 'down', fighter: rock }], 0);
        }
      }
      if (t % 60 === 0) {
        if (before && Math.hypot(before.x - f.x, before.z - f.z) < 1.5) {
          // Around whatever is in the way, on the other side each time
          aside = 55;
          turn = -turn;
        }
        before = { x: f.x, z: f.z };
      }
      f.yaw = Math.atan2(f.x - goal.via.x, f.z - goal.via.z) + (aside-- > 0 ? turn : 0);
      step(alone, new Map([[f, { x: 0, y: -1 }]]), 1 / 60);
    }
    assert.equal(quest.state, 'done', `${name}: ${quest.state} ${quest.done}/${quest.need}, stuck at ${f.x.toFixed()} ${f.y.toFixed()} ${f.z.toFixed()}`);
    advance(progress);
  }
  // And up to the owls
  land.gates.set(null);
  const alone = { fighters: [f], events: [], shots: [], balloon: createWorld(land).balloon, land };
  const { middle } = land.ways;
  for (let t = 0; t < 150 * 60 && !(land.aloft(f.x, f.y, f.z) && f.grounded && !f.ride); t++) {
    f.hearts = 3;
    const goal = goalAt(f, { x: middle.x, y: 34, z: middle.z }, land);
    if (!f.ride) f.yaw = Math.atan2(f.x - goal.via.x, f.z - goal.via.z);
    board(alone, f);
    step(alone, new Map([[f, { x: 0, y: -1 }]]), 1 / 60);
  }
  assert.ok(land.aloft(f.x, f.y, f.z));
});

test('nothing goes up to the island while it is closed', () => {
  land.gates.set(openIn(1));
  const [whirl] = land.ways.whirl, [balloon] = land.ways.balloon;
  for (const [x, z] of [[whirl.x, whirl.z], [balloon.x + 1.5, balloon.z]]) {
    const f = hero(x, z);
    const world = { fighters: [f], events: [], shots: [], balloon: createWorld(land).balloon, land };
    assert.equal(board(world, f), false);
    for (let t = 0; t < 120; t++) step(world, new Map(), 1 / 60);
    assert.equal(f.ride, null);
  }
  land.gates.set(null);
});

test('every hero can finish their lessons', () => {
  for (const { hero: index, lessons: names, practice } of CHAPTERS) {
    const f = hero(6, 50, index ?? 0);
    const rock = practice && createFighter('rock', { x: 6, y: land.height(6, 45), z: 45, yaw: 0, calm: true });
    const world = { fighters: practice ? [f, rock] : [f], events: [], shots: [], balloon: null, land };
    const lessons = createLessons(names);
    for (let t = 0; t < 40 * 60 && lessonOf(lessons); t++) {
      const { button, flying, charge } = lessonOf(lessons), press = t % 24 === 0;
      if (button === 'stick') f.yaw = t * 0.02;
      else Object.assign(f, { x: 6, z: 50, yaw: 0 });
      world.events.length = 0;
      step(world, new Map([[f, { x: 0, y: button === 'stick' ? -1 : 0, jump: (button === 'jump' || flying) && press, attack: button === 'attack' && press, block: button === 'block' && (charge || t % 100 < 90) }]]), 1 / 60);
      learn(lessons, f, world.events, 1 / 60);
    }
    assert.equal(lessonOf(lessons), null, `${names[lessons.at]} of hero ${index}`);
    if (rock) assert.ok(Math.hypot(rock.x - 6, rock.z - 45) < 4 && f.hearts === 3, 'the practice monster keeps calm');
  }
});
