/**
 * 再実行と照合のツール(tools/balance/rerun-verify.ts)の検査。
 * 一時フォルダに小さなデータフォルダ(原本の zip、取り込み済みの実行、台帳)を作り、ツールを実際に動かす。本物のデータフォルダには触れない。
 *
 *  - 照合に成功した実行だけが、再生成データとして保存され、台帳に登録される
 *  - 原本の記録と一致しない時は、保存も登録もされない
 *  - 既存の再生成データを上書きしない
 *  - 同時に動かしても、台帳への登録が漏れない・上書きされない
 *  - 台帳と保存データのつじつまが合う(合わなくなった時は、検査で見つかる)
 */
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import zlib from 'node:zlib';
import { makeZip } from './zip-fixture.ts';

const TOOL = path.resolve('tools/balance/rerun-verify.ts'), REF = path.resolve('tools/lab/reference/lab-v0.2.0');
const sha = (b: Buffer | string) => createHash('sha256').update(b).digest('hex');
const shaFile = (f: string) => sha(fs.readFileSync(f));
const canon = (v: unknown): unknown => (Array.isArray(v) ? v.map(canon) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v as object).sort().map((k) => [k, canon((v as Record<string, unknown>)[k])])) : v);
const walk = (dir: string, base = dir): string[] => (fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name), base) : [path.relative(base, path.join(dir, e.name)).replaceAll('\\', '/')])).sort() : []);
const snapshot = (dir: string) => Object.fromEntries(walk(dir).map((f) => [f, shaFile(path.join(dir, f))]));
const hasUnzip = spawnSync('unzip', ['-v'], { encoding: 'utf8' }).status === 0;
const LAB_FILES = ['js/data.js', 'js/config.js', 'js/core.js', 'js/lab.js', 'tools/sim.js'];

/** 見本のデータフォルダ。「原本の記録」は、LAB の写しの sim.js(LAB のエンジンそのまま)を実際に動かして作る */
function setup() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'balance-rerun-')), root = path.join(tmp, 'data');
  const zip = path.join(root, 'originals/lab/lab.zip');
  fs.mkdirSync(path.dirname(zip), { recursive: true });
  makeZip(zip, Object.fromEntries(LAB_FILES.map((f) => ['ginka-slg-lab/' + f, fs.readFileSync(path.join(REF, f))])));
  fs.writeFileSync(path.join(root, 'originals/SOURCES.json'), JSON.stringify({ files: [{ id: 'lab-v0.2.0', stored_as: 'originals/lab/lab.zip', sha256: shaFile(zip) }] }));
  const sim = (cfg: string, seed: number, out: string) => { const r = spawnSync(process.execPath, [path.join(REF, 'tools/sim.js'), '--config', cfg, '--stage', '3', '--n', '2', '--seed', String(seed), '--out', out], { encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); };
  sim(path.join(REF, 'configs/ginka_patch_v3_fable_020.json'), 1, path.join(tmp, 'c')); // 検証・補完後の設定を得る
  const runs = [];
  for (const [id, seed] of [['t__a', 5], ['t__b', 6], ['t__c', 7], ['t__bad', 8]] as const) {
    const imported = path.join(root, 'derived/imported', id), orig = path.join(tmp, 'orig', id);
    fs.mkdirSync(imported, { recursive: true });
    fs.copyFileSync(path.join(tmp, 'c/config.json'), path.join(imported, 'config.json'));
    sim(path.join(imported, 'config.json'), seed, orig);
    const files = Object.fromEntries(['trials.csv', 'chars.csv', 'summary.json', 'config.json'].map((f) => [f, shaFile(path.join(orig, f))]));
    if (id === 't__bad') files['chars.csv'] = sha('原本の記録が違う場合'); // 原本と一致しない実行
    runs.push({
      run_id: id, package: 'v5-repro-pack', comparable: true, mode: 'chapter', stage: 3, seed, trials: 2, from_trial: null,
      ai: { id_in_summary: null, implementation_sha256: {}, external_files: { 'tools/sim.js': { sha256_in_lab_v020: shaFile(path.join(REF, 'tools/sim.js')) } } },
      engine: { code_sha256: null, stated_base: { code_sha256_of_that_package: Object.fromEntries(LAB_FILES.slice(0, 4).map((f) => [f, shaFile(path.join(REF, f))])) } },
      config: { content_sha256: sha(JSON.stringify(canon(JSON.parse(fs.readFileSync(path.join(imported, 'config.json'), 'utf8'))))) },
      source_files_sha256: files,
    });
  }
  fs.writeFileSync(path.join(root, 'runs.json'), JSON.stringify({ runs }));
  const argv = (...a: string[]) => ['--import', 'tsx', TOOL, '--root', root, ...a];
  const run = (...a: string[]) => spawnSync(process.execPath, argv(...a), { encoding: 'utf8' });
  const runAsync = (...a: string[]) => new Promise<number>((resolve) => spawn(process.execPath, argv(...a), { stdio: 'ignore' }).on('exit', (c) => resolve(c ?? -1)));
  const ledger = () => (fs.existsSync(path.join(root, 'regenerated.json')) ? JSON.parse(fs.readFileSync(path.join(root, 'regenerated.json'), 'utf8')).runs as { regen_id: string; reproduces: string; result: string; battles: number; event_rows: number }[] : []);
  const regenDirs = () => (fs.existsSync(path.join(root, 'derived/regenerated')) ? fs.readdirSync(path.join(root, 'derived/regenerated')).sort() : []);
  return { tmp, root, run, runAsync, ledger, regenDirs };
}

test('再実行と照合: 成功した実行だけが保存・登録される。一致しない時は登録されない。既存の再生成データは上書きしない', { skip: !hasUnzip && 'unzip が無い環境' }, async () => {
  const t = setup();
  try {
    const protectedBefore = snapshot(path.join(t.root, 'originals')), importedBefore = snapshot(path.join(t.root, 'derived/imported'));

    // 条件の照合だけ(--plan): 何も保存しない
    assert.equal(t.run('--plan', '--runs', 't__a').status, 0);
    assert.deepEqual([t.ledger(), t.regenDirs()], [[], []]);

    // (1) 成功: 保存され、台帳に登録される。台帳と保存データのつじつまが合う
    let r = t.run('--runs', 't__a');
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.equal(t.ledger().length, 1);
    const entry = t.ledger()[0], dir = path.join(t.root, 'derived/regenerated', entry.regen_id);
    assert.deepEqual([entry.reproduces, entry.result, entry.battles], ['t__a', 'verified', 2]);
    assert.deepEqual(t.regenDirs(), [entry.regen_id]);
    const verify = JSON.parse(fs.readFileSync(path.join(dir, 'verify.json'), 'utf8'));
    assert.deepEqual([verify.regen_id, verify.reproduces, verify.result, verify.source], [entry.regen_id, 't__a', 'verified', 'regenerated']);
    for (const engine of ['original_engine', 'common_engine']) for (const f of ['trials.csv', 'chars.csv', 'summary.json', 'config.json']) assert.deepEqual([verify.verification[engine].files[f].match, verify.verification[engine].files[f].compared], [true, 'bytes'], `${engine} ${f}`);
    for (const [f, h] of Object.entries(verify.files as Record<string, string>)) assert.equal(shaFile(path.join(dir, f)), h, f + ': 記録したハッシュ値と保存したファイルが同じ');
    // イベントログの各行に、実行ID と試行ID が付いている。試行は trials.csv と対応する
    const events = fs.readFileSync(path.join(dir, 'events.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    assert.equal(events.length, entry.event_rows);
    assert.ok(events.every((e) => e.run_id === 't__a' && Number.isInteger(e.trial)));
    const trials = fs.readFileSync(path.join(dir, 'trials.csv'), 'utf8').trim().split('\n').slice(1).map((l) => l.split(','));
    assert.deepEqual([...new Set(events.map((e) => `${e.trial}/${e.stage}/${e.seed}`))].sort(), trials.map((x) => `${x[0]}/${x[1]}/${x[2]}`).sort());
    assert.ok(verify.verification.events.exp_amount_checked > 0 && verify.verification.events.exp_amount_unchecked === 0);
    assert.equal(t.run('--check-ledger').status, 0);

    // (2) 同じ実行をもう一度: 上書きしない。保存データも台帳も変わらない
    const saved = snapshot(dir), ledgerText = fs.readFileSync(path.join(t.root, 'regenerated.json'), 'utf8');
    r = t.run('--runs', 't__a');
    assert.notEqual(r.status, 0);
    assert.match(r.stdout, /すでにある\(上書きしない\)/);
    assert.deepEqual(snapshot(dir), saved, '既存の再生成データは1バイトも変わらない');
    assert.equal(fs.readFileSync(path.join(t.root, 'regenerated.json'), 'utf8'), ledgerText, '台帳も変わらない');
    assert.deepEqual(t.regenDirs(), [entry.regen_id]);

    // (3) 原本の記録と一致しない実行: 保存も登録もされない。作業用フォルダも残らない
    r = t.run('--runs', 't__bad');
    assert.notEqual(r.status, 0);
    assert.match(r.stdout, /chars\.csv が原本の記録と一致しない/);
    assert.equal(fs.readFileSync(path.join(t.root, 'regenerated.json'), 'utf8'), ledgerText, '台帳に登録されない');
    assert.deepEqual(t.regenDirs(), [entry.regen_id], '正式なデータとして保存されない');
    assert.deepEqual(fs.readdirSync(t.root).filter((f) => f.startsWith('.work') || f.endsWith('.lock') || f.endsWith('.tmp')), []);
    assert.equal(t.run('--check-ledger').status, 0);

    // (4) 2つを同時に動かす(片方は gzip): どちらも登録される。前の登録も残る
    const codes = await Promise.all([t.runAsync('--runs', 't__b'), t.runAsync('--runs', 't__c', '--gzip')]);
    assert.deepEqual(codes, [0, 0]);
    assert.deepEqual(t.ledger().map((x) => x.reproduces).sort(), ['t__a', 't__b', 't__c'], '同時に動かしても、登録が漏れない・上書きされない');
    assert.equal(t.regenDirs().length, 3);
    const c = t.ledger().find((x) => x.reproduces === 't__c')!, cDir = path.join(t.root, 'derived/regenerated', c.regen_id);
    const cVerify = JSON.parse(fs.readFileSync(path.join(cDir, 'verify.json'), 'utf8'));
    const unzipped = zlib.gunzipSync(fs.readFileSync(path.join(cDir, 'events.jsonl.gz'))).toString('utf8');
    assert.deepEqual([fs.existsSync(path.join(cDir, 'events.jsonl')), cVerify.events_file.compression, sha(unzipped), unzipped.trim().split('\n').length], [false, 'gzip', cVerify.events_file.uncompressed_sha256, c.event_rows], '圧縮したイベントログは、元の内容に戻せる');
    assert.equal(t.run('--check-ledger').status, 0);
    assert.deepEqual(snapshot(dir), saved);

    // (5) 台帳と保存データが合わなくなった時は、検査で見つかる
    fs.appendFileSync(path.join(dir, 'chars.csv'), 'x\n');
    r = t.run('--check-ledger');
    assert.notEqual(r.status, 0); assert.match(r.stderr, /chars\.csv が、保存した時のハッシュ値と違う/);
    fs.mkdirSync(path.join(t.root, 'derived/regenerated/regen__orphan__0000000'));
    assert.match(t.run('--check-ledger').stderr, /regen__orphan__0000000: 保存データはあるが、台帳に無い/);
    const led = JSON.parse(fs.readFileSync(path.join(t.root, 'regenerated.json'), 'utf8')); led.runs.push({ regen_id: 'regen__missing__0000000', reproduces: 'x', result: 'verified' });
    fs.writeFileSync(path.join(t.root, 'regenerated.json'), JSON.stringify(led));
    assert.match(t.run('--check-ledger').stderr, /regen__missing__0000000: 台帳にあるが、保存データ\(verify\.json\)が無い/);

    // 原本と取り込みデータには、最後まで書き込んでいない
    assert.deepEqual(snapshot(path.join(t.root, 'originals')), protectedBefore);
    assert.deepEqual(snapshot(path.join(t.root, 'derived/imported')), importedBefore);
  } finally { fs.rmSync(t.tmp, { recursive: true, force: true }); }
});
