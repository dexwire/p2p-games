// Characters from the magic mirror in the castle: any body with any weapon, special move, colour and size.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PARTS, checked, likeHero, loadBuild, saveBuild, turned } from '../src/builds.js';
import { COMBOS, SCALES, STATS, changeHero, createFighter, createWorld, step, swingOf } from '../src/sim.js';
import { Land, createLand } from '../src/land.js';
import { createOwn } from '../src/own.js';
import { ROCK } from '../src/rockbody.js';

const [KOBOLD, OWL, GOBLIN, GNOME] = [0, 1, 2, 3];
const four = [KOBOLD, OWL, GOBLIN, GNOME];
const creatures = [...four, ROCK];
const field = new Land({ radius: 60 });
const make = (build, x = 0, z = 0) => createFighter('player', { x, z, yaw: 0 }, build.creature, build);

/** Presses one button once, and returns the names of everything that happened. */
function press(f, button, seconds, others = [], held = false) {
  const world = { fighters: [f, ...others], events: [], shots: [], land: field };
  const seen = [];
  for (let t = 0; t < seconds * 60; t++) {
    step(world, new Map([[f, { x: 0, y: 0, jump: false, attack: false, block: false, [button]: t === 0 || held }]]), 1 / 60);
    seen.push(...world.events.map((e) => e.type));
    world.events.length = 0;
  }
  return seen;
}

test('a character moves the way it was chosen, whatever its creature and special move are', () => {
  for (const creature of creatures) for (const move of four) for (const other of four) {
    const seen = press(make({ ...likeHero(other), creature, move }), 'jump', 1);
    assert.equal(seen[0], ['jump', 'jump', 'roll', 'hop'][move]);
    assert.ok(!seen.includes('spin') && !seen.includes('blaze'), 'a roll or hop never turns into the dash');
  }
  const flyer = make({ ...likeHero(GNOME), move: OWL });
  press(flyer, 'jump', 0.3);
  press(flyer, 'jump', 0.3);
  assert.ok(flyer.gliding, 'a gnome can fly');
});

test('the weapon and the special move work in anyone\'s hands', () => {
  const signs = [['dash', 'spin', 'blaze'], ['call', 'storm'], ['throw', 'boom'], ['charge', 'nova']];
  for (const creature of creatures) for (const weapon of four) for (const special of four) {
    const f = make({ creature, move: weapon, weapon, special, color: 1, size: 3 });
    assert.equal(swingOf(f), COMBOS[weapon][0]);
    assert.ok(press(f, 'attack', 0.8).includes(weapon < 2 ? 'swing' : 'shoot'));
    const rock = createFighter('rock', { x: 0, z: special === 2 ? -5 : -2.5, yaw: 0, calm: true });
    const seen = press(make({ creature, move: weapon, weapon, special, color: 1, size: 3 }), 'block', 1.6, [rock], special === 3);
    for (const sign of signs[special]) assert.ok(seen.includes(sign), `${creature} ${special}: ${sign} in ${seen}`);
    assert.ok(rock.hearts < STATS.rock.hearts);
  }
});

test('a character stays itself after falling, and turns back into a hero', () => {
  const build = { creature: OWL, move: GNOME, color: 3, weapon: GOBLIN, special: GNOME, size: 4 };
  const f = make(build);
  f.hearts = 0;
  f.down = 0.01;
  step({ fighters: [f], events: [], shots: [], land: field }, new Map(), 1 / 60);
  assert.ok(f.down === 0 && f.build === build && f.move === GNOME && f.weapon === GOBLIN && f.power === GNOME && f.scale === SCALES[4]);
  changeHero(f, KOBOLD, []);
  assert.ok(f.build === null && f.hero === KOBOLD && f.move === KOBOLD && f.weapon === KOBOLD && f.power === KOBOLD && f.scale === 1);
});

test('every choice can be reached, and only sound characters are read back', () => {
  for (const line of PARTS) {
    let build = likeHero(OWL);
    const seen = new Set();
    for (let i = 0; i < line.choices.length; i++) seen.add((build = turned(build, line, 1))[line.part]);
    assert.equal(seen.size, line.choices.length);
    assert.deepEqual(build, likeHero(OWL));
    assert.deepEqual(turned(turned(build, line, -1), line, 1), build);
    assert.equal(checked({ ...build, [line.part]: line.choices.length }), null);
    assert.equal(checked({ ...build, [line.part]: 'x' }), null);
  }
  const store = {};
  globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; } };
  assert.equal(loadBuild(2), null);
  saveBuild(2, likeHero(GNOME));
  saveBuild(0, likeHero(GOBLIN));
  assert.deepEqual([0, 1, 2, 3].map(loadBuild), [likeHero(GOBLIN), null, likeHero(GNOME), null]);
  const { move, ...old } = likeHero(OWL);
  assert.deepEqual(checked(old), likeHero(OWL), 'one from before movement was a choice still flies');
  store[Object.keys(store)[0]] = '{broken';
  assert.equal(loadBuild(0), null);
  delete globalThis.localStorage;
});

test('every body can be drawn with every way to move, weapon and special', () => {
  for (const creature of creatures) for (const other of four) for (const move of four) {
    const build = { creature, move, weapon: other, special: (other + 1) % 4, color: 1 + creature + other, size: other };
    const model = createOwn(build), f = make(build);
    const world = { fighters: [f], events: [], shots: [], land: field };
    for (let t = 0; t < 90; t++) {
      step(world, new Map([[f, { x: 0, y: -1, jump: t === 5 || t === 20, attack: t === 30, block: t === 60 }]]), 1 / 60);
      model.pose(f, 1 / 60, t / 60);
    }
    model.wear({ hat: 'crown', neck: 'scarf' });
    model.root.traverse((o) => assert.ok([...o.position, ...o.quaternion].every(Number.isFinite)));
  }
});

test('the mirror stands in the castle hall, and heroes can walk up to it from the gate of the castle', () => {
  const land = createLand(), { mirror } = land;
  const f = createFighter('player', { x: 0, z: -16, y: land.height(0, -16), yaw: 0 }, 0);
  const world = { ...createWorld(land), fighters: [f] };
  for (let t = 0; t < 6 * 60 && Math.hypot(f.x - mirror.x, f.z - mirror.z) > 0.4; t++) {
    const to = f.z > -22 ? { x: 0, z: -23.2 } : mirror;
    f.yaw = Math.atan2(f.x - to.x, f.z - to.z);
    step(world, new Map([[f, { x: 0, y: -1, jump: false, attack: false, block: false }]]), 1 / 60);
  }
  assert.ok(Math.hypot(f.x - mirror.x, f.z - mirror.z) <= 0.4 && Math.abs(f.y - mirror.y) < 0.05, `${f.x} ${f.y} ${f.z}`);
  assert.ok(land.safe(mirror.x, mirror.y, mirror.z));
});
