import test from 'node:test';
import assert from 'node:assert/strict';
import {createBattle} from '../assets/scripts/formal/battle';
import {FormalStore} from '../assets/scripts/formal/store';
import {CHAPTERS} from '../assets/scripts/formal/data';
import {constrainMarch} from '../assets/scripts/formal/RouteCollision';

const orders=[null,'elite','few-supplies','double-officers'];
const store=new FormalStore({getItem:()=>null,setItem:()=>{}});
const create=(chapter:number,replayOrder:string|null,cities:string[])=>createBattle({chapter,
 lineup:{...store.loadout(),replayOrder,nightGarrisons:cities,nightAwakenedArms:['ward']},
 renderer:{},viewport:{W:390,H:844,top:47,bottom:34},seed:7});
const plain=(value:unknown)=>JSON.parse(JSON.stringify(value));

test('night aid remains physically reachable across twenty chapters and every replay order without moving original events',()=>{
 for(let chapter=0;chapter<CHAPTERS.length;chapter++)for(const order of orders){
  const original=create(chapter,order,[]),withAid=create(chapter,order,['c02']);
  const route=withAid.state.course,aid=route.filter((e:any)=>e.kind==='nightAid');
  assert.equal(aid.length,1);
  assert.deepEqual(plain(route.filter((e:any)=>e.kind!=='nightAid')),plain(original.state.course));
  assert.equal(original.state.nightAid.unlocked,false);
  const walls=route.filter((e:any)=>e.type==='wall'),crate=aid[0];
  const reachable=constrainMarch(walls,crate.d-.1,crate.d,crate.x,crate.x);
  assert.equal(reachable.dist,crate.d,`chapter ${chapter+1} / ${order}: wall blocks crate approach`);
  assert.equal(reachable.x,crate.x,`chapter ${chapter+1} / ${order}: crate is in blocked half-road`);
  for(const wall of walls.filter((w:any)=>crate.d>=w.d-1.2&&crate.d<=w.d+w.len+1.2))
   assert.ok(crate.x*wall.side<=-.42,`chapter ${chapter+1} / ${order}: no pickup tolerance at wall edge`);
 }
});

test('chapter eleven and twelve collect authored night aid by ordinary march steps through their side-wall sections',()=>{
 for(const chapter of [10,11])for(const order of orders){
  const b=create(chapter,order,['c02']),s=b.state;
  const aid=s.course.find((e:any)=>e.kind==='nightAid');
  const wall=s.course.find((e:any)=>e.type==='wall'&&aid.d>=e.d-1.2&&aid.d<=e.d+e.len+1.2);
  assert.ok(wall,'regression must exercise the original wall overlap');
  // Isolate the authored wall section, beginning before its entry. Movement,
  // spawning, collision and pickup all run through the normal battle step.
  s.course=s.course.filter((e:any)=>e===wall||e===aid);s.ci=0;s.ents=[];
  s.dist=wall.d-3;s.heroX=s.targetX=0;b.move(aid.x);
  const begin=s.dist;
  for(let tick=0;tick<900&&!s.stats.crates.nightAid;tick++)b.step();
  assert.ok(s.dist>begin+3,'hero must walk past the wall entry');
  assert.equal(s.stats.crates.nightAid,1,`chapter ${chapter+1} / ${order}: cache was not picked up`);
  assert.equal(s.nightAid.volleys,1);
  assert.ok(b.snapshot().nightAid.remaining>7.9);
 }
});
