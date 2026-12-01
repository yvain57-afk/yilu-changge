import test from 'node:test';
import assert from 'node:assert/strict';
import {NightEnemyIndex,nightEnemyIndex} from '../assets/scripts/formal/NightEnemyIndex';
import {NightWatch,type NightEnemy,NIGHT_COLLISION_PROPS} from '../assets/scripts/formal/NightWatch';
import {NightPickupSound} from '../assets/scripts/formal/NightPickupSound';
import {nightSlashLightScale} from '../assets/scripts/formal/NightWatchEffects';
import {ArenaCamera,nightEdgeGuides} from '../assets/scripts/formal/NightWatchView';
import {NIGHT_DEBRIS,NIGHT_STONE_REGIONS} from '../assets/scripts/formal/NightEnvironment';
import {WeaponSoundMixer} from '../assets/scripts/formal/WeaponSfx';

const enemy=(id:number,x:number,y:number):NightEnemy=>({id,x,y,prevX:x,prevY:y,hp:100,maxHp:100,hit:0,windup:0,kind:'guard'});
const brute=(e:NightEnemy,enemies:NightEnemy[],radius:number)=>enemies.filter(o=>o.hp>0&&(o.x-e.x)**2+(o.y-e.y)**2<radius**2).length;

test('spatial density matches strict-radius brute force after motion, death, revival, replacement and reorder',()=>{
  const enemies=Array.from({length:110},(_,i)=>enemy(i,(i%11-5)*2.4,Math.floor(i/11)*2.1-10)),index=new NightEnemyIndex();
  const verify=()=>{index.sync(enemies);for(const radius of [2.3,3.2,3.6])for(const e of enemies)assert.equal(index.density(e,radius),brute(e,enemies,radius));};
  verify();enemies[1].x=enemies[0].x+3.2;enemies[1].y=enemies[0].y;verify();
  enemies[0].x=-20;enemies[1].hp=0;verify();enemies[1].hp=5;verify();
  enemies.splice(5,1,enemy(999,60,-60));enemies.reverse();verify();enemies.push(enemy(1000,-60,60));verify();
  enemies.splice(0,17);verify();enemies.length=0;verify();enemies.push(enemy(10,0,0));verify();
  for(let i=0;i<32;i++)enemies.push(enemy(i+20,0,0));verify();
});
test('two officers share cached density without stale same-length replacement and skip tiny populations',()=>{
  const host={enemies:Array.from({length:110},(_,i)=>enemy(i,(i%11)*3,Math.floor(i/11)*3))};
  const index=nightEnemyIndex(host)!;for(const e of host.enemies)index.density(e,3.2);
  const first=index.comparisons;assert.ok(first<110*110*.3,`comparisons ${first}`);
  assert.equal(nightEnemyIndex(host),index);for(const e of host.enemies)index.density(e,3.2);assert.equal(index.comparisons,first);
  host.enemies[0]=enemy(999,90,90);assert.equal(nightEnemyIndex(host)!.density(host.enemies[0],3.2),1);
  host.enemies.length=16;assert.equal(nightEnemyIndex(host),undefined);
});
test('pickup cadence caps a long collection burst, resets on idle/restart and reduced motion keeps fixed cadence',()=>{
  const sound=new NightPickupSound();let count=0,previous=-Infinity;
  for(let i=0;i<300;i++){
    const t=i/30,gain=sound.collect(t,3);
    if(gain!==undefined){assert.ok(gain>=1&&gain<=1.2);assert.ok(t-previous>=.095-1e-9);previous=t;count++;}
  }
  assert.ok(count>=90&&count<=101);assert.equal(sound.collect(12,1),1.025);
  assert.equal(sound.collect(0,1),1.025);sound.reset();assert.equal(sound.collect(0,1,true),1);
  assert.equal(sound.collect(.1,8,true),undefined);assert.equal(sound.collect(.17,1,true),1);
  assert.equal(sound.collect(.5,0),undefined);
});
test('pickup emphasis uses the existing shared audio voice and volume limits',()=>{
  let time=0;const voice={playing:false,volume:0,play(){this.playing=true;},stop(){this.playing=false;}};
  const mixer=new WeaponSoundMixer({gather:voice},()=>time);
  mixer.enqueueLegacy('gather',undefined,50);assert.equal(voice.volume,.192);
  for(let i=0;i<60;i++){time+=30;voice.playing=false;mixer.enqueueLegacy('gather',undefined,1.2);}
  assert.ok(mixer.counters.peakVoices<=3);assert.ok(mixer.counters.peakVolume<=.65);assert.ok(mixer.counters.suppressedRate>0);
  mixer.clear();assert.equal(voice.playing,false);
});
test('dense slash light is bounded and calm lowers it without deleting the coloured wave',()=>{
  assert.equal(nightSlashLightScale(1),1);assert.ok(nightSlashLightScale(16)<.45);
  assert.equal(nightSlashLightScale(100),.42);assert.equal(nightSlashLightScale(100,true),.315);
});
test('only nearest offscreen loot is guided and danger/rescue win occupied edge positions',()=>{
  const run=new NightWatch(1,'spear'),c=new ArenaCamera(),s={W:390,H:844,top:31,bottom:26};c.set(run,s,0,true);
  run.elapsed=50;run.lootCrates.push({id:1,x:30,y:0},{id:2,x:-40,y:0});
  assert.equal(nightEdgeGuides(c,run,s).filter(g=>g.kind==='loot').length,1);
  run.rescues.push({id:4,x:32,y:0,officerId:'zhao',progress:0,rescued:false,guards:[]} as any);
  let guides=nightEdgeGuides(c,run,s);assert.ok(guides.some(g=>g.kind==='rescue'));assert.ok(!guides.some(g=>g.kind==='loot'));
  run.eliteWarning={x:32,y:0,life:1} as any;guides=nightEdgeGuides(c,run,s);
  assert.deepEqual(guides.map(g=>g.kind),['elite']);
  run.eliteWarning=undefined as any;run.rescues[0].rescued=true;run.lootCrates[0].x=0;
  assert.equal(nightEdgeGuides(c,run,s).find(g=>g.kind==='loot')?.distance,40);
});
test('grass detail has mirrored variants, full-angle variation and clearance from roads and collision feet',()=>{
  assert.ok(NIGHT_DEBRIS.length>100&&NIGHT_DEBRIS.length<330);
  assert.ok(NIGHT_DEBRIS.some(v=>v.flip)&&NIGHT_DEBRIS.some(v=>!v.flip));
  assert.ok(NIGHT_DEBRIS.some(v=>v.angle>Math.PI*1.5));
  for(const v of NIGHT_DEBRIS){
    assert.ok(!NIGHT_STONE_REGIONS.some(([l,b,r,t])=>v.x>=l-.8&&v.x<=r+.8&&v.y>=b-.8&&v.y<=t+.8));
    assert.ok(!NIGHT_COLLISION_PROPS.some(o=>(v.x-o.x)**2+(v.y-o.y)**2<(o.r+.6)**2));
  }
});
