/**
 * バランス分析用データの取り込みツール(tools/balance/import-originals.mjs)の検査。
 * 小さな見本の zip を一時フォルダに作り、ツールを実際に動かして確かめる(本物のデータフォルダには触れない)。
 *
 *  - AI-Claude の「評価後に修正して測り直した結果」(results_postfix)は、正式な比較の対象にしない(comparable: false)
 *  - 取り込みが失敗した時、既存のデータと原本のハッシュ管理情報が変わらない。作業用フォルダも残らない
 *  - 成功した時、それまでのデータは消さずに .previous へ移す。originals の既存のファイルは上書きしない
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { makeZip } from './zip-fixture.ts';

const TOOL = path.resolve('tools/balance/import-originals.mjs');

const TRIALS = 'trial,stage,seed,result,turns,enemies_defeated,enemies_total,players,players_defeated\n0,1,11,win,9,5,5,2,0\n1,1,12,lose,7,3,5,2,2\n';
const CHARS = 'trial,stage,result,char,lv_start,lv_end,opportunities,activeAttacks,counterAttacks,followUps,attackRate,dmgDealt,dmgTaken,kills,killShare,exp,expShare,heals,healAmount,potions,moveOnly,fullWait,defeated\n'
  + '0,1,win,lilia,1,3,9,5,2,1,55,60,10,3,60,210,55,0,0,1,2,1,0\n0,1,win,mina,1,2,9,4,1,0,44,40,5,2,40,170,45,0,0,0,3,2,0\n1,1,lose,lilia,1,1,7,3,1,0,42,20,24,1,33,60,50,0,0,1,2,1,1\n1,1,lose,mina,1,2,7,3,0,0,42,22,19,2,66,60,50,0,0,0,2,2,1\n';
const runFiles = (dir: string, ai: string, trials = TRIALS): Record<string, string> => ({
  [`${dir}/summary.json`]: JSON.stringify({ kind: 'ginka-slg-lab-sim', ai, appVersion: '0.2.0', schema: 1, preset: 'custom', basedOn: 'ginka_patch_v2', configFile: 'ginka_patch_v3_fable_020.json', mode: 'campaign', stage: null, trials: 2, fromTrial: 0, seed: 7 }),
  [`${dir}/config.json`]: JSON.stringify({ schema: 1, preset: 'custom', label: '見本の設定', rules: { fionaZoc: true } }),
  [`${dir}/trials.csv`]: trials, [`${dir}/chars.csv`]: CHARS,
});
const claudeZip = (file: string, marker = '') => makeZip(file, {
  ...Object.fromEntries(['data', 'config', 'core', 'lab'].map((f) => [`ginka-claude-ai/ginka-slg-lab/js/${f}.js`, `// ${f}${marker}\n`])),
  'ginka-claude-ai/ginka-slg-lab/tools/ai/ai_claude.js': '// 凍結版\n', 'ginka-claude-ai/ginka-slg-lab/tools/ai/ai_claude_fix.js': '// 修正版\n',
  'ginka-claude-ai/ginka-slg-lab/tools/sim_claude.js': '// sim\n', 'ginka-claude-ai/ginka-slg-lab/tools/sim_claude_fix.js': '// sim fix\n',
  'ginka-claude-ai/DESIGN.md': '# 設計\n',
  ...runFiles('ginka-claude-ai/results/v3_seed7', 'claude'),
  ...runFiles('ginka-claude-ai/results_postfix/v3_seed7', 'claude-fix'),
});
const gptZip = (file: string, trials: string) => makeZip(file, {
  'README_TEAM.md': '# 見本\n', 'tools/sim_team.js': '// sim team\n', 'tools/ai/ai_team.js': '// team\n',
  ...runFiles('results/v3_E', 'E', trials),
});

function setup() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'balance-import-')), root = path.join(tmp, 'data'), src = path.join(tmp, 'src');
  fs.mkdirSync(src);
  const claude = path.join(src, 'claude.zip'), gpt = path.join(src, 'gpt.zip'), list = path.join(tmp, 'sources.json');
  claudeZip(claude);
  const sources = (withGpt: boolean) => fs.writeFileSync(list, JSON.stringify([
    { id: 'ai-claude-results', group: 'ai-claude', from: claude, kind: 'trial-records', about: '見本' },
    ...(withGpt ? [{ id: 'gpt-team-ai-EF', group: 'gpt', from: gpt, kind: 'trial-records', about: '見本' }] : []),
  ]));
  sources(false);
  const run = (...extra: string[]) => spawnSync(process.execPath, [TOOL, '--root', root, '--sources', list, ...extra], { encoding: 'utf8' });
  return { tmp, root, claude, gpt, sources, run };
}
const walk = (dir: string, base = dir): string[] => (fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name), base) : [path.relative(base, path.join(dir, e.name)).replaceAll('\\', '/')])).sort() : []);
/** フォルダの中の全ファイルの、名前と中身のハッシュ値 */
const snapshot = (root: string) => Object.fromEntries(walk(root).map((f) => [f, createHash('sha256').update(fs.readFileSync(path.join(root, f))).digest('hex')]));
const ledger = (root: string) => JSON.parse(fs.readFileSync(path.join(root, 'runs.json'), 'utf8'));
const hasUnzip = spawnSync('unzip', ['-v'], { encoding: 'utf8' }).status === 0;

test('取り込み: AI-Claude の修正後の結果(results_postfix)は、正式な比較の対象にしない', { skip: !hasUnzip && 'unzip が無い環境' }, () => {
  const t = setup();
  try {
    const r = t.run();
    assert.equal(r.status, 0, r.stderr);
    const runs = ledger(t.root).runs as { run_id: string; comparable: boolean; role: string; comparable_note?: string; source: string; counts: { battles: number; unit_battles: number; results: Record<string, number> }; ai: { implementation_sha256: Record<string, string> } }[];
    assert.deepEqual(runs.map((x) => x.run_id).sort(), ['claude__results__v3_seed7', 'claude__results_postfix__v3_seed7']);
    const official = runs.find((x) => x.run_id === 'claude__results__v3_seed7')!, postfix = runs.find((x) => x.run_id === 'claude__results_postfix__v3_seed7')!;
    assert.deepEqual([official.comparable, official.role], [true, 'official-evaluation']);
    assert.deepEqual([postfix.comparable, postfix.role], [false, 'post-evaluation-reference'], '修正後の結果は comparable: false');
    assert.match(postfix.comparable_note!, /正式な評価結果.*同じ表で比べない/);
    assert.notDeepEqual(official.ai.implementation_sha256, postfix.ai.implementation_sha256, 'AI の実装のハッシュ値が違う');
    // 各実行のフォルダの run.json にも同じ値が書かれている
    const perRun = (id: string) => JSON.parse(fs.readFileSync(path.join(t.root, 'derived/imported', id, 'run.json'), 'utf8'));
    assert.equal(perRun('claude__results_postfix__v3_seed7').comparable, false);
    assert.equal(perRun('claude__results__v3_seed7').comparable, true);
    // 勝利も敗北も取り込む。行は増やさず、減らさない
    assert.deepEqual([official.counts.battles, official.counts.unit_battles, official.counts.results], [2, 4, { win: 1, lose: 1 }]);
    const units = fs.readFileSync(path.join(t.root, 'derived/imported/claude__results__v3_seed7/unit_battles.csv'), 'utf8').trim().split('\n');
    assert.match(units[0], /,level_ups,first_levelup_turn,levelup_turns$/);
    assert.match(units[1], /,2,,$/, 'レベルアップ回数は lv_end − lv_start。発生ターンは不明なので空');
    assert.match(fs.readFileSync(path.join(t.root, 'IMPORT-REPORT.md'), 'utf8'), /比べてよい実行.*は 1、比べない実行.*は 1/);
  } finally { fs.rmSync(t.tmp, { recursive: true, force: true }); }
});

test('取り込みの安全性: 失敗した時は、既存のデータも原本のハッシュ管理情報も変わらない。成功した時は、それまでのデータを消さずに移す', { skip: !hasUnzip && 'unzip が無い環境' }, () => {
  const t = setup();
  try {
    assert.equal(t.run().status, 0);
    const before = snapshot(t.root);
    assert.ok(before['originals/SOURCES.json'] && before['originals/SHA256SUMS.txt'] && before['runs.json'] && before['derived/imported/claude__results__v3_seed7/battles.csv']);
    assert.ok(!Object.keys(before).some((f) => f.startsWith('.staging')), '作業用フォルダは残らない');
    const staging = () => fs.readdirSync(t.root).filter((f) => f.startsWith('.staging'));

    // (1) コピー元が、保全した原本と違う内容になった → 中止。何も変わらない(SOURCES.json も書き換えない)
    claudeZip(t.claude, ' 改変');
    let r = t.run();
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /コピー元と違う\(上書きしない\)/);
    assert.match(r.stderr, /既存のデータと、原本のハッシュ管理情報は変更していません/);
    assert.deepEqual(snapshot(t.root), before, '原本の照合に失敗: 何も変わらない');
    assert.deepEqual(staging(), []);
    assert.notEqual(t.run('--verify').status, 0, '--verify でも検出する');
    claudeZip(t.claude); // 元に戻す
    assert.equal(t.run('--verify').status, 0);

    // (2) 新しく足した原本の記録が壊れている(必要な列が無い)→ 中止。何も変わらない。新しい原本も originals へ入らない
    gptZip(t.gpt, 'trial,stage,result,turns\n0,1,win,9\n');
    t.sources(true);
    r = t.run();
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /trials\.csv に必要な列が無い/);
    assert.deepEqual(snapshot(t.root), before, '取り込みに失敗: 何も変わらない');
    assert.equal(fs.existsSync(path.join(t.root, 'originals/gpt')), false, '失敗した回の原本は originals へ入らない');
    assert.deepEqual(staging(), []);

    // (3) 記録を直して成功 → 反映される。それまでのデータは .previous に残る。既存の原本は上書きされない
    gptZip(t.gpt, TRIALS);
    r = t.run();
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /それまでのデータは \.previous\/.* へ移しました\(消していません\)/);
    const after = snapshot(t.root);
    assert.equal(after['originals/ai-claude/claude.zip'], before['originals/ai-claude/claude.zip'], '既存の原本はそのまま');
    assert.ok(after['originals/gpt/gpt.zip'] && after['derived/imported/gpt-team__v3_E/battles.csv']);
    assert.deepEqual(ledger(t.root).runs.map((x: { run_id: string }) => x.run_id).sort(), ['claude__results__v3_seed7', 'claude__results_postfix__v3_seed7', 'gpt-team__v3_E']);
    const prev = fs.readdirSync(path.join(t.root, '.previous'));
    assert.equal(prev.length, 1);
    const kept = snapshot(path.join(t.root, '.previous', prev[0]));
    for (const f of ['runs.json', 'missing.json', 'originals/SOURCES.json', 'originals/SHA256SUMS.txt', 'derived/imported/claude__results__v3_seed7/battles.csv', 'derived/imported/claude__results_postfix__v3_seed7/run.json']) {
      assert.equal(kept[f], before[f], `それまでの ${f} が、同じ中身で .previous に残っている`);
    }
    assert.deepEqual(staging(), []);
    assert.equal(t.run('--verify').status, 0);
    // 原本は読み取り専用
    assert.equal(fs.statSync(path.join(t.root, 'originals/gpt/gpt.zip')).mode & 0o222, 0);
  } finally {
    for (const f of walk(path.join(t.root, 'originals'))) fs.chmodSync(path.join(t.root, 'originals', f), 0o666);
    fs.rmSync(t.tmp, { recursive: true, force: true });
  }
});

test('取り込み: 戦闘コードが正式版と違う「別エンジンによる実験」は、ほかの実験と区別する(comparable: false)', { skip: !hasUnzip && 'unzip が無い環境' }, () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'balance-import-v3-')), root = path.join(tmp, 'data'), list = path.join(tmp, 'sources.json');
  try {
    const js = (core: string, config: string) => ({ 'ginka-slg-lab/js/data.js': '// data\n', 'ginka-slg-lab/js/lab.js': '// lab\n', 'ginka-slg-lab/js/core.js': core, 'ginka-slg-lab/js/config.js': config });
    makeZip(path.join(tmp, 'lab.zip'), { ...js('// 正式版の core\n', '// 正式版の config\n'), 'ginka-slg-lab/tools/sim.js': '// sim\n' });
    makeZip(path.join(tmp, 'v3.zip'), { ...js('// 別の core\n', '// 別の config\n'), 'ginka-slg-lab/tools/sim.js': '// sim v3\n', 'ginka-slg-lab/V3_README.md': '# v3\n', ...runFiles('ginka-slg-lab/results/v3-stage3/zoc', 'x') });
    fs.writeFileSync(list, JSON.stringify([
      { id: 'lab-v0.2.0', group: 'lab', from: path.join(tmp, 'lab.zip'), kind: 'engine-package', about: '見本' },
      { id: 'lab-v3-source', group: 'lab-variants', from: path.join(tmp, 'v3.zip'), kind: 'trial-records', about: '見本' },
    ]));
    const r = spawnSync(process.execPath, [TOOL, '--root', root, '--sources', list], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    const [run] = ledger(root).runs;
    assert.deepEqual([run.run_id, run.comparable, run.role], ['lab-v3src__v3-stage3__zoc', false, 'different-engine-experiment']);
    assert.match(run.comparable_note, /別エンジン/);
    assert.deepEqual(run.engine.differs_from_official_v020, { 'js/data.js': false, 'js/config.js': true, 'js/core.js': true, 'js/lab.js': false }, '正式版と違うファイルが記録される');
    assert.ok(run.engine.code_sha256['js/core.js'], '同梱の戦闘コードのハッシュ値を持つ');
    assert.match(fs.readFileSync(path.join(root, 'IMPORT-REPORT.md'), 'utf8'), /別エンジンによる実験.*1 実行/);
  } finally {
    for (const f of walk(path.join(root, 'originals'))) fs.chmodSync(path.join(root, 'originals', f), 0o666);
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
