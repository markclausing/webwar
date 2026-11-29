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
};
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
export function makeEntityMaterial({ sway = false, glow = false, transparent = false } = {}) {
  const m = glow
    ? new THREE.MeshBasicMaterial({ vertexColors: true })
    : new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toonGradient() });
  if (transparent) { m.transparent = true; m.opacity = 0.5; m.depthWrite = false; }
  m.onBeforeCompile = (shader) => {
    injectFow(shader);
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
      shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          float swPh = instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.23;
        #else
          float swPh = 0.0;
        #endif
        float swA = max(0.0, position.y - 0.5) * 0.04;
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
  m.customProgramCacheKey = () => `ent-${sway}-${glow}-${transparent}`;
  return m;
}

export function makeTerrainMaterial(detailTex) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, map: detailTex });
  m.onBeforeCompile = (shader) => injectFow(shader);
  m.customProgramCacheKey = () => 'terrain';
  return m;
}

export function makeWaterMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: shared.uTime, uFowTex: shared.uFowTex, uFowOn: shared.uFowOn, uFowSize: shared.uFowSize,
      uShallow: { value: new THREE.Vector3(0.36, 0.78, 0.86) },
      uDeep: { value: new THREE.Vector3(0.11, 0.42, 0.70) },
      uFoam: { value: new THREE.Vector3(0.93, 0.98, 1.0) },
      uLight: { value: new THREE.Vector3(1, 1, 1) },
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
      uniform float uTime, uFowOn, uFowSize;
      uniform sampler2D uFowTex;
      uniform vec3 uShallow, uDeep, uFoam, uLight;
      varying float vDepth; varying vec2 vW;
      float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
      void main(){
        float d = clamp(vDepth / 1.4, 0.0, 1.0);
        vec3 col = mix(uShallow, uDeep, smoothstep(0.0, 1.0, d));
        float n = vn(vW * 0.9 + vec2(uTime * 0.22, uTime * 0.15)) * 0.5 + vn(vW * 1.9 - vec2(uTime * 0.27, -uTime * 0.19)) * 0.5;
        col += smoothstep(0.6, 0.72, n) * 0.13 * (0.4 + d);
        float sp = vn(vW * 4.0 + uTime * 0.6);
        col += smoothstep(0.93, 0.99, sp) * 0.35;
        float foam = smoothstep(0.22, 0.02, vDepth + (n - 0.5) * 0.18);
        col = mix(col, uFoam, foam * 0.9);
        col *= uLight;
        float fw = texture2D(uFowTex, vW / uFowSize).r;
        col *= mix(1.0, fw, uFowOn);
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
}
