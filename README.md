# Adventure Valley

A simple third-person splitscreen game for kids, for 1 to 4 players on one screen. This is still a test setup: one big map to explore and rock monsters to fight together.

| Hero | Bottom button | Left button | Right button |
| --- | --- | --- | --- |
| Blinx the kobold | Jump, double jump | Longsword, ends in a spin | Dash attack that cuts everything on the way and ends in a whirl of fire. Monsters around him go on burning for a moment |
| Sledge the owlin | Jump. Again in the air: fly up high and glide down. A third press folds the wings | Warhammer, ends in lightning | Purple lightning that strikes everything around him. In the air, it strikes the ground below him |
| Rang the goblin | Dash roll | Slingshot that aims itself, ends with three stones | Lobbed bomb |
| Muddletop the gnome | Dash roll | Magic balls that find their target, ends with four | Magic dome that blocks all sides (hold). Held for a second, it bursts and hits everything around him, and loads again |

Tapping the left button runs through three attacks, and the third does double damage: two hearts instead of one. So does every move on the right button. The slingshot, magic and bomb go for the monster the hero is facing. Rolls go where the stick points, and nothing can hurt a hero during a roll, a dash or the whirl after it.

The top button switches hero. Several players can play the same one: each player keeps their own colour, shown as a ring on the ground, on the name tag and on the map. Players can't hurt each other.

## Adventure and free play

The menu offers both. **Adventure** is chosen at first, until someone has finished it. Everyone plays the hero of the chapter, learns their moves with pictures, and then does one gathering and one combat quest. That opens the next part of the valley.

| Chapter | Hero | Opens |
| --- | --- | --- |
| 1 | Muddletop | The field, where a calm rock monster is there to practise on, and the forest |
| 2 | Rang | The goblin village and the snow |
| 3 | Blinx | The caves: the kobold colony and the crystals |
| 4 | Sledge | The volcano |
| 5 | Any | The way up to the owls' island. Getting there ends the adventure |

Six short films tell the story: the opening, one at the start of each hero's chapter, and the ending. The heroes in them are the real ones, in the real valley, and they speak in emoji. To skip a film, **hold** the bottom button (or the skip button on the screen) for about a second until the bar is full. A tap does nothing. The scripts are in `src/scenes.js`.

Walls of light stand around the closed sections, and the round map shows them dark. The adventure is saved on the device after every quest. **Free play** has every hero, place and quest from the start.

## The map

- **Grubble Green**, the goblin village in the middle. The goblins stop and talk to heroes who come close, in emoji only. Rock monsters can't get in.
- **The Old Oakwood**, to the west: big oaks to walk under, and old ruins to climb. The gnomes live in **Acorn Keep**, a giant oak with two floors around it. The stairs start on the path side. It is safe there too.
- **Frostpeak**, to the north: a snowy mountain with a frozen lake.
- **Cinder Mountain**, to the east: a volcano. Lava throws heroes back out and costs a heart.
- **The Crystal Hollow**, underground: a cavern full of glowing crystals, with monsters of its own. One tunnel leads there from Frostpeak and one from Cinder Mountain, so it is also a way from one to the other.
- **Emberden**, the kobold colony in the cavern next door, a safe place with a campfire. It has two small tunnels of its own to the meadow, and a passage straight to the crystals.
- **Moonfeather Isle**, a floating island high over the open field in the south, where the owls live. There are two ways up: walk into the **whirlwind** in the field, or climb into the **balloon** in the goblin village with the left button. The balloon waits a moment so that others can climb in, holds all four, and comes back when someone waits at its landing place. To get down, jump off the edge (falling does not hurt) or take the balloon.

Heroes can stand on the roofs of the goblin huts, the kobold burrows and the owl houses. A double jump is enough for a goblin roof. The big **drums** beside the huts and owl houses throw anyone up there, also those who roll instead of jumping. The one beside the **windmill** throws them higher, onto its roof. Steps lead up to the rim of the **well**, and heroes can stand in its water. There the bottom button is a jump for everyone.

The round map shows the whirlwind, the balloon, and the tunnels and caverns through the hills.

A hero who runs out of hearts wakes up at the closest campfire.

## Quests, gold and the shop

Twelve villagers have a ❗ over their head. Walk up and press the left button to take their quest. There are two kinds: beat 1 to 3 rock monsters in one place, or gather 2 to 4 things that lie around there, by walking into them.

| Who | Quest | Gold for each |
| --- | --- | --- |
| Goblins, in the village | Monsters in the forest, the snow and at the volcano | 10, 15, 25 |
| Kobolds, in the colony | Monsters in the crystal cavern | 20 |
| | Fire stones from the volcano 🔥 | 11 |
| | Lost rings in the crystal cavern 💍 | 9 |
| Gnomes, at the oak | Mushrooms in the forest 🍄 | 5 |
| | Herbs from the snow 🌿 | 7 |
| | Monsters in the forest | 10 |
| Owls, on the island. They only ask for things | Sunflowers from the open field 🌻 | 5 |
| | Fallen stars in the snow ⭐ | 9 |
| | Lost books at the volcano 📘 | 10 |

Everyone works on the same quests. A golden arrow by each hero and a beam of light show the way to the closest goal, around cliffs and lava, through the caves, up the stairs of the oak, or to the whirlwind or balloon if need be, and the map shows the monsters and things. The arrow stays with the quest a hero took up or gathered for last, until it is paid. One talk is enough to find everything. When it is done, the arrow leads back to the villager. Press the left button there, and every player gets the full pay.

The tailor by the purple and yellow stall (🛍️) sells hats, glasses, neckwear and trails. Press the left button, choose with left and right, and press the bottom button to buy, put on or take off. The right button leaves. The others can play on meanwhile. Gold and clothes belong to the player number, fit every hero, and stay saved in the browser on that device.

## Rock monsters

Rock monsters are bigger and slower than the heroes. They chase anyone close by, raise both fists (the glow flares) and slam. Muddletop's dome blocks the slam, which dazes them. So do Sledge's lightning and the blast of the dome, for a second. Raising the dome also makes the closest monster go for Muddletop, for as long as the dome is held and 4 seconds more. A mark over its head shows who drew it. A monster hit from far away also comes after whoever did it. Those in the forest have 6 hearts, in the snow 8, in the crystal cavern 10, and at the volcano 12. Then they fall into a heap for a minute, and longer if a hero is standing close by.

## Controls

The game shows buttons as four rings, with the one to press lit up, because their place is the same on every controller and their letters are not.

| Control | Controller | Keyboard 1 | Keyboard 2 |
| --- | --- | --- | --- |
| Join | Bottom button | Space | Enter |
| Move and turn | Left stick or D-pad | WASD | Arrows |
| Jump or roll | Bottom button | Space | Enter |
| Attack, talk, shop | Left button | F | . |
| Special move, back | Right button | G | / |
| Next hero | Top button | E | , |
| Menu | Start | Escape | Backspace |
| Sound on or off | | M | M |

Start pauses the game for everyone. Whoever pressed it can keep playing, leave the game (the others play on), or go to the menu. The menu has the controls in pictures, and quits after asking. A browser tab can't close itself, so there it says goodbye. The installed app closes if the browser allows it.

Pushing the stick sideways turns the character and the camera. Pulling it down walks backwards without turning around. Blocking only works against hits from the front, except for Muddletop's dome.

Some browsers keep the sound off until someone clicks or presses a key once. The 🔇 button in the corner turns yellow when that is needed.

## Install it

The game is an app for the home screen or desktop, and plays offline after the first visit. Chrome and Edge show an Install button on the menu. On an iPad or iPhone, use Share and then Add to Home Screen.

## Run it

There is no build step. `npm start`, then open http://localhost:8080. Add `?debug` to the address to see each player's stick, position and state. `npm test` runs the rule tests.

The game lowers its sharpness by itself when a device can't keep up.

## Where things are

- `src/sim.js`: the rules. Speeds are in `TUNING`; each hero's A and B moves in `MOVES`; hearts, reach and timing are in `STATS`, and the swings in `COMBOS`.
- `src/land.js`: the shape of the map, and where everything stands. No drawing.
- `src/caves.js`: the tunnels and caverns below: where they run, how high they are, and the way through them. No drawing.
- `src/island.js`: the owls' island: its shape, what stands on it, and the paths of the whirlwind and the balloon. `src/rides.js`: who rides them and when they leave. No drawing.
- `src/input.js`: controllers and keyboard.
- `src/heroes.js`: the four heroes. `src/sculpt.js` melts simple shapes into one smooth body with bones; `src/gear.js` has what they carry and the glow around it.
- `src/poses.js`, `src/rig.js`: how the heroes stand, run and fight, and what moves them there.
- `src/bodies.bin`: the finished bodies, so the game starts fast. After a change to `heroes.js` or `sculpt.js`, run `npm run bake`. A test fails if you forget. `src/bodies.js` reads the file.
- `src/rockmonster.js`, `src/villagers.js`: monsters and villagers. The goblins, kobolds, gnomes and owls are simpler, dyed versions of the heroes' bodies.
- `src/environment.js`, `src/props.js`, `src/effects.js`: the ground, trees, houses, light, weather, dust and sparks.
- `src/underground.js`: draws the caves and the light in them. `src/dwellings.js`: goblin huts, kobold burrows, the gnomes' oak, crystals and cave openings. `src/owlery.js`: the floating rock and the owl houses. `src/skyride.js`: the whirlwind, the balloon and the clouds.
- `src/minimap.js`: the small round map.
- `src/pickups.js`: the things to gather.
- `src/shots.js`: stones, magic balls and bombs in flight.
- `src/quests.js`: what the villagers ask for, the pay, and where to go next. No drawing.
- `src/campaign.js`: the chapters of the adventure, the lessons and the saved progress. `src/zones.js`: the sections of the map and the walls around closed ones. Neither draws anything. `src/veil.js` draws the walls.
- `src/trail.js`: finds the way on foot for the arrow. No drawing.
- `src/guide.js`: the arrow, the beam and the signs over villagers.
- `src/shop.js`, `src/cosmetics.js`, `src/wallet.js`: the shop panel, the things in it with their prices, and the saved gold.
- `src/sounds.js`: how every sound is made. There are no sound files. `src/audio.js` plays them, and makes up the music.
- `src/kit.js`, `src/noise.js`: the shapes and patterns that all models are built from. The only image files are the app icons and `pictures/`, which are shots from the game. `bodies.bin` is made by the code.
- `src/menu.js`: the title, the pause menu and the controls. `src/buttons.js`: the pictures of the buttons.
- `src/scene.js`: puts the drawn world together, plus the cameras.
- `src/main.js`: joining, splitscreen and the game loop.
- `sw.js`: offline play. Add new files to its list.
- `vendor/`: three.js 0.188.0, unmodified.
