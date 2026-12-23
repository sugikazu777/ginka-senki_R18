import {createEngine, type Config} from '../engine';

export const honeyPassTitle = '峠の蜜蔵';
// 第17案の地形照合図と共通。2つの泉は (12,3) と (6,9)、門は (12,5)。
export const honeyPassGrid = {ox:62, oy:586, dx:61.5, dy:32.2};

export function honeyPassEngine(config: Config) {
  const engine = createEngine(config);
  engine.data.STAGES[4].title = honeyPassTitle;
  // 効果・通行判定と配置はLABのまま。別の戦場の地形名には影響させない。
  const terrain = engine.data.TERRAIN = {...engine.data.TERRAIN};
  for (const [key,name] of Object.entries({
    M:'岩山', '#':'石壁（進入不可）', O:'回復の泉', r:'荷車道', _:'石畳',
  })) terrain[key] = {...terrain[key],name};
  return engine;
}
