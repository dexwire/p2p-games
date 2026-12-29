import test from 'node:test';
import assert from 'node:assert/strict';
import { trailsOf } from '../src/trail.js';
import { changeHero, BOMB, COMBOS, DASH, FIRE, NOVA, SPIN, STORM, createFighter, createWorld, edgeOf, step, STATS, TUNING } from '../src/sim.js';
import { createLand, Land, PATHS } from '../src/land.js';
import { splitScreen } from '../src/layout.js';
import { createRockMonster } from '../src/rockmonster.js';

const idle = { x: 0, y: 0, jump: false, attack: false, block: false };
const [BLINX, SLEDGE, GIMPERS, MUDDLETOP] = [0, 1, 2, 3];
const player = (x, z, yaw = 0, hero = BLINX) => createFighter('player', { x, z, yaw }, hero);

// A small flat field with two steps in the middle and a turned wall.
const field = new Land({ colliders: [
  { x: 0, z: 0, w: 5, d: 5, top: 1 },
  { x: 0, z: 0, w: 2.4, d: 2.4, top: 2 },
  { x: -10, z: 8, w: 6, d: 1.5, yaw: Math.PI / 4, top: 1.4 },
] });
const real = createLand();

function run(fighters, inputs, seconds, land = field) {
  const map = new Map(fighters.map((f, i) => [f, { ...idle, ...inputs[i] }]));
  const world = { fighters, events: [], shots: [], land };
  for (let t = 0; t < Math.round(seconds * 60); t++) {
    step(world, map, 1 / 60);
    for (const [f, s] of map) map.set(f, { ...s, jump: false, attack: false });
  }
}

test('stick up walks forward, stick down walks backward without turning round', () => {
  const p = player(5, 13);
  run([p], [{ y: -1 }], 0.5);
  assert.ok(p.z < 10 && p.yaw === 0);
  const z = p.z;
  run([p], [{ y: 1 }], 0.5);
  assert.ok(p.z > z + 1.5 && p.yaw === 0);
});

test('stick right turns right without moving', () => {
  const p = player(5, 13);
  run([p], [{ x: 1 }], 0.25);
  assert.ok(p.yaw < -0.5);
  assert.equal(p.x, 5);
  run([p], [{ y: -1 }], 0.25);
  assert.ok(p.x > 5);
});

test('jump leaves the ground and lands again', () => {
  const p = player(5, 13);
  run([p], [{ jump: true }], 0.3);
  assert.ok(p.y > 1.3);
  run([p], [{}], 1);
  assert.equal(p.y, 0);
  assert.ok(p.grounded);
});

test('a second jump in the air goes higher, a third does nothing', () => {
  const height = (jumps) => {
    const p = player(5, 13);
    let top = 0;
    for (let frame = 0; frame < 120; frame++) {
      const jump = frame % 18 === 0 && frame / 18 < jumps;
      run([p], [{ jump }], 1 / 60);
      top = Math.max(top, p.y);
    }
    return top;
  };
  assert.ok(height(2) > height(1) + 1);
  assert.ok(Math.abs(height(3) - height(2)) < 0.01);
});

test('blocks stop a walk, and a jump gets on top', () => {
  const p = player(0, 5);
  run([p], [{ y: -1 }], 1);
  assert.ok(p.z >= 2.99 && p.y === 0);
  run([p], [{ y: -1, jump: true }], 0.8);
  assert.equal(p.y, 1);
});

test('the edge of the world keeps players in', () => {
  const p = player(0, 13);
  run([p], [{ y: 1 }], 4);
  assert.ok(p.z <= field.radius);
});

const rock = (x, z, yaw = 0) => createFighter('rock', { x, z, yaw });
// Long enough for one slam, too short for a second.
const ONE_SLAM = 1.6;

test('attack takes one heart from a rock monster per swing', () => {
  const [p, r] = [player(5, 13), rock(5, 11)];
  run([p, r], [{ attack: true }], 0.4);
  assert.equal(r.hearts, STATS.rock.hearts - 1);
});

test('attack misses what is behind', () => {
  const [p, r] = [player(5, 11), rock(5, 13)];
  run([p, r], [{ attack: true }], 0.4);
  assert.equal(r.hearts, STATS.rock.hearts);
});

test('players cannot hurt each other', () => {
  const [a, b] = [player(5, 13), player(5, 11.5)];
  run([a, b], [{ attack: true }], 0.5);
  assert.equal(b.hearts, STATS.player.hearts);
});

test('a slam costs a heart; blocking it saves the heart and dazes the monster', () => {
  for (const block of [false, true]) {
    const [r, p] = [rock(5, 11, Math.PI), player(5, 13, 0, MUDDLETOP)];
    run([r, p], [{}, { block }], 1.0);
    assert.equal(p.hearts, STATS.player.hearts - (block ? 0 : 1));
    assert.equal(r.stun > 0, block);
  }
});

test('the dome of the gnome also stops a slam from behind', () => {
  const [r, p] = [rock(5, 11, Math.PI), player(5, 13, Math.PI, MUDDLETOP)];
  run([r, p], [{}, { block: true }], ONE_SLAM);
  assert.equal(p.hearts, STATS.player.hearts);
});

test('blocking draws only the closest monster, away from a nearer player', () => {
  const [near, far] = [rock(0, 6), rock(0, -6)];
  const [friend, blocker] = [player(3, 6), player(-6, 7, 0, MUDDLETOP)];
  run([near, far, friend, blocker], [{}, {}, {}, {}], 0.1);
  assert.equal(near.taunter, null);
  run([near, far, friend, blocker], [{}, {}, {}, { block: true }], 0.5);
  assert.equal(near.taunter, blocker);
  assert.equal(far.taunter, null);
  const before = near.x;
  run([near, far, friend, blocker], [{}, {}, {}, { block: true }], 1);
  assert.ok(near.x < before - 0.5);
  // It loses interest a while after the block ends.
  run([near, far, friend, blocker], [{}, {}, {}, {}], TUNING.tauntTime + 0.1);
  assert.equal(near.taunter, null);
});

test('the latest block wins, and a fallen monster passes the pull to the next', () => {
  const [a, b] = [rock(0, 6), rock(0, -8)];
  const [p, q] = [player(-6, 7, 0, MUDDLETOP), player(6, 7, 0, MUDDLETOP)];
  run([a, b, p, q], [{}, {}, { block: true }, {}], 0.2);
  run([a, b, p, q], [{}, {}, { block: true }, { block: true }], 0.2);
  assert.equal(a.taunter, q);
  a.down = 60;
  run([a, b, p, q], [{}, {}, {}, { block: true }], 0.1);
  assert.equal(b.taunter, null); // out of range
  b.z = 0;
  run([a, b, p, q], [{}, {}, {}, { block: true }], 0.1);
  assert.equal(b.taunter, q);
});

test('rock monsters come after a player nearby, and go home when nobody is near', () => {
  const [r, p] = [rock(5, 6, Math.PI), player(5, 13)];
  run([r, p], [{}], 1);
  assert.ok(r.z > 7.5);
  run([r], [{}], 5);
  assert.ok(Math.hypot(r.x - 5, r.z - 6) < 0.8);
});

test('anyone who loses every heart goes down, then comes back', () => {
  const [r, p] = [rock(5, 11, Math.PI), player(5, 13)];
  p.hearts = 1;
  run([r, p], [{}], 1.2);
  assert.ok(p.down > 0);
  run([p], [{}], STATS.player.downTime);
  assert.equal(p.hearts, STATS.player.hearts);

  const [hero, weak] = [player(5, 13), rock(5, 11)];
  weak.hearts = 1;
  run([hero, weak], [{ attack: true }], 0.3);
  assert.ok(weak.down > 55);
  run([hero, weak], [{}], STATS.rock.downTime + 5);
  assert.ok(weak.down > 0, 'waits while a hero stands next to it');
  run([weak], [{}], 2);
  assert.equal(weak.hearts, STATS.rock.hearts);
});

test('screen splits side by side when wide, stacked when tall, quarters for 3 and 4', () => {
  assert.deepEqual(splitScreen(2, 100, 60)[1], { x: 50, y: 0, w: 50, h: 60 });
  assert.deepEqual(splitScreen(2, 60, 100)[1], { x: 0, y: 50, w: 60, h: 50 });
  assert.equal(splitScreen(3, 100, 60).length, 3);
  assert.deepEqual(splitScreen(4, 100, 60)[3], { x: 50, y: 30, w: 50, h: 30 });
});

test('every hero has a three-part combo that ends in a stronger finisher', () => {
  for (let hero = 0; hero < 4; hero++) {
    const p = player(5, 13, 0, hero);
    const seen = [];
    const hits = [];
    const target = rock(p.x, p.z - 1.9);
    target.hearts = 100;
    const world = { fighters: [p, target], events: [], shots: [], land: field };
    for (let i = 0; i < 170; i++) {
      // Tapping quickly is enough. The target is put back in front each time.
      Object.assign(target, { x: p.x, z: p.z - 1.9, stun: 9, safe: 0 });
      const before = target.hearts;
      step(world, new Map([[p, { ...idle, attack: i % 8 === 0 }]]), 1 / 60);
      if (seen.at(-1) !== p.combo) seen.push(p.combo);
      if (seen.length <= 3) hits[p.combo] = (hits[p.combo] ?? 0) + before - target.hearts;
    }
    assert.deepEqual(seen.slice(0, 3), [0, 1, 2]);
    assert.deepEqual(hits, COMBOS[hero].map((swing) => swing.hurts * (swing.fan?.length ?? 1)));
  }
});

test('a blow stops both sides for a moment, and the last one longest', () => {
  const p = player(5, 13, 0, SLEDGE);
  const target = rock(p.x, p.z - 1.9);
  target.hearts = 100;
  const world = { fighters: [p, target], events: [], shots: [], land: field };
  const longest = [0, 0, 0];
  for (let i = 0; i < 170; i++) {
    Object.assign(target, { x: p.x, z: p.z - 1.9, stun: 9, safe: 0 });
    step(world, new Map([[p, { ...idle, attack: i % 8 === 0 }]]), 1 / 60);
    if (target.freeze > 0) assert.ok(p.freeze > 0);
    longest[p.combo] = Math.max(longest[p.combo], p.freeze);
  }
  assert.ok(longest[0] > 0 && longest[2] > longest[0]);
  for (let i = 0; i < 90; i++) step(world, new Map(), 1 / 60);
  assert.equal(p.freeze, 0);
  assert.equal(target.freeze, 0);
});

test('close attacks turn towards a monster ahead and step up to it, but not to one behind', () => {
  for (const hero of [BLINX, SLEDGE]) {
    const [p, r] = [player(5, 13, 0, hero), rock(6.3, 9.8)];
    r.stun = 9;
    run([p, r], [{ attack: true }], 0.6);
    assert.ok(p.yaw < -0.1, 'turned right');
    assert.equal(r.hearts, STATS.rock.hearts - 1);

    const [q, behind] = [player(5, 13, 0, hero), rock(5, 16.5)];
    behind.stun = 9;
    run([q, behind], [{ attack: true }], 0.6);
    assert.equal(q.yaw, 0);
    assert.equal(behind.hearts, STATS.rock.hearts);
  }
});

test('slingshot and magic balls find a monster ahead, and the monster comes for the shooter', () => {
  for (const hero of [GIMPERS, MUDDLETOP]) {
    // Well off to the side, and out of its sight.
    const [p, r] = [player(8, 9, 0, hero), rock(13, -2)];
    run([p, r], [{ attack: true }], 1.4);
    assert.equal(r.hearts, STATS.rock.hearts - 1);
    assert.equal(r.taunter, p);
  }
});

test('shots ignore monsters behind the hero and never hurt friends', () => {
  const [p, r, friend] = [player(9, 0, 0, GIMPERS), rock(9, 10), player(9, -3)];
  run([p, r, friend], [{ attack: true }], 1.4);
  assert.equal(r.hearts, STATS.rock.hearts);
  assert.equal(friend.hearts, STATS.player.hearts);
});

test('Sledge calls lightning that strikes monsters all around him and dazes them, once per rest', () => {
  const p = player(5, 13, 0, SLEDGE);
  const near = [rock(5, 9.5), rock(8.2, 14.5), rock(3, 16)], far = rock(5, 4);
  const all = [p, ...near, far];
  for (const r of near) r.stun = 0.1;
  run(all, [{ block: true }], 0.45);
  assert.equal(p.blocking, false);
  for (const r of near) assert.ok(r.hearts === STATS.rock.hearts - STORM.hurts && r.stun > 0.5);
  assert.equal(far.hearts, STATS.rock.hearts);
  run(all, [{}], 0.1);
  run(all, [{ block: true }], 0.6);
  assert.equal(near[0].hearts, STATS.rock.hearts - STORM.hurts, 'has to rest first');
});

test('in the air, the lightning strikes the ground below Sledge', () => {
  const [p, r] = [player(5, 13, 0, SLEDGE), rock(5, 13)];
  Object.assign(p, { y: 9, grounded: false, gliding: true });
  const world = { fighters: [p, r], events: [], shots: [], land: field };
  r.stun = 9;
  for (let i = 0; i < 25; i++) step(world, new Map([[p, { ...idle, block: true }]]), 1 / 60);
  const storm = world.events.find((e) => e.type === 'storm');
  assert.ok(storm.high && Math.abs(storm.y - field.height(p.x, p.z)) < 0.01 && storm.from > 7);
  assert.equal(r.hearts, STATS.rock.hearts - STORM.hurts);
  assert.ok(p.gliding && p.y > 7, 'still in the air');
});

test('changing hero in the middle of a throw does not set off the other one', () => {
  const p = player(5, 13, 0, GIMPERS);
  const world = { fighters: [p], events: [], shots: [], land: field };
  for (let i = 0; i < 4; i++) step(world, new Map([[p, { ...idle, block: true }]]), 1 / 60);
  changeHero(p, SLEDGE, world.events);
  for (let i = 0; i < 60; i++) step(world, new Map(), 1 / 60);
  assert.ok(!world.events.some((e) => e.type === 'storm' || e.type === 'throw'));
});

test('a bomb flies in an arc and hurts every monster near the blast', () => {
  const [p, a, b, far] = [player(9, 9, 0, GIMPERS), rock(9, 0), rock(11.5, 0), rock(9, -9)];
  run([p, a, b, far], [{ block: true }], BOMB.flight + 0.3);
  assert.deepEqual([a, b, far].map((r) => r.hearts), [2, 2, 6]);
  // Holding the button does not throw another.
  assert.equal(p.hearts, STATS.player.hearts);
});

test('Gimpers rolls where the stick points, and nothing hurts him on the way', () => {
  const p = player(9, 9, 0, GIMPERS);
  run([p], [{ jump: true }], 0.5);
  assert.ok(p.z < 5 && p.y === 0 && p.yaw === 0);
  const back = player(9, 0, 0, GIMPERS);
  run([back], [{ jump: true, y: 1 }], 0.4);
  assert.ok(back.z > 5);
});

test('Muddletop hops as far as a roll goes, low and a little slower', () => {
  const track = (hero, input = {}) => {
    const p = player(9, 9, 0, hero), way = [];
    for (let t = 0; t < 60; t++) {
      run([p], [t ? {} : { jump: true, ...input }], 1 / 60);
      way.push({ far: Math.abs(p.z - 9), up: p.y });
    }
    const far = way.at(-1).far;
    return { far, top: Math.max(...way.map((w) => w.up)), time: way.findIndex((w) => w.far > far - 0.01) / 60, p };
  };
  const [roll, hop] = [track(GIMPERS), track(MUDDLETOP)];
  assert.ok(Math.abs(roll.far - hop.far) < 0.3, `${roll.far} ${hop.far}`);
  assert.ok(hop.time > roll.time + 0.03 && hop.time < roll.time * 1.35, `${roll.time} ${hop.time}`);
  assert.ok(roll.top === 0 && hop.top > 0.4 && hop.top < 0.9, `${hop.top}`);
  assert.ok(hop.p.grounded && hop.p.yaw === 0);
});

test('Muddletop hops up and down a hill in one clean jump, without scraping over the ground', () => {
  for (const slope of [-1, -0.5, 0.3, 0.6, 1]) {
    const hill = new Land({ height: (x, z) => -z * slope });
    const p = player(0, 0, 0, MUDDLETOP), up = [];
    for (let t = 0; t < 60; t++) {
      run([p], [t ? {} : { jump: true }], 1 / 60, hill);
      up.push(p.y - hill.height(p.x, p.z));
    }
    const landed = up.findIndex((h, t) => t > 2 && h < 0.01);
    assert.ok(landed >= 26 && landed < 55, `${slope}: lands after ${landed} steps`);
    assert.ok(Math.max(...up) > 0.45 && Math.max(...up) < 2.6, `${slope}: ${Math.max(...up)}`);
    assert.ok(p.z < -3.2, `${slope}: ${p.z}`);
  }
});

test('nothing hurts a hero in a roll or a hop', () => {
  for (const hero of [GIMPERS, MUDDLETOP]) {
    const [r, p] = [rock(9, 7, Math.PI), player(9, 9, 0, hero)];
    r.attackTime = STATS.rock.windup - 0.05; // about to land
    run([r, p], [{}, { jump: true }], 0.3);
    assert.equal(p.hearts, STATS.player.hearts);
  }
});

test('Blinx stops at the monster he dashes into, cuts it once and whirls', () => {
  const [p, r] = [player(9, 9), rock(9, 5)];
  r.stun = 9;
  const world = { fighters: [p, r], events: [], shots: [], land: field };
  for (let t = 0; t < 12; t++) step(world, new Map([[p, { ...idle, block: true }]]), 1 / 60);
  assert.ok(p.dash === 0 && p.spin > 0, 'whirls long before the dash would be over');
  assert.ok(p.z > 6.5 && p.z < 7.5, `in front of it: ${p.z}`);
  assert.equal(r.hearts, STATS.rock.hearts - DASH.hurts);
  for (let t = 0; t < 180; t++) step(world, new Map(), 1 / 60);
  assert.equal(r.hearts, STATS.rock.hearts - DASH.hurts - SPIN.hurts - FIRE.times);
  assert.equal(world.events.filter((e) => e.type === 'spin').length, 1);
});

test('a monster behind Blinx does not stop his dash', () => {
  const [p, r] = [player(9, 9), rock(9, 10.3)];
  r.stun = 9;
  run([p, r], [{ block: true }], DASH.time);
  assert.ok(p.z < 5);
  assert.equal(r.hearts, STATS.rock.hearts - DASH.hurts);
  assert.equal(p.hearts, STATS.player.hearts);
});

test('the dash ends in a whirl that sets everyone around on fire, and the fire goes out again', () => {
  const p = player(9, 9), friend = player(10, 2);
  const near = [rock(6.4, 1.5), rock(11.6, 1.5)], far = rock(9, -9);
  const all = [p, ...near, far, friend];
  for (const r of near) r.stun = 9;
  run(all, [{ block: true }], DASH.time + SPIN.strike + 0.05);
  for (const r of near) assert.ok(r.hearts === STATS.rock.hearts - SPIN.hurts && r.fire);
  run(all, [{}], FIRE.every * FIRE.times + 1);
  for (const r of near) assert.ok(r.hearts === STATS.rock.hearts - SPIN.hurts - FIRE.times && !r.fire);
  assert.deepEqual([far.hearts, friend.hearts], [STATS.rock.hearts, STATS.player.hearts]);
});

test('fire can finish off a monster, once', () => {
  const [p, r] = [player(9, 9), rock(9, 0)];
  Object.assign(r, { hearts: 1, stun: 9, fire: { by: p, times: 2, next: 0.1 } });
  const world = { fighters: [p, r], events: [], shots: [], land: field };
  for (let i = 0; i < 180; i++) step(world, new Map(), 1 / 60);
  assert.ok(r.down > 0 && !r.fire);
  assert.equal(world.events.filter((e) => e.type === 'down').length, 1);
});

test('holding the dome sets off a blast around Muddletop, letting go starts over', () => {
  const p = player(5, 13, 0, MUDDLETOP);
  const near = [rock(5, 9.5), rock(8.2, 14.5)], far = rock(5, 4), friend = player(4, 13);
  const all = [p, ...near, far, friend];
  for (const r of [...near, far]) r.stun = 99;
  run(all, [{ block: true }], NOVA.hold - 0.1);
  run(all, [{}], 0.1);
  run(all, [{ block: true }], NOVA.hold - 0.1);
  assert.equal(near[0].hearts, STATS.rock.hearts);
  run(all, [{ block: true }], 0.2);
  for (const r of near) assert.equal(r.hearts, STATS.rock.hearts - NOVA.hurts);
  assert.deepEqual([far.hearts, friend.hearts, p.blocking], [STATS.rock.hearts, STATS.player.hearts, false]);
  run(all, [{ block: true }], NOVA.gone - 0.3);
  assert.equal(p.blocking, false, 'the dome is gone for a while');
  run(all, [{ block: true }], 0.3);
  assert.equal(p.blocking, true, 'and comes back while the button is held');
  run(all, [{}], 0.1);
  run(all, [{ block: true }], NOVA.hold - 0.1);
  assert.equal(near[0].hearts, STATS.rock.hearts - NOVA.hurts, 'letting go starts over');
  Object.assign(near[0], { x: 5, z: 10 }); // it was pushed away
  run(all, [{ block: true }], 0.2);
  assert.ok(near[0].down > 0);
});

test('Sledge flies high on the second jump and comes down slowly; a third press folds the wings', () => {
  const fly = (fold) => {
    const p = player(9, 9, 0, SLEDGE);
    run([p], [{ jump: true }], 0.3);
    run([p], [{ jump: true }], 0.7);
    const top = p.y;
    if (fold) run([p], [{ jump: true }], 0.1);
    let seconds = 0;
    for (; !p.grounded && seconds < 10; seconds += 0.1) run([p], [{}], 0.1);
    return { top, seconds };
  };
  assert.ok(fly(false).top > 5);
  assert.ok(fly(false).seconds > 2);
  assert.ok(fly(true).seconds < 1);
});

test('a finisher cut short by a hit or a dash never leads to a fourth swing', () => {
  for (let hero = 0; hero < 4; hero++) {
    for (const cut of [(p) => { p.attackTime = -1; p.stun = 0.3; }, (p) => { p.attackTime = -1; }]) {
      const p = player(9, 0, 0, hero);
      const world = { fighters: [p], events: [], shots: [], land: field };
      const press = () => step(world, new Map([[p, { ...idle, attack: true }]]), 1 / 60);
      for (let i = 0; i < 200 && p.combo < 2; i++) press();
      assert.equal(p.combo, 2);
      cut(p);
      for (let i = 0; i < 40; i++) press();
      assert.ok(COMBOS[hero][p.combo]);
    }
  }
});

test('a minute of random play with every hero among the monsters breaks nothing', () => {
  let seed = 7;
  const chance = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32;
  const world = createWorld(real);
  const heroes = [0, 1, 2, 3].map((hero) => {
    const m = real.monsters[hero * 3];
    return createFighter('player', { x: m.x + 2, z: m.z, y: real.height(m.x + 2, m.z), yaw: 0 }, hero);
  });
  world.fighters.push(...heroes);
  const stick = heroes.map(() => ({ x: 0, y: 0, block: false }));
  for (let frame = 0; frame < 3600; frame++) {
    step(world, new Map(heroes.map((f, i) => {
      if (chance() < 0.04) stick[i] = { x: chance() * 2 - 1, y: chance() * 2 - 1.4, block: chance() < 0.3 };
      if (chance() < 0.004) changeHero(f, Math.floor(chance() * 4), world.events);
      return [f, { ...stick[i], jump: chance() < 0.05, attack: chance() < 0.15 }];
    })), 1 / 60);
    world.events.length = 0;
    for (const f of world.fighters) {
      assert.ok([f.x, f.y, f.z, f.yaw, f.vy, f.pushX, f.pushZ].every(Number.isFinite));
      assert.ok(f.kind !== 'player' || COMBOS[f.hero][f.combo]);
      assert.ok(f.y > real.floorAt(f.x, f.y, f.z) - 0.03);
    }
  }
});

test('waiting too long starts the combo again', () => {
  const p = player(5, 13);
  run([p], [{ attack: true }], 1.2);
  run([p], [{ attack: true }], 0.1);
  assert.equal(p.combo, 0);
});

test('changing hero keeps the place and hearts, and only the gnome has the dome', () => {
  const p = player(5, 13);
  p.hearts = 2;
  changeHero(p, 3, []);
  assert.deepEqual([p.hero, p.hearts, p.x], [3, 2, 5]);
  changeHero(p, 0, []);
});

test('a turned box pushes out along its own sides', () => {
  const wall = { x: 0, z: 0, w: 4, d: 1, yaw: Math.PI / 2 };
  assert.ok(Math.abs(edgeOf(wall, 0, 3).dist - 1) < 1e-9);
  const side = edgeOf(wall, 1.5, 0);
  assert.ok(Math.abs(side.dist - 1) < 1e-9 && Math.abs(side.x - 1) < 1e-9);
});

test('every path can be walked from the village to its end', () => {
  for (const path of PATHS) {
    const [x, z] = path[0];
    const p = createFighter('player', { x, z, y: real.height(x, z), yaw: 0 });
    let seconds = 0;
    for (const [gx, gz] of path.slice(1)) {
      while (Math.hypot(gx - p.x, gz - p.z) > 1.5 && seconds < 60) {
        p.yaw = Math.atan2(p.x - gx, p.z - gz);
        run([p], [{ y: -1 }], 0.1, real);
        seconds += 0.1;
      }
    }
    assert.ok(seconds < 60, `stuck at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`);
    assert.equal(p.hearts, STATS.player.hearts);
  }
});

test('there is a way up to every monster and every camp on the hills', () => {
  const trails = trailsOf(real);
  for (const { biome, x, z, under } of real.monsters) assert.ok(under || trails.leadsTo(x, z), `${biome} at ${x}, ${z}`);
  for (const { x, z, under } of real.camps) assert.ok(under || [[3, 0], [-3, 0], [0, 3], [0, -3]].some(([dx, dz]) => trails.leadsTo(x + dx, z + dz)), `camp at ${x}, ${z}`);
});

test('walking downhill keeps the feet on the ground', () => {
  const p = createFighter('player', { x: 25, z: 96, y: real.height(25, 96), yaw: 0 });
  for (let i = 0; i < 90; i++) {
    run([p], [{ y: -1 }], 1 / 60, real);
    if (i > 5) assert.ok(p.grounded);
  }
});

test('lava burns, throws the player out, and leaves them on solid ground', () => {
  const pool = real.pools[1];
  const x = pool.x + pool.r - 0.6;
  const p = createFighter('player', { x, z: pool.z, y: real.height(x, pool.z), yaw: 0 });
  run([p], [{}], 2, real);
  assert.ok(p.hearts < STATS.player.hearts && p.hearts > 0);
  assert.equal(real.lava(p.x, p.y, p.z), null);
});

test('nobody starts inside something', () => {
  const world = createWorld(real);
  const everyone = [...world.fighters, ...real.spawns.map((s) => createFighter('player', s))];
  for (const f of everyone) {
    for (const c of real.near(f.x, f.z, real.under(f.x, f.y, f.z))) assert.ok(f.y >= c.top - 0.3 || f.y + f.stats.height <= c.bottom || edgeOf(c, f.x, f.z).dist > f.stats.radius, `${f.kind} at ${f.x}, ${f.z}`);
    assert.equal(real.lava(f.x, f.y, f.z), null);
  }
});

test('monsters leave a hero in the village alone and cannot walk in', () => {
  const { r } = real.village;
  const monster = createFighter('rock', { x: r + 3, z: 0, yaw: Math.PI / 2, biome: 'forest' });
  const p = player(r - 2, 0, 0, MUDDLETOP);
  run([monster, p], [{}, { block: true }], 6, real);
  assert.ok(Math.hypot(monster.x, monster.z) >= r + 1);
  assert.equal(p.hearts, STATS.player.hearts);
});

test('a normal hit takes one heart, the later attacks and the specials take more', () => {
  for (let hero = 0; hero < 4; hero++) {
    const hearts = (input, combo) => {
      const p = player(9, 9, 0, hero), r = Object.assign(rock(9, hero < 2 ? 6.7 : 4.5), { hearts: 20, stun: 99 });
      if (hero === MUDDLETOP && input.block) r.z = 6.7;
      if (combo) Object.assign(p, { combo: combo - 1, comboTime: 1 });
      const world = { fighters: [p, r], events: [], shots: [], land: field };
      for (let t = 0; t < 180; t++) step(world, new Map([[p, { ...idle, attack: Boolean(input.attack) && t === 0, block: Boolean(input.block) && t < 70 }]]), 1 / 60);
      return 20 - r.hearts;
    };
    assert.deepEqual([hearts({ attack: true }), hearts({ attack: true }, 1), hearts({ attack: true }, 2), hearts({ block: true })], [1, [2, 2, 1, 2][hero], [3, 3, 3, 4][hero], [5, 4, 4, 3][hero]], `hero ${hero}`);
  }
});

test('a beaten monster falls into a heap and then lies still', () => {
  for (let hero = 0; hero < 4; hero++) {
    const p = player(9, 9, 0, hero), r = Object.assign(rock(9, 6.8), { hearts: 1, stun: 9 });
    const model = createRockMonster(1, 'forest');
    const world = { fighters: [p, r], events: [], shots: [], land: field };
    const looks = [];
    for (let t = 0; t < 400; t++) {
      step(world, new Map([[p, { ...idle, attack: hero % 2 === 0 && t === 0, block: hero % 2 === 1 && t < 70 }]]), 1 / 60);
      model.pose(r, 1 / 60, t / 60);
      model.root.updateMatrixWorld(true);
      const now = [];
      model.root.traverse((o) => { if (o.visible) now.push(...o.matrixWorld.elements); });
      looks.push(now);
    }
    assert.ok(r.down > 0);
    const moved = Math.max(...looks.slice(200).flatMap((look) => look.map((v, i) => Math.abs(v - looks.at(-1)[i]))));
    assert.ok(moved < 0.002, `beaten by hero ${hero}, still moves by ${moved}`);
  }
});

test('a way that takes long to find is looked for bit by bit, and ends up the same', () => {
  const [hurried, patient] = [createLand(), createLand()].map(trailsOf);
  const hero = { x: 0, z: 8 }, goal = { x: -143, z: 84 };
  const way = patient.next(hero, goal);
  let via, calls = 0;
  do {
    hurried.hurry(performance.now()); // no time at all, but it gets a little further each time
    via = hurried.next(hero, goal);
    calls++;
  } while (via === goal && calls < 5000);
  assert.ok(calls > 5, `${calls} calls`);
  assert.deepEqual(via, way);
});
