// The rock monster: loose boulders held together by a warm glow that shows in the gaps.
import * as THREE from '../vendor/three.module.js';
import { PLAYER_COLORS } from './heroes.js';
import { FINISH, Kit, ball, boulder, cone, limb, rod } from './kit.js';
import { random } from './noise.js';

// cover: what lies on whatever faces up, from this slope (1 is level) onwards.
const LOOKS = {
  forest: { stones: ['#75706c', '#7f6e60', '#6d6f66'], cover: '#6f8f45', from: 0.62, glow: '#ffb03c', core: '#fff3c4', crystal: ['#7a9a3c', '#d6ef8a'], size: 1 },
  snow: { stones: ['#8fa3b8', '#9fb2c4', '#8496ac'], cover: '#f6faff', from: 0.38, glow: '#56d8ff', core: '#eafcff', crystal: ['#5fb8e8', '#e6fbff'], size: 1.05 },
  volcano: { stones: ['#3a3336', '#453a39', '#332f35'], cover: '#5a4038', from: 0.8, glow: '#ff5a1c', core: '#ffe27a', crystal: ['#c22a0c', '#ffb03c'], size: 1.14 },
  crystal: { stones: ['#6a5f92', '#77699c', '#5d5888'], cover: '#7a68b8', from: 0.7, glow: '#d06aff', core: '#ffe8ff', crystal: ['#5a24c8', '#c090ff'], size: 1.1 },
};

const tmp = new THREE.Vector3();

export function createRockMonster(index, biome = 'forest') {
  const look = LOOKS[biome];
  const stone = look.stones[index % look.stones.length];
  const GLOW = look.glow;
  const rand = random(index * 31 + 7);
  const cover = new THREE.Color(look.cover);
  const glow = new THREE.MeshBasicMaterial({ vertexColors: true });
  const stones = FINISH.stone.clone(); // its own, so it can flash when struck
  stones.emissive.set('#ffb070');

  // Moss, snow or ash settles on whatever faces up.
  const mossy = (p, n, c) => {
    c.multiplyScalar(0.9 + rand() * 0.18);
    if (n.y > look.from) c.lerp(cover, 0.88);
  };
  const rock = (kit, at, scale, mossOn = true) =>
    kit.add(boulder(rand() * 90, 2, 0.45), stone, { at, scale, rot: [0, rand() * 6, 0], finish: 'stone', paint: mossOn ? mossy : undefined });
  const ember = (kit, at, scale) => kit.add(ball(12, 8), GLOW, { at, scale, finish: 'glow' });

  const root = new THREE.Group();
  root.scale.setScalar(look.size);
  const body = new THREE.Group();
  root.add(body);
  const parts = [];
  const part = (kit, at, parent = body) => {
    const group = kit.build({ glow, stone: stones });
    group.position.set(...at);
    parent.add(group);
    parts.push({ group, home: group.position.clone(), spin: rand() * 4 - 2, out: 0.4 + rand() * 0.5, rest: 0.25 + rand() * 0.2 });
    return group;
  };

  const chest = new Kit();
  ember(chest, [0, -0.12, 0], [0.72, 0.6, 0.55]);
  rock(chest, [0, 0.2, 0.05], [0.98, 0.74, 0.76]);
  rock(chest, [0.3, -0.42, -0.12], [0.52, 0.42, 0.48], false);
  rock(chest, [-0.32, -0.42, -0.08], [0.5, 0.42, 0.5], false);
  rock(chest, [0, -0.55, -0.16], [0.34, 0.34, 0.4], false);
  rock(chest, [0, -0.36, 0.3], [0.5, 0.4, 0.4], false);
  if (biome === 'volcano') {
    for (let i = 0; i < 7; i++) {
      const a = -1.2 + i * 0.4;
      ember(chest, [Math.sin(a) * 0.86, 0.12 + (i % 2) * 0.24, -Math.cos(a) * 0.62], [0.05, 0.2, 0.09]);
    }
  }
  // Crystals on the back
  const shiny = biome === 'crystal';
  const shard = (kit, [x, y, z], h, r, rot, cold) => kit.include(new Kit()
    .add(rod(r * 0.85, r, h, 6), cold ? '#0f6fb0' : look.crystal[0], { at: [0, h / 2, 0], top: cold ? '#6cd8f8' : look.crystal[1], finish: 'crystal' })
    .add(cone(r * 0.85, r * 1.9, 6), cold ? '#6cd8f8' : look.crystal[1], { at: [0, h + r * 0.95, 0], top: '#ffffff', finish: 'crystal' }), { at: [x, y, z], rot });
  if (shiny) {
    for (const [x, y, z, h, r, tilt, lean] of [[0, 0.62, 0.5, 1.05, 0.2, 0, 0.55], [0.36, 0.6, 0.42, 0.75, 0.16, -0.5, 0.5], [-0.38, 0.6, 0.42, 0.85, 0.17, 0.5, 0.45], [0.2, 0.3, 0.72, 0.5, 0.13, -0.3, 1.1], [-0.2, 0.3, 0.72, 0.55, 0.13, 0.35, 1.15]]) shard(chest, [x, y, z], h, r, [lean, 0, tilt], r < 0.17);
    for (let i = -1; i <= 1; i++) chest.add(ball(8, 6), GLOW, { at: [i * 0.36, 0.16 - Math.abs(i) * 0.1, -0.68], rot: [0, 0, i * 0.5], scale: [0.05, 0.2, 0.05], finish: 'glow' });
  } else for (const [x, y, z, h, tilt] of [[0.3, 0.75, 0.42, 0.5, -0.3], [0.08, 0.8, 0.55, 0.7, 0.05], [-0.18, 0.75, 0.48, 0.42, 0.35]]) {
    chest.add(cone(0.12, h, 6), look.crystal[0], { at: [x, y, z], rot: [0.5, 0, tilt], top: look.crystal[1], finish: biome === 'volcano' ? 'glow' : 'gloss' });
  }
  const chestPart = part(chest, [0, 1.42, 0]);

  const head = new Kit();
  ember(head, [0, -0.22, 0.06], [0.3, 0.2, 0.28]);
  rock(head, [0, 0.12, 0], [0.5, 0.38, 0.45]);
  rock(head, [0, -0.2, -0.12], [0.4, 0.2, 0.38], false);
  rock(head, [0, 0.16, -0.32], [0.46, 0.13, 0.17]); // heavy brow
  ember(head, [0.17, 0.0, -0.4], [0.085, 0.07, 0.06]);
  ember(head, [-0.17, 0.0, -0.4], [0.085, 0.07, 0.06]);
  head.add(ball(8, 6), look.core, { at: [0.17, 0.005, -0.445], scale: [0.045, 0.038, 0.03], finish: 'glow', mirror: true });
  if (biome === 'snow') {
    // Icicle beard and a crown of ice
    for (let i = -2; i <= 2; i++) {
      head.add(cone(0.05, 0.3 - Math.abs(i) * 0.05, 5), '#cfeefc', { at: [i * 0.13, -0.42 + Math.abs(i) * 0.03, -0.32], rot: [Math.PI, 0, 0], top: '#8fd3f2', finish: 'gloss' });
      head.add(cone(0.07, 0.42 - Math.abs(i) * 0.08, 5), '#8fd3f2', { at: [i * 0.17, 0.5 - Math.abs(i) * 0.05, 0.02], rot: [0, 0, -i * 0.22], top: '#ffffff', finish: 'gloss' });
    }
  } else if (biome === 'volcano') {
    // Curved horns and burning cracks
    head.add(limb([[0.32, 0.25, 0], [0.55, 0.42, -0.02], [0.6, 0.7, -0.12]], [0.13, 0.09, 0.012], 7), '#2a2427', { top: '#ff7a2a', finish: 'stone', mirror: true });
    for (const s of [-0.12, 0.1]) head.add(cone(0.08, 0.34, 6), '#ff5a1c', { at: [s, 0.52, 0.05], rot: [0.1, 0, -s * 2], top: '#ffe27a', finish: 'glow' });
  } else if (shiny) {
    // A crown of crystal
    for (let i = -2; i <= 2; i++) shard(head, [i * 0.18, 0.38 - Math.abs(i) * 0.06, 0.02], 0.36 - Math.abs(i) * 0.08, 0.085, [0.1, 0, -i * 0.28], i % 2 !== 0);
  } else head.add(limb([[0.1, 0.42, 0], [0.12, 0.6, 0.02], [0.18, 0.72, 0]], [0.025, 0.02, 0.012], 6), '#5e8f3c');
  if (biome === 'forest') for (const s of [-1, 1]) head.add(ball(10, 6), '#8cc152', { at: [0.18 + s * 0.11, 0.75, 0], rot: [0, 0, s * 0.5], scale: [0.13, 0.03, 0.07] });
  const headPart = part(head, [0, 2.2, -0.42]);

  const arms = [1, -1].map((side) => {
    const kit = new Kit();
    rock(kit, [side * 0.05, 0.05, 0], [0.44, 0.4, 0.42]);
    ember(kit, [side * 0.1, -0.36, -0.02], [0.18, 0.2, 0.18]);
    rock(kit, [side * 0.1, -0.62, -0.03], [0.27, 0.27, 0.27], false);
    ember(kit, [side * 0.08, -0.88, -0.05], [0.2, 0.18, 0.2]);
    rock(kit, [side * 0.06, -1.2, -0.08], [0.46, 0.42, 0.48]);
    if (shiny) for (const [out, lean] of [[0.1, 0.35], [0.26, 0.9]]) shard(kit, [side * out, 0.3 - out * 0.4, 0], 0.4, 0.11, [0, 0, -side * lean], out > 0.2);
    return part(kit, [side * 1.05, 1.78, -0.05]);
  });

  const legs = [1, -1].map((side) => {
    const kit = new Kit();
    ember(kit, [0, 0, 0], [0.24, 0.2, 0.24]);
    rock(kit, [0, -0.2, 0], [0.3, 0.26, 0.3], false);
    rock(kit, [0, -0.44, -0.08], [0.38, 0.24, 0.44], false);
    return part(kit, [side * 0.44, 0.68, 0.02]);
  });

  // An exclamation mark in the colour of the hero whose block drew it.
  const markColor = new THREE.MeshBasicMaterial({ toneMapped: false });
  const mark = new Kit()
    .add(cone(0.13, 0.5, 8), '#ffffff', { at: [0, 0.35, 0], rot: [Math.PI, 0, 0], finish: 'glow' })
    .add(ball(10, 8), '#ffffff', { finish: 'glow', scale: 0.095 })
    .build({ glow: markColor });
  mark.scale.setScalar(1.7);
  root.add(mark);

  let walk = 0;
  let lift = 0.1;
  let flash = 0;
  let lastHearts = Infinity;
  // Rocks back from a blow like a heavy thing on a spring. burst: the stones are knocked apart and pull together again.
  const recoil = { x: 0, z: 0, vx: 0, vz: 0, burst: 0, vb: 0, sink: 0, vs: 0 };
  let feltSwing = false;
  let fullHearts;

  return {
    root,
    pose(f, dt, time) {
      const frozen = f.freeze > 0;
      flash = Math.max(0, flash - dt * 7);
      if (frozen) dt *= 0.04;
      const breathe = f.down > 0 ? 0 : Math.sin(time * 1.6 + index); // a heap of stones lies still
      const { windup, active, downTime } = f.stats;
      fullHearts ??= f.hearts;
      walk += f.speed * dt * 2.4;
      const step = f.speed ? Math.sin(walk) : 0;

      if (f.hearts < lastHearts && lastHearts !== Infinity) {
        flash = 1;
        const force = Math.min(3, lastHearts - f.hearts);
        // The way it is pushed, seen from the monster itself
        const size = Math.hypot(f.pushX, f.pushZ) || 1;
        const px = f.pushX / size, pz = f.pushZ / size;
        const cos = Math.cos(f.yaw), sin = Math.sin(f.yaw);
        recoil.vx += (px * sin + pz * cos) * (2.2 + force * 1.5);
        recoil.vz -= (px * cos - pz * sin) * (2.2 + force * 1.5);
        recoil.vb += 1.6 + force * 1.5;
      }
      const slammed = f.attackTime >= windup;
      if (slammed && !feltSwing) recoil.vs += 4.5;
      feltSwing = slammed;
      const h = Math.min(dt, 0.03);
      for (const [k, v, stiff, damp] of [['x', 'vx', 95, 6], ['z', 'vz', 95, 6], ['burst', 'vb', 190, 10], ['sink', 'vs', 220, 11]]) {
        recoil[v] = (recoil[v] - recoil[k] * stiff * h) * Math.exp(-damp * h);
        recoil[k] += recoil[v] * h;
      }
      lastHearts = f.hearts;
      stones.emissiveIntensity = flash * 0.2;

      mark.visible = f.taunter !== null && f.down === 0;
      if (mark.visible) {
        markColor.color.set(PLAYER_COLORS[f.taunter.player ?? 0]);
        mark.position.y = 3.15 + Math.abs(Math.sin(time * 5)) * 0.15;
      }

      let wanted = 0.12;
      if (f.attackTime >= 0) wanted = f.attackTime < windup ? 3.05 : 0.6;
      lift += (wanted - lift) * (1 - Math.exp(-(wanted === 0.75 ? 34 : 6) * dt));
      const dazed = f.stun > 0 && f.down === 0;

      arms.forEach((arm, i) => {
        const side = i ? -1 : 1;
        arm.rotation.set(lift + step * side * 0.35, 0, side * (dazed ? 0.35 : 0.08 + breathe * 0.02));
      });
      legs.forEach((leg, i) => { leg.rotation.set(step * (i ? -1 : 1) * 0.5, 0, 0); });
      chestPart.rotation.set(0, 0, 0);
      headPart.rotation.set(dazed ? 0.3 : 0, 0, dazed ? Math.sin(time * 9) * 0.25 : 0);
      const slamming = f.attackTime >= windup && f.attackTime < windup + active + 0.35;
      body.rotation.set(slamming ? -0.28 : f.attackTime >= 0 ? 0.12 : 0, 0, step * 0.06);

      // Falls into a heap, waits, then pulls itself back together.
      const since = downTime - f.down;
      const heap = f.down > 0 ? Math.min(1, since * 2.6, f.down / 0.9) : 0;
      const k = heap * heap;
      for (const p of parts) {
        p.group.position.set(p.home.x * (1 + p.out * k), p.home.y + (p.rest - p.home.y) * k + (p.group === chestPart ? breathe * 0.02 : 0), p.home.z * (1 + p.out * k) - (p.group === headPart ? k * 0.5 : 0));
        p.group.rotation.x += p.spin * k * 0.5;
        p.group.rotation.z += p.spin * k * 0.35;
      }
      if (heap > 0) body.rotation.set(0, 0, 0);
      else {
        const gap = Math.max(-0.1, recoil.burst);
        for (const p of parts) if (p.group !== chestPart) p.group.position.add(tmp.copy(p.home).sub(chestPart.position).multiplyScalar(gap * p.out * 1.5));
        // Leans far back to gather strength, then throws its whole weight forward.
        const charge = f.attackTime >= 0 && f.attackTime < windup ? Math.sin(Math.min(1, f.attackTime / windup) * Math.PI / 2) : 0;
        body.rotation.x += recoil.x + charge * 0.16;
        body.rotation.z += recoil.z;
        headPart.rotation.x += recoil.x * 1.2;
      }
      body.position.set(frozen ? Math.sin(time * 170) * 0.035 : 0, -recoil.sink - Math.abs(Math.cos(walk)) * 0.05 * (f.speed ? 1 : 0), 0);

      // The glow flares before a slam, and burns hotter as hearts run out.
      const hurt = 1 - Math.max(0, f.hearts) / fullHearts;
      const charge = f.attackTime >= 0 && f.attackTime < windup ? 1 + Math.sin(time * 30) * 0.3 : 0;
      const power = f.down > 0 ? 0.15 + (1 - heap) * 0.8 : 0.85 + hurt * 0.7 + charge + flash * 2.5;
      glow.color.setRGB(power, power * (1 - hurt * 0.35), power * (1 - hurt * 0.4));
    },
  };
}
