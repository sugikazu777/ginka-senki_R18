import {SpatialPlayer} from './spatial/player';
import {playFinale,playArrival} from './player';
import {actor,episodeOneScene} from '../ep01/story';
import {innScene} from '../ep01/inn';
import {makeScene} from '../ep02/scene';
import oldFieldMina from '../../assets/images/characters/mina/standing/mina-full-body.png?url';
import '../ep02/style.css';
import oldLilia from '../../assets/images/characters/lilia/actions/ep01-lilia-emotion.webp?url';
import oldMina from '../../assets/images/characters/mina/actions/ep01-mina-emotion.webp?url';

import liliaArmor from '../../assets/images/characters/lilia/actions/ep01-inn-road-armored.webp?url';
import minaArmor from '../../assets/images/characters/mina/actions/ep01-inn-road-armored.webp?url';
import command from '../../assets/review/ep01/standing/lilia-armored-serious.webp?url';
import answer from '../../assets/review/ep01/standing/mina-armored-smile.webp?url';

import oldFieldLilia from '../../assets/images/characters/lilia/standing/lilia-full-body.png?url';
import relaxedCommand from '../../assets/review/ep01/standing/lilia-armored-front-relaxed.webp?url';
import {liliaArmoredStanding as swordCommand,liliaCommand as detailedCommand} from './data';
import previousForestMina from '../../assets/images/characters/mina/standing/ep01-inn-armored-neutral.webp?url';
import detailedAnswer from '../../assets/review/ep01/standing/mina-armored-smile-detail.webp?url';

import {dinnerScene} from './spatial/dinner';
import originalBandage from '../../assets/images/characters/lilia/actions/lilia-bandaged.webp?url';
import originalTeaLilia from '../../assets/images/characters/lilia/actions/lilia-seated.webp?url';
import originalTeaMina from '../../assets/images/characters/mina/actions/mina-seated.webp?url';
import originalThanksLilia from '../../assets/images/characters/lilia/standing/ep01-lilia-conversation.webp?url';
import originalThanksMina from '../../assets/images/characters/mina/standing/ep01-mina-conversation.webp?url';
import originalRelief from '../../assets/images/collections/inn-dining/lilia-reaction/lilia-relief.png?url';

const originals:Record<string,[string,string][]> = {
  healed:[['lilia-bandaged-revised',originalBandage]],
  tea:[['lilia-seated-revised',originalTeaLilia],['mina-seated-revised',originalTeaMina]],
  thanks:[['ep01-lilia-conversation-revised',originalThanksLilia],['ep01-mina-conversation-revised',originalThanksMina]],
  relief:[['lilia-relief-revised',originalRelief]]
};
type ActingPair = [beat:string,lilia:number,mina?:number];
const acting:Record<string,ActingPair[]> = {
  meeting:[['s03-07',0,0],['s03-09',0,0],['s03-10',0,1],['s03-11',1,1],['s03-12',1,3]],
  hanna:[['s02-02',0],['s02-03',0],['s02-04',4],['s02-05',4],['s02-06',0],['s02-07',1]],
  morning:[['ep02-87',0],['ep02-93',0,1],['ep02-97',1,1],['ep02-101',1,2],['ep02-105',1,1]],
  thanks:[['s05-07',1,0],['s05-08',1,3],['s05-09',1,0]],
};
function candidateStyle(scene:string, detailed=false){
  if(scene==='order'||scene==='field'){
    return [['lilia',detailed && scene==='order'?detailedCommand:command],['mina',detailed && scene==='field'?detailedAnswer:answer]].map(([id,url])=>
      `.adv-actor[data-character="${id}"]{content:url("${url}")}`).join('');
  }
  return (acting[scene]??[]).flatMap(([beat,lilia,mina])=>
    [lilia,mina].flatMap((frame,i)=>frame===undefined?[]:[
      `[data-beat="${beat}"] [data-actor="${i?'mina':'lilia'}"] .spatial-sprite{
        background-image:url("${i?minaArmor:liliaArmor}")!important;background-size:300% 200%!important;
        background-position:${frame%3*50}% ${Math.floor(frame/3)*100}%!important}`
    ])).join('');
}

export function openStandingReview() {
  const scenes = [['letter','紹介状'],['forest','倒木の奥'],['arrival','ローザ合流'],['meeting','第一話・自己紹介'],['hanna','第一話・ハンナの依頼'],['morning','第二話・朝の再会'],['order','銀狼編・出動の決断'],['field','銀狼編・東の畑'],['thanks','第一話・援護への感謝'],['healed','第二話・手当て後'],['tea','第二話・裏軒のお茶'],['relief','銀狼編・食卓の安堵']];
  const requested = new URLSearchParams(location.search).get('scene');
  const scene = scenes.find(([id])=>id===requested)?.[0] ?? 'letter';
  document.querySelector<HTMLElement>('#chapter-title')!.hidden=true;
  const panel=document.createElement('nav');
  panel.setAttribute('aria-label','立ち絵比較');
  panel.style.cssText='position:fixed;top:8px;left:50%;transform:translateX(-50%);z-index:2147483647;background:#182633ed;padding:5px;display:flex;gap:4px;color:white;border-radius:5px';
  const select=document.createElement('select');
  select.setAttribute('aria-label','比較場面');
  for(const [id,label] of scenes) select.add(new Option(label,id));
  select.value=scene;
  select.onchange=()=>location.assign('?preview=standing-review&scene='+select.value);
  panel.append(select);
  const override=document.createElement('style');
  document.head.append(override);
  const rules=['lilia','mina'].map(id=>{
    const old=scene==='letter'?(id==='lilia'?oldLilia:oldMina):id==='lilia'?oldFieldLilia:oldFieldMina;
    return scene==='arrival'
      ? `.adv-actor[data-character="${id}"]{content:url("${old}")}`
      : `.spatial-actor[data-actor="${id}"] .spatial-sprite{background-image:url("${old}")!important}`;
  }).join('\n');
  const labels=['変更前','変更後'];
  if(scene==='forest') {
    labels[1]='前回採用版';
    labels.push('ミーナ正面・弓（採用版）');
  }
  if(scene==='field') labels.push('ミーナ高精細');
  if(scene==='order') labels.push('リリア高精細（採用版）','正面・自然立ち','正面・剣を持つ');
  const buttons=labels.map((label,index)=>{
    const button=document.createElement('button');
    button.textContent=label;
    button.onclick=()=>show(index);
    panel.append(button);
    return button;
  });
  function show(index:number){
    const existing=['letter','forest','arrival'].includes(scene);
    if(originals[scene]){
      override.textContent=index===0?originals[scene].map(([stem,url])=>
        `.spatial-sprite[style*="${stem}"]{background-image:url("${url}")!important}`).join(''):'';
    }else if(scene==='forest' && index===1){
      override.textContent=`.spatial-actor[data-actor="mina"] .spatial-sprite{background-image:url("${previousForestMina}")!important}`;
    }else if(scene==='order' && (index===3 || index===4)){
      override.textContent=`.adv-actor[data-character="lilia"]{content:url("${index===4?swordCommand:relaxedCommand}")}`;
    }else if(scene==='order' && index===0){
      override.textContent=`.adv-actor[data-character="lilia"]{content:url("${oldFieldLilia}")}`;
    }else override.textContent=existing?(index===0?rules:''):(index>0?candidateStyle(scene,index===2):'');
    buttons.forEach((b,i)=>{b.setAttribute('aria-pressed',String(i===index));b.style.background=i===index?'#f7d798':'#eee';b.style.color='#17212a'});
  }
  show(scene==='order'?2:labels.length-1);
  document.body.append(panel);
  const close=()=>location.assign('./chapter01.html');
  if(scene==='arrival'){
    const label=document.createElement('label');
    label.textContent='ローザ ';
    const height=document.createElement('select');
    height.setAttribute('aria-label','ローザの立ち絵倍率');
    height.add(new Option('105%',''));
    height.add(new Option('110%（旧）','1.10'));
    const style=document.createElement('style');
    document.head.append(style);
    height.onchange=()=>{
      style.textContent=height.value?'.adv-actor[data-character="rosa"]{--standing-height:1.10!important}':'';
    };
    label.append(height);
    panel.append(label);
    void playArrival(3).then(close);
    return;
  }
  if(scene==='order'||scene==='field'){
    playFinale({entry:scene==='order'?'ch01-L140':'ch01-L184',name:localStorage.getItem('ginka.playerName')||'従者',arrival:true,onComplete:close});
    return;
  }
  if(scene==='healed'||scene==='tea'||scene==='relief'){
    const spec=scene==='relief'?dinnerScene:makeScene(scene==='tea'?6:5,true);
    const first=scene==='tea'?'ep02-730':scene==='relief'?'lilia-relief':'ep02-503';
    const player=new SpatialPlayer(spec,{readingLabel:false,startBeat:spec.beats.findIndex(b=>b.id===first),onClose:close,onContinue:close});
    if(scene!=='relief')player.root.classList.add('episode-two',scene==='tea'?'scene-6':'scene-5');
    return;
  }
  if(scene in acting){
    const chapterTwo=scene==='morning';
    const n=scene==='meeting'?3:scene==='thanks'?5:2;
    const spec=chapterTwo?makeScene(2,false):episodeOneScene(n);
    const first=scene==='meeting'?'s03-10':scene==='morning'?'ep02-97':acting[scene][0][0];
    const player=new SpatialPlayer(spec,{readingLabel:false,startBeat:spec.beats.findIndex(b=>b.id===first),onClose:close,onContinue:close});
    player.root.classList.add(...(chapterTwo?['episode-two','scene-2']:['episode-one','ep-scene-'+n]));
    if(scene==='thanks')player.root.querySelector('.spatial-world')!.after(player.root.querySelector('[data-layer=sunlit]')!);
    return;
  }
  const letter=scene==='letter';
  const spec=letter?innScene(3,actor):makeScene(3,false);
  const player=new SpatialPlayer(spec,{readingLabel:false,onClose:close,onContinue:close});
  player.root.classList.add(...(letter?['episode-one','ep-scene-10','inn-return']:['episode-two','scene-3']));
}

