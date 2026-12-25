// Builds models out of simple shapes. A Kit collects coloured pieces and merges them,
// so a character made of a hundred shapes still costs only a few draw calls per moving part.
import * as THREE from '../vendor/three.module.js';
import { fade, hash, mix, noise } from './noise.js';

const std = (options) => new THREE.MeshStandardMaterial({ vertexColors: true, ...options });
export const FINISH = {
  matte: std({ roughness: 0.82 }),
  cloth: std({ roughness: 0.95, side: THREE.DoubleSide }),
  metal: std({ roughness: 0.34, metalness: 0.85 }),
  gloss: std({ roughness: 0.12 }),
  stone: std({ roughness: 0.93, flatShading: true }),
  ice: std({ roughness: 0.18, flatShading: true, emissive: '#1f5f8a', emissiveIntensity: 0.25 }),
  glow: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
  crystal: std({ roughness: 0.12, flatShading: true }),
};
// Crystals shine in their own colour, brightest at the edges.
FINISH.crystal.onBeforeCompile = (shader) => {
  shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
    totalEmissiveRadiance += diffuseColor.rgb * (0.32 + 0.75 * pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 2.0));`);
};
FINISH.crystal.customProgramCacheKey = () => 'crystal';

/** Makes a ball fade out towards its edge, so it has no outline: smoke, dust, flashes. Needs a Lambert material. */
export function softEdge(material) {
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      float facing = abs(dot(normalize(normal), normalize(vViewPosition)));
      diffuseColor.a *= facing * facing;
      #include <opaque_fragment>`);
  };
  return material;
}

export const ball = (w = 24, h = 16) => new THREE.SphereGeometry(1, w, h);
export const box = () => new THREE.BoxGeometry(1, 1, 1);
export const cone = (radius, height, sides = 10) => new THREE.ConeGeometry(radius, height, sides);
export const rod = (top, bottom, height, sides = 12) => new THREE.CylinderGeometry(top, bottom, height, sides);
export const ring = (radius, tube, arc = Math.PI * 2) => new THREE.TorusGeometry(radius, tube, 8, 28, arc);
export const lathe = (profile, sides = 28) => new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), sides);

/** Part of a ball with an opening `gap` radians wide facing forward (-Z), for vests and hoods. */
export const shell = (gap, top = 0, bottom = Math.PI) =>
  new THREE.SphereGeometry(1, 28, 14, Math.PI * 1.5 + gap / 2, Math.PI * 2 - gap, top, bottom - top);

/** A smooth tapering tube through the points: limbs, tails, horns, ears. */
export function limb(points, radii, sides = 12) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const segments = points.length * 5;
  const frames = curve.computeFrenetFrames(segments);
  const positions = [];
  const index = [];
  const v = new THREE.Vector3();
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const at = t * (radii.length - 1);
    const k = Math.min(radii.length - 2, Math.floor(at));
    const radius = mix(radii[k], radii[k + 1], fade(at - k));
    const centre = curve.getPoint(t);
    for (let j = 0; j < sides; j++) {
      const a = (j / sides) * Math.PI * 2;
      v.copy(centre)
        .addScaledVector(frames.normals[i], Math.cos(a) * radius)
        .addScaledVector(frames.binormals[i], Math.sin(a) * radius);
      positions.push(v.x, v.y, v.z);
      if (i < segments) {
        const a0 = i * sides + j, a1 = i * sides + ((j + 1) % sides);
        index.push(a0, a1, a0 + sides, a1, a1 + sides, a0 + sides);
      }
    }
  }
  // Close both ends.
  for (const end of [0, segments]) {
    const c = positions.length / 3;
    const p = curve.getPoint(end / segments);
    positions.push(p.x, p.y, p.z);
    for (let j = 0; j < sides; j++) {
      const a = end * sides + j, b = end * sides + ((j + 1) % sides);
      if (end) index.push(c, a, b); else index.push(c, b, a);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/**
 * A pointed leaf shape for feathers, scales and torn cloth. It hangs from the origin down to y = -1,
 * is 1 wide, and faces -Z. curl bends the tip forward. Needs the cloth finish, as it has no back.
 */
export function plume(curl = 0.12) {
  const rows = [[0, 0.3], [0.2, 0.43], [0.45, 0.5], [0.72, 0.38], [0.9, 0.17], [1, 0]];
  const positions = [];
  const index = [];
  rows.forEach(([t, w], i) => {
    const z = -curl * t * t;
    positions.push(-w, -t, z + 0.06, 0, -t, z - 0.1 * (1 - t), w, -t, z + 0.06);
    if (i === 0) return;
    const a = (i - 1) * 3, b = i * 3;
    for (const k of [0, 1]) index.push(a + k, a + k + 1, b + k, a + k + 1, b + k + 1, b + k);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** Rotation that points the Y axis of a shape along the direction [x, y, z]. */
export function pointing(x, y, z) {
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(x, y, z).normalize());
  const e = new THREE.Euler().setFromQuaternion(q);
  return [e.x, e.y, e.z];
}

/** A lumpy boulder. Flat faces come from the stone finish. */
export function boulder(seed, detail = 2, lumpiness = 0.35) {
  const g = new THREE.IcosahedronGeometry(1, detail);
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = noise(v.x * 1.6 + seed * 7.3 + 50, v.y * 1.6 + 50, v.z * 1.6 + 50);
    v.multiplyScalar(1 - lumpiness / 2 + n * lumpiness);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

/** A worn building stone, 1 x 1 x 1 before scaling. */
export function brick(seed) {
  const g = new THREE.BoxGeometry(1, 1, 1, 2, 2, 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const edges = [x, y, z].filter((c) => Math.abs(c) > 0.49).length;
    const wear = edges === 3 ? 0.12 : edges === 2 ? 0.05 : 0;
    const n = 1 - wear * (0.4 + hash(x + seed, y, z));
    p.setXYZ(i, x * n, y * (1 - wear * 0.6), z * n);
  }
  g.computeVertexNormals();
  return g;
}

export class Kit {
  parts = new Map();

  /**
   * color: base colour. top: colour to blend towards at the top of the shape.
   * paint(position, normal, color): changes the colour per point, after placement.
   * mirror: also add a copy on the other side.
   */
  add(geometry, color, { at = [0, 0, 0], rot = [0, 0, 0], order = 'XYZ', scale = 1, top, paint, finish = 'matte', mirror = false } = {}) {
    const s = Array.isArray(scale) ? scale : [scale, scale, scale];
    const matrix = new THREE.Matrix4().compose(
      new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot, order)), new THREE.Vector3(...s));
    this.#append(geometry, color, matrix, top, paint, finish);
    if (mirror) this.#append(geometry, color, matrix.clone().premultiply(new THREE.Matrix4().makeScale(-1, 1, 1)), top, paint, finish);
    return this;
  }

  #append(geometry, color, matrix, top, paint, finish) {
    if (!this.parts.has(finish)) this.parts.set(finish, { positions: [], normals: [], colors: [], index: [] });
    const out = this.parts.get(finish);
    const start = out.positions.length / 3;
    const { position, normal } = geometry.attributes;
    const normalMatrix = new THREE.Matrix3().getNormalMatrix(matrix);
    const low = new THREE.Color(color);
    const high = top && new THREE.Color(top);
    geometry.computeBoundingBox();
    const { min, max } = geometry.boundingBox;
    const p = new THREE.Vector3(), n = new THREE.Vector3(), c = new THREE.Color();
    for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position, i);
      c.copy(low);
      if (high) c.lerp(high, (p.y - min.y) / (max.y - min.y || 1));
      p.applyMatrix4(matrix);
      n.fromBufferAttribute(normal, i).applyMatrix3(normalMatrix).normalize();
      paint?.(p, n, c);
      out.positions.push(p.x, p.y, p.z);
      out.normals.push(n.x, n.y, n.z);
      out.colors.push(c.r, c.g, c.b);
    }
    const flip = matrix.determinant() < 0;
    const count = geometry.index ? geometry.index.count : position.count;
    const at = (i) => start + (geometry.index ? geometry.index.getX(i) : i);
    for (let i = 0; i < count; i += 3) {
      out.index.push(at(i), at(flip ? i + 2 : i + 1), at(flip ? i + 1 : i + 2));
    }
  }

  /** Adds everything in another kit, moved, turned and resized. */
  include(kit, { at = [0, 0, 0], rot = [0, 0, 0], scale = 1 } = {}) {
    const matrix = new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3().setScalar(scale));
    const p = new THREE.Vector3();
    for (const [finish, data] of kit.parts) {
      if (!this.parts.has(finish)) this.parts.set(finish, { positions: [], normals: [], colors: [], index: [] });
      const out = this.parts.get(finish);
      const start = out.positions.length / 3;
      for (let i = 0; i < data.positions.length; i += 3) {
        p.fromArray(data.positions, i).applyMatrix4(matrix);
        out.positions.push(p.x, p.y, p.z);
        p.fromArray(data.normals, i).transformDirection(matrix);
        out.normals.push(p.x, p.y, p.z);
        out.colors.push(data.colors[i], data.colors[i + 1], data.colors[i + 2]);
      }
      for (const i of data.index) out.index.push(start + i);
    }
    return this;
  }

  /** The merged shapes, by finish. */
  geometries() {
    return new Map([...this.parts].map(([finish, data]) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(data.positions, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(data.normals, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(data.colors, 3));
      g.setIndex(data.index);
      return [finish, g];
    }));
  }

  /** Returns a Group. materials can replace a finish, for example { glow: myMaterial }. */
  build(materials = {}, castShadow = true) {
    const group = new THREE.Group();
    for (const [finish, g] of this.geometries()) {
      const mesh = new THREE.Mesh(g, materials[finish] ?? FINISH[finish]);
      mesh.castShadow = castShadow && finish !== 'glow';
      mesh.receiveShadow = finish !== 'glow';
      group.add(mesh);
    }
    return group;
  }
}
