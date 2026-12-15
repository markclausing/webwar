// Campaign, Akte III, missie 7: Onder de Askam (docs/campagne.md). Joris and Hilde go into the volcano of het
// Smidsvolk, where the forges have gone cold: Sibrand has locked the fire spirit of the Askam in a lantern, and his
// guards have bound the smiths' own steam golems with pale runes. Two heroes cannot get past a golem, but the
// dwaallichtjes that Morwen gave them can: nobody of Sibrand's sees a little light. A wisp that reaches one of the old
// mine shafts opens it, and through the shafts the heroes go under the guards. Freed, the fire spirit lights the forges
// again, and Vuurbaard Gorm and his folk defend the Grote Smidse with you.
// What you learn: het Smidsvolk (tunnels, steam golems, fuse throwers). The twist: Gorm had to forge the crown, and
// Sibrand has turned Koning Otto into a teapot.
import { HERO_XP } from '../config.js';
import { valley, build } from './mapkit.js';
import { hypot } from '../dmath.js';

// the halls of the Askam: you come in by the Askampoort in the south-west; the Kolengang goes north to the Ertshal; from
// there a gallery runs north-east to the Sintelhal (a lava pool, cannon towers) and on to the Lantaarnhal, where the
// lantern hangs. The Grote Smidse is the great hall in the middle, behind iron gates until the fire spirit is free.
const START = { x: 14, z: 84 };
const ERTS = { x: 19, z: 44 };
const SINTEL = { x: 48, z: 26 };
const LANTERN_HALL = { x: 77, z: 17 };
const LANTERN = { x: 80, z: 14 };
const FORGE = { x: 60, z: 66 };
const MINE = { x: 71, z: 73 };
// the old mine shafts: the first is open (at the gate), the others a wisp has to reach first
const SHAFTS = [{ x: 19, z: 79 }, { x: 12, z: 39 }, { x: 63, z: 15 }];
// the steam golems that guard the Kolengang, and the one that walks to and fro in the Sintelhal
const KOLEN_GUARDS = [{ x: 14.5, z: 64 }, { x: 16.5, z: 65.5 }, { x: 15, z: 67 }];
const PATROL = [{ x: 40, z: 21 }, { x: 53, z: 21 }]; // (its east end well away from the shaft by the Lantaarnhal)
// Sibrand's cannon towers in the Sintelhal (in their light even a wisp is seen), along its south side
const TOWERS = [{ x: 43, z: 33 }, { x: 53, z: 33 }, { x: 48, z: 37 }];
const POOL = { x: 48, z: 27 };
// the iron gates that close the Grote Smidse off, and the galleries behind them
const GATES = {
  W: { x: 36, z: 55, from: ERTS, door: { x: 46, z: 61 }, name: 'westgang' },
  N: { x: 72, z: 36, from: LANTERN_HALL, door: { x: 67, z: 51 }, name: 'noordgang' },
};
// where Sibrand's men come from in the second part (the far end of a gallery), and where they enter the hall
const FRONTS = {
  W: { x: ERTS.x + 2, z: ERTS.z + 2, door: GATES.W.door, name: 'westgang' },
  N: { x: LANTERN_HALL.x - 2, z: LANTERN_HALL.z + 4, door: GATES.N.door, name: 'noordgang' },
  E: { x: 91, z: 56, door: { x: 75, z: 63 }, name: 'Diepe Gang' },
};

// per difficulty. Part 1: the heroes' level, wisps, the shades by the lantern (and the ones that come when it is hit),
// the lantern's health, the towers in the Sintelhal, and the alarm (shades that come when a golem sees a hero).
// Part 2: gold, lumber, Gorm's troops, seconds to get ready and between the waves, the waves ([front, men] each), and
// the last one (men at every front, and the captain's health). `rally`: Gorm sends idle troops at whoever hits the forge.
const DIFF = {
  easy: {
    level: 5, wisps: 3, guards: 3, help: 2, lantern: 900, towers: 1, alarm: 0,
    gold: 700, lumber: 500, hammers: 5, fuses: 4, smiths: 2, golems: 2, prep: 75, every: 60, rally: true,
    waves: [[['W', 5]], [['E', 6]], [['N', 7]], [['W', 5], ['E', 5]]], last: 4, captain: 1600,
  },
  normal: {
    level: 5, wisps: 3, guards: 4, help: 3, lantern: 1200, towers: 2, alarm: 3,
    gold: 550, lumber: 400, hammers: 4, fuses: 3, smiths: 1, golems: 2, prep: 65, every: 55,
    waves: [[['W', 8]], [['E', 10]], [['N', 12]], [['W', 9], ['E', 9]], [['N', 9], ['W', 9]]], last: 8, captain: 2600,
  },
  hard: {
    level: 4, wisps: 3, guards: 6, help: 4, lantern: 1500, towers: 3, alarm: 5,
    gold: 450, lumber: 300, hammers: 3, fuses: 3, smiths: 1, golems: 1, prep: 55, every: 50,
    waves: [[['W', 10]], [['E', 13]], [['N', 15]], [['W', 12], ['E', 12]], [['N', 12], ['W', 12]]], last: 11, captain: 3400,
  },
};

export function askam() {
  const c = (x, z, r) => ({ c: [x, z], r }), path = (a, b, w = 2.3) => ({ a, b, w });
  return valley({
    name: 'De Askam', landscape: 'askam', seed: 71, forest: 2.5, hills: 4.6, plateauTrees: 0,
    open: [
      c(START.x, START.z, 8), path([14, 78], [17, 50]),                         // the Askampoort and the Kolengang
      c(ERTS.x, ERTS.z, 9), path([26, 40], [40, 30]),                           // the Ertshal, and on to the Sintelhal
      c(SINTEL.x, SINTEL.z, 11), path([57, 22], [70, 18]), c(SHAFTS[2].x, SHAFTS[2].z, 2.6), // (a niche for the shaft)
      c(LANTERN_HALL.x, LANTERN_HALL.z, 9),
      c(FORGE.x, FORGE.z, 16),                                                  // the Grote Smidse
      path([25, 48], [GATES.W.door.x, GATES.W.door.z], 2.4),                    // the galleries into it
      path([76, 25], [GATES.N.door.x, GATES.N.door.z], 2.4),
      path([FRONTS.E.door.x, FRONTS.E.door.z], [FRONTS.E.x, FRONTS.E.z], 2.4),
    ],
    dirt: [path([60, 60], [60, 72], 3), c(FORGE.x, FORGE.z, 5)],
    sea: { deep: [c(POOL.x, POOL.z, 2.6), c(52, 77, 2.4), c(24, 88, 1.8)], beach: 1.5 }, // lava: in the Sintelhal, in the hall, by the gate
    starts: [START, SINTEL, FORGE],
    mines: [MINE],
    clear: [...SHAFTS.map((p) => ({ ...p, r: 2.5 })), { ...LANTERN, r: 3 }],
  });
}

const near = (a, b, r) => hypot(a.x - b.x, a.z - b.z) < r;
const heroes = (m) => m.sim.list.filter((e) => e.owner === m.me && e.kind === 'unit' && e.d.hero && !e.dead && !e.removed);
const mine = (m) => m.sim.list.filter((e) => e.owner === m.me && e.kind === 'unit' && !e.dead && !e.removed && !e.inside);
const forge = (m) => m.vars.forge && !m.vars.forge.dead && !m.vars.forge.removed ? m.vars.forge : null;

export default {
  id: 'm7',
  title: 'Onder de Askam',
  act: 3,
  n: 7,
  place: 'De Askam',
  blurb: 'Sluip met Joris en Hilde door de mijngangen van de vulkaan, bevrijd de vuurgeest uit de lantaarn van Sibrand, en verdedig daarna met het Smidsvolk de Grote Smidse.',
  map: () => build(askam(), 'missie-7-askam'),
  // you play het Smidsvolk from the start (its tunnels are yours); Sibrand's guards are player 1, and the smiths in
  // their cold forge are your ally (seat 2, player 3) until they join you
  players: [{ faction: 'smidsvolk', empty: true }, { faction: 'smidsvolk', name: 'De Vale Wacht', empty: true }, { faction: 'smidsvolk', name: 'Het Smidsvolk', empty: true }],
  lose: false, // (no buildings at first: the script says when it is lost)
  food: (m) => !!m.vars.forge, // (no food to count until the smiths are yours)
  speakers: {
    joris: { name: 'Joris IJzerhart', unit: 'champion', pid: 0 },
    hilde: { name: 'Hilde Zwijnhoeder', unit: 'boarmaster', pid: 0 },
    gorm: { name: 'Vuurbaard Gorm', unit: 'firebeard', pid: 0 },
    geest: { name: 'De vuurgeest', unit: 'firespirit', pid: null },
  },

  setup(m) {
    const W = m.sim, D = DIFF[m.diff] || DIFF.normal, P = W.players[0];
    W.players[0].team = W.players[3].team = 7;
    P.gold = P.lumber = 0;
    m.hold('Diep in de Askam is het nooit dag en nooit nacht.');
    // Joris and Hilde, and the little lights Morwen gave them
    const joris = m.spawn('champion', 0, START.x + 1, START.z + 2, { title: 'Joris IJzerhart', tag: 'heroes' });
    const hilde = m.spawn('boarmaster', 0, START.x + 3, START.z + 3, { title: 'Hilde Zwijnhoeder', tag: 'heroes' });
    veteran(m, joris, D.level, ['slam', 'bless', 'slam', 'bless']);
    veteran(m, hilde, D.level, ['rush', 'balm', 'rush', 'balm']);
    m.cast('joris', joris);
    m.cast('hilde', hilde);
    for (let k = 0; k < D.wisps; k++) wisp(m, START.x - 1 + k * 1.2, START.z + 4.5);
    // the old shafts: the one at the gate is open, the others are boarded up
    m.vars.shafts = SHAFTS.map((p, k) => (k === 0 ? m.build('tunnel', 0, p.x, p.z, { tag: 'shafts' }) : m.landmark('oldshaft', p.x, p.z, {
      name: 'Oude schacht', desc: 'Een oude schacht van de mijnwerkers, lang geleden dichtgetimmerd. Een dwaallicht vindt er de weg in, en dan is hij van jou.', size: 2, height: 1.6,
    })));
    // Sibrand's guards: the bound golems in the Kolengang and in the Sintelhal, his towers there, and his shades
    for (const p of KOLEN_GUARDS) golem(m, p.x, p.z, { home: true });
    const pg = golem(m, PATROL[0].x, PATROL[0].z, {});
    pg.order = { type: 'patrol', ax: PATROL[0].x, az: PATROL[0].z, bx: PATROL[1].x, bz: PATROL[1].z, leg: 1 };
    for (const p of TOWERS.slice(0, D.towers)) m.build('cannontower', 1, p.x, p.z, { tag: 'towers' });
    // (fire baskets by every tower spot: only a light, you walk right past them)
    for (const [k, p] of TOWERS.entries()) {
      m.landmark('brazier', p.x + (k === 1 ? -2.2 : 2.2), p.z + 1.6, { name: 'Vuurkorf', desc: 'Een vuurkorf van de Vale Wacht. Hij brandt, maar warm wordt het er niet van.', size: 1, height: 1.5 }, { walk: true });
    }
    // the lantern, and its keepers
    const L = m.landmark('spiritlantern', LANTERN.x, LANTERN.z, {
      name: 'De lantaarn van Sibrand', desc: 'Een ijzeren kooi vol bleke runen. Daarin zit de vuurgeest van de Askam opgesloten, en zonder hem brandt er geen smidse.', size: 3, height: 3.2,
    });
    Object.assign(L, { owner: 1, invulnerable: false, landmark: false, hp: D.lantern, maxHp: D.lantern, armor: 2 });
    L.d = { ...L.d, hp: D.lantern, armor: 2 };
    m.vars.lantern = L;
    for (let k = 0; k < D.guards; k++) {
      const a = (k / D.guards) * Math.PI * 2 + 0.6;
      m.spawn('shade', 1, LANTERN.x - 3 + Math.cos(a) * 2.6, LANTERN.z + 2 + Math.sin(a) * 2.6, { home: true, tag: 'keepers' });
    }
    // the iron gates that shut the smiths into their own forge
    for (const g of Object.values(GATES)) seal(m, g);
  },

  // the Askampoort: a volcano gone cold
  *intro(m) {
    const joris = m.actor('joris'), hilde = m.actor('hilde'), g = KOLEN_GUARDS[1];
    yield m.shot({ x: START.x + 3, z: START.z - 2, dist: 16, yaw: 0.5, pitch: 0.55 });
    m.shot({ x: START.x + 2, z: START.z - 4, dist: 12, yaw: 0.25, pitch: 0.5 }, 9);
    yield m.say(null, 'De Askam, de vulkaan van het Smidsvolk. Honderd jaar lang gloeiden hier de smidsen, dag en nacht.');
    yield m.say(null, 'Maar vandaag is het stil in de Askam. Geen hamer, geen vonk. De smidsen zijn koud.');
    m.walk(joris, START.x + 1, START.z - 4, { face: g });
    m.walk(hilde, START.x + 3.5, START.z - 3, { face: g });
    yield m.say('hilde', 'Koud. In een vulkaan. Dat klopt niet.');
    yield m.say('joris', 'De bijlen uit het Oerwoud zijn hier gesmeed. Als iemand weet wat Sibrand van plan is, dan is het Vuurbaard Gorm.');
    yield m.shot({ x: g.x, z: g.z + 1, dist: 12, yaw: 0.3, pitch: 0.5 }, 2.5);
    yield m.say(null, 'In de Kolengang staan drie stoomgolems van het Smidsvolk. Op hun ketels gloeien bleke runen.');
    yield m.say('joris', 'Golems van de smeden, met de runen van de sterrenwacht erop. Daar komen we nooit langs.');
    yield m.shot({ x: START.x + 1, z: START.z + 2, dist: 9, yaw: 0.2, pitch: 0.45 }, 2);
    yield m.say('hilde', 'Wij niet. Maar zij wel.');
    yield m.say('hilde', 'Morwen zei dat niemand een dwaallicht ziet als het niet gezien wil worden. Ik denk dat ze dat zei. Het rijmde.');
  },

  *script(m) {
    const D = DIFF[m.diff] || DIFF.normal;
    m.thread(fallen(m));
    m.thread(wispCare(m));
    m.thread(alarm(m, D));
    for (let k = 1; k < SHAFTS.length; k++) m.thread(shaft(m, k));
    // part 1: under the guards, through the shafts, to the lantern
    m.goal('shaft1', 'Breng een dwaallicht langs de golems naar de oude schacht in de Ertshal');
    m.goal('wisps', 'Tip: Sibrands golems en schimmen zien een dwaallicht niet', { optional: true });
    m.ping(SHAFTS[1].x, SHAFTS[1].z);
    yield m.say('joris', 'Een oude schacht in de Ertshal. Als een lichtje daar komt, kunnen wij eronderdoor.', { pause: false });
    yield m.until(() => m.vars.open[1] || heroes(m).some((h) => near(h, ERTS, 10)));
    m.done('shaft1');
    m.done('wisps');
    if (!heroes(m).some((h) => near(h, ERTS, 10))) {
      m.goal('down1', 'Stuur Joris en Hilde door de tunnel naar de Ertshal');
      m.goal('how', 'Tip: kies je helden en klik met rechts op de verre schacht, of op Door de tunnel', { optional: true });
      yield m.say('hilde', 'De schacht is open! Nu wij. Onder de grond ziet niemand ons.', { pause: false });
      yield m.until(() => heroes(m).some((h) => near(h, ERTS, 10)));
      m.done('down1');
      m.done('how');
    }
    m.goal('shaft2', 'Breng een dwaallicht door de Sintelhal naar de oude schacht bij de Lantaarnhal');
    m.goal('towers', 'Tip: blijf uit de buurt van de kanontorens: in hun licht zien ze ook een dwaallicht', { optional: true });
    m.ping(SHAFTS[2].x, SHAFTS[2].z);
    yield m.say('joris', 'De volgende schacht ligt voorbij de Sintelhal. Daar staan kanontorens: daar is het licht.', { pause: false });
    yield m.until(() => m.vars.open[2] || heroes(m).some((h) => near(h, SHAFTS[2], 8) || near(h, LANTERN_HALL, 10)));
    m.done('shaft2');
    if (m.alive('towers').length === Math.min(D.towers, TOWERS.length) && !m.vars.seen) m.done('towers');
    if (!heroes(m).some((h) => near(h, SHAFTS[2], 8) || near(h, LANTERN_HALL, 10))) {
      m.goal('down2', 'Stuur Joris en Hilde door de tunnel naar de Lantaarnhal');
      yield m.until(() => heroes(m).some((h) => near(h, SHAFTS[2], 8) || near(h, LANTERN_HALL, 10)));
      m.done('down2');
    }
    m.goal('lantern', 'Sla de lantaarn van Sibrand kapot en bevrijd de vuurgeest');
    m.ping(LANTERN.x, LANTERN.z);
    m.thread(keepers(m, D));
    yield m.say('joris', 'Daar hangt hij: een lantaarn vol bleke runen. En er zit iets in dat gloeit.', { pause: false });
    yield m.killed(m.vars.lantern);
    m.done('lantern');
    yield m.scene(freed);
    // part 2: the Grote Smidse burns again, and the Vale Wacht wants it back
    const waves = [...D.waves, 'last'], n = waves.length;
    m.thread(function* () { yield m.until(() => !forge(m)); m.lose('De Grote Smidse is gevallen.'); }());
    m.goal('forge', `Verdedig de Grote Smidse tegen de Vale Wacht (golf 1 van ${n})`);
    m.goal('keep', 'De Grote Smidse mag niet vallen');
    m.thread(lessons(m));
    if (D.rally) m.thread(rally(m));
    yield m.wait(D.prep);
    for (let k = 0; k < n; k++) {
      m.goal('forge', k < n - 1 ? `Verdedig de Grote Smidse tegen de Vale Wacht (golf ${k + 1} van ${n})` : 'Verdedig de Grote Smidse tegen de Vale Wacht (de laatste golf)', { quiet: true });
      if (waves[k] === 'last') {
        const cap = m.spawn('knight', 1, FRONTS.E.x, FRONTS.E.z, { title: 'Kapitein Grauwmantel', hp: D.captain, big: 1.35, tag: 'wave' });
        m.order(cap, 'amove', FORGE.x, FORGE.z);
        for (const f of Object.keys(FRONTS)) wave(m, f, D.last, 4, false);
        m.ping(FRONTS.E.door.x, FRONTS.E.door.z);
        yield m.say('gorm', 'Daar is hun kapitein, Grauwmantel! Ze komen door alle gangen tegelijk!', { pause: false });
      } else {
        for (const [f, c] of waves[k]) wave(m, f, c, k, true);
        if (k === 0) yield m.say('gorm', 'Daar komen ze, door de westgang. Smeden, aan de hamers!', { pause: false });
        yield m.wait(D.every);
      }
    }
    yield m.until(() => { push(m); return !m.alive('wave').length; });
    m.done('forge');
    m.done('keep');
    yield m.scene(confession);
    m.win('Het Smidsvolk sluit zich aan. Maar de koning is een theepot, en Sibrand heeft zijn kroon.');
  },
};

// a hero who has come a long way already: a level, and its first spells learned
function veteran(m, u, level, spells) {
  m.sim.gainXp(u, HERO_XP[level - 1]);
  const R = m.sim.players[u.owner].heroes[u.type];
  for (const k of spells) { R.skill[k] = (R.skill[k] || 0) + 1; R.pts--; }
}

// a little light of Morwen's: nobody of Sibrand's sees it (only a cannon tower in whose light it comes)
function wisp(m, x, z) {
  const u = m.spawn('wisp', 0, x, z, { title: 'Dwaallichtje', tag: 'wisps' });
  u.invisT = Infinity;
  return u;
}
// a steam golem of the smiths, bound by Sibrand's runes
function golem(m, x, z, opts) {
  return m.spawn('steamgolem', 1, x, z, { title: 'Gebonden stoomgolem', tag: 'golems', ...opts });
}

// the wisps stay little lights (even one that struck at someone), and a lost one comes back: Morwen sends another
function* wispCare(m) {
  const D = DIFF[m.diff] || DIFF.normal;
  let back = [];
  for (;;) {
    yield m.wait(0.5);
    if (m.vars.freed) return;
    for (const u of m.alive('wisps')) if (!(u.invisT > m.sim.time)) u.invisT = Infinity;
    const n = m.alive('wisps').length + back.length;
    if (n < D.wisps) { back.push(m.sim.time + 20); m.msg('Een dwaallicht is gedoofd. Morwen stuurt een nieuw, bij de poort.'); }
    for (const at of back.filter((t) => m.sim.time >= t)) { const u = wisp(m, START.x, START.z + 3); m.sim.emit({ type: 'teleport', x: u.x, z: u.z }); }
    back = back.filter((t) => m.sim.time < t);
  }
}

// an old shaft: a wisp (or anyone of yours) that comes to it opens it, and it is part of your tunnels from then on
function* shaft(m, k) {
  const p = SHAFTS[k];
  m.vars.open = m.vars.open || [true];
  yield m.until(() => mine(m).some((u) => near(u, p, 2.6)));
  m.remove(m.vars.shafts[k]);
  const b = m.build('tunnel', 0, p.x, p.z, { tag: 'shafts' });
  m.vars.shafts[k] = b;
  m.vars.open[k] = true;
  m.sim.emit({ type: 'tunnelOut', x: p.x, z: p.z });
  m.msg('Een oude schacht is weer open: hij hoort nu bij je tunnels.');
}

// a golem that sees a hero whistles like a kettle: every guard nearby comes, and shades come out of the dark behind it
function* alarm(m, D) {
  const W = m.sim, last = new Map();
  for (;;) {
    yield m.wait(0.25);
    if (m.vars.freed) return;
    for (const g of m.alive('golems')) {
      const t = g.order.type === 'attack' ? W.entities.get(g.order.target) : null;
      if (!t || t.owner !== m.me || t.dead || t.type === 'wisp' || W.time - (last.get(g.id) ?? -99) < 30) continue;
      last.set(g.id, W.time);
      m.vars.seen = (m.vars.seen || 0) + 1;
      W.emit({ type: 'whistle', x: g.x, z: g.z });
      m.msg('Een stoomgolem fluit alarm!');
      m.ping(g.x, g.z);
      for (const u of W.list) {
        if (u.owner === 1 && u.kind === 'unit' && !u.dead && !u.removed && u !== g && near(u, g, 22) && u.order.type !== 'attack') { u.home = null; u.order = { type: 'amove', x: t.x, z: t.z }; W.resetNav(u); }
      }
      // (out of the dark right behind the golem, away from whoever it saw: in its own gallery, not up on the rocks)
      const dx = g.x - t.x, dz = g.z - t.z, l = hypot(dx, dz) || 1;
      for (let k = 0; k < D.alarm; k++) {
        const u = m.spawn('shade', 1, g.x + (dx / l) * 1.5, g.z + (dz / l) * 1.5, { tag: 'alarm' });
        W.emit({ type: 'poof', x: u.x, z: u.z });
        m.order(u, 'amove', t.x, t.z);
      }
      if (m.vars.seen === 1) m.say('hilde', 'Hij heeft ons gezien! Wegwezen, of het hele hol komt eraan!', { pause: false });
    }
  }
}

// the keepers of the lantern: once someone hits it, more shades come out of the dark to help
function* keepers(m, D) {
  const L = m.vars.lantern;
  yield m.until(() => L.dead || L.removed || L.hp < L.maxHp);
  if (L.dead || L.removed) return;
  m.say('geest', 'Hé! Hier! Haal me eruit! Het is hier zo krap dat ik mijn vlammen niet eens kan strekken!', { pause: false });
  for (let k = 0; k < D.help; k++) {
    const u = m.spawn('shade', 1, LANTERN_HALL.x + 7, LANTERN_HALL.z - 3 + k * 1.3, { tag: 'keepers' });
    const h = heroes(m)[0];
    m.order(u, 'amove', h ? h.x : L.x, h ? h.z : L.z);
  }
}

// a hero falls: until the smiths' Hal der Voorvaderen is yours there is no waking them (both gone: lost)
function* fallen(m) {
  for (;;) {
    const e = yield m.event('heroDied', (ev) => ev.p === m.me);
    const name = e.unit === 'firebeard' ? 'Gorm' : e.unit === 'boarmaster' ? 'Hilde' : 'Joris';
    if (!m.vars.freed) {
      if (!heroes(m).length) { m.lose('Joris en Hilde zijn gevallen.'); return; }
      m.msg(`${name} is gevallen! Zodra de smidsen weer branden, staat de held weer op.`);
    } else m.msg(`${name} is gevallen! Wek de held weer op in de Hal der Voorvaderen.`);
  }
}

// shut a gallery: every open cell across it (in a band two cells deep through the gate) is blocked, until it melts
function seal(m, g) {
  const W = m.sim, N = W.N, dx = g.door.x - g.from.x, dz = g.door.z - g.from.z, l = hypot(dx, dz), ux = dx / l, uz = dz / l;
  g.cells = [];
  for (let j = Math.floor(g.z - 9); j <= g.z + 9; j++) for (let i = Math.floor(g.x - 9); i <= g.x + 9; i++) {
    if (i < 0 || j < 0 || i >= N || j >= N) continue;
    const px = i + 0.5 - g.x, pz = j + 0.5 - g.z, along = px * ux + pz * uz, across = -px * uz + pz * ux;
    if (Math.abs(along) > 1.0 || Math.abs(across) > 8) continue;
    const k = j * N + i;
    if (W.grid.b[k] === 0) { W.grid.b[k] = 3; g.cells.push(k); }
  }
  // (the gate is drawn across x: turned, it lies across its gallery)
  g.e = m.landmark('irongate', g.x, g.z, {
    name: 'IJzeren hek', desc: 'Een hek van Sibrand, met een slot van bleke runen. Het sluit de smeden op in hun eigen Grote Smidse.', size: 2, height: 3.4,
  }, { walk: true, rot: Math.atan2(ux, uz), tag: 'gates' });
}
function unseal(m, g) {
  for (const k of g.cells) if (m.sim.grid.b[k] === 3) m.sim.grid.b[k] = 0;
  g.cells = [];
  m.sim.emit({ type: 'melt', x: g.x, z: g.z });
  m.remove(g.e);
}

// the lantern breaks: the fire spirit is free, Sibrand's runes break, the gates melt, and the forges burn again
function* freed(m) {
  const W = m.sim, D = DIFF[m.diff] || DIFF.normal;
  m.vars.freed = true;
  m.remove('alarm');
  m.remove('keepers');
  const L = LANTERN, joris = m.actor('joris'), hilde = m.actor('hilde');
  const spirit = m.spawn('firespirit', 3, L.x, L.z + 1.5, { title: 'De vuurgeest' });
  Object.assign(spirit, { calm: true, invulnerable: true });
  m.cast('geest', spirit);
  for (const [u, dx] of [[joris, -2.2], [hilde, 1.8]]) if (u) { m.place(u, L.x + dx, L.z + 5); m.face(u, spirit); }
  m.face(spirit, joris || hilde || { x: L.x, z: L.z + 6 });
  W.emit({ type: 'freed', x: L.x, z: L.z + 1 });
  yield m.shot({ x: L.x, z: L.z + 3, dist: 10, yaw: 0.35, pitch: 0.42 });
  yield m.say(null, 'De lantaarn springt in stukken. Er komt een vlam uit, en die vlam heeft ogen.');
  yield m.say('geest', 'VRIJ! Eindelijk vrij! Weet je hoe krap het is in een lantaarn?');
  yield m.say('joris', 'Jij bent de vuurgeest van de Askam?');
  yield m.say('geest', 'De enige echte. Zonder mij brandt hier geen smidse. Daarom stopte die sterrenkijker mij in dat ding.');
  yield m.say('hilde', 'Sterrenkijker. Sibrand dus. Natuurlijk.');
  // the bound golems shake off the runes, and the towers in the Sintelhal are the smiths' again
  for (const u of m.alive('golems')) { u.owner = 0; u.title = 'Stoomgolem'; u.home = null; W.setIdle(u); W.emit({ type: 'poof', x: u.x, z: u.z }); }
  for (const b of m.alive('towers')) b.owner = 0;
  m.order('golems', 'move', GATES.W.door.x + 2, GATES.W.door.z + 2);
  yield m.say('geest', 'En nu ga ik mijn smidse aansteken. Kom maar mee, met z\'n allen!');
  // through the galleries: the iron gates melt
  for (const g of [GATES.N, GATES.W]) {
    yield m.shot({ x: g.x, z: g.z + 1, dist: 13, yaw: 0.2, pitch: 0.5 }, 1.2);
    m.place(spirit, g.x, g.z - 1);
    unseal(m, g);
    if (g === GATES.N) yield m.say(null, 'De vuurgeest schiet door de gangen. De ijzeren hekken van Sibrand smelten als boter.');
    else yield m.wait(0.6);
  }
  // the Grote Smidse, burning again, and Gorm with his smiths
  buildForge(m, D);
  m.place(spirit, FORGE.x - 4, FORGE.z - 1);
  W.emit({ type: 'freed', x: FORGE.x, z: FORGE.z });
  for (const [u, dx] of [[joris, -2.5], [hilde, 1.0]]) if (u) { m.place(u, FORGE.x + dx, FORGE.z + 5); W.emit({ type: 'teleport', x: u.x, z: u.z }); }
  const gorm = m.vars.gorm;
  m.place(gorm, FORGE.x - 1, FORGE.z + 3);
  for (const u of [joris, hilde]) if (u) m.face(u, gorm);
  m.face(gorm, joris || hilde);
  yield m.shot({ x: FORGE.x, z: FORGE.z, dist: 26, yaw: 0.25, pitch: 0.65 });
  m.shot({ x: FORGE.x - 1, z: FORGE.z + 3, dist: 16, yaw: 0.1, pitch: 0.55 }, 7);
  yield m.say(null, 'In de Grote Smidse laaien de ovens weer op. Overal klinken hamers.');
  yield m.say('gorm', 'Bij mijn baard! Het vuur is terug! Wie heeft dat gedaan?');
  yield m.say('joris', 'Joris IJzerhart, Kampioen van Emberdal. En dit is Hilde, van de Woudclans.');
  yield m.say('gorm', 'Dan sta ik bij jullie in het krijt. Maar Sibrands Vale Wacht zit nog overal in de gangen, en ze weten nu dat het vuur vrij is.');
  yield m.say('gorm', 'Mijn smeden luisteren naar jou, kampioen. En mijn tunnels ook: elke ingang is een deur in de hal.');
  // (the fire spirit goes into the oven of the Grote Smidse, where it belongs: out of the way of the fighting)
  yield m.say('geest', 'En ik kruip lekker in mijn oven. Roep maar als je me nodig hebt.');
  W.emit({ type: 'poof', x: spirit.x, z: spirit.z });
  m.remove(spirit);
}

function buildForge(m, D) {
  const W = m.sim, P = W.players[0];
  P.gold = D.gold; P.lumber = D.lumber;
  m.vars.forge = m.build('greatforge', 0, FORGE.x, FORGE.z, { tag: 'smidse' });
  m.build('foundry', 0, FORGE.x - 8, FORGE.z - 3, { tag: 'smidse' });
  m.build('boilerhouse', 0, FORGE.x + 7, FORGE.z - 5, { tag: 'smidse' });
  m.build('ancestorhall', 0, FORGE.x + 8, FORGE.z + 2, { tag: 'smidse' });
  for (const [dx, dz] of [[-6, 6], [-3, 9], [4, 9]]) m.build('steambrewery', 0, FORGE.x + dx, FORGE.z + dz, { tag: 'smidse' });
  // a tunnel entrance by each gallery: the way to wherever the Vale Wacht comes in
  for (const f of Object.values(FRONTS)) {
    const dx = FORGE.x - f.door.x, dz = FORGE.z - f.door.z, l = hypot(dx, dz);
    m.build('tunnel', 0, f.door.x + (dx / l) * 3 + (dz / l) * 3, f.door.z + (dz / l) * 3 - (dx / l) * 3, { tag: 'smidse' });
  }
  m.vars.gorm = m.spawn('firebeard', 0, FORGE.x, FORGE.z + 4, { title: 'Vuurbaard Gorm', tag: 'heroes' });
  veteran(m, m.vars.gorm, 4, ['lavafissure', 'forgefire', 'forgefire']);
  m.cast('gorm', m.vars.gorm);
  const types = [...Array(D.hammers).fill('hammerhand'), ...Array(D.fuses).fill('fusethrower'), ...Array(D.smiths).fill('lavasmith')];
  types.forEach((t, k) => m.spawn(t, 0, FORGE.x - 4 + (k % 5) * 1.5, FORGE.z + 6 + Math.floor(k / 5) * 1.5, { tag: 'troops' }));
  // the golems of the Kolengang come to the hall; of the ones a harder Askam has, fewer are left
  const gs = m.alive('golems');
  gs.slice(D.golems).forEach((u) => { W.emit({ type: 'poof', x: u.x, z: u.z }); m.remove(u); });
  gs.slice(0, D.golems).forEach((u, k) => m.place(u, FORGE.x - 6 + k * 3, FORGE.z - 7));
  const ore = W.list.find((e) => e.kind === 'mine');
  const miners = [0, 1, 2, 3, 4].map((k) => m.spawn('miner', 0, FORGE.x + 4 + (k % 3), FORGE.z + 3 + (k >> 1), {}));
  if (ore) W.issue(0, { c: 'gather', ids: miners.map((u) => u.id), target: ore.id });
  W.updFood?.();
}

// what het Smidsvolk can do, as the waves come: tunnels, golems, fuse throwers
function* lessons(m) {
  m.goal('tunnel', 'Tip: stuur je troepen door de tunnels naar de gang waar de Vale Wacht binnenkomt', { optional: true });
  yield m.say('gorm', 'Onder de grond zijn wij razendsnel. Kies je soldaten en klik met rechts op de ingang bij de gang waar het knokken is.', { pause: false });
  m.thread(function* () { yield m.event('tunnelIn', (e) => { const u = m.sim.entities.get(e.id); return u && u.owner === m.me; }); m.done('tunnel'); }());
  yield m.wait(25);
  yield m.say('gorm', 'Mijn lontwerpers gooien bommen: wie naast het doel staat, krijgt de helft. En een stoomgolem slaat een muur in twee klappen plat.', { pause: false });
}

// the Vale Wacht: a band out of the dark at the far end of a gallery, on its way to the Grote Smidse. The later waves
// bring more bowmen and a knight or two.
function wave(m, f, n, k, ping) {
  const F = FRONTS[f];
  const types = Array.from({ length: n }, (_, i) => (k >= 2 && i % 6 === 5 ? 'knight' : i % 4 === 0 ? 'bowman' : i % 4 === 1 ? 'swordsman' : 'shade'));
  const band = m.spawnGroup(types, 1, F.x, F.z, { tag: 'wave' });
  for (const u of band) if (u.type !== 'shade') u.title = 'Wachter van de Vale Wacht';
  m.order(band, 'amove', FORGE.x, FORGE.z);
  m.msg(`De Vale Wacht komt door de ${F.name}!`);
  if (ping) m.ping(F.door.x, F.door.z);
}

// (a band that has lost its way, or stands idle after a fight, goes on to the Grote Smidse)
// (on easy) the forge is hit while soldiers stand about doing nothing: Gorm sends them at whoever does it. Only the
// idle ones: whoever has an order keeps it.
function* rally(m) {
  for (let said = false; ;) {
    const F = forge(m);
    if (!F) return;
    const hp = F.hp;
    yield m.until(() => !forge(m) || forge(m).hp < hp);
    if (!forge(m)) return;
    const foe = m.alive('wave').sort((a, b) => hypot(a.x - F.x, a.z - F.z) - hypot(b.x - F.x, b.z - F.z))[0];
    const idle = foe ? m.sim.list.filter((u) => u.owner === m.me && u.kind === 'unit' && !u.dead && !u.removed && !u.d.worker && u.order.type === 'idle') : [];
    for (const u of idle) m.order(u, 'amove', foe.x, foe.z);
    if (idle.length && !said) { said = true; yield m.say('gorm', 'Ze slaan op de smidse! Wie daar maar wat staat: erop af!', { pause: false }); }
    yield m.wait(10);
  }
}

function push(m) {
  if (m.sim.tickN % 100) return;
  for (const u of m.alive('wave')) if (u.order.type === 'idle') m.order(u, 'amove', FORGE.x, FORGE.z);
}

// the waves are beaten: Gorm's confession, and the worst news of all
function* confession(m) {
  // (whoever fell in the last wave is up again for this)
  const [joris, hilde, gorm] = [['joris', 'champion', 'Joris IJzerhart'], ['hilde', 'boarmaster', 'Hilde Zwijnhoeder'], ['gorm', 'firebeard', 'Vuurbaard Gorm']].map(([k, type, title]) => {
    const u = m.actor(k) || m.hero(m.me, type) || m.spawn(type, 0, FORGE.x, FORGE.z + 5, { title, tag: 'heroes' });
    m.cast(k, u);
    return u;
  });
  const spirit = m.spawn('firespirit', 3, FORGE.x - 1, FORGE.z + 2.6, { title: 'De vuurgeest' }); // (out of its oven again)
  Object.assign(spirit, { calm: true, invulnerable: true });
  m.cast('geest', spirit);
  for (const u of mine(m)) if (!u.d.hero && near(u, { x: FORGE.x, z: FORGE.z + 5 }, 7)) m.place(u, u.x + 8, u.z + 3);
  for (const [u, dx] of [[gorm, -0.5], [joris, -3], [hilde, 2]]) m.place(u, FORGE.x + dx, FORGE.z + 5);
  for (const u of [joris, hilde]) m.face(u, gorm);
  m.face(gorm, joris);
  yield m.shot({ x: FORGE.x - 0.5, z: FORGE.z + 4.5, dist: 10, yaw: 0.25, pitch: 0.45 });
  yield m.say('gorm', 'De Vale Wacht is weg. Kampioen, ik moet je iets opbiechten.');
  yield m.say('gorm', 'Die bijlen in het Oerwoud kwamen van mijn aambeelden. Sibrand had de vuurgeest. Smeden, zei hij, of mijn ovens gaan voor altijd uit.');
  yield m.say('hilde', 'Ik wist dat het een bijlenmaker was.');
  yield m.say('gorm', 'En het ergste: ik heb een kroon voor hem gesmeed. Van zuiver sterrenstof, met in het midden een lege plek. Voor een hart.');
  yield m.say('joris', 'Een hart?');
  yield m.say('gorm', 'Het Hart van de Ember, onder het Spiegelmeer. Met dat hart erin beveelt de kroon alle leylijnen. Hij noemt hem de Vale Kroon.');
  yield m.shot({ x: FORGE.x - 1, z: FORGE.z + 4.5, dist: 8, yaw: -0.3, pitch: 0.42 }, 1.5);
  yield m.say('joris', 'Dan gaan we naar de koning. Koning Otto zet Sibrand wel op zijn plaats.');
  yield m.say('gorm', 'Otto? Jongen... Sibrand heeft de koning in een theepot veranderd.');
  yield m.say('joris', 'WAT?');
  yield m.say('hilde', 'En dat heeft niemand gemerkt?');
  yield m.say('gorm', 'Otto heeft al tweehonderd theepotten. Eén meer valt niet op.');
  yield m.say('geest', 'Ik vond het al een rare theepot. Hij mopperde als je hem vulde.');
}

export const parts = { DIFF, START, ERTS, SINTEL, LANTERN_HALL, LANTERN, FORGE, MINE, SHAFTS, KOLEN_GUARDS, PATROL, TOWERS, POOL, GATES, FRONTS };
