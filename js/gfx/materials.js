import * as THREE from '../../vendor/three.module.min.js';
import { MAP_SIZE } from '../config.js';

// Shared uniforms (fog of war texture + time) — referenced by every world material.
const fowData = new Uint8Array(MAP_SIZE * MAP_SIZE).fill(255);
const fowTex = new THREE.DataTexture(fowData, MAP_SIZE, MAP_SIZE, THREE.RedFormat);
fowTex.magFilter = THREE.LinearFilter;
fowTex.minFilter = THREE.LinearFilter;
fowTex.wrapS = fowTex.wrapT = THREE.ClampToEdgeWrapping;
fowTex.needsUpdate = true;

export const shared = {
  uFowTex: { value: fowTex },
  uFowOn: { value: 1 },
  uFowSize: { value: MAP_SIZE },
  uTime: { value: 0 },
  uWet: { value: 0 }, // rain: the ground darkens and puddles shine
};
// The look (#137): a colour grade per landscape, and a rim of sky light round units and buildings so they stand
// out from the grass. Only on Middel and Hoog, and only a few instructions per pixel: no extra pass, no extra
// shader programs. On Laag the shaders stay exactly as they were. uLookOn: the safety net turns it off (main.js).
let LOOK = false, CLOUDS = false;
// clouds: only on Hoog (a texture read per pixel is not free on a cheap phone; Middel gets only what is)
export const setLook = (on, clouds = false) => { LOOK = !!on; CLOUDS = LOOK && !!clouds; };
export const lookOn = () => LOOK;
shared.uGradeM = { value: new THREE.Matrix3() };     // tint and saturation in one (setGrade)
shared.uGradeC = { value: 1 };                        // contrast
shared.uRimCol = { value: new THREE.Color(0, 0, 0) };   // the rim's light (the sky's)
shared.uLookOn = { value: 1 };
// clouds drifting over the land (Hoog): their shadows (strength, and how far they have drifted); one look-up in a
// small noise texture per pixel. The wind in the grass: how far a tuft bends.
shared.uCloud = { value: new THREE.Vector3(0, 0, 0) };
shared.uCloudTex = { value: null };
shared.uGrassWind = { value: 0.14 };
// the safety net: everything of the look off at once (main.js)
export function lookOff() { shared.uLookOn.value = 0; shared.uGrassWind.value = 0; }
function cloudTexture() {
  // a tiling noise of 64×64: a few octaves of smooth value noise, wrapping round at the edges
  const N = 64, data = new Uint8Array(N * N), rnd = [];
  let a = 1234567;
  for (let i = 0; i < 4096; i++) { a = (a * 1103515245 + 12345) >>> 0; rnd.push((a >>> 8) / 16777216); }
  const at = (x, z, f) => rnd[(((z % f) + f) % f) * 64 + (((x % f) + f) % f)];
  const noise = (x, z, f) => {
    const X = (x / N) * f, Z = (z / N) * f, i = Math.floor(X), j = Math.floor(Z), u = X - i, v = Z - j;
    const s = (t) => t * t * (3 - 2 * t), su = s(u), sv = s(v);
    return (at(i, j, f) * (1 - su) + at(i + 1, j, f) * su) * (1 - sv) + (at(i, j + 1, f) * (1 - su) + at(i + 1, j + 1, f) * su) * sv;
  };
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) data[z * N + x] = Math.round((noise(x, z, 4) * 0.55 + noise(x, z, 8) * 0.3 + noise(x, z, 16) * 0.15) * 255);
  const t = new THREE.DataTexture(data, N, N, THREE.RedFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}
const CLOUD_PARS = `uniform sampler2D uCloudTex; uniform vec3 uCloud;
  float cloudK(vec2 w) { return 1.0 - uCloud.x * uLookOn * smoothstep(0.42, 0.68, texture2D(uCloudTex, w * 0.011 + uCloud.yz).r); }`;
// the grade: one 3×3 matrix (tint and saturation), then contrast round mid grey on the brightness alone (one pow)
const GRADE_PARS = `uniform mat3 uGradeM; uniform float uGradeC; uniform float uLookOn;
  vec3 gradeCol(vec3 c) {
    vec3 g = max(uGradeM * c, 0.0);
    g *= pow(max(dot(g, vec3(0.2126, 0.7152, 0.0722)), 1e-4) / 0.18, uGradeC - 1.0);
    return mix(c, g, uLookOn);
  }`;
const LR = 0.2126, LG = 0.7152, LB = 0.0722;
export function setGrade(tint, sat, con) {
  const [r, g, b] = tint, s = sat, u = 1 - sat;
  shared.uGradeM.value.set(
    r * (s + u * LR), r * u * LG, r * u * LB,
    g * u * LR, g * (s + u * LG), g * u * LB,
    b * u * LR, b * u * LG, b * (s + u * LB));
  shared.uGradeC.value = con;
}
// The tone mapping of the look: the shoulder of Khronos' "PBR Neutral" without its toe. Below 0.8 every colour stays
// exactly as it was (the toe would darken and saturate the grass); only the brightest light folds softly in,
// instead of burning white. (three.js: CustomToneMapping, set in main.js)
export function useLookToneMapping() {
  THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', `vec3 CustomToneMapping( vec3 color ) {
    color *= toneMappingExposure;
    float peak = max( color.r, max( color.g, color.b ) );
    if ( peak < 0.8 ) return color;
    float newPeak = 1.0 - 0.04 / ( peak - 0.6 );
    color *= newPeak / peak;
    float g = 1.0 - 1.0 / ( 0.15 * ( peak - newPeak ) + 1.0 );
    return mix( color, vec3( newPeak ), g );
  }`);
}
// (the same grade on the CPU, for the sky and the fog)
export function gradeColor(c) {
  if (!LOOK || !shared.uLookOn.value) return c;
  c.applyMatrix3(shared.uGradeM.value);
  const r = Math.max(0, c.r), g = Math.max(0, c.g), b = Math.max(0, c.b);
  const k = Math.pow(Math.max(1e-4, LR * r + LG * g + LB * b) / 0.18, shared.uGradeC.value - 1);
  return c.setRGB(r * k, g * k, b * k);
}
function injectLook(shader, rim) {
  Object.assign(shader.uniforms, { uGradeM: shared.uGradeM, uGradeC: shared.uGradeC, uLookOn: shared.uLookOn });
  if (CLOUDS) {
    if (!shared.uCloudTex.value) shared.uCloudTex.value = cloudTexture();
    Object.assign(shader.uniforms, { uCloudTex: shared.uCloudTex, uCloud: shared.uCloud });
  }
  if (rim) Object.assign(shader.uniforms, { uRimCol: shared.uRimCol, uRim: rim });
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\n${GRADE_PARS}\n${CLOUDS ? CLOUD_PARS : ''}${rim ? '\nuniform vec3 uRimCol; uniform float uRim;' : ''}`)
    .replace('#include <opaque_fragment>', `${rim ? `
      float rimK = 1.0 - saturate(dot(normal, normalize(vViewPosition)));
      outgoingLight += uRimCol * (uRim * uLookOn * rimK * rimK * rimK);` : ''}
      outgoingLight = gradeCol(outgoingLight)${CLOUDS ? ` * cloudK(vFowUv * ${MAP_SIZE}.0)` : ''};
      #include <opaque_fragment>`);
}
export const fowTexture = fowTex;
export const fowBytes = fowData;

let grad = null;
export function toonGradient() {
  if (grad) return grad;
  const data = new Uint8Array([95, 150, 205, 240, 255]);
  grad = new THREE.DataTexture(data, data.length, 1, THREE.RedFormat);
  grad.minFilter = grad.magFilter = THREE.NearestFilter;
  grad.needsUpdate = true;
  return grad;
}

function injectFow(shader) {
  shader.uniforms.uFowTex = shared.uFowTex;
  shader.uniforms.uFowOn = shared.uFowOn;
  shader.uniforms.uFowSize = shared.uFowSize;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec2 vFowUv;\nuniform float uFowSize;')
    .replace('#include <project_vertex>', `#include <project_vertex>
      vec4 fowW = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        fowW = instanceMatrix * fowW;
      #endif
      fowW = modelMatrix * fowW;
      vFowUv = fowW.xz / uFowSize;`);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec2 vFowUv;\nuniform sampler2D uFowTex;\nuniform float uFowOn;')
    .replace('#include <dithering_fragment>', `#include <dithering_fragment>
      float fowV = texture2D(uFowTex, vFowUv).r;
      gl_FragColor.rgb *= mix(1.0, fowV, uFowOn);`);
}

// Material for instanced models: vertex colours, team-colour mask, hit flash, fog of war, optional wind sway.
// rim: how strongly the rim of sky light shows (units and buildings; not trees and stones)
// sway: trees in the wind (bending above half a unit up); 'grass': low tufts and flowers (from the ground up, and
// only with the look)
export function makeEntityMaterial({ sway = false, glow = false, transparent = false, rim = 0 } = {}) {
  const m = glow
    ? new THREE.MeshBasicMaterial({ vertexColors: true })
    : new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toonGradient() });
  if (transparent) { m.transparent = true; m.opacity = 0.5; m.depthWrite = false; }
  const look = LOOK && !glow, rimU = { value: rim };
  m.userData.rim = rimU;
  const swayU = sway === 'grass' ? { base: { value: 0 }, amp: shared.uGrassWind } : { base: { value: 0.5 }, amp: { value: 0.04 } };
  m.onBeforeCompile = (shader) => {
    injectFow(shader);
    if (look) injectLook(shader, rimU);
    shader.uniforms.uTime = shared.uTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float teamMask;\nattribute float iFlash;\nattribute float metalMask;\nattribute vec2 iUp;\nvarying float vFlash;\nvarying float vMetal;\nvarying vec2 vUp;\nuniform float uTime;')
      .replace('#include <color_vertex>', `
        vColor = vec4(1.0);
        vColor.rgb = color.rgb;
        #ifdef USE_INSTANCING_COLOR
          vColor.rgb = mix(color.rgb, color.rgb * instanceColor.rgb, teamMask);
        #endif
        vFlash = iFlash;
        vMetal = metalMask;
        vUp = iUp;`);
    if (sway) {
      shader.uniforms.uSwayBase = swayU.base; shader.uniforms.uSwayAmp = swayU.amp;
      shader.vertexShader = shader.vertexShader.replace('uniform float uTime;', 'uniform float uTime;\nuniform float uSwayBase, uSwayAmp;').replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          float swPh = instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.23;
        #else
          float swPh = 0.0;
        #endif
        float swA = max(0.0, position.y - uSwayBase) * uSwayAmp;
        transformed.x += sin(uTime * 1.3 + swPh) * swA;
        transformed.z += cos(uTime * 1.05 + swPh * 1.3) * swA * 0.6;`);
    }
    // smithing upgrades on metal parts: armour levels turn it golden, weapon levels add a moving glint
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vFlash;\nvarying float vMetal;\nvarying vec2 vUp;\nuniform float uTime;')
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>
        if (vMetal > 0.5 && (vUp.x + vUp.y) > 0.0) {
          gl_FragColor.rgb = mix(gl_FragColor.rgb, gl_FragColor.rgb * vec3(1.22, 1.06, 0.62), vUp.y * 0.13);
          float gl = pow(max(0.0, sin((vFowUv.x + vFowUv.y) * 260.0 - uTime * 3.0)), 12.0);
          gl_FragColor.rgb += vec3(0.9, 0.95, 1.0) * vUp.x * (0.02 + 0.16 * gl);
        }
        gl_FragColor.rgb += vec3(vFlash);`);
  };
  m.customProgramCacheKey = () => `ent-${!!sway}-${glow}-${transparent}-${look}`; // (trees and grass: one program)
  return m;
}

export function makeTerrainMaterial(detailTex) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, map: detailTex });
  const look = LOOK;
  m.onBeforeCompile = (shader) => {
    injectFow(shader);
    if (look) injectLook(shader, null);
    // wet ground in the rain: a little darker, with puddles that catch the light of the sky
    shader.uniforms.uWet = shared.uWet;
    shader.fragmentShader = shader.fragmentShader
      .replace('uniform float uFowOn;', `uniform float uFowOn;\nuniform float uWet, uFowSize;
        float wh(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float wn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
          return mix(mix(wh(i), wh(i+vec2(1,0)), f.x), mix(wh(i+vec2(0,1)), wh(i+vec2(1,1)), f.x), f.y); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        if (uWet > 0.01) {
          vec2 wp = vFowUv * uFowSize;
          float pud = smoothstep(0.66, 0.74, wn(wp * 0.45) * 0.7 + wn(wp * 1.3) * 0.3) * uWet;
          diffuseColor.rgb *= 1.0 - 0.2 * uWet;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.5, 0.6), pud * 0.55);
        }`);
  };
  m.customProgramCacheKey = () => `terrain-${look}`;
  return m;
}

// the ley lines: additive, brightest in the middle of the vein, with pulses running towards the Nexus
export function makeLeyMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: shared.uTime, uFowTex: shared.uFowTex, uFowOn: shared.uFowOn, uFowSize: shared.uFowSize },
    vertexShader: `
      attribute vec2 along;
      varying vec2 vA; varying vec2 vW;
      void main(){
        vA = along;
        vec4 w = modelMatrix * vec4(position, 1.0);
        vW = w.xz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `
      uniform float uTime, uFowOn, uFowSize;
      uniform sampler2D uFowTex;
      varying vec2 vA; varying vec2 vW;
      void main(){
        float core = 1.0 - abs(vA.y);
        float pulse = 0.55 + 0.45 * sin(vA.x * 0.9 - uTime * 2.2);
        vec3 col = mix(vec3(0.45, 0.3, 1.0), vec3(0.4, 0.95, 1.0), core) * (0.35 + 0.65 * core * core) * (0.5 + 0.5 * pulse);
        float fw = texture2D(uFowTex, vW / uFowSize).r;
        col *= mix(1.0, fw, uFowOn);
        gl_FragColor = vec4(col, 1.0);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
}

// pal: the landscape's water colours; ice = 1 freezes the surface (no waves, cracks instead of foam)
export function makeWaterMaterial(pal = { shallow: [0.36, 0.78, 0.86], deep: [0.11, 0.42, 0.70], foam: [0.93, 0.98, 1.0], ice: 0 }) {
  const look = LOOK;
  if (CLOUDS && !shared.uCloudTex.value) shared.uCloudTex.value = cloudTexture();
  return new THREE.ShaderMaterial({
    defines: look ? (CLOUDS ? { LOOK: 1, CLOUDS: 1 } : { LOOK: 1 }) : {},
    uniforms: {
      uTime: shared.uTime, uFowTex: shared.uFowTex, uFowOn: shared.uFowOn, uFowSize: shared.uFowSize,
      uGradeM: shared.uGradeM, uGradeC: shared.uGradeC, uLookOn: shared.uLookOn, uCloudTex: shared.uCloudTex, uCloud: shared.uCloud,
      uShallow: { value: new THREE.Vector3(...pal.shallow) },
      uDeep: { value: new THREE.Vector3(...pal.deep) },
      uFoam: { value: new THREE.Vector3(...pal.foam) },
      uLight: { value: new THREE.Vector3(1, 1, 1) },
      uIce: { value: pal.ice || 0 },
      uLava: { value: pal.lava || 0 },
    },
    vertexShader: `
      attribute float depth;
      varying float vDepth; varying vec2 vW;
      void main(){
        vDepth = depth;
        vec4 w = modelMatrix * vec4(position, 1.0);
        vW = w.xz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `
      uniform float uTime, uFowOn, uFowSize, uIce, uLava;
      uniform sampler2D uFowTex;
      uniform vec3 uShallow, uDeep, uFoam, uLight;
      varying float vDepth; varying vec2 vW;
      #ifdef LOOK
      ${GRADE_PARS}
      #endif
      #ifdef CLOUDS
      ${CLOUD_PARS}
      #endif
      float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
      // distance to the nearest edge between random cells: thin lines that look like cracks in ice
      float cracks(vec2 p){ vec2 i = floor(p), f = fract(p); float d1 = 9.0, d2 = 9.0;
        for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y)); vec2 o = vec2(h21(i + g), h21(i + g + 17.3));
          float d = length(g + o - f); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
        return d2 - d1; }
      void main(){
        float d = clamp(vDepth / 1.4, 0.0, 1.0);
        vec3 col = mix(uShallow, uDeep, smoothstep(0.0, 1.0, d));
        float t = uTime * (1.0 - uIce);
        float n = vn(vW * 0.9 + vec2(t * 0.22, t * 0.15)) * 0.5 + vn(vW * 1.9 - vec2(t * 0.27, -t * 0.19)) * 0.5;
        col += smoothstep(0.6, 0.72, n) * 0.13 * (0.4 + d);
        float sp = vn(vW * 4.0 + t * 0.6);
        col += smoothstep(0.93, 0.99, sp) * 0.35 * (1.0 - uIce);
        float foam = smoothstep(0.22, 0.02, vDepth + (n - 0.5) * 0.18);
        #ifdef LOOK
        // the look (#137): lines of foam that roll in towards the shore and fade as they come
        float band = smoothstep(0.82, 1.0, sin(vDepth * 11.0 + t * 1.7 + n * 2.5)) * smoothstep(0.6, 0.12, vDepth) * (1.0 - uIce) * (1.0 - uLava);
        foam = max(foam, band * 0.6 * uLookOn);
        #endif
        col = mix(col, uFoam, foam * 0.9);
        if (uIce > 0.5) {
          float c = smoothstep(0.06, 0.0, cracks(vW * 0.7)) * 0.5 + smoothstep(0.04, 0.0, cracks(vW * 1.9 + 3.1)) * 0.3;
          col = mix(col, vec3(1.0), c * (0.35 + 0.65 * d));
          col += (vn(vW * 0.35) - 0.5) * 0.08 + smoothstep(0.75, 0.95, vn(vW * 0.6 + 7.0)) * 0.12;
        }
        if (uLava > 0.5) {
          // lava (the Askam): a dark crust that drifts slowly, glowing in its cracks and at its edges; it gives its
          // own light, so the night does not dim it
          float c = cracks(vW * 0.45 + vec2(uTime * 0.03, uTime * 0.02));
          float crust = smoothstep(0.06, 0.3, c) * smoothstep(0.4, 0.62, n);       // dark plates in some of the cells
          vec3 hot = mix(uShallow, uDeep, 0.25 + 0.6 * smoothstep(0.0, 1.0, d));    // bright at the edge, red further in
          col = mix(hot, uDeep * 0.28, crust * 0.85) + uFoam * foam * 0.45;
          col *= 0.92 + 0.08 * sin(uTime * 1.4 + vW.x * 0.35 + vW.y * 0.2);
        } else col *= uLight;
        #ifdef LOOK
        col = gradeCol(col);
        #ifdef CLOUDS
        col *= mix(1.0, cloudK(vW), 1.0 - uLava);
        #endif
        #endif
        float fw = texture2D(uFowTex, vW / uFowSize).r;
        col *= mix(1.0, fw, uFowOn);
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
}
