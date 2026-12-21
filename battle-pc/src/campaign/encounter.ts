import { createEngine, type Unit } from '../engine';
import {
  createLabBattle,
  restoreLabBattle,
  type LabBattle,
} from '../engine/battle/lab-rules';
import { stableHash, type Snapshot } from '../engine/battle/api';
import type {
  CampaignState,
  GrowthRecord,
} from '../engine/campaign-state/state';
import v7Config from '../../../lab/ginka-slg-lab-v0.3.0/configs/ginka_patch_v7.json';
import v6Config from '../../../lab/ginka-slg-lab-v0.3.0/configs/ginka_patch_v6.json';
import previousConfig from '../engine/data/lab/ginka_patch_v5_challenge.json';
export const defaultRules = 'ginka_v7';
const engines = {
  // 本編では手動発動の技だけを追加(奥義・合体奥義の改訂版、rules.art2 / combo2)。LABのプリセットと自動発動ルールはそのまま。
  // 改訂版は旧版(rules.art / combo)を土台にしているので両方を入れる。連携・支援(flank など)は入れない。
  ginka_v7: createEngine({...v7Config, rules: {...v7Config.rules, art: true, combo: true, art2: true, combo2: true}}),
  ginka_v6: createEngine(v6Config),
  'v5-B': createEngine(previousConfig),
};
export type CampaignRules = keyof typeof engines;
export const usesLab = (value: unknown): value is CampaignRules => typeof value === 'string' && Object.hasOwn(engines, value);
export const engineFor = (rules: CampaignRules) => engines[rules];

export const campaignEngine = engines[defaultRules];
/**
 * 技を足す前・旧版の技の時の、同じ戦場の途中保存だけを移行する。他の設定・地形の不一致は復元時に拒否する。
 * 旧版の技の使用済み(artUsed)と不落の大盾の効果(bulwark)は、改訂版でもそのまま同じ意味で使える。
 */
export function campaignSnapshot(engine: typeof campaignEngine, stage: Episode, saved: Snapshot) {
  const {cfg, data} = engine, map = data.STAGES[stage].map;
  if (!cfg.rules.art || !cfg.rules.combo) return saved;
  const {art, combo, art2, combo2, camelliaCap, ...base} = cfg.rules;
  const older = [base, {...base, art, combo}];
  if (!older.some(rules => saved.defHash === stableHash({cfg: {...cfg, rules}, map}))) return saved;
  return {...saved, defHash: stableHash({cfg, map})};
}
export const encounters = ['ep01-east-farm', 'ep02-hollow'] as const;
export type Episode = 0 | 1;
export type BattleProgress = {
  rules?: CampaignRules;
  labSnapshot?: Snapshot;
  labRounds?: number;
  labGrowth?: Record<string, GrowthRecord>;
};
export function gameId(id: string) {
  return id === 'celia' ? 'rosa' : id === 'eris' ? 'elis' : id;
}

const charactersFor = (engine: typeof campaignEngine) => Object.fromEntries(
  engine.data.CHAR_ORDER.map((id) => {
    const u = engine.core.newRosterEntry(id);
    const c = engine.data.CHARS[id];
    return [
      gameId(id),
      {
        name: id === 'celia' ? 'ローザ' : c.name,
        role: c.cls,
        initial: {
          level: u.lv,
          exp: u.exp,
          maxHp: u.maxhp,
          atk: u.pow,
          skill: u.skl,
          speed: u.spd,
          def: u.def,
          res: u.res,
        },
      },
    ];
  }),
);

export const campaignCharacters = {
  ginka_v7: charactersFor(engines.ginka_v7),
  ginka_v6: charactersFor(engines.ginka_v6),
  'v5-B': charactersFor(engines['v5-B']),
};

export function rulesForChapterStart(state: CampaignState, stage: Episode): CampaignRules {
  const first = state.chapters.ep01;
  // An uncleared chapter can restart while retaining its first victory rewards.
  const carriesProgress = stage === 1 || (first.status !== 'cleared' && first.battles[encounters[0]].rewarded);
  return carriesProgress && usesLab(first.adv.rules) ? first.adv.rules : defaultRules;
}

export function openEncounter(
  stage: Episode,
  campaign: CampaignState,
  snapshot?: Snapshot,
  seed = crypto.getRandomValues(new Uint32Array(1))[0],
  rules: CampaignRules = defaultRules,
  engine = engineFor(rules),
) {
  if (snapshot) {
    if (snapshot.battleId !== encounters[stage])
      throw new Error('この話の戦闘記録ではありません');
    return restoreLabBattle(engine, rules === defaultRules ? campaignSnapshot(engine, stage, snapshot) : snapshot);
  }
  const core = engine.core;
  const roster = core.standardRoster(stage).map((fresh) => {
    const id = fresh.id;
    if (stage === 0) return fresh;
    // On chapter replays use the first chapter's victory, even if the roster has since advanced.
    const first = campaign.chapters.ep01;
    const history = first.battles[encounters[0]].firstGrowth;
    const saved = campaign.roster[gameId(id)];
    const prior =
      history?.[gameId(id)] ??
      (saved?.source === encounters[0] ? saved : undefined);
    if (!prior) return fresh;
    const r = core.newRosterEntry(id, prior.level, prior.exp);
    // Old victories have no skill stat and used an incompatible fixed growth table.
    if (prior.stats.skill !== undefined)
      Object.assign(r, {
        maxhp: prior.stats.maxHp,
        // Fixed growth determines power from level. This also converts a v5-B
        // victory whose saved power excludes the integrated weapon might.
        pow: r.pow,
        skl: prior.stats.skill,
        spd: prior.stats.speed,
        def: prior.stats.def,
        res: prior.stats.res,
      });
    return r;
  });
  return createLabBattle(engine, {
    stage,
    roster,
    seed,
    chapterId: stage === 0 ? 'ep01' : 'ep02',
    battleId: encounters[stage],
  });
}

export function victoryGrowth(battle: LabBattle): Record<string, GrowthRecord> {
  if (battle.raw().result !== 'win')
    throw new Error('勝利前には成長を確定できません');
  return Object.fromEntries(
    battle
      .raw()
      .units.filter((u) => u.team === 'player')
      .map((u) => [
        gameId(u.id),
        {
          level: u.lv,
          exp: u.exp,
          stats: {
            maxHp: u.maxhp,
            atk: u.pow,
            skill: u.skl,
            speed: u.spd,
            def: u.def,
            res: u.res,
          },
        },
      ]),
  );
}

export function actorName(u: Unit, enemyName?: string) {
  if (u.team === 'player') return u.id === 'celia' ? 'ローザ' : u.name;
  return (enemyName ?? u.name) + (u.boss ? '' : ' ' + u.uid.split('#')[1]);
}
