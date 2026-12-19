/**
 * 奥義(LAB の実験ルール rules.art)。
 * 1戦闘に1回だけ使える、味方それぞれの大技。乱数を使わず、必ず効く(紅椿の反撃だけは通常の戦闘と同じ)。
 * 使うとその人の行動は終わる。敵は使わない。
 * 奥義は常時スキル(passive)の種類で決まる。その人らしさを伸ばす方向の効果にしてある。
 */
import type { PassiveId } from './types';

export type ArtId = 'rally' | 'bulwark' | 'sanctuary' | 'meteor' | 'inferno' | 'camellia';
/** 対象: ally=行動済みの味方1人 / self=自分(範囲の効果) / enemy=敵1体 */
export type ArtTarget = 'ally' | 'self' | 'enemy';

export interface ArtDef {
  id: ArtId; name: string; desc: string; target: ArtTarget;
  /** 対象を選べる距離。省くと武器の射程 */
  range?: [number, number];
}

/** 号令・聖域の届く距離 */
export const ART_AREA = 2;
/** 聖域の祈りの回復量(最大HPに対する割合) */
export const SANCTUARY_RATE = 0.5;
/** 紅蓮のダメージ(通常の攻撃に対する割合) */
export const INFERNO_RATE = 0.7;

export const ARTS: Record<ArtId, ArtDef> = {
  rally: { id: 'rally', name: '銀花の号令', target: 'ally', range: [1, ART_AREA], desc: `${ART_AREA}マス以内の行動済みの味方1人を、もう一度行動させる` },
  bulwark: { id: 'bulwark', name: '不落の大盾', target: 'self', desc: '次の敵フェイズの終わりまで、隣の味方への攻撃をすべて代わりに受け、大盾が必ず発動する' },
  sanctuary: { id: 'sanctuary', name: '聖域の祈り', target: 'self', desc: `${ART_AREA}マス以内の味方全員(自分を含む)のHPを、最大HPの${SANCTUARY_RATE * 100}%回復する` },
  meteor: { id: 'meteor', name: '流星の矢', target: 'enemy', range: [1, 4], desc: '射程1〜4。必ず当たり、反撃を受けない一撃(必殺・追撃なし)' },
  inferno: { id: 'inferno', name: '紅蓮', target: 'enemy', desc: `狙った敵と、その上下左右の敵に、通常の${INFERNO_RATE * 100}%の魔法ダメージ。必ず当たり、反撃を受けない(必殺・追撃なし)` },
  camellia: { id: 'camellia', name: '紅椿', target: 'enemy', desc: '必ず当たり、必ず必殺になる一撃(追撃なし。反撃は受ける)' },
};

/** 常時スキルの種類 → 奥義 */
export const ART_BY_PASSIVE: Partial<Record<PassiveId, ArtId>> = {
  banner: 'rally', shield: 'bulwark', prayer: 'sanctuary',
  snipeCrit: 'meteor', snipe: 'meteor', focus: 'inferno', evade: 'camellia', crit: 'camellia',
};
