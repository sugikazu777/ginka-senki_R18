/**
 * 奥義・合体奥義の改訂版(ART2。LAB の実験ルール rules.art2 / rules.combo2)。
 * 仕様は lab/ginka-slg-lab-v0.3.0/docs/ART2.md。旧版(arts.ts の rules.art / rules.combo)はそのまま残し、
 * 改訂版の項目が無い設定では、ここの処理は一切通らない(戦闘の結果も乱数の使い方も変わらない)。
 *
 * 倍率・範囲・回数は今回の実験の初期値。端数は今までの奥義と同じく切り捨て(回復は切り上げ)。
 */
import type { ArtId } from './arts';

/** 改訂版の技の ID。個人奥義は旧版の ID を元にし、合体奥義は C01〜C15 */
export type Tech2Id = 'rally' | 'meteor2' | 'sanctuary' | 'bulwark2' | 'inferno2' | 'camellia2'
  | 'C01' | 'C02' | 'C03' | 'C04' | 'C05' | 'C06' | 'C07' | 'C08' | 'C09' | 'C10' | 'C11' | 'C12' | 'C13' | 'C14' | 'C15';
/** 選ぶもの: enemy=敵1体 / ally=味方1人 / tile=マス(敵のいないマスも可) / self=選ばない(発動者・起点の人) */
export type Tech2Pick = 'enemy' | 'ally' | 'tile' | 'self';
/** 技の分類(集計・画面の色分け用) */
export type Tech2Group = 'attack' | 'heal' | 'guard' | 'support';

export interface Tech2Def {
  id: Tech2Id; name: string; desc: string; pick: Tech2Pick; group: Tech2Group;
  /** 合体奥義だけ: 2人のキャラクターID */
  pair?: [string, string];
  /** 合体奥義だけ: 射程の起点になる人(発動の操作をどちらがしても変わらない) */
  origin?: string;
}

/** 再移動できる移動力(流星一閃・風舞う紅椿) */
export const CANTO_MOV = 2;
/** 範囲回復・範囲の届く距離(銀花の号令・聖域の祈り・白百合の聖域・椿の見守る庭) */
export const AREA2 = 2;
/** 紅蓮の魔方陣のダメージ倍率 */
export const INFERNO2_RATE = 0.7;
/** 紅椿(構え)の確定回避の上限。0 = 敵フェイズ中は無制限(R3)。rules.camelliaCap で 1(R1)・2(R2)に変えられる */
export const CAMELLIA_CAP_DEFAULT = 0;

/** 個人奥義(改訂版)。旧版の奥義 ID から引く */
export const ART2: Record<ArtId, Tech2Def> = {
  rally: { id: 'rally', name: '銀花の号令', pick: 'ally', group: 'support', desc: '2マス以内の行動済みの味方1人を、もう一度行動させる(自分は対象外。対象の奥義は戻らない)' },
  meteor: { id: 'meteor2', name: '流星一閃', pick: 'enemy', group: 'attack', desc: '射程1〜4の敵1体に、通常の100%のダメージ。必ず当たり、反撃・必殺・追撃なし。攻撃後に移動力2まで再移動できる' },
  sanctuary: { id: 'sanctuary', name: '聖域の祈り', pick: 'self', group: 'heal', desc: '2マス以内の味方全員(自分を含む)のHPを、最大HPの50%回復する。範囲にHPの減った味方がいる時だけ' },
  bulwark: { id: 'bulwark2', name: '不落の白百合', pick: 'self', group: 'guard', desc: '次の敵フェイズの終わりまで、隣の味方への敵の攻撃をすべて代わりに受け、大盾が必ず発動する(反撃は反撃射程に入っている時だけ)' },
  inferno: { id: 'inferno2', name: '紅蓮の魔方陣', pick: 'tile', group: 'attack', desc: '射程内のマス(敵がいなくてもよい)を中心に、その上下左右の5マスの敵全員に通常の70%の魔法ダメージ。必ず当たり、反撃・必殺・追撃なし' },
  camellia: { id: 'camellia2', name: '紅椿', pick: 'self', group: 'guard', desc: '構え。次の敵フェイズの終わりまで、反撃できる距離から受ける攻撃を必ず回避し、最初の反撃が必ず必殺になる' },
};

const C = (id: Tech2Id, a: string, b: string, origin: string, name: string, pick: Tech2Pick, group: Tech2Group, desc: string): Tech2Def => ({ id, pair: [a, b], origin, name, pick, group, desc });
/** 合体奥義(改訂版)15種 */
export const COMBO2: Tech2Def[] = [
  C('C01', 'lilia', 'mina', 'mina', '銀花流星', 'enemy', 'attack', 'ミーナが射程1〜4の敵に100%の射撃。リリアが相手の隣へ踏み込み、150%の斬撃'),
  C('C02', 'lilia', 'eris', 'lilia', '祈りの剣', 'enemy', 'support', 'リリアが150%の攻撃。エリスがリリアを全回復し、リリアはもう一度行動できる'),
  C('C03', 'lilia', 'fiona', 'lilia', '白銀の誓剣', 'enemy', 'guard', 'リリアが150%、フィオナが100%の攻撃。次の敵フェイズの終わりまで、フィオナが隣のリリアをかばい、大盾が必ず発動する'),
  C('C04', 'lilia', 'serena', 'lilia', '紅銀の閃光', 'enemy', 'attack', 'リリアが150%の攻撃。続けて、相手のいたマスを中心とする十字の範囲に、セレナが80%の魔法攻撃'),
  C('C05', 'lilia', 'rosa', 'lilia', '双花の剣舞', 'enemy', 'attack', 'リリアとローザが交互に2回ずつ、75%の攻撃を計4回'),
  C('C06', 'mina', 'eris', 'mina', '花露の便り', 'ally', 'heal', 'ミーナから1〜5マスの味方1人を全回復し、その上下左右の味方を最大HPの50%回復する'),
  C('C07', 'mina', 'fiona', 'mina', '盾越しの流星', 'enemy', 'attack', 'ミーナが射程2〜6の敵に180%の狙撃'),
  C('C08', 'mina', 'serena', 'mina', '星火の雨', 'tile', 'attack', 'ミーナから2〜4マスのマス(敵がいなくてもよい)を中心に、3×3の範囲の敵全員に、ミーナの物理50%とセレナの魔法50%'),
  C('C09', 'mina', 'rosa', 'rosa', '風舞う紅椿', 'enemy', 'attack', 'ミーナが100%の射撃、ローザが必ず必殺の攻撃。攻撃後、ローザは移動力2まで再移動できる'),
  C('C10', 'eris', 'fiona', 'eris', '白百合の聖域', 'self', 'guard', 'エリスから2マス以内の味方全員を50%回復し、フィオナが「不落の白百合」を発動する'),
  C('C11', 'eris', 'serena', 'eris', '春風の花園', 'self', 'heal', 'エリスから4マス以内の味方全員を60%回復する。範囲にHPの減った味方がいる時だけ'),
  C('C12', 'eris', 'rosa', 'eris', '椿の見守る庭', 'self', 'guard', 'エリスから2マス以内の味方全員を50%回復。次の敵フェイズの終わりまで、隣のローザがエリスへの攻撃を代わりに受け、必ず回避する'),
  C('C13', 'fiona', 'serena', 'fiona', '紅蓮の城壁', 'self', 'guard', 'フィオナが「不落の白百合」を発動。フィオナ(とかばった味方)を攻撃した敵に、セレナが100%の魔法で反撃する'),
  C('C14', 'fiona', 'rosa', 'fiona', '白百合と紅椿', 'self', 'guard', 'フィオナが「不落の白百合」を発動。フィオナが攻撃を受け止め、ローザが必ず必殺の反撃をする'),
  C('C15', 'serena', 'rosa', 'rosa', '紅蓮椿', 'enemy', 'attack', 'ローザが必ず必殺の攻撃。続けて、相手のいたマスを中心とする十字の範囲に、セレナが100%の魔法攻撃'),
];
const BY_PAIR = new Map(COMBO2.map((d) => [[...d.pair!].sort().join('|'), d]));
/** 2人の合体奥義(改訂版)。組み合わせが無ければ null */
export const combo2Of = (a: string, b: string): Tech2Def | null => BY_PAIR.get([a, b].sort().join('|')) || null;
export const TECH2: Record<Tech2Id, Tech2Def> = Object.fromEntries([...Object.values(ART2), ...COMBO2].map((d) => [d.id, d])) as Record<Tech2Id, Tech2Def>;
