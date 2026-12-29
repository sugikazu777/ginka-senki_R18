// All six idle clips are shared across battles. Only Lilia's reactions are preview-only.
// Keep the still visible until playback starts, including on unsupported browsers.
const urls=import.meta.glob<string>('../../assets/video/characters/*/battle/portrait/*.webm',
  {eager:true,query:'?url',import:'default'});
type Take='idle'|'glance'|'hurt';

export class LivingPortrait {
  private clips=new Map<string,HTMLVideoElement>();
  private current?:HTMLVideoElement;
  private reduced=matchMedia('(prefers-reduced-motion: reduce)');
  private face?:HTMLImageElement;
  private flinchTimer=0;

  constructor(private readonly previewReactions:boolean){}

  private stop(){
    const video=this.current;
    this.current=undefined;
    if(!video)return;
    video.pause();
    video.remove();
    video.hidden=true;
  }

  private play(take:Take){
    const face=this.face;
    if(!face?.isConnected || this.reduced.matches)return;
    const id=face.dataset.character;
    const url=urls['../../assets/video/characters/'+id+'/battle/portrait/'+take+'.webm'];
    if(!url)return;
    let video=this.clips.get(url);
    if(!video){
      video=document.createElement('video');
      video.muted=video.playsInline=true;
      video.loop=take==='idle';
      video.className='detail-portrait living-portrait';
      video.dataset.character=id;
      video.dataset.take=take;
      video.setAttribute('aria-hidden','true');
      video.onplaying=()=>{if(this.current===video)video!.hidden=false;};
      video.onended=()=>{if(this.current===video)this.sync();};
      video.onerror=()=>{if(this.current===video)this.stop();};
      video.src=url;
      this.clips.set(url,video);
    }
    if(video===this.current)return;
    this.stop();
    if(video.error)return;
    this.current=video;
    video.hidden=true;
    video.currentTime=0;
    face.after(video);
    void video.play().catch(()=>{if(this.current===video && this.face===face)this.stop();});
  }

  private sync(){
    if(this.face?.dataset.expression==='normal' && !this.reduced.matches && !this.flinchTimer &&
      (this.previewReactions || this.face.parentElement?.dataset.condition==='well'))this.play('idle');
    else this.stop();
  }

  mount(face:HTMLImageElement){
    if(this.previewReactions && face.dataset.character!=='lilia')return;
    this.face=face;
    const refresh=()=>this.sync();
    const observer=new MutationObserver(refresh);
    observer.observe(face,{attributes:true,attributeFilter:['data-expression']});
    if(face.parentElement && !this.previewReactions)
      observer.observe(face.parentElement,{attributes:true,attributeFilter:['data-condition']});
    this.reduced.addEventListener('change',refresh);
    face.addEventListener('flinch',()=>{
      if(face.dataset.expression!=='normal')return;
      if(this.previewReactions)return this.play('hurt');
      // Let liveFace show its existing 280 ms flinch before resuming the idle.
      this.stop();
      clearTimeout(this.flinchTimer);
      this.flinchTimer=window.setTimeout(()=>{this.flinchTimer=0;this.sync();},280);
    });
    face.addEventListener('retire',()=>{
      observer.disconnect();
      clearTimeout(this.flinchTimer);
      this.flinchTimer=0;
      this.reduced.removeEventListener('change',refresh);
      this.stop();
      this.face=undefined;
    },{once:true});
    this.sync();
  }

  listen(speaker:string){
    if(this.previewReactions && speaker!=='lilia' && this.current?.dataset.take==='idle')this.play('glance');
  }
}
