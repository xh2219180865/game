import test from 'node:test';
import assert from 'node:assert/strict';
import {validateBattle} from '../src/app/validation.ts';
import {advanceBattle,applyBattleAction,createBattle,factionOf} from '../src/core/battle.ts';
import {advanceSimulation,chooseAiAction} from '../src/core/ai.ts';
import {SPREAD} from '../src/core/chibi.ts';
import {FEINT,MOBILIZE} from '../src/core/config.ts';
import type {Battle,FactionId} from '../src/core/types.ts';

const id=(n:number)=>'A05-N'+n;
const ship=(b:Battle,n:number)=>b.camps.find(c=>c.id===id(n))!;
function fleet(){
  const b=createBattle('A05',{id:'fleet',ai:{version:2,difficulty:'normal'},pace:{version:1,durationMs:180000}});
  for(const f of b.factions)f.nextAiAtMs=b.deadlineMs!+1; // physics-only fleet
  for(const n of [5,6,7,8])ship(b,n).owner='E1';
  return b;
}
function fire(b:Battle,n:number,faction:FactionId='P'){
  const r=applyBattleAction(b,{kind:'card',cardId:'feint',targetId:id(n),faction,sequence:factionOf(b,faction)!.lastActionSequence+1});
  assert.ok(r.ok);return r.events;
}
function launch(b:Battle,n:number,to:number,owner:FactionId,garrison:number){
  const source=ship(b,n);source.owner=owner;source.garrison=garrison;
  assert.ok(applyBattleAction(b,{kind:'dispatch',sourceId:id(n),targetId:id(to),sequence:1,faction:owner}).ok);
  return b.armies.at(-1)!.arrivalAtMs;
}

test('only adjacent enemy ships burn, exactly once, in north to south order, with actual player credit',()=>{
  const b=fleet();ship(b,3).owner='E1';
  const casts=fire(b,6);assert.equal(casts.length,1);
  assert.deepEqual(b.fireWarnings?.map(w=>w.targetId),[id(5),id(7)]);
  assert.equal(b.fireWarnings?.length,SPREAD.limit);
  advanceBattle(b,1999);assert.equal(ship(b,5).feintUntil,0);
  const at=advanceBattle(b,2000);
  assert.deepEqual(at.filter(e=>e.type==='fire-spread').map(e=>[e.atMs,e.sourceId,e.targetId,e.faction]),
    [[2000,id(6),id(5),'P'],[2000,id(6),id(7),'P']]);
  assert.equal(b.fireWarnings,undefined);
  assert.equal(ship(b,6).feintUntil,FEINT.durationMs);
  assert.equal(ship(b,5).feintUntil,5000);
  assert.equal(applyBattleAction(b,{kind:'card',cardId:'rampart',targetId:id(5),sequence:1,faction:'E1'}).ok,false);
  assert.equal(advanceBattle(b,7000).some(e=>e.type==='fire-spread'),false);
  assert.equal(b.strategyStats!.burned,13);assert.equal(b.strategyStats!.fireMs,13000);
  assert.deepEqual(b.maneuverUses,{feint:1});
  for(const c of b.camps){assert.equal(c.feintUntil,0);assert.equal(c.spreadUntil,undefined);assert.equal(c.playerFire,undefined);}
  validateBattle(b);
});

test('no route through banks, neutral ships, allies, third parties or ships occupied after the cast',()=>{
  for(const owner of [null,'P','E2'] as const){
    const b=fleet();ship(b,5).owner=owner;ship(b,7).owner=owner;ship(b,3).owner='E1';
    assert.equal(applyBattleAction(b,{kind:'card',cardId:'feint',targetId:'A05-P1',sequence:1,faction:'P'}).ok,false);
    fire(b,6);assert.equal(b.fireWarnings,undefined);ship(b,5).owner='E1';
    assert.ok(!advanceBattle(b,2100).some(e=>e.type==='fire-spread'));
  }
  const b=fleet();ship(b,3).owner='E1';fire(b,3);assert.equal(b.fireWarnings,undefined);
});

test('same-time competing sources resolve once in cast order, never adding burn time or another cast',()=>{
  for(const first of ['P','E3'] as const){
    const b=fleet();ship(b,8).owner=null;
    fire(b,7,first);fire(b,5,first==='P'?'E3':'P');validateBattle(b);
    const hits=advanceBattle(b,5000).filter(e=>e.type==='fire-spread');
    assert.equal(hits.length,1);assert.equal(hits[0]!.sourceId,id(7));assert.equal(hits[0]!.faction,first);
    assert.equal(b.strategyStats!.burned,first==='P'?8:5);
    assert.equal(ship(b,6).feintUntil,0);validateBattle(b);
  }
});

test('burning a warned ship cancels its incoming route, burning targets and extensions never trigger another wave',()=>{
  const b=fleet();fire(b,5);advanceBattle(b,1000);fire(b,6,'E2');
  assert.deepEqual(b.fireWarnings?.map(w=>w.targetId),[id(7)]);
  fire(b,6,'E3');validateBattle(b);
  const hits=advanceBattle(b,4000).filter(e=>e.type==='fire-spread');
  assert.deepEqual(hits.map(e=>e.targetId),[id(7)]);assert.equal(ship(b,6).feintUntil,15000);
  assert.equal(ship(b,8).feintUntil,0);
});

test('recruitment freezes for the real spread and a direct extension keeps its own credit and cadence',()=>{
  for(const playerFirst of [true,false]){
    const b=fleet();
    assert.ok(applyBattleAction(b,{kind:'card',cardId:'mobilize',targetId:id(6),faction:'E1',sequence:1}).ok);
    fire(b,5,playerFirst?'P':'E2');advanceBattle(b,2222);
    assert.equal(ship(b,6).mobilizeUntil,MOBILIZE.durationMs+3000);
    fire(b,6,playerFirst?'E2':'P');assert.equal(ship(b,6).feintUntil,12000);validateBattle(b);
    const budget=structuredClone(ship(b,6).bonusBudget);
    advanceBattle(b,5000);validateBattle(b);
    assert.deepEqual(ship(b,6).bonusBudget,budget);
    assert.deepEqual(ship(b,6).playerFire,playerFirst?undefined:[5000]);
    advanceBattle(b,7000);assert.equal(b.strategyStats!.burned,playerFirst?10:2);
    assert.equal(b.strategyStats!.fireMs,playerFirst?10000:2000);
  }
});

test('arrival wins an exact tie at either end and a recaptured ship cannot restore a severed route',()=>{
  for(const n of [5,6]){
    const b=fleet(),at=launch(b,3,6,'P',36);
    advanceBattle(b,at-2000);fire(b,n);validateBattle(b);
    const events=advanceBattle(b,at);
    assert.equal(ship(b,6).owner,'P');assert.ok(events.some(e=>e.type==='capture'));
    assert.ok(!events.some(e=>e.type==='fire-spread'));assert.equal(b.fireWarnings,undefined);
  }
  const b=fleet(),at=launch(b,3,6,'P',32);
  advanceBattle(b,500);assert.equal(launch(b,4,6,'E1',44),at+500);
  advanceBattle(b,at-900);fire(b,5);
  advanceBattle(b,at);assert.equal(ship(b,6).owner,'P');assert.equal(b.fireWarnings,undefined);
  advanceBattle(b,at+500);assert.equal(ship(b,6).owner,'E1');
  assert.ok(!advanceBattle(b,at+1100).some(e=>e.type==='fire-spread'));validateBattle(b);
});

test('a dead source leaves a second source eligible and loss of just one neighbor keeps the other edge',()=>{
  const b=fleet(),at=launch(b,3,6,'P',40);
  advanceBattle(b,at-1500);fire(b,6);fire(b,8,'E2');
  advanceBattle(b,at);
  assert.deepEqual(b.fireWarnings?.map(w=>w.sourceId),[id(8)]);
  assert.deepEqual(advanceBattle(b,at+500).filter(e=>e.type==='fire-spread').map(e=>e.faction),['E2']);
  const z=fleet(),t=launch(z,1,7,'P',40);
  advanceBattle(z,t-1500);fire(z,6);advanceBattle(z,t);
  assert.deepEqual(z.fireWarnings?.map(w=>w.targetId),[id(5)]);
});

test('a deadline clips the last burn and prevents a warning that cannot resolve before settlement',()=>{
  for(const left of [1999,2000,2001,3000]){
    const b=fleet();b.gameMs=b.deadlineMs!-left;
    fire(b,6);assert.equal(!!b.fireWarnings,left>2000);
    const events=advanceBattle(b,190000);assert.equal(events.at(-1)?.type,'result');
    assert.equal(events.filter(e=>e.type==='fire-spread').length,left>2000?2:0);
    assert.equal(b.strategyStats!.burned,left===3000?5:Math.floor(left/1000));
    assert.equal(b.gameMs,b.deadlineMs);assert.equal(b.fireWarnings,undefined);
    assert.deepEqual(advanceBattle(b,190000),[]);validateBattle(b);
  }
});

test('one-shot simulation matches paused JSON reloads at every warning, tick and expiry boundary',()=>{
  const b=fleet();advanceBattle(b,123);fire(b,6);
  let replay=structuredClone(b);const events=advanceSimulation(b,12000),actual=[];
  for(const at of [124,1123,2122,2123,2124,3122,3123,5122,5123,7123,12000]){
    actual.push(...advanceSimulation(replay,at));replay.status='paused';
    const frozen=JSON.stringify(replay);assert.deepEqual(advanceSimulation(replay,20000),[]);
    assert.equal(JSON.stringify(replay),frozen);replay=JSON.parse(frozen);validateBattle(replay);replay.status='running';
  }
  assert.deepEqual(actual,events);assert.deepEqual(replay,b);
});

test('invalid warnings, cross-map state, fake links, expired and malformed secondary burns fail closed',()=>{
  const b=fleet();fire(b,6);advanceBattle(b,500);validateBattle(b);
  const [w,z]=b.fireWarnings!;
  for(const bad of [null,[],[null],[w,w],[{...w,owner:'E3'}],[{...w,faction:'E1'}],[{...w,targetId:id(8)}],
    [{...w,sourceId:id(3)}],[{...w,atMs:500}],[{...w,atMs:2001}],[{...w,atMs:2000.1}],[w,z,w,z]]){
    assert.throws(()=>validateBattle({...b,fireWarnings:bad}),/连船/);
  }
  assert.throws(()=>validateBattle({...createBattle('A04',{id:'other'}),fireWarnings:[w]}),/连船/);
  advanceBattle(b,2000);validateBattle(b);
  for(const bad of [null,0,2000,4999,5001,5000.5]){
    const copy=structuredClone(b);ship(copy,5).spreadUntil=bad;assert.throws(()=>validateBattle(copy),/连船/);
  }
});

test('both AI levels prefer two real neighbors, avoid broken links and respect cooldown',()=>{
  for(const difficulty of ['beginner','normal'] as const){
    const b=fleet();b.ai!.difficulty=difficulty;b.gameMs=30000;
    const before=JSON.stringify(b),action=chooseAiAction(b,'E2');
    assert.equal(JSON.stringify(b),before);
    assert.deepEqual(action,{kind:'card',cardId:'feint',targetId:id(6),faction:'E2',sequence:1});
    assert.ok(applyBattleAction(b,action!).ok);assert.notEqual(chooseAiAction(b,'E2')?.cardId,'feint');
    assert.equal(advanceBattle(b,32000).filter(e=>e.type==='fire-spread').length,2);
  }
  const b=fleet();ship(b,7).owner=null;ship(b,8).owner=null;
  const at=launch(b,3,6,'P',40);advanceBattle(b,at-1000);
  assert.notEqual(chooseAiAction(b,'E2')?.cardId,'feint');
});
