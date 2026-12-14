import {newBattleReview} from '../src/core/battle-review.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createBattle,applyBattleAction,advanceBattle,factionOf} from '../src/core/battle.ts';
import {campCapacity,movementSpeed,upgradeRule} from '../src/core/config.ts';
import {connected} from '../src/core/maps.ts';
import {validateBattle} from '../src/app/validation.ts';
import {decodeEnvelope,envelopeFor} from '../src/app/storage.ts';
import {freshProfile} from '../src/core/progress.ts';
const fresh=(layers:number,enabled=true)=>createBattle('A01',{id:'milestone',ruleRevision:'1.8',...(enabled?{passiveMilestoneVersion:1}:{}),passives:{farming:layers,logistics:layers,fortification:layers},pace:{version:1,durationMs:180000}});
for(const tier of [1,2] as const)test(`fortification tier ${tier}: threshold changes at 3, costs unchanged, ownership checked`,()=>{
 for(const layers of [2,3,4])for(const enabled of [false,true]){
  const b=fresh(layers,enabled),c=b.camps.find(c=>c.owner==='P')!,f=factionOf(b,'P')!;c.tier=tier;
  const rule=upgradeRule(b,c,f);assert.equal(rule.threshold,(tier===1?30:70)-(layers>=3?6:0));
  c.garrison=rule.threshold-1;assert.equal(applyBattleAction(b,{kind:'upgrade',faction:'P',sequence:1,targetId:c.id}).ok,false);
  c.garrison++;assert.equal(applyBattleAction(b,{kind:'upgrade',faction:'E1',sequence:1,targetId:c.id}).ok,false);
  assert.equal(applyBattleAction(b,{kind:'upgrade',faction:'P',sequence:1,targetId:c.id}).ok,true);assert.equal(c.garrison,rule.threshold-(tier===1?10:25));
 }
});
for(const mode of ['neutral','enemy','friendly','failed','contested','capacity'] as const)test(`farming capture: ${mode}, 2 vs 3 layers and default rules`,()=>{
 const counts:number[]=[];
 for(const [layers,enabled] of [[2,true],[3,true],[3,false]] as const){
  const b=fresh(layers,enabled),source=b.camps.find(c=>c.owner==='P')!,target=b.camps.find(c=>!c.owner&&connected(b,source.id,c.id))!;
  // Keep travel time identical so an extra burn tick cannot mask the capture bonus.
  factionOf(b,'P')!.passives.logistics=0;
  source.garrison=50;target.garrison=0;target.feintUntil=180000;
  if(mode==='enemy'||mode==='failed')target.owner='E1';if(mode==='friendly')target.owner='P';if(mode==='failed')target.garrison=50;
  assert.ok(applyBattleAction(b,{kind:'dispatch',faction:'P',sequence:1,sourceId:source.id,targetId:target.id}).ok);
  const army=b.armies[0]!;
  if(mode==='capacity')army.remainingCount=army.initialCount=100;
  if(mode==='contested')b.armies.push({...structuredClone(army),id:'other',faction:'E1'});
  const events=advanceBattle(b,army.arrivalAtMs);counts.push(target.garrison);
  assert.equal(events.some(e=>e.type==='capture'),['neutral','enemy','capacity'].includes(mode));
  if(mode==='capacity')assert.equal(target.garrison,campCapacity(target,factionOf(b,'P')));
 }
 if(mode==='neutral'||mode==='enemy')assert.deepEqual(counts,[25,26,26]);
 else if(mode!=='capacity')assert.equal(counts[0],counts[1]);
});
test('logistics preserves formulas, raises only the base cap, and takes the larger march cap',()=>{
 for(const layers of [2,3,1000000]){
  const b=fresh(layers),f=factionOf(b,'P')!,c=b.camps.find(c=>c.owner==='P')!;c.type='relay';b.gameMs=140000;
  const raw=20*1.35*(1+.15*layers/(layers+1))*1.35;
  assert.equal(movementSpeed(b,c,f),Math.min(layers>=3?42:36,20*1.35*(1+.15*layers/(layers+1)+(layers>=3?.05:0))*1.35));
  assert.equal(movementSpeed(b,c,f,true),Math.min(48,raw*1.6));
 }
});
test('explicit and default active saves round-trip with fixed passives; invalid opt-ins are rejected',()=>{
 const now=Date.parse('2026-12-08T12:00:00+08:00');
 for(const enabled of [false,true]){
  const p=freshProfile(now,'saved'),b=fresh(3,enabled);p.activeMatch={battle:b,modeId:'arena-four',review:newBattleReview(b),rankedCommitment:true,realStartedAt:now,startWeekId:p.weekId};
  const restored=decodeEnvelope(JSON.stringify(envelopeFor(p,1,now))).data;assert.deepEqual(restored,p);
  assert.equal(restored.activeMatch!.battle.passiveMilestoneVersion,1);
 }
 assert.throws(()=>createBattle('L01',{id:'bad',passiveMilestoneVersion:1}));
 const b=fresh(3);b.passiveMilestoneVersion=2 as 1;assert.throws(()=>validateBattle(b));
});
