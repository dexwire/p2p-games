# Bonk Buddies

A simple third-person splitscreen game for kids, for 1 to 4 players on one screen. This is the basic test setup: one arena, two practice dummies and one "bonker" that swings back so blocking can be tried.

| Control | Controller | Keyboard 1 | Keyboard 2 |
| --- | --- | --- | --- |
| Join | A | Space | Enter |
| Move and turn | Left stick or D-pad | WASD | Arrows |
| Jump | A | Space | Enter |
| Attack | X | F | . |
| Block (hold) | B | G | / |

Pushing the stick sideways turns the character and the camera. Pulling it down walks backwards without turning around. Blocking only works against hits from the front.

## Run it

There is no build step. `npm start`, then open http://localhost:8080. Add `?debug` to the address to see each player's stick, position and state. `npm test` runs the rule tests.

## Where things are

- `src/sim.js`: the rules. Speeds, jump height and hearts are in `TUNING` at the top.
- `src/input.js`: controllers and keyboard.
- `src/scene.js`: the arena, characters and cameras.
- `src/main.js`: joining, splitscreen and the game loop.
- `sw.js`: offline play. Add new files to its list.
- `vendor/`: three.js 0.188.0, unmodified.
