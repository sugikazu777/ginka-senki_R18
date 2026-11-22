# 朝食演出 v2 — 素材と検証

## 実装

9カットの短縮脚本、NORMAL / DUO、前発言保持、手動送りを初期設定とする操作、オート39秒、全文即時表示、バックログ、スキップ、音切替を実装。背景・人物・前景の視差、寄りカット、表情切替、話者の明暗、セリアの入室、リリアの小さな反応、食器・衣擦れ・足音の合成SEを使用。終了後は `ch01-choice` の本編選択肢へ戻す。朝食にハンスを登場させず、本編第2場の昼過ぎの宿屋前を維持。

## 素材一覧

| 素材 | 区分・用途 |
|---|---|
| `battle-pc/assets/images/backgrounds/silver-fawn-inn/entrance/inn-morning-entrance.png` | 新規生成。v1の扉背景を参照し、朝の暖かな光と閉じた扉へ変更。shot06/08で使用 |
| `battle-pc/assets/images/backgrounds/silver-fawn-inn/cinema/room.png` | 再利用。朝の食堂の後景 |
| `battle-pc/assets/images/backgrounds/silver-fawn-inn/cinema/table.png` | 再利用。透過したパン・スープ・食卓の前景 |
| `battle-pc/assets/images/collections/chapter-finale/portraits-hd/fiona-1.png`, `fiona-2.png` | 再利用。笑顔／照れ |
| `battle-pc/assets/images/collections/chapter-finale/portraits-hd/mina-1.png` | 再利用。笑顔 |
| `battle-pc/assets/images/collections/chapter-finale/portraits-hd/lilia-1.png`, `lilia-3.png` | 再利用。笑顔／驚き |
| `battle-pc/assets/images/collections/chapter-finale/portraits-hd/celia-4.png`, `celia-1.png` | 再利用。真剣／笑顔 |

寸法比を保った表示・拡大・移動は実行時処理。人物画像の描き換えや新しい日常服の生成は行っていない。光・塵・湯気はCSSレイヤー、音楽・SEはWeb Audioによる合成。声・笑い声の録音は未追加。SHA-256とサイズの機械可読一覧は `battle-pc/assets/images/backgrounds/silver-fawn-inn/entrance/manifest.json`。

## 検証

- TypeScript / Viteビルド成功。
- `node tests/ch01-cinema-browser.mjs`：9カット、初期手動停止、冒頭と末尾の無台詞、DUOの左右保持、履歴、人物画像比率、スキップ、再生し直し、本編選択肢から第2場への接続が成功。ブラウザ実行エラーなし。
- `node tests/ch01-cinema-timing-browser.mjs`：オート実測39.225秒。1280×720／2560×1080でUIの画面内配置と人物の縦横比を確認。履歴中の停止、消音、終了処理、動きを減らす設定を確認。
- 1920×910のDUO、セリア入室、最後の全景を目視確認。比較画像は `battle-pc/evidence/ch01-cinema-v2/index.html`。
- 第1場の台詞・地の文993字に対し、試作本文104字（10.5%）。句読点を含み、保持表示の重複は除外。原本の内容とセーブ形式は変更していない。

検証範囲は朝食試作と本編への接続。全章の再プレイや実機のFPS計測はしていない。演出の好み・感情表現の十分さは比較画面と実再生で評価する。追加画像に必要な読み込みが完了してから再生を開始し、連続送り時に古いカットと予約SEを破棄する。

再生成可能な比較ページ・集計：`npx tsx tests/ch01-cinema-report.ts`。
