/**
 * 1戦闘・通しプレイの進行。
 * SLG LAB v0.2.0 の tools/sim.js にある runStage / seedFor / 通しの手順と同じ処理を、味方の操作(playerTurn)を引数にして取り出したもの。
 * 味方の操作そのもの(手動操作・自動プレイAI)はここには含めない。
 */
import type { Engine } from './index';
import type { BattleState, RosterEntry } from './types';

/** 味方フェイズ1回ぶんの操作。盤面 st を進める */
export type PlayerTurn = (st: BattleState) => void;
export type StageResult = 'win' | 'lose' | 'timeout';

/** 試行・章ごとに独立したシード。章別と通しで同じ式を使う(LAB の sim.js と同じ) */
export const seedFor = (seed: number, trial: number, stage: number): number => (Math.imul(seed | 0, 1000003) + trial * 101 + stage * 7919) >>> 0;

/** 味方フェイズ・敵フェイズを交互に進める上限(LAB と同じ 60 回) */
export const TURN_GUARD = 60;

/** 敵フェイズを最後まで進める。途中で勝敗がついたらその結果を返す */
export function enemyPhase(engine: Engine, st: BattleState): 'win' | 'lose' | null {
  const C = engine.core;
  C.startPhase(st, 'enemy');
  for (const e of C.alive(st, 'enemy')) {
    if (!e.alive) continue;
    const p = C.planEnemy(st, e); e.x = p.x; e.y = p.y;
    if (p.target) C.resolveCombat(st, e, p.target);
    const o = C.outcome(st); if (o) return o;
  }
  return null;
}

/** 次のターンへ進める(増援 → 味方フェイズ開始)。勝敗がついたらその結果を返す */
export function nextTurn(engine: Engine, st: BattleState): 'win' | 'lose' | null {
  const C = engine.core;
  st.turn++;
  C.spawnReinforcements(st);
  C.startPhase(st, 'player');
  return C.outcome(st);
}

/** 1戦闘を最後まで進める */
export function runStage(engine: Engine, idx: number, roster: RosterEntry[], seed: number, mode: string, playerTurn: PlayerTurn): BattleState {
  const C = engine.core;
  const st = C.createBattle(idx, roster, seed);
  engine.lab.begin(st, roster, mode);
  const end = (o: StageResult) => { C.finish(st, o); return st; };
  for (let guard = 0; guard < TURN_GUARD; guard++) {
    playerTurn(st);
    let o = C.outcome(st); if (o) return end(o);
    o = enemyPhase(engine, st); if (o) return end(o);
    o = nextTurn(engine, st); if (o) return end(o);
  }
  return end('timeout');
}

export interface CampaignBattle { trial: number; stage: number; seed: number; st: BattleState }
export interface CampaignRun { trial: number; cleared: boolean; failStage: number; battles: CampaignBattle[]; roster: RosterEntry[] }

/** 第1話から通しで1試行。敗北・時間切れでその試行は終了。勝った場合だけ成長をロスターへ書き戻す */
export function runCampaign(engine: Engine, baseSeed: number, trial: number, playerTurn: PlayerTurn, onBattle?: (b: CampaignBattle) => void): CampaignRun {
  const C = engine.core, roster: RosterEntry[] = [], battles: CampaignBattle[] = [];
  let failStage = 0;
  for (let idx = 0; idx < engine.data.STAGES.length; idx++) {
    C.joinRoster(roster, idx);
    const seed = seedFor(baseSeed, trial, idx);
    const st = runStage(engine, idx, roster, seed, 'sim-campaign', playerTurn);
    const b = { trial, stage: idx + 1, seed, st };
    battles.push(b); if (onBattle) onBattle(b);
    if (st.result !== 'win') { failStage = idx + 1; break; }
    C.syncRoster(st, roster);
  }
  return { trial, cleared: !failStage, failStage, battles, roster };
}
