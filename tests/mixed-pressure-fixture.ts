import {BASE_ACTIVE_IDS} from '../src/core/config.ts';
import {weaponOf,weaponInterval} from '../src/core/city-abilities.ts';
import {scenario as createBattle} from './combat-fixture.ts';
import { applyBattleAction,  factionOf } from '../src/core/battle.ts';
import { validateBattle } from '../src/app/validation.ts';
import type { BattleAction, BattleEvent, FactionId } from '../src/core/types.ts';

type UnsequencedAction<A=BattleAction> = A extends BattleAction ? Omit<A,'sequence'> : never;

// Disposable initialization only: replenish sources before accepted departures, never during observation.
export function createMixedPressure(id='mixed-pressure'){
  const battle=createBattle('A01',{strategyLoadout:BASE_ACTIVE_IDS,id,ruleRevision:'1.8'}),events:BattleEvent[]=[];
  const owners:Record<string,FactionId>={'A01-N1':'E2','A01-N2':'P','A01-N3':'E3','A01-N4':'E2','A01-N5':'E2'};
  for(const camp of battle.camps){
    camp.owner=owners[camp.id]??camp.owner;
    camp.garrison=['A01-P1','A01-N1','A01-N5'].includes(camp.id)?40:20;
    camp.nextShotAtMs=weaponOf(battle,camp)?weaponInterval(weaponOf(battle,camp)!,camp.tier):null;
  }
  for(const faction of battle.factions)faction.nextAiAtMs=10000;
  const act=(action:UnsequencedAction)=>{
    const result=applyBattleAction(battle,{...action,sequence:factionOf(battle,action.faction)!.lastActionSequence+1});
    if(!result.ok)throw new Error(result.reason);events.push(...result.events);
  };
  const routes=[
    ['P','A01-N2','A01-N5',20,false],
    ['E1','A01-E1','A01-N4',2,false],
    ['E2','A01-E2','A01-N2',2,true],
    ['E3','A01-E3','A01-N3',2,false],
  ] as const;
  for(const [faction,sourceId,targetId,garrison,march]of routes)for(let i=0;i<64;i++){
    battle.camps.find(c=>c.id===sourceId)!.garrison=garrison;
    act({kind:'dispatch',faction,sourceId,targetId,march:march&&i===0});
  }
  // These upgrades and independent cards are accepted while all 256 armies already exist.
  act({kind:'upgrade',faction:'P',targetId:'A01-P1'});
  act({kind:'upgrade',faction:'E2',targetId:'A01-N5'});
  for(const camp of battle.camps){
    if(!factionOf(battle,camp.owner)!.orders!.readyAt.mobilize)act({kind:'card',faction:camp.owner!,cardId:'mobilize',targetId:camp.id});
    if(!factionOf(battle,camp.owner)!.orders!.readyAt.supply)act({kind:'card',faction:camp.owner!,cardId:'supply',targetId:camp.id});
  }
  {
    act({kind:'card',faction:'E1',cardId:'feint',targetId:'A01-N2'});
    act({kind:'card',faction:'P',cardId:'feint',targetId:'A01-E1'});
  }
  validateBattle(battle);
  return {battle,events};
}
