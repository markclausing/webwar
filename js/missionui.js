// What a mission shows (#32): dialogue with a 3D portrait of who speaks, the list of goals, the tutorial's
// instruction box with its arrow, and the camera when the script moves it. Cut-scenes (#33): black bars,
// subtitles, Overslaan, and camera paths. The logic is in js/mission.js.
import { NEUTRAL, PLAYER_CSS, UNITS } from './config.js';
import { clamp, lerp, lerpAngle } from './util.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

export class MissionUI {
  constructor(game) {
    this.g = game;
    this.shown = null;    // the line of dialogue on screen
    this.cam = null;      // a camera move in progress
    this.ringT = 0;
    this.lastTxt = '';
    this.dlg = $('dlg'); this.veil = $('dlgVeil');
    this.goalBox = $('goals'); this.goalList = $('goalList');
    this.box = $('tutBox'); this.arrow = $('tutArrow');
    this.cine = $('cine');
    this.onKey = (e) => {
      if (this.m?.cine) { // a cut-scene: space reads on, Esc skips it, nothing else gets through
        if (e.key === ' ' || e.key === 'Enter') { if (this.shown) this.next(false); e.preventDefault(); }
        else if (e.key === 'Escape') { this.skip(); e.preventDefault(); }
        e.stopImmediatePropagation();
        return;
      }
      if (!this.shown) return;
      if (e.key === ' ' || e.key === 'Enter') { this.next(false); e.preventDefault(); e.stopImmediatePropagation(); }
      else if (e.key === 'Escape') { this.next(true); e.preventDefault(); e.stopImmediatePropagation(); }
    };
    window.addEventListener('keydown', this.onKey, true);
    const tap = (e) => { e.stopPropagation(); this.next(false); };
    this.dlg.onclick = tap;
    this.veil.onclick = tap;
    $('dlgSkip').onclick = (e) => { e.stopPropagation(); this.next(true); };
    this.cine.onclick = () => { if (this.shown) this.next(false); };
    $('cineSkip').onclick = (e) => { e.stopPropagation(); this.skip(); };
    document.querySelector('#dlg .dlg-hint').textContent = game.touch ? 'Tik om verder te gaan' : 'Klik of druk op spatie om verder te gaan';
  }

  start(m) {
    this.m = m;
    this.goals();
    if (m.def.guide) {
      document.body.classList.add('tutorial');
      this.box.classList.remove('hidden');
      $('tutStop').onclick = () => this.g.app.toMenu();
      $('tutNext').onclick = () => this.m.guideStep?.final?.action?.();
    }
  }

  // ---------- dialogue ----------
  line() { if (!this.shown) this.show(); }
  show() {
    const l = this.m.lines[0] || null;
    this.shown = l;
    this.g.view.talker = l && l.ent ? l.ent.id : 0;
    const sub = !!(l && l.scene);
    this.dlg.classList.toggle('hidden', !l || sub);
    this.veil.classList.toggle('hidden', !(l && l.pause));
    $('cineSub').classList.toggle('hidden', !sub);
    if (!l) return;
    const s = this.m.speaker(l.who);
    const pid = s.pid ?? this.m.me;
    if (sub) { // a subtitle: the name in its colour, the narrator in italics
      $('cineName').textContent = s.name;
      $('cineName').style.color = PLAYER_CSS[pid] || '#e8d9b8';
      $('cineText').textContent = l.text;
      $('cineSub').classList.toggle('narrator', !!s.narrator);
      const el = $('cineSub'); el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop');
      return;
    }
    // creeps look the same for everyone: the portraits we already have
    const icons = s.unit && UNITS[s.unit] && !UNITS[s.unit].creep && pid !== NEUTRAL && pid !== this.g.pid ? this.g.app.getIcons(pid) : this.g.icons;
    const img = s.unit ? icons[s.unit] : null;
    const col = PLAYER_CSS[pid] || '#b39b7a';
    $('dlgFace').innerHTML = img ? `<img src="${img}" alt="">` : '';
    $('dlgFace').style.boxShadow = `inset 0 0 0 2px ${col}`;
    $('dlgName').textContent = s.name;
    $('dlgName').style.color = col;
    $('dlgText').textContent = l.text;
    const more = this.m.lines.filter((x) => x.group && x.group === l.group).length > 1;
    $('dlgSkip').classList.toggle('hidden', !more);
    this.dlg.classList.remove('pop'); void this.dlg.offsetWidth; this.dlg.classList.add('pop');
  }
  next(skip) {
    if (!this.shown) return;
    this.m.read(skip);
    this.g.audio.play('click');
    this.show();
  }

  // ---------- cut-scenes ----------
  cinema(sc) {
    const g = this.g, on = !!sc;
    g.cinema = g.view.cinema = on;
    document.body.classList.toggle('cinema', on);
    this.cine.classList.toggle('hidden', !on);
    void this.cine.offsetWidth;
    this.cine.classList.toggle('on', on);
    g.fog.lift(on && !sc.fog);
    const r = g.rig;
    if (on) { if (g.mode) g.cancelMode(); this.zoom = r.dist; return; }
    $('cineSub').classList.add('hidden');
    this.credits(null);
    // back to the game's own camera (and the player's zoom), from wherever the scene left it
    this.shot({ x: r.tx, z: r.tz, dist: clamp(this.zoom ?? r.dist, r.minD, r.maxD) }, 0.9);
  }
  // the credits roll up the screen in `time` seconds (null: gone). `roll`: lines; '# ' a title, '## ' a heading,
  // 'wie | wat' a name with its part, '!' a last line
  credits(roll, time = 30) {
    const box = $('credits'), el = $('creditsRoll');
    if (!roll) { box.classList.add('hidden'); el.innerHTML = ''; return; }
    el.innerHTML = roll.map((l) => (l.startsWith('# ') ? `<h1>${esc(l.slice(2))}</h1>` : l.startsWith('## ') ? `<h2>${esc(l.slice(3))}</h2>`
      : l.startsWith('!') ? `<p class="end">${esc(l.slice(1).trim())}</p>` : l.includes(' | ') ? `<p><i>${esc(l.split(' | ')[1])}</i>${esc(l.split(' | ')[0])}</p>` : `<p>${esc(l)}</p>`)).join('');
    el.style.setProperty('--t', `${time}s`);
    el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
    box.classList.remove('hidden');
  }
  skip() {
    if (!this.m.cine) return;
    this.g.audio.play('click');
    this.m.skipScene();
    this.show();
  }

  // ---------- goals ----------
  goals(changed = null) {
    const list = this.m.goals;
    this.goalBox.classList.toggle('hidden', !list.length);
    this.goalList.innerHTML = list.map((g) => `<li class="${g.state}${g.id === changed ? ' flash' : ''}"><i>${g.state === 'done' ? '&#10003;' : g.state === 'failed' ? '&#10007;' : '&#9675;'}</i>${esc(g.text)}${g.optional ? ' <small>(extra)</small>' : ''}</li>`).join('');
    const g = list.find((x) => x.id === changed);
    if (!g) return;
    if (g.state === 'open') { this.g.audio.play('ready'); this.g.hud?.message(`Nieuw doel: ${g.text}`, 'good'); }
    else if (g.state === 'done') { this.g.audio.play('researched'); this.g.hud?.message(`Gehaald: ${g.text}`, 'good'); this.g.buzz?.([10, 30, 10]); }
    else if (g.state === 'failed') { this.g.audio.play('error'); this.g.hud?.message(`Mislukt: ${g.text}`, 'err'); }
  }

  // ---------- the tutorial's instructions ----------
  guide(s) {
    this.t = 0;
    this.framed = false;
    this.lastTxt = '';
    if (s.i > 0) { this.g.audio.play('built'); this.g.buzz?.([10, 30, 10]); }
    $('tutTitle').textContent = s.title;
    $('tutStep').textContent = s.final ? '' : `Stap ${s.i + 1} van ${s.n}`;
    $('tutNext').classList.toggle('hidden', !s.final);
    if (s.final) $('tutNext').textContent = s.final.label;
  }
  updateGuide(dt) {
    const s = this.m.guideStep;
    if (!s) return;
    // something is in the way first (the hero fell): the step says what to do about it
    const f = s.fallback?.();
    const txt = f ? f.text : s.text();
    if (txt !== this.lastTxt) { $('tutText').textContent = txt; this.lastTxt = txt; }
    const tg = f ? f.target : s.target ? s.target() : {};
    // bring the thing to use into view once per step (lower middle, clear of the instructions)
    if (!f && !this.framed && tg.world) {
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

  // ---------- camera ----------
  // to { x, z, dist, yaw, pitch } or { follow: unit, … } in `time` seconds, smoothly (0: a cut)
  shot(pose, time) {
    const r = this.g.rig;
    this.cam = { from: { x: r.tx, z: r.tz, d: r.dist, yaw: r.yaw, p: r.pitch() }, to: pose, t: 0, dur: time || 0 };
    this.moveCam(0);
  }
  cut() { if (this.cam) this.moveCam(1e9); }
  moveCam(dt) {
    const c = this.cam, r = this.g.rig, to = c.to;
    c.t = Math.min(c.dur, c.t + dt);
    const k = c.dur ? ease(c.t / c.dur) : 1;
    const f = to.follow && !to.follow.removed ? to.follow : null;
    const x = f ? f.x + (to.x || 0) : to.x ?? c.from.x, z = f ? f.z + (to.z || 0) : to.z ?? c.from.z;
    const d = to.dist ?? c.from.d, p = to.pitch ?? r.pitchAt(d);
    r.jump(lerp(c.from.x, x, k), lerp(c.from.z, z, k));
    r.dist = lerp(c.from.d, d, k);
    r.yaw = lerpAngle(c.from.yaw, to.yaw || 0, k);
    r.pitchOv = k >= 1 && to.pitch == null ? null : lerp(c.from.p, p, k);
    if (k >= 1 && !f) this.cam = null; // (a camera that follows someone keeps following until the next shot)
  }
  ping(x, z) { this.g.hud?.ping(x, z); }
  // trees the mission felled before it began: a stump at once, no falling
  stumps(trees) { for (const t of trees) this.g.view.hideTree(t.i, true); }
  // the player's folk changed: the hero and worker buttons, and the command card
  faction() { this.g.hud?.setFaction(); }
  sky(o) {
    const v = this.g.view;
    if ('moon' in o) v.redMoonT = o.moon === 'red' ? 1 : 0;
    if ('beam' in o) v.setBeam(o.beam);
    if ('drain' in o) v.drain = o.drain ? { ...o.drain } : null;
    if ('drains' in o) v.drains = (o.drains || []).map((d) => ({ ...d }));
    if ('dome' in o) v.setDome(o.dome);
  }

  update(dt) {
    if (this.shown !== (this.m.lines[0] || null)) this.show();
    if (this.cam) this.moveCam(dt);
    this.updateGuide(dt);
  }

  dispose() {
    window.removeEventListener('keydown', this.onKey, true);
    if (this.g.cinema) this.cinema(null);
    this.cine.classList.add('hidden');
    const r = this.g.rig; r.yaw = 0; r.pitchOv = null;
    this.g.view.redMoonT = this.g.view.redMoon = 0;
    this.dlg.classList.add('hidden'); this.veil.classList.add('hidden');
    this.goalBox.classList.add('hidden');
    this.box.classList.add('hidden');
    this.arrow.classList.add('hidden');
    document.querySelectorAll('.tut-glow').forEach((el) => el.classList.remove('tut-glow'));
    document.body.classList.remove('tutorial');
  }
}
