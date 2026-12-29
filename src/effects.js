// Short-lived bits: stone chips, dust puffs and sparks.
import * as THREE from '../vendor/three.module.js';
import { flat } from './post.js';
import { boulder, softEdge } from './kit.js';
import { HEROES, PLAYER_COLORS } from './heroes.js';
import { colorOf } from './rockbody.js';
import { random } from './noise.js';
import { createDome, createFireRing, createThunderbolts } from './gear.js';
import { NOVA, SPIN, STORM } from './sim.js';

const AHEAD = new THREE.Vector3(0, 0, 1);
const along = new THREE.Vector3();

class Pool {
  #next = 0;

  constructor(scene, geometry, material, count) {
    this.mesh = new THREE.InstancedMesh(geometry, material, count);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = false;
    this.mesh.visible = false; // as long as there is nothing in the air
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

  /** stretch: how much longer than wide a piece is, along its path. */
  add({ x, y, z, floor, vx, vy, vz, size, life, gravity, drag = 0, grow = 0, stretch = 0, color }) {
    const i = this.#next;
    this.#next = (i + 1) % this.items.length;
    const item = this.items[i];
    item.p.set(x, y, z);
    item.v.set(vx, vy, vz);
    Object.assign(item, { floor, size, life, age: 0, gravity, drag, grow, stretch, spin: Math.random() * 12 - 6 });
    this.mesh.setColorAt(i, new THREE.Color(color));
    this.mesh.instanceColor.needsUpdate = true;
    this.mesh.visible = true;
  }

  update(dt) {
    if (!this.mesh.visible) return;
    let busy = false;
    const d = this.dummy;
    this.items.forEach((item, i) => {
      if (item.life <= 0) return;
      item.age += dt;
      const t = item.age / item.life;
      if (t >= 1) {
        item.life = 0;
        d.scale.setScalar(0);
      } else {
        busy = true;
        item.v.y -= item.gravity * dt;
        item.v.multiplyScalar(Math.exp(-item.drag * dt));
        item.p.addScaledVector(item.v, dt);
        if (item.gravity > 0 && item.p.y < item.floor) {
          item.p.y = item.floor;
          item.v.set(item.v.x * 0.6, -item.v.y * 0.35, item.v.z * 0.6);
        }
        d.position.copy(item.p);
        d.rotation.set(item.age * item.spin, item.age * item.spin * 0.7, 0);
        const size = item.size * (1 + item.grow * t) * Math.min(1, (1 - t) * 2.5);
        d.scale.setScalar(size);
        if (item.stretch) {
          d.quaternion.setFromUnitVectors(AHEAD, along.copy(item.v).normalize());
          d.scale.set(size * 0.55, size * 0.55, size * (1 + item.stretch * Math.min(1, item.v.length() / 7)));
        }
      }
      d.updateMatrix();
      this.mesh.setMatrixAt(i, d.matrix);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.visible = busy;
  }
}

// A drawing that is made once: size in pixels, draw(context, size).
function picture(size, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  draw(canvas.getContext('2d'), size);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

// Flat pictures that grow and fade: impact stars, shock waves and cracks in the ground.
function createPictures(scene, land) {
  const star = picture(256, (c, s) => {
    c.translate(s / 2, s / 2);
    for (let i = 0; i < 14; i++) {
      const long = i % 2 ? 60 + (i * 37) % 30 : 95 + (i * 53) % 32;
      c.rotate((Math.PI * 2) / 14);
      c.fillStyle = c.createRadialGradient(0, 0, 0, 0, 0, long);
      c.fillStyle.addColorStop(0, '#ffffff');
      c.fillStyle.addColorStop(1, '#ffffff00');
      c.beginPath();
      c.moveTo(-9, 0); c.lineTo(0, -long); c.lineTo(9, 0);
      c.fill();
    }
    const glow = c.createRadialGradient(0, 0, 0, 0, 0, 62);
    glow.addColorStop(0, '#ffffff'); glow.addColorStop(0.35, '#ffffffb0'); glow.addColorStop(1, '#ffffff00');
    c.fillStyle = glow;
    c.fillRect(-70, -70, 140, 140);
  });
  const wave = picture(256, (c, s) => {
    const g = c.createRadialGradient(s / 2, s / 2, s * 0.2, s / 2, s / 2, s / 2);
    g.addColorStop(0, '#ffffff00'); g.addColorStop(0.72, '#ffffff30'); g.addColorStop(0.9, '#ffffff'); g.addColorStop(1, '#ffffff00');
    c.fillStyle = g;
    c.fillRect(0, 0, s, s);
  });
  const crack = picture(512, (c, s) => {
    const rand = random(12);
    c.translate(s / 2, s / 2);
    const scorch = c.createRadialGradient(0, 0, 0, 0, 0, s * 0.42);
    scorch.addColorStop(0, '#1a120cb0'); scorch.addColorStop(0.35, '#1a120c50'); scorch.addColorStop(1, '#1a120c00');
    c.fillStyle = scorch;
    c.fillRect(-s / 2, -s / 2, s, s);
    c.strokeStyle = '#140d08';
    c.lineCap = 'round';
    const branch = (x, y, a, length, width) => {
      while (length > 0 && width > 0.6) {
        const l = 12 + rand() * 20;
        const nx = x + Math.cos(a) * l, ny = y + Math.sin(a) * l;
        c.lineWidth = width;
        c.beginPath(); c.moveTo(x, y); c.lineTo(nx, ny); c.stroke();
        if (rand() < 0.3) branch(nx, ny, a + (rand() - 0.5) * 2, length * 0.45, width * 0.6);
        x = nx; y = ny; a += (rand() - 0.5) * 0.9; length -= l; width *= 0.88;
      }
    };
    for (let i = 0; i < 11; i++) branch(0, 0, (i / 11) * Math.PI * 2 + rand() * 0.4, s * (0.26 + rand() * 0.2), 10);
  });

  const live = [];
  const pool = (count, make, order = 0) => { const items = Array.from({ length: count }, () => { const o = make(); o.visible = false; o.renderOrder = order; scene.add(o); return o; }); let next = 0; return () => items[next = (next + 1) % count]; };
  const basic = (map, options) => ({ map, transparent: true, depthWrite: false, ...options });
  const stars = pool(20, () => new THREE.Sprite(flat(new THREE.SpriteMaterial(basic(star, { blending: THREE.AdditiveBlending, depthTest: false })), 1.5)), 9);
  const plane = new THREE.PlaneGeometry(1, 1, 8, 8).rotateX(-Math.PI / 2);
  const ground = { polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 };
  const waves = pool(10, () => new THREE.Mesh(plane, flat(new THREE.MeshBasicMaterial(basic(wave, { ...ground, blending: THREE.AdditiveBlending })), 1.5)));
  const cracks = pool(10, () => new THREE.Mesh(plane.clone(), flat(new THREE.MeshBasicMaterial(basic(crack, ground)), 1.5)));
  const shapes = createThunderbolts().map((group) => group.children[0]);
  let shape = 0;
  const bolts = pool(28, () => { const { geometry, material } = shapes[shape++ % shapes.length]; const o = new THREE.Mesh(geometry, material.clone()); o.frustumCulled = false; return o; }, 8);
  const fires = pool(8, () => { const o = createFireRing(); o.frustumCulled = false; return o; }, 7);
  const domes = pool(4, () => createDome(HEROES[3].color).mesh, 7);
  /** delay: seconds until it shows. */
  const start = (object, { delay = 0, ...item }) => {
    const old = live.findIndex((l) => l.object === object);
    if (old >= 0) live.splice(old, 1);
    object.visible = delay === 0;
    live.push({ object, age: -delay, ...item });
  };
  const up = new THREE.Vector3(0, 1, 0), normal = new THREE.Vector3(), turn = new THREE.Quaternion();
  const lay = (object, { x, y, z }) => {
    const floor = land.floorAt(x, y, z), below = land.under(x, y, z), e = 0.5;
    const height = (px, pz) => land.height(px, pz, below);
    normal.set(height(x - e, z) - height(x + e, z), 2 * e, height(x, z - e) - height(x, z + e)).normalize();
    object.position.set(x, Math.max(floor, y - 0.6 > floor ? y : floor) + 0.05, z);
    object.quaternion.setFromUnitVectors(up, normal);
  };
  return {
    star(at, size, color) {
      const object = stars();
      object.position.set(at.x, at.y, at.z);
      object.material.color.set(color);
      object.material.rotation = Math.random() * 6;
      start(object, { life: 0.17, show: (o, t) => { o.scale.setScalar(size * (0.55 + 0.75 * Math.min(1, t * 3))); o.material.opacity = 0.8 * (1 - t * t); } });
    },
    wave(at, size, color, life = 0.38) {
      const object = waves();
      lay(object, at);
      object.position.y += 0.08;
      object.material.color.set(color);
      start(object, { life, show: (o, t) => { const s = size * (0.2 + 0.8 * (1 - (1 - t) ** 3)); o.scale.set(s, 1, s); o.material.opacity = (1 - t) ** 1.4 * 0.9; } });
    },
    /** Lightning. tall: how far up it starts. wide: 1 for a big one. */
    bolt(at, tall, wide, delay) {
      const object = bolts();
      object.position.set(at.x, at.y, at.z);
      object.rotation.y = Math.random() * 6;
      object.scale.set(wide, tall / 10, wide);
      // Bright, a short dip, and it fades
      start(object, { delay, life: 0.42, show: (o, t) => { o.material.opacity = t < 0.22 ? 1 : t < 0.34 ? 0.45 : ((1 - t) / 0.66) ** 1.3; } });
    },
    /** A ring of fire that whirls outwards. tall: height of the flames. */
    fire(at, size, tall, delay) {
      const object = fires(), turned = Math.random() * 6;
      object.position.set(at.x, at.y - 0.1, at.z);
      const { uTime, uPower } = object.material.uniforms;
      start(object, { delay, life: 0.75, show: (o, t) => {
        const out = 1 - (1 - Math.min(1, t * 1.7)) ** 2.4;
        o.scale.set(size * (0.22 + 0.78 * out), tall * (0.55 + 0.45 * out), size * (0.22 + 0.78 * out));
        o.rotation.y = turned + out * 2.4;
        uTime.value = turned + t * 0.75;
        uPower.value = t < 0.4 ? 1 : 1 - (t - 0.4) / 0.6;
      } });
    },
    /** Muddletop's dome, as it bursts outwards. */
    dome(at, size, life, delay) {
      const object = domes();
      object.position.set(at.x, at.y + 0.2, at.z);
      const { uTime, uPower, uFlash } = object.material.uniforms;
      start(object, { delay, life, show: (o, t) => {
        o.scale.setScalar(size * (0.24 + 0.76 * (1 - (1 - t) ** 2.6)));
        uTime.value = t * 4;
        uPower.value = (1 - t) ** 1.2;
        uFlash.value = 0.4 * (1 - t) ** 3;
      } });
    },
    crack(at, size) {
      const object = cracks();
      lay(object, at);
      object.quaternion.multiply(turn.setFromAxisAngle(up, Math.random() * 6));
      // Follows bumps in the ground
      object.scale.set(size, 1, size);
      object.updateMatrixWorld();
      const p = object.geometry.attributes.position;
      const below = land.under(at.x, at.y, at.z);
      for (let i = 0; i < p.count; i++) {
        p.setY(i, 0);
        normal.fromBufferAttribute(p, i).applyMatrix4(object.matrixWorld);
        p.setY(i, Math.max(-0.4, Math.min(0.4, land.height(normal.x, normal.z, below) + 0.04 - normal.y)));
      }
      p.needsUpdate = true;
      start(object, { life: 4, show: (o, t) => { o.material.opacity = Math.min(1, (1 - t) * 2.2) * 0.85; } });
    },
    update(dt) {
      for (let i = live.length - 1; i >= 0; i--) {
        const item = live[i];
        item.age += dt;
        if (item.age < 0) continue;
        item.object.visible = true;
        const t = item.age / item.life;
        if (t >= 1) { item.object.visible = false; live.splice(i, 1); } else item.show(item.object, t);
      }
    },
  };
}

export function createEffects(scene, land) {
  const pictures = createPictures(scene, land);
  const chips = new Pool(scene, boulder(3, 0, 0.5), new THREE.MeshStandardMaterial({ roughness: 0.95, flatShading: true }), 160);
  const dust = new Pool(scene, new THREE.IcosahedronGeometry(1, 2), softEdge(new THREE.MeshLambertMaterial({ transparent: true, opacity: 0.7, depthWrite: false })), 140);
  const sparks = new Pool(scene, new THREE.OctahedronGeometry(1), flat(new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), 2), 320);
  const drops = new Pool(scene, new THREE.OctahedronGeometry(1, 1), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.85 }), 90);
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
  const STORMY = ['#b06cff', '#ffffff', '#7a3cff'];
  const FLAMES = ['#ff7a1c', '#ffd36b', '#ff4a1c', '#ffb02c'];
  const DUST = ['#d8c6a0', '#c9b48a'];
  // What flies about when a boss strikes, by its cavern
  const BITS = { shrooms: ['#a8245a', '#ff9ac8', '#7affc0'], icecave: ['#5fb0e0', '#d8f6ff', '#ffffff'], crystal: ['#7a3fe0', '#ff9ae0', '#c8a8ff'], goldmine: ['#d8901c', '#ffd23c', '#fff0a8'], grotto: ['#2f9a9a', '#8af0e0', '#a8d85c'], magma: ['#ff4a1c', '#ffb02c', '#ffe89a'] };
  const STONE = ['#8a8378', '#a39a88', '#6e6860'];
  const puff = (at, count, speed, size) => burst(dust, count, at, { speed, up: 0.8, size, life: 0.7, gravity: 0, drag: 3.5, grow: 1.2, colors: DUST });

  // What a hero leaves behind on the move, bought in the shop.
  const bits = (geometry, count) => new Pool(scene, geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), count);
  const leaves = bits(new THREE.CircleGeometry(1, 5).scale(0.55, 1, 1), 100);
  const heart = new THREE.Shape().moveTo(0, -1).bezierCurveTo(-1.7, 0.2, -0.9, 1.4, 0, 0.5).bezierCurveTo(0.9, 1.4, 1.7, 0.2, 0, -1);
  const hearts = bits(new THREE.ShapeGeometry(heart, 5), 100);
  const flower = new THREE.Shape();
  for (let i = 0; i <= 40; i++) {
    const a = (i / 40) * Math.PI * 2, r = 0.62 + 0.38 * Math.cos(a * 5);
    flower[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
  }
  const daisies = bits(new THREE.ShapeGeometry(flower), 100);
  const note = new THREE.Shape().moveTo(0.1, 1).lineTo(0.25, 1).lineTo(0.85, 0.45).lineTo(0.75, 0.3).lineTo(0.25, 0.6).lineTo(0.25, -0.6).bezierCurveTo(0.25, -1.1, -0.7, -1.15, -0.7, -0.65).bezierCurveTo(-0.7, -0.2, -0.1, -0.2, 0.1, -0.35).lineTo(0.1, 1);
  const notes = bits(new THREE.ShapeGeometry(note, 6), 100);
  const bolt = new THREE.Shape([[0.2, 1], [-0.5, -0.1], [-0.05, -0.1], [-0.25, -1], [0.5, 0.2], [0.08, 0.2]].map(([x, y]) => new THREE.Vector2(x, y)));
  const bolts = bits(new THREE.ShapeGeometry(bolt), 100);
  const coins = bits(new THREE.CylinderGeometry(1, 1, 0.22, 14).rotateX(Math.PI / 2), 100);
  const bubbles = bits(new THREE.RingGeometry(0.72, 1, 18), 100);
  const TRAILS = {
    bubbles: { pool: bubbles, size: 0.13, life: 1.6, gravity: -0.9, up: 0.5, colors: ['#8af0ff', '#ffffff', '#c8b8ff', '#a8ffe0'] },
    daisies: { pool: daisies, size: 0.11, life: 1.4, gravity: 0.8, up: 0.8, colors: ['#ffffff', '#fff0a0', '#ffb0cc', '#c8b0ff'] },
    snow: { pool: dust, size: 0.06, life: 1.5, gravity: 0.5, up: 0.5, colors: ['#ffffff', '#d8f0ff', '#b8e0ff'] },
    notes: { pool: notes, size: 0.14, life: 1.2, gravity: -0.8, up: 0.5, colors: ['#5ac8ff', '#ff7ac0', '#ffe05c', '#8ae07a'] },
    flames: { pool: sparks, size: 0.11, life: 0.6, gravity: -2.4, up: 0.8, colors: ['#ff5a1c', '#ffb02c', '#ffe27a'] },
    bolts: { pool: bolts, size: 0.15, life: 0.5, gravity: 0, up: 0.2, colors: ['#ffe83c', '#ffffff', '#a8c8ff'] },
    leaves: { pool: leaves, size: 0.11, life: 1.3, gravity: 1.1, up: 0.9, colors: ['#d8702a', '#e8a83c', '#b8452a', '#8a9a3c'] },
    coins: { pool: coins, size: 0.1, life: 1.1, gravity: 7, up: 2.4, colors: ['#ffcf3c', '#f0a81c', '#ffe68a'] },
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
      if (event.type === 'land' || event.type === 'jump' || event.type === 'hop' || event.type === 'bounce') puff(at, 6, 1.8, 0.13);
      if (event.type === 'airjump') {
        puff(at, 8, 2.4, 0.12);
        burst(sparks, 8, at, { speed: 2.2, up: 0.6, size: 0.06, life: 0.35, gravity: 2, colors: [colorOf(event.fighter.hero), '#ffffff'] });
      }
      if (event.type === 'slam') {
        pictures.wave(at, 7, '#ffcf8a', 0.42);
        pictures.crack(at, 3.6);
        puff({ x: at.x, y: at.y + 0.15, z: at.z }, 22, 6, 0.32);
        burst(chips, 14, { x: at.x, y: at.y + 0.2, floor: at.y, z: at.z }, { speed: 3.5, up: 5, size: 0.1, life: 0.9, gravity: 16, colors: STONE });
      }
      if (event.type === 'crash') {
        const colors = BITS[event.biome];
        pictures.wave(at, event.size * 3, colors[1], 0.4);
        pictures.star({ x: at.x, y: at.y + 0.5, z: at.z }, event.size * 1.5, colors[1]);
        burst(sparks, 26, { x: at.x, y: at.y + 0.3, z: at.z }, { speed: 6, up: 6, size: 0.1, life: 0.6, gravity: 11, colors });
        burst(chips, 9, { x: at.x, y: at.y + 0.2, floor: at.y, z: at.z }, { speed: 3.5, up: 5, size: 0.11, life: 0.9, gravity: 16, colors });
        puff({ x: at.x, y: at.y + 0.15, z: at.z }, 9, 4.5, 0.26);
      }
      if (event.type === 'ray') {
        // One burst after the other along the way
        const colors = BITS[event.biome];
        for (let s = 1.5; s < event.long; s += 1.6) {
          const spot = { x: at.x + event.dx * s, y: at.y, z: at.z + event.dz * s };
          burst(sparks, 9, spot, { speed: 1.4, up: 8, size: 0.12, life: 0.5, gravity: 10, stretch: 2, colors });
          pictures.wave(spot, 3, colors[1], 0.35);
        }
      }
      if (event.type === 'roar') {
        pictures.wave(at, event.angry ? 16 : 11, event.angry ? '#ff5a3c' : '#ffe0a0', 0.7);
        pictures.wave(at, event.angry ? 9 : 6, '#ffffff', 0.5);
        puff({ x: at.x, y: at.y + 0.2, z: at.z }, 26, 8, 0.35);
        burst(sparks, 40, { x: at.x, y: at.y + 2.6, z: at.z }, { speed: 6, up: 4, size: 0.12, life: 0.7, gravity: 4, stretch: 3, colors: BITS[event.biome] });
      }
      if (event.type === 'rush') puff({ x: at.x, y: at.y + 0.2, z: at.z }, 20, 5, 0.4);
      if (event.type === 'change') {
        const color = colorOf(event.fighter.hero);
        puff({ x: at.x, y: at.y + 0.8, z: at.z }, 16, 2.6, 0.26);
        burst(sparks, 22, { x: at.x, y: at.y + 0.9, z: at.z }, { speed: 3, up: 3, size: 0.08, life: 0.5, gravity: 3, colors: [color, '#ffffff'] });
      }
      if (event.type === 'finisher') {
        const { weapon, yaw } = event.fighter;
        const color = HEROES[weapon].color;
        const ahead = (d, up) => ({ x: at.x - Math.sin(yaw) * d, y: at.y + up, z: at.z - Math.cos(yaw) * d });
        if (weapon === 0) {
          pictures.wave(at, 6, color, 0.35);
          puff({ x: at.x, y: at.y + 0.1, z: at.z }, 12, 5, 0.18);
        }
        if (weapon === 1) {
          pictures.wave(ahead(1.3, 0), 8, color, 0.45);
          pictures.crack(ahead(1.3, 0), 3.8);
          burst(chips, 20, ahead(1.3, 0.2), { speed: 4.5, up: 7, size: 0.11, life: 1.1, gravity: 16, colors: STONE });
          burst(sparks, 34, ahead(1.3, 0.3), { speed: 9, up: 4, size: 0.06, life: 0.45, gravity: 5, stretch: 4, colors: [color, '#f0dcff', '#ffffff'] });
          puff(ahead(1.3, 0.15), 16, 5, 0.26);
        }
      }
      if (event.type === 'roll') puff(at, 9, 2.6, 0.16);
      if (event.type === 'dash') {
        puff(at, 12, 3.2, 0.2);
        burst(sparks, 16, { x: at.x, y: at.y + 0.8, z: at.z }, { speed: 3, up: 1.5, size: 0.08, life: 0.35, gravity: 2, colors: [HEROES[event.fighter.power].color, '#ffd36b'] });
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
        pictures.star({ x: at.x, y: at.y + 0.5, z: at.z }, 5, '#ffd890');
        pictures.wave(at, 9, '#ffb45c', 0.45);
        pictures.crack(at, 4.2);
        burst(sparks, 44, at, { speed: 8, up: 6, size: 0.13, life: 0.55, gravity: 9, colors: ['#ff7a1c', '#ffd36b', '#fff3cf'] });
        burst(dust, 20, at, { speed: 4.5, up: 2.4, size: 0.5, life: 0.9, gravity: 0, drag: 3, grow: 1.1, colors: ['#5c5148', '#83705c', '#b59a72'] });
        burst(chips, 10, at, { speed: 4, up: 6, size: 0.08, life: 0.9, gravity: 16, colors: STONE });
      }
      if (event.type === 'call') {
        burst(sparks, 16, { x: at.x, y: at.y + 1.9, z: at.z }, { speed: 1.6, up: 3.5, size: 0.06, life: 0.4, gravity: -3, stretch: 3, colors: STORMY });
      }
      if (event.type === 'storm') {
        const tall = event.high ? event.from - at.y + 1.6 : 15;
        const floor = (x, z) => ({ x, y: event.high ? at.y : Math.max(at.y - 1.5, Math.min(at.y + 1.5, land.floorAt(x, at.y + 0.5, z))), z });
        const ring = (count, out, wide, wait) => {
          const turn = Math.random() * 6;
          for (let i = 0; i < count; i++) {
            const a = turn + (i / count) * Math.PI * 2, d = out * (0.9 + Math.random() * 0.2);
            const spot = floor(at.x + Math.cos(a) * d, at.z + Math.sin(a) * d);
            pictures.bolt(spot, tall, wide, wait + Math.random() * 0.07);
            burst(sparks, 5, spot, { speed: 3.5, up: 4, size: 0.06, life: 0.4, gravity: 9, stretch: 4, colors: STORMY });
          }
        };
        // On the ground, the first one goes into his raised hammer.
        pictures.bolt(event.high ? at : { x: at.x, y: at.y + 2, z: at.z }, tall, 1.3, 0);
        ring(3, STORM.blast * 0.4, 0.9, 0.01);
        ring(6, STORM.blast * 0.88, 0.8, 0.07);
        pictures.wave(at, STORM.blast * 2.6, '#b06cff', 0.5);
        pictures.wave(at, STORM.blast * 1.4, '#e8d4ff', 0.3);
        pictures.crack(at, STORM.blast * 1.3);
        flash({ x: at.x, y: at.y + 0.5, z: at.z }, 2.2, 0.24, '#8a4cff');
        burst(sparks, 40, { x: at.x, y: at.y + 0.3, z: at.z }, { speed: 9, up: 5, size: 0.07, life: 0.5, gravity: 7, stretch: 4, colors: STORMY });
        burst(chips, 12, { x: at.x, y: at.y + 0.2, floor: at.y, z: at.z }, { speed: 5, up: 6, size: 0.09, life: 0.9, gravity: 16, colors: STONE });
        puff({ x: at.x, y: at.y + 0.15, z: at.z }, 14, 6, 0.28);
      }
      if (event.type === 'splash') {
        const under = land.under(at.x, at.y, at.z), top = land.waters.filter((w) => Boolean(w.under) === under).reduce((a, b) => (Math.hypot(a.x - at.x, a.z - at.z) < Math.hypot(b.x - at.x, b.z - at.z) ? a : b)).y;
        burst(drops, 10 + event.size * 26, { x: at.x, y: top, z: at.z }, { speed: 1.2 + event.size * 1.4, up: 2 + event.size * 3.2, size: 0.045, life: 0.7, spread: 0.45, gravity: 11, stretch: 2, colors: ['#bfe8f4', '#7fc4dc', '#ffffff'] });
      }
      if (event.type === 'spin') {
        for (let i = 0; i < 2; i++) pictures.fire(at, 1.2 + i * 0.3, 1, i * 0.05);
      }
      if (event.type === 'blaze') {
        pictures.fire(at, SPIN.blast + 0.2, 1.4, 0);
        pictures.fire(at, SPIN.blast * 0.65, 1.1, 0.05);
        pictures.wave(at, SPIN.blast * 2.8, '#ff8a2c', 0.45);
        pictures.crack(at, SPIN.blast * 1.3);
        flash({ x: at.x, y: at.y + 0.6, z: at.z }, 1.7, 0.2, '#ff8a2c');
        // Sparks fly off sideways, the way the sword goes round.
        for (let i = 0; i < 48; i++) {
          const a = (i / 48) * Math.PI * 2, out = 0.9 + Math.random() * 0.8, fast = 4 + Math.random() * 4;
          sparks.add({ x: at.x + Math.sin(a) * out, y: at.y + 0.4 + Math.random() * 0.9, z: at.z + Math.cos(a) * out, floor: at.y + 0.05,
            vx: Math.cos(a) * fast + Math.sin(a) * 4, vy: 1 + Math.random() * 4, vz: -Math.sin(a) * fast + Math.cos(a) * 4,
            size: 0.05 + Math.random() * 0.05, life: 0.35 + Math.random() * 0.35, gravity: 7, stretch: 4, color: FLAMES[i % 4] });
        }
        burst(dust, 12, { x: at.x, y: at.y + 0.3, z: at.z }, { speed: 6, up: 2, size: 0.3, life: 0.9, gravity: 0, drag: 2.5, grow: 1.4, colors: ['#5c5148', '#6e5a4c'] });
      }
      if (event.type === 'singe') {
        burst(sparks, 18, { x: at.x, y: at.y + 1.4, z: at.z }, { speed: 2.4, up: 4, size: 0.1, life: 0.5, spread: 0.9, gravity: 3, colors: FLAMES });
        pictures.star({ x: at.x, y: at.y + 1.7, z: at.z }, 1.7, '#ff9a3c');
      }
      if (event.type === 'charge') {
        // The magic gathers: a ring of light on the ground, brighter every second.
        pictures.wave(at, 2.6 + event.count, HEROES[3].color, 0.5);
        burst(sparks, 10 + event.count * 8, { x: at.x, y: at.y + 0.2, z: at.z }, { speed: 0.5, up: 3 + event.count, size: 0.07, life: 0.55, spread: 1, gravity: 0, stretch: 2, colors: MAGIC });
      }
      if (event.type === 'nova') {
        pictures.dome(at, NOVA.blast + 0.2, 0.55, 0);
        pictures.dome(at, NOVA.blast * 0.75, 0.55, 0.08);
        pictures.wave(at, NOVA.blast * 2.7, '#3fe0d0', 0.5);
        pictures.wave(at, NOVA.blast * 1.6, '#d8fffa', 0.35);
        pictures.star({ x: at.x, y: at.y + 1, z: at.z }, 3.6, '#aef6ff');
        pictures.crack(at, NOVA.blast * 1.3);
        flash({ x: at.x, y: at.y + 0.6, z: at.z }, 1.3, 0.2, '#3fc4e6');
        burst(sparks, 60, { x: at.x, y: at.y + 0.6, z: at.z }, { speed: 7, up: 4, size: 0.08, life: 0.5, gravity: 5, stretch: 4, colors: MAGIC });
        burst(chips, 12, { x: at.x, y: at.y + 0.2, floor: at.y, z: at.z }, { speed: 5, up: 6, size: 0.09, life: 0.9, gravity: 16, colors: STONE });
        puff({ x: at.x, y: at.y + 0.15, z: at.z }, 14, 6.5, 0.26);
      }
      if (event.type === 'burn') {
        burst(sparks, 26, at, { speed: 3, up: 6, size: 0.09, life: 0.6, gravity: 10, colors: ['#ff7a1c', '#ffd36b', '#ff4a1c'] });
        burst(dust, 8, at, { speed: 1.5, up: 2.5, size: 0.25, life: 0.9, gravity: 0, drag: 2, grow: 1.5, colors: ['#4a4040', '#6a5a55'] });
      }
      if (event.type === 'hit') {
        const { hurts, nx, nz } = event;
        const colors = event.by.kind === 'player' ? [HEROES[event.by.weapon].color, '#ffffff', '#ffd36b'] : ['#ffd36b', '#fff3cf', '#ff9a3c'];
        pictures.star(at, 1.3 + hurts * 0.75, event.by.kind === 'player' ? '#fff2d8' : '#ffb08a');
        // Most sparks and stones fly on in the direction of the blow.
        const spray = (pool, count, { fast, up, wide, ...look }) => {
          for (let i = 0; i < count; i++) {
            const v = fast * (0.35 + Math.random() * 0.9), side = (Math.random() - 0.5) * wide * v;
            pool.add({ x: at.x, y: at.y + (Math.random() - 0.5) * 0.3, z: at.z, floor: event.fighter.y + 0.05, vx: nx * v - nz * side, vz: nz * v + nx * side, vy: up * (Math.random() * 1.3 - 0.3), color: colors[i % 3], ...look });
          }
        };
        spray(sparks, 12 + hurts * 7, { fast: 8 + hurts * 1.5, up: 4, wide: 1.5, size: 0.055, life: 0.32, gravity: 7, stretch: 5 });
        if (event.kind === 'rock') {
          for (let i = 0; i < 5 + hurts * 4; i++) spray(chips, 1, { fast: 5 + hurts, up: 5, wide: 1.3, size: 0.06 + Math.random() * 0.1, life: 1, gravity: 16, color: STONE[i % 3] });
          puff({ x: at.x, y: at.y, z: at.z }, 3 + hurts * 2, 2.4, 0.22);
        }
        if (event.kind === 'player') burst(dust, 5, at, { speed: 2, up: 1.5, size: 0.16, life: 0.5, gravity: 0, drag: 3, grow: 1, colors: DUST });
      }
      if (event.type === 'taunt') burst(sparks, 14, { x: at.x, y: at.y + 3.2, z: at.z }, { speed: 2.5, up: 1.5, size: 0.08, life: 0.45, gravity: 2, colors: [PLAYER_COLORS[event.by.player ?? 0], '#ffffff'] });
      if (event.type === 'block') burst(sparks, 26, at, { speed: 7, up: 3, size: 0.06, life: 0.4, gravity: 6, stretch: 4, colors: ['#bfeaff', '#ffffff', '#ffd36b'] });
      if (event.type === 'block') pictures.star(at, 2.6, '#cfeeff');
      if (event.type === 'down' || event.type === 'return') {
        const big = event.kind === 'rock';
        puff({ x: at.x, y: at.y + 0.3, z: at.z }, big ? 24 : 12, big ? 5 : 2.5, big ? 0.42 : 0.22);
        if (big) burst(chips, 26, { x: at.x, y: at.y + 1.3, floor: at.y, z: at.z }, { speed: 4, up: 5, size: 0.17, life: 1.3, spread: 0.7, gravity: 16, colors: STONE });
      }
    },
    /** Flames on a monster that burns. Call every frame. */
    flames({ x, y, z, stats: { radius, height } }, dt) {
      for (let n = dt * 110; n > Math.random(); n--) {
        const a = Math.random() * 6.3, up = Math.random();
        const at = { x: x + Math.cos(a) * radius * (1.05 - up * 0.4), y: y + 0.2 + up * height * 0.85, z: z + Math.sin(a) * radius * (1.05 - up * 0.4), floor: -100 };
        if (Math.random() < 0.12) dust.add({ ...at, y: at.y + 0.6, vx: 0, vy: 1.6, vz: 0, size: 0.18, life: 0.9, gravity: 0, grow: 1.5, color: '#4a4040' });
        else sparks.add({ ...at, vx: 0, vy: 1.6 + Math.random() * 1.4, vz: 0, size: 0.05 + Math.random() * 0.06, life: 0.45, gravity: -2, stretch: 1.5, color: FLAMES[Math.floor(Math.random() * 4)] });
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
      daisies.update(dt);
      notes.update(dt);
      coins.update(dt);
      bolts.update(dt);
      bubbles.update(dt);
      pictures.update(dt);
      flashes.update(dt);
      chips.update(dt);
      dust.update(dt);
      sparks.update(dt);
      drops.update(dt);
    },
  };
}
