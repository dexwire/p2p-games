import test from 'node:test';
import assert from 'node:assert/strict';
import { changeHero, COMBOS, createFighter, createWorld, edgeOf, step, STATS, TUNING } from '../src/sim.js';
import { createLand, Land, PATHS } from '../src/land.js';
import { splitScreen } from '../src/layout.js';

const idle = { x: 0, y: 0, jump: false, attack: false, block: false };
const player = (x, z, yaw = 0) => createFighter('player', { x, z, yaw });

// A small flat field with two steps in the middle and a turned wall.
const field = new Land({ colliders: [
  { x: 0, z: 0, w: 5, d: 5, top: 1 },
  { x: 0, z: 0, w: 2.4, d: 2.4, top: 2 },
  { x: -10, z: 8, w: 6, d: 1.5, yaw: Math.PI / 4, top: 1.4 },
] });
const real = createLand();

function run(fighters, inputs, seconds, land = field) {
  const map = new Map(fighters.map((f, i) => [f, { ...idle, ...inputs[i] }]));
  for (let t = 0; t < Math.round(seconds * 60); t++) {
    step({ fighters, events: [], land }, map, 1 / 60);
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

test('blocking draws only the closest monster, away from a nearer player', () => {
  const [near, far] = [rock(0, 6), rock(0, -6)];
  const [friend, blocker] = [player(3, 6), player(-6, 7)];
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
  const [p, q] = [player(-6, 7), player(6, 7)];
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

test('every hero has a three-swing combo that ends in a stronger finisher', () => {
  for (let hero = 0; hero < 4; hero++) {
    const p = createFighter('player', { x: 5, z: 13, yaw: 0 }, hero);
    const seen = [];
    const hits = [];
    for (let i = 0; i < 100; i++) {
      // Tapping quickly is enough. The target is put back in front each time.
      const r = rock(p.x, p.z - 1.9);
      p.hitThisSwing.clear();
      const world = { fighters: [p, r], events: [], land: field };
      step(world, new Map([[p, { ...idle, attack: i % 8 === 0 }]]), 1 / 60);
      if (seen.at(-1) !== p.combo) seen.push(p.combo);
      if (r.hearts < STATS.rock.hearts) hits[p.combo] = STATS.rock.hearts - r.hearts;
    }
    assert.deepEqual(seen.slice(0, 3), [0, 1, 2]);
    assert.deepEqual(hits, COMBOS[hero].map((swing) => swing.hurts));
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
  assert.deepEqual([p.hero, p.blocksAllRound, p.hearts, p.x], [3, true, 2, 5]);
  changeHero(p, 0, []);
  assert.equal(p.blocksAllRound, false);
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

test('walking downhill keeps the feet on the ground', () => {
  const p = createFighter('player', { x: 74, z: 8, y: real.height(74, 8), yaw: 0 });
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
    for (const c of real.near(f.x, f.z)) assert.ok(edgeOf(c, f.x, f.z).dist > f.stats.radius, `${f.kind} at ${f.x}, ${f.z}`);
    assert.equal(real.lava(f.x, f.y, f.z), null);
  }
});

test('monsters leave a hero in the village alone and cannot walk in', () => {
  const { r } = real.village;
  const monster = createFighter('rock', { x: r + 3, z: 0, yaw: Math.PI / 2, biome: 'forest' });
  const p = player(r - 2, 0);
  run([monster, p], [{}, { block: true }], 6, real);
  assert.ok(Math.hypot(monster.x, monster.z) >= r + 1);
  assert.equal(p.hearts, STATS.player.hearts);
});
