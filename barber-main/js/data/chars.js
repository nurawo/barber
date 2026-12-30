// キャラクター定義。60才から100才まで、10才きざみの5人。すべてこのゲームのオリジナル。
// speed/power/reach/startup は技と移動の性能へ掛かる補正(1 または 0 が標準)。
export const CHARS = {
  akemi: {
    id: "akemi", age: 60, name: "あけみ", title: "喫茶ひぐれのママ", style: "手数で押す速攻型",
    maxHp: 90, speed: 1.2, power: 0.88, reach: 0.92, startup: -1,
    knowl: "rush", knowlName: "おかわり、自由だからね",
    special: "tray", specialName: "お盆ブーメラン",
    quote: "六十なんて、まだ小娘よ。", winQuote: "お代は結構。", accent: "#c2336b", weapon: "tray",
  },
  toki: {
    id: "toki", age: 70, name: "とき", title: "時を操るお姉さん", style: "時を止めて攻める技巧型",
    maxHp: 100, speed: 1, power: 1, reach: 1, startup: 0,
    knowl: "stop", knowlName: "急ぐものほど、寝かせなさい",
    special: "yarn", specialName: "毛糸玉つぶて",
    quote: "お急ぎですか？ 少し、止めますね。", winQuote: "ちょうど、いい頃合い。", accent: "#1f9e7a", weapon: "foot",
  },
  baba: {
    id: "baba", age: 80, name: "馬場", title: "床屋の大ベテラン", style: "受け流して返す職人型",
    maxHp: 92, speed: 1, power: 1, reach: 1, startup: 0,
    knowl: "parry", knowlName: "動くと、ずれるよ",
    special: "scissors", specialName: "はさみ燕",
    quote: "半世紀、手元は狂っちゃいないよ。", winQuote: "はい、仕上がり。", accent: "#e2452f", weapon: "blade",
  },
  hachi: {
    id: "hachi", age: 90, name: "はち", title: "青果まるはちの大黒柱", style: "一撃が重い怪力型",
    maxHp: 116, speed: 0.8, power: 1.12, reach: 1.12, startup: 2,
    knowl: "quake", knowlName: "畑は、足で起こすもんだ",
    special: "daikon", specialName: "大根放り",
    quote: "九十年、箸より重いもんばっかりだ。", winQuote: "よし、煮るか。", accent: "#3f8a4a", weapon: "club",
  },
  tsuru: {
    id: "tsuru", age: 100, name: "つる", title: "町内最長老", style: "消えて惑わす幻惑型",
    maxHp: 66, speed: 0.78, power: 1.06, reach: 1.06, startup: 0, warp: true,
    knowl: "vanish", knowlName: "お迎えは、まだいいよ",
    special: "soul", specialName: "ひとだま",
    quote: "……おや、もう始まっとるのかい。", winQuote: "百まで生きりゃ、こんなもん。", accent: "#c79a1e", weapon: "cane",
  },
};

export const CHAR_IDS = ["akemi", "toki", "baba", "hachi", "tsuru"];

// 名前つきコンボ。seq は当てる技の順番、keys は画面に出す入力(前=相手側)。
const R = {
  a: { seq: ["light", "light2", "light3", "finA"], keys: ["弱", "弱", "弱", "強"] },
  b: { seq: ["light", "light2", "finB"], keys: ["弱", "弱", "強"] },
  c: { seq: ["heavy", "heavy2"], keys: ["強", "強"] },
  d: { seq: ["rush", "heavy2", "special"], keys: ["前+強", "強", "技"] },
  e: { seq: ["upper", "air", "air2", "airHeavy"], keys: ["後+強", "跳", "弱", "弱", "強"] },
  f: { seq: ["light", "light2", "upper", "air", "airHeavy"], keys: ["弱", "弱", "後+強", "跳", "弱", "強"] },
};
const names = {
  akemi: ["モーニング全部のせ", "追いミルク", "二度づけケチャップ", "出前特急", "天空のソーサー", "純喫茶フルコース"],
  toki: ["鎖編み四段", "表目裏目", "引きぬき編み", "ほどけ毛糸", "宙づり編み", "一目ゴム編み地獄"],
  baba: ["丸刈りフルコース", "襟足総ざらい", "逆剃り二段", "出張散髪", "宙吊りカット", "パーマ液まつり"],
  hachi: ["千切り大安売り", "桂むき", "二度漬け落とし", "軽トラ直送", "天日干し", "八百屋の総決算"],
  tsuru: ["三途の四歩", "走馬灯", "二度目の成仏", "ぽっくり特急", "昇天おとし", "百年ぶんの小言"],
};
for (const id of CHAR_IDS) CHARS[id].combos = Object.values(R).map((r, i) => ({ ...r, name: names[id][i] }));
