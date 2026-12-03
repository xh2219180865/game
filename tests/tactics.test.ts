import { weaponOf, weaponInterval } from '../src/core/city-abilities.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { applyBattleAction, advanceBattle, createBattle, factionOf } from '../src/core/battle.ts';
import { advanceSimulation } from '../src/core/ai.ts';
import { orderReady, validLoadout } from '../src/core/tactics.ts';
import { movementSpeed } from '../src/core/config.ts';
import { GameSession } from '../src/app/session.ts';
import { validateBattle, validateProfile } from '../src/app/validation.ts';
import { CARD_IDS, observeTime, settleMatch } from '../src/core/progress.ts';
import type { ActiveCardId } from '../src/core/types.ts';
const fresh=(loadout:[ActiveCardId,ActiveCardId]=['mobilize','supply'])=>createBattle('A01',{id:'tactics',ruleRevision:'1.7',loadout});
const card=(b:ReturnType<typeof fresh>,id:'mobilize'|'supply'|'feint',targetId='A01-P1',sequence=1)=>applyBattleAction(b,{kind:'card',cardId:id,targetId,faction:'P',sequence});

test('tactics: exact loadout, initial readiness, cooldown boundary and invalid targets',()=>{
  for(const value of [null,[],['march'],['march','march'],['bad','supply'],['march','supply','feint']])assert.equal(validLoadout(value),false);
  assert.throws(()=>fresh(['march','march']));
  const b=fresh(),p=factionOf(b,'P')!,city=b.camps.find(c=>c.owner==='P')!;city.garrison=10;
  assert.equal(orderReady(b,p,'mobilize'),true);assert.equal(orderReady(b,p,'march'),false);
  const before=JSON.stringify(b);assert.equal(card(b,'supply','A01-E1').ok,false);assert.equal(JSON.stringify(b),before);
  assert.equal(card(b,'supply',city.id).ok,true);assert.equal(city.garrison,22);assert.equal(p.inventory.supply,0);assert.equal(p.orders!.readyAt.supply,28000);
  const used=JSON.stringify(b);assert.equal(card(b,'supply',city.id,2).ok,false);assert.equal(JSON.stringify(b),used);
  advanceBattle(b,27999);assert.equal(orderReady(b,p,'supply'),false);advanceBattle(b,28000);assert.equal(orderReady(b,p,'supply'),true);
  b.status='paused';for(const f of b.factions)f.nextAiAtMs=Math.max(f.nextAiAtMs,b.gameMs+3500);validateBattle(b);
});

test('tactics: 18 extra recruits over six seconds, split stepping and capacity',()=>{
  const b=fresh(),plain=fresh();b.camps[0]!.garrison=10;plain.camps[0]!.garrison=10;
  assert.equal(card(b,'mobilize',b.camps[0]!.id).ok,true);const split=structuredClone(b);
  advanceBattle(b,6000);advanceBattle(plain,6000);for(let t=100;t<=6000;t+=100)advanceBattle(split,t);
  assert.equal(b.camps[0]!.garrison-plain.camps[0]!.garrison,18);assert.deepEqual(split.camps,b.camps);
  assert.equal(b.camps[0]!.mobilizeUntil,0);
  const cap=fresh();cap.camps[0]!.garrison=49;assert.equal(card(cap,'supply',cap.camps[0]!.id).ok,true);assert.equal(cap.camps[0]!.garrison,50);
  const full=fresh();full.camps[0]!.garrison=50;assert.equal(card(full,'mobilize',full.camps[0]!.id).ok,false);assert.equal(factionOf(full,'P')!.orders!.readyAt.mobilize,0);
});

test('tactics: feint pauses production for six seconds and march changes real arrival time',()=>{
  const b=fresh(['march','feint']),enemy=b.camps.find(c=>c.owner==='E1')!,p=factionOf(b,'P')!,own=b.camps.find(c=>c.owner==='P')!;
  const g=enemy.garrison;assert.equal(card(b,'feint',enemy.id).ok,true);advanceBattle(b,5999);assert.equal(enemy.garrison,g);advanceBattle(b,6000);assert.equal(enemy.feintUntil,0);
  assert.equal(movementSpeed(b,own,p,true),movementSpeed(b,own,p)*1.6);
  const normal=structuredClone(b),action={kind:'dispatch' as const,sourceId:own.id,targetId:'A01-N2',faction:'P' as const,sequence:2};
  assert.equal(applyBattleAction(normal,action).ok,true);assert.equal(applyBattleAction(b,{...action,march:true}).ok,true);
  assert.ok(b.armies[0]!.arrivalAtMs<normal.armies[0]!.arrivalAtMs);assert.equal(p.orders!.readyAt.march,28000);
});

test('tactics: legacy inventory behavior remains unchanged',()=>{
  const b=createBattle('A01',{id:'legacy',inventory:{mobilize:1,supply:1,march:1,feint:1}}),p=factionOf(b,'P')!,c=b.camps.find(c=>c.owner==='P')!;c.garrison=10;
  assert.equal(card(b,'supply',c.id).ok,true);assert.equal(c.garrison,16);assert.equal(p.inventory.supply,0);assert.equal(p.orders,undefined);validateBattle(b);
});

function harness(){
  const data=new Map<string,string>();let fail=false,now=Date.parse('2026-12-03T10:00:00+08:00');
  const storage={async read(k:string){return data.get(k)??null;},async write(k:string,v:string){if(fail)throw new Error('disk full');data.set(k,v);},async remove(k:string){data.delete(k);}};
  const make=()=>new GameSession({storage,now:()=>now,random:()=>.2,notify:()=>{},events:()=>{}});
  return {make,fail:()=>{fail=true;},nextWeek:()=>{now+=7*86400000;return now;}};
}
async function ready(){const h=harness(),s=h.make();await s.load();s.profile!.tutorialFirstWins=['L01','L02','L03'];s.profile!.unlockedCardIds=[...CARD_IDS];s.profile!.firstDragCompleted=true;return {...h,s};}

test('tactics: formal start, pause/reload, weekly rollover retain cooldown and legacy assets',async()=>{
  const h=await ready(),s=h.s;s.profile!.activeInventory.supply=3;assert.equal(await s.selectLoadout(['mobilize','supply']),true);assert.equal(await s.startFormal(),true);
  assert.equal(s.match!.battle.ruleRevision,'1.8');assert.equal(await s.action({kind:'card',cardId:'supply',targetId:s.match!.battle.camps.find(c=>c.owner==='P')!.id}),true);
  const deadline=factionOf(s.match!.battle,'P')!.orders!.readyAt.supply;assert.equal(s.profile!.activeInventory.supply,3);await s.pause();
  const restored=h.make();await restored.load();assert.equal(restored.match!.battle.status,'paused');assert.equal(factionOf(restored.match!.battle,'P')!.orders!.readyAt.supply,deadline);
  restored.tick(5000);assert.equal(restored.match!.battle.gameMs,0);observeTime(restored.profile!,h.nextWeek());assert.equal(factionOf(restored.match!.battle,'P')!.orders!.readyAt.supply,deadline);validateProfile(restored.profile);
});

test('tactics: storage failure rolls back a cast and keeps its cooldown ready',async()=>{
  const h=await ready();await h.s.selectLoadout(['mobilize','supply']);await h.s.startFormal();const before=structuredClone(h.s.profile!);before.activeMatch!.battle.status='paused';h.fail();
  assert.equal(await h.s.action({kind:'card',cardId:'supply',targetId:h.s.match!.battle.camps.find(c=>c.owner==='P')!.id}),false);assert.deepEqual(h.s.profile,before);assert.equal(h.s.page,'recovery');
});

for(const id of ['barrage','rampart'] as const)test(`open strategy ${id}: storage failure rolls back damage, defence and cooldown together`,async()=>{
  const h=await ready();await h.s.startFormal();const b=h.s.match!.battle;
  const target=b.camps.find(c=>c.id===(id==='barrage'?'A01-N4':'A01-P1'))!;
  if(id==='barrage'){target.owner='E1';target.garrison=20;target.nextShotAtMs=weaponInterval('stone',target.tier);}
  const before=structuredClone(h.s.profile!);before.activeMatch!.battle.status='paused';h.fail();
  assert.equal(await h.s.action({kind:'card',cardId:id,targetId:target.id}),false);assert.deepEqual(h.s.profile,before);assert.equal(h.s.page,'recovery');
});

test('tactics: computers use their own loadouts repeatedly without consuming inventory',()=>{
  const b=fresh(),events=advanceSimulation(b,90000),cards=events.filter(e=>e.type==='card'&&e.faction!=='P');
  assert.ok(cards.some(e=>e.reason==='mobilize'));assert.ok(cards.filter(e=>e.reason==='mobilize').length>=2);
  for(const e of cards)assert.ok(factionOf(b,e.faction!)!.orders!.loadout.includes(e.reason as ActiveCardId));validateBattle(b);
});

test('tactics: new champion reward contains only unlocked passive cards',async()=>{
  const {s}=await ready();await s.startFormal();const b=s.match!.battle;b.hasPlayerDispatch=true;b.status='finished';b.result={reason:'deadline',playerRank:1,independentWinner:'P',ranks:{P:1,E1:2,E2:3,E3:4},stats:[],atMs:0};
  const result=settleMatch(s.profile!,b.id,s.profile!.maxObservedTime,'natural',()=>.4);assert.equal(result.fixedChoices.length,3);assert.deepEqual(new Set(result.fixedChoices),new Set(['farming','logistics','fortification']));
});

test('tactics: the same assault fails against an active tower and captures it inside the fire window',()=>{
  const base=fresh(['march','feint']),source=base.camps.find(c=>c.id==='A01-N4')!,tower=base.camps.find(c=>c.id==='A01-N5')!;
  source.owner='P';source.garrison=30;tower.owner='E1';tower.garrison=12;tower.nextShotAtMs=2000;
  const normal=structuredClone(base),fire=structuredClone(base);
  for(const b of [normal,fire])assert.equal(applyBattleAction(b,{kind:'dispatch',sourceId:source.id,targetId:tower.id,faction:'P',sequence:1}).ok,true);
  assert.equal(card(fire,'feint',tower.id,2).ok,true);const arrival=normal.armies[0]!.arrivalAtMs;
  const ordinaryEvents=advanceBattle(normal,arrival),fireEvents=advanceBattle(fire,arrival);
  assert.ok(ordinaryEvents.some(e=>e.type==='tower-shot'));assert.ok(!fireEvents.some(e=>e.type==='tower-shot'&&e.sourceId===tower.id));
  assert.equal(normal.camps.find(c=>c.id===tower.id)!.owner,'E1');assert.equal(fire.camps.find(c=>c.id===tower.id)!.owner,'P');assert.equal(fire.camps.find(c=>c.id===tower.id)!.garrison,3);
});

test('tactics: malformed cooldown/loadout snapshots are rejected, while cooldown recovery cannot be forged',()=>{
  const b=fresh();validateBattle(b);
  for(const mutate of [(x:typeof b)=>{x.factions[0]!.orders!.readyAt.supply=-1;},(x:typeof b)=>{x.factions[0]!.orders!.readyAt.supply=28001;},(x:typeof b)=>{x.factions[0]!.orders!.readyAt.march=1;},(x:typeof b)=>{x.factions[0]!.orders!.loadout=['supply','supply'];}]){const copy=structuredClone(b);mutate(copy);assert.throws(()=>validateBattle(copy));}
});

test('tactics: a committed new-mode victory grants a passive choice and survives claim/reload',async()=>{
  const h=await ready(),s=h.s;await s.startFormal();const b=s.match!.battle;
  // Controlled ending position; dispatch, capture, settlement, choice and storage use production paths.
  for(const c of b.camps){c.owner=c.id==='A01-E1'?'E1':'P';c.garrison=c.id==='A01-E1'?0:40;const weapon=weaponOf(b,c);c.nextShotAtMs=weapon?weaponInterval(weapon,c.tier):null;}
  for(const f of b.factions)if(f.id==='E2'||f.id==='E3'){f.eliminated=true;f.rank=3;}
  validateProfile(s.profile);
  assert.equal(await s.action({kind:'dispatch',sourceId:'A01-N3',targetId:'A01-E1'}),true,s.error);
  for(let i=0;i<100&&s.page==='battle';i++){s.tick(250);while(s.busy)await new Promise(r=>setImmediate(r));}
  assert.equal(s.page,'result');assert.equal(s.profile!.latestResult!.qualified,true);assert.deepEqual(new Set(s.profile!.choice!.candidateIds),new Set(['farming','logistics','fortification']));
  await s.acknowledge('choice');await s.claim('farming');assert.equal(s.profile!.choice!.state,'claimed');assert.equal(s.profile!.passiveLevels.farming,1);validateProfile(s.profile);
  const restored=h.make();await restored.load();assert.equal(restored.profile!.passiveLevels.farming,1);assert.deepEqual(restored.profile!.activeInventory,s.profile!.activeInventory);
});
