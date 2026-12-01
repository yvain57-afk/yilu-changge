import fs from 'node:fs';import assert from 'node:assert/strict';
process.env.YILU_EVIDENCE_DIR='.cache/iphone-quick/run-growth-20261022';
const {open,E}=await import('../ui-refresh-20261017/browser.mjs');
const fingerprint=JSON.parse(fs.readFileSync(E+'/web-manifest.json')).code_fingerprint,checks=[];
const check=(name,v)=>{assert.ok(v,name);checks.push(name);console.log('PASS',name);};
async function play(t,until){await t.p.evaluate(until=>{for(let i=0;i<1600;i++){const s=__YLCG__.snapshot();if(s.battle.t>=until||['won','lost'].includes(s.battle.phase))break;__YLCG__.reviewCommand('r3-policy','normal');__YLCG__.reviewCommand('r3-ticks',12);}},until);await t.p.waitForTimeout(100);return t.snap();}
for(const [W,H] of [[360,640],[402,874]]){
 const t=await open('growth',W,H);try{
  await t.goto('new');check(W+': source fingerprint',(await t.snap()).build.code_fingerprint===fingerprint);
  await t.command('safe-insets',{top:44,bottom:34});await t.tap('start');await t.tap('depart');await t.p.waitForTimeout(200);const x=(await t.snap()).battle.x;await t.swipe(65,0);check(W+': touch steering',(await t.snap()).battle.x>x+.08);
  await t.tap('pause');const time=(await t.snap()).battle.t;await t.p.waitForTimeout(200);check(W+': pause freezes growth clock',(await t.snap()).battle.t===time);await t.tap('continue');
  await t.command('r3-scene',{chapter:2,weapon:'spear',seed:7});let s=await play(t,4.4);check(W+': early damage box',s.battle.growth.power>=1&&s.battle.growth.relics.every(r=>typeof r==='string')&&Math.abs(s.battle.growth.damage-1.12)<1e-7);await t.capture('first-growth-'+W);
  s=await play(t,30);check(W+': general joins in run',s.battle.companions.length>=1&&s.battle.growth.general);check(W+': first treasure passive',s.battle.growth.effects.length>=1);check(W+': main growth visible',s.battle.growth.damage>1.1);await t.capture('general-growth-'+W);
  s=await play(t,44);check(W+': distinct treasure passives coexist',s.battle.growth.effects.includes('thunder')&&s.battle.growth.effects.includes('flame'));await t.capture('relic-growth-'+W);
  check(W+': no renderer failure',!s.renderErrors.length&&!s.missingArt.length&&!s.invalidRects.length);
  const found=await t.p.evaluate(()=>{for(let i=0;i<1500;i++){__YLCG__.reviewCommand('r3-policy','normal');__YLCG__.reviewCommand('r3-ticks',2);const s=__YLCG__.snapshot();if(s.ledger.some(r=>r.kind==='passive'&&r.source==='thunder'&&r.amount>0&&r.tick>=Math.round(s.battle.t*60)-2))return true;if(['won','lost'].includes(s.battle.phase))break;}return false;});
  check(W+': real chain hit rendered',found);await t.capture('real-chain-'+W);
  for(const page of ['prepare:weapons','item:qinggang','item:taiping','person:zhao']){await t.goto(page);await t.command('safe-insets',{top:44,bottom:34});s=await t.snap();check(W+': '+page+' renders',!s.renderErrors.length&&!s.missingArt.length);check(W+': '+page+' controls safe',s.buttons.every(b=>b.x>=0&&b.y>=44&&b.x+b.w<=W+.5&&b.y+b.h<=H-34+.5));}
  await t.goto('item:taiping');await t.swipe(0,-200);await t.capture('treasure-explanation-'+W);
  await t.command('r3-scene',{chapter:10,weapon:'guandao',companions:['zhao','zhang'],slots:{ma:'chitu'},seed:71});s=await play(t,31);check(W+': extra general keeps chosen two',s.battle.companions.length===3&&s.battle.companions.includes('zhao')&&s.battle.companions.includes('zhang'));check(W+': three companions have actual artwork',!s.renderErrors.length&&!s.missingArt.length&&s.diagnostics.actorPoses.filter(p=>p.role==='ally').length>=3);await t.capture('three-generals-'+W);
  check(W+': no browser errors',t.errors.length===0);
 }finally{await t.close();}
}
fs.writeFileSync(E+'/browser-checks.json',JSON.stringify({fingerprint,checks,scope:'real Cocos WebGL, isolated memory save; model step with legal steering for sampled growth; real touch navigation; not physical-phone performance'},null,2));
