import { State } from "./fighter.js";
import { CPU_MIN_INTERVAL, CPU_MAX_INTERVAL, CPU_REACT_DELAY_MIN, CPU_REACT_DELAY_MAX } from "./config.js";

const rand = (a, b) => a + Math.random() * (b - a);
const randi = (a, b) => Math.floor(rand(a, b + 1));

// 簡易CPU。通常の操作経路(入力スナップショット)だけを使い、直接ダメージを与えない。
export class CPU {
  constructor() {
    this.moveDir = 0;
    this.guardHeld = false;
    this.guardTimer = 0;
    this.thinkTimer = 0;
    this.reactTimer = 0; // 敵攻撃への反応待ち
    this.reactArmed = false;
    this.pendingEdges = [];
  }

  reset() {
    this.moveDir = 0;
    this.guardHeld = false;
    this.guardTimer = 0;
    this.thinkTimer = randi(0, CPU_MIN_INTERVAL);
    this.reactTimer = 0;
    this.reactArmed = false;
    this.pendingEdges.length = 0;
  }

  // 戦闘ステップごとに呼ぶ。自分=cpu, 相手=player
  poll(cpu, player) {
    const snap = { move: this.moveDir, guard: this.guardHeld, edges: this.pendingEdges.splice(0) };

    // 敵の攻撃動作を認識 → 一定確率でガード(判断遅延あり)
    const enemyAttacking = player.state === State.ATTACK || player.state === State.COUNTER_STRIKE;
    if (enemyAttacking && !this.reactArmed && Math.abs(player.x - cpu.x) < 220) {
      if (Math.random() < 0.45) {
        this.reactArmed = true;
        this.reactTimer = randi(CPU_REACT_DELAY_MIN, CPU_REACT_DELAY_MAX);
      }
    }
    if (this.reactArmed) {
      if (--this.reactTimer <= 0) {
        this.guardHeld = true;
        this.guardTimer = randi(14, 26);
        this.reactArmed = false;
      }
    }
    if (this.guardTimer > 0) {
      this.guardTimer--;
      this.guardHeld = true;
      this.moveDir = 0;
      return snap;
    }
    this.guardHeld = false;

    if (--this.thinkTimer <= 0) {
      this.think(cpu, player);
      this.thinkTimer = randi(CPU_MIN_INTERVAL, CPU_MAX_INTERVAL);
    }

    return snap;
  }

  think(cpu, player) {
    const dist = Math.abs(player.x - cpu.x);
    const inRange = dist < 130;

    // 知恵袋: 低頻度。敵が攻撃モーション or 接近してきた時のみ
    const enemyThreat = player.state === State.ATTACK || player.state === State.WALK;
    if (cpu.state === State.IDLE && enemyThreat && Math.random() < 0.06 && dist < 160) {
      this.pendingEdges.push("counter");
      this.moveDir = 0;
      return;
    }

    if (!inRange) {
      // 遠い: 接近
      this.moveDir = player.x > cpu.x ? 1 : -1;
      return;
    }

    // 届く距離: 弱/強/待機を確率で
    const r = Math.random();
    if (r < 0.45) {
      this.pendingEdges.push("light");
    } else if (r < 0.62) {
      this.pendingEdges.push("heavy");
    } else if (r < 0.72) {
      // 距離を調整
      this.moveDir = dist > 90 ? (player.x > cpu.x ? 1 : -1) : 0;
    } else {
      this.moveDir = 0;
    }
  }
}
