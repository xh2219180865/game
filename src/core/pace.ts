import type { Battle, BattlePace } from './types.ts';
import { DAILY_DECISIVE_REMAINING } from './daily.ts';
import { asNumber, fraction } from './fraction.ts';

export type MatchDuration = 180000 | 240000;
export const DEFAULT_MATCH_DURATION:MatchDuration=180000;
export const DECISIVE_PRODUCTION_RATE=fraction(3,2);
export const DECISIVE_PRODUCTION=asNumber(DECISIVE_PRODUCTION_RATE);
export const DECISIVE_SPEED=1.25;
/** Missing duration is a legacy receipt, always scored with the original minimum. */
export function participationMinimumMs(duration?:MatchDuration):number{
  return duration===180000?35000:60000;
}
type PaceClock=Pick<Battle,'ruleRevision'> & Partial<Pick<Battle,'pace'|'dailyAffix'|'mapId'|'deadlineMs'|'gameMs'>>;
export function validPace(value:unknown):value is BattlePace{
  if(!value||typeof value!=='object'||Array.isArray(value))return false;
  const p=value as Record<string,unknown>;
  return Object.keys(p).length===2&&p.version===1&&(p.durationMs===180000||p.durationMs===240000);
}
/** Only explicitly versioned new formal matches accelerate; old snapshots stay unchanged. */
export function decisiveStart(b:PaceClock):number|null{
  if(b.ruleRevision!=='1.8'||!b.mapId?.startsWith('A')||!b.pace||b.pace.version!==1||b.deadlineMs==null)return null;
  if(b.dailyAffix==='decisive')return b.deadlineMs*(100-DAILY_DECISIVE_REMAINING)/100;
  return b.deadlineMs-Math.max(45000,b.deadlineMs/4);
}
export function isDecisive(b:PaceClock,atMs=b.gameMs??0):boolean{
  const start=decisiveStart(b);return start!==null&&atMs>=start&&atMs<b.deadlineMs!;
}
