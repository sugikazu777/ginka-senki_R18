# ゲームバランスの検証の進め方(戦闘エンジン1本・記録・分析)

2026-12-16。ゲームバランスとルールの検証を、Fable 版のキャラクター・絵・敵のまま続けるための決まりと手順です。

## 1. 3つの場所の役割

| 場所 | 役割 |
| --- | --- |
| `battle-pc/src/engine/` | **共通戦闘エンジン(正本)。** 本編の戦闘も、シミュレーションも、これで動かす |
| `lab/ginka-slg-lab-v0.3.0/` | SLG LAB。ブラウザで遊んで確かめるための画面と、設定(`configs/`)・追加の話のデータ(`js/data_ext.js`)の置き場 |
| `C:\Projects\ginka-balance-data\` | シミュレーションの記録と分析(リポジトリの外。製品にも履歴にも入れない) |

## 2. 戦闘エンジンは1本にする

ルールやバランスを試すために、エンジンをコピーしたり、フックで差し替えたりはしない。

- **試したいルールは、エンジンのスイッチとして足す。** 設定の `rules` に項目を足し、初期値は「今までどおり」にする。設定 JSON でその項目を変えたときだけ動く(LAB の `rules.doubleMode`・`rules.weaponMight` と同じ形)。
- **本編の戦闘は、使うルールを自分の戦闘定義で固定している。** スイッチを足しても本編の動きは変わらない。`npm test` の一致検査と本編の戦闘のテストで毎回確かめる。
- **採用したらそのまま正式ルールへ、採用しなかったらスイッチごと消す。** どちらでもエンジンは1本のまま。
- **作りが大きく変わる実験は Git のブランチで行う。** 採用ならマージ、不採用ならブランチを捨てる。
- 数値だけの変更(敵の数・能力値・配置・成長率など)は、エンジンに触らず設定 JSON(と LAB の `js/data_ext.js`)で行う。

### LAB の画面も共通エンジンで動く(v0.5.0)

- LAB の画面は `js/engine.bundle.js`(共通エンジンを画面用にまとめたもの)で動く。エンジンを変えたら battle-pc で `npm run lab:bundle` を実行して作り直す(作り直していないと `npm test` が止める)。
- LAB 自身の戦闘コード(`js/config.js`・`js/core.js`・`js/lab.js`)は照合用の原本として凍結した。書き換えると `npm test` が止める。LAB の `tools/`(`sim.js`・`test.js` など)はこの原本で動くので、新しいルールのスイッチは知らない。新しいルールを使う設定は、battle-pc のシミュレーターで測る。
- 画面だけのデータ(立ち絵・背景・会話の文・ボスの台詞)は `js/data.js`・`js/data_ext.js` にある。追加の話の地形・配置を変えたら、battle-pc で `node tools/lab/sync-ext.mjs` と `npm run lab:bundle` を実行する。

## 3. 測る: `npm run balance:run`

シミュレーションは、共通エンジンのシミュレーター(`battle-pc/tools/lab/sim.ts`)だけで動かす。結果を残すときは、記録の道具を通す。

```sh
# battle-pc/ で
npm run balance:run -- --exp ext15 --cond v8 --config ../lab/ginka-slg-lab-v0.3.0/configs/ginka_patch_v8.json --n 100 --seed 11
npm run balance:run -- --exp ext15 --cond v8 --config <同じ> --n 100 --seed 11 --stage all     # 章別(全話)
```

| オプション | 内容 |
| --- | --- |
| `--exp` | 実験ID。1つの問いに1つ(例: `ext15` = 全15話の調整) |
| `--cond` | 条件ID。比べたい設定ごとに1つ(例: `v7`、`v8`、`v8-bossup`) |
| `--config` | 設定 JSON。写しが記録に残る |
| `--ai` | 省略で `b-guard`(**AI-B 大盾版。バランス検証の基準。2026-12-17 から**)/ `b`(AI-B。2026-12-16 までの基準)/ `b-human`(人間版。育成・大盾・増援・待ち構え・ミス)/ `b-growth`(育成を意識する版。環境変数 `GINKA_AI_GROWTH`)/ `simple` / `claude`(遅い) |
| (環境変数)`GINKA_AI_RESET` | 撤退したらやり直す回数の上限(既定 0)。`GINKA_AI_RESET_ON` でやり直す条件(retreat / lose / remainN)。詳しくは `battle-pc/tools/balance/README.md` |
| `--stage` | 省略で通し、`all` で全話の章別、番号でその話だけ |
| `--n` `--seed` | 試行数とシード。基準の測定は `--n 100`。同じ設定・同じシードなら結果は1バイトも変わらない |
| `--events` | 全戦闘のイベントログ(`events.jsonl.gz`)も残す。成長の細かい分析に使う(通し100試行で数MB) |
| `--label` `--note` | 条件の説明とメモ |

- 保存先は `experiments/<実験ID>/runs/<実験ID>__<条件ID>__ai<AI>__<モード>__seed<シード>__n<試行数>/`。
- 中身: `run.json`(条件の記録: エンジンのコミットと中身のハッシュ値、設定のハッシュ値、AI の実装のハッシュ値、日時、コマンド)、`summary.json`、`trials.csv`、`chars.csv`、`rosters.csv`、`config.json`(検証後の設定)、`config.source.json`(渡した設定ファイルの写し)。
- 同じ実行IDには上書きしない。エンジン・シミュレーター・AI にコミットしていない変更があるときは記録しない(どの版で測ったか、後でたどれなくなるため)。

## 4. 見る: `npm run balance:report`

```sh
npm run balance:report -- --list                    # 記録の一覧(--exp で絞る)
npm run balance:report -- <実行ID> <実行ID> ...      # 話ごとの比較(勝率・全員生存・ターン・平均Lv、最初の実行との差)
npm run balance:report -- <実行ID> <実行ID> --out C:/Projects/ginka-balance-data/experiments/ext15/REPORT.md
```

AI・モード・シード・試行数が違う実行を並べると、表の上に注意が出る。**AI が違う結果は比べない。** 詳しい分析(キャラクター別、成長の推移)は、各実行の `chars.csv`・`rosters.csv`・`events.jsonl.gz` から作る。分析結果は `analysis/` か実験のフォルダに置き、`derived/` や `runs/` は書き換えない。

## 5. 実験フォルダの作り方

```
experiments/<実験ID>/
  README.md        問い・条件の一覧・結論(人が書く)
  configs/         条件ごとの設定 JSON(必要なら)
  runs/<実行ID>/   balance:run が作る。手で編集しない
  REPORT.md など   balance:report や分析の出力
```

これまでの実験(`ai1`・`grow1`・`rosa1`・`sk1`・`sk2`・`v5b1`・`wm0`)は、LAB の写しやエンジンを差し替えるフックで動かした記録です。記録として残し、書き換えません。新しい実験はこの手順で行います。過去の取り込み・再生成のデータ(`derived/`)の扱いは `battle-pc/tools/balance/README.md` のとおりです。

## 6. まだできないこと

- 本編の戦闘(S01・第1話・第2話)のシミュレーション。今のシミュレーターは LAB 形式の話(設定 JSON)だけを動かす。本編の戦闘定義を動かせるようにするのは次の段階。
- バランスの崩れを自動で見つけること(基準の範囲を外れたら知らせるテスト)。
