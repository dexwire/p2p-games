// The two islands of the owls: do the hot spring and the balloon bring everyone there, and can everyone get down again?
import test from 'node:test';
import assert from 'node:assert/strict';
import { BALLOON, ISLE, ISLES, SNOW_ISLE, SPRING, reachOf } from '../src/island.js';
import { createLand } from '../src/land.js';
import { QUESTS, createTask, goalOf } from '../src/quests.js';
import { board, canBoard } from '../src/rides.js';
import { createFighter, createWorld, step } from '../src/sim.js';

/** All quests at once, also those that a villager has for later. */
const allQuests = (more = Math.random) => QUESTS.map((q) => ({ ...createTask(q.giver, q.biome, q.thing, (q.thing ? 2 : 1) + Math.floor(more() * 3)), once: false }));


const land = createLand();
const [field] = land.ways.spring;
const [pad, dock] = land.ways.balloon;
const NONE = new Map();
const forwards = { x: 0, y: -1 };
const hero = (x, z, y = land.height(x, z), who = 0) => Object.assign(createFighter('player', { x, z, y, yaw: 0 }, who), { player: who });
const isUp = (f, isle = ISLE) => Math.abs(f.y - isle.top) < 0.05 && Math.hypot(f.x - isle.x, f.z - isle.z) < reachOf(Math.atan2(f.z - isle.z, f.x - isle.x), isle);
const visit = (...heroes) => { const world = createWorld(land); world.fighters.push(...heroes); return world; };
const run = (world, seconds, inputs = NONE) => { for (let i = 0; i < seconds * 60; i++) step(world, inputs, 1 / 60); };

test('the hot spring at the edge of the volcano throws all four heroes onto the main island', () => {
  const heroes = [0, 1, 2, 3].map((i) => hero(field.x + Math.cos(i * 1.6) * 4, field.z + Math.sin(i * 1.6) * 4, undefined, i));
  const world = visit(...heroes);
  for (const f of heroes) f.yaw = Math.atan2(f.x - field.x, f.z - field.z);
  run(world, 1, new Map(heroes.map((f) => [f, forwards])));
  assert.ok(heroes.every((f) => f.ride?.kind === 'spring'));
  let last = heroes.map((f) => ({ ...f }));
  for (let i = 0; i < (SPRING.time + 1.5) * 60; i++) {
    step(world, NONE, 1 / 60);
    heroes.forEach((f, k) => assert.ok(Math.hypot(f.x - last[k].x, f.y - last[k].y, f.z - last[k].z) < 0.95, 'moves without a jolt'));
    last = heroes.map((f) => ({ ...f }));
  }
  heroes.forEach((f) => assert.ok(isUp(f) && !f.ride && f.hearts === f.stats.hearts, `${f.x} ${f.y} ${f.z}`));
});

test('the balloon waits for others, flies up to the snowy owls, and comes back down by itself', () => {
  const [a, b] = [hero(pad.x + 2, pad.z, undefined, 0), hero(pad.x, pad.z - 2, undefined, 1)];
  const world = visit(a, b);
  assert.ok(board(world, a));
  assert.ok(!canBoard(world, a));
  run(world, 1);
  assert.ok(board(world, b), 'there is time for a second one to climb in');
  run(world, BALLOON.time + 5);
  for (const f of [a, b]) assert.ok(isUp(f, SNOW_ISLE) && !f.ride, `${f.x} ${f.y} ${f.z}`);
  assert.equal(world.balloon.end, 1);
  Object.assign(a, { x: SNOW_ISLE.x + 4, z: SNOW_ISLE.z + 5 });
  Object.assign(b, { x: SNOW_ISLE.x + 4, z: SNOW_ISLE.z + 7 });
  run(world, BALLOON.time + 14);
  assert.equal(world.balloon.end, 0);
  assert.ok(Math.abs(world.balloon.y - pad.y) < 0.01);
  // Someone at the empty landing place calls it, and rides down.
  Object.assign(a, { x: dock.x, z: dock.z + 2.4 });
  run(world, BALLOON.time + 3);
  assert.equal(world.balloon.end, 1);
  assert.ok(board(world, a));
  run(world, BALLOON.time + 5);
  assert.ok(!a.ride && Math.abs(a.y - land.height(a.x, a.z)) < 0.05 && Math.hypot(a.x - pad.x, a.z - pad.z) < 3);
});

test('nobody is turned round when the balloon lands: they step out ahead, onto firm ground, and not on top of each other', () => {
  for (const end of [0, 1]) for (let turn = 0; turn < 12; turn++) {
    const riders = [0, 1, 2, 3].map((i) => hero(pad.x + 2, pad.z, undefined, i)), world = visit(...riders), from = land.ways.balloon[end];
    Object.assign(world.balloon, from, { end });
    riders.forEach((f, i) => { Object.assign(f, { x: from.x + 2, y: from.y, z: from.z }); assert.ok(board(world, f)); f.yaw = (turn / 12) * Math.PI * 2 + i * 0.1; });
    const looked = riders.map((f) => f.yaw), goal = land.ways.balloon[1 - end];
    while (riders[0].ride) step(world, new Map(), 1 / 60);
    riders.forEach((f, i) => {
      assert.equal(f.yaw, looked[i]);
      riders.forEach((g, j) => assert.ok(i === j || Math.hypot(f.x - g.x, f.z - g.z) > 0.8));
    });
    run(world, 1);
    for (const f of riders) assert.ok(Math.abs(f.y - goal.y) < 0.7 && Math.hypot(f.x - goal.x, f.z - goal.z) < 3, `${end} ${turn}: ${f.x} ${f.y} ${f.z}`);
  }
});

test('the balloon does not fly through a house, a tree or a hill', () => {
  const f = hero(pad.x + 2, pad.z);
  const world = visit(f);
  board(world, f);
  for (let i = 0; i < (BALLOON.time + 4) * 60; i++) {
    step(world, NONE, 1 / 60);
    const b = world.balloon;
    if (!b.flying || b.t < 0.12 || b.t > 0.92) continue;
    assert.ok(b.y > land.height(b.x, b.z) + 1);
    for (const p of land.props) if (['house', 'windmill', 'tree', 'pine', 'snowpine', 'oak'].includes(p.kind) && Math.hypot(p.x - b.x, p.z - b.z) < 5) assert.ok(b.y > p.y + 10, `${p.kind} at ${b.t.toFixed(2)}`);
  }
});

test('heroes who walk off the edge land on the ground unhurt, and never inside or on top of a tree', () => {
  for (const isle of ISLES) for (let a = 0; a < 6.28; a += 0.17) {
    const r = reachOf(a, isle) - 1;
    const f = hero(isle.x + Math.cos(a) * r, isle.z + Math.sin(a) * r, isle.top, Math.floor(a * 9) % 4);
    if (land.solid(f.x, f.y + 0.8, f.z, 0.7)) continue;
    f.yaw = Math.atan2(-Math.cos(a), -Math.sin(a));
    const world = { fighters: [f], events: [], shots: [], balloon: null, land };
    run(world, 0.5);
    assert.ok(isUp(f, isle), 'stands on the lawn');
    for (let i = 0; i < 60 * 8; i++) step(world, new Map([[f, i < 50 ? forwards : { x: 0, y: 0 }]]), 1 / 60);
    assert.ok(f.y < isle.top + 6 && f.grounded, `${a.toFixed(2)}: ${f.y}`);
    assert.ok(f.y < land.height(f.x, f.z) + 3 || f.y > isle.top - 7, `${a.toFixed(2)}: in the air at ${f.y}`); // or on a small island
    assert.equal(f.hearts, f.stats.hearts);
  }
});

test('the arrow leads to the owls who pay, and from there back to the ground', () => {
  const world = createWorld(land);
  const villagers = world.fighters.filter((f) => f.kind === 'villager');
  for (const quest of allQuests()) {
    const giver = villagers[quest.giver];
    if (!land.aloft(giver.x, giver.y, giver.z)) continue;
    quest.state = 'ready';
    for (const [x, z] of [[0, 14], [-40, 20], [30, 40]]) {
      const f = hero(x, z);
      const small = { fighters: [f], events: [], shots: [], balloon: createWorld(land).balloon, land };
      let there = false;
      for (let t = 0; t < 90 * 60 && !there; t++) {
        const goal = goalOf([quest], f, world.fighters, land);
        there = land.aloft(f.x, f.y, f.z) && goal.dist < 2;
        f.yaw = f.ride ? f.yaw : Math.atan2(f.x - goal.via.x, f.z - goal.via.z);
        if (!land.aloft(f.x, f.y, f.z)) board(small, f);
        step(small, new Map([[f, forwards]]), 1 / 60);
      }
      assert.ok(there, `stuck at ${f.x.toFixed(1)} ${f.y.toFixed(1)} ${f.z.toFixed(1)}`);
    }
    quest.state = 'open';
  }
});

test('owls stay on their islands', () => {
  const world = createWorld(land);
  run(world, 90);
  for (const [isle, count] of [[ISLE, 5], [SNOW_ISLE, 3]]) {
    const owls = world.fighters.filter((f) => f.spawn.folk === 'owl' && f.spawn.y === isle.top);
    assert.equal(owls.length, count);
    owls.forEach((f) => assert.ok(isUp(f, isle)));
  }
});
