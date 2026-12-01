import config from '../engine/data/lab/ginka_patch_v5_challenge.json';
import {buildGameData} from '../engine/config';
import {createCore} from '../engine/core';
import {feet, unitImages} from './art';
import {enemyIdleArt} from './enemyArt';
import {CELL_X, CELL_Y, screen, setBoardView} from './projection';

const data = buildGameData(config);
const core = createCore(data);
const chapter = document.querySelector<HTMLSelectElement>('#chapter')!;
const enemy = document.querySelector<HTMLSelectElement>('#enemy')!;
const map = document.querySelector('svg')!;
const output = document.querySelector('output')!;
const colors: Record<string,string> = {'.':'#809066',r:'#a69671',F:'#465f44',M:'#767967',W:'#507e90',B:'#987c56','#':'#535751',_:'#918772',O:'#737566',H:'#a78565',T:'#b6985c'};
setBoardView('wide130');
function element(tag:string, attributes:Record<string,string|number>) {
  const el = document.createElementNS('http://www.w3.org/2000/svg',tag);
  for (const [key,value] of Object.entries(attributes)) el.setAttribute(key,String(value));
  return el;
}
function draw() {
  const index = chapter.selectedIndex;
  const battle = core.createBattle(index,core.standardRoster(index),1);
  map.replaceChildren(); output.textContent = '';
  const left = screen({x:0,y:battle.h-1}).x-CELL_X;
  const top = screen({x:0,y:0}).y-145;
  map.setAttribute('viewBox', [left,top,(battle.w+battle.h)*CELL_X,(battle.w+battle.h)*CELL_Y+145].join(' '));
  battle.stage.map.forEach((row,y) => Array.from(row).forEach((tile,x) => {
    const p = screen({x,y});
    map.append(element('polygon',{points:`${p.x},${p.y-CELL_Y} ${p.x+CELL_X},${p.y} ${p.x},${p.y+CELL_Y} ${p.x-CELL_X},${p.y}`,fill:colors[tile],stroke:'#35463a'}));
  }));
  for (const unit of battle.units.slice().sort((a,b)=>a.x+a.y-b.x-b.y)) {
    const p = screen(unit);
    const art = unit.team==='enemy' ? enemyIdleArt.get(unit.id) : undefined;
    const id = ({celia:'rosa',eris:'elis'} as Record<string,string>)[unit.id] ?? unit.id;
    const name = art?.name ?? (id==='rosa'?'ローザ':unit.name);
    const width = art?.width ?? 120, height = art ? 154 : feet[id].height;
    const group = element('g',{'data-id':unit.id,tabindex:0,'aria-label':name});
    group.append(element('ellipse',{cx:p.x,cy:p.y,rx:34,ry:10,fill:'#243129',stroke:art?'#f2a09a':'#b4dfec','stroke-width':3}));
    group.append(element('image',{href:art?.url ?? unitImages[id],x:p.x-width/2,y:p.y-height,width,height,preserveAspectRatio:'xMidYMax meet'}));
    const label = `${name}　${unit.uid}　HP ${unit.hp}/${unit.maxhp}　移動 ${unit.mov}`;
    for(const event of ['pointerenter','focus','click']) group.addEventListener(event,()=>{output.textContent=label});
    const title=element('title',{});title.textContent=label;group.append(title);map.append(group);
  }
}
data.STAGES.forEach((_,i)=>chapter.add(new Option(`第${i+1}話`)));
for(const [id,art] of enemyIdleArt) enemy.add(new Option(art.name,id));
function fieldLink(){document.querySelector<HTMLAnchorElement>('#field')!.href='stage01.html?enemy-idle='+enemy.value}
enemy.onchange=fieldLink;fieldLink();
chapter.onchange=draw;draw();
