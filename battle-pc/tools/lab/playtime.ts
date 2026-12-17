/**
 * 仮想プレイ時間: 1戦闘の記録(st.log)から、人が遊んだ場合にかかる時間を見積もる(検証専用。製品には含めない)。
 *
 * 見積もるのは戦闘の部分だけ(会話・ADV・ムービー・メニュー操作は含まない)。
 * 演出の時間は本編(src/s01/motion.ts・src/campaign/field.ts)の値に合わせる:
 *   1マスの移動 0.44 秒、1回の攻撃 0.96 秒 + 被弾の点滅 0.22 秒。
 * 考える時間は仮定(人のプレイの記録とはまだ照らし合わせていない)。
 *
 * 値を変えるときは、環境変数 GINKA_AI_PLAYTIME に JSON で上書きする値を入れる(例: {"think":12})。
 */
import type { BattleState } from '../../src/engine/index.ts';

export const PLAYTIME_DEFAULTS = {
  /** 味方1人の行動を決める時間(ユニットを選び、範囲と予測を見て決める) */
  think: 8,
  /** 動かずに待機するだけの行動を決める時間 */
  thinkWait: 3,
  /** 戦闘開始時に盤面と勝利条件を確かめる時間(1戦闘に1回) */
  survey: 30,
  /** やり直した戦闘で盤面を見る時間(盤面と敵の配置はもう知っている) */
  surveyRetry: 10,
  /** 移動の演出(平均の歩数 × 1マス 0.44 秒) */
  move: 3 * 0.44,
  /** 1回の攻撃(反撃・追撃を含めて1回ずつ)の演出: 攻撃 0.96 秒 + 被弾の点滅 0.22 秒 */
  strike: 0.96 + 0.22,
  /** 回復・傷薬の演出 */
  heal: 1.2,
  /** 敵1体が動く演出(攻撃しない場合も含む) */
  enemyMove: 3 * 0.44,
  /** フェイズの切り替え(味方・敵それぞれ) */
  phase: 2,
  /** 戦闘の開始と終了(勝利条件の表示・結果の画面) */
  battle: 20,
  /** やり直す操作(リセットして戦闘を始め直す)。やり直した戦闘の時間はそれとは別に足す */
  restart: 15,
};
export type PlaytimeParams = typeof PLAYTIME_DEFAULTS;

export function playtimeParams(env = process.env.GINKA_AI_PLAYTIME): PlaytimeParams {
  const p = { ...PLAYTIME_DEFAULTS };
  if (!env) return p;
  const o = JSON.parse(env) as Record<string, unknown>;
  for (const [k, v] of Object.entries(o)) {
    if (!(k in p)) throw new Error(`GINKA_AI_PLAYTIME: 知らない項目 ${k}(${Object.keys(p).join(' / ')})`);
    if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) throw new Error(`GINKA_AI_PLAYTIME: ${k} は 0 以上の数値`);
    (p as Record<string, number>)[k] = v;
  }
  return p;
}

export interface BattleTime { think: number; anim: number; overhead: number; total: number }

/** 1戦闘(やり直しは含まない)の仮想プレイ時間(秒)。
 *  untilRetreat: 最初の撤退までで数える(撤退した時点でやり直す人は、その戦闘を最後まで遊ばない)。retry: やり直した戦闘(盤面を見る時間が短い) */
export function battleTime(st: BattleState, p: PlaytimeParams, o: { untilRetreat?: boolean; retry?: boolean } = {}): BattleTime {
  let think = o.retry ? p.surveyRetry : p.survey, anim = 0, overhead = p.battle;
  const team = new Map(st.units.map((u) => [u.uid, u.team]));
  // 生きている敵: 最初からいる敵 + 増援 − 倒した敵(敵フェイズごとに数える)
  const rein = new Set<string>();
  for (const e of st.log) if (e.type === 'reinforce') for (const u of e.units) rein.add(u);
  const alive = new Set(st.units.filter((u) => u.team === 'enemy' && !rein.has(u.uid)).map((u) => u.uid));
  for (const e of st.log) {
    if (o.untilRetreat && e.type === 'retreat') break;
    switch (e.type) {
      case 'turn': overhead += p.phase; break;
      case 'enemyPhase': overhead += p.phase; anim += alive.size * p.enemyMove; break;
      case 'reinforce': for (const u of e.units) alive.add(u); break;
      case 'action':
        if (e.kind === 'wait' && !e.moved) think += p.thinkWait;
        else think += p.think;
        if (e.moved) anim += p.move;
        if (e.kind === 'heal' || e.kind === 'potion') anim += p.heal;
        break;
      case 'strike':
        anim += p.strike;
        if (e.kill && team.get(e.tgt) === 'enemy') alive.delete(e.tgt);
        break;
    }
  }
  return { think, anim, overhead, total: think + anim + overhead };
}
