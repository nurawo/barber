import { CHARS, CHAR_IDS } from "./data/chars.js";
import { comboRow } from "./hud.js";

// HTML画面(タイトル/説明/ポーズ/結果)の表示切替。
export class UI {
  constructor(game, portraits) {
    this.game = game;
    this.portraits = portraits;
    this.screens = {
      title: document.getElementById("screen-title"),
      help: document.getElementById("screen-help"),
      pause: document.getElementById("screen-pause"),
      result: document.getElementById("screen-result"),
    };
    this.resultText = document.getElementById("result-text");
    this.resultSub = document.getElementById("result-sub");
  }

  show(name) {
    if (name === "pause") this.showMoves(this.game.fighters[0].char);
    for (const [key, el] of Object.entries(this.screens)) {
      el.classList.toggle("visible", key === name);
    }
  }

  hideAll() {
    document.activeElement?.blur?.(); // 決定キーでボタンが再び押されないように
    for (const el of Object.values(this.screens)) el.classList.remove("visible");
  }

  showResult(outcome, playerWins, game) {
    const labels = { win: "勝利", lose: "敗北", draw: "引き分け" };
    this.resultText.textContent = labels[outcome] || outcome;
    this.resultText.className = outcome;
    const w = outcome === "lose" ? 1 : 0;
    document.getElementById("result-quote").textContent = outcome === "draw" ? "今日のところは、お茶にしましょう。" : `「${game.fighters[w].char.winQuote}」`;
    this.resultSub.textContent = `${game.wins[0]} 対 ${game.wins[1]}　／　通算 ${playerWins}勝`;
    this.show("result");
  }

  bindButtons(handlers) {
    const bind = (id, fn) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener("click", () => { handlers.onSelect && handlers.onSelect(); fn(); });
    };
    bind("btn-start", handlers.onStart);
    bind("btn-help", handlers.onHelp);
    bind("btn-help-back", handlers.onHelpBack);
    bind("btn-resume", handlers.onResume);
    bind("btn-rematch-pause", handlers.onRematch);
    bind("btn-title-pause", handlers.onTitle);
    bind("btn-rematch-result", handlers.onRematch);
    bind("btn-title-result", handlers.onTitle);
    bind("btn-mute-title", handlers.onMute);
    bind("btn-mute-pause", handlers.onMute);
    bind("btn-mute-game", handlers.onMute);
    bind("btn-effects-title", handlers.onEffects);
    bind("btn-effects-pause", handlers.onEffects);
    bind("btn-dojo", handlers.onDojo);
    bind("btn-level", handlers.onLevel);
  }

  // 5人を並べた選択欄を作る
  buildRoster(onPick) {
    this.chips = {};
    for (const side of ["player", "cpu"]) {
      const box = document.getElementById(`roster-${side}`);
      this.chips[side] = CHAR_IDS.map((id) => {
        const b = document.createElement("button"), im = document.createElement("img"), age = document.createElement("small"), c = CHARS[id];
        b.type = "button"; b.id = `pick-${side}-${id}`; b.style.setProperty("--ac", c.accent); b.setAttribute("aria-label", `${side === "player" ? "あなた" : "相手"}: ${c.name} ${c.age}才`);
        im.src = this.portraits[id]; im.alt = ""; age.textContent = c.age; b.append(im, age);
        b.addEventListener("click", () => onPick(side, id));
        box.append(b);
        return { id, b };
      });
    }
  }

  updateChars(p, c) {
    for (const [side, id] of [["player", p], ["cpu", c]]) {
      for (const x of this.chips[side]) { x.b.classList.toggle("on", x.id === id); x.b.setAttribute("aria-pressed", x.id === id); }
      const i = CHARS[id];
      document.getElementById(`who-${side}`).textContent = `${i.name}(${i.age}) ${i.wisdom}`;
    }
  }

  // 一時停止中に見る技表
  showMoves(char) {
    document.getElementById("pause-moves").replaceChildren(...char.combos.map(comboRow));
  }

  updateLevel(label) {
    document.getElementById("btn-level").textContent = `CPU: ${label}`;
  }

  updateMuteLabels(muted) {
    for (const id of ["btn-mute-title", "btn-mute-pause", "btn-mute-game"]) {
      const el = document.getElementById(id);
      if (el) el.textContent = muted ? "音: OFF" : "音: ON";
    }
  }

  updateEffectsLabels(enabled) {
    for (const id of ["btn-effects-title", "btn-effects-pause"]) {
      const el = document.getElementById(id);
      if (el) el.textContent = enabled ? "演出: ON" : "演出: OFF";
    }
  }
}
