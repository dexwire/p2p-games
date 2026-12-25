// Puts the drawn world together. Reads the simulation, never changes it.
import * as THREE from '../vendor/three.module.js';
import { forward } from './sim.js';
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
  const effects = createEffects(environment.scene);
  return { scene: environment.scene, environment, effects, shots: createShots(environment.scene, effects) };
}

const UP = new THREE.Vector3(0, 1, 0);
const slope = new THREE.Vector3();

/** index picks the stone colour of a rock monster. */
export function createFighterView(fighter, index, scene, land) {
  const model = fighter.kind === 'rock' ? createRockMonster(index, fighter.biome)
    : fighter.kind === 'villager' ? createVillager(fighter.hero)
      : createHero(fighter.hero);
  scene.add(model.root);
  // A ring in the player's colour, to tell apart two players with the same hero.
  const ring = fighter.player === undefined ? null : new THREE.Mesh(new THREE.RingGeometry(0.62, 0.74, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: PLAYER_COLORS[fighter.player], transparent: true, opacity: 0.75, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
  if (ring) scene.add(ring);
  return {
    wear: model.wear,
    say: model.say,
    show() {
      scene.add(model.root);
      if (ring) scene.add(ring);
    },
    remove() {
      scene.remove(model.root);
      if (ring) scene.remove(ring);
    },
    update(dt, time) {
      const f = fighter;
      model.root.position.set(f.x, f.y, f.z);
      model.root.rotation.y = f.yaw;
      // Heroes blink while briefly safe after a hit or a return.
      model.root.visible = f.kind !== 'player' || f.down > 0 || f.safe === 0 || Math.floor(f.safe * 12) % 2 === 0;
      model.pose(f, dt, time);
      if (!ring) return;
      // Lies flat on the slope below.
      const e = 0.6, h = land.height(f.x, f.z);
      ring.visible = f.grounded && f.down === 0;
      ring.position.set(f.x, f.y + 0.04, f.z);
      ring.quaternion.setFromUnitVectors(UP, slope.set(0, 1, 0));
      if (f.y < h + 0.1) ring.quaternion.setFromUnitVectors(UP, slope.set(land.height(f.x - e, f.z) - land.height(f.x + e, f.z), 2 * e, land.height(f.x, f.z - e) - land.height(f.x, f.z + e)).normalize());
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
    update(dt, aspect) {
      const f = fighter;
      if (Math.hypot(f.x - camera.position.x, f.z - camera.position.z) > 20) {
        // Woke up at a camp far away: go there at once.
        followX = follower(f.x, 0.2);
        followZ = follower(f.z, 0.2);
        followY = follower(f.y, 0.32);
        followYaw = follower(f.yaw, 0.26);
        followLook = follower(f.yaw, 0.12);
      }
      const x = followX(f.x, dt);
      const y = followY(f.y, dt);
      const z = followZ(f.z, dt);
      const speed = followSpeed(f.down > 0 ? 0 : f.speed / 7, dt);
      // The view swings round after the hero, and looks into the turn a little sooner than it moves.
      front += ((facing ? 1 : 0) - front) * (1 - Math.exp(-5 * dt));
      const behind = forward(followYaw(f.yaw, dt) + front * 2.75);
      const ahead = forward(followLook(f.yaw, dt));
      shake *= Math.exp(-7 * dt);
      const jolt = Math.sin(performance.now() * 0.05) * shake;
      // Pulls back a little at speed.
      const distance = 6 + Math.abs(speed) * 0.7 - front * 2.4;
      const eye = y + 1.4 - front * 0.2;
      const at = (t) => [x - behind.x * distance * t, eye + 2 * t * (1 - front * 0.75), z - behind.z * distance * t];
      // Come closer when something is in the way, quickly; move back out slowly.
      let free = 1;
      for (let t = 0.1; t <= 1; t += 0.05) {
        if (land.solid(...at(t), 0.35)) { free = Math.max(0.12, t - 0.07); break; }
      }
      room += (free - room) * (1 - Math.exp(-(free < room ? 22 : 2.5) * dt));
      camera.position.set(...at(room));
      camera.position.y = Math.max(camera.position.y, land.height(camera.position.x, camera.position.z) + 0.5) + jolt;
      camera.lookAt(x + ahead.x * 2.6 * (1 - front), y + 1.2 - front * 0.55 + jolt, z + ahead.z * 2.6 * (1 - front));
      // Tall, narrow views need a wider angle to show enough to the sides.
      camera.fov = (aspect < 1 ? 70 : 57) + Math.max(0, speed) * 4;
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
    },
  };
}
