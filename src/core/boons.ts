import { campCapacity, depotBit, isStrategicCity, mobilizeCapacity, RAMPART } from './config.ts';
import { ZERO } from './fraction.ts';
import { GATE_ID } from './topology.ts';
import type { ActiveCardId, Battle, BattleEvent, Camp, FactionId } from './types.ts';

export type BoonId =
  | 'cavalry-rush'
  | 'supply-surge'
  | 'fire-fury'
  | 'iron-bastion'
  | 'rapid-orders'
  | 'war-drums'
  | 'archer-storm'
  | 'forced-blitz';

export type BoonRarity = 'orange' | 'red';

export interface BoonSpec {
  id: BoonId;
  name: string;
  rarity: BoonRarity;
  headline: string;
  detail: readonly [string,string];
  desc: string;
}

export interface BattleBoons {
  sites: string[];
  claimed: string[];
  fair: boolean;
  /** Whether optional "take all" reward is permitted in this battle. */
  allowAll?: boolean;
  allClaimed?: boolean;
  pending?: {
    campId: string;
    options: BoonId[];
    fair: boolean;
  };
  taken?: Partial<Record<FactionId, BoonId[]>>;
  notice?: {
    faction: FactionId;
    boon: BoonId;
    atMs: number;
  };
}

const rush = { troops: 8, seconds: 3 }, supply = 12, fury = 6, guard = 8, orders = 8;
const drums = { troops: 10, seconds: 4 }, arrows = { cities: 2, damage: 10 }, blitz = { troops: 8, seconds: 3 };
const cards: Omit<BoonSpec, 'desc'>[] = [
  { id: 'cavalry-rush', name: '铁骑狂潮', rarity: 'orange', headline: `+${rush.troops} 兵`, detail: ['每座己城', `急行补给 -${rush.seconds} 秒`] },
  { id: 'supply-surge', name: '天降精兵', rarity: 'orange', headline: `+${supply} 兵`, detail: ['每座己城', '立即空降精兵'] },
  { id: 'fire-fury', name: '火上浇油', rarity: 'red', headline: '冷却重置', detail: ['火攻与万箭', `每座己城 +${fury} 兵`] },
  { id: 'iron-bastion', name: '金城汤池', rarity: 'orange', headline: `${RAMPART.durationMs / 1000} 秒铁壁护盾`, detail: ['全城立即生效', `每座己城 +${guard} 兵`] },
  { id: 'rapid-orders', name: '奇谋连发', rarity: 'red', headline: `-${orders} 秒`, detail: ['所有策略', '立即缩短冷却'] },
  { id: 'war-drums', name: '三军振奋', rarity: 'orange', headline: `+${drums.troops} 兵`, detail: ['每座己城', `全策冷却 -${drums.seconds} 秒`] },
  { id: 'archer-storm', name: '万箭连珠', rarity: 'red', headline: `-${arrows.damage} 兵`, detail: [`最近 ${arrows.cities} 座敌城`, '重置万箭冷却'] },
  { id: 'forced-blitz', name: '闪电奇袭', rarity: 'orange', headline: '急行重置', detail: [`全策冷却 -${blitz.seconds} 秒`, `每座己城 +${blitz.troops} 兵`] },
];
export const BOONS: readonly BoonSpec[] = cards.map(card => ({
  ...card, desc: [card.headline, ...card.detail].join('，'),
}));

export const BOON_BY_ID: Record<BoonId, BoonSpec> = Object.fromEntries(
  BOONS.map(item => [item.id, item]),
) as Record<BoonId, BoonSpec>;

function hash32(text: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

/**
 * Symmetrically selects 1–2 fair strategic boon cities per map so no faction has a spawn advantage.
 * Never activates on tutorials.
 */
export function boonSitesForBattle(b: Pick<Battle, 'mapId' | 'topology' | 'camps'>): string[] {
  if (b.mapId.startsWith('L')) return [];
  const tpl = b.topology?.template;
  if (tpl === 'hulao' || b.mapId === 'A06') {
    return b.camps.some(c => c.id === GATE_ID) ? [GATE_ID] : [];
  }
  if (tpl === 'guandu' || b.mapId === 'A04') {
    const depots = b.camps.filter(c => depotBit(c) > 0).map(c => c.id);
    if (depots.length) return depots.slice(0, 2);
  }
  if (tpl === 'chibi' || b.mapId === 'A05') {
    const midShips = b.camps.filter(c => c.id === 'A05-N6' || c.id === 'A05-N7').map(c => c.id);
    if (midShips.length) return midShips;
  }
  if (tpl === 'pass') {
    const neutral = b.camps
      .filter(c => c.owner === null)
      .sort((a, z) => Math.hypot(a.x - 180, a.y - 270) - Math.hypot(z.x - 180, z.y - 270) || a.id.localeCompare(z.id));
    return neutral.slice(0, 2).map(c => c.id);
  }
  const strategic = b.camps.filter(c => isStrategicCity(b, c)).map(c => c.id);
  if (strategic.length) return strategic.slice(0, 2);
  const center = b.camps
    .filter(c => c.owner === null)
    .sort((a, z) => Math.hypot(a.x - 180, a.y - 270) - Math.hypot(z.x - 180, z.y - 270) || a.id.localeCompare(z.id))[0];
  return center ? [center.id] : [];
}

/** Deterministic 3-pick-1 choices keyed by map seed + campId so fair/friend duels see identical cards. */
export function boonOptionsFor(b: Pick<Battle, 'mapId' | 'topology'>, campId: string): BoonId[] {
  const seed = b.topology?.seed ?? hash32(b.mapId);
  const pool = BOONS.map(item => item.id);
  let state = hash32(`${seed}:${b.mapId}:${campId}`) || 1;
  const picks: BoonId[] = [];
  while (picks.length < 3 && pool.length) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    const idx = state % pool.length;
    picks.push(pool.splice(idx, 1)[0]!);
  }
  return picks;
}

export function initBattleBoons(b: Pick<Battle, 'mapId' | 'topology' | 'camps'>, fair = false, allowAll = !fair): BattleBoons | undefined {
  const sites = boonSitesForBattle(b);
  if (!sites.length) return undefined;
  return { sites, claimed: [], fair, allowAll: !fair && allowAll };
}

function reinforceOwned(b: Battle, faction: FactionId, amount: number): void {
  const owner = b.factions.find(item => item.id === faction);
  for (const camp of b.camps) {
    if (camp.owner !== faction) continue;
    const baseCap = campCapacity(camp, owner);
    const maxCap = camp.mobilizeUntil > b.gameMs ? mobilizeCapacity(baseCap) : baseCap;
    camp.garrison = Math.min(maxCap, camp.garrison + amount);
    if (camp.garrison >= maxCap) camp.credit = ZERO;
  }
}

function reduceCooldowns(b: Battle, faction: FactionId, ms: number, only?: readonly ActiveCardId[]): void {
  const f = b.factions.find(item => item.id === faction);
  if (!f?.orders) return;
  const keys = only ?? (Object.keys(f.orders.readyAt) as ActiveCardId[]);
  for (const id of keys) {
    f.orders.readyAt[id] = Math.max(0, (f.orders.readyAt[id] ?? 0) - ms);
  }
}

/** Applies a boon immediately to the owning faction with crisp, deterministic battle state updates. */
export function applyBoonEffect(b: Battle, faction: FactionId, boonId: BoonId): void {
  if (boonId === 'cavalry-rush') {
    reinforceOwned(b, faction, rush.troops);
    reduceCooldowns(b, faction, rush.seconds * 1000, ['march', 'supply']);
  } else if (boonId === 'supply-surge') {
    reinforceOwned(b, faction, supply);
  } else if (boonId === 'fire-fury') {
    reinforceOwned(b, faction, fury);
    reduceCooldowns(b, faction, 999999, ['feint', 'barrage']);
  } else if (boonId === 'iron-bastion') {
    reinforceOwned(b, faction, guard);
    for (const camp of b.camps) {
      if (camp.owner === faction) {
        camp.rampartUntil = Math.max(camp.rampartUntil ?? 0, b.gameMs + RAMPART.durationMs);
      }
    }
  } else if (boonId === 'rapid-orders') {
    reduceCooldowns(b, faction, orders * 1000);
  } else if (boonId === 'war-drums') {
    reinforceOwned(b, faction, drums.troops);
    reduceCooldowns(b, faction, drums.seconds * 1000);
  } else if (boonId === 'archer-storm') {
    const owned = b.camps.filter(c => c.owner === faction);
    const origin = owned[0] ?? { x: 180, y: 270 };
    const enemies = b.camps
      .filter(c => c.owner && c.owner !== faction && c.garrison > 0)
      .sort((a, z) => Math.hypot(a.x - origin.x, a.y - origin.y) - Math.hypot(z.x - origin.x, z.y - origin.y))
      .slice(0, arrows.cities);
    for (const enemy of enemies) {
      enemy.garrison = Math.max(1, enemy.garrison - arrows.damage);
    }
    reduceCooldowns(b, faction, 999999, ['barrage']);
  } else if (boonId === 'forced-blitz') {
    reinforceOwned(b, faction, blitz.troops);
    reduceCooldowns(b, faction, 999999, ['march']);
    reduceCooldowns(b, faction, blitz.seconds * 1000);
  }
  if (b.boons) {
    b.boons.taken ??= {};
    const list = b.boons.taken[faction] ?? [];
    list.push(boonId);
    b.boons.taken[faction] = list;
    b.boons.notice = { faction, boon: boonId, atMs: b.gameMs };
  }
}

/** Called on camp capture. First capture of a boon site triggers player 3-pick-1 or AI auto-pick. */
export function onCampCapturedForBoons(b: Battle, camp: Camp, _events: BattleEvent[]): void {
  const boons = b.boons;
  if (!boons || !camp.owner || b.result) return;
  if (!boons.sites.includes(camp.id) || boons.claimed.includes(camp.id)) return;
  boons.claimed.push(camp.id);
  const options = boonOptionsFor(b, camp.id);
  if (camp.owner === 'P') {
    boons.pending = { campId: camp.id, options, fair: boons.fair };
  } else {
    // AI deterministically claims the first option so all factions contest boon cities fairly.
    const pick = options[0]!;
    applyBoonEffect(b, camp.owner, pick);
  }
}

/** Resolves a pending player boon modal: single choice or 'all' (non-fair rewarded ad only). */
export function resolvePendingBoon(b: Battle, choice: BoonId | 'all'): boolean {
  const pending = b.boons?.pending;
  if (!pending) return false;
  if (choice === 'all') {
    if (pending.fair || b.boons?.allowAll === false || b.boons?.allClaimed) return false;
    for (const id of pending.options) applyBoonEffect(b, 'P', id);
    b.boons!.allClaimed = true;
    delete b.boons!.pending;
    return true;
  }
  if (!pending.options.includes(choice)) return false;
  applyBoonEffect(b, 'P', choice);
  delete b.boons!.pending;
  return true;
}
