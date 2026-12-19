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

// ---------- 連携・支援(LAB の実験ルール。2026-12-20) ----------
/** ① 挟み撃ち(rules.flank): 味方が攻撃する時、狙った敵の隣に別の味方がいると、命中とダメージが上がる。敵には効かない */
export const FLANK_HIT = 10, FLANK_DMG = 2;
/** ② 連携攻撃(rules.link): 味方が自分から攻撃した後、相手に武器が届く別の味方1人が追い打ち(必ず当たる・反撃なし)。ダメージは通常の割合 */
export const LINK_RATE = 0.5;
/** ③ 支援(rules.support): 2マス以内にいる味方との絆の段階 × この値だけ、命中・回避が上がる(いちばん高い相手1人ぶん) */
export const SUPPORT_RANGE = 2, SUPPORT_STEP = 5, SUPPORT_MAX = 3;
/** 隣り合って戦った回数がこの数になると、絆が1段階上がる */
export const SUPPORT_PTS = 3;
/** 戦闘開始時の絆の段階(話が進むほど高い。通しの記録を持たない章別テストの代わり): 第1〜5話 0、第6〜10話 1、第11話〜 2 */
export const supportStartRank = (stageIdx: number): number => Math.min(2, Math.floor(stageIdx / 5));
export const SUPPORT_RANK_NAME = ['', 'C', 'B', 'A'];
/** ④ 合体奥義(rules.combo。奥義 rules.art も必要): 隣り合う2人の奥義を両方使い、2人で必ず当たる攻撃を1回ずつ(反撃なし) */
const COMBO_NAMES: Record<string, string> = {
  'fiona|lilia': '白銀の誓剣', 'lilia|mina': '銀花流星', 'eris|lilia': '祈りの剣', 'lilia|serena': '紅銀の閃光', 'lilia|rosa': '双花の剣舞',
  'fiona|mina': '盾越しの射', 'eris|fiona': '聖盾', 'mina|serena': '星火の雨', 'rosa|serena': '紅蓮椿', 'mina|rosa': '疾風の連撃',
};
export const comboName = (a: string, b: string): string => COMBO_NAMES[[a, b].sort().join('|')] || '双花の連撃';
/** ⑤ 守りの交代(rules.guardSwap): 敵が味方を攻撃した時、その味方より HP の多い隣の味方が、この確率(%)で代わりに受ける */
export const GUARD_SWAP_CHANCE = 25;

/** 常時スキルの種類 → 奥義 */
export const ART_BY_PASSIVE: Partial<Record<PassiveId, ArtId>> = {
  banner: 'rally', shield: 'bulwark', prayer: 'sanctuary',
  snipeCrit: 'meteor', snipe: 'meteor', focus: 'inferno', evade: 'camellia', crit: 'camellia',
};
