import {hues} from './formation';
import './selectionGestures.css';

const sheets=import.meta.glob<string>(
  '../../assets/images/collections/tactical-battle/selection-motion-v1/*.webp',
  {eager:true,query:'?url',import:'default'},
);
const reduce=matchMedia('(prefers-reduced-motion: reduce)');
const lengths:Record<string,number>={lilia:840,mina:980,elis:970,fiona:930,rosa:910,serena:1080};
// 24 poses in six columns. The last pose settles briefly before turning back.
const poses:Keyframe[]=Array.from({length:24},(_,i)=>({
  backgroundPosition:(i%6*20)+'% '+(Math.floor(i/6)*100/3)+'%',
  easing:'steps(1,end)',
}));

export class SelectionGestures {
  private readonly ready=new Map<string,string>();
  private active?:HTMLElement;
  private animations:Animation[]=[];

  constructor(ids:string[]){
    if(reduce.matches)return;
    for(const id of new Set(ids)){
      const url=sheets['../../assets/images/collections/tactical-battle/selection-motion-v1/'+id+'.webp'];
      if(!url)continue;
      const image=new Image();
      image.src=url;
      // Never show a late pose over a move, or hide a hero behind a blank sheet.
      void image.decode().then(()=>this.ready.set(id,url)).catch(()=>{});
    }
  }

  clear(){
    this.active?.remove();
    this.active=undefined;
    this.animations.forEach(a=>a.cancel());
    this.animations=[];
  }

  play(world:HTMLElement,details:HTMLElement,uid:string,low:boolean){
    this.clear();
    if(reduce.matches)return;
    const hero=world.querySelector<HTMLElement>('.piece.player[data-unit="'+CSS.escape(uid)+'"]');
    const body=hero?.querySelector<HTMLElement>('.map-figure');
    if(!hero||!body)return;
    const id=hero.dataset.hero!;
    const cue=document.createElement('span');
    this.active=cue;
    cue.className='selection-cue';
    cue.setAttribute('aria-hidden','true');
    cue.style.color=hues[id]??'#fff';
    hero.insertBefore(cue,body);

    // Wounded units keep their existing laboured stance and low-HP line.
    const url=!low && this.ready.get(id);
    const duration=lengths[id]??900;
    if(url){
      const pose=document.createElement('span');
      pose.className='selection-pose';
      pose.style.backgroundImage='url("'+url+'")';
      cue.append(pose);
      this.animations.push(pose.animate(poses,{duration,fill:'forwards'}));
      if(id==='serena'){
        // Orb centres in the selection sheet, in percent of the pose cell.
        const spark=document.createElement('i');
        pose.append(spark);
        this.animations.push(spark.animate([
          {left:'42%',top:'41%',opacity:0,scale:'.3'},
          {left:'30%',top:'46%',opacity:.76,scale:'.9',offset:.28},
          {left:'35%',top:'43%',opacity:1,scale:'1.18',offset:.6},
          {left:'36%',top:'44%',opacity:0,scale:'.56'},
        ],{duration}));
      }
      // Briefly blend the turn from the four directional idles at native scale.
      const timing={duration:duration+380,fill:'both'} as const;
      this.animations.push(pose.animate([
        {opacity:0}, {opacity:1,offset:.06},
        {opacity:1,offset:.93}, {opacity:0},
      ],timing),body.animate([
        {opacity:1},{opacity:0,offset:.045},{opacity:0,offset:.94},{opacity:1},
      ],timing));
    }

    // The blink overlay must travel with the portrait.
    details.querySelectorAll('.detail-portrait').forEach(layer=>{
      this.animations.push(layer.animate([
        {scale:'.99',translate:'-3px 3px'}, {scale:low?'1':'1.018',translate:'1px -1px',offset:.42},
        {scale:'1',translate:'0 0'},
      ],{duration:520,easing:'ease-out'}));
    });
    const fade=cue.animate([{opacity:1},{opacity:1,offset:.94},{opacity:0}],
      {duration:url?duration+470:710});
    fade.onfinish=()=>{if(this.active===cue)this.clear();};
    this.animations.push(fade);
  }
}
