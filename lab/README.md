# lab — 銀花戦記 SLG LAB

戦闘システムを試遊・検証するための独立したアプリです。**本編(`battle-pc/`)の製品ビルドには含まれません。**

| フォルダ | 内容 |
| --- | --- |
| `ginka-slg-lab-v0.3.0/` | 現行の版(中身は v0.5.0。画面の戦闘は本編と共通のエンジン `js/engine.bundle.js`)。武器の統合(話の節目で攻撃力へ加算)、ミーナとローザの固有スキルの変更、ローザへの改名、リリア・ミーナの最初のレベルアップの見直し、第7話〜第15話の追加(全15話)を入れたもの。現行の設定は `ginka_v8`。変更点は [docs/V030.md](ginka-slg-lab-v0.3.0/docs/V030.md) と [docs/V040.md](ginka-slg-lab-v0.3.0/docs/V040.md)。フォルダ名は、本編が設定を読む場所を変えないため v0.3.0 のまま |

- 遊ぶ時は、`ginka-slg-lab-v0.3.0/index.html` をブラウザで開きます(通信なし)。
- 画像を埋め込んだ単一ファイル版は、`node tools/build_single.js` で `dist/` に作れます(リポジトリには入れていません)。
- 確認: `ginka-slg-lab-v0.3.0/` で `node tools/test.js` と `node tools/check_v020_parity.js`。
- 記録に残すシミュレーションと、戦闘ルールの実験は battle-pc で行います([docs/BALANCE-WORKFLOW.md](../docs/BALANCE-WORKFLOW.md))。

v0.2.0 までの原本は、ここには置いていません。照合用の複製が `battle-pc/tools/lab/reference/` にあります(書き換えません)。
v0.3.0 は、原本の zip(`ginka-slg-lab-v0.2.0-aiB`)を展開したものを土台にしています。最初のコミットが変更前の状態、次のコミットが変更です。
