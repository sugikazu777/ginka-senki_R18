// Normalized bounds in each source illustration, split into head and body areas.
// The dialogue positioning actor may be offscreen during these painted shots.
type Bounds = [number, number, number, number];
const regions: Record<string, Bounds[]> = {
 gauntlet: [[.16,.15,.98,.76]], tea: [[.31,.20,.42,.50],[.23,.46,.43,.98]],
 hands: [[.06,.32,.92,.76]], portrait: [[.32,0,.68,.59],[.23,.53,.78,1]],
 kiss: [[.30,.02,.60,.56],[.23,.52,.74,1]],
 bedtalk: [[.55,.14,.69,.43],[.48,.40,.71,.72],[.47,.69,.62,.95]],
 silverHair: [[.30,0,.65,.55],[.27,.49,.84,1]],
 topless: [[.28,0,.65,.56],[.24,.49,.86,1]],
 touch: [[.29,0,.60,.44],[.25,.39,.74,.73],[.13,.68,.94,1]],
 after: [[.21,.20,.42,.49],[.23,.40,.79,.77],[.56,.66,.96,.99]],
};
function overlapsFigure(image: HTMLImageElement, box: DOMRect) {
 const bounds = regions[image.dataset.layer ?? ''];
 if (!bounds || !image.naturalWidth || !box.width || !box.height) return false;
 const frame = image.getBoundingClientRect();
 // Scene layers use object-fit: cover and centered object-position.
 const scale = Math.max(frame.width/image.naturalWidth, frame.height/image.naturalHeight);
 const width=image.naturalWidth*scale, height=image.naturalHeight*scale;
 const x=frame.left+(frame.width-width)/2, y=frame.top+(frame.height-height)/2;
 return bounds.some(([left,top,right,bottom])=>box.right>x+left*width && box.left<x+right*width &&
  box.bottom>y+top*height && box.top<y+bottom*height);
}

export function installOverlapTrial(doc: Document) {
 const root = doc.querySelector<HTMLElement>('.episode-night');
 const toolbar = root?.querySelector('.spatial-toolbar');
 const win = doc.defaultView;
 if (!root || !toolbar || !win) return;
 const style = doc.createElement('style');
 style.textContent = `
 .episode-night .spatial-dialogue[data-overlap],.episode-night .spatial-previous[data-overlap]{
   background:rgba(22,38,49,.52)!important;backdrop-filter:none;-webkit-backdrop-filter:none;
   text-shadow:0 1px 3px #101720,0 0 3px #101720}
 .episode-night .spatial-dialogue[data-overlap]:after{background:rgba(22,38,49,.52)}
 `;
 doc.head.append(style);
 const button = doc.createElement('button');
 button.type = 'button';
 toolbar.prepend(button);
 let enabled = true;
 function label() {
  button.textContent = enabled ? '重なり透過：入' : '重なり透過：切';
  button.setAttribute('aria-pressed', String(enabled));
 }
 label();
 const boxes = Array.from(root.querySelectorAll<HTMLElement>('.spatial-dialogue,.spatial-previous'));
 function refresh() {
  const layer = root!.querySelector<HTMLImageElement>('.spatial-scene-layer:not([hidden])');
  for (const box of boxes) {
   const hit = enabled && !!layer && overlapsFigure(layer, box.getBoundingClientRect());
   box.toggleAttribute('data-overlap', hit);
  }
 }
 button.onclick = event => { event.stopPropagation(); enabled = !enabled; label(); refresh(); };
 let queued = false;
 function schedule() {
  if (queued) return;
  queued = true;
  win!.requestAnimationFrame(()=>{queued=false;refresh()});
 }
 const observer = new MutationObserver(schedule);
 observer.observe(root,{subtree:true,attributes:true,attributeFilter:['style','hidden','class']});
 const resize = new ResizeObserver(schedule);
 root.addEventListener('load',schedule,true);
 resize.observe(root);
 for(const box of boxes) resize.observe(box);
 win.addEventListener('pagehide',()=>{observer.disconnect();resize.disconnect()},{once:true});
 schedule();
}


