import {PEOPLE,TREASURES} from './data';

export type TacticStyle='thunder'|'flame'|'command'|'raid'|'breaker'|'heal'|'volley';

export interface TacticSkillDescriptor {
 kind:'support'|'treasure'|'companion'|'commander';
 id:string;
 style:TacticStyle;
 label:string;
 title:string;
 subtitle:string;
 summary:string;
 glyph:string;
 cooldown:number;
 accentColor:string;
}

const TREASURE_SKILLS:Record<string,{style:TacticStyle;label:string;title:string;subtitle:string;summary:string}>={
 taiping:{style:'thunder',label:'天雷',title:'太平要术 · 天雷破阵',subtitle:'落雷轰敌 · 碎甲 3.5 秒 · 援兵 +3',summary:'主动战技「天雷」：召唤天雷群伤碎甲并增援 +3'},
 mengde:{style:'thunder',label:'奇略',title:'孟德新书 · 兵法奇略',subtitle:'雷策破敌 · 碎甲 3.5 秒 · 援兵 +3',summary:'主动战技「奇略」：雷策轰击敌群碎甲并增援 +3'},
 qingnang:{style:'heal',label:'济世',title:'青囊书 · 悬壶济世',subtitle:'救回伤兵 +6 · 翠玉护盾 +4',summary:'主动战技「济世」：立即增援 +6 并凝聚 4 点护盾'},
 yuxi:{style:'command',label:'王道',title:'传国玉玺 · 王道号令',subtitle:'召援 +5 · 护盾 +3 · 全军齐射',summary:'主动战技「王道」：召援 +5、护盾 +3 并立即号令全军齐射'},
 qixing:{style:'heal',label:'续命',title:'七星灯 · 星辉护阵',subtitle:'增援 +6 · 护盾 +4',summary:'主动战技「续命」：立即增援 +6 并补满 4 点护盾'},
 muniu:{style:'command',label:'军资',title:'木牛流马 · 军资驰援',subtitle:'召援 +5 · 护盾 +3 · 全军齐射',summary:'主动战技「军资」：召援 +5、护盾 +3 并触发全军齐射'},
 chitu:{style:'raid',label:'绝尘',title:'赤兔马 · 赤焰绝尘',subtitle:'双锋贯阵 · 疾驰 3.5 秒 · 援兵 +3',summary:'主动战技「绝尘」：双道疾风贯阵，3.5 秒移速攻速提升'},
 dilu:{style:'raid',label:'跃溪',title:'的卢 · 乘险跃溪',subtitle:'双锋贯阵 · 疾驰 3.5 秒 · 援兵 +3',summary:'主动战技「跃溪」：双锋突刺贯阵，3.5 秒移速攻速提升'},
 huxinjing:{style:'breaker',label:'震甲',title:'护心镜 · 震甲反击',subtitle:'宽弧碎甲震退 · 破绽重创 ×1.5',summary:'主动战技「震甲」：宽弧碎甲震退敌阵，对破绽敌将 ×1.5 伤害'},
 jinfanling:{style:'command',label:'鸣帆',title:'锦帆令 · 鸣铃聚兵',subtitle:'召援 +5 · 护盾 +3 · 全军齐射',summary:'主动战技「鸣帆」：召援 +5、护盾 +3 并立即齐射'},
 fengshitu:{style:'raid',label:'锋矢',title:'锋矢图 · 锋矢突阵',subtitle:'双锋贯阵 · 疾驰 3.5 秒 · 援兵 +3',summary:'主动战技「锋矢」：双锋高速贯穿，3.5 秒移速攻速提升'},
 tiebifu:{style:'breaker',label:'裂垒',title:'铁壁符 · 铁壁震击',subtitle:'宽弧碎甲震退 · 破绽重创 ×1.5',summary:'主动战技「裂垒」：巨刃震退碎甲，对破绽敌将 ×1.5 伤害'},
 jingfan:{style:'raid',label:'乘风',title:'惊帆 · 乘风破浪',subtitle:'双锋贯阵 · 疾驰 3.5 秒 · 援兵 +3',summary:'主动战技「乘风」：双道风刃贯阵，3.5 秒移速攻速提升'},
 pozhengu:{style:'breaker',label:'擂鼓',title:'破阵鼓 · 惊雷裂阵',subtitle:'宽弧碎甲震退 · 破绽重创 ×1.5',summary:'主动战技「擂鼓」：擂鼓巨刃碎甲震退，对破绽敌将 ×1.5 伤害'},
 xingjunyaolue:{style:'thunder',label:'神算',title:'行军要略 · 料敌先机',subtitle:'落雷破敌 · 碎甲 3.5 秒 · 援兵 +3',summary:'主动战技「神算」：落雷精准打击敌群并碎甲 3.5 秒'},
 jueying:{style:'raid',label:'掠影',title:'绝影 · 掠影疾袭',subtitle:'双锋贯阵 · 疾驰 3.5 秒 · 援兵 +3',summary:'主动战技「掠影」：双道疾影贯阵，3.5 秒移速攻速提升'},
 yingbianbingshu:{style:'raid',label:'奇袭',title:'应变兵书 · 临机奇袭',subtitle:'双锋贯阵 · 疾驰 3.5 秒 · 援兵 +3',summary:'主动战技「奇袭」：双锋突袭贯阵，3.5 秒移速攻速提升'},
 jiuzhouyin:{style:'command',label:'定鼎',title:'九州印 · 九州定鼎',subtitle:'召援 +5 · 护盾 +3 · 全军齐射',summary:'主动战技「定鼎」：召援 +5、护盾 +3 并号令全军齐射'},
};

const PERSON_STYLE:Record<string,{style:TacticStyle;label:string}>={
 hua:{style:'heal',label:'青囊'},diao:{style:'heal',label:'闭月'},xun:{style:'heal',label:'王佐'},
 lusu:{style:'command',label:'合纵'},liu:{style:'command',label:'仁德'},cao:{style:'command',label:'魏武'},sunquan:{style:'command',label:'制衡'},sunjian:{style:'command',label:'猛虎'},yuan:{style:'command',label:'名门'},
 zhuge:{style:'thunder',label:'神雷'},sima:{style:'thunder',label:'奇策'},guo:{style:'thunder',label:'遗计'},jiao:{style:'thunder',label:'黄天'},
 zhou:{style:'flame',label:'业火'},luxun:{style:'flame',label:'连营'},pang:{style:'flame',label:'凤雏'},
 zhao:{style:'raid',label:'龙胆'},machao:{style:'raid',label:'铁骑'},xiahouyuan:{style:'raid',label:'神速'},taishici:{style:'raid',label:'酣战'},sunce:{style:'raid',label:'小霸'},sunxiang:{style:'raid',label:'枭姬'},jiang:{style:'raid',label:'继志'},liao:{style:'raid',label:'突袭'},zhangren:{style:'raid',label:'伏射'},zhonghui:{style:'raid',label:'疾进'},
 lubu:{style:'breaker',label:'无前'},guan:{style:'breaker',label:'春秋'},zhang:{style:'breaker',label:'咆哮'},dian:{style:'breaker',label:'恶来'},xu:{style:'breaker',label:'虎痴'},huang:{style:'breaker',label:'定军'},ganning:{style:'breaker',label:'锦帆'},zhanghe:{style:'breaker',label:'巧变'},caoren:{style:'breaker',label:'据守'},weiyan:{style:'breaker',label:'狂骨'},dengai:{style:'breaker',label:'凿险'},huangyueying:{style:'breaker',label:'机巧'},xiahou:{style:'breaker',label:'刚烈'},lumeng:{style:'breaker',label:'白衣'},lukang:{style:'breaker',label:'镇疆'},dong:{style:'breaker',label:'暴虐'},
};

const STYLE_COLOR:Record<TacticStyle,string>={
 thunder:'#A9DCFF',
 flame:'#FF9E68',
 command:'#F4C96B',
 raid:'#78EEDB',
 breaker:'#FFB870',
 heal:'#7EF2C2',
 volley:'#EED28A',
};

export function resolveTreasureSkill(id:string):TacticSkillDescriptor|null {
 const t=TREASURES[id];
 if(!t)return null;
 const cfg=TREASURE_SKILLS[id]||{
  style:'thunder' as TacticStyle,
  label:t.ch+'令',
  title:t.name+' · 秘宝显威',
  subtitle:'秘宝破敌 · 碎甲并增援 +3',
  summary:'主动战技「'+t.ch+'令」：轰击敌阵并增援 +3',
 };
 return {
  kind:'treasure',
  id,
  style:cfg.style,
  label:cfg.label,
  title:cfg.title,
  subtitle:cfg.subtitle,
  summary:cfg.summary,
  glyph:t.ch,
  cooldown:9.5,
  accentColor:STYLE_COLOR[cfg.style],
 };
}

export function resolvePersonSkill(id:string,kind:'support'|'companion'='companion'):TacticSkillDescriptor|null {
 const name=PEOPLE[id];
 if(!name)return null;
 const cfg=PERSON_STYLE[id]||{style:'breaker' as TacticStyle,label:'合击'};
 const subtitleByStyle:Record<TacticStyle,string>={
  heal:'救回伤兵 +6 · 翠玉护盾 +4',
  command:'召援 +5 · 护盾 +3 · 全军齐射',
  thunder:'神雷群伤 · 敌阵碎甲 3.5 秒',
  flame:'赤炎燎原 · 灼烧碎甲 3.5 秒',
  raid:'双锋贯阵 · 3.5 秒移速攻速提升',
  breaker:'宽弧碎甲震退 · 敌将破绽 ×1.5',
  volley:'号令部曲立即加发齐射',
 };
 const summaryByStyle:Record<TacticStyle,string>={
  heal:`主动战技「${cfg.label}」：增援 +6 并凝聚 4 点护盾`,
  command:`主动战技「${cfg.label}」：召援 +5、护盾 +3 并号令齐射`,
  thunder:`主动战技「${cfg.label}」：落雷群伤并碎甲 3.5 秒`,
  flame:`主动战技「${cfg.label}」：赤炎轰击敌阵并碎甲 3.5 秒`,
  raid:`主动战技「${cfg.label}」：双锋突刺并获 3.5 秒疾驰加速`,
  breaker:`主动战技「${cfg.label}」：巨刃震退碎甲，敌将破绽 ×1.5`,
  volley:`主动战技「${cfg.label}」：立即触发全军齐射`,
 };
 return {
  kind,
  id,
  style:cfg.style,
  label:cfg.label,
  title:`${name} · ${cfg.label}`,
  subtitle:subtitleByStyle[cfg.style],
  summary:summaryByStyle[cfg.style],
  glyph:name[0],
  cooldown:kind==='support'?9.5:10,
  accentColor:STYLE_COLOR[cfg.style],
 };
}

export function resolveDefaultTactic():TacticSkillDescriptor {
 return {
  kind:'commander',
  id:'commander',
  style:'volley',
  label:'齐射',
  title:'主将号令 · 万箭齐发',
  subtitle:'部曲即刻齐射 · 护阵盾 +2',
  summary:'主动战技「齐射」：号令部曲立即齐射并获 2 点护盾',
  glyph:'射',
  cooldown:8,
  accentColor:STYLE_COLOR.volley,
 };
}
