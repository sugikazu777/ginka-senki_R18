import scenario from './scenario.json';
export type StoryNode=typeof scenario.nodes[number];
export const story=scenario;
export const nodes=new Map(story.nodes.map(n=>[n.id,n]));
const files=import.meta.glob('../../assets/images/collections/chapter-finale/dialogue/*.{png,webp}',{eager:true,query:'?url',import:'default'}) as Record<string,string>;
const portraitsHD=import.meta.glob('../../assets/images/collections/chapter-finale/portraits-hd/*.png',{eager:true,query:'?url',import:'default'}) as Record<string,string>;
export const asset=(file:string)=>files[`../../assets/images/collections/chapter-finale/dialogue/${file}`];
export const names:Record<string,string>={lilia:'リリア',fiona:'フィオナ',mina:'ミーナ',serena:'セレナ',elis:'エリス',celia:'セリア',lulu:'ルル',hans:'ハンス',goblin:'ゴブリン',player:'従者'};
const fieldScenes = new Set(['scene2', 'scene3', 'round2', 'round3']);
export const liliaArmoredStanding = new URL('../../assets/images/characters/lilia/standing/lilia-armored-front-sword.webp',import.meta.url).href;
export const minaArmoredStanding = new URL('../../assets/images/characters/mina/standing/mina-armored-front-bow.webp',import.meta.url).href;
const fieldStanding: Record<string, string> = {
 lilia:liliaArmoredStanding,
 mina:minaArmoredStanding,
 fiona:new URL('../../assets/images/collections/tactical-battle/v2/unit-fiona.webp',import.meta.url).href,
 serena:new URL('../../assets/images/collections/tactical-battle/v2/unit-serena.webp',import.meta.url).href,
 elis:new URL('../../assets/images/collections/tactical-battle/v2/unit-elis.webp',import.meta.url).href,
 celia:new URL('../../assets/images/collections/tactical-battle/v2/unit-celia.webp',import.meta.url).href,
};
export const innArmoredStanding: Record<string,string> = {
 lilia:liliaArmoredStanding,
 mina:minaArmoredStanding,
};
export const liliaCommand = new URL('../../assets/images/characters/lilia/standing/lilia-armored-command.webp',import.meta.url).href;
export function fieldPortrait(actor: string, scene: string | null) {
 if(scene==='scene2' && actor==='lilia') return liliaCommand;
 if(scene==='round3' && innArmoredStanding[actor]) return innArmoredStanding[actor];
 return scene && fieldScenes.has(scene) ? fieldStanding[actor] : undefined;
}
export const portrait=(actor:string,expression:string|null,scene:string|null)=>{
 const standing = fieldPortrait(actor, scene);
 if (standing) return standing;
 let i=['neutral','smile','blush','surprise','serious','worried'].indexOf(expression||'neutral');if(i<0)i=0;
 if(actor==='elis')i=(scene==='scene1'?0:3)+(expression==='smile'?1:['surprise','worried'].includes(expression||'')?2:0);
 return portraitsHD[`../../assets/images/collections/chapter-finale/portraits-hd/${actor}-${i}.png`];
};
export const titles:Record<string,string>={scene1:'第一場　朝の食卓',optional:'出発前のひととき',scene2:'第二場　出動の決断',scene3:'第三場　東の畑の異変',round2:'ROUND 2　セレナ・エリス合流',round3:'ROUND 3　セリア合流'};
export const locations:Record<string,string>={dining:'銀の小鹿亭 — 朝',courtyard:'宿の裏庭 — 昼前',street:'宿場町ベルナ — 昼過ぎ',field:'東の畑 — 午後'};
export function displayText(text:string,name:string){return text.replaceAll('【プレイヤー名】',name)}
export const SAVE_KEY='ginka.ch01.adv.v1';
export function savedProgress():{id:string;name:string}|null{try{const s=JSON.parse(localStorage.getItem(SAVE_KEY)||'null');return s?.hash===story.sha256&&nodes.has(s.id)&&!String(nodes.get(s.id)?.scene).startsWith('round')?s:null}catch{return null}}
