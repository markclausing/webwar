// Landscapes: the colours, trees, water and decoration of a map. Pure data, so more can be added later.
// A landscape changes how a map looks, not how it plays: the frozen lake is too thin to walk on.
export const LANDSCAPES = {
  zomer: {
    name: 'Zomer', icon: '☀️',
    ground: {
      grass: [0x74c043, 0x5aab36, 0x9fcf4b], forest: 0x47872c, dirt: [0xb08452, 0x8f6538], sand: 0xe2cd92, wet: 0xb59c69,
      rock: [0x958d7d, 0x7b7466], edge: 0x3f6b2a,
    },
    // tints for the two tree kinds; trees: which model each kind uses
    trees: { models: ['pine', 'oak'], tints: [[0x3d8b3d, 0x4b9a3a, 0x317f3f, 0x56a23d], [0x5aa83f, 0x6bb540, 0x86c23f, 0x4f9a36, 0xd99a33, 0xc7b23d]] },
    water: { shallow: [0.36, 0.78, 0.86], deep: [0.11, 0.42, 0.70], foam: [0.93, 0.98, 1.0], ice: 0 },
    decor: {
      rock: { n: 140, tint: [0xffffff, 0xe8e4dc, 0xd8d0c4] },
      bush: { n: 220, tint: [0x5fa83a, 0x4e9a33, 0x78b844, 0x3f8a36] },
      flowers: { n: 260, tint: [0xffffff] },
      grass: { n: 900, tint: [0x6bb83e, 0x84c446, 0x5aa633, 0x9fcf4b] },
      mushroom: { n: 70, tint: [0xffffff] },
    },
    light: { bg: 0x1a2419, sun: 0xfff3dc, sky: 0xd6ecff, ground: 0x6f7d3e, fog: 1 },
    // the colour grade on Middel and Hoog (#137): warm in the valley
    grade: { tint: [1.05, 1.0, 0.93], sat: 1.0, con: 1.08 },
    mini: { grass: [92, 160, 58], dirt: [165, 124, 78], tree: [47, 106, 42], water: [40, 110, 190], rock: [120, 112, 100] },
  },
  winter: {
    name: 'Winter', icon: '❄️',
    ground: {
      grass: [0xf1f5fa, 0xe2eaf2, 0xfbfdff], forest: 0xc9d4de, dirt: [0x9d8a74, 0x84715c], sand: 0xd9e0e6, wet: 0xa9b4bd,
      rock: [0x8e9099, 0x72757e], edge: 0xb4c1cd,
    },
    trees: { models: ['pineSnow', 'oak'], tints: [[0x2f6e4a, 0x356f45, 0x2a6347, 0x3b7a50], [0xe9f0f6, 0xdfe8f0, 0xf4f8fb, 0xd3dee8]] },
    // the lakes and rivers are frozen over
    water: { shallow: [0.86, 0.94, 0.98], deep: [0.58, 0.78, 0.92], foam: [1.0, 1.0, 1.0], ice: 1 },
    decor: {
      rock: { n: 160, tint: [0xf4f8ff, 0xe1e8ef, 0xd2dae2] },
      bush: { n: 200, tint: [0xf2f6fa, 0xe4ecf2, 0xd8e2ea] },
      grass: { n: 380, tint: [0xc8b98a, 0xb5a777, 0xd6cba2] },
    },
    light: { bg: 0x1d2530, sun: 0xfff8f0, sky: 0xe4f0ff, ground: 0xb8c4d0, fog: 0.9 },
    grade: { tint: [0.95, 0.99, 1.07], sat: 0.97, con: 1.05 }, // cool
    mini: { grass: [228, 236, 244], dirt: [160, 140, 116], tree: [58, 110, 84], water: [170, 210, 236], rock: [128, 130, 140] },
  },
  moeras: {
    name: 'Moeras', icon: '🐸',
    ground: {
      grass: [0x6f8f3c, 0x5d7c33, 0x86984a], forest: 0x3d5a27, dirt: [0x6e5537, 0x58432c], sand: 0x8a8153, wet: 0x5c5539,
      rock: [0x7f7f6a, 0x67675a], edge: 0x2f4426,
    },
    trees: { models: ['pine', 'willow'], tints: [[0x2f5e33, 0x3a6633, 0x2b5430], [0x6f8f3a, 0x5f8233, 0x7d963f, 0x56772f]] },
    water: { shallow: [0.42, 0.52, 0.30], deep: [0.17, 0.27, 0.17], foam: [0.72, 0.76, 0.56], ice: 0 },
    decor: {
      rock: { n: 90, tint: [0xa3aa86, 0x8f9774] },
      bush: { n: 200, tint: [0x4d6b2c, 0x3e5a26, 0x5a7a33] },
      grass: { n: 700, tint: [0x6f8a3a, 0x80963f, 0x5d7731] },
      mushroom: { n: 140, tint: [0xffffff] },
      reeds: { n: 320, tint: [0xffffff], shore: true },
      lily: { n: 140, tint: [0xffffff], water: true },
      frog: { n: 26, tint: [0xffffff], shore: true },
    },
    // a damp, misty swamp: the distance fades sooner, low mist hangs over the ground
    light: { bg: 0x1b2418, sun: 0xf2f0d2, sky: 0xc9dcc4, ground: 0x4e5a2e, fog: 0.72, mist: 1 },
    grade: { tint: [0.97, 1.04, 0.93], sat: 0.94, con: 1.04 }, // greenish, a little faded
    mini: { grass: [96, 128, 56], dirt: [110, 86, 56], tree: [44, 80, 38], water: [58, 104, 96], rock: [110, 108, 96] },
  },
  // Inside the Askam (campaign, missie 7): ash and basalt, charred trees, and the "water" is lava. Only for a mission:
  // it is not offered in the menus (`mission`). It holds no sky of its own: the mission holds the light (`dim`: the
  // sun and the sky this much weaker, `glow`: glowing parts shine as at night).
  askam: {
    name: 'De Askam', icon: '🌋', mission: true,
    ground: {
      grass: [0x4a423c, 0x3e3833, 0x564c44], forest: 0x332d29, dirt: [0x6a4a34, 0x57392a], sand: 0x6e6258, wet: 0x4a3226,
      rock: [0x4c4642, 0x3b3633], edge: 0x221d1a,
    },
    trees: { models: ['deadPine', 'deadOak'], tints: [[0x2e2a27, 0x38322d, 0x29251f], [0x3a302a, 0x2f2723, 0x45382f, 0x33291f]] },
    water: { shallow: [1.0, 0.62, 0.16], deep: [0.86, 0.26, 0.05], foam: [1.0, 0.86, 0.42], ice: 0, lava: 1 },
    decor: {
      rock: { n: 260, tint: [0x8a7e74, 0x6e645c, 0x9a8a7a] },
      grass: { n: 160, tint: [0x5a5048, 0x4e463f, 0x6a5a4a] },
    },
    light: { bg: 0x1a100c, sun: 0xffc896, sky: 0xd08a66, ground: 0x6a3420, fog: 0.85, dim: 0.8, glow: 0.8 },
    grade: { tint: [1.06, 0.98, 0.92], sat: 1.05, con: 1.08 }, // hot and hard
    mini: { grass: [74, 66, 60], dirt: [106, 74, 52], tree: [46, 42, 39], water: [230, 110, 30], rock: [70, 64, 60] },
  },
};
// (the landscapes the menus offer: not the ones made for a mission)
export const LANDSCAPE_IDS = Object.keys(LANDSCAPES).filter((k) => !LANDSCAPES[k].mission);
export const landscapeOf = (id) => LANDSCAPES[id] || LANDSCAPES.zomer;
