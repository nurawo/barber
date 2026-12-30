// 効果音は録音素材(sfx/)、BGMは録音の打楽器+合成音。音が出せなくてもゲームは続く。
const MUSIC = 0.34;
// 組になっている音(似た音を順に変えて機械的に聞こえないようにする)
const GROUPS = { light: 3, mid: 2, heavy: 3, cut: 2, swing: 3, swingH: 2, guard: 2, stophit: 3, step: 4, cheer: 2, pan: 2, veg: 2, stick: 2, snip: 2, cloth: 2, gasp: 3, laugh: 2 };
// 得物の音は打撃に重ねる
const FLAVOR = { akemi: "pan", toki: "cloth", baba: "snip", hachi: "veg", tsuru: "stick" };
// 声の高さ(年を取るほど低くかすれる)
const VOICE = { akemi: 1.12, toki: 1, baba: 0.92, hachi: 0.8, tsuru: 1.3 };
const SAMPLES = [...Object.entries(GROUPS).flatMap(([k, n]) => Array.from({ length: n }, (_, i) => k + i)), ..."blade parry bigsnip timestop resume burst ko dash jump land fall taiko begin timeup select bd sd tk hy boing bonk whirl launch slam quake vanish umeshot shiitakeshot teashot beanshot papershot leaves patter tick slip net super named step_up".split(" ")];

const hz = (n) => 440 * 2 ** ((n - 69) / 12);

export class AudioSys {
  constructor(storage) {
    this.storage = storage;
    this.ctx = null;
    this.muted = storage.data.muted;
    this.bgmTimer = null;
    this.beat = 0;
    this.nextNote = 0;
    this.lastPick = {};
  }

  ensure() {
    if (!this.ctx) {
      try {
        const c = (this.ctx = new (window.AudioContext || window.webkitAudioContext)());
        const comp = c.createDynamicsCompressor(); comp.threshold.value = -10; comp.ratio.value = 6; comp.attack.value = 0.004; comp.release.value = 0.14; comp.connect(c.destination);
        this.master = c.createGain(); this.master.gain.value = this.muted ? 0 : 0.85; this.master.connect(comp);
        this.sfx = c.createGain(); this.sfx.connect(this.master);
        this.filter = c.createBiquadFilter(); this.filter.type = "lowpass"; this.filter.frequency.value = 16000;
        this.music = c.createGain(); this.music.gain.value = MUSIC; this.music.connect(this.filter).connect(this.master);
        this.noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate);
        const d = this.noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        // 短い残響
        const ir = c.createBuffer(2, c.sampleRate * 0.9, c.sampleRate); for (let k = 0; k < 2; k++) { const q = ir.getChannelData(k); for (let i = 0; i < q.length; i++) q[i] = (Math.random() * 2 - 1) * (1 - i / q.length) ** 3.2; }
        const rv = c.createConvolver(); rv.buffer = ir; this.wet = c.createGain(); this.wet.gain.value = 0.2; this.wet.connect(rv).connect(this.master);
        this.loadSamples();
      } catch { this.ctx = null; }
    }
    if (this.ctx && this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.ctx) this.master.gain.value = this.muted ? 0 : 0.85;
    this.storage.data.muted = this.muted;
    this.storage.save();
    return this.muted;
  }

  env(g, t, a, peak, d) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }

  tone(f, d, { type = "sine", v = 0.2, to = null, t = 0, out = this.sfx, a = 0.003, wet = false, at = null } = {}) {
    const c = this.ctx, T = at ?? c.currentTime + t, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, T); if (to) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), T + d);
    this.env(g, T, a, v, d); o.connect(g).connect(out); if (wet) g.connect(this.wet);
    o.start(T); o.stop(T + a + d + 0.03);
  }

  noise(d, { f = 1200, to = null, q = 0.8, v = 0.3, type = "bandpass", t = 0, out = this.sfx, a = 0.002, wet = false, at = null } = {}) {
    const c = this.ctx, T = at ?? c.currentTime + t, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noiseBuf; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, T); if (to) b.frequency.exponentialRampToValueAtTime(to, T + d);
    this.env(g, T, a, v, d); s.connect(b).connect(g).connect(out); if (wet) g.connect(this.wet);
    s.start(T, Math.random() * 0.4); s.stop(T + a + d + 0.03);
  }

  // ---- 録音素材の再生 ----
  async loadSamples() {
    if (this.loading) return;
    this.loading = true;
    this.buf = {};
    await Promise.all(SAMPLES.map(async (n) => {
      try {
        const data = this.raw?.[n] ? await this.raw[n] : await (await fetch(`sfx/${n}.mp3`)).arrayBuffer();
        this.buf[n] = await new Promise((ok, ng) => this.ctx.decodeAudioData(data, ok, ng)); // 旧Safari対応
      } catch { /* 欠けた音は鳴らさないだけ */ }
    }));
    this.raw = null;
  }

  // 起動画面のうちに取りに行き、最初のタップで展開する
  prefetch() {
    this.raw = Object.fromEntries(SAMPLES.map((n) => [n, fetch(`sfx/${n}.mp3`).then((r) => r.arrayBuffer())]));
    for (const p of Object.values(this.raw)) p.catch(() => {});
  }

  // name は "light" のような組でもよい(直前と違うものを選ぶ)
  hit(name, { v = 1, rate = 1, vary = 0.05, pan = 0, at = null, out = this.sfx } = {}) {
    if (this.muted || !this.ctx || !this.buf) return;
    let key = name;
    if (GROUPS[name]) {
      const n = GROUPS[name];
      let i = (Math.random() * n) | 0;
      if (n > 1 && i === this.lastPick[name]) i = (i + 1) % n;
      this.lastPick[name] = i;
      key = name + i;
    }
    const b = this.buf[key];
    if (!b) return;
    const c = this.ctx, s = c.createBufferSource(), g = c.createGain();
    s.buffer = b;
    s.playbackRate.value = rate * (1 + (Math.random() * 2 - 1) * vary);
    g.gain.value = v;
    s.connect(g);
    if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = Math.max(-0.7, Math.min(0.7, pan)); g.connect(p).connect(out); } else g.connect(out);
    s.start(at ?? 0);
  }

  // 強い音が鳴る瞬間だけBGMを引っ込める
  duck(depth = 0.35, hold = 0.12, back = 0.35) {
    if (!this.ctx) return;
    const g = this.music.gain, t = this.ctx.currentTime;
    g.cancelScheduledValues(t);
    g.setTargetAtTime(MUSIC * depth, t, 0.008);
    g.setTargetAtTime(MUSIC, t + hold, back);
  }

  play(name) {
    if (this.muted) return;
    this.ensure();
    if (!this.ctx) return;
    try { this[`s_${name}`]?.(); } catch { /* 再生失敗は無視 */ }
  }

  // 技の出だしの風切り。type = 動きの型、who = 使い手
  swing(type, who, pan = 0) {
    if (type === "whirl") this.hit("whirl", { v: 0.8, pan });
    else if (type === "overhead" || type === "spin" || type === "stomp") who === "baba" ? this.hit("blade", { v: 0.75, pan }) : this.hit("swingH", { v: 0.85, rate: who === "hachi" ? 0.8 : 1, pan });
    else if (type === "roundhouse" || type === "kickUp" || type === "smash" || type === "hip" || type === "tackle") this.hit("swingH", { v: 0.75, rate: 1.12, pan });
    else this.hit("swing", { v: 0.6, rate: who === "hachi" ? 0.85 : who === "akemi" ? 1.12 : 1, pan });
  }

  // 命中。土台の打撃+得物の音+(大技なら)相手の声。続けて当てるほど音程が上がる
  impact(id, who, { combo = 1, pan = 0, type = "", foe = "", last = false, tick = false, kind = "" } = {}) {
    const up = 1 + Math.min(8, Math.max(0, combo - 1)) * 0.035, at = { pan };
    const armed = !["palm", "palmR", "kickF", "roundhouse", "airkick", "kickUp", "tackle", "headbutt", "hip"].includes(type);
    const flavor = (v) => { if (armed || who === "toki") this.hit(FLAVOR[who], { v, rate: up, ...at }); };
    const cry = (p, v = 0.5) => { if (Math.random() < p) this.hit("gasp", { v, rate: VOICE[foe] || 1, vary: 0.07, ...at }); };
    if (id === "slip") { this.hit("slip", { v: 1, ...at }); cry(1, 0.55); return; }
    if (id === "projectile") { const n = { ume: "umeshot", shiitake: "shiitakeshot", chagara: "leaves", mame: "patter", shinbun: "papershot" }[kind]; if (n) this.hit(n, { v: kind === "mame" ? 0.6 : 0.8, rate: 1.15 * up, ...at }); this.hit(kind === "mame" || kind === "chagara" ? "light" : "mid", { v: kind === "mame" ? 0.4 : 0.8, rate: up, ...at }); return; }
    if (type === "pinch") { this.hit("tick", { v: 0.95, ...at }); this.hit("light", { v: 0.45, rate: 1.3, ...at }); return; }
    if (type === "hip") this.hit("boing", { v: 0.95, ...at });
    if (type === "headbutt") this.hit("bonk", { v: 1, ...at });
    if (id === "counterStrike") { this.hit("bigsnip", { v: 1.2, vary: 0 }); this.duck(0.1, 0.5, 0.5); this.cheer(0.8); cry(1, 0.6); return; }
    if (id === "timeBurst") { this.hit("burst", { v: 1.2, vary: 0 }); this.duck(0.1, 0.6, 0.5); this.cheer(0.8); return; }
    if (id === "superQuake") { this.hit("heavy", { v: 1, rate: 0.85, ...at }); this.duck(0.15, 0.5, 0.5); this.cheer(0.8); cry(1, 0.6); return; }
    if (tick) { this.hit("light", { v: 0.75, rate: up, ...at }); flavor(0.4); return; }
    if (id === "light") { this.hit("light", { v: 0.85, rate: up, ...at }); flavor(0.35); return; }
    if (["light2", "light3", "air", "air2", "projectile", "rush"].includes(id)) { this.hit("mid", { v: 0.9, rate: up, ...at }); flavor(0.5); this.duck(0.6, 0.06, 0.2); cry(0.25, 0.35); return; }
    // ここからは大技
    this.hit(who === "baba" && armed ? "cut" : "heavy", { v: 1.08, rate: 0.96 + (up - 1) * 0.4, ...at });
    flavor(0.75);
    if (id === "upper") this.hit("launch", { v: 0.75, ...at });
    this.duck(last || id.startsWith("super") ? 0.12 : 0.25, 0.18, 0.3);
    this.cheer(last ? 0.7 : 0.35);
    cry(0.7, 0.5);
  }

  cheer(v) {
    const t = this.ctx?.currentTime || 0;
    if (t < (this.cheerAt || 0)) return;
    this.cheerAt = t + 1.6;
    this.hit("cheer", { v: v * 0.6, vary: 0.03 });
  }

  s_slam() { this.hit("slam", { v: 1 }); this.duck(0.3, 0.15, 0.3); }
  s_quake() { this.hit("quake", { v: 1.15, vary: 0 }); this.duck(0.1, 0.7, 0.5); }
  s_super() { this.hit("super", { v: 1.05, vary: 0 }); this.duck(0.15, 0.7, 0.4); }
  s_named() { this.hit("named", { v: 0.95, vary: 0 }); }
  s_vanish() { this.hit("vanish", { v: 0.8 }); }
  s_ume() { this.hit("umeshot", { v: 0.7 }); }
  s_shiitake() { this.hit("shiitakeshot", { v: 0.75 }); }
  s_chagara() { this.hit("teashot", { v: 0.85 }); }
  s_mame() { this.hit("beanshot", { v: 0.9 }); }
  s_shinbun() { this.hit("papershot", { v: 0.8 }); }
  s_leaves() { this.hit("leaves", { v: 0.7 }); }
  s_patter() { this.hit("patter", { v: 0.4 }); }
  s_net() { this.hit("net", { v: 0.6 }); }
  s_step_up() { this.hit("step_up", { v: 0.8, vary: 0 }); }
  laugh(who) { this.hit("laugh", { v: 0.8, rate: VOICE[who] || 1, vary: 0.03 }); }
  s_guard() { this.hit("guard", { v: 0.8 }); }
  s_counter() { this.hit("parry", { v: 1.1, vary: 0 }); this.duck(0.12, 0.7, 0.4); }
  s_timestop() { this.filter.frequency.setTargetAtTime(220, this.ctx.currentTime, 0.12); this.hit("timestop", { v: 1.15, vary: 0 }); this.duck(0.3, 0.9, 0.5); }
  s_stophit() { this.hit("stophit", { v: 0.85 }); }
  s_timeresume() { this.filter.frequency.setTargetAtTime(16000, this.ctx.currentTime, 0.1); this.hit("resume", { v: 0.8, vary: 0 }); }
  s_ko() { this.filter.frequency.setTargetAtTime(16000, this.ctx.currentTime, 0.1); this.hit("ko", { v: 1.25, vary: 0 }); this.duck(0.05, 1.1, 0.8); this.cheerAt = 0; this.cheer(1.3); }
  s_select() { this.hit("select", { v: 0.8 }); }
  s_round() { this.hit("taiko", { v: 0.95, vary: 0 }); }
  s_fight() { this.hit("begin", { v: 1.05, vary: 0 }); this.duck(0.3, 0.3, 0.4); }
  s_timeup() { this.hit("timeup", { v: 0.9, vary: 0 }); }
  s_dash() { this.hit("dash", { v: 0.7 }); }
  s_jump() { this.hit("jump", { v: 0.6 }); }
  s_land() { this.hit("land", { v: 0.6 }); }
  s_fall() { this.hit("fall", { v: 1 }); }
  s_step() { this.hit("step", { v: 0.32, vary: 0.1 }); }

  // BGM: このゲーム用の曲。都節の旋律を三味線風に、太鼓とベースで支える
  startBGM() {
    this.ensure();
    if (!this.ctx || this.bgmTimer) return;
    this.beat = 0;
    this.filter.frequency.value = 16000;
    this.nextNote = this.ctx.currentTime + 0.1;
    const spb = 60 / 148 / 4;
    const bass = [[38, 0, 38, 0, 0, 38, 41, 0, 38, 0, 36, 0, 38, 0, 45, 43], [34, 0, 34, 0, 0, 34, 38, 0, 34, 0, 33, 0, 34, 0, 41, 40], [31, 0, 31, 0, 0, 31, 34, 0, 31, 0, 31, 0, 34, 0, 36, 0], [33, 0, 33, 0, 0, 33, 37, 0, 33, 0, 33, 40, 0, 39, 37, 33]];
    const A = [[74, 0, 0, 75, 74, 0, 69, 0, 0, 0, 67, 69, 0, 0, 62, 0], [70, 0, 0, 69, 70, 0, 74, 0, 0, 75, 74, 0, 70, 0, 69, 0], [67, 0, 69, 70, 0, 0, 74, 0, 75, 0, 74, 0, 70, 0, 67, 0], [69, 0, 0, 0, 73, 0, 76, 0, 79, 0, 76, 0, 75, 0, 73, 0]];
    const Bm = [[81, 0, 79, 0, 75, 0, 74, 0, 0, 74, 75, 0, 79, 0, 0, 0], [82, 0, 81, 0, 79, 0, 74, 0, 0, 0, 75, 0, 74, 0, 70, 0], [79, 79, 0, 75, 0, 74, 0, 70, 0, 74, 0, 75, 0, 79, 0, 0], [81, 0, 0, 79, 0, 76, 0, 73, 76, 0, 79, 0, 81, 0, 85, 0]];
    this.bgmTimer = setInterval(() => {
      if (!this.ctx || this.ctx.state !== "running") return;
      if (this.nextNote < this.ctx.currentTime - 0.3) this.nextNote = this.ctx.currentTime + 0.05;
      while (this.nextNote < this.ctx.currentTime + 0.22) {
        const at = this.nextNote, s = this.beat % 16, bar = (this.beat >> 4) % 4, sec = (this.beat >> 6) % 4, out = this.music;
        if (!this.muted) {
          const b = bass[bar][s]; if (b) { this.tone(hz(b), 0.16, { type: "sawtooth", v: 0.2, at, out }); this.tone(hz(b), 0.2, { v: 0.32, at, out }); }
          if (s === 0 || s === 6 || s === 10 || (bar === 3 && s === 13)) this.hit("bd", { v: 0.95, vary: 0, at, out });
          if (s === 4 || s === 12) this.hit("sd", { v: 0.75, vary: 0.02, at, out });
          if (s % 4 === 3 && sec > 0) this.hit("hy", { v: 0.3, at, out });
          this.noise(s % 4 === 2 ? 0.08 : 0.025, { f: 8200, type: "highpass", v: s % 2 ? 0.05 : 0.1, at, out });
          if ((bar === 3 && s > 9 && sec % 2) || (bar % 2 && (s === 7 || s === 14))) this.hit("tk", { v: 0.5 + (s % 2) * 0.2, rate: s > 12 ? 0.85 : 1, at, out });
          const m = sec === 0 ? 0 : (sec === 3 ? Bm : A)[bar][s];
          if (m) { this.tone(hz(m), 0.24, { type: "sawtooth", v: 0.11, at, out }); this.tone(hz(m) * 2.01, 0.08, { type: "square", v: 0.05, at, out }); this.noise(0.018, { f: 3300, v: 0.13, at, out }); }
          if (s % 8 === 0 && sec > 0) for (const n of [[62, 65, 69], [58, 62, 65], [55, 58, 62], [57, 61, 64]][bar]) this.tone(hz(n), 0.42, { type: "triangle", v: 0.06, at, out, a: 0.02 });
        }
        this.beat++;
        this.nextNote += spb;
      }
    }, 50);
  }

  stopBGM() { if (this.bgmTimer) { clearInterval(this.bgmTimer); this.bgmTimer = null; } }
}
