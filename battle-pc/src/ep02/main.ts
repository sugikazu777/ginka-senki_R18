import '../adv/style.css';
import './style.css';
import { SpatialPlayer } from '../adv/spatial/player';
import { HollowBattle } from './battle';
import { clearGrid } from './grid';
import { drawBattle } from './board';
import { makeScene } from './scene';
import { initial, load, store, type Progress } from './progress';
import type { Pos } from '../s01/data';
import type { Segment } from './script';
import { CinemaAudio } from '../adv/cinemaAudio';
import { forest, porch, tense, soundFiles } from './art';
const title = document.querySelector<HTMLElement>('#episode-title')!;
const host = document.querySelector<HTMLElement>('#defense')!;
const resume = document.querySelector<HTMLButtonElement>('#resume')!;
let state: Progress = load() ?? initial(),
  game = new HollowBattle(),
  diagnostic = false;
let battleAudio: CinemaAudio | undefined;
let muted = false,
  automatic = false,
  instant = false;
function leaveBoard() {
  battleAudio?.dispose();
  battleAudio = undefined;
  clearGrid();
}
document.addEventListener('visibilitychange', () =>
  battleAudio?.visibility(document.hidden),
);
function save() {
  if (state.battle || state.mode === 'battle' || state.mode === 'event')
    state.battle = game.snapshot();
  store(state);
}
function menu() {
  title.style.backgroundImage =
    'linear-gradient(90deg,#101e21ed,transparent),url(' +
    (state.mode === 'clear' ? porch : forest) +
    ')';
  leaveBoard();
  host.replaceChildren();
  host.hidden = true;
  title.hidden = false;
  resume.hidden = !load() || state.mode === 'clear';
  document.querySelector<HTMLElement>('#complete')!.hidden =
    state.mode !== 'clear';
}
function event(type: Segment) {
  state.mode = 'event';
  state.event = type;
  state.line = 0;
  save();
  showStory();
}
function startBattle() {
  game = new HollowBattle();
  state.battle = game.snapshot();
  state.ch2_battle_healed = false;
  event('guide');
}
function finishBattle() {
  state.ch2_battle_healed = game.healed;
  state.scene = 5;
  state.line = 0;
  state.mode = 'adv';
  state.event = 'story';
  save();
  showStory();
}
function showStory() {
  leaveBoard();
  host.hidden = true;
  host.replaceChildren();
  title.hidden = true;
  const scene = makeScene(
    state.scene,
    state.ch2_battle_healed,
    state.mode === 'event' ? state.event : 'story',
    game
      .living('enemy')
      .map((u) => u.id)
      .concat(
        game.outcome === 'withdrawn' && game.lastRetreat
          ? [game.lastRetreat]
          : [],
      ),
  );
  const advance = () => {
    if (state.mode === 'event') {
      if (state.event === 'withdrawal') {
        finishBattle();
        return;
      }
      state.mode = 'battle';
      state.event = 'story';
      state.line = 0;
      save();
      board();
      return;
    }
    if (state.scene === 4) {
      startBattle();
      return;
    }
    if (state.scene === 6) {
      state.mode = 'clear';
      save();
      menu();
      return;
    }
    state.scene++;
    state.line = 0;
    save();
    showStory();
  };
  const p = new SpatialPlayer(scene, {
    autoStart: automatic,
    startBeat: state.line,
    onBeat: (i) => {
      state.line = i;
      save();
    },
    onClose: menu,
    onContinue: advance,
    onEnd: advance,
  });
  const control = (name: string) =>
    p.root.querySelector<HTMLButtonElement>('[data-spatial=' + name + ']')!;
  if (muted) control('sound').click();
  p.root.addEventListener('click', () => {
    muted = control('sound').getAttribute('aria-pressed') === 'true';
    automatic =
      control('auto').getAttribute('aria-pressed') === 'true' &&
      control('skip').getAttribute('aria-pressed') !== 'true';
    instant = control('instant').getAttribute('aria-pressed') === 'true';
  });
  if (instant) {
    const observer = new MutationObserver(() => {
      if (p.root.dataset.beat) {
        observer.disconnect();
        control('instant').click();
      }
    });
    observer.observe(p.root, {
      attributes: true,
      attributeFilter: ['data-beat'],
    });
  }
  p.root.classList.add('episode-two', 'scene-' + state.scene);
  p.root.querySelector('.spatial-background')!.setAttribute('alt', scene.title);
  p.root.querySelector('.spatial-loading')!.textContent =
    '場面を準備しています…';
}
function board() {
  host.hidden = false;
  title.hidden = true;
  if (!battleAudio) {
    battleAudio = new CinemaAudio();
    battleAudio.start(tense, undefined, soundFiles);
    battleAudio.moodTo('tense');
    if (muted) battleAudio.toggle();
  }
  drawBattle(host, game, diagnostic, cell, cmd);
  host.querySelector('[data-action=sound]')!.textContent = muted
    ? '音：切'
    : '音：入';
}
function cell(p: Pos) {
  if (game.phase !== 'ally') return;
  const who = game.occupied(p),
    a = game.selected;
  if (who && game.canAct(a)) {
    const heal = game.targets(a, true).includes(who);
    if (heal || game.targets(a).includes(who)) {
      const before = game.healed;
      const preview = game.prediction(a, who, heal);
      const box = document.createElement('dialog');
      box.innerHTML =
        '<p>' +
        who.name +
        '　HP ' +
        who.hp +
        ' → ' +
        preview.remaining +
        '</p><button class="confirm">' +
        (heal ? '薬草手当て' : '攻撃') +
        '</button><button class="cancel">戻る</button>';
      host.append(box);
      box.showModal();
      box
        .querySelector('.cancel')!
        .addEventListener('click', () => box.close());
      box.onclose = () => box.remove();
      box.querySelector('.confirm')!.addEventListener('click', () => {
        box.close();
        const ghost =
          who.team === 'enemy'
            ? (host
                .querySelector('[data-unit="' + who.id + '"]')
                ?.cloneNode(true) as SVGGElement)
            : undefined;
        game.act(who, heal);
        battleAudio?.sfx(heal ? 'cloth' : a.id === 'mina' ? 'bow' : 'blade');
        state.ch2_battle_healed = game.healed;
        save();
        if (!before && game.healed) {
          event('treatment');
          return;
        }
        board();
        if (ghost && who.hp === 0) {
          ghost.removeAttribute('data-unit');
          ghost.querySelectorAll('rect').forEach((el) => el.remove());
          host.querySelector('svg')!.append(ghost);
          const motion = ghost.animate(
            [
              { opacity: 1 },
              { opacity: 0, transform: 'translate(65px,-50px)' },
            ],
            { duration: 550, fill: 'forwards' },
          );
          void motion.finished.then(() => ghost.remove()).catch(() => {});
        }
      });
      return;
    }
  }
  if (who?.team === 'ally') game.select(who.id);
  else if (!who) game.previewMove(p);
  save();
  board();
}
function cmd(command: string) {
  if (command === 'sound') {
    muted = battleAudio?.toggle() ?? !muted;
    board();
    return;
  }
  if (command === 'close') {
    save();
    menu();
    return;
  }
  if (command === 'diag') {
    diagnostic = !diagnostic;
    board();
    return;
  }
  if (command === 'result') {
    if (game.phase === 'defeat') {
      startBattle();
      return;
    }
    event('withdrawal');
    return;
  }
  if (command === 'undo') game.cancelMove();
  if (command === 'wait') game.wait();
  if (command === 'end') game.enemyTurn();
  if (game.phase === 'defeat')
    game.say(
      game.outcome === 'breach'
        ? '野狼が窪みに入りました。'
        : '味方が戦闘不能になりました。',
    );
  if (game.phase === 'victory')
    game.say(
      game.outcome === 'held'
        ? '四ターン、窪みを守り抜きました。'
        : '二頭の野狼が森へ退きました。',
    );
  save();
  board();
}
document.querySelector<HTMLButtonElement>('#begin')!.onclick = () => {
  state = initial();
  game = new HollowBattle();
  save();
  showStory();
};
resume.onclick = () => {
  state = load() ?? initial();
  game = new HollowBattle();
  if (state.battle) Object.assign(game, state.battle);
  if (state.mode === 'battle') board();
  else showStory();
};
menu();

document.querySelector<HTMLButtonElement>('#begin')!.disabled = false;
