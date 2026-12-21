import {BASE_ACTIVE_IDS,MOVEMENT,RECALL} from '../src/core/config.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import {scenario as createBattle} from './combat-fixture.ts';
import {advanceBattle,applyBattleAction,factionOf} from '../src/core/battle.ts';
import {weaponInterval,weaponOf} from '../src/core/city-abilities.ts';
import {COMBOS,type ComboId} from '../src/core/strategy-combos.ts';
import {placeAmbush,recallSpeed,roadId} from '../src/core/maneuvers.ts';
import type {ActiveCardId,Battle,BattleEvent,FactionId} from '../src/core/types.ts';
import {validateBattle} from '../src/app/validation.ts';


const target='A01-N5',road=roadId('A01-N3',target);
const camp=(b:Battle,id=target)=>b.camps.find(c=>c.id===id)!;
function field(defending=false,garrison=25,extra?:ActiveCardId|ActiveCardId[]){
  const extras=Array.isArray(extra)?extra:extra?[extra]:[];
  const loadout=[...new Set<ActiveCardId>([...extras,'march','supply','feint','barrage','rampart','mobilize'])];
  const b=createBattle('A01',{id:'combos',topology:{version:4,template:'radial',seed:101},
    strategyLoadout:extras.length?loadout:BASE_ACTIVE_IDS});
  for(const [n,owner,count] of [[5,defending?'P':'E1',garrison],[4,'P',40],[3,'E1',36]] as const){
    const c=camp(b,'A01-N'+n),weapon=weaponOf(b,c);
    Object.assign(c,{owner,garrison:count,nextShotAtMs:weapon?weaponInterval(weapon,c.tier):null});
  }
  validateBattle(b);
  return b;
}
function cast(b:Battle,cardId:Exclude<ActiveCardId,'march'>,targetId=target,faction:FactionId='P'){
  const r=applyBattleAction(b,{kind:'card',cardId,targetId,faction,sequence:factionOf(b,faction)!.lastActionSequence+1});
  assert.ok(r.ok,JSON.stringify(r));return r.events;
}
function send(b:Battle,n:number,march=false,targetId=target){
  const sourceId='A01-N'+n,faction=camp(b,sourceId).owner!;
  const r=applyBattleAction(b,{kind:'dispatch',sourceId,targetId,march,faction,sequence:factionOf(b,faction)!.lastActionSequence+1});
  assert.ok(r.ok,JSON.stringify(r));return b.armies.at(-1)!;
}
const hits=(events:BattleEvent[])=>events.flatMap(e=>e.combo?[e.combo]:[]);

test('recall remembers a forced march through a road replan and a save without restoring the charge',()=>{
  assert.ok(recallSpeed(MOVEMENT.speedLimit)<RECALL.speedLimit,'normal and forced recalls must remain distinguishable');
  for(const march of [false,true]){
    const b=field(true,50,'recall'),a=send(b,5,march,'A01-N4');
    advanceBattle(b,900);
    assert.deepEqual(hits(cast(b,'recall',a.id)),march?['return']:[]);
    assert.equal(a.charging,undefined);
    assert.equal(factionOf(b,'P')!.orders!.readyAt.recall-b.gameMs,march?16000:20000);
    advanceBattle(b,1000);
    placeAmbush(b,roadId(a.sourceId,a.targetId),'E1');
    assert.equal(a.maneuver!.segments[0]!.atMs,1000);
    b.status='paused';
    const restored:Battle=JSON.parse(JSON.stringify(b));validateBattle(restored);
    restored.status='running';
    const until=a.arrivalAtMs+(march?6000:4000);
    advanceBattle(restored,a.arrivalAtMs);validateBattle(restored);
    assert.equal(camp(restored).recallUntil,until);
    advanceBattle(restored,until-1);assert.equal(camp(restored).recallUntil,until);
    advanceBattle(restored,until);assert.equal(camp(restored).recallUntil,undefined);
  }
});

function scenario(id:ComboId,miss=false){
  if(id==='raid'){
    const b=field(false,24);cast(b,'feint');advanceBattle(b,miss?2119:2118);
    return {b,at:send(b,4,true).arrivalAtMs};
  }
  if(id==='cutoff'){
    const b=field(false,5,'ambush');cast(b,'ambush',road);
    const at=send(b,4,true).arrivalAtMs;
    advanceBattle(b,at-4633+Number(miss));
    assert.ok(send(b,3).arrivalAtMs>at);
    return {b,at};
  }
  if(id==='firestorm'){
    const b=field(false,miss?6:25);
    if(!miss)cast(b,'feint');
    return {b,at:1000,castNow:()=>cast(b,'barrage')};
  }
  if(id==='muster'){
    const b=field(true,25);
    if(!miss)cast(b,'mobilize');
    return {b,at:1000,castNow:()=>cast(b,'supply')};
  }
  if(id==='return'){
    const b=field(true,50,'recall'),at=send(b,3).arrivalAtMs;
    const a=send(b,5,false,'A01-N4');
    advanceBattle(b,miss?357:358);cast(b,'recall',a.id);
    advanceBattle(b,a.arrivalAtMs);
    assert.equal(camp(b).recallUntil,at+(miss?-1:1));
    return {b,at};
  }
  if(id==='mutiny'){
    const b=field(false,25,['ambush','defection']);
    const a=send(b,3);
    if(!miss)cast(b,'ambush',road);
    return {b,at:1000,castNow:()=>cast(b,'defection',a.id)};
  }
  if(id==='sweeping'){
    const b=field(false,5,['surrender','march']);
    if(!miss)cast(b,'surrender');
    return {b,at:send(b,4,true).arrivalAtMs};
  }
  if(id==='ruin'){
    const b=field(false,25,['breach','barrage']);
    camp(b).tier=2;
    if(!miss)cast(b,'breach');
    return {b,at:1000,castNow:()=>cast(b,'barrage')};
  }
  if(id==='bulwark'){
    const b=field(true,30,['rampart','recall']);
    const a=send(b,5,false,'A01-N4');
    advanceBattle(b,900);cast(b,'recall',a.id);
    if(!miss)cast(b,'rampart');
    return {b,at:a.arrivalAtMs};
  }
  if(id==='flank'){
    const b=field(false,5,['ambush','march']);
    if(!miss)cast(b,'ambush',roadId('A01-N4',target));
    return {b,at:send(b,4,true).arrivalAtMs};
  }
  if(id==='pierce'){
    const b=field(false,5,['barrage','march']);
    if(!miss)cast(b,'barrage');
    return {b,at:send(b,4,true).arrivalAtMs};
  }
  const b=field(true);
  if(id==='fortress'){
    if(miss)cast(b,'supply');
    const at=send(b,3).arrivalAtMs;
    if(!miss)cast(b,'supply');
    cast(b,'rampart');return {b,at};
  }
  send(b,4,true);
  advanceBattle(b,miss?247:249);
  const at=send(b,3).arrivalAtMs;
  assert.equal(at,4881+(miss?-1:1));
  return {b,at};
}

// Compare uninterrupted resolution with a cold reload just before the event.

for(const id of Object.keys(COMBOS) as ComboId[])test(id+' uses actual outcomes and survives pause',()=>{
  for(const miss of [false,true]){
    const sc=scenario(id,miss) as {b:Battle;at:number;castNow?:()=>BattleEvent[]};
    const {b,at,castNow}=sc;
    if(castNow){
      const events=castNow();validateBattle(b);
      assert.deepEqual(hits(events),miss?[]:[id]);
      continue;
    }
    const ref=structuredClone(b),expected=advanceBattle(ref,at);
    const events=advanceBattle(b,at-1);
    b.status='paused';assert.deepEqual(advanceBattle(b,at),[]);
    const restored:Battle=JSON.parse(JSON.stringify(b));validateBattle(restored);
    restored.status='running';events.push(...advanceBattle(restored,at));validateBattle(restored);
    assert.deepEqual(events,expected);assert.deepEqual(restored,ref);
    assert.deepEqual(hits(events),miss?[]:[id]);
    if(id!=='firestorm'&&id!=='ruin'&&id!=='mutiny')assert.equal(camp(restored).owner,'P');
  }
});

test('fire evidence is scoped to one player cast, regardless of hit order',()=>{
  const b=field();cast(b,'feint');advanceBattle(b,1000);
  assert.deepEqual(hits(cast(b,'barrage')),['firestorm']);
  assert.deepEqual(hits(advanceBattle(b,7000)),[]);
  assert.equal(camp(b).fireHit,undefined);
  const queued=field(false,12);cast(queued,'feint',target,'E2');cast(queued,'feint');
  cast(queued,'barrage');
  assert.deepEqual(hits(advanceBattle(queued,7000)),[]);
  assert.equal(camp(queued).fireHit,undefined);
  const other=field(false,10);cast(other,'feint',target,'E2');cast(other,'feint');
  const at=send(other,4,true).arrivalAtMs;
  assert.deepEqual(hits(advanceBattle(other,at)),[]);assert.equal(camp(other).owner,'P');
  assert.equal(camp(other).playerFire,undefined);
});

test('the last burn belongs to the ending cast, even when the next cast is already queued',()=>{
  const b=field(false,0);cast(b,'feint');cast(b,'feint',target,'E2');
  advanceBattle(b,6000);cast(b,'supply',target,'E1');
  const events=cast(b,'barrage');
  assert.deepEqual(hits(events),['firestorm']);
  assert.equal(camp(b).fireHit,undefined);
});

test('a first burn and forced capture at the same millisecond give one capture credit',()=>{
  const b=field(false,0);cast(b,'feint');advanceBattle(b,1119);
  const at=send(b,4,true).arrivalAtMs;assert.equal(at,6000);
  advanceBattle(b,at-1);cast(b,'supply',target,'E1');
  const events=advanceBattle(b,at);
  assert.equal(b.strategyStats!.burned,1);assert.deepEqual(hits(events),['raid']);
  assert.equal(camp(b).fireHit,undefined);
});

test('losing the target clears pending defense even if the same column later reaches it',()=>{
  const b=field(true,1);
  camp(b,'A01-N3').garrison=50;
  const later=send(b,4,true);
  const wave=send(b,3);
  cast(b,'supply');
  assert.ok(wave.suppliedAgainst);
  assert.deepEqual(hits(advanceBattle(b,wave.arrivalAtMs)),[]);
  assert.equal(camp(b).owner,'E1');assert.ok(later.targetChanged);
  assert.deepEqual(hits(advanceBattle(b,later.arrivalAtMs)),[]);
  assert.equal(camp(b).owner,'P');validateBattle(b);
});

test('simultaneous aid and attack count, a completely overflowed earlier arrival does not',()=>{
  for(const [delay,expected] of [[248,['relief']],[249,[]]] as const){
    const b=field(true,160);send(b,4,true);advanceBattle(b,delay);
    const at=send(b,3).arrivalAtMs,events=advanceBattle(b,at);
    assert.deepEqual(hits(events),expected);
    if(delay===249)assert.ok(events.some(e=>e.type==='overflow'&&e.atMs===4881&&e.amount===20));
  }
});

test('one credit per clash, wall plus supply outranks simultaneous forced reinforcements',()=>{
  const b=field(true);send(b,4,true);advanceBattle(b,248);
  const at=send(b,3).arrivalAtMs;cast(b,'rampart');cast(b,'supply');
  const events=advanceBattle(b,at);
  assert.deepEqual(hits(events),['fortress']);
  assert.ok(events.find(e=>e.combo)!.rampartBlocked!>0);
});

test('cutoff declines a dead column or a contested slowdown, raid takes priority on a real overlap',()=>{
  for(const mode of ['dead','overlap','raid']){
    const b=field(false,6,'ambush');cast(b,'ambush',road);
    if(mode==='overlap'){
      factionOf(b,'E2')!.orders!.equipped[0]='ambush';
      cast(b,'ambush',road,'E2');
    }
    if(mode==='raid')cast(b,'feint');
    if(mode==='dead')camp(b,'A01-N3').garrison=2;
    const at=send(b,4,true).arrivalAtMs,a=send(b,3);
    const events=advanceBattle(b,at);
    assert.equal(b.armies.includes(a),mode!=='dead');
    assert.equal(camp(b).owner,'P');
    assert.deepEqual(hits(events),mode==='raid'?['raid']:[]);
  }
});

test('tampered pending evidence  fail validation',()=>{
  const {b}=scenario('fortress');b.armies[0]!.suppliedAgainst=b.nextEventId;
  assert.throws(()=>validateBattle(b),/援军组合/);
  const {b:fire}=scenario('firestorm');advanceBattle(fire,1000);camp(fire).fireHit!.kind='both';
  assert.throws(()=>validateBattle(fire),/火攻组合/);
});
