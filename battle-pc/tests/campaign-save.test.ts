/**
 * キャンペーンの保存(Phase 4-2)の検査:
 *  - 旧セーブ(ginka.ep01.v1 / ginka.ep02.v1)→ キャンペーン状態 → 旧セーブ が元と同じ内容になる
 *  - 旧セーブからの最初の作成、二重書き込み、読み直し
 *  - 更新元の判定: 旧キーが旧実装側で実際に更新された時だけ取り込む(内容が違うだけでは取り込まない)
 *  - 旧セーブを取り込んでも、確定済みの成長と正規の進行を巻き戻さない
 *  - 壊れた保存データ、新しい版の保存データ、定義の変更、書き込みの失敗
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { CAMPAIGNS, type CampaignDef } from '../src/engine/battle/index.ts';
import {
  CHARACTERS, advanceAdv, battleInfo, chapterAdv, chapterFlags, endReplay, getFlag, newCampaign, validateCampaignState, type CampaignState,
} from '../src/engine/campaign-state/index.ts';
import { EP01_LEGACY, EP02_LEGACY, applyLegacy, exportLegacy, legacyConflict, legacyHash, type LegacySave } from '../src/campaign/legacy.ts';
import { CAMPAIGN_BACKUP_KEY, CAMPAIGN_KEY, CampaignStore, LEGACY_HASH_FORMAT, PLAYER_NAME_KEY, loadCampaign, saveCampaign, type CampaignSave, type KeyValueStore } from '../src/campaign/store.ts';
import { oldEpisodeBattle } from '../src/ep01/combat.ts';
import { initial as ep01Initial } from '../src/ep01/progress.ts';
import { HollowBattle } from '../src/ep02/battle.ts';
import { initial as ep02Initial } from '../src/ep02/progress.ts';

const MAIN = CAMPAIGNS.main, EP01 = 'ep01-east-farm', EP02 = 'ep02-hollow', K1 = EP01_LEGACY.key, K2 = EP02_LEGACY.key;
const json = <T>(v: T): T => JSON.parse(JSON.stringify(v));
/** 正規キャンペーンの全状態(再プレイ用の領域・実行セッション・書き込み回数を除いたすべて) */
const regular = (s: CampaignState) => { const { replay: _r, session: _s, revision: _v, ...rest } = json(s); return rest; };
const valid = (s: CampaignState, def: CampaignDef = MAIN) => assert.deepEqual(validateCampaignState(json(s), def, CHARACTERS), []);

/** localStorage の代わり */
class Memory implements KeyValueStore {
  data = new Map<string, string>(); writes: string[] = []; failOn: string | null = null;
  getItem(k: string) { return this.data.get(k) ?? null; }
  setItem(k: string, v: string) { if (this.failOn === k || this.failOn === '*') throw new Error('容量超過'); this.data.set(k, v); this.writes.push(k); }
  put(k: string, v: unknown) { this.data.set(k, typeof v === 'string' ? v : JSON.stringify(v)); return this; }
  get(k: string) { return JSON.parse(this.data.get(k)!); }
}

// ---------- 旧セーブの見本(旧実装のクラスから作る) ----------
function ep01Battle(edit?: (b: ReturnType<typeof oldEpisodeBattle>) => void) {
  const b = oldEpisodeBattle(false); edit?.(b);
  const { round, phase, units, selectedUnitId, activeCommand, pendingMove, skillUses, log, lastAction } = b;
  return json({ round, phase, units, selectedUnitId, activeCommand, pendingMove, skillUses, log, lastAction });
}
/** 第1話の戦闘後の味方(リリアが Lv2 になった状態) */
function ep01Allies(level = 2, exp = 20) {
  const b = oldEpisodeBattle(false), lilia = b.units.find((u) => u.id === 'lilia')!, mina = b.units.find((u) => u.id === 'mina')!;
  Object.assign(lilia, { maxHp: 32 + 2 * (level - 1), hp: 20, atk: 12 + (level - 1), growth: { name: 'リリア', level, exp, speed: 0 } });
  mina.growth = { name: 'ミーナ', level: 1, exp: 70, speed: 0 };
  return json(b.units.filter((u) => u.team === 'ally'));
}
const E1 = {
  fresh: () => ({ ...ep01Initial() }),
  scene4: () => ({ ...ep01Initial(), scene: 4, line: 3, minaMet: true }),
  battleStart: () => ({ ...ep01Initial(), scene: 7, minaMet: true, minaTemporaryAlly: true, battle: ep01Battle() }),
  midBattle: () => ({ ...ep01Initial(), scene: 7, minaMet: true, minaTemporaryAlly: true, battle: ep01Battle((b) => { b.round = 2; b.units.find((u) => u.id === 'mina')!.growth!.exp = 90; b.units.find((u) => u.id === 'w1')!.hp = 5; }) }),
  defeat: () => ({ ...ep01Initial(), scene: 7, minaMet: true, minaTemporaryAlly: true, result: 'defeat', battle: ep01Battle((b) => { b.phase = 'defeat'; b.units[0].hp = 0; }) }),
  victoryInBattle: () => ({ ...ep01Initial(), scene: 7, minaMet: true, minaTemporaryAlly: true, result: 'victory', battle: ep01Battle((b) => { b.phase = 'victory'; }) }),
  afterBattle: () => ({ ...ep01Initial(), scene: 5, minaMet: true, minaTemporaryAlly: true, eastFarmWolvesRepelled: true, result: 'victory', allies: ep01Allies() }),
  scene9: () => ({ ...ep01Initial(), scene: 9, line: 2, minaMet: true, minaTemporaryAlly: true, eastFarmWolvesRepelled: true, minaTrustEstablished: true, result: 'victory', allies: ep01Allies() }),
  completed: () => ({ ...ep01Initial(), scene: 12, minaMet: true, minaTemporaryAlly: false, eastFarmWolvesRepelled: true, minaTrustEstablished: true, episode01Completed: true, collaborators: ['mina'], result: 'victory', allies: ep01Allies() }),
} satisfies Record<string, () => LegacySave>;

function ep02Battle(edit?: (g: HollowBattle) => void) { const g = new HollowBattle(); edit?.(g); return json(g.snapshot()); }
const E2 = {
  fresh: () => ({ ...ep02Initial() }),
  scene4: () => ({ ...ep02Initial(), scene: 4 }),
  guide: () => ({ ...ep02Initial(), scene: 4, mode: 'event', event: 'guide', battle: ep02Battle() }),
  battleStart: () => ({ ...ep02Initial(), scene: 4, mode: 'battle', battle: ep02Battle() }),
  healed: () => ({ ...ep02Initial(), scene: 4, mode: 'battle', ch2_battle_healed: true, battle: ep02Battle((g) => { g.round = 2; g.healed = true; g.herbs = 0; }) }),
  defeatFallen: () => ({ ...ep02Initial(), scene: 4, mode: 'battle', ch2_battle_healed: true, battle: ep02Battle((g) => { g.round = 3; g.phase = 'defeat'; g.outcome = 'fallen'; g.healed = true; g.herbs = 0; g.units[0].hp = 0; }) }),
  defeatBreach: () => ({ ...ep02Initial(), scene: 4, mode: 'battle', battle: ep02Battle((g) => { g.round = 4; g.phase = 'defeat'; g.outcome = 'breach'; }) }),
  wonInBattle: () => ({ ...ep02Initial(), scene: 4, mode: 'event', event: 'withdrawal', ch2_battle_healed: true, battle: ep02Battle((g) => { g.round = 3; g.phase = 'victory'; g.outcome = 'withdrawn'; g.healed = true; }) }),
  afterBattle: () => ({ ...ep02Initial(), scene: 5, line: 1, ch2_battle_healed: true, battle: ep02Battle((g) => { g.round = 3; g.phase = 'victory'; g.outcome = 'withdrawn'; g.healed = true; }) }),
  scene6: () => ({ ...ep02Initial(), scene: 6, battle: ep02Battle((g) => { g.round = 5; g.phase = 'victory'; g.outcome = 'held'; }) }),
  clear: () => ({ ...ep02Initial(), scene: 6, mode: 'clear', battle: ep02Battle((g) => { g.round = 5; g.phase = 'victory'; g.outcome = 'held'; }) }),
} satisfies Record<string, () => LegacySave>;

const apply1 = (s: CampaignState, p: LegacySave) => applyLegacy(s, MAIN, CHARACTERS, EP01_LEGACY, json(p));
const apply2 = (s: CampaignState, p: LegacySave) => applyLegacy(s, MAIN, CHARACTERS, EP02_LEGACY, json(p));
const fresh = () => newCampaign(MAIN, CHARACTERS);

// ---------- 変換 ----------
test('変換: 旧セーブ → キャンペーン状態 → 旧セーブ が、すべての見本で元と同じ内容になる', () => {
  let n = 0;
  for (const [L, list] of [[EP01_LEGACY, E1], [EP02_LEGACY, E2]] as const) for (const [name, make] of Object.entries(list)) {
    const p = make();
    assert.ok(L.valid(p), `${L.key} ${name}`);
    const s = applyLegacy(fresh(), MAIN, CHARACTERS, L, json(p));
    valid(s);
    assert.deepEqual(exportLegacy(s, MAIN, L), p, `${L.key} ${name}: 旧 → 新 → 旧`);
    assert.equal(legacyHash(exportLegacy(s, MAIN, L)), legacyHash(p));
    // 書き出したものをもう一度取り込んでも、何も変わらない(同期を繰り返しても状態が動かない)
    const again = applyLegacy(s, MAIN, CHARACTERS, L, exportLegacy(s, MAIN, L)!);
    assert.deepEqual(regular(again), regular(s), `${L.key} ${name}: 取り込みの繰り返し`);
    assert.deepEqual(again.replay, s.replay);
    n++;
  }
  assert.equal(n, 20);
  assert.equal(exportLegacy(fresh(), MAIN, EP01_LEGACY), null, 'まだ遊んでいない章は書き出さない');
});

test('変換: 第1話の旧セーブの進み具合に応じて、ロスター・フラグ・戦闘の記録が作られる', () => {
  let s = apply1(fresh(), E1.scene4());
  assert.deepEqual(Object.keys(s.roster), ['lilia']);
  assert.deepEqual([getFlag(s, MAIN, 'minaMet'), getFlag(s, MAIN, 'minaTemporaryAlly')], [true, false]);
  assert.deepEqual(chapterAdv(s, 'ep01'), { scene: 4, line: 3, collaborators: [] });

  s = apply1(s, E1.midBattle());
  assert.equal(s.roster.mina.status, 'guest');
  assert.deepEqual([battleInfo(s, MAIN, EP01).status, s.chapters.ep01.battles[EP01].attempts, s.chapters.ep01.battles[EP01].rewarded], ['inProgress', 1, false]);
  assert.deepEqual(battleInfo(s, MAIN, EP01).save, E1.midBattle().battle);
  assert.deepEqual([s.roster.lilia.level, s.roster.mina.exp], [1, 0], '戦闘の途中の経験値は、まだロスターへ書かない');

  s = apply1(s, E1.defeat());
  assert.equal(s.chapters.ep01.battles[EP01].cleared, false);
  s = apply1(s, E1.victoryInBattle());
  assert.equal(s.chapters.ep01.battles[EP01].rewarded, false, '戦闘画面を出るまでは確定しない(旧実装と同じ)');

  s = apply1(s, E1.afterBattle());
  const b = s.chapters.ep01.battles[EP01];
  assert.deepEqual([b.status, b.cleared, b.rewarded, b.outcome, b.wins, b.save], ['won', true, true, 'rout', 1, null]);
  assert.deepEqual({ level: s.roster.lilia.level, exp: s.roster.lilia.exp, stats: s.roster.lilia.stats }, { level: 2, exp: 20, stats: { maxHp: 34, atk: 13, def: 4, res: 2, speed: 0 } });
  assert.deepEqual([s.roster.mina.level, s.roster.mina.exp, s.roster.mina.source], [1, 70, EP01]);

  s = apply1(s, E1.completed());
  assert.deepEqual([s.chapters.ep01.status, s.roster.mina.status, s.roster.lilia.status], ['cleared', 'away', 'active']);
  assert.deepEqual(chapterFlags(s, MAIN, 'ep01'), { minaMet: true, minaTemporaryAlly: false, eastFarmWolvesRepelled: true, minaTrustEstablished: true, episode01Completed: true });
  valid(s);

  // クリア済みの旧セーブだけがある場合(途中の経過が無い)でも、ミーナは一時同行を経て不在になり、成長も記録される
  const direct = apply1(fresh(), E1.completed());
  assert.deepEqual([direct.roster.mina.status, direct.roster.mina.exp, direct.roster.lilia.level], ['away', 70, 2]);
  assert.deepEqual(direct.chapters.ep01.rosterApplied.sort(), ['ep01-clear-mina-away', 'ep01-mina-joins-as-guest', 'ep01-start-lilia']);
  assert.deepEqual(regular(direct).roster, regular(s).roster);
});

test('変換: 第2話の旧セーブ。直接始められる。勝利後も戦闘の盤面は残る。能力値は変わらない', () => {
  let s = apply2(fresh(), E2.healed());
  assert.deepEqual(Object.fromEntries(Object.entries(s.roster).map(([id, r]) => [id, r.status])), { lilia: 'active', mina: 'guest', elis: 'guest' });
  assert.equal(s.chapters.ep01.status, 'open');
  assert.equal(getFlag(s, MAIN, 'ch2_battle_healed'), true);
  s = apply2(s, E2.afterBattle());
  const b = s.chapters.ep02.battles[EP02];
  assert.deepEqual([b.status, b.cleared, b.rewarded, b.outcome, b.rounds], ['won', true, true, 'withdrawn', 3]);
  assert.deepEqual((chapterAdv(s, 'ep02').battle as { outcome: string }).outcome, 'withdrawn', 'ADV が読む戦闘の盤面は残る');
  assert.deepEqual(s.roster.lilia.stats, { maxHp: 32, atk: 12, def: 4, res: 2, speed: 0 });
  s = apply2(s, E2.clear());
  assert.deepEqual([s.chapters.ep02.status, s.roster.mina.status, s.roster.elis.status], ['cleared', 'away', 'guest']);
  valid(s);
});

// ---------- 保存と読み込み ----------
test('保存: 旧セーブから最初に作る → 書く → 読み直す。旧キーの内容は変わらない', () => {
  const m = new Memory().put(K1, E1.completed()).put(K2, E2.healed()).put(PLAYER_NAME_KEY, '  アルト  ');
  const store = new CampaignStore(m, { now: () => '2026-11-30T00:00:00.000Z' });
  const first = store.load();
  assert.deepEqual([first.source, first.imported, first.deferred, first.notes, first.newerSaveFound], ['legacy', [K1, K2], [], [], false]);
  assert.deepEqual(m.writes, [], '読むだけでは書かない');
  assert.equal(first.state.playerName, 'アルト');
  assert.equal(first.state.session, null);
  assert.deepEqual([first.state.chapters.ep01.status, first.state.roster.lilia.level, first.state.roster.mina.status, first.state.roster.elis.status], ['cleared', 2, 'guest', 'guest']);

  const r = store.save(first.state);
  assert.deepEqual([r.saved, r.legacyWritten, r.legacySkipped, r.notes], [true, [], [], []], '旧キーは中身が同じなので書き直さない');
  assert.deepEqual(m.get(K1), E1.completed()); assert.deepEqual(m.get(K2), E2.healed());
  const saved = m.get(CAMPAIGN_KEY) as CampaignSave;
  assert.deepEqual([saved.schema, saved.savedAt, saved.legacySync], [1, '2026-11-30T00:00:00.000Z', { [K1]: legacyHash(E1.completed()), [K2]: legacyHash(E2.healed()) }]);

  const second = new CampaignStore(m).load();
  assert.deepEqual([second.source, second.imported, second.notes], ['campaign', [], []]);
  assert.deepEqual(second.state, first.state);

  assert.deepEqual(loadCampaign(new Memory()).source, 'new');
  assert.deepEqual(regular(loadCampaign(new Memory()).state), regular(fresh()));
});

test('二重書き込み: キャンペーン状態が進むと、旧キーにも旧セーブと同じ形で書かれる(旧実装でそのまま続きから遊べる)', () => {
  const m = new Memory().put(K1, E1.scene4()), store = new CampaignStore(m);
  let s = store.load().state;
  for (const p of [E1.battleStart(), E1.midBattle(), E1.afterBattle(), E1.scene9(), E1.completed()]) {
    s = apply1(s, p); // 4-3 では、画面の store() がこの形でキャンペーン状態を進める
    const r = store.save(s);
    assert.deepEqual([r.saved, r.legacyWritten], [true, [K1]]);
    assert.deepEqual(m.get(K1), p);
    assert.ok(EP01_LEGACY.valid(m.get(K1)));
    assert.equal(m.data.has(K2), false, 'まだ遊んでいない章の旧キーは作らない');
  }
  const again = new CampaignStore(m).load();
  assert.deepEqual([again.source, again.imported], ['campaign', []]);
  assert.deepEqual(again.state, s);
});

// ---------- 更新元の判定 ----------
test('更新元の判定: 内容が違うだけでは旧キーを取り込まない。旧実装側で更新された旧キーだけを取り込む', () => {
  const m = new Memory().put(K1, E1.afterBattle()).put(K2, E2.battleStart()), store = new CampaignStore(m);
  let s = store.load().state; store.save(s);

  // (1) キャンペーン状態だけが先へ進んだ(旧キーは古い内容のまま、識別値は最後の同期と同じ)
  const ahead = advanceAdv(apply2(s, E2.afterBattle()), MAIN, 'ep02', { line: 7 });
  const save = m.get(CAMPAIGN_KEY) as CampaignSave;
  m.put(CAMPAIGN_KEY, { ...save, state: ahead });
  assert.notDeepEqual(exportLegacy(ahead, MAIN, EP02_LEGACY), m.get(K2), '旧キーとキャンペーン状態の内容は違う');
  let r = new CampaignStore(m).load();
  assert.deepEqual([r.source, r.imported], ['campaign', []], '違うというだけでは取り込まない');
  assert.deepEqual(r.state, ahead);
  assert.equal(r.state.chapters.ep02.battles[EP02].cleared, true, '進行は巻き戻らない');

  // (2) 旧実装が第1話の旧キーだけを更新した
  const store2 = new CampaignStore(m); s = store2.load().state; store2.save(s);
  m.put(K1, E1.scene9());
  r = new CampaignStore(m).load();
  assert.deepEqual(r.imported, [K1], '更新された旧キーだけ');
  assert.deepEqual(chapterAdv(r.state, 'ep01').scene, 9);
  assert.equal(getFlag(r.state, MAIN, 'minaTrustEstablished'), true);
  assert.deepEqual(r.state.chapters.ep02, s.chapters.ep02, '第2話は変わらない');
  assert.deepEqual(r.state.current, s.current, '正規の進行で最後に遊んでいた章は保つ');
  assert.equal(r.state.session, null);

  // (3) 取り込んだ後に保存して読み直すと、もう取り込まない
  const store3 = new CampaignStore(m); const s3 = store3.load().state; store3.save(s3);
  assert.deepEqual(new CampaignStore(m).load().imported, []);

  // (4) 旧キーが消えた・読めない形になった: 取り込まない。進行は巻き戻らない
  m.data.delete(K1); m.put(K2, '{こわれた');
  r = new CampaignStore(m).load();
  assert.deepEqual(r.imported, []);
  assert.deepEqual(regular(r.state), regular(s3));
  assert.match(r.notes.join(), /ginka\.ep02\.v1 は読めない形/);
  // 保存すると、旧キーはキャンペーン状態から書き直される
  const store4 = new CampaignStore(m); const r4 = store4.load(); assert.deepEqual(store4.save(r4.state).legacyWritten, [K1, K2]);
  assert.deepEqual(m.get(K1), E1.scene9());
});

test('更新元の判定: 読んだ後に旧実装が旧キーを更新していたら、保存でその旧キーを上書きしない(次に読む時に取り込む)', () => {
  const m = new Memory().put(K1, E1.afterBattle()).put(K2, E2.battleStart()), store = new CampaignStore(m);
  let s = store.load().state; store.save(s);
  m.put(K2, E2.healed()); // 別のタブの旧実装が第2話を進めた
  s = apply1(s, E1.scene9()); // こちらは第1話を進めた
  const r = store.save(s);
  assert.deepEqual([r.saved, r.legacyWritten, r.legacySkipped], [true, [K1], [K2]]);
  assert.deepEqual(m.get(K2), E2.healed(), '旧実装の更新を消さない');
  assert.deepEqual(store.save(s).legacySkipped, [K2], '取り込むまでは上書きしない');
  const next = new CampaignStore(m).load();
  assert.deepEqual(next.imported, [K2]);
  assert.equal(getFlag(next.state, MAIN, 'ch2_battle_healed'), true);
  assert.equal(chapterAdv(next.state, 'ep01').scene, 9, 'こちらで進めた第1話も残る');
});

// ---------- 巻き戻さない ----------
test('巻き戻さない: クリア済みの章を旧実装でもう一度遊んでも、確定済みの成長・クリアの記録・正規のフラグは変わらない(再プレイとして扱う)', () => {
  const m = new Memory().put(K1, E1.completed()).put(K2, E2.healed());
  let store = new CampaignStore(m); const base = store.load().state; store.save(base);
  const kept = regular(base);
  const reload = () => { store = new CampaignStore(m); const r = store.load(); store.save(r.state); return r; };

  // 旧実装で「はじめから」: 旧キーは初期状態になる(クリアの印も消える)
  m.put(K1, E1.fresh());
  let r = reload();
  assert.deepEqual(r.imported, [K1]);
  assert.deepEqual(regular(r.state), kept, '正規の状態は変わらない');
  assert.deepEqual([r.state.replay?.chapter, r.state.replay?.adv.scene, r.state.session], ['ep01', 1, null]);
  assert.deepEqual(chapterFlags(r.state, MAIN, 'ep01'), { minaMet: false, minaTemporaryAlly: false, eastFarmWolvesRepelled: false, minaTrustEstablished: false, episode01Completed: false }, '再プレイ中のフラグは初期値から');
  assert.deepEqual(m.get(K1), E1.fresh(), '旧キーは再プレイの内容のまま(旧実装で続きから遊べる)');

  // 旧実装で再プレイを進める: 戦闘の途中 → もっと大きい成長で勝利 → 最後まで
  m.put(K1, E1.midBattle()); r = reload();
  assert.deepEqual(regular(r.state), kept);
  assert.deepEqual([battleInfo(r.state, MAIN, EP01).replay, battleInfo(r.state, MAIN, EP01).status, r.state.roster.mina.status], [true, 'inProgress', 'guest']);
  const big = { ...E1.afterBattle(), allies: ep01Allies(9, 99) };
  m.put(K1, big); r = reload();
  assert.deepEqual(regular(r.state), kept, '再プレイの勝利では成長を記録しない');
  assert.deepEqual([r.state.roster.lilia.level, r.state.chapters.ep01.battles[EP01].wins, battleInfo(r.state, MAIN, EP01).status], [2, 1, 'won']);
  assert.deepEqual(m.get(K1), big);
  m.put(K1, { ...E1.completed(), allies: ep01Allies(9, 99) }); r = reload();
  assert.deepEqual(regular(r.state), kept);
  assert.equal(r.state.replay, null, '旧実装で最後まで遊ぶと、再プレイは終わる');
  assert.deepEqual(m.get(K1), E1.completed(), '旧キーは正規の記録の内容へ戻る(初回の成長)');
  valid(r.state);
});

test('巻き戻さない: 未クリアの章を旧実装で最初からやり直しても、戦闘のクリアの記録と記録済みの成長は消えない。勝ち直しても二重計上しない', () => {
  const m = new Memory().put(K1, E1.scene9());
  let store = new CampaignStore(m); const base = store.load().state; store.save(base);
  const reload = () => { store = new CampaignStore(m); const r = store.load(); store.save(r.state); return r.state; };
  const roster = json(base.roster), battle = json(base.chapters.ep01.battles[EP01]);
  assert.deepEqual([base.roster.lilia.level, battle.rewarded], [2, true]);

  m.put(K1, E1.fresh());
  let s = reload();
  assert.equal(s.replay, null, '未クリアの章は再プレイではなく、正規の進行のやり直し');
  assert.deepEqual([chapterAdv(s, 'ep01').scene, getFlag(s, MAIN, 'eastFarmWolvesRepelled')], [1, false], 'ADV の位置とフラグは旧セーブに合わせる');
  assert.deepEqual(s.roster, roster, '記録済みの成長と在籍状態は消えない');
  assert.deepEqual(s.chapters.ep01.battles[EP01], battle, '戦闘のクリアの記録も消えない');

  m.put(K1, E1.midBattle()); s = reload();
  assert.deepEqual([s.chapters.ep01.battles[EP01].status, s.chapters.ep01.battles[EP01].cleared, s.roster.lilia.level], ['won', true, 2]);
  assert.deepEqual(m.get(K1), E1.midBattle());
  m.put(K1, { ...E1.afterBattle(), allies: ep01Allies(9, 99) }); s = reload();
  assert.deepEqual(s.roster, roster, '勝ち直しても成長を二重に記録しない');
  assert.deepEqual([s.chapters.ep01.battles[EP01].wins, s.chapters.ep01.battles[EP01].rewarded, s.chapters.ep01.battles[EP01].save], [1, true, null]);
  valid(s);
});

// ---------- 壊れた保存データなど ----------
test('壊れた保存データ: 読めない・つじつまが合わないキャンペーンの保存データは使わず、控えを残して旧セーブから作り直す', () => {
  const good = new Memory().put(K1, E1.completed()).put(K2, E2.healed());
  const gs = new CampaignStore(good); gs.save(gs.load().state);
  const save = good.get(CAMPAIGN_KEY) as CampaignSave;
  const cases: [string, unknown, RegExp][] = [
    ['JSON でない', '{こわれた', /壊れている/],
    ['形が違う', { hello: 1 }, /壊れている/],
    ['state がない', { schema: 1, legacySync: {} }, /壊れている/],
    ['state が配列', { schema: 1, state: [], legacySync: {} }, /壊れている/],
    ['成長の記録の矛盾', (() => { const s = json(save); s.state.chapters.ep02.battles[EP02].rewarded = true; return s; })(), /未クリアなのに成長が記録済み/],
    ['知らないフラグ', (() => { const s = json(save); (s.state.flags as Record<string, unknown>).cheat = true; return s; })(), /cheat/],
    ['別のキャンペーン', (() => { const s = json(save); s.state.campaign = 'playtest'; return s; })(), /campaign/],
  ];
  for (const [name, bad, note] of cases) {
    const m = new Memory().put(K1, E1.completed()).put(K2, E2.healed()).put(CAMPAIGN_KEY, bad);
    const raw = m.data.get(CAMPAIGN_KEY)!;
    const r = loadCampaign(m);
    assert.deepEqual([r.source, r.imported], ['legacy', [K1, K2]], name);
    assert.match(r.notes.join(), note, name);
    assert.equal(m.data.get(CAMPAIGN_BACKUP_KEY), raw, name + ': 控え');
    assert.equal(m.data.get(CAMPAIGN_KEY), raw, name + ': 読むだけでは上書きしない');
    assert.deepEqual(regular(r.state), regular(gs.load().state), name);
  }
  assert.throws(() => saveCampaign(new Memory(), { ...fresh(), revision: -1 }), /保存しない/);
});

test('新しい版の保存データ: 読まない・上書きしない。旧キーで続けられる', () => {
  const newer = JSON.stringify({ schema: 2, state: { something: 'new' }, legacySync: {} });
  const m = new Memory().put(K1, E1.scene4()).put(CAMPAIGN_KEY, newer), store = new CampaignStore(m);
  const r = store.load();
  assert.deepEqual([r.source, r.newerSaveFound, r.imported], ['legacy', true, [K1]]);
  assert.match(r.notes.join(), /新しい版/);
  const w = store.save(apply1(r.state, E1.battleStart()));
  assert.deepEqual([w.saved, w.legacyWritten], [false, [K1]]);
  assert.equal(m.data.get(CAMPAIGN_KEY), newer);
  assert.equal(m.data.has(CAMPAIGN_BACKUP_KEY), false);
  assert.deepEqual(m.get(K1), E1.battleStart());
});

test('定義の変更: 章・フラグが増えても、保存済みの進行はそのまま読める', () => {
  const m = new Memory().put(K1, E1.completed()).put(K2, E2.healed());
  const store = new CampaignStore(m); const before = store.load().state; store.save(before);
  const def2: CampaignDef = json(MAIN);
  def2.chapters.push({ id: 'ep03', title: '第3話', battles: [], flagDefaults: { ep03Flag: false }, roster: [{ id: 'ep03-start-lilia', at: 'start', char: 'lilia', status: 'active' }] });
  def2.chapters[1].roster!.unshift({ id: 'ep02-extra', at: 'clear', char: 'elis', status: 'guest' }); // 出来事を先頭に足す(並びが変わる)
  const r = loadCampaign(m, { def: def2 });
  assert.deepEqual([r.source, r.imported], ['campaign', []]);
  assert.match(r.notes.join(), /足りない章・戦闘・フラグを初期値で足した/);
  assert.deepEqual(r.state.chapters.ep03, { status: 'open', adv: {}, battles: {}, rosterApplied: [] });
  assert.equal(r.state.flags.ep03Flag, false);
  const { ep03: _c, ...chapters } = json(r.state.chapters); const { ep03Flag: _f, ...flags } = json(r.state.flags);
  assert.deepEqual([chapters, flags, r.state.roster], [before.chapters, before.flags, before.roster], '既存の進行・フラグ・ロスターは変わらない');
  valid(r.state, def2);
  // 並びが変わっても、起こし済みの出来事は id で覚えているので、もう一度は起こらない
  const s2 = applyLegacy(r.state, def2, CHARACTERS, EP02_LEGACY, E2.clear());
  assert.deepEqual(s2.chapters.ep02.rosterApplied, ['ep02-start-lilia', 'ep02-start-mina-guest', 'ep02-start-elis-guest', 'ep02-extra', 'ep02-clear-mina-away']);
  assert.deepEqual([s2.roster.lilia.level, s2.roster.mina.status], [2, 'away']);
});

test('書き込みの失敗: 保存先が書けなくても例外にしない(遊び続けられる)', () => {
  const m = new Memory().put(K1, E1.scene4()), store = new CampaignStore(m);
  const s = apply1(store.load().state, E1.battleStart());
  m.failOn = '*';
  const r = store.save(s);
  assert.deepEqual([r.saved, r.legacyWritten], [false, []]);
  assert.match(r.notes.join(), /書けなかった/);
  assert.deepEqual(m.get(K1), E1.scene4());
  m.failOn = null;
  assert.deepEqual([store.save(s).saved, m.get(K1)], [true, E1.battleStart()], '書けるようになれば書ける');
});

// ---------- 別の章の再プレイを暗黙に捨てない ----------
test('再プレイの競合: 別の章の再プレイが進行中なら、その再プレイを捨てずに、旧キーの取り込みを保留する。競合が解消された後で取り込む', () => {
  const m = new Memory().put(K1, E1.completed()).put(K2, E2.clear());
  let store = new CampaignStore(m); const base = store.load().state; store.save(base);
  const kept = regular(base);
  assert.deepEqual([base.chapters.ep01.status, base.chapters.ep02.status], ['cleared', 'cleared']);
  const reload = () => { store = new CampaignStore(m); const r = store.load(); return { ...r, saved: store.save(r.state) }; };

  // 旧実装で第1話の再プレイを始める → 再プレイとして取り込まれる
  m.put(K1, E1.midBattle());
  let r = reload();
  assert.deepEqual([r.imported, r.deferred, r.state.replay?.chapter], [[K1], [], 'ep01']);
  const replay = json(r.state.replay);

  // 旧実装で第2話も最初から始めた(第1話の再プレイは進行中のまま)
  m.put(K2, E2.healed());
  assert.match(legacyConflict(r.state, EP02_LEGACY, E2.healed())!, /章 ep01 の再プレイが進行中/);
  assert.throws(() => apply2(r.state, E2.healed()), /保留/, 'applyLegacy は、進行中の再プレイを捨てない');
  r = reload();
  assert.deepEqual([r.imported, r.deferred], [[], [K2]], '取り込まずに保留');
  assert.match(r.notes.join(), /章 ep01 の再プレイが進行中なので、章 ep02 の再プレイ.*保留/);
  assert.deepEqual(r.state.replay, replay, '第1話の再プレイは残る');
  assert.deepEqual(regular(r.state), kept);
  assert.deepEqual([r.saved.saved, r.saved.legacySkipped], [true, [K2]], '保留中の旧キーは上書きしない');
  assert.deepEqual(m.get(K2), E2.healed(), '旧実装の第2話の進行は旧キーに残る');
  assert.deepEqual(m.get(K1), E1.midBattle());

  // 何度読み直しても、保留のまま(取りこぼさない、勝手に捨てない)
  r = reload();
  assert.deepEqual([r.imported, r.deferred, r.state.replay?.chapter], [[], [K2], 'ep01']);
  assert.deepEqual(m.get(K2), E2.healed());

  // 競合の解消(その1): 第1話の再プレイを明示的に終える → 次に読む時に第2話の再プレイが取り込まれる
  const ended = endReplay(r.state);
  store.save(ended);
  assert.deepEqual(m.get(K2), E2.healed(), '終えた直後の保存でも、まだ取り込んでいない旧キーは上書きしない');
  r = reload();
  assert.deepEqual([r.imported, r.deferred, r.state.replay?.chapter], [[K2], [], 'ep02']);
  assert.equal(getFlag(r.state, MAIN, 'ch2_battle_healed'), true);
  assert.deepEqual(battleInfo(r.state, MAIN, EP02).save, E2.healed().battle);
  assert.deepEqual(regular(r.state), kept, '正規の状態は最後まで変わらない');
  assert.deepEqual(m.get(K1), E1.completed(), '第1話の旧キーは正規の記録の内容へ戻る');
  valid(r.state);
});

test('再プレイの競合: 旧実装が進行中の再プレイを最後まで終えていれば、保留していた旧キーも同じ読み込みで取り込める', () => {
  for (const order of [[EP02_LEGACY, EP01_LEGACY], [EP01_LEGACY, EP02_LEGACY]]) {
    const m = new Memory().put(K1, E1.completed()).put(K2, E2.clear()), opts = { chapters: order };
    let store = new CampaignStore(m, opts); const base = store.load().state; store.save(base);
    m.put(K2, E2.battleStart()); // 第2話の再プレイ
    store = new CampaignStore(m, opts); let r = store.load(); store.save(r.state);
    assert.equal(r.state.replay?.chapter, 'ep02');
    m.put(K1, E1.scene4()); // 第1話も最初から(保留になる)
    store = new CampaignStore(m, opts); r = store.load(); store.save(r.state);
    assert.deepEqual([r.deferred, r.state.replay?.chapter], [[K1], 'ep02']);
    m.put(K2, E2.clear()); // 旧実装で第2話の再プレイを最後まで終えた
    store = new CampaignStore(m, opts); r = store.load();
    assert.deepEqual([r.imported.slice().sort(), r.deferred, r.state.replay?.chapter, r.state.replay?.adv.scene], [[K1, K2], [], 'ep01', 4], '取り込む順に関係なく、同じ読み込みで解消する');
    assert.deepEqual(regular(r.state), regular(base));
  }
});

// ---------- 敗北した戦闘 ----------
test('敗北: 第1話の result が defeat の旧セーブは、戦闘を lost として取り込む。再挑戦で進行中に戻り、勝てば成長が確定する', () => {
  let s = apply1(fresh(), E1.midBattle());
  assert.deepEqual([battleInfo(s, MAIN, EP01).status, s.chapters.ep01.battles[EP01].attempts], ['inProgress', 1]);

  s = apply1(s, E1.defeat());
  let b = s.chapters.ep01.battles[EP01];
  assert.deepEqual([b.status, b.cleared, b.rewarded, b.wins, b.attempts, b.outcome], ['lost', false, false, 0, 1, null]);
  assert.deepEqual(b.save, E1.defeat().battle, '敗北した盤面は、画面の復元のために持つ');
  assert.deepEqual(exportLegacy(s, MAIN, EP01_LEGACY), E1.defeat(), '旧セーブへ書き戻すと元と同じ(result も戦闘の盤面も)');
  assert.deepEqual([s.roster.lilia.level, s.roster.lilia.exp, getFlag(s, MAIN, 'eastFarmWolvesRepelled')], [1, 0, false], '敗北では成長もフラグも記録しない');
  assert.deepEqual(regular(apply1(s, E1.defeat())), regular(s), '同じ敗北の旧セーブをもう一度取り込んでも変わらない(回数も増えない)');
  valid(s);

  // 再挑戦: 旧実装は新しい盤面を作り、result を消す
  s = apply1(s, E1.battleStart());
  b = s.chapters.ep01.battles[EP01];
  assert.deepEqual([b.status, b.attempts, b.wins], ['inProgress', 2, 0]);
  assert.deepEqual(b.save, E1.battleStart().battle);
  assert.deepEqual(exportLegacy(s, MAIN, EP01_LEGACY), E1.battleStart());

  // もう一度負けて、再挑戦して、勝つ
  s = apply1(s, E1.defeat()); s = apply1(s, E1.midBattle());
  assert.deepEqual([s.chapters.ep01.battles[EP01].status, s.chapters.ep01.battles[EP01].attempts], ['inProgress', 3]);
  s = apply1(s, E1.afterBattle());
  b = s.chapters.ep01.battles[EP01];
  assert.deepEqual([b.status, b.cleared, b.rewarded, b.wins, b.attempts, b.save], ['won', true, true, 1, 3, null]);
  assert.deepEqual([s.roster.lilia.level, s.roster.lilia.exp], [2, 20], '勝った戦闘の成長だけが確定する');
  valid(s);

  // 保存の層を通しても同じ
  const m = new Memory().put(K1, E1.defeat()), store = new CampaignStore(m);
  const r = store.load(); store.save(r.state);
  assert.equal(r.state.chapters.ep01.battles[EP01].status, 'lost');
  assert.deepEqual(m.get(K1), E1.defeat());
});

test('敗北: 第2話の戦闘の盤面の phase が defeat の旧セーブは、戦闘を lost として取り込む。再挑戦、勝利まで', () => {
  for (const defeat of [E2.defeatFallen(), E2.defeatBreach()]) {
    let s = apply2(fresh(), E2.healed());
    assert.equal(battleInfo(s, MAIN, EP02).status, 'inProgress');
    s = apply2(s, defeat);
    let b = s.chapters.ep02.battles[EP02];
    assert.deepEqual([b.status, b.cleared, b.rewarded, b.wins, b.attempts, b.outcome], ['lost', false, false, 0, 1, null]);
    assert.deepEqual(b.save, defeat.battle);
    assert.deepEqual(exportLegacy(s, MAIN, EP02_LEGACY), defeat, '旧 → 新 → 旧');
    assert.deepEqual(regular(apply2(s, defeat)), regular(s));
    assert.equal(s.chapters.ep02.status, 'open');
    valid(s);

    // 再挑戦: 旧実装は新しい盤面を作り、手当てのフラグを偽に戻す
    s = apply2(s, E2.battleStart());
    b = s.chapters.ep02.battles[EP02];
    assert.deepEqual([b.status, b.attempts, getFlag(s, MAIN, 'ch2_battle_healed')], ['inProgress', 2, false]);
    assert.deepEqual(exportLegacy(s, MAIN, EP02_LEGACY), E2.battleStart());

    s = apply2(s, E2.afterBattle());
    b = s.chapters.ep02.battles[EP02];
    assert.deepEqual([b.status, b.cleared, b.outcome, b.rounds, b.wins, b.attempts], ['won', true, 'withdrawn', 3, 1, 2]);
    valid(s);
  }
  // 再プレイ中の敗北も、再プレイ用の領域の中で lost になる(正規の記録は変わらない)
  let s = apply2(fresh(), E2.clear());
  const kept = regular(s);
  s = apply2(s, E2.defeatBreach());
  assert.deepEqual([battleInfo(s, MAIN, EP02).replay, battleInfo(s, MAIN, EP02).status, s.chapters.ep02.battles[EP02].status], [true, 'lost', 'won']);
  assert.deepEqual(regular(s), kept);
  assert.deepEqual(exportLegacy(s, MAIN, EP02_LEGACY), E2.defeatBreach());
});

// ---------- legacySync の検証 ----------
test('識別値の検証: 保存データの legacySync が欠けている・形が正しくない時、旧実装による更新と誤認して古いセーブを取り込まない', () => {
  const setup = () => {
    const m = new Memory().put(K1, E1.afterBattle()).put(K2, E2.battleStart()), store = new CampaignStore(m);
    const s0 = store.load().state; store.save(s0);
    // キャンペーン状態だけが先へ進んでいる(旧キーは古い内容)
    const ahead = apply2(apply1(s0, E1.completed()), E2.afterBattle());
    const save = m.get(CAMPAIGN_KEY) as CampaignSave;
    return { m, ahead, save: { ...save, state: ahead } };
  };
  const cases: [string, (sync: Record<string, unknown>) => unknown, string[]][] = [
    ['第1話の識別値が欠けている', (sync) => { const { [K1]: _x, ...rest } = sync; return rest; }, [K1]],
    ['数値になっている', (sync) => ({ ...sync, [K2]: 12345 }), [K2]],
    ['空文字', (sync) => ({ ...sync, [K1]: '' }), [K1]],
    ['16進数でない文字列 corrupt', (sync) => ({ ...sync, [K1]: 'corrupt' }), [K1]],
    ['桁が足りない 1234', (sync) => ({ ...sync, [K2]: '1234' }), [K2]],
    ['16進数でない8文字 ABCDEFGH', (sync) => ({ ...sync, [K1]: 'ABCDEFGH', [K2]: 'ABCDEFGH' }), [K1, K2]],
    ['大文字の16進数 DEADBEEF', (sync) => ({ ...sync, [K1]: 'DEADBEEF' }), [K1]],
    ['桁が多い deadbeef0', (sync) => ({ ...sync, [K2]: 'deadbeef0' }), [K2]],
    ['前後に空白', (sync) => ({ ...sync, [K1]: ' deadbeef' }), [K1]],
    ['オブジェクトになっている', (sync) => ({ ...sync, [K1]: { hash: 'x' }, [K2]: ['x'] }), [K1, K2]],
    ['legacySync が無い', () => undefined, [K1, K2]],
    ['legacySync が配列', () => ['a', 'b'], [K1, K2]],
    ['legacySync が文字列', () => 'broken', [K1, K2]],
    ['継承された名前だけでは、あるとみなさない', (sync) => Object.assign(Object.create({ [K1]: 'deadbeef' }), { [K2]: sync[K2] }), [K1]],
  ];
  for (const [name, edit, unknown] of cases) {
    const { m, ahead, save } = setup();
    m.put(CAMPAIGN_KEY, { ...save, legacySync: edit(save.legacySync) });
    const store = new CampaignStore(m), r = store.load();
    assert.deepEqual([r.source, r.imported, r.deferred], ['campaign', [], []], name + ': 古い旧セーブを取り込まない');
    assert.deepEqual(r.state, ahead, name + ': キャンペーン状態はそのまま');
    assert.equal(r.state.chapters.ep01.status, 'cleared', name);
    for (const k of unknown) assert.match(r.notes.join(' / '), new RegExp(k.replaceAll('.', '\\.') + ' の識別値が保存データに無い・形が正しくない'), name);
    assert.equal(r.notes.length, unknown.length, name);
    // 保存すると、識別値が正しい形で書き直され、旧キーもキャンペーン状態の内容になる
    const w = store.save(r.state);
    assert.deepEqual([w.saved, w.legacySkipped], [true, []], name);
    assert.deepEqual((m.get(CAMPAIGN_KEY) as CampaignSave).legacySync, { [K1]: legacyHash(E1.completed()), [K2]: legacyHash(E2.afterBattle()) }, name);
    assert.deepEqual([m.get(K1), m.get(K2)], [E1.completed(), E2.afterBattle()], name);
    // その後の、旧実装による本当の更新は取り込む
    m.put(K2, E2.scene6());
    assert.deepEqual(new CampaignStore(m).load().imported, [K2], name);
  }
  // 識別値が正しい形の旧キーは、これまでどおり判定する(片方だけ不明な場合)
  const { m, save } = setup();
  m.put(CAMPAIGN_KEY, { ...save, legacySync: { [K2]: save.legacySync[K2] } }).put(K2, E2.healed());
  const r = new CampaignStore(m).load();
  assert.deepEqual(r.imported, [K2], '識別値の分かっている旧キーの更新は取り込む');
  assert.equal(r.state.chapters.ep01.status, 'cleared', '識別値の分からない旧キー(第1話)は取り込まない');
});

test('識別値の検証: 形は8文字の小文字16進数。deadbeef は形として有効なので、いまの旧キーと違えば「旧実装が更新した」と判定する', () => {
  for (const bad of ['corrupt', '1234', 'ABCDEFGH', 'DEADBEEF', 'deadbee', 'deadbeef0', '', ' deadbeef', 'deadbeeg']) assert.equal(LEGACY_HASH_FORMAT.test(bad), false, bad);
  for (const good of ['deadbeef', '00000000', '0123abcd', legacyHash(E1.completed()), legacyHash({})]) assert.equal(LEGACY_HASH_FORMAT.test(good), true, good);

  const setup = (sync1: string) => {
    const m = new Memory().put(K1, E1.afterBattle()).put(K2, E2.battleStart()), store = new CampaignStore(m);
    const s0 = store.load().state; store.save(s0);
    const ahead = apply1(s0, E1.completed()); // キャンペーン状態だけが先へ進み、第1話はクリア済み。旧キーは古い内容のまま
    const save = m.get(CAMPAIGN_KEY) as CampaignSave;
    m.put(CAMPAIGN_KEY, { ...save, state: ahead, legacySync: { ...save.legacySync, [K1]: sync1 } });
    return { m, ahead };
  };

  // 不正な識別値: 古い旧セーブを取り込まず、キャンペーン状態を保持する
  for (const bad of ['corrupt', '1234', 'ABCDEFGH']) {
    const { m, ahead } = setup(bad), store = new CampaignStore(m), r = store.load();
    assert.deepEqual([r.source, r.imported, r.deferred], ['campaign', [], []], bad);
    assert.deepEqual(r.state, ahead, bad + ': キャンペーン状態を保持');
    assert.deepEqual([r.state.chapters.ep01.status, r.state.replay], ['cleared', null], bad);
    assert.match(r.notes.join(), /ginka\.ep01\.v1 の識別値が保存データに無い・形が正しくない/, bad);
    // 保存で、識別値が正常な形式に再同期される
    assert.deepEqual(store.save(r.state).legacySkipped, [], bad);
    const sync = (m.get(CAMPAIGN_KEY) as CampaignSave).legacySync;
    assert.deepEqual(sync, { [K1]: legacyHash(E1.completed()), [K2]: legacyHash(E2.battleStart()) }, bad);
    assert.ok(Object.values(sync).every((h) => LEGACY_HASH_FORMAT.test(h!)), bad);
    assert.deepEqual(new CampaignStore(m).load().imported, [], bad + ': 再同期の直後は取り込まない');
    // 再同期の後は、旧実装による次の更新を正しく取り込める(クリア済みの第1話なので再プレイとして)
    m.put(K1, E1.scene4());
    const next = new CampaignStore(m).load();
    assert.deepEqual([next.imported, next.state.replay?.chapter, next.state.replay?.adv.scene], [[K1], 'ep01', 4], bad);
    assert.deepEqual(regular(next.state), regular(ahead), bad + ': 正規の状態は変わらない');
  }

  // 形として有効な識別値: いまの旧キーの識別値と違うので、旧実装による更新として取り込む(クリア済みなので再プレイになり、正規の記録は変わらない)
  const { m, ahead } = setup('deadbeef'), r = new CampaignStore(m).load();
  assert.notEqual(legacyHash(E1.afterBattle()), 'deadbeef');
  assert.deepEqual([r.imported, r.notes], [[K1], []]);
  assert.equal(r.state.replay?.chapter, 'ep01');
  assert.deepEqual(regular(r.state), regular(ahead));
});
