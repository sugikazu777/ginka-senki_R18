import sixVoiceManifest from '../../../assets/audio/voices/dinner-six-v1/manifest.json';
import dinnerMusic from '../../../assets/audio/music/inn/dinner-yue2-full/song.mp3?url';
import voiceManifest from '../../../assets/audio/voices/dinner-v1/manifest.json';
import type {SpatialScene,Beat,Cue} from './types';
import {dinnerScene as v2} from './dinnerV2';
import dinnerBackground from '../../../assets/images/backgrounds/silver-fawn-inn/dining-night-six-hd.webp?url';
import {cameraWide,cameraFocusTwo,characterPerform as act,characterLookAt as look} from './presets';
const cue=(action:Cue['action'],at=0):Cue=>({at,action});
const sound=(value:string,at=0)=>cue({type:'sound',value},at);
const voiceFiles=import.meta.glob('../../../assets/audio/voices/dinner-v1/*.wav',{eager:true,query:'?url',import:'default'}) as Record<string,string>;
const sixVoiceFiles=import.meta.glob('../../../assets/audio/voices/dinner-six-v1/*.wav',{eager:true,query:'?url',import:'default'}) as Record<string,string>;
const groups:Record<number,string[]>={1:['fiona','mina','serena','elis','lilia','celia','landlady'],2:['fiona','mina'],3:['elis','serena'],4:['lilia','celia'],5:['fiona','mina','serena','elis','lilia','celia']};
/** V3 refines dining rhythms and the silent emotional arc; dialogue and V2 are preserved. */
export const dinnerScene:SpatialScene={...v2,music:dinnerMusic,background:dinnerBackground,layout:"dinner-illustration",
 steam:{x:29,y:50,depth:80},extraSteam:[{x:46,y:49,depth:80},{x:64,y:49,depth:80}],
 actors:v2.actors.map(a=>a.id==='lilia'?{...a,initialPerformance:'share'}:a),
 beats:v2.beats.map(b=>{
  const beat:Beat={...b,focusIds:groups[b.group??1],actions:[...b.actions]};
  if(b.id==='homecoming')beat.actions.push(act('serena','cup',400),act('celia','cup',850),act('elis','eat',1100),act('serena','lower',1900));
  if(b.id==='gift')beat.actions.push(act('mina','rest',400),act('fiona','lower',150),sound('spoon',200),act('celia','listen',650));
  if(b.id==='fiona-delight')beat.actions=[act('fiona','watch'),act('fiona','eat',750),sound('spoon',850),act('fiona','bashful',1600)];
  if(b.id==='mina-tease')beat.actions=[cameraFocusTwo('fiona','mina',1.23,1500),...b.actions.filter(c=>c.action.type!=='cameraFocus')];
  if(b.id==='fiona-shy')beat.actions.push(act('mina','inspect',300),act('fiona','lower',1700),sound('spoon',1800));
  if(b.id==='mina-laugh')beat.actions.push(act('fiona','cup',1900));
  if(b.id==='elis-lulu')beat.actions=[cameraFocusTwo('serena','elis',1.16,1600),...b.actions.filter(c=>c.action.type!=='cameraFocus'),act('serena','lower',600),sound('spoon',700)];
  if(b.id==='serena-concern')beat.actions.push(act('elis','lulu-calm',2600));
  if(b.id==='lilia-tomorrow'){beat.focusIds=['lilia','serena','celia'];beat.actions.push(act('serena','cup',2600));}
  if(b.id==='celia-before')beat.actions=[cameraFocusTwo('lilia','celia',1.20,1500),...b.actions.filter(c=>c.action.type!=='cameraFocus'),act('lilia','straight',250)];
  if(b.id==='lilia-relief'){
   beat.duration=5800;
   beat.actions=[act('lilia','watchLeft'),look('lilia','fiona'),act('mina','laugh',100),act('fiona','laugh',300),
    cue({type:'cameraFocus',ids:['lilia','celia'],zoom:1.25,duration:1900},200),
    act('lilia','watchCenter',1250),look('lilia','serena',1250),act('serena','smile',1450),act('elis','lulu-calm',1650),
    act('lilia','straight',2350),look('lilia','elis',2350),
    act('celia','listen',2500),look('celia','lilia',2500),
    act('lilia','relief',3250),cue({type:'bgm',level:1},2900),
    act('celia','smile',3700),act('lilia','share',4200),look('lilia','celia',4200),
    act('mina','rest',4750),act('fiona','lower',4900)];
  }
  if(b.id==='home'){
   beat.duration=8400;
   beat.actions=[cameraWide(2400),act('celia','cup',300),act('fiona','eat',650),act('mina','sip',900),
    act('serena','eat',1250),act('elis','eat',1650),sound('spoon',1750),
    act('celia','smile',2250),act('mina','rest',2500),sound('cup',2600),
    act('fiona','lower',3000),sound('spoon',3100),act('elis','lulu-calm',3450),
    act('lilia','watchCenter',3650),act('lilia','share',4450),act('fiona','cup',4650),
    cue({type:'fade',opacity:1,duration:2600},5700),cue({type:'bgm',level:.3},6000)];
  }
  const clip=voiceManifest[b.id as keyof typeof voiceManifest];if(clip)beat.voice={src:voiceFiles[`../../../assets/audio/voices/dinner-v1/${clip.file}`],durationMs:clip.durationMs};
  const sixClip=sixVoiceManifest[b.id as keyof typeof sixVoiceManifest];if(sixClip)beat.voice={src:sixVoiceFiles[`../../../assets/audio/voices/dinner-six-v1/${sixClip.file}`],durationMs:sixClip.durationMs};
  return beat;
 })
};
