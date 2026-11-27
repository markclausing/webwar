// Tiny synthesized sound effects + gentle generative medieval music (WebAudio, no assets).
const GAP = { clang: 0.06, arrowHit: 0.05, bow: 0.06, chop: 0.08, knock: 0.09, death: 0.08, coin: 0.05, crash: 0.2, bite: 0.07, howl: 1.5, treeFall: 0.3 };

export class Sound {
  constructor() {
    this.ctx = null;
    this.vol = parseFloat(localStorage.getItem('ww_vol') ?? '0.7');
    this.musicOn = localStorage.getItem('ww_music') !== '0';
    this.last = {};
    this.lx = 48; this.lz = 48; this.ld = 24;
  }
  unlock() {
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.vol;
        this.master.connect(this.ctx.destination);
        this.sfx = this.ctx.createGain(); this.sfx.gain.value = 0.9; this.sfx.connect(this.master);
        this.mus = this.ctx.createGain(); this.mus.gain.value = 0.22; this.mus.connect(this.master);
        const len = this.ctx.sampleRate;
        this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const d = this.noise.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        if (this.musicOn) this.startMusic();
      }
      if (this.ctx.state === 'suspended') this.ctx.resume();
    } catch (e) { /* audio unavailable */ }
  }
  setVolume(v) { this.vol = v; localStorage.setItem('ww_vol', String(v)); if (this.master) this.master.gain.value = v; }
  setMusic(on) {
    this.musicOn = on; localStorage.setItem('ww_music', on ? '1' : '0');
    if (on) this.startMusic(); else this.stopMusic();
  }
  listen(x, z, d) { this.lx = x; this.lz = z; this.ld = d; }
  near(x, z) {
    if (x === undefined) return 1;
    const d = Math.hypot(x - this.lx, z - this.lz);
    const r = 8 + this.ld * 0.6;
    return Math.max(0, Math.min(1, 1 - (d - r * 0.5) / r));
  }

  // --- primitives ---
  env(g, t, a, peak, dec) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec);
  }
  tone(type, f0, f1, dur, vol, t = 0, dest = this.sfx) {
    const c = this.ctx, now = c.currentTime + t;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, now);
    if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, now + dur);
    this.env(g, now, 0.005, vol, dur);
    o.connect(g); g.connect(dest);
    o.start(now); o.stop(now + dur + 0.05);
  }
  hiss(dur, vol, ftype, f0, f1, t = 0, q = 1) {
    const c = this.ctx, now = c.currentTime + t;
    const s = c.createBufferSource(); s.buffer = this.noise;
    const f = c.createBiquadFilter(); f.type = ftype; f.Q.value = q;
    f.frequency.setValueAtTime(f0, now);
    if (f1) f.frequency.exponentialRampToValueAtTime(f1, now + dur);
    const g = c.createGain();
    this.env(g, now, 0.004, vol, dur);
    s.connect(f); f.connect(g); g.connect(this.sfx);
    s.start(now, Math.random() * 0.5); s.stop(now + dur + 0.05);
  }

  play(name, vol = 1) {
    if (!this.ctx || vol <= 0.03 || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    if (GAP[name] && now - (this.last[name] || 0) < GAP[name]) return;
    this.last[name] = now;
    const v = vol;
    const r = 1 + (Math.random() - 0.5) * 0.12;
    switch (name) {
      case 'clang':
        this.tone('triangle', 1400 * r, 1100 * r, 0.12, 0.12 * v);
        this.tone('sine', 2300 * r, 2100 * r, 0.09, 0.06 * v);
        this.hiss(0.05, 0.18 * v, 'highpass', 3000);
        break;
      case 'arrowHit': this.hiss(0.06, 0.25 * v, 'lowpass', 900); this.tone('sine', 220, 120, 0.05, 0.12 * v); break;
      case 'bow': this.hiss(0.13, 0.12 * v, 'bandpass', 2600 * r, 900, 0, 2); this.tone('triangle', 190 * r, 150, 0.12, 0.07 * v); break;
      case 'bite': this.hiss(0.08, 0.2 * v, 'bandpass', 700, 300, 0, 1.5); this.tone('sawtooth', 120, 80, 0.1, 0.05 * v); break;
      case 'knock': this.tone('sine', 190 * r, 90, 0.08, 0.25 * v); this.hiss(0.025, 0.12 * v, 'highpass', 2000); break;
      case 'chop': this.tone('sine', 330 * r, 150, 0.08, 0.22 * v); this.hiss(0.05, 0.15 * v, 'bandpass', 1600, 800, 0, 2); break;
      case 'death': this.tone('sawtooth', 240 * r, 80, 0.35, 0.06 * v); this.hiss(0.2, 0.1 * v, 'lowpass', 600, 200); break;
      case 'howl': this.tone('sine', 480, 720, 0.4, 0.05 * v); this.tone('sine', 720, 430, 0.5, 0.05 * v, 0.4); break;
      case 'crash': this.hiss(0.9, 0.35 * v, 'lowpass', 2800, 150); this.tone('sine', 80, 35, 0.6, 0.35 * v); break;
      case 'treeFall': this.tone('sawtooth', 130, 60, 0.5, 0.04 * v); this.hiss(0.3, 0.18 * v, 'lowpass', 500, 120, 0.45); this.tone('sine', 90, 40, 0.25, 0.2 * v, 0.45); break;
      case 'coin': this.tone('sine', 1320, 1320, 0.08, 0.08 * v); this.tone('sine', 1760, 1760, 0.14, 0.08 * v, 0.07); break;
      case 'slam': this.tone('sine', 110, 38, 0.6, 0.5 * v); this.hiss(0.5, 0.3 * v, 'lowpass', 1500, 120); break;
      case 'bless': [880, 1108, 1318, 1760].forEach((f, i) => { this.tone('sine', f, f, 0.5, 0.05 * v, i * 0.07); this.tone('sine', f * 1.005, f, 0.5, 0.03 * v, i * 0.07 + 0.02); }); break;
      case 'levelup': [523, 659, 784, 1046].forEach((f, i) => this.tone('triangle', f, f, 0.25, 0.1 * v, i * 0.09)); break;
      case 'built': [392, 494, 587].forEach((f, i) => this.tone('triangle', f, f, 0.3, 0.09 * v, i * 0.08)); break;
      case 'ready': this.tone('square', 392, 392, 0.1, 0.03 * v); this.tone('square', 523, 523, 0.18, 0.03 * v, 0.1); break;
      case 'click': this.tone('sine', 900, 700, 0.04, 0.06 * v); break;
      case 'select': this.tone('triangle', 660 * r, 760 * r, 0.06, 0.05 * v); break;
      case 'order': this.tone('triangle', 520 * r, 440 * r, 0.07, 0.05 * v); break;
      case 'error': this.tone('square', 160, 130, 0.18, 0.04 * v); break;
      case 'alarm': this.tone('sawtooth', 220, 220, 0.35, 0.05 * v); this.tone('sawtooth', 165, 165, 0.5, 0.05 * v, 0.35); break;
      case 'victory': [392, 494, 587, 784, 587, 784].forEach((f, i) => this.tone('triangle', f, f, 0.35, 0.12, i * 0.16)); break;
      case 'defeat': [392, 349, 311, 262].forEach((f, i) => this.tone('triangle', f, f * 0.98, 0.5, 0.12, i * 0.3)); break;
    }
  }

  // --- music: plucked dorian melody over a soft drone ---
  startMusic() {
    if (!this.ctx || this.musicTimer) return;
    const c = this.ctx;
    const scale = [0, 2, 3, 5, 7, 9, 10, 12, 14, 15];
    const root = 146.83; // D3
    let step = 0, note = 4, nextT = c.currentTime + 0.3;
    this.drone = [];
    for (const f of [root / 2, root * 0.75]) {
      const o = c.createOscillator(), g = c.createGain(), lp = c.createBiquadFilter();
      o.type = 'sawtooth'; o.frequency.value = f;
      lp.type = 'lowpass'; lp.frequency.value = 260;
      g.gain.value = 0.0;
      g.gain.linearRampToValueAtTime(0.035, c.currentTime + 4);
      o.connect(lp); lp.connect(g); g.connect(this.mus);
      o.start();
      this.drone.push({ o, g });
    }
    const pluck = (f, t, vol) => {
      const o = c.createOscillator(), g = c.createGain(), lp = c.createBiquadFilter();
      o.type = 'triangle'; o.frequency.value = f;
      lp.type = 'lowpass'; lp.frequency.setValueAtTime(f * 6, t); lp.frequency.exponentialRampToValueAtTime(f * 1.5, t + 0.6);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.4);
      o.connect(lp); lp.connect(g); g.connect(this.mus);
      o.start(t); o.stop(t + 1.5);
    };
    this.musicTimer = setInterval(() => {
      while (nextT < c.currentTime + 0.6) {
        const beat = 0.42;
        if (step % 16 === 0) pluck(root, nextT, 0.12);
        if (step % 8 === 4) pluck(root * 1.5, nextT, 0.07);
        if (Math.random() < 0.62) {
          note = Math.max(0, Math.min(scale.length - 1, note + Math.floor(Math.random() * 5) - 2));
          pluck(root * 2 * Math.pow(2, scale[note] / 12), nextT, 0.09);
          if (Math.random() < 0.15) pluck(root * 2 * Math.pow(2, scale[Math.min(scale.length - 1, note + 2)] / 12), nextT + beat / 2, 0.06);
        }
        step++;
        nextT += beat;
      }
    }, 150);
  }
  stopMusic() {
    if (this.musicTimer) { clearInterval(this.musicTimer); this.musicTimer = null; }
    if (this.drone) { for (const d of this.drone) { try { d.o.stop(); } catch (e) { /* */ } } this.drone = null; }
  }
}
