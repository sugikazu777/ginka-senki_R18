import {createEngine} from '../engine';
import v8 from '../../../lab/ginka-slg-lab-v0.3.0/configs/ginka_patch_v8.json';

// 15話版LABの第6話。進入判定・地形効果・増援と制圧条件はそのまま使う。
export function forestGateEngine() {
  // 試遊では既存の本編同様、手動発動の奥義と合体奥義を有効にする。
  const engine = createEngine({...v8,rules:{...v8.rules,art:true,combo:true,art2:true,combo2:true}});
  const tiles = engine.data.TERRAIN = {...engine.data.TERRAIN};
  for (const [key, name] of Object.entries({
    '#':'岩と古木（進入不可）', '_':'森の土道', O:'回復の泉', T:'街道の石門',
  })) tiles[key] = {...tiles[key], name};
  return engine;
}
