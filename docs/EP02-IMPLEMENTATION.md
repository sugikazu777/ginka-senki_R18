# 第2話「消えた薬草籠と、嘘のない手」試遊版

第1話クリア後にタイトルの「第2話へ」から続けられる。第2話だけを開始する場合は battle-pc で npm run dev を起動し、表示されたローカルURLの /chapter02.html を開く。進行キーは ginka.ep02.v1。第1話のクリア・成長データを保持する。

## 実装

|場所|内容|
|---|---|
|battle-pc/chapter01.html、chapter02.html、vite.config.ts|第1話からの導線、第2話の開始・再開、配布ビルド|
|battle-pc/src/ep02/script.ts、scene.ts、art.ts|第三稿から全6場面と戦闘イベントの155発話を読み分け、原稿行に演技・入退場・小物・カメラ・音響を対応。設計補足は発話に含めない|
|battle-pc/src/ep02/main.ts、progress.ts、style.css|ADVと戦闘の接続、イベント、分岐と再開、章固有の画面|
|battle-pc/src/ep02/battle.ts と src/s01/main.ts、renderer.ts|防衛戦。10×12セル、窪み（4,10）、森奥・右手からの二頭の侵入、非致死退却|
|battle-pc/src/s01/projection.ts、renderer.ts|第1話と第2話が同じ144×64の菱形投影を使用|
|battle-pc/assets/README.md、battle-pc/assets/manifest.json|個別画像と出自・解像度・透過・ハッシュ・採否記録|
|docs/ep02-draft02/、docs/DESIGN_DECISIONS.md|受領パッケージとユーザー採用済み戦闘条件|
|battle-pc/tests/ep02*、package.json|通常の操作で到達できる戦闘ルート、台本・状態・ブラウザ回帰テスト|

戦闘は第1話の移動・攻撃・手番処理を継承する。第1話・6人の魔狼戦と同じ stage01.html、Battlefield、駒・歩行・攻撃素材、HUD、入力処理を使う。第2話だけの地形・保護マス・小獣を描き、戦場情報から通行可否・高さを表示できる。敵がHP0になった時は森へ退き、早期決着では最後に退き始めた一頭を退却イベントに引き継ぐ。4ターン防衛ではその時点で残った狼を映す。味方の戦闘不能・窪みへの侵入はいずれも敗北。再挑戦で負傷・手当て回数を含む初期配置へ戻る。

エリスを選んで移動し、隣の負傷者のマスを選ぶと「薬草手当て」を確認できる。上下左右に隣接、戦闘中1回、最大8HPを回復。リリアは24/32で開始し、リリアへの実行時だけ手当て会話と経路Aを解放する。

## 素材

- 新規の生成素材は森の縁、宿裏の夕景・家具を除いた夕景、採集・手当てで膝をつくエリス、金の角のルル、大小の小獣、灰色の野狼、薬草籠・引きずり跡・枝・芽、机・椅子・茶器・ビスケット。茶器は同じカップを席別に3個配置する。
- 倒木背景は同梱資料01からのWebP。グリッドは実行時に重ねる。座り姿3点は既存の宿屋共通アトラスから抽出。リリア・ミーナの全身立ち絵、エリスの全身素材、戦闘駒、街道、朝夕と戦闘のBGM、森・食器・布・足音などのSEは既存資産を再利用した。
- 全21画像を assets/manifest.json の episode02 に登録。新規絵と素材の最終美術採用は試遊後の判断。音声収録は今回の対象外。

## 確認結果

- npm test で35件通過。戦闘の両勝利・両敗北に各々手当てあり／なしの操作列を用意し、合法移動と行動で到達することを確認した。
- npm run build が通過。Chromeで第1話全6場面・S01勝利・帰路と協力者加入まで既存の ep01-play 回帰が通過した。第1話クリア済みセーブから第2話へ入る導線は別のブラウザテストで確認した。
- 第2話ブラウザ通しは経路A（全狼退却）・経路B（4ターン防衛）、両敗北・再挑戦、再読み込み、履歴・手動・全文・オート・スキップ・消音を確認。第1話のセーブキーに変化なし。
- EP02_URL に開発サーバーを指定し、battle-pc で npm run test:ep02:browser を実行すると画面証跡を再作成できる。既定URLは http://127.0.0.1:4193 。

## 画面証跡

[森の縁](../battle-pc/evidence/ep02/scene01.jpg) / [倒木と小獣](../battle-pc/evidence/ep02/scene03.jpg) / [狼の襲来](../battle-pc/evidence/ep02/scene04.jpg) / [地形・高さ・通行可否](../battle-pc/evidence/ep02/grid.jpg) / [手当てあり](../battle-pc/evidence/ep02/scene05-a.jpg) / [手当てなし](../battle-pc/evidence/ep02/scene05-b.jpg) / [宿屋の裏軒](../battle-pc/evidence/ep02/scene06.jpg) / [1280×720](../battle-pc/evidence/ep02/tea-laptop.jpg) / [844×390](../battle-pc/evidence/ep02/tea-phone.jpg)

[魔狼戦](../battle-pc/evidence/ep02/stage1-battle-ui.jpg) / [第1話](../battle-pc/evidence/ep02/ep01-battle-ui.jpg) / [同じ表示寸法での第2話](../battle-pc/evidence/ep02/ep02-battle-ui.jpg)

## 残る確認点

リリアの負傷は開始HP、左腕に布を巻いた立ち絵、手当ての動作と戦闘後の会話に反映した。棘を抜く指先の専用接写は未制作。倒木の太い根と手前の岩には個別の遮蔽マスクを配置した。葉や細い枝の一本ごとの遮蔽は省略している。端末サイズの確認はデスクトップChromeによるもので、スマートフォン実機のタップ精度・音量は未測定。
