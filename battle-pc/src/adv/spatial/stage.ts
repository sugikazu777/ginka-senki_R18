import type {ActorSpec,Expression,Facing,Pose} from './types';
type Motion={fromX:number;fromY:number;x:number;y:number;duration:number;elapsed:number;exit?:boolean};
type Camera={x:number;y:number;zoom:number};
type Actor=ActorSpec & {el:HTMLElement;sprite:HTMLElement;expression:Expression;pose:Pose;posture:'sit'|'stand';performance?:string;performanceStart?:number;lean:number;gesture?:{from:number;to:number;elapsed:number;duration:number;react?:boolean};motion?:Motion};
/** Percent-based floor coordinates. One persistent actor node per character, with an atlas, not a portrait replacement. */
export class SpatialStage{
 readonly actors=new Map<string,Actor>();
 private camera={x:50,y:50,zoom:1};
 private cameraMotion?:{from:Camera;to:Camera;duration:number;elapsed:number};
 private time=0;
 constructor(readonly world:HTMLElement,readonly specs:ActorSpec[],readonly reduced=false){
  for(const s of specs){const el=document.createElement('div');el.className='spatial-actor';el.dataset.actor=s.id;el.setAttribute('role','img');el.setAttribute('aria-label',s.name);el.style.height=`${s.height}%`;el.innerHTML='<i class="spatial-shadow"></i><div class="spatial-sprite"></div>';const sprite=el.lastElementChild as HTMLElement;sprite.style.backgroundImage=`url("${s.atlas}")`;world.append(el);this.actors.set(s.id,{...s,el,sprite,expression:'smile',pose:'stand',posture:'stand',lean:0});}
  this.reset();
 }
 reset(){this.camera={x:50,y:50,zoom:1};this.cameraMotion=undefined;for(const s of this.specs){const a=this.actors.get(s.id)!;Object.assign(a,s,{motion:undefined,gesture:undefined,performance:undefined,lean:0,posture:'stand',pose:'stand',expression:'smile'});a.el.hidden=s.visible===false;if(s.initialPerformance)this.perform(s.id,s.initialPerformance);}this.update(0)}
 placeCharacter(id:string,x:number,y:number,facing:Facing){const a=this.get(id);a.x=x;a.y=y;a.facing=facing;a.motion=undefined;a.el.hidden=false;this.render(a)}
 moveCharacter(id:string,x:number,y:number,duration:number){const a=this.get(id);if(a.posture==='sit')return false;a.performance=undefined;a.facing=x<a.x?'left':x>a.x?'right':a.facing;a.motion={fromX:a.x,fromY:a.y,x,y,duration:this.reduced?0:duration,elapsed:0};a.pose='walk';return true}
 enterCharacter(id:string,from:{x:number;y:number},to:{x:number;y:number},duration:number){this.placeCharacter(id,from.x,from.y,to.x<from.x?'left':'right');this.moveCharacter(id,to.x,to.y,duration)}
 exitCharacter(id:string,to:{x:number;y:number},duration:number,performance?:string){
  if(!this.moveCharacter(id,to.x,to.y,duration))return;
  const actor=this.get(id);actor.motion!.exit=true;
  if(performance&&actor.performances?.[performance]){actor.performance=performance;actor.performanceStart=this.time}
 }
 setFacing(id:string,facing:Facing){this.get(id).facing=facing;this.render(this.get(id))}
 setExpression(id:string,expression:Expression){this.get(id).expression=expression;this.render(this.get(id))}
 setPose(id:string,pose:Pose){const a=this.get(id);if(a.posture==='sit'&&pose==='walk')return;a.pose=pose;this.render(a)}
 setFocus(id:string,on:boolean){this.get(id).el.classList.toggle('is-focus',on)}
 perform(id:string,key:string|null){const a=this.get(id);if(key===null){a.performance=undefined;return true}const p=a.performances?.[key];if(!p)return false;a.motion=undefined;a.pose='stand';a.performance=key;a.performanceStart=this.time;if(p.posture)a.posture=p.posture;if(p.facing)a.facing=p.facing;this.render(a);return true}
 lookAt(id:string,target:string){const a=this.get(id),b=this.get(target);this.setFacing(id,b.x<a.x?'left':'right');a.el.dataset.lookingAt=target}
 setPosture(id:string,posture:'sit'|'stand'){const a=this.get(id);if(posture==='sit'&&!a.actingAtlas)return false;a.motion=undefined;a.performance=undefined;a.pose='stand';a.posture=posture;this.render(a);return true}
 leanCharacter(id:string,amount:number,duration:number){const a=this.get(id);a.gesture={from:a.lean,to:amount,elapsed:0,duration:this.reduced?0:duration}}
 reactCharacter(id:string,duration:number){const a=this.get(id);a.gesture={from:a.lean,to:1.6,elapsed:0,duration:this.reduced?0:duration,react:true}}
 setCamera(x:number,y:number,zoom:number,duration:number){this.cameraMotion={from:{...this.camera},to:{x,y,zoom:Math.max(1,Math.min(1.45,zoom))},duration:this.reduced?0:duration,elapsed:0}}
 focusCharacter(id:string,zoom=1.4,duration=1400){const a=this.get(id);this.setCamera(a.x,a.y-a.height*.5,zoom,duration)}
 focusCharacters(ids:string[],zoom=1.35,duration=1500){if(ids.length)this.setCamera(ids.reduce((n,id)=>n+this.get(id).x,0)/ids.length,ids.reduce((n,id)=>{const a=this.get(id);return n+a.y-a.height*.5},0)/ids.length,zoom,duration)}
 finishMotions(){this.update(100000)}
 private get(id:string){const a=this.actors.get(id);if(!a)throw new Error(`Unknown spatial actor: ${id}`);return a}
 private render(a:Actor){
  a.el.style.left=`${a.x}%`;a.el.style.top=`${a.y}%`;a.el.style.zIndex=String(Math.round((a.layerDepth??a.y)*10));
  a.el.style.height=`${a.height*(a.depth?Math.max(.72,Math.min(1.08,1+(a.y-82)*.012)):1)}%`;
  // Native right-facing drawing; never mirror asymmetric hair flowers or clothes.
  let frame=a.pose==='walk'&&a.facing==='left'?3+Math.floor(this.time/260)%2:a.facing==='right'?2:a.pose==='lean'||a.expression==='bashful'?5:a.facing==='front'||a.expression==='calm'?0:1;
  if(a.pose==='walk'&&a.walkFrames){
   const frames=a.walkFrames[a.facing==='left'?'left':'right'];
   frame=frames[Math.floor((a.motion?.elapsed??this.time)/260)%frames.length];
  }
  let atlas=a.atlas;
  if(a.actingAtlas&&a.pose!=='walk'){atlas=a.actingAtlas;frame=a.posture==='sit'?(a.facing==='left'?4:3):a.facing==='left'?5:a.expression==='surprise'?1:a.expression==='bashful'?2:0}
  const performance=a.performance?a.performances?.[a.performance]:undefined;if(performance){atlas=performance.atlas;frame=performance.frame}a.el.dataset.performance=a.performance||'';
  const sequence=performance?.sequence;
  const columns=sequence?.columns??3, rows=sequence?.rows??2;
  if(sequence){
   const elapsed=this.time-(a.performanceStart??this.time);
   const step=Math.floor(Math.max(0,elapsed)*sequence.fps/1000);
   frame+=this.reduced?sequence.frames-1:a.motion?.exit?step%sequence.frames:Math.min(sequence.frames-1,step);
  }
  a.sprite.style.backgroundSize=sequence?`${columns*100}% ${rows*100}%`:'';
  const standing=a.standingImage&&!performance&&a.pose!=='walk'&&a.posture==='stand'?(a.facing==='right'?a.rightStandingImage??a.standingImage:a.standingImage):undefined;
  if(standing)a.sprite.style.backgroundSize='100% 100%';
  a.sprite.style.backgroundImage=`url("${standing??atlas}")`;a.sprite.style.backgroundPosition=standing?'center':`${(frame%columns)*100/Math.max(1,columns-1)}% ${Math.floor(frame/columns)*100/Math.max(1,rows-1)}%`;a.sprite.style.transform=`rotate(${a.lean*(a.facing==='left'?-1:1)}deg)`;
  a.el.dataset.facing=a.facing;a.el.dataset.pose=a.pose;a.el.dataset.posture=a.posture;a.el.dataset.expression=a.expression;a.el.dataset.frame=String(frame);
 }
 update(dt:number){
  this.time+=dt;
  for(const a of this.actors.values()){const m=a.motion;if(m){m.elapsed+=dt;const t=m.duration?Math.min(1,m.elapsed/m.duration):1;a.x=m.fromX+(m.x-m.fromX)*t;a.y=m.fromY+(m.y-m.fromY)*t;if(t===1){if(m.exit){a.el.hidden=true;a.performance=undefined}a.motion=undefined;a.pose='stand'}}const g=a.gesture;if(g){g.elapsed+=dt;const t=g.duration?Math.min(1,g.elapsed/g.duration):1;a.lean=g.react?g.from+Math.sin(t*Math.PI*2)*g.to:g.from+(g.to-g.from)*t*t*(3-2*t);if(t===1)a.gesture=undefined}this.render(a)}
  const m=this.cameraMotion;if(m){m.elapsed+=dt;const t=m.duration?Math.min(1,m.elapsed/m.duration):1,e=t*t*(3-2*t);for(const k of ['x','y','zoom'] as const)this.camera[k]=m.from[k]+(m.to[k]-m.from[k])*e;if(t===1)this.cameraMotion=undefined;}
  // Limit the pan to the overscan supplied by zoom: no exposed edge or side bars.
  const z=this.camera.zoom,limit=(z-1)*50,px=Math.max(-limit,Math.min(limit,(50-this.camera.x)*z)),py=Math.max(-limit,Math.min(limit,(50-this.camera.y)*z));
  this.world.style.transform=`translate(${px}%,${py}%) scale(${z})`;
  this.world.dataset.zoom=String(z);
 }
}

