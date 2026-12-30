// ゲーム全体の定数。フレーム数は 1/60 秒の戦闘更新ステップ基準。
export const VIEW_W = 960;
export const VIEW_H = 540;
export const STEP = 1 / 60;

export const FIGHT_TIME = 60; // 秒
export const INTRO_STEPS = 210; // 第1ラウンドの登場演出 約3.5秒
export const ROUND_INTRO_STEPS = 80; // 第2ラウンド以降の開始演出
export const ROUNDS_TO_WIN = 2;
export const END_STEPS = 190; // KO後の結果表示までの間

export const MOVE_SPEED = 240; // 論理ピクセル/秒
export const BODY_W = 44;
export const BODY_H = 96;
export const GROUND_Y = 470; // 足元のY座標
export const ARENA_LEFT = 50;
export const ARENA_RIGHT = VIEW_W - 50;

export const PLAYER_HP = 100; // 互換用(実際の体力はキャラ定義のmaxHp)

// ジャンプ・空中攻撃
export const JUMP_VY = 13.6; // 初速(px/step)
export const GRAVITY = 0.88; // px/step^2
export const LAND_FRAMES = 6;
export const AIRBORNE_SEPARATE_DIST = 90; // 高低差がこれを超えると身体判定をスキップ

// 知恵袋ゲージ
export const GAUGE_MAX = 100;
export const GAUGE_GUARD_GAIN = 5;
export const GAUGE_HIT_GAIN = true; // 命中時は攻撃側・防御側ともダメージ分増加

// ときの時止め
export const CAST_FRAMES = 30; // 構え時間
export const STOP_FRAMES = 110; // 時止め持続
export const STOP_DAMAGE_RATE = 0.7; // 時止め中の打撃は溜めておき、解除時にまとめて入る
export const STOP_DAMAGE_MAX = 34;
export const STOP_RECOVER = 6; // 時止め後の硬直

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

// ダッシュ・飛び道具・連携
export const DASH_FRAMES = 13;
export const DASH_SPEED = 620;
export const BACKDASH_FRAMES = 16;
export const BACKDASH_SPEED = 460;
export const SPECIAL_COOLDOWN = 96;
export const PROJECTILE_SPEED = 430; // px/秒
export const MAX_SEPARATION = 480; // 両者がカメラに収まる最大距離
export const COMBO_SCALE = 0.9; // 連続ヒットごとのダメージ補正

// 演出による一時停止(描画側が cinematic のときだけ使う)
export const FREEZE_COUNTER = 48;
export const FREEZE_STOP = 62;

// CPUの強さ
export const LEVELS = {
  easy: { label: "やさしい", think: 1.9, guard: 0.2, attack: 0.55, combo: 0.45 },
  normal: { label: "ふつう", think: 1, guard: 0.42, attack: 1, combo: 0.78 },
  hard: { label: "つよい", think: 0.6, guard: 0.7, attack: 1.25, combo: 0.96 },
};

// 空中コンボ・ダウン
export const JUGGLE_LAUNCH = 9; // これ以上の初速で浮いた相手は、着地するとダウンする
export const AIR_HIT_VY = 6.2; // 空中で当てた相手をもう一度浮かせる強さ(連続するほど弱まる)
export const AIR_HANG_VY = 4.6; // 当てた側が空中にとどまる強さ
export const DOWN_FRAMES = 34; // ダウン中は無敵
export const MAX_COMBO = 16;
export const WARP_FRAMES = 20; // つるの瞬間移動
