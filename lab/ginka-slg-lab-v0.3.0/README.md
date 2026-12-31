# 銀花戦記 SLG LAB

Fable版SRPG試作『リリウム・サーガ』を土台に、『銀花戦記』の戦闘システムを試遊・検証するための独立したアプリです(v0.5.0)。

**v0.3.0 の変更**: 武器の威力を攻撃力に統合(話の節目で加算)、ミーナとローザの固有スキルの変更、セリア → ローザの改名。
詳しくは [docs/V030.md](docs/V030.md)。

**v0.3.1 の変更**: リリア・ミーナの最初のレベルアップで、何も上がらないことがあったのを見直し(レベル別の能力値 `levelStats`)。
詳しくは [docs/V030.md](docs/V030.md) の「v0.3.1」。

**v0.4.0 の変更**: 第7話〜第15話を追加して全15話に(地形・配置は `js/data_ext.js`)。騎兵・狙撃兵・狂戦士・呪術師・黒鉄騎士・魔狼の6兵種と、5人のボスを追加。最大レベルは30。
現行の設定はプリセット `ginka_v8`(`ginka_v7` + 第7話〜第15話)で、画面を開くと最初に選ばれます。詳しくは [docs/V040.md](docs/V040.md)。
6話の設定(`orig_fable`〜`ginka_v7`)は、これまでと同じ結果になります(追加の話・敵は、15話の設定でだけ使われます)。
v0.2.0 までの設定は、この版でも同じ結果になります(比較用なので、名前はセリアのままです)。

**v0.5.0 の変更**: 画面の戦闘を、本編と共通の戦闘エンジン(`battle-pc/src/engine`)で動かすようにしました(`js/engine.bundle.js`。battle-pc で `npm run lab:bundle` が作る)。遊び方・設定・結果は v0.4.0 と同じです(同じ設定・シードなら戦闘ログが1文字も変わらないことを battle-pc の `npm test` で確かめています)。
15話の設定では、6話版のエンディング(女帝ヘルガとの会話)は流しません(途中の第6話の後にも、最後の第15話の後にも流れません。会話を再生する設定にしても同じ)。最後まで攻略した時の見出しは「全15話 クリア」です。6話の設定は原版どおり、エンディングを流して「第一部 クリア」。
LAB 自身の戦闘コード(`js/config.js`・`js/core.js`・`js/lab.js`)は照合用の原本として凍結し、書き換えません。ルールを試すときは共通エンジンにスイッチを足し、シミュレーションは battle-pc の `npm run balance:run` で記録します。手順は [docs/BALANCE-WORKFLOW.md](../../docs/BALANCE-WORKFLOW.md)。

バランス調整は、原則としてコードを触らず設定JSON(`presets/*.json` を元に編集 → 「設定 → JSON」で読込、または `node tools/sim.js --config`)だけで行えます。項目は [docs/CONFIG.md](docs/CONFIG.md) を参照してください。
原版の描画・操作・演出はそのまま残し、キャラクター・加入順・戦闘ルールを設定で切り替えられるようにしています。

- HTML / CSS / JavaScript だけの静的サイト(ビルド不要・サーバ処理なし・外部通信なし)
- 参照はすべて相対パス。このフォルダをそのまま静的ホスティング(GitHub Pages のリポジトリ配下など)に置けます
- セーブ・設定は localStorage の専用キー(`ginka_slg_lab_*`)。原版(`lilium_saga_save_v1`)や銀花戦記本体とは混ざりません

## 第7〜15話の敵モーション

`ginka_v8` の「章別テスト」から開始できます。`?chapter=8&focus=boss` で第8話の敵将にカメラを合わせて開始します。操作は通常の章別テストと同じです。

- 新規11体は待機中にカーソルを合わせると警戒し、選択すると威嚇します。攻撃と被弾は戦闘イベントに同期します。混在する前半の5種は本編の待機・攻撃素材を使います。
- `js/beasts.js` が敵IDから表示名と画像を選びます。通常の半マス幅93.6をLABの48に換算し、第8話の夕星の雪梟は採用案Bに沿って左へ補正します。元の兵種・武器表示、シミュレーションとログのIDは維持します。
- `node tools/test_beasts.js` で初期配置・増援の素材と表示切り替えを検証できます。`node tools/build_single.js` でオフライン用の `dist/ginka-slg-lab.html` を作成できます。

## ローカルで起動する

```
cd ginka-slg-lab
python -m http.server 8000
```

ブラウザで `http://localhost:8000/` を開きます。同じ Wi-Fi のスマートフォンからは `http://<PCのIPアドレス>:8000/`(`python -m http.server 8000 --bind 0.0.0.0`)。
`index.html` を直接開いても動く作りですが、動作確認はローカルHTTPサーバで行っています。

## 静的Webへ配信する

このフォルダの中身(`index.html` `css/` `js/` `assets/` と、必要なら `presets/` `docs/`)をそのまま配信先へ置くだけです。`tools/` は配信に不要です。
GitHub Pages なら、このフォルダをリポジトリにして Settings → Pages で公開ブランチを指定します(`.nojekyll` 同梱)。
**リポジトリの公開や外部ホスティングへのデプロイは行っていません。** 未公開素材を含むかどうかを確認のうえ、制作者の判断で実施してください。

## 遊び方

| モード | 内容 |
| --- | --- |
| 通しプレイ | 第1話から最終話(`ginka_v8` は第15話、6話の設定は第6話)まで連続。レベル・経験値・能力値を引き継ぎ、話のクリアごとに自動セーブ |
| 章別テスト | 任意の話を「標準ロスター」(その話までの加入者+仮の基準レベル)で直接開始。乱数シードを指定可 |
| 設定 | プリセット切り替え、キャラ能力値・移動力・射程、戦闘ルール、JSON 入出力、レビュー用データ出力 |

操作: 味方をクリック/タップ → 移動先 → 行動を選択。取り消しは右クリック / Esc /「キャンセル」ボタン。マップはドラッグ(スワイプ)・ホイール・矢印キーでスクロール。
左の「メニュー」から、やり直し・タイトルへ戻る・途中経過のレビュー出力ができます。

設定の変更は **次に話を開始(やり直し)した時** から反映されます。戦闘の途中でルールが切り替わることはありません。

## プリセット

| 名前 | 内容 |
| --- | --- |
| `orig_fable` | Fable版原本の加入順・能力値・ステージ・戦闘ルール。比較基準(原本との一致は `tools/check_orig_parity.js` で確認) |
| `ginka_base` | 銀花戦記の六人・加入順・章別編成。戦闘ルールは原版のまま |
| `ginka_patch_v1` | `ginka_base` + 味方必中・敵必殺なし・能動攻撃時のみ追撃。比較実験用(正式仕様ではない) |
| `ginka_v6` | LAB v5-B を元に、武器の統合・固有スキルの変更・ローザへの改名を入れたもの。難易度は v5-B と同じ(正本は `configs/ginka_patch_v6.json`) |
| `ginka_v7` | `ginka_v6` + リリア・ミーナの Lv2〜5 の能力値を表で決めたもの(正本は `configs/ginka_patch_v7.json`)。6話 |
| `ginka_v8` | **現行の設定。** `ginka_v7` + 第7話〜第15話(全15話・最大Lv30。正本は `configs/ginka_patch_v8.json`、`tools/build_v8.js` が作る) |
| `custom` | 上のいずれかを編集した状態。値を変えると自動で custom になる |

同じ内容の JSON を `presets/` に置いています。

## 構成

| パス | 内容 |
| --- | --- |
| `index.html` `css/style.css` | 画面 |
| `js/data.js` | 原版のデータ(地形・武器・敵兵種・ステージ・会話)。**変更していません** |
| `js/data_ext.js` | v0.4.0 の追加データ(第7話〜第15話の地形・配置、追加の敵兵種・ボス・武器)。15話の設定でだけ使う。本編のエンジンは `battle-pc/tools/lab/sync-ext.mjs` で写しを作る |
| `js/engine.bundle.js` | **v0.5.0 から画面が使う戦闘エンジン。** 共通エンジン(`battle-pc/src/engine`)と LAB 互換層をまとめたもの。battle-pc で `npm run lab:bundle` が作る。手で書き換えない |
| `js/config.js` | (照合用の原本・凍結)設定スキーマ・プリセット・入力検証・保存。`tools/` の Node 用の道具が使う |
| `js/core.js` | (照合用の原本・凍結)戦闘ロジック |
| `js/lab.js` | (照合用の原本・凍結)ログの集計とレビュー用データの組み立て |
| `js/FROZEN-SHA256SUMS.txt` | 凍結した3ファイルのハッシュ値。battle-pc の `tests/lab-engine-bundle.test.ts` が照合する |
| `js/ui.js` | 描画・操作・進行(原版に加入順・タッチ操作・章別テストなどを追加) |
| `js/labui.js` | 設定画面・出力ダイアログ |
| `tools/sim.js` | 自動シミュレーション(ブラウザと同じ `js/` を読み込む)。`--ai A|B` で味方AIを切り替え |
| `tools/ai/ai_a.js` `tools/ai/ai_b.js` | シミュレーション用の味方AI。A=v0.2.0 までの簡易AI、B=改善版([docs/SIMULATION.md](docs/SIMULATION.md)) |
| `tools/compare.js` | 複数のシミュレーション結果を比較表(Markdown)にする |
| `tools/test.js` | 自動テスト `node tools/test.js ..` |
| `tools/check_orig_parity.js` | `orig_fable` と原本の一致確認 |
| `tools/dump_presets.js` | `presets/*.json` の再生成 |
| `js/preset_v6.js` `configs/ginka_patch_v6.json` | v6 の設定。`tools/build_v6.js` が v5-B から作る |
| `tools/check_v020_parity.js` | v0.2.0 までの設定が、この版でも同じ結果になることの確認 |
| `js/preset_v8.js` `configs/ginka_patch_v8.json` | v8 の設定(全15話)。`tools/build_v8.js` が v7 と `js/data_ext.js` から作る |

## ドキュメント

- [docs/V040.md](docs/V040.md) — v0.4.0 の追加(第7話〜第15話・追加の敵)と、難易度・成長の設計、シミュレーションの結果
- [docs/CONFIG.md](docs/CONFIG.md) — 設定スキーマ、固定成長の計算式、設定画面と JSON の対応
- [docs/AI_COMPARISON.md](docs/AI_COMPARISON.md) — 味方AI(AI-A/AI-B)と ZOC・自己回復の比較(各1000試行の通し)
- [docs/SIMULATION.md](docs/SIMULATION.md) — 自動シミュレーションの実行手順と出力
- [docs/NOTES.md](docs/NOTES.md) — キャラクター素材対応表、原版との差分、未実装・既知の不具合・仮設定
- [docs/TEST_RESULTS.md](docs/TEST_RESULTS.md) — テスト結果
