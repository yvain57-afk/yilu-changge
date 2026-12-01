import assert from 'node:assert/strict';
import test from 'node:test';
import sharp from 'sharp';
import {NightWatch} from '../assets/scripts/formal/NightWatch';
import {ArenaCamera} from '../assets/scripts/formal/NightWatchView';
import {MANIFEST} from '../assets/scripts/formal/manifest';
import {NIGHT_ROAD_EDGES,NIGHT_STATIONS,nightStoneAt,nightStonePatches,drawNightEnvironment,drawNightStation,drawNightAtmosphere} from '../assets/scripts/formal/NightEnvironment';
import {runtime} from './native-paint-runtime';

const viewport={W:390,H:844,top:31,bottom:26,capsule:{x:272,y:30,w:98,h:32}};
const near=(actual:number,expected:number,message='')=>assert.ok(Math.abs(actual-expected)<1e-9,`${message}: ${actual} vs ${expected}`);

test('stone crops cover the exact plaza and four roads without stretching, overlap or UV seams',()=>{
  let area=0;
  for(let iy=-14;iy<14;iy++)for(let ix=-14;ix<14;ix++){
    const pieces=nightStonePatches(ix,iy);
    for(const q of pieces){
      assert.ok(q.w>0&&q.h>0);
      assert.ok(q.u>=0&&q.v>=0&&q.u+q.uw<=1+1e-9&&q.v+q.vh<=1+1e-9,'source crop cannot leave its atlas tile');
      near(q.x,ix*4.4+q.u*4.4,'horizontal world-aligned UV origin');
      near(q.y+q.h,(iy+1)*4.4-q.v*4.4,'vertical world-aligned UV origin');
      near(q.w,q.uw*4.4,'crop must retain source pixel density');
      near(q.h,q.vh*4.4,'crop must retain source pixel density');
      assert.ok(nightStoneAt(q.x+q.w/2,q.y+q.h/2));
      area+=q.w*q.h;
    }
    for(let a=0;a<pieces.length;a++)for(let b=a+1;b<pieces.length;b++){
      const p=pieces[a],q=pieces[b];
      const w=Math.max(0,Math.min(p.x+p.w,q.x+q.w)-Math.max(p.x,q.x));
      const h=Math.max(0,Math.min(p.y+p.h,q.y+q.h)-Math.max(p.y,q.y));
      near(w*h,0,'two clipped regions must not double-paint the junction');
    }
  }
  near(area,18.4*18.4+4*8.8*(60.6-9.2),'exact plaza plus non-overlapping road area');
  const vertical=nightStonePatches(0,2).sort((a,b)=>a.y-b.y);
  assert.equal(vertical.length,2,'the 9.2m join cuts through a 4.4m texture cell');
  near(vertical[0].y+vertical[0].h,vertical[1].y,'road mouth has no geometry gap');
  near(vertical[0].v,vertical[1].v+vertical[1].vh,'the texture continues across the road mouth');
  near(vertical[0].u,vertical[1].u);near(vertical[0].uw,vertical[1].uw);
  const horizontal=nightStonePatches(2,0).sort((a,b)=>a.x-b.x);
  assert.equal(horizontal.length,2);
  near(horizontal[0].x+horizontal[0].w,horizontal[1].x);
  near(horizontal[0].u+horizontal[0].uw,horizontal[1].u);
  near(horizontal[0].v,horizontal[1].v);near(horizontal[0].vh,horizontal[1].vh);
  for(const sign of [-1,1]){
    const edge=nightStonePatches(sign>0?2:-3,1);
    assert.equal(edge.length,1);
    near(sign>0?edge[0].x+edge[0].w:edge[0].x,sign*9.2,'plaza must not round out to 13.2m');
  }
});

test('4.4m roads and 9.2m plaza edges have curbs only on the stone-to-earth boundary',()=>{
  const d=.0001;
  for(const sign of [-1,1]){
    assert.ok(nightStoneAt(sign*4.4,20));assert.ok(!nightStoneAt(sign*(4.4+d),20));
    assert.ok(nightStoneAt(20,sign*4.4));assert.ok(!nightStoneAt(20,sign*(4.4+d)));
    assert.ok(nightStoneAt(sign*9.2,6));assert.ok(!nightStoneAt(sign*(9.2+d),6));
    assert.ok(nightStoneAt(6,sign*9.2));assert.ok(!nightStoneAt(6,sign*(9.2+d)));
    assert.ok(nightStoneAt(0,sign*(9.2+d))&&nightStoneAt(sign*(9.2+d),0),'road mouths remain open');
  }
  assert.equal(NIGHT_ROAD_EDGES.length,16);
  for(const edge of NIGHT_ROAD_EDGES){
    near(Math.hypot(edge.nx,edge.ny),1,'outward edge normal');
    for(const t of [.05,.25,.5,.75,.95]){
      const x=edge.x+Math.cos(edge.angle)*edge.length*(t-.5),y=edge.y+Math.sin(edge.angle)*edge.length*(t-.5);
      assert.ok(nightStoneAt(x-edge.nx*.02,y-edge.ny*.02),'curb inside is stone');
      assert.ok(!nightStoneAt(x+edge.nx*.02,y+edge.ny*.02),'curb outside is earth');
    }
  }
});

test('gate, flanking towers, lanterns and commander camps use real bottom-anchored atlas art',()=>{
  for(const station of NIGHT_STATIONS)assert.ok(MANIFEST.frames[station.key],station.key);
  for(const sign of [-1,1]){
    const sideWall=NIGHT_STATIONS.filter(s=>s.x===sign*56&&s.key==='night_wall');
    assert.ok(sideWall.length>0&&sideWall.every(s=>s.h>=3.4*.82),'side modules overlap in projected space instead of leaving grass gaps');
    const gate=NIGHT_STATIONS.find(s=>s.key==='night_gate'&&s.x===0&&s.y===sign*56)!;
    assert.ok(gate);assert.deepEqual(MANIFEST.frames[gate.key].a,[.5,0]);
    for(const side of [-1,1]){
      assert.ok(NIGHT_STATIONS.some(s=>s.key==='night_tower'&&s.x===side*8&&s.y===sign*56));
      assert.ok(NIGHT_STATIONS.some(s=>s.key==='night_lantern_post'&&s.x*side>0&&Math.abs(s.y-gate.y)<3));
      const tent=NIGHT_STATIONS.find(s=>s.key==='night_tent'&&s.x*side>0&&s.y*sign>0)!;
      assert.ok(tent);
      for(const key of ['night_cart','night_weapon_rack','night_lantern_post'])
        assert.ok(NIGHT_STATIONS.some(s=>s.key===key&&Math.hypot(s.x-tent.x,s.y-tent.y)<5),key+' belongs to the camp cluster');
      assert.deepEqual(MANIFEST.frames[tent.key].a,[.5,0]);
    }
  }
});

test('environment crops, roadside detail, light disks and 32 embers stay in pooled alpha/additive meshes',async()=>{
  const {NativePaint,Node,stats}=runtime(undefined,MANIFEST),p=new NativePaint(new Node());
  await Promise.all(Object.entries(MANIFEST.sheets).map(async([key,path])=>{
    const {width,height}=await sharp('assets/resources/'+path+'.png').metadata();NativePaint.textures[key]={isValid:true,width,height};
  }));
  const records:{role:string;additive:boolean}[]=[];
  let additive=false;
  const begin=p.beginAtlasBatch.bind(p),frame=p.frame.bind(p),glow=p.drawGlow.bind(p),facet=p.drawFacet.bind(p);
  p.beginAtlasBatch=(mode=false)=>{additive=mode;begin(mode);};
  p.frame=(key:string,x:number,y:number,h:number,o:any={})=>{records.push({role:o.role||'',additive:o.additive??additive});return frame(key,x,y,h,o);};
  p.drawGlow=(x:number,y:number,rx:number,ry:number,tint:string,alpha:number,role:string)=>{records.push({role,additive});return glow(x,y,rx,ry,tint,alpha,role);};
  p.drawFacet=(points:any,tint:string,alpha:number,role:string)=>{records.push({role,additive});return facet(points,tint,alpha,role);};
  const seen=new Set<string>();
  for(const [x,y] of [[0,0],[4.4,15],[9.2,9.2],[0,55],[28,30]]){
    const g=new NightWatch(14),c=new ArenaCamera();g.player.x=g.player.prevX=x;g.player.y=g.player.prevY=y;g.elapsed=8.4;
    c.set(g,viewport,1/60,true);records.length=0;p.begin(viewport);
    drawNightEnvironment(p,c,g,false);
    p.beginAtlasBatch();
    for(const s of NIGHT_STATIONS)if(c.visible(c.x(s.x),c.y(s.y),s.h*c.ppu))drawNightStation(p,s.key,c.x(s.x),c.y(s.y),s.h*c.ppu,!!s.flip,g.elapsed,false);
    p.endAtlasBatch();drawNightAtmosphere(p,c,g.elapsed,false);p.end();
    for(const item of records){seen.add(item.role);if(['warm-light-pool','hero-glow','ambient-ember'].includes(item.role))assert.ok(item.additive,item.role);
      if(['road-curb','road-transition','road-ruts','ground-detail','scenery','night-vignette'].includes(item.role))assert.ok(!item.additive,item.role);}
    assert.equal(records.filter(r=>r.role==='ambient-ember').length,32);
    assert.equal(records.filter(r=>r.role==='night-vignette').length,32);
    assert.equal((p.pools.sprite||[]).filter((e:any)=>e.n.active).length,0,'props and particles cannot allocate independent sprites');
    assert.equal((p.pools.graphics||[]).filter((e:any)=>e.n.active).length,0,'ground detail avoids CPU tessellation');
    assert.equal(p.missing.size,0);assert.equal(p.invalidRects.size,0);
  }
  for(const role of ['road-curb','road-transition','road-ruts','ground-detail','warm-light-pool','scenery'])assert.ok(seen.has(role),role);
  assert.equal(stats.rasters,0);assert.equal(stats.shadowTessellations,0);p.destroy();
});

test('3–6 strength camera impacts remain below 6px and decay to zero after 0.18 seconds',()=>{
  for(const power of [3,4,5,6]){
    const run=new NightWatch(22),c=new ArenaCamera();c.set(run,viewport,1/60,true);
    run.cameraKickPower=power;run.cameraKickSerial++;
    const amplitudes:number[]=[];
    for(let i=0;i<=20;i++){
      c.set(run,viewport,.01,false);
      const amplitude=Math.hypot(c.shakeX,c.shakeY);amplitudes.push(amplitude);
      assert.ok(amplitude<=6,'simultaneous impact cannot throw the camera beyond 6px');
      near(c.heroX-c.cx,c.shakeX);near(c.heroY-c.cy,c.shakeY);
      if(i>=18)near(amplitude,0,'no residual oscillation after 0.18s');
    }
    assert.ok(amplitudes[0]>0,'a new impact must be visible');
    assert.ok(amplitudes[9]<power*.25,'halfway through the impulse it has decayed below one-quarter strength');
    if(power===6)assert.ok(amplitudes[0]>=3,'the strongest impact is perceptible at 3–6px');
    run.cameraKickSerial++;c.set(run,viewport,1/60,false);
    assert.ok(Math.hypot(c.shakeX,c.shakeY)>0,'a later event can start a fresh impulse');
  }
});

test('reduced motion cancels active shake and never replays suppressed impacts when re-enabled',()=>{
  const run=new NightWatch(44),c=new ArenaCamera();c.set(run,viewport,1/60,true);
  run.cameraKickPower=6;run.cameraKickSerial++;c.set(run,viewport,1/60,false);
  assert.ok(Math.hypot(c.shakeX,c.shakeY)>0);
  for(let i=0;i<4;i++){
    run.cameraKickSerial++;c.set(run,{...viewport,reducedMotion:true},1/60,false);
    near(c.shakeX,0);near(c.shakeY,0);near(c.heroX,c.cx);near(c.heroY,c.cy);
  }
  c.set(run,viewport,1/60,false);near(c.shakeX,0);near(c.shakeY,0);
  const fresh=new ArenaCamera();fresh.set(run,viewport,1/60,true);
  near(fresh.shakeX,0);near(fresh.shakeY,0,'opening a view cannot replay an old impact');
});
