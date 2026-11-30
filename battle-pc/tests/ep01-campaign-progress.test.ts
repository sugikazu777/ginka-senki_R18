/**
 * 第1話の進行の保存(Phase 4-3)の検査。src/ep01/progress.ts の load() / store() と、戦闘側の saveCombat() / leaveCombat() を、
 * 画面と同じ順で呼ぶ。localStorage と location はテスト用の代わりを使う。ページの移動は reopenCampaign() で表す。
 *
 *  - 既存のセーブから、以前と同じ内容で再開できる。第2話のセーブは1文字も変わらない
 *  - ADV → 戦闘 → ADV の移り変わりと、勝利後の成長の確定、二重計上の防止
 *  - 敗北・再挑戦・再プレイで、正規のキャンペーンの記録が守られる
 *  - 再プレイを捨てるのは、了承があった時だけ
 *  - 新旧のキーの片方だけ書き込みに失敗した時の復旧
 *  - ?battle=old(旧キーだけを使う以前の動き)との行き来
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { CAMPAIGNS } from '../src/engine/battle/index.ts';
import { CHARACTERS, validateCampaignState, type CampaignState } from '../src/engine/campaign-state/index.ts';
import { CAMPAIGN_KEY, type CampaignSave } from '../src/campaign/store.ts';
import { apiEpisodeBattle, leaveCombat, oldEpisodeBattle, saveCombat } from '../src/ep01/combat.ts';
import { endOtherReplay, episodeKey as K1, initial, load, otherReplayInProgress, reopenCampaign, store, type Progress } from '../src/ep01/progress.ts';
import type { StageSave } from '../src/s01/apiStage.ts';
import { E1, E2, Memory } from './legacy-save-fixtures.ts';

const MAIN = CAMPAIGNS.main, EP01 = 'ep01-east-farm', EP02 = 'ep02-hollow', K2 = 'ginka.ep02.v1';
const json = <T>(v: T): T => JSON.parse(JSON.stringify(v));
const regular = (s: CampaignState) => { const { replay: _r, session: _s, revision: _v, ...rest } = json(s); return rest; };

// ---------- ブラウザの代わり ----------
let mem = new Memory();
const loc = { search: '', href: '' };
Object.defineProperty(globalThis, 'localStorage', { configurable: true, get: () => mem });
Object.defineProperty(globalThis, 'location', { configurable: true, value: loc });
/** 新しいブラウザ(保存先を入れ替える) */
function browser(m = new Memory()) { mem = m; loc.search = ''; loc.href = ''; reopenCampaign(); return m; }
/** ページを開き直す・別のページへ移る */
function page(search = '') { loc.search = search; reopenCampaign(); }
const campaign = () => { const s = (mem.get(CAMPAIGN_KEY) as CampaignSave).state; assert.deepEqual(validateCampaignState(s, MAIN, CHARACTERS), []); return s; };
const k1 = () => mem.get(K1) as Progress;

/** 戦闘画面での勝利: 「勝利の直前」の盤面から、リリアが最後の狼を倒す(経験値 90 → 撃破 +30 で Lv2)。新実装の戦闘で進める */
function winBattle() {
  page('?story=ep01');
  const b = apiEpisodeBattle(true); // 画面と同じ: 場面7で戦闘の保存があれば再開、無ければ最初から
  const set = oldEpisodeBattle(false);
  for (const id of ['w2', 'w3']) set.units.find((u) => u.id === id)!.hp = 0;
  Object.assign(set.units.find((u) => u.id === 'w1')!, { x: 4, y: 7, hp: 5 });
  set.units.find((u) => u.id === 'lilia')!.growth!.exp = 90;
  const { round, phase, units, selectedUnitId, activeCommand, pendingMove, skillUses, log, lastAction } = set;
  b.restoreSave(json({ round, phase, units, selectedUnitId, activeCommand, pendingMove, skillUses, log, lastAction }) as StageSave);
  saveCombat(b);
  b.select('lilia');
  assert.ok(b.act(b.units.find((u) => u.id === 'w1')!));
  assert.equal(b.phase, 'victory');
  saveCombat(b); // 画面は、操作のたびに保存する
  return b;
}
/** ADV を、場面の終わりごとの保存まで進める(story.ts の next() と同じ書き換え) */
function advTo(scene: number, edit: (s: Progress) => void = () => { }) { const s = load()!; s.scene = scene; s.line = 0; edit(s); store(s); }
/** 第1話を最初から、戦闘の直前(場面7)まで */
function playToBattle() {
  page();
  store(initial()); // 「はじめから」
  const s = load()!; s.line = 9; s.minaMet = true; s.scene = 3; store(s); // 場面3の途中でミーナに会う
  advTo(4);
  advTo(7, (p) => { p.minaTemporaryAlly = true; }); // 場面4の終わり: ミーナが一時同行し、戦闘へ
}
/** 戦闘の後、最後まで */
function playToEnd() {
  page('?resume=ep01');
  const s = load()!; s.line = 9; s.minaTrustEstablished = true; store(s); // 場面5の途中
  for (const n of [6, 8, 9, 10, 11, 12]) advTo(n);
  const e = load()!; e.episode01Completed = true; e.minaTemporaryAlly = false; e.collaborators = ['mina']; store(e);
}

test('既存のセーブからの再開: 更新前のどのセーブも、以前と同じ内容で読める。書き直しても変わらない。第2話のセーブは1文字も変わらない', () => {
  const ep02Raw = JSON.stringify(E2.healed());
  for (const [name, make] of Object.entries(E1)) {
    const m = browser(new Memory().put(K1, make()).put(K2, ep02Raw));
    assert.deepEqual(load(), make(), name + ': 読んだ内容');
    assert.deepEqual(m.writes, [CAMPAIGN_KEY], name + ': 読んだ時に、キャンペーンの保存データが作られる。第1話・第2話のキーへは書かない');
    store(load()!);
    assert.deepEqual(k1(), make(), name + ': 書き直した後の第1話のセーブ');
    assert.equal(m.data.get(K2), ep02Raw, name + ': 第2話のセーブ');
    assert.ok(!m.writes.includes(K2), name + ': 第2話のキーへは書いていない');
    const s = campaign();
    assert.equal(s.chapters.ep02.battles[EP02].status, 'inProgress', name + ': 第2話の進行も取り込まれている');
    page();
    assert.deepEqual(load(), make(), name + ': 開き直した後');
  }
  browser();
  assert.equal(load(), null, 'セーブが無ければ null(「続きから」は出ない)');
});

test('通し: はじめから → ADV → 戦闘 → 勝利 → ADV → 完。成長は勝利して戦闘画面を出る時に1回だけ確定する', () => {
  const ep02Raw = JSON.stringify(E2.battleStart());
  const m = browser(new Memory().put(K2, ep02Raw));
  playToBattle();
  assert.deepEqual([k1().scene, k1().minaTemporaryAlly, campaign().roster.mina.status, campaign().chapters.ep01.battles[EP01].status], [7, true, 'guest', 'pending']);

  // 戦闘画面へ。開き直しても同じ盤面から再開できる
  const b = winBattle();
  let s = campaign();
  assert.deepEqual([s.chapters.ep01.battles[EP01].status, s.chapters.ep01.battles[EP01].rewarded, s.roster.lilia.level, s.roster.lilia.exp], ['inProgress', false, 1, 0], '勝利の表示の時点では、まだ確定しない');
  assert.equal(k1().result, 'victory');
  page('?story=ep01');
  const again = apiEpisodeBattle(true);
  assert.deepEqual(json(again.units), json(b.units), '戦闘の途中で開き直しても、同じ盤面');
  assert.equal(again.phase, 'victory');

  // 戦闘画面を出る(場面5へ)
  leaveCombat(again);
  assert.equal(loc.href, './chapter01.html?resume=ep01');
  s = campaign();
  const bt = s.chapters.ep01.battles[EP01];
  assert.deepEqual([bt.status, bt.cleared, bt.rewarded, bt.wins, bt.save], ['won', true, true, 1, null]);
  assert.deepEqual({ level: s.roster.lilia.level, exp: s.roster.lilia.exp, stats: s.roster.lilia.stats }, { level: 2, exp: 20, stats: { maxHp: 34, atk: 13, def: 4, res: 2, speed: 0 } }, 'リリアの成長が確定');
  assert.deepEqual([k1().scene, k1().eastFarmWolvesRepelled, k1().battle, k1().allies!.length], [5, true, undefined, 2]);

  // ADV へ戻って最後まで
  playToEnd();
  s = campaign();
  assert.deepEqual([s.chapters.ep01.status, s.roster.mina.status, s.roster.lilia.level, s.replay], ['cleared', 'away', 2, null]);
  assert.deepEqual([k1().episode01Completed, k1().collaborators], [true, ['mina']]);
  page();
  assert.equal(load()!.episode01Completed, true, '題名画面: 「第1話 完」を出し、「続きから」は出さない');
  assert.equal(m.data.get(K2), ep02Raw, '第2話のセーブは変わらない');
  assert.ok(!m.writes.includes(K2));
});

test('敗北と再挑戦: 敗北は lost。再挑戦で進行中に戻る。成長は勝った戦闘の分だけ', () => {
  browser();
  playToBattle();
  page('?story=ep01');
  const lost = oldEpisodeBattle(true); lost.round = 3; lost.phase = 'defeat'; lost.units[0].hp = 0; lost.units.find((u) => u.id === 'mina')!.growth!.exp = 60;
  saveCombat(lost);
  let s = campaign();
  assert.deepEqual([s.chapters.ep01.battles[EP01].status, s.chapters.ep01.battles[EP01].attempts, k1().result], ['lost', 1, 'defeat']);
  assert.deepEqual([s.roster.mina.exp, s.roster.lilia.exp], [0, 0], '敗北した戦闘の経験値は持ち越さない');
  page('?story=ep01');
  assert.equal(apiEpisodeBattle(true).phase, 'defeat', '開き直すと、敗北の表示のまま(以前と同じ)');

  saveCombat(apiEpisodeBattle(false)); // 「再挑戦」: 新しい戦闘
  s = campaign();
  assert.deepEqual([s.chapters.ep01.battles[EP01].status, s.chapters.ep01.battles[EP01].attempts, k1().result], ['inProgress', 2, undefined]);

  leaveCombat(winBattle());
  s = campaign();
  assert.deepEqual([s.chapters.ep01.battles[EP01].status, s.chapters.ep01.battles[EP01].wins, s.roster.lilia.level, s.roster.mina.exp], ['won', 1, 2, 0]);
});

test('再プレイ: クリア後に「はじめから」遊んでも、正規のキャンペーンの記録・成長・フラグは変わらない。終えると元へ戻る', () => {
  browser();
  playToBattle(); leaveCombat(winBattle()); playToEnd();
  const base = campaign(), kept = regular(base), completed = k1();
  const same = (at: string) => assert.deepEqual(regular(campaign()), kept, '正規の状態が変わった: ' + at);

  playToBattle(); // クリア済みの第1話を「はじめから」
  same('戦闘の直前まで');
  assert.deepEqual([campaign().replay?.chapter, campaign().replay?.adv.scene, k1().episode01Completed, k1().scene], ['ep01', 7, false, 7]);
  page();
  assert.deepEqual([load()!.scene, load()!.episode01Completed], [7, false], '題名画面: 「続きから」で再プレイの続きへ');

  // 再プレイの戦闘: 敗北 → 再挑戦 → 勝利(また Lv2 になる)
  page('?story=ep01');
  const lost = oldEpisodeBattle(true); lost.phase = 'defeat'; saveCombat(lost); same('再プレイの敗北');
  saveCombat(apiEpisodeBattle(false)); same('再プレイの再挑戦');
  const b = winBattle(); same('再プレイの勝利の表示');
  leaveCombat(b); same('再プレイの勝利の確定');
  assert.deepEqual([campaign().roster.lilia.level, campaign().roster.lilia.exp, campaign().chapters.ep01.battles[EP01].wins], [2, 20, 1], '成長は二重に記録されない');
  assert.equal(k1().allies!.find((u) => u.id === 'lilia')!.growth!.level, 2, '再プレイ中の画面には、その回の成長が出る');

  playToEnd(); same('再プレイの終了');
  assert.equal(campaign().replay, null);
  assert.deepEqual(k1(), completed, '第1話のセーブは、正規の記録の内容へ戻る');
});

test('再プレイの破棄は了承があった時だけ: 別の話の再プレイが途中なら、確認が必要。了承が無ければ何も変わらない', () => {
  // 第1話・第2話ともクリア済み。第2話を(まだ以前の実装のままの画面で)「はじめから」遊んでいる途中
  const m = browser(new Memory().put(K1, E1.completed()).put(K2, E2.clear()));
  store(load()!);
  m.put(K2, E2.healed());
  page();
  assert.equal(otherReplayInProgress(), '第2話', '確認が必要');
  const before = json(load());
  assert.deepEqual([before!.episode01Completed, (mem.get(K2) as { mode: string }).mode], [true, 'battle']);

  // 了承が無い: 何も呼ばれない。状態は変わらない
  page();
  assert.equal(otherReplayInProgress(), '第2話');
  assert.deepEqual(load(), before);
  assert.deepEqual(m.get(K2), E2.healed());

  // 万一、了承なしに第1話が書き始められても、第2話の再プレイは捨てない(第1話のセーブへだけ書いて、取り込みは保留)
  const warn = console.warn; console.warn = () => { };
  try { store(initial()); } finally { console.warn = warn; }
  assert.deepEqual(k1(), initial());
  page();
  let s = campaign();
  assert.equal(s.replay?.chapter, 'ep02', '第2話の再プレイは残っている');
  assert.equal(load()!.episode01Completed, true, '第1話は、正規の記録(クリア済み)のまま読める');
  assert.deepEqual(m.get(K2), E2.healed());
  assert.equal(otherReplayInProgress(), '第2話');

  // 了承した: 第2話の再プレイを終えてから、第1話の再プレイを始める
  endOtherReplay();
  assert.equal(otherReplayInProgress(), null);
  store(initial());
  s = campaign();
  assert.deepEqual([s.replay?.chapter, s.replay?.adv.scene, s.chapters.ep01.status, s.chapters.ep02.status], ['ep01', 1, 'cleared', 'cleared']);
  assert.deepEqual(m.get(K2), E2.clear(), '第2話のセーブは、正規の記録(クリア済み)の内容へ戻る');
  assert.deepEqual([s.roster.lilia.level, s.roster.mina.status], [2, 'away']);

  // 未クリアの第1話を「はじめから」やり直す時や、同じ第1話の再プレイをやり直す時は、確認は要らない
  assert.equal(otherReplayInProgress(), null);
  browser(new Memory().put(K1, E1.scene4()));
  assert.equal(otherReplayInProgress(), null);
});

test('書き込みの失敗からの復旧: キャンペーンのキーだけ書けなかった場合、次に開いた時に第1話のセーブから取り戻す(成長も1回だけ確定)', () => {
  const m = browser();
  playToBattle();
  const b = winBattle();
  m.failOn = CAMPAIGN_KEY; // ここから、キャンペーンのキーへ書けない
  leaveCombat(b);
  assert.equal(k1().scene, 5, '第1話のセーブへは書けている');
  assert.equal((m.get(CAMPAIGN_KEY) as CampaignSave).state.chapters.ep01.battles[EP01].rewarded, false, 'キャンペーンのキーは古いまま');
  assert.equal(load()!.scene, 5, 'このページの中では、そのまま続けられる');
  page('?resume=ep01');
  assert.equal(load()!.scene, 5, '開き直しても、場面5から');
  advTo(6);
  assert.equal(k1().scene, 6);
  m.failOn = null; // 書けるようになった
  page('?resume=ep01');
  assert.equal(load()!.scene, 6);
  advTo(8);
  const s = campaign();
  assert.deepEqual([s.chapters.ep01.battles[EP01].status, s.chapters.ep01.battles[EP01].rewarded, s.chapters.ep01.battles[EP01].wins, s.roster.lilia.level, s.roster.lilia.exp], ['won', true, 1, 2, 20]);
  assert.equal(s.chapters.ep01.adv.scene, 8);
});

test('書き込みの失敗からの復旧: 第1話のキーだけ書けなかった場合、キャンペーン状態は先へ進み、古い第1話のセーブで巻き戻らない。書けるようになれば書き直す', () => {
  const m = browser();
  playToBattle();
  const b = winBattle();
  const stale = m.data.get(K1)!;
  m.failOn = K1;
  leaveCombat(b);
  assert.equal(m.data.get(K1), stale, '第1話のセーブは古いまま(勝利の表示の時点)');
  assert.deepEqual([campaign().chapters.ep01.battles[EP01].rewarded, campaign().roster.lilia.level], [true, 2], 'キャンペーン状態は確定している');
  page('?resume=ep01');
  assert.deepEqual([load()!.scene, load()!.eastFarmWolvesRepelled], [5, true], '開き直しても場面5から(古いセーブへは戻らない)');
  advTo(6);
  assert.equal(m.data.get(K1), stale);
  page('?resume=ep01');
  assert.equal(load()!.scene, 6);
  m.failOn = null;
  advTo(8);
  assert.deepEqual([k1().scene, k1().eastFarmWolvesRepelled], [8, true], '書けるようになると、第1話のセーブも追いつく');
  assert.deepEqual([campaign().roster.lilia.level, campaign().chapters.ep01.battles[EP01].wins], [2, 1]);
});

test('書き込みの失敗: どちらのキーにも書けなくても止まらない。そのページの中では続けられ、開き直すと最後に書けた所から', () => {
  const m = browser();
  playToBattle();
  m.failOn = '*';
  page('?story=ep01');
  const b = oldEpisodeBattle(true); b.round = 2;
  assert.doesNotThrow(() => saveCombat(b));
  assert.equal(load()!.battle!.round, 2, 'このページの中では続けられる');
  page('?story=ep01');
  assert.deepEqual([load()!.scene, load()!.battle], [7, undefined], '開き直すと、最後に書けた所(戦闘の直前)');
  m.failOn = null;
  saveCombat(b);
  assert.equal(k1().battle!.round, 2);
  assert.equal(campaign().chapters.ep01.battles[EP01].status, 'inProgress');
});

test('保存データが読めない時: キャンペーンのキーが壊れていても、第1話のセーブから続けられる', () => {
  const m = browser(new Memory().put(K1, E1.scene9()).put(CAMPAIGN_KEY, '{こわれた'));
  assert.deepEqual(load(), E1.scene9());
  advTo(10);
  assert.equal(k1().scene, 10);
  assert.deepEqual([campaign().chapters.ep01.adv.scene, campaign().roster.lilia.level], [10, 2]);
  assert.equal(m.data.get('ginka.campaign.v1.bak'), '{こわれた', '壊れていた保存データは控えに残る');
});

test('?battle=old: 以前の実装のまま、第1話のキーだけを読み書きする。新実装へ戻ると、その分が取り込まれる', () => {
  const m = browser();
  playToBattle();
  const before = m.data.get(CAMPAIGN_KEY)!;
  page('?story=ep01&battle=old');
  assert.equal(load()!.scene, 7);
  const b = oldEpisodeBattle(true); b.round = 2; saveCombat(b);
  leaveCombat(Object.assign(b, { phase: 'victory' }));
  assert.equal(loc.href, './chapter01.html?resume=ep01&battle=old');
  assert.equal(m.data.get(CAMPAIGN_KEY), before, '旧実装はキャンペーンのキーに触れない');
  assert.deepEqual([k1().scene, k1().eastFarmWolvesRepelled], [5, true]);
  assert.equal(otherReplayInProgress(), null);
  page('?resume=ep01'); // 新実装で開き直す
  assert.equal(load()!.scene, 5);
  advTo(6);
  const s = campaign();
  assert.deepEqual([s.chapters.ep01.battles[EP01].status, s.chapters.ep01.battles[EP01].rewarded, s.chapters.ep01.adv.scene], ['won', true, 6]);
});
