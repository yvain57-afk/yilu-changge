import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {FIXED_STEP, NightWatch} from '../assets/scripts/formal/NightWatch';
import {NightWatchCompanion} from '../assets/scripts/formal/NightWatchCompanion';
import type {NightEnemy} from '../assets/scripts/formal/NightWatch';
import {MANIFEST} from '../assets/scripts/formal/manifest';
import {drawNightCrystals,drawNightFirefields,drawNightWeapons,drawNightCompanionBurst,drawNightFieldBursts} from '../assets/scripts/formal/NightWatchEffects';
import {runtime} from './native-paint-runtime';

function drill(){
  const g=new NightWatch(205,'spear',{companions:['zhao']});g.companions.push(new NightWatchCompanion('zhao'));g.enemies.length=0;g.wave=4;
  g.weapons.slash=g.weapons.bolt=g.weapons.fan=g.weapons.ward=0;g.wardBlades.length=0;
  return g;
}
function enemy(g:NightWatch,x:number,y:number,kind:NightEnemy['kind']='guard'){
  const e:NightEnemy={id:10000+g.enemies.length,x,y,prevX:x,prevY:y,kind,hp:10000,maxHp:10000,hit:0,windup:0};
  g.enemies.push(e);return e;
}
function until(g:NightWatch,predicate:()=>boolean,n=90){
  for(let i=0;i<n&&!predicate();i++)g.step(FIXED_STEP);
  assert.ok(predicate());
}

test('actual layered slash draws attenuate dense white cores, cap display reach and leave combat state unchanged',()=>{
  const {NativePaint,Node}=runtime(undefined,MANIFEST),p=new NativePaint(new Node());
  const g=drill(),records:{role:string;alpha:number;h:number}[]=[];
  p.frame=(_key:string,_x:number,_y:number,h:number,o:any={})=>{records.push({role:o.role,alpha:o.alpha,h});};
  const c={ppu:30,heroX:195,heroY:400,alpha:1,x:(x:number)=>195+x*30,y:(y:number)=>400-y*30,
    wx:(v:any)=>v.x,wy:(v:any)=>v.y,visible:()=>true};
  g.slashes.push({x:0,y:0,angle:0,radius:25,life:1,rank:13} as any);
  drawNightWeapons(p,c,g,false);const single=records.find(r=>r.role==='slash-core')!.alpha;
  for(let i=1;i<16;i++)g.slashes.push({...g.slashes[0],angle:i*Math.PI/8});
  const state=JSON.stringify(g);records.length=0;drawNightWeapons(p,c,g,false);
  const cores=records.filter(r=>r.role==='slash-core');assert.equal(cores.length,16);
  assert.ok(cores.every(r=>r.alpha<single*.45&&r.alpha>.15));
  assert.ok(records.filter(r=>r.role==='slash').every(r=>r.h<=30*7.2*1.24));
  assert.equal(JSON.stringify(g),state);p.destroy();
});

test('rank-three sword heat stays cosmetic; true blade contact and fire-arrow hits produce bounded hit events',()=>{
  const slash=drill();slash.weapons.slash=3;enemy(slash,0,2);
  until(slash,()=>slash.visualFx.some(f=>f.kind==='slashHeat'));
  assert.ok(!slash.fx.some(f=>f.kind==='scar'),'rank-three visual heat must not acquire rank-four damage');
  assert.equal(slash.cameraKickSerial,0);
  const ward=drill();ward.weapons.ward=4;ward.step(FIXED_STEP);
  assert.equal(ward.visualFx.length,0,'no collision means no contact spark');
  const blade=ward.wardBlades[0],e=enemy(ward,blade.x,blade.y);
  ward.step(FIXED_STEP);
  const contact=ward.visualFx.find(f=>f.kind==='wardSpark')!;
  assert.ok(contact&&Math.hypot(contact.x-e.x,contact.y-e.y)<.75);
  const bolt=drill();bolt.weapons.bolt=4;enemy(bolt,5,0);
  until(bolt,()=>bolt.visualFx.some(f=>f.kind==='arrowImpact'));
  assert.equal(bolt.cameraKickPower,3);
  assert.ok(bolt.cameraKickSerial>0);
});

test('skyfire retains a fading ground mark after the original 2.2-second damage zone expires',()=>{
  const g=drill();g.weapons.fan=4;enemy(g,0,5);
  until(g,()=>g.zones.length>0);
  const zone=g.zones[0],mark=g.visualFx.find(f=>f.kind==='fireImpact')!;
  assert.deepEqual([mark.x,mark.y,mark.radius],[zone.x,zone.y,zone.radius]);
  assert.equal(mark.duration,3.1);assert.equal(g.cameraKickPower,5);
  g.weapons.fan=0;g.enemies.length=0;
  for(let i=0;i<69;i++)g.step(FIXED_STEP);
  assert.equal(g.zones.length,0);assert.ok(g.visualFx.some(f=>f.kind==='fireImpact'&&f.life>0));
  for(let i=0;i<26;i++)g.step(FIXED_STEP);
  assert.ok(!g.visualFx.some(f=>f.kind==='fireImpact'));
});

test('real ultimate activation, fourth-rank slash and commander landing signal short coalesced camera impacts',()=>{
  const g=drill();g.companion!.charge=1;
  assert.ok(g.triggerAssist());assert.equal(g.cameraKickSerial,1);assert.equal(g.cameraKickPower,6);
  assert.equal(g.triggerAssist(),false);assert.equal(g.cameraKickSerial,1);
  const slash=drill();slash.weapons.slash=4;enemy(slash,0,2);
  until(slash,()=>slash.slashes.length>0);
  assert.equal(slash.slashes.length,4);assert.equal(slash.cameraKickSerial,1);assert.equal(slash.cameraKickPower,4);
  const boss=drill();enemy(boss,0,5,'boss');
  until(boss,()=>boss.bossAction==='recover');
  assert.equal(boss.cameraKickPower,6);assert.ok(boss.visualFx.some(f=>f.kind==='commanderImpact'));
  const before=boss.cameraKickSerial;boss.phase='upgrade';boss.step(1);
  assert.equal(boss.cameraKickSerial,before,'paused/draft time cannot generate impacts');
});

test('cosmetic queues never consume combat IDs, RNG, damage, drops or progression and remain capped at 32',()=>{
  const withFx=new NightWatch(87,'huaji',{companions:['lubu']}),withoutFx=new NightWatch(87,'huaji',{companions:['lubu']});
  (withoutFx as any).visual=()=>{};(withoutFx as any).kickCamera=()=>{};
  const state=(g:NightWatch)=>{
    const v=JSON.parse(JSON.stringify(g));
    for(const key of ['visualFx','visualSerial','cameraKickSerial','cameraKickPower','cameraKickUntil'])delete v[key];
    return v;
  };
  for(const g of [withFx,withoutFx]){
    for(const arm of ['slash','ward','bolt','fan'] as const)g.weapons[arm]=4;
    for(const f of ['force','vigor','tempo','magnet'] as const)g.formations[f]=4;
    g.player.hp=g.player.maxHp=100000;g.elapsed=174;g.wave=3;
  }
  let events=0;
  for(let i=0;i<900;i++){
    for(const g of [withFx,withoutFx]){
      if(g.phase==='upgrade')g.choose(g.choices[0].id);
      g.step(FIXED_STEP,Math.cos(i*.017),Math.sin(i*.017));
    }
    events=Math.max(events,withFx.visualFx.length);
    assert.ok(withFx.visualFx.length<=32);
    if(i%30===0)assert.deepEqual(state(withFx),state(withoutFx));
  }
  assert.ok(events>8,'the replay must exercise simultaneous effects');
  assert.deepEqual(state(withFx),state(withoutFx));
});

test('weapon highlights, continuous ribbons and lightning are pooled additive meshes while bodies, scorch and dash ghosts stay alpha',async()=>{
  const {NativePaint,Node,stats}=runtime(undefined,MANIFEST),p=new NativePaint(new Node());
  await Promise.all(Object.entries(MANIFEST.sheets).map(async([key,path])=>{
    const {width,height}=await sharp('assets/resources/'+path+'.png').metadata();
    NativePaint.textures[key]={isValid:true,width,height};
  }));
  const g=drill();g.weapons.ward=4;g.step(FIXED_STEP);g.weapons.slash=4;g.elapsed=12;
  g.slashes.push({id:1,x:0,y:0,radius:4.9,angle:0,rank:4,life:.8});
  for(let i=0;i<48;i++)g.projectiles.push({id:i,x:(i%8)-4,y:Math.floor(i/8)-3,prevX:(i%8)-4.1,prevY:Math.floor(i/8)-3,vx:16,vy:0,rank:4,ally:false,pierce:6,damage:14,fire:true,life:1,hitIds:[]});
  for(let i=0;i<32;i++)g.visualFx.push({id:i,kind:(['fireImpact','slashHeat','wardSpark','arrowImpact'] as const)[i%4],x:i%5-2,y:i%7-3,radius:2.5,angle:i*.5,power:4,life:.9,duration:1});
  g.zones.push({id:1,x:1,y:2,radius:3.6,life:2.1,tickTimer:.4,awakened:true,rank:4});
  g.orbs.push({id:1,x:1,y:1,tier:3,value:16,magnetized:true,prevX:.5,prevY:.5});
  const ally=g.companion!;ally.moving=20;ally.x=1;ally.prevX=.4;ally.y=ally.prevY=1;
  ally.fx.push({kind:'thunder',x:0,y:2,toX:0,toY:2,angle:0,radius:2,age:.14,duration:.6,ultimate:true});
  const c={ppu:36,heroX:195,heroY:400,alpha:.5,x:(x:number)=>195+x*36,y:(y:number)=>400-y*36*.82,
    wx:(b:{x:number;prevX:number})=>(b.x+b.prevX)*.5,wy:(b:{y:number;prevY:number})=>(b.y+b.prevY)*.5,visible:()=>true};
  let additive=false;const records:{role:string;additive:boolean;x?:number;y?:number}[]=[],begin=p.beginAtlasBatch.bind(p),frame=p.frame.bind(p),facet=p.drawFacet.bind(p);
  p.beginAtlasBatch=(blend=false)=>{additive=blend;begin(blend);};
  p.frame=(key:string,x:number,y:number,h:number,o:any={})=>{records.push({role:o.role||'',additive:o.additive??additive,x,y});frame(key,x,y,h,o);};
  p.drawFacet=(points:any,tint:string,alpha:number,role:string)=>{records.push({role,additive});facet(points,tint,alpha,role);};
  const draw=(calm=false)=>{records.length=0;p.begin({W:390,H:844});drawNightFirefields(p,c,g,calm);drawNightFieldBursts(p,c,g,calm);
    drawNightCrystals(p,c,g,calm);drawNightWeapons(p,c,g,calm);drawNightCompanionBurst(p,c,g,calm);p.end();};
  draw();
  for(const role of ['slash','slash-core','slash-wake','ward-ribbon','ward-contact-spark','bolt-wake','impact-ring','ally-thunder-arc','orb-glow']){
    const drawn=records.filter(r=>r.role===role);assert.ok(drawn.length>0,role);assert.ok(drawn.every(r=>r.additive),role);
  }
  for(const role of ['ward','bolt','ground-scorch','slash-ground-cut','ally-afterimage','orb']){
    const drawn=records.filter(r=>r.role===role);assert.ok(drawn.length>0,role);assert.ok(drawn.every(r=>!r.additive),role);
  }
  assert.equal(records.filter(r=>r.role==='bolt-wake').length,48*4);
  assert.equal(records.filter(r=>r.role==='ward-ribbon').length,8*12);
  assert.equal(records.filter(r=>r.role==='ally-afterimage').length,3);
  assert.ok(p.activeNodes<=18,'effects-only mesh count '+p.activeNodes);
  const blade=records.find(r=>r.role==='ward')!,state=JSON.stringify(g);
  c.alpha=.8;draw();const advanced=records.find(r=>r.role==='ward')!;
  assert.ok(Math.hypot(advanced.x!-blade.x!,advanced.y!-blade.y!)>.1,'the blade head advances on an interpolated frame with its ribbon');
  assert.equal(JSON.stringify(g),state,'display interpolation cannot mutate the simulation');
  const allocations=stats.meshAllocations;
  for(let i=0;i<60;i++)draw();
  assert.equal(stats.meshAllocations,allocations);assert.equal(stats.shadowTessellations,0);assert.equal(stats.rasters,0);
  draw(true);assert.ok(!records.some(r=>r.role==='ally-afterimage'||r.role==='impact-ember'||r.role==='ally-ultimate-flash'));
  assert.equal(p.missing.size,0);assert.equal(p.invalidRects.size,0);p.destroy();
});
