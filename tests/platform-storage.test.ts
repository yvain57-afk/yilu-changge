import test from 'node:test';
import assert from 'node:assert/strict';
import {platformStorage} from '../assets/scripts/PlatformStorage';
import {FormalStore,FORMAL_KEY} from '../assets/scripts/formal/store';
import {Book,KEY,defaults} from '../assets/scripts/core/save';

function memory(){const map=new Map<string,string>();return{map,getItem:(k:string)=>map.get(k)??null,setItem:(k:string,v:string)=>{map.set(k,v);}};}
test('WeChat uses exact keys/bytes and preserves formal versus legacy empty-value contracts',()=>{
 const db=new Map<string,unknown>(),api={getStorageSync:(k:string)=>db.get(k),setStorageSync:(k:string,v:string)=>{db.set(k,v);}};
 const unavailable=()=>{throw Error('fallback must not be accessed');};
 const formal=platformStorage(()=>api,unavailable),legacy=platformStorage(()=>api,unavailable,true);
 for(const empty of [undefined,null,'',false,0]){db.set('missing',empty);assert.equal(formal.getItem('missing'),null);assert.equal(legacy.getItem('missing'),null);}
 const raw=' {"text":"中文","extra":1} ';formal.setItem(FORMAL_KEY,raw);assert.equal(formal.getItem(FORMAL_KEY),raw);assert.equal(db.get(FORMAL_KEY),raw);
 const invalid={unexpected:true};db.set(FORMAL_KEY,invalid);assert.equal(formal.getItem(FORMAL_KEY),invalid);assert.equal(legacy.getItem(FORMAL_KEY),null);
 const store=new FormalStore(formal);assert.ok(store.notice);assert.equal(store.save(),false);assert.equal(db.get(FORMAL_KEY),invalid,'corrupt formal values must not turn into a fresh overwrite');
});
test('platform failures propagate without fallback and can recover through FormalStore.retry',()=>{
 const db=memory();let readFails=true,writeFails=false,fallbackCalls=0;
 const api={getStorageSync(k:string){if(readFails)throw Error('wx read denied');return db.getItem(k);},setStorageSync(k:string,v:string){if(writeFails)throw Error('wx quota');db.setItem(k,v);}};
 const io=platformStorage(()=>api,()=>{fallbackCalls++;return memory();});
 const store=new FormalStore(io);assert.ok(store.notice);assert.equal(store.save(),false);readFails=false;assert.equal(store.retry(),true);
 const before=db.getItem(FORMAL_KEY);store.data.xp=42;writeFails=true;assert.equal(store.save(),false);assert.equal(db.getItem(FORMAL_KEY),before);writeFails=false;assert.equal(store.retry(),true);assert.equal(new FormalStore(io).data.xp,42);assert.equal(fallbackCalls,0);
});
test('browser/native fallback remains lazy, including localStorage access and write exceptions',()=>{
 const db=memory();let available=false;
 const io=platformStorage(()=>null,()=>{if(!available)throw Error('localStorage getter denied');return db;});
 assert.throws(()=>io.getItem('key'),/getter denied/);assert.throws(()=>io.setItem('key','value'),/getter denied/);
 available=true;io.setItem('key','value');assert.equal(io.getItem('key'),'value');assert.equal(io.getItem('absent'),null);
 const partial=platformStorage(()=>({getStorageSync:()=>''}),()=>db);partial.setItem('fallback-write','ok');assert.equal(db.getItem('fallback-write'),'ok');
});
test('shared storage keeps formal and settings records separate and lossless',()=>{
 const db=memory(),io=platformStorage(()=>null,()=>db),old={...defaults(),unknown:{keep:'yes'}};old.settings.music=false;
 db.setItem(KEY,JSON.stringify(old));const book=new Book(io),store=new FormalStore(io);store.data.xp=99;assert.equal(store.save(),true);
 const formalBytes=db.getItem(FORMAL_KEY);book.data.settings.musicVolume=.3;assert.equal(book.persist(),true);
 assert.equal(db.getItem(FORMAL_KEY),formalBytes);assert.equal(new FormalStore(io).data.xp,99);assert.equal(new Book(io).data.settings.music,false);assert.equal(JSON.parse(db.getItem(KEY)!).unknown.keep,'yes');
});
