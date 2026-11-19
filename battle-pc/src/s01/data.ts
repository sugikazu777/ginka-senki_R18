/** GUI v0.1 playtest data. These values/roles are not final character settings. */
export type Pos = {x:number;y:number};
export type Unit = Pos & {id:string;growth?:{name:string;level:number;exp:number;speed:number};name:string;role:string;team:'ally'|'enemy';hp:number;maxHp:number;atk:number;def:number;res:number;hit:number|null;evade:number|null;move:number;range:number;joinRound:number;joined:boolean;acted:boolean;exposed:boolean;skill:'magic'|'heal'|'rose'|null};
export type Tile = Pos & {walk:boolean;h:number;kind:'grass'|'road'|'wheat'|'forest'|'barn'};
export const key=(p:Pos)=>`${p.x},${p.y}`;
export const distance=(a:Pos,b:Pos)=>Math.abs(a.x-b.x)+Math.abs(a.y-b.y);
export const neighbors=(p:Pos)=>[{x:p.x+1,y:p.y},{x:p.x-1,y:p.y},{x:p.x,y:p.y+1},{x:p.x,y:p.y-1}];
export function createMap():Tile[]{
 const map:Tile[]=[];
 for(let y=0;y<12;y++)for(let x=0;x<10;x++){
  const kind=y<2&&x<3?'barn':x===9&&y<7||y===0&&x>5?'forest':x>=4&&x<=5||y===6?'road':(x<3&&y>3||x>6&&y>7)?'wheat':'grass';
  map.push({x,y,kind,walk:kind!=='barn'&&kind!=='forest',h:kind==='forest'?2:kind==='wheat'?1:0});
 }return map;
}
export function createUnits():Unit[]{
 const units:Unit[]=[];
 function add(id:string,name:string,role:string,team:Unit['team'],x:number,y:number,hp:number,atk:number,def:number,move:number,range:number,joinRound:number,skill:Unit['skill']=null){units.push({id,name,role,team,x,y,hp,maxHp:hp,atk,def,res:2,hit:null,evade:null,move,range,joinRound,joined:joinRound===1,acted:false,exposed:false,skill});}
 add('lilia','リリア','騎士（仮）','ally',4,8,32,12,4,3,1,1);
 add('fiona','フィオナ','守護騎士（仮）','ally',6,8,36,10,6,3,1,1);
 add('mina','ミーナ','弓使い（仮）','ally',3,9,26,11,3,3,3,1);
 add('serena','セレナ','魔導士（仮）','ally',2,10,24,13,2,3,3,2,'magic');
 add('elis','エリス','癒し手（仮）','ally',5,11,26,7,3,3,1,2,'heal');
 add('celia','セリア','剣士（仮）','ally',4,10,30,12,4,4,1,3,'rose');
 add('w1','魔狼 W1','魔狼','enemy',4,5,20,8,2,3,1,1);
 add('w2','魔狼 W2','魔狼','enemy',7,4,20,8,2,3,1,1);
 add('w3','魔狼 W3','魔狼','enemy',6,2,22,8,2,3,1,1);
 add('w4','魔狼 W4','増援','enemy',8,2,22,8,2,3,1,2);
 add('w5','魔狼 W5','増援','enemy',7,1,22,8,2,3,1,2);
 add('w6','魔狼 W6','強敵（仮）','enemy',5,0,32,10,3,3,1,3);
 return units;
}

