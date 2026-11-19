export type ReturnEventId='stage1-dinner'|'night-breeze'|'celia-hair-ribbon';
export const returnEvents={
 'stage1-dinner':{title:'いつもの食卓',after:'stage1-victory',implemented:true},
 'night-breeze':{title:'夜風のいたずら',after:'stage1-dinner',implemented:false},
 'celia-hair-ribbon':{title:'セリアのほどけた髪紐',after:'stage1-dinner',implemented:false}
} as const;
export type ReturnEventHandler=()=>Promise<boolean>;
const handlers=new Map<ReturnEventId,ReturnEventHandler>();
/** Register a future optional scene without changing battle code. Unimplemented events never launch. */
export function registerReturnEvent(id:ReturnEventId,handler:ReturnEventHandler){handlers.set(id,handler)}
export function availableReturnEvents(after:string){return (Object.keys(returnEvents) as ReturnEventId[]).filter(id=>returnEvents[id].after===after&&handlers.has(id))}
export async function playReturnEvent(id:ReturnEventId,outcome:string):Promise<boolean>{
 if(outcome!=='victory')return false;
 if(id!=='stage1-dinner')return handlers.get(id)?.()??false;
 const [{SpatialPlayer},{dinnerScene}]=await Promise.all([import('./spatial/player'),import('./spatial/dinner')]);
 return new Promise(resolve=>{new SpatialPlayer(dinnerScene,{onClose:()=>resolve(false),onContinue:()=>resolve(true)})});
}
