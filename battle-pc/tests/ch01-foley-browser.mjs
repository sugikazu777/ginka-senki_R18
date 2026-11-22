import {chromium} from '@playwright/test';import assert from 'node:assert/strict';import fs from 'node:fs';
const b=await chromium.launch({args:['--autoplay-policy=no-user-gesture-required']}),p=await b.newPage();
try{
 await p.goto('http://127.0.0.1:4191/chapter01.html');
 const result=await p.evaluate(async()=>{
  const {CinemaAudio}=await import('/src/adv/cinemaAudio.ts');
  const buffers=[],gains=[],contexts=[];const original=AudioContext.prototype.createBufferSource,createGain=AudioContext.prototype.createGain;
  AudioContext.prototype.createBufferSource=function(){const s=original.call(this);buffers.push(s);if(!contexts.includes(this))contexts.push(this);const stop=s.stop.bind(s);s.stopped=false;s.stop=(...args)=>{s.stopped=true;return stop(...args)};return s;};
  AudioContext.prototype.createGain=function(){const g=createGain.call(this);gains.push(g);const set=g.gain.setTargetAtTime.bind(g.gain);g.gain.setTargetAtTime=(value,...rest)=>{g.target=value;return set(value,...rest)};return g;};
  const a=new CinemaAudio();a.start();a.moodTo('quiet');a.roomTone(true);a.fireplace(true);await a.ready;
  const liveLoops=buffers.filter(s=>s.loop&&!s.stopped).map(s=>s.buffer.duration);
  const effects=[];for(const id of ['spoon','cup','steps','door','cloth','lulu']){const before=buffers.length;a.sfx(id);effects.push({id,created:buffers.length-before,duration:buffers.at(-1).buffer.duration});}
  a.cancelEffects();const canceled=buffers.filter(s=>!s.loop).every(s=>s.stopped);
  a.toggle();await new Promise(r=>setTimeout(r,500));const mutedGain=a.muted&&gains.every(g=>g.target===0);const gainValues=gains.map(g=>g.gain.value);const clock=contexts.map(c=>({time:c.currentTime,state:c.state}));
  a.visibility(true);await new Promise(r=>setTimeout(r,80));const paused=contexts.every(c=>c.state==='suspended');a.visibility(false);
  a.dispose();await new Promise(r=>setTimeout(r,80));const closed=contexts.every(c=>c.state==='closed');
  return {liveLoops,effects,canceled,mutedGain,gainValues,clock,paused,closed};
 });
 console.log(result);assert.equal(result.liveLoops.length,2);assert.ok(result.liveLoops.every(d=>d>4&&d<7));assert.ok(result.effects.every(e=>e.created===1&&e.duration>0&&e.duration<=2.6));assert.ok(result.canceled&&result.mutedGain&&result.paused&&result.closed);
 fs.writeFileSync('assets/audio/sfx/inn/inn-foley-v1/browser-check.json',JSON.stringify(result,null,2));console.log('PASS generated foley buffers, loop replacement, cancel, mute, visibility, disposal');
}finally{await b.close()}
