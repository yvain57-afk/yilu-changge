import type {NativePaint} from './NativePaint';
import {NIGHT_ARENA_HALF,NIGHT_OBSTACLES,NIGHT_CAMP_PROPS,NIGHT_DEFENCE_PROPS,NIGHT_COLLISION_PROPS} from './NightWatch';
import type {NightWatch} from './NightWatch';
import {MANIFEST} from './manifest';

export interface NightEnvironmentCamera {
 ppu:number;ox:number;oy:number;cx:number;cy:number;W:number;H:number;heroX:number;heroY:number;
 x(n:number):number;y(n:number):number;visible(x:number,y:number,px:number,py?:number):boolean;
}
export interface NightStation {x:number;y:number;key:string;h:number;flip?:boolean;}
const ISO=.82,TILE=8.8,STONE=4.4,PLAZA=9.2,ROAD=4.4,LIMIT=NIGHT_ARENA_HALF+.6;
type Bounds=readonly [number,number,number,number];
export const NIGHT_STONE_REGIONS:readonly Bounds[]=[[-PLAZA,-PLAZA,PLAZA,PLAZA],[-ROAD,PLAZA,ROAD,LIMIT],[-ROAD,-LIMIT,ROAD,-PLAZA],[PLAZA,-ROAD,LIMIT,ROAD],[-LIMIT,-ROAD,-PLAZA,ROAD]];
/** Clip world-aligned UVs rather than stretching edge tiles or rounding the plaza to a tile cell. */
export function nightStonePatches(ix:number,iy:number){
 const x=ix*STONE,y=iy*STONE,result:{x:number;y:number;w:number;h:number;u:number;v:number;uw:number;vh:number}[]=[];
 for(const [l,b,r,t] of NIGHT_STONE_REGIONS){
  const x0=Math.max(x,l),y0=Math.max(y,b),x1=Math.min(x+STONE,r),y1=Math.min(y+STONE,t);
  if(x1>x0&&y1>y0){
   // World multiples such as 3 * 4.4 have a sub-pixel floating remainder.
   // Clamp the two UV endpoints before subtraction so the resource rectangle never exceeds its atlas frame.
   const unit=(n:number)=>Math.max(0,Math.min(1,n));
   const u=unit((x0-x)/STONE),v=unit(1-(y1-y)/STONE);
   result.push({x:x0,y:y0,w:x1-x0,h:y1-y0,u,v,uw:unit((x1-x)/STONE)-u,vh:unit(1-(y0-y)/STONE)-v});
  }
 }
 return result;
}
export const nightStoneAt=(x:number,y:number)=>NIGHT_STONE_REGIONS.some(([l,b,r,t])=>x>=l&&x<=r&&y>=b&&y<=t);
// Every boundary of the plaza/causeway union; road mouths deliberately have no blocking curb.
export const NIGHT_ROAD_EDGES:{x:number;y:number;length:number;angle:number;nx:number;ny:number}[]=[];
for(const s of [-1,1])for(const side of [-1,1]){
 NIGHT_ROAD_EDGES.push({x:side*(PLAZA+ROAD)/2,y:s*PLAZA,length:PLAZA-ROAD,angle:0,nx:0,ny:s});
 NIGHT_ROAD_EDGES.push({x:s*PLAZA,y:side*(PLAZA+ROAD)/2,length:PLAZA-ROAD,angle:Math.PI/2,nx:s,ny:0});
 NIGHT_ROAD_EDGES.push({x:s*ROAD,y:side*(LIMIT+PLAZA)/2,length:LIMIT-PLAZA,angle:Math.PI/2,nx:s,ny:0});
 NIGHT_ROAD_EDGES.push({x:side*(LIMIT+PLAZA)/2,y:s*ROAD,length:LIMIT-PLAZA,angle:0,nx:0,ny:s});
}
const KEYS={brazier:'night_brazier',drum:'night_drum',banner:'night_banner',palisade:'night_palisade',juma:'night_juma',rocks:'night_debris'};
const HEIGHTS={brazier:1.58,drum:1.55,banner:2.3,palisade:1.62,juma:1.18,rocks:.78};
function stations(){
 const result:NightStation[]=NIGHT_OBSTACLES.map((o,i)=>({x:o.x,y:o.y,key:KEYS[o.kind],h:HEIGHTS[o.kind],flip:i%2===1}));
 result.push(...NIGHT_CAMP_PROPS,...NIGHT_DEFENCE_PROPS);
 const add=(x:number,y:number,key:string,h:number,flip=false)=>result.push({x,y,key,h,flip});
 for(const s of [-1,1]){
  add(0,s*54.7,'night_steps',1.0);
  for(const side of [-1,1]){
   add(side*3.7,s*53.4,'night_lantern_post',2.25,side<0);
   add(side*10.2,s*52.6,'night_banner',2.65,side<0);
   for(let i=0;i<15;i++)add(side*(10.6+i*3.1),s*56,'night_wall',2.25,side<0);
  }
  for(let i=-16;i<=16;i++)if(Math.abs(i)>2)
   add(s*56,i*3.4,i%7===0?'night_tower':'night_wall',i%7===0?3.9:3.0,s<0);
  // Mid-ring corner towers and camps define four distinct districts along the causeways.
  for(const side of [-1,1]){
   add(side*24,s*21.5,'night_banner',2.8,side<0);
   add(side*24,s*19.4,'night_lantern_post',2.2,side<0);
   add(side*47,s*6.2,'night_banner',2.9,side<0);
  }
 }
 return result;
}
export const NIGHT_STATIONS=stations();
const detailSeed=(i:number)=>{const n=Math.sin(i*12.9898+78.233)*43758.5453;return n-Math.floor(n);};
export const NIGHT_DEBRIS=Array.from({length:484},(_,i)=>{
 const a=i%22,b=Math.floor(i/22),seed=detailSeed(i*7);
 return{x:-56+a*5.3+(detailSeed(i*7+1)-.5)*4,y:-56+b*5.3+(detailSeed(i*7+2)-.5)*4,
  seed,flip:detailSeed(i*7+3)>.5,angle:detailSeed(i*7+4)*Math.PI*2,alpha:.42+detailSeed(i*7+5)*.34};
}).filter(v=>v.seed>.28&&!NIGHT_STONE_REGIONS.some(([l,b,r,t])=>v.x>=l-.8&&v.x<=r+.8&&v.y>=b-.8&&v.y<=t+.8)
 &&!NIGHT_COLLISION_PROPS.some(o=>(v.x-o.x)**2+(v.y-o.y)**2<(o.r+.6)**2));
function groundSprite(p:NativePaint,c:NightEnvironmentCamera,key:string,x:number,y:number,w:number,h:number,angle:number,alpha:number,role:string,flip=false){
 const f=MANIFEST.frames[key],height=h*c.ppu;
 p.save();p.translate(c.x(x),c.y(y));p.scale(1,ISO);p.rotate(-angle);p.scale((flip?-1:1)*w/h/(f.r[2]/f.r[3]),1);
 p.frame(key,0,0,height,{center:true,alpha,role});p.restore();
}
export function drawNightEnvironment(p:NativePaint,c:NightEnvironmentCamera,run:NightWatch,calm:boolean){
 p.beginAtlasBatch();
 const pitch=c.ppu*TILE;
 const xmin=c.ox-c.cx/c.ppu-1,xmax=c.ox+(c.W-c.cx)/c.ppu+1;
 const ymin=c.oy-(c.H-c.cy)/(c.ppu*ISO)-1,ymax=c.oy+c.cy/(c.ppu*ISO)+1;
 for(let j=Math.floor(ymin/TILE);j<=Math.floor(ymax/TILE);j++)for(let i=Math.floor(xmin/TILE);i<=Math.floor(xmax/TILE);i++)
  p.frame('grassGround',c.x((i+.5)*TILE),c.y((j+.5)*TILE),pitch+.75,{center:true,flip:!!(i&1),sy:(j&1)?-ISO:ISO,tint:'#54676c',role:'terrain'});
 const tile=MANIFEST.frames.night_stone_tile;
 for(let j=Math.floor(ymin/STONE);j<=Math.floor(ymax/STONE);j++)for(let i=Math.floor(xmin/STONE);i<=Math.floor(xmax/STONE);i++)for(const q of nightStonePatches(i,j)){
  if(q.uw===1&&q.vh===1)p.frame('night_stone_tile',c.x(q.x+q.w/2),c.y(q.y+q.h/2),q.h*c.ppu+.25,{center:true,sy:ISO,tint:'#b2c0c9',role:'terrain-stone'});
  else p.drawImage({sheet:tile.s,tint:'#b2c0c9'},tile.r[0]+q.u*tile.r[2],tile.r[1]+q.v*tile.r[3],q.uw*tile.r[2],q.vh*tile.r[3],c.x(q.x),c.y(q.y+q.h),q.w*c.ppu+.15,q.h*c.ppu*ISO+.15);
 }
 // A wide, irregular gravel apron overlaps both surfaces; the curb sits on the exact mathematical edge.
 for(const edge of NIGHT_ROAD_EDGES){
  const count=Math.ceil(edge.length/2.0),span=edge.length/count,dx=Math.cos(edge.angle),dy=Math.sin(edge.angle);
  for(let i=0;i<count;i++){
   const along=-edge.length/2+(i+.5)*span,x=edge.x+dx*along,y=edge.y+dy*along;
   if(!c.visible(c.x(x),c.y(y),c.ppu*2.1))continue;
   groundSprite(p,c,'night_road_edge',x+edge.nx*.34,y+edge.ny*.34,span*1.24,1.05,edge.angle,.88,'road-transition');
   groundSprite(p,c,'night_stone_curb',x,y,span+.10,.37,edge.angle,1,'road-curb');
  }
 }
 // Wagon lanes stop before the point-general medallion, rather than crossing its bronze artwork.
 for(const s of [-1,1])for(let d=11;d<56;d+=3.3){
  if(c.visible(c.x(0),c.y(s*d),c.ppu*3))groundSprite(p,c,'night_wheel_ruts',0,s*d,3.8,1.15,Math.PI/2,.31,'road-ruts');
  if(c.visible(c.x(s*d),c.y(0),c.ppu*3))groundSprite(p,c,'night_wheel_ruts',s*d,0,3.8,1.15,0,.31,'road-ruts');
 }
  for(const item of NIGHT_DEBRIS){
  const x=c.x(item.x),y=c.y(item.y);if(!c.visible(x,y,c.ppu*1.4))continue;
   groundSprite(p,c,'night_debris',item.x,item.y,.78+item.seed*.74,.52+item.seed*.38,item.angle,item.alpha,'ground-detail',item.flip);
 }
 const mx=c.x(0),my=c.y(0),mh=c.ppu*7.8;
 if(c.visible(mx,my,mh))p.frame('night_plaza_medallion',mx,my,mh,{center:true,sy:ISO,alpha:.92,role:'plaza-medallion'});
 p.endAtlasBatch();
 p.beginAtlasBatch(true);
 for(let i=0;i<NIGHT_STATIONS.length;i++){
  const q=NIGHT_STATIONS[i];if(q.key!=='night_brazier'&&q.key!=='night_lantern_post'&&q.key!=='night_gate')continue;
  const x=c.x(q.x),y=c.y(q.y),r=c.ppu*(q.key==='night_gate'?3.2:q.key==='night_brazier'?2.35:1.5);
  if(!c.visible(x,y,r))continue;
  const pulse=calm?1:.94+.06*Math.sin(run.elapsed*6.7+i*1.93);
  p.drawGlow(x,y-c.ppu*.1,r*pulse,r*.52*pulse,'#ffc16c',.30*pulse,'warm-light-pool');
 }
 p.drawGlow(c.heroX,c.heroY,c.ppu*1.9,c.ppu*.94,'#c5b8a0',.075,'hero-glow');
 p.endAtlasBatch();
}
/** Called inside the current depth-sorted scenery batch, never creating a Sprite per prop. */
export function drawNightStation(p:NativePaint,key:string,x:number,y:number,h:number,flip:boolean,t:number,calm:boolean){
 p.save();p.translate(x,y);
 if(key==='night_banner'&&!calm){p.rotate(Math.sin(t*1.6+x*.003)*.016);p.scale(1+Math.sin(t*2.3)*.018,1);}
 p.frame(key,0,0,h,{flip,role:'scenery',tint:key==='night_brazier'?undefined:'#d0d8d9'});p.restore();
}
export function drawNightAtmosphere(p:NativePaint,c:NightEnvironmentCamera,t:number,calm:boolean){
 p.beginAtlasBatch(true);
 for(let i=0;i<32;i++){
  const clock=calm?0:t,x=((i*137.61+clock*(i%3+1)*2.1)%c.W+Math.sin(clock*.43+i)*8+c.W)%c.W;
  const y=c.H-(i*83.27+clock*(6+i%5))%c.H;
  p.frame('f2_muzzleFlash',x,y,2.3+(i%3)*.8,{center:true,tint:i%4===0?'#a6d1d8':'#ffb86d',alpha:(i%4===0?.10:.24)*(calm?1:.7+.3*Math.sin(t+i)**2),role:'ambient-ember'});
 }
 p.endAtlasBatch();
 // GPU quads form soft layered edge shading. Text, HUD and controls are painted afterwards.
 p.beginAtlasBatch();
 for(let i=1;i<=8;i++){
  const x=c.W*.015*i,y=c.H*.012*i,w=c.W,h=c.H;
  for(const v of [[[0,0],[x,0],[x,h],[0,h]],[[w-x,0],[w,0],[w,h],[w-x,h]],[[x,0],[w-x,0],[w-x,y],[x,y]],[[x,h-y],[w-x,h-y],[w-x,h],[x,h]]])
   p.drawFacet(v as [number,number][],'#07141f',.023,'night-vignette');
 }
 p.endAtlasBatch();
}
