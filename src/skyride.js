// Draws the ways up to the owls: the whirlwind, the goblins' balloon, and the clouds around the island.
import * as THREE from '../vendor/three.module.js';
import { isRunning } from './rides.js';
import { ISLE } from './island.js';
import { Kit, ball, cone, lathe, limb, plume, ring, rod, softEdge } from './kit.js';
import { mix, noise, random, smooth } from './noise.js';

function createWhirlwind([from], time) {
  const tall = ISLE.top + 4 - from.y;
  const rows = 40, wide = (t) => 0.75 + 2.7 * t ** 1.6 + 0.5 * smooth(0.06, 0, t);
  const group = new THREE.Group();
  group.position.set(from.x, from.y, from.z);
  // Three skins that turn at different speeds. The shader bends them all in the same way.
  const bend = `vec2 bend(float t, float time) { return vec2(sin(t * 4.0 + time * 1.1), cos(t * 3.1 + time * 0.8)) * 0.7 * t * (1.0 - 0.4 * t); }`;
  [[1, 1, 0.34], [0.72, 1.5, 0.3], [1.35, 0.7, 0.16]].forEach(([size, speed, power], i) => {
    const profile = Array.from({ length: rows }, (_, k) => [wide(k / (rows - 1)) * size, (k / (rows - 1)) * tall]);
    const mesh = new THREE.Mesh(lathe(profile, 32), new THREE.ShaderMaterial({
      uniforms: { uTime: time, uSpeed: { value: speed }, uPower: { value: power }, uSeed: { value: i * 3.7 } },
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: `uniform float uTime; varying vec2 vUv; varying float vFar, vFacing; ${bend}
        void main() {
          vUv = vec2(uv.x, position.y / ${tall.toFixed(2)});
          vec3 p = position;
          p.xz += bend(vUv.y, uTime);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          vFar = -mv.z;
          vFacing = abs(dot(normalize(normalMatrix * normal), normalize(mv.xyz)));
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `uniform float uTime, uSpeed, uPower, uSeed; varying vec2 vUv; varying float vFar, vFacing;
        void main() {
          // Streaks that climb as they go round
          float a = vUv.x * 6.28318;
          float s = sin(a * 2.0 + vUv.y * 26.0 - uTime * 7.0 * uSpeed + uSeed);
          float f = sin(a * 5.0 + vUv.y * 41.0 - uTime * 10.0 * uSpeed + uSeed + s * 0.8);
          float streak = smoothstep(-0.2, 1.0, s) * 0.7 + smoothstep(0.3, 1.0, f) * 0.5;
          float ends = smoothstep(0.0, 0.03, vUv.y) * smoothstep(1.0, 0.72, vUv.y);
          vec3 c = mix(vec3(0.93, 0.9, 0.78), vec3(0.86, 0.95, 1.0), vUv.y);
          gl_FragColor = vec4(c, (0.18 + streak) * uPower * ends * smoothstep(0.0, 0.45, vFacing) * smoothstep(0.8, 3.5, vFar) * smoothstep(170.0, 70.0, vFar));
          #include <colorspace_fragment>
        }`,
    }));
    mesh.frustumCulled = false;
    group.add(mesh);
  });
  // Leaves and petals that fly round in it
  const COUNT = 90;
  const bits = new THREE.InstancedMesh(plume(0.3), new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), COUNT);
  bits.frustumCulled = false;
  const rand = random(61), tones = ['#8fb04a', '#d8a83c', '#c4683a', '#f4f0e0', '#f2a8c0'], tint = new THREE.Color();
  const items = Array.from({ length: COUNT }, (_, i) => {
    bits.setColorAt(i, tint.set(tones[i % tones.length]));
    return { at: rand(), speed: 0.055 + rand() * 0.06, round: 3 + rand() * 2.5, size: 0.16 + rand() * 0.2, out: 0.8 + rand() * 0.6 };
  });
  group.add(bits);
  const m = new THREE.Object3D();
  return {
    group,
    update(seconds) {
      items.forEach((b, i) => {
        const t = (b.at + seconds * b.speed) % 1, a = seconds * b.round * (1.2 - t * 0.6) + i;
        const r = wide(t) * b.out;
        m.position.set(Math.cos(a) * r + Math.sin(t * 4 + seconds * 1.1) * 0.7 * t * (1 - 0.4 * t), t * tall, Math.sin(a) * r + Math.cos(t * 3.1 + seconds * 0.8) * 0.7 * t * (1 - 0.4 * t));
        m.rotation.set(seconds * 3 + i, -a, seconds * 2);
        m.scale.setScalar(b.size * smooth(0, 0.05, t) * smooth(1, 0.8, t));
        m.updateMatrix();
        bits.setMatrixAt(i, m.matrix);
      });
      bits.instanceMatrix.needsUpdate = true;
    },
  };
}

// A goblin balloon: patches of every cloth they could find, tusks, and a basket for four.
function createBalloon() {
  const cloth = ['#c4503a', '#e8b84a', '#3f8a80', '#7a5a9a', '#d8884a', '#5a7fa8', '#efe0bc'].map((c) => new THREE.Color(c));
  const body = new Kit();
  const bag = lathe([[0.75, 0], [1.25, 0.55], [2.3, 1.7], [3.1, 3.1], [3.4, 4.5], [3.15, 5.9], [2.35, 7], [1.2, 7.65], [0.001, 7.85]].flatMap((p, i, all) => (i ? [[mix(all[i - 1][0], p[0], 0.5) + 0.06, mix(all[i - 1][1], p[1], 0.5)], p] : [p])), 48);
  // One colour for each face, so that the patches have sharp edges
  const patches = bag.toNonIndexed(), pos = patches.attributes.position;
  const tones = [];
  for (let i = 0; i < pos.count; i += 3) {
    const x = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3, y = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3, z = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3;
    const gore = Math.floor(((Math.atan2(z, x) / Math.PI + 1) / 2) * 12), row = Math.floor(y / 1.6 + (gore % 2) * 0.5);
    tones.push(cloth[(gore * 3 + row * 2 + (row * gore) % 3) % cloth.length]);
  }
  let k = 0;
  body.add(patches, '#ffffff', { at: [0, 4.1, 0], finish: 'cloth', paint: (p, n, c) => { c.copy(tones[Math.floor(k++ / 3)]).multiplyScalar(0.86 + 0.22 * noise(p.x * 2 + 40, p.y * 2, p.z * 2 + 40)); } });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    body.add(limb([[c * 0.78, 4.1, s * 0.78], [c * 2.36, 5.8, s * 2.36], [c * 3.46, 8.6, s * 3.46], [c * 2.4, 11.1, s * 2.4], [0, 11.98, 0]], [0.035, 0.05, 0.05, 0.045, 0.05], 5), '#e8d8b0');
  }
  // A cheerful face on two sides
  for (const f of [0, Math.PI]) {
    const face = new Kit();
    face.add(ball(20, 14), '#fbf4e2', { at: [0.95, 9.2, -2.95], rot: [0.12, -0.3, 0], scale: [0.62, 0.68, 0.2], mirror: true }).add(ball(16, 12), '#2b2320', { at: [0.9, 9.15, -3.12], rot: [0.12, -0.3, 0], scale: [0.28, 0.36, 0.12], mirror: true });
    face.add(limb([[-1.25, 7.75, -3.02], [-0.5, 7.4, -3.32], [0.5, 7.4, -3.32], [1.25, 7.75, -3.02]], [0.05, 0.1, 0.1, 0.05], 8), '#4d2420');
    face.add(cone(0.17, 0.6, 9), '#fbf4e2', { at: [0.62, 7.72, -3.3], mirror: true });
    body.include(face, { rot: [0, f, 0] });
  }
  // Ears like a goblin's
  body.add(limb([[3.1, 9.1, 0], [4.3, 9.7, 0.1], [5.2, 10.5, 0.2]], [0.62, 0.42, 0.03], 10), '#8fb04a', { top: '#c4d67a', scale: [1, 1, 1], mirror: true });
  // Basket
  body.add(lathe([[0.001, 0.12], [0.86, 0.12], [0.9, 0.3], [1.02, 1.0], [0.94, 1.02], [0.82, 0.34], [0.001, 0.33]], 26), '#a8743f', { top: '#d8a868', paint: (p, n, c) => c.multiplyScalar(0.82 + 0.2 * Math.sign(Math.sin(p.y * 42) * Math.sin(Math.atan2(p.z, p.x) * 26))) });
  body.add(ring(0.98, 0.07), '#6b4329', { at: [0, 1.02, 0], rot: [Math.PI / 2, 0, 0] }).add(ring(0.9, 0.06), '#6b4329', { at: [0, 0.2, 0], rot: [Math.PI / 2, 0, 0] });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.5, c = Math.cos(a), s = Math.sin(a);
    body.add(limb([[c * 0.96, 1, s * 0.96], [c * 0.86, 2.6, s * 0.86], [c * 0.78, 4.15, s * 0.78]], [0.022, 0.022], 5), '#cbb892');
    if (i % 2) body.add(ball(10, 8), '#b89a6a', { at: [c * 1.12, 0.62, s * 1.12], scale: [0.15, 0.22, 0.15] });
  }
  body.add(rod(0.16, 0.12, 0.3, 10), '#5a5f6a', { at: [0, 3.05, 0], finish: 'metal' });
  for (const a of [0, 2.09, 4.19]) body.add(limb([[Math.cos(a) * 0.1, 3.05, Math.sin(a) * 0.1], [Math.cos(a) * 0.84, 3.2, Math.sin(a) * 0.84]], [0.025, 0.025], 5), '#5a5f6a', { finish: 'metal' });
  const group = new THREE.Group();
  group.add(body.build());
  const flame = new Kit().add(cone(0.17, 0.95, 9), '#ff8a2a', { at: [0, 0.45, 0], top: '#ffe89a', finish: 'glow' }).add(cone(0.09, 0.6, 7), '#ffd36b', { at: [0.02, 0.3, 0], top: '#fff8d8', finish: 'glow' }).build({}, false);
  flame.position.y = 3.2;
  group.add(flame);
  return {
    group,
    update(b, seconds) {
      const up = b.flying ? 1 : 0.35;
      group.position.set(b.x, b.y + (b.flying ? 0 : Math.max(0, Math.sin(seconds * 1.3)) * 0.03), b.z);
      group.rotation.set(Math.sin(seconds * 0.9) * 0.018, Math.sin(seconds * 0.13) * 0.05, Math.cos(seconds * 0.7) * 0.018);
      flame.scale.set(1, up * (0.85 + 0.25 * Math.sin(seconds * 23) + 0.15 * Math.sin(seconds * 41)), 1);
    },
  };
}

function createClouds() {
  const rand = random(77);
  const material = softEdge(new THREE.MeshLambertMaterial({ transparent: true, opacity: 0.95, depthWrite: false, emissive: '#a8bccc', emissiveIntensity: 0.6 }));
  const puffs = [];
  for (let i = 0; i < 13; i++) {
    const a = i * 2.39996, far = 27 + rand() * 40, y = ISLE.top - 10 + rand() * 17;
    for (let k = 0; k < 4; k++) puffs.push({ a: a + (k - 1.5) * 3.2 / far, far: far + rand() * 3, y: y + rand() * 1.4 - (k % 3 ? 0 : 0.6), size: 2 + rand() * 2.4, speed: 0.0035 });
  }
  const mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 3), material, puffs.length);
  mesh.frustumCulled = false;
  const m = new THREE.Object3D();
  return {
    mesh,
    update(seconds) {
      puffs.forEach((p, i) => {
        const a = p.a + seconds * p.speed;
        m.position.set(ISLE.x + Math.cos(a) * p.far, p.y + Math.sin(seconds * 0.2 + p.a) * 0.5, ISLE.z + Math.sin(a) * p.far);
        m.scale.set(p.size * 1.25, p.size * 0.95, p.size * 1.25);
        m.updateMatrix();
        mesh.setMatrixAt(i, m.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

/** time: the shared clock of the shaders. */
export function createSkyRides(land, time) {
  const group = new THREE.Group();
  const whirl = createWhirlwind(land.ways.whirl, time), balloon = createBalloon(), clouds = createClouds();
  group.add(balloon.group, clouds.mesh, whirl.group);
  return {
    group,
    /** b: the balloon of the world, see rides.js. */
    update(b, seconds) {
      whirl.group.visible = isRunning(land);
      whirl.update(seconds);
      clouds.update(seconds);
      balloon.update(b, seconds);
    },
  };
}
