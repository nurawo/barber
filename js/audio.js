// WebAudioによる簡易効果音。音が出せなくてもゲームは継続する。
export class AudioSys {
  constructor(storage) {
    this.storage = storage;
    this.ctx = null;
    this.muted = storage.data.muted;
    this.bgmTimer = null;
    this.beat = 0;
    this.nextNote = 0;
  }

  // BGM: 参照プロトタイプのリフ(8分音符@160bpm)
  startBGM() {
    this.ensure();
    if (!this.ctx || this.bgmTimer) return;
    this.beat = 0;
    this.nextNote = this.ctx.currentTime + 0.1;
    const riff = [82, 82, 98, 82, 110, 82, 123, 117]; // MIDI番号
    this.bgmTimer = setInterval(() => {
      if (this.muted || !this.ctx || this.ctx.state !== "running") return;
      const spb = 60 / 160 / 2; // 8分音符
      while (this.nextNote < this.ctx.currentTime + 0.2) {
        const f = 440 * Math.pow(2, (riff[this.beat % 8] - 69) / 12);
        this.toneAt(f, 0.16, "sawtooth", 0.045, this.nextNote);
        if (this.beat % 2 === 0) this.toneAt(this.beat % 4 ? 180 : 55, 0.08, "triangle", 0.12, this.nextNote);
        this.beat++;
        this.nextNote += spb;
      }
    }, 50);
  }

  stopBGM() {
    if (this.bgmTimer) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  toneAt(freq, dur, type, vol, at) {
    if (this.muted || !this.ctx) return;
    try {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(vol, at);
      gain.gain.exponentialRampToValueAtTime(0.001, at + dur);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(at);
      osc.stop(at + dur);
    } catch {
      // 無視
    }
  }

  ensure() {
    if (!this.ctx) {
      try {
        this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      } catch {
        this.ctx = null;
      }
    }
    if (this.ctx && this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
  }

  toggleMute() {
    this.muted = !this.muted;
    this.storage.data.muted = this.muted;
    this.storage.save();
    return this.muted;
  }

  beep(freq, dur, type = "square", vol = 0.08, slide = 0) {
    if (this.muted || !this.ctx) return;
    try {
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
      gain.gain.setValueAtTime(vol, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + dur);
    } catch {
      // 再生失敗は無視
    }
  }

  play(name) {
    if (this.muted) return;
    this.ensure();
    switch (name) {
      case "hitLight": this.beep(220, 0.08, "square", 0.09, -80); break;
      case "hitHeavy": this.beep(140, 0.14, "sawtooth", 0.1, -60); break;
      case "guard": this.beep(320, 0.05, "triangle", 0.07); break;
      case "counter": this.beep(520, 0.12, "sine", 0.09, 300); break;
      case "ko": this.beep(110, 0.5, "sawtooth", 0.12, -70); break;
      case "select": this.beep(440, 0.06, "square", 0.06); break;
      case "fight": this.beep(660, 0.15, "square", 0.08); break;
      case "timeup": this.beep(330, 0.3, "triangle", 0.08, -120); break;
    }
  }
}
