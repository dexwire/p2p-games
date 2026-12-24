// Short-lived bits: stone chips, dust puffs and sparks.
import * as THREE from '../vendor/three.module.js';
import { boulder } from './kit.js';
import { HEROES } from './heroes.js';

class Pool {
  #next = 0;

  constructor(scene, geometry, material, count) {
    this.mesh = new THREE.InstancedMesh(geometry, material, count);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = false;
    this.items = Array.from({ length: count }, () => ({ life: 0, age: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), spin: 0 }));
    this.dummy = new THREE.Object3D();
    this.dummy.scale.setScalar(0);
    this.dummy.updateMatrix();
    for (let i = 0; i < count; i++) {
      this.mesh.setMatrixAt(i, this.dummy.matrix);
      this.mesh.setColorAt(i, new THREE.Color('#ffffff'));
    }
    scene.add(this.mesh);
  }

  add({ x, y, z, floor, vx, vy, vz, size, life, gravity, drag = 0, grow = 0, color }) {
    const i = this.#next;
    this.#next = (i + 1) % this.items.length;
    const item = this.items[i];
    item.p.set(x, y, z);
    item.v.set(vx, vy, vz);
    Object.assign(item, { floor, size, life, age: 0, gravity, drag, grow, spin: Math.random() * 12 - 6 });
    this.mesh.setColorAt(i, new THREE.Color(color));
    this.mesh.instanceColor.needsUpdate = true;
  }

  update(dt) {
    const d = this.dummy;
    this.items.forEach((item, i) => {
      if (item.life <= 0) return;
      item.age += dt;
      const t = item.age / item.life;
      if (t >= 1) {
        item.life = 0;
        d.scale.setScalar(0);
      } else {
        item.v.y -= item.gravity * dt;
        item.v.multiplyScalar(Math.exp(-item.drag * dt));
        item.p.addScaledVector(item.v, dt);
        if (item.gravity > 0 && item.p.y < item.floor) {
          item.p.y = item.floor;
          item.v.set(item.v.x * 0.6, -item.v.y * 0.35, item.v.z * 0.6);
        }
        d.position.copy(item.p);
        d.rotation.set(item.age * item.spin, item.age * item.spin * 0.7, 0);
        d.scale.setScalar(item.size * (1 + item.grow * t) * Math.min(1, (1 - t) * 2.5));
      }
      d.updateMatrix();
      this.mesh.setMatrixAt(i, d.matrix);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

export function createEffects(scene) {
  const chips = new Pool(scene, boulder(3, 0, 0.5), new THREE.MeshStandardMaterial({ roughness: 0.95, flatShading: true }), 160);
  const dust = new Pool(scene, new THREE.IcosahedronGeometry(1, 2), new THREE.MeshLambertMaterial({ transparent: true, opacity: 0.5, depthWrite: false }), 140);
  const sparks = new Pool(scene, new THREE.OctahedronGeometry(1), new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), 120);

  // count pieces flying out from a point. speed is outward, up is upward.
  const burst = (pool, count, at, { speed, up, size, life, spread = 0.2, colors, ...rest }) => {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.4 + Math.random() * 0.8);
      pool.add({
        floor: (at.floor ?? at.y) + 0.05,
        x: at.x + Math.cos(a) * spread, y: at.y + Math.random() * spread, z: at.z + Math.sin(a) * spread,
        vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: up * (0.3 + Math.random()),
        size: size * (0.6 + Math.random() * 0.8), life: life * (0.7 + Math.random() * 0.6),
        color: colors[i % colors.length], ...rest,
      });
    }
  };
  const DUST = ['#d8c6a0', '#c9b48a'];
  const STONE = ['#8a8378', '#a39a88', '#6e6860'];
  const puff = (at, count, speed, size) => burst(dust, count, at, { speed, up: 0.8, size, life: 0.7, gravity: 0, drag: 3.5, grow: 1.2, colors: DUST });

  return {
    play(event) {
      const at = event;
      if (event.type === 'land' || event.type === 'jump') puff(at, 6, 1.8, 0.13);
      if (event.type === 'airjump') {
        puff(at, 8, 2.4, 0.12);
        burst(sparks, 8, at, { speed: 2.2, up: 0.6, size: 0.06, life: 0.35, gravity: 2, colors: [HEROES[event.fighter.hero].color, '#ffffff'] });
      }
      if (event.type === 'slam') {
        puff({ x: at.x, y: at.y + 0.15, z: at.z }, 22, 6, 0.32);
        burst(chips, 14, { x: at.x, y: at.y + 0.2, floor: at.y, z: at.z }, { speed: 3.5, up: 5, size: 0.1, life: 0.9, gravity: 16, colors: STONE });
      }
      if (event.type === 'change') {
        const color = HEROES[event.fighter.hero].color;
        puff({ x: at.x, y: at.y + 0.8, z: at.z }, 16, 2.6, 0.26);
        burst(sparks, 22, { x: at.x, y: at.y + 0.9, z: at.z }, { speed: 3, up: 3, size: 0.08, life: 0.5, gravity: 3, colors: [color, '#ffffff'] });
      }
      if (event.type === 'finisher') {
        const { hero, yaw } = event.fighter;
        const color = HEROES[hero].color;
        const ahead = (d, up) => ({ x: at.x - Math.sin(yaw) * d, y: at.y + up, z: at.z - Math.cos(yaw) * d });
        if (hero === 1) {
          burst(sparks, 34, ahead(1.3, 0.3), { speed: 9, up: 4, size: 0.1, life: 0.45, gravity: 5, colors: [color, '#f0dcff', '#ffffff'] });
          puff(ahead(1.3, 0.15), 16, 5, 0.26);
        } else if (hero === 2) {
          puff(ahead(1.2, 0.15), 14, 4, 0.24);
          burst(chips, 9, ahead(1.2, 0.2), { speed: 3, up: 4, size: 0.08, life: 0.8, gravity: 16, colors: STONE });
        } else if (hero === 3) {
          for (let d = 1; d <= 5; d += 0.5) burst(sparks, 5, ahead(d, 0.95), { speed: 1.2, up: 0.8, size: 0.13, life: 0.4, spread: 0.1 + d * 0.07, gravity: 0, colors: [color, '#d6fbff', '#ffffff'] });
        }
      }
      if (event.type === 'burn') {
        burst(sparks, 26, at, { speed: 3, up: 6, size: 0.09, life: 0.6, gravity: 10, colors: ['#ff7a1c', '#ffd36b', '#ff4a1c'] });
        burst(dust, 8, at, { speed: 1.5, up: 2.5, size: 0.25, life: 0.9, gravity: 0, drag: 2, grow: 1.5, colors: ['#4a4040', '#6a5a55'] });
      }
      if (event.type === 'hit') {
        burst(sparks, 12, at, { speed: 5, up: 2.5, size: 0.075, life: 0.3, gravity: 4, colors: event.by.kind === 'player' ? [HEROES[event.by.hero].color, '#ffffff', '#ffd36b'] : ['#ffd36b', '#fff3cf', '#ff9a3c'] });
        if (event.kind === 'rock') burst(chips, 8, at, { speed: 3.5, up: 4, size: 0.1, life: 0.8, gravity: 16, colors: STONE });
      }
      if (event.type === 'taunt') burst(sparks, 14, { x: at.x, y: at.y + 3.2, z: at.z }, { speed: 2.5, up: 1.5, size: 0.08, life: 0.45, gravity: 2, colors: [HEROES[event.by.hero].color, '#ffffff'] });
      if (event.type === 'block') burst(sparks, 26, at, { speed: 7, up: 3, size: 0.085, life: 0.4, gravity: 6, colors: ['#bfeaff', '#ffffff', '#ffd36b'] });
      if (event.type === 'down' || event.type === 'return') {
        const big = event.kind === 'rock';
        puff({ x: at.x, y: at.y + 0.3, z: at.z }, big ? 24 : 12, big ? 5 : 2.5, big ? 0.42 : 0.22);
        if (big) burst(chips, 26, { x: at.x, y: at.y + 1.3, floor: at.y, z: at.z }, { speed: 4, up: 5, size: 0.17, life: 1.3, spread: 0.7, gravity: 16, colors: STONE });
      }
    },
    update(dt) {
      chips.update(dt);
      dust.update(dt);
      sparks.update(dt);
    },
  };
}
