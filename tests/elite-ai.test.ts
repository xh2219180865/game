import assert from 'node:assert/strict';
import test from 'node:test';
import {validateBattle} from '../src/app/validation.ts';
import {chooseAiAction,cloneBattle} from '../src/core/ai.ts';
import {aiInterval} from '../src/core/ai-config.ts';
import {scenario as createBattle} from './combat-fixture.ts';
import {advanceBattle,applyBattleAction,factionOf} from '../src/core/battle.ts';
import {BASE_ACTIVE_IDS} from '../src/core/config.ts';
import {roadId} from '../src/core/maneuvers.ts';
import {tacticCooldown,validStrategyLoadout} from '../src/core/tactics.ts';
import type {Battle,BattleAction,FactionId,MapId} from '../src/core/types.ts';

const game=(mapId:MapId='A01')=>{
  const b=createBattle(mapId,{id:'contest'});
  for(const f of b.factions)if(f.id!=='P')f.orders!.equipped=BASE_ACTIVE_IDS.map(card=>card==='barrage'?'ambush':card);
  return b;
};
const camp=(b:Battle,key:string)=>b.camps.find(c=>c.id===b.mapId+'-'+key)!;
const choose=(b:Battle)=>chooseAiAction(b,'E1');
function issue(b:Battle,action:BattleAction){
  const result=applyBattleAction(b,action);
  if(!result.ok)assert.fail(result.reason);
}
function send(b:Battle,faction:FactionId,n:number,march=false){
  const source=camp(b,faction==='P'?'P1':'E1');
  source.garrison=n;
  issue(b,{faction,kind:'dispatch',sourceId:source.id,targetId:camp(b,'N4').id,sequence:1,march});
}

test('the same decision clock and legal tactics apply to every opponent',()=>{
  const b=game('A04');
  assert.equal(aiInterval(b),3500);
  for(const f of b.factions){
    assert.ok(validStrategyLoadout(f.orders!.equipped));
    assert.deepEqual(f.orders!.equipped,BASE_ACTIVE_IDS.map(c=>c==='barrage'&&f.id!=='P'?'ambush':c));
  }
  validateBattle(b);
});

test('Guandu depot outweighs the nearby drum when both can be taken',()=>{
  {
    const b=game('A04');
    factionOf(b,'E1')!.orders!.readyAt.mobilize=12000;
    camp(b,'E1').garrison=32;
    camp(b,'N3').garrison=camp(b,'N4').garrison=5;
    const before=cloneBattle(b),action=choose(b);
    assert.deepEqual(b,before);
    assert.equal(action?.kind,'dispatch');
    assert.equal(action.targetId,'A04-N3');
    issue(b,action);advanceBattle(b,8000);
    assert.equal(b.camps.find(c=>c.id===action.targetId)!.owner,'E1');
  }
});

test('waiting for the rival to hit first beats an earlier forced march',()=>{
  const b=game();
  camp(b,'E1').garrison=20;camp(b,'N3').garrison=50;camp(b,'N4').garrison=5;
  send(b,'P',20);advanceBattle(b,800);
  const action=choose(b);
  assert.equal(action?.kind,'dispatch');
  assert.equal(action.targetId,'A01-N4');assert.equal(action.march,false);
  const fast=cloneBattle(b);
  issue(fast,{...action,march:true});issue(b,action);
  assert.ok(fast.armies[1]!.arrivalAtMs<b.armies[0]!.arrivalAtMs&&b.armies[0]!.arrivalAtMs<b.armies[1]!.arrivalAtMs);
  advanceBattle(fast,4800);advanceBattle(b,4800);
  assert.equal(camp(fast,'N4').owner,'P');assert.equal(camp(b,'N4').owner,'E1');
});

for(const card of ['feint','ambush'] as const)test(card+' turns a lost assault into a held capture using actual combat and cooldowns',()=>{
  const b=game(),target=camp(b,'N4'),actor=factionOf(b,'E1')!;
  target.owner='P';target.garrison=card==='feint'?6:0;
  send(b,'E1',12,true);
  if(card==='ambush'){
    send(b,'P',14);
    actor.orders!.readyAt.feint=12000;
  }
  const before=cloneBattle(b),action=choose(b);
  assert.equal(action?.kind,'card');assert.equal(action.cardId,card);
  assert.equal(action.targetId,card==='feint'?target.id:roadId('A01-P1',target.id));
  assert.deepEqual(b,before);
  issue(b,action);
  assert.equal(actor.orders!.readyAt[card],tacticCooldown(b,card));
  assert.equal(applyBattleAction(b,{...action,sequence:3}).ok,false);
  if(card==='ambush')assert.ok(b.armies[1]!.arrivalAtMs>before.armies[1]!.arrivalAtMs);
  advanceBattle(before,8500);advanceBattle(b,8500);
  assert.equal(camp(before,'N4').owner,'P');assert.equal(target.owner,'E1');
});

test('no private hand reads and no ambush against absent relief or on cooldown',()=>{
  const b=game(),actor=factionOf(b,'E1')!;
  camp(b,'N4').owner='P';camp(b,'N4').garrison=0;
  actor.orders!.readyAt.feint=12000;
  send(b,'E1',12,true);
  const ambush={kind:'card',cardId:'ambush',targetId:roadId('A01-P1','A01-N4'),sequence:2,faction:'E1'};
  assert.notDeepEqual(choose(b),ambush);
  send(b,'P',14);
  for(const f of b.factions)if(f!==actor)Object.defineProperty(f,'orders',{get(){throw Error('private orders');}});
  assert.deepEqual(choose(b),ambush);
  actor.orders!.readyAt.ambush=1;
  assert.notDeepEqual(choose(b),ambush);
  b.status='paused';assert.equal(choose(b),null);
});
