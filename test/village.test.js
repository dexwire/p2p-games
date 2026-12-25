import test from 'node:test';
import assert from 'node:assert/strict';
import { createLand } from '../src/land.js';
import { createWorld, createFighter, step } from '../src/sim.js';
import { createQuests, goalOf, payOf, stepQuests, talkTo, wordsOf } from '../src/quests.js';
import { ITEMS } from '../src/cosmetics.js';
import { choose } from '../src/wallet.js';
import { MUSIC_PITCH, RATE, SOUNDS, makeSound } from '../src/sounds.js';

const down = (biome) => ({ type: 'down', kind: biome ? 'rock' : 'player', fighter: { biome } });
const most = () => 0.99; // asks for three

test('a quest counts monsters of its own biome, then pays once', () => {
  const quests = createQuests(most);
  const quest = quests.find((q) => q.biome === 'snow');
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

test('every quest asks for one to three monsters, and says so in four emoji at most', () => {
  for (let i = 0; i < 200; i++) {
    for (const quest of createQuests()) {
      assert.ok(quest.need >= 1 && quest.need <= 3);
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
  const quests = createQuests(most);
  assert.equal(goalOf(quests, hero, world.fighters, land), null);
  for (const quest of quests) {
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

test('the shopkeeper stays at the stall', () => {
  const world = createWorld(createLand());
  const keeper = world.fighters.find((f) => f.spawn.stays);
  const { x, z } = keeper;
  for (let i = 0; i < 1200; i++) step(world, new Map(), 1 / 60);
  assert.ok(Math.hypot(keeper.x - x, keeper.z - z) < 1);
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
      if (['wind', 'coldwind', 'rumble', 'fire'].includes(name)) assert.ok(Math.abs(samples[0] - samples.at(-1)) < 0.15, `${name} has a seam`);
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
