import test from 'node:test';
import assert from 'node:assert/strict';
import { createFighter, step, TUNING, ARENA_HALF } from '../src/sim.js';
import { splitScreen } from '../src/layout.js';

const idle = { x: 0, y: 0, jump: false, attack: false, block: false };
const player = (x, z, yaw = 0) => createFighter('player', { x, z, yaw });

function run(fighters, inputs, seconds) {
  const map = new Map(fighters.map((f, i) => [f, { ...idle, ...inputs[i] }]));
  for (let t = 0; t < Math.round(seconds * 60); t++) {
    step({ fighters }, map, 1 / 60);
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

test('attack takes one heart per swing and pushes the target away', () => {
  const [a, b] = [player(5, 13), player(5, 11.5)];
  run([a, b], [{ attack: true }], 0.5);
  assert.equal(b.hearts, TUNING.maxHearts - 1);
  assert.ok(b.z < 10.5);
});

test('attack misses what is behind', () => {
  const [a, b] = [player(5, 11.5), player(5, 13)];
  run([a, b], [{ attack: true }], 0.5);
  assert.equal(b.hearts, TUNING.maxHearts);
});

test('block stops hits from the front, not from behind', () => {
  const a = player(5, 13);
  const front = player(5, 11.5, Math.PI);
  run([a, front], [{ attack: true }, { block: true }], 0.5);
  assert.equal(front.hearts, TUNING.maxHearts);
  assert.ok(a.z > 13.5);

  const c = player(5, 13);
  const back = player(5, 11.5, 0);
  run([c, back], [{ attack: true }, { block: true }], 0.5);
  assert.equal(back.hearts, TUNING.maxHearts - 1);
});

test('losing every heart knocks a player down, then they come back', () => {
  const [a, b] = [player(5, 13), player(5, 11.5)];
  b.hearts = 1;
  run([a, b], [{ attack: true }], 0.5);
  assert.ok(b.down > 0);
  run([a, b], [{}], 1.5);
  assert.equal(b.hearts, TUNING.maxHearts);
  assert.equal(b.z, 11.5);
});

test('the bonker hits a player who stands close, and block stops it', () => {
  for (const block of [false, true]) {
    const bonker = createFighter('bonker', { x: 5, z: 11, yaw: Math.PI });
    const p = player(5, 13);
    run([bonker, p], [{}, { block }], 2.6);
    assert.equal(p.hearts, TUNING.maxHearts - (block ? 0 : 1));
  }
});

test('screen splits side by side when wide, stacked when tall, quarters for 3 and 4', () => {
  assert.deepEqual(splitScreen(2, 100, 60)[1], { x: 50, y: 0, w: 50, h: 60 });
  assert.deepEqual(splitScreen(2, 60, 100)[1], { x: 0, y: 50, w: 60, h: 50 });
  assert.equal(splitScreen(3, 100, 60).length, 3);
  assert.deepEqual(splitScreen(4, 100, 60)[3], { x: 50, y: 30, w: 50, h: 30 });
});
