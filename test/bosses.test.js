// The bosses in the deepest caverns: do their moves give a fair warning, and do they stay out of the adventure?
import test from 'node:test';
import assert from 'node:assert/strict';
import { BOSSES, BOSS_NAMES } from '../src/bosses.js';
import { CHAPTERS, openIn } from '../src/campaign.js';
import { CAP, createLand } from '../src/land.js';
import { ISLE } from '../src/island.js';
import { WAVES, createQuests, createSiege, stepQuests } from '../src/quests.js';
import { createFighter, createWorld, step } from '../src/sim.js';
import { VALLEY, ZONES } from '../src/zones.js';

const land = createLand();
const DT = 1 / 60;

/** A lair with its boss, and heroes some metres from it. */
function lair(name, heroes = 1, out = 7) {
  const world = createWorld(land), boss = world.fighters.find((f) => f.boss?.id === name);
  const players = Array.from({ length: heroes }, (_, i) => createFighter('player', { x: boss.x + out, y: boss.y, z: boss.z + i * 1.5, yaw: Math.PI / 2, under: true }, 0));
  world.fighters = [boss, ...players];
  return { world, boss, players, p: players[0] };
}
/** Makes a boss do one move now, and stops when its mark is there. */
function tell(world, boss, move, random) {
  for (let i = 0; i < 5; i++) step(world, new Map(), DT, random);
  Object.assign(boss.boss, { moves: [move], wild: [move], last: null, tired: 0, rest: 0 });
  for (let i = 0; i < 10 && !world.marks.length; i++) step(world, new Map(), DT);
  boss.boss.rest = 99;
  assert.ok(world.marks.length > 0, move);
}

test('there are six bosses, each stronger than the one before, in caverns of their own', () => {
  const world = createWorld(land), bosses = world.fighters.filter((f) => f.boss);
  assert.deepEqual(bosses.map((f) => f.boss.id).sort(), [...BOSS_NAMES].sort());
  assert.deepEqual(BOSS_NAMES, ['shroomlair', 'grottolair', 'icelair', 'crystallair', 'goldlair', 'firelair']);
  for (const key of ['hearts', 'size', 'pay']) for (let i = 1; i < BOSS_NAMES.length; i++) assert.ok(BOSSES[BOSS_NAMES[i]][key] > BOSSES[BOSS_NAMES[i - 1]][key], key);
  for (let i = 1; i < BOSS_NAMES.length; i++) assert.ok(BOSSES[BOSS_NAMES[i]].tell < BOSSES[BOSS_NAMES[i - 1]].tell);
  for (const f of bosses) assert.equal(land.caves.lairAt(f.x, f.z).name, f.boss.id);
});

test('no chapter of the adventure ever opens a lair, and nobody gets into a closed one', () => {
  CHAPTERS.forEach(({ tasks }, chapter) => tasks.forEach((_, at) => assert.ok(BOSS_NAMES.every((name) => !openIn(chapter, at).includes(name)))));
  assert.deepEqual(ZONES.filter((z) => !VALLEY.includes(z)).sort(), [...BOSS_NAMES].sort());
  land.gates.set(VALLEY);
  for (const road of land.caves.roads.filter((r) => BOSS_NAMES.includes(r.to))) {
    const [a] = road.points, p = createFighter('player', { x: a.x, y: a.y, z: a.z, yaw: 0, under: true }, 0);
    const world = { fighters: [p], events: [], shots: [], balloon: null, land };
    let next = 1;
    for (let t = 0; t < 60 * 25; t++) {
      const to = road.points[next];
      if (Math.hypot(to.x - p.x, to.z - p.z) < 1.3 && next < road.points.length - 1) next++;
      p.yaw = Math.atan2(p.x - to.x, p.z - to.z);
      step(world, new Map([[p, { x: 0, y: -1, jump: t % 50 === 0, block: t % 90 === 0 }]]), DT);
      assert.ok(!BOSS_NAMES.includes(land.gates.zoneAt(p.x, p.y, p.z)), road.to);
    }
  }
  land.gates.set(null);
});

test('every move shows on the ground first, hurts who stays there, and nobody before', () => {
  for (const name of BOSS_NAMES) for (const move of new Set([...BOSSES[name].moves, ...BOSSES[name].wild])) {
    const { world, boss, p } = lair(name, 1, move === 'slam' ? 4 : 7);
    tell(world, boss, move);
    const { x, z } = p;
    let waited = 0;
    for (; waited < 4 && p.hearts === 3; waited += DT) { Object.assign(p, { x, z }); step(world, new Map(), DT); }
    assert.ok(waited < 4, `${name} ${move} never hits`);
    assert.ok(waited > BOSSES[name].tell - 0.1, `${name} ${move} hits after ${waited.toFixed(2)} s`);
  }
});

test('whoever leaves the mark, or jumps over the wave, is not hurt', () => {
  for (const name of BOSS_NAMES) {
    const { world, boss, p } = lair(name);
    tell(world, boss, 'ring');
    for (let t = 0, hop = false; t < 4 * 60; t++) {
      const wave = world.marks.find((m) => m.kind === 'wave');
      hop = Boolean(wave) && Math.hypot(p.x - wave.x, p.z - wave.z) - wave.r < 1.6 && !hop;
      step(world, new Map([[p, { x: 0, y: 0, jump: hop }]]), DT);
    }
    assert.equal(p.hearts, 3, `${name} wave`);
    for (const move of ['rays', 'charge']) {
      const other = lair(name);
      tell(other.world, other.boss, move);
      const lane = other.world.marks[0], turn = move === 'rays' ? Math.PI / 6 : Math.PI / 2;
      Object.assign(other.p, { x: other.boss.x - Math.sin(lane.yaw + turn) * 8, z: other.boss.z - Math.cos(lane.yaw + turn) * 8 });
      for (let t = 0; t < 2 * 60; t++) step(other.world, new Map(), DT);
      assert.equal(other.p.hearts, 3, `${name} ${move}`);
    }
  }
});

test('a boss has more hearts for more heroes, gets them back when all have left, and calms down again', () => {
  const one = lair('icelair'), four = lair('icelair', 4);
  for (const { world } of [one, four]) step(world, new Map(), DT);
  assert.equal(one.boss.hearts, 90);
  assert.equal(four.boss.hearts, 198);
  const { world, boss, p } = one;
  boss.hearts = 30;
  step(world, new Map(), DT);
  assert.ok(boss.boss.angry);
  Object.assign(p, { x: 0, z: 0, y: land.height(0, 0) });
  for (let t = 0; t < 40 * 60; t++) { step(world, new Map(), DT); p.hearts = 3; }
  assert.equal(boss.hearts, 90);
  assert.ok(!boss.boss.angry && !boss.boss.awake && world.marks.length === 0);
});

// Someone falls in front of a monster. Returns the hero after getting up again, and where it happened.
function fall(home, who, more = []) {
  const { x, z, under = false } = home, a = who * 1.57 + 0.4, out = home.r ? 3.6 : 2.4;
  const spot = { x: x + Math.sin(a) * out, z: z + Math.cos(a) * out };
  const f = Object.assign(createFighter('player', { ...spot, y: land.height(spot.x, spot.z, under), yaw: 0 }, who), { player: who });
  const rocks = [home, ...more].map((m) => createFighter('rock', { ...m, y: m.y ?? land.height(m.x, m.z, m.under) }));
  const world = { fighters: [f, ...rocks], events: [], shots: [], marks: [], balloon: null, land };
  step(world, new Map(), DT);
  Object.assign(f, { hearts: 0, down: DT / 2, safe: 0 });
  const at = { x: f.x, y: f.y, z: f.z };
  step(world, new Map(), DT);
  assert.equal(f.down, 0);
  return { f, at, rocks, away: Math.hypot(f.x - at.x, f.z - at.z) };
}

test('whoever falls gets up again close by, in the same place, and not beside the monster', () => {
  for (const home of land.monsters) for (let who = 0; who < 4; who++) {
    const { f, away, rocks } = fall(home, who), name = `${home.boss ?? home.biome} ${home.x.toFixed()} ${home.z.toFixed()}: ${away.toFixed()} m`;
    assert.ok(away < 15, name);
    assert.equal(land.under(f.x, f.y, f.z), Boolean(home.under), name);
    assert.ok(!land.solid(f.x, f.y + 1, f.z, 0.4) && !land.lava(f.x, f.y, f.z), name);
    assert.ok(Math.abs(f.y - rocks[0].y) > 4.5 || Math.hypot(f.x - rocks[0].x, f.z - rocks[0].z) > (home.boss ? 7.5 : 8), name);
    if (home.boss) assert.equal(land.caves.lairAt(f.x, f.z)?.name, home.boss, 'still in the fight');
  }
});

test('in the battle for the castle too, and up on an island, where they have just walked', () => {
  for (const wave of WAVES.keys()) for (const foe of createSiege(wave, land)) {
    const y = land.height(foe.x, foe.z);
    for (let who = 0; who < 4; who++) {
      const { away } = fall({ ...foe, y }, who, createSiege(wave, land).filter((o) => o.biome !== foe.biome).map((o) => ({ ...o, y: land.height(o.x, o.z) })));
      assert.ok(away < 25, `${foe.biome}: ${away.toFixed()} m`);
    }
  }
  const top = { x: ISLE.x, y: ISLE.top, z: ISLE.z - 5 }, f = Object.assign(createFighter('player', { ...top, yaw: 0 }), { player: 0 });
  const world = { fighters: [f], events: [], shots: [], marks: [], balloon: null, land };
  for (let t = 0; t < 30; t++) step(world, new Map([[f, { x: 0, y: -1 }]]), DT);
  const { z } = f;
  Object.assign(f, { hearts: 0, down: DT / 2 });
  step(world, new Map(), DT);
  assert.ok(f.down === 0 && Math.abs(f.y - ISLE.top) < 0.1 && Math.abs(f.z - z) < 2);
});

test('a beaten boss counts for no quest', () => {
  const quest = createQuests(() => 0).find((q) => !q.thing);
  const { boss } = lair('shroomlair');
  Object.assign(quest, { state: 'active', biome: boss.biome, done: 0 });
  stepQuests([quest], [{ type: 'down', fighter: boss }], 0);
  assert.equal(quest.done, 0);
});

test('heroes can stand and walk on the giant mushrooms, and the springy ones get them up there', () => {
  const hall = land.caves.rooms.find((r) => r.name === 'shrooms');
  const caps = land.colliders.filter((c) => c.under && c.peak && Math.hypot(c.x - hall.x, c.z - hall.z) < hall.r);
  const big = caps.filter((c) => c.r > CAP.r * 0.9);
  assert.equal(big.length, 5);
  const alone = (p) => ({ fighters: [p], events: [], shots: [], balloon: null, land });
  for (const cap of big) for (let who = 0; who < 4; who++) {
    const p = createFighter('player', { x: cap.x + 0.5, y: cap.peak + 0.3, z: cap.z, yaw: 0, under: true }, who), world = alone(p);
    for (let t = 0; t < 60; t++) step(world, new Map(), DT);
    assert.ok(p.grounded !== false && p.y > cap.top && p.y <= cap.peak + 0.01, `stands at ${p.y}`);
    const { z } = p;
    for (let t = 0; t < 12; t++) step(world, new Map([[p, { x: 0, y: -1 }]]), DT);
    assert.ok(z - p.z > 0.4 && p.y > cap.top - 0.1, 'walks');
  }
  // From a springy one, steering towards the closest cap
  const springs = land.drums.filter((d) => land.under(d.x, d.y, d.z) && Math.hypot(d.x - hall.x, d.z - hall.z) < hall.r);
  const lucky = springs.filter((d) => big.some((cap) => [6, 7, 8, 9, 10, 11, 12, 14, 16].some((stop) => {
    const p = createFighter('player', { x: d.x, y: d.y + 0.05, z: d.z, yaw: Math.atan2(d.x - cap.x, d.z - cap.z), under: true }, 0), world = alone(p);
    for (let t = 0; t < 150; t++) step(world, new Map([[p, { x: 0, y: t > 20 && Math.hypot(p.x - cap.x, p.z - cap.z) > 0.6 && t < stop * 10 ? -1 : 0 }]]), DT);
    return p.y > cap.top && Math.hypot(p.x - cap.x, p.z - cap.z) < cap.r + 0.3;
  })));
  assert.ok(lucky.length >= 3, `${lucky.length} of ${springs.length} lead up`);
});
