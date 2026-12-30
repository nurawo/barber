// キャラクター定義。60才から100才まで、10才きざみの5人。すべてこのゲームのオリジナル。
// wisdom … 強さの由来になった暮らしの知恵。人物の物語は創作。
// tweak … その人だけの技性能。
// speed/power/reach/startup は技と移動の性能へ掛かる補正(1 または 0 が標準)。
export const CHARS = {
  akemi: {
    id: "akemi", age: 60, name: "あけみ", title: "喫茶ひぐれのママ", style: "手数で押す速攻型",
    maxHp: 90, speed: 1.2, power: 0.88, reach: 0.92, startup: -1,
    wisdom: "台所の知恵 さしすせそ",
    knowl: "rush", knowlName: "さしすせそ、味噌は最後",
    special: "ume", specialName: "梅干し",
    tweak: { light3: { name: "菜箸つまみ", startupFrames: 5, damage: 5, knockback: 6, hitStopFrames: 2, lunge: 22 } },
    quote: "六十なんて、まだ小娘よ。", winQuote: "お代は結構。", accent: "#c2336b", weapon: "tray",
  },
  toki: {
    id: "toki", age: 70, name: "とき", title: "時を操るお姉さん", style: "時を止めて攻める技巧型",
    maxHp: 100, speed: 1, power: 1, reach: 1, startup: 0,
    wisdom: "保存の知恵 ぬか床と干物",
    knowl: "stop", knowlName: "急ぐものほど、寝かせなさい",
    special: "shiitake", specialName: "干ししいたけ",
    tweak: { rush: { name: "漬物石", startupFrames: 26, damage: 15, hitStunFrames: 32, lunge: 150, creep: true, armor: true, knockback: 30 } },
    quote: "お急ぎですか？ 少し、止めますね。", winQuote: "ちょうど、いい頃合い。", accent: "#1f9e7a", weapon: "foot",
  },
  baba: {
    id: "baba", age: 80, name: "馬場", title: "床屋の大ベテラン", style: "受け流して返す職人型",
    maxHp: 92, speed: 1, power: 1, reach: 1, startup: 0,
    wisdom: "遮断の知恵 蚊帳",
    knowl: "parry", knowlName: "動くと、ずれるよ",
    special: "chagara", specialName: "茶殻まき",
    tweak: { counterStrike: { sweep: true, launch: 5, knockback: 0 } },
    quote: "半世紀、手元は狂っちゃいないよ。", winQuote: "はい、仕上がり。", accent: "#e2452f", weapon: "blade",
  },
  hachi: {
    id: "hachi", age: 90, name: "はち", title: "青果まるはちの大黒柱", style: "一撃が重い怪力型",
    maxHp: 116, speed: 0.8, power: 1.12, reach: 1.12, startup: 2,
    wisdom: "行事の知恵 豆まきと冬至のかぼちゃ",
    knowl: "quake", knowlName: "畑は、足で起こすもんだ",
    special: "mame", specialName: "炒り豆",
    tweak: { upper: { name: "冬至のかぼちゃ", startupFrames: 13, damage: 14, launch: 16.6, hitStunFrames: 46 } },
    quote: "九十年、箸より重いもんばっかりだ。", winQuote: "よし、煮るか。", accent: "#3f8a4a", weapon: "club",
  },
  tsuru: {
    id: "tsuru", age: 100, name: "つる", title: "町内最長老", style: "消えて惑わす幻惑型",
    maxHp: 66, speed: 0.78, power: 1.06, reach: 1.06, startup: 0, warp: true,
    wisdom: "天気の知恵 夕焼けと燕",
    knowl: "vanish", knowlName: "お迎えは、まだいいよ",
    special: "shinbun", specialName: "丸めた新聞紙",
    tweak: { rush: { name: "低い燕", startupFrames: 10, activeFrames: 8, damage: 11, lunge: 205, low: true } },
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
