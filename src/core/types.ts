import type { Fraction } from './fraction.ts';
import type { StrategyStats } from './battle-review.ts';
import type { ComboId } from './strategy-combos.ts';
import type { DailyBuffId } from './daily-buffs.ts';

export type FactionId = 'P' | 'E' | 'E1' | 'E2' | 'E3';
export type CampType = 'barracks' | 'archery' | 'relay' | 'fort';
export type TroopType = 'infantry' | 'archer' | 'cavalry' | 'guard';
export type Tier = 1 | 2 | 3;
export type CityAbility = 'tower' | 'stone' | 'wood' | 'fire' | 'drum' | 'grain';
export type MapId = 'A01' | 'A02' | 'A03' | 'A04' | 'A05' | 'A06';
export type ActiveCardId = 'mobilize' | 'march' | 'supply' | 'feint' | 'barrage' | 'rampart' | 'recall' | 'ambush' | 'defection' | 'surrender' | 'breach';
export interface Point { x: number; y: number }

export type TopologyTemplate = 'radial' | 'pass' | 'poisson' | 'guandu' | 'chibi' | 'hulao';
export type MatchPool='relaxed'|'standard'|'challenge';
export interface TopologySpec {
  version: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12; template: TopologyTemplate; seed: number;
  /** Fixed at matchmaking. Earlier maps have no pool and keep their original layout. */
  pool?:MatchPool;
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
  /** Marked by player surrender card: capturing before expiry recruits a share of defenders. */
  surrenderUntil?: number;
  surrenderFaction?: FactionId;
  /** Recent player barrage window for pierce combo with march. */
  barrageUntil?: number;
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

export type RoadKind = 'plain' | 'post' | 'mountain' | 'ford';

export interface MapDefinition {
  id: MapId;
  name: string;
  description: string;
  /** Part of the serialized topology fingerprint. */
  tutorial: false;
  river?: readonly Point[];
  camps: readonly CampSeed[];
  roads: readonly (readonly [string, string])[];
  roadKinds?: Readonly<Record<string, RoadKind>>;
  aiFirstAt: number;
  aiInterval: number;
  aiMinimum: number;
  aiMargin: number;
}

export interface Faction {
  tuningVersion?:1;
  id: FactionId;
  eliminated: boolean;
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
  /** Locked through route. sourceId/targetId still describe the current road. */
  route?: { ids:string[]; index:number; startedAtMs:number };
  /** One queued dispatch after friendly arrival; never a through-moving army. */
  relayTargetId?: string;
  /** Snapshot of the source drum at departure; never free extra soldiers. */
  inspired?: boolean;
  charging?:true;
  /** Spawned by defection card from an enemy marching army. */
  defected?:true;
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
  reason: 'last-camp' | 'eliminated';
  independentWinner: FactionId | null;
  stats: { faction: FactionId; camps: number; troops: number }[];
  atMs: number;
}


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
  /** Career wins at deployment, capped at the standard pace. */
  aiStage?:0|1|2|3;
  fireWarnings?:FireWarning[];
  strategyVersion?:1;
  strategyStats?:StrategyStats;
  tuningVersion?:1;
  maneuverVersion?:1;
  ambushes?:RoadAmbush[];
  maneuverUses?:Partial<Record<ActiveCardId,number>>;
  /** Snapshot of the player's active same-day buffs at battle deployment. */
  playerBuffs?:Partial<Record<DailyBuffId,number>>;
  id: string;
  rulesetId: 'tc-v1';
  ruleRevision: '1.8';
  mapId: MapId;
  topology?: TopologySpec;
  engagementVersion?:1;
  gameMs: number;
  status: 'running' | 'paused' | 'finished';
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
  /** Arrival-only facts. The impact of a simultaneous group is recorded once. */
  arrivalArmyId?: string;
  siege?: {owner:FactionId|null; attackers:number; defenders:number; damage:number};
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
  | { kind: 'dispatch'; sourceId: string; targetId: string; march?: boolean; relayTargetId?: string; directOnly?: boolean; viaId?: string }
  | { kind: 'cancel-relay'; targetId: string }
  | { kind: 'upgrade'; targetId: string }
  | { kind: 'card'; cardId: Exclude<ActiveCardId, 'march'>; targetId: string }
);

export type ActionResult = { ok: true; events: BattleEvent[] } | { ok: false; reason: string; events: [] };
