// HTML画面(タイトル/説明/ポーズ/結果)の表示切替。
export class UI {
  constructor(game) {
    this.game = game;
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
    for (const [key, el] of Object.entries(this.screens)) {
      el.classList.toggle("visible", key === name);
    }
  }

  hideAll() {
    for (const el of Object.values(this.screens)) el.classList.remove("visible");
  }

  showResult(outcome, playerWins) {
    const labels = { win: "勝利!", lose: "敗北…", draw: "引き分け" };
    this.resultText.textContent = labels[outcome] || outcome;
    this.resultText.className = outcome === "win" ? "win" : outcome === "lose" ? "lose" : "draw";
    this.resultSub.textContent = `あなたの勝利数: ${playerWins}`;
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
    bind("btn-char-p", handlers.onCharP);
    bind("btn-char-c", handlers.onCharC);
  }

  updateCharLabels(playerLabel, cpuLabel) {
    const p = document.getElementById("btn-char-p");
    const c = document.getElementById("btn-char-c");
    if (p) p.textContent = `自分: ${playerLabel}`;
    if (c) c.textContent = `CPU: ${cpuLabel}`;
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
