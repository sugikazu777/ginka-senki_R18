import { createEngine, type Config } from '../engine';

export const bridgeTitle = 'ベルナへ続く街道の古橋';
export const bridgeArtGrid = {ox:285, oy:550, dx:44, dy:44/Math.SQRT2};

export function bridgeReviewEngine(config: Config) {
  const engine = createEngine(config);
  const stage = engine.data.STAGES[2];
  stage.title = bridgeTitle;
  stage.map = stage.map.map((row,y) => [...row].map((tile,x) => {
    if (x === 0 && (y === 1 || y === 7)) return '#';
    if (x === 1 && y >= 2 && y <= 6) return '.';
    if (x === 7 && y === 4) return 'B';
    if (x === 7 && tile === '#') return 'W';
    if (x === 4 && y === 7) return 'r';
    return tile;
  }).join(''));
  for (const [key,name] of Object.entries({'#':'河岸段丘の崖',B:'古橋',r:'獣道',_:'橋詰',O:'防衛地点'}))
    engine.data.TERRAIN[key] = {...engine.data.TERRAIN[key],name};
  return engine;
}
