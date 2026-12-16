// Campaign, Akte III, missie 8: Asvleugels Nest (docs/campagne.md). On the Drakenkam the old dragon Asvleugel sleeps on
// her nest, and in her egg glows the last splinter of the star: Sibrand needs it for the Vale Kroon. Joris builds a town
// at the foot of the mountain; Hilde and her clan and Gorm and his smiths have their own, and play as computer allies.
// Together they hold the nest against the Vale Wacht: soldiers up the Vale Pas, and ash vultures through the air that
// go for the egg. Then they take Sibrand's camp. The temptation: a hero can carry the egg home instead of back to the
// nest. It hatches into a young dragon of your own, but Asvleugel will not fight for a thief.
// What you learn: an ultimate (Joris reaches level 6: Hemelhamer) and the air (only bows, towers and flyers reach a
// flyer). The twist: the magic is not running out because the star is broken, but because it lies on the ground.
import { HERO_XP } from '../config.js';
import { factionOf } from '../factions/index.js';
import { valley, build } from './mapkit.js';
import { hypot } from '../dmath.js';

// the Drakenkam: your town in the south-west, Hilde's clan in the south-east, Gorm's smiths in the north-west, the
// nest on the mountain in the middle, and the camp of the Vale Wacht in the north-east, at the top of the Vale Pas
const START = { x: 18, z: 78 }, HILDE = { x: 79, z: 80 }, GORM = { x: 17, z: 28 }, CAMP = { x: 79, z: 18 };
const NEST = { x: 48, z: 44 };
const MINES = [{ x: 9, z: 87 }, { x: 86, z: 87 }, { x: 9, z: 20 }];
// where the Vale Wacht comes from: the camp gate (down the Vale Pas), and the north ridge (round past Gorm's town)
const GATE = { x: 72, z: 25 }, RIDGE = { x: 46, z: 12 };
const BANNER = { x: 82, z: 14 };
// where the thieves among the vultures wait (high over the Vale Pas) until the soldiers are at the nest
const PERCH = { x: 62, z: 27 };

// What the difficulty changes: Asvleugel's health, the waves (each: [where, swords, bows, knights, shades, vultures]),
// seconds to get ready and between them, the vultures that go for the egg, the stardust Asvleugel gives Joris, and the
// camp (its towers, its guards, its banner's health), what each ally has ready when you come (melee, ranged), and
// `snap`: on easy Asvleugel snaps a thief out of the air by her egg, once every so many seconds.
const DIFF = {
  easy: {
    dragon: 6500, prep: 100, every: 80, stardust: 120, gold: 700, lumber: 450,
    waves: [['gate', 4, 2, 0, 2, 0], ['gate', 4, 3, 0, 2, 2], ['ridge', 5, 3, 0, 3, 2], ['gate', 5, 3, 1, 3, 3]],
    thieves: 1, grip: 0.7, towers: 2, guards: 6, banner: 2400, allies: [4, 3], snap: 15,
  },
  normal: {
    dragon: 5000, prep: 90, every: 70, stardust: 100, gold: 600, lumber: 350,
    waves: [['gate', 6, 3, 0, 3, 0], ['gate', 6, 4, 1, 3, 3], ['ridge', 7, 4, 1, 4, 3], ['gate', 7, 5, 2, 4, 4], ['both', 8, 5, 2, 5, 5]],
    thieves: 2, grip: 0.55, towers: 3, guards: 9, banner: 3200, allies: [3, 2],
  },
  hard: {
    dragon: 4200, prep: 80, every: 62, stardust: 80, gold: 500, lumber: 300,
    waves: [['gate', 8, 4, 1, 4, 0], ['gate', 8, 5, 1, 4, 4], ['ridge', 9, 5, 2, 5, 4], ['gate', 9, 6, 2, 5, 5], ['both', 10, 6, 3, 6, 6]],
    thieves: 3, grip: 0.4, towers: 4, guards: 12, banner: 4000, allies: [2, 2],
  },
};

export function drakenkam() {
  const c = (x, z, r) => ({ c: [x, z], r }), path = (a, b, w = 2.6) => ({ a, b, w });
  return valley({
    name: 'De Drakenkam', landscape: 'winter', seed: 83, forest: 3, hills: 4.2, plateauTrees: 0.2,
    open: [
      c(START.x, START.z, 12), c(HILDE.x, HILDE.z, 12), c(GORM.x, GORM.z, 12), c(CAMP.x, CAMP.z, 11),
      c(NEST.x, NEST.z, 10),
      path([25, 71], [41, 52]), path([72, 73], [55, 52]), path([24, 32], [40, 41]),   // up to the nest from each town
      path([GATE.x, GATE.z], [55, 37], 2.8),                                          // the Vale Pas
      path([16, 66], [16, 40]), path([30, 82], [67, 82]),                             // between the towns, along the foot
      path([26, 21], [RIDGE.x, RIDGE.z], 2.3), path([RIDGE.x, RIDGE.z], [70, 16], 2.3), // the north ridge
      path([86, 30], [86, 68], 2.3),                                                  // the east path, camp to Hilde
    ],
    dirt: [path([25, 71], [41, 52], 1.1), path([GATE.x, GATE.z], [55, 37], 1.3), c(NEST.x, NEST.z, 4)],
    starts: [START, CAMP, HILDE, GORM],
    mines: MINES,
    ley: [{ x: 34, z: 62 }],
    clear: [{ ...NEST, r: 6 }, { ...BANNER, r: 3 }],
  });
}

const near = (a, b, r) => hypot(a.x - b.x, a.z - b.z) < r;
const alive = (e) => e && !e.dead && !e.removed;
const heroesOf = (m, pid) => m.sim.list.filter((e) => e.owner === pid && e.kind === 'unit' && e.d.hero && alive(e));
const keepOf = (m) => m.sim.list.find((e) => e.owner === m.me && e.kind === 'building' && factionOf(m.sim.players[m.me].faction).halls.includes(e.type) && alive(e));
const hasEgg = (u) => !!(u.inv && u.inv.some((it) => it && it.type === 'dragonegg'));

export default {
  id: 'm8',
  title: 'Asvleugels Nest',
  act: 3,
  n: 8,
  place: 'De Drakenkam',
  blurb: 'Verdedig met Hilde en Gorm het nest van de oude draak Asvleugel tegen de Vale Wacht en zijn asgieren. In haar ei gloeit de laatste splinter die Sibrand nodig heeft.',
  map: () => build(drakenkam(), 'missie-8-drakenkam'),
  // you (the Kingdom), the Vale Wacht (player 1, no town: a camp the script builds), Hilde's clan and Gorm's smiths:
  // computer players on your side, who guard the nest with you and go for the camp when the script says so (ai: their
  // difficulty, whatever yours is)
  players: [
    { faction: 'koninkrijk' },
    { faction: 'koninkrijk', name: 'De Vale Wacht', empty: true },
    { faction: 'woudclans', name: 'Hilde' },
    { faction: 'smidsvolk', name: 'Gorm' },
  ],
  ai: { 2: 'normal', 3: 'normal' },
  lose: false, // (the script says when: the nest, the egg or your castle)
  speakers: {
    joris: { name: 'Joris IJzerhart', unit: 'champion', pid: 0 },
    hilde: { name: 'Hilde Zwijnhoeder', unit: 'boarmaster', pid: 3 },
    gorm: { name: 'Vuurbaard Gorm', unit: 'firebeard', pid: 4 },
    asvleugel: { name: 'Asvleugel', unit: 'ashwing', pid: null },
  },

  setup(m) {
    const W = m.sim, D = DIFF[m.diff] || DIFF.normal, P = W.players[0];
    for (const pid of [0, 3, 4]) W.players[pid].team = 7;
    W.players[1].team = 8;
    W.nestEgg = true; // (the computer's heroes leave this egg alone)
    P.gold = D.gold; P.lumber = D.lumber;
    // the three heroes, the ones who came this far
    const joris = m.hero(0, 'champion'), hilde = m.hero(3, 'boarmaster'), gorm = m.hero(4, 'firebeard');
    Object.assign(joris, { title: 'Joris IJzerhart' });
    Object.assign(hilde, { title: 'Hilde Zwijnhoeder' });
    Object.assign(gorm, { title: 'Vuurbaard Gorm' });
    veteran(m, joris, 5, ['slam', 'bless', 'slam', 'bless']);
    veteran(m, hilde, 4, []);
    veteran(m, gorm, 4, []);
    m.cast('joris', joris); m.cast('hilde', hilde); m.cast('gorm', gorm);
    // the nest, Asvleugel and her egg
    m.landmark('campDragon', NEST.x, NEST.z + 1, { name: 'Het nest van Asvleugel', desc: 'Een kring van zwartgeblakerde rotsen op de top van de Drakenkam. Er ligt goud, er liggen botten, en er ligt een ei.', size: 1, height: 0.8 }, { walk: true });
    const asv = m.spawn('ashwing', 0, NEST.x, NEST.z - 1.5, { title: 'Asvleugel', hp: D.dragon, tag: 'asvleugel' });
    asv.home = { x: asv.x, z: asv.z };
    asv.rot = asv.prot = Math.PI;
    m.cast('asvleugel', asv);
    nestEgg(m);
    // the camp of the Vale Wacht: barracks, towers, its guards, and the pale banner
    m.build('barracks', 1, CAMP.x - 5, CAMP.z + 3, { tag: 'camp' });
    m.build('barracks', 1, CAMP.x + 4, CAMP.z + 5, { tag: 'camp' });
    const tw = [[CAMP.x - 8, CAMP.z + 9], [CAMP.x + 1, CAMP.z + 11], [CAMP.x - 10, CAMP.z - 2], [CAMP.x + 8, CAMP.z + 12]];
    for (const [x, z] of tw.slice(0, D.towers)) m.build('tower', 1, x, z, { tag: 'camp' });
    const ban = m.landmark('valebanner', BANNER.x, BANNER.z, { name: 'De Vale Banier', desc: 'De banier van de Vale Wacht: een bleke kroon op een veld van as. Zolang hij wappert, blijven ze komen.', size: 2, height: 4 });
    Object.assign(ban, { owner: 1, hp: D.banner, maxHp: D.banner, armor: 4, invulnerable: false, landmark: false });
    ban.d = { ...ban.d, hp: D.banner, armor: 4, sight: 8 };
    m.tag('camp', ban);
    m.vars.banner = ban;
    for (let k = 0; k < D.guards; k++) {
      const a = (k / D.guards) * Math.PI * 2, r = 5 + (k % 3);
      const u = m.spawn(k % 3 === 2 ? 'bowman' : 'swordsman', 1, CAMP.x + Math.sin(a) * r, CAMP.z + 2 + Math.cos(a) * r, { tag: 'guards' });
      u.home = { x: u.x, z: u.z };
    }
    // the allies have been here a while: a barracks, two farms and some soldiers each; and they guard the nest with you
    for (const [pid, at] of [[3, HILDE], [4, GORM]]) {
      const R = factionOf(W.players[pid].faction).ai, toNest = Math.atan2(NEST.x - at.x, NEST.z - at.z);
      const ox = Math.sin(toNest), oz = Math.cos(toNest);
      m.build(R.barracks, pid, at.x + ox * 7 - oz * 3, at.z + oz * 7 + ox * 3);
      m.build(R.farm, pid, at.x - ox * 6 + oz * 5, at.z - oz * 6 - ox * 5);
      m.build(R.farm, pid, at.x - ox * 6 - oz * 5, at.z - oz * 6 + ox * 5);
      const [melee, ranged] = D.allies, types = [...Array(melee).fill(R.melee), ...Array(ranged).fill(R.ranged)];
      types.forEach((t, k) => m.spawn(t, pid, at.x + ox * 5 + oz * (k - types.length / 2) * 1.2, at.z + oz * 5 - ox * (k - types.length / 2) * 1.2));
      const ai = m.ally(pid);
      if (ai) Object.assign(ai, { guard: { x: NEST.x, z: NEST.z, r: 12 }, hold: true }); // (the camp comes later)
    }
  },

  *intro(m) {
    const asv = m.actor('asvleugel'), joris = m.actor('joris');
    yield m.shot({ x: NEST.x, z: NEST.z, dist: 26, yaw: 0.4, pitch: 0.6 });
    m.shot({ x: NEST.x, z: NEST.z, dist: 14, yaw: 0.15, pitch: 0.5 }, 9);
    yield m.say(null, 'De Drakenkam. Op de top slaapt Asvleugel, de oudste draak van Ember, op haar nest.');
    yield m.say(null, 'In haar ei gloeit iets. Geen vuur, maar sterrenlicht: de laatste splinter van de ster.');
    yield m.shot({ x: CAMP.x - 2, z: CAMP.z + 4, dist: 18, yaw: -0.3, pitch: 0.55 }, 2.5);
    yield m.say(null, 'Aan de overkant van de Vale Pas wappert een bleke banier. De Vale Wacht is er al.');
    yield m.shot({ x: START.x + 2, z: START.z - 3, dist: 14, yaw: 0.35, pitch: 0.5 }, 2.5);
    yield m.say('joris', 'Sibrand wil die splinter voor zijn kroon. Als hij het ei krijgt, is Ember van hem.');
    yield m.say('hilde', 'Mijn clan staat in het oosten. Wij houden het nest mee in de gaten.');
    yield m.say('gorm', 'En mijn smeden in het noorden. Die gieren van Sibrand zijn snel, kampioen. Zorg voor bogen.');
    yield m.shot({ x: NEST.x, z: NEST.z - 1, dist: 10, yaw: 0.2, pitch: 0.42 }, 2);
    m.face(asv, joris);
    yield m.say('asvleugel', 'Mensen op mijn berg. Ik ruik koningsbloed... en theepot.');
    yield m.say('asvleugel', 'Verdedig mijn nest als je wilt, kleine koning. Maar wie mijn ei meeneemt, is mijn vriend niet meer.');
  },

  *script(m) {
    const D = DIFF[m.diff] || DIFF.normal, W = m.sim;
    m.thread(lost(m));
    m.thread(eggWatch(m));
    if (D.snap) m.thread(snap(m, D));
    m.thread(temptation(m));
    m.goal('nest', `Verdedig het nest van Asvleugel tegen de Vale Wacht (golf 1 van ${D.waves.length})`);
    m.goal('dragon', 'Asvleugel mag niet vallen');
    m.goal('egg', 'Laat Sibrand het ei niet stelen');
    m.goal('allies', 'Tip: Hilde en Gorm zijn computerspelers aan jouw kant. Ze bouwen hun eigen dorp en bewaken het nest mee', { optional: true });
    m.ping(NEST.x, NEST.z);
    yield m.say('joris', 'Bouw een dorp, en zorg dat er soldaten bij het nest staan als ze komen.', { pause: false });
    yield m.wait(D.prep);
    for (let k = 0; k < D.waves.length; k++) {
      m.goal('nest', `Verdedig het nest van Asvleugel tegen de Vale Wacht (golf ${k + 1} van ${D.waves.length})`, { quiet: true });
      wave(m, D, D.waves[k], k);
      if (k === 0) yield m.say('gorm', 'Daar komen ze, de Vale Pas af!', { pause: false });
      if (D.waves[k][5] && !m.vars.airSaid) {
        m.vars.airSaid = true;
        m.goal('air', 'Tip: een asgier vliegt. Alleen boogschutters, torens en vliegers (de zwanenridder) raken hem', { optional: true });
        yield m.say('hilde', 'Asgieren! Ze vliegen recht op het ei af!', { pause: false });
      }
      if (D.waves[k][0] === 'ridge') yield m.say('gorm', 'Ze komen ook over de noordkam, langs mijn smidse!', { pause: false });
      yield m.wait(D.every);
      if (k === 0) yield* level6(m, D);
    }
    yield m.until(() => !m.alive('wave').length || W.time > (m.vars.lastWave || W.time) + 60);
    m.done('nest');
    // the camp: now you, Hilde and Gorm go up the Vale Pas
    m.goal('camp', 'Val met Hilde en Gorm het kamp van de Vale Wacht aan en sla de Vale Banier kapot');
    m.ping(BANNER.x, BANNER.z);
    for (const pid of [3, 4]) { const ai = m.ally(pid); if (ai) Object.assign(ai, { target: m.vars.banner, guard: null, hold: false }); }
    m.done('allies');
    yield m.say('hilde', 'Het nest houdt het. Nu hun kamp! Mijn clan gaat de Vale Pas op.', { pause: false });
    yield m.say('gorm', 'Mijn smeden ook. Kampioen, die banier is voor jouw hamer.', { pause: false });
    m.thread(function* () { for (;;) { push(m, BANNER); yield m.wait(5); } }());
    yield m.until(() => !alive(m.vars.banner));
    m.done('camp');
    for (const id of ['dragon', 'egg']) if (m.goals.find((g) => g.id === id && g.state === 'open')) m.done(id);
    yield m.scene(truth);
    m.win(m.vars.thief ? 'Het kamp is gevallen. Maar Asvleugel neemt haar jong mee, en ze vertrouwt je nooit meer.' : 'Het kamp is gevallen, het ei is veilig, en Asvleugel weet waar de ster hoort.');
  },
};

// a hero who has come a long way already: a level, and its first spells learned
function veteran(m, u, level, spells) {
  m.sim.gainXp(u, HERO_XP[level - 1] - (u.xp || 0));
  const R = m.sim.players[u.owner].heroes[u.type];
  for (const k of spells) { R.skill[k] = (R.skill[k] || 0) + 1; R.pts--; }
}

// what loses the mission: Asvleugel (while she is on your side), the egg, your castle
function* lost(m) {
  yield m.until(() => (!m.vars.thief && !alive(m.actor('asvleugel'))) || !keepOf(m) || m.vars.stolen);
  if (m.vars.stolen) m.lose('Sibrand heeft het ei. De laatste splinter is van hem.');
  else if (!keepOf(m)) m.lose('Je burcht is gevallen.');
  else m.lose('Asvleugel is gevallen. Het nest is van de Vale Wacht.');
}

// one band of the Vale Wacht: soldiers up the Vale Pas (or over the north ridge) to the nest, and ash vultures straight
// at the egg (the first ones that get to it grab it)
function wave(m, D, [from, swords, bows, knights, shades, vultures], k) {
  const W = m.sim, fronts = from === 'both' ? [GATE, RIDGE] : [from === 'ridge' ? RIDGE : GATE];
  const goal = () => (m.vars.thief ? keepOf(m) || NEST : NEST);
  fronts.forEach((F, f) => {
    const types = [...Array(swords).fill('swordsman'), ...Array(bows).fill('bowman'), ...Array(knights).fill('knight'), ...Array(shades).fill('shade')];
    const share = fronts.length > 1 ? types.filter((_, i) => i % 2 === f) : types;
    share.forEach((t, i) => {
      const u = m.spawn(t, 1, F.x + (i % 4) * 1.2 - 1.8, F.z - 1 - Math.floor(i / 4) * 1.2, { tag: 'wave' });
      const g = goal();
      m.order(u, 'amove', g.x, g.z);
    });
    m.ping(F.x, F.z);
  });
  for (let i = 0; i < vultures; i++) {
    const v = m.spawn('asgier', 1, CAMP.x - 4 + i * 1.3, CAMP.z + 6, { tag: 'wave' });
    if (i < D.thieves) { m.tag('thieves', v); v.thief = true; }
    const g = goal();
    if (v.thief) m.order(v, 'move', PERCH.x + i - 1, PERCH.z); else m.order(v, 'amove', g.x, g.z);
  }
  m.msg(k === 0 ? 'De Vale Wacht komt de Vale Pas af!' : 'Een nieuwe golf van de Vale Wacht!');
  m.vars.lastWave = W.time;
}

// the Vale Wacht that stands about doing nothing goes on: to the nest, or (at the end) to defend its banner
function push(m, to) {
  for (const u of m.alive('wave')) if (u.order.type === 'idle') m.order(u, 'amove', to.x, to.z);
}

// the egg. In the nest it is part of the nest (a landmark): a hero of yours who steps on it picks it up, nobody else
// does. The vultures that are thieves fly at it; one that gets to it grabs it and flies to the camp. Shot down, it drops
// the egg (now a thing on the ground); a hero of yours who brings it back to the nest puts it back, and one of Hilde's
// or Gorm's who finds it brings it back straight away
const EGG = { x: NEST.x, z: NEST.z - 4 };
function nestEgg(m) {
  m.vars.eggMark = m.landmark('dragonEgg', EGG.x, EGG.z, { name: 'Het ei van Asvleugel', desc: 'Warm, schubbig en zo groot als een melkbus. Binnenin gloeit sterrenlicht.', size: 1, height: 0.6 }, { walk: true });
}
function* eggWatch(m) {
  const W = m.sim;
  const take = (h) => { // (out of the inventory of the hero who has it)
    const s = h.inv.findIndex((it) => it && it.type === 'dragonegg');
    h.inv[s] = null; W.refreshHero(h);
  };
  for (;;) {
    yield m.wait(0.25);
    if (m.vars.thief || m.result) return;
    const mark = alive(m.vars.eggMark) ? m.vars.eggMark : null, egg = W.items.find((it) => it.type === 'dragonegg');
    for (const h of heroesOf(m, m.me)) if (!hasEgg(h)) h.eggFound = !!egg; // (the egg lies on the ground: whoever gets it next found it there)
    // in the nest: a hero of yours sent to it (right-click on the egg) picks it up; one that walks over it in a fight
    // leaves it lying
    if (mark) {
      for (const u of heroesOf(m, m.me)) if (u.order.type === 'move' && u.order !== u.eggLeft && near(u.order, mark, 2)) u.eggGo = W.time;
      const h = heroesOf(m, m.me).find((u) => near(u, mark, 1.1) && u.inv.indexOf(null) >= 0 && W.time - (u.eggGo ?? -9) < 1);
      if (h) {
        m.remove(mark); m.vars.eggMark = null;
        W.giveItem(h, 'dragonegg');
        W.emit({ type: 'itemPick', p: h.owner, item: 'dragonegg', x: mark.x, z: mark.z, unit: h.type });
      }
    }
    for (const h of heroesOf(m, m.me)) {
      if (!hasEgg(h)) { h.eggAway = false; h.eggNear = null; continue; }
      // (an egg under your arm is safe from the vultures: whoever stays by the nest with it, gets it taken back)
      h.eggNear = near(h, NEST, 9) ? h.eggNear ?? W.time : null;
      if (W.time - (h.eggNear ?? W.time) > 6) {
        h.eggNear = null; h.eggAway = false;
        take(h); nestEgg(m);
        if (m.goals.find((g) => g.id === 'back' && g.state === 'open')) m.done('back');
        yield m.say('asvleugel', 'Geef hier. Een ei hoort in het nest, niet onder de arm van een kleine koning.', { pause: false });
        continue;
      }
      if (!near(h, NEST, 9) || h.eggFound) h.eggAway = true; // (picked up off the ground, where a vulture dropped it: that is bringing it back)
      h.eggFound = false;
      if (!h.eggAway || !near(h, NEST, 4)) continue; // (picking it up in the nest is not bringing it back)
      h.eggAway = false; h.eggLeft = h.order; h.eggGo = -9; // (the walk that brought it back does not pick it up again)
      take(h); nestEgg(m);
      m.done('back');
      yield m.say('asvleugel', 'Je bracht het terug. Dat had ik niet gedacht, kleine koning.', { pause: false });
    }
    for (const pid of [3, 4]) for (const h of heroesOf(m, pid)) if (hasEgg(h)) {
      take(h); nestEgg(m);
      yield m.say(pid === 3 ? 'hilde' : 'gorm', 'Het ei! Ik heb het terug in het nest gelegd.', { pause: false });
    }
    // a vulture that carries the egg: at the camp it is gone; shot down, it drops it
    // (an egg like a milk churn: hit hard enough, he lets go of it; `grip`, below what share of his life)
    const carrier = m.vars.carrier;
    if (carrier) {
      if (!alive(carrier) || carrier.hp < carrier.maxHp * (DIFF[m.diff] || DIFF.normal).grip) {
        m.vars.carrier = null;
        for (const v of m.alive('thieves')) { v.thief = false; m.order(v, 'amove', NEST.x, NEST.z); } // (the others take fright: one try a wave)
        if (alive(carrier)) { Object.assign(carrier, { slowT: 0, slowS: 1 }); m.order(carrier, 'move', PERCH.x, PERCH.z - 6); }
        const it = W.dropItem('dragonegg', ...reachable(m, carrier.x, carrier.z));
        m.goal('egg', 'Laat Sibrand het ei niet stelen', { quiet: true });
        m.goal('back', 'Breng het ei terug naar het nest (een held van jou kan het oppakken)');
        m.ping(it.x, it.z);
        yield m.say('gorm', alive(carrier) ? 'Geraakt! Hij laat het ei vallen. Snel, terug naar het nest ermee!' : 'Neergeschoten! Het ei ligt daar. Snel, terug naar het nest ermee!', { pause: false });
      } else if (near(carrier, BANNER, 5)) { m.vars.stolen = true; return; }
      else if (carrier.order.type !== 'move') m.order(carrier, 'move', BANNER.x, BANNER.z);
      continue;
    }
    // the thieves go for the egg, in the nest or wherever it lies: once the soldiers are at the nest (or after a while)
    const at = mark || egg;
    if (!at) continue;
    const dive = m.alive('wave').some((u) => !u.d.air && near(u, NEST, 13)) || W.time > (m.vars.lastWave || 0) + 35;
    for (const v of m.alive('thieves').filter((u) => u.thief)) {
      if (!dive) { if (v.order.type === 'idle' || (v.order.type === 'move' && !near(v.order, PERCH, 2))) m.order(v, 'move', PERCH.x + (v.id % 3) - 1, PERCH.z); continue; }
      if (near(v, at, 1.4)) {
        if (mark) { m.remove(mark); m.vars.eggMark = null; } else W.items.splice(W.items.indexOf(egg), 1);
        m.vars.carrier = v;
        Object.assign(v, { slowT: 9999, slowS: 0.5, slowA: 0 }); // (an egg like a milk churn: half as fast)
        m.order(v, 'move', BANNER.x, BANNER.z);
        W.emit({ type: 'poof', x: at.x, z: at.z });
        m.goal('egg', 'Een asgier heeft het ei! Schiet op hem: geraakt laat hij het vallen, maar bij het kamp is het weg', { quiet: true });
        m.ping(v.x, v.z);
        yield m.say('joris', 'Een gier heeft het ei! Schiet hem uit de lucht!', { pause: false });
        break;
      }
      if (v.order.type !== 'move' || hypot(v.order.x - at.x, v.order.z - at.z) > 1) m.order(v, 'move', at.x, at.z);
    }
  }
}

// (on easy) Asvleugel keeps an eye on her egg: a thief that comes close to her gets snapped out of the air
function* snap(m, D) {
  const W = m.sim;
  for (;;) {
    yield m.wait(0.25);
    const asv = m.actor('asvleugel');
    if (!asv || m.vars.thief) return;
    const v = m.alive('thieves').find((u) => u.thief && near(u, asv, 4.5) && u !== m.vars.carrier);
    if (!v) continue;
    asv.rot = Math.atan2(v.x - asv.x, v.z - asv.z);
    W.emit({ type: 'breath', id: asv.id, x: asv.x, z: asv.z, rot: asv.rot, range: 4.5, air: false });
    W.applyDamage(v, 9999, asv);
    yield m.wait(D.snap);
  }
}

// the nearest spot to (x, z) that a hero on foot can get to from the nest (the egg falls where a vulture fell: maybe in
// the trees, or on a cliff)
function reachable(m, x, z) {
  const W = m.sim, N = W.N, G = W.grid.b;
  if (!m.vars.reach) {
    const R = m.vars.reach = new Uint8Array(N * N), st = [Math.floor(NEST.z) * N + Math.floor(NEST.x)];
    R[st[0]] = 1;
    while (st.length) {
      const k = st.pop(), i = k % N, j = (k / N) | 0;
      for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) {
        const q = b * N + a;
        if (a >= 0 && b >= 0 && a < N && b < N && !R[q] && (!G[q] || G[q] === 3)) { R[q] = 1; st.push(q); }
      }
    }
  }
  let best = [NEST.x, NEST.z], bd = Infinity;
  for (let j = Math.max(0, Math.floor(z - 12)); j < Math.min(N, z + 12); j++) for (let i = Math.max(0, Math.floor(x - 12)); i < Math.min(N, x + 12); i++) {
    if (!m.vars.reach[j * N + i] || G[j * N + i]) continue;
    const d = hypot(i + 0.5 - x, j + 0.5 - z);
    if (d < bd) { bd = d; best = [i + 0.5, j + 0.5]; }
  }
  return best;
}

// the temptation: a hero of yours picks up the egg. Back to the nest, or home to your castle, where it hatches
function* temptation(m) {
  m.thread(laid(m));
  // a hero of yours walks off with the egg (out of the nest, or from where a vulture dropped it)
  yield m.until(() => m.vars.thief || heroesOf(m, m.me).some((h) => hasEgg(h) && !near(h, NEST, 7)));
  if (m.vars.thief) return;
  m.goal('back', 'Breng het ei terug naar het nest');
  yield m.say('hilde', 'Joris... een eigen draak. Breng dat ei naar je burcht en hij is van jou.', { pause: false });
  yield m.say('asvleugel', 'Dat ei is van mij, kleine koning. Breng het terug.', { pause: false });
}
// (watched from the start: an egg can reach your castle before all is said)
function* laid(m) {
  yield m.event('eggLaid', (e) => e.p === m.me);
  // a thief: Asvleugel leaves, and the Vale Wacht goes for your castle, where the egg is now
  m.vars.thief = true;
  m.goal('back', 'Breng het ei terug naar het nest', { quiet: true });
  m.fail('back');
  m.fail('dragon');
  const asv = m.actor('asvleugel');
  yield m.say('asvleugel', 'DIEF! Je bent net als hij!', { pause: false });
  if (alive(asv)) { m.sim.emit({ type: 'poof', x: asv.x, z: asv.z }); m.remove(asv); }
  m.goal('egg', 'Verdedig je burcht: daar broedt het ei nu, en de Vale Wacht wil het nog steeds', { quiet: true });
  for (const u of m.alive('wave')) { const k = keepOf(m); if (k) m.order(u, 'amove', k.x, k.z); }
  yield m.event('hatched', (e) => e.p === m.me);
  m.done('egg');
  yield m.say('joris', 'Een jonge draak. Van ons.', { pause: false });
  yield m.say('gorm', 'Van jou, kampioen. Maar zijn moeder zal dit niet vergeten.', { pause: false });
}

// after the first wave Asvleugel breathes on Joris's hammer: level 6, and stardust for the Hemelhamer
function* level6(m, D) {
  const joris = m.hero(m.me, 'champion');
  if (!joris) return;
  if (m.vars.thief) yield m.say('gorm', 'Die hamer heeft genoeg gezien, kampioen. En hier: sterrenstof uit mijn smidse. Asvleugel geeft je niets meer.', { pause: false });
  else yield m.say('asvleugel', 'Je vecht niet slecht, kleine koning. Hier: een beetje drakenvuur voor je hamer.', { pause: false });
  m.sim.gainXp(joris, Math.max(0, HERO_XP[5] - joris.xp));
  m.give(m.me, { stardust: D.stardust });
  m.goal('ult', 'Joris is nu niveau 6. Leer hem de eindspreuk Hemelhamer');
  m.thread(function* () {
    yield m.until(() => (m.sim.players[m.me].heroes.champion?.skill.skyhammer || 0) > 0);
    m.done('ult');
    m.goal('hammer', 'Tip: laat de Hemelhamer op een groep van de Vale Wacht vallen (hij kost sterrenstof)', { optional: true });
    yield m.event('ultimate', (e) => e.by === m.me);
    m.done('hammer');
  }());
  yield m.say('joris', 'Mijn hamer gloeit. En boven in de lucht... gloeit er nog een.', { pause: false });
}

// the camp is down: Asvleugel tells what she knows
function* truth(m) {
  const W = m.sim;
  for (const u of m.alive('wave')) m.remove(u);
  let asv = m.actor('asvleugel');
  if (!alive(asv)) { asv = m.spawn('ashwing', 0, NEST.x + 1, NEST.z - 2, { title: 'Asvleugel' }); m.cast('asvleugel', asv); }
  asv.invulnerable = true;
  const joris = m.hero(m.me, 'champion') || m.spawn('champion', 0, NEST.x, NEST.z + 4, { title: 'Joris IJzerhart' });
  m.cast('joris', joris);
  // (everyone else who stood guard steps back to the edge of the clearing, round the nest)
  const crowd = W.list.filter((e) => e.kind === 'unit' && alive(e) && e !== joris && e !== asv && near(e, NEST, 9.5));
  crowd.forEach((u, k) => { const a = (k / crowd.length) * Math.PI * 2; if (u.owner === 1) m.remove(u); else { m.place(u, NEST.x + Math.sin(a) * 10, NEST.z + Math.cos(a) * 10); m.face(u, asv); } });
  m.place(joris, NEST.x - 0.5, NEST.z + 3.5);
  m.place(asv, NEST.x + 0.5, NEST.z - 1.5);
  m.face(joris, asv); m.face(asv, joris);
  yield m.shot({ x: NEST.x, z: NEST.z + 1, dist: 11, yaw: 0.3, pitch: 0.45 });
  if (m.vars.thief) {
    yield m.say('asvleugel', 'Mijn jong. Hij ruikt naar jouw burcht. Dat gaat er wel weer af.');
    for (const y of W.list.filter((e) => e.owner === m.me && e.type === 'youngdragon' && alive(e))) { W.emit({ type: 'poof', x: y.x, z: y.z }); m.remove(y); }
    yield m.say('asvleugel', 'Ik zou je moeten verbranden. Maar je hebt het kamp neergehaald, en Sibrand is erger dan jij.');
  } else yield m.say('asvleugel', 'Je hebt mijn ei teruggebracht en mijn nest gehouden. Dan krijg je iets van mij: de waarheid.');
  yield m.say('joris', 'Sibrand zegt dat de magie opraakt, omdat de ster kapot is. Dat hij haar moet repareren.');
  yield m.say('asvleugel', 'De ster is niet kapot. Ze ligt op de grond. Dat is alles.');
  yield m.shot({ x: NEST.x + 0.5, z: NEST.z - 0.5, dist: 13, yaw: -0.5, pitch: 0.3 }, 2);
  yield m.say('asvleugel', 'Een ster hoort aan de hemel. Daarvandaan bereikt haar licht alle leylijnen tegelijk. Hier beneden reikt ze nergens heen.');
  yield m.say('asvleugel', 'En Sibrand wil haar niet terug in de lucht. Hij wil haar op zijn hoofd.');
  yield m.say('joris', 'Dan moeten we naar het Spiegelmeer. Voor hij het Hart van de Ember in die kroon zet.');
  yield m.say('asvleugel', 'Roep me als het zover is, kleine koning. Draken vliegen hoog.');
}

export const parts = { DIFF, START, HILDE, GORM, CAMP, NEST, MINES, GATE, RIDGE, BANNER };
