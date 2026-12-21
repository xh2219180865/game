/** Actual outcomes only. Timings count completed trips and elapsed fire, never future effects. */
export function emptyStrategyStats(){
  return {recruits:0,marchMs:0,charge:0,supplied:0,burned:0,fireMs:0,barrage:0,blocked:0,ambush:0,delayMs:0,returned:0,guarded:0};
}
export type StrategyStats=ReturnType<typeof emptyStrategyStats>;
const statKeys=Object.keys(emptyStrategyStats()) as (keyof StrategyStats)[];
export function validStrategyStats(v:unknown):v is StrategyStats{
  if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).length!==statKeys.length)return false;
  const s=v as StrategyStats;
  return statKeys.every(k=>Number.isSafeInteger(s[k])&&s[k]>=0);
}
