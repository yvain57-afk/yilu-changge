import assert from 'node:assert/strict';
import test from 'node:test';
import {MANIFEST} from '../assets/scripts/formal/manifest';
import {CHAPTERS,NIGHT_GARRISONS} from '../assets/scripts/formal/data';
import {NIGHT_ALLY_IDS} from '../assets/scripts/formal/NightAllyArt';
import {NightWatch} from '../assets/scripts/formal/NightWatch';
import {NightWatchCompanion} from '../assets/scripts/formal/NightWatchCompanion';
import {resolveNightAllyPresentation} from '../assets/scripts/formal/NightWatchActors';

test('Lubu chooses an owned front body while travelling south and a rear body while travelling north',()=>{
 const back=resolveNightAllyPresentation('lubu','run',0,0,1);
 const front=resolveNightAllyPresentation('lubu','run',0,0,-1);
 assert.equal(back.view,'rear');assert.equal(front.view,'front');
 assert.notEqual(back.frame,front.frame);
 assert.ok(front.frame.includes('lubu_front_run0'));
 assert.equal(front.strideFrames,4);
});

test('every campaign officer keeps their identity across north/south motion, attacks and stationary poses',()=>{
 for(const id of new Set(CHAPTERS.flatMap(c=>c.capture))){
  for(const facingY of [-1,1])for(const pose of ['run','wind','rel','rec'] as const){
   const view=resolveNightAllyPresentation(id,pose,2,.7,facingY);
   assert.ok(MANIFEST.frames[view.frame]);assert.ok(view.refH>0);
   assert.ok(view.frame.includes(id),view.frame+' should belong to '+id);
   assert.equal(view.view,facingY<0?'front':'rear');
  }
 }
});

test('front and rear diagonals mirror in opposite directions and front four-stride actors use distinct steps',()=>{
 for(const y of [-1,1]){
  const left=resolveNightAllyPresentation('zhao','run',0,-1,y);
  const right=resolveNightAllyPresentation('zhao','run',0,1,y);
  assert.notEqual(left.flip,right.flip);
  assert.equal(right.flip,false);
 }
 assert.notEqual(resolveNightAllyPresentation('zhao','run',0,0,-1).frame,
   resolveNightAllyPresentation('zhao','run',2,0,-1).frame);
});

test('up/down joystick movement retains two-dimensional facing through enemy attacks and stops',()=>{
 const g=new NightWatch(17,'spear',{companions:['lubu']});
 for(const y of [-1,1,-1]){
  for(let tick=0;tick<15;tick++)g.step(1/30,0,y);
  assert.ok(g.player.facingY*y>.9);
  assert.ok(g.player.moveY*y>.9);
 }
 const stride=g.player.strideDist;
 for(let i=0;i<4;i++)g.step(1/30,0,0);
 assert.equal(g.player.moving,0);assert.equal(g.player.strideDist,stride);
});

test('the blue-caped hero selects genuine front, side and rear art while keeping every equipped weapon',async()=>{
 const {resolveNightHeroPresentation}=await import('../assets/scripts/formal/NightWatchActors');
 const {WEAPON_DATA}=await import('../assets/scripts/formal/data');
 for(const weapon of Object.keys(WEAPON_DATA))for(const [x,y,direction,flip] of [[0,-1,'front',false],[0,1,'rear',false],[1,0,'side',false],[-1,0,'side',true]] as const){
  for(const gait of [0,1,2,3]){
   const p=resolveNightHeroPresentation(weapon,'run',null,gait,x,y);
   assert.equal(p.direction,direction);assert.equal(p.flip,flip);
   assert.ok(p.bodyFrameKey.startsWith('night_hero_'+direction+'_'));
   assert.ok(p.heldWeaponParts.length>=1,weapon+' needs a visible held weapon');
   assert.equal(p.weaponId,weapon);
   for(const held of p.heldWeaponParts){
    assert.ok(MANIFEST.frames[held.key],held.key);assert.ok(MANIFEST.frames[held.cap!]);
    assert.ok(held.socket.every(c=>c>0&&c<1));
   }
  }
 }
 const south=resolveNightHeroPresentation('spear','ready',null,3,0,-1);
 assert.equal(south.bodyFrameKey,'night_hero_front_ready');
});


test('attacking a pursuer never turns a vertically moving hero away from the joystick',()=>{
 for(const y of [-1,1]){
  const g=new NightWatch(2,'spear');g.enemies.length=0;
  g.enemies.push({id:800,kind:'guard',x:0,y:-y*1.5,prevX:0,prevY:-y*1.5,hp:1000,maxHp:1000,hit:0,windup:0});
  for(let i=0;i<10;i++)g.step(1/30,0,y);
  assert.ok(g.slashes.length>0,'the pursuer must actually trigger a slash');
  assert.ok(g.player.slashAngle*y<0,'the weapon aims behind the runner');
  assert.ok(g.player.facingY*y>.9,'body orientation follows movement');
 }
});

test('all four mounts retain their coat and all weapons across front, side and rear movement',async()=>{
 const {resolveNightHeroPresentation}=await import('../assets/scripts/formal/NightWatchActors');
 const {WEAPON_DATA}=await import('../assets/scripts/formal/data');
 for(const mount of ['chitu','dilu','jingfan','jueying'])for(const weapon of Object.keys(WEAPON_DATA)){
  for(const [x,y,direction] of [[0,-1,'front'],[0,1,'rear'],[1,0,'side'],[-1,0,'side']] as const){
   const keys=new Set<string>();
   for(const gait of [0,1,2,3]){
    const p=resolveNightHeroPresentation(weapon,'run',mount,gait,x,y);keys.add(p.bodyFrameKey);
    assert.equal(p.direction,direction);assert.equal(p.weaponId,weapon);
    assert.ok(p.bodyFrameKey.startsWith('night_ride_'+mount+'_'+direction));
    assert.equal(MANIFEST.frames[p.bodyFrameKey].s,'night_v7_'+mount);
    assert.equal(p.refH,MANIFEST.frames[p.bodyFrameKey].bh);assert.ok(p.refH>0);assert.ok(p.heldWeaponParts.length>0);
    for(const part of p.heldWeaponParts){assert.ok(MANIFEST.frames[part.key]);assert.ok(part.socket.every(c=>c>0&&c<1));}
   }
   // All directions use four independently authored gait phases; no ready/run alternation.
   assert.equal(keys.size,4);
   assert.equal(resolveNightHeroPresentation(weapon,'ready',mount,3,x,y).bodyFrameKey,'night_ride_'+mount+'_'+direction+'_ready');
  }
 }
});

test('clear left-right reversals take effect in the next fixed step, without the jitter debounce delay',()=>{
 const g=new NightWatch(5,'spear');g.enemies.length=0;
 for(const x of [-1,1,-1,1]){
  g.step(1/30,x,0);
  assert.ok(g.player.facingX*x>.9);
  assert.ok((g.player.x-g.player.prevX)*x>0);
 }
});

test('the companion faces its actual follow velocity through quick reversals',()=>{
 const g=new NightWatch(8,'spear',{companions:['zhao']});g.enemies.length=0;
 const ally=new NightWatchCompanion('zhao');g.companions.push(ally);
 for(const target of [12,-12,12,-12]){
  g.player.x=target;g.player.y=.6;
  ally.tick(g,1/30,0);
  const dx=ally.x-ally.prevX,dy=ally.y-ally.prevY;
  assert.ok(Math.hypot(dx,dy)>0,'roaming officer must actually travel');
  assert.ok(ally.facingX*dx>0);
  assert.ok(ally.facingY*dy>0);
  assert.ok(Math.abs(Math.abs(ally.facingX)-Math.abs(dx)/Math.hypot(dx,dy))<1e-6);
 }
});


test('five authored angles mirror into eight directions, each with four run frames and attack grip masks',async()=>{
 const {resolveNightHeroPresentation}=await import('../assets/scripts/formal/NightWatchActors');
 for(const mount of [null,'chitu','dilu','jingfan','jueying'])for(const [x,y,direction] of [[0,-1,'front'],[1,-1,'diag_front'],[1,0,'side'],[1,1,'diag_rear'],[0,1,'rear'],[-1,1,'diag_rear'],[-1,0,'side'],[-1,-1,'diag_front']] as const){
  const keys=new Set<string>();
  for(let i=0;i<4;i++){const p=resolveNightHeroPresentation('spear','run',mount,i,x,y);keys.add(p.bodyFrameKey);assert.equal(p.direction,direction);assert.equal(p.flip,x<0);assert.ok(p.bodyFrameKey.endsWith('run'+i));}
  assert.equal(keys.size,4);const strike=resolveNightHeroPresentation('spear','rel',mount,0,x,y);assert.ok(strike.bodyFrameKey.endsWith('strike'));
  for(const part of strike.heldWeaponParts)assert.ok(MANIFEST.frames[part.cap!]);
 }
});


test('every recruitable or city-fallback officer has five authored angles and four independent run cells',()=>{
 const required=new Set([...CHAPTERS.flatMap(c=>c.capture),...NIGHT_GARRISONS.map(c=>c.officer)]);
 assert.equal(NIGHT_ALLY_IDS.length,24);
 for(const id of required)assert.ok((NIGHT_ALLY_IDS as readonly string[]).includes(id),id);
 for(const id of NIGHT_ALLY_IDS)for(const [x,y,direction] of [[0,-1,'front'],[1,-1,'diag_front'],[1,0,'side'],[1,1,'diag_rear'],[0,1,'rear'],[-1,1,'diag_rear'],[-1,0,'side'],[-1,-1,'diag_front']] as const){
  const cells=new Set<string>();
  for(let gait=0;gait<4;gait++){
   const p=resolveNightAllyPresentation(id,'run',gait,x,y);
   assert.equal(p.direction,direction);assert.equal(p.flip,x<0);assert.equal(p.strideFrames,4);
   assert.equal(p.frame,'night_ally_'+id+'_'+direction+'_run'+gait);
   const f=MANIFEST.frames[p.frame];assert.equal(p.refH,f.bh);assert.ok(p.refH>0);cells.add(JSON.stringify(f.r));
  }
  assert.equal(cells.size,4);
  assert.ok(resolveNightAllyPresentation(id,'ready',0,x,y).frame.endsWith('_ready'));
  assert.ok(resolveNightAllyPresentation(id,'rel',0,x,y).frame.endsWith('_strike'));
 }
});
