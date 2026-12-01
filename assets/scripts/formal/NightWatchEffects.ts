import type {NativePaint} from './NativePaint';
import type {NightWatch} from './NightWatch';
import {MANIFEST} from './manifest';
import {resolveNightAllyPresentation} from './NightWatchActors';

/** Screen projection shared with the night arena, including its display-frame interpolation. */
export interface NightEffectCamera {
  ppu:number;heroX:number;heroY:number;alpha:number;
  x(world:number):number;y(world:number):number;
  wx(body:{x:number;y:number;prevX:number;prevY:number}):number;
  wy(body:{x:number;y:number;prevX:number;prevY:number}):number;
  visible(x:number,y:number,padX:number,padY?:number):boolean;
}
const TAU=Math.PI*2,ISO=.82;
const PALETTES=[
  ['','','','',''],
  ['#c9fff2','#5bffd1','#0eafaf','#eaffff','#63ffd9'],
  ['#fff5bb','#ffd456','#dc791e','#fffdec','#ffdf72'],
  ['#f2dcff','#d69bff','#7a40e4','#fff3ff','#dcb5ff'],
];
const clamp=(n:number,low:number,high:number)=>Math.max(low,Math.min(high,n));
const mix=(a:number|undefined,b:number,t:number)=>(a??b)+(b-(a??b))*t;
const displayLag=(c:NightEffectCamera)=>(1-clamp(c.alpha,0,1))/30;

/** Use one pooled quad for a stretched painted energy stroke. */
function energy(p:NativePaint,key:string,x:number,y:number,w:number,h:number,angle:number,tint:string,alpha:number,role:string){
  if(alpha<=.005||w<=0||h<=0)return;
  const f=MANIFEST.frames[key],aspect=f.r[2]/f.r[3];
  p.save();p.translate(x,y);p.rotate(angle);p.scale(w/(h*aspect),1);
  p.frame(key,0,0,h,{center:true,tint,alpha:Math.min(1,alpha),role});p.restore();
}
function flare(p:NativePaint,x:number,y:number,size:number,tint:string,alpha:number,role='energy-flare'){
  p.frame('f2_muzzleFlash',x,y,size,{center:true,tint,alpha,role});
}
function crystal(p:NativePaint,x:number,y:number,w:number,h:number,tier:number){
  const colors=PALETTES[tier],top:[number,number]=[x,y-h*.58],left:[number,number]=[x-w*.5,y-h*.08];
  const right:[number,number]=[x+w*.5,y-h*.08],bottom:[number,number]=[x,y+h*.53];
  const center:[number,number]=[x-w*.08,y-h*.03];
  p.drawFacet([top,left,center],colors[0],1,'orb');
  p.drawFacet([top,center,right],colors[1]);
  p.drawFacet([left,bottom,center],colors[2]);
  p.drawFacet([center,bottom,right],colors[1]);
  p.drawFacet([[x-w*.28,y-h*.12],[x-w*.12,y-h*.40],[x-w*.04,y-h*.15]],colors[3],.96);
}

export function drawNightCrystals(p:NativePaint,c:NightEffectCamera,run:NightWatch,calm:boolean){
  const t=run.elapsed,u=c.ppu;
  p.beginAtlasBatch();
  for(const orb of run.orbs){
    const x=c.x(mix(orb.prevX,orb.x,c.alpha)),y=c.y(mix(orb.prevY,orb.y,c.alpha));
    if(!c.visible(x,y,24))continue;
    const h=u*(.28+orb.tier*.09),phase=t*2.8+orb.id*1.77;
    const birth=orb.bornAt===undefined?1:clamp((t-orb.bornAt)/.28,0,1);
    const bob=calm?0:Math.sin(phase)*1.6+Math.sin(birth*Math.PI)*7;
    const floatY=y-h*.52-2-bob;
    p.drawShadow(x,y,h*(.85-.12*Math.sin(phase)));
    crystal(p,x,floatY,h*(.80+.08*Math.sin(phase)),h*(.86+.14*birth),orb.tier);
  }
  p.endAtlasBatch();
  p.beginAtlasBatch(true);
  for(const orb of run.orbs){
    const x=c.x(mix(orb.prevX,orb.x,c.alpha)),y=c.y(mix(orb.prevY,orb.y,c.alpha));
    if(!c.visible(x,y,24))continue;
    const h=u*(.28+orb.tier*.09),phase=t*2.8+orb.id*1.77;
    const birth=orb.bornAt===undefined?1:clamp((t-orb.bornAt)/.28,0,1);
    const bob=calm?0:Math.sin(phase)*1.6+Math.sin(birth*Math.PI)*7,floatY=y-h*.52-2-bob;
    const glow=orb.magnetized?.36:.12+orb.tier*.06;
    flare(p,x,floatY,h*(orb.magnetized?2.7:2.2),PALETTES[orb.tier][4],glow*(calm?.8:.94+.06*Math.sin(phase)),'orb-glow');
    if(orb.magnetized){
      const dx=orb.x-(orb.prevX??orb.x),dy=orb.y-(orb.prevY??orb.y),distance=Math.hypot(dx,dy);
      if(distance>.005){
        const length=Math.min(h*(calm?3:4.4),distance*u*1.8+h*.65);
        energy(p,'f2_spearWave',x-dx/distance*length*.35,floatY+dy/distance*length*.35*ISO,h*.58,length,Math.atan2(-dy*ISO,dx)+Math.PI/2,PALETTES[orb.tier][4],calm?.55:.80,'orb-trail');
      }
    }
    const sparkle=calm?.2:Math.max(0,Math.sin(phase*.67))**10;
    if(sparkle>.08)flare(p,x-h*.13,floatY-h*.20,h*.75,'#ffffff',sparkle*.9,'orb-sparkle');
  }
  for(const pick of run.pickups){
    const life=clamp(pick.life,0,1),age=1-life,x=c.x(pick.x),y=c.y(pick.y)-u*.38;
    const color=PALETTES[pick.tier][4];
    flare(p,x,y,u*(.38+age*.5)*(1+(pick.tier-1)*.12),color,life*(calm?.48:.72),'pickup-flash');
    if(!calm)for(let i=0;i<3;i++){
      const angle=i*TAU/3+pick.id*.7,travel=u*(.12+age*.56);
      energy(p,'f2_spearWave',x+Math.cos(angle)*travel,y+Math.sin(angle)*travel*.6,u*.10,u*.30,angle+Math.PI/2,color,life*.75,'pickup-spark');
    }
  }
  p.endAtlasBatch();
}

const FIRE=MANIFEST.frames.fireArrow;
function paintedFlame(p:NativePaint,x:number,y:number,w:number,h:number,angle:number,alpha:number){
  const [sx,sy,sw]=FIRE.r;
  p.save();p.translate(x,y);p.rotate(angle);p.globalAlpha*=alpha;
  p.drawImage({sheet:FIRE.s},sx,sy+6,sw,158,-w*.5,-h,w,h);p.restore();
}
function streak(p:NativePaint,x:number,y:number,ex:number,ey:number,width:number,tone:string,alpha:number,role:string){
  const distance=Math.hypot(ex-x,ey-y),angle=Math.atan2(ey-y,ex-x)+Math.PI/2;
  energy(p,'f2_spearWave',(x+ex)*.5,(y+ey)*.5,width,distance*1.1,angle,tone,alpha,role);
}
/** Filled quads form the band, rather than an expanding Graphics outline. */
function ring(p:NativePaint,x:number,y:number,r:number,width:number,tone:string,alpha:number,role:string){
  if(alpha<=.005||r<=0)return;
  const inner=Math.max(0,r-width),steps=20;
  for(let i=0;i<steps;i++){
    const a=i*TAU/steps,b=(i+1)*TAU/steps;
    p.drawFacet([[x+Math.cos(a)*inner,y+Math.sin(a)*inner*ISO],
      [x+Math.cos(a)*r,y+Math.sin(a)*r*ISO],[x+Math.cos(b)*r,y+Math.sin(b)*r*ISO],
      [x+Math.cos(b)*inner,y+Math.sin(b)*inner*ISO]],tone,alpha,role);
  }
}
function sparks(p:NativePaint,x:number,y:number,r:number,age:number,seed:number,tone:string,count:number,role:string){
  const life=Math.max(0,1-age);if(life<=0)return;
  for(let i=0;i<count;i++){
    const a=i*TAU/count+seed*1.618,travel=r*(.12+age*(.65+.13*(i%3)));
    const height=Math.sin(age*Math.PI)*r*.22;
    energy(p,'f2_spearWave',x+Math.cos(a)*travel,y+Math.sin(a)*travel*ISO-height,
      r*.065,r*(.16+.10*life),a+Math.PI/2,tone,life*.80,role);
  }
}
function fireFlames(p:NativePaint,x:number,y:number,r:number,time:number,power:number,calm:boolean,seed:number){
  const pulse=calm?1:.92+.08*Math.sin(time*7+seed),count=power>1?5:3;
  for(let i=0;i<count;i++){
    const angle=i*TAU/count+seed*.71,range=r*(i===0?.08:.52);
    paintedFlame(p,x+Math.cos(angle)*range,y+Math.sin(angle)*range*ISO,r*.43,
      r*(i===0?1:.68)*pulse,calm?0:.1*Math.sin(time*6+i),.90);
  }
}
/** All illumination is in a single additive pass; the painted flame body stays alpha blended. */
function firefield(p:NativePaint,x:number,y:number,r:number,time:number,age:number,power:number,calm:boolean,seed:number){
  const opening=Math.max(0,1-age/.34);
  energy(p,'f2_muzzleFlash',x,y,r*2.2,r*1.58,0,'#ff782e',.20,'fire-pool');
  energy(p,'f2_bladeWave',x,y,r*1.8,r*1.1,calm?0:time*.22,'#ffbc54',.24,'fire-vortex');
  if(power>1)energy(p,'f2_bladeWave',x,y,r*1.72,r*1.10,calm?Math.PI:-time*.3+Math.PI,'#ffd57c',.25,'fire-vortex');
  if(!calm)for(let i=0;i<6;i++){
    const phase=(time*(.55+i*.025)+seed*.37+i*.163)%1,a=i*2.4+seed;
    const drift=Math.sin(time*1.7+i)*r*.06;
    flare(p,x+Math.cos(a)*r*(.2+.09*(i%3))+drift,y+Math.sin(a)*r*.35*ISO-phase*r*.95,
      r*(.10+.05*(i%2)),'#ffd47b',Math.sin(phase*Math.PI)*.65,'fire-ember');
  }
  if(opening>0){
    energy(p,'f2_hitFlash',x,y-r*.5,r*(.5+opening*.65),r*(2.5+power*.6),0,'#fff1ad',opening*.50,'fire-impact');
    flare(p,x,y,r*(.8+opening),'#ffe7a7',opening*.55,'fire-impact');
  }
}
function groundMarks(p:NativePaint,c:NightEffectCamera,run:NightWatch){
  const u=c.ppu;
  for(const f of run.visualFx){
    const x=c.x(f.x),y=c.y(f.y),r=f.radius*u,age=1-f.life;
    if(!c.visible(x,y,r))continue;
    if(f.kind==='fireImpact'||f.kind==='arrowImpact'){
      const fade=Math.min(1,age*12)*Math.min(1,f.life*2),size=r*(f.kind==='fireImpact'?1.70:1.1);
      energy(p,'f2_muzzleFlash',x,y,size,size*.74,f.id*.71,'#181a19',fade*.52,'ground-scorch');
      energy(p,'f2_bladeWave',x,y,size*.77,size*.55,f.id,'#25241e',fade*.34,'ground-scorch');
      if(f.kind==='arrowImpact'&&age>.12)energy(p,'f2_hitFlash',x,y-u*age*.62,r*(.5+age*.65),r*(.45+age*.8),0,'#68706d',f.life*.16,'arrow-smoke');
    }else if(f.kind==='slashHeat'){
      const reach=Math.min(r*.72,u*5.8);
      streak(p,x,y,x+Math.cos(f.angle)*reach,y-Math.sin(f.angle)*reach*ISO,u*.39,'#22201d',f.life*.70,'slash-ground-cut');
    }
  }
}
function companionAfterimages(p:NativePaint,c:NightEffectCamera,run:NightWatch,calm:boolean){
  if(calm)return;
  for(const ally of run.companions){
  if((ally.style!=='raid'&&ally.style!=='breaker')||ally.moving<9)continue;
  const dx=ally.x-ally.prevX,dy=ally.y-ally.prevY,len=Math.hypot(dx,dy);if(len<.01)continue;
  const art=resolveNightAllyPresentation(ally.id,'rel',ally.strideDist*1.85,ally.facingX,ally.facingY);
  const x=c.wx(ally),y=c.wy(ally),spacing=Math.min(.72,len*.9),count=ally.moving>16?3:2;
  for(let i=count;i>0;i--){
    const px=c.x(x-dx/len*spacing*i),py=c.y(y-dy/len*spacing*i);
    if(c.visible(px,py,c.ppu*2))p.frame(art.frame,px,py,c.ppu*1.38,
      {refH:art.refH,flip:art.flip,tint:'#86cfc2',alpha:.24-i*.055,role:'ally-afterimage'});
  }
}
}
export function drawNightFirefields(p:NativePaint,c:NightEffectCamera,run:NightWatch,calm:boolean){
  const time=Math.max(0,run.elapsed-displayLag(c));
  p.beginAtlasBatch();groundMarks(p,c,run);companionAfterimages(p,c,run,calm);
  for(const zone of run.zones){
    const x=c.x(zone.x),y=c.y(zone.y),r=zone.radius*c.ppu;
    if(c.visible(x,y,r))fireFlames(p,x,y,r,time,zone.awakened?2:1,calm,zone.id);
  }
  p.endAtlasBatch();p.beginAtlasBatch(true);
  for(const zone of run.zones){
    const x=c.x(zone.x),y=c.y(zone.y),r=zone.radius*c.ppu;
    if(c.visible(x,y,r))firefield(p,x,y,r,time,Math.max(0,2.2-zone.life-displayLag(c)),zone.awakened?2:1,calm,zone.id);
  }
  p.endAtlasBatch();
}

/** Broad coloured afterimage, thin white edge and a disintegrating wake have separate motion. */
export function nightSlashLightScale(count:number,calm=false){return clamp(1/Math.sqrt(Math.max(1,count/3)),.42,1)*(calm?.75:1);}
function crescent(p:NativePaint,x:number,y:number,r:number,angle:number,life:number,power:number,role:string,light=1){
  const age=1-life,travel=r*(.40+age*.50),tone=power>=3?'#ffb55d':'#79f5f0';
  const cs=Math.cos(angle),sn=Math.sin(angle),sx=x+cs*travel,sy=y+sn*travel*ISO;
  const fade=Math.min(1,life*3),height=r*(power>=4?1.24:1.10),rotation=angle+Math.PI/2;
  energy(p,'f2_bladeWave',sx-cs*r*.08,sy-sn*r*.08*ISO,height*.98,height,rotation-.13-age*.07,tone,fade*.32*light,role);
  energy(p,'f2_bladeWave',sx+cs*r*.05,sy+sn*r*.05*ISO,height*.57,height*.89,rotation+.02,'#fff0ce',fade*.46*light,role+'-core');
  energy(p,'f2_axeWave',sx-cs*r*(.17+age*.18),sy-sn*r*(.17+age*.18)*ISO,
    height*(.40+age*.26),height*.66,rotation,tone,fade*(1-age)*.21*light,role+'-wake');
}
/** One half-circle ribbon follows the same orbit and winding direction as each blade. */
function bladePlacement(c:NightEffectCamera,run:NightWatch,blade:{x:number;y:number;angle:number;inner:boolean}){
  const radius=Math.hypot(blade.x-run.player.x,blade.y-run.player.y),direction=blade.inner?-1:1;
  const angle=blade.angle-displayLag(c)*(3.85+.48*run.weapons.ward)*run.attackSpeed*direction;
  return {x:c.x(c.wx(run.player)+Math.cos(angle)*radius),y:c.y(c.wy(run.player)+Math.sin(angle)*radius)-c.ppu*.20,angle};
}
function bladeRibbon(p:NativePaint,c:NightEffectCamera,run:NightWatch,blade:{x:number;y:number;angle:number;inner:boolean}){
  const u=c.ppu,rank=Math.min(4,run.weapons.ward),centerX=c.x(c.wx(run.player)),centerY=c.y(c.wy(run.player))-u*.20;
  const r=Math.hypot(blade.x-run.player.x,blade.y-run.player.y)*u,direction=blade.inner?-1:1;
  const head=bladePlacement(c,run,blade).angle;
  const width=u*(.11+rank*.017),steps=12;
  for(let i=0;i<steps;i++){
    const a=head-direction*i*Math.PI/steps,b=head-direction*(i+1)*Math.PI/steps;
    const wa=width*(1-i/steps),wb=width*(1-(i+1)/steps),alpha=(1-i/steps)*.27;
    p.drawFacet([[centerX+Math.cos(a)*(r-wa),centerY-Math.sin(a)*(r-wa)*ISO],
      [centerX+Math.cos(a)*(r+wa),centerY-Math.sin(a)*(r+wa)*ISO],
      [centerX+Math.cos(b)*(r+wb),centerY-Math.sin(b)*(r+wb)*ISO],
      [centerX+Math.cos(b)*(r-wb),centerY-Math.sin(b)*(r-wb)*ISO]],'#65edce',alpha,'ward-ribbon');
  }
}
export function drawNightWeapons(p:NativePaint,c:NightEffectCamera,run:NightWatch,calm:boolean){
  const u=c.ppu;
  p.beginAtlasBatch();
  for(const blade of run.wardBlades){
    const spot=bladePlacement(c,run,blade),{x,y}=spot;if(!c.visible(x,y,u*1.2))continue;
    const h=u*[0,.74,.88,1.02,1.18][Math.min(4,run.weapons.ward)],angle=-spot.angle+(blade.inner?-.68:.68);
    p.frame('g_part_shuangji',x,y,h,{center:true,rot:angle+.35,tint:'#daffeb',role:'ward'});
  }
  for(const shot of run.projectiles){
    const x=c.x(c.wx(shot)),y=c.y(c.wy(shot))-u*.40;if(!c.visible(x,y,u*1.6))continue;
    const angle=Math.atan2(-shot.vy*ISO,shot.vx),fire=shot.fire;
    p.frame(fire?'fireArrow':'g_arrow',x,y,u*(fire?1.06:.78),{center:true,rot:angle+(fire?Math.PI/2:-Math.PI/2),tint:shot.ally?'#c8ffe4':undefined,role:'bolt'});
  }
  p.endAtlasBatch();p.beginAtlasBatch(true);
  let visibleSlashes=0;
  for(const slash of run.slashes)if(c.visible(c.x(slash.x),c.y(slash.y),Math.min(slash.radius,7.2)*u))visibleSlashes++;
  const slashLight=nightSlashLightScale(visibleSlashes,calm);
  for(const slash of run.slashes){
    const r=Math.min(slash.radius,7.2)*u,x=c.x(slash.x),y=c.y(slash.y)-u*.42;
    if(c.visible(x,y,r))crescent(p,x,y,r,-slash.angle,Math.min(1,slash.life+displayLag(c)/.34),slash.rank,'slash',slashLight);
  }
  for(const blade of run.wardBlades){
    const spot=bladePlacement(c,run,blade),{x,y}=spot;
    if(!c.visible(x,y,u*1.8))continue;
    const rank=run.weapons.ward,h=u*[0,.74,.88,1.02,1.18][Math.min(4,rank)],angle=-spot.angle+(blade.inner?-.68:.68);
    bladeRibbon(p,c,run,blade);
    energy(p,'f2_bladeWave',x,y,h*1.05,h*1.4,angle,'#60f4e4',.32,'ward-wake');
    flare(p,x,y,h*.6,'#e4fff1',.35,'ward-tip');
  }
  for(const shot of run.projectiles){
    const x=c.x(c.wx(shot)),y=c.y(c.wy(shot))-u*.40;if(!c.visible(x,y,u*2))continue;
    const angle=Math.atan2(-shot.vy*ISO,shot.vx),fire=shot.fire,count=fire?4:3;
    const tint=shot.ally?'#76ffcd':fire?'#ffbf62':'#8ae9ff';
    for(let i=count-1;i>=0;i--){
      const gap=u*(.18+i*.23),fade=(1-i/(count+.1))*.48;
      energy(p,'f2_spearWave',x-Math.cos(angle)*gap,y-Math.sin(angle)*gap,
        u*(fire?.30:.17)*(1-i*.13),u*(fire?.82:.62),angle+Math.PI/2,tint,fade,'bolt-wake');
    }
  }
  let hitCount=0;
  for(let i=run.enemies.length-1;i>=0&&hitCount<7;i--){
    const enemy=run.enemies[i];if(enemy.hit<.57)continue;
    const x=c.x(c.wx(enemy)),y=c.y(c.wy(enemy))-u*.7;if(!c.visible(x,y,u))continue;
    const scale=enemy.kind==='boss'?1.6:1;
    flare(p,x,y,u*.86*scale,'#fff3c3',Math.min(.6,enemy.hit),'hit');
    if(!calm)energy(p,'f2_spearWave',x,y,u*.22*scale,u*1.14*scale,(enemy.id%4)*Math.PI/4,'#ffd69c',enemy.hit*.45,'hit-shard');
    hitCount++;
  }
  p.endAtlasBatch();
}

function electricSegment(p:NativePaint,x:number,y:number,ex:number,ey:number,width:number,tone:string,alpha:number,role:string){
  const len=Math.hypot(ex-x,ey-y);if(len<.001)return;
  const nx=-(ey-y)/len*width,ny=(ex-x)/len*width;
  p.drawFacet([[x+nx,y+ny],[ex+nx,ey+ny],[ex-nx,ey-ny],[x-nx,y-ny]],tone,alpha,role);
}
function lightning(p:NativePaint,x:number,y:number,h:number,width:number,age:number,seed:number){
  const fade=Math.min(1,(1-age)*3),segments=7;
  let px=x,py=y-h;
  for(let i=1;i<=segments;i++){
    const k=i/segments,nx=i===segments?x:x+Math.sin(i*2.7+seed)*width*(.35+.65*k),ny=y-h*(1-k);
    electricSegment(p,px,py,nx,ny,width*.13,'#718eff',fade*.35,'ally-thunder-glow');
    electricSegment(p,px,py,nx,ny,width*.031,'#f0f4ff',fade*.85,'ally-thunder-arc');
    if(i===4)electricSegment(p,nx,ny,nx+width*.8,ny+h*.21,width*.026,'#bad7ff',fade*.55,'ally-thunder-branch');
    px=nx;py=ny;
  }
}
export function drawNightCompanionBurst(p:NativePaint,c:NightEffectCamera,run:NightWatch,calm:boolean){
  const u=c.ppu;
  let slashCount=run.slashes.length;
  for(const ally of run.companions)for(const f of ally.fx)if(f.kind==='slash')slashCount++;
  const slashLight=nightSlashLightScale(slashCount,calm);
  for(const ally of run.companions){
  p.beginAtlasBatch();
  for(const f of ally.fx)if(f.kind==='flame'){
    const x=c.x(f.x),y=c.y(f.y),r=f.radius*u;
    if(c.visible(x,y,r))fireFlames(p,x,y,r,run.elapsed,f.ultimate?2:1,calm,f.x+f.y);
  }
  p.endAtlasBatch();p.beginAtlasBatch(true);
  const burst=ally.fx.find(f=>f.ultimate&&f.age<.18);
  if(burst&&!calm)flare(p,c.heroX,c.heroY-u*.4,u*15,'#ffdc9b',(1-burst.age/.18)*.12,'ally-ultimate-flash');
  for(const effect of ally.fx){
    const x=c.x(effect.x),y=c.y(effect.y),ex=c.x(effect.toX),ey=c.y(effect.toY),r=effect.radius*u;
    const age=clamp((effect.age-displayLag(c))/effect.duration,0,1),life=1-age;
    if(!c.visible(x,y,r+2*u)&&!c.visible(ex,ey,r+2*u)&&effect.kind!=='raid')continue;
    if(effect.kind==='slash'){
      const reach=effect.ultimate?Math.min(r,u*5.8):r;
      crescent(p,x,y-u*.36,reach,-effect.angle,life,effect.ultimate?4:3,'ally-slash',slashLight);
      if(effect.ultimate){
        const travel=Math.min(1,age*2.6),tx=x+(ex-x)*travel,ty=y+(ey-y)*travel;
        streak(p,x,y-u*.32,tx,ty-u*.32,u*.72,'#ffc77d',life*.30*slashLight,'ally-cleave');
      }
    }else if(effect.kind==='raid'){
      const head=Math.min(1,age*3),tx=x+(ex-x)*head,ty=y+(ey-y)*head-u*.4;
      streak(p,x,y-u*.4,tx,ty,u*(effect.ultimate?.88:.58),'#91fff1',life*.55,'ally-raid');
      flare(p,tx,ty,u*.9,'#efffff',life*.65,'ally-raid-tip');
    }else if(effect.kind==='flame'){
      firefield(p,x,y,r,run.elapsed,effect.age,effect.ultimate?2:1,calm,effect.x+effect.y);
    }else if(effect.kind==='thunder'){
      lightning(p,x,y,u*(effect.ultimate?5.8:4.1),u*(effect.ultimate?.95:.7),age,effect.x*3.7+effect.y);
      flare(p,x,y,r*1.1,'#dcceff',life*.55,'ally-thunder-impact');
      energy(p,'f2_axeWave',x,y-r*.15,r*1.4,r*.9,Math.PI,'#bab9ff',life*.45,'ally-thunder-spread');
    }else{
      const tone=effect.kind==='heal'?'#8affbd':'#ffe090';
      energy(p,'f2_muzzleFlash',x,y,r*(.6+age*1.5),r*(.42+age),0,tone,life*.18,'ally-aid');
      for(let i=0;i<4;i++){
        const angle=i*TAU/4+age*.7,travel=r*(.2+.6*age);
        energy(p,'f2_spearWave',x+Math.cos(angle)*travel,y+Math.sin(angle)*travel*ISO-u*.28,u*.28,u*.9,0,tone,life*.65,'ally-aid-spark');
      }
    }
  }
  p.endAtlasBatch();
}

}
function visualLights(p:NativePaint,c:NightEffectCamera,run:NightWatch,calm:boolean){
  const u=c.ppu;
  for(const f of run.visualFx){
    const x=c.x(f.x),y=c.y(f.y),r=f.radius*u,age=Math.max(0,1-f.life-displayLag(c)/f.duration),seconds=age*f.duration;
    if(!c.visible(x,y,r))continue;
    if(f.kind==='treasureThunder'){
      lightning(p,x,y,u*4.5,u*.8,age,f.id);
      flare(p,x,y,r*.85,'#b3d7ff',f.life*.65,'treasure-thunder-impact');
    }else if(f.kind==='slashHeat'){
      const reach=Math.min(r*.72,u*5.8),ex=x+Math.cos(f.angle)*reach,ey=y-Math.sin(f.angle)*reach*ISO,light=calm?.75:1;
      streak(p,x,y,ex,ey,u*.22,'#ff7729',f.life*.30*light,'scar-glow');
      streak(p,x,y,ex,ey,u*.05,'#ffdb87',f.life*.40*light,'scar-core');
      if(!calm&&seconds<.5)sparks(p,(x+ex)*.5,(y+ey)*.5,r*.55,seconds/.5,f.id,'#ffd181',5,'slash-spark');
    }else if(f.kind==='wardSpark'){
      flare(p,x,y-u*.20,u*.54,'#f2ffff',f.life*.78,'ward-contact');
      if(!calm)sparks(p,x,y-u*.20,r,age,f.id,'#f1fff5',5,'ward-contact-spark');
    }else{
      const duration=f.kind==='fireImpact'?.50:f.kind==='commanderImpact'?.50:.40,phase=seconds/duration;
      const tone=f.kind==='commanderImpact'?'#ffbc6b':'#ffd28b';
      if(phase<1){
        const spread=r*(.18+.82*Math.sqrt(phase));
        ring(p,x,y,spread,u*.14*(1-phase)+u*.035,tone,(1-phase)*.52,'impact-ring');
        flare(p,x,y-u*.12,r*(.7+phase*.6),'#ffe5ad',(1-phase)*.45,'impact-core');
      }
      if(!calm&&seconds<.75)sparks(p,x,y,r,seconds/.75,f.id,'#ffc379',f.kind==='fireImpact'?7:5,'impact-ember');
    }
  }
}
export function drawNightFieldBursts(p:NativePaint,c:NightEffectCamera,run:NightWatch,calm:boolean){
  const u=c.ppu;
  p.beginAtlasBatch(true);visualLights(p,c,run,calm);
  for(const effect of run.fx){
    const x=c.x(effect.x),y=c.y(effect.y),r=effect.radius*u;
    if(!c.visible(x,y,r))continue;
    const life=effect.life,age=1-life;
    // Combat scars/bursts keep their original damage pool; cosmetic ground marks own their visuals.
    if(effect.kind==='scar'||effect.kind==='arrowBurst')continue;
    if(effect.kind==='upgrade'){
      const tone=run.buffText.includes('弩')?'#8be9ff':run.buffText.includes('天火')?'#ff9e58':run.buffText.includes('旋刃')?'#80f4cf':run.buffText.includes('阵')?'#d6adff':'#fff3b5';
      ring(p,x,y,u*(.4+age*2.4),u*.16,tone,life*.7,'acquire-impact-ring');
      energy(p,'f2_hitFlash',x,y-u*1.1,u*1.35,u*4,0,tone,life*.32*(calm?.75:1),'upgrade-beam');
      flare(p,x,y,r*(.3+age*.6),'#ffe7a4',life*.55,'upgrade-burst');
      for(let i=0;i<4;i++){
        const angle=i*TAU/4+age,travel=u*(.45+age*1.5);
        energy(p,'f2_spearWave',x+Math.cos(angle)*travel,y+Math.sin(angle)*travel*.6-u*age,u*.2,u*.65,0,'#fff4c0',life*.7,'upgrade-spark');
      }
    }else{
      const tone=effect.kind==='wind'?'#80ffe2':effect.kind==='star'?'#d1b0ff':effect.kind==='shield'?'#ffe6a4':'#ffac5e';
      const spread=r*(.22+age*.78),alpha=life*.50;
      energy(p,'f2_muzzleFlash',x,y,spread*2,spread*1.40,0,tone,alpha*.35,'field-pulse');
      for(let i=0;i<3;i++){
        const angle=i*TAU/3+(calm?0:age*1.2);
        crescent(p,x,y,spread,angle,life,2,'field-burst');
      }
    }
  }
  p.endAtlasBatch();
}

/** Rescue flags, loot and the wooden ox use the same world/camera projection as combat. */
export function drawNightObjectives(p:NativePaint,c:NightEffectCamera,run:NightWatch,calm:boolean){
 const u=c.ppu;
 p.beginAtlasBatch();
 for(const q of run.rescues){
  if(q.rescued)continue;const x=c.x(q.x),y=c.y(q.y);if(!c.visible(x,y,u*3))continue;
  p.drawShadow(x,y,u*1.6);
  p.frame('g_warBanner',x,y,u*1.8,{tint:'#ffe29a',role:'rescue-flag'});
 }
 for(const crate of run.lootCrates){
  const x=c.x(crate.x),y=c.y(crate.y);if(!c.visible(x,y,u*2))continue;
  p.drawShadow(x,y,u*.8);
   p.frame('g_tr_yuxi',x,y-u*.16,u*.84,{center:true,tint:'#fff1bb',role:'loot-crate'});
 }
 if(run.muniu?.active){
  const ox=run.muniu,x=c.x(c.wx(ox)),y=c.y(c.wy(ox));
  if(c.visible(x,y,u*1.2))p.frame('g_tr_muniu',x,y,u*.85,{center:true,role:'treasure-muniu'});
 }
 p.endAtlasBatch();p.beginAtlasBatch(true);
 for(const q of run.rescues){
  if(q.rescued)continue;const x=c.x(q.x),y=c.y(q.y);if(!c.visible(x,y,u*3))continue;
  ring(p,x,y,u*2.2,u*.075,'#ffda79',.45,'rescue-ring');
  const pulse=calm?1:.85+.15*Math.sin(run.elapsed*3);
  p.drawGlow(x,y,u*1.65*pulse,u*.9*pulse,'#ffcc64',.18,'rescue-glow');
  if(q.progress>0)ring(p,x,y,u*(.5+1.7*q.progress/2.2),u*.12,'#fff2b5',.75,'rescue-progress');
 }
 for(const crate of run.lootCrates){
  const x=c.x(crate.x),y=c.y(crate.y);if(!c.visible(x,y,u*3))continue;
  const pulse=calm?1:.85+.15*Math.sin(run.elapsed*4+crate.id);
   energy(p,'f2_hitFlash',x,y-u*1.1,u*.58,u*3.1,0,'#ffd477',.50*pulse,'loot-beacon');
  ring(p,x,y,u*.65,u*.06,'#ffdf89',.55,'loot-magnet-hint');
   ring(p,x,y,u*.95*pulse,u*.045,'#eabd60',calm?.23:.30,'loot-outer-ring');
  flare(p,x,y-u*.15,u*.78,'#fff3aa',.55*pulse,'loot-glint');
 }
 p.endAtlasBatch();
}
