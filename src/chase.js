// The camera behind a hero: follows softly, and stays out of walls, hills and the rock of the caves.
import * as THREE from '../vendor/three.module.js';
import { forward, swingOf } from './sim.js';

/** The camera layer of bubbles and signs, so that a view can leave them out. */
export const SPEECH = 5;

// Follows a value like a soft spring: it starts gently, catches up, and never overshoots.
function follower(value, softness) {
  let speed = 0;
  return (target, dt) => {
    const w = 2 / softness;
    const gap = value - target;
    const pull = (speed + w * gap) * dt;
    const fade = Math.exp(-w * dt);
    speed = (speed - w * pull) * fade;
    value = target + (gap + pull) * fade;
    return value;
  };
}

export function createChaseCamera(fighter, land) {
  const camera = new THREE.PerspectiveCamera(58, 1, 0.1, 200);
  camera.layers.enable(SPEECH);
  // Higher numbers follow more loosely.
  let followX = follower(fighter.x, 0.2);
  let followZ = follower(fighter.z, 0.2);
  let followY = follower(fighter.y, 0.32);
  let followYaw = follower(fighter.yaw, 0.26);
  let followLook = follower(fighter.yaw, 0.12);
  const followSpeed = follower(0, 0.5);
  let shake = 0;
  let punch = 0; // narrows the view for a moment when a blow lands
  let tense = 0; // moves in while a finisher builds up
  let slant = 0;
  let y = fighter.y;
  let facing = false;
  let far = false;
  let back = 0; // 1 stands further away, to see all of a boss
  let front = 0; // 1 looks the hero in the face, in the shop
  let aside = 0; // below the ground, the view goes round a corner by this angle
  let push = { x: 0, y: 0, z: 0 }; // how far the point it swings around is moved to be clear of the rock
  let lean = 0; // the angle it goes for
  let lift = 0; // metres the camera is raised where there is no room behind the hero
  let room = 1; // share of the full distance that is free of trees, walls and hills
  return {
    camera,
    /** on: look at the front of the hero, without speech bubbles in the way. */
    face(on) {
      facing = on;
      camera.layers[on ? 'disable' : 'enable'](SPEECH);
    },
    /** on: step back from a fight with a boss. */
    widen(on) { far = on; },
    // A slam close by gives a small bump.
    bump(x, z) {
      shake = Math.max(shake, 0.16 * Math.max(0, 1 - Math.hypot(x - fighter.x, z - fighter.z) / 9));
    },
    /** A blow of this hero landed, or one hit them. power: 0 to 1. */
    impact(power) {
      shake = Math.max(shake, 0.05 + power * 0.17);
      punch = Math.max(punch, power);
      slant = (Math.random() < 0.5 ? -1 : 1) * power * 0.035;
    },
    update(dt, aspect) {
      const f = fighter;
      const building = f.attackTime >= 0 && f.combo === 2 && f.attackTime < swingOf(f).windup + swingOf(f).active;
      tense += ((building ? 1 : 0) - tense) * (1 - Math.exp(-(building ? 9 : 5) * dt));
      punch *= Math.exp(-9 * dt);
      slant *= Math.exp(-8 * dt);
      if (Math.hypot(f.x - camera.position.x, f.z - camera.position.z) > 20) {
        // Woke up at a camp far away: go there at once.
        followX = follower(f.x, 0.2);
        followZ = follower(f.z, 0.2);
        followY = follower(f.y, 0.32);
        followYaw = follower(f.yaw, 0.26);
        followLook = follower(f.yaw, 0.12);
      }
      const x = followX(f.x, dt);
      // Keeps up with long falls and rides through the air.
      y = followY(f.y, dt * (1 + Math.min(4, Math.max(0, Math.abs(f.y - y) - 1.2) * 2)));
      const z = followZ(f.z, dt);
      const speed = followSpeed(f.down > 0 ? 0 : f.speed / 7, dt);
      // The view swings round after the hero, and looks into the turn a little sooner than it moves.
      front += ((facing ? 1 : 0) - front) * (1 - Math.exp(-5 * dt));
      // Below the ground, and with rock in the way, it swings faster: behind the hero is where they came from, so there is room.
      const tight = land.under(f.x, f.y + 0.5, f.z) ? 1 + 3 * (1 - room) : 1;
      const from = followYaw(f.yaw, dt * tight) + front * 2.75;
      let behind = forward(from + aside);
      const ahead = forward(followLook(f.yaw, dt));
      shake *= Math.exp(-7 * dt);
      const now = performance.now();
      const jolt = Math.sin(now * 0.05) * shake;
      const sideways = Math.sin(now * 0.037 + 1) * shake * 0.7;
      // Pulls back a little at speed.
      const big = Math.max(-0.3, (f.scale - 1) * 1.1); // looks up at the large ones, and down at the small ones
      back += ((far ? 1 : 0) - back) * (1 - Math.exp(-1.5 * dt));
      const distance = 6 + back * 3.4 * (1 - front) + Math.abs(speed) * 0.7 - front * 2.4 - tense * 1.1 - punch * 0.5 + big * 1.6;
      let eye = y + 1.2 - front * 0.2 + big;
      // Around a corner in a tunnel, the point it swings around must not cut through the rock.
      let near = 0;
      while (near < 1 && land.buried(x + (f.x - x) * near, eye, z + (f.z - z) * near, 0.4)) near += 0.2;
      let cx = x + (f.x - x) * near, cz = z + (f.z - z) * near;
      for (let i = 0; i < 8 && land.buried(cx, eye, cz, 0.4); i++) {
        const way = land.caves.away(cx, cz); // the hero leans against the rock
        cx += way.x * 0.12;
        cz += way.z * 0.12;
      }
      for (let i = 0; i < 8 && land.buried(cx, eye, cz, 0.3); i++) eye -= 0.15; // a jump below a low ceiling
      // Softly, because those are steps.
      const ease = 1 - Math.exp(-14 * dt), level = y + 1.2 - front * 0.2 + big;
      push = { x: push.x + (cx - x - push.x) * ease, y: push.y + (eye - level - push.y) * ease, z: push.z + (cz - z - push.z) * ease };
      [cx, eye, cz] = [x + push.x, level + push.y, z + push.z];
      const at = (t) => [cx - behind.x * distance * t, eye + (2 + back * 0.9 - tense * 0.45) * t * (1 - front * 0.75), cz - behind.z * distance * t];
      const inside = land.under(f.x, f.y + 0.5, f.z);
      // Come closer when something is in the way, quickly; move back out slowly.
      const freeNow = (exact = false, size = 0.35) => {
        const stuck = (t) => (t > 0.07 && land.solid(...at(t), size, true)) || land.buried(...at(t), size);
        for (let t = 0.05; t <= 1; t += 0.05) {
          if (!stuck(t)) continue;
          // The exact point, or else the camera would move in jerks.
          let clear = t - 0.05, blocked = t;
          for (let i = 0; i < 4 && exact; i++) {
            const half = (clear + blocked) / 2;
            if (stuck(half)) blocked = half;
            else clear = half;
          }
          return Math.max(inside ? 0.02 : 0.12, clear - 0.02);
        }
        return 1;
      };
      // In a tunnel, it looks for the side with more room first: along the way the hero came.
      let turn = 0;
      if (inside && !facing) {
        behind = forward(from);
        let most = freeNow();
        // It stays with the side it chose before unless another one is clearly better, so that it does not swing back and forth.
        if (most < 0.75 && lean) {
          behind = forward(from + lean);
          const now = freeNow();
          if (now > most) [most, turn] = [now, lean];
        }
        if (most < 0.75) for (const a of [0.25, -0.25, 0.5, -0.5, 0.75, -0.75, 1, -1]) {
          behind = forward(from + a);
          const now = freeNow();
          if (now > most + 0.12) [most, turn] = [now, a];
        }
      }
      lean = turn;
      aside += (turn - aside) * (1 - Math.exp(-(turn ? 9 : 4) * dt));
      behind = forward(from + aside);
      const free = freeNow(true);
      room += (free - room) * (1 - Math.exp(-(free < room ? 22 : 2.5) * dt));
      // Below the ground at once out of the rock, because there is nothing to see behind it.
      if (inside && free < room) room = Math.max(free, Math.min(room, freeNow(true, 0.15)));
      camera.position.set(...at(room));
      // Against a wall there is no room behind the hero, so look down from above.
      const above = 1.5 * (1 - room) ** 2 * (1 - front);
      const blocked = (up, size) => land.solid(camera.position.x, camera.position.y + up, camera.position.z, 0.12, true) || land.buried(camera.position.x, camera.position.y + up, camera.position.z, size);
      let high = above;
      while (high > 0.05 && blocked(high, 0.3)) high -= 0.1;
      high = Math.max(0, high);
      // Gently, because the ceilings are rough. Only where the rock is too close, at once.
      lift += (high - lift) * (1 - Math.exp(-8 * dt));
      if (lift > high && blocked(lift, 0.15)) lift = high;
      const lifted = lift;
      camera.position.y += lifted;
      camera.position.y = Math.max(camera.position.y, land.floorAt(camera.position.x, y + 1, camera.position.z) + 0.5) + jolt;
      const reach = 2.6 * (1 - front) * (1 - Math.min(0.8, lifted * 0.7));
      camera.lookAt(x + ahead.x * reach + behind.z * sideways, y + 1 - front * 0.4 - lifted * 0.2 + back * room * 2.3 + big + jolt, z + ahead.z * reach - behind.x * sideways);
      camera.rotateZ(slant);
      // Tall, narrow views need a wider angle to show enough to the sides.
      camera.fov = (aspect < 1 ? 70 : 57) + Math.max(0, speed) * 4 - punch * 5;
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
    },
  };
}
