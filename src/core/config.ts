import { DECISIVE_PRODUCTION_RATE, DECISIVE_SPEED, isDecisive } from './pace.ts';
import { FIELD_CENTER_Y, roadKind } from './topology.ts';
import { fraction, multiply, ONE } from './fraction.ts';
import type { Fraction } from './fraction.ts';
import { dailyBuffBonus } from './daily-buffs.ts';
import type { ActiveCardId, Battle, Camp, CampType, Faction, Tier, TroopType } from './types.ts';

export const ENGAGEMENT_V1 = { captureCooldownMs:4000, guardReductionPercent:20, arrowReductionPercent:50, cavalryPercent:15 } as const;
export const NEUTRAL_REFUND_MS = 4000;
export const CURRENT_RULES = {ruleRevision:'1.8',tuningVersion:1} as const;
export const BASE_ACTIVE_IDS:ActiveCardId[]=['mobilize','march','supply','feint','barrage','rampart'];

/** Shared by battle actions, targeting previews and the current strategy catalogue. */
export const SUPPLY_CAP = 10;
export const AMBUSH = { durationMs:10000, slowPercent:45, burstPercent:25, maximum:8 } as const;
export const BARRAGE = { radius:38, percent:20, minimum:6, maximum:14, armies:3, perArmy:2 } as const;
export const ROAD_SPEED = {plain:100,post:120,mountain:75,ford:75} as const;
export const MOVEMENT = { base:20, speedLimit:36 } as const;
export const RAMPART = { durationMs:7000, reduction:45, suppressed:30, maximum:55 } as const;
const recruitment=(seconds:number,perSecond:number)=>({durationMs:seconds*1000,perSecond,budget:seconds*perSecond} as const);
export const MOBILIZE = recruitment(5,3);
export const MARCH = { multiplier:1.6, speedLimit:48, chargePercent:18, maximum:7, combinedPercent:35 } as const;
export const RECALL = { multiplier:1.3, speedLimit:MARCH.speedLimit, guardMs:4000, reduction:30, regroupPercent:25, regroupMax:8 } as const;

export const FEINT = { durationMs:7000, burnPerSecond:1 } as const;
export const DEFECTION = { percent:35, maximum:12 } as const;
export const SURRENDER = { durationMs:10000, percent:35, maximum:15, instantPercent:20, instantMin:3, instantMax:6 } as const;
export const BREACH = { windowMs:6000 } as const;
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
export const UPGRADE: Record<1 | 2, { threshold: number; cost: number }> = { 1: { threshold: 25, cost: 8 }, 2: { threshold: 70, cost: 25 } };
export const TOWER_RANGE = 120;
export const VOLLEY_RANGE = 70;
export const VOLLEY_PREPARATION_MS = 500;
export const VOLLEY_PERCENT = 30;
export function volleyDamage(count:number,owner?:Faction):number {
  return Math.floor(count*VOLLEY_PERCENT/100);
}
export const CAMP_RADIUS = 18;
export function campCapacity(camp:Pick<Camp,'tier'>,owner?:Faction,b?:Pick<Battle,'playerBuffs'>):number {
  const base=BASE_CAPACITY[camp.tier];
  const bonus=owner?.id==='P'&&b?dailyBuffBonus(b.playerBuffs,'granary'):0;
  return bonus?Math.floor(base*(100+bonus)/100):base;
}

export function naturalRate(camp: Camp, owner: Faction | undefined, atMs: number): Fraction {
  if (!camp.owner || !owner || owner.eliminated || camp.feintUntil > atMs) return fraction(0);
  return multiply(CAMP_CONFIG[camp.type].rate,TIER_RATE[camp.tier]);
}
export function upgradeRule(b:Battle,camp:Pick<Camp,'tier'>,owner?:Faction) {
  const base=UPGRADE[camp.tier as 1|2];
  const thrift=owner?.id==='P'?dailyBuffBonus(b.playerBuffs,'thrift'):0;
  return thrift?{threshold:base.threshold,cost:Math.max(1,Math.round(base.cost*(100-thrift)/100))}:base;
}

export function movementSpeed(b:Pick<Battle,'ruleRevision'> & Partial<Pick<Battle,'gameMs'|'topology'|'playerBuffs'>>,camp:Camp,owner:Faction,march=false,targetId?:string,roadSourceId=camp.id):number {
  const limit=march?MARCH.speedLimit:MOVEMENT.speedLimit;
  const multiplier=march?MARCH.multiplier:1;
  const base=MOVEMENT.base;
  // Lock the entire road at departure, before the cap. Only travel time rounds.
  const road=targetId?ROAD_SPEED[roadKind(b.topology,roadSourceId,targetId)]/100:1;
  const speedBuff=owner.id==='P'?dailyBuffBonus(b.playerBuffs,'speed'):0;
  return Math.min(limit,base*CAMP_CONFIG[camp.type].speed*multiplier*(isDecisive(b)?DECISIVE_SPEED:1)*road*(100+speedBuff)/100);
}

export const CENTER_PRODUCTION = 2;
export function isStrategicCity(b:Pick<Battle,'topology'|'mapId'>,camp:Pick<Camp,'id'|'y'>):boolean{
  // Only the neutral line equidistant from both homes has the duel bonus.
  if(b.topology?.version===12)return b.topology.template==='pass'&&camp.y===FIELD_CENTER_Y;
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

export const BASE_PRODUCTION=fraction(3,4);
export function productionRate(b: Pick<Battle,'ruleRevision'|'topology'|'mapId'|'camps'|'playerBuffs'>, camp: Camp, owner: Faction | undefined, atMs: number, sources=depotSources(b,camp,atMs)): Fraction {
  const rate=naturalRate(camp,owner,atMs);
  const multiplier=isStrategicCity(b,camp)?CENTER_PRODUCTION:1;
  const grain=camp.ability==='grain'&&!depotBit(camp)?fraction(100+GRAIN_PERCENT,100):ONE;
  const local=multiply(multiply(multiply(rate,multiplier===1?BASE_PRODUCTION:multiply(BASE_PRODUCTION,fraction(multiplier))),grain),isDecisive(b,atMs)?DECISIVE_PRODUCTION_RATE:ONE);
  const withDepot=sources?multiply(local,fraction(100+depotBonus(sources),100)):local;
  const prodBuff=owner?.id==='P'?dailyBuffBonus(b.playerBuffs,'prod'):0;
  return prodBuff?multiply(withDepot,fraction(100+prodBuff,100)):withDepot;
}

/** Recruitment alone may exceed capacity; match capacity rounding (floor). */
export function mobilizeCapacity(capacity:number):number { return Math.floor(capacity*6/5); }
