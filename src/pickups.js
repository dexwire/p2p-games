// The things to gather for a quest: they float, turn and shine until a hero walks into them. The rules are in quests.js.
import * as THREE from '../vendor/three.module.js';
import { Kit, ball, cone, limb, plume, ring, rod } from './kit.js';

const MODELS = {
  mushroom: () => {
    const kit = new Kit()
      .add(limb([[0, -0.3, 0], [0.03, -0.1, 0], [0, 0.1, 0]], [0.13, 0.09, 0.1], 12), '#f6ead0')
      .add(new THREE.SphereGeometry(1, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), '#d8362c', { at: [0, 0.05, 0], scale: [0.34, 0.28, 0.34], top: '#ff7a5a' })
      .add(rod(0.33, 0.2, 0.05, 24), '#f3dfba', { at: [0, 0.04, 0] });
    for (let i = 0; i < 7; i++) kit.add(ball(10, 6), '#fff6e2', { at: [Math.cos(i * 2.4) * (0.1 + i * 0.027), 0.32 - i * 0.03, Math.sin(i * 2.4) * (0.1 + i * 0.027)], scale: 0.045 });
    return kit;
  },
  herb: () => {
    const kit = new Kit();
    for (let i = 0; i < 9; i++) kit.add(plume(0.3), '#2f8a4a', { at: [0, -0.12 + (i % 3) * 0.08, 0], rot: [2.2 + (i % 3) * 0.3, i * 0.7, 0], order: 'YXZ', scale: [0.2, 0.46, 0.4], top: '#b4f08a', finish: 'cloth' });
    return kit.add(ring(0.07, 0.03), '#d8492f', { at: [0, -0.14, 0], rot: [Math.PI / 2, 0, 0] }).add(ball(10, 8), '#ffffff', { at: [0, 0.3, 0], scale: 0.05, finish: 'glow' });
  },
  ember: () => {
    const kit = new Kit().add(new THREE.OctahedronGeometry(1), '#ff5a1c', { scale: [0.22, 0.32, 0.22], top: '#ffe27a', finish: 'glow' });
    for (let i = 0; i < 5; i++) kit.add(cone(0.09, 0.26, 5), '#3a2f30', { at: [Math.cos(i * 1.26) * 0.18, -0.16, Math.sin(i * 1.26) * 0.18], rot: [Math.sin(i * 1.26) * 0.5, 0, -Math.cos(i * 1.26) * 0.5], finish: 'stone' });
    return kit;
  },
  ring: () => new Kit()
    .add(ring(0.24, 0.055), '#e8b440', { finish: 'metal' })
    .add(cone(0.1, 0.09, 6), '#e8b440', { at: [0, 0.28, 0], rot: [Math.PI, 0, 0], finish: 'metal' })
    .add(new THREE.OctahedronGeometry(1), '#d83ab0', { at: [0, 0.39, 0], scale: [0.13, 0.12, 0.13], top: '#ffc4f0', finish: 'crystal' }),
};

export function createPickups(scene, land) {
  const halo = new THREE.MeshBasicMaterial({ color: '#ffd760', transparent: true, opacity: 0.6, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  const disc = new THREE.RingGeometry(0.42, 0.55, 32).rotateX(-Math.PI / 2);
  const up = new THREE.Vector3(0, 1, 0);
  const slope = new THREE.Vector3();
  const shown = new Map(); // item -> model
  const spare = Object.fromEntries(Object.keys(MODELS).map((name) => [name, []]));
  function create(thing) {
    const root = new THREE.Group();
    const model = MODELS[thing]().build();
    const mark = new THREE.Mesh(disc, halo);
    root.add(model, mark);
    model.scale.setScalar(1.45);
    root.userData = { thing, model, mark };
    return root;
  }
  return {
    update(quests, seconds) {
      const lying = new Map(quests.flatMap((q) => (q.state === 'active' && q.items ? q.items.map((item) => [item, q.thing]) : [])));
      for (const [item, root] of shown) {
        if (lying.has(item)) continue;
        scene.remove(root);
        spare[root.userData.thing].push(root);
        shown.delete(item);
      }
      for (const [item, thing] of lying) {
        if (!shown.has(item)) {
          const root = spare[thing].pop() ?? create(thing);
          root.position.set(item.x, item.y + 0.08, item.z);
          // The golden ring lies flat on the slope
          const under = land.under(item.x, item.y + 0.1, item.z);
          const h = (dx, dz) => land.height(item.x + dx, item.z + dz, under);
          slope.set(h(-0.5, 0) - h(0.5, 0), 1, h(0, -0.5) - h(0, 0.5)).normalize();
          root.userData.mark.quaternion.setFromUnitVectors(up, slope);
          scene.add(root);
          shown.set(item, root);
        }
        const { model } = shown.get(item).userData;
        model.position.y = 0.72 + Math.sin(seconds * 2.6 + item.x) * 0.1;
        model.rotation.y = seconds * 1.6 + item.z;
      }
    },
  };
}
