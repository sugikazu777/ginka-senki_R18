/**
 * バランス分析基盤 B-2 Phase 2: 取り込み済みの実行を、同じ条件で動かし直して確かめる(開発用。製品のビルドには含まれない)。
 *
 *   node --import tsx tools/balance/rerun-verify.ts --runs <run_id>[,<run_id>…] [--root C:/Projects/ginka-balance-data] [--plan]
 *
 * 1つの実行(台帳 runs.json の run_id)について:
 *   1. 原本の zip から、作業用のフォルダに「その時の LAB 一式+実行ツール+AI」を組み立てる。
 *      AI・実行ツールのファイルのハッシュ値と、設定の中身のハッシュ値が、台帳の記録と同じであることを確かめる(同じ AI・同じ設定)。
 *   2. 同じシード・同じ試行数で、2通りに動かす。
 *        original … その LAB の戦闘コードそのまま(同じエンジン)
 *        common   … 共通エンジン(互換層を通す)。全戦闘のイベントログを記録する
 *   3. どちらの出力も、原本の記録と1バイトずつ比べる(台帳にある元ファイルのハッシュ値と照合)。
 *      思考時間のように実行のたびに変わる項目がある記録(AI-Claude)は、その項目を除いて比べる。
 *   4. イベントログに実行ID と試行ID を付ける(戦闘は(話、シード)で一意なので、trials.csv と突き合わせる)。
 *      行のつじつま、EXP とレベルアップ回数が chars.csv と合うこと、EXP の理由と量が設定の規則どおりであることを確かめる。
 *   5. すべて成功した時だけ、<root>/derived/regenerated/<regen_id>/ へ保存し、台帳 regenerated.json に足す。
 *      既存の保存先がある時は上書きしない。原本・取り込みデータ(originals/、derived/imported/)には書き込まない。
 *
 * --plan: 何を動かすかと、条件の照合の結果だけを出す(実行しない)。
 * --gzip: イベントログを events.jsonl.gz(可逆圧縮)で保存する。
 * --check-ledger: 台帳 regenerated.json と、保存してあるデータのつじつまを調べる(--runs は不要。書き込まない)。
 *
 * 同時に複数動かしてもよい。台帳への登録は、ロック(regenerated.json.lock)を取ってから「読む → 足す → 書く」を行うので、登録漏れや上書きは起きない。
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { checkEvents, growthFromEvents, type EventRow } from './events.ts';

const args = process.argv.slice(2);
const arg = (k: string) => (args.includes(k) ? args[args.indexOf(k) + 1] : undefined);
const ROOT = path.resolve(arg('--root') ?? 'C:/Projects/ginka-balance-data');
const PLAN_ONLY = args.includes('--plan'), GZIP = args.includes('--gzip'), CHECK_LEDGER = args.includes('--check-ledger');
const runIds = (arg('--runs') ?? '').split(',').map((s) => s.trim()).filter(Boolean);
if (!runIds.length && !CHECK_LEDGER) { console.error('--runs <run_id>[,<run_id>…] が必要です'); process.exit(1); }
const BATTLE_PC = path.resolve(import.meta.dirname, '../..');
const HOOK = path.resolve(import.meta.dirname, 'record-hook.ts');

/* eslint-disable @typescript-eslint/no-explicit-any */
const sha256 = (file: string) => createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const sha256Text = (text: string) => createHash('sha256').update(text).digest('hex');
const canon = (v: any): any => (Array.isArray(v) ? v.map(canon) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon(v[k])])) : v);
const contentHash = (obj: unknown) => sha256Text(JSON.stringify(canon(obj)));
/** 設定の「ルールと数値だけ」の識別値(ラベル・題名・プリセット名など、名前の項目を除く) */
export const rulesHash = (cfg: any) => { const { label: _l, title: _t, preset: _p, basedOn: _b, story: _s, ...rest } = cfg; return contentHash(rest); };
const readJson = (f: string) => JSON.parse(fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, ''));
const writeJson = (f: string, v: unknown) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(v, null, 2) + '\n'); };
const csv = (text: string) => { const [h, ...rows] = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.length); const head = h.split(','); return { head, rows: rows.map((l) => l.split(',')) }; };
function unzip(zip: string, dest: string) {
  fs.mkdirSync(dest, { recursive: true });
  try { execFileSync('unzip', ['-q', '-o', zip, '-d', dest], { stdio: ['ignore', 'ignore', 'pipe'] }); } catch (e: any) { if (e.status !== 1) throw e; }
}
function git(...a: string[]) { return execFileSync('git', a, { cwd: BATTLE_PC, encoding: 'utf8' }).trim(); }
function tree(dir: string, base = dir): string[] { return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? tree(path.join(dir, e.name), base) : [path.relative(base, path.join(dir, e.name)).replaceAll('\\', '/')])).sort(); }
const treeHash = (dir: string) => sha256Text(tree(dir).map((f) => f + ':' + sha256(path.join(dir, f))).join('\n'));

/** この実行が使うコード(開始時に控える。動いている間に作業ツリーが変わっても、読み込み済みのコードはこの時点のもの) */
const CODE = (() => {
  const commit = git('rev-parse', 'HEAD'), dirty = git('status', '--porcelain', '--', 'src/engine', 'tools/lab/compat', 'tools/balance') !== '';
  return { commit, dirty, tree: { 'src/engine': treeHash(path.join(BATTLE_PC, 'src/engine')), 'tools/lab/compat': treeHash(path.join(BATTLE_PC, 'tools/lab/compat')), 'tools/balance/events.ts': sha256(path.join(BATTLE_PC, 'tools/balance/events.ts')), 'tools/balance/record-hook.ts': sha256(path.join(BATTLE_PC, 'tools/balance/record-hook.ts')), 'tools/balance/rerun-verify.ts': sha256(path.join(BATTLE_PC, 'tools/balance/rerun-verify.ts')) } };
})();
const LEDGER_FILE = path.join(ROOT, 'regenerated.json');
const sleep = (ms: number) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
/** 台帳を、ロックを取ってから書き換える。同時に動いている別の実行と、読み書きが重ならないようにする */
function updateLedger(edit: (cur: any) => void) {
  const lock = LEDGER_FILE + '.lock', deadline = Date.now() + 120000;
  for (;;) {
    try { fs.writeFileSync(lock, String(process.pid), { flag: 'wx' }); break; }
    catch (e: any) {
      if (e.code !== 'EEXIST') throw e;
      if (Date.now() > deadline) throw new Error('台帳のロックを取れなかった(regenerated.json.lock が残っている)');
      sleep(50 + Math.floor(Math.random() * 100));
    }
  }
  try {
    const cur = fs.existsSync(LEDGER_FILE) ? readJson(LEDGER_FILE) : { note: '再生成データの台帳。原本の取り込み(runs.json)とは別。各行の詳しい内容は derived/regenerated/<regen_id>/verify.json', runs: [] };
    edit(cur);
    const tmp = `${LEDGER_FILE}.${process.pid}.tmp`;
    writeJson(tmp, cur); fs.renameSync(tmp, LEDGER_FILE);
  } finally { fs.rmSync(lock, { force: true }); }
}
/** 台帳と、保存してあるデータのつじつま */
function checkLedger(): string[] {
  const errs: string[] = [], dir = path.join(ROOT, 'derived', 'regenerated');
  const entries: any[] = fs.existsSync(LEDGER_FILE) ? readJson(LEDGER_FILE).runs : [];
  const ids = entries.map((e) => e.regen_id);
  if (new Set(ids).size !== ids.length) errs.push('台帳に、同じ regen_id が重複している');
  for (const e of entries) {
    const d = path.join(dir, e.regen_id);
    if (!fs.existsSync(path.join(d, 'verify.json'))) { errs.push(`${e.regen_id}: 台帳にあるが、保存データ(verify.json)が無い`); continue; }
    const v = readJson(path.join(d, 'verify.json'));
    if (v.regen_id !== e.regen_id || v.reproduces !== e.reproduces || v.result !== 'verified') errs.push(`${e.regen_id}: verify.json の内容が台帳と合わない`);
    for (const [f, h] of Object.entries(v.files as Record<string, string>)) { if (!fs.existsSync(path.join(d, f))) errs.push(`${e.regen_id}: ${f} が無い`); else if (sha256(path.join(d, f)) !== h) errs.push(`${e.regen_id}: ${f} が、保存した時のハッシュ値と違う`); }
    for (const f of tree(d)) if (f !== 'verify.json' && !(f in v.files)) errs.push(`${e.regen_id}: 記録に無いファイル ${f} がある`);
  }
  for (const name of fs.existsSync(dir) ? fs.readdirSync(dir) : []) {
    if (name.startsWith('regen__') && !ids.includes(name)) errs.push(`${name}: 保存データはあるが、台帳に無い`);
    if (name.startsWith('.staging-')) errs.push(`${name}: 途中で止まった作業用フォルダが残っている`);
  }
  if (fs.existsSync(LEDGER_FILE + '.lock')) errs.push('regenerated.json.lock が残っている');
  return errs;
}
if (CHECK_LEDGER) {
  const errs = checkLedger(), n = fs.existsSync(LEDGER_FILE) ? readJson(LEDGER_FILE).runs.length : 0;
  for (const e of errs) console.error('× ' + e);
  console.log(`台帳 ${n} 件。問題 ${errs.length} 件`);
  process.exit(errs.length ? 1 : 0);
}

const ledger = readJson(path.join(ROOT, 'runs.json'));
const sources = readJson(path.join(ROOT, 'originals', 'SOURCES.json')).files as { id: string; stored_as: string; sha256: string }[];
const original = (id: string) => { const s = sources.find((x) => x.id === id); if (!s) throw new Error(`原本 ${id} が SOURCES.json に無い`); const p = path.join(ROOT, s.stored_as); if (sha256(p) !== s.sha256) throw new Error(`原本 ${id} のハッシュ値が SOURCES.json と違う`); return p; };
const WORK = path.join(ROOT, '.work-rerun-' + process.pid);

/** 実行の種類ごとの組み立て方(どの原本から LAB 一式を作り、どのツールをどう呼ぶか) */
function prepare(run: any): { lab: string; tool: string; cwd: string; argv: (out: string) => string[]; mask: { trials: string[]; summary: string[]; reason?: string }; originalDir?: string; configPath: string; describe: string } {
  const kind = run.package as string, w = path.join(WORK, run.run_id);
  const base = (zipId: string) => { unzip(original(zipId), path.join(w, 'lab-src')); return path.join(w, 'lab-src', 'ginka-slg-lab'); };
  const cfg = path.join(ROOT, 'derived', 'imported', run.run_id, 'config.json'); // 記録にある「実際に使った設定」
  if (kind === 'gpt-team-ai-EF' || kind === 'gpt-ai-experiment') {
    const lab = base('lab-v0.2.0-aiB'), over = path.join(w, 'pkg');
    unzip(original(kind), over);
    for (const f of tree(path.join(over, 'tools'))) { const to = path.join(lab, 'tools', f); if (fs.existsSync(to)) throw new Error(`LAB の ${f} を上書きすることになる(説明書では上書きなし)`); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(path.join(over, 'tools', f), to); }
    const sim = kind === 'gpt-team-ai-EF' ? 'tools/sim_team.js' : 'tools/sim_c.js';
    return { lab, tool: path.join(lab, sim), cwd: lab, configPath: cfg, mask: { trials: [], summary: [] },
      argv: (out) => ['--ai', run.ai.id_in_summary, '--config', cfg, '--n', String(run.trials), '--seed', String(run.seed), '--out', out],
      describe: `LAB v0.2.0-aiB の zip に ${kind} の tools/ を足したもの。${sim} --ai ${run.ai.id_in_summary}` };
  }
  if (kind === 'v5-repro-pack') {
    const lab = base('lab-v0.2.0');
    return { lab, tool: path.join(lab, 'tools/sim.js'), cwd: lab, configPath: cfg, mask: { trials: [], summary: [] },
      argv: (out) => ['--config', cfg, '--stage', String(run.stage), '--n', String(run.trials), '--seed', String(run.seed), '--out', out],
      describe: 'LAB v0.2.0 の zip のまま。tools/sim.js --stage ' + run.stage };
  }
  if (kind === 'ai-claude-results') {
    unzip(original(kind), path.join(w, 'pkg'));
    const root = path.join(w, 'pkg', 'ginka-claude-ai'), lab = path.join(root, 'ginka-slg-lab'), fix = run.run_id.includes('results_postfix');
    const cfgFile = path.join(root, 'configs', run.config.config_file_in_summary); // summary.json に設定ファイルの名前が入るので、同梱の同じ名前のファイルを使う
    return { lab, tool: path.join(lab, fix ? 'tools/sim_claude_fix.js' : 'tools/sim_claude.js'), cwd: lab, configPath: cfgFile,
      mask: { trials: ['think_ms'], summary: ['timing'], reason: '思考にかかった時間(ミリ秒)の記録。同じ手を選んでも、実行のたびに値が変わる。戦闘の内容には関係しない' },
      originalDir: path.join(w, 'pkg', run.path_in_package), // 原本の出力そのもの(除外して比べる時に、列・項目の欠けが無いことまで確かめる)
      argv: (out) => ['--config', cfgFile, '--n', String(run.trials), '--seed', String(run.seed), '--from', String(run.from_trial ?? 0), '--out', out],
      describe: `AI-Claude の zip に同梱の LAB 一式。${fix ? 'sim_claude_fix.js' : 'sim_claude.js'} --from ${run.from_trial ?? 0}` };
  }
  throw new Error(`この種類の実行(${kind})の動かし方は、まだ決めていない`);
}

/** 設定の EXP の規則どおりの量か(エンジンの expFor と同じ計算) */
function expectedExp(x: any, r: EventRow): number | null {
  if (r.reason === 'heal') return x.heal;
  if (r.against_lv === null || r.against_lv === undefined) return null;
  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v)), d = (r.against_lv as number) - (r.lv_before as number);
  const v = r.reason === 'kill' ? clamp(x.killBase + d * x.killLvCoef, x.killMin, x.killMax) + (r.against_boss ? x.bossBonus : 0) : r.reason === 'hit' ? clamp(x.hitBase + d * x.hitLvCoef, x.hitMin, x.hitMax) : x.miss;
  return Math.max(0, Math.round((v * (r.combat_role === 'counter' ? x.counterRate : x.activeRate)) / 100));
}

function verifyOne(run: any) {
  const problems: string[] = [], t0 = Date.now();
  const p = prepare(run);
  // --- 1. 同じ AI・同じ設定・同じシードか ---
  const same: Record<string, unknown> = {};
  const aiFiles: Record<string, string | null> = {};
  for (const [f, h] of Object.entries(run.ai.implementation_sha256 as Record<string, string>)) { const now = fs.existsSync(path.join(p.lab, f)) ? sha256(path.join(p.lab, f)) : null; aiFiles[f] = now; if (now !== h) problems.push(`AI・実行ツールのファイル ${f} が、台帳のハッシュ値と違う`); }
  for (const [f, v] of Object.entries((run.ai.external_files ?? {}) as Record<string, any>)) { const want = v.sha256_in_lab_v020_aiB ?? v.sha256_in_lab_v020, now = fs.existsSync(path.join(p.lab, f)) ? sha256(path.join(p.lab, f)) : null; aiFiles[f] = now; if (want && now !== want) problems.push(`同梱されていないファイル ${f} が、説明書の示す LAB のものと違う`); }
  same.ai_files_sha256 = aiFiles;
  const labJs = Object.fromEntries(['js/data.js', 'js/config.js', 'js/core.js', 'js/lab.js'].map((f) => [f, sha256(path.join(p.lab, f))]));
  const wantJs = run.engine.code_sha256 ?? run.engine.stated_base?.code_sha256_of_that_package;
  if (wantJs) for (const [f, h] of Object.entries(wantJs as Record<string, string>)) if (labJs[f] !== h) problems.push(`LAB の戦闘コード ${f} が、台帳のハッシュ値と違う`);
  same.lab_engine_code_sha256 = labJs;
  const recordedCfg = readJson(path.join(ROOT, 'derived', 'imported', run.run_id, 'config.json'));
  if (contentHash(recordedCfg) !== run.config.content_sha256) problems.push('取り込み済みの設定の中身が、台帳のハッシュ値と違う');
  same.config = { content_sha256: run.config.content_sha256, rules_sha256: rulesHash(recordedCfg), input_file: path.basename(p.configPath), input_file_sha256: sha256(p.configPath) };
  same.seed = run.seed; same.trials = run.trials; same.from_trial = run.from_trial; same.mode = run.mode; same.stage = run.stage;
  if (PLAN_ONLY || problems.length) return { run_id: run.run_id, describe: p.describe, same, problems, planned: true };

  // --- 2. 動かす(original = その LAB のエンジン / common = 共通エンジン+イベントログ)---
  const stage = path.join(WORK, run.run_id, 'out'), files = ['trials.csv', 'chars.csv', 'summary.json', 'config.json', ...(run.source_files_sha256['rosters.csv'] ? ['rosters.csv'] : [])];
  const engines: Record<string, any> = {};
  for (const engine of ['original', 'common'] as const) {
    const out = path.join(stage, engine), started = Date.now();
    const r = engine === 'original'
      ? spawnSync(process.execPath, [p.tool, ...p.argv(out)], { cwd: p.cwd, encoding: 'utf8', maxBuffer: 1 << 28 })
      : spawnSync(process.execPath, ['--import', 'tsx', '--import', 'file:///' + HOOK.replaceAll('\\', '/'), p.tool, ...p.argv(out)], { cwd: BATTLE_PC, encoding: 'utf8', maxBuffer: 1 << 28, env: { ...process.env, GINKA_LAB_JS: path.join(p.lab, 'js'), GINKA_EVENTS_OUT: out } });
    const res: any = { exit: r.status, seconds: Math.round((Date.now() - started) / 100) / 10, files: {} };
    if (r.status !== 0) { problems.push(`${engine}: 実行が失敗した(終了コード ${r.status}): ${(r.stderr || '').slice(0, 300)}`); engines[engine] = res; continue; }
    // --- 3. 原本の記録と比べる ---
    for (const f of files) {
      const want = run.source_files_sha256[f], got = sha256(path.join(out, f));
      let match = got === want, how = 'bytes';
      let detail: any = {};
      if (!match && p.originalDir && ((f === 'trials.csv' && p.mask.trials.length) || (f === 'summary.json' && p.mask.summary.length))) {
        // 実行のたびに変わる項目だけを除いて、原本のファイルそのものと比べる。列・項目の集合と並び、行数、除いた項目以外の全部の値が同じでなければ不一致
        how = 'masked';
        const origFile = path.join(p.originalDir, f);
        if (sha256(origFile) !== want) { match = false; detail.error = '作業用フォルダの原本のファイルが、台帳のハッシュ値と違う'; }
        else if (f === 'summary.json') {
          const A = readJson(path.join(out, f)), B = readJson(origFile), ka = Object.keys(A), kb = Object.keys(B);
          const sameKeys = JSON.stringify(ka) === JSON.stringify(kb), diff = ka.filter((k) => JSON.stringify(A[k]) !== JSON.stringify(B[k]));
          match = sameKeys && diff.every((k) => p.mask.summary.includes(k)) && p.mask.summary.every((k) => k in A && k in B);
          detail = { keys: ka.length, same_keys_and_order: sameKeys, differing_keys: diff, compared_keys: ka.length - p.mask.summary.length };
        } else {
          const A = csv(fs.readFileSync(path.join(out, f), 'utf8')), B = csv(fs.readFileSync(origFile, 'utf8'));
          const sameHead = JSON.stringify(A.head) === JSON.stringify(B.head), keep = A.head.map((h, i) => (p.mask.trials.includes(h) ? -1 : i)).filter((i) => i >= 0);
          let cells = 0, differing = 0;
          if (sameHead && A.rows.length === B.rows.length) for (let n = 0; n < A.rows.length; n++) for (const i of keep) { cells++; if (A.rows[n][i] !== B.rows[n][i]) differing++; }
          match = sameHead && A.rows.length === B.rows.length && differing === 0 && p.mask.trials.every((h) => A.head.includes(h)) && A.rows.every((r) => r.length === A.head.length);
          detail = { columns: A.head.length, same_columns_and_order: sameHead, rows: A.rows.length, original_rows: B.rows.length, compared_columns: keep.length, compared_cells: cells, differing_cells: differing };
        }
      }
      res.files[f] = { sha256: got, original_sha256: want, match, compared: how, ...(how === 'masked' ? { excluded: f === 'summary.json' ? p.mask.summary : p.mask.trials, excluded_reason: p.mask.reason, ...detail } : {}) };
      if (!match) problems.push(`${engine}: ${f} が原本の記録と一致しない`);
    }
    engines[engine] = res;
  }
  if (problems.length) return { run_id: run.run_id, describe: p.describe, same, engines, problems };

  // --- 4. イベントログ: 実行ID・試行ID を付け、つじつまを確かめる ---
  const out = path.join(stage, 'common');
  const trials = csv(fs.readFileSync(path.join(out, 'trials.csv'), 'utf8')), chars = csv(fs.readFileSync(path.join(out, 'chars.csv'), 'utf8'));
  const ti = (k: string) => trials.head.indexOf(k), ci = (k: string) => chars.head.indexOf(k);
  const trialOf = new Map(trials.rows.map((r) => [r[ti('stage')] + '/' + r[ti('seed')], r]));
  if (trialOf.size !== trials.rows.length) problems.push('(話、シード)が重複する戦闘がある。試行ID を一意に付けられない');
  const raw = fs.readFileSync(path.join(out, 'events.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as EventRow);
  const byBattle = new Map<string, EventRow[]>();
  for (const r of raw) { const k = r.stage + '/' + r.seed; if (!byBattle.has(k)) byBattle.set(k, []); byBattle.get(k)!.push(r); }
  const X = readJson(path.join(out, 'config.json')).exp;
  const ev = { battles: byBattle.size, rows: raw.length, by_type: {} as Record<string, number>, exp_by_reason: {} as Record<string, number>, exp_amount_checked: 0, exp_amount_unchecked: 0, level_ups: 0, growth_rows_checked: 0 };
  const tagged: string[] = [], growthRows: string[][] = [];
  for (const t of trials.rows) {
    const key = t[ti('stage')] + '/' + t[ti('seed')], rows = byBattle.get(key), trial = Number(t[ti('trial')]);
    if (!rows) { problems.push(`試行 ${trial} 第${t[ti('stage')]}話のイベントが無い`); continue; }
    for (const e of checkEvents(rows)) problems.push(`試行 ${trial} 第${t[ti('stage')]}話: ${e}`);
    const end = rows.at(-1)!;
    if (end.result !== t[ti('result')] || String(end.turns) !== t[ti('turns')]) problems.push(`試行 ${trial} 第${t[ti('stage')]}話: 結果・ターン数が trials.csv と違う`);
    for (const r of rows) {
      ev.by_type[r.type] = (ev.by_type[r.type] ?? 0) + 1;
      if (r.type === 'level_up') ev.level_ups++;
      if (r.type === 'exp') {
        ev.exp_by_reason[r.reason as string] = (ev.exp_by_reason[r.reason as string] ?? 0) + 1;
        // 理由の妥当性: 撃破なら相手の defeat が直前の戦闘にある / 命中ならダメージを与えた攻撃がある / 回復なら直前に自分の杖の回復がある
        // 直前の戦闘 = この EXP の直前に並んでいる、同じ2人(獲得したキャラクターと相手)のあいだの攻撃と撃破。回復なら、直前の回復の行
        const prev = rows.slice(0, r.seq).reverse();
        const inCombat = (x: EventRow) => (x.type === 'strike' && ((x.unit === r.unit && x.target === r.against) || (x.unit === r.against && x.target === r.unit))) || (x.type === 'defeat' && (x.unit === r.against || x.unit === r.unit));
        const until = prev.findIndex((x) => (r.reason === 'heal' ? x.type !== 'heal' : !inCombat(x)));
        const combat = prev.slice(0, until < 0 ? prev.length : until);
        const ok = r.reason === 'kill' ? combat.some((x) => x.type === 'defeat' && x.unit === r.against && x.by === r.unit)
          : r.reason === 'hit' ? combat.some((x) => x.type === 'strike' && x.unit === r.unit && (x.damage as number) > 0) && !combat.some((x) => x.type === 'defeat' && x.unit === r.against)
          : r.reason === 'miss' ? !combat.some((x) => x.type === 'strike' && x.unit === r.unit && (x.damage as number) > 0)
          : r.reason === 'heal' ? combat.some((x) => x.type === 'heal' && x.unit === r.unit && x.source === 'staff') : false;
        if (!ok) problems.push(`試行 ${trial} 第${t[ti('stage')]}話 seq ${r.seq}: EXP の理由(${r.reason})に合う出来事が直前に無い`);
        const want = expectedExp(X, r);
        if (want === null) ev.exp_amount_unchecked++; else { ev.exp_amount_checked++; if (want !== r.amount) problems.push(`試行 ${trial} 第${t[ti('stage')]}話 seq ${r.seq}: EXP の量 ${r.amount} が、設定の規則での値 ${want} と違う(理由 ${r.reason})`); }
      }
      tagged.push(JSON.stringify({ run_id: run.run_id, trial, ...r }));
    }
    // --- EXP とレベルアップ回数が chars.csv と合うか ---
    const g = growthFromEvents(rows);
    for (const c of chars.rows.filter((x) => x[ci('trial')] === t[ti('trial')] && x[ci('stage')] === t[ti('stage')])) {
      const u = g[c[ci('char')]]; ev.growth_rows_checked++;
      if (!u || u.level_ups !== Number(c[ci('lv_end')]) - Number(c[ci('lv_start')]) || u.exp_gained !== Number(c[ci('exp')])) problems.push(`試行 ${trial} 第${t[ti('stage')]}話 ${c[ci('char')]}: EXP・レベルアップ回数が chars.csv と違う`);
      else growthRows.push([run.run_id, String(trial), t[ti('stage')], t[ti('seed')], t[ti('result')], t[ti('turns')], u.unit, c[ci('lv_start')], c[ci('lv_end')], String(u.level_ups), String(u.first_levelup_turn ?? ''), u.levelup_turns.join(';'), u.levelup_phases.join(';'), String(u.exp_gained), ...['kill', 'hit', 'miss', 'heal'].map((k) => String(u.exp_by_reason[k] ?? 0))]);
    }
  }
  if (byBattle.size !== trials.rows.length) problems.push(`イベントのある戦闘の数(${byBattle.size})が、trials.csv の行数(${trials.rows.length})と違う`);
  if (problems.length) return { run_id: run.run_id, describe: p.describe, same, engines, events: ev, problems };

  // --- 5. 保存(すべて成功した時だけ。既存の保存先は上書きしない)---
  const { commit, dirty } = CODE;
  const regenId = `regen__${run.run_id}__${commit.slice(0, 7)}`, dest = path.join(ROOT, 'derived', 'regenerated', regenId);
  if (fs.existsSync(dest)) return { run_id: run.run_id, describe: p.describe, same, engines, events: ev, problems: [`保存先 ${regenId} がすでにある(上書きしない)`] };
  const tmp = path.join(ROOT, 'derived', 'regenerated', '.staging-' + regenId);
  fs.rmSync(tmp, { recursive: true, force: true }); fs.mkdirSync(tmp, { recursive: true });
  for (const f of files) fs.copyFileSync(path.join(out, f), path.join(tmp, f));
  const eventsText = tagged.join('\n') + '\n';
  if (GZIP) fs.writeFileSync(path.join(tmp, 'events.jsonl.gz'), zlib.gzipSync(eventsText, { level: 9 })); else fs.writeFileSync(path.join(tmp, 'events.jsonl'), eventsText);
  fs.writeFileSync(path.join(tmp, 'unit_growth.csv'), [['run_id', 'trial', 'stage', 'seed', 'result', 'turns', 'char', 'lv_start', 'lv_end', 'level_ups', 'first_levelup_turn', 'levelup_turns', 'levelup_phases', 'exp_gained', 'exp_kill', 'exp_hit', 'exp_miss', 'exp_heal'], ...growthRows].map((r) => r.join(',')).join('\n') + '\n');
  const record = {
    regen_id: regenId, source: 'regenerated', reproduces: run.run_id, comparable: run.comparable, detail: 'events', generated_at: new Date().toISOString(),
    result: 'verified', seconds_total: Math.round((Date.now() - t0) / 1000),
    engine: { name: 'common-engine(battle-pc/src/engine、LAB 互換層経由)', commit, uncommitted_changes_in_engine_or_tools: dirty, code_tree_sha256: CODE.tree, node: process.version },
    events_file: GZIP ? { name: 'events.jsonl.gz', compression: 'gzip', uncompressed_sha256: sha256Text(eventsText), uncompressed_bytes: Buffer.byteLength(eventsText) } : { name: 'events.jsonl', compression: null },
    setup: p.describe, command: { tool: path.relative(p.lab, p.tool).replaceAll('\\', '/'), args: p.argv('<out>').map((a) => (a === p.configPath ? '<config>' : a)) },
    same_conditions: same,
    verification: { original_engine: engines.original, common_engine: engines.common, events: ev, checks: ['出力のファイルが原本の記録と一致(original / common の両方)', 'イベントの行のつじつま(ターン、フェイズ、EXP の獲得前後、レベルアップときっかけ)', '結果・ターン数が trials.csv と一致', 'EXP とレベルアップ回数が chars.csv と一致', 'EXP の理由に合う出来事が直前にある', 'EXP の量が設定の規則どおり'] },
    files: Object.fromEntries(tree(tmp).map((f) => [f, sha256(path.join(tmp, f))])),
  };
  writeJson(path.join(tmp, 'verify.json'), record);
  // 保存先を置く(すでにあれば、ここで失敗する=上書きしない)。置けた後で、台帳に足す
  try { fs.renameSync(tmp, dest); }
  catch (e: any) { fs.rmSync(tmp, { recursive: true, force: true }); return { run_id: run.run_id, describe: p.describe, same, engines, events: ev, problems: [`保存先 ${regenId} へ置けなかった(上書きしない): ${e.code ?? e.message}`] }; }
  updateLedger((cur) => {
    if (cur.runs.some((r: any) => r.regen_id === regenId)) throw new Error(`台帳に ${regenId} がすでにある`);
    cur.runs.push({ regen_id: regenId, reproduces: run.run_id, result: 'verified', comparable: run.comparable, engine_commit: commit, generated_at: record.generated_at, battles: ev.battles, event_rows: ev.rows, level_ups: ev.level_ups });
    cur.generated_at = record.generated_at;
  });
  return { run_id: run.run_id, regen_id: regenId, describe: p.describe, same, engines, events: ev, problems };
}

const results: any[] = [];
try {
  for (const id of runIds) {
    const run = ledger.runs.find((r: any) => r.run_id === id);
    if (!run) { results.push({ run_id: id, problems: ['台帳 runs.json に無い'] }); continue; }
    let res: any;
    try { res = verifyOne(run); } catch (e: any) { res = { run_id: id, problems: ['例外: ' + e.message] }; }
    results.push(res);
    const e = res.engines, sec = e ? `original ${e.original?.seconds ?? '-'}秒 / common ${e.common?.seconds ?? '-'}秒` : '';
    console.log(`${res.problems.length ? '×' : res.planned ? '・' : '○'} ${id}  ${res.planned && !res.problems.length ? '(条件の照合のみ)' : sec}${res.events ? `  イベント ${res.events.rows} 行・レベルアップ ${res.events.level_ups}` : ''}${res.problems.length ? '\n    ' + res.problems.slice(0, 5).join('\n    ') : ''}`);
  }
} finally { fs.rmSync(WORK, { recursive: true, force: true }); }
const bad = results.filter((r) => r.problems.length);
console.log(`\n${results.length} 件のうち、成功 ${results.length - bad.length}・問題あり ${bad.length}`);
if (arg('--report')) writeJson(path.resolve(arg('--report')!), results);
process.exit(bad.length ? 1 : 0);
