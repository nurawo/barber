// 衝撃・火花・斬撃・擬音・飛び道具・必殺の大道具。
import * as THREE from "three";
import { canvasTex } from "./materials.js";
import { makeScissors, makeHourglass, makeDaikon } from "./looks.js";

const F = "'Dela Gothic One','Noto Sans CJK JP','Hiragino Kaku Gothic StdN',sans-serif";
const rand = (a, b) => a + Math.random() * (b - a);
const HDR = (c, k) => new THREE.Color(c).multiplyScalar(k);

function burstTex(points, inner, seedy) {
  return canvasTex(256, 256, (g) => {
    const path = (s, k) => { g.beginPath(); for (let i = 0; i < points * 2; i++) { const a = (i / (points * 2)) * Math.PI * 2, r = (i % 2 ? inner : 1 - ((i * seedy) % 5) * 0.09) * 122 * s; g.lineTo(128 + Math.cos(a) * r, 128 + Math.sin(a) * r); } g.closePath(); g.fillStyle = k; g.fill(); };
    path(1, "#1a1220"); path(0.88, "#ff5a2c"); path(0.68, "#ffc848"); path(0.44, "#fffbe8");
  });
}

export class FX {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group(); scene.add(this.root);
    this.live = [];
    this.trails = [];
    this.bursts = [burstTex(11, 0.5, 3), burstTex(15, 0.42, 7)];
    this.ringTex = canvasTex(256, 256, (g) => { const r = g.createRadialGradient(128, 128, 100, 128, 128, 126); r.addColorStop(0, "rgba(255,255,255,0)"); r.addColorStop(0.7, "rgba(255,255,255,.75)"); r.addColorStop(0.85, "rgba(255,255,255,.75)"); r.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = r; g.fillRect(0, 0, 256, 256); });
    this.puffTex = canvasTex(128, 128, (g) => { g.fillStyle = "#fff"; for (const [x, y, r] of [[64, 70, 40], [36, 78, 26], [92, 76, 27], [54, 44, 25], [82, 46, 22]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); } });
    // 火花(まとめて描画)
    this.N = 160;
    this.sparks = Array.from({ length: this.N }, () => ({ life: 0, max: 1, p: new THREE.Vector3(), v: new THREE.Vector3(), s: 1, g: 9 }));
    this.sm = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.03, 0), new THREE.MeshBasicMaterial(), this.N);
    for (let i = 0; i < this.N; i++) this.sm.setColorAt(i, HDR("#ffc34d", 2));
    this.sm.frustumCulled = false; this.root.add(this.sm); this.si = 0;
    this.words = new Map();
    this.buildSet();
  }

  // 武器や足が通った跡をそのまま帯にする
  trail(color, wide) {
    const N = 72, pos = new Float32Array(N * 6), age = new Float32Array(N * 2), side = new Float32Array(N * 2), idx = [];
    for (let i = 0; i < N; i++) { side[i * 2 + 1] = 1; if (i < N - 1) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3); }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("age", new THREE.BufferAttribute(age, 1)); g.setAttribute("side", new THREE.BufferAttribute(side, 1)); g.setIndex(idx);
    const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { c: { value: HDR(color, wide ? 1.5 : 1.15) } },
      vertexShader: "attribute float age, side; varying float a, s; void main(){ a=age; s=side; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
      fragmentShader: "varying float a, s; uniform vec3 c; void main(){ float k=1.-a; float line=.55+.45*step(.3,fract(s*5.+a*1.3)); gl_FragColor=vec4(mix(c,vec3(1.6),smoothstep(.75,1.,s)*k), k*k*mix(.12,.95,s*s)*line); }" }));
    mesh.frustumCulled = false; this.root.add(mesh);
    const pts = [], life = wide ? 0.2 : 0.13;
    const t = { mesh, pts, add: (a, b) => { pts.push({ a: a.clone(), b: b.clone(), t: 0 }); if (pts.length > N) pts.shift(); }, done: false, step: (dt) => {
      for (const p of pts) p.t += dt;
      while (pts.length && pts[0].t > life) pts.shift();
      pts.forEach((p, i) => { p.a.toArray(pos, i * 6); p.b.toArray(pos, i * 6 + 3); age[i * 2] = age[i * 2 + 1] = p.t / life; });
      g.setDrawRange(0, Math.max(0, pts.length - 1) * 6); g.attributes.position.needsUpdate = g.attributes.age.needsUpdate = true;
      return pts.length || !t.done;
    } };
    this.trails.push(t);
    return t;
  }

  buildSet() {
    const B = (c, k = 1, o = {}) => new THREE.MeshBasicMaterial({ color: HDR(c, k), ...o });
    const trans = { transparent: true, opacity: 0, depthWrite: false };
    // 大鋏(知恵袋の返し)
    this.bigMats = { steel: B("#ffcf6a", 0.85, trans), grip: B("#e2402a", 0.8, trans), gold: B("#ffc848", 1.6, trans) };
    this.big = makeScissors(6.2, this.bigMats); this.big.visible = false; this.root.add(this.big);
    this.big.traverse((o) => { o.castShadow = false; });
    // 砂時計と足元の時輪
    this.hgMats = { frame: B("#ffc04a", 1.5, trans), sand: B("#ffd27a", 0.9, trans), glass: B("#9fd6ff", 0.7, { ...trans, side: THREE.DoubleSide }) };
    this.hg = makeHourglass(this.hgMats); this.hg.visible = false; this.root.add(this.hg);
    const dial = canvasTex(1024, 1024, (g) => {
      g.translate(512, 512); g.strokeStyle = g.fillStyle = "#fff";
      for (const [r, w] of [[500, 12], [420, 5], [250, 4], [236, 10]]) { g.lineWidth = w; g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); }
      g.font = `72px ${F}`; g.textAlign = "center"; g.textBaseline = "middle";
      [..."子丑寅卯辰巳午未申酉戌亥"].forEach((c, i) => { g.save(); g.rotate((i / 12) * Math.PI * 2); g.fillText(c, 0, -460); g.restore(); });
      for (let i = 0; i < 48; i++) { g.save(); g.rotate((i / 48) * Math.PI * 2); g.fillRect(-3, -412, 6, i % 4 ? 26 : 70); g.restore(); }
      for (let k = 0; k < 6; k++) { g.lineWidth = 4; g.beginPath(); g.ellipse(0, 0, 226, 80, (k * Math.PI) / 6, 0, 7); g.stroke(); }
    });
    this.dial = new THREE.Mesh(new THREE.PlaneGeometry(7, 7), new THREE.MeshBasicMaterial({ map: dial, color: HDR("#ffc24a", 1.6), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.dial.rotation.x = -Math.PI / 2; this.dial.position.y = 0.025; this.root.add(this.dial);
    // 飛び道具
    this.shots = new Map();
    this.veg = { root: B("#f6f2e4"), neck: B("#a9cf7a"), leaf: B("#3f8a4a"), line: B("#b9b39a") };
    const ink = new THREE.MeshBasicMaterial({ color: "#1a1220", side: THREE.BackSide });
    const L = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });
    const M = (geo, mat, line = 1.09) => { const g = new THREE.Group(); g.add(new THREE.Mesh(geo, mat)); if (line) { const o = new THREE.Mesh(geo, ink); o.scale.setScalar(line); g.add(o); } return g; };
    const wrap = (s) => { const g = new THREE.Group(); g.add(s); g.userData = { s }; return g; };
    // でこぼこの球
    const lumpy = (r, n, amp, seed) => { const g = new THREE.IcosahedronGeometry(r, n), p = g.attributes.position; for (let k = 0; k < p.count; k++) { const x = p.getX(k) / r, y = p.getY(k) / r, z = p.getZ(k) / r, q = 1 + amp * (Math.sin(x * 9 + seed) * Math.sin(y * 8 + seed * 2) + Math.sin(z * 10 - seed) * 0.6); p.setXYZ(k, p.getX(k) * q, p.getY(k) * q, p.getZ(k) * q); } g.attributes.normal.array.set(p.array); g.normalizeNormals(); return g; };
    const news = canvasTex(256, 256, (c) => { c.fillStyle = "#ece6d6"; c.fillRect(0, 0, 256, 256); c.fillStyle = "#4a4650"; for (let y = 14; y < 256; y += 13) for (let x = 6; x < 250; x += 64) c.fillRect(x, y, 34 + ((x * y) % 22), 5); c.fillRect(10, 40, 90, 24); c.fillStyle = "#8d8894"; c.fillRect(130, 110, 100, 64); });
    const bean = new THREE.SphereGeometry(0.052, 10, 8).scale(1.25, 1, 1), beanMat = L("#e6bd74", { emissive: "#4a3010" });
    this.bean = () => M(bean, beanMat, 1.22);
    const leafMats = ["#6b7d35", "#8a8440", "#4f5f2c", "#7a5a30"].map((c) => L(c, { side: THREE.DoubleSide, emissive: c, emissiveIntensity: 0.25 })), leafGeo = new THREE.CircleGeometry(0.045, 5).scale(1.7, 0.7, 1);
    this.makeShot = {
      ume: () => wrap(M(lumpy(0.15, 3, 0.07, 2), L("#c2243a", { emissive: "#5a0c18" }), 1.1)),
      shiitake: () => {
        const cap = canvasTex(256, 256, (c) => { c.fillStyle = "#6a4128"; c.fillRect(0, 0, 256, 256); c.strokeStyle = "#e2c9a0"; c.lineCap = "round"; for (let k = 0; k < 40; k++) { const a = k * 2.4, x = 128 + Math.cos(a) * (k * 3), y = 60 + (k * 37) % 190; c.lineWidth = 5 + (k % 3) * 3; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 16 * Math.cos(k), y + 18 * Math.sin(k * 1.7)); c.stroke(); } });
        const g = new THREE.Group(), head = M(new THREE.SphereGeometry(0.25, 20, 12, 0, 6.3, 0, 1.75).scale(1, 0.72, 1), new THREE.MeshLambertMaterial({ map: cap, side: THREE.DoubleSide })), stem = M(new THREE.CylinderGeometry(0.06, 0.075, 0.2, 10), L("#ecd9b4")); stem.position.y = -0.1; g.add(head, stem); return wrap(g);
      },
      chagara: () => {
        const g = new THREE.Group(), clump = new THREE.Group(), floor = new THREE.Group();
        for (let k = 0; k < 22; k++) { const m = new THREE.Mesh(leafGeo, leafMats[k % 4]); m.position.set(Math.sin(k * 3.1) * 0.24, Math.cos(k * 4.7) * 0.16, Math.sin(k * 5.3) * 0.16); m.rotation.set(k, k * 2, k * 3); m.scale.setScalar(1.3); clump.add(m); }
        for (let k = 0; k < 90; k++) { const a = k * 2.4, q = Math.sqrt(k / 90), m = new THREE.Mesh(leafGeo, leafMats[k % 4]); m.position.set(Math.cos(a) * q * 0.86, 0.022 + (k % 5) * 0.004, Math.sin(a) * q * 0.42); m.rotation.set(-Math.PI / 2 + Math.sin(k) * 0.25, 0, k); m.scale.setScalar(1.35); floor.add(m); }
        const wet = new THREE.Mesh(new THREE.CircleGeometry(0.92, 26).scale(1, 0.5, 1), new THREE.MeshBasicMaterial({ color: "#3a3a18", transparent: true, opacity: 0.4, depthWrite: false })); wet.rotation.x = -Math.PI / 2; wet.position.y = 0.012; floor.add(wet); floor.visible = false;
        g.add(clump, floor); g.userData = { s: clump, floor }; return g;
      },
      mame: () => wrap(this.bean()),
      shinbun: () => { const geo = lumpy(0.19, 1, 0.16, 5).toNonIndexed(); geo.computeVertexNormals(); return wrap(M(geo, new THREE.MeshLambertMaterial({ map: news, flatShading: true, emissive: "#3a3630" }), 1.09)); },
    };
    // 手に持つ道具。キャラが使う瞬間だけ現れる
    const stone = M(lumpy(0.25, 3, 0.05, 1).scale(1.1, 0.82, 0.9), L("#8f8d96")), rope = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.02, 6, 26).scale(1, 0.84, 1), L("#d9b36a")); rope.rotation.y = Math.PI / 2; stone.add(rope);
    const pump = new THREE.SphereGeometry(0.33, 40, 18), pp = pump.attributes.position;
    for (let k = 0; k < pp.count; k++) { const x = pp.getX(k), y = pp.getY(k), z = pp.getZ(k), q = 0.9 + 0.1 * Math.abs(Math.cos(Math.atan2(z, x) * 5)); pp.setXYZ(k, x * q * 1.12, y * 0.74, z * q * 1.12); } pump.computeVertexNormals();
    const pumpkin = M(pump, L("#2f6b3c", { emissive: "#0c2412" }), 1.05), stem = M(new THREE.CylinderGeometry(0.035, 0.055, 0.13, 7), L("#c9a562")); stem.position.y = 0.27; pumpkin.add(stem);
    const sticks = new THREE.Group(); for (const k of [-1, 1]) { const c = M(new THREE.CylinderGeometry(0.0065, 0.012, 0.62, 6), L("#b5452c"), 0); c.position.set(k * 0.013, 0.2, 0); c.rotation.z = k * 0.035; sticks.add(c); }
    this.held = [0, 1].map(() => ({ stone: stone.clone(), lift: pumpkin.clone(), pinch: sticks.clone() }));
    // 蚊帳
    const mesh = canvasTex(256, 256, (c) => { c.clearRect(0, 0, 256, 256); c.fillStyle = "rgba(120,205,160,.16)"; c.fillRect(0, 0, 256, 256); c.strokeStyle = "rgba(190,245,210,.85)"; c.lineWidth = 2; for (let k = 0; k <= 256; k += 16) { c.beginPath(); c.moveTo(k, 0); c.lineTo(k, 256); c.moveTo(0, k); c.lineTo(256, k); c.stroke(); } }, true);
    mesh.repeat.set(2, 2);
    this.nets = [0, 1].map(() => {
      const g = new THREE.Group(), net = new THREE.MeshBasicMaterial({ map: mesh, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }), trim = new THREE.MeshBasicMaterial({ color: "#d8402e", transparent: true, opacity: 0 });
      const shape = new THREE.CylinderGeometry(0.62, 0.86, 1.95, 4, 1, true).rotateY(Math.PI / 4).translate(0, 0.98, 0); g.add(new THREE.Mesh(shape, net));
      const top = new THREE.Mesh(new THREE.PlaneGeometry(0.88, 0.88).rotateX(-Math.PI / 2).translate(0, 1.955, 0), net); g.add(top);
      for (const a of [0, 1, 2, 3]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.055, 0.02), trim); b.position.set(Math.sin(a * Math.PI / 2) * 0.44, 1.95, Math.cos(a * Math.PI / 2) * 0.44); b.rotation.y = a * Math.PI / 2; g.add(b); }
      g.visible = false; this.root.add(g); return { g, net, trim };
    });
    for (const h of this.held) for (const o of Object.values(h)) { o.visible = false; this.root.add(o); }
    this.tags = [null, null];
  }

  // 頭上の札(「漬かり中」や状態異常)
  tag(slot, text, color, pos) {
    const cur = this.tags[slot];
    if (cur && cur.userData.text !== text) { this.root.remove(cur); cur.material.dispose(); this.tags[slot] = null; }
    if (!text) return;
    if (!this.tags[slot]) {
      this.tagTex ??= new Map();
      if (!this.tagTex.has(text)) { const n = [...text].length; const t = canvasTex(n * 92 + 60, 140, (g, w, h) => { g.fillStyle = color; g.fillRect(0, 0, w, h); g.fillStyle = "#1a1220"; g.fillRect(8, 8, w - 16, h - 16); g.fillStyle = color; g.font = `84px ${F}`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(text, w / 2, h / 2 + 5); }); t.userData = { a: (n * 92 + 60) / 140 }; this.tagTex.set(text, t); }
      const t = this.tagTex.get(text), s = this.sprite(t, new THREE.Color(1, 1, 1)); s.renderOrder = 8; s.userData.text = text; s.scale.set(t.userData.a * 0.34, 0.34, 1); this.root.add(s); this.tags[slot] = s;
    }
    this.tags[slot].position.copy(pos);
  }

  // 蚊帳: 0=なし 1=張りきった状態
  net(slot, k, x, y, facing) {
    const n = this.nets[slot]; n.k = (n.k || 0) + (k - (n.k || 0)) * 0.3;
    n.g.visible = n.k > 0.03; n.net.opacity = n.k * 0.75; n.trim.opacity = n.k * 0.9;
    n.g.position.set(x, y, 0); n.g.rotation.y = facing * 0.18; n.g.scale.set(1, 0.6 + n.k * 0.4, 1);
  }

  // 炒り豆が跳ねる
  beans(x, n, power = 1) {
    for (let i = 0; i < n; i++) {
      const m = this.bean(), px = x + rand(-0.5, 0.5), vx = rand(-2.4, 2.4) * power, vy = rand(2.6, 5.4) * power, vz = rand(-0.8, 1.2), life = rand(0.55, 0.95); this.root.add(m);
      this.live.push({ mesh: m, t: 0, life, group: true, step: (o, u) => { const t = u * life; let y = vy * t - 6.5 * t * t; if (y < 0) y = Math.abs(Math.sin(t * 14)) * 0.12 * (1 - u); o.position.set(px + vx * t, 0.05 + y, vz * t); o.rotation.set(t * 14, t * 9, 0); o.scale.setScalar(u > 0.85 ? (1 - u) / 0.15 : 1); } });
    }
  }

  // 味噌の飛沫
  miso(p, dir) { for (let i = 0; i < 9; i++) { const s = this.sprite(this.puffTex, new THREE.Color(i % 3 ? "#a8642a" : "#d9a04e"), { depthTest: true }), a = rand(-0.6, 1.5), v = rand(1, 3.2), k = rand(0.18, 0.5), life = rand(0.35, 0.6); this.spawn(s, life, (o, u) => { const t = u * life; o.position.set(p.x + dir * Math.cos(a) * v * t, p.y + Math.sin(a) * v * t - 4 * t * t, p.z + 0.3); o.scale.setScalar(k * (0.6 + u)); o.material.opacity = 1 - u ** 3; }); } }

  // 夕焼け色の残像
  ghosts(ch, list) {
    for (const [dx, color, life] of list) { const g = ch.ghost(color, dx); this.root.add(g); this.live.push({ mesh: g, t: 0, life, group: true, step: (o, u) => { o.userData.mat.opacity = 0.62 * (1 - u) ** 1.3; }, end: g.userData.free }); }
  }

  spawn(mesh, life, step) { this.root.add(mesh); this.live.push({ mesh, t: 0, life, step }); step(mesh, 0); return mesh; }

  sprite(tex, color, opts = {}) { return new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color, transparent: true, depthWrite: false, depthTest: false, ...opts })); }

  spark(p, n, speed, color, dir = 0, g = 9) {
    const c = HDR(color, 1.9);
    for (let i = 0; i < n; i++) {
      const k = this.si++ % this.N, s = this.sparks[k], a = rand(0, 6.28), e = rand(-0.5, 1.1), v = rand(0.3, 1) * speed;
      s.p.copy(p); s.v.set(Math.cos(a) * v + dir * speed * 0.8, Math.sin(e) * v + 1.2, Math.sin(a) * v * 0.7); s.life = s.max = rand(0.22, 0.6); s.s = rand(0.6, 1.5); s.g = g;
      this.sm.setColorAt(k, c);
    }
    this.sm.instanceColor.needsUpdate = true;
  }

  impact(p, power, dir) {
    const s = this.sprite(this.bursts[power > 1 ? 1 : 0], HDR("#ffffff", 1.15)); s.position.copy(p); s.position.z += 0.35; s.material.rotation = rand(0, 6);
    this.spawn(s, 0.12 + power * 0.025, (m, u) => { m.scale.setScalar((0.5 + 0.5 * Math.sqrt(u)) * (0.5 + power * 0.32)); m.material.opacity = u < 0.6 ? 1 : 1 - (u - 0.6) / 0.4; });
    this.ring(p, power * 1.5, "#ffd98a", 0.3);
    this.spark(p, 10 + power * 14, 3 + power * 2.4, "#ffb23e", dir);
    if (power > 1) { this.streak(p, dir); this.dust(new THREE.Vector3(p.x, 0.1, p.z), 5, dir); }
  }

  ring(p, size, color, life, flat = false) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: this.ringTex, color: HDR(color, 1.4), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    m.position.copy(p); if (flat) m.rotation.x = -Math.PI / 2; else m.position.z += 0.2;
    this.spawn(m, life, (o, u) => { o.scale.setScalar(0.3 + size * (1 - (1 - u) ** 3)); o.material.opacity = 0.75 * (1 - u) ** 1.5; });
  }

  // 強打の抜け: 楔形の光
  streak(p, dir) {
    for (let i = 0; i < 6; i++) {
      const g = new THREE.ConeGeometry(0.05, 1, 4).translate(0, 0.5, 0), m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: HDR("#fff0c0", 1.7), transparent: true, depthWrite: false }));
      m.position.copy(p); m.rotation.set(rand(-0.5, 0.5), 0, -dir * Math.PI / 2 + rand(-0.6, 0.6)); const l = rand(1.4, 3);
      this.spawn(m, 0.24, (o, u) => { o.scale.set(1 - u, l * Math.sqrt(u + 0.05), 1 - u); o.material.opacity = 1 - u; });
    }
  }

  dust(p, n = 4, dir = 0) {
    for (let i = 0; i < n; i++) {
      const s = this.sprite(this.puffTex, new THREE.Color("#e8bfa4"), { depthTest: true }), vx = rand(-1.2, 1.2) + dir * 1.4, z = rand(-0.3, 0.3), k = rand(0.35, 0.8); s.material.rotation = rand(-0.6, 0.6);
      this.spawn(s, rand(0.35, 0.6), (o, u) => { o.position.set(p.x + vx * u * 0.7, 0.14 + u * 0.38 * k, p.z + z); o.scale.setScalar(k * (0.4 + u)); o.material.opacity = 0.75 * (1 - u); });
    }
  }

  // 斬撃・蹴りの弧
  arc(p, dir, { r = 1.15, color = "#dff4ff", tilt = 0.2, from = 2.3, to = -0.5, life = 0.2 } = {}) {
    const n = 26, pos = [], idx = [], uv = [];
    for (let i = 0; i <= n; i++) { const u = i / n, a = from + (to - from) * u, w = Math.sin(u * Math.PI) ** 0.7 * 0.34; for (const k of [0, 1]) { const R = r - w * k; pos.push(Math.cos(a) * R * dir, Math.sin(a) * R, 0); uv.push(u, k); } if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { u: { value: 0 }, c: { value: HDR(color, 1.5) } }, vertexShader: "varying vec2 v; void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }", fragmentShader: "varying vec2 v; uniform float u; uniform vec3 c; void main(){ float head=u*1.7; float a=smoothstep(head-.75,head-.05,v.x)*(1.-step(head,v.x)); a*=1.-smoothstep(.75,1.,u); float line=step(.25,fract(v.y*3.+v.x*.7)); gl_FragColor=vec4(c*(.55+line*.6),a*(1.-v.y*.55)); }" }));
    m.position.copy(p); m.rotation.x = tilt;
    this.spawn(m, life, (o, u) => { o.material.uniforms.u.value = u; });
  }

  // 描き文字
  word(text, p, { size = 1, color = "#ffcf3f", life = 0.62, tilt = rand(-0.2, 0.2) } = {}) {
    const key = text + color;
    if (!this.words.has(key)) {
      const n = [...text].length, t = canvasTex(150 * n + 80, 230, (g, w, h) => {
        g.font = `150px ${F}`; g.textAlign = "center"; g.textBaseline = "middle"; g.lineJoin = "round";
        [...text].forEach((c, i) => { g.save(); g.translate(115 + i * 150, h / 2 + (i % 2 ? 8 : -8)); g.rotate((i % 2 ? 1 : -1) * 0.07); g.transform(1, 0, -0.16, 1, 0, 0); g.lineWidth = 38; g.strokeStyle = "#1a1220"; g.strokeText(c, 0, 0); g.lineWidth = 15; g.strokeStyle = "#fffaf0"; g.strokeText(c, 0, 0); g.fillStyle = color; g.fillText(c, 0, 0); g.restore(); });
      });
      t.userData = { a: (150 * n + 80) / 230 }; this.words.set(key, t);
    }
    const t = this.words.get(key), s = this.sprite(t, new THREE.Color(1, 1, 1)); s.renderOrder = 9; s.material.rotation = tilt;
    this.spawn(s, life, (o, u) => { const k = size * (u < 0.13 ? 1.9 - (u / 0.13) * 0.9 : 1 + Math.sin(u * 40) * 0.012); o.position.set(p.x, p.y + u * 0.3, p.z + 0.6); o.scale.set(k * t.userData.a * 0.62, k * 0.62, 1); o.material.opacity = u > 0.75 ? 1 - (u - 0.75) / 0.25 : 1; });
  }

  // 地割れと、次々に突き出す大根
  quake(x, dir) {
    for (let i = 0; i < 6; i++) {
      const m = makeDaikon(this.veg, 1.5 + (i % 3) * 0.35), px = x + dir * (0.95 + i * 0.95), z = (i % 2 ? -0.45 : 0.35);
      m.rotation.z = Math.PI + dir * 0.35 * ((i % 3) - 1); // 根を上に
      this.root.add(m);
      const delay = i * 0.055;
      this.live.push({ mesh: m, t: 0, life: 0.95 + delay, group: true, step: (o, u) => { const t = u * (0.95 + delay) - delay, k = t < 0 ? 0 : Math.min(1, t / 0.09), out = t > 0.6 ? (t - 0.6) / 0.35 : 0; o.position.set(px, -0.75 + k * 1.05 - out * 1.2, z); o.visible = t >= 0; } });
      setTimeout(() => this.dust(new THREE.Vector3(px, 0.1, z), 4), delay * 1000);
    }
    this.ring(new THREE.Vector3(x + dir * 1.2, 0.04, 0), 7, "#d8b98a", 0.6, true);
    this.spark(new THREE.Vector3(x + dir * 1.5, 0.2, 0), 30, 5, "#c98a4a", dir);
  }

  guard(p, dir) {
    this.ring(p, 1.1, "#7cc4ff", 0.24); this.spark(p, 9, 3, "#9fd6ff", -dir);
    const hex = new THREE.Mesh(new THREE.CircleGeometry(0.75, 6), new THREE.MeshBasicMaterial({ color: HDR("#6bb8ff", 1.3), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, wireframe: true })); hex.position.copy(p); hex.rotation.y = Math.PI / 2.6;
    this.spawn(hex, 0.22, (o, u) => { o.scale.setScalar(0.7 + u * 0.5); o.material.opacity = 0.9 * (1 - u); });
  }

  syncShots(list, toWorld, t, frozen) {
    for (const [p, g] of this.shots) if (!list.includes(p)) { this.root.remove(g); this.shots.delete(p); }
    for (const p of list) {
      let g = this.shots.get(p);
      if (!g) { g = this.makeShot[p.kind](); this.shots.set(p, g); this.root.add(g); }
      const u = g.userData;
      if (p.ground) {
        u.s.visible = false; u.floor.visible = true;
        const left = p.spec.patch - p.age; g.position.copy(toWorld(p.x, p.y)).setY(0); g.scale.setScalar(Math.min(1, (p.age + 2) / 8, left / 14 + 0.05));
        continue;
      }
      g.position.copy(toWorld(p.x, p.y)); if (p.kind === "mame") { g.position.z += (p.n - 2) * 0.09; g.position.x += Math.sin(p.n * 2.3) * 0.13; g.position.y += Math.cos(p.n * 3.7) * 0.05; }
      g.scale.set(p.dir, 1, 1);
      if (!frozen) p.kind === "shiitake" ? u.s.rotation.set(0.25, t * 6, Math.sin(t * 9) * 0.55 - 0.25) : u.s.rotation.set(t * 5 + (p.n || 0), 0, -t * 13);
      if (!frozen && p.kind !== "mame" && Math.random() < 0.4) this.spark(g.position, 1, 0.5, { ume: "#ff6a80", shiitake: "#e2c090", chagara: "#a8b860", shinbun: "#f4eedc" }[p.kind], -p.dir * 0.6, 1);
    }
  }

  clear() {
    for (const l of this.live) this.root.remove(l.mesh);
    this.live.length = 0;
    for (const t of this.trails) { this.root.remove(t.mesh); t.mesh.geometry.dispose(); }
    this.trails.length = 0;
    for (const [, g] of this.shots) this.root.remove(g);
    this.shots.clear();
    for (const s of this.sparks) s.life = 0;
    for (const h of this.held) for (const o of Object.values(h)) o.visible = false;
    for (const n of this.nets) { n.k = 0; n.g.visible = false; }
    this.tag(0, null); this.tag(1, null);
    this.big.visible = this.hg.visible = false; this.dial.material.opacity = 0;
  }

  update(dt, trailDt = dt) {
    this.trails = this.trails.filter((t) => t.step(trailDt) || (this.root.remove(t.mesh), t.mesh.geometry.dispose(), t.mesh.material.dispose(), false));
    for (let i = this.live.length - 1; i >= 0; i--) {
      const l = this.live[i]; l.t += dt;
      const u = l.t / l.life;
      if (u >= 1 && l.group) { this.root.remove(l.mesh); l.end?.(); this.live.splice(i, 1); }
      else if (u >= 1) { this.root.remove(l.mesh); l.mesh.material.dispose(); if (!l.mesh.isSprite) l.mesh.geometry.dispose(); this.live.splice(i, 1); } else l.step(l.mesh, u);
    }
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), D = new THREE.Vector3();
    this.sparks.forEach((s, i) => {
      if (s.life <= 0) { M.makeScale(0, 0, 0); this.sm.setMatrixAt(i, M); return; }
      s.life -= dt; s.v.y -= s.g * dt; s.v.multiplyScalar(1 - dt * 2.4); s.p.addScaledVector(s.v, dt); if (s.p.y < 0.03) { s.p.y = 0.03; s.v.y *= -0.45; }
      const k = Math.max(0, s.life / s.max) * s.s; Q.setFromUnitVectors(Y, D.copy(s.v).normalize()); M.compose(s.p, Q, S.set(k, k * (1 + s.v.length() * 0.7), k)); this.sm.setMatrixAt(i, M);
    });
    this.sm.instanceMatrix.needsUpdate = true;
  }
}
