const DEAD_ZONE = 3;
const FULL_SPEED = 20;
const FOLLOW_RADIUS = 28;
const REVERSE_TRIGGER = 9;
const EDGE_MARGIN = 6;

/** Screen points, with world north pointing up. Hold to move; only the owning finger releases. */
export class NightWatchControls {
 private finger:number|null=null;
 private originX=0;private originY=0;
 private lastX=0;private lastY=0;
 private pivotX=0;private pivotY=0;private pivotSpeed=0;
 private width=0;private height=0;
 moveX=0;moveY=0;

 get stick(){
  if(this.finger===null)return undefined;
  return {x:this.originX,y:this.originY,knobX:this.originX+this.moveX*20,knobY:this.originY-this.moveY*20};
 }
 private validSize(width?:number,height?:number){
  return (width===undefined||(Number.isFinite(width)&&width>0))&&(height===undefined||(Number.isFinite(height)&&height>0));
 }
 down(id:number,x:number,y:number,width?:number,height?:number){
  if(!this.validSize(width,height)||this.finger!==null||!Number.isFinite(id)||!Number.isFinite(x)||!Number.isFinite(y))return;
  this.finger=id;this.originX=this.lastX=this.pivotX=x;this.originY=this.lastY=this.pivotY=y;
  this.width=width??0;this.height=height??0;this.moveX=this.moveY=this.pivotSpeed=0;
 }
 move(id:number,x:number,y:number,width?:number,height?:number){
  if(!this.validSize(width,height)||this.finger!==id||!Number.isFinite(x)||!Number.isFinite(y))return;
  const sx=x-this.lastX,sy=this.lastY-y,step=Math.hypot(sx,sy);
  let dx=x-this.originX,dy=this.originY-y,length=Math.hypot(dx,dy);
  if(!Number.isFinite(length)||!Number.isFinite(step))return;
  if(width!==undefined)this.width=width;if(height!==undefined)this.height=height;
  this.lastX=x;this.lastY=y;
  const previous=Math.hypot(this.moveX,this.moveY);
  let advancing=previous<=.15;
  if(previous>.15&&step>.001){
   const ux=this.moveX/previous,uy=this.moveY/previous;
   advancing=sx*ux+sy*uy>=-.35*step;
   if(!advancing){
    const bx=x-this.pivotX,by=this.pivotY-y,back=Math.hypot(bx,by),projection=bx*ux+by*uy;
    if(-projection>=REVERSE_TRIGGER&&projection<-.5*back){
     // Keep earned speed when intentionally reversing; do not restart the acceleration ramp.
     length=Math.max(back,DEAD_ZONE+this.pivotSpeed*(FULL_SPEED-DEAD_ZONE));
     dx=bx/back*length;dy=by/back*length;
     this.originX=x-dx;this.originY=y+dy;advancing=true;
    }
   }
  }
  if(length>FOLLOW_RADIUS){
   dx=dx/length*FOLLOW_RADIUS;dy=dy/length*FOLLOW_RADIUS;length=FOLLOW_RADIUS;
   this.originX=x-dx;this.originY=y+dy;
  }
  // Compress the ramp along the actual push ray, including starts within a few points of an edge.
  let full=FULL_SPEED;
  if(length>0){
   if(this.width&&dx)full=Math.min(full,Math.max(0,(dx>0?this.width-EDGE_MARGIN-this.originX:this.originX-EDGE_MARGIN)*length/Math.abs(dx)));
   if(this.height&&dy)full=Math.min(full,Math.max(0,(dy>0?this.originY-EDGE_MARGIN:this.height-EDGE_MARGIN-this.originY)*length/Math.abs(dy)));
  }
  full=Math.max(1,full);const dead=Math.min(DEAD_ZONE,full*.25);
  const speed=Math.max(0,Math.min(1,(length-dead)/(full-dead)));
  this.moveX=length?dx/length*speed:0;this.moveY=length?dy/length*speed:0;
  if(advancing){this.pivotX=x;this.pivotY=y;this.pivotSpeed=speed;}
 }
 up(id:number){if(id===this.finger)this.clear();}
 clear(){this.finger=null;this.moveX=this.moveY=this.pivotSpeed=0;}
}
