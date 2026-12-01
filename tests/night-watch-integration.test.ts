import test from 'node:test';
import assert from 'node:assert/strict';
import {NightWatchControls} from '../assets/scripts/formal/NightWatchControls';
import {FormalStore,FORMAL_KEY,NIGHT_FIRST_CLEAR_XP} from '../assets/scripts/formal/store';
import {NightWatchCompanion,NightAllyBattle} from '../assets/scripts/formal/NightWatchCompanion';
import {NIGHT_GARRISONS,CHAPTERS} from '../assets/scripts/formal/data';
import {createBattle} from '../assets/scripts/formal/battle';
import fs from 'node:fs';
import type {NightEnemy} from '../assets/scripts/formal/NightWatch';
import {host} from './ui-full-runtime.test';

test('a single finger moves from either side with a three-point dead zone and circular full speed',()=>{
 for(const x of [30,310]){
  const controls=new NightWatchControls();
  controls.down(8,x,550);
  controls.move(8,x+3,550);assert.equal(controls.moveX,0);
  controls.move(8,x+11.5,550);assert.equal(controls.moveX,.5);
  controls.move(8,x,512);assert.equal(controls.moveY,1);
  controls.move(8,x+40,510);
  assert.ok(Math.abs(Math.hypot(controls.moveX,controls.moveY)-1)<1e-8);
  assert.ok(controls.stick!.knobX>controls.stick!.x && controls.stick!.knobY<controls.stick!.y);
  controls.down(2,30,550);controls.move(2,200,550);controls.up(2);
  assert.ok(controls.moveY>0 && controls.moveX>0);
  controls.up(8);assert.equal(controls.stick,undefined);assert.equal(controls.moveY,0);
 }
});

test('the floating stick follows long drags and immediately reverses after the thumb pulls back',()=>{
 const controls=new NightWatchControls();
 controls.down(3,40,300);controls.move(3,240,300);
 assert.equal(controls.moveX,1);assert.equal(controls.stick!.x,212);
 for(let thumb=239;thumb>=231;thumb--)controls.move(3,thumb,300);
 assert.ok(controls.moveX<0);
 controls.clear();assert.equal(controls.moveX,0);
 controls.down(7,NaN,10);controls.down(9,30,50);
 controls.move(9,Infinity,0);assert.equal(controls.moveX,0);
 controls.move(9,68,50);assert.equal(controls.moveX,1);
});

test('the camp sends real equipment to night watch and a right-side drag moves the general east',()=>{
 const {g,ui,store,click}=host(10);
 assert.ok(store.upgrade('spear'));assert.ok(store.equipCompanion('zhao'));
 click('night-watch');
 assert.ok(ui.textRecords.some(r=>r.text.includes('赵云')));
 assert.ok(ui.textRecords.some(r=>r.text.includes('8%')));
 click('night-depart');
 assert.match(g.night.loadoutLabel,/8%/);assert.match(g.night.assistLabel,/赵云/);
 g.nightControls=new NightWatchControls();g.at=(event:any)=>({x:event.x,y:event.y});
 g.platform.unlockAudio=()=>{};g.renderNight=()=>{};g.hits=[];
 const finger=(id:number,x:number,y:number)=>({getID:()=>id,x,y});
 g.down(finger(1,260,400));g.move(finger(1,300,400));
 const x=g.night.player.x;
 g.night.step(1/30,g.nightControls.moveX,g.nightControls.moveY);
 assert.ok(g.night.player.x>x);assert.equal(g.night.player.y,0);
 g.touchCancelled(finger(1,300,400));
 assert.equal(g.nightControls.moveX,0);assert.equal(g.nightControls.stick,undefined);
});

test('night records survive restart, grant the campaign currency only once, and a failed write is retryable',()=>{
 const records=new Map<string,string>();let fault=false;
 const storage={getItem:(k:string)=>records.get(k)??null,setItem:(k:string,v:string)=>{if(fault)throw Error('disk full');records.set(k,v);}};
 const store=new FormalStore(storage);
 assert.ok(store.save());const old=records.get(FORMAL_KEY)!;
 const progress={cleared:store.data.cleared,stars:store.data.stars||{},rewards:store.data.pendingRewardPresentation};
 fault=true;assert.deepEqual(store.settleNightWatch(true,121),{saved:false,xp:0});
 assert.equal(records.get(FORMAL_KEY),old);assert.equal(store.data.xp,0);assert.equal(store.nightBestKills,0);
 fault=false;assert.deepEqual(store.settleNightWatch(true,121),{saved:true,xp:NIGHT_FIRST_CLEAR_XP});
 const reloaded=new FormalStore(storage);
 assert.equal(reloaded.nightCleared,true);assert.equal(reloaded.nightBestKills,121);
 assert.deepEqual(reloaded.settleNightWatch(true,100),{saved:true,xp:0});
 assert.deepEqual(reloaded.settleNightWatch(false,124),{saved:true,xp:0});
 assert.equal(reloaded.data.xp,NIGHT_FIRST_CLEAR_XP);
 assert.equal(new FormalStore(storage).nightBestKills,124);
 assert.deepEqual({cleared:reloaded.data.cleared,stars:reloaded.data.stars,rewards:reloaded.data.pendingRewardPresentation},progress);
});

test('every display frame renders interpolated motion while sound and simulation run at thirty ticks',()=>{
 for(const hz of [60,120]){
  const {g,click}=host(0);click('night-watch');click('night-depart');
  g.nightControls=new NightWatchControls();g.nightControls.down(0,20,300);g.nightControls.move(0,65,300);
  let pumps=0;const x:number[]=[];
  g.platform.pumpSound=()=>pumps++;g.platform.consumeSoundEvents=()=>{};g.platform.sound=()=>{};
  g.renderNight=(dt:number)=>{
   assert.equal(dt,1/hz);
   const p=g.night.player,alpha=g.night.renderAlpha;
   x.push(p.prevX+(p.x-p.prevX)*alpha);
  };
  for(let i=0;i<hz;i++)g.updateNight(1/hz);
  assert.equal(x.length,hz);assert.equal(pumps,30);
  assert.ok(Math.abs(g.night.elapsed-1)<1e-6);
  for(let i=hz/30;i<x.length;i++)assert.ok(x[i]>x[i-1],`motion stalled on frame ${i}/${hz}`);
 }
});

test('manual officer ultimate preserves the moving thumb and delivers its sound once on the next tick',()=>{
 const {g,click,store}=host(10);assert.ok(store.equipCompanion('zhao'));
 click('night-watch');click('night-depart');
 g.nightControls=new NightWatchControls();g.nightControls.down(1,20,300);g.nightControls.move(1,65,300);
 g.renderNight=()=>{};g.platform.pumpSound=()=>{};
 const sounds:any[]=[];g.platform.consumeSoundEvents=(entries:any[])=>sounds.push(...entries);
 assert.equal(g.night.companions.length,0);
 g.night.companions.push(new NightWatchCompanion('zhao'));
 g.night.companion.charge=1;
 g.nightAction('night-assist');g.nightAction('night-assist');
 assert.equal(g.night.companion.bannerTime,1.4);assert.equal(g.nightControls.moveX,1);
 for(let i=0;i<4;i++)g.updateNight(1/60);
 assert.equal(sounds.filter(s=>s.sourceActorId==='night-assist').length,1);
});


function officerField(xs:number[]){
 const enemies:NightEnemy[]=xs.map((x,i)=>({id:i+1,kind:'guard',hp:1000,maxHp:1000,x,y:0,prevX:x,prevY:0,hit:0,windup:0}));
 const shots:number[]=[],pushes:number[]=[],signals:boolean[]=[];let shields=0;
 const field:NightAllyBattle={
  player:{x:0,y:0,hp:43,maxHp:100},enemies,arenaHalf:34,moveSpeed:4.8,
  hitEnemy:(e,damage)=>{e.hp-=damage;},pushEnemy:(e,_x,_y,metres)=>{pushes.push(metres);},
  shootAlly:(_x,_y,angle)=>{shots.push(angle);},grantShield:()=>shields++,signalAssist:u=>signals.push(u)
 };
 return {field,shots,pushes,signals,shields:()=>shields};
}
test('breaker sweeps a group and raid pierces distinct targets over multiple movement ticks',()=>{
 for(const [id,style] of [['guan','breaker'],['zhao','raid']]){
  const ally=new NightWatchCompanion(id),{field,pushes}=officerField([2.8,3.15,3.5]);
  const samples:number[]=[];let trail=false;
  for(let i=0;i<98;i++){
   ally.tick(field,1/30,0);samples.push(Math.hypot(ally.x-ally.prevX,ally.y-ally.prevY));
   trail ||= ally.fx.some(f=>f.kind===(style==='raid'?'raid':'slash'));
  }
  assert.equal(ally.style,style);assert.ok(ally.strideDist>2);
  assert.ok(Math.max(...samples)<1,'an officer may not teleport');
  assert.ok(field.enemies.every(e=>e.hp<1000));assert.ok(pushes.length>=3);
  assert.ok(trail);
 }
});
test('scholars cast three clustered pillars and commanders heal and shoot distinct radial arrows',()=>{
 for(const [id,kind] of [['zhuge','thunder'],['zhou','flame'],['liu','command'],['hua','heal']]){
  const ally=new NightWatchCompanion(id),{field,shots,shields}=officerField([1,1.3,4.5,8]);
  for(let i=0;i<85;i++)ally.tick(field,1/30,0);
  if(kind==='thunder'||kind==='flame'){
   assert.equal(ally.fx.filter(f=>f.kind===kind).length,3);
   assert.ok(field.enemies.some(e=>e.hp<1000));
   if(kind==='thunder')assert.ok(field.enemies.some(e=>(e.slowTime||0)>0));
  }else{
   assert.equal(field.player.hp,53);assert.equal(new Set(shots).size,6);
   ally.charge=1;assert.ok(ally.activate(field));assert.equal(shields(),1);
   assert.equal(shots.length,22);assert.equal(field.player.hp,91);
  }
 }
});
test('a stationary escort settles its feet and automatically releases once after the full-rage grace period',()=>{
 const ally=new NightWatchCompanion('guan'),{field,signals}=officerField([]);
 for(let i=0;i<422;i++)ally.tick(field,1/30,0);
 assert.equal(ally.charge,1);assert.equal(ally.moving,0);const stride=ally.strideDist;
 for(let i=0;i<67;i++)ally.tick(field,1/30,0);
 assert.equal(signals.filter(Boolean).length,0);assert.equal(ally.strideDist,stride);
 for(let i=0;i<12;i++)ally.tick(field,1/30,0);
 assert.equal(signals.filter(Boolean).length,1);assert.ok(ally.bannerTime>1);
 assert.equal(ally.fx.filter(f=>f.kind==='slash'&&f.ultimate).length,8);
});


test('crystal pickup feedback is bounded and its sound is rate limited across display frames',()=>{
 const {g,click}=host(0);click('night-watch');click('night-depart');
 g.nightControls=new NightWatchControls();g.night.enemies.length=0;
 g.renderNight=()=>{};g.platform.pumpSound=()=>{};g.platform.consumeSoundEvents=()=>{};
 const sounds:{at:number;kind:string}[]=[];
 g.platform.sound=(kind:string)=>sounds.push({at:g.night.elapsed,kind});
 let total=0;
 for(let frame=0;frame<48;frame++){
  if(frame%2===0){
   g.night.orbs.push({id:frame,x:0,y:0,tier:1,value:1,magnetized:false});total++;
  }
  g.updateNight(1/60);
 }
 assert.equal(g.night.collectedOrbs,total);assert.equal(g.night.xp,total);
 assert.ok(g.night.pickups.length<=8 && g.night.pickups.length>0);
 assert.ok(sounds.length>=6 && sounds.length<=8);
 assert.ok(sounds.every(s=>s.kind==='gather'));
 for(let i=1;i<sounds.length;i++)assert.ok(sounds[i].at-sounds[i-1].at>=.095);
 for(let i=0;i<24;i++)g.updateNight(1/60);
 assert.equal(g.night.pickups.length,0);
});


test('old v3 saves default to empty night fields, reject malformed additions and deduplicate legal cities',()=>{
 const map=new Map<string,string>(),io={getItem:(k:string)=>map.get(k)??null,setItem:(k:string,v:string)=>{map.set(k,v);}};
 const a=new FormalStore(io);a.save();const raw=JSON.parse(map.get(FORMAL_KEY)!);delete raw.nightGarrisons;delete raw.nightAwakenedArms;
 map.set(FORMAL_KEY,JSON.stringify(raw));const old=new FormalStore(io);
 assert.deepEqual(old.data.nightGarrisons,[]);assert.deepEqual(old.data.nightAwakenedArms,[]);
 raw.nightGarrisons=['c02','fake','c02'];raw.nightAwakenedArms=['ward','fake','ward'];map.set(FORMAL_KEY,JSON.stringify(raw));
 const legal=new FormalStore(io);assert.deepEqual(legal.data.nightGarrisons,['c02']);assert.deepEqual(legal.data.nightAwakenedArms,['ward']);
 raw.nightGarrisons=12;map.set(FORMAL_KEY,JSON.stringify(raw));assert.ok(new FormalStore(io).notice);
});

test('ten cities unlock every two chapters without blocking campaign; first wins grant permanent troops once',()=>{
 for(let completed=0;completed<=20;completed++){
  const {store,g,click,reveal}=host(completed);
  assert.equal(store.unlockedNightGarrisons.length,Math.floor(completed/2));
  assert.ok(completed===20||store.unlocked(completed));
  click('night-watch');assert.equal(g.nightGarrisonId,null);
  if(completed<2){assert.deepEqual(store.settleNightWatch(true,100,'c02'),{saved:false,xp:0});continue;}
  reveal('night-city-c02');click('night-city-c02');assert.equal(g.nightGarrisonId,'c02');click('night-depart');assert.equal(g.night.garrisonId,'c02');
  const before=store.data.xp;assert.deepEqual(store.settleNightWatch(true,100,'c02',['ward']),{saved:true,xp:35});
  assert.deepEqual(store.settleNightWatch(true,100,'c02',['ward']),{saved:true,xp:0});assert.equal(store.data.xp,before+35);
  const b=createBattle({chapter:Math.min(19,completed),lineup:store.loadout(),renderer:{},viewport:{W:390,H:844,top:47,bottom:34}});
  assert.equal(b.state.troops,32);assert.equal(b.state.course.filter((e:any)=>e.kind==='nightAid').length,1);
 }
 const {store}=host(20);for(const city of NIGHT_GARRISONS)assert.equal(store.settleNightWatch(true,100,city.id).xp,35);
 const b=createBattle({chapter:19,lineup:store.loadout(),renderer:{},viewport:{W:390,H:844,top:47,bottom:34}});assert.equal(b.state.troops,50);
});

test('city first-win save failure rolls back tiger tally and military XP, and retry survives reload',()=>{
 const {store,io}=host(2),before=JSON.stringify(store.data);io.fails=true;
 assert.deepEqual(store.settleNightWatch(true,200,'c02',['bolt']),{saved:false,xp:0});assert.equal(JSON.stringify(store.data),before);
 io.fails=false;assert.equal(store.settleNightWatch(true,200,'c02',['bolt']).xp,35);
 const read=new FormalStore(io);assert.deepEqual(read.data.nightGarrisons,['c02']);assert.deepEqual(read.data.nightAwakenedArms,['bolt']);
});

test('empty city records preserve all twenty original chapter openings and routes even with awakened weapons',()=>{
 const expected=JSON.parse(fs.readFileSync('tests/fixtures/night-watch-v7-campaign-baseline.json','utf8'));
 const store=new FormalStore({getItem:()=>null,setItem:()=>{}});
 for(const baseline of expected)for(const awakened of [[],['ward']]){
  const lineup={...store.loadout(),treasures:{dian:null,qi:baseline.qi,ma:null},nightGarrisons:[],nightAwakenedArms:awakened};
  const b=createBattle({chapter:baseline.chapter,lineup,renderer:{},viewport:{W:390,H:844,top:47,bottom:34},seed:7});
  assert.equal(b.state.troops,baseline.troops);assert.deepEqual(JSON.parse(JSON.stringify(b.state.course)),baseline.course);
 }
});

test('golden aid cache requires physical pickup, fires immediately for eight seconds and then stops',()=>{
 const store=new FormalStore({getItem:()=>null,setItem:()=>{}});store.data.nightGarrisons=['c02'];store.data.nightAwakenedArms=['ward'];
 const b=createBattle({chapter:0,lineup:store.loadout(),renderer:{},viewport:{W:390,H:844,top:47,bottom:34},seed:7}),s=b.state;
 assert.equal(s.nightAid.unlocked,true);s.course=[];s.speed=0;s.heroX=s.targetX=0;
 const crate={id:900,type:'crate',kind:'nightAid',x:0,d:0,hp:1000000000,max:1000000000,open:0,hitT:0};s.ents=[crate];
 b.step();assert.equal(s.nightAid.volleys,1);assert.ok(s.waves.some((w:any)=>w.source==='night-aid'));assert.equal(s.stats.crates.nightAid,1);
 const until=s.nightAid.until;for(let i=0;i<510;i++)b.step();
 assert.ok(s.t>until);assert.ok(s.nightAid.volleys>=20);const count=s.nightAid.volleys;
 for(let i=0;i<60;i++)b.step();assert.equal(s.nightAid.volleys,count);assert.equal(b.snapshot().nightAid.remaining,0);
});

test('edge movement holds without new touch events and only its owner can cancel it',()=>{
 const {g,click}=host(0);click('night-watch');click('night-depart');
 g.nightControls=new NightWatchControls();g.at=(e:any)=>({x:e.x,y:e.y});g.renderNight=()=>{};
 g.platform.unlockAudio=()=>{};g.hits=[];g.touch=-1;
 Object.defineProperty(g,'size',{value:{W:390,H:844,top:47,bottom:34}});
 const e=(id:number,x:number,y:number)=>({getID:()=>id,x,y});
 g.down(e(1,385,420));g.move(e(1,390,420));
 assert.equal(g.nightControls.moveX,1);
 const before=g.night.player.x;
 for(let i=0;i<15;i++)g.night.step(1/30,g.nightControls.moveX,g.nightControls.moveY);
 assert.ok(g.night.player.x-before>1.5,'holding at the edge keeps moving without further drag events');
 let skill=0;g.hits=[{id:'night-assist',x:200,y:200,w:48,h:48,action:()=>skill++}];g.drawMenu=()=>{};
 g.down(e(2,220,220));g.up(e(2,220,220));
 assert.equal(skill,1);assert.equal(g.nightControls.moveX,1);
 g.touchCancelled(e(2,220,220));assert.equal(g.nightControls.moveX,1);
 g.move(e(1,380,420));assert.equal(g.nightControls.moveX,-1);
 g.touchCancelled(e(1,380,420));assert.equal(g.nightControls.moveX,0);
 const stop=g.night.player.x;g.night.step(1/30,0,0);assert.equal(g.night.player.x,stop);
 g.move(e(1,350,420));assert.equal(g.nightControls.moveX,0,'a cancelled finger must not be resurrected by an orphan move');
});

test('pause and upgrade clear held movement; resume and a fresh drag work without stale input',()=>{
 const {g,click}=host(0);click('night-watch');click('night-depart');
 g.nightControls=new NightWatchControls();g.renderNight=()=>{};
 const hold=()=>{g.nightControls.down(1,100,400);g.nightControls.move(1,125,400);assert.equal(g.nightControls.moveX,1);};
 hold();g.pauseNight();assert.equal(g.nightControls.moveX,0);
 g.nightAction('night-resume');assert.equal(g.nightControls.moveX,0);hold();
 g.night.phase='upgrade';g.cancel();assert.equal(g.nightControls.moveX,0);
 g.night.phase='active';g.nightAction('night-upgrade-0');assert.equal(g.nightControls.moveX,0);hold();
});
