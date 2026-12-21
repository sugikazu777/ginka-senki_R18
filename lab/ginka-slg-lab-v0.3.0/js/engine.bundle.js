// 共通戦闘エンジン(battle-pc/src/engine)を SLG LAB の画面用にまとめたもの。battle-pc で npm run lab:bundle が作る。手で書き換えない。
(function() {
  "use strict";
  const MAP_W = 16;
  const MAP_H = 11;
  const TERRAIN = { ".": { "id": "plain", "name": "平地", "cost": 1, "def": 0, "avo": 0 }, "r": { "id": "road", "name": "道", "cost": 1, "def": 0, "avo": 0 }, "F": { "id": "forest", "name": "森", "cost": 2, "def": 1, "avo": 20 }, "M": { "id": "mountain", "name": "山", "cost": 3, "def": 2, "avo": 30, "noArmor": true }, "W": { "id": "water", "name": "川", "cost": 99, "def": 0, "avo": 0 }, "B": { "id": "bridge", "name": "橋", "cost": 1, "def": 0, "avo": 0 }, "#": { "id": "wall", "name": "壁", "cost": 99, "def": 0, "avo": 0 }, "_": { "id": "floor", "name": "床", "cost": 1, "def": 0, "avo": 0 }, "O": { "id": "fort", "name": "砦", "cost": 1, "def": 2, "avo": 20, "heal": 0.2 }, "H": { "id": "house", "name": "民家", "cost": 1, "def": 1, "avo": 10 }, "T": { "id": "throne", "name": "玉座", "cost": 1, "def": 3, "avo": 20, "heal": 0.1 } };
  const WEAPONS$1 = { "sword0": { "name": "鉄の剣", "type": "sword", "mt": 5, "hit": 90, "crit": 0, "rmin": 1, "rmax": 1, "magic": false }, "sword1": { "name": "鋼の剣", "type": "sword", "mt": 8, "hit": 85, "crit": 0, "rmin": 1, "rmax": 1, "magic": false }, "sword2": { "name": "銀の剣", "type": "sword", "mt": 11, "hit": 90, "crit": 0, "rmin": 1, "rmax": 1, "magic": false }, "holy": { "name": "聖剣リリウム", "type": "sword", "mt": 12, "hit": 95, "crit": 10, "rmin": 1, "rmax": 1, "magic": false }, "lance0": { "name": "鉄の槍", "type": "lance", "mt": 6, "hit": 85, "crit": 0, "rmin": 1, "rmax": 1, "magic": false }, "lance1": { "name": "鋼の槍", "type": "lance", "mt": 9, "hit": 80, "crit": 0, "rmin": 1, "rmax": 1, "magic": false }, "lance2": { "name": "銀の槍", "type": "lance", "mt": 12, "hit": 85, "crit": 0, "rmin": 1, "rmax": 1, "magic": false }, "axe0": { "name": "鉄の斧", "type": "axe", "mt": 7, "hit": 75, "crit": 0, "rmin": 1, "rmax": 1, "magic": false }, "axe1": { "name": "鋼の斧", "type": "axe", "mt": 10, "hit": 70, "crit": 0, "rmin": 1, "rmax": 1, "magic": false }, "bow0": { "name": "鉄の弓", "type": "bow", "mt": 5, "hit": 85, "crit": 0, "rmin": 2, "rmax": 2, "magic": false }, "bow1": { "name": "鋼の弓", "type": "bow", "mt": 8, "hit": 85, "crit": 0, "rmin": 2, "rmax": 2, "magic": false }, "bow2": { "name": "銀の弓", "type": "bow", "mt": 11, "hit": 90, "crit": 5, "rmin": 2, "rmax": 2, "magic": false }, "katana0": { "name": "細身の刀", "type": "sword", "mt": 4, "hit": 95, "crit": 15, "rmin": 1, "rmax": 1, "magic": false }, "katana1": { "name": "業物の刀", "type": "sword", "mt": 7, "hit": 95, "crit": 20, "rmin": 1, "rmax": 1, "magic": false }, "katana2": { "name": "名刀・紅椿", "type": "sword", "mt": 10, "hit": 100, "crit": 25, "rmin": 1, "rmax": 1, "magic": false }, "fire0": { "name": "フレア", "type": "magic", "mt": 5, "hit": 90, "crit": 0, "rmin": 1, "rmax": 2, "magic": true }, "fire1": { "name": "ブレイズ", "type": "magic", "mt": 8, "hit": 90, "crit": 0, "rmin": 1, "rmax": 2, "magic": true }, "fire2": { "name": "プロミネンス", "type": "magic", "mt": 11, "hit": 90, "crit": 5, "rmin": 1, "rmax": 2, "magic": true }, "staff0": { "name": "癒しの杖", "type": "staff", "mt": 0, "hit": 100, "crit": 0, "rmin": 1, "rmax": 1, "magic": true }, "staff1": { "name": "祝福の杖", "type": "staff", "mt": 5, "hit": 100, "crit": 0, "rmin": 1, "rmax": 1, "magic": true }, "staff2": { "name": "聖女の杖", "type": "staff", "mt": 10, "hit": 100, "crit": 0, "rmin": 1, "rmax": 2, "magic": true }, "dark0": { "name": "シャドウ", "type": "magic", "mt": 5, "hit": 85, "crit": 0, "rmin": 1, "rmax": 2, "magic": true }, "dark1": { "name": "ダークネス", "type": "magic", "mt": 8, "hit": 85, "crit": 0, "rmin": 1, "rmax": 2, "magic": true }, "longbow": { "name": "氷雨の長弓", "type": "bow", "mt": 8, "hit": 90, "crit": 5, "rmin": 2, "rmax": 3, "magic": false }, "hex": { "name": "禁呪ネクロシア", "type": "magic", "mt": 9, "hit": 90, "crit": 5, "rmin": 1, "rmax": 2, "magic": true }, "blacklance": { "name": "黒鉄の大槍", "type": "lance", "mt": 12, "hit": 85, "crit": 0, "rmin": 1, "rmax": 1, "magic": false }, "ruin": { "name": "魔剣ルイン", "type": "sword", "mt": 11, "hit": 95, "crit": 5, "rmin": 1, "rmax": 2, "magic": false } };
  const STAT_NAMES = ["HP", "力", "技", "速さ", "守備", "魔防"];
  const STAT_KEYS = ["maxhp", "pow", "skl", "spd", "def", "res"];
  const CHARS = { "liese": { "name": "リーゼ", "cls": "白騎士", "lv": 1, "base": [22, 6, 7, 8, 7, 3], "grow": [80, 50, 50, 55, 40, 30], "mov": 5, "weapons": ["sword0", "sword1", "holy"], "skill": "banner", "skillName": "白百合の旗", "skillDesc": "周囲2マスの味方の命中・回避+10", "lord": true }, "brigitte": { "name": "ブリギッテ", "cls": "アーマーナイト", "lv": 1, "base": [24, 8, 4, 2, 11, 1], "grow": [90, 55, 35, 20, 60, 20], "mov": 4, "weapons": ["lance0", "lance1", "lance2"], "skill": "shield", "skillName": "大盾", "skillDesc": "30%の確率で受けるダメージを半減", "armor": true }, "fiona": { "name": "フィオナ", "cls": "シスター", "lv": 1, "base": [17, 5, 4, 6, 1, 7], "grow": [50, 55, 40, 45, 15, 55], "mov": 5, "weapons": ["staff0", "staff1", "staff2"], "skill": "prayer", "skillName": "慈愛の祈り", "skillDesc": "自軍ターン開始時、隣接する味方のHPを3回復" }, "sylvie": { "name": "シルヴィ", "cls": "アーチャー", "lv": 1, "base": [19, 6, 8, 7, 4, 2], "grow": [65, 50, 60, 50, 25, 25], "mov": 5, "weapons": ["bow0", "bow1", "bow2"], "skill": "snipe", "skillName": "狙撃", "skillDesc": "自分から攻撃した時、命中+15" }, "tsubaki": { "name": "ツバキ", "cls": "剣客", "lv": 3, "base": [22, 7, 13, 13, 4, 2], "grow": [65, 40, 70, 65, 25, 25], "mov": 6, "weapons": ["katana0", "katana1", "katana2"], "skill": "crit", "skillName": "見切り", "skillDesc": "必殺率+15" }, "noelle": { "name": "ノエル", "cls": "魔道士", "lv": 5, "base": [21, 11, 8, 9, 3, 9], "grow": [55, 65, 45, 45, 15, 50], "mov": 5, "weapons": ["fire0", "fire1", "fire2"], "skill": "focus", "skillName": "魔力集中", "skillDesc": "自分から攻撃した時、ダメージ+3" } };
  const ENEMY_CLASSES$1 = { "bandit": { "name": "山賊", "sprite": "bandit", "base": [20, 5, 2, 4, 2, 0], "grow": [0.8, 0.5, 0.3, 0.35, 0.25, 0.1], "mov": 5, "weapons": ["axe0", "axe1"] }, "soldier": { "name": "帝国兵", "sprite": "soldier", "base": [19, 4, 4, 4, 4, 1], "grow": [0.75, 0.45, 0.4, 0.35, 0.35, 0.15], "mov": 5, "weapons": ["lance0", "lance1"] }, "merc": { "name": "傭兵", "sprite": "merc", "base": [19, 5, 7, 7, 3, 1], "grow": [0.75, 0.45, 0.5, 0.5, 0.3, 0.15], "mov": 5, "weapons": ["sword0", "sword1"] }, "archer": { "name": "弓兵", "sprite": "archer", "base": [17, 4, 6, 5, 2, 1], "grow": [0.65, 0.45, 0.5, 0.4, 0.25, 0.2], "mov": 5, "weapons": ["bow0", "bow1"] }, "mage": { "name": "闇魔道士", "sprite": "mage", "base": [16, 5, 5, 5, 1, 5], "grow": [0.6, 0.5, 0.4, 0.4, 0.15, 0.4], "mov": 5, "weapons": ["dark0", "dark1"] }, "armor": { "name": "重装兵", "sprite": "armor", "base": [23, 6, 3, 1, 9, 1], "grow": [0.9, 0.5, 0.3, 0.2, 0.5, 0.15], "mov": 4, "weapons": ["lance0", "lance1"], "armor": true } };
  const BOSSES$1 = { "garda": { "name": "ガルダ", "cls": "山賊頭", "lv": 3, "stats": [28, 8, 4, 5, 4, 1], "mov": 5, "weapon": "axe0" }, "vera": { "name": "ヴェラ", "cls": "傭兵隊長", "lv": 6, "stats": [34, 9, 10, 11, 6, 3], "mov": 5, "weapon": "sword1" }, "ceres": { "name": "セレス", "cls": "帝国弓将", "lv": 9, "stats": [36, 11, 14, 12, 6, 6], "mov": 5, "weapon": "longbow" }, "morgana": { "name": "モルガナ", "cls": "闇の魔女", "lv": 11, "stats": [40, 13, 12, 11, 6, 14], "mov": 5, "weapon": "hex" }, "ingrid": { "name": "イングリット", "cls": "黒鉄将軍", "lv": 14, "stats": [52, 16, 12, 7, 18, 6], "mov": 4, "weapon": "blacklance", "armor": true }, "helga": { "name": "ヘルガ", "cls": "黒鉄の女帝", "lv": 18, "stats": [60, 17, 16, 13, 13, 13], "mov": 5, "weapon": "ruin" } };
  const STAGES$1 = [{ "title": "辺境の村", "objective": "rout", "bg": "village", "map": ["..FF......FFMM..", "..F....H...F.MM.", "......rrrr....O.", ".H...rr..rr.....", "....rr.F..rrr...", "rrrrr..FF...rrrr", "....r...F.......", ".H..r......H..F.", "....rr....FF....", "..F..rrrrr..F...", ".FF......r......"], "players": [[1, 5], [2, 4], [0, 6], [1, 7]], "join": ["liese", "brigitte", "fiona", "sylvie"], "enemies": [["bandit", 1, 7, 3, "c"], ["bandit", 1, 8, 6, "c"], ["bandit", 1, 10, 8, "g"], ["bandit", 2, 11, 4, "g"], ["archer", 1, 12, 6, "g"], ["bandit", 2, 12, 2, "g"], ["garda", 0, 14, 2, "b"]], "reinforce": [] }, { "title": "森の剣客", "objective": "boss", "bg": "forest", "map": ["FFF..FFFF...FFFF", "FF....FF.....FOF", "F..F......F....F", "...FF..rrrrrr..F", "rr..F.rr.FF.rr..", ".rrrrrr..FF..rrr", "...F.....F......", "F..FF......FF..F", "FF....FF...FF.FF", "FFF..FFFF.....FF", "FFFF.FFFFF..FFFF"], "players": [[1, 5], [1, 4], [0, 5], [0, 4], [1, 6]], "join": ["tsubaki"], "enemies": [["merc", 3, 6, 3, "c"], ["bandit", 3, 8, 5, "c"], ["archer", 3, 9, 2, "g"], ["merc", 3, 11, 6, "g"], ["bandit", 4, 12, 3, "g"], ["archer", 3, 13, 5, "g"], ["bandit", 3, 10, 8, "g"], ["merc", 4, 13, 2, "g"], ["vera", 0, 14, 1, "b"]], "reinforce": [{ "turn": 4, "units": [["bandit", 3, 4, 10, "c"], ["bandit", 3, 3, 9, "c"]] }] }, { "title": "国境砦の防衛", "objective": "survive", "turns": 8, "bg": "fort", "map": ["..F.......F...MM", ".#######....F..M", ".#_____#........", ".#_O___#...F....", ".#______rrrrrrrr", ".#_O___#........", ".#_____#..F.....", ".###_###.....F..", "....r.......FF..", "..F.r...F.......", "....rrrrrrrrrrrr"], "players": [[4, 4], [6, 4], [3, 4], [5, 3], [5, 5], [5, 4]], "join": ["noelle"], "enemies": [["soldier", 4, 11, 4, "c"], ["soldier", 4, 12, 3, "c"], ["archer", 4, 13, 4, "c"], ["mage", 4, 13, 6, "c"], ["merc", 4, 10, 9, "c"]], "reinforce": [{ "turn": 2, "units": [["soldier", 4, 15, 4, "c"], ["armor", 4, 15, 5, "c"]] }, { "turn": 3, "units": [["merc", 4, 15, 10, "c"], ["merc", 5, 14, 10, "c"]] }, { "turn": 4, "units": [["archer", 5, 15, 3, "c"], ["soldier", 5, 15, 4, "c"]] }, { "turn": 5, "units": [["ceres", 0, 15, 4, "c"], ["soldier", 5, 15, 5, "c"], ["mage", 5, 15, 3, "c"]] }, { "turn": 6, "units": [["merc", 5, 15, 10, "c"], ["soldier", 5, 14, 10, "c"]] }, { "turn": 7, "units": [["soldier", 5, 15, 4, "c"]] }] }, { "title": "水都奪還", "objective": "seize", "bg": "town", "map": ["..H...WW....#___", "......WW..H.#_T_", ".H..rrBBrr..#___", "....r.WW.r..##_#", "rrrrr.WW.rrrrrr.", "....r.WW....H.r.", ".F..r.WWW.....r.", "....rrBBBrrrrrr.", "..H...WWW...F...", ".....WWW..H...F.", "F....WW........."], "players": [[1, 4], [2, 4], [0, 4], [1, 5], [1, 3], [0, 5]], "join": [], "enemies": [["armor", 6, 8, 2, "g"], ["armor", 6, 9, 7, "g"], ["archer", 6, 9, 3, "g"], ["soldier", 6, 9, 4, "c"], ["mage", 6, 10, 5, "g"], ["soldier", 7, 11, 4, "g"], ["merc", 6, 12, 7, "c"], ["merc", 7, 13, 5, "g"], ["mage", 7, 11, 1, "g"], ["armor", 7, 14, 4, "g"], ["merc", 7, 13, 2, "g"], ["mage", 7, 15, 2, "g"], ["morgana", 0, 14, 1, "b"]], "reinforce": [{ "turn": 5, "units": [["merc", 7, 0, 0, "c"], ["soldier", 7, 1, 0, "c"]] }] }, { "title": "黒鉄の関", "objective": "boss", "bg": "gate", "map": ["MMM...MMMMMMMMMM", "MM..F...MM######", "M......F.M#____#", "..rrr....M#_O__#", "rrr.rr...M#____#", "..F..rr..M##_###", "M.....rr..MM.MMM", "MM..F..rrrrrrr.M", "MMM......F...r.M", "MMMM..O......rrM", "MMMMMM....MMMMMM"], "players": [[1, 4], [2, 4], [0, 4], [1, 5], [1, 3], [0, 3]], "join": [], "enemies": [["soldier", 8, 5, 3, "c"], ["soldier", 8, 6, 5, "c"], ["archer", 8, 7, 2, "g"], ["merc", 9, 8, 7, "c"], ["merc", 8, 5, 8, "g"], ["mage", 9, 9, 7, "g"], ["armor", 9, 12, 7, "g"], ["armor", 9, 12, 6, "g"], ["archer", 9, 13, 8, "g"], ["archer", 9, 6, 9, "g"], ["mage", 10, 11, 2, "g"], ["mage", 10, 14, 2, "g"], ["armor", 10, 12, 4, "g"], ["merc", 10, 13, 4, "g"], ["ingrid", 0, 12, 3, "b"]], "reinforce": [{ "turn": 4, "units": [["merc", 9, 0, 4, "c"], ["merc", 9, 0, 3, "c"]] }, { "turn": 7, "units": [["soldier", 10, 4, 0, "c"], ["soldier", 10, 5, 0, "c"]] }] }, { "title": "白百合の誓い", "objective": "seize", "bg": "castle", "map": ["################", "#_____#_T_#____#", "#_____#___#____#", "#__#__##_##__#_#", "#______________#", "#__#___#_#___#_#", "#______#_#_____#", "###_####_####_##", "#______________#", "#__#___O____#__#", "#######_########"], "players": [[7, 8], [8, 8], [7, 9], [6, 9], [6, 8], [8, 9]], "join": [], "enemies": [["armor", 10, 8, 6, "g"], ["armor", 11, 8, 4, "g"], ["merc", 10, 3, 6, "c"], ["mage", 10, 2, 5, "g"], ["soldier", 10, 5, 5, "g"], ["archer", 10, 4, 4, "g"], ["merc", 10, 13, 6, "c"], ["mage", 10, 11, 5, "g"], ["soldier", 10, 12, 5, "g"], ["archer", 10, 12, 4, "g"], ["soldier", 11, 6, 4, "g"], ["soldier", 11, 10, 4, "g"], ["mage", 11, 3, 1, "g"], ["archer", 11, 12, 1, "g"], ["merc", 12, 7, 2, "g"], ["merc", 12, 9, 2, "g"], ["helga", 0, 8, 1, "b"]], "reinforce": [{ "turn": 4, "units": [["merc", 11, 7, 10, "c"], ["soldier", 11, 7, 9, "c"]] }, { "turn": 7, "units": [["merc", 11, 7, 10, "c"]] }] }];
  const raw = {
    MAP_W,
    MAP_H,
    TERRAIN,
    WEAPONS: WEAPONS$1,
    STAT_NAMES,
    STAT_KEYS,
    CHARS,
    ENEMY_CLASSES: ENEMY_CLASSES$1,
    BOSSES: BOSSES$1,
    STAGES: STAGES$1
  };
  const WEAPONS = { "fang": { "name": "牙", "type": "fang", "mt": 6, "hit": 90, "crit": 10, "rmin": 1, "rmax": 1, "magic": false } };
  const ENEMY_CLASSES = { "cavalry": { "name": "騎兵", "sprite": "soldier", "base": [21, 5, 5, 7, 5, 1], "grow": [0.8, 0.45, 0.4, 0.45, 0.35, 0.15], "mov": 7, "weapons": ["lance0", "lance1"] }, "sniper": { "name": "狙撃兵", "sprite": "archer", "base": [18, 4, 8, 6, 3, 2], "grow": [0.65, 0.45, 0.55, 0.45, 0.25, 0.2], "mov": 5, "weapons": ["bow1", "longbow"] }, "berserker": { "name": "狂戦士", "sprite": "bandit", "base": [26, 7, 3, 6, 2, 0], "grow": [0.95, 0.55, 0.3, 0.4, 0.2, 0.05], "mov": 5, "weapons": ["axe0", "axe1"] }, "sorcerer": { "name": "呪術師", "sprite": "mage", "base": [18, 6, 6, 6, 2, 7], "grow": [0.6, 0.5, 0.45, 0.4, 0.15, 0.45], "mov": 5, "weapons": ["dark1", "hex"] }, "knight": { "name": "黒鉄騎士", "sprite": "armor", "base": [26, 7, 6, 3, 11, 3], "grow": [0.9, 0.5, 0.4, 0.25, 0.5, 0.2], "mov": 4, "weapons": ["sword1", "sword2"], "armor": true }, "wolf": { "name": "魔狼", "sprite": "wolf", "base": [20, 5, 7, 10, 2, 1], "grow": [0.7, 0.45, 0.5, 0.6, 0.2, 0.1], "mov": 6, "weapons": ["fang", "fang"] } };
  const BOSSES = { "greta": { "name": "グレタ", "cls": "山岳猟兵長", "lv": 14, "stats": [44, 16, 16, 13, 9, 7], "mov": 5, "weapon": "longbow", "sprite": "ceres" }, "odile": { "name": "オディール", "cls": "沼の呪術師", "lv": 15, "stats": [44, 16, 14, 12, 7, 15], "mov": 5, "weapon": "hex", "sprite": "morgana" }, "margit": { "name": "マルギット", "cls": "旧都総督", "lv": 17, "stats": [56, 16, 13, 7, 20, 8], "mov": 4, "weapon": "blacklance", "armor": true, "sprite": "ingrid" }, "sieglinde": { "name": "ジークリンデ", "cls": "黒鉄騎兵長", "lv": 18, "stats": [52, 17, 17, 15, 13, 9], "mov": 7, "weapon": "lance2", "sprite": "vera" }, "elvira": { "name": "エルヴィラ", "cls": "黒鉄の摂政", "lv": 21, "stats": [72, 22, 21, 16, 17, 17], "mov": 5, "weapon": "ruin", "sprite": "helga" } };
  const STAGES = [{ "title": "霧の渡し", "objective": "rout", "bg": "town", "paint": false, "stdLv": 12, "map": ["..F....WW..F....", ".F.....WW.....H.", "....r..WW..F....", "rrrrrrrBBrrrrr..", "....F..WW...F...", ".F.....WW.......", "....F..WW..F..F.", "rrrrrrrBBrrrrrrr", ".......WW...H...", ".F..F..WW.....F.", ".......WW..F...."], "players": [[1, 5], [0, 5], [0, 6], [2, 5], [1, 4], [2, 6]], "enemies": [["cavalry", 11, 10, 3, "c"], ["cavalry", 11, 10, 7, "c"], ["soldier", 11, 9, 3, "g"], ["soldier", 11, 9, 7, "g"], ["archer", 11, 11, 2, "g"], ["archer", 11, 11, 8, "g"], ["mage", 12, 12, 5, "g"], ["merc", 12, 13, 3, "g"], ["merc", 12, 13, 7, "g"], ["armor", 12, 14, 5, "g"], ["cavalry", 12, 15, 5, "g"]], "reinforce": [{ "turn": 5, "units": [["cavalry", 12, 15, 3, "c"], ["cavalry", 12, 15, 7, "c"]] }] }, { "title": "山間の隘路", "objective": "boss", "bg": "gate", "paint": false, "stdLv": 13, "map": ["MMMMM...MMMMMMMM", "MMM....F...MMMMM", "M...rrrr.F..MM.M", "..rrr..rr...M..M", "rrr.F...rrr..O.M", "..M..M....rrrr..", "M....MM.F...r..M", "MM.F...M....r.MM", "MMM..F..M...rrMM", "MMMM.....MM..MMM", "MMMMMM.MMMMMMMMM"], "players": [[1, 4], [0, 4], [0, 3], [2, 4], [1, 3], [1, 5]], "enemies": [["sniper", 12, 5, 5, "g"], ["sniper", 12, 6, 6, "g"], ["sniper", 13, 7, 7, "g"], ["berserker", 12, 7, 3, "c"], ["berserker", 12, 8, 2, "c"], ["soldier", 13, 10, 3, "g"], ["archer", 13, 11, 6, "g"], ["merc", 13, 12, 5, "g"], ["armor", 13, 12, 4, "g"], ["mage", 13, 14, 3, "g"], ["berserker", 13, 12, 7, "g"], ["knight", 13, 14, 4, "g"], ["sniper", 13, 14, 5, "g"], ["greta", 0, 13, 4, "b"]], "reinforce": [{ "turn": 4, "units": [["berserker", 13, 6, 10, "c"], ["berserker", 12, 5, 9, "c"]] }] }, { "title": "廃村の籠城", "objective": "survive", "turns": 10, "bg": "village", "paint": false, "stdLv": 14, "map": ["..F.....r...F...", ".F..H...r.H..F..", "........r.......", "....####_###....", ".H..#__O___#..H.", "rrrr________rrrr", ".H..#___O__#..H.", "....###_####....", ".......r........", ".F..H..r..H..F..", "..F....r....F..."], "players": [[5, 5], [7, 4], [7, 5], [10, 5], [8, 5], [8, 6]], "enemies": [["berserker", 13, 1, 5, "c"], ["soldier", 13, 0, 4, "c"], ["cavalry", 13, 0, 6, "c"], ["cavalry", 13, 15, 5, "c"], ["merc", 13, 14, 4, "c"], ["archer", 13, 15, 3, "c"], ["sniper", 13, 8, 0, "c"], ["mage", 13, 5, 1, "c"], ["soldier", 14, 7, 10, "c"], ["armor", 14, 6, 9, "c"]], "reinforce": [{ "turn": 2, "units": [["cavalry", 13, 0, 5, "c"], ["cavalry", 13, 0, 6, "c"]] }, { "turn": 3, "units": [["berserker", 14, 8, 0, "c"], ["soldier", 14, 7, 10, "c"]] }, { "turn": 4, "units": [["sniper", 14, 15, 4, "c"], ["archer", 14, 0, 3, "c"]] }, { "turn": 5, "units": [["merc", 14, 15, 5, "c"], ["merc", 14, 15, 6, "c"]] }, { "turn": 6, "units": [["cavalry", 14, 0, 5, "c"], ["mage", 14, 8, 0, "c"]] }, { "turn": 7, "units": [["berserker", 14, 15, 5, "c"], ["berserker", 14, 7, 10, "c"]] }, { "turn": 8, "units": [["soldier", 15, 0, 5, "c"], ["soldier", 15, 15, 5, "c"]] }, { "turn": 9, "units": [["cavalry", 15, 15, 6, "c"]] }] }, { "title": "沼沢地の魔女", "objective": "boss", "bg": "forest", "paint": false, "stdLv": 15, "map": ["FFF..FF..WWW..FF", "F...F...WW...F.F", "..W....F...F....", ".WW..F...WW..F..", "...F...WWW...O..", "..F..F..W..F....", ".....WW....F..W.", ".F.....F..WW....", "..WW.F...F....F.", "F......WW...F...", "FF..F.....FF..FF"], "players": [[1, 5], [0, 5], [0, 4], [2, 4], [1, 6], [2, 6]], "enemies": [["wolf", 14, 6, 2, "c"], ["wolf", 14, 7, 6, "c"], ["wolf", 14, 6, 8, "c"], ["sorcerer", 16, 10, 5, "g"], ["sorcerer", 16, 11, 2, "g"], ["sorcerer", 16, 13, 6, "g"], ["archer", 15, 9, 7, "g"], ["merc", 15, 12, 6, "g"], ["berserker", 15, 11, 8, "g"], ["mage", 15, 14, 2, "g"], ["armor", 15, 12, 4, "g"], ["wolf", 15, 13, 8, "g"], ["odile", 0, 13, 4, "b"]], "reinforce": [{ "turn": 3, "units": [["wolf", 14, 0, 10, "c"], ["wolf", 14, 2, 10, "c"]] }, { "turn": 6, "units": [["wolf", 15, 3, 0, "c"], ["wolf", 15, 4, 0, "c"]] }] }, { "title": "旧王都の奪回", "objective": "seize", "bg": "town", "paint": false, "stdLv": 16, "map": ["....H..W...#####", ".H.....W..H#__T#", "....rrrBrrr#___#", "....r..W..r.___#", "rrrrr..W..rrrr_.", "....r..W....H.r.", ".F..r..WW.....r.", "....rrrBBrrrrrr.", "..H....WW...F...", ".....WWW..H...F.", "F....WW........."], "players": [[1, 4], [0, 4], [0, 5], [2, 4], [1, 5], [1, 3]], "enemies": [["knight", 17, 7, 2, "g"], ["knight", 17, 8, 7, "g"], ["sniper", 17, 9, 1, "g"], ["sniper", 17, 10, 8, "g"], ["sorcerer", 17, 11, 5, "g"], ["cavalry", 17, 10, 4, "c"], ["cavalry", 17, 11, 7, "c"], ["cavalry", 17, 13, 6, "c"], ["merc", 17, 12, 6, "g"], ["soldier", 17, 9, 5, "g"], ["berserker", 16, 4, 8, "c"], ["armor", 18, 13, 3, "g"], ["knight", 18, 12, 2, "g"], ["mage", 18, 13, 1, "g"], ["margit", 0, 14, 1, "b"]], "reinforce": [{ "turn": 4, "units": [["cavalry", 16, 1, 10, "c"], ["cavalry", 16, 2, 10, "c"]] }, { "turn": 7, "units": [["knight", 17, 15, 4, "c"], ["soldier", 17, 15, 5, "c"]] }] }, { "title": "夜襲の森", "objective": "rout", "bg": "forest", "paint": false, "stdLv": 17, "map": ["FFFF.FFF..FFFFFF", "FF....FF.F..FFFF", "F..FF....FF...FF", "..FFF.F.F..F..F.", "....F..F...FF...", ".F....F..F....F.", "....F...FF..F...", "..FF.F.....F.FF.", "F...FF.F.F...FFF", "FF.....FFF..FFFF", "FFFF.FFFF..FFFFF"], "players": [[1, 5], [0, 4], [0, 5], [2, 5], [1, 4], [2, 6]], "enemies": [["wolf", 18, 6, 2, "g"], ["wolf", 18, 7, 6, "g"], ["wolf", 19, 10, 4, "g"], ["wolf", 19, 12, 8, "g"], ["merc", 19, 9, 1, "g"], ["merc", 19, 11, 6, "g"], ["sniper", 19, 11, 2, "g"], ["sniper", 19, 13, 5, "g"], ["sniper", 19, 9, 9, "g"], ["berserker", 18, 8, 8, "c"], ["berserker", 19, 6, 9, "c"], ["sorcerer", 19, 14, 3, "g"], ["sorcerer", 19, 5, 0, "g"], ["knight", 20, 13, 6, "g"]], "reinforce": [{ "turn": 3, "units": [["wolf", 18, 2, 9, "c"], ["wolf", 18, 3, 9, "c"]] }, { "turn": 4, "units": [["berserker", 19, 0, 0, "c"], ["berserker", 19, 0, 10, "c"]] }, { "turn": 5, "units": [["merc", 19, 4, 0, "c"], ["merc", 19, 4, 10, "c"]] }, { "turn": 7, "units": [["wolf", 19, 15, 5, "c"], ["wolf", 19, 15, 4, "c"]] }] }, { "title": "黒鉄の大橋", "objective": "boss", "bg": "gate", "paint": false, "stdLv": 19, "map": ["..F..WWWWWW..F..", ".....WWWWWW.....", ".F...WWWWWW..F..", ".....WWWWWW.....", "rrrrrBBBBBBrrrrr", ".....WWWWWW..O..", "..F..WWWWWW.....", ".....WWWWWW..F..", "rrrrrBBBBBBrrrrr", ".F...WWWWWW.....", ".....WWWWWW..F.."], "players": [[1, 6], [0, 5], [0, 6], [2, 5], [1, 5], [2, 6]], "enemies": [["knight", 19, 10, 4, "g"], ["knight", 19, 10, 8, "g"], ["sniper", 19, 12, 3, "g"], ["sniper", 19, 12, 7, "g"], ["cavalry", 19, 13, 4, "c"], ["cavalry", 19, 14, 8, "c"], ["cavalry", 20, 15, 6, "g"], ["sorcerer", 20, 14, 2, "g"], ["sorcerer", 20, 14, 9, "g"], ["armor", 20, 11, 5, "g"], ["berserker", 19, 12, 6, "g"], ["sieglinde", 0, 13, 5, "b"]], "reinforce": [{ "turn": 3, "units": [["cavalry", 19, 0, 0, "c"], ["cavalry", 19, 0, 10, "c"]] }, { "turn": 6, "units": [["berserker", 20, 15, 4, "c"], ["berserker", 20, 15, 8, "c"]] }] }, { "title": "北壁の要塞", "objective": "survive", "turns": 12, "bg": "fort", "paint": false, "stdLv": 20, "map": ["########..MMMMMM", "#______#....MM.M", "#_O____#..F...MM", "#_______rrrr...M", "#______#..F.rrrr", "#___O__#....F...", "#______#..M.....", "#_______rrrr....", "#_O____#..F..rrr", "#______#...MM...", "########..MMMMMM"], "players": [[5, 5], [2, 2], [4, 5], [6, 3], [3, 6], [6, 7]], "enemies": [["knight", 19, 11, 3, "c"], ["cavalry", 19, 12, 4, "c"], ["berserker", 19, 11, 7, "c"], ["cavalry", 19, 13, 8, "c"], ["sniper", 20, 14, 2, "c"], ["sorcerer", 20, 14, 6, "c"], ["soldier", 19, 9, 0, "c"], ["soldier", 19, 9, 10, "c"]], "reinforce": [{ "turn": 2, "units": [["cavalry", 19, 15, 4, "c"], ["knight", 20, 15, 7, "c"]] }, { "turn": 3, "units": [["berserker", 20, 8, 0, "c"], ["berserker", 20, 8, 10, "c"]] }, { "turn": 4, "units": [["sniper", 20, 15, 3, "c"], ["sorcerer", 20, 15, 8, "c"]] }, { "turn": 5, "units": [["cavalry", 20, 15, 4, "c"], ["cavalry", 20, 15, 7, "c"], ["wolf", 20, 9, 0, "c"]] }, { "turn": 6, "units": [["knight", 21, 15, 3, "c"], ["mage", 20, 15, 8, "c"]] }, { "turn": 7, "units": [["wolf", 20, 8, 0, "c"], ["wolf", 20, 8, 10, "c"]] }, { "turn": 8, "units": [["berserker", 20, 15, 4, "c"], ["sniper", 20, 15, 8, "c"]] }, { "turn": 9, "units": [["cavalry", 20, 15, 7, "c"], ["soldier", 20, 9, 10, "c"]] }, { "turn": 10, "units": [["knight", 20, 15, 4, "c"], ["sorcerer", 20, 15, 8, "c"]] }, { "turn": 11, "units": [["berserker", 20, 15, 4, "c"], ["wolf", 20, 9, 10, "c"]] }] }, { "title": "終焉の玉座", "objective": "seize", "bg": "castle", "paint": false, "stdLv": 22, "map": ["################", "#___#__T__#____#", "#_O_#_____#_O__#", "#___##_#_##____#", "#______________#", "##_##__#_#__##_#", "#______#_#_____#", "#_##_______##__#", "#______O_______#", "#___##___##____#", "#######__#######"], "players": [[7, 9], [8, 9], [7, 10], [6, 9], [8, 10], [6, 8]], "enemies": [["knight", 20, 6, 3, "g"], ["knight", 20, 8, 3, "g"], ["sniper", 20, 2, 2, "g"], ["sniper", 20, 12, 2, "g"], ["sorcerer", 20, 5, 1, "g"], ["sorcerer", 20, 9, 1, "g"], ["cavalry", 20, 3, 6, "c"], ["cavalry", 20, 12, 6, "c"], ["berserker", 20, 2, 8, "g"], ["berserker", 20, 13, 8, "g"], ["wolf", 20, 4, 4, "g"], ["wolf", 20, 11, 4, "g"], ["armor", 20, 8, 6, "g"], ["mage", 20, 13, 1, "g"], ["merc", 20, 1, 1, "g"], ["knight", 21, 7, 2, "g"], ["sorcerer", 20, 13, 4, "g"], ["elvira", 0, 7, 1, "b"]], "reinforce": [{ "turn": 4, "units": [["cavalry", 20, 7, 10, "c"], ["knight", 20, 8, 10, "c"]] }, { "turn": 6, "units": [["berserker", 21, 7, 10, "c"], ["wolf", 21, 8, 10, "c"]] }, { "turn": 8, "units": [["sniper", 21, 7, 10, "c"], ["sorcerer", 21, 8, 10, "c"]] }] }];
  const rawExt = {
    WEAPONS,
    ENEMY_CLASSES,
    BOSSES,
    STAGES
  };
  const BASE = raw;
  const EXT = rawExt;
  const APP_VERSION = "0.2.0";
  const SCHEMA = 1;
  const clone$1 = (o) => JSON.parse(JSON.stringify(o));
  const NSTAGE = BASE.STAGES.length;
  const NSTAGE_MAX = NSTAGE + EXT.STAGES.length;
  const ALL_WEAPONS = Object.assign({}, BASE.WEAPONS, EXT.WEAPONS);
  const extended = (cfg) => {
    const st = cfg == null ? void 0 : cfg.stages;
    return Array.isArray(st) && st.length > NSTAGE && st.length <= NSTAGE_MAX;
  };
  const MAP_MAX = 40;
  const baseStage = (i) => i < NSTAGE ? BASE.STAGES[i] : EXT.STAGES[i - NSTAGE];
  const DEFAULT_RULES = {
    doubleMode: "both",
    // 二回攻撃: both=能動・反撃双方 / active=能動のみ / none=なし
    doubleSpd: 4,
    // 追撃に必要な速さの差
    playerDouble: true,
    // 味方の追撃
    enemyDouble: true,
    // 敵の追撃
    playerSureHit: false,
    // 味方必中
    playerEvade: true,
    // 味方回避(OFF=敵の攻撃は必ず当たる)
    playerCrit: true,
    // 味方必殺
    enemyCrit: true,
    // 敵必殺
    critMult: 3,
    // 必殺倍率
    critOrder: "after",
    // 必殺計算順: after=防御減算後に倍率 / before=減算前に倍率
    triangle: true,
    // 三すくみ
    growth: "random",
    // 成長方式: random=原版ランダム / fixed=固定
    autoWeapon: true,
    // 自動武器更新(第3話・第5話で武器が1段階上がる)
    healPassive: true,
    // 回復パッシブ(prayer)
    shieldPassive: true,
    // 盾パッシブ(shield)
    lose: "lord",
    // 敗北条件: lord=主人公離脱 / all=味方全員戦闘不能
    potionCount: [3, 3, 3, 3, 3, 3],
    // 章別の傷薬所持数(1人あたり)
    potionHeal: 12,
    // 傷薬の回復量
    story: "orig",
    // ADV: orig=原版の会話を再生 / none=再生しない
    fionaZoc: false,
    // フィオナ(chars の zoc: true のキャラ)の常時ZOC。項目が無い旧JSONは false
    selfHeal: false
    // 杖持ち(エリス)が自分自身を回復できる。項目が無い旧JSONは false
  };
  const DEFAULT_EXP = {
    killBase: 40,
    killLvCoef: 5,
    killMin: 12,
    killMax: 80,
    bossBonus: 30,
    // 撃破時
    hitBase: 12,
    hitLvCoef: 2,
    hitMin: 4,
    hitMax: 30,
    // ダメージを与えた時
    miss: 1,
    // ダメージを与えられなかった時
    heal: 22,
    // 杖で回復した時
    activeRate: 100,
    counterRate: 100,
    // 能動攻撃時・反撃時の倍率(%)
    maxLv: 20
  };
  const legacyPassives = {
    banner: { range: 2, value: 10 },
    shield: { chance: 30, reduce: 50 },
    prayer: { heal: 3 },
    snipe: { value: 15 },
    crit: { value: 15 },
    focus: { value: 3 }
  };
  const PASSIVE_DEFAULTS = {
    ...legacyPassives,
    snipeCrit: { value: 15 },
    evade: { value: 15 }
  };
  function passiveDesc(p) {
    if (!p) return "";
    switch (p.id) {
      case "banner":
        return `周囲${p.range}マスの味方の命中・回避+${p.value}`;
      case "shield":
        return `${p.chance}%の確率${p.magicChance !== void 0 ? `(魔法は${p.magicChance}%)` : ""}で受けるダメージを${p.reduce}%軽減${p.adjDef || p.adjRes ? `。隣接する味方の${[p.adjDef ? `守備+${p.adjDef}` : "", p.adjRes ? `魔防+${p.adjRes}` : ""].filter(Boolean).join("・")}` : ""}`;
      case "prayer":
        return `自軍ターン開始時、隣接する味方のHPを${p.heal}回復`;
      case "snipeCrit":
        return `自分から攻撃した時、必殺+${p.value}`;
      case "evade":
        return `敵から攻撃された時、敵の命中−${p.value}`;
      case "snipe":
        return `自分から攻撃した時、命中+${p.value}`;
      case "crit":
        return `必殺率+${p.value}`;
      case "focus":
        return `自分から攻撃した時、ダメージ+${p.value}`;
      default:
        return "";
    }
  }
  const ORIG_ORDER = ["liese", "brigitte", "fiona", "sylvie", "tsubaki", "noelle"];
  function origChars() {
    const out = {};
    const joinStage = {};
    BASE.STAGES.forEach((s, i) => s.join.forEach((id) => {
      joinStage[id] = i + 1;
    }));
    for (const id of ORIG_ORDER) {
      const c = BASE.CHARS[id], ws = c.weapons.map((k) => BASE.WEAPONS[k]);
      const range = [ws[0].rmin, ws[0].rmax];
      out[id] = {
        name: c.name,
        cls: c.cls,
        asset: id,
        origId: id,
        lord: !!c.lord,
        armor: !!c.armor,
        zoc: id === "brigitte",
        joinStage: joinStage[id],
        joinLv: c.lv,
        joinExp: 0,
        baseLv: c.lv,
        base: c.base.slice(),
        grow: c.grow.slice(),
        mov: c.mov,
        range,
        counter: range.slice(),
        weapons: ws.map((w) => {
          const o = { name: w.name, type: w.type, mt: w.mt, hit: w.hit, crit: w.crit, magic: w.magic };
          if (w.rmin !== range[0] || w.rmax !== range[1]) {
            o.range = [w.rmin, w.rmax];
            o.counter = [w.rmin, w.rmax];
          }
          return o;
        }),
        passive: Object.assign({ id: c.skill, name: c.skillName }, PASSIVE_DEFAULTS[c.skill])
      };
    }
    return out;
  }
  function origStages() {
    const roster = [];
    return BASE.STAGES.map((s, i) => {
      s.join.forEach((id) => roster.push(id));
      const players = {};
      roster.forEach((id, k) => {
        if (s.players[k]) players[id] = s.players[k].slice();
      });
      const o = { objective: s.objective, players, enemies: clone$1(s.enemies), reinforce: clone$1(s.reinforce || []), stdLv: [1, 3, 5, 7, 9, 11][i] };
      if (s.turns) o.turns = s.turns;
      return o;
    });
  }
  function origBosses() {
    const o = {};
    for (const [id, b] of Object.entries(BASE.BOSSES)) o[id] = { lv: b.lv, stats: b.stats.slice(), mov: b.mov, weapon: b.weapon };
    return o;
  }
  function extBosses() {
    const o = {};
    for (const [id, b] of Object.entries(EXT.BOSSES)) o[id] = { lv: b.lv, stats: b.stats.slice(), mov: b.mov, weapon: b.weapon };
    return o;
  }
  function extClasses() {
    const o = {};
    for (const [id, c] of Object.entries(EXT.ENEMY_CLASSES)) o[id] = { base: c.base.slice(), grow: c.grow.slice(), mov: c.mov, weapons: c.weapons.slice() };
    return o;
  }
  function origClasses() {
    const o = {};
    for (const [id, c] of Object.entries(BASE.ENEMY_CLASSES)) o[id] = { base: c.base.slice(), grow: c.grow.slice(), mov: c.mov, weapons: c.weapons.slice() };
    return o;
  }
  function presetOrig() {
    return {
      schema: SCHEMA,
      preset: "orig_fable",
      label: "Fable版原本(比較基準)",
      title: "リリウム・サーガ",
      order: ORIG_ORDER.slice(),
      chars: origChars(),
      rules: clone$1(DEFAULT_RULES),
      exp: clone$1(DEFAULT_EXP),
      stages: origStages(),
      bosses: origBosses(),
      enemyClasses: origClasses()
    };
  }
  const ORIG_TO_GINKA = { liese: "lilia", sylvie: "mina", fiona: "eris", brigitte: "fiona", noelle: "serena", tsubaki: "celia" };
  const GINKA_ORDER = ["lilia", "mina", "eris", "fiona", "serena", "celia"];
  const GINKA_META = {
    lilia: { name: "リリア", cls: "剣士", joinStage: 1, joinLv: 1, passiveName: "指揮" },
    mina: { name: "ミーナ", cls: "弓使い", joinStage: 1, joinLv: 1, passiveName: "狙撃" },
    eris: { name: "エリス", cls: "癒し手", joinStage: 2, joinLv: 2, passiveName: "祈り" },
    fiona: { name: "フィオナ", cls: "盾騎士", joinStage: 3, joinLv: 4, passiveName: "大盾" },
    serena: { name: "セレナ", cls: "魔道士", joinStage: 4, joinLv: 6, passiveName: "魔力集中" },
    celia: { name: "セリア", cls: "技巧剣士", joinStage: 5, joinLv: 8, passiveName: "見切り" }
  };
  function presetGinka() {
    const o = presetOrig(), oc = o.chars, chars = {};
    for (const [oid, gid] of Object.entries(ORIG_TO_GINKA)) {
      const c = oc[oid], m = GINKA_META[gid];
      chars[gid] = Object.assign(c, { name: m.name, cls: m.cls, joinStage: m.joinStage, joinLv: m.joinLv, joinExp: 0 });
      c.passive.name = m.passiveName;
    }
    const P = (i, players, enemies, reinforce) => {
      o.stages[i].players = players;
      if (enemies) o.stages[i].enemies = enemies;
      if (reinforce) o.stages[i].reinforce = reinforce;
    };
    P(
      0,
      { lilia: [2, 5], mina: [1, 5] },
      [["bandit", 1, 7, 3, "c"], ["bandit", 1, 10, 8, "g"], ["archer", 1, 12, 6, "g"], ["bandit", 1, 12, 2, "g"], ["garda", 0, 14, 2, "b"]],
      []
    );
    P(
      1,
      { lilia: [1, 5], mina: [0, 4], eris: [0, 5] },
      [["merc", 2, 6, 3, "c"], ["bandit", 2, 8, 5, "g"], ["archer", 2, 9, 2, "g"], ["merc", 3, 11, 6, "g"], ["bandit", 3, 12, 3, "g"], ["archer", 3, 13, 5, "g"], ["vera", 0, 14, 1, "b"]],
      [{ turn: 5, units: [["bandit", 2, 4, 10, "c"]] }]
    );
    P(
      2,
      { lilia: [5, 4], fiona: [6, 4], mina: [5, 3], eris: [4, 4] },
      [["soldier", 4, 11, 4, "c"], ["soldier", 4, 12, 3, "c"], ["archer", 4, 13, 4, "c"], ["merc", 4, 10, 9, "c"]],
      [
        { turn: 2, units: [["soldier", 4, 15, 4, "c"], ["armor", 4, 15, 5, "c"]] },
        { turn: 4, units: [["merc", 4, 15, 10, "c"], ["mage", 4, 15, 3, "c"]] },
        { turn: 5, units: [["ceres", 0, 15, 4, "c"], ["soldier", 5, 15, 5, "c"]] },
        { turn: 7, units: [["soldier", 5, 15, 4, "c"]] }
      ]
    );
    P(
      3,
      { lilia: [1, 4], fiona: [2, 4], mina: [1, 5], eris: [0, 4], serena: [1, 3] },
      [["armor", 6, 8, 2, "g"], ["armor", 6, 9, 7, "g"], ["archer", 6, 9, 3, "g"], ["soldier", 6, 9, 4, "c"], ["mage", 6, 10, 5, "g"], ["soldier", 7, 11, 4, "g"], ["merc", 6, 12, 7, "c"], ["merc", 7, 13, 5, "g"], ["mage", 7, 11, 1, "g"], ["armor", 7, 14, 4, "g"], ["morgana", 0, 14, 1, "b"]]
    );
    P(4, { lilia: [1, 4], fiona: [2, 4], eris: [0, 4], mina: [1, 5], serena: [1, 3], celia: [0, 3] });
    P(5, { lilia: [7, 8], fiona: [8, 8], eris: [7, 9], mina: [6, 9], celia: [6, 8], serena: [8, 9] });
    o.preset = "ginka_base";
    o.label = "銀花戦記 基準版";
    o.title = "銀花戦記 第一部";
    o.order = GINKA_ORDER.slice();
    o.chars = {};
    GINKA_ORDER.forEach((id) => {
      o.chars[id] = chars[id];
    });
    o.bosses.vera = { lv: 5, stats: [30, 8, 9, 9, 5, 3], mov: 5, weapon: "sword1" };
    o.rules.story = "none";
    o.rules.fionaZoc = true;
    o.rules.selfHeal = true;
    return o;
  }
  function presetGinkaPatch() {
    const o = presetGinka();
    o.preset = "ginka_patch_v1";
    o.label = "銀花戦記 検証候補 v1(味方必中・敵必殺なし・能動のみ追撃)";
    Object.assign(o.rules, { playerSureHit: true, enemyCrit: false, doubleMode: "active" });
    return o;
  }
  const PRESETS = { orig_fable: presetOrig, ginka_base: presetGinka, ginka_patch_v1: presetGinkaPatch };
  const PRESET_LABELS = { orig_fable: "orig_fable — Fable版原本", ginka_base: "ginka_base — 銀花戦記 基準版", ginka_patch_v1: "ginka_patch_v1 — 検証候補", custom: "custom — 自由編集" };
  const preset = (name) => PRESETS[name]();
  const isInt = (v) => typeof v === "number" && Number.isInteger(v);
  const isNum = (v) => typeof v === "number" && Number.isFinite(v);
  function validate(input) {
    const errors = [];
    const E = (m) => errors.push(m);
    if (!input || typeof input !== "object" || Array.isArray(input)) return { ok: false, errors: ["設定がオブジェクトではありません"], cfg: null };
    let src = input;
    if (src.config && src.kind) src = src.config;
    const cfg = clone$1(src);
    if (cfg.schema === void 0) E("schema(設定スキーマのバージョン)がありません");
    else if (cfg.schema > SCHEMA) E(`schema ${cfg.schema} はこのアプリ(schema ${SCHEMA})より新しい設定です`);
    cfg.schema = SCHEMA;
    cfg.preset = typeof cfg.preset === "string" ? cfg.preset : "custom";
    cfg.rules = Object.assign(clone$1(DEFAULT_RULES), cfg.rules || {});
    cfg.exp = Object.assign(clone$1(DEFAULT_EXP), cfg.exp || {});
    const r = cfg.rules, x = cfg.exp;
    const oneOf = (obj, k, list, where) => {
      if (!list.includes(obj[k])) E(`${where}.${k} は ${list.join(" / ")} のいずれか(現在: ${JSON.stringify(obj[k])})`);
    };
    const bool = (obj, k, where) => {
      if (typeof obj[k] !== "boolean") E(`${where}.${k} は true / false`);
    };
    const int = (obj, k, lo, hi, where) => {
      if (!isInt(obj[k]) || obj[k] < lo || obj[k] > hi) E(`${where}.${k} は ${lo}〜${hi} の整数(現在: ${JSON.stringify(obj[k])})`);
    };
    const num = (obj, k, lo, hi, where) => {
      if (!isNum(obj[k]) || obj[k] < lo || obj[k] > hi) E(`${where}.${k} は ${lo}〜${hi} の数値(現在: ${JSON.stringify(obj[k])})`);
    };
    if (r.weaponMight !== void 0) oneOf(r, "weaponMight", ["equip", "milestone"], "rules");
    const bonusList = (obj, n, where) => {
      if (obj.powBonus !== void 0 && (!Array.isArray(obj.powBonus) || obj.powBonus.length !== n || obj.powBonus.some((v) => typeof v !== "number" || !isInt(v) || v < 0 || v > 99)))
        E(`${where}.powBonus は 0〜99 の整数 ${n} 個(節目ごとの攻撃力の加算)`);
    };
    oneOf(r, "doubleMode", ["both", "active", "none"], "rules");
    int(r, "doubleSpd", 1, 99, "rules");
    ["playerDouble", "enemyDouble", "playerSureHit", "playerEvade", "playerCrit", "enemyCrit", "triangle", "autoWeapon", "healPassive", "shieldPassive", "fionaZoc", "selfHeal"].forEach((k) => bool(r, k, "rules"));
    for (const k of ["art", "flank", "link", "support", "combo", "guardSwap", "art2", "combo2"]) if (r[k] !== void 0) bool(r, k, "rules");
    if (r.camelliaCap === null) delete r.camelliaCap;
    else if (r.camelliaCap !== void 0) int(r, "camelliaCap", 0, 9, "rules");
    num(r, "critMult", 1, 10, "rules");
    oneOf(r, "critOrder", ["after", "before"], "rules");
    oneOf(r, "growth", ["random", "fixed"], "rules");
    oneOf(r, "lose", ["lord", "all"], "rules");
    oneOf(r, "story", ["orig", "none"], "rules");
    int(r, "potionHeal", 0, 99, "rules");
    const ext = extended(cfg), N = ext ? cfg.stages.length : NSTAGE, WP = ext ? ALL_WEAPONS : BASE.WEAPONS;
    if (!Array.isArray(r.potionCount) || r.potionCount.length !== N) E(`rules.potionCount は ${N} 個の配列`);
    else r.potionCount.forEach((v, i) => {
      if (!isInt(v) || v < 0 || v > 9) E(`rules.potionCount[${i}] は 0〜9 の整数`);
    });
    ["killBase", "killMin", "killMax", "bossBonus", "hitBase", "hitMin", "hitMax", "miss", "heal"].forEach((k) => int(x, k, 0, 999, "exp"));
    ["killLvCoef", "hitLvCoef"].forEach((k) => num(x, k, 0, 50, "exp"));
    ["activeRate", "counterRate"].forEach((k) => num(x, k, 0, 500, "exp"));
    int(x, "maxLv", 1, 99, "exp");
    if (x.killMin > x.killMax) E("exp.killMin が killMax を超えています");
    if (x.hitMin > x.hitMax) E("exp.hitMin が hitMax を超えています");
    const range = (a, where) => {
      if (!Array.isArray(a) || a.length !== 2 || !isInt(a[0]) || !isInt(a[1]) || a[0] < 1 || a[1] > 9 || a[0] > a[1]) {
        E(`${where} は [最小, 最大](1〜9、最小≦最大)`);
        return false;
      }
      return true;
    };
    if (!cfg.chars || typeof cfg.chars !== "object") E("chars がありません");
    else {
      const ids = Object.keys(cfg.chars);
      if (!Array.isArray(cfg.order)) cfg.order = ids;
      cfg.order = cfg.order.filter((id) => cfg.chars[id]);
      ids.forEach((id) => {
        if (!cfg.order.includes(id)) cfg.order.push(id);
      });
      let lords = 0;
      for (const id of ids) {
        const c = cfg.chars[id], w = `chars.${id}`;
        if (!c || typeof c !== "object") {
          E(`${w} が不正`);
          continue;
        }
        if (typeof c.name !== "string" || !c.name) E(`${w}.name がありません`);
        bonusList(c, 3, w);
        c.cls = c.cls || "";
        c.asset = c.asset || id;
        c.lord = !!c.lord;
        c.armor = !!c.armor;
        if (c.lord) lords++;
        c.zoc = c.zoc === void 0 ? c.origId === "brigitte" : !!c.zoc;
        if (c.joinExp === void 0) c.joinExp = 0;
        if (c.baseLv === void 0) c.baseLv = c.joinLv;
        int(c, "joinStage", 1, N, w);
        int(c, "joinLv", 1, x.maxLv, w);
        int(c, "joinExp", 0, 99, w);
        int(c, "baseLv", 1, x.maxLv, w);
        int(c, "mov", 1, 15, w);
        if (isInt(c.joinLv) && isInt(c.baseLv) && c.baseLv > c.joinLv) E(`${w}.baseLv(能力値の基準レベル)が joinLv(加入時レベル)を超えています`);
        if (c.levelStats !== void 0) {
          if (!c.levelStats || typeof c.levelStats !== "object" || Array.isArray(c.levelStats)) E(`${w}.levelStats は { "Lv": [HP, 攻撃, 技, 速さ, 防御, 魔防] } の形`);
          else for (const [k, v] of Object.entries(c.levelStats)) {
            const L = Number(k);
            if (!isInt(L) || String(L) !== k || L <= c.baseLv || L > x.maxLv) E(`${w}.levelStats のレベル ${k} は、基準レベル(baseLv)より上で最大レベル以下の整数`);
            if (!Array.isArray(v) || v.length !== 6 || v.some((n, i) => !isInt(n) || n < (i === 0 ? 1 : 0) || n > (i === 0 ? 999 : 99))) E(`${w}.levelStats[${k}] は [HP, 攻撃, 技, 速さ, 防御, 魔防] の整数6個`);
          }
        }
        for (const k of ["base", "grow"]) {
          if (!Array.isArray(c[k]) || c[k].length !== 6) {
            E(`${w}.${k} は [HP, 攻撃, 技, 速さ, 防御, 魔防] の6個`);
            continue;
          }
          c[k].forEach((v, i) => {
            const hi = k === "grow" ? 300 : i === 0 ? 999 : 99, lo = k === "base" && i === 0 ? 1 : 0;
            if (!isInt(v) || v < lo || v > hi) E(`${w}.${k}[${i}](${BASE.STAT_NAMES[i]})は ${lo}〜${hi} の整数`);
          });
        }
        range(c.range, `${w}.range(能動射程)`);
        if (!c.counter && c.range) c.counter = c.range.slice();
        range(c.counter, `${w}.counter(反撃射程)`);
        if (!Array.isArray(c.weapons) || c.weapons.length !== 3) E(`${w}.weapons は3段階ぶんの配列`);
        else c.weapons.forEach((wp, i) => {
          const ww = `${w}.weapons[${i}]`;
          if (!wp || typeof wp.name !== "string") {
            E(`${ww}.name がありません`);
            return;
          }
          oneOf(wp, "type", ["sword", "lance", "axe", "bow", "magic", "staff"], ww);
          int(wp, "mt", 0, 99, ww);
          int(wp, "hit", 0, 200, ww);
          int(wp, "crit", 0, 100, ww);
          wp.magic = !!wp.magic;
          if (wp.range) range(wp.range, `${ww}.range`);
          if (wp.counter) range(wp.counter, `${ww}.counter`);
        });
        if (c.passive) {
          const pd = PASSIVE_DEFAULTS[c.passive.id];
          if (!pd) E(`${w}.passive.id は ${Object.keys(r.weaponMight === void 0 ? legacyPassives : PASSIVE_DEFAULTS).join(" / ")} のいずれか`);
          else {
            c.passive = Object.assign({}, pd, c.passive);
            Object.keys(pd).forEach((k) => num(c.passive, k, 0, 100, `${w}.passive`));
            if (c.passive.id === "shield" && c.passive.magicChance !== void 0) num(c.passive, "magicChance", 0, 100, `${w}.passive`);
            for (const k of ["adjDef", "adjRes"]) if (c.passive.id === "shield" && c.passive[k] !== void 0) num(c.passive, k, 0, 99, `${w}.passive`);
          }
        }
      }
      if (lords !== 1) E(`主人公(lord: true)は1人だけにしてください(現在 ${lords} 人)`);
      const lord = ids.find((id) => cfg.chars[id] && cfg.chars[id].lord);
      if (lord && cfg.chars[lord].joinStage !== 1) E("主人公の joinStage は 1 にしてください");
    }
    cfg.bosses = Object.assign(origBosses(), ext ? extBosses() : {}, cfg.bosses || {});
    cfg.enemyClasses = Object.assign(origClasses(), ext ? extClasses() : {}, cfg.enemyClasses || {});
    const stat6 = (a, where) => {
      if (!Array.isArray(a) || a.length !== 6 || a.some((v) => !isNum(v) || v < 0)) E(`${where} は6個の数値`);
    };
    for (const [id, b] of Object.entries(cfg.bosses)) {
      if (!BASE.BOSSES[id] && !(ext && EXT.BOSSES[id])) {
        E(`bosses.${id}: 未知のボスID`);
        continue;
      }
      stat6(b.stats, `bosses.${id}.stats`);
      int(b, "lv", 1, 99, `bosses.${id}`);
      int(b, "mov", 0, 15, `bosses.${id}`);
      if (!WP[b.weapon]) E(`bosses.${id}.weapon: 未知の武器 ${b.weapon}`);
    }
    for (const [id, c] of Object.entries(cfg.enemyClasses)) {
      bonusList(c, 2, `enemyClasses.${id}`);
      if (!BASE.ENEMY_CLASSES[id] && !(ext && EXT.ENEMY_CLASSES[id])) {
        E(`enemyClasses.${id}: 未知の兵種`);
        continue;
      }
      stat6(c.base, `enemyClasses.${id}.base`);
      stat6(c.grow, `enemyClasses.${id}.grow`);
      int(c, "mov", 0, 15, `enemyClasses.${id}`);
      if (!Array.isArray(c.weapons) || c.weapons.length !== 2 || c.weapons.some((k) => !WP[k])) E(`enemyClasses.${id}.weapons は既存の武器ID 2個`);
    }
    if (!Array.isArray(cfg.stages) || cfg.stages.length !== NSTAGE && !ext) E(Array.isArray(cfg.stages) && cfg.stages.length > NSTAGE_MAX ? `stages は ${NSTAGE_MAX} 個までの配列` : `stages は ${NSTAGE} 個の配列`);
    else if (cfg.chars) cfg.stages.forEach((sc, i) => {
      const w = `stages[${i}](第${i + 1}話)`;
      if (!sc || typeof sc !== "object") {
        E(`${w} が不正`);
        return;
      }
      let map = baseStage(i).map;
      if (sc.map !== void 0) {
        const ok = Array.isArray(sc.map) && sc.map.length >= 4 && sc.map.length <= MAP_MAX && sc.map.every((r2) => typeof r2 === "string" && r2.length === sc.map[0].length && r2.length >= 4 && r2.length <= MAP_MAX && [...r2].every((ch) => BASE.TERRAIN[ch]));
        if (ok) map = sc.map;
        else E(`${w}.map は、同じ長さの文字列の配列(縦横4〜${MAP_MAX}マス、既知の地形の文字だけ)`);
      }
      const MW = map[0].length, MH = map.length;
      if (sc.enemyLvUp !== void 0) int(sc, "enemyLvUp", 0, 30, w);
      oneOf(sc, "objective", ["rout", "boss", "survive", "seize"], w);
      if (sc.objective === "survive") int(sc, "turns", 1, 99, w);
      if (sc.stdLv === void 0) sc.stdLv = i < NSTAGE ? [1, 3, 5, 7, 9, 11][i] : baseStage(i).stdLv;
      int(sc, "stdLv", 1, x.maxLv, w);
      sc.reinforce = sc.reinforce || [];
      const seen = /* @__PURE__ */ new Set();
      const pos = (px, py, what, unique) => {
        if (!isInt(px) || !isInt(py) || px < 0 || py < 0 || px >= MW || py >= MH) {
          E(`${w}: ${what} の座標 (${px},${py}) がマップ外`);
          return;
        }
        if (BASE.TERRAIN[map[py][px]].cost >= 99) E(`${w}: ${what} (${px},${py}) は進入できない地形`);
        if (unique) {
          const k = px + "," + py;
          if (seen.has(k)) E(`${w}: (${px},${py}) に複数のユニットが重なっています`);
          seen.add(k);
        }
      };
      if (!sc.players || typeof sc.players !== "object") E(`${w}.players がありません`);
      else for (const id of Object.keys(cfg.chars)) {
        const c = cfg.chars[id];
        if (!c || !(c.joinStage <= i + 1)) continue;
        const p = sc.players[id];
        if (!Array.isArray(p)) E(`${w}.players に ${id} の初期位置がありません`);
        else pos(p[0], p[1], id, true);
      }
      const enemy = (e, what, unique) => {
        if (!Array.isArray(e) || e.length < 5) {
          E(`${w}: ${what} は [兵種, Lv, x, y, AI]`);
          return false;
        }
        if (!cfg.bosses[e[0]] && !cfg.enemyClasses[e[0]]) E(`${w}: ${what} の兵種 ${e[0]} は未定義`);
        if (!cfg.bosses[e[0]] && (!isInt(e[1]) || e[1] < 1 || e[1] > 99)) E(`${w}: ${what} の Lv が不正`);
        if (!["c", "g", "b"].includes(e[4])) E(`${w}: ${what} の AI は c(突撃)/ g(待ち伏せ)/ b(不動)`);
        pos(e[2], e[3], what, unique);
        return true;
      };
      if (!Array.isArray(sc.enemies)) E(`${w}.enemies がありません`);
      else sc.enemies.forEach((e, k) => enemy(e, `enemies[${k}]`, true));
      sc.reinforce.forEach((rf, k) => {
        if (!rf || !isInt(rf.turn) || !Array.isArray(rf.units)) {
          E(`${w}.reinforce[${k}] は {turn, units}`);
          return;
        }
        rf.units.forEach((e, j) => enemy(e, `reinforce[${k}].units[${j}]`, false));
      });
      if ((sc.objective === "boss" || sc.objective === "seize") && Array.isArray(sc.enemies) && !sc.enemies.concat(...sc.reinforce.map((rf) => rf.units || [])).some((e) => cfg.bosses[e[0]])) E(`${w}: 勝利条件が ${sc.objective} なのにボスが配置されていません`);
      if (sc.objective === "seize" && !map.some((row) => row.includes("T"))) E(`${w}: このマップには玉座がないため seize は使えません`);
      if (sc.testRoster && !Array.isArray(sc.testRoster)) E(`${w}.testRoster は配列`);
    });
    return { ok: !errors.length, errors, cfg };
  }
  function buildGameData(input) {
    const v = validate(input);
    if (!v.ok || !v.cfg) throw new Error("設定に問題があります:\n" + v.errors.join("\n"));
    const cfg = v.cfg;
    const CHARS2 = {};
    for (const id of cfg.order) {
      const c = cfg.chars[id], p = c.passive || null;
      CHARS2[id] = Object.assign({}, c, {
        lv: c.joinLv,
        skill: p ? p.id : null,
        skillName: p ? p.name || p.id : "",
        skillDesc: passiveDesc(p),
        weapons: c.weapons.map((w) => {
          const r = w.range || c.range, cr = w.counter || c.counter;
          return { name: w.name, type: w.type, mt: w.mt, hit: w.hit, crit: w.crit, magic: !!w.magic, rmin: r[0], rmax: r[1], crmin: cr[0], crmax: cr[1] };
        })
      });
    }
    const ext = extended(cfg);
    const BOSSES2 = {};
    for (const [id, b] of Object.entries(BASE.BOSSES)) BOSSES2[id] = Object.assign({}, b, cfg.bosses[id]);
    if (ext) for (const [id, b] of Object.entries(EXT.BOSSES)) BOSSES2[id] = Object.assign({}, clone$1(b), cfg.bosses[id]);
    const ENEMY_CLASSES2 = {};
    for (const [id, c] of Object.entries(BASE.ENEMY_CLASSES)) ENEMY_CLASSES2[id] = Object.assign({}, c, cfg.enemyClasses[id]);
    if (ext) for (const [id, c] of Object.entries(EXT.ENEMY_CLASSES)) ENEMY_CLASSES2[id] = Object.assign({}, clone$1(c), cfg.enemyClasses[id]);
    const STAGES2 = cfg.stages.map((sc, i) => Object.assign({}, baseStage(i), sc, sc.map ? { paint: false } : {}, { join: cfg.order.filter((id) => cfg.chars[id].joinStage === i + 1) }));
    return {
      CFG: cfg,
      MAP_W: BASE.MAP_W,
      MAP_H: BASE.MAP_H,
      TERRAIN: BASE.TERRAIN,
      WEAPONS: ext ? ALL_WEAPONS : BASE.WEAPONS,
      STAT_NAMES: BASE.STAT_NAMES,
      STAT_KEYS: BASE.STAT_KEYS,
      CHAR_ORDER: cfg.order.slice(),
      CHARS: CHARS2,
      BOSSES: BOSSES2,
      ENEMY_CLASSES: ENEMY_CLASSES2,
      STAGES: STAGES2
    };
  }
  const ART_AREA = 2;
  const SANCTUARY_RATE = 0.5;
  const INFERNO_RATE = 0.7;
  const ARTS = {
    rally: { id: "rally", name: "銀花の号令", target: "ally", range: [1, ART_AREA], desc: `${ART_AREA}マス以内の行動済みの味方1人を、もう一度行動させる` },
    bulwark: { id: "bulwark", name: "不落の大盾", target: "self", desc: "次の敵フェイズの終わりまで、隣の味方への攻撃をすべて代わりに受け、大盾が必ず発動する" },
    sanctuary: { id: "sanctuary", name: "聖域の祈り", target: "self", desc: `${ART_AREA}マス以内の味方全員(自分を含む)のHPを、最大HPの${SANCTUARY_RATE * 100}%回復する` },
    meteor: { id: "meteor", name: "流星の矢", target: "enemy", range: [1, 4], desc: "射程1〜4。必ず当たり、反撃を受けない一撃(必殺・追撃なし)" },
    inferno: { id: "inferno", name: "紅蓮", target: "enemy", desc: `狙った敵と、その上下左右の敵に、通常の${INFERNO_RATE * 100}%の魔法ダメージ。必ず当たり、反撃を受けない(必殺・追撃なし)` },
    camellia: { id: "camellia", name: "紅椿", target: "enemy", desc: "必ず当たり、必ず必殺になる一撃(追撃なし。反撃は受ける)" }
  };
  const FLANK_HIT = 10, FLANK_DMG = 2;
  const LINK_RATE = 0.5;
  const SUPPORT_RANGE = 2, SUPPORT_STEP = 5, SUPPORT_MAX = 3;
  const SUPPORT_PTS = 3;
  const supportStartRank = (stageIdx) => Math.min(2, Math.floor(stageIdx / 5));
  const COMBO_NAMES = {
    "fiona|lilia": "白銀の誓剣",
    "lilia|mina": "銀花流星",
    "eris|lilia": "祈りの剣",
    "lilia|serena": "紅銀の閃光",
    "lilia|rosa": "双花の剣舞",
    "fiona|mina": "盾越しの射",
    "eris|fiona": "聖盾",
    "mina|serena": "星火の雨",
    "rosa|serena": "紅蓮椿",
    "mina|rosa": "疾風の連撃"
  };
  const comboName = (a, b) => COMBO_NAMES[[a, b].sort().join("|")] || "双花の連撃";
  const GUARD_SWAP_CHANCE = 25;
  const ART_BY_PASSIVE = {
    banner: "rally",
    shield: "bulwark",
    prayer: "sanctuary",
    snipeCrit: "meteor",
    snipe: "meteor",
    focus: "inferno",
    evade: "camellia",
    crit: "camellia"
  };
  const CANTO_MOV = 2;
  const AREA2 = 2;
  const INFERNO2_RATE = 0.7;
  const ART2 = {
    rally: { id: "rally", name: "銀花の号令", pick: "ally", group: "support", desc: "2マス以内の行動済みの味方1人を、もう一度行動させる(自分は対象外。対象の奥義は戻らない)" },
    meteor: { id: "meteor2", name: "流星一閃", pick: "enemy", group: "attack", desc: "射程1〜4の敵1体に、必ず当たり、必ず必殺(必殺のダメージ)。反撃・追撃なし。攻撃後に移動力2まで再移動できる" },
    sanctuary: { id: "sanctuary", name: "聖域の祈り", pick: "self", group: "heal", desc: "2マス以内の味方全員(自分を含む)のHPを、最大HPの50%回復する。範囲にHPの減った味方がいる時だけ" },
    bulwark: { id: "bulwark2", name: "不落の白百合", pick: "self", group: "guard", desc: "次の敵フェイズの終わりまで、隣の味方への敵の攻撃をすべて代わりに受け、大盾が必ず発動する(反撃は反撃射程に入っている時だけ)" },
    inferno: { id: "inferno2", name: "紅蓮の魔方陣", pick: "tile", group: "attack", desc: "射程内のマス(敵がいなくてもよい)を中心に、その上下左右の5マスの敵全員に通常の70%の魔法ダメージ。必ず当たり、反撃・必殺・追撃なし" },
    camellia: { id: "camellia2", name: "紅椿", pick: "self", group: "guard", desc: "構え。次の敵フェイズの終わりまで、反撃できる距離から受ける攻撃を必ず回避し、最初の反撃が必ず必殺になる" }
  };
  const C = (id, a, b, origin, name, pick, group, desc) => ({ id, pair: [a, b], origin, name, pick, group, desc });
  const COMBO2 = [
    C("C01", "lilia", "mina", "mina", "銀花流星", "enemy", "attack", "ミーナが射程1〜4の敵に100%の射撃。リリアが相手の隣へ踏み込み、150%の斬撃"),
    C("C02", "lilia", "eris", "lilia", "祈りの剣", "enemy", "support", "リリアが150%の攻撃。エリスがリリアを全回復し、リリアはもう一度行動できる"),
    C("C03", "lilia", "fiona", "lilia", "白銀の誓剣", "enemy", "guard", "リリアが150%、フィオナが100%の攻撃。次の敵フェイズの終わりまで、フィオナが隣のリリアをかばい、大盾が必ず発動する"),
    C("C04", "lilia", "serena", "lilia", "紅銀の閃光", "enemy", "attack", "リリアが150%の攻撃。続けて、相手のいたマスを中心とする十字の範囲に、セレナが80%の魔法攻撃"),
    C("C05", "lilia", "rosa", "lilia", "双花の剣舞", "enemy", "attack", "リリアとローザが交互に2回ずつ、75%の攻撃を計4回"),
    C("C06", "mina", "eris", "mina", "花露の便り", "ally", "heal", "ミーナから1〜5マスの味方1人を全回復し、その上下左右の味方を最大HPの50%回復する"),
    C("C07", "mina", "fiona", "mina", "盾越しの流星", "enemy", "attack", "ミーナが射程2〜6の敵に180%の狙撃"),
    C("C08", "mina", "serena", "mina", "星火の雨", "tile", "attack", "ミーナから2〜4マスのマス(敵がいなくてもよい)を中心に、3×3の範囲の敵全員に、ミーナの物理50%とセレナの魔法50%"),
    C("C09", "mina", "rosa", "rosa", "風舞う紅椿", "enemy", "attack", "ミーナが100%の射撃、ローザが必ず必殺の攻撃。攻撃後、ローザは移動力2まで再移動できる"),
    C("C10", "eris", "fiona", "eris", "白百合の聖域", "self", "guard", "エリスから2マス以内の味方全員を50%回復し、フィオナが「不落の白百合」を発動する"),
    C("C11", "eris", "serena", "eris", "春風の花園", "self", "heal", "エリスから4マス以内の味方全員を60%回復する。範囲にHPの減った味方がいる時だけ"),
    C("C12", "eris", "rosa", "eris", "椿の見守る庭", "self", "guard", "エリスから2マス以内の味方全員を50%回復。次の敵フェイズの終わりまで、隣のローザがエリスへの攻撃を代わりに受け、必ず回避する"),
    C("C13", "fiona", "serena", "fiona", "紅蓮の城壁", "self", "guard", "フィオナが「不落の白百合」を発動。フィオナ(とかばった味方)を攻撃した敵に、セレナが100%の魔法で反撃する"),
    C("C14", "fiona", "rosa", "fiona", "白百合と紅椿", "self", "guard", "フィオナが「不落の白百合」を発動。フィオナが攻撃を受け止め、ローザが必ず必殺の反撃をする"),
    C("C15", "serena", "rosa", "rosa", "紅蓮椿", "enemy", "attack", "ローザが必ず必殺の攻撃。続けて、相手のいたマスを中心とする十字の範囲に、セレナが100%の魔法攻撃")
  ];
  const BY_PAIR = new Map(COMBO2.map((d) => [[...d.pair].sort().join("|"), d]));
  const combo2Of = (a, b) => BY_PAIR.get([a, b].sort().join("|")) || null;
  const TECH2 = Object.fromEntries([...Object.values(ART2), ...COMBO2].map((d) => [d.id, d]));
  const key = (x, y) => x + "," + y;
  const dist = (ax, ay, bx, by) => Math.abs(ax - bx) + Math.abs(ay - by);
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  function makeRng(seed) {
    let a = seed >>> 0 || 1;
    const f = function() {
      a = a + 1831565813 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
    f.getState = () => a;
    f.setState = (s) => {
      a = s | 0;
    };
    return f;
  }
  const TRI = { sword: "axe", axe: "lance", lance: "sword" };
  function triangle(a, b) {
    if (TRI[a] === b) return 1;
    if (TRI[b] === a) return -1;
    return 0;
  }
  function createCore(S2) {
    const R = () => S2.CFG.rules, X = () => S2.CFG.exp;
    const milestone = () => R().weaponMight === "milestone";
    const bonusAt = (c, tier) => {
      var _a, _b;
      return milestone() ? (_b = (_a = c.powBonus) == null ? void 0 : _a[tier]) != null ? _b : 0 : 0;
    };
    const atkBase = (u) => {
      var _a;
      return u.pow + (milestone() ? (_a = u.bonus) != null ? _a : 0 : u.weapon.mt);
    };
    const tierFor = (stageIdx) => R().autoWeapon ? Math.min(2, Math.floor(stageIdx / 2)) : 0;
    const fixedBonus = (c, i, lv) => {
      var _a;
      const t = (_a = c.levelStats) == null ? void 0 : _a[lv];
      return t && c.base ? t[i] - c.base[i] : Math.floor(c.grow[i] * Math.max(0, lv - c.baseLv) / 100);
    };
    const statsAt = (id, lv) => {
      const c = S2.CHARS[id];
      return c.base.map((b, i) => b + fixedBonus(c, i, lv));
    };
    function newRosterEntry(id, lv, exp) {
      const c = S2.CHARS[id];
      if (lv === void 0) {
        lv = c.joinLv;
        exp = c.joinExp;
      }
      const s = statsAt(id, lv);
      return { id, lv, exp: exp || 0, maxhp: s[0], pow: s[1], skl: s[2], spd: s[3], def: s[4], res: s[5] };
    }
    function joinRoster(roster, stageIdx) {
      const added = [];
      for (const id of S2.CHAR_ORDER) if (S2.CHARS[id].joinStage <= stageIdx + 1 && !roster.find((r) => r.id === id)) {
        roster.push(newRosterEntry(id));
        added.push(id);
      }
      return added;
    }
    function standardRoster(stageIdx) {
      const stage = S2.STAGES[stageIdx], n = stageIdx + 1, out = [];
      for (const id of S2.CHAR_ORDER) {
        const c = S2.CHARS[id];
        if (c.joinStage > n) continue;
        const o = (stage.testRoster || []).find((t) => t.id === id) || {};
        const lv = o.lv !== void 0 ? o.lv : c.joinStage === n ? c.joinLv : Math.max(c.joinLv, stage.stdLv);
        const r = newRosterEntry(id, lv, o.exp !== void 0 ? o.exp : c.joinStage === n ? c.joinExp : 0);
        S2.STAT_KEYS.forEach((k) => {
          const v = o[k];
          if (v !== void 0) r[k] = v;
        });
        out.push(r);
      }
      return out;
    }
    function playerUnit(r, tier, pos, stageIdx) {
      const c = S2.CHARS[r.id];
      return {
        uid: r.id,
        id: r.id,
        team: "player",
        name: c.name,
        cls: c.cls,
        sprite: c.asset,
        portrait: c.asset,
        lv: r.lv,
        exp: r.exp,
        maxhp: r.maxhp,
        hp: r.maxhp,
        pow: r.pow,
        skl: r.skl,
        spd: r.spd,
        def: r.def,
        res: r.res,
        mov: c.mov,
        weapon: c.weapons[tier],
        ...milestone() && { bonus: bonusAt(c, tier) },
        skill: c.skill,
        passive: c.passive || null,
        armor: !!c.armor,
        lord: !!c.lord,
        zoc: !!c.zoc,
        potions: R().potionCount[stageIdx],
        x: pos[0],
        y: pos[1],
        acted: false,
        alive: true
      };
    }
    const enemyWeapon = (k) => {
      const w = S2.WEAPONS[k];
      return Object.assign({}, w, { crmin: w.rmin, crmax: w.rmax });
    };
    function enemyUnit(st, e, stageIdx) {
      const [cid, lv, x, y, ai] = e;
      const aiName = { c: "charge", g: "guard", b: "boss" }[ai];
      const b = S2.BOSSES[cid];
      const uid = cid + "#" + ++st.eseq;
      if (b) {
        const s = b.stats;
        return {
          uid,
          id: cid,
          team: "enemy",
          name: b.name,
          cls: b.cls,
          sprite: b.sprite || cid,
          portrait: b.sprite || cid,
          boss: true,
          lv: b.lv,
          exp: 0,
          maxhp: s[0],
          hp: s[0],
          pow: s[1],
          skl: s[2],
          spd: s[3],
          def: s[4],
          res: s[5],
          mov: b.mov,
          weapon: enemyWeapon(b.weapon),
          ...milestone() && { bonus: 0 },
          armor: !!b.armor,
          ai: aiName,
          x,
          y,
          acted: false,
          alive: true
        };
      }
      const c = S2.ENEMY_CLASSES[cid];
      const up = st.stage.enemyLvUp || 0, elv = lv + up;
      const st6 = c.base.map((v, i) => Math.round(v + c.grow[i] * (elv - 1)));
      return {
        uid,
        id: cid,
        team: "enemy",
        name: c.name,
        cls: c.name,
        sprite: c.sprite,
        portrait: null,
        lv: elv,
        ...up ? { expLv: lv } : {},
        exp: 0,
        maxhp: st6[0],
        hp: st6[0],
        pow: st6[1],
        skl: st6[2],
        spd: st6[3],
        def: st6[4],
        res: st6[5],
        mov: c.mov,
        weapon: enemyWeapon(c.weapons[stageIdx >= 2 ? 1 : 0]),
        ...milestone() && { bonus: bonusAt(c, stageIdx >= 2 ? 1 : 0) },
        armor: !!c.armor,
        ai: aiName,
        x,
        y,
        acted: false,
        alive: true
      };
    }
    const terrain = (st, x, y) => x < 0 || y < 0 || x >= st.w || y >= st.h ? S2.TERRAIN["#"] : S2.TERRAIN[st.stage.map[y][x]];
    const unitAt = (st, x, y) => st.units.find((u) => u.alive && u.x === x && u.y === y) || null;
    const alive = (st, team) => st.units.filter((u) => u.alive && u.team === team);
    const lord = (st) => st.units.find((u) => u.lord);
    function freeTileNear(st, x, y) {
      for (let r = 0; r < 6; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (Math.abs(dx) + Math.abs(dy) !== r) continue;
        const tx = x + dx, ty = y + dy;
        if (terrain(st, tx, ty).cost < 99 && !unitAt(st, tx, ty)) return [tx, ty];
      }
      return null;
    }
    function createBattle(stageIdx, roster, seed) {
      const stage = S2.STAGES[stageIdx];
      const tier = tierFor(stageIdx);
      if (seed === void 0) seed = Math.floor(Math.random() * 2147483647);
      const st = { stageIdx, stage, turn: 1, phase: "player", units: [], bossDefeated: false, w: stage.map[0].length, h: stage.map.length, seed, rng: makeRng(seed), log: [], eseq: 0 };
      const lordId = S2.CHAR_ORDER.find((id) => S2.CHARS[id].lord);
      const deploy = roster.filter((r) => S2.CHARS[r.id] && S2.CHARS[r.id].joinStage <= stageIdx + 1).sort((a, b) => S2.CHAR_ORDER.indexOf(a.id) - S2.CHAR_ORDER.indexOf(b.id));
      for (const r of deploy) {
        let pos = stage.players[r.id];
        if (!pos || unitAt(st, pos[0], pos[1])) {
          const base = stage.players[lordId] || [0, 0];
          pos = freeTileNear(st, base[0], base[1]);
        }
        if (pos) st.units.push(playerUnit(r, tier, pos, stageIdx));
      }
      stage.enemies.forEach((e) => st.units.push(enemyUnit(st, e, stageIdx)));
      if (stageIdx > 0 && tier !== tierFor(stageIdx - 1)) for (const u of alive(st, "player")) {
        if (!milestone()) st.log.push({ type: "weapon", t: 1, unit: u.uid, weapon: u.weapon.name });
        else if (u.bonus !== bonusAt(S2.CHARS[u.id], tierFor(stageIdx - 1))) st.log.push({ type: "milestone", t: 1, unit: u.uid, bonus: u.bonus });
      }
      st.log.push({ type: "turn", t: 1, alive: alive(st, "player").map((u) => u.uid) });
      return st;
    }
    function moveCost(st, u, x, y) {
      const block = st.stage.enemyBlock;
      if (u.team === "enemy" && block && block.x === x && block.y === y) return Infinity;
      const t = terrain(st, x, y);
      if (t.cost >= 99 || t.noArmor && u.armor) return Infinity;
      return t.cost;
    }
    function zocTiles(st, team) {
      const set = /* @__PURE__ */ new Set();
      if (!R().fionaZoc) return set;
      for (const h of st.units) {
        if (!h.alive || !h.zoc || h.team === team) continue;
        for (const [dx, dy] of DIRS) {
          const x = h.x + dx, y = h.y + dy;
          if (terrain(st, x, y).cost < 99) set.add(key(x, y));
        }
      }
      return set;
    }
    function reachable(st, u, opts) {
      opts = opts || {};
      const maxMove = opts.unlimited ? 999 : u.mov;
      const zoc = opts.ignoreUnits ? null : zocTiles(st, u.team);
      const res = /* @__PURE__ */ new Map();
      res.set(key(u.x, u.y), { x: u.x, y: u.y, cost: 0, prev: null });
      const open = [{ x: u.x, y: u.y, cost: 0 }];
      while (open.length) {
        open.sort((a, b) => a.cost - b.cost);
        const cur = open.shift();
        if (cur.cost > res.get(key(cur.x, cur.y)).cost) continue;
        if (zoc && zoc.size && (cur.x !== u.x || cur.y !== u.y) && zoc.has(key(cur.x, cur.y))) continue;
        for (const [dx, dy] of DIRS) {
          const nx = cur.x + dx, ny = cur.y + dy;
          const c = moveCost(st, u, nx, ny);
          if (c === Infinity) continue;
          if (!opts.ignoreUnits) {
            const o = unitAt(st, nx, ny);
            if (o && o.team !== u.team) continue;
          }
          const nc = cur.cost + c;
          if (nc > maxMove) continue;
          const k = key(nx, ny);
          if (!res.has(k) || res.get(k).cost > nc) {
            res.set(k, { x: nx, y: ny, cost: nc, prev: key(cur.x, cur.y) });
            open.push({ x: nx, y: ny, cost: nc });
          }
        }
      }
      return res;
    }
    const canStop = (st, u, x, y) => {
      const o = unitAt(st, x, y);
      return !o || o === u;
    };
    function pathTo(reach, x, y) {
      const path = [];
      let k = key(x, y);
      while (k) {
        const n = reach.get(k);
        if (!n) break;
        path.unshift({ x: n.x, y: n.y });
        k = n.prev;
      }
      return path;
    }
    const inRange = (w, d) => d >= w.rmin && d <= w.rmax;
    function rangeTiles(st, x, y, w) {
      const out = [];
      for (let dy = -w.rmax; dy <= w.rmax; dy++) for (let dx = -w.rmax; dx <= w.rmax; dx++) {
        const d = Math.abs(dx) + Math.abs(dy), tx = x + dx, ty = y + dy;
        if (d >= w.rmin && d <= w.rmax && tx >= 0 && ty >= 0 && tx < st.w && ty < st.h) out.push({ x: tx, y: ty });
      }
      return out;
    }
    const passive = (u, id) => u.passive && u.passive.id === id ? u.passive : null;
    function aura(st, u, x, y) {
      if (u.team !== "player" || u.lord) return 0;
      const l = lord(st), p = l && passive(l, "banner");
      return p && l.alive && dist(x, y, l.x, l.y) <= p.range ? p.value : 0;
    }
    function guard(st, u, key2) {
      let best = 0;
      for (const g of st.units) {
        if (g === u || !g.alive || g.team !== u.team) continue;
        const p = passive(g, "shield"), v = p ? p[key2] : 0;
        if (v && dist(u.x, u.y, g.x, g.y) === 1) best = Math.max(best, v);
      }
      return best;
    }
    const flanked = (st, a, d) => !!R().flank && a.team === "player" && st.units.some((g) => g.alive && g !== a && g !== d && g.team === a.team && dist(g.x, g.y, d.x, d.y) === 1);
    const bondKey = (a, b) => [a.id, b.id].sort().join("|");
    function bond(st, a, b) {
      const bonds = st.bonds || (st.bonds = {}), k = bondKey(a, b);
      return bonds[k] || (bonds[k] = { rank: supportStartRank(st.stageIdx), pts: 0 });
    }
    function supportBonus(st, u, x, y) {
      if (!R().support || u.team !== "player") return 0;
      let best = 0;
      for (const g of st.units) if (g !== u && g.alive && g.team === "player" && dist(x, y, g.x, g.y) <= SUPPORT_RANGE) best = Math.max(best, bond(st, u, g).rank);
      return best * SUPPORT_STEP;
    }
    function growBonds(st, p) {
      if (!R().support || p.team !== "player") return;
      for (const g of st.units) {
        if (g === p || !g.alive || g.team !== "player" || dist(p.x, p.y, g.x, g.y) !== 1) continue;
        const b = bond(st, p, g);
        if (b.rank >= SUPPORT_MAX) continue;
        if (++b.pts >= SUPPORT_PTS) {
          b.pts = 0;
          b.rank++;
          st.log.push({ type: "support", t: st.turn, a: p.uid, b: g.uid, rank: b.rank });
        }
      }
    }
    const bondRank = (st, a, b) => R().support && a.team === "player" && b.team === "player" && a !== b ? bond(st, a, b).rank : 0;
    function linkFor(st, a, d) {
      if (!R().link || a.team !== "player" || !d.alive) return null;
      let best = null;
      for (const g of st.units) {
        if (g === a || !g.alive || g.team !== "player" || g.weapon.type === "staff" || !inRange(g.weapon, dist(g.x, g.y, d.x, d.y))) continue;
        const f = strike(st, g, d, g.x, g.y, false), dmg = Math.floor(f.dmg * LINK_RATE);
        if (dmg > 0 && (!best || dmg > best.s.dmg)) best = { unit: g, s: { ...f, dmg, critDmg: dmg, hit: 100, crit: 0, double: false } };
      }
      return best;
    }
    function strike(st, a, d, ax, ay, initiating) {
      var _a, _b, _c, _d;
      const r = R(), w = a.weapon, aP = a.team === "player";
      const tri = r.triangle ? triangle(w.type, d.weapon.type) : 0;
      const tt = terrain(st, d.x, d.y);
      const focus = passive(a, "focus"), snipe = passive(a, "snipe"), keen = passive(a, "crit");
      const fl = flanked(st, a, d) ? 1 : 0;
      const atk = atkBase(a) + tri + (focus && initiating ? focus.value : 0) + fl * FLANK_DMG;
      const mit = (w.magic ? d.res + guard(st, d, "adjRes") : d.def + guard(st, d, "adjDef")) + tt.def;
      const dmg = Math.max(0, atk - mit);
      let hit = w.hit + a.skl * 2 + tri * 15 + aura(st, a, ax, ay) + (snipe && initiating ? snipe.value : 0) + fl * FLANK_HIT + supportBonus(st, a, ax, ay);
      hit -= d.spd * 2 + tt.avo + aura(st, d, d.x, d.y) + ((_b = (_a = passive(d, "evade")) == null ? void 0 : _a.value) != null ? _b : 0) + supportBonus(st, d, d.x, d.y);
      hit = clamp(Math.round(hit), 0, 100);
      if (aP && r.playerSureHit) hit = 100;
      if (!aP && d.team === "player" && !r.playerEvade) hit = 100;
      const critDmg = r.critOrder === "before" ? Math.max(0, Math.round(atk * r.critMult) - mit) : Math.round(dmg * r.critMult);
      let crit = w.crit + Math.floor(a.skl / 2) + (keen ? keen.value : 0) - Math.floor(d.skl / 2) + (initiating ? (_d = (_c = passive(a, "snipeCrit")) == null ? void 0 : _c.value) != null ? _d : 0 : 0);
      crit = critDmg > 0 && (aP ? r.playerCrit : r.enemyCrit) ? clamp(crit, 0, 100) : 0;
      const mayDouble = r.doubleMode !== "none" && (r.doubleMode === "both" || initiating) && (aP ? r.playerDouble : r.enemyDouble);
      return { dmg, critDmg, hit, crit, double: mayDouble && a.spd - d.spd >= r.doubleSpd, tri };
    }
    function forecast(st, a, d, ax, ay) {
      if (ax === void 0 || ay === void 0) {
        ax = a.x;
        ay = a.y;
      }
      const ox = a.x, oy = a.y;
      a.x = ax;
      a.y = ay;
      const dd = dist(ax, ay, d.x, d.y);
      const A = strike(st, a, d, ax, ay, true);
      const canCounter = d.weapon.type !== "staff" && dd >= d.weapon.crmin && dd <= d.weapon.crmax;
      const D = canCounter ? strike(st, d, a, d.x, d.y, false) : null;
      a.x = ox;
      a.y = oy;
      return { a: A, d: D };
    }
    function expFor(p, e, dealt, killed, active) {
      var _a;
      const x = X();
      let v;
      const elv = (_a = e.expLv) != null ? _a : e.lv;
      if (killed) v = clamp(x.killBase + (elv - p.lv) * x.killLvCoef, x.killMin, x.killMax) + (e.boss ? x.bossBonus : 0);
      else if (dealt) v = clamp(x.hitBase + (elv - p.lv) * x.hitLvCoef, x.hitMin, x.hitMax);
      else v = x.miss;
      return Math.max(0, Math.round(v * (active === false ? x.counterRate : x.activeRate) / 100));
    }
    function addExp(u, amt, rng, st, src) {
      const ups = [], maxLv = X().maxLv, c = S2.CHARS[u.id];
      if (u.lv >= maxLv) return ups;
      u.exp += amt;
      while (u.exp >= 100 && u.lv < maxLv) {
        u.exp -= 100;
        u.lv++;
        const gains = [0, 0, 0, 0, 0, 0];
        if (R().growth === "fixed") c.grow.forEach((_p, i) => {
          gains[i] = fixedBonus(c, i, u.lv) - fixedBonus(c, i, u.lv - 1);
        });
        else {
          c.grow.forEach((p, i) => {
            if (rng() * 100 < p) gains[i] = 1;
          });
          if (!gains.some(Boolean)) gains[0] = 1;
        }
        S2.STAT_KEYS.forEach((k, i) => {
          u[k] += gains[i];
        });
        u.hp += gains[0];
        ups.push({ lv: u.lv, gains });
      }
      if (u.lv >= maxLv) u.exp = 0;
      if (st) {
        st.log.push({ type: "exp", t: st.turn, unit: u.uid, amt, src: src || "combat", lv: u.lv, exp: u.exp });
        for (const up of ups) st.log.push({ type: "levelup", t: st.turn, unit: u.uid, lv: up.lv, gains: up.gains });
      }
      return ups;
    }
    function striker(st, roll, events, dealt) {
      return (att, tgt, s, role, sure) => {
        var _a;
        if (!att.alive || !tgt.alive) return;
        const r = sure ? s.hit >= 100 ? 0 : 100 : (roll() + roll()) / 2 * 100;
        const ev = { att, tgt, role, hit: r < s.hit, crit: false, dmg: 0, shield: false };
        if (ev.hit) {
          ev.crit = sure ? s.crit >= 100 : roll() * 100 < s.crit;
          ev.dmg = ev.crit ? s.critDmg : s.dmg;
          const sh = R().shieldPassive && passive(tgt, "shield");
          const shChance = sh ? att.weapon.magic && sh.magicChance !== void 0 ? sh.magicChance : sh.chance : 0;
          if (tgt.bulwark && ev.dmg > 0) {
            const p = passive(tgt, "shield");
            ev.shield = true;
            ev.dmg = Math.floor(ev.dmg * (100 - ((_a = p == null ? void 0 : p.reduce) != null ? _a : 50)) / 100);
          } else if (!sure && sh && ev.dmg > 0 && roll() * 100 < shChance) {
            ev.shield = true;
            ev.dmg = Math.floor(ev.dmg * (100 - sh.reduce) / 100);
          }
          ev.dmg = Math.min(ev.dmg, tgt.hp);
          tgt.hp -= ev.dmg;
          if (ev.dmg > 0) dealt.set(att, true);
          if (tgt.hp <= 0) {
            tgt.alive = false;
            ev.kill = true;
            if (tgt.boss) st.bossDefeated = true;
          }
        }
        ev.tgtHp = tgt.hp;
        events.push(ev);
        st.log.push({ type: "strike", t: st.turn, ph: st.phase, att: att.uid, tgt: tgt.uid, role, hit: ev.hit, crit: ev.crit, shield: ev.shield, dmg: ev.dmg, hp: tgt.hp, kill: !!ev.kill });
        if (ev.kill && tgt.team === "player") st.log.push({ type: "retreat", t: st.turn, unit: tgt.uid, by: att.uid });
      };
    }
    function combatExp(st, a, d, dealt, roll) {
      const p = a.team === "player" ? a : d.team === "player" ? d : null;
      const e = p === a ? d : a;
      if (!p || !p.alive) return null;
      const amt = expFor(p, e, dealt.get(p), !e.alive, p === a);
      const before = { lv: p.lv, exp: p.exp };
      return { unit: p, amt, before, ups: addExp(p, amt, roll, st, "combat") };
    }
    function coverFor(st, a, d) {
      if (a.team !== "enemy" || d.bulwark) return d;
      const g = st.units.find((g2) => g2.alive && g2.bulwark && g2 !== d && g2.team === d.team && dist(g2.x, g2.y, d.x, d.y) === 1 && (!g2.bulwarkOnly || g2.bulwarkOnly.includes(d.uid)));
      if (g) return g;
      return st.units.find((g2) => g2.alive && g2.coverFor === d.uid && g2 !== d && g2.team === d.team && dist(g2.x, g2.y, d.x, d.y) === 1) || d;
    }
    function coverArt(cover, d) {
      if (cover.coverFor === d.uid && !cover.bulwark) return TECH2.C12.name;
      if (cover.bulwarkOnly) return TECH2.C03.name;
      return cover.bulwark && R().art2 ? ART2.bulwark.name : void 0;
    }
    function resolveCombat(st, a, d, rng) {
      const roll = rng || st.rng;
      const cover = coverFor(st, a, d);
      let byCover = false;
      if (cover !== d) {
        const art = coverArt(cover, d);
        byCover = cover.coverFor === d.uid && !cover.bulwark;
        st.log.push({ type: "cover", t: st.turn, unit: cover.uid, for: d.uid, by: a.uid, ...art ? { art } : {} });
        d = cover;
      } else if (R().guardSwap && a.team === "enemy" && d.team === "player") {
        let g = null;
        for (const o of st.units) if (o !== d && o.alive && o.team === d.team && o.hp > d.hp && dist(o.x, o.y, d.x, d.y) === 1 && (!g || o.hp > g.hp)) g = o;
        if (g && roll() * 100 < GUARD_SWAP_CHANCE) {
          st.log.push({ type: "cover", t: st.turn, unit: g.uid, for: d.uid, by: a.uid, swap: true });
          d = g;
        }
      }
      const f = forecast(st, a, d);
      const events = [];
      const dealt = /* @__PURE__ */ new Map([[a, false], [d, false]]);
      const doStrike = striker(st, roll, events, dealt);
      const two = a.team === "enemy" && d.team === "player" && (!!d.stance || byCover || !!d.bulwarkCounter);
      const special = two ? artCounterFor(st, a, d) : null;
      const hitD = (s, role) => {
        if (a.alive && d.alive) doStrike(a, d, two ? evadeAdj(st, a, d, s, byCover) : s, role);
      };
      hitD(f.a, "active");
      if (special) {
        st.log.push({ type: "artCounter", t: st.turn, unit: special.unit.uid, for: d.uid, by: a.uid });
        doStrike(special.unit, a, special.s, "counter", true);
      } else if (f.d) {
        const sureCrit = two && d.stance && d.stance.crit && f.d.critDmg > 0;
        const n = events.length;
        doStrike(d, a, sureCrit ? { ...f.d, crit: 100 } : f.d, "counter");
        if (sureCrit && events[n] && events[n].hit) d.stance.crit = false;
      }
      if (f.a.double) hitD(f.a, "follow");
      else if (!special && f.d && f.d.double) doStrike(d, a, f.d, "counterFollow");
      if (a.alive) {
        const lk = linkFor(st, a, d);
        if (lk) doStrike(lk.unit, d, lk.s, "link", true);
      }
      if (d.ai === "guard") d.ai = "charge";
      for (const p of [a, d]) if (p.alive) growBonds(st, p);
      return { forecast: f, events, exp: combatExp(st, a, d, dealt, roll), defender: d };
    }
    function artOf(u) {
      if (!R().art || u.team !== "player" || u.artUsed || !u.alive || !u.skill) return null;
      const id = ART_BY_PASSIVE[u.skill];
      return id ? ARTS[id] : null;
    }
    const artRange = (u, art) => art.range || [u.weapon.rmin, u.weapon.rmax];
    function artTargets(st, u, x, y) {
      const art = artOf(u);
      if (!art || R().art2) return [];
      if (x === void 0 || y === void 0) {
        x = u.x;
        y = u.y;
      }
      const ux = x, uy = y, [lo, hi] = artRange(u, art), within = (t) => {
        const d = dist(ux, uy, t.x, t.y);
        return d >= lo && d <= hi;
      };
      if (art.target === "ally") return alive(st, "player").filter((t) => t !== u && t.acted && within(t));
      if (art.target === "enemy") return u.weapon.type === "staff" ? [] : alive(st, "enemy").filter(within);
      if (art.id === "sanctuary") return alive(st, "player").some((t) => t.hp < t.maxhp && (t === u || dist(ux, uy, t.x, t.y) <= ART_AREA)) ? [u] : [];
      if (art.id === "bulwark") return [u];
      return [];
    }
    const splashOf = (st, art, t) => art.id === "inferno" ? alive(st, t.team).filter((e) => e !== t && dist(e.x, e.y, t.x, t.y) === 1) : [];
    function artSplash(st, u, t) {
      const art = artOf(u);
      return art ? splashOf(st, art, t) : [];
    }
    function artForecast(st, u, t, x, y) {
      const art = artOf(u);
      if (!art || art.target !== "enemy") throw new Error(`${u.name}: 攻撃の奥義を使えない`);
      return forecastArt(st, art, u, t, x, y);
    }
    function forecastArt(st, art, u, t, x, y) {
      const f = forecast(st, u, t, x, y);
      if (art.id === "camellia") return { a: { ...f.a, hit: 100, crit: f.a.critDmg > 0 ? 100 : 0, dmg: f.a.critDmg, double: false }, d: f.d };
      const dmg = art.id === "inferno" ? Math.floor(f.a.dmg * INFERNO_RATE) : f.a.dmg;
      return { a: { ...f.a, dmg, critDmg: dmg, hit: 100, crit: 0, double: false }, d: null };
    }
    function comboPartners(st, u, x, y) {
      if (!R().combo || R().combo2 || !artOf(u)) return [];
      if (x === void 0 || y === void 0) {
        x = u.x;
        y = u.y;
      }
      const ux = x, uy = y;
      return alive(st, "player").filter((g) => g !== u && !g.acted && !!artOf(g) && dist(ux, uy, g.x, g.y) === 1);
    }
    function comboTargets(st, u, x, y) {
      if (x === void 0 || y === void 0) {
        x = u.x;
        y = u.y;
      }
      const ux = x, uy = y;
      if (u.weapon.type === "staff" || !comboPartners(st, u, ux, uy).length) return [];
      return alive(st, "enemy").filter((e) => inRange(u.weapon, dist(ux, uy, e.x, e.y)));
    }
    function comboForecast(st, u, p, t, x, y) {
      const sure = (s) => ({ ...s, critDmg: s.dmg, hit: 100, crit: 0, double: false });
      return { a: sure(forecast(st, u, t, x, y).a), b: sure(strike(st, p, t, p.x, p.y, true)) };
    }
    const comboNameOf = (u, p) => comboName(u.id, p.id);
    function useCombo(st, u, p, t, rng) {
      if (!comboPartners(st, u).includes(p)) throw new Error(`${u.name}: ${p.name}とは合体奥義を使えない`);
      if (!comboTargets(st, u).includes(t)) throw new Error(`${u.name}: 合体奥義の対象にできない相手(${t.name})`);
      const roll = rng || st.rng, f = comboForecast(st, u, p, t);
      u.artUsed = p.artUsed = true;
      p.acted = true;
      st.log.push({ type: "combo", t: st.turn, unit: u.uid, partner: p.uid, tgt: t.uid });
      const out = { art: "combo", user: u, partner: p, target: t, events: [], heals: [], exp: null };
      const dealt = /* @__PURE__ */ new Map([[u, false], [t, false]]);
      const doStrike = striker(st, roll, out.events, dealt);
      doStrike(u, t, f.a, "active", true);
      doStrike(p, t, f.b, "active", true);
      if (t.ai === "guard") t.ai = "charge";
      if (f.a.dmg > 0) dealt.set(u, true);
      out.exp = combatExp(st, u, t, dealt, roll);
      for (const q of [u, p]) growBonds(st, q);
      return out;
    }
    function useArt(st, u, target, rng) {
      const art = artOf(u);
      if (!art) throw new Error(`${u.name}: 奥義を使えない`);
      if (!artTargets(st, u).includes(target)) throw new Error(`${u.name}: ${art.name}の対象にできない相手(${target.name})`);
      const roll = rng || st.rng;
      u.artUsed = true;
      st.log.push({ type: "art", t: st.turn, unit: u.uid, art: art.id, tgt: target.uid });
      const out = { art: art.id, user: u, target, events: [], heals: [], exp: null };
      if (art.id === "rally") {
        target.acted = false;
        return out;
      }
      if (art.id === "bulwark") {
        u.bulwark = true;
        return out;
      }
      if (art.id === "sanctuary") {
        for (const t of alive(st, "player")) {
          if (t !== u && dist(u.x, u.y, t.x, t.y) > ART_AREA) continue;
          const amt = Math.min(Math.ceil(t.maxhp * SANCTUARY_RATE), t.maxhp - t.hp);
          if (amt <= 0) continue;
          t.hp += amt;
          out.heals.push({ unit: t, amt });
          st.log.push({ type: "heal", t: st.turn, unit: u.uid, tgt: t.uid, amt, src: "art" });
        }
        const before = { lv: u.lv, exp: u.exp }, e = X().heal;
        out.exp = { unit: u, amt: e, before, ups: addExp(u, e, roll, st, "heal") };
        return out;
      }
      const dealt = /* @__PURE__ */ new Map([[u, false], [target, false]]);
      const doStrike = striker(st, roll, out.events, dealt);
      const victims = [target, ...splashOf(st, art, target)];
      const fs = victims.map((t) => forecastArt(st, art, u, t)), f = fs[0];
      victims.forEach((t, i) => doStrike(u, t, fs[i].a, "active", true));
      if (art.id === "camellia" && f.d) {
        doStrike(target, u, f.d, "counter");
        if (f.d.double) doStrike(target, u, f.d, "counterFollow");
      }
      for (const t of victims) if (t.ai === "guard") t.ai = "charge";
      let best = target;
      for (const t of victims) if (expFor(u, t, true, !t.alive) > expFor(u, best, true, !best.alive)) best = t;
      out.exp = combatExp(st, u, best, dealt, roll);
      return out;
    }
    const art2On = () => !!(R().art && R().art2);
    const combo2On = () => !!(R().art && R().combo2);
    const techReady = (u) => u.team === "player" && u.alive && !u.artUsed;
    function techOf(u) {
      if (!art2On() || !techReady(u) || !u.skill) return null;
      const id = ART_BY_PASSIVE[u.skill];
      return id ? ART2[id] : null;
    }
    function techPartners(st, u, x, y) {
      if (!combo2On() || !techReady(u)) return [];
      if (x === void 0 || y === void 0) {
        x = u.x;
        y = u.y;
      }
      const ux = x, uy = y;
      return alive(st, "player").filter((g) => g !== u && !g.acted && techReady(g) && dist(ux, uy, g.x, g.y) === 1 && !!combo2Of(u.id, g.id));
    }
    const onMap = (st, x, y) => x >= 0 && y >= 0 && x < st.w && y < st.h;
    const crossTiles = (st, x, y) => [[0, 0], ...DIRS].map(([dx, dy]) => ({ x: x + dx, y: y + dy })).filter((p) => onMap(st, p.x, p.y));
    const squareTiles = (st, x, y) => {
      const o = [];
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (onMap(st, x + dx, y + dy)) o.push({ x: x + dx, y: y + dy });
      return o;
    };
    const enemiesOn = (st, tiles) => alive(st, "enemy").filter((e) => tiles.some((p) => p.x === e.x && p.y === e.y));
    const hurt = (t) => t.alive && t.hp < t.maxhp;
    function techArea(st, id, x, y) {
      if (id === "inferno2" || id === "C04" || id === "C15") return crossTiles(st, x, y);
      if (id === "C08") return squareTiles(st, x, y);
      return [];
    }
    function withPos(u, x, y, fn) {
      const ox = u.x, oy = u.y;
      u.x = x;
      u.y = y;
      try {
        return fn();
      } finally {
        u.x = ox;
        u.y = oy;
      }
    }
    function leapTile(st, L, t) {
      const reach = reachable(st, L);
      let best = null, bs = -Infinity;
      for (const [dx, dy] of DIRS) {
        const x = t.x + dx, y = t.y + dy, n = reach.get(key(x, y));
        if (!n || !canStop(st, L, x, y)) continue;
        const tt = terrain(st, x, y), sc = (tt.def + tt.avo / 10) * 100 - n.cost;
        if (sc > bs) {
          bs = sc;
          best = { x, y };
        }
      }
      return best;
    }
    function techSides(def, u, p) {
      const side = (id) => u.id === id ? u : p && p.id === id ? p : u;
      return { o: def.origin ? side(def.origin) : u, side };
    }
    const pickOf = (u) => ({ x: u.x, y: u.y, unit: u });
    function techPicks(st, def, u, p) {
      const { o, side } = techSides(def, u, p);
      const foesAt = (lo, hi) => (o.weapon.type === "staff" && def.id === "meteor2" ? [] : alive(st, "enemy").filter((e) => {
        const d = dist(o.x, o.y, e.x, e.y);
        return d >= lo && d <= hi;
      })).map(pickOf);
      const inWeapon = () => o.weapon.type === "staff" ? [] : alive(st, "enemy").filter((e) => inRange(o.weapon, dist(o.x, o.y, e.x, e.y))).map(pickOf);
      const self = (ok) => ok ? [pickOf(o)] : [];
      const anyHurt = (r) => alive(st, "player").some((t) => hurt(t) && (t === o || dist(o.x, o.y, t.x, t.y) <= r));
      const tilePicks = (lo, hi, area) => {
        const out = [];
        for (let y = 0; y < st.h; y++) for (let x = 0; x < st.w; x++) {
          const d = dist(o.x, o.y, x, y);
          if (d < lo || d > hi || !enemiesOn(st, area(x, y)).length) continue;
          const e = unitAt(st, x, y);
          out.push({ x, y, ...e && e.team === "enemy" ? { unit: e } : {} });
        }
        return out;
      };
      switch (def.id) {
        case "rally":
          return alive(st, "player").filter((t) => t !== u && t.acted && dist(u.x, u.y, t.x, t.y) <= AREA2).map(pickOf);
        case "meteor2":
          return foesAt(1, 4);
        case "sanctuary":
          return self(anyHurt(AREA2));
        case "bulwark2":
        case "camellia2":
          return self(true);
        case "inferno2":
          return u.weapon.type === "staff" ? [] : tilePicks(u.weapon.rmin, u.weapon.rmax, (x, y) => crossTiles(st, x, y));
        case "C01": {
          const L = side("lilia");
          return foesAt(1, 4).filter((pk) => !!leapTile(st, L, pk.unit));
        }
        case "C02":
        case "C03":
        case "C04":
        case "C05":
        case "C09":
        case "C15":
          return inWeapon();
        case "C06":
          return alive(st, "player").filter((a) => {
            const d = dist(o.x, o.y, a.x, a.y);
            return a !== o && d >= 1 && d <= 5 && (hurt(a) || alive(st, "player").some((n) => n !== a && hurt(n) && dist(n.x, n.y, a.x, a.y) === 1));
          }).map(pickOf);
        case "C07":
          return foesAt(2, 6);
        case "C08":
          return tilePicks(2, 4, (x, y) => squareTiles(st, x, y));
        case "C10":
        case "C12":
        case "C13":
        case "C14":
          return self(true);
        case "C11":
          return self(anyHurt(4));
      }
      return [];
    }
    function techOptions(st, u, x, y) {
      if (x === void 0 || y === void 0) {
        x = u.x;
        y = u.y;
      }
      const ux = x, uy = y;
      return withPos(u, ux, uy, () => {
        const out = [];
        const d = techOf(u);
        if (d) {
          const picks = techPicks(st, d, u);
          if (picks.length) out.push({ def: d, picks });
        }
        for (const p of techPartners(st, u, ux, uy)) {
          const d2 = combo2Of(u.id, p.id), picks = techPicks(st, d2, u, p);
          if (picks.length) out.push({ def: d2, partner: p, picks });
        }
        return out;
      });
    }
    const NO_PICK = {
      rally: "2マス以内に行動済みの味方がいない",
      meteor2: "1〜4マスに敵がいない",
      sanctuary: "2マス以内に負傷者がいない",
      inferno2: "十字の範囲に敵を入れられるマスがない",
      C01: "踏み込める空きマスのある敵が1〜4マスにいない",
      C06: "1〜5マスの味方とその隣に負傷者がいない",
      C07: "2〜6マスに敵がいない",
      C08: "3×3の範囲に敵を入れられるマスがない",
      C11: "4マス以内に負傷者がいない"
    };
    function techBlocked(st, u, x, y) {
      if (u.team !== "player" || !R().art) return [];
      if (x === void 0 || y === void 0) {
        x = u.x;
        y = u.y;
      }
      const ux = x, uy = y, out = [];
      const id = u.skill ? ART_BY_PASSIVE[u.skill] : void 0;
      const usable = new Set(techOptions(st, u, ux, uy).map((o) => o.def.id));
      if (art2On() && id && !usable.has(ART2[id].id)) out.push({ def: ART2[id], reason: u.artUsed ? "奥義は使用済み(この戦闘)" : NO_PICK[ART2[id].id] || "相手がいない" });
      if (combo2On()) for (const g of alive(st, "player")) {
        const d = g !== u && dist(ux, uy, g.x, g.y) === 1 ? combo2Of(u.id, g.id) : null;
        if (!d || usable.has(d.id)) continue;
        const reason = u.artUsed ? "奥義は使用済み(この戦闘)" : g.acted ? `${g.name}は行動済み` : g.artUsed ? `${g.name}は奥義を使用済み` : NO_PICK[d.id] || "相手がいない";
        out.push({ def: d, partner: g, reason });
      }
      return out;
    }
    function execTech(st, u, def, p, pick, noExp) {
      const { o, side } = techSides(def, u, p);
      const tgt = pick.unit && pick.unit.alive ? pick.unit : void 0;
      u.artUsed = true;
      if (p) {
        p.artUsed = true;
        p.acted = true;
      }
      st.log.push({ type: "tech", t: st.turn, unit: u.uid, ...p ? { partner: p.uid } : {}, id: def.id, x: pick.x, y: pick.y, ...tgt ? { tgt: tgt.uid } : {} });
      const out = { id: def.id, name: def.name, user: u, ...p ? { partner: p } : {}, origin: o, pick: { x: pick.x, y: pick.y, ...tgt ? { unit: tgt } : {} }, steps: [], events: [], heals: [], exp: null, area: techArea(st, def.id, pick.x, pick.y) };
      const steps = out.steps, victims = /* @__PURE__ */ new Set(), dealt = /* @__PURE__ */ new Map();
      const doStrike = striker(st, st.rng, out.events, dealt);
      let healed = false;
      const hit = (att, t, rate, crit) => {
        if (!att.alive || !t.alive) return;
        const fa = forecast(st, att, t).a, dmg = crit ? fa.critDmg : Math.floor(fa.dmg * rate);
        const s = { ...fa, dmg, critDmg: dmg, hit: 100, crit: crit && dmg > 0 ? 100 : 0 };
        const n = out.events.length;
        doStrike(att, t, s, "active", true);
        const ev = out.events[n];
        if (ev) {
          victims.add(t);
          steps.push({ k: "strike", att, tgt: t, dmg: ev.dmg, crit: ev.crit, kill: !!ev.kill, hp: t.hp, rate: crit ? 1 : rate });
        }
      };
      const heal = (by, t, amt) => {
        amt = Math.min(amt, t.maxhp - t.hp);
        if (!t.alive || amt <= 0) return;
        t.hp += amt;
        healed = true;
        out.heals.push({ unit: t, amt });
        steps.push({ k: "heal", by, unit: t, amt });
        st.log.push({ type: "heal", t: st.turn, unit: by.uid, tgt: t.uid, amt, src: "art" });
      };
      const healArea = (by, r, rate) => {
        for (const t of alive(st, "player")) if (t === by || dist(by.x, by.y, t.x, t.y) <= r) heal(by, t, Math.ceil(t.maxhp * rate));
      };
      const effect = (unit, text) => steps.push({ k: "effect", unit, text, until: "enemyPhaseEnd" });
      const fullBulwark = (f) => {
        f.bulwark = true;
        effect(f, `${ART2.bulwark.name}: 隣の味方への攻撃を代わりに受け、大盾が必ず発動`);
      };
      const canto = (m) => {
        if (m.alive) {
          m.canto = CANTO_MOV;
          out.canto = m;
          steps.push({ k: "canto", unit: m, mov: CANTO_MOV });
        }
      };
      switch (def.id) {
        case "rally":
          if (tgt) {
            tgt.acted = false;
            out.react = tgt;
            steps.push({ k: "react", unit: tgt });
          }
          break;
        case "meteor2":
          if (tgt) hit(u, tgt, 1, true);
          canto(u);
          break;
        // 必ず必殺
        case "sanctuary":
          healArea(u, AREA2, SANCTUARY_RATE);
          break;
        case "bulwark2":
          fullBulwark(u);
          break;
        case "inferno2":
          for (const e of enemiesOn(st, out.area)) hit(u, e, INFERNO2_RATE);
          break;
        case "camellia2": {
          const cap = R().camelliaCap || 0;
          u.stance = { left: cap > 0 ? cap : null, crit: true };
          effect(u, `構え: 反撃できる距離からの攻撃を必ず回避${cap > 0 ? `(${cap}回まで)` : ""}・最初の反撃が必ず必殺`);
          break;
        }
        case "C01": {
          const M = side("mina"), L = side("lilia");
          if (!tgt) break;
          const land = leapTile(st, L, tgt);
          hit(M, tgt, 1);
          if (tgt.alive && land) {
            const from = { x: L.x, y: L.y };
            if (from.x !== land.x || from.y !== land.y) {
              L.x = land.x;
              L.y = land.y;
              st.log.push({ type: "leap", t: st.turn, unit: L.uid, from: [from.x, from.y], to: [land.x, land.y] });
              steps.push({ k: "move", unit: L, from, to: land });
            }
            hit(L, tgt, 1.5);
          }
          break;
        }
        case "C02": {
          const L = side("lilia"), E = side("eris");
          if (tgt) hit(L, tgt, 1.5);
          heal(E, L, L.maxhp - L.hp);
          if (L.alive) {
            L.acted = false;
            out.react = L;
            steps.push({ k: "react", unit: L });
          }
          break;
        }
        case "C03": {
          const L = side("lilia"), F = side("fiona");
          if (tgt) {
            hit(L, tgt, 1.5);
            hit(F, tgt, 1);
          }
          F.bulwark = true;
          F.bulwarkOnly = [L.uid];
          effect(F, `${L.name}をかばい、大盾が必ず発動`);
          break;
        }
        case "C04": {
          const L = side("lilia"), Se = side("serena");
          if (tgt) hit(L, tgt, 1.5);
          for (const e of enemiesOn(st, out.area)) hit(Se, e, 0.8);
          break;
        }
        case "C05": {
          const L = side("lilia"), Ro = side("rosa");
          if (tgt) for (let k = 0; k < 4; k++) hit(k % 2 ? Ro : L, tgt, 0.75);
          break;
        }
        case "C06": {
          const E = side("eris"), a = tgt;
          if (!a) break;
          heal(E, a, a.maxhp - a.hp);
          for (const n of alive(st, "player")) if (n !== a && dist(n.x, n.y, a.x, a.y) === 1) heal(E, n, Math.ceil(n.maxhp * 0.5));
          break;
        }
        case "C07":
          if (tgt) hit(side("mina"), tgt, 1.8);
          break;
        case "C08": {
          const M = side("mina"), Se = side("serena"), vs = enemiesOn(st, out.area);
          for (const e of vs) hit(M, e, 0.5);
          for (const e of vs) hit(Se, e, 0.5);
          break;
        }
        case "C09": {
          const M = side("mina"), Ro = side("rosa");
          if (tgt) {
            hit(M, tgt, 1);
            hit(Ro, tgt, 1, true);
          }
          canto(Ro);
          break;
        }
        case "C10":
          healArea(side("eris"), AREA2, 0.5);
          fullBulwark(side("fiona"));
          break;
        case "C11":
          healArea(side("eris"), 4, 0.6);
          break;
        case "C12": {
          const E = side("eris"), Ro = side("rosa");
          healArea(E, AREA2, 0.5);
          Ro.coverFor = E.uid;
          effect(Ro, `隣にいる間、${E.name}への攻撃を代わりに受け、必ず回避`);
          break;
        }
        case "C13":
        case "C14": {
          const F = side("fiona"), by = side(def.id === "C13" ? "serena" : "rosa");
          fullBulwark(F);
          F.bulwarkCounter = { by: by.uid, mode: def.id === "C13" ? "magic" : "crit" };
          effect(by, `${F.name}を攻撃した敵に${def.id === "C13" ? "100%の魔法" : "必ず必殺"}で反撃`);
          break;
        }
        case "C15": {
          const Ro = side("rosa"), Se = side("serena");
          if (tgt) hit(Ro, tgt, 1, true);
          for (const e of enemiesOn(st, out.area)) hit(Se, e, 1);
          break;
        }
      }
      for (const t of victims) if (t.ai === "guard") t.ai = "charge";
      if (!noExp) {
        if (victims.size) {
          let best = null;
          for (const t of victims) if (!best || expFor(u, t, true, !t.alive) > expFor(u, best, true, !best.alive)) best = t;
          const any = steps.some((s) => s.k === "strike" && s.dmg > 0);
          out.exp = combatExp(st, u, best, /* @__PURE__ */ new Map([[u, any]]), st.rng);
          for (const q of p ? [u, p] : [u]) if (q.alive) growBonds(st, q);
        } else if (healed) {
          const before = { lv: u.lv, exp: u.exp }, e = X().heal;
          out.exp = { unit: u, amt: e, before, ups: addExp(u, e, st.rng, st, "heal") };
        }
      }
      return out;
    }
    function findTech(st, u, id, pick, partner) {
      const opt = techOptions(st, u).find((o) => o.def.id === id && o.partner === partner);
      if (!opt) throw new Error(`${u.name}: ${TECH2[id] ? TECH2[id].name : id}を使えない`);
      const pk = opt.picks.find((q) => q.x === pick.x && q.y === pick.y);
      if (!pk) throw new Error(`${u.name}: ${opt.def.name}で選べないマス(${pick.x},${pick.y})`);
      return { def: opt.def, pick: pk };
    }
    function useTech(st, u, id, pick, partner) {
      const f = findTech(st, u, id, pick, partner);
      return execTech(st, u, f.def, partner, f.pick);
    }
    function previewTech(st, u, id, pick, partner, x, y) {
      const back = /* @__PURE__ */ new Map();
      const units = st.units.map((o) => {
        const c = { ...o, ...o.stance ? { stance: { ...o.stance } } : {}, ...o.bulwarkOnly ? { bulwarkOnly: [...o.bulwarkOnly] } : {}, ...o.bulwarkCounter ? { bulwarkCounter: { ...o.bulwarkCounter } } : {} };
        back.set(c, o);
        return c;
      });
      const rng = makeRng(1);
      rng.setState(st.rng.getState());
      const cs = { ...st, units, log: [], rng, ...st.bonds ? { bonds: JSON.parse(JSON.stringify(st.bonds)) } : {} };
      const cu = units[st.units.indexOf(u)], cp = partner ? units[st.units.indexOf(partner)] : void 0;
      if (x !== void 0 && y !== void 0) {
        cu.x = x;
        cu.y = y;
      }
      const f = findTech(cs, cu, id, pick, cp);
      const r = execTech(cs, cu, f.def, cp, f.pick, true);
      const B = (v) => back.get(v) || v;
      const steps = r.steps.map((s) => {
        switch (s.k) {
          case "strike":
            return { ...s, att: B(s.att), tgt: B(s.tgt) };
          case "heal":
            return { ...s, by: B(s.by), unit: B(s.unit) };
          default:
            return { ...s, unit: B(s.unit) };
        }
      });
      return {
        ...r,
        user: u,
        ...partner ? { partner } : {},
        origin: B(r.origin),
        pick: { x: r.pick.x, y: r.pick.y, ...r.pick.unit ? { unit: B(r.pick.unit) } : {} },
        steps,
        events: r.events.map((e) => ({ ...e, att: B(e.att), tgt: B(e.tgt) })),
        heals: r.heals.map((h) => ({ ...h, unit: B(h.unit) })),
        ...r.react ? { react: B(r.react) } : {},
        ...r.canto ? { canto: B(r.canto) } : {}
      };
    }
    function cantoReach(st, u) {
      return u.canto ? reachable(st, { x: u.x, y: u.y, mov: u.canto, team: u.team, armor: u.armor }) : /* @__PURE__ */ new Map();
    }
    function cantoTiles(st, u) {
      return [...cantoReach(st, u).values()].filter((n) => canStop(st, u, n.x, n.y)).map((n) => ({ x: n.x, y: n.y }));
    }
    function useCanto(st, u, x, y) {
      if (!u.canto) throw new Error(`${u.name}: 再移動できない`);
      if (!cantoTiles(st, u).some((p) => p.x === x && p.y === y)) throw new Error(`${u.name}: (${x},${y}) へは再移動できない`);
      st.log.push({ type: "canto", t: st.turn, unit: u.uid, from: [u.x, u.y], to: [x, y], stay: x === u.x && y === u.y });
      u.x = x;
      u.y = y;
      delete u.canto;
    }
    function evadeAdj(st, a, d, s, byCover) {
      if (byCover) {
        st.log.push({ type: "evade", t: st.turn, unit: d.uid, by: a.uid, why: "cover" });
        return { ...s, hit: 0 };
      }
      const k = d.stance;
      if (!k || d.weapon.type === "staff") return s;
      const dd = dist(a.x, a.y, d.x, d.y);
      if (dd < d.weapon.crmin || dd > d.weapon.crmax || k.left !== null && k.left <= 0) return s;
      if (k.left !== null) k.left--;
      st.log.push({ type: "evade", t: st.turn, unit: d.uid, by: a.uid, why: "stance" });
      return { ...s, hit: 0 };
    }
    function artCounterFor(st, a, d) {
      const bc = d.bulwarkCounter;
      if (!bc) return null;
      const P = st.units.find((g) => g.uid === bc.by);
      if (!P || !P.alive || P.weapon.type === "staff") return null;
      const dd = dist(P.x, P.y, a.x, a.y);
      if (dd < P.weapon.crmin || dd > P.weapon.crmax) return null;
      const sp = strike(st, P, a, P.x, P.y, false), dmg = bc.mode === "crit" ? sp.critDmg : sp.dmg;
      return { unit: P, s: { ...sp, dmg, critDmg: dmg, hit: 100, crit: bc.mode === "crit" && dmg > 0 ? 100 : 0, double: false } };
    }
    const healAmount = (h) => atkBase(h) + 10;
    function healTargets(st, h, x, y) {
      if (h.weapon.type !== "staff") return [];
      if (x === void 0 || y === void 0) {
        x = h.x;
        y = h.y;
      }
      const hx = x, hy = y;
      return alive(st, h.team).filter((a) => a.hp < a.maxhp && (a === h ? !!R().selfHeal : inRange(h.weapon, dist(hx, hy, a.x, a.y))));
    }
    function doHeal(st, h, t, rng) {
      const amt = Math.min(healAmount(h), t.maxhp - t.hp);
      t.hp += amt;
      st.log.push({ type: "heal", t: st.turn, unit: h.uid, tgt: t.uid, amt, src: "staff" });
      const before = { lv: h.lv, exp: h.exp }, e = X().heal;
      return { amt, exp: { unit: h, amt: e, before, ups: addExp(h, e, rng || st.rng, st, "heal") } };
    }
    function usePotion(st, u) {
      const amt = Math.min(R().potionHeal, u.maxhp - u.hp);
      u.hp += amt;
      u.potions--;
      st.log.push({ type: "potion", t: st.turn, unit: u.uid, amt });
      return amt;
    }
    function endAction(st, u, kind, moved) {
      if (u.canto !== void 0) delete u.canto;
      st.log.push({ type: "action", t: st.turn, unit: u.uid, kind, moved: !!moved });
    }
    function finish(st, result) {
      if (!st.result) {
        st.result = result;
        st.log.push({ type: "end", t: st.turn, result });
      }
    }
    function startPhase(st, team) {
      st.phase = team;
      const heals = [];
      st.log.push(team === "player" ? { type: "turn", t: st.turn, alive: alive(st, "player").map((u) => u.uid) } : { type: "enemyPhase", t: st.turn });
      if (team === "player") for (const u of st.units) {
        if (u.bulwark) u.bulwark = false;
        if (u.bulwarkOnly) delete u.bulwarkOnly;
        if (u.bulwarkCounter) delete u.bulwarkCounter;
        if (u.stance) delete u.stance;
        if (u.coverFor) delete u.coverFor;
        if (u.canto !== void 0) delete u.canto;
      }
      for (const u of alive(st, team)) {
        u.acted = false;
        const t = terrain(st, u.x, u.y);
        if (t.heal && u.hp < u.maxhp) {
          const amt = Math.min(Math.ceil(u.maxhp * t.heal), u.maxhp - u.hp);
          u.hp += amt;
          heals.push({ unit: u, amt });
          st.log.push({ type: "heal", t: st.turn, unit: u.uid, tgt: u.uid, amt, src: "terrain" });
        }
      }
      if (team === "player" && R().healPassive) {
        const f = st.units.find((u) => u.alive && passive(u, "prayer"));
        if (f) for (const u of alive(st, "player")) {
          if (u !== f && dist(u.x, u.y, f.x, f.y) === 1 && u.hp < u.maxhp) {
            const amt = Math.min(f.passive.heal, u.maxhp - u.hp);
            u.hp += amt;
            heals.push({ unit: u, amt });
            st.log.push({ type: "heal", t: st.turn, unit: f.uid, tgt: u.uid, amt, src: "passive" });
          }
        }
      }
      return heals;
    }
    function spawnReinforcements(st) {
      const out = [];
      for (const r of st.stage.reinforce || []) {
        if (r.turn !== st.turn) continue;
        for (const e of r.units) {
          const pos = freeTileNear(st, e[2], e[3]);
          if (!pos) continue;
          const u = enemyUnit(st, [e[0], e[1], pos[0], pos[1], e[4]], st.stageIdx);
          u.acted = true;
          st.units.push(u);
          out.push(u);
        }
      }
      if (out.length) st.log.push({ type: "reinforce", t: st.turn, units: out.map((u) => u.uid) });
      return out;
    }
    const pendingReinforce = (st) => (st.stage.reinforce || []).some((r) => r.turn > st.turn);
    function outcome(st) {
      const l = lord(st);
      if (R().lose === "all" ? !alive(st, "player").length : !l || !l.alive) return "lose";
      const o = st.stage.objective;
      if (st.seized) return "win";
      if (o === "rout" && !alive(st, "enemy").length && !pendingReinforce(st)) return "win";
      if (o === "boss" && st.bossDefeated) return "win";
      if (o === "survive" && (st.bossDefeated || st.turn > st.stage.turns)) return "win";
      return null;
    }
    const canSeize = (st, u) => st.stage.objective === "seize" && u.team === "player" && (!!u.lord || !lord(st).alive) && terrain(st, u.x, u.y).id === "throne";
    const lordName = () => S2.CHARS[S2.CHAR_ORDER.find((id) => S2.CHARS[id].lord)].name;
    const loseText = () => R().lose === "all" ? "味方が全員戦闘不能" : `${lordName()}が戦闘不能`;
    function objectiveText(st) {
      const o = st.stage.objective;
      if (o === "rout") return "敵の全滅";
      if (o === "boss") return "敵将の撃破";
      if (o === "survive") return `${st.stage.turns}ターン防衛(残り${Math.max(0, st.stage.turns - st.turn + 1)})`;
      return `${lordName()}で玉座を制圧`;
    }
    function threatTiles(st, u) {
      const set = /* @__PURE__ */ new Set();
      const reach = u.ai === "boss" ? /* @__PURE__ */ new Map([[key(u.x, u.y), { x: u.x, y: u.y }]]) : reachable(st, u);
      for (const n of reach.values()) {
        if (!canStop(st, u, n.x, n.y)) continue;
        for (const t of rangeTiles(st, n.x, n.y, u.weapon)) set.add(key(t.x, t.y));
      }
      return set;
    }
    function dangerZone(st) {
      const set = /* @__PURE__ */ new Set();
      for (const e of alive(st, "enemy")) for (const k of threatTiles(st, e)) set.add(k);
      return set;
    }
    function planEnemy(st, u) {
      const foes = alive(st, u.team === "enemy" ? "player" : "enemy");
      const reach = u.ai === "boss" ? /* @__PURE__ */ new Map([[key(u.x, u.y), { x: u.x, y: u.y, cost: 0, prev: null }]]) : reachable(st, u);
      let best = null;
      for (const n of reach.values()) {
        if (!canStop(st, u, n.x, n.y)) continue;
        const tt = terrain(st, n.x, n.y);
        for (const f of foes) {
          if (!inRange(u.weapon, dist(n.x, n.y, f.x, f.y))) continue;
          const fc = forecast(st, u, f, n.x, n.y);
          const hits = fc.a.double ? 2 : 1;
          const expd = fc.a.dmg * hits * fc.a.hit / 100;
          if (expd <= 0) continue;
          let score = expd + (fc.a.dmg * hits >= f.hp ? 40 * fc.a.hit / 100 : 0);
          if (fc.d) score -= fc.d.dmg * fc.d.hit / 100 * 0.4;
          else score += 3;
          score += tt.def + tt.avo / 10 + (f.lord ? 2 : 0) - n.cost * 0.01;
          if (!best || score > best.score) best = { score, x: n.x, y: n.y, target: f };
        }
      }
      if (best) return { x: best.x, y: best.y, target: best.target, path: pathTo(reach, best.x, best.y) };
      if (u.ai !== "charge" || !foes.length) return { x: u.x, y: u.y, target: null, path: [] };
      const field = reachable(st, u, { unlimited: true, ignoreUnits: true });
      let tgt = null, td = Infinity;
      for (const f of foes) {
        const n = field.get(key(f.x, f.y));
        if (n && n.cost < td) {
          td = n.cost;
          tgt = f;
        }
      }
      if (!tgt) return { x: u.x, y: u.y, target: null, path: [] };
      const proxy = { x: tgt.x, y: tgt.y, mov: 999, team: u.team, armor: u.armor };
      const fromT = reachable(st, proxy, { unlimited: true, ignoreUnits: true });
      let bt = null, bd = Infinity;
      for (const n of reach.values()) {
        if (!canStop(st, u, n.x, n.y)) continue;
        const f = fromT.get(key(n.x, n.y));
        if (!f) continue;
        const v = f.cost + n.cost * 1e-3;
        if (v < bd) {
          bd = v;
          bt = n;
        }
      }
      if (!bt) return { x: u.x, y: u.y, target: null, path: [] };
      return { x: bt.x, y: bt.y, target: null, path: pathTo(reach, bt.x, bt.y) };
    }
    function syncRoster(st, roster) {
      for (const r of roster) {
        const u = st.units.find((x) => x.uid === r.id);
        if (!u) continue;
        r.lv = u.lv;
        r.exp = u.exp;
        S2.STAT_KEYS.forEach((k) => {
          r[k] = u[k];
        });
      }
    }
    return {
      key,
      dist,
      makeRng,
      tierFor,
      atkBase,
      fixedBonus,
      statsAt,
      newRosterEntry,
      joinRoster,
      standardRoster,
      terrain,
      unitAt,
      alive,
      lord,
      createBattle,
      zocTiles,
      reachable,
      canStop,
      pathTo,
      inRange,
      rangeTiles,
      triangle,
      forecast,
      expFor,
      addExp,
      resolveCombat,
      healAmount,
      healTargets,
      doHeal,
      usePotion,
      endAction,
      finish,
      startPhase,
      spawnReinforcements,
      pendingReinforce,
      outcome,
      canSeize,
      loseText,
      objectiveText,
      threatTiles,
      dangerZone,
      planEnemy,
      syncRoster,
      coverFor,
      artOf,
      artTargets,
      artSplash,
      artForecast,
      useArt,
      bondRank,
      supportBonus,
      linkFor,
      comboPartners,
      comboTargets,
      comboForecast,
      comboNameOf,
      useCombo,
      techOf,
      techPartners,
      techOptions,
      techBlocked,
      techArea,
      leapTile,
      useTech,
      previewTech,
      cantoReach,
      cantoTiles,
      useCanto,
      coverArt
    };
  }
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const r1 = (v) => Math.round(v * 10) / 10;
  function createLab(S2, C2) {
    function unitInfo(u) {
      return { uid: u.uid, name: u.name, cls: u.cls, lv: u.lv, hp: u.maxhp, pow: u.pow, skl: u.skl, spd: u.spd, def: u.def, res: u.res, mov: u.mov, weapon: u.weapon.name, range: [u.weapon.rmin, u.weapon.rmax], ai: u.ai, ...u.bonus === void 0 ? {} : { powBonus: u.bonus } };
    }
    function begin(st, roster, mode) {
      st.meta = {
        mode: mode || "chapter",
        startedAt: (/* @__PURE__ */ new Date()).toISOString(),
        startRoster: clone(roster.filter((r) => st.units.some((u) => u.uid === r.id))),
        enemies: st.units.filter((u) => u.team === "enemy").map(unitInfo)
      };
    }
    function rosterNow(st) {
      return st.units.filter((u) => u.team === "player").map((u) => ({ id: u.id, lv: u.lv, exp: u.exp, maxhp: u.maxhp, pow: u.pow, skl: u.skl, spd: u.spd, def: u.def, res: u.res, hp: u.hp, alive: u.alive, potions: u.potions }));
    }
    function aggregate(st) {
      const ids = st.units.filter((u) => u.team === "player").map((u) => u.uid);
      const isP = (uid) => ids.includes(uid);
      const z = () => ({ opportunities: 0, activeAttacks: 0, counterAttacks: 0, followUps: 0, attackRate: 0, hits: 0, misses: 0, crits: 0, evaded: 0, dmgDealt: 0, dmgTaken: 0, kills: 0, killShare: 0, exp: 0, expShare: 0, levelUps: 0, heals: 0, healAmount: 0, passiveHealAmount: 0, potions: 0, moveOnly: 0, fullWait: 0, defeated: 0 });
      const per = {};
      ids.forEach((id) => {
        per[id] = z();
      });
      const acted = {};
      const any = {};
      const phaseDone = /* @__PURE__ */ new Set();
      const turns = [];
      for (const e of st.log) {
        if (e.type === "turn") turns.push(e);
        else if (e.type === "enemyPhase") phaseDone.add(e.t);
        else if (e.type === "action") {
          (any[e.t] = any[e.t] || /* @__PURE__ */ new Set()).add(e.unit);
          if (e.kind !== "wait" || e.moved) (acted[e.t] = acted[e.t] || /* @__PURE__ */ new Set()).add(e.unit);
          if (e.kind === "wait" && e.moved) per[e.unit].moveOnly++;
        } else if (e.type === "strike") {
          if (isP(e.att)) {
            const p = per[e.att];
            if (e.role === "active") p.activeAttacks++;
            else if (e.role === "counter") p.counterAttacks++;
            else p.followUps++;
            if (e.hit) p.hits++;
            else p.misses++;
            if (e.crit) p.crits++;
            p.dmgDealt += e.dmg;
            if (e.kill) p.kills++;
          } else if (isP(e.tgt)) {
            per[e.tgt].dmgTaken += e.dmg;
            if (!e.hit) per[e.tgt].evaded++;
          }
        } else if (e.type === "exp") {
          per[e.unit].exp += e.amt;
        } else if (e.type === "levelup") per[e.unit].levelUps++;
        else if (e.type === "heal") {
          if (e.src === "staff") {
            per[e.unit].heals++;
            per[e.unit].healAmount += e.amt;
          } else if (e.src === "passive") per[e.unit].passiveHealAmount += e.amt;
        } else if (e.type === "potion") per[e.unit].potions++;
        else if (e.type === "retreat") per[e.unit].defeated++;
      }
      for (const t of turns) for (const id of t.alive) {
        if (!per[id]) continue;
        const done = phaseDone.has(t.t);
        if (!done && !(any[t.t] && any[t.t].has(id))) continue;
        per[id].opportunities++;
        if (!(acted[t.t] && acted[t.t].has(id))) per[id].fullWait++;
      }
      const sum = (k) => ids.reduce((a, id) => a + per[id][k], 0);
      const totalKills = sum("kills"), totalExp = sum("exp");
      for (const id of ids) {
        const p = per[id], u = st.units.find((x) => x.uid === id), s0 = st.meta && st.meta.startRoster.find((r) => r.id === id);
        p.attackRate = p.opportunities ? r1(p.activeAttacks / p.opportunities * 100) : 0;
        p.killShare = totalKills ? r1(p.kills / totalKills * 100) : 0;
        p.expShare = totalExp ? r1(p.exp / totalExp * 100) : 0;
        p.lvStart = s0 ? s0.lv : u.lv;
        p.lvEnd = u.lv;
        p.statGain = s0 ? S2.STAT_KEYS.map((k) => u[k] - s0[k]) : null;
        p.hpEnd = u.hp;
        p.aliveEnd = u.alive;
      }
      const enemies = st.units.filter((u) => u.team === "enemy");
      return {
        result: st.result || C2.outcome(st) || "unfinished",
        turns: st.turn,
        playerUnits: ids.length,
        enemiesTotal: enemies.length,
        enemiesDefeated: enemies.filter((u) => !u.alive).length,
        totalDmgDealt: sum("dmgDealt"),
        totalDmgTaken: sum("dmgTaken"),
        totalExp,
        perChar: per
      };
    }
    function review(st, withLog) {
      const cfg = S2.CFG, m = st.meta || {};
      return {
        kind: "ginka-slg-lab-review",
        appVersion: APP_VERSION,
        schema: SCHEMA,
        preset: cfg.preset,
        basedOn: cfg.basedOn || null,
        exportedAt: (/* @__PURE__ */ new Date()).toISOString(),
        mode: m.mode || null,
        stage: st.stageIdx + 1,
        stageTitle: st.stage.title,
        objective: st.stage.objective,
        seed: st.seed,
        result: st.result || C2.outcome(st) || "unfinished",
        turns: st.turn,
        startRoster: m.startRoster || null,
        endRoster: rosterNow(st),
        enemies: m.enemies || null,
        summary: aggregate(st),
        logLegend: "strike.role: active=能動攻撃 / counter=反撃 / follow=能動側の追撃 / counterFollow=反撃側の追撃。action.kind: attack|heal|potion|wait|seize(moved=移動を伴う)。heal.src: staff|passive|terrain。敵のuidは「兵種#通し番号」",
        log: withLog === false ? void 0 : st.log,
        config: cfg
      };
    }
    function bundle(reviews) {
      const cfgs = reviews.map((r) => JSON.stringify(r.config));
      const same = cfgs.every((c) => c === cfgs[0]);
      return {
        kind: "ginka-slg-lab-review-bundle",
        appVersion: APP_VERSION,
        schema: SCHEMA,
        exportedAt: (/* @__PURE__ */ new Date()).toISOString(),
        preset: reviews[0] ? reviews[0].preset : null,
        config: same && reviews[0] ? reviews[0].config : void 0,
        battles: reviews.map((r) => {
          if (!same) return r;
          const o = Object.assign({}, r);
          delete o.config;
          return o;
        })
      };
    }
    return { begin, rosterNow, aggregate, review, bundle };
  }
  function createEngine(config) {
    const data = buildGameData(config);
    const core = createCore(data);
    const lab = createLab(data, core);
    return { cfg: data.CFG, data, core, lab };
  }
  function createLegacyGlobal() {
    let engine;
    const S2 = {
      MAP_W: BASE.MAP_W,
      MAP_H: BASE.MAP_H,
      TERRAIN: BASE.TERRAIN,
      WEAPONS: BASE.WEAPONS,
      STAT_NAMES: BASE.STAT_NAMES,
      STAT_KEYS: BASE.STAT_KEYS,
      BASE: { CHARS: clone$1(BASE.CHARS), STAGES: BASE.STAGES, BOSSES: clone$1(BASE.BOSSES), ENEMY_CLASSES: clone$1(BASE.ENEMY_CLASSES) }
    };
    const K2 = {
      APP_VERSION,
      SCHEMA,
      clone: clone$1,
      DEFAULT_RULES,
      DEFAULT_EXP,
      passiveDesc,
      ORIG_TO_GINKA,
      PRESETS,
      PRESET_LABELS,
      preset,
      validate,
      // 設定を差し替える。エンジンを作り直し、S の実行時データを入れ替える(原本の K.apply と同じ見え方)
      apply(cfg) {
        return K2.use(createEngine(cfg));
      },
      /** 作ってあるエンジン(本編の戦場を足したものなど)に差し替える。設定の差し替え apply と同じ見え方になる */
      use(e) {
        engine = e;
        S2.CFG = engine.cfg;
        S2.CHAR_ORDER = engine.data.CHAR_ORDER;
        S2.CHARS = engine.data.CHARS;
        S2.BOSSES = engine.data.BOSSES;
        S2.ENEMY_CLASSES = engine.data.ENEMY_CLASSES;
        S2.STAGES = engine.data.STAGES;
        S2.WEAPONS = engine.data.WEAPONS;
        return engine.cfg;
      }
    };
    S2.Config = K2;
    S2.engine = () => engine;
    const probe = createEngine(preset("ginka_base"));
    const C2 = { key, dist, makeRng, triangle };
    for (const name of Object.keys(probe.core)) if (!(name in C2)) C2[name] = (...a) => engine.core[name](...a);
    const L = {};
    for (const name of Object.keys(probe.lab)) L[name] = (...a) => engine.lab[name](...a);
    S2.core = C2;
    S2.lab = L;
    K2.apply(preset("ginka_base"));
    return S2;
  }
  const G = globalThis;
  const DATA = G.SRPG;
  if (!DATA || !DATA.STAGES || !DATA.EXT) throw new Error("engine.bundle.js の前に js/data.js と js/data_ext.js を読み込んでください");
  const S = createLegacyGlobal();
  const K = S.Config;
  for (const k of Object.keys(DATA)) if (!(k in S)) S[k] = DATA[k];
  const storyOf = (i) => (i < DATA.STAGES.length ? DATA.STAGES[i] : DATA.EXT.STAGES[i - DATA.STAGES.length]) || {};
  const bossLines = (id) => DATA.BOSSES[id] || DATA.EXT.BOSSES[id] || {};
  Object.assign(K, { NSTAGE: 6, NSTAGE_MAX, extended, baseStage });
  S.core.milestone = () => S.CFG.rules.weaponMight === "milestone";
  K.APP_VERSION = "0.5.0";
  K.ENGINE = "common-engine";
  K.STORE_KEY = "ginka_slg_lab_config_v040";
  K.DEFAULT_PRESET = "ginka_base";
  K.registerPreset = function(name, label, cfg, makeDefault) {
    K.PRESETS[name] = () => {
      const o = Object.assign(JSON.parse(JSON.stringify(cfg)), { preset: name });
      delete o.basedOn;
      return o;
    };
    K.PRESET_LABELS[name] = label;
    if (makeDefault) K.DEFAULT_PRESET = name;
  };
  K.loadStored = function() {
    try {
      const raw2 = G.localStorage && G.localStorage.getItem(K.STORE_KEY);
      if (raw2) {
        const v = K.validate(JSON.parse(raw2));
        if (v.ok) return K.PRESETS[v.cfg.preset] ? K.validate(K.preset(v.cfg.preset)).cfg : v.cfg;
      }
    } catch {
    }
    return K.validate(K.preset(K.DEFAULT_PRESET)).cfg;
  };
  K.store = function(cfg) {
    try {
      G.localStorage.setItem(K.STORE_KEY, JSON.stringify(cfg));
      return true;
    } catch {
      return false;
    }
  };
  const applyEngine = K.apply;
  K.apply = function(cfg) {
    const out = applyEngine(cfg);
    S.STAGES.forEach((st, i) => {
      const src = storyOf(i);
      if (st.intro === void 0) st.intro = src.intro || [];
      if (st.outro === void 0) st.outro = src.outro || [];
    });
    for (const [id, b] of Object.entries(S.BOSSES)) {
      const src = bossLines(id);
      if (b.pre === void 0) b.pre = src.pre;
      if (b.death === void 0) b.death = src.death;
    }
    return out;
  };
  K.apply(K.preset("ginka_base"));
  G.SRPG = S;
})();
