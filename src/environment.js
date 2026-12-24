// The clearing: sky, ground, ruins, forest and grass.
import * as THREE from '../vendor/three.module.js';
import { ARENA_HALF, BLOCKS } from './sim.js';
import { Kit, ball, boulder, brick, cone, limb, noise, random, rod } from './kit.js';

const SUN = new THREE.Vector3(-0.7, 0.66, 0.3).normalize();
const HAZE = '#d9cfae';

function createSky() {
  const top = new THREE.Color('#3f7fae'), middle = new THREE.Color('#9cc4c4'), low = new THREE.Color('#f3d9a4');
  const sun = new THREE.Color('#fff0c4');
  const kit = new Kit().add(ball(48, 32), '#ffffff', {
    finish: 'glow', scale: 180,
    paint: (p, n, c) => {
      const h = Math.max(0, p.y / 180);
      c.copy(low).lerp(middle, Math.min(1, h * 3.2)).lerp(top, Math.min(1, Math.max(0, h - 0.2) * 1.5));
      const glow = Math.max(0, p.clone().normalize().dot(SUN));
      c.lerp(sun, glow ** 6 * 0.55);
    },
  });
  const sky = kit.build({ glow: new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }) });
  sky.traverse((o) => { o.receiveShadow = false; o.renderOrder = -1; });
  return sky;
}

// 0 where the ground is trodden earth, 1 where grass grows.
function grassiness(x, z) {
  const d = Math.max(Math.abs(x), Math.abs(z));
  const worn = noise(x * 0.16 + 40, z * 0.16 + 40) * 0.65 + noise(x * 0.5 + 90, z * 0.5 + 90) * 0.35;
  const centre = Math.max(0, 1 - Math.hypot(x, z) / 9) * 0.45;
  return Math.min(1, Math.max(0, (worn - centre - 0.3) * 4 + (d > ARENA_HALF ? 1 : 0)));
}

// Flat where players and cameras go, rising into hills beyond.
function groundHeight(x, z) {
  const away = Math.max(0, Math.hypot(x, z) - 31);
  return Math.min(away * 0.16, 7) * (0.5 + noise(x * 0.05 + 20, z * 0.05 + 20));
}

function grainTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(size, size);
  const rand = random(3);
  for (let i = 0; i < size * size; i++) {
    const v = 205 + rand() * 50;
    image.data.set([v, v, v, 255], i * 4);
  }
  ctx.putImageData(image, 0, 0);
  ctx.globalAlpha = 0.18;
  for (let i = 0; i < 500; i++) {
    ctx.fillStyle = rand() > 0.5 ? '#ffffff' : '#5c5c5c';
    ctx.beginPath();
    ctx.arc(rand() * size, rand() * size, 1 + rand() * 4, 0, Math.PI * 2);
    ctx.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(70, 70);
  texture.anisotropy = 8;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function createGround() {
  const g = new THREE.PlaneGeometry(260, 260, 190, 190).rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  const colors = new Float32Array(p.count * 3);
  const earth = new THREE.Color('#9a7a50'), earth2 = new THREE.Color('#b3936a');
  const grass = new THREE.Color('#5d8238'), grass2 = new THREE.Color('#86a34a');
  const a = new THREE.Color(), b = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    p.setY(i, groundHeight(x, z));
    const n = noise(x * 0.35 + 70, z * 0.35 + 70);
    a.copy(earth).lerp(earth2, n);
    b.copy(grass).lerp(grass2, n);
    a.lerp(b, grassiness(x, z)).toArray(colors, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.computeVertexNormals();
  const ground = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, map: grainTexture() }));
  ground.receiveShadow = true;
  return ground;
}

const STONES = ['#a39a88', '#8f8a80', '#b3a78e', '#99907c', '#a8a196'];
const MOSS = new THREE.Color('#7d9a45');

function createRuins() {
  const rand = random(11);
  const kit = new Kit();
  const pick = () => STONES[Math.floor(rand() * STONES.length)];
  const mossy = (amount) => (p, n, c) => {
    if (n.y > 0.5 && noise(p.x * 0.9 + 60, p.z * 0.9 + 60, p.y) > 1 - amount) c.lerp(MOSS, 0.75);
  };
  const stone = (x, y, z, w, h, d, turn = 0, moss = 0.45) =>
    kit.add(brick(rand() * 50), pick(), { at: [x, y, z], rot: [0, turn, 0], scale: [w, h, d], finish: 'stone', paint: mossy(moss) });

  // A row of stones from one corner to the next.
  const row = (x0, z0, x1, z1, y, h, depth, size) => {
    const length = Math.hypot(x1 - x0, z1 - z0);
    const count = Math.max(1, Math.round(length / size));
    const turn = Math.atan2(-(z1 - z0), x1 - x0);
    for (let i = 0; i < count; i++) {
      const t = (i + 0.5) / count;
      stone(x0 + (x1 - x0) * t, y, z0 + (z1 - z0) * t, length / count - 0.02, h - 0.02, depth, turn);
    }
  };

  // Platforms to jump on. The top is exactly at the height the rules use.
  for (const b of BLOCKS) {
    const base = b.h === 2 ? 1 : 0;
    const cap = 0.22;
    const courses = Math.max(1, Math.round((b.h - base - cap) / 0.4));
    const h = (b.h - base - cap) / courses;
    const x = b.w / 2 - 0.2, z = b.d / 2 - 0.2;
    kit.add(new THREE.BoxGeometry(1, 1, 1), '#4d463c', { at: [b.x, (b.h - 0.12) / 2, b.z], scale: [b.w - 0.25, b.h - 0.12, b.d - 0.25] });
    for (let i = 0; i < courses; i++) {
      const y = base + h * (i + 0.5);
      const size = 0.75 + (i % 2) * 0.25;
      row(b.x - x, b.z - z, b.x + x, b.z - z, y, h, 0.36, size);
      row(b.x - x, b.z + z, b.x + x, b.z + z, y, h, 0.36, size);
      row(b.x - x, b.z - z, b.x - x, b.z + z, y, h, 0.36, size);
      row(b.x + x, b.z - z, b.x + x, b.z + z, y, h, 0.36, size);
    }
    const nx = Math.round(b.w / 0.85), nz = Math.round(b.d / 0.85);
    for (let i = 0; i < nx; i++) {
      for (let j = 0; j < nz; j++) {
        stone(b.x - b.w / 2 + ((i + 0.5) * b.w) / nx, b.h - cap / 2, b.z - b.d / 2 + ((j + 0.5) * b.d) / nz, b.w / nx, cap, b.d / nz, 0, 0.55);
      }
    }
  }

  // A broken wall marks the edge. It is low, so cameras can see over it.
  const edge = ARENA_HALF + 0.4;
  for (const s of [-1, 1]) {
    for (let i = 0; i < 26; i++) {
      const at = -edge + ((i + 0.5) * edge * 2) / 26;
      for (const [x, z, turn] of [[at, s * edge, 0], [s * edge, at, Math.PI / 2]]) {
        const jitter = turn + (rand() - 0.5) * 0.12;
        stone(x, 0.22, z, 1.42, 0.46, 0.75, jitter);
        if (rand() > 0.3) stone(x + (rand() - 0.5) * 0.2, 0.62, z, 1 + rand() * 0.35, 0.36, 0.65, jitter + (rand() - 0.5) * 0.2);
      }
    }
  }
  // Corner pillars with lanterns.
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const x = sx * edge, z = sz * edge;
      stone(x, 0.3, z, 1.5, 0.6, 1.5);
      for (let i = 0; i < 4; i++) {
        kit.add(rod(0.44, 0.47, 0.5, 9), pick(), { at: [x, 0.84 + i * 0.5, z], rot: [0, i * 0.7, 0], finish: 'stone', paint: mossy(0.4) });
      }
      stone(x, 2.7, z, 1.15, 0.24, 1.15);
      kit.add(rod(0.17, 0.17, 0.4, 6), '#ffc766', { at: [x, 3.03, z], finish: 'glow' });
      kit.add(cone(0.32, 0.26, 6), '#4a4038', { at: [x, 3.36, z], finish: 'metal' });
    }
  }
  // Paving that has mostly sunk into the ground.
  for (let i = 0; i < 130; i++) {
    const a = rand() * Math.PI * 2, r = 2 + rand() ** 0.7 * 13;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (BLOCKS.some((b) => Math.abs(x - b.x) < b.w / 2 + 0.5 && Math.abs(z - b.z) < b.d / 2 + 0.5)) continue;
    const size = 0.4 + rand() * 0.45;
    kit.add(rod(size, size * 1.06, 0.1, 5 + Math.floor(rand() * 3)), pick(), { at: [x, -0.015, z], rot: [0, rand() * 6, 0], scale: [1, 1, 0.8], finish: 'stone', paint: mossy(0.35) });
  }
  return kit.build();
}

function createForest() {
  const rand = random(29);
  const kit = new Kit();
  const greens = [['#2f5a3a', '#6f9a4a'], ['#3c6b3a', '#92ad4e'], ['#35604a', '#7fa35c'], ['#8a6a2e', '#d9a648']];
  const pickGreen = () => greens[rand() > 0.9 ? 3 : Math.floor(rand() * 3)];
  for (let i = 0; i < 105; i++) {
    const a = i * 2.39996;
    // Nearest trees stay clear of a camera pressed against the edge.
    const r = 34 + (i / 105) * 46 + rand() * 4;
    const x = Math.cos(a) * r, z = Math.sin(a) * r, y = groundHeight(x, z) - 0.2;
    const s = 0.9 + rand() * 0.8;
    const [low, high] = pickGreen();
    const near = r < 55;
    if (rand() > 0.45) {
      kit.add(rod(0.16 * s, 0.34 * s, 2.4 * s, 7), '#5b4030', { at: [x, y + 1.2 * s, z], finish: 'stone' });
      for (let k = 0; k < 4; k++) {
        const w = (2.1 - k * 0.44) * s;
        kit.add(boulder(rand() * 60, 1, 0.3), low, { at: [x, y + (2.1 + k * 1.25) * s, z], rot: [0, rand() * 6, 0], scale: [w, (1.15 - k * 0.1) * s, w], top: high, finish: 'stone' });
      }
      kit.add(cone(0.55 * s, 1.5 * s, 7), low, { at: [x, y + 7 * s, z], top: high, finish: 'stone' });
    } else {
      kit.add(limb([[x, y, z], [x + 0.25 * s, y + 1.8 * s, z], [x - 0.1 * s, y + 3.8 * s, z + 0.2]], [0.5 * s, 0.32 * s, 0.24 * s], 8), '#6b4d36');
      for (let k = 0; k < 6; k++) {
        const b = k * 2.4, d = k ? 1.35 * s : 0, w = (k ? 1.35 : 1.9) * s * (0.85 + rand() * 0.3);
        kit.add(boulder(rand() * 60, near ? 2 : 1, 0.35), low, { at: [x + Math.cos(b) * d, y + (4.6 + (k ? rand() * 0.9 - 0.3 : 0.7)) * s, z + Math.sin(b) * d], scale: [w, w * 0.8, w], top: high, finish: 'stone' });
      }
    }
  }
  // Boulders and mushrooms just outside the wall.
  for (let i = 0; i < 46; i++) {
    const a = rand() * Math.PI * 2, r = 28 + rand() * 9;
    const x = Math.cos(a) * r, z = Math.sin(a) * r, y = groundHeight(x, z);
    if (i % 3) {
      const s = 0.3 + rand() * 0.9;
      kit.add(boulder(rand() * 60, 2, 0.45), '#8a857b', { at: [x, y + s * 0.3, z], scale: [s, s * 0.75, s], finish: 'stone', paint: (p, n, c) => { if (n.y > 0.6) c.lerp(MOSS, 0.8); } });
    } else {
      for (let k = 0; k < 3; k++) {
        const s = 0.5 + rand() * 0.6, mx = x + k * 0.45, mz = z + rand() * 0.5;
        kit.add(rod(0.09 * s, 0.13 * s, 0.6 * s, 8), '#eadfc8', { at: [mx, y + 0.3 * s, mz] });
        kit.add(new THREE.SphereGeometry(1, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), '#c4533c', { at: [mx, y + 0.55 * s, mz], scale: [0.38 * s, 0.3 * s, 0.38 * s], top: '#e88a5a' });
      }
    }
  }
  return kit.build();
}

function bladesGeometry() {
  // Five curved blades per tuft.
  const positions = [], colors = [], normals = [];
  const rand = random(5);
  const low = new THREE.Color('#4c7030'), high = new THREE.Color('#b3c665');
  for (let b = 0; b < 5; b++) {
    const a = b * 1.26 + rand(), r = 0.05 + rand() * 0.12, h = 0.26 + rand() * 0.2, w = 0.028, bend = 0.1 + rand() * 0.1;
    const cx = Math.cos(a), cz = Math.sin(a);
    const at = (side, t) => [cx * (r + bend * t * t) - cz * w * side * (1 - t), h * t, cz * (r + bend * t * t) + cx * w * side * (1 - t)];
    for (const [side, t] of [[-1, 0], [1, 0], [-1, 0.55], [1, 0], [1, 0.55], [-1, 0.55], [-1, 0.55], [1, 0.55], [0, 1]]) {
      positions.push(...at(side, t));
      normals.push(0, 1, 0);
      colors.push(...low.clone().lerp(high, t).toArray());
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return g;
}

function flowerGeometry() {
  const kit = new Kit().add(rod(0.008, 0.01, 0.3, 4), '#5c8038', { at: [0, 0.15, 0] });
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    kit.add(ball(6, 4), '#ffffff', { at: [Math.cos(a) * 0.045, 0.31, Math.sin(a) * 0.045], scale: [0.035, 0.012, 0.035] });
  }
  kit.add(ball(6, 4), '#f2b632', { at: [0, 0.32, 0], scale: 0.025 });
  return kit.build().children[0].geometry;
}

function scatter(geometry, count, reach, seed, wind, place) {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = wind;
    shader.vertexShader = `uniform float uTime;\n${shader.vertexShader}`.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      vec2 root = instanceMatrix[3].xz;
      float sway = sin(uTime * 1.7 + root.x * 0.45 + root.y * 0.3) + 0.4 * sin(uTime * 4.1 + root.x * 2.0);
      transformed.xz += vec2(0.8, 0.5) * sway * position.y * position.y * 0.45;`);
    // Blades are lit as part of the ground, whichever side is showing.
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize(vNormal);');
  };
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  const rand = random(seed);
  const m = new THREE.Object3D();
  const tint = new THREE.Color();
  let placed = 0;
  for (let tries = 0; placed < count && tries < count * 8; tries++) {
    const x = (rand() * 2 - 1) * reach, z = (rand() * 2 - 1) * reach;
    if (rand() > grassiness(x, z)) continue;
    if (BLOCKS.some((b) => Math.abs(x - b.x) < b.w / 2 + 0.1 && Math.abs(z - b.z) < b.d / 2 + 0.1)) continue;
    m.position.set(x, groundHeight(x, z), z);
    m.rotation.y = rand() * 6.3;
    m.scale.setScalar(0.7 + rand() * 0.7);
    m.updateMatrix();
    mesh.setMatrixAt(placed, m.matrix);
    mesh.setColorAt(placed, place(tint, rand));
    placed++;
  }
  mesh.count = placed;
  mesh.receiveShadow = true;
  mesh.computeBoundingSphere();
  return mesh;
}

function createFireflies(time) {
  const rand = random(17);
  const count = 140;
  const g = new THREE.BufferGeometry();
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    positions.set([(rand() * 2 - 1) * 26, 0.5 + rand() * 4.5, (rand() * 2 - 1) * 26], i * 3);
  }
  g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: time },
    vertexShader: `uniform float uTime; varying float vGlow;
      void main() {
        vec3 p = position + vec3(sin(uTime * 0.4 + position.z), sin(uTime * 0.6 + position.x) * 0.5, cos(uTime * 0.3 + position.x)) * 1.2;
        vGlow = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(uTime * 1.6 + position.x * 7.0), 2.0);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp(90.0 / -mv.z, 2.0, 16.0);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `varying float vGlow;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        gl_FragColor = vec4(1.0, 0.86, 0.45, pow(max(0.0, 1.0 - d), 2.0) * vGlow);
      }`,
  });
  return new THREE.Points(g, material);
}

export function createEnvironment(renderer) {
  const scene = new THREE.Scene();
  const time = { value: 0 };
  const sky = createSky();

  // Light everything from the sky itself, so metal and eyes have something to reflect.
  const skyOnly = new THREE.Scene();
  skyOnly.add(sky);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(170, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#6b6a3e' }));
  floor.position.y = -4;
  skyOnly.add(floor);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(skyOnly, 0, 0.1, 400).texture;
  scene.environmentIntensity = 0.6;
  pmrem.dispose();

  scene.add(sky);
  scene.fog = new THREE.Fog(HAZE, 32, 125);
  scene.add(new THREE.HemisphereLight('#bcd8ff', '#7a6a3c', 0.55));

  const sun = new THREE.DirectionalLight('#ffdca6', 3.4);
  sun.position.copy(SUN).multiplyScalar(45);
  sun.castShadow = true;
  sun.shadow.mapSize.set(3072, 3072);
  sun.shadow.normalBias = 0.05;
  sun.shadow.bias = -0.0004;
  Object.assign(sun.shadow.camera, { left: -28, right: 28, top: 24, bottom: -24, near: 5, far: 90 });
  scene.add(sun);

  scene.add(createGround(), createRuins(), createForest(), createFireflies(time));
  const grass = scatter(bladesGeometry(), 11000, 31, 41, time, (c, rand) => c.setHSL(0.2 + rand() * 0.06, 0.35, 0.72 + rand() * 0.2));
  const allGrass = grass.count;
  scene.add(grass);
  const petals = ['#ffffff', '#ffd9e6', '#cfd8ff', '#ffe9a8'];
  scene.add(scatter(flowerGeometry(), 420, 29, 43, time, (c, rand) => c.set(petals[Math.floor(rand() * petals.length)])));

  return {
    scene,
    update(seconds) { time.value = seconds; },
    /** share: 0 to 1. Tufts are in random order, so fewer of them still cover everything evenly. */
    setGrass(share) { grass.count = Math.round(allGrass * share); },
  };
}
