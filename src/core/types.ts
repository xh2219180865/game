import type { AiPolicy } from './ai-config.ts';
import type { DailyAffix } from './daily.ts';
import type { Fraction } from './fraction.ts';
import type { StrategyStats } from './battle-review.ts';
import type { ComboId } from './strategy-combos.ts';
import type { SkinId } from './cosmetics.ts';

export type FactionId = 'P' | 'E' | 'E1' | 'E2' | 'E3';
export type CampType = 'barracks' | 'archery' | 'relay' | 'fort';
export type TroopType = 'infantry' | 'archer' | 'cavalry' | 'guard';
export type Tier = 1 | 2 | 3;
export type CityAbility = 'tower' | 'stone' | 'wood' | 'fire' | 'drum' | 'grain';
export type MapId = 'L01' | 'L02' | 'L03' | 'L04' | 'A01' | 'A02' | 'A03' | 'A04' | 'A05' | 'A06';
export type ActiveCardId = 'mobilize' | 'march' | 'supply' | 'feint' | 'barrage' | 'rampart' | 'recall' | 'ambush';
export type BasePassiveId = 'farming' | 'logistics' | 'fortification';
export type RankedPassiveId = 'stratagem' | 'bulwark' | 'spoils';
export type PassiveCardId = BasePassiveId | RankedPassiveId;
export type CardId = ActiveCardId | PassiveCardId;
export type PassiveLevels = Record<BasePassiveId, number> & Partial<Record<RankedPassiveId, number>>;
export interface Point { x: number; y: number }

export type TopologyTemplate = 'radial' | 'pass' | 'poisson' | 'guandu' | 'chibi' | 'hulao';
export interface TopologySpec {
  version: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11; template: TopologyTemplate; seed: number;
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
  /** City abilities survive capture. */
  ability?: CityAbility;
  /** v1.8 damage remainder in ten-thousandths, preserving multiplicative percentage accuracy. */
  defenseCredit?: number;
  rampartUntil?: number;
  recallUntil?: number;
  spreadUntil?:number;
  /** Recent player tactical cast on this camp for auto-combo detection. */
  comboTag?: { card: ActiveCardId; atMs: number };
  /** Start times of player-owned segments of chained fire, in cast order. */
  playerFire?: number[];
  /** First real loss in the current player fire segment. */
  fireHit?: {kind:'burn'|'arrows'|'both';eventId:number};
  returnEvent?:number;
  credit: Fraction;
  mobilizeUntil: number;
  bonusBudget: Fraction;
  feintUntil: number;
  controlHits?:Partial<Record<FactionId,number>>;
  nextSiegeAtMs?:number;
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
  orders?: { equipped: ActiveCardId[]; readyAt: Record<ActiveCardId,number> };
  nextAiAtMs: number;
  aiLastUpgradeAt?: number;
  lastActionSequence: number;
}

export interface Army {
  oilUntil?:number;
  interceptedAt?:number;
  /** Evidence follows the attacking column, never a later wave on the same road. */
  suppliedAgainst?:number;
  rushedAgainst?:number;
  targetChanged?:true;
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
export interface FireWarning {
  sourceId:string;
  targetId:string;
  owner:FactionId;
  faction:FactionId;
  atMs:number;
}
export interface Battle {
  /** Equipped player skin locked at kickoff (visual only). */
  playerSkin?: SkinId;
  boons?: import('./boons.ts').BattleBoons;
  playerStrategyStars?: Partial<Record<ActiveCardId, number>>;
  fireWarnings?:FireWarning[];
  strategyVersion?:1;
  strategyStats?:StrategyStats;
  highlights?:{blocked:number;barrageArmies:number;diversion:boolean};
  tuningVersion?:1;
  maneuverVersion?:1;
  ambushes?:RoadAmbush[];
  maneuverUses?:Partial<Record<ActiveCardId,number>>;
  id: string;
  rulesetId: 'tc-v1';
  ruleRevision: '1.8';
  mapId: MapId;
  topology?: TopologySpec;
  ai?: AiPolicy;
  pace?: BattlePace;
  /** Locked at kickoff, even when a saved battle resumes on another day. */
  dailyAffix?: DailyAffix;
  engagementVersion?:1;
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
  counterPercent?:number;
  combo?:ComboId;
  ability?: CityAbility;
  /** Transient impact metadata, including hits completely absorbed by armour. */
  protection?: 'wood' | 'guard';
  /** Secondary oil victims share the primary hit's visual origin. */
  splash?: true;
  id: number;
  atMs: number;
  type: 'fire-spread' | 'dispatch' | 'arrival' | 'capture' | 'tower-shot' | 'volley' | 'volley-skipped' | 'upgrade' | 'card' | 'eliminated' | 'result' | 'production' | 'garrison-loss' | 'army-loss' | 'garrison-change' | 'overflow';
  sourceId?: string;
  targetId?: string;
  faction?: FactionId;
  amount?: number;
  /** Actual defending-pool loss, once per simultaneous arrival group; presentation metadata only. */
  defenderLoss?: number;
  /** Extra defenders saved by rampart alone, once per damage pool. Never persisted. */
  rampartBlocked?: number;
  /** Largest actual cooldown reduction granted by this capture, in game milliseconds. */
  cooldownRefundMs?: number;
  /** Actual reductions for each cooling order, including the shortest-order bonus. */
  orderRefunds?: Partial<Record<ActiveCardId,number>>;
  chargeBonus?:number;
  flaming?:true;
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
