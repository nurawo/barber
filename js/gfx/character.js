// 骨格・IK・表情・布をまとめた3Dキャラクター。
import * as THREE from "three";
import { BONES, DIM, BUILD } from "./looks.js";
import { inkOutline } from "./materials.js";
import { Cloth, Lock } from "./soft.js";
import { basePose, mirrorPose } from "./poses.js";

const V = () => new THREE.Vector3();
const PARENT = { hips: null, spine: "hips", chest: "spine", neck: "chest", head: "neck", armL: "chest", foreL: "armL", handL: "foreL", armR: "chest", foreR: "armR", handR: "foreR", legL: "hips", shinL: "legL", footL: "shinL", legR: "hips", shinR: "legR", footR: "shinR" };

const BULK = { akemi: 0.86, toki: 0.88, baba: 1.2, hachi: 1.36, tsuru: 1.05 }; // 布の当たり判定の太さ

function restPositions(d) {
  const p = { hips: [0, d.hip, 0], spine: [0, d.spine, 0], chest: [0, d.chest, 0], neck: [0, d.neck, 0], head: [0, d.head, 0] };
  for (const [s, S] of [[1, "L"], [-1, "R"]]) {
    p["arm" + S] = [s * d.sh, d.shY, 0]; p["fore" + S] = [s * (d.sh + d.ua), d.shY, 0]; p["hand" + S] = [s * (d.sh + d.ua + d.fa), d.shY, 0];
    p["leg" + S] = [s * d.lx, d.legY, 0]; p["shin" + S] = [s * d.lx, d.legY - d.thigh, 0]; p["foot" + S] = [s * d.lx, d.legY - d.thigh - d.shin, 0];
  }
  return p;
}

export class Character {
  constructor(id) {
    this.id = id;
    this.d = DIM[id];
    this.shared = { uFlash: { value: 0 }, uFlashColor: { value: new THREE.Color(1, 1, 1) }, uRim: { value: new THREE.Color("#ff9a5c") }, uAlt: { value: 0 } };
    const look = BUILD[id](this.shared);
    const rest = restPositions(this.d);
    this.group = new THREE.Group();
    this.bones = {};
    const list = BONES.map((n) => { const b = new THREE.Bone(); b.name = n; this.bones[n] = b; return b; });
    for (const n of BONES) {
      const p = PARENT[n], r = rest[n];
      this.bones[n].position.set(...(p ? r.map((v, i) => v - rest[p][i]) : r));
      (p ? this.bones[p] : this.group).add(this.bones[n]);
    }
    this.group.updateMatrixWorld(true);
    const skel = new THREE.Skeleton(list);
    this.bones.head.scale.setScalar(this.d.headScale || 1);
    const inks = {};
    for (const { geo, mat, line } of look.parts) {
      for (const m of [mat, (inks[line] ??= inkOutline(line))]) {
        const mesh = new THREE.SkinnedMesh(geo, m);
        mesh.bind(skel, new THREE.Matrix4());
        mesh.frustumCulled = false;
        if (m === mat) { mesh.castShadow = true; mesh.receiveShadow = mat !== look.face.mat; } // 顔に腕の影を落とさない
        this.group.add(mesh);
      }
    }
    for (const [obj, bone] of look.rigid) {
      obj.position.sub(V().set(...rest[bone]));
      obj.traverse((o) => { if (o.isMesh) o.castShadow = true; });
      this.bones[bone].add(obj);
    }
    this.face = look.face;
    this.world = new THREE.Group(); // 布・髪はワールド座標で動く
    this.soft = [];
    for (const c of look.cloths) this.soft.push(new Cloth({ ...c, bone: this.bones[c.bone] }));
    for (const l of look.locks) {
      const lift = this.d.head + 0.115 - rest.head[1];
      this.soft.push(new Lock({ ...l, bone: this.bones[l.bone], points: l.points.map(([x, y, z]) => [x, y + lift, z]) }));
    }
    for (const s of this.soft) this.world.add(s.mesh);
    this.props = look.props;
    // 得物は前腕の延長に持つ(arm() で利き手へ付ける)
    if (this.props.weapon) {
      this.weaponHolder = new THREE.Group();
      this.weaponHolder.add(this.props.weapon);
      this.props.weapon.traverse((o) => { if (o.isMesh && o.material.side !== THREE.BackSide) o.castShadow = true; });
      this.arm(1);
    }
    const caps = [["legL", "shinL", 0.115, 0.09], ["legR", "shinR", 0.115, 0.09], ["shinL", "footL", 0.09, 0.075], ["shinR", "footR", 0.09, 0.075], ["hips", "chest", 0.15, 0.135], ["chest", "neck", 0.13, 0.08], ["armL", "foreL", 0.075, 0.07], ["armR", "foreR", 0.075, 0.07]];
    this.caps = caps.map(([x, y, r1, r2]) => ({ x, y, r1: r1 * (x.startsWith("arm") ? 1.2 : BULK[id]), r2: r2 * (x.startsWith("arm") ? 1.15 : BULK[id]), a: V(), b: V() }));
    this.cur = basePose(id);
    this.vel = Object.fromEntries(Object.entries(this.cur).map(([k, v]) => [k, v.map(() => 0)]));
    this.clip = null;
    this.yaw = 0;
    this.group.scale.setScalar(this.d.scale || 1);
    this.squash = 1; this.squashV = 0;
    this.expr = "";
    this.setFace("calm");
  }

  setFace(name) {
    if (this.expr === name) return;
    this.expr = name;
    this.face.mat.map = this.face.tex[name];
  }

  resetSoft() { for (const s of this.soft) s.fresh = true; }

  // choosePose の結果を体へ反映する。
  // クリップは時刻どおりの形をとり、切り替わりのずれだけを短時間で消す(キレを保ったまま滑らかにつながる)。
  // それ以外は減衰ばねで追い、少し行き過ぎてから落ち着く。
  // 向きで左右が入れ替わるので、鋏も振る側の手へ持ち替える
  arm(facing) {
    if (!this.weaponHolder || this.armed === facing) return;
    this.armed = facing;
    const h = this.weaponHolder, s = facing < 0 ? 1 : -1;
    this.bones[facing < 0 ? "handL" : "handR"].add(h);
    h.position.set(s * 0.07, 0, 0);
    h.rotation.set(0, 0, (-s * Math.PI) / 2);
  }

  animate(g, facing, dt) {
    this.arm(facing);
    const t = facing < 0 ? mirrorPose(g.pose) : g.pose, c = this.cur, vel = this.vel;
    // 回転技のあと、何周ぶんも逆回転しないよう角度をそろえる
    if (!g.clip || this.clip !== g.clip + facing) for (const [k, i] of [["hr", 1], ["fL", 3], ["fR", 3]]) c[k][i] -= Math.round((c[k][i] - t[k][i]) / (Math.PI * 2)) * Math.PI * 2;
    if (g.clip) {
      const key = g.clip + facing;
      if (this.clip !== key) { this.clip = key; this.offT = 0; this.off = {}; for (const k in t) this.off[k] = t[k].map((v, i) => c[k][i] - v); }
      this.offT += dt;
      const u = Math.max(0, 1 - this.offT / g.blend) ** 2;
      for (const k in t) for (let i = 0; i < t[k].length; i++) { const n = t[k][i] + this.off[k][i] * u; if (dt > 0) vel[k][i] = Math.max(-9, Math.min(9, (n - c[k][i]) / dt)) * 0.35; c[k][i] = n; }
    } else {
      this.clip = null;
      const n = Math.max(1, Math.ceil(dt * 120)), h = dt / n, w = g.w, d = 2 * g.z * w;
      for (let q = 0; q < n && dt > 0; q++) for (const k in t) for (let i = 0; i < t[k].length; i++) {
        vel[k][i] += ((t[k][i] - c[k][i]) * w * w - vel[k][i] * d) * h;
        c[k][i] += vel[k][i] * h;
      }
      // 足は地面より下へ行かせない
      c.fL[1] = Math.max(0, c.fL[1]); c.fR[1] = Math.max(0, c.fR[1]);
    }
    this.solve();
  }

  // 即座にその形へ
  snap(pose, facing) {
    this.arm(facing);
    const t = facing < 0 ? mirrorPose(pose) : pose;
    for (const k in t) { this.cur[k] = t[k].slice(); this.vel[k] = t[k].map(() => 0); }
    this.clip = null;
    this.solve();
  }

  solve() {
    const c = this.cur, d = this.d, { bones } = this, hunch = d.hunch || 0;
    const q = (r) => new THREE.Quaternion().setFromEuler(new THREE.Euler(r[0], r[1], r[2], "YXZ"));
    bones.hips.position.set(c.hip[0], c.hip[1] * d.hip, c.hip[2]);
    const qh = q(c.hr); bones.hips.quaternion.copy(qh);
    // 猫背のぶん背中を丸め、首で起こす
    const qs = q([c.sp[0] * 0.45 + hunch * 0.35, c.sp[1] * 0.45, c.sp[2] * 0.45]), qc = q([c.sp[0] * 0.55 + hunch * 0.65, c.sp[1] * 0.55, c.sp[2] * 0.55]);
    bones.spine.quaternion.copy(qs); bones.chest.quaternion.copy(qc);
    const qChest = qh.clone().multiply(qs).multiply(qc);
    bones.neck.quaternion.copy(q([c.hd[0] * 0.35 + hunch * 0.1, c.hd[1] * 0.35, c.hd[2] * 0.35])); bones.head.quaternion.copy(q([c.hd[0] * 0.65 - hunch * 0.95, c.hd[1] * 0.65, c.hd[2] * 0.65]));
    const chestPos = bones.hips.position.clone().add(bones.spine.position.clone().applyQuaternion(qh)).add(bones.chest.position.clone().applyQuaternion(qh.clone().multiply(qs)));
    const breathe = this.breath || 0;
    for (const [s, S] of [[1, "L"], [-1, "R"]]) {
      const sh = bones["arm" + S].position.clone().applyQuaternion(qChest).add(chestPos);
      const e = c["e" + S], T = V().set(c["h" + S][0], c["h" + S][1] + breathe, c["h" + S][2]);
      this.limb("arm" + S, "fore" + S, "hand" + S, sh, T, V().set(...e), d.ua, d.fa, V().set(s, 0, 0), V().set(0, -s, 0), qChest, c["w" + S]);
      const lg = bones["leg" + S].position.clone().applyQuaternion(qh).add(bones.hips.position);
      const f = c["f" + S], yaw = f[3], pitch = f[4];
      const ankle = d.legY - d.thigh - d.shin;
      const foot = V().set(f[0], f[1] + ankle + Math.max(0, Math.sin(pitch)) * 0.12, f[2]);
      const kneeDir = V().set(Math.sin(yaw), 0.12, Math.cos(yaw));
      const qShin = this.limb("leg" + S, "shin" + S, null, lg, foot, kneeDir, d.thigh, d.shin, V().set(0, -1, 0), V().set(1, 0, 0), qh, null);
      const qf = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, 0, "YXZ"));
      bones["foot" + S].quaternion.copy(qShin.invert().multiply(qf));
    }
  }

  // 2関節IK。戻り値は末端側の骨のルート空間姿勢
  limb(n1, n2, n3, root, target, pole, l1, l2, restD, restN, qParent, wrist) {
    const D = target.clone().sub(root);
    let len = D.length(); const max = (l1 + l2) * 0.999;
    if (len > max) len = max;
    len = Math.max(len, Math.abs(l1 - l2) + 0.04);
    D.normalize();
    const P = pole.clone().addScaledVector(D, -pole.dot(D));
    if (P.lengthSq() < 1e-5) P.set(0, 0, 1).addScaledVector(D, -D.z);
    P.normalize();
    const a = (l1 * l1 - l2 * l2 + len * len) / (2 * len), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
    const mid = D.clone().multiplyScalar(a).addScaledVector(P, h);
    const d1 = mid.clone().normalize(), d2 = D.clone().multiplyScalar(len).sub(mid).normalize();
    const N = P.clone().cross(D).normalize();
    const restM = new THREE.Matrix4().makeBasis(restD, restN, restD.clone().cross(restN)).transpose();
    const quat = (dir) => {
      const m = new THREE.Matrix4().makeBasis(dir, N, dir.clone().cross(N)).multiply(restM);
      return new THREE.Quaternion().setFromRotationMatrix(m);
    };
    const q1 = quat(d1), q2 = quat(d2);
    this.bones[n1].quaternion.copy(qParent.clone().invert().multiply(q1));
    this.bones[n2].quaternion.copy(q1.clone().invert().multiply(q2));
    if (n3) this.bones[n3].quaternion.setFromEuler(new THREE.Euler(wrist[0], wrist[1], wrist[2]));
    return q2;
  }

  // 杖を地面へまっすぐ突く(構え・歩きの間だけ)
  leanCane(on, dt) {
    if (this.id !== "tsuru") return;
    this.leanK = (this.leanK ?? 1) + ((on ? 1 : 0) - (this.leanK ?? 1)) * (1 - Math.exp(-16 * dt));
    const h = this.weaponHolder, rest = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, this.armed < 0 ? -Math.PI / 2 : Math.PI / 2));
    this.group.updateMatrixWorld(true);
    const root = this.group.getWorldQuaternion(new THREE.Quaternion()), hand = h.parent.getWorldQuaternion(new THREE.Quaternion());
    const down = root.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI - 0.1, 0, 0)));
    h.quaternion.copy(rest).slerp(hand.invert().multiply(down), this.leanK);
  }

  update(dt, wind) {
    this.group.updateMatrixWorld(true);
    for (const c of this.caps) { c.a.setFromMatrixPosition(this.bones[c.x].matrixWorld); c.b.setFromMatrixPosition(this.bones[c.y].matrixWorld); }
    // 表示の速さに関わらず1/60秒刻みで揺らす
    this.softAcc = Math.min(0.05, (this.softAcc || 0) + dt);
    const n = Math.floor(this.softAcc * 60 + 1e-3);
    this.softAcc -= n / 60;
    for (let i = 0; i < n; i++) for (const s of this.soft) s.step(1 / 60, this.caps, wind);
    if (!n && this.soft.some((s) => s.fresh)) for (const s of this.soft) s.step(0, this.caps, wind);
  }

  // 伸び縮み(着地で潰れ、踏み切りで伸びる)
  stretch(dt) {
    const n = Math.max(1, Math.ceil(dt * 120)), h = dt / n;
    for (let i = 0; i < n && dt > 0; i++) { this.squashV += ((1 - this.squash) * 420 - this.squashV * 21) * h; this.squash += this.squashV * h; }
    const k = this.d.scale || 1, y = Math.max(0.78, Math.min(1.2, this.squash));
    this.group.scale.set(k / Math.sqrt(y), k * y, k / Math.sqrt(y));
  }

  // 武器・手足の先端(軌跡用)。from/to にワールド座標を入れる
  weapon(kind, facing, from, to) {
    const flip = facing < 0;
    this.group.updateMatrixWorld(true);
    if (kind === "blade" && this.props.weapon) { const w = this.props.weapon, m = w.matrixWorld; from.fromArray(w.userData.from).applyMatrix4(m); to.fromArray(w.userData.to).applyMatrix4(m); }
    else if (kind === "foot") { const S = flip ? "L" : "R"; this.bonePos("shin" + S, from).lerp(this.bonePos("foot" + S, to), 0.45); to.set(0, -0.02, 0.17).applyMatrix4(this.bones["foot" + S].matrixWorld); }
    else { const S = (kind === "handL") !== flip ? "L" : "R"; this.bonePos("fore" + S, from).lerp(this.bonePos("hand" + S, to), 0.55); to.set(S === "L" ? 0.12 : -0.12, 0, 0).applyMatrix4(this.bones["hand" + S].matrixWorld); }
  }

  // その瞬間の姿をそのまま残した影(形は使い回し、骨だけ写し取る)
  ghost(color, dx = 0) {
    const g = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.6 }), shift = new THREE.Matrix4().makeTranslation(dx, 0, 0);
    let skel = null;
    this.group.updateMatrixWorld(true);
    this.group.traverse((o) => {
      if (!o.isSkinnedMesh || o.material.side === THREE.BackSide) return;
      if (!skel) skel = new THREE.Skeleton(o.skeleton.bones.map((b) => { const n = new THREE.Bone(); n.matrixWorld.copy(b.matrixWorld).premultiply(shift); return n; }), o.skeleton.boneInverses.map((m) => m.clone()));
      const m = new THREE.SkinnedMesh(o.geometry, mat);
      m.bind(skel, new THREE.Matrix4()); m.frustumCulled = false; g.add(m);
    });
    for (const s of this.soft) {
      const src = s.mesh.isMesh ? s.mesh : s.mesh.children[0], geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(src.geometry.attributes.position.array.slice(), 3)); geo.setIndex(src.geometry.index);
      const m = new THREE.Mesh(geo, mat); m.position.x = dx; m.frustumCulled = false; g.add(m); (g.userData.own ??= []).push(geo);
    }
    mat.side = THREE.DoubleSide;
    g.userData.free = () => { mat.dispose(); skel?.dispose(); g.userData.own?.forEach((q) => q.dispose()); };
    g.userData.mat = mat;
    return g;
  }

  bonePos(name, out = V()) { return out.setFromMatrixPosition(this.bones[name].matrixWorld); }

  setVisible(v) { this.group.visible = this.world.visible = v; }
}
