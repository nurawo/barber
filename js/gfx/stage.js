// 夕暮れの商店街。店名・看板はすべて架空。
import * as THREE from "three";
import { canvasTex, LIGHT_DIR } from "./materials.js";

const F = "'Dela Gothic One','Noto Sans CJK JP','Hiragino Kaku Gothic StdN',sans-serif";
const INK = "#1a1220";
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);

// 決まった並びの乱数(毎回同じ街並みにする)
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

function sky() {
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { t: { value: 0 } },
    vertexShader: "varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }",
    fragmentShader: `varying vec3 d; uniform float t;
      float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5); }
      float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      float fb(vec2 p){ return n(p)*.55+n(p*2.1)*.28+n(p*4.3)*.17; }
      void main(){ vec3 v=normalize(d); float y=v.y;
        vec3 c=mix(vec3(1.,.50,.16),vec3(.93,.20,.22),smoothstep(.02,.26,y));
        c=mix(c,vec3(.36,.10,.36),smoothstep(.2,.52,y)); c=mix(c,vec3(.07,.06,.22),smoothstep(.48,.95,y));
        vec3 sd=normalize(vec3(-.16,.2,-1.)); float a=acos(clamp(dot(v,sd),-1.,1.));
        c=mix(c,vec3(1.,.82,.42)*1.25,1.-smoothstep(.150,.153,a)); c+=vec3(1.,.42,.1)*exp(-a*4.5)*.5;
        // 版画のように段で塗り分けた雲
        vec2 q=vec2(atan(v.x,-v.z)*3.2+t*.006,y*13.); float k=fb(q*vec2(1.,1.)+fb(q*.6)*1.6);
        float band=smoothstep(.03,.1,y)*(1.-smoothstep(.4,.62,y));
        c=mix(c,vec3(.42,.09,.25),step(.56,k)*band*.8); c=mix(c,vec3(1.,.62,.32),step(.56,k)*(1.-step(.595,k))*band*.9);
        c=mix(c,vec3(.24,.06,.22),step(.68,k)*band*.75);
        gl_FragColor=vec4(pow(c,vec3(1.6)),1.); }` });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(60, 32, 24), m);
  mesh.userData.tick = (t) => { m.uniforms.t.value = t; };
  return mesh;
}

function road() {
  return canvasTex(1024, 1024, (g, w, h) => {
    g.fillStyle = "#75636c"; g.fillRect(0, 0, w, h);
    // 石畳
    const rows = 16, rh = h / rows;
    for (let r = 0; r < rows; r++) for (let c = -1; c < 9; c++) {
      const bw = w / 8, x = c * bw + (r % 2 ? bw / 2 : 0), l = 38 + rnd() * 13;
      g.fillStyle = `hsl(${336 + rnd() * 24} ${9 + rnd() * 8}% ${l}%)`;
      g.fillRect(x + 3, r * rh + 3, bw - 6, rh - 6);
      g.fillStyle = "rgba(255,190,140,.13)"; g.fillRect(x + 3, r * rh + 3, bw - 6, 4);
      for (let k = 0; k < 5; k++) { g.fillStyle = `rgba(30,16,36,${rnd() * 0.18})`; g.fillRect(x + rnd() * bw, r * rh + rnd() * rh, 3 + rnd() * 16, 2 + rnd() * 3); }
    }
  }, true);
}

const wallTex = (base, kind) => canvasTex(512, 512, (g, w, h) => {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  if (kind === "tile") for (let y = 0; y < 16; y++) for (let x = 0; x < 9; x++) { g.fillStyle = `rgba(${rnd() > 0.5 ? "255,240,220" : "40,16,40"},${rnd() * 0.12})`; g.fillRect(x * 64 - (y % 2) * 32 + 2, y * 32 + 2, 60, 28); g.strokeStyle = "rgba(30,14,30,.3)"; g.lineWidth = 2; g.strokeRect(x * 64 - (y % 2) * 32, y * 32, 64, 32); }
  else if (kind === "wood") for (let x = 0; x < 16; x++) { g.fillStyle = `rgba(20,8,16,${0.05 + rnd() * 0.2})`; g.fillRect(x * 32, 0, 30, h); g.fillStyle = "rgba(20,8,16,.55)"; g.fillRect(x * 32 + 30, 0, 2, h); }
  else for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(40,16,40,${rnd() * 0.07})`; g.fillRect(rnd() * w, rnd() * h, 6 + rnd() * 60, 3 + rnd() * 26); }
  const s = g.createLinearGradient(0, h * 0.6, 0, h); s.addColorStop(0, "rgba(40,14,40,0)"); s.addColorStop(1, "rgba(40,14,40,.4)"); g.fillStyle = s; g.fillRect(0, 0, w, h);
});

function signTex(text, bg, fg, sub, vertical) {
  return canvasTex(vertical ? 160 : 1024, vertical ? 640 : 200, (g, w, h) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.strokeStyle = fg; g.lineWidth = 7; g.strokeRect(13, 13, w - 26, h - 26);
    g.fillStyle = fg; g.textAlign = "center"; g.textBaseline = "middle";
    if (vertical) { const n = [...text], s = Math.min(118, (h - 70) / n.length); g.font = `${s * 0.92}px ${F}`; n.forEach((c, i) => g.fillText(c, w / 2, h / 2 + (i - (n.length - 1) / 2) * s)); return; }
    const size = Math.min(122, 860 / [...text].length); g.font = `${size}px ${F}`; g.lineJoin = "round";
    g.strokeStyle = INK; g.lineWidth = 15; g.strokeText(text, w / 2, h * (sub ? 0.44 : 0.53)); g.fillText(text, w / 2, h * (sub ? 0.44 : 0.53));
    if (sub) { g.font = `28px ${F}`; g.fillText(sub, w / 2, h * 0.83); }
  });
}

// 灯りのついた店内を描いたガラス
function windowTex(kind) {
  return canvasTex(768, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, "#ffd68a"); gr.addColorStop(0.7, "#f2954f"); gr.addColorStop(1, "#a14a3c"); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = "rgba(70,20,40,.75)";
    if (kind === "barber") { // 椅子と鏡
      for (const x of [170, 420, 660]) { g.fillStyle = "#cfe8ee"; g.beginPath(); g.ellipse(x, 160, 62, 84, 0, 0, 7); g.fill(); g.lineWidth = 9; g.strokeStyle = "#7a2c2c"; g.stroke(); g.fillStyle = "#83263a"; g.fillRect(x - 46, 250, 92, 120); g.fillRect(x - 66, 348, 132, 38); g.fillRect(x - 12, 386, 24, 70); g.fillRect(x - 50, 452, 100, 14); g.fillRect(x - 24, 218, 48, 36); }
    } else if (kind === "yarn") {
      for (let r = 0; r < 4; r++) { g.fillStyle = "#6b2c33"; g.fillRect(0, 100 + r * 112, w, 13); for (let i = 0; i < 9; i++) { const x = 46 + i * 85, y = 62 + r * 112; g.fillStyle = ["#d8402e", "#1f7560", "#f3b43c", "#2b6fae", "#a12c4f", "#f7efdc"][(i * 5 + r * 3) % 6]; g.beginPath(); g.arc(x, y, 35, 0, 7); g.fill(); g.strokeStyle = "rgba(30,10,30,.45)"; g.lineWidth = 3; for (let k = 0; k < 3; k++) { g.beginPath(); g.ellipse(x, y, 35, 9 + k * 10, i + k * 0.9, 0, 7); g.stroke(); } } }
    } else if (kind === "cafe") {
      for (const x of [150, 390, 630]) { g.fillStyle = "#fff0b8"; g.beginPath(); g.moveTo(x - 48, 132); g.lineTo(x + 48, 132); g.lineTo(x + 18, 78); g.lineTo(x - 18, 78); g.fill(); g.fillStyle = "rgba(70,20,40,.8)"; g.fillRect(x - 2, 0, 4, 78); g.beginPath(); g.arc(x - 34, 300, 27, 0, 7); g.fill(); g.fillRect(x - 74, 330, 78, 180); g.fillRect(x + 20, 392, 90, 12); g.fillRect(x + 60, 404, 9, 110); }
    } else for (let r = 0; r < 3; r++) for (let i = 0; i < 8; i++) { g.fillStyle = `hsl(${rnd() * 60} 60% ${30 + rnd() * 26}%)`; g.fillRect(20 + i * 94, 60 + r * 150, 72, 84); }
    g.strokeStyle = "#3b1c26"; g.lineWidth = 16; g.strokeRect(0, 0, w, h); g.lineWidth = 9; for (const x of [w / 3, (w * 2) / 3]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    g.fillStyle = "rgba(255,255,255,.16)"; g.beginPath(); g.moveTo(80, 0); g.lineTo(190, 0); g.lineTo(20, h); g.lineTo(-90, h); g.fill();
  });
}

export function buildStage() {
  seed = 7;
  const root = new THREE.Group(), ticks = [], lit = [];
  const L = (o) => new THREE.MeshLambertMaterial(o);
  const add = (geo, mat, x, y, z, parent = root, cast = false) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true; parent.add(m); return m; };
  const glow = (map, k = 0.95) => { const m = new THREE.MeshBasicMaterial({ map, color: new THREE.Color(k, k, k) }); lit.push(m); return m; };
  const ink = L({ color: INK }), wood = L({ color: "#5a2f30" }), iron = L({ color: "#38324a" });

  const sk = sky(); root.add(sk); ticks.push(sk.userData.tick);
  // 地面
  const rt = road(); rt.repeat.set(7, 3.5);
  const ground = add(new THREE.PlaneGeometry(56, 28), new THREE.MeshStandardMaterial({ map: rt, roughness: 0.58, metalness: 0.05 }), 0, 0, 4);
  ground.rotation.x = -Math.PI / 2;
  add(box(56, 0.14, 2.2), L({ color: "#a48078" }), 0, 0.07, -4.2);
  add(box(56, 0.16, 0.14), L({ color: "#d6a98e" }), 0, 0.075, -3.06);

  // ---- 店舗 ----
  const shop = ({ x, w, h = 6.6, wall, kind, name, sub, sign, fg = "#fff3d8", awn, win, z = -5.3, tile = "tile" }) => {
    const g = new THREE.Group(); g.position.set(x, 0, z); root.add(g);
    add(box(w - 0.12, h, 5), L({ map: wallTex(wall, tile) }), 0, h / 2, -2.5, g);
    add(box(w + 0.1, 0.22, 5.3), wood, 0, h + 0.1, -2.5, g);
    for (let i = 0; i < 9; i++) add(new THREE.CylinderGeometry(0.1, 0.1, 0.5, 8).rotateX(Math.PI / 2), ink, -w / 2 + (i + 0.5) * (w / 9), h + 0.24, 0.12, g);
    // 1階
    add(box(w - 0.5, 2.55, 0.08), glow(windowTex(win), 0.98), 0, 1.5, 0.05, g);
    for (const s of [-1, 1]) add(box(0.2, 2.9, 0.26), wood, s * (w / 2 - 0.2), 1.45, 0.08, g);
    add(box(w - 0.3, 0.35, 0.2), wood, 0, 0.3, 0.1, g);
    // 看板
    add(box(w - 0.18, 0.86, 0.2), ink, 0, 3.72, 0.2, g); add(new THREE.PlaneGeometry(w - 0.32, 0.74), glow(signTex(name, sign, fg, sub), 0.92), 0, 3.72, 0.31, g);
    // 日よけ
    const at = canvasTex(512, 128, (c, W, H) => { for (let i = 0; i < 16; i++) { c.fillStyle = i % 2 ? awn : "#fff3dc"; c.fillRect(i * 32, 0, 33, H); } c.fillStyle = "rgba(40,10,40,.2)"; c.fillRect(0, H - 26, W, 26); });
    const am = L({ map: at, side: THREE.DoubleSide }), a = add(new THREE.PlaneGeometry(w - 0.1, 1.25), am, 0, 3.0, 0.68, g, true); a.rotation.x = -1.15;
    const fr = add(new THREE.PlaneGeometry(w - 0.1, 0.22), am, 0, 2.64, 1.25, g); ticks.push((t) => { fr.rotation.x = Math.sin(t * 1.7 + x) * 0.14; });
    // 2階の窓
    const n = Math.max(2, Math.round(w / 1.9));
    for (let i = 0; i < n; i++) {
      const wx = (i - (n - 1) / 2) * (w / n), on = rnd() > 0.35;
      add(box(1.16, 1.36, 0.12), wood, wx, 5.2, 0.04, g);
      add(box(1.0, 1.2, 0.06), on ? new THREE.MeshBasicMaterial({ color: "#ffc070" }) : L({ color: "#44506f" }), wx, 5.2, 0.1, g);
      add(box(0.05, 1.2, 0.04), wood, wx, 5.2, 0.15, g); add(box(1.0, 0.05, 0.04), wood, wx, 5.3, 0.15, g);
      add(box(1.3, 0.07, 0.42), wood, wx, 4.52, 0.26, g);
      if (rnd() > 0.4) for (let k = 0; k < 3; k++) { add(new THREE.CylinderGeometry(0.1, 0.07, 0.17, 8), L({ color: "#b4553a" }), wx - 0.34 + k * 0.34, 4.65, 0.28, g); add(new THREE.IcosahedronGeometry(0.15, 0), L({ color: ["#3b7a4c", "#4f8f4a", "#d8566a"][k], flatShading: true }), wx - 0.34 + k * 0.34, 4.82, 0.28, g); }
    }
    return g;
  };
  const barber = shop({ x: 1.6, w: 6.2, h: 6.9, wall: "#e9c79c", name: "バーバー馬場", sub: "顔そり・襟足・人生相談", sign: "#c23425", awn: "#2b6fae", win: "barber" });
  shop({ x: 7.45, w: 5.2, h: 6.3, wall: "#8fae9d", name: "ときの毛糸店", sub: "編みかけ、お預かりします", sign: "#17604f", awn: "#a12c4f", win: "yarn" });
  shop({ x: 13.1, w: 5.6, h: 7.2, wall: "#c98d7c", name: "喫茶 ひぐれ", sign: "#53304f", awn: "#53304f", win: "cafe", tile: "plain" });
  shop({ x: -7.1, w: 5.4, h: 6.5, wall: "#b98568", name: "青果 まるはち", sub: "本日、大根が主役", sign: "#d9801f", fg: "#fff7e0", awn: "#3f8a4a", win: "goods", tile: "wood" });
  shop({ x: -12.7, w: 5.4, h: 7.1, wall: "#8d93b8", name: "金物 てつや", sign: "#2d3d68", awn: "#d9801f", win: "goods", tile: "plain" });

  // 路地の奥: 夕日を背にした屋根の影
  for (let i = 0; i < 26; i++) {
    const w = 2 + rnd() * 3.4, h = 3.5 + rnd() * 5.5, m = new THREE.MeshBasicMaterial({ color: new THREE.Color().setHSL(0.93 + rnd() * 0.04, 0.42, 0.11 + rnd() * 0.07) });
    const x = -32 + i * 2.6, z = -17 - rnd() * 8; add(box(w, h, 2), m, x, h / 2, z);
    const r = add(new THREE.CylinderGeometry(0.01, w * 0.62, 1.2, 4).rotateY(Math.PI / 4), m, x, h + 0.55, z); r.scale.z = 0.6;
  }
  const smoke = new THREE.MeshBasicMaterial({ color: "#5c1c33" });
  add(new THREE.CylinderGeometry(0.5, 0.72, 13, 12), smoke, -4.6, 6.5, -20);
  const yu = add(new THREE.PlaneGeometry(1.5, 1.5), new THREE.MeshBasicMaterial({ transparent: true, map: canvasTex(128, 128, (g) => { g.fillStyle = "#ffcf8a"; g.font = `96px ${F}`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("湯", 64, 68); }) }), -4.6, 10.3, -19.2); yu.renderOrder = 1;

  // サインポール
  const pt = canvasTex(128, 256, (g, w, h) => { g.fillStyle = "#fff8ea"; g.fillRect(0, 0, w, h); [["#d8402e", 0], ["#2b6fae", 128]].forEach(([c, o]) => { g.fillStyle = c; for (let k = -2; k < 3; k++) { g.beginPath(); const y = o + k * 256; g.moveTo(0, y); g.lineTo(w, y + 256); g.lineTo(w, y + 316); g.lineTo(0, y + 60); g.fill(); } }); }, true);
  pt.repeat.set(1, 1.6);
  const pole = (x, y, z, s) => {
    const g = new THREE.Group(); g.position.set(x, y, z); g.scale.setScalar(s); root.add(g);
    add(new THREE.CylinderGeometry(0.2, 0.2, 1.5, 20), glow(pt, 1.0), 0, 0, 0, g);
    for (const k of [-1, 1]) { add(new THREE.CylinderGeometry(0.27, 0.27, 0.18, 20), iron, 0, k * 0.82, 0, g, true); add(new THREE.SphereGeometry(0.21, 16, 10), k > 0 ? new THREE.MeshBasicMaterial({ color: "#ffd98c" }) : iron, 0, k * 0.93, 0, g); }
  };
  pole(-1.72, 1.9, -4.75, 1.15); pole(4.72, 1.9, -4.75, 1.15);
  ticks.push((t) => { pt.offset.y = -t * 0.35; });

  // 縦看板・のぼり
  const vs = (text, bg, fg, x, y) => { add(box(0.8, 2.9, 0.16), ink, x, y, -4.5); add(new THREE.PlaneGeometry(0.7, 2.78), glow(signTex(text, bg, fg, null, true), 0.95), x, y, -4.41); };
  vs("調髪", "#fff3dc", "#c23425", -1.72, 5.0); vs("手編み", "#17604f", "#ffe3a4", 4.82, 5.05); vs("喫茶", "#53304f", "#ffd07e", 10.25, 5.3);
  const flags = [["大売出し", "#d8402e", -3.9], ["町内一番", "#2b6fae", 9.9], ["旬の味", "#3f8a4a", -9.9]];
  for (const [t, c, x] of flags) {
    add(new THREE.CylinderGeometry(0.025, 0.025, 3.3, 6), iron, x - 0.32, 1.65, -3.55);
    const g = new THREE.PlaneGeometry(0.62, 2.3, 4, 10), f = add(g, L({ map: signTex(t, c, "#fff6e0", null, true), side: THREE.DoubleSide }), x, 2.05, -3.55), p0 = g.attributes.position.array.slice();
    ticks.push((tm) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(tm * 3 + p0[i * 3] * 4 + p0[i * 3 + 1] * 1.6 + x) * 0.09 * (p0[i * 3] + 0.31) * 1.7); p.needsUpdate = true; });
  }

  // 八百屋の店先・自販機・鉢・自転車
  const cr = L({ color: "#a9713f" }), veg = [["#d9512c", 0.1], ["#f0ead6", 0.09], ["#5b9a45", 0.13], ["#e9a92f", 0.1]];
  for (let i = 0; i < 4; i++) {
    const b = add(box(0.95, 0.38, 0.7), cr, -8.9 + i * 1.12, 0.62, -3.95, root, true); b.rotation.x = 0.22; add(box(0.9, 0.42, 0.55), wood, -8.9 + i * 1.12, 0.25, -4.05);
    const im = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(veg[i][1], 1), L({ color: veg[i][0] }), 18), M = new THREE.Matrix4();
    for (let k = 0; k < 18; k++) { M.setPosition(-9.24 + i * 1.12 + (k % 6) * 0.137, 0.85 - ((k / 6) | 0) * 0.045 + rnd() * 0.05, -4.14 + ((k / 6) | 0) * 0.2); im.setMatrixAt(k, M); } root.add(im);
  }
  const vm = canvasTex(256, 448, (g, w, h) => { g.fillStyle = "#c23425"; g.fillRect(0, 0, w, h); g.fillStyle = "#fff6de"; g.fillRect(18, 60, w - 36, 220); for (let r = 0; r < 3; r++) for (let i = 0; i < 6; i++) { g.fillStyle = ["#2b6fae", "#d8402e", "#3f8a4a", "#f3b43c"][(i + r) % 4]; g.fillRect(30 + i * 34, 74 + r * 70, 22, 46); } g.fillStyle = "#fff6de"; g.font = `36px ${F}`; g.textAlign = "center"; g.fillText("のみもの", w / 2, 44); g.fillStyle = INK; g.fillRect(40, 345, w - 80, 58); });
  add(box(1.05, 1.95, 0.75), L({ color: "#93261c" }), 4.0, 1.1, -4.35, root, true); add(new THREE.PlaneGeometry(1.0, 1.88), glow(vm, 1.0), 4.0, 1.1, -3.97);
  for (const x of [-0.95, 5.5, 6.1, 9.2, -4.3]) { add(new THREE.CylinderGeometry(0.22, 0.16, 0.36, 10), L({ color: "#a84b34" }), x, 0.32, -3.7, root, true); for (let k = 0; k < 4; k++) add(new THREE.IcosahedronGeometry(0.2 + rnd() * 0.1, 0), L({ color: k % 2 ? "#3c7a4b" : "#5b9a45", flatShading: true }), x + (rnd() - 0.5) * 0.28, 0.62 + rnd() * 0.32, -3.7 + (rnd() - 0.5) * 0.2, root, true); }
  const bike = new THREE.Group(); bike.position.set(7.8, 0.14, -3.6); bike.rotation.y = 0.12; root.add(bike);
  const tube = (a, b, r = 0.022) => { const A = new THREE.Vector3(...a), D = new THREE.Vector3(...b).sub(A), m = add(new THREE.CylinderGeometry(r, r, D.length(), 6), L({ color: "#2b6fae" }), 0, 0, 0, bike); m.position.copy(A).addScaledVector(D, 0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), D.normalize()); };
  for (const x of [-0.55, 0.55]) { add(new THREE.TorusGeometry(0.33, 0.025, 6, 26), ink, x, 0.35, 0, bike, true); for (let k = 0; k < 5; k++) { const s = add(box(0.008, 0.64, 0.008), iron, x, 0.35, 0, bike); s.rotation.z = (k / 5) * Math.PI; } }
  tube([-0.55, 0.35, 0], [-0.1, 0.38, 0]); tube([-0.1, 0.38, 0], [0.4, 0.85, 0]); tube([-0.1, 0.38, 0], [-0.22, 0.95, 0]); tube([-0.2, 0.82, 0], [0.4, 0.85, 0]); tube([-0.55, 0.35, 0], [-0.2, 0.82, 0]); tube([0.55, 0.35, 0], [0.36, 1.05, 0]); tube([0.36, 1.05, -0.24], [0.36, 1.05, 0.24]); add(box(0.26, 0.06, 0.15), ink, -0.24, 0.98, 0, bike); add(box(0.32, 0.24, 0.34), cr, 0.62, 0.95, 0, bike);

  // 電柱と電線
  for (const x of [-4.55, 10.35]) { add(new THREE.CylinderGeometry(0.13, 0.17, 9.5, 10), L({ color: "#6a5668" }), x, 4.75, -3.35, root, true); for (const y of [8.2, 8.9]) add(box(2.0, 0.12, 0.12), iron, x, y, -3.35); add(new THREE.CylinderGeometry(0.28, 0.28, 0.75, 12), iron, x + 0.42, 7.3, -3.35); }
  const wm = new THREE.LineBasicMaterial({ color: INK });
  for (const y of [8.25, 8.95]) for (const k of [-0.85, 0, 0.85]) for (const [a, b] of [[-19.5, -4.55], [-4.55, 10.35], [10.35, 25]]) root.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 15 }, (_, i) => { const u = i / 14; return new THREE.Vector3(a + k + (b - a) * u, y - Math.sin(u * Math.PI) * 0.75, -3.35); })), wm));

  // 提灯
  const lt = canvasTex(256, 256, (g, w, h) => { g.fillStyle = "#ff7a4a"; g.fillRect(0, 0, w, h); g.fillStyle = "#ffdca0"; g.fillRect(0, 74, w, 108); g.fillStyle = "#b32318"; g.font = `62px ${F}`; g.textAlign = "center"; g.textBaseline = "middle"; for (const x of [64, 192]) g.fillText("祭", x, 130); g.strokeStyle = "rgba(100,20,20,.35)"; g.lineWidth = 3; for (let y = 8; y < h; y += 16) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); } });
  const lg = new THREE.SphereGeometry(0.25, 16, 12).scale(1, 1.25, 1).rotateY(-0.8), lm = glow(lt, 1.12), lanterns = [];
  for (const [z, y0, sag, n, x0, x1] of [[-2.7, 5.2, 0.9, 17, -13, 14.5], [6.4, 6.6, 0.8, 0, 0, 0]]) {
    const pts = [];
    for (let i = 0; i < n; i++) { const u = i / (n - 1), x = x0 + (x1 - x0) * u, y = y0 - Math.abs(Math.sin(u * Math.PI * 2)) * sag; pts.push(new THREE.Vector3(x, y, z)); const g = new THREE.Group(); g.position.set(x, y, z); root.add(g); add(lg, lm, 0, -0.42, 0, g); for (const k of [-0.1, -0.74]) add(new THREE.CylinderGeometry(0.12, 0.12, 0.07, 12), ink, 0, k, 0, g); lanterns.push(g); }
    if (n) root.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(new THREE.CatmullRomCurve3(pts).getPoints(90)), wm));
  }
  ticks.push((t) => lanterns.forEach((g, i) => { g.rotation.z = Math.sin(t * 1.5 + i * 0.8) * 0.09; }));

  // 見物の町の人(こけし風)。盛り上がると跳ねる
  const crowd = [], cols = ["#d8402e", "#2b6fae", "#3f8a4a", "#e9a92f", "#a12c4f", "#f0dfc4", "#53304f"], skin = L({ color: "#eebf98" });
  for (const x of [-12, -11.3, -10.4, -6.2, -5.5, -2.9, -2.35, 0.2, 0.85, 1.6, 2.9, 5.0, 6.7, 9.0, 10.9, 11.6, 12.5]) {
    const g = new THREE.Group(), s = 0.82 + rnd() * 0.26; g.position.set(x, 0.14, -3.75 - rnd() * 0.35); g.scale.setScalar(s); g.rotation.y = -x * 0.045; root.add(g);
    const c = L({ color: cols[(rnd() * cols.length) | 0] }), c2 = L({ color: cols[(rnd() * cols.length) | 0] });
    add(new THREE.CapsuleGeometry(0.21, 0.72, 4, 12), c, 0, 0.6, 0, g, true); add(new THREE.CylinderGeometry(0.225, 0.225, 0.12, 14), c2, 0, 0.72, 0, g); add(new THREE.SphereGeometry(0.19, 16, 12), skin, 0, 1.3, 0, g, true);
    const hair = add(new THREE.SphereGeometry(0.205, 16, 10, 0, 7, 0, 1.55), L({ color: rnd() > 0.55 ? "#2b1d2a" : "#d9d3cf" }), 0, 1.325, -0.02, g); hair.rotation.x = -0.32; if (rnd() > 0.5) add(new THREE.SphereGeometry(0.09, 10, 8), hair.material, 0, 1.56, -0.06, g);
    for (const e of [-1, 1]) add(new THREE.SphereGeometry(0.02, 6, 5), ink, e * 0.07, 1.31, 0.178, g);
    const arms = [-1, 1].map((e) => { const a = new THREE.Group(); a.position.set(e * 0.2, 0.96, 0); add(new THREE.CapsuleGeometry(0.052, 0.3, 3, 7), c, 0, -0.18, 0, a); add(new THREE.SphereGeometry(0.056, 8, 6), skin, 0, -0.4, 0, a); g.add(a); return a; });
    crowd.push({ g, arms, p: rnd() * 6, y: 0.14 });
  }
  let hype = 0;
  ticks.push((t, dt) => { hype *= Math.exp(-dt * 0.9); for (const c of crowd) { const j = Math.abs(Math.sin(t * (3 + hype * 4) + c.p)); c.g.position.y = c.y + j * (0.02 + hype * 0.22); c.g.rotation.z = Math.sin(t * 1.4 + c.p) * 0.035; c.arms.forEach((a, i) => { const s = i ? 1 : -1; a.rotation.z = s * (0.22 + hype * 2.35 + Math.sin(t * 7 + c.p) * 0.2 * hype); }); } });

  // 舞い散る花びら
  const N = 90, pm = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.09, 0.06), new THREE.MeshBasicMaterial({ color: "#ffb7a0", side: THREE.DoubleSide }), N);
  const ps = Array.from({ length: N }, () => ({ x: rnd() * 26 - 13, y: rnd() * 7, z: rnd() * 9 - 4.5, s: rnd() * 6 })), M = new THREE.Matrix4(), E = new THREE.Euler(), Q = new THREE.Quaternion(), S = new THREE.Vector3(1, 1, 1), O = new THREE.Vector3();
  pm.frustumCulled = false; root.add(pm);
  ticks.push((t, dt) => { ps.forEach((p, i) => { p.x += dt * (0.7 + Math.sin(t + p.s) * 0.35); p.y -= dt * (0.4 + Math.sin(p.s) * 0.12); if (p.y < 0) { p.y = 7; } if (p.x > 13) p.x = -13; E.set(t * 1.9 + p.s, t * 1.2 + p.s, p.s); M.compose(O.set(p.x, p.y, p.z), Q.setFromEuler(E), S); pm.setMatrixAt(i, M); }); pm.instanceMatrix.needsUpdate = true; });

  // 照明
  root.add(new THREE.HemisphereLight(0xffc9a8, 0x54408a, 1.55));
  const key = new THREE.DirectionalLight(0xffe3bd, 2.75); key.position.copy(LIGHT_DIR).multiplyScalar(16); key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0006; key.shadow.normalBias = 0.025; key.shadow.radius = 3;
  Object.assign(key.shadow.camera, { left: -11, right: 11, top: 7, bottom: -7, near: 1, far: 40 });
  root.add(key, key.target);
  for (const [x, c] of [[1.6, 0xffa04a], [-7, 0xffa04a], [7.4, 0xffa04a]]) { const p = new THREE.PointLight(c, 11, 7, 1.6); p.position.set(x, 2.2, -3.4); root.add(p); }

  return { root, key, cheer: (n) => { hype = Math.min(1, Math.max(hype, n)); }, tick: (t, dt) => { for (const f of ticks) f(t, dt); } };
}
