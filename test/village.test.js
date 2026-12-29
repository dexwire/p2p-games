import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../vendor/three.module.js';
import { PLACES } from '../src/atlas.js';
import { OAK_FORT, createLand, placeAt } from '../src/land.js';
import { createWorld, createFighter, step } from '../src/sim.js';
import { QUESTS, createQuests, createTask, gather, goalOf, lookAhead, payOf, stepQuests, talkTo, wordsOf } from '../src/quests.js';
import { trailsOf } from '../src/trail.js';
import { ITEMS } from '../src/cosmetics.js';
import { createEffects } from '../src/effects.js';
import { SPRING } from '../src/island.js';
import { KEEP, WALL } from '../src/town.js';
import { choose } from '../src/wallet.js';
import { MUSIC_PITCH, RATE, SOUNDS, makeSound } from '../src/sounds.js';

/** All quests at once, also those that a villager has for later. */
const allQuests = (more = Math.random) => QUESTS.map((q) => ({ ...createTask(q.giver, q.biome, q.thing, (q.thing ? 2 : 1) + Math.floor(more() * 3)), once: false }));


const down = (biome) => ({ type: 'down', kind: biome ? 'rock' : 'player', fighter: { biome } });
const most = () => 0.99; // asks for three

test('a quest counts monsters of its own biome, then pays once', () => {
  const quests = createQuests(most);
  const quest = quests.find((q) => q.biome === 'snow' && !q.thing);
  stepQuests(quests, [down('snow')], 0.1);
  assert.equal(quest.done, 0, 'not before someone takes the quest');
  assert.equal(talkTo(quest), 'accept');
  assert.equal(talkTo(quest), null, 'nothing to say in the middle of it');
  assert.deepEqual(stepQuests(quests, [down('forest'), down(undefined), down('snow'), down('snow')], 0.1), []);
  assert.equal(quest.done, 2);
  assert.deepEqual(stepQuests(quests, [down('snow'), down('snow')], 0.1), [quest]);
  assert.equal(quest.done, 3);
  assert.equal(payOf(quest), 45);
  assert.equal(talkTo(quest), 'pay');
  assert.equal(talkTo(quest), null);
  assert.equal(wordsOf(quest), null);
  for (let i = 0; i < 200; i++) stepQuests(quests, [], 0.1, () => 0);
  assert.equal(quest.state, 'open');
  assert.equal(quest.need, 1);
});

test('looking for the places of things is done in small portions, and nothing is left to do when a quest is taken', () => {
  const land = createLand();
  trailsOf(land); // the game does this while it loads
  const quest = { ...createTask(38, 'meadow', 'apple', 3), state: 'active' };
  assert.equal(lookAhead([quest], land, performance.now()), false, 'no time, nothing done');
  let longest = 0, times = 0, done = false;
  while (!done) {
    const start = performance.now();
    done = lookAhead([quest], land, start + 3);
    times++;
    longest = Math.max(longest, performance.now() - start);
  }
  assert.ok(times > 20, `${times} portions`);
  assert.ok(longest < 100, `${longest} ms at once`); // far more than it takes, for slow computers
  gather([quest], [], land);
  assert.equal(quest.items.length, 3);
});

test('every quest asks for one to three monsters or two to four things, and says so in four emoji at most', () => {
  for (let i = 0; i < 200; i++) {
    for (const quest of allQuests()) {
      const least = quest.thing ? 2 : 1;
      assert.ok(quest.need >= least && quest.need <= least + 2);
      for (const state of ['open', 'active', 'ready']) {
        const words = wordsOf({ ...quest, state });
        assert.ok(words.split(' ').length <= 4);
        assert.doesNotMatch(words, /[a-z]|undefined/i);
      }
    }
  }
});

test('the guide points at living monsters, then a camp, then the villager with the gold', () => {
  const land = createLand();
  const world = createWorld(land);
  const hero = createFighter('player', land.spawns[0], 0);
  world.fighters.push(hero);
  const quests = allQuests(most);
  assert.equal(goalOf(quests, hero, world.fighters, land), null);
  for (const quest of quests.filter((q) => !q.thing)) {
    assert.equal(world.fighters.filter((f) => f.kind === 'rock' && f.biome === quest.biome).length >= 3, true);
    talkTo(quest);
    const goal = goalOf(quests, hero, world.fighters, land);
    assert.ok(world.fighters.some((f) => f.biome === quest.biome && f.x === goal.x && f.z === goal.z));
    const rocks = world.fighters.filter((f) => f.biome === quest.biome);
    rocks.forEach((f) => { f.down = 30; });
    const camp = goalOf(quests, hero, world.fighters, land);
    assert.ok(land.camps.some((c) => c.x === camp.x && c.z === camp.z));
    rocks.forEach((f) => assert.ok(Math.hypot(f.x - camp.x, f.z - camp.z) > 10, 'monsters can get up while a hero waits there'));
    rocks.forEach((f) => { f.down = 0; });
    quest.state = 'ready';
    const giver = world.fighters.filter((f) => f.kind === 'villager')[quest.giver];
    const pay = goalOf(quests, hero, world.fighters, land);
    assert.deepEqual([pay.x, pay.z], [giver.x, giver.z]);
    quest.state = 'open';
  }
});

test('things to gather lie in their own biome, apart from each other, and the arrow leads there', () => {
  const land = createLand();
  const world = createWorld(land);
  for (let round = 0; round < 40; round++) {
    const quests = allQuests();
    for (const quest of quests.filter((q) => q.thing)) {
      const hero = createFighter('player', land.spawns[0], 0);
      talkTo(quest);
      assert.deepEqual(gather(quests, [hero], land), []);
      assert.equal(quest.items.length, quest.need);
      for (const { x, y, z } of quest.items) {
        const below = ['crystal', 'icecave', 'shrooms', 'magma', 'goldmine', 'grotto'].includes(quest.biome);
        assert.equal(land.under(x, y, z), below);
        assert.equal(placeAt(x, z, below ? land.caves : null), quest.biome === 'meadow' ? 'hills' : quest.biome);
        assert.ok(!land.solid(x, y + 0.7, z, 0.5) && !land.lava(x, y, z));
      }
      const [a, b] = quest.items;
      assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 4);
      if (quest.edge) assert.ok(quest.items.some((i) => Math.hypot(i.x, i.z) > 145), 'one of them lies at the edge of the map');
      for (let left = quest.need; left > 0; left--) {
        assert.equal(quest.state, 'active');
        const goal = goalOf(quests, hero, world.fighters, land);
        Object.assign(hero, { x: goal.x, y: goal.y, z: goal.z });
        assert.equal(gather(quests, [hero], land).length, 1);
      }
      assert.equal(quest.state, 'ready');
      assert.ok(payOf(quest) >= 10);
      assert.equal(talkTo(quest), 'pay');
    }
  }
});

test('goblins, kobolds, gnomes and owls all have quests, and owls only want things gathered', () => {
  const { villagers } = createLand();
  const count = {};
  for (const { giver, thing } of allQuests()) if (villagers[giver].folk === 'owl') assert.ok(thing);
  for (const { giver } of allQuests()) count[villagers[giver].folk] = (count[villagers[giver].folk] ?? 0) + 1;
  assert.deepEqual(count, { gnome: 14, goblin: 17, kobold: 15, owl: 6 });
});

test('three sellers stay at stalls of their own in the town, and between them they have everything', () => {
  const world = createWorld(createLand());
  const sellers = world.fighters.filter((f) => f.spawn.shop), from = sellers.map(({ x, z }) => ({ x, z }));
  assert.equal(sellers.length, 3);
  assert.deepEqual(sellers.flatMap((f) => f.spawn.shop).sort(), [...new Set(ITEMS.map((i) => i.slot))].sort());
  for (const { spawn } of sellers) assert.ok(ITEMS.filter((i) => spawn.shop.includes(i.slot)).length >= 9);
  assert.equal(new Set(ITEMS.map((i) => i.id)).size, ITEMS.length);
  for (let i = 0; i < 1200; i++) step(world, new Map(), 1 / 60);
  sellers.forEach((f, i) => {
    assert.ok(Math.hypot(f.x - from[i].x, f.z - from[i].z) < 1 && Math.hypot(f.x, f.z) < WALL.r);
    sellers.forEach((g, j) => assert.ok(i === j || Math.hypot(f.x - g.x, f.z - g.z) > 8));
  });
});

test('there are as many quests for each new part of the valley as for the old ones', () => {
  const count = {};
  for (const { biome } of allQuests()) count[biome] = (count[biome] ?? 0) + 1;
  for (const biome of ['forest', 'swamp', 'snow', 'canyon', 'volcano', 'desert', 'shrooms', 'icecave', 'magma', 'crystal', 'goldmine', 'grotto', 'meadow']) assert.equal(count[biome], 4, biome);
});

test('things cost gold once, and can be put on and taken off', () => {
  const wallet = { gold: 50, owned: new Set(), wearing: {} };
  const [cheap] = ITEMS.filter((i) => i.slot === 'hat' && i.price <= 20);
  const crown = ITEMS.find((i) => i.id === 'crown');
  assert.equal(choose(wallet, crown), 'poor');
  assert.equal(wallet.gold, 50);
  assert.equal(choose(wallet, cheap), 'buy');
  assert.equal(wallet.gold, 50 - cheap.price);
  assert.equal(choose(wallet, cheap), 'off');
  assert.equal(choose(wallet, cheap), 'wear');
  assert.equal(wallet.gold, 50 - cheap.price);
  assert.equal(new Set(ITEMS.map((i) => i.id)).size, ITEMS.length);
});

test('every sound is clean: no broken samples, no click at the end, nothing too loud', () => {
  for (const name of SOUNDS) {
    for (const samples of makeSound(name)) {
      let peak = 0;
      for (const v of samples) peak = Math.max(peak, Math.abs(v)); // NaN makes this NaN
      assert.ok(peak > 0.1 && peak <= 1, `${name}: ${peak}`);
      if (['wind', 'coldwind', 'waterfall', 'rumble', 'fire'].includes(name)) assert.ok(Math.abs(samples[0] - samples.at(-1)) < 0.15, `${name} has a seam`);
      else assert.ok(Math.abs(samples.at(-1)) < 0.001, `${name} ends with a click`);
    }
  }
});

test('the music sounds are in tune with each other', () => {
  for (const [name, steps] of Object.entries(MUSIC_PITCH)) {
    const wanted = RATE / (146.8 * 2 ** (steps / 12));
    const [samples] = makeSound(name);
    // The shift at which the sound matches itself best is the length of 20 waves.
    const waves = 20;
    let top = -Infinity, length = 0;
    for (let shift = Math.floor(wanted * waves * 0.97); shift < wanted * waves * 1.03; shift++) {
      let sum = 0;
      for (let i = 4000; i < 14000; i++) sum += samples[i] * samples[i + shift];
      if (sum > top) { top = sum; length = shift; }
    }
    const cents = 1200 * Math.log2(wanted / (length / waves));
    assert.ok(Math.abs(cents) < 8, `${name} is ${cents.toFixed(1)} cents off`);
  }
});

test('one talk is enough: the arrow leads to every last thing, and never up the hot spring', () => {
  const land = createLand();
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const { giver, biome, thing } of allQuests().filter((q) => q.thing)) {
    const quests = allQuests(most); // four of everything
    const quest = quests.find((q) => q.giver === giver && q.biome === biome && q.thing === thing);
    const world = createWorld(land);
    const from = world.fighters.filter((f) => f.kind === 'villager')[giver];
    const f = createFighter('player', { x: from.x + 1, y: from.y + 0.1, z: from.z + 1, yaw: 0 }, 0);
    const alone = { fighters: [f], events: [], shots: [], balloon: null, land };
    talkTo(quest);
    f.quest = quest;
    let before = null, aside = 0, turn = 1.2;
    for (let t = 0; t < 300 * 60 && quest.state === 'active'; t++) {
      gather(quests, [f], land, random);
      const goal = goalOf(quests, f, world.fighters, land);
      f.hearts = 3;
      // Someone who follows the arrow, and goes round whatever stops them
      if (t % 60 === 0) {
        if (before && Math.hypot(before.x - f.x, before.z - f.z) < 1.5) { aside = 55; turn = -turn; }
        before = { x: f.x, z: f.z };
      }
      f.yaw = Math.atan2(f.x - goal.via.x, f.z - goal.via.z) + (aside-- > 0 ? turn : 0);
      assert.ok(Math.hypot(f.x - SPRING.x, f.z - SPRING.z) > SPRING.r || f.y > 20, 'blown away');
      step(alone, new Map([[f, { x: 0, y: -1 }]]), 1 / 60);
    }
    assert.equal(quest.state, 'ready', `${thing}: ${quest.done} of ${quest.need}, stuck at ${f.x.toFixed()} ${f.y.toFixed()} ${f.z.toFixed()}`);
  }
});

test('the arrow stays with the quest a hero took up', () => {
  const land = createLand();
  const quests = allQuests(most);
  const world = createWorld(land);
  const [near, far] = [quests.find((q) => q.biome === 'forest' && !q.thing), quests.find((q) => q.biome === 'volcano' && !q.thing)];
  talkTo(near);
  talkTo(far);
  const f = createFighter('player', { x: -110, y: land.height(-110, -30), z: -30, yaw: 0 }, 0);
  assert.equal(goalOf(quests, f, world.fighters, land).quest, near);
  f.quest = far;
  assert.equal(goalOf(quests, f, world.fighters, land).quest, far);
});

test('every hero gets onto the roofs with a drum, and can stand and walk there', () => {
  const land = createLand();
  const roofs = land.colliders.filter((c) => c.peak !== undefined && !c.under);
  assert.equal(roofs.length, 34, 'eight houses in the town, seven huts in the swamp, three in the snow and two at the farm, six burrows, the windmill and seven owl houses');
  for (const drum of land.drums.filter((d) => d.roof)) {
    const roof = roofs.reduce((a, b) => (Math.hypot(a.x - drum.x, a.z - drum.z) < Math.hypot(b.x - drum.x, b.z - drum.z) ? a : b));
    for (let hero = 0; hero < 4; hero++) {
      const yaw = Math.atan2(drum.x - roof.x, drum.z - roof.z);
      const f = createFighter('player', { x: drum.x, y: drum.y, z: drum.z, yaw }, hero);
      const world = { fighters: [f], events: [], shots: [], balloon: null, land };
      for (let t = 0; t < 300; t++) {
        const there = Math.hypot(f.x - roof.x, f.z - roof.z) < 0.6;
        step(world, new Map([[f, { x: 0, y: there ? 0 : -1 }]]), 1 / 60);
      }
      assert.ok(f.grounded && f.y > roof.top, `hero ${hero} at ${f.y.toFixed(1)}, roof from ${roof.top.toFixed(1)}`);
      assert.ok(Math.abs(f.y - roof.peak) < 0.6);
    }
  }
});

test('every hero can walk up into the well, stand in the water, and jump out again', () => {
  const land = createLand();
  const [water] = land.waters;
  for (let hero = 0; hero < 4; hero++) {
    const f = createFighter('player', { x: 0.1, y: 0, z: 5, yaw: 0 }, hero);
    const world = { fighters: [f], events: [], shots: [], balloon: null, land };
    const go = (input, seconds) => { for (let t = 0; t < seconds * 60; t++) step(world, new Map([[f, { x: 0, y: 0, ...input, jump: input.jump && t === 0 }]]), 1 / 60); };
    go({ y: -1 }, 1.5);
    assert.ok(f.wading && f.grounded && f.y < water.y - 0.3, `hero ${hero} at ${f.x.toFixed(2)}, ${f.y.toFixed(2)}, ${f.z.toFixed(2)}`);
    go({}, 1);
    assert.ok(f.wading && f.grounded);
    go({ y: -1 }, 1);
    assert.ok(f.wading, 'the rim holds');
    go({ y: -1, jump: true }, 1);
    assert.ok(!f.wading && f.z < -1.5 && f.y < 0.1, `hero ${hero} at ${f.x.toFixed(2)}, ${f.y.toFixed(2)}, ${f.z.toFixed(2)}`);
    assert.equal(world.events.filter((e) => e.type === 'splash').length, 2);
  }
});

test('a double jump is enough for a goblin roof, and nobody gets through its walls', () => {
  const land = createLand();
  const roof = land.colliders.find((c) => c.peak !== undefined);
  for (const jumps of [true, false]) {
    const f = createFighter('player', { x: roof.x, y: 0, z: roof.z - roof.r - 2, yaw: Math.PI }, 0);
    const world = { fighters: [f], events: [], shots: [], balloon: null, land };
    for (let t = 0; t < 200; t++) step(world, new Map([[f, { x: 0, y: Math.hypot(f.x - roof.x, f.z - roof.z) < 0.6 ? 0 : -1, jump: jumps && (t === 5 || t === 25) }]]), 1 / 60);
    assert.equal(f.y > roof.top, jumps);
    if (!jumps) assert.ok(Math.hypot(f.x - roof.x, f.z - roof.z) >= roof.r);
  }
});

test('the drum beside the castle throws heroes onto its roof', () => {
  const land = createLand();
  const drum = land.drums.find((d) => !d.roof && Math.hypot(d.x - KEEP.x, d.z - KEEP.z) < 20);
  for (let hero = 0; hero < 4; hero++) {
    const f = createFighter('player', { x: drum.x, y: drum.y, z: drum.z, yaw: Math.PI / 2 }, hero);
    const world = { fighters: [f], events: [], shots: [], balloon: null, land };
    for (let t = 0; t < 200; t++) step(world, new Map([[f, { x: 0, y: f.x > 5.5 ? -1 : 0 }]]), 1 / 60);
    assert.ok(f.grounded && Math.abs(f.y - KEEP.top) < 0.05, `hero ${hero} at ${f.x.toFixed(1)}, ${f.y.toFixed(1)}, ${f.z.toFixed(1)}`);
  }
});

test('heroes can walk up to the king, and up the stairs onto the wall', () => {
  const land = createLand();
  const world = { fighters: [createFighter('player', land.spawns[1], 0)], events: [], shots: [], balloon: null, land };
  const [f] = world.fighters;
  const go = (x, z) => {
    for (let t = 0; t < 900 && Math.hypot(x - f.x, z - f.z) > 0.6; t++) {
      f.yaw = Math.atan2(f.x - x, f.z - z);
      step(world, new Map([[f, { x: 0, y: -1 }]]), 1 / 60);
    }
    assert.ok(Math.hypot(x - f.x, z - f.z) <= 0.6, `stuck at ${f.x.toFixed(1)}, ${f.z.toFixed(1)}`);
  };
  go(3, 4); go(3, -14); go(0, -20); go(0, -27.4);
  assert.ok(f.y > 0.2 && land.solid(f.x, KEEP.bottom + 0.3, f.z, 0.1), 'under the roof of the hall');
  for (const stairs of land.props.filter((p) => p.kind === 'wallstairs')) {
    const a = Math.atan2(stairs.z, stairs.x), at = (s) => [stairs.x - Math.sin(a) * s, stairs.z + Math.cos(a) * s];
    const [x, z] = at(-6.3);
    Object.assign(f, { x, z, y: 0 });
    go(...at(4.2));
    assert.ok(Math.abs(f.y - WALL.top) < 0.3, `on the stairs at ${f.y}`);
    go(Math.cos(a + 0.12) * WALL.r, Math.sin(a + 0.12) * WALL.r);
    assert.ok(Math.abs(f.y - WALL.top) < 0.05, `on the wall at ${f.y}`);
  }
});

test('every trail from the shop shows up behind a hero', () => {
  const pen = new Proxy(() => {}, { get: () => pen, apply: () => pen, set: () => true }); // nothing is painted here
  globalThis.document = { createElement: () => ({ getContext: () => pen }) };
  const scene = new THREE.Scene(), effects = createEffects(scene, { height: () => 0 });
  for (const { id } of ITEMS.filter((i) => i.slot === 'trail')) {
    const shown = () => {
      const m = new THREE.Matrix4();
      return scene.children.filter((c) => c.isInstancedMesh).flatMap((c) => Array.from({ length: c.count }, (_, i) => { c.getMatrixAt(i, m); return Math.abs(m.determinant()) > 1e-9; })).filter(Boolean).length;
    };
    effects.leave(id, { x: 0, y: 0, z: 0, yaw: 0 });
    effects.update(0.1);
    assert.ok(shown() >= 2, id);
    for (let t = 0; t < 30; t++) effects.update(0.1);
    assert.equal(shown(), 0, id);
  }
});

test('a drum brings every hero up to the lower floor of the gnomes\' oak', () => {
  const land = createLand(), { x, z } = PLACES.treehouse, [deck] = OAK_FORT.decks;
  const drum = land.drums.find((d) => Math.hypot(d.x - x, d.z - z) < 12);
  for (let who = 0; who < 4; who++) {
    const out = Math.hypot(drum.x - x, drum.z - z) + 3, dx = (drum.x - x) / (out - 3), dz = (drum.z - z) / (out - 3);
    const f = createFighter('player', { x: x + dx * out, z: z + dz * out, y: land.height(x + dx * out, z + dz * out), yaw: Math.atan2(dx, dz) }, who);
    const world = { fighters: [f], events: [], shots: [], balloon: null, land };
    let up = false;
    for (let t = 0; t < 4 * 60 && !up; t++) {
      step(world, new Map([[f, { x: 0, y: -1 }]]), 1 / 60);
      up = f.grounded && Math.abs(f.y - land.height(x, z) - deck.up) < 0.1;
    }
    assert.ok(up, `hero ${who} at ${f.x.toFixed(1)} ${f.y.toFixed(1)} ${f.z.toFixed(1)}`);
  }
});

test('a ramp leads up to the kobolds on the plateau, and nobody has to jump', () => {
  const land = createLand(), trails = trailsOf(land), { redtop, canyon } = PLACES, goal = { x: redtop.x + 2, z: redtop.z + 3, y: 13 };
  const clan = land.villagers.filter((v) => v.folk === 'kobold' && Math.hypot(v.x - redtop.x, v.z - redtop.z) < 12);
  assert.equal(clan.length, 3);
  for (let who = 0; who < 4; who++) {
    const f = createFighter('player', { x: canyon.x, z: canyon.z, y: land.height(canyon.x, canyon.z), yaw: 0 }, who);
    const world = { fighters: [f], events: [], shots: [], balloon: null, land };
    for (let t = 0; t < 40 * 60 && Math.hypot(f.x - goal.x, f.z - goal.z) > 3; t++) {
      const via = trails.next(f, goal);
      f.yaw = Math.atan2(f.x - via.x, f.z - via.z);
      step(world, new Map([[f, { x: 0, y: -1 }]]), 1 / 60);
    }
    assert.ok(f.y > 12.5 && land.safe(f.x, f.y, f.z), `hero ${who} at ${f.x.toFixed()} ${f.y.toFixed()} ${f.z.toFixed()}`);
  }
});
