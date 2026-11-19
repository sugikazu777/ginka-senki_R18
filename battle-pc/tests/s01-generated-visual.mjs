import {chromium} from '@playwright/test';
const browser=await chromium.launch({args:['--use-angle=d3d11','--enable-gpu']});
const page=await browser.newPage({viewport:{width:1672,height:941}});
await page.goto('http://127.0.0.1:4191/stage01.html?debug=1');await page.waitForFunction(()=>window.s01Debug);
await page.locator('[data-unit=lilia]').click();await page.locator('#move').click();await page.mouse.move(1650,15);await page.waitForTimeout(800);
await page.screenshot({path:'evidence/s01-pieces-v14/after.png'});await browser.close();
