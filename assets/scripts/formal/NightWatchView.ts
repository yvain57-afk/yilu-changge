import {drawNightEnvironment,drawNightStation,drawNightAtmosphere,NIGHT_STATIONS} from './NightEnvironment';
import {drawNightCrystals,drawNightFirefields,drawNightWeapons,drawNightCompanionBurst,drawNightFieldBursts,drawNightObjectives} from './NightWatchEffects';
import {heroDirectionFor,resolveNightAllyPresentation,resolveNightHeroPresentation} from './NightWatchActors';
import type {NightHeroPresentation} from './NightWatchActors';
import type {NativePaint} from './NativePaint';
import {NIGHT_ARENA_HALF, NIGHT_RUSH_DISTANCE, NIGHT_RUSH_HALF_WIDTH,NIGHT_PAIRS,NIGHT_FORMATION_NAMES,NIGHT_ARM_NAMES,isNightArm} from './NightWatch';
import type {NightWatch} from './NightWatch';
import {drawButton,drawCompactCard,drawDialog,drawProgress,drawStar} from './UIComponents';
import {drawWeaponPresentation} from './WeaponPresentation';
import {MANIFEST} from './manifest';
import {R2_PEOPLE} from './R2Art';
import {PEOPLE,TREASURES} from './data';
import type {NightWatchCompanion} from './NightWatchCompanion';
import {drawCinemaBanner,drawHeroAura} from './BattleVfx';

interface Viewport {
  W:number; H:number; top:number; bottom:number; reducedMotion?:boolean;
  capsule?:{x:number; y:number; w:number; h:number}|null;
}
export interface NightAction {id:string;label:string;x:number;y:number;w:number;h:number;}
interface NightControls {dt?:number;stick?:{x:number;y:number;knobX:number;knobY:number};}
type Enemy=NightWatch['enemies'][number];
type Role='hero'|'ally'|'enemy'|'scenery';
interface Actor {x:number;y:number;h:number;key:string;role:Role;flip:boolean;enemy?:Enemy;ally?:NightWatchCompanion;}
const TAU=2*Math.PI, ISO=.82;
const GOLD='#f1ce85',PAPER='#fff4dc',JADE='#9ee3be',MUTED='#c8cdc0',RED='#ffac93';
const WAVE_NAMES=['','初更','二更','三更','决战'];
const ARMS=['slash','ward','bolt','fan'] as const;
const CARD_ICONS={slash:'g_icon_guandao',ward:'g_icon_shuangji',bolt:'c20_icon_jiguannu',fan:'fireArrow',vigor:'c20_tr_huxinjing',force:'c20_tr_fengshitu',tempo:'g_warDrum',magnet:'g_tr_yuxi'};
const fallenFrame=(kind:Enemy['kind'])=>kind==='raider'?'g_redFallen':kind==='guard'?'bf_enemy_shield_fallen':kind==='boss'?'bf_enemy_guard_fallen':'bf_enemy_cavalry_fallen';

function rect(p:NativePaint,color:string,x:number,y:number,w:number,h:number){p.fillStyle=color;p.fillRect(x,y,w,h);}
function disk(p:NativePaint,color:string,x:number,y:number,r:number){p.fillStyle=color;p.beginPath();p.arc(x,y,r,0,TAU);p.fill();}
function ellipse(p:NativePaint,color:string,x:number,y:number,rx:number,ry:number,stroke=0){
  p.beginPath();p.ellipse(x,y,rx,ry,0,0,TAU);
  if(stroke){p.strokeStyle=color;p.lineWidth=stroke;p.stroke();}else{p.fillStyle=color;p.fill();}
}
function line(p:NativePaint,color:string,w:number,x:number,y:number,ex:number,ey:number){
  p.strokeStyle=color;p.lineWidth=w;p.beginPath();p.moveTo(x,y);p.lineTo(ex,ey);p.stroke();
}
function text(p:NativePaint,value:string,x:number,y:number,size:number,color:string,align='left',serif=false,outline=false){
  p.font=`bold ${size}px sans-serif`;p.textAlign=align;
  if(outline){p.strokeStyle='#202723';p.lineWidth=3;p.strokeText(value,x,y);}
  p.fillStyle=color;p.fillText(value,x,y,serif?'serif':'Arial');
}
function clock(t:number){const n=Math.max(0,Math.floor(t));return `${Math.floor(n/60)}:${('0'+n%60).slice(-2)}`;}
function hudTop(s:Viewport){return Math.max(7,s.capsule?.y??s.top);}
/** Shares the capsule's upper edge, reserves its full hit area and wraps only the summary. */
export function nightHeaderLayout(s:Viewport){
  const top=hudTop(s),right=s.capsule?Math.min(s.W-8,s.capsule.x-8):s.W-8;
  const pause={x:8,y:top,w:48,h:48},xpX=64,xpW=Math.max(48,Math.min(82,(right-xpX)*.40));
  const summaryX=xpX+xpW+8,summaryW=Math.max(40,right-summaryX);
  return {top,right,pause,xpX,xpW,summaryX,summaryW,wrap:summaryW<142,badgesY:top+49,bottom:top+75};
}

/** Reserve the edges for danger and rescue first; loot never displaces either. */
export function nightEdgeGuides(c:ArenaCamera,run:NightWatch,s:Viewport){
  const guides:{kind:'elite'|'rescue'|'loot';x:number;y:number;angle:number;distance:number}[]=[];
  const top=nightHeaderLayout(s).bottom+55,bottom=s.H-s.bottom-90;
  const edge=(wx:number,wy:number,pad:number)=>{
    const tx=c.x(wx),ty=c.y(wy);if(c.visible(tx,ty,pad))return;
    const dx=tx-c.heroX,dy=ty-c.heroY;
    const scale=Math.max(0,Math.min(dx>0?(s.W-25-c.heroX)/dx:dx<0?(25-c.heroX)/dx:Infinity,
      dy>0?(bottom-c.heroY)/dy:dy<0?(top-c.heroY)/dy:Infinity));
    return {x:c.heroX+dx*scale,y:c.heroY+dy*scale,angle:Math.atan2(dy,dx),distance:Math.round(Math.hypot(wx-run.player.x,wy-run.player.y))};
  };
  if(run.eliteWarning){const spot=edge(run.eliteWarning.x,run.eliteWarning.y,0);if(spot)guides.push({kind:'elite',...spot});}
  const rescue=run.rescues.find(v=>!v.rescued);
  if(rescue){const spot=edge(rescue.x,rescue.y,20);if(spot&&!guides.some(g=>Math.hypot(g.x-spot.x,g.y-spot.y)<54))guides.push({kind:'rescue',...spot});}
  let nearest:ReturnType<typeof edge>,best=Infinity;
  for(const crate of run.lootCrates){
    const distance=(crate.x-run.player.x)**2+(crate.y-run.player.y)**2;if(distance>=best)continue;
    const spot=edge(crate.x,crate.y,20);if(spot){nearest=spot;best=distance;}
  }
  if(nearest&&!guides.some(g=>Math.hypot(g.x-nearest!.x,g.y-nearest!.y)<54))guides.push({kind:'loot',...nearest});
  return guides;
}

function pose(slash:number,moving:number){
  if(moving>.08)return slash>.52?'rel':'run';
  return slash>.76?'wind':slash>.24?'rel':'rec';
}
const clamp=(n:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,n));
type Traveler={x:number;y:number;prevX:number;prevY:number};
const lerp=(previous:number,current:number,alpha:number)=>Number.isFinite(previous)?previous+(current-previous)*alpha:current;

export class ArenaCamera {
  cx=0;cy=0;ppu=1;ox=0;oy=0;W=0;H=0;
  alpha=0;heroX=0;heroY=0;shakeX=0;shakeY=0;
  private kickSerial=0;private kickAge=.18;private kickPower=0;
  private lookX=0;private lookY=0;
  set(run:NightWatch,s:Viewport,dt:number,first:boolean){
    this.cx=s.W*.5;this.cy=s.H*.53;this.ppu=s.W/12.6;this.W=s.W;this.H=s.H;this.alpha=run.renderAlpha;
    const p=run.player,x=this.wx(p),y=this.wy(p),k=1-Math.exp(-Math.min(.25,Math.max(0,dt))*13);
    if(first||s.reducedMotion)this.lookX=this.lookY=0;
    else{this.lookX+=(p.moveX*.12-this.lookX)*k;this.lookY+=(p.moveY*.10-this.lookY)*k;}
    // Follow the interpolated ground anchor immediately; only the small look-ahead eases.
    this.ox=x+this.lookX;this.oy=y+this.lookY;
    if(first){this.kickSerial=run.cameraKickSerial;this.kickAge=.18;this.kickPower=0;}
    if(s.reducedMotion){this.kickSerial=run.cameraKickSerial;this.kickAge=.18;this.shakeX=this.shakeY=0;}
    else {
      if(this.kickSerial!==run.cameraKickSerial){this.kickSerial=run.cameraKickSerial;this.kickAge=0;this.kickPower=clamp(run.cameraKickPower,0,6);}
      const envelope=Math.max(0,1-this.kickAge/.18)**2,phase=this.kickSerial*1.73;
      this.shakeX=Math.sin(this.kickAge*108+phase)*this.kickPower*.82*envelope;
      this.shakeY=Math.cos(this.kickAge*91+phase)*this.kickPower*.45*envelope;
      this.kickAge+=Math.max(0,Math.min(.1,dt));
    }
    this.heroX=this.x(x);this.heroY=this.y(y);
  }
  wx(obj:Traveler){return lerp(obj.prevX,obj.x,this.alpha);}
  wy(obj:Traveler){return lerp(obj.prevY,obj.y,this.alpha);}
  x(world:number){return this.cx+(world-this.ox)*this.ppu+this.shakeX;}
  y(world:number){return this.cy-(world-this.oy)*this.ppu*ISO+this.shakeY;}
  visible(x:number,y:number,padX:number,padY=padX){return x>=-padX&&x<=this.W+padX&&y>=-padY&&y<=this.H+padY;}
}

const STATIONS=NIGHT_STATIONS;
const FOG_TONES=Array.from({length:10},(_,i)=>{
  const t=(i+.5)/10;return 'rgba(11,22,30,'+(.65*t*t*(3-2*t)).toFixed(4)+')';
});
function clippedRect(p:NativePaint,c:ArenaCamera,color:string,l:number,t:number,r:number,b:number){
  l=Math.max(0,l);t=Math.max(0,t);r=Math.min(c.W,r);b=Math.min(c.H,b);
  if(r>l&&b>t)rect(p,color,l,t,r-l,b-t);
}
function boundaryMist(p:NativePaint,c:ArenaCamera){
  let a=NIGHT_ARENA_HALF-2.6,l=c.x(-a),r=c.x(a),t=c.y(a),b=c.y(-a);
  if(l<=0&&r>=c.W&&t<=0&&b>=c.H)return;
  const step=6/FOG_TONES.length;
  for(const tone of FOG_TONES){
    a+=step;const nl=c.x(-a),nr=c.x(a),nt=c.y(a),nb=c.y(-a);
    clippedRect(p,c,tone,nl,nt,l,nb);clippedRect(p,c,tone,r,nt,nr,nb);
    clippedRect(p,c,tone,l,nt,r,t);clippedRect(p,c,tone,l,b,r,nb);
    l=nl;r=nr;t=nt;b=nb;
  }
  const dark='rgba(11,22,30,.65)';
  clippedRect(p,c,dark,0,0,l,c.H);clippedRect(p,c,dark,r,0,c.W,c.H);
  clippedRect(p,c,dark,l,0,r,t);clippedRect(p,c,dark,l,b,r,c.H);
}
function terrain(p:NativePaint,c:ArenaCamera,run:NightWatch,calm:boolean){
  drawNightEnvironment(p,c,run,calm);boundaryMist(p,c);
  p.beginAtlasBatch();
  for(const s of STATIONS){
    if(s.key!=='night_gate'&&s.key!=='night_tower')continue;
    const x=c.x(s.x),y=c.y(s.y),h=s.h*c.ppu;if(!c.visible(x,y,h))continue;
    p.frame('f2_wallShadow',x+h*.04,y-h*.005,h*(s.key==='night_gate'?.58:.34),{center:true,alpha:.78,role:'fort-shadow'});
  }
  p.endAtlasBatch();
}

function chargeLane(p:NativePaint,c:ArenaCamera,run:NightWatch){
  if(run.bossAction!=='warn'&&run.bossAction!=='rush')return;
  const b=run.enemies.find(e=>e.kind==='boss');if(!b)return;
  const dx=run.rushX,dy=run.rushY,px=-dy*NIGHT_RUSH_HALF_WIDTH,py=dx*NIGHT_RUSH_HALF_WIDTH;
  const x=b.x,y=b.y,ex=x+dx*NIGHT_RUSH_DISTANCE,ey=y+dy*NIGHT_RUSH_DISTANCE;
  p.fillStyle='rgba(214,65,46,.39)';p.beginPath();p.moveTo(c.x(x+px),c.y(y+py));p.lineTo(c.x(ex+px),c.y(ey+py));
  p.lineTo(c.x(ex-px),c.y(ey-py));p.lineTo(c.x(x-px),c.y(y-py));p.closePath();p.fill();
  for(const side of [-1,1])line(p,'#eebc69',1.7,c.x(x+px*side),c.y(y+py*side),c.x(ex+px*side),c.y(ey+py*side));
  for(let i=2;i<NIGHT_RUSH_DISTANCE;i+=2.5){
    const mx=x+dx*i,my=y+dy*i;
    for(const sign of [-1,1])line(p,'#ffdd9a',1.8,c.x(mx+sign*px*.28-dx*.36),c.y(my+sign*py*.28-dy*.36),c.x(mx),c.y(my));
  }
}
function drawGroundEffects(p:NativePaint,c:ArenaCamera,run:NightWatch,calm:boolean){
  drawNightFirefields(p,c,run,calm);
  drawNightFieldBursts(p,c,run,calm);
  chargeLane(p,c,run);
  const maxBodies=run.enemies.length>45?7:16;let bodies=0;
  for(let i=run.fallen.length-1;i>=0&&bodies<maxBodies;i--){
    const f=run.fallen[i],x=c.x(f.x),y=c.y(f.y);if(!c.visible(x,y,48))continue;
    bodies++;p.frame(fallenFrame(f.kind),x,y,c.ppu*(f.kind==='boss'?1.72:1.13),{center:true,alpha:.68*f.life,tint:'#9ba8a3',role:'fallen'});
  }
  drawNightCrystals(p,c,run,calm);drawNightObjectives(p,c,run,calm);
}

function enemyFrame(e:Enemy,t:number,action:NightWatch['bossAction'],calm:boolean){
  const gait=calm?0:Math.floor(t*(e.kind==='runner'?8:5)+e.id*1.61)%4;
  if(e.kind==='boss')return action==='warn'?'g_lubuWind':action==='rush'?'g_lubuStrike':action==='recover'?'r3_boss_lubu_rec':'g_lubuRun'+(gait&1);
  if(e.kind==='raider')return e.hit>.55?'g_redHit':'g_redWalk'+(gait&1);
  if(e.kind==='guard')return e.hit>.55?'bf_enemy_shield_hit':'c20_enemy_shield_run';
  return 'bf_enemy_cavalry_run'+gait;
}
function floorMarks(p:NativePaint,c:ArenaCamera,actors:Actor[],run:NightWatch,calm:boolean){
  p.beginAtlasBatch();
  for(const a of actors)if(a.key!=='night_gate'&&a.key!=='night_tower')p.drawShadow(a.x,a.y,a.h*(a.role==='hero'?.63:.48));
  p.endAtlasBatch();
  for(const a of actors){
    if(a.role!=='ally'&&a.enemy?.kind!=='vanguard'&&a.enemy?.kind!=='boss')continue;
    ellipse(p,a.role==='ally'?'#94cbb5':'#e69365',a.x,a.y,a.h*.29,a.h*.092,1.2);
  }
  const x=c.heroX,y=c.heroY,u=c.ppu,q=run.player;
  drawHeroAura(p,{x,y,ringW:u*.72,ringH:u*.26,t:run.elapsed,burst:run.weapons.slash>=4,
    resonanceState:run.starTime>0?'pact':'none',heroV:q.moveX*run.moving,tier:run.weapons.slash,haste:run.windTime>0,reducedMotion:calm});
  const a=q.moving>.08?Math.atan2(-q.moveY*ISO,q.moveX):Math.atan2(-q.facingY*ISO,q.facingX);
  const dx=Math.cos(a),dy=Math.sin(a),ax=x+dx*u*.76,ay=y+dy*u*.33;
  p.fillStyle=GOLD;p.beginPath();p.moveTo(ax+dx*7,ay+dy*7);p.lineTo(ax-dy*3,ay+dx*3);p.lineTo(ax+dy*3,ay-dx*3);p.closePath();p.fill();
  if(q.moving>.08&&!calm){
    for(let i=0;i<3;i++){const age=(q.strideDist*.75+i/3)%1;
      ellipse(p,'rgba(202,183,134,'+(.28*(1-age)).toFixed(2)+')',x-dx*(9+age*22)+(i-1)*3,y-dy*(5+age*11),2+age*3,1.3+age*1.8);}
  }
}
const LABEL_OFFSETS=[0,-18,18,-36] as const;
function damageLabels(p:NativePaint,c:ArenaCamera,run:NightWatch,top:number,bottom:number,occupied:Float32Array){
  let used=1;
  occupied[0]=c.heroX-29;occupied[1]=c.heroY+4;occupied[2]=c.heroX+29;occupied[3]=c.heroY+16;
  const limit=run.enemies.length>45?8:13,minY=top+10,maxY=c.H-bottom-10;
  for(let priority=3;priority>=0;priority--)for(let i=run.popups.length-1;i>=0&&used<=limit;i--){
    const v=run.popups[i],rank=v.tag==='破绽'?3:v.tag==='暴击'?2:v.tag?1:0;
    if(rank!==priority||!Number.isFinite(v.amount))continue;
    const sx=c.x(v.x),sy=c.y(v.y);if(!c.visible(sx,sy,20))continue;
    const value=String(Math.max(1,Math.round(v.amount))),size=rank>=2?17:13;
    const halfW=Math.max(15,p.measure(value,size)/2+3),margin=halfW+3,halfH=size/2+2;
    const x=Math.min(c.W-margin,Math.max(margin,sx+((v.id%3)-1)*8)),left=x-halfW,right=x+halfW;
    const y0=Math.max(minY,Math.min(maxY,sy-c.ppu*1.06-(1-v.life)*20));
    for(const offset of LABEL_OFFSETS){
      const y=y0+offset;if(y<minY||y>maxY)continue;
      const upper=y-halfH,lower=y+halfH;
      let clear=true;
      for(let j=0;j<used*4;j+=4){
        if(left<occupied[j+2]&&right>occupied[j]&&upper<occupied[j+3]&&lower>occupied[j+1]){clear=false;break;}
      }
      if(!clear)continue;
      const j=used++*4;occupied[j]=left;occupied[j+1]=upper;occupied[j+2]=right;occupied[j+3]=lower;
      text(p,value,x,y,size,v.tag==='破绽'?'#ffc375':rank>=2?GOLD:v.tag==='助战'?JADE:PAPER,'center');
      break;
    }
  }
}
function formationEffects(p:NativePaint,c:ArenaCamera,run:NightWatch,calm:boolean){
  const x=c.heroX,y=c.heroY,u=c.ppu,t=run.elapsed;
  if(run.formations.force>=4){
    const r=u*3.4;
    for(let i=0;i<8;i++){
      const a=i*TAU/8;p.beginPath();p.ellipse(x,y,r,r*ISO,0,a+.09,a+.59);p.strokeStyle='rgba(238,130,70,.67)';p.lineWidth=1.5;p.stroke();
      line(p,'#f0b775',1.7,x+Math.cos(a)*r*.94,y+Math.sin(a)*r*ISO*.94,x+Math.cos(a)*r,y+Math.sin(a)*r*ISO);
    }
  }
  if(run.shield||run.weapons.ward>=4)ellipse(p,run.shield?'#ffeaa0':'rgba(238,197,101,.60)',x,y-u*.33,u*1.12,u*.70,run.shield?2.65:1.6);
  if(run.formations.tempo>=4&&run.moving>.08){
    const dx=run.player.moveX,dy=run.player.moveY;
    for(let i=-1;i<=1;i++){const v=i*6;line(p,'rgba(120,235,196,.64)',1.7,x+v,y-u*.52,x+v-dx*(15+8*Math.abs(i)),y-u*.52+dy*15+5);}
  }
  if(run.starTime>0){
    for(let i=0;i<5;i++){const a=i*TAU/5+(calm?0:t*.65);disk(p,'#fff2bb',x+Math.cos(a)*u*1.16,y-u*.46+Math.sin(a)*u*.44,1.6);}
  }

}
const assistRect=(s:Viewport)=>({x:s.W-67,y:s.H-s.bottom-68,w:52,h:52});
function portrait(id:string){for(const k of ['g_portrait_'+id,'c20_portrait_'+id,R2_PEOPLE[id]])if(MANIFEST.frames[k])return k;return '';}

function hud(p:NativePaint,c:ArenaCamera,run:NightWatch,s:Viewport,ctrl?:NightControls){
  const layout=nightHeaderLayout(s),{top,pause:bt}=layout;
  // Small translucent strips leave the battlefield visible; no 92px decorative plate.
  rect(p,'rgba(13,24,28,.72)',8,top,layout.right-8,47);
  drawButton(p,bt,'',{tone:'navy'});rect(p,GOLD,bt.x+18,bt.y+16,3,16);rect(p,GOLD,bt.x+27,bt.y+16,3,16);
  text(p,'Lv.'+run.level,layout.xpX,top+15,12,GOLD);
  drawProgress(p,{x:layout.xpX,y:top+29,w:layout.xpW,h:7},Math.min(1,run.xp/Math.max(1,run.xpNext)));
  const wave=WAVE_NAMES[run.wave]||'初更';
  if(layout.wrap){
    text(p,wave+' '+clock(run.elapsed),layout.summaryX,top+15,Math.min(11,layout.summaryW/7.4),PAPER);
    text(p,'击退 '+run.kills,layout.summaryX,top+33,11,MUTED);
  }else text(p,`${wave} ${clock(run.elapsed)} · 击退 ${run.kills}`,layout.summaryX,top+24,11,PAPER);
  const items=ARMS.flatMap(arm=>[
    {id:arm,rank:run.weapons[arm],paired:run.formations[NIGHT_PAIRS[arm]]>0&&run.weapons[arm]>0,role:'hud-arm'},
    {id:NIGHT_PAIRS[arm],rank:run.formations[NIGHT_PAIRS[arm]],paired:run.formations[NIGHT_PAIRS[arm]]>0&&run.weapons[arm]>0,role:'hud-formation'}
  ]).filter(item=>item.rank>0);
  const gap=2,cell=Math.min(48,(s.W-16-gap*Math.max(0,items.length-1))/Math.max(1,items.length));
  if(items.length)rect(p,'rgba(11,21,25,.86)',8,layout.badgesY,(cell+gap)*items.length-gap,26);
  items.forEach((item,i)=>{
    const x=8+i*(cell+gap),y=layout.badgesY,rank=item.rank,narrow=items.length>=7;
    rect(p,'rgba(18,32,36,.94)',x,y,cell,26);
    if(item.paired){p.strokeStyle='#cfa75d';p.lineWidth=.7;p.strokeRect(x+.5,y+.5,cell-1,25);}
    p.frame(item.id==='slash'?'g_icon_'+run.weaponFamily:CARD_ICONS[item.id],x+10,y+(narrow?7:13),narrow?12:17,{center:true,role:item.role});
    drawStar(p,x+cell-7,y+6,2.3,true);
    const label=String(Math.min(4,rank))+(rank>4?'+'+(rank-4):'');
    const available=narrow?cell-6:cell-22,size=Math.min(rank>13||narrow?8:10,available/Math.max(1,p.measure(label,1)));
    text(p,label,x+cell-3,y+(narrow?21:18),size,GOLD,'right');
  });
  const b=run.enemies.find(e=>e.kind==='boss');
  if(b){
    const w=Math.min(164,s.W*.43),x=(s.W-w)/2,y=layout.bottom+17;
    rect(p,'rgba(35,26,25,.85)',x-6,y-12,w+12,32);
    text(p,run.bossTitle+(run.bossAction==='warn'?' · 冲阵':run.bossAction==='recover'?' · 破绽':''),s.W/2,y-1,12,GOLD,'center');
    rect(p,'#452e2b',x,y+9,w,5);rect(p,'#df765c',x,y+9,w*Math.max(0,b.hp/b.maxHp),5);
  }
  const ally=run.companions.find(a=>a.charge>=1)||run.companion;
  if(ally){
    const box=assistRect(s),x=box.x+26,y=box.y+26,ready=ally.charge>=1;
    disk(p,'rgba(17,28,33,.91)',x,y,25);ellipse(p,ready?'#ffe1a1':'#947a50',x,y,24,24,1.4);
    const key=portrait(ally.id);if(key)p.frame(key,x,y,31,{center:true,role:'assist-icon',actorId:ally.id});
    p.beginPath();p.arc(x,y,23,-Math.PI/2,-Math.PI/2+Math.max(.001,ally.charge)*TAU);p.strokeStyle=ready?'#ffdc81':'#cfa757';p.lineWidth=3.3;p.stroke();
    if(ready)ellipse(p,'rgba(255,217,131,.74)',x,y,25+(s.reducedMotion?0:1.5*Math.sin(run.elapsed*6)),25+(s.reducedMotion?0:1.5*Math.sin(run.elapsed*6)),1);
    if(ally.bannerTime>0&&!run.rescueBannerTime&&!run.buffTime)drawCinemaBanner(p,{W:s.W,y:layout.bottom+(b?47:10),age:1.4-ally.bannerTime,life:1.4,kind:'support',title:PEOPLE[ally.id]+' · '+ally.ultimateName,subtitle:ally.ultimateDetail,portraitKey:key,accentColor:ally.skill.accentColor,reducedMotion:s.reducedMotion});
  }
  // One brief readable acquisition cue; never an accumulating stack of banners.
  const cue=run.rescueBannerTime>0?run.rescueBanner:run.buffTime>0?run.buffText:'';
  if(cue){
    const y=layout.bottom+(b?49:13),w=Math.min(s.W-24,p.measure(cue,13)+24);
    rect(p,'rgba(22,30,29,.82)',(s.W-w)/2,y-13,w,26);
    text(p,cue,s.W/2,y,Math.min(13,(w-18)/Math.max(1,cue.length)),GOLD,'center');
  }
  const rescue=run.rescues.find(v=>!v.rescued);
  if(rescue&&rescue.progress>0&&c.visible(c.x(rescue.x),c.y(rescue.y),20))
    text(p,'破围 '+Math.ceil(Math.max(0,2.2-rescue.progress))+'s',c.x(rescue.x),c.y(rescue.y)+16,11,GOLD,'center');
  for(const g of nightEdgeGuides(c,run,s)){
    const loot=g.kind==='loot',danger=g.kind==='elite';
    if(loot)disk(p,'rgba(17,29,31,.88)',g.x,g.y,17);
    p.frame(loot?'g_tr_yuxi':'g_warBanner',g.x,g.y,loot?26:danger?35:31,{center:true,tint:danger?'#ffbc81':GOLD,role:loot?'loot-guide':danger?'elite-warning':'rescue-guide'});
    line(p,GOLD,2,g.x+Math.cos(g.angle)*15,g.y+Math.sin(g.angle)*15,g.x+Math.cos(g.angle)*22,g.y+Math.sin(g.angle)*22);
    if(g.kind==='rescue')text(p,'救援 '+g.distance+'m',clamp(g.x,39,s.W-39),g.y+25,11,GOLD,'center');
  }
  const stick=ctrl?.stick;
  if(stick){
    const r=Math.max(32,Math.min(44,c.ppu*.88));
    p.frame('night_joystick_ring',stick.x,stick.y,r*2,{center:true,alpha:.82,role:'joystick'});
    p.frame('night_joystick_knob',stick.knobX,stick.knobY,20,{center:true,alpha:.92,role:'joystick-knob'});
  }else if(run.elapsed<5&&run.phase==='active'&&!ally?.bannerTime&&!cue){
    const prompt='单指任意拖动走位 · 神兵自动破敌',w=p.measure(prompt,13)+24;
    const y=s.H-Math.max(14,s.bottom)-24;
    rect(p,'rgba(25,34,32,.71)',(s.W-w)/2,y,w,26);text(p,prompt,s.W/2,y+13,13,PAPER,'center');
  }
}

export class NightWatchView {
  readonly actions:NightAction[]=[];
  private camera=new ArenaCamera();
  private actors:Actor[]=[];
  private labelBoxes=new Float32Array(14*4);
  private spare:Actor[]=[];
  private heroArt=new Map<string,NightHeroPresentation>();

  private lastRun:NightWatch|null=null;
  private hp=0;
  private damagedUntil=0;

  render(p:NativePaint,run:NightWatch,s:Viewport,paused:boolean,rewardLine='',saveFailed=false,controls?:NightControls){
    this.actions.length=0;const c=this.camera;c.set(run,s,controls?.dt??1/60,this.lastRun!==run);
    if(this.lastRun!==run){this.lastRun=run;this.hp=run.player.hp;this.damagedUntil=0;this.heroArt.clear();}
    if(this.hp>run.player.hp)this.damagedUntil=run.elapsed+.23;
    this.hp=run.player.hp;
    p.begin(s);
    try{
      terrain(p,c,run,!!s.reducedMotion);formationEffects(p,c,run,!!s.reducedMotion);drawGroundEffects(p,c,run,!!s.reducedMotion);
      let count=0;
      const add=(wx:number,wy:number,h:number,role:Role,key='',flip=false,enemy?:Enemy,ally?:NightWatchCompanion)=>{
        const x=c.x(wx),y=c.y(wy);
        if(!c.visible(x,y,h*1.1,h*1.5))return;
        const a=this.actors[count]||(this.actors[count]=this.spare.pop()||{x:0,y:0,h:0,role,key,flip:false});count++;
        a.x=x;a.y=y;a.h=h;a.role=role;a.key=key;a.flip=flip;a.enemy=enemy;a.ally=ally;
      };
      const u=c.ppu,heroH=u*(run.mounted?1.78:1.46);
      for(const t of STATIONS)add(t.x,t.y,t.h*u,'scenery',t.key,t.flip);
      for(const e of run.enemies){
        const scale=u*(e.kind==='boss'?2.20:e.kind==='vanguard'?1.72:e.kind==='runner'?1.16:e.kind==='guard'?1.24:1.12);
        add(c.wx(e),c.wy(e),scale,'enemy',enemyFrame(e,run.elapsed,run.bossAction,!!s.reducedMotion),e.x<run.player.x,e);
      }
      for(const ally of run.companions)add(c.wx(ally),c.wy(ally),u*1.38,'ally','',ally.facingX<-.05,undefined,ally);
      add(c.wx(run.player),c.wy(run.player),heroH,'hero','',run.player.facingX<-.05);
      while(this.actors.length>count)this.spare.push(this.actors.pop()!);
      this.actors.sort((a,b)=>a.y-b.y);floorMarks(p,c,this.actors,run,!!s.reducedMotion);
      let sceneryBatch=false,enemyBatch='';
      for(const a of this.actors){
        const sheet=a.role==='enemy'?MANIFEST.frames[a.key].s:'';
        if(enemyBatch&&sheet!==enemyBatch){p.endAtlasBatch();enemyBatch='';}
        if(a.role==='scenery'){
          if(!sceneryBatch){p.beginAtlasBatch();sceneryBatch=true;}
          drawNightStation(p,a.key,a.x,a.y,a.h,a.flip,run.elapsed,!!s.reducedMotion);continue;
        }
        if(sceneryBatch){p.endAtlasBatch();sceneryBatch=false;}
        if(a.role==='hero'){
          const q=run.player,phase=pose(q.slashAnim,q.moving);
          const stride=q.strideDist-Math.hypot(q.x-q.prevX,q.y-q.prevY)*(1-c.alpha);
          const gait=stride*(run.mounted?1.5:1.85),g=phase==='run'&&!s.reducedMotion?(Math.floor(gait)%4+4)%4:0;
          const direction=heroDirectionFor(q.facingX,q.facingY);
          const k=run.weaponId+'|'+(run.horseId||'')+'|'+phase+'|'+g+'|'+direction+'|'+(q.facingX<0);
          let v=this.heroArt.get(k);
          if(!v){v=resolveNightHeroPresentation(run.weaponId,phase,run.horseId,g,q.facingX,q.facingY);this.heroArt.set(k,v);}
          p.save();
          const bob=!s.reducedMotion&&q.moving>.05?-Math.abs(Math.sin(gait*Math.PI*.5))*2.0:0;
          const lunge=!s.reducedMotion&&phase==='rel'?4*q.slashAnim:0;
          p.translate(a.x+Math.cos(q.slashAngle)*lunge,a.y+bob-Math.sin(q.slashAngle)*lunge);
          if(!s.reducedMotion)p.rotate(clamp(-q.moveX*.018,-.018,.018));p.scale(v.flip?-1:1,1);p.translate(-a.x,-a.y);
          drawWeaponPresentation(p.frame.bind(p),v,a.x,a.y,a.h,a.h*2,{tint:this.damagedUntil>run.elapsed?'#ffce99':undefined});
          p.restore();
        }else if(a.role==='ally'&&a.ally){
          const q=a.ally,phase=pose(q.slashAnim,q.moving),stride=q.strideDist-Math.hypot(q.x-q.prevX,q.y-q.prevY)*(1-c.alpha);
          const gait=phase==='run'&&!s.reducedMotion?(Math.floor(stride*1.85)%4+4)%4:0;
          const art=resolveNightAllyPresentation(q.id,phase,gait,q.facingX,q.facingY);
          if(art.frame){
            const bob=!s.reducedMotion&&q.moving>.05?-Math.abs(Math.sin(stride*1.85*Math.PI*.5))*2.2:0;
            p.save();p.translate(a.x,a.y+bob);if(!s.reducedMotion)p.rotate(clamp(-(q.x-q.prevX)*.7,-.065,.065));
            p.scale(art.flip?-1:1,1);p.translate(-a.x,-a.y);
            p.frame(art.frame,a.x,a.y,a.h,{refH:art.refH,role:'ally',actorId:q.id});p.restore();
          }
        }else{
          if(a.role==='enemy'&&!enemyBatch){p.beginAtlasBatch();enemyBatch=sheet;}
          const e=a.enemy;
          p.frame(a.key,a.x,a.y,a.h,{flip:a.flip,refH:e?MANIFEST.frames[a.key].bh:undefined,role:a.role,actorId:e?String(e.id):undefined,
            tint:e?.hit&&e.hit>.55?'#ffd3ab':e?.kind==='vanguard'?'#ffce98':undefined});
        }
      }
      if(sceneryBatch||enemyBatch)p.endAtlasBatch();
      drawNightWeapons(p,c,run,!!s.reducedMotion);drawNightCompanionBurst(p,c,run,!!s.reducedMotion);
      drawNightAtmosphere(p,c,run.elapsed,!!s.reducedMotion);
      const health=Math.max(0,Math.min(1,run.player.hp/run.player.maxHp)),bx=c.heroX-25,by=c.heroY+7;
      rect(p,'#16221e',bx,by,50,6);rect(p,'#475044',bx+1,by+1,48,4);
      if(health>0)rect(p,health>.30?'#96dba0':'#f08569',bx+1,by+1,48*health,4);
      damageLabels(p,c,run,nightHeaderLayout(s).bottom+(run.wave===4?44:12),s.bottom,this.labelBoxes);
      if(!paused&&run.phase==='active')hud(p,c,run,s,controls);
      if(paused||run.phase!=='active')this.overlay(p,run,s,paused,rewardLine,saveFailed);
      else {
        this.actions.push({id:'night-pause',label:'暂停夜守',...nightHeaderLayout(s).pause});
        if(run.companions.some(a=>a.charge>=1))this.actions.push({id:'night-assist',label:'释放名将合击',...assistRect(s)});
      }
      p.end();
    }catch(e){p.abortFrame();this.actions.length=0;throw e;}
  }
  private overlay(p:NativePaint,run:NightWatch,s:Viewport,paused:boolean,rewardLine:string,saveFailed:boolean){
    const {W,H}=s;
    const top=Math.max(s.top,s.capsule?s.capsule.y+s.capsule.h+4:0),space=H-s.bottom-top;
    const choice=!paused&&run.phase==='upgrade',won=run.phase==='won';
    const h=choice?326:paused?Math.min(448,space):254,w=Math.min(374,W-20),x=(W-w)/2,y=top+Math.max(0,(space-h)/2);
    rect(p,'rgba(9,19,25,.69)',0,0,W,H);drawDialog(p,{x,y,w,h},!choice&&!paused&&!won);
    const title=paused?'暂歇':choice?(run.chest?'先锋兵匣 · 整军择械':'整军择械'):won?'守至天明':'城防失守';
    text(p,title,x+24,y+36,25,PAPER,'left',true);
    if(choice){
      text(p,'选择神兵或战法，立即生效',x+24,y+61,13,MUTED);
      run.choices.forEach((offer,index)=>{
        const bx=x+16,by=y+78+index*77,bw=w-32,bh=70,tx=bx+53;
        const weapon=isNightArm(offer.id),nextRank=offer.rank;
        drawCompactCard(p,{x:bx,y:by,w:bw,h:bh},nextRank>=4?'selected':'normal');
        p.frame(nextRank>=4?'night_slot_paired':'night_slot_normal',bx+27,by+31,39,{center:true,role:'choice-slot'});
        p.frame(CARD_ICONS[offer.id],bx+27,by+31,26,{center:true,tint:'#e6d4a5',role:'choice-icon'});
        const badge=offer.badge||(nextRank>4?`★4+${nextRank-4}`:`${nextRank}阶`);
        const right=bx+bw-12;
        text(p,badge,right,by+18,11,nextRank>=4?GOLD:JADE,'right');
        const available=right-tx-p.measure(badge,11)-7;
        const titleSize=Math.min(15,available/Math.max(1,offer.title.length));
        text(p,offer.title,tx,by+18,titleSize,PAPER,'left',true);
        const lineW=right-tx,ds=Math.min(12,lineW/Math.max(1,offer.detail.length));
        text(p,offer.detail,tx,by+37,ds,MUTED);
        const other=offer.pair,name=isNightArm(other)?NIGHT_ARM_NAMES[other]:NIGHT_FORMATION_NAMES[other];
        const otherRank=isNightArm(other)?run.weapons[other]:run.formations[other];
        const pair=(weapon?'配对阵法 ':'配对神兵 ')+name+' ★'+(otherRank>4?`4+${otherRank-4}`:otherRank)+(otherRank>0?' · 已配齐':'');
        text(p,pair,tx,by+55,Math.min(11,lineW/Math.max(1,pair.length)),otherRank?GOLD:JADE);
        for(let n=0;n<4;n++)drawStar(p,bx+15+n*8,by+58,3.4,n<nextRank);
        this.actions.push({id:`night-upgrade-${index}`,label:offer.title,x:bx,y:by,w:bw,h:bh});
      });
      return;
    }
    const stats=`坚守 ${clock(run.elapsed)}  ·  击退 ${run.kills}  ·  将阶 ${run.level}`;
    text(p,stats,x+20,y+66,14,PAPER);
    const note=rewardLine||(paused?run.loadoutLabel:won?'校尉退却，城门守住了。':'重整兵装，重新守城。');
    if(!paused)text(p,note,x+20,y+96,Math.min(13,(w-40)/Math.max(1,note.length)),saveFailed?RED:GOLD);
    if(paused){
      const cell=(w-40)/4;
      for(let i=0;i<8;i++){
        const arm=ARMS[i%4],id=i<4?arm:NIGHT_PAIRS[arm],rank=i<4?run.weapons[arm]:run.formations[NIGHT_PAIRS[arm]];
        const xx=x+20+(i%4)*cell,yy=y+126+Math.floor(i/4)*56;
        p.frame(CARD_ICONS[id],xx+cell/2,yy,26,{center:true,alpha:rank?1:.32,role:'pause-equipment'});
        if(rank){drawStar(p,xx+cell/2-10,yy+20,3,true);text(p,String(Math.min(4,rank))+(rank>4?'+'+(rank-4):''),xx+cell/2+6,yy+20,10,GOLD,'center');}
      }
      text(p,'刀波      旋刃      追魂弩      天火',x+w/2,y+107,11,MUTED,'center');
      text(p,'锋矢      玄甲      疾风      聚魂',x+w/2,y+163,11,MUTED,'center');
      const active=run.treasureIds.map(id=>TREASURES[id]?.name).filter(Boolean);
      text(p,active.length?'生效宝物：'+active.join(' · '):'生效宝物：暂无',x+20,y+240,Math.min(12,(w-40)/Math.max(12,active.join(' · ').length+5)),JADE);
      text(p,'刀波 × 锋矢 · 旋刃 × 玄甲\n追魂弩 × 疾风 · 天火 × 聚魂',x+20,y+274,11,MUTED);
    }
    const buttons=paused?[['night-resume','继续夜守'],['night-home','返回营地']]:saveFailed?[['night-save','重试保存'],['night-home','放弃本次战绩']]:[['night-retry','再守一夜'],['night-home','返回营地']];
    buttons.forEach(([id,label],index)=>{
      const bx=x+16,by=y+(paused?h-119:125)+index*54,bw=w-32;
      drawButton(p,{x:bx,y:by,w:bw,h:48},label,{tone:index?'navy':'gold'});
      this.actions.push({id,label,x:bx,y:by,w:bw,h:48});
    });
  }
}
