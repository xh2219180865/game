import { CHIBI } from '../../src/core/chibi.ts';
import {
  battlefield,
  GUANDU,
  HULAO,
  seededRandom,
  TEMPLATE_MAPS,
  type SideCount,
} from '../../src/core/topology.ts';
import type { MapId, MatchPool, TopologySpec } from '../../src/core/types.ts';

const VARIANT_SALT = 0x51a7c59e;

export type NewMapVariantId =
  | 'hourglass-7'
  | 'twin-bridges-8'
  | 'staggered-bastions-9'
  | 'tri-citadel-9'
  | 'trident-rush-10'
  | 'concentric-12'
  | 'quadrant-fords-10';

export interface ScenarioDef {
  id: string;
  label: string;
  category: 'pool' | 'campaign' | 'new-map';
  sides: number;
  pool?: MatchPool;
  variant?: NewMapVariantId;
  /** Deterministically builds the (mapId, topology) pair for gameIndex (0..N-1). */
  build: (gameIndex: number) => { mapId: MapId; topology: TopologySpec; seed: number };
}

/** Mirrors the exact variant selection roll in src/core/topology.ts (standardMap). */
export function classifyV12Variant(sides: SideCount, seed: number, pool: MatchPool): string {
  const roll = seededRandom((seed ^ VARIANT_SALT) >>> 0)();
  const relaxed = pool === 'relaxed';
  const challenge = pool === 'challenge';
  const list =
    sides === 2
      ? relaxed
        ? (['classic-1', 'classic-2', 'hourglass-7', 'twin-bridges-8'] as const)
        : (['classic-1', 'classic-2', 'classic-3', 'hourglass-7', 'twin-bridges-8', 'staggered-bastions-9'] as const)
      : sides === 3
        ? relaxed
          ? (['classic-ring', 'tri-citadel-9'] as const)
          : challenge
            ? (['classic-hub', 'trident-rush-10', 'tri-citadel-9'] as const)
            : (['classic-hub', 'classic-ring', 'trident-rush-10', 'tri-citadel-9'] as const)
        : relaxed
          ? (['classic-hub', 'quadrant-fords-10'] as const)
          : (['classic-hub', 'classic-grid', 'concentric-12', 'quadrant-fords-10'] as const);
  return list[Math.floor(roll * list.length)]!;
}

const seedCache = new Map<string, number[]>();

/** Pre-finds `count` deterministic seeds that generate the exact requested v12 variant. */
export function seedsForVariant(sides: SideCount, pool: MatchPool, variant: NewMapVariantId, count: number): number[] {
  const key = `${sides}:${pool}:${variant}`;
  let list = seedCache.get(key);
  if (!list) {
    list = [];
    seedCache.set(key, list);
  }
  let candidate = list.length ? list[list.length - 1]! + 1 : 10000;
  while (list.length < count) {
    if (classifyV12Variant(sides, candidate, pool) === variant) {
      list.push(candidate);
    }
    candidate++;
  }
  return list;
}

function poolScenario(id: string, label: string, sides: SideCount, pool: MatchPool, baseSeed: number): ScenarioDef {
  return {
    id,
    label,
    category: 'pool',
    sides,
    pool,
    build: (i) => {
      const seed = (baseSeed + i * 17) >>> 0;
      const topology = battlefield(sides, seed, pool);
      return { mapId: TEMPLATE_MAPS[topology.template], topology, seed };
    },
  };
}

function newMapScenario(
  variant: NewMapVariantId,
  label: string,
  sides: SideCount,
  pool: MatchPool = 'standard',
): ScenarioDef {
  return {
    id: `map:${variant}`,
    label,
    category: 'new-map',
    sides,
    pool,
    variant,
    build: (i) => {
      const seeds = seedsForVariant(sides, pool, variant, i + 1);
      const seed = seeds[i]!;
      const topology = battlefield(sides, seed, pool);
      return { mapId: TEMPLATE_MAPS[topology.template], topology, seed };
    },
  };
}

export const POOL_SCENARIOS: readonly ScenarioDef[] = [
  poolScenario('pool:2P-relaxed', '2P 轻松池（新手双雄）', 2, 'relaxed', 1000),
  poolScenario('pool:2P-standard', '2P 标准池（双雄对决）', 2, 'standard', 2000),
  poolScenario('pool:2P-challenge', '2P 挑战池（双雄高难）', 2, 'challenge', 3000),
  poolScenario('pool:3P-relaxed', '3P 轻松池（三方初阶）', 3, 'relaxed', 4000),
  poolScenario('pool:3P-standard', '3P 标准池（三方鼎立）', 3, 'standard', 5000),
  poolScenario('pool:3P-challenge', '3P 挑战池（三方高难）', 3, 'challenge', 6000),
  poolScenario('pool:4P-standard', '4P 标准池（四方混战）', 4, 'standard', 7000),
  poolScenario('pool:4P-challenge', '4P 挑战池（四方高难）', 4, 'challenge', 8000),
];

export const CAMPAIGN_SCENARIOS: readonly ScenarioDef[] = [
  {
    id: 'campaign:A04',
    label: '名战 · 官渡之战 (A04)',
    category: 'campaign',
    sides: 4,
    build: (i) => ({ mapId: 'A04', topology: { ...GUANDU }, seed: 404 + i }),
  },
  {
    id: 'campaign:A05',
    label: '名战 · 赤壁之战 (A05)',
    category: 'campaign',
    sides: 4,
    build: (i) => ({ mapId: 'A05', topology: { ...CHIBI }, seed: 505 + i }),
  },
  {
    id: 'campaign:A06',
    label: '名战 · 虎牢关 (A06)',
    category: 'campaign',
    sides: 4,
    build: (i) => ({ mapId: 'A06', topology: { ...HULAO }, seed: 606 + i }),
  },
];

export const NEW_MAP_SCENARIOS: readonly ScenarioDef[] = [
  newMapScenario('hourglass-7', '新图(2P) · 狭关夺隘', 2, 'standard'),
  newMapScenario('twin-bridges-8', '新图(2P) · 双桥争渡', 2, 'standard'),
  newMapScenario('staggered-bastions-9', '新图(2P) · 错位烽燧', 2, 'standard'),
  newMapScenario('tri-citadel-9', '新图(3P) · 品字孤岛', 3, 'standard'),
  newMapScenario('trident-rush-10', '新图(3P) · 三叉快攻', 3, 'standard'),
  newMapScenario('concentric-12', '新图(4P) · 回字内城', 4, 'standard'),
  newMapScenario('quadrant-fords-10', '新图(4P) · 四象限割据', 4, 'standard'),
];

export const ALL_SCENARIOS: readonly ScenarioDef[] = [
  ...POOL_SCENARIOS,
  ...CAMPAIGN_SCENARIOS,
  ...NEW_MAP_SCENARIOS,
];

export function scenarioById(id: string): ScenarioDef {
  const found = ALL_SCENARIOS.find((s) => s.id === id);
  if (!found) throw new Error(`Unknown scenario: ${id}`);
  return found;
}
