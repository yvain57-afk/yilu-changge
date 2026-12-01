import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import ts from 'typescript';
import {createRequire} from 'node:module';
import {MANIFEST} from '../assets/scripts/formal/manifest';
import {scopeSheets} from '../assets/scripts/formal/ResourcePlan';
import {R2_PEOPLE} from '../assets/scripts/formal/R2Art';
import {WEAPON_DATA,TREASURES} from '../assets/scripts/formal/data';
import {resolveWeaponPresentation} from '../assets/scripts/formal/WeaponPresentation';
import {resolveNightHeroPresentation} from '../assets/scripts/formal/NightWatchActors';
import {runtime} from './native-paint-runtime';

function transport(){
 const pending:{path:string;done:(e:any,a:any)=>void}[]=[],calls:string[]=[],assets:any[]=[];
 return {pending,calls,assets,load(path:string,_type:any,done:any){calls.push(path);pending.push({path,done});},
  flush(fail=''){for(const request of pending.splice(0)){if(request.path===fail){request.done(Error('offline'),null);continue;}const asset={isValid:true,refs:0,width:4096,height:4096,setWrapMode(){},addRef(){this.refs++;return this;},decRef(){this.refs--;return this;}};assets.push(asset);request.done(null,asset);}}
 };
}
test('home waits for four shared atlases, concurrent loads deduplicate, and failed atlases retry only once',async()=>{
 const io=transport(),{NativePaint:P}=runtime(undefined,MANIFEST,undefined,io);
 const a=P.load('home'),b=P.load('home');assert.equal(io.calls.length,5); // four textures + bitmap font
 assert.ok(!io.calls.some(p=>/night-|feel-|characters/.test(p)));io.flush();await Promise.all([a,b]);assert.equal(P.readyFor('home'),true);
 const initial=io.calls.length,c=P.load('night');io.flush('formal20260927/night-v7-hero/texture');await assert.rejects(c,/offline/);assert.equal(P.readyFor('night'),false);
 const after=io.calls.length,d=P.load('night');assert.equal(io.calls.length,after+1);io.flush();await d;assert.ok(io.calls.length>initial);P.releaseAll();assert.ok(io.assets.every(a=>a.refs===0));
});
test('leaving a loading mode discards late textures and destroying discards late bitmap font',async()=>{
 const io=transport(),{NativePaint:P}=runtime(undefined,MANIFEST,undefined,io);
 const first=P.load('night'),latest=P.load('home');io.flush();await Promise.all([first,latest]);
 assert.deepEqual(Object.keys(P.textures).sort(),scopeSheets('home').sort());assert.equal(P.readyFor('night'),false);
 P.releaseAll();assert.ok(io.assets.every(a=>a.refs===0));
 const pending=P.load('home');P.releaseAll();io.flush();await pending;assert.equal(P.digits,undefined);assert.equal(Object.keys(P.textures).length,0);assert.ok(io.assets.every(a=>a.refs===0));
});
test('mode retirement detaches retained SpriteFrames before releasing owned texture references',async()=>{
 const io=transport(),r=runtime(undefined,MANIFEST,undefined,io),P=r.NativePaint,p=new P(new r.Node('root'));
 let loading=P.load('night');io.flush();await loading;
 p.begin({W:390,H:844});p.frame('night_hero_front_run0',195,400,50);p.end();assert.ok(p.activeNodes>0);
 const old=P.textures.night_v7_hero;loading=P.load('home');io.flush();await loading;
 assert.equal(old.refs,0);assert.equal(p.activeNodes,0);assert.equal(p.frameCache.size,0);assert.equal(p.nodes.length,0);
 p.begin({W:390,H:844});p.frame('g_icon_spear',195,400,30);p.end();assert.ok(p.activeNodes>0);p.destroy();assert.ok(io.assets.every(a=>a.refs===0));
});
test('menu ready-pose equipment and every known portrait fit the menu group; night has all held parts and directional bodies',()=>{
 const menu=new Set(scopeSheets('menu')),night=new Set(scopeSheets('night'));
 const requireFrame=(set:Set<string>,key:string)=>assert.ok(set.has(MANIFEST.frames[key].s),key+' needs '+MANIFEST.frames[key].s);
 Object.values(R2_PEOPLE).forEach(k=>requireFrame(menu,k));Object.values(TREASURES).forEach(t=>requireFrame(menu,t.icon));
 for(const id of Object.keys(WEAPON_DATA))for(const mount of [null,'chitu','dilu','jingfan','jueying']){
  const verify=(set:Set<string>,v:any)=>{requireFrame(set,v.bodyFrameKey);requireFrame(set,v.icon);for(const part of v.heldWeaponParts){requireFrame(set,part.key);if(part.cap)requireFrame(set,part.cap);if(part.twoGrip?.supportCap)requireFrame(set,part.twoGrip.supportCap);}};
  verify(menu,resolveWeaponPresentation(id as any,'ready',mount));
  for(const pose of ['run','wind','rel','rec'])for(let gait=0;gait<4;gait++)for(const [x,y] of [[0,1],[1,1],[1,0],[1,-1],[0,-1]])verify(night,resolveNightHeroPresentation(id as any,pose as any,mount,gait,x,y));
 }
 assert.ok(scopeSheets('battle').every(k=>!k.startsWith('night_')));assert.ok(!scopeSheets('home').some(k=>/^night_|^c20_map_/.test(k)));
});

function presentation(io:ReturnType<typeof transport>){
 const {cc}=runtime(undefined,MANIFEST,undefined,io),mod={exports:{} as any};
 const js=ts.transpileModule(fs.readFileSync('assets/scripts/ui/PresentationAssets.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS}}).outputText;
 vm.runInNewContext(js,{module:mod,exports:mod.exports,require:(id:string)=>id==='cc'?cc:{ArtSprites:{frames:{}}}});
 return mod.exports.PresentationAssets;
}
test('presentation loads only the current page, releases exited backgrounds and permits failed-page retry',async()=>{
 const io=transport(),P=presentation(io),owner=new P();
 assert.deepEqual(Array.from(P.keysFor('transition')),['gold-button','map-bg']);
 const a=P.load(P.keysFor('home')),b=P.load(P.keysFor('home'));assert.equal(io.calls.length,4);io.flush();await Promise.all([a,b]);assert.ok(P.readyFor(P.keysFor('home')));
 const menu=P.load(P.keysFor('prepare'));assert.equal(P.frame('home-bg'),null);io.flush('ui20260925/camp-bg/texture');await assert.rejects(menu,/camp-bg/);
 const retry=P.load(P.keysFor('prepare'));io.flush();await retry;assert.ok(P.frame('camp-bg'));const last=P.load(P.keysFor('home'));owner.destroy();io.flush();await last;assert.equal(P.frame('home-bg'),null);assert.ok(io.assets.every(a=>a.refs===0));
});

function routing(){
 const cache=new Map<string,any>(),req=createRequire(import.meta.url),calls:string[]=[],pending:{resolve:()=>void;reject:(e:any)=>void}[]=[];
 let ready=false,scope='home';const deferred=()=>new Promise<void>((resolve,reject)=>pending.push({resolve:()=>{ready=true;resolve();},reject}));
 const P={textures:{},get scope(){return scope;},readyFor:()=>ready,retainScope(s:string){scope=s;},clearMapPanels(){},load(s:string){scope=s;calls.push('atlas:'+s);calls.push('detach-render-nodes');return deferred();}};
 const art={keysFor:(s:string)=>[s],readyFor:()=>ready,retain(){},load(){return Promise.resolve();},frame:()=>null};
 const stubs:any={'./NativePaint':{NativePaint:P},'../ui/PresentationAssets':{PresentationAssets:art},'../Platform':{Platform:class{}},'./SafeErrorOverlay':{SafeErrorOverlay:class{}},'./BridgeDiagnostics':{BridgeDiagnostics:class{}},'cc/env':{DEBUG:false},cc:{Component:class{},_decorator:{ccclass:()=>((c:any)=>c)},sys:{isNative:false}}};
 function load(file:string):any{file=path.resolve(file);if(cache.has(file))return cache.get(file).exports;const m={exports:{}};cache.set(file,m);const js=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS,experimentalDecorators:true}}).outputText;vm.runInThisContext(`(function(require,module,exports){${js}\n})`)((id:string)=>stubs[id]??(id.startsWith('.')?load(path.resolve(path.dirname(file),id+'.ts')):req(id)),m,m.exports);return m.exports;}
 const {FormalGame}=load('assets/scripts/formal/FormalGame.ts'),g:any=Object.create(FormalGame.prototype);
 Object.assign(g,{resourcesManaged:true,assetSerial:0,assetTarget:null,disposed:false,screen:'home',reviewFixture:'',store:{data:{}},hits:[],rev:0,platform:{loadMenu:()=>Promise.resolve(),loadBattle:()=>{calls.push('audio:battle');return Promise.resolve();},get battleReady(){return ready;},syncAudio(){},setMusicScene(){}},drawMenu(){calls.push('screen:'+this.screen);},cancel(){},begin(){calls.push('begin');this.show('battle');},beginNight(){calls.push('beginNight');this.show('night');},syncNightAudio(){}});
 return {g,calls,pending,setReady:(v:boolean)=>{ready=v;}};
}
const flush=()=>new Promise<void>(resolve=>setImmediate(resolve));
test('cold mode waits before starting, failures retry the same mode, and stale requests do not navigate back',async()=>{
 const {g,calls,pending}=routing();assert.equal(g.needsAssets('night','night'),true);assert.equal(g.screen,'loading');assert.ok(!calls.includes('beginNight'));assert.equal(calls.at(-1),'screen:loading','loading must be redrawn after retained nodes are detached');
 pending.shift()!.reject(Error('offline'));await flush();assert.equal(g.screen,'error');assert.match(g.loadingError,/offline/);
 const retry=g.load();pending.shift()!.resolve();await retry;assert.equal(g.screen,'night');assert.equal(calls.filter(c=>c==='beginNight').length,1);
 const next=routing();next.g.show('prepare');next.g.show('home');next.pending[1].resolve();await flush();assert.equal(next.g.screen,'home');next.pending[0].resolve();await flush();assert.equal(next.g.screen,'home');
 const destroy=routing();destroy.g.show('prepare');destroy.g.disposed=true;destroy.pending[0].resolve();await flush();assert.equal(destroy.g.screen,'loading');
});
test('night and campaign confirmation dialogs keep their combat group resident',()=>{
 const {g,setReady}=routing();setReady(true);g.needsAssets('night');assert.equal(g.resourceScope('confirm'),'night');g.needsAssets('battle');assert.equal(g.resourceScope('confirm'),'battle');
});
