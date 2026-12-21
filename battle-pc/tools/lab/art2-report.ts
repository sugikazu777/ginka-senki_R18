/**
 * art2-sim.ts の出力(JSON Lines)を集計し、Markdown の比較表を書く。
 *   node --import tsx tools/lab/art2-report.ts DIR > report.md
 * DIR には ART2-0x-chapter.jsonl と ART2-0x-campaign.jsonl を置く。
 */
import fs from 'node:fs';
import path from 'node:path';
import { ARTS } from '../../src/engine/arts.ts';
import { TECH2 } from '../../src/engine/arts2.ts';

/* eslint-disable @typescript-eslint/no-explicit-any */
const dir = process.argv[2];
if (!dir) throw new Error('使い方: art2-report.ts DIR');
const load = (f: string) => { const p = path.join(dir, f); return fs.existsSync(p) ? fs.readFileSync(p, 'utf8').trim().split('\n').map((l) => JSON.parse(l)) : null; };
const V = ['01', '02', '03', '04', '05', '06', '07'].map((v) => 'ART2-' + v);
const avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
const pct = (a: number, b: number) => (b ? ((a / b) * 100).toFixed(1) + '%' : '—');
const f1 = (v: number) => (Number.isFinite(v) ? v.toFixed(1) : '—');
const f2 = (v: number) => (Number.isFinite(v) ? v.toFixed(2) : '—');
const table = (head: string[], rows: (string | number)[][]) => [`| ${head.join(' | ')} |`, `|${head.map(() => '---').join('|')}|`, ...rows.map((r) => `| ${r.join(' | ')} |`)].join('\n');
const CHARS = ['lilia', 'mina', 'eris', 'fiona', 'serena', 'rosa'];
const CN: Record<string, string> = { lilia: 'リリア', mina: 'ミーナ', eris: 'エリス', fiona: 'フィオナ', serena: 'セレナ', rosa: 'ローザ' };
const NEW_ART: Record<string, string> = { lilia: 'rally', mina: 'meteor2', eris: 'sanctuary', fiona: 'bulwark2', serena: 'inferno2', rosa: 'camellia2' };
const OLD_ART: Record<string, string> = { lilia: 'rally', mina: 'meteor', eris: 'sanctuary', fiona: 'bulwark', serena: 'inferno', rosa: 'camellia' };

const data: Record<string, { ch: any[]; ca: any[]; head: any }> = {};
for (const v of V) {
  const ch = load(`${v}-chapter.jsonl`), ca = load(`${v}-campaign.jsonl`);
  if (!ch || !ca) continue;
  data[v] = { ch: ch.filter((x) => x.kind === 'battle'), ca: ca.filter((x) => x.kind === 'battle'), head: ch[0] };
}
const vs = V.filter((v) => data[v]);
const out: string[] = [];
const p = (s = '') => out.push(s);

p('## 条件と実行方法');
p(table(['条件', '個人奥義 / 合体奥義 / その他の連携・支援', '章別', '通し', 'コマンド(章別)'], vs.map((v) => [v, data[v].head.label, `15話×${data[v].head.n}試行`, `${data[v].head.n}回`, '`' + String(data[v].head.command).replace(/--out \S*[\\/]/, '--out out/art2/') + '`'])));
p();
p('敵の強化(各話の敵Lv)・成長・経験値・AI(AI-B 人間版)・乱数シード(seed=11)は7条件で同じ。通しは同じ引数で `--mode campaign`。');
p();

// ---------- 戦闘全体 ----------
p('## 戦闘全体');
const rows: any[] = [];
for (const v of vs) {
  const { ch, ca } = data[v];
  const wins = ch.filter((b) => b.result === 'win');
  const perfect = wins.filter((b) => b.downed === 0).length;
  const ends = ca.filter((b) => b.campaignEnd), cleared = ends.filter((b) => b.result === 'win' && b.stage === 15);
  const camTime = new Map<number, number>(); for (const b of ca) camTime.set(b.trial, (camTime.get(b.trial) || 0) + b.time);
  const exp = avg(ch.map((b) => Object.values(b.exp as Record<string, number>).reduce((x, y) => x + y, 0)));
  rows.push([v, pct(wins.length, ch.length), pct(perfect, ch.length), pct(cleared.length, ends.length), f1(avg(wins.map((b) => b.turns))), f2(avg(wins.map((b) => b.downed))), f1(avg(ch.map((b) => b.time)) / 60) + '分', f1(avg([...camTime.values()]) / 3600) + '時間', f1(exp)]);
}
p(table(['条件', '勝率', '全員生存', '通し攻略率', '平均クリアT', '平均戦闘不能(勝利時)', '仮想時間/戦闘', '仮想時間/通し', '平均獲得EXP/戦闘'], rows));
p();
p('勝率・全員生存・平均クリアT・戦闘不能・EXP は章別(15話×100試行=1500戦闘)の値。全員生存=勝利かつ戦闘不能0。通し攻略率=第1話からの通し100回のうち第15話まで勝った割合。');
p();
p('### 通しの最終レベル(第15話に勝った通しの平均)');
p(table(['条件', ...CHARS.map((c) => CN[c])], vs.map((v) => {
  const last = data[v].ca.filter((b) => b.stage === 15 && b.result === 'win');
  return [v, ...CHARS.map((c) => f1(avg(last.map((b) => b.lvEnd[c]).filter((x: any) => x !== undefined))))];
})));
p();
p('### 章別の勝率');
p(table(['話', ...vs], Array.from({ length: 15 }, (_, i) => [`第${i + 1}話`, ...vs.map((v) => { const bs = data[v].ch.filter((b) => b.stage === i + 1); return pct(bs.filter((b) => b.result === 'win').length, bs.length); })])));
p();
p('### 章別の全員生存率');
p(table(['話', ...vs], Array.from({ length: 15 }, (_, i) => [`第${i + 1}話`, ...vs.map((v) => { const bs = data[v].ch.filter((b) => b.stage === i + 1); return pct(bs.filter((b) => b.result === 'win' && b.downed === 0).length, bs.length); })])));
p();

// ---------- 個人奥義 ----------
const artTable = (v: string, map: Record<string, string>, kind: string) => {
  const ch = data[v].ch;
  return CHARS.map((c) => {
    const dep = ch.filter((b) => b.deployed.includes(c));
    const uses = ch.flatMap((b) => b.techs.filter((t: any) => t.kind === kind && t.id === map[c] && t.unit === c && !t.partner));
    const usedBattles = dep.filter((b) => b.techs.some((t: any) => t.kind === kind && t.id === map[c] && t.unit === c && !t.partner)).length;
    const name = kind === 'new' ? TECH2[map[c] as keyof typeof TECH2]?.name || map[c] : (ARTS as any)[map[c]]?.name || map[c];
    const moved = uses.filter((t) => t.canto === 'moved').length;
    return [CN[c], name, uses.length, pct(usedBattles, dep.length), f1(avg(uses.map((t) => t.t))), f1(avg(uses.map((t) => t.dmg))), f2(avg(uses.map((t) => t.kills))), f1(avg(uses.map((t) => t.heal))),
      f2(avg(uses.map((t) => t.covers))), f2(avg(uses.map((t) => t.evades))), map[c] === 'meteor2' ? pct(moved, uses.length) : '—', pct(dep.length - usedBattles, dep.length)];
  });
};
const ART_HEAD = ['人物', '奥義', '使用回数', '使用率', '平均使用ターン', '平均ダメージ', '平均撃破', '平均回復', '平均かばう', '平均確定回避', '再移動率', '未使用率'];
p('## 個人奥義');
p('使用率=その人物が出撃した章別の戦闘のうち使った割合(分母=出撃した戦闘数)。平均の値は1回の使用あたり。かばう・確定回避は、使ったターンの敵フェイズで数えたもの。');
p();
for (const v of vs) {
  const kind = ['ART2-03', 'ART2-05', 'ART2-07'].includes(v) ? 'new' : ['ART2-02', 'ART2-04', 'ART2-06'].includes(v) ? 'oldArt' : null;
  if (!kind) continue;
  p(`### ${v}(${data[v].head.label})`);
  p(table(ART_HEAD, artTable(v, kind === 'new' ? NEW_ART : OLD_ART, kind)));
  p();
}

// ---------- 合体奥義 ----------
p('## 合体奥義(改訂版)');
p('2人出撃=2人とも出撃した章別の戦闘数。機会=AIの候補に一度でも出た戦闘数(隣り合い・未行動・奥義未使用・相手ありの全部がそろった場面)。選択率=使った戦闘÷機会。平均の値は1回の使用あたり。戦闘不能(後)=使ったターン以降に撤退した味方の平均人数。');
p();
for (const v of ['ART2-05', 'ART2-07'].filter((x) => data[x])) {
  const ch = data[v].ch;
  p(`### ${v}(${data[v].head.label})`);
  const rowsC = Object.values(TECH2).filter((d) => !!d.pair).map((d) => {
    const [a, b] = d.pair!;
    const both = ch.filter((x) => x.deployed.includes(a) && x.deployed.includes(b));
    const opp = ch.filter((x) => x.opp.includes(d.id));
    const uses = ch.flatMap((x) => x.techs.filter((t: any) => t.id === d.id));
    const usedB = ch.filter((x) => x.techs.some((t: any) => t.id === d.id)).length;
    return [d.id, d.name, both.length, opp.length, uses.length, pct(usedB, opp.length), f1(avg(uses.map((t) => t.dmg + t.counterDmg))), f2(avg(uses.map((t) => t.kills))), f1(avg(uses.map((t) => t.heal))), f2(avg(uses.map((t) => t.covers + t.evades))), f2(avg(uses.map((t) => t.counters))), f2(avg(uses.map((t) => t.downedAfter)))];
  });
  p(table(['ID', '合体奥義', '2人出撃', '機会', '使用回数', '選択率', '平均ダメージ(特殊反撃込み)', '平均撃破', '平均回復', '平均かばう・回避', '平均特殊反撃', '戦闘不能(後)'], rowsC));
  p();
}
for (const v of ['ART2-04', 'ART2-06'].filter((x) => data[x])) {
  const ch = data[v].ch, uses = ch.flatMap((x) => x.techs.filter((t: any) => t.kind === 'oldCombo'));
  p(`- ${v} 旧版の合体奥義: 使用 ${uses.length} 回、平均ダメージ ${f1(avg(uses.map((t) => t.dmg)))}、平均撃破 ${f2(avg(uses.map((t) => t.kills)))}`);
}
p();

// ---------- 重点確認 ----------
p('## 重点確認の材料');
for (const v of ['ART2-05', 'ART2-07'].filter((x) => data[x])) {
  const ch = data[v].ch, all = ch.flatMap((x) => x.techs);
  const inf = all.filter((t) => t.id === 'inferno2'), c08 = all.filter((t) => t.id === 'C08');
  const cam = all.filter((t) => t.id === 'camellia2'), c14 = all.filter((t) => t.id === 'C14'), c13 = all.filter((t) => t.id === 'C13');
  const early = ch.filter((x) => x.stage <= 5), earlyUses = new Map<string, number>();
  for (const x of early) for (const t of x.techs) earlyUses.set(t.id, (earlyUses.get(t.id) || 0) + 1);
  p(`### ${v}`);
  p(`- 紅蓮の魔方陣: ${inf.length}回のうち空きマス中心 ${inf.filter((t) => t.empty).length}回(${pct(inf.filter((t) => t.empty).length, inf.length)})。空きマス中心の平均撃破 ${f2(avg(inf.filter((t) => t.empty).map((t) => t.kills)))}・平均ダメージ ${f1(avg(inf.filter((t) => t.empty).map((t) => t.dmg)))}、敵中心は ${f2(avg(inf.filter((t) => !t.empty).map((t) => t.kills)))}・${f1(avg(inf.filter((t) => !t.empty).map((t) => t.dmg)))}`);
  p(`- 星火の雨: ${c08.length}回(空きマス中心 ${pct(c08.filter((t) => t.empty).length, c08.length)})、平均ダメージ ${f1(avg(c08.map((t) => t.dmg)))}・平均撃破 ${f2(avg(c08.map((t) => t.kills)))}`);
  p(`- 紅椿: ${cam.length}回、1回あたり確定回避 ${f2(avg(cam.map((t) => t.evades)))}(最大 ${Math.max(0, ...cam.map((t) => t.evades))})、使った後の戦闘不能 ${f2(avg(cam.map((t) => t.downedAfter)))}`);
  p(`- 白百合と紅椿(C14): ${c14.length}回、特殊反撃 ${f2(avg(c14.map((t) => t.counters)))}回/使用・反撃ダメージ ${f1(avg(c14.map((t) => t.counterDmg)))}・かばう ${f2(avg(c14.map((t) => t.covers)))}。紅蓮の城壁(C13): ${c13.length}回、特殊反撃 ${f2(avg(c13.map((t) => t.counters)))}回/使用`);
  p(`- 第1〜5話で使われた技: ${[...earlyUses.entries()].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${TECH2[k as keyof typeof TECH2]?.name || k} ${n}`).join('、') || 'なし'}`);
  p();
}
console.log(out.join('\n'));
