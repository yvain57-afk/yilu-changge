import test from 'node:test';
import assert from 'node:assert/strict';
import {NightWatchControls} from '../assets/scripts/formal/NightWatchControls';

const magnitude=(c:NightWatchControls)=>Math.hypot(c.moveX,c.moveY);
const close=(actual:number,expected:number,message?:string)=>assert.ok(Math.abs(actual-expected)<1e-8,message??`${actual} != ${expected}`);
function east(distance:number){
 const c=new NightWatchControls();c.down(1,200,400);c.move(1,200+distance,400);return c;
}
function snapshot(c:NightWatchControls){return{moveX:c.moveX,moveY:c.moveY,stick:c.stick};}

test('a short full-speed push reverses without retracing to the original touch point or restarting at crawling speed',()=>{
 for(const outward of [20,24,45]){
  const c=east(outward);close(c.moveX,1);
  c.move(1,200+outward-10,400);
  assert.ok(c.moveX<-.9,`outward ${outward}: reverse while still right of the original touch`);
  close(c.moveY,0);close(magnitude(c),1);
 }
});

test('slow and fast reversals retain earned speed after both short and long pushes',()=>{
 for(const outward of [20,24,200]){
  const c=east(outward);let firstReverse=0;
  for(let step=1;step<=10;step++){
   c.move(1,200+outward-step,400);
   if(c.moveX<0){firstReverse=step;assert.ok(magnitude(c)>.9,'confirmed reversal must not crawl');break;}
  }
  assert.ok(firstReverse>0&&firstReverse<=10,`slow reverse distance ${firstReverse}, outward ${outward}`);
  const fast=east(outward);fast.move(1,200+outward-20,400);
  close(fast.moveX,-1);close(fast.moveY,0);
 }
});

test('coalesced and fine touch events reach the same full-speed reversal',()=>{
 for(const outward of [24,200]){
  const coarse=east(outward),fine=east(outward);
  coarse.move(1,200+outward-20,400);
  for(let step=1;step<=20;step++)fine.move(1,200+outward-step,400);
  close(coarse.moveX,-1);close(fine.moveX,coarse.moveX);close(fine.moveY,coarse.moveY);
  coarse.move(1,200+outward,400);
  for(let step=19;step>=0;step--)fine.move(1,200+outward-step,400);
  close(coarse.moveX,1);close(fine.moveX,coarse.moveX);
 }
});

test('bounded thumb tremor does not reverse either a cardinal or diagonal push',()=>{
 for(const angle of [0,Math.PI/4,Math.PI/2,Math.PI,Math.PI*1.5]){
  const ux=Math.cos(angle),uy=Math.sin(angle),c=new NightWatchControls();
  c.down(1,200,400);c.move(1,200+24*ux,400-24*uy);
  for(let i=0;i<40;i++){
   // A 3.5-point radial tremor has a maximum 7-point peak-to-peak displacement.
   const jitter=i%2?3.5:-3.5;
   c.move(1,200+(24+jitter)*ux,400-(24+jitter)*uy);
   assert.ok(c.moveX*ux+c.moveY*uy>.9,`direction ${angle}, sample ${i}`);
   assert.ok(magnitude(c)<=1+1e-8);
  }
 }
});

test('a full circle covers every direction without slowing down or reversing its angular progression',()=>{
 for(const radius of [24,60]){
  const c=new NightWatchControls();c.down(1,200,400);let previous=0,total=0;const sectors=new Set<number>();
  for(let i=0;i<=72;i++){
   const angle=i*Math.PI/36;c.move(1,200+radius*Math.cos(angle),400-radius*Math.sin(angle));
   const actual=Math.atan2(c.moveY,c.moveX);
   sectors.add(Math.floor(((actual+Math.PI*2)%(Math.PI*2))/(Math.PI/4)));
   assert.ok(magnitude(c)>.99);
   if(i){const delta=Math.atan2(Math.sin(actual-previous),Math.cos(actual-previous));assert.ok(delta>0&&delta<Math.PI/8,`radius ${radius}: angular jump ${delta}`);total+=delta;}
   previous=actual;
  }
  assert.ok(total>Math.PI*1.5);assert.equal(sectors.size,8,'the floating origin must still permit all eight directions');
 }
});

test('four edges and four corners remain usable with only one, five or ten points of outward travel',()=>{
 const width=390,height=844;
 for(const room of [1,5,10]){
  const paths=[
   [room,420,0,420,-1,0],[width-room,420,width,420,1,0],
   [200,room,200,0,0,1],[200,height-room,200,height,0,-1],
   [room,room,0,0,-1,1],[width-room,room,width,0,1,1],
   [room,height-room,0,height,-1,-1],[width-room,height-room,width,height,1,-1],
  ];
  for(const [x,y,toX,toY,ux,uy]of paths){
   const c=new NightWatchControls();c.down(1,x,y,width,height);close(magnitude(c),0);
   c.move(1,toX,toY,width,height);close(magnitude(c),1,`room ${room}, path ${[x,y,toX,toY]}`);
   const norm=Math.hypot(ux,uy);close(c.moveX,ux/norm);close(c.moveY,uy/norm);
  }
 }
});

test('holding a screen edge keeps moving, deliberate inward reversal escapes it, and release stops immediately',()=>{
 const c=new NightWatchControls();c.down(1,385,420,390,844);c.move(1,390,420);
 const held=snapshot(c);
 for(let i=0;i<30;i++){c.move(1,390,420);assert.deepEqual(snapshot(c),held);}
 c.move(1,380,420);assert.ok(c.moveX<-.9);
 c.up(1);close(magnitude(c),0);assert.equal(c.stick,undefined);
 c.move(1,390,420);close(magnitude(c),0);assert.equal(c.stick,undefined);
});

test('following an edge can turn into a perpendicular escape without resetting or losing full speed',()=>{
 const c=new NightWatchControls();c.down(1,374,420,390,844);c.move(1,384,420);
 c.move(1,384,400);assert.ok(c.moveY>.8);close(magnitude(c),1);
 // An eight-point left turn after that arc is still mostly north, not an immediate westward reversal.
 c.move(1,376,400);assert.ok(c.moveY>.9);close(magnitude(c),1);
 c.move(1,360,400);assert.ok(c.moveX<0);assert.ok(c.moveY>0);close(magnitude(c),1);
});

test('only the owning finger can steer or release and a fresh touch never inherits velocity',()=>{
 const c=east(24),before=snapshot(c);
 c.down(2,10,10);c.move(2,300,700);c.up(2);assert.deepEqual(snapshot(c),before);
 c.up(Number.NaN);assert.deepEqual(snapshot(c),before);
 c.clear();close(magnitude(c),0);assert.equal(c.stick,undefined);
 c.move(1,400,400);assert.equal(c.stick,undefined);
 c.down(2,120,250);close(magnitude(c),0);close(c.stick!.x,120);close(c.stick!.y,250);
 c.up(1);assert.ok(c.stick);c.up(2);assert.equal(c.stick,undefined);
 const zero=new NightWatchControls();zero.down(0,10,10);zero.move(0,30,10);close(zero.moveX,1);zero.up(0);close(magnitude(zero),0);
});

test('invalid coordinates, touch IDs, dimensions and overflowing displacement cannot poison a gesture',()=>{
 const invalid=[NaN,Infinity,-Infinity];
 for(const bad of invalid){
  for(const args of [[bad,100,300],[1,bad,300],[1,100,bad]]){
   const c=new NightWatchControls();c.down(args[0],args[1],args[2]);assert.equal(c.stick,undefined);
   c.down(1,100,300);c.move(1,124,300);const before=snapshot(c);
   c.move(args[0],args[1],args[2]);assert.deepEqual(snapshot(c),before);
  }
 }
 for(const bad of [0,-1,NaN,Infinity,-Infinity]){
  for(const dimensions of [[bad,844],[390,bad]]){
   const c=new NightWatchControls();c.down(1,100,300,dimensions[0],dimensions[1]);assert.equal(c.stick,undefined);
   c.down(1,100,300,390,844);c.move(1,124,300);const before=snapshot(c);
   c.move(1,300,300,dimensions[0],dimensions[1]);assert.deepEqual(snapshot(c),before);
  }
 }
 const huge=new NightWatchControls();huge.down(1,-Number.MAX_VALUE,300);const before=snapshot(huge);
 huge.move(1,Number.MAX_VALUE,300);assert.deepEqual(snapshot(huge),before);
 const c=east(24),valid=snapshot(c);c.move(1,Number.MAX_VALUE,Number.MAX_VALUE);assert.deepEqual(snapshot(c),valid);
});

test('optional viewport dimensions support either axis and update on a real movement event',()=>{
 const horizontal=new NightWatchControls();horizontal.down(1,385,400,390);horizontal.move(1,390,400);close(horizontal.moveX,1);
 const vertical=new NightWatchControls();vertical.down(1,200,839,undefined,844);vertical.move(1,200,844);close(vertical.moveY,-1);
 const resized=new NightWatchControls();resized.down(1,385,400);resized.move(1,390,400,390,844);close(resized.moveX,1);
});
