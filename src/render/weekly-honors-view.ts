import {ALL_PASSIVE_IDS,CARDS} from '../core/progress.ts';
import {STARTER_WINS,totalPassiveLayers,weeklyRates,type WeeklyHonors} from '../core/weekly-honors.ts';

export function weeklyHonorsBody(r:WeeklyHonors):string{
  const best=r.best?`最佳战绩：${r.best.won?'独立冠军':`第 ${r.best.rank} 名`}，${r.best.camps} 城／${r.best.troops} 兵。`:'最佳战绩：旧档未记录完整战报。';
  const total=totalPassiveLayers(r.passiveLevels);
  const layers=ALL_PASSIVE_IDS.filter(id=>r.passiveLevels[id]!==undefined).map(id=>`${CARDS[id].short} ${r.passiveLevels[id]}`);
  const rates=weeklyRates(r.version);
  const starter=r.starterBonus?`新周起步礼已领 · ${CARDS[r.starterBonus].name} +1 层。`:
    !r.acknowledged&&r.champions>=STARTER_WINS?'启程时随机赠 1 层屯田、神速或扩军。扩军满层后不再赠送。':
    `归档周独胜满 ${STARTER_WINS} 次可获新周起步礼。`;
  return `归档周：${r.weekId}。\n${best}\n该周冠军：${r.champions} 次。\n${starter}\n${layers.join('／')} · 共 ${total} 层。\n折算：每冠 ${rates.meritPerWin}／每层 ${rates.meritPerLayer} 军功。\n每周封顶 ${rates.maximumMerit} 军功。${r.appliedMerit<r.requestedMerit?'已达军功记录上限，超出部分不入账。':''}\n军功永久保留，军旗进度跨周累计。`;
}
