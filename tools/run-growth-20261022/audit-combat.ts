import fs from 'node:fs';
import crypto from 'node:crypto';
import {createBattle} from '../../assets/scripts/formal/battle';
import {FormalStore, FORMAL_KEY} from '../../assets/scripts/formal/store';
import {CHAPTERS, difficultyFor, marchSpeed} from '../../assets/scripts/formal/data';
import {combatReviewTarget} from '../../assets/scripts/formal/CombatReviewPolicy';
import {configureLegalLoadout} from '../r3-combat/legal-loadout';
const out='.cache/iphone-quick/run-growth-20261022';
const auditPhase=process.env.YILU_AUDIT_PHASE||'rerun';
const files=['battle.ts','data.ts','CombatTuning.ts','EnemyProfiles.ts','store.ts','CombatReviewPolicy.ts','RunGrowth.ts'];
const hashes=Object.fromEntries(files.map(f=>[f,crypto.createHash('sha256').update(fs.readFileSync('assets/scripts/formal/'+f)).digest('hex')]));
const makeStore=(save?:any)=>{const m=new Map<string,string>();if(save)m.set(FORMAL_KEY,JSON.stringify(save));return new FormalStore({getItem:(k:string)=>m.get(k)??null,setItem:(k:string,v:string)=>void m.set(k,v)});};
function coarse(s:any,gateOnly=false){
 const es=s.entities.filter((e:any)=>e.z>-1&&e.z<25&&!e.dead),lanes=[-.5,0,.5];
 const danger=(s.telegraphs||[]).filter((t:any)=>t.end>s.t&&s.t>=t.created+.45).flatMap((t:any)=>t.bands);
 const safe=lanes.filter(x=>danger.every(([l,r]:any)=>x<l-.08||x>r+.08));
 if(danger.some(([l,r]:any)=>s.x>=l-.08&&s.x<=r+.08)&&safe.length)return safe.sort((a,b)=>Math.abs(a-s.x)-Math.abs(b-s.x))[0];
 if(s.boss)return 0;
 const gate=es.filter((e:any)=>e.type==='gate'&&!e.passed&&e.z<9&&e.val>0).sort((a:any,b:any)=>a.z-b.z)[0];if(gate)return gate.x;
 if(!gateOnly){const crate=es.filter((e:any)=>e.type==='crate'&&!e.open&&e.z<18).sort((a:any,b:any)=>a.z-b.z)[0];if(crate)return crate.x;
 const enemy=es.filter((e:any)=>e.type==='enemy'&&e.z>1).sort((a:any,b:any)=>a.z-b.z)[0];if(enemy)return lanes.sort((a,b)=>Math.abs(a-enemy.x)-Math.abs(b-enemy.x))[0];}
 return 0;
}
function run(chapter:number,store:any,policy:string,seed=7919){
 const b=createBattle({chapter,lineup:store.loadout(),seed}),s=b.state,crates=new Map(),arrows=new Map(),rows:any[]=[],seen=new WeakSet(),timeline:any[]=[],samples:any[]=[];
 let prev='',lastSample=-1;
 for(let tick=0;tick<60*300&&!s.ended;tick++){
  if(tick%(policy==='exact'?6:24)===0){const snap=b.snapshot();const x=policy==='exact'?combatReviewTarget(snap,'normal'):coarse(snap,policy==='gate-only');if(x!==null)b.move(x);}
  b.step();b.drainAudioEvents();
  for(const e of s.ents){if(e.type==='crate'){const q=crates.get(e.id)||{id:e.id,kind:e.kind,gives:e.gives,initialHP:e.max,routeSecond:e.d/marchSpeed(chapter),firstSeen:s.t,openedAt:null};if(e.open&&!q.openedAt)q.openedAt=s.t;q.lastHP=e.hp;q.lastZ=e.d-s.dist;crates.set(e.id,q);}}
  for(const a of s.arrows){if(!arrows.has(a.projectileId)){const e=s.ents.find((e:any)=>e.id===a.target);arrows.set(a.projectileId,{id:a.projectileId,t:s.t,arms:a.arms,target:a.target,targetKind:e?.enemyKind||e?.type||(a.target==='boss'?'boss':'none'),targetPhase:e?.phase,initialZ:e?.d-s.dist,tz:a.tz,dur:a.dur,damage:a.dmg,hits:0});}}
  for(const row of b.ledger)if(!seen.has(row)){seen.add(row);rows.push(row);if(row.kind==='damage'&&row.source==='troop'&&arrows.has(row.projectileId))arrows.get(row.projectileId).hits++;}
  const state=JSON.stringify({weapon:s.weapon,tier:s.tier,arms:s.arms,companions:s.companions.map((c:any)=>c.id),slots:s.slots});
  const growth=JSON.stringify({weapon:s.weapon,tier:s.tier,arms:s.arms,companions:s.companions.map((c:any)=>c.id),growth:s.growth,growthStats:s.growthStats,slots:Object.fromEntries(Object.entries(s.slots).map(([k,v]:any)=>[k,v.id]))});
  if(growth!==prev){timeline.push({t:s.t,...JSON.parse(growth),troops:s.troops});prev=growth;}
  if(Math.floor(s.t/10)>lastSample){lastSample=Math.floor(s.t/10);const life=Object.values(s.enemyLifecycle) as any[];samples.push({t:s.t,troops:s.troops,tier:s.tier,arms:s.arms,growth:JSON.parse(JSON.stringify(s.growth)),growthStats:{...s.growthStats},damageSources:{...s.damageSources},spawned:life.filter(l=>l.events.some((e:any)=>e.stage==='spawned')).length,killed:life.filter(l=>l.events.some((e:any)=>e.stage==='death')).length,passed:life.filter(l=>l.events.some((e:any)=>e.reason==='passed-rear-boundary')&&!l.events.some((e:any)=>e.stage==='death')).length});}
 }
 const snap=b.snapshot(),life=snap.enemyLifecycle as any[];const enemyCounts=(kind?:string)=>{const list=life.filter(l=>(!kind||l.enemyKind===kind)&&l.events.some((e:any)=>e.stage==='spawned'));return {spawned:list.length,killed:list.filter(l=>l.events.some((e:any)=>e.stage==='death')).length,passed:list.filter(l=>l.events.some((e:any)=>e.reason==='passed-rear-boundary')&&!l.events.some((e:any)=>e.stage==='death')).length};};
 const arrowRows=[...arrows.values()] as any[];const accuracy=Object.fromEntries([...new Set(arrowRows.map(a=>a.targetPhase||a.targetKind))].map(phase=>{const as=arrowRows.filter(a=>(a.targetPhase||a.targetKind)===phase);return [phase,{fired:as.length,hitAny:as.filter(a=>a.hits).length,hitRate:as.filter(a=>a.hits).length/as.length}]}));
 const summary={chapter:chapter+1,policy,seed,lineup:store.loadout(),phase:snap.phase,time:snap.t,troops:snap.troops,enemyCounts:enemyCounts(),byEnemy:Object.fromEntries([...new Set(life.map(l=>l.enemyKind))].map(k=>[k,enemyCounts(k)])),crates:[...crates.values()],timeline,samples,arrowAccuracy:accuracy,stats:snap.stats,damageSources:snap.damageSources,defeatedBossId:snap.defeatedBossId,defeatedOfficerIds:snap.defeatedOfficerIds,runGot:snap.runGot,routeXP:snap.routeXP,damageBySource:Object.fromEntries([...new Set(rows.filter(r=>r.kind==='damage').map(r=>r.source))].map(source=>[source,rows.filter(r=>r.kind==='damage'&&r.source===source).reduce((n,r)=>n+r.amount,0)]))};
 return {summary,snapshot:snap,rows,arrowRows};
}
const runs:any[]=[];const natural=makeStore();let beforeThird:any=null;
for(let c=0;c<20;c++){if(c===2)beforeThird=JSON.parse(JSON.stringify(natural.data));const r=run(c,natural,'coarse');runs.push({label:'natural-unconfigured-'+(c+1),...r});const s=r.summary;const ok=natural.settle({id:'natural-'+c,chapter:c,won:s.phase==='won',troops:s.troops,treasures:s.runGot,defeatedBossId:s.defeatedBossId,defeatedOfficerIds:s.defeatedOfficerIds,routeXP:s.routeXP});natural.acknowledgePresentation();if(!ok||s.phase!=='won')break;}
if(beforeThird){for(const policy of ['exact','coarse','gate-only'])runs.push({label:'chapter3-unconfigured-'+policy,...run(2,makeStore(beforeThird),policy)});
 const weapon=makeStore(beforeThird);weapon.selectWeapon('guding');runs.push({label:'chapter3-weapon-only-coarse',...run(2,weapon,'coarse')});
 const legal=makeStore(beforeThird);configureLegalLoadout(legal);for(const policy of ['exact','coarse'])runs.push({label:'chapter3-configured-'+policy,...run(2,legal,policy)});
}
const report={hashes,hashesAfter:Object.fromEntries(files.map(f=>[f,crypto.createHash('sha256').update(fs.readFileSync('assets/scripts/formal/'+f)).digest('hex')])),naturalSave:natural.data,method:'Fresh FormalStore; sequential chapters 1 through the first loss or 20 with coarse visible-scene decisions every 0.4s, no upgrade/equip. Chapter3 branches clone its real earned save. exact=existing QA policy 0.1s; coarse=three lanes,0.45s telegraph reaction, positive gates9z, crates18z, nearest enemy; gate-only ignores crates/enemy aim. No real phone touch/performance claim.',runs:runs.map(({label,summary})=>({label,...summary}))};
fs.writeFileSync(out+'/early-'+auditPhase+'.json',JSON.stringify(report,null,2));fs.writeFileSync(out+'/early-'+auditPhase+'-detail.json',JSON.stringify(runs,null,2));
console.log(JSON.stringify({sourceStable:JSON.stringify(report.hashes)===JSON.stringify(report.hashesAfter),completed:natural.completed,xp:natural.data.xp,runs:report.runs.map(r=>({label:r.label,phase:r.phase,time:r.time,troops:r.troops,enemies:r.enemyCounts,crateOpened:r.crates.filter((c:any)=>c.openedAt).length,crates:r.crates.length,earliestArms:r.timeline.find((v:any)=>v.arms!=='bow')?.t,finalGrowth:r.timeline.at(-1)?.growth}))},null,2));
