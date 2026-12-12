import {weeklyRates,type WeeklyHonors} from '../core/weekly-honors.ts';

export function weeklyHonorsBody(r:WeeklyHonors):string{
  const best=r.best?`最佳战绩：${r.best.won?'独立冠军':`第 ${r.best.rank} 名`}，${r.best.camps} 城／${r.best.troops} 兵。`:'最佳战绩：旧档未记录完整战报。';
  const total=BigInt(r.passiveLevels.farming)+BigInt(r.passiveLevels.logistics)+BigInt(r.passiveLevels.fortification);
  const rates=weeklyRates(r.version);
  return `归档周：${r.weekId}。\n${best}\n该周冠军：${r.champions} 次。\n屯田 ${r.passiveLevels.farming}／神速 ${r.passiveLevels.logistics}／扩军 ${r.passiveLevels.fortification} · 共 ${total} 层。\n折算：每冠 ${rates.meritPerWin}／每层 ${rates.meritPerLayer} 军功。\n每周封顶 ${rates.maximumMerit} 军功。${r.appliedMerit<r.requestedMerit?'已达军功记录上限，超出部分不入账。':''}\n军功永久保留，军旗进度跨周累计。\n新周兵法从零起步。`;
}
