// Campaign, Akte II, missie 5: Het Hof in de Schemer (docs/campagne.md). Joris and Hilde look for Koningin Morwen in het
// Maanhof, where it is always night: rings of moon mushrooms take you from glade to glade, and not everything you see
// is there (a moon mirror shows what is real). Then the shades come for her court, and you defend it with her knights.
// What you learn: het Maanhof (travelling between rings, illusions, the night's power). The twist: the moonlight runs
// along the ley lines to het Spiegelmeer, and that way is drawn only on the star charts of the Kingdom's court.
import { HERO_XP } from '../config.js';
import { valley, build } from './mapkit.js';
import { hypot } from '../dmath.js';

// the glades of the court, each walled in by the forest: you arrive in the south-west, the court is in the east
const START = { x: 15, z: 83 };
const GLADE_A = { x: 20, z: 45 }, GLADE_B = { x: 48, z: 18 }; // de Spiegelweide, de Koninginnenkring
const COURT = { x: 64, z: 60 }, PALACE = { x: 64, z: 60 };
// the rings of moon mushrooms: where each takes you (`fake`: an illusion, it is not there at all)
const RINGS = {
  s1: { x: 20, z: 78, to: 'a0', glade: START },
  a0: { x: 25, z: 50, to: 's1', glade: GLADE_A },
  a1: { x: 13, z: 48, fake: true, glade: GLADE_A },
  a2: { x: 27, z: 40, fake: true, glade: GLADE_A },
  a3: { x: 20, z: 37, to: 'b0', glade: GLADE_A },
  b0: { x: 44, z: 25, to: 'a3', glade: GLADE_B },
};
const MIRRORS = { A: { x: 13, z: 41, glade: GLADE_A }, B: { x: 41, z: 15, glade: GLADE_B } };
// Morwen and the two spiegelbeelden she hides between (the real one is the one the mirror leaves), across the glade
// from the mirror and its shades
const QUEENS = [{ x: 52, z: 12 }, { x: 56, z: 18, real: true }, { x: 52, z: 24 }];
// where the shades come out of the dark (far end of each path) and where they enter the court
const GATES = {
  N: { x: 78, z: 10, door: { x: 70, z: 43 }, name: 'noordpoort' },
  E: { x: 92, z: 54, door: { x: 82, z: 58 }, name: 'oostpoort' },
  S: { x: 54, z: 92, door: { x: 60, z: 78 }, name: 'zuidpoort' },
};
const MINE = { x: 54, z: 54 };
// a spot near a gate: `inn` cells from its door towards the palace, `side` cells to the right of that
function nearGate(g, inn, side) {
  const dx = PALACE.x - g.door.x, dz = PALACE.z - g.door.z, l = hypot(dx, dz);
  return { x: g.door.x + (dx / l) * inn - (dz / l) * side, z: g.door.z + (dz / l) * inn + (dx / l) * side };
}

// per difficulty: the shades at the mirror and in an illusion; Morwen's court (gold, lumber, troops, towers); the
// waves (seconds to get ready, seconds between them, [gate, shades] per wave) and the last one (shades at every gate,
// and the Vale Schim's health)
const DIFF = {
  easy: {
    guards: 2, ambush: 0, gold: 600, lumber: 400, knights: 5, dancers: 3, fairies: 2, towers: 3, prep: 80, every: 60,
    waves: [[['N', 4]], [['E', 6]], [['S', 7]], [['N', 5], ['S', 5]], [['E', 6], ['N', 6]]], last: 5, lord: 1800,
  },
  normal: {
    guards: 3, ambush: 1, gold: 450, lumber: 300, knights: 4, dancers: 3, fairies: 2, towers: 2, prep: 70, every: 55,
    waves: [[['N', 9]], [['E', 14]], [['S', 15]], [['N', 12], ['S', 12]], [['E', 15], ['N', 14]]], last: 12, lord: 2600,
  },
  hard: {
    guards: 4, ambush: 2, gold: 350, lumber: 200, knights: 3, dancers: 2, fairies: 1, towers: 1, prep: 60, every: 50,
    waves: [[['N', 12]], [['E', 16]], [['S', 19]], [['N', 14], ['S', 14]], [['E', 17], ['N', 17]]], last: 16, lord: 3200,
  },
};
const GIGGLES = ['Hihi. Mis!', 'Bijna. Maar nee.', 'Dat was ik niet. Kijk nog eens.', 'Een spiegelbeeld, kampioen.'];

export function maanhof() {
  const c = (x, z, r) => ({ c: [x, z], r }), path = (a, b, w = 2.4) => ({ a, b, w });
  return valley({
    name: 'Het Maanhof', landscape: 'zomer', seed: 31, forest: 8, hills: 3.6, plateauTrees: 0.3,
    open: [
      c(START.x, START.z, 7), c(GLADE_A.x, GLADE_A.z, 11), c(GLADE_B.x, GLADE_B.z, 10), // the glades: closed in by the forest
      c(COURT.x, COURT.z, 19),                                                            // the court
      ...Object.values(GATES).flatMap((g) => [path([g.door.x, g.door.z], [g.x, g.z]), c(g.x, g.z, 4)]), // its three ways out, into the dark
    ],
    starts: [START, GATES.N, COURT],
    mines: [MINE],
    clear: [...Object.values(RINGS).map((r) => ({ x: r.x, z: r.z, r: 2.5 })), ...Object.values(MIRRORS).map((p) => ({ ...p, r: 2.5 })), ...QUEENS.map((q) => ({ ...q, r: 2 }))],
  });
}

const heroes = (m) => m.sim.list.filter((e) => e.owner === m.me && e.kind === 'unit' && e.d.hero && !e.dead && !e.removed);
const near = (a, b, r) => hypot(a.x - b.x, a.z - b.z) < r;

export default {
  id: 'm5',
  title: 'Het Hof in de Schemer',
  act: 2,
  n: 5,
  place: 'Het Maanhof',
  blurb: 'Zoek met Joris en Hilde Koningin Morwen in het Maanhof, waar het altijd nacht is. Reis van ring naar ring, laat je niet beetnemen door spiegelbeelden, en verdedig daarna haar hof tegen de schimmen.',
  map: () => build(maanhof(), 'missie-5-maanhof'),
  // you play het Maanhof from the start (its court is yours later); Morwen's own seat is your ally
  players: [{ faction: 'maanhof', empty: true }, { faction: 'koninkrijk', name: 'De Schimmen', empty: true }, { faction: 'maanhof', name: 'Het Maanhof', empty: true }],
  lose: false, // (no buildings at first: the script says when it is lost)
  speakers: {
    joris: { name: 'Joris IJzerhart', unit: 'champion', pid: 0 },
    hilde: { name: 'Hilde Zwijnhoeder', unit: 'boarmaster', pid: 0 },
    morwen: { name: 'Koningin Morwen', unit: 'twilightqueen', pid: 3 },
  },

  setup(m) {
    const W = m.sim, D = DIFF[m.diff] || DIFF.normal;
    W.players[0].team = W.players[3].team = 7;
    W.players[0].gold = W.players[0].lumber = 0;
    m.night(true);
    // Joris and Hilde (with Knorbert), heroes who have seen a thing or two by now
    const joris = m.spawn('champion', 0, START.x - 2, START.z + 2, { title: 'Joris IJzerhart', tag: 'heroes' });
    const hilde = m.spawn('boarmaster', 0, START.x + 1, START.z + 3, { title: 'Hilde Zwijnhoeder', tag: 'heroes' });
    veteran(m, joris, 3, ['slam', 'bless']);
    veteran(m, hilde, 3, ['rush', 'balm']);
    m.cast('joris', joris);
    m.cast('hilde', hilde);
    // the rings, the mirrors, and the shades that hold the mirrors
    m.vars.rings = {};
    for (const [k, r] of Object.entries(RINGS)) {
      const e = m.landmark('moonring', r.x, r.z, {
        name: 'Maanring', desc: 'Een kring van maanpaddenstoelen. Stap erin met een held, en het hof brengt je ergens anders heen.', size: 2, height: 0.7,
      }, { walk: true, tag: r.fake ? 'illusions' : 'rings' });
      m.vars.rings[k] = { ...r, key: k, e, ready: 0 };
    }
    for (const p of Object.values(MIRRORS)) {
      m.landmark('mirrorstone', p.x, p.z, { name: 'Maanspiegel', desc: 'Een spiegel van maanzilver. Hij laat alleen zien wat echt is.', size: 2, height: 2.5 });
    }
    for (const p of Object.values(MIRRORS)) for (let k = 0; k < D.guards; k++) m.spawn('shade', 1, p.x + 2 + (k % 2) * 1.3, p.z + 1.5 + (k >> 1) * 1.3, { home: true, tag: 'guards' });
    // Morwen between her spiegelbeelden (the real one last: the court's record of its queen is hers). She hides from
    // the shades under her veil: they do not see her, you (her ally) do
    for (const q of QUEENS.filter((x) => !x.real)) {
      const u = m.spawn('twilightqueen', 3, q.x, q.z, { title: 'Koningin Morwen', tag: 'illusions' });
      u.illusion = true; u.expire = Infinity; u.invisT = Infinity; u.calm = true;
      m.tag('queens', u);
    }
    const q = QUEENS.find((x) => x.real);
    m.vars.morwen = m.spawn('twilightqueen', 3, q.x, q.z, { title: 'Koningin Morwen', tag: 'queens' });
    Object.assign(m.vars.morwen, { invulnerable: true, invisT: Infinity, calm: true });
    m.vars.tricks = 0;
    m.vars.trips = 0;
  },

  // the edge of het Maanhof: night falls, and the rings light up
  *intro(m) {
    const joris = m.actor('joris'), hilde = m.actor('hilde'), s1 = RINGS.s1;
    yield m.shot({ x: START.x + 2, z: START.z - 2, dist: 15, yaw: 0.6, pitch: 0.55 });
    m.shot({ x: START.x + 3, z: START.z - 3, dist: 11, yaw: 0.3, pitch: 0.48 }, 9);
    yield m.say(null, 'Het Maanhof. Overdag is hier niets dan bos. Maar als het donker wordt, gaan de paddenstoelringen gloeien.');
    yield m.say(null, 'En hier wordt het altijd donker.');
    m.walk(joris, s1.x - 2.5, s1.z + 2, { face: s1 });
    m.walk(hilde, s1.x - 0.5, s1.z + 3, { face: s1 });
    yield m.say('hilde', 'Hier woont de koningin? Ik zie alleen paddenstoelen.');
    yield m.say('joris', 'Paddenstoelen die gloeien. Dat is al heel wat.');
    yield m.shot({ x: s1.x, z: s1.z, dist: 8, yaw: 0.4, pitch: 0.5 }, 2);
    yield m.say('morwen', 'Wie de koningin wil zien, moet eerst leren kijken.');
    yield m.say('hilde', 'Wie zei dat?');
    yield m.say('joris', 'De paddenstoelen?');
  },

  *script(m) {
    const D = DIFF[m.diff] || DIFF.normal;
    m.thread(fallen(m));
    // looking for the queen: rings, mirrors, spiegelbeelden
    m.goal('queen', 'Vind Koningin Morwen in het Maanhof');
    for (const k of Object.keys(RINGS)) m.thread(ring(m, k));
    for (const p of Object.values(MIRRORS)) m.thread(mirror(m, p));
    m.thread(queens(m, D));
    m.ping(RINGS.s1.x, RINGS.s1.z);
    yield m.say('hilde', 'Die ring gloeit. Zullen we erin stappen? Met een held, bedoel ik.', { pause: false });
    yield m.until(() => heroes(m).some((h) => near(h, GLADE_A, 12)));
    m.goal('mirror', 'Tip: kijk met een held in een maanspiegel', { optional: true });
    yield m.say('joris', 'Nog meer ringen. En een spiegel. Welke ring is de goede?', { pause: false });
    yield m.say('hilde', 'En wat zijn dát voor schaduwen?', { pause: false });
    yield m.until(() => m.vars.found);
    m.done('queen');
    yield m.scene(court);
    // the court
    const waves = [...D.waves, 'last'], n = waves.length;
    m.thread(function* () { yield m.killed(m.vars.palace); m.lose('Het paleis van de koningin is gevallen.'); }());
    m.goal('court', `Verdedig het hof tegen de schimmen (golf 1 van ${n})`);
    m.goal('palace', 'Het paleis van Morwen mag niet vallen');
    yield m.say('morwen', 'Hier is het altijd nacht. In het donker zijn mijn ridders sneller en sterker.', { pause: false });
    yield m.wait(D.prep);
    for (let k = 0; k < n; k++) {
      m.goal('court', k < n - 1 ? `Verdedig het hof tegen de schimmen (golf ${k + 1} van ${n})` : 'Verdedig het hof tegen de schimmen (de laatste golf)');
      if (waves[k] === 'last') {
        const lord = m.spawn('shadelord', 1, GATES.E.x, GATES.E.z, { title: 'De Vale Schim', hp: D.lord, tag: 'wave' });
        m.order(lord, 'amove', PALACE.x, PALACE.z);
        for (const g of Object.keys(GATES)) wave(m, g, D.last, false);
        m.ping(GATES.E.door.x, GATES.E.door.z);
        yield m.say('morwen', 'Daar is hun aanvoerder: de Vale Schim. Ze komen van alle kanten tegelijk!', { pause: false });
      } else {
        for (const [g, c] of waves[k]) wave(m, g, c, true);
        if (k === 0) yield m.say('morwen', 'Daar zijn ze. Houd ze weg van mijn paleis!', { pause: false });
        if (k === 1) m.thread(moonPath(m));
        if (k === 2) yield m.say('morwen', 'Mijn spiegeldanseressen maken spiegelbeelden. Een schim weet het verschil niet.', { pause: false });
        yield m.wait(D.every);
      }
    }
    yield m.killed('wave');
    m.done('court');
    m.done('palace');
    yield m.scene(leylines);
    m.win('Het Maanhof sluit zich aan. Maar wie heeft de sterrenkaarten gelezen?');
  },
};

// a hero who has come a long way already: a level, and its first spells learned
function veteran(m, u, level, spells) {
  m.sim.gainXp(u, HERO_XP[level - 1]);
  const R = m.sim.players[u.owner].heroes[u.type];
  for (const k of spells) { R.skill[k] = (R.skill[k] || 0) + 1; R.pts--; }
}

// gone in a puff of moonlight
function vanish(m, e) {
  m.sim.emit({ type: 'poof', x: e.x, z: e.z });
  m.remove(e);
}

// a ring: a hero steps in, and everyone of yours around it goes to the other ring (a fake one: a giggle, and gone)
function* ring(m, key) {
  const R = m.vars.rings[key];
  for (;;) {
    // (a right click on the ring walks a hero to its middle; one at its edge is in, too)
    yield m.until(() => R.e.removed || (m.sim.time >= R.ready && heroes(m).some((h) => near(h, R, 2))));
    if (R.e.removed || m.vars.found) return;
    if (R.fake) { trick(m, R.e); return; }
    travel(m, R, m.vars.rings[R.to]);
  }
}
function travel(m, from, to) {
  const W = m.sim;
  const us = W.list.filter((u) => u.owner === m.me && u.kind === 'unit' && !u.dead && !u.removed && near(u, from, 7));
  W.emit({ type: 'teleport', x: from.x, z: from.z });
  // they come out on the glade's side of the ring, side by side
  const a0 = Math.atan2(to.glade.z - to.z, to.glade.x - to.x);
  us.forEach((u, k) => {
    const a = a0 + (k - (us.length - 1) / 2) * 0.5;
    m.place(u, to.x + Math.cos(a) * 2.6, to.z + Math.sin(a) * 2.6);
  });
  W.emit({ type: 'teleport', x: to.x, z: to.z });
  from.ready = to.ready = W.time + 2.5;
  m.vars.trips++;
  m.camera(to.x, to.z, { time: 0.5 });
}

// an illusion has fooled you: Morwen giggles, and on the harder levels a shade was hiding in it
function trick(m, e) {
  const D = DIFF[m.diff] || DIFF.normal, at = { x: e.x, z: e.z };
  vanish(m, e);
  m.say('morwen', GIGGLES[m.vars.tricks++ % GIGGLES.length], { pause: false });
  const h = heroes(m).sort((a, b) => hypot(a.x - at.x, a.z - at.z) - hypot(b.x - at.x, b.z - at.z))[0];
  for (let k = 0; k < D.ambush && h; k++) {
    const u = m.spawn('shade', 1, at.x + (k - 0.5) * 1.6, at.z - 1.2, { tag: 'ambush' });
    m.order(u, 'amove', h.x, h.z);
  }
}

// a moon mirror: a hero in front of it, and every spiegelbeeld in its glade fades away
function* mirror(m, p) {
  yield m.until(() => heroes(m).some((h) => near(h, p, 3)));
  const fakes = m.alive('illusions').filter((e) => near(e, p.glade, 14));
  if (!fakes.length) return;
  m.done('mirror');
  m.say(p === MIRRORS.A ? 'joris' : 'hilde', p === MIRRORS.A ? 'Kijk, in de spiegel! Niet alles wat hier staat, staat er echt.' : 'In de spiegel staat er maar één!', { pause: false });
  for (const e of fakes) {
    if (e.removed) continue;
    vanish(m, e);
    yield m.wait(0.6);
  }
  const real = p === MIRRORS.A ? RINGS.a3 : QUEENS.find((q) => q.real);
  m.ping(real.x, real.z);
}

// the three queens: walk up to a spiegelbeeld and it is gone; walk up to Morwen and she is found
function* queens(m) {
  for (;;) {
    let hit = null;
    yield m.until(() => { hit = m.alive('queens').find((q) => heroes(m).some((h) => near(h, q, 3))); return !!hit; });
    if (hit === m.vars.morwen) { m.vars.found = true; return; }
    trick(m, hit);
  }
}

// a hero falls: before the court is yours there is nowhere to wake them (both gone: lost); after, there is
function* fallen(m) {
  for (;;) {
    const e = yield m.event('heroDied', (ev) => ev.p === m.me);
    if (!m.vars.palace) {
      if (!heroes(m).length) { m.lose('Joris en Hilde zijn gevallen.'); return; }
      m.msg('Een held is gevallen! Zodra je het hof van Morwen vindt, staat hij weer op.');
    } else m.msg(`${e.unit === 'twilightqueen' ? 'Morwen' : e.unit === 'boarmaster' ? 'Hilde' : 'Joris'} is gevallen! Wek de held weer op in het paleis.`);
  }
}

// the shades: a band out of the dark at a gate. They put out the light first (the lantern house at that gate), and
// then they go for the palace.
function wave(m, g, n, ping) {
  const G = GATES[g], L = G.lantern && !G.lantern.dead && !G.lantern.removed ? G.lantern : null;
  const band = m.spawnGroup(Array(n).fill('shade'), 1, G.x, G.z, { tag: 'wave' });
  m.order(band, 'amove', L ? L.x : PALACE.x, L ? L.z : PALACE.z);
  m.msg(`Schimmen bij de ${G.name}!`);
  if (ping) m.ping(G.door.x, G.door.z);
  if (L) m.thread(function* () {
    yield m.until(() => L.dead || L.removed || band.every((u) => u.dead || u.removed || (u.order.type === 'idle' && Math.hypot(u.x - L.x, u.z - L.z) < 6)));
    if (L.dead || L.removed) m.msg(`De schimmen hebben de lantaarn bij de ${G.name} gedoofd.`, m.me);
    m.order(band, 'amove', PALACE.x, PALACE.z);
  }());
}

// the second wave comes from elsewhere: the Maanpad
function* moonPath(m) {
  m.goal('path', 'Tip: reis met het Maanpad van ring naar ring', { optional: true });
  yield m.say('morwen', 'Nu komen ze uit het oosten. Neem het Maanpad: zet je troepen bij het paleis of een ring, en stap naar de ring bij de poort.', { pause: false });
  yield m.event('teleport');
  m.done('path');
}

// Morwen is found: three minutes of riddles, and then her court
function* court(m) {
  const W = m.sim, D = DIFF[m.diff] || DIFF.normal, old = m.vars.morwen;
  for (const e of m.alive('illusions')) vanish(m, e);
  m.remove('ambush');
  const [joris, hilde] = [m.actor('joris'), m.actor('hilde')];
  for (const h of heroes(m)) m.face(h, old);
  m.face(old, hilde || joris);
  m.cast('morwen', old);
  // (between her and the two of them)
  const hs = heroes(m), mid = { x: (old.x + hs.reduce((a, h) => a + h.x, 0)) / (hs.length + 1), z: (old.z + hs.reduce((a, h) => a + h.z, 0)) / (hs.length + 1) };
  yield m.shot({ x: mid.x, z: mid.z, dist: 8, yaw: 0.3, pitch: 0.45 });
  yield m.say('morwen', 'Jullie hebben leren kijken. Dat kunnen de meeste mensen niet.');
  yield m.say('joris', 'Majesteit! We komen u om hulp vragen. Iemand tapt de magie af uit de leylijnen.');
  yield m.say('morwen', 'De maan geeft, de maan neemt. Wat stroomt, stroomt ergens heen, en wie drinkt, heeft dorst.');
  yield m.say('morwen', 'De uil is nooit te laat, maar wel eens te vroeg. En een spiegel die liegt, is een raam.');
  yield m.say(null, 'Zo gaat het drie minuten door.');
  yield m.say('morwen', '...en daarom draagt de egel zijn eigen kussen.');
  yield m.say('hilde', 'Kan iemand dit vertalen?');
  yield m.say('joris', 'Ik denk dat ze ja zei.');
  yield m.say('morwen', 'Ja.');
  yield m.say('morwen', 'Maar eerst mijn hof. De schimmen komen, uit het donker waar het maanlicht heen stroomt. Volg mij.');
  // her court, which is yours to defend now; and Morwen herself goes with you
  W.emit({ type: 'teleport', x: old.x, z: old.z });
  m.remove(old);
  buildCourt(m, D);
  const morwen = m.spawn('twilightqueen', 0, PALACE.x - 1, PALACE.z + 4, { title: 'Koningin Morwen', tag: 'heroes' });
  veteran(m, morwen, 3, ['starfall', 'moonwell']);
  m.cast('morwen', morwen);
  for (const [k, type] of [['joris', 'champion'], ['hilde', 'boarmaster']]) {
    const u = m.actor(k) || m.spawn(type, 0, PALACE.x, PALACE.z + 4, { title: k === 'joris' ? 'Joris IJzerhart' : 'Hilde Zwijnhoeder', tag: 'heroes' });
    m.cast(k, u);
  }
  m.place(m.actor('joris'), PALACE.x - 3, PALACE.z + 5);
  m.place(m.actor('hilde'), PALACE.x + 1.5, PALACE.z + 5);
  for (const k of ['joris', 'hilde', 'morwen']) W.emit({ type: 'teleport', x: m.actor(k).x, z: m.actor(k).z });
  yield m.shot({ x: COURT.x, z: COURT.z, dist: 26, yaw: 0.3, pitch: 0.7 });
  m.shot({ x: PALACE.x, z: PALACE.z + 2, dist: 18, yaw: 0.15, pitch: 0.6 }, 8);
  yield m.say(null, 'Het Hof in de Schemer: paddenstoelen zo hoog als torens, en lantaarns die nooit uitgaan.');
  yield m.say('morwen', 'Mijn ridders en danseressen luisteren nu naar jullie. Houd mijn paleis overeind.');
  yield m.say('hilde', 'Eindelijk iets wat ik snap.');
}

function buildCourt(m, D) {
  const W = m.sim, P = W.players[0];
  P.gold = D.gold; P.lumber = D.lumber;
  m.vars.palace = m.build('mushroompalace', 0, PALACE.x, PALACE.z, { tag: 'court' });
  m.build('thorncourt', 0, PALACE.x - 7, PALACE.z + 2, { tag: 'court' });
  m.build('dreamgarden', 0, PALACE.x + 2, PALACE.z + 7, { tag: 'court' });
  // at each gate a ring of the Maanpad and a lantern house (the shades come for the light first), and a tower
  const gates = Object.values(GATES);
  for (const g of gates) {
    const r = nearGate(g, 4, 3), l = nearGate(g, 4, -3.5);
    m.build('fairyring', 0, r.x, r.z, { tag: 'court' });
    g.lantern = m.build('lanternhouse', 0, l.x, l.z, { tag: 'court' });
  }
  for (let k = 0; k < D.towers; k++) { const p = nearGate(gates[k], 1.5, 0); m.build('moontower', 0, p.x, p.z, { tag: 'court' }); }
  const types = [...Array(D.knights).fill('thornknight'), ...Array(D.dancers).fill('mirrordancer'), ...Array(D.fairies).fill('dewfairy')];
  types.forEach((t, k) => m.spawn(t, 0, PALACE.x - 3 + (k % 5) * 1.5, PALACE.z + 4 + Math.floor(k / 5) * 1.5, { tag: 'troops' }));
  const mine = W.list.find((e) => e.kind === 'mine');
  const wisps = [0, 1, 2, 3, 4].map((k) => m.spawn('wisp', 0, PALACE.x - 4 - (k % 3), PALACE.z - 3 - (k >> 1), {}));
  if (mine) W.issue(0, { c: 'gather', ids: wisps.map((u) => u.id), target: mine.id });
  W.updFood?.();
}

// the shades are beaten: Morwen shows where the moonlight goes, and who could know that way
function* leylines(m) {
  const morwen = m.actor('morwen') || m.hero(m.me, 'twilightqueen'), joris = m.actor('joris'), hilde = m.actor('hilde');
  // (the troops step aside: the three of them in front of the palace)
  for (const u of m.sim.list) {
    if (u.owner === m.me && u.kind === 'unit' && !u.d.hero && !u.dead && !u.removed && hypot(u.x - PALACE.x, u.z - PALACE.z - 4.5) < 7) m.place(u, u.x + 8, u.z + 4);
  }
  for (const [u, dx] of [[morwen, -1], [joris, -3.5], [hilde, 1.5]]) if (u) m.place(u, PALACE.x + dx, PALACE.z + 4.5);
  if (morwen) for (const u of [joris, hilde]) if (u) m.face(u, morwen);
  yield m.shot({ x: PALACE.x - 1, z: PALACE.z + 4, dist: 10, yaw: 0.25, pitch: 0.45 });
  yield m.say('morwen', 'Ze zijn weg. Voor nu. Kijk, daarom komen ze.');
  m.sky({ beam: { x: PALACE.x - 3, z: PALACE.z + 1 }, drain: { x: PALACE.x - 3, z: PALACE.z + 1, tx: PALACE.x - 40, tz: PALACE.z - 12 } });
  yield m.shot({ x: PALACE.x - 8, z: PALACE.z, dist: 16, yaw: 0.9, pitch: 0.55 }, 2.5);
  yield m.say(null, 'Een dunne straal maanlicht valt op het hof, en stroomt meteen weer weg: langs een leylijn, naar het westen. Naar het Spiegelmeer.');
  yield m.say('morwen', 'Het maanlicht stroomt langs de leylijnen naar het Spiegelmeer. Wie het zo laat stromen, kent de weg die het licht neemt.');
  yield m.say('morwen', 'En die weg staat maar op één plek getekend: op de sterrenkaarten van jullie hof, kampioen.');
  yield m.shot({ x: PALACE.x - 1, z: PALACE.z + 4, dist: 8, yaw: -0.3, pitch: 0.45 }, 1.5);
  yield m.say('joris', 'De sterrenkaarten? Daar mag niemand aankomen. Behalve Meester Sibrand.');
  yield m.say('hilde', 'Wie is Meester Sibrand?');
  yield m.say('joris', 'Mijn leermeester. De aardigste man van het hele hof. Die zou nooit...');
  yield m.say('morwen', 'Aardige mannen hebben soms de langste schaduw.');
}

export const parts = { DIFF, RINGS, MIRRORS, QUEENS, GATES, PALACE, START, GLADE_A, GLADE_B };
