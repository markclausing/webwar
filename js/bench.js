// Prestatietest: a scripted battle of ~80 units in front of a forest, timed frame by frame.
// Start it from Instellingen → Prestatietest, or open the game with ?bench in the URL.
const WARMUP = 3;      // seconds before measuring
const LENGTH = 20;     // seconds measured
const WAVES = [
  { at: 0, n: 30 },
  { at: 9, n: 10 },
];
const MIX = ['swordsman', 'swordsman', 'bowman', 'bowman', 'knight'];

export class Bench {
  constructor(game) {
    this.g = game;
    this.t = 0;
    this.frames = [];          // frame interval in ms
    this.parts = { sim: 0, view: 0, hud: 0, render: 0 };
    this.n = 0;
    this.done = false;
    this.wave = 0;
    this.pr0 = game.renderer.getPixelRatio();
    const W = game.world, base = W.map.starts[0];
    // two armies a little outside player 1's base, with the forest behind them
    const dir = { x: W.map.size / 2 - base.x, z: W.map.size / 2 - base.z };
    const l = Math.hypot(dir.x, dir.z);
    dir.x /= l; dir.z /= l;
    this.a = { x: base.x + dir.x * 9, z: base.z + dir.z * 9 };
    this.b = { x: base.x + dir.x * 21, z: base.z + dir.z * 21 };
    const rig = game.rig;
    rig.dist = innerHeight > innerWidth ? 30 : 22;
    rig.jump((this.a.x + this.b.x) / 2, (this.a.z + this.b.z) / 2 + 3);
    game.hud?.message('Prestatietest: 20 seconden meten…');
  }

  spawn(n) {
    const W = this.g.world;
    const put = (pid, c, i) => {
      const cols = 6, x = c.x + ((i % cols) - cols / 2) * 1.2, z = c.z + Math.floor(i / cols) * 1.2 * (pid ? 1 : -1);
      return W.spawnUnit(MIX[i % MIX.length], pid, x, z).id;
    };
    const ids = [[], []];
    for (let i = 0; i < n / 2; i++) { ids[0].push(put(0, this.a, i)); ids[1].push(put(1, this.b, i)); }
    W.issue(0, { c: 'amove', ids: ids[0], x: this.b.x, z: this.b.z });
    W.issue(1, { c: 'amove', ids: ids[1], x: this.a.x, z: this.a.z });
  }

  // called by the main loop once per frame
  frame(dt, msFrame, msRender) {
    if (this.done) return;
    this.t += dt;
    while (this.wave < WAVES.length && this.t >= WAVES[this.wave].at) this.spawn(WAVES[this.wave++].n);
    if (this.t < WARMUP) return;
    this.frames.push(msFrame); // real time between frames, not the clamped game step
    const P = this.parts, T = this.g.timing;
    P.sim += T.sim; P.view += T.view; P.hud += T.hud; P.render += msRender;
    this.n++;
    if (this.t >= WARMUP + LENGTH) this.finish();
  }

  finish() {
    this.done = true;
    this.g.paused = true;
    const f = this.frames.slice().sort((a, b) => a - b);
    const avg = f.reduce((s, x) => s + x, 0) / f.length;
    const pct = (p) => f[Math.min(f.length - 1, Math.floor(f.length * p))];
    const r = this.g.renderer, gl = r.getContext();
    let gpu = '';
    try { const ext = gl.getExtension('WEBGL_debug_renderer_info'); if (ext) gpu = gl.getParameter(ext.UNMASKED_RENDERER_WEBGL); } catch (e) { /* hidden */ }
    const P = this.parts, n = this.n || 1;
    const units = this.g.world.list.filter((e) => e.kind === 'unit' && !e.dead && !e.removed).length;
    const res = {
      fps: 1000 / avg, avg, p99: pct(0.99), max: f[f.length - 1], hitches: f.filter((x) => x > 100).length,
      sim: P.sim / n, view: P.view / n, hud: P.hud / n, render: P.render / n,
      quality: this.g.opts.quality, pr0: this.pr0, pr1: r.getPixelRatio(), w: innerWidth, h: innerHeight, gpu, units,
      calls: r.info.render.calls, tris: r.info.render.triangles,
    };
    this.result = res;
    const fx = (x, d = 1) => x.toFixed(d);
    const text = [
      `WebWar prestatietest (${new Date().toISOString().slice(0, 10)})`,
      `Gemiddeld ${fx(res.fps, 0)} fps (${fx(res.avg)} ms per frame)`,
      `1% traagste frames: ${fx(res.p99)} ms · langste frame: ${fx(res.max)} ms · haperingen >100 ms: ${res.hitches}`,
      `JavaScript per frame: simulatie ${fx(res.sim, 2)} ms · beeld ${fx(res.view, 2)} ms · HUD ${fx(res.hud, 2)} ms · render ${fx(res.render, 2)} ms`,
      `Kwaliteit ${res.quality} · pixelratio ${fx(res.pr0, 2)} → ${fx(res.pr1, 2)} · scherm ${res.w}×${res.h} · ${res.calls} draw calls · ${Math.round(res.tris / 1000)}k driehoeken`,
      `GPU: ${gpu || 'onbekend'}`,
      `Browser: ${navigator.userAgent}`,
    ].join('\n');
    this.text = text;
    console.log('[bench]\n' + text);
    this.g.app.showBench?.(text, res);
  }
}
