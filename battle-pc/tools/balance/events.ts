/**
 * バランス分析用のイベントログ(B-2 Phase 1。開発用。製品のビルドには含まれない)。
 *
 * 終わった戦闘の記録(エンジンの st.log と、戦闘開始時のロスター)を、分析しやすい「1イベント1行」の形へ直す。
 * **エンジンには手を加えない。** エンジンがすでに記録しているログを、戦闘が終わった後で読むだけなので、戦闘の結果は変わらない。
 *
 * 1行の共通の項目:
 *   schema, stage(1始まり), seed(その戦闘の乱数シード), seq(戦闘の中の通し番号), turn, phase('player' | 'enemy'), type
 * run_id と trial は、この段階では付けない。戦闘は (stage, seed) で一意に決まるので、取り込みの時に battles.csv と突き合わせて付ける。
 *
 * type ごとの項目:
 *   battle_start   players[{id, lv, exp, hp, maxhp}], enemies[{id, cls, lv, boss, hp}], mode
 *   turn_start     alive[](そのターンの開始時に生存している味方)
 *   enemy_phase_start
 *   weapon_change  unit, weapon(rules.weaponMight が equip の設定だけ。武器の更新)
 *   pow_bonus      unit, bonus(rules.weaponMight が milestone の設定だけ。話の節目で、攻撃力への加算がその値に変わった。bonus は加算の合計)
 *   reinforce      units[], detail[{id, cls, lv, boss}]
 *   action         unit, kind(attack / heal / potion / wait / seize), moved
 *   strike         unit(攻撃した側), unit_team, target, target_team, role(active=能動 / counter=反撃 / follow=追撃 / counterFollow=反撃側の追撃),
 *                  hit, crit, shield, damage, target_hp_after, kill
 *   defeat         unit(倒された側), unit_team, by(倒した側), by_role
 *   heal           unit, target, amount, source(staff=杖 / terrain=地形 / passive=常時効果)
 *   item           unit, item('potion'), amount
 *   exp            unit, amount, source(combat / heal), reason(kill / hit / miss / heal), combat_role(active / counter / null),
 *                  against(相手の敵。回復なら回復した相手), against_boss, against_cls, against_lv(相手の敵の種類と Lv。回復なら null), lv_before, exp_before, lv_after, exp_after, level_ups(この獲得で上がったレベル数),
 *                  capped(最大レベルで EXP が切り捨てられた)
 *   level_up       unit, level_from, level_to, gains{hp, pow, skl, spd, def, res}, cause_seq(きっかけの exp イベントの seq), cause_reason, nth_in_battle(その戦闘で何回目か)
 *   battle_end     result(win / lose / timeout), turns
 *
 * EXP の獲得(exp)とレベルアップ(level_up)は別のイベント。レベルアップには、発生したターンとフェイズ、レベルの変化、きっかけの exp イベントが入る。
 */
import type { BattleState, LogEntry } from '../../src/engine/types.ts';

export const EVENT_SCHEMA = 1;
export type Phase = 'player' | 'enemy';
export interface EventRow { schema: 1; stage: number; seed: number; seq: number; turn: number; phase: Phase; type: string; [k: string]: unknown }

/** 正規化に必要な、戦闘の記録(BattleState の一部。LAB のレビュー用データからも同じ形を作れる) */
export interface BattleRecord {
  stageIdx: number; seed: number; result?: string; turn: number;
  log: readonly LogEntry[];
  units: readonly { uid: string; id: string; team: string; cls: string; lv: number; boss?: boolean }[];
  meta?: { mode?: string; startRoster: readonly { id: string; lv: number; exp: number; hp?: number; maxhp?: number }[]; enemies: readonly { uid: string; cls: string; lv: number; hp: number }[] };
}
const STATS = ['hp', 'pow', 'skl', 'spd', 'def', 'res'] as const;

/** 終わった戦闘の記録を、イベントの行へ直す。st は書き換えない */
export function normalizeBattle(st: BattleRecord | BattleState): EventRow[] {
  const rec = st as BattleRecord, rows: EventRow[] = [];
  const stage = rec.stageIdx + 1, seed = rec.seed;
  let turn = 1, phase: Phase = 'player';
  const push = (type: string, body: Record<string, unknown> = {}): EventRow => { const r: EventRow = { schema: EVENT_SCHEMA, stage, seed, seq: rows.length, turn, phase, type, ...body }; rows.push(r); return r; };
  const unitOf = new Map(rec.units.map((u) => [u.uid, u]));
  const team = (uid: string) => unitOf.get(uid)?.team ?? null;
  // 味方の Lv・EXP を、開始時のロスターから追う(exp イベントの「獲得前」を出すため)
  const now = new Map<string, { lv: number; exp: number }>((rec.meta?.startRoster ?? []).map((r) => [r.id, { lv: r.lv, exp: r.exp }]));
  const upsInBattle = new Map<string, number>();
  /** 直前の戦闘(連続した strike)と回復。exp の理由を決めるのに使う */
  let strikes: Extract<LogEntry, { type: 'strike' }>[] = [], lastHeal: Extract<LogEntry, { type: 'heal' }> | null = null;
  let lastExp: EventRow | null = null;

  push('battle_start', {
    mode: rec.meta?.mode ?? null,
    players: (rec.meta?.startRoster ?? []).map((r) => ({ id: r.id, lv: r.lv, exp: r.exp, hp: r.hp ?? null, maxhp: r.maxhp ?? null })),
    enemies: (rec.meta?.enemies ?? []).map((e) => ({ id: e.uid, cls: e.cls, lv: e.lv, boss: !!unitOf.get(e.uid)?.boss, hp: e.hp })),
  });

  for (const e of rec.log) {
    if ('t' in e && typeof e.t === 'number') turn = e.t;
    if (e.type !== 'strike' && e.type !== 'exp' && e.type !== 'levelup' && e.type !== 'retreat') strikes = [];
    switch (e.type) {
      case 'turn': phase = 'player'; push('turn_start', { alive: [...e.alive] }); break;
      case 'enemyPhase': phase = 'enemy'; push('enemy_phase_start'); break;
      case 'weapon': push('weapon_change', { unit: e.unit, weapon: e.weapon }); break;
      case 'milestone': push('pow_bonus', { unit: e.unit, bonus: e.bonus }); break;
      case 'reinforce': push('reinforce', { units: [...e.units], detail: e.units.map((id) => ({ id, cls: unitOf.get(id)?.cls ?? null, lv: unitOf.get(id)?.lv ?? null, boss: !!unitOf.get(id)?.boss })) }); break;
      case 'action': push('action', { unit: e.unit, kind: e.kind, moved: e.moved }); break;
      case 'strike': {
        // 1回の戦闘は、同じ2人のあいだの攻撃の並び。相手が変わったら、別の戦闘
        // (味方が倒された戦闘の後には exp が出ないので、ここで区切らないと、次の戦闘と混ざる)
        if (strikes.length && !((strikes[0].att === e.att && strikes[0].tgt === e.tgt) || (strikes[0].att === e.tgt && strikes[0].tgt === e.att))) strikes = [];
        strikes.push(e);
        push('strike', { unit: e.att, unit_team: team(e.att), target: e.tgt, target_team: team(e.tgt), role: e.role, hit: e.hit, crit: e.crit, shield: e.shield, damage: e.dmg, target_hp_after: e.hp, kill: e.kill });
        if (e.kill) push('defeat', { unit: e.tgt, unit_team: team(e.tgt), by: e.att, by_role: e.role });
        break;
      }
      case 'retreat': break; // 味方の戦闘不能。直前の strike(kill)から defeat を出してあるので、重ねて出さない
      case 'heal': lastHeal = e; push('heal', { unit: e.unit, target: e.tgt, amount: e.amt, source: e.src }); break;
      case 'potion': push('item', { unit: e.unit, item: 'potion', amount: e.amt }); break;
      case 'exp': {
        const before = now.get(e.unit) ?? { lv: NaN, exp: NaN };
        const mine = strikes.filter((s) => s.att === e.unit), foe = strikes.find((s) => s.att !== e.unit)?.att ?? strikes.find((s) => s.att === e.unit)?.tgt ?? null;
        let reason: string, role: string | null = null, against: string | null = null;
        if (e.src === 'heal') { reason = 'heal'; against = lastHeal?.unit === e.unit ? lastHeal.tgt : null; }
        else {
          against = foe;
          role = strikes.length ? (strikes[0].att === e.unit ? 'active' : 'counter') : null;
          // エンジンの規則と同じ: 相手が倒れていれば kill、ダメージを与えていれば hit、それ以外は miss
          reason = strikes.some((s) => s.tgt === foe && s.kill) ? 'kill' : mine.some((s) => s.dmg > 0) ? 'hit' : 'miss';
        }
        const after = { lv: e.lv, exp: e.exp };
        const expected = before.lv * 100 + before.exp + e.amt, actual = after.lv * 100 + after.exp;
        lastExp = push('exp', {
          unit: e.unit, amount: e.amt, source: e.src, reason, combat_role: role, against, against_boss: against ? !!unitOf.get(against)?.boss : false,
          against_cls: e.src === 'heal' || !against ? null : unitOf.get(against)?.cls ?? null, against_lv: e.src === 'heal' || !against ? null : unitOf.get(against)?.lv ?? null,
          lv_before: before.lv, exp_before: before.exp, lv_after: after.lv, exp_after: after.exp, level_ups: after.lv - before.lv, capped: actual !== expected,
        });
        now.set(e.unit, after);
        strikes = []; lastHeal = null;
        break;
      }
      case 'levelup': {
        const n = (upsInBattle.get(e.unit) ?? 0) + 1; upsInBattle.set(e.unit, n);
        push('level_up', {
          unit: e.unit, level_from: e.lv - 1, level_to: e.lv, gains: Object.fromEntries(STATS.map((k, i) => [k, e.gains[i] ?? 0])),
          cause_seq: lastExp && lastExp.unit === e.unit ? lastExp.seq : null, cause_reason: lastExp && lastExp.unit === e.unit ? lastExp.reason : null, nth_in_battle: n,
        });
        break;
      }
      case 'end': push('battle_end', { result: e.result, turns: e.t }); break;
      default: push('other', { original: e });
    }
  }
  return rows;
}

/** キャラクターごとの成長のまとめ(イベントから。既存の集計値との照合と、成長テンポの分析に使う) */
export interface UnitGrowth { unit: string; exp_gained: number; level_ups: number; first_levelup_turn: number | null; levelup_turns: number[]; levelup_phases: Phase[]; exp_by_reason: Record<string, number> }
export function growthFromEvents(rows: readonly EventRow[]): Record<string, UnitGrowth> {
  const out: Record<string, UnitGrowth> = {};
  const of = (id: string) => (out[id] ??= { unit: id, exp_gained: 0, level_ups: 0, first_levelup_turn: null, levelup_turns: [], levelup_phases: [], exp_by_reason: {} });
  for (const r of rows) {
    if (r.type === 'battle_start') for (const p of r.players as { id: string }[]) of(p.id);
    else if (r.type === 'exp') { const g = of(r.unit as string); g.exp_gained += r.amount as number; g.exp_by_reason[r.reason as string] = (g.exp_by_reason[r.reason as string] ?? 0) + (r.amount as number); }
    else if (r.type === 'level_up') { const g = of(r.unit as string); g.level_ups++; g.levelup_turns.push(r.turn); g.levelup_phases.push(r.phase); g.first_levelup_turn ??= r.turn; }
  }
  return out;
}

/** イベントの行のつじつまを調べる(誤りの一覧。空なら問題なし) */
export function checkEvents(rows: readonly EventRow[]): string[] {
  const errs: string[] = [];
  if (rows[0]?.type !== 'battle_start') errs.push('最初の行が battle_start ではない');
  if (rows.at(-1)?.type !== 'battle_end') errs.push('最後の行が battle_end ではない');
  const now = new Map<string, { lv: number; exp: number }>(((rows[0]?.players as { id: string; lv: number; exp: number }[]) ?? []).map((p) => [p.id, { lv: p.lv, exp: p.exp }]));
  let turn = 0, phase: Phase = 'player';
  rows.forEach((r, i) => {
    if (r.seq !== i) errs.push(`seq が通し番号になっていない(${i} 行目)`);
    if (r.turn < turn) errs.push(`ターンが戻っている(seq ${r.seq})`);
    turn = r.turn;
    if (r.type === 'turn_start') phase = 'player'; else if (r.type === 'enemy_phase_start') phase = 'enemy';
    if (r.phase !== phase) errs.push(`フェイズが合わない(seq ${r.seq})`);
    if (r.type === 'exp') {
      const b = now.get(r.unit as string);
      if (!b || b.lv !== r.lv_before || b.exp !== r.exp_before) errs.push(`exp の獲得前の値が、それまでの値とつながらない(seq ${r.seq})`);
      if (!r.capped && (r.lv_after as number) * 100 + (r.exp_after as number) !== (r.lv_before as number) * 100 + (r.exp_before as number) + (r.amount as number)) errs.push(`exp の獲得前後の値が、獲得量と合わない(seq ${r.seq})`);
      now.set(r.unit as string, { lv: r.lv_after as number, exp: r.exp_after as number });
      const ups = rows.slice(i + 1, i + 1 + (r.level_ups as number));
      if (ups.some((u) => u.type !== 'level_up' || u.unit !== r.unit || u.cause_seq !== r.seq || u.turn !== r.turn || u.phase !== r.phase)) errs.push(`exp の直後に、対応する level_up が並んでいない(seq ${r.seq})`);
    }
    if (r.type === 'level_up') {
      if ((r.level_to as number) !== (r.level_from as number) + 1) errs.push(`level_up のレベルの変化が1つずつではない(seq ${r.seq})`);
      const c = rows[r.cause_seq as number];
      if (!c || c.type !== 'exp' || c.unit !== r.unit) errs.push(`level_up のきっかけの exp が無い(seq ${r.seq})`);
    }
  });
  return errs;
}

/** 行ごとの JSON(1行1イベント)にする */
export const toJsonLines = (rows: readonly EventRow[]): string => rows.map((r) => JSON.stringify(r)).join('\n') + (rows.length ? '\n' : '');
