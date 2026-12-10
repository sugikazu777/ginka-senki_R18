/**
 * 第1話リリアルートのフラグ(台本 v2)。
 *
 * 戦闘(src/campaign/field.ts)と ADV(pre-road / post-road / lilia-light)が同じ形で読み書きする。
 * 保存先は第1話の進行データ(Progress.routeFlags)。progress.ts の store() が、
 * 旧キー(ginka.ep01.v1)とキャンペーン状態(章 ep01 の adv)の両方へ書く。
 *
 * DOM・localStorage には依存しない(URL の文字列だけを受け取る)。
 */
export type RouteFlags = {
  /** 戦闘中、リリアのHPが初めて最大HPの半分未満になった */
  liliaWounded: boolean;
  /** リリアが自分の傷薬を使った */
  liliaPotion: boolean;
  /** 荷馬車から補給を受けた人 */
  suppliedBy: 'lilia' | 'mina' | null;
  /** 敵が荷馬車を一度でも攻撃した */
  wagonHit: boolean;
  /** 荷馬車のHPが0になった */
  wagonLost: boolean;
  /** ミーナが敵の攻撃範囲内で行動を終えた */
  minaRash: boolean;
  /** 頭目の砦での回復を従者が指摘した */
  servantSpotted: boolean;
  /** 戦闘中のリリアの最低HP */
  liliaMinHp: number | null;
  /** 手入れ室での選択 */
  choice: 'A' | 'B' | null;
};
export type FlagName = keyof RouteFlags;

export const defaultRouteFlags = (): RouteFlags => ({
  liliaWounded: false, liliaPotion: false, suppliedBy: null, wagonHit: false, wagonLost: false,
  minaRash: false, servantSpotted: false, liliaMinHp: null, choice: null,
});
const NAMES = Object.keys(defaultRouteFlags()) as FlagName[];
/** 戦闘が立てるフラグ(戦闘をやり直す時に初期値へ戻す。choice は ADV のものなので含めない) */
export const BATTLE_FLAGS: readonly FlagName[] = NAMES.filter((n) => n !== 'choice');
const isFlag = (name: string): name is FlagName => (NAMES as string[]).includes(name);

/** 保存データなどから読んだ値を、正しい形のフラグにする(形の合わない項目は初期値) */
export function normalizeRouteFlags(value: unknown): RouteFlags {
  const out = defaultRouteFlags(), v = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  for (const k of ['liliaWounded', 'liliaPotion', 'wagonHit', 'wagonLost', 'minaRash', 'servantSpotted'] as const) if (typeof v[k] === 'boolean') out[k] = v[k] as boolean;
  if (v.suppliedBy === 'lilia' || v.suppliedBy === 'mina') out.suppliedBy = v.suppliedBy;
  if (typeof v.liliaMinHp === 'number' && Number.isFinite(v.liliaMinHp)) out.liliaMinHp = v.liliaMinHp;
  if (v.choice === 'A' || v.choice === 'B') out.choice = v.choice;
  return out;
}

/**
 * URL の ?flags= を読む(確認用)。パラメータが無ければ null。
 * 例: ?flags=liliaWounded,liliaPotion,choice=B  /  ?flags=(空)は「全部初期値」。
 * 書かなかったフラグは初期値になる(保存データの値は使わない)。
 */
export function flagOverride(search: string): RouteFlags | null {
  const raw = new URLSearchParams(search).get('flags');
  if (raw === null) return null;
  const given: Record<string, unknown> = {};
  for (const part of raw.split(',').map((s) => s.trim()).filter(Boolean)) {
    const [name, value] = part.split('=');
    if (!isFlag(name)) { console.warn('?flags= に知らないフラグ名: ' + name); continue; }
    given[name] = value === undefined || value === 'true' ? true : value === 'false' ? false : name === 'liliaMinHp' ? Number(value) : value;
  }
  return normalizeRouteFlags(given);
}

// ---------- 表示条件 ----------
// 記法: フラグ名、!、||、&&、括弧、名前==値(suppliedBy==lilia、choice==A など)
type Token = { t: 'id' | 'op'; v: string };
function tokens(expr: string): Token[] {
  const out: Token[] = [];
  const re = /\s*(?:(\|\||&&|==|!|\(|\))|([A-Za-z_][A-Za-z0-9_]*)|(\S))/gy;
  for (let m; (m = re.exec(expr)) && m[0] !== '';) {
    if (m[3]) throw new Error(`表示条件「${expr}」に使えない文字: ${m[3]}`);
    out.push(m[1] ? { t: 'op', v: m[1] } : { t: 'id', v: m[2] });
  }
  return out;
}
/** 表示条件を評価する。空・未指定は常に真。知らないフラグ名や書式の誤りは例外 */
export function evaluateWhen(expr: string | null | undefined, flags: RouteFlags): boolean {
  if (!expr || !expr.trim()) return true;
  const ts = tokens(expr);
  let i = 0;
  const peek = (v: string) => ts[i]?.t === 'op' && ts[i].v === v;
  const fail = (): never => { throw new Error(`表示条件「${expr}」を読めません`); };
  function atom(): boolean {
    const tk = ts[i++];
    if (!tk) return fail();
    if (tk.t === 'op') {
      if (tk.v === '!') return !atom();
      if (tk.v === '(') { const v = or(); if (!peek(')')) fail(); i++; return v; }
      return fail();
    }
    if (!isFlag(tk.v)) throw new Error(`表示条件「${expr}」に知らないフラグ名: ${tk.v}`);
    const value = flags[tk.v];
    if (peek('==')) { i++; const rhs = ts[i++]; if (!rhs || rhs.t !== 'id') return fail(); return String(value) === rhs.v; }
    return !!value;
  }
  function and(): boolean { let v = atom(); while (peek('&&')) { i++; const r = atom(); v = v && r; } return v; }
  function or(): boolean { let v = and(); while (peek('||')) { i++; const r = and(); v = v || r; } return v; }
  const result = or();
  if (i !== ts.length) fail();
  return result;
}

/** いまのフラグで実際に流れる行の番号(確認・テスト用)。読めない表示条件があれば例外 */
export function visibleRows(rows: readonly { no: number | string; when?: string }[], flags: RouteFlags): (number | string)[] {
  return rows.filter((row) => evaluateWhen(row.when, flags)).map((row) => row.no);
}
