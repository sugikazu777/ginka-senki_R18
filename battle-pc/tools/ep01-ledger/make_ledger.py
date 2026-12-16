"""第1話リリアルート v2 の「台本兼素材管理台帳」を作る。

  python -X utf8 tools/ep01-ledger/make_ledger.py [--library <素材フォルダ>] [--copy]

出力(docs/ep01-lilia-v2/ledger/):
  script.tsv   台本(通し番号つき。Google スプレッドシートへ貼る)
  assets.tsv   素材一覧(新しいファイル名、元のファイル、使う行)
--copy を付けると、使った素材を <素材フォルダ>/新第1話/ へ新しい名前で複製する。
元の高画質版(png/wav/mp3)が素材フォルダにあればそれを、無ければゲームに入っている版を複製する。

名前の付け方: エピソード番号_台本の行番号_素材ID_素材生成エージェント名_日付-連番
  例) EP01_051_ST-07_GPT_20261205-3.png
台本の行と素材は「エピソード番号_台本の行番号_素材ID」(例 EP01_051_ST-07)で結ぶ。
行番号は、その素材を最初に使う行(戦闘前→戦闘中→戦闘後→手入れ室の通し番号)。
"""
import argparse, csv, json, os, re, shutil, subprocess, sys

ROOT = os.path.normpath(os.path.join(os.path.dirname(__file__), '..', '..'))
EP = 'EP01'
SRC = os.path.join(ROOT, 'src', 'ep01')
EVENTS = os.path.join(ROOT, 'assets', 'events')
BATTLE_ART = os.path.join(ROOT, 'assets', 'images', 'collections', 'tactical-battle', 'v2')
OUT = os.path.join(ROOT, 'docs', 'ep01-lilia-v2', 'ledger')
SKIP_LIBRARY = ('濃厚', '第2話', '新第1話')

# ---- ゲーム側の割り当て(src/ep01/*.ts と同じ内容) ----
SCENES = [
    dict(id='pre', name='戦闘前・街道', file='pre-road.json', dir='ep01-pre-road', swapped={}, provisional={}),
    dict(id='battle', name='戦闘中(東の街道)', file='battle-events.json'),
    dict(id='post', name='戦闘後・帰宿', file='post-road.json', dir='ep01-post-road', swapped={},
         provisional={**{str(n): 'BG-02-No71_GPT_20261208-1.webp' for n in range(53, 61)}, '20': 'ST-09-No67_GPT_20261208-1.webp'}),
    dict(id='room', name='装備手入れ室(翌朝)', file='lilia-light.json', dir='ep01-lilia-light',
         swapped={'11': 'ST-01_EX-02-No13_GPT_20261208-3.webp'},
         provisional={'B9': 'ST-03_EX-13-No66_GPT_20261208-3.webp', 'B10': 'ST-03_EX-13-No66_GPT_20261208-3.webp'}),
]
MUSIC = {  # 場面の頭で鳴らす曲 (場面, v2の行) -> (フォルダ, ファイル)
    ('pre', '1'): ('ep01-pre-road', 'BGM-01_Claude_20261204-1.mp3'),
    ('pre', '16'): ('ep01-pre-road', 'BGM-04_Claude_20261204-1.mp3'),
    ('pre', '31'): ('ep01-pre-road', 'BGM-10_Claude_20261204-1.mp3'),
    ('post', '1'): ('ep01-post-road', 'BGM-03_Claude_20261205-1.mp3'),
    ('post', '21'): ('ep01-post-road', 'BGM-03_Claude_20261205-1.mp3'),
    ('post', '34'): ('ep01-post-road', 'BGM-03_Claude_20261205-1.mp3'),
    ('post', '47'): ('ep01-post-road', 'BGM-06_Claude_20261205-1.mp3'),
    ('post', '53'): ('ep01-post-road', 'BGM-06_Claude_20261205-1.mp3'),
    ('room', '1'): ('ep01-post-road', 'BGM-03_Claude_20261205-1.mp3'),
}
AMBIENCE = {  # 場面の頭で鳴らす環境音。None は「止める」
    ('pre', '1'): ('ep01-pre-road', 'SE-21_Claude_20261210-1.wav'),
    ('pre', '2'): ('ep01-pre-road', 'SE-22_Claude_20261210-1.wav'),
    ('pre', '12'): ('ep01-pre-road', 'SE-30_Claude_20261210-1.wav'),
    ('pre', '16'): None,
    ('pre', '31'): ('ep01-pre-road', 'SE-43_Claude_20261210-1.wav'),
    ('room', '1'): ('ep01-lilia-light', 'SE-105_Claude_20261210-1.wav'),
}
BATTLE_FACES = {  # 戦闘中の台詞に出す絵
    'ミーナ': ('PT-MINA', 'portrait-mina.webp', 'ポートレート', '不明'),
    'リリア': ('PT-LILIA', 'portrait-lilia.webp', 'ポートレート', '不明'),
    '従者': ('WAGON-UNIT', 'prop-cart.webp', '戦闘ユニット', 'GPT'),
}
NEW_ASSETS = {
    'NEW-01': '食堂の棚の菓子缶（小物の寄り。蓋の隙間から蜂蜜ケーキの包みがのぞく）',
    'NEW-02': '左肩の革紐が切れ、肩当てが落ちる瞬間（夕暮れの街道）',
    'NEW-03': '背を向けたまま、肩越しに布を差し出す青年（顔は見せない構図）',
    'NEW-04': '切れた革紐を仮留めするミーナの手元（リリアの肩当て越し）',
    'NEW-05': '狼の爪痕が残る荷台の側板（荷馬車が大破した時だけ使う）',
    'NEW-06': '焦げた付け合わせの皿（黒い芋が並ぶ。食堂の卓上）',
    'NEW-07': 'ランプの下の帳簿と羽根ペン（夜の食堂の隅）',
    'NEW-08': '蓋の開いた菓子缶と、半分残った蜂蜜ケーキ（ランプの光）',
    'NEW-09': '布包みの蜂蜜菓子／それを二つに割るリリアの手（手入れ室の朝の光）',
}
WHEN = {
    'liliaWounded': 'リリアのHPが一度でも半分を切った',
    '!liliaWounded': 'リリアのHPが一度も半分を切らなかった',
    'wagonLost': '荷馬車が大破した',
    '!wagonLost': '荷馬車が無事',
    'liliaPotion || suppliedBy==lilia': 'リリアが傷薬を使った、または荷馬車の補給を受けた',
    '!(liliaPotion || suppliedBy==lilia)': 'リリアが傷薬も補給も使わなかった',
    'choice==A': '選択肢A（報告する）を選んだ',
    'choice==B': '選択肢B（手当てをして待つ）を選んだ',
}
KIND = {'.webp': '画像', '.png': '画像', '.jpg': '画像', '.mp3': 'BGM', '.wav': None}
FOLDER = {'画像': '画像', 'ポートレート': '画像', '戦闘ユニット': '画像', 'BGM': 'BGM', '効果音': '効果音', 'セリフ音声': 'セリフ'}


def parse(file):
    """今のファイル名 -> (素材ID, エージェント, 日付-連番)"""
    stem = os.path.splitext(file)[0]
    m = re.match(r'^(?P<head>.+?)_(?P<agent>GPT|Claude|MUSE)_(?P<date>\d{8}-\d+)', stem)
    if not m:
        raise ValueError(file)
    head = re.sub(r'[-_]No\d+.*$', '', m['head'])
    if re.match(r'^(MV|CG|VO)_', head):
        head = head.replace('_', '-')
    return head.replace('_', '+'), m['agent'], m['date']


def first_commit_date(path):
    out = subprocess.run(['git', 'log', '--follow', '--diff-filter=A', '--format=%ad', '--date=format:%Y%m%d', '--', path],
                         cwd=ROOT, capture_output=True, text=True).stdout.split()
    return out[-1] if out else '00000000'


def library_index(library):
    index = {}
    if not library:
        return index
    for base, dirs, files in os.walk(library):
        dirs[:] = [d for d in dirs if not any(s in d for s in SKIP_LIBRARY)]
        for f in files:
            stem, ext = os.path.splitext(f)
            if ext.lower() in ('.png', '.jpg', '.wav', '.mp3', '.webp'):
                # 採用フォルダを優先し、ボツは後回し
                rank = 1 if 'ボツ' in base or 'bak' in base else 0
                if stem not in index or rank < index[stem][0]:
                    index[stem] = (rank, os.path.join(base, f))
    return {k: v[1] for k, v in index.items()}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--library')
    ap.add_argument('--copy', action='store_true')
    args = ap.parse_args()
    lib = library_index(args.library)

    rows, assets, order = [], {}, []

    def use(kind, asset_id, agent, date, src, no, old):
        """素材を登録して、台本と結ぶ名前(キー)を返す"""
        ident = (kind, src)
        if ident not in assets:
            original = lib.get(os.path.splitext(os.path.basename(old))[0])
            ext = os.path.splitext(original or src)[1].lower()
            key = f'{EP}_{no:03d}_{asset_id}'
            assert key not in [a['key'] for a in assets.values()], key
            assets[ident] = dict(key=key, file=f'{key}_{agent}_{date}{ext}', kind=kind, id=asset_id, agent=agent, date=date,
                                 first=no, used=[], state='採用', old=old, game=os.path.relpath(src, ROOT).replace(os.sep, '/'),
                                 original=original, src=original or src, note='')
            order.append(ident)
        a = assets[ident]
        if no not in a['used']:
            a['used'].append(no)
        return a

    def event(dir_, file, kind, no):
        path = os.path.join(EVENTS, dir_, file)
        stem = os.path.splitext(file)[0]
        if re.match(r'^No\d+_', stem):
            # 素材フォルダでは頭に名前が付いている(ミーナ_No46_… など)。その名前を素材IDにする
            full = next((k for k in lib if k.endswith('_' + stem)), None)
            if full:
                _, agent, date = parse(file.replace('No', 'X_No', 1))
                return use(kind, full[:-len(stem) - 1], agent, date, path, no, full + os.path.splitext(file)[1])
        try:
            asset_id, agent, date = parse(file)
        except ValueError:
            # 素材IDの付いていない古いファイル。名前をそのままIDにし、日付は最初にコミットした日
            asset_id, agent = os.path.splitext(file)[0].upper(), '不明'
            date = first_commit_date(os.path.relpath(path, ROOT)) + '-1'
        return use(kind, asset_id, agent, date, path, no, file)

    no = 0
    new_first = {}
    for scene in SCENES:
        data = json.load(open(os.path.join(SRC, scene['file']), encoding='utf-8'))
        if scene['id'] == 'battle':
            rows.append(dict(no='-', scene=scene['name'], v2='', who='メタ情報',
                             text='戦闘マップ上に、台詞を1回ずつ中央へ大きく表示する（操作は止めない）。荷馬車（従者）はマップ(6,1)の民家の脇。HP15・移動0・攻撃なし。隣のマスの味方は1戦闘に1回だけ「補給を受ける」でHP+10。',
                             note='戦闘が終わった時に liliaMinHp / liliaPotion / wagonLost を保存する'))
            for e in data['events']:
                no += 1
                asset_id, file, kind, agent = BATTLE_FACES[e['speaker']]
                path = os.path.join(BATTLE_ART, file)
                a = use(kind, asset_id, agent, first_commit_date(os.path.relpath(path, ROOT)) + '-1', path, no, file)
                rows.append(dict(no=no, scene=scene['name'], v2=e['trigger'], who=e['speaker'], text=e['text'], when=e['triggerDescription'],
                                 show='ポートレート' if kind == 'ポートレート' else '荷馬車の絵', image=a, direction='戦闘マップの中央に、絵と台詞を大きく出す',
                                 note=('フラグ ' + e['setsFlag'] + ' を立てる') if e['setsFlag'] else ''))
            continue

        sid, d = scene['id'], scene['dir']
        meta = {
            'pre': '第1話 戦闘前。朝の食堂から東の街道へ。画像は v1 台本の絵を流用、曲と環境音は場面の頭で切り替える。',
            'post': '第1話 戦闘後。戦闘で立ったフラグで行が切り替わる（表示条件の列）。話者「従者」は、プレイヤーが付けた名前で表示される。',
            'room': '第1話 リリアライト（翌朝の装備手入れ室）。行24の選択肢でA1〜A4かB1〜B12に分かれる。選んだ値は choice として保存。',
        }[sid]
        rows.append(dict(no='-', scene=scene['name'], v2='', who='メタ情報', text=meta))
        prev = None
        with_image = [r for r in data if r.get('image') and r.get('imageDir')]
        for i, r in enumerate(data):
            no += 1
            v2 = str(r['no'])
            row = dict(no=no, scene=scene['name'], v2=v2, note='')
            if r['kind'] == 'title':
                row['who'] = '場タイトル'
            elif r['kind'] == 'choice':
                row['who'] = '選択肢'
            else:
                row['who'] = r.get('speaker') or 'ト書き'
            row['text'] = r['text']
            if r.get('choices'):
                row['text'] = ' ／ '.join(c['id'] + '：' + c['text'] for c in r['choices'])
                row['note'] = '選んだ値をフラグ ' + r['setsFlag'] + ' に保存'
            if r.get('when'):
                row['when'] = WHEN.get(r['when'], r['when']) + '　[' + r['when'] + ']'
            # 画像
            file = scene['swapped'].get(v2) or r.get('image')
            image_dir = r.get('imageDir')
            new = r.get('newAsset')
            if new:
                near = next((x for x in list(reversed(data[:i])) + data[i + 1:] if x.get('image') and x.get('imageDir')), None)
                image_dir, file = near['imageDir'], scene['provisional'].get(v2) or near['image']
                new_first.setdefault(new, no)
            a = event(image_dir, file, '画像', no)
            row['image'] = a
            row['show'] = '静止画（仮）' if new else ('直前の表示を継続' if prev == a['key'] else '静止画')
            prev = a['key']
            if new:
                row['direction'] = f'【新規画像 {new}・未制作】{NEW_ASSETS[new]}。届くまでは左の仮画像に小さく「仮」を出す'
                row['new'] = new
            elif v2 in scene['swapped']:
                row['direction'] = f'v1台本 {r.get("imageRef")} の指定から差し替え（頼まれる前に手が伸びて見えるため、手の写らない同じ構図へ）'
            else:
                row['direction'] = f'v1台本 {r.get("imageRef")} の絵を流用' if r.get('imageRef') else ''
            # 音
            if (sid, v2) in MUSIC:
                row['bgm'] = event(*MUSIC[(sid, v2)], 'BGM', no)
            if (sid, v2) in AMBIENCE:
                amb = AMBIENCE[(sid, v2)]
                if amb:
                    row['se'] = event(*amb, '効果音', no)
                else:
                    row['se_note'] = '環境音を止める'
            if r.get('voice'):
                row['voice'] = event(d, r['voice'], 'セリフ音声', no)
            elif r.get('voiceTodo'):
                row['voice_note'] = '未収録'
            rows.append(row)

    # ---- 出力 ----
    os.makedirs(OUT, exist_ok=True)
    head = ['No', '場面', 'v2台本の行', '種別 / 話者', '本文', '表示条件', '本編表示', '再生素材キー', '再生素材ファイル名', 'この場面の映像・演出',
            'BGMキー', 'BGMファイル名', '効果音キー', '効果音ファイル名', 'セリフ音声キー', 'セリフ音声ファイル名', '備考']
    table = [head]
    for r in rows:
        img, bgm, se, vo = r.get('image'), r.get('bgm'), r.get('se'), r.get('voice')
        new_key = f"{EP}_{new_first[r['new']]:03d}_{r['new']}" if r.get('new') else ''
        note = r.get('note', '')
        if new_key:
            note = (note + '　' if note else '') + '本番の素材キー：' + new_key
        table.append([r['no'], r['scene'], r.get('v2', ''), r['who'], r['text'], r.get('when', ''), r.get('show', ''),
                      img['key'] if img else '', img['file'] if img else '', r.get('direction', ''),
                      bgm['key'] if bgm else '', bgm['file'] if bgm else '',
                      se['key'] if se else r.get('se_note', ''), se['file'] if se else '',
                      vo['key'] if vo else r.get('voice_note', ''), vo['file'] if vo else '', note])
    write(os.path.join(OUT, 'script.tsv'), table)

    ahead = ['素材キー', 'ファイル名', '種別', '素材ID', '生成エージェント', '日付-連番', '初出の行(No)', '使う行(No)', '状態', '格納先', '素材フォルダでの元の名前', 'ゲーム内のファイル', '備考']
    atable = [ahead]
    stand_in = {}
    for r in rows:
        if r.get('new'):
            stand_in.setdefault(r['image']['key'], set()).add(r['new'])
    for ident in order:
        a = assets[ident]
        note = '元の高画質版を格納' if a['original'] else 'ゲームに入っている版を格納（素材フォルダに元ファイルなし）'
        if a['key'] in stand_in:
            note += '　／　' + '・'.join(sorted(stand_in[a['key']])) + ' の仮画像としても使用'
        atable.append([a['key'], a['file'], a['kind'], a['id'], a['agent'], a['date'], a['first'], '、'.join(map(str, a['used'])), a['state'],
                       '新第1話/' + FOLDER[a['kind']], os.path.basename(a['original']) if a['original'] else '', a['game'], note])
    for new, first in sorted(new_first.items()):
        used = [r['no'] for r in rows if r.get('new') == new]
        atable.append([f'{EP}_{first:03d}_{new}', f'{EP}_{first:03d}_{new}_<エージェント>_<日付>-<連番>.png', '画像', new, '', '', first, '、'.join(map(str, used)),
                       '未制作（仮画像で表示中）', '新第1話/画像', '', f'assets/events/<場面>/{new}.webp を置くと仮表示が外れる', NEW_ASSETS[new]])
    write(os.path.join(OUT, 'assets.tsv'), atable)

    total = sum(os.path.getsize(assets[i]['src']) for i in order)
    print(f'台本 {len([r for r in rows if r["no"] != "-"])} 行、素材 {len(order)} 件(うち元の高画質版 {sum(1 for i in order if assets[i]["original"])} 件)、未制作 {len(new_first)} 件、合計 {total / 1e6:.0f} MB')

    if args.copy:
        target = os.path.join(args.library, '新第1話')
        copied = 0
        for ident in order:
            a = assets[ident]
            folder = os.path.join(target, FOLDER[a['kind']])
            os.makedirs(folder, exist_ok=True)
            dst = os.path.join(folder, a['file'])
            if not os.path.exists(dst) or os.path.getsize(dst) != os.path.getsize(a['src']):
                shutil.copyfile(a['src'], dst)
                copied += 1
        for name in ('script.tsv', 'assets.tsv'):
            shutil.copyfile(os.path.join(OUT, name), os.path.join(target, '台帳_' + name))
        print(f'{target} へ {copied} 件を複製(既にあるものは飛ばした)')


def write(path, table):
    with open(path, 'w', encoding='utf-8', newline='') as f:
        csv.writer(f, delimiter='\t', lineterminator='\n').writerows(table)


if __name__ == '__main__':
    main()
