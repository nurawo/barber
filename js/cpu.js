import { PROJECTILES } from "./data/moves.js";
import { State } from "./fighter.js";
import { LEVELS, CPU_MIN_INTERVAL, CPU_MAX_INTERVAL, CPU_REACT_DELAY_MIN, CPU_REACT_DELAY_MAX } from "./config.js";

const CMD = {
  light: { key: "light" }, light2: { key: "light" }, light3: { key: "light" }, air: { key: "light" }, air2: { key: "light" },
  heavy: { key: "heavy" }, heavy2: { key: "heavy" }, finA: { key: "heavy" }, finB: { key: "heavy" }, airHeavy: { key: "heavy" },
  rush: { key: "heavy", dir: 1 }, upper: { key: "heavy", dir: -1 }, special: { key: "special" },
};
const HEAVIES = new Set(["heavy", "heavy2", "finA", "finB"]);

const rand = (a, b) => a + Math.random() * (b - a);
const randi = (a, b) => Math.floor(rand(a, b + 1));

// 簡易CPU。通常の操作経路(入力スナップショット)だけを使い、直接ダメージを与えない。
export class CPU {
  constructor() {
    this.level = LEVELS.normal;
    this.moveDir = 0;
    this.guardHeld = false;
    this.guardTimer = 0;
    this.thinkTimer = 0;
    this.reactTimer = 0; // 敵攻撃への反応待ち
    this.reactArmed = false;
    this.pendingEdges = [];
    this.plan = null; // 狙っているコンボの残り
    this.dir = 0;
  }

  reset() {
    this.moveDir = 0;
    this.guardHeld = false;
    this.guardTimer = 0;
    this.thinkTimer = randi(0, CPU_MIN_INTERVAL);
    this.reactTimer = 0;
    this.reactArmed = false;
    this.pendingEdges.length = 0;
    this.plan = null;
    this.dir = 0;
  }

  // 戦闘ステップごとに呼ぶ。自分=cpu, 相手=player
  poll(cpu, player) {
    this.follow(cpu, player);
    const snap = { move: this.dir || this.moveDir, guard: this.guardHeld, edges: this.pendingEdges.splice(0) };
    this.dir = 0;

    // 敵の攻撃動作を認識 → 一定確率でガード(判断遅延あり)
    // 新聞紙で目の前が見えない間は反応できない
    const blind = cpu.status?.kind === "blind";
    const enemyAttacking = !blind && player.state === State.ATTACK || player.state === State.COUNTER_STRIKE;
    if (enemyAttacking && !this.reactArmed && Math.abs(player.x - cpu.x) < 220) {
      if (Math.random() < this.level.guard) {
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
      this.thinkTimer = Math.round(randi(CPU_MIN_INTERVAL, CPU_MAX_INTERVAL) * this.level.think);
    }

    return snap;
  }

  // 名前つきコンボを一つ選び、最初の技を出す
  aim(cpu) {
    const list = cpu.char.combos, weights = [3, 3, 2.5, 1.6, 1.6, 1];
    let r = Math.random() * weights.reduce((a, b) => a + b, 0), i = 0;
    while ((r -= weights[i]) > 0) i++;
    this.plan = list[i].seq.slice();
    this.press(cpu, this.plan.shift());
  }

  press(cpu, id) {
    const e = CMD[id];
    if (this.planAge === undefined || !this.plan || cpu.state !== State.ATTACK) this.planAge = 0;
    this.pendingEdges.push(e.key);
    this.dir = (e.dir || 0) * cpu.facing;
    this.moveDir = 0;
  }

  // 当たっている間だけ、選んだコンボを続ける。難しさで成功率が変わる
  follow(cpu, player) {
    if (!this.plan?.length) return;
    this.planAge++;
    const idle = cpu.state === State.IDLE || cpu.state === State.WALK || cpu.state === State.LAND;
    if (cpu.state === State.HIT_STUN || cpu.state === State.GUARD || cpu.state === State.DOWN || (idle && this.planAge > 4) || this.planAge > 240) { this.plan = null; return; }
    // 打ち上げたら追って跳ぶ
    if (cpu.moveId === "upper" && cpu.connected) { if (cpu.attackFrame === cpu.move.startupFrames + 4) this.pendingEdges.push("jump"); return; }
    if (cpu.state === State.JUMP) { if (cpu.chase && cpu.stateTimer > 5 && Math.abs(player.y - cpu.y) < 70) this.press(cpu, this.plan.shift()); return; }
    if (cpu.state !== State.ATTACK || !cpu.connected || cpu.attackFrame !== cpu.move.startupFrames + 2 + (cpu.move.multi ? cpu.move.activeFrames : 0)) return;
    if (Math.random() > this.level.combo) { this.plan = null; return; }
    if (player.state === State.GUARD_STUN && Math.random() < 0.5) { this.plan = null; return; }
    if (cpu.canKnowL() && HEAVIES.has(cpu.moveId) && Math.random() < 0.6) { this.pendingEdges.push("counter"); this.plan = null; return; }
    this.press(cpu, this.plan.shift());
  }

  think(cpu, player) {
    const dist = Math.abs(player.x - cpu.x);
    const inRange = dist < 130;

    // 知恵袋ゲージが満タンなら状況に応じて使用(低頻度の揺らぎあり)
    if (cpu.canKnowL() && cpu.state === State.IDLE) {
      const enemyThreat = player.state === State.ATTACK || player.state === State.COUNTER_STRIKE || player.state === State.CAST;
      if ((enemyThreat && dist < 170 && Math.random() < 0.5) ||
          (cpu.char.knowl === "stop" && dist > 140 && Math.random() < 0.4) ||
          (!enemyThreat && dist < 120 && Math.random() < 0.15)) {
        this.pendingEdges.push("counter");
        this.moveDir = 0;
        return;
      }
    }

    // 空中の相手へjump迎撃 or 自分が空中なら空中攻撃
    if (player.y > 30 && dist < 150 && cpu.y === 0 && Math.random() < 0.3) {
      this.pendingEdges.push("jump");
      this.moveDir = player.x > cpu.x ? 1 : -1;
      return;
    }
    if (cpu.y > 20 && dist < 110 && Math.random() < 0.4) {
      this.pendingEdges.push("light"); // JUMP中は空中攻撃になる
      return;
    }

    if (cpu.state === State.ATTACK) return; // 連携は follow が受け持つ

    // 飛び道具が来ていたら跳ぶか守る
    if (dist > 150 && player.moveId === "special" && Math.random() < this.level.guard * 1.3) {
      if (Math.random() < 0.5) this.pendingEdges.push("jump");
      else this.guardTimer = 40;
      return;
    }

    if (cpu.status?.kind === "blind" && Math.random() < 0.7) { this.moveDir = 0; return; }
    const shot = PROJECTILES[cpu.char.special];
    if (dist > shot.min && dist < shot.max && cpu.cooldown === 0 && Math.random() < 0.28 * this.level.attack) {
      this.pendingEdges.push("special");
      return;
    }

    if (!inRange) {
      // 遠い: 接近(ときどき跳ぶ)
      this.moveDir = player.x > cpu.x ? 1 : -1;
      if (Math.random() < 0.08) this.pendingEdges.push("jump");
      else if (dist > 180 && Math.random() < 0.22 * this.level.attack) this.pendingEdges.push("dash");
      return;
    }

    // 届く距離: 弱/強/待機を確率で
    const r = Math.random() / this.level.attack;
    if (r < 0.62) {
      this.aim(cpu);
    } else if (r < 0.72) {
      // 距離を調整
      this.moveDir = dist > 90 ? (player.x > cpu.x ? 1 : -1) : 0;
    } else {
      this.moveDir = 0;
    }
  }
}
