import { Fighter, State } from "./fighter.js";
import { resolveCombat, stepProjectiles, spawnProjectiles, applyDamage, overlap, untouchable } from "./combat.js";
import { CHARS, CHAR_IDS } from "./data/chars.js";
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
  ROUND_INTRO_STEPS,
  ROUNDS_TO_WIN,
  STOP_DAMAGE_RATE,
  STOP_DAMAGE_MAX,
  MAX_SEPARATION,
  FREEZE_COUNTER,
  FREEZE_STOP,
  LEVELS,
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

    this.stopDamage = 0;
    this.stopHits = 0;

    // 飛び道具・ラウンド・演出停止
    this.projectiles = [];
    this.wins = [0, 0];
    this.round = 1;
    this.freeze = 0;
    this.freezeActor = null;
    this.level = LEVELS[storage.data.level] ? storage.data.level : "normal";

    // 台詞表示
    this.msg = "";
    this.msgT = 0;
    this.flash = 0; // 金色フラッシュ(知恵袋成功時)

    // キャラ選択
    const known = (id, d) => (CHARS[id] ? id : d);
    this.playerChar = known(storage.data.playerChar, "baba");
    this.cpuChar = known(storage.data.cpuChar, "toki");
    this.practice = false; // 道場モード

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

  pickChar(side, next) {
    if (!CHAR_IDS.includes(next)) return;
    if (side === "player") this.playerChar = next;
    else this.cpuChar = next;
    this.storage.data.playerChar = this.playerChar;
    this.storage.data.cpuChar = this.cpuChar;
    this.storage.save();
    // タイトル画面のデモ表示も新キャラに
    this.fighters = this.makeFighters();
  }

  say(text, frames = 60) {
    this.msg = text;
    this.msgT = frames;
  }

  cycleLevel() {
    const ids = Object.keys(LEVELS);
    this.level = ids[(ids.indexOf(this.level) + 1) % ids.length];
    this.storage.data.level = this.level;
    this.storage.save();
    return LEVELS[this.level].label;
  }

  // 道場: 相手は立っているだけ。体力もゲージも戻る
  startPractice() {
    this.startMatch();
    this.practice = true;
    this.introLength = 20;
    this.fighters[0].x = 400;
    this.fighters[1].x = 520;
    this.fighters[0].gauge = 100;
    this.renderer.onRound?.(this);
  }

  startMatch() {
    this.practice = false;
    this.wins = [0, 0];
    this.round = 1;
    this.cpu.level = LEVELS[this.level];
    this.fighters = this.makeFighters();
    this.input.clearAll();
    this.audio.startBGM?.();
    this.startRound();
  }

  startRound() {
    const gauges = this.round > 1 ? this.fighters.map((f) => f.gauge) : [0, 0];
    this.fighters[0].place(ARENA_LEFT + 240, 1);
    this.fighters[1].place(ARENA_RIGHT - 240, -1);
    this.fighters.forEach((f, i) => { f.gauge = gauges[i]; }); // ゲージは次のラウンドへ持ち越す
    this.cpu.reset();
    this.timer = FIGHT_TIME;
    this.hitStop = 0;
    this.freeze = 0;
    this.freezeActor = null;
    this.stopFrames = 0;
    this.stopOwner = null;
    this.stopDamage = 0;
    this.stopHits = 0;
    this.projectiles.length = 0;
    this.endSteps = 0;
    this.introLength = this.round === 1 ? INTRO_STEPS : ROUND_INTRO_STEPS;
    this.introSteps = 0;
    this.msgT = 0;
    this.flash = 0;
    this.pendingOutcome = null;
    this.named = null;
    this.mode = "fight";
    this.paused = false;
    this.ui.hideAll();
    this.renderer.clearEffects?.();
    this.renderer.onRound?.(this);
  }

  setBanner(text, steps, color) {
    this.banner = { text, color };
    this.bannerSteps = steps;
  }

  toTitle() {
    this.mode = "title";
    this.paused = false;
    this.audio.stopBGM?.();
    this.fighters = this.makeFighters();
    this.projectiles.length = 0;
    this.stopFrames = 0;
    this.banner = null;
    this.msgT = 0;
    this.renderer.clearEffects?.();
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
    if (this.paused) { this.input.poll(); return; } // ポーズ中もEscでの再開だけ受け付ける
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
    this.advanced = false; // このステップで戦闘が実際に進んだか(描画の補間用)
    for (const f of this.fighters) { f.px = f.x; f.py = f.y; }
    if (this.bannerSteps > 0) {
      this.bannerSteps--;
      if (this.bannerSteps === 0) this.banner = null;
    }
    if (this.msgT > 0) this.msgT--;
    if (this.flash > 0) this.flash--;

    // 必殺演出中は戦闘を止める
    if (this.freeze > 0) {
      this.freeze--;
      if (this.freeze === 0) this.freezeActor = null;
      return;
    }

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

    if (this.introSteps < this.introLength) {
      this.introSteps++;
      this.input.poll(); // イントロ中のエッジを消費(Escポーズ等は有効)
      const left = this.introLength - this.introSteps;
      if (this.practice) return;
      if (left === 70) { this.setBanner(this.wins[0] === 1 && this.wins[1] === 1 ? "最終戦" : `第${"一二三四五"[this.round - 1]}戦`, 46, "round"); this.audio.play("round"); }
      if (left === 14) { this.setBanner("始め！", 44, "fight"); this.audio.play("fight"); }
      return;
    }

    this.advanced = true;

    // 入力取得
    const p1Input = this.input.poll();
    const p2Input = this.practice ? { move: 0, guard: false, edges: [] } : this.cpu.poll(this.fighters[1], this.fighters[0]);
    if (this.practice) this.stepPractice();

    // 状態進行
    this.fighters[0].step(p1Input, this.fighters[1]);
    this.fighters[1].step(p2Input, this.fighters[0]);

    for (const f of this.fighters) if (f.superTrigger) this.announceSuper(f);

    // 接触解決(収集→適用)
    const events = [];
    resolveCombat(this.fighters, events);

    // ときの時止め発動(被弾で構えが潰れた場合はcastTriggerが消えるので後に判定)
    for (const f of this.fighters) {
      if (f.castTrigger) this.activateStop(f);
    }
    // 飛び道具
    for (const f of this.fighters) if (f.fireTrigger) this.fire(f);
    stepProjectiles(this.projectiles, this.fighters, events);

    this.present(events);

    // 身体の重なり解消
    this.separate();

    for (const f of this.fighters) if (f.landed) { this.audio.play(f.landed === "down" ? "fall" : "slam"); this.renderer.fxLand?.(f, f.landed); this.renderer.shake = Math.max(this.renderer.shake || 0, f.landed === "down" ? 4 : 10); }

    // KO判定
    const [p1, p2] = this.fighters;
    if (this.practice) for (const f of this.fighters) f.hp = Math.max(1, f.hp);
    if (p1.hp <= 0 || p2.hp <= 0) {
      p1.state = p1.hp <= 0 ? State.KO : p1.state;
      p2.state = p2.hp <= 0 ? State.KO : p2.state;
      const loser = p1.hp <= 0 && p2.hp <= 0
        ? { x: (p1.x + p2.x) / 2 }
        : (p1.hp <= 0 ? p1 : p2);
      this.renderer.fxKO?.(loser.x, GROUND_Y - 70);
      this.renderer.shake = Math.max(this.renderer.shake || 0, 10);
      this.say("もう、うちといて", 90);
      this.stopFrames = 0;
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
    if (this.practice) return;
    this.timer -= STEP;
    if (this.timer <= 0) {
      this.timer = 0;
      this.audio.play("timeup");
      if (p1.hp === p2.hp) this.endMatch("draw");
      else this.endMatch(p1.hp > p2.hp ? "win" : "lose");
    }
  }

  announceSuper(f) {
    f.superTrigger = false;
    this.say(f.char.knowlName, 70);
    this.audio.play("super");
    this.renderer.fxSuper?.(f);
    if (this.renderer.cinematic) { this.freeze = 42; this.freezeActor = f; }
  }

  // 当てた技の並びを覚え、名前つきコンボになったら知らせる
  trackRoute(f, id, chained) {
    const r = f.route;
    if (!chained) r.length = 0;
    if (id === r[r.length - 1]) return; // 多段・弾の発射と命中の重複
    r.push(id);
    const hit = f.char.combos.find((c) => c.seq.length <= r.length && c.seq.every((s, i) => s === r[r.length - c.seq.length + i]));
    if (!hit) return;
    this.named = { side: this.fighters.indexOf(f), name: hit.name, at: this.stepCount, combo: hit };
    f.gainGauge(8);
    this.audio.play("named");
    this.renderer.fxNamed?.(f, hit);
  }

  stepPractice() {
    const [a, b] = this.fighters;
    a.gauge = 100;
    if (b.state === State.IDLE && b.stateTimer > 20) b.hp = b.char.maxHp;
    b.hp = Math.max(1, b.hp);
    if (a.state === State.IDLE) a.hp = a.char.maxHp;
    this.timer = FIGHT_TIME;
  }

  fire(f) {
    this.projectiles.push(...spawnProjectiles(f));
    if (f.route.length) this.trackRoute(f, "special", true);
    this.audio.play(f.char.special);
    this.renderer.fxShoot?.(f);
  }

  // 戦闘イベントを音・画面演出へ渡す
  present(events) {
    const fx = this.renderer;
    const shake = (n) => { fx.shake = Math.max(fx.shake || 0, n); };
    for (const ev of events) {
      const d = ev.defender;
      if (ev.type === "hitLight" || ev.type === "hitHeavy") {
        const heavy = ev.type === "hitHeavy";
        const big = ev.move.id === "counterStrike" || ev.move.id.startsWith("super") && heavy;
        const tick = ev.move.multi && !ev.move.last; // 多段の途中は短く
        this.hitStop = Math.max(this.hitStop, tick ? 3 : ev.move.hitStopFrames + (big ? 11 : heavy ? 6 : 3));
        if (!ev.armored) this.trackRoute(ev.attacker, ev.move.id === "projectile" || ev.move.id === "slip" ? "special" : ev.move.id, ev.combo > 1);
        this.audio.impact?.(ev.move.id, ev.attacker.charId, { combo: ev.combo, pan: (d.x - 480) / 700, last: ev.move.last, tick, kind: ev.projectile?.kind, beat: ev.attacker.multiIndex, foe: d.charId, type: this.renderer.typeOf?.(ev.attacker.charId, ev.move.id) });
        d.flash = tick ? 2 : 6; // 多段の途中は白く光らせない
        fx.fxHit?.(ev);
        shake(heavy ? 9 : 4);
      } else if (ev.type === "guard") {
        this.audio.play("guard");
        fx.fxGuard?.(ev);
        shake(2);
      } else if (ev.type === "counter") {
        this.audio.play("counter");
        fx.fxCounter?.(ev);
        shake(9);
        this.say(d.char.knowlName, 70);
        this.flash = 20;
        if (fx.cinematic) { this.freeze = FREEZE_COUNTER; this.freezeActor = d; }
      } else if (ev.type === "thud") {
        this.audio.play(ev.kind === "chagara" ? "leaves" : "patter");
        fx.fxThud?.(ev);
      } else if (ev.type === "clash" || ev.type === "reflect") {
        this.audio.play("guard");
        fx.fxClash?.(ev);
        if (ev.type === "reflect") this.say("お見通し！");
      }
    }
  }

  // 時止め発動: 相手を凍結し、ownerだけが動ける
  activateStop(owner) {
    this.stopFrames = STOP_FRAMES;
    this.stopOwner = owner;
    this.stopDamage = 0;
    this.stopHits = 0;
    owner.castTrigger = false;
    this.say(owner.char.knowlName, 80);
    this.audio.play("timestop");
    this.renderer.fxStop?.(owner);
    this.renderer.shake = Math.max(this.renderer.shake || 0, 6);
    if (this.renderer.cinematic) { this.freeze = FREEZE_STOP; this.freezeActor = owner; }
  }

  stepStop() {
    const owner = this.stopOwner;
    const other = this.fighters.find((f) => f !== owner);
    this.stopFrames--;
    this.advanced = true;

    // 凍結側の入力エッジは消費して破棄(時止め明けに溜めない)
    const isP1 = owner === this.fighters[0];
    const input = isP1 ? this.input.poll() : this.cpu.poll(owner, other);
    if (isP1) this.cpu.poll(other, owner);
    else this.input.poll();

    owner.step(input, other);
    if (owner.fireTrigger) this.fire(owner); // 弾は空中で止まり、解除と同時に飛ぶ
    this.separate(owner);

    // 打撃は溜めておき、解除時にまとめて入れる
    const rect = owner.attackRect;
    if (rect && !owner.attackHasHit && !untouchable(other) && overlap(rect, other.hurtRect)) {
      owner.attackHasHit = true;
      owner.connected = true;
      this.stopHits++;
      this.stopDamage = Math.min(STOP_DAMAGE_MAX, this.stopDamage + owner.move.damage * STOP_DAMAGE_RATE);
      this.hitStop = 3;
      this.audio.play("stophit");
      this.renderer.fxStopHit?.(other, this.stopHits);
    }

    if (this.stopFrames <= 0) {
      this.stopOwner = null;
      this.audio.play("timeresume");
      this.renderer.fxResume?.(owner);
      if (this.stopDamage > 0) {
        const events = [];
        applyDamage(owner, other, {
          id: "timeBurst", damage: Math.round(this.stopDamage), hitStunFrames: 36, hitStopFrames: 9, knockback: 74, launch: 9.6,
        }, events);
        // 背後へ回っていても吹き飛ぶ向きは持ち主から遠ざかる側
        other.kbVx = Math.sign(other.x - owner.x || owner.facing) * 74 * 0.28;
        this.present(events);
      }
      if (owner.state === State.IDLE || owner.state === State.WALK) {
        owner.state = State.LAND;
        owner.stateTimer = 0;
        owner.stunFrames = STOP_RECOVER;
      }
    }
  }

  // mover を渡すと、その側だけを動かす(時止め中)
  separate(mover = null) {
    const [a, b] = this.fighters;
    // 離れすぎ防止: 画面に収まる距離で止める
    const gap = Math.abs(b.x - a.x);
    if (gap > MAX_SEPARATION) {
      const over = gap - MAX_SEPARATION, s = Math.sign(b.x - a.x);
      const wa = a.sweep ? 1 : b.sweep ? 0 : mover ? +(mover === a) : a.state === State.IDLE ? 0 : b.state === State.IDLE ? 1 : 0.5;
      a.x += s * over * wa;
      b.x -= s * over * (1 - wa);
    }
    // 高低差が大きい(空中)場合は身体判定をスキップ
    if (Math.abs(a.y - b.y) > AIRBORNE_SEPARATE_DIST) return;
    const minDist = BODY_W;
    const dx = b.x - a.x;
    if (Math.abs(dx) < minDist && Math.abs(dx) > 0.001) {
      const push = (minDist - Math.abs(dx)) / 2;
      const dir = dx > 0 ? 1 : -1;
      a.x -= push * dir * (mover ? (mover === a ? 2 : 0) : 1);
      b.x += push * dir * (mover ? (mover === b ? 2 : 0) : 1);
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
    if (outcome !== "lose") this.wins[0]++;
    if (outcome !== "win") this.wins[1]++;
    this.renderer.onEnd?.(this);
  }

  get matchOver() {
    return Math.max(...this.wins) >= ROUNDS_TO_WIN;
  }

  finishMatch() {
    if (!this.matchOver) {
      this.round++;
      this.startRound();
      return;
    }
    const [w, l] = this.wins;
    const outcome = w === l ? "draw" : w > l ? "win" : "lose";
    if (outcome === "win") {
      this.storage.data.playerWins++;
      this.storage.save();
    }
    this.audio.stopBGM?.();
    this.mode = "result";
    this.ui.showResult(outcome, this.storage.data.playerWins, this);
  }
}
