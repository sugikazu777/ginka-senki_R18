import './returnMenu.css';
export type ReturnEventId='lilia-light'|'stage1-dinner'|'night-breeze'|'rosa-hair-ribbon'|'lilia-night-02';
export const returnEvents={
 'lilia-light':{title:'装備手入れ室（午後の回想）',after:'stage1-dinner',implemented:true},
 'stage1-dinner':{title:'いつもの食卓',after:'stage1-victory',implemented:true},
 'lilia-night-02':{title:'銀の肩書きを脱ぐ夜',after:'stage1-dinner',implemented:true},
 'night-breeze':{title:'夜風のいたずら',after:'stage1-dinner',implemented:false},
 'rosa-hair-ribbon':{title:'ローザのほどけた髪紐',after:'stage1-dinner',implemented:false}
} as const;
export type ReturnEventHandler=(fromTown?:boolean)=>Promise<boolean>;
const handlers=new Map<ReturnEventId,ReturnEventHandler>();
/** Register a future optional scene without changing battle code. Unimplemented events never launch. */
export function registerReturnEvent(id:ReturnEventId,handler:ReturnEventHandler){handlers.set(id,handler)}
export function availableReturnEvents(after:string){return (Object.keys(returnEvents) as ReturnEventId[]).filter(id=>returnEvents[id].after===after&&handlers.has(id))}
export const playLiliaLight=async(options?:import('../ep01/lilia-light').LiliaLightOptions)=>(await import('../ep01/lilia-light')).playLiliaLight(options);
registerReturnEvent('lilia-light',()=>playLiliaLight());
export const playLiliaPrivate=async()=>(await import('../ep01/lilia-private')).playLiliaPrivate();
registerReturnEvent('lilia-night-02',playLiliaPrivate);
export type Destination = {id:string;place:string;requires?:string;play:()=>Promise<boolean>};
export function afterDinnerMenu(){
 // 私室は ?private=1 の時だけ行き先に出す
 const privateRoom=new URLSearchParams(location.search).get('private')==='1';
 return chooseDestination(availableReturnEvents('stage1-dinner').filter(id=>privateRoom||id!=='lilia-night-02').map(id=>({
  id,place:id==='lilia-night-02'?'リリアの私室':returnEvents[id].title,play:()=>handlers.get(id)!(true)
 })));
}
export async function chooseDestination(destinations:Destination[],visited:string[]=[],onVisit:()=>void=()=>{}):Promise<void>{
 let failed=false;
 for(;;){
  const dialog=document.createElement('dialog');
  dialog.className='berna-return';
  dialog.setAttribute('aria-labelledby','berna-return-title');
  dialog.innerHTML='<p>ベルナ · 銀の小鹿亭</p><h2 id="berna-return-title">夕食後の行き先</h2>';
  const select=await new Promise<Destination|null>(resolve=>{
   for(const destination of destinations){
    if(destination.requires&&!visited.includes(destination.requires))continue;
    const button=document.createElement('button');button.textContent=destination.place+(visited.includes(destination.id)?'　訪問済み':'');
    button.disabled=visited.includes(destination.id);
    button.onclick=()=>resolve(destination);dialog.append(button);
   }
   if(failed){const message=document.createElement('p');message.setAttribute('role','alert');message.textContent='イベントを開けませんでした。もう一度選んでください。';dialog.append(message)}
   const leave=document.createElement('button');leave.textContent='今日は休む';leave.onclick=()=>resolve(null);dialog.append(leave);
   dialog.oncancel=e=>{e.preventDefault();resolve(null)};document.body.append(dialog);dialog.showModal();
  });
  dialog.remove();if(!select)return;
  failed=false;
  try{if(await select.play()){visited.push(select.id);onVisit()}}catch(error){failed=true;console.error(error)}
 }
}
export async function playReturnEvent(id:ReturnEventId,outcome:string):Promise<boolean>{
 if(outcome!=='victory')return false;
 if(id!=='stage1-dinner')return handlers.get(id)?.()??false;
 const [{SpatialPlayer},{dinnerScene}]=await Promise.all([import('./spatial/player'),import('./spatial/dinner')]);
 const ending={...dinnerScene.ending!,continueLabel:'行き先を選ぶ'};
 const completed=await new Promise<boolean>(resolve=>{new SpatialPlayer({...dinnerScene,ending},{readingLabel:'第一話　夕食',onClose:()=>resolve(false),onContinue:()=>resolve(true)})});
 if(completed)await afterDinnerMenu();
 return completed;
}
