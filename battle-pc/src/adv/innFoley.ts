const files=import.meta.glob('../../assets/audio/sfx/inn/inn-foley-v1/runtime/*.wav',{eager:true,query:'?url',import:'default'}) as Record<string,string>;
/** Reusable dining foley. Failed assets retain the existing synthesized fallback. */
export class InnFoley{
 private buffers=new Map<string,AudioBuffer>();private disposed=false;
 readonly ready:Promise<void>;
 constructor(private context:AudioContext,extra:Record<string,string>={}){this.ready=Promise.all(Object.entries({...files,...extra}).map(async([path,url])=>{try{const response=await fetch(url);if(!response.ok)throw Error('foley load');const buffer=await context.decodeAudioData(await response.arrayBuffer());if(!this.disposed)this.buffers.set(path.split('/').pop()!.replace('.wav',''),buffer);}catch{}})).then(()=>{});}
 source(id:string,loop=false){const buffer=this.buffers.get(id);if(!buffer||this.disposed)return;const source=this.context.createBufferSource();source.buffer=buffer;source.loop=loop;return source;}
 dispose(){this.disposed=true;this.buffers.clear();}
}
