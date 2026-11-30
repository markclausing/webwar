// Rain, snow and lightning around the camera. The schedule comes from js/weather.js (the same for every
// player); this only draws it. Nothing is drawn on low quality or when the player switched weather off.
import * as THREE from '../../vendor/three.module.min.js';

const MAX = { low: 0, medium: 520, high: 1000 };
const BOX_X = 24, BOX_Z = 20, TOP = 16, SEG = 24;

function flakeTexture() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 32;
  const g = cv.getContext('2d');
  const r = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  r.addColorStop(0, 'rgba(255,255,255,1)');
  r.addColorStop(0.45, 'rgba(255,255,255,0.8)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 32, 32);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class WeatherFx {
  constructor(scene, quality, enabled) {
    this.max = enabled ? MAX[quality] ?? MAX.medium : 0;
    this.flash = 0;      // lightning brightness, read by the lighting
    this.boltT = 0;
    this.nextBolt = 6;
    if (!this.max) return;
    const n = this.max;
    this.x = new Float32Array(n); this.y = new Float32Array(n); this.z = new Float32Array(n); this.v = new Float32Array(n); this.ph = new Float32Array(n);
    this.cx = 48; this.cz = 48;
    for (let i = 0; i < n; i++) this.spawn(i, Math.random() * TOP);
    // rain: short streaks
    const rg = new THREE.BufferGeometry();
    rg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3).setUsage(THREE.DynamicDrawUsage));
    this.rain = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: 0xb8c8dc, transparent: true, opacity: 0.5, depthWrite: false }));
    this.rain.frustumCulled = false;
    this.rain.renderOrder = 7;
    // snow: soft round flakes
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    this.snow = new THREE.Points(sg, new THREE.PointsMaterial({ size: 0.55, map: flakeTexture(), transparent: true, depthWrite: false, color: 0xffffff, opacity: 0.95 }));
    this.snow.frustumCulled = false;
    this.snow.renderOrder = 7;
    // a lightning bolt: a jagged ribbon from the clouds to the ground (two triangles per segment)
    const bg = new THREE.BufferGeometry();
    bg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SEG * 18), 3));
    this.bolt = new THREE.Mesh(bg, new THREE.MeshBasicMaterial({ color: 0xeef4ff, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide }));
    this.bolt.frustumCulled = false;
    this.bolt.visible = false;
    this.bolt.renderOrder = 8;
    scene.add(this.rain, this.snow, this.bolt);
  }
  spawn(i, y = TOP) {
    this.x[i] = this.cx + (Math.random() * 2 - 1) * BOX_X;
    this.z[i] = this.cz + (Math.random() * 2 - 1) * BOX_Z;
    this.y[i] = y;
    this.v[i] = 0.85 + Math.random() * 0.3;
    this.ph[i] = Math.random() * 6.28;
  }
  // w: weatherAt(); rig: the camera target; heightAt: the ground; onThunder(x, z): a bolt struck there
  // right: the camera's right-hand direction, so the bolt's ribbon faces the camera
  update(dt, w, rig, heightAt, t, onThunder, right) {
    if (right) this.right = right;
    this.flash = Math.max(0, this.flash - dt * 5);
    if (this.bolt && this.boltT > 0) { this.boltT -= dt; this.bolt.material.opacity = Math.max(0, this.boltT / 0.25); if (this.boltT <= 0) this.bolt.visible = false; }
    if (!this.max) return;
    this.cx = rig.tx; this.cz = rig.tz;
    const snow = w.kind === 'snow';
    const n = Math.round(this.max * w.amount * (snow ? 0.75 : 1));
    this.rain.visible = !snow && n > 0;
    this.snow.visible = snow && n > 0;
    if (n > 0) {
      const pos = (snow ? this.snow : this.rain).geometry.attributes.position.array;
      const fall = snow ? 1.6 : 19, drift = snow ? 0.5 : 2.2;
      for (let i = 0; i < n; i++) {
        this.y[i] -= fall * this.v[i] * dt;
        this.x[i] += (snow ? Math.sin(t * 0.9 + this.ph[i]) * drift : drift) * dt;
        // keep the drops in a box that follows the camera
        if (this.x[i] < this.cx - BOX_X) this.x[i] += BOX_X * 2; else if (this.x[i] > this.cx + BOX_X) this.x[i] -= BOX_X * 2;
        if (this.z[i] < this.cz - BOX_Z) this.z[i] += BOX_Z * 2; else if (this.z[i] > this.cz + BOX_Z) this.z[i] -= BOX_Z * 2;
        if (this.y[i] < Math.max(0, heightAt(this.x[i], this.z[i]))) this.spawn(i);
        if (snow) { pos[i * 3] = this.x[i]; pos[i * 3 + 1] = this.y[i]; pos[i * 3 + 2] = this.z[i]; }
        else {
          const o = i * 6;
          pos[o] = this.x[i]; pos[o + 1] = this.y[i]; pos[o + 2] = this.z[i];
          pos[o + 3] = this.x[i] - 0.1; pos[o + 4] = this.y[i] + 0.75; pos[o + 5] = this.z[i];
        }
      }
      const g = (snow ? this.snow : this.rain).geometry;
      g.attributes.position.needsUpdate = true;
      g.setDrawRange(0, snow ? n : n * 2);
    }
    // thunderstorm: now and then a bolt somewhere near the camera
    if (w.storm) {
      this.nextBolt -= dt;
      if (this.nextBolt <= 0) {
        this.nextBolt = 5 + Math.random() * 9;
        const bx = rig.tx + (Math.random() * 2 - 1) * 26, bz = rig.tz + (Math.random() * 2 - 1) * 20;
        this.strike(bx, bz, Math.max(0, heightAt(bx, bz)));
        onThunder && onThunder(bx, bz);
      }
    } else this.nextBolt = Math.max(this.nextBolt, 2);
  }
  strike(x, z, ground) {
    this.flash = 1;
    const p = this.bolt.geometry.attributes.position.array;
    const rx = this.right ? this.right.x : 1, rz = this.right ? this.right.z : 0;
    let px = x + (Math.random() - 0.5) * 4, pz = z + (Math.random() - 0.5) * 4, py = 30;
    for (let i = 0; i < SEG; i++) {
      const ny = 30 - ((i + 1) / SEG) * (30 - ground);
      const nx = i === SEG - 1 ? x : px + (Math.random() - 0.5) * 2.6, nz = i === SEG - 1 ? z : pz + (Math.random() - 0.5) * 2.6;
      // thicker high up, thin where it hits
      const w0 = 0.2 * (1 - (i / SEG) * 0.6), w1 = 0.2 * (1 - ((i + 1) / SEG) * 0.6);
      p.set([px - rx * w0, py, pz - rz * w0, px + rx * w0, py, pz + rz * w0, nx + rx * w1, ny, nz + rz * w1,
        px - rx * w0, py, pz - rz * w0, nx + rx * w1, ny, nz + rz * w1, nx - rx * w1, ny, nz - rz * w1], i * 18);
      px = nx; py = ny; pz = nz;
    }
    this.bolt.geometry.attributes.position.needsUpdate = true;
    this.bolt.visible = true;
    this.bolt.material.opacity = 1;
    this.boltT = 0.25;
  }
}
