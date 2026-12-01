import {enemyIdleArt} from './enemyArt';
import {standingHeightRatio} from '../characterHeight';
import {AttackVideo} from './attackVideo';
import {WalkVideo,type WalkDirection} from './walkVideo';
import {Application,Container,Graphics,Sprite,Assets,Text,Polygon,Texture,Rectangle,MeshPlane} from 'pixi.js';
import {type Pose,walkPose,walkStepMs,STEP_MS,ATTACK_MS,attackFrame,facing,timeline} from './motion';
import {detailedAtlas} from './detailTextures';
import {StageOne} from './battle';
import {key,distance,type Pos,type Unit} from './data';
import {fieldImage,unitImages,propImages,feet,emblems,iconAtlas,roleIcons,badgeIconAnchors,generatedTiles} from './art';
export {portraits} from './art';

// Presentation projection only. Rules and occupancy still use integer map cells.
import {CELL_X,CELL_Y,screen,groundPoint} from './projection';
export {CELL_X,CELL_Y,screen} from './projection';
export type FieldArt = {background:string; wolf:string; creatures:Record<string,string>; den:Pos; protectedUnits:readonly (Pos & {id:string;name:string;width:number})[]};
export class Battlefield {
 private readonly reviewEnemyId = new URLSearchParams(location.search).get('enemy-idle');
 constructor(private fieldArt?:FieldArt, private enemyRoster: Readonly<Record<string, {art: string; boss?: boolean}>> = {}){}
 walkVideo=new WalkVideo();attackVideo=new AttackVideo();private walkingId:string|null=null;private attackingId:string|null=null;private attackProgress=0;
 viewportWidth=1672;private ready=false;
 app=new Application();camera=new Container();pan:Pos={x:0,y:0};dragging=false;
 zoom=1;readonly minZoom=.8;readonly maxZoom=2;
 badgeMode:'gentle'|'fixed'|'map'='gentle';
 private get badgeScale(){
  if(this.badgeMode==='fixed')return 1/this.zoom;
  if(this.badgeMode==='map'||this.zoom<=1)return 1;
  const displayZoom=Math.min(1.5,1+(this.zoom-1)/2);
  return displayZoom/this.zoom;
 }
 refreshBadgeScale(){for(const {hp} of this.handles.values())hp.scale.set(this.badgeScale)}
 viewportPoint(p:Pos){const s=screen(p);return {x:this.camera.x+s.x*this.zoom,y:this.camera.y+s.y*this.zoom}}
 zoomAt(value:number,anchor:Pos={x:this.viewportWidth/2,y:355}){
  const next=Math.max(this.minZoom,Math.min(this.maxZoom,value));
  if(next===this.zoom)return;
  const ratio=next/this.zoom;this.zoom=next;this.refreshBadgeScale();
  this.panTo(this.pan.x*ratio+(anchor.x-this.viewportWidth/2)*(1-ratio),
   this.pan.y*ratio+(anchor.y-470.5)*(1-ratio));
 }
 setViewport(width:number){this.viewportWidth=width;if(this.ready){this.app.renderer.resize(width,941);this.panTo(this.pan.x,this.pan.y);if(this.battle)this.build(this.battle)}}
 onPan=()=>{};onRightClick=()=>{};
 panTo(x:number,y:number){
  const extra=Math.abs(this.zoom-1),limitX=(180+12*(CELL_X-72))*this.zoom+extra*this.viewportWidth/2,limitY=(120+14*(CELL_Y-32))*this.zoom+extra*470.5;
  this.pan={x:Math.max(-limitX,Math.min(limitX,x)),y:Math.max(-limitY,Math.min(limitY,y))};
  this.camera.scale.set(this.zoom);
  this.camera.position.set(this.viewportWidth/2-836*this.zoom+this.pan.x,470.5*(1-this.zoom)+this.pan.y);
  this.onPan();
 }
 focus(p:Pos){const s=this.viewportPoint(p);this.panTo(this.pan.x+Math.max(140,Math.min(this.viewportWidth-312,s.x))-s.x,this.pan.y+Math.max(210,Math.min(610,s.y))-s.y)}
 terrain=new Container();overlay=new Container();actors=new Container();front=new Container();
 textures:Record<string,Texture>={};field?:Texture;
 motionTextures:Record<string,Texture[]>={};poses=new Map<string,Pose>();
 handles=new Map<string,{container:Container;sprite:Sprite|MeshPlane;hp:Container;leader?:Graphics;base:Pos;offset:Pos}>();
 selection?:Container;selectionMarker?:Container;selectionId:string|null=null;effects=new Graphics();speed=()=>1;
 get motion(){return [...this.poses.entries()].map(([id,pose])=>({id,...pose,atlas:pose.left?`${id}-left`:id,scaleX:this.handles.get(id)?.sprite.scale.x,textureMatches:this.handles.get(id)?.sprite.texture===this.motionTextures[pose.left?`${id}-left`:id]?.[pose.frame]}))}
 setPose(id:string,pose:Pose){
  this.poses.set(id,pose);const h=this.handles.get(id);if(!h)return;
  const p=screen(pose.pos),dx=p.x-h.base.x,dy=p.y-h.base.y;
  h.container.position.set(p.x,p.y);h.container.zIndex=p.y;
  h.hp.position.set(h.hp.position.x+dx-h.offset.x,h.hp.position.y+dy-h.offset.y);h.offset={x:dx,y:dy};
  if(h.leader)h.leader.position.set(dx,dy);
  const atlas=this.motionTextures[pose.left?`${id}-left`:id];
  if(atlas){h.sprite.texture=atlas[pose.frame];h.sprite.scale.x=Math.abs(h.sprite.scale.y)}
  if(this.walkingId===id){const direction:WalkDirection=pose.frame>=4?(pose.left?'left':'up'):(pose.left?'down':'right');const video=this.walkVideo.frame(direction,this.speed(),id);if(video)h.sprite.texture=video;}
  if(id==='lilia'&&this.attackingId===id){const frame=this.attackVideo.frame(pose.left,this.attackProgress);if(frame)h.sprite.texture=frame;}
  h.sprite.y=-(pose.lift||0);
  if(this.selectionId===id){this.selection?.position.set(dx,dy);this.selectionMarker?.position.set(dx,dy)}
 }
 async walk(u:Unit,path:Pos[]){
  if(path.length<2)return;
  this.walkVideo.preload(u.id);this.walkingId=u.id;try{await timeline((path.length-1)*walkStepMs(u.id),this.speed,p=>this.setPose(u.id,walkPose(path,p*(path.length-1)*STEP_MS,u.id==='fiona')));}finally{this.walkingId=null;this.walkVideo.stop();}
  const pose=walkPose(path,(path.length-1)*STEP_MS);this.setPose(u.id,{...pose,frame:pose.frame>=4?4:8});
 }
 async attack(u:Unit,target:Unit,heal:boolean,impact:()=>void){
  const dir=facing(u,target),start={x:u.x,y:u.y},a=screen(u),b=screen(target);
  this.attackingId=!heal?u.id:null;
  try{await timeline(ATTACK_MS,this.speed,p=>{
   this.attackProgress=p;
   const melee=u.range===1&&!heal&&u.id!=='elis';
   const lunge=melee?Math.sin(Math.max(0,Math.min(1,(p-.2)/.65))*Math.PI)*.16:0;
   this.setPose(u.id,{pos:{x:start.x+(target.x-start.x)*lunge,y:start.y+(target.y-start.y)*lunge},frame:attackFrame(p),left:dir.left});
   const fx=this.effects;fx.clear();const color=heal?0xa8f7b0:u.id==='serena'?0xb9a5ff:0xf9dfab;
   if(p>.46&&p<.64){const t=Math.min(1,(p-.46)/.16),x=a.x+(b.x-a.x)*t,y=a.y-65+(b.y-a.y)*t;
    if(melee)fx.arc(b.x,b.y-40,25,-1.2,-1.2+t*3).stroke({color,width:4,alpha:.9});
    else {fx.moveTo(x-(b.x-a.x)*.08,y-(b.y-a.y)*.08).lineTo(x,y).stroke({color,width:u.id==='mina'?2:5,alpha:.9});fx.circle(x,y,u.id==='mina'?2:5).fill(color)}
   }
   if(p>=.62){const t=(p-.62)/.38;fx.circle(b.x,b.y-38,8+t*27).stroke({color,width:3,alpha:1-t});}
  },impact);}finally{this.attackingId=null;this.attackVideo.stop();}
  this.effects.clear();this.setPose(u.id,{pos:start,frame:8,left:dir.left});
 }
 async retreatWolf(at:Pos){
  const start=screen(at),ghost=new Sprite(this.textures.wolf);
  ghost.anchor.set(feet.wolf.x,feet.wolf.y);ghost.height=feet.wolf.height;ghost.scale.x=ghost.scale.y;
  ghost.eventMode='none';this.camera.addChild(ghost);
  try{await timeline(500,this.speed,p=>{ghost.position.set(start.x+p*64,start.y-p*36);ghost.alpha=1-p})}finally{ghost.destroy()}
 }
 clearMotion(){this.attackingId=null;this.attackVideo.stop();this.walkingId=null;this.walkVideo.stop();this.poses.clear();this.effects.clear();this.handles.clear()}
 diagnostic=false;danger=false;grid=true;hover:Pos|null=null;targetId:string|null=null;focusId:string|null=null;
 impact:{pos:Pos;text:string}|null=null;
 onCell:(p:Pos)=>void=()=>{};
 canTarget=()=>true;private battle?:StageOne;
 private targeting(){const b=this.battle;return !!b&&this.canTarget()&&(['attack','skill'].includes(b.activeCommand||'')||!!b.pendingMove&&b.canAct(b.selected))}
 /** Stable canvas-space picking survives the display tree being rebuilt on hover. */
 targetAt(x:number,y:number){
  const b=this.battle,a=b?.selected;if(!b||!this.canTarget())return undefined;
  const living=b.units.filter(u=>u.joined&&u.hp>0);
  const targets=this.targeting()&&a?b.targets(a,b.activeCommand==='skill'):living;
  if(b.pendingMove&&a&&b.canAct(a)){
   targets.push(a);
   if(!b.activeCommand&&a.skill==='heal')targets.push(...b.targets(a,true));
  }
  // Selection is strictly confined to the occupied diamond, independent of artwork bounds.
  const occupant=living.find(u=>{const p=this.viewportPoint(u);return Math.abs(x-p.x)/CELL_X+Math.abs(y-p.y)/CELL_Y<=this.zoom});
  return occupant&&targets.includes(occupant)?occupant:undefined;
 }

 /** `unitIds` limits the costly motion-atlas reconstruction to the units this battle can show. */
 async init(host:HTMLElement,unitIds?:readonly string[]){
  await this.app.init({width:this.viewportWidth,height:941,background:0x607452,antialias:true,resolution:Math.min(2.5,Math.max(2,devicePixelRatio)),autoDensity:true});
  this.ready=true;this.panTo(this.pan.x,this.pan.y);
  host.append(this.app.canvas);this.app.stage.addChild(this.camera);this.camera.addChild(this.terrain,this.overlay,this.actors,this.front,this.effects);this.actors.sortableChildren=true;this.effects.eventMode='none';
  const canvas=this.app.canvas;
  const cursorPoint=(e:MouseEvent)=>{const r=canvas.getBoundingClientRect();return {x:(e.clientX-r.left)*this.viewportWidth/r.width,y:(e.clientY-r.top)*941/r.height}};
  canvas.addEventListener('pointermove',e=>{
   if(!this.canTarget()||this.dragging)return;const p=cursorPoint(e),target=this.targetAt(p.x,p.y),id=target?.id||null;
   if(id!==this.focusId){this.focusId=id;this.hover=null;this.draw(this.battle!)}canvas.style.cursor=target?'pointer':'';
  },true);
  const cellAt=(e:PointerEvent)=>{
   const cursor=cursorPoint(e);
   return this.battle?.map.find(tile=>{
    const p=this.viewportPoint(tile);
    return Math.abs(cursor.x-p.x)/CELL_X+Math.abs(cursor.y-p.y)/CELL_Y<=this.zoom;
   });
  };
  let press:{id:number;button:number;x:number;y:number;pan:Pos;tile?:Pos}|null=null;
  canvas.addEventListener('wheel',e=>{
   e.preventDefault();
   if(press||!e.deltaY)return;
   const pixels=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?941:1);
   this.zoomAt(this.zoom*Math.exp(-Math.max(-200,Math.min(200,pixels))*.0015),cursorPoint(e));
  },{passive:false});
  const threshold=5; // CSS pixels, independent of canvas scaling.
  canvas.addEventListener('contextmenu',e=>e.preventDefault());
  canvas.addEventListener('pointerdown',e=>{
   if(press||!e.isPrimary||(e.button!==0&&e.button!==2))return;
   e.preventDefault();
   canvas.focus({preventScroll:true});
   press={id:e.pointerId,button:e.button,x:e.clientX,y:e.clientY,pan:{...this.pan},
    tile:e.button===0&&this.canTarget()?cellAt(e):undefined};
   canvas.setPointerCapture(e.pointerId);
  });
  canvas.tabIndex=-1;
  canvas.addEventListener('pointermove',e=>{
   if(!press||press.id!==e.pointerId)return;
   const dx=e.clientX-press.x,dy=e.clientY-press.y;
   if(!this.dragging&&Math.hypot(dx,dy)<=threshold)return;
   this.dragging=true;
   canvas.style.cursor='grabbing';
   const scale=canvas.getBoundingClientRect().width/this.viewportWidth;
   this.panTo(press.pan.x+dx/scale,press.pan.y+dy/scale);
  });
  const release=(e:PointerEvent)=>{
   if(!press||press.id!==e.pointerId)return;
   const start=press;
   const click=e.type==='pointerup'&&e.button===start.button&&!this.dragging
    &&Math.hypot(e.clientX-start.x,e.clientY-start.y)<=threshold;
   press=null;this.dragging=false;canvas.style.cursor='';
   if(canvas.hasPointerCapture(e.pointerId))canvas.releasePointerCapture(e.pointerId);
   if(!click)return;
   if(start.button===2){this.onRightClick();return}
   if(!start.tile||!this.canTarget())return;
   const tile=cellAt(e);
   if(tile&&tile.x===start.tile.x&&tile.y===start.tile.y)this.onCell(tile);
  };
  canvas.addEventListener('pointerup',release);
  canvas.addEventListener('pointercancel',release);
  canvas.addEventListener('lostpointercapture',release);
  canvas.addEventListener('pointerleave',()=>{if(this.canTarget()&&this.focusId){this.focusId=null;canvas.style.cursor='';this.draw(this.battle!)}});
  const entries=Object.entries({...unitImages,...Object.fromEntries(Array.from(enemyIdleArt, ([id, art]) => [id, art.url])),...propImages,...this.fieldArt?.creatures,...(this.fieldArt?{wolf:this.fieldArt.wolf}:{}),...Object.fromEntries(Object.entries(emblems).map(([id,url])=>['icon-'+id,url]))});
  const atlases={
   'lilia.webp':new URL('../../assets/images/collections/tactical-battle/motion-v15/lilia.webp',import.meta.url).href,
   'fiona.webp':new URL('../../assets/images/collections/tactical-battle/motion-v15/fiona.webp',import.meta.url).href,
   'mina.webp':new URL('../../assets/images/collections/tactical-battle/motion-v15/mina.webp',import.meta.url).href,
   'serena.webp':new URL('../../assets/images/collections/tactical-battle/motion-v15/serena.webp',import.meta.url).href,
   'elis.webp':new URL('../../assets/images/collections/tactical-battle/motion-v15/elis.webp',import.meta.url).href,
   'rosa.webp':new URL('../../assets/images/collections/tactical-battle/motion-v15/rosa.webp',import.meta.url).href,
   'lilia-left.webp':new URL('../../assets/images/collections/tactical-battle/motion-v15/lilia-left.webp',import.meta.url).href,
   'fiona-left.webp':new URL('../../assets/images/collections/tactical-battle/motion-v15/fiona-left.webp',import.meta.url).href,
   'mina-left.webp':new URL('../../assets/images/collections/tactical-battle/motion-v15/mina-left.webp',import.meta.url).href,
   'serena-left.webp':new URL('../../assets/images/collections/tactical-battle/motion-v15/serena-left.webp',import.meta.url).href,
   'elis-left.webp':new URL('../../assets/images/collections/tactical-battle/motion-v15/elis-left.webp',import.meta.url).href,
   'rosa-left.webp':new URL('../../assets/images/collections/tactical-battle/motion-v15/rosa-left.webp',import.meta.url).href,
  };
  const wanted=unitIds&&new Set(unitIds.flatMap(id=>[id,id+'-left']));
  // Every image is requested at once; nothing is drawn until all of them are ready.
  const [loaded,field,atlasIcons,tiles]=await Promise.all([
   Promise.all(entries.map(async([id,url])=>[id,await Assets.load<Texture>(url)] as const)),
   Assets.load(this.fieldArt?.background??fieldImage),
   Assets.load<Texture>(iconAtlas),
   Promise.all(Object.entries(generatedTiles).map(async([id,url])=>['tile-'+id,await Assets.load<Texture>(url)] as const)),
   Promise.all(Object.entries(atlases).map(async([path,url])=>{
    const id=path.split('/').pop()!.replace('.webp','');
    if(wanted&&!wanted.has(id))return;
    const atlas=await detailedAtlas(id,url);
    this.motionTextures[id]=Array.from({length:12},(_,i)=>new Texture({source:atlas.source,frame:new Rectangle(i%4*768,Math.floor(i/4)*512,768,512)}));
   })),
  ]);
  this.textures=Object.fromEntries([...loaded,...tiles]);this.field=field;
  const iw=atlasIcons.width/4,ih=atlasIcons.height/4;
  for(const [id,index] of Object.entries(roleIcons))this.textures['icon-'+id]=new Texture({source:atlasIcons.source,frame:new Rectangle(index%4*iw,Math.floor(index/4)*ih,iw,ih)});
 }
 diamond(g:Graphics,p:Pos,color:number,alpha=1,stroke?:number){
  const s=screen(p);g.poly([s.x,s.y-CELL_Y,s.x+CELL_X,s.y,s.x,s.y+CELL_Y,s.x-CELL_X,s.y]).fill({color,alpha});
  if(stroke!==undefined)g.stroke({color:stroke,width:1,alpha:.65});return g;
 }
 moveCell(g:Container,p:Pos,selected=false){
  const s=screen(p),tile=new Sprite(this.textures['tile-'+(selected?'selection':'move')]);
  tile.anchor.set(.5);tile.position.set(s.x,s.y);tile.width=CELL_X*2/(selected?.80:.76);tile.height=CELL_Y*2/(selected?.72:.68);
  tile.alpha=1;tile.eventMode='none';g.addChild(tile);
  if(!selected){const wash=new Sprite(tile.texture);wash.anchor.set(.5);wash.position.copyFrom(tile.position);wash.width=tile.width;wash.height=tile.height;wash.alpha=.45;wash.eventMode='none';g.addChild(wash)}
 }
 private showMoveRange(b:StageOne,a:Unit){
  if(b.phase!=='ally'||!a.joined||a.hp<=0)return false;
  return a.team==='enemy'||(b.canAct(a)&&b.activeCommand==='move'&&!b.pendingMove);
 }
 /** Presentation uses the same distance/range rules as StageOne.targets. */
 attackPreview(b:StageOne){
  const a=b.selected;
  if(!a)return null;
  const moving=this.showMoveRange(b,a);
  if(!moving&&(!b.canAct(a)||b.activeCommand==='skill'&&a.skill==='heal'))return null;
  if(!moving&&!b.pendingMove&&!['attack','skill'].includes(b.activeCommand||''))return null;
  if(moving){
   const paths=b.range(a),origins=[...paths.values()].map(path=>path[path.length-1]);
   // Union of legal move-then-attack reach. Blue cells retain movement priority.
   return {mode:'move-envelope',origin:null,cells:b.map.filter(t=>!paths.has(key(t))&&b.occupied(t)?.team!==a.team&&origins.some(p=>distance(p,t)>=1&&distance(p,t)<=a.range))};
  }
  return {mode:'stationary',origin:{x:a.x,y:a.y},cells:b.map.filter(t=>distance(a,t)>=1&&distance(a,t)<=a.range)};
 }
 attackCell(p:Pos){
  const s=screen(p),tile=new Sprite(this.textures['tile-attack']);
  tile.anchor.set(.5);tile.position.set(s.x,s.y);tile.width=CELL_X*2/.765;tile.height=CELL_Y*2/.665;
  tile.alpha=.95;tile.eventMode='none';this.overlay.addChild(tile);
 }
 corners(g:Graphics,p:Pos,color:number,alpha:number){
  const s=screen(p),tips=[[0,-CELL_Y+5],[CELL_X-10,0],[0,CELL_Y-5],[-CELL_X+10,0]];
  for(const [x,y] of tips){
   const horizontal=x!==0,dx=horizontal?(x>0?-10:10):10,dy=horizontal?4.5:(y>0?-4.5:4.5);
   for(const [width,a] of [[7,.12],[4,.25],[1.6,alpha]]){
    if(horizontal)g.moveTo(s.x+x+dx,s.y+y-dy).lineTo(s.x+x,s.y+y).lineTo(s.x+x+dx,s.y+y+dy);
    else g.moveTo(s.x+x-dx,s.y+y+dy).lineTo(s.x+x,s.y+y).lineTo(s.x+x+dx,s.y+y+dy);
    g.stroke({color,width,alpha:a});
   }
   g.circle(s.x+x,s.y+y,1.25).fill({color:0xf5fdff,alpha});
  }
 }

 label(text:string,x:number,y:number,size=14,color=0xf4f5e5){
  const t=new Text({text,style:{fontFamily:'Yu Gothic UI, Meiryo, sans-serif',fontSize:size,fontWeight:'600',fill:color,stroke:{color:0x142539,width:3}}});
  t.anchor.set(.5);t.position.set(x,y);return t;
 }
 prop(id:string,x:number,y:number,width:number,flip=false){
  const sprite=new Sprite(this.textures[id]);sprite.anchor.set(.5,1);sprite.width=width;sprite.scale.y=Math.abs(sprite.scale.x);if(flip)sprite.scale.x*=-1;
  sprite.position.set(x,y);sprite.eventMode='none';this.terrain.addChild(sprite);
 }
 build(b:StageOne){
  this.battle=b;
  this.terrain.removeChildren().forEach(c=>c.destroy());
  const backdrop=new Sprite(this.field);const bgWidth=Math.max(2032,this.viewportWidth+360);backdrop.width=bgWidth;backdrop.height=bgWidth*1144/2032;backdrop.position.set((1672-bgWidth)/2, -80);backdrop.eventMode='none';this.terrain.addChild(backdrop);
  if(this.fieldArt){
   // Keep the terrain tied to map coordinates even on an ultrawide display.
   backdrop.position.set(0,0);backdrop.width=1800;backdrop.height=850;
  }
  const origin=groundPoint(backdrop.x,backdrop.y);
  backdrop.position.set(origin.x,origin.y);backdrop.width*=CELL_X/72;backdrop.height*=CELL_Y/32;
  for(const dx of [-1,0,1])for(const dy of [-1,0,1]){
   if(!dx&&!dy)continue;
   const edge=new Sprite(this.field);edge.width=backdrop.width;edge.height=backdrop.height;
   edge.position.set(backdrop.x+(dx>0?2*backdrop.width:0),backdrop.y+(dy>0?2*backdrop.height:0));
   if(dx)edge.scale.x*=-1;if(dy)edge.scale.y*=-1;
   this.terrain.addChild(edge);
  }
  // Tall scenery is outside the playable area or on existing blocked cells.
  // Artwork never modifies walkability and never handles pointer input.
  if(this.fieldArt){
   const den=screen(this.fieldArt.den);
   this.prop('lulu',den.x+52,den.y,36);
  }else{
  const barn=groundPoint(882,191);this.prop('barn',barn.x,barn.y,155);
  for(const t of b.map.filter(t=>t.kind==='forest'&&t.y%2===0)){const s=screen(t);this.prop('tree',s.x,s.y,87);}
  // Allied standard: world-space footing outside the southern playable row (y=12).

  // Cart, wheat, fences and tools are painted together in the reference-derived background.
  const standard=screen({x:2,y:12});this.prop('lilyStandard',standard.x-15,standard.y+20,190);
  }
  const flecks=new Graphics();let seed=91;const rand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296};
  for(let i=0;i<65;i++)flecks.circle(rand()*1672,rand()*610,rand()*1.5+1).fill({color:0xffe9b2,alpha:.25});
  flecks.eventMode='none';this.terrain.addChild(flecks);
  for(const t of b.map){
   const s=screen(t),g=new Graphics();this.diamond(g,t,0x243b36,t.walk?0:.15);
   if(!t.walk)g.moveTo(s.x-6,s.y-3).lineTo(s.x+6,s.y+3).moveTo(s.x+6,s.y-3).lineTo(s.x-6,s.y+3).stroke({color:0xd0c6af,width:1.4,alpha:.6});
   g.hitArea=new Polygon([s.x,s.y-CELL_Y,s.x+CELL_X,s.y,s.x,s.y+CELL_Y,s.x-CELL_X,s.y]);
   g.eventMode='static';g.cursor=t.walk?'pointer':'not-allowed';
   g.on('pointerover',()=>{if(!this.dragging&&!this.targeting()&&!this.focusId){this.hover=t;this.draw(b)}});g.on('pointerout',()=>{if(!this.dragging&&!this.targeting()&&!this.focusId){this.hover=null;this.draw(b)}});this.terrain.addChild(g);
  }
 }
 draw(b:StageOne){
  this.handles.clear();this.selection=undefined;this.selectionMarker=undefined;this.selectionId=null;
  for(const layer of [this.overlay,this.actors,this.front])layer.removeChildren().forEach(c=>c.destroy());
  const g=new Graphics();g.eventMode='none';this.overlay.addChild(g);const a=b.selected;
  const moves=a&&this.showMoveRange(b,a)?b.range(a):new Map<string,Pos[]>();
  const danger=this.danger?b.threats():new Set<string>();
  for(const t of b.map){
   const s=screen(t);if(this.grid)this.diamond(g,t,0xffffff,0,0xb5c9c7);
   if(this.fieldArt&&this.diagnostic){const label=new Text({text:key(t)+(t.walk?'':' ×')+' h'+t.h,style:{fontSize:13,fill:0xffffff,stroke:{color:0x172632,width:3}}});label.anchor.set(.5);label.position.set(s.x,s.y);this.overlay.addChild(label)}
   if(this.fieldArt&&key(t)===key(this.fieldArt.den))this.diamond(g,t,0xd9b450,.23,0xffda70);
   if(moves.has(key(t)))this.moveCell(this.overlay,t);
   if(danger.has(key(t))){this.diamond(g,t,0xd66f83,.16,0xe998a9);for(let i=-2;i<=2;i++){const dx=i*12,h=18-Math.abs(dx)*.36;g.moveTo(s.x+dx-5,s.y-h+3).lineTo(s.x+dx+5,s.y+h-3).stroke({color:0xec9fae,width:1.6,alpha:.65})}}
  }
  const attackPreview=this.attackPreview(b);
  if(attackPreview)for(const t of attackPreview.cells)this.attackCell(t);
  if(a&&['attack','skill'].includes(b.activeCommand||''))for(const u of b.targets(a,b.activeCommand==='skill')){
   this.diamond(g,u,0xeac475,.24,0xffd998).stroke({color:0xffd998,width:2});
   const s=screen(u);g.poly([s.x,s.y-7,s.x+7,s.y,s.x,s.y+7,s.x-7,s.y]).fill({color:0xffdc91,alpha:.8});
  }
  if(this.hover){const path=moves.get(key(this.hover));if(path?.length)for(let i=1;i<path.length;i++){
   const p=screen(path[i-1]),q=screen(path[i]);g.moveTo(p.x,p.y).lineTo(q.x,q.y).stroke({color:0x68c7ff,width:8,alpha:.25}).stroke({color:0xd7f4ff,width:2.5});g.circle(q.x,q.y,3).fill(0xe4f8ff);
  }}
  this.actors.eventMode='none';
  if(this.fieldArt&&!this.diagnostic){
   const outlines=[
    {depth:585,points:[90,127,137,94,163,95,212,109,250,131,282,145,306,148,298,154,331,172,313,173,341,185,333,188,346,201,324,198,323,211,300,196,276,187,250,171,223,159,204,143,171,136,155,138,143,150,132,166,116,183,107,184,113,152]},
    {depth:735,points:[405,201,416,179,433,174,459,175,474,164,503,169,526,174,548,173,560,187,566,209,550,224,520,231,505,246,480,248,470,265,440,264,428,250,403,255,413,231,398,229]}
   ];
   for(const {depth,points} of outlines){
    const layer=new Container();layer.zIndex=depth;
    const art=new Sprite(this.field);art.width=1800;art.height=850;
    const mask=new Graphics().poly(points.map((v,i)=>v*(i%2?850/303:1800/640))).fill(0xffffff);
    layer.addChild(art,mask);art.mask=mask;this.actors.addChild(layer);
   }
  }
  for(const creature of this.fieldArt?.protectedUnits??[]){
   const p=screen(creature),c=new Container();c.position.set(p.x,p.y);c.zIndex=p.y;c.eventMode='none';
   c.addChild(new Graphics().ellipse(0,0,20,7).fill({color:0x15251f,alpha:.4}));
   const sprite=new Sprite(this.textures[creature.id]);sprite.anchor.set(.5,1);sprite.width=creature.width;sprite.scale.y=sprite.scale.x;c.addChild(sprite);
   const name=new Text({text:creature.name,style:{fontSize:13,fill:0xffedbd,stroke:{color:0x192637,width:3}}});name.anchor.set(.5,0);c.addChild(name);this.actors.addChild(c);
  }
  for(const u of b.units.filter(u=>u.joined&&u.hp>0).sort((a,c)=>(a.x+a.y)-(c.x+c.y))){
   const s=screen(u),id=u.team==='enemy'?'wolf':u.id,meta=feet[id],c=new Container();c.position.set(s.x,s.y);c.zIndex=s.y;
   const color=u.team==='enemy'?0xd66f83:0x9bcdec;
   c.addChild(new Graphics().ellipse(0,2,33,11).fill({color:0x15251f,alpha:.16}).ellipse(0,2,26,8).fill({color:0x12201d,alpha:.36}).ellipse(0,1,17,4).fill({color:0x101b19,alpha:.30}).ellipse(0,0,25,8).stroke({color,width:1.3,alpha:.55}));
   const animated=this.motionTextures[id];
   let sprite:Sprite|MeshPlane;
   if(animated){
    // Preserve the source drawing's slender anatomy; no head inflation or leg compression.
    const image=new Sprite(animated[8]);image.anchor.set(.5,230/256);
    image.scale.set(208/512 * standingHeightRatio(id));sprite=image;
   }else{
    const enemyId = this.reviewEnemyId ?? this.enemyRoster[u.id]?.art ?? u.id.split('#')[0];
    const enemyArt = u.team==='enemy' ? enemyIdleArt.get(enemyId) : undefined;
    const image = new Sprite(this.textures[enemyArt ? enemyId : id]);
    if (enemyArt) {
     image.anchor.set(.5,1);
     image.width=enemyArt.width;
     image.scale.y=image.scale.x;
    } else {
     image.anchor.set(meta.x,meta.y);
     image.height=u.team==='ally'?120*standingHeightRatio(id):meta.height*(u.id==='w6'?1.15:1);
     image.scale.x=image.scale.y;
    }
    sprite=image;
   }
   if(u.acted){sprite.tint=0x99a6ac;sprite.alpha=.75}
   // A selected figure remains visible when another unit stands in front of it.
   // Only presentation alpha changes; depth order and all cell hit areas stay intact.
   const selectedScreen=a?.joined&&a.hp>0?screen(a):null;
   if(selectedScreen&&u.id!==a!.id&&Math.abs(s.x-selectedScreen.x)<45&&s.y>selectedScreen.y&&s.y-selectedScreen.y<100)sprite.alpha*=.38;
   c.addChild(sprite);
   // Artwork and labels are visual only; all map picking uses the occupied cell.
   c.eventMode='none';this.actors.addChild(c);
   const hp=new Container();hp.position.set(s.x,s.y+2);hp.scale.set(this.badgeScale);
   hp.eventMode='none'; // Labels must never intercept input outside the occupied cell.
   hp.addChild(new Graphics().roundRect(-12,-5,44,10,3).fill(0x172539).stroke({color:0xd6c294,width:1})
    .roundRect(-10,-3,40*u.hp/u.maxHp,6,2).fill(u.team==='enemy'?0xe3637c:0x82db73)
    .rect(-9,-2,38*u.hp/u.maxHp,1.3).fill({color:0xe1ffbe,alpha:.75}));
   hp.addChild(new Graphics().poly([-29,-19,-13,-10,-13,10,-29,19,-45,10,-45,-10]).fill(0x1b2d43).stroke({color:0xead4a1,width:1.3}));
   {const id=u.team==='ally'?u.id:'wolf',icon=new Sprite(this.textures['icon-'+id]);const [ax,ay]=badgeIconAnchors[roleIcons[id]]||[.5,.5];icon.anchor.set(ax,ay);icon.position.set(-29,0);icon.width=28;icon.height=28;hp.addChild(icon)}

   if(this.enemyRoster[u.id]?.boss)hp.addChild(this.label('頭目',8,-15,14,0xffdc8d));
   if(u.acted)hp.addChild(this.label('✓',29,-11,12));
   if(u.exposed)hp.addChild(this.label('隙',8,-13,12,0xffdc8d));
   if(u.id===this.focusId||u.id===this.targetId)hp.addChild(new Graphics().roundRect(-47,-21,82,42,5).stroke({color:0xffd998,width:2}));
   this.front.addChild(hp);
   this.handles.set(u.id,{container:c,sprite,hp,base:s,offset:{x:0,y:0}});
  }
  if(a?.joined&&a.hp>0){
   const selected=new Container();this.moveCell(selected,a,true);
   selected.eventMode='none';this.front.addChild(selected);this.selection=selected;this.selectionId=a.id;

   const p=screen(a),mark=new Container(),sigil=new Sprite(this.textures['tile-marker']);
   sigil.anchor.set(.5);sigil.position.set(p.x,p.y-190);sigil.width=110;sigil.height=85;
   sigil.eventMode='none';mark.addChild(sigil);
   mark.eventMode='none';this.front.addChild(mark);this.selectionMarker=mark;
  }
  const target=b.units.find(u=>u.id===this.targetId||u.id===this.focusId);
  const highlighted=target||(this.hover?b.occupied(this.hover):undefined);
  if(highlighted){const mark=new Graphics();this.diamond(mark,highlighted,0xffd998,.08).stroke({color:0xffe1a0,width:3});mark.eventMode='none';this.front.addChild(mark)}
  for(const [id,pose] of this.poses)this.setPose(id,pose);
  // Keep fixed foot HP labels above luminous tile fills.
  for(const h of this.handles.values())this.front.setChildIndex(h.hp,this.front.children.length-1);
  if(this.impact){const p=screen(this.impact.pos);this.front.addChild(this.label(this.impact.text,p.x,p.y-60,30,0xffe4a3))}
 }
}
