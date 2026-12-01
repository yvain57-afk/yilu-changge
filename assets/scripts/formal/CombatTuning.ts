/** Fixed chapter curves. The opening leaves room to earn upgrades before the final ranks. */
export const COMBAT_TUNING = [
 [7,14,2.5,3.2,0,28,1.6,1],[8,16,2.7,3.1,0,28,1.6,1],
 [10,21,3.0,2.8,.15,34,1.6,2],[9,18,3.0,3.1,.12,32,1.55,2],
 [9,19,3.2,3.1,.12,38,1.5,2],[10,20,3.3,3.0,.14,40,1.45,2],
 [12,24,3.5,2.7,.16,46,1.4,2],[10,21,3.5,3.0,.13,44,1.35,2],
 [11,22,3.6,3.0,.14,48,1.3,2],[14,27,3.8,2.6,.18,52,1.3,2],
 [12,24,3.8,2.9,.15,50,1.3,2],[12,25,4.0,2.9,.15,52,1.3,2],
 [13,26,4.1,2.8,.16,54,1.25,2],[16,30,4.3,2.5,.18,56,1.25,3],
 [14,27,4.4,2.8,.16,56,1.25,2],[14,28,4.6,2.8,.17,56,1.25,2],
 [17,32,4.8,2.4,.20,62,1.2,3],[15,30,4.9,2.7,.18,60,1.2,3],
 [16,31,5.0,2.6,.18,64,1.15,3],[19,36,5.2,2.3,.22,64,1.15,3]
].map(([waveMin,waveMax,lightSpeed,waveInterval,archerShare,activeCap,minimumTelegraph,maxThreats])=>({waveMin,waveMax,lightSpeed,waveInterval,archerShare,activeCap,minimumTelegraph,maxThreats}));
export const combatTuningFor=(chapter:number)=>COMBAT_TUNING[Math.max(0,Math.min(19,chapter))];
