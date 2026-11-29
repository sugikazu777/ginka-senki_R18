# reference — 再現性の検査に使う原本

ここにあるファイルは、共通戦闘エンジンが SLG LAB v0.2.0 と同じ挙動であることを確かめるための**基準**です。**書き換えないでください。**

- `lab-v0.2.0/` … SLG LAB v0.2.0(評価パック同梱の Fable 版)から、戦闘の再現に必要なファイルだけを複製したもの。
  - `js/data.js` `js/config.js` `js/core.js` `js/lab.js` … 戦闘コードの原本
  - `tools/sim.js` `tools/test.js` … 原本のシミュレータと公式テスト
  - `tools/sim_claude.js` `tools/ai/ai_claude.js` … AI-Claude(評価用に凍結した版)とその実行ツール
  - `configs/ginka_patch_v3_fable_020.json` `configs/ginka_patch_v5_challenge.json` … 評価に使った設定(v3・v5-B)
  - `SHA256SUMS.txt` … 上記のハッシュ。`tests/engine-lab-parity.test.ts` が毎回照合する。`js/` と `configs/` の値は評価パックの `SHA256SUMS.txt` と同じ
  - `package.json` … このフォルダだけ CommonJS として読むための指定(原本にはないファイル)
- `expected/ai-claude/` … LAB 原本で実施した AI-Claude の評価結果。`extra_*` は 10 分割で実行した結果を試行番号順につないだもの。

LAB の画面(`ui.js` `labui.js`)、画像、会話文は複製していません。
