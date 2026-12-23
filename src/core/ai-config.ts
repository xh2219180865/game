import type { ActiveCardId, Battle, Camp, FactionId, MatchPool } from './types.ts';

const orders:ActiveCardId[]=['mobilize','march','supply'];
export function computerOrders(playerCount:number):ActiveCardId[]{
  return orders.slice(0,Math.ceil(playerCount/2));
}
// One action per decision. Smooth 2P→3P/4P cadence so multiplayer avoids focus-fire cliffs.
const standard={firstAt:9000,stagger:800,openingUntil:18000,openingInterval:4500,
  interval:4200,mobilizeAt:20000,attackMarchAt:22000,
  tier2At:24000,tier3At:65000,upgradeGap:12000,strongNeutralAt:36000};
const duel={...standard,firstAt:7500,openingUntil:15000,openingInterval:3400,interval:1850,
  mobilizeAt:13000,attackMarchAt:15000};
function poolPolicies(base:typeof standard,relief=1.25,challengeScale=.88){
  const intervals=(scale:number)=>({
    openingInterval:Math.round(base.openingInterval*scale),
    interval:Math.round(base.interval*scale),
  });
  return {
    relaxed:{...base,...intervals(relief),firstAt:Math.round(base.firstAt*relief/1000)*1000,stagger:Math.round(base.stagger*relief)},
    standard:base,
    challenge:{...base,...intervals(challengeScale)},
  };
}
const duelPolicies=poolPolicies(duel,1.28,.82),multiPolicies=poolPolicies(standard,1.30,.86);
// Keep the original clock for games saved before matchmaking.
const learning=[
  {...duel,firstAt:12000,openingUntil:34000,openingInterval:8500,interval:7400,
    mobilizeAt:46000,attackMarchAt:44000,tier2At:38000,tier3At:78000,strongNeutralAt:53000},
  {...duel,firstAt:10500,openingUntil:26000,openingInterval:6100,interval:5100,
    mobilizeAt:28000,attackMarchAt:30000},
  {...duel,firstAt:9800,openingInterval:5600,interval:4500},
] as const;
export function policyConfig(count:number,stage?:Battle['aiStage'],pool?:MatchPool){
  if(pool!==undefined){
    const policies=count===2?duelPolicies:multiPolicies;
    if(stage!==undefined||typeof pool!=='string'||!Object.prototype.hasOwnProperty.call(policies,pool))throw new RangeError('Invalid AI pool');
    return policies[pool];
  }
  if(stage===undefined||stage===3)return count===2?duel:standard;
  if(!Number.isInteger(stage)||stage<0||stage>2)throw new RangeError('Invalid AI stage');
  return learning[stage];
}
export function policyInterval(c:typeof standard,at:number):number{
  return at<c.openingUntil?c.openingInterval:c.interval;
}
export function aiInterval(b:Battle,at=b.gameMs):number{
  return policyInterval(policyConfig(b.factions.length,b.aiStage,b.topology?.pool),at);
}

export const BALANCE_WEIGHTS = { campShare:.4, campLead:2, troopShare:.45, troopRatio:1.5, leaderBonus:35, weakPenalty:40, finishBonus:20, challengeKeep:45, preferredAttackFloor:0 } as const;
export const CONTROL={window:10000,duration:8000,penalty:65} as const;
export const PERSONALITIES={
  E1:{neutral:15,travel:6,upgradeDelay:10000},
  E2:{production:26,upgradeFloor:45,rampartLoss:.5},
  E3:{facility:20,leader:45},
} as const;
/** Bounded by the three computer factions. A change of owner clears history. */
export function controlPenalty(c:Camp,actor:FactionId,now:number):number{
  if(!c.controlHits||!c.owner||c.owner===actor)return 0;
  const times=Object.entries(c.controlHits).filter(([id])=>id!==actor).map(([,at])=>at!);
  if(times.length<2)return 0;
  const latest=Math.max(...times);
  return latest-Math.min(...times)<=CONTROL.window&&now-latest<CONTROL.duration?CONTROL.penalty:0;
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
  const strongest=candidates.length===1?candidates[0]!.id:null;
  const leader=live.length>=3?strongest:null;
  return {live,leader,strongest};
}
export function strategicTargetBonus(b:Battle,actor:FactionId,target:Camp,situation= strategicSituation(b)):number {
  if(!target.owner)return actor!=='P'&&b.topology?.pool==='challenge'&&target.type==='fort'?BALANCE_WEIGHTS.challengeKeep:0;
  if(target.owner===actor)return 0;
  const {live,leader,strongest}=situation,w=BALANCE_WEIGHTS,owner=live.find(f=>f.id===target.owner);
  // In a first three-way contest, encourage the two rivals to fight each other
  // instead of converging on every player capture. Normal duels resume on elimination.
  if(live.length===3&&actor!=='P'&&(b.aiStage===1||b.aiStage===2)){
    const rivalry=b.aiStage===1?25:15;
    if(target.owner==='P')return leader==='P'?0:-rivalry;
    if(target.owner!==leader)return rivalry;
  }
  // Natural free-for-all rivalry in 3P/4P: encourage AIs to clash with each other instead of dogpiling P.
  if(live.length>=3&&actor!=='P'){
    const pool=b.topology?.pool;
    const ffaRivalry=pool==='relaxed'?18:pool==='standard'?12:pool==='challenge'?6:10;
    if(target.owner!=='P'&&target.owner!==leader){
      return (owner?.camps===1?-w.weakPenalty:0)+ffaRivalry;
    }
  }
  // A slight preference among feasible targets. A tie leaves scoring unchanged.
  const pressure=(b.aiStage===3||b.topology?.pool!==undefined)&&target.owner==='P'&&strongest?(strongest==='P'?8:-12):0;
  if(live.length<=2)return (owner?.camps===1?w.finishBonus:0)+pressure;
  if(target.owner===leader){
    const strength=owner!.troops;
    const marching=b.armies.filter(a=>a.faction!==leader&&b.camps.some(c=>c.id===a.targetId&&c.owner===leader));
    const otherAttackers=new Set(marching.filter(a=>a.faction!==actor).map(a=>a.faction));
    if(otherAttackers.size>=(live.length===3?1:2))return 0;
    const incoming=marching.reduce((n,a)=>n+a.remainingCount,0);
    const bonus=actor==='E3'?PERSONALITIES.E3.leader:w.leaderBonus;
    return (bonus+pressure)*Math.max(0,1-(incoming*1.4)/Math.max(1,strength));
  }
  const focusRelief=actor!=='P'&&target.owner==='P'&&b.topology?.pool==='relaxed'?-10:actor!=='P'&&target.owner==='P'&&b.topology?.pool==='standard'?-6:0;
  return (owner?.camps===1?-w.weakPenalty:0)+pressure+focusRelief;
}
