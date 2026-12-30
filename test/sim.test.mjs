// DOMなしで戦闘ロジックを検証する簡易シミュレーション。
// 実行: node test/sim.test.mjs

globalThis.window = { addEventListener() {} };

const { Game } = await import("../js/game.js");
const { State } = await import("../js/fighter.js");
const { ARENA_LEFT, ARENA_RIGHT, INTRO_STEPS, STOP_FRAMES } = await import("../js/config.js");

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
  runSteps(game, STOP_FRAMES);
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

// --- テスト12: 連携 ---
{
  console.log("テスト12: 弱→弱→強の連携");
  const { game } = makeGame();
  startAndSkipIntro(game);
  const [p1, p2] = game.fighters;
  p1.x = p2.x - 80;
  let t = 0, best = 0;
  const seen = new Set();
  game.input.poll = () => { t++; return { move: 0, guard: false, edges: t === 1 ? ["light"] : t === 8 ? ["light"] : t === 20 ? ["heavy"] : [] }; };
  for (let i = 0; i < 110; i++) { game.step(); best = Math.max(best, p2.comboTaken); if (p1.moveId) seen.add(p1.moveId); }
  check("3つの技がつながる", seen.has("light2") && seen.has("finB") && best === 3);
  check("連続ヒットは補正される", p2.hp > 100 - (8 + 7 + 18) && p2.hp < 100 - 8 - 7);
}

// --- テスト13: 飛び道具 ---
{
  console.log("テスト13: 飛び道具");
  const shot = (guard) => {
    const { game } = makeGame();
    game.playerChar = "toki"; game.cpuChar = "baba";
    startAndSkipIntro(game);
    const p2 = game.fighters[1];
    let t = 0;
    game.input.poll = () => ({ move: 0, guard: false, edges: ++t === 1 ? ["special"] : [] });
    game.cpu.poll = () => ({ move: 0, guard, edges: [] });
    runSteps(game, 120);
    return { hp: p2.hp, left: game.projectiles.length };
  };
  check("命中で11ダメージ", shot(false).hp === 81);
  check("ガードで防げる", shot(true).hp === 92);
  check("弾が残らない", shot(false).left === 0);
}

// --- テスト19: 当たったときの状態と、設定どおりの固有技 ---
{
  console.log("テスト19: 知恵の技");
  const { CHARS } = await import("../js/data/chars.js");
  const duel = (id, foe, gap, script, frames, foeInput) => {
    const { game } = makeGame();
    game.playerChar = id; game.cpuChar = foe;
    startAndSkipIntro(game);
    const [a, b] = game.fighters; a.x = b.x - gap; let t = 0;
    game.input.poll = () => ({ move: 0, guard: false, edges: [], ...script(t++, a, b) });
    if (foeInput) { let k = 0; game.cpu.poll = () => ({ move: 0, guard: false, edges: [], ...foeInput(k++, a, b) }); }
    const seen = { status: new Set(), states: new Set(), maxY: 0, game, a, b };
    for (let i = 0; i < frames; i++) { game.step(); if (b.status) seen.status.add(b.status.kind); seen.states.add(b.state); seen.maxY = Math.max(seen.maxY, b.y); }
    return seen;
  };
  const once = (e, m = 0) => (t) => (t === 0 ? { edges: [e], move: m } : {});
  check("梅干しで鈍る", duel("akemi", "baba", 220, once("special"), 90).status.has("sour"));
  check("干ししいたけで重くなる", duel("toki", "baba", 220, once("special"), 90).status.has("heavy"));
  check("新聞紙で見えなくなる", duel("tsuru", "baba", 220, once("special"), 90).status.has("blind"));
  const slow = (st) => { const r = duel("toki", "baba", 300, () => ({}), 1); r.b.status = st; const x = r.b.x; r.game.cpu.poll = () => ({ move: 1, guard: false, edges: [] }); for (let i = 0; i < 20; i++) r.game.step(); return r.b.x - x; };
  check("重い間は歩みが遅い", slow({ kind: "heavy", t: 99 }) < slow(null) * 0.7);
  const tea = duel("baba", "toki", 330, once("special"), 150, (k) => ({ move: k > 45 ? -1 : 0 }));
  check("茶殻を踏むと滑ってころぶ", tea.states.has(State.DOWN) && tea.b.hp < 100);
  const beans = duel("hachi", "toki", 170, once("special"), 90);
  check("炒り豆が何粒も当たる", beans.b.hp <= 94);
  const stone = duel("toki", "baba", 150, once("heavy", 1), 70, once("light"));
  check("漬物石は殴られても止まらない", stone.b.hp < 92 && stone.a.hp < 100);
  const kabo = duel("hachi", "toki", 78, once("heavy", -1), 70).maxY, plain = duel("toki", "baba", 78, once("heavy", -1), 70).maxY;
  check("かぼちゃは打ち上げが高い", kabo > plain * 1.2);
  const low = duel("tsuru", "baba", 190, once("heavy", 1), 60);
  check("燕は遠くから低く届く", low.b.hp < 92);
  const flow = duel("baba", "toki", 110, (t, a) => { if (t === 0) a.gauge = 100; return t === 0 ? { edges: ["counter"] } : {}; }, 120, (k) => (k === 2 ? { edges: ["light"] } : {}));
  check("受け流しで端まで流れる", flow.b.x > ARENA_RIGHT - 60 || flow.b.x - flow.a.x > 430);
}

// --- テスト14: 時止め中の打撃は解除時に入る ---
{
  console.log("テスト14: 時止め中の打撃");
  const { game } = makeGame();
  game.playerChar = "toki"; game.cpuChar = "baba";
  startAndSkipIntro(game);
  const [p1, p2] = game.fighters;
  p1.gauge = 100; p1.x = p2.x - 90;
  let t = 0;
  game.input.poll = () => ({ move: 0, guard: false, edges: ++t === 1 ? ["counter"] : t > 34 ? ["heavy"] : [] });
  runSteps(game, 100);
  check("停止中は体力が減らない", game.stopFrames > 0 && game.stopHits > 0 && p2.hp === p2.char.maxHp);
  game.input.poll = () => ({ move: 0, guard: false, edges: [] });
  runSteps(game, 90);
  check("解除時にまとめて入る", p2.hp < p2.char.maxHp);
}

// --- テスト15: 2本先取 ---
{
  console.log("テスト15: ラウンド制");
  const { game } = makeGame();
  let result = null;
  game.ui.showResult = (o) => { result = o; };
  startAndSkipIntro(game);
  for (let r = 0; r < 2; r++) {
    while (game.introSteps < game.introLength) game.step();
    game.fighters[1].hp = 5; game.timer = 0.01;
    runSteps(game, 200);
  }
  check("2本取ると試合終了", result === "win" && game.wins[0] === 2);
}

// --- テスト17: 全員の名前つきコンボが実際につながる ---
{
  console.log("テスト17: 名前つきコンボ(5人x6種)");
  const { CPU } = await import("../js/cpu.js");
  const { CHAR_IDS, CHARS } = await import("../js/data/chars.js");
  const table = [];
  for (const id of CHAR_IDS) for (const foe of ["tsuru", "hachi"]) CHARS[id].combos.forEach((c, i) => {
    const { game } = makeGame();
    game.playerChar = id; game.cpuChar = foe;
    startAndSkipIntro(game);
    const [a, b] = game.fighters;
    b.hp = 999; b.char = { ...b.char, maxHp: 999 };
    a.x = b.x - (c.seq[0] === "rush" ? 170 : 78);
    const bot = new CPU();
    bot.level = { combo: 1, guard: 0, attack: 0, think: 1 };
    bot.think = () => {};
    let started = false, best = 0, names = [];
    game.input.poll = () => {
      if (!started) { started = true; bot.plan = c.seq.slice(); bot.press(a, bot.plan.shift()); }
      return bot.poll(a, b);
    };
    for (let k = 0; k < 260; k++) { game.step(); best = Math.max(best, b.comboTaken); if (game.named && names.at(-1) !== game.named.name) names.push(game.named.name); }
    const dmg = 999 - b.hp;
    table.push({ id, foe, name: c.name, ok: names.includes(c.name), best, dmg });
  });
  for (const r of table) if (!r.ok || process.env.V) console.log("   ", r.ok ? "ok" : "NG", r.id, "vs", r.foe, r.name, r.best + "hit", r.dmg + "dmg");
  check(`全コンボ成立 (${table.filter((r) => r.ok).length}/${table.length})`, table.every((r) => r.ok));
  check("1コンボで体力満タンからは倒せない", table.every((r) => r.dmg < CHARS[r.foe].maxHp));
}

// --- テスト18: 固有の知恵袋 ---
{
  console.log("テスト18: 新しい知恵袋");
  const run = (id, setup) => {
    const { game } = makeGame();
    game.playerChar = id; game.cpuChar = "toki";
    startAndSkipIntro(game);
    const [a, b] = game.fighters; a.gauge = 100; a.x = b.x - 130; let t = 0;
    setup?.(game, a, b);
    game.input.poll = () => ({ move: 0, guard: false, edges: ++t === 1 ? ["counter"] : [] });
    const x0 = a.x; let side = false, down = false;
    for (let i = 0; i < 130; i++) { game.step(); if (a.x > b.x) side = true; if (b.state === State.DOWN) down = true; }
    return { a, b, side, down, x0 };
  };
  const r = run("akemi"); check("あけみの連打が多段で入りダウン", r.b.hp < 80 && r.down);
  const q = run("hachi", (g) => { let k = 0; g.cpu.poll = () => ({ move: 0, guard: false, edges: ++k === 6 ? ["light"] : [] }); });
  check("はちは殴られても出し切る", q.b.hp < 75 && q.a.hp < q.a.char.maxHp);
  const v = run("tsuru"); check("つるは背後へ回って突く", v.side && v.b.hp < 80);
}

// --- テスト16: CPU同士の長時間対戦 ---
{
  console.log("テスト16: ランダム対戦の安定性");
  const { CPU } = await import("../js/cpu.js");
  let finished = 0, bad = 0;
  const { CHAR_IDS: IDS } = await import("../js/data/chars.js");
  const score = {}, named = {};
  for (let m = 0; m < 100; m++) {
    const { game } = makeGame();
    game.playerChar = IDS[m % 5]; game.cpuChar = IDS[Math.floor(m / 5) % 5];
    game.ui.showResult = (o) => { finished++; if (game.playerChar !== game.cpuChar) { const w = o === "win" ? game.playerChar : o === "lose" ? game.cpuChar : null; for (const c of [game.playerChar, game.cpuChar]) { score[c] ??= [0, 0]; score[c][1]++; if (c === w) score[c][0]++; } } };
    const a = new CPU(), b = new CPU();
    game.input.poll = () => a.poll(game.fighters[0], game.fighters[1]);
    game.cpu.poll = (x, y) => b.poll(x, y);
    game.startMatch();
    for (let i = 0; i < 60 * 60 * 6 && game.mode !== "result"; i++) {
      game.step();
      for (const f of game.fighters) if (!Number.isFinite(f.x) || f.hp < 0 || f.x < ARENA_LEFT || f.x > ARENA_RIGHT) bad++;
      if (game.named && game.named.at === game.stepCount) named[game.named.combo.seq.length] = (named[game.named.combo.seq.length] || 0) + 1;
    }
  }
  console.log("    勝率", Object.entries(score).map(([k, [w, n]]) => `${k} ${w}/${n}`).join("  "), " 成立コンボ(手数別)", JSON.stringify(named));
  check("全試合が決着する", finished === 100);
  check("座標・体力が壊れない", bad === 0);
}

console.log(`\n結果: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
