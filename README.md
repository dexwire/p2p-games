# Bonk Buddies

A simple third-person splitscreen game for kids, for 1 to 4 players on one screen. This is still a test setup: one big map to explore and rock monsters to fight together.

| Player | Hero | Weapon | Block |
| --- | --- | --- | --- |
| 1 | Blinx the kobold | Two-handed longsword | With the sword |
| 2 | Sledge the owlin | Warhammer | With the hammer |
| 3 | Rang the goblin | Club | Shield |
| 4 | Muddletop the gnome | Staff | A magic dome that covers all sides |

Players can't hurt each other. Y switches to the next hero that nobody else is playing, so with four players there is nothing to switch to.

Tapping attack runs through three swings. The third is a finisher that hits harder: Blinx spins, Sledge calls down lightning, Rang leaps and smashes, and Muddletop fires a blast.

## The map

- **Pebblebrook**, the village in the middle. Its people stop and talk to heroes who come close. Rock monsters can't get in.
- **The Old Oakwood**, to the west: big oaks to walk under, and old ruins to climb.
- **Frostpeak**, to the north: a snowy mountain with a frozen lake.
- **Cinder Mountain**, to the east: a volcano. Lava throws heroes back out and costs a heart.

A hero who runs out of hearts wakes up at the closest campfire.

## Rock monsters

Rock monsters are bigger and slower than the heroes. They chase anyone close by, raise both fists (the glow flares) and slam. Blocking the slam from the front dazes them. Raising a block also makes the closest monster go for the blocker, for as long as the block is held and 4 seconds more. A mark over its head shows whose block drew it. Those in the forest have 6 hearts, in the snow 8, and at the volcano 10. Then they fall into a heap for a minute, and longer if a hero is standing close by.

## Controls

| Control | Controller | Keyboard 1 | Keyboard 2 |
| --- | --- | --- | --- |
| Join | A | Space | Enter |
| Move and turn | Left stick or D-pad | WASD | Arrows |
| Jump (again in the air for a double jump) | A | Space | Enter |
| Attack | X | F | . |
| Block (hold) | B | G | / |
| Next hero | Y | E | , |

Pushing the stick sideways turns the character and the camera. Pulling it down walks backwards without turning around. Blocking only works against hits from the front, except for Muddletop's dome.

## Run it

There is no build step. `npm start`, then open http://localhost:8080. Add `?debug` to the address to see each player's stick, position and state. `npm test` runs the rule tests.

The game lowers its sharpness by itself when a device can't keep up.

## Where things are

- `src/sim.js`: the rules. Speeds and jump height are in `TUNING`; hearts, reach and timing are in `STATS`, and the swings in `COMBOS`.
- `src/land.js`: the shape of the map, and where everything stands. No drawing.
- `src/input.js`: controllers and keyboard.
- `src/heroes.js`, `src/rockmonster.js`, `src/villagers.js`: the character models and how they move.
- `src/environment.js`, `src/props.js`, `src/effects.js`: the ground, trees, houses, light, weather, dust and sparks.
- `src/minimap.js`: the small round map.
- `src/kit.js`, `src/noise.js`: the shapes and patterns that all models are built from. There are no model or image files.
- `src/scene.js`: puts the drawn world together, plus the cameras.
- `src/main.js`: joining, splitscreen and the game loop.
- `sw.js`: offline play. Add new files to its list.
- `vendor/`: three.js 0.188.0, unmodified.
