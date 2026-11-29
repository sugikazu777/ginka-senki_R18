# tools/battle — 戦闘APIの検証ツール

戦闘API(`battle-pc/src/engine/battle/`)を Node.js から動かして確かめるための道具です。
**ここにあるものは検証専用で、製品のビルド(`npm run build`)には含まれません。** 自動プレイの方針は製品の敵AIではありません。

経緯と結果は [docs/ENGINE-PHASE2.md](../../../docs/ENGINE-PHASE2.md) にあります。

| ファイル | 内容 |
| --- | --- |
| `legacy-oracle.ts` | 旧本編の戦闘コード(`src/s01`・`src/ep01`・`src/ep02`)を比較の基準として動かす。戦闘APIと同じ操作を旧クラスの操作列に直す。敵フェイズは旧画面 `src/s01/main.ts` のループを演出抜きで写したもの。出来事から旧ログの文を組み立てる関数もここにある |
| `autoplay.ts` | 戦闘APIだけを使う自動プレイと、出来事からの集計。方針は「でたらめ」「攻める」「動かない」の3つ(構造確認用の仮のもの) |
| `sim.ts` | 戦闘定義または派生定義を自動プレイして集計する(`npm run battle:sim`) |
| `variants/scale-candidates.json` | 戦闘規模の拡張を検証するための派生定義。**数値は仮のもので、採用案ではない** |
| `gen-legacy-defs.ts` | 旧コードから戦闘定義 JSON を作る(開発用)。生成後の JSON が正本 |
| `mutation-check.ts` | 一致検査が実装の違いを検出できるかの確認(`npm run battle:mutation`) |

## 実行

`battle-pc/` で実行します。

```sh
npm run battle:sim -- --battle s01-six --n 100 --policy aggressive
npm run battle:sim -- --variants tools/battle/variants/scale-candidates.json --variant ep02-reinforce-4 --n 100 --policy hold --json out.json
npm run battle:mutation
```

## 派生定義の書き方

```json
{
  "id": "ep02-reinforce-2", "base": "ep02-hollow", "title": "第2話 初期2体+増援2体",
  "addUnits": [{ "id": "w3", "name": "…", "role": "野狼", "team": "enemy", "x": 4, "y": 0, "hp": 20, "atk": 15, "def": 2, "move": 3, "range": 1, "joinRound": 2 }],
  "patchUnits": { "w1": { "atk": 12 } },
  "removeUnits": [],
  "rules": { "maxEnemiesOnField": 3, "exp": { "hit": 5, "kill": 15 } },
  "holdRounds": 6
}
```

どの項目も省略できます。書いた項目だけが元の定義に重なります。

- `addUnits` / `removeUnits` / `patchUnits`: 敵数、出現ラウンド(`joinRound`)、能力値
- `rules.maxEnemiesOnField`: 盤面に同時にいられる敵の上限
- `rules.exp`: 経験値(`hit`・`kill`・`perLevel`)
- `holdRounds`: 防衛ターン数
