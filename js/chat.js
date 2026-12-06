// Talking during an online game: chat, pings (on the minimap and in the world) and quick emotes.
// Everything goes through the host: a guest sends to the host, the host checks it and passes it on
// to whoever should hear it. The sender shows their own message at once.
import { PLAYER_CSS } from './config.js';

export const PINGS = [
  { label: 'Kijk hier!', css: '#ffd34d', rgb: '255,211,77', hex: 0xffd34d },
  { label: 'Help!', css: '#4ab8ff', rgb: '74,184,255', hex: 0x4ab8ff },
  { label: 'Aanvallen!', css: '#ff5a46', rgb: '255,90,70', hex: 0xff5a46 },
];
export const EMOTES = ['GG', 'Goed gespeeld!', 'Oeps'];
export const MAX_CHAT = 120;

// A message from a player, checked and cleaned: null when it is not one we pass on.
// (other players' text: no control or direction characters, one line, at most MAX_CHAT long)
export function cleanMessage(m, mapSize) {
  if (!m || typeof m !== 'object') return null;
  const team = m.team ? 1 : 0;
  if (m.t === 'chat') {
    if (m.emo !== undefined) return Number.isInteger(m.emo) && m.emo >= 0 && m.emo < EMOTES.length ? { t: 'chat', emo: m.emo, team: 0 } : null;
    if (typeof m.text !== 'string') return null;
    const text = m.text.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069\ufeff]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX_CHAT);
    return text ? { t: 'chat', text, team } : null;
  }
  if (m.t === 'mark') {
    const x = Number(m.x), z = Number(m.z);
    if (!Number.isInteger(m.k) || m.k < 0 || m.k >= PINGS.length || !Number.isFinite(x) || !Number.isFinite(z)) return null;
    const c = (v) => Math.round(Math.max(0, Math.min(mapSize, v)) * 10) / 10;
    return { t: 'mark', k: m.k, x: c(x), z: c(z), team };
  }
  return null;
}
// who hears it: with `team` the sender's team (the sender included), otherwise everyone
export const recipients = (world, from, team) => world.pids.filter((p) => !team || world.allied(p, from));
// against flooding: a burst of `n`, then one every `per` seconds
export class Limiter {
  constructor(n = 5, per = 1) { this.n = n; this.per = per; this.left = n; this.t = 0; }
  take(now) {
    this.left = Math.min(this.n, this.left + (now - this.t) / this.per);
    this.t = now;
    if (this.left < 1) return false;
    this.left -= 1;
    return true;
  }
}

const $ = (id) => document.getElementById(id);
const LOG_LINES = 6, KEEP = 40, FADE_MS = 12000;

export class Chat {
  constructor(game) {
    this.g = game;
    this.limit = new Limiter();
    this.limits = new Map(); // host: one per guest
    this.unread = 0;
    this.box = $('chatBox'); this.input = $('chatIn'); this.log = $('chatLog'); this.hist = $('chatHist'); this.btn = $('chatBtn');
    this.log.innerHTML = ''; this.hist.innerHTML = '';
    // with a teammate you talk to your team; without one to everyone (a computer ally does not read)
    this.team = this.mates().length > 0;
    this.btn.classList.remove('hidden');
    this.syncScope();
    this.binds = [];
    const bind = (el, ev, fn) => { el.addEventListener(ev, fn); this.binds.push([el, ev, fn]); };
    bind(this.btn, 'click', () => (this.isOpen() ? this.close() : this.open()));
    bind($('chatSend'), 'click', () => this.submit());
    bind($('chatClose'), 'click', () => this.close());
    bind($('chatScope'), 'click', () => { this.team = !this.team; this.syncScope(); this.input.focus(); });
    bind(this.input, 'keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); this.submit(); } else if (e.key === 'Escape') { e.preventDefault(); this.close(); }
      e.stopPropagation();
    });
    for (const b of this.box.querySelectorAll('[data-ping]')) bind(b, 'click', () => this.startPing(+b.dataset.ping));
    for (const b of document.querySelectorAll('[data-emo]')) bind(b, 'click', () => { this.emote(+b.dataset.emo); this.close(); });
  }
  destroy() {
    for (const [el, ev, fn] of this.binds) el.removeEventListener(ev, fn);
    this.close();
    this.btn.classList.add('hidden');
    this.log.innerHTML = ''; this.hist.innerHTML = '';
    clearTimeout(this.unreadT);
  }
  get world() { return this.g.world; }
  // teammates who can read: allies that are not the computer
  mates() {
    const W = this.world, me = this.g.pid;
    return W.pids.filter((p) => p !== me && W.allied(p, me) && !W.players[p].ai);
  }
  syncScope() {
    const s = $('chatScope');
    s.textContent = this.team ? 'Team' : 'Iedereen';
    s.classList.toggle('team', this.team);
    s.classList.toggle('hidden', !this.mates().length);
    if (!this.mates().length) this.team = false;
  }

  // ---------- the chat box ----------
  isOpen() { return !this.box.classList.contains('hidden'); }
  open() {
    if (this.isOpen()) { this.input.focus(); return; }
    this.syncScope();
    this.box.classList.remove('hidden');
    this.log.classList.add('hidden');
    this.unread = 0; this.syncUnread();
    this.hist.scrollTop = this.hist.scrollHeight;
    // (at once, so the next keys are typed, not used as hotkeys; on a phone the keyboard would cover
    // half the game: only when asked for, with a tap in the field)
    if (!this.g.touch) this.input.focus();
  }
  close() {
    this.box.classList.add('hidden');
    this.log.classList.remove('hidden');
    this.input.blur();
  }
  submit() {
    const text = this.input.value;
    if (!text.trim()) { this.close(); return; }
    if (this.say({ t: 'chat', text, team: this.team ? 1 : 0 })) { this.input.value = ''; this.close(); }
  }
  emote(i) { this.say({ t: 'chat', emo: i }); }
  // a ping: choose the kind, then click or tap the spot (in the world or on the minimap)
  startPing(k) {
    this.close();
    this.g.setMode({ type: 'ping', k });
    this.g.hud?.message(`${PINGS[k].label} ${this.g.touch ? 'Tik' : 'Klik'} op de plek of op de minimap.`);
  }
  ping(k, x, z) { this.say({ t: 'mark', k, x, z, team: this.team ? 1 : 0 }); }
  // Alt+click: 'Kijk hier!' straight away
  quickPing(sx, sy) { const p = this.g.view.groundAt(sx, sy); this.ping(0, p.x, p.z); }

  // ---------- network ----------
  say(raw) {
    const m = cleanMessage(raw, this.world.map.size);
    if (!m) return false;
    if (!this.limit.take(performance.now() / 1000)) { this.g.hud?.message('Rustig aan: even wachten met het volgende bericht.', 'err'); this.g.audio.play('error'); return false; }
    this.show(this.g.pid, m);
    if (this.g.opts.mode === 'host') this.route(this.g.pid, m);
    else this.g.net.send(m);
    return true;
  }
  // host: a message from a guest
  fromGuest(pid, raw) {
    const m = cleanMessage(raw, this.world.map.size);
    if (!m) return;
    if (!this.limits.has(pid)) this.limits.set(pid, new Limiter());
    if (!this.limits.get(pid).take(performance.now() / 1000)) return;
    this.route(pid, m);
  }
  // host: pass it on to everyone who should hear it, except the sender (who showed it already)
  route(from, m) {
    const to = recipients(this.world, from, m.team);
    if (from !== this.g.pid && to.includes(this.g.pid)) this.show(from, m);
    const out = { ...m, from };
    for (const gu of this.g.guests || []) if (!gu.away && gu.pid !== from && to.includes(gu.pid)) this.g.net.send(out, gu.conn);
  }
  // guest: a message the host passed on
  receive(raw) {
    const from = raw.from;
    if (!Number.isInteger(from) || !this.world.players[from] || from === this.g.pid) return;
    const m = cleanMessage(raw, this.world.map.size);
    if (m) this.show(from, m);
  }

  // ---------- showing ----------
  show(from, m) {
    const W = this.world, P = W.players[from], g = this.g;
    const own = from === g.pid;
    const line = document.createElement('div');
    line.className = 'cl' + (m.team ? ' team' : '') + (m.emo !== undefined ? ' emo' : '') + (m.t === 'mark' ? ' mark' : '');
    if (m.team) { const t = document.createElement('i'); t.textContent = '[team] '; line.appendChild(t); }
    const name = document.createElement('b');
    name.textContent = (P && P.name) || 'Speler';
    name.style.color = PLAYER_CSS[from] || '#ddd';
    line.appendChild(name);
    const body = document.createElement('span');
    if (m.t === 'mark') {
      const p = PINGS[m.k];
      body.textContent = `: ${p.label}`;
      body.style.color = p.css;
      // a ping: a pulse on the minimap and in the world, visible through the fog
      g.view.mark(m.x, m.z, p.hex, `${P ? P.name : ''}: ${p.label}`, m.k);
      g.hud?.ping(m.x, m.z, p.rgb, 4);
      g.audio.play('ping');
      line.title = 'Ga erheen';
      line.dataset.x = m.x; line.dataset.z = m.z;
    } else {
      body.textContent = `: ${m.emo !== undefined ? EMOTES[m.emo] : m.text}`;
      if (!own) g.audio.play('chat');
    }
    line.appendChild(body);
    // the history in the chat box, and the short log that fades
    const go = (el) => { if (el.dataset.x) el.onclick = () => { g.rig.jump(+el.dataset.x, +el.dataset.z + g.rig.dist * 0.35); this.close(); }; return el; };
    this.hist.appendChild(go(line.cloneNode(true)));
    while (this.hist.children.length > KEEP) this.hist.firstChild.remove();
    this.hist.scrollTop = this.hist.scrollHeight;
    const l = go(line);
    this.log.appendChild(l);
    while (this.log.children.length > LOG_LINES) this.log.firstChild.remove();
    setTimeout(() => { l.style.opacity = '0'; }, FADE_MS);
    setTimeout(() => l.remove(), FADE_MS + 700);
    if (!own && !this.isOpen()) { this.unread++; this.syncUnread(); }
  }
  syncUnread() {
    const c = this.btn.querySelector('.cnt');
    c.textContent = this.unread ? String(Math.min(this.unread, 99)) : '';
    this.btn.classList.toggle('unread', this.unread > 0);
  }
}
