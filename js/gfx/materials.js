// 劇画調のトゥーン材質と輪郭線。
import * as THREE from "three";

const ramp = new THREE.DataTexture(new Uint8Array([112, 156, 218, 255]), 4, 1, THREE.RedFormat);
ramp.minFilter = ramp.magFilter = THREE.NearestFilter;
ramp.needsUpdate = true;

export const LIGHT_DIR = new THREE.Vector3(-0.5, 0.75, 0.62).normalize();

// shared: { uFlash:{value}, uFlashColor:{value}, uRim:{value} } をキャラごとに共有する
export function toon(shared, opts = {}) {
  const { spec = 0, hatch = 1, cloth = 0, ...rest } = opts;
  const m = new THREE.MeshToonMaterial({ gradientMap: ramp, ...rest });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared, { uSpec: { value: spec }, uHatch: { value: hatch }, uCloth: { value: cloth }, uKey: { value: LIGHT_DIR } });
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>
        uniform float uFlash, uSpec, uHatch, uCloth, uAlt; uniform vec3 uFlashColor, uRim, uKey;`)
      .replace("#include <map_fragment>", `#include <map_fragment>
        // 同キャラ対戦の色ちがい(白と肌色は変えない)
        if (uCloth * uAlt > .5 && min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b)) < .3) diffuseColor.rgb = diffuseColor.brg;`)
      .replace("#include <opaque_fragment>", `
        vec3 V = normalize(vViewPosition);
        vec3 L = normalize((viewMatrix * vec4(uKey, 0.)).xyz);
        float ndl = dot(normal, L);
        float edge = 1. - saturate(dot(V, normal));
        // 夕日の縁光
        float rimMask = smoothstep(.58, .64, edge) * smoothstep(-.35, .5, normal.x * .7 + normal.y * .6);
        outgoingLight += uRim * rimMask * (.25 + diffuseColor.rgb);
        // 影に入るペンの斜線
        float line = fract((gl_FragCoord.x + gl_FragCoord.y) * .16);
        float dark = 1. - smoothstep(-.42, -.18, ndl);
        outgoingLight *= 1. - uHatch * dark * step(line, .38) * .3;
        float hs = pow(saturate(dot(normal, normalize(L + V))), 38.);
        outgoingLight += uSpec * step(.42, hs) * vec3(1., .95, .85);
        outgoingLight = mix(outgoingLight, uFlashColor, uFlash);
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => "toon-ink";
  return m;
}

export function inkOutline(width = 0.0065, color = 0x150f1c) {
  const m = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace("#include <begin_vertex>", `vec3 transformed = position + normal * ${width.toFixed(5)};`);
  };
  m.customProgramCacheKey = () => "ink" + width;
  return m;
}

export function canvasTex(w, h, draw, repeat = false) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
