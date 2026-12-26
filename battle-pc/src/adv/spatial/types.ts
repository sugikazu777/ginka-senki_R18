export type Facing='left'|'right'|'front';
export type Expression='smile'|'surprise'|'bashful'|'calm';
export type Pose='stand'|'lean'|'walk';
export type Performance={atlas:string;frame:number;sequence?:{columns:number;rows:number;frames:number;fps:number};posture?:'sit'|'stand';facing?:Facing};
export type ActorSpec={avoidDialogue?:boolean;id:string;name:string;atlas:string;actingAtlas?:string;standingImage?:string;rightStandingImage?:string;walkFrames?:Record<"left"|"right",number[]>;x:number;y:number;height:number;facing:Facing;visible?:boolean;depth?:boolean;layerDepth?:number;performances?:Record<string,Performance>;initialPerformance?:string};
export type Action=
 | {type:'fade';opacity:number;duration:number}
 | {type:'ambience';sound?:string;level?:number;fadeMs?:number}
 | {type:'musicTrack';src:string}
 | {type:'bgm';level:number;fadeMs?:number}
 | {type:'silenceMusicNow'}
 | {type:'propState';id:string;state:string}
 | {type:'move'|'enter';id:string;x:number;y:number;duration:number;from?:{x:number;y:number}}
 | {type:'exit';id:string;x:number;y:number;duration:number;performance?:string}
 | {type:'facing';id:string;value:Facing}
 | {type:'expression';id:string;value:Expression}
 | {type:'pose';id:string;value:Pose}
 | {type:'camera';x:number;y:number;zoom:number;duration:number}
 | {type:'sound';value:string}
 | {type:'layer';id:string;visible:boolean};
export type DirectionAction=
 | {type:'lookAt';id:string;target:string}
 | {type:'lean';id:string;amount:number;duration:number}
 | {type:'react';id:string;duration:number}
 | {type:'posture';id:string;value:'sit'|'stand'}
 | {type:'cameraFocus';ids:string[];zoom:number;duration:number}
 | {type:'ambient';enabled:boolean};
export type PerformanceAction={type:'perform';id:string;key:string|null};
export type Cue={at:number;action:Action|DirectionAction|PerformanceAction};
export type Beat={id:string;readingLabel?:string;choiceTitle?:string;direction?:string;
 /** 真を返す間、この行を飛ばす(表示条件つきの行)。行へ来るたびに評価する */
 skip?:()=>boolean;
 /** 新規画像が届くまでの仮の画像。画面の隅に「仮」と出す */
 provisional?:boolean;
 choices?:{text:string;disabled?:boolean;sound?:string;onPick?:()=>void}[];image?:string;location?:string;speakerName?:string;timedCut?:boolean;titleCard?:boolean;replayEffect?:string;clickReveal?:{layer:string;readyAt:number};clip?:{actor?:string;src:string;startAt?:number;loop?:boolean;continueLoop?:boolean;cycleSeconds?:number;revealStillOnEnd?:boolean;allowManualPlay?:boolean;syncAudio?:boolean;audible?:boolean;cutEnds?:readonly number[]};captionCues?: readonly {at:number;text:string}[];group?:number;duration:number;voice?:{src:string;durationMs:number;gain?:number};speaker?:string;focusIds?:string[];text:string;lead?:number;dialogue?:{mode:'bubble'|'duo';retain?:string;retainMs?:number};actions:Cue[]};
export type DiningProp={id:string;src:string;x:number;y:number;height:number;depth:number;states?:Record<string,string>;initialState?:string};
export type SpatialScene={preload?:string[];layout?:"dinner-illustration";soundFiles?:Record<string,string>;mix?:{music:number;ambience:number;effects:number};title:string;background:string;evening?:boolean;lighting?:'hearth';musicMood?:'warm'|'homecoming'|'tense';music?:string;musicStartBeat?:number;ending?:{title:string;continueLabel:string;closeLabel:string};fireplace?:boolean;roomTone?:boolean;uiSound?:boolean;steam?:{x:number;y:number;depth:number};extraSteam?:{x:number;y:number;depth:number}[];layers?:{id:string;src:string;clip?:string}[];props?:DiningProp[];actors:ActorSpec[];beats:Beat[]};

