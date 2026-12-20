import { MOVES } from "./data/moves.js";
import {
  STEP,
  BODY_W,
  BODY_H,
  GROUND_Y,
  ARENA_LEFT,
  ARENA_RIGHT,
  MOVE_SPEED,
  PLAYER_HP,
  COUNTER_PREP,
  COUNTER_WINDOW,
  COUNTER_FAIL_RECOVERY,
  COUNTER_INTERRUPT_STUN,
} from "./config.js";

export const State = {
  IDLE: "idle",
  WALK: "walk",
  ATTACK: "attack",
  GUARD: "guard",
  GUARD_STUN: "guardStun",
  HIT_STUN: "hitStun",
  COUNTER: "counter",
  COUNTER_STRIKE: "counterStrike",
  KO: "ko",
};

let nextAttackId = 1;

export class Fighter {
  constructor(name, palette) {
    this.name = name;
    this.palette = palette; // { shirt, apron, trim }
    this.reset();
  }

  reset() {
    this.x = 0;
    this.facing = 1;
    this.hp = PLAYER_HP;
    this.state = State.IDLE;
    this.stateTimer = 0; // 状態内の経過フレーム
    this.move = null; // 現在の技データ
    this.moveId = null; // 'light' | 'heavy' | 'counterStrike'
    this.attackFrame = 0; // 技開始からのフレーム
    this.attackId = 0;
    this.attackHasHit = false;
    this.kbVx = 0; // ノックバック速度 px/step
    this.counterPhase = 0; // counter内のフェーズ
    this.debugFlash = 0;
    nextAttackId = 1;
  }

  place(x, facing) {
    this.x = x;
    this.facing = facing;
    this.hp = PLAYER_HP;
    this.state = State.IDLE;
    this.stateTimer = 0;
    this.move = null;
    this.moveId = null;
    this.attackFrame = 0;
    this.attackId = 0;
    this.attackHasHit = false;
    this.kbVx = 0;
    this.counterPhase = 0;
  }

  get bodyRect() {
    return {
      x: this.x - BODY_W / 2,
      y: GROUND_Y - BODY_H,
      w: BODY_W,
      h: BODY_H,
    };
  }

  get hurtRect() {
    // 食らい判定は身体より少し小さく
    const b = this.bodyRect;
    return { x: b.x + 5, y: b.y + 6, w: b.w - 10, h: b.h - 6 };
  }

  // 攻撃判定矩形。offsetX は身体前端(向き側)から内側への距離。
  get attackRect() {
    if (!this.move || !this.isAttackActive()) return null;
    const hb = this.move.hitbox;
    const frontX = this.x + this.facing * 22; // 身体前端
    const start = this.facing === 1
      ? frontX + hb.offsetX
      : frontX - hb.offsetX - hb.width;
    return {
      x: start,
      y: GROUND_Y + hb.offsetY,
      w: hb.width,
      h: hb.height,
    };
  }

  isAttackActive() {
    if (this.state !== State.ATTACK && this.state !== State.COUNTER_STRIKE) return false;
    const m = this.move;
    return this.attackFrame >= m.startupFrames && this.attackFrame < m.startupFrames + m.activeFrames;
  }

  canAct() {
    return this.state === State.IDLE || this.state === State.WALK || this.state === State.GUARD;
  }

  // 1ステップ分の状態進行。input: {move:-1|0|1, guard:bool, edges:[...]} / null(CPU以外)
  step(input, opponent) {
    this.stateTimer++;

    // 自動で相手の方を向く(攻撃・知恵袋中は向き固定)
    if (this.state !== State.ATTACK && this.state !== State.COUNTER_STRIKE && this.state !== State.COUNTER && this.state !== State.KO) {
      this.facing = opponent.x >= this.x ? 1 : -1;
    }

    // ノックバック減衰
    if (this.kbVx !== 0) {
      this.x += this.kbVx;
      this.kbVx *= 0.82;
      if (Math.abs(this.kbVx) < 0.05) this.kbVx = 0;
    }

    switch (this.state) {
      case State.IDLE:
      case State.WALK: {
        this.state = State.IDLE;
        if (!input) break;
        // 行動ボタン同時入力の優先順: 知恵袋→ガード→強→弱
        const edges = input.edges;
        if (edges.includes("counter")) {
          this.startCounter();
        } else if (input.guard) {
          this.state = State.GUARD;
          this.stateTimer = 0;
        } else if (edges.includes("heavy")) {
          this.startAttack("heavy");
        } else if (edges.includes("light")) {
          this.startAttack("light");
        } else if (input.move !== 0) {
          this.state = State.WALK;
          this.x += input.move * MOVE_SPEED * STEP;
        }
        break;
      }
      case State.ATTACK:
      case State.COUNTER_STRIKE: {
        this.attackFrame++;
        const total = this.move.startupFrames + this.move.activeFrames + this.move.recoveryFrames;
        if (this.attackFrame >= total) {
          this.state = State.IDLE;
          this.stateTimer = 0;
          this.move = null;
          this.moveId = null;
        }
        break;
      }
      case State.GUARD: {
        if (!input || !input.guard) {
          this.state = State.IDLE;
          this.stateTimer = 0;
        }
        break;
      }
      case State.GUARD_STUN: {
        if (this.stateTimer >= this.stunFrames) {
          // ガードボタンが押され続けていればガード継続
          if (input && input.guard) {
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
          this.state = State.IDLE;
          this.stateTimer = 0;
        }
        break;
      }
      case State.COUNTER: {
        this.counterPhase++;
        const total = COUNTER_PREP + COUNTER_WINDOW + COUNTER_FAIL_RECOVERY;
        if (this.counterPhase >= total) {
          this.state = State.IDLE;
          this.stateTimer = 0;
          this.counterPhase = 0;
        }
        break;
      }
      case State.KO:
        break;
    }

    // ステージ内クランプ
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
  }

  startCounter() {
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

  // 被弾処理。戻り値はイベント種別。
  applyHit(attacker, move, opts = {}) {
    this.hp = Math.max(0, this.hp - move.damage);
    if (opts.fromCounter) {
      this.state = State.HIT_STUN;
      this.stunFrames = COUNTER_INTERRUPT_STUN;
    } else {
      this.state = State.HIT_STUN;
      this.stunFrames = move.hitStunFrames;
    }
    this.stateTimer = 0;
    this.attackFrame = 0;
    this.move = null;
    this.moveId = null;
    this.kbVx = attacker.facing * move.knockback * 0.28;
    this.counterPhase = 0;
    return "hit";
  }

  applyGuardHit(move) {
    this.state = State.GUARD_STUN;
    this.stunFrames = move.guardStunFrames;
    this.stateTimer = 0;
    this.kbVx = -this.facing * 4; // 小さく押し戻される
    return "guard";
  }

  applyCounterSuccess() {
    // 知恵袋成功: 反撃へ。失敗硬直は counterPhase が total 未満のまま進む。
    this.counterPhase = COUNTER_PREP + COUNTER_WINDOW; // 残りを成功扱いで打ち切る
    this.stateTimer = 0;
    this.startAttack("counterStrike");
    this.state = State.COUNTER_STRIKE;
  }
}
