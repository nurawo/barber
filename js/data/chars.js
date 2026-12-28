// キャラクター定義。知恵袋の種類・体力・配色をデータで管理する。
export const CHARS = {
  baba: {
    id: "baba",
    name: "馬場",
    title: "床屋の大ベテラン",
    maxHp: 75,
    knowl: "parry", // 受け流しカウンター
    knowlName: "動くと、ずれるよ",
    bodyColor: "#24364b", // 濃紺
    trimColor: "#d84a3a",
    hairColor: "#f4f2ee",
    apron: ["#d84a3a", "#ffffff", "#3c8dad"], // 赤白青
  },
  toki: {
    id: "toki",
    name: "とき",
    title: "時を操るお姉さん",
    maxHp: 100,
    knowl: "stop", // 時止め
    knowlName: "急ぐものほど、寝かせなさい",
    bodyColor: "#3c6e57", // 深緑
    trimColor: "#8a4c5e",
    hairColor: "#dfe6ee",
    apron: ["#8a4c5e", "#e8b957", "#3c6e57"],
  },
};

export const CHAR_IDS = ["baba", "toki"];
