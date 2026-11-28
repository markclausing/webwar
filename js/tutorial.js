// Tutorial "Het Eerste Dorp": a guided first game. Every step only completes when the player
// actually does it; an arrow points at the unit, building or button to use next.
import { footprint, placementCheck } from './rules.js';

const $ = (id) => document.getElementById(id);

export class Tutorial {
  constructor(game) {
    this.g = game;
    this.i = -1;
    this.t = 0;
    this.ringT = 0;
    const W = game.world, P = W.players[0], keep = this.keep = W.list.find((e) => e.type === 'keep' && e.owner === 0);
    W.checkWin = () => {}; // nobody wins or loses during the tutorial
    P.gold = 600; P.lumber = 300;
    // towards the middle of the map
    const dx = W.N / 2 - keep.x, dz = W.N / 2 - keep.z, l = Math.hypot(dx, dz);
    this.dir = { x: dx / l, z: dz / l };
    // the peasants wait next to the keep so the player can send them to work
    for (const u of W.list) if (u.kind === 'unit' && u.owner === 0 && u.d.worker) W.setIdle(u);
    // a ready barracks, so training a soldier does not need a long build first
    const spot = this.freeSpot('barracks', keep.x - this.dir.z * 8 + this.dir.x * 2, keep.z + this.dir.x * 8 + this.dir.z * 2);
    this.barracks = spot ? W.spawnBuilding('barracks', 0, spot.x, spot.z, true) : null;
    // the flag to walk to, and a small wolf pack a bit further out
    const fl = W.freeSpot(keep.x + this.dir.x * 9, keep.z + this.dir.z * 9);
    this.flag = { x: fl.x, z: fl.z };
    this.wolves = [];
    const wp = W.freeSpot(keep.x + this.dir.x * 19 + this.dir.z * 3, keep.z + this.dir.z * 19 - this.dir.x * 3);
    for (let k = 0; k < 2; k++) {
      const w = W.spawnUnit('wolf', 2, wp.x + (k ? 1.2 : -1.2), wp.z);
      w.home = { x: w.x, z: w.z };
      this.wolves.push(w.id);
    }
    this.touch = game.touch;
    this.box = $('tutBox');
    this.arrow = $('tutArrow');
    this.box.classList.remove('hidden');
    $('tutStop').onclick = () => this.g.app.toMenu();
    $('tutNext').onclick = () => this.finishAction && this.finishAction();
    this.steps = this.makeSteps();
    this.next();
  }

  freeSpot(type, x, z) {
    const W = this.g.world;
    for (let r = 0; r < 8; r++) {
      for (let a = 0; a < 12; a++) {
        const px = x + Math.cos(a / 12 * Math.PI * 2) * r, pz = z + Math.sin(a / 12 * Math.PI * 2) * r;
        const fp = footprint(3, px, pz);
        if (placementCheck(W.grid, type, fp.cx, fp.cz).ok && !W.grid.blocked(fp.ox - 1, fp.oz - 1) && !W.grid.blocked(fp.ox + 3, fp.oz + 3)) return { x: fp.cx, z: fp.cz };
      }
    }
    return null;
  }

  // ---- helpers for the steps ----
  hero() { return this.g.myHero(); }
  sel() { return this.g.selectedEntities().filter((e) => e.owner === 0); }
  peasants() { return this.g.world.list.filter((e) => e.kind === 'unit' && e.owner === 0 && e.d.worker && !e.dead && !e.removed); }
  centroid(list) {
    let x = 0, z = 0;
    for (const e of list) { x += e.x; z += e.z; }
    return list.length ? { x: x / list.length, z: z / list.length } : null;
  }
  mine() { return this.g.world.nearestMine(this.keep.x, this.keep.z, 30); }
  liveWolves() { return this.wolves.map((id) => this.g.world.entities.get(id)).filter((w) => w && !w.dead && !w.removed); }

  makeSteps() {
    const T = (mouse, touch) => () => (this.touch ? touch : mouse);
    return [
      {
        title: 'Je held',
        needsHero: true,
        text: T('Klik op je held, de Kampioen. Hij is je sterkste strijder.', 'Tik op je held, de Kampioen. Hij is je sterkste strijder.'),
        target: () => ({ world: this.hero() }),
        done: () => this.sel().some((e) => e.d && e.d.hero),
      },
      {
        title: 'Op pad',
        needsHero: true,
        text: () => {
          const s = this.sel().some((e) => e.d && e.d.hero);
          if (!s) return this.touch ? 'Tik eerst weer op je held.' : 'Klik eerst weer op je held.';
          return this.touch ? 'Tik op de grond bij de vlag. Je held loopt erheen.' : 'Klik met de rechtermuisknop bij de vlag. Je held loopt erheen.';
        },
        target: () => ({ world: this.flag, flag: true }),
        done: () => { const h = this.hero(); return h && Math.hypot(h.x - this.flag.x, h.z - this.flag.z) < 2.5; },
      },
      {
        title: 'Goud',
        text: () => {
          const n = this.sel().filter((e) => e.d && e.d.worker).length;
          if (n < 2) return this.touch ? 'Selecteer je boeren: druk lang op de grond naast ze en sleep een kader eromheen.' : 'Selecteer je boeren: sleep met de linkermuisknop een kader om ze heen.';
          return this.touch ? 'Tik nu op de goudmijn. Je boeren gaan goud halen.' : 'Klik nu met rechts op de goudmijn. Je boeren gaan goud halen.';
        },
        target: () => {
          const n = this.sel().filter((e) => e.d && e.d.worker).length;
          return { world: n < 2 ? this.centroid(this.peasants().filter((p) => p.order.type === 'idle')) || this.centroid(this.peasants()) : this.mine() };
        },
        done: () => this.peasants().filter((p) => p.order.type === 'gather' && p.order.res === 'gold').length >= 3,
      },
      {
        title: 'Een boerderij',
        text: () => {
          const g = this.g, workers = this.sel().filter((e) => e.d && e.d.worker);
          if (g.mode && g.mode.type === 'build') return this.touch ? 'Tik op een vrije plek en dan op het vinkje om te bouwen.' : 'Klik op een vrije plek om de boerderij te bouwen.';
          if (!workers.length) return this.touch ? 'Boerderijen geven voedsel voor meer eenheden. Tik op een boer.' : 'Boerderijen geven voedsel voor meer eenheden. Klik op een boer.';
          if (g.cardMenu !== 'build') return this.touch ? 'Tik op Bouwen.' : 'Kies Bouwen (of druk op Z).';
          return this.touch ? 'Tik op Boerderij.' : 'Kies Boerderij (of druk op Q).';
        },
        target: () => {
          const g = this.g, workers = this.sel().filter((e) => e.d && e.d.worker);
          if (g.mode && g.mode.type === 'build') return this.touch ? { slot: 10 } : {};
          if (!workers.length) return { world: this.peasants()[0] };
          return { slot: g.cardMenu === 'build' ? 0 : 8 };
        },
        done: () => this.g.world.list.some((e) => e.type === 'farm' && e.owner === 0 && !e.removed),
      },
      {
        title: 'Soldaten',
        text: () => {
          const b = this.barracks, s = this.sel();
          if (b && b.queue.length) return 'De zwaardvechter wordt getraind…';
          if (!s.includes(b)) return this.touch ? 'Tik op je kazerne.' : 'Klik op je kazerne.';
          return this.touch ? 'Tik op Zwaardvechter om er een te trainen.' : 'Kies Zwaardvechter (of druk op Q) om er een te trainen.';
        },
        target: () => {
          const b = this.barracks;
          if (!b || b.queue.length) return {};
          return this.sel().includes(b) ? { slot: 0 } : { world: b };
        },
        done: () => this.g.world.list.some((e) => e.type === 'swordsman' && e.owner === 0 && !e.dead),
      },
      {
        title: 'De wolven',
        needsHero: true,
        text: () => {
          const army = this.sel().filter((e) => e.kind === 'unit' && !e.d.worker);
          if (army.length < 2) return this.touch ? 'Wolven bedreigen het dorp! Selecteer je held en je zwaardvechter (lang drukken en een kader slepen, of de knop met de zwaarden links).' : 'Wolven bedreigen het dorp! Selecteer je held en je zwaardvechter (sleep een kader, of klik op de knop met de zwaarden links).';
          return this.touch ? 'Tik op een wolf om aan te vallen.' : 'Klik met rechts op een wolf om aan te vallen.';
        },
        target: () => {
          const army = this.sel().filter((e) => e.kind === 'unit' && !e.d.worker);
          if (army.length < 2) return { dom: 'armyBtn' };
          return { world: this.centroid(this.liveWolves()) };
        },
        start: () => { const w = this.centroid(this.liveWolves()); if (w) this.g.hud.ping(w.x, w.z); },
        done: () => this.liveWolves().length === 0,
      },
      {
        title: 'Klaar!',
        text: () => 'Goed gedaan! Je weet nu hoe je selecteert, verzamelt, bouwt, traint en aanvalt. Tijd voor een echt gevecht.',
        target: () => ({}),
        final: true,
      },
    ];
  }

  next() {
    this.i++;
    const s = this.steps[this.i];
    if (!s) return;
    this.t = 0;
    this.framed = false;
    s.start?.();
    if (this.i > 0) { this.g.audio.play('built'); this.g.buzz([10, 30, 10]); }
    $('tutTitle').textContent = s.title;
    $('tutStep').textContent = s.final ? '' : `Stap ${this.i + 1} van ${this.steps.length - 1}`;
    $('tutNext').classList.toggle('hidden', !s.final);
    if (s.final) {
      $('tutNext').textContent = 'Speel tegen de computer';
      this.finishAction = () => this.g.app.startSkirmishFromTutorial?.();
    }
    this.render();
  }

  render() {
    const s = this.steps[this.i];
    const txt = s.text();
    if (txt !== this.lastTxt) { $('tutText').textContent = txt; this.lastTxt = txt; }
  }

  update(dt) {
    const s = this.steps[this.i];
    if (!s) return;
    this.t += dt;
    if (!s.final && this.t > 0.4 && s.done()) { this.next(); return; }
    // the hero fell (e.g. visited the wolves early): explain how to bring him back first
    if (s.needsHero && !this.hero()) {
      const keepSel = this.sel().includes(this.keep), reviving = this.keep.queue.some((q) => q.type === 'revive');
      const txt = reviving ? 'Je held komt terug…' : keepSel ? (this.touch ? 'Tik op Held doen herrijzen.' : 'Kies Held doen herrijzen (of druk op A).')
        : (this.touch ? 'Je held is gevallen! Tik op je burcht om hem te laten herrijzen.' : 'Je held is gevallen! Klik op je burcht om hem te laten herrijzen.');
      if (txt !== this.lastTxt) { $('tutText').textContent = txt; this.lastTxt = txt; }
      this.point(reviving ? {} : keepSel ? { slot: 4 } : { world: this.keep }, dt);
      return;
    }
    this.render();
    const tg = s.target ? s.target() : {};
    // bring the thing to use into view once per step (lower middle, clear of the instructions)
    if (!this.framed && tg.world) {
      this.framed = true;
      const w = tg.world, c = this.g.view.toScreen(w.x, this.g.map.heightAt(w.x, w.z), w.z);
      if (c.x < innerWidth * 0.15 || c.x > innerWidth * 0.85 || c.y < innerHeight * 0.3 || c.y > innerHeight * 0.75) this.g.rig.jump(w.x, w.z + 2);
    }
    this.point(tg, dt);
  }

  // arrow + highlight towards the thing to use
  point(tg, dt) {
    const g = this.g, a = this.arrow;
    document.querySelectorAll('.tut-glow').forEach((el) => {
      if (!(tg.slot !== undefined && el.dataset.slot === String(tg.slot)) && el.id !== tg.dom) el.classList.remove('tut-glow');
    });
    g.view.tutFlag = tg.flag ? tg.world : null;
    let x = null, y = null;
    if (tg.world) {
      const w = tg.world, h = g.map.heightAt(w.x, w.z);
      const p = g.view.toScreen(w.x, h + (w.d ? (w.d.height || 2) + 0.6 : 2.4), w.z);
      x = p.x; y = p.y;
      this.ringT -= dt;
      if (this.ringT <= 0) { this.ringT = 1.1; g.view.ring(w.x, w.z, 0xffd34d, 0.4, 1.8, 0.9); }
    } else if (tg.slot !== undefined || tg.dom) {
      const el = tg.dom ? $(tg.dom) : document.querySelector(`#card .cb[data-slot="${tg.slot}"]`);
      if (el && !el.classList.contains('blank')) {
        el.classList.add('tut-glow');
        const r = el.getBoundingClientRect();
        x = r.left + r.width / 2; y = r.top - 4;
      }
    }
    const on = x !== null && x > -20 && y > -20 && x < innerWidth + 20 && y < innerHeight + 20;
    a.classList.toggle('hidden', !on);
    if (on) a.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  }

  dispose() {
    this.box.classList.add('hidden');
    this.arrow.classList.add('hidden');
    document.querySelectorAll('.tut-glow').forEach((el) => el.classList.remove('tut-glow'));
  }
}
