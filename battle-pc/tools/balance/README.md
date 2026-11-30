# tools/balance — バランス分析用データの道具(開発用)

過去の自動プレイ記録(SLG LAB、AI-Claude、GPT 版)と、今後の本編の戦闘API での検証結果を、共通の形式で扱うための道具です。
**ここにあるものは開発専用で、製品のビルド(`npm run build`)には含まれません。分析用のデータは、このリポジトリには入れません。**

データは、リポジトリの外の専用フォルダ `C:\Projects\ginka-balance-data\` に置きます(構成はそのフォルダの `README.md`)。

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

## 方針

- **推測で埋めない。** エンジン・設定・AI・シードは、記録と同梱の文書に書かれていることだけを書く。分からない項目は `null` か「不明」にして、理由を書く。
- **名前で同一性を判断しない。** 設定は中身のハッシュ値、AI は実装ファイルのハッシュ値で見分ける(GPT 版の「AI-D」は実験ごとに意味が違う。記録の `preset` は全部 `custom`)。
- 原本・取り込みデータ・再生成データ・参考データを、置き場所と台帳の `source` の両方で分ける。

設計の経緯は、制作者へ提出した「バランス分析基盤の設計・棚卸し報告(第2版)」にあります。
