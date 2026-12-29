// Shows the way: a big blue arrow by each hero for the adventure, and a small yellow one for the quests on the side,
// each with a beam of light at the goal, visible to that player only,
// plus emoji signs over villagers who have something to offer.
import * as THREE from '../vendor/three.module.js';
import { flat } from './post.js';
import { Kit, cone, rod } from './kit.js';
import { SPEECH } from './chase.js';
import { SIGN_FONT } from './signs.js';

const LAYER = 10; // the first player's own layer

const BLUE = { arrow: '#2f9bff', beam: [0.25, 0.6, 1], size: 1.5, reach: 1.7, wide: 1.5 }, YELLOW = { arrow: '#ffc43d', beam: [1, 0.8, 0.38], size: 1, reach: 1.5, wide: 1 };

function createBeam(color, wide) {
  const material = new THREE.ShaderMaterial({
    uniforms: { uPower: { value: 0 }, uTime: { value: 0 }, uColor: { value: new THREE.Color(...color) } },
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec2 vUv; uniform float uPower, uTime; uniform vec3 uColor;
      void main() {
        float shimmer = 0.75 + 0.25 * sin(vUv.x * 25.13 + uTime * 1.5) * sin(vUv.y * 9.0 - uTime * 2.0);
        gl_FragColor = vec4(uColor, pow(1.0 - vUv.y, 1.5) * 0.5 * shimmer * uPower);
        gl_FragColor.rgb = pow(max(gl_FragColor.rgb, vec3(0.0)), vec3(2.2));
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(1.1 * wide, 0.8 * wide, 30, 24, 1, true).translate(0, 15, 0), material);
  mesh.frustumCulled = false;
  return mesh;
}

/** An arrow and a beam for one player. main: the blue ones, for the adventure. */
export function createGuide(index, camera, scene, land, main = false) {
  const style = main ? BLUE : YELLOW;
  camera.layers.enable(LAYER + index);
  const glow = flat(new THREE.MeshBasicMaterial({ color: style.arrow }));
  const arrow = new Kit()
    .add(cone(0.24, 0.42, 4), '#ffffff', { at: [0, 0, -0.3], rot: [-Math.PI / 2, Math.PI / 4, 0], order: 'XYZ', finish: 'glow' })
    .add(rod(0.075, 0.075, 0.36, 8), '#ffffff', { at: [0, 0, 0.08], rot: [Math.PI / 2, 0, 0], finish: 'glow' })
    .build({ glow }, false);
  arrow.scale.set(style.size, 0.45 * style.size, style.size);
  const beam = createBeam(style.beam, style.wide);
  for (const object of [arrow, beam]) {
    object.traverse((o) => o.layers.set(LAYER + index));
    object.visible = false;
    scene.add(object);
  }
  let turn = 0;
  return {
    /** goal: see goalOf in quests.js. aside: true when there is another arrow, so this one keeps further out. */
    update(f, goal, dt, time, aside = false) {
      arrow.visible = goal !== null && f.down === 0 && goal.dist > 3.5;
      beam.visible = goal !== null;
      if (!goal) return;
      const wanted = Math.atan2(f.x - goal.via.x, f.z - goal.via.z);
      turn += Math.atan2(Math.sin(wanted - turn), Math.cos(wanted - turn)) * (1 - Math.exp(-10 * dt));
      const reach = style.reach + (aside ? 1.1 : 0) + Math.sin(time * 5) * 0.12;
      const x = f.x - Math.sin(turn) * reach, z = f.z - Math.cos(turn) * reach;
      arrow.position.set(x, Math.max(f.y, land.under(f.x, f.y, f.z) ? -100 : land.height(x, z)) + 0.45, z);
      arrow.rotation.y = turn;
      beam.position.set(goal.beam.x, goal.beam.y - 1, goal.beam.z);
      // Fades out close by, so it does not hide the fight.
      beam.material.uniforms.uPower.value = Math.min(1, Math.max(0, (goal.dist - 5) / 8));
      beam.material.uniforms.uTime.value = time;
    },
  };
}

/** A round sign with an emoji that floats over a villager. */
export function createSign(scene) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 160;
  const ctx = canvas.getContext('2d');
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(flat(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, fog: false })));
  sprite.visible = false;
  sprite.layers.set(SPEECH);
  // Each view has its own camera: a sign right in front of one would fill that screen, so it fades there.
  sprite.onBeforeRender = (renderer, _, camera) => {
    sprite.material.opacity = THREE.MathUtils.smoothstep(sprite.position.distanceTo(camera.position), 2.4, 4);
  };
  scene.add(sprite);
  let shown = null;
  return {
    /** emoji: null hides the sign. main: big and blue, for the adventure. again: green, for a quest that was done before. */
    update(villager, emoji, time, tall = 2.45, main = false, again = false) {
      sprite.visible = emoji !== null && !villager.talking;
      if (emoji === null) return;
      const look = `${emoji} ${main} ${again}`;
      if (look !== shown) {
        shown = look;
        ctx.clearRect(0, 0, 160, 160);
        ctx.fillStyle = '#fbf4e2';
        ctx.strokeStyle = main ? '#2f8cff' : again ? '#3fae49' : '#e0a52e';
        ctx.lineWidth = main ? 15 : 9;
        ctx.beginPath();
        ctx.arc(80, 80, main ? 68 : 70, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.font = `700 82px ${SIGN_FONT}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#2b2a24';
        ctx.fillText(emoji, 80, 87);
        map.needsUpdate = true;
      }
      sprite.scale.setScalar(main ? 1.25 : 0.85);
      sprite.position.set(villager.x, villager.y + tall + (main ? 0.2 : 0) + Math.sin(time * 2.4) * 0.08, villager.z);
    },
  };
}
