import type { ActiveCardId, Battle, Camp, FactionId } from './types.ts';

// The order is also the MD3/MD4 difficulty field. Append only.
export const AI_DIFFICULTIES=['beginner','normal','elite'] as const;
export type AiDifficulty=typeof AI_DIFFICULTIES[number];
export const AI_NAMES={beginner:'入门',normal:'普通',elite:'精锐'} as const;
export const ELITE_ORDERS:readonly ActiveCardId[]=['mobilize','march','supply','feint','ambush','rampart'];
export function validAi(version:unknown,difficulty:unknown):boolean{
  return (version===1||version===2)&&AI_DIFFICULTIES.some(d=>d===difficulty)&&(difficulty!=='elite'||version===2);
}
export interface AiPolicy { version: 1 | 2; difficulty: AiDifficulty }
// Version 1 is part of saved battle behaviour. Future tuning must use a new version.
export const AI_CONFIG = {
  beginner: { firstAt:12000, stagger:1000, openingUntil:25000, openingInterval:7000, settlingUntil:60000, settlingInterval:5000, interval:3500,
    mobilizeAt:20000, attackMarchAt:25000, tier2At:30000, tier3At:80000, upgradeGap:15000, strongNeutralAt:60000 },
  normal: { firstAt:8000, stagger:700, openingUntil:0, openingInterval:3500, settlingUntil:0, settlingInterval:3500, interval:3500,
    mobilizeAt:0, attackMarchAt:0, tier2At:0, tier3At:0, upgradeGap:0, strongNeutralAt:0 },
} as const;
// Version 2 brings the first neutral expansion forward; subsequent safety gates are unchanged.
export const AI_CONFIG_V2={normal:{...AI_CONFIG.normal,firstAt:3000},elite:{...AI_CONFIG.normal,firstAt:1500,interval:3200},beginner:{...AI_CONFIG.beginner,firstAt:5000,stagger:500}} as const;
export function policyConfig(policy:AiPolicy){return policy.version===1&&policy.difficulty!=='elite'?AI_CONFIG[policy.difficulty]:AI_CONFIG_V2[policy.difficulty];}
export const BALANCE_WEIGHTS = { campShare:.4, campLead:2, troopShare:.45, troopRatio:1.5, leaderBonus:60, weakPenalty:40, finishBonus:20, preferredAttackFloor:0 } as const;
export const CONTROL={window:10000,duration:8000,penalty:65} as const;
export const PERSONALITIES={
  E1:{neutral:15,travel:6,upgradeDelay:10000},
  E2:{production:26,upgradeFloor:45,rampartLoss:.5},
  E3:{facility:20,leader:72},
} as const;
/** Bounded by the three computer factions. A change of owner clears history. */
export function controlPenalty(c:Camp,actor:FactionId,now:number):number{
  if(!c.controlHits||!c.owner||c.owner===actor)return 0;
  const times=Object.entries(c.controlHits).filter(([id])=>id!==actor).map(([,at])=>at!);
  if(times.length<2)return 0;
  const latest=Math.max(...times);
  return latest-Math.min(...times)<=CONTROL.window&&now-latest<CONTROL.duration?CONTROL.penalty:0;
}
export function aiConfig(b:Battle){return b.ai?policyConfig(b.ai):null;}
export function aiInterval(b:Battle,at=b.gameMs):number {
  const c=aiConfig(b);return c?(at<c.openingUntil?c.openingInterval:at<c.settlingUntil?c.settlingInterval:c.interval):3500;
}
/** Public strength only; moving troops count once, regardless of destination. */
export function strategicSituation(b:Battle){
  const live=b.factions.filter(f=>!f.eliminated).map(f=>({id:f.id,camps:b.camps.filter(c=>c.owner===f.id).length,
    troops:b.camps.filter(c=>c.owner===f.id).reduce((n,c)=>n+c.garrison,0)+b.armies.filter(a=>a.faction===f.id).reduce((n,a)=>n+a.remainingCount,0)}));
  const camps=live.reduce((n,f)=>n+f.camps,0),troops=live.reduce((n,f)=>n+f.troops,0),w=BALANCE_WEIGHTS;
  const candidates=live.filter(f=>{
    const others=live.filter(o=>o.id!==f.id),secondC=Math.max(0,...others.map(o=>o.camps)),secondT=Math.max(0,...others.map(o=>o.troops));
    return f.camps>=camps*w.campShare&&f.camps>=secondC+w.campLead || f.troops>secondT&&f.troops>=troops*w.troopShare&&f.troops>=secondT*w.troopRatio;
  });
  // Conflicting land/army leaders are not an unambiguous common threat.
  const leader=live.length>=3&&candidates.length===1?candidates[0]!.id:null;
  return {live,leader};
}
export function strategicTargetBonus(b:Battle,actor:FactionId,target:Camp,situation= strategicSituation(b)):number {
  if(!b.ai||!target.owner||target.owner===actor)return 0;
  const {live,leader}=situation,w=BALANCE_WEIGHTS,owner=live.find(f=>f.id===target.owner);
  if(live.length<=2)return owner?.camps===1?w.finishBonus:0;
  if(target.owner===leader){
    const strength=owner!.troops;
    const marching=b.armies.filter(a=>a.faction!==leader&&b.camps.some(c=>c.id===a.targetId&&c.owner===leader));
    const otherAttackers=new Set(marching.filter(a=>a.faction!==actor).map(a=>a.faction));
    if(otherAttackers.size>=2)return 0;
    const incoming=marching.reduce((n,a)=>n+a.remainingCount,0);
    return (actor==='E3'?PERSONALITIES.E3.leader:w.leaderBonus)*Math.max(0,1-(incoming*1.4)/Math.max(1,strength));
  }
  return owner?.camps===1?-w.weakPenalty:0;
}
