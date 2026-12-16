import { bridgeArtGrid, bridgeReviewEngine, bridgeTitle } from './bridgeReview';
import { bridgeArtwork } from './bridgeArtwork';
import bridgeArt from '../../assets/images/collections/tactical-battle/ep03-berna-footpaths.webp?url';
import bridgeDetailArt from '../../assets/images/collections/tactical-battle/ep03-berna-footpaths-windows-hd.webp?url';
import {idleMapFrame, mapSpriteHeight, feetAnchorY, motionAtlases} from '../s01/detailTextures';
import { CELL_X, CELL_Y, farmBackdrop, screen, setBoardView } from '../s01/projection';
import {usesLab, defaultRules} from './encounter';
import {stableHash} from '../engine/battle/api';
import {battleCues, defenseLine} from '../ep02/defense';
import {artHeight, boardPadding, raisedBoard} from './raisedBoard';
import {den, hollowReviewEngine} from './hollowReview';
import {audioUrl} from '../ep01/adoptedAudio';
import {battleLines, beginBattleFlags, eastRoadEngine, isWagon, recordBattleEvents, wagonOf, type BattleLine} from './eastRoad';
import {normalizeRouteFlags} from '../ep01/routeFlags';
import wagonArt from '../../assets/images/collections/tactical-battle/v2/prop-cart.webp?url';
import {createLabBattle} from '../engine/battle/lab-rules';
import hollowArt from '../../assets/images/collections/tactical-battle/ep02-hollow-west-woodland.webp?url';
import hollowArtHD from '../../assets/images/collections/tactical-battle/ep02-hollow-west-woodland-hd.webp?url';
import hollowTrail from '../../assets/images/collections/tactical-battle/ep02-hollow-footpath-hd.webp?url';
import forestAnimal from '../../assets/images/creatures/forest-animals/forest-animal-parent.webp?url';
import forestKit from '../../assets/images/creatures/forest-animals/forest-animal-young.webp?url';
import './field.css';
import stageLayout from '../s01/style.css?inline';
import stageArt from '../s01/art.css?inline';
import {
  actorName,
  engineFor,
  gameId,
  openEncounter,
  victoryGrowth,
  type Episode,
} from './encounter';
import { CampaignStore } from './store';
import { initial as initialOne, load as loadOne, store as storeOne } from '../ep01/progress';
import { initial as initialTwo, load as loadTwo, store as storeTwo } from '../ep02/progress';
import { fieldImage, propImages, generatedTiles, portraits, unitImages, characterRoles, iconMarkup, iconAtlas, roleIcons } from '../s01/art';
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
import valleyScenery from '../../assets/images/collections/tactical-battle/east-farm-valley-panorama.webp?url';
import floatingValley from '../../assets/images/collections/tactical-battle/east-farm-floating-valley.webp?url';
import floatingCastle from '../../assets/images/collections/tactical-battle/east-farm-floating-castle.webp?url';
import floatingGarden from '../../assets/images/collections/tactical-battle/east-farm-floating-garden.webp?url';

const params = new URLSearchParams(location.search);
const story = params.get('story');
const stage: Episode | 2 = story === 'ep03' ? 2 : story === 'ep02' ? 1 : 0;
const bridgeReview = stage === 2;
const bridgeDetail = bridgeReview && params.get('detail') === 'windows-hd';
const chapter = stage === 0 ? 'chapter01.html' : 'chapter02.html';
const art = params.get('art');
const hollowReview = stage === 1 && (art === 'hollow-den' || art === 'floating-hollow');
const floatingBackdrops = new Map([
  ['floating-garden', floatingGarden],
  ['floating-castle', floatingCastle],
  ['floating-valley', floatingValley],
]);
const floatingBackdrop = floatingBackdrops.get(art ?? '');
const floatingReview = stage === 0 && floatingBackdrop !== undefined;
const artReview = bridgeReview || hollowReview || floatingReview;
const one: ReturnType<typeof loadOne> = floatingReview ? {...initialOne(),scene:7,rules:defaultRules} : stage === 0 ? loadOne() : null,
  two: ReturnType<typeof loadTwo> = hollowReview ? {...initialTwo(),mode:'battle',rules:defaultRules,storyVersion:art==='floating-hollow'?2:undefined} : stage === 1 ? loadTwo() : null;
const state = one ?? two;
const root = document.querySelector<HTMLElement>('#field')!;
const el = (id: string) => document.getElementById(id)!;
const bgm = new StageBgm();
// Both battles use the original 1672 × 941 HUD layout and artwork.
const hud = el('battle-hud');
const hudStyle = document.createElement('style');
hudStyle.textContent = '@scope (#battle-hud) {' + stageLayout + stageArt + '}';
document.head.append(hudStyle);
function fit() {
  const scale = Math.min(innerWidth / 1280, innerHeight / 760);
  root.style.width = innerWidth / scale + 'px';
  root.style.transform = 'scale(' + scale + ')';
  const hudScale = Math.min(innerWidth / 1672, innerHeight / 941) / scale;
  root.style.setProperty('--frame-pixel', 1 / scale + 'px');
  hud.style.setProperty('--frame-pixel', 1 / (scale * hudScale) + 'px');
  hud.style.width = innerWidth / (scale * hudScale) + 'px';
  hud.style.height = '941px';
  hud.style.top = (760 - 941 * hudScale) / 2 + 'px';
  hud.style.transform = 'scale(' + hudScale + ')';
  root.style.left = '0';
  root.style.top = (innerHeight - 760 * scale) / 2 + 'px';
}
fit();
addEventListener('resize', fit);
if (bridgeReview || (usesLab(state?.rules) && (one?.scene === 7 || two?.mode === 'battle')))
  play();
else location.replace('./' + chapter);

async function play() {
  const progress = state;
  const rules = progress?.rules ?? defaultRules;
  const baseEngine = engineFor(rules);
  const legacyHollow = stage === 1 && progress?.labSnapshot &&
    progress.labSnapshot.defHash === stableHash({cfg:baseEngine.cfg, map:baseEngine.data.STAGES[1].map});
  const defendHollow = stage === 1 && !legacyHollow;
  // 第1話は、荷馬車(戦わない味方)を足したエンジンで進める
  const campaignEngine = bridgeReview ? bridgeReviewEngine(baseEngine.cfg) : defendHollow ? hollowReviewEngine(baseEngine.cfg,two?.storyVersion?two:undefined) : stage === 0 ? eastRoadEngine(baseEngine.cfg) : baseEngine;
  // リリアルートのフラグと、この戦闘でもう表示した会話(どちらも進行データと一緒に保存する)
  const flags = normalizeRouteFlags(one?.routeFlags);
  const seen = new Set<string>(one?.battleEvents ?? []);
  if (one) one.routeFlags = flags;
  const hasWagon = (snapshot: NonNullable<NonNullable<typeof progress>['labSnapshot']>) =>
    !!(snapshot.state as {units?: {team?: string}[]} | null)?.units?.some(u => u.team === 'neutral');
  function startBattle(snapshot?: NonNullable<typeof progress>['labSnapshot']) {
    if (artReview) return createLabBattle(campaignEngine, {
      stage, roster:campaignEngine.core.standardRoster(stage), seed:crypto.getRandomValues(new Uint32Array(1))[0],
      chapterId: bridgeReview ? 'ep03' : stage === 0 ? 'ep01' : 'ep02', battleId: bridgeReview ? 'ep03-bridge-review' : floatingReview ? 'ep01-floating-review' : 'ep02-hollow-review',
    });
    // 荷馬車のいない途中データ(台本 v1 の頃の保存)は、戦闘の最初から始め直す
    const resume = snapshot && (stage !== 0 || hasWagon(snapshot)) ? snapshot : undefined;
    const opened = openEncounter(stage, new CampaignStore(localStorage).load().state, resume, undefined, rules, campaignEngine);
    if (stage === 0 && !resume) { beginBattleFlags(opened.raw(), flags); seen.clear(); }
    return opened;
  }
  let battle = startBattle(progress?.labSnapshot);
  const idleFrames = new Map<string,HTMLCanvasElement>();
  await Promise.all(battle.raw().units.filter(u => u.team === 'player').map(async u => {
    const id = gameId(u.id);
    idleFrames.set(id, await idleMapFrame(id));
  }));
  let actor: Unit | undefined,
    inspected: Unit | undefined,
    destination: Pos | undefined,
    target: Unit | undefined,
    busy = false;
  const walking = new WalkVideo();
  let positioned = false;
  const board = el('board'),
    commands = el('commands');
  const names = (u: Unit) => two?.storyVersion && u.boss ? '銀爪の迅狼' : isWagon(u) ? u.name : actorName(u, enemyIdleArt.get(u.id)?.name);
  const at = (p: Pos) => ({
    x: (p.x + p.y - (battle.raw().w + battle.raw().h - 2) / 2) * CELL_X,
    y: (p.y - p.x + (battle.raw().w - battle.raw().h) / 2) * CELL_Y,
  });
  const title = bridgeReview ? bridgeTitle : stage === 0 ? '東の街道' : '倒木の窪み';
  const illustratedFarm = stage === 0 && battle.raw().w === 16 && battle.raw().h === 11;
  root.classList.toggle('illustrated-farm', illustratedFarm || defendHollow || bridgeReview);
  if (bridgeReview || stage === 0) document.title = '銀花戦記 — ' + title;
  root.querySelector('h1')!.textContent = '第' + (stage + 1) + '話　' + title;
  const reviewBackdrop = art === 'hollow-den'
    ? (new URLSearchParams(location.search).get('detail') === 'original' ? hollowArt : hollowTrail)
    : hollowArtHD;
  root.style.backgroundImage = illustratedFarm || defendHollow || bridgeReview ? 'url("' + (defendHollow ? reviewBackdrop : (floatingBackdrop ?? floatingValley)) + '")' :
    'linear-gradient(#15203622,#17253040),url("' +
    (stage === 0 ? fieldImage : forest) +
    '")';
  el('defeat').textContent = '敗北　' + campaignEngine.core.loseText();
  el('objective').textContent =
    stage === 0 ? '勝利　敵を全て撃退' : '勝利　銀爪の迅狼を撃破';
  el('notice').textContent = '味方を選び、移動先と行動を選択してください。';
  if (defendHollow) {
    el('objective').textContent = '勝利　小獣を守り、敵を全滅';
    el('defeat').textContent = '敗北　窪みへの侵入／味方全滅';
    el('notice').textContent = '倒木の親子を守り、戦場の敵を全滅させてください。';
  }
  if (bridgeReview) {
    el('objective').textContent = '勝利　古橋を8ターン防衛';
    el('notice').textContent = 'フィオナたちと古橋を8ターン守ってください。';
  }
  if(two?.storyVersion){
    el('objective').textContent='勝利　銀爪の迅狼を退ける';
    el('notice').textContent=two.herbSide?'苦い草で'+(two.herbSide==='A'?'正面の合流点':'南の獣道')+'を塞ぎました。':'銀爪の迅狼を退け、小獣の親子を守ってください。';
  }
  root.addEventListener('pointerdown', () => {if(!two?.muted) bgm.unlock()}, { once: true });
  addEventListener('pagehide', () => bgm.dispose());
  const panel = el('intel-panel');
  const pages = ['conditions','intel','units'] as const;
  type MenuPage = typeof pages[number];
  let shownPage: MenuPage | undefined;
  let pinned = false;
  root.style.setProperty('--hud-icons', 'url("' + iconAtlas + '")');
  function textElement(tag: string, text: string) {
    const node = document.createElement(tag);
    node.textContent = text;
    return node;
  }
  function fillPanel(page: MenuPage) {
    const s = battle.raw(), content = el('panel-content');
    el('panel-title').textContent = {conditions:'勝利・敗北条件', intel:'戦場情報', units:'ユニット一覧'}[page];
    content.replaceChildren();
    if (page === 'units') {
      for (const team of ['player','enemy'] as const) {
        content.append(textElement('h3', team === 'player' ? '味方' : '敵'));
        for (const u of s.units.filter(u => (u.team === team || (team === 'player' && isWagon(u))) && u.alive)) {
          const row = document.createElement('div');
          row.className = 'unit-row';
          row.append(textElement('b', names(u)), textElement('span', 'Lv.' + u.lv),
            textElement('span', 'HP ' + u.hp + ' / ' + u.maxhp));
          content.append(row);
        }
      }
    } else if (page === 'conditions') {
      content.append(...['objective','defeat'].map(id => textElement('p', el(id).textContent ?? '')));
    } else {
      content.append(...['objective','defeat','round','remaining'].map(id => textElement('p', el(id).textContent ?? '')));
      content.append(textElement('p', '敵残数　' + s.units.filter(u => u.team === 'enemy' && u.alive).length));
    }
  }
  function showMenu(page?: MenuPage, pin = false) {
    shownPage = page;
    pinned = pin;
    panel.hidden = !page;
    el('close-panel').hidden = !pin;
    for (const id of pages) el(id).setAttribute('aria-expanded', String(id === page));
    if (page) fillPanel(page);
  }
  const menu = panel.parentElement!;
  for (const page of pages) {
    const trigger = el(page);
    trigger.removeAttribute('title');
    trigger.setAttribute('aria-controls', panel.id);
    trigger.setAttribute('aria-expanded','false');
    trigger.onpointerenter = event => { if (!pinned && event.pointerType !== 'touch') showMenu(page); };
    trigger.onfocus = () => { if (!pinned) showMenu(page); };
    trigger.onclick = () => pinned && shownPage === page ? showMenu() : showMenu(page, true);
  }
  menu.onpointerleave = () => { if (!pinned) showMenu(); };
  menu.addEventListener('focusout', event => { if (!pinned && !menu.contains(event.relatedTarget as Node | null)) showMenu(); });
  el('close-panel').onclick = () => { if (shownPage) el(shownPage).focus(); showMenu(); };
  document.addEventListener('pointerdown', event => { if (shownPage && !menu.contains(event.target as Node)) showMenu(); });
  el('intel').insertAdjacentHTML('afterbegin', iconMarkup(1));
  el('units').insertAdjacentHTML('afterbegin', iconMarkup(2));
  function save() {
    if (artReview || !progress) return;
    progress.labSnapshot = battle.snapshot();
    if (one) { one.routeFlags = flags; one.battleEvents = [...seen]; storeOne(one); }
    if (two) storeTwo(two);
  }
  function button(parent: HTMLElement, label: string, click: () => void) {
    const b = document.createElement('button');
    b.textContent = label;
    if (parent === commands) {
      const action = label.split(' ')[0];
      const index = ({移動:9, 攻撃:10, 技:11, 回復:11, 待機:12} as Record<string, number>)[action];
      b.replaceChildren(textElement('span', label));
      if (index !== undefined) b.insertAdjacentHTML('afterbegin', iconMarkup(index));
      else if (action === '行動終了' || action === '取消') {
        b.id = action === '取消' ? 'cancel' : 'end';
        const icon = textElement('i', action === '取消' ? '↶' : '⚑');
        icon.className = 'cancel-icon';
        icon.setAttribute('aria-hidden','true');
        b.prepend(icon);
      }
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
    focusOn(u);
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
    else if (isWagon(u))
      el('notice').textContent = names(u) + '　' + supplyNote(u);
    else if (u.team === 'enemy')
      el('notice').textContent = names(u) + '　赤：攻撃範囲' + (u.ai === 'boss' ? '（定位置）' : '　橙：移動範囲') + '。もう一度選ぶと閉じます。';
    render();
  }
  const supplyNote = (w: Unit) => (w.supplies ?? 0) > 0
    ? '隣のマスの味方は、この戦闘で一度だけ補給（HP+' + (w.supplyHeal ?? 0) + '）を受けられます。'
    : '補給は使い切りました。';
  /** ゲーム内の確認表示(ブラウザの confirm の代わり)。はい=true */
  function ask(message: string, yes: string, no = 'やめる') {
    return new Promise<boolean>(resolve => {
      const dialog = document.createElement('dialog');
      dialog.className = 'field-confirm';
      const done = (answer: boolean) => { dialog.close(); dialog.remove(); resolve(answer); };
      const accept = textElement('button', yes), decline = textElement('button', no);
      accept.className = 'accept';
      accept.onclick = () => done(true);
      decline.onclick = () => done(false);
      const actions = document.createElement('div');
      actions.append(accept, decline);
      dialog.append(textElement('p', message), actions);
      dialog.oncancel = event => { event.preventDefault(); done(false); };
      // Esc などが盤面の操作(取消)へ伝わらないようにする
      dialog.onkeydown = event => event.stopPropagation();
      document.body.append(dialog);
      dialog.showModal();
      accept.focus();
    });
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
          node.style.zIndex = String(2000 + Math.round(screen.y));
          const edge = Math.min(Math.floor(progress * steps), steps - 1);
          const from = at(path[edge]), to = at(path[edge + 1]);
          const left = to.x < from.x, back = to.y < from.y;
          const direction = back ? (left ? 'left' : 'up') : (left ? 'down' : 'right');
          if (walking.frame(direction, 1, id)) {
            if (walking.surface.parentElement !== node) node.prepend(walking.surface);
            node.classList.add('walking');
          } else {
            node.classList.remove('walking');
            const atlas = motionAtlases[(id + (left ? '-left' : '') + '.webp') as keyof typeof motionAtlases];
            const frame = pose.frame % 4 + (back ? 4 : 0);
            const image = node.querySelector<HTMLElement>('.map-figure')!;
            image.style.backgroundImage = 'url("' + atlas + '")';
            image.style.backgroundPosition = (frame%4)*100/3 + '% ' + Math.floor(frame/4)*50 + '%';
            image.classList.add('atlas-step');
          }
        });
      }
  }
  let path: Pos[] = [];
  let selectedTile: Pos | undefined;
  const world = document.createElement('div');
  world.className = 'board-world';
  world.style.setProperty('--battle-scenery', root.style.backgroundImage);
  const fittedValley = illustratedFarm && (floatingBackdrop ?? floatingValley) === floatingValley;
  const floatingHollow = defendHollow && art !== 'hollow-den';
  root.classList.toggle('corner-frame-preview', fittedValley || floatingHollow || bridgeReview);
  if (fittedValley || floatingHollow || bridgeReview) {
    root.style.backgroundImage = 'url("' + valleyScenery + '")';
    root.style.backgroundSize = 'cover';
    board.style.backgroundColor = 'transparent';
  }
  board.append(world);
  for (const [key,url] of Object.entries(generatedTiles)) world.style.setProperty('--tile-'+key, 'url('+url+')');
  board.title = '左クリックで選択・確定、右クリックで一段戻る。左右ドラッグで盤面を移動。';
  const minZoom = floatingHollow ? 0.3 : 0.5;
  let zoom = 1;
  // pan is the screen position of the middle of the LAB grid, in field pixels.
  let centerX = board.clientWidth / 2;
  let pan = {x:centerX, y:280};
  const scale = () => hud.getBoundingClientRect().height / 941 * root.offsetWidth / root.getBoundingClientRect().width * zoom;
  const clamp = (v:number, lo:number, hi:number) => Math.max(lo,Math.min(hi,v));
  function camera(next:Pos) {
    const k = scale();
    const span = (battle.raw().w + battle.raw().h - 2) / 2;
    pan = {x:clamp(next.x, centerX - span*CELL_X*k, centerX + span*CELL_X*k),
      y:clamp(next.y, 265 - span*CELL_Y*k, 265 + span*CELL_Y*k)};
    world.style.transform = 'translate(' + pan.x + 'px,' + pan.y + 'px) scale(' + k + ')';
  }
  function focusOn(unit:Pos) {
    const point = at(unit), k = scale();
    const x = point.x*k + pan.x, y = point.y*k + pan.y;
    camera({x:pan.x + clamp(x,155,board.clientWidth-280)-x, y:pan.y + clamp(y,95,404)-y});
  }
  function changeZoom(value:number, anchor:Pos = {x:centerX,y:245}) {
    const next = clamp(value,minZoom,2), ratio = next/zoom;
    zoom = next;
    camera({x:anchor.x + (pan.x-anchor.x)*ratio, y:anchor.y + (pan.y-anchor.y)*ratio});
    el('zoom-reset').textContent = Math.round(zoom*100) + '%';
    (el('zoom-out') as HTMLButtonElement).disabled = zoom <= minZoom;
    (el('zoom-in') as HTMLButtonElement).disabled = zoom >= 2;
  }
  // Align the first deployment cell with Lilia's original East Fields cell (4,8).
  // Use the deployment definition so loading a mid-battle save never shifts the ground.
  const ground = document.createElement('div');
  ground.className = 'farm-ground';
  // Anchor the terrain and the playable grid to the same point in the painting.
  const hollow = {x:464.5,y:494.8,dx:43.5,dy:30.8};
  if (floatingHollow || bridgeReview) {
    const g = bridgeReview ? bridgeArtGrid : {ox:464.5-(den.x+den.y)*43.5,oy:494.8-(den.y-den.x)*30.8,dx:43.5,dy:30.8};
    const terrainArt = bridgeReview ? await bridgeArtwork(bridgeDetail ? bridgeDetailArt : bridgeArt) : reviewBackdrop;
    const terrain = await raisedBoard(terrainArt,battle.raw().w,battle.raw().h,g.ox,g.oy,g.dx,g.dy);
    ground.style.background = 'none';
    Object.assign(terrain.style,{position:'absolute',width:'100%',height:(1+2*boardPadding/artHeight)*100+'%',top:-boardPadding/artHeight*100+'%'});
    ground.append(terrain);
    ground.classList.add('raised-hollow');
  }
  // Outline of the raised board and its two exposed soil faces on the painted master.
  if (fittedValley) ground.style.clipPath = 'polygon(14.82815% 57.12320%, 55.67288% 5.83614%, 85.17185% 42.87680%, 85.17185% 45.46939%, 44.32712% 96.75645%, 14.82815% 59.71580%)';
  if (!stage && !illustratedFarm) for (const y of [-1,0,1]) for (const x of [-1,0,1]) {
    const tile = document.createElement('div');
    tile.style.transform = 'translate('+x*100+'%,'+y*100+'%) scale('+(x?-1:1)+','+(y?-1:1)+')';
    ground.append(tile);
  }
  function registerFarm() {
    if (bridgeReview) {
      const {ox,oy,dx,dy} = bridgeArtGrid;
      const p = at({x:0,y:0}), sx=CELL_X/dx, sy=CELL_Y/dy;
      Object.assign(ground.style,{width:1672*sx+'px',height:artHeight*sy+'px',left:p.x-ox*sx+'px',top:p.y-oy*sy+'px'});
      return;
    }
    if (defendHollow) {
      // Register the hollow mouth in the supplied 1672 × 941 painting to its defense cell.
      const p = at(den), sx = CELL_X / hollow.dx, sy = CELL_Y / hollow.dy;
      Object.assign(ground.style, {width:1672*sx+'px',height:941*sy+'px',left:p.x-hollow.x*sx+'px',top:p.y-hollow.y*sy+'px'});
      return;
    }
    if (illustratedFarm) {
      // The painted master uses half-cell axes of 80 and 80/sqrt(2) on a 3072 × 1728 canvas.
      const width = 3072 * CELL_X / 80 * (3840 / 3346);
      const height = 1728 * CELL_Y / (80 / Math.SQRT2) * (2160 / 1880);
      Object.assign(ground.style, {width: width+'px', height: height+'px', left: -width/2+'px', top: -height/2+'px'});
      return;
    }
    const bounds = farmBackdrop(hud.offsetWidth);
    const [x,y] = battle.raw().stage.players.lilia;
    const deployment = at({x,y}), original = screen({x:4,y:8});
    ground.style.left = bounds.x+deployment.x-original.x+'px';
    ground.style.top = bounds.y+deployment.y-original.y+'px';
    ground.style.width = bounds.width+'px';
    ground.style.height = bounds.height+'px';
  }
  function project() {
    setBoardView('wide130');
    world.style.setProperty('--cell-width',2*CELL_X+'px');
    world.style.setProperty('--cell-height',2*CELL_Y+'px');
    if (!stage || defendHollow || bridgeReview) { registerFarm(); return; }
    const span = battle.raw().w+battle.raw().h+3;
    world.style.setProperty('--ground-width', (span*CELL_X+1600)+'px');
    world.style.setProperty('--ground-height',(span*CELL_Y+1100)+'px');
  }
  project();
  const partyLead = battle.raw().units.find(u => u.team === 'player' && u.alive);
  if (defendHollow) {
    const inspectDen = new URLSearchParams(location.search).get('zoom') === '100';
    changeZoom(inspectDen || floatingHollow ? 1 : 0.55);
    const focus = inspectDen ? at(den) : floatingHollow ? at({x:2,y:3}) : {x:0,y:0};
    camera({x:centerX-focus.x*scale(),y:(floatingHollow && !inspectDen ? 290 : 250)-focus.y*scale()});
  } else if (illustratedFarm || bridgeReview) {
    const inspectBridge = bridgeReview && (bridgeDetail || params.get('zoom') === '100');
    changeZoom(inspectBridge ? 1 : fittedValley ? 0.6 : 0.5);
    camera({x:centerX,y:305});
  } else if (partyLead) {
    const lead = at(partyLead);
    camera({x:centerX-240-lead.x*scale(), y:340-lead.y*scale()});
  } else camera(pan);
  el('zoom-in').onclick = () => changeZoom((Math.floor(zoom*10+.00001)+1)/10);
  el('zoom-out').onclick = () => changeZoom((Math.ceil(zoom*10-.00001)-1)/10);
  el('zoom-reset').onclick = () => changeZoom(1);
  board.addEventListener('wheel', e => {
    e.preventDefault();
    if (press || !e.deltaY) return;
    const rect = board.getBoundingClientRect(), k = board.offsetWidth/rect.width;
    const delta = e.deltaY*(e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 941 : 1);
    changeZoom(zoom*Math.exp(-clamp(delta,-200,200)*.0015), {x:(e.clientX-rect.left)*k,y:(e.clientY-rect.top)*k});
  }, {passive:false});
  addEventListener('resize', () => {
    const previousCenter = centerX;
    centerX = board.clientWidth / 2;
    if (!stage || defendHollow || bridgeReview) registerFarm();
    camera({x:pan.x + centerX - previousCenter, y:pan.y});
  });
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
    camera({x:press.start.x+dx/scale, y:press.start.y+dy/scale});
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
      const waiting = actor;
      if (positioned || await ask(names(waiting) + 'はこのマスで待機しますか？', '待機する'))
        if (actor === waiting) await act({type:'wait',unit:waiting.uid,to:destination});
      return;
    }
    if (actor && u && isWagon(u)) {
      // 荷馬車: 隣にいれば「補給を受ける」が出ている。もう一度押すと補給を受ける
      const supply: ActionCommand = {type:'supply',unit:actor.uid,to:destination};
      if (battle.check(supply).ok) {
        if (inspected === u) { await act(supply); return; }
        inspected = u;
        render();
        el('notice').textContent = names(u) + '　もう一度選ぶか「補給を受ける」で、HPを回復します。';
        return;
      }
      if (positioned) { el('notice').textContent = names(u) + '　' + supplyNote(u); return; }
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
    if (busy || pinned || battle.raw().result) return;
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
  addEventListener('keydown', event => {if (event.key === 'Escape') { if (shownPage) { el(shownPage).focus(); showMenu(); } else cancel(); }});
  const terrainMark: Record<string, string> = {
    forest: '林',
    mountain: '山',
    house: '家',
    fort: '砦',
  };
  function render() {
    const s = battle.raw();
    world.replaceChildren();
    if (!stage || defendHollow || bridgeReview) world.append(ground);
    if (defendHollow) {
      const p = at(den), animal = new Image(), kit = new Image(), marker = document.createElement('div');
      animal.src = forestAnimal;
      animal.alt = '森の小獣（防衛地点）';
      kit.src = forestKit;
      kit.alt = '小さな獣';
      Object.assign(animal.style,{inset:'auto auto 0 0',width:'86px'});
      Object.assign(kit.style,{inset:'auto 0 0 auto',width:'57px',height:'51px'});
      marker.className = 'piece hollow-animal';
      Object.assign(marker.style,{left:p.x+'px',top:p.y+'px',width:'143px',height:'72px',pointerEvents:'none',zIndex:String(2000+Math.round(p.y)-1)});
      marker.append(animal,kit,textElement('b','森の小獣の親子'));
      world.append(marker);
    }
    commands.replaceChildren();
    el('cards').replaceChildren();
    const targets = el('targets');
    targets.replaceChildren();
    targets.hidden = true;
    el('round').textContent = '味方フェーズ　' + s.turn;
    el('remaining').textContent = '行動可能 ' + s.units.filter(u => u.team === 'player' && u.alive && !u.acted).length + '人';
    if (shownPage) fillPanel(shownPage);
    const reachable = new Set(
      actor && !positioned ? battle.reachable(actor.uid).map((p) => p.x + ',' + p.y) : [],
    );
    const attackRange = actor && actor.weapon.type !== 'staff'
      ? positioned && destination
        ? new Set(campaignEngine.core.rangeTiles(s,destination.x,destination.y,actor.weapon).map(p => p.x+','+p.y))
        : campaignEngine.core.threatTiles(s,actor)
      : undefined;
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
          (reachable.has(x + ',' + y) ? ' reachable' : (!u || u.team === 'enemy') && attackRange?.has(x + ',' + y) ? ' attack-range' : '') +
          (actor &&
          u &&
          battle.check(isWagon(u) ? {type:'supply', unit:actor.uid, to:destination} : {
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
        if (defendHollow && x === den.x && y === den.y) cell.title = '森の小獣の窪み（防衛地点）　' + cell.title;
        cell.setAttribute('aria-label', cell.title);
        const mark = document.createElement('small');
        mark.textContent = terrainMark[tile.id] ?? '';
        cell.append(mark);
        if(s.stage.enemyBlock?.x===x && s.stage.enemyBlock.y===y){
          cell.title+='　苦い草（狼は通行不可）';
          cell.classList.add('herb-block');
        }
        cell.onclick = event => {
          if (event.detail === 0 && !busy && !s.result) clickCell({ x, y });
        };
        world.append(cell);
        const prop = tile.id === 'forest' ? propImages.tree : tile.id === 'house' ? propImages.barn : undefined;
        if (prop && !u && !illustratedFarm && !defendHollow && !bridgeReview) {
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
        wagon = isWagon(u),
        art = wagon ? {width:112, url:wagonArt} : enemyIdleArt.get(u.id),
        piece = document.createElement('div');
      piece.className =
        'piece ' + (wagon ? 'wagon' : u.team) + (u.boss ? ' boss' : '') + (u.acted && !wagon ? ' acted' : '');
      piece.style.cssText =
        'left:' +
        p.x +
        'px;top:' +
        p.y +
        'px;width:' +
        (art ? art.width : 100) +
        'px;height:' +
        (art ? art.width : 120) +
        'px;z-index:' +
        (2000 + Math.round(p.y));
      piece.dataset.unit = u.uid;
      if (u.team === 'enemy') piece.dataset.enemyCell = u.x + ',' + u.y;
      const id = gameId(u.id);
      const frame = u.team === 'player' ? idleFrames.get(id) : undefined;
      if (frame) {
        const h = mapSpriteHeight(id);
        piece.style.setProperty('--figure-height', h+'px');
        piece.style.setProperty('--figure-width', h*frame.width/frame.height+'px');
        piece.style.setProperty('--foot-offset', -h*(1-feetAnchorY)+'px');
        const figure = document.createElement('span');
        figure.className = 'map-figure';
        figure.setAttribute('role','img');
        figure.setAttribute('aria-label',names(u));
        figure.append(frame);
        piece.append(figure);
      } else {
        const img = new Image();
        img.src = art?.url ?? unitImages[id];
        img.alt = names(u);
        piece.append(img);
      }
      const badge = document.createElement('b');
      badge.className = 'map-hp';
      updateMapHp(badge, u, u.hp);
      piece.append(badge);
      world.append(piece);
    }
    const deployed = s.units.filter(unit => unit.team === 'player');
    // 部隊欄には、この戦闘に出ている(加入済みの)人物だけを並べる。まだ出会っていない人物は出さない
    const cardIds = fittedValley ? campaignEngine.data.CHAR_ORDER.filter(id => deployed.some(unit => unit.id === id)) : deployed.filter(unit => unit.alive).map(unit => unit.id);
    for (const labId of cardIds) {
      const unit = deployed.find(unit => unit.id === labId);
      const id = gameId(labId);
      const name = unit ? names(unit) : id === 'rosa' ? 'ローザ' : campaignEngine.data.CHARS[labId].name;
      const card = document.createElement('button');
      card.className = 'card';
      card.disabled = !unit?.alive;
      card.classList.toggle('selected', !!unit && actor === unit);
      card.classList.toggle('acted', !!unit?.acted);
      card.setAttribute('aria-pressed', String(!!unit && actor === unit));
      const portrait = new Image();
      portrait.className = 'portrait';
      portrait.src = portraits[id];
      portrait.alt = '';
      if (fittedValley) {
        const crop = document.createElement('div');
        crop.className = 'card-portrait-window';
        crop.append(portrait);
        card.append(crop);
      } else {
        card.append(portrait);
      }
      card.append(textElement('b', name));
      card.insertAdjacentHTML('beforeend', iconMarkup(roleIcons[id], 'role-emblem'));
      if (unit?.alive) {
        card.onclick = async () => {
          if (busy) return;
          if (positioned && actor && unit !== actor) await rollback(actor);
          if (!positioned) select(unit);
        };
        const hp = document.createElement('meter');
        hp.max = unit.maxhp;
        hp.value = unit.hp;
        hp.setAttribute('aria-label', name + ' HP ' + unit.hp + '/' + unit.maxhp);
        const health = textElement('span', 'HP ' + unit.hp + ' / ' + unit.maxhp);
        health.className = 'health';
        const status = textElement('small', unit.acted ? '行動済み' : 'Lv.' + unit.lv + '　行動可能');
        status.className = 'status';
        card.append(health, hp, status);
      } else {
        const status = textElement('span', unit ? '戦闘不能' : '未出撃');
        status.className = 'health';
        card.append(status);
      }
      el('cards').append(card);
    }
    const u = inspected ?? actor ?? s.units.find(unit => unit.team === 'player' && unit.alive);
    const context = el('unit-context');
    context.replaceChildren();
    if (u) {
      const character = u.team === 'player' ? campaignEngine.data.CHARS[u.id] : undefined;
      if (character?.skillName) {
        context.append(textElement('strong', character.skillName), textElement('p', character.skillDesc));
      }
      const feet = positioned && u === actor && destination ? destination : u;
      const terrain = campaignEngine.core.terrain(s, feet.x, feet.y);
      const effects = ['移動コスト ' + terrain.cost, '守備 +' + terrain.def, '回避 +' + terrain.avo];
      if (terrain.heal) effects.push('HP回復 ' + Math.round(terrain.heal * 100) + '%');
      if (terrain.noArmor) effects.push('重装進入不可');
      context.append(textElement('strong', '足元の地形　' + terrain.name), textElement('p', effects.join('　')));
    }
    const details = el('details');
    details.replaceChildren();
    if (u) {
      const ally = u.team === 'player', wagon = isWagon(u), id = gameId(u.id);
      const img = new Image();
      img.src = ally ? portraits[id] : wagon ? wagonArt : enemyIdleArt.get(u.id)?.url ?? '';
      img.alt = '';
      img.className = ally ? 'detail-portrait' : 'detail-portrait enemy-portrait';
      const body = document.createElement('div');
      body.className = 'detail-copy';
      const role = ally ? characterRoles[id] : wagon ? '補給' : u.boss ? '頭目' : '通常敵';
      const unitName = names(u);
      const heading = textElement('h2', unitName);
      heading.className = 'unit-name';
      if (ally) {
        heading.insertAdjacentHTML('afterbegin', iconMarkup(roleIcons[id], 'unit-type-icon'));
      } else {
        const icon = new Image();
        icon.src = img.src;
        icon.alt = '';
        icon.className = 'unit-type-icon';
        heading.prepend(icon);
      }
      if (!wagon) heading.append(textElement('small', 'LV' + u.lv));
      body.append(textElement('small', (ally ? '' : wagon ? 'SUPPORT / ' : 'ENEMY / ') + role),
        heading);
      if (wagon) body.append(textElement('p', '戦わない味方。' + supplyNote(u)));
      else if (!ally) body.append(textElement('p', {guard:'守備',charge:'突撃',boss:'頭目'}[u.ai!] ?? ''));
      const gauges = document.createElement('div');
      gauges.className = 'unit-gauges';
      function addGauge(label:string, value:number, max:number) {
        const row = document.createElement('div');
        const meter = document.createElement('meter');
        meter.max = max;
        meter.value = value;
        meter.setAttribute('aria-label', unitName + ' ' + label);
        row.append(textElement('span', label + ' ' + value + '/' + max), meter);
        gauges.append(row);
      }
      addGauge('HP', u.hp, u.maxhp);
      if (ally) addGauge('EXP', u.exp, 100);
      body.append(gauges);
      const stats = document.createElement('div');
      stats.className = 'stats';
      if (!wagon) for (const [label, value] of Object.entries({攻撃:campaignEngine.core.atkBase(u), 技量:u.skl, 速さ:u.spd, 守備:u.def, 魔防:u.res, 移動:u.mov, 射程:u.weapon.rmin === u.weapon.rmax ? u.weapon.rmin : u.weapon.rmin + '～' + u.weapon.rmax})) {
        const stat = textElement('span', label);
        stat.append(textElement('b', String(value)));
        stats.append(stat);
      }
      body.append(stats);
      details.append(img, body);
    }
    if (s.result) {
      const won = s.result === 'win';
      el('notice').textContent = won
        ? '勝利しました。'
        : '戦闘終了　再挑戦できます。';
      if (artReview) button(commands, 'もう一度試す', retry);
      else button(commands, won ? '物語へ進む' : '再挑戦', won ? finish : retry);
      return;
    }
    const move = button(commands, '移動', () => {
      if (actor) select(actor);
    });
    move.disabled = !actor || positioned;
    move.classList.toggle('active', !!actor && !positioned && !target);
    const selected = actor;
    const options = selected ? s.units.filter(t => battle.check({
      type: selected.weapon.type === 'staff' ? 'skill' : 'attack', unit:selected.uid, to:destination, target:t.uid,
    }).ok) : [];
    const pick = (unit: Unit) => { inspected = target = unit; render(); };
    if (!target) {
      for (const unit of options) {
        button(targets, (actor?.weapon.type === 'staff' ? '回復対象　' : '攻撃対象　') + names(unit), () => pick(unit));
      }
    }
    for (const [type,label] of [['attack','攻撃'],['skill','技'],['wait','待機']] as const) {
      const cmd = {type, unit:actor?.uid ?? '', to:destination, target:target?.uid};
      const valid = !!actor && battle.check(cmd).ok;
      const canPick = !target && options.length > 0 && (type === 'skill' ? actor?.weapon.type === 'staff' : type === 'attack' && actor?.weapon.type !== 'staff');
      const prediction = valid && target ? battle.predict(cmd) : null;
      const b = button(commands, type === 'skill' && valid ? '回復' : label, () => {
        if (valid) void act(cmd);
        else if (canPick) pick(options[0]);
      });
      b.disabled = !valid && !canPick;
      b.classList.toggle('active', !!prediction);
      if (valid && type === 'attack' && target && actor && destination) {
        const f = campaignEngine.core.forecast(s, actor, target, destination.x, destination.y);
        const line = (a: typeof f.a) => a.dmg + 'ダメージ' + (a.double ? ' ×2' : '') + '　命中 ' + a.hit + '%　必殺 ' + a.crit + '%' + (a.crit ? '（' + a.critDmg + 'ダメージ）' : '');
        el('notice').textContent = '攻撃　' + line(f.a) + '\n' + (f.d ? '反撃　' + line(f.d) : '反撃なし');
      } else if (valid && type === 'skill' && target && prediction) {
        el('notice').textContent = names(target) + '　HP ' + prediction.amount + ' 回復';
      }
    }
    if (actor) for (const [type,label] of [['item','傷薬'],['supply','補給を受ける'],['seize','制圧']] as const) {
      const cmd = {type, unit:actor.uid, to:destination};
      if (battle.check(cmd).ok) button(targets, label, () => void act(cmd));
    }
    targets.hidden = !targets.childElementCount;
    button(commands, '行動終了', () => void act({type:'endPhase'})).disabled = positioned;
    button(commands, '取消', cancel).disabled = !actor && !inspected && !selectedTile;
  }
  function strikeText(e: Extract<BattleEvent, {type:'strike'}>) {
    if (!e.hit) return e.target === wagonOf(battle.raw())?.uid ? '外れた' : '回避';
    return (e.crit ? '必殺！ ' : '') + (e.shield ? '大盾 ' : '') + e.damage + 'ダメージ';
  }
  function updateMapHp(badge: HTMLElement, u: Unit, hp: number) {
    const prefix = u.boss ? '頭目 ' : u.team === 'enemy' ? '#' + u.uid.split('#')[1] + ' ' : '';
    badge.textContent = prefix + hp + '/' + u.maxhp;
    badge.style.setProperty('--hp-fill', (100 * hp / u.maxhp) + '%');
    badge.setAttribute('aria-label', names(u) + ' HP ' + hp + '/' + u.maxhp);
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
      if (e.type === 'strike' || e.type === 'healed') {
        const node = piece(e.target),
          u = battle.raw().units.find((unit) => unit.uid === e.target)!;
        if (!node) continue;
        updateMapHp(node.querySelector('.map-hp')!, u, e.targetHp);
        if (e.type === 'healed') continue;
        el('notice').textContent =
          names(u) + '　' + strikeText(e);
        if (!reduced)
          await node.animate(
            [{ opacity: 1 }, { opacity: 0.25 }, { opacity: 1 }],
            { duration: 220 },
          ).finished;
        if (e.defeated) {
          // 頭目は討伐ではなく撃退: 群れを率いて、森(盤面の東の外)へ退いていく
          if(two?.storyVersion && u.team==='enemy'){
            el('notice').textContent=names(u)+'は森へ退いた。';
            if(!reduced)await node.animate([{opacity:1},{opacity:0,translate:'85px -32px'}],{duration:420}).finished;
          }else if (stage === 0 && u.boss && !reduced) {
            el('notice').textContent = names(u) + 'は、群れを率いて森へ退いていった。';
            await node.animate(
              [{ opacity: 1, translate: '0 0' }, { opacity: 0, translate: (6 * CELL_X) + 'px ' + (-6 * CELL_Y) + 'px' }],
              { duration: 900, easing: 'ease-in' },
            ).finished;
          }
          node.hidden = true;
        }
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
    if (two && !two.storyVersion && healed) two.ch2_battle_healed = true;
    const lines=!artReview && two?.storyVersion ? battleCues(two,result.events,find('lilia')?.maxhp??0) : [];
    const talk = stage === 0 && !artReview ? recordBattleEvents(campaignEngine, battle.raw(), result.events, seen, flags) : [];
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
            strikeText(e),
        ];
      if (e.type === 'expGained')
        return [names(find(e.unit)) + ' EXP +' + e.amount];
      if (e.type === 'unitArrived') return ['増援 ' + names(find(e.unit))];
      if (e.type === 'itemUsed' && e.item === 'supply') return [names(find(e.unit)) + ' 補給を受けた HP +' + e.amount];
      return [];
    });
    for (const e of result.events) {
      if (e.type !== 'strike' || !e.defeated) continue;
      const fallen = find(e.target);
      if (isWagon(fallen)) log.push('荷馬車が壊された。補給は受けられません');
      else if (stage === 0 && fallen.boss) log.push(names(fallen) + 'は、群れを率いて森へ退いた');
    }
    say(talk);
    narrate(lines);
    if (log.length && !battle.raw().result)
      el('notice').textContent = log.join(' ／ ');
    for (const e of result.events)
      if (e.type === 'levelUp') {
        const u = find(e.unit),
          p = at(u);
        p.x = p.x*scale() + pan.x; p.y = p.y*scale() + pan.y + board.offsetTop;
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
    if (!two?.storyVersion && !artReview && treatment && !battle.raw().result && parent !== window)
      parent.postMessage('ep02:treatment', location.origin);
  }
  function finish() {
    if (artReview || !progress) return;
    progress.labGrowth = victoryGrowth(battle);
    progress.labRounds = battle.raw().turn;
    if (one) {
      delete one.labSnapshot;
      // 戦闘で立ったフラグは、戦闘後の台本(表示条件)が読む
      one.routeFlags = flags;
      delete one.battleEvents;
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
    battle = startBattle();
    actor = inspected = target = destination = undefined;
    if (two) {
      two.ch2_battle_healed=false;
      two.belowHalf=false;
      two.battleEvents=[];
      generation++;
      talkBox.querySelector('audio')?.pause();
      talkBox.replaceChildren();
      talking=Promise.resolve();
    }
    save();
    el('notice').textContent = '再挑戦します。';
    render();
    opening();
  }
  // ---------- 戦闘中の会話(戦闘を止めない短い吹き出し) ----------
  const talkBox = document.createElement('div');
  talkBox.id = 'battle-talk';
  talkBox.setAttribute('aria-live', 'polite');
  root.append(talkBox);
  const playerName = localStorage.getItem('ginka.playerName')?.trim() || '従者';
  let talking = Promise.resolve();
  let generation=0;
  function narrate(lines:number[]){
    const token=generation;
    for(const n of lines)talking=talking.then(()=>token===generation?showLine(defenseLine(n)):undefined);
  }
  function showLine(line: BattleLine & {portrait?:string}) {
    return new Promise<void>(resolve => {
      const servant = line.speaker === '従者';
      const bubble = document.createElement('div');
      bubble.className = 'battle-bubble';
      bubble.dataset.trigger = line.trigger;
      const face = new Image();
      face.alt = '';
      face.src = servant ? wagonArt : portraits[line.speaker === 'ミーナ' ? 'mina' : 'lilia'];
      face.className = servant ? 'wagon-face' : '';
      const copy = document.createElement('div');
      copy.append(textElement('b', servant ? playerName : line.speaker), textElement('p', line.text));
      if(line.portrait)face.src=line.portrait;
      if(line.speaker==='システム')bubble.style.paddingLeft='34px';
      else bubble.append(face);
      bubble.append(copy);
      talkBox.replaceChildren(bubble);
      const audio = line.voice && !two?.muted ? new Audio(two?.storyVersion?line.voice:audioUrl(line.voice)) : undefined;
      if (audio) {
        audio.volume = .8;
        bubble.append(audio);
        void audio.play().catch(() => {});
      }
      const shown = Math.max((line.voiceMs ?? 0) + 350, Math.min(3000, Math.max(2000, 1300 + line.text.length * 50)));
      setTimeout(() => {
        audio?.pause();
        bubble.classList.add('leaving');
        setTimeout(() => { bubble.remove(); resolve(); }, 220);
      }, shown);
    });
  }
  function say(triggers: string[]) {
    for (const line of triggers.flatMap(battleLines)) talking = talking.then(() => showLine(line));
  }
  /** 戦闘開始時の会話(一戦闘につき一度) */
  function opening() {
    if(!artReview && two?.storyVersion && !battle.raw().result){
      narrate(battleCues(two,[],0,true));
      save();
      return;
    }
    if (stage !== 0 || artReview || battle.raw().result || seen.has('battleStart') || !wagonOf(battle.raw())) return;
    seen.add('battleStart');
    save();
    say(['battleStart']);
  }
  save();
  render();
  opening();
}
