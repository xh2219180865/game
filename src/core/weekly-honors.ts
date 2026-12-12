import {WEEKLY_HONORS_V1,WEEKLY_HONORS_V2,RANKED_PASSIVES,weeklyPassives,emptyPassives,belowRewardCap} from './config.ts';
import type {Profile} from './progress.ts';
import type {BasePassiveId,BattleResult,PassiveLevels} from './types.ts';
import {syncCosmetics} from './cosmetics.ts';
import {scoreOf} from './campaign.ts';

export const STARTER_WINS=3;
const starterCards=Object.keys(emptyPassives()) as BasePassiveId[];

export interface WeekBest {rank:number;won:boolean;camps:number;troops:number;atMs:number}
export interface WeeklyHonors {
  starterBonus?:BasePassiveId;
  version:1|2;weekId:string;champions:number;passiveLevels:PassiveLevels;best:WeekBest|null;
  requestedMerit:number;appliedMerit:number;meritBefore:number;meritAfter:number;acknowledged:boolean;
}
/** Keep both weekly layers and permanent banner progress in sync for either award. */
export function grantBasePassive(p:Profile,id:BasePassiveId):boolean{
  if(!belowRewardCap(id,p.passiveLevels))return false;
  if(p.passiveLevels[id]>=Number.MAX_SAFE_INTEGER)throw new RangeError('记录数值超出安全范围，请恢复存档');
  syncCosmetics(p);
  const lifetime=p.cosmetics!.lifetimePassives??=emptyPassives();
  lifetime[id]=Math.min(Number.MAX_SAFE_INTEGER,lifetime[id]+1);
  p.passiveLevels[id]++;
  return true;
}
/** The receipt, weekly layers and claim flag are committed in one save. */
export function acknowledgeHonors(p:Profile,weekId:string,random:()=>number):boolean{
  const receipt=p.weeklyHonors;
  if(!receipt||receipt.weekId!==weekId||weekId>=p.weekId)return false;
  if(receipt.acknowledged)return true;
  if(receipt.champions>=STARTER_WINS&&!p.weeklyStarterBonusClaimed&&!receipt.starterBonus){
    const roll=random();
    if(!Number.isFinite(roll)||roll<0||roll>=1)throw new RangeError('Invalid random sample');
    const pool=starterCards.filter(id=>belowRewardCap(id,p.passiveLevels));
    const id=pool[Math.floor(roll*pool.length)]!;
    if(!grantBasePassive(p,id))return false;
    receipt.starterBonus=id;
    p.weeklyStarterBonusClaimed=true;
  }
  receipt.acknowledged=true;
  return true;
}
export const weeklyRates=(version:WeeklyHonors['version'])=>version===1?WEEKLY_HONORS_V1:WEEKLY_HONORS_V2;
export function totalPassiveLayers(levels:PassiveLevels):bigint{
  const counts=[levels.farming,levels.logistics,levels.fortification,...RANKED_PASSIVES.map(id=>levels[id]??0)];
  if(counts.some(n=>!Number.isSafeInteger(n)||n<0))throw new RangeError('Invalid weekly assets');
  return counts.reduce((sum,n)=>sum+BigInt(n),0n);
}
/** BigInt protects legacy large layer counts; the resulting award is small and bounded. */
export function weeklyMerit(champions:number,levels:PassiveLevels,version:WeeklyHonors['version']=2):number{
  const rates=weeklyRates(version);
  if(!Number.isSafeInteger(champions)||champions<0)throw new RangeError('Invalid weekly assets');
  const amount=BigInt(champions)*BigInt(rates.meritPerWin)+
    totalPassiveLayers(levels)*BigInt(rates.meritPerLayer);
  return Number(amount>BigInt(rates.maximumMerit)?BigInt(rates.maximumMerit):amount);
}
export function makeWeeklyHonors(p:Profile):WeeklyHonors{
  const passiveLevels=weeklyPassives(p),requestedMerit=weeklyMerit(p.qualifiedArenaWins,passiveLevels),appliedMerit=Math.min(requestedMerit,Number.MAX_SAFE_INTEGER-p.rankPoints);
  return {version:2,weekId:p.weekId,champions:p.qualifiedArenaWins,passiveLevels,best:p.weekBest?{...p.weekBest}:null,
    requestedMerit,appliedMerit,meritBefore:p.rankPoints,meritAfter:p.rankPoints+appliedMerit,acknowledged:false};
}
export function betterScore(next:WeekBest,old:WeekBest|undefined,fasterOnTie=false):boolean{
  if(!old)return true;
  if(next.rank!==old.rank)return next.rank<old.rank;
  if(next.won!==old.won)return next.won;
  if(next.camps!==old.camps)return next.camps>old.camps;
  if(next.troops!==old.troops)return next.troops>old.troops;
  return fasterOnTie&&next.atMs<old.atMs;
}
export function recordWeekBest(p:Profile,r:BattleResult):void{
  const next=scoreOf(r);
  if(next&&betterScore(next,p.weekBest))p.weekBest=next;
}
