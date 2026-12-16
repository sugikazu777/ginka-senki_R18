/**
 * LAB 原本と共通エンジンの一致検査の共通部品(検証専用)。
 *
 * - loadReference(): 原本の js/data.js・config.js・core.js・lab.js を、隔離した実行環境に読み込んで S を返す
 * - loadPort(): 共通エンジンに互換層をかぶせた S を返す
 * - playBattle()/playCampaign(): 同じ手順(疑似乱数で選ぶ合法手)で両方の S を動かし、途中経過と結果を文字列にする
 *
 * 操作の選択には戦闘用とは別の乱数を使う。選択は S.core の計算結果(移動範囲・射程・予測)に依存するので、
 * どこかの計算が1つでも違えば、その後の展開とログが食い違う。
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { createLegacyGlobal } from '../compat/legacy-global.ts';

/* eslint-disable @typescript-eslint/no-explicit-any */
type S = any;
const here = path.dirname(fileURLToPath(import.meta.url));
export const REF_DIR = path.resolve(here, '../reference/lab-v0.2.0');
export const ENGINE_DATA_DIR = path.resolve(here, '../../../src/engine/data/lab');
export const CONFIG_FILES = ['ginka_patch_v3_fable_020.json', 'ginka_patch_v5_challenge.json'];

export function loadReference(directory = REF_DIR): S {
  const sandbox: Record<string, unknown> = { console };
  vm.createContext(sandbox);
  // data_ext.js は LAB v0.4.0 から(第7話〜の追加データ)。v0.2.0 の原本には無い
  for (const f of ['data', 'data_ext', 'config', 'core', 'lab']) {
    const file = path.join(directory, 'js', f + '.js');
    if (f === 'data_ext' && !fs.existsSync(file)) continue;
    vm.runInContext(fs.readFileSync(file, 'utf8'), sandbox, { filename: file });
  }
  return (sandbox as any).SRPG;
}
export const loadPort = (): S => createLegacyGlobal();

export function readConfig(name: string, dir = path.join(REF_DIR, 'configs')): any {
  const raw = JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8').replace(/^﻿/, ''));
  return raw.config && raw.kind ? raw.config : raw;
}

/** 大盾の、共通エンジンだけにある設定(magicChance・adjDef・adjRes。2026-12-16 から ginka_v7・v8 のフィオナが使う)。
 *  凍結した LAB 自身の戦闘コードはこれを知らないので、LAB と照合する時はこの3つを外した設定で比べる。
 *  この3つの働きは tests/engine-shield-magic.test.ts で確かめる */
export const ENGINE_ONLY_SHIELD_KEYS = ['magicChance', 'adjDef', 'adjRes'] as const;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function legacyComparable<T extends { chars?: Record<string, any> }>(cfg: T): T {
  const o = JSON.parse(JSON.stringify(cfg));
  for (const c of Object.values(o.chars ?? {}) as any[]) if (c?.passive?.id === 'shield') for (const k of ENGINE_ONLY_SHIELD_KEYS) delete c.passive[k];
  return o;
}

/** 操作の選択用の乱数(戦闘の乱数とは別) */
function chooser(seed: number) {
  let a = (seed >>> 0) || 1;
  const next = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return { next, int: (n: number) => Math.floor(next() * n), pick: <T>(arr: T[]): T => arr[Math.floor(next() * arr.length)] };
}

const unitDump = (u: any) => [u.uid, u.team, u.lv, u.exp, u.hp, u.maxhp, u.pow, u.skl, u.spd, u.def, u.res, u.mov, u.x, u.y, u.alive, u.acted, u.ai || '', u.potions === undefined ? '' : u.potions, u.weapon.name, u.weapon.rmin, u.weapon.rmax, u.weapon.crmin, u.weapon.crmax, !!u.zoc, !!u.armor, !!u.boss, !!u.lord, u.passive ? JSON.stringify(u.passive) : ''].join('|');
const reachDump = (reach: Map<string, any>) => [...reach.values()].map((n) => `${n.x},${n.y}:${n.cost}:${n.prev}`).join(' ');

/**
 * 堅実に進める味方フェイズ(検査用の簡単な方針。乱数は使わない)。
 * でたらめな操作だけでは後半の章で勝てず、制圧・ボス撃破・長い戦闘を踏めないので、こちらも併用する。
 */
function steadyPlayerTurn(Sx: S, st: any, trace: string[]) {
  const C = Sx.core;
  const us = C.alive(st, 'player').slice().sort((a: any, b: any) => Number(a.weapon.type === 'staff') - Number(b.weapon.type === 'staff') || b.def - a.def);
  for (const u of us) {
    if (!u.alive || C.outcome(st)) continue;
    const x0 = u.x, y0 = u.y;
    const done = (kind: string) => C.endAction(st, u, kind, u.x !== x0 || u.y !== y0);
    const reach = C.reachable(st, u);
    trace.push(`R ${u.uid} ${reachDump(reach)}`);
    const stops = [...reach.values()].filter((n: any) => C.canStop(st, u, n.x, n.y));
    const danger = C.dangerZone(st), lord = C.lord(st);
    const risk = (n: any) => (danger.has(C.key(n.x, n.y)) ? 1 : 0);
    // 制圧できるなら制圧する
    if (st.stage.objective === 'seize') {
      const t = stops.find((n: any) => C.terrain(st, n.x, n.y).id === 'throne');
      if (t) { u.x = t.x; u.y = t.y; if (C.canSeize(st, u)) { st.seized = true; done('seize'); continue; } u.x = x0; u.y = y0; }
    }
    if (u.weapon.type === 'staff') {
      let best: any = null;
      for (const n of stops) for (const a of C.healTargets(st, u, n.x, n.y)) {
        const sc = (a.maxhp - a.hp) - risk(n) * 4 - n.cost * 0.01;
        if (a.maxhp - a.hp >= 5 && (!best || sc > best.sc)) best = { sc, n, a };
      }
      if (best) { u.x = best.n.x; u.y = best.n.y; const r = C.doHeal(st, u, best.a); trace.push(`H ${u.uid}>${best.a.uid} ${r.amt} ${r.exp.amt}/${r.exp.ups.length}`); done('heal'); continue; }
      let bt: any = null, bd = 1e9;
      for (const n of stops) { const d = Math.abs(C.dist(n.x, n.y, lord.x, lord.y) - 2) + risk(n) * 5 + n.cost * 0.01; if (d < bd) { bd = d; bt = n; } }
      if (bt) { u.x = bt.x; u.y = bt.y; }
      done('wait'); continue;
    }
    if (u.potions > 0 && u.hp < u.maxhp * 0.4) { trace.push(`P ${u.uid} ${C.usePotion(st, u)}`); done('potion'); continue; }
    let best: any = null;
    for (const n of stops) for (const e of C.alive(st, 'enemy')) {
      if (!C.inRange(u.weapon, C.dist(n.x, n.y, e.x, e.y))) continue;
      const f = C.forecast(st, u, e, n.x, n.y), hits = f.a.double ? 2 : 1;
      const expd = (f.a.dmg * hits * f.a.hit) / 100; if (expd <= 0) continue;
      const kill = f.a.dmg * hits >= e.hp ? f.a.hit / 100 : 0;
      let sc = expd + 30 * kill + (e.boss ? 4 : 0) - risk(n) * (u.hp < u.maxhp * 0.5 ? 6 : 1) - n.cost * 0.01;
      if (f.d) { const cd = f.d.dmg * (f.d.double ? 2 : 1); sc -= (cd * f.d.hit) / 100 * 0.6; if (cd >= u.hp && kill < 1) sc -= 50; }
      if (!best || sc > best.sc) best = { sc, n, e };
    }
    if (best && best.sc > 0) {
      u.x = best.n.x; u.y = best.n.y;
      trace.push(`F ${u.uid}>${best.e.uid} ${JSON.stringify(C.forecast(st, u, best.e))}`);
      const r = C.resolveCombat(st, u, best.e);
      trace.push(`C ${r.events.map((ev: any) => `${ev.role}:${ev.hit}:${ev.crit}:${ev.shield}:${ev.dmg}:${ev.tgtHp}:${!!ev.kill}`).join(',')} ${r.exp ? `${r.exp.amt}/${r.exp.ups.length}` : '-'}`);
      done('attack'); continue;
    }
    // 目的地へ進む: 制圧の話でボスを倒した後は玉座、防衛は持ち場、それ以外は最寄りの敵
    let goal: any = null;
    if (st.stage.objective === 'seize' && st.bossDefeated && (u.lord || !lord.alive)) { for (let y = 0; y < st.h; y++) for (let x = 0; x < st.w; x++) if (C.terrain(st, x, y).id === 'throne') goal = { x, y }; }
    if (!goal && st.stage.objective !== 'survive') {
      const field = C.reachable(st, u, { unlimited: true, ignoreUnits: true }); let td = 1e9;
      for (const e of C.alive(st, 'enemy')) { const n = field.get(C.key(e.x, e.y)); if (n && n.cost < td) { td = n.cost; goal = e; } }
    }
    if (goal) {
      const fromT = C.reachable(st, { x: goal.x, y: goal.y, mov: 999, team: 'player', armor: u.armor }, { unlimited: true, ignoreUnits: true });
      let bt: any = null, bd = 1e9;
      for (const n of stops) { const f = fromT.get(C.key(n.x, n.y)); if (!f) continue; const v = f.cost + risk(n) * (u.armor ? 0.5 : 2) + n.cost * 0.001; if (v < bd) { bd = v; bt = n; } }
      if (bt) { u.x = bt.x; u.y = bt.y; }
    }
    done('wait');
  }
}

/** 疑似乱数で合法手を選ぶ味方フェイズ。trace に途中の計算結果を残す */
function randomPlayerTurn(Sx: S, st: any, ch: ReturnType<typeof chooser>, trace: string[]) {
  const C = Sx.core;
  const order = C.alive(st, 'player').slice();
  for (let i = order.length - 1; i > 0; i--) { const j = ch.int(i + 1); [order[i], order[j]] = [order[j], order[i]]; }
  for (const u of order) {
    if (!u.alive || C.outcome(st)) continue;
    const x0 = u.x, y0 = u.y;
    const reach = C.reachable(st, u);
    trace.push(`R ${u.uid} ${reachDump(reach)}`);
    const stops = [...reach.values()].filter((n: any) => C.canStop(st, u, n.x, n.y));
    // 行動できるマスを優先して選ぶ(攻撃・回復・制圧が起きやすいようにする)
    const scored = stops.map((n: any) => {
      const foes = u.weapon.type === 'staff' ? [] : C.alive(st, 'enemy').filter((e: any) => C.inRange(u.weapon, C.dist(n.x, n.y, e.x, e.y)));
      const heals = C.healTargets(st, u, n.x, n.y);
      const throne = C.terrain(st, n.x, n.y).id === 'throne';
      return { n, foes, heals, throne };
    });
    const active = scored.filter((s: any) => s.foes.length || s.heals.length || s.throne);
    const sel = active.length && ch.next() < 0.75 ? ch.pick(active) as any : ch.pick(scored) as any;
    u.x = sel.n.x; u.y = sel.n.y;
    const moved = u.x !== x0 || u.y !== y0;
    const acts: string[] = ['wait'];
    if (sel.foes.length) acts.push('attack', 'attack', 'attack');
    if (sel.heals.length) acts.push('heal', 'heal');
    if (u.potions > 0 && u.hp < u.maxhp) acts.push('potion');
    if (C.canSeize(st, u)) acts.push('seize', 'seize', 'seize');
    const act = ch.pick(acts);
    if (act === 'attack') {
      const e: any = ch.pick(sel.foes);
      trace.push(`F ${u.uid}>${e.uid} ${JSON.stringify(C.forecast(st, u, e))}`);
      const r = C.resolveCombat(st, u, e);
      trace.push(`C ${r.events.map((ev: any) => `${ev.role}:${ev.hit}:${ev.crit}:${ev.shield}:${ev.dmg}:${ev.tgtHp}:${!!ev.kill}`).join(',')} ${r.exp ? `${r.exp.amt}/${r.exp.ups.length}` : '-'}`);
    } else if (act === 'heal') {
      const t: any = ch.pick(sel.heals);
      const r = C.doHeal(st, u, t);
      trace.push(`H ${u.uid}>${t.uid} ${r.amt} ${r.exp.amt}/${r.exp.ups.length}`);
    } else if (act === 'potion') trace.push(`P ${u.uid} ${C.usePotion(st, u)}`);
    else if (act === 'seize') st.seized = true;
    C.endAction(st, u, act, moved);
  }
}

export interface BattleDump { result: string; turns: number; text: string }

/** 1戦闘を最後まで進め、途中経過と結果を文字列にして返す */
export function playBattle(Sx: S, stageIdx: number, roster: any[], seed: number, chooserSeed: number): { st: any; dump: BattleDump } {
  const C = Sx.core, L = Sx.lab, ch = chooser(chooserSeed), trace: string[] = [];
  const steady = chooserSeed % 3 !== 0; // 3戦に2戦は堅実な方針、1戦は疑似乱数の合法手
  const st = C.createBattle(stageIdx, roster, seed);
  L.begin(st, roster, 'parity');
  trace.push('U0 ' + st.units.map(unitDump).join(' ; '));
  trace.push(`O ${C.objectiveText(st)} / ${C.loseText()} / tier ${C.tierFor(stageIdx)}`);
  let result: string | null = null;
  for (let guard = 0; guard < 60 && !result; guard++) {
    trace.push(`D${st.turn} ${[...C.dangerZone(st)].join(' ')}`);
    trace.push(`Z${st.turn} ${[...C.zocTiles(st, 'enemy')].join(' ')}`);
    if (steady) steadyPlayerTurn(Sx, st, trace); else randomPlayerTurn(Sx, st, ch, trace);
    result = C.outcome(st); if (result) break;
    trace.push('PH ' + C.startPhase(st, 'enemy').map((h: any) => `${h.unit.uid}+${h.amt}`).join(','));
    for (const e of C.alive(st, 'enemy')) {
      if (!e.alive) continue;
      const p = C.planEnemy(st, e);
      trace.push(`E ${e.uid} ${p.x},${p.y} ${p.target ? p.target.uid : '-'} ${p.path.map((q: any) => q.x + ',' + q.y).join('>')}`);
      e.x = p.x; e.y = p.y;
      if (p.target) C.resolveCombat(st, e, p.target);
      result = C.outcome(st); if (result) break;
    }
    if (result) break;
    st.turn++;
    trace.push('RF ' + C.spawnReinforcements(st).map(unitDump).join(' ; '));
    trace.push('PH ' + C.startPhase(st, 'player').map((h: any) => `${h.unit.uid}+${h.amt}`).join(','));
    result = C.outcome(st);
  }
  C.finish(st, result || 'timeout');
  const next = [st.rng(), st.rng()]; // 乱数の消費数が同じなら、次に出る値も同じになる
  const agg = L.aggregate(st);
  const text = [
    `result ${st.result} turn ${st.turn} seed ${st.seed}`,
    'LOG ' + JSON.stringify(st.log),
    'U1 ' + st.units.map(unitDump).join(' ; '),
    'RNG ' + next.join(','),
    'AGG ' + JSON.stringify(agg),
    'NOW ' + JSON.stringify(L.rosterNow(st)),
    ...trace,
  ].join('\n');
  return { st, dump: { result: st.result, turns: st.turn, text } };
}

/** 章別(標準ロスター)で1戦闘 */
export function playChapter(Sx: S, stageIdx: number, seed: number, chooserSeed: number): BattleDump {
  return playBattle(Sx, stageIdx, Sx.core.standardRoster(stageIdx), seed, chooserSeed).dump;
}

/** 通し(第1話から、勝った場合だけ引き継ぎ)。各戦闘の文字列と、引き継ぎ後のロスターを返す */
export function playCampaign(Sx: S, baseSeed: number, trial: number): string {
  const C = Sx.core, roster: any[] = [], out: string[] = [];
  const seedFor = (t: number, stage: number) => (Math.imul(baseSeed | 0, 1000003) + t * 101 + stage * 7919) >>> 0;
  for (let idx = 0; idx < Sx.STAGES.length; idx++) {
    out.push('JOIN ' + C.joinRoster(roster, idx).join(','));
    const { st, dump } = playBattle(Sx, idx, roster, seedFor(trial, idx), seedFor(trial, idx) ^ 0x5bd1e995);
    out.push(dump.text);
    if (st.result !== 'win') break;
    C.syncRoster(st, roster);
    out.push('ROSTER ' + JSON.stringify(roster));
  }
  return out.join('\n');
}

/** 設定を適用した直後の実行時データを文字列にする(原本にしかない会話文は比べない) */
export function dataDump(Sx: S): string {
  const strip = (o: any, ks: string[]) => { const c = { ...o }; for (const k of ks) delete c[k]; return c; };
  return JSON.stringify({
    CFG: Sx.CFG, ORDER: Sx.CHAR_ORDER, CHARS: Sx.CHARS, CLASSES: Sx.ENEMY_CLASSES,
    BOSSES: Object.fromEntries(Object.entries(Sx.BOSSES).map(([k, b]) => [k, strip(b, ['pre', 'death'])])),
    STAGES: Sx.STAGES.map((s: any) => strip(s, ['intro', 'outro'])),
    STD: Sx.STAGES.map((_: any, i: number) => Sx.core.standardRoster(i)),
    TERRAIN: Sx.TERRAIN, WEAPONS: Sx.WEAPONS, KEYS: Sx.STAT_KEYS, NAMES: Sx.STAT_NAMES, W: Sx.MAP_W, H: Sx.MAP_H,
  });
}

/** 文字列どうしの最初の食い違いを、読める形で返す(一致なら null) */
export function firstDiff(a: string, b: string): string | null {
  if (a === b) return null;
  const la = a.split('\n'), lb = b.split('\n');
  for (let i = 0; i < Math.max(la.length, lb.length); i++) {
    if (la[i] !== lb[i]) {
      const x = la[i] ?? '(なし)', y = lb[i] ?? '(なし)';
      let k = 0; while (k < x.length && k < y.length && x[k] === y[k]) k++;
      return `行 ${i + 1} の ${k} 文字目から違う\n  原本: …${x.slice(Math.max(0, k - 60), k + 120)}\n  移植: …${y.slice(Math.max(0, k - 60), k + 120)}`;
    }
  }
  return '長さが違う';
}
