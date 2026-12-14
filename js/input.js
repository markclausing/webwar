// Mouse, touch and keyboard controls.
import { clamp } from './util.js';

export class Input {
  constructor(game) {
    this.g = game;
    this.el = game.renderer.domElement;
    this.pointers = new Map();
    this.keys = new Set();
    this.mouse = { x: -1, y: -1, inside: false };
    this.box = null;
    this.lastTap = { t: 0, x: 0, y: 0 };
    this.lastClick = { t: 0, x: 0, y: 0 };
    this.vel = { x: 0, z: 0 };
    this.hoverT = 0;
    this.selbox = document.getElementById('selbox');
    this.h = {
      down: (e) => this.onDown(e), move: (e) => this.onMove(e), up: (e) => this.onUp(e),
      wheel: (e) => this.onWheel(e), ctx: (e) => e.preventDefault(),
      key: (e) => this.onKey(e, true), keyup: (e) => this.onKey(e, false),
      wmove: (e) => { if (e.pointerType === 'mouse') { this.mouse.x = e.clientX; this.mouse.y = e.clientY; this.mouse.inside = true; } },
      leave: () => { this.mouse.inside = false; },
      blur: () => { this.keys.clear(); this.g.view.showAllBars = false; },
    };
    const el = this.el;
    el.addEventListener('pointerdown', this.h.down);
    el.addEventListener('pointermove', this.h.move);
    el.addEventListener('pointerup', this.h.up);
    el.addEventListener('pointercancel', this.h.up);
    el.addEventListener('wheel', this.h.wheel, { passive: false });
    el.addEventListener('contextmenu', this.h.ctx);
    window.addEventListener('keydown', this.h.key);
    window.addEventListener('keyup', this.h.keyup);
    window.addEventListener('pointermove', this.h.wmove);
    document.addEventListener('pointerleave', this.h.leave);
    document.documentElement.addEventListener('mouseleave', this.h.leave);
    window.addEventListener('blur', this.h.blur);
  }
  destroy() {
    const el = this.el;
    el.removeEventListener('pointerdown', this.h.down);
    el.removeEventListener('pointermove', this.h.move);
    el.removeEventListener('pointerup', this.h.up);
    el.removeEventListener('pointercancel', this.h.up);
    el.removeEventListener('wheel', this.h.wheel);
    el.removeEventListener('contextmenu', this.h.ctx);
    window.removeEventListener('keydown', this.h.key);
    window.removeEventListener('keyup', this.h.keyup);
    window.removeEventListener('pointermove', this.h.wmove);
    document.removeEventListener('pointerleave', this.h.leave);
    document.documentElement.removeEventListener('mouseleave', this.h.leave);
    window.removeEventListener('blur', this.h.blur);
    clearTimeout(this.longT);
    this.hideBox();
  }

  showBox() {
    const b = this.box, s = this.selbox.style;
    s.display = 'block';
    s.left = Math.min(b.x0, b.x1) + 'px'; s.top = Math.min(b.y0, b.y1) + 'px';
    s.width = Math.abs(b.x1 - b.x0) + 'px'; s.height = Math.abs(b.y1 - b.y0) + 'px';
  }
  hideBox() { this.selbox.style.display = 'none'; }

  panScreen(x0, y0, x1, y1, dt) {
    const v = this.g.view;
    const a = v.groundAt(x0, y0), b = v.groundAt(x1, y1);
    let dx = a.x - b.x, dz = a.z - b.z;
    const lim = this.g.rig.dist * 0.5;
    dx = clamp(dx, -lim, lim); dz = clamp(dz, -lim, lim);
    this.g.rig.pan(dx, dz);
    if (dt > 0) {
      this.vel.x = this.vel.x * 0.6 + (dx / dt) * 0.4;
      this.vel.z = this.vel.z * 0.6 + (dz / dt) * 0.4;
    }
  }

  onDown(ev) {
    const g = this.g;
    g.app.audio.unlock();
    const x = ev.clientX, y = ev.clientY;
    if (ev.pointerType === 'mouse') {
      try { this.el.setPointerCapture(ev.pointerId); } catch (e) { /* */ }
      if (ev.button === 0) this.left = { x, y, moved: false };
      else if (ev.button === 1) { this.mid = { x, y }; ev.preventDefault(); }
      else if (ev.button === 2) this.right = { x, y };
      return;
    }
    ev.preventDefault();
    try { this.el.setPointerCapture(ev.pointerId); } catch (e) { /* */ }
    const now = performance.now();
    // ev.timeStamp is when the finger touched, even if a slow frame delays this handler
    this.pointers.set(ev.pointerId, { x, y, sx: x, sy: y, t: ev.timeStamp || now, lt: now, moved: false });
    if (this.pointers.size === 1) {
      // a touch that stops a sliding camera is not a tap (no accidental orders after a flick)
      this.pointers.get(ev.pointerId).stopPan = Math.hypot(g.rig.vx || 0, g.rig.vz || 0) > g.rig.dist * 0.15;
      g.rig.vx = g.rig.vz = 0;
      this.vel.x = this.vel.z = 0;
      clearTimeout(this.longT);
      const id = ev.pointerId;
      this.longT = setTimeout(() => {
        const p = this.pointers.get(id);
        if (p && !p.moved && this.pointers.size === 1 && !g.mode) {
          this.box = { x0: p.sx, y0: p.sy, x1: p.x, y1: p.y };
          g.buzz(12);
          this.showBox();
        }
      }, 380);
    } else if (this.pointers.size === 2) {
      clearTimeout(this.longT);
      this.box = null; this.hideBox();
      const [a, b] = [...this.pointers.values()];
      a.moved = b.moved = true;
      this.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, dist: g.rig.dist, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
    }
  }

  onMove(ev) {
    const g = this.g, x = ev.clientX, y = ev.clientY;
    if (ev.pointerType === 'mouse') {
      this.mouse.x = x; this.mouse.y = y; this.mouse.inside = true;
      if (this.left) {
        if (!this.left.moved && Math.hypot(x - this.left.x, y - this.left.y) > 6 && !g.mode) this.left.moved = true;
        if (this.left.moved) { this.box = { x0: this.left.x, y0: this.left.y, x1: x, y1: y }; this.showBox(); }
      }
      if (this.mid) { this.panScreen(this.mid.x, this.mid.y, x, y, 0); this.mid.x = x; this.mid.y = y; }
      if (g.mode && g.mode.type === 'build') {
        const p = g.view.groundAt(x, y);
        g.mode.x = p.x; g.mode.z = p.z;
      }
      return;
    }
    const p = this.pointers.get(ev.pointerId);
    if (!p) return;
    ev.preventDefault();
    const px = p.x, py = p.y, now = performance.now();
    const dt = (now - p.lt) / 1000;
    p.x = x; p.y = y; p.lt = now;
    if (!p.moved && Math.hypot(x - p.sx, y - p.sy) > 10) { p.moved = true; clearTimeout(this.longT); }
    if (this.box) { this.box.x1 = x; this.box.y1 = y; this.showBox(); return; }
    if (this.pointers.size >= 2 && this.pinch) {
      const [a, b] = [...this.pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      const rig = g.rig;
      rig.dist = clamp(this.pinch.dist * (this.pinch.d / d), rig.minD, rig.maxD);
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      this.panScreen(this.pinch.mx, this.pinch.my, mx, my, 0);
      this.pinch.mx = mx; this.pinch.my = my;
      return;
    }
    if (this.pointers.size === 1 && p.moved) this.panScreen(px, py, x, y, Math.max(0.001, dt));
  }

  onUp(ev) {
    const g = this.g, x = ev.clientX, y = ev.clientY;
    if (ev.pointerType === 'mouse') {
      if (ev.button === 0 && this.left) {
        if (this.box && this.left.moved) g.boxSelect(this.box.x0, this.box.y0, this.box.x1, this.box.y1, ev.shiftKey);
        else if (!this.left.moved) {
          const now = performance.now();
          const dbl = now - this.lastClick.t < 320 && Math.hypot(x - this.lastClick.x, y - this.lastClick.y) < 12;
          this.lastClick = { t: now, x, y };
          if (ev.altKey && g.chat && !g.mode) g.chat.quickPing(x, y); // Alt+click: 'Kijk hier!'
          else g.leftClick(x, y, ev.shiftKey, dbl);
        }
        this.left = null; this.box = null; this.hideBox();
      } else if (ev.button === 2 && this.right) {
        if (Math.hypot(x - this.right.x, y - this.right.y) < 10) g.rightClick(x, y, ev.shiftKey);
        this.right = null;
      } else if (ev.button === 1) this.mid = null;
      return;
    }
    const p = this.pointers.get(ev.pointerId);
    this.pointers.delete(ev.pointerId);
    clearTimeout(this.longT);
    if (!p) return;
    if (this.box) {
      if (this.pointers.size === 0) {
        const b = this.box;
        g.boxSelect(b.x0, b.y0, b.x1, b.y1, false, true);
        this.box = null; this.hideBox();
      }
      return;
    }
    if (this.pinch) {
      if (this.pointers.size < 2) this.pinch = null;
      for (const q of this.pointers.values()) { q.moved = true; q.lt = performance.now(); }
      return;
    }
    const now = performance.now();
    if (!p.moved && !p.stopPan && (ev.timeStamp || now) - p.t < 600 && ev.type !== 'pointercancel') {
      const dbl = now - this.lastTap.t < 320 && Math.hypot(x - this.lastTap.x, y - this.lastTap.y) < 30;
      this.lastTap = { t: now, x, y };
      g.tap(x, y, dbl);
    } else if (p.moved && now - p.lt < 80) {
      const sp = Math.hypot(this.vel.x, this.vel.z), max = g.rig.dist * 3;
      const k = sp > max ? max / sp : 1;
      g.rig.vx = this.vel.x * k; g.rig.vz = this.vel.z * k;
    }
  }

  onWheel(ev) {
    ev.preventDefault();
    const d = clamp(ev.deltaY, -200, 200);
    this.g.rig.zoom(Math.exp(d * 0.0016));
  }

  onKey(ev, down) {
    const t = ev.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA')) return;
    const g = this.g, k = ev.key;
    if (k === 'Alt') { g.view.showAllBars = down; ev.preventDefault(); return; }
    if (k.startsWith('Arrow')) { if (down) this.keys.add(k); else this.keys.delete(k); ev.preventDefault(); return; }
    if (!down) return;
    if (g.replay) { // watching a replay: its own keys, and no orders
      if (g.replay.key(k)) { ev.preventDefault(); return; }
      if (k === '.' || (k.length === 1 && !/^[0-9]$/.test(k))) return;
    }
    if (k === 'Escape') {
      if (g.mode) g.cancelMode();
      else if (g.cardMenu !== 'main') g.cardMenu = 'main';
      else g.openPause();
      return;
    }
    if (k === 'F10') { ev.preventDefault(); g.openPause(); return; }
    if (k === 'Enter' && g.chat) { ev.preventDefault(); g.chat.open(); return; }
    if (k === 'F1' || k === '`') { ev.preventDefault(); g.selectHero(true, 0); return; }
    if (k === 'F2' || k === 'F3') { ev.preventDefault(); g.selectHero(true, k === 'F2' ? 1 : 2); return; }
    if (k === ' ') { ev.preventDefault(); g.centerSelection(); return; }
    if (k === '.') { document.getElementById('idleBtn').dispatchEvent(new PointerEvent('pointerdown')); return; }
    if (/^[0-9]$/.test(k)) {
      if (ev.ctrlKey || ev.metaKey) { ev.preventDefault(); g.assignGroup(k); } else g.recallGroup(k);
      return;
    }
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    if (k.length === 1 && g.hud && g.hud.pressHotkey(k)) ev.preventDefault();
  }

  update(dt) {
    const g = this.g, rig = g.rig;
    if (g.cinema) return; // a cut-scene steers the camera (#33)
    const sp = rig.dist * 1.25 * dt;
    if (this.keys.has('ArrowLeft')) rig.pan(-sp, 0);
    if (this.keys.has('ArrowRight')) rig.pan(sp, 0);
    if (this.keys.has('ArrowUp')) rig.pan(0, -sp);
    if (this.keys.has('ArrowDown')) rig.pan(0, sp);
    if (!g.touch && this.mouse.inside && document.hasFocus() && !this.left && !this.mid) {
      const m = this.mouse, w = window.innerWidth, h = window.innerHeight, e = 5;
      if (m.x <= e) rig.pan(-sp, 0); else if (m.x >= w - e - 1) rig.pan(sp, 0);
      if (m.y <= e) rig.pan(0, -sp); else if (m.y >= h - e - 1) rig.pan(0, sp);
    }
    // desktop hover
    this.hoverT -= dt;
    if (!g.touch && this.hoverT <= 0 && this.mouse.inside) {
      this.hoverT = 0.06;
      const e = g.view.pick(this.mouse.x, this.mouse.y, false);
      g.view.hover = e ? e.id : 0;
      const enemy = e && g.world.isEnemy(g.pid, e.owner) && e.kind !== 'mine';
      this.el.style.cursor = g.mode ? 'crosshair' : enemy ? 'url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%2724%27 height=%2724%27%3E%3Cpath d=%27M3 3l8 2-3 3 10 10-2 2L6 10l-3 3z%27 fill=%27%23ff5a46%27 stroke=%27%23300%27/%3E%3C/svg%3E") 3 3, pointer' : e ? 'pointer' : 'default';
    }
  }
}
