import {WEEKLY_HONORS_V1,WEEKLY_HONORS_V2} from './config.ts';
import type {Profile} from './progress.ts';
import type {BattleResult,PassiveLevels} from './types.ts';

export interface WeekBest {rank:number;won:boolean;camps:number;troops:number;atMs:number}
export interface WeeklyHonors {
  version:1|2;weekId:string;champions:number;passiveLevels:PassiveLevels;best:WeekBest|null;
  requestedMerit:number;appliedMerit:number;meritBefore:number;meritAfter:number;acknowledged:boolean;
}
export const weeklyRates=(version:WeeklyHonors['version'])=>version===1?WEEKLY_HONORS_V1:WEEKLY_HONORS_V2;
/** BigInt protects legacy large layer counts; the resulting award is small and bounded. */
export function weeklyMerit(champions:number,levels:PassiveLevels,version:WeeklyHonors['version']=2):number{
  const rates=weeklyRates(version);
  const counts=[champions,levels.farming,levels.logistics,levels.fortification];
  if(counts.some(n=>!Number.isSafeInteger(n)||n<0))throw new RangeError('Invalid weekly assets');
  const amount=BigInt(champions)*BigInt(rates.meritPerWin)+
    (BigInt(levels.farming)+BigInt(levels.logistics)+BigInt(levels.fortification))*BigInt(rates.meritPerLayer);
  return Number(amount>BigInt(rates.maximumMerit)?BigInt(rates.maximumMerit):amount);
}
export function makeWeeklyHonors(p:Profile):WeeklyHonors{
  const requestedMerit=weeklyMerit(p.qualifiedArenaWins,p.passiveLevels),appliedMerit=Math.min(requestedMerit,Number.MAX_SAFE_INTEGER-p.rankPoints);
  return {version:2,weekId:p.weekId,champions:p.qualifiedArenaWins,passiveLevels:{...p.passiveLevels},best:p.weekBest?{...p.weekBest}:null,
    requestedMerit,appliedMerit,meritBefore:p.rankPoints,meritAfter:p.rankPoints+appliedMerit,acknowledged:false};
}
export function recordWeekBest(p:Profile,r:BattleResult):void{
  const own=r.stats.find(s=>s.faction==='P');if(!own)return;
  const next:WeekBest={rank:r.playerRank,won:r.independentWinner==='P',camps:own.camps,troops:own.troops,atMs:r.atMs},old=p.weekBest;
  if(!old||next.rank<old.rank||next.rank===old.rank&&(Number(next.won)>Number(old.won)||next.won===old.won&&(next.camps>old.camps||next.camps===old.camps&&next.troops>old.troops)))p.weekBest=next;
}
