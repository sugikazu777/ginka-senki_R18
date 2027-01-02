import {createEngine} from '../engine';
import v8 from '../../../lab/ginka-slg-lab-v0.3.0/configs/ginka_patch_v8.json';

// LABの地形効果・配置・増援・勝利条件をそのまま使う。
function fieldEngine(names:Record<string,string>) {
  // 試遊では既存の本編同様、手動発動の奥義と合体奥義を有効にする。
  const engine = createEngine({...v8,rules:{...v8.rules,art:true,combo:true,art2:true,combo2:true}});
  const tiles = engine.data.TERRAIN = {...engine.data.TERRAIN};
  for (const [key, name] of Object.entries(names)) tiles[key] = {...tiles[key], name};
  return engine;
}

export function forestGateEngine() {
  const engine=fieldEngine({
    '#':'岩と古木（進入不可）', '_':'森の土道', O:'回復の泉', T:'街道の石門',
  });
  // A newly arrived boss can counterattack, but never initiates combat
  // before the next player turn. Keep the danger overlay in lockstep.
  const {planEnemy,threatTiles}=engine.core;
  engine.core.planEnemy=(s,u)=>u.waitThroughTurn===s.turn
    ? {x:u.x,y:u.y,target:null,path:[]} : planEnemy(s,u);
  engine.core.threatTiles=(s,u)=>u.waitThroughTurn===s.turn ? new Set() : threatTiles(s,u);
  return engine;
}

export const mistFerryEngine = () => fieldEngine({
  W:'渓谷（進入不可）', B:'吊り橋', r:'山道',
});

export const goldenCrossingEngine = () => fieldEngine({
  W:'川（進入不可）', r:'草に埋もれた踏み跡', O:'回復の泉',
});

export const starfireEngine = () => fieldEngine({});

export const gardenEngine = () => fieldEngine({
  '#':'苔むした石壁（進入不可）', '_':'苔の床', r:'石畳', B:'石橋', H:'石の祠', T:'苔の祭壇',
});

export const marshEngine = () => fieldEngine({
  W:'沼（進入不可）', O:'白姫の泉',
});

export const villageEngine = () => fieldEngine({
  '#':'石塀（進入不可）', '_':'広場', r:'草に覆われた道', H:'廃屋', O:'回復の泉',
});

export const mountainPassEngine = () => fieldEngine({
  M:'岩山', r:'山道', O:'回復の泉',
});
