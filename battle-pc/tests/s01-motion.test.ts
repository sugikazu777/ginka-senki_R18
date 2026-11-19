import {test} from 'node:test';
import assert from 'node:assert/strict';
import {walkPose,facing,attackFrame,timeline,STEP_MS} from '../src/s01/motion';
test('walk follows every legal edge and lands exactly on its destination',()=>{
 const path=[{x:1,y:1},{x:1,y:2},{x:2,y:2}];
 assert.deepEqual(walkPose(path,STEP_MS/2).pos,{x:1,y:1.5});
 assert.deepEqual(walkPose(path,STEP_MS).pos,path[1]);
 assert.deepEqual(walkPose(path,STEP_MS*1.5).pos,{x:1.5,y:2});
 assert.deepEqual(walkPose(path,STEP_MS*5).pos,path[2]);
 assert.deepEqual(walkPose([...path].reverse(),STEP_MS*2).pos,path[0]);
});
test('projection selects front/back and left/right without changing map coordinates',()=>{
 const p={x:2,y:2};
 assert.deepEqual(facing(p,{x:3,y:2}),{back:false,left:false});
 assert.deepEqual(facing(p,{x:2,y:3}),{back:false,left:true});
 assert.deepEqual(facing(p,{x:1,y:2}),{back:true,left:true});
 assert.deepEqual(facing(p,{x:2,y:1}),{back:true,left:false});
 assert.deepEqual([0,.25,.62,1].map(attackFrame),[8,9,10,11]);
});
test('impact fires once even when a slow frame skips the release threshold',async()=>{
 const original=globalThis.requestAnimationFrame;let time=performance.now(),hits=0;const samples:number[]=[];
 globalThis.requestAnimationFrame=(fn)=>{time+=400;queueMicrotask(()=>fn(time));return 0};
 try{await timeline(960,()=>1,p=>samples.push(p),()=>hits++);assert.equal(hits,1);assert.equal(samples[0],0);assert.equal(samples.at(-1),1)}finally{globalThis.requestAnimationFrame=original}
});
