// Campaign, Akte I, missie 2: De Nacht van de Volle Maan (docs/campagne.md). Emberdal holds out for three nights
// while the wolves come out of the forest; on the third night the moon is full and they come as werewolves.
// What you learn: towers, defending, the day and the night, and the hero's spells.
import { buildCustomMap } from '../custommap.js';
import { NEUTRAL, DAY_LENGTH } from '../config.js';
import { nightAt } from '../daynight.js';
import { emberdal, VILLAGE, VEIN } from './m1.js';

// where the wolves come out of the forest: by the old mine, past the fields and in the south
const GATES = { mine: { x: 52, z: 44 }, fields: { x: 10, z: 57 }, south: { x: 35, z: 83 } };
const NIGHTS = 3;
// when night k (0, 1, 2) falls, and when its dawn comes (the night lets go)
const dusk = (k) => DAY_LENGTH * (0.6 - 0.05 + k);
const dawn = (k) => DAY_LENGTH * (0.96 - 0.05 + k);
// where the moonlight goes: far to the north-east, towards het Spiegelmeer
const MIRROR = { x: 112, z: -14 };

// per difficulty: gold to start with, Zilverklauw's health, and the packs of each night: [gate, wolves, werewolves,
// seconds after dusk] (on the third night: after the moon has risen, which leaves a short night)
const DIFF = {
  easy: { gold: 900, boss: 1500, packs: [
    [['mine', 2, 0, 20], ['fields', 2, 0, 50]],
    [['mine', 3, 0, 15], ['south', 2, 0, 40], ['fields', 2, 0, 65]],
    [['mine', 2, 1, 0], ['south', 2, 0, 15], ['fields', 2, 0, 30]],
  ] },
  normal: { gold: 700, boss: 2800, packs: [
    [['mine', 3, 0, 15], ['fields', 2, 0, 35], ['south', 2, 0, 55]],
    [['mine', 4, 0, 10], ['south', 3, 0, 30], ['fields', 3, 0, 50], ['mine', 2, 0, 70]],
    [['mine', 2, 2, 0], ['south', 2, 1, 12], ['fields', 2, 1, 24], ['mine', 0, 2, 36]],
  ] },
  hard: { gold: 600, boss: 4500, packs: [
    [['mine', 4, 0, 10], ['fields', 3, 0, 30], ['south', 3, 0, 50]],
    [['mine', 5, 0, 5], ['south', 5, 0, 20], ['fields', 5, 0, 35], ['mine', 4, 0, 50], ['south', 3, 0, 65]],
    [['mine', 3, 3, 0], ['south', 2, 3, 8], ['fields', 3, 2, 16], ['mine', 0, 4, 24], ['south', 2, 2, 32], ['fields', 0, 2, 40]],
  ] },
};

export default {
  id: 'm2',
  title: 'De Nacht van de Volle Maan',
  act: 1,
  n: 2,
  place: 'Emberdal bij nacht',
  blurb: 'Drie nachten lang komen de wolven uit het bos, en de derde nacht is het volle maan. Houd het dorp heel tot de zon opkomt.',
  map: () => buildCustomMap(emberdal({ vein: true, camps: false }), 'missie-2-emberdal'),
  players: [{ faction: 'koninkrijk' }, { faction: 'koninkrijk', name: 'Wolven', empty: true }],
  speakers: {
    joris: { name: 'Joris IJzerhart', unit: 'champion', pid: 0 },
    teun: { name: 'Boer Teun', unit: 'peasant', pid: 0 },
    stro: { name: 'Vogelverschrikker', unit: 'scarecrow', pid: 0 },
  },

  setup(m) {
    const W = m.sim, D = DIFF[m.diff] || DIFF.normal, P = W.players[0];
    P.gold = D.gold; P.lumber = 300;
    const keep = W.list.find((e) => e.owner === 0 && e.type === 'keep');
    m.vars.keep = keep;
    m.vars.farms = [m.build('farm', 0, keep.x + 7, keep.z + 2), m.build('farm', 0, keep.x - 7, keep.z + 4)];
    m.build('barracks', 0, keep.x + 1, keep.z - 8);
    const joris = m.hero();
    joris.title = 'Joris IJzerhart';
    const teun = W.list.find((e) => e.owner === 0 && e.d.worker);
    teun.title = 'Boer Teun';
    m.vars.teun = teun;
    m.cast('joris', joris);
    m.cast('teun', teun);
    // the new vein is just out of the village: the peasants start on it
    const vein = W.list.find((e) => e.kind === 'mine' && Math.hypot(e.x - VEIN.x, e.z - VEIN.z) < 3);
    if (vein) for (const u of W.list) if (u.owner === 0 && u.d.worker && u !== teun) W.orderGather(u, 'gold', vein.id);
  },

  // the morning: two wolves watch the village from the edge of the forest
  *intro(m) {
    const v = m.vars, joris = m.hero(), teun = v.teun, G = GATES.mine;
    const scouts = m.spawnGroup(['wolf', 'wolf'], NEUTRAL, 40, 55, { tag: 'scouts' });
    m.face(scouts, joris);
    m.place(teun, joris.x + 1.4, joris.z + 1.4);
    m.face(teun, joris);
    m.face(joris, teun);
    yield m.shot({ x: 41, z: 56, dist: 10, yaw: 2.4, pitch: 0.55 });
    m.shot({ x: 39, z: 57, dist: 12, yaw: 2.2, pitch: 0.6 }, 6);
    yield m.say(null, 'Een week nadat Dikke Dirk zijn hoed mocht houden.');
    yield m.say(null, 'De wolven van het woud komen elke nacht een stukje dichterbij.');
    m.walk(scouts, G.x, G.z);
    yield m.shot({ x: joris.x + 0.5, z: joris.z + 0.5, dist: 11, yaw: -0.5, pitch: 0.62 }, 3.5);
    yield m.talk([
      ['teun', 'Ze huilen elke nacht harder, Joris. En overmorgen is het volle maan.'],
      ['joris', 'Volle maan? Dan worden het weerwolven.'],
      ['teun', 'Gelukkig hebben we de vogelverschrikkers. Die komen \'s nachts tot leven en bewaken de boerderijen.'],
      ['joris', 'Dan bouwen we er torens bij. Drie nachten, Teun. Daarna is het voorbij.'],
    ]);
    m.remove(m.alive('scouts'));
  },

  *script(m) {
    const D = DIFF[m.diff] || DIFF.normal, v = m.vars;
    m.thread(lose(m));
    m.goal('tower', 'Bouw een wachttoren');
    m.goal('nights', `Houd het dorp drie nachten vol (nacht 1 van ${NIGHTS})`);
    m.thread(towers(m));
    for (let k = 0; k < NIGHTS; k++) {
      yield m.until(() => m.sim.time >= dusk(k) - 25);
      m.msg(k === NIGHTS - 1 ? 'De zon gaat onder. Vannacht is het volle maan!' : 'De zon gaat onder. Maak je klaar!');
      yield m.until(() => m.sim.time >= dusk(k));
      m.goal('nights', `Houd het dorp drie nachten vol (nacht ${k + 1} van ${NIGHTS})`);
      if (k === 0) yield m.say('teun', 'Joris, vergeet je Hamerslag niet: daarmee raak je een hele roedel tegelijk.', { pause: false });
      if (k === NIGHTS - 1) { yield* moonrise(m); m.thread(leader(m, D)); }
      const packs = m.thread(night(m, D.packs[k], k === NIGHTS - 1 ? m.sim.time : dusk(k)));
      if (k === 0) m.thread(owl(m));
      yield m.until(() => m.sim.time >= dawn(k));
      m.stop(packs);
      // at dawn the wolves go back into the forest (and the werewolves are wolves again)
      for (const u of m.alive('wolves')) if (u.type === 'werewolf') m.sim.morphUnit(u, 'wolf', 'transform');
      m.thread(retreat(m, m.alive('wolves')));
      if (k < NIGHTS - 1) m.msg(`De zon komt op. Nog ${NIGHTS - 1 - k} ${NIGHTS - 1 - k === 1 ? 'nacht' : 'nachten'}.`);
    }
    m.done('nights');
    yield m.talk([
      ['teun', 'De zon! We hebben het gehaald!'],
      ['joris', 'Maar die rode maan, en dat licht naar het Spiegelmeer... Iemand steelt het maanlicht, Teun.'],
      ['teun', 'Wie doet er nou zoiets?'],
      ['joris', 'Dat ga ik uitzoeken.'],
    ]);
    m.win('Emberdal heeft de volle maan overleefd. Maar wie tapt het maanlicht af?');
  },
};

// the village is lost with its keep
function* lose(m) {
  yield m.until(() => m.vars.keep.dead || m.vars.keep.removed);
  m.lose('De wolven hebben de burcht van Emberdal ingenomen.');
}

function* towers(m) {
  yield m.built('tower');
  m.done('tower');
  yield m.say('joris', 'Mooi. Een toren schiet ook als ik even niet kijk. Nog een paar erbij kan geen kwaad.', { pause: false });
}

// one night's packs, each from its gate at its time (seconds after t0), straight for the village
function* night(m, packs, t0) {
  const list = [...packs].sort((a, b) => a[3] - b[3]);
  for (const [gate, wolves, were, at] of list) {
    yield m.until(() => m.sim.time >= t0 + at);
    const G = GATES[gate];
    const pack = m.spawnGroup([...Array(were).fill('werewolf'), ...Array(wolves).fill('wolf')], NEUTRAL, G.x, G.z, { tag: 'wolves' });
    const keep = m.vars.keep;
    m.order(pack, 'amove', keep.x, keep.z);
    m.ping(G.x, G.z);
    if (at === list[0][3] || were + wolves >= 4) m.msg(were ? 'Weerwolven uit het bos!' : 'Wolven uit het bos!');
  }
}

// the first night: an owl calls, and the scarecrows lose their nerve for a moment
function* owl(m) {
  yield m.until(() => m.sim.time >= dusk(0) + 40);
  const straw = m.sim.list.filter((e) => e.type === 'scarecrow' && e.owner === 0 && !e.dead && !e.removed);
  if (!straw.length) return;
  m.cast('stro', straw[0]);
  yield m.say(null, 'Oehoe!', { pause: false });
  yield m.say('stro', 'Een UIL! Iedereen terug naar de boerderij!', { pause: false });
  for (const s of straw) { const f = m.ents(s.guardOf)[0]; if (f) m.walk(s, f.x, f.z + 2.2); }
  yield m.say('joris', 'Het zijn vogelverschrikkers... en ze zijn bang van uilen?', { pause: false });
}

// the third night: the full moon rises silver-red, and a thin beam of light runs from it to het Spiegelmeer
function* moonrise(m) {
  yield m.until(() => m.sim.moon > 0.8);
  for (const u of m.alive('wolves')) if (u.type === 'wolf') m.sim.morphUnit(u, 'werewolf', 'transform');
  m.sky({ moon: 'red', beam: MIRROR });
  const joris = m.hero() || m.vars.keep, teun = m.actor('teun');
  yield m.scene(function* (m) {
    // Joris and Teun look up
    if (teun) { m.place(teun, joris.x - 1.2, joris.z + 1); m.face(teun, MIRROR); }
    m.face(joris, MIRROR);
    yield m.shot({ x: joris.x, z: joris.z, dist: 9, yaw: 2.4, pitch: 0.45 });
    m.shot({ x: joris.x, z: joris.z, dist: 8, yaw: 2.2, pitch: 0.4 }, 5);
    yield m.say(null, 'De volle maan komt op. Maar ze is niet zilver, zoals altijd...');
    // high over the forest, looking north-east: the sky, and the beam
    yield m.shot({ x: 62, z: 30, dist: 48, yaw: -0.8, pitch: 0.13 });
    m.shot({ x: 66, z: 26, dist: 44, yaw: -0.76, pitch: 0.1 }, 9);
    yield m.say('joris', 'Ze wordt rood! En kijk daar: een straal licht, van de maan naar het Spiegelmeer.');
    yield m.say('teun', 'Iemand tapt het licht van de maan af?');
    yield m.say(null, 'In het bos huilt iets dat geen gewone wolf meer is.');
  });
}
// Zilverklauw, the leader of the pack, a while after the moon has risen
function* leader(m, D) {
  yield m.wait(18);
  const G = GATES.mine, keep = m.vars.keep;
  const boss = m.spawn('werewolf', NEUTRAL, G.x, G.z, { tag: 'wolves', title: 'Zilverklauw', hp: D.boss, big: 1.4 });
  m.order(boss, 'amove', keep.x, keep.z);
  m.ping(G.x, G.z);
  yield m.say('joris', 'Zilverklauw, de leider van de roedel! Houd hem weg van de burcht!', { pause: false });
}

// back into the forest, and gone
function* retreat(m, wolves) {
  if (!wolves.length) return;
  const by = (u) => Object.values(GATES).reduce((a, b) => (Math.hypot(u.x - a.x, u.z - a.z) < Math.hypot(u.x - b.x, u.z - b.z) ? a : b));
  const walks = wolves.map((u) => { const G = by(u); return m.walk(u, G.x, G.z, { max: 20 }); });
  yield m.all(...walks);
  for (const u of m.alive(wolves)) m.sim.emit({ type: 'poof', x: u.x, z: u.z });
  m.remove(wolves);
}

// for the tests: when the nights fall
export const timeline = { dusk, dawn, NIGHTS, DIFF, nightAt };
