import {usesLab} from './encounter';
import './field.css';
import {
  actorName,
  engineFor,
  gameId,
  openEncounter,
  victoryGrowth,
  type Episode,
} from './encounter';
import { CampaignStore } from './store';
import { load as loadOne, store as storeOne } from '../ep01/progress';
import { load as loadTwo, store as storeTwo } from '../ep02/progress';
import { fieldImage, propImages, portraits, unitImages, characterRoles, iconMarkup, iconAtlas, roleIcons } from '../s01/art';
import { enemyIdleArt } from '../s01/enemyArt';
import { WalkVideo } from '../s01/walkVideo';
import { walkPose, walkStepMs, STEP_MS, timeline } from '../s01/motion';
import { StageBgm } from '../s01/bgm';
import { playLevelUp } from '../s01/levelUp';
import type { Unit } from '../engine';
import type {
  BattleEvent,
  Command,
  ActionCommand,
  Pos,
} from '../engine/battle/api';
import forest from '../../assets/images/backgrounds/forest/hollow.webp?url';

const stage: Episode =
  new URLSearchParams(location.search).get('story') === 'ep02' ? 1 : 0;
const chapter = stage === 0 ? 'chapter01.html' : 'chapter02.html';
const one = stage === 0 ? loadOne() : null,
  two = stage === 1 ? loadTwo() : null;
const state = one ?? two;
const root = document.querySelector<HTMLElement>('#field')!;
const el = (id: string) => document.getElementById(id)!;
const bgm = new StageBgm();
function fit() {
  const scale = Math.min(innerWidth / 1280, innerHeight / 760);
  root.style.transform = 'scale(' + scale + ')';
  root.style.left = (innerWidth - 1280 * scale) / 2 + 'px';
  root.style.top = (innerHeight - 760 * scale) / 2 + 'px';
}
fit();
addEventListener('resize', fit);
if (usesLab(state?.rules) && (one?.scene === 7 || two?.mode === 'battle'))
  play();
else location.replace('./' + chapter);

function play() {
  const progress = state!;
  const rules = progress.rules!;
  const campaignEngine = engineFor(rules);
  const campaign = new CampaignStore(localStorage).load().state;
  let battle = openEncounter(stage, campaign, progress.labSnapshot, undefined, rules);
  let actor: Unit | undefined,
    inspected: Unit | undefined,
    destination: Pos | undefined,
    target: Unit | undefined,
    busy = false;
  const walking = new WalkVideo();
  let positioned = false;
  const board = el('board'),
    commands = el('commands');
  const names = (u: Unit) => actorName(u, enemyIdleArt.get(u.id)?.name);
  const at = (p: Pos) => ({
    x: 640 + (p.x - p.y - (battle.raw().w - battle.raw().h) / 2) * 43,
    y: 61 + (battle.raw().w + battle.raw().h - 2 - p.x - p.y) * 18.5,
  });
  const title = stage === 0 ? '東の畑' : '倒木の窪み';
  root.querySelector('h1')!.textContent = '第' + (stage + 1) + '話　' + title;
  root.style.backgroundImage =
    'linear-gradient(#15203622,#17253040),url("' +
    (stage === 0 ? fieldImage : forest) +
    '")';
  el('defeat').textContent = '敗北　' + campaignEngine.core.loseText();
  el('objective').textContent =
    stage === 0 ? '勝利　敵を全て撃退' : '勝利　銀爪の迅狼を撃破';
  el('notice').textContent = '味方を選び、移動先と行動を選択してください。';
  root.addEventListener('pointerdown', () => bgm.unlock(), { once: true });
  addEventListener('pagehide', () => bgm.dispose());
  const panel = el('intel-panel') as HTMLDialogElement;
  root.style.setProperty('--hud-icons', 'url("' + iconAtlas + '")');
  function textElement(tag: string, text: string) {
    const node = document.createElement(tag);
    node.textContent = text;
    return node;
  }
  function openPanel(listUnits: boolean) {
    if (busy || panel.open) return;
    const s = battle.raw(), content = el('panel-content');
    el('panel-title').textContent = listUnits ? 'ユニット一覧' : '戦場情報';
    content.replaceChildren();
    if (listUnits) {
      for (const team of ['player','enemy'] as const) {
        content.append(textElement('h3', team === 'player' ? '味方' : '敵'));
        for (const u of s.units.filter(u => u.team === team && u.alive)) {
          const row = document.createElement('div');
          row.className = 'unit-row';
          row.append(textElement('b', names(u)), textElement('span', 'Lv.' + u.lv),
            textElement('span', 'HP ' + u.hp + ' / ' + u.maxhp));
          content.append(row);
        }
      }
    } else {
      content.append(...['objective','defeat','round','remaining'].map(id => textElement('p', el(id).textContent ?? '')));
      content.append(textElement('p', '敵残数　' + s.units.filter(u => u.team === 'enemy' && u.alive).length));
    }
    panel.showModal();
  }
  el('intel').onclick = () => openPanel(false);
  el('units').onclick = () => openPanel(true);
  el('intel').insertAdjacentHTML('afterbegin', iconMarkup(1));
  el('units').insertAdjacentHTML('afterbegin', iconMarkup(2));
  function save() {
    progress.labSnapshot = battle.snapshot();
    if (one) storeOne(one);
    if (two) storeTwo(two);
  }
  function button(parent: HTMLElement, label: string, click: () => void) {
    const b = document.createElement('button');
    b.textContent = label;
    if (parent === commands) {
      const index = ({移動:9, 攻撃:10, 回復:11, 待機:12, 取消:9, フェーズ終了:0} as Record<string, number>)[label.split(' ')[0]];
      if (index !== undefined) b.insertAdjacentHTML('afterbegin', iconMarkup(index));
    }
    b.onclick = () => {
      if (!busy) click();
    };
    parent.append(b);
    return b;
  }
  function select(u: Unit) {
    if (positioned) return;
    selectedTile = undefined;
    inspected = u;
    target = undefined;
    actor = destination = undefined;
    if (u.team === 'player' && !u.acted) {
      actor = u;
      walking.preload(gameId(u.id));
      destination = { x: u.x, y: u.y };
    }
    if (actor === u)
      el('notice').textContent =
        names(u) + 'の移動先を選択。射程内の対象はそのまま選べます。';
    else if (u.team === 'enemy')
      el('notice').textContent = names(u) + '　赤：攻撃範囲' + (u.ai === 'boss' ? '（定位置）' : '　橙：移動範囲') + '。もう一度選ぶと閉じます。';
    render();
  }
  function displayedAt(p: Pos) {
    if (positioned && actor && destination) {
      if (p.x === destination.x && p.y === destination.y) return actor;
      if (p.x === actor.x && p.y === actor.y) return undefined;
    }
    return campaignEngine.core.unitAt(battle.raw(), p.x, p.y);
  }
  async function walkPath(u: Unit, path: Pos[]) {
      const node = board.querySelector<HTMLElement>('[data-unit="' + CSS.escape(u.uid) + '"]')!;
      const id = gameId(u.id);
      if (path.length > 1 && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        el('notice').textContent = names(u) + '　移動中';
        const steps = path.length - 1;
        await timeline(steps * walkStepMs(id), () => 1, progress => {
          const pose = walkPose(path, progress * steps * STEP_MS);
          const screen = at(pose.pos);
          node.style.left = screen.x + 'px';
          node.style.top = screen.y + 'px';
          node.style.zIndex = String(Math.round(screen.y));
          // The campaign view projects increasing grid depth toward the top of the screen.
          const direction = pose.frame < 4 ? (pose.left ? 'left' : 'up') : (pose.left ? 'down' : 'right');
          if (walking.frame(direction, 1, id)) {
            if (walking.surface.parentElement !== node) node.prepend(walking.surface);
            node.classList.add('walking');
          } else node.classList.remove('walking');
        });
      }
  }
  let path: Pos[] = [];
  let selectedTile: Pos | undefined;
  const world = document.createElement('div');
  world.className = 'board-world';
  world.style.setProperty('--battle-scenery', root.style.backgroundImage);
  board.append(world);
  board.title = '左クリックで選択・確定、右クリックで一段戻る。左右ドラッグで盤面を移動。';
  let pan = {x: 0, y: 0};
  let press: {id: number; button: number; x: number; y: number; start: Pos; cell?: string; dragging: boolean} | undefined;
  const cellUnder = (e: PointerEvent) => {
    const hit = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-cell], [data-enemy-cell]');
    return hit?.dataset.enemyCell ?? hit?.dataset.cell;
  };
  board.addEventListener('pointerdown', e => {
    if (press || !e.isPrimary || (e.button !== 0 && e.button !== 2)) return;
    press = {id:e.pointerId, button:e.button, x:e.clientX, y:e.clientY, start:pan, cell:cellUnder(e), dragging:false};
    board.setPointerCapture(e.pointerId);
  });
  board.addEventListener('pointermove', e => {
    if (!press || press.id !== e.pointerId) return;
    const dx = e.clientX - press.x, dy = e.clientY - press.y;
    if (!press.dragging && Math.hypot(dx,dy) <= 5) return;
    press.dragging = true;
    const scale = board.getBoundingClientRect().width / board.offsetWidth;
    pan = {x: Math.max(-400,Math.min(400,press.start.x + dx/scale)), y: Math.max(-180,Math.min(180,press.start.y + dy/scale))};
    world.style.transform = `translate(${pan.x}px,${pan.y}px)`;
    board.classList.add('dragging');
  });
  function release(e: PointerEvent) {
    if (!press || press.id !== e.pointerId) return;
    const down = press;
    press = undefined;
    board.classList.remove('dragging');
    if (board.hasPointerCapture(e.pointerId)) board.releasePointerCapture(e.pointerId);
    if (e.type !== 'pointerup' || busy || down.button !== e.button || down.dragging || Math.hypot(e.clientX-down.x,e.clientY-down.y)>5 || battle.raw().result) return;
    if (e.button === 2) { void cancel(); return; }
    if (down.cell && cellUnder(e) === down.cell) {
      const [x,y] = down.cell.split(',').map(Number);
      void clickCell({x,y});
    }
  }
  board.addEventListener('pointerup',release);
  board.addEventListener('pointercancel',release);
  board.addEventListener('lostpointercapture',release);
  async function clickCell(p: Pos) {
    const u = displayedAt(p);
    if (!actor && u?.team === 'enemy' && inspected === u) {
      await cancel();
      return;
    }
    if (actor && u === actor) {
      if (positioned || window.confirm(names(actor) + 'はこのマスで待機しますか？'))
        await act({type:'wait',unit:actor.uid,to:destination});
      return;
    }
    if (actor && u) {
      const action: ActionCommand = {type:u.team === 'enemy' ? 'attack' : 'skill',unit:actor.uid,to:destination,target:u.uid};
      if (battle.check(action).ok) {
        if (target === u) { await act(action); return; }
        target = inspected = u;
        render();
        return;
      }
      if (u.team === 'enemy' && (positioned || target)) {
        el('notice').textContent = 'この敵は攻撃対象外です。別の敵を選ぶか、右クリックで戻れます。';
        return;
      }
    }
    if (positioned && u?.team === 'player' && !u.acted && actor) {
      await rollback(actor);
      select(u);
      return;
    }
    if (positioned || target) return;
    if (u) { select(u); return; }
    const cell = actor && battle.reachable(actor.uid).find(t => t.x === p.x && t.y === p.y);
    if (!actor || !cell) {
      actor = inspected = destination = undefined;
      selectedTile = p;
      el('notice').textContent = board.querySelector<HTMLElement>(`[data-cell="${p.x},${p.y}"]`)?.title ?? '';
      render();
      return;
    }
    busy = true;
    try {
      path = cell.path;
      await walkPath(actor, path);
      destination = p;
      positioned = true;
      inspected = actor;
      target = undefined;
      el('notice').textContent = names(actor) + '　対象または行動を選択してください。';
    } finally {
      walking.stop();
      busy = false;
      render();
    }
  }
  async function rollback(unit: Unit) {
    busy = true;
    try { await walkPath(unit, [...path].reverse()); }
    finally {
      walking.stop();
      path = [];
      positioned = busy = false;
    }
  }
  async function cancel() {
    if (busy || panel.open || battle.raw().result) return;
    if (target) {
      target = undefined;
      inspected = actor;
    } else if (positioned && actor) {
      await rollback(actor);
      select(actor);
      return;
    } else {
      selectedTile = undefined;
      actor = inspected = destination = undefined;
    }
    el('notice').textContent = actor ? '対象または行動を選択してください。' : '味方を選択してください。';
    render();
  }
  board.addEventListener('contextmenu', event => event.preventDefault());
  addEventListener('keydown', event => {if (event.key === 'Escape' && !panel.open) cancel();});
  const terrainMark: Record<string, string> = {
    forest: '林',
    mountain: '山',
    house: '家',
    fort: '砦',
  };
  function render() {
    const s = battle.raw();
    world.replaceChildren();
    commands.replaceChildren();
    el('party').replaceChildren();
    el('round').textContent = '味方フェーズ　' + s.turn;
    el('remaining').textContent = '行動可能 ' + s.units.filter(u => u.team === 'player' && u.alive && !u.acted).length + '人';
    const reachable = new Set(
      actor && !positioned ? battle.reachable(actor.uid).map((p) => p.x + ',' + p.y) : [],
    );
    const enemy = !actor && inspected?.team === 'enemy' ? inspected : undefined;
    world.classList.toggle('inspect-units', !actor);
    const threat = enemy && campaignEngine.core.threatTiles(s, enemy);
    const movement = new Set(enemy && enemy.ai !== 'boss'
      ? battle.reachable(enemy.uid).map(p => p.x + ',' + p.y) : []);
    for (let y = 0; y < s.h; y++)
      for (let x = 0; x < s.w; x++) {
        const tile = campaignEngine.core.terrain(s, x, y),
          p = at({ x, y }),
          cell = document.createElement('button');
        const u = displayedAt({x, y});
        cell.className =
          'cell ' +
          tile.id +
          (threat?.has(x + ',' + y) ? ' enemy-threat' : '') +
          (movement.has(x + ',' + y) ? ' enemy-move' : '') +
          (reachable.has(x + ',' + y) ? ' reachable' : '') +
          (actor &&
          u &&
          battle.check({
            type: u.team === 'enemy' ? 'attack' : 'skill',
            unit: actor.uid,
            to: destination,
            target: u.uid,
          }).ok
            ? ' targetable'
            : '') +
          ((destination ?? selectedTile)?.x === x && (destination ?? selectedTile)?.y === y ? ' chosen' : '');
        cell.style.left = p.x + 'px';
        cell.style.top = p.y + 'px';
        cell.dataset.cell = x + ',' + y;
        cell.title =
          (u ? names(u) + '　' : '') + tile.name + ' (' + x + ', ' + y + ')';
        cell.title += '　守備 +' + tile.def + '　回避 +' + tile.avo + (tile.heal ? '　回復 ' + Math.round(tile.heal * 100) + '%' : '');
        cell.setAttribute('aria-label', cell.title);
        const mark = document.createElement('small');
        mark.textContent = terrainMark[tile.id] ?? '';
        cell.append(mark);
        cell.onclick = event => {
          if (event.detail === 0 && !busy && !s.result) clickCell({ x, y });
        };
        world.append(cell);
        const prop = tile.id === 'forest' ? propImages.tree : tile.id === 'house' ? propImages.barn : undefined;
        if (prop && !u) {
          const scenery = document.createElement('img');
          scenery.className = 'terrain-prop';
          scenery.alt = '';
          scenery.src = prop;
          scenery.style.left = p.x + 'px';
          scenery.style.top = p.y + 'px';
          world.append(scenery);
        }
      }
    for (const u of s.units.filter((unit) => unit.alive)) {
      const p = at(positioned && u === actor && destination ? destination : u),
        art = enemyIdleArt.get(u.id),
        piece = document.createElement('div');
      piece.className =
        'piece ' + u.team + (u.boss ? ' boss' : '') + (u.acted ? ' acted' : '');
      piece.style.cssText =
        'left:' +
        p.x +
        'px;top:' +
        p.y +
        'px;width:' +
        (art ? art.width * 0.48 : 52) +
        'px;height:' +
        (art ? 55 : 69) +
        'px;z-index:' +
        Math.round(p.y);
      piece.dataset.unit = u.uid;
      if (u.team === 'enemy') piece.dataset.enemyCell = u.x + ',' + u.y;
      const img = document.createElement('img');
      img.src = art?.url ?? unitImages[gameId(u.id)];
      img.alt = names(u);
      const badge = document.createElement('b');
      badge.textContent =
        (u.boss
          ? '頭目 '
          : u.team === 'enemy'
            ? '#' + u.uid.split('#')[1] + '　'
            : '') +
        u.hp +
        '/' +
        u.maxhp;
      piece.append(img, badge);
      world.append(piece);
      if (u.team === 'player') {
        const card = button(
          el('party'),
          names(u),
          () => select(u),
        );
        card.setAttribute('aria-pressed', String(actor === u));
        card.onclick = async () => {
          if (busy) return;
          if (positioned && actor && u !== actor) await rollback(actor);
          if (!positioned) select(u);
        };
        const portrait = new Image();
        portrait.src = portraits[gameId(u.id)];
        portrait.alt = '';
        const hp = document.createElement('meter');
        hp.max = u.maxhp;
        hp.value = u.hp;
        hp.setAttribute('aria-label', names(u) + ' HP ' + u.hp + '/' + u.maxhp);
        card.replaceChildren(portrait, textElement('b', names(u)), textElement('small', 'HP ' + u.hp + ' / ' + u.maxhp), hp,
          textElement('small', u.acted ? '行動済み' : 'Lv.' + u.lv + '　行動可能'));
        card.insertAdjacentHTML('beforeend', iconMarkup(roleIcons[gameId(u.id)], 'role'));
        card.classList.toggle('acted', !!u.acted);
      }
    }
    const u = inspected ?? actor ?? s.units.find(unit => unit.team === 'player' && unit.alive);
    const details = el('details');
    details.replaceChildren();
    if (u) {
      const ally = u.team === 'player', id = gameId(u.id);
      const img = new Image();
      img.src = ally ? portraits[id] : enemyIdleArt.get(u.id)?.url ?? '';
      img.alt = '';
      img.className = ally ? 'ally-portrait' : 'enemy-portrait';
      const body = document.createElement('div');
      const role = ally ? characterRoles[id] : u.boss ? '頭目' : '通常敵';
      body.append(textElement('small', (ally ? '' : 'ENEMY / ') + role),
        textElement('h2', names(u)), textElement('p', 'Lv.' + u.lv + '　 HP ' + u.hp + '/' + u.maxhp
          + (ally ? '　 EXP ' + u.exp + '/100' : '　' + ({guard:'守備',charge:'突撃',boss:'頭目'}[u.ai!] ?? ''))));
      const gauge = document.createElement('meter');
      gauge.max = u.maxhp;
      gauge.value = u.hp;
      gauge.setAttribute('aria-label', names(u) + ' HP');
      body.append(gauge);
      const stats = document.createElement('dl');
      for (const [label, value] of Object.entries({攻撃:campaignEngine.core.atkBase(u), 技:u.skl, 速さ:u.spd, 守備:u.def, 魔防:u.res, 移動:u.mov, 射程:u.weapon.rmin === u.weapon.rmax ? u.weapon.rmin : u.weapon.rmin + '～' + u.weapon.rmax})) {
        stats.append(textElement('dt', label), textElement('dd', String(value)));
      }
      body.append(stats);
      details.append(img, body);
    }
    if (s.result) {
      const won = s.result === 'win';
      el('notice').textContent = won
        ? '勝利しました。'
        : '戦闘終了　再挑戦できます。';
      button(commands, won ? '物語へ進む' : '再挑戦', won ? finish : retry);
      return;
    }
    const move = button(commands, '移動', () => {
      if (actor) select(actor);
    });
    move.disabled = !actor || positioned;
    if (actor) {
      let hasAttackTarget = false;
      if (!target) {
        const action = actor.weapon.type === 'staff' ? 'skill' : 'attack';
        for (const t of s.units) {
          if (!battle.check({type: action, unit: actor.uid, to: destination, target: t.uid}).ok) continue;
          if (action === 'attack') hasAttackTarget = true;
          button(commands, (action === 'attack' ? '攻撃対象　' : '回復対象　') + names(t), () => {
            inspected = target = t;
            render();
          });
        }
      }
      for (const type of [
        'attack',
        'skill',
        'item',
        'wait',
        'seize',
      ] as const) {
        const cmd = {
          type,
          unit: actor.uid,
          to: destination,
          target: target?.uid,
        };
        if (!battle.check(cmd).ok) {
          if (type === 'attack' && !target && !hasAttackTarget)
            button(commands, '攻撃', () => {}).disabled = true;
          continue;
        }
        const pred = battle.predict(cmd);
        if (type === 'attack' && target && destination) {
          const f = campaignEngine.core.forecast(s, actor, target, destination.x, destination.y);
          const line = (a: typeof f.a) => a.dmg + 'ダメージ' + (a.double ? ' ×2' : '') + '　命中 ' + a.hit + '%　必殺 ' + a.crit + '%';
          el('notice').textContent = '攻撃　' + line(f.a) + '\n' + (f.d ? '反撃　' + line(f.d) : '反撃なし');
        }
        const label = {
          attack: '攻撃',
          skill: '回復',
          item: '傷薬',
          wait: '待機',
          seize: '制圧',
        }[type];
        button(
          commands,
          label + (pred ? ' ' + pred.amount : ''),
          () => void act(cmd),
        );
      }
      button(commands, '取消', cancel);
    } else {
      for (const label of ['攻撃','待機'])
        button(commands, label, () => {}).disabled = true;
    }
    if (!positioned) button(commands, 'フェーズ終了', () => void act({ type: 'endPhase' }));
  }
  async function showActions(events: BattleEvent[]) {
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const piece = (id: string) =>
      board.querySelector<HTMLElement>('[data-unit="' + CSS.escape(id) + '"]');
    for (const e of events) {
      if (e.type === 'phaseStarted') {
        bgm.setPhase(e.side);
        el('round').textContent =
          (e.side === 'enemy' ? '敵' : '味方') + 'フェーズ　' + e.round;
      }
      if (e.type === 'moved') {
        const node = piece(e.unit);
        if (!node) continue;
        const dest = at(e.to);
        if (!reduced) {
          const positions = [e.from, ...e.path, e.to].map((p) => ({
            left: at(p).x + 'px',
            top: at(p).y + 'px',
          }));
          await node.animate(positions, {
            duration: Math.min(480, 100 * e.path.length),
            easing: 'ease-in-out',
          }).finished;
        }
        node.style.left = dest.x + 'px';
        node.style.top = dest.y + 'px';
      }
      if (e.type === 'strike') {
        const node = piece(e.target),
          u = battle.raw().units.find((unit) => unit.uid === e.target)!;
        if (!node) continue;
        el('notice').textContent =
          names(u) + '　' + (e.hit ? e.damage + 'ダメージ' : '回避');
        node.querySelector('b')!.textContent = e.targetHp + '/' + u.maxhp;
        if (!reduced)
          await node.animate(
            [{ opacity: 1 }, { opacity: 0.25 }, { opacity: 1 }],
            { duration: 220 },
          ).finished;
        if (e.defeated) node.hidden = true;
      }
    }
  }
  async function act(cmd: Command) {
    if (busy) return;
    const previewed = positioned ? actor?.uid : undefined;
    const result = battle.apply(cmd);
    if (!result.ok) return;
    busy = true;
    positioned = false;
    path = [];
    actor = inspected = target = destination = undefined;
    const units = battle.raw().units,
      find = (id: string) => units.find((u) => u.uid === id)!;
    const healed = result.events.some(
      (e) => e.type === 'healed' && e.source === 'staff',
    );
    const treatment = two && healed && !two.ch2_battle_healed;
    if (two && healed) two.ch2_battle_healed = true;
    save();
    const footer = root.querySelector('footer')!;
    footer.inert = true;
    await showActions(result.events.filter(e => !(e.type === 'moved' && e.unit === previewed)));
    render();
    const log = result.events.flatMap((e) => {
      if (e.type === 'strike')
        return [
          names(find(e.attacker)) +
            ' → ' +
            names(find(e.target)) +
            ' ' +
            (e.hit ? e.damage + 'ダメージ' : '回避'),
        ];
      if (e.type === 'expGained')
        return [names(find(e.unit)) + ' EXP +' + e.amount];
      if (e.type === 'unitArrived') return ['増援 ' + names(find(e.unit))];
      return [];
    });
    if (log.length && !battle.raw().result)
      el('notice').textContent = log.join(' ／ ');
    for (const e of result.events)
      if (e.type === 'levelUp') {
        const u = find(e.unit),
          p = at(u);
        p.x += pan.x; p.y += pan.y;
        const after = campaignEngine.core.statsAt(u.id, e.level);
        await playLevelUp(
          root,
          {
            name: names(u),
            portrait: portraits[gameId(u.id)],
            from: e.level - 1,
            to: e.level,
            at: p,
            stats: campaignEngine.data.STAT_KEYS.map((k, i) => ({
              label: campaignEngine.data.STAT_NAMES[i],
              before: after[i] - e.gains[k],
              after: after[i],
            })),
          },
          {},
        );
      }
    busy = false;
    footer.inert = false;
    if (treatment && !battle.raw().result && parent !== window)
      parent.postMessage('ep02:treatment', location.origin);
  }
  function finish() {
    progress.labGrowth = victoryGrowth(battle);
    progress.labRounds = battle.raw().turn;
    if (one) {
      delete one.labSnapshot;
      one.scene = 5;
      one.line = 0;
      one.result = 'victory';
      one.eastFarmWolvesRepelled = true;
      storeOne(one);
      location.replace('./chapter01.html?resume=ep01');
    }
    if (two) {
      storeTwo(two);
      parent.postMessage('ep02:withdrawal', location.origin);
    }
  }
  function retry() {
    battle = openEncounter(stage, campaign, undefined, undefined, rules);
    actor = inspected = target = destination = undefined;
    if (two) two.ch2_battle_healed = false;
    save();
    el('notice').textContent = '再挑戦します。';
    render();
  }
  save();
  render();
}
