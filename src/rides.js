// The whirlwind and the balloon carry heroes up to the owls' island. Rules only, no drawing.
// Whoever rides has fighter.ride: { kind: 'whirl', t, angle } or { kind: 'balloon', seat }. Nothing can touch them meanwhile.
import { BALLOON, WHIRL, balloonPath, whirlPath } from './island.js';

const BOARD = 3.2; // metres from which someone can climb into the basket
const BASKET = 1; // its radius
const WAIT = 1.6; // seconds until it leaves, so that others can climb in too
const HOME = 9; // seconds until it goes back down on its own
const CALL = 6; // someone this close to the empty landing place calls it over

/** end: where the balloon is, or was last: 0 in the village, 1 on the island. t: share of the way to the other end. */
export function createBalloon(land) {
  return land.ways ? { ...land.ways.balloon[0], end: 0, t: 0, flying: false, wait: 0 } : null;
}

/** Nothing goes up while the island is still closed. */
export const isRunning = (land) => land.gates?.has('sky') ?? true;

const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const riders = (world) => world.fighters.filter((f) => f.ride?.kind === 'balloon');

/** True when this hero could climb in now. */
export function canBoard(world, f) {
  const b = world.balloon;
  return b !== null && isRunning(world.land) && !b.flying && !f.ride && f.down === 0 && flat(b, f) < BOARD && Math.abs(b.y - f.y) < 1.5;
}

export function board(world, f) {
  if (!canBoard(world, f)) return false;
  const taken = riders(world).map((r) => r.ride.seat);
  const seat = BALLOON.seats.findIndex((_, i) => !taken.includes(i));
  if (seat < 0) return false;
  begin(f, { kind: 'balloon', seat });
  world.balloon.wait = 0;
  world.events.push({ type: 'board', kind: f.kind, fighter: f, x: f.x, y: f.y, z: f.z });
  return true;
}

function begin(f, ride) {
  Object.assign(f, { ride, attackTime: -1, combo: 0, comboTime: 0, dash: 0, stun: 0, vy: 0, pushX: 0, pushZ: 0, speed: 0, gliding: false, blocking: false, jumpBuffer: 0, attackBuffer: 0, specialBuffer: 0 });
}

export function stepRides(world, dt) {
  const { land, fighters, events } = world;
  if (!world.balloon || !isRunning(land)) return;
  const { whirl, balloon: ends } = land.ways;
  const heroes = fighters.filter((f) => f.kind === 'player' && f.down === 0);

  for (const f of heroes) {
    if (!f.ride && flat(f, whirl[0]) < WHIRL.r && f.y < whirl[0].y + 5) {
      begin(f, { kind: 'whirl', t: 0, angle: Math.atan2(f.z - whirl[0].z, f.x - whirl[0].x), from: f.y - whirl[0].y });
      events.push({ type: 'whirl', kind: f.kind, fighter: f, x: f.x, y: f.y, z: f.z });
    }
    if (f.ride?.kind !== 'whirl') continue;
    const { ride } = f;
    ride.t = Math.min(1, ride.t + dt / WHIRL.time);
    // Heroes who go up together do not land on top of each other.
    const side = ((f.player ?? 0) - 1.5) * 0.9;
    const to = { x: whirl[1].x + side * 0.6, y: whirl[1].y, z: whirl[1].z - side * 0.8 };
    const p = whirlPath([whirl[0], to], ride.t, ride.angle);
    const vy = (p.y - f.y) / dt;
    Object.assign(f, p, { grounded: false, vy: 0, y: p.y + ride.from * Math.max(0, 1 - ride.t * 5) });
    // Turns to look at the island on the way over.
    const look = Math.atan2(f.x - land.ways.middle.x, f.z - land.ways.middle.z) - f.yaw;
    f.yaw += Math.atan2(Math.sin(look), Math.cos(look)) * (1 - Math.exp(-2.5 * dt));
    if (ride.t === 1) Object.assign(f, { ride: null, vy: Math.max(-6, vy), airJumps: 1 });
  }

  const b = world.balloon;
  const inside = riders(world);
  if (b.flying) {
    b.t = Math.min(1, b.t + dt / BALLOON.time);
    Object.assign(b, balloonPath(ends, b.end ? 1 - b.t : b.t));
    if (b.t === 1) {
      Object.assign(b, ends[1 - b.end], { end: 1 - b.end, t: 0, flying: false, wait: 0 });
      inside.forEach((f, i) => stepOut(f, b, land.ways.exits[b.end], i));
      inside.length = 0;
      events.push({ type: 'dock', x: b.x, y: b.y, z: b.z });
    }
  } else {
    b.wait += dt;
    const near = (place, reach) => heroes.some((f) => !f.ride && flat(f, place) < reach && Math.abs(f.y - place.y) < 2);
    const wanted = inside.length ? b.wait > WAIT : !near(b, CALL) && (near(ends[1 - b.end], CALL) || (b.end === 1 && b.wait > HOME));
    if (wanted) {
      Object.assign(b, { flying: true, t: 0 });
      events.push({ type: 'lift', x: b.x, y: b.y, z: b.z });
    }
  }
  for (const f of inside) {
    const [x, z] = BALLOON.seats[f.ride.seat];
    Object.assign(f, { x: b.x + x, y: b.y + BALLOON.floor, z: b.z + z, grounded: true });
  }
  // The basket is in the way of everyone else.
  for (const f of fighters) {
    if (f.ride || Math.abs(f.y - b.y) > 1.2) continue;
    const d = flat(f, b), least = BASKET + f.stats.radius;
    if (d >= least) continue;
    f.x = d > 0 ? b.x + ((f.x - b.x) / d) * least : b.x + least;
    f.z = b.z + (d > 0 ? ((f.z - b.z) / d) * least : 0);
  }
}

// exit: the way out of the basket, an angle.
function stepOut(f, b, exit, i) {
  const a = exit + (i - 1) * 0.55, r = BASKET + f.stats.radius + 0.35;
  Object.assign(f, { ride: null, x: b.x + Math.cos(a) * r, z: b.z + Math.sin(a) * r, y: b.y + 0.2, vy: 0, yaw: Math.atan2(-Math.cos(a), -Math.sin(a)) });
}
