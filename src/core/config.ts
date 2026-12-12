import { DECISIVE_PRODUCTION_RATE, DECISIVE_SPEED, isDecisive } from './pace.ts';
import { DAILY_SPEED_PERCENT } from './daily.ts';
import { add, asNumber, floor, fraction, multiply, ONE, ZERO } from './fraction.ts';
import type { Fraction } from './fraction.ts';
import type { ActiveCardId, Battle, Camp, CampType, CardId, Faction, PassiveLevels, ActiveInventory, Tier, TroopType, PassiveCardId, RankedPassiveId } from './types.ts';

/** Version 1 applies only to explicitly opted-in new battles. Keep shipped versions stable. */
export const ENGAGEMENT_V1 = { captureCooldownMs:4000, guardReductionPercent:10 } as const;
export const NEUTRAL_REFUND_MS = 4000;
export const WEEKLY_HONORS_V1 = { meritPerWin:3, meritPerLayer:2, maximumMerit:120 } as const;
export const WEEKLY_HONORS_V2 = { meritPerWin:5, meritPerLayer:3, maximumMerit:120 } as const;
export const CURRENT_RULES = {ruleRevision:'1.8',tuningVersion:1} as const;
export const BANNER_CLAIMS = 3;
export const BASE_ACTIVE_IDS:ActiveCardId[]=['mobilize','march','supply','feint','barrage','rampart'];
export const MANEUVER_UNLOCKS = [
  {id:'ambush',merit:60,wins:1},
  {id:'recall',merit:120,completed:3},
] as const;

/** Shared by battle actions, targeting previews and the current strategy catalogue. */
export const SUPPLY_CAP = { '1.5':6, '1.6':6, '1.7':12, '1.8':10 } as const satisfies Record<Battle['ruleRevision'],number>;
export const AMBUSH = { durationMs:10000, slowPercent:45, burstPercent:25, maximum:8 } as const;
export const BARRAGE = { radius:38, percent:20, minimum:6, maximum:14, armies:3, perArmy:2 } as const;
export const RAMPART = { durationMs:6000, reduction:45, suppressed:30, maximum:55 } as const;
const recruitment=(seconds:number,perSecond:number)=>({durationMs:seconds*1000,perSecond,budget:seconds*perSecond} as const);
export const MOBILIZE = recruitment(6,3);
export const MARCH = { multiplier:1.6, speedLimit:64, chargePercent:18, maximum:7, combinedPercent:35 } as const;
export const RECALL = { multiplier:1.3, speedLimit:MARCH.speedLimit, guardMs:3000, reduction:20 } as const;

export const FEINT = { durationMs:6000, legacyMs:4000, burnPerSecond:1 } as const;
export const RANK_MERIT = {stratagem:90,bulwark:180,spoils:330} as const satisfies Record<RankedPassiveId,number>;
export const RANKED_PASSIVES = Object.keys(RANK_MERIT) as RankedPassiveId[];
export function isRankedPassive(id:string):id is RankedPassiveId{return Object.prototype.hasOwnProperty.call(RANK_MERIT,id);}
export const PASSIVE_PERCENT = { farming:10, logistics:15, fortification:34, stratagem:8, bulwark:8, spoils:16 } as const;
const LEGACY_PASSIVE_PERCENT = { farming:20, logistics:15, fortification:20 } as const;
const CAPACITY_STEPS = [0,10,14,18,22,24,26,28,30] as const;
// Keep only points on the original curve that add a slot to at least one tier.
const CAPACITY_TAIL = [9,10,11,13,18,25] as const;
export const FORTIFICATION_MAX_LAYERS = CAPACITY_STEPS.length+CAPACITY_TAIL.length-1;
export const belowRewardCap=(id:CardId,levels:PassiveLevels):boolean=>id!=='fortification'||levels.fortification<FORTIFICATION_MAX_LAYERS;
export const LEGACY_MILESTONE = { layers:3, captureTroops:2, speedLimit:52, ordinarySpeedPoints:0, thresholdReduction:3 } as const;
export const MILESTONE = { layers:3, captureTroops:1, speedLimit:56, ordinarySpeedPoints:5, thresholdReduction:6, extraCaptureMs:1000, backlash:2, shortestOrderMs:2000 } as const;
const SPOILS_REFUND_MS = [0,1000,1500,MILESTONE.shortestOrderMs] as const;
export function spoilsRefundMs(layers:number):number {
  return SPOILS_REFUND_MS[Math.min(layers,MILESTONE.layers)]??0;
}
type Tuning=Pick<Battle,'tuningVersion'>;
type Rules=Pick<Battle,'ruleRevision'|'tuningVersion'>;
const legacyRampart={...RAMPART,reduction:40,suppressed:25,maximum:50} as const;
const legacyMobilize=recruitment(6,4),mobilize17=recruitment(6,3);
const earlyMobilize={durationMs:6000,perSecond:null,budget:8} as const;
export const mobilizeRule=(b:Rules)=>b.ruleRevision==='1.8'?(b.tuningVersion===1?MOBILIZE:legacyMobilize):b.ruleRevision==='1.7'?mobilize17:earlyMobilize;
export function recruitmentRate(b:Rules,natural:Fraction):Fraction {
  const rate=mobilizeRule(b).perSecond;
  return rate===null?natural:fraction(rate);
}
export const feintDuration=(b:Rules)=>b.ruleRevision==='1.7'||b.ruleRevision==='1.8'?FEINT.durationMs:FEINT.legacyMs;
export const rampartRule=(b:Tuning)=>b.tuningVersion===1?RAMPART:legacyRampart;
export const ambushDuration=(b:Tuning)=>b.tuningVersion===1?AMBUSH.durationMs:8000;
export const barrageSplash=(b:Tuning)=>b.tuningVersion===1?BARRAGE.perArmy:3;
export const milestones=(rules:Tuning)=>rules.tuningVersion===1?MILESTONE:LEGACY_MILESTONE;
export function barrageLoss(rules:Tuning,garrison:number):number {
  const hit=rules.tuningVersion===1?Math.min(BARRAGE.maximum,Math.max(BARRAGE.minimum,Math.ceil(garrison*BARRAGE.percent/100))):6;
  return Math.min(garrison,hit);
}

export function chargeDamage(charging:number,strength:number,drum:number):number {
  return Math.min(MARCH.maximum,Math.floor(charging*MARCH.chargePercent/100),Math.floor(strength*MARCH.combinedPercent/100)-drum);
}
export const GRAIN_PERCENT = 30;

export const CAMP_CONFIG: Record<CampType, { name: string; troop: TroopType; troopName: string; rate: Fraction; speed: number }> = {
  barracks: { name: '步兵营', troop: 'infantry', troopName: '步兵', rate: fraction(6, 5), speed: 1 },
  archery: { name: '弓兵营', troop: 'archer', troopName: '弓兵', rate: fraction(4, 5), speed: 1 },
  relay: { name: '骑兵营', troop: 'cavalry', troopName: '骑兵', rate: fraction(4, 5), speed: 1.4 },
  fort: { name: '塔营', troop: 'guard', troopName: '铁卫兵', rate: fraction(2, 5), speed: 1 },
};

export const BASE_CAPACITY: Record<Tier, number> = { 1: 50, 2: 90, 3: 140 };
export const TIER_RATE: Record<Tier, Fraction> = { 1: ONE, 2: fraction(13, 10), 3: fraction(8, 5) };
export const SHOT_INTERVAL: Record<Tier, number> = { 1: 2000, 2: 1700, 3: 1500 };
export const UPGRADE: Record<1 | 2, { threshold: number; cost: number }> = { 1: { threshold: 30, cost: 10 }, 2: { threshold: 70, cost: 25 } };
export const TOWER_RANGE = 120;
export const VOLLEY_RANGE = 70;
export const VOLLEY_PREPARATION_MS = 500;
export const VOLLEY_PERCENT = 30;
export function volleyDamage(count:number,owner?:Faction):number {
  if(owner?.id!=='P'||owner.tuningVersion!==1||!owner.passives.spoils)return Math.floor(count*VOLLEY_PERCENT/100);
  const gain=passiveGain('spoils',owner.passives.spoils,owner);
  return floor(multiply(fraction(count*VOLLEY_PERCENT,100),add(ONE,gain)));
}
export const CAMP_RADIUS = 18;
export const emptyPassives = (): PassiveLevels => ({ farming: 0, logistics: 0, fortification: 0 });
// Only registered layers enter battle and weekly snapshots. Old saves keep their three keys.
export function weeklyPassives(p:{passiveLevels:PassiveLevels;extraPassiveLevels:Record<string,number>}):PassiveLevels{
  const levels={...p.passiveLevels};
  for(const id of RANKED_PASSIVES){
    const value=p.extraPassiveLevels[id];
    if(value)levels[id]=value;
  }
  return levels;
}
export const emptyInventory = (): ActiveInventory => ({ mobilize: 0, march: 0, supply: 0, feint: 0 });

export function passiveBonus(percent: number, layers: number, rules?:Tuning): Fraction {
  if (!Number.isSafeInteger(layers) || layers < 0) throw new RangeError('Invalid passive layers');
  const n = BigInt(layers),offset=rules?.tuningVersion===1?1n:4n;
  return fraction(BigInt(percent) * n, 100n * (n + offset));
}

/** Normal movement includes the milestone. A forced march keeps its saved departure speed. */
export function passiveGain(id:PassiveCardId,layers:number,rules:Tuning,ordinary=true):Fraction {
  if(layers===0)return ZERO;
  if(rules.tuningVersion!==1)return isRankedPassive(id)?ZERO:passiveBonus(LEGACY_PASSIVE_PERCENT[id],layers,rules);
  if(id==='fortification'){
    if(!Number.isSafeInteger(layers)||layers<0)throw new RangeError('Invalid passive layers');
    const step=CAPACITY_STEPS[layers];
    if(step!==undefined)return fraction(step,100);
    const point=CAPACITY_TAIL[Math.min(layers,FORTIFICATION_MAX_LAYERS)-CAPACITY_STEPS.length]!;
    const extra=BigInt(point-(CAPACITY_STEPS.length-1)),last=BigInt(CAPACITY_STEPS[CAPACITY_STEPS.length-1]!);
    return fraction(last*2n+BigInt(PASSIVE_PERCENT.fortification)*extra,100n*(extra+2n));
  }
  const base=passiveBonus(PASSIVE_PERCENT[id],layers,rules);
  return id==='logistics'&&ordinary&&layers>=MILESTONE.layers?add(base,fraction(MILESTONE.ordinarySpeedPoints,100)):base;
}

export function campCapacity(camp: Pick<Camp,'tier'>, owner?: Pick<Faction,'passives'|'tuningVersion'>): number {
  const base=BASE_CAPACITY[camp.tier];
  if(!owner||owner.passives.fortification===0)return base;
  return base+floor(multiply(fraction(base),passiveGain('fortification',owner.passives.fortification,owner)));
}

export function naturalRate(camp: Camp, owner: Faction | undefined, atMs: number): Fraction {
  if (!camp.owner || !owner || owner.eliminated || camp.feintUntil > atMs) return fraction(0);
  return multiply(multiply(CAMP_CONFIG[camp.type].rate, TIER_RATE[camp.tier]), add(ONE, passiveGain('farming',owner.passives.farming,owner)));
}

export function troopSpeed(camp: Camp, owner: Faction, march = false): number {
  return Math.min(160, 80 * CAMP_CONFIG[camp.type].speed * (1 + asNumber(passiveBonus(LEGACY_PASSIVE_PERCENT.logistics, owner.passives.logistics))) * (march ? 1.4 : 1));
}

/** Shared by simulation and upgrade controls; never changes a legacy snapshot. */
export function passiveMilestone(b:Pick<Battle,'passiveMilestoneVersion'|'tuningVersion'>,owner:Faction|undefined,id:PassiveCardId):boolean {
  return b.passiveMilestoneVersion===1&&owner?.id==='P'&&(!isRankedPassive(id)||b.tuningVersion===1)&&(owner.passives[id]??0)>=milestones(b).layers;
}
export function fortifiedUpgrade(b:Tuning,tier:1|2) {
  const rule=UPGRADE[tier];
  return {threshold:rule.threshold-milestones(b).thresholdReduction,cost:rule.cost};
}
export function upgradeRule(b:Pick<Battle,'passiveMilestoneVersion'|'tuningVersion'>,camp:Pick<Camp,'tier'>,owner?:Faction):{threshold:number;cost:number} {
  const tier=camp.tier as 1|2;
  return passiveMilestone(b,owner,'fortification')?fortifiedUpgrade(b,tier):UPGRADE[tier];
}

export function movementSpeed(b: Pick<Battle,'ruleRevision'> & Partial<Pick<Battle,'pace'|'dailyAffix'|'mapId'|'deadlineMs'|'gameMs'|'passiveMilestoneVersion'|'tuningVersion'>>, camp: Camp, owner: Faction, march = false): number {
  if (b.ruleRevision==='1.5') return troopSpeed(camp,owner,march);
  const unlocked=passiveMilestone(b,owner,'logistics');
  const limit=b.ruleRevision==='1.8'&&march?MARCH.speedLimit:unlocked?milestones(b).speedLimit:48;
  const gain=passiveGain('logistics',owner.passives.logistics,b,unlocked&&!march);
  const multiplier=march?((b.ruleRevision==='1.7'||b.ruleRevision==='1.8')?MARCH.multiplier:1.4):1;
  const base=24*(b.dailyAffix==='swift'?1+DAILY_SPEED_PERCENT/100:1);
  return Math.min(limit,base*CAMP_CONFIG[camp.type].speed*(1+asNumber(gain))*multiplier*(isDecisive(b)?DECISIVE_SPEED:1));
}

export function productionRate(b: Pick<Battle,'ruleRevision'|'topology'|'mapId'> & Partial<Pick<Battle,'pace'|'dailyAffix'|'deadlineMs'>>, camp: Camp, owner: Faction | undefined, atMs: number): Fraction {
  const rate=naturalRate(camp,owner,atMs);
  const multiplier=b.topology?.template==='radial'&&camp.id===`${b.mapId}-N5`?2:1;
  const grain=b.ruleRevision==='1.8'&&camp.ability==='grain'?fraction(100+GRAIN_PERCENT,100):ONE;
  return b.ruleRevision==='1.5'?rate:multiply(multiply(multiply(rate,fraction(3*multiplier,4)),grain),isDecisive(b,atMs)?DECISIVE_PRODUCTION_RATE:ONE);
}

/** Recruitment alone may exceed capacity; match capacity rounding (floor). */
export function mobilizeCapacity(capacity:number):number { return Math.floor(capacity*6/5); }
