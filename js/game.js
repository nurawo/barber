import { Fighter, State } from "./fighter.js";
import { resolveCombat } from "./combat.js";
import { CHARS } from "./data/chars.js";
import {
  STEP,
  FIGHT_TIME,
  INTRO_STEPS,
  END_STEPS,
  BODY_W,
  GROUND_Y,
  MOVE_SPEED,
  ARENA_LEFT,
  ARENA_RIGHT,
  LAND_FRAMES,
  STOP_FRAMES,
  STOP_RECOVER,
  AIRBORNE_SEPARATE_DIST,
} from "./config.js";

export class Game {
  constructor({ input, cpu, audio, storage, ui, renderer }) {
    this.input = input;
    this.cpu = cpu;
    this.audio = audio;
    this.storage = storage;
    this.ui = ui;
    this.renderer = renderer;

    this.mode = "title"; // title | help | fight | end
    this.paused = false;
    this.stepCount = 0;
    this.introSteps = 0;
    this.endSteps = 0;
    this.timer = FIGHT_TIME;
    this.hitStop = 0;
    this.banner = null;
    this.bannerSteps = 0;
    this.debug = false;
    this.effectsEnabled = storage.data.effects !== false;

    // 時止め(ときの知恵袋)
    this.stopFrames = 0;
    this.stopOwner = null;

    // 台詞表示
    this.msg = "";
    this.msgT = 0;
    this.flash = 0; // 金色フラッシュ(知恵袋成功時)

    // キャラ選択
    this.playerChar = storage.data.playerChar || "baba";
    this.cpuChar = storage.data.cpuChar || "toki";

    this.fighters = this.makeFighters();

    input.onPause = () => this.togglePause();
    input.onDebug = () => {
      this.debug = !this.debug;
      renderer.debug = this.debug;
    };

    window.addEventListener("visibilitychange", () => {
      if (document.hidden && this.mode === "fight" && !this.paused) this.pause();
    });
    window.addEventListener("blur", () => {
      if (this.mode === "fight" && !this.paused) this.pause();
    });
  }

  makeFighters() {
    const p1 = new Fighter("P1", this.playerChar);
    const p2 = new Fighter("CPU", this.cpuChar);
    p1.paletteKey = "player";
    p2.paletteKey = "cpu";
    // タイトル画面のデモ配置
    p1.x = ARENA_LEFT + 200;
    p1.facing = 1;
    p2.x = ARENA_RIGHT - 200;
    p2.facing = -1;
    return [p1, p2];
  }

  cycleChar(side) {
    const ids = Object.keys(CHARS);
    const cur = side === "player" ? this.playerChar : this.cpuChar;
    const next = ids[(ids.indexOf(cur) + 1) % ids.length];
    if (side === "player") this.playerChar = next;
    else this.cpuChar = next;
    this.storage.data.playerChar = this.playerChar;
    this.storage.data.cpuChar = this.cpuChar;
    this.storage.save();
    // タイトル画面のデモ表示も新キャラに
    this.fighters = this.makeFighters();
    return next;
  }

  charLabel(side) {
    const id = side === "player" ? this.playerChar : this.cpuChar;
    return `${CHARS[id].name}(${CHARS[id].maxHp})`;
  }

  say(text, frames = 60) {
    this.msg = text;
    this.msgT = frames;
  }

  startMatch() {
    this.fighters = this.makeFighters();
    this.fighters[0].place(ARENA_LEFT + 160, 1);
    this.fighters[1].place(ARENA_RIGHT - 160, -1);
    this.cpu.reset();
    this.input.clearAll();
    this.timer = FIGHT_TIME;
    this.hitStop = 0;
    this.stopFrames = 0;
    this.stopOwner = null;
    this.endSteps = 0;
    this.introSteps = 0;
    this.msgT = 0;
    this.flash = 0;
    this.mode = "fight";
    this.paused = false;
    this.ui.hideAll();
    this.renderer.clearEffects?.();
    this.audio.startBGM?.();
    this.setBanner("READY", 90, "#fff");
  }

  setBanner(text, steps, color) {
    this.banner = { text, color };
    this.bannerSteps = steps;
  }

  toTitle() {
    this.mode = "title";
    this.paused = false;
    this.audio.stopBGM?.();
    this.ui.show("title");
  }

  toHelp() {
    this.mode = "help";
    this.ui.show("help");
  }

  togglePause() {
    if (this.mode !== "fight") return;
    if (this.paused) this.resume();
    else this.pause();
  }

  pause() {
    if (this.mode !== "fight" || this.paused) return;
    this.paused = true;
    this.input.clearAll();
    this.ui.show("pause");
  }

  resume() {
    this.paused = false;
    this.ui.hideAll();
  }

  // rAFから呼ばれる。accumulatorで固定ステップ化。
  update(rawDt) {
    if (this.paused) return;
    this.acc = (this.acc || 0) + Math.min(rawDt, 0.25);
    let steps = 0;
    while (this.acc >= STEP && steps < 5) {
      this.acc -= STEP;
      this.step();
      steps++;
    }
    if (steps === 5) this.acc = 0;
  }

  step() {
    this.stepCount++;
    if (this.bannerSteps > 0) {
      this.bannerSteps--;
      if (this.bannerSteps === 0) this.banner = null;
    }
    if (this.msgT > 0) this.msgT--;
    if (this.flash > 0) this.flash--;

    // ヒットストップ中は戦闘状態とタイマーを止める
    if (this.hitStop > 0) {
      this.hitStop--;
      return;
    }

    // 試合終了後の結果表示待ち
    if (this.mode === "end") {
      this.endSteps++;
      if (this.endSteps >= END_STEPS) this.finishMatch();
      return;
    }

    if (this.mode !== "fight") return;

    // 時止め中: ownerだけが動ける
    if (this.stopFrames > 0) {
      this.stepStop();
      return;
    }

    if (this.introSteps < INTRO_STEPS) {
      this.introSteps++;
      this.input.poll(); // イントロ中のエッジを消費(Escポーズ等は有効)
      if (this.introSteps === INTRO_STEPS / 2) this.setBanner("FIGHT!", 60, "#7dff8a");
      if (this.introSteps === INTRO_STEPS) this.audio.play("fight");
      return;
    }

    // 入力取得
    const p1Input = this.input.poll();
    const p2Input = this.cpu.poll(this.fighters[1], this.fighters[0]);

    // 状態進行
    this.fighters[0].step(p1Input, this.fighters[1]);
    this.fighters[1].step(p2Input, this.fighters[0]);

    // 接触解決(収集→適用)
    const events = [];
    resolveCombat(this.fighters, events);

    // ときの時止め発動(被弾で構えが潰れた場合はcastTriggerが消えるので後に判定)
    for (const f of this.fighters) {
      if (f.castTrigger) this.activateStop(f);
    }
    for (const ev of events) {
      if (ev.type === "hitLight" || ev.type === "hitHeavy") {
        this.hitStop = Math.max(this.hitStop, ev.move.hitStopFrames);
        this.audio.play(ev.type);
        const d = ev.defender;
        d.flash = 6;
        this.renderer.fxHit?.(d.x, d.feetY - 80, ev.move.damage, ev.type === "hitHeavy");
        this.renderer.shake = Math.max(this.renderer.shake || 0, ev.type === "hitHeavy" ? 7 : 4);
      } else if (ev.type === "guard") {
        this.audio.play("guard");
        const d = ev.defender;
        this.renderer.fxGuard?.(d.x, d.feetY - 80);
        this.renderer.shake = Math.max(this.renderer.shake || 0, 2);
      } else if (ev.type === "counter") {
        this.audio.play("counter");
        const d = ev.defender;
        this.renderer.fxCounter?.(d.x, d.feetY - 90);
        this.renderer.shake = Math.max(this.renderer.shake || 0, 9);
        this.say("お見通し！");
        this.flash = 20;
      }
    }

    // 身体の重なり解消
    this.separate();

    // KO判定
    const [p1, p2] = this.fighters;
    if (p1.hp <= 0 || p2.hp <= 0) {
      p1.state = p1.hp <= 0 ? State.KO : p1.state;
      p2.state = p2.hp <= 0 ? State.KO : p2.state;
      const loser = p1.hp <= 0 && p2.hp <= 0
        ? { x: (p1.x + p2.x) / 2 }
        : (p1.hp <= 0 ? p1 : p2);
      this.renderer.fxKO?.(loser.x, GROUND_Y - 70);
      this.renderer.shake = Math.max(this.renderer.shake || 0, 10);
      this.say("もう、うちといて", 90);
      if (p1.hp <= 0 && p2.hp <= 0) {
        this.audio.play("ko");
        this.endMatch("draw");
      } else {
        this.audio.play("ko");
        this.endMatch(p1.hp <= 0 ? "lose" : "win");
      }
      return;
    }

    // タイマー
    this.timer -= STEP;
    if (this.timer <= 0) {
      this.timer = 0;
      this.audio.play("timeup");
      if (p1.hp === p2.hp) this.endMatch("draw");
      else this.endMatch(p1.hp > p2.hp ? "win" : "lose");
    }
  }

  // 時止め発動: 相手を凍結し、ownerだけが移動できる
  activateStop(owner) {
    this.stopFrames = STOP_FRAMES;
    this.stopOwner = owner;
    owner.castTrigger = false;
    this.say(owner.char.knowlName, 80);
    this.audio.play("counter");
    this.renderer.shake = Math.max(this.renderer.shake || 0, 6);
  }

  stepStop() {
    const owner = this.stopOwner;
    const other = this.fighters.find((f) => f !== owner);
    this.stopFrames--;

    // ownerは左右移動のみ可能(攻撃・知恵袋・ジャンプ不可)
    const isP1 = owner === this.fighters[0];
    const input = isP1 ? this.input.poll() : this.cpu.poll(owner, other);
    // 凍結側の入力エッジは消費して破棄(時止め明けに溜めない)
    if (isP1) this.cpu.poll(other, owner);
    else this.input.poll();
    owner.x += (input.move || 0) * MOVE_SPEED * STEP;
    owner.facing = other.x >= owner.x ? 1 : -1;
    owner.x = Math.max(ARENA_LEFT + BODY_W / 2, Math.min(ARENA_RIGHT - BODY_W / 2, owner.x));
    owner.state = input.move ? State.WALK : State.IDLE;
    owner.stateTimer = 0;

    this.separate();

    if (this.stopFrames <= 0) {
      this.stopOwner = null;
      owner.state = State.LAND;
      owner.stateTimer = 0;
      owner.stunFrames = STOP_RECOVER;
      owner.vx = 0;
    }
  }

  separate() {
    const [a, b] = this.fighters;
    // 高低差が大きい(空中)場合は身体判定をスキップ
    if (Math.abs(a.y - b.y) > AIRBORNE_SEPARATE_DIST) return;
    const minDist = BODY_W;
    const dx = b.x - a.x;
    if (Math.abs(dx) < minDist && Math.abs(dx) > 0.001) {
      const push = (minDist - Math.abs(dx)) / 2;
      const dir = dx > 0 ? 1 : -1;
      a.x -= push * dir;
      b.x += push * dir;
    } else if (dx === 0) {
      a.x -= minDist / 2;
      b.x += minDist / 2;
    }
    for (const f of this.fighters) {
      f.x = Math.max(ARENA_LEFT + BODY_W / 2, Math.min(ARENA_RIGHT - BODY_W / 2, f.x));
    }
  }

  endMatch(outcome) {
    if (this.mode === "end") return;
    this.mode = "end";
    this.endSteps = 0;
    this.pendingOutcome = outcome;
    if (outcome === "win") {
      this.storage.data.playerWins++;
      this.storage.save();
    }
  }

  finishMatch() {
    this.ui.showResult(this.pendingOutcome, this.storage.data.playerWins);
    this.mode = "title";
    this.ui.show("result");
  }
}
