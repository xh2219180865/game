import type {BattleReview,StrategyStats} from '../core/battle-review.ts';
import type {ActiveCardId,Battle} from '../core/types.ts';
import {armyPosition,distance} from '../core/geometry.ts';
import {ambushRadius,recallArmy,recallReason,roadId} from '../core/maneuvers.ts';
import {campCapacity,RECALL} from '../core/config.ts';
import {factionOf} from '../core/battle.ts';
import {CARDS} from '../core/progress.ts';

const seconds=(ms:number)=>ms>0&&ms<100?'不足 0.1 秒':Number((ms/1000).toFixed(1))+' 秒';
function outcome(id:ActiveCardId,s:StrategyStats):string{
  switch(id){
    case 'mobilize':return `额外征兵 ${s.recruits} 人`;
    case 'supply':return `即时补兵 ${s.supplied} 人`;
    case 'march':return `节省 ${seconds(s.marchMs)}，突击多歼 ${s.charge} 人`;
    case 'feint':return `灼烧歼敌 ${s.burned} 人，压制 ${seconds(s.fireMs)}`;
    case 'barrage':return `歼敌 ${s.barrage} 人，含在途部队`;
    case 'rampart':return `守城少损失 ${s.blocked} 人`;
    case 'ambush':return `截杀 ${s.ambush} 人，延误 ${seconds(s.delayMs)}`;
    case 'recall':return `回援 ${s.returned} 人，守城少损失 ${s.guarded} 人`;
  }
}
export function strategyOutcomes(review:BattleReview & {strategyStats:StrategyStats}){
  const stats=review.strategyStats;
  return review.kinds.map(id=>({name:CARDS[id].short,detail:outcome(id,stats)}));
}

/** Use the same return path as the order. Previewing must leave the live column untouched. */
export function recallHint(b:Battle,id:string):string{
  const reason=recallReason(b,id,'P');
  if(reason)return reason;
  const a=b.armies.find(a=>a.id===id)!;
  const home=b.camps.find(c=>c.id===a.sourceId)!;
  const preview={...a};
  recallArmy(b,preview);
  const overflow=Math.max(0,a.remainingCount-Math.max(0,campCapacity(home,factionOf(b,'P'))-home.garrison));
  let first=Infinity;
  for(const enemy of b.armies)if(enemy.faction!=='P'&&enemy.targetId===home.id)first=Math.min(first,enemy.arrivalAtMs);
  const gap=first-preview.arrivalAtMs;
  const timing=!Number.isFinite(first)?'暂无来敌':gap===0?'与敌同到':`比敌${gap>0?'早':'晚'} ${seconds(Math.abs(gap))}`;
  return `回城约 ${seconds(preview.arrivalAtMs-b.gameMs)} · ${timing}\n${overflow?'按当前空位溢出 '+overflow+' 兵':'回城减伤 '+RECALL.reduction+'% · '+seconds(RECALL.guardMs)}`;
}

export function ambushHint(b:Battle,id:string):string|undefined{
  const old=b.ambushes?.find(z=>z.roadId===id&&z.faction==='P'&&z.untilMs>b.gameMs);
  if(old?.triggered)return '首击已用，仅减速 · 再设伏只延时';
  let passed=false;
  for(const a of b.armies){
    if(a.faction==='P'||roadId(a.sourceId,a.targetId)!==id)continue;
    const length=distance(a.from,a.to);
    if(distance(a.from,armyPosition(a,b.gameMs))<length/2+ambushRadius(length))return;
    passed=true;
  }
  if(passed)return '敌军已通过伏击区 · 仅拦后续部队';
}
