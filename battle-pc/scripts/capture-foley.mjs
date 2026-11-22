import {chromium} from '@playwright/test';
import fs from 'node:fs';
const b=await chromium.launch();
for(const [name,scene,beat] of [['cup','breakfast','closing'],['entry','breakfast','celia-entry'],['cloth','breakfast','bread'],['lulu','dinner','elis-lulu'],['ambient','breakfast','morning']]){
 const dir=`assets/audio/sfx/inn/inn-foley-v1/${name}`;fs.mkdirSync(dir,{recursive:true});
 const c=await b.newContext({viewport:{width:1280,height:720},recordVideo:{dir,size:{width:1280,height:720}}}),p=await c.newPage();
 await p.goto('http://127.0.0.1:4191/chapter01.html');
 await p.evaluate(async({scene,beat})=>{const {SpatialPlayer}=await import('/src/adv/spatial/player.ts');const s=scene==='dinner'?(await import('/src/adv/spatial/dinner.ts')).dinnerScene:(await import('/src/adv/spatial/breakfastV4.ts')).breakfastV4;new SpatialPlayer({...s,music:undefined,beats:[{...s.beats.find(b=>b.id===beat),text:'',voice:undefined,duration:10000}]},{onClose(){},onContinue(){}});}, {scene,beat});
 await p.waitForSelector('.spatial-root[data-beat]');await p.waitForTimeout(6500);
 const file=await p.video().path();await c.close();fs.writeFileSync(`${dir}/capture.json`,JSON.stringify({file,scene,beat}));
}await b.close();console.log('Captured five scene references');
