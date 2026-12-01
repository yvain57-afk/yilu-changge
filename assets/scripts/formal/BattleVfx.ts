import {MANIFEST} from './manifest';

/** Structural Canvas-like surface compatible with NativePaint and isolated unit-test stubs. */
export interface VfxPaint {
 globalAlpha:number; globalCompositeOperation:string; fillStyle:any; strokeStyle:any;
 lineWidth:number; lineCap:string; font:string; textAlign:string; textBaseline:string;
 save():void; restore():void; beginPath():void; closePath():void;
 moveTo(x:number,y:number):void; lineTo(x:number,y:number):void;
 arc(x:number,y:number,r:number,a:number,b:number):void;
 ellipse(x:number,y:number,rx:number,ry:number,rotation:number,a:number,b:number):void;
 fill():void; stroke():void; fillRect(x:number,y:number,w:number,h:number):void;
 strokeRect?(x:number,y:number,w:number,h:number):void;
 strokeText?(text:string,x:number,y:number):void;
 fillText(text:string,x:number,y:number,fontFamily?:string):void;
 frame(key:string,x:number,y:number,h:number,options?:any):unknown;
}

export interface SparkEffect {
 x:number;
 z:number;
 age:number;
 life:number;
 color:string;
 crit:boolean;
 seed:number;
}

export interface CinemaBannerOptions {
 W:number;
 y:number;
 age:number;
 life:number;
 kind:'burst'|'boss'|'support'|'streak';
 title:string;
 subtitle:string;
 portraitKey?:string|null;
 accentColor?:string;
 reducedMotion?:boolean;
}

const SERIF='"Source Han Serif SC","Songti SC","STSong",serif';
const SANS='"PingFang SC","Source Han Sans SC",sans-serif';
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
const easeOutBack=(t:number)=>{const c1=1.70158,c3=c1+1,u=clamp(t,0,1)-1;return 1+c3*u*u*u+c1*u*u;};

/**
 * Battlefield ambient embers/dust and marching foot dust.
 * Deterministic positioning (no RNG calls) batched into 2-3 draw calls.
 */
export function drawAmbientParticles(
 ctx:VfxPaint,
 o:{W:number;H:number;P0:number;heroX:number;heroY:number;t:number;dist:number;speed:number;burst:boolean;hasBoss:boolean;reducedMotion?:boolean}
):void {
 if(!Number.isFinite(o.W)||!Number.isFinite(o.H)||o.W<120||o.H<200)return;
 const intense=o.burst||o.hasBoss;
 const count=o.reducedMotion?6:14;
 const spanH=Math.max(80,o.H-o.P0);
 ctx.save();
 // Layer 1: Soft outer ember halo (batched)
 ctx.fillStyle=intense?'rgba(255,148,68,.24)':'rgba(246,216,144,.18)';
 ctx.beginPath();
 for(let i=0;i<count;i++){
  const phase=(i*0.371)%1;
  const speedMul=o.reducedMotion?0:(intense?0.24:0.11)*(0.75+(i%4)*0.18);
  const progress=(phase+o.t*speedMul)%1;
  const px=o.W*((0.08+(i*0.193)%0.84)+(o.reducedMotion?0:Math.sin(o.t*0.9+i*1.7)*0.035));
  const py=o.H-progress*spanH;
  if(py<o.P0||py>o.H)continue;
  const r=intense?(3.2+(i%3)*1.1):(2.3+(i%3)*0.8);
  ctx.moveTo(px+r,py);
  ctx.ellipse(px,py,r,r*(intense?0.72:0.88),0,0,Math.PI*2);
 }
 ctx.fill();

 // Layer 2: Bright ember core (batched)
 ctx.fillStyle=intense?'rgba(255,240,184,.72)':'rgba(255,238,192,.48)';
 ctx.beginPath();
 for(let i=0;i<count;i++){
  const phase=(i*0.371)%1;
  const speedMul=o.reducedMotion?0:(intense?0.24:0.11)*(0.75+(i%4)*0.18);
  const progress=(phase+o.t*speedMul)%1;
  const px=o.W*((0.08+(i*0.193)%0.84)+(o.reducedMotion?0:Math.sin(o.t*0.9+i*1.7)*0.035));
  const py=o.H-progress*spanH;
  if(py<o.P0||py>o.H)continue;
  const r=intense?1.35:1.0;
  ctx.moveTo(px+r,py);
  ctx.ellipse(px,py,r,r,0,0,Math.PI*2);
 }
 ctx.fill();

 // Layer 3: Lightweight marching dust puffs behind the hero & formation
 if(o.speed>0.1&&!o.reducedMotion){
  const baseX=o.W/2+o.heroX*Math.min(180,o.W*0.42);
  ctx.fillStyle='rgba(222,202,166,.16)';
  ctx.beginPath();
  for(let i=0;i<5;i++){
   const k=((o.dist*0.75+i*0.2)%1);
   const dx=Math.sin(i*2.3+o.t*2.1)*(14+i*11);
   const px=baseX+dx;
   const py=o.heroY+6+k*34;
   const rx=(10+k*13)*(1-k*0.35);
   const ry=(3.5+k*3.2)*(1-k*0.3);
   if(rx<=0.5||ry<=0.5)continue;
   ctx.moveTo(px+rx,py);
   ctx.ellipse(px,py,rx,ry,0,0,Math.PI*2);
  }
  ctx.fill();
 }
 ctx.restore();
}

/**
 * Hero tactical ground aura with rotating segments, resonance ring, burst glow,
 * and high-speed lateral dash wind streaks.
 */
export function drawHeroAura(
 ctx:VfxPaint,
 o:{x:number;y:number;ringW:number;ringH:number;t:number;burst:boolean;resonanceState:'none'|'on'|'pact'|'off';heroV:number;tier?:number;haste?:boolean;reducedMotion?:boolean}
):void {
 if(!Number.isFinite(o.x)||!Number.isFinite(o.y)||o.ringW<=0||o.ringH<=0)return;
 const pulse=o.reducedMotion?0.85:0.78+0.22*Math.sin(o.t*6);
 const angleBase=o.reducedMotion?0.2:o.t*1.1;
 ctx.save();

 // Soft ground fill
 ctx.fillStyle=o.burst?'rgba(246,162,74,.20)':'rgba(64,208,177,.14)';
 ctx.beginPath();
 ctx.ellipse(o.x,o.y,o.ringW,o.ringH,0,0,Math.PI*2);
 ctx.fill();

 // Outer aura ring
 ctx.strokeStyle=o.burst?`rgba(255,190,94,${0.56*pulse})`:'rgba(81,207,178,.42)';
 ctx.lineWidth=o.burst?4.5:3.5;
 ctx.stroke();

 // Rotating 4-arc tactical ring (+ tier 3 outer ticks batched in same path = 0 extra draw calls)
 ctx.strokeStyle=o.burst?'rgba(255,238,176,.95)':'rgba(249,224,153,.90)';
 ctx.lineWidth=1.5;
 ctx.beginPath();
 for(let i=0;i<4;i++){
  const a0=angleBase+i*(Math.PI/2)+0.16;
  const a1=a0+Math.PI/2-0.38;
  ctx.moveTo(o.x+Math.cos(a0)*o.ringW*0.86,o.y+Math.sin(a0)*o.ringH*0.86);
  ctx.ellipse(o.x,o.y,o.ringW*0.86,o.ringH*0.86,0,a0,a1);
  if((o.tier||1)>=3){
   const am=angleBase+i*(Math.PI/2);
   ctx.moveTo(o.x+Math.cos(am)*o.ringW*0.92,o.y+Math.sin(am)*o.ringH*0.92);
   ctx.lineTo(o.x+Math.cos(am)*o.ringW*1.04,o.y+Math.sin(am)*o.ringH*1.04);
  }
 }
 ctx.stroke();

 // Resonance or burst outer accent ring
 if(o.resonanceState==='on'||o.resonanceState==='pact'||o.burst){
  const rx=o.ringW*(o.burst?1.16:1.10);
  const ry=o.ringH*(o.burst?1.16:1.10);
  ctx.strokeStyle=o.burst?`rgba(255,112,56,${0.65*pulse})`:'rgba(246,214,132,.52)';
  ctx.lineWidth=o.burst?2.2:1.4;
  ctx.beginPath();
  ctx.ellipse(o.x,o.y,rx,ry,0,0,Math.PI*2);
  ctx.stroke();
 }

 // High-speed lateral dash wind streaks or raid haste aura streaks
 if((Math.abs(o.heroV)>1.2||o.haste)&&!o.reducedMotion){
  const dir=Math.sign(o.heroV)||1;
  const len=Math.min(48,18+Math.abs(o.heroV)*8+(o.haste?10:0));
  ctx.strokeStyle=o.burst?'rgba(255,224,148,.62)':o.haste?'rgba(120,238,219,.66)':'rgba(150,232,245,.52)';
  ctx.lineWidth=1.8;
  ctx.lineCap='round';
  ctx.beginPath();
  for(let i=0;i<2;i++){
   const sy=o.y-14-i*15;
   const sx=o.x-dir*(o.ringW*0.55+i*5);
   ctx.moveTo(sx,sy);
   ctx.lineTo(sx-dir*len*(1-i*0.22),sy+1.5);
  }
  ctx.stroke();
 }
 ctx.restore();
}

/**
 * Multi-layer hit sparks & crossed slash streaks batched across all active impacts (3 draw calls total).
 */
export function drawImpactSparks(
 ctx:VfxPaint,
 sparks:SparkEffect[],
 projFn:(x:number,z:number)=>{x:number;y:number;s:number},
 ppu:number
):void {
 if(!sparks.length)return;
 const items:{px:number;py:number;s:number;k:number;crit:boolean;seed:number;color:string}[]=[];
 for(const sp of sparks){
  if(!(sp.life>0)||!Number.isFinite(sp.age)||sp.age<0||sp.age>=sp.life)continue;
  const p=projFn(sp.x,sp.z);
  if(!Number.isFinite(p.x)||!Number.isFinite(p.y)||!Number.isFinite(p.s))continue;
  items.push({px:p.x,py:p.y-0.22*ppu*p.s,s:clamp(p.s,0.25,1.4),k:sp.age/sp.life,crit:sp.crit,seed:sp.seed,color:sp.color||'#FFE0A3'});
 }
 if(!items.length)return;

 ctx.save();
 ctx.lineCap='round';

 // Pass 1: Outer colored slash halo + shockwave ring
 ctx.strokeStyle=items[items.length-1].color;
 ctx.lineWidth=4.5;
 ctx.globalAlpha=0.45;
 ctx.beginPath();
 for(const it of items){
  const alphaScale=1-it.k;
  const len=(it.crit?22:14)*it.s*(0.65+it.k*0.5)*alphaScale;
  if(len<1)continue;
  const a=(it.seed%3.14)*0.6+0.35;
  const ca=Math.cos(a),sa=Math.sin(a);
  ctx.moveTo(it.px-ca*len,it.py-sa*len);
  ctx.lineTo(it.px+ca*len,it.py+sa*len);
  const rx=(10+18*it.k)*it.s*(it.crit?1.25:0.9);
  const ry=rx*0.46;
  ctx.moveTo(it.px+rx,it.py);
  ctx.ellipse(it.px,it.py,rx,ry,0,0,Math.PI*2);
 }
 ctx.stroke();

 // Pass 2: Bright white crossed slash core
 ctx.strokeStyle='#FFF8E2';
 ctx.lineWidth=1.8;
 ctx.globalAlpha=0.88;
 ctx.beginPath();
 for(const it of items){
  const alphaScale=1-it.k;
  const len=(it.crit?18:11)*it.s*(0.7+it.k*0.4)*alphaScale;
  if(len<1)continue;
  const a=(it.seed%3.14)*0.6+0.35;
  const ca=Math.cos(a),sa=Math.sin(a);
  ctx.moveTo(it.px-ca*len,it.py-sa*len);
  ctx.lineTo(it.px+ca*len,it.py+sa*len);
  if(it.crit){
   const b=a+Math.PI*0.45,cb=Math.cos(b),sb=Math.sin(b);
   ctx.moveTo(it.px-cb*len*0.8,it.py-sb*len*0.8);
   ctx.lineTo(it.px+cb*len*0.8,it.py+sb*len*0.8);
  }
 }
 ctx.stroke();

 // Pass 3: Deterministic radial spark streaks
 ctx.strokeStyle='#FFD782';
 ctx.lineWidth=1.5;
 ctx.globalAlpha=0.82;
 ctx.beginPath();
 for(const it of items){
  const fade=1-it.k;
  if(fade<=0.08)continue;
  for(let i=0;i<4;i++){
   const theta=it.seed+i*(Math.PI/2)+0.3;
   const dist=(6+it.k*24)*it.s*(it.crit?1.25:1);
   const sx=it.px+Math.cos(theta)*dist;
   const sy=it.py+Math.sin(theta)*dist*0.72+it.k*it.k*10*it.s;
   const tail=5*it.s*fade;
   ctx.moveTo(sx,sy);
   ctx.lineTo(sx-Math.cos(theta)*tail,sy-Math.sin(theta)*tail*0.72);
  }
 }
 ctx.stroke();
 ctx.restore();
}

/**
 * Edge golden speed lines during Momentum Burst. Suppressed under reducedMotion.
 */
export function drawMomentumSpeedLines(
 ctx:VfxPaint,
 o:{W:number;H:number;t:number;reducedMotion?:boolean}
):void {
 if(o.reducedMotion||!Number.isFinite(o.W)||!Number.isFinite(o.H)||o.W<160)return;
 const margin=o.W*0.13;
 ctx.save();
 ctx.strokeStyle='rgba(255,222,138,.42)';
 ctx.lineWidth=1.6;
 ctx.lineCap='round';
 ctx.beginPath();
 for(let i=0;i<8;i++){
  const right=i%2===1;
  const idx=Math.floor(i/2);
  const progress=((o.t*2.4+idx*0.25)%1);
  const y0=o.H*0.16+progress*o.H*0.72;
  const len=28+(idx%2)*18;
  const xOuter=right?o.W-(4+idx*6):(4+idx*6);
  const xInner=right?Math.max(o.W-margin,xOuter-8):Math.min(margin,xOuter+8);
  ctx.moveTo(xOuter,y0);
  ctx.lineTo(xInner,y0+len);
 }
 ctx.stroke();
 ctx.restore();
}

/**
 * Honor-of-Kings-inspired tactical highlight banner for Burst, Boss entry, Support, and Kill Streaks.
 */
export function drawCinemaBanner(ctx:VfxPaint,o:CinemaBannerOptions):void {
 if(!(o.life>0)||!Number.isFinite(o.age)||o.age<0||o.age>=o.life||o.W<180)return;
 const inK=clamp(o.age/0.16,0,1);
 const outK=clamp((o.life-o.age)/0.28,0,1);
 const alpha=Math.min(inK,outK);
 if(alpha<=0.01)return;

 const w=Math.min(o.W-28,332),h=56,skew=14;
 const slideX=o.reducedMotion?0:(1-easeOutBack(inK))*(-o.W*0.35);
 const bx=(o.W-w)/2+slideX,by=o.y;
 const accent=o.accentColor||(o.kind==='boss'?'#E85B48':o.kind==='support'?'#6CE0C6':'#F7B94B');
 const hasPortrait=!!(o.portraitKey&&MANIFEST.frames[o.portraitKey]);

 ctx.save();
 ctx.globalAlpha*=alpha;

 // Background speed beams
 ctx.fillStyle=o.kind==='boss'?'rgba(232,91,72,.20)':'rgba(247,185,75,.18)';
 ctx.beginPath();
 ctx.moveTo(0,by+12);ctx.lineTo(o.W,by+4);ctx.lineTo(o.W,by+16);ctx.lineTo(0,by+24);ctx.closePath();
 ctx.moveTo(0,by+38);ctx.lineTo(o.W,by+32);ctx.lineTo(o.W,by+40);ctx.lineTo(0,by+46);ctx.closePath();
 ctx.fill();

 // Main chamfered/skewed dark ink ribbon
 ctx.beginPath();
 ctx.moveTo(bx+skew,by);
 ctx.lineTo(bx+w,by);
 ctx.lineTo(bx+w-skew,by+h);
 ctx.lineTo(bx,by+h);
 ctx.closePath();
 ctx.fillStyle=o.kind==='boss'?'rgba(34,12,14,.92)':'rgba(12,24,38,.92)';
 ctx.fill();
 ctx.strokeStyle=accent;
 ctx.lineWidth=1.5;
 ctx.stroke();

 // Top bright highlight line + left accent energy slash
 ctx.fillStyle='rgba(255,244,204,.65)';
 ctx.fillRect(bx+skew+4,by+1.5,w-skew-12,1.5);
 ctx.fillStyle=accent;
 ctx.beginPath();
 ctx.moveTo(bx+skew+4,by+4);ctx.lineTo(bx+skew+18,by+4);ctx.lineTo(bx+10,by+h-4);ctx.lineTo(bx+4,by+h-4);ctx.closePath();
 ctx.fill();

 // Left badge / portrait slot
 const slotX=bx+skew+12,slotY=by+7,slotS=42;
 ctx.fillStyle='rgba(8,16,26,.88)';
 ctx.fillRect(slotX,slotY,slotS,slotS);
 ctx.strokeStyle='#F1D9A0';
 ctx.lineWidth=1.2;
 ctx.strokeRect?.(slotX+0.5,slotY+0.5,slotS-1,slotS-1);
 if(hasPortrait){
  const f=MANIFEST.frames[o.portraitKey!];
  const sc=Math.min((slotS-6)/f.r[2],(slotS-6)/f.r[3]);
  ctx.frame(o.portraitKey!,slotX+slotS/2,slotY+slotS/2,f.r[3]*sc,{center:true,role:'cinema_portrait',actorId:o.portraitKey});
 }else{
  const cx=slotX+slotS/2,cy=slotY+slotS/2;
  ctx.fillStyle=o.kind==='boss'?'#B23A2B':'#B87B24';
  ctx.beginPath();
  ctx.moveTo(cx,cy-14);ctx.lineTo(cx+14,cy);ctx.lineTo(cx,cy+14);ctx.lineTo(cx-14,cy);ctx.closePath();
  ctx.fill();
  const mark=o.kind==='boss'?'敌':o.kind==='support'?'援':o.kind==='streak'?'斩':'破';
  ctx.font=`900 18px ${SERIF}`;
  ctx.fillStyle='#FFF4D4';
  ctx.textAlign='center';
  ctx.textBaseline='middle';
  ctx.fillText(mark,cx,cy+1,SERIF);
 }

 // Title & subtitle
 const tx=slotX+slotS+12;
 ctx.textAlign='left';
 ctx.textBaseline='middle';
 ctx.font=`900 18px ${SERIF}`;
 if(ctx.strokeText){
  ctx.strokeStyle='rgba(12,10,8,.88)';
  ctx.lineWidth=3;
  ctx.strokeText(o.title,tx,by+21);
 }
 ctx.fillStyle='#FFF2C6';
 ctx.fillText(o.title,tx,by+21,SERIF);

 ctx.font=`600 11px ${SANS}`;
 ctx.fillStyle=o.kind==='boss'?'#FFB8A6':o.kind==='support'?'#B6F5E4':'#F6DCA0';
 ctx.fillText(o.subtitle,tx,by+41,SANS);

 ctx.restore();
}

/**
 * Commercial-grade crimson-gold energy corridor telegraph for Boss attacks,
 * replacing crude dashed red boxes.
 */
export function drawBossEnergyTelegraph(
 ctx:VfxPaint,
 o:{
  bands:[number,number][];
  proj:(x:number,z:number)=>{x:number;y:number;s:number};
  zA:number;
  zB:number;
  phase:string;
  progress:number;
  t:number;
  bossPt:number;
  bossPos:{x:number;y:number};
  bossUnit:number;
  reducedMotion?:boolean;
 }
):void {
 ctx.save();
 const isStrike=o.phase==='strike';
 if(o.phase==='warn'||isStrike){
  const k=clamp(o.progress,0,1);
  const pulse=o.reducedMotion?0.85:(0.78+0.22*Math.sin(o.t*12));
  for(const [l,r] of o.bands){
   const A=o.proj(l,o.zA),B=o.proj(r,o.zA),C=o.proj(r,o.zB),D=o.proj(l,o.zB);
   const mxA=(A.x+B.x)/2,myA=(A.y+B.y)/2,mxB=(C.x+D.x)/2,myB=(C.y+D.y)/2;
   const halfA=Math.abs(B.x-A.x)/2,halfB=Math.abs(C.x-D.x)/2;

   // Outer soft crimson energy corridor
   ctx.fillStyle=isStrike?`rgba(232,74,48,${0.36*pulse})`:`rgba(186,44,32,${0.18*pulse})`;
   ctx.beginPath();
   ctx.moveTo(A.x,A.y);ctx.lineTo(B.x,B.y);ctx.lineTo(C.x,C.y);ctx.lineTo(D.x,D.y);
   ctx.closePath();ctx.fill();

   // Inner hot core corridor
   ctx.fillStyle=isStrike?`rgba(255,158,88,${0.34*pulse})`:`rgba(240,120,56,${0.14*pulse})`;
   ctx.beginPath();
   ctx.moveTo(mxA-halfA*0.62,myA);ctx.lineTo(mxA+halfA*0.62,myA);
   ctx.lineTo(mxB+halfB*0.62,myB);ctx.lineTo(mxB-halfB*0.62,myB);
   ctx.closePath();ctx.fill();

   // Crisp golden-crimson energy edge rails (no dashed box)
   ctx.strokeStyle=isStrike?'rgba(255,232,172,.92)':`rgba(246,162,92,${0.68*pulse})`;
   ctx.lineWidth=isStrike?2.2:1.5;
   ctx.beginPath();
   ctx.moveTo(A.x,A.y);ctx.lineTo(D.x,D.y);
   ctx.moveTo(B.x,B.y);ctx.lineTo(C.x,C.y);
   ctx.stroke();

   // Flowing chevron energy waves inside corridor
   ctx.strokeStyle=isStrike?'rgba(255,244,210,.88)':`rgba(255,212,138,${0.56*pulse})`;
   ctx.lineWidth=1.6;
   ctx.beginPath();
   const flow=o.reducedMotion?0.5:(o.t*1.6)%1;
   for(let i=0;i<3;i++){
    const f=(flow+i/3)%1;
    const z0=o.zA+(o.zB-o.zA)*f;
    const zTip=Math.max(o.zB,z0-1.1);
    const pL=o.proj(l+(r-l)*0.18,z0),pR=o.proj(r-(r-l)*0.18,z0),pTip=o.proj((l+r)/2,zTip);
    ctx.moveTo(pL.x,pL.y);ctx.lineTo(pTip.x,pTip.y);ctx.lineTo(pR.x,pR.y);
   }
   ctx.stroke();

   // Advancing impact front line during charge
   if(o.phase==='warn'){
    const zc=o.zA+(o.zB-o.zA)*k;
    const E=o.proj(l,zc),F=o.proj(r,zc);
    ctx.strokeStyle='rgba(255,108,68,.75)';ctx.lineWidth=4.5;
    ctx.beginPath();ctx.moveTo(E.x,E.y);ctx.lineTo(F.x,F.y);ctx.stroke();
    ctx.strokeStyle='#FFF4D4';ctx.lineWidth=1.8;
    ctx.beginPath();ctx.moveTo(E.x,E.y);ctx.lineTo(F.x,F.y);ctx.stroke();
   }
  }
  // Boss charging underfoot twin aura
  ctx.strokeStyle=isStrike?'rgba(255,140,86,.85)':`rgba(242,102,68,${0.55*pulse})`;
  ctx.lineWidth=2.4;
  ctx.beginPath();ctx.ellipse(o.bossPos.x,o.bossPos.y,o.bossUnit*0.64,o.bossUnit*0.21,0,0,Math.PI*2);ctx.stroke();
 }
 if(o.phase==='rec'){
  const pulse=o.reducedMotion?0.85:(0.65+0.35*Math.sin(o.bossPt*10));
  ctx.strokeStyle=`rgba(148,236,188,${0.85*pulse})`;
  ctx.lineWidth=3.2;
  ctx.beginPath();ctx.ellipse(o.bossPos.x,o.bossPos.y,o.bossUnit*0.60,o.bossUnit*0.21,0,0,Math.PI*2);ctx.stroke();
  ctx.strokeStyle='rgba(255,234,166,.92)';
  ctx.lineWidth=1.4;
  ctx.beginPath();ctx.ellipse(o.bossPos.x,o.bossPos.y,o.bossUnit*0.72,o.bossUnit*0.25,0,0,Math.PI*2);ctx.stroke();
 }
 ctx.restore();
}

export interface ActionSkillButtonSpec {
 cx:number;
 cy:number;
 r:number;
 label:string;
 glyph:string;
 progress:number;
 ready:boolean;
 active?:boolean;
 cooldown?:number;
 iconKey?:string|null;
 accentColor?:string;
 ticks?:number;
 filledTicks?:number;
 flashAge?:number;
}

/**
 * Sky-dropping lightning / flame / golden burst pillars for active skills (batched into 2-3 draw calls).
 */
export function drawSkyPillars(
 ctx:VfxPaint,
 o:{points:{x:number;y:number;s:number}[];age:number;life:number;style:'thunder'|'flame'|'burst';reducedMotion?:boolean}
):void {
 if(!(o.life>0)||o.age<0||o.age>=o.life||!o.points.length)return;
 const k=clamp(o.age/o.life,0,1),fade=1-k;
 ctx.save();
 ctx.globalCompositeOperation='lighter';

 // Pass 1: Outer vertical energy beams
 ctx.fillStyle=o.style==='flame'?`rgba(255,108,52,${0.34*fade})`:o.style==='burst'?`rgba(255,204,88,${0.34*fade})`:`rgba(126,204,255,${0.36*fade})`;
 ctx.beginPath();
 for(const pt of o.points){
  if(!Number.isFinite(pt.x)||!Number.isFinite(pt.y))continue;
  const s=clamp(pt.s||1,0.35,1.4);
  const hw=(7-4*k)*s,topY=pt.y-165*s;
  ctx.moveTo(pt.x-hw,topY);ctx.lineTo(pt.x+hw,topY);ctx.lineTo(pt.x+hw*1.2,pt.y);ctx.lineTo(pt.x-hw*1.2,pt.y);ctx.closePath();
 }
 ctx.fill();

 // Pass 2: Bright jagged core + ground impact ring
 ctx.strokeStyle='#FFF8E4';
 ctx.lineWidth=2.2;
 ctx.lineCap='round';
 ctx.beginPath();
 for(let idx=0;idx<o.points.length;idx++){
  const pt=o.points[idx];
  if(!Number.isFinite(pt.x)||!Number.isFinite(pt.y))continue;
  const s=clamp(pt.s||1,0.35,1.4),topY=pt.y-165*s,h=pt.y-topY;
  const zig=o.reducedMotion?0:((idx%2===0?1:-1)*9*s);
  ctx.moveTo(pt.x,topY);
  ctx.lineTo(pt.x+zig,topY+h*0.33);
  ctx.lineTo(pt.x-zig*0.8,topY+h*0.66);
  ctx.lineTo(pt.x,pt.y);
  const rx=(18+16*k)*s,ry=(6+5*k)*s;
  ctx.moveTo(pt.x+rx,pt.y);
  ctx.ellipse(pt.x,pt.y,rx,ry,0,0,Math.PI*2);
 }
 ctx.stroke();
 ctx.restore();
}

/**
 * Honor-of-Kings-style circular active skill buttons in the bottom-right corner.
 */
export function drawActionSkillButtons(
 ctx:VfxPaint,
 buttons:ActionSkillButtonSpec[],
 t:number,
 reducedMotion=false
):void {
 if(!buttons.length)return;
 const pulse=reducedMotion?1:(0.84+0.16*Math.sin(t*6));
 ctx.save();
 for(const b of buttons){
  if(!Number.isFinite(b.cx)||!Number.isFinite(b.cy)||b.r<=0)continue;
  const accent=b.accentColor||(b.active?'#FFD470':'#F4C86A');

  // Cast shockwave ring when recently triggered
  if(b.flashAge!==undefined&&b.flashAge>=0&&b.flashAge<0.38&&!reducedMotion){
   const fk=b.flashAge/0.38,fr=b.r+4+fk*18;
   ctx.strokeStyle=`rgba(255,243,196,${(1-fk)*0.85})`;
   ctx.lineWidth=2.6;
   ctx.beginPath();ctx.ellipse(b.cx,b.cy,fr,fr,0,0,Math.PI*2);ctx.stroke();
  }

  // Outer ready glow ring
  if(b.ready||b.active){
   ctx.strokeStyle=b.active?`rgba(255,212,112,${0.65*pulse})`:`rgba(244,200,106,${0.48*pulse})`;
   ctx.lineWidth=3.5;
   ctx.beginPath();ctx.ellipse(b.cx,b.cy,b.r+3.5,b.r+3.5,0,0,Math.PI*2);ctx.stroke();
  }

  // Dark ink circular base
  ctx.fillStyle=b.ready||b.active?'rgba(16,28,44,.92)':'rgba(12,20,30,.78)';
  ctx.beginPath();ctx.ellipse(b.cx,b.cy,b.r,b.r,0,0,Math.PI*2);ctx.fill();

  // Base rim
  ctx.strokeStyle=b.ready||b.active?accent:'rgba(148,162,174,.38)';
  ctx.lineWidth=1.5;
  ctx.beginPath();ctx.ellipse(b.cx,b.cy,b.r,b.r,0,0,Math.PI*2);ctx.stroke();

  // Charge / readiness arc
  const frac=clamp(b.progress,0,1);
  if(frac>0.02){
   ctx.strokeStyle=b.ready||b.active?'#FFF0B8':accent;
   ctx.lineWidth=2.8;
   ctx.lineCap='round';
   ctx.beginPath();
   ctx.ellipse(b.cx,b.cy,b.r-2.5,b.r-2.5,0,-Math.PI/2,-Math.PI/2+Math.PI*2*frac);
   ctx.stroke();
  }

  // Segmented radial charge ticks (e.g. 10 ticks for burst readiness)
  if(b.ticks&&b.ticks>0&&!b.active&&!(b.cooldown&&b.cooldown>0.05)){
   const lit=Math.min(b.ticks,b.filledTicks||0);
   if(lit>0){
    ctx.strokeStyle='#FFE89E';
    ctx.lineWidth=1.5;
    ctx.beginPath();
    for(let i=0;i<lit;i++){
     const ang=-Math.PI/2+(i/b.ticks)*Math.PI*2;
     ctx.moveTo(b.cx+Math.cos(ang)*(b.r-5.5),b.cy+Math.sin(ang)*(b.r-5.5));
     ctx.lineTo(b.cx+Math.cos(ang)*(b.r-1.5),b.cy+Math.sin(ang)*(b.r-1.5));
    }
    ctx.stroke();
   }
  }

  // Center icon or serif glyph
  const hasIcon=!!(b.iconKey&&MANIFEST.frames[b.iconKey]);
  if(hasIcon){
   const f=MANIFEST.frames[b.iconKey!];
   const side=b.r*1.12;
   const sc=Math.min(side/f.r[2],side/f.r[3]);
   ctx.frame(b.iconKey!,b.cx,b.cy-1,f.r[3]*sc,{center:true,alpha:b.ready||b.active?1:0.65,role:'skill_icon',actorId:b.iconKey});
  }else{
   ctx.font=`900 ${Math.round(b.r*0.62)}px ${SERIF}`;
   ctx.fillStyle=b.ready||b.active?'#FFF2C4':'#9AA6B0';
   ctx.textAlign='center';
   ctx.textBaseline='middle';
   ctx.fillText(b.glyph,b.cx,b.cy,SERIF);
  }

  // Cooldown numeric overlay when on cooldown
  if(b.cooldown&&b.cooldown>0.05){
   ctx.fillStyle='rgba(8,14,22,.56)';
   ctx.beginPath();ctx.ellipse(b.cx,b.cy,b.r-2,b.r-2,0,0,Math.PI*2);ctx.fill();
   ctx.font=`800 ${Math.round(b.r*0.52)}px ${SANS}`;
   ctx.fillStyle='#FFE8B2';
   ctx.textAlign='center';
   ctx.textBaseline='middle';
   ctx.fillText(String(Math.ceil(b.cooldown)),b.cx,b.cy,SANS);
  }

  // Label pill at bottom rim
  const lw=Math.max(38,b.r*1.5);
  const ly=b.cy+b.r-7;
  ctx.fillStyle='rgba(10,20,32,.92)';
  ctx.fillRect(b.cx-lw/2,ly-7,lw,14);
  ctx.strokeStyle=b.ready||b.active?'rgba(244,200,106,.75)':'rgba(130,144,158,.4)';
  ctx.lineWidth=1;
  ctx.strokeRect?.(b.cx-lw/2+0.5,ly-6.5,lw-1,13);
  ctx.font=`700 10px ${SANS}`;
  ctx.fillStyle=b.ready||b.active?'#FFE8A8':'#9AA8B2';
  ctx.textAlign='center';
  ctx.textBaseline='middle';
  ctx.fillText(b.label,b.cx,ly,SANS);
 }
 ctx.restore();
}
