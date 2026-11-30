/**
 * バランス分析基盤 B-2 Phase 3: 文書の集計表との照合(tools/balance/documented-runs.ts)。
 * 元の試行データが無い実験は、再生成したデータから作った表を、文書の表と比べて確かめる。
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { compareWithDocument, documentedRuns, parseTables } from '../tools/balance/documented-runs.ts';

const DOC = `# 比較

## 要約

### 通し攻略率と第3話までの累積突破率(%)

| 設定 | AI | ZOC○回復○ | ZOC○回復× |
| --- | --- | --- | --- |
| v3 | A | 42.3 / 91.1 | 31.2 / 90.6 |
| v3 | B | 89.1 / 99.4 | 85.1 / 96.2 |

試行数 1000、シード 1、モード campaign。

### 通しの結果

| 条件 | 通し攻略 | 全章無撤退 | 累積 第1話 | 累積 第2話 | 累積 第3話 |
| --- | --- | --- | --- | --- | --- |
| v3 AI-A Z○回○ | 42.3 | 0.0 | 99.5 | 99.5 | 91.1 |
| v3 AI-B Z○回○ | 89.1 | 0.4 | 100.0 | 100.0 | 99.4 |

### 章別クリア率(その話に到達した試行のうち勝った割合)

| 条件 | 第1話 | 第2話 |
| --- | --- | --- |
| v3 AI-A Z○回○ | 99.5<br><small>(1000)</small> | 100.0<br><small>(995)</small> |
| v3 AI-B Z○回○ | 100.0<br><small>(1000)</small> | 100.0<br><small>(1000)</small> |
`;
const regen = (through = '89.1', reach = '1000') => `# シミュレーション比較(1条件)

試行数 1000、シード 1、モード campaign。

## 通しの結果

| 条件 | 通し攻略 | 全章無撤退 | 累積 第1話 | 累積 第2話 | 累積 第3話 |
| --- | --- | --- | --- | --- | --- |
| v3 AI-B Z○回○ | ${through} | 0.4 | 100.0 | 100.0 | 99.4 |

## 章別クリア率(その話に到達した試行のうち勝った割合)

| 条件 | 第1話 | 第2話 |
| --- | --- | --- |
| v3 AI-B Z○回○ | 100.0<br><small>(1000)</small> | 100.0<br><small>(${reach})</small> |
`;
const CELL = { row: ['v3', 'B'], column: 'ZOC○回復○' };

test('文書との照合: 表を、見出しと一緒に取り出す', () => {
  const t = parseTables(DOC);
  assert.deepEqual(t.map((x) => [x.heading, x.head.length, x.rows.length]), [['通し攻略率と第3話までの累積突破率(%)', 4, 2], ['通しの結果', 6, 2], ['章別クリア率(その話に到達した試行のうち勝った割合)', 3, 2]]);
  assert.equal(t[2].rows[1][2], '100.0<br><small>(1000)</small>');
});

test('文書との照合: 全部のセルが同じなら成功。要約の表のセルも比べる', () => {
  const r = compareWithDocument(regen(), DOC, 'v3 AI-B Z○回○', CELL);
  assert.deepEqual(r.problems, []);
  assert.deepEqual([r.tables_compared, r.cells_compared, r.cells_differing], [3, 5 + 2 + 1, 0]);
  assert.equal(r.numbers_compared, 5 + 4 + 2, '比べた数値の個数(「100.0 (1000)」は2個、「89.1 / 99.4」は2個)');
});

test('文書との照合: 1つでも違えば、どのセルかを示して失敗する(丸めの差を許さない)', () => {
  const a = compareWithDocument(regen('89.0'), DOC, 'v3 AI-B Z○回○', CELL);
  assert.equal(a.cells_differing, 2, '全表のセルと、要約の表のセル');
  assert.match(a.problems[0], /通しの結果.*通し攻略.*文書 89\.1 \/ 再生成 89\.0/);
  const b = compareWithDocument(regen('89.1', '999'), DOC, 'v3 AI-B Z○回○', CELL);
  assert.equal(b.cells_differing, 1, '到達した試行数(かっこの中)の違いも見つける');
});

test('文書との照合: 文書にその条件の行や表が無い、試行数・シードが違う時は失敗する', () => {
  assert.ok(compareWithDocument(regen().replaceAll('AI-B', 'AI-C'), DOC, 'v3 AI-C Z○回○').problems.some((p) => /条件 v3 AI-C Z○回○ の行が 0 個/.test(p)));
  assert.ok(compareWithDocument(regen().replace('## 通しの結果', '## 別の表'), DOC, 'v3 AI-B Z○回○').problems.some((p) => /表「別の表」.*0 個/.test(p)));
  assert.ok(compareWithDocument(regen().replace('試行数 1000', '試行数 20'), DOC, 'v3 AI-B Z○回○').problems.some((p) => /試行数・シード・モードが違う/.test(p)));
  assert.ok(compareWithDocument('', DOC, 'v3 AI-B Z○回○').problems.length > 0, '表が1つも無いものを、成功にしない');
});

test('文書にもとづく実験の定義: 16条件。ID・表の中の呼び名・上書きする設定が対応している', () => {
  const runs = documentedRuns();
  assert.equal(runs.length, 16);
  assert.equal(new Set(runs.map((r) => r.run_id)).size, 16);
  assert.equal(new Set(runs.map((r) => r.documented.label)).size, 16);
  const r = runs.find((x) => x.run_id === 'lab-aiAB__campaign__v3__aiB__zoc1__heal0__seed1');
  assert.deepEqual([r.documented.label, r.documented.sets, r.documented.summary_cell, r.trials, r.seed, r.mode], ['v3 AI-B Z○回×', ['rules.fionaZoc=true', 'rules.selfHeal=false'], { row: ['v3', 'B'], column: 'ZOC○回復×' }, 1000, 1, 'campaign']);
  assert.ok(runs.filter((x) => x.run_id.includes('__base__')).every((x) => x.documented.config.preset === 'ginka_base'));
});
