import type {Battle} from '../core/types.ts';
import {armyPosition,distance} from '../core/geometry.ts';
import {ambushRadius,defectionReason,recallArmy,recallReason,roadId} from '../core/maneuvers.ts';
import {campCapacity,DEFECTION,RECALL} from '../core/config.ts';
import {COMBO_RULES} from '../core/strategy-combos.ts';
import {factionOf,recallGuardMs} from '../core/battle.ts';
export function recallHint(b:Battle,id:string):string{
  const reason=recallReason(b,id,'P');
  if(reason)return reason;
  const a=b.armies.find(a=>a.id===id)!;
  const home=b.camps.find(c=>c.id===a.sourceId)!;
  const preview={...a};
  recallArmy(b,preview);
  const overflow=Math.max(0,a.remainingCount-Math.max(0,campCapacity(home,factionOf(b,'P'),b)-home.garrison));
  let first=Infinity;
  for(const enemy of b.armies)if(enemy.faction!=='P'&&enemy.targetId===home.id)first=Math.min(first,enemy.arrivalAtMs);
  const gap=first-preview.arrivalAtMs;
  const timing=!Number.isFinite(first)?'暂无来敌':gap===0?'与敌同到':`比敌${gap>0?'早':'晚'} ${seconds(Math.abs(gap))}`;
  return `回城约 ${seconds(preview.arrivalAtMs-b.gameMs)} · ${timing}\n${overflow?'按当前空位溢出 '+overflow+' 兵':'回城减伤 '+RECALL.reduction+'% · '+seconds(recallGuardMs(b,preview,home))}`;
}

export function defectionHint(b:Battle,id:string):string{
  const reason=defectionReason(b,id,'P');
  if(reason)return reason;
  const enemy=b.armies.find(a=>a.id===id)!;
  const rId=roadId(enemy.sourceId,enemy.targetId);
  const mutiny=b.strategyVersion===1&&(b.ambushes??[]).some(z=>z.faction==='P'&&z.roadId===rId&&z.untilMs>b.gameMs);
  const pct=DEFECTION.percent+(mutiny?COMBO_RULES.mutiny.extraPercent:0);
  const capMax=DEFECTION.maximum+(mutiny?COMBO_RULES.mutiny.extraMax:0);
  const converted=Math.min(enemy.remainingCount,Math.max(1,Math.min(capMax,Math.ceil(enemy.remainingCount*pct/100))));
  return `策反 ${converted} 兵返攻敌城${mutiny?' · 触发四面楚歌':''}`;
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
const seconds=(ms:number)=>ms>0&&ms<100?'不足 0.1 秒':Number((ms/1000).toFixed(1))+' 秒';
