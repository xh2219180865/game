import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceSimulation,chooseAiAction,cloneBattle} from '../src/core/ai.ts';
import {aiInterval,policyConfig,strategicTargetBonus} from '../src/core/ai-config.ts';
import {createBattle,factionOf} from '../src/core/battle.ts';
import {battlefield,TEMPLATE_MAPS,type SideCount} from '../src/core/topology.ts';
import type {Battle} from '../src/core/types.ts';

function board(sides:SideCount,aiStage?:Battle['aiStage']){
  const topology=battlefield(sides,11);
  return createBattle(TEMPLATE_MAPS[topology.template],{id:'career',topology,aiStage,strategyLoadout:['feint']});
}

test('career AI waits twelve seconds for the first duel and accelerates gradually with wins',()=>{
  const duel=board(2,0),first=factionOf(duel,'E1')!;
  assert.equal(first.nextAiAtMs,12000);
  assert.equal(advanceSimulation(duel,11999).some(e=>e.faction==='E1'&&e.type==='dispatch'),false);
  assert.equal(first.lastActionSequence,0);
  assert.ok(advanceSimulation(duel,12000).some(e=>e.faction==='E1'&&e.type==='dispatch'&&e.atMs===12000));
  assert.equal(first.nextAiAtMs,12000+aiInterval(duel));
  for(const sides of [2,3] as const){
    const slow=policyConfig(sides,0),middle=policyConfig(sides,1),fast=policyConfig(sides,2);
    const normal=policyConfig(sides,3);
    assert.deepEqual(normal,policyConfig(sides));
    for(const key of ['firstAt','openingInterval','interval'] as const)
      assert.ok(slow[key]>middle[key]&&middle[key]>fast[key]&&fast[key]>normal[key],key);
    const b=board(sides,1);
    assert.equal(aiInterval(b,middle.openingUntil-1),middle.openingInterval);
    assert.equal(aiInterval(b,middle.openingUntil),middle.interval);
    if(sides===3)assert.equal(factionOf(b,'E2')!.nextAiAtMs,middle.firstAt+middle.stagger);
  }
  assert.deepEqual(policyConfig(4,3),policyConfig(4));
});

test('invalid stages cannot start a battle or silently select a slower policy',()=>{
  for(const value of [null,-1,4,1.25,'0',NaN])assert.throws(()=>board(2,value as never),RangeError);
});

test('three-way rivalry eases after the second win and stops on elimination',()=>{
  const b=board(3,1),player=b.camps.find(c=>c.owner==='P')!,rival=b.camps.find(c=>c.owner==='E2')!;
  const gap=()=>strategicTargetBonus(b,'E1',rival)-strategicTargetBonus(b,'E1',player);
  const first=gap();
  b.aiStage=2;
  assert.ok(first>gap()&&gap()>0);
  b.aiStage=3;assert.equal(gap(),0);
  b.aiStage=1;player.garrison=50;
  assert.equal(strategicTargetBonus(b,'E1',player),0,'an early lead does not trigger a pile-on');
  rival.owner=null;factionOf(b,'E2')!.eliminated=true;
  assert.equal(strategicTargetBonus(b,'E1',player),strategicTargetBonus({...b,aiStage:undefined},'E1',player));
});

test('a clear lead adds limited pressure and a tie or a neutral target adds none',()=>{
  const b=board(2,3),player=b.camps.find(c=>c.owner==='P')!,neutral=b.camps.find(c=>!c.owner)!;
  for(const [troops,delta] of [[40,12],[20,0],[10,-12]] as const){
    player.garrison=troops;
    const before=cloneBattle(b);
    const standard=strategicTargetBonus({...b,aiStage:undefined},'E1',player);
    assert.equal(strategicTargetBonus(b,'E1',player),standard+delta);
    assert.equal(strategicTargetBonus({...b,aiStage:2},'E1',player),standard);
    assert.equal(strategicTargetBonus(b,'E1',neutral),0);
    assert.deepEqual(b,before);
  }
});

test('a stronger opponent switches to a rival instead of pressing a trailing player',()=>{
  const b=board(3,3);
  b.gameMs=30000;
  for(const c of b.camps){
    c.ability='grain';c.nextShotAtMs=null;
    if(c.owner)c.garrison=c.owner==='E1'?48:10;
    if(c.id==='A03-N2'){c.owner='P';c.garrison=1;}
    if(c.id==='A03-N3'){c.owner='E2';c.garrison=1;}
  }
  const before=cloneBattle(b),standard=chooseAiAction({...b,aiStage:undefined},'E1'),adaptive=chooseAiAction(b,'E1');
  assert.ok(standard?.kind==='dispatch'&&standard.targetId==='A03-N2');
  assert.ok(adaptive?.kind==='dispatch'&&adaptive.targetId==='A03-N3');
  assert.deepEqual(b,before);
});

test('the stage, AI clock and action ordering survive a mid-opening save and uneven frames',()=>{
  for(const [sides,stage] of [[2,0],[3,1],[3,2],[4,3]] as const){
    const whole=board(sides,stage),split=cloneBattle(whole);
    const expected=advanceSimulation(whole,37500),actual=advanceSimulation(split,13275);
    const restored=cloneBattle(split);
    for(let at=13700;at<37500;at+=817)actual.push(...advanceSimulation(restored,at));
    actual.push(...advanceSimulation(restored,37500));
    assert.equal(restored.aiStage,stage);
    assert.deepEqual(actual,expected);
    assert.deepEqual(restored,whole);
  }
});
