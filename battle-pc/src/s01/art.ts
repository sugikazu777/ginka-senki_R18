/** Presentation metadata only. No artwork dimensions participate in tactical rules. */
export const portraits:Record<string,string>={
 lilia:new URL('../../assets/images/collections/tactical-battle/portraits-a1/lilia.webp',import.meta.url).href,
 fiona:new URL('../../assets/images/collections/tactical-battle/portraits-a1/fiona.webp',import.meta.url).href,
 mina:new URL('../../assets/images/collections/tactical-battle/portraits-a1/mina.webp',import.meta.url).href,
 serena:new URL('../../assets/images/collections/tactical-battle/portraits-a1/serena.webp',import.meta.url).href,
 elis:new URL('../../assets/images/collections/tactical-battle/portraits-a1/elis.webp',import.meta.url).href,
 rosa:new URL('../../assets/images/collections/tactical-battle/portraits-a1/rosa.webp',import.meta.url).href,
};
// Frontal expressions for the squad cards only. Dialogue art retains its original expression.
export const cardPortraits:Record<string,string>={
 ...portraits,
 lilia:new URL('../../assets/images/collections/tactical-battle/portraits-a1/card-lilia.webp',import.meta.url).href,
 mina:new URL('../../assets/images/collections/tactical-battle/portraits-a1/card-mina.webp',import.meta.url).href,
 elis:new URL('../../assets/images/collections/tactical-battle/portraits-a1/card-elis.webp',import.meta.url).href,
 fiona:new URL('../../assets/images/collections/tactical-battle/portraits-a1/card-fiona.webp',import.meta.url).href,
};
// The detail panel and attack/heal cut-ins share angled portraits. Cards keep frontal portraits.
export const detailPortraits:Record<string,string>={
 lilia:new URL('../../assets/images/collections/tactical-battle/portraits-a1/detail-lilia.webp',import.meta.url).href,
 mina:new URL('../../assets/images/collections/tactical-battle/portraits-a1/detail-mina.webp',import.meta.url).href,
 elis:new URL('../../assets/images/collections/tactical-battle/portraits-a1/detail-elis.webp',import.meta.url).href,
 fiona:new URL('../../assets/images/collections/tactical-battle/portraits-a1/detail-fiona.webp',import.meta.url).href,
 rosa:new URL('../../assets/images/collections/tactical-battle/portraits-a1/detail-rosa.webp',import.meta.url).href,
 serena:new URL('../../assets/images/collections/tactical-battle/portraits-a1/detail-serena.webp',import.meta.url).href,
};
export const unitImages:Record<string,string>={
 lilia:new URL('../../assets/images/collections/tactical-battle/v2/unit-lilia.webp',import.meta.url).href,
 fiona:new URL('../../assets/images/collections/tactical-battle/v2/unit-fiona.webp',import.meta.url).href,
 mina:new URL('../../assets/images/collections/tactical-battle/v2/unit-mina.webp',import.meta.url).href,
 serena:new URL('../../assets/images/collections/tactical-battle/v2/unit-serena.webp',import.meta.url).href,
 elis:new URL('../../assets/images/collections/tactical-battle/v2/unit-elis.webp',import.meta.url).href,
 rosa:new URL('../../assets/images/collections/tactical-battle/v2/unit-rosa.webp',import.meta.url).href,
 wolf:new URL('../../assets/images/collections/tactical-battle/wolf-v17/wolf.webp',import.meta.url).href,
};
export const propImages:Record<string,string>={
 lilyStandard:new URL('../../assets/images/collections/tactical-battle/banner-v8/lily-standard.png',import.meta.url).href,
 wheat:new URL('../../assets/images/collections/tactical-battle/v2/prop-wheat.webp',import.meta.url).href,
 fence:new URL('../../assets/images/collections/tactical-battle/v2/prop-fence.webp',import.meta.url).href,
 cart:new URL('../../assets/images/collections/tactical-battle/v2/prop-cart.webp',import.meta.url).href,
 tree:new URL('../../assets/images/collections/tactical-battle/v2/prop-tree.webp',import.meta.url).href,
 barn:new URL('../../assets/images/collections/tactical-battle/v2/prop-barn.webp',import.meta.url).href,
 tools:new URL('../../assets/images/collections/tactical-battle/v2/prop-tools.webp',import.meta.url).href,
};
export const emblems:Record<string,string>={
 lilia:new URL('../../assets/images/collections/tactical-battle/v2/icon-sword.svg',import.meta.url).href,
 fiona:new URL('../../assets/images/collections/tactical-battle/v2/icon-shield.svg',import.meta.url).href,
 mina:new URL('../../assets/images/collections/tactical-battle/v2/icon-bow.svg',import.meta.url).href,
 serena:new URL('../../assets/images/collections/tactical-battle/v2/icon-staff.svg',import.meta.url).href,
 elis:new URL('../../assets/images/collections/tactical-battle/v2/icon-heal.svg',import.meta.url).href,
 rosa:new URL('../../assets/images/collections/tactical-battle/v2/icon-sword.svg',import.meta.url).href,
};
export const commandIcons:Record<string,string>={
 move:new URL('../../assets/images/collections/tactical-battle/v2/icon-move.svg',import.meta.url).href,
 attack:emblems.lilia,
 skill:new URL('../../assets/images/collections/tactical-battle/v2/icon-skill.svg',import.meta.url).href,
 wait:new URL('../../assets/images/collections/tactical-battle/v2/icon-wait.svg',import.meta.url).href,
};
export const fieldImage=new URL('../../assets/images/collections/tactical-battle/art-v16/field.png',import.meta.url).href;
/** Sprite-relative feet anchors, measured on the trimmed alpha images. */
export const feet:Record<string,{x:number;y:number;height:number}>={
 lilia:{x:.53,y:.985,height:120},fiona:{x:.60,y:.985,height:123},
 mina:{x:.51,y:.985,height:123},serena:{x:.51,y:.985,height:124},
 elis:{x:.53,y:.985,height:120},rosa:{x:.52,y:.985,height:122},
 wolf:{x:.43,y:.94,height:82},
};
export const characterRoles:Record<string,string>={lilia:'白銀騎士団ベルナ駐屯部隊 隊長',fiona:'盾の乙女',mina:'翠風弓士',serena:'蒼星魔導士',elis:'回復要員',rosa:'銀花の騎士団 副隊長'};

export const iconAtlas=new URL('../../assets/images/collections/tactical-battle/generated-v10/icons.png',import.meta.url).href;
export const roleIcons:Record<string,number>={lilia:4,fiona:5,mina:6,serena:7,elis:8,rosa:4,wolf:15};
// Visible alpha-bound centers in each atlas cell (alpha > 50); ignore transparent padding.
// Used only by the map HP badges; keep the artwork's existing scale and aspect ratio.
export const badgeIconAnchors:Record<number,[number,number]>={4:[.5949,.5199],5:[.5311,.5072],6:[.4577,.504],7:[.4195,.4928],8:[.5949,.437],15:[.4131,.3828]};
export const generatedTiles={attack:new URL('../../assets/images/collections/tactical-battle/generated-v11/attack.png',import.meta.url).href,marker:new URL('../../assets/images/collections/tactical-battle/generated-v11/marker.png',import.meta.url).href,move:new URL('../../assets/images/collections/tactical-battle/generated-v13/move.png',import.meta.url).href,selection:new URL('../../assets/images/collections/tactical-battle/generated-v11/selection.png',import.meta.url).href};
// Optical bounds measured from atlas alpha; keeps glyphs centered without resampling source images.
const iconWindows=[[7.8872, 8.0792, 589.4242], [34.9894, 6.7892, 526.7801], [64.6186, 6.3439, 497.9154], [93.0636, 6.5923, 529.3373], [6.7883, 35.1874, 534.5269], [35.3153, 34.6184, 502.5045], [64.0452, 34.7313, 539.8192], [94.3536, 34.1523, 500.1994], [6.7886, 63.5036, 531.9194], [35.2391, 63.3528, 559.1973], [64.1624, 63.1924, 562.0798], [93.1637, 62.954, 542.5049], [6.8366, 92.1846, 539.8192], [34.7928, 93.4564, 480.3677], [63.3827, 92.5679, 519.2547], [94.4088, 93.4565, 488.9842]];
export function iconMarkup(index:number,extra=''){if(index===13)return `<i aria-hidden="true" class="art-icon lily-emblem ${extra}"></i>`;const [x,y,size]=iconWindows[index];return `<i aria-hidden="true" class="art-icon ${extra}" style="--ix:${x}%;--iy:${y}%;--is:${size}%"></i>`}
