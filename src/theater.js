// Shows the scenes of scenes.js on the whole screen: the camera, the speech bubbles, the sounds, and the button to skip.
import * as THREE from '../vendor/three.module.js';
import { createScene } from './scenes.js';
import { createFighterView } from './scene.js';
import { createBubble } from './villagers.js';
import { rings } from './buttons.js';

const BUBBLES = 6; // a camera layer of its own, so that the signs of the villagers stay out of the picture
const HOLD = 1.2; // seconds that the button has to be held to skip
const FADE = 0.45;
const TALK = 0.24; // height of a speech bubble, as a share of the picture
const HEADS = [1.95, 2.2, 1.75, 1.55]; // how high the bubbles float, by hero
const KING = 1.75; // and over a villager who plays along

/** heroes: [{ fighter, view }] for each of the four, to borrow while a scene plays. extras: the villagers. gild(): turns the trophies that have been won to gold. */
export function createTheater(element, { land, scene, effects, shots, audio, heroes, extras, gild }) {
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 260);
  camera.layers.enable(BUBBLES);
  element.innerHTML = `<i class="dark"></i><button type="button" class="skip hold" tabindex="-1" aria-label="Hold to skip"><i></i>${rings('jump')} <span>⏩</span></button>`;
  const dark = element.querySelector('.dark'), skip = element.querySelector('.skip');
  const bubbles = [...HEADS, KING].map(() => {
    const bubble = createBubble(BUBBLES);
    bubble.sprite.visible = false;
    bubble.sprite.renderOrder = 9; // before the walls of light
    return bubble;
  });
  let play = null; // { scene, begin, done, giants: views of the monsters and everyone else who is not one of the four, opened, ready: devices that let go of the button, held: device -> seconds }
  let finger = false;
  let shake = 0, cut = -1, fov = 50;

  skip.addEventListener('pointerdown', (e) => { e.preventDefault(); finger = true; });
  for (const type of ['pointerup', 'pointercancel', 'blur']) addEventListener(type, () => { finger = false; });
  skip.addEventListener('pointerleave', () => { finger = false; });
  skip.addEventListener('contextmenu', (e) => e.preventDefault()); // a long press on a tablet

  function open() {
    if (play.opened) return;
    play.opened = true;
    play.begin();
  }

  function finish() {
    open(); // also when it was skipped before
    const { done, giants } = play;
    play = null;
    finger = false;
    giants.forEach(({ actor, view }) => (actor.fighter.build ? view.dispose() : view.remove()));
    heroes.forEach(({ view }) => view.remove());
    bubbles.forEach(({ sprite }) => scene.remove(sprite));
    shots.update([], 0);
    element.hidden = true;
    delete document.body.dataset.scene;
    done();
  }

  /** The longest that anyone has held the button. Whoever still holds it from before has to let go first. */
  function holding(inputs, dt) {
    let most = 0;
    const hands = [...inputs].map(([device, state]) => [device, state.jumpHeld]);
    for (const [device, down] of [...hands, ['finger', finger]]) {
      if (!down) play.ready.add(device);
      const held = down && play.ready.has(device) ? (play.held.get(device) ?? 0) + dt : 0;
      play.held.set(device, held);
      most = Math.max(most, held);
    }
    return most / HOLD;
  }

  return {
    camera,
    get playing() { return play !== null; },
    /** Whether a villager is played by an actor, and should not be there twice. */
    plays: (f) => play !== null && f.kind === 'villager' && play.giants.some(({ actor }) => actor.fighter.person === f.hero),
    /** What the picture is about, for light and shadow. cut: right after a cut, when the light changes at once. */
    focus: { x: 0, y: 0, z: 0, cut: true },
    /** lead: the hero the story is about. begin: opens the new part of the map, always called once. done: what comes after. */
    show(name, begin, done, lead) {
      const act = {
        open, gild,
        shake: (power) => { shake = Math.max(shake, power); },
        sound: (sound) => audio.ui(sound),
        gold: (at) => effects.pay(at),
        boom: (at) => play.scene.world.events.push({ type: 'boom', ...at }),
      };
      const film = createScene(name, land, { actors: heroes.map((h) => h.fighter), act, lead });
      const giants = Object.values(film.cast).filter((a) => !heroes.some((h) => h.fighter === a.fighter)).map((actor) => ({ actor, view: createFighterView(actor.fighter, 1, scene, land) }));
      play = { scene: film, begin, done, giants, opened: false, ready: new Set(), held: new Map() };
      cut = -1;
      shake = 0;
      heroes.forEach(({ fighter, view }) => (Object.values(film.cast).some((a) => a.fighter === fighter) ? view.show() : view.remove()));
      bubbles.forEach(({ sprite }) => scene.add(sprite));
      element.hidden = false;
      document.body.dataset.scene = name;
    },
    update(inputs, dt, seconds) {
      const held = holding(inputs, dt);
      skip.style.setProperty('--held', Math.min(1, held));
      skip.classList.toggle('held', held > 0);
      const { scene: film, giants } = play;
      if (held >= 1 || film.over) return finish();

      const steps = Math.max(1, Math.ceil(dt * 60 - 0.01));
      for (let i = 0; i < steps; i++) film.step(dt / steps, extras);
      for (const event of film.world.events) {
        effects.play(event);
        audio.play(event);
        if (event.type === 'hit') shake = Math.max(shake, 0.25);
        if (event.type === 'blaze' || event.type === 'nova') shake = Math.max(shake, 0.7);
      }
      film.world.events.length = 0;

      const now = film.camera();
      this.focus = { ...now.look, cut: now.cut !== cut };
      cut = now.cut;
      shake *= Math.exp(-3.2 * dt);
      const jolt = shake * 0.16;
      camera.position.set(now.eye.x + Math.sin(seconds * 37) * jolt, now.eye.y + Math.sin(seconds * 47 + 1) * jolt, now.eye.z);
      camera.lookAt(now.look.x, now.look.y, now.look.z);
      camera.rotateZ(Math.sin(seconds * 31) * jolt * 0.12);
      fov = now.fov;

      const actors = Object.values(film.cast);
      const person = giants.find(({ actor }) => actor.fighter.person !== undefined);
      if (!person) bubbles[heroes.length].sprite.visible = false;
      for (const { actor, view } of giants) if (actor !== person?.actor) view.update(dt, seconds);
      [...heroes, ...(person ? [{ fighter: person.actor.fighter, view: person.view }] : [])].forEach(({ fighter, view }, i) => {
        const actor = actors.find((a) => a.fighter === fighter);
        const { sprite, say } = bubbles[i];
        sprite.visible = Boolean(actor?.words);
        if (!actor) return;
        view.update(dt, seconds);
        if (!actor.words) return;
        say(actor.words);
        sprite.position.set(fighter.x, fighter.y + (HEADS[i] ?? KING), fighter.z);
        const from = sprite.userData.words === actor.words && sprite.userData.last > seconds - 0.2 ? sprite.userData.grown : 0.2;
        const grown = from + (1 - from) * (1 - Math.exp(-14 * dt));
        Object.assign(sprite.userData, { words: actor.words, last: seconds, grown });
        // Equally big in every shot
        const size = grown * TALK * 2 * Math.tan((fov * Math.PI) / 360) * camera.position.distanceTo(sprite.position);
        sprite.scale.set(2.5 * size, size, 1);
      });
      shots.update(film.world.shots, seconds);
      audio.update(dt, [{ ...now.look, yaw: Math.atan2(now.eye.x - now.look.x, now.eye.z - now.look.z) }], film.world);
      const left = film.script.length - film.time;
      dark.style.opacity = Math.max(0, 1 - film.time / FADE, 1 - left / FADE);
    },
    /** Sets the picture up for a screen. */
    frame(aspect) {
      const { scene: film, giants } = play;
      for (const actor of Object.values(film.cast)) {
        const { view } = heroes.find((h) => h.fighter === actor.fighter) ?? giants.find((g) => g.actor === actor);
        if (actor.hidden) view.hide();
        else view.cull(camera, this.focus);
      }
      camera.aspect = aspect;
      // Narrow screens see as much to the sides as wide ones.
      const tall = Math.tan((fov * Math.PI) / 360) * Math.max(1, 1.5 / aspect);
      camera.fov = Math.min(100, (Math.atan(tall) * 360) / Math.PI);
      camera.updateProjectionMatrix();
    },
  };
}
