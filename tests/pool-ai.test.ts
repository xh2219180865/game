import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceSimulation,chooseAiAction,cloneBattle} from '../src/core/ai.ts';
import {aiInterval,policyConfig,strategicTargetBonus} from '../src/core/ai-config.ts';
import {advanceBattle,applyBattleAction,createBattle,factionOf} from '../src/core/battle.ts';
import {battlefield,TEMPLATE_MAPS,type SideCount} from '../src/core/topology.ts';
import type {MatchPool} from '../src/core/types.ts';

function board(sides:SideCount,pool:MatchPool){
  const topology=battlefield(sides,1,pool);
  return createBattle(TEMPLATE_MAPS[topology.template],{id:'pool',topology,strategyLoadout:[]});
}

test('match clocks change both opening and regular intervals and keep the opening stagger',()=>{
  for(const sides of [2,3,4] as const){
    const base=policyConfig(sides),relief=sides===2?1.28:1.30,chal=sides===2?.82:.86;
    for(const [pool,scale] of [['relaxed',relief],['standard',1],['challenge',chal]] as const){
      const b=board(sides,pool),first=factionOf(b,'E1')!;
      const at=pool==='relaxed'?Math.round(base.firstAt*scale/1000)*1000:base.firstAt;
      assert.equal(first.nextAiAtMs,at);
      if(sides>2)assert.equal(factionOf(b,'E2')!.nextAiAtMs,at+(pool==='relaxed'?Math.round(base.stagger*scale):base.stagger));
      assert.equal(aiInterval(b,base.openingUntil-1),Math.round(base.openingInterval*scale));
      assert.equal(aiInterval(b,base.openingUntil),Math.round(base.interval*scale));
      advanceSimulation(b,at-1);
      assert.equal(first.lastActionSequence,0);
      assert.ok(advanceSimulation(b,at).some(e=>e.type==='dispatch'&&e.faction==='E1'&&e.atMs===at));
      assert.equal(first.nextAiAtMs,at+aiInterval(b));
    }
  }
});

test('a saved pool is exclusive with legacy stages and survives uneven frame boundaries',()=>{
  for(const invalid of ['unknown','constructor',null,['relaxed']])
    assert.throws(()=>policyConfig(3,undefined,invalid as never),RangeError);
  assert.throws(()=>createBattle('A03',{id:'mixed',topology:battlefield(3,1,'relaxed'),aiStage:0}),RangeError);
  for(const [sides,pool] of [[2,'relaxed'],[3,'standard'],[4,'challenge']] as const){
    const whole=board(sides,pool),split=cloneBattle(whole);
    const expected=advanceSimulation(whole,36000),events=advanceSimulation(split,13117);
    const restored=cloneBattle(split);
    for(const at of [16777,22000,28579,36000])events.push(...advanceSimulation(restored,at));
    assert.deepEqual(events,expected);
    assert.deepEqual(restored,whole);
  }
});

test('every pool keeps limited pressure on a leading player and eases off when trailing',()=>{
  for(const pool of ['relaxed','standard','challenge'] as const){
    const b=board(2,pool),player=b.camps.find(c=>c.owner==='P')!;
    for(const [troops,delta] of [[40,8],[20,0],[10,-12]] as const){
      player.garrison=troops;
      const base=strategicTargetBonus({...b,topology:undefined},'E1',player);
      assert.equal(strategicTargetBonus(b,'E1',player),base+delta);
    }
  }
});

test('challenge AI prioritises the neutral central fort without changing combat or production',()=>{
  const normal=board(3,'standard'),hard=board(3,'challenge');
  // Seed 1 gives both pools the same ten cities. Blue holds one junction beside the fort.
  for(const b of [normal,hard]){
    advanceBattle(b,30000);
    b.camps.find(c=>c.owner==='E1')!.garrison=1;
    Object.assign(b.camps.find(c=>c.id==='A03-N3')!,{owner:'E1',garrison:48});
  }
  assert.deepEqual(normal.camps,hard.camps);
  const keep=hard.camps.find(c=>c.type==='fort')!;
  assert.equal(strategicTargetBonus(hard,'P',keep),0);
  assert.ok(strategicTargetBonus(hard,'E1',keep)>0);
  const nearby=chooseAiAction(normal,'E1'),central=chooseAiAction(hard,'E1');
  assert.ok(nearby?.kind==='dispatch'&&nearby.targetId==='A03-N4');
  assert.ok(central?.kind==='dispatch'&&central.targetId===keep.id);
  for(const b of [normal,hard])assert.ok(applyBattleAction(b,central).ok);
  assert.deepEqual(advanceBattle(normal,40000),advanceBattle(hard,40000));
  assert.deepEqual(normal.camps,hard.camps);
  assert.equal(keep.owner,'E1');
  assert.equal(strategicTargetBonus(hard,'E1',keep),0);
});
