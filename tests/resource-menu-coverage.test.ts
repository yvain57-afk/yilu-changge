import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import ts from 'typescript';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {scopeSheets,ResourceScope} from '../assets/scripts/formal/ResourcePlan';
import {MANIFEST} from '../assets/scripts/formal/manifest';
import {PEOPLE,WEAPON_DATA,TREASURES} from '../assets/scripts/formal/data';
import {visibleMapPanels} from '../assets/scripts/formal/CampaignMap';

/** Reuse the existing business host unchanged, but restore the real map renderer.
 * Its original drawMap stub intentionally exercises callbacks only; it cannot prove
 * the atlas dependencies of a rendered map marker or dynamically selected icon. */
function hosts(){
 const file=path.resolve('tests/ui-full-runtime.test.ts'),req=createRequire(pathToFileURL(file)),module={exports:{} as any};
 const source=fs.readFileSync(file,'utf8').replace(/import\.meta\.url/g,JSON.stringify(pathToFileURL(file).href))+'\nexport {stubs};\n';
 const code=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText;
 const skip=()=>{};
 vm.runInThisContext(`(function(require,module,exports){${code}\n})`,{filename:file})((id:string)=>id==='node:test'?skip:req(id),module,module.exports);
 return module.exports;
}

test('real menu and map draw calls use only their declared scope, including current-position marker and transition animation',t=>{
 const {host,stubs}=hosts(),P=stubs['./NativePaint'].NativePaint;
 P.loadMapPanels=(panels:number[])=>{assert.ok(panels.every(i=>i>=0&&i<5));return Promise.resolve();};
 const used=new Set<string>(),screens=new Set<string>();let frames=0,images=0;
 for(const progress of [0,10,20])for(const [W,H] of [[320,568],[390,844]]){
  const h=host(progress),g=h.g,ui=h.ui,proto=Object.getPrototypeOf(g);
  Object.defineProperty(g,'size',{value:{W,H,top:44,bottom:24,k:1},configurable:true});
  let scope:ResourceScope='home';
  const allowed=()=>new Set([...scopeSheets(scope),...Array.from({length:5},(_,i)=>'c20_map_'+i),'ui_gold']);
  const check=(sheet:string,key:string)=>{assert.ok(allowed().has(sheet),`${g.screen}/${g.tab}/${g.personId} drew ${key} from undeclared ${sheet}`);used.add(sheet);};
  const base=g.menu;
  g.menu=new Proxy({...base,
   frame(key:string,...args:any[]){const f=MANIFEST.frames[key];assert.ok(f,key);check(f.s,key);frames++;base.frame.call(this,key,...args);},
   drawImage(im:any,...args:any[]){const sheet=typeof im==='string'?im:im.sheet;check(sheet,'drawImage');images++;base.drawImage.call(this,im,...args);}
  },{get:(obj,key)=>key in obj?Reflect.get(obj,key):()=>{}});
  g.paint=g.menu;
  g.drawMap=()=>{const m=g.menuMapMetrics();g.mapScroll=Math.max(0,Math.min(m.maxScroll,g.mapScroll||0));g.mapPanelKey=visibleMapPanels(g.mapScroll,m).join(',');proto.drawMap.call(g);};
  const render=(screen:string,scroll=true)=>{
   scope=screen==='home'||screen==='settings'?'home':'menu';
   P.textures=Object.fromEntries([...allowed()].map(k=>[k,{width:4096,height:4096}]));
   g.show(screen);screens.add(screen);
   if(scroll)for(let i=0;i<90&&ui.scrollBy(150);i++)g.drawMenu();
  };
  for(const screen of ['home','settings','loading','error','nightBrief'])render(screen);
  for(const screen of ['chapters','transition']){
   for(const chapter of [0,3,9,18,19])for(const age of [0,.3,.8,1.3]){
    g.chapter=chapter;render(screen,false);g.screenAge=age;
    const m=g.menuMapMetrics();for(let y=0;y<=m.maxScroll+m.height;y+=m.height*.75){g.mapScroll=Math.min(y,m.maxScroll);g.drawMenu();}
   }
  }
  for(const screen of ['prepare','collection'])for(const tab of ['companions','support','treasures','weapons','people']){g.tab=tab;render(screen);}
  for(const id of Object.keys(PEOPLE)){g.personId=id;render('person');}
  for(const id of Object.keys(WEAPON_DATA)){ui.detailKind='weapon';ui.detailId=id;render('item');}
  for(const id of Object.keys(TREASURES)){ui.detailKind='treasure';ui.detailId=id;render('item');}
  ui.confirmTitle='当前编组';ui.confirmText='检视真实已装备兵器与坐骑';ui.confirmActions=[];render('confirm');
  g.store.data.pendingRewardPresentation={key:'scope-test',chapter:0,kind:'victory',title:'首通奖励',xp:10,items:[{kind:'person',id:'zhao'},{kind:'weapon',id:'guandao'},{kind:'treasure',id:'chitu'},{kind:'badge',id:'badge_m1'}],elapsed:0};
  render('reward');g.screenAge=3;g.drawMenu();g.store.data.pendingRewardPresentation=null;
  g.chapter=Math.min(progress,19);g.begin();g.battle.state.troops=50;g.battle.state.ended=true;render('result');
 }
 assert.ok(used.has('gen_hero_run'),'real current-position marker path ran');
 for(let i=0;i<5;i++)assert.ok(used.has('c20_map_'+i),'real map panel '+i+' rendered');
 assert.ok(frames>1000&&images>1000);
 t.diagnostic(JSON.stringify({progress:[0,10,20],viewports:[[320,568],[390,844]],screenCount:screens.size,frameCalls:frames,imageCalls:images,sheets:Array.from(used).sort()}));
 assert.deepEqual([...screens].sort(),['home','settings','loading','error','nightBrief','chapters','transition','prepare','collection','person','item','confirm','reward','result'].sort());
});
