// Game rules only: no rendering and no browser APIs, so it can run under Node.
// Yaw 0 faces -Z. Turning left increases yaw.
import { bossInput, bossStats, createBoss, stepBosses } from './bosses.js';
import { createBalloon, stepRides } from './rides.js';

export const TUNING = {
  forwardSpeed: 7,
  backwardSpeed: 4,
  turnSpeed: 2.8, // radians per second at full stick
  gravity: 24,
  jumpSpeed: 8.6, // peaks near 1.5 m: one jump per 1 m step
  tauntRange: 14, // how far away a block can draw a monster
  tauntTime: 4, // seconds it stays interested after the block ends
  blockMoveScale: 0.35,
  wadeMoveScale: 0.4,
};

// reach is measured from the attacker's centre to the edge of the target.
// arc is a minimum dot product: 0.35 is roughly 70 degrees either side.
// reachUp is how far above the attacker's feet a target can stand and still be hit.
export const STATS = {
  player: {
    radius: 0.5, height: 1.6, hearts: 3,
    reachUp: 1.6,
    knockback: 11, hitStun: 0.3, safeAfterHit: 0.9, downTime: 2.5,
  },
  rock: {
    radius: 1.1, height: 2.8, hearts: 6,
    windup: 0.8, active: 0.15, recover: 0.8, reach: 2.3, arc: 0.3, reachUp: 1.3,
    // Too heavy to be knocked around or interrupted. Blocking its slam dazes it.
    knockback: 3, hitStun: 0, safeAfterHit: 0.15, downTime: 60,
    speed: 2.6, sight: 9, dazed: 1.6, rest: 1,
    roam: 26, // how far from home it will follow someone
  },
  villager: { radius: 0.45, height: 1.6, hearts: 1, speed: 1.3, roam: 5, hears: 3.2 },
};

// What the A and B buttons do for each hero.
// a: 'jump' (and again in the air), 'roll', or 'hop', a quick low jump ahead. b: 'block' while held, or 'dash', 'bomb' or 'storm' on the press.
// airJump: speed of the second jump. glide: falling speed after it.
export const MOVES = [
  { a: 'jump', b: 'dash', airJump: 8.2 }, // Blinx
  { a: 'jump', b: 'storm', airJump: 15, glide: 2 }, // Sledge
  { a: 'roll', b: 'bomb' }, // Gimpers
  { a: 'hop', b: 'block' }, // Muddletop
];
/** How big a character from the castle can be, next to others of their kind. It changes their looks only: everyone fits through every tunnel. */
export const SCALES = [0.65, 0.82, 1, 1.2, 1.4];
// Nothing can hurt a hero during a roll, a hop or a dash. rest: seconds until the next one, for a roll from its end, for the others from the press.
export const ROLL = { time: 0.42, speed: 13, rest: 0.12 };
// As far as a roll, a little slower, and low: up is the speed at the start, for a peak near 0.7 m.
export const HOP = { time: 0.5, speed: 10.9, rest: 0.08, up: 5.9 };
export const DASH = { time: 0.26, speed: 26, rest: 1.2, reach: 1, hurts: 2, push: 2 };
// Blinx's dash ends in a whirl of fire, right in front of the first monster he runs into. strike: seconds until the flames reach everyone around him. Those burn on:
// every so many seconds, so many times, one more heart. chase: how much further it reaches those he has just cut,
// so that a dash from close by gets them too. Nothing can hurt him during it either.
export const SPIN = { time: 0.46, strike: 0.1, blast: 2.4, chase: 1, hurts: 1, push: 2 };
export const FIRE = { every: 0.8, times: 2 };
export const BOMB = { rest: 1.4, throwTime: 0.16, range: 11, flight: 0.85, gravity: 20, blast: 3, hurts: 4, push: 4 };
// Lightning from the sky, all around Sledge, or on the ground below him while he is in the air.
// daze: seconds that a monster needs to get over it.
export const STORM = { rest: 1.8, throwTime: 0.3, blast: 3, hurts: 4, push: 2, daze: 1 };
// Holding the dome this many seconds sets off a blast of magic all around Muddletop. gone: seconds without a dome after it.
// rest: seconds from one blast to the next.
export const NOVA = { hold: 0.9, gone: 1, rest: 1.9, blast: 3, hurts: 3, push: 4, daze: 1 };
const THROWN = { bomb: BOMB, storm: STORM };

// Things that fly. turn: how sharply they bend towards their target.
export const SHOTS = {
  stone: { speed: 24, turn: 14, range: 15, push: 1 },
  magic: { speed: 12, turn: 5, range: 15, push: 1 },
};

// Each hero's three swings. Pressing attack again in time leads to the next one.
// The third is the finisher: slower, stronger, and different for everyone.
// hurts: hearts taken. lunge: push forward. push: how hard the target is thrown. 
// shot: what flies out instead, and hurts counts for each. fan: directions they leave in, in radians to the side.
const swipe = { windup: 0.12, active: 0.16, recover: 0.18, reach: 1.7, arc: 0.2, hurts: 1, lunge: 4, push: 1 };
const heavy = { ...swipe, windup: 0.2, active: 0.18, recover: 0.2, reach: 1.9 };
const sling = { shot: 'stone', windup: 0.14, active: 0.1, recover: 0.12, hurts: 1, lunge: 0, fan: [0] };
const cast = { shot: 'magic', windup: 0.14, active: 0.12, recover: 0.16, hurts: 1, lunge: 0, fan: [0.5] };
export const COMBOS = [
  // Blinx spins and hits everything around him.
  [swipe, { ...swipe, hurts: 2 }, { ...swipe, windup: 0.12, active: 0.3, recover: 0.28, reach: 2.1, arc: -1, hurts: 3, lunge: 6, push: 2 }],
  // Sledge brings the hammer down with a burst of lightning.
  [heavy, { ...heavy, hurts: 2 }, { ...swipe, windup: 0.4, active: 0.14, recover: 0.42, reach: 2.7, arc: -0.2, hurts: 3, lunge: 5, push: 3 }],
  // Gimpers' slingshot. The third pull is longer and sends three stones.
  [sling, sling, { ...sling, windup: 0.26, recover: 0.24, fan: [-0.35, 0, 0.35] }],
  // Muddletop's magic balls. The second time, two of them fly out, and the third time, four.
  [cast, { ...cast, fan: [-0.5, 0.5] }, { ...cast, windup: 0.28, recover: 0.3, fan: [-1.3, -0.5, 0.5, 1.3] }],
];
// When a blow lands, both sides stand still for a moment, which makes it feel heavy. By hearts taken.
const FREEZE = [0, 0.055, 0.1, 0.14];
// Close attacks turn a little towards the monster ahead and step up to it.
const SEEK = { range: 4.6, turn: 0.75 };
const COMBO_PAUSE = 0.4; // seconds after a swing in which the next press still continues the combo

const STEP_UP = 0.3;
const BUFFER = 0.12; // a press slightly too early still counts
const ATTACK_BUFFER = 0.42; // longer, so tapping quickly runs through the combo
const CLIMB = 0.9; // onto a pointed roof, a hero pulls themselves up this far
const COYOTE = 0.1; // a jump slightly after leaving a ledge still counts

const STEEPEST = 1.25; // rise over run that can still be walked up

// Tougher monsters further from home.
export const ROCK_HEARTS = { forest: 6, shrooms: 7, swamp: 7, grotto: 8, snow: 8, desert: 9, icecave: 10, magma: 13, crystal: 10, canyon: 11, goldmine: 12, volcano: 12 };

const NEUTRAL = { x: 0, y: 0, jump: false, attack: false, block: false };

export const forward = (yaw) => ({ x: -Math.sin(yaw), z: -Math.cos(yaw) });

/**
 * hero: which of the four characters a player is. See MOVES and COMBOS.
 * build: for a character made in the castle, whose movement, weapon and special can come from another hero, see builds.js. Otherwise null.
 */
export function createFighter(kind, spawn, hero = 0, build = null) {
  const boss = spawn.boss ? createBoss(spawn.boss) : null;
  return {
    kind, // 'player', 'rock' or 'villager'
    stats: boss ? bossStats(STATS[kind], boss) : STATS[kind],
    boss, // for those in the deepest caverns, see bosses.js. Otherwise null.
    spawn,
    hero, // picks the body
    build,
    move: build?.move ?? hero, // whose bottom button
    weapon: build?.weapon ?? hero, // whose attacks
    power: build?.special ?? hero, // whose special move
    scale: build ? SCALES[build.size] : 1,
    player: undefined, // number of the player, set on joining
    biome: spawn.biome, // rock monsters only
    x: spawn.x, y: spawn.y ?? 0, z: spawn.z, yaw: spawn.yaw,
    vy: 0, pushX: 0, pushZ: 0,
    grounded: true, blocking: false, speed: 0,
    hearts: spawn.hearts ?? boss?.hearts ?? ROCK_HEARTS[spawn.biome] ?? STATS[kind].hearts,
    freeze: 0, // seconds left of standing still after a blow
    seek: null, // the monster a swing turns towards
    combo: 0, // which of the three swings
    comboTime: 0, // seconds left to continue
    attackTime: -1, // seconds into the swing, or -1 when not swinging
    hitThisSwing: new Set(),
    jumpBuffer: 0, attackBuffer: 0, coyote: 0, airJumps: 1,
    dash: 0, // seconds left of a roll, hop or dash
    dashKind: null, // which of them it is, or was last
    dashX: 0, dashZ: 0, dashRest: 0,
    spin: 0, // seconds left of the whirl of fire
    charge: 0, // seconds the dome has been loading
    domeless: 0, // seconds until the dome can come back after its blast
    wading: false,
    fire: null, // a monster that burns: { by, times: still to come, next: seconds until then }
    special: Infinity, // seconds since B was last used for a dash, a bomb or lightning, or since the dome burst
    specialBuffer: 0, blockHeld: false, gliding: false,
    stun: 0, safe: 0, down: 0, rest: 0, wander: null, talking: null, taunter: null, taunt: 0, provoking: null, blockedFlash: 0,
    barred: 0, // above 0 while the wall of a closed section is in the way
    steps: [], // where a player has walked lately, [{ x, y, z }]: they come back to one of these places after a fall
    ride: null, // from the hot spring or in the balloon, see rides.js
  };
}

/** land: see land.js. */
export function createWorld(land) {
  const place = (spawn) => ({ ...spawn, y: spawn.y ?? land.height(spawn.x, spawn.z, spawn.under) });
  return {
    land,
    fighters: [
      ...land.monsters.map((spawn) => createFighter('rock', place(spawn))),
      ...land.villagers.map((spawn, i) => createFighter('villager', place(spawn), i)),
    ],
    balloon: createBalloon(land),
    marks: [], // what the bosses are about to do, see bosses.js
    shots: [], // { kind, by, target, hurts, push, x, y, z, vx, vy, vz, age }
    events: [],
  };
}

export function isStriking(f) {
  const { windup, active } = swingOf(f);
  return f.attackTime >= windup && f.attackTime < windup + active;
}

/** Timing and reach of the swing a fighter is making or would make now. */
export const swingOf = (f) => (f.kind === 'player' ? COMBOS[f.weapon][f.combo] : f.stats);

/** Turns a player into another hero, on the spot. */
export function changeHero(f, hero, events, build = null) {
  const { move, weapon, power, scale } = createFighter(f.kind, f.spawn, hero, build);
  Object.assign(f, { hero, build, move, weapon, power, scale, special: Math.max(f.special, 0.5), attackTime: -1, combo: 0, comboTime: 0, dash: 0, spin: 0, charge: 0, gliding: false, blocking: false });
  emit(events, 'change', f);
}

/**
 * inputs: Map of fighter -> { x, y, jump, attack, block }. jump/attack are true on the press only.
 * Things worth showing (jump, airjump, roll, hop, dash, spin, blaze, singe, land, swing, windup, slam, shoot, throw, fizzle, boom,
 * roar, tell, crash, ray, rush (these from bosses), call, storm, charge, nova, bounce, splash, hit, block, taunt, burn, finisher, change, down, return, spring, board, lift, dock) are added to world.events.
 */
export function step(world, inputs, dt) {
  for (const f of world.fighters) {
    const input = f.boss ? bossInput(f, world, steer)
      : f.kind === 'rock' ? rockInput(f, world, dt)
      : f.kind === 'villager' ? villagerInput(f, world, dt)
        : inputs.get(f) ?? NEUTRAL;
    stepFighter(f, input, dt, world);
  }
  for (const f of world.fighters) if (f.kind === 'player') provoke(f, world);
  separate(world);
  stepRides(world, dt);
  for (const f of world.fighters) {
    if (f.dash > 0 && f.dashKind === 'dash') ram(f, world);
    else if (isStriking(f)) {
      if (swingOf(f).shot) shoot(f, world);
      else strike(f, world);
    }
  }
  for (const f of world.fighters) if (f.kind === 'player') remember(f, world.land);
  stepShots(world, dt);
  stepBosses(world, dt, hurt);
}

const HELD = { a: 'jump', b: 'block' };
const OWN = MOVES.map((moves) => MOVES.map(({ b }) => ({ ...moves, b }))); // the moves of one hero with the special of another
const movesOf = (f) => (f.kind === 'player' ? OWN[f.move][f.power] : HELD);

// Raising a block makes the closest monster go for the blocker, whoever it was after before.
// It stays the same monster until the block is dropped or the monster falls.
function provoke(player, { fighters, events }) {
  if (!player.blocking) {
    player.provoking = null;
    return;
  }
  if (!player.provoking || player.provoking.down > 0) {
    let best = TUNING.tauntRange;
    player.provoking = null;
    for (const f of fighters) {
      const dist = Math.hypot(f.x - player.x, f.z - player.z);
      if (f.kind === 'rock' && f.down === 0 && dist < best && !levelsApart(f, player)) {
        best = dist;
        player.provoking = f;
      }
    }
    if (!player.provoking) return;
    player.provoking.taunter = player;
    emit(events, 'taunt', player.provoking, { by: player });
  }
  // Someone else may have drawn it since; the latest block wins.
  if (player.provoking.taunter === player) player.provoking.taunt = TUNING.tauntTime;
}

function emit(events, type, f, extra) {
  events.push({ type, kind: f.kind, fighter: f, x: f.x, y: f.y, z: f.z, ...extra });
}

function stepFighter(f, input, dt, world) {
  const { land, events } = world;
  const under = land.under(f.x, f.y, f.z);
  const T = TUNING;
  const tick = (key) => { f[key] = Math.max(0, f[key] - dt); };
  const dashed = f.dash, spun = f.spin;
  if (f.freeze === 0) ['comboTime', 'stun', 'safe', 'blockedFlash', 'jumpBuffer', 'attackBuffer', 'specialBuffer', 'coyote', 'dash', 'dashRest', 'spin', 'barred', 'domeless'].forEach(tick);
  const moves = movesOf(f);
  const thrown = THROWN[moves.b]; // what leaves the hand a moment after the press
  const threw = !thrown || f.special >= thrown.throwTime;
  if (f.freeze === 0) f.special += dt;

  if (f.down > 0) {
    tick('down');
    // A heap of rocks waits until nobody is standing next to it.
    if (f.kind === 'rock' && f.spawn.calm) f.down = Math.min(f.down, 4);
    else if (f.kind === 'rock' && f.down < 1 && world.fighters.some((p) => p.kind === 'player' && !levelsApart(p, f) && Math.hypot(p.x - f.x, p.z - f.z) < 10)) f.down = 1;
    if (f.down === 0) {
      comeBack(f, world);
      emit(events, 'return', f);
    }
    return;
  }

  if (f.ride) {
    // Can only look around. rides.js moves them.
    if (f.ride.kind === 'balloon') f.yaw -= input.x * T.turnSpeed * dt;
    f.speed = 0;
    return;
  }

  if (f.fire) smoulder(f, dt, events);
  if (f.down > 0) return;

  // Presses still count while frozen.
  if (f.freeze > 0) {
    tick('freeze');
    if (input.jump) f.jumpBuffer = BUFFER + f.freeze;
    if (input.attack) f.attackBuffer = ATTACK_BUFFER;
    return;
  }

  if (input.jump) f.jumpBuffer = BUFFER;
  if (input.attack) f.attackBuffer = f.kind === 'player' ? ATTACK_BUFFER : BUFFER;

  if (input.block && !f.blockHeld) f.specialBuffer = BUFFER;
  f.blockHeld = input.block;
  if (!threw && f.special >= thrown.throwTime) (moves.b === 'bomb' ? throwBomb : strikeStorm)(f, world);

  if (dashed > 0 && f.dash === 0 && f.dashKind === 'dash') {
    f.spin = SPIN.time;
    // Slides on a little
    f.pushX = f.dashX * 0.2;
    f.pushZ = f.dashZ * 0.2;
    emit(events, 'spin', f);
  }
  if (spun > SPIN.time - SPIN.strike && f.spin <= SPIN.time - SPIN.strike) blaze(f, world);

  if (f.attackTime >= 0) {
    const { windup, active, recover } = swingOf(f);
    const before = f.attackTime;
    f.attackTime += dt;
    if (f.kind === 'rock' && before < windup && f.attackTime >= windup) {
      const dir = forward(f.yaw);
      emit(events, 'slam', f, { x: f.x + dir.x * 1.9, z: f.z + dir.z * 1.9 });
    }
    if (f.kind === 'player' && !swingOf(f).shot && before < windup && f.attackTime >= windup) emit(events, 'swing', f);
    if (f.kind === 'player' && f.combo === 2 && before < windup && f.attackTime >= windup) emit(events, 'finisher', f);
    if (f.attackTime > windup + active + recover) {
      f.attackTime = -1;
      f.comboTime = f.combo < 2 ? COMBO_PAUSE : 0;
    }
  }

  const inControl = f.stun === 0;
  f.blocking = inControl && moves.b === 'block' && input.block && f.attackTime < 0 && f.dash === 0 && f.domeless === 0;
  if (f.kind === 'player') charge(f, dt, world);

  let move = 0;
  if (inControl) {
    f.yaw -= input.x * T.turnSpeed * dt;
    if (f.seek && f.attackTime >= 0 && f.attackTime < swingOf(f).windup && input.x === 0) {
      const off = Math.atan2(f.x - f.seek.x, f.z - f.seek.z) - f.yaw;
      const left = Math.atan2(Math.sin(off), Math.cos(off));
      if (Math.abs(left) < SEEK.turn) f.yaw += left * (1 - Math.exp(-14 * dt));
    }
    // Stick up is negative y on a gamepad.
    move = -input.y * (f.stats.speed ?? (input.y < 0 ? T.forwardSpeed : T.backwardSpeed));
    if (f.blocking) move *= T.blockMoveScale;
    if (f.wading) move *= T.wadeMoveScale;

    if (f.grounded) {
      f.coyote = COYOTE;
      f.airJumps = 1;
    }
    // Nobody rolls in deep water: there it is a jump for everyone.
    if ((moves.a === 'roll' || moves.a === 'hop') && !f.wading) {
      if (f.jumpBuffer > 0 && f.coyote > 0 && f.dash === 0 && f.dashRest === 0) {
        // Towards the stick, or straight ahead.
        const size = Math.hypot(input.x, input.y);
        const angle = size > 0.2 ? Math.atan2(-input.x, -input.y) : 0;
        startDash(f, f.yaw + angle, moves.a, land);
        f.jumpBuffer = 0;
        emit(events, moves.a, f);
      }
    } else if (f.jumpBuffer > 0 && f.coyote > 0 && !f.blocking) {
      f.vy = T.jumpSpeed;
      f.grounded = false;
      f.jumpBuffer = f.coyote = 0;
      emit(events, 'jump', f);
    } else if (f.jumpBuffer > 0 && f.airJumps > 0 && !f.blocking && moves.a === 'jump') {
      f.vy = moves.airJump ?? T.jumpSpeed;
      f.airJumps -= 1;
      f.jumpBuffer = 0;
      f.gliding = Boolean(moves.glide);
      emit(events, 'airjump', f);
    } else if (f.jumpBuffer > 0 && f.gliding) {
      // Folds the wings to come down sooner.
      f.gliding = false;
      f.jumpBuffer = 0;
    }
    if (f.specialBuffer > 0 && f.dash === 0) {
      if (moves.b === 'dash' && f.special >= DASH.rest) {
        startDash(f, f.yaw, 'dash');
        f.special = f.specialBuffer = 0;
        emit(events, 'dash', f);
      } else if (thrown && f.special >= thrown.rest) {
        f.special = f.specialBuffer = 0;
        f.attackTime = -1;
        if (moves.b === 'storm') emit(events, 'call', f);
      }
    }
    if (f.attackBuffer > 0 && f.attackTime < 0 && !f.blocking && f.dash === 0 && f.spin === 0) {
      f.attackTime = 0;
      f.attackBuffer = 0;
      f.hitThisSwing.clear();
      if (f.kind === 'rock') emit(events, 'windup', f);
      if (f.kind === 'player') {
        f.combo = f.comboTime > 0 ? f.combo + 1 : 0;
        // Used up. Otherwise a finisher cut short by a hit or a dash would lead to a fourth swing.
        f.comboTime = 0;
        const { lunge, shot, reach } = swingOf(f);
        f.seek = shot ? null : aim(f, SEEK.range, world);
        let dir = forward(f.yaw);
        let speed = lunge;
        if (f.seek) {
          // Just far enough to end up in front of it. Friction stops a push of 5 after 1 m.
          const dx = f.seek.x - f.x, dz = f.seek.z - f.z;
          const dist = Math.hypot(dx, dz) || 1;
          const gap = dist - f.seek.stats.radius - reach * 0.45;
          speed = Math.min(12, Math.max(0, gap * 5));
          if (dist > 0.5) dir = { x: dx / dist, z: dz / dist };
        }
        f.pushX += dir.x * speed;
        f.pushZ += dir.z * speed;
      }
    }
  }
  f.speed = move;

  const dir = forward(f.yaw);
  let dx = (dir.x * move + f.pushX) * dt;
  let dz = (dir.z * move + f.pushZ) * dt;
  if (f.dash > 0) {
    dx = f.dashX * dt;
    dz = f.dashZ * dt;
  }
  const length = Math.hypot(dx, dz);
  const from = { x: f.x, y: f.y, z: f.z };
  if (length > 0) {
    const height = (x, z) => land.height(x, z, under);
    const here = height(f.x, f.z);
    const rise = height(f.x + dx, f.z + dz) - here;
    if (rise > STEEPEST * length && f.y < here + Math.max(STEP_UP, rise)) {
      // Too steep: slide along the slope instead of up it.
      const gx = height(f.x + 0.5, f.z) - height(f.x - 0.5, f.z);
      const gz = height(f.x, f.z + 0.5) - height(f.x, f.z - 0.5);
      const g = gx * gx + gz * gz || 1;
      const up = (dx * gx + dz * gz) / g;
      dx -= gx * up;
      dz -= gz * up;
    }
  }
  f.x += dx;
  f.z += dz;
  const drag = Math.exp(-5 * dt);
  f.pushX *= drag;
  f.pushZ *= drag;
  collide(f, land, under);

  f.vy = Math.max(f.gliding ? -moves.glide : -16, f.vy - T.gravity * dt);
  // A dash in the air stays level.
  if (f.dash > 0 && !f.grounded && f.dashKind === 'dash') f.vy = 0;
  const ground = land.height(f.x, f.z, under);
  if (under) {
    // Flying from a high cavern into a low spot: down along the ceiling, not through it.
    const c = land.caves.sample(f.x, f.z);
    if (c.roofed && f.y > c.ceil - f.stats.height) {
      f.y = Math.max(ground, c.ceil - f.stats.height);
      f.vy = Math.min(0, f.vy);
    }
  }
  if (f.vy > 0) {
    const roof = roofOver(f, land, under) - f.stats.height;
    if (f.y + f.vy * dt > roof) f.vy = Math.max(0, Math.min(f.vy, (roof - f.y) / dt));
  }
  f.y = Math.max(f.y + f.vy * dt, ground); // the slope can rise faster than a jump
  const wasGrounded = f.grounded;
  const impact = -f.vy;
  const floor = floorUnder(f, land, under);
  // Stay on the ground when walking down a slope, rather than hopping down it.
  const stick = wasGrounded ? length * STEEPEST * 1.5 + 0.02 : 0;
  f.grounded = f.vy <= 0 && f.y <= floor + stick;
  if (f.grounded) {
    f.y = floor;
    f.vy = 0;
    f.gliding = false;
    if (!wasGrounded && impact > 4) emit(events, 'land', f);
  }

  // A drum throws heroes up, high enough for a roof.
  const drum = f.kind === 'player' && f.grounded && land.drums.find((d) => Math.abs(d.y - f.y) < 0.4 && Math.hypot(d.x - f.x, d.z - f.z) < d.r);
  if (drum) {
    f.vy = drum.speed;
    f.grounded = false;
    f.airJumps = 1;
    f.coyote = f.jumpBuffer = f.dash = 0;
    emit(events, 'bounce', f);
  }

  const wet = f.kind === 'player' && land.waters.some((w) => Boolean(w.under) === land.under(f.x, f.y, f.z) && f.y < w.y - 0.05 && Math.hypot(w.x - f.x, w.z - f.z) < w.r);
  if (wet !== f.wading) emit(events, 'splash', f, { size: wet ? Math.min(1, 0.4 + impact / 10) : 0.4 });
  f.wading = wet;

  if (f.kind === 'player' && land.gates?.hold(f, from)) f.barred = 0.4;

  if (f.kind === 'player') {
    const out = land.lava(f.x, f.y, f.z);
    if (out) burn(f, out, events);
  }
}

// How much the ground rises on the way, for each metre: the steepest line up to any point of it, or down to its end.
// What is too steep to walk up is a wall, and stays out of it.
function slopeAhead(f, dir, reach, land) {
  const under = land.under(f.x, f.y, f.z), start = land.height(f.x, f.z, under), steps = 6;
  let last = start, most = -Infinity, to = 0;
  for (let i = 1; i <= steps; i++) {
    const far = (reach * i) / steps, height = land.height(f.x + dir.x * far, f.z + dir.z * far, under);
    if (height - last > (STEEPEST * reach) / steps) return Math.max(0, most);
    last = height;
    to = (height - start) / far;
    most = Math.max(most, to);
  }
  return most > 0 ? most : to;
}

const DASHES = { roll: ROLL, hop: HOP, dash: DASH };
function startDash(f, yaw, kind, land) {
  const { time, speed, rest, up } = DASHES[kind];
  const dir = forward(yaw);
  f.dashKind = kind;
  let along = 1; // share of the speed that is left for the way ahead
  if (up) {
    const slope = slopeAhead(f, dir, speed * time, land);
    along = 1 / Math.hypot(1, slope);
    // Up a hill, high enough to come down at the end of the hop and not in the middle. Down a hill, a little lower.
    f.vy = slope > 0 ? up + slope * speed * along : Math.max(up * 0.5, up + slope * speed * 0.5);
    f.grounded = false;
    f.coyote = 0;
  }
  f.dash = time;
  f.dashRest = time + rest;
  f.dashX = dir.x * speed * along;
  f.dashZ = dir.z * speed * along;
  f.pushX = f.pushZ = 0;
  f.attackTime = -1;
  f.blocking = false;
  f.hitThisSwing.clear();
}

// Lava throws players back out. It costs a heart, unless they were hurt a moment ago.
function burn(f, out, events) {
  f.vy = 9;
  f.grounded = false;
  f.pushX = out.x * 12;
  f.pushZ = out.z * 12;
  f.stun = 0.35;
  f.attackTime = -1;
  f.dash = f.spin = 0;
  f.gliding = f.blocking = false;
  emit(events, 'burn', f);
  if (f.safe > 0) return;
  f.safe = f.stats.safeAfterHit;
  loseHeart(f, events);
}

function loseHeart(f, events, count = 1) {
  f.hearts -= count;
  if (f.hearts > 0) return;
  f.down = f.stats.downTime;
  // Lies still from now on. Otherwise the shiver of the last blow would never end.
  f.freeze = f.stun = f.speed = f.pushX = f.pushZ = 0;
  f.attackTime = -1;
  f.dash = f.spin = f.charge = 0;
  f.fire = null;
  f.gliding = f.blocking = false;
  emit(events, 'down', f);
}

/** Distance from a point to the side of an obstacle (negative inside), and the direction out of it. */
export function edgeOf(c, x, z) {
  let dx = x - c.x;
  let dz = z - c.z;
  if (c.r !== undefined) {
    const d = Math.hypot(dx, dz);
    return { dist: d - c.r, x: d > 0 ? dx / d : 1, z: d > 0 ? dz / d : 0 };
  }
  // A box, possibly turned. Work in its own directions, then turn the answer back.
  const cos = Math.cos(c.yaw ?? 0), sin = Math.sin(c.yaw ?? 0);
  const lx = dx * cos - dz * sin;
  const lz = dx * sin + dz * cos;
  const ox = Math.abs(lx) - c.w / 2;
  const oz = Math.abs(lz) - c.d / 2;
  let nx, nz, dist;
  if (ox <= 0 && oz <= 0) {
    [nx, nz] = ox > oz ? [Math.sign(lx) || 1, 0] : [0, Math.sign(lz) || 1];
    dist = Math.max(ox, oz);
  } else {
    nx = Math.max(0, ox) * Math.sign(lx);
    nz = Math.max(0, oz) * Math.sign(lz);
    dist = Math.hypot(nx, nz);
    nx /= dist;
    nz /= dist;
  }
  return { dist, x: nx * cos + nz * sin, z: -nx * sin + nz * cos };
}

/** The height of an obstacle at a point. A pointed roof rises from its edge (top) to the middle (peak). */
export function topOf(c, x, z) {
  if (c.peak === undefined) return c.top;
  return c.peak - (c.peak - c.top) * Math.min(1, Math.max(0, Math.hypot(x - c.x, z - c.z) - 0.4) / (c.r - 0.4));
}

const stepOnto = (c) => (c.peak === undefined ? STEP_UP : CLIMB);

function floorUnder(f, land, under) {
  let floor = land.height(f.x, f.z, under);
  for (const c of land.near(f.x, f.z, under)) {
    const top = topOf(c, f.x, f.z);
    if (!c.endless && top <= f.y + stepOnto(c) && top > floor && edgeOf(c, f.x, f.z).dist < f.stats.radius * 0.8) floor = top;
  }
  return floor;
}

/** The height of whatever is above a fighter: a ceiling, or a floor up in the air. */
function roofOver(f, land, under) {
  let roof = Infinity;
  if (under) {
    const c = land.caves.sample(f.x, f.z);
    if (c.roofed) roof = c.ceil;
  }
  for (const c of land.near(f.x, f.z, under)) {
    if (c.bottom >= f.y + f.stats.height * 0.9 && c.bottom < roof && edgeOf(c, f.x, f.z).dist < f.stats.radius * 0.5) roof = c.bottom;
  }
  return roof;
}

/** under: in a cave, where the walls hold everyone in. */
function collide(f, land, under = land.under(f.x, f.y, f.z)) {
  const { radius } = f.stats;
  if (under) {
    for (let i = 0; i < 3; i++) {
      const c = land.caves.sample(f.x, f.z);
      if (!c.roofed || c.d < -radius) break;
      const out = land.caves.away(f.x, f.z);
      f.x += out.x * (c.d + radius);
      f.z += out.z * (c.d + radius);
    }
  }
  for (const c of land.near(f.x, f.z, under)) {
    if (f.y >= topOf(c, f.x, f.z) - stepOnto(c) || f.y + f.stats.height * 0.9 <= c.bottom) continue;
    const { dist, x, z } = edgeOf(c, f.x, f.z);
    if (dist >= radius) continue;
    f.x += x * (radius - dist);
    f.z += z * (radius - dist);
  }
  const away = Math.hypot(f.x, f.z);
  if (away > land.radius) {
    f.x *= land.radius / away;
    f.z *= land.radius / away;
  }
  if (f.kind === 'rock' && !f.spawn.anywhere) {
    // Monsters never get into a village.
    for (const { x, z, r, under: below = false } of land.havens) {
      const d = Math.hypot(f.x - x, f.z - z);
      if (below !== under || d >= r + radius) continue;
      const k = (r + radius) / (d || 1);
      f.x = x + (f.x - x) * k;
      f.z = z + (f.z - z) * k;
    }
  }
}

function separate({ fighters, land }) {
  for (let i = 0; i < fighters.length; i++) {
    for (let j = i + 1; j < fighters.length; j++) {
      const a = fighters[i];
      const b = fighters[j];
      if (a.down > 0 || b.down > 0 || a.ride || b.ride || a.dash > 0 || b.dash > 0 || tooFarApart(a, b)) continue;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const dist = Math.hypot(dx, dz);
      const overlap = a.stats.radius + b.stats.radius - dist;
      if (overlap <= 0) continue;
      const nx = dist > 0 ? dx / dist : 1;
      const nz = dist > 0 ? dz / dist : 0;
      // A rock monster is heavy: others get pushed aside, it does not.
      const shareA = a.kind === b.kind ? 0.5 : a.kind === 'rock' ? 0 : b.kind === 'rock' ? 1 : 0.5;
      a.x -= nx * overlap * shareA; a.z -= nz * overlap * shareA;
      b.x += nx * overlap * (1 - shareA); b.z += nz * overlap * (1 - shareA);
      for (const f of [a, b]) {
        const under = land.under(f.x, f.y, f.z);
        collide(f, land, under);
        f.y = Math.max(f.y, land.height(f.x, f.z, under)); // pushed uphill
      }
    }
  }
}

/** True when a hill or the ground lies between them: one is in a cave below the other. */
const levelsApart = (a, b) => Math.abs(a.y - b.y) > 5;

// True when one is standing above the other's head.
function tooFarApart(a, b) {
  return a.y > b.y + b.stats.height || b.y > a.y + a.stats.height;
}

function strike(attacker, { fighters, events }) {
  const dir = forward(attacker.yaw);
  const { reach, arc, hurts = 1, push = 1 } = swingOf(attacker);
  const { reachUp } = attacker.stats;
  for (const target of fighters) {
    // Players are a team, and nobody can hurt a villager.
    if (target.kind === attacker.kind || target.kind === 'villager' || attacker.hitThisSwing.has(target)) continue;
    if (target.down > 0 || target.safe > 0 || target.dash > 0 || target.spin > 0 || target.ride) continue;
    const dx = target.x - attacker.x;
    const dz = target.z - attacker.z;
    const dist = Math.hypot(dx, dz) || 0.001;
    if (dist > reach + target.stats.radius) continue;
    if (target.y - attacker.y > reachUp || attacker.y > target.y + target.stats.height) continue;
    const nx = dx / dist;
    const nz = dz / dist;
    if (nx * dir.x + nz * dir.z < arc) continue;

    attacker.hitThisSwing.add(target);
    // Where the blow lands, for effects.
    const edge = dist - target.stats.radius * 0.8;
    const spot = {
      x: attacker.x + nx * edge,
      y: Math.max(attacker.y, target.y) + 1,
      z: attacker.z + nz * edge,
    };
    if (target.blocking) {
      // Blocked: no heart lost, and the attacker is dazed.
      target.blockedFlash = 0.25;
      target.pushX = nx * 4;
      target.pushZ = nz * 4;
      attacker.stun = attacker.stats.dazed ?? 0.3;
      attacker.attackTime = -1;
      emit(events, 'block', target, spot);
      return;
    }

    hurt(target, attacker, { nx, nz, spot, hurts, push, close: true }, events);
  }
}

function hurt(target, by, { nx, nz, spot, hurts, push, close = false }, events) {
  target.freeze = target.kind === 'player' ? 0.08 : FREEZE[Math.min(3, hurts)] * (close ? 1 : 0.7);
  if (close) by.freeze = Math.max(by.freeze, by.kind === 'rock' ? 0.08 : FREEZE[Math.min(3, hurts)]);
  const { knockback, hitStun, safeAfterHit } = target.stats;
  target.safe = safeAfterHit;
  target.pushX = nx * knockback * push;
  target.pushZ = nz * knockback * push;
  if (hitStun > 0) {
    target.stun = hitStun;
    target.attackTime = -1;
    target.gliding = target.blocking = false;
    target.vy = 4;
    target.grounded = false;
  }
  emit(events, 'hit', target, { ...spot, by, hurts, nx, nz, close });
  loseHeart(target, events, hurts);
}

// Blinx's dash cuts every monster it reaches, once. One that is in the way stops him, and he goes straight into the whirl.
// One behind him doesn't, so he can still dash away from it.
function ram(f, { fighters, events }) {
  let stopped = false;
  for (const target of fighters) {
    if (target.kind !== 'rock' || target.down > 0 || f.hitThisSwing.has(target) || tooFarApart(f, target)) continue;
    const dx = target.x - f.x, dz = target.z - f.z;
    const dist = Math.hypot(dx, dz) || 0.001;
    if (dist > DASH.reach + target.stats.radius) continue;
    f.hitThisSwing.add(target);
    const spot = { x: (f.x + target.x) / 2, y: Math.max(f.y, target.y) + 1, z: (f.z + target.z) / 2 };
    hurt(target, f, { nx: dx / dist, nz: dz / dist, spot, hurts: DASH.hurts, push: DASH.push }, events);
    if (dx * f.dashX + dz * f.dashZ > 0) stopped = true;
  }
  if (!stopped) return;
  f.dash = Number.EPSILON; // over in the next step, which starts the whirl
  f.dashX = f.dashZ = 0;
}

// The monster a hero is facing: close ones and ones straight ahead come first.
function aim(f, range, { fighters, land }) {
  const dir = forward(f.yaw);
  let target = null;
  let best = Infinity;
  for (const r of fighters) {
    if (r.kind !== 'rock' || r.down > 0) continue;
    const dx = r.x - f.x, dz = r.z - f.z;
    const dist = Math.hypot(dx, dz) || 0.001;
    const facing = (dx * dir.x + dz * dir.z) / dist;
    const score = dist * (2 - facing);
    if (dist > range || facing < 0.4 || score >= best || !canSee(f, r, dist, land)) continue;
    best = score;
    target = r;
  }
  return target;
}

function canSee(f, r, dist, land) {
  for (let d = 1; d < dist - r.stats.radius; d++) {
    const t = d / dist;
    if (land.solid(mix(f.x, r.x, t), mix(f.y + 1, r.y + 1.8, t), mix(f.z, r.z, t), 0.1)) return false;
  }
  return true;
}

const mix = (a, b, t) => a + (b - a) * t;

// Sends out the shots of a swing, once.
function shoot(f, world) {
  if (f.hitThisSwing.has(f)) return;
  f.hitThisSwing.add(f);
  const { shot, fan, hurts } = swingOf(f);
  const { speed, range, push } = SHOTS[shot];
  const target = aim(f, range, world);
  const ahead = forward(f.yaw);
  const from = { x: f.x + ahead.x * 0.8, y: f.y + 0.85, z: f.z + ahead.z * 0.8 };
  const toward = target ? Math.atan2(f.x - target.x, f.z - target.z) : f.yaw;
  fan.forEach((side, i) => {
    // Without a target, shots spread out less.
    const turn = target ? side : side * 0.25;
    const dir = forward(toward + turn);
    const rise = shot === 'magic' ? 2 + (i % 2) * 2 : 0;
    world.shots.push({ kind: shot, by: f, target, hurts, push, ...from, vx: dir.x * speed, vy: target ? rise : 0, vz: dir.z * speed, age: 0 });
  });
  emit(world.events, 'shoot', f, { ...from, shot });
}

function throwBomb(f, world) {
  const target = aim(f, BOMB.range, world);
  const dir = forward(f.yaw);
  const from = { x: f.x + dir.x * 0.4, y: f.y + 1.1, z: f.z + dir.z * 0.4 };
  const goal = { x: target?.x ?? f.x + dir.x * 6.5, z: target?.z ?? f.z + dir.z * 6.5 };
  goal.y = target ? target.y + 0.5 : world.land.floorAt(goal.x, f.y, goal.z);
  const t = BOMB.flight;
  world.shots.push({
    kind: 'bomb', by: f, target: null, hurts: BOMB.hurts, push: BOMB.push, ...from, age: 0,
    vx: (goal.x - from.x) / t, vy: (goal.y - from.y) / t + (BOMB.gravity * t) / 2, vz: (goal.z - from.z) / t,
  });
  emit(world.events, 'throw', f, from);
}

/** The lightning that Sledge called. */
export function strikeStorm(f, world) {
  const { land, events } = world;
  const y = floorUnder(f, land, land.under(f.x, f.y, f.z));
  emit(events, 'storm', f, { y, high: f.y > y + 0.5, from: f.y });
  blastAround(f, y, STORM, world);
}

// Muddletop's dome gathers magic for as long as it is up. Every third of the way shows.
function charge(f, dt, world) {
  const before = f.charge, third = NOVA.hold / 3;
  f.charge = f.blocking && f.special >= NOVA.rest - NOVA.hold ? before + dt : 0;
  if (f.charge >= NOVA.hold) {
    f.charge = f.special = 0;
    f.blocking = false;
    f.domeless = NOVA.gone;
    emit(world.events, 'nova', f);
    blastAround(f, f.y, NOVA, world);
  } else if (Math.floor(f.charge / third) > Math.floor(before / third)) emit(world.events, 'charge', f, { count: Math.floor(f.charge / third) });
}

// The whirl at the end of Blinx's dash sets everyone around him on fire.
function blaze(f, world) {
  emit(world.events, 'blaze', f);
  for (const r of blastAround(f, f.y, SPIN, world)) if (r.down === 0) r.fire = { by: f, times: FIRE.times, next: FIRE.every };
}

function smoulder(f, dt, events) {
  f.fire.next -= dt;
  if (f.fire.next > 0) return;
  f.fire.next += FIRE.every;
  emit(events, 'singe', f);
  if (--f.fire.times === 0) f.fire = null;
  loseHeart(f, events);
}

// Hurts every monster around a hero, measured from the height y. Like bombs, it does nothing to anyone else. Returns the monsters.
function blastAround(f, y, { blast, hurts, push, daze = 0, chase = 0 }, { fighters, events }) {
  const found = [];
  for (const r of fighters) {
    if (r.kind !== 'rock' || r.down > 0 || Math.abs(r.y - y) > 3) continue;
    const dx = r.x - f.x, dz = r.z - f.z;
    const dist = Math.hypot(dx, dz) || 0.001;
    if (dist > blast + r.stats.radius + (f.hitThisSwing.has(r) ? chase : 0)) continue;
    notice(r, f);
    hurt(r, f, { nx: dx / dist, nz: dz / dist, spot: { x: r.x, y: r.y + 1.6, z: r.z }, hurts, push }, events);
    found.push(r);
    if (daze === 0 || r.boss) continue;
    r.stun = Math.max(r.stun, daze);
    r.attackTime = -1;
  }
  return found;
}

function stepShots(world, dt) {
  const { fighters, land, events } = world;
  world.shots = world.shots.filter((s) => {
    s.age += dt;
    if (s.kind === 'bomb') s.vy -= BOMB.gravity * dt;
    else if (s.target?.down === 0) {
      // Bend towards the target, more and more, so it never circles.
      const { speed, turn } = SHOTS[s.kind];
      const dx = s.target.x - s.x, dy = s.target.y + s.target.stats.height * 0.55 - s.y, dz = s.target.z - s.z;
      const k = 1 - Math.exp(-turn * (0.4 + s.age * 3) * dt);
      const far = Math.hypot(dx, dy, dz) || 1;
      s.vx = mix(s.vx, (dx / far) * speed, k);
      s.vy = mix(s.vy, (dy / far) * speed, k);
      s.vz = mix(s.vz, (dz / far) * speed, k);
    }
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.z += s.vz * dt;

    const hit = fighters.find((r) => r.kind === 'rock' && r.down === 0
      && Math.hypot(r.x - s.x, r.z - s.z) < r.stats.radius + 0.2 && s.y > r.y - 0.2 && s.y < r.y + r.stats.height + 0.2);
    if (s.kind === 'bomb') {
      if (!hit && !land.solid(s.x, s.y, s.z, 0.15) && s.age < 4) return true;
      explode(s, world);
      return false;
    }
    if (hit) {
      const speed = Math.hypot(s.vx, s.vz) || 1;
      notice(hit, s.by);
      hurt(hit, s.by, { nx: s.vx / speed, nz: s.vz / speed, spot: { x: s.x, y: s.y, z: s.z }, hurts: s.hurts, push: s.push }, events);
      return false;
    }
    if (s.age < 1.6 && !land.solid(s.x, s.y, s.z, 0.1)) return true;
    events.push({ type: 'fizzle', shot: s.kind, x: s.x, y: s.y, z: s.z });
    return false;
  });
}

// Bombs only hurt monsters.
function explode(s, { fighters, events }) {
  events.push({ type: 'boom', x: s.x, y: s.y, z: s.z });
  for (const r of fighters) {
    if (r.kind !== 'rock' || r.down > 0) continue;
    const dx = r.x - s.x, dz = r.z - s.z;
    const dist = Math.hypot(dx, dz) || 0.001;
    if (dist > BOMB.blast + r.stats.radius || Math.abs(r.y + 1 - s.y) > BOMB.blast) continue;
    notice(r, s.by);
    hurt(r, s.by, { nx: dx / dist, nz: dz / dist, spot: { x: r.x, y: r.y + 1.2, z: r.z }, hurts: s.hurts, push: s.push }, events);
  }
}

// A monster hit from far away comes after whoever did it, unless a block already draws it.
function notice(rock, by) {
  if (rock.taunter) return;
  rock.taunter = by;
  rock.taunt = TUNING.tauntTime;
}

// Heroes come back right where they fell, or as close to it as there is room without a monster beside them. Monsters pull themselves together where they fell.
const CLEAR = 9.5; // metres from any monster, a little more than they see
const STEPS = 60; // so many places where a hero has walked are remembered, this many metres apart:
const STRIDE = 1.5;
const LOOK = 20; // how far around the spot to look, in metres

// Where the heroes have walked lately. From all of these there is a way on, whatever the place is like: a roof, an island, the cap of a mushroom.
function remember(f, land) {
  if (!f.grounded || f.down > 0 || f.ride) return;
  const last = f.steps.at(-1);
  if (last && Math.hypot(last.x - f.x, last.y - f.y, last.z - f.z) < STRIDE) return;
  if (hot(land, f.x, f.y, f.z)) return;
  f.steps.push({ x: f.x, y: f.y, z: f.z });
  if (f.steps.length > STEPS) f.steps.shift();
}

const hot = (land, x, y, z) => [[0, 0], [1.2, 0], [-1.2, 0], [0, 1.2], [0, -1.2]].some(([dx, dz]) => land.lava(x + dx, y, z + dz));

// Free places on the ground around a spot, the closest first, each with a way to it on foot from there
function* around({ x, y, z }, land) {
  const under = land.under(x, y, z), start = land.height(x, z, under);
  if (Math.abs(start - y) > 2) return; // up on something: only the places the hero has walked on
  const seen = new Set(['0,0']), queue = [[0, 0, start]];
  for (const [dx, dz, floor] of queue) { // grows while it runs
    const px = x + dx, pz = z + dz;
    if (!hot(land, px, floor, pz)) yield { x: px, y: floor, z: pz };
    for (const [nx, nz] of [[dx + 1, dz], [dx - 1, dz], [dx, dz + 1], [dx, dz - 1]]) {
      const key = `${nx},${nz}`;
      if (seen.has(key) || Math.hypot(nx, nz) > LOOK) continue;
      seen.add(key);
      const next = land.height(x + nx, z + nz, under);
      if (Math.abs(next - floor) > 1.1 || land.under(x + nx, next, z + nz) !== under || land.solid(x + nx, next + 1.2, z + nz, 0.5) || !(land.gates?.isOpen(x + nx, next, z + nz) ?? true)) continue;
      queue.push([nx, nz, next]);
    }
  }
}

function comeBack(f, { land, fighters }) {
  const { x, y, z, yaw, steps } = f;
  Object.assign(f, createFighter(f.kind, f.spawn, f.hero, f.build), { safe: 3, player: f.player, steps });
  if (f.boss) return; // in the middle of its lair, with all of its hearts
  if (f.kind === 'rock') {
    Object.assign(f, { x, y, z, yaw, safe: 2 });
    return;
  }
  const foes = fighters.filter((r) => r.kind === 'rock' && r.down === 0 && !r.spawn.calm);
  // How much closer a monster is than it should be
  const crowded = (p) => Math.max(0, ...foes.filter((r) => Math.abs(r.y - p.y) < 5).map((r) => CLEAR - STATS.rock.radius + r.stats.radius - Math.hypot(r.x - p.x, r.z - p.z)));
  const far = (p) => Math.hypot(p.x - x, (p.y - y) * 2, p.z - z) + crowded(p) * 20;
  let best = steps.reduce((a, p) => (far(p) < far(a) ? p : a), steps[0] ?? { x, y, z });
  for (const p of around({ x, y, z }, land)) {
    if (far(p) < far(best)) best = p;
    if (crowded(p) === 0) break;
  }
  Object.assign(f, best);
  // Looks back to where it happened
  f.yaw = Math.hypot(f.x - x, f.z - z) > 1 ? Math.atan2(f.x - x, f.z - z) : yaw;
}

// Villagers stroll about near home, and stop to face a hero who comes close.
function villagerInput(f, { fighters }, dt) {
  f.rest = Math.max(0, f.rest - dt);
  f.talking = null;
  let best = f.stats.hears;
  for (const p of fighters) {
    if (p.kind !== 'player' || p.down > 0 || Math.abs(p.y - f.y) > 2) continue;
    const dist = Math.hypot(p.x - f.x, p.z - f.z);
    if (dist < best) { best = dist; f.talking = p; }
  }
  if (f.talking) return { ...NEUTRAL, x: steer(f, f.talking).x };
  if (f.spawn.stays) return NEUTRAL;
  if (!f.wander) {
    if (f.rest > 0) return NEUTRAL;
    const a = Math.random() * Math.PI * 2;
    const d = Math.random() * (f.spawn.roam ?? f.stats.roam);
    f.wander = { x: f.spawn.x + Math.sin(a) * d, z: f.spawn.z + Math.cos(a) * d };
    f.rest = 8; // gives up if something is in the way
  }
  const { x, dist, diff } = steer(f, f.wander);
  if (dist < 0.5 || f.rest === 0) {
    f.wander = null;
    f.rest = 1.5 + Math.random() * 5;
    return NEUTRAL;
  }
  return { ...NEUTRAL, x, y: Math.abs(diff) < 0.7 ? -1 : 0 };
}

// Stick position that turns towards a goal, with the distance and the angle left to turn.
function steer(f, goal) {
  const dx = goal.x - f.x, dz = goal.z - f.z;
  const wanted = Math.atan2(-dx, -dz);
  const diff = Math.atan2(Math.sin(wanted - f.yaw), Math.cos(wanted - f.yaw));
  return { x: Math.max(-0.7, Math.min(0.7, -diff * 2)), dist: Math.hypot(dx, dz), diff };
}

// Rock monsters walk to the nearest player they can see, then wind up a slow slam.
function rockInput(f, { fighters, land }, dt) {
  const inVillage = (p) => !f.spawn.anywhere && land.safe(p.x, p.y, p.z);
  f.rest = Math.max(0, f.rest - dt);
  f.taunt = Math.max(0, f.taunt - dt);
  if (f.taunt === 0 || f.taunter?.down > 0 || (f.taunter && inVillage(f.taunter))) f.taunter = null;
  if (f.attackTime >= 0 || f.spawn.calm) return NEUTRAL;

  let target = f.taunter;
  let best = f.spawn.siege ? 24 : f.stats.sight;
  for (const p of fighters) {
    if (f.taunter) break;
    if (p.kind !== 'player' || p.down > 0 || p.ride || levelsApart(p, f) || inVillage(p)) continue;
    if (Math.hypot(p.x - f.spawn.x, p.z - f.spawn.z) > f.stats.roam * (f.spawn.siege ? 2 : 1)) continue;
    const dist = Math.hypot(p.x - f.x, p.z - f.z);
    if (dist < best) { best = dist; target = p; }
  }

  const { x, dist, diff } = steer(f, target ?? f.spawn);
  if (!target && dist < 0.8) return NEUTRAL;
  const inReach = target !== null && dist < f.stats.reach + 0.1;
  const attack = inReach && f.rest === 0 && Math.abs(diff) < 0.4;
  if (attack) f.rest = f.stats.windup + f.stats.active + f.stats.recover + f.stats.rest;
  return { ...NEUTRAL, x, y: !inReach && Math.abs(diff) < 0.9 ? -1 : 0, attack };
}
