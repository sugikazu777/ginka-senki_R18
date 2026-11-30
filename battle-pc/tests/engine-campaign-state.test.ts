/**
 * キャンペーン状態(Phase 4-1)の検査:
 *  - キャラクター定義・キャンペーン定義・既存の戦闘定義のつじつま(数値は現行のまま、既存の戦闘は fixed)
 *  - 初回勝利の成長記録、敗北時の不記録、再プレイ時の二重計上防止
 *  - 在籍状態の遷移(ミーナ・エリスは guest。レビューの決定どおり)
 *  - 再プレイ: 正規の記録とは別の領域だけで進み、保存・復元・再開・終了まで行っても正規の状態が変わらないこと
 *  - フラグの所有(章ごとの flagDefaults)と、共通関数を通した読み書き
 *  - 再プレイと新規キャンペーン開始の区別、章の解放制御がないこと
 *  - 状態が JSON で保存でき、引数の状態を書き換えないこと
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { BATTLES, CAMPAIGNS, checkCampaigns, createBattle, validateBattleDef, type BattleDef, type CampaignDef } from '../src/engine/battle/index.ts';
import {
  CHARACTERS, advanceAdv, battleInfo, beginReplay, campaignDefHash, chapterAdv, chapterFlags, checkMainCampaign, clearChapter, commitBattle, endReplay, flagOwner, getFlag,
  growthFromBattle, newCampaign, outcomeFromBattle, partyFor, reconcileCampaignState, resumeReplay,
  saveBattle, setFlag, startBattle, startChapter, validateCampaignRoster, validateCampaignState, type BattleOutcome, type CampaignState, type CharactersDef,
} from '../src/engine/campaign-state/index.ts';
import { makeRng } from '../src/engine/index.ts';
import { aggressivePolicy, autoplay, randomPolicy } from '../tools/battle/autoplay.ts';

const MAIN = CAMPAIGNS.main, EP01 = 'ep01-east-farm', EP02 = 'ep02-hollow';
const json = <T>(v: T): T => JSON.parse(JSON.stringify(v));
const fresh = () => newCampaign(MAIN, CHARACTERS, { playerName: '従者' });
/** 正規キャンペーンの全状態(再プレイ用の領域・実行セッション・書き込み回数を除いたすべて) */
const regular = (s: CampaignState) => { const { replay: _r, session: _s, revision: _v, ...rest } = json(s); return rest; };
const EP01_DEFAULTS = { minaMet: false, minaTemporaryAlly: false, eastFarmWolvesRepelled: false, minaTrustEstablished: false, episode01Completed: false };
const statuses = (s: CampaignState) => Object.fromEntries(Object.entries(s.roster).map(([id, r]) => [id, r.status]));

/** 第1話の戦闘を、検証用の自動プレイで勝つまで進める */
function wonEp01(party?: ReturnType<typeof partyFor>, needLevelUp = false) {
  for (let seed = 1; seed < 400; seed++) {
    const battle = createBattle(BATTLES[EP01], { party });
    autoplay(battle, needLevelUp ? randomPolicy : aggressivePolicy, makeRng(seed));
    if (battle.view().result === 'victory' && (!needLevelUp || battle.view().units.some((u) => ((u.detail as any).growth?.level ?? 1) > 1))) return battle;
  }
  throw new Error('第1話に勝てる手順が見つからない');
}
/** 第1話の ADV を進めて戦闘の手前まで(ミーナが一時同行する) */
function toEp01Battle() {
  let s = startChapter(fresh(), MAIN, CHARACTERS, 'ep01');
  s = setFlag(s, MAIN, CHARACTERS, 'ep01', 'minaMet');
  s = setFlag(s, MAIN, CHARACTERS, 'ep01', 'minaTemporaryAlly');
  return startBattle(s, MAIN, EP01);
}

test('定義: 本編キャンペーン・キャラクター定義・既存の戦闘定義のつじつまが合っている', () => {
  assert.deepEqual(checkMainCampaign(), []);
  assert.deepEqual(checkCampaigns(), []);
  for (const d of Object.values(BATTLES)) assert.deepEqual(validateBattleDef(d), [], d.id);
});

test('定義: キャラクター定義の初期値と成長表は、現行の戦闘定義と同じ数値', () => {
  const unit = (b: string, id: string) => BATTLES[b].units.find((u) => u.id === id)!;
  for (const [b, id] of [[EP01, 'lilia'], [EP01, 'mina'], [EP02, 'lilia'], [EP02, 'mina'], [EP02, 'elis'], ['s01-six', 'lilia'], ['s01-six', 'mina'], ['s01-six', 'elis']]) {
    const u = unit(b, id), c = CHARACTERS.characters[id];
    assert.deepEqual({ name: c.name, role: c.role, maxHp: c.initial.maxHp, atk: c.initial.atk, def: c.initial.def, res: c.initial.res }, { name: u.name, role: u.role, maxHp: u.maxHp, atk: u.atk, def: u.def, res: u.res }, `${b} ${id}`);
    assert.deepEqual([c.initial.level, c.initial.exp, c.initial.speed], [1, 0, 0]);
  }
  const tables = BATTLES[EP01].rules.exp!.tables;
  assert.deepEqual(CHARACTERS.characters.lilia.growth, tables.lilia);
  assert.deepEqual(CHARACTERS.defaultGrowth, tables.default);
  assert.equal(CHARACTERS.characters.mina.growth, undefined, 'ミーナは現行どおり既定の成長表');
});

test('定義: 既存の戦闘定義は fixed のまま。ロスターの値は戦闘へ渡らない', () => {
  let s = toEp01Battle();
  s = commitBattle(s, MAIN, CHARACTERS, EP01, outcomeFromBattle(wonEp01()));
  for (const d of Object.values(BATTLES)) {
    assert.equal(d.party, undefined, d.id + ' に party の宣言はない(既定の fixed)');
    assert.equal(partyFor(s, d), undefined, d.id);
  }
  // 第1話で成長していても、第2話の味方は戦闘定義の値のまま
  assert.ok(s.roster.lilia.level > 1 || s.roster.lilia.exp > 0);
  const a = createBattle(BATTLES[EP02], { party: partyFor(s, BATTLES[EP02]) }).view(), b = createBattle(BATTLES[EP02]).view();
  assert.deepEqual(json(a.units), json(b.units));
  assert.equal(a.units.find((u) => u.id === 'lilia')!.hp, 24);
});

test('定義の検査: 誤りを見つける', () => {
  const bad = (edit: (c: CampaignDef, ch: CharactersDef, b: Record<string, BattleDef>) => void) => {
    const c = json(MAIN), ch = json(CHARACTERS), b = json(BATTLES) as Record<string, BattleDef>;
    edit(c, ch, b);
    return validateCampaignRoster(c, ch, b).join(' / ');
  };
  assert.match(bad((c) => { c.chapters[0].roster![0].char = 'nobody'; }), /nobody の定義がない/);
  assert.match(bad((c) => { (c.chapters[0].roster![0] as { status: string }).status = 'member'; }), /在籍状態 member/);
  assert.match(bad((c) => { c.chapters[0].roster![0].at = { battleWon: EP02 }; }), /battleWon の戦闘 ep02-hollow がこの章にない/);
  assert.match(bad((c) => { (c.chapters[0].roster![0] as { at: unknown }).at = 'sometime'; }), /at の書き方/);
  assert.match(bad((_c, ch) => { ch.characters.mina.name = 'ミナ'; }), /名前/);
  // フラグ: 複数の章が同じフラグを所有できない。所有されていないフラグは使えない
  assert.match(bad((c) => { c.chapters[1].flagDefaults!.minaMet = false; }), /フラグ minaMet を、章 ep01 と章 ep02 の両方が所有/);
  assert.match(bad((c) => { delete c.chapters[0].flagDefaults!.minaTemporaryAlly; }), /ロスターの出来事: フラグ minaTemporaryAlly が、どの章の flagDefaults にもない/);
  assert.match(bad((c) => { delete c.chapters[1].flagDefaults!.ch2_battle_healed; }), /戦闘 ep02-hollow: フラグ ch2_battle_healed が、どの章/);
  assert.match(bad((c) => { c.chapters[1].flagDefaults!.eastFarmWolvesRepelled = false; delete c.chapters[0].flagDefaults!.eastFarmWolvesRepelled; }), /戦闘 ep01-east-farm: フラグ eastFarmWolvesRepelled を所有するのは章 ep02/);
  assert.match(bad((c) => { (c.chapters[0].flagDefaults as Record<string, unknown>).minaMet = null; }), /初期値/);
  assert.match(bad((_c, ch) => { ch.characters.lilia.initial.atk = 1.5; }), /initial\.atk/);
  assert.match(bad((_c, _ch, b) => { b[EP02].party = { stats: 'carry' }; delete (_ch.characters as Record<string, unknown>).elis; }), /carry なのに elis/);
  // 同じ味方が、fixed の戦闘2つで成長する構成は受け付けない(後の記録が前の成長を上書きするため)
  assert.match(bad((_c, _ch, b) => { b[EP02].rules.exp = json(b[EP01].rules.exp); b[EP02].units[0].growth = { level: 1, exp: 0, speed: 0 }; }), /lilia が.*両方で成長する/);
  assert.match(validateBattleDef({ ...json(BATTLES[EP01]), party: { stats: 'keep' as 'fixed' } }).join(), /party\.stats/);
});

test('新規キャンペーン: どの章も最初から開いている(解放制御なし)。ロスターは空', () => {
  const s = fresh();
  assert.deepEqual(Object.fromEntries(Object.entries(s.chapters).map(([id, c]) => [id, c.status])), { ep01: 'open', ep02: 'open' });
  assert.deepEqual(s.roster, {}); assert.equal(s.current, null); assert.equal(s.replay, null); assert.equal(s.session, null);
  assert.deepEqual(s.flags, { ...EP01_DEFAULTS, ch2_battle_healed: false }, 'フラグは各章の初期値から始まる');
  assert.deepEqual(chapterFlags(s, MAIN, 'ep01'), EP01_DEFAULTS);
  assert.equal(s.defHash, campaignDefHash(MAIN, CHARACTERS));
  assert.deepEqual(s.chapters.ep01.battles[EP01], { status: 'pending', cleared: false, rewarded: false, outcome: null, rounds: null, wins: 0, attempts: 0, save: null });
  assert.deepEqual(validateCampaignState(s, MAIN, CHARACTERS), []);
});

test('初回勝利: 成長・結果・フラグが1回でまとめて記録される', () => {
  const before = toEp01Battle(), frozen = json(before);
  const battle = wonEp01(partyFor(before, BATTLES[EP01])), out = outcomeFromBattle(battle), growth = growthFromBattle(battle);
  assert.deepEqual(Object.keys(growth).sort(), ['lilia', 'mina']);
  assert.ok(Object.values(growth).every((g) => g.level > 1 || g.exp > 0), '2人とも経験値を得ている');
  const s = commitBattle(before, MAIN, CHARACTERS, EP01, out);
  assert.deepEqual(before, frozen, '引数の状態は書き換えない');
  for (const id of ['lilia', 'mina']) {
    assert.deepEqual({ level: s.roster[id].level, exp: s.roster[id].exp, stats: s.roster[id].stats }, growth[id], id);
    assert.equal(s.roster[id].source, EP01);
  }
  const b = s.chapters.ep01.battles[EP01];
  assert.deepEqual({ status: b.status, cleared: b.cleared, rewarded: b.rewarded, outcome: b.outcome, rounds: b.rounds, wins: b.wins, attempts: b.attempts, save: b.save },
    { status: 'won', cleared: true, rewarded: true, outcome: 'rout', rounds: battle.view().round, wins: 1, attempts: 1, save: null });
  assert.equal(getFlag(s, MAIN, 'eastFarmWolvesRepelled'), true, '戦闘中に立ったフラグ');
  assert.equal(getFlag(before, MAIN, 'eastFarmWolvesRepelled'), false);
  assert.equal(s.chapters.ep01.status, 'open', '章のクリアは別の操作');
  assert.deepEqual(validateCampaignState(json(s), MAIN, CHARACTERS), []);
});

test('初回勝利: Lv アップした味方は、上がった後の Lv・EXP・能力値で記録される', () => {
  const battle = wonEp01(undefined, true), growth = growthFromBattle(battle);
  const [id, g] = Object.entries(growth).find(([, v]) => v.level > 1)!;
  const base = CHARACTERS.characters[id].initial;
  assert.ok(g.stats.maxHp > base.maxHp && g.stats.atk > base.atk, 'Lv アップで能力値が上がっている');
  const s = commitBattle(toEp01Battle(), MAIN, CHARACTERS, EP01, outcomeFromBattle(battle));
  assert.deepEqual({ level: s.roster[id].level, exp: s.roster[id].exp, stats: s.roster[id].stats }, g);
  assert.ok(s.roster[id].exp < BATTLES[EP01].rules.exp!.perLevel);
});

test('敗北: 成長もフラグも記録しない。再挑戦で勝った分だけが確定する', () => {
  const start = toEp01Battle(), initial = json(start.roster);
  const lost: BattleOutcome = { result: 'defeat', outcome: 'leaderDown', rounds: 3, flags: { eastFarmWolvesRepelled: true }, growth: { lilia: { level: 2, exp: 40, stats: { maxHp: 34, atk: 13, def: 4, res: 2, speed: 0 } } } };
  let s = saveBattle(start, MAIN, EP01, { round: 2 });
  assert.deepEqual(s.chapters.ep01.battles[EP01].save, { round: 2 });
  s = commitBattle(s, MAIN, CHARACTERS, EP01, lost);
  assert.deepEqual(s.roster, initial, '敗北ではロスターは変わらない');
  assert.equal(getFlag(s, MAIN, 'eastFarmWolvesRepelled'), false, '敗北ではフラグも書かない');
  const b = s.chapters.ep01.battles[EP01];
  assert.deepEqual([b.status, b.cleared, b.rewarded, b.outcome, b.wins, b.save], ['lost', false, false, null, 0, null]);
  // 再挑戦: 最初から作り直した戦闘で勝つ
  s = startBattle(s, MAIN, EP01);
  assert.equal(s.chapters.ep01.battles[EP01].status, 'inProgress');
  const battle = wonEp01(partyFor(s, BATTLES[EP01]));
  s = commitBattle(s, MAIN, CHARACTERS, EP01, outcomeFromBattle(battle));
  assert.deepEqual({ level: s.roster.lilia.level, exp: s.roster.lilia.exp, stats: s.roster.lilia.stats }, growthFromBattle(battle).lilia, '勝った戦闘の値だけ(負けた戦闘の分は足されない)');
  assert.deepEqual([s.chapters.ep01.battles[EP01].attempts, s.chapters.ep01.battles[EP01].wins, s.chapters.ep01.battles[EP01].rewarded], [2, 1, true]);
});

/** 第1話クリア済み、第2話は戦闘の途中、という正規の進行を作る */
function midCampaign() {
  let s = toEp01Battle();
  s = setFlag(s, MAIN, CHARACTERS, 'ep01', 'minaTrustEstablished');
  s = commitBattle(s, MAIN, CHARACTERS, EP01, outcomeFromBattle(wonEp01()));
  s = advanceAdv(s, MAIN, 'ep01', { scene: 12, line: 4 });
  s = setFlag(s, MAIN, CHARACTERS, 'ep01', 'episode01Completed');
  s = clearChapter(s, MAIN, CHARACTERS, 'ep01');
  s = startChapter(s, MAIN, CHARACTERS, 'ep02');
  s = advanceAdv(s, MAIN, 'ep02', { scene: 4, line: 0, mode: 'battle' });
  s = startBattle(s, MAIN, EP02);
  s = setFlag(s, MAIN, CHARACTERS, 'ep02', 'ch2_battle_healed');
  return saveBattle(s, MAIN, EP02, { round: 2, units: ['lilia', 'mina', 'elis'] });
}
const BIG: BattleOutcome = { result: 'victory', outcome: 'other', rounds: 9, flags: { eastFarmWolvesRepelled: true }, growth: { lilia: { level: 9, exp: 99, stats: { maxHp: 99, atk: 99, def: 99, res: 99, speed: 9 } }, mina: { level: 9, exp: 99, stats: { maxHp: 99, atk: 99, def: 99, res: 99, speed: 9 } } } };

test('再プレイ: クリア済みの章は、再プレイを始めないかぎり書き換えられない', () => {
  const s = midCampaign();
  assert.throws(() => startChapter(s, MAIN, CHARACTERS, 'ep01'), /クリア済み.*beginReplay/);
  assert.throws(() => advanceAdv(s, MAIN, 'ep01', { scene: 1 }), /クリア済み/);
  assert.throws(() => setFlag(s, MAIN, CHARACTERS, 'ep01', 'minaMet', false), /クリア済み/);
  assert.throws(() => startBattle(s, MAIN, EP01), /クリア済み/);
  assert.throws(() => saveBattle(s, MAIN, EP01, {}), /クリア済み/);
  assert.throws(() => commitBattle(s, MAIN, CHARACTERS, EP01, BIG), /クリア済み/);
  assert.throws(() => clearChapter(s, MAIN, CHARACTERS, 'ep01'), /クリア済み/);
});

test('再プレイ: フラグ・ADV・戦闘を変更し、保存・復元・再開・終了まで行っても、正規キャンペーンの全状態は変わらない', () => {
  const base = midCampaign(), kept = regular(base);
  const same = (s: CampaignState, at: string) => assert.deepEqual(regular(s), kept, '正規の状態が変わった: ' + at);
  assert.equal(getFlag(base, MAIN, 'minaMet'), true);

  // 新規開始: 再プレイ用の領域が、その章の初期値で作られる
  let s = beginReplay(base, MAIN, 'ep01');
  same(s, 'beginReplay');
  assert.deepEqual(s.replay, { chapter: 'ep01', adv: {}, flags: EP01_DEFAULTS, battles: { [EP01]: { status: 'pending', outcome: null, rounds: null, save: null } } });
  assert.deepEqual(s.session, { mode: 'replay', chapter: 'ep01' });
  assert.deepEqual(s.current, { chapter: 'ep02' }, '正規の current は変わらない');

  // フラグ: その章のフラグは再プレイ用の値(正規の古い値へ戻らない)。ほかの章のフラグは正規の値
  assert.deepEqual(chapterFlags(s, MAIN, 'ep01'), EP01_DEFAULTS, '正規では true の minaMet なども、再プレイでは初期値');
  assert.equal(getFlag(s, MAIN, 'ch2_battle_healed'), true, '第2話のフラグは正規の値');
  delete (s.replay!.flags as Record<string, unknown>).minaMet; // 再プレイ用の値が欠けていても、正規の値ではなく初期値を返す
  assert.equal(getFlag(s, MAIN, 'minaMet'), false);
  s = setFlag(s, MAIN, CHARACTERS, 'ep01', 'minaMet'); same(s, 'setFlag');
  s = setFlag(s, MAIN, CHARACTERS, 'ep01', 'minaTemporaryAlly'); same(s, 'setFlag(加入のフラグ)');
  assert.deepEqual([s.roster, s.chapters.ep01.rosterApplied], [base.roster, base.chapters.ep01.rosterApplied], '再プレイではロスターの出来事は起こらない');
  assert.deepEqual([getFlag(s, MAIN, 'minaMet'), getFlag(s, MAIN, 'minaTemporaryAlly'), getFlag(s, MAIN, 'minaTrustEstablished')], [true, true, false]);

  // ADV
  s = advanceAdv(s, MAIN, 'ep01', { scene: 3, line: 7 }); same(s, 'advanceAdv');
  assert.deepEqual(chapterAdv(s, 'ep01'), { scene: 3, line: 7 });
  assert.deepEqual(chapterAdv(s, 'ep02'), { scene: 4, line: 0, mode: 'battle' });

  // 戦闘: 開始、途中の保存
  s = startBattle(s, MAIN, EP01); same(s, 'startBattle');
  s = saveBattle(s, MAIN, EP01, { round: 2, note: '再プレイ中' }); same(s, 'saveBattle');
  assert.deepEqual(battleInfo(s, MAIN, EP01), { status: 'inProgress', outcome: null, rounds: null, save: { round: 2, note: '再プレイ中' }, replay: true });
  assert.deepEqual(battleInfo(s, MAIN, EP02), { status: 'inProgress', outcome: null, rounds: null, save: { round: 2, units: ['lilia', 'mina', 'elis'] }, replay: false });

  // 保存 → 復元(ブラウザを閉じて開き直す)→ 途中から再開
  s = JSON.parse(JSON.stringify(s));
  assert.deepEqual(validateCampaignState(s, MAIN, CHARACTERS), []);
  s = resumeReplay(s, 'ep01'); same(s, 'resumeReplay');
  assert.deepEqual(battleInfo(s, MAIN, EP01).save, { round: 2, note: '再プレイ中' }, '再プレイの続きから');
  assert.deepEqual(chapterAdv(s, 'ep01'), { scene: 3, line: 7 });
  assert.equal(getFlag(s, MAIN, 'minaTemporaryAlly'), true);

  // 戦闘: 敗北 → 再挑戦 → 勝利(もっと大きい成長を渡しても記録されない)
  s = commitBattle(s, MAIN, CHARACTERS, EP01, { ...BIG, result: 'defeat' }); same(s, 'commitBattle(敗北)');
  assert.deepEqual(battleInfo(s, MAIN, EP01), { status: 'lost', outcome: null, rounds: null, save: null, replay: true });
  assert.equal(getFlag(s, MAIN, 'eastFarmWolvesRepelled'), false);
  s = startBattle(s, MAIN, EP01); same(s, 'startBattle(再挑戦)');
  s = commitBattle(s, MAIN, CHARACTERS, EP01, BIG); same(s, 'commitBattle(勝利)');
  assert.deepEqual(battleInfo(s, MAIN, EP01), { status: 'won', outcome: 'other', rounds: 9, save: null, replay: true }, 'ADV の分岐に使う結果の種類・ラウンド数は再プレイ用の領域に持つ');
  assert.equal(getFlag(s, MAIN, 'eastFarmWolvesRepelled'), true);
  assert.notEqual(s.roster.lilia.level, 9);

  // 終了: 再プレイ用の領域を捨て、正規の進行へ戻る
  s = advanceAdv(s, MAIN, 'ep01', { scene: 12, line: 0 });
  s = clearChapter(s, MAIN, CHARACTERS, 'ep01'); same(s, 'clearChapter(再プレイの終了)');
  assert.equal(s.replay, null);
  assert.deepEqual(s.session, { mode: 'campaign', chapter: 'ep02' });
  assert.deepEqual(chapterFlags(s, MAIN, 'ep01'), chapterFlags(base, MAIN, 'ep01'), '終了後は正規のフラグ');
  assert.deepEqual(chapterAdv(s, 'ep01'), { scene: 12, line: 4 });
  const b = s.chapters.ep01.battles[EP01];
  assert.deepEqual([b.status, b.cleared, b.rewarded, b.wins, b.attempts], ['won', true, true, 1, 1], '再プレイの勝敗は正規の回数に数えない');
  assert.deepEqual(validateCampaignState(json(s), MAIN, CHARACTERS), []);
  assert.deepEqual(regular(base), kept, '元の状態も書き換えていない');

  // 第2話の正規の進行は、そのまま続けられる
  s = commitBattle(s, MAIN, CHARACTERS, EP02, { result: 'victory', outcome: 'held', rounds: 5, flags: { ch2_battle_healed: true }, growth: {} });
  assert.equal(s.chapters.ep02.battles[EP02].cleared, true);
});

test('再プレイ: 新規開始と途中からの再開は別の操作。同時に進められる再プレイは1つ。途中でやめられる', () => {
  let s = midCampaign();
  assert.throws(() => beginReplay(s, MAIN, 'ep02'), /未クリア/);
  assert.throws(() => resumeReplay(s, 'ep01'), /進行中ではない/);
  assert.throws(() => endReplay(s), /進行中ではない/);

  s = advanceAdv(beginReplay(s, MAIN, 'ep01'), MAIN, 'ep01', { scene: 5 });
  assert.throws(() => beginReplay(s, MAIN, 'ep01'), /再プレイが進行中/, '進行中の再プレイを黙って捨てない');
  assert.deepEqual(resumeReplay(s, 'ep01').replay, s.replay, '再開では再プレイ用の領域は変わらない');

  // 再プレイを置いたまま、正規の進行(第2話)を進められる。再プレイ用の領域は残る
  const replay = json(s.replay);
  s = startChapter(s, MAIN, CHARACTERS, 'ep02');
  assert.deepEqual(s.session, { mode: 'campaign', chapter: 'ep02' });
  s = commitBattle(s, MAIN, CHARACTERS, EP02, { result: 'victory', outcome: 'withdrawn', rounds: 3, flags: {}, growth: {} });
  s = clearChapter(s, MAIN, CHARACTERS, 'ep02');
  assert.deepEqual(s.replay, replay);
  assert.deepEqual([s.chapters.ep02.status, s.roster.mina.status, s.roster.elis.status], ['cleared', 'away', 'guest']);

  // 第2話もクリア済みになった。別の章の再プレイは、いまの再プレイを捨てると明示した時だけ始められる
  assert.throws(() => beginReplay(s, MAIN, 'ep02'), /章 ep01 の再プレイが進行中/);
  const kept = regular(s);
  s = beginReplay(s, MAIN, 'ep02', { discard: true });
  assert.deepEqual([s.replay!.chapter, s.replay!.flags, s.session], ['ep02', { ch2_battle_healed: false }, { mode: 'replay', chapter: 'ep02' }]);
  assert.equal(getFlag(s, MAIN, 'ch2_battle_healed'), false, '第2話の再プレイ中は初期値から');
  assert.equal(getFlag(s, MAIN, 'minaMet'), true, '第1話のフラグは正規の値に戻っている');
  assert.throws(() => advanceAdv(s, MAIN, 'ep01', { scene: 1 }), /クリア済み/, '捨てた再プレイの章へは書けない');

  // 最初からやり直す再プレイ(同じ章)
  s = setFlag(s, MAIN, CHARACTERS, 'ep02', 'ch2_battle_healed');
  s = beginReplay(s, MAIN, 'ep02', { discard: true });
  assert.equal(getFlag(s, MAIN, 'ch2_battle_healed'), false);

  // 途中でやめる
  s = endReplay(s);
  assert.equal(s.replay, null); assert.deepEqual(s.session, { mode: 'campaign', chapter: 'ep02' });
  assert.deepEqual(regular(s), kept);

  // 最初からやり直すのは、新規キャンペーン開始だけ
  const again = newCampaign(MAIN, CHARACTERS);
  assert.deepEqual(again.roster, {}); assert.equal(again.chapters.ep01.battles[EP01].rewarded, false);
  assert.equal(s.chapters.ep01.battles[EP01].rewarded, true, '元の状態には影響しない');
});

test('未クリアの章の中で、勝ったことのある戦闘をもう一度戦っても、成長・フラグ・初回の記録は変わらない(二重計上しない)', () => {
  let s = commitBattle(toEp01Battle(), MAIN, CHARACTERS, EP01, outcomeFromBattle(wonEp01()));
  const roster = json(s.roster), flags = json(s.flags), first = json(s.chapters.ep01.battles[EP01]);
  s = commitBattle(startBattle(s, MAIN, EP01), MAIN, CHARACTERS, EP01, { ...BIG, flags: { eastFarmWolvesRepelled: false } });
  assert.deepEqual([s.roster, s.flags], [roster, flags]);
  let b = s.chapters.ep01.battles[EP01];
  assert.deepEqual([b.status, b.cleared, b.rewarded, b.outcome, b.rounds, b.wins, b.attempts], ['won', true, true, first.outcome, first.rounds, 2, 2]);
  s = commitBattle(startBattle(s, MAIN, EP01), MAIN, CHARACTERS, EP01, { ...BIG, result: 'defeat' });
  b = s.chapters.ep01.battles[EP01];
  assert.deepEqual([b.status, b.cleared, b.rewarded, b.wins, b.attempts], ['won', true, true, 2, 3]);
  assert.deepEqual([s.roster, s.flags], [roster, flags]);
});

test('フラグ: 所有する章でしか書けない。定義にないフラグは読み書きできない', () => {
  const s = startChapter(fresh(), MAIN, CHARACTERS, 'ep02');
  assert.equal(flagOwner(MAIN, 'minaMet'), 'ep01'); assert.equal(flagOwner(MAIN, 'ch2_battle_healed'), 'ep02'); assert.equal(flagOwner(MAIN, 'nothing'), null);
  assert.throws(() => setFlag(s, MAIN, CHARACTERS, 'ep02', 'minaMet'), /所有するのは章 ep01/);
  assert.throws(() => setFlag(s, MAIN, CHARACTERS, 'ep02', 'nothing'), /どの章の flagDefaults にもない/);
  assert.throws(() => getFlag(s, MAIN, 'nothing'), /どの章の flagDefaults にもない/);
  assert.throws(() => commitBattle(startBattle(s, MAIN, EP02), MAIN, CHARACTERS, EP02, { result: 'victory', flags: { nothing: true } }), /nothing/);
  assert.equal(getFlag(s, MAIN, 'minaMet'), false, '未プレイの章のフラグは初期値');
  const t = json(s); delete t.flags.minaMet; // 古い保存データにフラグが欠けていても初期値を返す
  assert.equal(getFlag(t, MAIN, 'minaMet'), false);
});

test('在籍状態: 第1話 → 第2話の通し(ミーナとエリスは guest。ミーナは各話の終わりに away)', () => {
  let s = startChapter(fresh(), MAIN, CHARACTERS, 'ep01');
  assert.deepEqual(statuses(s), { lilia: 'active' });
  assert.deepEqual(s.roster.lilia, { status: 'active', level: 1, exp: 0, stats: { maxHp: 32, atk: 12, def: 4, res: 2, speed: 0 }, joinedAt: 'ep01', source: null });
  s = setFlag(s, MAIN, CHARACTERS, 'ep01', 'minaMet');
  assert.deepEqual(statuses(s), { lilia: 'active' }, '出会っただけでは加わらない');
  s = setFlag(s, MAIN, CHARACTERS, 'ep01', 'minaTemporaryAlly', false);
  assert.deepEqual(statuses(s), { lilia: 'active' }, '偽の値では起こらない');
  s = setFlag(s, MAIN, CHARACTERS, 'ep01', 'minaTemporaryAlly');
  assert.deepEqual(statuses(s), { lilia: 'active', mina: 'guest' });
  s = commitBattle(startBattle(s, MAIN, EP01), MAIN, CHARACTERS, EP01, outcomeFromBattle(wonEp01()));
  const mina = json(s.roster.mina);
  s = clearChapter(s, MAIN, CHARACTERS, 'ep01');
  assert.deepEqual(statuses(s), { lilia: 'active', mina: 'away' });
  assert.deepEqual({ ...s.roster.mina, status: 'guest' }, mina, '不在になっても成長は保持');
  assert.equal(s.chapters.ep01.status, 'cleared');

  s = startChapter(s, MAIN, CHARACTERS, 'ep02');
  assert.deepEqual(statuses(s), { lilia: 'active', mina: 'guest', elis: 'guest' });
  assert.equal(s.roster.elis.joinedAt, 'ep02'); assert.equal(s.roster.mina.joinedAt, 'ep01');
  assert.deepEqual(s.current, { chapter: 'ep02' }); assert.deepEqual(s.session, { mode: 'campaign', chapter: 'ep02' });
  s = startChapter(s, MAIN, CHARACTERS, 'ep02'); // 続きから開き直しても同じ
  assert.deepEqual(statuses(s), { lilia: 'active', mina: 'guest', elis: 'guest' });
  s = commitBattle(startBattle(s, MAIN, EP02), MAIN, CHARACTERS, EP02, { result: 'victory', outcome: 'held', rounds: 5, flags: { ch2_battle_healed: true }, growth: {} });
  assert.equal(getFlag(s, MAIN, 'ch2_battle_healed'), true);
  assert.deepEqual([s.chapters.ep02.battles[EP02].outcome, s.chapters.ep02.battles[EP02].rewarded], ['held', true]);
  assert.deepEqual(json(s.roster.mina), mina, '第2話は経験値がないので能力値は変わらない');
  s = clearChapter(s, MAIN, CHARACTERS, 'ep02');
  assert.deepEqual(statuses(s), { lilia: 'active', mina: 'away', elis: 'guest' }, 'エリスは正式加入イベントまで guest のまま');
  assert.ok(!Object.values(s.roster).some((r) => r.status === 'active' && r !== s.roster.lilia));
  assert.deepEqual(validateCampaignState(json(s), MAIN, CHARACTERS), []);
});

test('在籍状態: 第2話を第1話未クリアで直接始められる。ミーナは初期値の guest で加わる', () => {
  let s = startChapter(fresh(), MAIN, CHARACTERS, 'ep02');
  assert.deepEqual(statuses(s), { lilia: 'active', mina: 'guest', elis: 'guest' });
  assert.deepEqual([s.roster.mina.level, s.roster.mina.exp, s.roster.mina.joinedAt], [1, 0, 'ep02']);
  assert.equal(s.chapters.ep01.status, 'open');
  // その後で第1話を遊んでも、成長は記録される(初回勝利)
  s = setFlag(startChapter(s, MAIN, CHARACTERS, 'ep01'), MAIN, CHARACTERS, 'ep01', 'minaTemporaryAlly');
  const battle = wonEp01();
  s = commitBattle(startBattle(s, MAIN, EP01), MAIN, CHARACTERS, EP01, outcomeFromBattle(battle));
  assert.equal(s.roster.lilia.level, growthFromBattle(battle).lilia.level);
});

test('ADV の進行: 場面番号などを書ける。章の状態やロスターは変わらない。状態は JSON で往復できる', () => {
  let s = startChapter(fresh(), MAIN, CHARACTERS, 'ep01');
  const r0 = s.revision;
  s = advanceAdv(s, MAIN, 'ep01', { scene: 3, line: 9 });
  s = advanceAdv(s, MAIN, 'ep01', { line: 10 });
  assert.deepEqual(s.chapters.ep01.adv, { scene: 3, line: 10 });
  assert.deepEqual(chapterAdv(s, 'ep01'), { scene: 3, line: 10 });
  assert.equal(s.revision, r0 + 2);
  assert.deepEqual(json(s), s);
  assert.throws(() => advanceAdv(s, MAIN, 'ep99', {}), /ep99/);
  assert.throws(() => startBattle(s, MAIN, 's01-six'), /s01-six/, 'S01 の6人戦は本編キャンペーンに含めない');
});

test('引き継ぎの仕組み(今後の戦闘用): carry を宣言した戦闘だけ、ロスターの Lv・EXP・能力値を受け取る', () => {
  let s = toEp01Battle();
  s = commitBattle(s, MAIN, CHARACTERS, EP01, outcomeFromBattle(wonEp01()));
  const r = s.roster.lilia;
  const carry: BattleDef = { ...json(BATTLES[EP02]), party: { stats: 'carry' } };
  const view = createBattle(carry, { party: partyFor(s, carry) }).view(), lilia = view.units.find((u) => u.id === 'lilia')!, d = lilia.detail as Record<string, any>;
  assert.deepEqual([lilia.maxHp, d.atk, d.def, d.res, d.growth.level, d.growth.exp, d.growth.speed], [r.stats.maxHp, r.stats.atk, r.stats.def, r.stats.res, r.level, r.exp, r.stats.speed]);
  assert.equal(lilia.hp, 24, 'scripted: 開始時HPは戦闘定義の値');
  assert.equal(view.units.find((u) => u.id === 'elis')!.hp, 26, 'ロスターにいない味方は戦闘定義の値');
  const full: BattleDef = { ...carry, party: { stats: 'carry', hp: 'full' } };
  assert.equal(createBattle(full, { party: partyFor(s, full) }).view().units.find((u) => u.id === 'lilia')!.hp, r.stats.maxHp);
  const fixedFull: BattleDef = { ...json(BATTLES[EP02]), party: { hp: 'full' } };
  const ff = createBattle(fixedFull, { party: partyFor(s, fixedFull) }).view().units.find((u) => u.id === 'lilia')!;
  assert.deepEqual([ff.hp, ff.maxHp, (ff.detail as Record<string, any>).atk], [32, 32, 12], 'fixed + full: 能力値は戦闘定義のまま、HPだけ最大');
});

test('状態の検査: 壊れた状態を見つける', () => {
  const ok = commitBattle(toEp01Battle(), MAIN, CHARACTERS, EP01, outcomeFromBattle(wonEp01()));
  const bad = (edit: (s: any) => void) => { const s = json(ok); edit(s); return validateCampaignState(s, MAIN, CHARACTERS).join(' / '); };
  assert.deepEqual(validateCampaignState(ok, MAIN, CHARACTERS), []);
  assert.match(validateCampaignState(null, MAIN, CHARACTERS).join(), /オブジェクトではない/);
  assert.match(bad((s) => { s.schema = 2; }), /schema/);
  assert.match(bad((s) => { s.campaign = 'playtest'; }), /campaign/);
  assert.match(bad((s) => { delete s.roster; }), /roster がない/);
  assert.match(bad((s) => { s.roster.lilia.status = 'member'; }), /status/);
  assert.match(bad((s) => { s.roster.lilia.stats.atk = 'x'; }), /stats\.atk/);
  assert.match(bad((s) => { delete s.chapters.ep02; }), /章 ep02 がない/);
  assert.match(bad((s) => { s.chapters.ep02.battles[EP02].rewarded = true; }), /未クリアなのに/);
  assert.match(bad((s) => { s.flags.unknownFlag = true; }), /unknownFlag/);
  assert.match(bad((s) => { s.replay = { chapter: 'ep01', adv: {}, flags: {}, battles: { [EP01]: { status: 'pending' } } }; }), /未クリアなのに再プレイ中/);
  assert.match(bad((s) => { s.session = { mode: 'replay', chapter: 'ep01' }; }), /その章の replay がない/);
  assert.match(bad((s) => { s.current = { chapter: 'ep99' }; }), /current/);
  const replaying = (edit: (s: any) => void) => { const s = json(beginReplay(clearChapter(ok, MAIN, CHARACTERS, 'ep01'), MAIN, 'ep01')); edit(s); return validateCampaignState(s, MAIN, CHARACTERS).join(' / '); };
  assert.equal(replaying(() => { }), '');
  assert.match(replaying((s) => { s.replay.flags.ch2_battle_healed = true; }), /章 ep01 のものではない/);
  assert.match(replaying((s) => { delete s.replay.battles[EP01]; }), /replay: 戦闘 ep01-east-farm の status/);
  assert.match(replaying((s) => { s.replay.chapter = 'ep99'; }), /replay の章/);
});

test('ロスターの出来事: 固有の id で「起こし済み」を覚える。定義の並びが変わっても、もう一度は起こらない', () => {
  let s = setFlag(startChapter(fresh(), MAIN, CHARACTERS, 'ep01'), MAIN, CHARACTERS, 'ep01', 'minaTemporaryAlly');
  assert.deepEqual(s.chapters.ep01.rosterApplied, ['ep01-start-lilia', 'ep01-mina-joins-as-guest']);
  // 並べ替え、先頭に新しい出来事を足した定義
  const def2: CampaignDef = json(MAIN);
  def2.chapters[0].roster!.reverse();
  def2.chapters[0].roster!.unshift({ id: 'ep01-new-event', at: 'clear', char: 'lilia', status: 'active' });
  s = reconcileCampaignState(s, def2, CHARACTERS);
  assert.deepEqual(validateCampaignState(s, def2, CHARACTERS), []);
  s.roster.mina.status = 'active'; // 物語の加入イベントで正式加入した、という想定
  s = setFlag(s, def2, CHARACTERS, 'ep01', 'minaTemporaryAlly'); // 同じフラグがもう一度立っても、起こし済みの出来事は起こらない
  s = startChapter(s, def2, CHARACTERS, 'ep01');
  assert.equal(s.roster.mina.status, 'active');
  s = clearChapter(s, def2, CHARACTERS, 'ep01');
  assert.deepEqual(s.chapters.ep01.rosterApplied, ['ep01-start-lilia', 'ep01-mina-joins-as-guest', 'ep01-new-event', 'ep01-clear-mina-away']);
  // id の重複・欠けは定義の検査で見つける
  const dup: CampaignDef = json(MAIN); dup.chapters[1].roster![0].id = 'ep01-start-lilia';
  assert.match(validateCampaignRoster(dup, CHARACTERS, BATTLES).join(), /id ep01-start-lilia が重複/);
  const none: CampaignDef = json(MAIN); delete (none.chapters[0].roster![0] as { id?: string }).id;
  assert.match(validateCampaignRoster(none, CHARACTERS, BATTLES).join(), /id がない/);
});

test('状態の検査: 定義の識別値・ロスター・フラグ・戦闘の記録・再プレイ・実行セッションのつじつま', () => {
  let ok = commitBattle(toEp01Battle(), MAIN, CHARACTERS, EP01, outcomeFromBattle(wonEp01()));
  ok = beginReplay(clearChapter(ok, MAIN, CHARACTERS, 'ep01'), MAIN, 'ep01');
  ok = saveBattle(startBattle(ok, MAIN, EP01), MAIN, EP01, { round: 1 });
  assert.deepEqual(validateCampaignState(json(ok), MAIN, CHARACTERS), []);
  const bad = (edit: (s: any) => void) => { const s = json(ok); edit(s); return validateCampaignState(s, MAIN, CHARACTERS).join(' / '); };
  const cases: [string, (s: any) => void, RegExp][] = [
    ['定義の識別値', (s) => { s.defHash = '00000000'; }, /defHash/],
    ['書き込み回数', (s) => { s.revision = -1; }, /revision/],
    ['名前', (s) => { s.playerName = 5; }, /playerName/],
    ['項目の欠け', (s) => { delete s.replay; }, /replay がない/],
    ['知らないキャラクター', (s) => { s.roster.nobody = json(s.roster.lilia); }, /nobody のキャラクター定義がない/],
    ['負の能力値', (s) => { s.roster.lilia.stats.atk = -1; }, /stats\.atk/],
    ['加入した章', (s) => { s.roster.lilia.joinedAt = 'ep99'; }, /joinedAt/],
    ['成長の記録元', (s) => { s.roster.lilia.source = 'nowhere'; }, /source の戦闘がない/],
    ['成長の記録元が未記録', (s) => { s.roster.lilia.source = EP02; }, /記録済みになっていない/],
    ['フラグの値', (s) => { s.flags.minaMet = null; }, /minaMet の値が真偽/],
    ['フラグの欠け', (s) => { delete s.flags.ch2_battle_healed; }, /ch2_battle_healed の値がない/],
    ['知らない章', (s) => { s.chapters.ep99 = json(s.chapters.ep02); }, /章 ep99 がキャンペーン定義にない/],
    ['知らない戦闘', (s) => { s.chapters.ep02.battles.other = json(s.chapters.ep02.battles[EP02]); }, /戦闘 other がキャンペーン定義にない/],
    ['起こし済みの出来事', (s) => { s.chapters.ep01.rosterApplied.push('unknown-event'); }, /unknown-event.*定義にない/],
    ['起こし済みの出来事の重複', (s) => { s.chapters.ep01.rosterApplied.push('ep01-start-lilia'); }, /重複/],
    ['出来事とロスターの矛盾', (s) => { delete s.roster.mina; }, /起こし済みなのに mina がロスターにいない/],
    ['添字のままの記録', (s) => { s.chapters.ep01.rosterApplied = [0, 1, 2]; }, /定義にない/],
    ['クリア済みで未記録', (s) => { s.chapters.ep01.battles[EP01].rewarded = false; }, /クリア済みなのに成長が未記録/],
    ['クリア済みで勝っていない', (s) => { s.chapters.ep01.battles[EP01].status = 'lost'; }, /status が won でない/],
    ['クリア済みで勝利数 0', (s) => { s.chapters.ep01.battles[EP01].wins = 0; }, /wins が 0/],
    ['未クリアで勝利', (s) => { s.chapters.ep02.battles[EP02].status = 'won'; }, /未クリアなのに status が won/],
    ['未クリアで結果あり', (s) => { s.chapters.ep02.battles[EP02].outcome = 'held'; }, /未クリアなのに初回の結果/],
    ['回数', (s) => { s.chapters.ep02.battles[EP02].attempts = 1.5; }, /wins・attempts/],
    ['再プレイのフラグの欠け', (s) => { delete s.replay.flags.minaMet; }, /replay: フラグ minaMet の値がない/],
    ['再プレイのフラグの値', (s) => { s.replay.flags.minaMet = {}; }, /replay: フラグ minaMet の値が真偽/],
    ['再プレイに別の章の戦闘', (s) => { s.replay.battles[EP02] = json(s.replay.battles[EP01]); }, /replay: 戦闘 ep02-hollow は章 ep01 のものではない/],
    ['再プレイで勝っていないのに結果', (s) => { s.replay.battles[EP01].outcome = 'rout'; }, /勝っていないのに結果/],
    ['未クリアの章の再プレイ', (s) => { s.replay.chapter = 'ep02'; }, /未クリアなのに再プレイ中/],
    ['実行セッションの形', (s) => { s.session.mode = 'other'; }, /session が正しくない/],
    ['再プレイのない再プレイ中', (s) => { s.replay = null; }, /その章の replay がない/],
    ['正規の進行のセッションと current', (s) => { s.session = { mode: 'campaign', chapter: 'ep02' }; }, /current の章と違う/],
  ];
  for (const [name, edit, re] of cases) assert.match(bad(edit), re, name);
  assert.equal(cases.length, 31);
});
