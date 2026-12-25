// Draws the land that land.js lays out: ground, plants, lava, sky and weather.
import * as THREE from '../vendor/three.module.js';
import { biomes, pathDistance } from './land.js';
import { FINISH, ball, Kit, plume, rod, softEdge } from './kit.js';
import { mix, noise, random, smooth } from './noise.js';
import { ISLE, reachOf } from './island.js';
import { PROPS, windmillSails } from './props.js';
import { createSkyRides } from './skyride.js';
import { caveLights, createCaveRock } from './underground.js';

const SUN = new THREE.Vector3(-0.7, 0.66, 0.3).normalize();

// How each biome looks: haze and its distances, sky from top to horizon, and light.
const MOODS = {
  meadow: { fog: '#d9cfae', near: 40, far: 150, top: '#3f7fae', middle: '#9cc4c4', low: '#f3d9a4', sun: '#ffdca6', power: 3.4, fill: 0.6 },
  forest: { fog: '#b5c08c', near: 20, far: 105, top: '#5a98a8', middle: '#a9c9a4', low: '#e9e0a0', sun: '#ffe2a0', power: 3.9, fill: 1.0 },
  snow: { fog: '#cfdcec', near: 26, far: 135, top: '#4478b8', middle: '#a4c6e6', low: '#eef2f6', sun: '#fff0dc', power: 2.7, fill: 0.7 },
  volcano: { fog: '#96604e', near: 24, far: 120, top: '#4a3c50', middle: '#a0604e', low: '#f0a05c', sun: '#ffae78', power: 2.8, fill: 0.7 },
  // Up on the owls' island, with a view over the whole valley
  sky: { fog: '#c2d9e8', near: 60, far: 185, top: '#2f6fb8', middle: '#8cc4e8', low: '#f4e6cc', sun: '#fff0cc', power: 3.5, fill: 0.75 },
  // Below the ground, the sun stands for a faint light from above.
  tunnel: { fog: '#2a2630', near: 6, far: 60, top: '#4478b8', middle: '#a4c6e6', low: '#e6e2d8', sun: '#c8c4e0', power: 0.9, fill: 0.5, shine: 0.3 },
  crystal: { fog: '#33276a', near: 10, far: 68, top: '#2a2050', middle: '#33276a', low: '#4a3a90', sun: '#b8b4ff', power: 1.3, fill: 0.75, shine: 0.45 },
  colony: { fog: '#4a2c1c', near: 8, far: 60, top: '#4a2c1c', middle: '#4a2c1c', low: '#6a4028', sun: '#ffcf94', power: 1.5, fill: 0.7, shine: 0.35 },
};
const ALOFT = { shine: 0.6 }; // how much light comes from the sky itself, unless a mood says otherwise
for (const [name, mood] of Object.entries(MOODS)) MOODS[name] = { ...ALOFT, ...mood };
for (const mood of Object.values(MOODS)) for (const key of ['fog', 'top', 'middle', 'low', 'sun']) mood[key] = new THREE.Color(mood[key]);

function createSky() {
  const uniforms = { uTop: { value: new THREE.Color() }, uMiddle: { value: new THREE.Color() }, uLow: { value: new THREE.Color() }, uSun: { value: SUN } };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24), new THREE.ShaderMaterial({
    uniforms, side: THREE.BackSide, depthWrite: false,
    vertexShader: `varying vec3 vDir;
      void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec3 vDir; uniform vec3 uTop, uMiddle, uLow, uSun;
      void main() {
        vec3 dir = normalize(vDir);
        float h = max(0.0, dir.y);
        vec3 c = mix(uLow, uMiddle, min(1.0, h * 3.2));
        c = mix(c, uTop, clamp((h - 0.2) * 1.5, 0.0, 1.0));
        float glow = max(0.0, dot(dir, uSun));
        c = mix(c, vec3(1.0, 0.9, 0.62), pow(glow, 6.0) * 0.5) + vec3(1.0, 0.85, 0.5) * pow(glow, 600.0) * 3.0;
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  sky.renderOrder = -1;
  sky.frustumCulled = false;
  sky.scale.setScalar(170);
  return { sky, uniforms };
}

// ---------------------------------------------------------------- Ground

const tone = (hex) => new THREE.Color(hex);
const GROUND = {
  meadow: [tone('#6d8f3d'), tone('#93ac50')], forest: [tone('#4e6a2e'), tone('#7a6a3a')], snow: [tone('#d3dfee'), tone('#f6faff')], volcano: [tone('#3b3335'), tone('#5e4d49')],
  earth: [tone('#96774f'), tone('#b3936a')], packedSnow: tone('#b4c3d4'), cinder: tone('#85695c'), cobble: [tone('#8d8474'), tone('#aca28c')],
  rock: tone('#857d70'), coldRock: tone('#74808e'), ember: tone('#ff6a1c'), shore: tone('#b8d8e8'),
};

/** Works out the colour of the ground and what grows there, once for every metre. */
function surveyGround(land) {
  const { size } = land;
  const half = size / 2, n = size + 1;
  const colors = new Float32Array(n * n * 3);
  const cover = { grass: new Float32Array(n * n), fern: new Float32Array(n * n), flower: new Float32Array(n * n) };
  const c = new THREE.Color(), d = new THREE.Color();
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = i - half, z = j - half, k = j * n + i;
      const { forest, snow, volcano, meadow } = biomes(x, z);
      const patch = noise(x * 0.17 + 40, z * 0.17 + 40), fine = noise(x * 0.6 + 90, z * 0.6 + 90);
      const slope = Math.hypot(land.height(x + 1, z) - land.height(x - 1, z), land.height(x, z + 1) - land.height(x, z - 1)) / 2;
      c.setRGB(0, 0, 0);
      for (const [w, [a, b], v] of [[meadow, GROUND.meadow, patch], [forest, GROUND.forest, patch * 0.6 + fine * 0.5], [snow, GROUND.snow, patch * 0.5 + 0.4], [volcano, GROUND.volcano, fine]]) {
        if (w > 0) c.add(d.copy(a).lerp(b, Math.min(1, v)).multiplyScalar(w));
      }
      // Bare rock where it is steep
      const steep = smooth(0.75, 1.15, slope + (fine - 0.5) * 0.3);
      c.lerp(d.copy(GROUND.rock).lerp(GROUND.coldRock, snow).lerp(GROUND.volcano[0], volcano).multiplyScalar(0.72 + fine * 0.3 + 0.26 * Math.sin(land.height(x, z) * 1.5 + patch * 5)), steep * 0.92); // with layers
      // Trodden paths, and a cobbled square around the well
      const r = Math.hypot(x, z);
      const square = smooth(12.5, 10, r + (fine - 0.5) * 3);
      const path = Math.max(smooth(2.2, 0.8, pathDistance(x, z) + (fine - 0.5) * 1.6), square);
      d.copy(GROUND.earth[0]).lerp(GROUND.earth[1], fine).lerp(GROUND.packedSnow, snow).lerp(GROUND.cinder, volcano);
      if (square > 0) d.lerp(GROUND.cobble[fine > 0.5 ? 1 : 0], square);
      c.lerp(d, path * 0.85);
      // A warm glow around lava, pale shores around the ice
      let heat = 0;
      for (const p of land.pools) heat = Math.max(heat, smooth(p.r + 2.6, p.r, Math.hypot(x - p.x, z - p.z)));
      for (const p of land.stream) heat = Math.max(heat, smooth(3.4, 1.4, Math.hypot(x - p.x, z - p.z)));
      c.lerp(GROUND.ember, heat * 0.55);
      const icy = smooth(land.ice.r + 1.5, land.ice.r - 1, Math.hypot(x - land.ice.x, z - land.ice.z));
      c.lerp(GROUND.shore, icy);
      c.toArray(colors, k * 3);

      const bare = Math.max(path, steep, heat, icy, smooth(100, 104, r));
      const lush = smooth(0.25, 0.55, patch);
      cover.grass[k] = (meadow * (0.35 + lush * 0.65) + forest * 0.3 * lush) * (1 - bare);
      cover.fern[k] = forest * smooth(0.3, 0.6, fine) * (1 - bare);
      cover.flower[k] = (meadow * smooth(0.5, 0.75, noise(x * 0.1 + 7, z * 0.1 + 7)) + forest * 0.1) * (1 - bare);
    }
  }
  return { colors, cover, n, half };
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
  texture.anisotropy = 8;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

// The ground is cut into patches, so each view only draws the ones it can see.
function createGround(land, { colors, n, half }, map) {
  const group = new THREE.Group();
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, map });
  // Squares that hang in front of an opening are left out. Its frame hides the edges.
  const isOpening = (x, z) => {
    const corners = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([a, b]) => land.caves.sample(x + a, z + b));
    return corners.some((c) => c.d < 0.8) && corners.some((c) => c.roofed) && corners.some((c) => c.inside <= 0);
  };
  const PATCH = 40;
  const normal = new THREE.Vector3();
  for (let pj = 0; pj < land.size; pj += PATCH) {
    for (let pi = 0; pi < land.size; pi += PATCH) {
      const positions = [], normals = [], tints = [], uvs = [], index = [];
      for (let j = 0; j <= PATCH; j++) {
        for (let i = 0; i <= PATCH; i++) {
          const x = pi + i - half, z = pj + j - half, k = (pj + j) * n + pi + i;
          positions.push(x, land.height(x, z), z);
          normal.set(land.height(x - 1, z) - land.height(x + 1, z), 2, land.height(x, z - 1) - land.height(x, z + 1)).normalize();
          normals.push(normal.x, normal.y, normal.z);
          tints.push(colors[k * 3], colors[k * 3 + 1], colors[k * 3 + 2]);
          uvs.push(x * 0.27, z * 0.27);
          if (i < PATCH && j < PATCH && !isOpening(x, z)) {
            // Cut along the same diagonal as land.height.
            const a = j * (PATCH + 1) + i, b = a + PATCH + 1;
            index.push(a, b, a + 1, b, b + 1, a + 1);
          }
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(tints, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      g.setIndex(index);
      const mesh = new THREE.Mesh(g, material);
      mesh.receiveShadow = true;
      group.add(mesh);
    }
  }
  return group;
}

// ---------------------------------------------------------------- Trees, houses, stones

// All still things share one mesh per finish. Each view and each shadow skips what it can't see.
// Where the hero is, seen from the camera that is drawing now.
const heroInView = { value: new THREE.Vector3() };

// Leaves and walls between the camera and its hero turn see-through, dot by dot.
function seeThrough(finish) {
  const material = finish.clone();
  const own = finish.onBeforeCompile;
  material.customProgramCacheKey = () => `see-through ${finish.customProgramCacheKey()}`;
  material.onBeforeCompile = (shader) => {
    own.call(finish, shader);
    shader.uniforms.uHero = heroInView;
    if (finish.isMeshBasicMaterial) { // the others know this already
      shader.vertexShader = `varying vec3 vViewPosition;\n${shader.vertexShader}`.replace('#include <project_vertex>', '#include <project_vertex>\nvViewPosition = -mvPosition.xyz;');
      shader.fragmentShader = `varying vec3 vViewPosition;\n${shader.fragmentShader}`;
    }
    shader.fragmentShader = `uniform vec3 uHero;\n${shader.fragmentShader}`.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      float heroFar = length(uHero);
      vec3 toHero = uHero / heroFar;
      float along = dot(-vViewPosition, toHero);
      float aside = length(-vViewPosition - toHero * along) / mix(0.5, 1.5, along / heroFar);
      float solid = max(smoothstep(0.65, 1.0, aside), smoothstep(heroFar - 1.3, heroFar - 0.7, along)) * smoothstep(0.5, 1.6, length(vViewPosition));
      float dots = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715))));
      if (solid < 0.999 && solid <= dots) discard;`);
  };
  return material;
}

/** below: the things in the caves, or else the things on the hills. */
function createProps(land, below) {
  const models = new Map();
  const totals = new Map();
  const uses = [];
  for (const prop of land.props) {
    if (Boolean(prop.under) !== below) continue;
    const key = [prop.kind, prop.seed, prop.look, prop.w, prop.d, prop.kind === 'ruin' ? prop.tall : ''].join();
    if (!models.has(key)) models.set(key, PROPS[prop.kind](prop).geometries());
    uses.push({ prop, key });
  }
  const count = (finish) => {
    if (!totals.has(finish)) totals.set(finish, { instances: 0, vertices: 0, indices: 0 });
    return totals.get(finish);
  };
  for (const model of models.values()) {
    for (const [finish, g] of model) {
      count(finish).vertices += g.attributes.position.count;
      count(finish).indices += g.index.count;
    }
  }
  for (const { key } of uses) for (const finish of models.get(key).keys()) count(finish).instances++;

  const group = new THREE.Group();
  const meshes = new Map();
  for (const [finish, t] of totals) {
    const mesh = new THREE.BatchedMesh(t.instances, t.vertices, t.indices, seeThrough(FINISH[finish]));
    mesh.sortObjects = false;
    mesh.castShadow = finish !== 'glow';
    mesh.receiveShadow = finish !== 'glow';
    mesh.frustumCulled = false;
    meshes.set(finish, mesh);
    group.add(mesh);
  }
  const ids = new Map();
  const m = new THREE.Object3D();
  const tint = new THREE.Color();
  const rand = random(88);
  for (const { prop, key } of uses) {
    if (!ids.has(key)) ids.set(key, new Map([...models.get(key)].map(([finish, g]) => [finish, meshes.get(finish).addGeometry(g)])));
    m.position.set(prop.x, prop.y, prop.z);
    m.rotation.set(prop.hangs ? Math.PI : 0, prop.yaw, 0);
    m.scale.setScalar(prop.scale);
    if (prop.kind === 'basalt') m.scale.y = prop.tall;
    m.updateMatrix();
    const natural = ['oak', 'tree', 'pine', 'snowpine', 'bush', 'boulder', 'basalt'].includes(prop.kind);
    const v = natural ? 0.86 + rand() * 0.24 : 1;
    for (const [finish, id] of ids.get(key)) {
      const mesh = meshes.get(finish);
      const instance = mesh.addInstance(id);
      mesh.setMatrixAt(instance, m.matrix);
      mesh.setColorAt(instance, tint.setRGB(v, v, v));
    }
  }
  return group;
}

// ---------------------------------------------------------------- Grass, ferns, flowers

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

function fernGeometry() {
  const kit = new Kit();
  const frond = plume(-0.5);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    kit.add(frond, '#35662c', { at: [0, 0.05, 0], rot: [2.15 + (i % 2) * 0.3, a, 0], order: 'YXZ', scale: [0.2, 0.75, 0.5], top: '#86ac48', paint: (p, n) => n.set(0, 1, 0), finish: 'cloth' });
  }
  return kit.geometries().get('cloth');
}

function flowerGeometry() {
  const kit = new Kit().add(rod(0.008, 0.01, 0.3, 4), '#5c8038', { at: [0, 0.15, 0] });
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    kit.add(ball(6, 4), '#ffffff', { at: [Math.cos(a) * 0.045, 0.31, Math.sin(a) * 0.045], scale: [0.035, 0.012, 0.035] });
  }
  kit.add(ball(6, 4), '#f2b632', { at: [0, 0.32, 0], scale: 0.025 });
  return kit.geometries().get('matte');
}

const PLANT_REACH = 42;

function createPlants(land, { cover, n, half }, wind) {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = wind;
    shader.vertexShader = `uniform float uTime;\n${shader.vertexShader}`.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      vec3 root = instanceMatrix[3].xyz;
      float sway = sin(uTime * 1.7 + root.x * 0.45 + root.z * 0.3) + 0.4 * sin(uTime * 4.1 + root.x * 2.0);
      transformed.xz += vec2(0.8, 0.5) * sway * position.y * position.y * 0.45;
      // Shrink away in the distance instead of popping.
      transformed *= smoothstep(${PLANT_REACH.toFixed(1)}, ${(PLANT_REACH * 0.7).toFixed(1)}, distance(root, cameraPosition));`);
    // Blades are lit as part of the ground, whichever side is showing.
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize(vNormal);');
  };
  const petals = ['#ffffff', '#ffd0e0', '#c8d2ff', '#ffe08a', '#ff9d8a'];
  const kinds = [
    { cover: cover.grass, geometry: bladesGeometry(), density: 2.6, size: [0.75, 0.75], tint: (c, rand) => c.setHSL(0.2 + rand() * 0.06, 0.35, 0.72 + rand() * 0.2) },
    { cover: cover.fern, geometry: fernGeometry(), density: 0.42, size: [0.7, 0.7], tint: (c, rand) => c.setHSL(0.22, 0.2, 0.75 + rand() * 0.2) },
    { cover: cover.flower, geometry: flowerGeometry(), density: 0.3, size: [0.9, 0.7], tint: (c, rand) => c.set(petals[Math.floor(rand() * petals.length)]) },
  ];
  const CELL = 16;
  const rand = random(41);
  const m = new THREE.Object3D();
  const tint = new THREE.Color();
  const cells = [];
  const group = new THREE.Group();
  /** share(kind, x, z): how likely something grows there. height(x, z): the ground. */
  function plantCell(cx, cz, share, height) {
    const meshes = [];
    for (const kind of kinds) {
      const spots = [];
      for (let i = 0; i < kind.density * CELL * CELL; i++) {
        const x = cx + rand() * CELL, z = cz + rand() * CELL;
        if (rand() < share(kind, x, z)) spots.push([x, z]);
      }
      if (!spots.length) continue;
      const mesh = new THREE.InstancedMesh(kind.geometry, material, spots.length);
      spots.forEach(([x, z], i) => {
        m.position.set(x, height(x, z), z);
        m.rotation.y = rand() * 6.3;
        m.scale.setScalar(kind.size[0] + rand() * kind.size[1]);
        m.updateMatrix();
        mesh.setMatrixAt(i, m.matrix);
        mesh.setColorAt(i, kind.tint(tint, rand));
      });
      mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      mesh.userData.all = spots.length;
      group.add(mesh);
      meshes.push(mesh);
    }
    const x = cx + CELL / 2, z = cz + CELL / 2;
    if (meshes.length) cells.push({ x, y: height(x, z), z, meshes });
  }
  const onHills = (kind, x, z) => {
    const free = !land.near(x, z).some((c) => c.r > 1.2 && (c.bottom ?? -100) < ISLE.top - 20 && Math.hypot(x - c.x, z - c.z) < c.r);
    return free ? kind.cover[Math.round(z + half) * n + Math.round(x + half)] : 0;
  };
  for (let cx = -half; cx < half; cx += CELL) for (let cz = -half; cz < half; cz += CELL) plantCell(cx, cz, onHills, land.height);
  // The lawn of the island
  const onIsle = (kind, x, z) => {
    const dx = x - ISLE.x, dz = z - ISLE.z, ringPath = Math.abs(Math.hypot(dx, dz - 1) - 5) < 0.9;
    if (Math.hypot(dx, dz) > reachOf(Math.atan2(dz, dx)) - 0.4 || land.near(x, z).some((c) => c.top > ISLE.top + 0.2 && Math.hypot(x - c.x, z - c.z) < c.r + 0.3)) return 0;
    return ringPath || kind.cover === cover.fern ? 0 : kind.cover === cover.flower ? 0.7 : 0.62;
  };
  for (let cx = -32; cx < 32; cx += CELL) for (let cz = -32; cz < 32; cz += CELL) plantCell(ISLE.x + cx, ISLE.z + cz, onIsle, () => ISLE.top);
  return {
    group,
    show({ x, y, z }) {
      for (const cell of cells) {
        const visible = Math.hypot(cell.x - x, cell.y - y, cell.z - z) < PLANT_REACH + CELL * 0.7;
        for (const mesh of cell.meshes) mesh.visible = visible;
      }
    },
    setShare(share) {
      for (const cell of cells) for (const mesh of cell.meshes) mesh.count = Math.ceil(mesh.userData.all * share);
    },
  };
}

// ---------------------------------------------------------------- Lava, ice, smoke, weather

function createLava({ pools, stream, streamWidth }, time) {
  const positions = [], index = [];
  for (const p of pools) {
    const start = positions.length / 3;
    positions.push(p.x, p.y, p.z);
    for (let i = 0; i <= 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      positions.push(p.x + Math.cos(a) * (p.r + 0.9), p.y, p.z + Math.sin(a) * (p.r + 0.9));
      if (i) index.push(start, start + i + 1, start + i);
    }
  }
  const start = positions.length / 3;
  stream.forEach((s, i) => {
    const a = stream[Math.max(0, i - 1)], b = stream[Math.min(stream.length - 1, i + 1)];
    const l = Math.hypot(b.x - a.x, b.z - a.z);
    const nx = -(b.z - a.z) / l, nz = (b.x - a.x) / l;
    for (const side of [-1, 1]) positions.push(s.x + nx * side * (streamWidth + 0.5), s.y, s.z + nz * side * (streamWidth + 0.5));
    if (i) {
      const k = start + i * 2;
      index.push(k - 2, k - 1, k, k - 1, k + 1, k);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setIndex(index);
  return new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: { uTime: time }, side: THREE.DoubleSide,
    vertexShader: `varying vec3 vPos;
      void main() { vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec3 vPos; uniform float uTime;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
      }
      void main() {
        // Height pushes the pattern along, so it runs downhill in the stream.
        vec2 p = vPos.xz * 0.9 + vec2(vPos.y * 0.8 + uTime * 0.25, uTime * 0.12);
        float n = noise(p + 2.0 * noise(p * 0.7 - uTime * 0.1)) * 0.65 + noise(p * 2.7) * 0.35;
        float crack = 1.0 - smoothstep(0.0, 0.16, abs(n - 0.5));
        vec3 c = mix(vec3(0.42, 0.07, 0.03), vec3(0.95, 0.3, 0.05), smoothstep(0.3, 0.68, n));
        c = mix(c, vec3(1.0, 0.8, 0.3), crack * (0.65 + 0.35 * sin(uTime * 1.5 + n * 12.0)));
        gl_FragColor = vec4(c, 1.0);
      }`,
  }));
}

function createIce({ ice }) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#a5d3e8';
  ctx.fillRect(0, 0, 512, 512);
  const rand = random(19);
  for (let i = 0; i < 46; i++) {
    ctx.strokeStyle = `rgba(255,255,255,${0.25 + rand() * 0.5})`;
    ctx.lineWidth = 0.8 + rand() * 2.4;
    ctx.beginPath();
    let x = rand() * 512, y = rand() * 512, a = rand() * 6.3;
    ctx.moveTo(x, y);
    for (let k = 0; k < 7; k++) {
      a += (rand() - 0.5) * 1.1;
      x += Math.cos(a) * 34;
      y += Math.sin(a) * 34;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(ice.r, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map, roughness: 0.12, metalness: 0.15 }));
  mesh.position.set(ice.x, ice.y + 0.03, ice.z);
  mesh.receiveShadow = true;
  return mesh;
}

function createSmoke(land) {
  const COUNT = 18;
  const crater = land.pools[0];
  const material = softEdge(new THREE.MeshLambertMaterial({ transparent: true, opacity: 0.6, depthWrite: false }));
  const mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 3), material, COUNT);
  mesh.frustumCulled = false;
  const m = new THREE.Object3D();
  const c = new THREE.Color();
  const dark = new THREE.Color('#4a3f42'), pale = new THREE.Color('#a8948c');
  return {
    mesh,
    update(seconds) {
      for (let i = 0; i < COUNT; i++) {
        const t = (seconds * 0.035 + i / COUNT) % 1;
        m.position.set(crater.x + t * t * 20 + Math.sin(i * 5.1 + t * 4) * (1.2 + t * 3), crater.y + 1.5 + t * 36, crater.z - t * t * 9 + Math.cos(i * 3.7 + t * 3) * (1.2 + t * 3));
        m.rotation.set(i, seconds * 0.05 + i, 0);
        m.scale.setScalar((2.2 + t * 6.5) * smooth(0, 0.08, t) * smooth(1, 0.75, t));
        m.updateMatrix();
        mesh.setMatrixAt(i, m.matrix);
        mesh.setColorAt(i, c.copy(dark).lerp(pale, t));
      }
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor.needsUpdate = true;
    },
  };
}

// One cloud of specks that travels with the camera: snow, sparks, falling leaves or pollen.
function createWeather(time) {
  const COUNT = 900, BOX = 26;
  const rand = random(17);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(Float32Array.from({ length: COUNT * 3 }, () => rand() * BOX), 3));
  g.setAttribute('chance', new THREE.Float32BufferAttribute(Float32Array.from({ length: COUNT }, () => rand()), 1));
  const uniforms = { uTime: time, uCentre: { value: new THREE.Vector3() }, uSnow: { value: 0 }, uFire: { value: 0 }, uForest: { value: 0 }, uPixels: { value: 1 } };
  const points = new THREE.Points(g, new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    vertexShader: `uniform float uTime, uSnow, uFire, uForest, uPixels; uniform vec3 uCentre;
      attribute float chance; varying vec4 vColor;
      const float BOX = ${BOX.toFixed(1)};
      void main() {
        // Each speck is snow, a spark, a leaf or pollen, depending on where the camera is.
        float kind = fract(chance * 7.31);
        vec3 speed; float size; float alpha;
        float wobble = sin(uTime * 1.3 + chance * 40.0);
        if (kind < uSnow) { speed = vec3(0.7, -1.9 - chance, 0.4); size = 34.0 + chance * 34.0; vColor = vec4(1.0, 1.0, 1.0, 0.9); alpha = 1.0; }
        else if (kind < uSnow + uFire) { speed = vec3(0.5, 1.1 + chance, 0.2); size = 26.0 + chance * 22.0; vColor = vec4(1.0, 0.45 + chance * 0.3, 0.12, 1.0); alpha = step(chance, 0.4) * (0.6 + 0.4 * sin(uTime * 7.0 + chance * 90.0)); }
        else if (kind < uSnow + uFire + uForest) { speed = vec3(0.5, -0.75, 0.25); size = 50.0 + chance * 40.0; vColor = vec4(mix(vec3(0.78, 0.62, 0.2), vec3(0.5, 0.66, 0.25), fract(chance * 31.0)), 0.95); alpha = step(chance, 0.16); }
        else { speed = vec3(0.25, 0.1, 0.12); size = 24.0; vColor = vec4(1.0, 0.92, 0.62, 0.75); alpha = step(chance, 0.14) * (0.5 + 0.5 * sin(uTime * 1.6 + chance * 70.0)); }
        vec3 p = position + speed * uTime + vec3(wobble, 0.0, cos(uTime + chance * 30.0)) * 0.5;
        p = mod(p - uCentre + BOX * 0.5, BOX) - BOX * 0.5 + uCentre;
        vec4 mv = viewMatrix * vec4(p, 1.0);
        float edge = smoothstep(BOX * 0.5, BOX * 0.36, length(p - uCentre));
        vColor.a *= alpha * edge * smoothstep(1.0, 2.5, -mv.z);
        gl_PointSize = clamp(size * uPixels / -mv.z, 1.0, 26.0);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `varying vec4 vColor;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        gl_FragColor = vec4(vColor.rgb, vColor.a * smoothstep(1.0, 0.35, d));
      }`,
  }));
  points.frustumCulled = false;
  return { points, uniforms };
}

// ----------------------------------------------------------------

/** Returns the scene and what is needed to draw it from several places at once. */
export function createEnvironment(renderer, land) {
  const scene = new THREE.Scene();
  const time = { value: 0 };
  const { sky, uniforms: skyColors } = createSky();
  const setSky = (mood) => {
    skyColors.uTop.value.copy(mood.top);
    skyColors.uMiddle.value.copy(mood.middle);
    skyColors.uLow.value.copy(mood.low);
  };

  // Light everything from the sky itself, so metal and eyes have something to reflect.
  setSky(MOODS.meadow);
  const skyOnly = new THREE.Scene();
  const floor = new THREE.Mesh(new THREE.CircleGeometry(160, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#6b6a3e' }));
  floor.position.y = -4;
  skyOnly.add(sky, floor);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(skyOnly, 0, 0.1, 400).texture;
  scene.environmentIntensity = 0.6;
  pmrem.dispose();

  scene.add(sky);
  scene.fog = new THREE.Fog('#d9cfae', 40, 150);
  const fill = new THREE.HemisphereLight('#bcd8ff', '#7a6a3c', 0.6);
  scene.add(fill);

  // The shadow map covers the surroundings of one player, and is redrawn for each view.
  const sun = new THREE.DirectionalLight('#ffdca6', 3.4);
  const REACH = 30;
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.normalBias = 0.05;
  sun.shadow.bias = -0.0004;
  Object.assign(sun.shadow.camera, { left: -REACH, right: REACH, top: REACH, bottom: -REACH, near: 1, far: 110 });
  scene.add(sun, sun.target);

  const survey = surveyGround(land);
  const plants = createPlants(land, survey, time);
  const smoke = createSmoke(land);
  const weather = createWeather(time);
  const grain = grainTexture();
  const hills = new THREE.Group();
  hills.add(createGround(land, survey, grain), createProps(land, false), plants.group, createLava(land, time), createIce(land), smoke.mesh);
  const rides = createSkyRides(land, time);
  hills.add(rides.group);
  const lights = caveLights(land);
  const caves = new THREE.Group();
  caves.add(createCaveRock(land, lights, grain, survey), createProps(land, true));
  scene.add(hills, caves, weather.points);
  // The two closest fires or crystals light up the hero.
  const lamps = [0, 1].map(() => new THREE.PointLight('#ffffff', 0, 12, 1.6));
  scene.add(...lamps);

  const mill = land.props.find((p) => p.kind === 'windmill');
  const sails = windmillSails().build();
  const axle = new THREE.Group();
  axle.position.set(mill.x, mill.y, mill.z);
  axle.rotation.y = mill.yaw;
  sails.position.set(0, 7.6, -2.7);
  axle.add(sails);
  hills.add(axle);

  const newMood = () => ({ ...MOODS.meadow, fog: MOODS.meadow.fog.clone(), top: MOODS.meadow.top.clone(), middle: MOODS.meadow.middle.clone(), low: MOODS.meadow.low.clone(), sun: MOODS.meadow.sun.clone(), snowing: 0, burning: 0, leaves: 0, deep: 0 });
  const moods = new Map(); // one per camera, so each player's view changes smoothly
  const goal = newMood();
  const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), SUN).normalize();
  const up = new THREE.Vector3().crossVectors(SUN, right);
  const centre = new THREE.Vector3();

  return {
    scene,
    survey,
    /** balloon: from the world, see rides.js. */
    update(seconds, balloon) {
      time.value = seconds;
      rides.update(balloon, seconds);
      sails.rotation.z = seconds * 0.55;
      smoke.update(seconds);
    },
    /** Sets sky, haze, light, shadows and plants for one camera that looks at (x, y, z). Call before drawing it. */
    prepare(camera, { x, y, z }, dt, pixels) {
      const w = biomes(x, z);
      const share = { ...w };
      const cave = land.under(x, y, z) ? land.caves.sample(x, z) : null;
      const deep = cave ? smooth(-1, 8, cave.inside) : 0;
      const high = cave ? 0 : smooth(9, 24, y - land.height(x, z));
      if (high) {
        for (const name in share) share[name] *= 1 - high;
        share.sky = high;
      }
      if (cave) {
        for (const name in share) share[name] *= 1 - deep;
        const { crystal, colony } = land.caves.shares(x, z);
        Object.assign(share, { crystal: crystal * deep, colony: colony * deep, tunnel: Math.max(0, 1 - crystal - colony) * deep });
      }
      // Draw only what can be seen: the caves from inside or in front of an opening, the hills from everywhere but deep inside.
      caves.visible = cave !== null || land.caves.mouths.some((m) => Math.hypot(m.x - x, m.z - z) < 55 && (x - m.x) * m.dx + (z - m.z) * m.dz < 8);
      hills.visible = !cave || cave.inside < 24;
      for (const key of ['fog', 'top', 'middle', 'low', 'sun']) goal[key].setRGB(0, 0, 0);
      for (const key of ['near', 'far', 'power', 'fill', 'shine']) goal[key] = 0;
      for (const [name, s] of Object.entries(share)) {
        const mood = MOODS[name];
        for (const key of ['fog', 'top', 'middle', 'low', 'sun']) {
          goal[key].r += mood[key].r * s;
          goal[key].g += mood[key].g * s;
          goal[key].b += mood[key].b * s;
        }
        for (const key of ['near', 'far', 'power', 'fill', 'shine']) goal[key] += mood[key] * s;
      }
      Object.assign(goal, { snowing: w.snow * (1 - deep) * (1 - high), burning: w.volcano * (1 - deep) * (1 - high), leaves: w.forest * (1 - deep) * (1 - high), deep });

      const fresh = !moods.has(camera);
      if (fresh) moods.set(camera, newMood());
      const mood = moods.get(camera);
      const k = fresh ? 1 : 1 - Math.exp(-1.6 * dt);
      for (const key in goal) {
        if (goal[key].isColor) mood[key].lerp(goal[key], k);
        else mood[key] = mix(mood[key], goal[key], k);
      }

      camera.updateMatrixWorld();
      heroInView.value.set(x, y + 1, z).applyMatrix4(camera.matrixWorldInverse);

      setSky(mood);
      sky.position.copy(camera.position);
      scene.fog.color.copy(mood.fog);
      scene.fog.near = mood.near;
      scene.fog.far = mood.far;
      fill.intensity = mood.fill;
      scene.environmentIntensity = mood.shine;
      const close = cave ? lights.map((l) => ({ l, far: Math.hypot(l.x - x, l.y - y - 1, l.z - z) })).sort((a, b) => a.far - b.far) : [];
      lamps.forEach((lamp, i) => {
        const at = close[i];
        lamp.intensity = at ? 9 * at.l.power * smooth(at.l.reach * 1.5, 1, at.far) * mood.deep : 0;
        if (!at) return;
        lamp.position.set(at.l.x, at.l.y, at.l.z);
        lamp.color.copy(at.l.color);
      });
      sun.color.copy(mood.sun);
      sun.intensity = mood.power;

      // Move the shadow in whole texels, so its edges don't crawl.
      const texel = (REACH * 2) / 2048;
      const a = Math.round((x * right.x + y * right.y + z * right.z) / texel) * texel;
      const b = Math.round((x * up.x + y * up.y + z * up.z) / texel) * texel;
      const c = x * SUN.x + y * SUN.y + z * SUN.z;
      centre.set(0, 0, 0).addScaledVector(right, a).addScaledVector(up, b).addScaledVector(SUN, c);
      sun.target.position.copy(centre);
      sun.position.copy(centre).addScaledVector(SUN, 60);
      renderer.shadowMap.needsUpdate = true;

      plants.show(camera.position);
      weather.uniforms.uCentre.value.copy(camera.position);
      weather.uniforms.uSnow.value = mood.snowing;
      weather.uniforms.uFire.value = mood.burning;
      weather.uniforms.uForest.value = mood.leaves;
      weather.uniforms.uPixels.value = pixels;
    },
    /** share: 0 to 1. Plants are in random order, so fewer of them still cover everything evenly. */
    setGrass(share) { plants.setShare(share); },
  };
}
