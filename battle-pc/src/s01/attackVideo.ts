import {Assets,Texture,Rectangle} from 'pixi.js';
const files=import.meta.glob('../../assets/production/battle/attack-atlas/runtime/attack_*.webp',{eager:true,query:'?url',import:'default'}) as Record<string,string>;
/** Video-derived frames follow the combat timeline exactly, including hit and recovery. */
export class AttackVideo{
 enabled=new URLSearchParams(location.search).get('attack-video')==='1';
 private frames=new Map<string,Texture[]>();private failed=new Set<string>();private disposed=false;
 active:{direction:string;progress:number;frame:number}|null=null;
 constructor(){if(this.enabled)void this.preload();window.addEventListener('pagehide',this.dispose);}
 async preload(){for(const direction of ['left','right']){const url=files[`../../assets/production/battle/attack-atlas/runtime/attack_${direction}.webp`];if(!url){this.failed.add(direction);continue;}try{const atlas=await Assets.load<Texture>(url);if(this.disposed)return;this.frames.set(direction,Array.from({length:24},(_,i)=>new Texture({source:atlas.source,frame:new Rectangle(i%6*768,Math.floor(i/6)*512,768,512)})));}catch{this.failed.add(direction);}}}
 frame(left:boolean,progress:number){if(!this.enabled||this.disposed)return;const direction=left?'left':'right',frames=this.frames.get(direction);if(!frames)return;
  // The extracted contact pose is frame 14; map the existing HIT_AT=.62 to it.
  const index=Math.max(0,Math.min(23,Math.round(progress<=.62?progress/.62*14:14+(progress-.62)/.38*9)));
  this.active={direction,progress,frame:index};return frames[index];
 }
 stop(){this.active=null;}
 snapshot(){return {enabled:this.enabled,ready:[...this.frames.keys()],failed:[...this.failed],active:this.active};}
 dispose=()=>{this.disposed=true;this.stop();for(const frames of this.frames.values())for(const t of frames)t.destroy(false);this.frames.clear();window.removeEventListener('pagehide',this.dispose);};
}
