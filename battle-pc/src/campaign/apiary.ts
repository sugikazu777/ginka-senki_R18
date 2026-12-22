import {createEngine, type Config} from '../engine';

export const apiaryTitle = '森の養蜂場';
// 1672×941 原画上の石橋 (6.5,2)、木橋 (7,7)、祭壇 (14,1) の中心に合わせる。
export const apiaryGrid = {ox:272, oy:532, dx:44.5, dy:30};

export function apiaryEngine(config: Config) {
  // LABの配置・増援と地形効果を引き継ぎ、本編の第4話だけ殲滅戦にする。
  const engine = createEngine({
    ...config,
    rules: {...config.rules, lose:'all'},
    stages: config.stages.map((stage,i) => i === 3 ? {...stage, objective:'rout'} : stage),
  });
  engine.data.STAGES[3].title = apiaryTitle;
  const terrain = engine.data.TERRAIN = {...engine.data.TERRAIN};
  for (const [key,name] of Object.entries({
    H:'木柵', T:'森の祭壇', _:'石畳', '#':'石垣（進入不可）', W:'小川（進入不可）', r:'小径',
  })) terrain[key] = {...terrain[key],name};
  return engine;
}
