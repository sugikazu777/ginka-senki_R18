export const cast = {
  エリス: 'elis',
  ルル: 'lulu',
  リリア: 'lilia',
  ミーナ: 'mina',
} as const;
export type Speaker = (typeof cast)[keyof typeof cast];
export type Segment = 'story' | 'guide' | 'treatment' | 'withdrawal';
export interface Line {
  source: number;
  scene: number;
  actor: Speaker;
  text: string;
  direction: string;
  route: string;
  segment: Segment;
}
export function readThirdDraft(source: string) {
  const lines: Line[] = [];
  let scene = 0,
    route = '',
    direction = '',
    actor: Speaker = 'elis',
    segment: Segment = 'story';
  for (const [i, raw] of source.split(/\r?\n/).entries()) {
    const s = raw.replace(/^>\s?/, '').trim();
    if (s.startsWith('# B.')) break;
    const heading = s.match(/^### Scene (\d+)/);
    if (heading) {
      scene = Number(heading[1]);
      segment = 'story';
      direction = '';
      route = '';
      continue;
    }
    if (!scene) continue;
    if (s.includes('#### ▼ 戦闘開始')) segment = 'guide';
    if (s.includes('#### ▼ 行動トリガー')) segment = 'treatment';
    if (s.includes('#### ▼ 敵HP0')) segment = 'withdrawal';
    if (s.startsWith('**▼ 経路')) {
      route = s.includes('経路A') ? 'A' : 'B';
      direction = '';
      continue;
    }
    if (s.startsWith('#### 【共通')) {
      route = '';
      direction = '';
      continue;
    }
    if (s.startsWith('（')) {
      direction += s;
      continue;
    }
    const who = s.match(/^\*\*(エリス|ルル|リリア|ミーナ)\*\*(.*)$/);
    if (who) {
      actor = cast[who[1] as keyof typeof cast];
      direction += who[2].split('：')[0];
    }
    const speech = who ? s.slice(s.indexOf('：') + 1) : s;
    const quote = speech.match(/^「(.*)」/);
    if (quote) {
      lines.push({
        source: i + 1,
        scene,
        actor,
        text: quote[1],
        direction,
        route,
        segment,
      });
      direction = '';
    }
  }
  return lines;
}
