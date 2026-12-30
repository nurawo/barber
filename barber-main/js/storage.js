// localStorageへの保存。バージョン付き、破損時は初期値へ戻す。
const KEY = "bababa_save";
const VERSION = 1;

const DEFAULTS = { muted: false, playerWins: 0, effects: true, playerChar: "baba", cpuChar: "toki", level: "normal", quality: "auto" };

export class Storage {
  constructor() {
    this.data = { ...DEFAULTS };
    this.load();
  }

  load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed && parsed.v === VERSION) {
        this.data = { ...DEFAULTS, ...parsed.data };
      }
    } catch {
      this.data = { ...DEFAULTS };
    }
  }

  save() {
    try {
      localStorage.setItem(KEY, JSON.stringify({ v: VERSION, data: this.data }));
    } catch {
      // 保存不可でもゲームは動作させる
    }
  }
}
