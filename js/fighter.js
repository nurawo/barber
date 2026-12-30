import { movesOf, CHAINS, COMMANDS } from "./data/moves.js";
import { CHARS } from "./data/chars.js";
import {
  STEP,
  BODY_W,
  BODY_H,
  GROUND_Y,
  ARENA_LEFT,
  ARENA_RIGHT,
  MOVE_SPEED,
  MAX_SEPARATION,
  JUMP_VY,
  GRAVITY,
  LAND_FRAMES,
  CAST_FRAMES,
  GAUGE_MAX,
  GAUGE_GUARD_GAIN,
  COUNTER_PREP,
  COUNTER_WINDOW,
  COUNTER_FAIL_RECOVERY,
  COUNTER_INTERRUPT_STUN,
  DASH_FRAMES,
  DASH_SPEED,
  BACKDASH_FRAMES,
  BACKDASH_SPEED,
  SPECIAL_COOLDOWN,
  JUGGLE_LAUNCH,
  AIR_HIT_VY,
  DOWN_FRAMES,
  WARP_FRAMES,
} from "./config.js";

export const State = {
  IDLE: "idle",
  WALK: "walk",
  DASH: "dash",
  BACKDASH: "backdash",
  JUMP: "jump",
  LAND: "land",
  ATTACK: "attack",
  GUARD: "guard",
  GUARD_STUN: "guardStun",
  HIT_STUN: "hitStun",
  COUNTER: "counter",
  COUNTER_STRIKE: "counterStrike",
  CAST: "cast",
  DOWN: "down",
  VANISH: "vanish",
  KO: "ko",
};

let nextAttackId = 1;

export class Fighter {
  constructor(name, charId = "baba") {
    this.name = name;
    this.char = CHARS[charId] || CHARS.baba;
    this.charId = this.char.id;
    this.moves = movesOf(this.charId);
    this.reset();
  }

  reset() {
    this.x = 0;
    this.px = null; // 描画の補間用: 1ステップ前の位置
    this.py = 0;
    this.y = 0; // 地面からの高さ(px)
    this.vy = 0;
    this.vx = 0;
    this.facing = 1;
    this.hp = this.char.maxHp;
    this.gauge = 0;
    this.state = State.IDLE;
    this.stateTimer = 0;
    this.stunFrames = 0;
    this.move = null;
    this.moveId = null;
    this.attackFrame = 0;
    this.attackId = 0;
    this.attackHasHit = false;
    this.kbVx = 0;
    this.walkDir = 0; // 描画用: 前進(+1)/後退(-1)
    this.dashDir = 0;
    this.cooldown = 0; // 飛び道具の再使用待ち
    this.buffer = null; // 連携の先行入力
    this.fireTrigger = false; // 飛び道具発射をgameへ通知
    this.comboTaken = 0; // 連続で受けている回数
    this.connected = false; // 今の技が一度でも当たったか(連携の条件)
    this.juggled = false; // 浮かされている(着地でダウン)
    this.bounce = false; // 叩きつけられた(一度弾む)
    this.chase = false; // 打ち上げた相手を追うジャンプ
    this.hangUsed = 0;
    this.status = null; // {kind, t} sour=鈍い heavy=重い blind=見えない
    this.sweep = 0; // 受け流されて流されている向き
    this.sweepT = 0;
    this.route = []; // 当てた技の並び(名前つきコンボの判定)
    this.landed = null; // 描画用: このステップで叩きつけられた
    this.lastHit = null; // 描画用: 直前に受けた技
    this.counterPhase = 0;
    this.castTrigger = false; // CAST終了をgameへ通知するフラグ
    this.flash = 0;
    nextAttackId = 1;
  }

  place(x, facing) {
    this.reset();
    this.x = x;
    this.facing = facing;
  }

  get feetY() {
    return GROUND_Y - this.y;
  }

  get bodyRect() {
    return {
      x: this.x - BODY_W / 2,
      y: this.feetY - BODY_H,
      w: BODY_W,
      h: BODY_H,
    };
  }

  get hurtRect() {
    const b = this.bodyRect;
    if (this.move?.low && this.attackFrame > 3 && this.attackFrame < this.move.startupFrames + this.move.activeFrames + 4) return { x: b.x + 5, y: this.feetY - 42, w: b.w - 10, h: 42 };
    return { x: b.x + 5, y: b.y + 6, w: b.w - 10, h: b.h - 6 };
  }

  // 攻撃判定矩形。offsetX は身体前端(向き側)から内側への距離。
  get attackRect() {
    if (!this.move || !this.move.hitbox || !this.isAttackActive()) return null;
    const hb = this.move.hitbox;
    const frontX = this.x + this.facing * 22;
    const start = this.facing === 1
      ? frontX + hb.offsetX
      : frontX - hb.offsetX - hb.width;
    return {
      x: start,
      y: this.feetY + hb.offsetY,
      w: hb.width,
      h: hb.height,
    };
  }

  isAttackActive() {
    if (this.state !== State.ATTACK && this.state !== State.COUNTER_STRIKE) return false;
    const m = this.move;
    return this.attackFrame >= m.startupFrames && this.attackFrame < m.startupFrames + m.activeFrames;
  }

  // 状態異常による動きの重さ
  get pace() {
    return this.status?.kind === "sour" ? 0.35 : this.status?.kind === "heavy" ? 0.55 : 1;
  }

  canKnowL() {
    return this.gauge >= GAUGE_MAX;
  }

  gainGauge(n) {
    this.gauge = Math.min(GAUGE_MAX, this.gauge + n);
  }

  useKnowL() {
    this.gauge = 0;
  }

  // 1ステップ分の状態進行。input: {move, guard, edges:[...], jump} / CPUスナップショット
  step(input, opponent) {
    this.stateTimer++;
    this.castTrigger = false;
    this.fireTrigger = false;
    this.landed = null;
    this.superTrigger = false;
    if (this.cooldown > 0) this.cooldown--;
    if (this.status && --this.status.t <= 0) this.status = null;
    if (this.sweep) this.stepSweep(opponent);
    if (this.state !== State.HIT_STUN) { this.comboTaken = 0; this.juggled = false; }
    if (opponent.state !== State.HIT_STUN && !this.connected) this.route.length = 0;
    if (this.y === 0 && this.vy <= 0) { this.chase = false; this.hangUsed = 0; }

    // 自動で相手の方を向く(攻撃・知恵袋・構え中は向き固定)
    const locked = [State.ATTACK, State.COUNTER_STRIKE, State.COUNTER, State.CAST, State.KO, State.DASH, State.BACKDASH, State.DOWN, State.VANISH, State.HIT_STUN];
    if (!locked.includes(this.state)) {
      this.facing = opponent.x >= this.x ? 1 : -1;
    }

    // ノックバック減衰
    if (this.kbVx !== 0) {
      this.x += this.kbVx;
      this.kbVx *= 0.82;
      if (Math.abs(this.kbVx) < 0.05) this.kbVx = 0;
    }

    // 重力と着地(全状態共通)
    if (this.y > 0 || this.vy > 0) {
      this.y += this.vy;
      this.vy -= GRAVITY;
      if (this.y <= 0) {
        this.y = 0;
        this.vy = 0;
        this.vx = 0;
        const wasAir = this.state === State.JUMP || (this.state === State.ATTACK && this.moveId?.startsWith("air"));
        if (this.state === State.HIT_STUN && this.bounce) {
          this.bounce = false; // 地面で弾む
          this.y = 0.01;
          this.vy = 6.8;
          this.landed = "slam";
        } else if (this.state === State.HIT_STUN && this.juggled) {
          this.state = State.DOWN;
          this.stateTimer = 0;
          this.juggled = false;
          this.kbVx *= 0.4;
          this.landed = "down";
        } else if (wasAir) {
          this.state = State.LAND;
          this.stateTimer = 0;
          this.stunFrames = LAND_FRAMES;
          this.move = null;
          this.moveId = null;
        } else if (this.state === State.JUMP) {
          this.state = State.IDLE;
          this.stateTimer = 0;
        }
      }
    }

    switch (this.state) {
      case State.IDLE:
      case State.WALK: {
        this.state = State.IDLE;
        this.walkDir = 0;
        if (!input) break;
        const edges = input.edges || [];
        const jumpEdge = edges.includes("jump");
        // 行動優先順: 知恵袋→ガード→強→弱(空中は弱→空中攻撃)
        if (edges.includes("counter") && this.canKnowL()) {
          this.startKnowL();
        } else if (input.guard) {
          this.state = State.GUARD;
          this.stateTimer = 0;
        } else if (edges.includes("special") && this.cooldown === 0) {
          this.startSpecial();
        } else if (edges.includes("heavy")) {
          this.startAttack(COMMANDS[this.command("heavy", input)]);
        } else if (edges.includes("light")) {
          this.startAttack("light");
        } else if (jumpEdge) {
          this.state = State.JUMP;
          this.stateTimer = 0;
          this.vy = JUMP_VY * (this.pace < 1 ? 0.82 : 1);
        } else if (edges.includes("dash") && input.move !== 0 && this.pace === 1) {
          this.startDash(input.move);
        } else if (input.move !== 0) {
          this.state = State.WALK;
          this.walkDir = input.move * this.facing;
          this.x += input.move * MOVE_SPEED * this.char.speed * this.pace * STEP;
        }
        break;
      }
      case State.DASH: {
        const edges = input?.edges || [];
        this.x += this.dashDir * DASH_SPEED * STEP * (1 - this.stateTimer / DASH_FRAMES * 0.45);
        // 前ダッシュは攻撃・ガードへつなげられる
        if (edges.includes("heavy")) this.startAttack("rush");
        else if (edges.includes("light")) this.startAttack("light");
        else if (input?.guard) { this.state = State.GUARD; this.stateTimer = 0; }
        else if (this.stateTimer >= DASH_FRAMES) { this.state = State.IDLE; this.stateTimer = 0; }
        break;
      }
      case State.BACKDASH: {
        this.x += this.dashDir * BACKDASH_SPEED * STEP * (1 - this.stateTimer / BACKDASH_FRAMES * 0.6);
        if (this.stateTimer >= BACKDASH_FRAMES) { this.state = State.IDLE; this.stateTimer = 0; }
        break;
      }
      case State.JUMP: {
        // 空中: 左右移動と弱攻撃(空中攻撃)のみ
        if (input) {
          const edges = input.edges || [];
          if (edges.includes("heavy")) {
            this.startAttack("airHeavy");
          } else if (edges.includes("light")) {
            this.startAttack("air");
          } else if (this.chase) {
            // 打ち上げた相手へ吸い付くように追う
            const gap = opponent.x - this.x - this.facing * 62;
            this.x += Math.max(-7, Math.min(7, gap * 0.2));
          } else {
            this.x += (input.move || 0) * MOVE_SPEED * 0.8 * STEP;
            if (input.guard) {
              // 空中ガードはなし(落下のみ)
            }
          }
        }
        break;
      }
      case State.LAND: {
        if (this.stateTimer >= this.stunFrames) {
          this.state = State.IDLE;
          this.stateTimer = 0;
        }
        break;
      }
      case State.ATTACK:
      case State.COUNTER_STRIKE: {
        this.attackFrame++;
        // 溜めの後半から命中の瞬間までに踏み込む
        if (this.move.lunge && this.y === 0) {
          const from = this.move.creep ? 3 : Math.floor(this.move.startupFrames * 0.55), to = this.move.startupFrames;
          if (this.attackFrame > from && this.attackFrame <= to) this.x += (this.facing * this.move.lunge) / (to - from);
        }
        if (this.moveId === "special" && this.attackFrame === this.move.startupFrames) this.fireTrigger = true;
        // 当たった/ガードさせた攻撃は次の技でキャンセルできる
        const routes = CHAINS[this.moveId];
        // 多段技: 決まったフレームでもう一度当たるようになる
        if (this.move.multi?.includes(this.attackFrame - this.move.startupFrames)) { this.attackHasHit = false; this.multiIndex++; }
        if (routes) {
          for (const e of input?.edges || []) {
            const c = e === "heavy" ? this.command(e, input) : e;
            if (routes[c]) this.buffer = c;
          }
          const multiDone = !this.move.multi || this.multiIndex >= this.move.multi.length;
          if (this.buffer && this.connected && multiDone && this.attackFrame >= this.move.startupFrames + 3 && (this.attackHasHit || !this.move.multi)) {
            const next = routes[this.buffer];
            this.buffer = null;
            if (next === "jump") {
              const launched = this.move.launch;
              this.move = null; this.moveId = null; this.connected = false;
              this.state = State.JUMP; this.stateTimer = 0; this.vy = JUMP_VY * (launched > 16 ? 1.16 : 1); this.chase = true;
              break;
            }
            if (next === "super") { if (this.canKnowL()) { this.useKnowL(); this.startSuper(opponent, true); break; } }
            else if (next !== "special") { this.startAttack(next); break; }
            else if (this.cooldown === 0) { this.startSpecial(); break; }
          }
        }
        const total = this.move.startupFrames + this.move.activeFrames + this.move.recoveryFrames;
        if (this.attackFrame >= total) {
          this.state = this.y > 0 ? State.JUMP : State.IDLE;
          this.stateTimer = 0;
          this.move = null;
          this.moveId = null;
        }
        break;
      }
      case State.GUARD: {
        if (!input || !input.guard || this.y > 0) {
          this.state = State.IDLE;
          this.stateTimer = 0;
        }
        break;
      }
      case State.GUARD_STUN: {
        if (this.stateTimer >= this.stunFrames) {
          if (input && input.guard && this.y === 0) {
            this.state = State.GUARD;
          } else {
            this.state = State.IDLE;
          }
          this.stateTimer = 0;
        }
        break;
      }
      case State.HIT_STUN: {
        if (this.stateTimer >= this.stunFrames && !(this.juggled && this.y > 0)) {
          this.state = this.y > 0 ? State.JUMP : State.IDLE;
          this.stateTimer = 0;
        }
        break;
      }
      case State.DOWN: {
        if (this.stateTimer >= DOWN_FRAMES) { this.state = State.IDLE; this.stateTimer = 0; }
        break;
      }
      case State.VANISH: {
        // 消えている間は当たらない。中ほどで相手の背後(ただの移動なら前後)へ移る
        if (this.stateTimer === Math.floor(WARP_FRAMES / 2)) {
          if (this.vanishTo === "behind") {
            const side = opponent.x + (opponent.x >= this.x ? 1 : -1) * 66;
            this.x = side < ARENA_LEFT + 22 || side > ARENA_RIGHT - 22 ? opponent.x - (side - opponent.x) : side;
          } else this.x += this.dashDir * 150;
          this.facing = opponent.x >= this.x ? 1 : -1;
        }
        if (this.stateTimer >= WARP_FRAMES) {
          if (this.vanishTo === "behind") this.startAttack("superVanish");
          else { this.state = State.IDLE; this.stateTimer = 0; }
        }
        break;
      }
      case State.COUNTER: {
        this.counterPhase++;
        const total = COUNTER_PREP + COUNTER_WINDOW + COUNTER_FAIL_RECOVERY;
        if (this.counterPhase >= total) {
          this.state = this.y > 0 ? State.JUMP : State.IDLE;
          this.stateTimer = 0;
          this.counterPhase = 0;
        }
        break;
      }
      case State.CAST: {
        if (this.stateTimer >= CAST_FRAMES) {
          this.castTrigger = true;
          this.state = State.IDLE;
          this.stateTimer = 0;
        }
        break;
      }
      case State.KO:
        break;
    }

    this.x = Math.max(ARENA_LEFT + BODY_W / 2, Math.min(ARENA_RIGHT - BODY_W / 2, this.x));
  }

  // 受け流した勢いで、低く浮いたまま画面端まで流される
  stepSweep(opponent) {
    this.sweepT++;
    this.x += this.sweep * 15;
    this.vy = this.y > 26 ? 0.2 : 1.6;
    const wall = this.x <= ARENA_LEFT + BODY_W / 2 + 1 || this.x >= ARENA_RIGHT - BODY_W / 2 - 1;
    if (this.state !== State.HIT_STUN || wall || Math.abs(this.x - opponent.x) >= MAX_SEPARATION - 8 || this.sweepT > 50) {
      this.sweep = 0;
      this.landed = "wall";
    }
  }

  // 方向つきの入力名。F=相手側、B=反対側
  command(e, input) {
    const rel = (input?.move || 0) * this.facing;
    return rel > 0 ? `${e}F` : rel < 0 ? `${e}B` : e;
  }

  startAttack(moveId) {
    this.moveId = moveId;
    this.move = this.moves[moveId];
    this.connected = false;
    this.multiIndex = 0;
    this.state = moveId === "counterStrike" ? State.COUNTER_STRIKE : State.ATTACK;
    this.stateTimer = 0;
    this.attackFrame = 0;
    this.attackId = nextAttackId++;
    this.attackHasHit = false;
    this.buffer = null;
    this.vx = 0;
  }

  startSpecial() {
    this.startAttack("special");
    this.cooldown = SPECIAL_COOLDOWN;
  }

  startDash(dir) {
    this.dashDir = dir;
    if (this.char.warp) { this.vanishTo = "dash"; this.state = State.VANISH; this.stateTimer = 0; return; }
    this.state = dir === this.facing ? State.DASH : State.BACKDASH;
    this.stateTimer = 0;
  }

  startKnowL() {
    this.useKnowL();
    this.startSuper(null, false);
  }

  // 知恵袋の発動。cancel=連携から出したとき(構えを省く)
  startSuper(opponent, cancel) {
    const k = this.char.knowl;
    this.superTrigger = k !== "stop" && !(k === "parry" && !cancel); // 発動演出をgameへ通知
    if (k === "rush") this.startAttack("superRush");
    else if (k === "quake") this.startAttack("superQuake");
    else if (k === "vanish") { this.vanishTo = "behind"; this.move = null; this.moveId = null; this.state = State.VANISH; this.stateTimer = 0; }
    else if (k === "parry" && cancel) this.startAttack("counterStrike");
    else if (k === "stop") {
      this.state = State.CAST;
      this.stateTimer = cancel ? Math.floor(CAST_FRAMES * 0.6) : 0;
      this.move = null;
      this.moveId = null;
    } else {
      this.state = State.COUNTER;
      this.stateTimer = 0;
      this.counterPhase = 0;
      this.move = null;
      this.moveId = null;
    }
  }

  startCounter() {
    // 互換用(ゲージチェックなしの直接呼び出し)
    this.state = State.COUNTER;
    this.stateTimer = 0;
    this.counterPhase = 0;
    this.move = null;
    this.moveId = null;
  }

  get counterWindowActive() {
    if (this.state !== State.COUNTER) return false;
    const p = this.counterPhase;
    return p >= COUNTER_PREP && p < COUNTER_PREP + COUNTER_WINDOW;
  }

  applyHit(attacker, move, opts = {}) {
    this.hp = Math.max(0, this.hp - move.damage);
    // 踏ん張り中は痛みだけ受けて技を出し切る
    if (this.move?.armor && this.attackFrame < this.move.startupFrames + this.move.activeFrames && this.hp > 0) return "armor";
    const air = this.y > 0 && this.state === State.HIT_STUN;
    this.comboTaken = this.state === State.HIT_STUN ? this.comboTaken + 1 : 1;
    this.lastHit = move.id || null;
    this.state = State.HIT_STUN;
    this.stunFrames = opts.fromCounter ? COUNTER_INTERRUPT_STUN : move.hitStunFrames;
    this.stateTimer = 0;
    this.attackFrame = 0;
    this.move = null;
    this.moveId = null;
    this.counterPhase = 0;
    this.castTrigger = false;
    if (this.y === 0) this.kbVx = attacker.facing * move.knockback * 0.28;
    else this.vy = Math.max(this.vy, 4); // 空中被弾は軽く打ち上げ
    if (move.launch) this.vy = move.launch;
    if (move.launch >= JUGGLE_LAUNCH) this.juggled = true;
    if (air || this.juggled) {
      this.juggled = true;
      // 当て続けるほど浮きが弱まり、いつかは落ちる
      if (air && !(move.launch >= JUGGLE_LAUNCH)) this.vy = Math.max(1, AIR_HIT_VY - this.comboTaken * 0.28);
      if (air && move.launch >= JUGGLE_LAUNCH) this.vy = Math.max(6, move.launch - this.comboTaken * 0.35);
      if (move.knockback) this.kbVx = attacker.facing * move.knockback * 0.16;
    }
    if (move.sweep) { this.sweep = attacker.facing; this.sweepT = 0; this.juggled = true; this.kbVx = 0; }
    if (move.slam && this.y > 0) { this.vy = -move.slam; this.juggled = true; this.bounce = true; }
    return "hit";
  }

  applyGuardHit(move) {
    this.state = State.GUARD_STUN;
    this.stunFrames = move.guardStunFrames;
    this.stateTimer = 0;
    this.kbVx = -this.facing * 4;
    this.gainGauge(GAUGE_GUARD_GAIN);
    return "guard";
  }

  applyCounterSuccess() {
    this.counterPhase = COUNTER_PREP + COUNTER_WINDOW;
    this.stateTimer = 0;
    this.startAttack("counterStrike");
    this.state = State.COUNTER_STRIKE;
  }
}
