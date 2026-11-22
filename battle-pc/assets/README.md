# ゲーム素材の案内

素材は種類から探し、人物・場所・カットを絞り込む。原画との照合には[正式設定画](../../references/characters/)、制作経緯には[素材台帳](manifest.json)を使う。

## 用途から探す

| 直したいもの | 格納先・使い分け |
| --- | --- |
| 人物の全身・演技差分 | [images/characters](images/characters/) → 人物ID → `standing`（会話・全身）または `actions`（仕草・動作用シート）。 |
| 森の小獣・ルル・野狼 | [images/creatures](images/creatures/)。親子は `forest-animals/forest-animal-parent.webp` と `forest-animal-young.webp`。 |
| 舞台・小物・専用CG | [背景](images/backgrounds/)は場所別、[小物](images/props/)は食卓・野外などの用途別、[イベントCG](images/event-cg/)は話数と場面別。 |
| 第一章完結編「銀の小鹿亭」と六人の魔狼戦 | [会話の立ち絵・背景](images/collections/chapter-finale/)、[宿の食卓・人物差分](images/collections/inn-dining/)、[空間演出の画像セット](images/collections/silver-fawn-inn/)、[戦闘駒・地形・HUD](images/collections/tactical-battle/)。 |
| 台詞・音楽・効果音 | [第1話・第2話の台詞](audio/dialogue/)、[音楽](audio/music/)、[効果音](audio/sfx/)。夕食の掛け合いは [音声セット](audio/voices/dinner-six-v1/)、他のエージェントへの声の引き継ぎは [muse-handoff](audio/voices/muse-handoff/)。 |
| 歩行・イベント映像 | [人物の歩行](video/characters/)と[場面の映像](video/events/)。本編で使うテイクは下表から確認する。 |
| 比較用の静止画・生成工程 | [比較画像](review/)、[制作データ](production/)。連番・マスク・元動画をひと組で処理する制作セットは、素材と処理に必要な付属ファイルを同じセットに置く。 |

## フォルダ・ファイルの命名規則

1. 新規の本編素材は `images/`、`audio/`、`video/` のいずれかから始める。画像は「何を描いたか」、音声は「台詞・音楽・効果音」、動画は「人物の動作・イベント」の順に分ける。複数話で使う素材の住所に初出話数を含めない。
2. フォルダと新規ファイル名は英小文字・数字・ハイフンを基本にする。人物IDは `lilia`、`fiona`、`mina`、`serena`、`elis`、`celia`。固有の一枚絵は `images/event-cg/ep01/s05/lilia-mina-sunlit-conversation.png` のように、人物と行為が伝わる名前にする。
3. エンジンや生成ツールが組み立てる識別子はその契約を優先する。歩行の `walk_up.webm` と左右別ファイル、台詞の `s05-10` や `ep02-31` は実例。第2話の番号は第三稿の原稿行に対応する。見栄えのために振り直さない。
4. `latest`、`final`、修正箇所だけの名前で採用を表さない。通常版・比較版・代替版の対応は索引と実行コードに記す。向き・姿勢・使用先が異なる場合は `shield-forward` のように用途を明示する。
5. `images/collections/` は既存のアトラス、背景と表情セット、マニフェストなどを一緒に使う単位。セット内の `v2`、`v3` などは制作履歴であり、数字の大きさから採用素材を選ばない。

## 戦闘マップの歩行

方向名は各行とも `up`、`down`、`left`、`right`。リンクは4方向を収めたフォルダを指す。

| 人物 | 通常プレイの歩行動画 | 比較版・代替の選び方 |
| --- | --- | --- |
| リリア | [リリアの歩行](video/characters/lilia/battle/walk/runtime/) の `walk_{方向}.webm` | 人物は親フォルダ名で識別する。 |
| フィオナ | [盾を前にした歩行](video/characters/fiona/battle/walk/shield-forward/) の `walk_{方向}.webm` | 標準は `fiona-guard=2`。旧盾歩行は [guard版](video/characters/fiona/battle/walk/guard-study/runtime/)（`1`）、通常歩行との比較は [party版](video/characters/party/battle/walk/runtime/)（`0`）。盾歩行の該当方向が登録されていないときもparty版を参照する。 |
| ミーナ・セレナ・エリス・セリア | [video/characters/party/battle/walk/runtime](video/characters/party/battle/walk/runtime/) の `walk_{人物ID}_{方向}.webm` | 人物IDは順に `mina`、`serena`、`elis`、`celia`。 |

歩行動画を無効にした場合や再生に失敗した場合は既存の駒絵で描画する。動画の選択は [walkVideo.ts](../src/s01/walkVideo.ts)、駒絵との切り替えは [renderer.ts](../src/s01/renderer.ts) が担当する。

## 第1話のイベント動画

第1話タイトルの「第1話をはじめる」から進んだときの対応。カットを直すときは、先に左列の台詞・場面IDを特定する。同じ動画を複数の台詞で連続再生する箇所がある。

| 場面・カットID | 通常プレイの素材 | 比較時の注意 |
| --- | --- | --- |
| 足跡を調べる → 頭上から声がする（s02-08 → s03-01） | [lilia-inspects-tracks.mp4](video/events/ep01/s02/lilia-inspects-tracks.mp4) | 場面をまたいで同じ動画を使い、第3場では4.75秒から続ける。 |
| 柵から降りるミーナ（s03-05・06） | [mina-fence-landing.mp4](video/events/ep01/s03/mina-fence-landing.mp4) | 旧名は `landing-search-synced-review.mp4`。`previous` の比較で使うのは [mina-fence-to-landing.mp4](video/events/ep01/cinematics/mina-fence-to-landing.mp4)。 |
| 褒められたミーナの返事（s05-10〜12） | [mina-blush-reply.mp4](video/events/ep01/s05/mina-blush-reply.mp4) と [10](audio/dialogue/ep01/s05/s05-10-voice.wav)・[11](audio/dialogue/ep01/s05/s05-11-voice.wav)・[12](audio/dialogue/ep01/s05/s05-12-voice.wav) の音声 | 比較指定の `synced` は [reply-review-synced.mp4](video/events/ep01/cinematics/reply-review-synced.mp4) を選ぶ。 |
| 畑での返答（s05-13・14） | [return-answer-field-high.mp4](video/events/ep01/cinematics/return-answer-field-high.mp4) | 背景修正後は `field` 付き。`previous` は [return-answer-high.mp4](video/events/ep01/cinematics/return-answer-high.mp4)。 |
| 帰り道の会話（s06-01〜04） | [return-road-high.mp4](video/events/ep01/cinematics/return-road-high.mp4) | `standard` の比較では同名の `-standard.mp4` を使う。 |
| ミーナが振り返る（s06-05） | [look-back.mp4](video/events/ep01/cinematics/look-back.mp4) | 前後の会話とは独立したカット。 |
| 帰り道の掛け合い（s06-06〜09） | [return-banter-high.mp4](video/events/ep01/cinematics/return-banter-high.mp4) | 各台詞の開始フレームは下記のタイミング表にある。 |
| 夕暮れの道を歩き去る（walk-home） | [return-home-high.mp4](video/events/ep01/cinematics/return-home-high.mp4) | 旧演出は [homeward.mp4](video/events/ep01/cinematics/homeward.mp4)。 |

動画の割り当てと比較指定は [story.ts](../src/ep01/story.ts)、返答・帰り道・掛け合いの開始フレームと尺は [return-review.json](../src/ep01/return-review.json) を参照。通常再生の採用テイクを変更したときは、対応する表の行も更新する。
