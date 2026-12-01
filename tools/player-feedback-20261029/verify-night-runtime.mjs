// Execute the actual Cocos release modules, not a separate TypeScript compilation.
// This catches loose-mode iterable lowering that source-level tests cannot see.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';

export function verifyNightRelease(root) {
  const records=new Map(),loaded=new Map();
  const cc={cclegacy:{_RF:{push(){},pop(){}}}};
  const resolve=(name,parent)=>name.startsWith('.')?new URL(name,parent).href:name;
  function load(name){
    if(name==='cc')return cc;
    if(loaded.has(name))return loaded.get(name);
    const record=records.get(name);if(!record)throw Error('Missing release module '+name);
    const output={};loaded.set(name,output);
    const declared=record.declare((key,value)=>{
      if(typeof key==='string')output[key]=value;else Object.assign(output,key);
      return value;
    },{meta:{url:name}});
    record.dependencies.forEach((dep,i)=>declared.setters?.[i]?.(load(resolve(dep,name))));
    declared.execute();return output;
  }
  const context=vm.createContext({console,System:{register(name,dependencies,declare){
    if(typeof name!=='string'){
      // The engine's helper bundle is enclosed in an anonymous registration.
      const wrapper=dependencies(()=>{},{});assert.equal(name.length,0);wrapper.execute();return;
    }
    records.set(name,{dependencies,declare});
  }}});
  for(const file of ['src/chunks/bundle.js','assets/main/index.js']){
    vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),context,{filename:file,timeout:10000});
  }
  const {NightWatch}=load('chunks:///_virtual/NightWatch.ts');
  const {TREASURES}=load('chunks:///_virtual/data.ts');
  const ids=Object.keys(TREASURES);assert.equal(ids.length,18);
  for(const id of ids){
    const run=new NightWatch(7,'spear',{treasures:{[TREASURES[id].slot]:id}});
    assert.deepEqual(Array.from(run.treasureIds),[id],'release treasure IDs must be flat strings: '+id);
    assert.equal(run.hasTreasure(id),true);
    if(id==='jiuzhouyin')assert.equal(run.player.maxHp,125);
    if(id==='muniu')assert.equal(run.muniu.active,true);
    if(id==='yuxi')assert.equal(run.phase,'upgrade');
  }
  const run=new NightWatch(7,'spear',{companions:['lubu','lubu'],captures:['zhao'],fallbackOfficer:'dong',treasures:{dian:'taiping',qi:'huxinjing',ma:'chitu'}});
  assert.deepEqual(Array.from(run.rescuePool),['lubu','zhao','dong','guan'],'release rescue IDs must stay flat, ordered and unique');
  assert.deepEqual(Array.from(run.treasureIds),['taiping','huxinjing','chitu']);
  assert.equal(run.companions.length,0);assert.equal(run.mounted,true);
  const {NightWatchCompanion}=load('chunks:///_virtual/NightWatchCompanion.ts');
  const pair=['lubu','dong'].map(id=>new NightWatchCompanion(id));pair[1].x=1.7;
  const host={companions:pair,player:{x:0,y:0,hp:100,maxHp:100},moveSpeed:4.8,arenaHalf:60,
    enemies:Array.from({length:12},(_,i)=>({id:10000+i,kind:'guard',x:7.5+(i%4)*.25,y:(Math.floor(i/4)-1)*.3,hp:1e8,maxHp:1e8,hit:0,windup:0})),
    hitEnemy(e,d){e.hp-=d;},pushEnemy(){},shootAlly(){},grantShield(){},signalAssist(){}};
  const distances=[];
  for(let i=1;i<=600;i++){
    for(const ally of pair)ally.tick(host,1/30,0);
    if(i>=300)distances.push(Math.hypot(pair[0].x-pair[1].x,pair[0].y-pair[1].y));
  }
  distances.sort((a,b)=>a-b);const median=distances[Math.floor(distances.length/2)];
  assert.ok(median>1.5,'release companions must not converge into one silhouette');
  return {moduleSource:'actual Cocos System.register release bundle',treasuresChecked:ids.length,rescuePool:Array.from(run.rescuePool),companionSpacingMedian:median,errors:[]};
}
