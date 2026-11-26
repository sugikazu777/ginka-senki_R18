import type {StageOne} from '../s01/battle';
import type {Unit} from '../s01/data';
export const episodeKey='ginka.ep01.v1';
export type CombatSave=Pick<StageOne,'round'|'phase'|'units'|'selectedUnitId'|'activeCommand'|'pendingMove'|'skillUses'|'log'|'lastAction'>;
export type Progress={scene:number;line:number;minaMet:boolean;minaTemporaryAlly:boolean;eastFarmWolvesRepelled:boolean;minaTrustEstablished:boolean;episode01Completed:boolean;collaborators:string[];result?:'victory'|'defeat';battle?:CombatSave;allies?:Unit[]};
export function initial():Progress{return {scene:1,line:0,minaMet:false,minaTemporaryAlly:false,eastFarmWolvesRepelled:false,minaTrustEstablished:false,episode01Completed:false,collaborators:[]}}
export function load():Progress|null{try{const s=JSON.parse(localStorage.getItem(episodeKey)||'null');return s&&Number.isInteger(s.scene)&&s.scene>=1&&s.scene<=12?s:null}catch{return null}}
export function store(s:Progress){localStorage.setItem(episodeKey,JSON.stringify(s))}
