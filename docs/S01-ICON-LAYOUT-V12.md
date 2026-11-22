# 共通の百合紋章とアイコン配置 v12

ユーザー指定: 今回生成した百合を共通意匠とし、必要なサイズに拡大縮小して再利用する。

正本: battle-pc/assets/images/collections/tactical-battle/generated-v12/lily-crest.png
内蔵 image_gen による透過PNG。生成指示: 同ディレクトリ prompt.txt。
参照元: codex-clipboard-d2e6b3d8-f7d2-4f54-bb1b-8571a4c36b16.png の名前横の金色の紋章。

UIでは art.css の --lily-emblem と art.ts の iconMarkup(13) を再利用する。リリアの名前横、情報見出し、勝利条件へ適用済み。マップの旗に描き込まれた紋章は今回差し替えていない。

配置変更:
- 16個のアイコンは元PNGのアルファ領域を測定し、CSSの表示窓で図柄の中心と見かけのサイズを統一。元画像は加工しない。
- 左メニュー: 円の中心にアイコン、直下に中央揃えラベル、等間隔。
- コマンド: 固定幅アイコン列と文字列、それぞれ縦中央揃え。
- 顔カード: 職業アイコンの位置と名前の余白を統一。
- 名前横: 百合と名前をflexで縦中央・左揃え。共通素材をサイズ指定で再利用。

変更コード: battle-pc/src/s01/art.ts, art.css, main.ts。
確認: TypeScript/Viteビルド成功。tests/s01-icon-layout-browser.mjs にて1672×941と1280×720の中心座標、ラベルの画面内配置、コマンド列位置、共通百合の参照、ブラウザー例外なしを確認。
画面: battle-pc/evidence/s01-generated-v12/ui-1672.png, ui-1280.png。
