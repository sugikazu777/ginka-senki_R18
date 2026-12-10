/**
 * 第1話の進行の保存(Phase 4-3)。
 *
 * load() / store() の形は以前と同じ。中身は、キャンペーンの保存層(src/campaign/)を通す。
 *   - store(s): 進行をキャンペーン状態へ取り込み、キャンペーンのキー(ginka.campaign.v1)と旧キー(ginka.ep01.v1)の両方へ書く。
 *   - load(): キャンペーン状態から、以前と同じ形の進行を作って返す。第1話の再プレイが進行中なら、再プレイの内容。
 * クリア済みの第1話を「はじめから」始めると、再プレイになる(正規の記録・成長・フラグは変わらない)。
 *
 * ?battle=old を付けると、以前の実装のまま、旧キーだけを直接読み書きする(比較用)。
 * 旧キーだけが更新された分は、次に新実装で開いた時に、保存層が取り込む。
 */
import type {StageOne} from '../s01/battle';
import type {Unit} from '../s01/data';
import {CAMPAIGNS} from '../engine/battle/index';
import {CHARACTERS} from '../engine/campaign-state/index';
import {endReplay,type CampaignState} from '../engine/campaign-state/state';
import {EP01_LEGACY,applyLegacy,exportLegacy,legacyConflict} from '../campaign/legacy';
import {CampaignStore} from '../campaign/store';
export const episodeKey='ginka.ep01.v1';
export type CombatSave=Pick<StageOne,'round'|'phase'|'units'|'selectedUnitId'|'activeCommand'|'pendingMove'|'skillUses'|'log'|'lastAction'>;
import {defaultRules, rulesForChapterStart, type BattleProgress} from '../campaign/encounter';
import type {RouteFlags} from './routeFlags';
/**
 * scriptVersion: 戦闘前・戦闘後の台本の版。2 でなければ v1 の途中データなので、その場面の冒頭から v2 で始め直す。
 * routeFlags: リリアルートのフラグ(戦闘と手入れ室が書く)。battleEvents: 進行中の戦闘で、もう表示した戦闘中の会話。
 */
export type Progress=BattleProgress & {scriptVersion?:2;routeFlags?:RouteFlags;battleEvents?:string[];preRoadVersion?:1;townVisits?:string[];scene:number;line:number;minaMet:boolean;minaTemporaryAlly:boolean;eastFarmWolvesRepelled:boolean;minaTrustEstablished:boolean;episode01Completed:boolean;collaborators:string[];result?:'victory'|'defeat';battle?:CombatSave;allies?:Unit[]};
export function initial():Progress{return {scene:1,line:0,minaMet:false,minaTemporaryAlly:false,eastFarmWolvesRepelled:false,minaTrustEstablished:false,episode01Completed:false,collaborators:[]}}

const MAIN=CAMPAIGNS.main;
/** ?battle=old: 以前の実装のまま、旧キーだけを使う */
const legacyOnly=()=>typeof location!=='undefined'&&new URLSearchParams(location.search).get('battle')==='old';
function rawLoad():Progress|null{try{const s=JSON.parse(localStorage.getItem(episodeKey)||'null');return s&&Number.isInteger(s.scene)&&s.scene>=1&&s.scene<=12?s:null}catch{return null}}
function rawStore(s:Progress){localStorage.setItem(episodeKey,JSON.stringify(s))}

/** このページで読んだキャンペーン状態。保存層が使えない時は null(以前の実装と同じ動きにする) */
let opened:{store:CampaignStore;state:CampaignState}|null|undefined;
function campaign(){
 if(opened!==undefined)return opened;
 try{
  const store=new CampaignStore(localStorage),r=store.load();
  // 旧キーから取り込んだ分(旧実装で進めた分、最初の作成)は、その場で保存しておく。後から書かれた内容に、取り込んだばかりの再プレイなどが負けないようにする
  if(r.imported.length)store.save(r.state);
  opened={store,state:r.state};
 }
 catch(e){console.warn('キャンペーンの保存データを読めないので、第1話のセーブだけで続けます',e);opened=null}
 return opened;
}
export function firstChapterStartRules() {
 const c=campaign();
 return c ? rulesForChapterStart(c.state, 0) : defaultRules;
}
/** 読み直す(テストで、ページを開き直したことにする時に使う) */
export function reopenCampaign(){opened=undefined}

export function load():Progress|null{
 if(legacyOnly())return rawLoad();
 const c=campaign();if(!c)return rawLoad();
 const p=exportLegacy(c.state,MAIN,EP01_LEGACY);
 return p&&EP01_LEGACY.valid(p)?p as unknown as Progress:null;
}
export function store(s:Progress){
 if(legacyOnly()){rawStore(s);return}
 const c=campaign();if(!c){rawStore(s);return}
 try{
  c.state=applyLegacy(c.state,MAIN,CHARACTERS,EP01_LEGACY,JSON.parse(JSON.stringify(s)));
  c.store.save(c.state);
 }catch(e){
  // キャンペーン状態へ取り込めない時も、以前と同じように旧キーへは書いて、遊び続けられるようにする(次に開いた時に保存層が取り込む)
  console.warn('第1話の進行をキャンペーン状態へ取り込めなかったので、第1話のセーブへだけ書きます',e);
  rawStore(s);
 }
}

/**
 * 第1話を「はじめから」始めると、進行中の別の章の再プレイを終えることになる場合に、その章の題名を返す。そうでなければ null。
 * (第1話がクリア済みで、別の章の再プレイが進行中の時。再プレイは同時に1つ)
 */
export function otherReplayInProgress():string|null{
 if(legacyOnly())return null;
 const c=campaign();if(!c||!legacyConflict(c.state,EP01_LEGACY,initial()))return null;
 const id=c.state.replay!.chapter,ch=MAIN.chapters.find(x=>x.id===id);
 return ch?.title??id;
}
/** 進行中の別の章の再プレイを終える。プレイヤーが了承した時だけ呼ぶ */
export function endOtherReplay(){
 const c=campaign();if(!c||!c.state.replay||c.state.replay.chapter===EP01_LEGACY.chapter)return;
 c.state=endReplay(c.state);c.store.save(c.state);
}
