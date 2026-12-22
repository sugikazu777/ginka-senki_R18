/**
 * lab ルールセット: Phase 1 で移植した SLG LAB v0.2.0 の戦闘(src/engine/core.ts)を、戦闘APIの形で動かす。
 *
 * 戦闘計算・敵AI・乱数の消費順は core.ts のまま(ここでは判定と進行の順番だけを扱う)。
 * 進行の順番は src/engine/campaign.ts の runStage と同じで、同じ操作をすれば同じログになる
 * (tests/engine-battle-api.test.ts で突き合わせている)。
 *
 * 仮移動(move / cancelMove)と取り消し(undo)は、このルールセットにはない。
 * 乱数を使うので、取り消しを作る場合は snapshot() / restoreLabBattle() で「同じ結果のやり直し」にする。
 */
import {
  deepFreeze, stableHash,
  type ActionCommand, type Battle, type BattleEvent, type BattleResult, type BattleView, type Command, type CommandResult,
  type Pos, type Prediction, type ReachCell, type Snapshot, type ViewTile,
} from './api';
import type { Engine } from '../index';
import { ARTS, ART_AREA, SANCTUARY_RATE } from '../arts';
import { TECH2, type Tech2Def, type Tech2Id } from '../arts2';
import type { StrikeForecast, TechPick } from '../types';
import { TURN_GUARD } from '../campaign';
import { makeRng } from '../core';
import type { BattleState, LogEntry, RosterEntry, Unit } from '../types';

export interface LabBattleOptions {
  /** 戦闘の番号(0始まり。engine.data.STAGES の添字) */
  stage: number;
  roster: RosterEntry[];
  seed: number;
  /** 記録用の種別(LAB の meta.mode) */
  mode?: string;
  /** 味方フェイズ+敵フェイズの往復の上限。超えると timeout。既定は LAB と同じ 60 */
  turnLimit?: number;
  /** 章ID・戦闘ID。省略時は lab-ch<N> / lab-st<N> */
  chapterId?: string;
  battleId?: string;
}
export interface LabBattle extends Battle {
  predict(cmd: ActionCommand): (Prediction & { art?: ArtPreview }) | null;
  /** LAB の集計(engine.lab.aggregate など)に渡すための生の盤面。書き換えないこと */
  raw(): BattleState;
  /** 技の後の再移動が残っていれば、動く人と行けるマス(今のマスを含む)。残っている間は canto 以外の操作はできない */
  canto(): { unit: string; tiles: Pos[] } | null;
}
export interface ArtPreview {
  name: string;
  changes: { unit: string; hp: number; remaining: number }[];
  counter?: StrikeForecast;
  /** 改訂版の技: ダメージ・回復以外に起きること(踏み込み・かばう・再行動・再移動) */
  notes?: string[];
}
/** 改訂版の技を使った後、再移動を待っている状態。user=技を使った人、mover=再移動する人 */
interface CantoWait { user: string; mover: string; moved: boolean; react?: string }
interface LabSaved {
  stageIdx: number; turn: number; phase: BattleState['phase']; units: Unit[]; bossDefeated: boolean;
  log: LogEntry[]; eseq: number; seized?: boolean; result?: string; meta?: BattleState['meta'];
  guard: number; turnLimit: number; chapterId: string; battleId: string;
  canto?: CantoWait;
}

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));
const RESULT: Record<string, BattleResult> = { win: 'victory', lose: 'defeat', timeout: 'timeout' };

/**
 * LAB のログ1件 → 出来事。
 * hpAfter は、その出来事の直後の対象のHP(回復の targetHp に入れる)。statKeys は能力値の名前(レベルアップの gains のキー)。
 */
export function labEvent(e: LogEntry, statKeys: readonly string[], hpAfter: number): BattleEvent | null {
  switch (e.type) {
    case 'art': return { type: 'artUsed', unit: e.unit, target: e.tgt, name: ARTS[e.art].name };
    case 'tech': return { type: 'artUsed', unit: e.unit, target: e.tgt ?? e.unit, name: TECH2[e.id].name, ...(e.partner ? { partner: e.partner } : {}) };
    case 'leap': return { type: 'moved', unit: e.unit, from: { x: e.from[0], y: e.from[1] }, to: { x: e.to[0], y: e.to[1] }, path: [], provisional: false };
    case 'cover': return { type: 'intercepted', by: e.unit, attacker: e.by, target: e.for, skill: e.art ?? (e.swap ? '守りの交代' : ARTS.bulwark.name) };
    case 'strike': return { type: 'strike', attacker: e.att, target: e.tgt, role: e.role, skill: null, hit: e.hit, crit: e.crit, shield: e.shield, damage: e.dmg, targetHp: e.hp, defeated: e.kill };
    case 'retreat': return { type: 'unitDefeated', unit: e.unit, by: e.by, side: 'ally' };
    case 'exp': return { type: 'expGained', unit: e.unit, amount: e.amt, source: e.src, level: e.lv, exp: e.exp };
    case 'levelup': return { type: 'levelUp', unit: e.unit, level: e.lv, gains: Object.fromEntries(statKeys.map((k, i) => [k, e.gains[i] ?? 0])) };
    case 'heal': return { type: 'healed', unit: e.unit, target: e.tgt, amount: e.amt, targetHp: hpAfter, source: e.src };
    case 'potion': return { type: 'itemUsed', unit: e.unit, item: 'potion', amount: e.amt };
    case 'supply': return { type: 'itemUsed', unit: e.unit, item: 'supply', amount: e.amt };
    case 'action': return { type: 'actionEnded', unit: e.unit, action: e.kind, moved: e.moved };
    case 'turn': return { type: 'phaseStarted', side: 'ally', round: e.t };
    case 'enemyPhase': return { type: 'phaseStarted', side: 'enemy', round: e.t };
    case 'end': return { type: 'battleEnded', result: RESULT[e.result] ?? 'timeout', outcome: e.result };
    default: return null; // weapon(武器の切替の記録)、reinforce(下で unitArrived にする)
  }
}

function build(engine: Engine, st: BattleState, extra: { guard: number; turnLimit: number; chapterId: string; battleId: string; canto?: CantoWait }): LabBattle {
  const C = engine.core, S = engine.data;
  const defHash = stableHash({ cfg: engine.cfg, map: st.stage.map });
  let guard = extra.guard;
  let wait: CantoWait | undefined = extra.canto;
  const tiles: ViewTile[] = [];
  for (let y = 0; y < st.h; y++) for (let x = 0; x < st.w; x++) { const t = C.terrain(st, x, y); tiles.push({ x, y, kind: t.id, walk: t.cost < 99, h: 0 }); }
  deepFreeze(tiles);

  const unit = (id: string): Unit | undefined => st.units.find((u) => u.uid === id);
  const canAct = (u: Unit | undefined): u is Unit => !!u && !st.result && st.phase === 'player' && u.team === 'player' && u.alive && !u.acted;
  /** (x,y) に立った味方が補給を受けられる荷馬車(隣接していて、補給が残っているもの)。無ければ undefined */
  const supplier = (x: number, y: number): Unit | undefined => st.units.find((w) => w.alive && w.team === 'neutral' && (w.supplies ?? 0) > 0 && C.dist(x, y, w.x, w.y) === 1);
  const at = <T>(u: Unit, p: Pos, f: () => T): T => { const ox = u.x, oy = u.y; u.x = p.x; u.y = p.y; try { return f(); } finally { u.x = ox; u.y = oy; } };

  const invalidArtTarget = 'この対象に奥義を使えない';
  const invalidPartner = 'この相手とは合体奥義を使えない';
  /** 改訂版の奥義の操作を、奥義・相方・選ぶもの に直す。使えなければ理由を返す。u は to に立っているとして考える */
  function resolveTech(u: Unit, to: Pos, cmd: ActionCommand): { def: Tech2Def; partner?: Unit; pick: TechPick } | string {
    const p = cmd.partner !== undefined ? unit(cmd.partner) : undefined;
    if (cmd.partner !== undefined && !p) return invalidPartner;
    const opt = C.techOptions(st, u, to.x, to.y).find((o) => o.def.id === cmd.tech && o.partner === p);
    if (!opt) return 'この奥義はいま使えない';
    const t = cmd.target !== undefined ? unit(cmd.target) : undefined;
    if (cmd.target !== undefined && !t) return invalidArtTarget;
    const at = cmd.pick ?? (t ? { x: t.x, y: t.y } : undefined);
    const pick = at ? opt.picks.find((q) => q.x === at.x && q.y === at.y && (!t || q.unit === t)) : opt.picks.length === 1 ? opt.picks[0] : undefined;
    return pick ? { def: opt.def, ...(p ? { partner: p } : {}), pick } : invalidArtTarget;
  }

  /** 合法でなければ理由を返す。合法なら null */
  function why(cmd: Command): string | null {
    if (st.result) return '戦闘は終了している';
    if (st.phase !== 'player') return '味方フェイズではない';
    if (wait) {
      if (cmd.type !== 'canto') return '再移動の場所を先に決める';
      const m = unit(wait.mover)!;
      return cmd.unit === m.uid && C.cantoTiles(st, m).some((q) => q.x === cmd.to.x && q.y === cmd.to.y) ? null : `${cmd.unit} は (${cmd.to.x},${cmd.to.y}) へ再移動できない`;
    }
    if (cmd.type === 'canto') return '再移動できる味方はいない';
    if (cmd.type === 'endPhase') return null;
    if (cmd.type === 'move' || cmd.type === 'cancelMove' || cmd.type === 'undo' || cmd.type === 'clearUndo' || cmd.type === 'respond') return `このルールセットに ${cmd.type} はない`;
    const u = unit(cmd.unit);
    if (!canAct(u)) return `${cmd.unit} は行動できない`;
    const to = cmd.to ?? { x: u.x, y: u.y };
    if (to.x !== u.x || to.y !== u.y) { if (!C.reachable(st, u).has(C.key(to.x, to.y)) || !C.canStop(st, u, to.x, to.y)) return `${u.uid} は (${to.x},${to.y}) へ移動できない`; }
    const t = cmd.target ? unit(cmd.target) : undefined;
    switch (cmd.type) {
      case 'wait': return null;
      case 'art': {
        if (cmd.tech !== undefined) { const r = resolveTech(u, to, cmd); return typeof r === 'string' ? r : null; }
        if (cmd.partner === undefined)
          return t && C.artTargets(st, u, to.x, to.y).includes(t) ? null : invalidArtTarget;
        const p = unit(cmd.partner);
        if (!p || !C.comboPartners(st, u, to.x, to.y).includes(p)) return invalidPartner;
        return t && C.comboTargets(st, u, to.x, to.y).includes(t) ? null : '合体奥義の対象外';
      }
      case 'attack': return u.weapon.type === 'staff' ? `${u.uid} は攻撃できない` : !t || !t.alive || t.team !== 'enemy' || !C.inRange(u.weapon, C.dist(to.x, to.y, t.x, t.y)) ? `${u.uid} は ${cmd.target} を攻撃できない` : null;
      case 'skill': return t && C.healTargets(st, u, to.x, to.y).includes(t) ? null : `${u.uid} は ${cmd.target} を回復できない`;
      case 'item': return u.potions! > 0 && u.hp < u.maxhp ? null : `${u.uid} は傷薬を使えない`;
      case 'seize': return at(u, to, () => C.canSeize(st, u)) ? null : `${u.uid} は制圧できない`;
      case 'supply': return u.hp < u.maxhp && supplier(to.x, to.y) ? null : `${u.uid} は補給を受けられない`;
      default: return `このルールセットに ${(cmd as Command).type} はない`;
    }
  }

  const since = (from: number): BattleEvent[] => {
    const entries = st.log.slice(from);
    // LAB のログは回復後のHPを持たないので、いまのHPから後ろ向きにたどって、各出来事の直後のHPを求める
    const hp = new Map(st.units.map((u) => [u.uid, u.hp]));
    const after: number[] = new Array(entries.length).fill(0);
    for (let i = entries.length - 1; i >= 0; i--) {
      const e = entries[i];
      if (e.type === 'heal') { after[i] = hp.get(e.tgt)!; hp.set(e.tgt, after[i] - e.amt); }
      else if (e.type === 'potion' || e.type === 'supply') hp.set(e.unit, hp.get(e.unit)! - e.amt);
      else if (e.type === 'levelup') hp.set(e.unit, hp.get(e.unit)! - e.gains[0]);
      else if (e.type === 'strike') hp.set(e.tgt, e.hp + (e.hit ? e.dmg : 0));
    }
    const out: BattleEvent[] = [];
    entries.forEach((e, i) => {
      if (e.type === 'combo') {
        out.push({ type: 'artUsed', unit: e.unit, target: e.tgt, partner: e.partner, name: C.comboNameOf(unit(e.unit)!, unit(e.partner)!) });
        return;
      }
      if (e.type === 'reinforce') { for (const id of e.units) { const u = unit(id)!; out.push({ type: 'unitArrived', unit: id, side: 'enemy', at: { x: u.x, y: u.y }, restsThisRound: false }); } return; }
      const ev = labEvent(e, S.STAT_KEYS, after[i]); if (ev) out.push(ev);
    });
    return out;
  };

  /** 改訂版の技の予測。盤面の写しで実際の処理を動かすので、結果と食い違わない(乱数も消費しない) */
  function predictTech(cmd: ActionCommand): (Prediction & { art?: ArtPreview }) | null {
    const u = unit(cmd.unit)!, to = cmd.to ?? { x: u.x, y: u.y };
    const f = resolveTech(u, to, cmd);
    if (typeof f === 'string') return null;
    const r = C.previewTech(st, u, f.def.id as Tech2Id, f.pick, f.partner, to.x, to.y);
    const hp = new Map<Unit, { hp: number; remaining: number }>(), notes: string[] = [];
    const track = (v: Unit, after: number) => { const c = hp.get(v); if (c) c.remaining = after; else hp.set(v, { hp: v.hp, remaining: after }); };
    for (const s of r.steps) {
      if (s.k === 'strike') { track(s.tgt, s.hp); if (s.crit) notes.push(`${s.att.name}の攻撃は必ず必殺`); }
      else if (s.k === 'heal') track(s.unit, Math.min(s.unit.maxhp, (hp.get(s.unit)?.remaining ?? s.unit.hp) + s.amt));
      else if (s.k === 'move') notes.push(`${s.unit.name}が相手の隣へ踏み込む`);
      else if (s.k === 'effect') notes.push(`${s.unit.name}: ${s.text}`);
      else if (s.k === 'react') notes.push(`${s.unit.name}がもう一度行動できる`);
      else if (s.k === 'canto') notes.push(`${s.unit.name}が移動力${s.mov}まで再移動できる`);
    }
    const preview: ArtPreview = { name: r.name, changes: [...hp].map(([v, c]) => ({ unit: v.uid, ...c })), notes };
    const t = f.pick.unit ?? u, c = hp.get(t);
    const remaining = c ? c.remaining : t.hp;
    return { heal: f.def.group === 'heal', amount: Math.abs(t.hp - remaining), remaining, bonus: null, art: preview };
  }

  function apply(cmd: Command): CommandResult {
    const reason = why(cmd);
    if (reason) return { ok: false, reason };
    const events: BattleEvent[] = [];
    let mark = st.log.length;
    const flush = () => { events.push(...since(mark)); mark = st.log.length; };
    const settle = () => { const o = C.outcome(st); if (o) C.finish(st, o); return !!o; };

    if (cmd.type === 'endPhase') {
      // 敵フェイズ(campaign.ts の enemyPhase と同じ順番。移動の出来事を出すためにここで回す)
      C.startPhase(st, 'enemy'); flush();
      let done = false;
      for (const e of C.alive(st, 'enemy')) {
        if (!e.alive) continue;
        const p = C.planEnemy(st, e), from = { x: e.x, y: e.y };
        e.x = p.x; e.y = p.y;
        if (from.x !== e.x || from.y !== e.y) events.push({ type: 'moved', unit: e.uid, from, to: { x: e.x, y: e.y }, path: p.path, provisional: false });
        if (p.target) C.resolveCombat(st, e, p.target);
        flush();
        if (settle()) { done = true; break; }
      }
      if (!done) {
        st.turn++;
        C.spawnReinforcements(st);
        C.startPhase(st, 'player');
        if (!settle() && ++guard >= extra.turnLimit) C.finish(st, 'timeout');
      }
      flush();
      return { ok: true, events };
    }

    /** 行動の終わり(移動の有無は、技の前の移動) */
    const finish = (u: Unit, kind: Parameters<typeof C.endAction>[2], moved: boolean, react?: Unit) => {
      C.endAction(st, u, kind, moved);
      u.acted = true;
      if (react === u && u.alive) u.acted = false; // 祈りの剣: リリアは再行動(奥義は戻らない)
      settle();
      flush();
      return { ok: true as const, events };
    };

    if (cmd.type === 'canto') {
      const w = wait!, m = unit(w.mover)!, from = { x: m.x, y: m.y };
      const path = C.pathTo(C.cantoReach(st, m), cmd.to.x, cmd.to.y);
      C.useCanto(st, m, cmd.to.x, cmd.to.y);
      wait = undefined;
      if (from.x !== m.x || from.y !== m.y) events.push({ type: 'moved', unit: m.uid, from, to: { x: m.x, y: m.y }, path, provisional: false });
      mark = st.log.length; // 再移動の記録は上の moved で出した
      return finish(unit(w.user)!, 'art', w.moved, w.react ? unit(w.react) : undefined);
    }

    const a = cmd as ActionCommand, u = unit(a.unit)!, x0 = u.x, y0 = u.y;
    if (a.to && (a.to.x !== x0 || a.to.y !== y0)) {
      const path = C.pathTo(C.reachable(st, u), a.to.x, a.to.y);
      u.x = a.to.x; u.y = a.to.y;
      events.push({ type: 'moved', unit: u.uid, from: { x: x0, y: y0 }, to: { x: u.x, y: u.y }, path, provisional: false });
    }
    const moved = u.x !== x0 || u.y !== y0;
    if (a.type === 'attack') C.resolveCombat(st, u, unit(a.target!)!);
    else if (a.type === 'art' && a.tech !== undefined) {
      const f = resolveTech(u, { x: u.x, y: u.y }, a) as Exclude<ReturnType<typeof resolveTech>, string>;
      const r = C.useTech(st, u, f.def.id, f.pick, f.partner);
      flush();
      for (const s of r.steps) {
        if (s.k === 'effect') events.push({ type: 'techNote', unit: s.unit.uid, text: s.text });
        else if (s.k === 'react') events.push({ type: 'techNote', unit: s.unit.uid, text: 'もう一度行動できる' });
        else if (s.k === 'canto') events.push({ type: 'techNote', unit: s.unit.uid, text: `移動力${s.mov}まで再移動できる` });
      }
      if (r.canto && r.canto.alive && !C.outcome(st)) {
        wait = { user: u.uid, mover: r.canto.uid, moved, ...(r.react ? { react: r.react.uid } : {}) };
        return { ok: true, events };
      }
      return finish(u, 'art', moved, r.react);
    }
    else if (a.type === 'art') {
      const t = unit(a.target!)!;
      if (a.partner !== undefined) C.useCombo(st, u, unit(a.partner)!, t);
      else C.useArt(st, u, t);
    }
    else if (a.type === 'skill') C.doHeal(st, u, unit(a.target!)!);
    else if (a.type === 'item') C.usePotion(st, u);
    else if (a.type === 'seize') st.seized = true;
    else if (a.type === 'supply') {
      // 荷馬車からの補給。戦闘ごとの回数は荷馬車が持つ(supplies)。乱数は使わない
      const w = supplier(u.x, u.y)!, amt = Math.min(w.supplyHeal ?? 0, u.maxhp - u.hp);
      u.hp += amt; w.supplies = (w.supplies ?? 0) - 1;
      st.log.push({ type: 'supply', t: st.turn, unit: u.uid, from: w.uid, amt });
    }
    return finish(u, a.type === 'skill' ? 'heal' : a.type === 'item' ? 'potion' : a.type, moved);
  }

  function legalActions(): Command[] {
    if (st.result || st.phase !== 'player') return [];
    if (wait) { const m = unit(wait.mover)!; return C.cantoTiles(st, m).map((to) => ({ type: 'canto' as const, unit: m.uid, to })); }
    const out: Command[] = [];
    for (const u of C.alive(st, 'player')) {
      if (u.acted) continue;
      const foes = C.alive(st, 'enemy');
      for (const n of C.reachable(st, u).values()) {
        if (!C.canStop(st, u, n.x, n.y)) continue;
        const to = { x: n.x, y: n.y };
        if (C.artOf(u)) {
          for (const t of C.artTargets(st, u, n.x, n.y))
            out.push({ type: 'art', unit: u.uid, to, target: t.uid });
          const enemies = C.comboTargets(st, u, n.x, n.y);
          if (enemies.length) for (const p of C.comboPartners(st, u, n.x, n.y))
            for (const t of enemies) out.push({ type: 'art', unit: u.uid, to, partner: p.uid, target: t.uid });
        }
        for (const o of C.techOptions(st, u, n.x, n.y))
          for (const q of o.picks)
            out.push({ type: 'art', unit: u.uid, to, tech: o.def.id, ...(o.partner ? { partner: o.partner.uid } : {}), ...(q.unit ? { target: q.unit.uid } : {}), pick: { x: q.x, y: q.y } });
        if (u.weapon.type === 'staff') for (const t of C.healTargets(st, u, n.x, n.y)) out.push({ type: 'skill', unit: u.uid, to, target: t.uid });
        else for (const e of foes) if (C.inRange(u.weapon, C.dist(n.x, n.y, e.x, e.y))) out.push({ type: 'attack', unit: u.uid, to, target: e.uid });
        if (u.potions! > 0 && u.hp < u.maxhp) out.push({ type: 'item', unit: u.uid, to });
        if (u.hp < u.maxhp && supplier(n.x, n.y)) out.push({ type: 'supply', unit: u.uid, to });
        if (at(u, to, () => C.canSeize(st, u))) out.push({ type: 'seize', unit: u.uid, to });
        out.push({ type: 'wait', unit: u.uid, to });
      }
    }
    out.push({ type: 'endPhase' });
    return out;
  }

  function view(): BattleView {
    return deepFreeze({
      battleId: extra.battleId, chapterId: extra.chapterId, ruleset: 'lab',
      round: st.turn, phase: st.phase === 'player' ? 'ally' : 'enemy',
      result: st.result ? RESULT[st.result] ?? 'timeout' : null, outcome: st.result ? `${st.stage.objective}:${st.result}` : null,
      width: st.w, height: st.h, tiles,
      units: st.units.map((u) => ({ id: u.uid, side: u.team === 'enemy' ? 'enemy' as const : 'ally' as const, name: u.name, x: u.x, y: u.y, hp: u.hp, maxHp: u.maxhp, onField: u.alive, acted: u.acted, detail: clone(u) as unknown as Record<string, unknown> })),
      pendingMove: null, prompt: null,
      flags: { bossDefeated: st.bossDefeated, seized: !!st.seized }, counters: {},
      canUndo: false,
    });
  }

  return {
    battleId: extra.battleId, chapterId: extra.chapterId, ruleset: 'lab',
    view, legalActions, apply,
    check(cmd) { const reason = why(cmd); return reason ? { ok: false, reason } : { ok: true }; },
    reachable(id): ReachCell[] {
      const u = unit(id); if (!u || !u.alive) return [];
      const reach = C.reachable(st, u);
      return [...reach.values()].filter((n) => C.canStop(st, u, n.x, n.y)).map((n) => ({ x: n.x, y: n.y, path: C.pathTo(reach, n.x, n.y) }));
    },
    predict(cmd) {
      if (why(cmd)) return null; // 合法な操作にだけ予測を返す
      if (cmd.type === 'art' && cmd.tech !== undefined) return predictTech(cmd);
      const u = unit(cmd.unit), t = cmd.target ? unit(cmd.target) : undefined;
      if (!u || !t) return null;
      const to = cmd.to ?? { x: u.x, y: u.y };
      if (cmd.type === 'art') return at(u, to, () => {
        const def = C.artOf(u)!;
        const preview: ArtPreview = { name: def.name, changes: [] };
        const change = (v: Unit, delta: number) => preview.changes.push({
          unit: v.uid, hp: v.hp, remaining: Math.min(v.maxhp, Math.max(0, v.hp + delta)),
        });
        const heal = !cmd.partner && def.id === 'sanctuary';
        if (cmd.partner) {
          const p = unit(cmd.partner)!;
          preview.name = C.comboNameOf(u, p);
          const f = C.comboForecast(st, u, p, t);
          change(t, -f.a.dmg - (f.a.dmg < t.hp ? f.b.dmg : 0));
        } else if (heal) {
          for (const v of C.alive(st, 'player'))
            if (v.hp < v.maxhp && C.dist(u.x, u.y, v.x, v.y) <= ART_AREA)
              change(v, Math.ceil(v.maxhp * SANCTUARY_RATE));
        } else if (def.target === 'enemy') {
          for (const v of [t, ...C.artSplash(st, u, t)]) {
            const f = C.artForecast(st, u, v);
            change(v, -f.a.dmg);
            if (v === t && f.d && f.a.dmg < t.hp) preview.counter = f.d;
          }
        }
        const remaining = preview.changes.find(v => v.unit === t.uid)?.remaining ?? t.hp;
        return { heal, amount: Math.abs(t.hp - remaining), remaining, bonus: null, art: preview };
      });
      if (cmd.type === 'skill') { const amount = Math.min(C.healAmount(u), t.maxhp - t.hp); return { heal: true, amount, remaining: t.hp + amount, bonus: null }; }
      if (cmd.type !== 'attack') return null;
      const f = C.forecast(st, u, t, to.x, to.y);
      return { heal: false, amount: f.a.dmg, remaining: Math.max(0, t.hp - f.a.dmg), bonus: null, detail: f };
    },
    threatCells() { return [...C.dangerZone(st)]; },
    canto() { if (!wait) return null; const m = unit(wait.mover)!; return { unit: m.uid, tiles: C.cantoTiles(st, m) }; },
    snapshot(): Snapshot {
      const state: LabSaved = { stageIdx: st.stageIdx, turn: st.turn, phase: st.phase, units: st.units, bossDefeated: st.bossDefeated, log: st.log, eseq: st.eseq, seized: st.seized, result: st.result, meta: st.meta, guard, ...{ turnLimit: extra.turnLimit, chapterId: extra.chapterId, battleId: extra.battleId }, ...(wait ? { canto: wait } : {}) };
      return { schema: 1, battleId: extra.battleId, ruleset: 'lab', defHash, rng: { seed: st.seed, state: st.rng.getState() }, state: clone(state) };
    },
    raw: () => st,
  };
}

export function createLabBattle(engine: Engine, opts: LabBattleOptions): LabBattle {
  if (!engine.data.STAGES[opts.stage]) throw new Error(`戦闘番号 ${opts.stage} がない`);
  const st = engine.core.createBattle(opts.stage, opts.roster, opts.seed);
  engine.lab.begin(st, opts.roster, opts.mode ?? 'api');
  return build(engine, st, { guard: 0, turnLimit: opts.turnLimit ?? TURN_GUARD, chapterId: opts.chapterId ?? `lab-ch${opts.stage + 1}`, battleId: opts.battleId ?? `lab-st${opts.stage + 1}` });
}

/** 保存した途中状態から再開する。乱数も保存時の続きから出る */
export function restoreLabBattle(engine: Engine, snapshot: Snapshot): LabBattle {
  if (snapshot.schema !== 1 || snapshot.ruleset !== 'lab') throw new Error('lab ルールセットのスナップショットではありません');
  const s = clone(snapshot.state as LabSaved), stage = engine.data.STAGES[s.stageIdx];
  if (!stage) throw new Error(`戦闘番号 ${s.stageIdx} がない`);
  const rng = makeRng(snapshot.rng.seed); rng.setState(snapshot.rng.state);
  const st: BattleState = { stageIdx: s.stageIdx, stage, turn: s.turn, phase: s.phase, units: s.units, bossDefeated: s.bossDefeated, w: stage.map[0].length, h: stage.map.length, seed: snapshot.rng.seed, rng, log: s.log, eseq: s.eseq };
  if (s.seized !== undefined) st.seized = s.seized;
  if (s.result !== undefined) st.result = s.result;
  if (s.meta !== undefined) st.meta = s.meta;
  const b = build(engine, st, { guard: s.guard, turnLimit: s.turnLimit, chapterId: s.chapterId, battleId: s.battleId, ...(s.canto ? { canto: s.canto } : {}) });
  if (b.snapshot().defHash !== snapshot.defHash) throw new Error('スナップショットの設定が現在の設定と違います');
  return b;
}
