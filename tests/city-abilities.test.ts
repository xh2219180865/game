import {BASE_ACTIVE_IDS} from '../src/core/config.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createBattle, applyBattleAction, advanceBattle, factionOf } from '../src/core/battle.ts';
import { advanceSimulation } from '../src/core/ai.ts';
import { cityAbilityLayout, CITY_ABILITY_IDS, defendedDamage, weaponOf, weaponInterval } from '../src/core/city-abilities.ts';
import { generateTopology, PRESET_SEEDS, TEMPLATE_MAPS } from '../src/core/topology.ts';
import { productionRate } from '../src/core/config.ts';
import { asNumber } from '../src/core/fraction.ts';
import { validateBattle } from '../src/app/validation.ts';
import { orderReady } from '../src/core/tactics.ts';
import { cardTargetPreview } from '../src/render/battle-presentation.ts';
import type { Army, Battle, Camp, CityAbility, TopologyTemplate } from '../src/core/types.ts';

function fresh(template:TopologyTemplate='radial',seed=PRESET_SEEDS[template]):Battle {
  return createBattle(TEMPLATE_MAPS[template],{strategyLoadout:BASE_ACTIVE_IDS,id:'city-abilities',ruleRevision:'1.8',topology:{version:1,template,seed}});
}
function owned(b:Battle,ability:CityAbility,owner:'P'|'E1'='P'):Camp {
  const c=b.camps.find(c=>c.ability===ability)!;assert.ok(c,ability);c.owner=owner;
  const kind=weaponOf(b,c);c.nextShotAtMs=kind?b.gameMs+weaponInterval(kind,c.tier):null;
  c.garrison=30;return c;
}
function army(b:Battle,target:Camp,x:number,y:number,count=20):Army {
  return {id:`test:${b.nextEntityId++}`,sourceId:'A01-E1',targetId:target.id,faction:'E1',troopType:'infantry',initialCount:count,remainingCount:count,
    from:{x:x-18,y},to:{x:x+18,y},departedAtMs:0,arrivalAtMs:20000,speed:24,volleyState:null,volleyCheckAtMs:null,volleySkipReason:null,inspired:false};
}

test('city abilities: all six exist, equal starts, deterministic maps and restrained bridge abilities',()=>{
  for(const template of ['radial','pass','poisson'] as const)for(const seed of [PRESET_SEEDS[template],...Array.from({length:24},(_,i)=>i),0xffffffff]){
    const b=fresh(template,seed);validateBattle(b);
    assert.deepEqual(new Set(b.camps.map(c=>c.ability)),new Set(CITY_ABILITY_IDS));
    assert.ok(b.camps.filter(c=>c.owner).every(c=>c.ability==='grain'));
    assert.deepEqual(b.camps.map(c=>[c.id,c.ability]),[...cityAbilityLayout(generateTopology(b.topology!),seed)] .sort((a,z)=>b.camps.findIndex(c=>c.id===a[0])-b.camps.findIndex(c=>c.id===z[0])));
    if(template==='pass')assert.deepEqual(['N2','N5'].map(id=>b.camps.find(c=>c.id===`A02-${id}`)!.ability),['tower','wood']);
  }
});

test('city abilities: grain boosts natural production only, including exact split-frame simulation',()=>{
  const b=fresh(),c=b.camps.find(c=>c.owner==='P')!;
  assert.equal(asNumber(productionRate(b,c,factionOf(b,'P'),0)),1.17);
  applyBattleAction(b,{kind:'card',cardId:'mobilize',faction:'P',sequence:1,targetId:c.id});
  const split=structuredClone(b);advanceBattle(b,6000);for(let t=17;t<6000;t+=17)advanceBattle(split,t);advanceBattle(split,6000);
  assert.deepEqual(split,b);assert.equal(c.garrison,42);assert.equal(b.strategyStats!.recruits,15);
  const neutral=b.camps.find(c=>!c.owner)!;assert.equal(asNumber(productionRate(b,neutral,undefined,0)),0);
});

test('city abilities: wood reduces accumulated damage, not every individual hit rounded to invulnerability',()=>{
  const b=fresh(),c=owned(b,'wood');
  assert.equal(Array.from({length:5},()=>defendedDamage(b,c,1)).reduce((a,z)=>a+z,0),4);
  assert.equal(c.defenseCredit,0);assert.equal(defendedDamage(b,c,10),8);
  c.feintUntil=6000;assert.equal(defendedDamage(b,c,10),10);
  c.owner=null;c.feintUntil=0;assert.equal(defendedDamage(b,c,10),10);
});

test('city abilities: stone splashes around one target; fire hits nearby separate armies without global damage',()=>{
  for(const ability of ['stone','fire'] as const){
    const b=fresh(),c=owned(b,ability);c.type='barracks';for(const x of b.camps)if(x!==c)x.nextShotAtMs=null;
    b.armies=[army(b,c,c.x+30,c.y),army(b,c,c.x+36,c.y),army(b,c,c.x+45,c.y+3),army(b,c,c.x+32,c.y+2),army(b,c,c.x-50,c.y)];
    const e=advanceBattle(b,c.nextShotAtMs!);
    const losses=b.armies.map(a=>20-a.remainingCount);
    assert.deepEqual(losses,ability==='stone'?[5,2,2,2,0]:[3,3,0,3,0]);
    assert.equal(losses.filter(n=>n>0).length,ability==='stone'?4:3);
    assert.ok(e.some(e=>e.type==='tower-shot'&&e.ability===ability));
    assert.equal(b.armies.at(-1)!.remainingCount,20);
  }
});

test('city abilities: empty, neutral and suppressed weapons cannot shoot, or bank a burst',()=>{
  for(const state of ['empty','neutral','suppressed'] as const){
    const b=fresh(),c=owned(b,'fire');for(const x of b.camps)if(x!==c)x.nextShotAtMs=null;
    b.armies=[army(b,c,c.x+20,c.y)];
    if(state==='empty'){c.garrison=0;c.feintUntil=6000;}if(state==='neutral'){c.owner=null;c.nextShotAtMs=null;}if(state==='suppressed')c.feintUntil=6000;
    assert.equal(advanceBattle(b,3200).filter(e=>e.type==='tower-shot').length,0);
    if(state!=='neutral')assert.equal(c.nextShotAtMs,8000);
  }
});

test('city abilities: drum improves actual assault without creating phantom surviving soldiers',()=>{
  const b=fresh(),source=owned(b,'drum');source.garrison=40;
  const map=generateTopology(b.topology!),edge=map.roads.find(e=>e.includes(source.id))!,target=b.camps.find(c=>c.id===edge.find(id=>id!==source.id))!;
  target.owner=null;target.garrison=27;target.nextShotAtMs=null;
  const result=applyBattleAction(b,{kind:'dispatch',faction:'P',sequence:1,sourceId:source.id,targetId:target.id});assert.equal(result.ok,true);
  const column=b.armies[0]!;assert.equal(column.inspired,true);assert.equal(column.remainingCount,20);
  const plain=structuredClone(b);plain.armies[0]!.inspired=false;
  advanceBattle(b,column.arrivalAtMs);advanceBattle(plain,column.arrivalAtMs);
  assert.equal(target.owner,'P');assert.ok(target.garrison>0&&target.garrison<20);
  assert.equal(plain.camps.find(c=>c.id===target.id)!.owner,null);
});

test('city abilities: captured ability remains; production, armour credit and weapon cadence reset',()=>{
  const b=fresh(),target=b.camps.find(c=>c.ability==='stone')!;
  const map=generateTopology(b.topology!),edge=map.roads.find(e=>e.includes(target.id))!,source=b.camps.find(c=>c.id===edge.find(id=>id!==target.id))!;
  source.owner='P';source.garrison=48;const weapon=weaponOf(b,source);source.nextShotAtMs=weapon?weaponInterval(weapon,source.tier):null;
  target.garrison=1;const ability=target.ability;
  assert.equal(applyBattleAction(b,{kind:'dispatch',sourceId:source.id,targetId:target.id,faction:'P',sequence:1}).ok,true);
  const at=b.armies[0]!.arrivalAtMs;advanceBattle(b,at);
  assert.equal(target.owner,'P');assert.equal(target.ability,ability);assert.equal(target.nextShotAtMs,at+weaponInterval('stone',target.tier));assert.equal(target.defenseCredit,0);
});

test('city abilities: a narrow inspired victory leaves one real survivor instead of an empty captured city',()=>{
  const b=fresh(),source=owned(b,'drum'),target=b.camps.find(c=>c.ability==='stone')!;
  target.owner=null;target.garrison=24;
  b.armies=[{...army(b,target,target.x,target.y),sourceId:source.id,faction:'P',inspired:true,arrivalAtMs:1}];
  advanceBattle(b,1);
  assert.equal(target.owner,'P');assert.equal(target.garrison,1);
  const equal=fresh(),s=owned(equal,'drum'),t=equal.camps.find(c=>c.ability==='stone')!;
  t.owner=null;t.garrison=25;equal.armies=[{...army(equal,t,t.x,t.y),sourceId:s.id,faction:'P',inspired:true,arrivalAtMs:1}];
  advanceBattle(equal,1);assert.equal(t.owner,null);assert.equal(t.garrison,0);
});

test('city abilities: new orders have no two-card restriction; duplicate/cooling/invalid casts preserve state',()=>{
  const b=fresh(),p=factionOf(b,'P')!,c=b.camps.find(c=>c.owner==='P')!;
  for(const id of ['mobilize','march','supply','feint'] as const)assert.equal(orderReady(b,p,id),true);
  const before=structuredClone(b);assert.equal(applyBattleAction(b,{kind:'card',cardId:'supply',targetId:'missing',faction:'P',sequence:1}).ok,false);assert.deepEqual(b,before);
  assert.equal(applyBattleAction(b,{kind:'card',cardId:'supply',targetId:c.id,faction:'P',sequence:1}).ok,true);
  assert.equal(orderReady(b,p,'supply'),false);assert.equal(orderReady(b,p,'mobilize'),true);assert.equal(p.orders!.readyAt.supply,28000);
  const used=structuredClone(b);assert.equal(applyBattleAction(b,{kind:'card',cardId:'supply',targetId:c.id,faction:'P',sequence:2}).ok,false);assert.deepEqual(b,used);
  b.status='paused';const paused=structuredClone(b);advanceBattle(b,5000);assert.deepEqual(b,paused);validateBattle(b);
});

test('city abilities: malformed abilities, credits, inspired snapshots and weapon clocks are rejected',()=>{
  for(const mutate of [(b:Battle)=>{b.camps[0]!.ability='fire';},(b:Battle)=>{b.camps[0]!.defenseCredit=1;},(b:Battle)=>{owned(b,'wood').defenseCredit=10000;},(b:Battle)=>{owned(b,'stone').nextShotAtMs=0;}]){
    const b=fresh();mutate(b);assert.throws(()=>validateBattle(b));
  }
  const b=createBattle('A01',{strategyLoadout:BASE_ACTIVE_IDS,id:'old'});b.camps[0]!.ability='wood';assert.throws(()=>validateBattle(b));
  assert.throws(()=>createBattle('A01',{strategyLoadout:BASE_ACTIVE_IDS,id:'bad',ruleRevision:'1.7'}));
});

test('city abilities: actual AI battles keep valid clocks and saveable state on all templates',()=>{
  for(const template of ['radial','pass','poisson'] as const){const b=fresh(template);const e=advanceSimulation(b,30000);validateBattle(b);assert.ok(e.some(e=>e.type==='dispatch'));assert.ok(e.some(e=>e.type==='card'));for(const event of e.filter(e=>e.type==='card'))assert.ok(factionOf(b,event.faction!)!.orders!.equipped.includes(event.reason as never));}
});

test('city abilities: full combat, AI and ability clocks agree across long and split simulation steps',()=>{
  for(const template of ['radial','pass','poisson'] as const){
    const full=fresh(template),split=structuredClone(full);
    advanceSimulation(full,45000);for(let at=250;at<=45000;at+=250)advanceSimulation(split,at);
    assert.deepEqual(split,full,template);validateBattle(full);
  }
});

test('open strategies: arrow rain needs adjacent support and damages real enemies without stealing ownership',()=>{
  const b=fresh(),target=b.camps.find(c=>c.id==='A01-N4')!,p=factionOf(b,'P')!;
  target.owner='E1';target.garrison=20;target.nextShotAtMs=weaponInterval('stone',target.tier);
  const invalid=structuredClone(b);invalid.camps.find(c=>c.owner==='P')!.garrison=0;
  const before=structuredClone(invalid);
  assert.equal(applyBattleAction(invalid,{kind:'card',cardId:'barrage',targetId:target.id,faction:'P',sequence:1}).ok,false);assert.deepEqual(invalid,before);
  const hostile=army(b,target,target.x+15,target.y,5),friendly={...army(b,target,target.x+15,target.y,5),faction:'P' as const};b.armies=[hostile,friendly];
  const r=applyBattleAction(b,{kind:'card',cardId:'barrage',targetId:target.id,faction:'P',sequence:1});assert.equal(r.ok,true);
  assert.equal(target.garrison,14);assert.equal(target.owner,'E1');assert.equal(hostile.remainingCount,3);assert.equal(friendly.remainingCount,5);
  assert.equal(r.events.find(e=>e.type==='card')?.sourceId,'A01-P1');assert.equal(p.orders!.readyAt.barrage,32000);
  const after=structuredClone(b);assert.equal(applyBattleAction(b,{kind:'card',cardId:'barrage',targetId:target.id,faction:'P',sequence:2}).ok,false);assert.deepEqual(b,after);
});

test('open strategies: rampart works at full capacity, expires exactly and stacks with wood up to 55%',()=>{
  for(const kind of ['grain','wood'] as const){
    const b=fresh(),c=owned(b,kind);c.garrison=50;
    assert.equal(applyBattleAction(b,{kind:'card',cardId:'rampart',targetId:c.id,faction:'P',sequence:1}).ok,true);
    assert.equal(defendedDamage(b,c,10),kind==='wood'?4:5);assert.equal(c.garrison,50);assert.equal(c.rampartUntil,7000);
    const split=structuredClone(b);advanceBattle(b,7000);advanceBattle(split,6999);assert.equal(split.camps.find(x=>x.id===c.id)!.rampartUntil,7000);advanceBattle(split,7000);assert.deepEqual(split,b);
    assert.equal(c.rampartUntil,0);assert.equal(defendedDamage(b,c,10),kind==='wood'?8:10);
  }
});

test('open strategies: failed new casts and malformed new cooldowns cannot change or bypass rules',()=>{
  const b=fresh(),c=b.camps.find(c=>c.owner==='P')!;c.feintUntil=6000;const before=structuredClone(b);
  assert.equal(applyBattleAction(b,{kind:'card',cardId:'rampart',targetId:c.id,faction:'P',sequence:1}).ok,false);assert.deepEqual(b,before);
  for(const change of [(x:Battle)=>{x.factions[0]!.orders!.readyAt.barrage=32001;},(x:Battle)=>{delete x.factions[0]!.orders!.readyAt.rampart;},(x:Battle)=>{x.camps[0]!.rampartUntil=11001;}]){const bad=fresh();change(bad);assert.throws(()=>validateBattle(bad));}
  const old=createBattle('A01',{strategyLoadout:BASE_ACTIVE_IDS,id:'old-orders',ruleRevision:'1.8'}),oldBefore=structuredClone(old);
  assert.equal(applyBattleAction(old,{kind:'card',cardId:'barrage',targetId:'A01-E1',faction:'P',sequence:1}).ok,false);assert.deepEqual(old,oldBefore);
});

test('open strategies: empty arrow-rain targets are rejected equally by preview and battle rules',()=>{
  const b=fresh(),target=b.camps.find(c=>c.id==='A01-N4')!;
  target.owner='E1';target.garrison=0;target.nextShotAtMs=weaponInterval('stone',target.tier);
  assert.equal(cardTargetPreview(b,'barrage',target).valid,false);
  const before=structuredClone(b);
  assert.equal(applyBattleAction(b,{kind:'card',cardId:'barrage',targetId:target.id,faction:'P',sequence:1}).ok,false);assert.deepEqual(b,before);
  b.armies.push(army(b,target,target.x,target.y,5));assert.equal(cardTargetPreview(b,'barrage',target).valid,true);
  assert.equal(applyBattleAction(b,{kind:'card',cardId:'barrage',targetId:target.id,faction:'P',sequence:1}).ok,true);
});
