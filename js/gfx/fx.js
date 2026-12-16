// Light effects without post-processing: additive glow sprites ("fake bloom", flashes, fireflies)
// and rune circles on the ground. Each is one instanced draw call; counts scale with the quality setting.
import * as THREE from '../../vendor/three.module.min.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
const FLAT = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);

function canvasTexture(size, draw) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  draw(cv.getContext('2d'), size);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
// a soft round glow: bright core, long falloff
function glowTexture() {
  return canvasTexture(64, (g, S) => {
    const r = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    r.addColorStop(0, 'rgba(255,255,255,1)');
    r.addColorStop(0.18, 'rgba(255,255,255,0.75)');
    r.addColorStop(0.5, 'rgba(255,255,255,0.18)');
    r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, S, S);
  });
}
// a magic circle: two rings, tick marks, a star and little rune glyphs
function runeTexture() {
  return canvasTexture(256, (g, S) => {
    const c = S / 2;
    g.strokeStyle = 'rgba(255,255,255,0.95)';
    g.lineCap = 'round';
    g.lineWidth = 5; g.beginPath(); g.arc(c, c, c * 0.92, 0, Math.PI * 2); g.stroke();
    g.lineWidth = 3; g.beginPath(); g.arc(c, c, c * 0.72, 0, Math.PI * 2); g.stroke();
    g.lineWidth = 2;
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2, r0 = c * (i % 4 ? 0.86 : 0.8);
      g.beginPath(); g.moveTo(c + Math.cos(a) * r0, c + Math.sin(a) * r0); g.lineTo(c + Math.cos(a) * c * 0.9, c + Math.sin(a) * c * 0.9); g.stroke();
    }
    // star
    g.lineWidth = 2.5; g.beginPath();
    for (let i = 0; i <= 5; i++) { const a = (i * 2 * (Math.PI * 2)) / 5 - Math.PI / 2; const x = c + Math.cos(a) * c * 0.7, y = c + Math.sin(a) * c * 0.7; if (i) g.lineTo(x, y); else g.moveTo(x, y); }
    g.stroke();
    // rune glyphs between the rings
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2, x = c + Math.cos(a) * c * 0.81, y = c + Math.sin(a) * c * 0.81;
      g.save(); g.translate(x, y); g.rotate(a + Math.PI / 2);
      g.beginPath();
      for (let k = 0; k < 3; k++) { g.moveTo((rnd() - 0.5) * 12, (rnd() - 0.5) * 12); g.lineTo((rnd() - 0.5) * 12, (rnd() - 0.5) * 12); }
      g.stroke(); g.restore();
    }
  });
}

// (tone mapped like the rest: the look's curve (#137) leaves everything below 0.8 alone, and one shader program
// fewer than with toneMapped: false)
function additive(map) {
  return new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
}

// Camera-facing glow sprites, collected anew every frame.
export class Halos {
  constructor(scene, cap) {
    this.cap = cap; this.n = 0;
    if (!cap) return;
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), additive(glowTexture()), cap);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
    this.mesh.count = 0;
    scene.add(this.mesh);
  }
  begin(camQ) { this.n = 0; this.q = camQ; }
  // color: hex; a: strength 0..1 (additive, so it scales the colour)
  add(x, y, z, size, color, a = 1) {
    if (this.n >= this.cap || a <= 0.01) return;
    const i = this.n++;
    _m.compose(_v.set(x, y, z), this.q, _s.set(size, size, size));
    this.mesh.setMatrixAt(i, _m);
    _c.set(color);
    this.mesh.instanceColor.setXYZ(i, _c.r * a, _c.g * a, _c.b * a);
  }
  end() {
    if (!this.mesh) return;
    this.mesh.count = this.n;
    this.mesh.visible = this.n > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor.needsUpdate = true;
  }
}

// Low mist drifting over a swamp: big soft camera-facing puffs that hang over the low, wet ground.
// Each puff is darkened like the ground under it (fog of war, night), so it never glows in the dark.
function mistTexture() {
  return canvasTexture(64, (g, S) => {
    const r = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    r.addColorStop(0, 'rgba(255,255,255,0.55)');
    r.addColorStop(0.45, 'rgba(255,255,255,0.28)');
    r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, S, S);
  });
}
export class Mist {
  constructor(scene, map, count) {
    this.count = count;
    if (!count) return;
    const mat = new THREE.MeshBasicMaterial({ map: mistTexture(), transparent: true, depthWrite: false, opacity: 0.7 });
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), mat, count);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(count * 3).fill(1), 3);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    scene.add(this.mesh);
    this.N = map.size;
    // a fixed pseudo-random spread, so every player sees the same mist
    let seed = (map.seed * 7 + 3) | 0;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    this.puffs = [];
    for (let tries = 0; this.puffs.length < count && tries < count * 40; tries++) {
      const x = 2 + rnd() * (this.N - 4), z = 2 + rnd() * (this.N - 4);
      if (map.heightAt(x, z) > 0.95 && rnd() > 0.15) continue; // mostly over water and low ground
      this.puffs.push({ x, z, s: 5 + rnd() * 5, vx: (rnd() - 0.5) * 0.35, vz: (rnd() - 0.5) * 0.35, ph: rnd() * 6.28 });
    }
    this.mesh.count = this.puffs.length;
  }
  // camQ: the camera's rotation; shade(x, z): how bright the ground is there (0..1)
  update(dt, camQ, heightAt, shade, t) {
    if (!this.mesh) return;
    const N = this.N;
    this.puffs.forEach((p, i) => {
      p.x += p.vx * dt; p.z += p.vz * dt;
      if (p.x < 1) p.x += N - 2; else if (p.x > N - 1) p.x -= N - 2;
      if (p.z < 1) p.z += N - 2; else if (p.z > N - 1) p.z -= N - 2;
      const s = p.s * (1 + Math.sin(t * 0.2 + p.ph) * 0.08);
      _m.compose(_v.set(p.x, Math.max(0, heightAt(p.x, p.z)) + 0.7, p.z), camQ, _s.set(s, s * 0.55, s));
      this.mesh.setMatrixAt(i, _m);
      const b = shade(p.x, p.z);
      this.mesh.instanceColor.setXYZ(i, 0.86 * b, 0.92 * b, 0.82 * b);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor.needsUpdate = true;
  }
}

// Rune circles on the ground under a caster (or where a spell will land).
export class SpellCircles {
  constructor(scene, cap) {
    this.cap = cap; this.list = [];
    if (!cap) return;
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2), additive(runeTexture()), cap);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
    this.mesh.count = 0;
    scene.add(this.mesh);
  }
  add(x, z, r, color, life = 1.2, spin = 1) {
    if (!this.cap) return;
    if (this.list.length >= this.cap) this.list.shift();
    this.list.push({ x, z, r, color, life, t: 0, spin, rot: Math.random() * 6 });
  }
  update(dt, heightAt) {
    if (!this.mesh) return;
    let n = 0;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const c = this.list[i];
      c.t += dt;
      if (c.t >= c.life) { this.list.splice(i, 1); continue; }
      const k = c.t / c.life;
      // grows in quickly, turns, fades out at the end
      const grow = Math.min(1, c.t / 0.18), fade = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3;
      _q.setFromAxisAngle(_v.set(0, 1, 0), c.rot + c.t * c.spin).multiply(FLAT);
      const r = c.r * (0.6 + 0.4 * grow);
      _m.compose(_v.set(c.x, heightAt(c.x, c.z) + 0.09, c.z), _q, _s.set(r, r, 1));
      this.mesh.setMatrixAt(n, _m);
      _c.set(c.color);
      const a = 0.9 * fade * grow;
      this.mesh.instanceColor.setXYZ(n, _c.r * a, _c.g * a, _c.b * a);
      n++;
    }
    this.mesh.count = n;
    this.mesh.visible = n > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor.needsUpdate = true;
  }
}

// how much of each effect a quality level gets
export const FX_LEVELS = {
  low: { halos: 0, circles: 12, fireflies: 0, trails: false, flashes: 0, mist: 0 },
  medium: { halos: 160, circles: 24, fireflies: 22, trails: true, flashes: 24, mist: 26 },
  high: { halos: 320, circles: 32, fireflies: 48, trails: true, flashes: 40, mist: 44 },
};
