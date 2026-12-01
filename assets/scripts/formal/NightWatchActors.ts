import {resolveActorPresentation} from './ActorPresentation';
import type {ActorPose} from './ActorPresentation';
import {MANIFEST} from './manifest';
import {R2_PEOPLE} from './R2Art';
import {NIGHT_HERO_HANDS} from './NightActorArt';
import {NIGHT_MOUNT_HANDS} from './NightMountArt';
import {R27_PROPS} from './R27Art';
import {resolveBattleWeaponPresentation} from './WeaponPresentation';
import type {WeaponPresentation,HeldPart} from './WeaponPresentation';

export interface NightAllyPresentation {
  frame:string;
  refH:number;
  flip:boolean;
  view:'front'|'rear';
  direction?:HeroDirection;
  /** Number of distinct authored walking poses available in this view. */
  strideFrames:number;
}

const has=(key:string)=>!!MANIFEST.frames[key];
function first(keys:string[]){
  const key=keys.find(has);
  if(!key)throw Error('night_actor_source_missing:'+keys.join('|'));
  return key;
}

/** World +y points away from the viewer. Front artwork is owned by the same named officer. */
export function resolveNightAllyPresentation(id:string,pose:ActorPose,gait:number,facingX:number,facingY:number):NightAllyPresentation {
  const direction=heroDirectionFor(facingX,facingY),index=(Math.floor(gait)%4+4)%4;
  const phase=pose==='rel'||pose==='wind'?'strike':pose==='run'?'run'+index:'ready';
  const authored='night_ally_'+id+'_'+direction+'_'+phase;
  if(has(authored))return {frame:authored,refH:MANIFEST.frames[authored].bh!,flip:facingX<0,view:direction==='rear'||direction==='diag_rear'?'rear':'front',direction,strideFrames:4};
  const front=facingY<=.15;
  if(!front){
    try{
      const back=resolveActorPresentation('ally',id,pose,gait);
      const prefix='r3_ally_'+id+'_';
      return {frame:back.frameKey,refH:back.refH,flip:facingX<0,view:'rear',
        strideFrames:has(prefix+'pass1')?4:has('g_'+id+'Run1')?2:1};
    }catch{
      // Some support officers have only a front-facing full-body source in the shipped atlas.
      return frontPresentation(id,pose,gait,facingX);
    }
  }
  return frontPresentation(id,pose,gait,facingX);
}

function frontPresentation(id:string,pose:ActorPose,gait:number,facingX:number):NightAllyPresentation {
  const walk=(Math.floor(gait)%4+4)%4<2?0:1;
  const suffix=pose==='wind'?'Wind':pose==='rel'?'Strike':pose==='run'?'Run'+walk:'Rec';
  const semantic=pose==='run'?'run':pose==='ready'?'rec':pose;
  const boss=pose==='rel'?'strike':pose==='wind'?'wind':'rec';
  // Lubu has distinct front stride & strike frames in gen_enemy_lubu / ios_owners.
  const lubu=id==='lubu'?[pose==='rel'?'g_lubuStrike':pose==='wind'?'g_lubuWind':pose==='run'?(walk?'g_lubuRun1':'g_lubuRun0'):'r3_boss_lubu_rec']:[];
  const frame=first([
    ...lubu,'g_front_'+id+suffix,'c20_front_'+id+'_'+semantic,
    'r3_boss_'+id+'_'+boss,'g_boss_'+id+'_'+boss,
    'g_front_'+id+'Run0','c20_front_'+id+'_run','g_boss_'+id+'_idle',R2_PEOPLE[id]
  ].filter(Boolean));
  const source=MANIFEST.frames[frame];
  return {frame,refH:source.bh||source.r[3]*.85,flip:facingX>0,view:'front',
    strideFrames:has('g_front_'+id+'Run1')||id==='lubu'?2:1};
}

export type HeroDirection='front'|'diag_front'|'side'|'diag_rear'|'rear';
export type NightHeroPresentation=WeaponPresentation & {direction:HeroDirection;flip:boolean};

export function heroDirectionFor(facingX:number,facingY:number):HeroDirection {
  const angle=Math.atan2(facingY,Math.abs(facingX));
  if(angle<-1.18)return 'front';
  if(angle<-0.39)return 'diag_front';
  if(angle<=0.39)return 'side';
  if(angle<=1.18)return 'diag_rear';
  return 'rear';
}

/** Reuses the equipped weapon geometry aligned smoothly across the 5-angle (8-way) hand grip line. */
export function resolveNightHeroPresentation(weaponId:string,pose:string,mountId:string|null,gait:number,facingX:number,facingY:number):NightHeroPresentation {
  const original=resolveBattleWeaponPresentation(weaponId,pose,mountId,gait);
  const direction=heroDirectionFor(facingX,facingY);
  const index=(Math.floor(gait)%4+4)%4;
  if(mountId){
    const mountDir=direction,back=direction==='rear'||direction==='diag_rear';
    const phase=pose==='rel'?'strike':pose==='run'?'run'+index:'ready';
    const bodyFrameKey='night_ride_'+mountId+'_'+mountDir+'_'+phase;
    const hands=NIGHT_MOUNT_HANDS[bodyFrameKey];
    const heldWeaponParts:HeldPart[]=[];
    const cap=(hand:'right'|'left')=>bodyFrameKey+'_'+hand+'_fingers';
    if(original.projectileVisual==='bolt'||original.projectileVisual==='arrow'){
      const key='r27_held_'+weaponId,prop=R27_PROPS[key];
      const hand=original.projectileVisual==='arrow'?'left':'right';
      heldWeaponParts.push({key,socket:hands[hand],grip:original.projectileVisual==='arrow'?(prop.bowGrip||prop.supportGrip):prop.rearGrip,
        height:original.projectileVisual==='arrow'?.34:.24,rotation:mountDir==='side'?.08:back?-.9:-.2,
        cap:cap(hand),behindBody:back});
    }else{
      const source=resolveBattleWeaponPresentation(weaponId,pose,'chitu',gait);
      for(const [i,part] of source.heldWeaponParts.entries()){
        const hand=i===0?'right':'left';
        heldWeaponParts.push({...part,socket:hands[hand],cap:cap(hand),behindBody:back,
          rotation:back?part.rotation:mountDir==='side'?part.rotation+.5:part.rotation+.35});
      }
    }
    return {...original,bodyFrameKey,refH:MANIFEST.frames[bodyFrameKey].bh||216,bodyContainsWeapon:false,heldWeaponParts,battle:undefined,battleMetadata:undefined,
      direction,flip:facingX<0};
  }

  const phase=pose==='rel'?'strike':pose==='run'?('run'+index):'ready';
  const bodyFrameKey='night_hero_'+direction+'_'+phase;
  const hands=NIGHT_HERO_HANDS[bodyFrameKey];
  const heldWeaponParts:HeldPart[]=[];
  const cap=(hand:'right'|'left')=>bodyFrameKey+'_'+hand+'_fingers';
  const handAngle=Math.atan2(hands.left[1]-hands.right[1],hands.left[0]-hands.right[0]);
  const behind=direction==='rear'||direction==='diag_rear';

  if(original.projectileVisual==='bolt'||original.projectileVisual==='arrow'){
    const key='r27_held_'+weaponId,prop=R27_PROPS[key];
    const hand=original.projectileVisual==='arrow'?'left':'right';
    heldWeaponParts.push({key,socket:hands[hand],grip:original.projectileVisual==='arrow'?(prop.bowGrip||prop.supportGrip):prop.rearGrip,
      height:original.projectileVisual==='arrow'?.32:.22,rotation:handAngle+(pose==='rel'?.22:0),
      cap:cap(hand),behindBody:behind});
  }else{
    const source=resolveBattleWeaponPresentation(weaponId,pose,'chitu',gait);
    for(const [i,part] of source.heldWeaponParts.entries()){
      const hand=i===0?'right':'left';
      const socket=hands[hand];
      const swing=pose==='rel'?(direction==='front'||direction==='rear'?.45:.32):0;
      heldWeaponParts.push({
        ...part,
        socket,
        cap:cap(hand),
        behindBody:behind,
        height:part.height*.82,
        rotation:handAngle+(direction==='front'?.72:direction==='diag_front'?.58:.48)+swing+(i===1?-.45:0),
      });
    }
  }
  return {...original,bodyFrameKey,refH:MANIFEST.frames[bodyFrameKey].bh||216,bodyContainsWeapon:false,heldWeaponParts,battle:undefined,battleMetadata:undefined,
    direction,flip:facingX<0};
}
