import fs from 'node:fs';
import {createBattle} from '../../assets/scripts/formal/battle';
import {FormalStore} from '../../assets/scripts/formal/store';
import {CHAPTERS} from '../../assets/scripts/formal/data';
import {combatReviewTarget} from '../../assets/scripts/formal/CombatReviewPolicy';
import {configureLegalLoadout} from '../r3-combat/legal-loadout';
const phase=process.argv[2]||'after',db=new Map<string,string>(),store=new FormalStore({getItem:k=>db.get(k)||null,setItem:(k,v)=>{db.set(k,v);}}),runs:any[]=[];
for(let chapter=0;chapter<20;chapter++){
 configureLegalLoadout(store);const b=createBattle({chapter,lineup:store.loadout(),seed:7919}),s=b.state;let firstKill:number|null=null,firstSurge:number|null=null,maxGap=0,lastFeedback=0,lastKills=0,lastGrowth=0,bursts=0;
 for(let tick=0;tick<60*240&&!s.ended;tick++){
  if(tick%12===0){const x=combatReviewTarget(b.snapshot(),'normal');if(x!==null)b.move(x);}
  b.step();b.drainAudioEvents();
  const kills=Object.values(s.enemyLifecycle).filter((v:any)=>v.events.some((e:any)=>e.stage==='death')).length;
  const grows=Object.values(s.stats.crates).reduce((n:number,v:any)=>n+v,0) as number;
  if(kills>lastKills||grows>lastGrowth){maxGap=Math.max(maxGap,s.t-lastFeedback);lastFeedback=s.t;}
  if(kills&&!firstKill)firstKill=s.t;if(s.momentum?.bursts&&!firstSurge)firstSurge=s.t;
  lastKills=kills;lastGrowth=grows;bursts=s.momentum?.bursts||0;
 }
 const snap=b.snapshot(),won=snap.phase==='won';
 const saved=store.settle({id:phase+chapter,chapter,won,troops:s.troops,treasures:s.runGot,defeatedOfficerIds:s.defeatedOfficerIds,defeatedBossId:s.defeatedBossId,routeXP:s.routeXP});store.acknowledgePresentation();
 runs.push({chapter:chapter+1,won,saved,seconds:+s.t.toFixed(2),troops:s.troops,kills:lastKills,pickups:lastGrowth,firstKill,firstSurge,bursts,peakCombo:s.momentum?.bestCombo||0,maxFeedbackGap:+maxGap.toFixed(2)});
 if(!won||!saved)break;
}
fs.writeFileSync('.cache/iphone-quick/joy-20261029/'+phase+'.json',JSON.stringify({policy:'Existing normal QA policy every 0.2s; sequential legal earned loadout; model only, not player win rate',runs},null,2));console.log(runs);
