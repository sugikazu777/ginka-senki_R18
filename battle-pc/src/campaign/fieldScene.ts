import {apiaryEngine, apiaryTitle} from './apiary';
import apiaryArt from '../../assets/images/collections/tactical-battle/ep04-forest-apiary.png?url';
import apiaryModel from '../../assets/images/collections/tactical-battle/ep04-apiary-model.webp?url';
import apiaryModelHD from '../../assets/images/collections/tactical-battle/ep04-apiary-model-hd.webp?url';
import {apiaryArtwork, apiaryMargin, boardGrid} from './apiaryArtwork';
import {honeyPassEngine, honeyPassGrid, honeyPassTitle} from './honeyPass';
import {honeyPassArtwork, honeyPassMargin} from './honeyPassArtwork';
import honeyPassArt from '../../assets/images/collections/tactical-battle/ep05-honey-pass.png?url';
import ferryBoard from '../../assets/images/collections/tactical-battle/ep07-ferry.webp?url';
import ferryBoardHD from '../../assets/images/collections/tactical-battle/ep07-ferry-hd.webp?url';
import passBoard from '../../assets/images/collections/tactical-battle/ep08-alps.webp?url';
import passBoardHD from '../../assets/images/collections/tactical-battle/ep08-alps-hd.webp?url';
import originalPass from '../../assets/images/collections/tactical-battle/ep08-pass.webp?url';
import villageBoard from '../../assets/images/collections/tactical-battle/ep09-village-model.webp?url';
import villageBoardHD from '../../assets/images/collections/tactical-battle/ep09-village-model-hd.webp?url';
import marshBoard from '../../assets/images/collections/tactical-battle/ep10-marsh.webp?url';
import marshBoardHD from '../../assets/images/collections/tactical-battle/ep10-marsh-hd.webp?url';
import gardenBoard from '../../assets/images/collections/tactical-battle/ep11-garden.webp?url';
import gardenBoardHD from '../../assets/images/collections/tactical-battle/ep11-garden-hd.webp?url';
import starfireBoard from '../../assets/images/collections/tactical-battle/ep12-starfire.webp?url';
import starfireBoardHD from '../../assets/images/collections/tactical-battle/ep12-starfire-hd.webp?url';
import crossingBoard from '../../assets/images/collections/tactical-battle/ep13-golden-crossing.webp?url';
import crossingBoardHD from '../../assets/images/collections/tactical-battle/ep13-golden-crossing-hd.webp?url';
import {forestGateEngine, gardenEngine, goldenCrossingEngine, marshEngine, mistFerryEngine, mountainPassEngine, starfireEngine, villageEngine} from './forestGate';
import gateBoard from '../../assets/images/collections/tactical-battle/ep06-forest.webp?url';
import gateBoardHD from '../../assets/images/collections/tactical-battle/ep06-forest-hd.webp?url';
import originalGate from '../../assets/images/collections/tactical-battle/ep06-miniature.png?url';
import type {BakedBoard, ScenicMargin} from './raisedBoard';
import { bridgeArtGrid, bridgeReviewEngine, bridgeTitle } from './bridgeReview';
import { bridgeArtwork } from './bridgeArtwork';
import bridgeArt from '../../assets/images/collections/tactical-battle/ep03-berna-footpaths.webp?url';
import bridgeModel from '../../assets/images/collections/tactical-battle/ep03-berna-model.webp?url';
import bridgeModelHD from '../../assets/images/collections/tactical-battle/ep03-berna-model-hd.webp?url';
import bridgeDetailArt from '../../assets/images/collections/tactical-battle/ep03-berna-footpaths-windows-hd.webp?url';
import {stableHash} from '../engine/battle/api';
import {den, hollowReviewEngine} from './hollowReview';
import hollowArt from '../../assets/images/collections/tactical-battle/ep02-hollow-west-woodland.webp?url';
import hollowArtHD from '../../assets/images/collections/tactical-battle/ep02-hollow-west-woodland-hd.webp?url';
import hollowTrail from '../../assets/images/collections/tactical-battle/ep02-hollow-footpath-hd.webp?url';
import floatingValley from '../../assets/images/collections/tactical-battle/east-farm-floating-valley.webp?url';
import eastRoadModel from '../../assets/images/collections/tactical-battle/ep01-east-road-model.webp?url';
import eastRoadModelHD from '../../assets/images/collections/tactical-battle/ep01-east-road-model-hd.webp?url';
import floatingCastle from '../../assets/images/collections/tactical-battle/east-farm-floating-castle.webp?url';
import floatingGarden from '../../assets/images/collections/tactical-battle/east-farm-floating-garden.webp?url';
import { eastRoadEngine, type BattleLine } from './eastRoad';
import type { Engine } from '../engine';
import type { Progress as HollowProgress } from '../ep02/progress';
import { campaignSnapshot, type Episode } from './encounter';
import type { Pos } from '../engine/battle/api';

export type FieldStage = Episode | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12;

// 各話の戦場、初期配置を含むルール、目標、演出だけを定義する。
// 枠・カード・能力値・ズームは全戦場で共通。focus は画面中央に寄せるマス。
type FieldScene = {
  title: string;
  engine: Engine;
  objective: string;
  objectiveDetail?: string;
  defeat?: string;
  notice: string;
  opening?: BattleLine;
  focus?: Pos;
  initialZoom?: number;
  reviewId: string;
  map?: {
    image: string;
    moonlit?: boolean;
    valley?: boolean;
    den?: Pos;
    grid?: { ox:number; oy:number; dx:number; dy:number };
    margin?: ScenicMargin;
    raisedArt?: () => Promise<string | HTMLCanvasElement | BakedBoard>;
  };
};

const valleyImages = new Map([
  ['floating-garden', floatingGarden],
  ['floating-castle', floatingCastle],
  ['floating-valley', floatingValley],
]);

export function isFieldPreview(stage: Episode, art: string | null) {
  return stage === 0 ? valleyImages.has(art ?? '') : art === 'floating-hollow' || art === 'hollow-den';
}

export function fieldScene(stage: FieldStage, base: Engine, params: URLSearchParams, two: HollowProgress | null): FieldScene {
  const art = params.get('art'), detail = params.get('detail');
  // Keep the previous miniature available for comparison without changing older review URLs.
  const baseModel = detail === 'model';
  const notice = '味方を選び、移動先と行動を選択してください。';
  switch (stage) {
    case 0: {
      const image = valleyImages.get(art ?? '') ?? floatingValley;
      const useModel = image === floatingValley && detail !== 'standard';
      const model = baseModel ? eastRoadModel : eastRoadModelHD;
      const engine = eastRoadEngine(base.cfg);
      const rows = engine.data.STAGES[0].map;
      return {
        title:'東の街道', engine, reviewId:'ep01-floating-review',
        map: rows.length !== 11 || rows[0].length !== 16 ? undefined : useModel
          ? {image:model, grid:{ox:223.5,oy:531,dx:49,dy:32.6},
            raisedArt:async () => ({composite:model, rim:[[81,621],[717,1043],[1592,462]]})}
          : {image, valley:image === floatingValley},
        // 縦に離れた荷馬車とミーナを、中央のフェーズ表示・下段の案内から外す。
        focus:{x:6.5,y:5.5}, objective:'敵を全て撃退', notice,
      };
    }
    case 1: {
      const title = '倒木の窪み', reviewId = 'ep02-hollow-review';
      // 旧版の途中セーブでは、その戦闘の地形と勝利条件を保持する。
      if (two?.labSnapshot && campaignSnapshot(base, 1, two.labSnapshot).defHash === stableHash({cfg:base.cfg, map:base.data.STAGES[1].map}))
        return {title, reviewId, engine:base, objective:'銀爪の迅狼を撃破', notice};
      const image = art === 'hollow-den' ? (detail === 'original' ? hollowArt : hollowTrail) : hollowArtHD;
      const dx = 43.5, dy = 30.8;
      const route = two?.storyVersion ? two : undefined;
      return {
        title, reviewId, engine:hollowReviewEngine(base.cfg,route),
        map:{image, den, grid:{ox:464.5-(den.x+den.y)*dx, oy:494.8-(den.y-den.x)*dy, dx, dy},
          raisedArt: art === 'hollow-den' ? undefined : async () => image},
        focus:params.get('zoom') === '100' ? den : {x:2,y:3},
        objective:route ? '銀爪の迅狼を退ける' : '小獣を守り、敵を全滅',
        defeat:'窪みへの侵入／味方全滅',
        notice:route?.herbSide ? '苦い草で'+(route.herbSide==='A'?'正面の合流点':'南の獣道')+'を塞ぎました。'
          : route ? '銀爪の迅狼を退け、小獣の親子を守ってください。' : '倒木の親子を守り、戦場の敵を全滅させてください。',
      };
    }
    case 2: {
      const model = baseModel ? bridgeModel : bridgeModelHD;
      const image = detail === 'windows-hd' ? bridgeDetailArt : detail === 'standard' ? bridgeArt : model;
      const engine = bridgeReviewEngine(base.cfg);
      const turns = engine.data.STAGES[stage].turns;
      return {
        title:bridgeTitle, engine, reviewId:'ep03-bridge-review',
        map:{image, grid:bridgeArtGrid, raisedArt:async () => image === model
          ? {composite:image, rim:[[155,644],[727,1049],[1515,491]]}
          : bridgeArtwork(image)},
        // 西の土の側面と谷を左に残し、右に橋と4人の初期配置を収める。
        focus:{x:3.5,y:1.5}, objective:'古橋を'+turns+'ターン防衛',
        notice:'フィオナたちと古橋を'+turns+'ターン守ってください。',
        opening:{trigger:'bridgeStart', speaker:'システム',
          text:'古橋を'+turns+'ターン守り抜きましょう。橋の正面だけでなく、南の獣道から回り込む敵にも注意してください。'},
      };
    }
    case 3: {
      const engine = apiaryEngine(base.cfg);
      const model = baseModel ? apiaryModel : apiaryModelHD;
      const overview = ['30','fit'].includes(params.get('zoom') ?? '');
      return {
        title:apiaryTitle, engine, reviewId:'ep04-apiary-review',
        // The six fences are part of the miniature. Only the original needs the cover overlay.
        map:detail === 'standard'
          ? {image:apiaryArt, grid:boardGrid, margin:apiaryMargin,
            raisedArt:() => apiaryArtwork(apiaryArt, engine.data.STAGES[stage].map)}
          : {image:model, grid:boardGrid, margin:apiaryMargin,
            raisedArt:async () => ({composite:model, rim:[[86,670],[665,1062],[1649,397]]})},
        // 両方の橋と自軍5人を同時に見せる。
        focus:overview ? {x:7.5+apiaryMargin.columns/2,y:5} : {x:4.6,y:3.65}, initialZoom:overview ? .27 : .8,
        objective:'敵を全て撃退（後から現れる敵を含む）', notice,
      };
    }
    case 6: {
      const engine = mistFerryEngine();
      const image = detail === 'standard' ? ferryBoard : ferryBoardHD;
      const zoom = params.get('zoom');
      const overview = zoom === '30' || zoom === 'fit';
      return {
        title:engine.data.STAGES[stage].title, engine, reviewId:'ep07-mist-ferry-review',
        map:{image, grid:{ox:199,oy:510,dx:49,dy:28.4},
          margin:{columns:0,top:100,bottom:92},
          // Follow the bottom of the ravine, including the bend at the water outlet.
          raisedArt:async () => ({composite:image,
            rim:[[134,757],[682,1034],[1040,912],[1080,896],[1100,886],[1470,662]]})},
        focus:overview ? {x:7.5,y:5} : zoom === '100' ? {x:4.8,y:4.7} : {x:9.2,y:3.3},
        initialZoom:overview ? .27 : zoom === '100' ? 1 : .36,
        objective:'敵を全て撃退（後から現れる敵を含む）',
        notice:'二つの吊り橋を渡り、増援を含む全ての敵を撃退してください。',
      };
    }
    case 7: {
      const engine = mountainPassEngine();
      const image = art === 'original' ? originalPass : detail === 'standard' ? passBoard : passBoardHD;
      const zoom = params.get('zoom');
      const overview = zoom === '30' || zoom === 'fit';
      return {
        title:engine.data.STAGES[stage].title, engine, reviewId:'ep08-mountain-pass-review',
        map:{image, grid:{ox:198.5,oy:542,dx:51,dy:29},
          margin:{columns:0,top:154,bottom:38},
          raisedArt:async () => ({composite:image,
            rim:art === 'original' ? false : [[148,711],[703,1031],[1529,562]]})},
        focus:overview ? {x:7.5,y:5} : zoom === '100' ? {x:3.5,y:4} : {x:7.55,y:3.8},
        initialZoom:overview ? .27 : zoom === '100' ? 1 : .42,
        objective:'夕星の雪梟を撃破',
        notice:'山道を抜け、回復の泉にいる夕星の雪梟を倒してください。',
      };
    }
    case 8: {
      const engine = villageEngine();
      const {title, turns} = engine.data.STAGES[stage];
      const image = detail === 'standard' ? villageBoard : villageBoardHD;
      const zoom = params.get('zoom');
      return {
        title, engine, reviewId:'ep09-village-review',
        map:{image, grid:{ox:223,oy:519,dx:49,dy:30.5},
          margin:{columns:0,top:96,bottom:0},
          raisedArt:async () => ({composite:image, rim:[[76,615],[713,1011.5],[1595,462.5]]})},
        focus:{x:7.5,y:5},
        initialZoom:zoom === 'fit' ? .33 : zoom === '30' ? .3 : zoom === '100' ? 1 : .52,
        objective:turns+'ターン生存',
        notice:'広場を守り、'+turns+'ターン持ちこたえてください。',
      };
    }
    case 9: {
      const image = detail === 'standard' ? marshBoard : marshBoardHD;
      const zoom = params.get('zoom');
      return {
        title:'白姫の泉', engine:marshEngine(), reviewId:'ep10-marsh-review',
        map:{image, grid:{ox:259,oy:530,dx:45.75,dy:30},
          margin:{columns:0,top:96,bottom:0},
          raisedArt:async () => ({composite:image, rim:[[118,631.5],[722.5,1015],[1550,501]]})},
        focus:zoom === '100' ? {x:3.5,y:4} : zoom === 'fit' || zoom === '30' ? {x:7.5,y:5} : {x:7.95,y:4.55},
        initialZoom:zoom === 'fit' ? .33 : zoom === '30' ? .3 : zoom === '100' ? 1 : .43,
        objective:'狐火の白姫を撃破',
        notice:'沼を避けて森を進み、泉にいる狐火の白姫を倒してください。',
      };
    }
    case 10: {
      const image = detail === 'standard' ? gardenBoard : gardenBoardHD;
      const zoom = params.get('zoom');
      return {
        title:'眠れる石の庭', engine:gardenEngine(), reviewId:'ep11-garden-review',
        map:{image, grid:{ox:226,oy:524,dx:48,dy:30.5},
          margin:{columns:0,top:96,bottom:0},
          raisedArt:async () => ({composite:image, rim:[[82,620],[706,1016.5],[1570,467.5]]})},
        focus:zoom === '100' ? {x:3.5,y:4} : zoom === 'fit' || zoom === '30' ? {x:7.5,y:5} : {x:7.8,y:4.7},
        initialZoom:zoom === 'fit' ? .33 : zoom === '30' ? .3 : zoom === '100' ? 1 : .39,
        objective:'苔冠の岩鎧獣を撃破',
        objectiveDetail:'奥の祭壇を守る苔冠の岩鎧獣を倒すと勝利します。',
        notice:'石橋を渡り、奥の祭壇を守る苔冠の岩鎧獣を撃破してください。',
      };
    }
    case 11: {
      const image = detail === 'standard' ? starfireBoard : starfireBoardHD;
      const zoom = params.get('zoom');
      return {
        title:'星蛍の森', engine:starfireEngine(), reviewId:'ep12-starfire-review',
        map:{image, moonlit:true, grid:{ox:273,oy:514,dx:48,dy:30.5},
          margin:{columns:0,top:96,bottom:0},
          raisedArt:async () => ({composite:image, rim:[
            [102,610],[388,804],[698,1011],[708,1015],[733,1016],
            [755,1012],[764,1007],[998,851],[1318,638],[1572,471],
          ]})},
        focus:zoom === '100' ? {x:2.5,y:5} : zoom === 'fit' || zoom === '30' ? {x:7.5,y:5} : {x:7.8,y:4.7},
        initialZoom:zoom === 'fit' ? .33 : zoom === '30' ? .3 : zoom === '100' ? 1 : .39,
        objective:'敵の全滅',
        objectiveDetail:'第7ターンまでに現れる増援を含め、すべての敵を倒してください。',
        notice:'森に潜む影狼に注意。背後からの増援に備え、仲間と離れずに戦いましょう。',
      };
    }
    case 12: {
      const image = detail === 'standard' ? crossingBoard : crossingBoardHD;
      const zoom = params.get('zoom');
      return {
        title:'金枝の渡し', engine:goldenCrossingEngine(), reviewId:'ep13-golden-crossing-review',
        map:{image, grid:{ox:241,oy:517,dx:47.8,dy:29.5},
          margin:{columns:0,top:96,bottom:0},
          raisedArt:async () => ({composite:image, rim:[[98,615],[720,1009],[1575,495]]})},
        focus:zoom === '100' ? {x:3.5,y:5.5} : zoom === 'fit' || zoom === '30' ? {x:7.5,y:5} : {x:7.8,y:4.7},
        initialZoom:zoom === 'fit' ? .33 : zoom === '30' ? .3 : zoom === '100' ? 1 : .39,
        objective:'金枝の疾風鹿を撃破',
        objectiveDetail:'対岸の回復の泉にいる金枝の疾風鹿を倒すと勝利します。',
        notice:'石橋と木橋の先には岩鎧獣が待ち構えています。背後からの増援にも注意してください。',
      };
    }
    case 5: {
      const engine = forestGateEngine();
      const moonlit = params.get('light') === 'night';
      const image = art === 'original' ? originalGate : detail === 'standard' ? gateBoard : gateBoardHD;
      const {title} = engine.data.STAGES[stage];
      const close = params.get('zoom') === '100';
      const overview = ['30','fit'].includes(params.get('zoom') ?? '');
      return {
        title, engine, reviewId:'ep06-forest-gate-review',
        map:{image, moonlit, grid:{ox:186,oy:545.5,dx:52,dy:30},
          margin:{columns:0,top:132,bottom:40},
          raisedArt:async () => ({composite:image,
            rim:art === 'original' ? false : [[134,673],[707,1004],[1537,528]]})},
        focus:overview ? {x:7.5,y:5} : close ? {x:6.95,y:7.15} : {x:8.9,y:6.2},
        initialZoom:overview ? .27 : close ? 1 : .55,
        objective:'石門の敵将を撃破',
        objectiveDetail:'街道の石門から5マス以内で行動を確定し、現れた敵将を撃破してください。',
        notice:'人里へ続く道を守れ。街道の石門に近づき、現れた敵将を撃破してください。',
      };
    }
    case 4: {
      const overview = ['30','fit'].includes(params.get('zoom') ?? '');
      return {
        title:honeyPassTitle, engine:honeyPassEngine(base.cfg), reviewId:'ep05-honey-pass-review',
        map:{image:honeyPassArt, grid:honeyPassGrid, raisedArt:() => honeyPassArtwork(honeyPassArt),
          margin:honeyPassMargin},
        focus:overview ? {x:8.6,y:5} : {x:4.6,y:4.25}, initialZoom:overview ? .27 : .8,
        objective:'白傷の大熊を撃破', notice,
      };
    }
  }
}
