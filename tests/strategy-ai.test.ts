import test from 'node:test';
import assert from 'node:assert/strict';
import { advanceSimulation, chooseAiAction, cloneBattle, publicSnapshot } from '../src/core/ai.ts';
import { advanceBattle, applyBattleAction, createBattle, factionOf } from '../src/core/battle.ts';
import { roadId } from '../src/core/maneuvers.ts';
import { tacticCooldown } from '../src/core/tactics.ts';
import type { Battle } from '../src/core/types.ts';

function pass(current=true) {
  return createBattle('A02',{id:'pass-forecast',ruleRevision:'1.8',firstDragCompleted:true,
    topology:{version:4,template:'pass',seed:202},ai:{version:2,difficulty:'normal'},
    tuningVersion:1,...(current?{strategyVersion:1 as const}:{}),pace:{version:1,durationMs:180000},
    strategyLoadout:['ambush','march','supply','feint','barrage','rampart']});
}
const camp=(b:Battle,name:string)=>b.camps.find(c=>c.id==='A02-'+name)!;
function trap(b:Battle,from='E3') {
  assert.ok(applyBattleAction(b,{kind:'card',cardId:'ambush',targetId:roadId(camp(b,from).id,'A02-N4'),sequence:1,faction:'P'}).ok);
}

for(const difficulty of ['beginner','normal','elite'] as const)test(difficulty+' ignores hidden zones and the private movement schedule until first contact',()=>{
  const b=pass();b.ai!.difficulty=difficulty;
  const army={kind:'dispatch',sourceId:'A02-E3',targetId:'A02-N4',faction:'E3',sequence:1} as const;
  const clear=cloneBattle(b);
  trap(b);
  assert.equal(publicSnapshot(b,'E3').ambushes!.length,0);
  assert.equal(publicSnapshot(b,'P').ambushes!.length,1);
  assert.deepEqual(chooseAiAction(b,'E3'),chooseAiAction(clear,'E3'));
  assert.ok(applyBattleAction(b,army).ok&&applyBattleAction(clear,army).ok);
  const entry=b.armies[0]!.maneuver!.segments[1]!.atMs;
  const before=cloneBattle(b);
  assert.deepEqual(publicSnapshot(b,'E3').armies,clear.armies);
  assert.deepEqual(chooseAiAction(b,'E3'),chooseAiAction(clear,'E3'));
  assert.deepEqual(b,before);
  advanceBattle(b,entry-1);assert.equal(publicSnapshot(b,'E3').ambushes!.length,0);
  const events=advanceBattle(b,entry);assert.ok(events.some(e=>e.reason==='ambush'&&e.amount!>0));
  assert.equal(publicSnapshot(b,'E2').ambushes![0]!.triggered,true);
  assert.ok(publicSnapshot(b,'E3').armies[0]!.arrivalAtMs>clear.armies[0]!.arrivalAtMs);
  advanceBattle(before,entry);assert.deepEqual(before,b);
});

test('a longer clear road can deliver relief earlier than the ambushed shortcut',()=>{
  const b=pass(),target=camp(b,'N4');
  Object.assign(target,{owner:'E3',garrison:1,nextShotAtMs:8000});
  Object.assign(camp(b,'N2'),{owner:'E3',garrison:40,nextShotAtMs:1700});
  camp(b,'E3').garrison=40;
  Object.assign(factionOf(b,'E3')!.orders!.readyAt,{rampart:10000,supply:10000});
  trap(b);
  assert.ok(applyBattleAction(b,{kind:'dispatch',sourceId:'A02-P1',targetId:target.id,sequence:2,faction:'P'}).ok);
  assert.equal(chooseAiAction(b,'E3')?.sourceId,'A02-E3');
  b.ambushes![0]!.triggered=true;
  const action=chooseAiAction(b,'E3');
  assert.ok(action?.kind==='dispatch'&&action.march);assert.equal(action.sourceId,'A02-N2');
  assert.ok(applyBattleAction(b,action).ok);advanceBattle(b,3750);
  assert.equal(target.owner,'E3');assert.ok(target.garrison>0);
});

test('a coordinated attack waits for the second, slowed column before grading the outcome',()=>{
  const b=pass(),target=camp(b,'N4');
  target.garrison=12;
  Object.assign(camp(b,'N2'),{owner:'E3',garrison:11,tier:1,nextShotAtMs:2000});
  camp(b,'E3').feintUntil=6000;
  factionOf(b,'E3')!.orders!.readyAt.mobilize=10000;
  trap(b,'N2');
  const first=chooseAiAction(b,'E3');
  assert.ok(first?.kind==='dispatch'&&first.sourceId==='A02-E3');
  assert.ok(applyBattleAction(b,first).ok);advanceBattle(b,3500);
  assert.equal(target.owner,null);
  const second=chooseAiAction(b,'E3');
  assert.ok(second?.kind==='dispatch'&&second.sourceId==='A02-N2'&&!second.march);
  assert.ok(applyBattleAction(b,second).ok);
  advanceBattle(b,11517);assert.equal(target.owner,null);
  advanceBattle(b,11518);assert.equal(target.owner,'E3');assert.equal(target.garrison,2);
});

function siege(garrison=28,current=true) {
  const b=pass(current);
  // This staged siege needs the original resource totals at 12.899 s.
  b.factions.forEach(f=>f.nextAiAtMs+=5000);
  advanceSimulation(b,12899);
  Object.assign(camp(b,'N4'),{owner:'P',garrison,nextShotAtMs:13200});
  return b;
}
for(const order of ['feint','barrage'] as const)test(`normal AI prepares a short charge with ${order} on separate turns and pays both cooldowns`,()=>{
  const b=siege(order==='barrage'?22:28),actor=factionOf(b,'E3')!,ready=actor.orders!.readyAt,seq=actor.lastActionSequence;
  if(order==='barrage')ready.feint=42000;
  const before=cloneBattle(b);
  const chosen=chooseAiAction(b,'E3');
  assert.ok(chosen?.kind==='card'&&chosen.cardId===order);
  assert.deepEqual(b,before);
  const prep=advanceSimulation(b,16399).filter(e=>e.faction==='E3');
  assert.deepEqual(prep.map(e=>[e.atMs,e.reason,e.targetId]),[[12900,order,'A02-N4']]);
  assert.equal(ready[order],12900+tacticCooldown(b,order));assert.equal(ready.march,0);
  assert.equal(actor.lastActionSequence,seq+1);
  const resumed=cloneBattle(b),launch=advanceSimulation(b,16400).filter(e=>e.faction==='E3');
  assert.deepEqual(launch.map(e=>[e.atMs,e.reason,e.targetId]),[[16400,'march','A02-N4']]);
  assert.equal(ready.march,16400+tacticCooldown(b,'march'));assert.equal(actor.lastActionSequence,seq+2);
  advanceSimulation(b,20087);advanceSimulation(resumed,20087);
  assert.equal(camp(b,'N4').owner,'E3');assert.ok(camp(b,'N4').garrison>=2);
  assert.deepEqual(resumed,b);
});

test('the AI skips wasted, unavailable and illegal setups, and never adds them to earlier or beginner rules',()=>{
  const blocked=siege();
  factionOf(blocked,'E3')!.orders!.readyAt.feint=42000;
  camp(blocked,'E3').feintUntil=17500;
  const cooling=siege();factionOf(cooling,'E3')!.orders!.readyAt.march=23500;
  const beginner=siege();beginner.ai!.difficulty='beginner';
  for(const b of [blocked,cooling,beginner,siege(40),siege(14)]){
    const events=advanceSimulation(b,12900);
    assert.ok(!events.some(e=>e.faction==='E3'&&e.type==='card'&&(e.reason==='feint'||e.reason==='barrage')));
  }
});

test('a public reinforcement can cancel the follow-up without spending march',()=>{
  const b=siege(32),target=camp(b,'N4');
  assert.ok(advanceSimulation(b,12900).some(e=>e.faction==='E3'&&e.reason==='feint'));
  assert.ok(applyBattleAction(b,{kind:'card',cardId:'supply',targetId:target.id,faction:'P',sequence:1}).ok);
  assert.ok(!advanceSimulation(b,16400).some(e=>e.faction==='E3'&&e.type==='dispatch'));
  assert.equal(factionOf(b,'E3')!.orders!.readyAt.march,0);
});
