// ゲームデータ定義(キャラ・武器・敵・ステージ・シナリオ)
(function (G) {
  const S = (G.SRPG = G.SRPG || {});

  S.TITLE = 'リリウム・サーガ';
  S.SUBTITLE = '― 白百合の騎士団 ―';
  S.MAP_W = 16;
  S.MAP_H = 11;

  // 地形: cost=移動コスト(99=進入不可) def=防御補正 avo=回避補正 heal=ターン開始時回復割合
  S.TERRAIN = {
    '.': { id: 'plain', name: '平地', cost: 1, def: 0, avo: 0 },
    r: { id: 'road', name: '道', cost: 1, def: 0, avo: 0 },
    F: { id: 'forest', name: '森', cost: 2, def: 1, avo: 20 },
    M: { id: 'mountain', name: '山', cost: 3, def: 2, avo: 30, noArmor: true },
    W: { id: 'water', name: '川', cost: 99, def: 0, avo: 0 },
    B: { id: 'bridge', name: '橋', cost: 1, def: 0, avo: 0 },
    '#': { id: 'wall', name: '壁', cost: 99, def: 0, avo: 0 },
    _: { id: 'floor', name: '床', cost: 1, def: 0, avo: 0 },
    O: { id: 'fort', name: '砦', cost: 1, def: 2, avo: 20, heal: 0.2 },
    H: { id: 'house', name: '民家', cost: 1, def: 1, avo: 10 },
    T: { id: 'throne', name: '玉座', cost: 1, def: 3, avo: 20, heal: 0.1 },
  };

  const w = (name, type, mt, hit, crit, rmin, rmax, magic) => ({ name, type, mt, hit, crit, rmin, rmax, magic: !!magic });
  S.WEAPONS = {
    sword0: w('鉄の剣', 'sword', 5, 90, 0, 1, 1), sword1: w('鋼の剣', 'sword', 8, 85, 0, 1, 1), sword2: w('銀の剣', 'sword', 11, 90, 0, 1, 1),
    holy: w('聖剣リリウム', 'sword', 12, 95, 10, 1, 1),
    lance0: w('鉄の槍', 'lance', 6, 85, 0, 1, 1), lance1: w('鋼の槍', 'lance', 9, 80, 0, 1, 1), lance2: w('銀の槍', 'lance', 12, 85, 0, 1, 1),
    axe0: w('鉄の斧', 'axe', 7, 75, 0, 1, 1), axe1: w('鋼の斧', 'axe', 10, 70, 0, 1, 1),
    bow0: w('鉄の弓', 'bow', 5, 85, 0, 2, 2), bow1: w('鋼の弓', 'bow', 8, 85, 0, 2, 2), bow2: w('銀の弓', 'bow', 11, 90, 5, 2, 2),
    katana0: w('細身の刀', 'sword', 4, 95, 15, 1, 1), katana1: w('業物の刀', 'sword', 7, 95, 20, 1, 1), katana2: w('名刀・紅椿', 'sword', 10, 100, 25, 1, 1),
    fire0: w('フレア', 'magic', 5, 90, 0, 1, 2, true), fire1: w('ブレイズ', 'magic', 8, 90, 0, 1, 2, true), fire2: w('プロミネンス', 'magic', 11, 90, 5, 1, 2, true),
    staff0: w('癒しの杖', 'staff', 0, 100, 0, 1, 1, true), staff1: w('祝福の杖', 'staff', 5, 100, 0, 1, 1, true), staff2: w('聖女の杖', 'staff', 10, 100, 0, 1, 2, true),
    dark0: w('シャドウ', 'magic', 5, 85, 0, 1, 2, true), dark1: w('ダークネス', 'magic', 8, 85, 0, 1, 2, true),
    longbow: w('氷雨の長弓', 'bow', 8, 90, 5, 2, 3),
    hex: w('禁呪ネクロシア', 'magic', 9, 90, 5, 1, 2, true),
    blacklance: w('黒鉄の大槍', 'lance', 12, 85, 0, 1, 1),
    ruin: w('魔剣ルイン', 'sword', 11, 95, 5, 1, 2),
  };
  S.WEAPON_TYPE_NAME = { sword: '剣', lance: '槍', axe: '斧', bow: '弓', magic: '魔法', staff: '杖' }; // v0.3.0: 武器名を出さない時の表示(攻撃の種類)
  S.WEAPON_ICON = { sword: '🗡️', lance: '🔱', axe: '🪓', bow: '🏹', magic: '🔥', staff: '✨' };

  // 味方キャラ: base=[HP,力/魔力,技,速さ,守備,魔防] grow=成長率%
  S.CHARS = {
    liese: { name: 'リーゼ', cls: '白騎士', lv: 1, base: [22, 6, 7, 8, 7, 3], grow: [80, 50, 50, 55, 40, 30], mov: 5, weapons: ['sword0', 'sword1', 'holy'], skill: 'banner', skillName: '白百合の旗', skillDesc: '周囲2マスの味方の命中・回避+10', lord: true },
    brigitte: { name: 'ブリギッテ', cls: 'アーマーナイト', lv: 1, base: [24, 8, 4, 2, 11, 1], grow: [90, 55, 35, 20, 60, 20], mov: 4, weapons: ['lance0', 'lance1', 'lance2'], skill: 'shield', skillName: '大盾', skillDesc: '30%の確率で受けるダメージを半減', armor: true },
    fiona: { name: 'フィオナ', cls: 'シスター', lv: 1, base: [17, 5, 4, 6, 1, 7], grow: [50, 55, 40, 45, 15, 55], mov: 5, weapons: ['staff0', 'staff1', 'staff2'], skill: 'prayer', skillName: '慈愛の祈り', skillDesc: '自軍ターン開始時、隣接する味方のHPを3回復' },
    sylvie: { name: 'シルヴィ', cls: 'アーチャー', lv: 1, base: [19, 6, 8, 7, 4, 2], grow: [65, 50, 60, 50, 25, 25], mov: 5, weapons: ['bow0', 'bow1', 'bow2'], skill: 'snipe', skillName: '狙撃', skillDesc: '自分から攻撃した時、命中+15' },
    tsubaki: { name: 'ツバキ', cls: '剣客', lv: 3, base: [22, 7, 13, 13, 4, 2], grow: [65, 40, 70, 65, 25, 25], mov: 6, weapons: ['katana0', 'katana1', 'katana2'], skill: 'crit', skillName: '見切り', skillDesc: '必殺率+15' },
    noelle: { name: 'ノエル', cls: '魔道士', lv: 5, base: [21, 11, 8, 9, 3, 9], grow: [55, 65, 45, 45, 15, 50], mov: 5, weapons: ['fire0', 'fire1', 'fire2'], skill: 'focus', skillName: '魔力集中', skillDesc: '自分から攻撃した時、ダメージ+3' },
  };
  S.STAT_NAMES = ['HP', '力', '技', '速さ', '守備', '魔防'];
  S.STAT_KEYS = ['maxhp', 'pow', 'skl', 'spd', 'def', 'res'];

  // 敵兵種: base(Lv1) + grow×(Lv-1)
  S.ENEMY_CLASSES = {
    bandit: { name: '山賊', sprite: 'bandit', base: [20, 5, 2, 4, 2, 0], grow: [0.8, 0.5, 0.3, 0.35, 0.25, 0.1], mov: 5, weapons: ['axe0', 'axe1'] },
    soldier: { name: '帝国兵', sprite: 'soldier', base: [19, 4, 4, 4, 4, 1], grow: [0.75, 0.45, 0.4, 0.35, 0.35, 0.15], mov: 5, weapons: ['lance0', 'lance1'] },
    merc: { name: '傭兵', sprite: 'merc', base: [19, 5, 7, 7, 3, 1], grow: [0.75, 0.45, 0.5, 0.5, 0.3, 0.15], mov: 5, weapons: ['sword0', 'sword1'] },
    archer: { name: '弓兵', sprite: 'archer', base: [17, 4, 6, 5, 2, 1], grow: [0.65, 0.45, 0.5, 0.4, 0.25, 0.2], mov: 5, weapons: ['bow0', 'bow1'] },
    mage: { name: '闇魔道士', sprite: 'mage', base: [16, 5, 5, 5, 1, 5], grow: [0.6, 0.5, 0.4, 0.4, 0.15, 0.4], mov: 5, weapons: ['dark0', 'dark1'] },
    armor: { name: '重装兵', sprite: 'armor', base: [23, 6, 3, 1, 9, 1], grow: [0.9, 0.5, 0.3, 0.2, 0.5, 0.15], mov: 4, weapons: ['lance0', 'lance1'], armor: true },
  };

  S.BOSSES = {
    garda: { name: 'ガルダ', cls: '山賊頭', lv: 3, stats: [28, 8, 4, 5, 4, 1], mov: 5, weapon: 'axe0', pre: 'あァ?騎士サマがこんな田舎に何の用だい。その綺麗な鎧、置いていきな!', death: 'ちっ……帝国の話に、乗るんじゃなかった、ね……' },
    vera: { name: 'ヴェラ', cls: '傭兵隊長', lv: 6, stats: [34, 9, 10, 11, 6, 3], mov: 5, weapon: 'sword1', pre: '恨みはないよ。ただ、あんたの首には良い値がついてるんだ。', death: 'はは……割に合わない仕事、だったね……' },
    ceres: { name: 'セレス', cls: '帝国弓将', lv: 9, stats: [36, 11, 14, 12, 6, 6], mov: 5, weapon: 'longbow', pre: '標的確認。……白百合、ここで散りなさい。', death: '計算外……陛下、申し訳……ありません……' },
    morgana: { name: 'モルガナ', cls: '闇の魔女', lv: 11, stats: [40, 13, 12, 11, 6, 14], mov: 5, weapon: 'hex', pre: 'うふふ、可愛い騎士さんたち。私の実験台になってくださる?', death: 'あら……こんな結末は、占いには……なかったわ……' },
    ingrid: { name: 'イングリット', cls: '黒鉄将軍', lv: 14, stats: [52, 16, 12, 7, 18, 6], mov: 4, weapon: 'blacklance', armor: true, pre: '我が名はイングリット。この関を越えたくば、私の槍を折ってみせよ。', death: '見事だ……。陛下を……あの方を、止めてやってくれ……' },
    helga: { name: 'ヘルガ', cls: '黒鉄の女帝', lv: 18, stats: [60, 17, 16, 13, 13, 13], mov: 5, weapon: 'ruin', pre: 'よくぞここまで来た、白百合の騎士。だが花は——踏みにじられるために咲くのだ。', death: '……そうか。奪うことでしか、守れぬと……思って、いた……' },
  };

  S.PORTRAITS = ['liese', 'brigitte', 'tsubaki', 'noelle', 'fiona', 'sylvie', 'garda', 'vera', 'ceres', 'morgana', 'ingrid', 'helga'];
  S.SPRITES = S.PORTRAITS.concat(['bandit', 'soldier', 'merc', 'archer', 'mage', 'armor']);
  S.TILE_IMAGES = ['plain', 'forest', 'mountain', 'water', 'floor', 'wall', 'fort', 'bridge', 'house', 'throne', 'road'];
  S.BG_IMAGES = ['title', 'village', 'forest', 'fort', 'town', 'gate', 'castle', 'ending'];
  S.SPEAKERS = { liese: 'リーゼ', brigitte: 'ブリギッテ', tsubaki: 'ツバキ', noelle: 'ノエル', fiona: 'フィオナ', sylvie: 'シルヴィ', garda: 'ガルダ', vera: 'ヴェラ', ceres: 'セレス', morgana: 'モルガナ', ingrid: 'イングリット', helga: 'ヘルガ' };

  // 敵配置: [兵種 or ボスID, Lv, x, y, AI]  AI: c=突撃 g=待ち伏せ(射程に入ると動く) b=不動
  S.STAGES = [
    {
      title: '辺境の村', objective: 'rout', bg: 'village',
      map: [
        '..FF......FFMM..',
        '..F....H...F.MM.',
        '......rrrr....O.',
        '.H...rr..rr.....',
        '....rr.F..rrr...',
        'rrrrr..FF...rrrr',
        '....r...F.......',
        '.H..r......H..F.',
        '....rr....FF....',
        '..F..rrrrr..F...',
        '.FF......r......',
      ],
      players: [[1, 5], [2, 4], [0, 6], [1, 7]], join: ['liese', 'brigitte', 'fiona', 'sylvie'],
      enemies: [['bandit', 1, 7, 3, 'c'], ['bandit', 1, 8, 6, 'c'], ['bandit', 1, 10, 8, 'g'], ['bandit', 2, 11, 4, 'g'], ['archer', 1, 12, 6, 'g'], ['bandit', 2, 12, 2, 'g'], ['garda', 0, 14, 2, 'b']],
      reinforce: [],
      intro: [
        [null, '大陸西方、花の王国リリウム。その国境を、黒鉄のノクス帝国が侵した——\nその報せが王都に届く、少し前のこと。'],
        [null, '王国辺境、ミルテ村。白百合騎士団の若き隊長リーゼは、巡回任務の最中にあった。'],
        ['liese', '見回りはこの村で最後ね。ブリギッテ、異常はない?'],
        ['brigitte', '平和そのものさ、隊長。……と言いたいところだけど。あの煙、炊事にしちゃ黒すぎる。'],
        ['sylvie', '山賊だよ!東の街道から村になだれ込んでる!数は……七、八人!'],
        ['fiona', 'まあ……!怪我をされた方がいれば、私が。リーゼ様、どうかご指示を。'],
        ['liese', '白百合騎士団、出撃!村の人たちには指一本触れさせない!'],
      ],
      outro: [
        ['brigitte', 'ふう、片付いたね。けど妙だ。山賊にしちゃ、武器が揃いすぎてる。'],
        ['sylvie', '頭目が言ってたよね。「帝国の話」って……。'],
        ['liese', '……嫌な予感がする。急いで王都へ戻りましょう。'],
      ],
    },
    {
      title: '森の剣客', objective: 'boss', bg: 'forest',
      map: [
        'FFF..FFFF...FFFF',
        'FF....FF.....FOF',
        'F..F......F....F',
        '...FF..rrrrrr..F',
        'rr..F.rr.FF.rr..',
        '.rrrrrr..FF..rrr',
        '...F.....F......',
        'F..FF......FF..F',
        'FF....FF...FF.FF',
        'FFF..FFFF.....FF',
        'FFFF.FFFFF..FFFF',
      ],
      players: [[1, 5], [1, 4], [0, 5], [0, 4], [1, 6]], join: ['tsubaki'],
      enemies: [['merc', 3, 6, 3, 'c'], ['bandit', 3, 8, 5, 'c'], ['archer', 3, 9, 2, 'g'], ['merc', 3, 11, 6, 'g'], ['bandit', 4, 12, 3, 'g'], ['archer', 3, 13, 5, 'g'], ['bandit', 3, 10, 8, 'g'], ['merc', 4, 13, 2, 'g'], ['vera', 0, 14, 1, 'b']],
      reinforce: [{ turn: 4, units: [['bandit', 3, 4, 10, 'c'], ['bandit', 3, 3, 9, 'c']] }],
      intro: [
        [null, '王都への近道、迷いの森の街道。そこで騎士団を待っていたのは、凶報だった。'],
        ['liese', '帝国軍が国境を越えた……!?それに、私たちに賞金が?'],
        ['tsubaki', '事実だ。この先で傭兵団が網を張っている。……私も、雇われかけた一人でな。'],
        ['brigitte', 'へえ。で、あんたはどっちにつくんだい、剣客さん。'],
        ['tsubaki', '花を踏み荒らす側には立たぬ。それが私の流儀だ。——東方の剣士、ツバキ。助太刀いたす。'],
        ['liese', 'ありがとう、ツバキ。心強いわ。皆、森を抜けるわよ!'],
        [null, '【ツバキが仲間になった】'],
      ],
      outro: [
        ['tsubaki', '見事な采配だった、リーゼ殿。この剣、しばらく貴女に預けよう。'],
        ['fiona', '傭兵の方が持っていた書状……帝国は、国境のグラナ砦へ向かっているようです。'],
        ['liese', '砦が落ちれば王都まで一直線……。行きましょう、間に合わせる!'],
        [null, '【武器が新調された:鋼の武器が使えるようになった】'],
      ],
    },
    {
      title: '国境砦の防衛', objective: 'survive', turns: 8, bg: 'fort',
      map: [
        '..F.......F...MM',
        '.#######....F..M',
        '.#_____#........',
        '.#_O___#...F....',
        '.#______rrrrrrrr',
        '.#_O___#........',
        '.#_____#..F.....',
        '.###_###.....F..',
        '....r.......FF..',
        '..F.r...F.......',
        '....rrrrrrrrrrrr',
      ],
      players: [[4, 4], [6, 4], [3, 4], [5, 3], [5, 5], [5, 4]], join: ['noelle'],
      enemies: [['soldier', 4, 11, 4, 'c'], ['soldier', 4, 12, 3, 'c'], ['archer', 4, 13, 4, 'c'], ['mage', 4, 13, 6, 'c'], ['merc', 4, 10, 9, 'c']],
      reinforce: [
        { turn: 2, units: [['soldier', 4, 15, 4, 'c'], ['armor', 4, 15, 5, 'c']] },
        { turn: 3, units: [['merc', 4, 15, 10, 'c'], ['merc', 5, 14, 10, 'c']] },
        { turn: 4, units: [['archer', 5, 15, 3, 'c'], ['soldier', 5, 15, 4, 'c']] },
        { turn: 5, units: [['ceres', 0, 15, 4, 'c'], ['soldier', 5, 15, 5, 'c'], ['mage', 5, 15, 3, 'c']] },
        { turn: 6, units: [['merc', 5, 15, 10, 'c'], ['soldier', 5, 14, 10, 'c']] },
        { turn: 7, units: [['soldier', 5, 15, 4, 'c']] },
      ],
      intro: [
        [null, '国境のグラナ砦。守備隊はすでに壊滅寸前だった。ただ一人、砦に残っていた魔道士を除いて。'],
        ['noelle', '遅いわよ、騎士団!この天才ノエル様が一人で三日も持たせてあげたんだから、感謝なさい!'],
        ['sylvie', 'わ、ほんとに一人で?すごいじゃん!'],
        ['noelle', 'ふ、ふん。当然よ。……でも、もう魔力が限界。正直、来てくれて助かったわ。'],
        ['liese', 'よく耐えてくれたわ、ノエル。王国の本隊が着くまであと少し。ここで食い止める!'],
        ['brigitte', '門はあたしが塞ぐ。重装騎士の見せ場ってやつさ。'],
        [null, '【ノエルが仲間になった】\n8ターンの間、砦を守り抜け!(敵将を倒しても勝利)'],
      ],
      outro: [
        [null, '夜明けとともに、王国本隊の角笛が響いた。帝国軍は潮が引くように退いていく。'],
        ['noelle', 'ま、まあまあね。あんたたちとなら、もう少し付き合ってあげてもいいわ。'],
        ['liese', '守るだけでは終わらない。奪われた水の都アクアリスを取り戻しましょう。'],
      ],
    },
    {
      title: '水都奪還', objective: 'seize', bg: 'town',
      map: [
        '..H...WW....#___',
        '......WW..H.#_T_',
        '.H..rrBBrr..#___',
        '....r.WW.r..##_#',
        'rrrrr.WW.rrrrrr.',
        '....r.WW....H.r.',
        '.F..r.WWW.....r.',
        '....rrBBBrrrrrr.',
        '..H...WWW...F...',
        '.....WWW..H...F.',
        'F....WW.........',
      ],
      players: [[1, 4], [2, 4], [0, 4], [1, 5], [1, 3], [0, 5]], join: [],
      enemies: [['armor', 6, 8, 2, 'g'], ['armor', 6, 9, 7, 'g'], ['archer', 6, 9, 3, 'g'], ['soldier', 6, 9, 4, 'c'], ['mage', 6, 10, 5, 'g'], ['soldier', 7, 11, 4, 'g'], ['merc', 6, 12, 7, 'c'], ['merc', 7, 13, 5, 'g'], ['mage', 7, 11, 1, 'g'], ['armor', 7, 14, 4, 'g'], ['merc', 7, 13, 2, 'g'], ['mage', 7, 15, 2, 'g'], ['morgana', 0, 14, 1, 'b']],
      reinforce: [{ turn: 5, units: [['merc', 7, 0, 0, 'c'], ['soldier', 7, 1, 0, 'c']] }],
      intro: [
        [null, '水の都アクアリス。運河と橋の美しい街は、帝国の魔女モルガナの手に落ちていた。'],
        ['fiona', 'ひどい……街の方々が、皆おびえて家に閉じこもっています。'],
        ['tsubaki', '橋は二つ。どちらも重装兵が固めている。正面から押し通るか、兵を分けるか。'],
        ['noelle', '重装兵なんて、私の魔法の前じゃただの鉄の棺桶よ。任せなさい。'],
        ['liese', '目標は政庁の奪還。私が玉座を制圧すれば、街は解放される。行くわよ!'],
        [null, '敵将を倒し、リーゼで玉座を「制圧」せよ!'],
      ],
      outro: [
        ['sylvie', 'やったぁ!街のみんなが窓から手を振ってるよ!'],
        ['brigitte', 'いよいよ帝国領か。腕が鳴るね、隊長。'],
        ['liese', 'この戦いを終わらせる。帝都への道——黒鉄の関を越えましょう。'],
        [null, '【武器が新調された:銀の武器と、聖剣リリウムが使えるようになった】'],
      ],
    },
    {
      title: '黒鉄の関', objective: 'boss', bg: 'gate',
      map: [
        'MMM...MMMMMMMMMM',
        'MM..F...MM######',
        'M......F.M#____#',
        '..rrr....M#_O__#',
        'rrr.rr...M#____#',
        '..F..rr..M##_###',
        'M.....rr..MM.MMM',
        'MM..F..rrrrrrr.M',
        'MMM......F...r.M',
        'MMMM..O......rrM',
        'MMMMMM....MMMMMM',
      ],
      players: [[1, 4], [2, 4], [0, 4], [1, 5], [1, 3], [0, 3]], join: [],
      enemies: [['soldier', 8, 5, 3, 'c'], ['soldier', 8, 6, 5, 'c'], ['archer', 8, 7, 2, 'g'], ['merc', 9, 8, 7, 'c'], ['merc', 8, 5, 8, 'g'], ['mage', 9, 9, 7, 'g'], ['armor', 9, 12, 7, 'g'], ['armor', 9, 12, 6, 'g'], ['archer', 9, 13, 8, 'g'], ['archer', 9, 6, 9, 'g'], ['mage', 10, 11, 2, 'g'], ['mage', 10, 14, 2, 'g'], ['armor', 10, 12, 4, 'g'], ['merc', 10, 13, 4, 'g'], ['ingrid', 0, 12, 3, 'b']],
      reinforce: [{ turn: 4, units: [['merc', 9, 0, 4, 'c'], ['merc', 9, 0, 3, 'c']] }, { turn: 7, units: [['soldier', 10, 4, 0, 'c'], ['soldier', 10, 5, 0, 'c']] }],
      intro: [
        [null, '帝都へ続く唯一の道、黒鉄の関。守るは帝国最強の盾、黒鉄将軍イングリット。'],
        ['brigitte', '……イングリット。重装騎士なら誰でも知ってる名だ。一度も膝をついたことがないって。'],
        ['noelle', 'ふん、どんな鎧だって魔法は防げないわ。隊長、私をあいつの前まで連れていきなさい。'],
        ['tsubaki', '鎧の隙を縫うのは私の役目でもある。……だが、あの槍の一撃は重いぞ。'],
        ['liese', '皆の力を合わせれば、越えられない壁なんてない。白百合騎士団、前へ!'],
        [null, '関の奥、砦に立つイングリットを撃破せよ!'],
      ],
      outro: [
        ['brigitte', '最後まで立ったまま、か。……敵ながら、惚れ惚れする騎士だったよ。'],
        ['fiona', '「陛下を止めてくれ」……あの方も、この戦を望んではいなかったのですね。'],
        ['liese', 'ええ。だからこそ、私たちが終わらせる。——行きましょう、帝城へ。'],
      ],
    },
    {
      title: '白百合の誓い', objective: 'seize', bg: 'castle',
      map: [
        '################',
        '#_____#_T_#____#',
        '#_____#___#____#',
        '#__#__##_##__#_#',
        '#______________#',
        '#__#___#_#___#_#',
        '#______#_#_____#',
        '###_####_####_##',
        '#______________#',
        '#__#___O____#__#',
        '#######_########',
      ],
      players: [[7, 8], [8, 8], [7, 9], [6, 9], [6, 8], [8, 9]], join: [],
      enemies: [['armor', 10, 8, 6, 'g'], ['armor', 11, 8, 4, 'g'], ['merc', 10, 3, 6, 'c'], ['mage', 10, 2, 5, 'g'], ['soldier', 10, 5, 5, 'g'], ['archer', 10, 4, 4, 'g'], ['merc', 10, 13, 6, 'c'], ['mage', 10, 11, 5, 'g'], ['soldier', 10, 12, 5, 'g'], ['archer', 10, 12, 4, 'g'], ['soldier', 11, 6, 4, 'g'], ['soldier', 11, 10, 4, 'g'], ['mage', 11, 3, 1, 'g'], ['archer', 11, 12, 1, 'g'], ['merc', 12, 7, 2, 'g'], ['merc', 12, 9, 2, 'g'], ['helga', 0, 8, 1, 'b']],
      reinforce: [{ turn: 4, units: [['merc', 11, 7, 10, 'c'], ['soldier', 11, 7, 9, 'c']] }, { turn: 7, units: [['merc', 11, 7, 10, 'c']] }],
      intro: [
        [null, '帝都ノクスグラード、黒鉄の帝城。玉座の間に、女帝ヘルガは一人座していた。'],
        ['helga', '凍土に花は咲かぬ。民を飢えさせぬために、私は豊かな地を奪う。それが王の務めだ。'],
        ['liese', '奪われた人たちの涙の上に、本当の豊かさなんて築けない!手を取り合う道が、必ずあるはずよ!'],
        ['helga', '甘いな。ならばその理想、剣で示してみせよ。'],
        ['tsubaki', '是非もなし。'],
        ['sylvie', 'みんなで帰ろうね。村のごはん、まだ食べてないんだから!'],
        ['liese', '——白百合の誓いにかけて。全軍、突撃!'],
        [null, '女帝ヘルガを倒し、リーゼで玉座を「制圧」せよ!'],
      ],
      outro: [],
    },
  ];

  S.ENDING = [
    [null, '玉座に白百合の旗が掲げられた。長い戦いは、ここに終わりを告げた。'],
    ['helga', '……殺せ。敗れた王に、生きる資格はない。'],
    ['liese', 'いいえ。あなたは生きて、民と一緒に畑を耕すの。リリウムの種を分けるわ。凍土でも咲く、強い花の種を。'],
    ['helga', '…………。花、か。……好きにするがいい。'],
    ['brigitte', 'やれやれ、うちの隊長にはかなわないね。'],
    ['noelle', 'ま、天才の私がいれば凍土の土壌改良くらい朝飯前よ。'],
    ['fiona', 'ふふ。皆さん、本当にお疲れさまでした。'],
    [null, 'やがて北の大地にも、白い花が咲くようになったという。\n人々はその花を、六人の騎士にちなんでこう呼んだ——「白百合の誓い」と。'],
    [null, '― 完 ―\n\nここまで遊んでくれて、ありがとう!'],
  ];

  if (typeof module !== 'undefined') module.exports = S;
})(typeof globalThis !== 'undefined' ? globalThis : window);
