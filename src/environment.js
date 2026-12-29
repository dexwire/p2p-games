// Draws the land that land.js lays out: ground, plants, lava, sky and weather.
import * as THREE from '../vendor/three.module.js';
import { PLACES, RIM } from './atlas.js';
import { KEEP } from './town.js';
import { biomes, trodden } from './land.js';
import { FINISH, ball, Kit, plume, rod, softEdge } from './kit.js';
import { mix, noise, random, smooth } from './noise.js';
import { ISLE, reachOf } from './island.js';
import { PROPS, windmillSails } from './props.js';
import { grounded } from './surface.js';
import { createSkyRides } from './skyride.js';
import { caveLights, createCaveRock } from './underground.js';

const SUN = new THREE.Vector3(-0.7, 0.66, 0.3).normalize();

// How each biome looks: haze and its distances, sky from top to horizon, and light.
const MOODS = {
  meadow: { fog: '#d9cfae', near: 40, far: 150, top: '#3f7fae', middle: '#9cc4c4', low: '#f3d9a4', sun: '#ffdca6', power: 3.4, fill: 0.6 },
  forest: { fog: '#b5c08c', near: 20, far: 105, top: '#5a98a8', middle: '#a9c9a4', low: '#e9e0a0', sun: '#ffe2a0', power: 3.9, fill: 1.0 },
  snow: { fog: '#cfdcec', near: 26, far: 135, top: '#4478b8', middle: '#a4c6e6', low: '#eef2f6', sun: '#fff0dc', power: 2.7, fill: 0.7 },
  // A slight fog lies over the swamp.
  swamp: { fog: '#93a183', near: 7, far: 78, top: '#5f8a86', middle: '#9db39a', low: '#d0cf9c', sun: '#f4e2a8', power: 2.5, fill: 0.95 },
  canyon: { fog: '#dba67c', near: 38, far: 155, top: '#3f7fb4', middle: '#a4c4c8', low: '#f8c896', sun: '#ffd09a', power: 3.7, fill: 0.65 },
  volcano: { fog: '#96604e', near: 24, far: 120, top: '#4a3c50', middle: '#a0604e', low: '#f0a05c', sun: '#ffae78', power: 2.8, fill: 0.7 },
  desert: { fog: '#ecc890', near: 45, far: 165, top: '#3f86b8', middle: '#9cc8cc', low: '#fbdc9c', sun: '#ffd890', power: 3.7, fill: 0.65 },
  // Up on the owls' island, with a view over the whole valley
  sky: { fog: '#c2d9e8', near: 60, far: 185, top: '#2f6fb8', middle: '#8cc4e8', low: '#f4e6cc', sun: '#fff0cc', power: 3.5, fill: 0.75 },
  // Below the ground, the sun stands for a faint light from above.
  tunnel: { fog: '#2a2630', near: 6, far: 60, top: '#4478b8', middle: '#a4c6e6', low: '#e6e2d8', sun: '#c8c4e0', power: 0.9, fill: 0.5, shine: 0.3 },
  crystal: { fog: '#33276a', near: 10, far: 68, top: '#2a2050', middle: '#33276a', low: '#4a3a90', sun: '#b8b4ff', power: 1.3, fill: 0.75, shine: 0.45 },
  colony: { fog: '#4a2c1c', near: 8, far: 60, top: '#4a2c1c', middle: '#4a2c1c', low: '#6a4028', sun: '#ffcf94', power: 1.5, fill: 0.7, shine: 0.35 },
  icecave: { fog: '#4f8cb8', near: 10, far: 72, top: '#2f6a9a', middle: '#4f8cb8', low: '#9cd4f0', sun: '#d8f0ff', power: 1.5, fill: 0.85, shine: 0.6 },
  magma: { fog: '#5c2416', near: 8, far: 66, top: '#3a1610', middle: '#5c2416', low: '#a0482c', sun: '#ffb084', power: 1.2, fill: 0.7, shine: 0.35 },
  goldmine: { fog: '#4a3414', near: 8, far: 64, top: '#33240f', middle: '#4a3414', low: '#7a5a24', sun: '#ffe0a0', power: 1.4, fill: 0.72, shine: 0.45 },
  grotto: { fog: '#1c4e58', near: 9, far: 66, top: '#16343f', middle: '#1c4e58', low: '#3f8a84', sun: '#b8f4ff', power: 1.2, fill: 0.74, shine: 0.5 },
  shrooms: { fog: '#1f4a50', near: 8, far: 64, top: '#1a3a48', middle: '#1f4a50', low: '#3a7a70', sun: '#a8ffdc', power: 1.1, fill: 0.7, shine: 0.4 },
};
MOODS.snowsky = { ...MOODS.sky, fog: '#d3e2f2', low: '#f4f0ec', power: 3 };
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
  desert: [tone('#cb9a58'), tone('#e9c88c')], redRock: tone('#b0693f'), swamp: [tone('#4a5230'), tone('#74763e')], canyon: [tone('#b06238'), tone('#d08f5c')], clay: ['#8f3f28', '#c9703c', '#a84f2c', '#dc9a5e', '#b85c34'].map(tone), mud: tone('#5f4f38'), redPath: tone('#d8a878'), trodden: tone('#b08048'),
  earth: [tone('#96774f'), tone('#b3936a')], packedSnow: tone('#b4c3d4'), cinder: tone('#85695c'), cobble: [tone('#8d8474'), tone('#aca28c')],
  rock: tone('#857d70'), coldRock: tone('#74808e'), ember: tone('#ff6a1c'), shore: tone('#b8d8e8'),
};

/** Works out the colour of the ground and what grows there, once for every metre. */
function surveyGround(land) {
  const { size } = land;
  const half = size / 2, n = size + 1, fires = [[PLACES.village, 8], [PLACES.farm, 7], [PLACES.snowcamp, 7], [PLACES.redcamp, 7], [PLACES.redtop, 6]];
  const colors = new Float32Array(n * n * 3), kinds = new Float32Array(n * n * 8); // for kinds, see GROUNDS in surface.js
  const cover = { grass: new Float32Array(n * n), fern: new Float32Array(n * n), flower: new Float32Array(n * n) };
  const c = new THREE.Color(), d = new THREE.Color();
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = i - half, z = j - half, k = j * n + i;
      const { forest, swamp, snow, desert, canyon, volcano, meadow } = biomes(x, z);
      const patch = noise(x * 0.17 + 40, z * 0.17 + 40), fine = noise(x * 0.6 + 90, z * 0.6 + 90);
      const high = land.height(x, z);
      const slope = Math.hypot(land.height(x + 1, z) - land.height(x - 1, z), land.height(x, z + 1) - land.height(x, z - 1)) / 2;
      c.setRGB(0, 0, 0);
      for (const [w, [a, b], v] of [[meadow, GROUND.meadow, patch], [forest, GROUND.forest, patch * 0.6 + fine * 0.5], [swamp, GROUND.swamp, patch * 0.7 + fine * 0.4], [canyon, GROUND.canyon, patch * 0.6 + fine * 0.35], [snow, GROUND.snow, patch * 0.5 + 0.4], [volcano, GROUND.volcano, fine], [desert, GROUND.desert, 0.35 + patch * 0.4 + 0.22 * Math.sin((x * 0.7 + z * 1.6) + patch * 9)]]) {
        if (w > 0) c.add(d.copy(a).lerp(b, Math.min(1, v)).multiplyScalar(w));
      }
      // Bare rock where it is steep
      const steep = smooth(0.75, 1.15, slope + (fine - 0.5) * 0.3);
      c.lerp(d.copy(GROUND.rock).lerp(GROUND.coldRock, snow).lerp(GROUND.volcano[0], volcano).lerp(GROUND.redRock, desert).multiplyScalar(0.72 + fine * 0.3 + 0.26 * Math.sin(high * 1.5 + patch * 5)), steep * 0.92); // with layers
      if (canyon > 0.02) c.lerp(d.copy(GROUND.clay[(((Math.floor(high * 1.1 + patch * 2.4)) % 5) + 5) % 5]).multiplyScalar(0.8 + fine * 0.3), steep * canyon);
      // Trodden paths, cobbled in the town, with a square around the well and one in the middle of each village
      const r = Math.hypot(x, z);
      const square = smooth(15, 12.5, r + (fine - 0.5) * 3), town = smooth(41, 38, r);
      let fire = 0;
      for (const [p, wide] of fires) fire = Math.max(fire, smooth(wide, wide - 3, Math.hypot(x - p.x, z - p.z) + (fine - 0.5) * 3));
      const path = Math.max(smooth(2.2 + town, 0.8 + town, trodden(x, z) + (fine - 0.5) * 1.6), square, fire);
      d.copy(GROUND.earth[0]).lerp(GROUND.earth[1], fine).lerp(GROUND.packedSnow, snow).lerp(GROUND.cinder, volcano).lerp(GROUND.trodden, desert).lerp(GROUND.mud, swamp).lerp(GROUND.redPath, canyon);
      if (town > 0) d.lerp(GROUND.cobble[fine > 0.5 ? 1 : 0], town);
      c.lerp(d, path * 0.85);
      // A warm glow around lava, pale shores around the ice
      let heat = 0;
      // Green around the oasis
      const oasis = smooth(land.pond.r + 9, land.pond.r + 2, Math.hypot(x - land.pond.x, z - land.pond.z) + (patch - 0.5) * 6);
      if (oasis > 0) c.lerp(GROUND.meadow[0], oasis * 0.85);
      for (const p of land.pools) heat = Math.max(heat, smooth(p.r + 2.6, p.r, Math.hypot(x - p.x, z - p.z)));
      for (const p of land.stream) heat = Math.max(heat, smooth(3.4, 1.4, Math.hypot(x - p.x, z - p.z)));
      c.lerp(GROUND.ember, heat * 0.55);
      const icy = smooth(land.ice.r + 1.5, land.ice.r - 1, Math.hypot(x - land.ice.x, z - land.ice.z));
      c.lerp(GROUND.shore, icy);
      let wet = 0;
      for (const p of land.bogs) if (Math.abs(x - p.x) < 16 && Math.abs(z - p.z) < 16) wet = Math.max(wet, smooth(p.r + 1.5, p.r - 0.5, Math.hypot(x - p.x, z - p.z)));
      c.lerp(GROUND.mud, wet * 0.8);
      c.toArray(colors, k * 3);

      const bare = Math.max(path, steep, heat, icy, wet, smooth(RIM - 1, RIM + 3, r), smooth(land.pond.r, land.pond.r - 1, Math.hypot(x - land.pond.x, z - land.pond.z)), Math.abs(x - KEEP.x) < KEEP.w / 2 + 1 && Math.abs(z - KEEP.z) < KEEP.d / 2 + 1 ? 1 : 0);
      const lush = smooth(0.25, 0.55, patch);
      const rest = (1 - steep) * (1 - path) * (1 - icy), paved = path * town, sandy = desert + canyon * 0.45, muddy = Math.max(wet, 0);
      kinds.set([
        (meadow + swamp * 0.6 + oasis * desert) * rest * (1 - muddy) * (1 - heat), forest * rest, sandy * (1 - oasis) * rest, (snow * rest + icy) * (1 - path * 0.5),
        steep + canyon * 0.3 * rest, path * (1 - town) * (1 - snow * 0.6) + (swamp * 0.4 + canyon * 0.25) * rest + muddy, paved, (volcano * rest + heat) * (1 - steep * 0.5),
      ], k * 8);

      cover.grass[k] = (meadow * (0.35 + lush * 0.65) + forest * 0.3 * lush + swamp * (0.25 + lush * 0.4) + oasis * 0.9) * (1 - bare);
      cover.fern[k] = (forest + swamp * 0.5) * smooth(0.3, 0.6, fine) * (1 - bare);
      cover.flower[k] = (meadow * smooth(0.5, 0.75, noise(x * 0.1 + 7, z * 0.1 + 7)) + forest * 0.1 + oasis * 0.3) * (1 - bare);
    }
  }
  return { colors, kinds, cover, n, half };
}

// The ground is cut into patches, so each view only draws the ones it can see.
function createGround(land, { colors, kinds, n, half }) {
  const group = new THREE.Group();
  const material = grounded(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
  // Squares that hang in front of an opening are left out. Its frame hides the edges.
  const isOpening = (x, z) => {
    const corners = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([a, b]) => land.caves.sample(x + a, z + b));
    if (Math.hypot(x + 0.5 - PLACES.treehouse.x, z + 0.5 - PLACES.treehouse.z) < 3) return true; // the trunk of the oak is hollow
    return corners.some((c) => c.d < 0.8) && corners.some((c) => c.roofed) && corners.some((c) => c.inside <= 0);
  };
  const PATCH = 32;
  const normal = new THREE.Vector3();
  for (let pj = 0; pj < land.size; pj += PATCH) {
    for (let pi = 0; pi < land.size; pi += PATCH) {
      const positions = [], normals = [], tints = [], first = [], second = [], index = [];
      for (let j = 0; j <= PATCH; j++) {
        for (let i = 0; i <= PATCH; i++) {
          const x = pi + i - half, z = pj + j - half, k = (pj + j) * n + pi + i;
          positions.push(x, land.height(x, z), z);
          normal.set(land.height(x - 1, z) - land.height(x + 1, z), 2, land.height(x, z - 1) - land.height(x, z + 1)).normalize();
          normals.push(normal.x, normal.y, normal.z);
          tints.push(colors[k * 3], colors[k * 3 + 1], colors[k * 3 + 2]);
          for (let e = 0; e < 4; e++) { first.push(kinds[k * 8 + e]); second.push(kinds[k * 8 + 4 + e]); }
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
      const share = (list) => new THREE.BufferAttribute(Uint8Array.from(list, (v) => Math.min(1, Math.max(0, v)) * 255), 4, true);
      g.setAttribute('groundA', share(first));
      g.setAttribute('groundB', share(second));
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

const NEARBY = 28; // metres
const INWARD = 42; // metres that one can look into a cave from outside, before the tunnel bends
const SMALL = new Set(['mushroom', 'glowshroom', 'bush', 'drybush', 'barrel', 'log', 'bones', 'railing', 'lantern', 'fence', 'torch', 'bouncecap', 'icicle', 'reeds', 'lilypads', 'stump']);

/** below: the things in the caves, or else the things on the hills. */
function createProps(land, below) {
  const models = new Map();
  const totals = new Map();
  const uses = [];
  for (const prop of land.props) {
    if (Boolean(prop.under) !== below) continue;
    const key = [prop.kind, prop.seed, prop.look, prop.w, prop.d, prop.wide, prop.kind === 'ruin' ? prop.tall : ''].join();
    if (!models.has(key)) models.set(key, PROPS[prop.kind](prop).geometries(true));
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
    mesh.castShadow = finish !== 'glow' && finish !== 'leafy';
    mesh.receiveShadow = finish !== 'glow';
    mesh.frustumCulled = false;
    meshes.set(finish, mesh);
    group.add(mesh);
  }
  const cells = new Map(); // what stands close together is shown and hidden together
  const ids = new Map();
  const m = new THREE.Object3D();
  const tint = new THREE.Color();
  const rand = random(88);
  for (const { prop, key } of uses) {
    if (!ids.has(key)) ids.set(key, new Map([...models.get(key)].map(([finish, g]) => [finish, meshes.get(finish).addGeometry(g)])));
    m.position.set(prop.x, prop.y, prop.z);
    m.rotation.set(prop.hangs ? Math.PI : prop.tilt ?? 0, prop.yaw, 0, prop.tilt ? 'YXZ' : 'XYZ');
    m.scale.setScalar(prop.scale);
    if (prop.kind === 'basalt') m.scale.y = prop.tall;
    m.updateMatrix();
    const natural = ['oak', 'tree', 'pine', 'snowpine', 'bush', 'boulder', 'basalt', 'cactus', 'palm', 'mangrove', 'spire', 'clay'].includes(prop.kind);
    const v = natural ? 0.86 + rand() * 0.24 : 1;
    const reach = SMALL.has(prop.kind) ? 85 : 172, place = [reach, Math.floor(prop.x / NEARBY), Math.floor(prop.z / NEARBY)].join();
    if (!cells.has(place)) cells.set(place, { x: 0, z: 0, reach, shown: true, parts: [] });
    const cell = cells.get(place);
    for (const [finish, id] of ids.get(key)) {
      const mesh = meshes.get(finish);
      const instance = mesh.addInstance(id);
      mesh.setMatrixAt(instance, m.matrix);
      mesh.setColorAt(instance, tint.setRGB(v, v, v));
      cell.parts.push([mesh, instance]);
    }
  }
  for (const [place, cell] of cells) {
    const [, i, j] = place.split(',').map(Number);
    cell.x = (i + 0.5) * NEARBY;
    cell.z = (j + 0.5) * NEARBY;
  }
  return {
    group,
    /** Leaves out what the haze hides anyway, and small things far away. through: the cave openings that one looks in through, or null for no such limit. */
    show({ x, z }, haze, through = null) {
      for (const cell of cells.values()) {
        const shown = Math.hypot(cell.x - x, cell.z - z) < Math.min(cell.reach, haze + 12) + NEARBY * 0.71
          && (!through || through.some((m) => Math.hypot(cell.x - m.x, cell.z - m.z) < INWARD + NEARBY * 0.71));
        if (shown === cell.shown) continue;
        cell.shown = shown;
        for (const [mesh, instance] of cell.parts) mesh.setVisibleAt(instance, shown);
      }
    },
  };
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
  // The lawn of the island. The other one is covered in snow.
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

/** falls: { x, y, z, top } where lava pours down from a ceiling. */
function createLava({ pools, stream = [], streamWidth, falls = [] }, time) {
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
  for (const { x, y, z, top } of falls) {
    const first = positions.length / 3, rows = 7, sides = 14;
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= sides; i++) {
      const a = (i / sides) * Math.PI * 2, t = j / rows, r = (0.55 + 0.75 * (1 - t) ** 4 + 0.5 * t ** 3) * (1 + 0.16 * Math.sin(a * 3 + 1));
      positions.push(x + Math.cos(a) * r, mix(y - 0.05, top + 0.8, t), z + Math.sin(a) * r);
      if (i && j) {
        const k = first + j * (sides + 1) + i;
        index.push(k, k - 1, k - sides - 2, k, k - sides - 2, k - sides - 1);
      }
    }
  }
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
        // Bright enough to glow
        gl_FragColor = vec4(pow(c, vec3(2.2)) * (1.3 + 3.2 * smoothstep(0.45, 0.95, c.g + crack * 0.2)), 1.0);
      }`,
  }));
}

/** The front of the waterfall before a cave opening, from the side: [metres out from the opening, metres up]. */
const POUR = [[-3.2, 7.6], [-1.4, 7.1], [0.3, 6.75], [1.6, 6.5], [2.3, 5.9], [2.65, 4.6], [2.85, 2.8], [2.95, 1.2], [3, 0]];

/** Everything that flows in the swamp cave: its ponds, what pours down into them, and the curtain of water that heroes walk through to get in. */
function createWater(land, time, below) {
  const positions = [], flow = [], index = [];
  // flow: across, down (in metres), how much foam there is: 2 and more is still water, with the distance to its rim. edge: 0 where it frays out.
  const vertex = (x, y, z, across, down, foam, edge = 1) => { positions.push(x, y, z); flow.push(across, down, foam, edge); return positions.length / 3 - 1; };
  const quad = (a, b, c, d) => index.push(a, b, c, a, c, d);
  const pond = (x, y, z, r) => {
    const middle = vertex(x, y, z, x, z, 3);
    let last = null;
    for (let i = 0; i <= 40; i++) {
      const a = (i / 40) * Math.PI * 2, out = r * (1 + 0.06 * Math.sin(a * 3 + x));
      const inner = vertex(x + Math.cos(a) * out * 0.7, y, z + Math.sin(a) * out * 0.7, x + Math.cos(a) * out * 0.7, z + Math.sin(a) * out * 0.7, 2.7), outer = vertex(x + Math.cos(a) * out, y, z + Math.sin(a) * out, x + Math.cos(a) * out, z + Math.sin(a) * out, 2);
      if (last) { index.push(middle, inner, last[0]); quad(last[0], inner, outer, last[1]); }
      last = [inner, outer];
    }
  };
  if (below) for (const p of land.caves.ponds) {
    pond(p.x, p.y, p.z, p.r);
    if (!p.fall) continue;
    const top = land.caves.sample(p.x, p.z).ceil + 0.6, rows = 8, sides = 18, first = positions.length / 3;
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= sides; i++) {
      const a = (i / sides) * Math.PI * 2, t = j / rows, r = (0.5 + 0.5 * t ** 5 + 0.25 * (1 - t) ** 3) * (1 + 0.14 * Math.sin(a * 3 + p.x));
      vertex(p.x + Math.cos(a) * r, mix(top, p.y, t), p.z + Math.sin(a) * r, (i / sides) * 4, t * (top - p.y), smooth(0.8, 1, t), smooth(0.02, 0.3, t));
      if (i && j) { const k = first + j * (sides + 1) + i; quad(k, k - 1, k - sides - 2, k - sides - 1); }
    }
  } else for (const m of land.caves.mouths) {
    if (m.look !== 'waterfall') continue;
    const wide = m.r + 0.35, columns = 16, first = positions.length / 3;
    let down = 0;
    POUR.forEach(([out, up], j) => {
      if (j) down += Math.hypot(out - POUR[j - 1][0], up - POUR[j - 1][1]);
      for (let i = 0; i <= columns; i++) {
        const s = (i / columns) * 2 - 1, aside = s * wide * (j < 3 ? 0.8 + j * 0.07 : 1), bow = out - (j > 3 ? s * s * 0.55 : 0) + 0.1 * Math.sin(i * 1.9);
        vertex(m.x - m.dx * bow - m.dz * aside, m.y + up - (j < 5 ? s * s * 0.3 : 0), m.z - m.dz * bow + m.dx * aside, aside, down, smooth(1.6, 0.1, up), 1 - Math.abs(s));
        if (i && j) { const k = first + j * (columns + 1) + i; quad(k, k - 1, k - columns - 2, k - columns - 1); }
      }
    });
    pond(m.x - m.dx * 3.3, m.y + 0.1, m.z - m.dz * 3.3, 3.3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('flow', new THREE.Float32BufferAttribute(flow, 4));
  g.setIndex(index);
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: { uTime: time }, side: THREE.DoubleSide, transparent: true, depthWrite: false,
    vertexShader: `attribute vec4 flow; varying vec4 vFlow; varying float vFar;
      void main() { vFlow = flow; vec4 at = modelViewMatrix * vec4(position, 1.0); vFar = -at.z; gl_Position = projectionMatrix * at; }`,
    fragmentShader: `varying vec4 vFlow; varying float vFar; uniform float uTime;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
      }
      void main() {
        vec3 deep = ${below ? 'vec3(0.05, 0.42, 0.52)' : 'vec3(0.2, 0.5, 0.56)'}, pale = vec3(0.86, 0.98, 1.0), c;
        float a;
        if (vFlow.z > 1.5) {
          // Still water, with rings that run out from the middle and a pale rim
          float rim = smoothstep(2.25, 2.0, vFlow.z);
          float n = noise(vFlow.xy * 1.4 + uTime * 0.35) * 0.6 + noise(vFlow.xy * 3.1 - uTime * 0.5) * 0.4;
          float glint = smoothstep(0.6, 0.78, n);
          c = mix(deep, pale, glint * 0.5 + rim * 0.55);
          a = 0.72 + rim * 0.2;
        } else {
          float fall = vFlow.y * 0.55 - uTime * 2.4;
          float n = noise(vec2(vFlow.x * 3.2, fall)) * 0.6 + noise(vec2(vFlow.x * 8.0, fall * 1.7)) * 0.4;
          float streak = smoothstep(0.38, 0.75, n);
          float foam = clamp(vFlow.z, 0.0, 1.0) * (0.55 + 0.45 * noise(vec2(vFlow.x * 5.0, fall * 2.6)));
          c = mix(mix(deep, vec3(0.45, 0.8, 0.88), 0.55), pale, max(streak * 0.85, foam));
          a = mix(0.42, 0.88, max(streak, foam)) * smoothstep(0.3, 1.6, vFar) * smoothstep(0.0, 0.16, vFlow.w - 0.14 * n); // thin for a camera right in front of it
        }
        gl_FragColor = vec4(c, a);
        #include <colorspace_fragment>
      }`,
  }));
  mesh.renderOrder = 3;
  return mesh;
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

// Low, soft patches of fog that drift over the swamp
function createMist(land, time) {
  const COUNT = 70, { x, z } = PLACES.swamp, rand = random(29), m = new THREE.Object3D();
  const material = new THREE.ShaderMaterial({
    uniforms: { uTime: time }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `uniform float uTime; varying vec2 vUv; varying float vFar, vSeed;
      void main() {
        vUv = uv * 2.0 - 1.0;
        vec4 at = instanceMatrix * vec4(position, 1.0);
        vSeed = instanceMatrix[3].x;
        at.xz += vec2(sin(uTime * 0.11 + vSeed), cos(uTime * 0.09 + vSeed * 1.7)) * 3.0;
        at.y += sin(uTime * 0.3 + vSeed) * 0.15;
        vec4 mv = modelViewMatrix * at;
        vFar = -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `varying vec2 vUv; varying float vFar, vSeed; uniform float uTime;
      void main() {
        float r = length(vUv);
        float wave = 0.75 + 0.25 * sin(vUv.x * 5.0 + vSeed + uTime * 0.2) * sin(vUv.y * 4.0 - vSeed);
        gl_FragColor = vec4(0.8, 0.86, 0.74, pow(max(0.0, 1.0 - r), 1.4) * 0.34 * wave * smoothstep(1.5, 9.0, vFar) * smoothstep(95.0, 50.0, vFar));
        gl_FragColor.rgb = pow(max(gl_FragColor.rgb, vec3(0.0)), vec3(2.2));
      }`,
  });
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), material, COUNT);
  for (let i = 0, tries = 0; i < COUNT && tries < 4000; tries++) {
    const a = rand() * 6.28, out = Math.sqrt(rand()) * 78, px = x + Math.cos(a) * out, pz = z + Math.sin(a) * out;
    if (Math.hypot(px, pz) > RIM - 8 || biomes(px, pz).swamp < 0.6) continue;
    m.position.set(px, land.height(px, pz) + 0.5 + rand() * 0.7, pz);
    m.scale.set(13 + rand() * 12, 1, 9 + rand() * 10);
    m.rotation.y = rand() * 6;
    m.updateMatrix();
    mesh.setMatrixAt(i++, m.matrix);
  }
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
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

// One cloud of specks that travels with the camera: snow, sparks, falling leaves, sand or pollen.
function createWeather(time) {
  const COUNT = 900, BOX = 26;
  const rand = random(17);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(Float32Array.from({ length: COUNT * 3 }, () => rand() * BOX), 3));
  g.setAttribute('chance', new THREE.Float32BufferAttribute(Float32Array.from({ length: COUNT }, () => rand()), 1));
  const uniforms = { uTime: time, uCentre: { value: new THREE.Vector3() }, uSnow: { value: 0 }, uFire: { value: 0 }, uForest: { value: 0 }, uSand: { value: 0 }, uPixels: { value: 1 } };
  const points = new THREE.Points(g, new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    vertexShader: `uniform float uTime, uSnow, uFire, uForest, uSand, uPixels; uniform vec3 uCentre;
      attribute float chance; varying vec4 vColor;
      const float BOX = ${BOX.toFixed(1)};
      void main() {
        // Each speck is snow, a spark, a leaf, sand or pollen, depending on where the camera is.
        float kind = fract(chance * 7.31);
        vec3 speed; float size; float alpha;
        float wobble = sin(uTime * 1.3 + chance * 40.0);
        if (kind < uSnow) { speed = vec3(0.7, -1.9 - chance, 0.4); size = 34.0 + chance * 34.0; vColor = vec4(1.0, 1.0, 1.0, 0.9); alpha = 1.0; }
        else if (kind < uSnow + uFire) { speed = vec3(0.5, 1.1 + chance, 0.2); size = 26.0 + chance * 22.0; vColor = vec4(1.0, 0.45 + chance * 0.3, 0.12, 1.0); alpha = step(chance, 0.4) * (0.6 + 0.4 * sin(uTime * 7.0 + chance * 90.0)); }
        else if (kind < uSnow + uFire + uForest) { speed = vec3(0.5, -0.75, 0.25); size = 50.0 + chance * 40.0; vColor = vec4(mix(vec3(0.78, 0.62, 0.2), vec3(0.5, 0.66, 0.25), fract(chance * 31.0)), 0.95); alpha = step(chance, 0.16); }
        else if (kind < uSnow + uFire + uForest + uSand) { speed = vec3(4.2 + chance * 2.0, -0.1, 1.4); size = 15.0 + chance * 14.0; vColor = vec4(1.0, 0.84, 0.55, 0.6); alpha = step(chance, 0.5); }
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
        gl_FragColor = vec4(pow(vColor.rgb, vec3(2.2)) * (vColor.r > vColor.b * 3.0 ? 3.0 : 1.0), vColor.a * smoothstep(1.0, 0.35, d));
      }`,
  }));
  points.frustumCulled = false;
  return { points, uniforms };
}

// ----------------------------------------------------------------

/** For what never moves: works out where it is once, and not again for every picture. */
function still(group) {
  group.traverse((o) => {
    o.updateMatrix();
    o.matrixAutoUpdate = false;
  });
  group.updateMatrixWorld(true);
  return group;
}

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
  const hills = new THREE.Group();
  const things = createProps(land, false), thingsBelow = createProps(land, true);
  hills.add(...[createGround(land, survey), things.group, plants.group, createLava(land, time), createIce(land), createWater(land, time, false), smoke.mesh].map(still));
  const rides = createSkyRides(land, time);
  const mist = createMist(land, time);
  hills.add(rides.group, mist);
  const lights = caveLights(land);
  const caves = new THREE.Group();
  caves.add(createCaveRock(land, lights, survey), thingsBelow.group);
  const { lakes } = land.caves;
  caves.add(createLava({ pools: lakes.map((l) => ({ ...l, r: l.r - 0.7 })), falls: lakes.filter((l) => l.fall).map((l) => ({ ...l, top: land.caves.sample(l.x, l.z).ceil })) }, time));
  caves.add(createWater(land, time, true));
  still(caves);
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

  const newMood = () => ({ ...MOODS.meadow, fog: MOODS.meadow.fog.clone(), top: MOODS.meadow.top.clone(), middle: MOODS.meadow.middle.clone(), low: MOODS.meadow.low.clone(), sun: MOODS.meadow.sun.clone(), snowing: 0, burning: 0, leaves: 0, dust: 0, deep: 0 });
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
        share[land.aloft(x, y, z) ?? 'sky'] = high;
      }
      if (cave) {
        for (const name in share) share[name] *= 1 - deep;
        let rest = 1;
        for (const [kind, s] of Object.entries(land.caves.shares(x, z))) {
          share[kind] = s * deep;
          rest -= s;
        }
        share.tunnel = Math.max(0, rest) * deep;
      }
      // Draw only what can be seen: the caves from inside or in front of an opening, the hills from everywhere but deep inside.
      const through = cave ? null : land.caves.mouths.filter((m) => Math.hypot(m.x - x, m.z - z) < 55 && (x - m.x) * m.dx + (z - m.z) * m.dz < 8);
      caves.visible = cave !== null || through.length > 0;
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
      Object.assign(goal, { snowing: Math.max(w.snow * (1 - high), share.snowsky ?? 0) * (1 - deep), burning: w.volcano * (1 - deep) * (1 - high), leaves: w.forest * (1 - deep) * (1 - high), dust: (w.desert + w.canyon * 0.4) * (1 - deep) * (1 - high), deep });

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
      const close = cave ? lights.filter((l) => Math.abs(l.x - x) < 20 && Math.abs(l.z - z) < 20).map((l) => ({ l, far: Math.hypot(l.x - x, l.y - y - 1, l.z - z) })).sort((a, b) => a.far - b.far) : [];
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
      for (const o of [sky, sun, sun.target, ...lamps]) o.updateMatrixWorld(); // these go along with each view, see createPainter in scene.js

      plants.show(camera.position);
      if (hills.visible) things.show(camera.position, mood.far);
      if (caves.visible) thingsBelow.show(camera.position, mood.far, through);
      weather.uniforms.uCentre.value.copy(camera.position);
      weather.uniforms.uSnow.value = mood.snowing;
      weather.uniforms.uFire.value = mood.burning;
      weather.uniforms.uForest.value = mood.leaves;
      weather.uniforms.uSand.value = mood.dust;
      weather.uniforms.uPixels.value = pixels;
    },
    /** share: 0 to 1. Plants are in random order, so fewer of them still cover everything evenly. */
    setGrass(share) { plants.setShare(share); },
  };
}
