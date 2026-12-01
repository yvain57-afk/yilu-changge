import {PEOPLE, TREASURES, TUNING, WEAPON_DATA, WeaponId} from './data';
import {resolvePersonSkill} from './TacticSkills';

import {NightWatchCompanion} from './NightWatchCompanion';
import type {NightAllyBattle} from './NightWatchCompanion';
import {isNightArm, nightDraft, xpForLevel, NIGHT_PAIRS, NIGHT_ARM_NAMES, NIGHT_FORMATION_NAMES} from './NightWatchProgression';
import type {NightArm, NightChoice, NightFormation, NightUpgrade} from './NightWatchProgression';
export * from './NightWatchProgression';

export const NIGHT_ARENA_HALF = 60;
export const SPAWN_SAFE_X=8.2, SPAWN_SAFE_Y=19.5;
export const NIGHT_OBSTACLES:{x:number;y:number;r:number;kind:'brazier'|'drum'|'banner'|'palisade'|'juma'|'rocks'}[]=[
  {x:-3.6,y:5.2,r:.7,kind:'brazier'},{x:3.6,y:5.2,r:.7,kind:'brazier'},
  {x:-3.6,y:-5.2,r:.7,kind:'brazier'},{x:3.6,y:-5.2,r:.7,kind:'brazier'},
  {x:-4.6,y:15.5,r:.75,kind:'brazier'},{x:4.6,y:15.5,r:.75,kind:'brazier'},
  {x:-4.6,y:-15.5,r:.75,kind:'brazier'},{x:4.6,y:-15.5,r:.75,kind:'brazier'},
  {x:-10.6,y:10.4,r:.75,kind:'drum'},{x:10.6,y:-10.2,r:.75,kind:'drum'},
  {x:-12.4,y:6.5,r:.9,kind:'palisade'},{x:12.4,y:6.5,r:.9,kind:'palisade'},
  {x:-12.4,y:-6.5,r:.9,kind:'juma'},{x:12.4,y:-6.5,r:.9,kind:'juma'},
  {x:-10.8,y:13.6,r:.55,kind:'banner'},{x:10.8,y:13.6,r:.55,kind:'banner'},
  {x:-10.8,y:-13.6,r:.55,kind:'banner'},{x:10.8,y:-13.6,r:.55,kind:'banner'},
  {x:13.2,y:-11.8,r:.7,kind:'rocks'},{x:-13.2,y:11.8,r:.7,kind:'rocks'},
];
/** Shared camp anchors keep the scene artwork and its foot-level collisions together. */
export const NIGHT_CAMP_PROPS:{x:number;y:number;key:string;h:number;flip:boolean;r:number}[]=[];
for(const s of [-1,1])for(const side of [-1,1]){
  NIGHT_CAMP_PROPS.push(
    {x:side*28,y:s*30,key:'night_tent',h:3.7,flip:side<0,r:1.45},
    {x:side*31.1,y:s*28.4,key:'night_cart',h:2.15,flip:side<0,r:.85},
    {x:side*26.2,y:s*27.5,key:'night_weapon_rack',h:1.8,flip:side<0,r:.65},
    {x:side*27.6,y:s*27,key:'night_lantern_post',h:1.9,flip:side<0,r:.36},
  );
}
export const NIGHT_DEFENCE_PROPS:{x:number;y:number;key:string;h:number;flip:boolean;r:number}[]=[];
for(const sign of [-1,1]){
  NIGHT_DEFENCE_PROPS.push({x:0,y:sign*56,key:'night_gate',h:6.4,flip:false,r:2},
    {x:sign*56,y:0,key:'night_gate',h:6.4,flip:sign<0,r:2});
  for(const side of [-1,1])NIGHT_DEFENCE_PROPS.push(
    {x:side*8,y:sign*56,key:'night_tower',h:4.9,flip:side<0,r:1.3},
    {x:sign*56,y:side*8,key:'night_tower',h:4.9,flip:sign<0,r:1.3},
    {x:side*24,y:sign*24,key:'night_tower',h:4.1,flip:side<0,r:1.2});
  for(const side of [-1,1])NIGHT_OBSTACLES.push(
    {x:side*5,y:sign*46,r:.9,kind:'juma'},{x:sign*46,y:side*5,r:.9,kind:'palisade'},
    {x:side*20,y:sign*28,r:.6,kind:'banner'});
}
export const NIGHT_COLLISION_PROPS=[...NIGHT_OBSTACLES,...NIGHT_CAMP_PROPS,...NIGHT_DEFENCE_PROPS];
export const NIGHT_VANGUARD_TIME = 90;
export const NIGHT_BOSS_TIME = 180;
export const NIGHT_RUSH_HALF_WIDTH = 1.35;
export const NIGHT_RUSH_DISTANCE = 10;
export const MAX_ENEMIES = 110;
export const FIXED_STEP = 1 / 30;
const TAU = Math.PI * 2;
const SPAWN_LIMIT = NIGHT_ARENA_HALF - 1.2;
const EPS = 1e-8;

type Kind = 'raider' | 'runner' | 'guard' | 'vanguard' | 'boss';
type Family = 'spear' | 'guandao' | 'huaji' | 'shemao';
type Tag = '' | '暴击' | '破绽' | '助战' | '爆燃';
type Point = {x:number; y:number};
export interface NightLoadoutContext {
  startWeaponId?:string; weaponLevel?:number; weaponLevels?:Record<string,number>;
  captures?:string[]; garrisonId?:string; bossTitle?:string; fallbackOfficer?:string;
  companions?:string[]; treasures?:Record<string,string|null>;
}
export interface NightEnemy extends Point {
  prevX:number; prevY:number; vx?:number; vy?:number; knockTime?:number; slowTime?:number; contactTime?:number; bornTick?:number;
  elite?:boolean; rescueId?:number; armorBreak?:number; stunTime?:number;
  id:number; kind:Kind; hp:number; maxHp:number; hit:number; windup:number; wardReadyAt?:number;
}
export interface NightOrb extends Point {
  id:number; tier:1|2|3; value:number; magnetized:boolean;
  prevX?:number; prevY?:number; bornAt?:number; magnetTime?:number;
}
export interface NightSlash extends Point {id:number; angle:number; radius:number; rank:number; life:number}
export interface NightProjectile extends Point {
  prevX:number; prevY:number; bornTick?:number; rank:number; ally:boolean;
  id:number; vx:number; vy:number; pierce:number; damage:number; fire:boolean; life:number; hitIds:number[];
}
export interface NightZone extends Point {id:number; radius:number; life:number; tickTimer:number; awakened:boolean; rank:number}
export interface NightRescue extends Point {id:number;personId:string;progress:number;guards:number[];rescued:boolean}
export interface NightLootCrate extends Point {id:number;upgrade:NightUpgrade}
interface Blade extends Point {angle:number; inner:boolean}
export type NightFxKind='force'|'shield'|'wind'|'star'|'upgrade'|'scar'|'arrowBurst';
interface FieldFx extends Point {id:number; kind:NightFxKind; radius:number; angle:number; life:number; duration:number; tickIn:number}
/** Cosmetic events have a separate pool and sequence: they never change combat IDs or RNG. */
export interface NightVisualFx extends Point {
  id:number; kind:'slashHeat'|'wardSpark'|'arrowImpact'|'fireImpact'|'commanderImpact'|'treasureThunder';
  radius:number; angle:number; power:number; life:number; duration:number;
}
interface NightEvent {id:number; kind:NightArm|'assist'|'oil'; crit:boolean}
const TIMED_ARMS=['slash','bolt','fan'] as const;
const STATS:Record<Kind,{hp:number;speed:number;damage:number;xp:number}> = {
  raider:{hp:7,speed:1.75,damage:10,xp:1},runner:{hp:6,speed:3.1,damage:10,xp:2},
  guard:{hp:23,speed:1.56,damage:15,xp:3},vanguard:{hp:600,speed:3.8,damage:22,xp:56},
  boss:{hp:900,speed:3.45,damage:22,xp:0},
};
const STARTING:Record<Family,string> = {spear:'破军枪斩＋追魂连弩',guandao:'青龙刀波＋护阵旋刃',huaji:'画戟裂斩＋八阵天火',shemao:'枪斩＋追魂连弩 · 疾发20%'};
const clamp=(v:number,a:number,b:number)=>Math.min(b,Math.max(a,v));
const bound=(v:number)=>clamp(v,-NIGHT_ARENA_HALF,NIGHT_ARENA_HALF);
const d2=(a:Point,b:Point)=>(a.x-b.x)**2+(a.y-b.y)**2;
function weapon(id:string):WeaponId {return Object.prototype.hasOwnProperty.call(WEAPON_DATA,id)?id as WeaponId:'spear';}
function familyFor(id:WeaponId):Family {
  if(id==='duanji')return 'huaji';
  if(id==='yanlinggong'||id==='jiguannu')return 'shemao';
  return WEAPON_DATA[id].family as Family;
}
function levelFor(id:WeaponId,ctx?:NightLoadoutContext){
  const n=ctx?.weaponLevels?.[id]??ctx?.weaponLevel;
  return Number.isFinite(n)?clamp(Math.floor(n!),1,TUNING.weaponMaxLevel):1;
}
export function nightWatchLoadout(id:string,ctx?:NightLoadoutContext){
  const w=weapon(id),level=levelFor(w,ctx);
  return WEAPON_DATA[w].label+' · '+STARTING[familyFor(w)]+' · Lv.'+level+' 伤害+'+(level-1)*8+'%';
}
export function nightWatchAssist(id?:string):string {
  return id && Object.prototype.hasOwnProperty.call(PEOPLE,id)?PEOPLE[id]+' · '+resolvePersonSkill(id)!.label:'';
}
function append<T>(list:T[],item:T,limit:number) {
  if(list.length===limit)list.shift();
  list.push(item);
}
function fade<T extends {life:number}>(list:T[],duration:number){
  for(let i=list.length-1;i>=0;i--)if((list[i].life-=FIXED_STEP/duration)<=EPS)list.splice(i,1);
}
function orbTier(value:number):1|2|3 {return value>=16?3:value>=3?2:1;}

/** A run owns world coordinates in metres; +x is east and +y is north. */
export class NightWatch implements NightAllyBattle {
  phase:'active'|'upgrade'|'won'|'lost'='active';
  readonly arenaHalf=NIGHT_ARENA_HALF;
  readonly player={x:0,y:0,prevX:0,prevY:0,strideDist:0,moving:0,moveX:0,moveY:0,turnBlend:1,slashAngle:0,facingX:.78,facingY:-.62,hp:100,maxHp:100,slashAnim:0};
  readonly enemies:NightEnemy[]=[];
  readonly slashes:NightSlash[]=[];
  readonly projectiles:NightProjectile[]=[];
  readonly zones:NightZone[]=[];
  readonly wardBlades:Blade[]=[];
  readonly orbs:NightOrb[]=[];
  readonly pickups:({id:number;tier:1|2|3;life:number}&Point)[]=[];
  collectedOrbs=0;
  readonly popups:({id:number;amount:number;tag:Tag;life:number}&Point)[]=[];
  readonly fallen:({id:number;kind:Kind;life:number}&Point)[]=[];
  readonly events:NightEvent[]=[];
  readonly weapons:Record<NightArm,number>={slash:1,bolt:0,fan:0,ward:0};
  readonly weaponId:WeaponId;
  readonly weaponFamily:Family;
  readonly horseId:string|null;
  readonly mounted:boolean;
  readonly companions:NightWatchCompanion[]=[];
  get companion(){return this.companions[0];}
  readonly rescuePool:string[];
  readonly rescues:NightRescue[]=[];
  readonly lootCrates:NightLootCrate[]=[];
  readonly treasureIds:string[];
  readonly garrisonId?:string;
  readonly bossTitle:string;
  readonly muniu={x:0,y:0,prevX:0,prevY:0,active:false};
  rescueBanner='';rescueBannerTime=0;buffText='';buffTime=0;
  private rescueSent=0;
  private captainAt=55;
  private treasureThunder=6;
  private treasureShield=12;
  private treasureStomp=0;
  private treasureOx=0;
  private dodgeReady=0;
  private emergencyUsed=false;
  private responseTime=0;
  private armorReady=0;
  readonly formations:Record<NightFormation,number>={force:0,vigor:0,tempo:0,magnet:0};
  readonly fx:FieldFx[]=[];
  readonly visualFx:NightVisualFx[]=[];
  cameraKickSerial=0;
  cameraKickPower=0;
  private cameraKickUntil=0;
  private visualSerial=0;
  eliteWarning?:{kind:'vanguard'|'boss';x:number;y:number;life:number};
  chest=false;
  shield=false; shieldCooldown=8.5; windTime=0; starTime=0;
  private starTimer=10;
  private windyDist=0;
  private turnCooldown=0;
  private facingSign=1;
  private pendingChest=false;
  private nextDraftAt=16;
  private manualAssist=false;
  private pendingAssistSound=false;
  private readonly pendingRewardSounds:{kind:NightEvent['kind'];crit:boolean}[]=[];
  readonly loadoutLabel:string;
  readonly assistLabel:string;
  readonly damageMultiplier:number;
  choices:NightChoice[]=[];
  elapsed=0; wave=1; level=1; xp=0; xpNext=xpForLevel(1); kills=0;
  bossAction:'chase'|'warn'|'rush'|'recover'='chase';
  rushX=0; rushY=0;
  private state:number;
  private serial=1;
  private ticks=0;
  private carry=0;
  private spawnIn=1.1;
  private vanguardSent=false;
  private invulnerable=0;
  private cooldown={slash:.2,bolt:.16,fan:.4};
  private bladeAngle=0;
  private wardSoundAt=0;
  private combo=0;
  private comboAngle=0;
  private comboIn=0;
  private bossTimer=.55;
  private rushHit=false;
  private centerHit=false;
  private consecutiveRush=false;
  private rushTravel=0;
  private readonly centers:Point[]=[];
  private readonly impacts:NightEnemy[]=[];
  private readonly depths:number[]=[];

  constructor(seed=Math.floor(Math.random()*0x100000000),weaponId?:string,ctx?:NightLoadoutContext){
    this.state=seed>>>0;
    this.weaponId=weapon(weaponId??ctx?.startWeaponId??'spear');
    this.weaponFamily=familyFor(this.weaponId);
    this.weapons[this.weaponFamily==='guandao'?'ward':this.weaponFamily==='huaji'?'fan':'bolt']=1;
    this.loadoutLabel=nightWatchLoadout(this.weaponId,ctx);
    this.damageMultiplier=1+.08*(levelFor(this.weaponId,ctx)-1);
    const horse=ctx?.treasures?.ma;
    // Cocos Babel's loose array-spread transform does not consume Set iterators.
    this.treasureIds=Array.from(new Set(Object.values(ctx?.treasures??{}).filter((v):v is string=>!!v&&Object.prototype.hasOwnProperty.call(TREASURES,v))));
    this.garrisonId=ctx?.garrisonId;this.bossTitle=ctx?.bossTitle||'破城校尉';
    this.rescuePool=Array.from(new Set([...(ctx?.companions??[]),...(ctx?.captures??[]),ctx?.fallbackOfficer||'zhao','guan'].filter(id=>!!nightWatchAssist(id))));
    this.horseId=horse && TREASURES[horse]?.slot==='ma'?horse:null;
    this.mounted=!!this.horseId;
    this.assistLabel=this.rescuePool.slice(0,2).map(nightWatchAssist).join(' / ');
    if(this.hasTreasure('jiuzhouyin'))this.player.hp=this.player.maxHp=125;
    this.muniu.active=this.hasTreasure('muniu');
    // All three files approach from different off-screen edges at deployment.
    this.spawnGroup(Math.PI*.45,3,54);
    this.spawnGroup(-Math.PI*.56,3,54);
    this.spawnGroup(this.random()*TAU,2,54);
    this.placeBlades();
    if(this.hasTreasure('yuxi')){this.pendingChest=true;this.checkUpgrade();}
  }
  hasTreasure(id:string){return this.treasureIds.includes(id);}
  get powerScore(){return Object.values(this.weapons).reduce((a,b)=>a+b,0)+Object.values(this.formations).reduce((a,b)=>a+b,0)+this.companions.length*4;}
  get enemyCap(){return Math.min(MAX_ENEMIES,48+Math.floor(this.elapsed/5+Math.max(0,this.powerScore-2)*1.15));}
  refinement(id:NightUpgrade){return Math.max(0,(isNightArm(id)?this.weapons[id]:this.formations[id])-4);}
  get attackSpeed(){return (this.weaponFamily==='shemao'?1.2:1)*[1,1.16,1.32,1.5,1.5][Math.min(4,this.formations.tempo)]*(1+.06*this.refinement('tempo'))*(this.responseTime>0?1.4:1);}
  get moveSpeed(){return 4.8*(this.horseId==='chitu'?1.25:this.horseId==='jingfan'?1.15:this.mounted?1.12:1)*[1,1.08,1.16,1.24,1.24][Math.min(4,this.formations.tempo)]*(this.windTime>0?1.18:1);}
  get pickupRadius(){return 3.8+1.5*Math.min(3,this.formations.magnet)+.4*this.refinement('magnet');}
  get rangeMultiplier(){return 1+.12*Math.min(3,this.formations.magnet)+.08*this.refinement('magnet');}
  get renderAlpha(){return clamp(this.carry/FIXED_STEP,0,1);}
  get moving(){return this.player.moving;}
  get moveX(){return this.player.moveX;}
  get moveY(){return this.player.moveY;}
  get assistCharge(){return Math.max(0,...this.companions.map(c=>c.charge));}
  get assistFlash(){return Math.max(0,...this.companions.map(c=>c.bannerTime))/1.4;}
  triggerAssist(){
    if(this.phase!=='active'||!this.companion)return false;
    this.manualAssist=true;
    try{let fired=false;for(const c of this.companions)fired=c.activate(this)||fired;return fired;}
    finally{this.manualAssist=false;}
  }
  signalAssist(ultimate:boolean){
    if(ultimate)this.kickCamera(6);
    if(this.manualAssist)this.pendingAssistSound=true;
    else this.emit('assist',ultimate);
  }
  hitEnemy(e:NightEnemy,damage:number,heavy:boolean){this.hit(e,damage,heavy?'助战':'');}
  grantShield(){this.shield=true;}
  shootAlly(x:number,y:number,angle:number,damage:number){this.arrow(x,y,angle,0,damage,true);}
  private random(){this.state=(Math.imul(this.state,1664525)+1013904223)>>>0;return this.state/0x100000000;}

  step(dt:number,moveX=0,moveY=0){
    this.events.length=0;
    if(this.phase!=='active'||!Number.isFinite(dt)||dt<=0)return;
    const x=Number.isFinite(moveX)?clamp(moveX,-1,1):0,y=Number.isFinite(moveY)?clamp(moveY,-1,1):0;
    const norm=Math.max(1,Math.hypot(x,y));
    this.carry+=Math.min(.25,dt);
    while(this.carry+EPS>=FIXED_STEP && this.phase==='active'){
      this.carry-=FIXED_STEP;
      this.tick(x/norm,y/norm);
    }
    if(this.phase!=='active')this.carry=0;
  }
  choose(id:string){
    if(this.phase!=='upgrade')return false;
    const card=this.choices.find(c=>c.id===id);
    if(!card)return false;
    if(isNightArm(card.id)){
      const rank=this.weapons[card.id];
      if((rank===3 && !this.formations[NIGHT_PAIRS[card.id]]))return false;
      this.weapons[card.id]++;
      if(card.id==='ward')this.placeBlades();
    }else{
            this.formations[card.id]++;
      if(card.id==='vigor'){
        if(this.formations.vigor<=3)this.player.maxHp+=30;
        else if(this.formations.vigor>4)this.player.maxHp+=5;
        this.player.hp=Math.min(this.player.maxHp,this.player.hp+35);
        if(this.formations.vigor>=4)this.grantShield();
      }
    }
    this.effect('upgrade',this.player,3.8,.8);
    this.phase='active';this.chest=false;this.choices=[];this.burstUpgrade(card.id);return true;
  }
  /** Applying a reward executes the upgraded attack on this very input, before the next tick. */
  private burstUpgrade(id:NightUpgrade){
    const p=this.player,rank=isNightArm(id)?this.weapons[id]:this.formations[id];
    this.buffText=(isNightArm(id)?NIGHT_ARM_NAMES[id]:NIGHT_FORMATION_NAMES[id])+' · ★'+Math.min(4,rank)+(rank>4?'+'+(rank-4):'')+' 即刻发动';
    this.buffTime=2.6;this.kickCamera(4);this.effect('upgrade',p,4*this.rangeMultiplier,.85);
    if(isNightArm(id)){
      if(id==='slash')for(let i=0;i<4;i++)this.swing(i*TAU/4,rank);
      else if(id==='bolt')this.shoot(Math.atan2(p.facingY,p.facingX),rank);
      else if(id==='fan')this.castZones(rank,true);
      else{this.placeBlades();for(const e of this.enemies)if(d2(e,p)<(5*this.rangeMultiplier)**2)this.hit(e,10+rank*3,'暴击');}
      if(id!=='ward')this.cooldown[id]=.6/this.attackSpeed;
      append(this.pendingRewardSounds,{kind:id,crit:true},4);
    }else{
      this.effect(id==='force'?'force':id==='vigor'?'shield':id==='tempo'?'wind':'star',p,5,.8);
      if(id==='magnet'){this.attractAll();if(rank>=4)this.starTime=3;}
      if(id==='tempo')this.windTime=2;
      append(this.pendingRewardSounds,{kind:'oil',crit:true},4);
      for(const e of this.enemies)if(d2(e,p)<25){this.hit(e,10+rank*3,'暴击');this.push(e,1.5);}
    }
  }
  private dropCrate(at:Point){
    const offer=nightDraft(this.weapons,this.formations,true,()=>this.random());
    if(!offer.length)return;
    // A ground cache is a real world pickup; elite death does not interrupt the battle remotely.
    append(this.lootCrates,{id:this.serial++,x:at.x,y:at.y,upgrade:offer[0].id},12);
  }
  private collectCrates(){
    for(let i=this.lootCrates.length-1;i>=0;i--){
      const c=this.lootCrates[i],d=Math.sqrt(d2(c,this.player));
      if(d<4&&d>.9){c.x+=(this.player.x-c.x)/d*8*FIXED_STEP;c.y+=(this.player.y-c.y)/d*8*FIXED_STEP;}
      if(d>.95)continue;
      // Refresh the candidate if the pair became invalid while the cache was on the ground.
      const cards=nightDraft(this.weapons,this.formations,true,()=>this.random());
      const card=cards.find(v=>v.id===c.upgrade)||cards[0];
      if(card){this.phase='upgrade';this.choices=[card];this.choose(card.id);}
      this.lootCrates.splice(i,1);
    }
  }
  private rescueTick(){
    if(this.wave<4&&this.rescueSent<2&&this.elapsed>=[38,105][this.rescueSent]){
      const personId=this.rescuePool[this.rescueSent++];
      if(personId){
        let anchor:Point={x:0,y:0};let found=false;
        const start=this.random()*TAU;
        for(let i=0;i<32;i++){
          const a=start+i*TAU/32,radius=20+(i%3-1)*2;
          const x=this.player.x+Math.cos(a)*radius,y=this.player.y+Math.sin(a)*radius;
          if(Math.max(Math.abs(x),Math.abs(y))>NIGHT_ARENA_HALF-4)continue;
          if(Math.abs(x-this.player.x)<SPAWN_SAFE_X+2 && Math.abs(y-this.player.y)<SPAWN_SAFE_Y+2)continue;
          if(NIGHT_COLLISION_PROPS.some(o=>(o.x-x)**2+(o.y-y)**2<(o.r+2.3)**2))continue;
          anchor={x,y};found=true;break;
        }
        if(!found){this.rescueSent--;return;}
        const rescue:NightRescue={...anchor,id:this.serial++,personId,progress:0,guards:[],rescued:false};
        this.rescues.push(rescue);
        for(let i=0;i<4;i++){
          if(this.enemies.length>=MAX_ENEMIES)break;
          const a=i*TAU/4,e=this.add('guard',{x:anchor.x+Math.cos(a)*1.6,y:anchor.y+Math.sin(a)*1.6});
          e.rescueId=rescue.id;e.hp=e.maxHp=45+this.elapsed*.22;rescue.guards.push(e.id);
        }
        this.buffText=PEOPLE[personId]+'被围！循金色将旗前去破围';this.buffTime=3;
      }
    }
    for(const r of this.rescues){
      if(r.rescued||this.companions.length>=2)continue;
      r.progress=d2(r,this.player)<=2.6**2?r.progress+FIXED_STEP:0;
      const cleared=r.guards.length>0&&r.guards.every(id=>!this.enemies.some(e=>e.id===id&&e.hp>0));
      if(r.progress+EPS<2.2&&!cleared)continue;
      r.rescued=true;r.progress=2.2;
      const ally=new NightWatchCompanion(r.personId);ally.x=ally.prevX=r.x;ally.y=ally.prevY=r.y;ally.charge=.55;ally.bannerTime=1.4;
      this.companions.push(ally);this.rescueBanner=PEOPLE[r.personId]+' · 破围参战！';this.rescueBannerTime=2.4;
      this.effect('force',r,7,1);this.visual('commanderImpact',r,7,.8,0,4);this.kickCamera(6);
      for(const e of this.enemies)if(d2(e,r)<=49){this.hit(e,85,'助战');this.push(e,3);}
      this.emit('assist',true);
    }
  }
  private treasureTick(stride:number){
    const p=this.player;this.responseTime=Math.max(0,this.responseTime-FIXED_STEP);
    if(this.hasTreasure('qingnang'))p.hp=Math.min(p.maxHp,p.hp+1.6*FIXED_STEP);
    if(this.hasTreasure('taiping')&&(this.treasureThunder-=FIXED_STEP)<=0){
      this.treasureThunder+=6;const e=this.nearest(p,16);
      if(e){this.visual('treasureThunder',e,2.8,.7,0,4);this.effect('star',e,2.8,.7);
        for(const foe of this.enemies)if(d2(foe,e)<2.8**2){this.hit(foe,28,'暴击');foe.slowTime=2;foe.stunTime=1.2;}}
    }
    if(this.hasTreasure('huxinjing')&&(this.treasureShield-=FIXED_STEP)<=0){this.treasureShield+=12;this.grantShield();this.effect('shield',p,2,.7);}
    if(this.horseId==='chitu'&&(this.treasureStomp+=stride)>=8){
      this.treasureStomp-=8;this.effect('force',p,2.8,.45);
      for(const e of this.enemies)if(d2(e,p)<2.8**2){this.hit(e,15,'暴击');this.push(e,.8);}
    }
    if(this.muniu.active){
      const ox=this.muniu;ox.prevX=ox.x;ox.prevY=ox.y;
      const target=this.orbs.filter(o=>d2(o,p)<18**2).sort((a,b)=>d2(a,ox)-d2(b,ox))[0];
      const a=this.elapsed*.7,tx=target?.x??p.x+Math.cos(a)*4,ty=target?.y??p.y+Math.sin(a)*4;
      const dx=tx-ox.x,dy=ty-ox.y,len=Math.hypot(dx,dy),step=Math.min(len,6.8*FIXED_STEP);
      if(len>.01){ox.x+=dx/len*step;ox.y+=dy/len*step;}
      for(const orb of this.orbs)if(d2(orb,ox)<2.5**2)orb.magnetized=true;
      if((this.treasureOx-=FIXED_STEP)<=0){this.treasureOx=.6;for(const e of this.enemies)if(d2(e,ox)<1.5**2){this.hit(e,14,'助战');this.pushEnemy(e,dx/Math.max(.01,len),dy/Math.max(.01,len),.8);}}
    }
  }
  private face(x:number,y:number){
    const p=this.player;
    const sign=Math.abs(x)>.10?Math.sign(x):this.facingSign;
    if(sign!==this.facingSign && (Math.abs(x)>.5 || this.turnCooldown<=EPS)){
      this.facingSign=sign;this.turnCooldown=.20;p.turnBlend=.86;
    }
    p.facingX=this.facingSign*Math.max(.001,Math.abs(x));p.facingY=y;
  }
  private tick(x:number,y:number){
    this.ticks++;this.elapsed+=FIXED_STEP;
    this.invulnerable=Math.max(0,this.invulnerable-FIXED_STEP);
    const p=this.player;
    if(this.pendingAssistSound){this.emit('assist',true);this.pendingAssistSound=false;}
    for(const sound of this.pendingRewardSounds)this.emit(sound.kind,sound.crit);this.pendingRewardSounds.length=0;
    p.prevX=p.x;p.prevY=p.y;
    for(const e of this.enemies){e.prevX=e.x;e.prevY=e.y;}
    for(const a of this.projectiles){a.prevX=a.x;a.prevY=a.y;}
    const speed=this.moveSpeed;
    p.x=bound(p.x+x*speed*FIXED_STEP);p.y=bound(p.y+y*speed*FIXED_STEP);
    // Iteration lets the player slide around neighboring rack/lamp feet without
    // the second projection placing them back inside the first obstacle.
    for(let pass=0;pass<12;pass++){
      let corrected=false;
      for(const o of NIGHT_COLLISION_PROPS){
        let dx=p.x-o.x,dy=p.y-o.y,dist=Math.hypot(dx,dy);const minD=o.r+.38;
        if(dist>=minD-EPS)continue;
        if(dist<=EPS){
          dx=p.prevX-o.x;dy=p.prevY-o.y;dist=Math.hypot(dx,dy);
          if(dist<=EPS){dx=1;dy=0;dist=1;}
        }
        p.x=bound(o.x+dx/dist*minD);p.y=bound(o.y+dy/dist*minD);corrected=true;
      }
      if(!corrected)break;
    }
    p.moveX=(p.x-p.prevX)/(speed*FIXED_STEP);p.moveY=(p.y-p.prevY)/(speed*FIXED_STEP);
    p.moving=Math.hypot(p.moveX,p.moveY);
    const stride=Math.hypot(p.x-p.prevX,p.y-p.prevY);
    p.strideDist+=stride;this.turnCooldown=Math.max(0,this.turnCooldown-FIXED_STEP);
    p.turnBlend=Math.min(1,p.turnBlend+.14*FIXED_STEP/.09);
    if(p.moving>.05)this.face(p.moveX/p.moving,p.moveY/p.moving);
    p.slashAnim=Math.max(0,p.slashAnim-FIXED_STEP/.28);
    this.formationTick(stride);this.treasureTick(stride);this.rescueTick();this.collectCrates();
    this.buffTime=Math.max(0,this.buffTime-FIXED_STEP);this.rescueBannerTime=Math.max(0,this.rescueBannerTime-FIXED_STEP);
    for(let i=this.visualFx.length-1;i>=0;i--){
      const f=this.visualFx[i];
      if((f.life-=FIXED_STEP/f.duration)<=EPS)this.visualFx.splice(i,1);
    }
    fade(this.slashes,.34);fade(this.fallen,.5);fade(this.popups,.56);fade(this.pickups,.32);
    this.advanceWave();
    this.collectOrbs();
    this.attack();
    this.flyArrows();
    this.burnZones();
    this.rotateBlades();
    for(const ally of this.companions)ally.tick(this,FIXED_STEP,this.kills);
    this.resolveDeaths();
    if(this.phase==='won')return;
    for(const e of this.enemies){
      this.advanceEnemy(e);
      if(p.hp<=0){this.phase='lost';return;}
    }
    this.checkUpgrade();
  }

  private spawnEdge(angle:number){
    const horizontal=Math.abs(Math.cos(angle))>Math.abs(Math.sin(angle));
    const start=horizontal?(Math.cos(angle)>0?0:2):(Math.sin(angle)>0?1:3);
    for(let i=0;i<4;i++){
      const side=(start+i)%4,sign=side<2?1:-1;
      const axis=side%2===0?this.player.x:this.player.y;
      if(Math.abs(axis+sign*(side%2===0?11.5:23.2))<=SPAWN_LIMIT)return side;
    }
    // A 120m courtyard always has an inward edge available.
    return this.player.x>0?2:0;
  }
  private entry(side:number,depth:number,lateral:number):Point {
    const sign=side<2?1:-1,p=this.player;
    return side%2===0
      ?{x:p.x+sign*(SPAWN_SAFE_X+.65+depth),y:clamp(p.y+lateral,-SPAWN_LIMIT,SPAWN_LIMIT)}
      :{x:clamp(p.x+lateral,-SPAWN_LIMIT,SPAWN_LIMIT),y:p.y+sign*(SPAWN_SAFE_Y+.65+depth)};
  }
  private add(kind:Kind,p:Point){
    const hp=STATS[kind].hp*(kind==='raider'||kind==='runner'||kind==='guard'?1+(this.wave-1)*.24:kind==='boss'?1+Math.min(1,this.powerScore*.018):1);
    const enemy:NightEnemy={id:this.serial++,kind,x:p.x,y:p.y,prevX:p.x,prevY:p.y,bornTick:this.ticks,hp,maxHp:hp,hit:0,windup:0};this.enemies.push(enemy);return enemy;
  }
  private spawnGroup(angle:number,n:number,cap:number){
    const side=this.spawnEdge(angle),depth=this.random()*1.25;
    // Keep a single formation together: side-entry spears fan out; guards march in ranks.
    const cavalry=this.random()<Math.min(.45,.2+this.powerScore*.006),center=(this.random()-.5)*(side%2===0?12:6);
    for(let i=0;i<n && this.enemies.length<cap;i++){
      const row=Math.floor((i+1)/2),offset=i===0?0:(i%2===0?1:-1)*row;
      const point=this.entry(side,depth+(cavalry?row*.48:Math.floor(i/3)*.65),center+(cavalry?offset:(i%3)-1)*1.08);
      this.add(cavalry?'runner':this.wave>=2 && this.random()<Math.min(.5,.22+this.powerScore*.007)?'guard':'raider',point);
    }
  }
  private spawnElite(kind:'boss'|'vanguard'){
    const side=this.spawnEdge(this.random()*TAU);
    const p=this.entry(side,.8,(this.random()-.5)*4);
    this.add(kind,p);this.eliteWarning={kind,x:p.x,y:p.y,life:1.8};
  }
  private advanceWave(){
    if(this.eliteWarning && (this.eliteWarning.life-=FIXED_STEP)<=EPS)this.eliteWarning=undefined;
    if(this.wave===4)return;
    if(this.elapsed+EPS>=NIGHT_BOSS_TIME){
      this.wave=4;
      this.spawnElite('boss');return;
    }
    if(!this.vanguardSent && this.elapsed+EPS>=NIGHT_VANGUARD_TIME){
      this.vanguardSent=true;this.spawnElite('vanguard');
    }
    this.wave=this.elapsed>=115?3:this.elapsed>=40?2:1;
    this.spawnIn-=FIXED_STEP;
    if(this.spawnIn>EPS)return;
    this.spawnIn+=(this.wave===1?1.1:this.wave===2?.57:.46)/(1+Math.max(0,this.powerScore-8)*.018);
    // The long north/south approaches are visible on a portrait screen. Keep flanking groups in the mix.
    const gateAngle=(this.random()<.5?-1:1)*Math.PI/2+(this.random()-.5)*.9;
    const angle=this.random()<.68?gateAngle:this.random()*TAU;
    const cap=this.enemyCap-2;
    if(this.elapsed>=this.captainAt && this.enemies.length<cap){
      this.captainAt=this.elapsed+Math.max(16,35-this.powerScore*.35);
      const captain=this.add('guard',this.entry(this.spawnEdge(this.random()*TAU),1,0));captain.elite=true;captain.hp*=3;captain.maxHp=captain.hp;
    }
    this.spawnGroup(angle,2+Math.floor(this.random()*4)+Math.floor(this.powerScore/12),cap);
    if(this.wave>=2 && this.random()<.6)this.spawnGroup(angle+Math.PI,2+Math.floor(this.random()*4)+Math.floor(this.powerScore/12),cap);
  }
  private nearest(p:Point,range:number,halfWidth=Infinity){
    let best=range*range,pick:NightEnemy|undefined;
    for(const e of this.enemies){const d=d2(e,p);if(e.hp>0 && d<=best && Math.abs(e.x-p.x)<=halfWidth){pick=e;best=d;}}
    return pick;
  }
  private attack(){
    const p=this.player;
    if(this.combo && (this.comboIn-=FIXED_STEP)<=EPS){
      this.swing(this.comboAngle+(this.combo===2?-.62:.62),3);
      this.combo--;this.comboIn=.13;
    }
    for(const arm of TIMED_ARMS){
      if(!this.weapons[arm])continue;
      this.cooldown[arm]-=FIXED_STEP;
      if(this.cooldown[arm]>EPS)continue;
      const rank=this.weapons[arm],radius=this.slashRadius(rank);
      const target=this.nearest(p,arm==='slash'?radius+.3:arm==='bolt'?14:9,arm==='fan'?5.05:Infinity);
      if(!target){this.cooldown[arm]=.1;continue;}
      const angle=Math.atan2(target.y-p.y,target.x-p.x);
      if(arm==='slash'){
        p.slashAngle=angle;
        if(p.moving<=.1)this.face(Math.cos(angle),Math.sin(angle));
        this.swing(angle,rank);
        if(rank===2)this.swing(angle+Math.PI,rank);
        if(rank===3){this.combo=2;this.comboIn=.13;this.comboAngle=angle;}
        if(rank>=4)for(let i=1;i<Math.min(16,rank);i++)this.swing(angle+i*TAU/Math.min(16,rank),rank);
      }else if(arm==='bolt'){
        this.shoot(angle,rank);
      }else{
        this.castZones(rank);
      }
      this.emit(arm,rank>=4);
      if(rank>=4 && arm==='slash')this.kickCamera(4);
      this.cooldown[arm]=(arm==='slash'?.88:arm==='bolt'?.68:2.1)/(this.attackSpeed*(1+.06*this.refinement(arm)));
    }
  }
  private slashRadius(rank:number){return [0,3,3.75,4.35,4.9][Math.min(4,rank)]*this.rangeMultiplier*(1+.08*Math.max(0,rank-4));}
  private swing(angle:number,rank:number){
    const p=this.player,radius=this.slashRadius(rank),cs=Math.cos(angle),sn=Math.sin(angle);
    append(this.slashes,{id:this.serial++,x:p.x,y:p.y,angle,radius,rank,life:1},16);
    p.slashAnim=1;if(rank===3)p.slashAngle=angle;
    if(rank>=3)this.visual('slashHeat',p,radius,rank>=4?1.15:.85,angle,rank);
    if(rank>=4)this.effect('scar',p,radius,.9,angle);
    for(const e of this.enemies){
      const dx=e.x-p.x,dy=e.y-p.y,d=Math.hypot(dx,dy);
      if(e.hp<=0 || d>radius+.3 || dx*cs+dy*sn<d*.33)continue;
      this.hit(e,(6+Math.min(4,rank)*2)*(1+.12*Math.max(0,rank-4)),rank>=4?'暴击':'');
      this.push(e,rank>=3?.92:.44);
    }
  }
  private shoot(angle:number,rank:number){
    const count=Math.min(24,[0,2,3,5,7][Math.min(4,rank)]+Math.max(0,rank-4)),p=this.player;
    // One shaft always sights the target. The second rank-one shaft alternates wings.
    const wing=this.serial%2?1:-1;
    for(let i=0;i<count;i++){
      const a=angle+(rank===1?i*wing:i-(count-1)/2)*.20;
      this.arrow(p.x,p.y,a,rank,(6+Math.min(4,rank)*2)*(1+.12*Math.max(0,rank-4)),false);
    }
  }
  private arrow(x:number,y:number,angle:number,rank:number,damage:number,ally:boolean){
    append(this.projectiles,{id:this.serial++,x,y,prevX:x,prevY:y,bornTick:this.ticks,vx:Math.cos(angle)*16,vy:Math.sin(angle)*16,
      rank,ally,pierce:ally?2:2+rank+(this.hasTreasure('fengshitu')?1:0),damage,fire:!ally&&rank>=4,life:(rank>=4?2.15:1.35)*this.rangeMultiplier,hitIds:[]},96);
  }
  private flyArrows(){
    for(let i=this.projectiles.length-1;i>=0;i--){
      const arrow=this.projectiles[i],dx=arrow.vx*FIXED_STEP,dy=arrow.vy*FIXED_STEP,len=dx*dx+dy*dy;
      if(arrow.bornTick===this.ticks)continue;
      const hits=this.impacts,depth=this.depths;hits.length=depth.length=0;
      for(const e of this.enemies){
        if(e.hp<=0 || arrow.hitIds.includes(e.id))continue;
        const ex=e.x-arrow.x,ey=e.y-arrow.y;
        const t=clamp((ex*dx+ey*dy)/len,0,1),width=e.kind==='boss'?.8:.42;
        if((ex-dx*t)**2+(ey-dy*t)**2>width*width)continue;
        let j=hits.length;while(j>0 && depth[j-1]>t)j--;
        hits.splice(j,0,e);depth.splice(j,0,t);
      }
      for(const e of hits){
        this.hit(e,arrow.damage*(this.hasTreasure('fengshitu')&&arrow.hitIds.length>0?1.15:1),arrow.fire?'暴击':'');arrow.hitIds.push(e.id);
        if(arrow.fire){this.visual('arrowImpact',e,.95,.58,Math.atan2(arrow.vy,arrow.vx),4);this.kickCamera(3);}
        if(arrow.ally)this.pushEnemy(e,arrow.vx/16,arrow.vy/16,1.05);
        if(--arrow.pierce===0)break;
      }
      arrow.x+=dx;arrow.y+=dy;arrow.life-=FIXED_STEP;
      if(arrow.pierce<=0 || arrow.life<=EPS){
        if(arrow.fire){
          const radius=1.6*this.rangeMultiplier;
          this.effect('arrowBurst',arrow,radius,.35);
          this.visual('arrowImpact',arrow,radius,.70,Math.atan2(arrow.vy,arrow.vx),4);
          for(const e of this.enemies)if(e.hp>0 && d2(e,arrow)<=radius*radius)this.hit(e,11,'暴击');
        }
        this.projectiles.splice(i,1);
      }
    }
  }
  private castZones(rank:number,instant=false){
    const centers=this.centers,p=this.player;centers.length=0;
    const radius=(1.9+.3*Math.min(4,rank))*(1+.08*Math.max(0,rank-4))*(rank>=4?1.18:1)*this.rangeMultiplier;
    for(let n=0;n<Math.min(12,rank);n++){
      let best:NightEnemy|undefined,score=-Infinity;
      for(const e of this.enemies){
        const distance=d2(e,p);
        if(e.hp<=0 || Math.abs(e.x-p.x)>5.05 || distance>81 || centers.some(c=>d2(c,e)<radius**2))continue;
        let density=0;
        for(const ally of this.enemies)if(ally.hp>0 && d2(e,ally)<radius**2)density++;
        const value=density-distance*.002;
        if(value>score){best=e;score=value;}
      }
      if(!best)break;
      centers.push(best);
    }
    if(instant){
      // Acquisition demonstrates the full new pattern even when no enemy is nearby.
      const count=Math.min(12,rank);
      while(centers.length<count){
        const a=centers.length*TAU/count,d=count===1?0:Math.min(6,radius*1.1);
        centers.push({x:bound(p.x+Math.cos(a)*d),y:bound(p.y+Math.sin(a)*d)});
      }
    }
    for(const c of centers){
      const zone={id:this.serial++,x:c.x,y:c.y,radius,life:2.2,tickTimer:.45,awakened:rank>=4,rank};
      append(this.zones,zone,20);
      this.visual('fireImpact',zone,radius,3.1,0,rank);this.kickCamera(3+rank*.5);
      for(const e of this.enemies)if(e.hp>0 && d2(zone,e)<=radius**2)this.hit(e,(4+3*Math.min(4,rank))*(1+.12*Math.max(0,rank-4)),rank>=4?'暴击':'');
    }
  }
  private burnZones(){
    for(let i=this.zones.length-1;i>=0;i--){
      const zone=this.zones[i];zone.life-=FIXED_STEP;zone.tickTimer-=FIXED_STEP;
      if(zone.life<=EPS){this.zones.splice(i,1);continue;}
      if(zone.tickTimer>EPS)continue;
      zone.tickTimer+=.45;
      for(const e of this.enemies)if(e.hp>0 && d2(e,zone)<=zone.radius**2)
        this.hit(e,2+zone.rank,'');
    }
  }
  private placeBlades(){
    const rank=this.weapons.ward,count=Math.min(24,[0,2,3,4,8][Math.min(4,rank)]+Math.max(0,rank-4)*2),p=this.player,r=(2.6+Math.min(4,rank)*.35)*(1+.08*Math.max(0,rank-4))*this.rangeMultiplier;
    this.wardBlades.length=Math.min(count,this.wardBlades.length);
    for(let i=0;i<count;i++){
      const b=this.wardBlades[i]??(this.wardBlades[i]={x:0,y:0,angle:0,inner:false});
      b.inner=rank>=4 && i>=Math.ceil(count/2);
      b.angle=(b.inner?-this.bladeAngle+Math.PI/4:this.bladeAngle)+(rank>=4?(b.inner?i-Math.ceil(count/2):i)/(b.inner?Math.floor(count/2):Math.ceil(count/2)):i/count)*TAU;
      const radius=b.inner?r*.57:r;
      b.x=p.x+Math.cos(b.angle)*radius;b.y=p.y+Math.sin(b.angle)*radius;
    }
  }
  private rotateBlades(){
    const rank=this.weapons.ward;
    if(!rank)return;
    this.bladeAngle=(this.bladeAngle+FIXED_STEP*(3.85+.48*rank)*this.attackSpeed)%TAU;
    this.placeBlades();
    let struck=false;
    for(const e of this.enemies){
      if(e.hp<=0 || (e.wardReadyAt??0)>this.elapsed || d2(e,this.player)>(5.1*this.rangeMultiplier*(1+.08*this.refinement('ward')))**2)continue;
      const blade=this.wardBlades.find(b=>d2(e,b)<(e.kind==='boss'?1.35:.91)**2);
      if(!blade)continue;
      this.visual('wardSpark',{x:(blade.x+e.x)*.5,y:(blade.y+e.y)*.5},.70,.24,blade.angle,rank);
      this.hit(e,(4+Math.min(4,rank)*1.5)*(1+.12*Math.max(0,rank-4)),'');this.push(e,.52);
      if(rank>=4 && this.formations.vigor>=4 && !this.shield)this.shieldCooldown=Math.max(0,this.shieldCooldown-.35);
      e.wardReadyAt=this.elapsed+.38/this.attackSpeed;struck=true;
    }
    if(struck && this.elapsed>=this.wardSoundAt){this.emit('ward',rank>=4);this.wardSoundAt=this.elapsed+.2;}
  }
  private effect(kind:NightFxKind,p:Point,radius:number,duration:number,angle=0){
    if(this.fx.length>=28){
      // Preserve active cutting scars when cosmetic bursts saturate the pool.
      const oldest=this.fx.findIndex(f=>f.kind!=='scar');
      this.fx.splice(Math.max(0,oldest),1);
    }
    this.fx.push({id:this.serial++,kind,x:p.x,y:p.y,angle,radius,life:1,duration,tickIn:.25});
  }
  private visual(kind:NightVisualFx['kind'],p:Point,radius:number,duration:number,angle:number,power:number){
    const quota=kind==='commanderImpact'?2:kind==='arrowImpact'?6:8;
    let count=0,oldest=-1;
    for(let i=0;i<this.visualFx.length;i++)if(this.visualFx[i].kind===kind){count++;if(oldest<0)oldest=i;}
    if(count>=quota)this.visualFx.splice(oldest,1);
    append(this.visualFx,{id:++this.visualSerial,kind,x:p.x,y:p.y,radius,duration,angle,power,life:1},32);
  }
  private kickCamera(power:number){
    // A simultaneous fan of hits is one impact, never stacked screen displacement.
    if(this.elapsed<this.cameraKickUntil){this.cameraKickPower=Math.max(this.cameraKickPower,power);return;}
    this.cameraKickPower=clamp(power,3,6);this.cameraKickSerial++;this.cameraKickUntil=this.elapsed+.18;
  }
  private formationTick(stride:number){
    const p=this.player;
    this.starTime=Math.max(0,this.starTime-FIXED_STEP);
    this.windTime=Math.max(0,this.windTime-FIXED_STEP);
    if(this.formations.vigor>=4 && !this.shield && (this.shieldCooldown-=FIXED_STEP)<=EPS)this.grantShield();
    if(this.formations.magnet>=4 && (this.starTimer-=FIXED_STEP)<=EPS){
      this.starTimer+=10;this.starTime=3;this.attractAll();this.effect('star',p,16,1.1);
    }
    if(this.formations.tempo>=4 && (this.windyDist+=stride)>=12){
      this.windyDist-=12;this.windTime=2;this.effect('wind',p,3.6,.65);
      for(const e of this.enemies)if(e.hp>0 && d2(e,p)<3.6**2){this.hit(e,17,'');this.push(e,1.6);}
    }
    for(let i=this.fx.length-1;i>=0;i--){
      const field=this.fx[i];field.life-=FIXED_STEP/field.duration;
      if(field.life<=EPS){this.fx.splice(i,1);continue;}
      if(field.kind!=='scar' || (field.tickIn-=FIXED_STEP)>EPS)continue;
      field.tickIn+=.25;
      const cs=Math.cos(field.angle),sn=Math.sin(field.angle);
      for(const e of this.enemies){
        const dx=e.x-field.x,dy=e.y-field.y,t=dx*cs+dy*sn;
        if(e.hp>0 && t>=0 && t<=field.radius && Math.abs(dx*sn-dy*cs)<.65)this.hit(e,6,'');
      }
    }
  }
  get bossWarningDuration(){return .95+(this.hasTreasure('xingjunyaolue')?.25:0);}
  private takeDamage(base:number,boss=false,collision=false){
    if(this.horseId==='dilu'&&this.elapsed>=this.dodgeReady){this.dodgeReady=this.elapsed+12;this.responseTime=this.hasTreasure('yingbianbingshu')?3:0;this.effect('wind',this.player,2,.5);return;}
    base*= (boss&&this.hasTreasure('jiuzhouyin')?.8:1)*(collision&&this.hasTreasure('tiebifu')?.75:1)*(this.horseId==='jueying'?.8:1);
    if(this.hasTreasure('yingbianbingshu'))this.responseTime=3;
    if(this.shield){
      this.shield=false;this.shieldCooldown=8.5;this.effect('shield',this.player,4.8,.55);
      for(const e of this.enemies)if(e.hp>0 && d2(e,this.player)<=4.8**2)this.push(e,2.8);
    }else{
      const reduction=Math.min(.65,[0,.1,.18,.25,.25][Math.min(4,this.formations.vigor)]+this.refinement('vigor')*.02);
      this.player.hp=Math.max(0,this.player.hp-Math.ceil(base*(1-reduction)));
      if(this.player.hp<=0&&this.hasTreasure('qixing')&&!this.emergencyUsed){
        this.emergencyUsed=true;this.player.hp=this.player.maxHp*.45;this.invulnerable=2;
        this.effect('shield',this.player,6,1);this.kickCamera(6);
        for(const e of this.enemies)if(d2(e,this.player)<36)this.push(e,4);
      }
    }
  }
  private advanceEnemy(e:NightEnemy){
    if(e.bornTick===this.ticks)return;
    if((e.knockTime??0)>0){
      const h=Math.min(FIXED_STEP,e.knockTime!),decay=Math.exp(-13*h);
      e.x=bound(e.x+(e.vx??0)*(1-decay)/13);e.y=bound(e.y+(e.vy??0)*(1-decay)/13);
      e.vx=(e.vx??0)*decay;e.vy=(e.vy??0)*decay;e.knockTime=Math.max(0,e.knockTime!-h);
    }
    const p=this.player,dx=p.x-e.x,dy=p.y-e.y,d=Math.max(.001,Math.hypot(dx,dy));
    e.hit=Math.max(0,e.hit-FIXED_STEP/.19);
    if((e.stunTime??0)>0){e.stunTime=Math.max(0,e.stunTime!-FIXED_STEP);return;}
    e.armorBreak=Math.max(0,(e.armorBreak||0)-FIXED_STEP);
    if(e.rescueId){const rescue=this.rescues.find(r=>r.id===e.rescueId);if(rescue&&!rescue.rescued&&d2(this.player,rescue)>64)return;}
    if(e.kind==='boss' && this.commander(e,dx,dy,d))return;
    let speed=STATS[e.kind].speed*((e.slowTime??0)>0?.65:1);
    if(e.slowTime)e.slowTime=Math.max(0,e.slowTime-FIXED_STEP);
    for(const zone of this.zones){
      if(!zone.awakened || d2(zone,e)>(zone.radius+.65)**2)continue;
      if(e.kind!=='boss'){
        speed*=.55;e.x+=(zone.x-e.x)*1.1*FIXED_STEP;e.y+=(zone.y-e.y)*1.1*FIXED_STEP;
      }
      break;
    }
    const step=Math.min(Math.max(0,d-(e.kind==='boss'?1.2:0)),speed*FIXED_STEP);
    e.x=bound(e.x+dx/d*step);e.y=bound(e.y+dy/d*step);
    // Split converging files into visible ranks. Stagger separation over three fixed frames.
    if(e.kind!=='boss' && e.id%3===this.ticks%3)for(const other of this.enemies){
      if(e===other)continue;
      const sx=e.x-other.x,sy=e.y-other.y,dist=sx*sx+sy*sy;
      if(dist<=.00001 || dist>.56**2)continue;
      const len=Math.sqrt(dist),shift=Math.min(.075,(.56-len)*.45);
      e.x=bound(e.x+sx/len*shift);e.y=bound(e.y+sy/len*shift);
    }
    // A graze does not finish a melee attack. Staying in the same file lets the blow land.
    const contact=e.kind==='boss'?1.35:.76;
    e.contactTime=d<contact?(e.contactTime??0)+FIXED_STEP:0;
    if(e.contactTime>=(e.kind==='boss'?.23:.39) && this.invulnerable<=0){
      e.contactTime=0;
      const impact=e.kind==='vanguard'?Math.ceil(p.maxHp*.38):STATS[e.kind].damage;
      this.takeDamage(impact,e.kind==='boss',e.kind==='runner'||e.kind==='vanguard');this.invulnerable=Math.max(this.invulnerable,1);this.push(e,.72);
      if(e.kind==='boss')this.kickCamera(5);
    }
  }
  private commander(e:NightEnemy,dx:number,dy:number,d:number){
    this.bossTimer-=FIXED_STEP;
    if(this.bossAction==='chase' && this.bossTimer<=EPS && d<9.1){
      this.bossAction='warn';this.bossTimer=this.bossWarningDuration;
      const len=Math.hypot(dx,dy);
      this.rushX=len>.001?dx/len:1;this.rushY=len>.001?dy/len:0;
      this.rushHit=false;this.centerHit=false;this.rushTravel=0;
    }
    if(this.bossAction==='warn'){
      e.windup=clamp(1-this.bossTimer/this.bossWarningDuration,.01,1);
      if(this.bossTimer>EPS)return true;
      this.bossAction='rush';this.bossTimer=.55;e.windup=0;
    }
    if(this.bossAction==='rush'){
      const stride=Math.min(NIGHT_RUSH_DISTANCE-this.rushTravel,NIGHT_RUSH_DISTANCE*FIXED_STEP/.55);
      this.rushTravel+=stride;
      const nx=bound(e.x+this.rushX*stride),ny=bound(e.y+this.rushY*stride);
      const sx=nx-e.x,sy=ny-e.y,len=sx*sx+sy*sy;
      const t=len>0?clamp((dx*sx+dy*sy)/len,0,1):0;
      if(!this.rushHit && Math.hypot(dx-t*sx,dy-t*sy)<NIGHT_RUSH_HALF_WIDTH){
        this.centerHit=Math.abs(dx*this.rushY-dy*this.rushX)<.68;
        const ratio=this.centerHit?(this.consecutiveRush?.73:.38):.18;
        this.takeDamage(this.player.maxHp*ratio,true,true);
        this.rushHit=true;this.invulnerable=.75;
      }
      e.x=nx;e.y=ny;
      if(this.bossTimer<=EPS){
        if(!this.rushHit){if(this.hasTreasure('yingbianbingshu'))this.responseTime=3;if(this.horseId==='jingfan')this.player.hp=Math.min(this.player.maxHp,this.player.hp+5);}
        this.consecutiveRush=this.centerHit;this.bossAction='recover';this.bossTimer=1.35;
        this.visual('commanderImpact',e,2.5,.65,0,4);this.kickCamera(6);
      }
      return true;
    }
    if(this.bossAction==='recover'){
      if(this.bossTimer>EPS)return true;
      this.bossAction='chase';this.bossTimer=1.8;
    }
    return false;
  }
  private push(e:NightEnemy,amount:number){
    const dx=e.x-this.player.x,dy=e.y-this.player.y,d=Math.hypot(dx,dy);
    this.pushEnemy(e,d>.001?dx/d:this.player.facingX,d>.001?dy/d:this.player.facingY,amount);
  }
  pushEnemy(e:NightEnemy,dx:number,dy:number,metres:number){
    if(e.kind==='boss')return;
    const impulse=metres*(e.kind==='vanguard'?.25:1)*13/(1-Math.exp(-13*.18));
    e.vx=clamp((e.knockTime?e.vx??0:0)+dx*impulse,-46,46);
    e.vy=clamp((e.knockTime?e.vy??0:0)+dy*impulse,-46,46);e.knockTime=.18;
  }
  private emit(kind:NightEvent['kind'],crit:boolean){this.events.push({id:this.serial++,kind,crit});}
  private hit(e:NightEnemy,base:number,tag:Tag){
    const weak=e.kind==='boss' && this.bossAction==='recover';
    const attack=[1,1.18,1.36,1.55,1.55][Math.min(4,this.formations.force)]*(1+.12*this.refinement('force'))*this.damageMultiplier;
    const exposed=this.formations.force>=4 && d2(e,this.player)<=3.4**2;
    if(this.hasTreasure('pozhengu')&&tag&&this.elapsed>=this.armorReady){e.armorBreak=2;this.armorReady=this.elapsed+8;}
    const damage=base*attack*((e.armorBreak??0)>0?1.2:1)*(this.responseTime>0?1.25:1)*(weak?1.5:1)*(exposed?1.25:1)*(this.starTime>0?1.45:1);
    if(e.hp<=0 || damage<=0)return;
    e.hp=Math.max(0,e.hp-damage);e.hit=1;
    const mark=weak?'破绽':this.starTime>0||this.responseTime>0?'暴击':tag;
    if(damage>=14 || mark==='暴击'||mark==='破绽'||mark==='助战')
      append(this.popups,{id:this.serial++,x:e.x,y:e.y,amount:Math.max(1,Math.round(damage)),tag:mark,life:1},12);
  }
  private resolveDeaths(){
    let i=0,oil=false,vanguard=false;
    while(i<this.enemies.length){
      const e=this.enemies[i];
      if(e.hp>0){i++;continue;}
      this.enemies.splice(i,1);this.kills++;
      append(this.fallen,{id:e.id,x:e.x,y:e.y,kind:e.kind,life:1},16);
      if(e.kind==='boss'){this.phase='won';return;}
      this.dropOrb(e);
      vanguard ||= e.kind==='vanguard';
      if(e.kind==='vanguard'||e.elite||(this.hasTreasure('jinfanling')&&this.random()<.055))this.dropCrate(e);
      if(this.formations.force<4)continue;
      this.effect('force',e,2.4,.35);
      let earlier=false;
      for(let j=0;j<this.enemies.length;j++){
        const other=this.enemies[j];
        if(other.hp<=0 || d2(other,e)>2.4**2)continue;
        this.hit(other,6,'爆燃');oil=true;
        if(other.hp<=0 && j<i)earlier=true;
      }
      if(earlier)i=0;
    }
    if(vanguard)this.attractAll();
    if(oil)this.emit('oil',false);
  }
  private dropOrb(e:NightEnemy){
    if(this.orbs.length>=80){
      const oldest=this.orbs.shift()!,merged=this.orbs[0];
      merged.value+=oldest.value;merged.tier=orbTier(merged.value);
      merged.magnetized ||= oldest.magnetized;
    }
    const value=STATS[e.kind].xp;
    this.orbs.push({id:this.serial++,x:e.x,y:e.y,prevX:e.x,prevY:e.y,bornAt:this.elapsed,value,tier:orbTier(value),magnetized:false});
  }
  private attractAll(){for(const orb of this.orbs)orb.magnetized=true;}
  private collectOrbs(){
    const p=this.player;
    for(let i=this.orbs.length-1;i>=0;i--){
      const orb=this.orbs[i],dx=p.x-orb.x,dy=p.y-orb.y,dist=Math.hypot(dx,dy);
      orb.prevX=orb.x;orb.prevY=orb.y;
      if(dist<=this.pickupRadius)orb.magnetized=true;
      if(!orb.magnetized)continue;
      orb.magnetTime=(orb.magnetTime||0)+FIXED_STEP;
      const step=(16+Math.min(dist,14)*.7)*FIXED_STEP;
      if(dist<=step){
        this.xp+=orb.value*(this.hasTreasure('mengde')?1.25:1);this.collectedOrbs++;
        append(this.pickups,{id:orb.id,x:p.x,y:p.y,tier:orb.tier,life:1},8);
        this.orbs.splice(i,1);
      }
      else{orb.x+=dx/dist*step;orb.y+=dy/dist*step;}
    }
  }
  private checkUpgrade(){
    const chest=this.pendingChest;
    if(!chest && (this.xp<this.xpNext || this.elapsed+EPS<this.nextDraftAt))return;
    this.pendingChest=false;
    const cards=nightDraft(this.weapons,this.formations,chest,()=>this.random());
    if(!cards.length)return;
    if(!chest){this.xp-=this.xpNext;this.level++;this.xpNext=xpForLevel(this.level);}
    this.nextDraftAt=this.elapsed+11.5;
    this.chest=chest;this.choices=cards;this.phase='upgrade';
    for(const e of this.enemies)if(e.hp>0 && d2(e,this.player)<3.8**2)this.push(e,1.5);
  }
}
