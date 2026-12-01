import test from 'node:test';
import assert from 'node:assert/strict';
import {createBattle} from '../assets/scripts/formal/battle';
import {FormalStore,FORMAL_KEY} from '../assets/scripts/formal/store';
import {evaluateStageRating,totalStars,formatStars} from '../assets/scripts/formal/StageRating';
import {combatReviewTarget} from '../assets/scripts/formal/CombatReviewPolicy';
import {CHAPTERS,requiredOfficers} from '../assets/scripts/formal/data';

function memStorage(){
 const m=new Map<string,string>();
 return {m,getItem:(k:string)=>m.get(k)??null,setItem:(k:string,v:string)=>{m.set(k,v);}};
}

test('boss wave hits rear soldiers when hero dodges out of band, and grants trueDodge when entire army clears',()=>{
 const store=new FormalStore(memStorage());
 const b=createBattle({chapter:0,lineup:store.loadout(),seed:71});
 const st=b.state;
 st.course=[];st.ents=[];st.volleyT=1e6;st.show=0;
 st.troops=st.troopShown=90;
 st.heroX=st.targetX=-0.55;
 st.boss={name:'张角',person:'jiao',weapon:'太平道',z:17,hp:270,max:270,trail:270,phase:'strike',pt:0,band:[-0.15,0.35],bands:[[-0.15,0.35]],hit:0,cycleN:1,down:0,flags:4,flagFx:[]};
 st.waves=[{
  boss:true,attackId:'boss:jiao:1',subAttackId:0,band:[-0.15,0.35],damage:10,
  k:'g_wave_huaji',x:0.1,z:1.0,z0:17,prevZ:1.0,speed:-30,t:0,hits:new Set(),x0:0,alpha:1,
  hw:0.25,h:0.5,wide:0.7,range:99,dmg:0,pierce:0,telegraph:{wasThreatened:true,dodgeCounted:false,source:'boss:jiao',aimX:0}
 }];
 for(let i=0;i<20;i++)b.step();
 assert.ok(st.troops<90,'rear soldiers inside [-0.15,0.35] must take boss wave damage even if hero is at -0.55');
 assert.ok(st.damageHistory.some((d:any)=>d.kind==='boss'&&d.actual>0));

 // Now place a wave far to the right where no soldier stands -> 0 damage and trueDodge fires
 const troopsBefore=st.troops,dodgedBefore=st.stats.dodged;
 st.heroX=st.targetX=-0.65;
 st.waves=[{
  boss:true,attackId:'boss:jiao:2',subAttackId:0,band:[0.60,0.95],damage:10,
  k:'g_wave_huaji',x:0.77,z:1.0,z0:17,prevZ:1.0,speed:-30,t:0,hits:new Set(),x0:0,alpha:1,
  hw:0.17,h:0.5,wide:0.5,range:99,dmg:0,pierce:0,telegraph:{wasThreatened:true,dodgeCounted:false,source:'boss:jiao',aimX:0.77}
 }];
 for(let i=0;i<20;i++)b.step();
 assert.equal(st.troops,troopsBefore);
 assert.equal(st.stats.dodged,dodgedBefore+1);
});

test('active burst and tactic skills deal real damage, grant reinforcements, and increment skillsUsed',()=>{
 const store=new FormalStore(memStorage());
 store.data.treasures=['taiping'];
 store.data.cleared=['c01'];
 store.equipTreasure('taiping');
 const b=createBattle({chapter:0,lineup:store.loadout(),seed:71});
 const st=b.state;
 st.course=[];st.volleyT=1e6;st.show=0;
 st.ents=[{id:901,type:'enemy',enemyKind:'light',x:0,d:st.dist+8,hp:30,max:30,walk:0,dead:0,phase:'idle',pt:0}];

 // Burst skill not ready before charge >= 10
 assert.equal(b.triggerBurstSkill(),false);
 st.momentum.charge=10;
 assert.equal(b.triggerBurstSkill(),true);
 assert.equal(b.snapshot().skillsUsed,1);
 assert.equal(b.snapshot().momentum.active,true);
 assert.ok(st.ents[0].hp<30,'burst skill must deal real damage to enemies in view');

 // Tactic skill (taiping) deals damage + reinforces +3 troops and enters cooldown
 const troopsBefore=st.troops;
 assert.equal(b.triggerTacticSkill(),true);
 assert.equal(b.snapshot().skillsUsed,2);
 assert.equal(b.snapshot().tacticReady,false);
 assert.ok(st.troops>=troopsBefore+3);
 assert.equal(b.triggerTacticSkill(),false);
});

test('吕布双段追斩只在两段都躲开后返还一次战技冷却',()=>{
 const store=new FormalStore(memStorage());
 for(const firstHits of [false,true]){
  const battle=createBattle({chapter:2,lineup:store.loadout(),seed:71,diagnostic:true,noFriendlyFire:true});
  const s=battle.state,band=[-.14,.14];
  s.course=[];s.ents=[];s.speed=0;s.tacticCd=10;
  s.heroX=s.targetX=firstHits?0:.68;
  s.boss={person:'lubu',name:'吕布',z:17,hp:500,max:500,trail:500,phase:'warn',pt:0,
   band,bands:[band],cycleN:0,down:0,flags:4,flagFx:[],hit:0,
   telegraph:{id:'double-test',source:'boss:lubu',kind:'boss',wasThreatened:true,aimX:0,execute:0}};
  battle.step();
  assert.equal(s.waves.filter(w=>w.boss).length,2);
  for(let i=0;i<120&&s.waves.filter(w=>w.boss).length===2;i++)battle.step();
  assert.equal(s.waves.filter(w=>w.boss).length,1);
  assert.equal(s.stats.dodged,0,'第二段仍在场时不能返还冷却');
  assert.ok(Math.abs(s.tacticCd-(10-s.t))<1e-6);
  battle.move(.68);
  for(let i=0;i<120&&s.waves.some(w=>w.boss);i++)battle.step();
  assert.equal(s.damageHistory.length,firstHits?1:0);
  assert.equal(s.stats.dodged,firstHits?0:1);
  assert.ok(Math.abs(s.tacticCd-(10-s.t-(firstHits?0:1.5)))<1e-6);
 }
});

test('evaluateStageRating, backward-compatible store stars, and bonus XP work accurately',()=>{
 assert.equal(evaluateStageRating({won:false,troops:0}).stars,0);
 assert.equal(evaluateStageRating({won:true,troops:12,hitTaken:3}).stars,1);
 assert.equal(evaluateStageRating({won:true,troops:30,hitTaken:2}).stars,2);
 assert.equal(evaluateStageRating({won:true,troops:48,hitTaken:1}).stars,3);
 assert.equal(evaluateStageRating({won:true,troops:36,hitTaken:1,skillsUsed:1}).stars,3);
 assert.equal(formatStars(2),'★★☆');

 // Legacy save without stars loads cleanly
 const io=memStorage();
 io.setItem(FORMAL_KEY,JSON.stringify({schemaVersion:3,cleared:['c01'],best:{c01:40},claimed:[],weapons:['spear'],weaponLevels:{spear:1},captures:[],visits:[],allies:[],treasures:['taiping'],companions:[],support:null,slots:{dian:'taiping',qi:null,ma:null},xp:30,seen:[],selectedWeaponId:'spear',badges:[],historicalHonors:[],pendingRewardPresentation:null}));
 const loaded=new FormalStore(io);
 assert.deepEqual(loaded.data.stars,{});

 // Settling with stars grants 10+20 bonus XP once, never duplicated on replay
 const ok=loaded.settle({id:'c02-win',chapter:1,won:true,troops:50,treasures:[],defeatedBossId:CHAPTERS[1].boss,defeatedOfficerIds:requiredOfficers(1),stars:3});
 assert.equal(ok,true);
 assert.equal(loaded.data.stars?.c02,3);
 assert.equal(totalStars(loaded.data.stars),3);
 const xpAfter3Star=loaded.data.xp;
 loaded.settle({id:'c02-replay',chapter:1,won:true,troops:55,treasures:[],defeatedBossId:CHAPTERS[1].boss,defeatedOfficerIds:requiredOfficers(1),stars:3});
 assert.equal(loaded.data.xp,xpAfter3Star+10,'replay grants only replayXP, never duplicate star bonus');
});

test('5-archetype tactics, baseline commander volley, and trueDodge cooldown reduction work deterministically',()=>{
 // 1. Empty loadout on Stage 1 still gets baseline 齐射 tactic
 const emptyStore=new FormalStore(memStorage());
 const bEmpty=createBattle({chapter:0,lineup:emptyStore.loadout(),seed:71});
 const sk=bEmpty.skillLayout({W:390,H:844,top:0,bottom:0});
 assert.ok(sk.tactic!==null&&sk.info?.label==='齐射');
 assert.equal(bEmpty.triggerTacticSkill(),true);
 assert.equal(bEmpty.snapshot().skillsUsed,1);

 // 2. Raid archetype (chitu) activates skillHasteUntil and keeps momentum untouched on trueDodge
 const raidStore=new FormalStore(memStorage());
 raidStore.data.cleared=['c01','c02','c03'];
 raidStore.data.treasures=['chitu'];
 raidStore.equipTreasure('chitu');
 const bRaid=createBattle({chapter:2,lineup:raidStore.loadout(),seed:71});
 assert.equal(bRaid.skillLayout({W:390,H:844,top:0,bottom:0}).info?.label,'绝尘');
 assert.equal(bRaid.triggerTacticSkill(),true);
 assert.ok((bRaid.state.skillHasteUntil||0)>bRaid.state.t);
 const cdBefore=bRaid.state.tacticCd;
 const chargeBefore=bRaid.state.momentum.charge;
 // Simulate a genuine boss wave clear to trigger trueDodge cooldown shave
 bRaid.state.course=[];bRaid.state.ents=[];bRaid.state.dist=bRaid.state.courseLen+6;
 bRaid.step();
 bRaid.state.waves=[{boss:true,attackId:'test-dodge',band:[0.6,0.9],damage:8,z:-4.3,prevZ:-4.0,speed:-30,t:0.1,hits:new Set(),telegraph:{id:'test-dodge',source:'boss:lubu',kind:'boss',wasThreatened:true,aimX:-0.4}}];
 bRaid.move(-0.4);
 bRaid.state.heroX=-0.4;
 bRaid.step();
 assert.ok(bRaid.state.tacticCd<cdBefore-1.4,'trueDodge must shave 1.5s off tactic cooldown');
 assert.equal(bRaid.state.momentum.charge,chargeBefore,'trueDodge must not alter passive momentum charge');

 // 3. Command archetype (yuxi) grants +5 troops + shield
 const cmdStore=new FormalStore(memStorage());
 cmdStore.data.cleared=['c01','c02'];
 cmdStore.data.treasures=['yuxi'];
 cmdStore.equipTreasure('yuxi');
 const bCmd=createBattle({chapter:1,lineup:cmdStore.loadout(),seed:71});
 const tBefore=bCmd.state.troops;
 assert.equal(bCmd.triggerTacticSkill(),true);
 assert.ok(bCmd.state.troops>=tBefore+5);
});

test('Stage 1 march has continuous late-stage enemy presence with no >5s pre-boss drought, and Fortress chapters enforce multi-phase spikes',()=>{
 const store=new FormalStore(memStorage());
 const b=createBattle({chapter:0,lineup:store.loadout(),seed:7919});
 let maxZeroGap=0,curZero=0;
 while(!b.state.boss&&!b.state.ended&&b.state.t<80){
  if(Math.round(b.state.t*60)%6===0)b.move(combatReviewTarget(b.snapshot(),'normal'));
  b.step();
  if(b.state.t>=40&&b.state.t<=63&&!b.state.boss){
   const live=b.state.ents.filter((e:any)=>e.type==='enemy'&&!e.dead&&e.d-b.state.dist>-1&&e.d-b.state.dist<42).length;
   curZero=live===0?curZero+1/60:0;
   maxZeroGap=Math.max(maxZeroGap,curZero);
  }
 }
 assert.ok(b.state.boss,'Stage 1 must reach Boss');
 assert.ok(maxZeroGap<4.5,`Stage 1 late march empty gap must be <4.5s, got ${maxZeroGap.toFixed(2)}s`);
 for(const idx of [2,6,9,13,16,19]){
  assert.ok((CHAPTERS[idx].bossPhases||1)>=2,`Fortress chapter ${idx+1} must have >=2 Boss phases`);
  assert.ok(CHAPTERS[idx].bossHP>CHAPTERS[idx-1].bossHP,`Fortress chapter ${idx+1} Boss HP must spike above previous chapter`);
 }
});
