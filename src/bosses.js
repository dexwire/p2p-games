// The bosses, who wait in the deepest caverns once the adventure is over: what they can do, and how a fight goes.
// Everything a boss does shows on the ground before it hurts: a mark fills up, and when it is full, it goes off. Rules only, no drawing.

/**
 * From the weakest to the strongest. hearts: for one hero, more for each friend. size: next to a common monster of rock.
 * tell: seconds from a mark to the blow. rest: seconds between two moves. moves: what it does, and wild: what it does with less than half of its hearts.
 * rocks: how many fall from the ceiling at once. pay: gold for everyone.
 */
export const BOSSES = {
  shroomlair: { sign: '🍄', name: 'Grandcap', hearts: 70, size: 1.55, speed: 2.2, tell: 1.5, rest: 2.4, rocks: 3, moves: ['slam', 'rain'], wild: ['slam', 'rain', 'ring'], pay: 60 },
  grottolair: { sign: '🐸', name: 'Croakjaw', hearts: 80, size: 1.6, speed: 2.35, tell: 1.42, rest: 2.25, rocks: 3, moves: ['slam', 'ring', 'rain'], wild: ['ring', 'slam', 'charge', 'rain'], pay: 70 },
  icelair: { sign: '🧊', name: 'Frostmaw', hearts: 90, size: 1.65, speed: 2.5, tell: 1.35, rest: 2.1, rocks: 4, moves: ['slam', 'charge', 'rain'], wild: ['charge', 'ring', 'rain', 'slam'], pay: 80 },
  crystallair: { sign: '💎', name: 'Shatterking', hearts: 110, size: 1.75, speed: 2.6, tell: 1.25, rest: 1.9, rocks: 5, moves: ['rays', 'slam', 'rain'], wild: ['rays', 'ring', 'rain', 'slam'], twice: ['rays'], pay: 100 },
  goldlair: { sign: '🪙', name: 'Goldmaw', hearts: 135, size: 1.85, speed: 2.8, tell: 1.15, rest: 1.7, rocks: 6, moves: ['charge', 'ring', 'rain', 'slam'], wild: ['charge', 'rays', 'ring', 'rain'], twice: ['charge', 'rain'], pay: 120 },
  firelair: { sign: '🌋', name: 'Cinderheart', hearts: 170, size: 2.05, speed: 3, tell: 1.05, rest: 1.5, rocks: 7, moves: ['slam', 'ring', 'charge', 'rays', 'rain'], wild: ['ring', 'rays', 'charge', 'rain', 'slam'], twice: ['ring', 'rays', 'charge', 'rain'], pay: 160 },
};
export const BOSS_NAMES = Object.keys(BOSSES);

const FRIEND = 0.4; // share of hearts more for every hero but the first
const HEAL = 0.5; // seconds for each heart that comes back while nobody is there
const TIRED = { slam: 1.3, ring: 1.4, rain: 1, rays: 1.5, charge: 2.2 }; // seconds after a move in which a boss just stands there: the time to hit back
const WAVE = { speed: 7.5, wide: 0.55, low: 0.55 }; // the ring that runs along the ground. low: whoever is higher than this is over it
const RAM = 17; // metres per second
const ROCK = 1.75, RAY = 0.95; // half the width of what falls down, and of a ray

/** What STATS in sim.js is for others. */
export function bossStats(rock, { size, speed }) {
  return { ...rock, radius: rock.radius * size, height: rock.height * size, speed, knockback: 0.3, dazed: 0, downTime: 40, windup: Infinity, active: 0, recover: 0, reach: 0 };
}

/** The part of a fighter that only bosses have. */
export const createBoss = (name) => ({ ...BOSSES[name], id: name, awake: false, most: BOSSES[name].hearts, move: null, last: null, left: 0, rest: 0, tired: 0, again: false, heal: 0, ram: null, angry: false });

const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/** The heroes in the lair of a boss. room: { x, z, r }. */
const guests = (f, fighters) => fighters.filter((p) => p.kind === 'player' && p.down === 0 && !p.ride && Math.abs(p.y - f.spawn.y) < 9 && flat(p, f.spawn) < f.spawn.r + 1.5);

/** Where a boss walks, as the stick of a player: called by sim.js in place of the usual monster's mind. steer: from sim.js. */
export function bossInput(f, { fighters }, steer) {
  const still = { x: 0, y: 0, jump: false, attack: false, block: false }, { boss } = f;
  if (boss.move || boss.tired > 0) return still;
  const target = nearest(f, guests(f, fighters));
  const { x, dist, diff } = steer(f, target ?? f.spawn);
  if (!target && dist < 0.8) return still;
  const close = target && dist < f.stats.radius + 1.6;
  const edge = target && flat(f, f.spawn) > f.spawn.r - 4 && flat(target, f.spawn) > flat(f, f.spawn); // not into the walls
  return { ...still, x: x * 1.3, y: !close && !edge && Math.abs(diff) < 0.9 ? -1 : 0 };
}

function nearest(f, heroes) {
  if (heroes.includes(f.taunter)) return f.taunter; // drawn by a block
  return heroes.reduce((best, p) => (!best || flat(p, f) < flat(best, f) ? p : best), null);
}

/**
 * One step of every fight. world.marks: what is about to happen on the ground:
 * { kind: 'disc', x, z, r } | { kind: 'lane', x, z, yaw, long, wide } | { kind: 'wave', x, z, r: grows, most }, with y, age, tell: when it goes off, by, and
 * falls: something comes down from the ceiling. hurt(target, by, blow, events): from sim.js. random: for the tests.
 */
export function stepBosses(world, dt, hurt, random = Math.random) {
  world.marks ??= [];
  for (const f of world.fighters) if (f.boss) think(f, world, dt, hurt, random);
  const marks = world.marks;
  world.marks = []; // a mark that goes off can add a new one: the wave
  for (const mark of marks) if (stepMark(mark, world, dt, hurt)) world.marks.push(mark);
}

const say = (world, type, f, extra) => world.events.push({ type, kind: 'rock', fighter: f, biome: f.biome, x: f.x, y: f.y, z: f.z, ...extra });

function think(f, world, dt, hurt, random) {
  const { boss } = f;
  if (f.down > 0) {
    if (boss.awake) world.marks = world.marks.filter((m) => m.by !== f); // nothing goes off after the last blow
    Object.assign(boss, { awake: false, move: null, ram: null });
    return;
  }
  f.taunt = Math.max(0, f.taunt - dt);
  if (f.taunt === 0) f.taunter = null;
  const heroes = guests(f, world.fighters);
  if (!heroes.length) {
    if (boss.awake) world.marks = world.marks.filter((m) => m.by !== f);
    Object.assign(boss, { awake: false, move: null, ram: null, tired: 0 });
    // Gets its strength back while nobody is there.
    boss.heal += dt;
    if (boss.heal > HEAL && f.hearts < boss.most) { f.hearts++; boss.heal = 0; }
    if (f.hearts >= boss.most) boss.angry = false;
    return;
  }
  if (!boss.awake) {
    const most = Math.round(boss.hearts * (1 + FRIEND * (heroes.length - 1)));
    f.hearts = Math.max(1, Math.round((f.hearts / boss.most) * most));
    Object.assign(boss, { awake: true, most, rest: 1.6, tired: 1.2 });
    say(world, 'roar', f);
  }
  if (!boss.angry && f.hearts < boss.most / 2) {
    Object.assign(boss, { angry: true, tired: Math.max(boss.tired, 1) });
    say(world, 'roar', f, { angry: true });
  }
  boss.tired = Math.max(0, boss.tired - dt);
  if (boss.ram) ram(f, world, dt, hurt);
  if (boss.move) {
    boss.left -= dt;
    if (boss.left > 0 || boss.ram) return;
    const { move, again } = boss;
    Object.assign(boss, { move: null, again: false });
    if (again) begin(f, move, heroes, world, random, true);
    else Object.assign(boss, { tired: TIRED[move], rest: boss.rest * (boss.angry ? 0.8 : 1) });
    return;
  }
  if (boss.tired > 0) return;
  boss.rest -= dt;
  if (boss.rest > 0) return;
  // Never the same thing twice in a row. A slam only makes sense with someone close.
  const close = heroes.some((p) => flat(p, f) < f.stats.radius + 5);
  const list = (boss.angry ? boss.wild : boss.moves).filter((m) => m !== boss.last && (m !== 'slam' || close));
  begin(f, list[Math.floor(random() * list.length)] ?? 'rain', heroes, world, random, false);
}

function begin(f, move, heroes, world, random, second) {
  const { boss } = f, { x, z } = f, y = world.land.height(f.spawn.x, f.spawn.z, f.spawn.under);
  const tell = boss.tell * (boss.angry ? 0.88 : 1) * (second ? 0.8 : 1);
  const target = nearest(f, heroes);
  const mark = (more) => world.marks.push({ y, age: 0, tell, by: f, biome: f.biome, hit: new Set(), ...more });
  Object.assign(boss, { move, last: move, left: tell + 0.25, total: tell, rest: boss.rest <= 0 ? boss.rest + BOSSES[boss.id].rest : boss.rest, again: !second && boss.angry && Boolean(boss.twice?.includes(move)) });
  if (move !== 'rain' && move !== 'ring' && !(second && move === 'rays')) f.yaw = Math.atan2(x - target.x, z - target.z);
  const ahead = { x: -Math.sin(f.yaw), z: -Math.cos(f.yaw) };
  if (move === 'slam') {
    const out = f.stats.radius + 1.2;
    mark({ kind: 'disc', x: x + ahead.x * out, z: z + ahead.z * out, r: 2.2 + boss.size, slam: true });
  }
  // The disc under its feet warns, and then the wave runs out from there. Everyone has to jump, roll or hop over it.
  if (move === 'ring') mark({ kind: 'disc', x, z, r: f.stats.radius + 1.3, slam: true, wave: true });
  if (move === 'rain') {
    const spots = heroes.map((p) => ({ x: p.x, z: p.z }));
    for (let tries = 0; spots.length < Math.max(boss.rocks, heroes.length + 1) && tries < 60; tries++) {
      const a = random() * Math.PI * 2, out = Math.sqrt(random()) * (f.spawn.r - 3.5), spot = { x: f.spawn.x + Math.cos(a) * out, z: f.spawn.z + Math.sin(a) * out };
      if (spots.every((s) => flat(s, spot) > ROCK * 2)) spots.push(spot);
    }
    spots.forEach((spot, i) => mark({ kind: 'disc', ...spot, r: ROCK, falls: true, tell: tell + i * 0.12 }));
    boss.left += (spots.length - 1) * 0.12;
  }
  if (move === 'rays') {
    const count = 6;
    boss.turn = second ? boss.turn + Math.PI / count : f.yaw;
    for (let i = 0; i < count; i++) mark({ kind: 'lane', x, z, yaw: boss.turn + (i / count) * Math.PI * 2, long: f.spawn.r * 1.6, wide: RAY });
  }
  if (move === 'charge') {
    // As far as the room goes, and a little beyond the hero
    let long = 3;
    while (long < flat(target, f) + 6 && flat({ x: x + ahead.x * (long + 0.5), z: z + ahead.z * (long + 0.5) }, f.spawn) < f.spawn.r - f.stats.radius - 0.8) long += 0.5;
    mark({ kind: 'lane', x, z, yaw: f.yaw, long: long + f.stats.radius, wide: f.stats.radius + 0.35, only: 'shows' });
    boss.next = { x: ahead.x, z: ahead.z, left: long, hit: new Set() };
  }
  say(world, 'tell', f, { move });
}

// Runs along the lane it has drawn, right through everyone who still stands in it.
function ram(f, world, dt, hurt) {
  const { boss } = f, go = Math.min(boss.ram.left, RAM * dt);
  f.x += boss.ram.x * go;
  f.z += boss.ram.z * go;
  f.y = world.land.height(f.x, f.z, f.spawn.under);
  boss.ram.left -= go;
  for (const p of world.fighters) {
    if (boss.ram.hit.has(p) || flat(p, f) > f.stats.radius + 0.7 || p.y > f.y + f.stats.height) continue;
    if (blow(p, f, { x: p.x - f.x, z: p.z - f.z }, world, hurt)) boss.ram.hit.add(p);
  }
  if (boss.ram.left > 0) return;
  boss.ram = null;
  boss.left = 0;
  say(world, 'slam', f);
}

/** A hero is hit, unless a roll, a hop or a dash saves them, or a dome. Returns true if there was anyone to hit. */
function blow(p, by, away, world, hurt) {
  if (p.kind !== 'player' || p.down > 0 || p.ride) return false;
  if (p.safe > 0 || p.dash > 0 || p.spin > 0) return false;
  const l = Math.hypot(away.x, away.z) || 1, nx = away.x / l, nz = away.z / l;
  if (p.blocking) {
    p.blockedFlash = 0.25;
    p.safe = 0.5;
    Object.assign(p, { pushX: nx * 4, pushZ: nz * 4 });
    world.events.push({ type: 'block', kind: 'player', fighter: p, x: p.x - nx * 0.5, y: p.y + 1, z: p.z - nz * 0.5 });
  } else hurt(p, by, { nx, nz, spot: { x: p.x, y: p.y + 1, z: p.z }, hurts: 1, push: 0.8 }, world.events);
  return true;
}

function stepMark(mark, world, dt, hurt) {
  const before = mark.age, { by } = mark;
  mark.age += dt;
  if (mark.kind === 'wave') {
    mark.r += WAVE.speed * dt;
    for (const p of world.fighters) {
      if (p.kind !== 'player' || mark.hit.has(p) || Math.abs(flat(p, mark) - mark.r) > WAVE.wide || p.y > mark.y + WAVE.low || p.y < mark.y - 2) continue;
      if (blow(p, by, { x: p.x - mark.x, z: p.z - mark.z }, world, hurt)) mark.hit.add(p);
    }
    return mark.r < mark.most;
  }
  if (before >= mark.tell || mark.age < mark.tell) return mark.age < mark.tell;
  // Now it goes off.
  if (mark.only === 'shows') {
    by.boss.ram = by.boss.next;
    say(world, 'rush', by);
    return false;
  }
  const { x, y, z } = mark;
  if (mark.kind === 'disc') {
    say(world, mark.falls ? 'crash' : 'slam', by, { x, y, z, size: mark.r });
    for (const p of world.fighters) if (flat(p, mark) < mark.r + 0.25 && p.y < y + (mark.falls ? 6 : 2.2) && p.y > y - 2) blow(p, by, { x: p.x - x, z: p.z - z }, world, hurt);
    if (mark.wave) world.marks.push({ ...mark, kind: 'wave', wave: false, age: 0, most: by.spawn.r * 1.7, hit: new Set() });
    return false;
  }
  const dx = -Math.sin(mark.yaw), dz = -Math.cos(mark.yaw);
  say(world, 'ray', by, { x, y, z, dx, dz, long: mark.long });
  for (const p of world.fighters) {
    const along = (p.x - x) * dx + (p.z - z) * dz, aside = (p.z - z) * dx - (p.x - x) * dz;
    if (along > 0 && along < mark.long && Math.abs(aside) < mark.wide + 0.25 && p.y < y + 2.6 && p.y > y - 2) blow(p, by, { x: -dz * Math.sign(aside || 1), z: dx * Math.sign(aside || 1) }, world, hurt);
  }
  return false;
}
