// 体力・ゲージ・ラウンド・台詞などのHTML表示。変化したときだけDOMを触る。
import { GAUGE_MAX, STOP_FRAMES, SPECIAL_COOLDOWN } from "./config.js";
import { State } from "./fighter.js";

// 技表の1行。入力をキー札で並べる
export function comboRow(c) {
  const row = document.createElement("li");
  const name = document.createElement("b"); name.textContent = c.name;
  const keys = document.createElement("span");
  for (const k of c.keys) { const e = document.createElement("i"); e.textContent = k; e.className = k.includes("強") ? "h" : k === "弱" ? "l" : k === "技" ? "s" : "j"; keys.append(e); }
  row.append(name, keys);
  return row;
}

const $ = (id) => document.getElementById(id);

export class HUD {
  constructor(renderer) {
    this.r = renderer;
    this.root = $("hud");
    this.sides = ["p1", "p2"].map((k) => {
      const el = $("hud-" + k), q = (s) => el.querySelector(s);
      return { el, img: q(".face"), name: q(".name"), hp: q(".hp"), lag: q(".lag"), gauge: q(".gauge i"), gl: q(".gauge-label"), pips: [...el.querySelectorAll(".pips b")], combo: $("combo-" + k), lagV: 1, lagWait: 0 };
    });
    this.cache = new Map();
    this.combo = [{ n: 0, t: 0 }, { n: 0, t: 0 }];
    this.specialBtn = document.querySelector('[data-action="special"]');
    this.knowBtn = document.querySelector('[data-action="counter"]');
  }

  set(key, value, fn) { if (this.cache.get(key) !== value) { this.cache.set(key, value); fn(value); } }

  // 道場の技表: 今どこまでつながっているかを灯す
  dojo(game) {
    const on = game.practice && game.mode === "fight", f = game.fighters[0];
    this.set("dojo", on ? f.charId : "", (id) => { const e = $("dojo"); e.classList.toggle("on", !!id); if (id) { const ul = e.querySelector("ul"); ul.replaceChildren(...f.char.combos.map(comboRow)); this.rows = [...ul.children]; this.done = new Set(); } });
    if (!on) return;
    $("named").classList.remove("on"); // 道場では技表の灯りと「済」で知らせる
    if (game.named && game.named.at === game.stepCount) this.done.add(game.named.name);
    f.char.combos.forEach((c, i) => {
      let n = 0;
      for (let k = Math.min(c.seq.length, f.route.length); k > 0 && !n; k--) if (c.seq.slice(0, k).every((q, j) => q === f.route[f.route.length - k + j])) n = k;
      const hop = c.keys.indexOf("跳"), lit = hop >= 0 && n >= hop ? n + (f.y > 0 || n > hop ? 1 : 0) : n;
      this.set("dj" + i, `${lit}${this.done.has(c.name)}`, () => { this.rows[i].classList.toggle("done", this.done.has(c.name)); [...this.rows[i].querySelectorAll("i")].forEach((e, j) => e.classList.toggle("lit", j < lit)); });
    });
  }

  update(game, dt) {
    const inFight = game.mode === "fight" || game.mode === "end";
    const intro = game.mode === "fight" && !game.practice && game.round === 1 && game.introSteps < 140;
    this.set("on", inFight && !intro, (v) => this.root.classList.toggle("on", v));
    this.set("touch", inFight, (v) => document.body.classList.toggle("fighting", v));
    game.fighters.forEach((f, i) => {
      const s = this.sides[i], c = f.char, ratio = f.hp / c.maxHp;
      this.set("ch" + i, f.charId, () => { s.img.src = this.r.portraits[f.charId] || ""; s.name.textContent = c.name; s.el.querySelector(".age").textContent = c.age; });
      this.set("hp" + i, ratio, (v) => { s.hp.style.transform = `scaleX(${v})`; s.lagWait = 0.45; s.el.classList.toggle("low", v < 0.3 && v > 0); });
      if (s.lagV < ratio) s.lagV = ratio;
      if ((s.lagWait -= dt) < 0 && s.lagV > ratio) s.lagV = Math.max(ratio, s.lagV - dt * 0.6);
      this.set("lag" + i, +s.lagV.toFixed(3), (v) => { s.lag.style.transform = `scaleX(${v})`; });
      this.set("g" + i, f.gauge, (v) => { s.gauge.style.transform = `scaleX(${v / GAUGE_MAX})`; const full = v >= GAUGE_MAX; s.el.classList.toggle("full", full); s.gl.textContent = full ? "知恵袋 使用可" : "知恵袋"; });
      this.set("w" + i, game.wins[i], (v) => s.pips.forEach((p, k) => p.classList.toggle("won", k < v)));
      // 連続ヒット(攻撃側に表示)
      const foe = game.fighters[1 - i], n = foe.state === State.HIT_STUN ? foe.comboTaken : 0, cb = this.combo[i];
      if (n > 1 && n !== cb.n) { cb.t = 1.1; s.combo.querySelector("strong").textContent = n; s.combo.classList.remove("pop"); void s.combo.offsetWidth; s.combo.classList.add("pop"); }
      cb.n = n; cb.t -= dt;
      this.set("cb" + i, cb.t > 0, (v) => s.combo.classList.toggle("on", v));
    });
    const t = Math.max(0, Math.ceil(game.timer));
    this.set("t", t, (v) => { $("timer").textContent = v; $("timer").classList.toggle("late", v <= 10); });
    this.set("ban", game.mode === "title" ? null : game.banner, (b) => { const e = $("banner"); e.className = b ? "on " + b.color : ""; if (b) e.textContent = b.text; });
    // KO表示
    const ko = game.mode === "end" && game.endSteps < 80 ? (game.fighters.some((f) => f.state === State.KO) ? "勝負あり" : "時間切れ") : "";
    this.set("ko", ko, (v) => { const e = $("ko"); e.classList.toggle("on", !!v); if (v) e.textContent = v; });
    // 必殺の題字
    const cut = game.freeze > 0 ? game.freezeActor : null;
    this.set("cut", cut, (f) => { const e = $("cutin"); e.classList.toggle("on", !!f); if (f) { e.style.setProperty("--ac", f.char.accent); e.classList.toggle("right", f === game.fighters[1]); $("cutin-text").textContent = f.char.knowlName; $("cutin-img").src = this.r.portraits[f.charId]; } });
    // 登場の名乗り
    const who = intro ? (game.introSteps < 70 ? 0 : 1) : -1;
    this.set("card", who, (i) => { const e = $("namecard"); e.classList.toggle("on", i >= 0); if (i >= 0) { const c = game.fighters[i].char; e.classList.toggle("right", i === 1); e.style.setProperty("--ac", c.accent); $("nc-title").textContent = `${c.age}才　${c.title}`; $("nc-name").textContent = c.name; $("nc-quote").textContent = c.quote; e.classList.remove("go"); void e.offsetWidth; e.classList.add("go"); } });
    // 時止めの残り
    const st = game.stopFrames > 0 && !game.freeze;
    this.set("stopOn", st, (v) => $("stopbar").classList.toggle("on", v));
    if (st) $("stopbar").firstElementChild.style.transform = `scaleX(${game.stopFrames / STOP_FRAMES})`;
    this.set("stopTxt", st ? game.stopHits : -1, (n) => { $("stoplabel").textContent = n > 0 ? `${n}発 預かり中` : "時、寝かせ中"; });
    // 新聞紙で目の前がふさがる
    this.set("blind", game.mode === "fight" && game.fighters[0].status?.kind === "blind", (v) => $("paper").classList.toggle("on", v));
    // 名前つきコンボ成立
    const nm = game.named && game.stepCount - game.named.at < 85 ? game.named : null;
    this.set("named", nm, (n) => { const e = $("named"); e.classList.toggle("on", !!n); if (n) { e.style.setProperty("--ac", game.fighters[n.side].char.accent); e.classList.toggle("right", n.side === 1); e.textContent = n.name; } });
    this.dojo(game);
    const p = game.fighters[0];
    this.set("cd", Math.ceil((p.cooldown / SPECIAL_COOLDOWN) * 10), (v) => { this.specialBtn.style.setProperty("--cd", v / 10); });
    this.set("kn", p.canKnowL(), (v) => this.knowBtn.classList.toggle("ready", v));
  }
}
