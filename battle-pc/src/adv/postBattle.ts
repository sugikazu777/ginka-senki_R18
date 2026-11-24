export type ReturnEventId='stage1-dinner'|'night-breeze'|'celia-hair-ribbon'|'lilia-night-02';
export const returnEvents={
 'stage1-dinner':{title:'いつもの食卓',after:'stage1-victory',implemented:true},
 'lilia-night-02':{title:'銀の肩書きを脱ぐ夜',after:'stage1-dinner',implemented:true},
 'night-breeze':{title:'夜風のいたずら',after:'stage1-dinner',implemented:false},
 'celia-hair-ribbon':{title:'セリアのほどけた髪紐',after:'stage1-dinner',implemented:false}
} as const;
export type ReturnEventHandler=()=>Promise<boolean>;
const handlers=new Map<ReturnEventId,ReturnEventHandler>();
/** Register a future optional scene without changing battle code. Unimplemented events never launch. */
export function registerReturnEvent(id:ReturnEventId,handler:ReturnEventHandler){handlers.set(id,handler)}
export function availableReturnEvents(after:string){return (Object.keys(returnEvents) as ReturnEventId[]).filter(id=>returnEvents[id].after===after&&handlers.has(id))}
registerReturnEvent('lilia-night-02',async()=>(await import('./night/player')).playNightScene());
export async function afterDinnerMenu():Promise<void>{
 for(;;){
  const dialog=document.createElement('dialog');
  dialog.setAttribute('aria-label','夕食後のイベント選択');
  dialog.innerHTML='<h2>夕食後のひととき</h2>';
  const select=await new Promise<ReturnEventId|null>(resolve=>{
   for(const id of availableReturnEvents('stage1-dinner')){
    const button=document.createElement('button');button.textContent=returnEvents[id].title;
    button.onclick=()=>resolve(id);dialog.append(button);
   }
   const leave=document.createElement('button');leave.textContent='終了';leave.onclick=()=>resolve(null);dialog.append(leave);
   dialog.oncancel=e=>{e.preventDefault();resolve(null)};document.body.append(dialog);dialog.showModal();
  });
  dialog.remove();if(!select)return;await playReturnEvent(select,'victory');
 }
}
export async function playReturnEvent(id:ReturnEventId,outcome:string):Promise<boolean>{
 if(outcome!=='victory')return false;
 if(id!=='stage1-dinner')return handlers.get(id)?.()??false;
 const [{SpatialPlayer},{dinnerScene}]=await Promise.all([import('./spatial/player'),import('./spatial/dinner')]);
 const ending={...dinnerScene.ending!,continueLabel:'夕食後のイベント選択へ'};
 const completed=await new Promise<boolean>(resolve=>{new SpatialPlayer({...dinnerScene,ending},{onClose:()=>resolve(false),onContinue:()=>resolve(true)})});
 if(completed)await afterDinnerMenu();
 return completed;
}
