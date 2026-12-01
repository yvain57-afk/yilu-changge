import test from 'node:test';
import assert from 'node:assert/strict';
import {host} from './ui-full-runtime.test';
test('the six result metrics fit independent cards at the same three column positions',()=>{
 const h=host(3);h.g.chapter=2;
 h.g.platform.windowMetrics={width:320,height:695,safe:{top:44,bottom:680}};
 h.g.battle={cancel(){},pause(){},clearAudioEvents(){},state:{troops:30,momentum:{kills:980,bestCombo:72,bursts:4},stats:{crates:{power:3,guard:1}}}};
 h.g.resultReceipt={xp:160,items:[]};
 h.g.show('result');
 const labels=['剩余兵力','本局军功','击破','最高连破','破阵爆发','宝箱'];
 const values=['30','+160','980','72','4','4'];
 const records=h.ui.textRecords;
 const cards=labels.map((label,i)=>{
  const title=records.find((entry:any)=>entry.text===label);
  assert.equal(title.size,11);
  const value=records.find((entry:any)=>entry.text===values[i]&&entry.container===title.container);
  assert.equal(value.size,22);
  assert.ok(value.bounds.x>=title.container.x&&value.bounds.x+value.bounds.w<=title.container.x+title.container.w);
  return title.container;
 });
 assert.equal(new Set(cards.map((card:any)=>card.x)).size,3);
 assert.equal(new Set(cards.map((card:any)=>card.y)).size,2);
});
test('result upgrade uses real earned currency, persists once and rolls back a failed save',()=>{
 for(const failure of [false,true]){
  const h=host(3);h.g.chapter=2;h.g.battle={cancel(){},pause(){},clearAudioEvents(){},state:{troops:30,momentum:{kills:90,bestCombo:12,bursts:4},stats:{crates:{power:3}}}};
  const xp=h.store.data.xp,level=h.store.data.weaponLevels.spear;h.io.fails=failure;h.g.show('result');h.reveal('quick-upgrade');h.click('quick-upgrade');
  assert.equal(h.store.data.xp,failure?xp:xp-60);assert.equal(h.store.data.weaponLevels.spear,failure?level:level+1);assert.equal(h.g.screen,'result');
 }
});
