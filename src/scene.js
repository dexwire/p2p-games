// Everything that is drawn. Reads the simulation, never changes it.
import * as THREE from '../vendor/three.module.js';
import { ARENA_HALF, BLOCKS, forward, isStriking } from './sim.js';

export const PLAYER_COLORS = ['#ff5a5f', '#2f8fff', '#ffc02e', '#9b5de5'];

const mat = (color) => new THREE.MeshLambertMaterial({ color });
const ball = new THREE.SphereGeometry(1, 20, 14);
const box = new THREE.BoxGeometry(1, 1, 1);

function mesh(geometry, material, scale, position, parent) {
  const m = new THREE.Mesh(geometry, material);
  m.scale.set(...scale);
  m.position.set(...position);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}

export function createScene() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#9fdcff');
  scene.fog = new THREE.Fog('#9fdcff', 40, 90);
  scene.add(new THREE.HemisphereLight('#ffffff', '#7fae6a', 2));

  const sun = new THREE.DirectionalLight('#fff3d6', 2.2);
  sun.position.set(8, 30, 6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.normalBias = 0.04;
  Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, far: 60 });
  scene.add(sun);

  const size = ARENA_HALF * 2;
  mesh(box, mat('#5fae57'), [220, 1, 220], [0, -0.55, 0], scene).castShadow = false;
  // Checkered floor: makes speed and turning easy to see.
  for (let i = 0; i < 6; i++) {
    for (let j = 0; j < 6; j++) {
      const tile = size / 6;
      const color = (i + j) % 2 ? '#8fd67b' : '#a5e38f';
      mesh(box, mat(color), [tile, 0.5, tile], [(i - 2.5) * tile, -0.25, (j - 2.5) * tile], scene).castShadow = false;
    }
  }
  const fence = mat('#fff7e6');
  for (const s of [-1, 1]) {
    mesh(box, fence, [size + 1, 0.7, 0.5], [0, 0.35, s * (ARENA_HALF + 0.25)], scene);
    mesh(box, fence, [0.5, 0.7, size + 1], [s * (ARENA_HALF + 0.25), 0.35, 0], scene);
  }
  BLOCKS.forEach((b, i) => {
    mesh(box, mat(['#ffb36b', '#ff8fa3', '#7cc6fe'][i % 3]), [b.w, b.h, b.d], [b.x, b.h / 2, b.z], scene);
  });
  // Trees sit far enough out that the camera never backs into one.
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    const r = 36 + (i % 3) * 5;
    const h = 3 + (i % 4);
    mesh(box, mat('#9c6b45'), [0.8, h, 0.8], [Math.cos(a) * r, h / 2, Math.sin(a) * r], scene);
    mesh(ball, mat('#3f9d5a'), [2.6, 2.8, 2.6], [Math.cos(a) * r, h + 1.5, Math.sin(a) * r], scene);
  }
  return scene;
}

export function createFighterView(fighter, color, scene) {
  const root = new THREE.Group();
  const body = new THREE.Group(); // tilts and squashes; root only moves and turns
  root.add(body);
  const main = mat(color);
  const dark = mat('#33384d');
  const white = mat('#ffffff');

  mesh(ball, main, [0.5, 0.6, 0.45], [0, 0.85, 0], body);
  mesh(ball, main, [0.42, 0.4, 0.42], [0, 1.55, 0], body);
  for (const s of [-1, 1]) {
    mesh(ball, white, [0.12, 0.15, 0.08], [s * 0.16, 1.62, -0.36], body);
    mesh(ball, dark, [0.06, 0.08, 0.05], [s * 0.16, 1.62, -0.43], body);
  }
  if (fighter.kind === 'player') {
    mesh(ball, white, [0.12, 0.12, 0.12], [0, 2.02, 0], body);
  } else {
    // Practice characters wear a bucket, so they don't look like players.
    mesh(box, dark, [0.6, 0.3, 0.6], [0, 1.98, 0], body);
  }
  const feet = [-1, 1].map((s) => mesh(ball, dark, [0.18, 0.15, 0.26], [s * 0.22, 0.15, 0], body));

  const arm = new THREE.Group();
  arm.position.set(0.55, 1.05, 0);
  body.add(arm);
  mesh(ball, main, [0.17, 0.17, 0.17], [0, 0, -0.1], arm);
  if (fighter.kind !== 'dummy') {
    mesh(box, white, [0.1, 0.1, 0.4], [0, 0, -0.3], arm);
    mesh(ball, mat('#ff9f1c'), [0.19, 0.19, 0.6], [0, 0, -1], arm);
  }

  const shieldMat = mat('#4cc9f0');
  const shield = new THREE.Group();
  shield.position.set(-0.1, 1, -0.7);
  body.add(shield);
  mesh(ball, shieldMat, [0.62, 0.72, 0.1], [0, 0, 0], shield);
  mesh(ball, white, [0.2, 0.2, 0.1], [0, 0, -0.07], shield);

  scene.add(root);
  let walk = 0;

  return {
    update(dt) {
      const f = fighter;
      root.position.set(f.x, f.y, f.z);
      root.rotation.y = f.yaw;
      // Blink while briefly safe after a hit or a respawn.
      root.visible = f.down > 0 || f.safe === 0 || Math.floor(f.safe * 12) % 2 === 0;

      walk += f.speed * dt * 2.2;
      const stride = f.grounded ? Math.min(1, Math.abs(f.speed) / 4) : 0;
      feet.forEach((foot, i) => {
        const phase = walk + i * Math.PI;
        foot.position.z = f.grounded ? -Math.sin(phase) * 0.3 * stride : 0.1;
        foot.position.y = 0.15 + Math.max(0, Math.cos(phase)) * 0.2 * stride;
      });

      if (f.down > 0) {
        body.rotation.x = Math.min(Math.PI / 2, (1.5 - f.down) * 6);
        body.position.y = 0.35;
      } else {
        body.rotation.x = f.stun > 0 ? 0.4 : (-f.speed / 7) * 0.12;
        body.position.y = 0;
      }

      // The bat goes up during the wind-up, then swings down in front.
      let angle = 0.5;
      if (f.attackTime >= 0 && f.attackTime < f.windup) angle = 0.5 + (f.attackTime / f.windup) * 1.3;
      else if (isStriking(f)) angle = -0.5;
      else if (f.attackTime >= 0) angle = -0.2;
      arm.rotation.x += (angle - arm.rotation.x) * Math.min(1, dt * 30);

      shield.visible = f.blocking;
      shieldMat.color.set(f.blockedFlash > 0 ? '#ffffff' : '#4cc9f0');
    },
  };
}

export function createChaseCamera(fighter) {
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 150);
  let yaw = fighter.yaw;
  let y = fighter.y;
  return {
    camera,
    update(dt, aspect) {
      const f = fighter;
      const turn = Math.atan2(Math.sin(f.yaw - yaw), Math.cos(f.yaw - yaw));
      yaw += turn * (1 - Math.exp(-9 * dt));
      y += (f.y - y) * (1 - Math.exp(-6 * dt));
      const dir = forward(yaw);
      camera.position.set(f.x - dir.x * 6.5, y + 4, f.z - dir.z * 6.5);
      camera.lookAt(f.x + dir.x * 3, y + 1, f.z + dir.z * 3);
      // Tall, narrow views need a wider angle to show enough to the sides.
      camera.fov = aspect < 1 ? 72 : 60;
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
    },
  };
}
