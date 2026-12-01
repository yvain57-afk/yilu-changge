import test from 'node:test';
import assert from 'node:assert/strict';
import {runtime} from './native-paint-runtime';

test('unchanged HUD glyphs remain cached while text, size and color changes update immediately',()=>{
 const {stats,Node,NativePaint}=runtime(),p=new NativePaint(new Node());
 const draw=(text='兵力 36',size=14,fill='#ffffff')=>{p.begin({W:402,H:874});p.font=`600 ${size}px sans-serif`;p.fillStyle=fill;p.fillText(text,100,100);p.end();};
 draw();const warmed=stats.rasters;
 for(let i=0;i<120;i++)draw();
 assert.equal(stats.rasters,warmed,'stationary HUD must not re-rasterize every frame');
 draw('兵力 35');draw('兵力 35',18);draw('兵力 35',18,'#ff0000');
 assert.equal(stats.rasters,warmed+3,'real glyph/style changes must still invalidate the label');
});

test('home gradients use fine bands without increasing the default battle gradient cost',()=>{
 const {Node,NativePaint}=runtime(),p=new NativePaint(new Node());
 p.begin({W:390,H:844});
 const bands:number[]=[];
 p.fill=()=>bands.push(Number(p.fillStyle.match(/,([^,]+)\)$/)?.[1]));
 for(const count of [32,128]){
  bands.length=0;
  const g=p.createLinearGradient(0,0,0,256);
  if(count===128)g.bands=count;
  g.addColorStop(0,'rgba(8,23,35,.84)');g.addColorStop(1,'rgba(8,23,35,0)');
  p.fillStyle=g;p.fillRect(0,0,390,256);
  assert.equal(bands.length,count);
  assert.ok(Math.abs(bands[0]-bands[1]-.84/count)<1e-9);
  assert.equal(p.fillStyle,g);
 }
 p.end();
});

test('pooled sprites retain geometry without redundant allocations and clear tint modes on reuse',()=>{
 const {stats,Node,Sprite,NativePaint}=runtime(),root=new Node(),p=new NativePaint(root);
 NativePaint.textures.sheet={isValid:true,width:256,height:256};
 const draw=(mode='normal',width=32)=>{p.begin({W:402,H:874});p.globalAlpha=.4;p.scale(-1,1);p.drawImage({sheet:'sheet',visualMode:mode},0,0,width,32,10,10,64,64);p.end();};
 draw('grayscale');const warmed={...stats},sprite=root.children[0].getComponent(Sprite);
 for(let i=0;i<120;i++)draw();
 assert.equal(stats.sizes,warmed.sizes);assert.equal(stats.offsets,warmed.offsets);
 assert.equal(stats.scaleWrites-warmed.scaleWrites,120,'one final transform per draw; no reset-and-restore churn');
 assert.equal(sprite.grayscale,false);assert.equal(sprite.color.r,255);assert.equal(sprite.customMaterial,null);
 draw('normal',48);assert.equal(sprite.spriteFrame.rect.width,48);assert.equal(sprite.spriteFrame.originalSize.width,48);
});

test('ground mesh reuses capacity through tile seams and collapses unused vertices',()=>{
 const {stats,Node,Sprite,GroundMesh}=runtime(),node=new Node(),mesh=new GroundMesh(node),texture={width:256,height:256};
 const quad={x0:-2,x1:2,x2:-1,x3:1,y0:0,y1:3,u0:.1,u1:.9,u2:.2,u3:.8,v0:1,v1:0};
 const quads=Array.from({length:129},()=>({...quad}));mesh.draw(texture,quads);const sprite=node.getComponent(Sprite),data=sprite.renderData,warmed=stats.meshAllocations;
 for(let i=0;i<120;i++)mesh.draw(texture,i%2?quads:quads.slice(0,128));
 assert.equal(stats.meshAllocations,warmed);assert.equal(sprite.renderData,data);
 mesh.draw(texture,[quad]);
 assert.deepEqual(Array.from(data.data.slice(0,4),v=>[v.x,v.y]),[[-2,0],[2,0],[-1,3],[1,3]]);
 assert.ok(data.data.slice(4).every((v:any)=>v.x===0&&v.y===0),'removed quads must not leave stale ground behind');
 assert.ok(Math.abs(data.chunk.vb[3]-.1)<1e-6);assert.equal(data.chunk.vb[4],1);
 sprite._assembler={};mesh.draw(texture,[quad]);
 assert.equal(stats.meshAllocations,warmed+1,'menu transition must restore the custom mesh assembler');
});

 test('scaled texture pixels preserve source geometry, destination size and frame offsets',()=>{
 const {Node,Sprite,NativePaint}=runtime({sizes:{sheet:[1024,512]}}),root=new Node(),p=new NativePaint(root);
 NativePaint.textures.sheet={isValid:true,width:640,height:320};
 p.begin({W:402,H:874});p.drawImage('sheet',512,128,512,384,10,20,100,75);p.end();
 const sprite=root.children[0].getComponent(Sprite),r=sprite.spriteFrame.rect;
 assert.deepEqual([r.x,r.y,r.width,r.height],[320,80,320,240]);
 assert.equal(p.invalidRects.size,0);
 });


test('moving shadows retain tessellation and atlas frames survive changing depth order',()=>{
 const {stats,Node,NativePaint}=runtime(),p=new NativePaint(new Node());
 NativePaint.textures.sheet={isValid:true,width:256,height:256};
 const draw=(reverse:boolean)=>{p.begin({W:402,H:874});for(let i=0;i<30;i++){
  p.drawShadow(i*4,100,20+i);p.drawImage('sheet',((i+(reverse?1:0))%2)*32,0,32,32,i*3,20,20,20);
 }p.end();};
 draw(false);const warm={...stats};for(let i=0;i<120;i++)draw(!!(i%2));
 assert.equal(stats.shadowTessellations,warm.shadowTessellations);
 assert.equal(stats.sizes,warm.sizes);assert.equal(stats.offsets,warm.offsets);
});

test('crystal facets share one retained atlas mesh and preserve transformed vertices without path tessellation',()=>{
 const manifest={frames:{f2_hitFlash:{s:'sheet',r:[16,32,121,111]}},sheets:{sheet:'sheet'}};
 const {stats,Node,Sprite,NativePaint}=runtime(undefined,manifest),root=new Node(),p=new NativePaint(root);
 NativePaint.textures.sheet={isValid:true,width:256,height:256};
 const draw=()=>{p.begin({W:400,H:800});p.translate(10,20);p.beginAtlasBatch();
  for(let i=0;i<80;i++)p.drawFacet([[0,0],[8,8],[0,16],[-8,8]],'#7ef2c2',.8,'orb');
  p.endAtlasBatch();p.end();};
 draw();assert.equal(p.activeNodes,1);assert.equal(p.submissions.filter((s:any)=>s.role==='orb').length,80);
 const sprite=root.children[0].getComponent(Sprite),data=sprite.renderData;
 assert.deepEqual(Array.from(data.data.slice(0,4),v=>[v.x,v.y]),[[-190,380],[-182,372],[-198,372],[-190,364]]);
 const uv=Array.from(data.chunk.vb.slice(0,36));
 for(let i=1;i<4;i++){assert.equal(uv[i*9+3],uv[3]);assert.equal(uv[i*9+4],uv[4]);}
 const allocations=stats.meshAllocations;
 for(let i=0;i<60;i++)draw();
 assert.equal(stats.meshAllocations,allocations);assert.equal(stats.shadowTessellations,0);
 assert.throws(()=>p.drawFacet([[0,0],[1,1],[2,0]],'#fff'),/requires atlas batch/);
 p.begin({W:400,H:800});p.beginAtlasBatch();
 assert.throws(()=>p.drawFacet([[0,0],[1,NaN],[2,0]],'#fff'),/invalid facet/);
 p.endAtlasBatch();p.end();
});

test('additive material resolves the published Cocos effect instead of a legacy name that creates no passes',()=>{
 const {Material,createAdditiveAtlasMaterial}=runtime();
 const legacy=new Material();legacy.initialize({effectName:'builtin-sprite',defines:{USE_TEXTURE:true}});
 assert.equal(legacy.effectAsset,null,'Cocos 3.8.8 does not alias this legacy name');
 assert.equal(legacy.passes.length,0,'the old material silently submitted no draw passes');
 const material=createAdditiveAtlasMaterial();
 assert.equal(material.effectAsset?.name,'for2d/builtin-sprite');
 assert.equal(material.passes.length,1,'an additive batch must have an executable render pass');
});

test('an unavailable additive effect fails immediately and destroys its unusable material',()=>{
 const {stats,createAdditiveAtlasMaterial}=runtime(undefined,undefined,[]);
 assert.throws(()=>createAdditiveAtlasMaterial(),/render_resource:additive_effect_unavailable:for2d\/builtin-sprite/);
 assert.equal(stats.materialDestructions,1,'failed initialization must not leak the material');
 const emptyPass=runtime(),initialize=emptyPass.Material.prototype.initialize;
 emptyPass.Material.prototype.initialize=function(info:any){initialize.call(this,info);this.passes=[];};
 assert.throws(()=>emptyPass.createAdditiveAtlasMaterial(),/render_resource:additive_effect_unavailable/);
 assert.equal(emptyPass.stats.materialDestructions,1,'an effect without render passes is also unusable');
});

test('additive atlas batches share one SRC_ALPHA/ONE material and never alter ordinary alpha or sprite pools',()=>{
 const manifest={frames:{spark:{s:'sheet',r:[0,0,32,32],a:[.5,.5]}},sheets:{sheet:'sheet'}};
 const {stats,Node,Sprite,NativePaint,gfx}=runtime(undefined,manifest),root=new Node(),p=new NativePaint(root);
 NativePaint.textures.sheet={isValid:true,width:256,height:256};
 p.begin({W:400,H:800});
 p.beginAtlasBatch();p.frame('spark',10,20,32);p.endAtlasBatch();
 p.beginAtlasBatch(true);for(let i=0;i<80;i++)p.frame('spark',i,20,32,{alpha:.35});p.endAtlasBatch();
 p.beginAtlasBatch(true);p.frame('spark',100,20,32);p.endAtlasBatch();
 p.frame('spark',120,20,32);p.end();
 assert.equal(p.activeNodes,4);assert.equal(stats.materials,1);assert.equal(stats.materialInitializations,1);
 const sprites=root.children.map(n=>n.getComponent(Sprite)),alpha=sprites[0].renderData.material,glow=sprites[1].renderData.material;
 assert.equal(glow,sprites[2].renderData.material,'separate glow depths share a single immutable material');
 assert.notEqual(alpha,glow);assert.equal(sprites[3].customMaterial,null);
 assert.equal(glow.info.effectName,'for2d/builtin-sprite');assert.equal(glow.info.defines.USE_TEXTURE,true);
 const target=glow.passes[0].blendState.targets[0];
 assert.equal(target.blend,true);assert.equal(target.blendSrc,gfx.BlendFactor.SRC_ALPHA);assert.equal(target.blendDst,gfx.BlendFactor.ONE);
 assert.equal(target.blendSrcAlpha,gfx.BlendFactor.ONE);assert.equal(target.blendDstAlpha,gfx.BlendFactor.ONE_MINUS_SRC_ALPHA);
 assert.equal(alpha.passes[0].blendState.targets[0].blendDst,gfx.BlendFactor.ONE_MINUS_SRC_ALPHA);
 assert.ok(Math.abs(sprites[1].renderData.chunk.vb[8]-.35)<1e-6,'alpha still attenuates emitted RGB');
});

test('per-frame additive overrides preserve mixed draw order and restore the enclosing batch default',()=>{
 const manifest={frames:{spark:{s:'sheet',r:[0,0,32,32],a:[.5,.5]},f2_hitFlash:{s:'sheet',r:[0,0,32,32],a:[.5,.5]}},sheets:{sheet:'sheet'}};
 const {Node,Sprite,NativePaint,gfx}=runtime(undefined,manifest),root=new Node(),p=new NativePaint(root);
 NativePaint.textures.sheet={isValid:true,width:256,height:256};
 const targets=()=>root.children.filter(n=>n.active).map(n=>n.getComponent(Sprite).getRenderMaterial().passes[0].blendState.targets[0].blendDst);
 p.begin({W:400,H:800});p.beginAtlasBatch();
 p.frame('spark',10,20,32);p.frame('spark',20,20,32,{additive:true});p.frame('spark',30,20,32,{additive:true});
 p.frame('spark',40,20,32);p.endAtlasBatch();p.end();
 assert.deepEqual(targets(),[gfx.BlendFactor.ONE_MINUS_SRC_ALPHA,gfx.BlendFactor.ONE,gfx.BlendFactor.ONE_MINUS_SRC_ALPHA]);
 assert.equal(root.children[1].getComponent(Sprite).renderData.dataLength,8,'adjacent glow frames remain a single batch');
 p.begin({W:400,H:800});p.beginAtlasBatch(true);
 p.frame('spark',10,20,32);p.frame('spark',20,20,32,{additive:false});
 p.drawFacet([[0,0],[2,3],[0,6],[-2,3]],'#fff',.5);p.endAtlasBatch();p.end();
 assert.deepEqual(targets(),[gfx.BlendFactor.ONE,gfx.BlendFactor.ONE_MINUS_SRC_ALPHA,gfx.BlendFactor.ONE]);
 p.begin({W:400,H:800});p.frame('spark',10,20,32,{additive:true});p.frame('spark',20,20,32);p.end();
 assert.deepEqual(targets(),[gfx.BlendFactor.ONE,gfx.BlendFactor.ONE_MINUS_SRC_ALPHA]);
});

test('alternating atlas textures and blend modes reuse warmed geometry and rebind texture state before submission',()=>{
 const {stats,Node,Sprite,NativePaint,gfx}=runtime(),root=new Node(),p=new NativePaint(root);
 const a={isValid:true,width:256,height:256},b={isValid:true,width:128,height:128};
 NativePaint.textures.a=a;NativePaint.textures.b=b;
 const draw=(reverse:boolean)=>{
  p.begin({W:400,H:800});
  for(const additive of [false,true]){
   p.beginAtlasBatch(additive);p.drawImage(reverse?'b':'a',0,0,32,32,10,20,32,32);p.endAtlasBatch();
  }
  p.end();
  for(const [i,node] of root.children.filter(n=>n.active).entries()){
   const s=node.getComponent(Sprite),expected=reverse?b:a;
   assert.equal(s.renderData.texture,expected,'retained SpriteFrame mutation must invalidate the bound texture');
   assert.equal(s.spriteFrame.rect.width,expected.width);
   assert.equal(s.renderData.material.passes[0].blendState.targets[0].blendDst,i===0?gfx.BlendFactor.ONE_MINUS_SRC_ALPHA:gfx.BlendFactor.ONE);
  }
 };
 draw(false);draw(true);const warm={...stats},nodes=p.createdNodes;
 for(let i=0;i<120;i++)draw(!!(i%2));
 assert.equal(p.createdNodes,nodes);
 for(const key of ['materials','materialInitializations','materialWrites','meshAllocations','frames','rects','sizes','offsets'] as const)
  assert.equal(stats[key],warm[key],key+' must not allocate/write again after warmup');
 assert.ok(stats.frameRebindings>warm.frameRebindings,'the original texture-switch rebind fix remains active');
 const sprites=root.children.map(n=>n.getComponent(Sprite)),frames=sprites.map(s=>s.spriteFrame),glow=sprites[1].customMaterial!;
 p.destroy();assert.equal(stats.materialDestructions,1);assert.equal(glow.isValid,false);
 assert.ok(frames.every(f=>!f.isValid));assert.ok(sprites.every(s=>s.renderData===null));assert.ok(root.children.every(n=>!n.isValid));
 p.destroy();assert.equal(stats.materialDestructions,1,'shared material is destroyed exactly once');
});

test('native glow uses a bright centre, a softer inner ring and transparent outer vertices on one valid atlas texel',()=>{
 const manifest={frames:{f2_hitFlash:{s:'sheet',r:[16,32,121,111],a:[.5,.5]}},sheets:{sheet:'sheet'}};
 const {Node,Sprite,NativePaint,renderOpacityPass,stats}=runtime({sizes:{sheet:[256,256]}},manifest),root=new Node(),p=new NativePaint(root);
 NativePaint.textures.sheet={isValid:true,width:128,height:128};
 p.begin({W:400,H:800});
 assert.throws(()=>p.drawGlow(30,40,40,20,'#fff',.5),/requires additive atlas batch/);
 p.beginAtlasBatch();assert.throws(()=>p.drawGlow(30,40,40,20,'#fff',.5),/requires additive atlas batch/);p.endAtlasBatch();
 p.beginAtlasBatch(true);p.globalAlpha=.8;p.translate(10,20);p.drawGlow(30,40,40,20,'#ffffff',.5,'lamp-glow');p.endAtlasBatch();p.end();
 assert.equal(p.activeNodes,1);assert.equal(p.submissions.length,1);assert.equal(p.submissions[0].role,'lamp-glow');
 const sprite=root.children[0].getComponent(Sprite),r=sprite.renderData,vb=r.chunk.vb;
 const vertex=(q:number,v:number)=>r.data[q*4+v],opacity=(q:number,v:number)=>vb[(q*4+v)*9+8];
 const area=(a:any,b:any,c:any)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
 for(let sector=0;sector<24;sector++){
  const inner=sector*2,outer=inner+1;
  assert.deepEqual([vertex(inner,0).x,vertex(inner,0).y],[-160,340]);
  assert.ok(Math.abs(opacity(inner,0)-.4)<1e-6);
  assert.ok(Math.abs(opacity(inner,1)-.144)<1e-6);
  assert.equal(opacity(outer,1),0);assert.equal(opacity(outer,3),0);
  assert.ok(Math.abs(area(vertex(inner,0),vertex(inner,1),vertex(inner,2)))>1);
  assert.equal(area(vertex(inner,1),vertex(inner,3),vertex(inner,2)),0,'triangle fan second triangle must be degenerate');
  assert.ok(Math.abs(area(vertex(outer,0),vertex(outer,1),vertex(outer,2)))>1);
  assert.ok(Math.abs(area(vertex(outer,1),vertex(outer,3),vertex(outer,2)))>1);
 }
 for(let i=0;i<48*4;i++){
  assert.ok(Math.abs(vb[i*9+3]-(16+60+.5)/256)<1e-6);
  assert.ok(Math.abs(vb[i*9+4]-(32+55+.5)/256)<1e-6);
 }
 assert.equal(sprite.getFillColorType(),1);assert.equal(sprite.useVertexOpacity,true);
 renderOpacityPass(root,1,true);assert.equal(r.chunk.meshBuffer.indexOffset,48*6);
 assert.equal(stats.postOpacityWrites,0);
 for(let sector=0;sector<24;sector++){
  assert.ok(Math.abs(opacity(sector*2,0)-.4)<1e-6,'dirty parent opacity must not flatten the glow centre');
  assert.equal(opacity(sector*2+1,1),0,'dirty parent opacity must leave the outer edge transparent');
 }
 // Prove this boundary model reproduces the engine bug when a Sprite remains in COLOR mode.
 sprite.setFillColorType(0);renderOpacityPass(root,1,true);
 assert.equal(opacity(1,1),1);assert.ok(stats.postOpacityWrites>0);
 assert.equal(p.invalidRects.size,0);
});

test('vertex-alpha adapter supports the compatibility accessor and fails loudly if the engine rejects the mode',()=>{
 const {Node,Sprite,GroundMesh}=runtime();
 const original=Sprite.prototype.setFillColorType;
 (Sprite.prototype as any).setFillColorType=undefined;
 const legacy=new Node();new GroundMesh(legacy);assert.equal(legacy.getComponent(Sprite).useVertexOpacity,true);
 Sprite.prototype.setFillColorType=()=>{};
 assert.throws(()=>new GroundMesh(new Node()),/vertex_alpha_mode_rejected/);
 Sprite.prototype.setFillColorType=original;
});

test('warmed native glows retain quad and mesh pools, and reused ordinary facets clear vertex alpha overrides',()=>{
 const manifest={frames:{f2_hitFlash:{s:'sheet',r:[0,0,32,32],a:[.5,.5]}},sheets:{sheet:'sheet'}};
 const {stats,Node,Sprite,NativePaint}=runtime(undefined,manifest),root=new Node(),p=new NativePaint(root);
 NativePaint.textures.sheet={isValid:true,width:256,height:256};
 const draw=(t:number)=>{
  p.begin({W:400,H:800});p.beginAtlasBatch(true);
  for(let i=0;i<3;i++)p.drawGlow(100+i*10+t*.01,200,40,20,'#ffbb66',.4+i*.1);
  p.endAtlasBatch();p.end();
 };
 draw(0);const warm={...stats},nodes=p.createdNodes,group=p.atlasLayers[0].get('sheet'),quadCount=group.pool.length,first=group.pool[0];
 assert.equal(p.activeNodes,1);assert.equal(quadCount,48*3);
 for(let i=0;i<120;i++)draw(i);
 assert.equal(p.createdNodes,nodes);assert.equal(group.pool.length,quadCount);assert.equal(group.pool[0],first);
 for(const key of ['materials','meshAllocations','frames','rects','sizes','offsets'] as const)assert.equal(stats[key],warm[key]);
 p.begin({W:400,H:800});p.beginAtlasBatch();p.drawFacet([[0,0],[2,0],[1,3]],'#fff',.6);p.endAtlasBatch();p.end();
 const sprite=root.children.find(n=>n.active)!.getComponent(Sprite),r=sprite.renderData;
 for(let i=0;i<4;i++)assert.ok(Math.abs(r.chunk.vb[i*9+8]-.6)<1e-6,'ordinary triangle must not inherit glow edge transparency');
 assert.deepEqual([r.data[0].x,r.data[0].y,r.data[1].x,r.data[1].y,r.data[2].x,r.data[2].y,r.data[3].x,r.data[3].y],[-200,400,-198,400,-199,397,-199,397]);
 assert.equal(stats.shadowTessellations,0);
});

test('adaptive rounded atlases keep identical authored body bounds and normalized UVs in both sprite and mesh paths',()=>{
 const manifest={sheets:{sheet:'fixture'},frames:{actor:{s:'sheet',r:[1700,1600,348,337],a:[.5,.05],bh:216}}};
 const draw=(scaled:boolean,batch:boolean)=>{
  const {Node,Sprite,NativePaint}=runtime(scaled?{sizes:{sheet:[2048,1937]}}:undefined,manifest),root=new Node(),p=new NativePaint(root);
  NativePaint.textures.sheet={isValid:true,width:scaled?1597:2048,height:scaled?1511:1937};
  p.begin({W:390,H:844});if(batch)p.beginAtlasBatch();const box=p.frame('actor',195,422,48,{refH:216});if(batch)p.endAtlasBatch();p.end();
  assert.equal(p.invalidRects.size,0);const sprite=root.children[0].getComponent(Sprite);
  if(batch){const vb=sprite.renderData.chunk.vb;assert.ok(Math.abs(vb[3]-1700/2048)<1e-6);assert.ok(Math.abs(vb[4]-1600/1937)<1e-6);}
  else {const rect=sprite.spriteFrame.rect;assert.ok(Math.abs((rect.x+rect.width)/(scaled?1597:2048)-1)<1e-6);}
  return {...box};
 };
 assert.deepEqual(draw(true,false),draw(false,false));assert.deepEqual(draw(true,true),draw(false,true));
});
