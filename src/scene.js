// Puts the drawn world together. Reads the simulation, never changes it.
import * as THREE from '../vendor/three.module.js';
import { forward, swingOf } from './sim.js';
import { createEnvironment } from './environment.js';
import { createEffects } from './effects.js';
import { createHero, PLAYER_COLORS } from './heroes.js';
import { createShots } from './shots.js';
import { createRockMonster } from './rockmonster.js';
import { SPEECH, createVillager } from './villagers.js';

export function createRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.95;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false; // redrawn once for each view, see environment.prepare
  renderer.setScissorTest(true);
  return renderer;
}

export function createStage(renderer, land) {
  const environment = createEnvironment(renderer, land);
  const effects = createEffects(environment.scene, land);
  return { scene: environment.scene, environment, effects, shots: createShots(environment.scene, effects) };
}

const REACH = { player: 90, rock: 80, villager: 50 }; // metres to draw someone from
const UP = new THREE.Vector3(0, 1, 0);
const slope = new THREE.Vector3();

/** index picks the stone colour of a rock monster. */
export function createFighterView(fighter, index, scene, land) {
  const model = fighter.kind === 'rock' ? createRockMonster(index, fighter.biome)
    : fighter.kind === 'villager' ? createVillager(fighter.hero)
      : createHero(fighter.hero);
  scene.add(model.root);
  // A ring in the player's colour, to tell apart two players with the same hero.
  const ring = fighter.player === undefined ? null : new THREE.Mesh(new THREE.RingGeometry(0.5 * model.size, 0.6 * model.size, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: PLAYER_COLORS[fighter.player], transparent: true, opacity: 0.75, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
  if (ring) scene.add(ring);
  let shown = true;
  return {
    wear: model.wear,
    say: model.say,
    tall: model.tall,
    /** Leaves out whoever is too far away or behind the camera of this view. */
    cull(camera, focus) {
      const f = fighter;
      const far = Math.hypot(f.x - focus.x, f.y - focus.y, f.z - focus.z);
      const { x, z } = camera.position;
      const behind = far > 9 && (f.x - x) * (focus.x - x) + (f.z - z) * (focus.z - z) < 0;
      model.root.visible = shown && !behind && far < (Math.abs(f.y - focus.y) > 5 && land.under(f.x, f.y, f.z) !== land.under(focus.x, focus.y, focus.z) ? 30 : REACH[f.kind]);
      if (f.kind === 'villager') model.detail(far < 13);
    },
    show() {
      scene.add(model.root);
      if (ring) scene.add(ring);
    },
    /** Until the next cull. */
    hide() { model.root.visible = false; },
    remove() {
      scene.remove(model.root);
      if (ring) scene.remove(ring);
    },
    /** close: distance to the closest player. Nobody sees a villager move from far away. */
    update(dt, time, close = 0) {
      const f = fighter;
      if (f.kind === 'villager' && close > REACH.villager) return;
      model.root.position.set(f.x, f.y, f.z);
      // The whirlwind spins heroes round, but not their view.
      model.root.rotation.y = f.yaw + (f.ride?.kind === 'whirl' ? Math.sin(Math.min(1, f.ride.t / 0.85) * Math.PI / 2) * Math.PI * 8 : 0);
      // Heroes blink while briefly safe after a hit or a return.
      shown = model.root.visible = f.kind !== 'player' || f.down > 0 || f.safe === 0 || Math.floor(f.safe * 12) % 2 === 0;
      model.pose(f, dt, time);
      if (!ring) return;
      // Lies flat on the slope below.
      const e = 0.6, below = land.under(f.x, f.y, f.z);
      const height = (x, z) => land.height(x, z, below), h = height(f.x, f.z);
      ring.visible = f.grounded && f.down === 0 && !f.ride;
      ring.position.set(f.x, f.y + 0.04, f.z);
      ring.quaternion.setFromUnitVectors(UP, slope.set(0, 1, 0));
      if (f.y < h + 0.1) ring.quaternion.setFromUnitVectors(UP, slope.set(height(f.x - e, f.z) - height(f.x + e, f.z), 2 * e, height(f.x, f.z - e) - height(f.x, f.z + e)).normalize());
    },
  };
}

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
  let front = 0; // 1 looks the hero in the face, in the shop
  let room = 1; // share of the full distance that is free of trees, walls and hills
  return {
    camera,
    /** on: look at the front of the hero, without speech bubbles in the way. */
    face(on) {
      facing = on;
      camera.layers[on ? 'disable' : 'enable'](SPEECH);
    },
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
      const behind = forward(followYaw(f.yaw, dt) + front * 2.75);
      const ahead = forward(followLook(f.yaw, dt));
      shake *= Math.exp(-7 * dt);
      const now = performance.now();
      const jolt = Math.sin(now * 0.05) * shake;
      const sideways = Math.sin(now * 0.037 + 1) * shake * 0.7;
      // Pulls back a little at speed.
      const distance = 6 + Math.abs(speed) * 0.7 - front * 2.4 - tense * 1.1 - punch * 0.5;
      const eye = y + 1.2 - front * 0.2;
      const at = (t) => [x - behind.x * distance * t, eye + (2 - tense * 0.45) * t * (1 - front * 0.75), z - behind.z * distance * t];
      // Come closer when something is in the way, quickly; move back out slowly.
      let free = 1;
      for (let t = 0.1; t <= 1; t += 0.05) {
        if (land.solid(...at(t), 0.35, true)) { free = Math.max(0.12, t - 0.07); break; }
      }
      room += (free - room) * (1 - Math.exp(-(free < room ? 22 : 2.5) * dt));
      camera.position.set(...at(room));
      // Against a wall there is no room behind the hero, so look down from above.
      const above = 1.5 * (1 - room) ** 2 * (1 - front);
      let lifted = 0;
      for (let up = above; up > 0.05; up -= 0.3) {
        if (land.solid(camera.position.x, camera.position.y + up, camera.position.z, 0.12, true)) continue;
        camera.position.y += lifted = up;
        break;
      }
      camera.position.y = Math.max(camera.position.y, land.floorAt(camera.position.x, y + 1, camera.position.z) + 0.5) + jolt;
      const reach = 2.6 * (1 - front) * (1 - Math.min(0.8, lifted * 0.7));
      camera.lookAt(x + ahead.x * reach + behind.z * sideways, y + 1 - front * 0.4 - lifted * 0.2 + jolt, z + ahead.z * reach - behind.x * sideways);
      camera.rotateZ(slant);
      // Tall, narrow views need a wider angle to show enough to the sides.
      camera.fov = (aspect < 1 ? 70 : 57) + Math.max(0, speed) * 4 - punch * 5;
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
    },
  };
}
