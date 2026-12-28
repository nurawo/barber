import { State } from "./fighter.js";
import { COUNTER_PUSHBACK, GUARD_PUSHBACK } from "./config.js";

function overlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function isFrontAttack(attacker, defender) {
  // 攻撃が防御側の正面から来ているか
  const dir = Math.sign(attacker.x - defender.x);
  return dir !== 0 && dir === defender.facing;
}

// 両者の攻撃接触を先に収集し、その後に結果を適用する(相打ちを許容するため)。
// 戻り値: [{type, move, attacker, defender}]
export function resolveCombat(fighters, events) {
  const contacts = [];

  for (const attacker of fighters) {
    if (attacker.attackHasHit) continue;
    if (attacker.state !== State.ATTACK && attacker.state !== State.COUNTER_STRIKE) continue;
    const rect = attacker.attackRect;
    if (!rect) continue;
    const defender = fighters.find((f) => f !== attacker);
    if (!defender || defender.state === State.KO) continue;
    if (overlap(rect, defender.hurtRect)) {
      contacts.push({ attacker, defender, move: attacker.move });
    }
  }

  for (const c of contacts) {
    const { attacker, defender, move } = c;
    if (defender.state === State.KO) continue;
    attacker.attackHasHit = true;

    // 同じ接触の優先順: 知恵袋成立 → ガード → 被弾
    const counterStrikeMove = move.id === "counterStrike";
    const front = isFrontAttack(attacker, defender);

    if (!counterStrikeMove && defender.counterWindowActive && front) {
      // 知恵袋成功: 相手の攻撃を無効化し反撃へ
      defender.applyCounterSuccess();
      attacker.applyHit(defender, { damage: 0, hitStunFrames: 0, knockback: 0 }, { fromCounter: true });
      attacker.kbVx = defender.facing * COUNTER_PUSHBACK * 0.28;
      events.push({ type: "counter", fighter: defender, attacker, defender, move });
      continue;
    }

    const guarding = defender.state === State.GUARD || defender.state === State.GUARD_STUN;
    if (guarding && front) {
      defender.applyGuardHit(move);
      attacker.kbVx = -attacker.facing * GUARD_PUSHBACK[move.id] * 0.28;
      events.push({ type: "guard", move, attacker, defender });
      continue;
    }

    // 被弾(背後からの攻撃はガード不可、通常どおりヒット)
    // 命中時は攻撃側・防御側ともダメージ分だけ知恵袋ゲージが溜まる
    attacker.gainGauge(move.damage);
    defender.gainGauge(move.damage);
    defender.applyHit(attacker, move);
    events.push({
      type: move.id === "heavy" || move.id === "counterStrike" ? "hitHeavy" : "hitLight",
      move,
      attacker,
      defender,
    });
  }

  return contacts;
}
