import {apiaryEngine, apiaryTitle} from './apiary';
import apiaryArt from '../../assets/images/collections/tactical-battle/ep04-forest-apiary.png?url';
import {apiaryArtwork, apiaryMargin, boardGrid} from './apiaryArtwork';
import {honeyPassEngine, honeyPassGrid, honeyPassTitle} from './honeyPass';
import {honeyPassArtwork, honeyPassMargin} from './honeyPassArtwork';
import honeyPassArt from '../../assets/images/collections/tactical-battle/ep05-honey-pass.png?url';
import passBoard from '../../assets/images/collections/tactical-battle/ep08-alps.webp?url';
import passBoardHD from '../../assets/images/collections/tactical-battle/ep08-alps-hd.webp?url';
import originalPass from '../../assets/images/collections/tactical-battle/ep08-pass.webp?url';
import alpenglow from '../../assets/images/collections/tactical-battle/ep08-sky.png?url';
import {forestGateEngine, mountainPassEngine} from './forestGate';
import gateBoard from '../../assets/images/collections/tactical-battle/ep06-forest.webp?url';
import gateBoardHD from '../../assets/images/collections/tactical-battle/ep06-forest-hd.webp?url';
import originalGate from '../../assets/images/collections/tactical-battle/ep06-miniature.png?url';
import dusk from '../../assets/images/collections/tactical-battle/ep06-sky.png?url';
import type {BakedBoard, ScenicMargin} from './raisedBoard';
import { bridgeArtGrid, bridgeReviewEngine, bridgeTitle } from './bridgeReview';
import { bridgeArtwork } from './bridgeArtwork';
import bridgeArt from '../../assets/images/collections/tactical-battle/ep03-berna-footpaths.webp?url';
import bridgeDetailArt from '../../assets/images/collections/tactical-battle/ep03-berna-footpaths-windows-hd.webp?url';
import {stableHash} from '../engine/battle/api';
import {den, hollowReviewEngine} from './hollowReview';
import hollowArt from '../../assets/images/collections/tactical-battle/ep02-hollow-west-woodland.webp?url';
import hollowArtHD from '../../assets/images/collections/tactical-battle/ep02-hollow-west-woodland-hd.webp?url';
import hollowTrail from '../../assets/images/collections/tactical-battle/ep02-hollow-footpath-hd.webp?url';
import floatingValley from '../../assets/images/collections/tactical-battle/east-farm-floating-valley.webp?url';
import floatingCastle from '../../assets/images/collections/tactical-battle/east-farm-floating-castle.webp?url';
import floatingGarden from '../../assets/images/collections/tactical-battle/east-farm-floating-garden.webp?url';
import { eastRoadEngine, type BattleLine } from './eastRoad';
import type { Engine } from '../engine';
import type { Progress as HollowProgress } from '../ep02/progress';
import { campaignSnapshot, type Episode } from './encounter';
import type { Pos } from '../engine/battle/api';

export type FieldStage = Episode | 2 | 3 | 4 | 5 | 7;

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
    panorama?: string;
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
  const notice = '味方を選び、移動先と行動を選択してください。';
  switch (stage) {
    case 0: {
      const image = valleyImages.get(art ?? '') ?? floatingValley;
      const engine = eastRoadEngine(base.cfg);
      const rows = engine.data.STAGES[0].map;
      return {
        title:'東の街道', engine, reviewId:'ep01-floating-review',
        map: rows.length === 11 && rows[0].length === 16 ? {image, valley:image === floatingValley} : undefined,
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
      const image = detail === 'windows-hd' ? bridgeDetailArt : bridgeArt;
      const engine = bridgeReviewEngine(base.cfg);
      const turns = engine.data.STAGES[stage].turns;
      return {
        title:bridgeTitle, engine, reviewId:'ep03-bridge-review',
        map:{image, grid:bridgeArtGrid, raisedArt:() => bridgeArtwork(image)},
        // 西の土の側面と谷を左に残し、右に橋と4人の初期配置を収める。
        focus:{x:3.5,y:1.5}, objective:'古橋を'+turns+'ターン防衛',
        notice:'フィオナたちと古橋を'+turns+'ターン守ってください。',
        opening:{trigger:'bridgeStart', speaker:'システム',
          text:'古橋を'+turns+'ターン守り抜きましょう。橋の正面だけでなく、南の獣道から回り込む敵にも注意してください。'},
      };
    }
    case 3: {
      const engine = apiaryEngine(base.cfg);
      const overview = ['30','fit'].includes(params.get('zoom') ?? '');
      return {
        title:apiaryTitle, engine, reviewId:'ep04-apiary-review',
        map:{image:apiaryArt, grid:boardGrid, margin:apiaryMargin,
          raisedArt:() => apiaryArtwork(apiaryArt, engine.data.STAGES[stage].map)},
        // 両方の橋と自軍5人を同時に見せる。
        focus:overview ? {x:7.5+apiaryMargin.columns/2,y:5} : {x:4.6,y:3.65}, initialZoom:overview ? .27 : .8,
        objective:'敵を全て撃退（後から現れる敵を含む）', notice,
      };
    }
    case 7: {
      const engine = mountainPassEngine();
      const zoom = params.get('zoom');
      const overview = zoom === '30' || zoom === 'fit';
      return {
        title:engine.data.STAGES[stage].title, engine, reviewId:'ep08-mountain-pass-review',
        map:{image:alpenglow, panorama:alpenglow, grid:{ox:198.5,oy:542,dx:51,dy:29},
          margin:{columns:0,top:154,bottom:38},
          raisedArt:async () => ({composite:art === 'original' ? originalPass : detail === 'standard' ? passBoard : passBoardHD})},
        focus:overview ? {x:7.5,y:5} : zoom === '100' ? {x:3.5,y:4} : {x:7.55,y:3.8},
        initialZoom:overview ? .27 : zoom === '100' ? 1 : .42,
        objective:'夕星の雪梟を撃破',
        notice:'山道を抜け、回復の泉にいる夕星の雪梟を倒してください。',
      };
    }
    case 5: {
      const engine = forestGateEngine();
      const {title} = engine.data.STAGES[stage];
      const close = params.get('zoom') === '100';
      const overview = ['30','fit'].includes(params.get('zoom') ?? '');
      return {
        title, engine, reviewId:'ep06-forest-gate-review',
        map:{image:dusk, panorama:dusk, grid:{ox:186,oy:545.5,dx:52,dy:30},
          margin:{columns:0,top:132,bottom:40},
          raisedArt:async () => ({composite:art === 'original' ? originalGate : detail === 'standard' ? gateBoard : gateBoardHD})},
        focus:overview ? {x:7.5,y:5} : close ? {x:6.95,y:7.15} : {x:8.9,y:6.2},
        initialZoom:overview ? .27 : close ? 1 : .55,
        objective:'街道の石門を制圧',
        objectiveDetail:'魔狼を退け、リリアで街道の石門に進み「制圧」を選択。リリアが戦闘不能なら他の味方でも制圧できます。',
        notice:'人里へ続く道を守れ。魔狼を退け、リリアで石門を制圧してください。',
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
