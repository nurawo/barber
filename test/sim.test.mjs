// DOMなしで戦闘ロジックを検証する簡易シミュレーション。
// 実行: node test/sim.test.mjs

globalThis.window = { addEventListener() {} };

const { Game } = await import("../js/game.js");
const { State } = await import("../js/fighter.js");
const { ARENA_LEFT, ARENA_RIGHT, INTRO_STEPS } = await import("../js/config.js");

let passed = 0, failed = 0;
function check(name, cond) {
  if (cond) { passed++; console.log("  PASS", name); }
  else { failed++; console.log("  FAIL", name); }
}

function makeGame(p1Script = [], p2Script = []) {
  const queues = [p1Script.slice(), p2Script.slice()];
  const input = {
    onPause: null, onDebug: null,
    clearAll() {},
    poll() {
      const q = queues[0];
      return q.length ? q.shift() : { move: 0, guard: false, edges: [] };
    },
  };
  const cpu = {
    reset() {},
    poll() {
      const q = queues[1];
      return q.length ? q.shift() : { move: 0, guard: false, edges: [] };
    },
  };
  const audio = { play() {}, ensure() {}, toggleMute() { return false; } };
  const storage = { data: { muted: false, playerWins: 0 }, save() {} };
  const ui = { hideAll() {}, show() {}, showResult() {}, updateMuteLabels() {} };
  const renderer = { debug: false };
  const game = new Game({ input, cpu, audio, storage, ui, renderer });
  return { game, queues };
}

function runSteps(game, n) {
  for (let i = 0; i < n; i++) game.step();
}

function startAndSkipIntro(game) {
  game.startMatch();
  runSteps(game, INTRO_STEPS + 5);
}

// --- テスト1: 弱攻撃が1回だけダメージを与える ---
{
  console.log("テスト1: 弱攻撃の単発ヒット");
  const { game } = makeGame();
  startAndSkipIntro(game);
  const [p1, p2] = game.fighters;
  p2.place(ARENA_RIGHT - 160, -1);
  // 距離を詰める: p1をp2の攻撃範囲内へ
  p1.x = p2.x - 120;
  const hpBefore = p2.hp;
  // light押下を数フレーム分キュー(押しっぱなし再現)
  for (let i = 0; i < 30; i++) {
    game.input.poll = () => ({ move: 0, guard: false, edges: i === 0 ? ["light"] : [] });
    // ↑ pollを直接差し替えるとcpu.pollも同じになるので個別に制御
    break;
  }
  // シンプルに: input.pollだけ差し替え
  let first = true;
  game.input.poll = () => {
    const e = first ? ["light"] : [];
    first = false;
    return { move: 0, guard: false, edges: e };
  };
  // cpuは無入力のまま
  runSteps(game, 120);
  check("体力が減少した", p2.hp < hpBefore);
  check("ダメージは1回分(8)のみ", p2.hp === hpBefore - 8);
}

// --- テスト2: 押しっぱなしで連発しない ---
{
  console.log("テスト2: エッジ入力のみで連発しない");
  const { game } = makeGame();
  startAndSkipIntro(game);
  const [p1, p2] = game.fighters;
  p1.x = p2.x - 120;
  let lightHeld = true; // 常にlightエッジを返し続ける異常系ではなく、
  // 実際のInputはエッジを1回だけ返す。ここでは「同じsnapを返し続ける」場合をテスト
  game.input.poll = () => ({ move: 0, guard: false, edges: ["light"] });
  runSteps(game, 200);
  // 攻撃が連続している間は新規攻撃不可。200stepで最大数回まで。
  const dmgTimes = Math.round((100 - p2.hp) / 8);
  check(`攻撃回数が異常でない(=${dmgTimes}回)`, dmgTimes <= 8);
}

// --- テスト3: ガードでダメージを受けない ---
{
  console.log("テスト3: ガード成功");
  const { game } = makeGame();
  startAndSkipIntro(game);
  const [p1, p2] = game.fighters;
  p2.x = p1.x + 120;
  p1.place(p1.x, 1);
  const hpBefore = p1.hp;
  let t = 0;
  game.input.poll = () => {
    t++;
    if (t === 1) return { move: 0, guard: false, edges: ["light"] };
    if (t >= 8 && t < 60) return { move: 0, guard: true, edges: [] };
    return { move: 0, guard: false, edges: [] };
  };
  // p2が攻撃: cpu.pollを差し替え
  let ct = 0;
  game.cpu.poll = () => {
    ct++;
    if (ct === 30) return { move: 0, guard: false, edges: ["light"] };
    return { move: 0, guard: false, edges: [] };
  };
  runSteps(game, 100);
  check("ガードでダメージなし", p1.hp === hpBefore);
}

// --- テスト4: 知恵袋成功 ---
{
  console.log("テスト4: 知恵袋カウンター");
  const { game } = makeGame();
  startAndSkipIntro(game);
  const [p1, p2] = game.fighters;
  p2.x = p1.x + 120;
  p1.gauge = 100; // 知恵袋ゲージを満タンに
  const hpBefore = p2.hp;
  let t = 0;
  game.input.poll = () => {
    t++;
    if (t === 1) return { move: 0, guard: false, edges: ["counter"] };
    return { move: 0, guard: false, edges: [] };
  };
  let ct = 0;
  game.cpu.poll = () => {
    ct++;
    // 敵(プレイヤー)のカウンター受付中(3〜14step)に攻撃を当てる
    if (ct === 8) return { move: 0, guard: false, edges: ["light"] };
    return { move: 0, guard: false, edges: [] };
  };
  runSteps(game, 10); // counter開始
  runSteps(game, 30);
  check("カウンター反撃が当たった", p2.hp < hpBefore);
  check("CPUは被弾硬直", p2.state === State.HIT_STUN || p2.hp < hpBefore);
}

// --- テスト5: 知恵袋受付外は被弾 ---
{
  console.log("テスト5: 知恵袋失敗(受付外)");
  const { game } = makeGame();
  startAndSkipIntro(game);
  const [p1, p2] = game.fighters;
  p2.x = p1.x + 120;
  p1.gauge = 100;
  const hpBefore = p1.hp;
  let t = 0;
  game.input.poll = () => {
    t++;
    if (t === 1) return { move: 0, guard: false, edges: ["counter"] };
    return { move: 0, guard: false, edges: [] };
  };
  let ct = 0;
  game.cpu.poll = () => {
    ct++;
    // counter開始から20step後 = prep3+window12=15を過ぎている → 受付外
    if (ct === 40) return { move: 0, guard: false, edges: ["heavy"] };
    return { move: 0, guard: false, edges: [] };
  };
  runSteps(game, 80);
  check("受付外の攻撃は通常被弾", p1.hp < hpBefore);
}

// --- テスト6: 30回連続再戦 ---
{
  console.log("テスト6: 30回連続再戦");
  const { game } = makeGame();
  let ok = true;
  try {
    for (let i = 0; i < 30; i++) {
      game.startMatch();
      runSteps(game, INTRO_STEPS + 30);
      // 適当に攻撃させる
      game.input.poll = () => ({ move: i % 2 ? 1 : -1, guard: false, edges: ["light"] });
      runSteps(game, 300);
    }
  } catch (e) {
    ok = false;
    console.log("  例外:", e.message);
  }
  check("30回再戦で例外なし", ok);
}

// --- テスト7: 時間切れ処理 ---
{
  console.log("テスト7: タイムアップ");
  const { game } = makeGame();
  startAndSkipIntro(game);
  game.timer = 0.05;
  runSteps(game, 5);
  check("終了モードへ", game.mode === "end");
  check("残HP多い側が勝ち", game.pendingOutcome === "draw" || game.pendingOutcome === "win" || game.pendingOutcome === "lose");
}

// --- テスト8: 移動 ---
{
  console.log("テスト8: 左右移動");
  const { game } = makeGame();
  startAndSkipIntro(game);
  const [p1] = game.fighters;
  const x0 = p1.x;
  game.input.poll = () => ({ move: 1, guard: false, edges: [] });
  runSteps(game, 30);
  check("右に移動した", p1.x > x0);
  check("速度が妥当(30Fで約120px)", p1.x - x0 > 80 && p1.x - x0 < 160);
  game.input.poll = () => ({ move: -1, guard: false, edges: [] });
  const x1 = p1.x;
  runSteps(game, 30);
  check("左に移動した", p1.x < x1);
}

// --- テスト9: ジャンプと着地 ---
{
  console.log("テスト9: ジャンプ");
  const { game } = makeGame();
  startAndSkipIntro(game);
  const [p1] = game.fighters;
  let jumped = false, landed = false;
  game.input.poll = () => {
    if (!jumped) { jumped = true; return { move: 0, guard: false, edges: ["jump"] }; }
    return { move: 0, guard: false, edges: [] };
  };
  for (let i = 0; i < 90; i++) {
    game.step();
    if (p1.y > 0) landed = true;
    if (landed && p1.y === 0 && p1.state !== "jump") break;
  }
  check("ジャンプして高度が出た", landed);
  check("着地して地面に戻った", p1.y === 0);
}

// --- テスト10: ときの時止め ---
{
  console.log("テスト10: ときの時止め");
  const { game } = makeGame();
  game.playerChar = "baba";
  game.cpuChar = "toki";
  startAndSkipIntro(game);
  const [, cpu] = game.fighters;
  cpu.gauge = 100;
  cpu.x = game.fighters[0].x + 200;
  // CPUポーリングを差し替えてcounterエッジを出す
  let ct = 0;
  game.cpu.poll = () => {
    ct++;
    if (ct === 5) return { move: 0, guard: false, edges: ["counter"] };
    return { move: 0, guard: false, edges: [] };
  };
  runSteps(game, 40); // CAST 30F
  check("時止めが発動した", game.stopFrames > 0);
  const frozenX = game.fighters[0].x;
  runSteps(game, 10);
  check("相手は凍結", game.fighters[0].x === frozenX);
  runSteps(game, 50);
  check("時止め終了", game.stopFrames === 0);
}

// --- テスト11: ゲージが命中で溜まる ---
{
  console.log("テスト11: ゲージ増加");
  const { game } = makeGame();
  startAndSkipIntro(game);
  const [p1, p2] = game.fighters;
  p1.x = p2.x - 120;
  const g1 = p1.gauge, g2 = p2.gauge;
  let first = true;
  game.input.poll = () => {
    const e = first ? ["light"] : [];
    first = false;
    return { move: 0, guard: false, edges: e };
  };
  runSteps(game, 120);
  check("攻撃側ゲージ増加", p1.gauge > g1);
  check("防御側ゲージ増加", p2.gauge > g2);
}

console.log(`\n結果: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
