export function toolbar(){
 const buttons=[['back','戻る'],['auto','オート：切'],['log','履歴'],['skip','スキップ'],['sound','音：入'],['view','画像を鑑賞']];
 return '<span>左クリックで次へ ／ 右クリックで戻る</span>'+buttons.map(([key,text])=>
  '<button type="button" data-spatial="'+key+'"'+(['auto','skip','sound'].includes(key)?' aria-pressed="false"':'')+'>'+text+'</button>'
 ).join('');
}
export function installNavigation(root:HTMLElement,next:()=>void,back:()=>void,stop:()=>void){
 const view=root.querySelector<HTMLButtonElement>('[data-spatial=view]')!;
 function restore(){root.removeAttribute('data-art-view');view.textContent=root.classList.contains('reading-ui')?'絵のみ':'画像を鑑賞';root.focus()}
 view.onclick=()=>{
  stop();root.setAttribute('data-art-view','');view.textContent='ボタン表示';root.focus();
 };
 root.addEventListener('click',e=>{
  if(e.button!==0)return;
  if(root.hasAttribute('data-art-view')){e.preventDefault();e.stopPropagation();restore();return}
  if((e.target as Element).closest('nav,dialog,[role=dialog],.spatial-end,.spatial-loading'))return;
  next();
 },true);
 root.addEventListener('contextmenu',e=>{
  e.preventDefault();
  if(root.querySelector('dialog[open]'))return;
  if(root.hasAttribute('data-art-view'))restore();else back();
 });
 root.addEventListener('keydown',e=>{
  if(!root.hasAttribute('data-art-view'))return;
  e.stopPropagation();
  if(['Escape','Enter',' '].includes(e.key)){e.preventDefault();restore()}
 });
}
