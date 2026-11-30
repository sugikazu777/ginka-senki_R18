/**
 * 本編の戦闘定義を、戦闘APIだけで自動プレイして集計する(検証専用)。
 *   npm run battle:sim -- --battle ep02-hollow --n 200 --policy aggressive
 *   npm run battle:sim -- --variants tools/battle/variants/scale-candidates.json --n 200
 *   オプション: --battle ID / --variants FILE(中の派生をすべて実行)/ --variant ID / --policy random|aggressive|hold
 *               --n 試行数 / --seed N / --json FILE
 * 攻略率・全員生存率に加えて、キャラごとの行動回数・経験値・レベルアップ回数・行動機会を出す。
 * 方針(policy)は構造確認用の仮のもの。数値を難易度の評価としては使わないこと。
 */
import fs from 'node:fs';
import { BATTLES, applyVariant, createBattle, type BattleDef, type BattleVariant } from '../../src/engine/battle/index.ts';
import { makeRng } from '../../src/engine/core.ts';
import { POLICIES, autoplay, type PlayRecord } from './autoplay.ts';

const arg = (k: string, d?: string) => { const i = process.argv.indexOf('--' + k); return i >= 0 ? process.argv[i + 1] : d; };
const n = Number(arg('n', '100')), seed = Number(arg('seed', '1')), policyName = arg('policy', 'aggressive')!;
const policy = POLICIES[policyName];
if (!policy) throw new Error('policy は ' + Object.keys(POLICIES).join(' / '));

const defs: BattleDef[] = [];
const vfile = arg('variants');
if (vfile) {
  const all = (JSON.parse(fs.readFileSync(vfile, 'utf8')).variants as BattleVariant[]).filter((v) => !arg('variant') || v.id === arg('variant'));
  for (const v of all) { const base = BATTLES[v.base]; if (!base) throw new Error(`派生 ${v.id} の元 ${v.base} がない`); defs.push(applyVariant(base, v)); }
} else {
  const id = arg('battle'); if (!id || !BATTLES[id]) throw new Error('--battle は ' + Object.keys(BATTLES).join(' / '));
  defs.push(BATTLES[id]);
}

export function summarize(def: BattleDef, runs: PlayRecord[]) {
  const allies = def.units.filter((u) => u.team === 'ally').map((u) => u.id);
  const avg = (f: (r: PlayRecord) => number) => Math.round((runs.reduce((s, r) => s + f(r), 0) / runs.length) * 100) / 100;
  const pct = (f: (r: PlayRecord) => boolean) => Math.round((runs.filter(f).length / runs.length) * 1000) / 10;
  const outcomes: Record<string, number> = {};
  for (const r of runs) { const k = `${r.result}/${r.outcome}`; outcomes[k] = (outcomes[k] || 0) + 1; }
  return {
    battle: def.id, title: def.title, policy: policyName, trials: runs.length,
    enemies: def.units.filter((u) => u.team === 'enemy').length,
    clearRate: pct((r) => r.result === 'victory'),
    allSurviveRate: pct((r) => r.result === 'victory' && allies.every((id) => !r.units[id]?.defeated)),
    avgRounds: avg((r) => r.rounds), avgMaxEnemiesOnField: avg((r) => r.maxEnemiesOnField), outcomes,
    perAlly: Object.fromEntries(allies.map((id) => [id, {
      turns: avg((r) => r.units[id]?.turns ?? 0),
      attacks: avg((r) => r.units[id]?.actions.attack ?? 0), skills: avg((r) => r.units[id]?.actions.skill ?? 0), waits: avg((r) => r.units[id]?.actions.wait ?? 0),
      damage: avg((r) => r.units[id]?.damageDealt ?? 0), kills: avg((r) => r.units[id]?.kills ?? 0), healing: avg((r) => r.units[id]?.healing ?? 0),
      exp: avg((r) => r.units[id]?.exp ?? 0), levelUps: avg((r) => r.units[id]?.levelUps ?? 0),
    }])),
  };
}

const out = defs.map((def) => {
  const runs: PlayRecord[] = [];
  for (let t = 0; t < n; t++) { const s = (Math.imul(seed, 1000003) + t * 101) >>> 0; runs.push(autoplay(createBattle(def, { seed: s }), policy, makeRng(s))); }
  return summarize(def, runs);
});
for (const s of out) {
  console.log(`\n${s.battle}  ${s.title ?? ''}  [方針 ${s.policy} / ${s.trials} 試行 / 敵 ${s.enemies} 体]`);
  console.log(`  攻略率 ${s.clearRate}%  全員生存率 ${s.allSurviveRate}%  平均ラウンド ${s.avgRounds}  同時出現の最大(平均) ${s.avgMaxEnemiesOnField}  結果 ${JSON.stringify(s.outcomes)}`);
  for (const [id, a] of Object.entries(s.perAlly)) console.log(`  ${id.padEnd(7)} 行動機会 ${a.turns}  攻撃 ${a.attacks}  スキル ${a.skills}  待機 ${a.waits}  与ダメ ${a.damage}  撃破 ${a.kills}  回復量 ${a.healing}  EXP ${a.exp}  LvUP ${a.levelUps}`);
}
const jf = arg('json'); if (jf) fs.writeFileSync(jf, JSON.stringify(out, null, 2));
