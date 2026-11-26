import './bubbleLayout.css';
export type Subject={id:string;rect:DOMRect};
const clamp=(v:number,min:number,max:number)=>Math.max(min,Math.min(max,v));
function overlap(a:DOMRect,b:DOMRect){
 return Math.max(0,Math.min(a.right,b.right)-Math.max(a.left,b.left))*Math.max(0,Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top));
}
export function placeBubbles(root:HTMLElement,current:HTMLElement,previous:HTMLElement,subjects:Subject[],protectedAreas:DOMRect[]=[]){
 const frame=root.getBoundingClientRect();
 const header=root.querySelector('header')!.getBoundingClientRect();
 const toolbar=root.querySelector('.adv-toolbar,.spatial-toolbar')!.getBoundingClientRect();
 const top=header.bottom+10,bottom=toolbar.top-10;
 const wagon=['inn-02-02','inn-02-03'].includes(root.dataset.beat??'');
 const occupied:DOMRect[]=[];
 for(const box of [current,previous]){
  if(box.hidden)continue;
  const id=box.dataset.speaker,w=box.offsetWidth,h=box.offsetHeight;
  const rect=subjects.find(s=>s.id===id)?.rect;
  let anchor=rect?rect.x+rect.width/2:frame.left+frame.width/2;
  if(root.querySelector('[data-layer=dessert]:not([hidden])'))anchor=frame.left+frame.width*(id==='mina'?.7:.3);
  const leftAligned=!id||['player','attendant','youth'].includes(id);
  const x=clamp(wagon?frame.left+frame.width*.095:leftAligned?header.left:anchor-w/2,frame.left+8,frame.right-w-8);
  const foot=clamp((rect?.bottom??bottom)+10,top,bottom-h);
  const head=clamp((rect?.top??top)-h-10,top,bottom-h);
  const options=[{y:foot,tail:'up'},{y:head,tail:'down'}];
  const cost=(y:number)=>[...occupied,...protectedAreas].reduce((n,r)=>n+overlap(new DOMRect(x,y,w,h),r),0);
  let best=cost(head)<cost(foot)?options[1]:options[0];
  if(wagon)best=box===current?{y:bottom-h,tail:'up'}:{y:top,tail:'down'};
  const y=id?best.y:top;
  box.dataset.tail=id?best.tail:'';
  box.style.left=x-frame.left+'px';box.style.top=y-frame.top+'px';
  box.style.setProperty('--tail-x',clamp(leftAligned?w/2:anchor-x,16,w-16)+'px');
  occupied.push(new DOMRect(x,y,w,h));
 }
}
