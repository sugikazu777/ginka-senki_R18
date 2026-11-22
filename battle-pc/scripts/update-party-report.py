from pathlib import Path
import json
root=Path('assets/video/characters/party/battle/walk');out=Path('evidence/s01-party-walk-v1/report.md')
rows=[]
for a,n in [('fiona','フィオナ'),('mina','ミーナ'),('serena','セレナ'),('elis','エリス'),('celia','セリア')]:
 complete=sum((root/a/d/'processing.json').exists() for d in ['up','down','left','right'])
 tested=Path(f'evidence/s01-party-walk-v1/{a}/browser-summary.json').exists()
 rows.append(f'| {n} | {complete}/4 | '+('確認済み' if tested else '準備中')+' |')
text='''# 仲間5人のR2V歩行比較

## 範囲
フィオナ・ミーナ・セレナ・エリス・セリア各4方向。リリアの採用済みR2V方式を再利用。
既存の左右別アトラス（3072×1536 RGBA、1セル768×512）の4フレームを方向ごとに参照。左右反転は使用しない。

| キャラ | 透過・ループ化 | ブラウザ比較 |
|---|---:|---|
'''+ '\n'.join(rows)+'''

## 生成と加工
- h3_r2v / mode A / aspect 3:2 / 各15秒24fps。入力は元の歩行4フレームの静止画。
- `assets/video/characters/party/battle/walk/{character}/{direction}` に元フレーム、プリビズ、prompt.txt、request.json、job.json、原本0.mp4を保存。
- ミーナ・エリスは緑衣装を保護するためマゼンタ背景を指定。他は緑背景。
- 生成側が背景を暗色へ変更する場合もあるため、背景色を追跡して透過。輪郭の残りや内部の穴を目視確認。
- 固定の等比縮尺、足元アンカー(384,460)。歩行の往復再生はせず、一周期を選んでループ化。
- ゲーム素材は768×512 VP9アルファWebM、音声なし。生成原本とは別保存。

## ゲーム内での確認
比較ページのリンクは `debug=1&video-poc=1&party-video=1&walk-unit=...`。
比較専用URLでは対象キャラをリリアの開始位置に置き、同一キャラの従来方式と動画方式を同じ経路で比較する。各方向は周囲の空きマスに応じて1〜2セル。通常の初期配置・増援ルールは変更しない。
通常ステージで試す場合は `party-video=1`。新5人の通常設定は従来駒絵を維持し、リリアの採用済み動画は有効のまま。
移動時間・移動範囲・取消・HP・AI・ターン処理は既存のまま。動画未準備・失敗時は即座に従来駒絵へ戻る。
選択時に先読みし、最大2キャラクター分の動画だけを保持する。

## 検証記録
各キャラの `browser-summary.json` と `*-check.json` に4方向、到着後停止、従来方式、読込失敗時、戦闘状態不変の記録。
`alpha-check.json` にChromiumで実際にデコードしたアルファ情報。
比較動画は実際のステージのブラウザ収録。フレーム単位の同期ではない。

## 残る確認
生成中のキャラの透過処理・目視・ブラウザ確認を継続中。
AI特有の細部の揺らぎやループ境界の微小なずれはレビュー対象。
この段階では5人の新素材は比較用で、採用確定とはしていない。
'''
if all(Path(f'evidence/s01-party-walk-v1/{a}/comparison.mp4').exists() for a in ['fiona','mina','serena','elis','celia']):
 text=text.replace('生成中のキャラの透過処理・目視・ブラウザ確認を継続中。','全5人の4方向を生成し、透過版とゲーム内比較動画を作成。目視確認の記録は visual-review.json、操作検証は各キャラの browser-summary.json を参照。')
text+='\n## 不採用と再生成\nセレナRIGHT・セリアDOWN/LEFTの第1候補は複数人物・残像が生成され、セレナRIGHTはChromiumの透過外周チェックでも失敗したため除外。`assets/video/characters/party/battle/walk/serena/right/attempt-1` と `celia/down/attempt-1`・`celia/left/attempt-1` に記録を保存。再生成では元の4フレームのうち1枚に参照を絞り、人物の重複を禁止する指示を追加。\n\n## 元素材の追跡\n`assets/video/characters/party/battle/walk/source-audit.json` に元PNG、透過WebP、実表示アトラスの寸法・SHA256・使用フレーム・足元アンカーを記録。原本は変更していない。\n'
out.write_text(text,encoding='utf8')
