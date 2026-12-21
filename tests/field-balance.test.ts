import {BASE_ACTIVE_IDS} from '../src/core/config.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import {scenario as createBattle} from './combat-fixture.ts';
import {applyBattleAction,advanceBattle,factionOf} from '../src/core/battle.ts';
import {controlPenalty,strategicTargetBonus} from '../src/core/ai-config.ts';
import {publicSnapshot} from '../src/core/ai.ts';
import {armyPosition,distance} from '../src/core/geometry.ts';
import {arrowDamage,defendedDamage,weaponDamage,weaponRange} from '../src/core/city-abilities.ts';
import {validateBattle} from '../src/app/validation.ts';
import type {Battle,Camp} from '../src/core/types.ts';

const fresh=()=>createBattle('A01',{strategyLoadout:BASE_ACTIVE_IDS,id:'balance',topology:{version:4,template:'radial',seed:101}});
const get=(b:Battle,id:string)=>b.camps.find(c=>c.id==='A01-'+id)!;
function send(b:Battle,from:Camp,to:Camp,march=false){
  const f=factionOf(b,from.owner)!;
  assert.ok(applyBattleAction(b,{kind:'dispatch',sourceId:from.id,targetId:to.id,faction:f.id,sequence:f.lastActionSequence+1,march}).ok);
  return b.armies.at(-1)!;
}
test('guard and wood retain fractional damage and piercing removes guard alone',()=>{
  const b=fresh(),c=get(b,'N5');c.owner='E1';c.ability='wood';
  assert.equal(defendedDamage(b,c,20),12);assert.equal(c.defenseCredit,8000);
  c.rampartUntil=400;assert.equal(defendedDamage(b,c,100),45);
  for(const wood of [false,true]){
    const b=fresh(),s=get(b,'N2'),t=get(b,'N5');
    s.owner='P';s.garrison=40;t.owner='E1';t.ability=wood?'wood':'grain';
    const wave=send(b,s,t),events=advanceBattle(b,wave.volleyCheckAtMs!);
    assert.equal(events.find(e=>e.reason==='volley'&&e.type==='garrison-loss')?.amount,wood?4:6);
    assert.equal(events.find(e=>e.type==='volley')?.protection,wood?'wood':undefined);
  }
});
test('each hostile column takes one defending volley, guard halves arrows with minimum one',()=>{
  assert.equal(arrowDamage(1,true),1);assert.equal(arrowDamage(7,true),3);
  for(const guard of [true,false]){
    const b=fresh(),s=get(b,'P1'),t=get(b,'N2');
    if(guard)s.type='fort';
    s.garrison=40;t.owner='E1';t.garrison=20;t.ability='wood';
    const a=send(b,s,t),at=a.arrivalAtMs;
    const e=advanceBattle(b,at-1).filter(e=>e.reason==='intercept');
    assert.equal(e.length,1);assert.ok(distance(e[0]!.position!,t)<=70);
    assert.equal(e[0]!.amount,guard?3:6);assert.equal(a.remainingCount,guard?17:14);
    assert.ok(!advanceBattle(b,at).some(e=>e.reason==='intercept'));
  }
});
test('cavalry impact scales surviving cavalry only, with no modifier against neutral camps or allied relief',()=>{
  for(const [type,owner,percent,loss] of [['archery','E1',15,23],['fort','E1',-15,13],['fort',null,undefined,20],['archery','P',undefined,0]] as const){
    const b=fresh(),s=get(b,'P1'),t=get(b,'N4');
    s.type='relay';s.garrison=40;t.owner=owner;t.type=type;t.ability='grain';t.garrison=35;
    // Same-tick arrivals isolate impact from a prior defensive salvo.
    const a=send(b,s,t);b.gameMs=a.arrivalAtMs-1;
    const hit=advanceBattle(b,a.arrivalAtMs).find(e=>e.type==='arrival')!;
    assert.equal(hit.counterPercent,percent);assert.equal(hit.defenderLoss??0,loss);
  }
});
test('oil entry follows real distance, not render time, and saves retain the slowdown',()=>{
  assert.equal(weaponDamage('fire',1),3);assert.equal(weaponDamage('fire',21),4);assert.equal(weaponDamage('fire',100,true),10);
  const b=fresh(),s=get(b,'P1'),t=get(b,'N2');s.garrison=50;t.owner='E1';t.nextShotAtMs=0;
  const wave=send(b,s,t,true),eta=wave.arrivalAtMs,split=structuredClone(b),initial=structuredClone(wave);
  const events=advanceBattle(b,eta);
  const hit=events.find(e=>e.ability==='fire')!;
  assert.ok(hit.atMs<eta&&distance(hit.position!,t)<=36&&distance(armyPosition(initial,hit.atMs-1),t)>36);
  assert.equal(hit.amount,Math.ceil((25-events.find(e=>e.reason==='intercept')!.amount!)*.15)+2);
  assert.equal(t.nextShotAtMs,hit.atMs+8000);assert.equal(wave.oilUntil,hit.atMs+2500);
  assert.ok(wave.arrivalAtMs>eta);validateBattle(b);
  const pieces=[];
  for(let time=43;time<hit.atMs;time+=43)pieces.push(...advanceBattle(split,time));
  pieces.push(...advanceBattle(split,hit.atMs));validateBattle(split);
  const copy=JSON.parse(JSON.stringify(split));pieces.push(...advanceBattle(copy,eta));
  assert.deepEqual(events,pieces);assert.deepEqual(copy,b);
  copy.armies[0].oilUntil+=5000;assert.throws(()=>validateBattle(copy));
  split.armies[0]!.interceptedAt=eta+1;assert.throws(()=>validateBattle(split));
});
test('stone siege hits only hostile adjacent cities, bypasses armour and leaves the last soldier',()=>{
  assert.ok(weaponRange('stone')>weaponRange('tower'));
  assert.equal(weaponDamage('stone',25),5);assert.equal(weaponDamage('stone',26),6);assert.equal(weaponDamage('stone',80),8);
  const b=fresh(),c=get(b,'N4'),enemy=get(b,'E1');
  c.owner='P';c.nextShotAtMs=4500;enemy.garrison=3;enemy.feintUntil=30000;
  // Suppress production without burning the target.
  delete b.tuningVersion;
  const events=advanceBattle(b,12000);
  assert.deepEqual(events.filter(e=>e.ability==='stone'&&e.type==='tower-shot').map(e=>[e.atMs,e.targetId,e.amount]),[[6000,enemy.id,2]]);
  assert.equal(enemy.garrison,1);assert.equal(enemy.owner,'E1');
});
test('two distinct AI casts cause an eight second, target-specific penalty and reset on expiry',()=>{
  const b=fresh(),target=get(b,'P1');
  for(const f of b.factions)f.nextAiAtMs=15000;
  const cast=(faction:'E1'|'E2')=>applyBattleAction(b,{kind:'card',cardId:'feint',targetId:target.id,faction,sequence:1});
  assert.ok(cast('E1').ok);assert.ok(!cast('E1').ok);
  assert.equal(controlPenalty(target,'E3',0),0);advanceBattle(b,10000);assert.ok(cast('E2').ok);
  validateBattle(b);const copy=JSON.parse(JSON.stringify(b));validateBattle(copy);
  assert.equal(controlPenalty(get(copy,'P1'),'E3',17999),65);
  assert.equal(controlPenalty(target,'E1',10000),0);assert.equal(controlPenalty(target,'E3',18000),0);
  assert.equal(controlPenalty(get(b,'N1'),'E3',10000),0);
  assert.equal(get(publicSnapshot(b,'E3'),'P1').controlHits,undefined);
  target.controlHits!.E1=10001;assert.throws(()=>validateBattle(b));
});
test('yellow targets a clear leader more aggressively without changing faction assets',()=>{
  const b=fresh();
  const t=get(b,'P1');t.garrison=50;
  for(const c of b.camps)if(!c.owner)c.owner='P';
  assert.equal(strategicTargetBonus(b,'E3',t),45);assert.equal(strategicTargetBonus(b,'E1',t),35);
});
