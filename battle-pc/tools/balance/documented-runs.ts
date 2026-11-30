/**
 * バランス分析基盤 B-2 Phase 3: 「元の試行データが残っていないが、文書に条件と集計表がある実験」の定義と、文書との照合(開発用)。
 *
 * 対象: AI-A・AI-B の16条件(LAB v0.2.0-aiB の docs/AI_COMPARISON.md)。各条件 1,000 試行、シード 1、通し。
 * 元の trials.csv / chars.csv は見つかっていない(データフォルダの missing.json の M1)。
 *
 * ここでの照合は「文書の集計値との一致」であって、Phase 2 の「原本の記録とのバイト単位の一致」とは別の種類の検証。
 * 記録の上でも verification_kind で区別する(document-aggregates / original-bytes)。
 */

/** 文書(原本の zip に同梱)。ハッシュ値が違えば照合しない */
export const DOCUMENT = { package: 'lab-v0.2.0-aiB', file: 'docs/AI_COMPARISON.md', sha256: '9980fe14c272904a6a5da075c467a2bab72271b7d0c3bf7e7c7e1b263762ee9b' };
/** その zip の中の、実行に使うファイル(同じ AI・同じ実行ツール・同じ集計ツールであることの確認用) */
const TOOLS: Record<string, string> = {
  'tools/sim.js': 'e051d9785fa52f3403d6c403467c6fd3928c3db3335b52dc48ee8423e0e5c15b',
  'tools/compare.js': '3ef66d7f7c95d7fa9f3e53f25892c331164421b13a28005a7d4a68fb2360de8b',
  'tools/ai/ai_a.js': 'b5bca987cf433c0f5cf3bf2d800c95336a8238b85846de0d5e6874ba388008c0',
  'tools/ai/ai_b.js': '19b2b7ee5acbf4ed15f921c01705c27639364d4c94d97432504370668ece0724',
};
const ENGINE: Record<string, string> = {
  'js/data.js': 'c1f09b5f9ea4333911cf0cb3b572dcc3ba716cf60124500b6be49a4b231dd624',
  'js/config.js': 'f8242906f48cbf88147dea9a0c5931b426afe88ece5cddf18a75bc4ba0e7fc56',
  'js/core.js': '7c211a34d7d78ecb0967d9f2975e4e33f7ce735ab413360c3ff6724e435f1c60',
  'js/lab.js': '1d95ae6b9a97eb62d3014a4da9b4f6df28116fdc41ff58f1b7ef404c157ef9ab',
};
/** v3 の設定ファイル(文書の「ginka_patch_v3_fable_020.json」)。LAB の zip には同梱されていないので、同じ名前のファイルを持つ原本から取る */
const V3_CONFIG = { from_original: 'gpt-ai-experiment', file: 'configs/ginka_patch_v3_fable_020.json', sha256: 'e5314be4c1bee71f484d0d3c86338cff9def4e84deb5f3adebe9f392ea4dadaa' };

/* eslint-disable @typescript-eslint/no-explicit-any */
/** 16条件。rerun-verify.ts が、台帳 runs.json の実行と同じ形で扱えるようにしてある */
export function documentedRuns(): any[] {
  const runs: any[] = [];
  for (const cfg of ['base', 'v3'] as const) for (const ai of ['A', 'B'] as const) for (const zoc of [true, false]) for (const heal of [true, false]) {
    const mark = (b: boolean) => (b ? '○' : '×');
    runs.push({
      run_id: `lab-aiAB__campaign__${cfg}__ai${ai}__zoc${zoc ? 1 : 0}__heal${heal ? 1 : 0}__seed1`,
      package: 'lab-aiAB-documented', comparable: true, source_files_sha256: {},
      seed: 1, trials: 1000, mode: 'campaign', stage: null, from_trial: null,
      engine: { name: 'ginka-slg-lab', code_sha256: ENGINE },
      ai: { id_in_summary: ai, implementation_sha256: TOOLS },
      documented: {
        document: DOCUMENT, label: `${cfg} AI-${ai} Z${mark(zoc)}回${mark(heal)}`,
        summary_cell: { row: [cfg, ai], column: `ZOC${mark(zoc)}回復${mark(heal)}` },
        config: cfg === 'v3' ? V3_CONFIG : { preset: 'ginka_base' },
        sets: [`rules.fionaZoc=${zoc}`, `rules.selfHeal=${heal}`],
        expect_rules: { fionaZoc: zoc, selfHeal: heal },
      },
    });
  }
  return runs;
}

export interface MdTable { heading: string; head: string[]; rows: string[][] }
/** Markdown の表を、直前の見出しと一緒に取り出す */
export function parseTables(md: string): MdTable[] {
  const out: MdTable[] = [], L = md.split(/\r?\n/);
  const cells = (s: string) => s.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
  let heading = '';
  for (let i = 0; i < L.length; i++) {
    const h = /^#+\s+(.*)$/.exec(L[i]);
    if (h) { heading = h[1].trim(); continue; }
    if (L[i].startsWith('|') && /^\|\s*---/.test(L[i + 1] ?? '')) {
      const t: MdTable = { heading, head: cells(L[i]), rows: [] };
      for (i += 2; i < L.length && L[i].startsWith('|'); i++) t.rows.push(cells(L[i]));
      i--; out.push(t);
    }
  }
  return out;
}
const numbers = (s: string) => (s.match(/-?\d+(?:\.\d+)?/g) ?? []).length;

export interface DocCompare { tables: { heading: string; cells: number; numbers: number; differing: { column: string; document: string; regenerated: string }[] }[]; tables_compared: number; cells_compared: number; numbers_compared: number; cells_differing: number; problems: string[] }
/**
 * 再生成したデータから集計ツール(文書を作ったのと同じ tools/compare.js)が出した表と、文書の表を比べる。
 * 文書に印字された桁での文字列の一致を見る(同じツールで同じ丸めをするので、丸めの差を別に許す必要がない)。
 * 再生成の側のすべての表について、文書に同じ見出し・同じ列の表があり、そこにこの条件の行がちょうど1つあり、全部のセルが同じであること。
 */
export function compareWithDocument(regenMd: string, docMd: string, label: string, summaryCell?: { row: string[]; column: string }): DocCompare {
  const res: DocCompare = { tables: [], tables_compared: 0, cells_compared: 0, numbers_compared: 0, cells_differing: 0, problems: [] };
  const gen = parseTables(regenMd), doc = parseTables(docMd);
  if (!gen.length) res.problems.push('再生成の側に表が無い');
  const line = regenMd.split(/\r?\n/).find((l) => l.startsWith('試行数'));
  if (!line || !docMd.split(/\r?\n/).includes(line)) res.problems.push(`「${line ?? '試行数…'}」の行が文書に無い(試行数・シード・モードが違う)`);
  const add = (heading: string, pairs: { column: string; document: string; regenerated: string }[]) => {
    const differing = pairs.filter((p) => p.document !== p.regenerated);
    res.tables.push({ heading, cells: pairs.length, numbers: pairs.reduce((n, p) => n + numbers(p.document), 0), differing });
    res.tables_compared++; res.cells_compared += pairs.length; res.numbers_compared += pairs.reduce((n, p) => n + numbers(p.document), 0); res.cells_differing += differing.length;
    for (const d of differing) res.problems.push(`「${heading}」の ${d.column}: 文書 ${d.document} / 再生成 ${d.regenerated}`);
  };
  for (const g of gen) {
    const mine = g.rows.filter((r) => r[0] === label);
    if (mine.length !== 1) { res.problems.push(`再生成の側の表「${g.heading}」に、条件 ${label} の行が ${mine.length} 個ある`); continue; }
    const same = doc.filter((d) => d.heading === g.heading && JSON.stringify(d.head) === JSON.stringify(g.head));
    if (same.length !== 1) { res.problems.push(`文書に、表「${g.heading}」(同じ列)が ${same.length} 個ある`); continue; }
    const rows = same[0].rows.filter((r) => r[0] === label);
    if (rows.length !== 1) { res.problems.push(`文書の表「${g.heading}」に、条件 ${label} の行が ${rows.length} 個ある`); continue; }
    if (rows[0].length !== mine[0].length) { res.problems.push(`表「${g.heading}」の列の数が違う`); continue; }
    add(g.heading, g.head.slice(1).map((column, i) => ({ column, document: rows[0][i + 1], regenerated: mine[0][i + 1] })));
  }
  // 要約の表(文書の著者が、全表の数値から書き写したもの): 「通し攻略率 / 第3話までの累積突破率」
  if (summaryCell) {
    const through = gen.find((g) => g.heading === '通しの結果'), mine = through?.rows.find((r) => r[0] === label);
    const t = doc.find((d) => d.heading.startsWith('通し攻略率と第3話までの累積突破率'));
    const row = t?.rows.find((r) => r[0] === summaryCell.row[0] && r[1] === summaryCell.row[1]), col = t ? t.head.indexOf(summaryCell.column) : -1;
    if (!through || !mine || !t || !row || col < 0) res.problems.push('要約の表(通し攻略率と第3話までの累積突破率)で、この条件のセルを見つけられない');
    else add(t.heading, [{ column: `${summaryCell.row.join(' ')} ${summaryCell.column}`, document: row[col], regenerated: `${mine[through.head.indexOf('通し攻略')]} / ${mine[through.head.indexOf('累積 第3話')]}` }]);
  }
  return res;
}
