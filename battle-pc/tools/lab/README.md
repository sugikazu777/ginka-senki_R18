# tools/lab — 戦闘エンジンの検証ツール

共通戦闘エンジン(`battle-pc/src/engine/`)を Node.js から直接動かし、SLG LAB v0.2.0 と同じ挙動であることを確かめるための道具です。
**ここにあるものは検証専用で、製品のビルド(`npm run build`)には含まれません。** 味方の自動プレイAIもここに置き、製品の敵AI(`src/engine/core.ts` の `planEnemy`)とは区別します。

経緯と結果は [docs/ENGINE-PHASE1.md](../../../docs/ENGINE-PHASE1.md) にあります。

## 構成

| 場所 | 内容 |
| --- | --- |
| `sim.ts` | 自動対戦シミュレーション。エンジンを直接使い、章別・通しの試行結果(勝率・全員生存率・ターン数・キャラ別の行動回数・EXP・レベルアップ回数・役割)を出す |
| `ai/simple.ts` | Fable 版の簡易AI(LAB `tools/sim.js` の `playerTurn` の移植) |
| `compat/legacy-global.ts` | LAB 互換層。エンジンの上に LAB と同じ形のグローバル `SRPG` を載せ、LAB のツールと味方AIを書き換えずに動かす |
| `compat/hook.ts` | LAB 原本のツールが `js/data.js` などを読み込むところを横取りして、互換層を渡す読み込みフック |
| `browser/` | LAB の画面用に共通エンジンをまとめる(`npm run lab:bundle` → `lab/ginka-slg-lab-v0.3.0/js/engine.bundle.js`)。`lab-engine.ts` が入口。`tests/lab-engine-bundle.test.ts` が、作り直し忘れ・画面が使う関数・LAB の原本との戦闘ログの一致・原本の凍結を確かめる |
| `sync-ext.mjs` | LAB v0.4.0 の追加データ(`lab/ginka-slg-lab-v0.3.0/js/data_ext.js`。第7話〜第15話・追加の敵)から、エンジンが読む `src/engine/data/lab-ext.json` を書き出す。`tests/lab-15-stages.test.ts` が中身の一致を確かめる |
| `parity/harness.ts` | 原本と移植を同じ手順で動かして突き合わせる部品(`tests/engine-lab-parity.test.ts` が使う) |
| `parity/coverage.ts` | 一致検査がどの種類の出来事を何回踏んでいるかを数える |
| `parity/full-check.ts` | 全量の一致検査(下記) |
| `parity/RESULT-phase1.md` | Phase 1 完了時の全量検査の出力 |
| `reference/lab-v0.2.0/` | **SLG LAB v0.2.0 の原本(書き換えない)**。`js/` の戦闘コード4本、`tools/sim.js`・`test.js`・`sim_claude.js`・`ai/ai_claude.js`、評価に使った設定2つ。`SHA256SUMS.txt` で照合する |
| `reference/expected/ai-claude/` | LAB 原本で実施した AI-Claude の評価結果(共通比較 50試行・追加検証 200試行)の `trials.csv` / `chars.csv` / `rosters.csv` |

## 実行

`battle-pc/` で実行します。

```sh
# 単体テスト(CI でも実行。原本との一致検査の短縮版を含む。約40秒)
npm test

# 全量の一致検査(ローカル。並列で約15〜20分)
npm run lab:parity -- --extra --report tools/lab/parity/RESULT-phase1.md
npm run lab:parity -- --quick        # 30秒ほどの確認用

# シミュレーション(試すだけ。結果を残すときは npm run balance:run。docs/BALANCE-WORKFLOW.md)
npm run lab:sim -- --config ../lab/ginka-slg-lab-v0.3.0/configs/ginka_patch_v8.json --ai b --n 100 --seed 11            # AI-B(バランス検証の基準)で通し
npm run lab:sim -- --config ../lab/ginka-slg-lab-v0.3.0/configs/ginka_patch_v8.json --ai b --n 100 --seed 11 --stage all  # 全話を章別で
npm run lab:sim -- --config src/engine/data/lab/ginka_patch_v3_fable_020.json --n 25 --seed 307 --out out/v3
npm run lab:sim -- --config src/engine/data/lab/ginka_patch_v5_challenge.json --ai claude --n 5 --seed 307
npm run lab:sim -- --preset ginka_base --stage 3 --n 100 --seed 4
npm run lab:sim -- --config ../lab/ginka-slg-lab-v0.3.0/configs/ginka_patch_v8.json --ai claude --n 10 --seed 307   # 全15話(LAB v0.4.0)

# 原本のツールを、書き換えずにエンジンの上で動かす
node --import tsx --import ./tools/lab/compat/hook.ts tools/lab/reference/lab-v0.2.0/tools/sim.js --n 20 --seed 1
```

## 全量の一致検査が確かめること

- **A.** 原本の公式テスト `tools/test.js`(83件)が、エンジンの上で全件成功する。
- **B.** 原本のシミュレータ `tools/sim.js` の出力(`summary.json` / `config.json` / `trials.csv` / `chars.csv` と、1試行ぶんの全戦闘ログ)が、原本の戦闘コードとエンジンでバイト単位に一致する。
- **C.** 原本の `tools/sim_claude.js`(AI-Claude)をエンジンの上で動かした結果が、LAB で実施した評価の記録と一致する(思考時間の列だけは比べない)。

## 味方AIの接続(現状)

- `--ai` は名前で選べます: `simple`(Fable 版の簡易AI)/ `b`(AI-B。バランス検証の基準。`reference/lab-v0.2.0-aiB/` の原本)/ `b-growth`(AI-B 育成版)/ `claude`(AI-Claude)。AI-B の結果は LAB の `tools/sim.js --ai B` と同じです(`tests/balance-run.test.ts`)。
- LAB 形式のAI(`module.exports = (S, opts) => ({ id, name, playerTurn(st) })`)は、`sim.ts --ai FILE` でそのまま動きます。AI は互換層の `S.core` を通して盤面を直接進めます。
- 互換層は LAB との一致検査のためのものです。本編固有のルールに対応する合法手 API(エンジンが合法性を判定する形)は Phase 2 以降で追加し、AI はそちらへ移します。
