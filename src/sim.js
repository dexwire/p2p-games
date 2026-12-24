// Game rules only: no rendering and no browser APIs, so it can run under Node.
// Yaw 0 faces -Z. Turning left increases yaw.

export const TUNING = {
  forwardSpeed: 7,
  backwardSpeed: 4,
  turnSpeed: 2.8, // radians per second at full stick
  gravity: 24,
  jumpSpeed: 8.6, // peaks near 1.5 m: one jump per 1 m step
  blockMoveScale: 0.35,
  attackReach: 2.2,
  attackArc: 0.35, // minimum dot product, so roughly 70 degrees either side
  attackActive: 0.15,
  attackRecover: 0.2,
  maxHearts: 3,
};

export const ARENA_HALF = 18;
const RADIUS = 0.5;
const HEIGHT = 1.6;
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

const NEUTRAL = { x: 0, y: 0, jump: false, attack: false, block: false };

export const forward = (yaw) => ({ x: -Math.sin(yaw), z: -Math.cos(yaw) });

export function createFighter(kind, spawn) {
  return {
    kind, // 'player', 'dummy' (stands still) or 'bonker' (swings at players)
    spawn,
    windup: kind === 'bonker' ? 0.6 : 0.08,
    x: spawn.x, y: 0, z: spawn.z, yaw: spawn.yaw,
    vy: 0, pushX: 0, pushZ: 0,
    grounded: true, blocking: false, speed: 0,
    hearts: TUNING.maxHearts,
    attackTime: -1, // seconds into the swing, or -1 when not swinging
    hitThisSwing: new Set(),
    jumpBuffer: 0, attackBuffer: 0, coyote: 0,
    stun: 0, safe: 0, down: 0, think: 1.5, blockedFlash: 0,
  };
}

export function createWorld() {
  return {
    fighters: [
      createFighter('dummy', { x: -7, z: 3, yaw: Math.PI }),
      createFighter('dummy', { x: 7, z: -3, yaw: 0 }),
      createFighter('bonker', { x: 0, z: 6, yaw: Math.PI }),
    ],
  };
}

export function isStriking(f) {
  return f.attackTime >= f.windup && f.attackTime < f.windup + TUNING.attackActive;
}

/** inputs: Map of fighter -> { x, y, jump, attack, block }. jump/attack are true on the press only. */
export function step(world, inputs, dt) {
  for (const f of world.fighters) {
    const input = f.kind === 'bonker' ? bonkerInput(f, world, dt) : inputs.get(f) ?? NEUTRAL;
    stepFighter(f, input, dt);
  }
  separate(world.fighters);
  for (const f of world.fighters) if (isStriking(f)) strike(f, world.fighters);
}

function stepFighter(f, input, dt) {
  const T = TUNING;
  const tick = (key) => { f[key] = Math.max(0, f[key] - dt); };
  ['stun', 'safe', 'blockedFlash', 'jumpBuffer', 'attackBuffer', 'coyote'].forEach(tick);

  if (f.down > 0) {
    tick('down');
    if (f.down === 0) respawn(f);
    return;
  }

  if (input.jump) f.jumpBuffer = BUFFER;
  if (input.attack) f.attackBuffer = BUFFER;

  if (f.attackTime >= 0) {
    f.attackTime += dt;
    if (f.attackTime > f.windup + T.attackActive + T.attackRecover) f.attackTime = -1;
  }

  const inControl = f.stun === 0;
  f.blocking = inControl && input.block && f.attackTime < 0;

  let move = 0;
  if (inControl) {
    f.yaw -= input.x * T.turnSpeed * dt;
    // Stick up is negative y on a gamepad.
    move = -input.y * (input.y < 0 ? T.forwardSpeed : T.backwardSpeed);
    if (f.blocking) move *= T.blockMoveScale;

    if (f.grounded) f.coyote = COYOTE;
    if (f.jumpBuffer > 0 && f.coyote > 0 && !f.blocking) {
      f.vy = T.jumpSpeed;
      f.grounded = false;
      f.jumpBuffer = f.coyote = 0;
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
  const floor = floorUnder(f);
  f.grounded = f.vy <= 0 && f.y <= floor;
  if (f.grounded) {
    f.y = floor;
    f.vy = 0;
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
    if (b.h <= f.y + STEP_UP && nearest(f, b).dist < RADIUS * 0.8) floor = Math.max(floor, b.h);
  }
  return floor;
}

function collideWalls(f) {
  for (const b of BLOCKS) {
    if (f.y >= b.h - STEP_UP) continue;
    const { dx, dz, dist } = nearest(f, b);
    if (dist >= RADIUS) continue;
    if (dist > 0) {
      f.x += (dx / dist) * (RADIUS - dist);
      f.z += (dz / dist) * (RADIUS - dist);
    } else {
      // Centre is inside the block: leave through the closest side.
      const outX = b.w / 2 + RADIUS - Math.abs(f.x - b.x);
      const outZ = b.d / 2 + RADIUS - Math.abs(f.z - b.z);
      if (outX < outZ) f.x += (f.x < b.x ? -1 : 1) * outX;
      else f.z += (f.z < b.z ? -1 : 1) * outZ;
    }
  }
  const limit = ARENA_HALF - RADIUS;
  f.x = Math.min(limit, Math.max(-limit, f.x));
  f.z = Math.min(limit, Math.max(-limit, f.z));
}

function separate(fighters) {
  for (let i = 0; i < fighters.length; i++) {
    for (let j = i + 1; j < fighters.length; j++) {
      const a = fighters[i];
      const b = fighters[j];
      if (a.down > 0 || b.down > 0 || Math.abs(a.y - b.y) > HEIGHT) continue;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const dist = Math.hypot(dx, dz);
      const overlap = RADIUS * 2 - dist;
      if (overlap <= 0) continue;
      const nx = dist > 0 ? dx / dist : 1;
      const nz = dist > 0 ? dz / dist : 0;
      a.x -= nx * overlap / 2; a.z -= nz * overlap / 2;
      b.x += nx * overlap / 2; b.z += nz * overlap / 2;
      collideWalls(a);
      collideWalls(b);
    }
  }
}

function strike(attacker, fighters) {
  const dir = forward(attacker.yaw);
  for (const target of fighters) {
    if (target === attacker || attacker.hitThisSwing.has(target)) continue;
    if (target.down > 0 || target.safe > 0) continue;
    const dx = target.x - attacker.x;
    const dz = target.z - attacker.z;
    const dist = Math.hypot(dx, dz) || 0.001;
    if (dist > TUNING.attackReach || Math.abs(target.y - attacker.y) > HEIGHT) continue;
    const nx = dx / dist;
    const nz = dz / dist;
    if (nx * dir.x + nz * dir.z < TUNING.attackArc) continue;

    attacker.hitThisSwing.add(target);
    const facing = forward(target.yaw);
    const seesIt = -(nx * facing.x + nz * facing.z) > 0;
    if (target.blocking && seesIt) {
      // Blocked: no heart lost, and the attacker bounces off.
      target.blockedFlash = 0.25;
      attacker.pushX = -nx * 9;
      attacker.pushZ = -nz * 9;
      attacker.stun = 0.3;
      continue;
    }
    target.hearts -= 1;
    target.stun = 0.3;
    target.safe = 0.7;
    target.attackTime = -1;
    target.blocking = false;
    target.pushX = nx * 11;
    target.pushZ = nz * 11;
    target.vy = 4;
    target.grounded = false;
    if (target.hearts <= 0) target.down = 1.5;
  }
}

function respawn(f) {
  Object.assign(f, createFighter(f.kind, f.spawn), { safe: 1.5 });
}

function bonkerInput(f, world, dt) {
  let target = null;
  let best = 4.5;
  for (const p of world.fighters) {
    if (p.kind !== 'player' || p.down > 0) continue;
    const dist = Math.hypot(p.x - f.x, p.z - f.z);
    if (dist < best) { best = dist; target = p; }
  }
  if (!target) return NEUTRAL;
  const wanted = Math.atan2(-(target.x - f.x), -(target.z - f.z));
  const diff = Math.atan2(Math.sin(wanted - f.yaw), Math.cos(wanted - f.yaw));
  f.think = Math.max(0, f.think - dt);
  const attack = f.think === 0 && best < TUNING.attackReach && Math.abs(diff) < 0.5;
  if (attack) f.think = 1.8;
  return { ...NEUTRAL, x: Math.max(-1, Math.min(1, -diff * 3)), attack };
}
