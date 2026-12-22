import type { Engine, Unit } from '../engine';
import type { TechPick } from '../engine/types';
import type { ActionCommand, Pos } from '../engine/battle/api';
import type { LabBattle } from '../engine/battle/lab-rules';
import './artMenu.css';

function element<K extends keyof HTMLElementTagNameMap>(tag: K, text = '') {
  const el = document.createElement(tag);
  el.textContent = text;
  return el;
}

/**
 * 仮移動先から使える個人奥義・合体奥義を表示。決定までは盤面・乱数・選択を変更しない。
 * 使えない奥義も、理由を添えて押せない形で出す。
 */
export function openArtMenu(battle: LabBattle, core: Engine['core'], actor: Unit, to: Pos,
    names: (u: Unit) => string, commit: (cmd: ActionCommand) => void, preferredTech?: string) {
  if (actor.acted) return;
  const s = battle.raw();
  const name = (id: string) => names(s.units.find(u => u.uid === id)!);
  const dialog = element('dialog');
  dialog.className = 'arts-menu';
  dialog.setAttribute('aria-label', '奥義の選択');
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
  let preferred: HTMLButtonElement | undefined;
  const option = (cmd: ActionCommand, label: string, combo: boolean) => {
    const forecast = battle.predict(cmd)?.art;
    if (!forecast) return;
    const button = element('button', label);
    button.setAttribute('aria-pressed', 'false');
    buttons.push(button);
    if (cmd.type === 'art' && cmd.tech === preferredTech) preferred ??= button;
    choices.append(button);
    button.onclick = () => {
      for (const b of buttons) b.setAttribute('aria-pressed', String(b === button));
      const head = element('strong', forecast.name + '　' + label);
      const sure = element('span', '確定');
      sure.className = 'arts-sure';
      sure.title = '乱数を使わず、必ずこの結果になります';
      preview.replaceChildren(head, sure);
      for (const change of forecast.changes)
        preview.append(element('p', name(change.unit) + '　HP ' + change.hp + ' → ' + change.remaining + (change.remaining === 0 ? '　撃破' : '')));
      for (const note of forecast.notes ?? []) preview.append(element('p', note));
      if (!forecast.changes.length && !forecast.notes?.length) preview.append(element('p', '効果はありません。'));
      preview.append(element('small', combo
        ? '2人とも奥義を使ったことになり、2人とも行動を終えます（再行動・再移動の効果は除く）。'
        : '奥義を使うと、この戦闘ではもう使えません。行動も終わります（再行動・再移動の効果は除く）。'));
      run.disabled = false;
      run.onclick = () => { close(); commit(cmd); };
    };
  };
  const pickLabel = (q: TechPick, self: boolean) =>
    q.unit ? (self ? (q.unit === actor ? 'その場で発動' : names(q.unit) + 'の位置で発動') : names(q.unit)) : '(' + q.x + ', ' + q.y + ') を中心に';
  const options = core.techOptions(s, actor, to.x, to.y);
  const blocked = core.techBlocked(s, actor, to.x, to.y);
  const section = (combo: boolean) => {
    const mine = options.filter(o => !!o.partner === combo), ng = blocked.filter(b => !!b.partner === combo);
    if (!mine.length && !ng.length) return;
    choices.append(element('h3', combo ? '合体奥義' : '個人奥義'));
    for (const o of mine) {
      choices.append(element('p', (o.partner ? names(o.partner) + 'と　' : '') + o.def.name), element('small', o.def.desc));
      for (const q of o.picks)
        option({type:'art', unit:actor.uid, to, tech:o.def.id, ...(o.partner ? {partner:o.partner.uid} : {}),
          ...(q.unit ? {target:q.unit.uid} : {}), pick:{x:q.x, y:q.y}},
          (o.partner ? names(o.partner) + 'と　→　' : '') + pickLabel(q, o.def.pick === 'self'), combo);
    }
    for (const b of ng) {
      const off = element('button', (b.partner ? names(b.partner) + 'と　' : '') + b.def.name);
      off.disabled = true;
      off.title = b.def.desc;
      const why = element('small', b.reason);
      why.className = 'arts-why';
      const row = element('div');
      row.append(off, why);
      choices.append(row);
    }
  };
  section(false);
  section(true);
  if (!options.length && !blocked.length) choices.append(element('small', 'この位置では使える奥義がありません。'));
  if (!options.some(o => o.partner) && !blocked.some(b => b.partner))
    choices.append(element('small', '合体奥義には、上下左右の隣に、まだ行動しておらず奥義を残した味方が必要です。'));
  const actions = element('footer');
  actions.append(back, run);
  const usage = element('small', '個人奥義と合体奥義を合わせて、1戦闘につき各自1回まで。');
  usage.append(element('span', '必ず当たり、反撃は受けません。'));
  dialog.append(element('h2', names(actor) + 'の奥義'), usage, choices, preview, actions);
  document.body.append(dialog);
  if (buttons.length) (preferred ?? buttons[0]).click();
  else preview.textContent = '移動先や行動順を変えると、使える奥義が変わります。';
  dialog.showModal();
  (preferred ?? buttons[0] ?? back).focus();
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
