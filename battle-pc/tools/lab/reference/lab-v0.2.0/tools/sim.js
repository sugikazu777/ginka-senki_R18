// 自動対戦シミュレーション。ブラウザと同じ js/core.js・js/config.js を使う。
// 使い方は docs/SIMULATION.md、または node tools/sim.js --help
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
for (const f of ['data', 'config', 'core', 'lab']) require(path.join(root, 'js', f + '.js'));
const S = globalThis.SRPG, C = S.core, K = S.Config, L = S.lab;

// ---------- 引数 ----------
const HELP = `node tools/sim.js [options]
  --preset NAME     orig_fable | ginka_base | ginka_patch_v1(既定: ginka_base)
  --config FILE     ブラウザから出力した設定JSON(レビュー用データでも可)。--preset より優先
  --set KEY=VALUE   設定の一部を上書き(複数可)。例: --set rules.doubleMode=active --set chars.mina.range=[2,3]
  --stage N         第N話だけを標準ロスターで試行(章別シミュレーション)
  --campaign        第1話から通しで試行(既定)。各試行は独立に追跡し、敗北した時点でその試行は終了
  --n N             試行回数(既定 100)
  --seed N          乱数シード(既定 1)。同じ設定・同じシードなら結果は完全に一致
  --out DIR         summary.json / trials.csv / chars.csv を書き出す
  --review T        試行 T(0始まり)の全戦闘ログをレビュー用データとして書き出す(--out が必要)
  --json            集計結果を JSON で標準出力へ(表は出さない)`;
const args = process.argv.slice(2);
const opt = { preset: 'ginka_base', n: 100, seed: 1, sets: [] };
for (let i = 0; i < args.length; i++) {
  const a = args[i], next = () => { if (i + 1 >= args.length) fail(`${a} に値がありません`); return args[++i]; };
  if (a === '--help' || a === '-h') { console.log(HELP); process.exit(0); }
  else if (a === '--preset') opt.preset = next();
  else if (a === '--config') opt.config = next();
  else if (a === '--set') opt.sets.push(next());
  else if (a === '--stage') opt.stage = Number(next());
  else if (a === '--campaign') opt.stage = undefined;
  else if (a === '--n') opt.n = Number(next());
  else if (a === '--seed') opt.seed = Number(next());
  else if (a === '--out') opt.out = next();
  else if (a === '--review') opt.review = Number(next());
  else if (a === '--json') opt.json = true;
  else if (/^\d+$/.test(a)) opt.n = Number(a); // 旧形式: node tools/sim.js 60
  else fail(`不明な引数: ${a}\n\n${HELP}`);
}
function fail(msg) { console.error(msg); process.exit(1); }
if (!Number.isInteger(opt.n) || opt.n < 1) fail('--n は1以上の整数');
if (!Number.isInteger(opt.seed)) fail('--seed は整数');
if (opt.stage !== undefined && !(Number.isInteger(opt.stage) && opt.stage >= 1 && opt.stage <= S.BASE.STAGES.length)) fail(`--stage は 1〜${S.BASE.STAGES.length}`);
if (opt.review !== undefined && !opt.out) fail('--review には --out DIR が必要です');

// ---------- 設定 ----------
let cfg;
if (opt.config) {
  let raw; try { raw = JSON.parse(fs.readFileSync(opt.config, 'utf8').replace(/^﻿/, '')); } catch (e) { fail(`設定ファイルを読めません: ${opt.config}\n${e.message}`); }
  cfg = raw.config && raw.kind ? raw.config : raw;
} else {
  if (!K.PRESETS[opt.preset]) fail(`不明なプリセット: ${opt.preset}(${Object.keys(K.PRESETS).join(' / ')})`);
  cfg = K.preset(opt.preset);
}
for (const s of opt.sets) {
  const eq = s.indexOf('='); if (eq < 1) fail(`--set は KEY=VALUE の形式: ${s}`);
  const keys = s.slice(0, eq).split('.'); let v = s.slice(eq + 1);
  try { v = JSON.parse(v); } catch (e) { /* 文字列として扱う */ }
  let o = cfg; for (const k of keys.slice(0, -1)) { if (o[k] === undefined || o[k] === null) fail(`--set: ${s.slice(0, eq)} が設定にありません`); o = o[k]; }
  const last = keys[keys.length - 1]; if (o[last] === undefined) fail(`--set: ${s.slice(0, eq)} が設定にありません`);
  o[last] = v;
  if (cfg.preset !== 'custom') { cfg.basedOn = cfg.preset; cfg.preset = 'custom'; }
}
const chk = K.validate(cfg);
if (!chk.ok) fail('設定に問題があります:\n  ' + chk.errors.join('\n  '));
cfg = K.apply(chk.cfg);

// ---------- 自動操作(味方側の簡易AI。乱数は使わない) ----------
function threatInfo(st) { return C.alive(st, 'enemy').map((e) => ({ e, tiles: C.threatTiles(st, e) })); }
function tileThreat(st, info, u, x, y) {
  let sum = 0; const ox = u.x, oy = u.y; u.x = x; u.y = y;
  for (const { e, tiles } of info) { if (!e.alive || !tiles.has(C.key(x, y))) continue; const f = C.forecast(st, e, u, e.x, e.y).a; sum += f.dmg * (f.double ? 2 : 1) * Math.min(100, f.hit + 10) / 100; }
  u.x = ox; u.y = oy; return sum;
}
function playerTurn(st) {
  const info = threatInfo(st);
  // 膠着対策: 3ターン以上どちらも攻撃していなければ、不利な相手(玉座のボスなど)にも仕掛ける
  let lastStrike = 0; for (let i = st.log.length - 1; i >= 0; i--) if (st.log[i].type === 'strike') { lastStrike = st.log[i].t; break; }
  const stalled = st.turn - lastStrike >= 3;
  const lordStart = st.stage.players[C.lord(st).id];
  const us = C.alive(st, 'player').sort((a, b) => (a.weapon.type === 'staff') - (b.weapon.type === 'staff') || b.def - a.def);
  for (const u of us) {
    if (!u.alive || C.outcome(st)) continue;
    const x0 = u.x, y0 = u.y;
    const done = (kind) => C.endAction(st, u, kind, u.x !== x0 || u.y !== y0);
    const reach = C.reachable(st, u);
    const stops = [...reach.values()].filter((n) => C.canStop(st, u, n.x, n.y));
    const lord = C.lord(st);
    const calm = Math.max(0.15, 1 - st.turn / 14); const risk = (n) => { const t = tileThreat(st, info, u, n.x, n.y); return (t * 1.3 >= u.hp ? 100 + t : t * (u.lord ? 0.8 : 0.5)) * (st.stage.objective === 'survive' ? 1 : calm); };
    if (u.weapon.type === 'staff') {
      let best = null;
      for (const n of stops) for (const a of C.healTargets(st, u, n.x, n.y)) {
        if (a.hp >= a.maxhp * 0.75) continue;
        const sc = (a.maxhp - a.hp) - risk(n) * 2;
        if (!best || sc > best.sc) best = { sc, n, a };
      }
      if (best && best.sc > 0) { u.x = best.n.x; u.y = best.n.y; C.doHeal(st, u, best.a); done('heal'); continue; }
      let bt = null, bd = 1e9;
      for (const n of stops) { const d = Math.abs(C.dist(n.x, n.y, lord.x, lord.y) - 2) + risk(n) * 3; if (d < bd) { bd = d; bt = n; } }
      if (bt) { u.x = bt.x; u.y = bt.y; }
      done('wait'); continue;
    }
    if (C.canSeize(st, u)) { st.seized = true; done('seize'); continue; }
    if (u.hp < u.maxhp * 0.45 && u.potions > 0 && risk({ x: u.x, y: u.y }) < 100) { C.usePotion(st, u); done('potion'); continue; }
    let best = null;
    for (const n of stops) for (const e of C.alive(st, 'enemy')) {
      if (!C.inRange(u.weapon, C.dist(n.x, n.y, e.x, e.y))) continue;
      const f = C.forecast(st, u, e, n.x, n.y); const hits = f.a.double ? 2 : 1;
      const expd = f.a.dmg * hits * f.a.hit / 100; if (expd <= 0) continue;
      const kill = f.a.dmg * hits >= e.hp ? f.a.hit / 100 : 0;
      let sc = expd + 40 * kill + (e.boss ? 5 : 0) - risk(n) * (1 - kill * 0.5);
      if (f.d) { const cd = f.d.dmg * (f.d.double ? 2 : 1) * f.d.hit / 100; sc -= cd * 0.7; if (f.d.dmg * (f.d.double ? 2 : 1) >= u.hp) sc -= 60; }
      if (!best || sc > best.sc) best = { sc, n, e };
    }
    if (best && (best.sc > 0 || stalled)) { u.x = best.n.x; u.y = best.n.y; C.resolveCombat(st, u, best.e); done('attack'); continue; }
    if (u.hp < u.maxhp * 0.6 && u.potions > 0) { C.usePotion(st, u); done('potion'); continue; }
    let goal = null;
    if (st.stage.objective === 'survive') goal = { x: lordStart[0], y: lordStart[1] };
    if (st.stage.objective === 'seize' && st.bossDefeated && (u.lord || !lord.alive)) { for (let y = 0; y < st.h; y++) for (let x = 0; x < st.w; x++) if (st.stage.map[y][x] === 'T') goal = { x, y }; }
    if (!goal) {
      const field = C.reachable(st, u, { unlimited: true, ignoreUnits: true }); let td = 1e9;
      for (const e of C.alive(st, 'enemy')) { const n = field.get(C.key(e.x, e.y)); if (n && n.cost < td) { td = n.cost; goal = e; } }
    }
    if (goal) {
      const fromT = C.reachable(st, { x: goal.x, y: goal.y, mov: 999, team: 'player', armor: u.armor }, { unlimited: true, ignoreUnits: true });
      let bt = null, bd = 1e9;
      for (const n of stops) { const f = fromT.get(C.key(n.x, n.y)); if (!f) continue; const v = (st.stage.objective === 'survive' ? Math.min(f.cost, 3) * 0.2 : f.cost) + risk(n) * (u.armor ? 0.5 : 1.5); if (v < bd) { bd = v; bt = n; } }
      if (bt) { u.x = bt.x; u.y = bt.y; }
    }
    done('wait');
  }
}

function runStage(idx, roster, seed, mode) {
  const st = C.createBattle(idx, roster, seed);
  L.begin(st, roster, mode);
  const end = (o) => { C.finish(st, o); return st; };
  for (let guard = 0; guard < 60; guard++) {
    playerTurn(st);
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
// 試行・章ごとに独立したシード。章別と通しで同じ式を使う
const seedFor = (trial, stage) => (Math.imul(opt.seed | 0, 1000003) + trial * 101 + stage * 7919) >>> 0;
const battles = []; // {trial, stage, seed, result, turns, summary, endRoster}
const campaigns = []; // {trial, cleared, failStage}
const reviews = [];
for (let t = 0; t < opt.n; t++) {
  if (opt.stage !== undefined) {
    const idx = opt.stage - 1, seed = seedFor(t, idx);
    const st = runStage(idx, C.standardRoster(idx), seed, 'sim-chapter');
    battles.push({ trial: t, stage: idx + 1, seed, result: st.result, turns: st.turn, summary: L.aggregate(st), endRoster: L.rosterNow(st) });
    if (opt.review === t) reviews.push(L.review(st));
  } else {
    const roster = []; let failStage = 0;
    for (let idx = 0; idx < NS; idx++) {
      C.joinRoster(roster, idx);
      const seed = seedFor(t, idx);
      const st = runStage(idx, roster, seed, 'sim-campaign');
      battles.push({ trial: t, stage: idx + 1, seed, result: st.result, turns: st.turn, summary: L.aggregate(st), endRoster: L.rosterNow(st) });
      if (opt.review === t) reviews.push(L.review(st));
      if (st.result !== 'win') { failStage = idx + 1; break; }
      C.syncRoster(st, roster);
    }
    campaigns.push({ trial: t, cleared: !failStage, failStage });
  }
}

// ---------- 集計 ----------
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
    chars[id] = c;
  }
  stages.push({
    stage: n, title: S.STAGES[n - 1].title, played: bs.length, wins: wins.length, losses: bs.filter((b) => b.result === 'lose').length, timeouts: bs.filter((b) => b.result === 'timeout').length,
    winRate: r2((wins.length / bs.length) * 100), avgTurnsOnWin: r2(avg(wins.map((b) => b.turns))), avgTurnsOnLoss: r2(avg(bs.filter((b) => b.result === 'lose').map((b) => b.turns))),
    avgDefeatedOnWin: r2(avg(wins.map((b) => Object.values(b.summary.perChar).filter((p) => !p.aliveEnd).length))), chars,
  });
}
const summary = {
  kind: 'ginka-slg-lab-sim', appVersion: K.APP_VERSION, schema: K.SCHEMA, preset: cfg.preset, basedOn: cfg.basedOn || null,
  mode: opt.stage !== undefined ? 'chapter' : 'campaign', stage: opt.stage || null, trials: opt.n, seed: opt.seed,
  // 通し攻略率は「1つの試行が第1話から最終話まで勝ち続けた割合」。章ごとの勝率(到達した試行のうち勝った割合)とは別物
  campaign: opt.stage === undefined ? { cleared: campaigns.filter((c) => c.cleared).length, clearRate: r2((campaigns.filter((c) => c.cleared).length / opt.n) * 100), failedAt: Array.from({ length: NS }, (_, i) => campaigns.filter((c) => c.failStage === i + 1).length) } : null,
  stages,
};

// ---------- 出力 ----------
if (opt.out) {
  fs.mkdirSync(opt.out, { recursive: true });
  fs.writeFileSync(path.join(opt.out, 'summary.json'), JSON.stringify(summary, null, 2));
  fs.writeFileSync(path.join(opt.out, 'config.json'), JSON.stringify(cfg, null, 2));
  const tl = ['trial,stage,seed,result,turns,enemies_defeated,enemies_total,players,players_defeated'];
  for (const b of battles) tl.push([b.trial, b.stage, b.seed, b.result, b.turns, b.summary.enemiesDefeated, b.summary.enemiesTotal, b.summary.playerUnits, Object.values(b.summary.perChar).filter((p) => !p.aliveEnd).length].join(','));
  fs.writeFileSync(path.join(opt.out, 'trials.csv'), tl.join('\n') + '\n');
  const cl = ['trial,stage,result,char,lv_start,lv_end,' + METRICS.join(',')];
  for (const b of battles) for (const [id, p] of Object.entries(b.summary.perChar)) cl.push([b.trial, b.stage, b.result, id, p.lvStart, p.lvEnd, ...METRICS.map((m) => p[m])].join(','));
  fs.writeFileSync(path.join(opt.out, 'chars.csv'), cl.join('\n') + '\n');
  if (reviews.length) fs.writeFileSync(path.join(opt.out, `review_trial${opt.review}.json`), JSON.stringify(reviews.length === 1 ? reviews[0] : L.bundle(reviews)));
}
if (opt.json) { console.log(JSON.stringify(summary, null, 2)); process.exit(0); }

console.log(`設定: ${cfg.preset}${cfg.basedOn ? `(${cfg.basedOn} を編集)` : ''}  モード: ${summary.mode === 'chapter' ? `章別(第${opt.stage}話・標準ロスター)` : '通し'}  試行: ${opt.n}  シード: ${opt.seed}`);
if (summary.campaign) console.log(`通し攻略率: ${summary.campaign.clearRate}%(${summary.campaign.cleared}/${opt.n})  敗退した話: ${summary.campaign.failedAt.map((v, i) => `第${i + 1}話 ${v}`).join(' / ')}`);
for (const s of stages) {
  console.log(`\n第${s.stage}話「${s.title}」 到達 ${s.played}  勝率 ${s.winRate}%  勝利時 平均${s.avgTurnsOnWin}T・戦闘不能 ${s.avgDefeatedOnWin}人  敗北 ${s.losses}(平均${s.avgTurnsOnLoss}T)  時間切れ ${s.timeouts}`);
  console.log('  ' + ['キャラ', 'Lv開始', 'Lv終了', '能動', '反撃', '参加率%', '与ダメ', '被ダメ', '撃破', '撃破%', 'EXP', 'EXP%', '回復', '傷薬', '移動のみ', '待機', '不能'].join('\t'));
  for (const [id, c] of Object.entries(s.chars)) console.log('  ' + [S.CHARS[id].name, c.lvStart, c.lvEndOnWin === null ? '-' : c.lvEndOnWin, c.activeAttacks, c.counterAttacks, c.attackRate, c.dmgDealt, c.dmgTaken, c.kills, c.killShare, c.exp, c.expShare, c.heals, c.potions, c.moveOnly, c.fullWait, c.defeated].join('\t'));
}
if (opt.out) console.log(`\n書き出し先: ${opt.out}`);
