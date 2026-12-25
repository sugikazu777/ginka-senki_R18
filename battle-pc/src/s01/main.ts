import './style.css';
import './art.css';
import {eastFarmEnemies,enemyIdleArt} from './enemyArt';
import {setBoardView,screen,type BoardView} from './projection';
import {StageBgm} from './bgm';
import {playArrival} from '../adv/player';
import {playReturnEvent} from '../adv/postBattle';
import {StageOne} from './battle';
import {planEnemy} from './ai';
import {Battlefield,portraits} from './renderer';
import {key,type Pos,type Unit} from './data';
import {cardPortraits,detailPortraits,emblems,commandIcons,characterRoles,iconMarkup,roleIcons} from './art';
const $=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T;
import {episodeBattle,saveCombat,leaveCombat} from '../ep01/combat';
import {HollowBattle,hollow,protectedUnits} from '../ep02/battle';
import {HollowApiBattle} from '../ep02/apiBattle';
import {ApiStage} from './apiStage';
import {BATTLES} from '../engine/battle/index';
import {playLevelUp} from './levelUp';
import {load as loadTwo,store as storeTwo} from '../ep02/progress';
import {forest,prop} from '../ep02/art';
const ep02=new URLSearchParams(location.search).get('story')==='ep02';
const embedded=ep02&&parent!==window;
// 第2話の戦闘は共通エンジンの戦闘APIで進める。?battle=old を付けると旧実装で動く(比較用)。
const hollowGame:HollowBattle=new URLSearchParams(location.search).get('battle')==='old'?new HollowBattle():new HollowApiBattle();
const savedDefense=embedded?loadTwo():null;if(savedDefense?.mode==='battle'&&savedDefense.battle)hollowGame.restore(savedDefense.battle);
function persistTwo(){const state=loadTwo();if(embedded&&state?.mode==='battle'){state.battle=hollowGame.snapshot();state.ch2_battle_healed=hollowGame.healed;storeTwo(state)}}
function storyEvent(name:string){if(embedded){persistTwo();parent.postMessage('ep02:'+name,location.origin)}}
const ep01=new URLSearchParams(location.search).get('story')==='ep01';
// S01 の6人戦も共通エンジンの戦闘APIで進める。?battle=old を付けると旧実装で動く(比較用)。
// 歩行動画の比較用の配置(debug=1&video-poc=1&party-video=1)は盤面を直接書き換えるので、旧実装で動かす。
const stageParams=new URLSearchParams(location.search);
const oldStage=stageParams.get('battle')==='old'||(stageParams.get('debug')==='1'&&stageParams.get('video-poc')==='1'&&stageParams.get('party-video')==='1');
const newStage=():StageOne=>oldStage?new StageOne():new ApiStage(BATTLES['s01-six'],false,'R1：3人で開戦。好きな味方を選び、青いマスへ移動できます。');
let battle=ep02?hollowGame:ep01?episodeBattle(true):newStage();const view=new Battlefield(ep02?{background:forest,wolf:prop("wolf"),creatures:{elder:prop("elder"),kit:prop("kit"),lulu:prop("lulu")},den:hollow,protectedUnits}:undefined,ep01?eastFarmEnemies:undefined);let busy=false,paused=false,epoch=0,preview:Unit|undefined,selectedTile:Pos|undefined;
let speed=1,volume=.25,drawer='',noticeTimer=0;let pendingPath:Pos[]=[];view.speed=()=>speed;
const bgm=new StageBgm();let arrivalPlaying=false;let returnPlaying=false,dinnerCompleted=false;
let phaseTimer:number|undefined;
const undoWindowMs=3000;
const phaseDialog=$<HTMLDialogElement>('phase-transition');
function stopPhaseTimer(){
 window.clearTimeout(phaseTimer);phaseTimer=undefined;
 if(phaseDialog.open)phaseDialog.close();
}
function syncBgm(){if(battle.phase==='ally'||battle.phase==='enemy')bgm.setPhase(battle.phase);bgm.setActive(!paused&&!arrivalPlaying&&!document.hidden&&!['victory','defeat'].includes(battle.phase),ep01&&battle.phase==='victory'?1250:100)}
addEventListener('pointerdown',()=>bgm.unlock(),{capture:true});
addEventListener('keydown',()=>bgm.unlock(),{capture:true});
document.addEventListener('visibilitychange',syncBgm);
addEventListener('pagehide',()=>bgm.dispose());
const wait=(ms:number)=>new Promise<void>(r=>setTimeout(r,ms/speed));
const status=(u:Unit)=>!u.joined?`R${u.joinRound}合流予定`:u.hp<=0?'戦闘不能：HP0':u.acted?'✓ 行動済み':'◇ 行動可能';
function unitName(u:Unit){
 const entry=ep01 && eastFarmEnemies[u.id];
 if(!entry)return u.name;
 const name=enemyIdleArt.get(entry.art)!.name;
 return entry.boss?name:name+' '+u.id.toUpperCase();
}
function noticeText(text:string){
 if(!ep01)return text;
 for(const u of battle.units.filter(u=>u.team==='enemy'))text=text.replaceAll(u.name,unitName(u));
 return text;
}
const hp=(u:Unit)=>`<span class="health">HP ${u.hp} / ${u.maxHp}</span><meter min="0" max="${u.maxHp}" value="${u.hp}" aria-label="${unitName(u)} HP ${u.hp}/${u.maxHp}"></meter>`;
function resize(){const scale=Math.min(innerWidth/1672,innerHeight/941),width=innerWidth/scale;$('stage').style.width=`${width}px`;$('stage').style.transform=`scale(${scale})`;$('stage').style.left='0';$('stage').style.top=`${(innerHeight-941*scale)/2}px`;view.setViewport(width)}
addEventListener('resize',resize);resize();
function notify(text:string){$('notice').textContent=noticeText(text);clearTimeout(noticeTimer);noticeTimer=window.setTimeout(()=>{$('notice').textContent=battle.phase==='ally'?(battle.available.length?'好きな順で味方を選択。右クリックで一段戻る。':'全員行動済みです。敵フェーズに移ります。'):noticeText(battle.log.at(-1)!)},6500)}
function tone(){if(!volume)return;try{const c=new AudioContext(),o=c.createOscillator(),g=c.createGain();o.connect(g);g.connect(c.destination);o.frequency.value=620;g.gain.setValueAtTime(volume*.05,c.currentTime);g.gain.exponentialRampToValueAtTime(.001,c.currentTime+.15);o.start();o.stop(c.currentTime+.16);o.onended=()=>void c.close()}catch{/* Sound is optional. */}}
function render(){
 $<HTMLSelectElement>('board-view').disabled=busy;
 if(ep02&&!busy&&battle.phase!=='enemy')persistTwo();
 if(ep01&&!busy&&battle.phase!=='enemy')saveCombat(battle);
 syncBgm();
 $('round').textContent=`ROUND ${String(battle.round).padStart(2,'0')}`;
 $('phase').textContent={ally:'味方フェーズ',enemy:'敵フェーズ',victory:'勝利',defeat:'敗北'}[battle.phase]+` ${battle.round}`;
 $('remaining').textContent=battle.phase==='enemy'?'敵が順次行動しています':`行動可能 ${battle.available.length}/${battle.living('ally').length}`;
 $('enemy-count').textContent=`戦場 ${battle.living('enemy').length}体 / 未出現 ${battle.units.filter(u=>u.team==='enemy'&&!u.joined).length}体`;
 $('cards').innerHTML=battle.units.filter(u=>u.team==='ally').map(u=>`<button class="card ${u.joined?'':'unjoined'} ${u.acted?'acted':''} ${u.hp<=0?'down':''} ${battle.selectedUnitId===u.id?'selected':''}" data-unit="${u.id}" aria-label="${u.name}を選択：${status(u)}" aria-pressed="${battle.selectedUnitId===u.id}"><img class="portrait" data-character="${u.id}" src="${cardPortraits[u.id]}" alt="${u.name}の設定画ポートレート">${iconMarkup(roleIcons[u.id],"role-emblem")}<b>${u.name}</b>${hp(u)}<span class="status">${status(u)}</span></button>`).join('');
 for(const el of Array.from(document.querySelectorAll<HTMLButtonElement>('[data-unit]'))){el.onclick=()=>unit(battle.units.find(u=>u.id===el.dataset.unit)!);el.classList.toggle('targeted',view.focusId===el.dataset.unit)}
 const u=battle.selected;
 const targeting=!!u&&['attack','skill'].includes(battle.activeCommand||'')&&!busy&&!paused&&battle.phase==='ally';
 const targets=targeting?battle.targets(u!,battle.activeCommand==='skill'):[];
 $('targets').hidden=!targeting;
 if(targeting){
  $('targets').innerHTML=`<h3>${battle.activeCommand==='skill'&&u?.skill==='heal'?'回復':'攻撃'}対象を選択</h3><small>足元のアイコン・下の一覧から選べます</small>${targets.map(t=>`<button data-target="${t.id}" aria-pressed="${preview?.id===t.id}"><b>${unitName(t)}</b><span>HP ${t.hp} / ${t.maxHp}　セル (${t.x}, ${t.y})</span></button>`).join('')||'<p>射程内に対象がいません。</p>'}`;
  for(const el of Array.from($('targets').querySelectorAll<HTMLButtonElement>('[data-target]'))){
   el.onclick=()=>unit(targets.find(t=>t.id===el.dataset.target)!);
   const highlight=()=>{view.focusId=el.dataset.target!;view.draw(battle)};
   const clear=()=>{view.focusId=null;view.draw(battle)};
   el.onmouseenter=highlight;el.onfocus=highlight;el.onmouseleave=clear;el.onblur=clear;
  }
 }
 for(const card of Array.from($('cards').querySelectorAll<HTMLElement>('[data-unit]')))card.classList.toggle('legal-target',targets.some(t=>t.id===card.dataset.unit));
 const animal=ep02&&selectedTile&&protectedUnits.find(a=>key(a)===key(selectedTile!));
 if(u){$('details').innerHTML=`${portraits[u.id]?`<img class="detail-portrait" data-character="${u.id}" src="${detailPortraits[u.id] ?? portraits[u.id]}" alt="${u.name}">`:''}<div class="detail-copy"><small>${u.team==='ally'?'':'ENEMY / '}${characterRoles[u.id]||u.role}</small><h2 class="unit-name ${u.id==='lilia'?'lilia-name':''}">${unitName(u)}</h2><p>${u.team==='ally'?status(u):u.exposed?'隙：次の直接攻撃 +4' :ep01?(eastFarmEnemies[u.id]?.boss?'頭目':'通常敵'):ep02?'野狼':'魔狼'}</p>${hp(u)}<div class="stats"><span>攻撃 <b>${u.atk}</b></span><span title="命中：表示のみ／—は未設定">命中 <b>${u.hit??'—'}</b></span><span>防御 <b>${u.def}</b></span><span title="回避：表示のみ／—は未設定">回避 <b>${u.evade??'—'}</b></span><span>魔防 <b>${u.res}</b></span><span>移動 <b>${u.move}</b></span><span>射程 <b>${u.range}</b></span></div><small>${u.growth?`Lv.${u.growth.level}　EXP ${u.growth.exp}/100`:'能力値は検証用'}</small></div>`}
 else if(animal)$('details').innerHTML=`<small>保護対象</small><h2>${animal.name}</h2><p>倒木の窪みで保護しています。</p>`;
 else if(selectedTile){const t=battle.tile(selectedTile)!;$('details').innerHTML=`<small>TERRAIN / 論理マップ</small><h2>${{grass:'草地',road:'農道',wheat:'麦畑',forest:'森林',barn:'納屋'}[t.kind]}</h2><p>座標 (${t.x}, ${t.y}) / 高さ ${t.h}</p><p>${t.walk?'進入可能':'進入不可'}</p><small>高さは視覚表現のみ。戦闘補正なし。</small>`}
 else if(ep02)$('details').innerHTML='<small>STAGE 2 / FIELD NOTES</small><h2>倒木の窪みを守る</h2><p>エリスは隣の傷ついた味方に一度だけ薬草手当てができます。</p>';
 else if(ep01)$('details').innerHTML='<h2>東の街道</h2><p>リリアは前へ。ミーナは3マス先から援護できます。</p>';
 else $('details').innerHTML='<small>STAGE 1 / FIELD NOTES</small><h2>東の畑を守る</h2><p>味方を好きな順で選択してください。</p><p>R2：セレナ・エリス / 魔狼2体<br>R3：ローザ / 強敵1体</p>';
 const can=!busy&&!paused&&battle.canAct(u);
 for(const id of ['move','attack','skill','wait'])$(id).classList.toggle('active',battle.activeCommand===id);
 $<HTMLButtonElement>('move').disabled=!can||!!battle.pendingMove;
 $<HTMLButtonElement>('attack').disabled=!can||!u||!battle.targets(u).length;
 $<HTMLButtonElement>('skill').disabled=!can||!u?.skill||(ep02&&u.id==='elis'&&!hollowGame.herbs);
 $<HTMLButtonElement>('wait').disabled=!can;
 $<HTMLButtonElement>('end').disabled=busy||paused||battle.phase!=='ally';
 $<HTMLButtonElement>('cancel').disabled=busy||paused||(!battle.lastAction&&!preview&&!battle.pendingMove&&!battle.activeCommand);
 $('forecast').hidden=!preview;
 if(preview&&u){const p=battle.prediction(u,preview,battle.activeCommand==='skill');$('forecast').innerHTML=`<small><strong>戦闘予測</strong> / ${battle.activeCommand==='skill'?'技':'通常攻撃'}</small><h3>${unitName(preview)}</h3><p>${p.heal?'回復':'ダメージ'} ${p.amount}<br>HP ${preview.hp} → ${p.remaining}<br>${p.extra}</p><button id="execute">${p.heal?'回復':'攻撃'}</button><button id="back">戻る</button>`;$('execute').onclick=()=>void execute();$('back').onclick=()=>{preview=undefined;render()}}
 view.targetId=preview?.id||null;view.draw(battle);positionForecast();
 if(drawer)renderDrawer();
 if(ep01&&!busy&&!returnPlaying&&battle.phase==='victory'){
  returnPlaying=true;$('stage').classList.add('ep01-relief');
  window.setTimeout(()=>leaveCombat(battle),1700);
  return;
 }
 if(!busy&&!returnPlaying&&['victory','defeat'].includes(battle.phase)){const won=battle.phase==='victory';$('result-title').textContent=won?'東の畑に、静けさが戻る':'リリアが戦闘不能になりました';$('result-text').textContent=won&&ep01?'狼は森へ退き、柵の向こうから羊の声が聞こえます。':won?'すべての魔狼6体を撃退しました。仲間たちと村へ帰還します。':'作戦を見直して、もう一度挑戦できます。';$('return').hidden=!won;$('return').textContent=ep01?'ミーナのもとへ':dinnerCompleted?'夕食をもう一度見る':'銀の小鹿亭へ帰還';if(ep02){$('result-title').textContent=won?'窪みを守り抜きました':hollowGame.outcome==='breach'?'野狼が窪みに入りました':'味方が戦闘不能になりました';$('result-text').textContent=won?(hollowGame.outcome==='held'?'4ターンの防衛に成功しました。':'野狼2頭が退いていきます。'):'配置を見直して再挑戦できます。';$('return').textContent='戦闘後へ';$('return').hidden=!won||!embedded}if(!$<HTMLDialogElement>('result').open)$<HTMLDialogElement>('result').showModal();}
}
function positionForecast(){
 if(!preview||$('forecast').hidden)return;
 const p=view.viewportPoint(preview),box=$('forecast'),w=box.offsetWidth,h=box.offsetHeight;
 const x=p.x+60+w<=view.viewportWidth-12?p.x+60:p.x-60-w;
 box.style.left=`${Math.max(12,Math.min(view.viewportWidth-12-w,x))}px`;
 box.style.top=`${Math.max(100,Math.min(670-h,p.y-100))}px`;
 box.style.right='auto';box.style.bottom='auto';
}
const badgeSizeKey='ginka.battle.badgeMode';
const savedBadgeMode=localStorage.getItem(badgeSizeKey);
if(savedBadgeMode==='fixed'||savedBadgeMode==='map'||savedBadgeMode==='gentle')view.badgeMode=savedBadgeMode;
view.onPan=()=>{
 positionForecast();
 $('zoom-reset').textContent=Math.round(view.zoom*100)+'%';
 $<HTMLButtonElement>('zoom-out').disabled=view.zoom<=view.minZoom;
 $<HTMLButtonElement>('zoom-in').disabled=view.zoom>=view.maxZoom;
};
const boardView=$<HTMLSelectElement>('board-view');
const requestedView=new URLSearchParams(location.search).get('view');
if(Array.from(boardView.options).some(option=>option.value===requestedView))boardView.value=requestedView!;
setBoardView(boardView.value as BoardView);
function homePanY(){
 return ep02 ? -Math.max(0,screen({x:7,y:9}).y-580)*view.zoom : 0;
}
boardView.onchange=()=>{
 const anchor=battle.selected;
 const before=anchor?view.viewportPoint(anchor):null;
 setBoardView(boardView.value as BoardView);
 view.build(battle);
 const after=anchor?view.viewportPoint(anchor):null;
 view.panTo(view.pan.x+(before&&after?before.x-after.x:0),before&&after?view.pan.y+before.y-after.y:homePanY());
 render();
};
$('zoom-in').onclick=()=>view.zoomAt((Math.floor(view.zoom*10+.00001)+1)/10);
$('zoom-out').onclick=()=>view.zoomAt((Math.ceil(view.zoom*10-.00001)-1)/10);
$('zoom-reset').onclick=()=>view.zoomAt(1);
view.onRightClick=async()=>{
 if(busy||paused||battle.phase!=='ally'||(!battle.selected&&!selectedTile))return;
 view.focusId=null;view.hover=null;
 if(preview){
  preview=undefined;
  battle.activeCommand=battle.pendingMove?null:'move';
  notify('予測を閉じました。次の操作を選べます。');render();return;
 }
 selectedTile=undefined;
 if(battle.pendingMove){
  await rollback();
  battle.activeCommand='move';
  notify('移動を取り消しました。移動先を選び直すか、右クリックで選択を解除できます。');
 }else{
  battle.selectedUnitId=null;
  battle.activeCommand=null;
  notify('ユニットの選択を解除しました。');
 }
 render();
};
async function rollback(){
 if(!battle.pendingMove)return;
 busy=true;const u=battle.units.find(u=>u.id===battle.pendingMove!.id)!;
 const path=pendingPath.length?[...pendingPath].reverse():[{x:u.x,y:u.y},battle.pendingMove.from];
 battle.cancelMove();render();await view.walk(u,path);pendingPath=[];busy=false;
}
async function select(id:string){if(busy||paused||battle.phase!=='ally')return;preview=undefined;selectedTile=undefined;if(id!==battle.selectedUnitId)await rollback();battle.select(id);view.walkVideo.preload(id);const u=battle.selected;if(u?.joined&&u.hp>0)view.focus(u);render()}
async function cell(p:Pos){
 if(busy||paused||battle.phase!=='ally')return;const animal=ep02&&protectedUnits.find(u=>key(u)===key(p));if(animal){
  if(!battle.pendingMove&&!['attack','skill'].includes(battle.activeCommand||'')){
   battle.selectedUnitId=null;battle.activeCommand=null;selectedTile=p;preview=undefined;view.focusId=null;render();
  }
  notify(animal.name+'：倒木の窪みで保護しています。');return}const occupant=battle.occupied(p);if(occupant){unit(occupant,true);return}
 if(battle.pendingMove)return;
 if(['attack','skill'].includes(battle.activeCommand||'')){notify('足元のアイコン、または右の対象一覧から選んでください。右クリックで戻る。');return}
 const a=battle.selected,path=a?battle.range(a).get(key(p)):undefined;
 if(battle.activeCommand==='move'&&path&&a&&battle.previewMove(p)){
  preview=undefined;pendingPath=path;busy=true;view.setPose(a.id,{pos:path[0],frame:8,left:false});render();await view.walk(a,path);busy=false;
  notify('足元をクリックで待機、右クリックで移動取消。敵はクリックで予測、もう一度で攻撃。');
 }else{await rollback();battle.selectedUnitId=null;battle.activeCommand=null;selectedTile=p;preview=undefined}render();
}
function unit(u:Unit,fromMap=false){
 if(busy||paused||battle.phase!=='ally')return;
 const a=battle.selected;
 if(fromMap&&!battle.pendingMove&&(battle.activeCommand==='move'||!battle.activeCommand)
    &&battle.canAct(a)){
  if(u.team==='enemy'&&battle.targets(a).includes(u))battle.activeCommand='attack';
  else if(a.skill==='heal'&&battle.targets(a,true).includes(u))battle.activeCommand='skill';
 }
 if(a&&u!==a&&battle.activeCommand==='move'&&!battle.pendingMove){
  void select(u.id);return;
 }
 if(fromMap&&u===a&&battle.canAct(a)){
  if(battle.pendingMove)waitAction();
  else confirm('ここで待機しますか？',a.name+'はこのマスで行動を終了します。',waitAction,'待機');
  return;
 }
 if(a&&['attack','skill'].includes(battle.activeCommand||'')){
  if(battle.targets(a,battle.activeCommand==='skill').includes(u)){if(preview===u){void execute();return}preview=u;view.focusId=null;render()}
  else notify('このユニットは対象外です。右の一覧から対象を選んでください。右クリックで戻る。');
  return;
 }
 if(battle.canAct(a)&&a.skill==='heal'&&u.team==='ally'&&u!==a&&u.hp>0&&u.hp<u.maxHp){
  if(battle.targets(a,true).includes(u)){battle.activeCommand='skill';preview=u;view.focusId=null;render()}
  else notify(battle.pendingMove?'この味方は回復の射程外です。別の味方を選んでください。右クリックで戻る。':'この味方は回復の射程外です。近づくか、別の味方を選んでください。');
  return;
 }
 if(battle.canAct(a)&&u.team==='enemy'){
  if(battle.targets(a).includes(u)){battle.activeCommand='attack';preview=u;view.focusId=null;render()}
  else notify(battle.pendingMove?'この敵は射程外です。別の敵を選んでください。右クリックで戻る。':'この敵は射程外です。近づくか、別の敵を選んでください。');
  return;
 }
 void select(u.id);
}
function command(mode:'move'|'attack'|'skill'){const a=battle.selected;if(!battle.canAct(a)||busy||paused)return;preview=undefined;
 if(mode==='skill'){if(a.skill==='rose'){notify(`銀薔薇の先読み：残り${battle.skillUses.silverRoseForesight}回。敵の近接攻撃時、ローザに隣接する味方を守ります。`);return}notify(ep02&&a.skill==='heal'?'薬草手当て：上下左右に隣接・HP8回復・一戦に一度。':a.skill==='heal'?'癒しの祈り（仮）：射程3・HP12回復・行動を消費。傷ついた味方を選択。':'蒼星の光（仮）：魔防を参照する魔法攻撃・行動を消費。敵を選択。')}
 battle.activeCommand=mode;render();}
 async function execute(){
  const target=preview,actor=battle.selected;if(busy||paused||!target||!actor||!battle.canAct(actor))return;
  const isSkill=battle.activeCommand==='skill';if(!battle.targets(actor,isSkill).includes(target))return;
  const treated=hollowGame.healed;const hpBefore=target.hp;preview=undefined;busy=true;view.focusId=target.id;render();
  // レベルアップ演出用に、行動前の値を控える(表示だけに使う)
  const grown=actor.growth?{level:actor.growth.level,maxHp:actor.maxHp,atk:actor.atk,def:actor.def,speed:actor.growth.speed}:null;
  await view.attack(actor,target,isSkill&&actor.skill==='heal',()=>{
   if(!battle.act(target,isSkill))return;
   pendingPath=[];if(ep01){const effect=new Audio(actor.id==='mina'?new URL('../../assets/audio/sfx/ep01/bow.wav',import.meta.url).href:new URL('../../assets/audio/sfx/ep01/blade.wav',import.meta.url).href);effect.volume=volume;void effect.play().catch(()=>{})}else tone();view.impact={pos:{x:target.x,y:target.y},text:`${target.hp>hpBefore?'+':''}${target.hp-hpBefore}`};notify(battle.log.at(-1)!);render();
  });
  if(ep02&&target.team==='enemy'&&!target.hp)await view.retreatWolf(target);
  if(grown&&actor.growth&&actor.growth.level>grown.level){
   view.impact=null;view.focusId=actor.id;render();
   await playLevelUp($('stage'),{name:actor.name,portrait:detailPortraits[actor.id] ?? portraits[actor.id],from:grown.level,to:actor.growth.level,at:view.viewportPoint(actor),stats:[{label:'HP',before:grown.maxHp,after:actor.maxHp},{label:'攻撃',before:grown.atk,after:actor.atk},{label:'防御',before:grown.def,after:actor.def},...(actor.growth.speed>grown.speed?[{label:'速さ',before:grown.speed,after:actor.growth.speed}]:[])]},{speed,volume});
  }
  view.impact=null;view.focusId=null;busy=false;render();if(embedded&&!treated&&hollowGame.healed&&battle.available.length){battle.lastAction=undefined;storyEvent('treatment')}
  else finishIfAllActed();
 }
 function confirm(title:string,text:string,yes:()=>void,label='実行'){$('confirm-yes').textContent=label;$('confirm-title').textContent=title;$('confirm-text').textContent=text;const d=$<HTMLDialogElement>('confirm');$('confirm-yes').onclick=()=>{d.close();yes()};$('confirm-no').onclick=()=>d.close();d.showModal()}
 async function phaseBanner(text:string){$('banner').textContent=text;$('banner').hidden=false;await wait(700);$('banner').hidden=true}
 function interception(e:Unit,t:Unit){return new Promise<boolean>(resolve=>{const d=$<HTMLDialogElement>('intercept');$('intercept-text').textContent=`${e.name}が、ローザに隣接する${t.name}を近接攻撃します。発動すると攻撃を阻止し、敵に「隙」を付与します。`;
  const done=(v:boolean)=>{d.close();resolve(v)};$('rose-use').onclick=()=>done(true);$('rose-save').onclick=()=>done(false);d.oncancel=event=>{event.preventDefault();done(false)};d.showModal();})}
 function finishIfAllActed(){
  if(battle.phase!=='ally'||battle.available.length||phaseTimer!==undefined)return;
  if(!battle.lastAction){void endPhase();return}
  const deadline=performance.now()+undoWindowMs;
  function tick(){
   const remaining=deadline-performance.now();
   if(remaining<=0){
    stopPhaseTimer();
    if(!paused&&!busy&&battle.phase==='ally'&&!battle.available.length)void endPhase();
    return;
   }
   const seconds=Math.ceil(remaining/1000);
   $('phase-transition-note').textContent=seconds+'秒後に自動で進みます。';
   phaseTimer=window.setTimeout(tick,Math.ceil(remaining-(seconds-1)*1000));
  }
  tick();
  phaseDialog.show();
 }
 async function endPhase(){if(busy||paused)return;
  stopPhaseTimer();
  const last=battle.lastAction;
  if(embedded&&hollowGame.healed&&last&&'healed' in last&&last.healed===false){
   battle.lastAction=undefined;storyEvent('treatment');return;
  }
  if(battle.pendingMove)await rollback();if(!battle.beginEnemy())return;const token=epoch;busy=true;preview=undefined;render();await phaseBanner('敵フェーズ');
  for(const e of battle.living('enemy')){if(token!==epoch||battle.phase!=='enemy')break;if(e.joinRound===battle.round&&battle.round>1){e.acted=true;notify(`${e.name}は出現直後のため攻撃しません。`);continue}
   const plan=ep02?hollowGame.planStep(e):battle instanceof ApiStage?battle.planStep(e):planEnemy(battle,e),path=battle.range(e).get(key(plan.to))!;view.setPose(e.id,{pos:{x:e.x,y:e.y},frame:8,left:false});Object.assign(e,plan.to);view.focusId=e.id;notify(`${e.name}が移動${plan.target?` → ${plan.target.name}`:''}`);render();await view.walk(e,path);if(ep02){battle.check();if(battle.phase!=='enemy')break}
   if(plan.target){const use=battle.canIntercept(e,plan.target)?await interception(e,plan.target):false;const target=plan.target,before=target.hp;await view.attack(e,target,false,()=>{battle.resolveEnemyAttack(e,target,use);view.focusId=target.id;view.impact={pos:target,text:use?'迎撃':String(target.hp-before)};notify(battle.log.at(-1)!);tone();render()});view.impact=null;render()}else e.acted=true;
  }
  view.focusId=null;if(battle.phase==='enemy'){const before=battle.log.length;battle.finishEnemy();const events=battle.log.slice(before);notify(events.join(' / '));render();if(!ep02||!hollowGame.outcome)await phaseBanner(`ROUND ${battle.round} / 味方フェーズ`);arrivalPlaying=true;syncBgm();try{if(!ep01&&!ep02)await playArrival(battle.round)}finally{arrivalPlaying=false;syncBgm()}}busy=false;render();
 }
 async function cancel(){if(busy||paused)return;view.focusId=null;if(preview){preview=undefined}else{await rollback();battle.activeCommand=null}render()}
 function renderDrawer(){const d=$('drawer');d.hidden=!drawer;if(!drawer)return;const close='<button id="close-drawer">閉じる</button>';
 if(drawer==='menu')d.innerHTML=`<h2>戦闘メニュー</h2><p>${paused?'中断中です。':'この戦闘は試作版です。'}</p><button id="pause">${paused?'再開':'中断'}</button><button id="title">タイトルへ</button><p><a href="./index.html">旧B01「風紡ぐ橋」</a></p>${close}`;
 if(drawer==='intel'&&ep01)d.innerHTML=`<h2>東の街道</h2><p>勝利：荒狼2体と赤牙の荒狼を撃退<br>敗北：リリアが戦闘不能</p><label><input id="threat" type="checkbox" ${view.danger?'checked':''}> 危険範囲</label>${close}`;
 if(drawer==='intel'&&ep02)d.innerHTML=`<h2>倒木の窪み・防衛戦</h2><p>4ターン守るか、野狼2頭を退ければ勝利。窪みへの侵入または味方の戦闘不能で敗北。</p><p>薬草手当て　残り ${hollowGame.herbs} 回</p><label><input id="diagnostic" type="checkbox" ${view.diagnostic?'checked':''}> 地形座標・高さ</label><label><input id="threat" type="checkbox" ${view.danger?'checked':''}> 危険範囲</label>${close}`;
 if(drawer==='intel'&&!ep01&&!ep02)d.innerHTML=`<h2>戦場情報</h2><p>勝利：全魔狼6体の撃退<br>敗北：リリアが戦闘不能</p><p>敵残数 ${battle.living('enemy').length} / 未出現 ${battle.units.filter(u=>u.team==='enemy'&&!u.joined).length}<br>R2：セレナ・エリス、W4・W5<br>R3：ローザ、W6<br>増援は出現ラウンドに攻撃しません。</p><label><input id="threat" type="checkbox" ${view.danger?'checked':''}> 危険範囲（移動＋攻撃の予測）</label><p>敵AIの確定行動を示す表示ではありません。</p><small>最近の記録</small><ul>${battle.log.slice(-4).map(s=>`<li>${s}</li>`).join('')}</ul>${close}`;
 if(drawer==='units')d.innerHTML=`<h2>ユニット一覧</h2>${battle.units.filter(u=>u.team==='ally').map(u=>`<p>${u.name}　HP ${u.hp}/${u.maxHp}<br>${status(u)}</p>`).join('')}${ep02?'<h3>保護対象</h3>'+protectedUnits.map(u=>'<p>'+u.name+'</p>').join(''):''}${close}`;
 if(drawer==='settings')d.innerHTML=`<h2>設定</h2><label>BGM音量 <input id="bgm-volume" aria-label="BGM音量" type="range" min="0" max="1" step=".05" value="${bgm.volume}"></label><small>味方：銀花、風に立つ<br>敵：草影の足音</small><label>効果音量 <input id="volume" aria-label="効果音量" type="range" min="0" max="1" step=".05" value="${volume}"></label><label>戦闘速度 <select id="speed"><option value="1" ${speed===1?'selected':''}>標準</option><option value="2" ${speed===2?'selected':''}>2倍</option><option value="3" ${speed===3?'selected':''}>3倍</option></select></label><label><input id="grid" type="checkbox" ${view.grid?'checked':''}> グリッド表示</label><label>HPバー・職業アイコン <select id="badge-mode"><option value="gentle">控えめに拡大（最大150%）</option><option value="fixed">等倍に固定</option><option value="map">マップに合わせる</option></select></label>${close}`;
 $('close-drawer').onclick=()=>{drawer='';d.hidden=true};
 if(drawer==='menu'){$('pause').onclick=()=>{if(busy)return;paused=!paused;if(paused)stopPhaseTimer();else finishIfAllActed();render()};$('title').onclick=()=>confirm('タイトルへ戻る',embedded?'戦闘を保存して第2話のタイトルへ戻ります。':'現在の戦闘を終了します。進行は保存されません。',()=>{if(embedded)storyEvent('menu');else location.href=ep02?'./chapter02.html':'./chapter01.html'})}
 if(drawer==='intel')$('threat').onchange=()=>{view.danger=$<HTMLInputElement>('threat').checked;view.draw(battle)};
 if(drawer==='intel'&&ep02)$('diagnostic').onchange=()=>{view.diagnostic=$<HTMLInputElement>('diagnostic').checked;view.draw(battle)};
 if(drawer==='settings'){
  const badgeMode=$<HTMLSelectElement>('badge-mode');
  badgeMode.value=view.badgeMode;
  badgeMode.onchange=()=>{
   const mode=badgeMode.value;
   if(mode!=='gentle'&&mode!=='fixed'&&mode!=='map')return;
   view.badgeMode=mode;
   view.refreshBadgeScale();
   localStorage.setItem(badgeSizeKey,view.badgeMode);
  };
  $('bgm-volume').oninput=()=>bgm.setVolume(Number($<HTMLInputElement>('bgm-volume').value));$('volume').oninput=()=>{volume=Number($<HTMLInputElement>('volume').value)};$('speed').onchange=()=>{speed=Number($<HTMLSelectElement>('speed').value)};$('grid').onchange=()=>{view.grid=$<HTMLInputElement>('grid').checked;view.draw(battle)}}
 }
 $('move').onclick=()=>command('move');$('attack').onclick=()=>command('attack');$('skill').onclick=()=>command('skill');function undoAction(){
  if(busy||paused)return;
  if(!battle.undoLastAction()){void cancel();return}
  stopPhaseTimer();pendingPath=[];preview=undefined;selectedTile=undefined;
  view.clearMotion();view.focusId=null;view.hover=null;
  const actor=battle.selected!;view.focus(actor);render();
  notify(actor.name+'の行動を取り消しました。');
 }
 $('cancel').onclick=undoAction;
 $('phase-undo').onclick=undoAction;
 $('phase-proceed').onclick=()=>void endPhase();
 function waitAction(){if(!busy&&!paused&&battle.wait()){pendingPath=[];preview=undefined;view.focusId=null;notify(battle.log.at(-1)!);render();finishIfAllActed()}}
 $('wait').onclick=waitAction;
 $('end').onclick=()=>{if(battle.available.length)confirm('味方フェーズを終了','未行動の味方が残っています。仮移動は取り消し、敵フェーズへ進みます。',()=>void endPhase());else void endPhase()};
 for(const button of Array.from(document.querySelectorAll<HTMLButtonElement>('[data-panel]')))button.onclick=()=>{drawer=drawer===button.dataset.panel?'':button.dataset.panel!;renderDrawer()};
 $('retry').onclick=()=>{if(returnPlaying)return;if(embedded){storyEvent('retry');return}if(ep02){location.reload();return}dinnerCompleted=false;epoch++;view.clearMotion();view.panTo(0,homePanY());pendingPath=[];battle=ep01?episodeBattle(false):newStage();busy=false;paused=false;bgm.restart();preview=undefined;selectedTile=undefined;$<HTMLDialogElement>('result').close();view.build(battle);render();notify(battle.log[0])};
 $('return').onclick=async()=>{if(battle.phase!=='victory'||busy||returnPlaying)return;if(ep02){storyEvent('withdrawal');return}if(ep01){leaveCombat(battle);return}returnPlaying=true;busy=true;$<HTMLDialogElement>('result').close();syncBgm();try{const completed=await playReturnEvent('stage1-dinner',battle.phase);dinnerCompleted ||= completed;}catch(e){console.error(e);notify('夕食を読み込めませんでした。帰還ボタンから再度お試しください。')}finally{returnPlaying=false;busy=false;render();}};

 const scrollKeys:Record<string,Pos>={ArrowLeft:{x:32,y:0},ArrowRight:{x:-32,y:0},ArrowUp:{x:0,y:32},ArrowDown:{x:0,y:-32}};
 addEventListener('keydown',e=>{
  const delta=scrollKeys[e.key];
  if(!delta||e.defaultPrevented||e.ctrlKey||e.altKey||e.metaKey||e.shiftKey||paused||drawer||view.dragging
     ||document.querySelector('dialog[open],.spatial-root')||(e.target instanceof Element&&e.target.closest('input,select,textarea,[contenteditable=true]')))return;
  e.preventDefault();view.panTo(view.pan.x+delta.x,view.pan.y+delta.y);
 });
 addEventListener('keydown',e=>{if(e.key==='Home'&&!document.querySelector('dialog[open],.spatial-root')){e.preventDefault();view.panTo(0,homePanY())}if(e.key==='Escape'&&!document.querySelector('dialog[open]'))cancel()});
 view.onCell=cell;view.canTarget=()=>!busy&&!paused&&battle.phase==='ally';
 async function boot(){
 if(ep02){document.title='銀花戦記 — 倒木の窪み・防衛戦';document.querySelector('header h1')!.textContent='倒木の窪み・防衛戦';for(const el of Array.from(document.querySelectorAll('.title small,#result small')))el.textContent='STAGE 2';const icons=document.querySelectorAll('.objectives i');icons[0].nextSibling!.textContent=' 勝利：4ターン防衛／野狼2頭の退却';icons[1].nextSibling!.textContent=' 敗北：窪みへの侵入／味方の戦闘不能';$('map').setAttribute('aria-label','倒木の窪み・戦術マップ')}
 if(ep01){document.title='銀花戦記 — 東の街道';const winText=document.querySelector('.objectives .art-icon')?.nextSibling;if(winText)winText.textContent=' 勝利：狼3体を撃退';document.querySelector('header h1')!.textContent='東の街道';}
 // Dedicated review fixture: reuse Lilia's proven four-direction route for each ally.
 // Only the explicit debug comparison URL changes the initial placement.
 const reviewParams=new URLSearchParams(location.search);
 if(reviewParams.get('debug')==='1'&&reviewParams.get('video-poc')==='1'&&reviewParams.get('party-video')==='1'){
  const actor=battle.units.find(u=>u.id===reviewParams.get('walk-unit')&&u.team==='ally'),leader=battle.units.find(u=>u.id==='lilia')!;
  if(actor&&actor!==leader){const original={x:actor.x,y:actor.y};Object.assign(actor,{x:leader.x,y:leader.y,joined:true});Object.assign(leader,original);view.walkVideo.preload(actor.id);}
 }
 document.querySelectorAll('nav button .art-icon').forEach((el,i)=>{el.outerHTML=iconMarkup(i)});
 document.querySelectorAll('.objectives .art-icon').forEach((el,i)=>{el.outerHTML=iconMarkup(i===0?13:10)});
for(const [id,label,index] of [['move','移動',9],['attack','攻撃',10],['skill','技',11],['wait','待機',12],['end','フェーズ終了',0],['cancel','取消',9]] as const)$(id).innerHTML=`${id==='cancel'?'<i class="cancel-icon" aria-hidden="true">↶</i>':id==='end'?'<i class="cancel-icon" aria-hidden="true">⚑</i>':iconMarkup(index)}<span>${label}</span>`;await revealBattlefield();notify(battle.log[0]);finishIfAllActed();
/** Keep the HUD hidden until the map has drawn its first frame, then reveal both together. */
async function revealBattlefield(){
 const cover=$('boot');
 try{await view.init($('map'),battle.units.filter(u=>u.team==='ally').map(u=>u.id))}
 catch(e){console.error(e);cover.querySelector('p')!.textContent='戦場を読み込めませんでした。再読込してください。';throw e}
 view.panTo(0,homePanY());view.build(battle);render();view.app.render();
 await new Promise<void>(r=>requestAnimationFrame(()=>r()));
 $('stage').classList.remove('booting');$('stage').removeAttribute('aria-busy');
 cover.classList.add('done');cover.addEventListener('transitionend',()=>cover.remove(),{once:true});
 window.setTimeout(()=>cover.remove(),600);
}
  if(new URLSearchParams(location.search).get('debug')==='1')Object.assign(window,{s01Debug:{finishForTest:(outcome:'victory'|'defeat')=>{if(busy||returnPlaying)return;for(const u of battle.units){if(outcome==='victory'&&u.team==='enemy')u.hp=0;if(outcome==='defeat'&&u.id==='lilia')u.hp=0;}battle.phase=outcome;render();},snapshot:()=>({attackVideo:view.attackVideo.snapshot(),walkVideo:view.walkVideo.snapshot(),focus:view.focusId,bgm:bgm.snapshot(),round:battle.round,phase:battle.phase,busy,returnPlaying,dinnerCompleted,pan:{...view.pan},attackPreview:view.attackPreview(battle),motion:view.motion,units:battle.units.map(u=>({...u,screen:view.viewportPoint(u)})),selected:battle.selectedUnitId,command:battle.activeCommand,preview:preview?.id,badges:[...view.handles].map(([id,h])=>({id,x:h.hp.x,y:h.hp.y,iconWidth:h.hp.children[2].getBounds().width})),pendingMove:battle.pendingMove,skillUses:battle.skillUses,reachable:battle.selected?[...battle.range(battle.selected).keys()]:[],map:battle.map.map(t=>({...t,screen:view.viewportPoint(t)}))})}});
 }
 void boot().catch(e=>{console.error(e);notify('戦場の読込に失敗しました。再読込してください。')});


// Opt-in comparison controls invoke the same selection, movement and undo as normal play.
if(new URLSearchParams(location.search).get('video-poc')==='1'){
 const panel=document.createElement('div');panel.id='walk-video-poc';panel.style.cssText='position:fixed;top:125px;left:90px;z-index:100;background:#172537ee;color:#fff0ce;padding:12px;border:1px solid #d7b775;border-radius:8px;font:14px sans-serif;';
 panel.innerHTML='<b>歩行動画 比較</b><br><button id="walk-video-toggle"></button> <button id="walk-video-demo">4方向比較デモ</button><p id="walk-video-status">描画のみ切替・通常の移動と取消を使用</p>';document.body.append(panel);
 const toggle=panel.querySelector<HTMLButtonElement>('#walk-video-toggle')!,demo=panel.querySelector<HTMLButtonElement>('#walk-video-demo')!,label=panel.querySelector<HTMLElement>('#walk-video-status')!;
 if(new URLSearchParams(location.search).get('party-video')==='1'&&new URLSearchParams(location.search).get('debug')==='1')label.textContent='比較専用配置・通常の移動と取消を使用';
 const refresh=()=>toggle.textContent=view.walkVideo.enabled?'動画 ON':'従来駒絵 ON';refresh();
 toggle.onclick=()=>{if(busy)return;view.walkVideo.setEnabled(!view.walkVideo.enabled);refresh();};
 demo.onclick=async()=>{if(busy||battle.phase!=='ally')return;demo.disabled=toggle.disabled=true;const originalSpeed=speed;try{await select(new URLSearchParams(location.search).get('walk-unit')||'lilia');const actor=battle.selected;if(!actor||actor.acted)throw Error('選択したキャラが行動可能な状態で開始してください');speed=.65;for(const [name,dx,dy] of [['UP',0,-1],['DOWN',0,1],['LEFT',-1,0],['RIGHT',1,0]] as const){battle.activeCommand='move';const range=battle.range(actor);let destination:Pos|undefined;for(const length of [2,1]){const p={x:actor.x+dx*length,y:actor.y+dy*length},path=range.get(key(p));if(path&&path.length===length+1&&path.every((q,i)=>q.x===actor.x+dx*i&&q.y===actor.y+dy*i)){destination=p;break;}}if(!destination)throw Error(name+' に移動可能な空きマスがありません');label.textContent=name+'：'+(view.walkVideo.enabled?'動画':'従来駒絵');await cell(destination);await new Promise(r=>setTimeout(r,650));await rollback();await new Promise(r=>setTimeout(r,350));}label.textContent='完了：元のマスで待機';}catch(e){label.textContent=String(e);}finally{speed=originalSpeed;demo.disabled=toggle.disabled=false;render();}};
}
