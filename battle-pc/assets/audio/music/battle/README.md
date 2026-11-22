# S01 BGM「銀花、風に立つ」

2026-11-17、ユーザーの最新指示により、全曲再生後に冒頭へ戻す仕様へ変更。

- `ginka-kaze-full.mp3` は提供原曲をそのままコピーしたファイル。0〜177.2秒を使用。
- カットなし・クロスフェードなし。原曲末尾の余韻や静けさもそのまま残す。
- Web AudioのloopStart=0、loopEnd=177.2。初回も2周目以降も冒頭から再生。
- 設定のBGM音量、初回操作での再生開始、中断・合流会話での一時停止／再開は維持。
- 元ファイルと同一のSHA256: `6ce6949c0af5ddbe29ba8b0e79a5f69608b140d24e091e28037a89e892194ca9`。
- 再生成：`python tools/build_s01_bgm.py "C:\Users\kazun\OneDrive\Desktop\銀花、風に立つ.mp3"`。
- `tools/build_s01_bgm_crossfade.py` と旧OGGは以前の170秒クロスフェード版の履歴用。現在のゲームでは使用しない。
- `evidence/s01-bgm/index.html` に全曲と「末尾8秒→冒頭8秒」の試聴を用意。

検証：`tests/s01-bgm-browser.mjs` 成功。原曲MP3のブラウザーデコード177.2秒、ループ位置0秒、中断時の位置保持、合流会話後に同一ソースで再開、実行時例外0。実際のデコード音源をOfflineAudioContextで折り返し再生し、結果を `evidence/s01-bgm/browser-results.json` に保存。原曲の静かな終わり／始まりは削除しない。
