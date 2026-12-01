import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import ts from 'typescript';
import {SFX_CLIPS} from '../assets/scripts/formal/WeaponSfx';
import {KEY,defaults} from '../assets/scripts/core/save';

function fixture(){
 const callbacks=new Map<string,Function>(),calls:string[]=[],sources:any[]=[],clips:any[]=[],data=new Map<string,string>();
 const io={getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>{data.set(k,v);}};
 class Source{playing=false;volume=0;loop=false;clip:any;destroyed=false;play(){this.playing=true;}pause(){this.playing=false;}stop(){this.playing=false;}destroy(){this.destroyed=true;}}
 const cc={game:{on(){},off(){}},Game:{EVENT_HIDE:'hide',EVENT_SHOW:'show'},sys:{isBrowser:false,isNative:false,localStorage:io},resources:{load:(path:string,_:unknown,cb:Function)=>{calls.push(path);callbacks.set(path,cb);}},AudioSource:Source,AudioClip:class {}};
 const out:any={},req=createRequire(resolve('assets/scripts/Platform.ts'));
 const src=ts.transpileModule(readFileSync('assets/scripts/Platform.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
 new Function('exports','require',src)(out,(id:string)=>id==='cc'?cc:req(id));
 const finish=(failed='')=>{for(const [path,cb]of [...callbacks]){callbacks.delete(path);const clip={path,refs:0,addRef(){this.refs++;return this;},decRef(){this.refs--;return this;}};if(path!==failed)clips.push(clip);cb(path===failed?Error('missing'):null,path===failed?null:clip);}};
 const create=()=>new out.Platform({addComponent(){const voice=new Source();sources.push(voice);return voice;}},()=>{},true);
 return{create,finish,calls,sources,clips,data,callbacks};
}
test('homepage loads one menu track; concurrent battle starts deduplicate every resource/player',async()=>{
 const f=fixture(),p=f.create(),menu=p.loadMenu();assert.deepEqual(f.calls,['audio/shanhe/menu']);assert.equal(p.battleReady,false);f.finish();await menu;
 assert.equal(p.audioState.effectChannels,0);assert.equal(f.sources.length,1);
 const a=p.loadBattle(),b=p.loadBattle();assert.equal(new Set(f.calls).size,f.calls.length);assert.equal(p.battleReady,false);f.finish();await Promise.all([a,b]);
 assert.equal(p.battleReady,true);assert.equal(p.audioState.effectChannels,SFX_CLIPS.length+5);assert.equal(f.sources.length,SFX_CLIPS.length+7);assert.equal(p.audioState.loading,false);
 const count=f.calls.length;await p.loadMenu();await p.loadBattle();assert.equal(f.calls.length,count);p.destroy();assert.ok(f.clips.every(c=>c.refs===0));assert.ok(f.sources.every(v=>v.destroyed&&!v.playing&&v.clip===null));
});
test('failed battle resources keep successful channels and retry only missing clip before readiness',async()=>{
 const f=fixture(),p=f.create(),load=p.loadBattle();f.finish('audio/gather');await assert.rejects(load,/SFX resource load failed/);assert.equal(p.battleReady,false);assert.equal(p.audioState.loading,false);
 const before=f.calls.length,retry=p.loadBattle();assert.deepEqual(f.calls.slice(before),['audio/gather']);f.finish();await retry;assert.equal(p.battleReady,true);assert.equal(p.audioState.effectChannels,SFX_CLIPS.length+5);p.destroy();assert.ok(f.clips.every(c=>c.refs===0));
});
test('destroy while preload is pending releases late clips and never creates/starts a voice',async()=>{
 const f=fixture(),p=f.create(),pending=Promise.all([p.loadMenu(),p.loadBattle()]);p.destroy();f.finish();await pending;
 assert.equal(f.sources.length,0);assert.equal(p.battleReady,false);assert.equal(p.audioState.loading,false);assert.ok(f.clips.every(c=>c.refs===0));assert.deepEqual(p.clips,{});await p.loadBattle();assert.equal(f.callbacks.size,0);
});
test('missing battle music fails soft but retries once per scene entry and recovers later',async()=>{
 const f=fixture(),p=f.create(),pending=p.loadBattle();f.finish('audio/shanhe/battle');await pending;
 assert.equal(p.battleReady,true,'effects are playable even when optional music fails');assert.deepEqual(p.audioState.musicFailures,['battle']);
 const count=f.calls.length;p.setMusicScene('battle');p.setMusicScene('battle');assert.deepEqual(f.calls.slice(count),['audio/shanhe/battle']);f.finish('audio/shanhe/battle');await Promise.resolve();await Promise.resolve();
 p.setMusicScene('battle');assert.equal(f.calls.length,count+1,'no retry flood within one entry');
 p.setMusicScene('home');p.setMusicScene('battle');assert.equal(f.calls.length,count+2);f.finish();await Promise.resolve();await Promise.resolve();
 assert.deepEqual(p.audioState.musicFailures,[]);assert.ok(p.audioState.musicPlayers.battle);p.destroy();assert.ok(f.clips.every(c=>c.refs===0));
});
test('formal platform preserves the original settings record and only writes shadow keys',()=>{
 const f=fixture(),original=JSON.stringify({...defaults(),settings:{...defaults().settings,music:false}});f.data.set(KEY,original);
 const p=f.create();assert.equal(p.book.data.settings.music,false);p.book.data.settings.musicVolume=.2;assert.equal(p.book.persist(),true);
 assert.equal(f.data.get(KEY),original);assert.equal(JSON.parse(f.data.get('formal-platform:'+KEY)!).settings.musicVolume,.2);p.destroy();
});
