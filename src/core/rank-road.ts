import { commanderProgress } from './progress.ts';

export interface RankRewardMilestone {
  level: number;
  title: string;
  chestName: string;
  shards: number;
  bonusMerit: number;
  highlight: string;
}

/**
 * Lv.1 -> Lv.10 claimable Commander Rank Road milestones.
 * Gives every level-up a clear, manual "领赏开箱" ceremony and connects directly to Strategy Shards.
 */
export const RANK_ROAD_REWARDS: readonly RankRewardMilestone[] = [
  { level: 1, title: '新卒启程', chestName: '初阵军饷箱', shards: 30, bonusMerit: 10, highlight: '开箱必得首次抽策碎片' },
  { level: 2, title: '伍长立功', chestName: '赤焰赏赐箱', shards: 30, bonusMerit: 15, highlight: '解锁赤焰军旗 + 碎片 ×30' },
  { level: 3, title: '什长破营', chestName: '精锐军饷箱', shards: 35, bonusMerit: 20, highlight: '解锁赤焰皮肤 + 碎片 ×35' },
  { level: 4, title: '百夫领兵', chestName: '银鳞虎符箱', shards: 40, bonusMerit: 25, highlight: '解锁白虎帅旗 + 碎片 ×40' },
  { level: 5, title: '校尉定边', chestName: '校尉点将箱', shards: 45, bonusMerit: 30, highlight: '解锁银鳞皮肤 + 碎片 ×45' },
  { level: 6, title: '偏将镇关', chestName: '玄武重赏箱', shards: 50, bonusMerit: 35, highlight: '解锁玄武大旗 + 碎片 ×50' },
  { level: 7, title: '裨将克敌', chestName: '玄甲秘策箱', shards: 55, bonusMerit: 40, highlight: '解锁玄甲皮肤 + 碎片 ×55' },
  { level: 8, title: '中郎扬威', chestName: '朱雀御赐箱', shards: 60, bonusMerit: 45, highlight: '解锁朱雀军旗 + 碎片 ×60' },
  { level: 9, title: '镇军大将', chestName: '天威玉玺箱', shards: 70, bonusMerit: 50, highlight: '解锁神将战力冲刺礼' },
  { level: 10, title: '一品大都督', chestName: '金龙镇国宝匣', shards: 100, bonusMerit: 0, highlight: '解锁金龙全套外观 + 100 碎片' },
] as const;

export function claimableRankLevels(highestRankPoints: number, claimed: readonly number[] = []): number[] {
  const level = commanderProgress(highestRankPoints).level;
  const done = new Set(claimed);
  return RANK_ROAD_REWARDS
    .filter(item => item.level <= level && !done.has(item.level))
    .map(item => item.level);
}

export function rankMilestone(level: number): RankRewardMilestone | undefined {
  return RANK_ROAD_REWARDS.find(item => item.level === level);
}
