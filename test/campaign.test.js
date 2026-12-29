import test from 'node:test';
import assert from 'node:assert/strict';
import { PLACES } from '../src/atlas.js';
import { biomes, createLand } from '../src/land.js';
import { ROCK_HEARTS, changeHero, createFighter, createWorld, step } from '../src/sim.js';
import { board } from '../src/rides.js';
import { HUSH, QUESTS, WAVES, createBattle, createQuests, createSiege, createTask, gather, goalOf, isFound, isOffered, settle, stepQuests, talkTo } from '../src/quests.js';
import { CHAPTERS, FRIENDS, advance, callDown, canSwitch, createLessons, lessonsNow, playable, firstPage, friendsIn, isBegun, learn, lessonOf, loadProgress, openIn, saveProgress, taskOf } from '../src/campaign.js';
import { GATES, WALL } from '../src/town.js';
import { VALLEY } from '../src/zones.js';

const land = createLand();
const biomeAt = (x, z) => Object.entries(biomes(x, z)).sort((a, b) => b[1] - a[1])[0][0];
const hero = (x, z, index = 0, y = land.height(x, z)) => createFighter('player', { x, y, z, yaw: 0 }, index);

const STORY = CHAPTERS.flatMap(({ tasks }, chapter) => tasks.map((task, step) => ({ ...task, chapter, step })));
const alone = (f, foes = []) => ({ fighters: [f, ...foes], events: [], shots: [], balloon: createWorld(land).balloon, land });

test('there are things to gather and monsters to beat in each new place, and in the end all is open', () => {
  assert.deepEqual(CHAPTERS.map((c) => c.hero), [3, 2, 0, 1, null]);
  assert.deepEqual(openIn(CHAPTERS.length - 1).sort(), [...VALLEY].sort()); // all but the lairs of the bosses
  const open = [];
  for (const { opens = [], quest } of STORY) {
    open.push(...opens);
    if (quest && quest[1] !== 'meadow') assert.ok(open.includes(quest[1]), `${quest[1]} is still closed`);
  }
  const biomes = [...new Set(QUESTS.map((q) => q.biome))].filter((b) => b !== 'meadow');
  assert.equal(biomes.length, 12);
  for (const biome of biomes) for (const hunt of [false, true]) assert.ok(STORY.some(({ quest }) => quest?.[1] === biome && (quest[2] === null) === hunt), `${biome} ${hunt}`);
  // Everything the adventure asks for is a quest of the valley too, and each chapter leads to the edge of the map.
  for (const [i, { tasks }] of CHAPTERS.entries()) {
    const wanted = tasks.filter((t) => t.quest).map((t) => createTask(...t.quest));
    assert.ok(wanted.every((q) => q.gives.length > 0) && wanted.some((q) => q.edge), i);
  }
});

test('the adventure goes through each part of the valley once, until the owls send the heroes down again', () => {
  const inTurn = (list) => list.filter((at, i) => at !== list[i - 1]);
  const quests = STORY.filter((t) => t.quest).map((t) => t.quest), places = inTurn(quests.map((q) => q[1]));
  assert.deepEqual(places, ['meadow', 'forest', 'shrooms', 'swamp', 'grotto', 'snow', 'icecave', 'crystal', 'desert', 'canyon', 'goldmine', 'volcano', 'magma', 'meadow', 'volcano']);
  // Whoever asks for something lives where the players are by then. The snowy owls and the goblins below them take turns.
  const villagers = createWorld(land).fighters.filter((f) => f.kind === 'villager');
  callDown(villagers, land, true);
  const homes = inTurn(quests.map(([giver]) => { const { x, y, z } = villagers[giver].spawn; return land.gates.zoneAt(x, y, z); }));
  assert.deepEqual(homes, ['hills', 'forest', 'shrooms', 'swamp', 'grotto', 'snow', 'snowsky', 'snow', 'crystal', 'canyon', 'goldmine', 'volcano', 'sky']);
});

test('nobody gets into a closed section, whatever they do', () => {
  let seed = 11;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  // From where the players are when each chapter begins
  const starts = [CHAPTERS[0].start, PLACES.hollow, FRIENDS[2], FRIENDS[0]];
  starts.forEach(({ x, z, under = x === PLACES.hollow.x }, chapter) => {
    land.gates.set(openIn(chapter, 0));
    for (let i = 0; i < 24; i++) {
      const f = hero(x + 1, z + 2.4, i % 4, land.height(x + 1, z + 2.4, under) + 0.1), world = alone(f);
      f.yaw = random() * 7;
      for (let t = 0; t < 60 * 60; t++) {
        f.hearts = 3;
        if (random() < 0.01) f.yaw += (random() - 0.5) * 3;
        step(world, new Map([[f, { x: 0, y: -1, jump: random() < 0.03, block: random() < 0.02, attack: random() < 0.02 }]]), 1 / 60);
        assert.ok(land.gates.isOpen(f.x, f.y, f.z), `chapter ${chapter}: got to ${f.x.toFixed()} ${f.y.toFixed()} ${f.z.toFixed()}`);
      }
    }
  });
  land.gates.set(null);
});

test('the whole adventure can be walked by following the arrow, without ever being carried on', () => {
  const progress = firstPage();
  const world = createWorld(land);
  const villagers = world.fighters.filter((f) => f.kind === 'villager');
  callDown(villagers, land, true);
  const { start } = CHAPTERS[0];
  const f = hero(start.x, start.z, 3);
  for (let next = ''; next !== 'end';) {
    land.gates.set(openIn(progress.chapter, progress.step));
    const quest = taskOf(progress), small = alone(f);
    if (quest.battle) quest.foes = WAVES.flatMap((_, wave) => createSiege(wave, land)).map((spawn) => createFighter('rock', spawn));
    const name = `chapter ${progress.chapter + 1}, quest ${progress.step + 1}`;
    let before = null, aside = 0, turn = 1.2, over = false;
    for (let t = 0; t < 400 * 60 && !over; t++) {
      if (quest.items || quest.thing) gather([quest], [f], land);
      f.hearts = 3;
      const goal = goalOf([quest], f, world.fighters, land);
      if (!goal) break;
      if (quest.find !== undefined) over = isFound(quest, [f], land);
      else if (goal.dist < 2.5) {
        const giver = villagers[quest.giver];
        if (quest.battle) {
          quest.foes.find((r) => r.down === 0 && r.x === goal.x && r.z === goal.z).down = 60;
          over = quest.foes.every((r) => r.down > 0);
        } else if (quest.state !== 'active' && Math.abs(giver.y - f.y) < 2) {
          talkTo(quest);
          over = quest.state === 'done';
        } else if (!quest.thing) {
          const rock = world.fighters.find((r) => r.kind === 'rock' && r.x === goal.x && r.z === goal.z);
          if (!rock) world.fighters.forEach((r) => { if (r.kind === 'rock') r.down = 0; }); // all of them are heaps, and this is the campfire
          else {
            rock.down = 60;
            stepQuests([quest], [{ type: 'down', fighter: rock }], 0);
          }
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
      if (goal.y > 30 && !land.aloft(f.x, f.y, f.z)) board(small, f);
      step(small, new Map([[f, { x: 0, y: -1 }]]), 1 / 60);
    }
    assert.ok(over, `${name}: ${quest.state} ${quest.done}/${quest.need}, stuck at ${f.x.toFixed()} ${f.y.toFixed()} ${f.z.toFixed()}`);
    next = advance(progress);
  }
  assert.ok(Math.hypot(f.x, f.z) < 45, 'it ends at the castle');
  land.gates.set(null);
});

test('the last battle has one monster from every biome: the ones from above at their own gates, the others inside', () => {
  const foes = WAVES.map((_, wave) => createSiege(wave, land));
  assert.deepEqual(foes.flat().map((s) => s.biome).sort(), Object.keys(ROCK_HEARTS).filter((b) => b !== 'meadow').sort());
  const at = ({ x, z }) => (Math.atan2(z, x) * 180) / Math.PI;
  foes[0].forEach((s) => {
    assert.ok(Math.hypot(s.x, s.z) > WALL.r && GATES.some((g) => Math.abs(((at(s) - g + 540) % 360) - 180) < 1));
    assert.equal(biomeAt(s.x * 2.2, s.z * 2.2), s.biome);
  });
  for (const s of foes.slice(1).flat()) assert.ok(Math.hypot(s.x, s.z) < WALL.r - 5);
  for (const s of foes.flat()) assert.ok(!land.solid(s.x, land.height(s.x, s.z) + 1, s.z, 0.8), s.biome);
  assert.equal(foes.flat().filter((s) => s.giant).length, 1);
  // They come into the town, where other monsters never go.
  const f = hero(26, 0), [spawn] = foes[0], rock = createFighter('rock', spawn), world = alone(f, [rock]);
  for (let t = 0; t < 12 * 60; t++) { f.hearts = 3; step(world, new Map(), 1 / 60); }
  assert.ok(Math.hypot(rock.x - f.x, rock.z - f.z) < 6, `at ${rock.x.toFixed()} ${rock.z.toFixed()}`);
});

test('the quests on the side only come from open places, and only lead to open places', () => {
  for (const { chapter, step: at } of STORY) {
    land.gates.set(openIn(chapter, at));
    const isOpen = (biome) => land.gates.has(biome === 'meadow' ? 'hills' : biome);
    for (const quest of createQuests()) {
      const offered = settle(quest, isOpen);
      assert.equal(offered, quest.turns.some((q) => isOpen(q.biome)));
      if (offered) assert.ok(isOpen(quest.biome));
    }
  }
  land.gates.set(null);
});

test('right after the main quest, nobody offers a new one on the side, and those under way go on', () => {
  const main = createTask(38, 'meadow', 'apple', 3), side = createQuests().find((q) => q.giver === 39);
  assert.equal(isOffered(side, main, HUSH), false);
  assert.equal(isOffered(side, main, 0), true);
  assert.equal(isOffered({ ...side, giver: 38 }, main, 0), false); // whoever has the main quest asks for that one
  for (const state of ['active', 'ready', 'resting']) assert.equal(isOffered({ ...side, state }, main, HUSH), true);
  assert.equal(isOffered({ ...side, state: 'active' }, createBattle(), 0), false);
});

test('with another hero in the lead, that one and Muddletop change places', () => {
  for (let lead = 0; lead < 4; lead++) {
    const progress = firstPage(lead, true), found = [];
    for (let next = ''; next !== 'end'; next = advance(progress)) {
      const { find } = taskOf(progress);
      if (find !== undefined) found.push(find);
    }
    assert.deepEqual([lead, ...found].sort(), [0, 1, 2, 3]);
    assert.deepEqual(friendsIn({ chapter: 4, step: 0, lead }), [lead, ...found]);
  }
});

test('everyone is the hero of the chapter until they reach the owls, and then learns to be all four', () => {
  const progress = firstPage(), seen = [];
  for (let next = ''; next !== 'end'; next = advance(progress)) {
    const { chapter, step: at } = progress, last = chapter === CHAPTERS.length - 1;
    if (last && at === 0) {
      assert.deepEqual([canSwitch(progress), playable(progress), lessonsNow(progress)], [false, [1], []], 'not before they are up there');
      progress.switching = true;
      assert.deepEqual(lessonsNow(progress), ['swap']);
    }
    assert.equal(canSwitch(progress), last);
    const heroes = playable(progress);
    if (last) assert.deepEqual([...heroes].sort(), [0, 1, 2, 3]);
    else {
      assert.equal(heroes.length, 1);
      if (seen.at(-1) !== heroes[0]) seen.push(heroes[0]);
      if (taskOf(progress).find === undefined) assert.equal(heroes[0], CHAPTERS[chapter].hero);
    }
  }
  assert.deepEqual(seen, [3, 2, 0, 1]);
  assert.ok(canSwitch({ ...firstPage(), chapter: CHAPTERS.length - 1, step: 1 }), 'whoever saved the game further on has been up there');
  assert.equal(playable(firstPage(0, true)).length, 4);

  const f = hero(0, 0, 1), lessons = createLessons(['swap']), events = [];
  learn(lessons, f, events, 0);
  for (const next of [3, 1, 3, 2]) {
    changeHero(f, next, events);
    assert.equal(learn(lessons, f, events, 0), false, 'going back and forth between two is not enough');
  }
  changeHero(f, 0, events);
  assert.ok(learn(lessons, f, events, 0) && lessonOf(lessons) === null);
});

test('an adventure that was begun can be continued, also one from before the map grew', () => {
  const kept = new Map();
  globalThis.localStorage = { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value) };
  assert.ok(!isBegun(loadProgress()));
  const spot = { x: 1, y: 2, z: 3, yaw: 0 };
  saveProgress({ ...firstPage(1, true), chapter: 2, step: 3, spot, done: true });
  assert.deepEqual(loadProgress(), { chapter: 2, step: 3, spot, lead: 1, again: true, switching: false, done: true });
  assert.ok(isBegun(loadProgress()));
  kept.set('adventure-valley-campaign', '{"chapter":3,"step":2,"done":false}');
  assert.deepEqual(loadProgress(), { ...firstPage(), chapter: 3, done: false });
  // The grotto came in between: whoever was past it goes on where they were, and the others go through it.
  const [frost] = STORY.filter((t) => t.film === 'frost'), old = (step) => { kept.set('adventure-valley-campaign', `{"version":2,"chapter":1,"step":${step}}`); return loadProgress(); };
  assert.deepEqual([old(2).step, old(3).step, STORY.filter((t) => t.chapter === 1)[old(3).step]], [2, frost.step, frost]);
  // The last quest of the fourth chapter is gone. Whoever was at it goes on with the fifth.
  for (const [step, at] of [[4, [3, 4]], [5, [4, 0]]]) {
    kept.set('adventure-valley-campaign', `{"version":3,"chapter":3,"step":${step}}`);
    assert.deepEqual([loadProgress().chapter, loadProgress().step], at);
  }
  kept.set('adventure-valley-campaign', 'nonsense');
  assert.ok(!isBegun(loadProgress()));
  delete globalThis.localStorage;
});

test('nothing goes up to the islands while they are closed', () => {
  land.gates.set(openIn(1, 1));
  const [spring] = land.ways.spring, [balloon] = land.ways.balloon;
  for (const [x, z] of [[spring.x, spring.z], [balloon.x + 1.5, balloon.z]]) {
    const f = hero(x, z), world = alone(f);
    assert.equal(board(world, f), false);
    for (let t = 0; t < 120; t++) step(world, new Map(), 1 / 60);
    assert.equal(f.ride, null);
  }
  land.gates.set(null);
});

test('every hero can finish their lessons', () => {
  const { x, z } = CHAPTERS[0].start;
  for (const { hero: index, lessons: names, practice } of CHAPTERS.slice(0, -1)) { // the last one is about switching
    const f = hero(x, z, index ?? 0);
    const rock = practice && createFighter('rock', { x, y: land.height(x, z - 5), z: z - 5, yaw: 0, calm: true });
    const world = { fighters: practice ? [f, rock] : [f], events: [], shots: [], balloon: null, land };
    const lessons = createLessons(names);
    for (let t = 0; t < 40 * 60 && lessonOf(lessons); t++) {
      const { button, flying, charge } = lessonOf(lessons), press = t % 24 === 0;
      if (button === 'stick') f.yaw = t * 0.02;
      else Object.assign(f, { x, z, yaw: 0 });
      world.events.length = 0;
      step(world, new Map([[f, { x: 0, y: button === 'stick' ? -1 : 0, jump: (button === 'jump' || flying) && press, attack: button === 'attack' && press, block: button === 'block' && (charge || t % 100 < 90) }]]), 1 / 60);
      learn(lessons, f, world.events, 1 / 60);
    }
    assert.equal(lessonOf(lessons), null, `${names[lessons.at]} of hero ${index}`);
    if (rock) assert.ok(Math.hypot(rock.x - x, rock.z - z + 5) < 4 && f.hearts === 3, 'the practice monster keeps calm');
  }
});

test('nobody has to climb the oak for a quest in the adventure, and in free play its gnomes are back up there', () => {
  const villagers = createWorld(land).fighters.filter((f) => f.kind === 'villager'), before = villagers.map(({ x, y, z }) => ({ x, y, z }));
  const above = (f) => f.y - land.height(f.x, f.z);
  const high = villagers.filter((f) => f.spawn.folk === 'gnome' && above(f) > 2);
  assert.ok(high.length > 0);
  callDown(villagers, land, true);
  for (const f of high) assert.ok(above(f) < 0.1 && !land.solid(f.x, f.y + 1.2, f.z, 0.9));
  callDown(villagers, land, false);
  assert.deepEqual(villagers.map(({ x, y, z }) => ({ x, y, z })), before);
});
