// Renders 3D portraits of every unit/building into data-URL icons (same look as in game).
import * as THREE from '../../vendor/three.module.min.js';
import { MODEL_FACTORIES } from './models.js';
import { makeEntityMaterial, shared } from './materials.js';
import { PLAYER_COLORS, TYPE_LIST, UNITS } from '../config.js';

// (and the landmarks of the campaign, which are no unit or building of any folk: #61)
const TYPES = [...TYPE_LIST, 'motherstump', 'axepile', 'mirrorstone', 'moonring', 'pier', 'lighthouseruin', 'splinter', 'spiritlantern', 'irongate', 'oldshaft', 'brazier', 'campDragon', 'valebanner', 'dragonEgg', 'citadel', 'exsibrand', 'teapot', 'otto', 'valeward', 'valecrown', 'emberheart', 'pactstone'];

export function makeIcons(renderer, pid = 0) {
  const S = 128;
  const rt = new THREE.WebGLRenderTarget(S, S, { samples: 4 });
  rt.texture.colorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xe6f2ff, 0x6a5a40, 1.6));
  const sun = new THREE.DirectionalLight(0xfff0d8, 2.6);
  sun.position.set(-1, 2, 2);
  scene.add(sun);
  const cam = new THREE.PerspectiveCamera(28, 1, 0.1, 100);
  const mat = makeEntityMaterial();
  const team = new THREE.Color(PLAYER_COLORS[pid] ?? PLAYER_COLORS[0]);
  const neutral = new THREE.Color(PLAYER_COLORS[2]);
  const buf = new Uint8Array(S * S * 4);
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const g2 = cv.getContext('2d');
  const img = g2.createImageData(S, S);
  const out = {};
  const prevFow = shared.uFowOn.value;
  shared.uFowOn.value = 0;
  const prevClear = renderer.getClearColor(new THREE.Color());
  const prevAlpha = renderer.getClearAlpha();
  const prevShadow = renderer.shadowMap.enabled;
  renderer.setClearColor(0x000000, 0);

  for (const type of TYPES) {
    const def = MODEL_FACTORIES[type]();
    const group = new THREE.Group();
    const box = new THREE.Box3();
    const isCreep = !!(UNITS[type] && UNITS[type].creep);
    for (const k in def.ch) {
      if (k === 'carryGold' || k === 'carryWood') continue;
      const geo = def.ch[k].geo;
      geo.setAttribute('iFlash', new THREE.InstancedBufferAttribute(new Float32Array(1), 1));
      const m = new THREE.InstancedMesh(geo, mat, 1);
      m.setMatrixAt(0, new THREE.Matrix4().makeScale(def.scale, def.scale, def.scale));
      m.setColorAt(0, isCreep ? neutral : team);
      group.add(m);
      geo.computeBoundingBox();
      const bb = geo.boundingBox.clone();
      bb.min.multiplyScalar(def.scale); bb.max.multiplyScalar(def.scale);
      box.union(bb);
    }
    scene.add(group);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const isUnit = !!UNITS[type];
    // units: frame the upper body; buildings: whole model
    const look = isUnit ? new THREE.Vector3(center.x, box.max.y - size.y * 0.32, center.z) : center;
    const span = isUnit ? Math.max(size.y * 0.62, size.x * 0.9) : Math.max(size.x, size.y, size.z) * 0.92;
    const dist = span / (2 * Math.tan((cam.fov * Math.PI) / 360)) + (isUnit ? 0.3 : 0.6);
    const dir = new THREE.Vector3(0.55, 0.32, 1).normalize();
    cam.position.copy(look).addScaledVector(dir, dist);
    cam.lookAt(look);
    renderer.setRenderTarget(rt);
    renderer.clear();
    renderer.render(scene, cam);
    renderer.readRenderTargetPixels(rt, 0, 0, S, S, buf);
    renderer.setRenderTarget(null);
    for (let y = 0; y < S; y++) {
      const src = (S - 1 - y) * S * 4;
      img.data.set(buf.subarray(src, src + S * 4), y * S * 4);
    }
    g2.putImageData(img, 0, 0);
    out[type] = cv.toDataURL('image/png');
    scene.remove(group);
    for (const c of group.children) c.dispose();
    for (const k in def.ch) def.ch[k].geo.dispose();
  }
  shared.uFowOn.value = prevFow;
  renderer.setClearColor(prevClear, prevAlpha);
  renderer.shadowMap.enabled = prevShadow;
  rt.dispose();
  mat.dispose();
  return out;
}
