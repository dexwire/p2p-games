// Short-lived bits: stone chips, dust puffs and sparks.
import * as THREE from '../vendor/three.module.js';
import { boulder, softEdge } from './kit.js';
import { HEROES, PLAYER_COLORS } from './heroes.js';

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
  const dust = new Pool(scene, new THREE.IcosahedronGeometry(1, 2), softEdge(new THREE.MeshLambertMaterial({ transparent: true, opacity: 0.7, depthWrite: false })), 140);
  const sparks = new Pool(scene, new THREE.OctahedronGeometry(1), new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), 320);
  const flashes = new Pool(scene, new THREE.IcosahedronGeometry(1, 3), softEdge(new THREE.MeshLambertMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })), 12);
  const flash = (at, size, life, color) => flashes.add({ ...at, floor: -100, vx: 0, vy: 0, vz: 0, size, life, gravity: 0, grow: 0.8, color });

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
  const MAGIC = ['#7ff0ff', '#3fc4b6', '#ffffff'];
  const DUST = ['#d8c6a0', '#c9b48a'];
  const STONE = ['#8a8378', '#a39a88', '#6e6860'];
  const puff = (at, count, speed, size) => burst(dust, count, at, { speed, up: 0.8, size, life: 0.7, gravity: 0, drag: 3.5, grow: 1.2, colors: DUST });

  // What a hero leaves behind on the move, bought in the shop.
  const bits = (geometry, count) => new Pool(scene, geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), count);
  const leaves = bits(new THREE.CircleGeometry(1, 5).scale(0.55, 1, 1), 100);
  const heart = new THREE.Shape().moveTo(0, -1).bezierCurveTo(-1.7, 0.2, -0.9, 1.4, 0, 0.5).bezierCurveTo(0.9, 1.4, 1.7, 0.2, 0, -1);
  const hearts = bits(new THREE.ShapeGeometry(heart, 5), 100);
  const TRAILS = {
    leaves: { pool: leaves, size: 0.11, life: 1.3, gravity: 1.1, up: 0.9, colors: ['#d8702a', '#e8a83c', '#b8452a', '#8a9a3c'] },
    stars: { pool: sparks, size: 0.075, life: 0.9, gravity: -0.4, up: 0.3, colors: ['#ffd76b', '#fff3cf', '#ffb93c'] },
    hearts: { pool: hearts, size: 0.095, life: 1.1, gravity: -0.7, up: 0.4, colors: ['#ff6b8f', '#ff9ab4', '#e83a62'] },
    rainbow: { pool: dust, size: 0.13, life: 0.9, gravity: 0, up: 0.05, colors: ['#ff4a4a', '#ff9a2c', '#ffe13c', '#4ad65c', '#3c9cff', '#a45cff'] },
  };

  return {
    /** One step of a hero's trail. id: an item from the shop with the slot trail. */
    leave(id, { x, y, z, yaw }) {
      const { pool, colors, up, ...look } = TRAILS[id];
      // The rainbow has all its colours side by side. The others drop a piece here and there.
      const count = id === 'rainbow' ? colors.length : 2;
      for (let i = 0; i < count; i++) {
        const side = id === 'rainbow' ? (i - 2.5) * 0.13 : Math.random() * 0.7 - 0.35;
        pool.add({ ...look, x: x + Math.cos(yaw) * side, y: y + (id === 'rainbow' ? 0.22 : 0.25 + Math.random() * 0.6), z: z - Math.sin(yaw) * side, floor: y + 0.03,
          vx: Math.random() * 0.6 - 0.3, vy: up, vz: Math.random() * 0.6 - 0.3, color: id === 'rainbow' ? colors[i] : colors[Math.floor(Math.random() * colors.length)] });
      }
    },
    /** Gold flies up when a quest pays. */
    pay(at) {
      burst(sparks, 40, { x: at.x, y: at.y + 1, z: at.z }, { speed: 2.6, up: 6, size: 0.1, life: 0.9, gravity: 11, colors: ['#ffd23c', '#fff0b0', '#ffb01c'] });
    },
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
        }
      }
      if (event.type === 'roll') puff(at, 9, 2.6, 0.16);
      if (event.type === 'dash') {
        puff(at, 12, 3.2, 0.2);
        burst(sparks, 16, { x: at.x, y: at.y + 0.8, z: at.z }, { speed: 3, up: 1.5, size: 0.08, life: 0.35, gravity: 2, colors: [HEROES[event.fighter.hero].color, '#ffd36b'] });
      }
      if (event.type === 'shoot' && event.shot === 'magic') {
        flash({ x: at.x, y: at.y, z: at.z }, 0.28, 0.16, '#7ff0ff');
        burst(sparks, 7, at, { speed: 2, up: 1, size: 0.06, life: 0.3, gravity: 0, colors: MAGIC });
      }
      if (event.type === 'fizzle') {
        if (event.shot === 'magic') burst(sparks, 9, at, { speed: 2.4, up: 1.2, size: 0.07, life: 0.35, gravity: 1, colors: MAGIC });
        else burst(chips, 4, at, { speed: 1.6, up: 2, size: 0.05, life: 0.5, gravity: 14, floor: at.y - 0.3, colors: STONE });
      }
      if (event.type === 'boom') {
        flash({ x: at.x, y: at.y + 0.3, z: at.z }, 1.7, 0.2, '#ffc45c');
        burst(sparks, 44, at, { speed: 8, up: 6, size: 0.13, life: 0.55, gravity: 9, colors: ['#ff7a1c', '#ffd36b', '#fff3cf'] });
        burst(dust, 20, at, { speed: 4.5, up: 2.4, size: 0.5, life: 0.9, gravity: 0, drag: 3, grow: 1.1, colors: ['#5c5148', '#83705c', '#b59a72'] });
        burst(chips, 10, at, { speed: 4, up: 6, size: 0.08, life: 0.9, gravity: 16, colors: STONE });
      }
      if (event.type === 'burn') {
        burst(sparks, 26, at, { speed: 3, up: 6, size: 0.09, life: 0.6, gravity: 10, colors: ['#ff7a1c', '#ffd36b', '#ff4a1c'] });
        burst(dust, 8, at, { speed: 1.5, up: 2.5, size: 0.25, life: 0.9, gravity: 0, drag: 2, grow: 1.5, colors: ['#4a4040', '#6a5a55'] });
      }
      if (event.type === 'hit') {
        burst(sparks, 12, at, { speed: 5, up: 2.5, size: 0.075, life: 0.3, gravity: 4, colors: event.by.kind === 'player' ? [HEROES[event.by.hero].color, '#ffffff', '#ffd36b'] : ['#ffd36b', '#fff3cf', '#ff9a3c'] });
        if (event.kind === 'rock') burst(chips, 8, at, { speed: 3.5, up: 4, size: 0.1, life: 0.8, gravity: 16, colors: STONE });
      }
      if (event.type === 'taunt') burst(sparks, 14, { x: at.x, y: at.y + 3.2, z: at.z }, { speed: 2.5, up: 1.5, size: 0.08, life: 0.45, gravity: 2, colors: [PLAYER_COLORS[event.by.player ?? 0], '#ffffff'] });
      if (event.type === 'block') burst(sparks, 26, at, { speed: 7, up: 3, size: 0.085, life: 0.4, gravity: 6, colors: ['#bfeaff', '#ffffff', '#ffd36b'] });
      if (event.type === 'down' || event.type === 'return') {
        const big = event.kind === 'rock';
        puff({ x: at.x, y: at.y + 0.3, z: at.z }, big ? 24 : 12, big ? 5 : 2.5, big ? 0.42 : 0.22);
        if (big) burst(chips, 26, { x: at.x, y: at.y + 1.3, floor: at.y, z: at.z }, { speed: 4, up: 5, size: 0.17, life: 1.3, spread: 0.7, gravity: 16, colors: STONE });
      }
    },
    /** Leaves a little something behind each flying shot. Call once per frame. */
    trail({ kind, x, y, z, vx, vy, vz }) {
      const still = { gravity: 0, floor: -100, vx: 0, vy: 0, vz: 0 };
      // Two along the way, so that fast shots leave a line rather than dots.
      for (const back of [0, 0.5 / 60]) {
        const at = { x: x - vx * back, y: y - vy * back, z: z - vz * back };
        if (kind === 'stone') sparks.add({ ...still, ...at, size: 0.05, life: 0.16, color: '#d3cf45' });
        else if (kind === 'magic') sparks.add({ ...still, ...at, size: 0.085, life: 0.28, vy: 0.3, color: Math.random() < 0.3 ? '#ffffff' : '#3fc4b6' });
      }
      if (kind === 'bomb') sparks.add({ ...still, x, y: y + 0.35, z, vx: Math.random() - 0.5, vy: 1.5, vz: Math.random() - 0.5, gravity: 5, size: 0.06, life: 0.3, color: '#ffb13c' });
    },
    update(dt) {
      leaves.update(dt);
      hearts.update(dt);
      flashes.update(dt);
      chips.update(dt);
      dust.update(dt);
      sparks.update(dt);
    },
  };
}
