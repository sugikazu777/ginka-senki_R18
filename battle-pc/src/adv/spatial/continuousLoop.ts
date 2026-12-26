/** Play one self-contained silent fragmented MP4 as a continuous timeline. */
export function continuousLoop(video:HTMLVideoElement, src:string, cycle:number){
  const mime='video/mp4; codecs="avc1.64003e"';
  if(!window.MediaSource?.isTypeSupported(mime)){
    video.src=src;
    return ()=>{};
  }
  const media=new MediaSource();
  const url=URL.createObjectURL(media);
  const controller=new AbortController();
  const {signal}=controller;
  function dispose(){
    controller.abort();
    URL.revokeObjectURL(url);
  }
  function fallback(){
    if(signal.aborted)return;
    const playing=!video.paused;
    dispose();
    video.src=src;
    if(playing)void video.play().catch(()=>{});
  }
  // Keep the same frame range even when the browser only supports native looping.
  video.addEventListener('error',event=>{
    event.stopImmediatePropagation();
    fallback();
  },{signal,capture:true});
  media.addEventListener('sourceopen',async()=>{
    try{
      const response=await fetch(src,{signal});
      if(!response.ok)throw new Error(String(response.status));
      const bytes=await response.arrayBuffer();
      if(signal.aborted)return;
      const buffer=media.addSourceBuffer(mime);
      media.duration=Infinity;
      function pump(){
        if(signal.aborted||media.readyState!=='open'||buffer.updating)return;
        try{
          const t=video.currentTime, spans=buffer.buffered;
          // Going back to the scene after the first cycle has been evicted.
          if(spans.length && spans.start(0)>t+.01){
            buffer.remove(0,Infinity);
            return;
          }
          if(spans.length && t-spans.start(0)>cycle*3){
            buffer.remove(0,(Math.floor(t/cycle)-1)*cycle);
            return;
          }
          const end=spans.length?spans.end(spans.length-1):0;
          if(end-t<cycle*2.5){
            // Round each boundary independently to avoid accumulating timebase errors.
            buffer.timestampOffset=Math.round(end/cycle)*cycle;
            buffer.appendBuffer(bytes);
          }
        }catch{fallback()}
      }
      buffer.addEventListener('error',fallback,{signal});
      buffer.addEventListener('updateend',pump,{signal});
      video.addEventListener('timeupdate',pump,{signal});
      video.addEventListener('seeking',pump,{signal});
      pump();
    }catch{fallback()}
  },{once:true,signal});
  video.src=url;
  return dispose;
}
