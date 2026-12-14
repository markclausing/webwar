// Campaign, Akte I, missie 3: Grommels Brug (docs/campagne.md). Joris leads his army to the edge of het Oerwoud, to
// ask the Woudclans about the stolen moonlight. The only way over the great river is the bridge of Grommel de
// Brugtrol: pay his toll (with too little gold) or fight him. What you learn: neutral buildings, making choices,
// being careful with gold.
import { NEUTRAL, TOLL } from '../config.js';
import { valley, build } from './mapkit.js';
import { atan2, hypot } from '../dmath.js';

// the places: the army's camp in the south, the bridge in the middle, the edge of het Oerwoud in the north
const CAMP = { x: 22, z: 80 }, BRIDGE = { a: [50, 50], b: [50, 38] }, GROMMEL = { x: 53.5, z: 52.5 };
const EDGE = { x: 50, z: 19, r: 6 };            // across the river: where the army has to get to

// per difficulty: gold to start with, the army, how many have to get across, and Grommel's health
const DIFF = {
  easy: { gold: 60, army: { swordsman: 6, bowman: 3, knight: 2 }, need: 5, troll: 1800 },
  normal: { gold: 30, army: { swordsman: 5, bowman: 3, knight: 1 }, need: 6, troll: 2400 },
  hard: { gold: 10, army: { swordsman: 4, bowman: 3, knight: 1 }, need: 7, troll: 3000 },
};

export function rivierrand() {
  const c = (x, z, r) => ({ c: [x, z], r }), path = (a, b, w = 2.6) => ({ a, b, w });
  const river = [[-6, 40], [14, 47], [32, 42], [50, 44], [66, 40], [82, 47], [102, 42]];
  return valley({
    name: 'De Grote Rivier', landscape: 'zomer', seed: 11, forest: 7, hills: 3.4, plateauTrees: 0.2,
    open: [
      c(CAMP.x, CAMP.z, 10), path([27, 73], [46, 56]), c(50, 56, 7),          // the camp, the road to the bridge
      path([55, 57], [72, 68]), c(76, 70, 7),                                  // the bandits in the east
      path([19, 72], [14, 61]), c(13, 57, 5.5),                               // the boars in the west
      c(40, 62, 3.5),                                                          // the merchant by the road
      ...river.slice(1).map((b, k) => path(river[k], b, 5.5)),                 // the banks of the river
      c(50, 33, 5), path([50, 33], [50, 22], 2.2), c(EDGE.x, EDGE.z, 7),       // across: the edge of het Oerwoud
    ],
    dirt: [path([27, 73], [46, 56], 1.1), path([50, 33], [50, 22], 1), c(CAMP.x, CAMP.z, 4)],
    rivers: [{ pts: river, w: 2.2 }],
    crossings: [{ a: BRIDGE.a, b: BRIDGE.b, w: 1.8, kind: 'bridge' }],
    trolls: [{ ...GROMMEL, bridge: 0 }],
    starts: [CAMP, { x: 88, z: 8 }],
    mines: [],
    camps: [{ x: 76, z: 70, kind: 'bandit' }, { x: 13, z: 57, kind: 'boar' }],
    merchants: [{ x: 40, z: 62 }],
  });
}

export default {
  id: 'm3',
  title: 'Grommels Brug',
  act: 1,
  n: 3,
  place: 'De grote rivier',
  blurb: 'Het leger moet over de rivier, en de enige brug is van Grommel de Brugtrol. Betaal zijn tol, of vecht je erlangs.',
  map: () => build(rivierrand(), 'missie-3-rivier'),
  // the second seat stays empty: the Woudclans are only a voice in the trees (and an arrow)
  players: [{ faction: 'koninkrijk' }, { faction: 'woudclans', name: 'Woudclans', empty: true }],
  // no village to lose here: the mission is lost with Joris (or his army); and no farms, so no food to count
  lose: false,
  food: false,
  speakers: {
    joris: { name: 'Joris IJzerhart', unit: 'champion', pid: 0 },
    grommel: { name: 'Grommel de Brugtrol', unit: 'troll', pid: NEUTRAL },
    bram: { name: 'Sergeant Bram', unit: 'swordsman', pid: 0 },
    woud: { name: 'Een stem uit het woud', unit: 'spearthrower', pid: 1 },
  },

  setup(m) {
    const W = m.sim, D = DIFF[m.diff] || DIFF.normal, P = W.players[0];
    // an army on the road, not a village: no keep, no peasants
    m.remove(W.list.filter((e) => e.owner === 0 && (e.kind === 'building' || e.d.worker)));
    P.gold = D.gold; P.lumber = 0;
    const joris = m.hero();
    joris.title = 'Joris IJzerhart';
    m.place(joris, CAMP.x + 3, CAMP.z - 3);
    m.cast('joris', joris);
    let k = 0;
    for (const [type, n] of Object.entries(D.army)) for (let i = 0; i < n; i++, k++) {
      const u = m.spawn(type, 0, CAMP.x - 2 + (k % 4) * 1.4, CAMP.z + (k >> 2) * 1.4, { tag: 'army' });
      if (k === 0) { u.title = 'Sergeant Bram'; m.cast('bram', u); }
    }
    const grommel = W.list.find((e) => e.type === 'troll');
    grommel.maxHp = grommel.hp = D.troll;
    m.vars.grommel = grommel;
    m.cast('grommel', grommel);
  },

  // the army marches to the river, and there is Grommel
  *intro(m) {
    const joris = m.hero(), g = m.vars.grommel, army = m.alive('army');
    yield m.shot({ x: CAMP.x + 6, z: CAMP.z - 6, dist: 15, yaw: 0.6, pitch: 0.6 });
    m.walk(joris, 46, 60);
    m.walk(army, 42, 63);
    m.shot({ follow: joris, dist: 16, yaw: 0.5, pitch: 0.62 }, 3);
    yield m.say(null, 'Wie stal het maanlicht? Misschien weten de Woudclans het. Hun woud begint aan de overkant van de grote rivier.');
    yield m.say(null, 'En over de grote rivier gaat maar één brug.');
    // Grommel from the front, his bridge behind him
    m.face(g, joris);
    yield m.shot({ x: GROMMEL.x - 0.8, z: GROMMEL.z - 1.6, dist: 12, yaw: -0.6, pitch: 0.42 });
    yield m.say('grommel', 'HALT! Dit is de brug van Grommel. Wie over wil, betaalt tol: vijf goud per poot.');
    yield m.say('grommel', 'Eh... per persoon. Poten tellen duurt zo lang.');
    yield m.shot({ x: joris.x, z: joris.z, dist: 11, yaw: 0.4, pitch: 0.58 }, 2.5);
    m.face(joris, g);
    yield m.say('joris', 'Vijf goud? Voor elke soldaat? Zoveel hebben we niet bij ons.');
    yield m.say('grommel', 'Dan heb je pech. Of je vecht. Maar daar heb je óók pech mee.');
    yield m.say('grommel', 'Kijk, ik heb wel een stempelkaart: tien keer betalen, één keer gratis!');
  },

  *script(m) {
    const D = DIFF[m.diff] || DIFF.normal, v = m.vars, P = m.sim.players[0];
    const need = D.need - 1; // soldiers, besides Joris
    m.thread(lose(m, need));
    m.thread(stamps(m));
    m.thread(defeated(m));
    m.goal('cross', `Breng Joris en ${need} soldaten naar de overkant`);
    m.ping(EDGE.x, EDGE.z);
    yield m.talk([
      ['bram', `We hebben ${P.gold} goud, kapitein. Voor ${Math.floor(P.gold / TOLL.gold)} man tol.`],
      ['joris', 'Dan halen we meer goud. Die bandieten in het oosten hebben vast wat in hun zakken.'],
      ['bram', 'Of we geven die trol een lesje. Dat lijkt me eerlijk gezegd leuker.'],
      ['joris', 'Klik op Grommel als je wilt kiezen: betalen of vechten. En we hebben ze allemaal nodig, Bram: zonder genoeg man gaan we het Oerwoud niet in.'],
    ]);
    // across: Joris and enough of his army on the far side
    let n = 0;
    yield m.until(() => {
      const j = m.hero();
      if (!j || hypot(j.x - EDGE.x, j.z - EDGE.z) > EDGE.r + 2) return false;
      n = m.alive('army').filter((u) => hypot(u.x - EDGE.x, u.z - EDGE.z) < EDGE.r + 3).length;
      if (n !== v.shown) { v.shown = n; m.goal('cross', `Breng Joris en ${need} soldaten naar de overkant (${Math.min(n, need)} van ${need})`); }
      return n >= need;
    });
    m.done('cross');
    yield m.scene(arrow);
    m.win('Het leger staat aan de rand van het Oerwoud. Maar de Woudclans willen geen bezoek.');
  },
};

// without Joris, or with too few soldiers left for het Oerwoud, there is no mission
function* lose(m, need) {
  const joris = m.hero();
  yield m.until(() => joris.dead || joris.removed || m.alive('army').length < need);
  m.lose(joris.dead || joris.removed ? 'Joris IJzerhart is gevallen.' : `Er zijn minder dan ${need} soldaten over: te weinig om het Oerwoud in te gaan.`);
}

// Grommel's stamp card: every tenth crossing is on the house. (The loop never waits on a line, so it misses no toll
// paid while Grommel is still talking.)
function* stamps(m) {
  let paid = 0;
  for (;;) {
    yield m.event('toll', (e) => e.p === m.me);
    paid++;
    if (paid === 1) m.say('grommel', 'Dank je! Eén stempel. Nog negen.', { pause: false });
    if (paid % 10 === 0) {
      m.give(m.me, { gold: TOLL.gold });
      m.msg('Stempelkaart vol: deze oversteek is gratis!');
      m.say('grommel', 'Tien stempels! Deze is van het huis. Wil je een nieuwe kaart?', { pause: false });
    }
  }
}

// Grommel beaten: he drops his chest (the simulation does that), and has something to say about it
function* defeated(m) {
  const g = m.vars.grommel;
  yield m.until(() => g.dead || g.removed);
  yield m.say('bram', 'Hij laat zijn tolkist vallen! Pak het goud, mannen.', { pause: false });
  yield m.say('joris', 'Sorry, Grommel. Je stempelkaart mag je houden.', { pause: false });
}

// across the river: an arrow out of the trees, with a note. The archer stays unseen (and out of reach) in the forest.
function* arrow(m) {
  const W = m.sim, joris = m.hero();
  // the tree it hits: one of the first trees north of Joris; the archer sits far behind it, in the forest
  const tree = W.trees.filter((t) => !t.dead && t.z < joris.z - 1)
    .map((t) => ({ t, d: hypot(t.x - joris.x, t.z - joris.z) })).filter((o) => o.d > 2.5)
    .sort((a, b) => a.d - b.d || a.t.i - b.t.i)[0].t;
  const dx = tree.x - joris.x, dz = tree.z - joris.z, l = hypot(dx, dz);
  const scout = m.spawn('spearthrower', 1, joris.x + (dx / l) * 13, joris.z + (dz / l) * 13, { tag: 'scout' });
  scout.invisT = W.time + 120;
  m.face(scout, joris);
  m.face(joris, { x: joris.x - dx, z: joris.z - dz });
  // from the side and a little behind him: Joris, and the tree beside him
  const ox = -dz / l - (dx / l) * 0.8, oz = dx / l - (dz / l) * 0.8;
  yield m.shot({ x: (joris.x + tree.x) / 2, z: (joris.z + tree.z) / 2, dist: 11, yaw: atan2(ox, oz), pitch: 0.38 });
  yield m.wait(0.5);
  W.fire(scout, { x: tree.x, z: tree.z, kind: 'tree' }, 'arrow', 0);
  yield m.wait(0.8);
  m.face(joris, tree);
  yield m.say(null, 'Fwiep! Een pijl, vlak naast Joris\' hoofd in een boom. Er zit een briefje aan.');
  yield m.say(null, '"Blijf uit ons woud, boomhakkers!"');
  yield m.say('joris', 'Boomhakkers? Wij komen alleen praten!');
  yield m.say('woud', 'Dat zeggen ze allemaal. En dan hebben ze ineens een bijl bij zich.');
  yield m.say('bram', 'Ik heb thuis wél een bijl, kapitein. Voor de open haard. Moet ik dat zeggen?');
  yield m.say('joris', 'Nee, Bram.');
  m.remove(m.alive('scout'));
}

export const parts = { DIFF, EDGE, GROMMEL };
