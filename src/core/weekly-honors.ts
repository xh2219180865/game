import {WEEKLY_HONORS_V1} from './config.ts';
import type {Profile} from './progress.ts';
import type {BattleResult,PassiveLevels} from './types.ts';

export interface WeekBest {rank:number;won:boolean;camps:number;troops:number;atMs:number}
export interface WeeklyHonors {
  version:1;weekId:string;champions:number;passiveLevels:PassiveLevels;best:WeekBest|null;
  requestedMerit:number;appliedMerit:number;meritBefore:number;meritAfter:number;acknowledged:boolean;
}
/** BigInt protects legacy large layer counts; the resulting award is small and bounded. */
export function weeklyMerit(champions:number,levels:PassiveLevels):number{
  const counts=[champions,levels.farming,levels.logistics,levels.fortification];
  if(counts.some(n=>!Number.isSafeInteger(n)||n<0))throw new RangeError('Invalid weekly assets');
  const amount=BigInt(champions)*BigInt(WEEKLY_HONORS_V1.meritPerWin)+
    (BigInt(levels.farming)+BigInt(levels.logistics)+BigInt(levels.fortification))*BigInt(WEEKLY_HONORS_V1.meritPerLayer);
  return Number(amount>BigInt(WEEKLY_HONORS_V1.maximumMerit)?BigInt(WEEKLY_HONORS_V1.maximumMerit):amount);
}
export function makeWeeklyHonors(p:Profile):WeeklyHonors{
  const requestedMerit=weeklyMerit(p.qualifiedArenaWins,p.passiveLevels),appliedMerit=Math.min(requestedMerit,Number.MAX_SAFE_INTEGER-p.rankPoints);
  return {version:1,weekId:p.weekId,champions:p.qualifiedArenaWins,passiveLevels:{...p.passiveLevels},best:p.weekBest?{...p.weekBest}:null,
    requestedMerit,appliedMerit,meritBefore:p.rankPoints,meritAfter:p.rankPoints+appliedMerit,acknowledged:false};
}
export function recordWeekBest(p:Profile,r:BattleResult):void{
  const own=r.stats.find(s=>s.faction==='P');if(!own)return;
  const next:WeekBest={rank:r.playerRank,won:r.independentWinner==='P',camps:own.camps,troops:own.troops,atMs:r.atMs},old=p.weekBest;
  if(!old||next.rank<old.rank||next.rank===old.rank&&(Number(next.won)>Number(old.won)||next.won===old.won&&(next.camps>old.camps||next.camps===old.camps&&next.troops>old.troops)))p.weekBest=next;
}
