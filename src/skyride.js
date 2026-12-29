// Draws the ways up to the owls: the hot spring, the goblins' balloon, and the clouds around the islands.
import * as THREE from '../vendor/three.module.js';
import { isRunning } from './rides.js';
import { ISLES } from './island.js';
import { Kit, ball, cone, lathe, limb, ring, rod, softEdge } from './kit.js';
import { mix, noise, random, smooth } from './noise.js';

// Steam, bubbles and, once the way up is open, a jet of water that rises and falls.
function createHotSpring([from], time) {
  const TALL = 11, group = new THREE.Group();
  group.position.set(from.x, from.y + 0.12, from.z);
  const jet = new THREE.Group();
  [[1, 0.62], [0.55, 0.85]].forEach(([size, power], i) => {
    const profile = Array.from({ length: 24 }, (_, k) => { const t = k / 23; return [size * (0.95 - 0.35 * smooth(0, 0.5, t) + 1.5 * smooth(0.72, 1, t) ** 2), t * TALL - 1.4 * smooth(0.86, 1, t)]; });
    const mesh = new THREE.Mesh(lathe(profile, 28), new THREE.ShaderMaterial({
      uniforms: { uTime: time, uPower: { value: power }, uSeed: { value: i * 3.7 } },
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: `uniform float uTime, uSeed; varying vec2 vUv; varying float vFar, vFacing;
        void main() {
          vUv = vec2(uv.x, position.y / ${TALL.toFixed(1)});
          vec3 p = position;
          p.xz *= 1.0 + 0.1 * sin(uv.x * 25.13 + vUv.y * 9.0 - uTime * 11.0 + uSeed);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          vFar = -mv.z;
          vFacing = abs(dot(normalize(normalMatrix * normal), normalize(mv.xyz)));
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `uniform float uTime, uPower, uSeed; varying vec2 vUv; varying float vFar, vFacing;
        void main() {
          float a = vUv.x * 6.28318;
          float streak = 0.5 + 0.5 * sin(a * 9.0 + sin(vUv.y * 14.0 - uTime * 13.0 + uSeed) * 1.6);
          float gush = 0.5 + 0.5 * sin(vUv.y * 22.0 - uTime * 17.0 + a * 2.0);
          vec3 c = mix(vec3(0.35, 0.78, 0.9), vec3(1.0), 0.35 + 0.4 * streak * gush + 0.4 * vUv.y);
          gl_FragColor = vec4(c, (0.35 + 0.65 * streak * gush) * uPower * smoothstep(1.0, 0.8, vUv.y) * smoothstep(0.0, 0.35, vFacing) * smoothstep(0.6, 2.5, vFar));
          #include <colorspace_fragment>
        }`,
    }));
    mesh.frustumCulled = false;
    jet.add(mesh);
  });
  group.add(jet);
  const STEAM = 26, DROPS = 60;
  const steam = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 3), softEdge(new THREE.MeshLambertMaterial({ transparent: true, opacity: 0.4, depthWrite: false, emissive: '#b8c8d0', emissiveIntensity: 0.55 })), STEAM);
  const drops = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ color: '#d8f6ff', roughness: 0.15, emissive: '#5ab8d0', emissiveIntensity: 0.35 }), DROPS);
  steam.frustumCulled = drops.frustumCulled = false;
  group.add(steam, drops);
  const m = new THREE.Object3D();
  return {
    group,
    /** open: throws heroes up to the island. */
    update(seconds, open) {
      const rise = open ? 0.72 + 0.28 * Math.sin(seconds * 1.7) * Math.sin(seconds * 0.63 + 1) : 0;
      jet.visible = open;
      jet.scale.set(1, Math.max(0.01, rise), 1);
      for (let i = 0; i < STEAM; i++) {
        const t = (seconds * 0.09 + i / STEAM) % 1, a = i * 2.4 + t * 2;
        m.position.set(Math.cos(a) * (0.7 + t * 2.2) + t * t * 3, t * (open ? 15 : 7), Math.sin(a) * (0.7 + t * 2.2));
        m.scale.setScalar((0.6 + t * 2.4) * smooth(0, 0.15, t) * smooth(1, 0.6, t));
        m.updateMatrix();
        steam.setMatrixAt(i, m.matrix);
      }
      for (let i = 0; i < DROPS; i++) {
        // Bubbles that hop on the water, and drops that fall from the top of the jet
        const t = (seconds * (0.5 + (i % 7) * 0.05) + i * 0.618) % 1, a = i * 2.4, high = open && i % 3;
        const out = high ? 0.5 + t * (1.4 + (i % 5) * 0.35) : 0.4 + (i % 9) * 0.2;
        m.position.set(Math.cos(a) * out, high ? TALL * rise * (1 - t * t) : Math.sin(t * Math.PI) * 0.4, Math.sin(a) * out);
        m.scale.setScalar((high ? 0.09 : 0.06) * (0.6 + (i % 4) * 0.25));
        m.updateMatrix();
        drops.setMatrixAt(i, m.matrix);
      }
      steam.instanceMatrix.needsUpdate = drops.instanceMatrix.needsUpdate = true;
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
  const material = softEdge(new THREE.MeshLambertMaterial({ transparent: true, opacity: 0.95, depthWrite: false, emissive: '#c4d4e2', emissiveIntensity: 1.1 }));
  const puffs = [];
  for (const isle of ISLES) for (let i = 0; i < 11; i++) {
    const a = i * 2.39996, far = 27 + rand() * 40, y = isle.top - 10 + rand() * 17;
    for (let k = 0; k < 4; k++) puffs.push({ isle, a: a + (k - 1.5) * 3.2 / far, far: far + rand() * 3, y: y + rand() * 1.4 - (k % 3 ? 0 : 0.6), size: 2 + rand() * 2.4, speed: 0.0035 });
  }
  const mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 3), material, puffs.length);
  mesh.frustumCulled = false;
  const m = new THREE.Object3D();
  return {
    mesh,
    update(seconds) {
      puffs.forEach((p, i) => {
        const a = p.a + seconds * p.speed;
        m.position.set(p.isle.x + Math.cos(a) * p.far, p.y + Math.sin(seconds * 0.2 + p.a) * 0.5, p.isle.z + Math.sin(a) * p.far);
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
  const spring = createHotSpring(land.ways.spring, time), balloon = createBalloon(), clouds = createClouds();
  group.add(balloon.group, clouds.mesh, spring.group);
  return {
    group,
    /** b: the balloon of the world, see rides.js. */
    update(b, seconds) {
      spring.update(seconds, isRunning(land, 'spring'));
      clouds.update(seconds);
      balloon.update(b, seconds);
    },
  };
}
