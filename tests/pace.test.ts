import test from 'node:test';
import assert from 'node:assert/strict';
import { createBattle, advanceBattle, applyBattleAction, factionOf } from '../src/core/battle.ts';
import { advanceSimulation, cloneBattle } from '../src/core/ai.ts';
import { decisiveStart, isDecisive, validPace } from '../src/core/pace.ts';
import { movementSpeed, productionRate } from '../src/core/config.ts';
import { asNumber, fraction, ZERO } from '../src/core/fraction.ts';
import { aiConfig, aiInterval } from '../src/core/ai-config.ts';
import { validateBattle } from '../src/app/validation.ts';
import { TACTICS, orderReady } from '../src/core/tactics.ts';

function fixture(duration:180000|240000=180000){return createBattle('A01',{id:'pace',ruleRevision:'1.8',firstDragCompleted:true,topology:{version:1,template:'radial',seed:101},pace:{version:1,durationMs:duration},ai:{version:2,difficulty:'beginner'}});}
function quiet(b:ReturnType<typeof fixture>,at:number){b.gameMs=at;for(const f of b.factions)f.nextAiAtMs=b.deadlineMs!+1;return b;}
for(const [duration,start]of [[180000,135000],[240000,180000]] as const)test(`${duration}: decisive threshold exact, no legacy or tutorial acceleration`,()=>{
  const b=fixture(duration);assert.equal(b.deadlineMs,duration);assert.equal(decisiveStart(b),start);
  assert.equal(isDecisive(b,start-1),false);assert.equal(isDecisive(b,start),true);assert.equal(isDecisive(b,duration),false);
  const source=b.camps[0]!,owner=factionOf(b,'P')!;assert.equal(asNumber(productionRate(b,source,owner,start-1)),1.17);assert.equal(asNumber(productionRate(b,source,owner,start)),1.404);
  const old=createBattle('A01',{id:'old',ruleRevision:'1.8'});assert.equal(old.deadlineMs,240000);assert.equal(decisiveStart(old),null);assert.equal(old.pace,undefined);
  for(const id of ['L01','L02','L03'] as const){const lesson=createBattle(id,{id,firstDragCompleted:true});assert.equal(lesson.deadlineMs,null);assert.equal(decisiveStart(lesson),null);assert.throws(()=>createBattle(id,{id,pace:{version:1,durationMs:duration}}));}
});
test('event integration splits exactly at the phase boundary, invalidates cached rates and retains fractional credit',()=>{
  const b=quiet(fixture(),134000);for(const c of b.camps)if(c.owner){c.garrison=0;c.credit=ZERO;}
  const split=cloneBattle(b),events=advanceBattle(b,136000),splitEvents=[...advanceBattle(split,134999),...advanceBattle(split,135000),...advanceBattle(split,136000)];
  assert.deepEqual(split,b);assert.deepEqual(splitEvents,events);assert.equal(b.camps[0]!.garrison,2);assert.deepEqual(b.camps[0]!.credit,fraction(287,500));validateBattle(b);
  assert.equal(b.camps.find(c=>c.owner===null)!.garrison,8);
});
test('only natural production accelerates: mobilize budget, capacity and fire suppression remain authoritative',()=>{
  const b=quiet(fixture(),135000),c=b.camps[0]!,p=factionOf(b,'P')!;c.garrison=0;
  assert.ok(applyBattleAction(b,{kind:'card',cardId:'mobilize',targetId:c.id,faction:'P',sequence:1}).ok);advanceBattle(b,141000);
  assert.equal(c.garrison,26);assert.deepEqual(c.credit,fraction(53,125));assert.deepEqual(c.bonusBudget,ZERO);
  c.garrison=49;c.credit=ZERO;advanceBattle(b,142000);assert.equal(c.garrison,50);assert.deepEqual(c.credit,ZERO);
  c.garrison=0;c.feintUntil=144000;assert.equal(asNumber(productionRate(b,c,p,143000)),0);advanceBattle(b,144000);assert.equal(c.garrison,0);advanceBattle(b,145000);assert.equal(c.garrison,1);
  const neutral=b.camps.find(c=>c.owner===null)!;assert.equal(asNumber(productionRate(b,neutral,undefined,b.gameMs)),0);
});
test('departure snapshots new speed; phase entry never reschedules existing troops, march respects the new speed cap',()=>{
  const b=quiet(fixture(),134999),source=b.camps[0]!,target=b.camps.find(c=>c.id==='A01-N4')!,p=factionOf(b,'P')!;source.garrison=40;
  assert.ok(applyBattleAction(b,{kind:'dispatch',faction:'P',sequence:1,sourceId:source.id,targetId:target.id}).ok);const first=structuredClone(b.armies[0]!);assert.equal(first.speed,20);
  advanceBattle(b,135000);assert.deepEqual(b.armies[0],first);
  assert.ok(applyBattleAction(b,{kind:'dispatch',faction:'P',sequence:2,sourceId:source.id,targetId:target.id}).ok);assert.equal(b.armies[1]!.speed,27);
  assert.ok(applyBattleAction(b,{kind:'dispatch',march:true,faction:'P',sequence:3,sourceId:source.id,targetId:target.id}).ok);assert.ok(Math.abs(b.armies[2]!.speed-43.2)<1e-10);
  assert.ok(Math.abs(movementSpeed(b,{...source,type:'relay'},p)-36)<1e-10);const veteran={...p,passives:{...p.passives,logistics:100000}};assert.equal(movementSpeed(b,{...source,type:'relay'},veteran,true),48);validateBattle(b);
});
test('a decisive assault across 100 units arrives before a tier-two grain camp can replace its defenders',()=>{
  const b=quiet(fixture(),135000),source=b.camps[0]!,target=b.camps.find(c=>c.id==='A01-N4')!;
  for(const c of b.camps){delete c.ability;c.type='barracks';c.nextShotAtMs=null;}
  Object.assign(source,{tier:2,garrison:60});
  Object.assign(target,{owner:'E1',tier:2,ability:'grain',garrison:20,x:source.x+136,y:source.y});
  assert.ok(applyBattleAction(b,{kind:'dispatch',faction:'P',sequence:1,sourceId:source.id,targetId:target.id}).ok);
  assert.equal(b.armies[0]!.arrivalAtMs,138704);
  advanceBattle(b,138703);assert.equal(target.owner,'E1');assert.equal(target.garrison,26);
  advanceBattle(b,138704);assert.equal(target.owner,'P');assert.equal(target.garrison,4);
});
test('eight strategy cooldowns are not multiplied, and repeated terminal ticks neither produce nor dispatch',()=>{
  const b=quiet(fixture(),135000),p=factionOf(b,'P')!,c=b.camps[0]!;c.garrison=1;
  assert.deepEqual(Object.values(TACTICS).map(t=>t.cooldown),[24000,30000,32000,26000,34000,24000,24000,34000]);
  assert.ok(applyBattleAction(b,{kind:'card',cardId:'supply',targetId:c.id,faction:'P',sequence:1}).ok);assert.equal(p.orders!.readyAt.supply,159000);b.gameMs=158999;assert.equal(orderReady(b,p,'supply'),false);b.gameMs=159000;assert.equal(orderReady(b,p,'supply'),true);
  advanceBattle(b,180000);assert.equal(b.result!.reason,'deadline');assert.equal(b.result!.atMs,180000);const before=JSON.stringify(b);assert.deepEqual(advanceBattle(b,240000),[]);assert.equal(JSON.stringify(b),before);validateBattle(b);
});
test('pause, serialization and partitioned simulation preserve phase timing, results and event stream',()=>{
  const b=quiet(fixture(),134000);b.status='paused';const before=JSON.stringify(b);assert.deepEqual(advanceSimulation(b,135000),[]);assert.equal(JSON.stringify(b),before);
  const restored=cloneBattle(b);validateBattle(restored);b.status=restored.status='running';const events=advanceSimulation(b,180000),pieces=[];
  for(let t=134137;t<180000;t+=137)pieces.push(...advanceSimulation(restored,t));pieces.push(...advanceSimulation(restored,180000));assert.deepEqual(restored,b);assert.deepEqual(pieces,events);validateBattle(restored);
});
test('pace validation rejects malformed, inconsistent and tutorial state; legacy AI version remains exact',()=>{
  for(const value of [null,{}, {version:2,durationMs:180000},{version:1,durationMs:170000},{version:1,durationMs:180000,extra:1}]){
    assert.equal(validPace(value),false);const b=fixture();(b as any).pace=value;assert.throws(()=>validateBattle(b));assert.throws(()=>createBattle('A01',{id:'bad',ruleRevision:'1.8',pace:value as never}));
  }
  const mismatch=fixture();mismatch.deadlineMs=240000;assert.throws(()=>validateBattle(mismatch));
  const old=createBattle('A01',{id:'old',ruleRevision:'1.8',ai:{version:1,difficulty:'beginner'}});assert.deepEqual(old.factions.filter(f=>f.id!=='P').map(f=>f.nextAiAtMs),[12000,13000,14000]);assert.equal(aiConfig(old)!.tier3At,80000);validateBattle(old);
});
for(const [map,template,seed]of [['A01','radial',101],['A02','pass',202],['A03','poisson',303]] as const)test(`${map}: beginner first dispatches at 5–6 seconds and keeps mild opening policy`,()=>{
  const b=createBattle(map,{id:map,ruleRevision:'1.8',firstDragCompleted:true,topology:{version:1,template,seed},pace:{version:1,durationMs:180000},ai:{version:2,difficulty:'beginner'}});
  assert.deepEqual(b.factions.filter(f=>f.id!=='P').map(f=>f.nextAiAtMs),[5000,5500,6000]);assert.equal(aiInterval(b),7000);
  assert.ok(!advanceSimulation(b,4999).some(e=>e.faction&&e.faction!=='P'));
  const events=advanceSimulation(b,6000),dispatches=events.filter(e=>e.type==='dispatch');assert.equal(dispatches.length,3);assert.deepEqual(dispatches.map(e=>e.atMs),[5000,5500,6000]);
  assert.ok(dispatches.every(e=>b.camps.find(c=>c.id===e.targetId)?.owner===null));assert.ok(!events.some(e=>e.type==='upgrade'||e.type==='card'));validateBattle(b);
  assert.equal(aiConfig(b)!.tier2At,30000);assert.equal(aiConfig(b)!.tier3At,80000);assert.equal(aiConfig(b)!.upgradeGap,15000);
});

test('a queued relay departing exactly at decisive start uses new speed, with one new dispatch only',()=>{
  const b=fixture(),source=b.camps[0]!,via=b.camps.find(c=>c.id==='A01-N4')!,target=b.camps.find(c=>c.id==='A01-N5')!;
  const distance=Math.hypot(source.x-via.x,source.y-via.y),duration=Math.max(1000,Math.ceil(1000*(distance-36)/20));
  quiet(b,135000-duration);via.owner='P';via.garrison=5;via.nextShotAtMs=b.gameMs+4800;
  assert.ok(applyBattleAction(b,{kind:'dispatch',faction:'P',sequence:1,sourceId:source.id,targetId:via.id,relayTargetId:target.id}).ok);
  assert.equal(b.armies[0]!.speed,20);assert.equal(b.armies[0]!.arrivalAtMs,135000);
  const events=advanceBattle(b,135000),relays=events.filter(e=>e.type==='dispatch');assert.equal(relays.length,1);assert.equal(relays[0]!.atMs,135000);assert.equal(b.armies[0]!.speed,27);assert.equal(b.armies[0]!.sourceId,via.id);assert.equal(b.armies[0]!.relayTargetId,undefined);validateBattle(b);
});

test('versioned AI plus decisive production produces identical whole-run and 250ms snapshots',()=>{
  const whole=fixture(),frames=cloneBattle(whole),all=advanceSimulation(whole,180000),pieces=[];
  for(let at=250;at<=180000&&frames.status==='running';at+=250)pieces.push(...advanceSimulation(frames,at));
  assert.deepEqual(frames,whole);assert.deepEqual(pieces,all);validateBattle(whole);
});
