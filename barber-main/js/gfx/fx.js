// 衝撃・火花・斬撃・擬音・飛び道具・必殺の大道具。
import * as THREE from "three";
import { canvasTex } from "./materials.js";
import { makeScissors, makeHourglass, makeTray, makeDaikon } from "./looks.js";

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
    const steel = B("#eaf6ff", 1.1), red = B("#e2452f"), gold = B("#ffc848", 1.4), ink = new THREE.MeshBasicMaterial({ color: "#1a1220", side: THREE.BackSide });
    this.veg = { root: B("#f6f2e4"), neck: B("#a9cf7a"), leaf: B("#3f8a4a"), line: B("#b9b39a") };
    this.makeShot = {
      tray: () => { const s = makeTray({ rim: B("#ffffff", 1.1), plate: B("#a9bccd") }); s.rotation.x = Math.PI / 2 - 0.35; const g = new THREE.Group(), k = new THREE.Group(); k.add(s); g.add(k); g.userData = { s: k, kind: "tray" }; return g; },
      daikon: () => { const s = new THREE.Group(), d = makeDaikon(this.veg, 1.15); d.position.y = -0.25; s.add(d); const g = new THREE.Group(); g.add(s); g.userData = { s, kind: "daikon" }; return g; },
      soul: () => {
        const g = new THREE.Group(), s = new THREE.Group(), core = B("#d8f4ff", 1.6), glow = new THREE.MeshBasicMaterial({ color: HDR("#5fb0ff", 1.1), transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending });
        s.add(new THREE.Mesh(new THREE.SphereGeometry(0.15, 16, 12), core), new THREE.Mesh(new THREE.SphereGeometry(0.25, 16, 12), glow));
        for (let i = 0; i < 4; i++) { const t = new THREE.Mesh(new THREE.SphereGeometry(0.12 - i * 0.024, 10, 8), i < 2 ? core : glow); t.position.set(-0.13 - i * 0.11, 0.05 + i * 0.03, 0); s.add(t); }
        const face = new THREE.MeshBasicMaterial({ color: "#24344f" }); for (const z of [-0.055, 0.055]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 6), face); e.position.set(0.12, 0.03, z + 0.06); e.scale.y = 1.5; s.add(e); }
        g.add(s); g.userData = { s, kind: "soul" }; return g;
      },
      scissors: () => { const s = makeScissors(0.62, { steel, grip: red, gold }); s.rotation.z = -Math.PI / 2; const g = new THREE.Group(); g.add(s); g.userData = { s, kind: "scissors" }; return g; },
      yarn: () => {
        const g = new THREE.Group(), s = new THREE.Group(), tex = canvasTex(256, 256, (c) => { c.fillStyle = "#b32c54"; c.fillRect(0, 0, 256, 256); for (let i = 0; i < 26; i++) { c.strokeStyle = i % 3 ? "#e0577c" : "#7d1838"; c.lineWidth = 6; c.beginPath(); c.moveTo(-20, i * 20 - 120); c.quadraticCurveTo(128, i * 20 - 40 + (i % 4) * 26, 280, i * 20 - 160); c.stroke(); } });
        s.add(new THREE.Mesh(new THREE.SphereGeometry(0.23, 20, 14), new THREE.MeshBasicMaterial({ map: tex })), new THREE.Mesh(new THREE.SphereGeometry(0.245, 20, 14), ink));
        for (const a of [0.5, 2.2]) { const n = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.004, 0.85, 6), gold); n.rotation.z = a; s.add(n); }
        g.add(s); g.userData = { s, kind: "yarn" }; return g;
      },
    };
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
      g.position.copy(toWorld(p.x, p.y)); g.scale.set(p.dir * 1.15, 1.15, 1.15);
      if (g.userData.kind === "scissors") { g.userData.s.userData.open(frozen ? 0.45 : 0.28 + Math.sin(t * 34) * 0.28); g.rotation.x = frozen ? 0 : Math.sin(t * 9) * 0.5; }
      else if (g.userData.kind === "soul") { g.userData.s.children.forEach((c, i) => { if (i > 1 && i < 6) c.position.y = 0.05 + (i - 2) * 0.03 + Math.sin(t * 9 - i) * 0.03; }); }
      else if (g.userData.kind === "tray") { if (!frozen) g.userData.s.rotation.y = t * 26; }
      else if (!frozen) g.userData.s.rotation.z = -t * (g.userData.kind === "daikon" ? 9 : 13);
      if (!frozen && Math.random() < 0.5) this.spark(g.position, 1, 0.6, { yarn: "#ff7fa0", soul: "#8fd0ff", daikon: "#cfe8a0", tray: "#ffffff" }[p.kind] || "#bfe6ff", -p.dir * 0.6, 1);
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
    this.big.visible = this.hg.visible = false; this.dial.material.opacity = 0;
  }

  update(dt, trailDt = dt) {
    this.trails = this.trails.filter((t) => t.step(trailDt) || (this.root.remove(t.mesh), t.mesh.geometry.dispose(), t.mesh.material.dispose(), false));
    for (let i = this.live.length - 1; i >= 0; i--) {
      const l = this.live[i]; l.t += dt;
      const u = l.t / l.life;
      if (u >= 1 && l.group) { this.root.remove(l.mesh); this.live.splice(i, 1); }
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
