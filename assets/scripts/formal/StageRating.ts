export interface StageRatingInput {
 won:boolean;
 troops:number;
 peakTroops?:number;
 hitTaken?:number;
 bursts?:number;
 skillsUsed?:number;
 chapterName?:string;
}

export interface StageStarCriterion {
 id:string;
 label:string;
 met:boolean;
}

export interface StageRatingResult {
 stars:0|1|2|3;
 criteria:StageStarCriterion[];
}

/**
 * Evaluates 1-3 star stage rating based on clear status, remaining troops,
 * hits taken, and active momentum/skill mastery.
 */
export function evaluateStageRating(input:StageRatingInput):StageRatingResult {
 const troops=Math.max(0,Math.floor(Number.isFinite(input.troops)?input.troops:0));
 const peak=Math.max(0,Math.floor(Number.isFinite(input.peakTroops||0)?input.peakTroops||0:0));
 const hits=Math.max(0,Math.floor(Number.isFinite(input.hitTaken||0)?input.hitTaken||0:0));
 const mastery=Math.max(0,Math.floor((input.bursts||0)+(input.skillsUsed||0)));

 const star1=!!input.won;
 const star2=star1&&(troops>=25||(peak>0&&troops/peak>=0.4));
 const star3=star2&&((troops>=45&&hits<=1)||(troops>=35&&mastery>=1&&hits<=1));
 const stars=(star3?3:star2?2:star1?1:0) as 0|1|2|3;

 return {
  stars,
  criteria:[
   {id:'clear',label:'击败关底敌将，顺利通关',met:star1},
   {id:'troops',label:'稳固军阵（余兵 ≥ 25）',met:star2},
   {id:'elite',label:'精锐大捷（受击 ≤ 1 且余兵充沛）',met:star3},
  ],
 };
}

export function totalStars(starsRecord?:Record<string,number>):number {
 if(!starsRecord||typeof starsRecord!=='object')return 0;
 let sum=0;
 for(const val of Object.values(starsRecord)){
  if(typeof val==='number'&&Number.isFinite(val)&&val>0){
   sum+=Math.min(3,Math.floor(val));
  }
 }
 return sum;
}

export function formatStars(n:number):string {
 const count=Math.max(0,Math.min(3,Math.floor(Number.isFinite(n)?n:0)));
 return '★'.repeat(count)+'☆'.repeat(3-count);
}
