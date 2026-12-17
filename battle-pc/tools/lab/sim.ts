/**
 * 自動対戦シミュレーション(検証専用)。共通エンジン(src/engine)を Node.js から直接動かす。
 *
 * 使い方(battle-pc/ で):
 *   node --import tsx tools/lab/sim.ts --config src/engine/data/lab/ginka_patch_v3_fable_020.json --n 25 --seed 307 --out out/v3
 *   node --import tsx tools/lab/sim.ts --preset ginka_base --stage 3 --n 100 --seed 4
 *
 *   --config FILE | --preset NAME   設定(JSON)またはプリセット(既定: ginka_base)
 *   --stage N | all                 第N話だけを標準ロスターで試行(章別)。all は全話を1話ずつ章別で試行。省略すると第1話から通し
 *   --n N --seed N --from K         試行数・シード・開始試行番号(シードの式は LAB と同じ)
 *   --ai NAME | FILE                味方の自動プレイAI(下の AIS の名前)。FILE=LAB 形式のAI(module.exports = (S, opts) => ({ playerTurn }))
 *                                   **バランス検証の基準は b(AI-B)。** AI が違う結果どうしは同じ表で比べない
 *   --out DIR                       summary.json / trials.csv / chars.csv / rosters.csv / config.json を書き出す
 *   --events                        全戦闘のイベントログ(tools/balance/events.ts の形)を DIR/events.jsonl.gz に書き出す(--out が必要)
 *   --json                          集計を JSON で標準出力へ
 *
 * 結果を残すときは、これを直接使わずに tools/balance/run.ts(npm run balance:run)で、バランス分析用データのフォルダへ記録する。
 *
 * trials.csv と chars.csv の先頭の列は LAB の tools/sim.js と同じ。その後ろに、行動回数・レベルアップ回数・役割などの列を足している。
 */
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PRESETS, preset, runStage, seedFor, validate, type BattleState, type BattleSummary, type CharStats, type Engine, type PlayerTurn, type RosterEntry } from '../../src/engine/index.ts';
import { createLegacyGlobal } from './compat/legacy-global.ts';
import zlib from 'node:zlib';
import { createSimpleAi } from './ai/simple.ts';
import { normalizeBattle, toJsonLines } from '../balance/events.ts';
import { battleTime, playtimeParams, type BattleTime } from './playtime.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
/** 味方AIの名前と実装。simple=Fable 版の簡易AI(AI-A の移植)/ b=AI-B(バランス検証の基準。LAB v0.2.0-aiB の原本の写し)/
 *  b-growth=AI-B 育成版(育成の強さは環境変数 GINKA_AI_GROWTH)/ b-guard=AI-B 大盾版(大盾の隣接の守りを使う。環境変数 GINKA_AI_GUARD_*)/
 *  b-human=AI-B 人間版(育成・大盾・増援・待ち構え・ミス。tools/balance/ai/ai_b_human.cjs)/ claude=AI-Claude(LAB の原本。遅い) */
const AIS: Record<string, string> = {
  simple: 'simple', a: 'simple',
  b: path.join(here, 'reference/lab-v0.2.0-aiB/tools/ai/ai_b.js'),
  'b-growth': path.join(here, '../balance/ai/ai_b_growth.cjs'),
  'b-guard': path.join(here, '../balance/ai/ai_b_guard.cjs'),
  'b-human': path.join(here, '../balance/ai/ai_b_human.cjs'),
  claude: path.join(here, 'reference/lab-v0.2.0/tools/ai/ai_claude.js'),
};
const args = process.argv.slice(2);
const opt: { preset: string; config?: string; stage?: number; allStages?: boolean; n: number; seed: number; from: number; ai: string; out?: string; json?: boolean; events?: boolean } = { preset: 'ginka_base', n: 100, seed: 1, from: 0, ai: 'simple' };
const fail = (m: string): never => { console.error(m); process.exit(1); };
for (let i = 0; i < args.length; i++) {
  const a = args[i], next = () => (i + 1 < args.length ? args[++i] : fail(`${a} に値がありません`));
  if (a === '--preset') opt.preset = next(); else if (a === '--config') opt.config = next(); else if (a === '--stage') { const v = next(); if (v === 'all') opt.allStages = true; else opt.stage = Number(v); }
  else if (a === '--n') opt.n = Number(next()); else if (a === '--seed') opt.seed = Number(next()); else if (a === '--from') opt.from = Number(next());
  else if (a === '--ai') opt.ai = next(); else if (a === '--out') opt.out = next(); else if (a === '--json') opt.json = true; else if (a === '--events') opt.events = true;
  else fail(`不明な引数: ${a}`);
}
if (!Number.isInteger(opt.n) || opt.n < 1) fail('--n は1以上の整数');
if (!Number.isInteger(opt.seed)) fail('--seed は整数');
if (!Number.isInteger(opt.from) || opt.from < 0) fail('--from は0以上の整数');
if (opt.events && !opt.out) fail('--events には --out DIR が必要です');

let raw: unknown;
if (opt.config) { const j = JSON.parse(fs.readFileSync(opt.config, 'utf8').replace(/^﻿/, '')); raw = j.config && j.kind ? j.config : j; }
else { if (!PRESETS[opt.preset]) fail(`不明なプリセット: ${opt.preset}(${Object.keys(PRESETS).join(' / ')})`); raw = preset(opt.preset); }
const chk = validate(raw);
if (!chk.ok) fail('設定に問題があります:\n  ' + chk.errors.join('\n  '));

// エンジンと味方AI。LAB 形式のAIは互換層の S を通して同じエンジンを操作する
const S = createLegacyGlobal();
S.Config.apply(chk.cfg);
const engine: Engine = S.engine();
let ai: { id?: string; name?: string; playerTurn: PlayerTurn };
const aiFile = AIS[opt.ai.toLowerCase()] ?? path.resolve(opt.ai);
if (aiFile === 'simple') ai = createSimpleAi(engine);
else ai = createRequire(import.meta.url)(aiFile)(S, {});
const NS = engine.data.STAGES.length;
// 撤退したらやり直す(人がリセットして遊び直すことの模擬)。GINKA_AI_RESET = 1戦闘あたりのやり直しの上限(既定 0 = やり直さない)。
// GINKA_AI_RESET_ON = retreat(既定。だれかが撤退したら)/ lose(負け・時間切れの時だけ)/
//   remainN(例 remain1・remain3。最初の撤退の時点で、敵将以外の敵(まだ出ていない増援を含む)が N 体以上残っていたらやり直す。
//   remain1 = 「残りが敵将だけならやり直さない」)。負け・時間切れは、どの場合もやり直す。やり直しはシードを変えて同じロスターから始め、
// 最後に受け入れた戦闘だけを記録する(やり直した回数は summary の attempts に残す)。0 なら今までと1バイトも変わらない。
const RESET = Number(process.env.GINKA_AI_RESET || 0), RESET_ON = process.env.GINKA_AI_RESET_ON || 'retreat';
if (!Number.isInteger(RESET) || RESET < 0) fail('GINKA_AI_RESET は 0 以上の整数');
const REMAIN = /^remain([1-9]\d*)$/.exec(RESET_ON);
if (!['retreat', 'lose'].includes(RESET_ON) && !REMAIN) fail('GINKA_AI_RESET_ON は retreat / lose / remainN(N は 1 以上の整数)');
/** 最初の撤退の時点で残っている、敵将以外の敵の数(まだ出ていない増援を含む)。撤退がなければ null */
function remainingAtFirstRetreat(st: BattleState): number | null {
  const unit = new Map(st.units.map((u) => [u.uid, u])), rein = new Set<string>();
  for (const e of st.log) if (e.type === 'reinforce') for (const id of e.units) rein.add(id);
  const alive = new Set(st.units.filter((u) => u.team === 'enemy' && !u.boss && !rein.has(u.uid)).map((u) => u.uid));
  for (const e of st.log) {
    if (e.type === 'reinforce') { for (const id of e.units) if (!unit.get(id)?.boss) alive.add(id); }
    else if (e.type === 'strike' && e.kill) alive.delete(e.tgt);
    else if (e.type === 'retreat') {
      let pending = 0;
      for (const r of st.stage.reinforce || []) if (r.turn > e.t) for (const u of r.units) if (!engine.data.BOSSES[u[0]]) pending++;
      return alive.size + pending;
    }
  }
  return null;
}
/** この戦闘をやり直したいか(上限は別に見る) */
function wantsReset(st: BattleState): boolean {
  if (st.result !== 'win') return true;
  if (RESET_ON === 'lose') return false;
  const left = remainingAtFirstRetreat(st);
  if (left === null) return false;
  return REMAIN ? left >= Number(REMAIN[1]) : true;
}
const attemptsLog: { stage: number; attempts: number; capped: boolean }[] = [];
// 仮想プレイ時間(tools/lab/playtime.ts)。やり直した戦闘の時間も足す。play() が最後の戦闘の値を lastTime に置き、record() が受け取る
const PT = playtimeParams();
let lastTime: { battle: BattleTime; incl: number; attempts: number } = { battle: { think: 0, anim: 0, overhead: 0, total: 0 }, incl: 0, attempts: 1 };
function play(idx: number, roster: RosterEntry[], seed: number, mode: string): BattleState {
  let incl = 0;
  for (let k = 0; ; k++) {
    const st = runStage(engine, idx, roster, k ? (seed ^ Math.imul(k, 0x9e3779b1)) >>> 0 : seed, mode, ai.playerTurn);
    const bad = wantsReset(st);
    // やり直す戦闘は、撤退した時点で投げ出す(負けた時だけやり直す人は、負けるまで遊ぶ)。受け入れた戦闘は最後まで
    const quit = !!RESET && bad && k < RESET && RESET_ON !== 'lose';
    const bt = battleTime(st, PT, { untilRetreat: quit, retry: k > 0 }); incl += bt.total + (k ? PT.restart : 0); lastTime = { battle: bt, incl, attempts: k + 1 };
    if (!RESET || !bad || k >= RESET) { if (RESET) attemptsLog.push({ stage: idx + 1, attempts: k + 1, capped: bad }); return st; }
  }
}
if (opt.stage !== undefined && !(Number.isInteger(opt.stage) && opt.stage >= 1 && opt.stage <= NS)) fail(`--stage は 1〜${NS}`);

// ---------- 試行 ----------
const events: Buffer[] = [];
interface Row { time: typeof lastTime; trial: number; stage: number; seed: number; result: string; turns: number; summary: BattleSummary; actions: Record<string, Record<string, number>>; start: RosterEntry[]; st: BattleState }
const battles: Row[] = [], campaigns: { trial: number; cleared: boolean; failStage: number; perfect: boolean }[] = [];
const KINDS = ['attack', 'heal', 'potion', 'seize', 'wait'] as const;
function record(trial: number, idx: number, seed: number, st: BattleState, start: RosterEntry[]): Row {
  const actions: Row['actions'] = {};
  for (const e of st.log) if (e.type === 'action') { const a = (actions[e.unit] = actions[e.unit] || Object.fromEntries(KINDS.map((k) => [k, 0]))); a[e.kind]++; }
  const row = { time: lastTime, trial, stage: idx + 1, seed, result: st.result as string, turns: st.turn, summary: engine.lab.aggregate(st), actions, start, st };
  if (opt.events) events.push(Buffer.from(toJsonLines(normalizeBattle(st).map((e) => ({ ...e, trial })))));
  battles.push(row); return row;
}
const t0 = Date.now();
for (let t = opt.from; t < opt.from + opt.n; t++) {
  if (opt.stage !== undefined) {
    const idx = opt.stage - 1, seed = seedFor(opt.seed, t, idx), roster = engine.core.standardRoster(idx);
    record(t, idx, seed, play(idx, roster, seed, 'sim-chapter'), JSON.parse(JSON.stringify(roster)));
  } else if (opt.allStages) {
    for (let idx = 0; idx < NS; idx++) {
      const seed = seedFor(opt.seed, t, idx), roster = engine.core.standardRoster(idx);
      record(t, idx, seed, play(idx, roster, seed, 'sim-chapter'), JSON.parse(JSON.stringify(roster)));
    }
  } else {
    const roster: RosterEntry[] = []; let failStage = 0, perfect = true;
    for (let idx = 0; idx < NS; idx++) {
      engine.core.joinRoster(roster, idx);
      const seed = seedFor(opt.seed, t, idx), start = JSON.parse(JSON.stringify(roster));
      const st = play(idx, roster, seed, 'sim-campaign');
      const row = record(t, idx, seed, st, start);
      if (Object.values(row.summary.perChar).some((p) => !p.aliveEnd)) perfect = false;
      if (st.result !== 'win') { failStage = idx + 1; break; }
      engine.core.syncRoster(st, roster);
    }
    campaigns.push({ trial: t, cleared: !failStage, failStage, perfect: !failStage && perfect });
  }
}
const wallMs = Date.now() - t0;

// ---------- 集計 ----------
const avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
const r2 = (v: number) => Math.round(v * 100) / 100;
const METRICS: (keyof CharStats)[] = ['opportunities', 'activeAttacks', 'counterAttacks', 'followUps', 'attackRate', 'dmgDealt', 'dmgTaken', 'kills', 'killShare', 'exp', 'expShare', 'heals', 'healAmount', 'potions', 'moveOnly', 'fullWait', 'defeated'];
const EXTRA: (keyof CharStats)[] = ['levelUps', 'hits', 'misses', 'crits', 'evaded', 'passiveHealAmount'];
const downed = (b: Row) => Object.values(b.summary.perChar).filter((p) => !p.aliveEnd).length;
const role = (id: string) => engine.data.CHARS[id].cls;
const stages = [];
for (let n = 1; n <= NS; n++) {
  const bs = battles.filter((b) => b.stage === n); if (!bs.length) continue;
  const wins = bs.filter((b) => b.result === 'win');
  const chars: Record<string, Record<string, number | string | null>> = {};
  for (const id of engine.data.CHAR_ORDER) {
    const rows = bs.filter((b) => b.summary.perChar[id]); if (!rows.length) continue;
    const c: Record<string, number | string | null> = { role: role(id) };
    [...METRICS, ...EXTRA].forEach((m) => { c[m] = r2(avg(rows.map((b) => b.summary.perChar[id][m] as number))); });
    KINDS.forEach((k) => { c['act_' + k] = r2(avg(rows.map((b) => (b.actions[id] ? b.actions[id][k] : 0)))); });
    c.lvStart = r2(avg(rows.map((b) => b.summary.perChar[id].lvStart as number)));
    c.lvEndOnWin = wins.length ? r2(avg(wins.map((b) => b.summary.perChar[id].lvEnd as number))) : null;
    c.defeatRate = r2((rows.filter((b) => !b.summary.perChar[id].aliveEnd).length / rows.length) * 100);
    chars[id] = c;
  }
  const perfect = wins.filter((b) => downed(b) === 0).length;
  stages.push({
    stage: n, title: engine.data.STAGES[n - 1].title, played: bs.length, wins: wins.length, perfectWins: perfect,
    losses: bs.filter((b) => b.result === 'lose').length, timeouts: bs.filter((b) => b.result === 'timeout').length,
    winRate: r2((wins.length / bs.length) * 100), perfectWinRate: r2((perfect / bs.length) * 100),
    avgTurnsOnWin: r2(avg(wins.map((b) => b.turns))), avgDefeatedOnWin: r2(avg(wins.map(downed))), chars,
  });
}
const summary = {
  kind: 'ginka-engine-sim', engine: 'battle-pc/src/engine (Phase 1: LAB v0.2.0 互換)', preset: engine.cfg.preset, basedOn: engine.cfg.basedOn || null,
  configFile: opt.config ? path.basename(opt.config) : null, ai: ai.id || opt.ai, aiName: ai.name || opt.ai,
  mode: opt.allStages ? 'chapter-all' : opt.stage !== undefined ? 'chapter' : 'campaign', stage: opt.stage || null, trials: opt.n, fromTrial: opt.from, seed: opt.seed,
  campaign: opt.stage === undefined && !opt.allStages ? {
    cleared: campaigns.filter((c) => c.cleared).length, clearRate: r2((campaigns.filter((c) => c.cleared).length / opt.n) * 100),
    perfectClear: campaigns.filter((c) => c.perfect).length, perfectClearRate: r2((campaigns.filter((c) => c.perfect).length / opt.n) * 100),
    failedAt: Array.from({ length: NS }, (_, i) => campaigns.filter((c) => c.failStage === i + 1).length),
  } : null,
  stages, wallMs, node: process.version,
  ...(RESET ? { reset: { max: RESET, on: RESET_ON, attempts: Array.from({ length: NS }, (_, i) => { const a = attemptsLog.filter((x) => x.stage === i + 1); return a.length ? r2(avg(a.map((x) => x.attempts))) : null; }), totalAttempts: attemptsLog.reduce((s2, x) => s2 + x.attempts, 0), battles: attemptsLog.length, cappedBattles: attemptsLog.filter((x) => x.capped).length } } : {}),
};

// 仮想プレイ時間の集計(分)。summary.json は今までと同じに保つため、別のファイル playtime.json に書く
const mins = (v: number) => r2(v / 60);
const median = (a: number[]) => { if (!a.length) return 0; const b = [...a].sort((x, y) => x - y), m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };
const trialMins = (pred: (c: (typeof campaigns)[number]) => boolean) => campaigns.filter(pred).map((c) => battles.filter((b) => b.trial === c.trial).reduce((s2, b) => s2 + b.time.incl, 0));
const playtime = {
  note: '戦闘だけの仮想プレイ時間(分)。会話・ADV・ムービーは含まない。やり直しありの値は、やり直した戦闘とやり直す操作の時間を含む',
  params: PT,
  stages: Array.from({ length: NS }, (_, i) => { const bs = battles.filter((b) => b.stage === i + 1); const w = bs.filter((b) => b.result === 'win');
    return bs.length ? { stage: i + 1, minPerWin: mins(avg(w.map((b) => b.time.battle.total))), minWithRetries: mins(avg(bs.map((b) => b.time.incl))), thinkShare: r2((avg(bs.map((b) => b.time.battle.think)) / Math.max(1e-9, avg(bs.map((b) => b.time.battle.total)))) * 100) } : null; }).filter(Boolean),
  campaign: campaigns.length ? { minClearedAvg: mins(avg(trialMins((c) => c.cleared))), minClearedMedian: mins(median(trialMins((c) => c.cleared))), minAllAvg: mins(avg(trialMins(() => true))) } : null,
};

// ---------- 出力 ----------
if (opt.out) {
  fs.mkdirSync(opt.out, { recursive: true });
  fs.writeFileSync(path.join(opt.out, 'summary.json'), JSON.stringify(summary, null, 2));
  fs.writeFileSync(path.join(opt.out, 'config.json'), JSON.stringify(engine.cfg, null, 2));
  const tl = ['trial,stage,seed,result,turns,enemies_defeated,enemies_total,players,players_defeated'];
  for (const b of battles) tl.push([b.trial, b.stage, b.seed, b.result, b.turns, b.summary.enemiesDefeated, b.summary.enemiesTotal, b.summary.playerUnits, downed(b)].join(','));
  fs.writeFileSync(path.join(opt.out, 'trials.csv'), tl.join('\n') + '\n');
  const cl = ['trial,stage,result,char,lv_start,lv_end,' + METRICS.join(',') + ',role,' + EXTRA.join(',') + ',' + KINDS.map((k) => 'act_' + k).join(',') + ',exp_start,exp_end,hp_end,alive_end'];
  const rl = ['trial,stage,when,char,lv,exp,' + engine.data.STAT_KEYS.join(',') + ',hp,alive'];
  for (const b of battles) for (const [id, p] of Object.entries(b.summary.perChar)) {
    const u = b.st.units.find((x) => x.uid === id)!, s0 = b.start.find((r) => r.id === id)!;
    cl.push([b.trial, b.stage, b.result, id, p.lvStart, p.lvEnd, ...METRICS.map((m) => p[m]), role(id), ...EXTRA.map((m) => p[m]), ...KINDS.map((k) => (b.actions[id] ? b.actions[id][k] : 0)), s0.exp, u.exp, u.hp, u.alive ? 1 : 0].join(','));
    rl.push([b.trial, b.stage, 'start', id, s0.lv, s0.exp, ...engine.data.STAT_KEYS.map((k) => s0[k]), s0.maxhp, 1].join(','));
    rl.push([b.trial, b.stage, 'end', id, u.lv, u.exp, ...engine.data.STAT_KEYS.map((k) => u[k]), u.hp, u.alive ? 1 : 0].join(','));
  }
  fs.writeFileSync(path.join(opt.out, 'chars.csv'), cl.join('\n') + '\n');
  fs.writeFileSync(path.join(opt.out, 'rosters.csv'), rl.join('\n') + '\n');
  if (opt.events) fs.writeFileSync(path.join(opt.out, 'events.jsonl.gz'), zlib.gzipSync(Buffer.concat(events)));
  fs.writeFileSync(path.join(opt.out, 'playtime.json'), JSON.stringify(playtime, null, 2));
  const pl = ['trial,stage,result,attempts,sec_battle,sec_with_retries,sec_think,sec_anim,sec_overhead'];
  for (const b of battles) pl.push([b.trial, b.stage, b.result, b.time.attempts, r2(b.time.battle.total), r2(b.time.incl), r2(b.time.battle.think), r2(b.time.battle.anim), r2(b.time.battle.overhead)].join(','));
  fs.writeFileSync(path.join(opt.out, 'playtime.csv'), pl.join('\n') + '\n');
}
if (opt.json) { console.log(JSON.stringify(summary, null, 2)); process.exit(0); }
console.log(`AI: ${summary.aiName}  設定: ${summary.configFile || summary.preset}  モード: ${summary.mode === 'chapter' ? `章別(第${opt.stage}話)` : summary.mode === 'chapter-all' ? '章別(全話)' : '通し'}  試行: ${opt.n}  シード: ${opt.seed}  実行 ${(wallMs / 1000).toFixed(1)}s`);
if (playtime.campaign) console.log(`仮想プレイ時間(戦闘だけ): 攻略した試行の平均 ${playtime.campaign.minClearedAvg} 分(中央値 ${playtime.campaign.minClearedMedian} 分)`);
if (summary.campaign) console.log(`通し攻略率: ${summary.campaign.clearRate}%(${summary.campaign.cleared}/${opt.n})  全章無撤退: ${summary.campaign.perfectClearRate}%  敗退した話: ${summary.campaign.failedAt.map((v, i) => `第${i + 1}話 ${v}`).join(' / ')}`);
for (const s of stages) {
  console.log(`\n第${s.stage}話「${s.title}」 到達 ${s.played}  勝率 ${s.winRate}%  全員生存 ${s.perfectWinRate}%  勝利時 平均${s.avgTurnsOnWin}T`);
  console.log('  ' + ['キャラ', '役割', 'Lv開始', 'Lv終了', '行動機会', '攻撃', '回復', '傷薬', '待機', '撃破', 'EXP', 'LvUP', '不能率%'].join('\t'));
  for (const [id, c] of Object.entries(s.chars)) console.log('  ' + [engine.data.CHARS[id].name, c.role, c.lvStart, c.lvEndOnWin ?? '-', c.opportunities, c.act_attack, c.act_heal, c.act_potion, c.act_wait, c.kills, c.exp, c.levelUps, c.defeatRate].join('\t'));
}
if (opt.out) console.log(`\n書き出し先: ${opt.out}`);
