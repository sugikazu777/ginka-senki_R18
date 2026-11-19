import {chromium} from '@playwright/test';
const b=await chromium.launch();const p=await b.newPage({viewport:{width:1600,height:900}});p.on('pageerror',console.log);await p.goto('http://127.0.0.1:4191/chapter01.html');await p.locator('#spatial-v4-begin').click();await p.waitForSelector('.spatial-root[data-beat]');await p.waitForTimeout(2600);await p.screenshot({path:'evidence/ch01-spatial-v4/morning.png'});await p.locator('.spatial-root').focus();await p.keyboard.press('ArrowRight');await p.waitForTimeout(1500);await p.screenshot({path:'evidence/ch01-spatial-v4/fiona.png'});await b.close();

