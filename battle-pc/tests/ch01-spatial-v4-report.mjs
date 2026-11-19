import {chromium} from '@playwright/test';import assert from 'node:assert/strict';
const b=await chromium.launch();const p=await b.newPage({viewport:{width:1500,height:1000}});await p.goto('http://127.0.0.1:4191/evidence/ch01-spatial-v4/index.html');await p.waitForFunction(()=>[...document.images].every(i=>i.complete&&i.naturalWidth>0));assert.equal(await p.locator('video').count(),2);await p.screenshot({path:'evidence/ch01-spatial-v4/comparison-page.png'});await b.close();

