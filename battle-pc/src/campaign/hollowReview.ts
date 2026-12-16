import { createEngine, key, type Config } from '../engine';

export const den = {x:1, y:1};
export const rear = [-1, 0, 1].map(dx => ({x:den.x + dx, y:den.y - 1}));

export function hollowReviewEngine(config: Config, story?: {herbSide?:'A'|'B'}) {
  const engine = createEngine(config);
  const stage = engine.data.STAGES[1];
  stage.objective = story ? 'boss' : 'rout';
  if(story?.herbSide) stage.enemyBlock=story.herbSide==='A'?{x:6,y:4}:{x:4,y:8};
  const map = stage.map.map(row => [...row]);
  for (const p of rear) map[p.y][p.x] = '#';
  stage.map = map.map(row => row.join(''));
  engine.data.TERRAIN = {...engine.data.TERRAIN, '#': {...engine.data.TERRAIN['#'], name:'倒木の裏（進入不可）'}};
  const core = engine.core;
  const outcome = core.outcome;
  core.outcome = st => {
    const enemies = core.alive(st,'enemy');
    if (enemies.some(u => u.x === den.x && u.y === den.y)) return 'lose';
    if(story) {
      if(!core.alive(st,'player').length)return 'lose';
      return st.bossDefeated?'win':null;
    }
    return outcome(st) ?? (enemies.length === 0 ? 'win' : null);
  };
  const plan = core.planEnemy;
  core.planEnemy = (st,u) => {
    if (u.ai === 'charge' && !core.unitAt(st,den.x,den.y)) {
      const reach = core.reachable(st,u);
      if (reach.has(key(den.x,den.y))) return {...den, target:null, path:core.pathTo(reach,den.x,den.y)};
    }
    return plan(st,u);
  };
  return engine;
}
