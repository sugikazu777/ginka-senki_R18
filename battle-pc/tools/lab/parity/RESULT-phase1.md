# LAB 原本との一致検査(2026-11-30、Node.js v24.19.0、並列 12)

## A. 原本の公式テスト(tools/test.js)を共通エンジンの上で実行
- OK 公式テスト — 83 件成功 / 0 件失敗
- OK 成功件数が原本での実行と同じ — 原本 83 件成功 / 0 件失敗

## B. 原本のシミュレータ(tools/sim.js、Fable 版の簡易AI)の出力比較
- OK --config ginka_patch_v3_fable_020.json --stage 1 --n 100 --seed 4
- OK --config ginka_patch_v3_fable_020.json --stage 3 --n 100 --seed 4
- OK --config ginka_patch_v3_fable_020.json --stage 2 --n 100 --seed 4
- OK --config ginka_patch_v3_fable_020.json --stage 5 --n 100 --seed 4
- OK --config ginka_patch_v3_fable_020.json --stage 6 --n 100 --seed 4
- OK --config ginka_patch_v3_fable_020.json --stage 4 --n 100 --seed 4
- OK --config ginka_patch_v5_challenge.json --stage 3 --n 100 --seed 8
- OK --preset ginka_base --n 100 --seed 11
- OK --config ginka_patch_v5_challenge.json --stage 6 --n 100 --seed 8
- OK --preset ginka_patch_v1 --n 100 --seed 12
- OK --preset orig_fable --n 100 --seed 5
- OK --preset ginka_base --set rules.growth=random --set rules.triangle=false --set chars.mina.range=[2,3] --n 100 --seed 21
- OK --config ginka_patch_v5_challenge.json --n 100 --seed 619
- OK --config ginka_patch_v5_challenge.json --n 100 --seed 307
- OK --config ginka_patch_v3_fable_020.json --n 100 --seed 619
- OK --config ginka_patch_v3_fable_020.json --n 100 --seed 307
- 比べた戦闘数: 4138

## C. AI-Claude(tools/sim_claude.js、原本のまま)を共通エンジンの上で動かし、LAB での評価記録と比較
- OK v3_seed307: 15 試行・88 戦闘(勝敗・ターン数・撃破数・探索回数・キャラ別の行動と経験値・引き継ぎ前後の Lv/EXP/能力値/HP)
- OK v3_seed619: 10 試行・58 戦闘(勝敗・ターン数・撃破数・探索回数・キャラ別の行動と経験値・引き継ぎ前後の Lv/EXP/能力値/HP)
- OK v5B_seed307: 15 試行・90 戦闘(勝敗・ターン数・撃破数・探索回数・キャラ別の行動と経験値・引き継ぎ前後の Lv/EXP/能力値/HP)
- OK v5B_seed619: 10 試行・60 戦闘(勝敗・ターン数・撃破数・探索回数・キャラ別の行動と経験値・引き継ぎ前後の Lv/EXP/能力値/HP)
- OK extra_v3_seed20261130: 100 試行・600 戦闘(勝敗・ターン数・撃破数・探索回数・キャラ別の行動と経験値・引き継ぎ前後の Lv/EXP/能力値/HP)
- OK extra_v5B_seed20261130: 100 試行・600 戦闘(勝敗・ターン数・撃破数・探索回数・キャラ別の行動と経験値・引き継ぎ前後の Lv/EXP/能力値/HP)

**すべて一致**
所要時間 1123 秒
