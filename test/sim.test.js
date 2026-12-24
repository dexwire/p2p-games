import test from 'node:test';
import assert from 'node:assert/strict';
import { createFighter, step, STATS, ARENA_HALF } from '../src/sim.js';
import { splitScreen } from '../src/layout.js';

const idle = { x: 0, y: 0, jump: false, attack: false, block: false };
const player = (x, z, yaw = 0) => createFighter('player', { x, z, yaw });

function run(fighters, inputs, seconds) {
  const map = new Map(fighters.map((f, i) => [f, { ...idle, ...inputs[i] }]));
  for (let t = 0; t < Math.round(seconds * 60); t++) {
    step({ fighters, events: [] }, map, 1 / 60);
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

test('the fence keeps players in', () => {
  const p = player(5, 13);
  run([p], [{ y: 1 }], 4);
  assert.ok(p.z < ARENA_HALF);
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
    const [r, p] = [rock(5, 11, Math.PI), player(5, 13)];
    run([r, p], [{}, { block }], 1.0);
    assert.equal(p.hearts, STATS.player.hearts - (block ? 0 : 1));
    assert.equal(r.stun > 0, block);
  }
});

test('blocking does not help against a slam from behind', () => {
  const [r, p] = [rock(5, 11, Math.PI), player(5, 13, Math.PI)];
  run([r, p], [{}, { block: true }], ONE_SLAM);
  assert.equal(p.hearts, STATS.player.hearts - 1);
});

test('the dome of the gnome also stops a slam from behind', () => {
  const [r, p] = [rock(5, 11, Math.PI), createFighter('player', { x: 5, z: 13, yaw: Math.PI }, 3)];
  run([r, p], [{}, { block: true }], ONE_SLAM);
  assert.equal(p.hearts, STATS.player.hearts);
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
  assert.ok(weak.down > 0);
  run([weak], [{}], STATS.rock.downTime);
  assert.equal(weak.hearts, STATS.rock.hearts);
});

test('screen splits side by side when wide, stacked when tall, quarters for 3 and 4', () => {
  assert.deepEqual(splitScreen(2, 100, 60)[1], { x: 50, y: 0, w: 50, h: 60 });
  assert.deepEqual(splitScreen(2, 60, 100)[1], { x: 0, y: 50, w: 60, h: 50 });
  assert.equal(splitScreen(3, 100, 60).length, 3);
  assert.deepEqual(splitScreen(4, 100, 60)[3], { x: 50, y: 30, w: 50, h: 30 });
});
