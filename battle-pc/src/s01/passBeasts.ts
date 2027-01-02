// LABの原寸と足元の位置。マップ上の座標はそのまま、夕星の翼だけを左へ寄せる。
const species:Record<string,{name:string;width:number;idle:number;foot:number;attack:number;impact:number}> = {
  cavalry:{name:'疾風鹿',width:144,idle:188.63,foot:187.41,attack:224.78,impact:200.32},
  sniper:{name:'雪梟',width:144,idle:181.21,foot:176.28,attack:252.49,impact:180.72},
  berserker:{name:'大牙猪',width:150,idle:188.76,foot:170.74,attack:224.56,impact:184.43},
  knight:{name:'岩鎧獣',width:150,idle:188.76,foot:153.57,attack:198.96,impact:169.82},
  wolf:{name:'影狼',width:144,idle:181.21,foot:152.79,attack:196.09,impact:171.08},
  sorcerer:{name:'鬼火狐',width:144,idle:181.21,foot:187.4,attack:211.86,impact:201.71},
  sieglinde:{name:'金枝の疾風鹿',width:164,idle:206.38,foot:216.74,attack:287.56,impact:213.91},
  margit:{name:'苔冠の岩鎧獣',width:172,idle:216.45,foot:158.57,attack:251.61,impact:173.78},
  odile:{name:'狐火の白姫',width:164,idle:206.38,foot:192.86,attack:259.16,impact:201.59},
  greta:{name:'夕星の雪梟',width:100,idle:173.636,foot:218.52,attack:321.643,impact:200.29},
};
const assets=import.meta.glob<string>('../../../lab/ginka-slg-lab-v0.3.0/assets/beasts/{base,idle,attack,face}-{cavalry,sniper,berserker,knight,margit,greta,wolf,sorcerer,odile,sieglinde}.{webp,png}',
  {eager:true,query:'?url',import:'default'});
const image=(key:string)=>assets['../../../lab/ginka-slg-lab-v0.3.0/assets/beasts/'+key];
export const passBeasts = new Map(Object.entries(species).map(([id,s])=>[id,{
  ...s,url:image('base-'+id+'.webp'),portrait:image('face-'+id+'.webp'),
  sheet:image('idle-'+id+'.webp'),strike:image('attack-'+id+'.png'),
}]));
