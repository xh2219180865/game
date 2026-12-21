import {BASE_ACTIVE_IDS} from '../src/core/config.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import {validateBattle} from '../src/app/validation.ts';
import {scenario as createBattle} from './combat-fixture.ts';
import {advanceBattle, applyBattleAction} from '../src/core/battle.ts';
import {weaponInterval} from '../src/core/city-abilities.ts';
import type {Battle} from '../src/core/types.ts';

const sourceId='A01-N4',targetId='A01-N5';
const tower=(b:Battle)=>b.camps.find(c=>c.id===targetId)!;

// Controlled mid-game position on the preset map, before the first AI decision.
function position(){
  const b=createBattle('A01',{strategyLoadout:BASE_ACTIVE_IDS,id:'strategy-window',topology:{version:4,template:'radial',seed:101}});
  const source=b.camps.find(c=>c.id===sourceId)!,target=tower(b);
  assert.deepEqual([source.type,source.tier,source.ability,target.type,target.tier,target.ability],
    ['barracks',1,'stone','fort',3,'tower']);
  Object.assign(source,{owner:'P',garrison:40,nextShotAtMs:weaponInterval('stone',source.tier)});
  Object.assign(target,{owner:'E1',garrison:25,nextShotAtMs:weaponInterval('tower',target.tier)});
  validateBattle(b);
  return b;
}

const fire={kind:'card',cardId:'feint',targetId,faction:'P',sequence:1} as const;
function depart(delay:number,ignite=true,march=true){
  const b=position();
  if(ignite)assert.ok(applyBattleAction(b,fire).ok);
  advanceBattle(b,delay);
  assert.ok(applyBattleAction(b,{kind:'dispatch',sourceId,targetId,faction:'P',sequence:ignite?2:1,march}).ok);
  assert.equal(b.armies[0]!.initialCount,20);
  return b;
}

test('radial N4 to N5: compare ordinary, forced and timed assaults with the same 20 troops',()=>{
  for(const [ignite,march,delay,at,arrived,burned,owner,left] of [
    [false,false,0,7809,16,0,'E1',23],
    [false,true,0,4881,18,0,'E1',15],
    [true,false,0,7809,19,7,'E1',4],
    [true,true,0,4881,20,4,'E1',0],
    [true,true,1500,6381,20,6,'P',1],
  ] as const){
    const b=depart(delay,ignite,march);
    const events=advanceBattle(b,b.armies[0]!.arrivalAtMs);
    const arrival=events.find(e=>e.type==='arrival')!;
    assert.deepEqual([arrival.atMs,arrival.amount,b.strategyStats!.burned,tower(b).owner,tower(b).garrison],
      [at,arrived,burned,owner,left]);
    assert.equal(events.some(e=>e.type==='capture'),owner==='P');
    validateBattle(b);
  }
});

test('a tied assault leaves the flag intact, the sixth burn precedes combat and the last tick ends suppression',()=>{
  for(const [delay,at,burned,owner,left] of [
    [118,4999,4,'E1',0],[119,5000,5,'P',1],
    [1118,5999,5,'P',1],[1119,6000,6,'P',1],
    [2118,6999,6,'P',1],[2119,7000,7,'E1',0],[2120,7001,7,'E1',0],
  ] as const){
    const b=depart(delay);
    assert.equal(b.armies[0]!.arrivalAtMs,at);
    advanceBattle(b,at-1);
    const events=advanceBattle(b,at).filter(e=>e.targetId===targetId);
    assert.deepEqual(events.filter(e=>e.type!=='garrison-change').map(e=>e.type),[
      ...(at%1000===0?['garrison-loss']:[]),'arrival',...(owner==='P'?['capture']:[]),
    ]);
    assert.deepEqual([b.strategyStats!.burned,tower(b).owner,tower(b).garrison],[burned,owner,left]);
  }
  const b=depart(2120);
  advanceBattle(b,7000);
  assert.deepEqual([tower(b).feintUntil,tower(b).playerFire,tower(b).garrison],[0,undefined,18]);
});

test('a defender under fire can still save the tower with supply after a rejected wall',()=>{
  const b=depart(1500);
  advanceBattle(b,6380);
  const before=structuredClone(b);
  const action={kind:'card',faction:'E1',targetId,sequence:1} as const;
  assert.equal(applyBattleAction(b,{...action,cardId:'rampart'}).ok,false);
  assert.deepEqual(b,before);
  const supply=applyBattleAction(b,{...action,cardId:'supply'});
  assert.ok(supply.ok);
  assert.equal(supply.events[0]!.amount,10);
  advanceBattle(b,6381);
  assert.deepEqual([tower(b).owner,tower(b).garrison],['E1',8]);
});

test('a rejected cast cannot spend the order, and queued player fire cannot claim another faction’s burns',()=>{
  const b=position(),before=structuredClone(b);
  assert.equal(applyBattleAction(b,{...fire,targetId:sourceId}).ok,false);
  assert.deepEqual(b,before);
  assert.ok(applyBattleAction(b,{...fire,faction:'E2'}).ok);
  assert.ok(applyBattleAction(b,fire).ok);
  assert.deepEqual(tower(b).playerFire,[7000]);
  advanceBattle(b,7000);
  assert.deepEqual([tower(b).garrison,b.strategyStats!.burned,b.strategyStats!.fireMs],[18,0,0]);
  advanceBattle(b,8000);
  assert.deepEqual([tower(b).garrison,b.strategyStats!.burned,b.strategyStats!.fireMs],[17,1,1000]);
});

test('pause one millisecond before capture and restore the same events and outcome across time slices',()=>{
  const b=depart(1119),reference=structuredClone(b);
  const expected=advanceBattle(reference,6000);
  const events=advanceBattle(b,5999);
  b.status='paused';
  assert.deepEqual(advanceBattle(b,6000),[]);
  const restored:Battle=JSON.parse(JSON.stringify(b));
  validateBattle(restored);
  restored.status='running';
  events.push(...advanceBattle(restored,6000));
  assert.deepEqual(events,expected);
  assert.deepEqual(restored,reference);
});
