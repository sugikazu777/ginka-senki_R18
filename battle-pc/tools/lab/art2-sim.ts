/**
 * 奥義改訂(ART2)の比較シミュレーション。docs/ART2.md の ART2-01〜07 の条件で、AI-B 人間版に戦わせ、
 * 1戦闘ごとの記録(技を使った回数・効果・機会など)を JSON Lines に書き出す。集計は tools/lab/art2-report.ts。
 *
 *   node --import tsx tools/lab/art2-sim.ts --variant ART2-07 --mode chapter --n 100 --seed 11 --out out/art2/ART2-07-chapter.jsonl
 *   --variant ART2-01〜07 | play(ginka_patch_v8_art2.json そのもの)
 *   --mode chapter(全15話を章別に n 試行)| campaign(第1話からの通しを n 試行)
 *
 * 敵の強化(stages の敵Lv)は7条件とも ginka_patch_v8_teamwork.json と同じ(条件の間でそろえる)。
 * 成長・経験値・AI・乱数シードも7条件でそろえ、変えるのは rules の奥義・合体奥義・連携と支援だけ。
 */
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { runStage, seedFor, validate, type BattleState, type RosterEntry } from '../../src/engine/index.ts';
import { createLegacyGlobal } from './compat/legacy-global.ts';
import { battleTime, playtimeParams } from './playtime.ts';

/* eslint-disable @typescript-eslint/no-explicit-any */
const here = import.meta.dirname, CONFIGS = path.resolve(here, '../../../lab/ginka-slg-lab-v0.3.0/configs');
const read = (f: string) => JSON.parse(fs.readFileSync(path.join(CONFIGS, f), 'utf8'));
const TW = { art: false, combo: false, art2: false, combo2: false, flank: false, link: false, support: false, guardSwap: false };
const ALL = { flank: true, link: true, support: true, guardSwap: true };
const OLD_ART = { art: true }, NEW_ART = { art: true, art2: true }, OLD_COMBO = { combo: true }, NEW_COMBO = { combo: true, combo2: true };
/** 条件: [個人奥義, 合体奥義, その他の連携・支援] */
export const VARIANTS: Record<string, { label: string; rules: Record<string, boolean> }> = {
  'ART2-01': { label: 'なし / なし / なし', rules: { ...TW } },
  'ART2-02': { label: '旧版 / なし / なし', rules: { ...TW, ...OLD_ART } },
  'ART2-03': { label: '新版 / なし / なし', rules: { ...TW, ...NEW_ART } },
  'ART2-04': { label: '旧版 / 旧版 / なし', rules: { ...TW, ...OLD_ART, ...OLD_COMBO } },
  'ART2-05': { label: '新版 / 新版 / なし', rules: { ...TW, ...NEW_ART, ...NEW_COMBO } },
  'ART2-06': { label: '旧版 / 旧版 / すべて', rules: { ...TW, ...OLD_ART, ...OLD_COMBO, ...ALL } },
  'ART2-07': { label: '新版 / 新版 / すべて', rules: { ...TW, ...NEW_ART, ...NEW_COMBO, ...ALL } },
};
export function variantConfig(v: string): any {
  if (v === 'play') return read('ginka_patch_v8_art2.json');
  const d = VARIANTS[v]; if (!d) throw new Error(`不明な条件: ${v}`);
  const cfg = read('ginka_patch_v8_teamwork.json');
  cfg.label = `${v} ${d.label}(敵の強化は ginka_patch_v8_teamwork と同じ)`;
  Object.assign(cfg.rules, d.rules);
  for (const k of ['art2', 'combo2']) if (!cfg.rules[k]) delete cfg.rules[k]; // OFF は項目なし(旧版と同じ形)
  cfg.rules.camelliaCap = cfg.rules.art2 ? 0 : undefined; if (cfg.rules.camelliaCap === undefined) delete cfg.rules.camelliaCap;
  return cfg;
}

/** 1戦闘の記録から、技ごとの使用・効果を取り出す */
function techRecords(st: BattleState) {
  const id = new Map(st.units.map((u) => [u.uid, u.id]));
  const out: any[] = [];
  let cur: any = null;
  const turnTechs = (t: number) => out.filter((r) => r.t === t);
  const own = (t: number, uid: string, ids: string[]) => turnTechs(t).find((r) => ids.includes(r.id) && (r.unitUid === uid || r.partnerUid === uid));
  const DEF_COVER = ['bulwark2', 'C03', 'C10', 'C13', 'C14', 'C12'], DEF_EVADE = ['camellia2', 'C12'];
  let lastCounter: any = null;
  for (const l of st.log as any[]) {
    if (l.type === 'tech' || l.type === 'art' || l.type === 'combo') {
      cur = {
        kind: l.type === 'tech' ? 'new' : l.type === 'art' ? 'oldArt' : 'oldCombo',
        id: l.type === 'tech' ? l.id : l.type === 'art' ? l.art : 'combo', t: l.t, unit: id.get(l.unit), partner: l.partner ? id.get(l.partner) : null,
        unitUid: l.unit, partnerUid: l.partner || null, empty: l.type === 'tech' && (l.id === 'inferno2' || l.id === 'C08') ? !l.tgt : null, dmg: 0, kills: 0, heal: 0, covers: 0, evades: 0, counters: 0, counterDmg: 0, canto: null, downedAfter: 0,
      };
      out.push(cur); continue;
    }
    if (l.type === 'action') { cur = null; continue; }
    if (cur && l.type === 'strike' && l.ph === 'player' && st.units.find((u) => u.uid === l.tgt)?.team === 'enemy') { cur.dmg += l.dmg; if (l.kill) cur.kills++; }
    if (cur && l.type === 'heal' && l.src === 'art') cur.heal += l.amt;
    if (l.type === 'canto') { const r = [...out].reverse().find((x) => x.t === l.t && (x.unitUid === l.unit || x.partnerUid === l.unit) && (x.id === 'meteor2' || x.id === 'C09')); if (r) r.canto = l.stay ? 'stay' : 'moved'; }
    if (l.type === 'cover') {
      const r = l.art ? own(l.t, l.unit, DEF_COVER) : turnTechs(l.t).find((x) => x.kind === 'oldArt' && x.id === 'bulwark' && x.unitUid === l.unit);
      if (r) r.covers++;
    }
    if (l.type === 'evade') { const r = own(l.t, l.unit, DEF_EVADE); if (r) r.evades++; }
    if (l.type === 'artCounter') { const r = own(l.t, l.unit, ['C13', 'C14']); if (r) { r.counters++; lastCounter = r; } continue; }
    if (lastCounter && l.type === 'strike') { if (l.role === 'counter') { lastCounter.counterDmg += l.dmg; if (l.kill) lastCounter.kills++; } lastCounter = null; }
  }
  for (const r of out) {
    const down = new Set((st.log as any[]).filter((l) => l.type === 'retreat' && l.t >= r.t).map((l) => l.unit));
    r.downedAfter = down.size; delete r.unitUid; delete r.partnerUid;
  }
  return out;
}

function main() {
  const args = process.argv.slice(2), opt: any = { n: 100, seed: 11, mode: 'chapter' };
  for (let i = 0; i < args.length; i++) { const k = args[i].replace(/^--/, ''); opt[k] = args[++i]; }
  opt.n = Number(opt.n); opt.seed = Number(opt.seed);
  if (!opt.variant || !opt.out) throw new Error('--variant と --out が必要');
  const v = validate(variantConfig(opt.variant)); if (!v.ok) throw new Error(v.errors.join('\n'));
  const S = createLegacyGlobal() as any; S.Config.apply(v.cfg);
  const engine = S.engine(), ai = createRequire(import.meta.url)(path.join(here, '../balance/ai/ai_b_human.cjs'))(S, {});
  const NS = engine.data.STAGES.length, PT = playtimeParams();
  fs.mkdirSync(path.dirname(path.resolve(opt.out)), { recursive: true });
  const fd = fs.openSync(opt.out, 'w');
  const write = (o: any) => fs.writeSync(fd, JSON.stringify(o) + '\n');
  write({ kind: 'header', variant: opt.variant, label: VARIANTS[opt.variant]?.label || 'play', mode: opt.mode, n: opt.n, seed: opt.seed, rules: v.cfg.rules, command: `node --import tsx tools/lab/art2-sim.ts ${args.join(' ')}` });
  const record = (trial: number, idx: number, st: BattleState, extra: any = {}) => {
    const sum = engine.lab.aggregate(st), pc = sum.perChar;
    write({
      kind: 'battle', trial, stage: idx + 1, result: st.result, turns: st.turn, time: battleTime(st, PT).total,
      deployed: Object.keys(pc), downed: Object.values(pc).filter((p: any) => !p.aliveEnd).length,
      exp: Object.fromEntries(Object.entries(pc).map(([k, p]: any) => [k, p.exp])), lvEnd: Object.fromEntries(Object.entries(pc).map(([k, p]: any) => [k, p.lvEnd])),
      opp: [...((st as any)._art2opp || [])], techs: techRecords(st), ...extra,
    });
  };
  const t0 = Date.now();
  for (let t = 0; t < opt.n; t++) {
    if (opt.mode === 'chapter') {
      for (let idx = 0; idx < NS; idx++) {
        const seed = seedFor(opt.seed, t, idx), roster = engine.core.standardRoster(idx);
        record(t, idx, runStage(engine, idx, roster, seed, 'sim-chapter', ai.playerTurn));
      }
    } else {
      const roster: RosterEntry[] = [];
      for (let idx = 0; idx < NS; idx++) {
        engine.core.joinRoster(roster, idx);
        const seed = seedFor(opt.seed, t, idx), st = runStage(engine, idx, roster, seed, 'sim-campaign', ai.playerTurn);
        record(t, idx, st, { campaignEnd: st.result !== 'win' || idx === NS - 1 });
        if (st.result !== 'win') break;
        engine.core.syncRoster(st, roster);
      }
    }
  }
  write({ kind: 'footer', wallMs: Date.now() - t0 });
  fs.closeSync(fd);
  console.log(`${opt.variant} ${opt.mode} n=${opt.n} seed=${opt.seed} ${((Date.now() - t0) / 1000).toFixed(0)}s → ${opt.out}`);
}
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) main();
