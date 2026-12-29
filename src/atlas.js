// Where the big places of the map are. Everything else is laid out around them. No drawing.

export const SIZE = 512; // the height map covers this many metres, one sample per metre
export const RADIUS = 232; // how far out heroes can go
export const RIM = 224; // where the cliffs around the valley begin
export const TOWN_FLAT = 42; // level ground for the castle town in the middle
export const VILLAGE_FLAT = 27; // for the goblins in the swamp, and for the farm in the hills
export const CAMP_FLAT = 12; // and for the small tribes in the snow and in the canyon

export const PLACES = {
  town: { x: 0, z: 0, name: 'Kingshearth' },
  farm: { x: -99, z: 59, name: 'Windmill Farm' },
  hills: { x: -127, z: 76, name: 'The Tumbledown Hills' },
  forest: { x: -140, z: -48, name: 'The Old Oakwood' },
  swamp: { x: -51, z: -141, name: 'The Murkmire' },
  village: { x: -48, z: -128, name: 'Grubble Green' }, // the goblins
  snow: { x: 80.6, z: -124.1, name: 'Frostpeak' },
  snowcamp: { x: 50, z: -82, name: 'Shiverwick' }, // goblins with warm coats
  desert: { x: 148.4, z: 0, name: 'The Sunscorch Desert' },
  canyon: { x: 94, z: 117, name: 'Redspire Canyon' },
  redcamp: { x: 118, z: 126, name: 'Dusthorn' }, // kobolds
  redtop: { x: 85, z: 62, name: 'Highclaw' }, // more of them, up on a plateau
  volcano: { x: -25.7, z: 145.8, name: 'Cinder Mountain' },
  // Below the ground
  crystal: { x: 129.3, z: -35.7, name: 'The Crystal Hollow' },
  colony: { x: 155.1, z: 16.6, name: 'Emberden' },
  shrooms: { x: -146.7, z: -53.2, name: 'The Glowcap Caverns' },
  hollow: { x: -181.9, z: -19.3, name: 'Buttoncap' }, // gnomes
  icecave: { x: 91.8, z: -112.1, name: 'The Frozen Halls' },
  magma: { x: -25.7, z: 145.8, name: 'The Molten Deep' },
  goldmine: { x: 77, z: 186, name: 'The Goldvein Diggings' },
  delve: { x: 112, z: 172, name: 'Gloomdelve' }, // the dark gnomes
  grotto: { x: -84, z: -158, name: 'The Weeping Grotto' },
  den: { x: -44, z: -188, name: 'Puddlewick' }, // goblins who fish
  // Deeper still, where the bosses sleep once the adventure is over
  shroomlair: { x: -178, z: -95, name: 'The Sporelord\'s Hollow' },
  grottolair: { x: -135, z: -150, name: 'The Croaking Deep' },
  icelair: { x: 128, z: -150, name: 'The Howling Icepit' },
  crystallair: { x: 172, z: -75, name: 'The Shatterking\'s Vault' },
  goldlair: { x: 40, z: 142, name: 'The Hoard of Goldmaw' },
  firelair: { x: -82, z: 168, name: 'The Heart of Cinder' },
  treehouse: { x: -132, z: -90, name: 'Acorn Keep' }, // the gnomes' oak
  // In the air
  sky: { x: -149, z: 96, name: 'Moonfeather Isle' },
  snowsky: { x: 80, z: -122, name: 'Snowfeather Isle' },
};

/** Around the town, the land is cut like a cake: [name, from, to], in degrees from east over south. */
export const SLICES = [['desert', -28, 28], ['canyon', 28, 74], ['volcano', 74, 126], ['hills', 126, 172], ['forest', 172, 226], ['swamp', 226, 274], ['snow', 274, 332]];
