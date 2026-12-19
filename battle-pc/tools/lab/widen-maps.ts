/**
 * LAB の実験(2026-12-20): 話のマップを横に広げ、敵を増やした設定を作る。
 *
 *   node --import tsx tools/lab/widen-maps.ts --config 元.json --out 出力.json --from 5 --add-w 4 --enemies 0.5
 *
 *  --from N     第N話から最後の話まで変える(既定 5 = ローザ加入)
 *  --add-w K    K 列足す。足した列は、隣の K 列を鏡に映した地形(玉座 T は平地にする)
 *  --at mid     足す場所。mid=マップの真ん中(味方と敵の間。既定)、right=右端
 *  --enemies R  通常の敵(ボス以外)を R 倍ぶん足す(0.5 なら 1.5倍)。足した列にいちばん近い敵から順に写し、足した列に置く
 *  --lv D       通常の敵と増援のレベルを D 上げる(既定 0)
 *
 * mid では、真ん中(味方の初期位置より右)から右にあるもの(ユニット・増援)はすべて K 列右へずれる。
 * 味方を分断すると、第15話が全員生存 0% になった(2026-12-20)。
 * right では、元の右端3列から出てくる増援を、広げた右端へ動かす。
 * 右端に足すと、ボスや玉座の話では、足した敵がボスの後ろで待つだけになり効かなかった(2026-12-20)。
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { baseStage } from '../../src/engine/config';
import { BASE } from '../../src/engine/base-data';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Spec = [string, number, number, number, string];
const arg = (k: string, d?: string): string => { const i = process.argv.indexOf('--' + k); if (i < 0) { if (d === undefined) throw new Error(`--${k} がありません`); return d; } return process.argv[i + 1]; };
const src = arg('config'), out = arg('out'), from = +arg('from', '5'), addW = +arg('add-w', '4'), rate = +arg('enemies', '0.5'), lv = +arg('lv', '0'), at = arg('at', 'mid');
if (at !== 'mid' && at !== 'right') throw new Error('--at は mid か right');
const text = readFileSync(src, 'utf8'), cfg = JSON.parse(text);

const passable = (map: string[], x: number, y: number) => y >= 0 && y < map.length && x >= 0 && x < map[0].length && BASE.TERRAIN[map[y][x]].cost < 99 && map[y][x] !== 'T';
/** (x,y) にいちばん近い、minX <= x < maxX の通れる空きマス(その範囲に無ければマップ全体から) */
function nearestFree(map: string[], used: Set<string>, x: number, y: number, minX: number, maxX: number): [number, number] {
  let best: [number, number] | null = null, bd = 1e9;
  for (let pass = 0; pass < 2 && !best; pass++) for (let yy = 0; yy < map.length; yy++) for (let xx = pass ? 0 : minX; xx < (pass ? map[0].length : maxX); xx++) {
    if (!passable(map, xx, yy) || used.has(xx + ',' + yy)) continue;
    const d = Math.abs(xx - x) + Math.abs(yy - y);
    if (d < bd) { bd = d; best = [xx, yy]; }
  }
  if (!best) throw new Error('置ける場所がない');
  return best;
}

cfg.stages.forEach((sc: any, i: number) => {
  if (i + 1 < from) return;
  const base: string[] = sc.map || baseStage(i).map, W = base[0].length;
  // 足す列の始まり。mid では真ん中か、味方の初期位置より右の、遠い方(味方が真ん中から始まる話で、味方を分断しないため)
  const px = Math.max(...Object.values(sc.players as Record<string, number[]>).map((p) => p[0]));
  const m = at === 'mid' ? Math.min(W, Math.max(Math.floor(W / 2), px + 1)) : W;
  const strip = (row: string) => [...row.slice(m - addW, m)].reverse().join('').replace(/T/g, '.');
  const map = base.map((row) => row.slice(0, m) + strip(row) + row.slice(m));
  sc.map = map;
  const shift = (p: number[]) => { if (p[0] >= m) p[0] += addW; };
  const shiftSpec = (e: Spec) => { if (e[2] >= m) e[2] += addW; };
  if (at === 'mid') {
    for (const p of Object.values(sc.players as Record<string, number[]>)) shift(p);
    sc.enemies.forEach(shiftSpec);
    for (const rf of sc.reinforce || []) (rf.units as Spec[]).forEach(shiftSpec);
  }
  const isBoss = (e: Spec) => !!cfg.bosses[e[0]];
  const used = new Set<string>([...Object.values(sc.players as Record<string, [number, number]>).map(([x, y]) => x + ',' + y), ...sc.enemies.map((e: Spec) => e[2] + ',' + e[3])]);
  // 敵を足す: 足した列にいちばん近い通常の敵から順に、足した列の同じ高さの近くへ
  const mid = m + (addW - 1) / 2;
  const normal = sc.enemies.filter((e: Spec) => !isBoss(e)).slice().sort((a: Spec, b: Spec) => Math.abs(a[2] - mid) - Math.abs(b[2] - mid));
  const n = Math.round(normal.length * rate), added: Spec[] = [];
  for (let k = 0; k < n; k++) {
    const e = normal[k % normal.length], tx = Math.min(m + addW - 1, Math.max(m, e[2] < m ? m : m + addW - 1));
    const [x, y] = nearestFree(map, used, tx, e[3], m, m + addW);
    used.add(x + ',' + y); added.push([e[0], e[1], x, y, e[4]]);
  }
  sc.enemies = sc.enemies.concat(added);
  if (at === 'right') for (const rf of sc.reinforce || []) for (const u of rf.units as Spec[]) if (u[2] >= W - 3) { const [x, y] = nearestFree(map, new Set(), u[2] + addW, u[3], W, W + addW); u[2] = x; u[3] = y; }
  if (lv) for (const e of [...sc.enemies, ...(sc.reinforce || []).flatMap((r: any) => r.units)] as Spec[]) if (!isBoss(e) && e[1] > 0) e[1] += lv;
});
cfg.preset = 'custom';
cfg.label = `${cfg.label}｜第${from}話から マップ${at === 'mid' ? '中央' : '右端'}に+${addW}列・通常の敵+${Math.round(rate * 100)}%${lv ? `・敵Lv+${lv}` : ''}`;
cfg.derivedFrom = { file: src.split(/[\\/]/).pop(), sha256: createHash('sha256').update(text).digest('hex') };
writeFileSync(out, JSON.stringify(cfg, null, 2) + '\n');
console.log(`wrote ${out}`);
