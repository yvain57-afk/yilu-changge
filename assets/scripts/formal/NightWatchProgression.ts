export type NightArm='slash'|'bolt'|'ward'|'fan';
export type NightFormation='force'|'vigor'|'tempo'|'magnet';
export type NightUpgrade=NightArm|NightFormation;
export interface NightChoice {
  id:NightUpgrade; title:string; detail:string; rank:number; pair:NightUpgrade; badge:''|'兵阵合璧'|'阵图大成';
}
export const ARMS:NightArm[]=['slash','bolt','ward','fan'];
export const FORMATIONS:NightFormation[]=['force','vigor','tempo','magnet'];
export const NIGHT_PAIRS:Record<NightArm,NightFormation>={slash:'force',ward:'vigor',bolt:'tempo',fan:'magnet'};
export const NIGHT_FORMATION_PAIRS:Record<NightFormation,NightArm>={force:'slash',vigor:'ward',tempo:'bolt',magnet:'fan'};
export const NIGHT_ARM_NAMES:Record<NightArm,string>={slash:'破军刀波',ward:'护阵旋刃',bolt:'诸葛追魂弩',fan:'八阵天火'};
export const NIGHT_FORMATION_NAMES:Record<NightFormation,string>={force:'锋矢杀阵',vigor:'磐石玄甲阵',tempo:'疾风巽阵',magnet:'天罡聚魂阵'};
export const XP_TABLE=[20,34,52,74,102,136,178,228,288,360,445,545,660,790];
export function xpForLevel(level:number){
  return XP_TABLE[level-1]??(XP_TABLE[XP_TABLE.length-1]+150*(level-XP_TABLE.length));
}
const TITLES:Record<NightUpgrade,string>={slash:'霸王裂空斩',ward:'青龙镇岳轮',bolt:'诸葛暴风连弩',fan:'八阵焚天星火',
  force:'七杀戮神阵',vigor:'玄武不动阵',tempo:'风后奇门阵',magnet:'周天星斗阵'};
const DESCRIPTIONS:Record<NightUpgrade,string[]>={
  slash:['挥出青白月牙刀波','前后双月斩，范围增大','三连重斩，击退敌群','四向裂地，剑痕持续斩敌'],
  ward:['两枚飞轮绕身护阵','三枚飞轮，护圈扩大','四枚大飞轮高速护阵','八轮双环绞杀，护盾加速回复'],
  bolt:['双矢贯穿敌阵','三支穿云扇矢','五支疾风连珠箭','七支烈焰箭，箭尽触发风火阵'],
  fan:['锁定敌群降下火柱','两处敌群同时落火','三处敌群同时落火','四方星火聚敌焚阵'],
  force:['全神兵伤害加18%','全神兵伤害加36%','全神兵伤害加55%','阵内敌军易伤，击杀连环爆燃'],
  vigor:['体力上限加30、减伤10%并回血','体力上限加30、减伤18%并回血','体力上限加30、减伤25%并回血','护盾抵消来击，金环震退围军'],
  tempo:['攻速加16%、移速加8%','攻速加32%、移速加16%','攻速加50%、移速加24%','每移动12米卷起旋风，短暂疾行'],
  magnet:['拾取加1.5米，神兵范围加12%','拾取加3米，神兵范围加24%','拾取加4.5米，神兵范围加36%','定时全场吸魂，随后三秒必暴击'],
};
const REFINE:Record<NightUpgrade,string>={slash:'追加一道裂空剑气，范围+8%、攻速+6%、伤害+12%',bolt:'追加一支贯穿火矢，攻速+6%、伤害+12%',ward:'追加两枚旋刃，范围+8%、伤害+12%',fan:'追加一处星火，范围+8%、攻速+6%、伤害+12%',force:'全神兵伤害再加12%，当场震退围军',vigor:'体力上限+5、减伤+2%，恢复体力并立即凝盾',tempo:'攻速再加6%，当场卷起疾风',magnet:'全神兵范围再加8%，吸取范围+0.4米并立即吸魂'};
function refinementDetail(id:NightUpgrade,rank:number){
  if(id==='slash'&&rank>16)return '裂空斩范围+8%、攻速+6%、伤害+12%';
  if(id==='bolt'&&rank>21)return '贯穿火矢攻速+6%、伤害+12%';
  if(id==='ward'&&rank>12)return '旋刃范围+8%、伤害+12%';
  if(id==='fan'&&rank>12)return '星火范围+8%、攻速+6%、伤害+12%';
  if(id==='vigor'&&rank>24)return '体力上限+5，恢复体力并立即凝盾';
  return REFINE[id];
}
export function isNightArm(id:NightUpgrade):id is NightArm {return Object.prototype.hasOwnProperty.call(NIGHT_PAIRS,id);}
export function nightDraft(weapons:Record<NightArm,number>,formations:Record<NightFormation,number>,chest:boolean,random:()=>number){
  const cards:NightChoice[]=[];
  for(const id of [...ARMS,...FORMATIONS]){
    const arm=isNightArm(id),pair=arm?NIGHT_PAIRS[id]:NIGHT_FORMATION_PAIRS[id];
    const rank=(arm?weapons[id]:formations[id])+1;
    if(arm && rank===4 && !formations[NIGHT_PAIRS[id]])continue;
    const badge=rank===4?(arm?'兵阵合璧':'阵图大成'):'';
    const title=rank>=4?TITLES[id]+(rank>4?' · '+(arm?'神兵精炼':'阵图叠境')+'+'+(rank-4):''):arm?NIGHT_ARM_NAMES[id]:NIGHT_FORMATION_NAMES[id];
    cards.push({id,title,detail:rank>4?refinementDetail(id,rank):DESCRIPTIONS[id][rank-1],pair,rank,badge});
  }
  for(let i=cards.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[cards[i],cards[j]]=[cards[j],cards[i]];}
  const newlyAvailable=cards.find(c=>isNightArm(c.id)&&c.rank===1);
  // Shuffle first so ties remain seeded and offers vary. A completed pair always leads the hand.
  cards.sort((a,b)=>Number(b.badge==='兵阵合璧')-Number(a.badge==='兵阵合璧') || (chest?b.rank-a.rank:0));
  const hand=cards.slice(0,3);
  if(!chest && newlyAvailable && !hand.includes(newlyAvailable) && hand.every(c=>c.rank!==1 || !isNightArm(c.id))
    && hand.length===3 && hand[2].badge!=='兵阵合璧')hand[2]=newlyAvailable;
  return hand;
}
