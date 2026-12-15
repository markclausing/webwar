// Tiny synthesized sound effects + gentle generative medieval music (WebAudio, no assets).
const GAP = { clang: 0.06, arrowHit: 0.05, bow: 0.06, chop: 0.08, knock: 0.09, death: 0.08, coin: 0.05, crash: 0.2, bite: 0.07, howl: 1.5, treeFall: 0.3, boom: 0.08 };

// ---------- unit voices: synthesized gibberish ----------
// A sawtooth "vocal cord" goes through three band-pass filters at vowel formants. Every unit
// type has its own pitch, timbre, tempo and favourite vowels, so it is recognisable without words.
const VOWELS = {
  a: [730, 1090, 2440], e: [530, 1840, 2480], i: [300, 2200, 2950], o: [570, 840, 2410], u: [330, 870, 2240],
  oe: [380, 950, 2300], ij: [600, 1700, 2500],
};
const VOICES = {
  peasant: { f0: 175, fs: 1.08, rate: 0.115, vowels: ['a', 'e', 'ij', 'a', 'o'], growl: 0, breath: 0.1, bounce: 0.18 },
  swordsman: { f0: 118, fs: 0.95, rate: 0.13, vowels: ['a', 'o', 'e', 'a'], growl: 0.12, breath: 0.06, bounce: 0.1 },
  bowman: { f0: 205, fs: 1.14, rate: 0.1, vowels: ['i', 'e', 'ij', 'a'], growl: 0, breath: 0.08, bounce: 0.14 },
  knight: { f0: 92, fs: 0.86, rate: 0.16, vowels: ['o', 'u', 'oe', 'a'], growl: 0.2, breath: 0.04, bounce: 0.08, horse: true },
  champion: { f0: 104, fs: 0.92, rate: 0.15, vowels: ['a', 'o', 'e', 'oe'], growl: 0.08, breath: 0.05, bounce: 0.12, reverb: true },
  swanknight: { f0: 112, fs: 0.95, rate: 0.14, vowels: ['o', 'a', 'oe'], growl: 0.06, breath: 0.05, bounce: 0.12 },
  wisp: { f0: 330, fs: 1.25, rate: 0.085, vowels: ['i', 'e', 'ij'], growl: 0, breath: 0.16, bounce: 0.25 },
  thornknight: { f0: 150, fs: 1.0, rate: 0.12, vowels: ['e', 'i', 'a'], growl: 0.04, breath: 0.08, bounce: 0.12 },
  mirrordancer: { f0: 250, fs: 1.18, rate: 0.11, vowels: ['a', 'i', 'e'], growl: 0, breath: 0.1, bounce: 0.2, reverb: true },
  mothrider: { f0: 210, fs: 1.12, rate: 0.1, vowels: ['u', 'i', 'e'], growl: 0.03, breath: 0.12, bounce: 0.16 },
  twilightqueen: { f0: 190, fs: 1.05, rate: 0.17, vowels: ['a', 'o', 'oe', 'e'], growl: 0, breath: 0.22, bounce: 0.1, reverb: true },
  priest: { f0: 98, fs: 0.9, rate: 0.17, vowels: ['o', 'a', 'oe'], growl: 0, breath: 0.1, bounce: 0.06, reverb: true },
  apprentice: { f0: 185, fs: 1.1, rate: 0.095, vowels: ['i', 'a', 'e', 'ij'], growl: 0, breath: 0.08, bounce: 0.22 },
  dewfairy: { f0: 360, fs: 1.3, rate: 0.08, vowels: ['i', 'e', 'ij'], growl: 0, breath: 0.16, bounce: 0.26, reverb: true },
  scarecrow: { f0: 150, fs: 1.0, rate: 0.16, vowels: ['oe', 'u', 'o'], growl: 0.1, breath: 0.3, bounce: 0.2 },
  runeguardian: { f0: 62, fs: 0.75, rate: 0.22, vowels: ['o', 'oe', 'u'], growl: 0.35, breath: 0.03, bounce: 0.05, reverb: true },
  giantfrog: { f0: 70, fs: 0.8, rate: 0.2, vowels: ['oe', 'o'], growl: 0.3, breath: 0.05, bounce: 0.3 },
  boar: { f0: 80, fs: 0.85, rate: 0.12, vowels: ['o', 'u'], growl: 0.45, breath: 0.1, bounce: 0.2 },
  troll: { f0: 58, fs: 0.72, rate: 0.24, vowels: ['o', 'oe', 'u', 'a'], growl: 0.55, breath: 0.08, bounce: 0.08 },
  archmage: { f0: 96, fs: 0.88, rate: 0.17, vowels: ['o', 'a', 'oe', 'e'], growl: 0.05, breath: 0.08, bounce: 0.1, reverb: true },
  stargazer: { f0: 230, fs: 1.12, rate: 0.13, vowels: ['a', 'e', 'i', 'o'], growl: 0, breath: 0.12, bounce: 0.14, reverb: true },
  thornprince: { f0: 125, fs: 0.96, rate: 0.14, vowels: ['a', 'o', 'e'], growl: 0.1, breath: 0.06, bounce: 0.1, reverb: true },
  owlseer: { f0: 88, fs: 0.85, rate: 0.19, vowels: ['oe', 'o', 'u'], growl: 0.04, breath: 0.2, bounce: 0.06, reverb: true },
  dreamweaver: { f0: 230, fs: 1.15, rate: 0.14, vowels: ['oe', 'a', 'u'], growl: 0, breath: 0.24, bounce: 0.1, reverb: true },
  // De Woudclans: low, hearty and gruff; the riders' boars grunt along
  woodcutter: { f0: 140, fs: 0.98, rate: 0.12, vowels: ['o', 'a', 'oe'], growl: 0.1, breath: 0.08, bounce: 0.16 },
  berserker: { f0: 100, fs: 0.9, rate: 0.1, vowels: ['a', 'o', 'oe', 'a'], growl: 0.32, breath: 0.05, bounce: 0.18 },
  spearthrower: { f0: 180, fs: 1.08, rate: 0.105, vowels: ['ij', 'a', 'e', 'o'], growl: 0.05, breath: 0.1, bounce: 0.15 },
  boarrider: { f0: 108, fs: 0.92, rate: 0.13, vowels: ['o', 'u', 'a'], growl: 0.22, breath: 0.05, bounce: 0.12, boar: true },
  druid: { f0: 90, fs: 0.86, rate: 0.18, vowels: ['oe', 'o', 'u', 'a'], growl: 0.03, breath: 0.26, bounce: 0.06, reverb: true },
  boarmaster: { f0: 178, fs: 1.02, rate: 0.13, vowels: ['a', 'o', 'e', 'ij'], growl: 0.14, breath: 0.06, bounce: 0.14, reverb: true, boar: true },
  // De Getijdenkust: sing-song and a little wet; the crabs click their claws, the Kraken bubbles
  netfisher: { f0: 150, fs: 1.0, rate: 0.12, vowels: ['o', 'a', 'e'], growl: 0.04, breath: 0.1, bounce: 0.2 },
  shellguard: { f0: 118, fs: 0.94, rate: 0.12, vowels: ['o', 'a', 'oe'], growl: 0.12, breath: 0.06, bounce: 0.16 },
  harpooner: { f0: 170, fs: 1.06, rate: 0.105, vowels: ['a', 'ij', 'o', 'e'], growl: 0.05, breath: 0.1, bounce: 0.2 },
  crabrider: { f0: 132, fs: 0.96, rate: 0.12, vowels: ['a', 'o', 'u'], growl: 0.1, breath: 0.06, bounce: 0.16, crab: true },
  siren: { f0: 330, fs: 1.25, rate: 0.16, vowels: ['a', 'oe', 'e', 'i'], growl: 0, breath: 0.18, bounce: 0.12, reverb: true },
  kraken: { f0: 66, fs: 0.74, rate: 0.2, vowels: ['oe', 'o', 'u'], growl: 0.25, breath: 0.12, bounce: 0.3, bubbles: true },
  tidelord: { f0: 92, fs: 0.86, rate: 0.15, vowels: ['o', 'a', 'oe', 'e'], growl: 0.16, breath: 0.06, bounce: 0.12, reverb: true },
  stormwitch: { f0: 205, fs: 1.1, rate: 0.13, vowels: ['a', 'e', 'o', 'i'], growl: 0.04, breath: 0.2, bounce: 0.12, reverb: true },
  merqueen: { f0: 290, fs: 1.2, rate: 0.17, vowels: ['a', 'oe', 'e', 'o'], growl: 0, breath: 0.2, bounce: 0.1, reverb: true },
  // Het Smidsvolk: low and gruff; a hammer rings on the anvil, the cart rattles, the boilers hiss and the golem whistles
  miner: { f0: 122, fs: 0.9, rate: 0.12, vowels: ['o', 'a', 'oe'], growl: 0.14, breath: 0.06, bounce: 0.14 },
  hammerhand: { f0: 100, fs: 0.86, rate: 0.13, vowels: ['a', 'o', 'oe'], growl: 0.24, breath: 0.05, bounce: 0.12, anvil: true },
  fusethrower: { f0: 136, fs: 0.94, rate: 0.105, vowels: ['a', 'e', 'o'], growl: 0.1, breath: 0.08, bounce: 0.2, fuse: true },
  minecart: { f0: 106, fs: 0.9, rate: 0.12, vowels: ['o', 'a', 'u'], growl: 0.2, breath: 0.05, bounce: 0.14, rattle: true },
  lavasmith: { f0: 114, fs: 0.9, rate: 0.14, vowels: ['o', 'a', 'e'], growl: 0.12, breath: 0.1, bounce: 0.1, steam: true },
  steamgolem: { f0: 58, fs: 0.72, rate: 0.22, vowels: ['o', 'oe', 'u'], growl: 0.35, breath: 0.04, bounce: 0.05, whistle: true },
  firebeard: { f0: 86, fs: 0.84, rate: 0.15, vowels: ['o', 'a', 'oe', 'e'], growl: 0.22, breath: 0.05, bounce: 0.1, reverb: true, anvil: true },
  kettlemaster: { f0: 128, fs: 0.95, rate: 0.12, vowels: ['e', 'a', 'i', 'o'], growl: 0.08, breath: 0.08, bounce: 0.18, reverb: true, whistle: true },
  minecountess: { f0: 186, fs: 1.05, rate: 0.13, vowels: ['a', 'o', 'e', 'oe'], growl: 0.06, breath: 0.1, bounce: 0.12, reverb: true },
};
// per kind of line: syllables, pitch contour (start -> end, relative), loudness, speed
const LINES = {
  select: { syl: [2, 2, 3], from: 0.95, to: 1.18, vol: 0.9, speed: 1 },
  order: { syl: [2, 3, 3], from: 1.08, to: 0.9, vol: 0.95, speed: 1 },
  attack: { syl: [3, 3, 4], from: 1.15, to: 1.05, vol: 1.15, speed: 0.85 },
  ready: { syl: [3, 4], from: 1.0, to: 1.12, vol: 0.9, speed: 1 },
  annoyed: { syl: [5, 6], from: 1.25, to: 0.85, vol: 1.1, speed: 0.7 },
};

export class Sound {
  constructor() {
    this.ctx = null;
    this.voicesOn = localStorage.getItem('ww_voices') !== '0';
    this.voiceEnd = 0;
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
      case 'dig': this.tone('sine', 140 * r, 70, 0.08, 0.16 * v); this.hiss(0.09, 0.14 * v, 'lowpass', 900, 250); break;
      case 'plant': this.hiss(0.3, 0.07 * v, 'bandpass', 2600, 1200, 0, 1.5); [523, 784].forEach((f, i) => this.tone('sine', f, f * 1.5, 0.16, 0.05 * v, 0.1 + i * 0.09)); break;
      case 'thicket': this.hiss(0.45, 0.16 * v, 'bandpass', 1400 * r, 500, 0, 1.2); this.tone('sine', 110 * r, 70, 0.2, 0.12 * v); break;
      case 'wither': this.hiss(0.35, 0.05 * v, 'bandpass', 3000 * r, 1800, 0, 1); break;
      // De Woudclans' magic (#42)
      case 'shift': this.hiss(0.6, 0.09 * v, 'bandpass', 900 * r, 2400, 0, 1.5); [392, 523, 659].forEach((f, i) => this.tone('sine', f * r, f * 1.2, 0.2, 0.05 * v, i * 0.12)); break;
      case 'roar': this.tone('sawtooth', 110 * r, 70, 0.55, 0.12 * v); this.hiss(0.5, 0.12 * v, 'lowpass', 700, 300); break;
      case 'hoot': this.tone('sine', 420 * r, 380, 0.16, 0.12 * v); this.tone('sine', 400 * r, 340, 0.24, 0.12 * v, 0.22); break;
      case 'spores': this.hiss(0.5, 0.12 * v, 'bandpass', 2200 * r, 700, 0, 1.2); this.tone('sine', 300 * r, 180, 0.3, 0.05 * v); break;
      case 'rush': this.tone('sawtooth', 160 * r, 90, 0.3, 0.08 * v); this.hiss(0.45, 0.16 * v, 'lowpass', 600, 200); break;
      case 'herd': for (let i = 0; i < 8; i++) { this.tone('sine', 70 + i * 6, 45, 0.18, 0.12 * v, i * 0.1); this.hiss(0.12, 0.1 * v, 'lowpass', 500, 200, i * 0.1); } break;
      case 'bees': for (let i = 0; i < 3; i++) this.tone('sawtooth', (210 + i * 17) * r, (230 + i * 9) * r, 0.9, 0.025 * v, i * 0.05); break;
      case 'net': this.hiss(0.2, 0.14 * v, 'bandpass', 1800 * r, 600, 0, 1.5); this.tone('triangle', 260 * r, 140, 0.15, 0.07 * v); break;
      case 'screech': this.tone('sawtooth', 2200 * r, 1500, 0.35, 0.05 * v); this.tone('sine', 2600 * r, 1800, 0.3, 0.04 * v, 0.05); break;
      case 'awaken': this.tone('sawtooth', 65, 45, 1.2, 0.12 * v); this.hiss(1.2, 0.12 * v, 'lowpass', 400, 150); [330, 392, 494].forEach((f, i) => this.tone('sine', f, f, 0.5, 0.04 * v, 0.3 + i * 0.15)); break;
      case 'knock': this.tone('sine', 190 * r, 90, 0.08, 0.25 * v); this.hiss(0.025, 0.12 * v, 'highpass', 2000); break;
      case 'chop': this.tone('sine', 330 * r, 150, 0.08, 0.22 * v); this.hiss(0.05, 0.15 * v, 'bandpass', 1600, 800, 0, 2); break;
      case 'death': this.tone('sawtooth', 240 * r, 80, 0.35, 0.06 * v); this.hiss(0.2, 0.1 * v, 'lowpass', 600, 200); break;
      case 'howl': this.tone('sine', 480, 720, 0.4, 0.05 * v); this.tone('sine', 720, 430, 0.5, 0.05 * v, 0.4); break;
      case 'crash': this.hiss(0.9, 0.35 * v, 'lowpass', 2800, 150); this.tone('sine', 80, 35, 0.6, 0.35 * v); break;
      case 'treeFall': this.tone('sawtooth', 130, 60, 0.5, 0.04 * v); this.hiss(0.3, 0.18 * v, 'lowpass', 500, 120, 0.45); this.tone('sine', 90, 40, 0.25, 0.2 * v, 0.45); break;
      case 'coin': this.tone('sine', 1320, 1320, 0.08, 0.08 * v); this.tone('sine', 1760, 1760, 0.14, 0.08 * v, 0.07); break;
      case 'slam': this.tone('sine', 110, 38, 0.6, 0.5 * v); this.hiss(0.5, 0.3 * v, 'lowpass', 1500, 120); break;
      case 'bless': [880, 1108, 1318, 1760].forEach((f, i) => { this.tone('sine', f, f, 0.5, 0.05 * v, i * 0.07); this.tone('sine', f * 1.005, f, 0.5, 0.03 * v, i * 0.07 + 0.02); }); break;
      case 'starfall': [2093, 1760, 1568, 1319].forEach((f, i) => this.tone('sine', f, f * 0.98, 0.25, 0.05 * v, i * 0.06)); this.hiss(0.5, 0.12 * v, 'highpass', 3500, 1500); break;
      case 'mirror': [1568, 1976, 2349].forEach((f, i) => this.tone('sine', f, f * 1.02, 0.35, 0.04 * v, i * 0.05)); this.hiss(0.3, 0.05 * v, 'highpass', 5000); break;
      case 'veil': this.tone('sine', 660, 330, 0.7, 0.06 * v); this.hiss(0.7, 0.08 * v, 'bandpass', 1200, 400, 0, 1.2); break;
      case 'teleport': this.tone('sine', 440, 1320, 0.35, 0.07 * v); this.tone('triangle', 880, 1760, 0.3, 0.04 * v, 0.05); break;
      case 'poof': this.hiss(0.2, 0.1 * v, 'bandpass', 2400, 800, 0, 1.5); this.tone('sine', 900, 500, 0.15, 0.03 * v); break;
      case 'levelup': [523, 659, 784, 1046].forEach((f, i) => this.tone('triangle', f, f, 0.25, 0.1 * v, i * 0.09)); break;
      case 'built': [392, 494, 587].forEach((f, i) => this.tone('triangle', f, f, 0.3, 0.09 * v, i * 0.08)); break;
      case 'bell': [[262, 0.12], [524, 0.06], [659, 0.04], [786, 0.03]].forEach(([f, a]) => { this.tone('sine', f, f, 2.2, a * v); this.tone('sine', f, f, 2.2, a * v, 0.9); }); break;
      case 'item': [1046, 1318, 1568].forEach((f, i) => this.tone('triangle', f, f, 0.12, 0.05 * v, i * 0.05)); break;
      case 'roots': this.tone('sawtooth', 90, 60, 0.4, 0.06 * v); this.hiss(0.4, 0.15 * v, 'lowpass', 500, 200); break;
      case 'sleep': [784, 659, 523].forEach((f, i) => this.tone('sine', f, f * 0.98, 0.5, 0.04 * v, i * 0.18)); break;
      case 'shield': this.tone('triangle', 330, 440, 0.3, 0.06 * v); this.hiss(0.25, 0.1 * v, 'bandpass', 1800, 900, 0, 1.5); break;
      case 'fireball': this.hiss(0.45, 0.2 * v, 'bandpass', 600, 1800, 0, 0.8); this.tone('sawtooth', 160, 90, 0.4, 0.03 * v); break;
      case 'incoming': this.tone('sine', 1400, 300, 1.0, 0.05 * v); this.hiss(1.0, 0.06 * v, 'highpass', 4000, 1500); break;
      case 'boom': this.tone('sine', 120 * r, 40, 0.35, 0.3 * v); this.hiss(0.4, 0.25 * v, 'lowpass', 1800, 150); break;
      case 'explosion': this.tone('sine', 90, 30, 0.9, 0.55 * v); this.hiss(1.0, 0.45 * v, 'lowpass', 2400, 100); break;
      case 'dawn': [523, 659, 784, 1046, 1318].forEach((f, i) => this.tone('sine', f, f, 0.8, 0.06 * v, i * 0.08)); break;
      case 'night': [196, 233, 294, 349].forEach((f, i) => this.tone('sine', f, f * 0.99, 1.2, 0.06 * v, i * 0.12)); break;
      case 'heal': [988, 1318].forEach((f, i) => this.tone('sine', f, f * 1.01, 0.3, 0.04 * v, i * 0.06)); break;
      case 'slow': this.tone('sine', 520, 260, 0.45, 0.05 * v); this.tone('triangle', 780, 390, 0.4, 0.025 * v, 0.05); break;
      // De Getijdenkust: a song, a wave, a bubble that forms and pops, a whirlpool
      case 'song': [659, 784, 988, 784].forEach((f, i) => this.tone('sine', f, f * 1.02, 0.45, 0.035 * v, i * 0.13)); break;
      case 'wave': this.hiss(1.1, 0.3 * v, 'lowpass', 1800, 300); this.tone('sine', 110, 55, 0.9, 0.08 * v); break;
      case 'bubble': for (let i = 0; i < 5; i++) this.tone('sine', 300 + i * 90, 600 + i * 120, 0.08, 0.04 * v, i * 0.05); break;
      case 'pop': this.tone('sine', 900, 1500, 0.06, 0.07 * v); this.hiss(0.05, 0.06 * v, 'highpass', 3000, 3000); break;
      case 'whirl': this.hiss(1.8, 0.22 * v, 'bandpass', 300, 1100, 0, 2); this.tone('sine', 90, 45, 1.6, 0.08 * v); break;
      // the Stormheks and the Zeemeerminkoningin (#117): a crackle and a thunderclap, a luring song, a rumble from the deep
      case 'zap': this.hiss(0.25, 0.12 * v, 'highpass', 3000, 6000, 0, 2); this.tone('square', 1800, 600, 0.12, 0.025 * v); break;
      case 'thunder': this.hiss(0.08, 0.3 * v, 'highpass', 2500, 2500); this.hiss(1.2, 0.3 * v, 'lowpass', 900, 90, 0.05); this.tone('sine', 70, 35, 1.0, 0.25 * v, 0.05); break;
      case 'lure': [523, 659, 784, 1046, 784].forEach((f, i) => this.tone('sine', f, f * 0.995, 0.5, 0.04 * v, i * 0.12)); this.tone('triangle', 262, 262, 0.9, 0.025 * v); break;
      case 'deep': this.tone('sawtooth', 55, 40, 1.4, 0.1 * v); this.hiss(1.2, 0.2 * v, 'lowpass', 500, 120); for (let i = 0; i < 4; i++) this.tone('sine', 200 + i * 60, 420 + i * 80, 0.1, 0.04 * v, 0.5 + i * 0.12); break;
      // Het Smidsvolk (#58): a rumble in the shaft, lava hissing out of a crack, a forge roaring up, iron hissing hot
      case 'whistle': this.tone('sine', 1900 * r, 2100, 0.9, 0.05 * v); this.tone('sine', 1420 * r, 1560, 0.9, 0.04 * v); this.hiss(1.0, 0.1 * v, 'highpass', 3500, 5000); break; // a kettle at the boil
      case 'tunnel': this.hiss(0.9, 0.18 * v, 'lowpass', 400, 120); this.tone('sine', 70, 50, 0.7, 0.08 * v); break;
      case 'lava': this.hiss(1.4, 0.3 * v, 'bandpass', 900, 300, 0, 1.5); this.tone('sawtooth', 60, 42, 1.2, 0.08 * v); break;
      case 'forge': this.hiss(0.9, 0.3 * v, 'lowpass', 1200, 400, 0, 1.2); [880, 1320].forEach((f, i) => this.tone('triangle', f, f * 0.98, 0.5, 0.05 * v, 0.05 + i * 0.12)); break;
      case 'hotiron': this.hiss(0.5, 0.12 * v, 'highpass', 2500, 4000); this.tone('triangle', 1400, 1300, 0.25, 0.03 * v); break;
      // The Ketelmeester and the Mijngravin (#121): a cannon set down with a clank and a whistle, smoke puffing out, rocks
      // crashing down, the ground rumbling, the iron giant stamping
      case 'cannonset': this.tone('square', 220, 180, 0.08, 0.06 * v); this.tone('triangle', 1600, 2100, 0.35, 0.04 * v, 0.12); this.hiss(0.5, 0.12 * v, 'highpass', 1800, 2600, 0.1); break;
      case 'smoke': this.hiss(1.6, 0.25 * v, 'lowpass', 900, 250, 0, 1.4); break;
      case 'rockfall': this.hiss(1.0, 0.32 * v, 'lowpass', 700, 150, 0, 0.9); this.tone('sine', 90, 40, 0.7, 0.14 * v); this.tone('square', 140, 70, 0.12, 0.05 * v, 0.1); break;
      case 'quake': this.hiss(2.2, 0.3 * v, 'lowpass', 260, 80, 0, 2); this.tone('sine', 45, 32, 2.0, 0.16 * v); break;
      case 'giant': this.tone('sine', 80, 40, 0.5, 0.18 * v); this.tone('square', 110, 60, 0.15, 0.06 * v); this.hiss(0.9, 0.2 * v, 'highpass', 1500, 2500, 0.2); break;
      case 'researched': [0, 0.16, 0.32].forEach((t, i) => { this.tone('square', 1200 - i * 80, 900, 0.05, 0.05 * v, t); this.hiss(0.05, 0.08 * v, 'highpass', 3000, 3000, t); }); this.tone('triangle', 784, 784, 0.35, 0.07 * v, 0.5); break;
      case 'upgraded': [262, 330, 392, 523, 659].forEach((f, i) => this.tone('triangle', f, f, 0.4, 0.09 * v, i * 0.1)); break;
      case 'ready': this.tone('square', 392, 392, 0.1, 0.03 * v); this.tone('square', 523, 523, 0.18, 0.03 * v, 0.1); break;
      case 'click': this.tone('sine', 900, 700, 0.04, 0.06 * v); break;
      case 'chat': this.tone('sine', 880, 990, 0.06, 0.05 * v); this.tone('sine', 1320, 1320, 0.08, 0.035 * v, 0.07); break;
      case 'ping': [1175, 1568].forEach((f, i) => this.tone('triangle', f, f, 0.12, 0.08 * v, i * 0.11)); this.tone('sine', 2349, 2349, 0.2, 0.03 * v, 0.22); break;
      case 'select': this.tone('triangle', 660 * r, 760 * r, 0.06, 0.05 * v); break;
      case 'order': this.tone('triangle', 520 * r, 440 * r, 0.07, 0.05 * v); break;
      case 'error': this.tone('square', 160, 130, 0.18, 0.04 * v); break;
      case 'alarm': this.tone('sawtooth', 220, 220, 0.35, 0.05 * v); this.tone('sawtooth', 165, 165, 0.5, 0.05 * v, 0.35); break;
      case 'thunder': {
        // a crack for a close strike, then a long low rumble
        if (v > 0.6) this.hiss(0.18, 0.35 * v, 'highpass', 1800, 600, 0, 0.7);
        this.hiss(2.6, 0.55 * v, 'lowpass', 220, 60, 0.05, 0.8);
        this.hiss(1.8, 0.3 * v, 'lowpass', 120, 50, 0.4, 1.2);
        break;
      }
      case 'victory': [392, 494, 587, 784, 587, 784].forEach((f, i) => this.tone('triangle', f, f, 0.35, 0.12, i * 0.16)); break;
      case 'defeat': [392, 349, 311, 262].forEach((f, i) => this.tone('triangle', f, f * 0.98, 0.5, 0.12, i * 0.3)); break;
    }
  }

  setVoices(on) { this.voicesOn = on; localStorage.setItem('ww_voices', on ? '1' : '0'); }
  // A short babbled line by a unit type. kind: select | order | attack | ready | annoyed
  voice(type, kind, vol = 1) {
    const V = VOICES[type], L = LINES[kind];
    if (!this.voicesOn || !V || !L || !this.ctx || this.ctx.state !== 'running' || vol <= 0.05) return false;
    const c = this.ctx, now = c.currentTime;
    // one voice at a time; an attack or annoyed line may cut in after a short moment
    if (now < this.voiceEnd - (kind === 'attack' || kind === 'annoyed' ? 0.25 : 0)) return false;
    const rnd = Math.random;
    const n = L.syl[Math.floor(rnd() * L.syl.length)];
    const rate = V.rate * L.speed * (0.92 + rnd() * 0.16);
    const t0 = now + 0.02, dur = n * rate + 0.08;
    this.voiceEnd = t0 + dur;
    const f0 = V.f0 * (0.96 + rnd() * 0.08);

    const out = c.createGain();
    out.gain.value = 0.32 * vol * L.vol;
    out.connect(this.sfx);
    if (V.reverb) {
      // a hint of echo for the hero
      const d = c.createDelay(0.3), fb = c.createGain();
      d.delayTime.value = 0.11; fb.gain.value = 0.22;
      out.connect(d); d.connect(fb); fb.connect(out);
      setTimeout(() => { try { fb.disconnect(); } catch (e) { /* */ } }, (dur + 1) * 1000);
    }
    // source: sawtooth with vibrato, plus a little square for growl
    const src = c.createOscillator();
    src.type = 'sawtooth';
    const vib = c.createOscillator(), vibG = c.createGain();
    vib.frequency.value = 5.5 + rnd() * 2; vibG.gain.value = f0 * 0.025;
    vib.connect(vibG); vibG.connect(src.frequency);
    const voiced = c.createGain();
    voiced.gain.value = 0;
    src.connect(voiced);
    let growl = null;
    if (V.growl) {
      growl = c.createOscillator(); growl.type = 'square';
      const gg = c.createGain(); gg.gain.value = V.growl;
      growl.connect(gg); gg.connect(voiced);
    }
    // three formant filters in parallel
    const fs = [0, 1, 2].map((k) => {
      const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = [6, 9, 11][k];
      const g = c.createGain(); g.gain.value = [1, 0.55, 0.28][k];
      voiced.connect(f); f.connect(g); g.connect(out);
      return f;
    });
    // pitch contour across the line, with a bounce per syllable
    for (let i = 0; i < n; i++) {
      const t = t0 + i * rate, k = n > 1 ? i / (n - 1) : 0;
      const p = f0 * (L.from + (L.to - L.from) * k) * (1 + (i % 2 ? -1 : 1) * V.bounce * 0.5 * rnd());
      src.frequency.setTargetAtTime(p, t, 0.02);
      if (growl) growl.frequency.setTargetAtTime(p / 2, t, 0.02);
      const vw = VOWELS[V.vowels[Math.floor(rnd() * V.vowels.length)]];
      fs.forEach((f, j) => f.frequency.setTargetAtTime(vw[j] * V.fs, t, 0.025));
      // syllable envelope: quick attack, short hold, soft release
      voiced.gain.setTargetAtTime(1, t + 0.012, 0.012);
      voiced.gain.setTargetAtTime(0.0001, t + rate * 0.62, 0.025);
      // consonant: a tiny noise tick at the start of most syllables
      if (rnd() < 0.75) this.consonant(t, out, rnd() < 0.5 ? 2600 : 4200, V.breath + 0.05);
    }
    src.start(t0); vib.start(t0); if (growl) growl.start(t0);
    const end = t0 + dur + 0.15;
    src.stop(end); vib.stop(end); if (growl) growl.stop(end);
    if (V.horse && (kind === 'order' || kind === 'attack') && rnd() < 0.6) {
      // the horse snorts
      this.hiss(0.22, 0.09 * vol, 'bandpass', 900, 500, dur * 0.6, 2.5);
    }
    if (V.boar && (kind === 'order' || kind === 'attack') && rnd() < 0.6) {
      // the boar grunts: two short low snorts
      this.hiss(0.1, 0.12 * vol, 'bandpass', 420, 260, dur * 0.55, 3);
      this.hiss(0.12, 0.12 * vol, 'bandpass', 380, 220, dur * 0.55 + 0.16, 3);
    }
    if (V.crab && (kind === 'order' || kind === 'attack') && rnd() < 0.6) {
      // the crab clicks its claws: three short dry clicks
      for (let i = 0; i < 3; i++) this.hiss(0.025, 0.14 * vol, 'highpass', 3200 + i * 300, 0, dur * 0.5 + i * 0.07, 1);
    }
    if (V.anvil && (kind === 'order' || kind === 'attack') && rnd() < 0.5) {
      // a hammer on the anvil: two bright rings
      for (let i = 0; i < 2; i++) { this.tone('square', 1650 + i * 90, 1600, 0.12, 0.035 * vol, dur * 0.5 + i * 0.16); this.tone('sine', 2480, 2400, 0.25, 0.03 * vol, dur * 0.5 + i * 0.16); }
    }
    if (V.fuse && (kind === 'order' || kind === 'attack') && rnd() < 0.6) this.hiss(0.35, 0.07 * vol, 'highpass', 4200, 5200, dur * 0.4, 1); // a fizzing fuse
    if (V.rattle && (kind === 'order' || kind === 'attack') && rnd() < 0.7) {
      // the cart rattles over the rails
      for (let i = 0; i < 4; i++) this.hiss(0.04, 0.12 * vol, 'bandpass', 900 + (i % 2) * 300, 700, dur * 0.5 + i * 0.09, 2);
    }
    if (V.steam && rnd() < 0.5) this.hiss(0.4, 0.08 * vol, 'highpass', 2600, 1800, dur * 0.5, 0.8); // a puff of steam
    if (V.whistle && rnd() < 0.7) {
      // the kettle whistles
      this.tone('sine', 1900, 2150, 0.45, 0.035 * vol, dur * 0.4);
      this.hiss(0.45, 0.06 * vol, 'bandpass', 2000, 2200, dur * 0.4, 6);
    }
    if (V.bubbles && rnd() < 0.8) {
      // the Kraken bubbles: a few low blips rising
      for (let i = 0; i < 4; i++) this.tone('sine', 180 + rnd() * 120, 420 + rnd() * 200, 0.07, 0.06 * vol, dur * 0.4 + i * 0.09);
    }
    return true;
  }
  consonant(t, dest, freq, vol) {
    const c = this.ctx;
    const s = c.createBufferSource(); s.buffer = this.noise;
    const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = freq;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.035);
    s.connect(f); f.connect(g); g.connect(dest);
    s.start(t, Math.random() * 0.8); s.stop(t + 0.05);
  }

  // --- music: plucked dorian melody over a soft drone ---
  // the hiss of rain, louder as it pours (0 = silent)
  setRain(amount) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    if (!this.rain) {
      if (amount <= 0.01) return;
      const c = this.ctx, s = c.createBufferSource();
      s.buffer = this.noise; s.loop = true;
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400;
      const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 500;
      const g = c.createGain(); g.gain.value = 0;
      s.connect(hp); hp.connect(lp); lp.connect(g); g.connect(this.sfx);
      s.start();
      this.rain = { s, g };
    }
    this.rain.g.gain.setTargetAtTime(Math.max(0, amount) * 0.07, this.ctx.currentTime, 0.8);
  }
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
