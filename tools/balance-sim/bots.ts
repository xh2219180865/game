import {
  BARRAGE,
  barrageLoss,
  campCapacity,
  chargeDamage,
  DEFECTION,
  depotBit,
  ENGAGEMENT_V1,
  isStrategicCity,
  MOBILIZE,
  movementSpeed,
  productionRate,
  RAMPART,
  SUPPLY_CAP,
  SURRENDER,
  upgradeRule,
} from '../../src/core/config.ts';
import {
  defenseMultiplier,
  drumBonus,
} from '../../src/core/city-abilities.ts';
import { spreadTargets } from '../../src/core/chibi.ts';
import { factionOf } from '../../src/core/battle.ts';
import { asNumber } from '../../src/core/fraction.ts';
import { distance, travelTime } from '../../src/core/geometry.ts';
import { defectionReason, recallReason, roadEndpoints, roadId } from '../../src/core/maneuvers.ts';
import { battleMap, connected, neighbors } from '../../src/core/maps.ts';
import { activeComboHints, COMBO_RECIPES } from '../../src/core/strategy-combos.ts';
import { cooldownLeft, equippedOrders, orderReady } from '../../src/core/tactics.ts';
import { GATE_ID } from '../../src/core/topology.ts';
import type { ActiveCardId, Army, Battle, BattleAction, Camp, Faction } from '../../src/core/types.ts';
import { pickOne, type Rng } from './rng.ts';

export type BotKind = 'randomBot' | 'strategyBot' | 'optimalBot';

export interface BotConfig {
  kind: BotKind;
  firstAtMs: number;
  intervalMs: number;
  /** Optimal bot can chain a 2-card combo in one decision cycle like a fast human. */
  maxActionsPerTick: number;
}

export const BOT_CONFIGS: Record<BotKind, BotConfig> = {
  randomBot: { kind: 'randomBot', firstAtMs: 5500, intervalMs: 4200, maxActionsPerTick: 1 },
  strategyBot: { kind: 'strategyBot', firstAtMs: 2800, intervalMs: 2400, maxActionsPerTick: 2 },
  optimalBot: { kind: 'optimalBot', firstAtMs: 1200, intervalMs: 1400, maxActionsPerTick: 2 },
};

function nextSeq(b: Battle): number {
  return factionOf(b, 'P')!.lastActionSequence + 1;
}

function ownedCamps(b: Battle): Camp[] {
  return b.camps.filter((c) => c.owner === 'P');
}

function enemyCamps(b: Battle): Camp[] {
  return b.camps.filter((c) => c.owner !== null && c.owner !== 'P');
}

function hasAdjacentBarrageSource(b: Battle, target: Camp): boolean {
  return b.camps.some(
    (c) => c.owner === 'P' && c.garrison > 0 && c.feintUntil <= b.gameMs && connected(b, c.id, target.id),
  );
}

function estimateEffectiveDamage(
  b: Battle,
  source: Camp,
  target: Camp,
  actor: Faction,
  march: boolean,
  extraCharge = 0,
  pierce = false,
): number {
  const sent = Math.floor(source.garrison / 2);
  if (sent < 1) return 0;
  const drum = source.ability === 'drum' ? drumBonus(sent) : 0;
  let charge = 0;
  if (march && target.owner) {
    charge = chargeDamage(sent, sent, drum) + extraCharge;
  }
  const cavPct =
    source.type === 'relay' && target.owner
      ? (target.type === 'archery' ? 1 : target.type === 'fort' ? -1 : 0) * ENGAGEMENT_V1.cavalryPercent
      : 0;
  const counter = Math.trunc((sent * cavPct) / 100);
  const raw = Math.max(0, sent + drum + counter + charge);
  const mult = defenseMultiplier(
    b,
    target,
    (target.rampartUntil ?? 0) > b.gameMs,
    target.garrison,
    true,
    true,
    pierce,
    pierce,
  );
  return Math.floor((raw * mult) / 10000);
}

function incomingEnemyTroops(b: Battle, camp: Camp, withinMs = 8000): number {
  let sum = 0;
  for (const a of b.armies) {
    if (a.targetId === camp.id && a.faction !== 'P' && a.arrivalAtMs <= b.gameMs + withinMs) {
      sum += a.remainingCount;
    }
  }
  return sum;
}

function incomingFriendlyTroops(b: Battle, camp: Camp, withinMs = 8000): number {
  let sum = 0;
  for (const a of b.armies) {
    if (a.targetId === camp.id && a.faction === 'P' && a.arrivalAtMs <= b.gameMs + withinMs) {
      sum += a.remainingCount;
    }
  }
  return sum;
}

function bestMarchSourceFor(b: Battle, target: Camp, minGarrison = 8): Camp | null {
  let best: Camp | null = null;
  for (const c of b.camps) {
    if (c.owner !== 'P' || c.garrison < minGarrison || !connected(b, c.id, target.id)) continue;
    if (!best || c.garrison > best.garrison) best = c;
  }
  return best;
}

function campPriority(b: Battle, c: Camp): number {
  let score = 0;
  if (c.owner === null) score += 35;
  if (isStrategicCity(b, c) || depotBit(c) || c.id === GATE_ID) score += 45;
  if (c.ability === 'tower' || c.ability === 'stone' || c.ability === 'fire' || c.ability === 'drum') score += 20;
  if (c.ability === 'grain') score += 10;
  score += c.tier * 12;
  return score;
}

/** Collects all valid single-card actions for a given cardId (used by randomBot & fallback). */
function validCardTargets(b: Battle, actor: Faction, cardId: Exclude<ActiveCardId, 'march'>): string[] {
  const out: string[] = [];
  if (cardId === 'supply') {
    for (const c of ownedCamps(b)) {
      if (c.garrison < campCapacity(c, actor, b)) out.push(c.id);
    }
  } else if (cardId === 'mobilize') {
    for (const c of ownedCamps(b)) {
      if (c.feintUntil <= b.gameMs && c.garrison < Math.floor((campCapacity(c, actor, b) * 6) / 5)) {
        out.push(c.id);
      }
    }
  } else if (cardId === 'rampart') {
    for (const c of ownedCamps(b)) {
      if (c.feintUntil <= b.gameMs && (c.rampartUntil ?? 0) <= b.gameMs) out.push(c.id);
    }
  } else if (cardId === 'feint') {
    for (const c of enemyCamps(b)) out.push(c.id);
  } else if (cardId === 'barrage') {
    for (const c of enemyCamps(b)) {
      if (c.garrison > 0 && hasAdjacentBarrageSource(b, c)) out.push(c.id);
    }
  } else if (cardId === 'surrender') {
    for (const c of enemyCamps(b)) {
      if (!((c.surrenderUntil ?? 0) > b.gameMs && c.surrenderFaction === 'P')) out.push(c.id);
    }
  } else if (cardId === 'breach') {
    for (const c of enemyCamps(b)) {
      if (c.tier >= 2) out.push(c.id);
    }
  } else if (cardId === 'ambush') {
    for (const [a, z] of battleMap(b).roads) out.push(roadId(a, z));
  } else if (cardId === 'recall') {
    for (const a of b.armies) {
      if (!recallReason(b, a.id, 'P')) out.push(a.id);
    }
  } else if (cardId === 'defection') {
    for (const a of b.armies) {
      if (!defectionReason(b, a.id, 'P')) out.push(a.id);
    }
  }
  return out;
}

// ============================================================================
// 1. randomBot — Novice player: random card casts, no combo awareness, weak macro
// ============================================================================
function decideRandomBot(b: Battle, rng: Rng): BattleAction | null {
  const actor = factionOf(b, 'P');
  if (!actor || actor.eliminated || b.status !== 'running') return null;
  const seq = nextSeq(b);

  // 35% chance to cast a random ready non-march card on a random valid target
  const readyCards = equippedOrders(b, actor).filter(
    (id): id is Exclude<ActiveCardId, 'march'> => id !== 'march' && orderReady(b, actor, id),
  );
  if (readyCards.length > 0 && rng() < 0.35) {
    const cardId = pickOne(rng, readyCards);
    const targets = validCardTargets(b, actor, cardId);
    if (targets.length > 0) {
      return { kind: 'card', faction: 'P', sequence: seq, cardId, targetId: pickOne(rng, targets) };
    }
  }

  // 15% chance to upgrade a random eligible camp
  if (rng() < 0.15) {
    const upgradable = ownedCamps(b).filter(
      (c) => c.tier < 3 && c.garrison >= upgradeRule(b, c, actor).threshold,
    );
    if (upgradable.length > 0) {
      return { kind: 'upgrade', faction: 'P', sequence: seq, targetId: pickOne(rng, upgradable).id };
    }
  }

  // Random dispatch from any owned camp with >= 8 garrison
  const sources = ownedCamps(b).filter((c) => c.garrison >= 8);
  if (sources.length === 0) return null;
  const source = pickOne(rng, sources);
  const adj = b.camps.filter((c) => connected(b, source.id, c.id));
  const nonFriendly = adj.filter((c) => c.owner !== 'P');
  const pool = nonFriendly.length > 0 ? nonFriendly : adj;
  if (pool.length === 0) return null;
  const target = pickOne(rng, pool);
  const useMarch = orderReady(b, actor, 'march') && rng() < 0.3;
  return {
    kind: 'dispatch',
    faction: 'P',
    sequence: seq,
    sourceId: source.id,
    targetId: target.id,
    march: useMarch,
  };
}

// ============================================================================
// Combo Execution Helper (shared by strategyBot & optimalBot)
// ============================================================================
function followLiveComboHint(b: Battle, actor: Faction): BattleAction | null {
  const hints = activeComboHints(b);
  if (hints.cards.size === 0) return null;
  const seq = nextSeq(b);

  // Check camp-targeted combo hints first
  for (const [campId, info] of hints.targets) {
    const target = b.camps.find((c) => c.id === campId);
    if (!target) continue;
    const combo = info.combo;
    if ((combo === 'firestorm' || combo === 'ruin' || combo === 'cutoff') && orderReady(b, actor, 'barrage')) {
      if (target.owner && target.owner !== 'P' && target.garrison > 0 && hasAdjacentBarrageSource(b, target)) {
        return { kind: 'card', faction: 'P', sequence: seq, cardId: 'barrage', targetId: target.id };
      }
    }
    if ((combo === 'raid' || combo === 'sweeping' || combo === 'flank' || combo === 'pierce') && orderReady(b, actor, 'march')) {
      const src = bestMarchSourceFor(b, target, 8);
      if (src) {
        return { kind: 'dispatch', faction: 'P', sequence: seq, sourceId: src.id, targetId: target.id, march: true };
      }
    }
    if (combo === 'fortress') {
      if (orderReady(b, actor, 'rampart') && target.owner === 'P' && target.feintUntil <= b.gameMs && (target.rampartUntil ?? 0) <= b.gameMs) {
        return { kind: 'card', faction: 'P', sequence: seq, cardId: 'rampart', targetId: target.id };
      }
      if (orderReady(b, actor, 'supply') && target.owner === 'P' && target.garrison < campCapacity(target, actor, b)) {
        return { kind: 'card', faction: 'P', sequence: seq, cardId: 'supply', targetId: target.id };
      }
    }
    if (combo === 'muster') {
      if (orderReady(b, actor, 'supply') && target.owner === 'P' && target.garrison < Math.floor((campCapacity(target, actor, b) * 6) / 5)) {
        return { kind: 'card', faction: 'P', sequence: seq, cardId: 'supply', targetId: target.id };
      }
      if (orderReady(b, actor, 'mobilize') && target.owner === 'P' && target.feintUntil <= b.gameMs && target.garrison < Math.floor((campCapacity(target, actor, b) * 6) / 5)) {
        return { kind: 'card', faction: 'P', sequence: seq, cardId: 'mobilize', targetId: target.id };
      }
    }
    if (combo === 'bulwark') {
      if (orderReady(b, actor, 'recall')) {
        const a = b.armies.find((x) => x.faction === 'P' && x.sourceId === target.id && !recallReason(b, x.id, 'P'));
        if (a) return { kind: 'card', faction: 'P', sequence: seq, cardId: 'recall', targetId: a.id };
      }
      if (orderReady(b, actor, 'rampart') && target.owner === 'P' && target.feintUntil <= b.gameMs && (target.rampartUntil ?? 0) <= b.gameMs) {
        return { kind: 'card', faction: 'P', sequence: seq, cardId: 'rampart', targetId: target.id };
      }
    }
  }

  // Also follow raid (feint -> march) on any burning enemy camp even if barrage shadowed its target hint
  if (orderReady(b, actor, 'march')) {
    const burning = b.camps
      .filter((c) => c.owner && c.owner !== 'P' && c.playerFire?.length && c.feintUntil > b.gameMs)
      .sort((a, z) => a.garrison - z.garrison);
    for (const target of burning) {
      const src = bestMarchSourceFor(b, target, 8);
      if (src) {
        return { kind: 'dispatch', faction: 'P', sequence: seq, sourceId: src.id, targetId: target.id, march: true };
      }
    }
  }

  // Army-targeted combos: mutiny (ambush + defection) and return (march + recall)
  if (hints.cards.has('defection') && orderReady(b, actor, 'defection')) {
    const ambushedRoads = new Set((b.ambushes ?? []).filter((z) => z.faction === 'P' && z.untilMs > b.gameMs).map((z) => z.roadId));
    const victim = b.armies
      .filter((a) => !defectionReason(b, a.id, 'P') && ambushedRoads.has(roadId(a.sourceId, a.targetId)))
      .sort((a, z) => z.remainingCount - a.remainingCount)[0];
    if (victim) return { kind: 'card', faction: 'P', sequence: seq, cardId: 'defection', targetId: victim.id };
  }
  if (hints.cards.has('recall') && orderReady(b, actor, 'recall')) {
    const charging = b.armies
      .filter((a) => a.charging && !recallReason(b, a.id, 'P'))
      .find((a) => {
        const home = b.camps.find((c) => c.id === a.sourceId);
        return home && (incomingEnemyTroops(b, home, 9000) > 0 || (home.rampartUntil ?? 0) > b.gameMs);
      });
    if (charging) return { kind: 'card', faction: 'P', sequence: seq, cardId: 'recall', targetId: charging.id };
  }
  return null;
}

/** Proactively sets up a combo opener when both cards in a recipe are available. */
function initiateComboOpener(b: Battle, actor: Faction, aggressive: boolean): BattleAction | null {
  const seq = nextSeq(b);
  const owned = ownedCamps(b);
  const enemies = enemyCamps(b);
  const ready = (id: ActiveCardId) => orderReady(b, actor, id);
  const soon = (id: ActiveCardId) => equippedOrders(b, actor).includes(id) && cooldownLeft(b, actor, id) <= 1500;

  // 1. Defensive combos on threatened cities: supply -> rampart (fortress), rampart <-> recall (bulwark)
  const threatened = owned
    .map((c) => ({ c, inc: incomingEnemyTroops(b, c, 7000) }))
    .filter((x) => x.inc > 0 && x.inc >= x.c.garrison * 0.6)
    .sort((a, z) => z.inc - a.inc);

  for (const { c } of threatened) {
    if (ready('supply') && soon('rampart') && c.feintUntil <= b.gameMs && (c.rampartUntil ?? 0) <= b.gameMs && c.garrison < campCapacity(c, actor, b)) {
      return { kind: 'card', faction: 'P', sequence: seq, cardId: 'supply', targetId: c.id };
    }
    if (ready('rampart') && soon('recall') && c.feintUntil <= b.gameMs && (c.rampartUntil ?? 0) <= b.gameMs) {
      if (b.armies.some((a) => a.faction === 'P' && a.sourceId === c.id && !recallReason(b, a.id, 'P'))) {
        return { kind: 'card', faction: 'P', sequence: seq, cardId: 'rampart', targetId: c.id };
      }
    }
  }
  // Proactive bulwark: recall a marching army from a frontline/moderately pressured camp when rampart is ready
  if (ready('rampart') && soon('recall')) {
    for (const c of owned) {
      if (c.feintUntil > b.gameMs || (c.rampartUntil ?? 0) > b.gameMs) continue;
      const outArmy = b.armies.find((a) => a.faction === 'P' && a.sourceId === c.id && !recallReason(b, a.id, 'P'));
      if (!outArmy) continue;
      const targetCamp = b.camps.find((t) => t.id === outArmy.targetId);
      const riskyAttack = targetCamp && targetCamp.owner !== 'P' && outArmy.remainingCount <= targetCamp.garrison;
      if (incomingEnemyTroops(b, c, 9000) > 0 || riskyAttack) {
        return { kind: 'card', faction: 'P', sequence: seq, cardId: 'rampart', targetId: c.id };
      }
    }
  }

  // 2. Road ambush -> defection (mutiny) / barrage (cutoff) / march (flank)
  if (ready('ambush') && (soon('defection') || soon('barrage') || soon('march'))) {
    // Prefer a road with an active enemy army for mutiny/cutoff
    const activeEnemyArmy = b.armies
      .filter((a) => a.faction !== 'P' && a.remainingCount >= 4 && a.arrivalAtMs > b.gameMs + 1000)
      .sort((a, z) => z.remainingCount - a.remainingCount)[0];
    if (activeEnemyArmy && (soon('defection') || soon('barrage'))) {
      return {
        kind: 'card',
        faction: 'P',
        sequence: seq,
        cardId: 'ambush',
        targetId: roadId(activeEnemyArmy.sourceId, activeEnemyArmy.targetId),
      };
    }
    // Otherwise ambush a frontier road connecting to an enemy city we can march/barrage
    if (soon('march') || soon('barrage')) {
      for (const e of enemies) {
        const src = bestMarchSourceFor(b, e, 10);
        if (src) {
          return { kind: 'card', faction: 'P', sequence: seq, cardId: 'ambush', targetId: roadId(src.id, e.id) };
        }
      }
    }
  }

  // 3. Breach -> Barrage (ruin) on tier 2/3 enemy camp adjacent to us
  if (ready('breach') && soon('barrage')) {
    const highTier = enemies
      .filter((e) => e.tier >= 2 && hasAdjacentBarrageSource(b, e))
      .sort((a, z) => z.tier - a.tier || z.garrison - a.garrison)[0];
    if (highTier) return { kind: 'card', faction: 'P', sequence: seq, cardId: 'breach', targetId: highTier.id };
  }

  // 4. Surrender -> March (sweeping) on capturable enemy camp
  if (ready('surrender') && soon('march')) {
    for (const e of enemies.sort((a, z) => a.garrison - z.garrison)) {
      if ((e.surrenderUntil ?? 0) > b.gameMs && e.surrenderFaction === 'P') continue;
      const src = bestMarchSourceFor(b, e, 12);
      if (src && estimateEffectiveDamage(b, src, e, actor, true) >= e.garrison * 0.85) {
        return { kind: 'card', faction: 'P', sequence: seq, cardId: 'surrender', targetId: e.id };
      }
    }
  }

  // 5. Feint -> Barrage (firestorm) or Feint -> March (raid)
  if (ready('feint') && (soon('barrage') || soon('march'))) {
    const candidates = enemies
      .filter((e) => e.garrison >= 5 && (soon('barrage') ? hasAdjacentBarrageSource(b, e) : !!bestMarchSourceFor(b, e, 8)))
      .sort((a, z) => {
        const spreadDiff = (b.mapId === 'A05' ? spreadTargets(b, z).length - spreadTargets(b, a).length : 0);
        return spreadDiff || (soon('march') && !soon('barrage') ? a.garrison - z.garrison : z.garrison - a.garrison);
      });
    if (candidates[0]) {
      return { kind: 'card', faction: 'P', sequence: seq, cardId: 'feint', targetId: candidates[0].id };
    }
  }

  // 6. Barrage -> March (pierce) against fortified / wood enemy camp
  if (ready('barrage') && soon('march')) {
    const fortified = enemies
      .filter((e) => e.garrison >= 6 && hasAdjacentBarrageSource(b, e) && !!bestMarchSourceFor(b, e, 10))
      .sort((a, z) => {
        const aDef = Number(a.type === 'fort' || a.ability === 'wood');
        const zDef = Number(z.type === 'fort' || z.ability === 'wood');
        return zDef - aDef || z.garrison - a.garrison;
      })[0];
    if (fortified) return { kind: 'card', faction: 'P', sequence: seq, cardId: 'barrage', targetId: fortified.id };
  }

  // 7. Mobilize -> Supply (muster) boom on safe high-production camp
  if (ready('mobilize') && soon('supply')) {
    const safe = owned
      .filter((c) => c.feintUntil <= b.gameMs && incomingEnemyTroops(b, c, 6000) === 0 && campCapacity(c, actor, b) - c.garrison >= 8)
      .sort((a, z) => asNumber(productionRate(b, z, actor, b.gameMs)) - asNumber(productionRate(b, a, actor, b.gameMs)))[0];
    if (safe) return { kind: 'card', faction: 'P', sequence: seq, cardId: 'mobilize', targetId: safe.id };
  }

  // 8. For strategyBot in combo-eval mode: march -> recall (return) when home has moderate threat
  if (!aggressive && ready('march') && soon('recall')) {
    for (const c of owned) {
      if (c.garrison >= 16 && incomingEnemyTroops(b, c, 12000) > 0) {
        const adj = b.camps.find((t) => t.owner !== 'P' && connected(b, c.id, t.id));
        if (adj) {
          return { kind: 'dispatch', faction: 'P', sequence: seq, sourceId: c.id, targetId: adj.id, march: true };
        }
      }
    }
  }

  return null;
}

// ============================================================================
// 2. strategyBot — Regular player: understands counters, threats, and combos
// ============================================================================
function decideStrategyBot(b: Battle, rng: Rng): BattleAction | null {
  const actor = factionOf(b, 'P');
  if (!actor || actor.eliminated || b.status !== 'running') return null;
  const seq = nextSeq(b);
  const owned = ownedCamps(b);
  if (owned.length === 0) return null;

  // 1. Follow any active glowing combo hint immediately
  const follow = followLiveComboHint(b, actor);
  if (follow) return follow;

  // 2. Proactively set up 2-card combos
  const opener = initiateComboOpener(b, actor, false);
  if (opener) return opener;

  // 3. Defense: check threatened owned camps
  const threatened = owned
    .map((c) => ({ c, inc: incomingEnemyTroops(b, c, 7000), fr: incomingFriendlyTroops(b, c, 7000) }))
    .filter((x) => x.inc > x.c.garrison + x.fr)
    .sort((a, z) => (z.inc - z.c.garrison) - (a.inc - a.c.garrison));

  for (const { c } of threatened) {
    if (orderReady(b, actor, 'supply') && c.garrison < campCapacity(c, actor, b)) {
      return { kind: 'card', faction: 'P', sequence: seq, cardId: 'supply', targetId: c.id };
    }
    if (orderReady(b, actor, 'rampart') && c.feintUntil <= b.gameMs && (c.rampartUntil ?? 0) <= b.gameMs) {
      return { kind: 'card', faction: 'P', sequence: seq, cardId: 'rampart', targetId: c.id };
    }
    if (orderReady(b, actor, 'defection')) {
      const biggest = b.armies
        .filter((a) => a.targetId === c.id && !defectionReason(b, a.id, 'P') && a.remainingCount >= 6)
        .sort((a, z) => z.remainingCount - a.remainingCount)[0];
      if (biggest) return { kind: 'card', faction: 'P', sequence: seq, cardId: 'defection', targetId: biggest.id };
    }
    if (orderReady(b, actor, 'recall')) {
      const ret = b.armies.find((a) => a.sourceId === c.id && !recallReason(b, a.id, 'P'));
      if (ret) return { kind: 'card', faction: 'P', sequence: seq, cardId: 'recall', targetId: ret.id };
    }
    const helper = owned
      .filter((h) => h.id !== c.id && h.garrison >= 10 && connected(b, h.id, c.id) && incomingEnemyTroops(b, h, 5000) === 0)
      .sort((a, z) => z.garrison - a.garrison)[0];
    if (helper) {
      return {
        kind: 'dispatch',
        faction: 'P',
        sequence: seq,
        sourceId: helper.id,
        targetId: c.id,
        march: orderReady(b, actor, 'march'),
      };
    }
  }

  // 4. Standalone offensive / utility cards
  const enemies = enemyCamps(b);
  if (orderReady(b, actor, 'breach')) {
    const high = enemies.filter((e) => e.tier >= 2).sort((a, z) => z.tier - a.tier || z.garrison - a.garrison)[0];
    if (high) return { kind: 'card', faction: 'P', sequence: seq, cardId: 'breach', targetId: high.id };
  }
  if (orderReady(b, actor, 'defection')) {
    const bigArmy = b.armies
      .filter((a) => !defectionReason(b, a.id, 'P') && a.remainingCount >= 10)
      .sort((a, z) => z.remainingCount - a.remainingCount)[0];
    if (bigArmy) return { kind: 'card', faction: 'P', sequence: seq, cardId: 'defection', targetId: bigArmy.id };
  }
  if (orderReady(b, actor, 'barrage')) {
    const tgt = enemies
      .filter((e) => e.garrison >= 10 && hasAdjacentBarrageSource(b, e))
      .sort((a, z) => z.garrison - a.garrison)[0];
    if (tgt) return { kind: 'card', faction: 'P', sequence: seq, cardId: 'barrage', targetId: tgt.id };
  }
  if (orderReady(b, actor, 'feint')) {
    const tgt = enemies
      .filter((e) => e.feintUntil <= b.gameMs && e.garrison >= 8)
      .sort((a, z) => {
        const sp = b.mapId === 'A05' ? spreadTargets(b, z).length - spreadTargets(b, a).length : 0;
        return sp || z.garrison - a.garrison;
      })[0];
    if (tgt) return { kind: 'card', faction: 'P', sequence: seq, cardId: 'feint', targetId: tgt.id };
  }
  if (orderReady(b, actor, 'surrender')) {
    const tgt = enemies
      .filter((e) => {
        if ((e.surrenderUntil ?? 0) > b.gameMs && e.surrenderFaction === 'P') return false;
        const src = bestMarchSourceFor(b, e, 10);
        if (!src) return false;
        const heading = b.armies.filter((a) => a.faction === 'P' && a.targetId === e.id).reduce((sum, a) => sum + a.remainingCount, 0);
        const dmg = estimateEffectiveDamage(b, src, e, actor, orderReady(b, actor, 'march')) + heading;
        return dmg >= Math.max(4, e.garrison * 0.72);
      })
      .sort((a, z) => a.garrison - z.garrison)[0];
    if (tgt) return { kind: 'card', faction: 'P', sequence: seq, cardId: 'surrender', targetId: tgt.id };
  }
  if (orderReady(b, actor, 'recall')) {
    const defender = b.armies
      .filter((a) => !recallReason(b, a.id, 'P'))
      .find((a) => {
        const h = b.camps.find((c) => c.id === a.sourceId);
        if (!h) return false;
        return incomingEnemyTroops(b, h, 8000) > h.garrison * 0.65;
      });
    if (defender) return { kind: 'card', faction: 'P', sequence: seq, cardId: 'recall', targetId: defender.id };
  }
  if (orderReady(b, actor, 'ambush')) {
    const enemyArmy = b.armies
      .filter((a) => a.faction !== 'P' && a.remainingCount >= 6)
      .sort((a, z) => z.remainingCount - a.remainingCount)[0];
    if (enemyArmy) {
      return { kind: 'card', faction: 'P', sequence: seq, cardId: 'ambush', targetId: roadId(enemyArmy.sourceId, enemyArmy.targetId) };
    }
  }
  if (orderReady(b, actor, 'mobilize') && b.gameMs >= 10000) {
    const target = owned
      .filter((c) => c.feintUntil <= b.gameMs && campCapacity(c, actor, b) - c.garrison >= MOBILIZE.budget * 0.6)
      .sort((a, z) => z.garrison - a.garrison)[0];
    if (target) return { kind: 'card', faction: 'P', sequence: seq, cardId: 'mobilize', targetId: target.id };
  }

  // 5. Evaluate winnable attacks with basic troop-counter awareness
  let bestAttack: { action: BattleAction; score: number } | null = null;
  const latePush = b.gameMs >= 90_000;
  for (const s of owned) {
    if (s.garrison < 10 || incomingEnemyTroops(b, s, 5000) > s.garrison * 0.45) continue;
    const capRatio = s.garrison / Math.max(1, campCapacity(s, actor, b));
    for (const t of b.camps) {
      if (t.owner === 'P' || !connected(b, s.id, t.id)) continue;
      const alreadyHeading = b.armies
        .filter((a) => a.faction === 'P' && a.targetId === t.id)
        .reduce((sum, a) => sum + a.remainingCount, 0);
      const canMarch = orderReady(b, actor, 'march') && t.owner !== null;
      const dmg = estimateEffectiveDamage(b, s, t, actor, canMarch) + alreadyHeading;
      const margin = dmg - t.garrison;
      const pressureOk = capRatio >= (latePush ? 0.6 : 0.78) && dmg >= t.garrison * 0.55;
      if (margin < 1 && !pressureOk) continue;
      let score = campPriority(b, t) + margin * 2.5 - distance(s, t) * 0.08;
      if (t.owner === null) score += 20;
      // Basic counter awareness
      if (s.type === 'relay' && t.type === 'archery') score += 12;
      if (s.type === 'relay' && t.type === 'fort') score -= 14;
      score += rng() * 3; // slight tie-breaking noise
      if (!bestAttack || score > bestAttack.score) {
        bestAttack = {
          score,
          action: { kind: 'dispatch', faction: 'P', sequence: seq, sourceId: s.id, targetId: t.id, march: canMarch },
        };
      }
    }
  }
  if (bestAttack) return bestAttack.action;

  // 6. Upgrade safe camp
  const upgradeTarget = owned
    .filter((c) => {
      if (c.tier >= 3 || incomingEnemyTroops(b, c, 6000) > 0) return false;
      const rule = upgradeRule(b, c, actor);
      return c.garrison >= rule.threshold + 4;
    })
    .sort((a, z) => a.tier - z.tier || z.garrison - a.garrison)[0];
  if (upgradeTarget) return { kind: 'upgrade', faction: 'P', sequence: seq, targetId: upgradeTarget.id };

  // 7. Rear-to-front transfer
  for (const s of owned) {
    if (s.garrison < campCapacity(s, actor, b) * 0.55) continue;
    const hasEnemyNeighbor = neighbors(b, s.id).some((nid) => b.camps.find((c) => c.id === nid)?.owner !== 'P');
    if (hasEnemyNeighbor) continue;
    const front = owned
      .filter((t) => connected(b, s.id, t.id) && t.garrison < campCapacity(t, actor, b) * 0.85)
      .sort((a, z) => a.garrison - z.garrison)[0];
    if (front) {
      return { kind: 'dispatch', faction: 'P', sequence: seq, sourceId: s.id, targetId: front.id, march: false };
    }
  }

  return null;
}

// ============================================================================
// 3. optimalBot — High-skill player: EV-maximizing tempo, micro, and combos
// ============================================================================
function decideOptimalBot(b: Battle, _rng: Rng): BattleAction | null {
  const actor = factionOf(b, 'P');
  if (!actor || actor.eliminated || b.status !== 'running') return null;
  const seq = nextSeq(b);
  const owned = ownedCamps(b);
  if (owned.length === 0) return null;

  // 1. Always finish live combo windows immediately when profitable
  const follow = followLiveComboHint(b, actor);
  if (follow) return follow;

  // 2. Exact threat defense (save cities about to fall with minimum wasted resources)
  const threats = owned
    .map((c) => {
      const inc = incomingEnemyTroops(b, c, 7500);
      const fr = incomingFriendlyTroops(b, c, 7500);
      const mult = defenseMultiplier(b, c, (c.rampartUntil ?? 0) > b.gameMs, c.garrison);
      const effInc = Math.floor((inc * mult) / 10000);
      return { c, inc, effInc, deficit: effInc - (c.garrison + fr) };
    })
    .filter((x) => x.inc > 0 && x.deficit >= -1)
    .sort((a, z) => z.deficit - a.deficit || campPriority(b, z.c) - campPriority(b, a.c));

  for (const t of threats) {
    const { c } = t;
    // Best defense combo: supply -> rampart if both ready and enemy wave is large
    if (
      orderReady(b, actor, 'supply') &&
      orderReady(b, actor, 'rampart') &&
      c.feintUntil <= b.gameMs &&
      (c.rampartUntil ?? 0) <= b.gameMs &&
      c.garrison < campCapacity(c, actor, b) &&
      t.inc >= 12
    ) {
      return { kind: 'card', faction: 'P', sequence: seq, cardId: 'supply', targetId: c.id };
    }
    // Defection on a huge incoming enemy column swings both defense AND counter-attack!
    if (orderReady(b, actor, 'defection')) {
      const huge = b.armies
        .filter((a) => a.targetId === c.id && !defectionReason(b, a.id, 'P') && a.remainingCount >= 8)
        .sort((a, z) => z.remainingCount - a.remainingCount)[0];
      if (huge) return { kind: 'card', faction: 'P', sequence: seq, cardId: 'defection', targetId: huge.id };
    }
    if (orderReady(b, actor, 'rampart') && c.feintUntil <= b.gameMs && (c.rampartUntil ?? 0) <= b.gameMs) {
      const wallMult = defenseMultiplier(b, c, true, c.garrison);
      const saved = t.effInc - Math.floor((t.inc * wallMult) / 10000);
      if (saved >= 4 || t.deficit >= 0) {
        return { kind: 'card', faction: 'P', sequence: seq, cardId: 'rampart', targetId: c.id };
      }
    }
    if (orderReady(b, actor, 'supply') && c.garrison < campCapacity(c, actor, b)) {
      return { kind: 'card', faction: 'P', sequence: seq, cardId: 'supply', targetId: c.id };
    }
    if (orderReady(b, actor, 'recall')) {
      const ret = b.armies
        .filter((a) => a.sourceId === c.id && !recallReason(b, a.id, 'P'))
        .sort((a, z) => z.remainingCount - a.remainingCount)[0];
      if (ret) return { kind: 'card', faction: 'P', sequence: seq, cardId: 'recall', targetId: ret.id };
    }
    // Adjacent reinforcement that arrives in time
    const earliestEnemy = Math.min(
      ...b.armies.filter((a) => a.targetId === c.id && a.faction !== 'P').map((a) => a.arrivalAtMs),
    );
    const helper = owned
      .filter((h) => h.id !== c.id && h.garrison >= 8 && connected(b, h.id, c.id) && incomingEnemyTroops(b, h, 5000) === 0)
      .map((h) => {
        const useM = orderReady(b, actor, 'march');
        const eta = b.gameMs + travelTime(h, c, movementSpeed(b, h, actor, useM, c.id));
        return { h, useM, eta };
      })
      .filter((x) => x.eta <= earliestEnemy + 1500)
      .sort((a, z) => z.h.garrison - a.h.garrison)[0];
    if (helper) {
      return {
        kind: 'dispatch',
        faction: 'P',
        sequence: seq,
        sourceId: helper.h.id,
        targetId: c.id,
        march: helper.useM,
      };
    }
  }

  // 3. High-EV combo openers
  const opener = initiateComboOpener(b, actor, true);
  if (opener) return opener;

  // 4. Highest-EV standalone strategy card
  const enemies = enemyCamps(b);
  let bestCard: { action: BattleAction; ev: number } | null = null;
  const considerCard = (action: BattleAction, ev: number) => {
    if (ev > (bestCard?.ev ?? 10)) bestCard = { action, ev };
  };

  if (orderReady(b, actor, 'breach')) {
    for (const e of enemies) {
      if (e.tier < 2) continue;
      const newCap = e.tier === 3 ? 90 : 50;
      const dispersed = Math.max(0, e.garrison - newCap);
      considerCard(
        { kind: 'card', faction: 'P', sequence: seq, cardId: 'breach', targetId: e.id },
        dispersed * 1.5 + (e.tier === 3 ? 22 : 12),
      );
    }
  }
  if (orderReady(b, actor, 'defection')) {
    for (const a of b.armies) {
      if (defectionReason(b, a.id, 'P')) continue;
      const conv = Math.min(a.remainingCount, Math.min(DEFECTION.maximum, Math.ceil((a.remainingCount * DEFECTION.percent) / 100)));
      // Swing is 2x converted (enemy loses conv, we gain conv marching back)
      considerCard({ kind: 'card', faction: 'P', sequence: seq, cardId: 'defection', targetId: a.id }, conv * 2.4);
    }
  }
  if (orderReady(b, actor, 'barrage')) {
    for (const e of enemies) {
      if (e.garrison < 6 || !hasAdjacentBarrageSource(b, e)) continue;
      const loss = barrageLoss(b, e.garrison);
      considerCard(
        { kind: 'card', faction: 'P', sequence: seq, cardId: 'barrage', targetId: e.id },
        loss * 1.6 + (e.garrison - loss <= 6 ? 10 : 0),
      );
    }
  }
  if (orderReady(b, actor, 'feint')) {
    for (const e of enemies) {
      if (e.feintUntil > b.gameMs) continue;
      const spread = b.mapId === 'A05' ? spreadTargets(b, e).length : 0;
      const rate = asNumber(productionRate(b, e, factionOf(b, e.owner), b.gameMs));
      const ev = 7 + rate * 7 + spread * 16 + ((e.rampartUntil ?? 0) > b.gameMs ? 12 : 0);
      considerCard({ kind: 'card', faction: 'P', sequence: seq, cardId: 'feint', targetId: e.id }, ev);
    }
  }
  if (orderReady(b, actor, 'surrender')) {
    for (const e of enemies) {
      if ((e.surrenderUntil ?? 0) > b.gameMs && e.surrenderFaction === 'P') continue;
      const src = bestMarchSourceFor(b, e, 12);
      if (!src) continue;
      const dmg = estimateEffectiveDamage(b, src, e, actor, orderReady(b, actor, 'march'));
      if (dmg > e.garrison) {
        const gained = Math.min(SURRENDER.maximum, Math.ceil((e.garrison * SURRENDER.percent) / 100));
        considerCard({ kind: 'card', faction: 'P', sequence: seq, cardId: 'surrender', targetId: e.id }, gained * 2.0 + 6);
      }
    }
  }
  if (orderReady(b, actor, 'mobilize')) {
    const bestProd = owned
      .filter((c) => c.feintUntil <= b.gameMs && incomingEnemyTroops(b, c, 6000) === 0 && campCapacity(c, actor, b) - c.garrison >= 10)
      .sort((a, z) => asNumber(productionRate(b, z, actor, b.gameMs)) - asNumber(productionRate(b, a, actor, b.gameMs)))[0];
    if (bestProd) {
      considerCard({ kind: 'card', faction: 'P', sequence: seq, cardId: 'mobilize', targetId: bestProd.id }, MOBILIZE.budget * 1.05);
    }
  }
  if (orderReady(b, actor, 'supply')) {
    const frontNeed = owned
      .filter((c) => campCapacity(c, actor, b) - c.garrison >= SUPPLY_CAP && neighbors(b, c.id).some((id) => b.camps.find((x) => x.id === id)?.owner !== 'P'))
      .sort((a, z) => a.garrison - z.garrison)[0];
    if (frontNeed) {
      considerCard({ kind: 'card', faction: 'P', sequence: seq, cardId: 'supply', targetId: frontNeed.id }, SUPPLY_CAP * 1.15);
    }
  }

  // 5. Evaluate all attacks (including guaranteed captures & fast opening expansion)
  let bestAttack: { action: BattleAction; score: number } | null = null;
  const safeSources = owned.filter((c) => {
    const inc = incomingEnemyTroops(b, c, 6500);
    const reserve = Math.ceil(c.garrison / 2);
    return c.garrison >= 8 && reserve >= inc + 2;
  });

  for (const s of safeSources) {
    for (const t of b.camps) {
      if (t.owner === 'P' || !connected(b, s.id, t.id)) continue;
      const alreadyHeading = b.armies
        .filter((a) => a.faction === 'P' && a.targetId === t.id)
        .reduce((sum, a) => sum + a.remainingCount, 0);
      const useMarch = orderReady(b, actor, 'march') && t.owner !== null;
      const etaMs = travelTime(s, t, movementSpeed(b, s, actor, useMarch, t.id));
      const enemyRate = t.owner ? asNumber(productionRate(b, t, factionOf(b, t.owner), b.gameMs)) : 0;
      const expectedDef = t.garrison + Math.floor((enemyRate * etaMs) / 1000);
      const dmg = estimateEffectiveDamage(b, s, t, actor, useMarch) + alreadyHeading;
      const margin = dmg - expectedDef;

      const capFull = s.garrison >= campCapacity(s, actor, b) * 0.85;
      if (margin < 1 && !(capFull && t.owner !== null && dmg >= expectedDef * 0.55)) continue;

      let score = campPriority(b, t) + (margin >= 1 ? 50 + Math.min(25, margin * 2) : -20);
      if (t.owner === null) score += b.gameMs < 25000 ? 40 : 15;
      if (s.type === 'relay' && t.type === 'archery') score += 14;
      if (s.type === 'relay' && t.type === 'fort') score -= 12;
      score -= (etaMs / 1000) * 3.5;

      if (!bestAttack || score > bestAttack.score) {
        bestAttack = {
          score,
          action: { kind: 'dispatch', faction: 'P', sequence: seq, sourceId: s.id, targetId: t.id, march: useMarch },
        };
      }
    }
  }

  // Prefer decisive capture over low-EV utility cards; prefer high-EV cards (>= 20) first
  if (bestCard && bestCard.ev >= 20) return bestCard.action;
  if (bestAttack && bestAttack.score >= 55) return bestAttack.action;
  if (bestCard) return bestCard.action;
  if (bestAttack) return bestAttack.action;

  // 6. Optimal upgrades on safe high-production camps
  const upgradeTarget = owned
    .filter((c) => {
      if (c.tier >= 3 || incomingEnemyTroops(b, c, 7000) > 0) return false;
      const rule = upgradeRule(b, c, actor);
      return c.garrison >= rule.threshold && c.garrison - rule.cost >= 8;
    })
    .sort((a, z) => {
      const ra = asNumber(productionRate(b, a, actor, b.gameMs));
      const rz = asNumber(productionRate(b, z, actor, b.gameMs));
      return rz - ra || a.tier - z.tier;
    })[0];
  if (upgradeTarget) return { kind: 'upgrade', faction: 'P', sequence: seq, targetId: upgradeTarget.id };

  // 7. Rear-to-front troop pipeline using BFS hop distance to nearest non-owned camp
  const distToFront = new Map<string, number>();
  const q: string[] = [];
  for (const c of b.camps) {
    if (c.owner !== 'P') {
      distToFront.set(c.id, 0);
      q.push(c.id);
    }
  }
  for (let i = 0; i < q.length; i++) {
    const cur = q[i]!;
    const d = distToFront.get(cur)!;
    for (const nb of neighbors(b, cur)) {
      if (!distToFront.has(nb)) {
        distToFront.set(nb, d + 1);
        q.push(nb);
      }
    }
  }

  let bestTransfer: { action: BattleAction; score: number } | null = null;
  for (const s of safeSources) {
    const ds = distToFront.get(s.id) ?? 99;
    if (ds <= 1 || s.garrison < campCapacity(s, actor, b) * 0.45) continue;
    for (const t of owned) {
      if (!connected(b, s.id, t.id)) continue;
      const dt = distToFront.get(t.id) ?? 99;
      if (dt >= ds) continue;
      const capT = campCapacity(t, actor, b);
      if (t.garrison + Math.floor(s.garrison / 2) > capT) continue;
      const score = (ds - dt) * 20 + s.garrison - t.garrison * 0.3;
      if (!bestTransfer || score > bestTransfer.score) {
        bestTransfer = {
          score,
          action: { kind: 'dispatch', faction: 'P', sequence: seq, sourceId: s.id, targetId: t.id, march: false },
        };
      }
    }
  }
  if (bestTransfer) return bestTransfer.action;

  return null;
}

export function chooseBotAction(kind: BotKind, b: Battle, rng: Rng): BattleAction | null {
  if (kind === 'randomBot') return decideRandomBot(b, rng);
  if (kind === 'strategyBot') return decideStrategyBot(b, rng);
  return decideOptimalBot(b, rng);
}

/** Ensures every combo recipe ID is accounted for in reporting. */
export const TRACKED_COMBO_IDS = [...COMBO_RECIPES.map((r) => r.id), 'relief'] as const;
