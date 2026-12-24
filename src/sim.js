// Game rules only: no rendering and no browser APIs, so it can run under Node.
// Yaw 0 faces -Z. Turning left increases yaw.

export const TUNING = {
  forwardSpeed: 7,
  backwardSpeed: 4,
  turnSpeed: 2.8, // radians per second at full stick
  gravity: 24,
  jumpSpeed: 8.6, // peaks near 1.5 m: one jump per 1 m step
  airJumpSpeed: 8.2, // the second jump
  tauntRange: 14, // how far away a block can draw a monster
  tauntTime: 4, // seconds it stays interested after the block ends
  blockMoveScale: 0.35,
};

// reach is measured from the attacker's centre to the edge of the target.
// arc is a minimum dot product: 0.35 is roughly 70 degrees either side.
// reachUp is how far above the attacker's feet a target can stand and still be hit.
export const STATS = {
  player: {
    radius: 0.5, height: 1.6, hearts: 3,
    windup: 0.1, active: 0.15, recover: 0.2, reach: 1.7, arc: 0.35, reachUp: 1.6,
    knockback: 11, hitStun: 0.3, safeAfterHit: 0.7, downTime: 2,
  },
  rock: {
    radius: 1.1, height: 2.8, hearts: 5,
    windup: 0.8, active: 0.15, recover: 0.8, reach: 2.3, arc: 0.3, reachUp: 1.3,
    // Too heavy to be knocked around or interrupted. Blocking its slam dazes it.
    knockback: 3, hitStun: 0, safeAfterHit: 0.3, downTime: 6,
    speed: 2.2, sight: 7.5, dazed: 1.6, rest: 1,
  },
};

export const ARENA_HALF = 18;
const STEP_UP = 0.3;
const BUFFER = 0.12; // a press slightly too early still counts
const COYOTE = 0.1; // a jump slightly after leaving a ledge still counts

// x, z: centre. w, d: full size. h: height above the ground.
export const BLOCKS = [
  { x: 0, z: 0, w: 5, d: 5, h: 1 },
  { x: 0, z: 0, w: 2.4, d: 2.4, h: 2 },
  { x: -10, z: -6, w: 3, d: 3, h: 1 },
  { x: 10, z: 6, w: 3, d: 3, h: 1 },
  { x: -10, z: 8, w: 6, d: 1.5, h: 1.4 },
  { x: 10, z: -8, w: 6, d: 1.5, h: 1.4 },
];

export const PLAYER_SPAWNS = [
  { x: -4, z: 13, yaw: 0 },
  { x: 4, z: 13, yaw: 0 },
  { x: -4, z: -13, yaw: Math.PI },
  { x: 4, z: -13, yaw: Math.PI },
];

const GNOME = 3;

const ROCK_SPAWNS = [
  { x: -8, z: 1, yaw: Math.PI },
  { x: 8, z: -1, yaw: 0 },
  { x: 0, z: -6, yaw: 0 },
];

const NEUTRAL = { x: 0, y: 0, jump: false, attack: false, block: false };

export const forward = (yaw) => ({ x: -Math.sin(yaw), z: -Math.cos(yaw) });

/** hero: which of the four characters a player is. Only the gnome's dome changes the rules. */
export function createFighter(kind, spawn, hero = 0) {
  return {
    kind, // 'player' or 'rock'
    stats: STATS[kind],
    spawn,
    hero,
    blocksAllRound: kind === 'player' && hero === GNOME,
    x: spawn.x, y: 0, z: spawn.z, yaw: spawn.yaw,
    vy: 0, pushX: 0, pushZ: 0,
    grounded: true, blocking: false, speed: 0,
    hearts: STATS[kind].hearts,
    attackTime: -1, // seconds into the swing, or -1 when not swinging
    hitThisSwing: new Set(),
    jumpBuffer: 0, attackBuffer: 0, coyote: 0, airJumps: 1,
    stun: 0, safe: 0, down: 0, rest: 0, taunter: null, taunt: 0, provoking: null, blockedFlash: 0,
  };
}

export function createWorld() {
  return { fighters: ROCK_SPAWNS.map((spawn) => createFighter('rock', spawn)), events: [] };
}

export function isStriking(f) {
  return f.attackTime >= f.stats.windup && f.attackTime < f.stats.windup + f.stats.active;
}

/**
 * inputs: Map of fighter -> { x, y, jump, attack, block }. jump/attack are true on the press only.
 * Things worth showing (jump, land, slam, hit, block, down, return) are added to world.events.
 */
export function step(world, inputs, dt) {
  for (const f of world.fighters) {
    const input = f.kind === 'rock' ? rockInput(f, world, dt) : inputs.get(f) ?? NEUTRAL;
    stepFighter(f, input, dt, world.events);
  }
  for (const f of world.fighters) if (f.kind === 'player') provoke(f, world);
  separate(world.fighters);
  for (const f of world.fighters) if (isStriking(f)) strike(f, world);
}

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
      if (f.kind === 'rock' && f.down === 0 && dist < best) {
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

function stepFighter(f, input, dt, events) {
  const T = TUNING;
  const tick = (key) => { f[key] = Math.max(0, f[key] - dt); };
  ['stun', 'safe', 'blockedFlash', 'jumpBuffer', 'attackBuffer', 'coyote'].forEach(tick);

  if (f.down > 0) {
    tick('down');
    if (f.down === 0) {
      respawn(f);
      emit(events, 'return', f);
    }
    return;
  }

  if (input.jump) f.jumpBuffer = BUFFER;
  if (input.attack) f.attackBuffer = BUFFER;

  if (f.attackTime >= 0) {
    const { windup, active, recover } = f.stats;
    const before = f.attackTime;
    f.attackTime += dt;
    if (f.kind === 'rock' && before < windup && f.attackTime >= windup) {
      const dir = forward(f.yaw);
      emit(events, 'slam', f, { x: f.x + dir.x * 1.9, z: f.z + dir.z * 1.9 });
    }
    if (f.attackTime > windup + active + recover) f.attackTime = -1;
  }

  const inControl = f.stun === 0;
  f.blocking = inControl && input.block && f.attackTime < 0;

  let move = 0;
  if (inControl) {
    f.yaw -= input.x * T.turnSpeed * dt;
    // Stick up is negative y on a gamepad.
    move = -input.y * (f.stats.speed ?? (input.y < 0 ? T.forwardSpeed : T.backwardSpeed));
    if (f.blocking) move *= T.blockMoveScale;

    if (f.grounded) {
      f.coyote = COYOTE;
      f.airJumps = 1;
    }
    if (f.jumpBuffer > 0 && f.coyote > 0 && !f.blocking) {
      f.vy = T.jumpSpeed;
      f.grounded = false;
      f.jumpBuffer = f.coyote = 0;
      emit(events, 'jump', f);
    } else if (f.jumpBuffer > 0 && f.airJumps > 0 && !f.blocking) {
      f.vy = T.airJumpSpeed;
      f.airJumps -= 1;
      f.jumpBuffer = 0;
      emit(events, 'airjump', f);
    }
    if (f.attackBuffer > 0 && f.attackTime < 0 && !f.blocking) {
      f.attackTime = 0;
      f.attackBuffer = 0;
      f.hitThisSwing.clear();
    }
  }
  f.speed = move;

  const dir = forward(f.yaw);
  f.x += (dir.x * move + f.pushX) * dt;
  f.z += (dir.z * move + f.pushZ) * dt;
  const drag = Math.exp(-5 * dt);
  f.pushX *= drag;
  f.pushZ *= drag;
  collideWalls(f);

  f.vy = Math.max(-16, f.vy - T.gravity * dt);
  f.y += f.vy * dt;
  const wasGrounded = f.grounded;
  const impact = -f.vy;
  const floor = floorUnder(f);
  f.grounded = f.vy <= 0 && f.y <= floor;
  if (f.grounded) {
    f.y = floor;
    f.vy = 0;
    if (!wasGrounded && impact > 4) emit(events, 'land', f);
  }
}

// Distance from a fighter's centre to the nearest point of a block.
function nearest(f, b) {
  const dx = f.x - Math.min(Math.max(f.x, b.x - b.w / 2), b.x + b.w / 2);
  const dz = f.z - Math.min(Math.max(f.z, b.z - b.d / 2), b.z + b.d / 2);
  return { dx, dz, dist: Math.hypot(dx, dz) };
}

function floorUnder(f) {
  let floor = 0;
  for (const b of BLOCKS) {
    if (b.h <= f.y + STEP_UP && nearest(f, b).dist < f.stats.radius * 0.8) floor = Math.max(floor, b.h);
  }
  return floor;
}

function collideWalls(f) {
  const { radius } = f.stats;
  for (const b of BLOCKS) {
    if (f.y >= b.h - STEP_UP) continue;
    const { dx, dz, dist } = nearest(f, b);
    if (dist >= radius) continue;
    if (dist > 0) {
      f.x += (dx / dist) * (radius - dist);
      f.z += (dz / dist) * (radius - dist);
    } else {
      // Centre is inside the block: leave through the closest side.
      const outX = b.w / 2 + radius - Math.abs(f.x - b.x);
      const outZ = b.d / 2 + radius - Math.abs(f.z - b.z);
      if (outX < outZ) f.x += (f.x < b.x ? -1 : 1) * outX;
      else f.z += (f.z < b.z ? -1 : 1) * outZ;
    }
  }
  const limit = ARENA_HALF - radius;
  f.x = Math.min(limit, Math.max(-limit, f.x));
  f.z = Math.min(limit, Math.max(-limit, f.z));
}

function separate(fighters) {
  for (let i = 0; i < fighters.length; i++) {
    for (let j = i + 1; j < fighters.length; j++) {
      const a = fighters[i];
      const b = fighters[j];
      if (a.down > 0 || b.down > 0 || tooFarApart(a, b)) continue;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const dist = Math.hypot(dx, dz);
      const overlap = a.stats.radius + b.stats.radius - dist;
      if (overlap <= 0) continue;
      const nx = dist > 0 ? dx / dist : 1;
      const nz = dist > 0 ? dz / dist : 0;
      // A rock monster is heavy: players get pushed aside, it does not.
      const shareA = a.kind === b.kind ? 0.5 : a.kind === 'rock' ? 0 : 1;
      a.x -= nx * overlap * shareA; a.z -= nz * overlap * shareA;
      b.x += nx * overlap * (1 - shareA); b.z += nz * overlap * (1 - shareA);
      collideWalls(a);
      collideWalls(b);
    }
  }
}

// True when one is standing above the other's head.
function tooFarApart(a, b) {
  return a.y > b.y + b.stats.height || b.y > a.y + a.stats.height;
}

function strike(attacker, { fighters, events }) {
  const dir = forward(attacker.yaw);
  const { reach, arc, reachUp } = attacker.stats;
  for (const target of fighters) {
    // Players are a team, so only the other kind can be hit.
    if (target.kind === attacker.kind || attacker.hitThisSwing.has(target)) continue;
    if (target.down > 0 || target.safe > 0) continue;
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
    const facing = forward(target.yaw);
    const seesIt = -(nx * facing.x + nz * facing.z) > 0;
    if (target.blocking && (seesIt || target.blocksAllRound)) {
      // Blocked: no heart lost, and the attacker is dazed.
      target.blockedFlash = 0.25;
      target.pushX = nx * 4;
      target.pushZ = nz * 4;
      attacker.stun = attacker.stats.dazed ?? 0.3;
      attacker.attackTime = -1;
      emit(events, 'block', target, spot);
      return;
    }

    const { knockback, hitStun, safeAfterHit, downTime } = target.stats;
    target.hearts -= 1;
    target.safe = safeAfterHit;
    target.pushX = nx * knockback;
    target.pushZ = nz * knockback;
    if (hitStun > 0) {
      target.stun = hitStun;
      target.attackTime = -1;
      target.blocking = false;
      target.vy = 4;
      target.grounded = false;
    }
    emit(events, 'hit', target, { ...spot, by: attacker });
    if (target.hearts <= 0) {
      target.down = downTime;
      target.attackTime = -1;
      emit(events, 'down', target);
    }
  }
}

function respawn(f) {
  Object.assign(f, createFighter(f.kind, f.spawn, f.hero), { safe: 1.5 });
}

// Rock monsters walk to the nearest player they can see, then wind up a slow slam.
function rockInput(f, world, dt) {
  f.rest = Math.max(0, f.rest - dt);
  f.taunt = Math.max(0, f.taunt - dt);
  if (f.taunt === 0 || f.taunter?.down > 0) f.taunter = null;
  if (f.attackTime >= 0) return NEUTRAL;

  let target = f.taunter;
  let best = f.stats.sight;
  for (const p of world.fighters) {
    if (f.taunter) break;
    if (p.kind !== 'player' || p.down > 0) continue;
    const dist = Math.hypot(p.x - f.x, p.z - f.z);
    if (dist < best) { best = dist; target = p; }
  }

  const goal = target ?? f.spawn;
  const dist = Math.hypot(goal.x - f.x, goal.z - f.z);
  if (!target && dist < 0.5) return NEUTRAL;

  const wanted = Math.atan2(-(goal.x - f.x), -(goal.z - f.z));
  const diff = Math.atan2(Math.sin(wanted - f.yaw), Math.cos(wanted - f.yaw));
  const x = Math.max(-0.6, Math.min(0.6, -diff * 2));
  const inReach = target !== null && dist < f.stats.reach + 0.1;
  const attack = inReach && f.rest === 0 && Math.abs(diff) < 0.4;
  if (attack) f.rest = f.stats.windup + f.stats.active + f.stats.recover + f.stats.rest;
  return { ...NEUTRAL, x, y: !inReach && Math.abs(diff) < 0.9 ? -1 : 0, attack };
}
