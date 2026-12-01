import {StageOne} from './battle';
import {enemyIdleArt} from './enemyArt';
import {setBoardView} from './projection';
import {Battlefield} from './renderer';

async function showLineup() {
  const stage = new StageOne();
  const allies = stage.units.filter(unit => unit.team === 'ally');
  const enemyTemplate = stage.units.find(unit => unit.team === 'enemy')!;
  const enemies = Array.from(enemyIdleArt, ([id, art]) => ({...enemyTemplate, id, name: art.name}));
  const pair = new URLSearchParams(location.search).get('compare') === 'swift';
  const switchView = document.querySelector<HTMLAnchorElement>('#switch-view')!;
  if (pair) {
    switchView.href = 'field-lineup.html';
    switchView.textContent = '全17体を表示';
    document.querySelector('header strong')!.textContent = '東の畑　迅狼と銀爪の迅狼';
    document.querySelector('#field')!.setAttribute('aria-label','左は迅狼、右は銀爪の迅狼');
  }
  const rows = pair ? [enemies.filter(unit => unit.id === 'merc' || unit.id === 'vera')] : [allies, enemies.slice(0,6), enemies.slice(6)];
  stage.units = rows.flatMap((row, index) => row.map((unit,column) => {
    const x = pair ? 5 + column : 2 + index + column;
    return {...unit, joined:true, x, y:(pair ? 11 : 8 + index * 3) - x};
  }));

  setBoardView('wide130');
  const field = new Battlefield();
  const host = document.querySelector<HTMLElement>('#field')!;
  const names = document.querySelector<HTMLElement>('#names')!;
  await field.init(host, pair ? [] : allies.map(unit => unit.id));
  field.panTo(-40,72);
  field.build(stage);
  field.draw(stage);
  names.replaceChildren();
  for (const unit of stage.units) {
    const point = field.viewportPoint(unit);
    const name = document.createElement('span');
    name.className = 'name';
    name.textContent = unit.name;
    name.style.left = (100 * point.x / field.viewportWidth) + '%';
    name.style.top = (100 * (point.y + 24) / 941) + '%';
    names.append(name);
  }
}
showLineup().catch(error => {
  document.querySelector('#names')!.textContent = '戦場画像を読み込めませんでした。';
  console.error(error);
});
