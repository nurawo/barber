# ばばばーば・ばーばば Web版

HTML・CSS・JavaScript(ES Modules)で動く、通信対戦なしの2Dブラウザ格闘ゲームです。
ビルドツール・外部ライブラリは使用していません。

## 起動方法

`file://` では ES Modules の制約で動作しないため、HTTPサーバー経由で開いてください。

```sh
cd baba-barber
python3 -m http.server 8000
# ブラウザで http://localhost:8000 を開く
```

## 操作

| 操作 | PC | スマホ |
|---|---|---|
| 左移動 | A / ← | ◀ |
| 右移動 | D / → | ▶ |
| 弱攻撃 | J | 弱 |
| 強攻撃 | K | 強 |
| ガード(押し続け) | L | 守 |
| 知恵袋 | I | 知 |
| 一時停止 | Esc | II |

## 構成

- `js/game.js` … ゲーム状態・固定60ステップ更新ループ
- `js/fighter.js` … キャラクター状態機械
- `js/combat.js` … 接触収集→適用(知恵袋→ガード→被弾の優先順)
- `js/cpu.js` … 簡易CPU(通常の入力経路のみ使用)
- `js/data/moves.js` … 技の性能データ(数値調整はここ)
- `js/input.js` … キーボード/タッチ入力の共通化
- `js/renderer.js` … Canvas描画(ルールは持たない)
- `js/ui.js` `js/audio.js` `js/storage.js` … 画面・効果音・保存

## デバッグ

戦闘中に `F` キーで当たり判定のデバッグ表示を切り替えられます。

## 調整の目安

- 技の数値: `js/data/moves.js`
- 移動速度・フィールドサイズ・タイマー: `js/config.js`
- CPUの判断頻度・反応確率: `js/config.js` / `js/cpu.js`
