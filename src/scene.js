// Puts the drawn world together. Reads the simulation, never changes it.
import * as THREE from '../vendor/three.module.js';
import { forward } from './sim.js';
import { createEnvironment } from './environment.js';
import { createEffects } from './effects.js';
import { createHero } from './heroes.js';
import { createRockMonster } from './rockmonster.js';

export function createRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.95;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false; // drawn once per frame, not once per player
  renderer.setScissorTest(true);
  return renderer;
}

export function createStage(renderer) {
  const environment = createEnvironment(renderer);
  return { scene: environment.scene, environment, effects: createEffects(environment.scene) };
}

/** index picks the stone colour of a rock monster. */
export function createFighterView(fighter, index, scene) {
  const model = fighter.kind === 'rock' ? createRockMonster(index) : createHero(fighter.hero);
  scene.add(model.root);
  return {
    remove: () => scene.remove(model.root),
    update(dt, time) {
      const f = fighter;
      model.root.position.set(f.x, f.y, f.z);
      model.root.rotation.y = f.yaw;
      // Heroes blink while briefly safe after a hit or a return.
      model.root.visible = f.kind === 'rock' || f.down > 0 || f.safe === 0 || Math.floor(f.safe * 12) % 2 === 0;
      model.pose(f, dt, time);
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

export function createChaseCamera(fighter) {
  const camera = new THREE.PerspectiveCamera(58, 1, 0.1, 220);
  // Higher numbers follow more loosely.
  const followX = follower(fighter.x, 0.2);
  const followZ = follower(fighter.z, 0.2);
  const followY = follower(fighter.y, 0.32);
  const followYaw = follower(fighter.yaw, 0.26);
  const followLook = follower(fighter.yaw, 0.12);
  const followSpeed = follower(0, 0.5);
  let shake = 0;
  return {
    camera,
    // A slam close by gives a small bump.
    bump(x, z) {
      shake = Math.max(shake, 0.16 * Math.max(0, 1 - Math.hypot(x - fighter.x, z - fighter.z) / 9));
    },
    update(dt, aspect) {
      const f = fighter;
      const x = followX(f.x, dt);
      const y = followY(f.y, dt);
      const z = followZ(f.z, dt);
      const speed = followSpeed(f.down > 0 ? 0 : f.speed / 7, dt);
      // The view swings round after the hero, and looks into the turn a little sooner than it moves.
      const behind = forward(followYaw(f.yaw, dt));
      const ahead = forward(followLook(f.yaw, dt));
      shake *= Math.exp(-7 * dt);
      const jolt = Math.sin(performance.now() * 0.05) * shake;
      // Pulls back a little at speed.
      const distance = 6 + Math.abs(speed) * 0.7;
      camera.position.set(x - behind.x * distance, y + 3.4 + jolt, z - behind.z * distance);
      camera.lookAt(x + ahead.x * 2.6, y + 1.2 + jolt, z + ahead.z * 2.6);
      // Tall, narrow views need a wider angle to show enough to the sides.
      camera.fov = (aspect < 1 ? 70 : 57) + Math.max(0, speed) * 4;
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
    },
  };
}
