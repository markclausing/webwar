// Campaign, Akte II, missie 4: Het Woudpact (docs/campagne.md). You play the Woudclans: Hilde Zwijnhoeder and her boar
// Knorbert. Someone felled the Moederboom, the holy tree in the heart of het Oerwoud; a trail of stumps leads to the
// woodcutters' camp, and Hilde chops it to pieces. What you learn: the Woudclans (druids, the Bijentotem, the
// bloeiseizoen). The twist: the axes bear the Kingdom's arms but were forged in the Askam; and under the stump a ley
// line is being drained.
import { NEUTRAL } from '../config.js';
import { FACTIONS } from '../factions/index.js';
import { valley, build } from './mapkit.js';
import { hypot } from '../dmath.js';

// the places: Hilde's village in the south-west, the Moederboom in the middle, the woodcutters in the north-east
const VILLAGE = { x: 20, z: 76 }, MINE = { x: 10, z: 63 };
const STUMP = { x: 48, z: 50 };
const TRAIL = [[52, 46], [58, 39], [63, 32], [69, 25], [75, 19]];   // the stumps through the forest
const CAMP = { x: 84, z: 12 };
// along the trail: the spots Hilde has to find (the last one looks out over the camp)
const SIGNS = [{ x: 58, z: 39, r: 5 }, { x: 69, z: 25, r: 5 }, { x: 76, z: 18, r: 6 }];

// per difficulty: what you start with, the camp's guards and towers, and the raids (every `every` s once the camp has
// seen you; `n` men the first time, one more each time, at most `max`)
const DIFF = {
  easy: { gold: 700, lumber: 400, guards: ['swordsman', 'swordsman', 'bowman'], towers: 1, every: 140, n: 2, max: 4 },
  normal: { gold: 500, lumber: 300, guards: ['swordsman', 'swordsman', 'bowman', 'bowman', 'knight'], towers: 2, every: 115, n: 2, max: 5 },
  hard: { gold: 400, lumber: 200, guards: ['swordsman', 'swordsman', 'swordsman', 'bowman', 'bowman', 'knight'], towers: 2, every: 100, n: 3, max: 6 },
};
const RAIDERS = ['swordsman', 'bowman', 'swordsman', 'knight'];

export function oerwoud() {
  const c = (x, z, r) => ({ c: [x, z], r }), path = (a, b, w = 2.6) => ({ a, b, w });
  // the trail is flat forest (no hills), with its trees still standing: the mission fells them
  const trail = [[STUMP.x, STUMP.z], ...TRAIL, [CAMP.x - 4, CAMP.z + 4]].slice(1).map((b, k, a) => path(k ? a[k - 1] : [STUMP.x, STUMP.z], b, -1.2));
  return valley({
    name: 'Het Oerwoud', landscape: 'zomer', seed: 23, forest: 9, hills: 3.8, plateauTrees: 0.35,
    open: [
      c(VILLAGE.x, VILLAGE.z, 12), c(MINE.x + 1, MINE.z + 1, 5), path([28, 69], [42, 56]),    // the village, its mine, the road
      c(STUMP.x, STUMP.z, 8),                                                                 // the clearing of the Moederboom
      path([42, 47], [31, 38], 2.2), c(27, 34, 5),                                            // the wolves' den
      path([30, 79], [38, 82], 2), c(41, 83, 4.5),                                            // the boars
      c(CAMP.x, CAMP.z, 10),                                                                  // the woodcutters' camp
      ...trail,
    ],
    dirt: [path([28, 69], [42, 56], 1.1), c(VILLAGE.x, VILLAGE.z, 4), c(CAMP.x, CAMP.z, 6)],
    starts: [VILLAGE, CAMP],
    mines: [MINE],
    camps: [{ x: 27, z: 34, kind: 'wolf' }, { x: 41, z: 83, kind: 'boar' }],
  });
}

export default {
  id: 'm4',
  title: 'Het Woudpact',
  act: 2,
  n: 4,
  place: 'Het Oerwoud',
  blurb: 'Iemand heeft de Moederboom omgehakt, de heilige boom van de Woudclans. Volg met Hilde en Knorbert het spoor van stronken, en hak het kamp van de houthakkers in de pan.',
  map: () => build(oerwoud(), 'missie-4-oerwoud'),
  // the woodcutters wear the Kingdom's colours; who they really are, the mission tells
  players: [{ faction: 'woudclans' }, { faction: 'koninkrijk', name: 'Houthakkers', empty: true }],
  speakers: {
    hilde: { name: 'Hilde Zwijnhoeder', unit: 'boarmaster', pid: 0 },
    joris: { name: 'Joris IJzerhart', unit: 'champion', pid: 1 },
    bram: { name: 'Sergeant Bram', unit: 'swordsman', pid: 1 },
    hakker: { name: 'Een houthakker', unit: 'peasant', pid: 1 },
  },

  setup(m) {
    const W = m.sim, D = DIFF[m.diff] || DIFF.normal, P = W.players[0];
    P.gold = D.gold; P.lumber = D.lumber;
    const hall = W.list.find((e) => e.owner === 0 && e.type === 'clanhall');
    m.build('roothut', 0, hall.x + 6, hall.z + 2);
    m.build('roothut', 0, hall.x + 6, hall.z - 3);
    m.build('warcamp', 0, hall.x - 1, hall.z - 7);
    const hilde = m.hero();
    hilde.title = 'Hilde Zwijnhoeder';
    m.place(hilde, STUMP.x - 3, STUMP.z + 5);
    m.cast('hilde', hilde);
    // the felled Moederboom, and the trail of stumps from it into the forest
    m.vars.stump = m.landmark('motherstump', STUMP.x, STUMP.z, {
      name: 'De Moederboom', desc: 'De heilige boom van de Woudclans, duizend jaar oud. Iemand heeft hem omgehakt en de stam meegenomen.', size: 4, height: 1.6,
    });
    const pts = [[STUMP.x, STUMP.z], ...TRAIL, [CAMP.x - 4, CAMP.z + 4]];
    const near = (t) => pts.slice(1).some((b, k) => segDist(t.x, t.z, pts[k], b) < 1.5);
    m.fell((t) => hypot(t.x - STUMP.x, t.z - STUMP.z) > 3 && near(t));
    // the woodcutters' camp: their lumber yard (a keep), a barracks, tents, towers, guards, and woodcutters at work
    const keep = m.build('keep', 1, CAMP.x + 3, CAMP.z - 3, { tag: 'camp' });
    m.vars.barracks = m.build('barracks', 1, CAMP.x - 4, CAMP.z - 3, { tag: 'camp' });
    m.build('farm', 1, CAMP.x + 5, CAMP.z + 5, { tag: 'camp' });
    m.build('farm', 1, CAMP.x + 1, CAMP.z + 7, { tag: 'camp' });
    const towers = [[CAMP.x - 6, CAMP.z + 4], [CAMP.x - 1, CAMP.z + 2], [CAMP.x + 7, CAMP.z]];
    for (let k = 0; k < D.towers; k++) m.build('tower', 1, towers[k][0], towers[k][1], { tag: 'camp' });
    D.guards.forEach((t, k) => m.spawn(t, 1, CAMP.x - 3 + (k % 4) * 1.4, CAMP.z + 2 + (k >> 2) * 1.4, { tag: 'guards', home: true }));
    for (let k = 0; k < 4; k++) {
      const u = m.spawn('peasant', 1, keep.x - 2 + k, keep.z + 4, { tag: 'hakkers' });
      const t = W.trees.filter((tr) => tr.wood > 0).sort((a, b) => hypot(a.x - u.x, a.z - u.z) - hypot(b.x - u.x, b.z - u.z) || a.i - b.i)[k];
      if (t) W.issue(1, { c: 'gather', ids: [u.id], tree: t.i });
    }
    W.players[1].gold = 0;
  },

  // the clearing of the Moederboom: what is left of it, and Hilde
  *intro(m) {
    const hilde = m.hero(), stump = m.vars.stump;
    yield m.shot({ x: STUMP.x, z: STUMP.z, dist: 14, yaw: 0.5, pitch: 0.55 });
    m.shot({ x: STUMP.x, z: STUMP.z, dist: 10, yaw: -0.3, pitch: 0.45 }, 10);
    yield m.say(null, 'Het Oerwoud. Duizend jaar lang stond hier de Moederboom, de heilige boom van de Woudclans.');
    yield m.say(null, 'Vannacht is hij omgehakt. De stam is weg. Alleen de stronk staat er nog.');
    m.walk(hilde, STUMP.x - 1, STUMP.z + 3.6, { face: stump });
    yield m.shot({ follow: hilde, dist: 9, yaw: 0.6, pitch: 0.5 }, 2);
    yield m.say('hilde', 'Wie dit gedaan heeft, krijgt met mij te maken. En met Knorbert.');
    yield m.say(null, 'Knorbert, Hildes reuzenzwijn, knort. Het klinkt niet vriendelijk.');
    // down the trail, from above: stumps, all the way into the forest
    yield m.shot({ x: TRAIL[1][0], z: TRAIL[1][1], dist: 18, yaw: -0.75, pitch: 0.95 }, 2.5);
    yield m.say('hilde', 'Kijk. Stronken, het hele bos door. Ze hakken alles om wat ze tegenkomen.');
  },

  *script(m) {
    const D = DIFF[m.diff] || DIFF.normal;
    m.thread(bloom(m));
    m.thread(stragglers(m));
    m.thread(fallen(m));
    // the trail
    m.goal('trail', 'Volg het spoor van stronken met Hilde');
    for (let k = 0; k < SIGNS.length; k++) {
      m.ping(SIGNS[k].x, SIGNS[k].z);
      yield m.entered(SIGNS[k], m.me, (u) => u === m.hero());
      if (k === 0) yield m.say('hilde', 'Voetsporen van laarzen. Zware laarzen. Zo lopen alleen mensen uit de stad.', { pause: false });
      if (k === 1) yield m.say('hilde', 'Ik ruik rook. En ik hoor bijlen.', { pause: false });
    }
    m.done('trail');
    yield m.scene(found);
    // the camp
    m.goal('camp', 'Hak het kamp van de houthakkers in de pan');
    m.goal('barracks', 'Tip: sloop hun kazerne, dan komen er geen soldaten meer', { optional: true });
    m.thread(raids(m, D));
    m.thread(totemTip(m));
    m.thread(druids(m));
    m.thread(function* () { yield m.killed(m.vars.barracks); m.done('barracks'); }());
    yield m.killed('camp');
    m.done('camp');
    yield m.scene(axes);
    // back to the Moederboom, where someone is waiting
    m.goal('back', 'Breng Hilde terug naar de Moederboom');
    m.ping(STUMP.x, STUMP.z);
    yield m.until(() => { const h = m.hero(); return h && hypot(h.x - STUMP.x, h.z - STUMP.z) < 9; });
    m.done('back');
    yield m.scene(pact);
    m.win('Het Woudpact is gesloten. Maar wie zuigt de leylijnen leeg?');
  },
};

// the distance from a point to a piece of the trail
function segDist(x, z, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz;
  const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l2));
  return hypot(x - a[0] - dx * t, z - a[1] - dz * t);
}

// the bloeiseizoen: at the first real dawn the forest blooms, and Hilde says what that means
function* bloom(m) {
  const B = FACTIONS.woudclans.bloom;
  yield m.until(() => m.sim.blooming(B));
  m.msg('Het bloeiseizoen begint!');
  yield m.say('hilde', 'Het bloeiseizoen! Nu groeit alles sneller: train en verbeter wat je kunt, en de houthakkers dragen meer hout.', { pause: false });
}

// the camp has seen Hilde: every so often a band of soldiers comes down the trail, until their barracks is gone
function* raids(m, D) {
  let n = D.n;
  yield m.wait(D.every);
  for (let k = 0; ; k++) {
    const b = m.vars.barracks;
    if (b.dead || b.removed) return;
    const types = Array.from({ length: n }, (_, i) => RAIDERS[i % RAIDERS.length]);
    const band = m.spawnGroup(types, 1, b.x, b.z + 4, { tag: 'raid' });
    m.order(band, 'amove', VILLAGE.x, VILLAGE.z);
    if (k === 0) yield m.say('hilde', 'Ze komen eraan! Over het spoor, naar ons dorp.', { pause: false });
    n = Math.min(D.max, n + 1);
    yield m.wait(D.every);
  }
}

// the first raid at the Moederboom: a tip about the Bijentotem
function* totemTip(m) {
  yield m.until(() => m.alive('raid').some((u) => hypot(u.x - STUMP.x, u.z - STUMP.z) < 12));
  if (m.count('beetotem', m.me) > 0) return;
  yield m.say('hilde', 'Een Bijentotem bij de Moederboom! Die laat zijn zwermen los op iedereen die over het spoor komt.', { pause: false });
}

// Hilde fell: where to get her back (every time)
function* fallen(m) {
  for (;;) {
    yield m.until(() => !m.hero());
    m.msg('Hilde is gevallen! Wek haar weer op in het Stamhuis.');
    yield m.until(() => !!m.hero());
  }
}

// a minute after the camp was found: the druids (an optional goal)
function* druids(m) {
  yield m.wait(60);
  if (m.isDone('camp')) return;
  m.goal('grove', 'Bouw een Druïdenbosje en train druïden', { optional: true });
  if (!m.count('druidgrove', m.me, true)) yield m.say('hilde', 'Bouw een Druïdenbosje. Druïden genezen onze gewonden vanzelf, en worden een beer als het erop aankomt.', { pause: false });
  yield m.have('druid', 1);
  m.done('grove');
}

// what is left of the woodcutters after their camp fell runs off into the forest
function* stragglers(m) {
  yield m.until(() => m.isDone('camp'));
  for (const u of m.sim.list.filter((e) => e.owner === 1 && e.kind === 'unit' && !e.dead && !e.removed)) m.remove(u);
}

// the trail ends: the camp, and the woodcutters at work
function* found(m) {
  const hilde = m.hero();
  yield m.shot({ x: CAMP.x - 2, z: CAMP.z + 1, dist: 20, yaw: -0.7, pitch: 0.55 });
  m.shot({ x: CAMP.x, z: CAMP.z, dist: 17, yaw: -0.5, pitch: 0.5 }, 8);
  yield m.say(null, 'Aan het eind van het spoor: een kamp vol houthakkers. Ze hakken het Oerwoud kaal, boom na boom.');
  yield m.say('hakker', 'Nog één rij, jongens! Dan hebben we genoeg voor de baas.');
  yield m.shot({ follow: hilde, dist: 10, yaw: -0.6, pitch: 0.5 }, 1.5);
  yield m.say('hilde', 'Genoeg? Ik zal ze eens laten zien wat genoeg is.');
}

// the camp has fallen: the axes
function* axes(m) {
  const hilde = m.hero();
  const at = { x: CAMP.x, z: CAMP.z + 2 };
  m.landmark('axepile', at.x, at.z, { name: 'Een stapel bijlen', desc: 'Achtergelaten door de houthakkers. Op de stelen staat het wapen van het Koninkrijk, maar het zwarte staal komt uit de smidsen van de Askam.', size: 1, height: 0.7 });
  m.place(hilde, at.x - 1.8, at.z + 1.6);
  m.face(hilde, at);
  yield m.shot({ x: at.x - 0.6, z: at.z + 0.6, dist: 6.5, yaw: 0.5, pitch: 0.55 });
  yield m.say(null, 'Tussen de resten van het kamp ligt een stapel bijlen. Op elke steel staat het wapen van het Koninkrijk.');
  yield m.say('hilde', 'Het Koninkrijk! Natuurlijk. Die stadsmensen met hun zware laarzen.');
  yield m.say(null, 'Maar het staal is zwart en het gloeit nog een beetje. Zulk staal smeden ze alleen in de Askam, diep in de vulkaan. Hilde ziet het niet.');
  yield m.say('hilde', 'Kom, Knorbert. We gaan terug naar de Moederboom.');
}

// at the Moederboom: Joris. A fight, the bees, Knorbert, and the ley line
function* pact(m) {
  const W = m.sim, hilde = m.hero(), stump = m.vars.stump;
  // from here on the two are no enemies any more (the camp is gone): nobody fights by accident
  W.players[0].team = W.players[1].team = 5;
  const joris = m.spawn('champion', 1, STUMP.x + 4, STUMP.z + 3.5, { title: 'Joris IJzerhart', tag: 'joris' });
  const men = m.spawnGroup(['swordsman', 'swordsman', 'bowman'], 1, STUMP.x + 7, STUMP.z + 6, { tag: 'joris' });
  men[0].title = 'Sergeant Bram';
  m.cast('joris', joris);
  m.cast('bram', men[0]);
  m.place(hilde, STUMP.x - 3.5, STUMP.z + 5);
  m.face(joris, stump);
  m.face(hilde, joris);
  yield m.shot({ x: STUMP.x + 1, z: STUMP.z + 4, dist: 13, yaw: 0.2, pitch: 0.5 });
  yield m.say('joris', 'Wat een boom moet dit geweest zijn...');
  yield m.say('hilde', 'JIJ! Een Koninkrijker! Kom je kijken wat jullie bijlen hebben aangericht?');
  m.face(joris, hilde);
  yield m.say('joris', 'Onze wát? Wacht, ik kom alleen praten!');
  yield m.say('hilde', 'Dat zeggen ze allemaal!');
  // they go at it
  m.walk(hilde, STUMP.x + 0.6, STUMP.z + 4.6, { face: joris });
  m.walk(joris, STUMP.x + 2.2, STUMP.z + 4.2, { face: hilde });
  yield m.wait(1.4);
  for (let i = 0; i < 4; i++) { hilde.animSeq++; yield m.wait(0.35); joris.animSeq++; yield m.wait(0.35); }
  yield m.say(null, 'Ze gaan met elkaar op de vuist. Maar het woud heeft er genoeg van.');
  const mid = { x: (hilde.x + joris.x) / 2, z: (hilde.z + joris.z) / 2 };
  W.emit({ type: 'swarm', key: 'pact', x: mid.x, z: mid.z, r: 2.2, dur: 5, sx: STUMP.x - 6, sz: STUMP.z - 6 });
  yield m.wait(0.8);
  m.walk(hilde, STUMP.x - 3.5, STUMP.z + 6);
  m.walk(joris, STUMP.x + 5, STUMP.z + 5.5);
  yield m.say('hilde', 'Au! Au! Ze steken!');
  yield m.say('joris', 'Ik dacht dat die bijen van jóú waren!');
  yield m.say('hilde', 'Dat dacht ik ook!');
  // Knorbert finds Joris' bag
  m.face(hilde, joris);
  yield m.shot({ x: joris.x - 1, z: joris.z, dist: 9, yaw: 0.5, pitch: 0.5 }, 1.2);
  yield m.say(null, 'Intussen vindt Knorbert de tas van Joris. Met zijn lunch erin.');
  yield m.say('joris', 'Mijn boterhammen met kaas...');
  yield m.say('hilde', 'Hij vindt je aardig, geloof ik. Dat doet hij nooit.');
  // the stump: the ley line under it, and the stardust streaming away
  m.sky({ drain: { x: STUMP.x, z: STUMP.z, tx: STUMP.x + 26, tz: STUMP.z - 8 } });
  yield m.shot({ x: STUMP.x + 1.5, z: STUMP.z, dist: 10, yaw: -0.5, pitch: 0.62 }, 2);
  yield m.say(null, 'Dan zien ze het allebei. Onder de stronk loopt een leylijn, en het sterrenstof stroomt eruit weg, de grond in.');
  yield m.say('joris', 'Net als het maanlicht bij ons in Emberdal. Iemand tapt de magie af.');
  yield m.say('hilde', 'Dan zoeken we hem samen. Maar als het tóch het Koninkrijk is...');
  yield m.say('joris', '...dan mag Knorbert elke dag mijn lunch.');
}

export const parts = { DIFF, STUMP, CAMP, SIGNS, VILLAGE };
