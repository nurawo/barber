import { Game } from "./game.js";
import { Input } from "./input.js";
import { CPU } from "./cpu.js";
import { AudioSys } from "./audio.js";
import { Storage } from "./storage.js";
import { UI } from "./ui.js";
import { Renderer } from "./renderer.js";

const canvas = document.getElementById("game-canvas");
const renderer = new Renderer(canvas);
renderer.resize();

const storage = new Storage();
const audio = new AudioSys(storage);
const input = new Input();
const cpu = new CPU();
const game = new Game({ input, cpu, audio, storage, ui: null, renderer });
const ui = new UI(game);
game.ui = ui;

input.attach();

ui.bindButtons({
  onSelect: () => audio.ensure(),
  onStart: () => { audio.play("select"); game.startMatch(); },
  onHelp: () => { audio.play("select"); game.toHelp(); },
  onHelpBack: () => { audio.play("select"); game.toTitle(); },
  onResume: () => { audio.play("select"); game.resume(); },
  onRematch: () => { audio.play("select"); game.startMatch(); },
  onTitle: () => { audio.play("select"); game.toTitle(); },
  onMute: () => {
    audio.ensure();
    const muted = audio.toggleMute();
    ui.updateMuteLabels(muted);
  },
  onEffects: () => {
    game.effectsEnabled = !game.effectsEnabled;
    storage.data.effects = game.effectsEnabled;
    storage.save();
    ui.updateEffectsLabels(game.effectsEnabled);
    audio.play("select");
  },
  onCharP: () => {
    audio.ensure();
    audio.play("select");
    game.cycleChar("player");
    ui.updateCharLabels(game.charLabel("player"), game.charLabel("cpu"));
  },
  onCharC: () => {
    audio.ensure();
    audio.play("select");
    game.cycleChar("cpu");
    ui.updateCharLabels(game.charLabel("player"), game.charLabel("cpu"));
  },
});
ui.updateMuteLabels(audio.muted);
ui.updateEffectsLabels(game.effectsEnabled);
ui.updateCharLabels(game.charLabel("player"), game.charLabel("cpu"));

// デバッグ・動作確認用
window.__BABABA__ = { game, ui, input, audio };

// タッチボタン割り当て
for (const el of document.querySelectorAll(".touch-btn")) {
  input.bindTouchButton(el);
}

// スマホ横向き案内
function checkOrientation() {
  const coarse = window.matchMedia("(pointer: coarse)").matches;
  const portrait = window.innerHeight > window.innerWidth;
  document.getElementById("rotate-notice").classList.toggle(
    "visible",
    coarse && portrait && game.mode === "fight"
  );
}
window.addEventListener("resize", checkOrientation);
window.addEventListener("orientationchange", checkOrientation);

// メインループ
let last = performance.now();
function frame(now) {
  const dt = (now - last) / 1000;
  last = now;
  game.update(dt);
  renderer.draw(game);
  checkOrientation();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

ui.show("title");
