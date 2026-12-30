// 距離関数(SDF)から滑らかな人体・衣装メッシュを作り、ボーンの重みを自動で付ける。
import * as THREE from "three";

// 先細りカプセル
export const cone = (bone, a, b, r1, r2 = r1) => {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const l2 = d[0] ** 2 + d[1] ** 2 + d[2] ** 2 || 1e-9;
  return { bone, min: a.map((v, i) => Math.min(v - r1, b[i] - r2)), max: a.map((v, i) => Math.max(v + r1, b[i] + r2)),
    f: (x, y, z) => {
      const px = x - a[0], py = y - a[1], pz = z - a[2];
      const h = Math.max(0, Math.min(1, (px * d[0] + py * d[1] + pz * d[2]) / l2));
      return Math.hypot(px - d[0] * h, py - d[1] * h, pz - d[2] * h) - (r1 + (r2 - r1) * h);
    } };
};
// 楕円体。rot=[x,y,z] はラジアン
export const ell = (bone, c, r, rot = null) => {
  let m = null;
  if (rot) m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot)).transpose().elements;
  const R = Math.max(...r);
  return { bone, min: c.map((v, i) => v - (rot ? R : r[i])), max: c.map((v, i) => v + (rot ? R : r[i])),
    f: (x, y, z) => {
      let px = x - c[0], py = y - c[1], pz = z - c[2];
      if (m) [px, py, pz] = [m[0] * px + m[4] * py + m[8] * pz, m[1] * px + m[5] * py + m[9] * pz, m[2] * px + m[6] * py + m[10] * pz];
      const k0 = Math.hypot(px / r[0], py / r[1], pz / r[2]);
      const k1 = Math.hypot(px / r[0] ** 2, py / r[1] ** 2, pz / r[2] ** 2);
      return k1 < 1e-9 ? -Math.min(...r) : (k0 * (k0 - 1)) / k1;
    } };
};

const smin = (a, b, k) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};

const memo = new Map();

// prims: cone/ell の配列。cut: 引き算する形。bump: 追加の凹凸関数
export function sculpt(prims, { k = 0.05, step = 0.014, cut = [], cutK = 0.01, bump = null, spread = 0.022, clip = null } = {}) {
  const key = sculpt.scope && `${sculpt.scope}:${sculpt.n++}`;
  if (key && memo.has(key)) return memo.get(key);
  const field = (x, y, z) => {
    let d = 9;
    for (const p of prims) d = d === 9 ? p.f(x, y, z) : smin(d, p.f(x, y, z), k);
    for (const c of cut) d = -smin(-d, c.f(x, y, z), cutK);
    if (bump) d += bump(x, y, z);
    if (clip) d = Math.max(d, clip(x, y, z));
    return d;
  };
  const lo = [0, 1, 2].map((i) => Math.min(...prims.map((p) => p.min[i])) - 0.04);
  const hi = [0, 1, 2].map((i) => Math.max(...prims.map((p) => p.max[i])) + 0.04);
  const n = lo.map((v, i) => Math.ceil((hi[i] - v) / step) + 1);
  const [nx, ny, nz] = n, nxy = nx * ny;
  const grid = new Float32Array(nxy * nz).fill(1);
  // 粗く調べてから表面近くだけ細かく評価する
  const B = 4, reach = step * B * 1.1;
  for (let k0 = 0; k0 < nz; k0 += B) for (let j0 = 0; j0 < ny; j0 += B) for (let i0 = 0; i0 < nx; i0 += B) {
    const c = field(lo[0] + (i0 + 1.5) * step, lo[1] + (j0 + 1.5) * step, lo[2] + (k0 + 1.5) * step);
    const far = Math.abs(c) > reach * 1.6;
    for (let kk = k0; kk < Math.min(nz, k0 + B); kk++) for (let j = j0; j < Math.min(ny, j0 + B); j++) for (let i = i0; i < Math.min(nx, i0 + B); i++)
      grid[i + j * nx + kk * nxy] = far ? c : field(lo[0] + i * step, lo[1] + j * step, lo[2] + kk * step);
  }
  // Surface Nets
  const id = new Int32Array(nxy * nz).fill(-1), pos = [], idx = [];
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const off = [0, 1, nx, nx + 1, nxy, nxy + 1, nxy + nx, nxy + nx + 1];
  for (let z = 0; z < nz - 1; z++) for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
    const o = x + y * nx + z * nxy;
    let mask = 0;
    for (let q = 0; q < 8; q++) if (grid[o + off[q]] < 0) mask |= 1 << q;
    if (mask === 0 || mask === 255) continue;
    let sx = 0, sy = 0, sz = 0, c = 0;
    for (const [a, b] of E) {
      if (((mask >> a) & 1) === ((mask >> b) & 1)) continue;
      const ga = grid[o + off[a]], gb = grid[o + off[b]], t = ga / (ga - gb);
      sx += (a & 1) + t * ((b & 1) - (a & 1));
      sy += ((a >> 1) & 1) + t * (((b >> 1) & 1) - ((a >> 1) & 1));
      sz += (a >> 2) + t * ((b >> 2) - (a >> 2));
      c++;
    }
    id[o] = pos.length / 3;
    pos.push(lo[0] + (x + sx / c) * step, lo[1] + (y + sy / c) * step, lo[2] + (z + sz / c) * step);
  }
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; flip ? idx.push(a, c, b, a, d, c) : idx.push(a, b, c, a, c, d); };
  for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) {
    const o = x + y * nx + z * nxy, s = grid[o] < 0;
    if (s !== grid[o + 1] < 0) quad(id[o - nx - nxy], id[o - nxy], id[o], id[o - nx], !s);
    if (s !== grid[o + nx] < 0) quad(id[o - 1 - nxy], id[o - 1], id[o], id[o - nxy], !s);
    if (s !== grid[o + nxy] < 0) quad(id[o - 1 - nx], id[o - nx], id[o], id[o - 1], !s);
  }
  // 表面へ寄せて法線とボーン重みを計算
  const vn = pos.length / 3, nor = new Float32Array(pos.length), si = new Uint16Array(vn * 4), sw = new Float32Array(vn * 4);
  const e = 0.004;
  for (let v = 0; v < vn; v++) {
    let x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2], g;
    for (let it = 0; it < 2; it++) {
      g = [field(x + e, y, z) - field(x - e, y, z), field(x, y + e, z) - field(x, y - e, z), field(x, y, z + e) - field(x, y, z - e)];
      const l = Math.hypot(...g) || 1; g = g.map((q) => q / l);
      if (it === 0) { const d = Math.max(-step, Math.min(step, field(x, y, z))) * 0.8; x -= g[0] * d; y -= g[1] * d; z -= g[2] * d; }
    }
    pos[v * 3] = x; pos[v * 3 + 1] = y; pos[v * 3 + 2] = z;
    nor.set(g, v * 3);
    const near = new Map();
    for (const p of prims) { const d = p.f(x, y, z); if (!near.has(p.bone) || near.get(p.bone) > d) near.set(p.bone, d); }
    const top = [...near].sort((a, b) => a[1] - b[1]).slice(0, 4), d0 = top[0][1];
    const w = top.map(([, d]) => Math.exp(-(d - d0) / spread)), sum = w.reduce((a, b) => a + b, 0);
    top.forEach(([b], q) => { si[v * 4 + q] = b; sw[v * 4 + q] = w[q] / sum; });
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  geo.setAttribute("skinIndex", new THREE.BufferAttribute(si, 4));
  geo.setAttribute("skinWeight", new THREE.BufferAttribute(sw, 4));
  geo.setIndex(idx);
  if (key) memo.set(key, geo);
  return geo;
}

// 正面(テクスチャ左半分)と背面(右半分)から投影するUV。box=[x0,y0,x1,y1]
export function projectUV(src, box) {
  const g = src.toNonIndexed(), p = g.attributes.position, nr = g.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let t = 0; t < p.count; t += 3) {
    const back = nr.getZ(t) + nr.getZ(t + 1) + nr.getZ(t + 2) < 0;
    for (let v = t; v < t + 3; v++) {
      const u = Math.max(0.004, Math.min(0.996, (p.getX(v) - box[0]) / (box[2] - box[0])));
      uv[v * 2] = u * 0.5 + (back ? 0.5 : 0);
      uv[v * 2 + 1] = (p.getY(v) - box[1]) / (box[3] - box[1]);
    }
  }
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  return g;
}

// projectUV と同じ座標系(メートル)で描けるテクスチャを作る。draw(ctx, side)
export function paint(box, res, draw) {
  const w = Math.round((box[2] - box[0]) * res), h = Math.round((box[3] - box[1]) * res);
  const c = document.createElement("canvas");
  c.width = w * 2; c.height = h;
  const g = c.getContext("2d");
  for (const side of ["front", "back"]) {
    g.save();
    g.beginPath(); g.rect(side === "front" ? 0 : w, 0, w, h); g.clip();
    g.setTransform(res, 0, 0, -res, (side === "front" ? 0 : w) - box[0] * res, box[3] * res);
    draw(g, side);
    g.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
