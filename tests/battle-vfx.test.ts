import test from 'node:test';
import assert from 'node:assert/strict';
import {
 drawAmbientParticles,
 drawHeroAura,
 drawImpactSparks,
 drawMomentumSpeedLines,
 drawCinemaBanner,
 VfxPaint
} from '../assets/scripts/formal/BattleVfx';
import {createBattle} from '../assets/scripts/formal/battle';
import {FormalStore} from '../assets/scripts/formal/store';
import {MANIFEST} from '../assets/scripts/formal/manifest';

function vfxSurface(){
 const paths:{x:number;y:number}[]=[];
 const texts:{text:string;x:number;y:number}[]=[];
 const frames:{key:string;x:number;y:number;h:number}[]=[];
 const stack:any[]=[];
 let drawCalls=0;
 const p:VfxPaint={
  globalAlpha:1,globalCompositeOperation:'source-over',fillStyle:'#fff',strokeStyle:'#fff',
  lineWidth:1,lineCap:'round',font:'600 14px sans-serif',textAlign:'left',textBaseline:'middle',
  save(){stack.push({globalAlpha:p.globalAlpha,fillStyle:p.fillStyle,strokeStyle:p.strokeStyle,lineWidth:p.lineWidth,font:p.font});},
  restore(){assert.ok(stack.length>0);Object.assign(p,stack.pop());},
  beginPath(){},closePath(){},
  moveTo(x,y){paths.push({x,y});},lineTo(x,y){paths.push({x,y});},
  arc(x,y,r){paths.push({x:x-r,y:y-r},{x:x+r,y:y+r});},
  ellipse(x,y,rx,ry){paths.push({x:x-rx,y:y-ry},{x:x+rx,y:y+ry});},
  fill(){drawCalls++;},stroke(){drawCalls++;},
  fillRect(x,y,w,h){drawCalls++;paths.push({x,y},{x:x+w,y:y+h});},
  strokeRect(x,y,w,h){drawCalls++;paths.push({x,y},{x:x+w,y:y+h});},
  strokeText(text,x,y){drawCalls++;texts.push({text,x,y});},
  fillText(text,x,y){drawCalls++;texts.push({text,x,y});},
  frame(key,x,y,h){drawCalls++;assert.ok(MANIFEST.frames[key],'missing frame '+key);frames.push({key,x,y,h});}
 };
 return {p,paths,texts,frames,get drawCalls(){return drawCalls;},get depth(){return stack.length;}};
}

test('BattleVfx: ambient particles, hero aura, sparks, and speed lines stay bounded and restore state',()=>{
 for(const W of [360,390,430]){
  const H=844;
  const s1=vfxSurface();
  drawAmbientParticles(s1.p,{W,H,P0:150,heroX:0.2,heroY:680,t:2.4,dist:18,speed:3,burst:true,hasBoss:true,reducedMotion:false});
  assert.equal(s1.depth,0);assert.ok(s1.drawCalls<=3);
  assert.ok(s1.paths.every(pt=>Number.isFinite(pt.x)&&Number.isFinite(pt.y)));

  const s1r=vfxSurface();
  drawAmbientParticles(s1r.p,{W,H,P0:150,heroX:0.2,heroY:680,t:2.4,dist:18,speed:3,burst:true,hasBoss:true,reducedMotion:true});
  assert.equal(s1r.depth,0);assert.ok(s1r.drawCalls<=2);

  const s2=vfxSurface();
  drawHeroAura(s2.p,{x:W/2,y:680,ringW:42,ringH:13,t:1.5,burst:true,resonanceState:'on',heroV:2.5,reducedMotion:false});
  assert.equal(s2.depth,0);assert.ok(s2.drawCalls>=3&&s2.drawCalls<=6);

  const s3=vfxSurface();
  drawImpactSparks(s3.p,[
   {x:-0.2,z:4,age:0.08,life:0.25,color:'#FFD782',crit:true,seed:1.7},
   {x:0.3,z:6,age:0.12,life:0.22,color:'#91D8E8',crit:false,seed:3.1}
  ],(x,z)=>({x:W/2+x*160,y:400-z*12,s:Math.max(0.3,1-z*0.04)}),180);
  assert.equal(s3.depth,0);assert.equal(s3.drawCalls,3);

  const s4=vfxSurface();
  drawMomentumSpeedLines(s4.p,{W,H,t:3.1,reducedMotion:false});
  assert.equal(s4.depth,0);assert.equal(s4.drawCalls,1);
  const s4r=vfxSurface();
  drawMomentumSpeedLines(s4r.p,{W,H,t:3.1,reducedMotion:true});
  assert.equal(s4r.drawCalls,0);
 }
});

test('BattleVfx: cinema banner renders portrait safely, expires cleanly, and bounds draw calls',()=>{
 for(const W of [360,390,430]){
  const d=vfxSurface();
  drawCinemaBanner(d.p,{W,y:210,age:0.35,life:1.7,kind:'boss',title:'敌将 · 张角',subtitle:'太平道 · 迎战',portraitKey:'g_portrait_jiao',reducedMotion:false});
  assert.equal(d.depth,0);
  assert.ok(d.texts.some(t=>t.text.includes('张角')));
  assert.ok(d.frames.some(f=>f.key==='g_portrait_jiao'));
  assert.ok(d.drawCalls<=12);
 }
 const expired=vfxSurface();
 drawCinemaBanner(expired.p,{W:390,y:210,age:1.7,life:1.7,kind:'burst',title:'破阵爆发',subtitle:'威力 +18%'});
 assert.equal(expired.drawCalls,0);
});

test('BattleVfx: battle integration preserves deterministic combat snapshot across 300 ticks',()=>{
 const run=()=>{
  const store=new FormalStore({getItem:()=>null,setItem:()=>{}});
  const b=createBattle({chapter:0,lineup:store.loadout(),renderer:null,seed:71});
  for(let i=0;i<300;i++){
   if(i%30===0)b.move(i%60===0?0.35:-0.35);
   b.step();
  }
  const snap=b.snapshot();
  return {troops:snap.troops,dist:snap.dist,x:snap.x,damage:snap.totals.damage,boss:snap.boss?{hp:snap.boss.hp,phase:snap.boss.phase}:null};
 };
 assert.deepEqual(run(),run());
});
