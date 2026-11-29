// AI-Claude で通しプレイ(第1話〜最終話)を行う検証用CLI。tools/sim.js のキャンペーン処理・シード式・集計をそのまま使い、
// 味方の操作だけを tools/ai/ai_claude.js に置き換える。js/ と設定JSONは読み込むだけで変更しない。
// 使い方: node tools/sim_claude.js --config FILE [--n N] [--seed N] [--out DIR] [--review T] [--stage N] [--quiet]
'use strict';
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
for (const f of ['data', 'config', 'core', 'lab']) require(path.join(root, 'js', f + '.js'));
const S = globalThis.SRPG, C = S.core, K = S.Config, L = S.lab;

const HELP = `node tools/sim_claude.js --config FILE [options]
  --config FILE   設定JSON(必須。上書きはできない)
  --n N           試行回数(既定 1)
  --seed N        乱数シード(既定 1)。シード式は tools/sim.js と同じ
  --from K        試行番号 K から始める(既定 0)。長い実行を分割するとき用。試行番号とシードの対応は変わらない
  --out DIR       summary.json / config.json / trials.csv / chars.csv / rosters.csv を書き出す
  --review T      試行 T(0始まり)の全戦闘ログを書き出す(--out が必要)
  --stage N       第N話だけを標準ロスターで試行(動作確認用。評価は通し)
  --quiet         表を出さない
  --opt K=V       AIの探索パラメータを変える(開発用。評価では使わない) 例: --opt beam=6`;
const args = process.argv.slice(2);
const opt = { n: 1, seed: 1, from: 0, aiOpt: {} };
for (let i = 0; i < args.length; i++) {
  const a = args[i], next = () => { if (i + 1 >= args.length) fail(`${a} に値がありません`); return args[++i]; };
  if (a === '--help' || a === '-h') { console.log(HELP); process.exit(0); }
  else if (a === '--config') opt.config = next();
  else if (a === '--n') opt.n = Number(next());
  else if (a === '--from') opt.from = Number(next());
  else if (a === '--seed') opt.seed = Number(next());
  else if (a === '--out') opt.out = next();
  else if (a === '--review') opt.review = Number(next());
  else if (a === '--stage') opt.stage = Number(next());
  else if (a === '--quiet') opt.quiet = true;
  else if (a === '--opt') { const [k, v] = next().split('='); opt.aiOpt[k] = Number(v); }
  else fail(`不明な引数: ${a}\n\n${HELP}`);
}
function fail(msg) { console.error(msg); process.exit(1); }
if (!opt.config) fail('--config が必要です\n\n' + HELP);
if (!Number.isInteger(opt.n) || opt.n < 1) fail('--n は1以上の整数');
if (!Number.isInteger(opt.seed)) fail('--seed は整数');
if (opt.review !== undefined && !opt.out) fail('--review には --out DIR が必要です');

let raw; try { raw = JSON.parse(fs.readFileSync(opt.config, 'utf8').replace(/^﻿/, '')); } catch (e) { fail(`設定ファイルを読めません: ${opt.config}\n${e.message}`); }
let cfg = raw.config && raw.kind ? raw.config : raw;
const chk = K.validate(cfg);
if (!chk.ok) fail('設定に問題があります:\n  ' + chk.errors.join('\n  '));
cfg = K.apply(chk.cfg);
if (opt.stage !== undefined && !(Number.isInteger(opt.stage) && opt.stage >= 1 && opt.stage <= S.STAGES.length)) fail(`--stage は 1〜${S.STAGES.length}`);

const AI = require('./ai/ai_claude.js')(S, opt.aiOpt);

// ---------- 戦闘(tools/sim.js の runStage と同じ進行。味方の手番だけ AI-Claude) ----------
function runStage(idx, roster, seed, mode) {
  const st = C.createBattle(idx, roster, seed);
  L.begin(st, roster, mode);
  const end = (o) => { C.finish(st, o); return st; };
  for (let guard = 0; guard < 60; guard++) {
    AI.playerTurn(st);
    let o = C.outcome(st); if (o) return end(o);
    C.startPhase(st, 'enemy');
    for (const e of C.alive(st, 'enemy')) {
      if (!e.alive) continue;
      const p = C.planEnemy(st, e); e.x = p.x; e.y = p.y;
      if (p.target) C.resolveCombat(st, e, p.target);
      o = C.outcome(st); if (o) return end(o);
    }
    st.turn++;
    C.spawnReinforcements(st);
    C.startPhase(st, 'player');
    o = C.outcome(st); if (o) return end(o);
  }
  return end('timeout');
}

// ---------- 試行 ----------
const NS = S.STAGES.length;
const seedFor = (trial, stage) => (Math.imul(opt.seed | 0, 1000003) + trial * 101 + stage * 7919) >>> 0;
const battles = [], campaigns = [], reviews = [], rosterRows = [];
const checks = { carryMismatch: 0, startMismatch: 0 };
const snap = (r) => [r.lv, r.exp, ...S.STAT_KEYS.map((k) => r[k])].join('/');
const t0 = Date.now();
function record(t, idx, seed, st, ms, aiBefore) {
  const sum = L.aggregate(st);
  const startR = st.meta.startRoster, endR = L.rosterNow(st);
  for (const r of startR) rosterRows.push([t, idx + 1, 'start', r.id, r.lv, r.exp, ...S.STAT_KEYS.map((k) => r[k]), '', ''].join(','));
  for (const r of endR) rosterRows.push([t, idx + 1, 'end', r.id, r.lv, r.exp, ...S.STAT_KEYS.map((k) => r[k]), r.hp, r.alive ? 1 : 0].join(','));
  const lvs = endR.map((r) => r.lv);
  battles.push({ trial: t, stage: idx + 1, seed, result: st.result, turns: st.turn, summary: sum, startR, endR, ms, evals: AI.stats.evals - aiBefore.evals, replans: AI.stats.replans - aiBefore.replans, rejected: AI.stats.rejected - aiBefore.rejected, lvGap: Math.max(...lvs) - Math.min(...lvs) });
  if (opt.review === t) reviews.push(L.review(st));
}
if (!Number.isInteger(opt.from) || opt.from < 0) fail('--from は0以上の整数');
for (let t = opt.from; t < opt.from + opt.n; t++) {
  if (opt.stage !== undefined) {
    const idx = opt.stage - 1, seed = seedFor(t, idx), b = Object.assign({}, AI.stats), s0 = Date.now();
    const st = runStage(idx, C.standardRoster(idx), seed, 'sim-chapter');
    record(t, idx, seed, st, Date.now() - s0, b);
    continue;
  }
  const roster = []; let failStage = 0;
  for (let idx = 0; idx < NS; idx++) {
    C.joinRoster(roster, idx);
    const before = roster.map((r) => r.id + ':' + snap(r));
    const seed = seedFor(t, idx), b = Object.assign({}, AI.stats), s0 = Date.now();
    const st = runStage(idx, roster, seed, 'sim-campaign');
    // 出撃時の能力が引き継いだロスターと一致するか
    for (const r of st.meta.startRoster) if (!before.includes(r.id + ':' + snap(r))) checks.startMismatch++;
    record(t, idx, seed, st, Date.now() - s0, b);
    if (st.result !== 'win') { failStage = idx + 1; break; }
    C.syncRoster(st, roster);
    // 勝利後のロスターが戦闘終了時のユニットと一致するか
    for (const r of roster) { const u = st.units.find((x) => x.uid === r.id); if (u && snap(r) !== snap(u)) checks.carryMismatch++; }
  }
  campaigns.push({ trial: t, cleared: !failStage, failStage, perfect: !failStage && battles.filter((b) => b.trial === t).every((b) => Object.values(b.summary.perChar).every((p) => p.aliveEnd)) });
  if (!opt.quiet) process.stderr.write(`trial ${t}: ${failStage ? '第' + failStage + '話で終了' : '通し攻略'}  (${((Date.now() - t0) / 1000).toFixed(0)}s)\n`);
}
const wallMs = Date.now() - t0;

// ---------- 集計(tools/sim.js と同じ項目+追加) ----------
const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
const r2 = (v) => Math.round(v * 100) / 100;
const METRICS = ['opportunities', 'activeAttacks', 'counterAttacks', 'followUps', 'attackRate', 'dmgDealt', 'dmgTaken', 'kills', 'killShare', 'exp', 'expShare', 'heals', 'healAmount', 'potions', 'moveOnly', 'fullWait', 'defeated'];
const stages = [];
for (let n = 1; n <= NS; n++) {
  const bs = battles.filter((b) => b.stage === n); if (!bs.length) continue;
  const wins = bs.filter((b) => b.result === 'win');
  const chars = {};
  for (const id of S.CHAR_ORDER) {
    const rows = bs.map((b) => b.summary.perChar[id]).filter(Boolean); if (!rows.length) continue;
    const c = {}; METRICS.forEach((m) => { c[m] = r2(avg(rows.map((r) => r[m]))); });
    c.lvStart = r2(avg(rows.map((r) => r.lvStart)));
    c.lvEndOnWin = wins.length ? r2(avg(wins.map((b) => b.summary.perChar[id].lvEnd))) : null;
    c.defeatRate = r2((rows.filter((r) => r.defeated > 0).length / rows.length) * 100);
    chars[id] = c;
  }
  const perfect = wins.filter((b) => Object.values(b.summary.perChar).every((p) => p.aliveEnd)).length;
  stages.push({
    stage: n, title: S.STAGES[n - 1].title, played: bs.length, wins: wins.length, perfectWins: perfect, losses: bs.filter((b) => b.result === 'lose').length, timeouts: bs.filter((b) => b.result === 'timeout').length,
    winRate: r2((wins.length / bs.length) * 100), perfectWinRate: r2((perfect / bs.length) * 100), cumulativeClearRate: opt.stage === undefined ? r2((wins.length / opt.n) * 100) : null,
    avgTurnsOnWin: r2(avg(wins.map((b) => b.turns))), avgTurnsOnLoss: r2(avg(bs.filter((b) => b.result === 'lose').map((b) => b.turns))),
    avgDefeatedOnWin: r2(avg(wins.map((b) => Object.values(b.summary.perChar).filter((p) => !p.aliveEnd).length))),
    avgLvGapEnd: r2(avg(bs.map((b) => b.lvGap))), chars,
  });
}
const summary = {
  kind: 'ginka-slg-lab-sim', ai: AI.id, aiName: AI.name, appVersion: K.APP_VERSION, schema: K.SCHEMA, preset: cfg.preset, basedOn: cfg.basedOn || null,
  configFile: path.basename(opt.config), aiOptions: opt.aiOpt, mode: opt.stage !== undefined ? 'chapter' : 'campaign', stage: opt.stage || null, trials: opt.n, fromTrial: opt.from, seed: opt.seed,
  campaign: opt.stage === undefined ? {
    cleared: campaigns.filter((c) => c.cleared).length, clearRate: r2((campaigns.filter((c) => c.cleared).length / opt.n) * 100),
    perfectClear: campaigns.filter((c) => c.perfect).length, perfectClearRate: r2((campaigns.filter((c) => c.perfect).length / opt.n) * 100),
    failedAt: Array.from({ length: NS }, (_, i) => campaigns.filter((c) => c.failStage === i + 1).length),
  } : null,
  stages,
  checks: Object.assign({ rejectedBeforeExecution: AI.stats.rejected }, checks),
  timing: { wallMs, thinkMs: AI.stats.thinkMs, playerTurns: AI.stats.turns, thinkMsPerTurn: r2(AI.stats.thinkMs / Math.max(1, AI.stats.turns)), evals: AI.stats.evals, plans: AI.stats.plans, replans: AI.stats.replans, node: process.version },
  actions: AI.stats.actions,
};

if (opt.out) {
  fs.mkdirSync(opt.out, { recursive: true });
  fs.writeFileSync(path.join(opt.out, 'summary.json'), JSON.stringify(summary, null, 2));
  fs.writeFileSync(path.join(opt.out, 'config.json'), JSON.stringify(cfg, null, 2));
  // 原版の列のあとに追加列: think_ms(この戦闘の思考+実行時間ms), evals(敵フェイズ予測の回数), replans(計画し直した回数), rejected(実行前の合法性確認で棄却して計画し直した手の数。棄却した手は実行していない), lv_gap_end(戦闘終了時の出撃メンバーの最高Lv−最低Lv)
  const tl = ['trial,stage,seed,result,turns,enemies_defeated,enemies_total,players,players_defeated,think_ms,evals,replans,rejected,lv_gap_end'];
  for (const b of battles) tl.push([b.trial, b.stage, b.seed, b.result, b.turns, b.summary.enemiesDefeated, b.summary.enemiesTotal, b.summary.playerUnits, Object.values(b.summary.perChar).filter((p) => !p.aliveEnd).length, b.ms, b.evals, b.replans, b.rejected, b.lvGap].join(','));
  fs.writeFileSync(path.join(opt.out, 'trials.csv'), tl.join('\n') + '\n');
  // 原版の列のあとに追加列: exp_start / exp_end(戦闘開始・終了時のEXP), hp_end, alive_end(1=生存)
  const cl = ['trial,stage,result,char,lv_start,lv_end,' + METRICS.join(',') + ',exp_start,exp_end,hp_end,alive_end'];
  for (const b of battles) for (const [id, p] of Object.entries(b.summary.perChar)) {
    const s0 = b.startR.find((r) => r.id === id), e0 = b.endR.find((r) => r.id === id);
    cl.push([b.trial, b.stage, b.result, id, p.lvStart, p.lvEnd, ...METRICS.map((m) => p[m]), s0 ? s0.exp : '', e0 ? e0.exp : '', e0 ? e0.hp : '', e0 && e0.alive ? 1 : 0].join(','));
  }
  fs.writeFileSync(path.join(opt.out, 'chars.csv'), cl.join('\n') + '\n');
  fs.writeFileSync(path.join(opt.out, 'rosters.csv'), ['trial,stage,when,char,lv,exp,' + S.STAT_KEYS.join(',') + ',hp,alive', ...rosterRows].join('\n') + '\n');
  if (reviews.length) fs.writeFileSync(path.join(opt.out, `review_trial${opt.review}.json`), JSON.stringify(reviews.length === 1 ? reviews[0] : L.bundle(reviews)));
}
if (opt.quiet) { console.log(JSON.stringify({ clearRate: summary.campaign && summary.campaign.clearRate, failedAt: summary.campaign && summary.campaign.failedAt, wallMs })); process.exit(0); }
console.log(`AI: ${AI.name}  設定: ${path.basename(opt.config)}  モード: ${summary.mode}  試行: ${opt.n}  シード: ${opt.seed}  実行 ${(wallMs / 1000).toFixed(1)}s  思考 ${summary.timing.thinkMsPerTurn}ms/手番  棄却 ${AI.stats.rejected}`);
if (summary.campaign) console.log(`通し攻略率: ${summary.campaign.clearRate}%(${summary.campaign.cleared}/${opt.n})  全章無撤退: ${summary.campaign.perfectClearRate}%  敗退した話: ${summary.campaign.failedAt.map((v, i) => `第${i + 1}話 ${v}`).join(' / ')}`);
for (const s of stages) {
  console.log(`\n第${s.stage}話「${s.title}」 到達 ${s.played}  勝利 ${s.wins}(全員生存 ${s.perfectWins})  敗北 ${s.losses}  時間切れ ${s.timeouts}  勝利時 平均${s.avgTurnsOnWin}T・戦闘不能 ${s.avgDefeatedOnWin}人  Lv差 ${s.avgLvGapEnd}`);
  console.log('  ' + ['キャラ', 'Lv開始', 'Lv終了', '能動', '反撃', '参加率%', '撃破', 'EXP', 'EXP%', '回復', '不能率%'].join('\t'));
  for (const [id, c] of Object.entries(s.chars)) console.log('  ' + [S.CHARS[id].name, c.lvStart, c.lvEndOnWin === null ? '-' : c.lvEndOnWin, c.activeAttacks, c.counterAttacks, c.attackRate, c.kills, c.exp, c.expShare, c.heals, c.defeatRate].join('\t'));
}
