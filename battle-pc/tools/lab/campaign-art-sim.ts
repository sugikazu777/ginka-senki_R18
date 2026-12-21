/**
 * 本編の第1〜3話の戦闘(本編の戦場そのもの)で、技の有無・旧版・改訂版の難しさを比べる(検証専用)。
 *
 *   node --import tsx tools/lab/campaign-art-sim.ts --variant new --n 500 --seed 11 --out out/campaign-art/new.json
 *   --variant none(技なし。#78 より前)| old(旧版の技。今の main)| new(改訂版。PR #84)
 *
 * 戦場は本編の画面と同じ作り方: 第1話 eastRoadEngine(荷馬車あり)、第2話 hollowReviewEngine(物語版。苦い草 A・B を別々に)、
 * 第3話 bridgeReviewEngine(古橋の試遊版)。設定は ginka_patch_v7.json で、変えるのは rules の技だけ。
 * 味方は AI-B 人間版(ART2 の比較と同じ既定値)。荷馬車の補給は使わない。味方の能力は各話の標準(standardRoster)。
 */
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { runStage, seedFor, type BattleState, type Engine } from '../../src/engine/index.ts';
import { eastRoadEngine } from '../../src/campaign/eastRoad.ts';
import { hollowReviewEngine } from '../../src/campaign/hollowReview.ts';
import { bridgeReviewEngine } from '../../src/campaign/bridgeReview.ts';
import { createLegacyGlobal } from './compat/legacy-global.ts';
import { battleTime, playtimeParams } from './playtime.ts';

/* eslint-disable @typescript-eslint/no-explicit-any */
const here = import.meta.dirname;
const base = JSON.parse(fs.readFileSync(path.resolve(here, '../../../lab/ginka-slg-lab-v0.3.0/configs/ginka_patch_v7.json'), 'utf8').replace(/^\uFEFF/, ''));
export const VARIANTS: Record<string, { label: string; rules: Record<string, boolean> }> = {
  none: { label: '技なし(#78 より前)', rules: {} },
  old: { label: '旧版の技(今の main)', rules: { art: true, combo: true } },
  new: { label: '改訂版の技(PR #84)', rules: { art: true, combo: true, art2: true, combo2: true } },
};
const BATTLES: { id: string; name: string; idx: number; make: (cfg: any) => Engine }[] = [
  { id: 'ep01', name: '第1話 東の街道', idx: 0, make: (c) => eastRoadEngine(c) },
  { id: 'ep02A', name: '第2話 倒木の窪み(苦い草A)', idx: 1, make: (c) => hollowReviewEngine(c, { herbSide: 'A' }) },
  { id: 'ep02B', name: '第2話 倒木の窪み(苦い草B)', idx: 1, make: (c) => hollowReviewEngine(c, { herbSide: 'B' }) },
  { id: 'ep03', name: '第3話 古橋(試遊版)', idx: 2, make: (c) => bridgeReviewEngine(c) },
];

function summarize(st: BattleState) {
  const allies = st.units.filter((u) => u.team === 'player');
  const techs: Record<string, number> = {};
  for (const l of st.log as any[]) {
    const id = l.type === 'tech' ? l.id : l.type === 'art' ? 'old:' + l.art : l.type === 'combo' ? 'old:combo' : null;
    if (id) techs[id] = (techs[id] ?? 0) + 1;
  }
  const hpLeft = allies.reduce((a, u) => a + (u.alive ? u.hp / u.maxhp : 0), 0) / allies.length;
  const wagon = st.units.find((u) => u.team === 'neutral');
  return {
    result: st.result, turns: st.turn, downed: allies.filter((u) => !u.alive).length, lilia: !allies.find((u) => u.id === 'lilia')!.alive,
    hpLeft, wagonLost: wagon ? !wagon.alive : null, techs,
  };
}

function main() {
  const args = process.argv.slice(2), opt: any = { n: 500, seed: 11 };
  for (let i = 0; i < args.length; i++) { const k = args[i].replace(/^--/, ''); opt[k] = args[++i]; }
  opt.n = Number(opt.n); opt.seed = Number(opt.seed);
  const v = VARIANTS[opt.variant]; if (!v || !opt.out) throw new Error('--variant none|old|new と --out が必要');
  const cfg = JSON.parse(JSON.stringify(base)); Object.assign(cfg.rules, v.rules);
  const S = createLegacyGlobal() as any; S.Config.apply(cfg);
  const ai = createRequire(import.meta.url)(path.join(here, '../balance/ai/ai_b_human.cjs'))(S, {});
  const PT = playtimeParams(), out: any = { variant: opt.variant, label: v.label, n: opt.n, seed: opt.seed, rules: cfg.rules, battles: {} };
  const t0 = Date.now();
  for (const b of BATTLES) {
    const engine = b.make(cfg); S.Config.use(engine);
    const agg = { name: b.name, n: 0, win: 0, allSurvive: 0, liliaDown: 0, downed: 0, turnsWin: 0, hpLeftWin: 0, wagonLost: 0, time: 0, battlesWithTech: 0, techs: {} as Record<string, number> };
    for (let t = 0; t < opt.n; t++) {
      const st = runStage(engine, b.idx, engine.core.standardRoster(b.idx), seedFor(opt.seed, t, b.idx), 'sim-chapter', ai.playerTurn);
      const r = summarize(st);
      agg.n++; agg.downed += r.downed; agg.time += battleTime(st, PT).total;
      if (r.lilia) agg.liliaDown++;
      if (r.wagonLost) agg.wagonLost++;
      if (r.result === 'win') { agg.win++; agg.turnsWin += r.turns; agg.hpLeftWin += r.hpLeft; if (!r.downed) agg.allSurvive++; }
      if (Object.keys(r.techs).length) agg.battlesWithTech++;
      for (const [k, c] of Object.entries(r.techs)) agg.techs[k] = (agg.techs[k] ?? 0) + c;
    }
    out.battles[b.id] = agg;
    console.log(`${opt.variant} ${b.id} 勝率 ${(100 * agg.win / agg.n).toFixed(1)}% 全員生存 ${(100 * agg.allSurvive / agg.n).toFixed(1)}% ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  }
  out.wallMs = Date.now() - t0;
  out.command = `node --import tsx tools/lab/campaign-art-sim.ts ${args.join(' ')}`;
  fs.mkdirSync(path.dirname(path.resolve(opt.out)), { recursive: true });
  fs.writeFileSync(opt.out, JSON.stringify(out, null, 1));
}
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) main();
