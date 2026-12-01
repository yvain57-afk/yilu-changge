/** Cosmetic cadence only. The existing mixer still owns all voices, starts and volume budgets. */
export class NightPickupSound {
  private lastPickup=-Infinity;private lastSound=-Infinity;private streak=0;
  reset(){this.lastPickup=this.lastSound=-Infinity;this.streak=0;}
  collect(time:number,count:number,calm=false){
    if(count<=0)return;
    if(time<this.lastPickup||time-this.lastPickup>.65)this.streak=0;
    if(time<this.lastSound)this.lastSound=-Infinity;
    this.streak=Math.min(8,this.streak+count);this.lastPickup=time;
    const gap=calm?.16:Math.max(.095,.16-this.streak*.008);
    if(time-this.lastSound<gap)return;
    this.lastSound=time;
    return calm?1:1+.025*this.streak;
  }
}
