// 3D描画とカメラ演出。勝敗のルールは持たず、Game の状態を読むだけ。
import * as THREE from "three";
import { State } from "./fighter.js";
import { CHAR_IDS } from "./data/chars.js";
import { GROUND_Y, VIEW_W, STOP_FRAMES, CAST_FRAMES, WARP_FRAMES } from "./config.js";
import { Character } from "./gfx/character.js";
import { choosePose, sampleClip, mirrorPose, WALK_RATE, moveType, TRAIL_OF } from "./gfx/poses.js";
import { buildStage } from "./gfx/stage.js";
import { makePost } from "./gfx/post.js";
import { FX } from "./gfx/fx.js";

const S = 0.0175; // 論理ピクセル→メートル
const wx = (x) => (x - VIEW_W / 2) * S;
const toWorld = (x, y, z = 0) => new THREE.Vector3(wx(x), (GROUND_Y - y) * S, z);
const pick = (a) => a[(Math.random() * a.length) | 0];
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const TRAIL_COLOR = { akemi: "#ffc2d8", toki: "#ff9db8", baba: "#e8f7ff", hachi: "#dcffc8", tsuru: "#ffe08a" };
// 描き文字: 動きの型ごと。使い手だけの文字があればそちらを優先
const WORDS = {
  palm: ["パシッ", "ペシッ"], palmR: ["ペシッ", "ピシャッ"], pinch: ["ピンッ"], stone: ["ズシッ…！"], lift: ["どっこい！"], slide: ["スィーッ！"], backhand: ["バシィッ"], upslash: ["シャッ"], overhead: ["ズドン！"], roundhouse: ["ズバァン！"], kickF: ["ドカッ"], airkick: ["ベチィン"], airslash: ["ザシュッ"], airUp: ["カッ"], smash: ["ドゴォン！"],
  hip: ["ボヨン！"], headbutt: ["ゴチンッ！"], whirl: ["バシ"], stomp: ["ズシン！"], thrust: ["トスッ"], tackle: ["ドンッ"], kickUp: ["スパァン！"], flurry: ["ペチ"], spin: ["ブォン！"],
};
const OWN_WORDS = {
  akemi: { spin: ["カァン！"], overhead: ["クワァン！"], backhand: ["コンッ"], smash: ["グワァン！"], upslash: ["カーン！"] },
  baba: { overhead: ["ジャキン！"], upslash: ["シャキッ"], spin: ["チョキン！"], thrust: ["ザクッ"], whirl: ["チョキ"] },
  hachi: { overhead: ["ボッコン！"], backhand: ["ボコッ"], upslash: ["ドゴッ"], smash: ["ボグシャッ！"] },
  tsuru: { backhand: ["コツン"], spin: ["ポカン！"], thrust: ["ツン！"], upslash: ["カコン"] },
};
const SHOT_WORDS = { ume: ["すっぱぁ！"], shiitake: ["ポコッ"], chagara: ["バサッ"], mame: ["パラッ"], shinbun: ["クシャッ"] };
const SEASON = [["さ！", "#fff6e6"], ["し！", "#e6f4ff"], ["す！", "#f6ffd0"], ["せ！", "#e8a86a"]]; // 砂糖・塩・酢・醤油
const STATUS = { sour: ["すっぱい", "#ff9ab0"], heavy: ["重い", "#d9b98a"], blind: ["見えん", "#ece6d6"] };
const SPECIAL_WORDS = { slip: ["つるんっ！"], counterStrike: ["チョッキン！！"], timeBurst: ["ドッスン！！"], superQuake: ["ズズゥン！！"], superVanish: ["トンッ！！"] };

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.cinematic = true;
    this.debug = false;
    this.shake = 0;
    this.time = 0;
    this.last = performance.now();
    this.coarse = matchMedia("(pointer: coarse)").matches;
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
    this.gl.shadowMap.enabled = true;
    this.gl.shadowMap.type = THREE.PCFSoftShadowMap;
    this.gl.toneMapping = THREE.NoToneMapping;
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog("#a03a3c", 24, 62);
    this.camera = new THREE.PerspectiveCamera(34, 16 / 9, 0.1, 140);
    this.pool = new Map();
    this.slots = [null, null];
    this.cam = { p: new THREE.Vector3(0, 1.6, 8), t: new THREE.Vector3(0, 1.1, 0), fov: 34, cut: true, shot: "" };
    this.fxState = { radial: 0, lines: 0, flash: 0, impact: 0, stop: 0, r: 0, rT: 0, punch: 0, punchDir: 1 };
    this.vis = [this.freshVis(), this.freshVis()];
    this.quality = 1; // 重い端末では自動で下げる
    this.slow = 0;
    this.portraits = {};
  }

  freshVis() { return { state: "", attackId: -1, swung: false, koT: 0, dust: 0, jitter: 0, stepT: 0 }; }

  // 重い処理を小分けにして進捗を知らせる。造形は選ばれている2人だけ先に作る
  async load(progress, ids) {
    const wait = () => new Promise((r) => setTimeout(r, 16));
    progress(0.08, "商店街を開けています"); await wait();
    this.stage = buildStage(); this.scene.add(this.stage.root);
    this.fx = new FX(this.scene);
    progress(0.3, "一人目が腰を上げています"); await wait();
    this.character(ids[0], 0);
    progress(0.6, "二人目が身支度をしています"); await wait();
    this.character(ids[1], 1);
    progress(0.85, "提灯に灯を入れています"); await wait();
    for (const id of CHAR_IDS) this.portraits[id] = `img/${id}.jpg`;
    this.post = makePost(this.gl, this.scene, this.camera, 4);
    this.resize();
    progress(0.94, "まもなく開店"); await wait();
    this.gl.compile(this.scene, this.camera);
    progress(1, "開店");
  }

  typeOf(id, move) { return moveType(id, move) || move; }

  character(id, slot) {
    const key = id + slot;
    if (!this.pool.has(key)) {
      const c = new Character(id);
      this.pool.set(key, c);
      this.scene.add(c.group, c.world);
      c.setVisible(false);
    }
    return this.pool.get(key);
  }

  resize() {
    const w = Math.max(1, this.canvas.clientWidth || innerWidth), h = Math.max(1, this.canvas.clientHeight || innerHeight);
    this.w = w; this.h = h;
    const dpr = Math.min(devicePixelRatio || 1, this.coarse ? 1.6 : 1.75) * this.quality;
    this.gl.setPixelRatio(dpr); this.gl.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.portrait = h > w * 1.05;
    // 縦画面では下側を操作ボタンに空ける
    if (this.portrait) this.camera.setViewOffset(w, h, 0, h * 0.09, w, h); else if (this.coarse) this.camera.setViewOffset(w, h, 0, h * 0.1, w, h); else this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
    if (this.post) { this.post.comp.setPixelRatio(dpr); this.post.comp.setSize(w, h); this.post.u.uPx.value = dpr; }
    this.cam.cut = true;
  }

  // ---- Game から呼ばれる演出 ----
  clearEffects() {
    this.fx?.clear(); this.shake = 0;
    Object.assign(this.fxState, { radial: 0, lines: 0, flash: 0, impact: 0, stop: 0, r: 0, rT: 0, punch: 0, punchDir: 1 });
    this.big = null; this.vis = [this.freshVis(), this.freshVis()]; this.cam.cut = true;
    for (const c of this.pool.values()) c.resetSoft();
  }
  onRound() { this.cam.cut = true; }
  onEnd() { this.stage.cheer(1); }

  hitPoint(f, h = 0.74) { return toWorld(f.x + f.facing * 15, f.feetY - 96 * h, 0.12); }

  fxHit(ev) {
    const { attacker: a, defender: d, move } = ev, heavy = ev.type === "hitHeavy", dir = Math.sign(d.x - a.x) || a.facing;
    const p = this.hitPoint(d, ["upslash", "kickUp"].includes(this.typeOf(a.charId, move.id)) ? 0.95 : 0.76), power = move.id === "counterStrike" || move.id === "timeBurst" || (move.id.startsWith("super") && heavy) ? 2.4 : heavy ? 1.7 : 0.8;
    this.fx.impact(p, power, dir);
    const type = this.typeOf(a.charId, move.id), beat = move.id === "superRush" && !move.last ? SEASON[a.multiIndex >> 1] : null, txt = move.last ? (move.id === "superRush" ? "味噌は最後！！" : "ドッカァン！") : beat ? beat[0] : pick(SHOT_WORDS[ev.projectile && move.id === "projectile" ? ev.projectile.kind : ""] || SPECIAL_WORDS[move.id] || OWN_WORDS[a.charId]?.[type] || WORDS[type] || ["バシッ"]);
    if (ev.armored) this.fx.word("効かぬ", p.clone().add(new THREE.Vector3(0, 0.7, 0)), { size: 0.6, color: "#d8f0c0" });
    else if (beat) { if (a.multiIndex % 2 === 0) this.fx.word(beat[0], p.clone().add(new THREE.Vector3(-dir * 0.5 + (a.multiIndex >> 1) * 0.3 * dir, 0.6 + (a.multiIndex >> 1) * 0.08, 0)), { size: 0.72, color: beat[1], life: 0.42 }); }
    else if (ev.projectile?.kind === "mame" && ev.projectile.n % 2) { /* 豆は1粒おきに */ }
    else if (heavy || Math.random() < 0.6) this.fx.word(txt, p.clone().add(new THREE.Vector3(-dir * 0.35, heavy ? 0.62 : 0.55, 0)), { size: heavy ? 0.62 + power * 0.1 : 0.5, color: heavy ? "#ff5a2c" : "#ffcf3f", life: heavy ? 0.85 : 0.5 });
    const F = this.fxState;
    F.radial = Math.max(F.radial, heavy ? 0.075 : 0.015);
    if (heavy) { if (power > 2) F.impact = 0.034; F.lines = Math.max(F.lines, 0.6); this.stage.cheer(0.75); }
    F.punch = Math.max(F.punch, heavy ? 1 : move.id === "light2" ? 0.5 : 0.28); F.punchDir = dir;
    if (move.id === "superRush" && move.last) this.fx.miso(p, dir);
    this.focus(p);
  }
  fxGuard(ev) { const d = ev.defender; this.fx.guard(this.hitPoint(d, 0.78).add(new THREE.Vector3(d.facing * 0.32, 0, 0.1)), d.facing); if (Math.random() < 0.5) this.fx.word("ガキン", this.hitPoint(d, 1.15), { size: 0.55, color: "#7cc4ff", life: 0.45 }); }
  fxCounter(ev) {
    const d = ev.defender; this.big = { f: d, t: 0, shut: -1 };
    this.fxState.flash = 0.5; this.fxState.lines = 1; this.focus(toWorld(d.x, d.feetY - 80));
    this.fx.ring(this.hitPoint(d, 0.8), 3.4, "#ffd36b", 0.5); this.stage.cheer(1);
  }
  fxSuper(f) {
    const F = this.fxState; F.flash = 0.35; F.lines = 1; this.focus(toWorld(f.x, f.feetY - 80));
    this.fx.ring(this.hitPoint(f, 0.6), 3.2, f.char.accent, 0.55); this.stage.cheer(1);
    
  }
  puff(f, n = 7) { const p = toWorld(f.x, f.feetY - 50); this.fx.spark(p, n, 1.4, "#c7a6ff", 0, -2); this.fx.dust(new THREE.Vector3(p.x, p.y, 0.2), 4); }
  fxNamed(f) { const p = toWorld(f.x, f.feetY - 110); this.fx.ring(p, 1.8, f.char.accent, 0.4); this.stage.cheer(0.9); this.namedAt = this.time; }
  fxLand(f, kind) { const p = new THREE.Vector3(wx(f.x), 0.1, 0); this.fx.dust(p, kind === "slam" ? 10 : 6); if (kind === "wall") { this.fx.word("ドンッ！", p.clone().setY(1.1), { size: 0.8, color: "#9fe8c0" }); this.fx.ring(p.clone().setY(0.8), 2.4, "#9fe8c0", 0.35); } if (kind === "slam") { this.fx.ring(p.clone().setY(0.05), 3.2, "#ffd98a", 0.35, true); this.fx.word("ドゴン！", p.clone().setY(0.9), { size: 0.75, color: "#ff8a3c" }); } }
  fxShout(f, text) { this.fx.word(text, toWorld(f.x, f.feetY - 118, 0.2), { size: 0.62, color: "#ffcf3f", life: 0.8, tilt: 0.06 }); }
  fxThud(ev) { this.fx.dust(new THREE.Vector3(wx(ev.x), 0.1, 0.1), 4); }
  fxClash(ev) { const p = toWorld(ev.x, ev.y, 0.2); this.fx.impact(p, 0.9, 0); this.fx.word("キィン", p.clone().add(new THREE.Vector3(0, 0.6, 0)), { size: 0.7, color: "#bfe6ff" }); }
  fxShoot(f) { if (f.char.special === "mame") this.fxShout(f, "鬼は外！"); this.fx.ring(toWorld(f.x + f.facing * 46, f.feetY - 66), 0.8, "#fff0c0", 0.2); }
  fxStop(owner) {
    const F = this.fxState; F.stop = 1; F.r = 0; F.rT = 2.6; F.flash = 0.35; this.stopOwner = owner;
    this.focus(toWorld(owner.x, owner.feetY - 60)); this.stage.cheer(0.2);
    this.fx.ring(toWorld(owner.x, GROUND_Y - 3), 9, "#ffd36b", 0.8, true);
  }
  fxStopHit(d, n) { const p = this.hitPoint(d, 0.6 + (n % 3) * 0.16); this.fx.impact(p, 0.5, 0); this.shake = Math.max(this.shake, 3); }
  fxResume() { const F = this.fxState; F.rT = 0; F.flash = 0.45; F.radial = 0.1; }
  fxKO(x) { const F = this.fxState; F.flash = 0.35; F.lines = 1; F.radial = 0.16; this.stage.cheer(1); this.fx.dust(new THREE.Vector3(wx(x), 0.1, 0), 8); }
  focus(p) { const v = p.clone().project(this.camera); this.post?.u.uC.value.set(v.x * 0.5 + 0.5, v.y * 0.5 + 0.5); }

  // ---- 毎フレーム ----
  draw(game) {
    const now = performance.now(), raw = (now - this.last) / 1000; this.last = now;
    if (!this.post) return;
    const real = Math.min(raw, 0.05);
    this.autoQuality(raw, game);
    const live = game.paused ? 0 : real;
    const slowmo = game.mode === "end" ? (game.endSteps < 55 ? 0.28 : 1) : 1;
    this.time += live;
    const stopped = game.stopFrames > 0 || (game.freeze > 0 && game.freezeActor?.char.knowl === "stop" && this.fxState.stop > 0);
    const fx = game.effectsEnabled !== false;

    // キャラクター
    game.fighters.forEach((f, i) => {
      let dt = live * slowmo;
      if (game.freeze > 0) dt = game.freezeActor === f ? live : 0;
      else if (game.hitStop > 0 && game.mode !== "end") dt = 0;
      else if (game.stopFrames > 0 && game.stopOwner !== f) dt = 0;
      this.drawFighter(game, f, i, dt, live);
    });
    for (const [k, c] of this.pool) if (!this.slots.includes(c) && c.group.visible) c.setVisible(false);

    this.updateBig(game, live);
    this.fx.syncShots(game.projectiles, (x, y) => toWorld(x, y, 0.05), this.time, stopped || game.freeze > 0);
    this.fx.update(game.freeze > 0 || !stopped ? live * slowmo : live * 0.6, game.hitStop > 0 && game.mode === "fight" ? live * 0.25 : live * slowmo);
    this.stage.tick(this.time, stopped ? 0 : live * slowmo);

    this.direct(game, live, fx);
    this.updateScreen(game, live, fx);
    this.post.comp.render(real);
  }

  drawFighter(game, f, i, dt, live) {
    const c = this.character(f.charId, i), v = this.vis[i];
    if (this.slots[i] !== c) { this.slots[i]?.setVisible(false); this.slots[i] = c; c.setVisible(true); c.resetSoft(); }
    c.setVisible(true);
    c.shared.uAlt.value = i === 1 && game.fighters[0].charId === f.charId ? 1 : 0;
    const ex = {}, side = i === 0 ? 1 : -1;
    // 60分の1秒ごとの位置を、表示の瞬間に合わせて補間する
    const running = game.advanced && !game.paused && game.hitStop === 0 && game.freeze === 0 && (game.stopFrames === 0 || game.stopOwner === f) && game.mode === "fight";
    const al = running && f.px !== null && Math.abs(f.x - f.px) < 60 ? Math.min(1, (game.acc || 0) * 60) : 1;
    ex.alpha = al;
    let x = wx(f.px === null ? f.x : f.px + (f.x - f.px) * al), y = (f.py + (f.y - f.py) * al) * S, z = 0, yaw = f.facing * Math.PI * 0.47;

    if (game.mode === "title" || game.mode === "help") { ex.cue = "show"; ({ x, z } = this.titleSpot(i)); y = 0; yaw = side * 0.42; }
    else if (game.mode === "result" || (game.mode === "end" && game.endSteps > 96)) { if (f.state !== State.KO && this.winner(game) !== 1 - i) { if (!v.laughed) { v.laughed = true; this.audio?.laugh(f.charId); } ex.cue = "win"; yaw = f.facing * 0.75; } }
    else if (game.mode === "fight" && game.introSteps < game.introLength - 72 && game.round === 1 && !game.practice) { ex.cue = "show"; yaw = f.facing * 0.6; ex.face = game.introSteps % 105 > 40 ? "fierce" : "calm"; }
    if (game.freeze > 0 && game.freezeActor === f) { ex.cue = "cast"; yaw = f.facing * 0.95; ex.face = game.freeze > 30 ? "shut" : "shout"; }

    // KO: 山なりに吹き飛んで倒れる
    if (f.state === State.KO) {
      v.koT += dt * (game.mode === "end" ? 1 : 0.5);
      const u = Math.min(1, v.koT / 0.55), back = -f.facing;
      ex.air = u < 0.72;
      x = Math.max(-8.4, Math.min(8.4, x + back * 1.5 * Math.min(1, v.koT / 0.7))); y = Math.max(0, Math.sin(Math.PI * Math.min(1, u * 1.02)) * 0.85 + (v.koT > 0.55 && v.koT < 0.8 ? Math.sin((v.koT - 0.55) / 0.25 * Math.PI) * 0.13 : 0));
      if (u >= 1 && !v.landed) { v.landed = true; this.fx.dust(new THREE.Vector3(x, 0.1, 0), 10); this.audio?.play("fall"); c.squashV -= 3; this.fx.word("ドサッ", new THREE.Vector3(x, 0.9, 0.3), { size: 0.7, color: "#e8d8c4" }); this.shake = Math.max(this.shake, 6); }
    } else { v.koT = 0; v.landed = false; }

    const hold = game.hitStop > 0 && game.mode === "fight";
    if (hold && f.state === State.HIT_STUN) x += (game.hitStop % 2 ? 1 : -1) * 0.012 * Math.min(6, game.hitStop); // 細かい震えを減衰させる
    // つるの瞬間移動: 途中だけ姿が消える
    const gone = f.state === State.VANISH && f.stateTimer > 4 && f.stateTimer < WARP_FRAMES - 4 && game.freeze === 0;
    if (f.state === State.VANISH && v.vanX === undefined && game.freeze === 0) { v.vanX = wx(f.x); if (f.vanishTo === "behind") this.fx.ghosts(c, [[0, "#ff8a3c", 0.75]]); }
    if (gone !== !!v.gone) { v.gone = gone; if (f.vanishTo !== "behind") this.puff(f); if (!gone) { c.resetSoft(); v.arrive = f.vanishTo === "behind"; } }
    if (f.state !== State.VANISH) v.vanX = undefined;
    c.setVisible(!gone);
    v.stepT += dt;
    // 足音
    if (f.state === State.WALK && game.mode === "fight") { const n = Math.floor((v.stepT * WALK_RATE) / Math.PI); if (n !== v.foot) { v.foot = n; this.audio?.play("step"); } }
    const g = choosePose(f, f.charId, v.stepT, ex);
    c.breath = 0;
    c.setFace(g.face);
    let dy = yaw - c.yaw; if (Math.abs(dy) > 9 || this.cam.cut) c.yaw = yaw; else c.yaw += dy * (1 - Math.exp(-(ex.cue ? 12 : 22) * dt));
    c.group.position.set(x, y, z); c.group.rotation.y = c.yaw;
    const face = ex.cue && Math.abs(c.yaw) < 1.2 && !(game.freeze > 0) ? (i === 0 || game.mode !== "title" ? f.facing : -1) : f.facing;
    if (!v.init) { c.snap(g.pose, face); v.init = true; }
    // ヒットストップ中も、当たった形へ入りきるまでは動かす(当たり負けの形がはっきり見える)
    else if (dt > 0) c.animate(g, face, dt);
    else if (hold && g.clip) c.animate(g, face, live);
    c.leanCane(!f.move && [State.IDLE, State.WALK, State.LAND].includes(f.state) && ex.cue !== "win" && ex.cue !== "cast", dt || 0.001);
    this.trailFx(f, c, g, v, dt, face);
    c.stretch(dt || (hold ? live * 0.5 : 0));
    if (c.props.scissors) {
      const fr = f.attackFrame, cut = f.state === State.ATTACK && f.moveId === "heavy", tgt = cut ? (fr < 13 ? 0.52 : 0.02) : f.moveId === "counterStrike" ? 0.03 : f.state === State.COUNTER ? 0.5 : ex.cue === "win" ? 0.3 : 0.1 + Math.max(0, Math.sin(this.time * 2.2)) ** 6 * 0.14;
      v.open = damp(v.open ?? 0.2, tgt, 26, dt); c.props.scissors.userData.open(v.open);
    }
    const w = Math.sin(this.time * 0.7) * 0.5 + 0.9;
    c.update(dt || (hold ? live * 0.25 : 0), [w, 0, Math.sin(this.time * 1.1) * 0.5]);
    // 被弾の白抜き・知恵袋構えの金色
    if (live > 0 && f.flash > 0) f.flash -= live * 60;
    const parry = f.counterWindowActive, sh = c.shared;
    sh.uFlashColor.value.set(parry || f.state === State.CAST ? "#ffcf5a" : "#fff6e6");
    sh.uFlash.value = f.flash > 3 ? 0.8 : parry ? 0.35 + 0.2 * Math.sin(this.time * 40) : f.state === State.CAST ? 0.12 + 0.1 * Math.sin(this.time * 20) : 0;
    // 背後へ現れた瞬間、来た道に夕焼け色の残像を並べる
    if (v.arrive && !gone) { v.arrive = false; const to = wx(f.x), back = (v.vanX ?? to) - to; this.fx.ghosts(c, [[back * 0.24, "#ffb347", 0.5], [back * 0.5, "#ff7a45", 0.6], [back * 0.76, "#d8456a", 0.7]]); }
    if (f.moveId === "rush" && f.char.wisdom.includes("燕") && dt > 0 && f.attackFrame > 6 && f.attackFrame < 20 && f.attackFrame % 4 === 0 && v.sw !== f.attackFrame) { v.sw = f.attackFrame; this.fx.ghosts(c, [[-f.facing * 0.1, ["#ff7a45", "#ffb347", "#d8456a"][(f.attackFrame / 4) % 3 | 0], 0.32]]); }
    this.props(game, f, i, c);
    this.motionFx(game, f, i, c, v, dt);
  }

  // 使う瞬間だけの道具、蚊帳、頭上の札
  props(game, f, i, c) {
    const type = f.moveId && moveType(f.charId, f.moveId), held = this.fx.held[i], fight = game.mode === "fight" || game.mode === "end";
    for (const [k, o] of Object.entries(held)) o.visible = fight && type === k && c.group.visible && f.attackFrame < f.move.startupFrames + f.move.activeFrames + 16;
    const L = c.bonePos("handL"), R = c.bonePos("handR");
    if (held.stone.visible) held.stone.position.copy(L).add(R).multiplyScalar(0.5).add(new THREE.Vector3(f.facing * 0.1, 0.02, 0));
    if (held.lift.visible) held.lift.position.copy(L).add(R).multiplyScalar(0.5).add(new THREE.Vector3(f.facing * 0.06, 0.12, 0));
    if (held.pinch.visible) { const S2 = f.facing < 0 ? "R" : "L", h = c.bonePos("hand" + S2), e = c.bonePos("fore" + S2); held.pinch.position.copy(h); held.pinch.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), h.clone().sub(e).normalize()); }
    if (c.props.weapon) c.props.weapon.visible = !(held.lift.visible || held.stone.visible || type === "slide");
    this.fx.net(i, fight && f.char.knowl === "parry" && [State.GUARD, State.GUARD_STUN, State.COUNTER].includes(f.state) && (f.state !== State.COUNTER || f.counterPhase < 20) ? 1 : 0, c.group.position.x, c.group.position.y, f.facing);
    const pickled = game.stopFrames > 0 && game.stopOwner !== f, st = f.status && STATUS[f.status.kind];
    const head = c.bonePos("head").add(new THREE.Vector3(0, 0.52, 0.3));
    if (fight && pickled) this.fx.tag(i, "漬かり中", "#d8cfae", head); else if (fight && st && f.state !== State.KO) this.fx.tag(i, st[0], st[1], head); else this.fx.tag(i, null);
  }

  // 振りの速い区間だけ、コマの間も細かく補って軌跡を描く
  trailFx(f, c, g, v, dt, face) {
    const tr = f.move && TRAIL_OF[moveType(f.charId, f.moveId)], spec = tr && [tr[0], f.moveId === "counterStrike" || f.moveId.startsWith("super") ? "#ffd36b" : TRAIL_COLOR[f.charId], tr[1]];
    const S0 = f.move?.startupFrames, on = spec && g.clip && g.time > S0 - (S0 > 10 ? 4 : 3) && g.time < S0 + f.move.activeFrames + 3 && f.state !== State.KO;
    if (!on) { if (v.trail) { v.trail.done = true; v.trail = null; } v.trailT = null; return; }
    if (!v.trail || v.trailId !== f.attackId) { if (v.trail) v.trail.done = true; v.trail = this.fx.trail(spec[1], spec[2]); v.trailId = f.attackId; v.trailT = Math.max(0, g.time - 1); }
    if (dt <= 0 || g.time <= v.trailT) return;
    const A = new THREE.Vector3(), Z = new THREE.Vector3(), keep = c.cur, n = Math.min(10, Math.max(2, Math.ceil((g.time - v.trailT) * 5)));
    for (let q = 1; q <= n; q++) {
      const p = sampleClip(g.keys, v.trailT + ((g.time - v.trailT) * q) / n, g.lead);
      c.cur = face < 0 ? mirrorPose(p) : p;
      c.solve(); c.weapon(spec[0], face, A, Z); v.trail.add(A, Z);
    }
    c.cur = keep; c.solve(); v.trailT = g.time;
  }

  // 状態の変わり目で残像・土煙を出す
  motionFx(game, f, i, c, v, dt) {
    if (dt <= 0) return;
    const at = new THREE.Vector3(wx(f.x), f.y * S, 0), d = f.facing;
    if (f.attackId !== v.attackId || !f.move) { v.attackId = f.attackId; v.swung = false; }
    const pan = (wx(f.x) - this.cam.t.x) / 6, slow = f.move && f.move.startupFrames > 10, type = f.moveId && moveType(f.charId, f.moveId);
    if (f.move && !v.swung && f.attackFrame >= f.move.startupFrames - (slow ? 5 : 4) && f.moveId !== "special") { v.swung = true; this.audio?.swing(type, f.charId, pan); }
    if ((type === "overhead" || type === "stomp" || type === "tackle" || type === "stone") && f.attackFrame === f.move.startupFrames + 1 && v.stomp !== f.attackId) { v.stomp = f.attackId; this.fx.dust(at.clone().setY(0.1).add(new THREE.Vector3(d * 0.7, 0, 0)), 5); this.shake = Math.max(this.shake, 3.5); if (f.moveId === "superQuake") { this.audio?.play("quake"); this.shake = 14; this.fx.quake(at.x, d); this.fx.beans(at.x + d * 0.6, 22, 1.15); } else if (f.charId === "hachi") this.fx.beans(at.x + d * 0.5, 8, 0.7); }
    if (f.state !== v.state) {
      if (f.state === State.GUARD && f.char.knowl === "parry") this.audio?.play("net");
      if (f.state === State.VANISH) this.audio?.play("vanish");
      if ([State.LAND, State.DASH, State.BACKDASH].includes(f.state)) this.fx.dust(at.clone().setY(0.1), 4, f.state === State.DASH ? -d : 0);
      if (f.state === State.LAND) { c.squashV -= 4.2; this.audio?.play("land"); }
      if (f.state === State.DASH || f.state === State.BACKDASH) this.audio?.play("dash");
      if ((v.state === State.IDLE || v.state === State.WALK || v.state === State.DASH) && f.state === State.JUMP) { this.fx.dust(at.clone().setY(0.1), 3); c.squashV += 3.4; this.audio?.play("jump"); }
      v.state = f.state;
    }
    // 吹き飛ばされて着地したら土煙
    if (f.state === State.HIT_STUN) { if (f.y > 4) v.air = true; else if (v.air) { v.air = false; this.fx.dust(at.clone().setY(0.1), 6, -d); c.squashV -= 3; this.audio?.play("land"); } else if (Math.abs(f.kbVx) > 2 && Math.random() < 0.3) this.fx.dust(at.clone().setY(0.08), 1, -d); } else v.air = false;
    if (f.state === State.CAST && Math.random() < 0.6) this.fx.spark(at.clone().add(new THREE.Vector3((Math.random() - 0.5) * 1.4, 0.1, (Math.random() - 0.5) * 0.8)), 1, 0.3, "#ffcf5a", 0, -5);
    if (f.canKnowL() && f.state !== State.KO && Math.random() < 0.16) this.fx.spark(at.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.7, 0.2, 0)), 1, 0.2, "#ffcf5a", 0, -3);
  }

  // 大鋏・砂時計・時輪
  updateBig(game, dt) {
    const m = this.fx.bigMats, b = this.big, big = this.fx.big;
    if (b) {
      b.t += dt; const f = b.f, d = f.facing;
      const struck = game.freeze === 0 && f.state === State.COUNTER_STRIKE && f.attackFrame >= f.move.startupFrames - 1;
      if ((struck || (game.freeze === 0 && f.state !== State.COUNTER_STRIKE)) && b.shut < 0) b.shut = 0;
      if (b.shut >= 0) b.shut += dt;
      const s = Math.max(0, b.shut), inn = Math.min(1, b.t / 0.35), k = 1 - (1 - inn) ** 3, snap = Math.min(1, s / 0.07);
      big.visible = true;
      big.position.set(wx(f.x) - d * (1.7 - k * 0.7 - snap * 1.5), 1.75, -0.75);
      big.rotation.set(0, 0, -d * (Math.PI / 2 - (1 - k) * 0.9));
      big.userData.open(0.05 + k * 0.42 * (1 - snap));
      const o = k * (s > 0.16 ? Math.max(0, 1 - (s - 0.16) / 0.3) : 1) * 0.9; for (const x of Object.values(m)) x.opacity = o;
      if (s > 0.5) { this.big = null; big.visible = false; }
    }
    const F = this.fxState, dial = this.fx.dial, hg = this.fx.hg, caster = game.fighters.find((f) => f.state === State.CAST), on = game.stopFrames > 0;
    const own = on ? game.stopOwner : caster, target = on ? 0.95 : caster ? (caster.stateTimer / CAST_FRAMES) * 0.7 : 0;
    dial.material.opacity = damp(dial.material.opacity, target, 12, dt);
    if (own) { dial.position.x = game.freeze > 0 || caster ? wx(own.x) : dial.position.x; dial.scale.setScalar(on ? 1.35 : 0.65); }
    dial.rotation.z = on ? Math.round((game.stopFrames / STOP_FRAMES) * 24) / 24 * Math.PI : -this.time * 2;
    const ho = game.freeze > 0 && on ? 1 : 0; this.hgO = damp(this.hgO || 0, ho, 10, dt); hg.visible = this.hgO > 0.02;
    if (hg.visible && this.stopOwner) { hg.position.set(wx(this.stopOwner.x) - this.stopOwner.facing * 0.9, 2.0, -1.5); hg.scale.setScalar(1.9 * (0.6 + this.hgO * 0.4)); const u = 1 - game.freeze / 62; hg.rotation.set(0.12, this.time * 0.6, Math.PI * (1 - (1 - Math.min(1, u * 1.6)) ** 3)); for (const x of Object.values(this.fx.hgMats)) x.opacity = this.hgO * 0.65; this.fx.hgMats.glass.opacity *= 0.3; }
  }

  winner(game) { const o = game.mode === "result" ? game.wins[0] - game.wins[1] : { win: 1, lose: -1 }[game.pendingOutcome] || 0; return o > 0 ? 0 : o < 0 ? 1 : -1; }
  titleSpot(i) { const s = i === 0 ? -1 : 1; return this.portrait ? { x: s * 0.52, z: i * -0.35 } : { x: 1.0 + s * 0.8, z: i * -0.3 }; }

  // ---- カメラ ----
  direct(game, dt, fx) {
    const c = this.cam, [a, b] = game.fighters, p = new THREE.Vector3(), t = new THREE.Vector3(), por = this.portrait;
    let fov = por ? 56 : 34, k = 6, shot = game.mode;
    const T = this.time, close = (f, az, dist, h, ly, off = 0) => { const x = wx(f.x), d = dist * (por ? 1.3 : 1); const tall = { akemi: 1.02, toki: 1.03, baba: 0.97, hachi: 0.98, tsuru: 0.76 }[f.charId]; t.set(x + off * (por ? 0 : 1), ly * tall + f.y * S, 0); p.set(x + f.facing * Math.sin(az) * d, h * tall + f.y * S, Math.cos(az) * d); fov = por ? 44 : 30; };
    const wide = () => {
      const x = (wx(a.x) + wx(b.x)) / 2, sep = Math.abs(wx(a.x) - wx(b.x)), hi = Math.max(a.y, b.y) * S;
      const tn = Math.tan(THREE.MathUtils.degToRad(fov / 2)) * this.camera.aspect;
      const yaw = por ? Math.min(0.9, 0.12 + sep * 0.11) : Math.sin(T * 0.23) * 0.035 - x * 0.012;
      const need = (sep / 2 * Math.cos(yaw) + (por ? 0.8 : 1.0)) / tn + Math.sin(Math.abs(yaw)) * sep * (por ? 0.22 : 0.5);
      const d = Math.max(por ? 5.0 : 5.3, need) + Math.max(0, hi - 0.35) * 0.9;
      t.set(x, (por ? 1.0 : 0.92 + d * 0.072) + hi * 0.42, 0); const F = this.fxState, pz = F.punch * 0.13;
      p.set(x + Math.sin(yaw) * d * (1 - pz), 1.15 + d * (por ? 0.045 : 0.055) + hi * 0.2, Math.cos(yaw) * d * (1 - pz));
      t.x += F.punchDir * F.punch * 0.22;
    };
    if (game.mode === "title" || game.mode === "help") {
      const s = Math.sin(T * 0.25);
      if (por) { fov = 40; t.set(0, 0.42, 0); p.set(s * 0.6, 0.8, 6.9); } else { fov = 30; t.set(0.15, 1.12, 0); p.set(0.1 + s * 0.7, 0.85, 5.6); }
      k = 3;
    } else if (game.mode === "result" || (game.mode === "end" && game.endSteps > 96)) {
      const w = this.winner(game), f = game.fighters[Math.max(0, w)];
      if (w < 0) wide(); else { close(f, 0.45 + Math.sin(T * 0.3) * 0.12, 3.3, 0.95, 1.32, f.facing * 0.45); shot = "win" + w; }
      k = 2.5;
    } else if (game.mode === "fight" && game.round === 1 && !game.practice && game.introSteps < 140) {
      const i = game.introSteps < 70 ? 0 : 1, u = (game.introSteps % 70) / 70;
      close(game.fighters[i], 0.75 - u * 0.4, 3.0 - u * 0.35, 0.75 + u * 0.35, 1.32, game.fighters[i].facing * 0.5); shot = "intro" + i; k = 9;
    } else if (game.freeze > 0 && game.freezeActor) {
      const f = game.freezeActor, u = 1 - game.freeze / 60;
      if (f.char.knowl === "stop") close(f, 0.5 - u * 0.75, 4.0 - u * 0.5, 0.45 + u * 0.5, 1.45, -f.facing * 0.15); else close(f, 0.95 - u * 0.6, 2.7 + u * 0.5, 0.8, 1.35, f.facing * 0.35);
      shot = "freeze"; k = 14;
    } else if (game.mode === "end" && game.endSteps < 58 && game.fighters.some((f) => f.state === State.KO)) {
      const f = game.fighters.find((q) => q.state === State.KO), u = game.endSteps / 58, x = wx(f.x) - f.facing * 0.6;
      t.set(x, 1.0, 0); p.set(x + f.facing * (2.6 - u * 1.5), 0.5 + u * 0.4, 4.4 * (por ? 1.4 : 1)); fov = por ? 50 : 34; shot = "ko"; k = 8;
    } else { wide(); shot = "fight"; k = this.fxState.punch > 0.2 ? 22 : 9; }

    const cut = c.cut || (shot !== c.shot && !(c.shot === "help" || shot === "help") && !(c.shot === "intro1" && shot === "fight"));
    if (cut) { c.p.copy(p); c.t.copy(t); c.fov = fov; } else { c.p.x = damp(c.p.x, p.x, k, dt); c.p.y = damp(c.p.y, p.y, k, dt); c.p.z = damp(c.p.z, p.z, k, dt); c.t.x = damp(c.t.x, t.x, k + 2, dt); c.t.y = damp(c.t.y, t.y, k, dt); c.t.z = damp(c.t.z, t.z, k, dt); c.fov = damp(c.fov, fov, k, dt); }
    c.cut = false; c.shot = shot;
    this.camera.position.copy(c.p); this.camera.fov = c.fov; this.camera.lookAt(c.t);
    if (fx && this.shake > 0.1) { const s = this.shake * 0.011; this.camera.position.x += (Math.random() - 0.5) * s * 2; this.camera.position.y += (Math.random() - 0.5) * s * 2; this.camera.rotation.z += -this.fxState.punchDir * this.fxState.punch * 0.02 + (Math.random() - 0.5) * s * 0.35; }
    this.shake = damp(this.shake, 0, 9, dt);
    this.camera.updateProjectionMatrix();
    const key = this.stage.key; key.target.position.set(c.t.x, 0, 0); key.position.set(c.t.x - 8, 12, 9.9);
  }

  updateScreen(game, dt, fx) {
    const F = this.fxState, u = this.post.u;
    F.r = F.rT > F.r ? Math.min(F.rT, F.r + dt * (0.5 + F.r * 4)) : Math.max(F.rT, F.r - dt * 6);
    if (F.rT === 0 && F.r <= 0) F.stop = 0;
    F.radial = damp(F.radial, 0, 9, dt); if (game.hitStop === 0) F.punch = damp(F.punch, 0, 9, dt); F.flash = damp(F.flash, 0, 7, dt); F.impact = Math.max(0, F.impact - dt);
    F.lines = damp(F.lines, game.freeze > 0 ? 0.85 : 0, game.freeze > 0 ? 12 : 7, dt);
    u.uT.value = this.time % 100; u.uAspect.value = this.camera.aspect; u.uStop.value = F.stop; u.uR.value = F.r;
    u.uRadial.value = fx ? F.radial : 0; u.uFlash.value = fx ? F.flash : 0; u.uImpact.value = fx && F.impact > 0 ? 0.55 : 0; u.uLines.value = fx ? F.lines * 0.8 : 0;
  }

  // 処理落ちが続くときだけ解像度とブルームを下げる
  autoQuality(raw, game) {
    if (game.mode !== "fight" || game.paused || raw > 0.25) return;
    this.slow = this.slow * 0.98 + raw * 0.02;
    this.qT = (this.qT || 0) + raw;
    if (this.qT < 2.5 || this.slow < 0.024) return;
    this.qT = 0;
    if (this.quality > 0.55) { this.quality -= 0.15; const cut = this.cam.cut; this.resize(); this.cam.cut = cut; }
    else if (this.post.bloom.enabled) this.post.bloom.enabled = false;
    else if (this.gl.shadowMap.autoUpdate && this.stage.key.shadow.mapSize.x > 1024) { this.stage.key.shadow.mapSize.set(1024, 1024); this.stage.key.shadow.map?.dispose(); this.stage.key.shadow.map = null; }
  }
}
