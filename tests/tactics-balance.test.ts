import test from 'node:test';
import assert from 'node:assert/strict';
import {createBattle,applyBattleAction,advanceBattle,factionOf} from '../src/core/battle.ts';
import {RAMPART,campCapacity,mobilizeCapacity,movementSpeed} from '../src/core/config.ts';
import {defendedDamage,weaponOf,weaponInterval} from '../src/core/city-abilities.ts';
import {cardTargetPreview} from '../src/render/battle-presentation.ts';
import {validateBattle} from '../src/app/validation.ts';
import {orderReady} from '../src/core/tactics.ts';
import type {Battle,Army} from '../src/core/types.ts';
const fresh=()=>createBattle('A01',{id:'balance',ruleRevision:'1.8',engagementVersion:1,topology:{version:1,template:'radial',seed:101}});
const cast=(b:Battle,id:'mobilize'|'supply'|'rampart'|'feint'|'barrage',target=b.camps[0]!,faction:'P'|'E1'='P')=>applyBattleAction(b,{kind:'card',cardId:id,targetId:target.id,faction,sequence:factionOf(b,faction)!.lastActionSequence+1});
test('v1.8 recruitment: 18 extra, 120% floored limit, full-city preview, persistence and natural production stop',()=>{
  const b=fresh(),c=b.camps[0]!,f=factionOf(b,'P')!;
  f.passives.fortification=1;const capacity=campCapacity(c,f);assert.equal(capacity,55);assert.equal(mobilizeCapacity(capacity),66);
  c.garrison=capacity;assert.equal(cardTargetPreview(b,'mobilize',c).valid,true);assert.ok(cast(b,'mobilize').ok);assert.equal(f.orders!.readyAt.mobilize,34000);
  const split=structuredClone(b);advanceBattle(b,6000);for(let t=1;t<=6000;t+=37)advanceBattle(split,t);advanceBattle(split,6000);assert.deepEqual(b,split);
  assert.equal(c.garrison,66);const invalid=structuredClone(b);invalid.camps[0]!.garrison=67;assert.throws(()=>validateBattle(invalid));assert.equal(cast(b,'supply').ok,false);validateBattle(b);
  advanceBattle(b,7000);assert.equal(c.garrison,66);
  f.orders!.readyAt.mobilize=0;const before=structuredClone(b);assert.equal(cast(b,'mobilize').ok,false);assert.deepEqual(b,before);
  const low=fresh(),plain=fresh();low.camps[0]!.garrison=plain.camps[0]!.garrison=1;assert.ok(cast(low,'mobilize').ok);advanceBattle(low,6000);advanceBattle(plain,6000);assert.equal(low.camps[0]!.garrison-plain.camps[0]!.garrison,18);
});
test('v1.8 supply: 10 immediate, 24-second cooldown, clipped capacity and invalid target atomicity',()=>{
  const b=fresh(),c=b.camps[0]!,f=factionOf(b,'P')!;c.garrison=10;
  const before=structuredClone(b);assert.equal(cast(b,'supply',b.camps.find(c=>c.owner==='E1')!).ok,false);assert.deepEqual(b,before);
  assert.ok(cast(b,'supply').ok);assert.equal(c.garrison,20);assert.equal(f.orders!.readyAt.supply,24000);
  advanceBattle(b,23999);assert.equal(orderReady(b,f,'supply'),false);advanceBattle(b,24000);assert.equal(orderReady(b,f,'supply'),true);
  c.garrison=49;assert.ok(cast(b,'supply').ok);assert.equal(c.garrison,50);
});
test('v1.8 mobilize: suppression prevents casting and pauses bonus until the original expiry',()=>{
  const b=fresh(),c=b.camps[0]!;c.garrison=10;c.feintUntil=1000;const before=structuredClone(b);assert.equal(cast(b,'mobilize').ok,false);assert.deepEqual(b,before);
  advanceBattle(b,1000);assert.ok(cast(b,'mobilize').ok);assert.ok(cast(b,'feint',c,'E1').ok);advanceBattle(b,8000);assert.equal(c.garrison,2);advanceBattle(b,14000);assert.equal(c.garrison,27);
});
test('v1.8 armour: multiplicative cap, guard, suppression, exact split hits and expiry',()=>{
  for(const [type,ability,expected] of [['barracks','wood',45],['fort','grain',45],['fort','wood',45]] as const){
    const b=fresh(),c=b.camps[0]!;c.type=type;c.ability=ability;c.rampartUntil=RAMPART.durationMs;
    assert.equal(defendedDamage(b,c,100),expected);c.defenseCredit=0;assert.equal(Array.from({length:100},()=>defendedDamage(b,c,1)).reduce((a,n)=>a+n,0),expected);
  }
  const b=fresh(),c=b.camps[0]!;assert.ok(cast(b,'rampart').ok);assert.ok(cast(b,'feint',c,'E1').ok);
  assert.equal(defendedDamage(b,c,100),70);assert.equal(c.rampartUntil,RAMPART.durationMs);
  c.feintUntil=2000;advanceBattle(b,2000);assert.equal(defendedDamage(b,c,100),55);advanceBattle(b,RAMPART.durationMs-1);assert.equal(defendedDamage(b,c,100),55);
  advanceBattle(b,RAMPART.durationMs);assert.equal(defendedDamage(b,c,100),100);
  c.feintUntil=8000;factionOf(b,'P')!.orders!.readyAt.rampart=0;const before=structuredClone(b);assert.equal(cast(b,'rampart').ok,false);assert.deepEqual(b,before);
  c.rampartUntil=b.gameMs+RAMPART.durationMs;c.type='fort';c.defenseCredit=0;assert.equal(defendedDamage(b,c,200),112);
});
test('v1.8 barrage: nearest, strongest, ID tie-break; range inclusive; piercing and clipped losses',()=>{
  const b=fresh(),c=b.camps.find(c=>c.id==='A01-N4')!;c.owner='E1';c.type='fort';c.ability='wood';c.rampartUntil=6000;c.garrison=4;c.defenseCredit=1234;
  const army=(id:string,d:number,count:number,faction:'P'|'E1'='E1'):Army=>({id,faction,sourceId:'A01-E1',targetId:c.id,troopType:'guard',initialCount:count,remainingCount:count,from:{x:c.x+d-18,y:c.y},to:{x:c.x+d+18,y:c.y},departedAtMs:0,arrivalAtMs:10000,speed:24,volleyState:null,volleyCheckAtMs:null,volleySkipReason:null});
  b.armies=[army('a-far',38,20),army('z-near',1,2),army('b-tie',2,10),army('a-tie',2,10),army('weak',2,9),army('outside',38.001,30),army('friend',0,30,'P')];
  const r=cast(b,'barrage',c);assert.ok(r.ok);assert.deepEqual(r.events.filter(e=>e.type==='army-loss').map(e=>[e.targetId,e.amount]),[['z-near',2],['a-tie',2],['b-tie',2]]);
  assert.equal(c.garrison,0);assert.equal(c.owner,'E1');assert.equal(c.defenseCredit,1234);assert.equal(factionOf(b,'P')!.orders!.readyAt.barrage,32000);
  factionOf(b,'P')!.orders!.readyAt.barrage=0;b.armies=b.armies.filter(a=>['a-far','outside','friend'].includes(a.id));assert.ok(cast(b,'barrage',c).ok);assert.equal(b.armies[0]!.remainingCount,18);assert.equal(b.armies[1]!.remainingCount,30);
});
test('v1.8 march: late cavalry reaches the march cap and saves round-trip',()=>{
  const b=createBattle('A02',{id:'march64',ruleRevision:'1.8'}),c=b.camps.find(c=>c.type==='relay')!,f=factionOf(b,'P')!;c.owner='P';c.garrison=30;f.passives.logistics=100000;
  b.pace={version:1,durationMs:180000};b.deadlineMs=180000;b.gameMs=140000;for(const city of b.camps){const weapon=weaponOf(b,city);city.nextShotAtMs=city.owner&&weapon?b.gameMs+weaponInterval(weapon,city.tier):null;}for(const f of b.factions)f.nextAiAtMs=150000;
  assert.equal(movementSpeed(b,c,f),42);assert.equal(movementSpeed(b,c,f,true),48);
  const target=b.camps.find(t=>t.id!==c.id&&applyBattleAction(structuredClone(b),{kind:'dispatch',sourceId:c.id,targetId:t.id,faction:'P',sequence:1}).ok)!;
  const normal=structuredClone(b);const action={kind:'dispatch' as const,sourceId:c.id,targetId:target.id,faction:'P' as const,sequence:1};assert.ok(applyBattleAction(normal,action).ok);assert.ok(applyBattleAction(b,{...action,march:true}).ok);assert.ok(b.armies[0]!.arrivalAtMs<normal.armies[0]!.arrivalAtMs);assert.equal(b.armies[0]!.speed,48);validateBattle(JSON.parse(JSON.stringify(b)));const invalid=structuredClone(b);invalid.armies[0]!.speed=48.01;assert.throws(()=>validateBattle(invalid));
});
test('v1.8 recruited overflow survives arrivals, while reinforcements cannot raise the overflow ceiling',()=>{
  for(const faction of ['P','E1'] as const){
    const b=fresh(),c=b.camps[0]!;c.garrison=58;
    const source=b.camps.find(x=>x.owner===faction&&x!==c)??b.camps.find(x=>x.owner==='E1')!;
    b.armies=[{id:'incoming',faction,sourceId:source.id,targetId:c.id,troopType:'infantry',initialCount:2,remainingCount:2,from:source,to:c,departedAtMs:0,arrivalAtMs:1000,speed:24,volleyState:null,volleyCheckAtMs:null,volleySkipReason:null}];
    advanceBattle(b,1000);assert.equal(c.garrison,faction==='P'?58:56);assert.equal(c.owner,'P');
  }
});
