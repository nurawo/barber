import { Game } from "./game.js";
import { Input } from "./input.js";
import { CPU } from "./cpu.js";
import { AudioSys } from "./audio.js";
import { Storage } from "./storage.js";
import { UI } from "./ui.js";
import { Renderer } from "./renderer.js";
import { HUD } from "./hud.js";
import { LEVELS } from "./config.js";
import { CHARS } from "./data/chars.js";

const $ = (id) => document.getElementById(id);

async function boot() {
  const fonts = document.fonts?.load("40px 'Dela Gothic One'", "馬場").catch(() => {});
  await Promise.race([fonts, new Promise((r) => setTimeout(r, 2500))]); // 看板に使うので少しだけ待つ

  const storage = new Storage();
  const known = (id, d) => (CHARS[id] ? id : d);
  const renderer = new Renderer($("game-canvas"));
  await renderer.load((p, text) => { $("load-bar").style.transform = `scaleX(${p})`; $("load-text").textContent = text; }, [known(storage.data.playerChar, "baba"), known(storage.data.cpuChar, "toki")]);

  const audio = new AudioSys(storage);
  const input = new Input();
  const cpu = new CPU();
  const game = new Game({ input, cpu, audio, storage, ui: null, renderer });
  const ui = new UI(game, renderer.portraits);
  const hud = new HUD(renderer);
  game.ui = ui;
  audio.prefetch();
  renderer.audio = audio;
  input.attach();

  const click = (fn) => () => { audio.ensure(); audio.play("select"); fn(); };
  const labels = () => ui.updateChars(game.playerChar, game.cpuChar);
  ui.bindButtons({
    onSelect: () => audio.ensure(),
    onStart: click(() => game.startMatch()),
    onHelp: click(() => game.toHelp()),
    onHelpBack: click(() => game.toTitle()),
    onResume: click(() => game.resume()),
    onRematch: click(() => (game.practice ? game.startPractice() : game.startMatch())),
    onTitle: click(() => game.toTitle()),
    onMute: () => ui.updateMuteLabels(audio.toggleMute()),
    onEffects: click(() => {
      game.effectsEnabled = !game.effectsEnabled;
      storage.data.effects = game.effectsEnabled;
      storage.save();
      ui.updateEffectsLabels(game.effectsEnabled);
    }),
    onDojo: click(() => game.startPractice()),
    onLevel: click(() => ui.updateLevel(game.cycleLevel())),
  });
  // 初めて選ぶキャラは造形に少しかかるので、先に選択だけ見せる
  ui.buildRoster((side, id) => {
    audio.ensure(); audio.play("select");
    ui.updateChars(side === "player" ? id : game.playerChar, side === "cpu" ? id : game.cpuChar);
    document.body.classList.add("dressing");
    setTimeout(() => { renderer.character(id, side === "player" ? 0 : 1); game.pickChar(side, id); labels(); document.body.classList.remove("dressing"); }, 40);
  });
  ui.updateMuteLabels(audio.muted);
  ui.updateEffectsLabels(game.effectsEnabled);
  ui.updateLevel(LEVELS[game.level].label);
  labels();

  for (const el of document.querySelectorAll(".touch-btn")) input.bindTouchButton(el);
  input.bindMovePad(document.querySelector(".move-pad"));
  // 一時停止ボタンはポーズ中も効くよう直接つなぐ
  $("btn-pause-touch").addEventListener("click", () => game.togglePause());

  const onResize = () => renderer.resize();
  window.addEventListener("resize", onResize);
  window.addEventListener("orientationchange", onResize);
  document.addEventListener("contextmenu", (e) => e.preventDefault());

  window.__BABABA__ = { game, ui, input, audio, renderer }; // 動作確認用

  let last = performance.now();
  const frame = (now) => {
    const dt = Math.max(0, (now - last) / 1000);
    last = now;
    // 演出停止中もEscを受け付ける
    game.update(dt);
    renderer.draw(game);
    hud.update(game, Math.min(dt, 0.05));
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  ui.show("title");
  $("loading").classList.add("done");
}

boot().catch((e) => {
  console.error(e);
  $("load-text").textContent = "3D表示を開始できませんでした。別のブラウザか、端末の再起動をお試しください。";
});
