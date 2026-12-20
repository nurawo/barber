// WebAudioによる簡易効果音。音が出せなくてもゲームは継続する。
export class AudioSys {
  constructor(storage) {
    this.storage = storage;
    this.ctx = null;
    this.muted = storage.data.muted;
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
