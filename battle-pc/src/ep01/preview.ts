/**
 * 第1話の新旧比較ページ(ep01-preview.html)用。開発サーバーでだけ使う。製品のビルド(vite の入力)には含めない。
 *
 * テスト用セーブを localStorage(ginka.ep01.v1)へ書き込み、第1話を新実装または旧実装(?battle=old)で開く。
 * セーブは旧実装で作る(保存データの形の基準。新旧どちらの実装でも同じデータから始まる)。
 */
import { oldEpisodeBattle } from './combat';
import { episodeKey, initial, type Progress } from './progress';
import { CAMPAIGN_BACKUP_KEY, CAMPAIGN_KEY } from '../campaign/store';
import type { StageOne } from '../s01/battle';

const pack = (b: StageOne): NonNullable<Progress['battle']> => {
  const { round, phase, units, selectedUnitId, activeCommand, pendingMove, skillUses, log, lastAction } = b;
  return JSON.parse(JSON.stringify({ round, phase, units, selectedUnitId, activeCommand, pendingMove, skillUses, log, lastAction }));
};
/** 戦闘に入った時点の進行(場面4まで読み終え、ミーナが一時的に同行している) */
const atBattle = (edit?: (b: StageOne) => void): Progress => {
  const s: Progress = { ...initial(), scene: 7, minaMet: true, minaTemporaryAlly: true };
  if (edit) { const b = oldEpisodeBattle(false); edit(b); s.battle = pack(b); }
  return s;
};
const unit = (b: StageOne, id: string) => b.units.find((u) => u.id === id)!;

const SAVES: { id: string; title: string; note: string; make: () => Progress }[] = [
  { id: 'scene4', title: '戦闘前の会話(場面4の冒頭)', note: 'ADV から戦闘への入り方を確認する', make: () => ({ ...initial(), scene: 4, minaMet: true }) },
  { id: 'battle-start', title: '戦闘の最初(第1ラウンド)', note: '操作感、移動、攻撃(剣と弓の効果音)、経験値の表示、取り消し、敵フェイズの演出', make: () => atBattle() },
  { id: 'near-levelup', title: 'レベルアップの直前(テスト用にミーナの経験値を90にした状態)', note: 'ミーナで狼 W1(リリアの前)を攻撃すると撃破(+30)でレベルアップ。「Lv.2 に成長！」の表示と能力値の変化', make: () => atBattle((b) => { unit(b, 'mina').growth!.exp = 90; Object.assign(unit(b, 'w1'), { x: 4, y: 7, hp: 5 }); }) },
  { id: 'last-blow', title: '勝利の直前(狼は W1 だけ。リリアで攻撃すると勝利)', note: '勝利 → 余韻 → ミーナとの会話(場面5)へ戻る。経験値が引き継がれて保存される', make: () => atBattle((b) => { unit(b, 'w2').hp = 0; unit(b, 'w3').hp = 0; Object.assign(unit(b, 'w1'), { x: 4, y: 7, hp: 5 }); unit(b, 'lilia').growth!.exp = 40; unit(b, 'mina').growth!.exp = 50; }) },
  { id: 'near-defeat', title: '敗北の直前(リリアのHPが3。そのままフェーズ終了で敗北)', note: '敗北の表示 → 再挑戦', make: () => atBattle((b) => { unit(b, 'lilia').hp = 3; Object.assign(unit(b, 'mina'), { x: 0, y: 11 }); Object.assign(unit(b, 'w1'), { x: 4, y: 7 }); }) },
];

const now = document.querySelector<HTMLElement>('#now')!;
const campaignNow = document.querySelector<HTMLElement>('#campaign-now')!;
/** キャンペーンの保存データ(ginka.campaign.v1)の要約 */
function campaignSummary(): string {
  const raw = localStorage.getItem(CAMPAIGN_KEY);
  if (!raw) return 'キャンペーンの保存データはありません(新実装で開くと、第1話・第2話のセーブから作られます)。';
  try {
    const s = JSON.parse(raw).state;
    const ch = (id: string) => `${id}: ${s.chapters[id].status === 'cleared' ? 'クリア済み' : '未クリア'}` + Object.entries(s.chapters[id].battles as Record<string, { status: string; cleared: boolean; rewarded: boolean; wins: number; attempts: number }>).map(([b, v]) => ` / 戦闘 ${b}: ${v.status}(クリア ${v.cleared ? '済' : '未'}・成長の記録 ${v.rewarded ? '済' : '未'}・勝利 ${v.wins} 回・開始 ${v.attempts} 回)`).join('');
    const roster = Object.entries(s.roster as Record<string, { status: string; level: number; exp: number; stats: { maxHp: number; atk: number; def: number } }>).map(([id, r]) => `${id}(${r.status}) Lv.${r.level} EXP ${r.exp} HP ${r.stats.maxHp} 攻撃 ${r.stats.atk} 防御 ${r.stats.def}`).join('　');
    return [ch('ep01'), ch('ep02'), 'ロスター: ' + (roster || 'なし'), '再プレイ: ' + (s.replay ? `${s.replay.chapter}(場面 ${s.replay.adv.scene ?? '-'})` : 'なし'), 'フラグ: ' + Object.entries(s.flags).filter(([, v]) => v).map(([k]) => k).join(', ')].join('\n');
  } catch { return 'キャンペーンの保存データを読めません。'; }
}
function show() {
  campaignNow.textContent = campaignSummary();
  const raw = localStorage.getItem(episodeKey);
  if (!raw) { now.textContent = 'セーブはありません。'; return; }
  const s = JSON.parse(raw) as Progress;
  now.textContent = `場面 ${s.scene}${s.scene === 7 ? '(戦闘)' : ''}` + (s.battle ? ` / 第${s.battle.round}ラウンド・${{ ally: '味方フェイズ', enemy: '敵フェイズ', victory: '勝利', defeat: '敗北' }[s.battle.phase]}\n` + s.battle.units.map((u) => `${u.name} HP ${u.hp}/${u.maxHp} (${u.x},${u.y})${u.growth ? ` Lv.${u.growth.level} EXP ${u.growth.exp}` : ''}`).join('　') : '')
    + (s.allies ? '\n戦闘後の味方: ' + s.allies.map((u) => `${u.name} Lv.${u.growth?.level} EXP ${u.growth?.exp} HP ${u.hp}/${u.maxHp} 攻撃 ${u.atk} 防御 ${u.def}`).join('　') : '');
}
const table = document.querySelector<HTMLTableElement>('#saves')!;
table.innerHTML = '<tr><th>開始位置</th><th>確認できること</th><th>書き込んで開く</th></tr>' + SAVES.map((s) => `<tr><td>${s.title}</td><td><small>${s.note}</small></td><td><button class="new" data-save="${s.id}" data-impl="new">新実装で開く</button><button class="old" data-save="${s.id}" data-impl="old">旧実装で開く</button></td></tr>`).join('');
for (const b of Array.from(table.querySelectorAll<HTMLButtonElement>('button'))) b.onclick = () => {
  // 旧キーへ直接書く(旧実装が書いたのと同じ形)。新実装は、開いた時にこれを取り込む
  localStorage.setItem(episodeKey, JSON.stringify(SAVES.find((s) => s.id === b.dataset.save)!.make()));
  location.href = './chapter01.html?resume=ep01' + (b.dataset.impl === 'old' ? '&battle=old' : '');
};
document.querySelector<HTMLButtonElement>('#clear')!.onclick = () => { localStorage.removeItem(episodeKey); show(); };
document.querySelector<HTMLButtonElement>('#clear-campaign')!.onclick = () => { for (const k of [episodeKey, CAMPAIGN_KEY, CAMPAIGN_BACKUP_KEY]) localStorage.removeItem(k); show(); };
show();
