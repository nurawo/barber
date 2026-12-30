import { State } from "./fighter.js";
import { COUNTER_PUSHBACK, GUARD_PUSHBACK, COMBO_SCALE, AIR_HANG_VY, MAX_COMBO, ARENA_LEFT, ARENA_RIGHT, STEP, GROUND_Y } from "./config.js";
import { PROJECTILES, SLIP } from "./data/moves.js";

export function overlap(a, b) {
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
  const contacts = []; // 接触を集める

  for (const attacker of fighters) {
    if (attacker.attackHasHit) continue;
    if (attacker.state !== State.ATTACK && attacker.state !== State.COUNTER_STRIKE) continue;
    const rect = attacker.attackRect;
    if (!rect) continue;
    const defender = fighters.find((f) => f !== attacker);
    if (!defender || untouchable(defender)) continue;
    if (overlap(rect, defender.hurtRect)) {
      contacts.push({ attacker, defender, move: lastHit(attacker, attacker.move) });
    }
  }

  for (const c of contacts) {
    const { attacker, defender, move } = c;
    if (defender.state === State.KO) continue;
    attacker.attackHasHit = true;
    attacker.connected = true;

    applyContact(attacker, defender, move, events);
  }

  return contacts;
}

const HEAVY = new Set(["heavy", "heavy2", "finB", "upper", "airHeavy", "counterStrike", "timeBurst", "superQuake", "superVanish"]);
const isHeavy = (m) => HEAVY.has(m.id) || !!m.last;
export const untouchable = (f) => f.state === State.KO || f.state === State.DOWN || f.state === State.VANISH;

// 多段技の最後の1発は強く吹き飛ばす
const lastHit = (attacker, move) => (move.multi && attacker.multiIndex >= move.multi.length
  ? { ...move, last: true, damage: move.lastDamage, launch: move.lastLaunch, knockback: move.lastKnockback, hitStunFrames: 34, hitStopFrames: 7 } : move);

// 1つの接触の結果を適用する。優先順: 知恵袋成立 → ガード → 被弾
function applyContact(attacker, defender, move, events) {
  const front = isFrontAttack(attacker, defender);

  if (move.id !== "counterStrike" && defender.counterWindowActive && front) {
    // 知恵袋成功: 相手の攻撃を無効化し反撃へ
    defender.applyCounterSuccess();
    attacker.applyHit(defender, { damage: 0, hitStunFrames: 0, knockback: 0 }, { fromCounter: true });
    attacker.kbVx = defender.facing * COUNTER_PUSHBACK * 0.28;
    events.push({ type: "counter", fighter: defender, attacker, defender, move });
    return;
  }

  const guarding = defender.state === State.GUARD || defender.state === State.GUARD_STUN;
  if (guarding && front) {
    defender.applyGuardHit(move);
    attacker.kbVx = -attacker.facing * (GUARD_PUSHBACK[move.id] ?? 6) * 0.28;
    events.push({ type: "guard", move, attacker, defender });
    return;
  }

  applyDamage(attacker, defender, move, events);
}

// 被弾。連続ヒットはダメージを補正し、双方の知恵袋ゲージを溜める。
export function applyDamage(attacker, defender, move, events) {
  const chain = defender.state === State.HIT_STUN ? defender.comboTaken : 0;
  const damage = Math.max(1, Math.round(move.damage * Math.max(0.3, Math.pow(COMBO_SCALE, chain))));
  const dealt = { ...move, damage };
  attacker.gainGauge(damage);
  defender.gainGauge(damage);
  const armored = defender.applyHit(attacker, dealt) === "armor";
  if (!armored) {
    // 当て続けの上限: 叩き落として仕切り直す
    if (chain >= MAX_COMBO && defender.y > 0) { defender.vy = -12; defender.juggled = true; }
    // 空中で当てた側は、もう一撃出せるだけ宙にとどまる
    if (attacker.y > 0 && attacker.hangUsed < 3 && !move.slam && attacker.step) { attacker.vy = AIR_HANG_VY; attacker.hangUsed++; }
  }
  events.push({ type: isHeavy(move) ? "hitHeavy" : "hitLight", move: dealt, attacker, defender, combo: armored ? 0 : defender.comboTaken, armored });
}

// 飛び道具を出す。炒り豆だけは一度に何粒も散る
export function spawnProjectiles(owner) {
  const spec = PROJECTILES[owner.char.special];
  return Array.from({ length: spec.scatter || 1 }, (_, i) => ({
    owner, kind: owner.char.special, spec, dir: owner.facing, age: 0, dead: false, n: i,
    x: owner.x + owner.facing * (46 - i * 3), y: owner.feetY - 66 - i * 3,
    vx: spec.speed * (1 + i * 0.07), vy: (spec.arc?.[0] || 0) + i * 0.55, ground: false,
  }));
}

const projRect = (p) => (p.ground
  ? { x: p.x - 52, y: GROUND_Y - 14, w: 104, h: 14 }
  : { x: p.x - p.spec.width / 2, y: p.y - p.spec.height / 2, w: p.spec.width, h: p.spec.height });

export function stepProjectiles(list, fighters, events) {
  for (const p of list) {
    p.age++;
    const s = p.spec;
    if (p.ground) { if (p.age > s.patch) p.dead = true; continue; }
    p.x += p.dir * p.vx * STEP;
    if (s.bounce) p.y = GROUND_Y - 26 - Math.abs(Math.cos(p.age * 0.13)) * 46;
    if (s.arc) {
      p.y -= p.vy;
      p.vy -= s.arc[1];
      if (p.y > GROUND_Y - 8) {
        if (s.patch) { // 茶殻が床に広がる
          Object.assign(p, { ground: true, age: 0, y: GROUND_Y });
          // 床に残るのは一人一か所まで
          for (const q of list) if (q !== p && q.ground && q.owner === p.owner) q.dead = true;
        } else p.dead = true;
        events.push({ type: "thud", x: p.x, y: GROUND_Y, kind: p.kind });
      }
    }
    if (p.x < ARENA_LEFT - 60 || p.x > ARENA_RIGHT + 60) p.dead = true;
  }
  // 飛び道具どうしは相殺
  for (const a of list) for (const b of list) {
    if (a === b || a.dead || b.dead || a.owner === b.owner || a.ground || b.ground) continue;
    if (overlap(projRect(a), projRect(b))) {
      a.dead = b.dead = true;
      events.push({ type: "clash", x: (a.x + b.x) / 2, y: a.y });
    }
  }
  for (const p of list) {
    if (p.dead) continue;
    const defender = fighters.find((f) => f !== p.owner);
    if (untouchable(defender) || !overlap(projRect(p), defender.hurtRect)) continue;
    if (p.ground) {
      // 茶殻で足を滑らせる(宙にいる・踏ん張っている相手には効かない)
      if (defender.y > 0 || defender.state === State.HIT_STUN || defender.move?.armor || defender.counterWindowActive) continue;
      p.dead = true;
      const dir = Math.sign(defender.x - p.owner.x) || p.dir;
      applyDamage({ x: defender.x - dir * 50, facing: dir, gainGauge: (n) => p.owner.gainGauge(n) }, defender, SLIP, events);
      Object.assign(events[events.length - 1], { attacker: p.owner, projectile: p });
      continue;
    }
    // 受け流しの受付中なら持ち主を入れ替えて打ち返す
    if (defender.counterWindowActive && p.dir === -defender.facing) {
      p.owner = defender;
      p.age = 0;
      p.vy = p.spec.arc?.[0] || 0;
      p.dir *= -1;
      p.x += p.dir * 30;
      events.push({ type: "reflect", x: p.x, y: p.y, fighter: defender });
      continue;
    }
    p.dead = true;
    // 位置関係は弾の来た向きで判定する
    const from = { x: defender.x - p.dir * 50, facing: p.dir, kbVx: 0, gainGauge: (n) => p.owner.gainGauge(n) };
    const local = [];
    applyContact(from, defender, p.spec, local);
    for (const ev of local) {
      if (p.spec.status && ev.type.startsWith("hit")) defender.status = { kind: p.spec.status[0], t: p.spec.status[1] };
      events.push({ ...ev, attacker: p.owner, projectile: p });
    }
  }
  for (let i = list.length - 1; i >= 0; i--) if (list[i].dead) list.splice(i, 1);
}
