import type { AiPolicy } from './ai-config.ts';
import type { DailyAffix } from './daily.ts';
import type { Fraction } from './fraction.ts';
import type { StrategyStats } from './battle-review.ts';

export type FactionId = 'P' | 'E' | 'E1' | 'E2' | 'E3';
export type CampType = 'barracks' | 'archery' | 'relay' | 'fort';
export type TroopType = 'infantry' | 'archer' | 'cavalry' | 'guard';
export type Tier = 1 | 2 | 3;
export type CityAbility = 'tower' | 'stone' | 'wood' | 'fire' | 'drum' | 'grain';
export type MapId = 'L01' | 'L02' | 'L03' | 'L04' | 'A01' | 'A02' | 'A03';
export type LegacyActiveCardId = 'mobilize' | 'march' | 'supply' | 'feint';
export type ActiveCardId = LegacyActiveCardId | 'barrage' | 'rampart' | 'recall' | 'ambush';
export type BasePassiveId = 'farming' | 'logistics' | 'fortification';
export type RankedPassiveId = 'stratagem' | 'bulwark' | 'spoils';
export type PassiveCardId = BasePassiveId | RankedPassiveId;
export type CardId = ActiveCardId | PassiveCardId;
export type PassiveLevels = Record<BasePassiveId, number> & Partial<Record<RankedPassiveId, number>>;
export type ActiveInventory = Record<LegacyActiveCardId, number> & Partial<Record<'barrage'|'rampart'|'recall'|'ambush',number>>;
export interface Point { x: number; y: number }

export type TopologyTemplate = 'radial' | 'pass' | 'poisson';
export interface TopologySpec {
  version: 1 | 2 | 3 | 4 | 5; template: TopologyTemplate; seed: number;
  /** MD4 metadata. In v5 the seed fixes the theme and any upgraded neutral N-number. */
  themeId?:number;
  specialNeutralCityId?:number;
  affixIds?:number[];
}

export interface CampSeed extends Point {
  id: string;
  owner: FactionId | null;
  type: CampType;
  tier: Tier;
  garrison: number;
}

export interface Camp extends CampSeed {
  /** Only v1.8 camps have an ability. Identity survives capture. */
  ability?: CityAbility;
  /** v1.8 damage remainder in ten-thousandths, preserving multiplicative percentage accuracy. */
  defenseCredit?: number;
  rampartUntil?: number;
  recallUntil?: number;
  /** Start times of player-owned segments of chained fire, in cast order. */
  playerFire?: number[];
  credit: Fraction;
  mobilizeUntil: number;
  bonusBudget: Fraction;
  feintUntil: number;
  nextShotAtMs: number | null;
}

export interface MapDefinition {
  id: MapId;
  name: string;
  description: string;
  tutorial: boolean;
  river?: readonly Point[];
  camps: readonly CampSeed[];
  roads: readonly (readonly [string, string])[];
  aiFirstAt: number;
  aiInterval: number;
  aiMinimum: number;
  aiMargin: number;
}

export interface Faction {
  tuningVersion?:1;
  id: FactionId;
  eliminated: boolean;
  rank: number | null;
  passives: PassiveLevels;
  inventory: ActiveInventory;
  orders?: { equipped?: ActiveCardId[]; loadout: [ActiveCardId, ActiveCardId]; readyAt: ActiveInventory };
  nextAiAtMs: number;
  aiLastUpgradeAt?: number;
  lastActionSequence: number;
}

export interface Army {
  maneuver?: { homeId:string; returning:boolean; segments:MotionSegment[] };
  /** One queued dispatch after friendly arrival; never a through-moving army. */
  relayTargetId?: string;
  /** Snapshot of the source drum at departure; never free extra soldiers. */
  inspired?: boolean;
  charging?:true;
  id: string;
  faction: FactionId;
  sourceId: string;
  targetId: string;
  troopType: TroopType;
  initialCount: number;
  remainingCount: number;
  from: Point;
  to: Point;
  departedAtMs: number;
  arrivalAtMs: number;
  speed: number;
  volleyCheckAtMs: number | null;
  volleyState: 'pending' | 'fired' | 'skipped' | null;
  volleySkipReason: 'friendly' | 'empty' | 'zeroDamage' | null;
}

export interface BattleResult {
  reason: 'last-camp' | 'deadline' | 'eliminated';
  playerRank: number;
  independentWinner: FactionId | null;
  ranks: Partial<Record<FactionId, number>>;
  stats: { faction: FactionId; camps: number; troops: number; rank: number | null }[];
  atMs: number;
}

export interface BattlePace { version:1; durationMs:180000|240000 }

export interface MotionSegment { atMs:number; untilMs:number; from:Point; to:Point }
export interface RoadAmbush { roadId:string; faction:FactionId; untilMs:number; triggered?:true }
export interface Battle {
  /** Only new tuned formal games opt in. No implicit upgrade on resume. */
  strategyVersion?:1;
  strategyStats?:StrategyStats;
  /** Formal battle evidence only. Older snapshots have no observed events yet. */
  highlights?:{blocked:number;barrageArmies:number;diversion:boolean};
  /** Absent in legacy battles and MD1/MD2 campaigns. */
  tuningVersion?:1;
  maneuverVersion?:1;
  ambushes?:RoadAmbush[];
  /** Successful player orders since this battle began (or since upgrading a saved battle). */
  maneuverUses?:Partial<Record<ActiveCardId,number>>;
  id: string;
  rulesetId: 'tc-v1';
  ruleRevision: '1.5' | '1.6' | '1.7' | '1.8';
  mapId: MapId;
  topology?: TopologySpec;
  ai?: AiPolicy;
  pace?: BattlePace;
  /** Locked at kickoff, even when a saved battle resumes on another day. */
  dailyAffix?: DailyAffix;
  /** Opt-in combat rules; absence preserves an existing battle exactly. */
  engagementVersion?:1;
  /** New formal battles only; absent in legacy snapshots. */
  passiveMilestoneVersion?:1;
  gameMs: number;
  deadlineMs: number | null;
  status: 'running' | 'paused' | 'finished';
  awaitingFirstDispatch: boolean;
  hasPlayerDispatch: boolean;
  camps: Camp[];
  factions: Faction[];
  armies: Army[];
  nextEntityId: number;
  nextEventId: number;
  result: BattleResult | null;
}

export interface BattleEvent {
  ability?: CityAbility;
  /** Transient impact metadata, including hits completely absorbed by armour. */
  protection?: 'wood' | 'guard';
  /** Secondary oil victims share the primary hit's visual origin. */
  splash?: true;
  id: number;
  atMs: number;
  type: 'dispatch' | 'arrival' | 'capture' | 'tower-shot' | 'volley' | 'volley-skipped' | 'upgrade' | 'card' | 'eliminated' | 'result' | 'production' | 'garrison-loss' | 'army-loss' | 'garrison-change' | 'overflow';
  sourceId?: string;
  targetId?: string;
  faction?: FactionId;
  amount?: number;
  /** Actual defending-pool loss, once per simultaneous arrival group; presentation metadata only. */
  defenderLoss?: number;
  /** Largest actual cooldown reduction granted by this capture, in game milliseconds. */
  cooldownRefundMs?: number;
  /** Actual reductions for each cooling order, including the shortest-order bonus. */
  orderRefunds?: Partial<Record<ActiveCardId,number>>;
  chargeBonus?:number;
  position?: Point;
  reason?: string;
}

export type BattleAction = {
  sequence: number;
  faction: FactionId;
} & (
  | { kind: 'dispatch'; sourceId: string; targetId: string; march?: boolean; relayTargetId?: string }
  | { kind: 'cancel-relay'; targetId: string }
  | { kind: 'upgrade'; targetId: string }
  | { kind: 'card'; cardId: Exclude<ActiveCardId, 'march'>; targetId: string }
);

export type ActionResult = { ok: true; events: BattleEvent[] } | { ok: false; reason: string; events: [] };
