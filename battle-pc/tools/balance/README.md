# tools/balance — バランス分析用データの道具(開発用)

過去の自動プレイ記録(SLG LAB、AI-Claude、GPT 版)と、今後の本編の戦闘API での検証結果を、共通の形式で扱うための道具です。
**ここにあるものは開発専用で、製品のビルド(`npm run build`)には含まれません。分析用のデータは、このリポジトリには入れません。**

データは、リポジトリの外の専用フォルダ `C:\Projects\ginka-balance-data\` に置きます(構成はそのフォルダの `README.md`)。

**新しく測るときの手順は [docs/BALANCE-WORKFLOW.md](../../../docs/BALANCE-WORKFLOW.md)。** シミュレーションは共通エンジンの `tools/lab/sim.ts` だけで動かし、`run.ts`(`npm run balance:run`)で `experiments/<実験ID>/runs/` へ記録し、`report.ts`(`npm run balance:report`)で一覧と比較の表を出す。下の B-1・B-2 は、過去の記録の取り込みと再生成の道具。

| 道具 | 内容 |
| --- | --- |
| `run.ts` | シミュレーションを1回動かして、条件の記録(`run.json`)と一緒に保存する。上書きしない。エンジンなどにコミットしていない変更があれば記録しない |
| `report.ts` | 記録の一覧(`--list`)と、話ごとの比較の表(Markdown) |
| `import-originals.mjs` | B-1: 受け取った原本の取り込み |
| `events.ts` / `record-hook.ts` | B-2 Phase 1: イベントログ |
| `rerun-verify.ts` / `documented-runs.ts` | B-2 Phase 2・3: 過去の実行の再生成と照合 |
| `ai/ai_b_growth.cjs` | AI-B 育成版 |
| `ai/ai_b_guard.cjs` | AI-B 大盾版(バランス検証の基準) |
| `ai/ai_b_human.cjs` | AI-B 人間版(育成・大盾・増援・待ち構え・ミス) |

## B-1: 既存の記録の取り込み

```sh
# battle-pc/ で
node tools/balance/import-originals.mjs            # 取り込み
node tools/balance/import-originals.mjs --verify   # 原本のハッシュ値の照合(書き込まない)
```

`import-originals.mjs` がすること:

1. 原本(zip、CSV、Fable 原版のソース)を `originals/` へコピーし、コピー元とコピー先の SHA-256 を照合する。原本は移動も変更もしない。すでにコピー済みなら、照合だけする(違っていたら上書きせずにエラー)。
2. 試行ごとの記録がある原本を、共通形式で `derived/imported/<run_id>/` へ取り込む。
   - `battles.csv`(1戦闘1行)、`unit_battles.csv`(1戦闘×1キャラクター1行)、`rosters.csv`(あれば)、`run.json`(実行の識別情報)
   - 勝利・敗北・時間切れのすべてを取り込む。行は足さず、減らさない。
   - 足す列は `run_id` と `level_ups`(`lv_end − lv_start`)。レベルアップの発生ターンは、イベントログが無い記録では空(不明)にする。
3. 平均値だけの記録(Python 版のパラメータスイープ、出所不明の CSV)は、`derived/reference/` に分けて置く。`comparable: false` で、実測値とは混ぜない。
4. 実行の台帳 `runs.json`、欠損の一覧 `missing.json`、取り込みの報告 `IMPORT-REPORT.md` を書く。

しないこと: 再生成、分析、原本の中のプログラムの実行。

### 安全のための作り

- 取り込みは、作業用の一時フォルダ(`<データフォルダ>/.staging-<日時>/`)の中で行う。原本の照合・取り込み・検査が**すべて成功した時だけ**、正式な場所へ反映する。
- 失敗した時は、既存のデータにも、原本のハッシュ管理情報(`originals/SOURCES.json`、`SHA256SUMS.txt`)にも触れない。作業用フォルダだけを片付ける。
- 反映の時、それまでのデータは消さずに `<データフォルダ>/.previous/<日時>/` へ移す。`originals/` の既存のファイルは上書きしない(新しい原本を足すだけ)。
- `.previous/` は自動では消さない。不要になった世代は、中身を確かめてから手で消す。

### 比べてよい記録・比べない記録

台帳の `comparable` が `false` の記録は、正式な比較の表に入れない。

- AI-Claude の「評価後に修正して測り直した結果」(`results_postfix`): 試行ごとの行はあるが、正式な評価結果ではない(`role: post-evaluation-reference`)。
- 参考記録(`derived/reference/`): Python 版のスイープ、出所不明の CSV。

`comparable` が `true` でも、エンジンの戦闘コード(`engine.code_sha256`)や実行の種類(`mode`: 通し/章別)が違う記録どうしは、その違いを示したうえで比べること。

### テスト

`tests/balance-import.test.ts`(`npm test` に含まれる)が、小さな見本の zip でツールを実際に動かして、上の2点(分類、失敗時に何も変わらないこと)を確かめる。

## B-2 Phase 1: イベントログ

戦闘の中で起きたこと(攻撃、撃破、EXP の獲得、レベルアップなど)を、1イベント1行で記録する。形の説明は `events.ts` の先頭にある。

- `events.ts`: 終わった戦闘のログを、イベントの行へ直す(`normalizeBattle`)。成長のまとめ(`growthFromEvents`)と、行のつじつまの検査(`checkEvents`)もここ。
- `record-hook.ts`: LAB 形式のツール(各 AI の実行ツールを含む)を、書き換えずに共通エンジンで動かしながら、全試行・全戦闘のイベントを `events.jsonl` へ書き出す。

```sh
# battle-pc/ で。記録しながら、LAB の sim.js を共通エンジンの上で動かす
GINKA_EVENTS_OUT=out/run1 node --import tsx --import ./tools/balance/record-hook.ts tools/lab/reference/lab-v0.2.0/tools/sim.js --n 5 --seed 307 --out out/run1

# ほかの場所にある LAB 形式のツール(GPT 版など)を動かす時は、その LAB の js フォルダを指定する
GINKA_LAB_JS=<LAB>/js GINKA_EVENTS_OUT=out/run2 node --import tsx --import ./tools/balance/record-hook.ts <LAB>/tools/sim_team.js --ai E --config <設定>.json --n 15 --seed 307 --out out/run2
```

**エンジンには手を加えない。** エンジンがすでに記録しているログを、戦闘が終わった後で読むだけなので、戦闘の結果は変わらない(`tests/balance-events.test.ts` が、記録あり・なしで出力が1バイトも違わないことを確かめる)。

EXP の獲得(`exp`)とレベルアップ(`level_up`)は別のイベント。`exp` には理由・獲得量・獲得前後の Lv と EXP、`level_up` には発生したターン・フェイズ・レベルの変化・きっかけの `exp` が入る。

## B-2 Phase 2: 再実行と照合

`rerun-verify.ts` が、取り込み済みの実行(台帳 `runs.json` の `run_id`)を、同じ条件で動かし直して確かめる。

```sh
# battle-pc/ で
node --import tsx tools/balance/rerun-verify.ts --plan --runs <run_id>,<run_id>   # 条件の照合だけ(実行しない)
node --import tsx tools/balance/rerun-verify.ts --runs <run_id>,<run_id> [--report 結果.json]
```

1. 原本の zip から、その時の LAB 一式・実行ツール・AI を作業用フォルダに組み立て、AI・実行ツール・戦闘コード・設定のハッシュ値が台帳と同じであることを確かめる。
2. 同じシード・同じ試行数で、LAB のエンジンそのまま(`original`)と、共通エンジン(`common`。イベントログを記録)の2通りに動かす。
3. どちらの出力も、原本の記録と1バイトずつ比べる。実行のたびに変わる項目(AI-Claude の思考時間)は除いて比べ、除いた項目を記録する。
4. イベントログに `run_id` と `trial` を付け、行のつじつま、`chars.csv` との一致、EXP の理由と量(設定の規則での計算と同じか)を確かめる。
5. すべて成功した時だけ、`derived/regenerated/<再生成ID>/` へ保存し、台帳 `regenerated.json` に足す。既存の保存先は上書きしない。`originals/` と `derived/imported/` には書き込まない。

同時に複数動かしてもよい。台帳への登録は、ロック(`regenerated.json.lock`)を取ってから行う。

```sh
node --import tsx tools/balance/rerun-verify.ts --runs <run_id> --gzip    # イベントログを events.jsonl.gz(可逆圧縮)で保存する。Phase 3 以降はこちらを使う
node --import tsx tools/balance/rerun-verify.ts --check-ledger           # 台帳 regenerated.json と、保存してあるデータのつじつまを調べる(書き込まない)
```

集計の CSV(`unit_growth.csv` など)と台帳は、圧縮しない。

`tests/balance-rerun.test.ts` が、小さな見本のデータフォルダでツールを実際に動かして、次を確かめる: 原本と一致しない実行は保存も登録もされない / 既存の再生成データを上書きしない / 同時に動かしても台帳の登録が漏れない / 台帳と保存データのつじつまが合う。

### 別エンジンによる実験

「SLG LAB v3 のソース」(`lab-v3src__…`)は、戦闘コードが Fable 正式版 v0.2.0 と違う。共通エンジンでは再現しない。台帳では `comparable: false`、`role: different-engine-experiment` として、ほかの実験と区別する。

### 元の試行データが無い実験の再生成(B-2 Phase 3)

AI-A・AI-B の16条件(LAB v0.2.0-aiB の `docs/AI_COMPARISON.md`。各 1,000 試行、シード 1)は、元の `trials.csv` / `chars.csv` が見つかっていない。文書に書かれた条件と実行コマンドで動かし直す。定義は `documented-runs.ts`。

```
node --import tsx tools/balance/rerun-verify.ts --documented lab-aiAB__campaign__v3__aiB__zoc1__heal1__seed1 --gzip
```

原本の出力が無いので、確かめることが変わる。

- LAB のエンジンと共通エンジンの出力(4ファイル)が、1バイトずつ同じ
- 文書を作ったのと同じ集計ツール(その zip の `tools/compare.js`)で作った表が、文書の表と全部のセルで同じ(文書に印字された桁での文字列の一致。丸めの差を別に許さない)
- イベントログのつじつま、EXP の理由と量、`chars.csv` との一致(Phase 2 と同じ)
- gzip で保存した時は、伸長し直した内容が圧縮前と同じ

**検証の種類を、記録の `verification_kind` で区別する。**

| 値 | 意味 |
| --- | --- |
| `original-bytes` | 原本の記録(元の試行データ)と、バイト単位で一致(Phase 2) |
| `document-aggregates` | 元の試行データは無い。既存の文書の集計値と一致(Phase 3)。`reproduces` は `null`、`regenerates` に条件の ID |

## 味方の自動プレイAI: AI-B 大盾版(`ai/ai_b_guard.cjs`。2026-12-17 から基準)

AI-B に、大盾の「隣接する味方の守備・魔防」(`passive.adjDef` / `adjRes`)を正しく見積もり、使いに行く手を足したもの。`npm run balance:run` で `--ai` を省くとこれになる。**検証専用で、製品の敵 AI とは別物。**

- 原本の AI-B は、敵の攻撃の計算結果を使い回すキーに守りの値が入っておらず、同じターンの中で味方が隣に入っても(フィオナが離れても)評価が変わらなかった。大盾の発動率も、魔法への発動率(`magicChance`)を見ていなかった。
- 足すもの(環境変数で切り替え): `GINKA_AI_GUARD_EVAL`(既定 1。上の2つを直す)/ `GINKA_AI_GUARD_FIRST`(既定 1。大盾の持ち主をそのターンの最初に動かす)/ `GINKA_AI_GUARD_BONUS`(既定 0。持ち主の隣のマスへの加点)。
- 隣接の守りがない設定(v8 より前の設定など)では、既定のままでも AI-B と完全に同じ結果になる(テストで確認)。それまでの AI-B の記録とは、隣接の守りがある設定でだけ比べられない。
- 基準に替えた理由と測定: ginka-balance-data の `experiments/shield4/README.md`。

## 味方の自動プレイAI: AI-B 人間版(`ai/ai_b_human.cjs`)と、撤退したらやり直す

人が遊ぶときにしそうな動きを足したもの。`--ai b-human`。**検証専用で、製品の敵 AI とは別物。** 測定は ginka-balance-data の `experiments/human1/README.md`。

| 動き | 環境変数(既定) | 内容 |
| --- | --- | --- |
| 育成 | `GINKA_AI_GROWTH`(20)・`GINKA_AI_GROWTH_MODE`(yield) | 育成版と同じ |
| 大盾 | `GINKA_AI_GUARD_EVAL`(1)・`GINKA_AI_GUARD_FIRST`(1)・`GINKA_AI_GUARD_BONUS`(0) | 大盾版と同じ |
| 増援 | `GINKA_AI_REIN`(0.5) | 次のターンの初めに出る増援を知っている。出現位置に仮の敵を置いて敵フェイズを予測し直し、増える被害のこの倍率を評価に足す |
| 待ち構え | `GINKA_AI_HOLD`(1) | 向かってくる敵が2ターン以内に届くあいだは前へ出ない(届く範囲のすぐ外で待つ)。膠着したら前へ出る |
| ミス | `GINKA_AI_NOISE`(3) | 上位8手から、評価の差に応じた確率で選ぶ(温度。評価の点数の単位)。乱数は盤面から決めるので、同じ設定・同じシードなら同じ結果 |

- すべて 0 にすると AI-B と完全に同じ。育成だけ・大盾だけなら、育成版・大盾版と同じ(テストで確認)。
- **撤退したらやり直す**は、どの AI でも使えるシミュレーターの機能。`GINKA_AI_RESET`(1戦闘あたりのやり直しの上限。既定 0)、`GINKA_AI_RESET_ON`(`retreat` = だれかが撤退したら(既定)/ `lose` = 負け・時間切れの時だけ / `remainN` = 最初の撤退の時点で、敵将以外の敵(まだ出ていない増援を含む)が N 体以上残っていたら。`remain1` は「残りが敵将だけならやり直さない」。負け・時間切れは、どの場合もやり直す)。上限に達してもやり直したかった戦闘の数は `summary.json` の `reset.cappedBattles`。やり直しはシードを変えて同じロスターから始め、最後に受け入れた戦闘だけを記録する。やり直した回数は `summary.json` の `reset`。0 なら出力は今までと1バイトも変わらない。

## 仮想プレイ時間(`tools/lab/playtime.ts`)

シミュレーターは、戦闘ごとに「人が遊んだらかかる時間」を見積もって、`playtime.json`(話ごと・通しの集計、分)と `playtime.csv`(戦闘ごと、秒)に書く。`summary.json` は今までと同じ。

- 見積もるのは戦闘だけ。会話・ADV・ムービー・メニューは含まない。
- 演出は本編の値: 1マスの移動 0.44 秒(平均3マス)、1回の攻撃 0.96 秒 + 被弾の点滅 0.22 秒。敵は1体ごとに移動の演出。
- 考える時間は仮定: 味方1人の行動 8 秒(動かずに待機は 3 秒)、戦闘開始時に盤面を見る 30 秒。ほかにフェイズの切り替え 2 秒、戦闘の開始と終了 20 秒、やり直す操作 15 秒、やり直した戦闘で盤面を見る 10 秒。
- やり直し(`GINKA_AI_RESET`)をした場合は、やり直した戦闘の時間も足す(`sec_with_retries`)。撤退でやり直す場合、投げ出した戦闘は最初の撤退までの時間だけを数える(最後までは遊ばない)。やり直した戦闘も、行動ごとの考える時間は同じだけかける。
- 値は `GINKA_AI_PLAYTIME` に JSON で上書きできる(例: `GINKA_AI_PLAYTIME='{"think":12}'`)。`balance:run` の記録(`run.json`)にも値と集計が残る。

## 味方の自動プレイAI: AI-B 育成版(`ai/ai_b_growth.cjs`)

AI-B(SLG LAB v0.2.0-aiB の `tools/ai/ai_b.js`)は、経験値や育成を考えずに手を選ぶ。人間は、レベルの遅れている味方にとどめを譲るなど、成長の格差を是正する方向で動くことが多い。その打ち方に近づけた別の AI。**検証専用で、製品の敵 AI とは別物。**

**バランス検証の基準は AI-B 大盾版(下の節)。** 育成版は、重要な判断の時に「育成を意識して動かしても結論が変わらないか」を確かめるために使う。AI を変えると難易度の数値が大きく変わる(通し攻略率で 10 ポイント以上)ので、AI が違う結果どうしは、同じ表で比べない。

- AI-B の原本は `tools/lab/reference/lab-v0.2.0-aiB/` に複製してあり、書き換えない(`SHA256SUMS.txt` で照合)。育成版は、原本を読み込んで決まった場所に差分を当ててから動かす。
- 足す項(`growth` は育成の強さ):
  1. **撃破の加点**: `growth ×(倒せる確率 × 撃破の経験値 ÷ 100)×(味方の平均レベル − その味方のレベル)`。レベルの差は −3〜+3 に丸める。遅れている味方は加点、進んでいる味方は減点。回復も同じ形。
  2. **とどめを譲る**: 自分が倒せる敵を、自分よりレベルの低い未行動の味方も倒せるなら、倒す手を減点する。自分が削れば、その味方が倒せるようになるなら、削る手を加点する。
- `growth = 0` なら AI-B と完全に同じ(テストで確認)。
- 入っていないもの: 複数人の手の組み立て、2手以上先の読み。
- `mode`(環境変数 `GINKA_AI_GROWTH_MODE`): `yield`(既定。上の 1 と 2)/ `killonly`(1 だけ)/ `growth`(旧版。削りの経験値にも加点する)。

```
GINKA_AI_GROWTH=20 npm run lab:sim -- --config src/engine/data/lab/ginka_patch_v5_challenge.json --ai tools/balance/ai/ai_b_growth.cjs --n 20 --seed 1
```

### 旧版から変えた理由(2026-12-01)

初版(今の `mode = growth`)は、攻撃で得る経験値の期待値すべてに加点していた。検証したところ、育成の強さを上げても、レベルの遅れている味方へのとどめはほとんど増えなかった。削りにも加点するので、遅れている味方が先に動いて敵を削り、進んでいる味方が後からとどめを取る形になるため。

現行の設定(LAB v5-B + 武器威力の統合 + 固有スキルの変更)での比較(各 1,000 試行、育成の強さ 20):

| AI | とどめのうち、遅れている味方が取った割合 | 最終レベルの最大 − 最小 | 通し攻略率 |
| --- | --- | --- | --- |
| AI-B | 27.9% | 4.2 | 84.3% |
| 旧版(`growth`) | 30.4% | 3.7 | 85.3% |
| とどめだけ加点(`killonly`) | 32.4% | 3.7 | 81.8% |
| **とどめを譲る(`yield`。既定)** | **40.0%** | **2.7** | **95.9%** |

育成の強さの正解は分からない(人間のプレイ記録が無いため)。強さと結果は比例しないので、必要なら 20 と 40 の両方で確かめる。

## 方針

- **推測で埋めない。** エンジン・設定・AI・シードは、記録と同梱の文書に書かれていることだけを書く。分からない項目は `null` か「不明」にして、理由を書く。
- **名前で同一性を判断しない。** 設定は中身のハッシュ値、AI は実装ファイルのハッシュ値で見分ける(GPT 版の「AI-D」は実験ごとに意味が違う。記録の `preset` は全部 `custom`)。
- 原本・取り込みデータ・再生成データ・参考データを、置き場所と台帳の `source` の両方で分ける。

設計の経緯は、制作者へ提出した「バランス分析基盤の設計・棚卸し報告(第2版)」にあります。
