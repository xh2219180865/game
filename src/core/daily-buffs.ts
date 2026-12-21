export type DailyBuffId = 'prod' | 'speed' | 'guard' | 'strike' | 'cooldown' | 'spoils' | 'thrift' | 'granary' | 'ordnance';

export const DAILY_BUFF_IDS: readonly DailyBuffId[] = ['prod', 'speed', 'guard', 'strike', 'cooldown', 'spoils', 'thrift', 'granary', 'ordnance'];
export const MAX_DAILY_BUFF_STACKS = 5;

export interface DailyBuffMeta {
  id: DailyBuffId;
  name: string;
  badge: string;
  perStack: number;
  sign: '+' | '-';
  unit?: string;
  accent: string;
  role: string;
  description: string;
}

export const DAILY_BUFFS: Record<DailyBuffId, DailyBuffMeta> = {
  prod: {
    id: 'prod',
    name: '休养生息',
    badge: '产兵',
    perStack: 5,
    sign: '+',
    accent: '#82B86B',
    role: '产兵+5%/层',
    description: '己方城池自然产兵速度每层 +5%（至多 5 层，+25%）。',
  },
  speed: {
    id: 'speed',
    name: '长驱直入',
    badge: '移速',
    perStack: 4,
    sign: '+',
    accent: '#6DB6D6',
    role: '移速+4%/层',
    description: '己方部队行军移速每层 +4%（至多 5 层，+20%）。',
  },
  guard: {
    id: 'guard',
    name: '以逸待劳',
    badge: '减伤',
    perStack: 4,
    sign: '+',
    accent: '#D4A857',
    role: '减伤+4%/层',
    description: '己方城池驻军守城减伤每层 +4%（至多 5 层，+20%，总减伤仍受上限约束）。',
  },
  strike: {
    id: 'strike',
    name: '破釜沉舟',
    badge: '增伤',
    perStack: 5,
    sign: '+',
    accent: '#DF7A57',
    role: '增伤+5%/层',
    description: '己方部队攻城净兵力伤害每层 +5%（至多 5 层，+25%）。',
  },
  cooldown: {
    id: 'cooldown',
    name: '运筹帷幄',
    badge: '冷却',
    perStack: 4,
    sign: '-',
    accent: '#B596D8',
    role: '冷却-4%/层',
    description: '己方主动策略冷却时间每层 -4%（至多 5 层，-20%）。',
  },
  spoils: {
    id: 'spoils',
    name: '以战养战',
    badge: '破城',
    perStack: 2,
    sign: '+',
    unit: '兵',
    accent: '#E2975E',
    role: '破城+2兵/层',
    description: '己方每攻破一座城池，新占城池额外进驻 2 兵（至多 5 层，+10 兵）。',
  },
  thrift: {
    id: 'thrift',
    name: '富国强兵',
    badge: '省耗',
    perStack: 6,
    sign: '-',
    accent: '#7EC4A8',
    role: '升级-6%耗/层',
    description: '己方城池升级消耗的兵力每层 -6%（至多 5 层，-30%）。',
  },
  granary: {
    id: 'granary',
    name: '囤粮聚兵',
    badge: '上限',
    perStack: 6,
    sign: '+',
    accent: '#C9B46B',
    role: '上限+6%/层',
    description: '己方城池兵力容量上限每层 +6%（至多 5 层，+30%）。',
  },
  ordnance: {
    id: 'ordnance',
    name: '兵精械利',
    badge: '城防',
    perStack: 8,
    sign: '-',
    accent: '#9EB7D4',
    role: '城防间隔-8%/层',
    description: '己方箭塔、投石车与猛火油攻击间隔每层 -8%（至多 5 层，-40%）。',
  },
};

export interface DailyBuffState {
  dayKey: string;
  stacks: Partial<Record<DailyBuffId, number>>;
}

export function isDailyBuffId(value: unknown): value is DailyBuffId {
  return typeof value === 'string' && DAILY_BUFF_IDS.includes(value as DailyBuffId);
}

/** Local calendar date key (YYYY-MM-DD), resetting strictly at local midnight 00:00. */
export function localDayKey(ms: number): string {
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function validDayKey(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

export function normalizeDailyBuffs(
  stacks: Partial<Record<DailyBuffId, number>> | undefined,
): Partial<Record<DailyBuffId, number>> {
  const out: Partial<Record<DailyBuffId, number>> = {};
  if (!stacks) return out;
  for (const id of DAILY_BUFF_IDS) {
    const n = stacks[id];
    if (typeof n === 'number' && Number.isSafeInteger(n) && n > 0) {
      out[id] = Math.min(MAX_DAILY_BUFF_STACKS, n);
    }
  }
  return out;
}

export function activeDailyBuffs(
  state: DailyBuffState | undefined,
  now: number,
): Partial<Record<DailyBuffId, number>> {
  if (!state || state.dayKey !== localDayKey(now)) return {};
  return normalizeDailyBuffs(state.stacks);
}

export function dailyBuffStacks(
  buffs: Partial<Record<DailyBuffId, number>> | undefined,
  id: DailyBuffId,
): number {
  const n = buffs?.[id] ?? 0;
  return n > 0 ? Math.min(MAX_DAILY_BUFF_STACKS, Math.floor(n)) : 0;
}

export function dailyBuffBonus(
  buffs: Partial<Record<DailyBuffId, number>> | undefined,
  id: DailyBuffId,
): number {
  return dailyBuffStacks(buffs, id) * DAILY_BUFFS[id].perStack;
}

export function formatDailyBuffBonus(id: DailyBuffId, stacks: number): string {
  const meta = DAILY_BUFFS[id];
  return `${meta.badge} ${meta.sign}${stacks * meta.perStack}${meta.unit ?? '%'}`;
}
