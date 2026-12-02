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
import { fieldImage, propImages, portraits, unitImages } from '../s01/art';
import { enemyIdleArt } from '../s01/enemyArt';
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
  const board = el('board'),
    commands = el('commands');
  const names = (u: Unit) => actorName(u, enemyIdleArt.get(u.id)?.name);
  const at = (p: Pos) => ({
    x: 640 + (p.x - p.y - (battle.raw().w - battle.raw().h) / 2) * 43,
    y: 61 + (p.x + p.y) * 18.5,
  });
  const title = stage === 0 ? '東の畑' : '倒木の窪み';
  root.querySelector('h1')!.textContent = '第' + (stage + 1) + '話　' + title;
  root.style.backgroundImage =
    'linear-gradient(#15203622,#17253040),url("' +
    (stage === 0 ? fieldImage : forest) +
    '")';
  el('objective').textContent =
    stage === 0 ? '勝利　敵を全て撃退' : '勝利　銀爪の迅狼を撃破';
  el('notice').textContent = '味方を選び、移動先と行動を選択してください。';
  root.addEventListener('pointerdown', () => bgm.unlock(), { once: true });
  addEventListener('pagehide', () => bgm.dispose());
  function save() {
    progress.labSnapshot = battle.snapshot();
    if (one) storeOne(one);
    if (two) storeTwo(two);
  }
  function button(parent: HTMLElement, label: string, click: () => void) {
    const b = document.createElement('button');
    b.textContent = label;
    b.onclick = () => {
      if (!busy) click();
    };
    parent.append(b);
    return b;
  }
  function select(u: Unit) {
    inspected = u;
    target = undefined;
    if (u.team === 'player' && !u.acted) {
      actor = u;
      destination = { x: u.x, y: u.y };
    }
    if (actor === u)
      el('notice').textContent =
        names(u) + 'の移動先を選択。射程内の対象はそのまま選べます。';
    render();
  }
  function clickCell(p: Pos) {
    const u = campaignEngine.core.unitAt(battle.raw(), p.x, p.y);
    if (actor && u) {
      const action: ActionCommand = {
        type: u.team === 'enemy' ? 'attack' : 'skill',
        unit: actor.uid,
        to: destination,
        target: u.uid,
      };
      if (battle.check(action).ok) {
        target = u;
        inspected = u;
        render();
        return;
      }
    }
    if (u) {
      select(u);
      return;
    }
    if (
      actor &&
      battle.reachable(actor.uid).some((t) => t.x === p.x && t.y === p.y)
    ) {
      destination = p;
      inspected = actor;
      target = undefined;
      el('notice').textContent =
        names(actor) + 'の移動先を仮選択。対象を選ぶか、ここで待機します。';
    }
    render();
  }
  const terrainMark: Record<string, string> = {
    forest: '林',
    mountain: '山',
    house: '家',
    fort: '砦',
  };
  function render() {
    const s = battle.raw();
    board.replaceChildren();
    commands.replaceChildren();
    el('party').replaceChildren();
    el('round').textContent = '味方フェーズ　' + s.turn;
    const reachable = new Set(
      actor ? battle.reachable(actor.uid).map((p) => p.x + ',' + p.y) : [],
    );
    for (let y = 0; y < s.h; y++)
      for (let x = 0; x < s.w; x++) {
        const tile = campaignEngine.core.terrain(s, x, y),
          p = at({ x, y }),
          cell = document.createElement('button');
        const u = campaignEngine.core.unitAt(s, x, y);
        cell.className =
          'cell ' +
          tile.id +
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
          (destination?.x === x && destination?.y === y ? ' chosen' : '');
        cell.style.left = p.x + 'px';
        cell.style.top = p.y + 'px';
        cell.dataset.cell = x + ',' + y;
        cell.title =
          (u ? names(u) + '　' : '') + tile.name + ' (' + x + ', ' + y + ')';
        cell.setAttribute('aria-label', cell.title);
        const mark = document.createElement('small');
        mark.textContent = terrainMark[tile.id] ?? '';
        cell.append(mark);
        cell.onclick = () => {
          if (!busy && !s.result) clickCell({ x, y });
        };
        board.append(cell);
        const prop = tile.id === 'forest' ? propImages.tree : tile.id === 'house' ? propImages.barn : undefined;
        if (prop && !u) {
          const scenery = document.createElement('img');
          scenery.className = 'terrain-prop';
          scenery.alt = '';
          scenery.src = prop;
          scenery.style.left = p.x + 'px';
          scenery.style.top = p.y + 'px';
          board.append(scenery);
        }
      }
    for (const u of s.units.filter((unit) => unit.alive)) {
      const p = at(u),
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
      board.append(piece);
      if (u.team === 'player')
        button(
          el('party'),
          names(u) + ' Lv.' + u.lv + (u.acted ? ' ✓' : ''),
          () => select(u),
        ).setAttribute('aria-pressed', String(actor === u));
    }
    const u = inspected ?? actor;
    const details = el('details');
    details.replaceChildren();
    if (u) {
      if (u.team === 'player') {
        const img = document.createElement('img');
        img.src = portraits[gameId(u.id)];
        img.alt = '';
        details.append(img);
      }
      const behavior = u.ai
        ? { guard: '守備', charge: '突撃', boss: '頭目' }[u.ai]
        : '';
      const hp = `HP ${u.hp}/${u.maxhp}`;
      const exp = u.team === 'player' ? `　EXP ${u.exp}/100` : '';
      const description = document.createElement('span');
      description.textContent = `${names(u)}　Lv.${u.lv}${exp}　${hp}
攻撃 ${campaignEngine.core.atkBase(u)}　技 ${u.skl}　速さ ${u.spd}　守備 ${u.def}　魔防 ${u.res}　移動 ${u.mov}
射程 ${u.weapon.rmin}～${u.weapon.rmax}　${behavior}`;
      details.append(description);
    }
    if (s.result) {
      const won = s.result === 'win';
      el('notice').textContent = won
        ? '勝利しました。'
        : '戦闘終了　再挑戦できます。';
      button(commands, won ? '物語へ進む' : '再挑戦', won ? finish : retry);
      return;
    }
    if (actor) {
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
        if (!battle.check(cmd).ok) continue;
        const pred = battle.predict(cmd);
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
      button(commands, '取消', () => {
        actor = inspected = target = destination = undefined;
        render();
      });
    }
    button(commands, 'フェーズ終了', () => void act({ type: 'endPhase' }));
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
    const result = battle.apply(cmd);
    if (!result.ok) return;
    busy = true;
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
    await showActions(result.events);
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
