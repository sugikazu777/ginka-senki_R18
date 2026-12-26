import {CampaignStore} from '../campaign/store';
import {rulesForChapterStart, usesLab} from '../campaign/encounter';
import '../adv/style.css';
import './style.css';
import { SpatialPlayer } from '../adv/spatial/player';
import { HollowBattle } from './battle';
import { makeScene } from './scene';
import { initial, load, store, type Progress } from './progress';
import type { Segment } from './script';
import { asset, episodeScene } from './story';
import {load as firstChapter} from '../ep01/progress';
const title = document.querySelector<HTMLElement>('#episode-title')!;
const host = document.querySelector<HTMLElement>('#defense')!;
const resume = document.querySelector<HTMLButtonElement>('#resume')!;
let state: Progress = load() ?? initial(),
  game = new HollowBattle();

let muted = state.muted ?? false,
  automatic = false;
function save() {
  if (!state.rules && (state.battle || state.mode === 'battle' || state.mode === 'event'))
    state.battle = game.snapshot();
  store(state);
}
function menu() {
  title.style.backgroundImage =
    'linear-gradient(90deg,#101e21ed,transparent),url(' +
    (asset(state.mode === 'clear' ? 'EP02_S06-050_CG-42' : 'EP02_S01-002_CG-01')) +
    ')';
  host.replaceChildren();
  host.hidden = true;
  title.hidden = false;
  document.querySelector<HTMLElement>('#eris-entry')!.hidden = state.mode !== 'clear';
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
function startBattle(skipGuide = false) {
  game = new HollowBattle();
  if(!state.rules)state.battle = game.snapshot();
  delete state.labSnapshot;delete state.labGrowth;delete state.labRounds;
  state.ch2_battle_healed = false;
  if (skipGuide || state.storyVersion) {
    state.mode = 'battle';
    save();
    board();
  } else event('guide');
}
function finishBattle() {
  if(!state.rules)state.ch2_battle_healed = game.healed;
  delete state.labSnapshot;
  state.scene = 5;
  state.line = 0;
  state.mode = 'adv';
  state.event = 'story';
  save();
  showStory();
}
function showStory() {
  host.hidden = true;
  host.replaceChildren();
  title.hidden = true;
  const scene = state.storyVersion ? episodeScene(state, save) : makeScene(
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
    readingLabel: '第二話　'+scene.title.split('『')[0],
    previousScene:state.mode==='adv' && state.scene>1 && state.scene!==5 ? ()=>{
      automatic=false;
      state.scene--;
      const previous=state.storyVersion ? episodeScene(state,save) : makeScene(state.scene,state.ch2_battle_healed,'story');
      state.line=Math.max(0,previous.beats.map(beat=>!!beat.text).lastIndexOf(true));
      showStory();
    }:undefined,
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
    if (muted !== !!state.muted) { state.muted=muted; save(); }
    automatic =
      control('auto').getAttribute('aria-pressed') === 'true' &&
      control('skip').getAttribute('aria-pressed') !== 'true';
  });
  if(state.storyVersion) p.root.classList.add('episode-cg');
  p.root.classList.add('episode-two', 'scene-' + state.scene);
  p.root.querySelector('.spatial-background')!.setAttribute('alt', scene.title);
  p.root.querySelector('.spatial-loading')!.textContent =
    '場面を準備しています…';
}
function board() {
  title.hidden=true;host.hidden=false;
  const frame=document.createElement('iframe');
  frame.title='倒木の窪み・防衛戦';
  // 比較用: 親ページに ?battle=old を付けると、戦闘画面も旧実装で動かす
  frame.src=(usesLab(state.rules)?'./campaign-battle.html':'./stage01.html')+'?story=ep02'+(new URLSearchParams(location.search).get('battle')==='old'?'&battle=old':'');
  host.replaceChildren(frame);
  frame.focus({preventScroll:true});
}
window.addEventListener('message', e=>{
  if(e.origin!==location.origin||e.source!==host.querySelector('iframe')?.contentWindow||state.mode!=='battle')return;
  const saved=load();
  if(usesLab(saved?.rules)){
    state=saved;
    if(e.data==='ep02:withdrawal' && saved.labGrowth)event('withdrawal');
    if(e.data==='ep02:treatment' && saved.ch2_battle_healed)event('treatment');
    return;
  }
  if(!saved?.battle)return;
  game=Object.assign(new HollowBattle(),saved.battle);state=saved;
  if(e.data==='ep02:treatment'&&game.healed)event('treatment');
  if(e.data==='ep02:withdrawal'&&game.phase==='victory')event('withdrawal');
  if(e.data==='ep02:retry'&&(game.phase==='defeat'||game.phase==='victory'))startBattle(true);
  if(e.data==='ep02:menu')menu();
});
function newChapter(): Progress {
  const progress = initial();
  if (new URLSearchParams(location.search).get('battle')!=='old') {
    progress.storyVersion=2;
    progress.firstChoice=firstChapter()?.routeFlags?.choice??null;
    progress.muted=muted;
    progress.rules = rulesForChapterStart(new CampaignStore(localStorage).load().state, 1);
  }
  return progress;
}
document.querySelector<HTMLButtonElement>('#begin')!.onclick = () => {
  state = newChapter();
  game = new HollowBattle();
  save();
  showStory();
};
const battleBegin = document.querySelector<HTMLButtonElement>('#battle-begin')!;
battleBegin.onclick = () => {
  if (load() && !window.confirm('現在の第2話のセーブを更新し、防衛戦の最初からはじめますか？')) return;
  state = newChapter();
  state.scene = 4;
  startBattle(true);
};
battleBegin.disabled = false;
resume.onclick = () => {
  state = load() ?? initial();
  game = new HollowBattle();
  if (state.battle) Object.assign(game, state.battle);
  if (state.mode === 'battle') board();
  else showStory();
};
menu();

document.querySelector<HTMLButtonElement>('#begin')!.disabled = false;
