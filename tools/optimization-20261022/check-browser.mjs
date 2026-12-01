import fs from 'node:fs';
import assert from 'node:assert/strict';
process.env.YILU_EVIDENCE_DIR='.cache/iphone-quick/optimization-20261022';
const {open,E}=await import('../ui-refresh-20261017/browser.mjs');
const fingerprint=JSON.parse(fs.readFileSync(E+'/web-manifest.json')).code_fingerprint;
const checks=[];
const check=(name,value)=>{assert.ok(value,name);checks.push(name);console.log('PASS',name);};
for(const [width,height] of [[360,640],[402,874]]){
 const t=await open('optimization',width,height);
 try{
  await t.goto('new');check(`${width}: current source`,(await t.snap()).build.code_fingerprint===fingerprint);
  await t.tap('start');await t.tap('depart');
  await t.p.waitForTimeout(350);let s=await t.snap();check(`${width}: new player can enter battle`,s.screen==='battle');
  const before=s.battle.x;await t.swipe(75,0);s=await t.snap();
  check(`${width}: real touch steers army`,s.battle.x>before+.1);
  await t.tap('pause');s=await t.snap();const paused=s.frameState.generation,time=s.battle.t;
  await t.p.waitForTimeout(600);s=await t.snap();
  check(`${width}: pause freezes simulation and reuses committed image`,s.battle.t===time&&s.frameState.generation===paused);
  await t.tap('continue');await t.p.waitForTimeout(150);s=await t.snap();
  check(`${width}: resume advances and redraws`,s.battle.t>time&&s.frameState.generation>paused);
  // The actual platform blur handler must pause and require an explicit continue.
  await t.p.evaluate(()=>window.dispatchEvent(new Event('blur')));await t.p.waitForTimeout(100);
  check(`${width}: background loss pauses battle`,(await t.snap()).screen==='pause');
  await t.p.evaluate(()=>window.dispatchEvent(new Event('focus')));await t.p.waitForTimeout(100);
  check(`${width}: focus does not silently resume`,(await t.snap()).screen==='pause');
  await t.tap('continue');
  if(width===402)await t.capture('battle-402x874');
  for(const fixture of ['map','prepare:weapons','person:zhuge','item:liannu','collection:people','reward:0','settings']){
   await t.goto(fixture);await t.command('safe-insets',{top:44,bottom:34});await t.p.waitForTimeout(120);s=await t.snap();
   check(`${width}: ${fixture} safe controls`,s.buttons.every(b=>b.x>=0&&b.y>=44&&b.x+b.w<=width+.5&&b.y+b.h<=height-34+.5));
   check(`${width}: ${fixture} rendered`,!s.renderErrors.length&&!s.missingArt.length);
  }
  await t.goto('prepare:weapons');await t.swipe(0,-240);s=await t.snap();const scroll=s.ui.scroll;
  check(`${width}: preparation scroll`,scroll>0);const detail=s.buttons.find(b=>b.id.startsWith('detail-'));assert.ok(detail);
  await t.tap(detail.id);await t.tap('back');check(`${width}: detail preserves scroll`,Math.abs((await t.snap()).ui.scroll-scroll)<1);
  await t.goto('reward:0');await t.p.waitForTimeout(1000);const xp=(await t.snap()).save.xp;
  await t.tap('reward-done');s=await t.snap();check(`${width}: reward acknowledgement persists once`,s.save.xp===xp&&!s.save.pendingRewardPresentation);
  await t.goto('volley:200-repeater');await t.p.waitForTimeout(1600);s=await t.snap();
  check(`${width}: crowded battle renders without errors`,s.screen==='battle'&&!s.renderErrors.length&&!s.invalidRects.length);
  await t.tap('pause');await t.tap('quit');await t.tap('back');await t.tap('continue');
  check(`${width}: quit cancellation preserves battle`,(await t.snap()).screen==='battle');
  if(width===360){await t.goto('map');await t.capture('map-360x640');}
  check(`${width}: no JavaScript errors`,t.errors.length===0);
 }finally{await t.close();}
}
fs.writeFileSync(E+'/browser-checks.json',JSON.stringify({fingerprint,checks,scope:'actual Cocos WebGL, isolated in-memory save, synthetic system touch and browser lifecycle; not physical iPhone acceptance'},null,2));
