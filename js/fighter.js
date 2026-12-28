import { MOVES } from "./data/moves.js";
import { CHARS } from "./data/chars.js";
import {
  STEP,
  BODY_W,
  BODY_H,
  GROUND_Y,
  ARENA_LEFT,
  ARENA_RIGHT,
  MOVE_SPEED,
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
} from "./config.js";

export const State = {
  IDLE: "idle",
  WALK: "walk",
  JUMP: "jump",
  LAND: "land",
  ATTACK: "attack",
  GUARD: "guard",
  GUARD_STUN: "guardStun",
  HIT_STUN: "hitStun",
  COUNTER: "counter",
  COUNTER_STRIKE: "counterStrike",
  CAST: "cast",
  KO: "ko",
};

let nextAttackId = 1;

export class Fighter {
  constructor(name, charId = "baba") {
    this.name = name;
    this.char = CHARS[charId] || CHARS.baba;
    this.charId = this.char.id;
    this.reset();
  }

  reset() {
    this.x = 0;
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
    return { x: b.x + 5, y: b.y + 6, w: b.w - 10, h: b.h - 6 };
  }

  // 攻撃判定矩形。offsetX は身体前端(向き側)から内側への距離。
  get attackRect() {
    if (!this.move || !this.isAttackActive()) return null;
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

    // 自動で相手の方を向く(攻撃・知恵袋・構え中は向き固定)
    const locked = [State.ATTACK, State.COUNTER_STRIKE, State.COUNTER, State.CAST, State.KO];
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
        const wasAir = this.state === State.JUMP || (this.state === State.ATTACK && this.moveId === "air");
        if (wasAir) {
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
        if (!input) break;
        const edges = input.edges || [];
        const jumpEdge = edges.includes("jump");
        // 行動優先順: 知恵袋→ガード→強→弱(空中は弱→空中攻撃)
        if (edges.includes("counter") && this.canKnowL()) {
          this.startKnowL();
        } else if (input.guard) {
          this.state = State.GUARD;
          this.stateTimer = 0;
        } else if (edges.includes("heavy")) {
          this.startAttack("heavy");
        } else if (edges.includes("light")) {
          this.startAttack("light");
        } else if (jumpEdge) {
          this.state = State.JUMP;
          this.stateTimer = 0;
          this.vy = JUMP_VY;
        } else if (input.move !== 0) {
          this.state = State.WALK;
          this.x += input.move * MOVE_SPEED * STEP;
        }
        break;
      }
      case State.JUMP: {
        // 空中: 左右移動と弱攻撃(空中攻撃)のみ
        if (input) {
          const edges = input.edges || [];
          if (edges.includes("light")) {
            this.startAttack("air");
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
        if (this.stateTimer >= this.stunFrames) {
          this.state = this.y > 0 ? State.JUMP : State.IDLE;
          this.stateTimer = 0;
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

  startAttack(moveId) {
    this.moveId = moveId;
    this.move = MOVES[moveId];
    this.state = moveId === "counterStrike" ? State.COUNTER_STRIKE : State.ATTACK;
    this.stateTimer = 0;
    this.attackFrame = 0;
    this.attackId = nextAttackId++;
    this.attackHasHit = false;
    this.vx = 0;
  }

  startKnowL() {
    this.useKnowL();
    if (this.char.knowl === "stop") {
      this.state = State.CAST;
      this.stateTimer = 0;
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
