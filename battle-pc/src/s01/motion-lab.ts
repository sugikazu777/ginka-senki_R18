import {Battlefield} from './renderer';
import {StageOne} from './battle';
const $=(id:string)=>document.getElementById(id)!;
const view=new Battlefield(),battle=new StageOne();let busy=false,hits=0;
let samples:{busy:boolean;hits:number;motion:typeof view.motion}[]=[];
// Record poses on the animation clock, so QA does not miss them between polls.
const setPose=view.setPose.bind(view);view.setPose=(id,pose)=>{setPose(id,pose);if(busy)samples.push({busy,hits,motion:view.motion})};
const allies=battle.units.filter(u=>u.team==='ally');
$('character').innerHTML=allies.map(u=>`<option value="${u.id}">${u.name}</option>`).join('');
const actor=()=>allies.find(u=>u.id===( $('character') as HTMLSelectElement).value)!;
const targetPos=()=>({x:5,y:($('direction') as HTMLSelectElement).value==='left'?8:6});
const target=battle.units.find(u=>u.team==='enemy')!;
function setup(){view.clearMotion();for(const u of battle.units)u.joined=false;const u=actor();Object.assign(u,{joined:true,hp:u.maxHp,acted:false,x:5,y:7});Object.assign(target,{joined:true,hp:target.maxHp,acted:false,...targetPos()});battle.selectedUnitId=u.id;battle.activeCommand=null;view.build(battle);view.setPose(u.id,{pos:{x:u.x,y:u.y},frame:8,left:($('direction') as HTMLSelectElement).value==='left'});view.draw(battle);$('status').textContent=`${u.name}：待機`;lock(false)}
function lock(value:boolean){busy=value;for(const el of Array.from(document.querySelectorAll<HTMLButtonElement|HTMLSelectElement>('button,select')))el.disabled=value;($('heal') as HTMLButtonElement).disabled=value||actor().id!=='elis'}
async function run(kind:'walk'|'attack'|'heal'){
 if(busy)return;setup();samples=[];lock(true);const u=actor();$('status').textContent=`${u.name}：${{walk:'歩行',attack:'攻撃',heal:'回復'}[kind]}`;
 let victim=target;
 if(kind==='heal'){target.joined=false;victim=allies.find(u=>u.id==='fiona')!;Object.assign(victim,{joined:true,...targetPos(),hp:victim.maxHp-12,acted:false});view.draw(battle)}
 try{if(kind==='walk')await view.walk(u,[{x:5,y:7},{x:5,y:8},{x:4,y:8},{x:4,y:7},{x:5,y:7}]);
 else await view.attack(u,victim,kind==='heal',()=>{hits++;victim.hp+=kind==='heal'?12:-8;view.impact={pos:victim,text:kind==='heal'?'+12':'−8'};view.draw(battle)});
 }finally{view.impact=null;lock(false);view.draw(battle);$('status').textContent=`${u.name}：完了`}
}
view.speed=()=>Number(($('speed') as HTMLSelectElement).value);
$('character').onchange=setup;$('direction').onchange=setup;for(const kind of ['walk','attack','heal'] as const)$(kind).onclick=()=>void run(kind);
async function boot(){await view.init($('map'));setup();Object.assign(window,{s01MotionLab:{snapshot:()=>({busy,hits,id:actor().id,motion:view.motion}),samples:()=>samples}})}
void boot();
