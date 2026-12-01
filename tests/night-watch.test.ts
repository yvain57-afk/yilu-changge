import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FIXED_STEP as dt, MAX_ENEMIES, NIGHT_ARENA_HALF, NIGHT_BOSS_TIME, NIGHT_RUSH_DISTANCE,
  NightWatch, nightWatchAssist, nightWatchLoadout, SPAWN_SAFE_X, SPAWN_SAFE_Y, NIGHT_PAIRS, nightDraft, xpForLevel, XP_TABLE,
  NIGHT_CAMP_PROPS, NIGHT_OBSTACLES, NIGHT_COLLISION_PROPS,
} from '../assets/scripts/formal/NightWatch';
import type {NightArm,NightEnemy,NightUpgrade,NightLoadoutContext} from '../assets/scripts/formal/NightWatch';

import {NightWatchCompanion} from '../assets/scripts/formal/NightWatchCompanion';
const arms:NightArm[]=['slash','ward','bolt','fan'];
function drill(id='spear',ctx?:NightLoadoutContext){
  const run=new NightWatch(205,id,ctx);
  run.enemies.length=0;run.wave=4; // Isolate attacks from the normal reinforcement schedule.
  for(const arm of arms)run.weapons[arm]=0;
  run.wardBlades.length=0;
  return run;
}
function target(run:NightWatch,x:number,y:number,kind:NightEnemy['kind']='guard',hp=10000){
  const e:NightEnemy={id:100000+run.enemies.length,kind,x,y,prevX:x,prevY:y,hp,maxHp:hp,hit:0,windup:0};
  run.enemies.push(e);return e;
}
function frames(run:NightWatch,n:number,x=0,y=0){for(let i=0;i<n;i++)run.step(dt,x,y);}
function take(run:NightWatch,id:NightUpgrade){
  run.phase='upgrade';run.choices=[{id,title:id,detail:'',rank:1,pair:'force',badge:''}];
  assert.ok(run.choose(id));
}
function until(run:NightWatch,check:()=>boolean,seconds:number){
  for(let i=0;i<Math.ceil(seconds/dt) && !check();i++)run.step(dt);
  assert.ok(check(),'expected event within '+seconds+'s');
}
function nearly(a:number,b:number,tolerance=1e-7){
  assert.ok(Math.abs(a-b)<=tolerance,'expected '+a+' to equal '+b+' within '+tolerance);
}
function legalPick(g:NightWatch){
  const pick=g.choices.find(c=>c.badge==='兵阵合璧') ?? g.choices.find(c=>arms.includes(c.id as NightArm) && !g.weapons[c.id as NightArm])
    ?? ['force','slash','magnet','fan','bolt','tempo','vigor','ward'].map(id=>g.choices.find(c=>c.id===id)).find(Boolean);
  assert.ok(pick && g.choose(pick.id));
}
function circle(g:NightWatch){
  const {x,y}=g.player,angle=Math.atan2(y,x)+Math.PI/2-Math.atan((7-Math.hypot(x,y))*.62);
  return [Math.cos(angle),Math.sin(angle)] as const;
}

test('all sixteen campaign weapons map to the specified starting pair, tempo and damage',()=>{
  const sets=[
    ['spear',['spear','qinggang','yitian','goulianqiang'],'bolt'],
    ['guandao',['guandao','guding','tiesuodao','dundao'],'ward'],
    ['huaji',['huaji','shuangji','duanji'],'fan'],
    ['shemao',['shemao','shuanggu','liannu','yanlinggong','jiguannu'],'bolt'],
  ] as const;
  for(const [family,ids,second] of sets)for(const id of ids){
    const g=new NightWatch(5,undefined,{startWeaponId:id,weaponLevels:{[id]:3},weaponLevel:1});
    assert.equal(g.weaponId,id);assert.equal(g.weaponFamily,family);
    assert.deepEqual(g.weapons,{slash:1,ward:0,bolt:0,fan:0,[second]:1});
    assert.equal(g.attackSpeed,family==='shemao'?1.2:1);
    nearly(g.damageMultiplier,1.16);
    assert.equal(g.loadoutLabel,nightWatchLoadout(id,{weaponLevel:3}));
  }
  assert.equal(new NightWatch(5,'__proto__').loadoutLabel,nightWatchLoadout('spear'));
  assert.equal(new NightWatch(1,'spear',{weaponLevel:99}).damageMultiplier,1.32);
  const a=drill(),b=drill('spear',{weaponLevel:2});
  for(const g of [a,b]){g.weapons.bolt=1;target(g,6,0);until(g,()=>g.enemies[0].hp<10000,1);}
  nearly((10000-b.enemies[0].hp)/(10000-a.enemies[0].hp),1.08);
});

test('stride tracks real movement in the 120m courtyard; interpolation splits logic ticks and the body faces travel over swings',()=>{
  const g=drill();
  assert.equal(NIGHT_ARENA_HALF,60);g.step(dt,1,0);nearly(g.player.x,.16);nearly(g.player.prevX,0);
  g.step(dt/2,1,0);nearly(g.renderAlpha,.5);nearly(g.player.x,.16);
  g.step(dt/2,1,0);nearly(g.renderAlpha,0);nearly(g.player.prevX,.16);
  g.weapons.slash=1;target(g,-1.4,0);
  frames(g,6,1,0);
  assert.ok(g.player.facingX>0 && Math.abs(g.player.slashAngle)>3);
  const before=g.player.x;
  g.step(dt,-1,0);assert.ok(g.player.facingX<0 && g.player.turnBlend<1);
  nearly(g.player.x,before-.16);nearly(g.player.moveX,-1);
  // A clear opposite input changes facing on this tick; only the small visual turn blend persists.
  g.step(dt,1,0);assert.ok(g.player.facingX>0 && g.player.turnBlend<1);
  nearly(g.player.x,before);nearly(g.player.moveX,1);nearly(g.player.y,0);
  assert.ok(Math.abs(g.player.slashAngle)>3,'the weapon may keep aiming at the pursuer while the body turns east');
  g.player.x=60;const old=g.player.strideDist;g.step(dt,1,0);nearly(g.player.strideDist,old);assert.equal(g.moving,0);
  const horse=drill('spear',{treasures:{ma:'chitu'}});
  assert.ok(horse.mounted);take(horse,'tempo');frames(horse,30,0,1);
  nearly(horse.player.y,4.8*1.25*1.08*1.18);nearly(horse.attackSpeed,1.16);
  g.step(123,NaN,Infinity);g.step(NaN);assert.ok(g.elapsed<1 && Number.isFinite(g.player.x+g.player.y));
});

test('slash arcs turn towards the nearest enemy, reverse at rank two, chain at rank three and cross at four',()=>{
  for(const rank of [1,2,3,4]){
    const g=drill();g.weapons.slash=rank;
    const north=target(g,0,2.0),south=target(g,0,-2.6),east=target(g,2.6,0),west=target(g,-2.6,0);
    until(g,()=>g.slashes.length>0,.5);
    nearly(g.player.facingX,0,.002);nearly(g.player.facingY,1);
    assert.ok(north.hp<10000);assert.ok(g.player.slashAnim>0);
    const fan=g.slashes.map(s=>s.angle);
    if(rank===1){assert.equal(fan.length,1);assert.equal(south.hp,10000);}
    if(rank===2){assert.equal(fan.length,2);nearly(fan[1]-fan[0],Math.PI);assert.ok(south.hp<10000);}
    if(rank===3){
      assert.equal(fan.length,1);const pushed=north.y;
      frames(g,9);assert.equal(g.slashes.length,3);assert.ok(north.y>pushed+.2);
    }
    if(rank===4){
      assert.equal(fan.length,4);fan.forEach((a,i)=>nearly(a-fan[0],i*Math.PI/2));
      assert.ok([north,south,east,west].every(e=>e.hp<10000));
      assert.ok(g.popups.some(p=>p.tag==='暴击'));
    }
  }
});

test('two to eight blades sweep their actual ring positions; the awakened inner orbit runs in reverse',()=>{
  for(const [i,n] of [2,3,4,8].entries()){
    const rank=i+1,g=drill();g.weapons.ward=rank;
    g.step(dt);
    assert.equal(g.wardBlades.length,n);
    const b=g.wardBlades[0];
    nearly(Math.hypot(b.x,b.y),2.6+.35*rank);
    const foe=target(g,b.x,b.y);
    const outside=target(g,6,0);
    const angles=g.wardBlades.map(s=>s.angle);
    g.step(dt);
    assert.ok(foe.hp<10000 && outside.hp===10000);
    assert.ok(g.wardBlades[0].angle>angles[0]);assert.ok(g.events.some(e=>e.kind==='ward'));
    if(rank===4){
      assert.equal(g.wardBlades.filter(s=>s.inner).length,4);
      const inner=g.wardBlades[4];
      assert.ok(inner.angle<angles[4] && Math.hypot(inner.x,inner.y)<3);
    }
  }
});

test('arrows are 16m/s flying bodies with bounded distinct-target penetration; awakening fires seven flame arrows',()=>{
  for(const [i,n] of [2,3,5,7].entries()){
    const g=drill(),rank=i+1;g.weapons.bolt=rank;
    const foe=target(g,7,0);
    until(g,()=>g.events.some(e=>e.kind==='bolt'),.5);
    assert.equal(g.projectiles.length,n);assert.equal(foe.hp,10000);
    for(const p of g.projectiles){
      nearly(Math.hypot(p.vx,p.vy),16);nearly(p.prevX,p.x);nearly(p.prevY,p.y);
      assert.equal(p.fire,rank===4);assert.equal(p.pierce,2+rank);
    }
    const bearings=g.projectiles.map(a=>Math.atan2(a.vy,a.vx)).sort((a,b)=>a-b);
    for(let j=1;j<n;j++)nearly(bearings[j]-bearings[j-1],.20);
  }
  const g=drill();g.weapons.bolt=1;
  const group=[3.5,5,6.5,8].map(x=>target(g,x,0));
  until(g,()=>g.projectiles.length>0,.5);g.weapons.bolt=0;g.projectiles.splice(1);
  frames(g,20);
  assert.deepEqual(group.map(e=>e.hp),[9992,9992,9992,10000]);
  assert.equal(g.projectiles.length,0);
});

test('fire targets clusters inside nine metres, persists 2.2 seconds and ticks every .45s; awakened ground pulls and slows',()=>{
  for(const rank of [1,2,3,4]){
    const g=drill();g.weapons.fan=rank;
    const points=[[5,0],[0,5],[-5,0],[0,-5]];
    for(const [x,y] of points){target(g,x,y);target(g,x+.2,y);}target(g,17,0);
    until(g,()=>g.zones.length>0,1);
    assert.equal(g.zones.length,rank);
    assert.ok(g.zones.every(z=>z.awakened===(rank===4) && Math.abs(z.radius-(1.9+.3*rank)*(rank===4?1.18:1))<1e-8));
    assert.equal(g.enemies[g.enemies.length-1].hp,10000);
    g.weapons.fan=0;
    const hit=g.enemies.find(e=>e.hp<10000)!;
    const before=hit.hp;
    frames(g,10);assert.equal(hit.hp,before);
    frames(g,5);assert.ok(hit.hp<before);
    frames(g,52);assert.equal(g.zones.length,0);
  }
  const normal=drill(),fire=drill();
  const a=target(normal,4,0),b=target(fire,4,0);
  fire.zones.push({id:55,x:4,y:1.5,radius:3.1,life:2.2,tickTimer:.45,awakened:true,rank:4});
  frames(normal,10);frames(fire,10);
  assert.ok(b.x>a.x && b.y>a.y);
});

test('manual full-rage assistance uses the real ally host, leaves one sound for the next logical step and stays frozen during drafts',()=>{
  const g=drill('spear',{companions:['guan','zhao']});
  assert.equal(g.companion,undefined);g.companions.push(new NightWatchCompanion('guan'));
  assert.equal(g.companion?.id,'guan');assert.match(g.assistLabel,/关羽/);
  assert.equal(nightWatchAssist('__proto__'),'');
  frames(g,3);assert.ok(!g.triggerAssist());assert.ok(g.companion!.strideDist>0);
  g.companion!.charge=1;g.phase='upgrade';assert.equal(g.triggerAssist(),false);
  g.phase='active';const raider=target(g,3,0);
  assert.ok(g.triggerAssist());assert.ok(raider.hp<10000 && g.companion!.bannerTime>1);
  assert.equal(g.triggerAssist(),false);g.step(dt/2);assert.ok(!g.events.some(e=>e.kind==='assist'));
  g.step(dt/2);assert.equal(g.events.filter(e=>e.kind==='assist').length,1);g.step(dt);
  assert.ok(!g.events.some(e=>e.kind==='assist'));
  const healer=drill('spear',{companions:['hua']});healer.companions.push(new NightWatchCompanion('hua'));
  healer.companion!.charge=1;healer.player.hp=40;assert.ok(healer.triggerAssist());
  assert.ok(healer.shield && healer.player.hp>40 && healer.projectiles.filter(p=>p.ally).length>=6);
});

test('ground crystals conserve XP when merging and wait for pickup or the evolved magnet pulse',()=>{
  const g=drill();
  for(let i=0;i<81;i++)target(g,15,0,'guard',0);
  g.step(dt);
  const total=g.orbs.reduce((v,o)=>v+o.value,0);
  assert.equal(g.orbs.length,80);assert.ok(total>=162);assert.equal(g.orbs[0].value,g.orbs[1].value*2);
  frames(g,60);assert.ok(g.orbs.every(o=>o.x===15 && !o.magnetized));
  take(g,'magnet');nearly(g.pickupRadius,5.3);assert.ok(g.orbs.every(o=>o.magnetized));
  take(g,'magnet');take(g,'magnet');take(g,'magnet');nearly(g.rangeMultiplier,1.36);
  until(g,()=>g.starTime>0,10.1);assert.ok(g.orbs.every(o=>o.magnetized));
  frames(g,40);assert.equal(g.orbs.length,0);assert.equal(g.xp,total);
});

test('formation ranks grant actual damage, movement, reduction and four distinct evolutions',()=>{
  const force=drill(),e=target(force,2,0);
  for(const [i,m] of [1,1.18,1.36,1.55,1.55*1.25].entries()){
    if(i)take(force,'force');
    const before=e.hp;force.hitEnemy(e,10,false);nearly(before-e.hp,10*m);
  }
  target(force,2.3,0,'raider',0);force.step(dt);
  assert.ok(force.fx.some(f=>f.kind==='force' && f.radius===2.4));
  const guard=drill();guard.player.hp=25;
  for(let i=0;i<4;i++)take(guard,'vigor');
  assert.equal(guard.player.maxHp,190);assert.equal(guard.player.hp,165);assert.ok(guard.shield);
  const close=target(guard,.3,0);
  until(guard,()=>!guard.shield,1);assert.equal(guard.player.hp,165);assert.ok((close.vx??0)>0);
  close.x=10;until(guard,()=>guard.shield,8.6);
  const wind=drill();for(let i=0;i<4;i++)take(wind,'tempo');
  nearly(wind.attackSpeed,1.5);assert.ok(wind.windTime>0);frames(wind,61);nearly(wind.moveSpeed,4.8*1.24);
  for(let i=0;i<100 && wind.windTime===0;i++)wind.step(dt,1,0);
  assert.ok(wind.player.strideDist>=12 && wind.windTime>0 && wind.fx.some(f=>f.kind==='wind'));
  assert.ok(wind.moveSpeed>4.8*1.24);
});

test('every initial, reinforcement and elite spawn stays outside the safe frustum, even while walking into corners',()=>{
  for(const [x,y] of [[0,0],[59.9,0],[-59.9,0],[0,59.9],[0,-59.9],[60,60],[-60,-60],[60,-60],[-60,60]]){
    for(let seed=0;seed<8;seed++){
      const g=new NightWatch(seed);const valid=(e:NightEnemy)=> {
        assert.ok(Math.abs(e.x-g.player.x)>=SPAWN_SAFE_X || Math.abs(e.y-g.player.y)>=SPAWN_SAFE_Y);
        assert.ok(Math.max(Math.abs(e.x),Math.abs(e.y))<=58.8+.00001);
        assert.equal(e.prevX,e.x);assert.equal(e.prevY,e.y);
      };
      g.enemies.forEach(valid);g.player.x=x;g.player.y=y;g.enemies.length=0;
      for(const at of [22,88.95,89.97,119,179.97]){
        g.elapsed=at;
        const oldIds=new Set(g.enemies.map(e=>e.id));
        for(let i=0;i<36;i++){
          g.step(dt,Math.cos(i*.12),Math.sin(i*.12));
          for(const e of g.enemies)if(!oldIds.has(e.id)){valid(e);oldIds.add(e.id);}
        }
      }
      assert.equal(g.wave,4);assert.ok(g.enemies.some(e=>e.kind==='boss') && g.enemies.some(e=>e.kind==='vanguard'));
      assert.equal(g.eliteWarning?.kind,'boss');
    }
  }
});

test('a commander locks a dodgeable ten-metre lane, then exposes a 1.5x damage window before chasing again',()=>{
  const g=drill(),e=target(g,7,0,'boss');
  until(g,()=>g.bossAction==='warn',1);
  const from=e.x,start=g.elapsed;
  nearly(g.rushX,-1);nearly(g.rushY,0);
  while(g.bossAction==='warn')g.step(dt,0,1);
  nearly(g.elapsed-start,.95,dt);
  while(g.bossAction==='rush')g.step(dt,0,1);
  nearly(g.elapsed-start,.95+.55,2*dt);nearly(from-e.x,NIGHT_RUSH_DISTANCE);
  assert.equal(g.player.hp,100);
  const recovery=g.elapsed;
  while(g.bossAction==='recover')g.step(dt);
  nearly(g.elapsed-recovery,1.35,dt);
  function arrowDamage(weak:boolean){
    const r=drill(),foe=target(r,4,0,'boss');
    if(weak)r.bossAction='recover';
    r.projectiles.push({id:10,x:3.6,y:0,vx:16,vy:0,damage:10,pierce:1,fire:false,life:1,hitIds:[],rank:1,ally:false,prevX:3.6,prevY:0});
    r.step(dt);if(weak)assert.equal(r.popups[0].tag,'破绽');else assert.equal(r.popups.length,0);
    return 10000-foe.hp;
  }
  nearly(arrowDamage(true)/arrowDamage(false),1.5);
  // Moving a little across the telegraphed axis reduces a graze; a full dodge costs nothing.
  for(const [offset,expectedHp] of [[0,62],[1,82],[1.8,100]]){
    const r=drill();target(r,7,0,'boss');until(r,()=>r.bossAction==='warn',1);
    let remaining=offset;
    while(r.bossAction==='warn'||r.bossAction==='rush'){
      const strength=Math.min(1,remaining/(r.moveSpeed*dt));
      r.step(dt,0,strength);remaining=Math.max(0,remaining-strength*r.moveSpeed*dt);
    }
    assert.equal(r.player.hp,expectedHp);
  }
});

test('XP gates the first draft, completed pairs lead the pool and the chest gives a separate high-rank choice without consuming XP',()=>{
  const g=drill();g.xp=90;frames(g,450);assert.equal(g.phase,'active');
  frames(g,30);assert.equal(g.phase,'upgrade');assert.equal(g.level,2);assert.equal(g.xp,70);assert.equal(g.xpNext,34);
  const t=g.elapsed;g.step(.25,1,1);assert.equal(g.elapsed,t);
  assert.ok(g.choose(g.choices[0].id));assert.ok(g.fx.some(f=>f.kind==='upgrade'));
  const weapons={slash:3,ward:3,bolt:3,fan:3},forms={force:0,vigor:0,tempo:0,magnet:0};
  for(const arm of arms){
    const pair=NIGHT_PAIRS[arm];assert.ok(nightDraft(weapons,forms,false,()=>.5).every(c=>c.id!==arm));
    forms[pair]=1;let hand=nightDraft(weapons,forms,false,()=>.5);
    assert.equal(hand[0].id,arm);assert.equal(hand[0].badge,'兵阵合璧');
    assert.equal(hand[0].pair,pair);forms[pair]=4;
    hand=nightDraft(weapons,forms,true,()=>.5);assert.ok(hand.some(c=>c.id===pair&&c.rank===5));forms[pair]=0;
  }
  assert.equal(nightDraft({slash:4,ward:4,bolt:4,fan:4},{force:4,vigor:4,tempo:4,magnet:4},false,()=>.3).length,3);
  g.weapons.slash=3;g.formations.force=1;target(g,12,0,'vanguard',0);
  const xp=g.xp,level=g.level;g.step(dt);assert.equal(g.phase,'active');assert.equal(g.xp,xp);assert.equal(g.level,level);
  assert.ok(g.lootCrates.length===1 && g.orbs.every(o=>o.magnetized));
  g.player.x=g.lootCrates[0].x;g.player.y=g.lootCrates[0].y;g.step(dt);
  assert.equal(g.weapons.slash,4);assert.equal(g.lootCrates.length,0);assert.ok(!g.chest&&g.slashes.length>=4);
  assert.deepEqual(XP_TABLE.map((_,i)=>xpForLevel(i+1)),XP_TABLE);assert.equal(xpForLevel(15),940);
});

test('seeded 30 and 60 Hz agree through drafts, moving shots, crystal absorption, companion and charging commander',()=>{
  const a=new NightWatch(729,'guandao',{companions:['guan'],treasures:{ma:'dilu'}});
  const b=new NightWatch(729,'guandao',{companions:['guan'],treasures:{ma:'dilu'}});
  const keys=['player','companion','enemies','slashes','zones','projectiles','wardBlades','popups','fallen','orbs',
    'phase','elapsed','wave','weapons','bossAction','level','xp','kills'] as const;
  for(let i=0;i<30*290 && a.phase!=='won' && a.phase!=='lost';i++){
    while(a.phase==='upgrade'){assert.deepEqual(a.choices,b.choices);legalPick(a);legalPick(b);}
    const [x,y]=circle(a);
    a.step(dt,x,y);b.step(dt/2,x,y);b.step(dt/2,x,y);
    if(i%300===0 || a.phase==='won')for(const key of keys)assert.deepEqual(a[key],b[key],key);
  }
  assert.equal(a.phase,'won');assert.equal(b.phase,'won');
  assert.ok(a.elapsed>NIGHT_BOSS_TIME && a.level>=9 && a.level<=15);
});

test('in the same seeded courtyard normal circling and actual upgrades win; pick-first stationary runs lose',()=>{
  for(const seed of [1,23,167,729]){
    for(const active of [false,true]){
      const g=new NightWatch(seed);let lv180=1,vanguard=false,warn=false,first=0;
      for(let t=0;t<30*270 && g.phase!=='won' && g.phase!=='lost';t++){
        while(g.phase==='upgrade'){first||=g.elapsed;if(active)legalPick(g);else assert.ok(g.choose(g.choices[0].id));}
        const [x,y]=active?circle(g):[0,0];g.step(dt,x,y);
        if(g.elapsed<=180.001)lv180=g.level;
        vanguard ||= g.enemies.some(e=>e.kind==='vanguard');warn ||= g.bossAction==='warn';
        assert.ok(g.enemies.length<=MAX_ENEMIES && g.orbs.length<=80 && g.zones.length<=20 && g.projectiles.length<=96);
      }
      assert.equal(g.phase,active?'won':'lost','seed '+seed);
      if(active)assert.ok(lv180>=9 && lv180<=15 && first>=15 && vanguard && warn && g.elapsed>180);
      else assert.equal(g.player.hp,0);
      const t=g.elapsed;g.step(.25,1,1);assert.equal(g.elapsed,t);
      const fresh=new NightWatch(seed);assert.equal(fresh.level,1);assert.equal(fresh.kills,0);
    }
  }
});

test('later reinforcements can arrive simultaneously from opposite gates while the opening keeps its group cadence',()=>{
  const g=new NightWatch(205);g.enemies.length=0;
  frames(g,32);assert.equal(g.enemies.length,0);
  g.step(dt);assert.ok(g.enemies.length>=2 && g.enemies.length<=5);
  g.elapsed=41;
  let pincer=false,side=false;
  for(let wave=0;wave<22;wave++){
    g.enemies.length=0;
    until(g,()=>g.enemies.length>0,1.15);
    for(const e of g.enemies){
      side ||= Math.abs(e.x)>7;
      pincer ||= g.enemies.some(other=>other.x*e.x+other.y*e.y < -60);
    }
  }
  assert.ok(side && pincer);
});

test('skyfire waits for flankers to enter the portrait battlefield while arrows can still intercept them',()=>{
  const g=drill();g.weapons.fan=g.weapons.bolt=1;
  const e=target(g,7,0);
  frames(g,18);
  assert.equal(g.zones.length,0);
  assert.ok(g.projectiles.length>0 || e.hp<10000);
  e.x=4.8;
  until(g,()=>g.zones.length>0,.2);
  assert.ok(Math.abs(g.zones[0].x-g.player.x)<5.3);
});

test('displacement is a damped impulse lasting .18 seconds; rendering keeps each fixed step as two distinct poses',()=>{
  const g=drill(),e=target(g,5,0),control=drill(),neutral=target(control,5,0);
  g.pushEnemy(e,1,0,2.8);assert.equal(e.x,5);
  g.step(dt);control.step(dt);
  assert.ok(e.x-neutral.x>0 && e.x-neutral.x<1.3);
  assert.equal(e.prevX,5);const next=e.x;
  g.step(dt/2);nearly(g.renderAlpha,.5);assert.equal(e.x,next);
  g.step(dt/2);control.step(dt);frames(g,4);frames(control,4);
  nearly(e.x-neutral.x,2.8,.01);assert.equal(e.knockTime,0);
});

test('fused scars keep cutting after a slash, full-pierce fire arrows burst and orbit cuts reduce shield recovery',()=>{
  const slash=drill();slash.weapons.slash=4;target(slash,2.3,0,'guard');
  until(slash,()=>slash.slashes.length===4,.5);slash.weapons.slash=0;
  assert.equal(slash.fx.filter(f=>f.kind==='scar').length,4);
  const late=target(slash,2.8,0,'guard',500);
  frames(slash,9);assert.ok(late.hp<500);frames(slash,21);
  assert.equal(slash.fx.filter(f=>f.kind==='scar').length,0);
  const g=drill(),foe=target(g,3,0),near=target(g,3,1.05);
  g.projectiles.push({x:2.8,y:0,prevX:2.8,prevY:0,id:1,rank:4,ally:false,pierce:1,vx:16,vy:0,life:.5,hitIds:[],fire:true,damage:16});
  g.step(dt);assert.ok(foe.hp<9984 && near.hp<10000);
  assert.ok(g.fx.some(f=>f.kind==='arrowBurst'&&f.radius===1.6));
  g.weapons.ward=4;g.formations.vigor=4;g.shield=false;g.shieldCooldown=6;
  g.step(dt);const b=g.wardBlades[0];target(g,b.x,b.y);
  g.step(dt);assert.ok(g.shieldCooldown<=6-.35-2*dt+1e-8);
});

test('normal chip damage omits labels; critical, weak and heavy hits carry twelve bounded positive integers',()=>{
  const g=drill(),e=target(g,2,0);
  g.hitEnemy(e,13.9,false);assert.equal(g.popups.length,0);
  g.hitEnemy(e,2.6,true);assert.equal(g.popups[0].tag,'助战');assert.equal(g.popups[0].amount,3);
  for(let i=0;i<20;i++)g.hitEnemy(e,14.3,false);
  assert.equal(g.popups.length,12);assert.ok(g.popups.every(p=>/^[0-9]+$/.test(String(p.amount))));
  e.x=30;g.formations.magnet=4;frames(g,300);const before=e.hp;
  g.hitEnemy(e,10,false);nearly(before-e.hp,14.5);
  assert.equal(g.popups[g.popups.length-1].tag,'暴击');
});

test('walking into every camp foot in all four corners stops at its shared scene radius',()=>{
  assert.equal(NIGHT_OBSTACLES.length,32);assert.equal(NIGHT_CAMP_PROPS.length,16);
  const props=[...NIGHT_OBSTACLES,...NIGHT_CAMP_PROPS];
  assert.equal(new Set(props.map(p=>p.x+','+p.y)).size,48);
  const radii={night_tent:1.45,night_cart:.85,night_weapon_rack:.65,night_lantern_post:.36};
  for(const prop of NIGHT_CAMP_PROPS){
    assert.equal(prop.r,radii[prop.key as keyof typeof radii]);assert.equal(prop.flip,prop.x<0);
    const g=drill(),approach=Math.sign(prop.y)*(prop.key==='night_lantern_post'?-1:1),radius=prop.r+.38;
    g.player.x=prop.x;g.player.y=prop.y+approach*(radius+1.1);
    const start=g.player.y;
    for(let i=0;i<30;i++){
      g.step(dt,0,-approach);
      for(const o of props)assert.ok(Math.hypot(g.player.x-o.x,g.player.y-o.y)>=o.r+.38-1e-6,prop.key+' penetrated '+o.x+','+o.y);
    }
    assert.ok(Math.abs(g.player.y-start)>.8,prop.key+' must actually approach under input');
    nearly(Math.hypot(g.player.x-prop.x,g.player.y-prop.y),radius,1e-6);
    assert.ok((g.player.y-prop.y)*approach>0,prop.key+' must stay on its approach side');
  }
});

test('diagonal input slides around tent feet and resolves the narrow rack-lantern overlap',()=>{
  const props=[...NIGHT_OBSTACLES,...NIGHT_CAMP_PROPS];
  for(const tent of NIGHT_CAMP_PROPS.filter(p=>p.key==='night_tent')){
    const g=drill();g.player.x=tent.x-tent.r-.38;g.player.y=tent.y;
    const start={x:g.player.x,y:g.player.y};
    for(let i=0;i<20;i++){
      g.step(dt,1,1);
      for(const o of props)assert.ok(Math.hypot(g.player.x-o.x,g.player.y-o.y)>=o.r+.38-1e-6);
    }
    assert.ok(g.player.x>start.x+.4&&g.player.y>start.y+1.4,'the obstacle preserves tangential motion');
  }
  const rack=NIGHT_CAMP_PROPS.find(p=>p.key==='night_weapon_rack'&&p.x>0&&p.y>0)!;
  const lamp=NIGHT_CAMP_PROPS.find(p=>p.key==='night_lantern_post'&&p.x>0&&p.y>0)!;
  const g=drill();g.player.x=(rack.x+lamp.x)*.5;g.player.y=(rack.y+lamp.y)*.5;
  for(let i=0;i<15;i++){
    g.step(dt,0,1);
    for(const o of [rack,lamp])assert.ok(Math.hypot(g.player.x-o.x,g.player.y-o.y)>=o.r+.38-1e-6);
  }
  assert.ok(g.player.y>(rack.y+lamp.y)*.5+.5);
});

test('an exact obstacle-center placement projects out deterministically without NaN or idle drift',()=>{
  const props=[...NIGHT_OBSTACLES,...NIGHT_CAMP_PROPS];
  for(const prop of props){
    const g=drill();g.player.x=prop.x;g.player.y=prop.y;g.step(dt);
    assert.ok(Number.isFinite(g.player.x+g.player.y));
    for(const o of props)assert.ok(Math.hypot(g.player.x-o.x,g.player.y-o.y)>=o.r+.38-1e-6,'center projection at '+prop.x+','+prop.y);
    const x=g.player.x,y=g.player.y;frames(g,12);nearly(g.player.x,x,1e-6);nearly(g.player.y,y,1e-6);
  }
  const prop=NIGHT_CAMP_PROPS[0],g=drill();g.player.x=prop.x-g.moveSpeed*dt;g.player.y=prop.y;
  g.step(dt,1,0);
  nearly(g.player.x,prop.x-prop.r-.38);nearly(g.player.y,prop.y);
});

test('equipped treasure and rescue pools contain deduplicated usable ids',()=>{
  const g=new NightWatch(27,'spear',{
    treasures:{qi:'jiuzhouyin',shu:'muniu',ma:'chitu',repeat:'muniu',invalid:'unknown'},
    companions:['guan','guan'],captures:['zhao','unknown','zhao'],fallbackOfficer:'guan',
  });
  assert.deepEqual(g.treasureIds,['jiuzhouyin','muniu','chitu']);
  assert.deepEqual(g.rescuePool,['guan','zhao']);
  assert.equal(g.player.maxHp,125);assert.equal(g.muniu.active,true);assert.equal(g.horseId,'chitu');
  assert.equal(g.hasTreasure('muniu'),true);assert.equal(g.hasTreasure('unknown'),false);
});

test('two scheduled rescue flags start off screen; entering for 2.2s or defeating guards recruits at most two officers',()=>{
  const g=new NightWatch(27,'spear',{companions:['guan'],captures:['zhao','hua'],fallbackOfficer:'cao'});
  assert.equal(g.companion,undefined);assert.deepEqual(g.rescuePool.slice(0,3),['guan','zhao','hua']);
  g.player.hp=g.player.maxHp=10000;for(const arm of arms)g.weapons[arm]=0;
  g.elapsed=37.98;g.step(dt);assert.equal(g.rescues.length,1);
  const first=g.rescues[0];assert.equal(first.personId,'guan');assert.equal(first.guards.length,4);
  const distance=Math.hypot(first.x-g.player.x,first.y-g.player.y);assert.ok(distance>=16&&distance<=24);
  assert.ok(Math.abs(first.x-g.player.x)>SPAWN_SAFE_X||Math.abs(first.y-g.player.y)>SPAWN_SAFE_Y);
  g.player.x=first.x;g.player.y=first.y;frames(g,65);assert.equal(g.companions.length,0);
  g.step(dt);assert.equal(g.companions.length,1);assert.ok(first.rescued);assert.match(g.rescueBanner,/关羽.*破围参战/);
  g.elapsed=104.98;g.step(dt);const second=g.rescues[1];assert.equal(second.personId,'zhao');
  for(const e of g.enemies)if(second.guards.includes(e.id))e.hp=0;
  g.step(dt);assert.equal(g.companions.length,2);assert.ok(second.rescued);assert.equal(g.companion?.id,'guan');
  g.elapsed=150;frames(g,60);assert.equal(g.rescues.length,2);assert.equal(g.companions.length,2);
});

test('all four arms and formations retain rank-five offers, burst immediately, and scale beyond rank four',()=>{
  for(const id of [...arms,'force','vigor','tempo','magnet'] as const){
    const g=drill();Object.assign(g.weapons,{slash:4,ward:4,bolt:4,fan:4});Object.assign(g.formations,{force:4,vigor:4,tempo:4,magnet:4});
    const e=target(g,2,0),hp=e.hp,elapsed=g.elapsed;
    take(g,id);assert.equal(g.elapsed,elapsed);assert.ok(e.hp<hp||g.projectiles.length>0);
    assert.match(g.buffText,/★4\+1/);assert.ok(g.buffTime>0);
    for(let i=0;i<12;i++)take(g,id);
    assert.equal((arms.includes(id as NightArm)?g.weapons[id as NightArm]:g.formations[id as keyof typeof g.formations]),17);
    assert.ok(g.projectiles.length<=96&&g.slashes.length<=16&&g.fx.length<=28);
    g.step(dt);assert.ok(Number.isFinite(g.attackSpeed+g.rangeMultiplier+g.player.hp));
  }
  const g=drill();g.weapons.bolt=4;g.formations.tempo=1;
  take(g,'bolt');assert.equal(g.projectiles.length,8);assert.ok(g.projectiles.every(p=>p.fire&&p.damage>14));
  const w=drill();w.weapons.ward=5;w.step(dt);assert.equal(w.wardBlades.length,10);
  const slash=drill();slash.weapons.slash=5;target(slash,2,0);until(slash,()=>slash.slashes.length>0,.4);
  assert.equal(slash.slashes.length,5);assert.ok(slash.slashes.every(s=>s.radius>4.9));
});

test('captains and vanguards drop real glowing caches, pickup upgrades without opening a remote card',()=>{
  const g=drill();const captain=target(g,12,0,'guard',0);captain.elite=true;
  target(g,16,0,'vanguard',0);g.step(dt);
  assert.equal(g.phase,'active');assert.equal(g.lootCrates.length,2);
  const c=g.lootCrates[0],old=g.powerScore;
  g.player.x=c.x;g.player.y=c.y;g.step(dt);assert.equal(g.lootCrates.length,1);
  assert.equal(g.phase,'active');assert.equal(g.powerScore,old+1);assert.ok(g.buffTime>0&&g.fx.some(f=>f.kind==='upgrade'));
});

test('the director increases the actual off-screen reinforcement density as elapsed time and power rise',()=>{
  const low=new NightWatch(8),high=new NightWatch(8);low.enemies.length=high.enemies.length=0;
  assert.equal(low.enemyCap,48);
  Object.assign(high.weapons,{slash:7,ward:7,bolt:7,fan:7});Object.assign(high.formations,{force:6,vigor:6,tempo:6,magnet:6});high.elapsed=130;
  assert.equal(high.enemyCap,110);assert.ok(high.powerScore>low.powerScore);
  frames(low,100);frames(high,100);
  assert.ok(high.enemies.length>low.enemies.length*2);assert.ok(high.enemies.length<=MAX_ENEMIES);
  assert.ok(high.enemies.some(e=>e.elite));
});

function hurt(g:NightWatch,amount:number,boss=false,collision=false){
  (g as unknown as {takeDamage(n:number,b:boolean,c:boolean):void}).takeDamage(amount,boss,collision);
}
function equipped(id:string){return drill('spear',{treasures:{['test']:id,...(['chitu','dilu','jingfan','jueying'].includes(id)?{ma:id}:{})}});}

test('six books and JinFan alter real lightning, healing, XP, penetration, response and telegraph mechanics',()=>{
  const thunder=equipped('taiping'),foe=target(thunder,10,0);frames(thunder,181);
  assert.ok(foe.hp<10000&&foe.stunTime!>0);assert.ok(thunder.visualFx.some(f=>f.kind==='treasureThunder'));
  const heal=equipped('qingnang');heal.player.hp=50;frames(heal,30);nearly(heal.player.hp,51.6);
  const xp=equipped('mengde');xp.orbs.push({id:99,x:0,y:0,tier:1,value:4,magnetized:false});xp.step(dt);assert.equal(xp.xp,5);
  const pierce=equipped('fengshitu');pierce.weapons.bolt=1;target(pierce,7,0);until(pierce,()=>pierce.projectiles.length>0,.5);assert.equal(pierce.projectiles[0].pierce,4);
  const points=[3.5,5,6.5,8].map(x=>target(pierce,x,0));pierce.weapons.bolt=0;pierce.projectiles.splice(1);frames(pierce,20);
  assert.ok(10000-points[1].hp>10000-points[0].hp);
  const response=equipped('yingbianbingshu');hurt(response,5);assert.ok(response.attackSpeed>1);const e=target(response,2,0);response.hitEnemy(e,10,false);nearly(10000-e.hp,12.5);
  const warning=equipped('xingjunyaolue');nearly(warning.bossWarningDuration,1.2);
  const base=drill(),jin=equipped('jinfanling');for(let i=0;i<100;i++){target(base,30,0,'raider',0);target(jin,30,0,'raider',0);}base.step(dt);jin.step(dt);
  assert.equal(base.lootCrates.length,0);assert.ok(jin.lootCrates.length>0);
});

test('seven rarities produce initial draft, one-time revival, roaming ox, shield, collision reduction, armor break and boss resistance',()=>{
  const seal=new NightWatch(11,'spear',{treasures:{qi:'yuxi'}});assert.equal(seal.phase,'upgrade');assert.equal(seal.level,1);assert.equal(seal.choices.length,3);
  const lamp=equipped('qixing');hurt(lamp,1000);assert.equal(lamp.player.hp,45);hurt(lamp,1000);assert.equal(lamp.player.hp,0);
  const ox=equipped('muniu');ox.orbs.push({id:999,x:6,y:0,tier:1,value:1,magnetized:false});const e=target(ox,4,0);frames(ox,25);
  assert.ok(ox.muniu.active&&ox.muniu.x>1);assert.ok(ox.orbs[0]?.magnetized||ox.collectedOrbs>0);assert.ok(e.hp<10000);
  const shield=equipped('huxinjing');frames(shield,361);assert.ok(shield.shield);hurt(shield,50);assert.equal(shield.player.hp,100);assert.ok(!shield.shield);
  const iron=equipped('tiebifu');hurt(iron,20,false,true);assert.equal(iron.player.hp,85);
  const drum=equipped('pozhengu'),enemy=target(drum,3,0);drum.hitEnemy(enemy,20,true);nearly(10000-enemy.hp,24);assert.equal(enemy.armorBreak,2);
  const jiuzhou=equipped('jiuzhouyin');assert.equal(jiuzhou.player.maxHp,125);hurt(jiuzhou,20,true);assert.equal(jiuzhou.player.hp,109);
});

test('four horses have separate movement, dodge, damage protection and travelled-distance stomp effects',()=>{
  const red=equipped('chitu'),white=equipped('dilu'),sail=equipped('jingfan'),shadow=equipped('jueying');
  nearly(red.moveSpeed,6);nearly(sail.moveSpeed,5.52);nearly(white.moveSpeed,5.376);
  hurt(white,20);assert.equal(white.player.hp,100);hurt(white,20);assert.equal(white.player.hp,80);
  hurt(shadow,20);assert.equal(shadow.player.hp,84);
  const e=target(red,9,0);frames(red,45,1,0);assert.ok(red.fx.some(f=>f.kind==='force'));assert.ok(e.hp<10000);
  const boss=target(sail,7,0,'boss');sail.player.hp=50;until(sail,()=>sail.bossAction==='warn',1);
  while(sail.bossAction==='warn'||sail.bossAction==='rush')sail.step(dt,0,1);
  assert.equal(sail.player.hp,55);assert.ok(boss.hp>0);
});

test('rescued officers seek dense enemy groups 2.8–6 metres around the general and move/fight using real vectors',()=>{
  const g=drill();g.companions.push(new NightWatchCompanion('guan'),new NightWatchCompanion('zhao'));
  for(let i=0;i<8;i++)target(g,7+i*.05,1);
  frames(g,12);
  for(const ally of g.companions){assert.ok(ally.strideDist>.3);assert.ok(ally.facingX>0);}
  frames(g,90);
  for(const ally of g.companions)assert.ok(ally.x>0&&ally.strideDist>1);
  assert.ok(g.companions.some(c=>c.slashAnim>0||c.fx.length>0));
  assert.ok(g.enemies.some(e=>e.hp<10000));
});

test('reward attacks appear in the click frame and their audio survives fractional display steps exactly once',()=>{
  for(const id of ['bolt','force'] as const){
    const g=drill();take(g,id);
    if(id==='bolt')assert.ok(g.projectiles.length>0);
    else assert.ok(g.fx.some(f=>f.kind==='force'));
    g.step(dt/2);assert.equal(g.events.length,0);
    g.step(dt/2);assert.equal(g.events.filter(e=>e.kind===(id==='bolt'?'bolt':'oil')).length,1);
    g.step(dt);assert.equal(g.events.filter(e=>e.kind===(id==='bolt'?'bolt':'oil')).length,0);
  }
});

test('rescue guards remain damageable when the general leaves the rescue radius',()=>{
  const g=new NightWatch(16);g.elapsed=37.98;g.step(dt);const rescue=g.rescues[0];
  const guard=g.enemies.find(e=>rescue.guards.includes(e.id))!,hp=guard.hp;
  g.hitEnemy(guard,7,false);assert.ok(guard.hp<hp,'offscreen guard still accepts actual projectile/area hits');
  const x=guard.x,y=guard.y;g.step(dt);assert.equal(guard.x,x);assert.equal(guard.y,y);
});

test('refinement continues real benefits past projectile caps and descriptions stop promising capped extras',()=>{
  for(const rank of [24,40]){
    for(const arm of arms){
      const g=drill();g.weapons[arm]=rank;Object.assign(g.formations,{force:1,vigor:1,tempo:1,magnet:1});
      const e=target(g,2,0,'guard',1e8);
      take(g,arm);const current=g.weapons[arm];assert.equal(current,rank+1);
      if(arm==='bolt'){assert.equal(g.projectiles.length,24);assert.ok(g.projectiles[0].damage>14*(1+.12*(rank-4)));}
      else if(arm==='ward'){assert.equal(g.wardBlades.length,24);assert.ok(g.wardBlades[0].x**2+g.wardBlades[0].y**2>16);}
      else if(arm==='slash')assert.ok(g.slashes.every(s=>s.radius>4.9*(1+.08*(rank-4))));
      else assert.ok(g.zones[0].radius>(1.9+1.2)*1.18*(1+.08*(rank-4)));
      assert.ok(e.hp<1e8||g.projectiles.length>0);
    }
    const vigor=drill();vigor.formations.vigor=rank;const max=vigor.player.maxHp;take(vigor,'vigor');assert.equal(vigor.player.maxHp,max+5);
    const cards=nightDraft({slash:rank,ward:rank,bolt:rank,fan:rank},{force:rank,vigor:rank,tempo:rank,magnet:rank},true,()=>.5);
    assert.ok(cards.every(c=>!c.detail.includes('追加')));
  }
});

test('empty-field skyfire acquisition still demonstrates every new pillar immediately',()=>{
  const g=drill();g.weapons.fan=3;g.formations.magnet=1;
  take(g,'fan');assert.equal(g.zones.length,4);assert.ok(g.zones.every(z=>z.awakened&&z.life===2.2));
  assert.equal(new Set(g.zones.map(z=>z.x+','+z.y)).size,4);
});

test('two officers keep separate flanks around a shared dense target while continuing real charges',()=>{
  const a=new NightWatchCompanion('lubu'),b=new NightWatchCompanion('dong');
  a.x=-1.7;a.y=-.6;b.x=1.7;b.y=-.6;
  const enemies:NightEnemy[]=Array.from({length:12},(_,i)=>({id:i,kind:'guard',x:7.5+(i%4)*.25,y:(Math.floor(i/4)-1)*.3,
    prevX:0,prevY:0,hp:1e8,maxHp:1e8,hit:0,windup:0}));
  let attacks=0,hits=0;const gaps:number[]=[];
  const host={player:{x:0,y:0,hp:100,maxHp:100},enemies,companions:[a,b],moveSpeed:4.8,arenaHalf:60,
    hitEnemy(e:NightEnemy,damage:number){e.hp-=damage;hits++;},pushEnemy(){},shootAlly(){},grantShield(){},signalAssist(){attacks++;}};
  // High-HP immovable training enemies keep both officers targeting the same cluster.
  for(let i=0;i<600;i++){
    for(const ally of host.companions)ally.tick(host,dt,0);
    if(i>=300)gaps.push(Math.hypot(a.x-b.x,a.y-b.y));
  }
  gaps.sort((x,y)=>x-y);
  assert.ok(gaps[Math.floor(gaps.length/2)]>1.5,'officers must not converge into one sustained silhouette');
  assert.ok(gaps.filter(d=>d<.1).length<gaps.length*.1,'brief common-target attacks must not become a lasting stack');
  assert.ok(attacks>=10&&hits>0,'spacing must preserve active charges and their damage');
});
