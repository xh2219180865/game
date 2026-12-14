import test from 'node:test';
import assert from 'node:assert/strict';
import { advanceBattle, applyBattleAction, createBattle, factionOf } from '../src/core/battle.ts';
import { fraction } from '../src/core/fraction.ts';
import { campCapacity, movementSpeed } from '../src/core/config.ts';
import type { ActiveCardId, Battle, Camp, FactionId } from '../src/core/types.ts';

function fixture(ruleRevision:Battle['ruleRevision']='1.8'){const b=createBattle('A01',{id:'card-boundary',ruleRevision});const camp=b.camps.find(c=>c.owner==='P')!;camp.garrison=0;delete camp.ability;return {b,camp};}
function cast(b:Battle,id:Exclude<ActiveCardId,'march'>,target:Camp,faction:FactionId='P'){
  const result=applyBattleAction(b,{kind:'card',cardId:id,targetId:target.id,faction,sequence:factionOf(b,faction)!.lastActionSequence+1});assert.equal(result.ok,true);return result.events;
}
test('K28: cooldown, pause and finished battles reject every active card with a reason and no success event or mutation',()=>{
  for(const state of ['empty','paused','finished'] as const)for(const card of ['mobilize','supply','feint','march'] as const){
    const {b,camp}=fixture(),actor=factionOf(b,'P')!;camp.garrison=20;
    if(state==='empty')actor.orders!.readyAt[card]=1;else if(state==='paused')b.status='paused';else advanceBattle(b,240000);
    const before=JSON.stringify(b),action=card==='march'?{kind:'dispatch' as const,faction:'P' as const,sequence:1,sourceId:camp.id,targetId:'A01-N4',march:true}:{kind:'card' as const,cardId:card,faction:'P' as const,sequence:1,targetId:card==='feint'?'A01-E1':camp.id};
    const result=applyBattleAction(b,action);assert.equal(result.ok,false);if(!result.ok)assert.ok(result.reason.length>0);assert.deepEqual(result.events,[]);assert.equal(JSON.stringify(b),before);
  }
});
test('K01 K02: supply recovers after exactly 24 seconds and duplicate commands do nothing',()=>{
  const {b,camp}=fixture();
  for(let n=1;n<=5;n++){
    if(n>1){advanceBattle(b,(n-1)*24000);camp.garrison=0;}
    assert.deepEqual(cast(b,'supply',camp).map(e=>e.amount),[10]);assert.equal(camp.garrison,10);
    assert.equal(factionOf(b,'P')!.orders!.readyAt.supply,n*24000);
    const snapshot=JSON.stringify(b),duplicate=applyBattleAction(b,{kind:'card',cardId:'supply',targetId:camp.id,faction:'P',sequence:n});assert.equal(duplicate.ok,false);assert.deepEqual(duplicate.events,[]);assert.equal(JSON.stringify(b),snapshot);
  }
  const snapshot=JSON.stringify(b),empty=applyBattleAction(b,{kind:'card',cardId:'supply',targetId:camp.id,faction:'P',sequence:6});assert.equal(empty.ok,false);assert.deepEqual(empty.events,[]);assert.equal(JSON.stringify(b),snapshot);
});
test('K06: mobilization adds 18 over six seconds with independent natural production',()=>{
  const {b,camp}=fixture();camp.tier=3;const events=cast(b,'mobilize',camp);assert.equal(camp.garrison,0);assert.deepEqual(events.map(e=>e.amount),[0]);assert.equal(camp.mobilizeUntil,6000);assert.deepEqual(camp.bonusBudget,fraction(18));
  advanceBattle(b,1000);assert.equal(camp.garrison,4);assert.deepEqual(camp.credit,fraction(11,25));assert.deepEqual(camp.bonusBudget,fraction(15));
  advanceBattle(b,5000);assert.equal(camp.garrison,22);assert.deepEqual(camp.credit,fraction(1,5));assert.deepEqual(camp.bonusBudget,fraction(3));assert.equal(camp.mobilizeUntil,6000);
  advanceBattle(b,6000);assert.equal(camp.garrison,26);assert.deepEqual(camp.credit,fraction(16,25));assert.equal(camp.mobilizeUntil,0);assert.deepEqual(camp.bonusBudget,fraction(0));
});
test('K07: an extended budget increases duration without multiplying strength',()=>{
  const {b,camp}=fixture();b.gameMs=1000;camp.mobilizeUntil=6000;camp.bonusBudget=fraction(2);
  cast(b,'mobilize',camp);assert.equal(camp.mobilizeUntil-b.gameMs,11000);assert.deepEqual(camp.bonusBudget,fraction(20));assert.equal(factionOf(b,'P')!.orders!.readyAt.mobilize,35000);
  advanceBattle(b,2000);assert.equal(camp.garrison,3);assert.deepEqual(camp.credit,fraction(9,10));assert.deepEqual(camp.bonusBudget,fraction(17));
});
test('K08 K23: exact expiry retains produced credit and a new order starts a fresh budget',()=>{
  const {b,camp}=fixture();cast(b,'mobilize',camp);advanceBattle(b,6000);
  assert.equal(camp.garrison,23);assert.deepEqual(camp.credit,fraction(2,5));assert.equal(camp.mobilizeUntil,0);assert.deepEqual(camp.bonusBudget,fraction(0));
  advanceBattle(b,33999);const before=structuredClone(b);
  assert.equal(applyBattleAction(b,{kind:'card',cardId:'mobilize',targetId:camp.id,faction:'P',sequence:2}).ok,false);assert.deepEqual(b,before);
  advanceBattle(b,34000);cast(b,'mobilize',camp);assert.equal(camp.mobilizeUntil,40000);assert.deepEqual(camp.bonusBudget,fraction(18));
});
test('K09 K10: suppression freezes credit, bonus budget and timer, prevents new orders and burns garrison',()=>{
  const {b,camp}=fixture();camp.garrison=10;cast(b,'mobilize',camp);advanceBattle(b,1000);cast(b,'feint',camp,'E1');
  const credit=structuredClone(camp.credit),budget=structuredClone(camp.bonusBudget);
  advanceBattle(b,8000);assert.equal(camp.garrison,6);assert.deepEqual(camp.credit,credit);assert.deepEqual(camp.bonusBudget,budget);
  assert.equal(camp.mobilizeUntil,13000);assert.equal(camp.feintUntil,0);advanceBattle(b,13000);assert.equal(camp.garrison,26);
  const fresh=fixture();cast(fresh.b,'feint',fresh.camp,'E1');const before=structuredClone(fresh.b);
  const result=applyBattleAction(fresh.b,{kind:'card',cardId:'mobilize',targetId:fresh.camp.id,faction:'P',sequence:1});
  assert.equal(result.ok,false);if(!result.ok)assert.match(result.reason,/停产/);assert.deepEqual(fresh.b,before);
});
test('K11: two factions extend suppression without resetting tower cadence',()=>{
  const {b,camp}=fixture(),tower=b.camps.find(c=>c.owner==='E1')!;Object.assign(tower,{type:'fort',ability:'tower',garrison:20,x:0,y:0,nextShotAtMs:2000});Object.assign(camp,{x:100,y:0,garrison:20});
  const first=cast(b,'feint',tower);assert.equal(tower.feintUntil,7000);assert.ok(first.every(e=>e.type==='card'&&e.amount===0));assert.equal(tower.garrison,20);
  assert.ok(!advanceBattle(b,2000).some(e=>e.type==='tower-shot'));assert.equal(tower.nextShotAtMs,4000);const counts=b.camps.map(c=>c.garrison);cast(b,'feint',tower,'E2');
  assert.equal(tower.feintUntil-b.gameMs,12000);assert.deepEqual(b.camps.map(c=>c.garrison),counts);assert.equal(tower.nextShotAtMs,4000);
  const silent=advanceBattle(b,13999);assert.ok(!silent.some(e=>e.type==='tower-shot'));assert.equal(tower.garrison,7);
  const resumed=advanceBattle(b,14000);assert.equal(tower.feintUntil,0);assert.equal(tower.nextShotAtMs,16000);assert.equal(resumed.filter(e=>e.type==='tower-shot'&&e.sourceId===tower.id).length,1);
});
test('K12: suppression rejects friendly and neutral camps but accepts an empty enemy camp',()=>{
  const {b,camp}=fixture(),neutral=b.camps.find(c=>c.owner===null)!,enemy=b.camps.find(c=>c.owner==='E1')!;
  for(const target of [camp,neutral]){const before=JSON.stringify(b),result=applyBattleAction(b,{kind:'card',cardId:'feint',targetId:target.id,faction:'P',sequence:1});assert.equal(result.ok,false);assert.deepEqual(result.events,[]);assert.equal(JSON.stringify(b),before);}
  enemy.garrison=0;cast(b,'feint',enemy);advanceBattle(b,7000);assert.equal(enemy.garrison,0);assert.equal(enemy.owner,'E1');assert.equal(enemy.feintUntil,0);advanceBattle(b,8112);assert.equal(enemy.garrison,1);
});
test('H05: a suppressed tower can send and receive friendly reinforcements without clearing suppression',()=>{
  for(const inbound of [false,true]){
    const {b}=fixture(),tower=b.camps.find(c=>c.id==='A01-N5')!,ally=b.camps.find(c=>c.id==='A01-N3')!;
    ally.x=tower.x+60;ally.y=tower.y;delete ally.ability;Object.assign(ally,{owner:'E1',type:'barracks',garrison:20});tower.owner='E1';tower.garrison=20;tower.nextShotAtMs=2000;cast(b,'feint',tower);
    const source=inbound?ally:tower,target=inbound?tower:ally;
    const sent=applyBattleAction(b,{kind:'dispatch',faction:'E1',sequence:1,sourceId:source.id,targetId:target.id});
    assert.equal(sent.ok,true);assert.equal(source.garrison,10);assert.equal(b.armies[0]!.remainingCount,10);
    assert.equal(b.armies[0]!.troopType,inbound?'infantry':'guard');
    const at=b.armies[0]!.arrivalAtMs;assert.ok(at<4000);
    const events=advanceBattle(b,at);
    assert.equal(b.armies.length,0);assert.equal(tower.feintUntil,7000);assert.equal(tower.owner,'E1');
    assert.equal(tower.garrison,(inbound?30:10)-Math.floor(at/1000));
    assert.equal(ally.garrison,(inbound?10:30)+Math.floor(.9*at/1000));
    assert.ok(events.some(e=>e.type==='arrival'&&e.reason==='friendly'&&e.targetId===target.id));
    assert.ok(events.some(e=>e.type==='garrison-change'&&e.targetId===target.id&&e.amount===10));
    assert.ok(!events.some(e=>e.type==='capture'||e.type==='tower-shot'));
  }
});
test('K29: twenty premature orders cannot renew a cooldown, different factions can extend suppression',()=>{
  const {b,camp}=fixture();cast(b,'mobilize',camp);
  const before=structuredClone(b);
  for(let i=2;i<=21;i++)assert.equal(applyBattleAction(b,{kind:'card',cardId:'mobilize',targetId:camp.id,sequence:i,faction:'P'}).ok,false);
  assert.deepEqual(b,before);
  const enemy=b.camps.find(c=>c.owner==='E1')!;
  for(const id of ['P','E2','E3'] as const){cast(b,'feint',enemy,id);assert.equal(factionOf(b,id)!.orders!.readyAt.feint,34000);}
  assert.equal(enemy.feintUntil,21000);advanceBattle(b,21000);assert.equal(enemy.feintUntil,0);
  advanceBattle(b,34000);cast(b,'feint',enemy);assert.equal(enemy.feintUntil,41000);
});
test('K16: losing the last camp resolves before a supply command and cannot resurrect the faction',()=>{
  const {b,camp}=fixture(),enemy=b.camps.find(c=>c.id==='A01-N4')!;camp.feintUntil=1000000;Object.assign(enemy,{owner:'E1',x:camp.x+116,y:camp.y,garrison:20});
  assert.equal(applyBattleAction(b,{kind:'dispatch',faction:'E1',sequence:1,sourceId:enemy.id,targetId:camp.id}).ok,true);advanceBattle(b,b.armies[0]!.arrivalAtMs);
  assert.equal(factionOf(b,'P')!.eliminated,true);assert.equal(b.status,'finished');const before=JSON.stringify(b),result=applyBattleAction(b,{kind:'card',cardId:'supply',faction:'P',sequence:1,targetId:camp.id});
  assert.equal(result.ok,false);assert.deepEqual(result.events,[]);assert.equal(JSON.stringify(b),before);assert.equal(factionOf(b,'P')!.orders!.readyAt.supply,0);
});
test('K25: cavalry with three logistics layers and march charges and keeps that journey through upgrade and source capture',()=>{
  const {b,camp}=fixture(),actor=factionOf(b,'P')!,target=b.camps.find(c=>c.id==='A01-N4')!,enemy=b.camps.find(c=>c.id==='A01-N2')!;
  for(const c of b.camps){c.feintUntil=1000000;c.nextShotAtMs=null;}Object.assign(camp,{type:'relay',tier:2,garrison:90});actor.passives.logistics=3;
  b.camps.find(c=>c.id==='A01-N3')!.owner='P';target.x=camp.x+1000;target.y=camp.y;
  assert.equal(applyBattleAction(b,{kind:'dispatch',faction:'P',sequence:1,sourceId:camp.id,targetId:target.id,march:true}).ok,true);const army=b.armies[0]!;
  assert.equal(army.speed,48);assert.equal(army.troopType,'cavalry');assert.equal(army.arrivalAtMs,Math.ceil(964000/army.speed));assert.equal(actor.orders!.readyAt.march,24000);
  const journey={speed:army.speed,arrival:army.arrivalAtMs,troop:army.troopType};camp.garrison=65;cast(b,'supply',camp);
  assert.equal(camp.garrison,75);assert.equal(applyBattleAction(b,{kind:'upgrade',faction:'P',sequence:7,targetId:camp.id}).ok,true);assert.equal(camp.tier,3);assert.equal(camp.garrison,50);
  Object.assign(enemy,{owner:'E1',x:camp.x+50,y:camp.y,tier:3,garrison:140});applyBattleAction(b,{kind:'dispatch',faction:'E1',sequence:1,sourceId:enemy.id,targetId:camp.id});advanceBattle(b,1000);
  assert.equal(camp.owner,'E1');assert.equal(factionOf(b,'P')!.eliminated,false);assert.ok(b.armies.includes(army));assert.deepEqual({speed:army.speed,arrival:army.arrivalAtMs,troop:army.troopType},journey);
});
test('K17: occupation removes actually cast mobilization and suppression without transferring their credit or budget',()=>{
  const {b,camp}=fixture(),enemy=b.camps.find(c=>c.id==='A01-N4')!;camp.garrison=14;enemy.owner='E1';enemy.garrison=2;enemy.credit=fraction(1,2);
  cast(b,'mobilize',enemy,'E1');cast(b,'feint',enemy);assert.equal(enemy.mobilizeUntil,13000);assert.equal(enemy.feintUntil,7000);assert.deepEqual(enemy.bonusBudget,fraction(18));
  assert.equal(applyBattleAction(b,{kind:'dispatch',faction:'P',sequence:2,sourceId:camp.id,targetId:enemy.id}).ok,true);advanceBattle(b,b.armies[0]!.arrivalAtMs);
  assert.equal(enemy.owner,'P');assert.equal(enemy.garrison,7);assert.equal(enemy.mobilizeUntil,0);assert.equal(enemy.feintUntil,0);assert.deepEqual(enemy.credit,fraction(0));assert.deepEqual(enemy.bonusBudget,fraction(0));
});
test('K24: a captured first-tier camp uses fifty-nine capacity without free troops and clips only actual overflow',()=>{
  for(const sent of [6,60]){const {b,camp}=fixture(),enemy=b.camps.find(c=>c.id==='A01-N4')!,actor=factionOf(b,'P')!;actor.passives.fortification=3;enemy.owner='E1';camp.tier=3;camp.garrison=sent*2;enemy.garrison=4;enemy.x=camp.x+50;enemy.y=camp.y;delete enemy.ability;
    assert.equal(applyBattleAction(b,{kind:'dispatch',faction:'P',sequence:1,sourceId:camp.id,targetId:enemy.id}).ok,true);const events=advanceBattle(b,b.armies[0]!.arrivalAtMs);assert.equal(enemy.owner,'P');assert.equal(enemy.tier,1);assert.equal(campCapacity(enemy,actor),59);assert.equal(enemy.garrison,sent===6?2:56);assert.equal(events.find(e=>e.type==='overflow'&&e.targetId===enemy.id)?.amount??0,0);
  }
});
test('R10: production earned before upgrading or mobilizing keeps its exact credit without a duplicate soldier',()=>{
  const {b,camp}=fixture();camp.garrison=29;advanceBattle(b,1112);assert.equal(camp.garrison,30);assert.deepEqual(camp.credit,fraction(1,1250));
  assert.equal(applyBattleAction(b,{kind:'upgrade',faction:'P',sequence:1,targetId:camp.id}).ok,true);assert.equal(camp.garrison,20);assert.deepEqual(camp.credit,fraction(1,1250));
  advanceBattle(b,1966);assert.equal(camp.garrison,20);advanceBattle(b,1967);assert.equal(camp.garrison,21);
  const credit=camp.credit;cast(b,'mobilize',camp);assert.deepEqual(camp.credit,credit);
  advanceBattle(b,2206);assert.equal(camp.garrison,21);advanceBattle(b,2207);assert.equal(camp.garrison,22);
});
test('R20: high-logistics cavalry on a short route keeps the one-second floor and rejects a useless capped march',()=>{
  const {b,camp}=fixture(),actor=factionOf(b,'P')!,target=b.camps.find(c=>c.id==='A01-N4')!;camp.type='relay';camp.garrison=20;actor.passives.logistics=10000;target.x=camp.x+50;target.y=camp.y;
  assert.equal(movementSpeed(b,camp,actor,true),48);const before=JSON.stringify(b),result=applyBattleAction(b,{kind:'dispatch',faction:'P',sequence:1,sourceId:camp.id,targetId:target.id,march:true});assert.equal(result.ok,false);assert.equal(JSON.stringify(b),before);
  assert.equal(applyBattleAction(b,{kind:'dispatch',faction:'P',sequence:1,sourceId:camp.id,targetId:target.id}).ok,true);assert.equal(b.armies[0]!.arrivalAtMs,1000);assert.ok(b.armies[0]!.speed<=36);assert.equal(actor.orders!.readyAt.march,0);
});
