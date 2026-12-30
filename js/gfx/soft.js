// 前掛け・上着の裾・髪の房を揺らす簡易な位置ベース物理。
import * as THREE from "three";

const v = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();

function pushOut(p, i, caps) {
  for (const c of caps) {
    a.copy(c.b).sub(c.a);
    v.set(p[i] - c.a.x, p[i + 1] - c.a.y, p[i + 2] - c.a.z);
    const h = Math.max(0, Math.min(1, v.dot(a) / (a.lengthSq() || 1)));
    v.addScaledVector(a, -h);
    const d = v.length(), r = c.r1 + (c.r2 - c.r1) * h;
    if (d < r && d > 1e-5) { const s = r / d - 1; p[i] += v.x * s; p[i + 1] += v.y * s; p[i + 2] += v.z * s; }
  }
  if (p[i + 1] < 0.02) p[i + 1] = 0.02;
}

// rest(u,v) は留め付けボーンのローカル座標を返す
export class Cloth {
  constructor({ cols, rows, rest, bone, material, pinRows = 1, stiff = 1, drag = 0.965, gravity = 7 }) {
    Object.assign(this, { cols, rows, bone, pinRows, drag, gravity, stiff });
    const n = cols * rows;
    this.local = new Float32Array(n * 3);
    this.p = new Float32Array(n * 3);
    this.q = new Float32Array(n * 3);
    const uv = new Float32Array(n * 2), idx = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      this.local.set(rest(c / (cols - 1), r / (rows - 1)), i * 3);
      uv.set([c / (cols - 1), 1 - r / (rows - 1)], i * 2);
      if (r < rows - 1 && c < cols - 1) idx.push(i, i + cols, i + 1, i + 1, i + cols, i + cols + 1);
    }
    const L = this.local, len = (i, j) => Math.hypot(L[i * 3] - L[j * 3], L[i * 3 + 1] - L[j * 3 + 1], L[i * 3 + 2] - L[j * 3 + 2]);
    this.links = [];
    const link = (i, j, k = 1) => this.links.push(i, j, len(i, j), k);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      if (r + 1 < rows) link(i, i + cols);
      if (c + 1 < cols) link(i, i + 1);
      if (r + 1 < rows && c + 1 < cols) { link(i, i + cols + 1, 0.5); link(i + 1, i + cols, 0.5); }
      if (c + 2 < cols) link(i, i + 2, 0.25 * stiff);
      if (r + 2 < rows) link(i, i + cols * 2, 0.35 * stiff);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(this.p, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    this.fresh = true;
  }

  toWorld(i, out) { return out.fromArray(this.local, i * 3).applyMatrix4(this.bone.matrixWorld); }

  step(dt, caps, wind) {
    const { p, q, cols, rows } = this, n = cols * rows;
    if (this.fresh) {
      for (let i = 0; i < n; i++) { this.toWorld(i, b); b.toArray(p, i * 3); b.toArray(q, i * 3); }
      this.fresh = false;
    }
    if (dt > 0) {
      const g = this.gravity * dt * dt;
      for (let i = this.pinRows * cols; i < n; i++) for (let k = 0; k < 3; k++) {
        const j = i * 3 + k, cur = p[j];
        let vel = (cur - q[j]) * this.drag;
        vel = Math.max(-0.16, Math.min(0.16, vel));
        p[j] = cur + vel + (k === 1 ? -g : wind[k] * dt * dt);
        q[j] = cur;
      }
      for (let i = 0; i < this.pinRows * cols; i++) { this.toWorld(i, b); b.toArray(p, i * 3); b.toArray(q, i * 3); }
      const pins = this.pinRows * cols, K = this.links;
      for (let it = 0; it < 5; it++) {
        for (let l = 0; l < K.length; l += 4) {
          const i = K[l] * 3, j = K[l + 1] * 3;
          const dx = p[j] - p[i], dy = p[j + 1] - p[i + 1], dz = p[j + 2] - p[i + 2];
          const d = Math.hypot(dx, dy, dz) || 1e-6, wi = K[l] < pins ? 0 : 1, wj = K[l + 1] < pins ? 0 : 1;
          if (!(wi + wj)) continue;
          const s = ((d - K[l + 2]) / d) * K[l + 3] / (wi + wj);
          p[i] += dx * s * wi; p[i + 1] += dy * s * wi; p[i + 2] += dz * s * wi;
          p[j] -= dx * s * wj; p[j + 1] -= dy * s * wj; p[j + 2] -= dz * s * wj;
        }
        if (it % 2 === 0) for (let i = pins; i < n; i++) pushOut(p, i * 3, caps);
      }
    }
    this.mesh.geometry.attributes.position.needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();
  }
}

// 先細りの房。points はボーンローカルの初期形状
export class Lock {
  constructor({ bone, points, r0, r1 = 0.004, flat = 0.55, material, outline, gravity = 6, hold = 0.06 }) {
    Object.assign(this, { bone, n: points.length, r0, r1, flat, gravity, hold });
    this.local = points.map((q) => new THREE.Vector3(...q));
    this.p = points.map(() => new THREE.Vector3());
    this.q = points.map(() => new THREE.Vector3());
    this.len = this.local.slice(1).map((x, i) => x.distanceTo(this.local[i]));
    this.S = 7;
    const g = new THREE.BufferGeometry(), idx = [], S = this.S;
    this.pos = new Float32Array(this.n * S * 3); this.nor = new Float32Array(this.n * S * 3);
    for (let i = 0; i < this.n - 1; i++) for (let s = 0; s < S; s++) {
      const t = (s + 1) % S, o = i * S;
      idx.push(o + s, o + S + s, o + t, o + t, o + S + s, o + S + t);
    }
    g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.BufferAttribute(this.nor, 3));
    g.setIndex(idx);
    this.mesh = new THREE.Group();
    for (const m of [material, outline]) if (m) {
      const mesh = new THREE.Mesh(g, m);
      mesh.frustumCulled = false;
      mesh.castShadow = m === material;
      this.mesh.add(mesh);
    }
    this.geo = g;
    this.fresh = true;
  }

  step(dt, caps, wind) {
    const M = this.bone.matrixWorld, { p, q } = this;
    if (this.fresh) { this.local.forEach((l, i) => { p[i].copy(l).applyMatrix4(M); q[i].copy(p[i]); }); this.fresh = false; }
    if (dt > 0) {
      for (let i = 1; i < this.n; i++) {
        a.copy(p[i]).sub(q[i]).multiplyScalar(0.94).clampLength(0, 0.15);
        q[i].copy(p[i]);
        p[i].add(a);
        p[i].y -= this.gravity * dt * dt;
        p[i].x += wind[0] * dt * dt; p[i].z += wind[2] * dt * dt;
        b.copy(this.local[i]).applyMatrix4(M); // 元の髪型へ少し戻す
        p[i].lerp(b, this.hold * (1 - i / this.n));
      }
      p[0].copy(this.local[0]).applyMatrix4(M); q[0].copy(p[0]);
      const arr = [0, 0, 0];
      for (let it = 0; it < 4; it++) for (let i = 1; i < this.n; i++) {
        a.copy(p[i]).sub(p[i - 1]);
        const d = a.length() || 1e-6;
        const s = (d - this.len[i - 1]) / d;
        if (i === 1) p[i].addScaledVector(a, -s);
        else { p[i].addScaledVector(a, -s * 0.6); p[i - 1].addScaledVector(a, s * 0.4); }
        p[i].toArray(arr); pushOut(arr, 0, caps); p[i].fromArray(arr);
      }
    }
    const t = new THREE.Vector3(), side = new THREE.Vector3(), up = new THREE.Vector3(), ref = new THREE.Vector3(1, 0, 0).transformDirection(M);
    for (let i = 0; i < this.n; i++) {
      t.copy(p[Math.min(this.n - 1, i + 1)]).sub(p[Math.max(0, i - 1)]).normalize();
      up.crossVectors(ref, t).normalize(); side.crossVectors(t, up);
      const u = i / (this.n - 1), r = this.r0 * Math.sqrt(1 - u * 0.98) * (0.75 + 0.5 * Math.sin(u * 2.6)) + this.r1 * (1 - u);
      for (let s = 0; s < this.S; s++) {
        const g = (s / this.S) * Math.PI * 2, c = Math.cos(g), k = Math.sin(g), o = (i * this.S + s) * 3;
        for (let d = 0; d < 3; d++) {
          const S = side.getComponent(d), U = up.getComponent(d);
          this.pos[o + d] = p[i].getComponent(d) + (S * c + U * k * this.flat) * r;
          this.nor[o + d] = S * c * this.flat + U * k;
        }
      }
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.normal.needsUpdate = true;
  }
}
