# S01 範囲表示 v11

## 表示
- 青: 選択キャラの移動可能セル。生成した濃い青の透過塗り、発光枠、四隅の星／矢印装飾。
- 赤: カーソルを置いた到達可能セルを起点とする通常攻撃射程。カーソルが範囲外なら現在位置を起点。移動後も新しい位置を起点に表示。
- 選択セル: 太い白青の発光枠と四隅の二重矢印。
- 頭上: 生成した金色の紋章。移動アニメーションの位置に追随。
- 回復コマンド時は赤い攻撃範囲を表示しない。敵危険範囲は既存の設定による斜線表示。

射程表示は既存の攻撃判定と同じマンハッタン距離1〜unit.range。赤枠は射程であり、実際の攻撃対象は生存・陣営等で既存ロジックが判定する。ホバーではゲーム状態を変更しない。

## 素材
内蔵image_genで生成。battle-pc/assets/images/collections/tactical-battle/generated-v11/ の move.png, selection.png, marker.png, attack.png。プロンプトは同ディレクトリ prompts.json と attack-prompt.txt。前版は保存。

## 実装・確認
src/s01/art.ts, renderer.ts, main.ts, stage01.html。
- TypeScript / Viteビルド成功、単体テスト25件成功。
- tests/s01-range-preview-browser.mjs: ホバー時の起点と射程、状態不変、移動後、取消後、弓の射程3を確認。
- evidence/s01-generated-v11/: hover-attack.png, after-move.png, archer-range.png, range-results.json。
