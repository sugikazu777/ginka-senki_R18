import {enemyThreats} from './danger';
import {gateAmbush} from './gateAmbush';
import {brace, gateFire, gateLighting, impact, warning} from './moonrise';
import {Formation} from './formation';
import {drawRangeEdges} from './rangeEdges';
import {LivingPortrait} from './livingPortrait';
import {prepareVictory} from './victoryMotion';
import {SelectionGestures} from './selectionGestures';
import {FieldPresence} from './fieldPresence';
import {prepareReaction} from './reactions';
import {planExchanges} from './exchangePlan';
import {prepareExchange} from './exchangeClip';
import {displayTurn,warRecord} from './warRecord';
import {dressIdle} from './idleMotion';
import {previousPositions,reverseTurn} from './fieldMotion';
import {enemyDuration, enemyTravel} from './enemyPace';
import {beastStride, travelEase} from './beastStride';
import {answerPack, WolfPack} from './wolfPack';
import {enemyFrame, leadFrame, nextEnemy, nextTargets} from './enemyCamera';
import {cryFor,FieldSound} from './fieldSound';
import {FieldAtmosphere} from './fieldAtmosphere';
import {fieldScene, isFieldPreview, type FieldStage} from './fieldScene';
import {addSpringWater, springEmblem} from './honeyPassSprings';
import {openArtMenu, showArtBanner} from './artMenu';
import { BattleVoice } from './battleVoice';
import { PortraitFx } from './portraitFx';
import { CombatSound } from './combatSound';
import { playHeal } from './healFx';
import {playMeteor} from './meteor';
import {playGinka} from './ginka';
import {playRally, showRallyTarget} from './rally';
import {fadeBulwark, playBulwark, showBulwark} from './bulwark';
import {playSanctuary, showSanctuary} from './sanctuary';
import {feet, floatResult, playStrike, prepareStrikes} from './combatFx';
import { playDefeat } from './defeatFx';
import { layoutMapHp } from './mapHp';
import { footfall, makeWay, showRoute, stride } from './movementFx';
import { blendStride, lastPose, settleStride } from './walkBlend';
import { prepareIdle } from './idleClip';
import { dressWound, riseAfterHeal } from './wounds';
import { phaseLabel, showPhaseBanner } from './phaseBanner';
import {battlePose, faceOpponent, type BattlePose} from './allyFacing';
import {idleMapFrame, mapSpriteHeight, feetAnchorY, motionAtlases} from '../s01/detailTextures';
import { CELL_X, CELL_Y, farmBackdrop, screen, setBoardView } from '../s01/projection';
import {usesLab, defaultRules} from './encounter';
import {battleCues, defenseLine} from '../ep02/defense';
import {drawForest} from './forestCanopy';
import {artHeight, artWidth, boardPadding, raisedBoard} from './raisedBoard';
import {audioUrl} from '../ep01/adoptedAudio';
import {battleLines, beginBattleFlags, isWagon, recordBattleEvents, wagonOf, type BattleLine} from './eastRoad';
import {normalizeRouteFlags} from '../ep01/routeFlags';
import wagonArt from '../../assets/images/collections/tactical-battle/v2/prop-cart.webp?url';
import {createLabBattle, restoreLabBattle} from '../engine/battle/lab-rules';
import forestAnimal from '../../assets/images/creatures/forest-animals/forest-animal-parent.webp?url';
import forestKit from '../../assets/images/creatures/forest-animals/forest-animal-young.webp?url';
import './field.css';
import {clearForecast, ending, entrance, exchange, Exchanges, forecastBar, inDanger, lockOn, victoryPhrase, type Phrase} from './battlePolish';
import {expression, liveFace} from './fatigue';
import {faceUrl, showFace} from './fieldFaces';
import {guardCue, interceptPoint} from './guardCue';
import {cart,FieldMoments} from './fieldMoments';
import {sceneFor, script, shelterEvent, type Scene} from './fieldDrama';
import {deploy,linkGesture} from './sortie';
import {acknowledge, beastIdle, condition, posture, stir, terrainLife} from './fieldLife';
import {AllyReactions} from './allyReactions';
import {decorateField} from './scenery';
import './fieldHud.css';
import {bindFieldSettings} from './fieldSettings';
import {fieldOutput} from './fieldAudio';
import {
  actorName,
  engineFor,
  gameId,
  openEncounter,
  victoryGrowth,
} from './encounter';
import { CampaignStore } from './store';
import { initial as initialOne, load as loadOne, store as storeOne } from '../ep01/progress';
import { initial as initialTwo, load as loadTwo, store as storeTwo } from '../ep02/progress';
import { fieldImage, propImages, generatedTiles, portraits, cardPortraits, detailPortraits, unitImages, characterRoles, iconMarkup, iconAtlas, roleIcons } from '../s01/art';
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
import moonlitValley from '../../assets/images/collections/tactical-battle/moonlit-valley.webp?url';
import valleyScenery from '../../assets/images/collections/tactical-battle/east-farm-valley-panorama.webp?url';

// マス座標を変えずに、盤上の表示幅と足元の位置を調整する（等倍時のpx）。
const bossLayout = new Map<string, {width: number; offsetX?: number; offsetY: number}>([
  ['garda', {width: 230, offsetY: 0}],
  ['vera', {width: 224, offsetY: 12}],
  ['morgana', {width: 218, offsetX: 16, offsetY: 6}],
  ['ingrid', {width: 235, offsetX: -4, offsetY: -30}],
  ['helga', {width: 224, offsetY: 0}],
  ['greta', {width: 140, offsetX: -6, offsetY: 6}],
  ['odile', {width: 230, offsetX: 34, offsetY: 10}],
  ['margit', {width: 241, offsetX: 12, offsetY: -2}],
  ['sieglinde', {width: 230, offsetX: -10, offsetY: 24}],
]);
const artCommand = '奥義';
const params = new URLSearchParams(location.search);
const story = params.get('story');
const episodeIds = ['ep01','ep02','ep03','ep04','ep05','ep06','ep07','ep08','ep09','ep10','ep11','ep12','ep13'] as const;
const stage = Math.max(0, episodeIds.findIndex(id => id === story)) as FieldStage;
const chapter = stage === 0 ? 'chapter01.html' : 'chapter02.html';
const art = params.get('art');
const artReview = (stage !== 0 && stage !== 1) || isFieldPreview(stage, art);
const one: ReturnType<typeof loadOne> = stage === 0 && artReview ? {...initialOne(),scene:7,rules:defaultRules} : stage === 0 ? loadOne() : null,
  two: ReturnType<typeof loadTwo> = stage === 1 && artReview ? {...initialTwo(),mode:'battle',rules:defaultRules,storyVersion:art==='floating-hollow'?2:undefined} : stage === 1 ? loadTwo() : null;
const state = one ?? two;
const root = document.querySelector<HTMLElement>('#field')!;
const el = (id: string) => document.getElementById(id)!;
const bgm = new StageBgm(stage===5 ? {
  title:'月下の牙',url:new URL('../../assets/audio/music/battle/ep06-moonwolf.mp3',import.meta.url).href,
} : undefined);
// Preserve board projection independently of the 1600 × 900 interface.
const hud = el('battle-hud');
let hudRatio=1, screenRatio=1;
function fit() {
  const scale = Math.min(innerWidth / 1280, innerHeight / 760);
  root.style.width = innerWidth / scale + 'px';
  root.style.transform = 'scale(' + scale + ')';
  const hudScale = Math.min(innerWidth / 1672, innerHeight / 941) / scale;
  hudRatio=hudScale;
  screenRatio=scale*hudScale;
  const ui = Math.min(innerWidth / 1600, innerHeight / 900) / scale;
  hud.style.width = innerWidth / (scale * ui) + 'px';
  hud.style.top = (760 - 900 * ui) / 2 + 'px';
  hud.style.transform = 'scale(' + ui + ')';
  root.style.left = '0';
  root.style.top = (innerHeight - 760 * scale) / 2 + 'px';
}
fit();
addEventListener('resize', fit);
if (artReview || (usesLab(state?.rules) && (one?.scene === 7 || two?.mode === 'battle')))
  play();
else location.replace('./' + chapter);

async function play() {
  const progress = state;
  const rules = progress?.rules ?? defaultRules;
  const demo = params.get('demo');
  const scene = fieldScene(stage, engineFor(rules), params, two);
  const {engine: campaignEngine, map, title} = scene;
  const den = map?.den;
  const hasGround = !!map || stage === 0;
  // リリアルートのフラグと、この戦闘でもう表示した会話(どちらも進行データと一緒に保存する)
  let flags = normalizeRouteFlags(one?.routeFlags);
  const seen = new Set<string>(one?.battleEvents ?? []);
  if (one) one.routeFlags = flags;
  const hasWagon = (snapshot: NonNullable<NonNullable<typeof progress>['labSnapshot']>) =>
    !!(snapshot.state as {units?: {team?: string}[]} | null)?.units?.some(u => u.team === 'neutral');
  function startBattle(snapshot?: NonNullable<typeof progress>['labSnapshot']) {
    if (artReview) return createLabBattle(campaignEngine, {
      stage, roster:campaignEngine.core.standardRoster(stage),
      seed:stage===4 && (demo==='victory'||demo==='chief'||demo==='recovery') ? 1 : stage===2 && demo==='evade' ? 5 :
        stage===2 && (demo==='presence'||demo==='guard') ? 1 : crypto.getRandomValues(new Uint32Array(1))[0],
      chapterId: episodeIds[stage], battleId: scene.reviewId,
    });
    // 荷馬車のいない途中データ(台本 v1 の頃の保存)は、戦闘の最初から始め直す
    const resume = snapshot && (stage !== 0 || hasWagon(snapshot)) ? snapshot : undefined;
    const opened = openEncounter(stage, new CampaignStore(localStorage).load().state, resume, undefined, rules, campaignEngine);
    if (stage === 0 && !resume) { beginBattleFlags(opened.raw(), flags); seen.clear(); }
    return opened;
  }
  let battle = startBattle(progress?.labSnapshot);
  let gate = stage===5 ? gateAmbush(campaignEngine,battle.raw()) : undefined;
  const idleFrames = new Map<string,HTMLCanvasElement>();
  const stances = new Map<string, BattlePose>();
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches)prepareStrikes(battle.raw().units);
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
    commands = el('action-list');
  const names = (u: Unit) => two?.storyVersion && u.boss ? '銀爪の迅狼' : isWagon(u) ? u.name : actorName(u, enemyIdleArt.get(u.id)?.name);
  const at = (p: Pos) => ({
    x: (p.x + p.y - (battle.raw().w + battle.raw().h - 2) / 2) * CELL_X,
    y: (p.y - p.x + (battle.raw().w - battle.raw().h) / 2) * CELL_Y,
  });
  // 味方はマス中央から手前へ。移動先の予告と歩行も同じ基準で描く。
  const allyDrop = 24;
  const allyAt = (cell: Pos) => {
    const p = at(cell);
    return {x: p.x, y: p.y + allyDrop};
  };
  // 泉の周囲で重なる通常敵は、そのマスにいる間だけずらす。移動経路も同じ投影を使う。
  function piecePoint({id, team}: Unit, cell: Pos) {
    const p = team === 'player' ? allyAt(cell) : at(cell);
    const springWolf = stage === 7 && id === 'mage' && cell.x === 14 && cell.y === 3;
    const springBear = stage === 7 && id === 'armor' && cell.x === 12 && cell.y === 4;
    const springDeer = stage === 12 && id === 'cavalry' && cell.x === 13 && cell.y === 4;
    return {
      x: p.x + (springWolf ? 62 : springBear ? -22 : springDeer ? -24 : 0),
      y: p.y + (springWolf ? -18 : springBear ? 6 : 0),
      springWolf, springDeer,
    };
  }
  root.classList.toggle('illustrated-farm', !!map);
  document.title = '銀花戦記 — ' + title;
  root.querySelector('h1')!.append(textElement('span','第' + (stage + 1) + '話'), title);
  el('conditions').querySelector('span')!.textContent = scene.objective;
  root.style.backgroundImage = map ? 'url("' + map.image + '")' :
    'linear-gradient(#15203622,#17253040),url("' + (stage === 0 ? fieldImage : forest) + '")';
  el('defeat').textContent = '敗北　' + (scene.defeat ?? campaignEngine.core.loseText());
  el('objective').textContent = '勝利　' + (scene.objectiveDetail ?? scene.objective);
  el('notice').textContent = scene.notice;
  // The preview can start in the art dialog, which is outside #field.
  const air=new FieldSound(stage);
  const atmosphere=new FieldAtmosphere(board,air);
  let replaying=false;
  const combatSound = new CombatSound();
  const introduced = new Set<string>();
  let exchanges = new Exchanges();
  const playedScenes = new Set<Scene>();
  let relief:{uid:string;until:number}|undefined;
  const footer = root.querySelector('footer')!;
  const party = battle.raw().units.filter(u => u.team === 'player');
  const heroIds=party.map(u=>gameId(u.id));
  prepareVictory(heroIds);
  const gestures=new SelectionGestures(heroIds);
  let endLink:(()=>void)|undefined;
  const portraitPreview=artReview ? params.get('living') : null;
  const living=new LivingPortrait(portraitPreview==='lilia');
  const portraitsFx = params.get('portraits') === 'trial'
    ? new PortraitFx(root, party.map(u => gameId(u.id))) : undefined;
  let muted = !!two?.muted;
  let speed = 1;
  let danger = false;
  const voices = new BattleVoice((id,event) => {
    living.listen(gameId(id));
    if (!portraitsFx || ['attack','heal','evade','hurt'].includes(event)) return;
    const unit = battle.raw().units.find(u => u.team === 'player' && u.id === id);
    if (unit) portraitsFx.react(unit.uid,'voice');
  });
  function startMusic() {
    document.removeEventListener('pointerdown', startMusic, true);
    document.removeEventListener('keydown', startMusic, true);
    const context = bgm.unlock(fieldOutput);
    if (context) fieldOutput(context).gain.value = muted ? 0 : 1;
    combatSound.load(context);
    air.load(context);
    voices.unlock(context,stage===5);
  }
  function syncSound() {
    el('sound').setAttribute('aria-pressed',String(muted));
    el('sound').querySelector('span')!.textContent = muted ? '音 OFF' : '音 ON';
    root.querySelectorAll('audio').forEach(audio => audio.muted = muted);
  }
  syncSound();
  el('sound').onclick = () => {
    muted = !muted;
    syncSound();
    const context = bgm.unlock(fieldOutput);
    if (context) fieldOutput(context).gain.setTargetAtTime(muted ? 0 : 1,context.currentTime,.012);
  };
  el('fast').onclick = () => {
    speed = speed === 1 ? 1.6 : 1;
    el('fast').setAttribute('aria-pressed',String(speed > 1));
  };
  el('danger-zone').onclick = () => {
    if (busy || battle.raw().result) return;
    danger = !danger;
    paintDanger();
  };
  function paintDanger() {
    const active = danger && !battle.raw().result;
    el('danger-zone').setAttribute('aria-pressed',String(active));
    (el('danger-zone') as HTMLButtonElement).disabled = !!battle.raw().result;
    const state = battle.raw();
    // A preview move can unblock a road or change Fiona's zone of control.
    const preview = actor && positioned && destination
      ? {...state, units:state.units.map(u=>u===actor ? {...u,...destination} : u)}
      : state;
    const ranges = active ? [...enemyThreats(campaignEngine.core,preview).values()] : [];
    for (const cell of grid) {
      const key = cell.dataset.cell!;
      // Each selectable destination has its own projected formation.
      const risk = formation.destinationRisk(key);
      cell.classList.toggle('in-danger', active && (risk===undefined ? ranges.some(tiles=>tiles.has(key)) : risk>0));
    }
  }
  document.addEventListener('pointerdown', startMusic, true);
  document.addEventListener('keydown', startMusic, true);
  addEventListener('pagehide', () => bgm.dispose());
  const settings = el('field-settings');
  bindFieldSettings(settings, board);
  const panel = el('intel-panel');
  const panels = {conditions:'勝利・敗北条件', intel:'戦場情報', units:'ユニット一覧', settings:'設定', help:'操作方法'};
  type MenuPage = keyof typeof panels;
  const tabs = [['mission','conditions'],['intel','intel'],['units','units'],['settings','settings']] as const;
  let shownPage: MenuPage | undefined;
  let menuOrigin = el('field-menu');
  root.style.setProperty('--hud-icons', 'url("' + iconAtlas + '")');
  function textElement(tag: string, text: string) {
    const node = document.createElement(tag);
    node.textContent = text;
    return node;
  }
  function fillPanel(page: MenuPage) {
    const s = battle.raw(), content = el('panel-content');
    el('panel-title').textContent = panels[page];
    content.replaceChildren();
    el('panel-tabs').hidden = page === 'help';
    settings.hidden = page !== 'settings';
    content.hidden = page === 'settings';
    if (page === 'settings') return;
    if (page === 'help') {
      for (const line of [
        '仲間か顔カードを選び、青いマスへ移動。赤いマスは攻撃範囲です。',
        '危険範囲（D）は、敵の移動や味方の戦闘不能で道が開く場合も含みます。敵を選ぶと個別に確認できます。',
        '右クリック・Esc・取消で一段戻ります。巻き戻しはターンの開始時に戻ります。',
        'ドラッグで移動、ホイールで拡大縮小。倍率を押すと等倍に戻ります。',
        '高速は移動と通常攻撃を1.6倍速にします。音の切り替えはこの戦闘のみです。',
      ]) content.append(textElement('p',line));
    } else if (page === 'units') {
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
  function showMenu(page?: MenuPage) {
    hideTerrain();
    shownPage = page;
    panel.hidden = !page;
    for (const id of ['conditions','help','field-menu']) {
      el(id).setAttribute('aria-expanded',String(!!page && el(id) === menuOrigin));
    }
    for (const [id,target] of tabs) {
      el(id).setAttribute('aria-pressed', String(target === page));
    }
    if (page) {
      fillPanel(page);
      (page === 'settings' ? settings : el('panel-content')).scrollTop = 0;
    }
  }
  const menu = panel.parentElement!;
  for (const [id,page] of [['conditions','conditions'],['help','help'],['field-menu','intel']] as const) {
    const trigger = el(id);
    trigger.setAttribute('aria-controls', panel.id);
    trigger.setAttribute('aria-expanded','false');
    trigger.onclick = () => {
      if (shownPage && menuOrigin === trigger) return showMenu();
      menuOrigin = trigger;
      showMenu(page);
      el('close-panel').focus({preventScroll:true});
    };
  }
  for (const [id,page] of tabs) el(id).onclick = () => showMenu(page);
  function closeMenu() { showMenu(); menuOrigin.focus({preventScroll:true}); }
  el('close-panel').onclick = closeMenu;
  document.addEventListener('pointerdown', event => {
    if (shownPage && !(event.target as Element).closest('#intel-panel,#conditions,#help,#field-menu')) showMenu();
  },true);
  menu.addEventListener('focusout', event => {
    if (shownPage && event.relatedTarget && !menu.contains(event.relatedTarget as Node)) showMenu();
  });
  function save() {
    if (artReview || !progress) return;
    progress.labSnapshot = battle.snapshot();
    if (one) { one.routeFlags = flags; one.battleEvents = [...seen]; storeOne(one); }
    if (two) storeTwo(two);
  }
  // 戦闘内だけの履歴。朝の分岐や会話の既読状態も、盤面と同じ時点へ戻す。
  const rewind = el('rewind') as HTMLButtonElement;
  let resumedTurn = !artReview && progress?.labSnapshot && (stage !== 0 || hasWagon(progress.labSnapshot))
    ? battle.raw().turn : undefined;
  function checkpoint() {
    return {
      turn: battle.raw().turn, snapshot: battle.snapshot(), stances: new Map(stances),
      traces: presence.snapshot(),
      flags: structuredClone(flags), seen: [...seen],
      ep02: two && {ch2_battle_healed: two.ch2_battle_healed, belowHalf: two.belowHalf,
        battleEvents: two.battleEvents?.slice()},
      pan: {...pan}, zoom,
    };
  }
  const history: ReturnType<typeof checkpoint>[] = [];
  function restoreTurn(point: ReturnType<typeof checkpoint>) {
    const old=previousPositions(world);
    battle = restoreLabBattle(campaignEngine, point.snapshot);
    history.splice(history.indexOf(point));
    flags = point.flags;
    seen.clear();
    point.seen.forEach(id => seen.add(id));
    if (two && point.ep02) Object.assign(two, point.ep02);
    clearPresentation();
    if(gate) syncGate(gate.restore(battle.raw()));
    presence.reset(point.traces);
    point.stances.forEach((pose,id) => stances.set(id,pose));
    changeZoom(point.zoom);
    camera(point.pan);
    save();
    render();
    reverseTurn(world,old,()=>air.play('rewind'));
    el('notice').textContent = point.turn === resumedTurn
      ? '戦闘の再開時点に戻りました。' : '第' + point.turn + 'ターンの開始時に戻りました。';
  }
  rewind.onclick = () => {
    if (busy || !history.length) return;
    showMenu();
    hideTerrain();
    const dialog = document.createElement('dialog');
    dialog.className = 'field-confirm rewind';
    dialog.setAttribute('aria-label','ターンを巻き戻す');
    const choices = document.createElement('div');
    dialog.append(textElement('h2','ターンを巻き戻す'),
      textElement('p','選んだ時点より後の行動と戦闘結果は取り消されます。'), choices);
    for (const point of [...history].reverse()) {
      const label = point.turn === resumedTurn ? '再開時点' : '開始時';
      const choice = button(choices, '第' + point.turn + 'ターンの' + label + 'に戻す', () => {
        dialog.close();
        restoreTurn(point);
      });
      choice.className = 'accept';
    }
    const cancelButton = button(choices, 'やめる', () => dialog.close());
    dialog.onkeydown = event => event.stopPropagation();
    dialog.onclose = () => dialog.remove();
    document.body.append(dialog);
    dialog.showModal();
    cancelButton.focus();
  };
  const symbols: Record<string,string> = {
    移動: 'M2 12H21M14 5L21 12L14 19M3 7H8M3 17H8',
    攻撃: 'M2 22L8 16M4 13L11 20M6 15L17 3L22 2L21 7L9 18M12 12L18 6',
    奥義: 'M12 1L14 9L23 12L14 15L12 23L10 15L1 12L10 9ZM4 4L6 6M18 18L20 20M4 20L6 18M18 6L20 4',
    技: 'M12 1L14 9L23 12L14 15L12 23L10 15L1 12L10 9ZM4 4L6 6M18 18L20 20M4 20L6 18M18 6L20 4',
    回復: 'M10 2H14L13 10L21 9V13L13 12L14 22H10L11 12L3 13V9L11 10Z',
    待機: 'M5 2H19M5 22H19M6 2Q6 9 12 12Q6 15 6 22M18 2Q18 9 12 12Q18 15 18 22',
    行動終了: 'M5 22V3Q8 1 13 4Q17 6 21 4V15Q18 17 13 15Q8 12 5 14',
  };
  function button(parent: HTMLElement, label: string, click: () => void) {
    const b = document.createElement('button');
    b.textContent = label;
    if (parent === commands) {
      b.className = 'command';
      const action = label.split(' ')[0];
      b.replaceChildren(textElement('span', label));
      if (action === '取消') {
        b.id = 'cancel';
        const icon = textElement('i', '↶');
        icon.className = 'cancel-icon';
        icon.setAttribute('aria-hidden','true');
        b.prepend(icon);
      } else if (symbols[action]) {
        if (action === '行動終了') b.id = 'end';
        b.insertAdjacentHTML('afterbegin','<svg aria-hidden="true" viewBox="0 0 24 24"><path d="' + symbols[action] + '"/></svg>');
      }
    }
    b.onclick = () => {
      if (!busy) click();
    };
    parent.append(b);
    return b;
  }
  function select(u: Unit, announce = true) {
    if (positioned) return;
    if (announce && actor===u && inspected===u && !target) {focusOn(u);return;}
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
        names(u) + 'の移動先を選択。マスの数字は攻撃が届く敵の数です。';
    else if (isWagon(u))
      el('notice').textContent = names(u) + '　' + supplyNote(u);
    else if (u.waitThroughTurn===battle.raw().turn)
      el('notice').textContent = names(u) + '　次の敵フェイズは攻撃してきません。こちらの攻撃には反撃します。';
    else if (u.team === 'enemy')
      el('notice').textContent = names(u) + '　赤：攻撃範囲' + (u.ai === 'boss' ? '（定位置）' : '　橙：移動範囲') + '。もう一度選ぶと閉じます。';
    render();
    if (announce && actor===u && u.alive && !battle.raw().result) {
      const low=u.hp<=u.maxhp*.3;
      voices?.say(u.id,low?'low':'select',.65);
      gestures.play(world,el('details'),u.uid,low);
    }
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
  let landing: {uid:string; frame?:HTMLElement; side:number} | undefined;
  async function walkPath(u: Unit, path: Pos[]) {
      clearPreview();
      formation.reset();
      const node = board.querySelector<HTMLElement>('[data-unit="' + CSS.escape(u.uid) + '"]')!;
      const id = gameId(u.id);
      const moving = path.length > 1 && !matchMedia('(prefers-reduced-motion: reduce)').matches;
      let previous = moving ? lastPose(node, walking.surface) : undefined;
      cancelIdle();
      world.querySelectorAll('.turned-ally').forEach(n=>n.remove());
      if (moving) {
        el('unit-context').hidden = true;
        el('notice').textContent = names(u) + '　移動中';
        const steps = path.length - 1;
        const points = path.map(allyAt);
        const advance = showRoute(world, path.map(at));
        const pass=makeWay(node,points,i=>{
          const ally=displayedAt(path[i]);
          if(!ally || ally===u || ally.team!=='player' || isWagon(ally))return null;
          return world.querySelector<HTMLElement>('.piece.player[data-unit="'+CSS.escape(ally.uid)+'"]');
        });
        const sample = stride(points, id==='fiona');
        prepareIdle(id, battlePose(id,points[steps-1],points[steps]).direction);
        const image = node.querySelector<HTMLElement>('.map-figure')!;
        let lastStep = -1;
        await timeline(steps * walkStepMs(id), () => speed, progress => {
          const {edge,distance,back,side,turning,lean} = sample(progress);
          const pose = walkPose(path, distance * STEP_MS);
          const screen = allyAt(pose.pos);
          pass(distance,screen);
          advance(distance / steps, at(pose.pos));
          const step = Math.floor(distance);
          if (step !== lastStep) {
            if (step===edge && turning) previous=lastPose(node, walking.surface);
            footfall(world, screen, step % 2 ? 1 : -1);
            const tile=path[step];
            if(tile) {
              const code=battle.raw().stage.map[tile.y][tile.x];
              // Match the planted foot, including the last tile on arrival.
              // Step zero is the starting pose, also when retracing a move.
              if (step > 0) air.step(id,code,tile.y,step);
              if(code==='B'){
                if(stage===2)air.play('bridge');
                stir(world,screen,'bridge');
                world.querySelector<HTMLElement>('[data-cell="'+tile.x+','+tile.y+'"]')?.animate(
                  [{translate:'0 0'},{backgroundColor:'#4c301e44',translate:'0 2px'},{translate:'0 0'}],{duration:225});
              }else if(code==='.'||campaignEngine.core.terrain(battle.raw(),tile.x,tile.y).id==='forest')stir(world,screen,'grass');
            }
            lastStep = step;
          }
          node.style.left = screen.x + 'px';
          node.style.top = screen.y + 'px';
          node.style.zIndex = String(2000 + Math.round(screen.y));
          const left = side < 0;
          const direction = back ? (left ? 'left' : 'up') : (left ? 'down' : 'right');
          const video = walking.frame(direction, 1, id);
          if (video) {
            if (walking.surface.parentElement !== node) node.prepend(walking.surface);
            node.classList.add('walking');
          } else {
            node.classList.remove('walking');
            const atlas = motionAtlases[(id + (left ? '-left' : '') + '.webp') as keyof typeof motionAtlases];
            const frame = pose.frame % 4 + (back ? 4 : 0);
            image.style.backgroundImage = 'url("' + atlas + '")';
            image.style.backgroundPosition = (frame%4)*100/3 + '% ' + Math.floor(frame/4)*50 + '%';
            image.classList.add('atlas-step');
          }
          const layer = video ? walking.surface : image;
          layer.style.transform = `translateX(-50%) rotate(${lean}deg)`;
          if (previous) {
            blendStride(node,previous,layer,edge===0 ? 100 : 68);
            previous=undefined;
          }
          if(stage===3) {
            const tile=path[Math.round(distance)];
            const frame=node.classList.contains('walking')?walking.surface:idleFrames.get(id);
            if(frame)moments.crossing(node,frame,battle.raw().stage.map[tile.y][tile.x]==='B');
          }
        });
        landing={uid:u.uid, frame:lastPose(node,walking.surface), side:sample(1).side};
      }
  }
  let path: Pos[] = [];
  // Use the screen-space direction of the last step, even on a bent path.
  function arrivalPose(id: string) {
    return path.length > 1 ? battlePose(id, at(path.at(-2)!), at(path.at(-1)!)) : undefined;
  }
  let selectedTile: Pos | undefined;
  const world = document.createElement('div');
  world.className = 'board-world';
  const presence = new FieldPresence(world,at,stage);
  const pack = new WolfPack(world);
  const moments = new FieldMoments(world,at,stage,den);
  const formation=new Formation(root,world,campaignEngine.core,at,allyAt,()=>air.play('bell'));
  const cancelIdle=()=>{
    pack.clear();
    gestures.clear();
    world.querySelectorAll('.stride-frame').forEach(n=>n.remove());
    world.classList.remove('at-rest');
  };
  function clearPreview() {
    world.querySelector('.move-route')?.remove();
  }
  world.style.setProperty('--battle-scenery', root.style.backgroundImage);
  if (map?.valley || map?.raisedArt) {
    root.style.backgroundImage = 'url("' + (map.moonlit ? moonlitValley : valleyScenery) + '")';
    root.style.backgroundSize = 'cover';
    root.classList.toggle('valley-view', !map.moonlit);
    root.classList.toggle('moonlit', !!map.moonlit);
    board.style.backgroundColor = 'transparent';
  }
  // Result numbers outlive the board redraw at the end of a command.
  const numbers=document.createElement('div');
  numbers.className='combat-numbers';
  numbers.setAttribute('aria-hidden','true');
  board.append(world,numbers);
  for (const [key,url] of Object.entries(generatedTiles)) world.style.setProperty('--tile-'+key, 'url('+url+')');
  board.setAttribute('aria-description','左クリックで選択・確定、右クリックで一段戻る。左右ドラッグで盤面を移動。');
  const minZoom = map?.margin ? .27 : .3, maxZoom = 2;
  let zoom = 1;
  const placeHp = () => layoutMapHp(world, zoom * screenRatio);
  // pan is the screen position of the middle of the LAB grid, in field pixels.
  let centerX = board.clientWidth / 2;
  let pan = {x:centerX, y:280};
  const scale = () => hudRatio * zoom;
  // Keep a rearing bear clear of the 166px nameplate, even at 200%.
  const chiefY = () => Math.max(380,180+166*scale());
  const clamp = (v:number, lo:number, hi:number) => Math.max(lo,Math.min(hi,v));
  // Let the near edge clear the command bar without moving the opening view.
  const frontAllowance = map?.raisedArt ? 6 : 0;
  function camera(next:Pos) {
    const k = scale();
    const span = (battle.raw().w + battle.raw().h - 2) / 2;
    pan = {x:clamp(next.x, centerX - span*CELL_X*k, centerX + span*CELL_X*k),
      y:clamp(next.y, 265 - (span+frontAllowance)*CELL_Y*k, 265 + span*CELL_Y*k)};
    world.style.transform = 'translate(' + pan.x + 'px,' + pan.y + 'px) scale(' + k + ')';
    numbers.style.transform = world.style.transform;
    numbers.style.fontSize = 34/Math.max(.4,zoom)+'px';
  }
  let enemyHome:Pos|undefined;
  let tracking:Animation[]=[];
  function stopTracking(){
    if(!tracking.length)return;
    const current=new DOMMatrixReadOnly(getComputedStyle(world).transform);
    tracking.forEach(a=>a.cancel());
    tracking=[];
    camera({x:current.e,y:current.f});
  }
  function takeCamera(){
    // A manual drag or zoom during playback supersedes automatic framing.
    enemyHome=undefined;
    stopTracking();
  }
  function glide(next:Pos,duration:number,delay=0){
    if(Math.hypot(pan.x-next.x,pan.y-next.y)<.1)return;
    stopTracking();
    const from=world.style.transform;
    camera(next);
    if(from===world.style.transform)return;
    const frames=[{transform:from},{transform:world.style.transform}];
    tracking=[world,numbers].map(layer=>layer.animate(frames,{
      duration, delay, fill:'backwards', easing:'cubic-bezier(.28,.12,.72,.88)',
    }));
    const current=tracking;
    current[0].onfinish=()=>{if(tracking===current)tracking=[];};
  }
  function focusOn(unit:Pos) {
    const point = at(unit), k = scale();
    const x = point.x*k + pan.x, y = point.y*k + pan.y;
    camera({x:pan.x + clamp(x,155,board.clientWidth-280)-x, y:pan.y + clamp(y,95,404)-y});
  }
  function changeZoom(value:number, anchor:Pos = {x:centerX,y:245}) {
    takeCamera();
    const next = clamp(value,minZoom,maxZoom), ratio = next/zoom;
    zoom = next;
    world.style.setProperty('--inverse-zoom',String(1/zoom));
    camera({x:anchor.x + (pan.x-anchor.x)*ratio, y:anchor.y + (pan.y-anchor.y)*ratio});
    placeHp();
    el('zoom-reset').textContent = Math.round(zoom*100) + '%';
    (el('zoom-out') as HTMLButtonElement).disabled = zoom <= minZoom;
    (el('zoom-in') as HTMLButtonElement).disabled = zoom >= maxZoom;
  }
  // Align the first deployment cell with Lilia's original East Fields cell (4,8).
  // Use the deployment definition so loading a mid-battle save never shifts the ground.
  const ground = document.createElement('div');
  ground.className = 'farm-ground';
  // Anchor the terrain and the playable grid to the same point in the painting.
  if (map?.raisedArt && map.grid) {
    const g = map.grid;
    const terrainArt = await map.raisedArt();
    const {canvas:terrain,drawHeight} = await raisedBoard(terrainArt,battle.raw().w,battle.raw().h,g.ox,g.oy,g.dx,g.dy,map.margin);
    ground.style.background = 'none';
    const inset = Math.max(boardPadding,map.margin?.top ?? 0);
    const side = (map.margin?.side ?? 0)/artWidth;
    Object.assign(terrain.style,{position:'absolute',left:-side*100+'%',width:(1+2*side)*100+'%',height:drawHeight/artHeight*100+'%',top:-inset/artHeight*100+'%'});
    // Preserve the archived artwork on the original comparison routes.
    const model = typeof terrainArt === 'object' && 'composite' in terrainArt;
    if ((model && art !== 'original') || stage === 1 || stage === 4) {
      const state = battle.raw();
      const trees: Pos[] = [];
      for (let y=0; y<state.h; y++) for (let x=0; x<state.w; x++) {
        if (campaignEngine.core.terrain(state,x,y).id === 'forest') trees.push({x,y});
      }
      await drawForest(terrain,stage,trees,g,map.margin?.side ?? 0,inset);
    }
    ground.append(terrain);
    if(gate && typeof terrainArt==='object' && 'composite' in terrainArt){
      const {canvas:night}=await raisedBoard({...terrainArt,lightTint:'#8bbcff'},battle.raw().w,battle.raw().h,g.ox,g.oy,g.dx,g.dy,map.margin);
      night.className='gate-moonlight';
      night.style.cssText=terrain.style.cssText;
      night.style.opacity=map.moonlit?'1':'0';
      ground.append(night);
      const sky=new Image();
      sky.src=moonlitValley;
      void sky.decode().catch(()=>{});
    }
    if (stage === 4) addSpringWater(ground);
    ground.classList.add('raised-hollow');
  }
  // Outline of the raised board and its two exposed soil faces on the painted master.
  if (map?.valley) ground.style.clipPath = 'polygon(14.82815% 57.12320%, 55.67288% 5.83614%, 85.17185% 42.87680%, 85.17185% 45.46939%, 44.32712% 96.75645%, 14.82815% 59.71580%)';
  if (!stage && !map) for (const y of [-1,0,1]) for (const x of [-1,0,1]) {
    const tile = document.createElement('div');
    tile.style.transform = 'translate('+x*100+'%,'+y*100+'%) scale('+(x?-1:1)+','+(y?-1:1)+')';
    ground.append(tile);
  }
  const openingWind = decorateField(board,world,stage,ground);
  function openingBreeze() {
    openingWind?.();
    air.opening();
  }
  function registerFarm() {
    if (map?.grid) {
      const {ox,oy,dx,dy} = map.grid;
      const p = at({x:0,y:0}), sx=CELL_X/dx, sy=CELL_Y/dy;
      Object.assign(ground.style,{width:1672*sx+'px',height:artHeight*sy+'px',left:p.x-ox*sx+'px',top:p.y-oy*sy+'px'});
      return;
    }
    if (map) {
      // The painted master uses half-cell axes of 80 and 80/sqrt(2) on a 3072 × 1728 canvas.
      const width = 3072 * CELL_X / 80 * (3840 / 3346);
      const height = 1728 * CELL_Y / (80 / Math.SQRT2) * (2160 / 1880);
      Object.assign(ground.style, {width: width+'px', height: height+'px', left: -width/2+'px', top: -height/2+'px'});
      return;
    }
    const bounds = farmBackdrop(Math.round(innerWidth / screenRatio));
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
    if (hasGround) { registerFarm(); return; }
    const span = battle.raw().w+battle.raw().h+3;
    world.style.setProperty('--ground-width', (span*CELL_X+1600)+'px');
    world.style.setProperty('--ground-height',(span*CELL_Y+1100)+'px');
  }
  project();
  function startCamera() {
    const focus = scene.focus ?? battle.raw().units.find(u => u.team === 'player' && u.alive);
    const point = focus ? at(focus) : {x:0, y:0};
    changeZoom(scene.initialZoom ?? 1);
    camera({x:centerX-point.x*scale(), y:(map?.margin && zoom === minZoom ? 270 : 290)-point.y*scale()});
  }
  startCamera();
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
    takeCamera();
    const previousCenter = centerX;
    centerX = board.clientWidth / 2;
    if (hasGround) registerFarm();
    camera({x:pan.x + centerX - previousCenter, y:pan.y});
    placeHp();
  });
  let press: {id: number; button: number; x: number; y: number; start: Pos; cell?: string; dragging: boolean} | undefined;
  const info = el('terrain-info');
  const hideTerrain = () => { info.hidden = true;formation.clearHover(); };
  // ホバー、読み上げ、クリックで同じ地形補正を案内する。
  function terrainDetails(x:number,y:number) {
    const s = battle.raw();
    const tile = campaignEngine.core.terrain(s,x,y);
    let name = tile.name.replace(/（進入不可）$/,'');
    if (stage === 6 && tile.id === 'house') name = y === 1 ? '狩人の家' : '木こり小屋';
    if (stage === 12 && tile.id === 'bridge') name = y === 4 ? '石橋' : '木橋';
    const stats = tile.cost >= 99 ? [] :
      [['移動コスト',String(tile.cost)],['守備','+'+tile.def],['回避','+'+tile.avo]];
    const notes = [];
    if (tile.heal) notes.push('HP回復 ' + Math.round(tile.heal * 100) + '%');
    if (tile.noArmor) notes.push('重装進入不可');
    if (den && x === den.x && y === den.y) notes.push('森の小獣の窪み（防衛地点）');
    if (s.stage.enemyBlock?.x === x && s.stage.enemyBlock.y === y) notes.push('苦い草・敵進入不可');
    return {name,stats,notes,heal:tile.heal};
  }
  // 敵の絵・HP札と地面で、クリックしたときと同じマスを参照する。
  function cellKey(element:Element | null) {
    const hit = element?.closest<HTMLElement>('[data-cell], [data-enemy-cell]');
    return hit?.dataset.enemyCell ?? hit?.dataset.cell;
  }
  function previewTerrain(event:PointerEvent | FocusEvent) {
    const hovered = event.target as HTMLElement;
    const key = cellKey(hovered);
    const s = battle.raw();
    if (!key || busy || press || shownPage || s.result ||
        (event instanceof PointerEvent ? event.pointerType === 'touch' : !hovered.matches(':focus-visible'))) {
      hideTerrain();
      return;
    }
    if (!info.hidden && info.dataset.at === key) return;
    formation.clearHover();
    const [x,y] = key.split(',').map(Number);
    const {name,stats,notes,heal} = terrainDetails(x,y);
    const row = document.createElement('div');
    info.replaceChildren(textElement('strong',name));
    if (notes.length) {
      const note = textElement('span',notes.join('　'));
      note.className = heal ? 'recovery' : 'restriction';
      info.append(note);
    }
    if (!stats.length) row.append(textElement('b','進入不可'));
    for (const [label,value] of stats) {
      const stat = textElement('span',label);
      stat.append(textElement('b',value));
      row.append(stat);
    }
    info.append(row);
    const canto=battle.canto();
    const mover=canto?s.units.find(v=>v.uid===canto.unit):actor;
    if(mover && !target && !positioned) {
      const frame=idleFrames.get(gameId(mover.id));
      if(frame) formation.preview(s,mover,{x,y},info,frame,names,!!canto);
    }
    info.dataset.at = key;
    // 左上のマスを調べるときだけ反対側へ退避する。
    const point = at({x,y}), k = scale();
    info.classList.toggle('opposite',point.x*k+pan.x < 340 && point.y*k+pan.y < 175);
    info.hidden = false;
  }
  board.addEventListener('pointerover',previewTerrain);
  board.addEventListener('pointerleave',hideTerrain);
  board.addEventListener('focusin',previewTerrain);
  board.addEventListener('focusout',hideTerrain);
  window.addEventListener('blur',hideTerrain);
  const cellUnder = (e: PointerEvent) => {
    return cellKey(document.elementFromPoint(e.clientX,e.clientY));
  };
  board.addEventListener('pointerdown', e => {
    hideTerrain();
    if (press || !e.isPrimary || (e.button !== 0 && e.button !== 2)) return;
    press = {id:e.pointerId, button:e.button, x:e.clientX, y:e.clientY, start:pan, cell:cellUnder(e), dragging:false};
    board.setPointerCapture(e.pointerId);
  });
  board.addEventListener('pointermove', e => {
    if (!press) return previewTerrain(e);
    if (press.id !== e.pointerId) return;
    const dx = e.clientX - press.x, dy = e.clientY - press.y;
    if (!press.dragging && Math.hypot(dx,dy) <= 5) return;
    if (!press.dragging && !busy) clearPreview();
    if (!press.dragging && (enemyHome || tracking.length)) {
      takeCamera();
      press.start=pan;
    }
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
    const wait = battle.canto();
    if (wait) {
      // 奥義の後の再移動: 光っているマス(今のマスを含む)だけ選べる
      if (wait.tiles.some(t => t.x === p.x && t.y === p.y)) await act({type:'canto', unit:wait.unit, to:p});
      return;
    }
    const u = displayedAt(p);
    if (u?.team === 'enemy' && inspected === u && !target) {
      await cancel();
      return;
    }
    if (actor && u === actor) {
      if (inspected?.team === 'enemy') { await cancel(); return; }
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
        target = undefined;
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
      if (u.team === 'enemy') {
        // 射程外でも仮移動を維持し、直前の攻撃対象は解除する。
        target = undefined;
        inspected = u;
        el('notice').textContent = names(u) + '　攻撃対象外です。もう一度選ぶと' + names(actor) + 'の表示に戻ります。';
        render();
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
      el('notice').textContent = board.querySelector(`[data-cell="${p.x},${p.y}"]`)?.getAttribute('aria-label') ?? '';
      render();
      return;
    }
    busy = true;
    let partners:Unit[]=[];
    try {
      path = cell.path;
      if(path.length>1 && !battle.canto()){
        partners=campaignEngine.core.techOptions(battle.raw(),actor,p.x,p.y).flatMap(o=>o.partner?[o.partner]:[]);
        for(const partner of partners){
          const id=gameId(partner.id);
          prepareIdle(id,battlePose(id,at(partner),at(p)).direction);
          const mover=gameId(actor.id);
          prepareIdle(mover,battlePose(mover,at(p),at(partner)).direction);
        }
      }
      if(path.length>1 && !partners.length)voices?.say(actor.id,'move',.45);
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
      if (positioned) {
        world.querySelector('.cell.chosen')?.classList.add('arrived');
        if(path.length>1)pack.spot(allyAt(path[0]),allyAt(p));
        if(path.length>1 && !battle.canto()){
          if(partners.length)endLink=linkGesture(world,actor,partners,voices,demo==='living'||demo==='duet');
          else {
            const nearby=battle.raw().units.find(v=>v.team==='player'&&v!==actor&&v.alive&&Math.abs(v.x-p.x)+Math.abs(v.y-p.y)===1);
            if(nearby)linkGesture(world,actor,[nearby]);
          }
        }
      }
    }
  }
  async function rollback(unit: Unit) {
    endLink?.();
    voices?.interruptAside();
    el('unit-context').hidden = true;
    busy = true;
    try { await walkPath(unit, [...path].reverse()); }
    finally {
      walking.stop();
      path = [];
      positioned = busy = false;
    }
  }
  async function cancel() {
    if (busy || shownPage || battle.raw().result) return;
    const wait = battle.canto();
    if (wait) {
      const m = battle.raw().units.find(u => u.uid === wait.unit)!;
      await act({type:'canto', unit:m.uid, to:{x:m.x, y:m.y}});
      return;
    }
    if (target || (actor && inspected?.team === 'enemy')) {
      target = undefined;
      inspected = actor;
    } else if (positioned && actor) {
      await rollback(actor);
      select(actor, false);
      return;
    } else {
      selectedTile = undefined;
      actor = inspected = destination = undefined;
    }
    el('notice').textContent = actor ? '対象または行動を選択してください。' : '味方を選択してください。';
    render();
  }
  board.addEventListener('contextmenu', event => event.preventDefault());
  addEventListener('keydown', event => {
    if (event.key === 'Escape') { if (shownPage) closeMenu(); else cancel(); }
    if (event.code === 'KeyD' && !event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey &&
      !document.querySelector('dialog[open]') && !root.inert) el('danger-zone').click();
  });
  const hasSprings = stage === 4 || stage === 5 || stage === 7 || stage === 8 || stage === 9 || stage === 12;
  const terrainMark: Record<string, string> = {
    forest: '林',
    mountain: '山',
    house: stage === 3 ? '柵' : stage === 10 ? '祠' : '家',
    fort: hasSprings ? '泉' : '砦',
    throne: stage === 5 ? '石門' : stage === 10 ? '祭壇' : '',
  };
  function setReading(node: Element, label: string, value: number, max: number) {
    node.replaceChildren(textElement('em', label), ' '+value, textElement('small', ' / '+max));
  }
  function markDown(card: HTMLButtonElement) {
    // Keep the closed eyes and portrait under the same disabled-card filter.
    const portrait = card.querySelector<HTMLImageElement>('img.portrait')!;
    portrait.src = faceUrl(portrait.dataset.character!, 'relief');
    card.disabled = true;
    card.classList.remove('selected', 'acted','danger');
    card.setAttribute('aria-pressed', 'false');
    card.querySelectorAll('.health, meter, .status').forEach(item => item.remove());
    const status = textElement('span', '戦闘不能');
    status.className = 'health';
    card.append(status);
  }
  // The grid and the terrain animations outlive a selection or a command.
  // Keep their DOM in place, including the tile under the pointer on arrival.
  const grid: HTMLButtonElement[] = [];
  const terrainLayer = new Set<Element>();
  let terrainKey = '';
  function render() {
    endLink?.();
    endLink=undefined;
    hideTerrain();
    rewind.disabled = busy || !history.length;
    const s = battle.raw();
    cancelIdle();
    if(!actor||target||s.result) formation.reset();
    if(!replaying)atmosphere.sync(s);
    // Airborne particles finish their short arcs even if the last strike
    // immediately hands control back to the player and rebuilds the board.
    const key = s.stage.map.join('\n') + ':' + matchMedia('(prefers-reduced-motion: reduce)').matches;
    const rebuild = key !== terrainKey;
    if (rebuild) {
      terrainKey=key;
      grid.length=0;
      terrainLayer.clear();
      world.replaceChildren(...moments.drifting());
      if (hasGround) world.append(ground);
      presence.ground(s.w,s.h,s.turn);
    } else {
      const drifting = moments.drifting();
      for (const el of Array.from(world.children)) {
        if (!terrainLayer.has(el) && !drifting.some(n=>n===el)) el.remove();
      }
      presence.advance(s.turn);
    }
    moments.ground(s.stage.map,wagonOf(s),!s.result && s.turn===s.stage.turns);
    if (den && rebuild) {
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
      moments.nest(marker);
      world.append(marker);
    }
    commands.replaceChildren();
    el('cards').replaceChildren();
    const targets = el('targets');
    targets.replaceChildren();
    targets.hidden = true;
    el('round').textContent = (s.result ? '戦闘終了' : phaseLabel('ally')) + '　' + displayTurn(s);
    el('remaining').textContent = s.result ? '' : '行動可能 ' + s.units.filter(u => u.team === 'player' && u.alive && !u.acted).length + '人';
    if (shownPage) fillPanel(shownPage);
    const wait = battle.canto();
    const reachable = new Map<string, Pos[]>();
    if (wait) {
      const mover = s.units.find(u => u.uid === wait.unit)!;
      const reach = campaignEngine.core.cantoReach(s, mover);
      for (const p of wait.tiles) reachable.set(p.x + ',' + p.y, campaignEngine.core.pathTo(reach, p.x, p.y));
    } else if (actor && !positioned) {
      for (const p of battle.reachable(actor.uid)) reachable.set(p.x + ',' + p.y, p.path);
    }
    const attackRange = actor && actor.weapon.type !== 'staff'
      ? positioned && destination
        ? new Set(campaignEngine.core.rangeTiles(s,destination.x,destination.y,actor.weapon).map(p => p.x+','+p.y))
        : campaignEngine.core.threatTiles(s,actor)
      : undefined;
    const enemy = !actor && inspected?.team === 'enemy' ? inspected : undefined;
    const threats = enemy && enemyThreats(campaignEngine.core,s);
    const threat = enemy && threats?.get(enemy);
    const mover=wait?s.units.find(u=>u.uid===wait.unit):actor;
    const risks=formation.paths(reachable,s,!target&&!s.result?mover:undefined,threats);
    const movement = new Set(enemy && enemy.ai !== 'boss'
      ? battle.reachable(enemy.uid).map(p => p.x + ',' + p.y) : []);
    for (let y = 0; y < s.h; y++)
      for (let x = 0; x < s.w; x++) {
        const tile = campaignEngine.core.terrain(s, x, y),
          p = at({ x, y }),
          cell = grid[y*s.w+x] ?? document.createElement('button');
        const u = displayedAt({x, y});
        const classes =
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
            ? u.team === 'player' ? ' targetable healing' : ' targetable'
            : '') +
          ((destination ?? selectedTile)?.x === x && (destination ?? selectedTile)?.y === y ? ' chosen' : '') +
          (s.stage.enemyBlock?.x===x && s.stage.enemyBlock.y===y ? ' herb-block' : '');
        if(cell.className!==classes)cell.className=classes;
        const risk=risks.get(x+','+y);
        if(risk && (threat?threat.has(x+','+y):!u)) cell.dataset.risk=String(Math.min(6,risk));
        else cell.removeAttribute('data-risk');
        if(rebuild) {
          grid.push(cell);
          cell.style.left = p.x + 'px';
          cell.style.top = p.y + 'px';
          cell.dataset.cell = x + ',' + y;
          const tiles=s.stage.map;
          presence.tile(cell,p,tiles[y][x],tile.id);
          terrainLife(cell,stage,tile.id,tiles[y][x],x,y,tile.id==='water' &&
            [tiles[y-1]?.[x],tiles[y+1]?.[x],tiles[y][x-1],tiles[y][x+1]].includes('B'));
          cell.append(textElement('small',terrainMark[tile.id] ?? ''));
          if (stage===2 && tile.id==='water') {
            const light=document.createElement('i');
            light.className='river-light';
            light.style.setProperty('--eddy',-(x*17+y*7)%32/10+'s');
            cell.append(light);
          }
          cell.onclick = event => {
            if (event.detail === 0 && !busy && !battle.raw().result) clickCell({ x, y });
          };
          world.append(cell);
          if (hasSprings && tile.id === 'fort' && tile.heal) world.append(springEmblem(p.x,p.y));
        }
        const route = reachable.get(x+','+y);
        if (route && !u && !target) {
          const preview = () => {
            if (busy || press || shownPage || s.result) return;
            clearPreview();
            showRoute(world, route.map(at));
          };
          cell.onpointerenter = event => { if (event.pointerType !== 'touch') preview(); };
          cell.onfocus = () => { if (cell.matches(':focus-visible')) preview(); };
          cell.onpointerleave = cell.onblur = () => { if (!busy) clearPreview(); };
        } else {
          cell.onpointerenter=cell.onfocus=cell.onpointerleave=cell.onblur=null;
        }
        const {name,stats,notes} = terrainDetails(x,y);
        const effects = stats.length ? stats.map(stat => stat.join(' ')) : ['進入不可'];
        const description = [(u ? names(u) + '　' : '') + name + ' (' + x + ', ' + y + ')', ...effects,...notes];
        if(risk && cell.dataset.risk)description.push('敵 '+risk+' 体の攻撃範囲内');
        const label=description.join('　');
        if(cell.getAttribute('aria-label')!==label)cell.setAttribute('aria-label',label);
        const prop = tile.id === 'forest' ? propImages.tree : tile.id === 'house' ? propImages.barn : undefined;
        if (prop && !u && !map) {
          const scenery = document.createElement('img');
          scenery.className = 'terrain-prop';
          scenery.alt = '';
          scenery.src = prop;
          scenery.style.left = p.x + 'px';
          scenery.style.top = p.y + 'px';
          world.append(scenery);
        }
      }
    paintDanger();
    if(rebuild){
      const drifting=moments.drifting();
      for(const el of Array.from(world.children)){
        if(!el.classList.contains('terrain-prop')&&!drifting.some(n=>n===el))terrainLayer.add(el);
      }
    }
    // Transient, like the units. Keep it out of the cached terrain layer.
    if (reachable.size || attackRange?.size) drawRangeEdges(world, grid, s.w, at);
    // Evaluate protection at the displayed destination without committing a preview move.
    const hasBulwark = !s.result && s.units.some(u => u.alive && u.bulwark);
    const previewUnit = hasBulwark && positioned && actor && destination ? {...actor, ...destination} : undefined;
    const guardState = previewUnit
      ? {...s, units: s.units.map(u => u === actor ? previewUnit : u)}
      : s;
    const active=s.units.filter(unit=>unit.alive);
    const shown=(unit:Unit)=>positioned && unit===actor && destination ? destination : unit;
    const sides={
      player:active.filter(u=>u.team==='player').map(u=>allyAt(shown(u))),
      enemy:active.filter(u=>u.team==='enemy').map(at),
    };
    for (const u of active) {
      const p = piecePoint(u, shown(u)),
        wagon = isWagon(u),
        art = wagon ? {width:143, url:cart} : enemyIdleArt.get(u.id),
        piece = document.createElement('div');
      const layout = bossLayout.get(u.id);
      const size = layout?.width ?? art?.width;
      piece.className =
        'piece ' + (wagon ? 'wagon' : u.team) + (u.boss ? ' boss' : '') + (u.acted && !wagon ? ' acted' : '');
      piece.style.cssText =
        'left:' +
        p.x +
        'px;top:' +
        p.y +
        'px;width:' +
        (size ?? 100) +
        'px;height:' +
        (size ?? 120) +
        'px;z-index:' +
        (2000 + Math.round(p.y));
      if (layout?.offsetX) piece.style.marginLeft = layout.offsetX + 'px';
      if (layout?.offsetY) piece.style.marginTop = layout.offsetY + 'px';
      piece.classList.toggle('spring-wolf', p.springWolf);
      piece.classList.toggle('spring-deer', p.springDeer);
      piece.dataset.unit = u.uid;
      piece.classList.toggle('focused',u === actor);
      if(u.team==='player'){
        piece.dataset.hero=gameId(u.id);
        posture(piece,u,u.hp);
      }
      const guard = hasBulwark && u.team === 'player'
        ? campaignEngine.core.coverFor(guardState, {team:'enemy'}, u === actor && previewUnit ? previewUnit : u)
        : undefined;
      if (guard?.bulwark) {
        const aura = document.createElement('span');
        aura.className = 'bulwark-aura';
        aura.classList.toggle('bulwark-protected', guard.uid !== u.uid);
        aura.dataset.guard = guard.uid;
        aura.setAttribute('role', 'img');
        aura.setAttribute('aria-label', guard.uid === u.uid ? '不落の白百合 発動中' : names(guard) + 'が護衛中');
        piece.append(aura);
      }
      if (u.team === 'enemy') {
        piece.dataset.enemyCell = u.x + ',' + u.y;
        const phase = s.units.indexOf(u)*719;
        const breath = enemyDuration(3900);
        piece.style.setProperty('--beast-breath', breath+'ms');
        piece.style.setProperty('--breath-offset', -((Number(document.timeline.currentTime)+phase)%breath)+'ms');
        piece.classList.toggle('inspected', u === inspected);
      }
      const id = gameId(u.id);
      if (!wagon) prepareReaction(u.team === 'player' ? id : u.id);
      const frame = u.team === 'player' ? idleFrames.get(id) : undefined;
      const watch=!s.result && !wagon ? presence.watch(piece,p,
        u.team==='player'?sides.enemy:sides.player,
        u===target && u.team==='enemy' && actor ? allyAt(shown(actor)) : undefined) : undefined;
      if (frame) {
        const h = mapSpriteHeight(id);
        piece.style.setProperty('--figure-height', h+'px');
        piece.style.setProperty('--figure-width', h*frame.width/frame.height+'px');
        piece.style.setProperty('--foot-offset', -h*(1-feetAnchorY)+'px');
        const figure = document.createElement('span');
        figure.className = 'map-figure';
        figure.classList.toggle('drawing-bow',u===actor && target?.team==='enemy' && u.weapon.type==='bow');
        figure.setAttribute('role','img');
        figure.setAttribute('aria-label',names(u));
        figure.append(frame);
        const alertPose = watch ? battlePose(id,p,watch) : undefined;
        const pose = u === actor && target?.team === 'enemy'
          ? battlePose(id, p, at(target))
          : (u === actor && positioned ? arrivalPose(id) : undefined) ?? alertPose ?? stances.get(u.uid);
        presence.shade(piece,at(shown(u)),pose?.url ?? motionAtlases[(id+'.webp') as keyof typeof motionAtlases]);
        if (pose) faceOpponent(figure, pose);
        dressIdle(figure,id,frame,pose?.direction);
        if (!s.result) dressWound(piece,figure);
        piece.append(figure);
        const tile=shown(u);
        if(stage===3 && s.stage.map[tile.y][tile.x]==='B')moments.crossing(piece,frame,true);
      } else {
        const img = new Image();
        img.src = art?.url ?? unitImages[id];
        if(wagon)img.className='cart-horse';
        img.alt = names(u);
        piece.append(img);
        if(u.team==='enemy'){
          presence.shade(piece,p,img.src);
          piece.classList.toggle('aimed',u===target&&actor?.weapon.type==='bow');
          piece.classList.toggle('alert',u===target||u===inspected);
          beastIdle(piece,u.id,s.units.indexOf(u),inDanger(u.hp,u.maxhp));
        }
      }
      const badge = document.createElement('b');
      badge.className = 'map-hp';
      if (u.team === 'enemy' && !wagon) {
        badge.dataset.name = u.boss ? names(u) : enemyIdleArt.get(u.id)?.name ?? u.name;
      }
      updateMapHp(badge, u, u.hp);
      piece.append(badge);
      world.append(piece);
    }
    placeHp();
    if (!s.result) world.classList.add('at-rest');
    if (landing) {
      const piece=world.querySelector<HTMLElement>('.piece[data-unit="'+CSS.escape(landing.uid)+'"]');
      if (piece && !s.result) settleStride(piece,landing.frame,landing.side,piece.dataset.hero==='fiona');
      landing=undefined;
    }
    const deployed = s.units.filter(unit => unit.team === 'player');
    // 部隊欄には、この戦闘に出ている(加入済みの)人物だけを並べる。まだ出会っていない人物は出さない
    const byId = new Map(deployed.map(unit => [unit.id, unit]));
    for (const labId of campaignEngine.data.CHAR_ORDER) {
      const unit = byId.get(labId);
      if (!unit) continue;
      const id = gameId(labId);
      const name = names(unit);
      const card = document.createElement('button');
      card.className = 'card';
      card.dataset.uid = unit.uid;
      card.classList.toggle('danger',unit.alive && inDanger(unit.hp,unit.maxhp));
      card.classList.toggle('selected', actor === unit);
      card.classList.toggle('acted', unit.alive && unit.acted);
      card.setAttribute('aria-pressed', String(actor === unit));
      const portrait = new Image();
      portrait.className = 'portrait';
      portrait.dataset.character = id;
      portrait.src = cardPortraits[id];
      if (unit===actor && target?.team==='enemy')
        portrait.src=faceUrl(id,inDanger(unit.hp,unit.maxhp)?'pain':'resolve');
      portrait.alt = '';
      const crop = document.createElement('div');
      crop.className = 'card-portrait-window';
      crop.append(portrait);
      card.append(crop);
      card.append(textElement('b', name));
      card.insertAdjacentHTML('beforeend', iconMarkup(roleIcons[id], 'role-emblem'));
      if (unit.alive) {
        card.onclick = async () => {
          if (busy) return;
          if (unit === actor && inspected?.team === 'enemy') { await cancel(); return; }
          if (positioned && actor && unit !== actor) await rollback(actor);
          if (!positioned) select(unit);
        };
        const hp = document.createElement('meter');
        hp.max = unit.maxhp;
        hp.value = unit.hp;
        hp.setAttribute('aria-label', name + ' HP ' + unit.hp + '/' + unit.maxhp);
        const health = document.createElement('span');
        setReading(health,'HP',unit.hp,unit.maxhp);
        health.className = 'health';
        const status = textElement('small', unit.acted ? '行動済み' : 'Lv.' + unit.lv + '　行動可能');
        status.className = 'status';
        card.append(health, hp, status);
      } else markDown(card);
      el('cards').append(card);
    }
    const u = inspected ?? actor ?? s.units.find(unit => unit.team === 'player' && unit.alive);
    const context = el('unit-context');
    context.replaceChildren();
    context.hidden = true;
    if (u) {
      const character = u.team === 'player' ? campaignEngine.data.CHARS[u.id] : undefined;
      context.hidden = !character?.skillName || !actor || !!target || positioned || !!s.result;
      if (character?.skillName) {
        context.append(textElement('strong', character.skillName), textElement('p', character.skillDesc));
      }
      const feet = positioned && u === actor && destination ? destination : u;
      const {name,stats,notes} = terrainDetails(feet.x,feet.y);
      context.title = ['足元の地形',name,...stats.map(stat=>stat.join(' ')),...notes].join('　');
    }
    const details = el('details');
    details.querySelector('img')?.dispatchEvent(new Event('retire'));
    details.dataset.uid = u?.uid ?? '';
    details.dataset.condition=u?condition(u.hp,u.maxhp):'well';
    details.dataset.mood='';
    details.classList.remove('art-lit');
    details.classList.toggle('danger',u?.team==='player' && inDanger(u.hp,u.maxhp));
    details.replaceChildren();
    details.classList.toggle('enemy-details', u?.team === 'enemy');
    if (u) {
      const ally = u.team === 'player', wagon = isWagon(u), id = gameId(u.id);
      const img = new Image();
      img.src = ally ? detailPortraits[id] ?? portraits[id] : wagon ? cart : enemyIdleArt.get(u.id)?.portrait ?? enemyIdleArt.get(u.id)?.url ?? '';
      img.alt = u.team === 'enemy' ? names(u) : '';
      img.className = ally ? 'detail-portrait' : 'detail-portrait enemy-portrait';
      if (ally) {
        img.dataset.character=id;
        expression(img,id);
      }
      const body = document.createElement('div');
      body.className = 'detail-copy';
      const role = ally ? characterRoles[id] : wagon ? '補給' : u.boss ? '頭目' : '通常敵';
      const unitName = names(u);
      const heading = textElement('h2', unitName);
      heading.className = 'unit-name';
      if (ally) {
        heading.insertAdjacentHTML('afterbegin', iconMarkup(roleIcons[id], 'unit-type-icon'));
      } else if (wagon) {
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
      else if (u.team === 'enemy' && u.ai)
        body.append(textElement('p', '行動　' + {guard:'守備',charge:'突撃',boss:'定位置'}[u.ai]));
      const gauges = document.createElement('div');
      gauges.className = 'unit-gauges';
      function addGauge(label:string, value:number, max:number) {
        const row = document.createElement('div');
        const meter = document.createElement('meter');
        meter.max = max;
        meter.value = value;
        meter.setAttribute('aria-label', unitName + ' ' + label);
        const reading = document.createElement('span');
        if (ally) setReading(reading,label,value,max);
        else reading.textContent = label + ' ' + value + '/' + max;
        row.append(reading, meter);
        gauges.append(row);
      }
      addGauge('HP', u.hp, u.maxhp);
      if (ally) addGauge('EXP', u.exp, 100);
      body.append(gauges);
      const stats = document.createElement('div');
      stats.className = 'stats';
      // 左右の値を同じ行に並べ、最終行は左の技量だけにする。
      if (!wagon) for (const [label, value] of Object.entries({
        攻撃:campaignEngine.core.atkBase(u), 魔防:u.res,
        守備:u.def, 射程:u.weapon.rmin === u.weapon.rmax ? u.weapon.rmin : u.weapon.rmin + '～' + u.weapon.rmax,
        速さ:u.spd, 移動:u.mov,
        技量:u.skl,
      })) {
        const stat = textElement('span', label);
        stat.append(textElement('b', String(value)));
        stats.append(stat);
      }
      const skill = ally && campaignEngine.data.CHARS[u.id]?.skillName;
      if (skill) {
        const ability = textElement('strong','✧ ' + skill);
        ability.title = campaignEngine.data.CHARS[u.id].skillDesc;
        stats.append(ability);
      }
      body.append(stats);
      details.append(img, body);
      if(ally) {
        const mood=s.result ? s.result==='win' && !s.units.some(v=>v.team==='player'&&!v.alive)?'joy':'worry'
          : inDanger(u.hp,u.maxhp)?'pain'
          : s.units.some(v=>v.team==='player'&&v.alive&&inDanger(v.hp,v.maxhp))?'worry':'normal';
        showFace(details,mood);
        if(!s.result && relief?.uid===u.uid && performance.now()<relief.until) {
          showFace(details,'relief');
          window.setTimeout(()=>{
            if(img.isConnected && img.dataset.expression==='relief')showFace(details,mood);
          },relief.until-performance.now());
        }
        liveFace(img,id);
        living.mount(img);
      }
    }
    if (s.result) {
      const won = s.result === 'win';
      el('notice').textContent = won
        ? '勝利しました。'
        : '戦闘終了　再挑戦できます。';
      if(won)button(commands,'戦果報告',()=>report());
      if (artReview) button(commands, 'もう一度試す', retry);
      else button(commands, won ? '物語へ進む' : '再挑戦', won ? finish : retry);
      return;
    }
    if (wait) {
      const m = s.units.find(u => u.uid === wait.unit)!;
      button(commands, 'その場で終える', () => void act({type:'canto', unit:m.uid, to:{x:m.x, y:m.y}}));
      button(commands, '行動終了', () => {}).disabled = true;
      return;
    }
    const move = button(commands, '移動', () => {
      if (actor) select(actor, false);
    });
    move.disabled = !actor || positioned;
    move.classList.toggle('active', !!actor && !positioned && !target);
    const selected = actor;
    const options = selected ? s.units.filter(t => battle.check({
      type: selected.weapon.type === 'staff' ? 'skill' : 'attack', unit:selected.uid, to:destination, target:t.uid,
    }).ok) : [];
    if(selected && destination && selected.weapon.type!=='staff')
      formation.hints(s,selected,destination,target?[target]:options);
    if(positioned && selected && destination && !target) {
      const {danger,guard,wards}=formation.arrived(s,selected,destination);
      if(inspected===selected) {
        const cover=guard?'　'+names(guard)+'の護衛':wards.length?'　'+wards.map(names).join('・')+'を護衛':'';
        el('notice').textContent=names(selected)+'　'+(danger.length?'敵 '+danger.length+' 体の攻撃範囲内':'現在の配置では攻撃範囲外')+cover+'　対象または行動を選択してください。';
      }
    }
    const pick = (unit: Unit) => { inspected = target = unit; render(); };
    if(selected && u===selected && positioned && options.some(t=>t.team==='enemy') && !inDanger(u.hp,u.maxhp))
      showFace(details,options.some(t=>t.boss)?'resolve':'intent');
    if (!target) {
      for (const unit of options) {
        button(targets, (actor?.weapon.type === 'staff' ? '回復対象　' : '攻撃対象　') + names(unit), () => pick(unit));
      }
    }
    const artsEnabled = campaignEngine.cfg.rules.art;
    const primary = selected?.weapon.type === 'staff' ? 'skill' : 'attack';
    const actions = artsEnabled ? [primary,'art','wait'] as const : ['attack','skill','wait'] as const;
    for (const type of actions) {
      if (type === 'art') {
        const artDef = selected && campaignEngine.core.techOf(selected);
        const artButton = button(commands, selected?.artUsed ? artCommand + ' 済' : artCommand, () => {
          if (selected && destination) openArtMenu(battle, campaignEngine.core, selected, destination, names, act);
        });
        artButton.disabled = !artDef;
        artButton.title = artDef ? artDef.name + '　' + artDef.desc : selected?.artUsed ? 'この戦闘では奥義を使用済みです' : '味方を選択してください';
        if(selected && artDef && destination && !target) {
          formation.ready(s,selected,destination,artButton);
          const arts=campaignEngine.core.techOptions(s,selected,destination.x,destination.y);
          if(u===selected && arts.length){
            details.classList.add('art-lit');
            // In the idle preview, keep the neutral pose when selecting an adjacent pair.
            const previewIdle=portraitPreview==='party' && demo==='selection' && !positioned && details.dataset.mood==='normal';
            if(!previewIdle && arts.some(o=>o.partner) && !inDanger(u.hp,u.maxhp) && details.dataset.mood!=='resolve')showFace(details,'trust');
          }
        }
        continue;
      }
      const cmd = {type, unit:actor?.uid ?? '', to:destination, target:target?.uid};
      const valid = !!actor && battle.check(cmd).ok;
      const canPick = !target && options.length > 0 && type === primary;
      const prediction = valid && target ? battle.predict(cmd) : null;
      const label = {attack:'攻撃', skill:valid || artsEnabled ? '回復' : '技', wait:'待機'}[type];
      const b = button(commands, label, () => {
        if (valid) void act(cmd);
        else if (canPick) pick(options[0]);
      });
      b.disabled = !valid && !canPick;
      b.classList.toggle('active', !!prediction);
      if (valid && type === 'attack' && target && actor && destination) {
        const f = campaignEngine.core.forecast(s, actor, target, destination.x, destination.y);
        const preview=exchange(actor.hp,target.hp,f);
        forecastBar(world,target,-preview.loss,preview.twice);
        forecastBar(world,actor,-preview.counter,preview.replyTwice);
        const line = (a: typeof f.a) => a.dmg + 'ダメージ' + (a.double ? ' ×2' : '') + '　命中 ' + a.hit + '%　必殺 ' + a.crit + '%' + (a.crit ? '（' + a.critDmg + 'ダメージ）' : '');
        el('notice').textContent = '攻撃　' + line(f.a) + (preview.loss>=target.hp?'　命中時に撃破見込み':'') + '\n' + (f.d ? '反撃　' + line(f.d) : '反撃なし');
      } else if (valid && type === 'skill' && target && prediction) {
        forecastBar(world,target,prediction.amount);
        el('notice').textContent = names(target) + '　HP ' + prediction.amount + ' 回復';
      }
    }
    if (actor) for (const [type,label] of [['item','傷薬'],['supply','補給を受ける']] as const) {
      const cmd = {type, unit:actor.uid, to:destination};
      if (battle.check(cmd).ok) button(targets, label, () => void act(cmd));
    }
    targets.hidden = !targets.childElementCount;
    button(commands, '行動終了', () => void act({type:'endPhase'})).disabled = positioned;
    const undo = button(commands, '取消', cancel);
    undo.title = '確定前の移動や選択を取り消します';
    undo.disabled = !actor && !inspected && !selectedTile;
  }
  function strikeText(e: Extract<BattleEvent, {type:'strike'}>) {
    if (!e.hit) return e.target === wagonOf(battle.raw())?.uid ? '外れた' : '回避';
    return (e.crit ? '必殺！ ' : '') + (e.shield ? '大盾 ' : '') + e.damage + 'ダメージ';
  }
  function strikeLog(e: Extract<BattleEvent, {type:'strike'}>, attacker:Unit, target:Unit) {
    return names(attacker)+' → '+names(target)+' '+strikeText(e);
  }
  function updateMapHp(badge: HTMLElement, u: Unit, hp: number) {
    const prefix = u.boss ? '頭目 ' : u.team === 'enemy' ? '#' + u.uid.split('#')[1] + ' ' : '';
    const value = textElement('span',prefix + hp + '/' + u.maxhp);
    value.className = 'hp-value';
    badge.replaceChildren(value);
    if (badge.dataset.name) {
      const track = document.createElement('span');
      track.className = 'enemy-hp-track';
      badge.append(track);
    }
    badge.classList.toggle('wounded', hp / u.maxhp < .5);
    badge.classList.toggle('critical', hp / u.maxhp < .25);
    badge.style.setProperty('--hp-fill', (100 * hp / u.maxhp) + '%');
    badge.setAttribute('aria-label', names(u) + ' HP ' + hp + '/' + u.maxhp);
  }
  function reactFace(u:Unit,mood:string) {
    const details=el('details');
    if(details.dataset.uid===u.uid)showFace(details,mood);
    else {
      const img=el('cards').querySelector<HTMLImageElement>('.card[data-uid="'+CSS.escape(u.uid)+'"] img.portrait');
      if(img)img.src=faceUrl(gameId(u.id),mood);
    }
  }
  function showHp(node:HTMLElement, u:Unit, hp:number, reduced:boolean) {
    const badge=node.querySelector<HTMLElement>('.map-hp')!;
    const before=parseFloat(badge.style.getPropertyValue('--hp-fill'));
    updateMapHp(badge,u,hp);
    if(u.team==='player'){
      const previous = node.dataset.condition;
      posture(node,u,hp);
      if (previous !== node.dataset.condition && !reduced) {
        const figure = node.querySelector<HTMLElement>('.map-figure');
        if (figure && !figure.querySelector('.rising')) dressWound(node,figure,true);
      }
      const details=el('details');
      if(details.dataset.uid===u.uid){
        details.dataset.condition=condition(hp,u.maxhp);
        if(100*hp/u.maxhp<before-.01)details.querySelector('img')?.dispatchEvent(new Event('flinch'));
      }
      if(100*hp/u.maxhp>before+.01){
        relief={uid:u.uid,until:performance.now()+1650};
        reactFace(u,'relief');
      } else if(inDanger(hp,u.maxhp)) reactFace(u,'pain');
    }
    const track = badge.querySelector('.enemy-hp-track') ?? badge;
    const after=100*hp/u.maxhp;
    if (!reduced && after>before) {
      badge.animate([
        {filter:'brightness(1)'},
        {filter:'brightness(1.65) drop-shadow(0 0 6px #64ffba)',offset:.3},
        {filter:'brightness(1)'},
      ], {duration:550});
      const gain=document.createElement('i');
      gain.style.left=before+'%';
      gain.style.width=(after-before)+'%';
      gain.style.background='#afffe0';
      track.append(gain);
      gain.animate([{scale:'0 1'},{scale:'1 1',offset:.7},{opacity:0}],
        {duration:450,easing:'ease-out'}).finished.finally(()=>gain.remove());
    }
    if (!reduced && before>after) {
      const loss=document.createElement('i');
      loss.style.left=after+'%';
      loss.style.width=(before-after)+'%';
      track.append(loss);
      loss.animate([{scale:'1 1'},{scale:'0 1'}],{delay:110,duration:240,easing:'ease-out'}).finished.finally(()=>loss.remove());
    }
    const id='[data-uid="'+CSS.escape(u.uid)+'"]';
    hud.querySelectorAll('#cards .card'+id+', #details'+id).forEach(row=>
      row.classList.toggle('danger',u.team==='player' && inDanger(hp,u.maxhp)));
    hud.querySelectorAll('#cards .card'+id+', #details'+id+' .unit-gauges > div:first-child').forEach(row=>{
      const meter=row.querySelector('meter')!;
      meter.max=u.maxhp;
      meter.value=hp;
      const card=row.classList.contains('card');
      const reading = row.querySelector(card?'.health':'span')!;
      if (u.team === 'player') setReading(reading,'HP',hp,u.maxhp);
      else reading.textContent='HP '+hp+'/'+u.maxhp;
      if (card) meter.setAttribute('aria-label',names(u)+' HP '+hp+'/'+u.maxhp);
    });
  }
  async function revealEnemies(wave: Unit[], reduced: boolean) {
    const species = [...new Set(wave.map(u => enemyIdleArt.get(u.id)?.name ?? names(u)))];
    const message = species.join('と') + 'が姿を現した！';
    const banner = textElement('div', reduced ? message : '新たな獣の気配がする……');
    banner.className = 'arrival-banner';
    banner.setAttribute('role', 'status');
    root.append(banner);
    // Use the actual spawn cells, including any displacement around occupied tiles.
    const points = wave.map(at);
    const xs = points.map(p => p.x), ys = points.map(p => p.y);
    const from = world.style.transform;
    camera({
      x:centerX - (Math.min(...xs) + Math.max(...xs)) / 2 * scale(),
      y:350 - (Math.min(...ys) + Math.max(...ys)) / 2 * scale(),
    });
    try {
      if (!reduced) {
        const frames = [{transform:from}, {transform:world.style.transform}];
        await Promise.all([world, numbers].map(layer =>
          layer.animate(frames, {duration:900, easing:'ease-in-out'}).finished));
      }
      render();
      banner.textContent = message;
      banner.classList.add('revealed');
      for (const u of wave) {
        world.querySelector('[data-unit="' + CSS.escape(u.uid) + '"]')?.classList.add('arriving');
      }
      await new Promise(resolve => setTimeout(resolve, 1450));
    } finally {
      banner.remove();
      world.querySelectorAll('.arriving').forEach(node => node.classList.remove('arriving'));
    }
    return message;
  }
  async function showActions(events: BattleEvent[], options: {
    tech?: string;
    dialoguePending?: boolean;
    bridgeCall?: boolean;
    guardTalk?: {event: BattleEvent; lines: Phrase[]};
    health?: Map<string, Pick<Unit,'hp'|'maxhp'>>;
  } = {}) {
    let {tech}=options;
    const {dialoguePending,bridgeCall,guardTalk,health}=options;
    const winningBlow = battle.raw().result==='win' && ['rout','boss'].includes(battle.raw().stage.objective)
      ? [...events].reverse().find(e=>e.type==='strike' && e.defeated) : undefined;
    const reactions=new AllyReactions(world,el('cards'));
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const piece = (id: string) =>
      board.querySelector<HTMLElement>('[data-unit="' + CSS.escape(id) + '"]');
    const motionPlan = !tech && !reduced ? planExchanges(events, uid => piece(uid)?.dataset.hero) : undefined;
    function displayed(id:string){
      const node=piece(id);
      return node?feet(node):undefined;
    }
    function frame(points:Pos[],duration:number,route?:Pos[]){
      if(enemyHome)glide(enemyFrame(pan,board.clientWidth,scale(),points,route),duration);
    }
    let meteor: {actor: string; impact?: HTMLAudioElement} | undefined;
    let sanctuary: Promise<void> | undefined;
    let ginka: 'ended' | 'skipped' | false = false;
    let cutShown = false;
    const arrivals: Unit[] = [];
    async function introduce(unit:Unit,node:HTMLElement) {
      if (!unit.boss || unit.team!=='enemy' || introduced.has(unit.uid) || reduced || tech) return;
      introduced.add(unit.uid);
      const point=feet(node);
      glide({x:centerX-point.x*scale(),y:chiefY()-point.y*scale()},320);
      await entrance(root,world,node,unit,names(unit),combatSound.play);
    }
    let dodgedBy:string|undefined;
    let cover:Extract<BattleEvent,{type:'intercepted'}>|undefined;
    let reacted=false;
    let arrivalMessage = '';
    let exchangeEnd:Promise<void>|undefined;
    // Follow replay events, since the engine may already be in the next ally phase.
    let enemyPhase=false;
    let enemyLog:string[]=[];
    let noticeUntil=0;
    async function finishNotice() {
      const remaining=noticeUntil-performance.now();
      if(remaining>0)await new Promise(resolve=>setTimeout(resolve,remaining));
      noticeUntil=0;
    }
    for (const [index,e] of events.entries()) {
      // Let the dialogue play over the action, but finish it before a full-screen transition.
      if (e.type==='phaseStarted' || e.type==='levelUp') {
        if (exchangeEnd) await exchangeEnd;
        exchangeEnd=undefined;
        reactions.clear();
      }
      if (enemyPhase && e.type==='expGained') {
        const unit=battle.raw().units.find(u=>u.uid===e.unit)!;
        enemyLog.push(names(unit)+' EXP +'+e.amount);
        el('notice').textContent=enemyLog.join(' ／ ');
        // Count speech and barrier fade time towards readability, without pausing every strike.
        noticeUntil=performance.now()+750;
      }
      if (e.type==='levelUp') {
        if(enemyPhase)await finishNotice();
        if (sanctuary) await sanctuary;
        const unit=battle.raw().units.find(u=>u.uid===e.unit)!;
        await showGrowth(unit,e.level,campaignEngine.data.STAT_KEYS.map(k=>e.gains[k]));
        const current=health?.get(e.unit), node=piece(e.unit);
        if (current && node && e.gains.maxhp) {
          current.hp+=e.gains.maxhp;
          current.maxhp+=e.gains.maxhp;
          showHp(node,{...unit,...current},current.hp,true);
          atmosphere.health(e.unit,current.hp,current.maxhp);
        }
        continue;
      }
      if(e.type==='intercepted'&&!tech){
        cover=e;
        if(guardTalk?.event===e) exchangeEnd=beginExchange(guardTalk.lines);
        const guard=battle.raw().units.find(u=>u.uid===e.by && u.id==='fiona');
        if(guard)reactFace(guard,'resolve');
        reactions.stop(piece(e.by));
        reactions.respond(piece(e.target),piece(e.by),'guarded');
        acknowledge(piece(e.by),piece(e.target),'alarm');
      }
      if (e.type === 'unitArrived' && e.side === 'enemy') {
        const unit = battle.raw().units.find(u => u.uid === e.unit && u.alive);
        if (unit) arrivals.push(unit);
      }
      if (e.type === 'artUsed') {
        voices?.stop();
        portraitsFx?.clear();
      }
      if (e.type === 'artUsed' && !reduced) {
        if (tech === 'sanctuary' && !e.partner) {
          const caster = piece(e.unit);
          const played = await playSanctuary(caster, bgm, muted);
          if (!played) await showArtBanner(hud, e.name, [{name:'エリス', portrait:portraits.elis}]);
          if (caster) {
            // Keep pre-heal HP visible until the wave reaches the actual recipients.
            world.querySelector('.range-edges')?.remove();
            world.querySelectorAll('.reachable, .targetable, .chosen').forEach(cell =>
              cell.classList.remove('reachable', 'targetable', 'healing', 'chosen'));
            const targets = events.flatMap(h => h.type === 'healed' && h.source === 'art' && h.unit === e.unit
              ? [piece(h.target)] : []).filter((p): p is HTMLElement => !!p);
            el('targets').hidden = true;
            const pos = feet(caster), k = scale();
            camera({x:centerX-pos.x*k, y:350-pos.y*k});
            el('notice').textContent = '聖域の祈り　' + targets.length + '人のHPが回復！';
            presence.light(pos,'#96ffd1');
            sanctuary = showSanctuary(numbers, caster, targets, muted);
            await new Promise(resolve => setTimeout(resolve, 440));
          }
          continue;
        }
        if (tech === 'bulwark2' && !e.partner) {
          const played = await playBulwark(piece(e.unit), bgm, muted);
          if (!played) await showArtBanner(hud, e.name, [{name:'フィオナ', portrait:portraits.fiona}]);
          render();
          const state = battle.raw();
          const units = state.units;
          const hero = units.find(u => u.uid === e.unit);
          const node = piece(e.unit);
          if (hero && node) {
            const pos = at(hero), k = scale();
            const x = pos.x*k + pan.x, y = pos.y*k + pan.y;
            camera({x:pan.x + clamp(x,210,board.clientWidth-260)-x, y:pan.y + clamp(y,295,395)-y});
            // Preview the same interception the engine would resolve on an enemy hit now.
            const guarded = units.filter(u => u !== hero && u.team === hero.team && u.alive &&
              campaignEngine.core.coverFor(state, {team:'enemy'}, u) === hero)
              .map(u => piece(u.uid)).filter((p): p is HTMLElement => !!p);
            el('notice').textContent = '次の敵フェイズ終了まで、フィオナが隣の味方をかばう！';
            presence.light(pos,'#ffdf86');
            await showBulwark(numbers, node, guarded, muted);
          }
          continue;
        }
        if (tech === 'rally' && !e.partner) {
          const played = await playRally(piece(e.unit), bgm, muted);
          if (!played) await showArtBanner(hud, e.name, [{name:'リリア', portrait:portraits.lilia}]);
          // Clear the movement preview and show the restored ally before the burst.
          render();
          const ally = battle.raw().units.find(u => u.uid === e.target);
          const node = piece(e.target);
          if (ally && node) {
            const pos = at(ally), k = scale();
            const x = pos.x*k + pan.x, y = pos.y*k + pan.y;
            camera({x:pan.x + clamp(x,180,board.clientWidth-180)-x, y:pan.y + clamp(y,Math.max(250,160*k+65),420)-y});
            const card = el('cards').querySelector<HTMLElement>('[data-uid="' + CSS.escape(e.target) + '"]');
            el('notice').textContent = names(ally) + 'がもう一度行動できる！';
            presence.light(pos,'#a4e2ff');
            await showRallyTarget(numbers, node, card, names(ally), muted);
          }
          continue;
        }
        if (tech === 'C01' && e.partner) {
          // Keep the projected movement and attack ranges out of the return shot.
          world.querySelector('.range-edges')?.remove();
          world.querySelectorAll('.cell').forEach(cell =>
            cell.classList.remove('chosen', 'reachable', 'attack-range', 'targetable', 'arrived'));
          ginka = await playGinka(piece('mina'), bgm, muted);
          if (ginka) continue;
        }
        if (tech === 'meteor2' && !e.partner) {
          const cut = await playMeteor(piece(e.unit), bgm, muted);
          meteor = {actor:e.unit, impact:cut.impact};
          if (cut.played) continue;
        }
        const users = battle.raw().units.filter(u => u.uid === e.unit || u.uid === e.partner);
        await showArtBanner(hud, e.name, users.map(u => ({name:names(u), portrait:portraits[gameId(u.id)]})));
      }
      if (e.type === 'phaseStarted') {
        cover=undefined;
        enemyPhase=e.side==='enemy';
        enemyLog=[];
        // Any automatic enemy actions after a player's art are ordinary attacks.
        tech=undefined;
        ginka=false;
        meteor=undefined;
        // The engine has resolved the entire enemy turn before its replay starts.
        if(enemyPhase && !reduced && !press?.dragging){
          enemyHome={...pan};
          // Bring an off-screen first actor into view under the phase banner.
          const first=nextEnemy(events,index+1);
          const actor=first && displayed(first);
          if(actor)frame([actor],520);
        }
        if (e.side === 'ally') {
          await fadeBulwark(world, reduced);
          await finishNotice();
        }
        // The engine can emit a new turn just before settling a turn-limit result.
        if (e.side === 'ally' && battle.raw().result) continue;
        if (e.side === 'ally' && arrivals.length) {
          arrivalMessage = await revealEnemies(arrivals.splice(0), reduced);
        }
        if(e.side==='ally' && enemyHome){
          glide(enemyHome,520);
          enemyHome=undefined;
        }
        bgm.setPhase(e.side);
        if(e.side==='enemy')presence.defend();
        else presence.advance(e.round);
        el('round').textContent = phaseLabel(e.side) + '　' + e.round;
        el('notice').textContent = enemyPhase ? '敵行動中' : '味方を選択してください。';
        el('remaining').textContent = e.side === 'enemy' ? '敵行動中' : '';
        if(bridgeCall && e.side==='enemy' && e.round===battle.raw().stage.turns)exchangeEnd=beginExchange(script('bridge'));
        await showPhaseBanner(root, e.side, e.round, combatSound.play);
      }
      if (e.type === 'moved') {
        stances.delete(e.unit);
        const node = piece(e.unit);
        if (!node) continue;
        const mover=battle.raw().units.find(u=>u.uid===e.unit)!;
        const dest = piecePoint(mover, e.to);
        if (!reduced) {
          pack.release(node);
          await introduce(mover,node);
          node.classList.toggle('hunting',mover.team==='enemy');
          if(mover.team==='enemy'){
            presence.approach(node,dest);
            moments.approach(mover.id,[...e.path,e.to]);
          }
          const travel = mover.team === 'enemy' ? enemyTravel(e.from, e.path, e.to) : undefined;
          if (travel) travel.duration /= speed;
          if(enemyHome && travel?.duration){
            const targets=nextTargets(events,index+1,e.unit,displayed);
            frame([...targets,dest],travel.duration,travel.route.map(at));
          }
          const route = (travel?.route ?? [e.from, ...e.path, e.to]).map(p => piecePoint(mover,p));
          const positions = route.map(p => ({left: p.x + 'px', top: p.y + 'px'}));
          const leap = ginka && e.unit === 'lilia';
          if (leap) positions.splice(1, 0, {
            left: (at(e.from).x + dest.x) / 2 + 'px',
            top: (allyAt(e.from).y + dest.y) / 2 - 68 + 'px',
          });
          if(travel?.duration)pack.pursue(node,dest);
          const gait=travel && beastStride(node,route,travel.duration);
          try {
            await node.animate(positions, {
              duration: travel?.duration ?? (leap ? 340 : Math.min(480, 100 * e.path.length)),
              easing: travel ? travelEase : 'ease-in-out',
            }).finished;
          } finally {gait?.remove();}
        }
        node.classList.remove('hunting');
        node.classList.toggle('spring-wolf', dest.springWolf);
        node.classList.toggle('spring-deer', dest.springDeer);
        node.style.left = dest.x + 'px';
        node.style.top = dest.y + 'px';
        node.style.zIndex = String(2000 + Math.round(dest.y));
        atmosphere.move(e.unit,e.to);
        if(node.dataset.beast==='armor'||node.dataset.beast==='ingrid'){
          stir(world,dest,'stone');
          presence.land(dest);
        }
        if(!ginka)presence.trail(e.path,node.dataset.beast??'');
        placeHp();
      }
      if (e.type === 'strike' || e.type === 'healed') {
        const intercepted=cover;
        const ward=e.type==='strike' && intercepted?.attacker===e.attacker && intercepted.by===e.target && e.role==='active'
          ? battle.raw().units.find(unit=>unit.uid===intercepted.target) : undefined;
        if(e.type==='strike')cover=undefined;
        const guarded=ward && piece(ward.uid);
        let cue:ReturnType<typeof guardCue>|undefined;
        const node = piece(e.target),
          u = battle.raw().units.find((unit) => unit.uid === e.target)!;
        const line=ward?names(u)+'が'+names(ward)+'をかばった':'';
        if (!node) continue;
        const source = e.type==='strike' ? piece(e.attacker) : null;
        if(source)pack.release(source);
        pack.release(node);
        const attacker = e.type==='strike' ? battle.raw().units.find(unit=>unit.uid===e.attacker) : undefined;
        if(attacker)atmosphere.engage(attacker,u);
        reactions.stop(source);
        reactions.stop(node);
        let releaseWatch:ReturnType<AllyReactions['watch']>;
        const impact=()=>{
          const current=health?.get(e.target);
          const max=current?.maxhp??u.maxhp;
          const before=current?.hp??(e.type==='strike'?e.targetHp+e.damage:e.targetHp-e.amount);
          if(current)current.hp=e.targetHp;
          const rising = e.type === 'healed' && e.amount > 0 ? riseAfterHeal(node) : 0;
          atmosphere.health(e.target,e.targetHp,max,e===winningBlow && u.team==='enemy');
          showHp(node,current ? {...u,...current} : u,e.targetHp,reduced);
          releaseWatch?.(e.type==='healed' ? 'healed' : e.hit ? 'hit' : 'evaded');
          if(e.type==='healed' && e.source==='staff' && !tech){
            const healer=piece(e.unit);
            reactions.respond(node,healer,'thanks',rising);
            if(inDanger(before,max) && !inDanger(e.targetHp,max))acknowledge(healer,node,'bow');
          }
          if(e.type==='strike' && !tech && u.team==='player' && e.hit && !e.defeated &&
            (e.damage>=max*.35 || (!inDanger(before,max) && inDanger(e.targetHp,max)))){
            reactions.nearby(node,'concern',source,guarded??undefined);
          }
          if (!tech && u.team === 'player' && portraitsFx) {
            if (e.type === 'healed') portraitsFx.react(u.uid,'recover');
            else if (!e.hit) portraitsFx.react(u.uid,'evade');
            else if (e.damage > 0) portraitsFx.react(u.uid,'hurt');
          }
          if (e.type==='strike') {
            if(e.hit && attacker && source){
              presence.hit(attacker,source,node,!!tech,cue?.intercept?.impact);
              if(!tech)air.clash(combatSound);
              moments.impact(attacker.id,cue?.intercept?.impact ?? feet(node));
            }
            if(enemyPhase && attacker) {
              if(e.role==='active')enemyLog=line?[line]:[];
              enemyLog.push(strikeLog(e,attacker,u));
              const message=enemyLog.join(' ／ ');
              if(cue)cue.contact(e.hit,message);
              else el('notice').textContent=message;
              if(enemyHome && !e.defeated){
                const next=nextEnemy(events,index+1);
                const start=next && displayed(next);
                if(start)glide(leadFrame(pan,board.clientWidth,scale(),feet(node),start),300,130);
              }
            } else if(!cue)el('notice').textContent=(line?line+'　':names(u)+'　')+strikeText(e);
            if (!tech && u.team === 'player' && !e.defeated) {
              if (!e.hit) voices?.say(u.id,'evade',.65);
              else if (e.damage > 0) voices?.say(u.id,'hurt',.7);
            }
          }
          if (!reduced) floatResult(numbers,node,e,cue?.intercept);
        };
        if (e.type === 'healed') {
          const caster = piece(e.unit);
          const healer = e.source === 'staff' && battle.raw().units.find(unit => unit.uid === e.unit);
          const afterHeal = !dialoguePending && voices && healer && Math.random() < .32;
          if (healer && !afterHeal) voices?.say(healer.id,'heal');
          if (!reduced && e.source === 'staff' && caster) {
            focusOn(u);
            if(!tech && node.dataset.condition==='critical')
              releaseWatch=reactions.watch(node,caster,'rescue');
            if (!tech && healer && portraitsFx) {
              portraitsFx.react(healer.uid,'heal');
              portraitsFx.cutIn(gameId(healer.id),caster,node,true);
            }
            const staff = caster.querySelector<HTMLElement>('.map-figure');
            const pose = !tech && caster !== node && caster.dataset.hero === 'elis'
              ? battlePose('elis',feet(caster),feet(node)) : undefined;
            if (pose && staff) {
              stances.set(e.unit, pose);
              faceOpponent(staff, pose);
            }
            await playHeal(world, caster, node, impact, combatSound.play, pose);
          } else impact();
          if (healer && afterHeal) voices.say(healer.id,'relief');
          continue;
        }
        if (source && attacker) {
          // Face the opponent throughout the exchange, including counterattacks.
          // Displayed feet account for preview moves and earlier enemy moves.
          const attacking = attacker.team === 'player';
          await introduce(attacker,source);
          await introduce(u,node);
          if (!tech && attacking && (e.role === 'active' || e.role === 'counter'))
            voices?.say(attacker.id, 'attack', .8);
          const ally = attacking ? attacker : u;
          const hero = attacking ? source : node;
          const beast = attacking ? node : source;
          const block = !reduced && guarded && !attacking && u.id==='fiona'
            ? interceptPoint(feet(node),feet(guarded),feet(source)) : undefined;
          const facingFrom = block ?? feet(hero);
          beast.classList.toggle('watch-right',facingFrom.x>feet(beast).x);
          const figure = hero.querySelector<HTMLElement>('.map-figure');
          if (figure) {
            const pose = battlePose(gameId(ally.id), facingFrom, feet(attacking ? node : source));
            const moves = motionPlan?.get(e);
            // Use the existing lock-on time to load the exact defensive angle.
            if (!reduced && !tech) {
              void prepareExchange(pose.id, pose.direction, moves?.attack);
              void prepareExchange(pose.id, pose.direction, moves?.connect);
              if (block) void prepareExchange(pose.id, pose.direction, ['cover','recover']);
              if (!attacking && pose.id === 'elis' && !e.defeated)
                void prepareExchange(pose.id, pose.direction, [e.hit ? 'recover' : 'slip']);
            }
            stances.set(ally.uid, pose);
            faceOpponent(figure, pose);
          }
          if (reduced) {
            impact();
          } else {
            const point=feet(node), k=scale();
            const x=point.x*k+pan.x, y=point.y*k+pan.y;
            // Keep the same shot through counters. Player actions retain their original framing.
            if(enemyPhase){
              if(e.role==='active')frame([point,...(guarded?[feet(guarded)]:[]),feet(source)],enemyDuration(275));
            } else if (x<65 || x>board.clientWidth-65 || y<130 || y>495)
              camera({x:pan.x+clamp(x,180,board.clientWidth-180)-x,y:pan.y+clamp(y,225,400)-y});
            if (!tech && attacking && portraitsFx) {
              portraitsFx.react(attacker.uid,'attack');
              if (e.role === 'active' && !cutShown) {
                portraitsFx.cutIn(gameId(attacker.id),source,node);
                cutShown = true;
              }
            }
            if (ginka && (attacker.id === 'mina' || attacker.id === 'lilia')) {
              const arrow = attacker.id === 'mina';
              await playStrike(world, source, node, attacker, e, impact,
                arrow ? 'ginka-arrow' : 'ginka-blade', combatSound.play);
            } else if (meteor && meteor.actor === e.attacker) {
              const sound = meteor.impact;
              await playStrike(world,source,node,attacker,e,() => {
                impact();
                void sound?.play().catch(() => {});
              }, 'meteor');
              meteor = undefined;
            } else {
              const critical = (e.hit && e.crit && !e.shield) || (u.boss && e.defeated);
              try {
                if(!tech && attacker.team==='enemy' && e.role==='active'){
                  if(guarded)cue=guardCue(world,el('notice'),node,guarded,source,line,block);
                  else if(u.team==='player' && (attacker.boss || node.dataset.condition==='critical' || node.dataset.condition==='hurt'))
                    releaseWatch=reactions.watch(node,source,'threat');
                  await lockOn(source,guarded||node);
                }
                if (critical) bgm.setDucking(.27);
                await playStrike(world, source, node, attacker, e, () => {
                  if (critical) bgm.setDucking(1);
                  impact();
                }, undefined, combatSound.play, !tech,dodgedBy===e.attacker,cue?.intercept,motionPlan?.get(e),tech ? 1 : speed);
              } finally {
                cue?.finish();
                if (critical) bgm.setDucking(1);
              }
            }
          }
        } else impact();
        dodgedBy=e.hit?undefined:e.target;
        if (e.defeated) {
          if(!reduced && u.team==='enemy'){
            if(!tech&&source)reactions.nearby(source,'cheer');
            answerPack(world,node,false);
            if(u.boss||u.id==='armor')stir(world,feet(node),'gust');
          }
          if (u.boss && !reduced && !tech) {
            bgm.setDucking(.22);
            try {
              combatSound.play('fade',.7,.72);
              const stagger=node.querySelector('img') ?? node;
              await stagger.animate([{filter:'brightness(1.7)'},{translate:'8px -2px',offset:.38},
                {translate:'-4px 3px',offset:.7},{translate:'0 0'}],{duration:370}).finished;
            } finally {bgm.setDucking(1);}
          }
          // 頭目は討伐ではなく撃退: 群れを率いて、森(盤面の東の外)へ退いていく
          if(two?.storyVersion && u.team==='enemy'){
            el('notice').textContent=names(u)+'は森へ退いた。';
            if(!reduced)await node.animate([{opacity:1},{opacity:0,translate:'85px -32px'}],{duration:420}).finished;
          } else if (stage === 7 && u.id === 'greta') {
            el('notice').textContent = '夕星の雪梟は岩棚を離れ、夕空へ飛び去った。';
            if (!reduced) await node.animate([
              {opacity:1,translate:'0 0'}, {opacity:.9,translate:'42px -92px',offset:.5},
              {opacity:0,translate:'158px -235px'},
            ],{duration:900,easing:'ease-in'}).finished;
          } else if (stage === 5 && u.id === 'helga') {
            el('notice').textContent = '魔狼は石門を抜け、森の奥へ退いた。';
            if(!reduced) bgm.setDucking(.02,.18);
            if (!reduced) await node.animate([
              {opacity:1, translate:'0 0'},
              {opacity:.95, translate:'-56px -40px', offset:.55},
              {opacity:0, translate:'-152px -108px'},
            ], {duration:720, easing:'ease-in'}).finished;
            syncGate(false,reduced?0:1900);
            bgm.setDucking(1,.38);
          } else if (stage === 0 && u.boss) {
            el('notice').textContent = names(u) + 'は、群れを率いて森へ退いていった。';
            if (!reduced) await node.animate(
              [{ opacity: 1, translate: '0 0' }, { opacity: 0, translate: (6 * CELL_X) + 'px ' + (-6 * CELL_Y) + 'px' }],
              { duration: 900, easing: 'ease-in' },
            ).finished;
          } else if (!isWagon(u)) {
            const ally = u.team === 'player';
            if (ally) {
              const card = hud.querySelector<HTMLButtonElement>('#cards [data-uid="' + CSS.escape(u.uid) + '"]');
              if (card) markDown(card);
              el('notice').textContent = names(u) + '　戦闘不能';
              const caller=cryFor(battle.raw().units,u);
              const friend=caller && battle.raw().units.find(unit=>unit.id===caller[0] && unit.team==='player');
              if(friend)reactions.respond(piece(friend.uid),node,'loss');
              if(!reacted && !tech && !dialoguePending) {
                reacted=await lament(u);
              }
            }
            if (!reduced) {
              if (!ally) combatSound.defeat(u.id);
              await playDefeat(world, node, ally ? gameId(u.id) : undefined);
            }
          }
          node.hidden = true;
          world.querySelectorAll(`.bulwark-aura[data-guard="${CSS.escape(e.target)}"]`).forEach(aura => aura.remove());
          if (voices && !tech && !dialoguePending && u.team === 'enemy' && !battle.raw().result) {
            const winner = battle.raw().units.find(unit => unit.uid === e.attacker);
            if (winner?.team === 'player') voices.say(winner.id,'finish',.55);
          }
        }
      }
    }
    if (sanctuary) await sanctuary;
    if (exchangeEnd) await exchangeEnd;
    reactions.clear();
    return arrivalMessage;
  }
  async function showGrowth(unit: Unit, level: number, gains: number[]) {
    portraitsFx?.clear();
    const id = gameId(unit.id);
    const p = at(unit), after = campaignEngine.core.statsAt(unit.id, level);
    await playLevelUp(root, {
      name: names(unit),
      portrait: detailPortraits[id] ?? portraits[id],
      from: level - 1, to: level,
      at: {x: p.x * scale() + pan.x, y: p.y * scale() + pan.y + board.offsetTop},
      stats: after.map((value, i) => ({
        label: campaignEngine.data.STAT_NAMES[i],
        before: value - gains[i],
        after: value,
      })),
    }, { volume: muted ? 0 : undefined });
  }

  function syncGate(active:boolean,duration=0,announce=true) {
    if(!gate)return;
    const dark=active || !!map?.moonlit;
    gateLighting(root,dark,dark?moonlitValley:valleyScenery,duration);
    bgm.setBoss(active);
    if(!announce)return;
    gateObjective(active);
  }
  function gateObjective(active:boolean) {
    if(!gate)return;
    if(active)introduced.add(gate.uid);
    else introduced.delete(gate.uid);
    const revealed = active || battle.raw().bossDefeated;
    el('objective').textContent='勝利　'+(revealed?'魔狼を撃破すると勝利します。':scene.objectiveDetail);
    el('conditions').querySelector('span')!.textContent=revealed?'魔狼を撃破':scene.objective;
  }

  async function revealWolf(encounter:ReturnType<typeof gateAmbush>) {
    const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
    const home={...pan}, point=at(encounter), s=battle.raw();
    const skip=textElement('button','演出をスキップ');
    skip.className='gate-skip';
    let skipped=false, appeared=false, fire:ReturnType<typeof gateFire>|undefined;
    function interrupt(){
      skipped=true;
      stopExchange();
    }
    function escape(event:KeyboardEvent){if(event.key==='Escape')interrupt();}
    skip.onclick=interrupt;
    addEventListener('keydown',escape);
    root.append(skip);
    board.inert=hud.inert=true;
    showMenu();
    air.hush(true);
    bgm.setDucking(0,.32);
    root.classList.add('gate-still');
    function showWolf(){
      if(appeared)return;
      appeared=true;
      const wolf=encounter.reveal(s);
      if(!reduced)prepareStrikes([wolf]);
      gateObjective(true);
      render();
      if(!skipped && !reduced) {
        const body=world.querySelector<HTMLElement>('[data-unit="'+wolf.uid+'"]');
        body?.animate([{opacity:.2,filter:'brightness(2.1) drop-shadow(0 0 20px #d499ff)'},{opacity:1,filter:'none'}],
          {duration:460,easing:'ease-out'});
      }
    }
    try{
      await beginExchange(warning.filter(([id])=>s.units.some(u=>u.id===id && u.alive)));
      if(!skipped) {
        // Leave room for the moon above the right-hand ridge.
        if(!reduced)glide({x:centerX*.76-point.x*scale(),y:Math.max(306,chiefY()-62)-point.y*scale()},1800);
        combatSound.play('wolf',.68,.72);
        syncGate(true,reduced?0:3900,false);
        bgm.setDucking(1);
        if(!reduced)fire=gateFire(numbers,point);
        const start=performance.now();
        let time=0;
        while(!skipped && time<impact+1) {
          await new Promise(requestAnimationFrame);
          if(skipped)break;
          const music=bgm.snapshot(), elapsed=(performance.now()-start)/1000;
          // Fall back to elapsed time when audio is unavailable or suspended.
          const playing=music.track==='boss' && music.state==='running' && elapsed<impact+2;
          time=Math.max(time,playing ? music.position : elapsed);
          fire?.paint(time);
          if(time>=impact && !appeared) {
            showWolf();
            combatSound.play('wolf',.83,.95);
          }
        }
      }
      if(!skipped){
        bgm.setDucking(.46);
        await beginExchange([brace]);
      }
    } finally {
      root.classList.remove('gate-still');
      fire?.remove();
      skip.remove();
      removeEventListener('keydown',escape);
      if(!appeared || skipped)syncGate(true);
      showWolf();
      air.hush(false);
      bgm.setDucking(1);
      if(!reduced && !skipped)glide(home,640);
      else if(skipped){takeCamera();camera(home);}
      board.inert=hud.inert=false;
    }
  }

  async function act(cmd: Command) {
    if (busy) return;
    voices?.interruptAside();
    world.querySelectorAll('.turned-ally').forEach(n=>n.remove());
    const previewed = positioned ? actor?.uid : undefined;
    const approach = positioned && actor ? arrivalPose(gameId(actor.id)) : undefined;
    // apply が敵フェーズまで進める場合がある。仮移動と失敗したコマンドは記録しない。
    const start = history.at(-1)?.turn === battle.raw().turn ? undefined : checkpoint();
    // apply resolves the whole turn. Keep pre-action health for its visual replay.
    const health=new Map(battle.raw().units.map(u=>[u.uid,{hp:u.hp,maxhp:u.maxhp}]));
    const erisHp=battle.raw().units.find(u=>u.id==='eris')?.hp;
    const result = battle.apply(cmd);
    if (!result.ok) return;
    if(previewed && path.length>1)presence.trail(path,previewed);
    // Cancel/rewind must keep the original stance. A later strike can turn it again.
    if (previewed && approach) stances.set(previewed, approach);
    clearForecast(world);
    hideTerrain();
    formation.reset();
    cancelIdle();
    root.querySelector('.war-record')?.remove();
    stopExchange();
    if (start) history.push(start);
    while (history.length && history[0].turn < battle.raw().turn - 1) history.shift();
    rewind.disabled = true;
    clearPreview();
    busy = true;
    positioned = false;
    path = [];
    actor = inspected = target = destination = undefined;
    const units = battle.raw().units,
      find = (id: string) => units.find((u) => u.uid === id)!;
    const healed = result.events.some(
      (e) => e.type === 'healed' && (e.source === 'staff' || e.source === 'art'),
    );
    const treatment = two && healed && !two.ch2_battle_healed;
    if (two && !two.storyVersion && healed) two.ch2_battle_healed = true;
    const lines=!artReview && two?.storyVersion ? battleCues(two,result.events,find('lilia')?.maxhp??0) : [];
    const talk = stage === 0 && !artReview ? recordBattleEvents(campaignEngine, battle.raw(), result.events, seen, flags) : [];
    save();
    el('unit-context').hidden = true;
    footer.inert = true;
    // Only the approach was previewed. A later leap by the acting knight must still play.
    const hasLoss=result.events.some(e=>e.type==='strike'&&e.defeated&&find(e.target)?.team==='player');
    const moonrise=cmd.type!=='endPhase' && gate?.approached(battle.raw());
    const free=!moonrise && !hasLoss && !talk.length && !lines.length && !talkBox.childElementCount;
    const candidate=free?sceneFor(result.events,units,stage===2?battle.raw().stage.turns:undefined,erisHp,playedScenes):undefined;
    const drama=candidate==='bridge' || (cmd.type!=='art' &&
      (candidate==='allClear'?battle.raw().result==='win':!battle.raw().result))?candidate:undefined;
    if(drama)playedScenes.add(drama);
    const chatter=drama ? (drama==='surrounded'||drama==='shelter'?script(drama):undefined)
      : exchanges.choose(result.events,units,battle.raw().turn,
        free && !battle.raw().result && cmd.type!=='art',artReview && demo==='rescue'?1:undefined);
    const guardEvent=drama==='shelter' ? shelterEvent(result.events,units,erisHp)
      : chatter?.[0]?.[0]==='fiona' ? result.events.find(e=>e.type==='intercepted' &&
        find(e.by)?.id==='fiona' && find(e.target)?.id===chatter[1]?.[0]) : undefined;
    const guardTalk=guardEvent && chatter ? {event:guardEvent,lines:chatter} : undefined;
    const cast = result.events.findIndex(e => e.type === 'artUsed');
    let arrival:string|undefined;
    if(previewed){
      const step=result.events.find(e=>e.type==='moved' && e.unit===previewed);
      if(step?.type==='moved')atmosphere.move(step.unit,step.to);
    }
    replaying=true;
    if(cmd.type==='art') air.hush(true);
    try {
      arrival = await showActions(result.events.filter((e, i) =>
        e.type !== 'moved' || e.unit !== previewed || (cast >= 0 && i > cast)),
        {tech:cmd.type === 'art' ? cmd.tech : undefined, dialoguePending:!!chatter||!!drama||!!moonrise,
          bridgeCall:drama==='bridge', guardTalk, health});
    } finally {
      takeCamera();
      replaying=false;
      if(cmd.type==='art') air.hush(false);
    }
    render();
    if(moonrise && gate) await revealWolf(gate);
    // Only new-turn notices belong after handoff. Reinforcements can arrive before the banner.
    const handoff=result.events.findIndex(e=>e.type==='phaseStarted' && e.side==='ally');
    const log = result.events.flatMap((e,i) => {
      if (i<handoff && e.type!=='unitArrived') return [];
      if (e.type === 'artUsed') return [names(find(e.unit)) + (e.partner ? ' ＆ ' + names(find(e.partner)) : '') + '　' + e.name];
      if (e.type === 'techNote') return [names(find(e.unit)) + '：' + e.text];
      if (e.type === 'intercepted') return [names(find(e.by)) + 'が' + names(find(e.target)) + 'をかばった'];
      if (e.type === 'healed' && e.source === 'art') return [names(find(e.target)) + ' HP +' + e.amount];
      if (e.type === 'strike') return [strikeLog(e,find(e.attacker),find(e.target))];
      if (e.type === 'expGained')
        return [names(find(e.unit)) + ' EXP +' + e.amount];
      if (e.type === 'unitArrived' && e.side === 'ally') return [names(find(e.unit)) + 'が合流した！'];
      if (e.type === 'itemUsed' && e.item === 'supply') return [names(find(e.unit)) + ' 補給を受けた HP +' + e.amount];
      return [];
    });
    for (const e of result.events) {
      if (e.type !== 'strike' || !e.defeated) continue;
      const fallen = find(e.target);
      if (isWagon(fallen)) log.push('荷馬車が壊された。補給は受けられません');
      else if (stage === 0 && fallen.boss) log.push(names(fallen) + 'は、群れを率いて森へ退いた');
    }
    if (arrival) log.unshift(arrival);
    if (moonrise) log.push('魔狼が石門に現れた。次の敵フェイズは攻撃してこない');
    if (log.length && !battle.raw().result)
      el('notice').textContent = log.join(' ／ ');
    if (battle.canto() && !battle.raw().result)
      el('notice').textContent += '\n再移動：光っているマスを選ぶか、「その場で終える」を押してください。';
    if (battle.raw().result) {
      const last=result.events.filter(e=>e.type==='strike' && e.defeated).at(-1);
      await curtain(battle.raw().result==='win',last?.type==='strike'?last.attacker:undefined,drama==='allClear');
    } else if (chatter && !guardTalk && !hasLoss) beginExchange(chatter);
    say(talk);
    narrate(lines);
    busy = false;
    rewind.disabled = !history.length;
    footer.inert = false;
    if (!two?.storyVersion && !artReview && treatment && !battle.raw().result && parent !== window)
      parent.postMessage('ep02:treatment', location.origin);
  }
  function report(snapshot=battle.raw()){
    warRecord(root,snapshot,(demo==='report'&&artReview?'見本　／　':'')+'第'+(stage+1)+'話　'+title,names,
      (u,mood)=>faceUrl(gameId(u.id),mood));
  }
  async function lament(fallen:Unit) {
    const line=cryFor(battle.raw().units,fallen);
    if(!line||talkBox.childElementCount)return false;
    const speaker=battle.raw().units.find(u=>u.alive&&u.id===line[0])!;
    const card=root.querySelector<HTMLElement>('#cards [data-uid="'+CSS.escape(speaker.uid)+'"]');
    card?.classList.add('calling');
    bgm.setDucking(.31);
    air.hush(true);
    beginExchange([line]);
    try{
      await new Promise<void>(resolve=>{
        const timer=window.setTimeout(done,line[1].duration*1000+90);
        function done(){clearTimeout(timer);root.removeEventListener('pointerdown',done);resolve();}
        root.addEventListener('pointerdown',done,{once:true});
      });
    }finally{
      card?.classList.remove('calling');
      stopExchange();
      air.hush(false);
      bgm.setDucking(1);
    }
    return true;
  }
  async function curtain(won:boolean, finisher?:string, allClear=false, snapshot=battle.raw()) {
    stopExchange();
    atmosphere.finish(won);
    const units=snapshot.units;
    const casualties=units.filter(u=>u.team==='player'&&!u.alive).length;
    const pair=allClear && !talkBox.childElementCount ? script('allClear'):undefined;
    const phrase=pair?.[0] ?? (won && !talkBox.childElementCount ? victoryPhrase(units,finisher) : undefined);
    const speaker=phrase && units.find(u=>u.id===phrase[0]);
    portraitsFx?.clear();
    voices?.stop();
    bgm.setDucking(.35);
    try {
      const living=new Set(units.filter(u=>u.team==='player'&&u.alive).map(u=>u.uid));
      await ending(root,world,won,displayTurn(snapshot),casualties,living,phrase,speaker?names(speaker):'',
        ()=>{if (phrase) voices?.speak(phrase[1]);},combatSound.play,
        pair?{speaker:names(units.find(u=>u.id===pair[1][0])!),cue:pair[1][1],play:()=>voices?.speak(pair[1][1])}:undefined);
      if(won && (snapshot.result==='win'||demo==='report'))report(snapshot);
    } finally {
      voices?.stop();
      bgm.setDucking(1);
    }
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
  function clearPresentation() {
    atmosphere.reset();
    root.querySelector('.war-record')?.remove();
    formation.reset();
    stopExchange();
    exchanges=new Exchanges();
    relief=undefined;
    bgm.setDucking(1);
    portraitsFx?.clear();
    voices?.stop();
    numbers.replaceChildren();
    stances.clear();
    presence.reset();
    moments.clear();
    actor = inspected = target = destination = selectedTile = undefined;
    positioned = false;
    path = [];
    generation++;
    talkBox.querySelector('audio')?.pause();
    talkBox.replaceChildren();
    talking = Promise.resolve();
    bgm.setPhase('ally');
  }
  function retry() {
    clearPresentation();
    playedScenes.clear();
    introduced.clear();
    history.length = 0;
    resumedTurn = undefined;
    battle = startBattle();
    if(gate) {
      gate=gateAmbush(campaignEngine,battle.raw());
      syncGate(false);
    }
    if (two) {
      two.ch2_battle_healed=false;
      two.belowHalf=false;
      two.battleEvents=[];
    }
    save();
    startCamera();
    danger = false;
    el('notice').textContent = scene.notice;
    render();
    openingBreeze();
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
  let replyTimer=0;
  let finishExchange:(()=>void)|undefined;
  let rehearsing=false;
  function stopExchange(){
    clearTimeout(replyTimer);
    const cue=talkBox.querySelector('.field-exchange');
    if (cue) {cue.remove(); voices?.stop();}
    finishExchange?.();
    finishExchange=undefined;
  }
  const lineDelay=(duration:number)=>Math.max(1450,duration*1000+180);
  function beginExchange(phrases:Phrase[]) {
    stopExchange();
    return new Promise<void>(resolve=>{
      finishExchange=resolve;
      nextPhrase(phrases);
    });
  }
  function nextPhrase(phrases:Phrase[]) {
    const [line,...rest]=phrases;
    if (!line || talkBox.childElementCount) return stopExchange();
    const [id,cue]=line;
    const speaker=battle.raw().units.find(u=>u.id===id && u.alive);
    if (!speaker) return stopExchange();
    const bubble=document.createElement('div');
    bubble.className='battle-bubble field-exchange';
    const face=new Image();
    bubble.dataset.speaker=id;
    face.src=faceUrl(gameId(id),cue.mood??'normal');
    if(cue.drama)bubble.classList.add('drama');
    if(cue.drama && rehearsing){
      inspected=speaker;
      render();
      showFace(el('details'),cue.mood!);
    }
    face.alt='';
    const copy=document.createElement('div');
    copy.append(textElement('b',names(speaker)),textElement('p',cue.text));
    bubble.append(face,copy);
    talkBox.append(bubble);
    if(voices)living.listen(gameId(id));
    voices?.speak(cue);
    replyTimer=window.setTimeout(()=>{
      if(!rest.length)return stopExchange();
      bubble.remove();
      nextPhrase(rest);
    },lineDelay(cue.duration));
  }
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
      voices?.stop();
      portraitsFx?.clear();
      stopExchange();
      talkBox.replaceChildren(bubble);
      const audio = line.voice && !muted ? new Audio(two?.storyVersion?line.voice:audioUrl(line.voice)) : undefined;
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
    const token = generation;
    for (const line of triggers.flatMap(battleLines)) talking = talking.then(() => token === generation ? showLine(line) : undefined);
  }
  /** 戦闘開始時の会話(一戦闘につき一度) */
  function opening() {
    const line = scene.opening;
    if (line && !battle.raw().result) {
      talking = talking.then(() => showLine(line));
      return;
    }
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
  // Rehearsal links are restricted to unsaved field previews.
  if(artReview && gate && demo==='moonwolf'){
    // Stage the approach just after the two centre sentries have fallen.
    const s=battle.raw(), lilia=campaignEngine.core.lord(s);
    s.units=s.units.filter(u=>u.id!=='armor' || u.team!=='enemy');
    render();
    const start=textElement('button','石門へ進む　／　演出を再生');
    start.className='phase-demo-start';
    busy=board.inert=footer.inert=true;
    root.append(start);
    await new Promise<void>(resolve=>start.onclick=()=>resolve());
    start.remove();
    busy=board.inert=footer.inert=false;
    openingBreeze();
    select(lilia,false);
    const to={x:8,y:6};
    await clickCell(to);
    if(positioned)await act({type:'wait',unit:lilia.uid,to});
    return;
  }
  if (artReview && stage === 4 && demo === 'exchange') {
    const { exchangeReview } = await import('./exchangeReview');
    const { stage: stageTake, controls } = exchangeReview(battle.raw().units, params);
    busy = board.inert = footer.inert = true;
    changeZoom(1.65);
    const preview = (i: number) => {
      const { actor, foe, events, label } = stageTake(i);
      stances.set(actor.uid, battlePose(gameId(actor.id), at(actor), at(foe)));
      render();
      const a = at(actor), b = at(events[0].type === 'intercepted' ? actor : foe);
      camera({x:centerX-(a.x+b.x)*scale()/2, y:343-(a.y+b.y)*scale()/2});
      el('notice').textContent = names(actor) + '　／　' + label;
      return events;
    };
    preview(0);
    const start = textElement('button','戦闘モーション3種を再生');
    start.className = 'phase-demo-start';
    start.style.top = '62%';
    root.append(controls, start);
    controls.onchange = () => preview(0);
    start.onclick = async () => {
      start.hidden = controls.hidden = true;
      try {
        for (let i = 0; i < 3; i++) {
          const events = preview(i);
          cancelIdle();
          await showActions(events, {dialoguePending:true});
          await new Promise(resolve => setTimeout(resolve, 450));
        }
      } finally {
        start.textContent = 'もう一度再生';
        start.hidden = controls.hidden = false;
      }
    };
    return;
  }

  if(artReview && stage===1 && demo==='beasts'){
    const pause=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms));
    // Isolated choreography: replay presentation events, never issue a battle command.
    const enemies=battle.raw().units.filter(u=>u.team==='enemy');
    const [front,wing]=enemies.filter(u=>u.id==='merc');
    const leader=enemies.find(u=>u.boss)!;
    const injured=enemies.find(u=>u.id==='bandit')!;
    const hawk=enemies.find(u=>u.id==='archer')!;
    const lilia=party.find(u=>u.id==='lilia')!;
    for(const u of enemies)u.alive=[front,wing,leader,injured,hawk].includes(u);
    Object.assign(lilia,{x:7,y:4});
    Object.assign(front,{x:8,y:4,hp:7});
    Object.assign(wing,{x:8,y:6});
    Object.assign(leader,{x:9,y:5});
    Object.assign(injured,{x:6,y:4,hp:1});
    Object.assign(hawk,{x:7,y:2});
    changeZoom(1.35);
    const center=at({x:7.5,y:4.5});
    camera({x:centerX-center.x*scale(),y:413-center.y*scale()});
    render();
    const start=textElement('button','迅狼の群れと飛鷹　／　演出を再生');
    start.className='phase-demo-start';
    busy=board.inert=footer.inert=true;
    root.append(start);
    await new Promise<void>(resolve=>start.onclick=()=>resolve());
    start.remove();
    el('notice').textContent='迅狼はリリアを警戒し、傷を負った荒狼は息を荒げている。';
    await pause(2150);
    cancelIdle();
    el('notice').textContent='銀爪の迅狼の遠吠えに、群れが顔を上げる。';
    await entrance(root,world,world.querySelector<HTMLElement>('.piece.boss')!,leader,names(leader),combatSound.play);
    el('notice').textContent='リリアの一撃に、もう一頭がたじろいだ。';
    await showActions([{type:'strike',attacker:lilia.uid,target:front.uid,role:'active',skill:null,
      hit:true,crit:false,shield:false,damage:7,targetHp:0,defeated:true}],{dialoguePending:true});
    await pause(420);
    el('notice').textContent='飛鷹が翼を畳み、急降下する。';
    await showActions([{type:'strike',attacker:hawk.uid,target:lilia.uid,role:'active',skill:null,
      hit:true,crit:false,shield:false,damage:2,targetHp:lilia.hp-2,defeated:false}],{dialoguePending:true});
    await pause(800);
    start.textContent='もう一度再生';
    start.onclick=()=>location.reload();
    root.append(start);
    return;
  }

  if(artReview && stage===4 && demo==='pack'){
    const lilia=party.find(u=>u.id==='lilia')!;
    select(lilia,false);
    changeZoom(1.25);
    const middle=at({x:3.7,y:4.2});
    camera({x:centerX-middle.x*scale(),y:329-middle.y*scale()});
    el('notice').textContent='リリアをフィオナの右上へ2マス進めて、黒狼たちの反応を確認できます。';
    return;
  }

  if (artReview && stage === 4 && demo === 'wounds') {
    // Unsaved rehearsal. Keep the normal board and commands available.
    const ratio = params.get('hp') === 'half' ? .5 : params.get('hp') === 'full' ? 1 : .25;
    // Leave four tiles to the nearest wolf so lookouts don't override the facing.
    for (const scout of battle.raw().units) {
      if (scout.team === 'enemy' && ((scout.x === 5 && scout.y === 3) || (scout.x === 6 && scout.y === 5))) scout.x++;
    }
    party.forEach((unit,i) => {
      const row = Math.floor(i/3);
      Object.assign(unit,{x:1+i%3-row, y:3+i%3+2*row, hp:Math.max(1,Math.floor(unit.maxhp*ratio))});
      const direction = params.get('face') ?? 'front-right';
      stances.set(unit.uid,battlePose(gameId(unit.id),{x:0,y:0},
        {x:direction.endsWith('left')?-1:1,y:direction.startsWith('back')?-1:1}));
    });
    render();
    changeZoom(1.65);
    const center = at({x:1.5,y:5});
    camera({x:centerX-center.x*scale(),y:356-center.y*scale()});
    return;
  }

  if (artReview && stage === 4 && demo === 'recovery') {
    // Unsaved preview only. Stage the pair, then use the normal command,
    // hit roll, counter and defeat handling.
    const unit = party.find(u => gameId(u.id) === params.get('hero')) ?? party[0];
    const heal = unit.id === 'eris';
    const recipient = heal ? party.find(u => u.id === 'lilia')
      : battle.raw().units.find(u => u.team === 'enemy' && !u.boss);
    if (recipient) {
      const mage = unit.id === 'serena';
      Object.assign(unit, { x: 4, y: mage ? 5 : 4 });
      Object.assign(recipient, { x: mage ? 2 : 4, y: unit.id === 'mina' ? 6 : 5 });
      if (heal) recipient.hp = Math.max(1, recipient.maxhp - 14);
      else if (params.has('finish')) recipient.hp = 1;
      select(unit, false);
      changeZoom(1.65);
      const a = at(unit), b = at(recipient);
      camera({x:centerX-(a.x+b.x)*scale()/2, y:343-(a.y+b.y)*scale()/2});
      await clickCell(recipient);
      return;
    }
  }

  if(artReview && stage===4 && demo==='selection'){
    // Keep the original formation and inputs. Only frame the party more closely.
    const center=at(party.find(u=>u.id==='lilia')!);
    changeZoom(1.55);
    camera({x:centerX-center.x*scale(),y:309-center.y*scale()});
    return;
  }

  async function rehearseMove(label:string, destination:Pos){
    const start=textElement('button',label);
    start.className='phase-demo-start';
    busy=board.inert=footer.inert=true;
    root.append(start);
    await new Promise<void>(resolve=>start.onclick=()=>resolve());
    start.remove();
    busy=board.inert=footer.inert=false;
    await clickCell(destination);
  }

  if (artReview && demo === 'footsteps' && stage >= 2) {
    // Unsaved sound checks follow real paths and use the normal move command.
    const hero = params.get('hero');
    const id = stage === 2 ? 'lilia' : stage === 3 ? (hero === 'mina' ? 'mina' : 'fiona')
      : hero === 'mina' || hero === 'rosa' || hero === 'serena' ? hero : 'elis';
    const unit = party.find(u => gameId(u.id) === id)!;
    let to: Pos;
    if (stage === 2) to = {x:3,y:2};
    else if (stage === 3) {
      const y = id === 'mina' ? 2 : 7;
      Object.assign(unit,{x:5,y});
      to = {x:y === 2 ? 7 : 8,y};
    } else if (id === 'serena') {
      // Clear the southern spring only for this rehearsal.
      const sentry = battle.raw().units.find(u => u.team === 'enemy' && u.x === 6 && u.y === 9);
      if (sentry) sentry.x = 4;
      Object.assign(unit,{x:9,y:9});
      to = {x:6,y:9};
    } else to = {x:4,y:unit.y};
    select(unit,false);
    changeZoom(1.35);
    const a = at(unit), b = at(to);
    camera({x:centerX-(a.x+b.x)*scale()/2,y:334-(a.y+b.y)*scale()/2});
    await rehearseMove(names(unit)+'の足音と装備音　／　再生',to);
    return;
  }

  if(artReview && stage===4 && demo==='passage'){
    const eris=party.find(u=>gameId(u.id)==='elis')!;
    select(eris,false);
    changeZoom(1.35);
    const p=at({x:2,y:4});
    camera({x:centerX-p.x*scale(),y:351-p.y*scale()});
    await rehearseMove('エリスの通り道　／　再生',{x:4,y:4});
    return;
  }

  if(artReview && stage===4 && demo==='duet'){
    // Same approach for each recorded duo. Only the rehearsal forces the voice.
    const lead=params.get('lead');
    const [first,second]=lead==='fiona'?['fiona','elis']:lead==='rosa'?['rosa','serena']:['mina','lilia'];
    const caller=party.find(u=>gameId(u.id)===first)!;
    const listener=party.find(u=>gameId(u.id)===second)!;
    const [mover,waiting]=params.has('reverse')?[listener,caller]:[caller,listener];
    Object.assign(mover,{x:4,y:4});
    Object.assign(waiting,{x:7,y:4});
    for(const u of battle.raw().units)if(u.team==='enemy'){
      // 紅蓮椿 needs a target in Rosa's own sword range.
      if(u.x===5 && u.y===3)Object.assign(u,first==='rosa'?{x:waiting===caller?7:6,y:5}:{x:8,y:6});
      else if(!u.boss)Object.assign(u,{alive:false,hp:0});
    }
    changeZoom(1.35);
    select(mover,false);
    const p=at({x:6,y:4});
    camera({x:centerX-p.x*scale(),y:397-p.y*scale()});
    await rehearseMove(names(caller)+' と '+names(listener)+'　／　掛け合いを再生',{x:6,y:4});
    return;
  }

  if(artReview && stage===4 && demo==='chief'){
    // Preview a real enemy phase with the boss in reach of Lilia.
    const s=battle.raw();
    const boss=s.units.find(u=>u.boss)!;
    const lilia=party.find(u=>u.id==='lilia')!;
    Object.assign(boss,{x:7,y:4});
    Object.assign(lilia,{x:6,y:4});
    for(const u of s.units)if(u.team==='enemy'&&u!==boss){
      if(u.id==='armor'&&u.y===6)Object.assign(u,{x:8,y:6,mov:0});
      else Object.assign(u,{alive:false,hp:0});
    }
    changeZoom(1.18);
    const p=at(boss);
    camera({x:centerX-p.x*scale(),y:chiefY()-p.y*scale()});
    render();
    const start=textElement('button','白傷の大熊　／　敵フェーズから再生');
    start.className='phase-demo-start';
    busy=board.inert=footer.inert=true;
    root.append(start);
    await new Promise<void>(resolve=>start.onclick=()=>resolve());
    start.remove();
    busy=board.inert=footer.inert=false;
    await act({type:'endPhase'});
    return;
  }

  if(artReview && stage===4 && demo==='victory'){
    // Stage only the final position; use the ordinary combat and victory flow.
    const s=battle.raw();
    const positions:Record<string,[number,number]>={
      fiona:[4,2],elis:[3,4],lilia:[5,4],mina:[4,6],rosa:[7,5],serena:[6,7],
    };
    for(const u of party){
      const [x,y]=positions[gameId(u.id)];
      Object.assign(u,{x,y,exp:0});
      if(params.get('wounded')==='1'&&u.id==='rosa')Object.assign(u,{alive:false,hp:0});
    }
    const boss=s.units.find(u=>u.boss)!;
    for(const u of s.units)if(u.team==='enemy'&&u!==boss)Object.assign(u,{alive:false,hp:0});
    Object.assign(boss,{x:5,y:3,hp:1});
    const lilia=party.find(u=>u.id==='lilia')!;
    changeZoom(1.36);
    const p=at({x:5,y:4.5});
    camera({x:centerX-p.x*scale(),y:315-p.y*scale()});
    render();
    const start=textElement('button','最後の一撃から再生');
    start.className='phase-demo-start';
    busy=board.inert=footer.inert=true;
    root.append(start);
    await new Promise<void>(resolve=>start.onclick=()=>resolve());
    start.remove();
    busy=board.inert=footer.inert=false;
    await act({type:'attack',unit:lilia.uid,to:{x:lilia.x,y:lilia.y},target:boss.uid});
    return;
  }

  if(artReview && stage===4 && demo==='tactics') {
    const mina=party.find(u=>u.id==='mina')!;
    Object.assign(party.find(u=>u.id==='fiona')!,{x:4,y:4,bulwark:true,acted:true});
    Object.assign(mina,{x:2,y:5});
    Object.assign(battle.raw().units.find(u=>u.uid==='soldier#1')!,{x:5,y:2});
    battle.raw().units.find(u=>u.uid==='soldier#2')!.hp=9;
    select(mina,false);
    changeZoom(1);
    const point=at({x:4.5,y:5});
    camera({x:centerX-point.x*scale(),y:365-point.y*scale()});
    el('notice').textContent='ミーナをフィオナの右下へ。護衛と敵の射程を確認して、黒狼 #2 を狙ってみましょう。';
    return;
  }

  if(artReview && stage===4 && demo==='atmosphere'){
    const {atmospherePreview}=await import('./atmospherePreview');
    busy=board.inert=footer.inert=true;
    const home={...pan}, initial=zoom;
    const start=textElement('button','戦場の空気の変化を再生');
    start.className='phase-demo-start';
    try {
      await atmospherePreview(battle.raw(),events=>showActions(events,{dialoguePending:true}),async()=>{
        changeZoom(1.2);
        const p=at({x:4.3,y:4.7});
        camera({x:centerX-p.x*scale(),y:305-p.y*scale()});
        render();
        root.append(start);
        await new Promise<void>(resolve=>start.onclick=()=>resolve());
        start.remove();
        openingBreeze();
        cancelIdle();
      },caption=>el('round').textContent=caption);
    } finally {
      start.remove();
      clearPresentation();
      introduced.clear();
      changeZoom(initial);
      camera(home);
      busy=board.inert=footer.inert=false;
      render();
      el('notice').textContent=scene.notice;
    }
    return;
  }

  if(artReview && stage<6 && demo==='encore'){
    // Isolated rehearsal. Replay movement with the normal field renderer, then
    // restore the untouched starting encounter without applying any commands.
    const s=battle.raw(), originalTurn=s.turn;
    const lilia=party.find(u=>u.id==='lilia')!;
    const enemy=s.units.find(u=>u.id===['bandit','soldier','merc','armor','armor','armor'][stage])
      ?? s.units.find(u=>u.team==='enemy'&&!u.boss)!;
    const paths=[
      [[7,4],[7,3],[7,2],[6,2]],[[5,3],[4,3],[3,3],[3,2]],
      [[9,10],[8,10],[7,10],[6,10],[5,10],[4,10]],
      [[5,2],[6,2],[7,2],[8,2]],[[11,7],[10,7],[9,7],[8,7]],[[8,6],[8,5],[8,4],[8,3]],
    ];
    const route=paths[stage].map(([x,y])=>({x,y}));
    const restore=s.units.map(u=>({u,x:u.x,y:u.y,alive:u.alive,hp:u.hp}));
    const focus=(p:Pos)=>{
      const t=at(p);
      camera({x:centerX-t.x*scale(),y:302-t.y*scale()});
    };
    const pause=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms));
    const moving=stage===3?lilia:enemy;
    Object.assign(moving,route[0]);
    if(stage===4){
      for(const unit of s.units){
        if(unit!==moving && route.some(t=>t.x===unit.x && t.y===unit.y)){
          Object.assign(unit,unit.x===8?{x:13,y:7}:{x:10,y:8});
        }
      }
    }
    if(stage===3){
      walking.preload('lilia');
      Object.assign(enemy,{x:9,y:2});
    }
    if(stage===2)s.turn=s.stage.turns!;
    const anchor=[{x:7,y:1.6},{x:1.9,y:1.5},{x:6.5,y:10},{x:7.7,y:2},{x:9,y:7.4},{x:8,y:5}][stage];
    changeZoom(stage===2?1.12:1.48);
    focus(anchor);
    render();
    const start=textElement('button','箱庭の演出を再生');
    start.className='phase-demo-start';
    board.inert=busy=footer.inert=true;
    root.append(start);
    await new Promise<void>(resolve=>start.onclick=()=>resolve());
    start.remove();
    try{
      await pause(750);
      if(stage===3){
        await walkPath(lilia,route);
        Object.assign(lilia,route.at(-1));
        walking.stop();
        render();
        await pause(240);
        cancelIdle();
        await showActions([{type:'strike',attacker:lilia.uid,target:enemy.uid,role:'active',skill:null,
          hit:true,crit:false,shield:false,damage:5,targetHp:enemy.hp-5,defeated:false}]);
      }else{
        await showActions([{type:'moved',unit:moving.uid,from:route[0],to:route.at(-1)!,path:route,provisional:false}]);
      }
      await pause(2050);
      if(stage===2){
        const fallen=params.get('wounded')==='1'?party.find(u=>u.id==='mina'):undefined;
        if(fallen){fallen.alive=false;fallen.hp=0;}
        Object.assign(lilia,{x:5,y:4});
        Object.assign(party.find(u=>u.id==='mina')!,{x:6,y:4});
        Object.assign(party.find(u=>u.id==='eris')!,{x:4,y:3});
        Object.assign(party.find(u=>u.id==='fiona')!,{x:5,y:3});
        render();
        world.classList.remove('last-watch');
        focus({x:5,y:3.5});
        el('notice').textContent='古橋を守り抜いた！';
        el('round').textContent='戦闘終了　'+s.turn;
        el('remaining').textContent='';
        showFace(el('details'),fallen?'worry':'joy');
        await pause(350);
        await curtain(true,lilia.uid);
      }
    }finally{
      for(const {u,...state} of restore)Object.assign(u,state);
      walking.stop();
      presence.reset();
      moments.clear();
      stances.clear();
      s.turn=originalTurn;
      board.inert=busy=footer.inert=false;
      startCamera();
      render();
      el('notice').textContent=scene.notice;
    }
    return;
  }

  if(artReview && stage===2 && demo==='drama'){
    rehearsing=true;
    for(const key of ['surrounded','shelter','bridge','allClear'] as const){
      for(const [id,cue] of script(key)){
        const img=new Image();
        img.src=faceUrl(gameId(id),cue.mood!);
        void img.decode().catch(()=>{});
      }
    }
    const start=textElement('button','戦場の掛け合いを再生');
    start.className='phase-demo-start';
    board.inert=footer.inert=true;
    root.append(start);
    await new Promise<void>(resolve=>start.onclick=()=>resolve());
    start.remove();
    const pause=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms));
    try {
      await pause(650);
      for(const [key,label] of [
        ['surrounded','リリアが敵に囲まれたとき'],
        ['shelter','フィオナが瀕死のエリスをかばったとき'],
        ['bridge','古橋を守る最後の敵フェイズ'],
        ['allClear','全員で最後の敵を倒したとき'],
      ] as const){
        el('notice').textContent='掛け合い見本　／　'+label;
        const lines=script(key);
        beginExchange(lines);
        await pause(lines.reduce((ms,[,cue])=>ms+lineDelay(cue.duration),0)+380);
      }
    } finally {
      stopExchange();
      rehearsing=false;
      inspected=undefined;
      board.inert=footer.inert=false;
      render();
      el('notice').textContent=scene.notice;
    }
    return;
  }

  if(artReview && stage===2 && demo==='presence'){
    const cast=battle.raw().units;
    const mina=party.find(u=>u.id==='mina')!, lilia=party.find(u=>u.id==='lilia')!;
    const wolves=cast.filter(u=>u.team==='enemy' && u.id==='soldier');
    Object.assign(mina,{x:8,y:5});
    Object.assign(lilia,{x:6,y:4});
    Object.assign(party.find(u=>u.id==='fiona')!,{x:4,y:2});
    Object.assign(party.find(u=>gameId(u.id)==='elis')!,{x:4,y:4});
    Object.assign(wolves[0],{x:11,y:5});
    Object.assign(wolves[1],{x:7,y:4});
    const point=at({x:8,y:4});
    camera({x:centerX-point.x*scale(),y:270-point.y*scale()});
    render();
    const start=textElement('button','古橋の攻防を再生');
    start.className='phase-demo-start';
    board.inert=footer.inert=true;
    root.append(start);
    await new Promise<void>(resolve=>start.onclick=()=>resolve());
    start.remove();
    root.inert=true;
    const pause=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms));
    try {
      await pause(700);
      for(const [i,user] of [mina,lilia].entries()){
        select(user);
        if(user===mina)await clickCell({x:9,y:5});
        await clickCell(wolves[i]);
        await pause(920);
        if(target!==wolves[i])return;
        await clickCell(wolves[i]);
        await pause(950);
      }
      await act({type:'endPhase'});
    } finally {
      board.inert=footer.inert=root.inert=false;
    }
    return;
  }

  if(artReview && stage===2 && (demo==='bonds'||demo==='living')){
    const lilia=party.find(u=>u.id==='lilia')!,mina=party.find(u=>u.id==='mina')!;
    const other=party.find(u=>u!==lilia && u!==mina && u.x===6 && u.y===4);
    if(other)Object.assign(other,{x:mina.x,y:mina.y});
    Object.assign(lilia,{x:8,y:4});
    Object.assign(mina,{x:6,y:4});
    if(demo==='living'){
      lilia.hp=Math.floor(lilia.maxhp/4);
      const shield=party.find(u=>u.id==='fiona');
      if(shield)shield.hp=Math.floor(shield.maxhp/2);
    }
    select(mina,false);
    const point=at({x:8,y:4});
    camera({x:centerX-point.x*scale(),y:322-point.y*scale()});
    el('notice').textContent='ミーナをリリアの隣、古橋の上に移動してください。';
    return;
  }
  if(artReview && (stage===2 || stage===4) && (demo==='report' || demo==='call')){
    const start=document.createElement('button');
    start.className='phase-demo-start';
    start.textContent=demo==='report'?'戦果報告を試す':'仲間の呼びかけを試す';
    busy=footer.inert=true;
    root.append(start);
    await new Promise<void>(resolve=>{start.onclick=()=>resolve();});
    start.remove();
    const s=battle.raw();
    if(demo==='call'){
      const fallen=party.find(u=>u.id===params.get('hero'))??party[0];
      const reactions=new AllyReactions(world,el('cards'));
      const caller=cryFor(s.units,fallen);
      const piece=(id:string)=>world.querySelector<HTMLElement>('.piece.player[data-hero="'+CSS.escape(gameId(id))+'"]');
      if(caller)reactions.respond(piece(caller[0]),piece(fallen.id),'loss');
      try {await lament(fallen);} finally {reactions.clear();}
    }else{
      // Synthetic log only for this isolated, unsaved rehearsal.
      const sample={...s,turn:stage===4?7:s.stage.turns??s.turn,units:s.units.map(u=>({...u})),log:[...s.log]};
      const foes=s.units.filter(u=>u.team==='enemy' && !u.boss);
      const enemy=foes[0].uid;
      let foe=0;
      const id=(key:string)=>party.find(u=>u.id===key)!.uid;
      sample.log.push({type:'cover',unit:id('fiona'),for:id('lilia'),by:enemy,t:2},
        {type:'strike',att:enemy,tgt:id('fiona'),dmg:6,kill:false,hit:true,hp:10,crit:false,shield:true,role:'active',ph:'enemy',t:2},
        {type:'heal',unit:id('eris'),tgt:id('mina'),amt:18,src:'staff',t:3});
      if(stage===4)sample.log.push({type:'tech',t:4,unit:id('mina'),partner:id('lilia'),id:'C01',x:foes[0].x,y:foes[0].y,tgt:enemy});
      if(params.get('wounded')==='1')Object.assign(sample.units.find(u=>u.id==='mina')!,{alive:false,hp:0});
      for(const unit of party) {
        const n=unit.id==='mina'?3:1;
        for(let i=0;i<n;i++){
          const tgt=foes[foe++%foes.length].uid;
          sample.log.push({type:'strike',att:unit.uid,tgt,dmg:9+i,kill:true,hit:true,hp:0,crit:false,shield:false,role:'active',ph:'player',t:4+i});
        }
      }
      await curtain(true,id('mina'),false,sample);
    }
    busy=footer.inert=false;
    render();
    return;
  }
  if (artReview && stage === 2 && (demo === 'ginka' || demo === 'ginka-arrow')) {
    const lilia = party.find(u => u.id === 'lilia');
    const mina = party.find(u => u.id === 'mina');
    if (lilia && mina) {
      // Rehearsal only: place the duo together at the bridge, then use the normal art menu.
      lilia.x = 8; lilia.y = 4;
      mina.x = 7; mina.y = 4;
      if (demo === 'ginka-arrow') {
        const wolf = battle.raw().units.find(u => u.team === 'enemy' && u.x === 11 && u.y === 4);
        if (wolf) wolf.hp = 1;
      }
      select(mina, false);
      const point = at({x:9, y:4});
      camera({x:centerX-point.x*scale(), y:368-point.y*scale()});
      openArtMenu(battle, campaignEngine.core, mina, {x:mina.x,y:mina.y}, names, act, 'C01');
      return;
    }
  }
  if (artReview && demo==='finale') {
    const boss=battle.raw().units.find(u=>u.boss && u.alive);
    const start=document.createElement('button');
    start.className='phase-demo-start';
    start.textContent='演出を試す　'+(boss?names(boss)+' ／ ':'')+'戦闘終了';
    root.append(start);
    busy=footer.inert=true;
    await new Promise<void>(resolve=>start.onclick=()=>resolve());
    start.remove();
    if (boss) {
      const node=world.querySelector<HTMLElement>('[data-unit="'+CSS.escape(boss.uid)+'"]');
      if (node) {
        const p=feet(node);
        camera({x:centerX-p.x*scale(),y:chiefY()-p.y*scale()});
        await entrance(root,world,node,boss,names(boss),combatSound.play);
      }
    }
    await curtain(params.get('result')!=='loss',params.get('hero')??'lilia');
    startCamera();
    busy=footer.inert=false;
    render();
    return;
  }
  if (artReview && stage === 2 && (demo === 'phase' || demo==='threat'||demo==='last-stand'||demo==='guard'||demo==='evade')) {
    if(demo==='guard'||demo==='evade'){
      // Isolate one enemy in the unsaved rehearsal. The AI and actual combat rolls resolve the exchange.
      const s=battle.raw();
      const wolf=s.units.find(u=>u.id==='soldier')!;
      s.units=s.units.filter(u=>u.team==='player'||u===wolf);
      const guard=demo==='guard';
      Object.assign(wolf,guard?{x:6,y:6}:{x:9,y:4});
      Object.assign(party.find(u=>u.id==='lilia')!,{x:guard?3:7,y:4});
      Object.assign(party.find(u=>u.id==='mina')!,{x:guard?3:4,y:2});
      if(guard)Object.assign(party.find(u=>u.id==='eris')!,{x:6,y:4,hp:4});
      const fiona=party.find(u=>u.id==='fiona')!;
      Object.assign(fiona,guard?{x:5,y:4,bulwark:true}:{x:5,y:5});
      if(!guard && params.has('relief')){
        party.find(u=>u.id==='lilia')!.hp=6;
        Object.assign(fiona,{x:5,y:4});
        changeZoom(1.24);
      }
      // Optional rehearsal. The actual defensive exchange must earn the final point.
      if(guard && params.get('growth')==='1')fiona.exp=99;
      if(guard && params.has('close'))changeZoom(1.6);
      const point=at({x:guard?6:7,y:4});
      camera({x:centerX-point.x*scale(),y:318-point.y*scale()});
      render();
    }
    if(demo==='last-stand')battle.raw().turn=battle.raw().stage.turns!;
    if (demo==='threat'||demo==='last-stand') {
      const knight=party.find(u=>u.id==='lilia');
      if (knight) {
        Object.assign(knight,{x:10,y:4});
        const point=at(knight);
        camera({x:centerX-point.x*scale(),y:318-point.y*scale()});
        render();
      }
    }
    // Start on a gesture so the same audio context as a normal battle is unlocked.
    busy = footer.inert = true;
    const start = document.createElement('button');
    start.className = 'phase-demo-start';
    start.textContent = demo==='evade'?'リリアと黒狼　／　回避から斬り返しへ':
      demo==='guard'?'古橋でエリスを守る　／　護衛演出':
      demo==='last-stand'?'古橋を守り抜く　最終ターン':demo==='threat'?'古橋で敵の攻撃を受ける':'音付きでフェーズ切り替えを試す';
    root.append(start);
    await new Promise<void>(resolve => start.onclick = () => resolve());
    start.remove();
    await Promise.allSettled([document.fonts.ready, ...Array.from(root.querySelectorAll('img'), img => img.decode())]);
    await new Promise(resolve => setTimeout(resolve, 900));
    busy = footer.inert = false;
    await act({type:'endPhase'});
    return;
  }
  if (artReview && stage === 2 && demo === 'levelup') {
    // Rehearse the next level from the actual growth curve without awarding XP.
    const hero = party.find(u => gameId(u.id) === params.get('hero')) ?? party[0];
    if (hero) {
      const before = campaignEngine.core.statsAt(hero.id, hero.lv);
      const after = campaignEngine.core.statsAt(hero.id, hero.lv + 1);
      select(hero, false);
      busy = footer.inert = true;
      await showGrowth(hero, hero.lv + 1, after.map((value, i) => value - before[i]));
      busy = footer.inert = false;
      return;
    }
  }
  if (artReview && stage === 2 && (demo === 'rescue' || demo === 'heal' || demo === 'sword' || demo === 'bow')) {
    const healing = demo === 'heal' || demo==='rescue';
    const user = battle.raw().units.find(u => u.id === (healing ? 'eris' : demo === 'bow' ? 'mina' : 'lilia'));
    const patient=demo==='rescue' && params.get('hero')==='mina'?'mina':'lilia';
    const recipient = battle.raw().units.find(u => healing ? u.id === patient : u.x === 11 && u.y === 4);
    if (user && recipient) {
      if (patient==='mina') {
        const knight=party.find(u=>u.id==='lilia')!;
        const pos={x:knight.x,y:knight.y};
        Object.assign(knight,{x:recipient.x,y:recipient.y});
        Object.assign(recipient,pos);
      }
      if (healing) recipient.hp = demo==='rescue'?Math.max(1,Math.floor(recipient.maxhp/5)):Math.max(1, recipient.maxhp - 14);
      if(healing && params.has('relief'))changeZoom(1.24);
      select(user);
      if (!healing) await clickCell({x:demo === 'bow' ? 9 : 10, y:4});
      const point = at(recipient), k = scale();
      camera({x:centerX-point.x*k,y:(healing && params.has('relief')?348:270)-point.y*k});
      await clickCell(recipient);
      if (target === recipient) return;
    }
  }
  if (artReview && stage === 2 && demo === 'sanctuary') {
    const eris = party.find(u => u.id === 'eris');
    if (eris) {
      for (const u of party) u.hp = Math.max(1, u.maxhp - (u === eris ? 6 : 15));
      select(eris, false);
      const point = at(eris), k = scale();
      camera({x:centerX-point.x*k,y:350-point.y*k});
      openArtMenu(battle, campaignEngine.core, eris, {x:eris.x,y:eris.y}, names, act);
      return;
    }
  }
  if (artReview && stage === 2 && demo === 'bulwark') {
    const fiona = party.find(u => u.id === 'fiona');
    if (fiona) {
      select(fiona, false);
      const point = at(fiona), k = scale();
      camera({x:centerX-point.x*k,y:290-point.y*k});
      openArtMenu(battle, campaignEngine.core, fiona, {x:fiona.x,y:fiona.y}, names, act);
      return;
    }
  }
  if (artReview && stage === 2 && demo === 'rally') {
    const lilia = party.find(u => u.id === 'lilia');
    const mina = party.find(u => u.id === 'mina');
    if (lilia && mina) {
      mina.acted = true;
      select(lilia, false);
      const point = at(mina), k = scale();
      camera({x:centerX-point.x*k,y:270-point.y*k});
      openArtMenu(battle, campaignEngine.core, lilia, {x:lilia.x,y:lilia.y}, names, act);
      return;
    }
  }
  if (artReview && stage === 2 && demo === 'meteor') {
    const mina = battle.raw().units.find(u => u.id === 'mina');
    const to = {x:9, y:4};
    if (mina && battle.reachable(mina.uid).some(t => t.x === to.x && t.y === to.y)) {
      select(mina);
      await clickCell(to);
      if (positioned) {
        openArtMenu(battle, campaignEngine.core, mina, to, names, act);
        return;
      }
    }
  }
  if(artReview&&demo==='sortie'){
    const start=document.createElement('button');
    start.className='phase-demo-start';
    start.textContent='音付きで出撃する';
    root.append(start);
    start.onclick=()=>{
      start.remove();
      deploy(root,world,stage,party,voices);
    };
    return;
  }
  // Keep the opening tutorial and spoken story cues intact. The first input
  // dismisses the visual entrance without consuming the player's command.
  if(!demo && resumedTurn===undefined && !battle.raw().result && !battle.canto()){
    openingBreeze();
    deploy(root,world,stage,party,voices);
  }
  opening();
}
