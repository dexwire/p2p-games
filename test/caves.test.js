// The caves, the kobold colony and the gnomes' oak: can heroes get everywhere, and do monsters stay where they belong?
import test from 'node:test';
import assert from 'node:assert/strict';
import { createLand, OAK_FORT, placeAt } from '../src/land.js';
import { createQuests, goalOf } from '../src/quests.js';
import { createFighter, createWorld, step } from '../src/sim.js';

const land = createLand();
const { caves } = land;
const forwards = { x: 0, y: -1 };
const hero = (x, z, y = land.height(x, z)) => createFighter('player', { x, z, y, yaw: 0 }, 0);

/** Walks from point to point. ahead(): the next one, or null at the end. Returns everything it walked through. */
function walk(p, ahead, limit = 120) {
  const world = { fighters: [p], events: [], shots: [], balloon: null, land };
  const been = [];
  for (let t = 0; t < limit * 60; t++) {
    const to = ahead(p);
    if (!to) return been;
    p.yaw = Math.atan2(p.x - to.x, p.z - to.z);
    step(world, new Map([[p, forwards]]), 1 / 60);
    been.push({ x: p.x, y: p.y, z: p.z, under: land.under(p.x, p.y, p.z), place: land.under(p.x, p.y, p.z) ? placeAt(p.x, p.z, caves) : null });
  }
  assert.fail(`stuck at ${[p.x, p.y, p.z].map((v) => v.toFixed(1))}`);
}
const along = (points) => { let i = 0; return (p) => { while (i < points.length && Math.hypot(points[i].x - p.x, points[i].z - p.z) < 1.3) i++; return points[i] ?? null; }; };

test('every tunnel can be walked, in and out', () => {
  for (const road of caves.roads) {
    const mouth = caves.mouths[road.from];
    const out = mouth && { x: mouth.x - mouth.dx * 9.5, z: mouth.z - mouth.dz * 9.5 };
    const last = road.points.at(-1);
    const p = mouth ? hero(out.x, out.z) : hero(road.points[0].x, road.points[0].z, road.points[0].y);
    walk(p, along(road.points));
    assert.ok(Math.abs(p.y - last.y) < 1, `ends on the floor of the cavern: ${p.y}`);
    walk(p, along([...road.points].reverse().concat(out ? [out] : [])));
    assert.equal(land.under(p.x, p.y, p.z), !mouth);
  }
});

test('the way from the snow to the volcano leads through the crystal cavern', () => {
  const [snow, volcano] = caves.mouths;
  assert.deepEqual([snow.look, volcano.look], ['snow', 'volcano']);
  const p = hero(snow.x, snow.z, snow.y);
  const goal = { x: volcano.x, y: volcano.y, z: volcano.z };
  const been = walk(p, (f) => (Math.hypot(goal.x - f.x, goal.z - f.z) < 2 ? null : caves.next(f, goal)));
  assert.ok(been.some((b) => b.place === 'crystal'));
  assert.ok(been.every((b) => b.under));
});

test('kobolds reach the crystal cavern without going outside, and have two openings of their own', () => {
  const { x, y, z } = caves.rooms.find((r) => r.name === 'colony');
  const goal = caves.rooms.find((r) => r.name === 'crystal');
  const p = hero(x + 3, z + 3, y);
  const been = walk(p, (f) => (Math.hypot(goal.x - f.x, goal.z - f.z) < 7 ? null : caves.next(f, goal)));
  assert.ok(been.every((b) => b.under));
  const own = caves.mouths.filter((m) => m.look === 'kobold');
  assert.equal(own.length, 2);
  assert.ok(own.every((m) => m.r < caves.mouths[0].r));
});

test('hills cover the caves, and heroes on top stay on top', () => {
  for (const { x, z } of caves.rooms) {
    assert.ok(land.height(x, z) > caves.sample(x, z).ceil + 1);
    const p = hero(x, z);
    walk(p, along([{ x: x + 3, z }, { x, z }]));
    assert.ok(!land.under(p.x, p.y, p.z));
  }
});

test('nobody flies out through the ceiling', () => {
  for (const { x, y, z, r } of caves.rooms) {
    for (let a = 0; a < 6.2; a += 0.3) {
      const p = createFighter('player', { x, y, z, yaw: a }, 1); // Sledge
      const world = { fighters: [p], events: [], shots: [], balloon: null, land };
      for (let t = 0; t < 240; t++) {
        step(world, new Map([[p, { ...forwards, jump: t % 20 === 0 && t < 60 }]]), 1 / 60);
        assert.ok(land.under(p.x, p.y, p.z) || Math.hypot(p.x - x, p.z - z) > r + 8, `at ${p.x} ${p.y} ${p.z}`);
      }
    }
  }
});

test('the stairs of the oak lead up to both floors', () => {
  const ground = land.props.find((p) => p.kind === 'oakfort').y;
  const [first, second] = OAK_FORT.decks;
  const middle = land.stairs.findIndex((s) => s.floor) + 1;
  const p = hero(land.stairs[0].x, land.stairs[0].z);
  walk(p, along(land.stairs.slice(0, middle)));
  assert.ok(Math.abs(p.y - ground - first.up) < 0.1, `first floor: ${p.y - ground}`);
  walk(p, along(land.stairs.slice(middle)));
  assert.ok(Math.abs(p.y - ground - second.up) < 0.1, `second floor: ${p.y - ground}`);
});

test('the arrow leads up the stairs to the gnomes who pay', () => {
  const world = createWorld(land);
  for (const quest of createQuests()) {
    const giver = world.fighters.filter((f) => f.kind === 'villager')[quest.giver];
    if (giver.spawn.folk !== 'gnome') continue;
    quest.state = 'ready';
    for (const [x, z] of [[-52, 24], [-75, 50], [-50, 45], [-66.5, 38]]) walk(hero(x, z), (f) => { const goal = goalOf([quest], f, world.fighters, land); return goal.dist < 2 && Math.abs(goal.y - f.y) < 1 ? null : goal.via; });
  }
});

test('the arrow leads to the crystal monsters and back to the kobold who pays', () => {
  const world = createWorld(land);
  const quests = createQuests(() => 0);
  const quest = quests.find((q) => q.biome === 'crystal');
  const giver = world.fighters.filter((f) => f.kind === 'villager')[quest.giver];
  assert.ok(land.under(giver.x, giver.y, giver.z));
  quest.state = 'active';
  for (const mouth of caves.mouths) {
    const p = hero(mouth.x - mouth.dx * 12, mouth.z - mouth.dz * 12);
    assert.deepEqual(goalOf(quests, p, world.fighters, land).beam, { x: mouth.x - mouth.dx * 4.5, y: mouth.y, z: mouth.z - mouth.dz * 4.5 });
    const guided = (near) => (f) => { const goal = goalOf(quests, f, world.fighters, land); return near(f, goal) ? null : goal.via; };
    walk(p, guided((f, goal) => Math.hypot(goal.x - f.x, goal.z - f.z) < 4));
    assert.equal(placeAt(p.x, p.z, caves), 'crystal');
    quest.state = 'ready';
    walk(p, guided((f, goal) => Math.hypot(goal.x - f.x, goal.z - f.z) < 3));
    assert.equal(placeAt(p.x, p.z, caves), 'colony');
    quest.state = 'active';
  }
  // And out again, to someone in the village
  Object.assign(quest, { state: 'resting' });
  quests[0].state = 'ready';
  const { x, z, y } = caves.rooms[0];
  const p = hero(x - 6, z, y);
  walk(p, (f) => (land.under(f.x, f.y, f.z) ? goalOf(quests, f, world.fighters, land).via : null));
});

test('monsters of the crystal cavern stay out of the colony', () => {
  const world = createWorld(land);
  const colony = caves.rooms.find((r) => r.name === 'colony');
  const p = hero(colony.x, colony.z, colony.y);
  world.fighters.push(p);
  for (const f of world.fighters) if (f.biome === 'crystal') Object.assign(f, { taunter: p, taunt: 99, x: 50 + Math.random(), z: -31 - Math.random(), y: -7 });
  for (let t = 0; t < 60 * 20; t++) {
    step(world, new Map(), 1 / 60);
    for (const f of world.fighters) if (f.kind === 'rock') assert.ok(!land.safe(f.x, f.y, f.z), f.biome);
  }
  assert.equal(p.hearts, p.stats.hearts);
});
