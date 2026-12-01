# S01 生成美術 v10 (2026-11-17)

背景を参考画像の暖かな木漏れ日、白い草花、青緑の陰影を持つジオラマ調へ再制作。文字・HP・数値は動的表示を維持し、美術部品を生成PNGで供給する。

## 生成素材
`battle-pc/assets/images/collections/tactical-battle/generated-v10/`
- field.png: 地面・麦畑・木柵・周辺の建物。1672×941。4Kではない。
- icons.png: 4×4アイコンアトラス（メニュー、地図、本、設定、剣、盾、弓、杖、回復、移動、攻撃、技、待機、ユリ、薔薇、狼）。CSS/Pixiで独立利用。
- phase.png: フェイズ／ステージの無文字の装飾帯。
- panel.png: 共通金縁。9-sliceでパネル・顔カード・能力欄へ利用。
- nav.png: メニューの円形ベース。
- command.png / active.png: 通常／選択中コマンド枠。
- divider.png: 情報パネルの飾り罫。
- move.png / selection.png: 発光する移動／選択セル。
- prompts.json: 使用した生成指示。

別素材 `assets/images/collections/tactical-battle/banner-v8/lily-standard.png` を味方側の地面に配置。柱・旗・石が一体の独立透過素材。HUD固定ではなく、地形と共通のカメラ座標。通行判定を変えない。

## 変更箇所
src/s01/art.ts, art.css, renderer.ts, main.ts, stage01.html。
キャラ輪郭は detailTextures.ts の元解像度アトラス復元・輪郭マスク・軽いシャープ処理で改善。左右別アニメーションを維持。
論理セル・攻撃範囲・回復範囲・HP・行動状態は既存のまま。HPは足元。移動可能表示は範囲計算結果に生成素材を配置。

## 確認
- npm test: 25件成功。
- npm run build: TypeScript / Vite成功。
- tests/s01-browser.mjs: 32行動、対象一覧18回、カード回復1回、ローザ迎撃1回、ROUND 6勝利、ブラウザー例外なし。ROUND 2/3合流含む。
- tests/s01-pan-browser.mjs: 右ドラッグ、HUD固定、パン後移動・取消、Home復帰、A1等の削除を確認。
- evidence/s01-generated-v10/final.png: 最終見た目。browser.log / result.json / pan-results.json: 動作記録。

## 今後の制作余地
危険範囲ハッチ、攻撃演出の線・光、頭上マークの一部は既存の描画処理。今回の背景は1672×941で、極端な拡大では素材解像度の限界がある。背景配置とセルの論理座標は分離している。
