# 設定スキーマ(schema 1)

設定は1つの JSON です。ブラウザの「設定 → 設定JSONを出力」で得たファイルを、そのまま CLI(`node tools/sim.js --config ファイル`)やほかの端末の「JSON」タブで使えます。
読み込み時に必ず検証し、問題があれば理由を表示して採用しません(`js/config.js` の `validate`)。足りない `rules` / `exp` の項目は既定値で補います。

```
{
  "schema": 1,              設定スキーマのバージョン。新しすぎる値は拒否
  "preset": "ginka_base",   orig_fable | ginka_base | ginka_patch_v1 | custom
  "basedOn": "ginka_base",  custom の場合、編集元のプリセット名
  "order": ["lilia", ...],  キャラの並び順
  "chars": { ... },         キャラクター
  "rules": { ... },         戦闘ルール
  "exp": { ... },           経験値
  "stages": [ ...6個 ],     章ごとの配置・条件(地形と背景は原版固定)。v0.4.0: 追加の話を含めて15個まで
  "bosses": { ... },        ボスの能力値
  "enemyClasses": { ... }   敵兵種の能力値
}
```

## chars(キャラクター)

能力値の並びは常に `[HP, 攻撃, 技, 速さ, 防御, 魔防]`(原版の6能力値。攻撃は物理・魔法共通)。

| 項目 | 画面 | 内容 |
| --- | --- | --- |
| `name` `cls` | – | 表示名・クラス名 |
| `asset` | – | 画像ファイル名(`assets/portraits/<asset>.webp` `assets/units/<asset>.webp`) |
| `origId` | – | 対応する原版キャラのID(素材とデータの出どころ) |
| `lord` | – | 主人公(1人だけ。`joinStage` は 1) |
| `armor` | – | 重装(山に入れない) |
| `zoc` | – | `rules.fionaZoc` が ON の時にZOCを持つキャラ。省略時は盾役だけ true |
| `joinStage` | – | 加入する話(1〜6) |
| `joinLv` `joinExp` | – | 加入時のレベルと経験値(0〜99) |
| `baseLv` | – | `base` が「どのレベル時点の値か」を示す基準レベル(`baseLv ≦ joinLv`) |
| `base` | ○ | 基準レベル時点の能力値 |
| `grow` | – | 成長率(%) |
| `mov` | ○ | 移動力 |
| `range` | ○ | 能動攻撃の射程 `[最小, 最大]`(杖は回復の届く距離) |
| `counter` | ○ | 反撃できる射程 `[最小, 最大]`。能動射程とは独立 |
| `weapons` | 威力のみ○ | 3段階ぶんの武器 `{name, type, mt(威力), hit, crit, magic}`。`range` / `counter` を書くとその段階だけ個別指定(画面で射程を変えると個別指定は消えます) |
| `passive` | – | 固有パッシブ `{id, name, ...}`(下表) |

味方の武器はキャラごとに設定へ埋め込んでいるため、変更しても敵の武器(`js/data.js` の `WEAPONS`)には影響しません。

| passive.id | パラメータ | 効果 |
| --- | --- | --- |
| `banner` | `range` `value` | 主人公の周囲 range マスの味方の命中・回避 +value |
| `shield` | `chance` `reduce` | chance% の確率で受けるダメージを reduce% 軽減 |
| `prayer` | `heal` | 自軍ターン開始時、隣接する味方を heal 回復 |
| `snipe` | `value` | 自分から攻撃した時、命中 +value |
| `crit` | `value` | 必殺率 +value |
| `focus` | `value` | 自分から攻撃した時、ダメージ +value |

## rules(戦闘ルール)— すべて設定画面から変更可

| 項目 | 値 | 既定(原版) |
| --- | --- | --- |
| `doubleMode` | `both` 能動・反撃双方 / `active` 能動のみ / `none` なし | both |
| `doubleSpd` | 追撃に必要な速さの差 | 4 |
| `playerDouble` `enemyDouble` | 味方・敵それぞれの追撃 | true |
| `playerSureHit` | 味方必中 | false |
| `playerEvade` | 味方回避(false で敵の攻撃が必中) | true |
| `playerCrit` `enemyCrit` | 味方・敵の必殺 | true |
| `critMult` | 必殺倍率 | 3 |
| `critOrder` | `after` (攻撃−防御)×倍率 / `before` 攻撃×倍率−防御 | after |
| `triangle` | 三すくみ(剣>斧>槍>剣。威力±1・命中±15) | true |
| `growth` | `random` 原版ランダム / `fixed` 固定 | random |
| `autoWeapon` | 第3話・第5話で武器が1段階上がる。false なら1段階目のまま | true |
| `healPassive` `shieldPassive` | `prayer` / `shield` を有効にするか | true |
| `lose` | `lord` 主人公離脱 / `all` 味方全員戦闘不能 | lord |
| `potionCount` | 話ごとの傷薬所持数(1人あたり)6個 | 3×6 |
| `potionHeal` | 傷薬の回復量 | 12 |
| `story` | `orig` 原版の会話を再生 / `none` 再生しない | orig(ginka 系は none) |
| `fionaZoc` | フィオナの常時ZOC(v0.2.0) | false(ginka 系は true) |
| `selfHeal` | エリスの自己回復(v0.2.0) | false(ginka 系は true) |

### fionaZoc(フィオナの常時ZOC)

- フィオナの上下左右4マスがZOCになります(壁など進入できないマスは除く)。画面では薄い紫のマスで表示します。
- 敵はZOCマスへ進入できますが、進入した時点で移動終了です(その先へは進めません)。移動終了後の攻撃はできます。
- ZOCマスから移動を始める敵は離脱できます。ただし、離脱先が別のZOCマスならそこで移動終了です。
- ほかの敵がすでにいるZOCマスは「止まれないので入れない」扱いになり、その敵を追い越して奥へ進むことはできません。
- フィオナが戦闘不能になるとZOCは消えます。フィオナが動けばZOCも一緒に動きます(常にその時点の位置で判定)。
- 味方の移動には影響しません。
- 判定は `core.js` の `zocTiles` / `reachable` の1か所だけで、手動プレイの移動範囲・敵の移動範囲と攻撃範囲の表示(危険範囲)・敵AI・自動シミュレーションが同じ関数を通ります。戦闘予測の計算式そのものは変わりません。
- ZOCの持ち主は `chars.<id>.zoc: true` のキャラです。省略時は盾役(`origId` が `brigitte` のキャラ=銀花戦記の `fiona`、`orig_fable` ではブリギッテ)だけが持ちます。回復役の原版フィオナ(銀花戦記の `eris`)ではありません。

### selfHeal(エリスの自己回復)

- 杖を持つキャラ(エリス)は、HPが減っていれば自分自身を回復対象に選べます(射程に関係なく選択可)。
- 回復量(`攻撃 + 10 + 杖の威力`、最大HPまで)、経験値(`exp.heal`)、行動の消費は、味方を回復する時と同じです。
- ログには `heal` の `unit` と `tgt` が同じIDで残り、集計の `heals` `healAmount` に含まれます。
- 対象の判定は `core.js` の `healTargets` で、手動プレイと自動シミュレーションで共通です(敵は杖を使いません)。

### v0.3.0 で増えた項目

| 項目 | 値 | 既定 |
| --- | --- | --- |
| `rules.weaponMight` | `equip` 武器の威力を使う / `milestone` 使わず、話の節目で攻撃力に加算 | equip |
| `chars.<id>.powBonus` | 節目の加算。3個の整数 [第1〜2話, 第3〜4話, 第5〜6話]。`milestone` の時だけ使う | 無ければ 0 |
| `enemyClasses.<id>.powBonus` | 敵の兵種の加算。2個の整数 [第1〜2話, 第3話から] | 無ければ 0 |
| `passive.id` | `snipeCrit`(自分から攻撃した時、必殺 +value)/ `evade`(敵から攻撃された時、敵の命中 −value)を追加 | — |

計算と経緯は [V030.md](V030.md)。`weaponMight` の無い設定JSON(v0.2.0 までのもの)は `equip` として読み込み、結果は変わりません。

### v0.3.1 で増えた項目

| 項目 | 値 | 既定 |
| --- | --- | --- |
| `chars.<id>.levelStats` | レベル別の能力値。`{ "Lv": [HP, 攻撃, 技, 速さ, 防御, 魔防] }`。書いたレベルだけ、固定成長の式の代わりにこの値を使う。レベルは `baseLv` より上 | 無ければ式どおり |

詳しくは [V030.md](V030.md) の「v0.3.1」。

### 旧JSONとの互換

`fionaZoc` `selfHeal` が無い設定JSON(v0.1.0 で出力したもの)は、どちらも false として読み込みます。schema は 1 のままです。
ブラウザに保存されている設定が未編集のプリセット(`ginka_base` など)の場合は、名前だけを見て現行アプリのプリセット定義を使うため、アプリ更新後は自動的に新しい既定(ginka 系は両方 true)になります。編集済み(`custom`)の設定は保存内容どおりで、無い項目は false です。

戦闘予測・実戦・敵AI・自動シミュレーションは、すべて同じ `core.js` の `forecast` を通ります。
味方必中にすると、味方の攻撃に対する三すくみの命中補正・`snipe`・`banner` の命中分・敵の地形回避は意味を持たなくなります(代わりの効果は入れていません)。
`lose: all` で主人公が離脱した場合、「制圧」はほかの味方でも行えます。

## exp(経験値)— JSON で変更

```
撃破時   clamp(killBase + (敵Lv − 自Lv) × killLvCoef, killMin, killMax) + ボスなら bossBonus
命中時   clamp(hitBase  + (敵Lv − 自Lv) × hitLvCoef,  hitMin,  hitMax)
空振り   miss
杖で回復 heal
上の値 × (自分から攻撃した戦闘なら activeRate、反撃での獲得なら counterRate) ÷ 100 を四捨五入
```

既定値(原版): `killBase 40, killLvCoef 5, killMin 12, killMax 80, bossBonus 30, hitBase 12, hitLvCoef 2, hitMin 4, hitMax 30, miss 1, heal 22, activeRate 100, counterRate 100, maxLv 20`。
レベル差補正をなくすには `killLvCoef` と `hitLvCoef` を 0 にします。100 たまるごとにレベルアップします。

## 成長方式

- **random(原版)**: レベルアップごとに、各能力値が成長率%の確率で +1。どれも上がらなければ HP+1。
- **fixed(固定)**: レベル L での累積上昇量を `floor(成長率 × (L − baseLv) ÷ 100)`(小数切り捨て)とし、レベルアップ時は L と L−1 の差だけ上がります。保証上昇はありません。

`chars.<id>.levelStats` にそのレベルの値があれば、式の代わりにその値を使います(v0.3.1)。レベルアップの上昇量は、前後のレベルの値の差です。加入時の能力値も同じ値を使います。

`base` は `baseLv` 時点の値です。加入時レベルが基準レベルより高いキャラは、加入時に `base + floor(成長率 × (joinLv − baseLv) ÷ 100)` を **1回だけ** 計算します(成長方式に関係なく同じ式)。そのため固定成長では「Lv L の能力値 = base + floor(成長率 × (L − baseLv) ÷ 100)」が常に成り立ち、加入時の加算とレベルアップの加算が重なることはありません(`tools/test.js` で確認)。

## stages(6個。v0.4.0 から、追加の話を含めて7〜15個も可)

地形・背景・タイトル・会話は原版固定で、次の項目だけを設定します。

v0.4.0: 7個以上にすると、第7話以降は `js/data_ext.js` の地形・題名・背景を使い、追加の敵兵種・ボス・武器(下記)が使えるようになります。`rules.potionCount` は話の数と同じ個数にします。6個の設定では追加のデータは使われず、従来と同じ結果になります。

| 項目 | 内容 |
| --- | --- |
| `objective` | `rout` 敵全滅 / `boss` 敵将撃破 / `survive` 防衛(`turns` 必須。敵将撃破でも勝利)/ `seize` 主人公が玉座のマスで「制圧」(原版配置では玉座にボスがいるので、先に倒す必要がある)|
| `players` | `{キャラID: [x, y]}` 初期位置 |
| `enemies` | `[兵種またはボスID, Lv, x, y, AI]` の配列。AI は `c` 突撃 / `g` 待ち伏せ(射程に入るか攻撃されると動く)/ `b` 不動 |
| `reinforce` | `[{turn, units:[...]}]` そのターンの開始時に出現する増援 |
| `stdLv` | 章別テストでの既存メンバーの基準レベル |
| `testRoster` | 章別テストの個別上書き(任意)。例 `[{"id":"mina","lv":6,"spd":12}]` |

座標は左上が (0,0)、マップは 16×11。進入できない地形やユニットの重なりは検証で拒否します。

章別テストの標準ロスター: その話までに加入しているキャラについて、その話で加入する者は `joinLv`、それ以前からいる者は `max(joinLv, stdLv)` とし、能力値は上の固定式で計算します。

## bosses / enemyClasses

- `bosses.<id>`: `{lv, stats[6], mov, weapon}`(名前・台詞は原版固定)
- `enemyClasses.<id>`: `{base[6], grow[6], mov, weapons[2]}`。能力値 = `round(base + grow × (Lv − 1))`。武器は第3話以降が2つ目

武器IDは `js/data.js` の `WEAPONS` のものを使います。

v0.4.0: 7話以上の設定では、`js/data_ext.js` の兵種(`cavalry` 騎兵・`sniper` 狙撃兵・`berserker` 狂戦士・`sorcerer` 呪術師・`knight` 黒鉄騎士・`wolf` 魔狼)、ボス(`greta`・`odile`・`margit`・`sieglinde`・`elvira`)、武器(`fang` 牙)も使えます。

## 保存先(localStorage)

| キー | 内容 |
| --- | --- |
| `ginka_slg_lab_config_v1` | 現在の設定 |
| `ginka_slg_lab_save_v1` | 通しプレイのセーブ |
| `ginka_slg_lab_reviews_v1` | レビュー用データ(直近12戦闘) |

## レビュー用データ

結果画面・メニュー・設定画面から出力できます(ファイル保存 / 共有 / コピー)。1戦闘ぶんの内容:

`kind, appVersion, schema, preset, basedOn, mode, stage, stageTitle, objective, seed, result, turns, startRoster, endRoster, enemies, summary, logLegend, log, config`

`summary.perChar.<id>` の指標: `opportunities`(行動機会=生存して迎えた自軍ターン数)、`activeAttacks`(能動攻撃回数)、`counterAttacks`(反撃回数)、`followUps`(追撃回数)、`attackRate`(攻撃参加率%=能動攻撃÷行動機会)、`hits` `misses` `crits` `evaded`、`dmgDealt` `dmgTaken`、`kills` `killShare`、`exp` `expShare`、`levelUps` `lvStart` `lvEnd` `statGain`、`heals` `healAmount` `passiveHealAmount`、`potions`、`moveOnly`(移動のみ)、`fullWait`(完全待機)、`defeated`(戦闘不能)。出撃していないキャラは含みません。
