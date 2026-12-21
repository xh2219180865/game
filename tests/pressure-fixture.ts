import {BASE_ACTIVE_IDS} from '../src/core/config.ts';
import {weaponOf,weaponInterval} from '../src/core/city-abilities.ts';
import { applyBattleAction, createBattle, factionOf } from '../src/core/battle.ts';
import { fraction } from '../src/core/fraction.ts';
import type { BattleAction, BattleEvent, FactionId } from '../src/core/types.ts';

// Disposable pressure data: replenish source troops only during setup; all actions use production rules.
export function createStatePressure(id='state-pressure'){
  const battle=createBattle('A01',{strategyLoadout:BASE_ACTIVE_IDS,id,ruleRevision:'1.8'}),events:BattleEvent[]=[];
  const act=(action:Omit<Extract<BattleAction,{kind:'card'}>,'sequence'>|Omit<Extract<BattleAction,{kind:'dispatch'}>,'sequence'>)=>{
    const result=applyBattleAction(battle,{...action,sequence:factionOf(battle,action.faction)!.lastActionSequence+1});
    if(!result.ok)throw new Error(result.reason);events.push(...result.events);
  };
  const routes=[['P','A01-P1','A01-N2'],['E1','A01-E1','A01-N4'],['E2','A01-E2','A01-N1'],['E3','A01-E3','A01-N3']] as const;
  for(const [faction,sourceId,targetId]of routes)for(let i=0;i<64;i++){
    battle.camps.find(c=>c.id===sourceId)!.garrison=2;act({kind:'dispatch',faction,sourceId,targetId});
  }
  const owners:Record<string,FactionId>={'A01-N1':'P','A01-N2':'P','A01-N3':'E2','A01-N4':'E3','A01-N5':'E1'};
  for(const f of battle.factions)f.nextAiAtMs=10000;
  for(const c of battle.camps){c.owner=owners[c.id]??c.owner;c.garrison=20;c.credit=fraction(0);const weapon=weaponOf(battle,c);c.nextShotAtMs=weapon?weaponInterval(weapon,c.tier):null;
    // Initialize concurrent effects without asking any faction to cast during cooldown.
    const owner=factionOf(battle,c.owner)!;
    if(owner.orders!.readyAt.mobilize)continue;
    act({kind:'card',faction:c.owner!,cardId:'mobilize',targetId:c.id});
    act({kind:'card',faction:c.owner!,cardId:'supply',targetId:c.id});
    const enemy=battle.factions.find(f=>f.id!==c.owner&&!f.orders!.readyAt.feint);
    if(enemy)act({kind:'card',faction:enemy.id,cardId:'feint',targetId:c.id});
  }
  return {battle,events};
}
