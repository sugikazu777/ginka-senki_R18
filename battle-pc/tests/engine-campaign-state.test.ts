/**
 * キャンペーン状態(Phase 4-1)の検査:
 *  - キャラクター定義・キャンペーン定義・既存の戦闘定義のつじつま(数値は現行のまま、既存の戦闘は fixed)
 *  - 初回勝利の成長記録、敗北時の不記録、再プレイ時の二重計上防止
 *  - 在籍状態の遷移(ミーナ・エリスは guest。レビューの決定どおり)
 *  - 再プレイと新規キャンペーン開始の区別、章の解放制御がないこと
 *  - 状態が JSON で保存でき、引数の状態を書き換えないこと
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { BATTLES, CAMPAIGNS, checkCampaigns, createBattle, validateBattleDef, type BattleDef, type CampaignDef } from '../src/engine/battle/index.ts';
import {
  CHARACTERS, advanceAdv, campaignDefHash, checkMainCampaign, clearChapter, commitBattle, growthFromBattle, newCampaign, outcomeFromBattle, partyFor,
  saveBattle, setFlag, startBattle, startChapter, validateCampaignRoster, validateCampaignState, type BattleOutcome, type CampaignState, type CharactersDef,
} from '../src/engine/campaign-state/index.ts';
import { makeRng } from '../src/engine/index.ts';
import { aggressivePolicy, autoplay, randomPolicy } from '../tools/battle/autoplay.ts';

const MAIN = CAMPAIGNS.main, EP01 = 'ep01-east-farm', EP02 = 'ep02-hollow';
const json = <T>(v: T): T => JSON.parse(JSON.stringify(v));
const fresh = () => newCampaign(MAIN, CHARACTERS, { playerName: '従者' });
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
  assert.match(bad((_c, ch) => { ch.characters.lilia.initial.atk = 1.5; }), /initial\.atk/);
  assert.match(bad((_c, _ch, b) => { b[EP02].party = { stats: 'carry' }; delete (_ch.characters as Record<string, unknown>).elis; }), /carry なのに elis/);
  // 同じ味方が、fixed の戦闘2つで成長する構成は受け付けない(後の記録が前の成長を上書きするため)
  assert.match(bad((_c, _ch, b) => { b[EP02].rules.exp = json(b[EP01].rules.exp); b[EP02].units[0].growth = { level: 1, exp: 0, speed: 0 }; }), /lilia が.*両方で成長する/);
  assert.match(validateBattleDef({ ...json(BATTLES[EP01]), party: { stats: 'keep' as 'fixed' } }).join(), /party\.stats/);
});

test('新規キャンペーン: どの章も最初から開いている(解放制御なし)。ロスターは空', () => {
  const s = fresh();
  assert.deepEqual(Object.fromEntries(Object.entries(s.chapters).map(([id, c]) => [id, c.status])), { ep01: 'open', ep02: 'open' });
  assert.deepEqual(s.roster, {}); assert.deepEqual(s.flags, {}); assert.equal(s.current, null);
  assert.equal(s.defHash, campaignDefHash(MAIN, CHARACTERS));
  assert.deepEqual(s.chapters.ep01.battles[EP01], { status: 'pending', cleared: false, rewarded: false, outcome: null, rounds: null, wins: 0, attempts: 0, save: null });
  assert.deepEqual(validateCampaignState(s, MAIN), []);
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
  assert.equal(s.flags.eastFarmWolvesRepelled, true, '戦闘中に立ったフラグ');
  assert.equal(s.chapters.ep01.status, 'open', '章のクリアは別の操作');
  assert.deepEqual(validateCampaignState(json(s), MAIN), []);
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
  const lost: BattleOutcome = { result: 'defeat', outcome: 'leaderDown', rounds: 3, flags: { someFlag: true }, growth: { lilia: { level: 2, exp: 40, stats: { maxHp: 34, atk: 13, def: 4, res: 2, speed: 0 } } } };
  let s = saveBattle(start, MAIN, EP01, { round: 2 });
  assert.deepEqual(s.chapters.ep01.battles[EP01].save, { round: 2 });
  s = commitBattle(s, MAIN, CHARACTERS, EP01, lost);
  assert.deepEqual(s.roster, initial, '敗北ではロスターは変わらない');
  assert.equal(s.flags.someFlag, undefined);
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

test('再プレイ: クリア済みの戦闘にもう一度勝っても負けても、ロスター・フラグ・初回の記録は変わらない(二重計上しない)', () => {
  let s = toEp01Battle();
  s = commitBattle(s, MAIN, CHARACTERS, EP01, outcomeFromBattle(wonEp01()));
  s = clearChapter(s, MAIN, CHARACTERS, 'ep01');
  const kept = json({ roster: s.roster, flags: s.flags, status: s.chapters.ep01.status, adv: s.chapters.ep01.adv });
  const first = json(s.chapters.ep01.battles[EP01]);
  const bigger: BattleOutcome = { result: 'victory', outcome: 'other', rounds: 9, flags: { replayOnly: true, eastFarmWolvesRepelled: false }, growth: { lilia: { level: 9, exp: 99, stats: { maxHp: 99, atk: 99, def: 99, res: 99, speed: 9 } }, mina: { level: 9, exp: 99, stats: { maxHp: 99, atk: 99, def: 99, res: 99, speed: 9 } } } };

  s = startChapter(s, MAIN, CHARACTERS, 'ep01'); // クリア済みの章をもう一度開く
  s = setFlag(s, MAIN, CHARACTERS, 'ep01', 'minaTemporaryAlly'); // 再プレイ中の ADV が同じフラグを立てても、ミーナは away のまま
  assert.equal(s.roster.mina.status, 'away');
  s = startBattle(s, MAIN, EP01);
  assert.equal(s.chapters.ep01.battles[EP01].cleared, true, '再プレイを始めてもクリア済みのまま');
  s = commitBattle(s, MAIN, CHARACTERS, EP01, bigger);
  assert.deepEqual(json({ roster: s.roster, flags: s.flags, status: s.chapters.ep01.status, adv: s.chapters.ep01.adv }), kept);
  let b = s.chapters.ep01.battles[EP01];
  assert.deepEqual([b.status, b.cleared, b.rewarded, b.outcome, b.rounds, b.wins, b.attempts], ['won', true, true, first.outcome, first.rounds, 2, 2]);

  s = commitBattle(startBattle(s, MAIN, EP01), MAIN, CHARACTERS, EP01, { ...bigger, result: 'defeat' }); // 再プレイで負ける
  b = s.chapters.ep01.battles[EP01];
  assert.deepEqual([b.status, b.cleared, b.rewarded, b.wins, b.attempts], ['won', true, true, 2, 3]);
  assert.deepEqual(json({ roster: s.roster, flags: s.flags, status: s.chapters.ep01.status, adv: s.chapters.ep01.adv }), kept);
  assert.deepEqual(clearChapter(s, MAIN, CHARACTERS, 'ep01'), s, 'クリア済みの章をもう一度クリアにしても何も変わらない');
  assert.deepEqual(validateCampaignState(s, MAIN), []);

  // 最初からやり直すのは、新規キャンペーン開始だけ
  const again = newCampaign(MAIN, CHARACTERS);
  assert.deepEqual(again.roster, {}); assert.equal(again.chapters.ep01.battles[EP01].rewarded, false);
  assert.equal(s.chapters.ep01.battles[EP01].rewarded, true, '元の状態には影響しない');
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
  assert.deepEqual(s.current, { chapter: 'ep02' });
  s = startChapter(s, MAIN, CHARACTERS, 'ep02'); // 続きから開き直しても同じ
  assert.deepEqual(statuses(s), { lilia: 'active', mina: 'guest', elis: 'guest' });
  s = commitBattle(startBattle(s, MAIN, EP02), MAIN, CHARACTERS, EP02, { result: 'victory', outcome: 'held', rounds: 5, flags: { ch2_battle_healed: true }, growth: {} });
  assert.equal(s.flags.ch2_battle_healed, true);
  assert.deepEqual([s.chapters.ep02.battles[EP02].outcome, s.chapters.ep02.battles[EP02].rewarded], ['held', true]);
  assert.deepEqual(json(s.roster.mina), mina, '第2話は経験値がないので能力値は変わらない');
  s = clearChapter(s, MAIN, CHARACTERS, 'ep02');
  assert.deepEqual(statuses(s), { lilia: 'active', mina: 'away', elis: 'guest' }, 'エリスは正式加入イベントまで guest のまま');
  assert.ok(!Object.values(s.roster).some((r) => r.status === 'active' && r !== s.roster.lilia));
  assert.deepEqual(validateCampaignState(json(s), MAIN), []);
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
  s = advanceAdv(s, 'ep01', { scene: 3, line: 9 });
  s = advanceAdv(s, 'ep01', { line: 10 });
  assert.deepEqual(s.chapters.ep01.adv, { scene: 3, line: 10 });
  assert.equal(s.revision, r0 + 2);
  assert.deepEqual(json(s), s);
  assert.throws(() => advanceAdv(s, 'ep99', {}), /ep99/);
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
  const bad = (edit: (s: any) => void) => { const s = json(ok); edit(s); return validateCampaignState(s, MAIN).join(' / '); };
  assert.deepEqual(validateCampaignState(ok, MAIN), []);
  assert.match(validateCampaignState(null, MAIN).join(), /オブジェクトではない/);
  assert.match(bad((s) => { s.schema = 2; }), /schema/);
  assert.match(bad((s) => { s.campaign = 'playtest'; }), /campaign/);
  assert.match(bad((s) => { delete s.roster; }), /roster がない/);
  assert.match(bad((s) => { s.roster.lilia.status = 'member'; }), /status/);
  assert.match(bad((s) => { s.roster.lilia.stats.atk = 'x'; }), /stats\.atk/);
  assert.match(bad((s) => { delete s.chapters.ep02; }), /章 ep02 がない/);
  assert.match(bad((s) => { s.chapters.ep02.battles[EP02].rewarded = true; }), /未クリアなのに/);
});
