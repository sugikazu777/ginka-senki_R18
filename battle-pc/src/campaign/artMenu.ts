import type { Engine, Unit } from '../engine';
import type { ActionCommand, Pos } from '../engine/battle/api';
import type { LabBattle } from '../engine/battle/lab-rules';
import './artMenu.css';

function element<K extends keyof HTMLElementTagNameMap>(tag: K, text = '') {
  const el = document.createElement(tag);
  el.textContent = text;
  return el;
}

/** 仮移動先から使える手だけを表示。決定までは盤面・乱数・選択を変更しない。 */
export function openArtMenu(battle: LabBattle, core: Engine['core'], actor: Unit, to: Pos,
    names: (u: Unit) => string, commit: (cmd: ActionCommand) => void) {
  const art = core.artOf(actor);
  if (!art || actor.acted) return;
  const s = battle.raw();
  const name = (id: string) => names(s.units.find(u => u.uid === id)!);
  const dialog = element('dialog');
  dialog.className = 'arts-menu';
  dialog.setAttribute('aria-label', '技の選択');
  const back = element('button', '戻る');
  const run = element('button', '発動する');
  run.disabled = true;
  const close = () => { dialog.close(); dialog.remove(); };
  back.onclick = close;
  dialog.oncancel = e => { e.preventDefault(); close(); };
  dialog.onkeydown = e => e.stopPropagation();
  const choices = element('section');
  const preview = element('div');
  preview.className = 'arts-preview';
  preview.setAttribute('aria-live', 'polite');
  const buttons: HTMLButtonElement[] = [];
  const option = (cmd: ActionCommand, label: string) => {
    const forecast = battle.predict(cmd)?.art;
    if (!forecast) return;
    const button = element('button', label);
    button.setAttribute('aria-pressed', 'false');
    buttons.push(button);
    choices.append(button);
    button.onclick = () => {
      for (const b of buttons) b.setAttribute('aria-pressed', String(b === button));
      preview.replaceChildren(element('strong', forecast.name + '　' + label));
      for (const change of forecast.changes)
        preview.append(element('p', name(change.unit) + '　HP ' + change.hp + ' → ' + change.remaining));
      if (art.target === 'enemy' || cmd.partner) {
        const d = forecast.counter;
        preview.append(element('p', d ? '反撃　' + d.dmg + 'ダメージ' + (d.double ? ' ×2' : '') + '　命中 ' + d.hit + '%' : '反撃なし'));
      } else if (art.id === 'rally') preview.append(element('p', label + 'が再び行動可能になります。'));
      else if (art.id === 'bulwark') preview.append(element('p', '次の敵フェーズ中、隣の味方をかばいます。'));
      preview.append(element('small', cmd.partner ? '2人分の技の使用回数を消費し、2人とも行動を終了します。' : '技を使うと、このユニットの行動は終了します。'));
      run.disabled = false;
      run.onclick = () => { close(); commit(cmd); };
    };
  };
  const targets = core.artTargets(s, actor, to.x, to.y);
  choices.append(element('h3', art.name), element('p', art.desc));
  for (const t of targets) option({type:'art', unit:actor.uid, to, target:t.uid}, t === actor ? '自分を中心に発動' : names(t));
  if (!targets.length) choices.append(element('small', 'この位置では対象がいません。'));
  const partners = core.comboPartners(s, actor, to.x, to.y);
  if (actor.weapon.type !== 'staff' && partners.length) {
    choices.append(element('h3', '合体技'), element('p', '隣の味方と1回ずつ必中攻撃。反撃は受けません。'));
    const foes = core.comboTargets(s, actor, to.x, to.y);
    if (!foes.length) choices.append(element('small', '武器の射程内に敵がいません。'));
    for (const partner of partners)
      for (const t of foes)
        option({type:'art', unit:actor.uid, to, target:t.uid, partner:partner.uid}, names(partner) + 'と共闘　→　' + names(t));
  } else if (actor.weapon.type !== 'staff') {
    choices.append(element('small', '合体技には、まだ技を使っていない未行動の味方が隣に必要です。'));
  } else {
    choices.append(element('small', '杖の使い手は、隣の味方が発動する合体技に参加できます。'));
  }
  const actions = element('footer');
  actions.append(back, run);
  dialog.append(element('h2', names(actor) + 'の技'), element('small', '個人技・合体技を合わせて、1戦闘につき各自1回まで'), choices, preview, actions);
  document.body.append(dialog);
  if (buttons.length) buttons[0].click();
  else preview.textContent = '移動先や行動順を変えると、使える技が変わります。';
  dialog.showModal();
  (buttons[0] ?? back).focus();
}

export async function showArtBanner(host: HTMLElement, name: string, users: {name:string; portrait:string}[]) {
  const strip = element('div');
  strip.className = 'arts-banner';
  for (const user of users) {
    const image = element('img');
    image.src = user.portrait;
    image.alt = '';
    strip.append(image);
  }
  const label = element('div');
  label.append(element('small', users.map(u => u.name).join(' ＆ ')), element('strong', name));
  strip.append(label);
  host.append(strip);
  try {
    await strip.animate([{opacity:0, transform:'translateX(-8%)'}, {opacity:1, transform:'none', offset:.18},
      {opacity:1, transform:'none', offset:.8}, {opacity:0, transform:'translateX(8%)'}], {duration:1000, easing:'ease-out'}).finished;
  } finally { strip.remove(); }
}
