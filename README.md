# Bonk Buddies

A simple third-person splitscreen game for kids, for 1 to 4 players on one screen. This is still a test setup: one big map to explore and rock monsters to fight together.

| Hero | A | X | B |
| --- | --- | --- | --- |
| Blinx the kobold | Jump, double jump | Longsword, ends in a spin | Dash attack that cuts everything on the way |
| Sledge the owlin | Jump. Again in the air: fly up high and glide down. A third press folds the wings | Warhammer, ends in lightning | Block (hold) |
| Rang the goblin | Dash roll | Slingshot that aims itself, ends with three stones | Lobbed bomb |
| Muddletop the gnome | Dash roll | Magic balls that find their target, ends with four | Magic dome that blocks all sides (hold) |

Tapping X runs through three attacks, and the third is the strongest. The slingshot, magic and bomb go for the monster the hero is facing. Rolls go where the stick points, and nothing can hurt a hero during a roll or dash.

Y switches hero. Several players can play the same one: each player keeps their own colour, shown as a ring on the ground, on the name tag and on the map. Players can't hurt each other.

## The map

- **Pebblebrook**, the village in the middle. Its people stop and talk to heroes who come close, in emoji only. Rock monsters can't get in.
- **The Old Oakwood**, to the west: big oaks to walk under, and old ruins to climb.
- **Frostpeak**, to the north: a snowy mountain with a frozen lake.
- **Cinder Mountain**, to the east: a volcano. Lava throws heroes back out and costs a heart.

A hero who runs out of hearts wakes up at the closest campfire.

## Rock monsters

Rock monsters are bigger and slower than the heroes. They chase anyone close by, raise both fists (the glow flares) and slam. Sledge and Muddletop can block the slam, which dazes them. Raising a block also makes the closest monster go for the blocker, for as long as the block is held and 4 seconds more. A mark over its head shows who drew it. A monster hit from far away also comes after whoever did it. Those in the forest have 6 hearts, in the snow 8, and at the volcano 10. Then they fall into a heap for a minute, and longer if a hero is standing close by.

## Controls

| Control | Controller | Keyboard 1 | Keyboard 2 |
| --- | --- | --- | --- |
| Join | A | Space | Enter |
| Move and turn | Left stick or D-pad | WASD | Arrows |
| Jump or roll | A | Space | Enter |
| Attack | X | F | . |
| Special move | B | G | / |
| Next hero | Y | E | , |

Pushing the stick sideways turns the character and the camera. Pulling it down walks backwards without turning around. Blocking only works against hits from the front, except for Muddletop's dome.

## Run it

There is no build step. `npm start`, then open http://localhost:8080. Add `?debug` to the address to see each player's stick, position and state. `npm test` runs the rule tests.

The game lowers its sharpness by itself when a device can't keep up.

## Where things are

- `src/sim.js`: the rules. Speeds are in `TUNING`; each hero's A and B moves in `MOVES`; hearts, reach and timing are in `STATS`, and the swings in `COMBOS`.
- `src/land.js`: the shape of the map, and where everything stands. No drawing.
- `src/input.js`: controllers and keyboard.
- `src/heroes.js`, `src/rockmonster.js`, `src/villagers.js`: the character models and how they move.
- `src/environment.js`, `src/props.js`, `src/effects.js`: the ground, trees, houses, light, weather, dust and sparks.
- `src/minimap.js`: the small round map.
- `src/shots.js`: stones, magic balls and bombs in flight.
- `src/kit.js`, `src/noise.js`: the shapes and patterns that all models are built from. There are no model or image files.
- `src/scene.js`: puts the drawn world together, plus the cameras.
- `src/main.js`: joining, splitscreen and the game loop.
- `sw.js`: offline play. Add new files to its list.
- `vendor/`: three.js 0.188.0, unmodified.
