# Adventure Valley

A simple third-person splitscreen game for kids, for 1 to 4 players on one screen. This is still a test setup: one big map to explore and rock monsters to fight together.

| Hero | Bottom button | Left button | Right button |
| --- | --- | --- | --- |
| Blinx the kobold | Jump, double jump | Longsword, ends in a spin | Dash attack that stops at the first monster in the way, cuts it, and ends in a whirl of fire. Monsters around him go on burning for a moment |
| Sledge the owlin | Jump. Again in the air: fly up high and glide down. A third press folds the wings | Warhammer, ends in lightning | Purple lightning that strikes everything around him. In the air, it strikes the ground below him |
| Gimpers the goblin | Dash roll | Slingshot that aims itself, ends with three stones | Lobbed bomb |
| Muddletop the gnome | A quick, low hop, as far as a roll and a little slower | Magic balls that find their target: one, then two, then four | Magic dome that blocks all sides (hold). Held for a second, it bursts and hits everything around him. Then it is gone for a second, and loads again |

Tapping the left button runs through three attacks, and the third is the strongest. They take 1, 2 and 3 hearts for Blinx and Sledge, 1, 1 and 3 for Gimpers, and 1, 2 and 4 for Muddletop. The lightning and the bomb take 4, the blast of the dome 3, and the fire dash up to 5. The slingshot, magic and bomb go for the monster the hero is facing. Rolls and hops go where the stick points, and nothing can hurt a hero during a roll, a hop, a dash or the whirl after it.

In free play, the top button switches hero, and after the four comes the player's own character, if they have made one. Several players can play the same one: each player keeps their own colour, shown as a ring on the ground, on the name tag and on the map. Players can't hurt each other.

## Make your own character

In the hall of the castle, to the right of the king, stands a magic mirror (🎭). It is locked (🔒) until the adventure has been finished once on this device: then the king shows it to everyone. Press the left button there. Up and down pick a line, left and right change it, and the hero changes along. Everyone starts with a goblin that rolls, with a slingshot and bombs, in its natural colour and middle size. Everything else has to be unlocked by a quest (🔒, with a hint which one) and then bought once (💰). It can be tried on before that. The bottom button buys what is chosen in this line, and keeps the character once nothing is missing. The right button goes back to who was there before.

| Line | Choices |
| --- | --- |
| Creature | Kobold, owl, goblin or gnome, each with the movement of its hero, or a rock monster, which brings nothing of its own. The rock monster is unlocked by beating monsters in the lava caves |
| Movement | Double jump, flight, roll or hop, for any creature. Whoever flies without being an owl grows wings |
| Colour | As they are, or one of ten |
| Weapon | Longsword, warhammer, slingshot or magic staff, each with its three attacks |
| Special | Fire dash, lightning, bomb or magic dome |
| Size | Five, from a mouse to an elephant. It only changes the looks |

Each player number has one character, saved on that device, and starts free play as it. Clothes from the shop fit. When the adventure is played again, the mirror and the character wait until the players can switch heroes, on the island of the owls.

## Adventure and free play

The menu offers both. **Adventure** is chosen at first, until someone has finished it. An adventure that was begun shows up as **Continue adventure**, and goes on where the players were.

The four friends are blown apart, and Muddletop sets out to find the others. Nobody is carried anywhere: the players walk all of it themselves. The blue parts are the main quest: a big blue arrow, a blue beam, a blue ring around the sign of whoever has it, and the first line in the list. Everyone else with a ❗ in the open parts of the valley has quests on the side, with a smaller yellow arrow, in any order or not at all. The way leads through each part of the valley once, until the owls at the end send everyone down again for flowers and books. In every new place there are things to gather and monsters to beat, and in every chapter, some of the things lie far out at the edge of the map.

| Chapter | What happens | What opens, one after the other |
| --- | --- | --- |
| 1 | Muddletop comes down in the hills, where a calm rock monster is there to practise on. The gnomes from the top of the oak wait on the ground beside it, so nobody has to climb. In free play they are up there again | The hills and the forest, then the mushroom caverns through the hollow oak |
| 2 | Gimpers waits in the goblin village | The swamp and the castle town, then the grotto behind the waterfall, then the snow with the balloon to the snowy owls, then the ice caverns |
| 3 | Blinx waits in the kobold colony | The desert and the caverns below it, then the canyon, then the gold mine |
| 4 | Sledge waits at the foot of the volcano | The volcano, then the fire caverns |
| 5 | The hot spring leads up to the owls. They want sunflowers from the hills below, and books from the volcano. Then the castle is attacked | The main island of the owls |

When a friend is found, everyone turns into that hero and learns their moves with pictures. All players stay that hero until the next one is found: the top button only shows a 🔒. As soon as someone lands on Moonfeather Isle in chapter 5, everyone learns to switch with the top button, by being each of the four once. From then on, for the last quests and the last battle, they can be whoever they like.

**The last battle** is at the castle: one monster from every biome. Six come to the gates, each at the gate to its own land, five drop into the town, and the last one is the giant from the first day. These don't get up again.

Whoever has finished the adventure can play it again, all together or as one hero, in any order. As one hero, that one and Muddletop change places in the story, and the first player stays that hero to the end: the top button and the mirror do nothing for them. The others can be anyone.

Nineteen short films tell the story, one whenever something opens or a friend is found. In the last one, the king shows the golden trophy and the magic mirror. The heroes in them are the real ones, in the real valley, and they speak in emoji. To skip a film, **hold** the bottom button (or the skip button on the screen) for about a second until the bar is full. A tap does nothing. The scripts are in `src/scenes.js`.

Walls of light stand around the closed sections, and the round map shows them dark. The adventure is saved on the device after every quest. **Free play** has every hero, place and quest from the start. It is locked until the adventure has been finished once on this device.

## The six bosses

Once someone has finished the adventure, a tunnel is open in free play at the back of each big cavern. It leads down to a lair with a boss (💀 on the map, 🏅 once it is beaten). They never show up in the adventure. Each is stronger than the one before, and they can be fought again and again: a beaten one comes back after 40 seconds.

| Boss | Lair | Hearts | Gold for everyone |
| --- | --- | --- | --- |
| 🍄 Grandcap | The Sporelord's Hollow, below the mushrooms | 70 | 60 |
| 🐸 Croakjaw | The Croaking Deep, below the grotto | 80 | 70 |
| 🧊 Frostmaw | The Howling Icepit, below the ice | 90 | 80 |
| 💎 Shatterking | The Shatterking's Vault, below the crystals | 110 | 100 |
| 🪙 Goldmaw | The Hoard of Goldmaw, below the gold mine | 135 | 120 |
| 🌋 Cinderheart | The Heart of Cinder, the deepest place below the volcano | 170 | 160 |

Every move shows on the ground before it hurts: a red mark fills up, and when it is full, it goes off. A **slam** hits a circle in front of the boss. **Falling things** hit circles all over the room. **Rays** and the **charge** run along lanes. The **wave** runs out from the feet of the boss, and heroes jump, roll or hop over it. Blocking helps against all of them. After each move, a boss stands still for a moment: the time to hit back. Below half of its hearts it gets angry, is faster and does more, and the strong ones do some moves twice. Each hero but the first gives it 40 percent more hearts, and it gets its hearts back while nobody is there. The numbers are in `src/bosses.js`.

## Trophies

Eight plinths stand in the hall of the castle. A small golden castle is for finishing the adventure. After that, there are four more to win, one for going through all of it again as one hero: a golden statue of that hero. A big golden cup is for doing all 52 quests, which also unlocks everything there is. A golden skull with horns is for beating all six bosses. And a golden shopping bag beside the throne is for buying everything there is, from the three sellers and at the magic mirror. It does not matter which of the players bought what. Until they are won, they are of dark stone, and whoever comes close can read what is missing. They are kept on the device, for all players together.

## The map

The valley is a round of 460 metres. The town lies in the middle, and seven biomes around it. A gate of the town and a path lead to each.

- **Kingshearth**, the castle town in the middle: a round wall with seven gates and a walk on top, a market, houses, and a castle whose hall is open to everyone. Goblins, kobolds, gnomes and owls live here together. The king sits on the throne. They all stop and talk to heroes who come close, in emoji only. Rock monsters can't get in.
- **The Old Oakwood**, to the west: big oaks to walk under, and old ruins to climb. The gnomes live in **Acorn Keep**, a giant oak with two floors around it. The stairs start on the path side. It is safe there too.
- **The Glowcap Caverns**, below the forest: mushrooms as big as trees, all aglow, with monsters between them. Heroes can walk on top of them: the flat, springy caps throw them up there. Two openings lead down, and so does the hollow trunk of Acorn Keep: walk in between the glowing roots. In a cavern of its own lies **Buttoncap**, where a small tribe of gnomes lives.
- **The Murkmire**, to the northwest, between the forest and the snow: a swamp in a light mist, with bogs to wade through and mangroves. **Grubble Green**, the big goblin village, stands in the middle of it. Rock monsters can't get in there.
- **The Weeping Grotto**, below the swamp: water falls from the ceiling into ponds, between roots as thick as towers and flowers that glow. One way in is a **waterfall** to walk through, at the far edge of the swamp, and the other one an opening between mossy rocks. In a small cave behind the waterfall lies **Puddlewick**, where a few goblins live and fish. It is safe there. A long tunnel leads from the grotto to the Glowcap Caverns.
- **Frostpeak**, to the north: a snowy mountain with a frozen lake. On the way up lies **Shiverwick**, where a few goblins live in warm coats and look after the balloon.
- **The Frozen Halls**, below Frostpeak: two caverns with pillars of ice from the floor to the ceiling. There are two openings, and a long tunnel to the Crystal Hollow.
- **The Sunscorch Desert**, to the east: dunes, tables of red rock, an oasis, and a pyramid to climb step by step.
- **The Crystal Hollow**, below the desert: a cavern full of glowing crystals, with monsters of its own.
- **Emberden**, the kobold colony in the cavern next door, a safe place with a campfire. It has two small tunnels of its own to the desert, a passage to the crystals, and one to the diggings, where the kobolds keep their treasure.
- **Redspire Canyon**, to the southeast, between the desert and the volcano: red rock and clay in steps, with tall spires. A small tribe of kobolds lives in **Dusthorn**, and a few more in **Highclaw**, up on a plateau. A ramp leads up there from the path.
- **The Goldvein Diggings**, below the canyon and the volcano: a gold mine with rails, carts and monsters full of gold. One opening is in the canyon, the other one in the side of the volcano. A tunnel leads down to **Gloomdelve**, where the clan of the dark gnomes lives around its melting pot. It is safe there. Another tunnel, with rails, runs all the way to the Molten Deep.
- **Cinder Mountain**, to the south, between the canyon and the hills: a volcano. Lava throws heroes back out and costs a heart.
- **The Molten Deep**, below the crater: a big cavern with lakes of lava, some with more pouring down from the ceiling, and a small one next door. Three openings lead in, from the town side, the far side and the canyon side.
- **The Tumbledown Hills**, to the southwest: round green hills, with **Windmill Farm** between them, where a few goblins live. Rock monsters can't get in there either.
- **Moonfeather Isle**, a floating island high over the hills, where most of the owls live. Step into the **hot spring** (♨️) at the edge of the volcano, and it throws heroes all the way up.
- **Snowfeather Isle**, a smaller one high over Frostpeak, for the snowy owls. The **balloon** (🎈) of the goblins in Shiverwick goes there: climb in with the left button. It waits a moment so that others can climb in, holds all four, and comes back when someone waits at its landing place. To get down from an island, jump off the edge (falling does not hurt).

Heroes can stand on the roofs of the goblin huts, the kobold burrows and the owl houses. A double jump is enough for a goblin roof. The big **drums** beside the huts and owl houses throw anyone up there, also those who roll or hop instead of jumping. The one beside the castle reaches its roof, and the one beside Acorn Keep the lower floor of the oak. The one beside the **windmill** throws them higher, onto its roof. Steps lead up to the rim of the **well**, and heroes can stand in its water. There the bottom button is a jump for everyone.

The round map shows every player as the face of their creature, in a ring of the player's colour with a tip that points where they look, and also the hot spring, the balloon, and the tunnels and caverns through the hills.

A hero who runs out of hearts gets up again right there, or just as far away as it takes to be out of the monsters' sight, mostly within 7 metres. That goes for the adventure, the caves, the islands, the battle for the castle and the bosses: heroes stay in the lair. Nothing can hurt them for the first 3 seconds.

## Quests, gold and the shop

46 villagers have a ❗ over their head. Some of them have two quests, one after the other, which makes 52, four for each part of the valley. The ❗ has a yellow rim, or a green one if that quest was done before on this device, in free play or in any adventure. Whoever has two quests asks for one that was never done first, so their rim turns green once both are done. While a quest leads to a part of the valley that is still closed in the adventure, it has to wait. In the adventure, the main quest is always blue. For 8 seconds after someone takes it or turns it in, nobody offers a new quest on the side, so a second press of the button doesn't take one by accident. Walk up and press the left button to take their quest. There are two kinds: beat 1 to 3 rock monsters in one place, or gather 2 to 4 things that lie around there, by walking into them.

| Where | Who asks | Quest | Gold for each | Unlocks |
| --- | --- | --- | --- | --- |
| Hills | Goblin at the farm | Apples 🍎 | 5 | 🤠 |
|  | Goblin at the farm | Honey 🍯 | 6 | yellow |
|  | Owl | Sunflowers 🌻 | 5 | owl |
|  | Gnome in the town | Apples 🍎 | 5 | 🎀, 🐰 |
| Forest | Goblin in the town | Monsters | 10 | 🍂 |
|  | Gnome | Mushrooms 🍄, one far out | 5 | smallest size |
|  | Gnome | Monsters | 10 | magic staff, 👓 |
|  | Kobold in the town | Butterflies 🦋, one far out | 7 | 🎉, pink |
| Mushroom caverns | Gnome in the caverns | Monsters | 13 | magic dome, 🧙 |
|  | Gnome in the caverns | Snails 🐌 | 8 | gnome |
|  | Gnome in the town | Mushrooms 🍄 | 5 | 🍳 |
|  | Gnome | Butterflies 🦋 | 7 | 💕, 😍 |
| Swamp | Goblin | Frogs 🐸 | 6 | green |
|  | Goblin | Monsters | 12 | big size |
|  | Goblin | Water lilies 🪷, one far out | 7 | 🌸 |
|  | Goblin | Monsters | 12 | 🎃 |
| Grotto | Goblin in the grotto | Monsters | 14 | frog hood 🐸 |
|  | Goblin in the grotto | Pearls 🦪 | 9 | 📿 |
|  | Goblin in the grotto | Shells 🐚 | 8 | 🤿 |
|  | Goblin in the grotto | Monsters | 14 | 🫧 |
| Snow | Goblin in the snow | Herbs 🌿, one far out | 7 | small size, 🧣 |
|  | Goblin in the snow | Monsters | 15 | 🪓 |
|  | Snowy owl | Fallen stars ⭐, one far out | 9 | ✨, 🤩 |
|  | Goblin in the town | Monsters | 15 | 🎅 |
| Ice caverns | Goblin in the snow | Monsters | 19 | biggest size |
|  | Snowy owl | Frozen eggs 🥚 | 11 | white, ❄️ |
|  | Owl in the town | Fish 🐟 | 10 | blue, 👔 |
|  | Goblin in the town | Monsters | 19 | teal, 🔔 |
| Desert | Kobold | Monsters | 17 | kobold, orange |
|  | Kobold | Flowers 🌺, one far out | 8 | 🌼 |
|  | Kobold in the town | Old jars 🏺, one far out | 9 | 🏴‍☠️ |
|  | The king | Monsters | 17 | 👑 |
| Crystal cavern | Kobold | Monsters | 20 | sword |
|  | Kobold | Lost rings 💍 | 9 | purple |
|  | Kobold | Fire lizards 🦎 | 12 | ⚡ |
|  | Kobold | Lost keys 🔑 | 13 | 🧐 |
| Canyon | Kobold in the canyon | Monsters | 21 | red |
|  | Kobold in the canyon | Cactuses 🌵, one far out | 9 | 🌺 |
|  | Kobold on the plateau | Feathers 🪶 | 10 | 🏅 |
|  | Kobold on the plateau | Old jars 🏺 | 9 | 🕶️ |
| Gold mine | Dark gnome | Monsters | 23 | ⛑️ |
|  | Dark gnome | Nuggets 🪙 | 12 | trail of coins 🪙 |
|  | Dark gnome | Lost lanterns 🏮 | 11 | 🥽 |
|  | Dark gnome | Monsters | 23 | ⛓️ |
| Volcano | Goblin | Monsters | 25 | fire dash, 🔥 |
|  | Kobold in the town | Fire stones 🔥, one far out | 11 | 🎵 |
|  | Owl | Lost books 📘, one far out | 10 | lightning |
|  | Kobold | Monsters | 25 | hammer |
| Fire caverns | The king | Monsters | 27 | black |
|  | Kobold in the town | Lost keys 🔑 | 13 | 🦜 |
|  | Owl in the town | Fire lizards 🦎 | 12 | 🌈 |
|  | Dark gnome | Monsters | 27 | 🎩 |

Everyone works on the same quests. A yellow arrow by each hero and a beam of light show the way to the closest goal, around cliffs and lava, through the caves, up the stairs of the oak, or to the hot spring or the balloon if need be, and for the main quest, the map shows the monsters and things. Of the quests on the side, it only shows those that are done, with a 💰 where the pay waits. The arrow stays with the quest a hero took up or gathered for last, until it is paid. One talk is enough to find everything. When it is done, the arrow leads back to the villager. Press the left button there, and every player gets the full pay. Each player has a purse of their own, so what one buys costs the others nothing. The purses of all four fill up, also of those who are not playing right now, so whoever joins later is not behind.

Three sellers in the town have a stall each. The goblin with the top hat (🎩) sells hats, the gnome (👓) glasses and things for the neck, and the owl (✨) trails that heroes leave behind when they walk. Nothing is for sale at first: each item has a 🔒 until the quest that belongs to it is done, and the panel shows which one that is: who asks, where, and for what. The list of quests on the screen shows what each one unlocks. Unlocking counts for all players on the device, but everyone pays for themselves. Press the left button, choose with left and right, and press the bottom button to buy, put on or take off. The right button leaves. The others can play on meanwhile. Gold and clothes belong to the player number, fit every hero, and stay saved in the browser on that device.

## Rock monsters

Rock monsters are bigger and slower than the heroes. They chase anyone close by, raise both fists (the glow flares) and slam. Muddletop's dome blocks the slam, which dazes them. So do Sledge's lightning and the blast of the dome, for a second. Raising the dome also makes the closest monster go for Muddletop, for as long as the dome is held and 4 seconds more. A mark over its head shows who drew it. A monster hit from far away also comes after whoever did it. Those in the forest have 6 hearts, in the mushroom caverns and the swamp 7, in the grotto and the snow 8, in the desert 9, in the ice and crystal caverns 10, in the canyon 11, at the volcano and in the gold mine 12, and in the fire caverns 13. Then they fall into a heap for a minute, and longer if a hero is standing close by.

## Controls

On a touch screen, one player can play without a controller: tap the menu, and the controls are there. The stick is on the left, and comes to the thumb wherever it goes down. At the bottom right are the three buttons, in the places they have on a controller, each with a sign of what it does right now. The next hero is at the top right, and the menu at the top left. In the shop and at the mirror, tap the things themselves. Whoever presses a button on a controller or keyboard takes over from the fingers, and a tap on the screen goes on for a controller that is lost. On Android, the game fills the screen and turns it sideways by itself.

The game shows buttons as four rings, with the one to press lit up, because their place is the same on every controller and their letters are not.

| Control | Controller | Keyboard 1 | Keyboard 2 |
| --- | --- | --- | --- |
| Join | Bottom button | Space | Enter |
| Move and turn | Left stick or D-pad | WASD | Arrows |
| Jump, roll or hop | Bottom button | Space | Enter |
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

It keeps itself up to date. Every start loads the newest version, and so does coming back to a game that was still open in the background. On the menu, that happens at once. In the middle of a game, it waits until the players are back on the menu, unless they were away for 10 minutes or more. Then the adventure goes on from the last finished quest, as after closing the game.

## Run it

There is no build step. `npm start`, then open http://localhost:8080. Add `?debug` to the address to see each player's stick, position and state. `npm test` runs the rule tests.

The game lowers its sharpness by itself when a device can't keep up.

## Where things are

- `src/sim.js`: the rules. Speeds are in `TUNING`; each hero's A and B moves in `MOVES`; hearts, reach and timing are in `STATS`, and the swings in `COMBOS`.
- `src/atlas.js`: how big the map is, and where each place lies on it. No drawing.
- `src/land.js`: the shape of the map, and where everything stands. `src/town.js`: the castle town. No drawing.
- `src/caves.js`: the tunnels and caverns below: where they run, how high they are, and the way through them. No drawing.
- `src/island.js`: the two islands of the owls: their shape, what stands on them, and the paths of the hot spring and the balloon. `src/rides.js`: who rides them and when they leave. No drawing.
- `src/input.js`: controllers and keyboard. `src/touch.js`: the controls on a touch screen.
- `src/heroes.js`: the four heroes. `src/sculpt.js` melts simple shapes into one smooth body with bones; `src/gear.js` has what they carry and the glow around it.
- `src/poses.js`, `src/rig.js`: how the heroes stand, run and fight, and what moves them there.
- `src/bodies.bin`: the finished bodies, so the game starts fast. After a change to `heroes.js` or `sculpt.js`, run `npm run bake`. A test fails if you forget. `src/bodies.js` reads the file.
- `src/rockmonster.js`, `src/villagers.js`: monsters and villagers. The goblins, kobolds, gnomes and owls are simpler, dyed versions of the heroes' bodies.
- `src/environment.js`, `src/props.js`, `src/effects.js`: the ground, trees, houses, light, weather, dust and sparks.
- `src/underground.js`: draws the caves and the light in them. `src/dwellings.js`: goblin huts, kobold burrows, the gnomes' oak, crystals and cave openings. `src/masonry.js`: the castle, its wall and the town houses. `src/wilds.js`: cactuses, palms, the pyramid, ice and giant mushrooms. `src/mire.js`: mangroves, bogs, the rock spires and the hot spring. `src/goldmine.js`: the mine and the houses of the dark gnomes. `src/owlery.js`: the floating rock and the owl houses. `src/skyride.js`: the water of the hot spring, the balloon and the clouds.
- `src/minimap.js`: the small round map.
- `src/pickups.js`: the things to gather.
- `src/shots.js`: stones, magic balls and bombs in flight.
- `src/quests.js`: what the villagers ask for, the pay, and where to go next. No drawing.
- `src/bosses.js`: the six bosses and their moves. No drawing. `src/omens.js` draws the marks on the ground.
- `src/campaign.js`: the chapters of the adventure, the lessons and the saved progress. `src/zones.js`: the sections of the map and the walls around closed ones. Neither draws anything. `src/veil.js` draws the walls.
- `src/trail.js`: finds the way on foot for the arrow. No drawing.
- `src/guide.js`: the arrows, the beams and the signs over villagers.
- `src/builds.js`: what a player's own character can be made of, and the saved ones. No drawing. `src/builder.js`: the panel at the mirror. `src/own.js` puts the character together from the parts of the four heroes, and fits the poses of a weapon to another body. `src/rockbody.js` is the rock monster for players.
- `src/signs.js` and `vendor/twemoji.woff2`: the emoji. They come with the game, as a font, because some are blank on some devices (a feather on Windows 10, for one). `test/signs.test.js` checks that the font has every emoji that is used. `src/signs.woff2` has the game's own signs in place of some of them, such as the canyon, and `tools/signs.py` draws those. The faces of the creatures are pictures, in `pictures/`.
- `src/unlocks.js`: what the quests have unlocked, and the hints. Which quest unlocks what is in the list in `src/quests.js`.
- `src/trophies.js`: which trophies have been won. No drawing. `src/trophyhall.js` draws them.
- `src/shop.js`, `src/cosmetics.js`, `src/wallet.js`: the shop panel, the things in it with their prices, and the saved gold.
- `src/sounds.js`: how every sound is made. There are no sound files. `src/audio.js` plays them, and makes up the music.
- `src/kit.js`, `src/noise.js`: the shapes and patterns that all models are built from. The only image files are the app icons and `pictures/`, which are shots from the game (`hat.webp` is Muddletop's hat alone). `bodies.bin` is made by the code.
- `src/surface.js`: what things are made of: feathers, scales, fur, cloth, stone, bark, grass and so on, as patterns that are worked out when the game starts. `src/post.js`: the glow and the light of the finished picture. Both follow the look of the Dungeon game.
- `tools/studio.html`: for looking at models and places without playing. Not part of the game.
- `src/menu.js`: the title, the pause menu and the controls. `src/buttons.js`: the pictures of the buttons.
- `src/scene.js`: puts the drawn world together. `src/chase.js` is the camera behind each hero. It stays out of walls and rock.
- `src/splash.js`: the Dexwire Games loading screen, with Muddletop's hat. It stays until the valley is drawn, and for about two seconds at least. What it looks like is in `index.html` and `style.css`.
- `src/main.js`: joining, splitscreen and the game loop.
- `src/update.js`: looks for a newer version when the game is reopened.
- `sw.js`: offline play. Add new files to its list.
- `vendor/`: three.js 0.188.0, and the emoji font [Twemoji](https://github.com/jdecked/twemoji) (graphics CC-BY 4.0) from the npm package `twemoji-colr-font` 15.0.3. Both unmodified.
