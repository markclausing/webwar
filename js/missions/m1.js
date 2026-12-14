// Campaign, Akte I, missie 1: Het Gestolen Goud (docs/campagne.md). Joris takes the gold mine of Emberdal back from
// Dikke Dirk's bandits. What you learn: building, gathering, training and attacking, after the tutorial.
import { buildCustomMap } from '../custommap.js';
import { NEUTRAL } from '../config.js';
import { valley } from './mapkit.js';

// the places of the valley
export const VILLAGE = { x: 22, z: 72 }, MINE = { x: 56, z: 40 };
const GUARDS = { x: 51.5, z: 45.5 };
const HIDEOUT = { x: 77, z: 20 }, GATE = { x: 66, z: 32 }; // where the raids leave the hideout
export const VEIN = { x: 12, z: 61 }; // the gold vein found by the fields after mission 1

// per difficulty: how many soldiers before the mine, the mine's guards and Dirk's gang (besides the camp's own
// three), Dirk's health, and the raids on the village (how many bandits, how often)
const DIFF = {
  easy: { army: 2, guards: -1, gang: 0, dirkHp: 1000, raid: 0, every: 0, gold: 600 },
  normal: { army: 3, guards: 0, gang: 1, dirkHp: 1600, raid: 2, every: 120, gold: 500 },
  hard: { army: 4, guards: 1, gang: 3, dirkHp: 2200, raid: 3, every: 90, gold: 500 },
};

// the valley of Emberdal (missions 1 and 2); later: { vein: a second gold vein by the village, camps: false }
export function emberdal(opts = {}) {
  const c = (x, z, r) => ({ c: [x, z], r }), path = (a, b, w = 2.6) => ({ a, b, w });
  return valley({
    name: 'Emberdal', landscape: 'zomer', seed: 5, forest: 7, hills: 3.6, plateauTrees: 0.12,
    open: [
      c(VILLAGE.x, VILLAGE.z, 13), c(14, 60, 6), c(32, 80, 6),          // the village with its fields
      path([28, 64], [44, 50]), c(53, 43, 9),                           // the road to the mine
      path([58, 37], [70, 28]), c(76, 21, 9), c(84, 28, 4),             // the track to the hideout
    ],
    dirt: [path([26, 68], [44, 50], 1.1), path([58, 37], [72, 25], 0.9), c(VILLAGE.x + 1, VILLAGE.z - 1, 4), c(54, 42, 3.5), c(77, 20, 3.5)],
    starts: [VILLAGE, { x: 88, z: 88 }],
    mines: opts.vein ? [MINE, VEIN] : [MINE],
    camps: opts.camps === false ? [] : [{ ...GUARDS, kind: 'bandit' }, { ...HIDEOUT, kind: 'bandit' }],
  });
}

export default {
  id: 'm1',
  title: 'Het Gestolen Goud',
  act: 1,
  n: 1,
  place: 'Emberdal',
  blurb: 'Bandieten hebben de goudmijn van Emberdal ingepikt. Bouw je dorp op, train een leger en jaag Dikke Dirk en zijn bende weg.',
  map: () => buildCustomMap(emberdal(), 'missie-1-emberdal'),
  // the second seat stays empty: the bandits are the valley's own (neutral) creeps
  players: [{ faction: 'koninkrijk' }, { faction: 'koninkrijk', name: 'Dikke Dirk', empty: true }],
  speakers: {
    joris: { name: 'Joris IJzerhart', unit: 'champion', pid: 0 },
    teun: { name: 'Boer Teun', unit: 'peasant', pid: 0 },
    dirk: { name: 'Dikke Dirk', unit: 'brute', pid: NEUTRAL },
  },

  setup(m) {
    const W = m.sim, D = DIFF[m.diff] || DIFF.normal, P = W.players[0];
    P.gold = D.gold; P.lumber = 200;
    const keep = W.list.find((e) => e.owner === 0 && e.type === 'keep');
    m.build('farm', 0, keep.x + 6, keep.z + 3);
    const joris = m.hero();
    joris.title = 'Joris IJzerhart';
    const teun = W.list.find((e) => e.owner === 0 && e.d.worker);
    teun.title = 'Boer Teun';
    m.vars.teun = teun;
    m.cast('joris', joris);
    m.cast('teun', teun);
    // the camps: the mine's guards (camp 0) and Dirk with his gang (camp 1)
    const camp = (ci) => W.list.filter((e) => e.camp === ci && e.kind === 'unit');
    const guards = camp(0), gang = camp(1);
    if (D.guards < 0) m.remove(guards.filter((u) => u.type === 'bandit').slice(0, -D.guards));
    for (let k = 0; k < D.guards; k++) m.spawn('bandit', NEUTRAL, GUARDS.x + 1.5 - k, GUARDS.z + 1.6, { home: true }).camp = 0;
    m.tag('guards', camp(0));
    for (let k = 0; k < D.gang; k++) m.spawn('bandit', NEUTRAL, HIDEOUT.x - 2 + k, HIDEOUT.z + 2.2, { home: true }).camp = 1;
    m.tag('gang', camp(1));
    const dirk = gang.find((u) => u.type === 'brute');
    dirk.title = 'Dikke Dirk';
    dirk.big = 1.3;
    dirk.maxHp = dirk.hp = D.dirkHp;
    m.tag('dirk', dirk);
    m.vars.dirk = dirk;
    m.cast('dirk', dirk);
  },

  // the opening (#33): Dirk at the stolen mine, then Teun runs to Joris with the news
  *intro(m) {
    const v = m.vars, dirk = v.dirk, joris = m.hero(), teun = v.teun, lair = { x: dirk.x, z: dirk.z };
    m.place(dirk, 54.5, 46);
    m.place(teun, 14, 61);
    m.face(dirk, MINE);
    yield m.shot({ x: 55, z: 44, dist: 13, yaw: -0.75, pitch: 0.68 });
    m.shot({ x: 54, z: 45, dist: 11, yaw: -0.55, pitch: 0.64 }, 7);
    yield m.say(null, 'Emberdal. Een dorp, een goudmijn, en nooit iets aan de hand.');
    yield m.say('dirk', 'Ho, ho! Wat een mooi mijntje. Dat is voortaan van Dikke Dirk!');
    m.walk(dirk, lair.x, lair.z);
    m.shot({ follow: dirk, dist: 17, yaw: -0.2, pitch: 0.75 }, 2.5);
    yield m.say(null, 'Tot vanochtend.');
    // the village
    const run = m.walk(teun, joris.x + 1.2, joris.z + 1.6, { face: joris });
    yield m.shot({ x: joris.x - 2, z: joris.z - 4, dist: 16, yaw: 0.5, pitch: 0.7 });
    m.shot({ x: joris.x, z: joris.z + 0.5, dist: 11, yaw: 0.35, pitch: 0.64 }, 4);
    yield run;
    m.face(joris, teun);
    yield m.talk([
      ['teun', 'Joris! Dikke Dirk en zijn bandieten hebben onze goudmijn ingepikt!'],
      ['joris', 'Onze mijn? Daar ga ik even met mijn hamer over praten.'],
      ['teun', 'In je eentje? Bouw eerst een kazerne en neem een paar zwaardvechters mee. Hout is er genoeg in het bos.'],
    ]);
  },

  *script(m) {
    const D = DIFF[m.diff] || DIFF.normal, v = m.vars;
    m.thread(surrender(m));
    m.goal('barracks', 'Bouw een kazerne');
    m.goal('army', `Train ${D.army} zwaardvechters`);
    yield m.built('barracks');
    m.done('barracks');
    yield m.have('swordsman', D.army);
    m.done('army');
    m.goal('mine', 'Herover de goudmijn');
    m.ping(MINE.x, MINE.z);
    yield m.talk([['joris', 'Mannen, achter mij aan! Dat goud is van Emberdal.']]);
    yield m.killed('guards');
    m.done('mine');
    yield m.talk([
      ['teun', 'De mijn is weer van ons! Ik stuur de boeren meteen aan het werk.'],
      ['joris', 'En nu Dikke Dirk zelf. Zijn schuilplaats ligt in het noorden, voorbij de mijn.'],
    ]);
    m.goal('dirk', 'Versla Dikke Dirk in zijn schuilplaats');
    m.ping(HIDEOUT.x, HIDEOUT.z);
    if (D.raid) m.thread(raids(m, D));
    yield m.until(() => v.surrendered);
  },
};

// Dirk is not one to fight to the end: below a third of his health he gives up (whenever that happens)
function* surrender(m) {
  const v = m.vars, dirk = v.dirk;
  yield m.until(() => dirk.dead || dirk.hp < dirk.maxHp * 0.35);
  v.surrendered = true;
  if (!dirk.dead) dirk.hp = Math.max(dirk.hp, 1);
  m.camera(dirk.x, dirk.z + 3, { time: 0.8 });
  yield m.talk([
    ['dirk', 'Ho, ho! Genade! Ik geef me over!'],
    ['joris', 'Mooi zo. En nu het goud terug, en wat je verder nog in je zakken hebt.'],
    ['dirk', 'Alles, alles. Mag ik tenminste mijn hoed houden?'],
  ]);
  // off they go, in a cloud of dust
  for (const u of m.alive('gang').concat(m.alive('raid'))) m.sim.emit({ type: 'poof', x: u.x, z: u.z });
  m.remove(m.alive('gang').concat(m.alive('raid')));
  m.give(0, { gold: 200, stardust: 30 });
  m.msg('Buit: 200 goud en 30 sterrenstof');
  yield m.talk([
    ['teun', 'Kijk eens wat er tussen de buit zit. Het gloeit!'],
    ['joris', 'Sterrenstof. Wie betaalt nou bandieten in sterrenstof?'],
  ]);
  for (const id of ['barracks', 'army', 'mine', 'dirk']) if (m.goals.some((g) => g.id === id)) m.done(id);
  m.win('Het goud is terug in Emberdal. Maar waar komt dat sterrenstof vandaan?');
}

// once Dirk knows you are coming, his bandits raid the village now and then
function* raids(m, D) {
  const v = m.vars;
  yield m.wait(D.every * 0.75);
  while (!v.surrendered) {
    const keep = m.sim.list.find((e) => e.owner === 0 && e.kind === 'building' && !e.removed);
    if (!keep) return;
    const band = m.spawnGroup(Array(D.raid).fill('bandit'), NEUTRAL, GATE.x, GATE.z, { tag: 'raid' });
    m.order(band, 'amove', keep.x, keep.z);
    m.msg('Bandieten op weg naar het dorp!');
    m.ping(GATE.x, GATE.z);
    yield m.wait(D.every);
  }
}
