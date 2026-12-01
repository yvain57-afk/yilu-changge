import assert from 'node:assert/strict';
import test from 'node:test';
import {createHash} from 'node:crypto';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import sharp from 'sharp';
import {MANIFEST} from '../assets/scripts/formal/manifest';
import {MAX_ENEMIES,NIGHT_RUSH_HALF_WIDTH,NightWatch,nightDraft} from '../assets/scripts/formal/NightWatch';
import {NightWatchCompanion} from '../assets/scripts/formal/NightWatchCompanion';
import {ArenaCamera,NightWatchView,nightHeaderLayout} from '../assets/scripts/formal/NightWatchView';
import type {NativePaint} from '../assets/scripts/formal/NativePaint';
import {runtime} from './native-paint-runtime';

const size={W:320,H:568,top:26,bottom:24,capsule:{x:218,y:22,w:92,h:34}};
function recorder(){
  const sprites:{key:string;x:number;y:number;h:number;id?:string;role?:string;flip?:boolean;sy?:number;rot?:number;refH?:number;grip?:number[]}[]=[];
  const glyphs:{pass:string;text:string;x:number;y:number;font:string;align:string}[]=[];
  const lines:{color:string;x:number;y:number}[]=[];
  const circles:{x:number;y:number;r:number}[]=[];
  const boxes:{color:string;x:number;y:number;w:number;h:number}[]=[];
  const glows:{x:number;y:number;rx:number;ry:number;role:string;additive:boolean}[]=[];
  let nodes=0,graphic=false,additive=false,matrix=[1,0,0,1,0,0];
  const stack:number[][]=[];
  const point=(x:number,y:number)=>({x:matrix[0]*x+matrix[2]*y+matrix[4],y:matrix[1]*x+matrix[3]*y+matrix[5]});
  const next=()=>{nodes++;graphic=false;},path=()=>{if(!graphic){nodes++;graphic=true;}};
  const paint=new Proxy({
    fillStyle:'',strokeStyle:'',font:'',textAlign:'',
    begin(){sprites.length=glyphs.length=lines.length=circles.length=boxes.length=glows.length=0;nodes=0;graphic=false;matrix=[1,0,0,1,0,0];stack.length=0;additive=false;},
    save(){stack.push([...matrix]);},restore(){matrix=stack.pop()||[1,0,0,1,0,0];},
    translate(x:number,y:number){matrix[4]+=matrix[0]*x+matrix[2]*y;matrix[5]+=matrix[1]*x+matrix[3]*y;},
    scale(x:number,y:number){matrix[0]*=x;matrix[1]*=x;matrix[2]*=y;matrix[3]*=y;},
    rotate(t:number){const [a,b,c,d]=matrix,co=Math.cos(t),si=Math.sin(t);matrix[0]=a*co+c*si;matrix[1]=b*co+d*si;matrix[2]=c*co-a*si;matrix[3]=d*co-b*si;},
    beginAtlasBatch(value=false){additive=value;},endAtlasBatch(){additive=false;},
    drawGlow(x:number,y:number,rx:number,ry:number,_tint:string,_alpha:number,role:string){glows.push({...point(x,y),rx,ry,role,additive});},
    fill:path,stroke:path,strokeRect:path,
    fillRect(x:number,y:number,w:number,h:number){path();boxes.push({color:this.fillStyle,x,y,w,h});},
    lineTo(x:number,y:number){lines.push({color:this.strokeStyle,x,y});},
    arc(x:number,y:number,r:number){circles.push({x,y,r});},
    fillText(value:string,x:number,y:number){next();glyphs.push({pass:'fill',text:value,x,y,font:this.font,align:this.textAlign});},
    strokeText(value:string,x:number,y:number){glyphs.push({pass:'outline',text:value,x,y,font:this.font,align:this.textAlign});},
    drawImage(im:{sheet:string},sx:number,sy:number,sw:number,sh:number,x:number,y:number,w:number,h:number){
      assert.ok(MANIFEST.sheets[im.sheet]);assert.ok([sx,sy,sw,sh,x,y,w,h].every(Number.isFinite));assert.ok(sw>0&&sh>0&&w>0&&h>0);next();
    },
    measure:(s:string,n:number)=>[...s].reduce((v,k)=>v+(/[^\x00-\x7F]/.test(k)?n:n*.59),0),
    frame(key:string,x:number,y:number,h:number,o:any={}){
      assert.ok(MANIFEST.frames[key],key);assert.ok([x,y,h].every(Number.isFinite)&&h>0);next();
      sprites.push({key,...point(x,y),h,role:o.role,id:o.actorId,flip:o.flip,sy:o.sy,rot:o.rot,refH:o.refH,grip:o.grip});
    }
  },{get:(obj,prop)=>prop in obj?Reflect.get(obj,prop):()=>{}}) as unknown as NativePaint;
  return {sprites,glyphs,boxes,lines,circles,glows,paint,nodes:()=>nodes};
}
const unit=size.W/12.6;
test('dense eight-slot HUD keeps bitmap refinement below icons and inside separate dark cells',()=>{
  for(const W of [320,390,430]){
    const run=new NightWatch(1,'spear'),view=new NightWatchView(),r=recorder();
    for(const key of ['slash','ward','bolt','fan'] as const)run.weapons[key]=24;
    for(const key of ['force','vigor','tempo','magnet'] as const)run.formations[key]=24;
    run.elapsed=100;view.render(r.paint,run,{...size,W},false);
    const badges=r.sprites.filter(s=>s.role==='hud-arm'||s.role==='hud-formation');
    const digits=r.glyphs.filter(g=>g.text==='4+20'&&g.pass==='fill');
    const cells=r.boxes.filter(b=>b.color==='rgba(18,32,36,.94)');
    assert.equal(badges.length,8);assert.equal(digits.length,8);assert.equal(cells.length,8);
    cells.forEach((cell,i)=>{
      const d=digits[i],icon=badges[i],font=Number(d.font.match(/[\d.]+/)![0]),width=font*.59*d.text.length;
      assert.ok(d.x<=cell.x+cell.w-2&&d.x-width>=cell.x+2);
      assert.ok(d.y-font/2>icon.y+icon.h/2,'digit and icon occupy separate vertical bands');
      assert.ok(cell.x>=8&&cell.x+cell.w<=W-8);
      if(i)assert.ok(cell.x-(cells[i-1].x+cells[i-1].w)>=1.99);
    });
  }
});
function rescue(run:NightWatch,id='zhao'){const ally=new NightWatchCompanion(id);run.companions.push(ally);return ally;}
test('central general stays at ground anchor as grass scrolls, terrain mirrors and actors retain depth order',()=>{
  const run=new NightWatch(1,'spear',{companions:['zhao']}),v=new NightWatchView(),r=recorder();rescue(run);run.enemies.length=0;
  for(const [id,x,y,kind] of [[4,1,3,'raider'],[5,0,-3,'runner']] as const)run.enemies.push({id,x,y,kind,hp:2,maxHp:2,hit:0,windup:0});
  v.render(r.paint,run,size,false);
  const hero=()=>r.sprites.find(s=>s.role==='hero_body')!;
  assert.deepEqual([hero().x,hero().y],[size.W/2,size.H*.53]);
  assert.ok(Math.abs(hero().h-1.46*unit)<.001);
  assert.deepEqual(r.sprites.filter(s=>['enemy','hero_body','ally'].includes(s.role!)).map(s=>s.id),['4','player','zhao','5']);
  assert.ok(r.sprites.some(s=>s.role==='ally'&&s.key.includes('zhao')));
  assert.ok(r.sprites.some(s=>s.role==='scenery'&&s.key==='night_brazier'));
  assert.ok(r.sprites.some(s=>s.role==='terrain-stone'&&s.key==='night_stone_tile'));
  assert.ok(r.sprites.some(s=>s.role==='plaza-medallion'&&s.key==='night_plaza_medallion'));
  const tiles=r.sprites.filter(s=>s.role==='terrain');
  assert.ok(tiles.every(s=>s.key==='grassGround'&&Math.abs(s.sy!)===.82));
  assert.ok(tiles.some(s=>s.flip)&&tiles.some(s=>!s.flip)&&tiles.some(s=>s.sy!<0));
  assert.ok(r.boxes.some(b=>b.x===size.W/2-25&&b.y===size.H*.53+7&&b.w===50&&b.h===6));
  const before=r.sprites.find(s=>s.id==='4')!;run.player.x=run.player.prevX=1;run.player.y=run.player.prevY=1;v.render(r.paint,run,size,false,'',false,{dt:1/60});
  const after=r.sprites.find(s=>s.id==='4')!;
  assert.ok(Math.abs((before.x-after.x)-unit)<1e-8&&after.y>before.y);
  assert.deepEqual([hero().x,hero().y],[size.W/2,size.H*.53]);
});
test('equipped horse, held weapon, slash, projectile, crystal and boss warning use the model positions',()=>{
  const run=new NightWatch(3,'guandao',{companions:['guan'],treasures:{ma:'chitu'}}),v=new NightWatchView(),r=recorder();
  run.enemies.length=0;run.weapons.ward=4;run.step(1/30);
  run.enemies.push({id:1,x:0,y:2,kind:'boss',hp:80,maxHp:100,hit:1,windup:.9});run.bossAction='warn';run.rushX=0;run.rushY=-1;
  run.slashes.push({id:57,x:0,y:0,angle:0,radius:3,life:.7,rank:4});
  run.projectiles.push({id:22,x:1,y:2,vx:16,vy:0,pierce:2,damage:3,life:.8,fire:true,hitIds:[]});
  run.zones.push({id:41,x:0,y:2,radius:1.8,life:1,tickTimer:.4,awakened:true});run.fallen.push({id:11,x:2,y:-1,life:.8,kind:'raider'});
  for(const tier of [1,2,3] as const)run.orbs.push({id:tier,x:tier,y:1,tier,value:tier*2,magnetized:true});
  v.render(r.paint,run,size,false);
  for(const key of ['g_lubuWind','g_icon_guandao','f2_bladeWave','g_redFallen','fireArrow','f2_muzzleFlash'])assert.ok(r.sprites.some(s=>s.key===key),key);
  assert.ok(r.sprites.find(s=>s.role==='hero_body')!.key.startsWith('night_ride_chitu'));
  assert.equal(r.sprites.filter(s=>s.role==='ward').length,8);
  const arrow=r.sprites.find(s=>s.role==='bolt')!;
  assert.ok(Math.abs(arrow.x-size.W/2-unit)<1e-6&&Math.abs(arrow.rot!-Math.PI/2)<1e-6);
  for(const sign of [-1,1])assert.ok(r.lines.some(l=>l.color==='#eebc69'&&Math.abs(l.x-size.W/2-sign*unit*NIGHT_RUSH_HALF_WIDTH)<.001));
});
test('stone gate touches its shadow and the north boundary fades across multiple turf rows',()=>{
  const run=new NightWatch(2),v=new NightWatchView(),r=recorder();run.player.y=run.player.prevY=55;
  run.zones.push({id:1,x:0,y:54,radius:1.9,life:2.17,tickTimer:.4,awakened:true});v.render(r.paint,run,size,false);
  const gate=r.sprites.find(s=>s.key==='night_gate')!;
  assert.ok(gate,'the actual north gate must be visible');
  const shadow=r.sprites.find(s=>s.role==='fort-shadow'&&Math.abs(s.x-gate.x)<unit*.3)!;
  assert.ok(shadow,'the north gate must retain its ground shadow');
  assert.deepEqual(MANIFEST.frames[gate.key].a,[.5,0],'new gate art is bottom-anchored');
  assert.ok(Math.abs(gate.y-shadow.y)<unit*.1,'the gate base must touch its shadow');
  const light=r.glows.find(g=>g.role==='warm-light-pool'&&Math.abs(g.x-gate.x)<unit*.1&&Math.abs(g.y-gate.y)<unit*.2);
  assert.ok(light?.additive&&light.rx>0&&light.ry>0,'gate light is a real additive disk at its base');
  assert.ok(r.sprites.some(s=>s.role==='fire-impact')||r.glows.some(g=>g.role==='fire-impact'));
  const bands=r.boxes.filter(b=>b.color.startsWith('rgba(11,22,30,')&&b.w===size.W);
  assert.ok(new Set(bands.map(b=>b.color)).size>=8&&new Set(bands.map(b=>b.color)).size<=11);
});
test('one-thumb input and safe actions expose only the reachable action of the current phase',()=>{
  const run=new NightWatch(99),v=new NightWatchView(),r=recorder();
  const check=(ids:string[])=>{
    assert.deepEqual(v.actions.map(a=>a.id),ids);
    for(const [i,a] of v.actions.entries()){
      assert.ok(a.x>=0&&a.x+a.w<=size.W&&(a.id==='night-pause'?a.y===size.capsule.y&&a.x+a.w<=size.capsule.x-8:a.y>=size.capsule.y+size.capsule.h)&&a.y+a.h<=size.H-size.bottom);
      assert.ok(a.w>=48&&a.h>=48);if(i)assert.ok(a.y>=v.actions[i-1].y+v.actions[i-1].h);
    }
  };
  v.render(r.paint,run,size,false);check(['night-pause']);assert.ok(r.glyphs.some(g=>g.text.includes('任意拖动走位')));
  v.render(r.paint,run,size,false,'',false,{stick:{x:210,y:380,knobX:231,knobY:372}});
  assert.ok(r.sprites.some(s=>s.key==='night_joystick_knob'&&s.x===231&&s.y===372));assert.ok(!r.glyphs.some(g=>g.text.includes('任意拖动走位')));
  v.render(r.paint,run,size,true);check(['night-resume','night-home']);
  run.phase='upgrade';run.weapons.slash=3;run.formations.force=1;run.choices=nightDraft(run.weapons,run.formations,false,()=>.2);
  v.render(r.paint,run,size,false);check(['night-upgrade-0','night-upgrade-1','night-upgrade-2']);
  run.phase='won';v.render(r.paint,run,size,false,'首胜军功 +20');check(['night-retry','night-home']);
  v.render(r.paint,run,size,false,'保存失败',true);check(['night-save','night-home']);assert.equal(v.actions[1].label,'放弃本次战绩');
});
test('popup values use integer bitmap glyphs with bounded coordinates and no outline or Chinese prefixes',()=>{
  const run=new NightWatch(5),v=new NightWatchView(),r=recorder();
  for(const [id,x,amount,tag] of [[1,-4.5,14.1,'爆燃'],[2,4.4,24.7,'暴击']] as const)run.popups.push({id,x,y:0,amount,tag,life:1});
  v.render(r.paint,run,size,false);
  for(const value of ['14','25']){
    const hits=r.glyphs.filter(g=>g.text===value);assert.equal(hits.length,1);assert.equal(hits[0].pass,'fill');
    const sizePx=value==='25'?17:13,w=r.paint.measure(value,sizePx);assert.ok(hits[0].x>=w/2+5&&hits[0].x<=size.W-w/2-5);
  }
  assert.ok(!r.glyphs.some(g=>g.text.includes('爆燃')||g.text.includes('24.7')));
});
test('coincident boss damage keeps critical hits readable and the general HP strip clear',()=>{
  const run=new NightWatch(5),v=new NightWatchView(),r=recorder();
  for(let i=0;i<12;i++)run.popups.push({id:i,x:0,y:-1.8,amount:i===0?21.1:14.3,tag:i===0?'破绽':i===1?'暴击':'',life:1});
  v.render(r.paint,run,size,false);
  const hits=r.glyphs.filter(g=>g.text==='21'||g.text==='14');
  assert.ok(hits.some(h=>h.text==='21')&&hits.some(h=>h.text==='14'));
  const anchor=size.H*.53;
  for(let i=0;i<hits.length;i++){
    const h=hits[i];assert.ok(h.y+7<=anchor+4||h.y-7>=anchor+16);
    for(const other of hits.slice(i+1))assert.ok(Math.abs(h.y-other.y)>=15||Math.abs(h.x-other.x)>32);
  }
});
test('interpolation advances both actors and arrows between fixed ticks; a stopped party keeps its standing pose',()=>{
  const run=new NightWatch(9,'spear',{companions:['zhao']}),v=new NightWatchView(),r=recorder(),ally=rescue(run);
  run.enemies.length=0;ally.x=ally.prevX=-1.7;ally.y=ally.prevY=-.6;ally.moving=0;ally.slashAnim=0;
  run.enemies.push({id:7,kind:'raider',x:2,y:0,prevX:1,prevY:0,hp:35,maxHp:35,windup:0,hit:0});
  run.projectiles.push({id:17,rank:1,ally:false,x:2,y:2,prevX:1,prevY:2,vx:16,vy:0,pierce:1,damage:10,fire:false,life:1,hitIds:[]});
  const draw=(alpha:number)=>{
    Object.defineProperty(run,'renderAlpha',{get:()=>alpha,configurable:true});v.render(r.paint,run,size,false,'',false,{dt:1/60});
    return ['enemy','bolt','hero_body','ally'].map(role=>r.sprites.find(s=>s.role===role)!);
  };
  const a=draw(.2);run.elapsed+=1;const b=draw(.7);
  for(let i=0;i<2;i++)assert.ok(Math.abs(b[i].x-a[i].x-unit*.5)<1e-5);
  assert.equal(a[2].key,b[2].key);assert.equal(a[3].key,b[3].key);assert.ok(!a[3].key.includes('_run'));
});
test('paired equipment, officer charge, chest and four-star cards have separate actionable states',()=>{
  const run=new NightWatch(2,'guandao',{companions:['zhao']}),v=new NightWatchView(),r=recorder();
  rescue(run);run.weapons.slash=3;run.formations.force=1;run.companion!.charge=1;v.render(r.paint,run,size,false);
  assert.ok(r.sprites.some(s=>s.role==='hud-arm')&&r.sprites.some(s=>s.role==='hud-formation'));const act=v.actions.find(a=>a.id==='night-assist')!;
  assert.ok(act.w>=52&&act.h>=52&&act.y+act.h<=size.H-size.bottom);
  run.companion!.charge=.5;v.render(r.paint,run,size,false);assert.ok(!v.actions.some(a=>a.id==='night-assist'));
  run.phase='upgrade';run.chest=true;run.choices=nightDraft(run.weapons,run.formations,true,()=>.2);
  v.render(r.paint,run,size,false);assert.ok(r.glyphs.some(g=>g.text.includes('先锋兵匣')));
  assert.ok(r.glyphs.some(g=>g.text==='兵阵合璧')&&r.glyphs.some(g=>g.text.includes('锋矢杀阵 ★1')));
});

test('full rank-24 pools and dual officer cinemas stay below native node, mesh and font limits',async()=>{
  const {NativePaint:Renderer,Label,LabelOutline,Node}=runtime(undefined,MANIFEST);
  Renderer.digits={name:'YiluGateDigits'};
  await Promise.all(Object.entries(MANIFEST.sheets).map(async([key,path])=>{
    const {width,height}=await sharp('assets/resources/'+path+'.png').metadata();
    Renderer.textures[key]={isValid:true,width,height};
  }));
  const paint=new Renderer(new Node()),view=new NightWatchView();
  const viewport={W:390,H:844,top:31,bottom:26,capsule:{x:272,y:30,w:98,h:32}};
  const samples=[];
  for(const position of [{name:'营心',x:0,y:0},{name:'北门',x:0,y:55},{name:'帅帐',x:28,y:30},{name:'侧墙',x:55,y:20},{name:'南门',x:0,y:-55},{name:'西营',x:-28,y:-30}])for(const id of ['guan','zhao','zhuge','zhou','hua','cao']){
    const run=new NightWatch(62,'huaji',{companions:[id],treasures:{ma:'dilu'}});
    rescue(run,id);rescue(run,'zhao');
    for(const k of ['slash','bolt','fan','ward'] as const)run.weapons[k]=24;
    for(const k of ['force','vigor','tempo','magnet'] as const)run.formations[k]=24;
    run.step(1/30);run.elapsed=182;run.wave=4;run.shield=true;run.windTime=1;run.starTime=1;run.xp=11;
    const base=position.y,baseX=position.x;
    run.player.x=run.player.prevX=baseX;run.player.y=run.player.prevY=base;
    run.companion!.x=run.companion!.prevX=baseX-1.1;run.companion!.y=run.companion!.prevY=base-.8;
    const second=run.companions[1];second.x=second.prevX=baseX+1.8;second.y=second.prevY=base+1.1;
    run.rescues.push({id:100,personId:'zhou',x:baseX+22,y:base,guards:[],progress:0,rescued:false});
    for(let j=0;j<8;j++)run.lootCrates.push({id:j,x:baseX+j%4-2,y:base+Math.floor(j/4)*2,upgrade:'bolt'});
    run.enemies.length=0;run.slashes.length=0;run.projectiles.length=0;run.zones.length=0;run.fallen.length=0;run.fx.length=0;run.orbs.length=0;run.popups.length=0;
    for(let i=0;i<MAX_ENEMIES;i++){
      const x=baseX+(i%10-4.5)*.90,y=base+(Math.floor(i/10)-5)*1.1;
      run.enemies.push({id:i,kind:i===0?'boss':i%4===1?'guard':'raider',x,y,prevX:x-.02,prevY:y+.02,hp:1600,maxHp:1600,hit:i%5===0?.9:0,windup:0});
    }
    run.bossAction='warn';run.rushX=1;run.rushY=0;
    // Saturate the renderer with all 24 physical blades inside the viewport.
    for(const b of run.wardBlades){b.x=baseX+Math.cos(b.angle)*(b.inner?2.5:4.5);b.y=base+Math.sin(b.angle)*(b.inner?2.5:4.5);}
    for(let i=0;i<80;i++)run.orbs.push({id:i,x:baseX+i%9-4,y:base+i%11-5,value:4,tier:([1,2,3] as const)[i%3],magnetized:i%2===0});
    for(let i=0;i<96;i++){
      const x=baseX+i%8-4,y=base+i%7-3;
      run.projectiles.push({id:i,rank:24,ally:false,x,y,prevX:x-.1,prevY:y,vx:10,vy:6,pierce:2,damage:28,fire:true,life:.8,hitIds:[]});
    }
    for(let i=0;i<16;i++)run.slashes.push({id:i,x:baseX,y:base,radius:3.4,angle:i*Math.PI*.25,rank:24,life:.8});
    for(let i=0;i<20;i++)run.zones.push({id:i,x:baseX+i%5-2,y:base+Math.floor(i/5)-1.5,radius:2.1,life:2.09,tickTimer:.4,awakened:true,rank:24});
    for(let i=0;i<16;i++)run.fallen.push({id:i,x:baseX+i%5,y:base-3,kind:'runner',life:.4});
    for(let i=0;i<12;i++)run.popups.push({id:i,x:baseX+i%5-2,y:base+Math.floor(i/5)*1.2,tag:'暴击',amount:23+i*.845,life:.7});
    for(const [i,kind] of (['upgrade','force','wind','star','shield','scar','arrowBurst'] as const).entries())
      run.fx.push({id:i,kind,x:baseX+i%3-1,y:base+.7,angle:i*.5,radius:2.4,life:.81,duration:.9,tickIn:.1});
    run.visualFx.length=0;
    for(let i=0;i<32;i++)run.visualFx.push({id:i,kind:(['fireImpact','slashHeat','wardSpark','arrowImpact'] as const)[i%4],
      x:baseX+i%5-2,y:base+i%7-3,radius:2.5,angle:i*.5,power:4,life:.9,duration:1});
    const ally=run.companion!;ally.charge=1;ally.bannerTime=1.14;
    const kind=ally.style==='breaker'?'slash':ally.style==='volley'?'raid':ally.style;
    for(let i=0;i<24;i++)ally.fx.push({kind,x:baseX-3+i%8*.75,y:base+2+(i%3)*.5,toX:baseX+3,toY:base-2,angle:i*.8,radius:3.3,age:.14,duration:.72,ultimate:true});
    for(let i=0;i<24;i++)second.fx.push({kind:'raid',x:baseX-2,y:base+1,toX:baseX+2,toY:base-1,angle:i*.8,radius:3.3,age:.14,duration:.72,ultimate:true});
    view.render(paint,run,viewport,false,'',false,{dt:1/60,stick:{x:60,y:633,knobX:80,knobY:628}});
    const submissions=paint.submissions;
    const roles=(role:string)=>submissions.filter((a:{role:string})=>a.role===role).length;
    assert.equal(roles('enemy'),MAX_ENEMIES);assert.equal(roles('orb'),80);assert.equal(roles('ward'),24);assert.equal(roles('bolt'),96);
    assert.equal(roles('ally'),2);assert.equal(roles('loot-crate'),8);assert.equal(roles('rescue-guide'),1);assert.equal(roles('cinema_portrait'),1);assert.equal(roles('hud-arm'),4);assert.equal(roles('hud-formation'),4);
    const labels=paint.pools.label.filter((e:any)=>e.n.active).map((e:any)=>({label:e.n.getComponent(Label),outline:e.n.getComponent(LabelOutline)}));
    const ttf=labels.filter((e:any)=>!e.label.font).length;
    const damage=labels.filter((e:any)=>e.label.fontSize===34);
    assert.ok(damage.length>=1);
    for(const {label,outline} of damage){assert.equal(label.font,Renderer.digits);assert.match(label.string,/^[0-9]+$/);assert.equal(outline.enabled,false);}
    assert.ok(paint.activeNodes<=215,id+' active nodes '+paint.activeNodes);assert.ok(ttf<=8,id+' dynamic TTF labels '+ttf);
    assert.equal(paint.invalidRects.size,0);assert.equal(paint.missing.size,0);
    let quads=0,indices=0,capacity=0,alphaQuads=0,additiveQuads=0;
    const meshes=['ground','ground-additive'].flatMap(type=>(paint.pools[type]||[]).filter((e:any)=>e.n.active).map((entry:any)=>({entry,type})));
    assert.ok(meshes.some(e=>e.type==='ground')&&meshes.some(e=>e.type==='ground-additive'),'both alpha and additive pools must be exercised');
    for(const {entry,type} of meshes){
      const mesh=entry.mesh,r=mesh.sprite.renderData;r.chunk.meshBuffer.indexOffset=0;
      mesh.assembler.fillBuffers(mesh.sprite);quads+=mesh.quads.length;indices+=r.chunk.meshBuffer.indexOffset;capacity+=mesh.capacity;
      assert.equal(r.chunk.meshBuffer.indexOffset,mesh.quads.length*6,'only live indices are submitted');
      if(type==='ground-additive')additiveQuads+=mesh.quads.length;else alphaQuads+=mesh.quads.length;
    }
    const sample={id,style:ally.style,scene:position.name,position:{x:baseX,y:base},activeNodes:paint.activeNodes,nodesByType:{...paint.used},dynamicTTF:ttf,
      damageBitmap:damage.length,quads,alphaQuads,additiveQuads,vertices:quads*4,indices,reservedQuads:capacity};
    assert.ok(quads>240&&capacity<quads*2.5,'retained meshes should grow by live layer size');
    samples.push(sample);
  }
  console.info('native budget maxima',Math.max(...samples.map(s=>s.activeNodes)),'nodes,',Math.max(...samples.map(s=>s.dynamicTTF)),'TTF labels');
  if(['1','true'].includes(process.env.NIGHT_V7_CAPTURE_BUDGET||'')){
    const dir=process.env.NIGHT_CAPTURE_DIR||'.cache/wechat-build/night-watch-v7-20261201';mkdirSync(dir,{recursive:true});
    const files=['assets/scripts/formal/NightWatchView.ts','assets/scripts/formal/NativePaint.ts','assets/scripts/formal/GroundMesh.ts',
      'assets/scripts/formal/NightWatch.ts','assets/scripts/formal/NightWatchCompanion.ts','assets/scripts/formal/NightWatchEffects.ts','assets/scripts/formal/NightWatchActors.ts','assets/scripts/formal/NightEnvironment.ts','tests/night-watch-view.test.ts','tests/night-environment.test.ts','tests/native-paint-runtime.ts'];
    const evidence={candidate:process.env.NIGHT_CAPTURE_CANDIDATE||'0.14.0 / 2026120107',method:'正式视图和绘制代码，Cocos组件边界mock。完整统计普通与Additive两类网格、实际节点和字体。非实体手机帧率。',
      orbAssetAudit:{method:'五片明暗晶体面共用现有hitFlash近白像素与池化mesh，浮光和拖尾复用现有图集。',orb:'faceted crystal mesh',glint:'f2_muzzleFlash'},
      replay:'NIGHT_V7_CAPTURE_BUDGET=1 npm run test:targeted -- tests/night-watch-view.test.ts',
      sourceSHA256:Object.fromEntries(files.map(f=>[f,createHash('sha256').update(readFileSync(f)).digest('hex')])),
      scenario:{viewport,scenes:['营心','北门','帅帐','侧墙','南门','西营'],rank:24,enemies:MAX_ENEMIES,orbs:80,shots:96,blades:24,slashes:16,zones:20,fallen:16,popups:12,formations:4,pacts:4,visualEffects:32,companions:2,companionEffects:48,cinema:true},
      samples};
    writeFileSync(dir+'/native-paint-budget.json',JSON.stringify(evidence,null,2)+'\n');
  }
});

test('capsule-aligned header leaves a full 48px pause target, wraps narrow summaries and paints only acquired badges',()=>{
  for(const W of [320,390,430]){
    const viewport={W,H:844,top:38,bottom:26,capsule:{x:W-112,y:32,w:98,h:32}},run=new NightWatch(12),view=new NightWatchView(),r=recorder();
    const layout=nightHeaderLayout(viewport);view.render(r.paint,run,viewport,false);
    const pause=view.actions.find(a=>a.id==='night-pause')!;
    assert.equal(pause.y,32);assert.equal(pause.w,48);assert.equal(pause.h,48);
    assert.ok(pause.x+pause.w<=viewport.capsule.x-8);
    assert.ok(layout.summaryX+layout.summaryW<=viewport.capsule.x-8);
    assert.equal(layout.bottom-layout.top,75);
    assert.ok(!r.sprites.some(s=>s.key==='night_hud_plate'||s.role==='hud-slot'));
    const acquired=Object.values(run.weapons).concat(Object.values(run.formations)).filter(Boolean).length;
    assert.equal(r.sprites.filter(s=>s.role==='hud-arm'||s.role==='hud-formation').length,acquired);
    assert.equal(layout.wrap,W<430);
    if(layout.wrap)assert.ok(r.glyphs.some(g=>g.text.startsWith('击退 ')));
  }
});

test('two rescued officers retain independent depth, directions, body size and assist readiness',()=>{
  const run=new NightWatch(4),view=new NightWatchView(),r=recorder();
  assert.equal(run.companions.length,0);view.render(r.paint,run,size,false);
  assert.ok(!r.sprites.some(s=>s.role==='ally'));
  const first=rescue(run,'zhao'),second=rescue(run,'guan');
  first.x=first.prevX=-2;first.y=first.prevY=2;first.facingX=1;first.facingY=-1;
  second.x=second.prevX=2;second.y=second.prevY=-2;second.facingX=-1;second.facingY=0;second.charge=1;
  view.render(r.paint,run,size,false);
  const allies=r.sprites.filter(s=>s.role==='ally');
  assert.deepEqual(allies.map(s=>s.id),['zhao','guan']);assert.ok(allies.every(s=>Math.abs(s.h-unit*1.38)<.001));
  assert.ok(allies[0].y<allies[1].y);assert.ok(view.actions.some(a=>a.id==='night-assist'));
});

test('rescue beacon, offscreen compass, loot pillar and visible refinement survive ranks above four',()=>{
  const run=new NightWatch(8),view=new NightWatchView(),r=recorder();
  run.rescues.push({id:1,personId:'zhao',x:0,y:21,progress:0,guards:[],rescued:false});
  run.lootCrates.push({id:2,x:1,y:1,upgrade:'bolt'});
  run.weapons.ward=9;run.formations.vigor=8;run.step(1/30);run.weapons.ward=9;
  view.render(r.paint,run,size,false);
  for(const role of ['rescue-guide','loot-crate','loot-beacon','ward'])assert.ok(r.sprites.some(s=>s.role===role),role);
  assert.ok(r.glyphs.some(g=>g.text==='4+5'));assert.ok(r.glyphs.some(g=>g.text.includes('救援')));
  run.rescues[0].x=1;run.rescues[0].y=2;run.rescues[0].progress=1.1;
  view.render(r.paint,run,size,false);
  assert.ok(r.sprites.some(s=>s.role==='rescue-flag'));assert.ok(!r.sprites.some(s=>s.role==='rescue-guide'));
  assert.ok(r.glyphs.some(g=>g.text==='破围 2s'));
});

test('pause exposes all eight pair slots and equipped treasure names while the live field stays compact',()=>{
  const run=new NightWatch(8,'spear',{treasures:{dian:'taiping',qi:'muniu',ma:'chitu'}}),view=new NightWatchView(),r=recorder();
  view.render(r.paint,run,size,true);
  assert.equal(r.sprites.filter(s=>s.role==='pause-equipment').length,8);
  assert.ok(r.glyphs.some(g=>g.text.includes('太平要术')&&g.text.includes('木牛流马')&&g.text.includes('赤兔马')));
  assert.ok(r.glyphs.some(g=>g.text.includes('刀波 × 锋矢')));
  assert.deepEqual(view.actions.map(a=>a.id),['night-resume','night-home']);
});


test('refinement choices and partner rank use the same four-star plus format as the HUD',()=>{
  const run=new NightWatch(6),view=new NightWatchView(),r=recorder();
  run.weapons.slash=6;run.formations.force=8;run.phase='upgrade';
  run.choices=[{id:'slash',title:'霸王裂空斩 · 神兵精炼+3',detail:'范围+8%',rank:7,pair:'force',badge:''}];
  view.render(r.paint,run,size,false);
  assert.ok(r.glyphs.some(g=>g.text==='★4+3'));
  assert.ok(r.glyphs.some(g=>g.text.includes('锋矢杀阵 ★4+4')));
  assert.ok(!r.glyphs.some(g=>g.text==='7阶'||g.text.includes('锋矢杀阵 ★8')));
});


test('camera follows interpolated ground travel without a second position lag, and limits look-ahead',()=>{
 const run=new NightWatch(1,'spear',{}),camera=new ArenaCamera(),viewport={W:390,H:844,top:40,bottom:34};
 Object.defineProperty(run,'renderAlpha',{get:()=>.5});
 camera.set(run,viewport,1/60,true);
 for(let i=0;i<60;i++){
  run.player.prevX=run.player.x;run.player.x+=.08;run.player.moveX=1;
  camera.set(run,viewport,1/60,false);
  const anchor=camera.wx(run.player);
  assert.ok(Math.abs(camera.ox-anchor)<=.120001);
  assert.ok(Math.abs(camera.heroX-195)<=3.715,'hero stays within four points of center');
 }
 for(let i=0;i<6;i++){
  const before=camera.ox;run.player.prevX=run.player.x;run.player.x-=.16;run.player.moveX=-1;
  camera.set(run,viewport,1/60,false);
  assert.ok(camera.ox<before,'camera must reverse with the world movement');
 }
 camera.set(run,{...viewport,reducedMotion:true},1/60,false);
 assert.equal(camera.ox,camera.wx(run.player));assert.equal(camera.heroX,195);
 assert.equal(camera.shakeX,0);assert.equal(camera.shakeY,0);
});
