import test from 'node:test';
import assert from 'node:assert/strict';
import { createLand } from '../src/land.js';
import { CHAPTERS, FRIENDS, openIn } from '../src/campaign.js';
import { SCENES, createScene } from '../src/scenes.js';
import { createGates } from '../src/zones.js';

const land = createLand();
land.gates ??= createGates(land);

/** Plays a scene to its end. before, after: chapters whose sections are open until and from the cue 'open'. */
function watch(name, before, after, each = () => {}, rate = 60, lead = undefined) {
  land.gates.set(before === null ? null : openIn(...before));
  let opened = 0;
  const scene = createScene(name, land, { lead, act: { open: () => { opened++; land.gates.set(openIn(...after)); } } });
  const events = [];
  while (!scene.over) {
    scene.step(1 / rate);
    events.push(...scene.world.events.splice(0));
    each(scene);
  }
  land.gates.set(null);
  return { scene, events, opened };
}
// Every film where it comes in the adventure, with what is open before and after it: [chapter, step].
const STORY = CHAPTERS.flatMap(({ tasks }, chapter) => tasks.map((task, step) => ({ ...task, chapter, step })));
const RUNS = [
  ['opening', null, [0, 0]],
  ...STORY.flatMap(({ film, chapter, step }, i) => (film ? [[film, i ? [STORY[i - 1].chapter, STORY[i - 1].step] : [0, 0], [chapter, step]]] : [])),
  ['ending', [4], [4]],
  ['gift', [4], [4]],
];

test('there is an opening, an ending, the gift of the king, a film whenever land opens and one for each friend who is found, all 5 to 10 seconds long', () => {
  assert.deepEqual(RUNS.map(([name]) => name).sort(), Object.keys(SCENES).sort());
  for (const { length } of Object.values(SCENES)) assert.ok(length >= 5 && length <= 10);
  for (const { opens, film } of STORY) if (opens) assert.ok(SCENES[film]);
  STORY.forEach(({ find }, i) => {
    if (find === undefined) return;
    // First we see where the friend waits, then how they are found.
    for (const { film } of [STORY[i], STORY[i + 1]]) {
      const { hero, at: [x, z] } = Object.values(SCENES[film].cast).find((a) => a.hero === find);
      assert.equal(hero, find);
      assert.ok(Math.hypot(x - FRIENDS[find].x, z - FRIENDS[find].z) < 2, film);
    }
  });
});

test('everyone in a scene speaks in emoji, at most four at a time, and every cue is for someone who is there', () => {
  for (const { cues, cast, length } of Object.values(SCENES)) {
    for (const [at, who, what, words, seconds] of cues) {
      assert.ok(at < length);
      assert.ok(who === null || cast[who], who);
      if (what !== 'say') continue;
      assert.doesNotMatch(words, /[\p{L}\p{N}]/u);
      assert.ok(words.split(' ').length <= 4 && seconds >= 0.7);
    }
  }
});

for (const [name, before, after] of RUNS) {
  test(`the scene "${name}" plays the same on slow and fast screens, and nobody gets lost`, () => {
    for (const rate of [60, 25]) {
      const { scene, opened } = watch(name, before, after, ({ camera, time }) => {
        const { eye, look } = camera();
        assert.ok(Object.values({ ...eye, ...look }).every(Number.isFinite));
        assert.ok(!land.solid(eye.x, eye.y, eye.z, 0.15, true), `camera in the way at ${time.toFixed(1)}`);
      }, rate);
      assert.equal(opened, scene.script.cues.some(([, , what]) => what === 'open') ? 1 : 0);
      for (const [who, { fighter: f, flight }] of Object.entries(scene.cast)) {
        assert.ok(!flight, `${who} is still in the air`);
        const floors = [scene.floor(f.x, f.z), scene.floor(f.x, f.z, 'cave')];
        const floor = floors.reduce((a, b) => (Math.abs(b - f.y) < Math.abs(a - f.y) ? b : a));
        assert.ok(f.y > floor - 0.3 && f.y < floor + 7, `${who} ends at ${f.y.toFixed(1)}, floor ${floor.toFixed(1)}`);
      }
    }
  });
}

test('Sledge strikes the giant with lightning from the air, and lands with a thunderclap', () => {
  const { events } = watch('sledge', [3, 0], [3, 1]);
  assert.deepEqual(events.filter((e) => e.type === 'storm').map((e) => e.high), [true, false]);
  assert.ok(events.some((e) => e.type === 'down' && e.kind === 'rock'));
});

test('the king gilds the trophy, and at the mirror a hero turns into other characters', () => {
  let gilded = 0;
  const scene = createScene('gift', land, { act: { gild: () => { gilded++; } } });
  while (!scene.over) scene.step(1 / 60);
  const { king, gimpers, first, second } = scene.cast, { mirror } = land;
  assert.equal(gilded, 1);
  assert.equal(king.fighter.person, land.villagers.findIndex((v) => Math.hypot(v.x, v.z + 27.6) < 0.1));
  assert.ok(gimpers.hidden && first.hidden && !second.hidden);
  assert.ok(Math.hypot(second.fighter.x - mirror.x, second.fighter.z - mirror.z) < 0.5);
});

test('the party ends with a thunderclap and a blast of magic', () => {
  const { events } = watch('ending', [4], [4]);
  assert.deepEqual(events.filter((e) => ['storm', 'nova'].includes(e.type)).map((e) => e.type), ['storm', 'nova']);
});

test('Blinx beats the monster before the friends come, and Muddletop reaches Gimpers', () => {
  const { events } = watch('blinx', [2, 0], [2, 1]);
  assert.ok(events.some((e) => e.type === 'down' && e.kind === 'rock') && events.some((e) => e.type === 'blaze'));
  assert.ok(!events.some((e) => e.type === 'down' && e.kind === 'player'));
  const { scene } = watch('gimpers', [1, 0], [1, 1]);
  const { gimpers, muddletop } = scene.cast;
  assert.ok(Math.hypot(gimpers.fighter.x - muddletop.fighter.x, gimpers.fighter.z - muddletop.fighter.z) < 3);
});

test('the films work with any hero in the lead: Muddletop takes their part, and all monsters are beaten', () => {
  for (const lead of [0, 1, 2]) {
    for (const [name, before, after] of RUNS) {
      const { scene } = watch(name, before, after, undefined, 30, lead);
      for (const [who, { fighter: f, flight, words }] of Object.entries(scene.cast)) {
        assert.ok(!flight && !/undefined/.test(words), `${name}: ${who}`);
        if (['blinx', 'sledge'].includes(name) && f.kind === 'rock') assert.ok(f.down > 0, `${name} with ${lead}`);
      }
      const heroes = Object.entries(SCENES[name].cast).filter(([, a]) => a.hero === 3);
      for (const [who] of heroes) assert.equal(scene.cast[who].fighter.hero, lead);
    }
  }
});

test('nobody in a film walks through a monster', () => {
  for (const name of Object.keys(SCENES)) {
    const film = createScene(name, land, { act: {} });
    while (!film.over) {
      film.step(1 / 30);
      film.world.events.length = 0;
      for (const [who, { fighter: f, hidden }] of Object.entries(film.cast)) {
        if (hidden) continue;
        for (const m of land.monsters) assert.ok(Math.hypot(m.x - f.x, m.z - f.z, (m.y ?? land.height(m.x, m.z, m.under)) - f.y) > 1.8, `${name}: ${who} at ${film.time.toFixed(1)}`);
      }
    }
  }
});
