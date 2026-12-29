// The caves, the kobold colony and the gnomes' oak: can heroes get everywhere, and do monsters stay where they belong?
import test from 'node:test';
import assert from 'node:assert/strict';
import { createLand, OAK_FORT, PLACES, placeAt } from '../src/land.js';
import { createChaseCamera } from '../src/chase.js';
import { QUESTS, createTask, goalOf } from '../src/quests.js';
import { createFighter, createWorld, step } from '../src/sim.js';

/** All quests at once, also those that a villager has for later. */
const allQuests = (more = Math.random) => QUESTS.map((q) => ({ ...createTask(q.giver, q.biome, q.thing, (q.thing ? 2 : 1) + Math.floor(more() * 3)), once: false }));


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

test('the way from the snow to the desert leads through the ice and the crystal cavern', () => {
  const [snow, desert] = caves.mouths;
  assert.deepEqual([snow.look, desert.look], ['snow', 'desert']);
  const p = hero(snow.x, snow.z, snow.y);
  const goal = { x: desert.x, y: desert.y, z: desert.z };
  const been = walk(p, (f) => (Math.hypot(goal.x - f.x, goal.z - f.z) < 2 ? null : caves.next(f, goal)));
  assert.ok(been.some((b) => b.place === 'icecave') && been.some((b) => b.place === 'crystal'));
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
  for (const quest of allQuests()) {
    const giver = world.fighters.filter((f) => f.kind === 'villager')[quest.giver];
    if (giver.spawn.folk !== 'gnome' || giver.spawn.clan) continue; // the dark ones live far away
    quest.state = 'ready';
    for (const [x, z] of [[10, -18], [-13, 8], [12, 3], [-4.5, -4]]) walk(hero(PLACES.treehouse.x + x, PLACES.treehouse.z + z), (f) => { const goal = goalOf([quest], f, world.fighters, land); return goal.dist < 2 && Math.abs(goal.y - f.y) < 1 ? null : goal.via; });
  }
});

test('the arrow leads to the crystal monsters and back to the kobold who pays', () => {
  const world = createWorld(land);
  const quests = allQuests(() => 0);
  const quest = quests.find((q) => q.biome === 'crystal');
  const giver = world.fighters.filter((f) => f.kind === 'villager')[quest.giver];
  assert.ok(land.under(giver.x, giver.y, giver.z));
  quest.state = 'active';
  const doors = caves.mouths.filter((m) => m.zone === 'crystal');
  for (const mouth of doors) {
    const p = hero(mouth.x - mouth.dx * 12, mouth.z - mouth.dz * 12);
    const { beam } = goalOf(quests, p, world.fighters, land);
    assert.ok(doors.some((m) => Math.hypot(m.x - m.dx * 4.5 - beam.x, m.z - m.dz * 4.5 - beam.z) < 0.01));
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
  for (const f of world.fighters) if (f.biome === 'crystal') Object.assign(f, { taunter: p, taunt: 99, x: 115 + Math.random(), z: -26 - Math.random(), y: -10 });
  for (let t = 0; t < 60 * 20; t++) {
    step(world, new Map(), 1 / 60);
    for (const f of world.fighters) if (f.kind === 'rock') assert.ok(!land.safe(f.x, f.y, f.z), f.biome);
  }
  assert.equal(p.hearts, p.stats.hearts);
});

test('from one cave to another that it is not joined to, the arrow leads out and in again', () => {
  const world = createWorld(land);
  const quest = allQuests(() => 0).find((q) => q.biome === 'shrooms' && !q.thing);
  quest.state = 'active';
  const { x, y, z } = caves.rooms.find((r) => r.name === 'gallery');
  const been = walk(hero(x, z, y), (f) => { const goal = goalOf([quest], f, world.fighters, land); return Math.hypot(goal.x - f.x, goal.z - f.z) < 4 ? null : goal.via; });
  assert.ok(been.some((b) => !b.under));
  assert.equal(been.at(-1).place, 'shrooms');
});

test('the flat mushrooms below the forest throw heroes up, and down they come again', () => {
  const caps = land.drums.filter((d) => land.under(d.x, d.y, d.z));
  assert.ok(caps.length >= 4);
  for (const cap of caps) {
    const p = hero(cap.x, cap.z, cap.y);
    const world = { fighters: [p], events: [], shots: [], balloon: null, land };
    let top = p.y;
    for (let t = 0; t < 60; t++) { step(world, new Map(), 1 / 60); top = Math.max(top, p.y); }
    assert.ok(top > cap.y + 2.5 && land.under(p.x, p.y, p.z));
  }
});

test('the opening in the trunk of the oak leads down into the mushroom cavern, and out again', () => {
  const door = caves.mouths.findIndex((m) => m.look === 'oak'), mouth = caves.mouths[door];
  assert.ok(Math.hypot(mouth.x - PLACES.treehouse.x, mouth.z - PLACES.treehouse.z) < OAK_FORT.foot.r);
  const road = caves.roads.find((r) => r.from === door).points;
  const hall = caves.rooms.find((r) => r.name === 'shrooms');
  const start = { x: mouth.x - mouth.dx * 9.5, z: mouth.z - mouth.dz * 9.5 };
  const there = walk(hero(start.x, start.z), along([...road, road.at(-1)]));
  assert.ok(there.at(-1).under && Math.hypot(there.at(-1).x - hall.x, there.at(-1).z - hall.z) < hall.r);
  const last = road.at(-1);
  assert.ok(!walk(hero(last.x, last.z, land.height(last.x, last.z, true)), along([...road].reverse().concat(start))).at(-1).under);
});

test('lava below the volcano burns, but not on the hills above it, and nobody is sent through it', () => {
  assert.ok(caves.lakes.length >= 4);
  for (const { x, y, z } of caves.lakes) {
    assert.ok(land.lava(x, y, z));
    assert.equal(land.lava(x, land.height(x, z), z), null);
  }
  const hall = caves.rooms.find((r) => r.name === 'magma');
  for (let a = 0; a < 6.2; a += 0.7) {
    const goal = { x: hall.x + Math.cos(a) * 18, y: 0, z: hall.z + Math.sin(a) * 18 };
    const from = { x: hall.x - Math.cos(a) * 18, z: hall.z - Math.sin(a) * 18 };
    if (land.lava(goal.x, 0, goal.z) || land.lava(from.x, 0, from.z)) continue;
    const p = hero(from.x, from.z, land.height(from.x, from.z, true));
    for (let t = 0; t < 60 * 25 && Math.hypot(p.x - goal.x, p.z - goal.z) > 2.5; t++) {
      const via = caves.next(p, goal);
      p.yaw = Math.atan2(p.x - via.x, p.z - via.z) + (t % 240 > 190 ? 1.2 : 0);
      step({ fighters: [p], events: [], shots: [], balloon: null, land }, new Map([[p, forwards]]), 1 / 60);
    }
    assert.ok(p.hearts > 0 && Math.hypot(p.x - goal.x, p.z - goal.z) < 2.6, `across at ${a.toFixed(1)}`);
  }
});

test('the camera never looks through the rock of a tunnel, wherever a hero runs, turns and jumps', () => {
  let seed = 5;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let frames = 0, out = 0;
  for (const { points } of caves.roads) for (let n = 0; n < 4; n++) {
    const k = 2 + Math.floor(random() * (points.length - 2)), a = points[k - 1], b = points[k], u = random();
    const x = a.x + (b.x - a.x) * u, z = a.z + (b.z - a.z) * u;
    if (!caves.sample(x, z).roofed) continue;
    const p = hero(x, z, caves.sample(x, z).floor), world = { fighters: [p], events: [], shots: [], balloon: null, land };
    p.yaw = random() * 6;
    const { camera, update } = createChaseCamera(p, land);
    for (let t = 0, turn = 0; t < 600; t++) {
      if (t % 40 === 0) turn = random() < 0.6 ? (random() - 0.5) * 0.12 : 0;
      p.yaw += turn;
      p.hearts = 3;
      step(world, new Map([[p, { ...forwards, jump: random() < 0.01 }]]), 1 / 60);
      update(1 / 60, 1.7);
      const { x: cx, y: cy, z: cz } = camera.position, c = caves.sample(cx, cz);
      if (t < 30 || !land.under(p.x, p.y + 0.5, p.z) || !c.roofed) continue;
      if (cy > land.height(cx, cz) + 0.3) continue; // out on the hills, and the hero just came down from there
      frames++;
      if (caves.skin(cx, cy, cz, c) > -0.05) out++;
    }
  }
  assert.ok(frames > 20000 && out < frames * 0.001, `${out} of ${frames}`);
});

test('the swamp cave has a way in through a waterfall and one more, and tunnels join it to the mushrooms, and the gold to the fire', () => {
  const doors = caves.mouths.filter((m) => m.zone === 'grotto');
  assert.deepEqual(doors.map((m) => m.look), ['waterfall', 'marsh']);
  const [fall] = doors, out = { x: fall.x - fall.dx * 9.5, z: fall.z - fall.dz * 9.5 };
  const p = hero(out.x, out.z), hall = caves.rooms.find((r) => r.name === 'grotto');
  let wet = false;
  const goal = { x: hall.x + 9, y: hall.y, z: hall.z - 3 };
  const been = walk(p, (f) => { wet ||= f.wading; return Math.hypot(goal.x - f.x, goal.z - f.z) < 3 ? null : land.under(f.x, f.y, f.z) ? caves.next(f, goal) : fall; });
  assert.ok(wet, 'the water in front of it splashes');
  assert.ok(been.some((b) => b.place === 'den') && been.at(-1).place === 'grotto');
  for (const [a, b] of [['grotto', 'shrooms'], ['goldmine', 'magma']]) {
    const [from, to] = [a, b].map((name) => caves.rooms.find((r) => r.name === name));
    for (const [start, end] of [[from, to], [to, from]]) {
      const way = walk(hero(start.x + 6, start.z + 1, start.y), (f) => (Math.hypot(end.x - f.x, end.z - f.z) < end.r - 4 ? null : caves.next(f, end)));
      assert.ok(way.every((s) => s.under) && way.at(-1).place === end.name, `${start.name} to ${end.name}`);
    }
  }
});

test('nobody on the hills gets wet from the water in a cave below them', () => {
  for (const { x, z } of caves.ponds) {
    for (const under of [true, false]) {
      const p = hero(x + 1.6, z, land.height(x + 1.6, z, under));
      step({ fighters: [p], events: [], shots: [], balloon: null, land }, new Map(), 1 / 60);
      if (under || !land.bogs.some((b) => Math.hypot(b.x - p.x, b.z - p.z) < b.r)) assert.equal(p.wading, under);
    }
  }
});

test('nothing stands in the way where a tunnel comes into a cave', () => {
  for (const { from, to, points } of caves.roads) for (const [name, [end, before]] of [[from, points], [to, [...points].reverse()]]) {
    const room = caves.rooms.find((r) => r.name === name);
    if (!room) continue; // an opening to the hills
    const l = Math.hypot(end.x - before.x, end.z - before.z), dx = (end.x - before.x) / l, dz = (end.z - before.z) / l;
    for (let s = -4; s <= 5; s += 0.5) {
      const x = end.x + dx * s, z = end.z + dz * s;
      if (Math.hypot(x - room.x, z - room.z) < 4) break; // the fire in the middle
      const free = Array.from({ length: 13 }, (_, i) => (i - 6) * 0.25).filter((w) => { const px = x - dz * w, pz = z + dx * w; return !land.solid(px, land.height(px, pz, true) + 1.1, pz, 0.5); });
      assert.ok(free.length >= 8, `${name}, ${from} to ${to}, ${s} m`);
    }
  }
});
