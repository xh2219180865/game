import { applyBattleAction, createBattle } from '../src/core/battle.ts';

export function createLastCampNotice(id='last-camp-notice'){
  const battle=createBattle('A01',{id,firstDragCompleted:true,ruleRevision:'1.8'});
  const outpost=battle.camps.find(c=>c.id==='A01-N1')!;outpost.owner='P';outpost.nextShotAtMs=4800;outpost.garrison=1;
  for(const faction of battle.factions)faction.nextAiAtMs=10000;
  Object.assign(battle.camps.find(c=>c.id==='A01-N4')!,{owner:'E1',garrison:24});
  const events=[];
  for(const [faction,sourceId,targetId]of [['E2','A01-E2','A01-N1'],['E1','A01-N4','A01-P1']] as const){
    const result=applyBattleAction(battle,{kind:'dispatch',faction,sequence:1,sourceId,targetId,march:faction==='E2'});
    if(!result.ok)throw new Error(result.reason);events.push(...result.events);
  }
  return {battle,events};
}
