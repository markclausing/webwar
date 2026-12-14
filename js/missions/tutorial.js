// Tutorial "Het Eerste Dorp": a guided first game on the mission system (#32). Every step only completes when the
// player actually does it; an arrow points at the unit, building or button to use next.
import { footprint, placementCheck } from '../rules.js';
import { generateMap } from '../map.js';

// a free spot for a building of size 3 near x, z, with a cell of room around it
function freeSpot(W, type, x, z) {
  for (let r = 0; r < 8; r++) {
    for (let a = 0; a < 12; a++) {
      const px = x + Math.cos(a / 12 * Math.PI * 2) * r, pz = z + Math.sin(a / 12 * Math.PI * 2) * r;
      const fp = footprint(3, px, pz);
      if (placementCheck(W.grid, type, fp.cx, fp.cz).ok && !W.grid.blocked(fp.ox - 1, fp.oz - 1) && !W.grid.blocked(fp.ox + 3, fp.oz + 3)) return { x: fp.cx, z: fp.cz };
    }
  }
  return null;
}

export default {
  id: 'tutorial',
  title: 'Het Eerste Dorp',
  guide: true,   // the instruction box with its arrow
  lose: false,   // nobody wins or loses during the tutorial
  map: () => generateMap(11, 'kroonvallei'),
  players: [{ faction: 'koninkrijk' }, { faction: 'koninkrijk', name: 'Rood' }],

  setup(m) {
    const W = m.sim, P = W.players[0], keep = W.list.find((e) => e.type === 'keep' && e.owner === 0);
    const v = m.vars;
    v.keep = keep;
    P.gold = 600; P.lumber = 300;
    // towards the middle of the map
    const dx = W.N / 2 - keep.x, dz = W.N / 2 - keep.z, l = Math.hypot(dx, dz);
    const dir = { x: dx / l, z: dz / l };
    // the peasants wait next to the keep so the player can send them to work
    for (const u of W.list) if (u.kind === 'unit' && u.owner === 0 && u.d.worker) W.setIdle(u);
    // a ready barracks, so training a soldier does not need a long build first
    const spot = freeSpot(W, 'barracks', keep.x - dir.z * 8 + dir.x * 2, keep.z + dir.x * 8 + dir.z * 2);
    v.barracks = spot ? W.spawnBuilding('barracks', 0, spot.x, spot.z, true) : null;
    // the flag to walk to, and a small wolf pack a bit further out
    const fl = W.freeSpot(keep.x + dir.x * 9, keep.z + dir.z * 9);
    v.flag = { x: fl.x, z: fl.z };
    const wp = W.freeSpot(keep.x + dir.x * 19 + dir.z * 3, keep.z + dir.z * 19 - dir.x * 3);
    for (let k = 0; k < 2; k++) m.spawn('wolf', 2, wp.x + (k ? 1.2 : -1.2), wp.z, { home: true, tag: 'wolves' });
  },

  *script(m) {
    const steps = makeSteps(m);
    for (let i = 0; i < steps.length; i++) yield m.guide(steps[i], i, steps.length - 1);
  },
};

function makeSteps(m) {
  const g = m.game, v = m.vars, W = m.sim;
  const touch = !!(g && g.touch);
  const T = (mouse, tap) => () => (touch ? tap : mouse);
  const hero = () => g.myHero();
  const sel = () => g.selectedEntities().filter((e) => e.owner === 0);
  const peasants = () => W.list.filter((e) => e.kind === 'unit' && e.owner === 0 && e.d.worker && !e.dead && !e.removed);
  const centroid = (list) => {
    let x = 0, z = 0;
    for (const e of list) { x += e.x; z += e.z; }
    return list.length ? { x: x / list.length, z: z / list.length } : null;
  };
  const mine = () => W.nearestMine(v.keep.x, v.keep.z, 30);
  const wolves = () => m.alive('wolves');
  // the hero fell (e.g. visited the wolves early): explain how to bring him back first
  const fallen = () => {
    if (hero()) return null;
    const keepSel = sel().includes(v.keep), reviving = v.keep.queue.some((q) => q.type === 'revive');
    return {
      text: reviving ? 'Je held komt terug…' : keepSel ? (touch ? 'Tik op Held doen herrijzen.' : 'Kies Held doen herrijzen (of druk op A).')
        : (touch ? 'Je held is gevallen! Tik op je burcht om hem te laten herrijzen.' : 'Je held is gevallen! Klik op je burcht om hem te laten herrijzen.'),
      target: reviving ? {} : keepSel ? { slot: 4 } : { world: v.keep },
    };
  };
  return [
    {
      title: 'Je held',
      fallback: fallen,
      text: T('Klik op je held, de Kampioen. Hij is je sterkste strijder.', 'Tik op je held, de Kampioen. Hij is je sterkste strijder.'),
      target: () => ({ world: hero() }),
      done: () => sel().some((e) => e.d && e.d.hero),
    },
    {
      title: 'Op pad',
      fallback: fallen,
      text: () => {
        const s = sel().some((e) => e.d && e.d.hero);
        if (!s) return touch ? 'Tik eerst weer op je held.' : 'Klik eerst weer op je held.';
        return touch ? 'Tik op de grond bij de vlag. Je held loopt erheen.' : 'Klik met de rechtermuisknop bij de vlag. Je held loopt erheen.';
      },
      target: () => ({ world: v.flag, flag: true }),
      done: () => { const h = hero(); return h && Math.hypot(h.x - v.flag.x, h.z - v.flag.z) < 2.5; },
    },
    {
      title: 'Goud',
      text: () => {
        const n = sel().filter((e) => e.d && e.d.worker).length;
        if (n < 2) return touch ? 'Selecteer je boeren: druk lang op de grond naast ze en sleep een kader eromheen.' : 'Selecteer je boeren: sleep met de linkermuisknop een kader om ze heen.';
        return touch ? 'Tik nu op de goudmijn. Je boeren gaan goud halen.' : 'Klik nu met rechts op de goudmijn. Je boeren gaan goud halen.';
      },
      target: () => {
        const n = sel().filter((e) => e.d && e.d.worker).length;
        return { world: n < 2 ? centroid(peasants().filter((p) => p.order.type === 'idle')) || centroid(peasants()) : mine() };
      },
      done: () => peasants().filter((p) => p.order.type === 'gather' && p.order.res === 'gold').length >= 3,
    },
    {
      title: 'Een boerderij',
      text: () => {
        const workers = sel().filter((e) => e.d && e.d.worker);
        if (g.mode && g.mode.type === 'build') return touch ? 'Tik op een vrije plek en dan op het vinkje om te bouwen.' : 'Klik op een vrije plek om de boerderij te bouwen.';
        if (!workers.length) return touch ? 'Boerderijen geven voedsel voor meer eenheden. Tik op een boer.' : 'Boerderijen geven voedsel voor meer eenheden. Klik op een boer.';
        if (g.cardMenu !== 'build') return touch ? 'Tik op Bouwen.' : 'Kies Bouwen (of druk op Z).';
        return touch ? 'Tik op Boerderij.' : 'Kies Boerderij (of druk op Q).';
      },
      target: () => {
        const workers = sel().filter((e) => e.d && e.d.worker);
        if (g.mode && g.mode.type === 'build') return touch ? { slot: 10 } : {};
        if (!workers.length) return { world: peasants()[0] };
        return { slot: g.cardMenu === 'build' ? 0 : 8 };
      },
      done: () => W.list.some((e) => e.type === 'farm' && e.owner === 0 && !e.removed),
    },
    {
      title: 'Soldaten',
      text: () => {
        const b = v.barracks, s = sel();
        if (b && b.queue.length) return 'De zwaardvechter wordt getraind…';
        if (!s.includes(b)) return touch ? 'Tik op je kazerne.' : 'Klik op je kazerne.';
        return touch ? 'Tik op Zwaardvechter om er een te trainen.' : 'Kies Zwaardvechter (of druk op Q) om er een te trainen.';
      },
      target: () => {
        const b = v.barracks;
        if (!b || b.queue.length) return {};
        return sel().includes(b) ? { slot: 0 } : { world: b };
      },
      done: () => W.list.some((e) => e.type === 'swordsman' && e.owner === 0 && !e.dead),
    },
    {
      title: 'De wolven',
      fallback: fallen,
      text: () => {
        const army = sel().filter((e) => e.kind === 'unit' && !e.d.worker);
        if (army.length < 2) return touch ? 'Wolven bedreigen het dorp! Selecteer je held en je zwaardvechter (lang drukken en een kader slepen, of de knop met de zwaarden links).' : 'Wolven bedreigen het dorp! Selecteer je held en je zwaardvechter (sleep een kader, of klik op de knop met de zwaarden links).';
        return touch ? 'Tik op een wolf om aan te vallen.' : 'Klik met rechts op een wolf om aan te vallen.';
      },
      target: () => {
        const army = sel().filter((e) => e.kind === 'unit' && !e.d.worker);
        if (army.length < 2) return { dom: 'armyBtn' };
        return { world: centroid(wolves()) };
      },
      start: () => { const w = centroid(wolves()); if (w) m.ping(w.x, w.z); },
      done: () => wolves().length === 0,
    },
    {
      title: 'Klaar!',
      text: () => 'Goed gedaan! Je weet nu hoe je selecteert, verzamelt, bouwt, traint en aanvalt. Tijd voor een echt gevecht.',
      target: () => ({}),
      final: { label: 'Speel tegen de computer', action: () => g.app.startSkirmishFromTutorial?.() },
    },
  ];
}
