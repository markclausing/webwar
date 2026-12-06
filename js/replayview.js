// Watching a replay: the bar with play/pause, speed and the time line, the players (click one to see the
// match from their side), the fog of war on or off, and sharing. The match itself plays in replay.js.
import { TICK, PLAYER_CSS, UNITS, ABILITIES } from './config.js';
import { isPlayer } from './rules.js';
import { FLASH_COLORS } from './gfx/view.js';

const $ = (id) => document.getElementById(id);
const SPEEDS = [0.5, 1, 2, 4, 8];
const STEP = 10 / TICK; // -10 s / +10 s
export const clockOf = (ticks) => { const s = Math.floor(ticks * TICK); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
export const replayLink = (code) => `${location.origin}${location.pathname}#replay=${code}`;

export class ReplayView {
  constructor(game, player, code) {
    this.g = game; this.p = player; this.code = code;
    this.speed = 1; this.paused = false; this.acc = 0; this.seeking = false; this.dragging = false;
    this.t = 0; this.warned = false;
    this.el = $('replayBar');
    this.el.classList.remove('hidden');
    document.body.classList.add('replay');
    this.seek = $('rpSeek');
    this.seek.max = String(player.end);
    $('rpEnd').textContent = clockOf(player.end);
    this.note('');
    // one row per player: colour, name, gold, wood, food
    const rows = $('rpPlayers');
    rows.innerHTML = '';
    this.rows = this.world.pids.map((pid) => {
      const r = document.createElement('button');
      r.className = 'rpp';
      r.title = 'Kijk vanaf de kant van deze speler';
      const dot = document.createElement('i'); dot.style.background = PLAYER_CSS[pid];
      const nm = document.createElement('b'); nm.textContent = this.world.players[pid].name;
      const vals = document.createElement('span'); vals.className = 'rpv';
      r.append(dot, nm, vals);
      rows.appendChild(r);
      return { pid, r, vals, sig: '' };
    });
    this.binds = [];
    const bind = (el, ev, fn) => { el.addEventListener(ev, fn); this.binds.push([el, ev, fn]); };
    for (const row of this.rows) bind(row.r, 'click', () => this.perspective(row.pid, true));
    bind($('rpPlay'), 'click', () => this.toggle());
    bind($('rpBack'), 'click', () => this.jumpTo(this.p.tick - STEP));
    bind($('rpFwd'), 'click', () => this.jumpTo(this.p.tick + STEP));
    bind($('rpSpeed'), 'click', () => this.faster(1, true));
    bind($('rpFog'), 'click', () => this.fog(!this.g.fog.enabled));
    bind($('rpShare'), 'click', () => this.share());
    bind(this.seek, 'input', () => { this.dragging = true; $('rpNow').textContent = clockOf(+this.seek.value); });
    bind(this.seek, 'change', () => { this.dragging = false; this.jumpTo(+this.seek.value); });
    this.perspective(game.pid, false);
    this.sync(true);
  }
  get world() { return this.g.world; }
  // the computer's voices and the clash of swords only at a speed you can follow
  get quiet() { return this.speed > 2 || this.seeking; }
  destroy() {
    for (const [el, ev, fn] of this.binds) el.removeEventListener(ev, fn);
    this.el.classList.add('hidden');
    document.body.classList.remove('replay');
  }

  // ---------- playing ----------
  frame(dt) {
    const P = this.p;
    if (this.seeking) {
      const done = P.advance(this.g.touch ? 10 : 18);
      this.g.view.syncTrees();
      if (this.g.hud) this.g.hud.treesDirty = true;
      if (done) { this.seeking = false; this.acc = 0; this.note(''); if (P.done) this.ended(); } else this.note(`Spoelen… ${Math.round((P.tick / Math.max(1, P.target)) * 100)}%`);
      this.sync(done);
      return 1;
    }
    if (!this.paused && !P.done) {
      this.acc += dt * this.speed;
      let n = 0;
      while (this.acc >= TICK && n < 12 && !P.done) {
        P.step();
        const evs = P.sim.drainEvents();
        if (evs.length) this.g.handleEvents(evs);
        this.acc -= TICK;
        n++;
      }
      if (n >= 12) this.acc = 0; // a slow device: then a little slower, not a growing backlog
      if (P.done) this.ended();
    }
    this.sync();
    return this.paused || P.done ? 1 : Math.min(1, this.acc / TICK);
  }
  toggle() {
    if (this.p.done) { this.jumpTo(0); this.paused = false; this.sync(true); return; }
    this.paused = !this.paused;
    this.sync(true);
  }
  pause() { this.paused = true; this.sync(true); }
  // the menu is open: stand still, and afterwards go on as before
  hold(on) {
    if (on) { this.held = !this.paused; this.paused = true; } else if (this.held) { this.paused = false; this.held = false; }
    this.sync(true);
  }
  faster(d, wrap = false) {
    let i = SPEEDS.indexOf(this.speed) + d;
    if (wrap && i >= SPEEDS.length) i = 0;
    this.speed = SPEEDS[Math.max(0, Math.min(SPEEDS.length - 1, i))];
    this.sync(true);
  }
  jumpTo(tick) {
    if (this.p.jump(tick)) this.g.setWorld(this.p.sim);
    for (const row of this.rows) row.sig = '';
    this.seeking = true;
    this.acc = 0;
  }
  ended() {
    this.paused = true;
    const W = this.world, w = this.p.rep.winner;
    if (w >= 0 && W.players[w]) {
      const mates = W.pids.filter((p) => p !== w && W.allied(p, w)).map((p) => W.players[p].name);
      this.note(mates.length ? `Einde: ${W.players[w].name} en ${mates.join(' en ')} winnen.` : `Einde: ${W.players[w].name} wint.`);
    } else this.note('Einde van de opname: de partij was hier nog niet beslist.');
    this.sync(true);
  }

  // ---------- whose side ----------
  perspective(pid, jump) {
    const g = this.g;
    if (jump && pid === g.pid) { this.home(pid); return; }
    g.pid = pid;
    g.view.pid = pid;
    g.fog.pid = pid;
    if (g.fog.enabled) g.fog.reset();
    g.icons = g.app.getIcons(pid);
    g.select([]);
    g.groups = {};
    if (g.hud) {
      g.hud.cardSig = ''; g.hud.infoSig = '';
      for (const hb of g.hud.heroBtns || []) { const img = hb.querySelector('img'); if (img) img.dataset.t = ''; }
    }
    for (const row of this.rows) row.r.classList.toggle('on', row.pid === pid);
    if (jump) this.home(pid);
  }
  home(pid) {
    const W = this.world, own = W.list.filter((e) => e.owner === pid && !e.dead && !e.removed);
    const at = own.find((e) => e.d.hero) || own.find((e) => e.kind === 'building') || own[0];
    if (at) this.g.rig.jump(at.x, at.z + 2);
  }
  fog(on) {
    this.g.fog.setEnabled(on);
    this.sync(true);
  }

  // ---------- sharing ----------
  async share() {
    const url = replayLink(this.code), H = this.g.hud;
    try {
      if (navigator.share && this.g.touch) { await navigator.share({ title: 'WebWar: replay', url }); return; }
      await navigator.clipboard.writeText(url);
      H?.message('De link naar deze replay is gekopieerd. Wie hem opent, kijkt mee.', 'good');
    } catch (e) {
      if (e && e.name === 'AbortError') return;
      H?.message('Kopiëren lukte niet. Bewaar de replay als bestand via Replays in het hoofdmenu.', 'err');
    }
  }

  // ---------- what happens, told to a spectator ----------
  event(ev) {
    const W = this.world, H = this.g.hud, name = (p) => (W.players[p] && W.players[p].name) || 'Iemand';
    if (!H || this.seeking) return;
    switch (ev.type) {
      case 'ultimate':
        H.message(`${name(ev.by)}: ${UNITS[ev.unit] ? UNITS[ev.unit].name : 'een held'} roept ${ABILITIES[ev.key].name} aan!`, 'good');
        this.g.view.flash(FLASH_COLORS[0]);
        this.g.rig.shake(0.4);
        break;
      case 'heroDied': if (isPlayer(ev.p)) H.message(`${name(ev.p)} verliest de ${UNITS[ev.unit] ? UNITS[ev.unit].name : 'held'}.`); break;
      case 'eliminated': H.message(`${name(ev.p)} is verslagen!`, 'err'); break;
      case 'fullMoon': H.message('De volle maan komt op: de wolven worden weerwolven.'); break;
      case 'dragonDown': H.message('De oude draak is verslagen.'); break;
    }
  }
  // keys: space or K pause, J and L ten seconds back and on, + and - the speed
  key(k) {
    if (k === ' ' || k === 'k' || k === 'K') { this.toggle(); return true; }
    if (k === 'j' || k === 'J') { this.jumpTo(this.p.tick - STEP); return true; }
    if (k === 'l' || k === 'L') { this.jumpTo(this.p.tick + STEP); return true; }
    if (k === '+' || k === '=') { this.faster(1); return true; }
    if (k === '-' || k === '_') { this.faster(-1); return true; }
    return false;
  }

  // ---------- the bar ----------
  note(text) { const n = $('rpNote'); n.textContent = text; n.classList.toggle('hidden', !text); }
  sync(now = false) {
    const P = this.p;
    if (!this.dragging) { this.seek.value = String(this.seeking ? P.target : P.tick); $('rpNow').textContent = clockOf(this.seeking ? P.target : P.tick); }
    if (P.off >= 0 && !this.warned) {
      this.warned = true;
      this.g.hud?.message(`Let op: vanaf ${clockOf(P.off)} loopt deze replay anders dan de echte partij. Hij is gemaakt met een andere versie van het spel.`, 'err');
    }
    this.t -= 1;
    if (!now && this.t > 0) return;
    this.t = 12;
    const play = $('rpPlay');
    play.textContent = P.done ? '↻' : this.paused ? '▶' : '❚❚';
    play.title = P.done ? 'Opnieuw bekijken' : this.paused ? 'Afspelen (spatie)' : 'Pauze (spatie)';
    $('rpSpeed').textContent = `${this.speed}×`;
    $('rpFog').classList.toggle('on', this.g.fog.enabled);
    $('rpFog').title = this.g.fog.enabled ? 'Mist aan: je ziet wat deze speler zag. Klik om alles te zien.' : 'Mist uit: je ziet alles. Klik om te zien wat deze speler zag.';
    const W = this.world;
    for (const row of this.rows) {
      const Pl = W.players[row.pid];
      const sig = `${Math.floor(Pl.gold)}|${Math.floor(Pl.lumber)}|${Pl.food}/${Pl.foodCap}|${Pl.alive}`;
      if (sig === row.sig) continue;
      row.sig = sig;
      row.vals.innerHTML = `<i class="ico-gold"></i>${Math.floor(Pl.gold)} <i class="ico-wood"></i>${Math.floor(Pl.lumber)} <i class="ico-food"></i>${Pl.food}/${Pl.foodCap}`;
      row.r.classList.toggle('out', !Pl.alive);
    }
  }
}
