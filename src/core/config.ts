import { DECISIVE_PRODUCTION_RATE, DECISIVE_SPEED, isDecisive } from './pace.ts';
import { roadKind } from './topology.ts';
import { DAILY_SPEED_PERCENT } from './daily.ts';
import { add, asNumber, floor, fraction, multiply, ONE, ZERO } from './fraction.ts';
import type { Fraction } from './fraction.ts';
import type { ActiveCardId, Battle, Camp, CampType, CardId, Faction, PassiveLevels, Tier, TroopType, PassiveCardId, RankedPassiveId } from './types.ts';

export const ENGAGEMENT_V1 = { captureCooldownMs:4000, guardReductionPercent:20, arrowReductionPercent:50, cavalryPercent:15 } as const;
export const NEUTRAL_REFUND_MS = 4000;
export const WEEKLY_HONORS_V2 = { meritPerWin:5, meritPerLayer:3, maximumMerit:120 } as const;
export const CURRENT_RULES = {ruleRevision:'1.8',tuningVersion:1} as const;
export const BANNER_CLAIMS = 3;
export const BASE_ACTIVE_IDS:ActiveCardId[]=['mobilize','march','supply','feint','barrage','rampart'];
export const MANEUVER_UNLOCKS = [
  {id:'ambush',merit:60,wins:1},
  {id:'recall',merit:120,completed:3},
] as const;

/** Shared by battle actions, targeting previews and the current strategy catalogue. */
export const SUPPLY_CAP = 10;
export const AMBUSH = { durationMs:10000, slowPercent:45, burstPercent:25, maximum:8 } as const;
export const BARRAGE = { radius:38, percent:20, minimum:6, maximum:14, armies:3, perArmy:2 } as const;
export const ROAD_SPEED = {plain:100,post:120,mountain:75,ford:75} as const;
export const MOVEMENT = { base:20, speedLimit:36, lessonBase:24, lessonCavalry:1.4 } as const;
export const RAMPART = { durationMs:7000, reduction:45, suppressed:30, maximum:55 } as const;
const recruitment=(seconds:number,perSecond:number)=>({durationMs:seconds*1000,perSecond,budget:seconds*perSecond} as const);
export const MOBILIZE = recruitment(6,3);
export const MARCH = { multiplier:1.6, speedLimit:48, chargePercent:18, maximum:7, combinedPercent:35 } as const;
export const RECALL = { multiplier:1.3, speedLimit:MARCH.speedLimit, guardMs:3000, reduction:20 } as const;

export const FEINT = { durationMs:7000, burnPerSecond:1 } as const;
export const RANK_MERIT = {stratagem:90,bulwark:180,spoils:330} as const satisfies Record<RankedPassiveId,number>;
export const RANKED_PASSIVES = Object.keys(RANK_MERIT) as RankedPassiveId[];
export function isRankedPassive(id:string):id is RankedPassiveId{return Object.prototype.hasOwnProperty.call(RANK_MERIT,id);}
export const PASSIVE_PERCENT = { farming:10, logistics:15, fortification:34, stratagem:8, bulwark:8, spoils:16 } as const;
const CAPACITY_STEPS = [0,10,14,18,22,24,26,28,30] as const;
// Keep only points on the original curve that add a slot to at least one tier.
const CAPACITY_TAIL = [9,10,11,13,18,25] as const;
export const FORTIFICATION_MAX_LAYERS = CAPACITY_STEPS.length+CAPACITY_TAIL.length-1;
export const belowRewardCap=(id:CardId,levels:PassiveLevels):boolean=>id!=='fortification'||levels.fortification<FORTIFICATION_MAX_LAYERS;
export const MILESTONE = { layers:3, captureTroops:1, speedLimit:42, ordinarySpeedPoints:5, thresholdReduction:6, extraCaptureMs:1000, backlash:2, shortestOrderMs:2000 } as const;
const SPOILS_REFUND_MS = [0,1000,1500,MILESTONE.shortestOrderMs] as const;
export function spoilsRefundMs(layers:number):number {
  return SPOILS_REFUND_MS[Math.min(layers,MILESTONE.layers)]??0;
}
type Tuning=Pick<Battle,'tuningVersion'>;
export const RECRUITMENT_RATE=fraction(MOBILIZE.perSecond);
export function barrageLoss(rules:Tuning,garrison:number):number {
  const hit=Math.min(BARRAGE.maximum,Math.max(BARRAGE.minimum,Math.ceil(garrison*BARRAGE.percent/100)));
  return Math.min(garrison,hit);
}

export function chargeDamage(charging:number,strength:number,drum:number):number {
  return Math.min(MARCH.maximum,Math.floor(charging*MARCH.chargePercent/100),Math.floor(strength*MARCH.combinedPercent/100)-drum);
}
export const GRAIN_PERCENT = 30;

export const CAMP_CONFIG: Record<CampType, { name: string; troop: TroopType; troopName: string; rate: Fraction; speed: number }> = {
  barracks: { name: '步兵营', troop: 'infantry', troopName: '步兵', rate: fraction(6, 5), speed: 1 },
  archery: { name: '弓兵营', troop: 'archer', troopName: '弓兵', rate: fraction(4, 5), speed: 1 },
  relay: { name: '骑兵营', troop: 'cavalry', troopName: '骑兵', rate: fraction(4, 5), speed: 1.35 },
  fort: { name: '铁卫营', troop: 'guard', troopName: '铁卫兵', rate: fraction(11, 20), speed: 1 },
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
// Only registered layers enter battle and weekly snapshots.
export function weeklyPassives(p:{passiveLevels:PassiveLevels;extraPassiveLevels:Record<string,number>}):PassiveLevels{
  const levels={...p.passiveLevels};
  for(const id of RANKED_PASSIVES){
    const value=p.extraPassiveLevels[id];
    if(value)levels[id]=value;
  }
  return levels;
}

export function passiveBonus(percent: number, layers: number, rules?:Tuning): Fraction {
  if (!Number.isSafeInteger(layers) || layers < 0) throw new RangeError('Invalid passive layers');
  const n = BigInt(layers),offset=1n;
  return fraction(BigInt(percent) * n, 100n * (n + offset));
}

/** Normal movement includes the milestone. A forced march keeps its saved departure speed. */
export function passiveGain(id:PassiveCardId,layers:number,rules:Tuning,ordinary=true):Fraction {
  if(layers===0)return ZERO;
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
  const base = multiply(multiply(CAMP_CONFIG[camp.type].rate, TIER_RATE[camp.tier]), add(ONE, passiveGain('farming',owner.passives.farming,owner)));
  return base;
}

export function passiveMilestone(b:Pick<Battle,'passiveMilestoneVersion'|'tuningVersion'>,owner:Faction|undefined,id:PassiveCardId):boolean {
  return b.passiveMilestoneVersion===1&&owner?.id==='P'&&(!isRankedPassive(id)||b.tuningVersion===1)&&(owner.passives[id]??0)>=MILESTONE.layers;
}
export function fortifiedUpgrade(b:Tuning,tier:1|2) {
  const rule=UPGRADE[tier];
  return {threshold:rule.threshold-MILESTONE.thresholdReduction,cost:rule.cost};
}
export function upgradeRule(b:Pick<Battle,'passiveMilestoneVersion'|'tuningVersion'>,camp:Pick<Camp,'tier'>,owner?:Faction):{threshold:number;cost:number} {
  const tier=camp.tier as 1|2;
  return passiveMilestone(b,owner,'fortification')?fortifiedUpgrade(b,tier):UPGRADE[tier];
}

export function movementSpeed(b: Pick<Battle,'ruleRevision'> & Partial<Pick<Battle,'pace'|'dailyAffix'|'mapId'|'deadlineMs'|'gameMs'|'passiveMilestoneVersion'|'tuningVersion'|'topology'>>, camp: Camp, owner: Faction, march = false, targetId?:string): number {
  // Scripted lessons keep their original arrival and tower timings.
  if(b.mapId?.startsWith('L'))return MOVEMENT.lessonBase*(camp.type==='relay'?MOVEMENT.lessonCavalry:1)*(march?MARCH.multiplier:1);
  const unlocked=passiveMilestone(b,owner,'logistics');
  const limit=march?MARCH.speedLimit:unlocked?MILESTONE.speedLimit:MOVEMENT.speedLimit;
  const gain=passiveGain('logistics',owner.passives.logistics,b,unlocked&&!march);
  const multiplier=march?MARCH.multiplier:1;
  const base=MOVEMENT.base*(b.dailyAffix==='swift'?1+DAILY_SPEED_PERCENT/100:1);
  // Lock the entire road at departure, before the cap. Only travel time rounds.
  const road=targetId?ROAD_SPEED[roadKind(b.topology,camp.id,targetId)]/100:1;
  return Math.min(limit,base*CAMP_CONFIG[camp.type].speed*(1+asNumber(gain))*multiplier*(isDecisive(b)?DECISIVE_SPEED:1)*road);
}

export const CENTER_PRODUCTION = 2;
export function isStrategicCity(b:Pick<Battle,'topology'|'mapId'>,camp:Pick<Camp,'id'>):boolean{
  return b.topology?.template==='radial'&&camp.id===`${b.mapId}-N5`;
}

export const DEPOT_PERCENT=10;
// The two bits identify the supplying depots for both rate caching and city details.
export function depotBit(c:Pick<Camp,'id'>){
  return c.id==='A04-N2'?1:c.id==='A04-N3'?2:0;
}
export function depotSources(b:Pick<Battle,'mapId'|'camps'>,camp:Camp,atMs:number):number{
  if(b.mapId!=='A04'||!camp.owner||camp.feintUntil>atMs)return 0;
  let mask=0;
  for(const source of b.camps){
    if(source.owner!==camp.owner||source.id===camp.id||source.feintUntil>atMs)continue;
    mask|=depotBit(source);
  }
  return mask;
}
export const depotBonus=(sources:number)=>sources===3?2*DEPOT_PERCENT:sources?DEPOT_PERCENT:0;

export function productionRate(b: Pick<Battle,'ruleRevision'|'topology'|'mapId'|'camps'> & Partial<Pick<Battle,'pace'|'dailyAffix'|'deadlineMs'>>, camp: Camp, owner: Faction | undefined, atMs: number, sources=depotSources(b,camp,atMs)): Fraction {
  const rate=naturalRate(camp,owner,atMs);
  const multiplier=isStrategicCity(b,camp)?CENTER_PRODUCTION:1;
  const grain=camp.ability==='grain'&&!depotBit(camp)?fraction(100+GRAIN_PERCENT,100):ONE;
  const local=multiply(multiply(multiply(rate,fraction(3*multiplier,4)),grain),isDecisive(b,atMs)?DECISIVE_PRODUCTION_RATE:ONE);
  return sources?multiply(local,fraction(100+depotBonus(sources),100)):local;
}

/** Recruitment alone may exceed capacity; match capacity rounding (floor). */
export function mobilizeCapacity(capacity:number):number { return Math.floor(capacity*6/5); }
