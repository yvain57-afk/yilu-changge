import type {NightEnemy} from './NightWatch';

const CELL=3.2;
/** Exact radius queries shared by officers. Coordinates/aliveness, not a timer, invalidate the cache. */
export class NightEnemyIndex {
  private rows=new Map<number,Map<number,number[]>>();
  private rowPool:Map<number,number[]>[]=[];
  private bucketPool:number[][]=[];
  private refs:NightEnemy[]=[];
  private xs:number[]=[];private ys:number[]=[];private alive:boolean[]=[];
  private indices=new Map<NightEnemy,number>();
  private densities=new Map<number,number[]>();
  comparisons=0;
  sync(enemies:readonly NightEnemy[]){
    let dirty=enemies.length!==this.refs.length;
    for(let i=0;!dirty&&i<enemies.length;i++){
      const e=enemies[i];dirty=e!==this.refs[i]||e.x!==this.xs[i]||e.y!==this.ys[i]||(e.hp>0)!==this.alive[i];
    }
    if(!dirty)return this;
    this.rows.clear();this.indices.clear();
    for(const counts of this.densities.values()){counts.length=enemies.length;counts.fill(-1);}
    let rowCount=0,bucketCount=0;
    for(let i=0;i<enemies.length;i++){
      const e=enemies[i];this.refs[i]=e;this.xs[i]=e.x;this.ys[i]=e.y;this.alive[i]=e.hp>0;this.indices.set(e,i);
      if(e.hp<=0)continue;
      const gx=Math.floor(e.x/CELL),gy=Math.floor(e.y/CELL);
      let row=this.rows.get(gx);
      if(!row){row=this.rowPool[rowCount]||(this.rowPool[rowCount]=new Map());rowCount++;row.clear();this.rows.set(gx,row);}
      let bucket=row.get(gy);
      if(!bucket){bucket=this.bucketPool[bucketCount]||(this.bucketPool[bucketCount]=[]);bucketCount++;bucket.length=0;row.set(gy,bucket);}
      bucket.push(i);
    }
    this.refs.length=this.xs.length=this.ys.length=this.alive.length=enemies.length;
    return this;
  }
  density(e:NightEnemy,radius:number){
    const index=this.indices.get(e);if(index===undefined)return 0;
    let counts=this.densities.get(radius);
    if(!counts){counts=new Array(this.refs.length).fill(-1);this.densities.set(radius,counts);}
    if(counts[index]>=0)return counts[index];
    let count=0;const r2=radius*radius;
    for(let gx=Math.floor((e.x-radius)/CELL);gx<=Math.floor((e.x+radius)/CELL);gx++){
      const row=this.rows.get(gx);if(!row)continue;
      for(let gy=Math.floor((e.y-radius)/CELL);gy<=Math.floor((e.y+radius)/CELL);gy++){
        const bucket=row.get(gy);if(!bucket)continue;
        for(const i of bucket){
          this.comparisons++;
          if((e.x-this.xs[i])**2+(e.y-this.ys[i])**2<r2)count++;
        }
      }
    }
    return counts[index]=count;
  }
}
const indices=new WeakMap<object,NightEnemyIndex>();
export function nightEnemyIndex(host:{enemies:NightEnemy[]}){
  if(host.enemies.length<=16)return undefined;
  let index=indices.get(host);if(!index){index=new NightEnemyIndex();indices.set(host,index);}
  return index.sync(host.enemies);
}
