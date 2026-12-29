// Puts the drawn world together. Reads the simulation, never changes it.
import * as THREE from '../vendor/three.module.js';
import { createEnvironment } from './environment.js';
import { createEffects } from './effects.js';
import { createHero, PLAYER_COLORS } from './heroes.js';
import { createOwn } from './own.js';
import { createShots } from './shots.js';
import { createOmens } from './omens.js';
import { createRockMonster } from './rockmonster.js';
import { createVillager } from './villagers.js';

export function createRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); // post.js smooths the edges and brings the light into range
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false; // redrawn once for each view, see environment.prepare
  renderer.setScissorTest(true);
  return renderer;
}

export function createStage(renderer, land) {
  const environment = createEnvironment(renderer, land);
  const effects = createEffects(environment.scene, land);
  return { scene: environment.scene, environment, effects, shots: createShots(environment.scene, effects), omens: createOmens(environment.scene) };
}

/** Draws the scene for one view after the other. Everything is put in its place once for all views of a frame, and what nobody sees is left out. */
export function createPainter(renderer, scene) {
  scene.matrixWorldAutoUpdate = false;
  const placed = new Set();
  return {
    /** A new frame: things may have moved. */
    begin() { placed.clear(); },
    draw(camera) {
      for (const o of scene.children) {
        if (!o.visible || placed.has(o)) continue;
        o.updateMatrixWorld();
        placed.add(o);
      }
      renderer.render(scene, camera);
    },
  };
}

const REACH = { player: 90, rock: 80, villager: 50 }; // metres to draw someone from
const UP = new THREE.Vector3(0, 1, 0);
const slope = new THREE.Vector3();

/** index picks the stone colour of a rock monster. */
export function createFighterView(fighter, index, scene, land) {
  const model = fighter.kind === 'rock' ? createRockMonster(index, fighter.biome, fighter.boss?.id)
    : fighter.kind === 'villager' ? createVillager(fighter.hero)
      : fighter.person !== undefined ? createVillager(fighter.person) // an actor in a film
        : fighter.build ? createOwn(fighter.build) : createHero(fighter.hero);
  if (fighter.spawn?.giant) model.root.scale.multiplyScalar(1.5);
  if (fighter.boss) model.root.scale.setScalar(fighter.boss.size * 1.05);
  scene.add(model.root);
  // A ring in the player's colour, to tell apart two players with the same hero.
  const ring = fighter.player === undefined ? null : new THREE.Mesh(new THREE.RingGeometry(0.5 * model.size, 0.6 * model.size, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: PLAYER_COLORS[fighter.player], transparent: true, opacity: 0.75, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
  if (ring) scene.add(ring);
  let shown = true;
  return {
    wear: model.wear,
    say: model.say,
    tall: model.tall,
    /** Leaves out whoever is too far away or behind the camera of this view. */
    cull(camera, focus) {
      const f = fighter;
      const far = Math.hypot(f.x - focus.x, f.y - focus.y, f.z - focus.z);
      const { x, z } = camera.position;
      const behind = far > 9 && (f.x - x) * (focus.x - x) + (f.z - z) * (focus.z - z) < 0;
      model.root.visible = shown && !behind && far < (Math.abs(f.y - focus.y) > 5 && land.under(f.x, f.y, f.z) !== land.under(focus.x, focus.y, focus.z) ? 30 : REACH[f.kind]);
      if (f.kind === 'villager') model.detail(far < 13);
    },
    show() {
      scene.add(model.root);
      if (ring) scene.add(ring);
    },
    /** Until the next cull. */
    hide() { model.root.visible = false; },
    remove() {
      scene.remove(model.root);
      if (ring) scene.remove(ring);
    },
    /** For good. Only for a character from the castle: the heroes share what they are made of. */
    dispose() {
      this.remove();
      model.root.traverse((o) => {
        o.geometry?.dispose();
        o.skeleton?.dispose();
        if (o.material?.isShaderMaterial) o.material.dispose();
      });
      ring?.geometry.dispose();
    },
    /** close: distance to the closest player. Nobody sees anyone move from further away than they are drawn. */
    update(dt, time, close = 0) {
      const f = fighter;
      if (close > REACH[f.kind]) return;
      model.root.position.set(f.x, f.y, f.z);
      // The hot spring turns heroes round in the air, but not their view.
      model.root.rotation.y = f.yaw + (f.ride?.kind === 'spring' ? Math.sin(Math.min(1, f.ride.t / 0.85) * Math.PI / 2) * Math.PI * 4 : 0);
      // Heroes blink while briefly safe after a hit or a return.
      shown = model.root.visible = f.kind !== 'player' || f.down > 0 || f.safe === 0 || Math.floor(f.safe * 12) % 2 === 0;
      model.pose(f, dt, time);
      if (!ring) return;
      // Lies flat on the slope below.
      const e = 0.6, below = land.under(f.x, f.y, f.z);
      const height = (x, z) => land.height(x, z, below), h = height(f.x, f.z);
      ring.visible = f.grounded && f.down === 0 && !f.ride;
      ring.position.set(f.x, f.y + 0.04, f.z);
      ring.quaternion.setFromUnitVectors(UP, slope.set(0, 1, 0));
      if (f.y < h + 0.1) ring.quaternion.setFromUnitVectors(UP, slope.set(height(f.x - e, f.z) - height(f.x + e, f.z), 2 * e, height(f.x, f.z - e) - height(f.x, f.z + e)).normalize());
    },
  };
}
