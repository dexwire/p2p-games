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

/** index picks the hero for a player, or the stone colour for a rock monster. */
export function createFighterView(fighter, index, scene) {
  const model = fighter.kind === 'rock' ? createRockMonster(index) : createHero(index);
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

export function createChaseCamera(fighter) {
  const camera = new THREE.PerspectiveCamera(58, 1, 0.1, 220);
  let yaw = fighter.yaw;
  let y = fighter.y;
  let shake = 0;
  return {
    camera,
    // A slam close by gives a small bump.
    bump(x, z) {
      shake = Math.max(shake, 0.16 * Math.max(0, 1 - Math.hypot(x - fighter.x, z - fighter.z) / 9));
    },
    update(dt, aspect) {
      const f = fighter;
      const turn = Math.atan2(Math.sin(f.yaw - yaw), Math.cos(f.yaw - yaw));
      yaw += turn * (1 - Math.exp(-9 * dt));
      y += (f.y - y) * (1 - Math.exp(-6 * dt));
      shake *= Math.exp(-7 * dt);
      const dir = forward(yaw);
      const jolt = Math.sin(performance.now() * 0.05) * shake;
      camera.position.set(f.x - dir.x * 6.2, y + 3.5 + jolt, f.z - dir.z * 6.2);
      camera.lookAt(f.x + dir.x * 3, y + 1.15 + jolt, f.z + dir.z * 3);
      // Tall, narrow views need a wider angle to show enough to the sides.
      camera.fov = aspect < 1 ? 70 : 58;
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
    },
  };
}
