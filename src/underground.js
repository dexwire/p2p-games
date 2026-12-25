// Draws the caves of caves.js: one skin of rock for walls, floors and ceilings, lit by the crystals and fires in it.
import * as THREE from '../vendor/three.module.js';
import { noise, smooth } from './noise.js';

/** Colours of the crystals, by the seed of a cluster: deep, bright. */
export const CRYSTAL_COLORS = [['#4a1fb8', '#a878ff'], ['#0f6fb0', '#5cd0f4'], ['#a81f84', '#ff7ad0'], ['#2444c8', '#7c9cff'], ['#0f8a70', '#5cecc0']];

/** Everything in the caves that shines: { x, y, z, color, reach, power }. */
export function caveLights(land) {
  const lights = [];
  for (const p of land.props) {
    if (!p.under) continue;
    const up = p.hangs ? -1 : 1;
    if (p.kind === 'crystals') lights.push({ x: p.x, y: p.y + up * 1.1 * p.scale, z: p.z, color: new THREE.Color(CRYSTAL_COLORS[p.seed][0]).lerp(new THREE.Color(CRYSTAL_COLORS[p.seed][1]), 0.25), reach: 3 + 4.6 * p.scale, power: 0.5 + p.scale * 0.75 });
    else if (p.kind === 'torch') lights.push({ x: p.x, y: p.y + 2, z: p.z, color: new THREE.Color('#ff9a3c'), reach: 7.5, power: 1.25 });
    else if (p.kind === 'campfire') lights.push({ x: p.x, y: p.y + 1, z: p.z, color: new THREE.Color('#ff8a34'), reach: 11 * p.scale, power: 1.7 });
    else if (p.kind === 'forge') lights.push({ x: p.x - 0.7, y: p.y + 1.1, z: p.z, color: new THREE.Color('#ff5a1c'), reach: 6, power: 1.7 });
    else if (p.kind === 'glowshroom') lights.push({ x: p.x, y: p.y + 0.7, z: p.z, color: new THREE.Color(p.seed ? '#7affc0' : '#8ac8ff'), reach: 3.6, power: 0.8 });
    else if (p.kind === 'burrow') lights.push({ x: p.x - Math.sin(p.yaw) * 2, y: p.y + 1, z: p.z - Math.cos(p.yaw) * 2, color: new THREE.Color('#ffb85c'), reach: 3.4, power: 0.8 });
  }
  for (const l of lights) if (l.color.b < 0.12) l.color.lerp(new THREE.Color('#ffffff'), 0.16); // firelight, not red light
  return lights;
}

const ROCK = {
  tunnel: [new THREE.Color('#5a5058'), new THREE.Color('#7d7078')], crystal: [new THREE.Color('#453e66'), new THREE.Color('#6d6496')],
  colony: [new THREE.Color('#6a5646'), new THREE.Color('#9c866c')], snow: new THREE.Color('#c8d8ea'), volcano: new THREE.Color('#3f2c28'), kobold: new THREE.Color('#6f6148'), dust: new THREE.Color('#8a7466'),
};
const CELL = 0.7;

/** survey: the colours of the hills, so that the floor of an opening matches the ground in front of it. */
export function createCaveRock(land, lights, map, survey) {
  const { caves } = land;
  const { x0, x1, z0, z1 } = caves.box;
  const nx = Math.ceil((x1 - x0) / CELL), nz = Math.ceil((z1 - z0) / CELL);
  const low = -12.5, ny = Math.ceil(27 / CELL);
  const at = (i, j, k) => (k * nz + j) * nx + i;
  const values = new Float32Array(nx * ny * nz).fill(1);
  // Above 0 is rock. Rough walls, but an even floor, because heroes walk on the exact height of the cave.
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const x = x0 + i * CELL, z = z0 + j * CELL;
      const c = caves.sample(x, z);
      if (c.d > 2) continue;
      for (let k = 0; k < ny; k++) {
        const y = low + k * CELL;
        if (y < c.floor - 2 || y > c.ceil + 2.5) continue;
        const rough = (noise(x * 0.5 + 30, y * 0.5 + 60, z * 0.5 + 90) - 0.5) * 0.9 + (noise(x * 1.3 + 30, y * 1.3 + 60, z * 1.3 + 90) - 0.5) * 0.35;
        const wall = c.d + 0.12 + rough * smooth(0, 1.5, y - c.floor), below = c.floor - y, above = y - c.ceil + rough * 0.9;
        const m = Math.max(wall, above);
        const f = Math.max(0.7 - Math.abs(m - below), 0) / 0.7;
        values[at(i, j, k)] = Math.max(m, below) + (m > -0.7 ? f * f * 0.17 : 0);
      }
    }
  }
  // Surface nets: a point in every cell that the skin passes through.
  const ids = new Int32Array(values.length).fill(-1);
  const positions = [], index = [];
  const step = [1, nx * nz, nx]; // towards x, y and z
  for (let k = 0; k < ny - 1; k++) for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const o = at(i, j, k);
    let n = 0, sx = 0, sy = 0, sz = 0;
    for (let a = 0; a < 8; a++) {
      const va = values[o + (a & 1 ? step[0] : 0) + (a & 2 ? step[1] : 0) + (a & 4 ? step[2] : 0)];
      for (let axis = 0; axis < 3; axis++) {
        if (a & (1 << axis)) continue;
        const b = a | (1 << axis);
        const vb = values[o + (b & 1 ? step[0] : 0) + (b & 2 ? step[1] : 0) + (b & 4 ? step[2] : 0)];
        if ((va < 0) === (vb < 0)) continue;
        const t = va / (va - vb);
        sx += (a & 1) + (axis === 0 ? t : 0); sy += ((a >> 1) & 1) + (axis === 1 ? t : 0); sz += ((a >> 2) & 1) + (axis === 2 ? t : 0);
        n++;
      }
    }
    if (!n) continue;
    ids[o] = positions.length / 3;
    positions.push(x0 + (i + sx / n) * CELL, low + (k + sy / n) * CELL, z0 + (j + sz / n) * CELL);
  }
  const cut = new Uint8Array(positions.length / 3); // outside of an opening
  for (let i = 0; i < cut.length; i++) {
    const c = caves.sample(positions[i * 3], positions[i * 3 + 2]);
    cut[i] = c.inside < (positions[i * 3 + 1] < c.floor + 0.35 ? -2.6 : -1.1) ? 1 : 0; // the floor runs on under the grass
  }
  const quad = (a, b, c, d) => { if (!(cut[a] || cut[b] || cut[c] || cut[d]) && a >= 0 && b >= 0 && c >= 0 && d >= 0) index.push(a, b, c, a, c, d); };
  for (let k = 1; k < ny - 1; k++) for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const o = at(i, j, k);
    for (let axis = 0; axis < 3; axis++) {
      const inRock = values[o] >= 0;
      if (inRock === (values[o + step[axis]] >= 0)) continue;
      const u = step[(axis + 1) % 3], v = step[(axis + 2) % 3];
      const [p, q, r, s] = [ids[o], ids[o - u], ids[o - u - v], ids[o - v]];
      if (inRock) quad(p, q, r, s); // the skin faces the air
      else quad(p, s, r, q);
    }
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  const normals = g.attributes.normal.array;
  const colors = new Float32Array(positions.length), shine = new Float32Array(positions.length);
  const c = new THREE.Color(), d = new THREE.Color();
  for (let i = 0; i < positions.length; i += 3) {
    const [x, y, z] = [positions[i], positions[i + 1], positions[i + 2]];
    const [ax, ay, az] = [normals[i], normals[i + 1], normals[i + 2]];
    const share = caves.shares(x, z);
    const patch = noise(x * 0.5 + 10, y * 0.8 + 40, z * 0.5 + 70), band = 0.5 + 0.5 * Math.sin(y * 2.6 + noise(x * 0.2, z * 0.2) * 9);
    const tone = patch * 0.65 + band * 0.35;
    c.copy(ROCK.tunnel[0]).lerp(ROCK.tunnel[1], tone);
    for (const room of ['crystal', 'colony']) c.lerp(d.copy(ROCK[room][0]).lerp(ROCK[room][1], tone), share[room]);
    if (ay > 0.7) c.lerp(ROCK.dust, 0.35 * patch + 0.15); // a trodden floor
    for (const m of caves.mouths) {
      const from = Math.hypot(x - m.x, z - m.z);
      if (from < 16 && ROCK[m.look]) c.lerp(ROCK[m.look], smooth(15, 3, from) * (m.look === 'snow' ? (ay > 0.5 ? 0.9 : 0.35) * (0.5 + patch * 0.8) : ay > 0.5 ? 0.95 : 0.6));
    }
    const { inside } = caves.sample(x, z);
    if (inside < 5 && ay > 0.5) {
      const k = (Math.round(z + survey.half) * survey.n + Math.round(x + survey.half)) * 3;
      c.lerp(d.fromArray(survey.colors, k), smooth(5, 0.5, inside));
    }
    c.toArray(colors, i);
    // The light of every crystal and fire close by
    d.setRGB(0.03, 0.03, 0.04);
    for (const l of lights) {
      const vx = l.x - x, vy = l.y - y, vz = l.z - z;
      const far = Math.hypot(vx, vy, vz);
      if (far > l.reach) continue;
      const facing = Math.max(0, (vx * ax + vy * ay + vz * az) / (far || 1)) * 0.75 + 0.25;
      const k = (1 - far / l.reach) ** 2 * facing * l.power;
      d.r += l.color.r * k; d.g += l.color.g * k; d.b += l.color.b * k;
    }
    for (const m of caves.mouths) { // daylight
      const k = smooth(13, 0, Math.hypot(x - m.x, z - m.z)) ** 2 * 0.16;
      d.r += k; d.g += k; d.b += k * 1.05;
    }
    d.toArray(shine, i);
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.setAttribute('shine', new THREE.BufferAttribute(shine, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((positions.length / 3) * 2), 2)); // three.js wants one with a map
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, map, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = `attribute vec3 shine; varying vec3 vShine, vAt, vFace;\n${shader.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\nvShine = shine; vAt = position; vFace = normal;');
    // The grain is laid on from three sides, so it never stretches.
    shader.fragmentShader = `varying vec3 vShine, vAt, vFace;\n${shader.fragmentShader}`.replace('#include <map_fragment>', `
      vec3 side = pow(abs(normalize(vFace)), vec3(4.0));
      side /= side.x + side.y + side.z;
      diffuseColor *= texture2D(map, vAt.zy * 0.3) * side.x + texture2D(map, vAt.xz * 0.3) * side.y + texture2D(map, vAt.xy * 0.3) * side.z;`).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vShine * 2.6;');
  };
  const mesh = new THREE.Mesh(g, material);
  mesh.receiveShadow = true;
  return mesh;
}
