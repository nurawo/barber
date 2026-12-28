// 技の性能データ。数値調整はこのファイルで行う。
// offsetX は「向いている側の身体前端」基準。hitbox は食らい判定と重ねて使う攻撃矩形。

const BODY_FRONT = 22; // 身体判定の半分(前端までの距離)

export const MOVES = {
  light: {
    id: "light",
    name: "肩こりほぐし",
    startupFrames: 6,
    activeFrames: 3,
    recoveryFrames: 15,
    damage: 8,
    hitStunFrames: 14,
    guardStunFrames: 10,
    hitStopFrames: 3,
    knockback: 24,
    hitbox: { offsetX: BODY_FRONT, offsetY: -78, width: 70, height: 42 },
  },
  heavy: {
    id: "heavy",
    name: "襟足そろえ",
    startupFrames: 15,
    activeFrames: 4,
    recoveryFrames: 25,
    damage: 18,
    hitStunFrames: 24,
    guardStunFrames: 18,
    hitStopFrames: 5,
    knockback: 46,
    hitbox: { offsetX: BODY_FRONT, offsetY: -80, width: 110, height: 46 },
  },
  air: {
    id: "air",
    name: "空中張り手",
    startupFrames: 6,
    activeFrames: 12,
    recoveryFrames: 30,
    damage: 8,
    hitStunFrames: 20,
    guardStunFrames: 12,
    hitStopFrames: 3,
    knockback: 20,
    hitbox: { offsetX: BODY_FRONT, offsetY: -120, width: 90, height: 95 },
  },
  counterStrike: {
    id: "counterStrike",
    name: "知恵袋の返し",
    startupFrames: 4,
    activeFrames: 3,
    recoveryFrames: 18,
    damage: 14,
    hitStunFrames: 22,
    guardStunFrames: 14,
    hitStopFrames: 4,
    knockback: 36,
    hitbox: { offsetX: BODY_FRONT, offsetY: -78, width: 95, height: 44 },
  },
};

export const MOVE_ORDER = ["light", "heavy"];
