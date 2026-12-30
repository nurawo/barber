// 技の性能データ。数値調整はこのファイルで行う。フレームは1/60秒。
// offsetX は「向いている側の身体前端」基準。
//   lunge … 踏み込み(px)            launch … 当てた相手を浮かせる初速
//   multi … 発生から数えて再び当たるフレーム  slam … 空中の相手を叩き落とす
//   creep … 出始めからじわじわ進む    low … 体を低くして上の攻撃をくぐる
//   sweep … 当てた相手を画面端まで流す
//   armor … 発生まで怯まない          lastLaunch … 最後の1発だけ浮かせる
import { CHARS } from "./chars.js";

const BODY_FRONT = 22; // 身体判定の半分(前端までの距離)
const mv = (id, name, [s, a, r], damage, [hs, gs, stop], knockback, [y, w, h], extra = {}) => ({
  id, name, startupFrames: s, activeFrames: a, recoveryFrames: r, damage, hitStunFrames: hs, guardStunFrames: gs, hitStopFrames: stop, knockback,
  lunge: 0, launch: 0, hitbox: w ? { offsetX: BODY_FRONT, offsetY: y, width: w, height: h } : null, ...extra,
});

// 「さ・し・す・せ」は2拍ずつ、少し溜めて最後に「そ(味噌)」
export const RUSH_BEATS = [0, 4, 10, 14, 20, 24, 30, 34, 46];

export const MOVES = Object.fromEntries([
  // 地上の基本技と連携
  mv("light", "弱", [6, 3, 15], 8, [14, 10, 3], 24, [-78, 70, 42], { lunge: 16 }),
  mv("light2", "弱二段", [6, 3, 17], 7, [23, 11, 4], 18, [-86, 78, 50], { lunge: 26 }),
  mv("light3", "弱三段", [7, 3, 19], 8, [25, 12, 5], 16, [-84, 84, 56], { lunge: 30 }),
  mv("heavy", "強", [15, 4, 25], 18, [26, 18, 5], 40, [-80, 110, 46], { lunge: 38, launch: 6.4 }),
  mv("heavy2", "強二段", [11, 4, 26], 13, [30, 18, 6], 52, [-90, 116, 70], { lunge: 44, launch: 9.4 }),
  mv("finA", "締めの大技", [12, 17, 26], 6, [24, 16, 4], 10, [-92, 122, 80], { lunge: 40, multi: [5, 10, 15], lastLaunch: 10.5, lastKnockback: 66, lastDamage: 12 }),
  mv("finB", "崩しの一撃", [12, 4, 24], 15, [30, 18, 6], 66, [-88, 112, 66], { lunge: 46, launch: 9.2 }),
  mv("rush", "突進", [12, 6, 24], 12, [27, 16, 5], 26, [-84, 78, 62], { lunge: 128 }),
  mv("upper", "打ち上げ", [9, 5, 28], 11, [40, 15, 6], 6, [-150, 78, 140], { lunge: 24, launch: 14.4 }),
  // 空中
  mv("air", "空中弱", [6, 12, 30], 8, [20, 12, 3], 20, [-120, 90, 95]),
  mv("air2", "空中弱二段", [5, 6, 24], 7, [24, 12, 4], 18, [-125, 92, 110]),
  mv("airHeavy", "叩き落とし", [8, 8, 26], 13, [34, 16, 6], 34, [-118, 96, 120], { slam: 15 }),
  // 知恵袋から出る技
  mv("counterStrike", "知恵袋の返し", [4, 3, 18], 24, [34, 14, 4], 62, [-78, 125, 44], { lunge: 46, launch: 9.6 }),
  mv("superRush", "さしすせそ", [8, 51, 22], 3, [26, 9, 2], 3, [-100, 112, 92], { lunge: 118, multi: RUSH_BEATS.slice(1), lastLaunch: 12, lastKnockback: 74, lastDamage: 12 }),
  mv("superQuake", "大地の一撃", [24, 7, 38], 28, [36, 26, 9], 40, [-34, 330, 34], { launch: 13.6, armor: true }),
  mv("superVanish", "背後の一突き", [7, 5, 24], 27, [36, 16, 7], 70, [-92, 104, 76], { lunge: 24, launch: 10.8 }),
  // 飛び道具を出す動作(本体に攻撃判定はない)
  mv("special", "得意技", [15, 1, 24], 0, [0, 0, 0], 0, [0, 0, 0]),
].map((m) => [m.id, m]));

// 飛び道具。speed=px/秒
const shot = (o) => ({ id: "projectile", name: "飛び道具", damage: 11, hitStunFrames: 22, guardStunFrames: 14, hitStopFrames: 4, knockback: 34, launch: 0, width: 40, height: 34, speed: 430, ...o });
//   arc=[初速, 重力] … 山なり    status=[種類, フレーム] … 当たった相手の状態    min/max … CPUが使う間合い
export const PROJECTILES = {
  ume: shot({ damage: 8, speed: 470, arc: [2.2, 0.12], status: ["sour", 60], width: 30, height: 30, min: 170, max: 430 }),
  shiitake: shot({ damage: 11, speed: 390, bounce: true, status: ["heavy", 150], min: 170, max: 480 }),
  chagara: shot({ damage: 5, speed: 300, arc: [4.6, 0.42], width: 46, patch: 170, knockback: 12, hitStunFrames: 18, min: 120, max: 260 }), // 地面に落ちると滑る床になる
  mame: shot({ damage: 3, speed: 380, arc: [3, 0.3], scatter: 5, width: 20, height: 20, hitStunFrames: 16, guardStunFrames: 8, hitStopFrames: 0, knockback: 9, min: 110, max: 300 }),
  shinbun: shot({ damage: 8, speed: 360, arc: [4.4, 0.24], status: ["blind", 55], width: 36, height: 36, min: 150, max: 380 }),
};
// 茶殻を踏んだとき
export const SLIP = shot({ id: "slip", damage: 4, knockback: 22, launch: 9.2, hitStunFrames: 24, hitStopFrames: 1 });

// 当てたときに出せる次の技。F=相手側、B=反対側を押しながら
export const CHAINS = {
  light: { light: "light2", heavy: "heavy", heavyF: "rush", heavyB: "upper", special: "special" },
  light2: { light: "light3", heavy: "finB", heavyF: "rush", heavyB: "upper", special: "special" },
  light3: { heavy: "finA", heavyF: "finA", heavyB: "upper", special: "special" },
  heavy: { heavy: "heavy2", heavyF: "heavy2", heavyB: "upper", special: "special", counter: "super" },
  heavy2: { special: "special", counter: "super" },
  finA: { special: "special", counter: "super" },
  finB: { special: "special", counter: "super" },
  rush: { light: "light2", heavy: "heavy2", heavyF: "heavy2", heavyB: "upper", special: "special" },
  upper: { jump: "jump", counter: "super" },
  air: { light: "air2", heavy: "airHeavy", heavyF: "airHeavy", heavyB: "airHeavy" },
  air2: { heavy: "airHeavy", heavyF: "airHeavy", heavyB: "airHeavy" },
};
// 立ちから出すとき
export const COMMANDS = { heavy: "heavy", heavyF: "rush", heavyB: "upper" };

// キャラごとの補正を掛けた技表を作っておく
const table = {};
export function movesOf(id) {
  if (table[id]) return table[id];
  const c = CHARS[id], out = {};
  for (const [k, m] of Object.entries(MOVES)) {
    const own = k.startsWith("super") || k === "special" || k === "counterStrike";
    out[k] = { ...m,
      startupFrames: own ? m.startupFrames : Math.max(4, m.startupFrames + (k.startsWith("light") || k.startsWith("air") ? Math.sign(c.startup) : c.startup)),
      damage: own ? m.damage : Math.round(m.damage * c.power),
      lastDamage: m.lastDamage && Math.round(m.lastDamage * c.power),
      hitStunFrames: m.hitStunFrames + (c.startup > 0 && !own ? c.startup + 1 : 0), // 出の遅い者も連携がつながるように
      hitbox: m.hitbox && { ...m.hitbox, width: Math.round(m.hitbox.width * c.reach) },
      ...c.tweak?.[k],
    };
  }
  // 燕の滑り込みは足元を薙ぐ
  for (const m of Object.values(out)) if (m.low) m.hitbox = { ...m.hitbox, offsetY: -50, height: 46 };
  return (table[id] = out);
}
