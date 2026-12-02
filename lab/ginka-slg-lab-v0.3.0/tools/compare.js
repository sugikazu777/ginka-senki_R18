// 複数のシミュレーション結果(sim.js --out のフォルダ)を比べる表を Markdown で出す。
// 使い方: node tools/compare.js DIR1 DIR2 ... [--label 名前1,名前2,...] [--out report.md]
// 各フォルダの summary.json / config.json / trials.csv / chars.csv を読む(通し・章別どちらでも可)。
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
for (const f of ['data', 'config']) require(path.join(root, 'js', f + '.js'));
const S = globalThis.SRPG;
S.Config.apply(S.Config.validate(S.Config.preset('ginka_base')).cfg); // キャラクター名と並び順のため

const args = process.argv.slice(2), dirs = []; let labels = null, out = null;
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--label') labels = args[++i].split(',');
  else if (args[i] === '--out') out = args[++i];
  else dirs.push(args[i]);
}
if (!dirs.length) { console.error('node tools/compare.js DIR1 DIR2 ... [--label a,b] [--out report.md]'); process.exit(1); }

const csv = (f) => {
  const [h, ...rows] = fs.readFileSync(f, 'utf8').trim().split(/\r?\n/), k = h.split(',');
  return rows.map((r) => Object.fromEntries(r.split(',').map((v, i) => [k[i], v === '' || isNaN(v) ? v : Number(v)])));
};
const runs = dirs.map((d, i) => {
  const summary = JSON.parse(fs.readFileSync(path.join(d, 'summary.json'), 'utf8'));
  const cfg = JSON.parse(fs.readFileSync(path.join(d, 'config.json'), 'utf8'));
  const label = labels && labels[i] ? labels[i] : `${cfg.basedOn || cfg.preset} AI-${summary.ai || 'A'} ZOC${cfg.rules.fionaZoc ? '○' : '×'} 自己回復${cfg.rules.selfHeal ? '○' : '×'}`;
  return { d, label, summary, cfg, trials: csv(path.join(d, 'trials.csv')), chars: csv(path.join(d, 'chars.csv')) };
});
const NS = Math.max(...runs.map((r) => r.summary.stages.length ? r.summary.stages[r.summary.stages.length - 1].stage : 0));
const ids = S.CHAR_ORDER.filter((id) => runs.some((r) => r.chars.some((c) => c.char === id)));
const nameOf = (id) => (S.CHARS[id] ? S.CHARS[id].name : id);
const pct = (a, b) => (b ? ((a / b) * 100).toFixed(1) : '-');
const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN);
const f1 = (v) => (Number.isFinite(v) ? v.toFixed(1) : '-');
const f2 = (v) => (Number.isFinite(v) ? v.toFixed(2) : '-');
const lines = [];
const P = (s) => lines.push(s);
const table = (head, rows) => { P('| ' + head.join(' | ') + ' |'); P('|' + head.map(() => ' --- ').join('|') + '|'); rows.forEach((r) => P('| ' + r.join(' | ') + ' |')); P(''); };
const stageRange = Array.from({ length: NS }, (_, i) => i + 1);

P(`# シミュレーション比較(${runs.length}条件)`);
P('');
P(`試行数 ${[...new Set(runs.map((r) => r.summary.trials))].join(' / ')}、シード ${[...new Set(runs.map((r) => r.summary.seed))].join(' / ')}、モード ${[...new Set(runs.map((r) => r.summary.mode))].join(' / ')}。`);
P('');

const camp = runs.every((r) => r.summary.mode === 'campaign');
if (camp) {
  P('## 通しの結果');
  P('');
  P('累積突破率 = 全試行のうち、その話まで勝ち続けた割合。全章無撤退 = 最終話まで勝ち、どの話でも戦闘不能者を出さなかった割合。');
  P('');
  table(['条件', '通し攻略', '全章無撤退', ...stageRange.map((n) => `累積 第${n}話`)], runs.map((r) => {
    const n = r.summary.trials;
    return [r.label, pct(r.summary.campaign.cleared, n), pct(r.summary.campaign.perfectClear !== undefined ? r.summary.campaign.perfectClear : NaN, n), ...stageRange.map((s) => pct(r.trials.filter((t) => t.stage === s && t.result === 'win').length, n))];
  }));
}

P('## 章別クリア率(その話に到達した試行のうち勝った割合)');
P('');
table(['条件', ...stageRange.map((n) => `第${n}話`)], runs.map((r) => [r.label, ...stageRange.map((s) => { const b = r.trials.filter((t) => t.stage === s); return b.length ? `${pct(b.filter((t) => t.result === 'win').length, b.length)}<br><small>(${b.length})</small>` : '-'; })]));
P('## 章別全員生存クリア率(到達した試行のうち、戦闘不能者なしで勝った割合)');
P('');
table(['条件', ...stageRange.map((n) => `第${n}話`)], runs.map((r) => [r.label, ...stageRange.map((s) => { const b = r.trials.filter((t) => t.stage === s); return b.length ? pct(b.filter((t) => t.result === 'win' && t.players_defeated === 0).length, b.length) : '-'; })]));
P('## 敗因(到達した試行に対する割合: 敗北 / 時間切れ)');
P('');
table(['条件', ...stageRange.map((n) => `第${n}話`)], runs.map((r) => [r.label, ...stageRange.map((s) => { const b = r.trials.filter((t) => t.stage === s); return b.length ? `${pct(b.filter((t) => t.result === 'lose').length, b.length)} / ${pct(b.filter((t) => t.result === 'timeout').length, b.length)}` : '-'; })]));

P('## キャラクター別のレベル成長曲線');
P('');
P('各話の開始時レベルの平均(その話に到達した試行)。「最終」は最終話に勝った試行の終了時レベル。');
P('');
for (const id of ids) {
  P(`### ${nameOf(id)}`);
  P('');
  table(['条件', ...stageRange.map((n) => `第${n}話`), '最終'], runs.map((r) => {
    const c = r.chars.filter((x) => x.char === id);
    const last = c.filter((x) => x.stage === NS && x.result === 'win');
    return [r.label, ...stageRange.map((s) => f1(avg(c.filter((x) => x.stage === s).map((x) => x.lv_start)))), f1(avg(last.map((x) => x.lv_end)))];
  }));
}

P('## 攻撃参加率・回復回数・EXPシェア・戦闘不能率(全話の戦闘を通した平均)');
P('');
P('攻撃参加率 = 能動攻撃した回数 / 行動機会(%)。回復 = 杖での回復回数(1戦闘あたり)。EXPシェア = その戦闘で味方が得たEXPに占める割合(%)。戦闘不能率 = 出撃した戦闘のうち戦闘不能になった割合(%)。');
P('');
for (const [key, title, fmt] of [['attackRate', '攻撃参加率(%)', f1], ['heals', '回復回数(1戦闘あたり)', f2], ['expShare', 'EXPシェア(%)', f1], ['defeated', '戦闘不能率(%)', f1]]) {
  P(`### ${title}`);
  P('');
  table(['条件', ...ids.map(nameOf)], runs.map((r) => [r.label, ...ids.map((id) => {
    const c = r.chars.filter((x) => x.char === id); if (!c.length) return '-';
    return fmt(key === 'defeated' ? (c.filter((x) => x.defeated > 0).length / c.length) * 100 : avg(c.map((x) => x[key])));
  })]));
}

P('## 話ごとのキャラクター別指標');
P('');
P('各セルは「攻撃参加率% / EXPシェア% / 戦闘不能率%」(エリスは「回復回数 / EXPシェア% / 戦闘不能率%」)。');
P('');
for (const s of stageRange) {
  P(`### 第${s}話`);
  P('');
  table(['条件', ...ids.map(nameOf)], runs.map((r) => [r.label, ...ids.map((id) => {
    const c = r.chars.filter((x) => x.char === id && x.stage === s); if (!c.length) return '-';
    const first = S.CHARS[id] && S.CHARS[id].weapons && S.CHARS[id].weapons[0].type === 'staff' ? f2(avg(c.map((x) => x.heals))) : f1(avg(c.map((x) => x.attackRate)));
    return `${first} / ${f1(avg(c.map((x) => x.expShare)))} / ${f1((c.filter((x) => x.defeated > 0).length / c.length) * 100)}`;
  })]));
}

const text = lines.join('\n') + '\n';
if (out) { fs.writeFileSync(out, text); console.log(`書き出し: ${out}`); } else process.stdout.write(text);
