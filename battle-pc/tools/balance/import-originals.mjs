/**
 * バランス分析基盤 B-1: 既存の自動プレイ記録の取り込み(開発用。製品のビルドには含まれない)。
 *
 *   node tools/balance/import-originals.mjs [--root C:/Projects/ginka-balance-data] [--verify]
 *
 * すること:
 *   1. 原本(zip・CSV・Fable 原版のソース)を originals/ へコピーし、コピー元とコピー先の SHA-256 を照合する。原本は移動も変更もしない。
 *   2. 試行ごとの記録がある原本(AI-Claude、GPT 版)を、共通形式で derived/imported/<run_id>/ へ取り込む。
 *   3. 平均値だけの記録(Python 版スイープ、出所不明の CSV)を、derived/reference/ へ分けて置く(実測値とは混ぜない)。
 *   4. 実行の台帳 runs.json、欠損の一覧 missing.json、取り込みの報告 IMPORT-REPORT.md を書く。
 *
 * しないこと: 再生成、分析、原本の中のプログラムの実行。
 *
 * 安全のための作り:
 *   - 取り込みは、作業用の一時フォルダ(<root>/.staging-<日時>/)の中で行う。原本の照合・取り込み・検査がすべて成功した時だけ、正式な場所へ反映する。
 *   - 失敗した時は、既存のデータにも、原本のハッシュ管理情報(originals/SOURCES.json、SHA256SUMS.txt)にも触れない。
 *   - 反映の時、それまでのデータは消さずに <root>/.previous/<日時>/ へ移す。originals/ の既存のファイルは上書きしない。
 *
 * --sources FILE: 原本の一覧を JSON ファイルで差し替える(テスト用)。
 * 方針: 記録や同梱の文書に書かれていない情報は、推測で埋めない(null と理由を書く)。
 *
 * --verify: originals/ のファイルが SOURCES.json のハッシュ値のままか、コピー元がまだ同じかを調べる(書き込まない)。
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const opt = { root: 'C:/Projects/ginka-balance-data', verify: args.includes('--verify'), sources: null };
if (args.includes('--root')) opt.root = args[args.indexOf('--root') + 1];
if (args.includes('--sources')) opt.sources = args[args.indexOf('--sources') + 1];
const ROOT = path.resolve(opt.root);
/** 書き込み先。取り込みの間は作業用の一時フォルダを指す(正式な場所 ROOT へは、成功した時だけ反映する) */
let OUT = ROOT;
const LAB_DIR = 'C:/Projects/SRPG試作', DL = 'C:/Users/kazun/Downloads';
const TODAY = new Date().toISOString();

// ---------- 原本の一覧 ----------
/** group は originals/ の下のフォルダ。kind は分類 */
const BUILTIN_SOURCES = [
  { id: 'lab-v0.1.0', group: 'lab', from: `${LAB_DIR}/ginka-slg-lab-v0.1.0.zip`, kind: 'engine-package', about: 'SLG LAB v0.1.0 一式' },
  { id: 'lab-v0.2.0', group: 'lab', from: `${LAB_DIR}/ginka-slg-lab-v0.2.0.zip`, kind: 'engine-package', about: 'SLG LAB v0.2.0 一式' },
  { id: 'lab-v0.2.0-aiB', group: 'lab', from: `${LAB_DIR}/ginka-slg-lab-v0.2.0-aiB.zip`, kind: 'engine-package', about: 'SLG LAB v0.2.0 に AI-A・AI-B、比較ツール、AI_COMPARISON.md を足したもの' },
  { id: 'ai-claude-results', group: 'ai-claude', from: `${LAB_DIR}/ginka-claude-ai-results.zip`, kind: 'trial-records', about: 'AI-Claude の評価一式(AI、設定、正式結果、修正後の参考結果、分析、文書)' },
  { id: 'gpt-ai-experiment', group: 'gpt', from: `${DL}/ginka_gpt_ai_experiment.zip`, kind: 'trial-records', about: 'GPT 版 AI-C・AI-D の実験(AI、実行ツール、設定、結果)' },
  { id: 'gpt-team-ai-EF', group: 'gpt', from: `${DL}/ginka_gpt_team_ai_EF.zip`, kind: 'trial-records', about: 'GPT 班 AI-E・AI-F の実験(AI、実行ツール、テスト、結果)' },
  { id: 'v5-repro-pack', group: 'lab-experiments', from: `${DL}/ginka_v5_repro_pack.zip`, kind: 'trial-records', about: '第3話の設定比較(v5 の検討)。確認6条件は試行ごとの記録あり(各500試行)。探索95条件は設定と集計表だけ' },
  { id: 'lab-v3-source', group: 'lab-variants', from: `${DL}/ginka-slg-lab-v3-source.zip`, kind: 'trial-records', about: '「SLG LAB v3(アプリ v0.2.0)」のソース一式と、第3話の4条件(ZOC・自己回復の有無)×各500試行の記録。戦闘コードは Fable 正式版 v0.2.0 と別の内容' },
  { id: 'python-sweep-repro-pack', group: 'reference', from: `${DL}/ginka_slg_lab_repro_pack.zip`, kind: 'aggregate-only', about: 'Python 移植版でのパラメータスイープ(17条件)と v2 検証。平均値だけ' },
  { id: 'unknown-gpt-campaign-summary', group: 'unknown-origin', from: `${DL}/campaign_summary.csv`, kind: 'aggregate-only', about: '通しの集計(300試行)。GPT によるもの(制作者の説明)。条件は不明' },
  { id: 'unknown-gpt-growth-summary', group: 'unknown-origin', from: `${DL}/growth_summary.csv`, kind: 'aggregate-only', about: '話×キャラクターごとの成長の集計。GPT によるもの(制作者の説明)。条件は不明' },
  { id: 'gemini-request-pack', group: 'gemini', from: `${DL}/ginka_gemini_independent_ai_pack.zip`, kind: 'request-only', about: 'Gemini 向けの依頼パック(依頼文、評価手順、LAB 一式、設定)。結果は入っていない' },
  ...['README.md', 'index.html', 'js/data.js', 'js/core.js', 'js/ui.js', 'tools/sim.js', 'tools/dump_maps.js'].map((f) => (
    { id: 'fable-original/' + f, group: 'fable-original', from: `${LAB_DIR}/${f}`, sub: f, kind: 'engine-source', about: 'Fable 原版(リリウム・サーガ)のソース。実行結果は保存されていない' })),
];

const SOURCES = opt.sources ? JSON.parse(fs.readFileSync(opt.sources, 'utf8')) : BUILTIN_SOURCES;
const has = (...ids) => ids.every((id) => SOURCES.some((s) => s.id === id));

// ---------- 小さな道具 ----------
const sha256 = (file) => createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const sha256Text = (text) => createHash('sha256').update(text).digest('hex');
const canon = (v) => (Array.isArray(v) ? v.map(canon) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon(v[k])])) : v);
/** 設定の中身の識別値(キーの並びに依存しない) */
const contentHash = (obj) => sha256Text(JSON.stringify(canon(obj)));
const writeJson = (file, v) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(v, null, 2) + '\n'); };
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
const rel = (p) => path.relative(ROOT, p).replaceAll('\\', '/');
const errors = [], unresolved = [];
const fail = (msg) => { errors.push(msg); console.error('エラー: ' + msg); };

function readCsv(file) {
  const text = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
  if (text.includes('"')) throw new Error(`${file}: 引用符のある CSV には対応していない`);
  const lines = text.split(/\r?\n/).filter((l) => l.length);
  const head = lines[0].split(',');
  const rows = lines.slice(1).map((l, i) => { const c = l.split(','); if (c.length !== head.length) throw new Error(`${file}: ${i + 2} 行目の列数が見出しと違う`); return c; });
  return { head, rows };
}
/** 参考記録の CSV は中身を解釈しない(引用符を含むものがある)。データの行数だけ数える */
const countCsvRows = (file) => fs.readFileSync(file, 'utf8').split(/\r?\n/).filter((l) => l.length).length - 1;
const writeCsv = (file, head, rows) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, [head.join(','), ...rows.map((r) => r.join(','))].join('\n') + '\n'); };
function listFiles(dir, base = dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? listFiles(path.join(dir, e.name), base) : [path.relative(base, path.join(dir, e.name)).replaceAll('\\', '/')])).sort();
}
function unzip(zip, dest) {
  fs.rmSync(dest, { recursive: true, force: true }); fs.mkdirSync(dest, { recursive: true });
  try { execFileSync('unzip', ['-q', '-o', zip, '-d', dest], { stdio: ['ignore', 'ignore', 'pipe'] }); }
  catch (e) { if (e.status !== 1) throw e; } // 終了コード 1 は警告(パスの区切りが「\」の zip など)。展開はできている
  // 展開したものを取り込みの途中で書き換えないよう、読み取り専用の原本とは別の作業用フォルダ(.work)にだけ置く
}

// ---------- 1. 原本のコピーと照合 ----------
const originalName = (s) => path.join(s.group, s.sub ?? path.basename(s.from));
/** 正式な場所での原本の置き場所 */
const finalOriginal = (s) => path.join(ROOT, 'originals', originalName(s));
/** この実行で新しくコピーした原本の、作業用フォルダでの置き場所 */
const stagedOriginal = (s) => path.join(OUT, 'originals-new', originalName(s));
/** 取り込みが読む原本(新しくコピーしたものは作業用フォルダ、それ以外は正式な場所) */
const originalPath = (s) => (fs.existsSync(stagedOriginal(s)) ? stagedOriginal(s) : finalOriginal(s));
function copyOriginals() {
  const out = [];
  for (const s of SOURCES) {
    const to = finalOriginal(s), rec = { id: s.id, kind: s.kind, about: s.about, source_path: s.from, stored_as: rel(to) };
    if (!fs.existsSync(s.from)) { rec.status = 'source-missing'; fail(`原本が見つからない: ${s.from}`); out.push(rec); continue; }
    const st = fs.statSync(s.from), srcHash = sha256(s.from);
    Object.assign(rec, { bytes: st.size, source_modified: st.mtime.toISOString(), sha256: srcHash });
    if (fs.existsSync(to)) {
      // すでにコピー済み: 照合だけする。違っていても上書きしない
      if (sha256(to) !== srcHash) { rec.status = 'mismatch'; fail(`originals のファイルが、コピー元と違う(上書きしない): ${rel(to)}`); out.push(rec); continue; }
      rec.status = 'verified'; rec.copied_at = fs.statSync(to).mtime.toISOString();
    } else {
      const tmp = stagedOriginal(s);
      fs.mkdirSync(path.dirname(tmp), { recursive: true });
      fs.copyFileSync(s.from, tmp);
      if (sha256(tmp) !== srcHash) { rec.status = 'mismatch'; fail(`コピー後のハッシュ値が違う: ${rel(to)}`); out.push(rec); continue; }
      rec.status = 'verified'; rec.copied_at = TODAY; rec.new = true;
    }
    out.push(rec);
  }
  return out;
}

// ---------- 2. 試行ごとの記録の取り込み ----------
const TRIAL_BASE = ['trial', 'stage', 'seed', 'result', 'turns', 'enemies_defeated', 'enemies_total', 'players', 'players_defeated'];
const TRIAL_EXTRA = ['think_ms', 'evals', 'replans', 'rejected', 'lv_gap_end'];
const CHAR_BASE = ['trial', 'stage', 'result', 'char', 'lv_start', 'lv_end', 'opportunities', 'activeAttacks', 'counterAttacks', 'followUps', 'attackRate', 'dmgDealt', 'dmgTaken', 'kills', 'killShare', 'exp', 'expShare', 'heals', 'healAmount', 'potions', 'moveOnly', 'fullWait', 'defeated'];
const CHAR_EXTRA = ['exp_start', 'exp_end', 'hp_end', 'alive_end'];
/** 取り込みで足す列。イベントログが無い記録では、発生ターンは空(不明)。0 とは区別する */
const CHAR_ADDED = ['level_ups', 'first_levelup_turn', 'levelup_turns'];

function importRun({ pkg, dir, runId, label, ai, engine, docs, notes }) {
  const src = (f) => path.join(dir, f), out = path.join(OUT, 'derived', 'imported', runId);
  const need = ['summary.json', 'config.json', 'trials.csv', 'chars.csv'].filter((f) => !fs.existsSync(src(f)));
  if (need.length) { fail(`${runId}: ${need.join('、')} が無い`); return null; }
  const summary = readJson(src('summary.json')), config = readJson(src('config.json'));
  const trials = readCsv(src('trials.csv')), chars = readCsv(src('chars.csv'));
  for (const [name, t, known] of [['trials.csv', trials, [...TRIAL_BASE, ...TRIAL_EXTRA]], ['chars.csv', chars, [...CHAR_BASE, ...CHAR_EXTRA]]]) {
    const extra = t.head.filter((h) => !known.includes(h)), lack = (name === 'trials.csv' ? TRIAL_BASE : CHAR_BASE).filter((h) => !t.head.includes(h));
    if (extra.length) unresolved.push(`${runId}: ${name} に、共通形式に無い列がある(取り込んでいない): ${extra.join(', ')}`);
    if (lack.length) { fail(`${runId}: ${name} に必要な列が無い: ${lack.join(', ')}`); return null; }
  }
  const pick = (t, cols) => t.rows.map((r) => cols.map((c) => (t.head.includes(c) ? r[t.head.indexOf(c)] : '')));
  const battles = pick(trials, [...TRIAL_BASE, ...TRIAL_EXTRA]).map((r) => [runId, ...r]);
  const li = CHAR_BASE.indexOf('lv_start'), le = CHAR_BASE.indexOf('lv_end');
  const units = pick(chars, [...CHAR_BASE, ...CHAR_EXTRA]).map((r) => [runId, ...r, String(Number(r[le]) - Number(r[li])), '', '']);
  writeCsv(path.join(out, 'battles.csv'), ['run_id', ...TRIAL_BASE, ...TRIAL_EXTRA], battles);
  writeCsv(path.join(out, 'unit_battles.csv'), ['run_id', ...CHAR_BASE, ...CHAR_EXTRA, ...CHAR_ADDED], units);
  const sourceFiles = {};
  for (const f of ['summary.json', 'config.json', 'trials.csv', 'chars.csv', 'rosters.csv']) if (fs.existsSync(src(f))) sourceFiles[f] = sha256(src(f));
  fs.copyFileSync(src('config.json'), path.join(out, 'config.json'));
  fs.copyFileSync(src('summary.json'), path.join(out, 'summary.original.json'));
  let rosterRows = null;
  if (fs.existsSync(src('rosters.csv'))) { const r = readCsv(src('rosters.csv')); rosterRows = r.rows.length; writeCsv(path.join(out, 'rosters.csv'), ['run_id', ...r.head], r.rows.map((x) => [runId, ...x])); }

  // 取り込んだ内容の検査
  const checks = [], ti = (k) => trials.head.indexOf(k), ci = (k) => chars.head.indexOf(k);
  const trialIds = new Set(trials.rows.map((r) => r[ti('trial')]));
  const results = {}; for (const r of trials.rows) results[r[ti('result')]] = (results[r[ti('result')]] ?? 0) + 1;
  const bad = Object.keys(results).filter((k) => !['win', 'lose', 'timeout'].includes(k));
  if (bad.length) checks.push(`result に想定外の値: ${bad.join(', ')}`);
  if (Number.isInteger(summary.trials) && trialIds.size !== summary.trials) checks.push(`試行の数が summary.json(${summary.trials})と違う: ${trialIds.size}`);
  const keys = new Set(trials.rows.map((r) => r[ti('trial')] + '/' + r[ti('stage')]));
  if (keys.size !== trials.rows.length) checks.push('trials.csv に、同じ試行・同じ話の行が重複している');
  const orphan = chars.rows.filter((r) => !keys.has(r[ci('trial')] + '/' + r[ci('stage')])).length;
  if (orphan) checks.push(`chars.csv に、対応する戦闘の行が無い行が ${orphan} 行ある`);
  if (units.some((r) => !(Number(r.at(-3)) >= 0))) checks.push('レベルアップ回数が負または数でない行がある');
  for (const c of checks) fail(`${runId}: ${c}`);

  const run = {
    run_id: runId, source: 'original', comparable: true, detail: 'battles',
    package: pkg.id, package_sha256: pkg.sha256, path_in_package: label,
    engine,
    ruleset: 'lab',
    config: {
      content_sha256: contentHash(config), file_sha256: sourceFiles['config.json'],
      // 設定ファイルの中に書かれている名前(記録のまま)。設定の同一性は content_sha256 で判断する
      stated: { preset: config.preset ?? null, basedOn: config.basedOn ?? null, label: config.label ?? null, title: config.title ?? null },
      config_file_in_summary: summary.configFile ?? null,
    },
    ai: { ...ai, id_in_summary: summary.ai ?? null, name_in_summary: summary.aiName ?? null, options_in_summary: summary.aiOptions ?? null, documents: docs },
    seed: summary.seed ?? null, mode: summary.mode ?? null, stage: summary.stage ?? null, trials: summary.trials ?? null, from_trial: summary.fromTrial ?? null,
    summary_stated: { kind: summary.kind ?? null, appVersion: summary.appVersion ?? null, schema: summary.schema ?? null, preset: summary.preset ?? null, basedOn: summary.basedOn ?? null },
    counts: { battles: battles.length, unit_battles: units.length, rosters: rosterRows, trials: trialIds.size, results },
    source_files_sha256: sourceFiles,
    imported_at: TODAY, checks: checks.length ? checks : 'ok', notes,
  };
  writeJson(path.join(out, 'run.json'), run);
  return run;
}

function hashes(base, files) { const o = {}; for (const f of files) { const p = path.join(base, f); o[f] = fs.existsSync(p) ? sha256(p) : null; } return o; }

function importAll(originals) {
  const work = path.join(OUT, '.work'), runs = [];
  const pkgOf = (id) => { const s = SOURCES.find((x) => x.id === id), o = originals.find((x) => x.id === id); return { id, zip: originalPath(s), sha256: o.sha256 }; };
  const ex = (id) => { const d = path.join(work, id); unzip(pkgOf(id).zip, d); return d; };
  const LAB_JS = ['js/data.js', 'js/config.js', 'js/core.js', 'js/lab.js'];

  // LAB v0.2.0-aiB(GPT 版の説明書が「この zip に展開した上で tools/ を追加」と書いている土台)
  const labB = has('lab-v0.2.0-aiB') ? path.join(ex('lab-v0.2.0-aiB'), 'ginka-slg-lab') : null;
  const labBEngine = labB ? hashes(labB, LAB_JS) : null, labBAi = labB ? hashes(labB, ['tools/ai/ai_a.js', 'tools/ai/ai_b.js']) : {};

  // --- AI-Claude ---
  if (has('ai-claude-results')) {
    const pkg = pkgOf('ai-claude-results'), base = path.join(ex(pkg.id), 'ginka-claude-ai'), lab = path.join(base, 'ginka-slg-lab');
    const engine = { name: 'ginka-slg-lab', version_in_summary: null, code_sha256: hashes(lab, LAB_JS), code_from: `${pkg.id}: ginka-claude-ai/ginka-slg-lab/js/(同梱)` };
    const docs = { status: '同梱', files_sha256: hashes(base, ['00_GEMINI_REQUEST.md', '01_EVALUATION_PROTOCOL.md', 'DESIGN.md', 'README_CLAUDE_AI.md', 'REPORT.md', 'run_eval.sh', 'run_eval_postfix.sh']) };
    for (const [set, aiFiles, note, official] of [
      ['results', ['tools/ai/ai_claude.js', 'tools/sim_claude.js'], '正式な評価結果(同梱の文書による)', true],
      ['results_postfix', ['tools/ai/ai_claude_fix.js', 'tools/sim_claude_fix.js'], '評価の後で不具合を1か所直して測り直した参考値(results_postfix/README.md による)。正式な比較ではない', false],
    ]) {
      const dirs = listFiles(path.join(base, set)).filter((f) => f.endsWith('/trials.csv')).map((f) => path.dirname(f));
      for (const d of dirs) {
        const run = importRun({
          pkg, dir: path.join(base, set, d), runId: `claude__${set}__${d.replaceAll('/', '__')}`, label: `ginka-claude-ai/${set}/${d}`,
          engine: { ...engine }, docs, notes: [note],
          ai: { author: 'Claude', implementation_sha256: hashes(lab, aiFiles), implementation_from: `${pkg.id}(同梱)` },
        });
        if (run && !official) {
          // 修正後の結果は、正式な評価結果と混ぜない。試行ごとの行はあるが、比較の対象から外す
          run.comparable = false; run.role = 'post-evaluation-reference';
          run.comparable_note = '評価用シードの結果を見た後で AI を直して測り直した参考値。正式な評価結果(claude__results__…)と同じ表で比べない';
        } else if (run) run.role = 'official-evaluation';
        if (run) { run.engine.version_in_summary = run.summary_stated.appVersion; runs.push(run); }
      }
    }
  }

  // --- GPT 版(2つ)。LAB 本体と AI-A・AI-B は同梱されていない ---
  const gptEngine = { name: 'ginka-slg-lab', version_in_summary: null, code_sha256: null, code_from: null,
    stated_base: { text: '説明書に「Fable 正式版 ginka-slg-lab-v0.2.0-aiB.zip に展開した上で tools/ を追加」とある。zip に LAB 本体は同梱されていない', package: 'lab-v0.2.0-aiB', code_sha256_of_that_package: labBEngine } };
  const gptDocs = { status: '未入手', note: 'プロンプト・設計メモは共有されていない。同梱されているのは説明書だけ' };
  for (const [id, prefix, simFile, table] of [
    ['gpt-ai-experiment', 'gpt-exp', 'tools/sim_c.js', { A: ['ai_a.js'], B: ['ai_b.js'], C: ['ai_c.js'], D: ['ai_c2.js'] }],
    ['gpt-team-ai-EF', 'gpt-team', 'tools/sim_team.js', { A: ['ai_a.js'], B: ['ai_b.js'], C: ['ai_c.js'], D: ['ai_c2.js'], E: ['ai_team.js'], F: ['ai_team.js'] }],
  ]) {
    if (!has(id)) continue;
    const pkg = pkgOf(id), base = ex(id);
    const readme = listFiles(base).filter((f) => /^README/i.test(f));
    const dirs = listFiles(path.join(base, 'results')).filter((f) => f.endsWith('/trials.csv')).map((f) => path.dirname(f));
    for (const d of dirs) {
      const aiId = readJson(path.join(base, 'results', d, 'summary.json')).ai, files = table[aiId];
      const impl = {}, external = {};
      for (const f of files ?? []) {
        const p = path.join(base, 'tools/ai', f);
        if (fs.existsSync(p)) impl['tools/ai/' + f] = sha256(p);
        else external['tools/ai/' + f] = { in_package: false, note: 'この zip には同梱されていない。実行ツールの AI の対応表は LAB の同名ファイルを読み込む', sha256_in_lab_v020_aiB: labBAi['tools/ai/' + f] ?? null };
      }
      impl[simFile] = sha256(path.join(base, simFile));
      const run = importRun({
        pkg, dir: path.join(base, 'results', d), runId: `${prefix}__${d.replaceAll('/', '__')}`, label: `results/${d}`,
        engine: { ...gptEngine }, docs: { ...gptDocs, readme_sha256: hashes(base, readme) },
        notes: ['AI の呼び名は実験ごとに意味が違う。実装は implementation_sha256 で見分ける', ...(files ? [] : [`AI「${aiId}」に対応するファイルが、実行ツールの対応表から分からない`])],
        ai: { author: 'GPT', implementation_sha256: impl, external_files: external, implementation_from: `${pkg.id}(同梱)`, mapping: `${simFile} の AI の対応表による: ${aiId} → ${(files ?? ['不明']).join(', ')}${aiId === 'F' ? '(育成評価あり {train:true})' : ''}` },
      });
      if (run) { run.engine.version_in_summary = run.summary_stated.appVersion; runs.push(run); }
    }
  }
  // --- 第3話の設定比較(v5 の検討)。LAB 本体は同梱されていない。AI は sim.js に組み込みの簡易AI(説明書による) ---
  const aggregates = [];
  if (has('v5-repro-pack', 'lab-v0.2.0')) {
    const pkg = pkgOf('v5-repro-pack'), base = ex(pkg.id);
    const lab = path.join(ex('lab-v0.2.0'), 'ginka-slg-lab');
    const readmeText = fs.readFileSync(path.join(base, 'README.txt'), 'utf8').trim();
    const engine = { name: 'ginka-slg-lab', version_in_summary: null, code_sha256: null, code_from: null,
      stated_base: { text: 'README.txt に「Engine: Fable ginka-slg-lab-v0.2.0.zip, unmodified js/data.js, config.js, core.js, lab.js and tools/sim.js」とある。zip に LAB 本体は同梱されていない', package: 'lab-v0.2.0', code_sha256_of_that_package: hashes(lab, LAB_JS) } };
    const dirs = listFiles(path.join(base, 'confirm')).filter((f) => f.endsWith('/trials.csv')).map((f) => path.dirname(f));
    for (const d of dirs) {
      const run = importRun({
        pkg, dir: path.join(base, 'confirm', d), runId: `v5-exp__confirm__${d.replaceAll('/', '__')}`, label: `confirm/${d}`,
        engine: { ...engine }, docs: { status: '未入手', note: 'プロンプト・設計メモは共有されていない。同梱されているのは README.txt だけ', readme_sha256: hashes(base, ['README.txt']) },
        notes: ['章別(第3話だけ)の実行。README.txt による実行コマンド: node tools/sim.js --config <json> --stage 3 --n 500 --seed 20261130 --out <dir> --json'],
        ai: { author: null, author_note: '作成者の記録なし', implementation_sha256: {}, implementation_from: null,
          external_files: { 'tools/sim.js': { in_package: false, note: 'README.txt に「unmodified tools/sim.js」とある(LAB v0.2.0 の sim.js に組み込みの簡易AI)。summary.json に ai の項目は無い', sha256_in_lab_v020: hashes(lab, ['tools/sim.js'])['tools/sim.js'] } } },
      });
      if (run) { run.engine.version_in_summary = run.summary_stated.appVersion; runs.push(run); }
    }
    // 探索95条件と確認6条件の集計表。探索ぶんは試行ごとの行が無いので、集計として別に置く(LAB のエンジンでの実測。参考記録とは別扱い)
    const out = path.join(OUT, 'derived', 'imported-aggregates', 'v5-experiment'), keep = listFiles(base).filter((f) => !f.startsWith('confirm/'));
    for (const f of keep) { fs.mkdirSync(path.dirname(path.join(out, 'files', f)), { recursive: true }); fs.copyFileSync(path.join(base, f), path.join(out, 'files', f)); }
    const configs = listFiles(path.join(base, 'exploration'));
    const meta = {
      id: 'aggregate__v5-experiment', source: 'original', comparable: true, detail: 'aggregate',
      comparable_note: 'LAB v0.2.0 のエンジンでの実測(README.txt による)。ただし探索ぶんは集計値だけで、試行ごとの行は無い',
      package: pkg.id, package_sha256: pkg.sha256, engine, readme: readmeText,
      conditions: { stated: 'README.txt による: 探索はシード 483・各150試行、確認はシード 20261130・各500試行。第3話だけ(章別)。通しプレイと人のプレイは試していない' },
      results_table: { file: 'ginka_v5_experiment_results.csv', rows: countCsvRows(path.join(base, 'ginka_v5_experiment_results.csv')) },
      exploration_configs: { count: configs.length, distinct_by_content: new Set(configs.map((f) => contentHash(readJson(path.join(base, 'exploration', f))))).size, note: 'README.txt に「一部の探索用の設定は重複、または実質的に同じ」とある。中身のハッシュ値はラベルも含めて計算しているので、ラベルだけ違う設定は別物として数えている' },
      files: keep, files_sha256: hashes(base, keep), imported_at: TODAY,
    };
    writeJson(path.join(out, 'meta.json'), meta); aggregates.push(meta);
  }
  // --- 「SLG LAB v3」のソース一式(戦闘コードが同梱されている。アプリの版は 0.2.0 と書かれているが、Fable 正式版 v0.2.0 とは別の内容) ---
  if (has('lab-v3-source', 'lab-v0.2.0')) {
    const pkg = pkgOf('lab-v3-source'), base = path.join(ex(pkg.id), 'ginka-slg-lab');
    const official = hashes(path.join(ex('lab-v0.2.0'), 'ginka-slg-lab'), LAB_JS), code = hashes(base, LAB_JS);
    const engine = { name: 'ginka-slg-lab', version_in_summary: null, code_sha256: code, code_from: `${pkg.id}: ginka-slg-lab/js/(同梱)`, author: 'GPT', author_note: '制作者の説明による(2026-11-30)',
      differs_from_official_v020: Object.fromEntries(LAB_JS.map((f) => [f, code[f] !== official[f]])),
      note: 'summary.json の appVersion は 0.2.0 だが、同梱の戦闘コードは Fable 正式版 ginka-slg-lab-v0.2.0.zip と一部が違う(differs_from_official_v020)。版の文字列ではなく code_sha256 で見分けること' };
    const dirs = listFiles(path.join(base, 'results')).filter((f) => f.endsWith('/trials.csv')).map((f) => path.dirname(f));
    for (const d of dirs) {
      const run = importRun({
        pkg, dir: path.join(base, 'results', d), runId: `lab-v3src__${d.replaceAll('/', '__')}`, label: `ginka-slg-lab/results/${d}`,
        engine: { ...engine }, docs: { status: '未入手', note: 'プロンプト・設計メモは共有されていない。同梱の文書は V3_README.md、README.md、docs/', files_sha256: hashes(base, ['V3_README.md', 'README.md', 'docs/NOTES.md', 'docs/TEST_RESULTS.md', 'docs/SIMULATION.md', 'docs/CONFIG.md']) },
        notes: ['章別(第3話だけ、標準ロスター)の実行。V3_README.md による: seed=1、各500試行', '各条件の集計の文章(base.txt など)と tests.txt が、原本の zip の results/v3-stage3/ にある'],
        ai: { author: 'GPT', author_note: '制作者の説明による(2026-11-30)。zip の中に作成者の記録は無い', implementation_sha256: hashes(base, ['tools/sim.js']), implementation_from: `${pkg.id}(同梱)`, external_files: {},
          mapping: 'tools/sim.js に組み込みの自動操作(summary.json に ai の項目は無い)' },
      });
      if (run) {
        // 戦闘コードが Fable 正式版と違う「別エンジンによる実験」。正式版・共通エンジンでの実験とは区別し、同じ表で比べない
        run.comparable = false; run.role = 'different-engine-experiment';
        run.comparable_note = '戦闘コードが Fable 正式版 v0.2.0 と違う別エンジンでの実験(engine.differs_from_official_v020)。正式版や共通エンジンでの実測値と同じ表で比べない。この実験の中の条件どうしは比べられる';
      }
      if (run) { run.engine.version_in_summary = run.summary_stated.appVersion; runs.push(run); }
    }
  }
  for (const r of runs) writeJson(path.join(OUT, 'derived', 'imported', r.run_id, 'run.json'), r);

  // --- 参考記録(平均値だけ。実測値とは混ぜない) ---
  const references = [];
  if (has('python-sweep-repro-pack')) {
    const pkg = pkgOf('python-sweep-repro-pack'), base = ex(pkg.id), out = path.join(OUT, 'derived', 'reference', 'python-sweep');
    const files = listFiles(base).filter((f) => !f.startsWith('html/'));
    for (const f of files) { fs.mkdirSync(path.dirname(path.join(out, 'files', f)), { recursive: true }); fs.copyFileSync(path.join(base, f), path.join(out, 'files', f)); }
    const rows = Object.fromEntries(files.filter((f) => f.endsWith('.csv')).map((f) => [f, countCsvRows(path.join(base, f))]));
    const meta = {
      id: 'reference__python-sweep', source: 'reference', comparable: false, detail: 'aggregate',
      do_not_compare_with: 'LAB・本編の実測値(エンジンと AI の実装が違う)',
      package: pkg.id, package_sha256: pkg.sha256,
      engine: { name: 'Python 移植版(code/slg_engine.py)', stated: 'README_REPRO.md による: data.js / config.js / core.js の Python 移植+ZOC 実装。基にしたのは ginka-slg-lab.html v0.1.0 / schema 1', code_sha256: hashes(base, ['code/slg_engine.py', 'code/sweep_runner.py', 'code/validate_config.py']) },
      ai: { stated: 'README_REPRO.md による: 戦術補強AI(sweep_runner.SmartPlayerSim)', documents: { status: '未入手', note: 'プロンプト・設計メモは共有されていない' } },
      conditions: { stated: 'README_REPRO.md による: 17条件 × 全6話、各20試行(スイープ)。v2 検証は各25試行。シードの式は README に記載', configs_sha256: hashes(base, ['configs/all_17_sweep_configs.json', 'configs/ginka_patch_v2.json']) },
      files, csv_rows: rows, files_sha256: hashes(base, files), imported_at: TODAY,
      not_included: 'html/ginka-slg-lab.html(zip の中にはある)',
    };
    writeJson(path.join(out, 'meta.json'), meta); references.push(meta);
  }
  if (has('unknown-gpt-campaign-summary', 'unknown-gpt-growth-summary')) {
    const out = path.join(OUT, 'derived', 'reference', 'unknown-origin-gpt-campaign-300'), ids = ['unknown-gpt-campaign-summary', 'unknown-gpt-growth-summary'];
    const files = {}, rows = {};
    for (const id of ids) {
      const s = SOURCES.find((x) => x.id === id), from = originalPath(s), name = path.basename(from);
      fs.mkdirSync(path.join(out, 'files'), { recursive: true }); fs.copyFileSync(from, path.join(out, 'files', name));
      files[name] = originals.find((x) => x.id === id).sha256; rows[name] = countCsvRows(from);
    }
    const unknown = '不明';
    const meta = {
      id: 'reference__unknown-origin-gpt-campaign-300', source: 'reference', comparable: false, detail: 'aggregate',
      provenance: { status: '出所不明', stated_by_owner: 'GPT によるもの(制作者の説明、2026-11-30)。生成した条件は不明', received: 'Downloads フォルダにあったファイル(2026-11-30 更新)' },
      do_not_compare_with: 'すべての実測値。どの実験とも同一条件として扱わない',
      engine: unknown, ruleset: unknown, config: unknown, ai: unknown, seed: unknown, tool: unknown,
      observed_in_files: { trials_reached_stage1: 300, note: 'campaign_summary.csv の第1話の到達数。それ以外の条件は、ファイルの中にもファイル名にも書かれていない' },
      files_sha256: files, csv_rows: rows, imported_at: TODAY,
    };
    writeJson(path.join(out, 'meta.json'), meta); references.push(meta);
  }
  fs.rmSync(work, { recursive: true, force: true });
  return { runs, references, aggregates };
}

// ---------- 3. 欠損の一覧 ----------
const MISSING = [
  { id: 'M1', what: 'AI-A・AI-B の16条件×各1,000試行の元データ(trials.csv / chars.csv など)', known: 'docs/AI_COMPARISON.md(lab-v0.2.0-aiB に同梱)に条件・実行コマンド・集計表がある。シード 1', searched: 'C:\\Projects の全フォルダ、Downloads、Documents、Desktop、OneDrive、それらの zip', status: '欠損。この段階では再生成しない' },
  { id: 'M2', what: '詳細な戦闘イベントログ(レビュー用データ)', known: 'LAB のツールは1試行ぶんを書き出せるが、保存されたものが無い', searched: '同上', status: '欠損。この段階では再生成しない' },
  { id: 'M3', what: 'Fable 原版(リリウム・サーガ)の実行結果', known: 'ソースは originals/fable-original にある。LAB に orig_fable プリセットがある', searched: '同上', status: '欠損' },
  { id: 'M4', what: 'パラメータスイープ(Python 版)の試行ごとの行', known: '平均値の CSV と、17条件の設定はある', searched: '再現パックの中', status: '欠損。参考値として保全' },
  { id: 'M5', what: 'campaign_summary.csv / growth_summary.csv の生成条件と元データ', known: 'GPT によるもの(制作者の説明)。300試行の通し', searched: 'ファイルの中、既知の文書の数値との照合', status: '出所不明。独立して保存' },
  { id: 'M6', what: 'Gemini 版の AI と結果', known: '依頼パック(依頼文、評価手順)だけがある', searched: '同上', status: '欠損' },
  { id: 'M7', what: 'GPT 版の AI(C・D・E・F)のプロンプト・設計メモ', known: '同梱されているのは説明書だけ', searched: '2つの zip の中', status: '未入手' },
  { id: 'M8', what: 'GPT 版の実験で使った LAB 本体と AI-A・AI-B のファイルそのもの', known: '説明書に「ginka-slg-lab-v0.2.0-aiB.zip に展開」とある。zip には同梱されていない', searched: '2つの zip の中', status: '記録なし(説明書の記述だけ)。台帳には、その zip のハッシュ値を「説明書による」として載せている' },
  { id: 'M9', what: 'パラメータスイープ(Python 版)の AI のプロンプト・設計メモ', known: 'README_REPRO.md に概要がある', searched: '再現パックの中', status: '未入手' },
];

// ---------- 実行 ----------
if (opt.verify) {
  const saved = readJson(path.join(ROOT, 'originals', 'SOURCES.json'));
  let ok = 0;
  for (const s of saved.files) {
    const p = path.join(ROOT, s.stored_as), now = fs.existsSync(p) ? sha256(p) : null, src = fs.existsSync(s.source_path) ? sha256(s.source_path) : null;
    if (now !== s.sha256) fail(`originals のファイルが変わっている: ${s.stored_as}`); else if (src !== s.sha256) fail(`コピー元が変わっている・無い: ${s.source_path}`); else ok++;
  }
  console.log(`照合: ${ok} / ${saved.files.length} 件が一致`);
  process.exit(errors.length ? 1 : 0);
}

const STAMP = TODAY.replace(/[:.]/g, '-');
/** 取り込んだものが、台帳の件数どおりにそろっているかを、書いたファイルを読み直して確かめる */
function checkStaged(runs) {
  for (const r of runs) {
    const dir = path.join(OUT, 'derived', 'imported', r.run_id);
    for (const [f, n] of [['battles.csv', r.counts.battles], ['unit_battles.csv', r.counts.unit_battles], ['rosters.csv', r.counts.rosters]]) {
      if (n === null) continue;
      const file = path.join(dir, f);
      if (!fs.existsSync(file)) { fail(`${r.run_id}: ${f} が書かれていない`); continue; }
      if (countCsvRows(file) !== n) fail(`${r.run_id}: ${f} の行数が台帳と違う`);
    }
    if (!fs.existsSync(path.join(dir, 'run.json'))) fail(`${r.run_id}: run.json が書かれていない`);
  }
}
/**
 * 作業用フォルダの中身を、正式な場所へ反映する。
 *   - 新しい原本は足すだけ(既存の原本は上書きしない)。
 *   - それまでのデータは消さずに .previous/<日時>/ へ移す。
 *   - 途中で失敗したら、移したものを元へ戻す。
 */
function promote(originals) {
  const prev = path.join(ROOT, '.previous', STAMP), done = [];
  const mv = (from, to) => { fs.mkdirSync(path.dirname(to), { recursive: true }); fs.renameSync(from, to); done.push([from, to]); };
  try {
    for (const o of originals.filter((x) => x.new)) {
      const s = SOURCES.find((x) => x.id === o.id), to = finalOriginal(s);
      if (fs.existsSync(to)) throw new Error(`originals に同じ名前のファイルがすでにある(上書きしない): ${rel(to)}`);
      mv(stagedOriginal(s), to); fs.chmodSync(to, 0o444); // 読み取り専用
    }
    for (const t of ['derived/imported', 'derived/imported-aggregates', 'derived/reference', 'runs.json', 'missing.json', 'originals/SOURCES.json', 'originals/SHA256SUMS.txt']) {
      const cur = path.join(ROOT, t), neu = path.join(OUT, t.startsWith('originals/') ? t.replace('originals/', 'originals-meta/') : t);
      if (!fs.existsSync(neu)) continue; // 今回作らなかったものは、既存のものをそのまま残す
      if (fs.existsSync(cur)) mv(cur, path.join(prev, t));
      mv(neu, cur);
    }
  } catch (e) {
    for (const [from, to] of done.reverse()) { try { fs.renameSync(to, from); } catch { /* 戻せなかったものは .previous か作業用フォルダに残る */ } }
    throw e;
  }
  return fs.existsSync(prev) ? rel(prev) : null;
}

fs.mkdirSync(ROOT, { recursive: true });
OUT = path.join(ROOT, '.staging-' + STAMP);
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
let finished = false;
try {
  // 1. 原本の照合(新しい原本は作業用フォルダへコピー)。問題があれば、何も反映せずに終わる
  const originals = copyOriginals();
  if (errors.length) throw new Error('原本の照合で問題があったので、取り込みを中止した');
  writeJson(path.join(OUT, 'originals-meta', 'SOURCES.json'), { note: '原本の写し。変更しない。sha256 はコピー元とコピー先で一致を確認済み(status: verified)', generated_at: TODAY, files: originals.map(({ new: _n, ...o }) => o) });
  fs.writeFileSync(path.join(OUT, 'originals-meta', 'SHA256SUMS.txt'), originals.map((o) => `${o.sha256}  ${o.stored_as.replace(/^originals\//, '')}`).join('\n') + '\n');

  // 2. 取り込み(作業用フォルダの中へ)
  const { runs, references, aggregates } = importAll(originals);
  const byConfig = {};
  for (const r of runs) (byConfig[r.config.content_sha256] ??= []).push(r.run_id);
  writeJson(path.join(OUT, 'runs.json'), { note: '実行の台帳。source: original=原本の記録の取り込み / regenerated=再生成 / engine=正式ルールでの実行 / reference=平均値だけの参考記録(実測値と比べない)。comparable が false の実行は、正式な比較の表に入れない', generated_at: TODAY, runs, aggregates, references, config_groups: byConfig });
  writeJson(path.join(OUT, 'missing.json'), { note: '欠損・未入手の一覧。B-1 の時点では再生成していない', generated_at: TODAY, items: MISSING });

  // 3. 検査。1つでも問題があれば、何も反映せずに終わる
  checkStaged(runs);
  if (errors.length) throw new Error('取り込みで問題があったので、反映しない');

  // 4. 反映(それまでのデータは .previous へ移す)
  const previous = promote(originals);
  for (const [d, text] of [
    ['derived/regenerated', '再生成データの置き場所(過去の条件を、エンジンで動かし直して作ったもの)。原本の取り込み(imported)とは混ぜない。'],
    ['derived/engine', '正式ルールでの新しい実行の置き場所。'],
    ['analysis', '分析結果の置き場所(集計表、図、報告)。derived からいつでも作り直せるものだけを置く。'],
  ]) { const f = path.join(ROOT, d, 'README.txt'); if (!fs.existsSync(f)) { fs.mkdirSync(path.join(ROOT, d), { recursive: true }); fs.writeFileSync(f, text + '\n'); } }

  // ---------- 報告 ----------
  const sum = (a, f) => a.reduce((n, x) => n + f(x), 0);
  const groupOf = (r) => r.run_id.split('__').slice(0, /^(claude|v5-exp|lab-v3src)/.test(r.run_id) ? 2 : 1).join(' / ');
  const groups = {};
  for (const r of runs) { const g = (groups[groupOf(r)] ??= { runs: 0, trials: 0, battles: 0, units: 0, rosters: 0, win: 0, lose: 0, timeout: 0 }); g.runs++; g.trials += r.counts.trials; g.battles += r.counts.battles; g.units += r.counts.unit_battles; g.rosters += r.counts.rosters ?? 0; for (const k of ['win', 'lose', 'timeout']) g[k] += r.counts.results[k] ?? 0; }
  const cfgNames = Object.entries(byConfig).map(([h, ids]) => { const stated = [...new Set(ids.map((id) => { const r = runs.find((x) => x.run_id === id); return r.config.config_file_in_summary ?? r.config.stated.label ?? r.config.stated.title ?? '(名前の記録なし)'; }))]; return `| \`${h.slice(0, 12)}…\` | ${ids.length} | ${stated.join(' / ')} | ${[...new Set(ids.map((id) => id.split('__')[0]))].join(', ')} |`; });
  const tree = (dir, depth, max) => fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name)).flatMap((e) => { const p = path.join(dir, e.name); if (!e.isDirectory()) return depth <= max ? ['  '.repeat(depth) + e.name] : []; const n = listFiles(p).length; return ['  '.repeat(depth) + e.name + `/  (${n} ファイル)`, ...(depth < max ? tree(p, depth + 1, max) : [])]; });
  const report = `# 取り込みの報告(B-1)
  
  生成: ${TODAY}(\`battle-pc/tools/balance/import-originals.mjs\` が書いたもの。手で編集しない)
  
  ## 1. フォルダの構成
  
  \`\`\`
  ${path.basename(ROOT)}/
  ${tree(ROOT, 1, 2).filter((l) => !/\.(work|staging|previous)/.test(l)).join('\n')}
  \`\`\`
  
  ## 2. 原本(originals/)とハッシュ値の照合
  
  コピー元とコピー先の SHA-256 を照合した結果です。原本は移動も変更もしていません。
  
  | 原本 | 分類 | 大きさ | SHA-256(先頭16桁) | 照合 |
  | --- | --- | --- | --- | --- |
  ${originals.map((o) => `| \`${o.stored_as.replace(/^originals\//, '')}\` | ${o.kind} | ${o.bytes ?? '-'} | \`${(o.sha256 ?? '').slice(0, 16)}\` | ${o.status === 'verified' ? '一致' : o.status} |`).join('\n')}
  
  - ${originals.filter((o) => o.status === 'verified').length} / ${originals.length} 件が一致。
  - コピー元の場所は \`originals/SOURCES.json\`、全桁のハッシュ値は \`originals/SHA256SUMS.txt\` にあります。
  
  ## 3. 取り込んだ記録(derived/imported/)
  
  試行ごとの行がある原本を、共通形式(\`battles.csv\`、\`unit_battles.csv\`、あれば \`rosters.csv\`、\`run.json\`)へ変換したものです。
  
  | 組 | 実行 | 試行 | 戦闘の行 | キャラクター×戦闘の行 | ロスターの行 | 勝利 / 敗北 / 時間切れ |
  | --- | --- | --- | --- | --- | --- | --- |
  ${Object.entries(groups).map(([g, v]) => `| ${g} | ${v.runs} | ${v.trials} | ${v.battles} | ${v.units} | ${v.rosters || '-'} | ${v.win} / ${v.lose} / ${v.timeout} |`).join('\n')}
  | **合計** | **${runs.length}** | **${sum(runs, (r) => r.counts.trials)}** | **${sum(runs, (r) => r.counts.battles)}** | **${sum(runs, (r) => r.counts.unit_battles)}** | **${sum(runs, (r) => r.counts.rosters ?? 0)}** | ${sum(runs, (r) => r.counts.results.win ?? 0)} / ${sum(runs, (r) => r.counts.results.lose ?? 0)} / ${sum(runs, (r) => r.counts.results.timeout ?? 0)} |
  
  - 行数は、原本の \`trials.csv\` / \`chars.csv\` / \`rosters.csv\` の行数と同じです(変換で行を足したり減らしたりしていない)。
  - 勝利・敗北・時間切れのすべての戦闘を取り込んでいます。
  - **比べてよい実行(\`comparable: true\`)は ${runs.filter((r) => r.comparable).length}、比べない実行(\`comparable: false\`)は ${runs.filter((r) => !r.comparable).length}** です。比べないのは、AI-Claude の修正後の参考結果(\`claude__results_postfix__…\`、${runs.filter((r) => r.role === 'post-evaluation-reference').length} 実行)と、別エンジンによる実験(\`lab-v3src__…\`、${runs.filter((r) => r.role === 'different-engine-experiment').length} 実行)です。正式な評価結果と同じ表に入れません。
  - 足した列: \`run_id\`、\`level_ups\`(\`lv_end − lv_start\`)。\`first_levelup_turn\` と \`levelup_turns\` は、イベントログが無いので空(不明)です。
  - 各実行の \`run.json\` に、原本の zip とそのハッシュ値、zip の中の場所、元の4ファイルのハッシュ値、AI の実装ファイルのハッシュ値、設定の中身のハッシュ値、シード、試行数を記録しています。
  
  ### 集計だけの記録(derived/imported-aggregates/)
  
  ${aggregates.map((a) => `- \`${a.id}\`: ${a.conditions.stated}。集計表 ${a.results_table.rows} 行、探索用の設定 ${a.exploration_configs.count} 個。${a.comparable_note}。`).join('\n')}
  
  ### 設定の同一性(中身のハッシュ値ごと)
  
  | 設定の中身のハッシュ値 | 実行 | 記録に書かれている名前 | 使っている組 |
  | --- | --- | --- | --- |
  ${cfgNames.join('\n')}
  
  名前は記録のままです。同じ設定かどうかは、名前ではなく中身のハッシュ値で判断します。
  
  ## 4. 参考記録(derived/reference/)— 実測値と比べない
  
  | 記録 | 出所 | ファイル | 扱い |
  | --- | --- | --- | --- |
  ${references.map((m) => `| \`${m.id}\` | ${m.provenance ? m.provenance.status + '。' + m.provenance.stated_by_owner : m.engine.name + '。' + m.conditions.stated} | CSV ${Object.keys(m.csv_rows).length} 個(計 ${Object.values(m.csv_rows).reduce((a, b) => a + b, 0)} 行) | 平均値だけ。\`comparable: false\`。${m.do_not_compare_with} |`).join('\n')}
  
  ## 5. データの分類
  
  | 分類 | 場所 | 中身 | B-1 の時点 |
  | --- | --- | --- | --- |
  | 原本 | \`originals/\` | 受け取ったファイルの写し(読み取り専用) | ${originals.length} ファイル |
  | 取り込みデータ | \`derived/imported/\` | 原本の試行ごとの記録を共通形式にしたもの | ${runs.length} 実行 |
  | 取り込みデータ(集計だけ) | \`derived/imported-aggregates/\` | LAB のエンジンでの実測だが、試行ごとの行が無いもの | ${aggregates.length} 件 |
  | 再生成データ | \`derived/regenerated/\` | 過去の条件をエンジンで動かし直したもの | 空 |
  | 正式ルールの実行 | \`derived/engine/\` | 本編の戦闘API での実行 | 空 |
  | 参考データ | \`derived/reference/\` | 平均値だけの記録、出所不明の記録 | ${references.length} 件 |
  | 分析結果 | \`analysis/\` | 集計表、図 | 空 |
  
  ## 6. 欠損・未入手(missing.json)
  
  | # | 内容 | 分かっていること | 状態 |
  | --- | --- | --- | --- |
  ${MISSING.map((m) => `| ${m.id} | ${m.what} | ${m.known} | ${m.status} |`).join('\n')}
  
  ## 7. 取り込み時のエラーと未解決事項
  
  - エラー: ${errors.length ? errors.map((e) => '\n  - ' + e).join('') : 'なし'}
  - 共通形式に入れなかった列: ${unresolved.length ? unresolved.map((e) => '\n  - ' + e).join('') : 'なし'}
  `;
  fs.writeFileSync(path.join(ROOT, 'IMPORT-REPORT.md'), report);
  fs.writeFileSync(path.join(ROOT, 'README.md'), `# 銀花戦記 バランス分析用データ
  
  本編のリポジトリの外に置く、分析用のデータです。製品のビルドにも、リポジトリの履歴にも入れません。
  
  | 場所 | 中身 | 決まり |
  | --- | --- | --- |
  | \`originals/\` | 受け取った原本の写し | **変更しない**(読み取り専用)。\`SHA256SUMS.txt\` で照合できる。コピー元は \`SOURCES.json\` |
  | \`derived/imported/\` | 原本の試行ごとの記録を、共通形式にしたもの | 取り込みツールが原本から作る。手で編集しない |
  | \`derived/imported-aggregates/\` | LAB のエンジンでの実測だが、集計値だけのもの | 試行ごとの行が無いので、再集計はできない |
  | \`derived/regenerated/\` | 過去の条件を、エンジンで動かし直して作ったもの | 原本の取り込みとは混ぜない |
  | \`derived/engine/\` | 正式ルール(本編の戦闘API)での実行 | |
  | \`derived/reference/\` | 平均値だけの記録、出所不明の記録 | **実測値と比べない**(\`comparable: false\`) |
  | \`analysis/\` | 分析結果 | \`derived/\` から作り直せるものだけ |
  | \`runs.json\` | 実行の台帳 | エンジン・ルール・設定・AI・シードを、ハッシュ値と記録のままの名前で持つ。分からない項目は null か「不明」 |
  | \`missing.json\` | 欠損・未入手の一覧 | |
  | \`IMPORT-REPORT.md\` | 取り込みの報告 | 取り込みツールが書く |
  
  作り直し・照合(本編リポジトリの \`battle-pc/\` で):
  
  \`\`\`
  node tools/balance/import-originals.mjs            取り込み(originals は上書きしない。derived/imported と derived/reference は作り直す)
  node tools/balance/import-originals.mjs --verify   originals とコピー元のハッシュ値を照合する(書き込まない)
  \`\`\`
  `);
  console.log(`原本 ${originals.length} 件(照合一致 ${originals.filter((o) => o.status === 'verified').length})/ 取り込み ${runs.length} 実行・戦闘 ${sum(runs, (r) => r.counts.battles)} 行・キャラクター×戦闘 ${sum(runs, (r) => r.counts.unit_battles)} 行 / 参考 ${references.length} 件 / エラー ${errors.length} / 未解決 ${unresolved.length}`);
  if (previous) console.log(`それまでのデータは ${previous} へ移しました(消していません)`);
  finished = true;
} catch (e) {
  console.error('中止: ' + e.message);
  console.error('既存のデータと、原本のハッシュ管理情報は変更していません');
} finally {
  fs.rmSync(OUT, { recursive: true, force: true }); // 作業用フォルダだけを片付ける
}
process.exit(finished ? 0 : 1);
