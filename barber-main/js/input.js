// キーボードとタッチ入力を共通の操作スナップショットへ変換する。
// poll() は戦闘ステップごとに1回呼び、押下エッジ(攻撃など)は1ステップだけ有効。

const KEYMAP = {
  KeyA: "left", ArrowLeft: "left",
  KeyD: "right", ArrowRight: "right",
  KeyW: "jump", ArrowUp: "jump",
  KeyJ: "light",
  KeyK: "heavy",
  KeyL: "guard",
  KeyI: "counter",
  KeyU: "special",
  ShiftLeft: "dash", ShiftRight: "dash",
  Escape: "pause",
  KeyF: "debug",
};

const EDGE_ACTIONS = new Set(["light", "heavy", "counter", "jump", "special", "dash", "pause", "debug"]);
const GAME_EDGES = new Set(["light", "heavy", "counter", "jump", "special", "dash"]);
const DOUBLE_TAP_MS = 260;

export class Input {
  constructor() {
    this.held = new Set(); // 押し続けている操作
    this.edgeQueue = []; // 今ステップで処理するエッジ
    this.lastTap = { action: null, at: 0 }; // 二度押しダッシュ判定
    this.touchHeld = new Map(); // pointerId -> action
    this.onPause = null;
    this.onDebug = null;
  }

  press(action) {
    this.held.add(action);
    if (EDGE_ACTIONS.has(action)) this.edgeQueue.push(action);
    if (action === "left" || action === "right") {
      const now = performance.now();
      if (this.lastTap.action === action && now - this.lastTap.at < DOUBLE_TAP_MS) {
        this.edgeQueue.push("dash");
        this.lastTap.action = null;
      } else this.lastTap = { action, at: now };
    }
  }

  // 移動パッド: 指を滑らせるだけで左右を切り替えられる
  bindMovePad(el) {
    let id = null;
    const set = (dir) => {
      const cur = el.dataset.dir || "";
      if (cur === dir) return;
      if (cur) this.held.delete(cur);
      el.dataset.dir = dir;
      if (dir) this.press(dir);
    };
    const track = (e) => {
      const r = el.getBoundingClientRect();
      const t = (e.clientX - r.left) / r.width - 0.5;
      set(Math.abs(t) < 0.07 ? el.dataset.dir || "" : t < 0 ? "left" : "right");
    };
    el.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      id = e.pointerId;
      el.setPointerCapture(id);
      track(e);
    });
    el.addEventListener("pointermove", (e) => { if (e.pointerId === id) track(e); });
    const end = (e) => { if (e.pointerId === id) { id = null; set(""); } };
    for (const n of ["pointerup", "pointercancel", "lostpointercapture"]) el.addEventListener(n, end);
  }

  attach() {
    window.addEventListener("keydown", (e) => {
      const action = KEYMAP[e.code];
      if (!action) return;
      if (["ArrowLeft", "ArrowRight", "ArrowUp", "Space"].includes(e.code)) e.preventDefault();
      if (e.repeat) return;
      this.press(action);
    });
    window.addEventListener("keyup", (e) => {
      const action = KEYMAP[e.code];
      if (action) this.held.delete(action);
    });
    window.addEventListener("blur", () => this.clearAll());
  }

  // タッチボタン用。button要素の data-action と対応。
  bindTouchButton(el) {
    const action = el.dataset.action;
    if (!action) return;
    el.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      el.setPointerCapture(e.pointerId);
      this.touchHeld.set(e.pointerId, action);
      this.press(action);
      el.classList.add("pressed");
    });
    const release = (e) => {
      const a = this.touchHeld.get(e.pointerId);
      if (a === undefined) return;
      this.touchHeld.delete(e.pointerId);
      // 同じ操作を別の指が押している場合は維持
      if (![...this.touchHeld.values()].includes(a)) this.held.delete(a);
      el.classList.remove("pressed");
    };
    el.addEventListener("pointerup", release);
    el.addEventListener("pointercancel", release);
    el.addEventListener("lostpointercapture", release);
  }

  clearAll() {
    this.held.clear();
    this.touchHeld.clear();
    this.edgeQueue.length = 0;
    document.querySelectorAll(".move-pad").forEach((p) => { p.dataset.dir = ""; });
    document.querySelectorAll(".touch-btn.pressed").forEach((b) => b.classList.remove("pressed"));
  }

  // 1ステップ分の入力を取得。edges はそのステップで消費される。
  poll() {
    const left = this.held.has("left");
    const right = this.held.has("right");
    const move = left === right ? 0 : right ? 1 : -1;
    const edges = this.edgeQueue.splice(0);
    const snap = {
      move,
      guard: this.held.has("guard"),
      edges: edges.filter((a) => GAME_EDGES.has(a)),
    };
    // UI系エッジはゲーム側で処理
    if (edges.includes("pause")) this.onPause && this.onPause();
    if (edges.includes("debug")) this.onDebug && this.onDebug();
    return snap;
  }
}
