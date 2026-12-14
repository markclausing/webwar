// Campaign, Akte II, missie 6: Tij tegen Tij (docs/campagne.md). The kraken Bubbel rages through the harbour of
// Emberhaven, and you hold the quays with the Kingdom. Then Getijdenvorst Marijn comes out of the sea, furious that
// anyone shot at his Bubbel, and sees what nobody else saw: something glows in one of Bubbel's tentacles. With the
// Getijdenkust you rebuild the old lighthouse on the Koraalpunt, lure Bubbel into its light, and pull the splinter out.
// What you learn: de Getijdenkust (through the water, and lighthouses). The twist: the splinter bears the mark of
// Sibrand's observatory.
import { HERO_XP } from '../config.js';
import { valley, build } from './mapkit.js';
import { hypot } from '../dmath.js';

// Emberhaven in the south-west, its three quays on the coast (two piers at the fish market); the coral bay to the
// north; Bubbel's hole far out in the deep; the Koraalpunt (a rock with the ruin of a lighthouse) in the middle of the
// bay, reached over two reefs; Marijn's camp on the coral beach in the east
const TOWN = { x: 24, z: 74 };
// each quay: where it is on the shore, and `off` where Bubbel comes up in the deep water in front of it
const QUAYS = {
  W: { x: 14, z: 53, off: { x: 15, z: 46 }, name: 'westpier' },
  M: { x: 30, z: 53, off: { x: 31, z: 46 }, name: 'vismarkt' },
  E: { x: 47, z: 55, off: { x: 44, z: 47 }, name: 'oostkade' },
};
const PIERS = [{ x: 14, z: 51.0, q: 'W' }, { x: 28, z: 52.4, q: 'M' }, { x: 32.5, z: 52.4, q: 'M' }, { x: 47, z: 53.1, q: 'E' }]; // (on the shore, out over the water)
const RAIDS = ['M', 'W', 'E'];
const LAIR = { x: 76, z: 13 };
const POINT = { x: 58, z: 33 };              // de Koraalpunt
const RUIN = { x: 56.5, z: 31.5 };           // the old lighthouse on it
const BASK = { x: 62.5, z: 29.5 };           // where Bubbel lies in the light, off the rock
const LIGHT = 12;                            // how far the lamp calms him
const CAMP = { x: 81, z: 70 };               // Marijn's camp on the coral beach
const MINES = [{ x: 11, z: 84 }, { x: 88, z: 80 }];
// the reefs to the Koraalpunt, and where Bubbel's tentacles lie on them
const REEFS = [[[77, 60], [66, 45], [POINT.x + 2, POINT.z + 3]], [[47, 52], [54, 41], [POINT.x - 1, POINT.z + 3]]];
const REEF_TENTACLES = [[{ x: 71.5, z: 52.5 }, { x: 65.5, z: 44.5 }], [{ x: 50.5, z: 46.5 }, { x: 54.5, z: 40.5 }]];

// per difficulty. Emberhaven: troops, towers at the quays, gold and lumber; Bubbel: his health, how much of it he
// loses before he dives away, the tentacles of each raid (and theirs), seconds to get ready, between the raids and
// of warning, at most how long he rages, whether his tentacles come up by the houses (or on the beach), and on the
// last raid tentacles at a second quay too. Then de Getijdenkust: tentacles on each reef and
// their health, tentacles around Bubbel's hole, seconds between the tentacles that come up at the coast (0: none), and
// Marijn's camp.
const DIFF = {
  easy: {
    swords: 3, bows: 4, towers: 2, gold: 700, lumber: 500, hp: 2600, flee: 0.35, tentacles: [1, 2, 2], tentHp: 260, prep: 50, every: 70, warn: 15, second: 0, rage: 25, houses: false,
    reef: 1, reefHp: 300, guards: 0, burst: 0, coast: { gold: 500, lumber: 350, fishers: 5, guards: 4, harpoons: 3 },
  },
  normal: {
    swords: 3, bows: 3, towers: 1, gold: 550, lumber: 400, hp: 3200, flee: 0.45, tentacles: [2, 3, 3], tentHp: 400, prep: 45, every: 60, warn: 12, second: 0, rage: 60, houses: true,
    reef: 2, reefHp: 400, guards: 2, burst: 60, coast: { gold: 400, lumber: 300, fishers: 5, guards: 3, harpoons: 2 },
  },
  hard: {
    swords: 2, bows: 3, towers: 0, gold: 450, lumber: 300, hp: 4200, flee: 0.6, tentacles: [2, 3, 3], tentHp: 500, prep: 40, every: 50, warn: 10, second: 2, rage: 90, houses: true,
    reef: 2, reefHp: 500, guards: 3, burst: 45, coast: { gold: 300, lumber: 250, fishers: 4, guards: 3, harpoons: 2 },
  },
};

export function tijkust() {
  const c = (x, z, r) => ({ c: [x, z], r }), path = (a, b, w = 2.4) => ({ a, b, w });
  return valley({
    name: 'Emberhaven', landscape: 'zomer', seed: 61, forest: 7, hills: 3.4, plateauTrees: 0.25,
    open: [
      c(TOWN.x, TOWN.z, 15), path([8, 56], [50, 58], 5),           // the town and its harbour front
      path([40, 64], [74, 68], 3), c(CAMP.x, CAMP.z, 9),             // the coast road east, to the coral beach
    ],
    sea: {
      deep: [path([-14, 18], [110, 26], 30)],
      shoals: REEFS.flatMap((r) => r.slice(1).map((b, k) => path(r[k], b, 1.6))),
      isles: [c(POINT.x, POINT.z, 4.2), c(70, 7, 1.6), c(84, 19, 1.3)],    // (and two rocks by Bubbel's hole)
      beach: 3,
    },
    starts: [TOWN, LAIR, CAMP],
    mines: MINES,
  });
}


const near = (a, b, r) => hypot(a.x - b.x, a.z - b.z) < r;
const mine = (m) => m.sim.list.filter((e) => e.owner === m.me && e.kind === 'unit' && !e.dead && !e.removed && !e.inside);
// the new lighthouse on the Koraalpunt, once it burns
const lighthouse = (m) => m.sim.list.find((e) => e.type === 'lighthouse' && e.owner === m.me && !e.dead && !e.removed && e.progress >= 1 && near(e, POINT, 6)) || null;

export default {
  id: 'm6',
  title: 'Tij tegen Tij',
  act: 2,
  n: 6,
  place: 'Emberhaven',
  blurb: 'Een razende kraken valt de haven van Emberhaven aan. Houd de kades met het Koninkrijk, en ontdek met Getijdenvorst Marijn waarom zijn Bubbel zo boos is.',
  map: () => build(tijkust(), 'missie-6-emberhaven'),
  // you start as the Kingdom (Emberhaven is yours) and go on as de Getijdenkust; Bubbel lives in the deep (player 1),
  // and Marijn's seat is your ally until he joins you
  players: [{ faction: 'koninkrijk' }, { faction: 'getijdenkust', name: 'De Diepte', empty: true }, { faction: 'getijdenkust', name: 'De Getijdenkust', empty: true }],
  lose: false, // (the script says when it is lost: when the castle of Emberhaven falls)
  speakers: {
    joris: { name: 'Joris IJzerhart', unit: 'champion', pid: 0 },
    bram: { name: 'Havenmeester Bram', unit: 'peasant', pid: 0 },
    marijn: { name: 'Getijdenvorst Marijn', unit: 'tidelord', pid: 3 },
  },

  setup(m) {
    const W = m.sim, D = DIFF[m.diff] || DIFF.normal, P = W.players[0];
    W.players[0].team = W.players[3].team = 7;
    P.gold = D.gold; P.lumber = D.lumber;
    m.vars.keep = W.list.find((e) => e.owner === 0 && e.type === 'keep');
    // (the castle comes with a hero of its own, as in a match: here that is Joris)
    m.remove(W.list.filter((e) => e.owner === 0 && e.kind === 'unit' && e.d.hero));
    P.heroes = {};
    // Emberhaven: the castle (from the start), a barracks and farms; at the quays the fishermen's houses and the piers
    m.build('barracks', 0, TOWN.x + 9, TOWN.z - 3);
    m.build('farm', 0, TOWN.x - 8, TOWN.z + 2);
    for (const q of Object.values(QUAYS)) {
      m.build('farm', 0, q.x + 3.5, q.z + 4.5, { tag: 'houses' });
      m.build('farm', 0, q.x - 3.5, q.z + 5, { tag: 'houses' });
    }
    for (const [k, q] of RAIDS.map((r) => [r, QUAYS[r]]).slice(0, D.towers)) m.build('tower', 0, q.x - 1, q.z + 1.5, { tag: 'towers' + k });
    m.vars.piers = PIERS.map((p) => m.landmark('pier', p.x, p.z, {
      name: 'Pier', desc: 'Een houten pier van de haven van Emberhaven. Hier leggen de vissers hun boten aan.', size: 2, height: 1.7,
    }, { walk: true, tag: 'piers' }));
    // Joris and the troops of the castle, and the harbour master on his fish market
    const joris = m.spawn('champion', 0, QUAYS.M.x - 2, QUAYS.M.z + 3, { title: 'Joris IJzerhart', tag: 'heroes' });
    veteran(m, joris, 4, ['slam', 'bless', 'slam']);
    m.cast('joris', joris);
    const types = [...Array(D.swords).fill('swordsman'), ...Array(D.bows).fill('bowman')];
    types.forEach((t, k) => m.spawn(t, 0, TOWN.x + 4 + (k % 4) * 1.4, TOWN.z - 7 - Math.floor(k / 4) * 1.4, { tag: 'troops' }));
    m.cast('bram', m.spawn('peasant', 0, QUAYS.M.x + 1, QUAYS.M.z - 0.5, { title: 'Havenmeester Bram' }));
    // Bubbel, deep down in his hole
    m.vars.bubbel = m.spawn('bubbel', 1, LAIR.x, LAIR.z, { title: 'Bubbel', hp: D.hp, tag: 'bubbel' });
    m.vars.bubbel.calm = true;
    m.landmark('lighthouseruin', RUIN.x, RUIN.z, {
      name: 'De oude vuurtoren', desc: 'De vuurtoren op de Koraalpunt. Hij brandt al jaren niet meer: zijn lamp ligt tussen de rotsen.', size: 2, height: 2.5,
    });
    W.updFood?.();
  },

  // a quiet day at the harbour of Emberhaven, until the water starts to boil
  *intro(m) {
    const W = m.sim, joris = m.actor('joris'), bram = m.actor('bram'), q = QUAYS.M, B = m.vars.bubbel;
    yield m.shot({ x: q.x, z: q.z + 6, dist: 22, yaw: 0.2, pitch: 0.6 });
    m.shot({ x: q.x, z: q.z + 2, dist: 13, yaw: 0.1, pitch: 0.5 }, 8);
    yield m.say(null, 'Emberhaven, de haven van het Koninkrijk. Hier komen de vissers thuis met haring, kabeljauw en sterke verhalen.');
    m.walk(joris, q.x - 0.5, q.z + 0.5, { face: q.off });
    yield m.say('joris', 'Wat een rust. Eindelijk een dag zonder schimmen, bijlen of raadsels.');
    W.emit({ type: 'deepcall', x: q.off.x, z: q.off.z, r: 3, ids: [] });
    yield m.say('bram', 'Heer Joris! Het water... het kookt!');
    m.place(B, q.off.x, q.off.z);
    m.face(B, joris);
    W.emit({ type: 'deepcall', x: B.x, z: B.z, r: 2.5, ids: [B.id] });
    yield m.shot({ x: (q.x + q.off.x) / 2, z: (q.z + q.off.z) / 2 + 1, dist: 12, yaw: 0.3, pitch: 0.42 }, 1);
    yield m.say(null, 'Uit de diepte komt een kraken boven, zo groot als een huis. Hij kijkt woest.');
    yield m.say('bram', 'Dat is Bubbel, de kraken van de Getijdenkust! Hij is altijd zo lief. Hij eet ons visafval.');
    yield m.say('joris', 'Lief? Hij kijkt alsof hij mijn haven wil opeten.');
    W.emit({ type: 'deepcall', x: B.x, z: B.z, r: 2.5, ids: [B.id] });
    m.place(B, LAIR.x, LAIR.z);
    yield m.say('bram', 'Hij is weer weg. Maar hij komt terug, heer. Dat zie je aan zijn ogen.');
  },

  *script(m) {
    const D = DIFF[m.diff] || DIFF.normal;
    m.thread(function* () { yield m.killed(m.vars.keep); m.lose('De burcht van Emberhaven is gevallen.'); }());
    m.thread(houses(m));
    m.thread(fallen(m));
    // part 1: the Kingdom holds the quays
    m.goal('harbour', `Verdedig de haven tegen Bubbel (aanval 1 van ${RAIDS.length})`);
    yield m.say('joris', 'Zwaarden kunnen niet zwemmen. Boogschutters en wachttorens raken hem ook in het water.', { pause: false });
    yield m.wait(D.prep);
    for (let k = 0; k < RAIDS.length; k++) {
      m.goal('harbour', `Verdedig de haven tegen Bubbel (aanval ${k + 1} van ${RAIDS.length})`);
      yield* raid(m, D, k);
      if (k === 0) yield m.say('bram', 'Hij komt elke keer ergens anders boven. Zet torens bij de kades, heer!', { pause: false });
      if (k < RAIDS.length - 1) yield m.wait(D.every);
    }
    m.done('harbour');
    yield m.scene(marijn);
    // part 2: de Getijdenkust lights the old lighthouse and lures Bubbel into its light
    m.goal('light', 'Bouw een Vuurtoren op de Koraalpunt');
    m.ping(POINT.x, POINT.z);
    m.thread(home(m));
    reefs(m, D);
    m.thread(bursts(m, D));
    yield m.say('marijn', 'Mijn netvissers lopen gewoon door ondiep water. Maar op de riffen liggen Bubbels tentakels: ruim die eerst op.', { pause: false });
    yield m.until(() => lighthouse(m));
    m.done('light');
    yield m.scene(lit);
    m.goal('lure', 'Lok Bubbel naar het licht van de vuurtoren');
    yield m.say('marijn', 'Zwem met iemand naar zijn hol tot hij je ziet, en dan vlug terug naar de vuurtoren. Hij komt achter je aan, tot in het licht.', { pause: false });
    yield m.until(() => m.vars.calm);
    m.done('lure');
    m.goal('pull', 'Breng Marijn bij Bubbel en trek de splinter eruit');
    m.ping(m.vars.bubbel.x, m.vars.bubbel.z);
    yield m.say('marijn', 'Kijk hem. Hij kijkt in het licht. Nu, voordat hij weer boos wordt: breng mij bij hem.', { pause: false });
    yield m.until(() => { const u = m.vars.marijn; return u && !u.dead && !u.removed && near(u, m.vars.bubbel, 3.2); });
    m.done('pull');
    m.done('houses');
    yield m.scene(splinter);
    m.win('De Getijdenkust sluit zich aan. Maar wat doet het teken van de sterrenwacht op een splinter in een kraken?');
  },
};

// a hero who has come a long way already: a level, and its first spells learned
function veteran(m, u, level, spells) {
  m.sim.gainXp(u, HERO_XP[level - 1]);
  const R = m.sim.players[u.owner].heroes[u.type];
  for (const k of spells) { R.skill[k] = (R.skill[k] || 0) + 1; R.pts--; }
}

// up out of the deep, or down into it
function surface(m, B, at) {
  m.place(B, at.x, at.z);
  m.sim.emit({ type: 'deepcall', x: B.x, z: B.z, r: 2.5, ids: [B.id] });
}

// tentacles come up out of the ground or the water near a spot: n of them, in a row; for a while (`life`) or for good
function tentacles(m, at, n, hp, life, tag = 'tentacles') {
  const W = m.sim, us = [];
  for (let i = 0; i < n; i++) {
    const a = (i / Math.max(1, n)) * Math.PI * 2 + 0.4, r = n > 1 ? 2.2 : 0;
    const u = m.spawn('tentacle', 1, at.x + Math.cos(a) * r, at.z + Math.sin(a) * r, { hp, tag });
    if (life) { u.summon = true; u.expire = W.time + life; }
    us.push(u);
  }
  W.emit({ type: 'deepcall', x: at.x, z: at.z, r: 3, ids: us.map((u) => u.id) });
  return us;
}

// a raid: the water boils at a quay, and up comes Bubbel with his tentacles on the beach. He smashes what he finds
// until he has lost enough of his health, and dives back into his hole (where he heals).
function* raid(m, D, k) {
  const W = m.sim, q = QUAYS[RAIDS[k]], B = m.vars.bubbel;
  m.msg(`Het water bij de ${q.name} begint te borrelen...`);
  m.ping(q.x, q.z);
  W.emit({ type: 'deepcall', x: q.off.x, z: q.off.z, r: 3, ids: [] });
  yield m.wait(D.warn);
  B.hp = B.maxHp; B.calm = false; B.invulnerable = false;
  surface(m, B, q.off);
  if (D.houses) byHouses(m, q, D.tentacles[k], D.tentHp);
  else tentacles(m, { x: q.x, z: q.z + 1 }, D.tentacles[k], D.tentHp, 60);
  m.msg(`Bubbel valt de ${q.name} aan!`);
  if (k === RAIDS.length - 1 && D.second) {
    const q2 = QUAYS[RAIDS[0]];
    byHouses(m, q2, D.second, D.tentHp);
    m.msg(`En er komen tentakels uit het water bij de ${q2.name}!`);
    m.ping(q2.x, q2.z);
  }
  m.order(B, 'amove', q.x, q.z + 4);
  m.vars.raid = q;
  const until = Math.max(B.maxHp * (1 - D.flee), B.maxHp * 0.2), end = W.time + D.rage;
  // (with nothing left to smash nearby, he goes for the next house; and after a while his anger wears off)
  yield m.until(() => { if (B.order.type === 'idle') rage(m, B); return B.hp <= until || W.time >= end; });
  m.vars.raid = null;
  sink(m, 'tentacles');
  m.msg(B.hp <= until ? 'Bubbel heeft genoeg gehad: hij duikt weg.' : 'Bubbel is uitgeraasd: hij duikt weg.');
  yield* dive(m, B, q.off);
}
// they go down again with him
function sink(m, tag) {
  for (const u of m.alive(tag)) m.sim.emit({ type: 'poof', x: u.x, z: u.z, unit: u.type });
  m.remove(tag);
}
// the tentacles of a raid come up right by the fishermen's houses of a quay (on the side of the water)
function byHouses(m, q, n, hp) {
  const hs = m.alive('houses').filter((h) => near(h, q, 9)).sort((a, b) => a.x - b.x);
  for (let i = 0; i < n; i++) {
    const h = hs[i % Math.max(1, hs.length)], side = Math.floor(i / Math.max(1, hs.length)) % 2 ? 1 : -1;
    tentacles(m, h ? { x: h.x + side * 1.2, z: h.z - 2 } : { x: q.x, z: q.z + 1 }, 1, hp, 60);
  }
}
function rage(m, B) {
  const t = m.sim.list.filter((e) => e.owner === m.me && e.kind === 'building' && !e.dead && !e.removed)
    .sort((a, b) => hypot(a.x - B.x, a.z - B.z) - hypot(b.x - B.x, b.z - B.z))[0];
  if (t) m.order(B, 'amove', t.x, t.z);
}
// back into the deep: nobody can hurt him on his way, and in his hole he heals
function* dive(m, B, at) {
  B.invulnerable = true; B.calm = true;
  m.order(B, 'move', at.x, at.z);
  const t0 = m.sim.time;
  yield m.until(() => near(B, at, 2) || m.sim.time > t0 + 10);
  m.sim.emit({ type: 'deepcall', x: B.x, z: B.z, r: 2.5, ids: [B.id] });
  m.place(B, LAIR.x, LAIR.z);
  m.order(B, 'move', LAIR.x, LAIR.z);
  B.hp = B.maxHp;
}

// the fishermen's houses at the quays: the harbour is lost with the last of them
function* houses(m) {
  const n = m.alive('houses').length;
  let left = n;
  m.goal('houses', `De haven mag niet vallen: houd de vissershuizen overeind (nog ${n} van ${n})`);
  while (left > 0) {
    yield m.until(() => m.alive('houses').length < left);
    left = m.alive('houses').length;
    if (m.isDone('houses')) return;
    m.goal('houses', `De haven mag niet vallen: houd de vissershuizen overeind (nog ${left} van ${n})`, { quiet: true });
    if (left) m.msg(`Een vissershuis is ingestort! Er staan er nog ${left}.`);
    if (left === 1) m.say('bram', 'Heer Joris, er staat nog maar één vissershuis!', { pause: false });
  }
  m.lose('Alle vissershuizen van Emberhaven zijn kapot. De haven is verloren.');
}

// Joris falls: he wakes again in the castle (and Marijn, later, at the sea shrine)
function* fallen(m) {
  for (;;) {
    const e = yield m.event('heroDied', (ev) => ev.p === m.me);
    m.msg(e.unit === 'tidelord' ? 'Marijn is gevallen! Wek hem weer op in de Zeeschrijn.' : 'Joris is gevallen! Wek hem weer op in de burcht.');
  }
}

// Bubbel is driven off, and out of the sea comes his master, furious
function* marijn(m) {
  const W = m.sim, D = DIFF[m.diff] || DIFF.normal, q = QUAYS.E;
  m.remove('tentacles');
  const joris = m.actor('joris') || m.spawn('champion', 0, q.x - 2, q.z + 3, { title: 'Joris IJzerhart', tag: 'heroes' });
  m.cast('joris', joris);
  m.place(joris, q.x - 2, q.z + 2.5);
  const mj = m.spawn('tidelord', 3, q.x + 3, q.z - 3.5, { title: 'Getijdenvorst Marijn' });
  m.cast('marijn', mj);
  W.emit({ type: 'deepcall', x: mj.x, z: mj.z, r: 2, ids: [mj.id] });
  m.face(joris, mj);
  m.face(mj, joris);
  yield m.shot({ x: q.x + 0.5, z: q.z, dist: 11, yaw: -0.3, pitch: 0.45 });
  yield m.say(null, 'Bubbel is weg. Maar bij de oostkade borrelt het nog één keer.');
  m.walk(mj, q.x + 0.5, q.z + 1, { face: joris });
  yield m.say('marijn', 'WIE heeft er op mijn Bubbel geschoten?!');
  yield m.say('joris', 'Uw Bubbel heeft net mijn vismarkt opgegeten.');
  yield m.say('marijn', 'Bubbel eet geen vismarkten. Bubbel eet haring. En soms een laars.');
  yield m.say('marijn', 'Hij is niet zichzelf. Hij heeft pijn. Zag je het niet? In een van zijn tentakels gloeit iets.');
  yield m.say('joris', 'Iets dat gloeit? Toch niet weer een splinter van de Ember?');
  yield m.shot({ x: (RUIN.x + POINT.x) / 2, z: POINT.z + 2, dist: 14, yaw: 0.5, pitch: 0.5 }, 2);
  yield m.say('marijn', 'Bubbel zwemt altijd naar het licht. Als de oude vuurtoren op de Koraalpunt weer brandt, wordt hij vanzelf rustig.');
  yield m.say('marijn', 'Mijn netvissers bouwen hem weer op. Jouw soldaten zinken als stenen, dus laat het water maar aan ons.');
  yield m.shot({ x: q.x + 0.5, z: q.z + 1, dist: 9, yaw: 0.2, pitch: 0.45 }, 1.2);
  yield m.say('joris', 'Ik kan heus wel zwemmen.');
  yield m.say('marijn', 'In dat harnas?');
  // de Getijdenkust is yours now: Marijn, his camp on the coral beach and his folk (Emberhaven stays yours too)
  m.faction(m.me, 'getijdenkust');
  m.remove(mj);
  const u = m.spawn('tidelord', 0, mj.x, mj.z, { title: 'Getijdenvorst Marijn', tag: 'heroes' });
  veteran(m, u, 3, ['tidalwave', 'bubbleshield']);
  m.cast('marijn', u);
  m.vars.marijn = u;
  buildCamp(m, D);
  yield m.shot({ x: CAMP.x, z: CAMP.z, dist: 20, yaw: -0.3, pitch: 0.6 }, 2);
  yield m.say(null, 'Op het koraalstrand ligt het kamp van de Getijdenkust. Vanaf nu speel je met hen.');
}

function buildCamp(m, D) {
  const W = m.sim, P = W.players[0], C = D.coast;
  P.gold += C.gold; P.lumber += C.lumber;
  m.build('shellhall', 0, CAMP.x, CAMP.z, { tag: 'camp' });
  m.build('seashrine', 0, CAMP.x - 6, CAMP.z + 3, { tag: 'camp' });
  m.build('tidepool', 0, CAMP.x + 5, CAMP.z + 4, { tag: 'camp' });
  m.build('nethut', 0, CAMP.x - 4, CAMP.z - 6, { tag: 'camp' });
  const fishers = [];
  for (let k = 0; k < C.fishers; k++) fishers.push(m.spawn('netfisher', 0, CAMP.x + 2 + (k % 3), CAMP.z + 3 + (k >> 1), { tag: 'fishers' }));
  const ore = W.list.find((e) => e.kind === 'mine' && near(e, MINES[1], 3));
  if (ore) W.issue(0, { c: 'gather', ids: fishers.slice(1).map((u) => u.id), target: ore.id });
  const types = [...Array(C.guards).fill('shellguard'), ...Array(C.harpoons).fill('harpooner')];
  types.forEach((t, k) => m.spawn(t, 0, CAMP.x - 3 + (k % 4) * 1.4, CAMP.z - 2 - Math.floor(k / 4) * 1.4, { tag: 'coast' }));
  W.updFood?.();
}

// Bubbel's tentacles lie on the reefs to the Koraalpunt
// and around his hole, on the side of the bay
function reefs(m, D) {
  for (const list of REEF_TENTACLES) for (const p of list.slice(0, D.reef)) tentacles(m, p, 1, D.reefHp, 0, 'reef');
  const a0 = Math.atan2(POINT.z - LAIR.z, POINT.x - LAIR.x);
  for (let k = 0; k < D.guards; k++) {
    const a = a0 + (k - (D.guards - 1) / 2) * 0.7;
    tentacles(m, { x: LAIR.x + Math.cos(a) * 6.5, z: LAIR.z + Math.sin(a) * 6.5 }, 1, D.reefHp, 0, 'reef');
  }
}
// until he is calm, Bubbel thrashes about: now and then tentacles come up by the fishermen's houses of Emberhaven or
// by Marijn's camp (the Koraalpunt is left alone), on the side of the water
function* bursts(m, D) {
  if (!D.burst) return;
  for (let k = 0; ; k++) {
    yield m.wait(k ? D.burst : D.burst / 2);
    if (m.vars.calm) return;
    const bs = [...m.alive('houses'), ...m.alive('camp')];
    if (!bs.length) continue;
    const b = bs.sort((a, c) => a.id - c.id)[(k * 3) % bs.length];
    tentacles(m, { x: b.x, z: b.z - 2.5 }, 2, D.tentHp, 25);
    m.msg('Er komen tentakels uit het water bij je huizen!');
    m.ping(b.x, b.z);
  }
}

// Bubbel in his hole: whoever comes too close he goes after, as long as they stay near; he loses them, and swims home.
// Hurt too much, he dives away to heal. In the light of the lighthouse he calms down.
function* home(m) {
  const W = m.sim, B = m.vars.bubbel;
  B.calm = false; B.invulnerable = false; B.hp = B.maxHp;
  let lost = 0;
  for (;;) {
    yield m.wait(0.5);
    const L = lighthouse(m);
    if (L && near(B, L, LIGHT)) { calm(m, B); return; }
    if (B.hp < B.maxHp * 0.3) {
      m.msg('Bubbel heeft genoeg gehad: hij duikt weg naar zijn hol.');
      yield* dive(m, B, B);
      B.calm = false; B.invulnerable = false;
      continue;
    }
    const range = B.order.type === 'attack' ? 18 : 9;
    const foe = mine(m).filter((u) => near(u, B, range)).sort((a, b) => hypot(a.x - B.x, a.z - B.z) - hypot(b.x - B.x, b.z - B.z))[0];
    if (foe) {
      lost = 0;
      if (B.order.type !== 'attack' || B.order.target !== foe.id) { B.order = { type: 'attack', target: foe.id }; W.resetNav(B); }
    } else if (++lost > 10 && !near(B, LAIR, 3)) m.order(B, 'move', LAIR.x, LAIR.z);
  }
}
// in the light: he forgets his anger, and swims over to lie by the rock
function calm(m, B) {
  m.vars.calm = true;
  B.owner = 3; B.calm = true; B.invulnerable = true;
  m.sim.setIdle(B); B.queued.length = 0;
  m.sim.updFood?.();
  m.order(B, 'move', BASK.x, BASK.z);
}

// the lighthouse burns again, and far away Bubbel looks up
function* lit(m) {
  const L = lighthouse(m), B = m.vars.bubbel;
  yield m.shot({ x: L.x, z: L.z + 1, dist: 17, yaw: 0.6, pitch: 0.3 });
  yield m.say(null, 'Na jaren brandt er weer licht op de Koraalpunt.');
  m.face(B, L);
  yield m.shot({ x: B.x, z: B.z + 1, dist: 12, yaw: -0.5, pitch: 0.45 }, 2);
  yield m.say(null, 'Ver weg, boven zijn hol, kijkt Bubbel op.');
  yield m.say('marijn', 'Hij ziet het. Maar hij is te boos om te komen. Iemand moet hem hierheen lokken.');
}

// Marijn pulls the splinter out, and Joris knows the mark on it. Then Bubbel wants a hug.
function* splinter(m) {
  const W = m.sim, old = m.vars.bubbel, q = QUAYS.M;
  const mj = m.vars.marijn;
  m.remove('tentacles'); m.remove('reef');
  m.face(mj, old);
  m.face(old, mj);
  yield m.shot({ x: (mj.x + old.x) / 2, z: (mj.z + old.z) / 2 + 1, dist: 9, yaw: 0.4, pitch: 0.45 });
  yield m.say('marijn', 'Rustig maar, jongen. Dit doet even pijn, en dan nooit meer.');
  yield m.say(null, 'Marijn trekt. Bubbel piept. En dan ligt er iets gloeiends in het zand.');
  // Bubbel without his splinter: Marijn's kraken again
  const bub = m.spawn('kraken', 3, old.x, old.z, { title: 'Bubbel', big: 1 });
  bub.rot = bub.prot = old.rot;
  Object.assign(bub, { calm: true, invulnerable: true });
  m.remove(old);
  m.vars.bubbel = bub;
  const sp = m.landmark('splinter', (mj.x + POINT.x) / 2, (mj.z + POINT.z) / 2, {
    name: 'Gloeiende splinter', desc: 'Een splinter van de Ember, uit de tentakel van Bubbel. Er is een teken in gekrast: een ster in een cirkel, met een kijker erdoorheen.', size: 1, height: 1,
  }, { walk: true });
  W.emit({ type: 'poof', x: sp.x, z: sp.z });
  yield m.say('marijn', 'Een splinter van de Ember. En er is iets in gekrast: een ster in een cirkel, met een kijker erdoorheen.');
  // at the fish market: Marijn shows Joris, with Bubbel in the water behind him
  // (east of the fish market, where no tower stands in the way)
  for (const u of mine(m)) if (!u.d.hero && near(u, q, 9)) m.place(u, u.x - 9, u.z + 6);
  const joris = m.actor('joris') || m.spawn('champion', 0, q.x + 2, q.z, { title: 'Joris IJzerhart', tag: 'heroes' });
  m.cast('joris', joris);
  m.place(joris, q.x + 2, q.z);
  m.place(mj, q.x + 4.5, q.z + 0.5);
  m.place(bub, q.x + 3, q.z - 5);
  m.face(joris, mj);
  m.face(mj, joris);
  m.face(bub, joris);
  yield m.shot({ x: q.x + 3.2, z: q.z, dist: 11, yaw: 0.35, pitch: 0.55 });
  yield m.say('joris', 'Een ster in een cirkel, met een kijker. Dat is het teken van de sterrenwacht van het hof.');
  yield m.say('joris', 'Daar werkt maar één man. Meester Sibrand.');
  yield m.say('marijn', 'Jouw leermeester stopt splinters in inktvissen?');
  yield m.say('joris', 'Ik weet het niet meer. Eerst de bijlen, dan het maanlicht, en nu dit.');
  yield m.say(null, 'Bubbel is weer zichzelf. En Bubbel wil knuffelen.');
  m.walk(bub, q.x + 2.6, q.z - 1.3, { face: joris });
  yield m.wait(1.5);
  for (const p of m.vars.piers.filter((e) => !e.removed && near(e, q, 4))) {
    W.emit({ type: 'destroyed', x: p.x, z: p.z - 1.5, size: 2 });
    m.remove(p);
    yield m.wait(0.5);
  }
  yield m.say(null, 'Daarbij gaan twee pieren kapot.');
  yield m.say('marijn', 'Hij mag je wel.');
  yield m.say('joris', 'Mijn pieren mocht hij minder.');
}

export const parts = { DIFF, QUAYS, PIERS, RAIDS, LAIR, POINT, RUIN, BASK, LIGHT, CAMP, TOWN, MINES, REEFS, REEF_TENTACLES };
