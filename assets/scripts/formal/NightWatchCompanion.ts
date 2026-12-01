import {resolvePersonSkill, TacticSkillDescriptor, TacticStyle} from './TacticSkills';
import {nightEnemyIndex} from './NightEnemyIndex';
import type {NightEnemy} from './NightWatch';

type Point = {x:number; y:number};
type Effect = 'slash'|'raid'|'flame'|'thunder'|'heal'|'command';
export interface NightAllyEffect extends Point {
  kind:Effect; toX:number; toY:number; angle:number; radius:number;
  age:number; duration:number; ultimate:boolean;
}
export interface NightAllyBattle {
  player:Point & {hp:number;maxHp:number};
  enemies:NightEnemy[];
  readonly companions?:readonly NightWatchCompanion[];
  readonly moveSpeed:number;
  arenaHalf:number;
  hitEnemy(enemy:NightEnemy,damage:number,heavy:boolean):void;
  pushEnemy(enemy:NightEnemy,dx:number,dy:number,metres:number):void;
  shootAlly(x:number,y:number,angle:number,damage:number):void;
  grantShield():void;
  signalAssist(ultimate:boolean):void;
}
const ULTIMATES:Record<TacticStyle,readonly [string,string]>={
  breaker:['八方霸斩','八向刀罡横扫，震退近敌'],
  raid:['龙胆穿阵','纵横枪影贯穿敌阵'],
  thunder:['五雷轰顶','五道神雷落阵，迟滞敌军'],
  flame:['火烧连营','赤炎焚阵，持续灼烧'],
  heal:['济世护军','回复体力，凝盾齐射'],
  command:['万箭齐发','全军齐射，回复体力并凝盾'],
  volley:['万箭齐发','全军齐射，回复体力并凝盾'],
};
const TAU=2*Math.PI;
const bound=(v:number,r:number)=>Math.max(-r,Math.min(r,v));
const distance2=(a:Point,b:Point)=>(a.x-b.x)**2+(a.y-b.y)**2;
function nearest(enemies:NightEnemy[],spot:Point,range:number){
  let best:NightEnemy|undefined,dist=range*range;
  for(const e of enemies){
    const next=distance2(e,spot);
    if(e.hp>0 && next<=dist){best=e;dist=next;}
  }
  return best;
}

/** The officer travels in the same world as the general. Only the fixed-step
 * simulation changes combat positions, rage and hit records. */
export class NightWatchCompanion {
  readonly skill:TacticSkillDescriptor;
  readonly style:TacticStyle;
  get ultimateName(){return ULTIMATES[this.style][0];}
  get ultimateDetail(){return ULTIMATES[this.style][1];}
  readonly fx:NightAllyEffect[]=[];
  x=-1.7; y=-.6; prevX=this.x; prevY=this.y;
  facingX=1; facingY=0; turnBlend=1;
  moving=0; strideDist=0; slashAnim=0; charge=0; bannerTime=0;
  private vx=0; private vy=0;
  private swingIn=2.8; private chargedFor=0; private lastKills=0;
  private turnCooldown=0;
  private dash?:{elapsed:number;duration:number;fromX:number;fromY:number;toX:number;toY:number;angle:number;raid:boolean};
  private readonly crossed=new Set<number>();
  private readonly selected:NightEnemy[]=[];

  constructor(readonly id:string){
    const skill=resolvePersonSkill(id);
    if(!skill)throw new Error('未知随军武将：'+id);
    this.skill=skill;this.style=skill.style;
  }
  private effect(kind:Effect,x:number,y:number,toX:number,toY:number,angle:number,radius:number,duration:number,ultimate=false){
    if(this.fx.length>=24)this.fx.shift();
    this.fx.push({kind,x,y,toX,toY,angle,radius,duration,ultimate,age:0});
  }
  private advanceEffects(host:NightAllyBattle,dt:number){
    for(let i=this.fx.length-1;i>=0;i--){
      const f=this.fx[i],age=f.age;f.age+=dt;
      if(f.kind==='flame' && Math.floor(age/.45)<Math.floor(f.age/.45) && f.age<f.duration){
        for(const e of host.enemies)if(e.hp>0&&distance2(e,f)<=f.radius**2)host.hitEnemy(e,4,false);
      }
      if(f.age>=f.duration)this.fx.splice(i,1);
    }
  }
  private face(dx:number,dy:number){
    const len=Math.hypot(dx,dy);if(len<.04)return;
    const horizontal=dx/len;
    if(Math.abs(horizontal)>.18 && (horizontal>0)!==(this.facingX>0) && (Math.abs(horizontal)>.5 || this.turnCooldown<=0)){
      this.facingX=horizontal>0?1:-1;this.turnCooldown=.2;this.turnBlend=.86;
    }
    // The travelling vector owns the facing; blend timing must never retain the opposite sign.
    this.facingX=horizontal;
    this.facingY=dy/len;
  }
  private follow(host:NightAllyBattle,dt:number){
    const p=host.player;
    const index=nightEnemyIndex(host);
    let target:NightEnemy|undefined,score=-Infinity;
    for(const e of host.enemies){
      if(e.hp<=0||distance2(e,p)>12**2)continue;
      let density=index?.density(e,3.2)??0;
      if(!index)for(const other of host.enemies)if(other.hp>0&&distance2(e,other)<3.2**2)density++;
      const value=density-.02*distance2(e,p);if(value>score){score=value;target=e;}
    }
    const offset=(this.id.charCodeAt(0)%7)*.7;
    let sx=Math.cos(this.strideDist*.025+offset)*3.6,sy=Math.sin(this.strideDist*.025+offset)*3.6;
    if(target){
      const dx=target.x-p.x,dy=target.y-p.y,len=Math.hypot(dx,dy),r=Math.max(2.8,Math.min(6,len-.9));
      if(len>.01){
        // The rescue queue gives both officers stable flanks around a shared dense target.
        const slot=host.companions?.indexOf(this)??-1;
        const angle=slot<0?-Math.atan2(.24,.97):slot===0?-.34:.34,c=Math.cos(angle),s=Math.sin(angle);
        sx=r*(dx*c-dy*s)/len;sy=r*(dx*s+dy*c)/len;
      }
    }
    const dx=bound(p.x+sx,host.arenaHalf)-this.x,dy=bound(p.y+sy,host.arenaHalf)-this.y;
    const len=Math.hypot(dx,dy);
    if(len<.12){this.vx=this.vy=0;return;}
    const factor=Math.min(host.moveSpeed+3,len*5)/len,k=1-Math.exp(-dt*11);
    this.vx+=(dx*factor-this.vx)*k;this.vy+=(dy*factor-this.vy)*k;
    this.x=bound(this.x+this.vx*dt,host.arenaHalf);this.y=bound(this.y+this.vy*dt,host.arenaHalf);
    this.face(this.vx,this.vy);
  }
  private startDash(host:NightAllyBattle,target:NightEnemy,raid:boolean){
    const dx=target.x-this.x,dy=target.y-this.y,angle=Math.atan2(dy,dx);
    const reach=raid?5.2:Math.max(0,Math.min(5.5,Math.hypot(dx,dy)-.65));
    const toX=bound(this.x+Math.cos(angle)*reach,host.arenaHalf),toY=bound(this.y+Math.sin(angle)*reach,host.arenaHalf);
    this.dash={fromX:this.x,fromY:this.y,toX,toY,angle,raid,elapsed:0,duration:raid?.28:.22};
    this.crossed.clear();this.vx=this.vy=0;this.face(dx,dy);this.slashAnim=1;
    if(raid)this.effect('raid',this.x,this.y,toX,toY,angle,.58,.40);
  }
  private advanceDash(host:NightAllyBattle,dt:number){
    const d=this.dash!;d.elapsed=Math.min(d.duration,d.elapsed+dt);
    const t=d.elapsed/d.duration,progress=t*t*(3-2*t),fromX=this.x,fromY=this.y;
    this.x=d.fromX+(d.toX-d.fromX)*progress;this.y=d.fromY+(d.toY-d.fromY)*progress;
    if(d.raid){
      const dx=this.x-fromX,dy=this.y-fromY,den=dx*dx+dy*dy;
      for(const e of host.enemies){
        if(e.hp<=0||this.crossed.has(e.id))continue;
        const k=den>0?Math.max(0,Math.min(1,((e.x-fromX)*dx+(e.y-fromY)*dy)/den)):0;
        if((e.x-fromX-k*dx)**2+(e.y-fromY-k*dy)**2<.78**2){
          this.crossed.add(e.id);host.hitEnemy(e,19,true);host.pushEnemy(e,Math.cos(d.angle),Math.sin(d.angle),.65);
        }
      }
    }
    if(t>=1){
      if(!d.raid){
        const dx=Math.cos(d.angle),dy=Math.sin(d.angle);
        this.effect('slash',this.x,this.y,this.x+dx*2.8,this.y+dy*2.8,d.angle,2.8,.48);
        this.slashAnim=1;
        for(const e of host.enemies){
          const ex=e.x-this.x,ey=e.y-this.y,len=Math.hypot(ex,ey);
          if(e.hp>0&&len<=2.8 && ex*dx+ey*dy>=-.12*len){host.hitEnemy(e,24,true);host.pushEnemy(e,ex,ey,1.6);}
        }
      }
      this.dash=undefined;
    }
  }
  private castPillars(host:NightAllyBattle,ultimate:boolean){
    const flame=this.style==='flame',reach=ultimate?21:10,radius=ultimate?3.6:2.3;
    const count=ultimate?5:3;
    this.selected.length=0;
    const index=nightEnemyIndex(host);
    for(let i=0;i<count;i++){
      let best:NightEnemy|undefined,score=-Infinity;
      for(const e of host.enemies){
        if(e.hp<=0||distance2(e,host.player)>reach**2||this.selected.some(other=>distance2(other,e)<radius**2))continue;
        let clustered=index?.density(e,radius)??0;
        if(!index)for(const other of host.enemies)if(other.hp>0&&distance2(e,other)<radius**2)clustered++;
        const value=clustered-.002*distance2(host.player,e);
        if(score<value){best=e;score=value;}
      }
      if(!best)break;
      this.selected.push(best);
    }
    if(!this.selected.length && !ultimate)return;
    for(let i=0;i<count;i++){
      const anchor=this.selected[i]||this.selected[0]||host.player,angle=i*TAU/count;
      const offset=this.selected[i]?0:radius*.82;
      const x=bound(anchor.x+Math.cos(angle)*offset,host.arenaHalf),y=bound(anchor.y+Math.sin(angle)*offset,host.arenaHalf);
      this.effect(flame?'flame':'thunder',x,y,x,y,angle,radius,flame?1.5:.65,ultimate);
      for(const e of host.enemies)if(e.hp>0 && (e.x-x)**2+(e.y-y)**2<=radius**2){
        host.hitEnemy(e,ultimate?46:16,true);if(!flame)e.slowTime=Math.max(e.slowTime||0,1.15);
      }
    }
  }
  private support(host:NightAllyBattle,ultimate:boolean){
    const p=host.player,heal=this.style==='heal';p.hp=Math.min(p.maxHp,p.hp+(ultimate?38:10));
    if(ultimate)host.grantShield();
    const origin=ultimate?p:this,count=ultimate?16:6;
    this.effect(heal?'heal':'command',origin.x,origin.y,p.x,p.y,0,ultimate?7:3.3,ultimate?1.25:.75,ultimate);
    const foe=nearest(host.enemies,origin,16);
    const angle=foe?Math.atan2(foe.y-origin.y,foe.x-origin.x):0;
    for(let i=0;i<count;i++)host.shootAlly(origin.x,origin.y,angle+i*TAU/count,ultimate?25:10);
  }
  activate(host:NightAllyBattle){
    if(this.charge<1)return false;
    this.charge=0;this.chargedFor=0;this.bannerTime=1.4;this.slashAnim=1;
    host.signalAssist(true);
    if(this.style==='breaker'||this.style==='raid'){
      const raid=this.style==='raid',p=host.player,range=raid?17.5:16;
      for(let i=0;i<8;i++){
        const a=i*TAU/8,dx=Math.cos(a),dy=Math.sin(a);
        this.effect(raid?'raid':'slash',p.x,p.y,p.x+dx*range,p.y+dy*range,a,raid?.95:range,1.05,true);
      }
      for(const e of host.enemies){
        const dx=e.x-p.x,dy=e.y-p.y;
        if(e.hp>0&&Math.abs(dx)<=8.2&&Math.abs(dy)<=19.5){host.hitEnemy(e,raid?57:65,true);host.pushEnemy(e,dx,dy,raid?1.5:2.5);}
      }
    }else if(this.style==='flame'||this.style==='thunder')this.castPillars(host,true);
    else this.support(host,true);
    return true;
  }
  tick(host:NightAllyBattle,dt:number,kills:number){
    this.prevX=this.x;this.prevY=this.y;
    this.slashAnim=Math.max(0,this.slashAnim-dt/.34);this.bannerTime=Math.max(0,this.bannerTime-dt);
    this.turnCooldown=Math.max(0,this.turnCooldown-dt);this.turnBlend=Math.min(1,this.turnBlend+dt*.14/.09);
    this.advanceEffects(host,dt);
    const full=this.charge===1;
    this.charge=Math.min(1,this.charge+dt/14+Math.max(0,kills-this.lastKills)*.00065);this.lastKills=kills;
    if(full && (this.chargedFor+=dt)>=2.5)this.activate(host);
    this.swingIn-=dt;
    if(!this.dash&&this.swingIn<=0){
      const target=nearest(host.enemies,this,this.style==='raid'||this.style==='breaker'?5.5:10);
      if(target || this.style==='heal'||this.style==='command'){
        this.swingIn=2.8;this.slashAnim=1;if(target)this.face(target.x-this.x,target.y-this.y);host.signalAssist(false);
        if(this.style==='breaker'||this.style==='raid')this.startDash(host,target!,this.style==='raid');
        else if(this.style==='flame'||this.style==='thunder')this.castPillars(host,false);
        else this.support(host,false);
      }
    }
    if(this.dash)this.advanceDash(host,dt);else this.follow(host,dt);
    const stride=Math.hypot(this.x-this.prevX,this.y-this.prevY);this.strideDist+=stride;this.moving=stride/dt;
  }
}
