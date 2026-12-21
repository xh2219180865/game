import {loadFourSideProfile} from './four-side-fixture.ts';
import {BASE_ACTIVE_IDS} from '../src/core/config.ts';
import { weaponInterval } from '../src/core/city-abilities.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { applyBattleAction, advanceBattle, createBattle, factionOf } from '../src/core/battle.ts';
import { orderReady, validStrategyLoadout } from '../src/core/tactics.ts';
import { movementSpeed } from '../src/core/config.ts';
import { GameSession } from '../src/app/session.ts';
import { validateBattle} from '../src/app/validation.ts';

const fresh=()=>createBattle('A01',{strategyLoadout:BASE_ACTIVE_IDS,id:'tactics'});
const card=(b:ReturnType<typeof fresh>,id:'mobilize'|'supply'|'feint',targetId='A01-P1',sequence=1)=>applyBattleAction(b,{kind:'card',cardId:id,targetId,faction:'P',sequence});

test('tactics: exact loadout, initial readiness, cooldown boundary and invalid targets',()=>{
  for(const value of [null,['march','march'],['bad','supply']])assert.equal(validStrategyLoadout(value),false);
  assert.throws(()=>createBattle('A01',{id:'invalid',strategyLoadout:['march','march']}));
  const b=fresh(),p=factionOf(b,'P')!,city=b.camps.find(c=>c.owner==='P')!;city.garrison=10;
  assert.equal(orderReady(b,p,'mobilize'),true);assert.equal(orderReady(b,p,'march'),true);
  const before=JSON.stringify(b);assert.equal(card(b,'supply','A01-E1').ok,false);assert.equal(JSON.stringify(b),before);
  assert.equal(card(b,'supply',city.id).ok,true);assert.equal(city.garrison,20);assert.equal(p.orders!.readyAt.march,0);assert.equal(p.orders!.readyAt.supply,28000);
  const used=JSON.stringify(b);assert.equal(card(b,'supply',city.id,2).ok,false);assert.equal(JSON.stringify(b),used);
  advanceBattle(b,27999);assert.equal(orderReady(b,p,'supply'),false);advanceBattle(b,28000);assert.equal(orderReady(b,p,'supply'),true);
  b.status='paused';for(const f of b.factions)f.nextAiAtMs=Math.max(f.nextAiAtMs,b.gameMs+3500);validateBattle(b);
});

test('tactics: 15 extra recruits over five seconds, split stepping and capacity',()=>{
  const b=fresh(),plain=fresh();b.camps[0]!.garrison=10;plain.camps[0]!.garrison=10;
  assert.equal(card(b,'mobilize',b.camps[0]!.id).ok,true);const split=structuredClone(b);
  advanceBattle(b,5000);advanceBattle(plain,5000);for(let t=100;t<=5000;t+=100)advanceBattle(split,t);
  assert.equal(b.camps[0]!.garrison-plain.camps[0]!.garrison,15);assert.deepEqual(split.camps,b.camps);
  assert.equal(b.camps[0]!.mobilizeUntil,0);
  const cap=fresh();cap.camps[0]!.garrison=49;assert.equal(card(cap,'supply',cap.camps[0]!.id).ok,true);assert.equal(cap.camps[0]!.garrison,50);
  const full=fresh();full.camps[0]!.garrison=60;assert.equal(card(full,'mobilize',full.camps[0]!.id).ok,false);assert.equal(factionOf(full,'P')!.orders!.readyAt.mobilize,0);
});

test('tactics: feint pauses production for seven seconds and march changes real arrival time',()=>{
  const b=fresh(),enemy=b.camps.find(c=>c.owner==='E1')!,p=factionOf(b,'P')!,own=b.camps.find(c=>c.owner==='P')!;
  const g=enemy.garrison;assert.equal(card(b,'feint',enemy.id).ok,true);advanceBattle(b,6999);assert.equal(enemy.garrison,g-6);advanceBattle(b,7000);assert.equal(enemy.feintUntil,0);
  assert.equal(movementSpeed(b,own,p,true),movementSpeed(b,own,p)*1.6);
  const normal=structuredClone(b),action={kind:'dispatch' as const,sourceId:own.id,targetId:'A01-N2',faction:'P' as const,sequence:2};
  assert.equal(applyBattleAction(normal,action).ok,true);assert.equal(applyBattleAction(b,{...action,march:true}).ok,true);
  assert.ok(b.armies[0]!.arrivalAtMs<normal.armies[0]!.arrivalAtMs);assert.equal(p.orders!.readyAt.march,31000);
});

test('only equipped strategies can be used',()=>{
  const b=fresh(),p=factionOf(b,'P')!;
  assert.equal(p.orders!.equipped.length,6);assert.ok(!orderReady(b,p,'ambush'));
  assert.ok(!('inventory' in p));validateBattle(b);
});

function harness(){
  const data=new Map<string,string>();let fail=false,now=Date.parse('2026-12-03T10:00:00+08:00');
  const storage={async read(k:string){return data.get(k)??null;},async write(k:string,v:string){if(fail)throw new Error('disk full');data.set(k,v);},async remove(k:string){data.delete(k);}};
  const make=()=>new GameSession({storage,now:()=>now,random:()=>.694,notify:()=>{},events:()=>{}});
  return {make,fail:()=>{fail=true;},nextWeek:()=>{now+=7*86400000;return now;}};
}
async function ready(){const h=harness(),s=h.make();await loadFourSideProfile(s);for(const id of BASE_ACTIVE_IDS)s.profile!.strategies[id].charges=10;return {...h,s};}

test('tactics: storage failure rolls back a cast and keeps its cooldown ready',async()=>{
  const h=await ready();await h.s.startFormal();const before=structuredClone(h.s.profile!);before.activeMatch!.battle.status='paused';h.fail();
  assert.equal(await h.s.action({kind:'card',cardId:'supply',targetId:h.s.match!.battle.camps.find(c=>c.owner==='P')!.id}),false);assert.deepEqual(h.s.profile,before);assert.equal(h.s.page,'recovery');
});

for(const id of ['barrage','rampart'] as const)test(`open strategy ${id}: storage failure rolls back damage, defence and cooldown together`,async()=>{
  const h=await ready();await h.s.startFormal();const b=h.s.match!.battle;
  const target=b.camps.find(c=>c.id===(id==='barrage'?'A01-N4':'A01-P1'))!;
  if(id==='barrage'){target.owner='E1';target.garrison=20;target.nextShotAtMs=weaponInterval('stone',target.tier);}
  const before=structuredClone(h.s.profile!);before.activeMatch!.battle.status='paused';h.fail();
  assert.equal(await h.s.action({kind:'card',cardId:id,targetId:target.id}),false);assert.deepEqual(h.s.profile,before);assert.equal(h.s.page,'recovery');
});

test('tactics: the same assault fails against an active tower and captures it inside the fire window',()=>{
  const base=fresh(),source=base.camps.find(c=>c.id==='A01-N4')!,tower=base.camps.find(c=>c.id==='A01-N5')!;
  source.owner='P';source.garrison=30;tower.owner='E1';tower.garrison=14;tower.nextShotAtMs=2000;
  const normal=structuredClone(base),fire=structuredClone(base);
  for(const b of [normal,fire])assert.equal(applyBattleAction(b,{kind:'dispatch',sourceId:source.id,targetId:tower.id,faction:'P',sequence:1}).ok,true);
  assert.equal(card(fire,'feint',tower.id,2).ok,true);const arrival=normal.armies[0]!.arrivalAtMs;
  const ordinaryEvents=advanceBattle(normal,arrival),fireEvents=advanceBattle(fire,arrival);
  assert.ok(ordinaryEvents.some(e=>e.type==='tower-shot'));assert.ok(!fireEvents.some(e=>e.type==='tower-shot'&&e.sourceId===tower.id));
  assert.equal(normal.camps.find(c=>c.id===tower.id)!.owner,'E1');assert.equal(fire.camps.find(c=>c.id===tower.id)!.owner,'P');assert.equal(fire.camps.find(c=>c.id===tower.id)!.garrison,5);
});

test('tactics: malformed cooldown/loadout snapshots are rejected, while cooldown recovery cannot be forged',()=>{
  const b=fresh();validateBattle(b);
  for(const mutate of [(x:typeof b)=>{x.factions[0]!.orders!.readyAt.supply=-1;},(x:typeof b)=>{x.factions[0]!.orders!.readyAt.supply=28001;},(x:typeof b)=>{x.factions[0]!.orders!.readyAt.recall=1;},(x:typeof b)=>{x.factions[0]!.orders!.equipped=['supply','supply'];}]){const copy=structuredClone(b);mutate(copy);assert.throws(()=>validateBattle(copy));}
});
