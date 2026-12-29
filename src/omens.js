// The marks on the ground that show what a boss is about to do: red shapes that fill up, and go off when they are full.
// Also the wave that runs along the ground, and what falls from the ceiling. Reads world.marks, never changes them.
import * as THREE from '../vendor/three.module.js';
import { Kit, ball, boulder, cone } from './kit.js';

const FALLS = 0.55; // seconds before the end in which something comes down
const HIGH = 9; // metres it falls
const WAVES = { shrooms: '#ff8ac0', icecave: '#a8ecff', crystal: '#c88aff', goldmine: '#ffd23c', grotto: '#6af0e0', magma: '#ff8a2c' };

// What comes down, 1 m in size
const THINGS = {
  shrooms: () => new Kit().add(ball(16, 12), '#a8245a', { scale: 0.8, top: '#ff9ac8', finish: 'gloss' }).add(ball(8, 6), '#fff0f6', { at: [0.4, 0.3, -0.6], scale: 0.2, finish: 'glow' }).add(ball(8, 6), '#fff0f6', { at: [-0.5, 0.1, -0.55], scale: 0.15, finish: 'glow' }),
  icecave: () => new Kit().add(cone(0.6, 2.6, 6), '#5fb0e0', { rot: [Math.PI, 0, 0], top: '#f0fcff', finish: 'ice' }),
  crystal: () => new Kit().add(new THREE.OctahedronGeometry(1), '#7a3fe0', { scale: [0.6, 1.4, 0.6], top: '#ff9ae0', finish: 'crystal' }),
  goldmine: () => new Kit().add(boulder(3, 1, 0.5), '#d8901c', { scale: 0.95, top: '#ffcc3c', finish: 'crystal' }),
  // A big drop of swamp water with something green in it
  grotto: () => new Kit().add(ball(16, 12), '#2f9a9a', { scale: [0.75, 0.95, 0.75], top: '#c8fff4', finish: 'gloss' }).add(ball(10, 8), '#8ad84a', { at: [0.3, 0.1, -0.6], scale: 0.2, finish: 'glow' }).add(ball(10, 8), '#8ad84a', { at: [-0.35, -0.25, -0.55], scale: 0.14, finish: 'glow' }),
  magma: () => new Kit().add(boulder(6, 1, 0.4), '#3a2a2a', { scale: 0.9, finish: 'stone' }).add(ball(12, 8), '#ff6a1c', { scale: 0.84, top: '#ffd05a', finish: 'glow' }),
};

export function createOmens(scene) {
  const shown = new Map(); // mark -> what is drawn
  const flat = (geometry, shape) => {
    const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
      uniforms: { uFull: { value: 0 }, uTime: { value: 0 }, uSize: { value: new THREE.Vector2(1, 1) } }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      // uFull runs from 0 to 1. A disc fills from the middle, a lane from the feet of the boss.
      fragmentShader: `varying vec2 vUv; uniform float uFull, uTime; uniform vec2 uSize;
        void main() {
          ${shape === 'disc' ? `float far = length(vUv); if (far > 1.0) discard;
          float fill = step(far, uFull), rim = smoothstep(1.0 - 0.13 / uSize.x * 1.6, 1.0, far), front = smoothstep(0.1, 0.0, abs(far - uFull));`
          : `float side = abs(vUv.x), along = vUv.y * 0.5 + 0.5;
          float fill = step(along, uFull), rim = max(smoothstep(1.0 - 0.13 / uSize.x * 1.6, 1.0, side), smoothstep(1.0 - 0.3 / uSize.y, 1.0, along)), front = smoothstep(0.05, 0.0, abs(along - uFull));
          // Arrows show the way it comes
          float arrow = step(0.7, fract(along * uSize.y * 0.55 + side * 0.5 - uTime * 1.4)) * 0.16;
          fill += arrow;`}
          float soon = smoothstep(0.72, 1.0, uFull) * (0.5 + 0.5 * sin(uTime * 34.0));
          vec3 c = mix(vec3(1.0, 0.16, 0.07), vec3(1.0, 0.86, 0.35), clamp(max(rim * 0.55, front * 0.8) + soon * 0.4, 0.0, 1.0));
          gl_FragColor = vec4(c, clamp(0.2 + fill * 0.34 + rim * 0.75 + front * 0.4 + soon * 0.15, 0.0, 0.92));
          #include <colorspace_fragment>
        }`,
    }));
    mesh.renderOrder = 4;
    return mesh;
  };
  const DISC = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), LANE = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, -0.5);
  // A low wall that leans outwards
  const WAVE = new THREE.CylinderGeometry(1, 1, 1, 72, 1, true).translate(0, 0.5, 0);

  function draw(mark) {
    const group = new THREE.Group();
    if (mark.kind === 'wave') {
      const color = new THREE.Color(WAVES[mark.biome]);
      group.wall = new THREE.Mesh(WAVE, new THREE.ShaderMaterial({ uniforms: { uColor: { value: color }, uTime: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
        vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `varying vec2 vUv; uniform vec3 uColor; uniform float uTime;
          void main() {
            float tongue = 0.55 + 0.45 * sin(vUv.x * 190.0 + uTime * 9.0) * sin(vUv.x * 71.0 - uTime * 6.0);
            float a = smoothstep(tongue, tongue * 0.3, vUv.y);
            gl_FragColor = vec4(mix(vec3(1.0), uColor, smoothstep(0.0, 0.55, vUv.y)), a * 0.9);
            #include <colorspace_fragment>
          }` }));
      group.wall.renderOrder = 5;
      group.add(group.wall);
      group.position.set(mark.x, mark.y, mark.z);
    } else {
      const disc = mark.kind === 'disc';
      group.sheet = flat(disc ? DISC : LANE, mark.kind);
      group.sheet.scale.set(disc ? mark.r : mark.wide * 2, 1, disc ? mark.r : mark.long);
      group.sheet.material.uniforms.uSize.value.set(disc ? mark.r : mark.wide, disc ? mark.r : mark.long);
      group.add(group.sheet);
      group.position.set(mark.x, mark.y + 0.07, mark.z);
      if (!disc) group.rotation.y = mark.yaw;
      if (mark.falls) {
        group.thing = THINGS[mark.biome]().build();
        group.thing.scale.setScalar(mark.r * 0.55);
        group.thing.visible = false;
        group.add(group.thing);
      }
    }
    scene.add(group);
    return group;
  }

  return {
    update(marks, seconds) {
      for (const [mark, group] of shown) {
        if (marks.includes(mark)) continue;
        scene.remove(group);
        (group.sheet ?? group.wall).material.dispose();
        group.thing?.traverse((o) => o.geometry?.dispose());
        shown.delete(mark);
      }
      for (const mark of marks) {
        if (!shown.has(mark)) shown.set(mark, draw(mark));
        const group = shown.get(mark);
        if (group.wall) {
          group.wall.scale.set(mark.r, 0.85, mark.r);
          group.wall.material.uniforms.uTime.value = seconds;
          continue;
        }
        const { uFull, uTime } = group.sheet.material.uniforms;
        uFull.value = Math.min(1, mark.age / mark.tell);
        uTime.value = seconds;
        if (!group.thing) continue;
        const left = mark.tell - mark.age;
        group.thing.visible = left < FALLS;
        group.thing.position.y = HIGH * (left / FALLS) + 0.4;
        group.thing.rotation.y = seconds * 5;
      }
    },
  };
}
