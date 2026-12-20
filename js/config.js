// ゲーム全体の定数。フレーム数は 1/60 秒の戦闘更新ステップ基準。
export const VIEW_W = 960;
export const VIEW_H = 540;
export const STEP = 1 / 60;

export const FIGHT_TIME = 60; // 秒
export const INTRO_STEPS = 120; // 開始演出 約2秒
export const END_STEPS = 90; // KO後の結果表示までの間

export const MOVE_SPEED = 240; // 論理ピクセル/秒
export const BODY_W = 44;
export const BODY_H = 96;
export const GROUND_Y = 470; // 足元のY座標
export const ARENA_LEFT = 50;
export const ARENA_RIGHT = VIEW_W - 50;

export const PLAYER_HP = 100;

export const COUNTER_PREP = 3;
export const COUNTER_WINDOW = 12;
export const COUNTER_FAIL_RECOVERY = 30;
export const COUNTER_INTERRUPT_STUN = 10; // カウンター成功時に相手へ与える硬直
export const COUNTER_PUSHBACK = 8; // カウンター成功時の相手への押し出し距離(小さく保ち反撃を確実に当てる)

export const HITSTOP_LIGHT = 3;
export const HITSTOP_HEAVY = 5;

export const CPU_MIN_INTERVAL = 12;
export const CPU_MAX_INTERVAL = 24;
export const CPU_REACT_DELAY_MIN = 6;
export const CPU_REACT_DELAY_MAX = 14;

export const GUARD_PUSHBACK = { light: 6, heavy: 14, counter: 18 };
