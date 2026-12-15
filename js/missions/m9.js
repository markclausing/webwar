// Campaign, Akte III, missie 9: Kroning (docs/campagne.md). Het Spiegelmeer in an endless night. Sibrand has put
// on the Vale Kroon in his citadel, which hangs in the air over the island in the lake, under a shield of pale light.
// Four ley towers of his feed the shield (and the crown) with stardust. Hilde, Morwen, Marijn and Gorm, each with a
// town of their own, are computer players on your side: each of them goes for one tower. With all four down, the
// shield breaks, the ward on the ford to the island goes out, and Joris goes up against Sibrand: the crown turns aside
// every blow but a hero's. Beaten, Sibrand does not die, and Joris does not put on the crown: he smashes it, Asvleugel
// carries the Hart van de Ember back up into the sky, and the star shines again. Then the epilogue, and the credits.
import { valley, build } from './mapkit.js';
import { factionOf } from '../factions/index.js';
import { HERO_XP, BUILDINGS, NEUTRAL } from '../config.js';
import { hypot } from '../dmath.js';

// the lake, the island in it (where Sibrand waits), and the citadel hanging over its north end
const LAKE = { x: 48, z: 40 }, ISLE = { x: 48, z: 43 }, CITADEL = { x: 48, z: 35 };
// the ford to the island from the south; the ward of pale light stands on it, where it leaves the shore
const FORD = { x: 48, z: 58 }, WARD = { x: 48, z: 52 };
const START = { x: 48, z: 84 };                               // you, south of the lake
const GATE = { x: 48, z: 7 };                                 // the Vale Poort, north (the Vale Kroon's seat on the map)
const HILDE = { x: 12, z: 48 }, MORWEN = { x: 14, z: 12 }, MARIJN = { x: 82, z: 12 }, GORM = { x: 84, z: 48 };
const HOMES = { 3: HILDE, 4: MORWEN, 5: MARIJN, 6: GORM };
// Sibrand's four ley towers round the lake, each between the lake and one of your allies
const TOWERS = [{ x: 31, z: 41, ally: 3 }, { x: 32, z: 25, ally: 4 }, { x: 64, z: 25, ally: 5 }, { x: 65, z: 41, ally: 6 }];
// the allies go for their towers one by one, in this order
const ORDER = [3, 6, 4, 5];
const MINES = [{ x: 40, z: 90 }, { x: 6, z: 54 }, { x: 8, z: 6 }, { x: 88, z: 6 }, { x: 90, z: 54 }];

// per difficulty: what you start with; the towers (health, and [swords, bows, knights] round each, an arrow tower
// or not, and how often the citadel sends their guard back up to strength); the waves from the Vale Poort ([swords, bows, knights, vultures]); the allies (their head start, [melee,
// ranged] each; how big their armies grow; when the first goes for its tower, and how long after it the next);
// Sibrand (health, his star rain, how many shades he calls up) and his guard on the island
const DIFF = {
  easy: {
    gold: 1000, lumber: 700, stardust: 120, army: [4, 3], tower: 4000, guards: [2, 2, 0], arrow: false, refill: 100,
    first: 180, every: 150, waves: [[3, 2, 0, 0], [4, 2, 0, 1], [5, 3, 1, 1], [5, 3, 1, 2]], allies: [5, 4], cap: 24, release: [240, 90],
    sibrand: 3000, storm: 70, stormEvery: 14, shades: 2, isle: [3, 2, 0],
  },
  normal: {
    gold: 800, lumber: 500, stardust: 100, army: [3, 2], tower: 5500, guards: [3, 3, 1], arrow: true, refill: 75,
    first: 150, every: 120, waves: [[4, 2, 0, 0], [5, 3, 1, 0], [6, 4, 1, 1], [7, 5, 2, 2]], allies: [4, 3], cap: 20, release: [330, 110],
    sibrand: 4200, storm: 110, stormEvery: 12, shades: 3, isle: [4, 3, 1],
  },
  hard: {
    gold: 650, lumber: 400, stardust: 80, army: [2, 2], tower: 6000, guards: [4, 3, 1], arrow: true, refill: 70,
    first: 140, every: 110, waves: [[4, 3, 1, 0], [5, 4, 1, 1], [6, 4, 2, 2], [7, 5, 2, 2]], allies: [3, 2], cap: 20, release: [360, 120],
    sibrand: 5200, storm: 150, stormEvery: 10, shades: 4, isle: [5, 4, 2],
  },
};

export function spiegelmeer() {
  const c = (x, z, r) => ({ c: [x, z], r }), path = (a, b, w = 3) => ({ a, b, w });
  return valley({
    name: 'Het Spiegelmeer', landscape: 'zomer', seed: 91, forest: 3, hills: 3.8, plateauTrees: 0.15,
    open: [
      c(LAKE.x, LAKE.z, 25),                                                           // the shores round the lake
      c(START.x, START.z, 12), c(HILDE.x, HILDE.z, 11), c(MORWEN.x, MORWEN.z, 11), c(MARIJN.x, MARIJN.z, 11), c(GORM.x, GORM.z, 11),
      c(GATE.x, GATE.z, 6),
      path([48, 64], [48, 76]), path([25, 43], [18, 47]), path([22, 19], [29, 25]), path([74, 19], [67, 25]), path([71, 43], [78, 47]),
      path([GATE.x, GATE.z], [48, 17]),
    ],
    dirt: [path([48, 64], [48, 76], 1.2), path([GATE.x, GATE.z], [48, 17], 1.2), c(ISLE.x, ISLE.z, 4)],
    sea: {
      deep: [c(LAKE.x, LAKE.z, 14)],
      isles: [c(ISLE.x, ISLE.z, 6.5), path([48, 48], [48, 57], 1.8)],                 // the island, and the ford to it
      beach: 1,
    },
    starts: [START, GATE, HILDE, MORWEN, MARIJN, GORM],
    mines: MINES,
    ley: TOWERS.map((t) => ({ x: t.x, z: t.z })),
    clear: [{ ...ISLE, r: 7 }, ...TOWERS.map((t) => ({ ...t, r: 4 }))],
  });
}

const near = (a, b, r) => hypot(a.x - b.x, a.z - b.z) < r;
const alive = (e) => e && !e.dead && !e.removed;
const keepOf = (m, pid) => m.sim.list.find((e) => e.owner === pid && e.kind === 'building' && factionOf(m.sim.players[pid].faction).halls.includes(e.type) && alive(e));
const leyOf = (faction) => Object.keys(BUILDINGS).find((k) => BUILDINGS[k].ley && BUILDINGS[k].faction === faction);
const NAMES = { 3: 'hilde', 4: 'morwen', 5: 'marijn', 6: 'gorm' };

export default {
  id: 'm9',
  title: 'Kroning',
  act: 3,
  n: 9,
  place: 'Het Spiegelmeer',
  blurb: 'Sibrand zet de Vale Kroon op, in zijn citadel boven het Spiegelmeer. Vier volken, vier leytorens: breek zijn schild, en dan Joris tegen Sibrand.',
  map: () => build(spiegelmeer(), 'missie-9-spiegelmeer'),
  players: [
    { faction: 'koninkrijk' },
    { faction: 'koninkrijk', name: 'De Vale Kroon', empty: true },
    { faction: 'woudclans', name: 'Hilde' },
    { faction: 'maanhof', name: 'Morwen' },
    { faction: 'getijdenkust', name: 'Marijn' },
    { faction: 'smidsvolk', name: 'Gorm' },
  ],
  ai: { 2: 'normal', 3: 'normal', 4: 'normal', 5: 'normal' },
  lose: false,
  speakers: {
    joris: { name: 'Joris IJzerhart', unit: 'champion', pid: 0 },
    hilde: { name: 'Hilde Zwijnhoeder', unit: 'boarmaster', pid: 3 },
    morwen: { name: 'Koningin Morwen', unit: 'twilightqueen', pid: 4 },
    marijn: { name: 'Getijdenvorst Marijn', unit: 'tidelord', pid: 5 },
    gorm: { name: 'Vuurbaard Gorm', unit: 'firebeard', pid: 6 },
    sibrand: { name: 'Meester Sibrand', unit: 'sibrand', pid: 1 },
    asvleugel: { name: 'Asvleugel', unit: 'ashwing', pid: null },
    otto: { name: 'Koning Otto', unit: 'otto', pid: 0 },
    grommel: { name: 'Grommel', unit: 'troll', pid: NEUTRAL },
  },

  setup(m) {
    const W = m.sim, D = DIFF[m.diff] || DIFF.normal, P = W.players[0];
    for (const pid of [0, 3, 4, 5, 6]) W.players[pid].team = 7;
    W.players[1].team = 8;
    m.night(true, { shine: 0.55 }); // (an endless night over the lake: Sibrand holds the stars)
    P.gold = D.gold; P.lumber = D.lumber; P.stardust = D.stardust;
    // the heroes who came this far: Joris at the top of his strength, with the Hemelhamer; the others close behind
    const heroes = [[0, 'champion', 'Joris IJzerhart', 6, ['slam', 'bless', 'slam', 'bless', 'slam', 'skyhammer'], 'joris'],
      [3, 'boarmaster', 'Hilde Zwijnhoeder', 5, [], 'hilde'], [4, 'twilightqueen', 'Koningin Morwen', 5, [], 'morwen'],
      [5, 'tidelord', 'Getijdenvorst Marijn', 5, [], 'marijn'], [6, 'firebeard', 'Vuurbaard Gorm', 5, [], 'gorm']];
    for (const [pid, type, title, level, spells, who] of heroes) {
      const h = m.hero(pid, type);
      if (!h) continue;
      h.title = title;
      veteran(m, h, level, spells);
      m.cast(who, h);
    }
    // your town: a barracks, two farms and a few soldiers, at the end of the road to the ford
    m.build('barracks', 0, START.x + 7, START.z - 6);
    m.build('farm', 0, START.x - 9, START.z - 2);
    m.build('farm', 0, START.x - 9, START.z + 2);
    const [sw, bw] = D.army;
    [...Array(sw).fill('swordsman'), ...Array(bw).fill('bowman')].forEach((t, k) => m.spawn(t, 0, START.x - 3 + (k % 4) * 1.4, START.z - 8 - Math.floor(k / 4) * 1.4));
    // the lake: the citadel over it, the shield round the island, the ward on the ford, and Sibrand
    m.landmark('citadel', CITADEL.x, CITADEL.z, { name: 'De Vale Citadel', desc: 'Een stuk berg, uit de grond gerukt en omgekeerd in de lucht gehangen. Bovenin gloeit het sterrenstof dat Sibrand uit de leylijnen trekt.', size: 4, height: 14 }, { walk: true });
    m.vars.ward = m.landmark('valeward', WARD.x, WARD.z, { name: 'De Vale Wering', desc: 'Een gordijn van bleek licht over de voorde. Zolang het schild staat, komt niemand erdoor.', size: 2, height: 3.6 });
    const sib = m.spawn('sibrand', 1, ISLE.x, ISLE.z - 2, { title: 'Meester Sibrand', hp: D.sibrand, home: true });
    Object.assign(sib, { calm: true, invulnerable: true, spared: true });
    sib.rot = sib.prot = 0;
    m.cast('sibrand', sib);
    m.vars.sibrand = sib;
    // the four ley towers, each with its guard
    m.vars.towers = TOWERS.map((t) => {
      const e = m.build('leytower', 1, t.x, t.z, { tag: 'towers' });
      Object.assign(e, { maxHp: D.tower, hp: D.tower });
      const [gs, gb, gk] = D.guards, types = [...Array(gs).fill('swordsman'), ...Array(gb).fill('bowman'), ...Array(gk).fill('knight')];
      // (on the lake side of their tower, in a half ring)
      const to = Math.atan2(LAKE.x - t.x, LAKE.z - t.z), posts = types.map((type, k) => ({ type, a: to + (k / Math.max(1, types.length - 1) - 0.5) * Math.PI * 1.2, g: null }));
      for (const p of posts) p.g = guard(m, t, p);
      if (D.arrow) m.build('tower', 1, t.x + (t.x < LAKE.x ? 2 : -2), t.z - 3, { tag: 'guards' }); // (on the lake side)
      return { ...t, e, posts };
    });
    shield(m);
    // the allies have been here a while too: a barracks, two farms and some soldiers each, on the far side of their
    // towns (away from the towers: a computer that sees an enemy close to its buildings goes for it at once)
    for (const pid of [3, 4, 5, 6]) {
      const at = HOMES[pid], R = factionOf(W.players[pid].faction).ai, to = Math.atan2(LAKE.x - at.x, LAKE.z - at.z);
      const ox = Math.sin(to), oz = Math.cos(to);
      m.build(R.barracks, pid, at.x - ox * 6 - oz * 5, at.z - oz * 6 + ox * 5);
      m.build(R.farm, pid, at.x - ox * 6 + oz * 4, at.z - oz * 6 - ox * 4);
      m.build(R.farm, pid, at.x - oz * 7, at.z + ox * 7);
      const [melee, ranged] = D.allies, types = [...Array(melee).fill(R.melee), ...Array(ranged).fill(R.ranged)];
      types.forEach((t, k) => m.spawn(t, pid, at.x - ox * 3 + oz * (k - types.length / 2) * 1.2, at.z - oz * 3 - ox * (k - types.length / 2) * 1.2));
      // (they build up first, and go for their towers one by one: allySteer)
      const ai = m.ally(pid);
      if (ai) Object.assign(ai, { target: null, hold: true, guard: null, defendR: 8, rallyD: 3, buildR: 11, armyCap: D.cap });
    }
  },

  *intro(m) {
    const sib = m.actor('sibrand');
    yield m.shot({ x: LAKE.x, z: LAKE.z + 6, dist: 40, yaw: 0, pitch: 0.75 });
    m.shot({ x: CITADEL.x, z: CITADEL.z + 4, dist: 24, yaw: 0.1, pitch: 0.4 }, 8);
    yield m.say(null, 'Het Spiegelmeer. Hier is het al dagen nacht: Sibrand houdt de sterren vast.');
    yield m.say(null, 'Boven het water hangt zijn citadel. Vier leytorens voeden haar met sterrenstof, en een schild van bleek licht.');
    yield m.shot({ x: sib.x, z: sib.z + 2, dist: 9, yaw: 0, pitch: 0.3 }, 2.5);
    yield m.say('sibrand', 'Welkom, welkom. Jullie zijn net op tijd voor mijn kroning.');
    yield m.say('sibrand', 'Met de ster op mijn hoofd raakt de magie nooit meer op. Nooit meer! Eén koning, één ster, één Ember.');
    yield m.shot({ x: START.x, z: START.z - 12, dist: 15, yaw: 0.2, pitch: 0.5 }, 3);
    yield m.say('joris', 'Eén koning met alle magie van Ember. Dat klinkt als precies het probleem.');
    yield m.say('hilde', 'Vier torens, vier volken. Ik neem die in het westen.');
    yield m.say('morwen', 'Het noordwesten is van het Maanhof. In het donker zijn wij het sterkst.');
    yield m.say('marijn', 'Noordoost. Bubbel heeft er zin in.');
    yield m.say('gorm', 'En de oostelijke is voor mijn hamer. Joris, jij houdt de zuidkant, en Sibrand.');
  },

  *script(m) {
    const D = DIFF[m.diff] || DIFF.normal;
    m.thread(lost(m));
    m.thread(waves(m, D));
    m.thread(refill(m, D));
    m.goal('towers', 'Breek de vier leytorens van Sibrand (0 van 4)');
    m.goal('allies', 'Tip: Hilde, Morwen, Marijn en Gorm zijn computerspelers. Een voor een vallen ze hun leytoren aan. Help ze, of neem er zelf een', { optional: true });
    m.vars.t0 = m.sim.time;
    m.thread(allySteer(m, D));
    // the towers fall one by one: each goes to the ally whose it was, and the shield grows weaker
    for (let n = 0; n < 4; n++) {
      yield m.until(() => m.vars.towers.some((t) => !t.taken && !alive(t.e)));
      const t = m.vars.towers.find((x) => !x.taken && !alive(x.e));
      t.taken = true;
      yield* conquer(m, t);
      m.goal('towers', `Breek de vier leytorens van Sibrand (${n + 1} van 4)`, { quiet: true });
    }
    m.done('towers');
    yield m.scene(shieldBreaks);
    m.goal('sibrand', 'Steek over naar het eiland en versla Sibrand. De kroon buigt elke klap af, behalve die van een held');
    m.thread(boss(m, D));
    yield m.until(() => m.vars.beaten);
    m.done('sibrand');
    yield m.scene(crowning);
    yield m.scene(epilogue);
    yield m.scene(credits);
    m.win('Sibrand is verslagen, de Vale Kroon is kapot, en de ster staat weer aan de hemel.');
  },
};

export const parts = { DIFF, LAKE, ISLE, CITADEL, FORD, WARD, START, GATE, HILDE, MORWEN, MARIJN, GORM, TOWERS, ORDER, MINES };

// a guard at its post by a tower: they stand by it, and leave the allies' woodcutters alone (`guardR`). Until
// someone comes for the tower (its ally's turn, you close by, a blow at it or at them) they do not even look up
function guard(m, t, p) {
  const g = m.spawn(p.type, 1, t.x + Math.sin(p.a) * 2.6, t.z + Math.cos(p.a) * 2.6, { tag: 'guards', home: true });
  g.guardR = 5;
  g.calm = !t.awake;
  return g;
}
function wake(t) {
  if (t.awake) return;
  t.awake = true;
  for (const p of t.posts) if (alive(p.g)) p.g.calm = false;
}

// the citadel sends the guards of its towers back up to strength, now and then: a tower is not taken by nibbling
function* refill(m, D) {
  for (;;) {
    yield m.wait(D.refill);
    if (m.vars.shieldDown) return;
    for (const t of m.vars.towers) {
      if (!alive(t.e)) continue;
      let n = 0;
      for (const p of t.posts) if (!alive(p.g)) { p.g = guard(m, t, p); m.sim.emit({ type: 'poof', x: p.g.x, z: p.g.z }); n++; }
      if (n) m.sim.emit({ type: 'starfall', x: t.x, z: t.z, r: 3.2 });
    }
  }
}

function veteran(m, u, level, spells) {
  m.sim.gainXp(u, HERO_XP[level - 1] - (u.xp || 0));
  const R = m.sim.players[u.owner].heroes[u.type];
  for (const k of spells) { R.skill[k] = (R.skill[k] || 0) + 1; R.pts--; }
}

// the shield over the island, as strong as the towers still standing; and the stardust they send into the citadel
function shield(m) {
  const up = m.vars.towers.filter((t) => alive(t.e));
  m.sky({ dome: up.length ? { x: ISLE.x, z: ISLE.z - 2, r: 10, power: up.length / 4 } : null, drains: up.map((t) => ({ x: t.x, z: t.z, tx: CITADEL.x, tz: CITADEL.z, ty: 13 })) });
}

// a tower down: it goes to the ally whose it was (their own ley building on its node), who then helps the others;
// and its stardust flows to you, for the Hemelhamer
function* conquer(m, t) {
  const W = m.sim, pid = t.ally, type = leyOf(W.players[pid].faction);
  shield(m);
  m.give(m.me, { stardust: 40 });
  W.emit({ type: 'poof', x: t.x, z: t.z });
  const b = type && m.build(type, pid, t.x, t.z);
  if (b) b.hp = b.maxHp * 0.5; // (a ruin to rebuild)
  const lines = {
    3: 'De westelijke toren is van ons! De wortels trekken er al aan.',
    4: 'De toren in het noordwesten is gevallen. Het Maanhof neemt hem over.',
    5: 'Noordoost is binnen! Bubbel heeft hem een beetje omgeduwd.',
    6: 'De oostelijke toren ligt plat. Mijn smeden bouwen er een sterrenoven van.',
  };
  const left = m.vars.towers.filter((x) => !x.taken).length;
  yield m.say(NAMES[pid], lines[pid], { pause: false });
  if (left === 2) yield m.say('sibrand', 'Twee torens? Dan houd ik het met twee. Zo kwetsbaar is mijn schild niet.', { pause: false });
  if (left === 1) yield m.say('sibrand', 'Nee... nee! Laat die laatste toren staan!', { pause: false });
}

// the allies go for their towers one by one (`release`: when the first goes, and how long after it each next one);
// whose tower has fallen helps take the nearest one still standing; once all four are down they hold the shores
function* allySteer(m, D) {
  const said = new Set();
  for (;;) {
    yield m.wait(2);
    const up = m.vars.towers.filter((t) => alive(t.e)), since = m.sim.time - m.vars.t0;
    for (const t of up) {
      if (t.awake) continue;
      if (t.e.hp < t.e.maxHp || t.posts.some((p) => alive(p.g) && p.g.hp < p.g.maxHp)) wake(t);
      else m.sim.queryUnits(t.x, t.z, 10, (o) => { if (o.owner === m.me && !o.dead) wake(t); });
    }
    for (const pid of [3, 4, 5, 6]) {
      const ai = m.ally(pid);
      if (!ai) continue;
      if (m.vars.shieldDown) { Object.assign(ai, { target: null, hold: true, guard: { ...HOMES[pid], r: 16 } }); continue; }
      const k = ORDER.indexOf(pid);
      if (since < D.release[0] + k * D.release[1]) continue;
      const mine = m.vars.towers.find((t) => t.ally === pid);
      const go = alive(mine.e) ? mine : up.sort((a, b) => hypot(a.x - HOMES[pid].x, a.z - HOMES[pid].z) - hypot(b.x - HOMES[pid].x, b.z - HOMES[pid].z))[0];
      Object.assign(ai, { target: go ? go.e : null, hold: !go });
      if (go) wake(go);
      if (go && !said.has(pid) && alive(mine.e)) {
        said.add(pid);
        m.ping(mine.x, mine.z);
        yield m.say(NAMES[pid], { 3: 'Mijn leger staat klaar. Op naar de westelijke toren!', 4: 'Het Maanhof gaat. De toren in het noordwesten, nu.', 5: 'De vloed komt op. Wij nemen de toren in het noordoosten!', 6: 'Hamers omhoog! De oostelijke toren gaat eraan.' }[pid], { pause: false });
      }
    }
  }
}

// your castle falls: lost
function* lost(m) {
  yield m.until(() => !keepOf(m, m.me));
  m.lose('Je burcht is gevallen. Sibrand zet zijn kroon op.');
}

// the Vale Wacht comes down out of the citadel and over the ford: the ward lets Sibrand's own men through. Mostly
// for your town, at the other end of the road; now and then for an ally
function* waves(m, D) {
  yield m.wait(D.first);
  for (let k = 0; !m.vars.shieldDown; k++) {
    const [sw, bw, kn, vu] = D.waves[Math.min(k, D.waves.length - 1)];
    const goal = k % 3 === 2 ? HOMES[ORDER[(k / 3) % 4 | 0]] : START;
    const types = [...Array(sw).fill('swordsman'), ...Array(bw).fill('bowman'), ...Array(kn).fill('knight'), ...Array(vu).fill('asgier')];
    const us = types.map((t, i) => m.spawn(t, 1, FORD.x - 2.5 + (i % 6), FORD.z + 1 + Math.floor(i / 6), { tag: 'wave' }));
    m.sim.emit({ type: 'poof', x: WARD.x, z: WARD.z });
    m.order(us, 'amove', goal.x, goal.z);
    m.msg(goal === START ? 'De Vale Wacht komt over de voorde, op weg naar je dorp.' : 'De Vale Wacht komt over de voorde, op weg naar een bondgenoot.');
    m.ping(FORD.x, FORD.z + 2);
    if (k === 0) yield m.say('joris', 'Ze komen dwars door die wering! Sibrands eigen mannen laat het licht gewoon door.', { pause: false });
    yield m.wait(D.every);
  }
}

// all four towers down: the shield breaks, the ward goes out, and Sibrand stops smiling
function* shieldBreaks(m) {
  const W = m.sim, D = DIFF[m.diff] || DIFF.normal, sib = m.vars.sibrand;
  m.vars.shieldDown = true;
  for (const u of m.alive('wave')) if (near(u, ISLE, 16)) m.remove(u);
  yield m.shot({ x: ISLE.x, z: ISLE.z + 4, dist: 26, yaw: 0, pitch: 0.55 });
  yield m.wait(0.6);
  shield(m);
  W.emit({ type: 'starfall', x: ISLE.x, z: ISLE.z - 2, r: 8 });
  yield m.say(null, 'Zonder zijn torens houdt het schild het niet. Het breekt als een spiegel.');
  m.remove(m.vars.ward);
  W.emit({ type: 'poof', x: WARD.x, z: WARD.z });
  // his guard comes down out of the citadel
  const [gs, gb, gk] = D.isle, types = [...Array(gs).fill('swordsman'), ...Array(gb).fill('bowman'), ...Array(gk).fill('knight')];
  types.forEach((t, k) => {
    const a = (k / types.length) * Math.PI * 2;
    const u = m.spawn(t, 1, ISLE.x + Math.sin(a) * 3.5, ISLE.z + 0.5 + Math.cos(a) * 3, { tag: 'isle', home: true });
    W.emit({ type: 'poof', x: u.x, z: u.z });
  });
  yield m.shot({ x: sib.x, z: sib.z + 2, dist: 9, yaw: 0.2, pitch: 0.3 }, 2);
  yield m.say('sibrand', 'Dan zal ik het zelf moeten doen. Zoals altijd.');
  yield m.say('sibrand', 'Kom maar, kampioen. Je hamer raakt me wel, maar al die anderen? De kroon lacht ze uit.');
  yield m.shot({ x: FORD.x, z: FORD.z + 3, dist: 14, yaw: 0, pitch: 0.45 }, 2.5);
  yield m.say('joris', 'Hilde, Morwen, Marijn, Gorm: houd de oevers. Dit gevecht is van mij.');
  yield m.say('gorm', 'Sla hem één keer extra voor mijn smidse, Joris.');
  Object.assign(sib, { calm: false, invulnerable: false });
  m.ping(ISLE.x, ISLE.z);
}

// Joris against Sibrand: his star rain on whoever stands together on the island; at two thirds and one third he
// steps away through the light and calls up shades. Beaten (he does not die: `spared`) the fight is over
function* boss(m, D) {
  const W = m.sim, sib = m.vars.sibrand;
  m.thread(starRain(m, D));
  for (const at of [0.66, 0.33]) {
    yield m.until(() => sib.hp < sib.maxHp * at);
    const spot = { x: ISLE.x + (at > 0.5 ? -3.5 : 3.5), z: ISLE.z - 1 };
    W.emit({ type: 'poof', x: sib.x, z: sib.z });
    m.place(sib, spot.x, spot.z);
    sib.home = { ...spot };
    W.emit({ type: 'poof', x: spot.x, z: spot.z });
    const joris = m.hero(m.me, 'champion') || sib;
    for (let k = 0; k < D.shades; k++) {
      const a = (k / D.shades) * Math.PI * 2, u = m.spawn('shade', 1, joris.x + Math.sin(a) * 2.5, joris.z + Math.cos(a) * 2.5, { tag: 'isle' });
      m.order(u, 'amove', joris.x, joris.z);
    }
    yield m.say('sibrand', at > 0.5 ? 'Schimmen, uit het donker! Houd hem vast!' : 'Genoeg! Het licht van de ster is van MIJ!', { pause: false });
  }
  yield m.until(() => sib.hp <= sib.maxHp * 0.08);
  m.vars.beaten = true;
}
function* starRain(m, D) {
  const W = m.sim, sib = m.vars.sibrand;
  for (;;) {
    yield m.wait(D.stormEvery);
    if (m.vars.beaten || !alive(sib)) return;
    // where most of yours stand together, near him
    const foes = W.list.filter((e) => e.kind === 'unit' && alive(e) && e.owner >= 0 && W.isEnemy(1, e.owner) && near(e, sib, 9) && !e.d.air);
    if (!foes.length) continue;
    // every other one on your hero; the others where most of yours stand together
    const hero = (m.vars.rain = (m.vars.rain || 0) + 1) % 2 ? foes.find((u) => u.d.hero && u.owner === m.me) : null;
    const at = hero || foes.map((u) => ({ u, n: foes.filter((o) => near(o, u, 2.6)).length })).sort((a, b) => b.n - a.n)[0].u;
    const x = at.x, z = at.z;
    W.emit({ type: 'warn', x, z, r: 2.6 });
    yield m.wait(1.4);
    if (m.vars.beaten) return;
    W.emit({ type: 'starfall', x, z, r: 2.6 });
    W.queryUnits(x, z, 2.6, (o) => { if (alive(o) && W.isEnemy(1, o.owner)) W.applyDamage(o, D.storm, sib); });
  }
}

// the end of the fight: Joris does not put the crown on. He smashes it, and Asvleugel takes the heart up to the sky
function* crowning(m) {
  const W = m.sim, sib = m.vars.sibrand;
  for (const u of [...m.alive('isle'), ...m.alive('wave')]) m.remove(u);
  for (const e of W.list.filter((x) => x.kind === 'unit' && x.dead && !x.removed && near(x, ISLE, 9))) W.remove(e); // (the fallen shades too)
  // (Sibrand on one side, Joris on the other, the crown between them; everyone else steps back over the ford.
  // Without his crown Sibrand is a figure in the scene from here on: the same model, bare-headed)
  m.remove(sib);
  const ex = m.vars.exsib = m.landmark('exsibrand', ISLE.x - 2.4, ISLE.z - 0.3, { name: 'Sibrand', desc: 'De hofsterrenkundige, zonder kroon. Hij kijkt naar de grond.', size: 1, height: 2.9 }, { walk: true, rot: Math.PI / 2 });
  m.cast('sibrand', ex);
  const joris = m.hero(m.me, 'champion') || m.spawn('champion', 0, ISLE.x + 2.6, ISLE.z, { title: 'Joris IJzerhart' });
  joris.invulnerable = true;
  m.cast('joris', joris);
  m.place(joris, ISLE.x + 2.6, ISLE.z + 0.3);
  for (const u of W.list.filter((e) => e.kind === 'unit' && alive(e) && e !== joris && near(e, ISLE, 8))) m.place(u, FORD.x, FORD.z + 3);
  m.face(joris, ex);
  const crown = m.landmark('valecrown', ISLE.x, ISLE.z + 0.6, { name: 'De Vale Kroon', desc: 'Een ring van bleke punten. Het Hart van de Ember gloeit er nog in.', size: 1, height: 0.6 }, { walk: true });
  W.emit({ type: 'poof', x: crown.x, z: crown.z });
  yield m.shot({ x: ISLE.x, z: ISLE.z + 0.5, dist: 10, yaw: 0, pitch: 0.38 });
  yield m.say(null, 'De kroon valt van Sibrands hoofd en rolt door het gras.');
  yield m.say('sibrand', 'Ik wilde de magie redden. Met de ster bij mij zou niemand haar ooit nog kwijtraken.');
  yield m.say('hilde', 'Pak hem, Joris. Jij hebt hem verdiend. Koning Joris, dat klinkt toch niet slecht?');
  yield m.walk(joris, crown.x + 1.2, crown.z, { face: crown });
  yield m.say('joris', 'Een kroon die je moet stelen, is geen kroon. En een ster hoort niet op een hoofd.');
  yield m.shot({ x: crown.x, z: crown.z + 0.5, dist: 7, yaw: 0, pitch: 0.35 }, 1);
  W.emit({ type: 'slam', x: crown.x, z: crown.z, r: 2.5 });
  W.emit({ type: 'starfall', x: crown.x, z: crown.z, r: 2 });
  m.remove(crown);
  const heart = m.landmark('emberheart', crown.x, crown.z, { name: 'Het Hart van de Ember', desc: 'Het hart van de gevallen ster. Warm als een kachel, en het zoemt een beetje.', size: 1, height: 1.8 }, { walk: true });
  yield m.say(null, 'Eén klap met de hamer. Van de Vale Kroon blijft niets over, behalve het Hart van de Ember.');
  // Asvleugel comes for the heart
  const asv = m.spawn('ashwing', 0, ISLE.x + 0.5, ISLE.z - 3.4, { title: 'Asvleugel' });
  Object.assign(asv, { calm: true, invulnerable: true });
  m.cast('asvleugel', asv);
  W.emit({ type: 'poof', x: asv.x, z: asv.z });
  m.face(asv, heart);
  yield m.shot({ x: ISLE.x, z: ISLE.z - 0.5, dist: 12.5, yaw: 0, pitch: 0.35 }, 1.5);
  yield m.say('asvleugel', 'Je hebt hem niet opgezet, kleine koning. Dan was ik dus niet voor niets wakker.');
  yield m.say('asvleugel', 'Draken vliegen hoog. Hoger dan wie ook. Dit is mijn werk.');
  m.remove(heart);
  W.emit({ type: 'poof', x: heart.x, z: heart.z });
  m.remove(asv);
  W.emit({ type: 'poof', x: asv.x, z: asv.z });
  m.sky({ beam: { x: ISLE.x, z: ISLE.z } });
  yield m.shot({ x: ISLE.x, z: ISLE.z, dist: 34, yaw: 0, pitch: 0.2 }, 3);
  yield m.say(null, 'Asvleugel draagt het Hart van de Ember omhoog, hoger dan ooit een draak vloog.');
  m.hold('De ster staat aan de hemel', 0);
  yield m.say(null, 'En de ster keert terug aan de hemel. De nacht is voorbij, en de leylijnen gloeien weer. Voor iedereen.');
  m.sky({ beam: null });
}

// the epilogue: Otto, the pact, Grommel, Sibrand, and one splinter
function* epilogue(m) {
  const W = m.sim, sib = m.vars.exsib, joris = m.actor('joris') || m.hero(m.me, 'champion');
  const at = { x: 52, z: 62 }, PACT = { x: 42, z: 60 };
  for (const u of m.alive('wave')) m.remove(u);
  // (the shore is a stage this morning: whoever stands about on it goes home)
  const cast = new Set(Object.values(m.actors));
  for (const u of W.list.filter((e) => e.kind === 'unit' && alive(e) && !cast.has(e) && !e.d.hero && (near(e, at, 9) || near(e, PACT, 8) || near(e, FORD, 6)))) m.place(u, START.x, START.z - 12);
  // Koning Otto: a teapot, and then himself again
  const pot = m.landmark('teapot', at.x + 1.5, at.z, { name: 'Een theepot', desc: 'Wit, met blauwe bloemetjes en een piepklein kroontje op het deksel.', size: 1, height: 1 }, { walk: true });
  if (joris) { m.place(joris, at.x - 1, at.z + 0.8); m.face(joris, pot); }
  // (filmed from over the lake: the woods behind them, not in front of the camera)
  yield m.shot({ x: at.x + 0.3, z: at.z, dist: 9, yaw: Math.PI - 0.15, pitch: 0.42 });
  yield m.say(null, 'De volgende ochtend, aan de oever van het Spiegelmeer.');
  W.emit({ type: 'poof', x: pot.x, z: pot.z });
  m.remove(pot);
  const otto = m.landmark('otto', at.x + 1.5, at.z, { name: 'Koning Otto', desc: 'De koning van Ember. Weer helemaal zichzelf, en een beetje naar thee ruikend.', size: 1, height: 2.1 }, { walk: true, rot: -Math.PI / 2 });
  m.cast('otto', otto);
  yield m.say('otto', 'Brr! Wie heeft al mijn theepotten afgewassen? Ik voel me zo... schoon.');
  yield m.say('otto', 'Joris IJzerhart! Kniel, dan sla ik je tot ridder van Ember.');
  yield m.say('joris', 'Eh, majesteit. Mag ik in plaats daarvan een boerderij?');
  yield m.say('otto', 'Een boerderij. Goed. Maar dan kom ik op zondag theedrinken.');
  // the Pact van Vijf
  const stone = m.landmark('pactstone', PACT.x, PACT.z, { name: 'De Paktsteen', desc: 'Een ronde tafel van steen met een lange rol perkament erop, en vijf ganzenveren in vijf kleuren.', size: 2, height: 1.3 }, { walk: true });
  const five = [['joris', 0, 'champion'], ['hilde', 3, 'boarmaster'], ['morwen', 4, 'twilightqueen'], ['marijn', 5, 'tidelord'], ['gorm', 6, 'firebeard']];
  five.forEach(([who, pid, type], k) => {
    const h = m.actor(who) || m.hero(pid, type) || m.spawn(type, pid, stone.x, stone.z + 3, {});
    m.cast(who, h);
    h.invulnerable = true; h.calm = true;
    const a = (k / 5) * Math.PI * 2 + 0.3;
    m.place(h, stone.x + Math.sin(a) * 2.6, stone.z + Math.cos(a) * 2.6);
    m.face(h, stone);
  });
  yield m.shot({ x: stone.x, z: stone.z, dist: 11, yaw: Math.PI, pitch: 0.5 }, 2);
  yield m.say(null, 'Hilde, Morwen, Marijn en Gorm tekenen het Pact van Vijf. Joris tekent ook, met een kruisje.');
  yield m.say('morwen', 'Het maanlicht is voor iedereen. Dat schrijven we erin.');
  yield m.say('marijn', 'En het water. En de vis. Vooral de vis.');
  yield m.say('hilde', 'En niemand hakt nog een boom om zonder het eerst te vragen.');
  yield m.say('gorm', 'En als er weer iemand een kroon wil, smeed ik hem niet. Hoeveel theepotten hij ook bouwt.');
  // Grommel, Koninklijk Tolmeester
  const grommel = m.spawn('troll', NEUTRAL, FORD.x + 1.5, FORD.z - 1, { title: 'Grommel' });
  Object.assign(grommel, { calm: true, invulnerable: true });
  m.cast('grommel', grommel);
  m.face(grommel, ISLE); // (his ford: he looks out over it)
  const splinter = m.landmark('splinter', FORD.x + 3, FORD.z - 1, { name: 'Gloeiende splinter', desc: 'Een splinter van de ster. Grommel houdt er zijn tolbriefjes mee op hun plek.', size: 1, height: 1 }, { walk: true });
  yield m.shot({ x: FORD.x + 2, z: FORD.z - 0.5, dist: 10, yaw: Math.PI - 0.3, pitch: 0.32 }, 2); // (from over the lake)
  yield m.say(null, 'Grommel wordt benoemd tot Koninklijk Tolmeester. Hij krijgt de voorde naar het eiland.');
  yield m.say('grommel', 'Vijf goud per poot! Eh... per persoon. Ik heb ook weer stempelkaarten.');
  // Sibrand, in the observatory, with a soft cloth
  if (alive(sib)) {
    yield m.shot({ x: sib.x, z: sib.z + 0.5, dist: 9, yaw: 0.2, pitch: 0.3 }, 2);
    yield m.say(null, 'Sibrand wordt verbannen naar zijn sterrenwacht. Elke nacht moet hij de ster poetsen.');
    yield m.say('sibrand', 'Elke nacht. Met een zachte doek. Zonder strepen...');
  }
  // the last shot: the star, and the splinter that is not in it
  yield m.shot({ x: splinter.x, z: splinter.z, dist: 5, yaw: 0.4, pitch: 0.3 }, 2.5);
  yield m.say(null, 'De nieuwe ster schittert boven Ember. Maar er ontbreekt één splinter...');
  yield m.say(null, '...die gebruikt Grommel als presse-papier.');
  yield m.say(null, 'Wordt vervolgd in De Kronieken II: De Gebroken Ster.');
}

// the credits, in a scene of their own (skipping them skips only them)
function* credits(m) {
  yield m.shot({ x: LAKE.x, z: LAKE.z, dist: 46, yaw: 0, pitch: 0.7 }, 0);
  yield m.credits([
    '# De Kronieken van Ember',
    'Een campagne van WebWar in negen missies',
    '## Met',
    'Joris IJzerhart | de kampioen',
    'Hilde Zwijnhoeder | de Woudclans',
    'Koningin Morwen | het Maanhof',
    'Getijdenvorst Marijn | de Getijdenkust',
    'Vuurbaard Gorm | het Smidsvolk',
    'Asvleugel | de oudste draak van Ember',
    'Meester Sibrand | de hofsterrenkundige',
    'Koning Otto | een theepot, meestal',
    'Grommel | Koninklijk Tolmeester',
    'Bubbel | een kraak',
    'Boer Teun | Emberdal',
    'Sergeant Bram | de brug',
    'Dikke Dirk | een bandiet, vroeger',
    '## De missies',
    'Akte I | Het Gestolen Goud, De Nacht van de Volle Maan, Grommels Brug',
    'Akte II | Het Woudpact, Het Hof in de Schemer, Tij tegen Tij',
    'Akte III | Onder de Askam, Asvleugels Nest, Kroning',
    '## Gemaakt met',
    'three.js | het beeld',
    'PeerJS | samen spelen',
    'Claude | code, verhaal en heel veel theepotten',
    '## Met dank aan',
    'iedereen die meespeelde en meedacht',
    '!Bedankt voor het spelen.',
  ], 36);
}
