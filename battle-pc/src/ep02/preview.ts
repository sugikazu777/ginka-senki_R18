/**
 * 第2話の新旧比較ページ(ep02-preview.html)用。開発サーバーでだけ使う。製品のビルド(vite の入力)には含めない。
 *
 * テスト用セーブを localStorage(ginka.ep02.v1)へ書き込み、第2話を新実装または旧実装(?battle=old)で開く。
 * セーブは旧 HollowBattle で作る(保存データの形の基準。新旧どちらの実装でも同じデータから始まる)。
 */
import { HollowBattle } from './battle';
import { initial, saveKey, store, type Progress } from './progress';
import { key } from '../s01/data';
import routes from '../../tests/ep02-routes.json';

type Step = [string, string?, (string | null)?];
const route = (outcome: string, heal: boolean): Step[] => (routes as { outcome: string; heal: boolean; steps: Step[] }[]).find((r) => r.outcome === outcome && r.heal === heal)!.steps;

/** 正規ルートを先頭から count 手ぶん進めた戦闘 */
function played(steps: Step[], count: number): HollowBattle {
  const g = new HollowBattle();
  for (const [id, to, target] of steps.slice(0, count)) {
    if (id === 'end') { g.enemyTurn(); continue; }
    g.select(id);
    const [x, y] = to!.split(',').map(Number);
    if (key(g.selected!) !== to && !g.previewMove({ x, y })) throw new Error('テスト用セーブを作れない: ' + id + ' → ' + to);
    if (!(target ? g.act(g.units.find((u) => u.id === target)!, target === 'lilia') : g.wait())) throw new Error('テスト用セーブを作れない: ' + id);
  }
  g.selectedUnitId = null; g.activeCommand = null; g.lastAction = undefined;
  return g;
}
const inBattle = (g: HollowBattle): Progress => ({ ...initial(), scene: 4, mode: 'battle', ch2_battle_healed: g.healed, battle: g.snapshot() });

const SAVES: { id: string; title: string; note: string; make: () => Progress }[] = [
  { id: 'scene4', title: '戦闘前の会話(場面4の冒頭)', note: 'ADV から戦闘への入り方を確認する。会話 → 戦闘の説明 → 戦闘開始', make: () => ({ ...initial(), scene: 4 }) },
  { id: 'battle-start', title: '戦闘の最初(第1ターン)', note: '操作感、移動、攻撃、薬草手当て → 手当ての会話、取り消し', make: () => inBattle(new HollowBattle()) },
  { id: 'round2', title: '第2ターンの開始(手当て未使用)', note: '野狼が近づいた状態。敵フェイズの演出、被ダメージ', make: () => inBattle(played(route('withdrawn', false), 4)) },
  { id: 'round2-healed', title: '第2ターンの開始(手当て使用済み)', note: '手当て済みの分岐。薬草の残りは0回', make: () => inBattle(played(route('held', true), 4)) },
  { id: 'last-blow', title: '撃退の直前(第4ターン。リリアで野狼・細道を攻撃すると勝利)', note: '退却の演出 → 勝利 → 「戦闘後へ」→ 退却の会話 → 場面5', make: () => inBattle(played(route('withdrawn', false), route('withdrawn', false).length - 1)) },
  { id: 'last-hold', title: '第4ターンの開始(防衛成功ルートの途中)', note: 'エリス→(4,10)で待機、ミーナ→(7,4)から野狼・森の奥を攻撃、リリア→(8,9)から野狼・細道を攻撃、フェーズ終了で4ターン防衛の勝利 → 戦闘後の会話', make: () => inBattle(played(route('held', false), route('held', false).length - 4)) },
  { id: 'near-breach', title: '第4ターンの開始(窪み侵入ルートの途中)', note: 'エリス→(5,8)で待機、ミーナ→(7,5)から野狼・森の奥を攻撃、リリア→(5,9)から野狼・細道を攻撃、フェーズ終了で野狼が窪みに入り敗北 → 再挑戦', make: () => inBattle(played(route('breach', false), route('breach', false).length - 4)) },
];

const now = document.querySelector<HTMLElement>('#now')!;
function show() {
  const raw = localStorage.getItem(saveKey);
  if (!raw) { now.textContent = 'セーブはありません。'; return; }
  const s = JSON.parse(raw) as Progress;
  now.textContent = `場面 ${s.scene} / ${{ adv: '会話', battle: '戦闘', event: '戦闘中の会話', clear: '読了' }[s.mode]}` + (s.battle ? ` / 第${s.battle.round}ターン・${{ ally: '味方フェイズ', enemy: '敵フェイズ', victory: '勝利', defeat: '敗北' }[s.battle.phase]} / 手当て ${s.battle.herbs ? '未使用' : '使用済み'}\n` + s.battle.units.map((u) => `${u.name} HP ${u.hp}/${u.maxHp} (${u.x},${u.y})${u.acted ? ' 行動済み' : ''}`).join('　') : '');
}
const table = document.querySelector<HTMLTableElement>('#saves')!;
table.innerHTML = '<tr><th>開始位置</th><th>確認できること</th><th>書き込んで開く</th></tr>' + SAVES.map((s) => `<tr><td>${s.title}</td><td><small>${s.note}</small></td><td><button class="new" data-save="${s.id}" data-impl="new">新実装で開く</button><button class="old" data-save="${s.id}" data-impl="old">旧実装で開く</button></td></tr>`).join('');
for (const b of Array.from(table.querySelectorAll<HTMLButtonElement>('button'))) b.onclick = () => {
  store(SAVES.find((s) => s.id === b.dataset.save)!.make());
  location.href = './chapter02.html' + (b.dataset.impl === 'old' ? '?battle=old' : '');
};
document.querySelector<HTMLButtonElement>('#clear')!.onclick = () => { localStorage.removeItem(saveKey); show(); };
show();
