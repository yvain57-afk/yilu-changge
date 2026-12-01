import {R2_PEOPLE} from './R2Art';
import {HomeButtonConfig,homeButtonLayout} from './HomeButtonLayout';
import {HOME_BUTTON_CONFIG} from './HomeButtonConfig';
import {HOME_EDITOR_CONFIG} from './HomeEditorConfig';
import {HomeEditorConfig,HomeEditorItem,HomeElementId,HomeElementKind,homeEditorItem} from './HomeEditor';
import {installHomeEditorPreview} from './HomeEditorPreview';
import {intersection,clipHit,inset,layoutText,MenuViewState,homeLayout,battleHeaderLayout} from './MenuLayout';
import {MenuLayers} from './MenuLayers';
import {NativePaint} from './NativePaint';
import {
 drawPanel,drawCompactPanel,drawCompactCard,drawButton,drawTab,drawCard,
 drawBanner,drawDialog,drawRewardSocket,drawState,drawProgress,drawMedal,
 drawNavBar,drawSegmentedBar,drawFilterPill,drawDetailPill,drawEquipmentSlot,drawHomeTitleCrest,drawResultBadge,drawButtonShimmer,drawMenuEmbers,drawStar,UIRect
} from './UIComponents';
import {evaluateStageRating} from './StageRating';
import {resolveTreasureSkill,resolvePersonSkill,resolveDefaultTactic} from './TacticSkills';
import {NIGHT_GARRISONS,NIGHT_TREASURE_EFFECTS,CHAPTERS,PEOPLE,PERSON_PROFILES,WEAPON_DATA,TREASURES,TUNING,Slot,WeaponId,personRole,MILESTONES,isFortressChapter} from './data';
import {resolveWeaponPresentation,drawWeaponPresentation,presentationBounds} from './WeaponPresentation';
import {rewardLabel,nextMilestoneHint,canSkipPresentation,chapterRewardHint} from './RewardFlow';
import {BRIDGE_BUILD} from './BridgeBuild';
import {FormalStore,NIGHT_FIRST_CLEAR_XP} from './store';
import {nightWatchAssist,nightWatchLoadout} from './NightWatch';
import {NIGHT_FORMATION_NAMES,NIGHT_PAIRS} from './NightWatchProgression';
import {RUN_GROWTH_COPY,treasureGrowth} from './RunGrowth';
import {MANIFEST} from './manifest';
import {Platform} from '../Platform';

const HOME_TITLE_FONT='"Source Han Serif SC","Songti SC","STSong",serif';
export type MenuScreen='loading'|'error'|'home'|'chapters'|'prepare'|'collection'|'battle'|'pause'|'result'|'transition'|'settings'|'person'|'reward'|'render-error'|'item'|'confirm'|'nightBrief'|'night';
export interface MenuHost {
 size:{W:number;H:number;top:number;bottom:number;capsule?:UIRect|null};menu:NativePaint;menuLayers?:MenuLayers;store:FormalStore;platform:Platform;
 screen:MenuScreen;nightGarrisonId?:string|null;chapter:number;tab:string;page:number;screenAge:number;personId:string;
 first:boolean;resultError:string;loadingError:string;runId:string;battle:any;rewardReturn:MenuScreen;
 hits:{id:string;label?:string;x:number;y:number;w:number;h:number;action:()=>void}[];
 pressed:{id:string}|null;resultReceipt:any;
 menuProbe?(stage:string):void;drawHomeArt?(region:{x:number;y:number;w:number;h:number}):void;show(s:MenuScreen):void;drawMenu():void;begin():void;beginNight():void;load():Promise<void>;drawMap():void;
}

/** Uses post-protection troop losses only; a damage source is not a judgement of player error. */
export function resultLossSummary(sources:Record<string,unknown>={}){
 const details:Record<string,[string,string]>={
  gate:['负数门','可以提前选好门；射击能改变门上的数字。'],
  archer:['敌方弓手','可以先击破弓手，或横移避开箭矢落点。'],
  rain:['敌方箭雨','箭雨落下前，可以横移到预警区域外。'],
  cavalry:['骑兵冲撞','骑兵冲锋前，可以移到冲线外，等它冲过后继续推进。'],
  mechanism:['敌方机关','可以先击破机关，或绕开它的攻击区域。'],
  shield:['敌方盾兵','盾兵出手后会露出空隙，可以趁它收招时集中攻击。'],
  guard:['敌方护卫','可以先集中攻击一侧，打开通过敌阵的空隙。'],
  light:['敌方步兵','可以边横移边集火，减少同时贴近的敌兵。'],
  banner:['敌方旗手','可以先击破旗手，削弱附近敌军。'],
  boss:['关底敌将','敌将收招时是反击机会；出手前可以横移避开预警。'],
  officer:['途中敌将','敌将收招时是反击机会；出手前可以横移避开预警。'],
  wall:['路障','可以沿路障空隙通过，再调整队伍位置。'],
  other:['其他攻击','可以调整兵器和编组，再挑战这一关。'],
 };
 const group=(key:string)=>details[key]?key:/gate/.test(key)?'gate':/rain/.test(key)?'rain':/archer|arrow/.test(key)?'archer':/cavalry|charge/.test(key)?'cavalry':/mechanism|trap/.test(key)?'mechanism':/boss/.test(key)?'boss':/officer/.test(key)?'officer':/enemy/.test(key)?'light':'other';
 const totals:Record<string,number>={};
 for(const [key,n] of Object.entries(sources)){if(typeof n!=='number'||!Number.isFinite(n)||n<=0)continue;const id=group(key);totals[id]=(totals[id]||0)+n;}
 const ranked=Object.entries(totals).sort((a,b)=>b[1]-a[1]),total=ranked.reduce((n,[,v])=>n+v,0);
 if(!ranked.length)return '兵力耗尽，本关失败。\n这次没有完整的战损记录，暂时无法判断主要原因。';
 const lines=ranked.slice(0,2).map(([id,n])=>details[id][0]+' · 损失 '+Math.round(n)+' 名'),remaining=ranked.slice(2).reduce((n,[,v])=>n+v,0);
 if(remaining>0)lines.push('其余来源 · 损失 '+Math.round(remaining)+' 名');
 return '兵力耗尽 · 累计战损 '+Math.round(total)+' 名\n'+lines.join('\n')+'\n'+details[ranked[0][0]][1];
}

/** State belongs to one menu router. No gameplay ticks, awards or storage schema live here. */
export class FullMenu {
 homeButtonOverride:HomeButtonConfig|null=null;
 homeEditorOverride:HomeEditorConfig|null=null;homeEditorItems:HomeEditorItem[]=[];
 scroll=0;maxScroll=0;contentTop=0;contentBottom=0;detailKind:'weapon'|'treasure'='weapon';detailId='spear';detailReturn:MenuScreen='collection';
 settingsReturn:MenuScreen='home';confirmTitle='';confirmText='';confirmReturn:MenuScreen='pause';confirmActions:{id:string;label:string;action:()=>void}[]=[];
 reducedMotion=false;lastScreen='';lastTab='';filter='all';focus='';rewardClock=new Map<string,number>();
 textRecords:{text:string;x:number;y:number;size:number;bounds:any;container?:any;layer:string}[]=[];
 itemRecords:{id:string;bounds:any}[]=[];contentHeight=0;private views=new MenuViewState();private headBottom=0;
 private g!:MenuHost;private activePaint:NativePaint|null=null;private inContent=false;private settingsNotice='';private errorExpanded=false;
 private navBackRegistered=false;
 private get p(){return this.activePaint||this.g.menu;}
 private get W(){return this.g.size.W;}
 private get bottom(){return this.g.size.H-this.g.size.bottom-72;}

 scrollBy(delta:number){const next=Math.max(0,Math.min(this.maxScroll,this.scroll+delta));if(next===this.scroll)return false;this.scroll=next;return true;}
 private measure=(s:string,n:number)=>this.g.menuLayers?this.g.menuLayers.measure(s,n):this.g.menu.measure(s,n);

 private label(t:string,x:number,y:number,size=15,color='#F3EEE1',align='left',container?:any,family='Arial'){
  const w=this.measure(t,size),bounds={x:align==='center'?x-w/2:align==='right'?x-w:x,y:y-size*.6,w,h:size*1.2};
  this.textRecords.push({text:t,x,y,size,bounds,container,layer:this.inContent?'content':this.activePaint?'overlay':'fixed'});
  this.g.menuProbe?.('label');this.p.font=`600 ${size}px ${family}`;this.p.fillStyle=color;this.p.textAlign=align;this.p.fillText(t,x,y,family);
 }

 private text(t:string,r:any,size=14,color='#D5DAD7',align='left',family='Arial'){
  const v=layoutText(t,r.w,size,this.measure);
  v.lines.forEach((line,i)=>this.label(line,align==='center'?r.x+r.w/2:align==='right'?r.x+r.w:r.x,r.y+v.lineHeight/2+i*v.lineHeight,size,color,align,r,family));
  return v.height;
 }

 private wrap(t:string,x:number,y:number,w:number,size=14,color='#D5DAD7'){
  return this.text(t,{x,y:y-size*.6,w,h:layoutText(t,w,size,this.measure).height},size,color);
 }

 private hit(id:string,label:string,x:number,y:number,w:number,h:number,action:()=>void){
  const r=this.inContent?clipHit({x,y,w,h},{x:12,y:this.contentTop,w:this.W-24,h:this.contentBottom-this.contentTop}):{x,y,w,h};
  if(r){
   const idx=this.g.hits.findIndex(existing=>existing.id===id);
   const entry={id,label,...r,action:()=>{this.focus=id;action();}};
   if(idx>=0)this.g.hits[idx]=entry;
   else this.g.hits.push(entry);
  }
 }

 private button(id:string,t:string,x:number,y:number,w:number,action:()=>void,tone:'gold'|'navy'|'warning'='navy',disabled=false,style:{height:number;fontSize:number}={height:52,fontSize:15}){
  const h=style.height,size=style.fontSize,r=drawButton(this.p,{x,y,w,h},t,{tone,state:disabled?'disabled':this.g.pressed?.id===id?'pressed':'normal',fontSize:size});
  this.textRecords.push({text:t,x:x+w/2,y:y+h/2,size,bounds:{x:x+(w-this.measure(t,size))/2,y:y+h/2-size*.6,w:this.measure(t,size),h:size*1.2},container:r.content,layer:this.inContent?'content':this.activePaint?'overlay':'fixed'});
  if(!disabled)this.hit(id,t,x,y,w,h,action);
 }

 private header(title:string,sub:string,back?:()=>void,backLabel='返回',showBack=true){
  const {top,W}=this.g.size;
  // Match drawNavBar's title bounds so measuring and drawing wrap on the same line.
  const sidePad=showBack?70:14;
  const titleAvailW=Math.max(80,W-24-sidePad*2);
  const serifFactor=title.includes('·')?1.16:1.06;
  let titleSize=21;
  for(const sz of [21,19,18,17,16]){if(this.measure(title,sz)*serifFactor<=titleAvailW-4){titleSize=sz;break;}titleSize=sz;}
  let subSize=13;
  if(showBack){for(const sz of [13,12,11.5,11]){if(this.measure(sub,sz)<=titleAvailW+6){subSize=sz;break;}subSize=sz;}}
  const t=layoutText(title,titleAvailW,titleSize,this.measure);
  const v=layoutText(sub,W-48,subSize,this.measure);
  const h=Math.max(58,t.height+v.height+24);
  const nav=drawNavBar(this.p,{x:12,y:top,w:W-24,h},{
   showBack,
   backLabel:'‹ '+(backLabel==='返回营地'?'营地':backLabel),
   pressedBack:this.g.pressed?.id==='back',
  });
  this.text(title,{x:nav.titleRect.x,y:nav.content.y+3,w:nav.titleRect.w,h:t.height},titleSize,'#F1D9A0','center',HOME_TITLE_FONT);
  this.text(sub,{x:nav.content.x+6,y:nav.content.y+t.height+6,w:nav.content.w-12,h:v.height},subSize,'#D5DAD7','center');
  if(showBack&&nav.backHit){
   const onBack=back||(()=>this.g.show('home'));
   this.hit('back',backLabel,nav.backHit.x,nav.backHit.y,nav.backHit.w,nav.backHit.h,onBack);
   this.navBackRegistered=true;
  }else{
   this.navBackRegistered=false;
  }
  this.headBottom=top+h+8;
  this.contentTop=this.headBottom;
 }

 private footer(main?:{id:string;label:string;action:()=>void;disabled?:boolean},back:()=>void=()=>this.g.show('home'),hint='',backLabel='返回'){
  this.activePaint=null;this.inContent=false;
  const {top}=this.g.size;
  this.hit('back',backLabel,12,top,68,52,back);
  this.navBackRegistered=true;
  if(!main){
   if(hint)this.label(hint,this.W/2,this.g.size.H-this.g.size.bottom-14,12,'#9AA8B2','center');
   return;
  }
  this.p.fillStyle='rgba(12,24,36,0.96)';
  this.p.fillRect(0,this.bottom-6,this.W,this.g.size.H-this.bottom+6);
  this.button(main.id,main.label,16,this.bottom,this.W-32,main.action,'gold',!!main.disabled);
  if(hint)this.label(hint,this.W/2,this.bottom+63,12,'#B5BEC6','center');
 }

 private visible(y:number,h:number){
  return !!intersection({x:12,y,w:this.W-24,h},{x:12,y:this.contentTop,w:this.W-24,h:this.contentBottom-this.contentTop});
 }

 private surface(y:number,h:number,selected=false,locked=false){
  return inset(drawCompactCard(this.p,{x:16,y,w:this.W-32,h},locked?'locked':selected?'selected':'normal').content,8);
 }

 private list(blocks:{id:string;h:number;draw:(y:number)=>void}[],top=this.headBottom,hasBottomAction=true){
  this.contentTop=top;
  this.contentBottom=hasBottomAction?(this.bottom-8):(this.g.size.H-this.g.size.bottom-24);
  this.contentHeight=blocks.reduce((n,b)=>n+b.h+8,0);
  this.maxScroll=Math.max(0,this.contentHeight-(this.contentBottom-this.contentTop));
  this.scroll=Math.max(0,Math.min(this.scroll,this.maxScroll));
  this.g.menuProbe?.('viewport');
  this.g.menuLayers?.setViewport({x:12,y:top,w:this.W-24,h:Math.max(48,this.contentBottom-top)});
  this.activePaint=this.g.menuLayers?.content||null;this.inContent=true;
  let y=top-this.scroll;
  for(const b of blocks){
   if(this.visible(y,b.h)){
    this.itemRecords.push({id:b.id,bounds:{x:16,y,w:this.W-32,h:b.h}});
    b.draw(y);
   }
   y+=b.h+8;
  }
  this.activePaint=null;this.inContent=false;
 }

 private infoBlock(id:string,body:string,size=14,warning=false){
  const h=layoutText(body,this.W-64,size,this.measure).height+26;
  return{id,h,draw:(y:number)=>{
   this.p.fillStyle=warning?'rgba(51,30,29,.90)':'rgba(15,29,42,.88)';
   this.p.fillRect(16,y,this.W-32,h);
   this.p.strokeStyle=warning?'rgba(244,143,107,.55)':'rgba(196,166,108,.36)';
   this.p.lineWidth=1;
   this.p.strokeRect?.(16.5,y+.5,this.W-33,h-1);
   this.p.fillStyle=warning?'rgba(244,143,107,.68)':'rgba(218,184,116,.58)';
   this.p.fillRect(28,y+2,this.W-56,1);
   this.text(body,{x:30,y:y+13,w:this.W-60,h:h-26},size);
  }};
 }

 private relation(id:string){
  const d=this.g.store.data;
  return d.captures.includes(id)?'收':d.visits.includes(id)?'访':d.allies.includes(id)?'盟':d.seen.includes(id)?'遇':'未遇';
 }

 private figure(id:string,x:number,y:number,w:number,h:number,unknown=false){
  this.g.menuProbe?.('icon');
  const key=[R2_PEOPLE[id],'r27_char_'+id+'_run0','c20_char_'+id+'_run','g_detail_'+id,'g_front_'+id+'Run0','g_boss_'+id+'_idle',...(id==='lubu'?['g_lubuIdle']:[]),'g_portrait_'+id].find(k=>MANIFEST.frames[k]);
  if(!key){
   if(unknown){drawState(this.p,{x:x-w/2,y:y-h,w,h},'locked');return;}
   throw Error('menu_required_person:'+id);
  }
  const f=MANIFEST.frames[key],scale=Math.min(w/f.r[2],h/f.r[3]);
  this.p.frame(key,x,y,h,{
   refH:h/scale,
   visualMode:unknown?'silhouette':'normal',
   silhouette:unknown,
   silhouetteColor:'#16222F',
  });
 }

 private icon(key:string,x:number,y:number,w:number,h=w,locked=false){
  this.g.menuProbe?.('icon');
  const f=MANIFEST.frames[key];
  if(!f)throw Error('menu_required_icon:'+key);
  const sc=Math.min(w/f.r[2],h/f.r[3]);
  this.p.frame(key,x,y,f.r[3]*sc,{
   center:true,
   visualMode:locked?'grayscale':'normal',
   grayscale:locked,
   tint:locked?'#8D99A6':undefined,
  });
  if(locked){
   drawState(this.p,w<=46?{x:x+w/2-9,y:y-h/2,w:12,h:15}:{x:x+w*.18,y:y-h*.38,w:16,h:20},'locked');
  }
 }

 private weaponIcon(id:string){return MANIFEST.frames['c20_icon_'+id]?'c20_icon_'+id:'g_icon_'+id;}
 private hero(x:number,y:number,w:number,h:number){
  const l=this.g.store.loadout(),v=resolveWeaponPresentation(l.startWeaponId as WeaponId,'ready',l.treasures.ma),b=presentationBounds(v,75,150),k=Math.min(w/b.w,h/b.h);
  drawWeaponPresentation(this.p.frame.bind(this.p),v,x+(w-b.w*k)/2-b.x*k,y+(h-b.h*k)/2-b.y*k,75*k,150*k);
 }
 private detail(kind:'weapon'|'treasure',id:string,ret:MenuScreen){this.detailKind=kind;this.detailId=id;this.detailReturn=ret;this.g.show('item');}
 private confirm(title:string,text:string,actions:{id:string;label:string;action:()=>void}[],ret:MenuScreen){this.confirmTitle=title;this.confirmText=text;this.confirmActions=actions;this.confirmReturn=ret;this.g.show('confirm');}

 private equipPerson(id:string){
  const d=this.g.store.data,rel=this.relation(id);
  if(rel==='访'){this.g.store.equipSupport(id);this.g.drawMenu();return;}
  if(rel!=='收')return;
  if(!d.companions.includes(id)&&d.companions.length>=this.g.store.companionLimit){
   this.confirm('随军已满','选择一位替换；其收藏与永久成长保留。',d.companions.map(old=>({
    id:'replace-'+old,
    label:'替换 '+PEOPLE[old],
    action:()=>{d.companions=d.companions.filter(x=>x!==old);this.g.store.equipCompanion(id);this.g.show(this.confirmReturn);}
   })),this.g.screen);
   return;
  }
  this.g.store.equipCompanion(id);this.g.drawMenu();
 }

 draw(g:MenuHost){
  this.g=g;this.activePaint=null;this.inContent=false;this.textRecords=[];this.itemRecords=[];this.navBackRegistered=false;
  const key=[g.screen,g.screen==='prepare'?g.chapter:'',g.tab,this.filter,g.screen==='person'?g.personId:'',g.screen==='item'?this.detailId:'',g.screen==='reward'?g.store.data.pendingRewardPresentation?.key:''].join(':');
  const oldKey=this.views.key,v=this.views.enter(key,this.scroll,g.page,this.focus);
  if(key!==oldKey){this.scroll=v.scroll;g.page=v.page;this.focus=v.focus;}
  this.lastScreen=g.screen;this.lastTab=g.tab;this.maxScroll=0;this.contentTop=g.size.top+108;this.contentBottom=this.bottom-8;
  this.reducedMotion=!!g.platform.book.data.settings.reducedMotion;
  if(!NativePaint.textures.ui_full_components){
   this.p.fillStyle='#101D2B';this.p.fillRect(0,0,this.W,g.size.H);
   this.label(g.screen==='error'?'资源尚未就绪':'一将成军',this.W/2,g.size.H*.35,25,'#F1D9A0','center');
   this.wrap(g.screen==='error'?'加载失败，已保留进度。':'正在加载人物、战场与界面组件',24,g.size.H*.47,this.W-48,14);
   if(g.screen==='error'){
    this.label('重新加载',this.W/2,this.bottom+24,18,'#F1D9A0','center');
    this.hit('retry','重新加载',16,this.bottom,this.W-32,52,()=>{g.show('loading');void g.load();});
   }
   return;
  }
  if(g.screen==='home')this.home();
  if(g.screen==='nightBrief')this.nightBrief();
  if(g.screen==='chapters'||g.screen==='transition')g.drawMap();
  if(g.screen==='prepare')this.prepare();
  if(g.screen==='collection')this.collection();
  if(g.screen==='person')this.person();
  if(g.screen==='item')this.item();
  if(g.screen==='reward')this.reward();
  if(g.screen==='result')this.result();
  if(g.screen==='pause')this.pause();
  if(g.screen==='confirm')this.confirmView();
  if(g.screen==='settings')this.settings();
  if(g.screen==='loading'||g.screen==='error')this.loadView();
  if(g.screen==='battle'){
   const {W,top,capsule}=g.size,{pause}=battleHeaderLayout(W,top,capsule);
   this.hit('pause','暂停战斗',pause.x,pause.y,pause.w,pause.h,()=>g.show('pause'));
   const sk=g.battle?.skillLayout?.(g.size);
   if(sk?.burst){
    this.hit('skill-burst','无双破阵',sk.burst.x,sk.burst.y,sk.burst.w,sk.burst.h,()=>{
     g.battle?.triggerBurstSkill?.();
    });
   }
   if(sk?.tactic){
    this.hit('skill-tactic',sk.info?.label||'秘技',sk.tactic.x,sk.tactic.y,sk.tactic.w,sk.tactic.h,()=>{
     g.battle?.triggerTacticSkill?.();
    });
   }
  }
  this.views.remember(this.scroll,g.page,this.focus);
  if(g.store.notice)this.saveError();
 }

 private home(){
  const g=this.g,{W,H,top,bottom}=g.size,n=g.store.completed,pending=!!g.store.data.pendingRewardPresentation;
  const layout=homeLayout(W,H,top,bottom,pending),l=g.store.loadout(),weapon=WEAPON_DATA[l.startWeaponId as WeaponId],chapter=CHAPTERS[Math.min(19,n)];
  this.homeEditorItems=[];
  const variables={
   '通关数':n,'关数':n+1,'地点':chapter.place,'关名':chapter.title,'兵器':weapon.label,
   '等级':g.store.data.weaponLevels[l.startWeaponId]||1,'成长提示':nextMilestoneHint(n),
   '出征文案':n===0?'开始征程':n===20?'重游山河':'继续征程',
   '关卡提示':n===20?'九州已定，再启征程':'第'+(n+1)+'关 · '+chapter.place+' · '+chapter.title
  };
  const activeEditorConfig=this.homeEditorOverride||HOME_EDITOR_CONFIG;
  const item=(id:HomeElementId,label:string,kind:HomeElementKind,r:{x:number;y:number;w:number;h:number},fontSize=15,text='')=>{
   const value=homeEditorItem(id,label,kind,r,fontSize,text,variables,activeEditorConfig,W,H);
   this.homeEditorItems.push(value);return value;
  };
  const text=(id:HomeElementId,label:string,r:{x:number;y:number;w:number;h:number},size:number,template:string,color:string,family?:string)=>{
   const i=item(id,label,'text',r,size,template);this.text(i.text,i.rect,i.fontSize,color,'left',family);
  };
  const button=(id:HomeElementId,label:string,r:{x:number;y:number;w:number;h:number},template:string,action:()=>void,tone:'gold'|'navy'='navy',fontSize=15)=>{
   const i=item(id,label,'button',r,fontSize,template);
   this.button(id==='reward'?'recover-reward':id,i.text,i.rect.x,i.rect.y,i.rect.w,action,tone,false,{height:i.rect.h,fontSize:i.fontSize});
  };
  const heroTop=Math.max(top+84,layout.hero.y);
  const safeHeroRect={x:layout.hero.x,y:heroTop,w:layout.hero.w,h:Math.max(110,layout.actionTop-heroTop-6)};
  const hero=item('hero','首页人物图','image',safeHeroRect);
  g.drawHomeArt?.(hero.rect);
  drawMenuEmbers(this.p,W,H,g.screenAge,this.reducedMotion);

  const fade=(y:number,h:number,stops:number[][])=>{
   const gradient=this.p.createLinearGradient(0,y,0,y+h);
   gradient.bands=128;
   for(const [at,alpha] of stops)gradient.addColorStop(at,`rgba(8,23,35,${alpha})`);
   this.p.fillStyle=gradient;this.p.fillRect(0,y,W,h);
  };
  fade(0,top+136,[[0,.84],[.58,.42],[1,0]]);
  const titleItem=item('title','游戏标题','text',{x:24,y:top+8,w:layout.titleWidth,h:42},32,'一将成军');
  const progressItem=item('progress','进度文字','text',{x:24,y:top+52,w:W-108,h:22},13,'三国 · 已克 {通关数}/20');
  drawHomeTitleCrest(this.p,titleItem.rect,progressItem.rect,W-88);
  this.p.save();this.p.font=`600 ${titleItem.fontSize}px ${HOME_TITLE_FONT}`;this.p.fillStyle='rgba(20,12,6,0.72)';this.p.textAlign='left';
  this.p.fillText(titleItem.text,titleItem.rect.x+1.5,titleItem.rect.y+(titleItem.fontSize+6)/2+2,HOME_TITLE_FONT);this.p.restore();
  this.text(titleItem.text,titleItem.rect,titleItem.fontSize,'#F6E2AE','left',HOME_TITLE_FONT);
  this.text(progressItem.text,progressItem.rect,progressItem.fontSize,'#EDE1C4','left');
  button('settings','设置按钮',{x:W-82,y:top+14,w:62,h:48},'设置',()=>{this.settingsReturn='home';g.show('settings');},'navy',14);

  fade(layout.fadeTop,H-layout.fadeTop,[[0,0],[.24,.49],[.48,.77],[.74,.92],[1,.97]]);
  const y=layout.actionTop;
  this.p.fillStyle='rgba(224,188,114,0.34)';this.p.fillRect(24,y-8,W-48,1);
  this.p.fillStyle='#E8C67A';this.p.fillRect(24,y-8.5,28,2);

  text('chapter','关卡文字',{x:24,y,w:W-48,h:26},18,'{关卡提示}','#F4DDA4',HOME_TITLE_FONT);
  const icon=item('weaponIcon','兵器图标','image',{x:24,y:y+28,w:28,h:30});
  drawEquipmentSlot(this.p,{x:icon.rect.x-2,y:icon.rect.y-1,w:icon.rect.w+4,h:icon.rect.h+2},'selected');
  this.icon(this.weaponIcon(l.startWeaponId),icon.rect.x+icon.rect.w/2,icon.rect.y+icon.rect.h/2,icon.rect.w-4,icon.rect.h-4);
  text('weapon','兵器与等级文字',{x:60,y:y+32,w:W-84,h:22},14,'出征 {兵器} · 永久 Lv.{等级}','#D5DAD7');
  text('growth','成长提示',{x:24,y:y+64,w:W-48,h:22},12,'{成长提示}','#C9D3D5');

  const cleanButtonConfig:HomeButtonConfig=this.homeButtonOverride||{offsetX:0,offsetY:0,widthPercent:100,height:54,fontSize:17};
  const start=homeButtonLayout(W,H,top,bottom,pending,cleanButtonConfig);
  button('start','主出征按钮',start,'{出征文案}',()=>{g.chapter=Math.min(19,n);g.tab='weapons';g.page=0;g.show('prepare');},'gold',start.fontSize);
  if(!this.reducedMotion){
   const cycle=g.screenAge%3.2;
   if(cycle<0.65)drawButtonShimmer(this.p,start,cycle/0.65);
  }
  if(!layout.compactModes)this.button('night-watch','孤城夜守 · 割草守城',16,layout.nightY,W-32,()=>{g.nightGarrisonId=null;g.show('nightBrief');},'navy',false,{height:48,fontSize:16});
  const canShare=g.platform.canShareGame,navGap=canShare?8:12;
  const first=layout.compactModes?1:0,navColumns=(canShare?3:2)+first,navWidth=(W-32-navGap*(navColumns-1))/navColumns;
  const navFont=navWidth<80?12:15;
  const navRect=(column:number)=>({x:16+column*(navWidth+navGap),y:layout.navY,w:navWidth,h:50});
  if(layout.compactModes){
   const r=navRect(0),cx=r.x+r.w/2;
   drawButton(this.p,r,'',{tone:'navy',state:g.pressed?.id==='night-watch'?'pressed':'normal'});
   this.label('孤城夜守',cx,r.y+17,navFont,'#f3eee1','center',r);
   this.label('割草守城',cx,r.y+34,11,'#d5be89','center',r);
   this.hit('night-watch','孤城夜守 · 割草守城',r.x,r.y,r.w,r.h,()=>{g.nightGarrisonId=null;g.show('nightBrief');});
  }
  button('chapters','山河地图按钮',navRect(first),'山河地图',()=>g.show('chapters'),'navy',navFont);
  button('collection','军中图鉴按钮',navRect(first+1),'军中图鉴',()=>{g.tab='people';g.page=0;g.show('collection');},'navy',navFont);
  if(canShare){
   const share=navRect(first+2);
   this.button('share','分享游戏',share.x,share.y,share.w,()=>g.platform.shareGame(),'navy',false,{height:share.h,fontSize:navFont});
  }
  if(pending)button('reward','待领奖按钮',{x:16,y:layout.rewardY,w:W-32,h:50},'继续查看已存奖励',()=>{g.rewardReturn='home';g.show('reward');},'navy',15);
  installHomeEditorPreview(this,g);
 }

 private nightBrief(){
  const g=this.g,loadout=g.store.loadout(),id=loadout.startWeaponId as WeaponId;
  const city=g.store.unlockedNightGarrisons.find(c=>c.id===g.nightGarrisonId);
  this.header(city?.title||'孤城夜守','兵阵合璧 · 名将守城',()=>g.show('home'),'返回营地');
  const best=g.store.nightBestKills;
  const assist=nightWatchAssist(loadout.companions[0]);
  const levelFor=(key:string)=>({weaponLevel:loadout.weaponLevels[key]||1});
  const blocks=[
   {id:'night-mission',h:132,draw:(y:number)=>{
    const r=this.surface(y,132,true),left=94;
    this.hero(r.x,r.y,left-8,r.h);
    const x=r.x+left,w=r.w-left;
    this.text(city?city.city+' · 守住城关':'营地演武 · 守住孤城',{x,y:y+19,w,h:28},21,'#f6d79b','left',HOME_TITLE_FONT);
    this.text('九十秒，夺先锋兵匣。\n三分钟后，迎战破城校尉。',{x,y:y+55,w,h:61},14,'#e1e5d9');
   }},
   this.infoBlock('night-controls','单指拖动走位，神兵自动出手。敌军从校场四面列队而来，绕开合围，折回收取将魂。'),
   {id:'night-arsenal',h:108,draw:(y:number)=>{
    const r=this.surface(y,108),arms=[['guandao','刀波','slash'],['duanji','旋刃','ward'],['liannu','追魂弩','bolt'],['huaji','天火阵','fan']] as const;
    arms.forEach(([weapon,name,arm],i)=>{
     const cx=r.x+(i+.5)*r.w/arms.length;
     drawEquipmentSlot(this.p,{x:cx-19,y:y+12,w:38,h:38});
     this.icon(this.weaponIcon(weapon),cx,y+31,30);
     this.label(name,cx,y+65,13,'#f0dfb7','center');
     this.label(NIGHT_FORMATION_NAMES[NIGHT_PAIRS[arm]],cx,y+85,11,'#bddace','center');
    });
   }},
   this.infoBlock('night-loadout',nightWatchLoadout(id,levelFor(id))+'\n'+(assist?assist+' · 中途破围救出后参战':'开局孤身守城，循烽火救出援将，最多两位并肩作战。')),
   this.infoBlock('night-build','神兵三星，配对古阵至少一星，就有机会选到四阶合璧超武。古阵本身也可升到四星；此后继续精炼 ★4+N，选中当场爆发。'),
  ];
  if(loadout.weapons.length>1)blocks.push({id:'night-gear',h:50,draw:(y:number)=>{
   this.button('night-gear','更换营中兵器',24,y,this.W-48,()=>{
    this.confirm('更换营中兵器','征程和夜守共用这次选择。',loadout.weapons.map(key=>({
     id:'night-equip-'+key,label:WEAPON_DATA[key as WeaponId].label+' · Lv.'+levelFor(key).weaponLevel,
     action:()=>{g.store.selectWeapon(key);g.show('nightBrief');}
    })),'nightBrief');
   },'navy',false,{height:50,fontSize:14});
  }});
  blocks.push(this.infoBlock('night-treasures','当前生效宝物\n'+(Object.values(loadout.treasures).filter((key):key is string=>!!key).map(key=>TREASURES[key].name+' · '+NIGHT_TREASURE_EFFECTS[key]).join('\n')||'尚未佩戴宝物')));
  blocks.push(this.infoBlock('night-link','每通两关行军，解锁一座驻城。首胜得虎符：军功 +35，行军开局永久 +2 精兵。驻守不阻挡主线，营地演武随时可玩。'));
  for(const c of g.store.unlockedNightGarrisons)blocks.push({id:'night-city-'+c.id,h:58,draw:(y:number)=>{
   const won=g.store.data.nightGarrisons.includes(c.id);
   this.button('night-city-'+c.id,(c.id===city?.id?'当前驻守 · ':won?'虎符已得 · ':'敌军夜袭 · ')+c.city,24,y,this.W-48,()=>{g.nightGarrisonId=c.id;g.show('nightBrief');},won?'navy':'gold',false,{height:50,fontSize:14});
  }});
  if(city)blocks.push({id:'night-practice',h:58,draw:(y:number)=>this.button('night-practice','返回营地自由演武',24,y,this.W-48,()=>{g.nightGarrisonId=null;g.show('nightBrief');},'navy',false,{height:50,fontSize:14})});
  blocks.push(this.infoBlock('night-record',(city?(g.store.data.nightGarrisons.includes(city.id)?city.city+'虎符已领取':city.city+'首胜：军功 +35 · 行军开局永久 +2'):(g.store.nightCleared?'演武首胜军功已领取':'首次演武获胜可得 '+NIGHT_FIRST_CLEAR_XP+' 军功，可回营升级兵器'))+(best?'\n校场最高击退 '+best+' 人':'')));
  this.list(blocks);
  this.footer({id:'night-depart',label:city?'驻守'+city.city:'入城迎敌',action:()=>g.beginNight()},()=>g.show('home'));
 }

 private tabs(ids:string[],names:string[],y=this.headBottom){
  const items=ids.map((id,i)=>({id,label:names[i]}));
  const bar=drawSegmentedBar(this.p,{x:16,y,w:this.W-32,h:46},items,this.g.tab);
  bar.segments.forEach(seg=>{
   this.hit('tab-'+seg.id,seg.label,seg.rect.x,y,seg.rect.w,48,()=>{
    if(this.g.tab!==seg.id){this.g.tab=seg.id;this.g.page=0;this.scroll=0;}
    this.g.drawMenu();
   });
  });
  this.contentTop=y+54;
 }

 private prepare(){
  const g=this.g,l=g.store.loadout(),W=this.W,c=CHAPTERS[g.chapter];
  this.header('第'+(g.chapter+1)+'关 · '+c.place,(isFortressChapter(g.chapter)?'【雄关强敌】 ':'')+'敌将 '+PEOPLE[c.boss]+' · '+(c.keyMechanic||'数值门与敌阵推进'),()=>g.show('home'));
  const y=this.headBottom;
  const box=drawCompactPanel(this.p,{x:16,y,w:W-32,h:130},'normal'),r=inset(box.content,6);
  const selected=l.startWeaponId as WeaponId,lv=g.store.data.weaponLevels[selected]||1;
  const owner=WEAPON_DATA[selected].owner;
  const curTactic=l.support?resolvePersonSkill(l.support,'support'):(['dian','qi','ma'] as Slot[]).map(s=>l.treasures[s]?resolveTreasureSkill(l.treasures[s]!):null).find(Boolean)||(l.companions[0]?resolvePersonSkill(l.companions[0],'companion'):resolveDefaultTactic());
  const resonanceLine=owner?(l.companions.includes(owner)||l.support===owner?'已共鸣：'+PEOPLE[owner]+' · 主将伤害 +25%':l.allies.includes(owner)?'盟约：'+PEOPLE[owner]+' · 主将伤害 +50%':'配合'+PEOPLE[owner]+'可激活共鸣'):'长枪可配合任何随军，宝物被动照常生效';
  drawEquipmentSlot(this.p,{x:r.x,y:r.y,w:50,h:50},'selected');
  this.hero(r.x+3,r.y+3,44,44);
  const lineupBtnW=64,lineupBtnX=r.x+r.w-lineupBtnW;
  const infoW=Math.max(80,lineupBtnX-(r.x+60)-8);
  this.text(WEAPON_DATA[selected].label,{x:r.x+60,y:r.y+4,w:infoW,h:20},15,'#F1D9A0');
  this.text('永久 Lv.'+lv+' · 战技「'+(curTactic?.label||'齐射')+'」',{x:r.x+60,y:r.y+26,w:infoW,h:18},12,'#C7D1D6');
  this.button('view-lineup','编组',lineupBtnX,r.y+1,lineupBtnW,()=>{
   this.confirm('当前编组','主将 '+WEAPON_DATA[selected].label+'\n随军 '+(l.companions.map(id=>PEOPLE[id]).join('、')||'未编入')+' · 支援 '+(PEOPLE[l.support||'']||'未编入')+'\n'+resonanceLine,[
    {id:'lineup-weapon',label:'查看当前兵器',action:()=>this.detail('weapon',selected,'prepare')},
    {id:'lineup-tactic',label:'兵法 · '+(l.tactic==='zhenjun'?'震军':'贯阵')+' · 切换',action:()=>{
     g.store.equipTactic();
     if(g.screen==='confirm'){
      const current=g.store.loadout().tactic;
      this.confirmActions.find(a=>a.id==='lineup-tactic')!.label='兵法 · '+(current==='zhenjun'?'震军':'贯阵')+' · 切换';
      g.drawMenu();
     }
    }}
   ],'prepare');
  },'navy',false,{height:48,fontSize:14});
  this.p.fillStyle='rgba(196,166,108,0.28)';this.p.fillRect(r.x,r.y+56,r.w,1);
  this.text('随军 '+(l.companions.map(id=>PEOPLE[id]).join('、')||'未编入')+' · 支援 '+(PEOPLE[l.support||'']||'未编入'),{x:r.x,y:r.y+61,w:r.w,h:18},12);
  const slots=(['dian','qi','ma'] as Slot[]).map(slot=>({dian:'典',qi:'器',ma:'骑'}[slot])+' '+(l.treasures[slot]?TREASURES[l.treasures[slot]!].name:g.store.slotOpen(slot)?'空':'锁'));
  this.text(slots.join(' · '),{x:r.x,y:r.y+81,w:r.w,h:18},12,'#BAC6CE');

  this.tabs(['companions','support','treasures','weapons'],['随军','支援','宝物','兵器'],y+136);
  const weapon=g.tab==='weapons',treasure=g.tab==='treasures',owned=(id:string)=>weapon?g.store.data.weapons.includes(id):treasure?g.store.data.treasures.includes(id):true;
  let rows=weapon?Object.keys(WEAPON_DATA):treasure?Object.keys(TREASURES):g.tab==='support'?g.store.data.visits:g.store.data.captures;
  const isSelected=(id:string)=>weapon?l.startWeaponId===id:treasure?l.treasures[TREASURES[id].slot]===id:g.tab==='support'?l.support===id:l.companions.includes(id);
  rows=rows.map((id,i)=>({id,i,priority:isSelected(id)?0:owned(id)?1:2})).sort((a,b)=>a.priority-b.priority||a.i-b.i).map(v=>v.id);

  const weaponRole:Record<string,string>={spear:'直刺穿透',guandao:'宽弧横扫',shemao:'高频连刺',huaji:'重击破甲',guding:'斩将强攻',shuangji:'双戟爆发',yitian:'清阵剑气',qinggang:'疾速破阵',shuanggu:'双剑连斩',liannu:'密集连射',duanji:'二连突刺',tiesuodao:'超宽横扫',goulianqiang:'贯阵破甲',dundao:'减伤护阵',yanlinggong:'远距狙杀',jiguannu:'三连爆矢'};
  const blocks=rows.map(id=>{
   const name=weapon?WEAPON_DATA[id as WeaponId].label:treasure?TREASURES[id].name:PEOPLE[id];
   const desc=weapon?(owned(id)?(weaponRole[id]||'主将兵器')+' · Lv.'+(g.store.data.weaponLevels[id]||1):'第'+(CHAPTERS.findIndex(ch=>ch.weapon===id)+1)+'关首通获得'):treasure?({dian:'典籍',qi:'器物',ma:'坐骑'}[TREASURES[id].slot])+' · '+(owned(id)?'战技「'+(resolveTreasureSkill(id)?.label||'秘技')+'」':'未获得')+' · '+treasureGrowth(id).summary.split('：')[0]:personRole(id)+(resolvePersonSkill(id,g.tab==='support'?'support':'companion')?' · 战技「'+resolvePersonSkill(id,g.tab==='support'?'support':'companion')!.label+'」':'');
   const estTextW=Math.max(100,W-206);
   const titleH=layoutText(name,estTextW,15,this.measure).height,descH=layoutText(desc,estTextW,12,this.measure).height,h=Math.max(82,titleH+descH+34);
   return{id,h,draw:(ry:number)=>{
    const isOwned=owned(id),sel=isSelected(id),rc=this.surface(ry,h,sel,!isOwned);
    const slotRect={x:rc.x+2,y:ry+Math.round((h-48)/2),w:48,h:48};
    drawEquipmentSlot(this.p,slotRect,!isOwned?'locked':sel?'selected':'normal');
    if(weapon)this.icon(this.weaponIcon(id),slotRect.x+24,slotRect.y+24,38,40,!isOwned);
    else if(treasure)this.icon(TREASURES[id].icon,slotRect.x+24,slotRect.y+24,38,40,!isOwned);
    else this.figure(id,slotRect.x+24,slotRect.y+45,40,42,false);
    const detailW=56,detailX=rc.x+rc.w-detailW-2,textX=slotRect.x+slotRect.w+12,textW=Math.max(88,detailX-textX-10);
    const textBlockH=titleH+descH+4,textTop=ry+Math.round((h-textBlockH)/2);
    this.text((sel?'✓ ':'')+name,{x:textX,y:textTop,w:textW,h:titleH},15,isOwned?'#F1D9A0':'#9CA8B2');
    this.text(desc,{x:textX,y:textTop+titleH+4,w:textW,h:descH},12,isOwned?'#D5DAD7':'#8E9AA4');
    this.hit((weapon?'select-':treasure?'treasure-':g.tab==='support'?'support-':'comp-')+id,name,16,ry,Math.max(120,detailX-22),h,()=>{
     if(!isOwned){this.detail(weapon?'weapon':'treasure',id,'prepare');return;}
     if(weapon){g.store.selectWeapon(id);this.scroll=0;}
     else if(treasure){
      const t=TREASURES[id],old=l.treasures[t.slot];
      if(!g.store.slotOpen(t.slot)){this.detail('treasure',id,'prepare');return;}
      if(old&&old!==id){
       this.confirm('替换'+({dian:'典籍',qi:'器物',ma:'坐骑'}[t.slot]),TREASURES[old].name+' → '+t.name,[{id:'replace-treasure',label:'确认佩戴',action:()=>{g.store.equipTreasure(id);g.show('prepare');}}],'prepare');
       return;
      }
      g.store.equipTreasure(id);
     }else this.equipPerson(id);
     g.drawMenu();
    });
    const detailId='detail-'+id,detailY=ry+(h-48)/2;
    const face={x:detailX,y:ry+Math.round((h-28)/2),w:detailW,h:28};
    drawDetailPill(this.p,face,g.pressed?.id===detailId);
    this.label('详情',face.x+face.w/2,face.y+face.h/2,13,'#DDC892','center',face);
    this.hit(detailId,'详情',detailX-6,detailY,detailW+10,48,()=>{
     if(weapon||treasure)this.detail(weapon?'weapon':'treasure',id,'prepare');
     else{g.personId=id;this.detailReturn='prepare';g.show('person');}
    });
   }};
  });
  if(!rows.length)blocks.push(this.infoBlock('empty',g.tab==='support'?'第二关寻访后开放支援。主将已整装，可直接出征。':'通关后可邀请同袍。主将已整装，可直接出征。'));
  blocks.push(this.infoBlock('run-growth-guide','本关边打边成长\n'+(weapon?RUN_GROWTH_COPY.weapon:treasure?RUN_GROWTH_COPY.treasure:RUN_GROWTH_COPY.general)+'\n'+RUN_GROWTH_COPY.persistence));
  blocks.push({id:'tactic',h:60,draw:(ry:number)=>{
   const rc=this.surface(ry,60);
   this.text('兵法 · '+(l.tactic==='zhenjun'?'震军':'贯阵')+' · 点击切换',{x:rc.x,y:rc.y,w:rc.w,h:rc.h},14,'#F1D9A0');
   this.hit('tactic','切换兵法',16,ry,W-32,60,()=>{g.store.equipTactic();g.drawMenu();});
  }});
  if(g.store.data.weaponTrialPrevious&&g.store.data.weaponTrialPrevious!==selected){
   blocks.push({id:'restore',h:50,draw:(ry:number)=>this.button('restore-weapon','恢复原兵器',16,ry,W-32,()=>{
    const id=String(g.store.data.weaponTrialPrevious);g.store.data.weaponTrialPrevious=null;g.store.selectWeapon(id);g.drawMenu();
   },'navy',false,{height:50,fontSize:14})});
  }
  blocks.push(this.infoBlock('treasure-summary',(['dian','qi','ma'] as Slot[]).map(slot=>({dian:'典籍',qi:'器物',ma:'坐骑'}[slot])+'：'+(l.treasures[slot]?TREASURES[l.treasures[slot]!].name:g.store.slotOpen(slot)?'未佩戴':'槽未开')).join('\n')));
  this.list(blocks,this.contentTop,true);
  this.footer({id:'depart',label:'出征',action:()=>g.begin(),disabled:!!g.store.notice},()=>g.show('home'),this.maxScroll?'上滑查看 · 详情返回保留位置':'编组已就绪');
 }

 private collection(){
  const g=this.g,d=g.store.data;
  if(!['people','weapons','treasures'].includes(g.tab))g.tab='people';
  const peopleIds=Object.keys(PEOPLE);
  const weaponIds=Object.keys(WEAPON_DATA);
  const treasureIds=Object.keys(TREASURES);
  const seenPeopleCount=new Set(peopleIds.filter(id=>this.relation(id)!=='未遇')).size;
  const captureCount=new Set(d.captures.filter(id=>PEOPLE[id])).size;
  const visitCount=new Set(d.visits.filter(id=>PEOPLE[id])).size;
  const allyCount=new Set(d.allies.filter(id=>PEOPLE[id])).size;
  const ownedWeaponCount=new Set(d.weapons.filter(id=>WEAPON_DATA[id as WeaponId])).size;
  const ownedTreasureCount=new Set(d.treasures.filter(id=>TREASURES[id])).size;

  let headerTitle='军中图鉴 · 人物';
  let headerSub=`已遇 ${seenPeopleCount}/${peopleIds.length} · 收服 ${captureCount} · 支援 ${visitCount} · 盟约 ${allyCount}`;
  if(g.tab==='weapons'){
   const curWeapon=WEAPON_DATA[g.store.loadout().startWeaponId as WeaponId]?.label||'长枪';
   headerTitle='军中图鉴 · 兵器';
   headerSub=`已获得 ${ownedWeaponCount}/${weaponIds.length} · 出征 ${curWeapon} · 军功 ${d.xp}`;
  }else if(g.tab==='treasures'){
   const equippedCount=(['dian','qi','ma'] as Slot[]).filter(s=>g.store.loadout().treasures[s]).length;
   headerTitle='军中图鉴 · 宝物';
   headerSub=`已收藏 ${ownedTreasureCount}/${treasureIds.length} · 已佩戴 ${equippedCount}/3`;
  }
  this.header(headerTitle,headerSub,()=>g.show('home'));
  this.tabs(['people','weapons','treasures'],['人物','兵器','宝物']);

  const filters=g.tab==='people'?['all','seen','companion','support','ally']:['all','owned'];
  const names=g.tab==='people'?['全部','已遇','随军','支援','盟约']:[g.tab==='weapons'?'全部':'全部',g.tab==='weapons'?'已获得':'已收藏'];
  const active=filters.includes(this.filter)?this.filter:'all';
  const fy=this.contentTop,w=(this.W-32-6*(filters.length-1))/filters.length;
  filters.forEach((f,i)=>{
   const x=16+i*(w+6);
   drawFilterPill(this.p,{x,y:fy,w,h:34},names[i],active===f);
   this.hit('filter-'+f,names[i],x,fy-6,w,48,()=>{if(this.filter!==f){this.filter=f;g.page=0;}g.drawMenu();});
  });

  let ids=g.tab==='people'?peopleIds:g.tab==='weapons'?weaponIds:treasureIds;
  ids=ids.filter(id=>g.tab==='people'
   ?(active==='all'||active==='seen'&&this.relation(id)!=='未遇'||active==='companion'&&d.captures.includes(id)||active==='support'&&d.visits.includes(id)||active==='ally'&&d.allies.includes(id))
   :(active==='all'||(g.tab==='weapons'?d.weapons:d.treasures).includes(id))
  );

  const start=fy+44,end=this.g.size.H-this.g.size.bottom-64,rowH=132,rows=Math.max(1,Math.floor((end-start)/(rowH+8))),per=rows*2,pages=Math.max(1,Math.ceil(ids.length/per));
  g.page=Math.max(0,Math.min(g.page,pages-1));
  const cw=(this.W-44)/2;
  this.contentTop=start;this.contentBottom=end;
  g.menuLayers?.setViewport({x:12,y:start,w:this.W-24,h:Math.max(48,end-start)});
  this.activePaint=g.menuLayers?.content||null;this.inContent=true;

  ids.slice(g.page*per,(g.page+1)*per).forEach((id,i)=>{
   const x=16+i%2*(cw+12),y=start+Math.floor(i/2)*(rowH+8),person=g.tab==='people',weapon=g.tab==='weapons';
   const rel=person?this.relation(id):'';
   const unlocked=person?(rel!=='未遇'):(weapon?d.weapons:d.treasures).includes(id);
   const isFocused=this.focus===(person?'person-':'item-')+id;
   const r=inset(drawCompactCard(this.p,{x,y,w:cw,h:rowH},!unlocked?'locked':isFocused?'selected':'normal').content,8);
   const stage={x:r.x+2,y:r.y,w:r.w-4,h:62};
   drawEquipmentSlot(this.p,stage,!unlocked?'locked':isFocused?'selected':'normal');
   if(person){
    this.figure(id,x+cw/2,stage.y+stage.h-2,stage.w-8,stage.h-4,!unlocked);
   }else{
    this.icon(weapon?this.weaponIcon(id):TREASURES[id].icon,x+cw/2,stage.y+stage.h/2,50,48,!unlocked);
   }
   const itemTitle=person?(unlocked?PEOPLE[id]:'未遇之人'):weapon?WEAPON_DATA[id as WeaponId].label:TREASURES[id].name;
   this.text(itemTitle,{x:r.x,y:r.y+66,w:r.w,h:20},14,unlocked?'#F1D9A0':'#9AA6B0','center');
   const badge=person
    ?(({收:'收服 · 可随军',访:'寻访 · 可支援',盟:'盟约 · 常驻',遇:'已遇 · 待结缘',未遇:'尚未相逢'} as Record<string,string>)[rel]||'')
    :(unlocked?(weapon?'永久 Lv.'+(d.weaponLevels[id]||1):'已收藏'):'未获得');
   this.text(badge,{x:r.x,y:r.y+85,w:r.w,h:18},12,unlocked?'#BAC8D0':'#7F8C96','center');
   this.hit((person?'person-':'item-')+id,'查看详情',x,y,cw,rowH,()=>{
    this.detailReturn='collection';
    if(person){g.personId=id;g.show('person');}
    else this.detail(weapon?'weapon':'treasure',id,'collection');
   });
  });
  this.activePaint=null;this.inContent=false;
  const py=this.g.size.H-this.g.size.bottom-56;
  this.p.fillStyle='rgba(12,24,36,0.92)';this.p.fillRect(0,py-6,this.W,this.g.size.H-py+6);
  this.p.fillStyle='rgba(196,166,108,0.25)';this.p.fillRect(16,py-6,this.W-32,1);
  this.button('prev-page','上一页',20,py,88,()=>{g.page=(g.page+pages-1)%pages;g.drawMenu();},'navy',pages<=1,{height:48,fontSize:14});
  this.button('next-page','下一页',this.W-108,py,88,()=>{g.page=(g.page+1)%pages;g.drawMenu();},'navy',pages<=1,{height:48,fontSize:14});
  this.label(`第 ${g.page+1}/${pages} 页 · 共 ${ids.length} 项`,this.W/2,py+24,12,'#F1D9A0','center');
  this.footer(undefined,()=>g.show('home'));
 }

 private person(){
  const g=this.g,id=g.personId;
  if(!Object.prototype.hasOwnProperty.call(PEOPLE,id))throw Error('unknown_person:'+id);
  const rel=this.relation(id),known=rel!=='未遇',info=PERSON_PROFILES[id];
  const c=CHAPTERS.find(ch=>ch.boss===id||ch.enemy.includes(id)||ch.capture.includes(id)||ch.visit.includes(id)||ch.allies.includes(id));
  const titleStr=known?(PEOPLE[id]+(info?.[0]?' · 字'+info[0]:'')+(info?.[1]?' · '+info[1]:'')):'未遇之人';
  const subStr=known
   ?`${info?.[2]||'三国人物'} · ${({收:'已收服 · 可编入随军',访:'已寻访 · 可安排支援',盟:'已结盟 · 盟约常驻',遇:'已相逢 · 尚未归附',未遇:'未遇'}[rel])}`
   :'循征程前行，再会天下英杰';
  const retScreen=this.detailReturn==='reward'?'reward':this.detailReturn==='prepare'?'prepare':'collection';
  this.header(titleStr,subStr,()=>g.show(retScreen));

  const lines:string[]=[
   known?personRole(id):'人物剪影 · 推进关隘相逢后可揭示身份与能力',
   c?'相逢关隘 · 第'+(CHAPTERS.indexOf(c)+1)+'关 '+(known?c.place+' · '+c.title:c.faction+'篇'):'继续推进征程'
  ];
  if(known){
   const owner=Object.values(WEAPON_DATA).find(w=>w.owner===id);
   if(owner&&g.store.data.weapons.includes(Object.keys(WEAPON_DATA).find(k=>WEAPON_DATA[k as WeaponId]===owner)!))lines.push('专属兵器已获得 · 编入随军即自动装备，不占主将兵器位。');
   if(owner)lines.push('共鸣兵器 · '+owner.label+'\n获得后自动配给对应随军，随军出招伤害+50%并显示共鸣光环；主将持同兵器时另获25%共鸣。');
   if(info&&info[3])lines.push(info[2]+'：'+info[3]);
  }
  if(rel==='盟')lines.push('盟约常驻加成，无需占用随军或支援槽位。');
  if(known&&(rel==='收'||rel==='访')){const psk=resolvePersonSkill(id,rel==='访'?'support':'companion');if(psk)lines.push(psk.summary);}
  if(known)lines.push(RUN_GROWTH_COPY.general+'\n'+RUN_GROWTH_COPY.persistence);

  const canEquip=rel==='收'||rel==='访';
  const portraitH=Math.round(Math.max(164,Math.min(248,this.W*.64,(this.bottom-this.headBottom)*.58)));
  const blocks=[
   {id:'portrait',h:portraitH,draw:(y:number)=>{
    const r=inset(drawCompactPanel(this.p,{x:16,y,w:this.W-32,h:portraitH},'raised').content,8);
    this.figure(id,this.W/2,r.y+r.h,this.W*.69,r.h,!known);
   }},
   this.infoBlock('biography',lines.join('\n\n'))
  ];
  this.list(blocks,this.headBottom,canEquip);
  const equipped=rel==='收'?g.store.data.companions.includes(id):g.store.data.support===id;
  this.footer(
   canEquip?{
    id:'person-equip',
    label:equipped?'移出'+(rel==='收'?'随军':'支援'):'编入'+(rel==='收'?'随军':'支援'),
    action:()=>this.equipPerson(id),
    disabled:rel==='访'&&g.store.completed<2
   }:undefined,
   ()=>g.show(retScreen),
   this.maxScroll?'上滑查看完整经历':''
  );
 }

 /**
  * Weapon / Treasure Detail Screen (`item`):
  * - Reclaims the bottom 72px bar when no primary action is available (`!hasAction`),
  *   such as unowned items, max-level weapons, insufficient XP, or unopened treasure slots.
  */
private item(){
  const g=this.g,id=this.detailId,weapon=this.detailKind==='weapon',w=WEAPON_DATA[id as WeaponId],t=TREASURES[id];
  const owned=(weapon?g.store.data.weapons:g.store.data.treasures).includes(id),lv=g.store.data.weaponLevels[id]||1,slot=t?.slot,cost=TUNING.upgradeCost(lv);
  this.header(
   weapon?w.label:t.name,
   weapon?('兵器册 · '+(owned?'永久 Lv.'+lv:'未获得')+' · 本局Ⅰ阶起'):(({dian:'典籍',qi:'器物',ma:'坐骑'}[slot])+' · '+(owned?'已收藏':'未获得')),
   ()=>g.show(this.detailReturn)
  );
  const blocks:{id:string;h:number;draw:(y:number)=>void}[]=[{
   id:'item-body',
   h:112,
   draw:(y:number)=>{
    const r=inset(drawCompactPanel(this.p,{x:16,y,w:this.W-32,h:112},'raised').content,8);
    this.icon(weapon?this.weaponIcon(id):t.icon,this.W/2,r.y+r.h/2,r.w*.65,r.h,!owned);
   }
  }];
  const firstChapIdx=CHAPTERS.findIndex(ch=>weapon?ch.weapon===id:ch.treasure===id);
  const acquireHint=firstChapIdx>=0?('获取方式：第'+(firstChapIdx+1)+'关（'+CHAPTERS[firstChapIdx].place+'）首通获得'):'获取方式：征程行军或关隘首通获得';
  const statusLine=weapon
   ?(!owned?acquireHint:lv>=TUNING.weaponMaxLevel?'升级状态：永久等级已满（Lv.5）':g.store.data.xp<cost?('当前军功：'+g.store.data.xp+'（升级需 '+cost+' 军功，还差 '+(cost-g.store.data.xp)+'）'):('当前军功：'+g.store.data.xp+' · 可消耗 '+cost+' 军功升级'))
   :(!owned?acquireHint:!g.store.slotOpen(slot)?'当前状态：已收藏，对应宝物槽尚未开启':g.store.data.slots[slot]===id?'当前状态：已佩戴':'当前状态：已收藏，可佩戴');
  const body=weapon
   ?[
    owned?('永久等级：Lv.'+lv+' · 基础伤害 +'+Math.round((lv-1)*TUNING.weaponLevelDamage*100)+'%'):'当前状态：尚未获得',
    '局内规则：本局Ⅰ阶出征。'+RUN_GROWTH_COPY.weapon,
    lv<TUNING.weaponMaxLevel?('下一永久等级：Lv.'+(lv+1)+'（伤害 +'+Math.round(lv*TUNING.weaponLevelDamage*100)+'%）'):'永久等级已达上限（Lv.5）',
    '武将共鸣：'+(w.owner?(PEOPLE[w.owner]+' / '+w.label+'；获得后随军本主自动装备，出招伤害+50%；主将持用另获25%共鸣'):'通用主将兵器'),
    RUN_GROWTH_COPY.persistence,
    statusLine
   ].join('\n')
   :[
    '佩戴效果：'+t.effect,
    resolveTreasureSkill(id)?.summary||'',
    '本局被动：'+treasureGrowth(id).summary+'。不同被动可同时生效。',
    RUN_GROWTH_COPY.treasure,
    '所属槽位：'+({dian:'典籍槽（第1关首通开启）',qi:'器物槽（第2关首通开启）',ma:'坐骑槽（第3关首通开启）'}[slot]),
    statusLine,
    RUN_GROWTH_COPY.persistence
   ].join('\n');
  blocks.push(this.infoBlock('growth-ability',body));
  if(weapon&&owned){
   blocks.push({
    id:'choose',
    h:50,
    draw:(y:number)=>this.button('choose-item',g.store.loadout().startWeaponId===id?'已选为出征兵器':'设为出征兵器',16,y,this.W-32,()=>{
     g.store.selectWeapon(id);
     g.drawMenu();
    },'navy',false,{height:50,fontSize:14})
   });
  }
  const hasAction=owned&&(weapon?(lv<TUNING.weaponMaxLevel&&g.store.data.xp>=cost):g.store.slotOpen(slot));
  if(weapon&&owned){const choose=blocks.findIndex(b=>b.id==='choose');if(choose>=0){const action=blocks.splice(choose,1)[0];blocks.splice(1,0,action);}}
  this.list(blocks,this.headBottom,hasAction);
  this.footer(
   hasAction?{
    id:weapon?'upgrade-item':'equip-item',
    label:weapon?('升级 · '+cost+'军功'):(g.store.data.slots[slot]===id?'移出当前槽':'佩戴到'+({dian:'典籍',qi:'器物',ma:'坐骑'}[slot])),
    action:()=>{
     if(weapon){
      g.store.upgrade(id);
      g.drawMenu();
     }else{
      const old=g.store.data.slots[slot];
      if(old&&old!==id){
       this.confirm('替换'+({dian:'典籍',qi:'器物',ma:'坐骑'}[slot]),TREASURES[old].name+' → '+t.name,[{
        id:'replace-treasure',
        label:'确认佩戴',
        action:()=>{
         g.store.equipTreasure(id);
         g.show('item');
        }
       }],'item');
      }else{
       g.store.equipTreasure(id);
       g.drawMenu();
      }
     }
    }
   }:undefined,
   ()=>g.show(this.detailReturn),
   weapon?'升级与选择分开 · 不改变本局阶位':'替换需确认 · 取消保留原配装'
  );
 }


 private reward(){
  const g=this.g,r=g.store.data.pendingRewardPresentation;
  if(!r){g.show(g.rewardReturn);return;}
  const previous=this.rewardClock.get(r.key)||0,age=this.reducedMotion?3:Math.max(previous,g.screenAge);
  this.rewardClock.set(r.key,age);
  const title=r.kind==='migration'?'征程更新':r.chapter===9&&r.kind==='milestone'?'上篇完成 · 下篇开启':r.chapter===19?'二十关贯通 · 九州长歌':r.title;
  const unique=Array.from(new Map(r.items.map(i=>[i.kind+':'+i.id,i])).values());
  const primary=unique.find(i=>i.kind==='weapon'&&i.isNew)||unique.find(i=>i.kind==='person'&&i.isNew)||unique[0];
  const remaining=unique.filter(i=>i!==primary);
  this.header(title,r.kind==='migration'?'原收藏与配装保留':(g.store.notice?'保存未完成':'已入库')+' · 本次共'+unique.length+'项 · 军功 +'+r.xp,()=>g.show(g.rewardReturn));
  const primaryH=unique.length<=3?216:124;
  const blocks:{id:string;h:number;draw:(y:number)=>void}[]=[];
  if(r.kind==='migration')blocks.push(this.infoBlock('migration','补齐 '+r.backfilled+' 座里程碑\n军功 +'+r.xp+' · 原收藏与配装保留'));
  if(primary){
   blocks.push({id:'primary',h:primaryH,draw:(y:number)=>{
    const r0=this.surface(y,primaryH,true);
    const progress=this.reducedMotion?1:Math.max(.15,Math.min(1,(age-.18)/.47));
    this.p.save();this.p.globalAlpha=progress;
    const visualH=primaryH-64,cy=r0.y+visualH/2;
    if(primary.kind==='person')this.figure(primary.id,this.W/2,r0.y+visualH,this.W*.58,visualH);
    else this.icon(primary.kind==='weapon'?this.weaponIcon(primary.id):primary.kind==='treasure'?TREASURES[primary.id].icon:'c20_stamp_'+Number(primary.id.replace('badge_m','')),this.W/2,cy,primaryH>124?148:98,visualH);
    this.p.restore();
    this.text(rewardLabel(primary),{x:r0.x,y:y+primaryH-46,w:r0.w,h:24},18,'#F1D9A0','center');
    this.hit('reward-primary','查看主要奖励',16,y,this.W-32,primaryH,()=>{
     this.detailReturn='reward';
     if(primary.kind==='person'){g.personId=primary.id;g.show('person');}
     else if(primary.kind==='weapon'||primary.kind==='treasure')this.detail(primary.kind,primary.id,'reward');
    });
   }});
   if(unique.length<=3){
    const purpose=primary.kind==='weapon'?'可在整备选择'+WEAPON_DATA[primary.id as WeaponId].label+'出征；同兵器匣提升本局阶位，图鉴可提升永久等级。':primary.kind==='treasure'?TREASURES[primary.id].effect:primary.kind==='person'?personRole(primary.id)+' · '+(primary.relation==='收'?'整备可编入随军。':primary.relation==='访'?'整备可安排支援。':'盟约常驻，不占编组位。'):nextMilestoneHint(g.store.completed);
    blocks.push(this.infoBlock('primary-purpose',purpose,14));
   }
  }
  for(let i=0;i<remaining.length;i+=2){
   const group=remaining.slice(i,i+2),w=(this.W-44)/2,h=Math.max(72,...group.map(it=>layoutText(rewardLabel(it),w-62,14,this.measure).height+44));
   blocks.push({id:'tray-'+i,h,draw:(y:number)=>group.forEach((it,j)=>{
    const x=16+j*(w+12),r0=inset(drawCompactCard(this.p,{x,y,w,h},'normal').content,8);
    this.p.save();this.p.globalAlpha=this.reducedMotion?1:Math.max(.18,Math.min(1,(age-.55-j*.06)/.5));
    if(it.kind==='person')this.figure(it.id,r0.x+15,r0.y+r0.h,30,r0.h);
    else this.icon(it.kind==='weapon'?this.weaponIcon(it.id):it.kind==='treasure'?TREASURES[it.id].icon:'c20_stamp_'+Number(it.id.replace('badge_m','')),r0.x+15,y+h/2,28,34);
    this.p.restore();
    this.text(rewardLabel(it),{x:r0.x+38,y:r0.y,w:r0.w-38,h:h-42},14,'#F1D9A0');
    this.text(it.relation?({收:'可随军',访:'可支援',盟:'盟约'}[it.relation]):it.isNew?'新收藏':'已有收藏',{x:r0.x+38,y:r0.y+h-52,w:r0.w-38,h:16},12);
    this.hit('reward-item-'+it.id,'查看奖励详情',x,y,w,h,()=>{
     if(it.kind==='person'){g.personId=it.id;this.detailReturn='reward';g.show('person');}
     else if(it.kind==='weapon'||it.kind==='treasure')this.detail(it.kind,it.id,'reward');
    });
   })});
  }
  for(const it of unique.filter(i=>i.kind==='weapon'||i.kind==='treasure')){
   const isWeapon=it.kind==='weapon',treasure=TREASURES[it.id];
   const equipped=isWeapon?g.store.data.selectedWeaponId===it.id:g.store.data.slots[treasure.slot]===it.id;
   const canEquip=isWeapon||g.store.slotOpen(treasure.slot);
   blocks.push({id:'equip-reward-'+it.id,h:50,draw:(y:number)=>this.button('equip-reward-'+it.id,
    (equipped?'已装备 · ':canEquip?'立即装备 · ':'已入库 · ')+rewardLabel(it),16,y,this.W-32,()=>{
     if(isWeapon){g.store.selectWeapon(it.id);g.drawMenu();}
     else {const old=g.store.data.slots[treasure.slot];if(old&&old!==it.id){this.confirm('替换宝物',TREASURES[old].name+' → '+treasure.name,[{id:'replace-reward-treasure',label:'确认佩戴',action:()=>{g.store.equipTreasure(it.id);g.show('reward');}}],'reward');}else{g.store.equipTreasure(it.id);g.drawMenu();}}
    },'gold',equipped||!canEquip||!!g.store.notice,{height:50,fontSize:14})});
  }
  if(r.kind==='milestone')blocks.push(this.infoBlock('next-milestone',nextMilestoneHint(g.store.completed),13));
  this.list(blocks,this.headBottom,true);
  this.footer({
   id:'reward-done',
   label:age<1.8?'收下 · 跳过演出':'全部收下',
   disabled:!canSkipPresentation(age)||!!g.store.notice,
   action:()=>{if(g.store.acknowledgePresentation())g.show(g.rewardReturn);else g.drawMenu();}
  },()=>g.show(g.rewardReturn),this.maxScroll?'上滑查看余项 · 本次'+unique.length+'项':'已保存 · 收下仅结束演出');
 }

 private result(){
  const g=this.g,st=g.battle?.state,won=(st?.troops||0)>0,receipt=g.resultReceipt,c=CHAPTERS[g.chapter],next=Math.min(19,g.chapter+1);
  const xp=receipt?.xp??Number(won?g.store.data.lastRewardXP||0:g.store.data.lastPracticeXP||0);
  this.header(won?'胜利 · '+c.place:'失败','第'+(g.chapter+1)+'关 · '+c.place+' · 已通关 '+g.store.completed+'/20',()=>g.show('home'),'返回营地');
  const blocks:{id:string;h:number;draw:(y:number)=>void}[]=[];
  if(won){
   const rating=receipt?.rating||evaluateStageRating({won:true,troops:st?.troops||0,peakTroops:st?.peakTroops||st?.troops||0,hitTaken:st?.stats?.hitTaken||0,bursts:st?.momentum?.bursts||0,skillsUsed:st?.skillsUsed||0});
   blocks.push({id:'victory-focus',h:172,draw:(y:number)=>{
    const banner=drawBanner(this.p,{x:16,y,w:this.W-32,h:58},'victory');
    this.text(c.place+' · 胜利',{...banner.content,y:banner.content.y+2,h:24},18,'#F1D9A0','center',HOME_TITLE_FONT);
    const pulse=this.reducedMotion?1:(0.88+0.12*Math.sin(g.screenAge*4));
    const p=this.p as any;
    if(p.beginPath&&p.ellipse&&p.fill){
     p.save();
     p.fillStyle=`rgba(244,210,130,${0.08*pulse})`;
     p.beginPath();p.ellipse(this.W/2,y+92,58,18,0,0,Math.PI*2);p.fill();
     p.fillStyle=`rgba(250,224,154,${0.12*pulse})`;
     p.beginPath();p.ellipse(this.W/2,y+92,40,12,0,0,Math.PI*2);p.fill();
     p.fillStyle=`rgba(255,240,190,${0.16*pulse})`;
     p.beginPath();p.ellipse(this.W/2,y+92,24,7,0,0,Math.PI*2);p.fill();
     p.restore();
    }
    this.p.frame('c20_site_city',this.W/2,y+104,52);
    this.p.frame('c20_flag_done',this.W/2+38,y+92,36);
    // 皇冠弧形 1–3 星评价（独立金边暗墨托条，与城池图标分离不重叠）
    p.save();
    p.fillStyle='rgba(12,24,38,0.82)';
    p.fillRect(this.W/2-74,y+128,148,36);
    p.strokeStyle='rgba(230,196,120,0.45)';
    p.lineWidth=1;
    p.strokeRect?.(this.W/2-73.5,y+128.5,147,35);
    p.restore();
    for(let i=0;i<3;i++){
     const filled=i<rating.stars;
     const sx=this.W/2+(i-1)*44;
     const sy=i===1?y+142:y+147;
     const ageDiff=g.screenAge-i*0.18;
     const pop=(filled&&!this.reducedMotion&&ageDiff>0&&ageDiff<0.24)?1+0.28*Math.sin(Math.PI*ageDiff/0.24):1;
     drawStar(this.p,sx,sy,(i===1?17.5:14.5)*pop,filled);
    }
   }});
   blocks.push(this.infoBlock('star-criteria',rating.criteria.map((cr:any)=>(cr.met?'✓ ':'○ ')+cr.label).join('\n'),12));
  }
  const m=st?.momentum,boxes=Object.values(st?.stats?.crates||{}).reduce((n:number,v:any)=>n+Number(v||0),0);
  const metrics=[
   ['剩余兵力',Math.round(st?.troops||0)],['本局军功','+'+xp],['击破',m?.kills??'—'],
   ['最高连破',m?.bestCombo??'—'],['破阵爆发',m?.bursts??'—'],['宝箱',st?.stats?boxes:'—']
  ];
  blocks.push({id:'battle-result',h:114,draw:(y:number)=>{
   const gap=6,w=(this.W-32-gap*2)/3;
   metrics.forEach(([name,value],i)=>{
    const r={x:16+i%3*(w+gap),y:y+Math.floor(i/3)*60,w,h:54},str=String(value);
    const size=this.measure(str,22)<=w-12?22:20;
    drawResultBadge(this.p,r);
    if(!this.reducedMotion&&g.screenAge>0&&g.screenAge<0.9){
     const local=Math.max(0,Math.min(1,(g.screenAge-i*0.06)/0.28));
     if(local>0&&local<1)drawButtonShimmer(this.p,r,local,0.10);
    }
    this.label(str,r.x+w/2,r.y+19,size,'#F4DDA4','center',r);
    this.label(String(name),r.x+w/2,r.y+40,11,'#9EB0BC','center',r);
   });
  }});
  if(!won)blocks.push(this.infoBlock('losses',resultLossSummary(g.battle?.snapshot().damageSources),14,true));
  const saved='累计军功 '+g.store.data.xp+(g.store.notice?' · 保存未完成':' · 已保存');
  blocks.push({id:'save-status',h:22,draw:(y:number)=>this.label(saved,this.W/2,y+11,12,'#AEBFC9','center')});
  if(won){
   const weapon=g.store.loadout().startWeaponId as WeaponId,lv=g.store.data.weaponLevels[weapon]||1,cost=TUNING.upgradeCost(lv);
   if(lv<TUNING.weaponMaxLevel){
    const ready=g.store.data.xp>=cost;
    blocks.push(this.infoBlock('growth-next',WEAPON_DATA[weapon].label+' · 永久 Lv.'+lv+' → Lv.'+(lv+1)+'\n基础伤害 +'+Math.round((lv-1)*TUNING.weaponLevelDamage*100)+'% → +'+Math.round(lv*TUNING.weaponLevelDamage*100)+'%'+(ready?'':' · 还差 '+(cost-g.store.data.xp)+' 军功'),13));
    blocks.push({id:'quick-upgrade-row',h:50,draw:(y:number)=>this.button('quick-upgrade','花 '+cost+' 军功 · 永久升级',16,y,this.W-32,()=>{g.store.upgrade(weapon);g.drawMenu();},'gold',!ready||!!g.store.notice,{height:50,fontSize:14})});
   }
   const items=Array.from(new Map((receipt?.items||[]).map((i:any)=>[i.kind+':'+i.id,i])).values()) as any[];
   blocks.push(this.infoBlock('new-collection',g.first?items.map(i=>rewardLabel(i)).join(' · ')||'首通进度已记录':'重游战果已记录 · 首通收藏不重复授予'));
   blocks.push(this.infoBlock('next-target',g.chapter===19?'二十关贯通 · 可回山河重游':'下一出征 · 第'+(next+1)+'关 '+CHAPTERS[next].place+'\n'+chapterRewardHint(next)+'\n'+nextMilestoneHint(g.store.completed),13));
  }else{
   blocks.push(this.infoBlock('retry-context','已通关进度、军功和收藏都会保留。\n直接重试会使用当前编组，也可以先调整再出征。',13));
  }
  blocks.push({id:'adjust',h:50,draw:(y:number)=>this.button('view-reward',won?'整备查看':'调整编组',16,y,this.W-32,()=>{g.tab='companions';g.show('prepare');},'navy',false,{height:50,fontSize:14})});
  if(won&&c.weapon){
   blocks.push({id:'try',h:50,draw:(y:number)=>this.button('try-weapon','下关试用 · '+WEAPON_DATA[c.weapon!].label,16,y,this.W-32,()=>{
    g.store.data.weaponTrialPrevious=g.store.data.selectedWeaponId;
    if(g.store.selectWeapon(c.weapon!)){g.chapter=next;g.tab='weapons';g.show('prepare');}
   },'navy',false,{height:50,fontSize:14})});
  }
  this.list(blocks,this.headBottom,true);
  this.footer({
   id:'next',
   label:won?(g.chapter===19?'重游山河':'整军 · 第'+(next+1)+'关'):'重试本关',
   disabled:!!g.store.notice,
   action:()=>{if(!won)g.begin();else g.show(g.chapter===19?'chapters':'transition');}
  },()=>g.show('home'),'','返回营地');
 }

 private pause(){
  const g=this.g;
  this.p.fillStyle='rgba(8,18,28,.97)';this.p.fillRect(0,0,this.W,g.size.H);
  this.header('暂歇','战斗、音效与位移已暂停',()=>g.show('battle'),'继续');
  const y=g.size.H*.39;
  drawDialog(this.p,{x:16,y:y-22,w:this.W-32,h:224});
  this.button('continue','继续战斗',32,y,this.W-64,()=>g.show('battle'),'gold');
  this.button('restart','重新挑战',32,y+66,this.W-64,()=>this.confirm('重新挑战？','尚未结算的本局收益将舍弃；永久收藏与存档保留。',[{id:'confirm-restart',label:'确认重新挑战',action:()=>g.begin()}],'pause'),'navy');
  this.button('quit','返回营地',32,y+132,this.W-64,()=>this.confirm('离开当前战斗？','尚未结算的本局收益将舍弃；永久收藏与存档保留。',[{id:'confirm-quit',label:'确认返回营地',action:()=>g.show('home')}],'pause'),'warning');
 }

 private confirmView(){
  const g=this.g;
  this.p.fillStyle='rgba(8,18,28,.98)';this.p.fillRect(0,0,this.W,g.size.H);
  this.header(this.confirmTitle,this.confirmTitle==='当前编组'?'当前配装 · 出征以此为准':'确认前不会执行操作',()=>g.show(this.confirmReturn));
  const body=this.confirmText+(this.confirmTitle==='当前编组'?'\n'+(['dian','qi','ma'] as Slot[]).map(slot=>({dian:'典籍',qi:'器物',ma:'坐骑'}[slot])+'：'+(g.store.loadout().treasures[slot]?TREASURES[g.store.loadout().treasures[slot]!].name:'未佩戴')).join('\n'):'');
  const blocks=[this.infoBlock('confirm-context',body)];
  if(this.confirmTitle==='当前编组')blocks.unshift({id:'lineup',h:180,draw:(y:number)=>this.hero(30,y+12,this.W-60,154)});
  for(const a of this.confirmActions){
   blocks.push({id:a.id,h:52,draw:(y:number)=>this.button(a.id,a.label,24,y,this.W-48,a.action,this.confirmTitle==='当前编组'||this.confirmTitle==='更换营中兵器'?'navy':'warning')});
  }
  this.list(blocks,this.headBottom,false);
  this.footer(undefined,()=>g.show(this.confirmReturn));
 }

 private settings(){
  const g=this.g,b=g.platform.book;
  this.header('行军设置','山河长歌 · 音乐与音效独立',()=>g.show(this.settingsReturn));
  const setting=(key:'music'|'sfx'|'vibration'|'reducedMotion',name:string)=>({
   id:key,h:50,draw:(y:number)=>this.button(key==='reducedMotion'?'motion':key,name+' · '+(b.data.settings[key]?'开':'关'),16,y,this.W-32,()=>{
    const old=!!b.data.settings[key];b.data.settings[key]=!old;
    if(b.persist()===false){b.data.settings[key]=old;this.settingsNotice='设置保存失败，仍使用原值；请重试。';}
    else this.settingsNotice='设置已保存';
    g.platform.syncAudio(false);g.battle?.clearAudioEvents();g.drawMenu();
   },'navy',false,{height:50,fontSize:14})
  });
  const build=BRIDGE_BUILD as any;
  const blocks=[
   setting('music','背景音乐'),
   {id:'music-volume',h:50,draw:(y:number)=>this.button('music-volume','音乐音量 · '+Math.round((b.data.settings.musicVolume??.6)*100)+'%',16,y,this.W-32,()=>{
    const old=b.data.settings.musicVolume,v=old??.6;
    b.data.settings.musicVolume=v<.45?.6:v<.75?.9:.3;
    if(b.persist()===false){b.data.settings.musicVolume=old;this.settingsNotice='设置保存失败，仍使用原值；请重试。';}
    else this.settingsNotice='音乐音量已保存';
    g.platform.syncAudio(false);g.drawMenu();
   },'navy',false,{height:50,fontSize:14})},
   setting('sfx','音效'),
   setting('vibration','震动'),
   setting('reducedMotion','降低动态'),
   this.infoBlock('music-help','静观山河：营地与设置。踏阵而行：战斗。切换场景平滑过渡，暂停和切后台停止播放。',13),
   this.infoBlock('motion-help','降低动态减少非必要位移、闪烁与缩放；保留信息和危险预警，不改变战斗节奏。',13),
   this.infoBlock('real-version','运行平台 '+build.target+'\n应用版本 '+(build.app_version||'包未写入')+' / '+(build.build_number||'unknown')+'\n构建 '+build.build_id+'\n代码 '+build.code_fingerprint.slice(0,16),13)
  ];
  if(this.settingsNotice)blocks.push(this.infoBlock('settings-result',this.settingsNotice,13));
  this.list(blocks,this.headBottom,false);
  this.footer(undefined,()=>g.show(this.settingsReturn),this.settingsNotice);
 }

 private loadView(){
  const g=this.g,isErr=g.screen==='error';
  this.header(isErr?'资源尚未就绪':'整装待发',isErr?'已保留本机存档':'正在加载资源 · 不显示未知百分比',()=>g.show('home'));
  drawState(this.p,{x:this.W/2-30,y:this.headBottom+18,w:60,h:60},isErr?'error':'loading');
  const blocks=[this.infoBlock('load-state',isErr?'资源加载失败，请重试。原进度与配装保留。':'战场、人物、界面组件加载中')];
  if(isErr){
   blocks.push({id:'dev-detail',h:50,draw:(y:number)=>this.button('error-detail',this.errorExpanded?'收起诊断信息':'查看诊断信息',16,y,this.W-32,()=>{this.errorExpanded=!this.errorExpanded;g.drawMenu();},'navy',false,{height:50,fontSize:14})});
  }
  if(this.errorExpanded)blocks.push(this.infoBlock('error-text',g.loadingError,13));
  this.list(blocks,this.headBottom+88,isErr);
  if(isErr)this.footer({id:'retry',label:'重新加载',action:()=>{g.show('loading');void g.load();}},()=>g.show('home'));
  else this.footer(undefined,()=>g.show('home'));
 }

 private saveError(){
  const g=this.g,y=g.size.H-g.size.bottom-202;
  this.activePaint=g.menuLayers?.overlay||null;this.inContent=false;
  this.p.fillStyle='rgba(8,18,28,.99)';this.p.fillRect(0,y,this.W,210);
  g.hits=[];
  const r=inset(drawCompactPanel(this.p,{x:12,y:y+4,w:this.W-24,h:184},'raised').content,8);
  this.text('保存未完成，进度仍在本次运行中。\n请重试后再继续。',{x:r.x,y:r.y,w:r.w,h:52},14);
  this.button('retry-save','重试保存',24,y+108,this.W-48,()=>{
   if(g.store.retry()&&g.store.data.pendingRewardPresentation){
    g.rewardReturn=g.screen==='result'?'result':'home';g.show('reward');
   }else g.drawMenu();
  },'gold');
  this.activePaint=null;
 }
}
