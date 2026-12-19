import type { ActiveCardId } from './types.ts';

export type StrategyRarity = 'purple' | 'orange' | 'red';

export interface StrategyGrowthSpec {
  id: ActiveCardId;
  rarity: StrategyRarity;
  rarityLabel: string;
  color: string;
  starBonusLabel: string;
  maxStarPerk: string;
}

export const CHEST_DRAW_COST = 30;
export const MAX_STRATEGY_STAR = 5;

export const STRATEGY_GROWTH: Record<ActiveCardId, StrategyGrowthSpec> = {
  march: { id: 'march', rarity: 'purple', rarityLabel: '精锐', color: '#C59BFF', starBonusLabel: '每星冷却 -4%', maxStarPerk: '5★ 疾行无阻' },
  supply: { id: 'supply', rarity: 'purple', rarityLabel: '精锐', color: '#C59BFF', starBonusLabel: '每星冷却 -4%', maxStarPerk: '5★ 千里粮秣' },
  rampart: { id: 'rampart', rarity: 'purple', rarityLabel: '精锐', color: '#C59BFF', starBonusLabel: '每星冷却 -4%', maxStarPerk: '5★ 铜墙铁壁' },
  mobilize: { id: 'mobilize', rarity: 'purple', rarityLabel: '精锐', color: '#C59BFF', starBonusLabel: '每星冷却 -4%', maxStarPerk: '5★ 全民皆兵' },
  barrage: { id: 'barrage', rarity: 'orange', rarityLabel: '名策', color: '#FFB85C', starBonusLabel: '每星冷却 -5%', maxStarPerk: '5★ 万箭穿心' },
  feint: { id: 'feint', rarity: 'orange', rarityLabel: '名策', color: '#FFB85C', starBonusLabel: '每星冷却 -5%', maxStarPerk: '5★ 火海连营' },
  ambush: { id: 'ambush', rarity: 'red', rarityLabel: '绝技', color: '#FF6E54', starBonusLabel: '每星冷却 -6%', maxStarPerk: '5★ 十面埋伏' },
  recall: { id: 'recall', rarity: 'red', rarityLabel: '绝技', color: '#FF6E54', starBonusLabel: '每星冷却 -6%', maxStarPerk: '5★ 神兵回师' },
};

export const DRAW_POOL: readonly ActiveCardId[] = ['march', 'supply', 'rampart', 'mobilize', 'barrage', 'feint', 'ambush', 'recall'];

export function strategyStar(stars: Partial<Record<ActiveCardId, number>> | undefined, id: ActiveCardId): number {
  const n = stars?.[id] ?? 1;
  return Math.max(1, Math.min(MAX_STRATEGY_STAR, Math.floor(n)));
}

/** Permanent star cooldown discount applied in non-fair formal/daily battles (up to -24% at 5★). */
export function starCooldownMultiplier(stars: Partial<Record<ActiveCardId, number>> | undefined, id: ActiveCardId, fair = false): number {
  if (fair) return 1;
  const s = strategyStar(stars, id);
  if (s <= 1) return 1;
  const step = STRATEGY_GROWTH[id].rarity === 'red' ? 0.06 : STRATEGY_GROWTH[id].rarity === 'orange' ? 0.05 : 0.04;
  return Math.max(0.72, 1 - (s - 1) * step);
}

/** Deterministic chest draw for 聚贤抽策. Favors unmaxed cards and unlocks red strategies early! */
export function rollStrategyChest(
  stars: Partial<Record<ActiveCardId, number>> | undefined,
  unlocked: readonly ActiveCardId[],
  random: () => number = Math.random,
): { cardId: ActiveCardId; newStar: number; newlyUnlocked: boolean; overflowShards: number } {
  const locked = DRAW_POOL.filter(id => !unlocked.includes(id));
  const r = Math.max(0, Math.min(0.999999, random()));
  // 45% chance to directly unlock a locked red strategy if any remain, creating strong excitement!
  if (locked.length && r < 0.45) {
    const pick = locked[Math.floor((r / 0.45) * locked.length) % locked.length]!;
    return { cardId: pick, newStar: Math.max(1, strategyStar(stars, pick)), newlyUnlocked: true, overflowShards: 0 };
  }
  const candidates = DRAW_POOL.filter(id => strategyStar(stars, id) < MAX_STRATEGY_STAR);
  const pool = candidates.length ? candidates : DRAW_POOL;
  const pick = pool[Math.floor(r * pool.length) % pool.length]!;
  const current = strategyStar(stars, pick);
  const newlyUnlocked = !unlocked.includes(pick);
  if (newlyUnlocked) {
    return { cardId: pick, newStar: 1, newlyUnlocked: true, overflowShards: 0 };
  }
  if (current < MAX_STRATEGY_STAR) {
    return { cardId: pick, newStar: current + 1, newlyUnlocked: false, overflowShards: 0 };
  }
  return { cardId: pick, newStar: MAX_STRATEGY_STAR, newlyUnlocked: false, overflowShards: 15 };
}
