import assert from 'node:assert/strict';
import test from 'node:test';
import {decodeEnvelope,envelopeFor} from '../src/app/storage.ts';
import {validateProfile} from '../src/app/validation.ts';
import {advanceBattle,applyBattleAction,createBattle,factionOf} from '../src/core/battle.ts';
import {BASE_ACTIVE_IDS} from '../src/core/config.ts';
import {fieldForProfile} from '../src/core/conquest.ts';
import {neighbors} from '../src/core/maps.ts';
import {canGrantTemporaryCard,freshProfile,grantTemporaryCard,replaceableCards,settleMatch,temporaryChoices,type Profile} from '../src/core/progress.ts';
import {TEMPLATE_MAPS} from '../src/core/topology.ts';
import type {ActiveCardId} from '../src/core/types.ts';

const now=5000;
function paused(ids:ActiveCardId[]){
  const p=freshProfile(now,'trial'),topology=fieldForProfile(7,p);
  p.lastField=topology;p.nextMatchSequence=2;p.manualLoadout=true;p.strategyLoadout=[...ids];
  for(const id of ids)p.strategies[id].charges=1;
  const battle=createBattle(TEMPLATE_MAPS[topology.template],{id:'trial-1',topology,strategyLoadout:ids});
  battle.status='paused';
  p.activeMatch={battle,firstBattle:true,chargeOnUse:true,cardKinds:Object.fromEntries(ids.map(id=>[id,'charges']))};
  validateProfile(p);
  return p;
}
function reload(p:Profile){return decodeEnvelope(JSON.stringify(envelopeFor(p,1,now))).data;}
function player(p:Profile){return factionOf(p.activeMatch!.battle,'P')!.orders!;}

test('an empty deck can borrow one defensive card, persist its cooldown and never change inventory or AI',()=>{
  const p=paused([]),match=p.activeMatch!;
  assert.deepEqual(temporaryChoices(match),['rampart','recall']);
  assert.deepEqual(replaceableCards(match),[]);
  const before=structuredClone(p);
  assert.equal(canGrantTemporaryCard(match,'rampart'),true);
  assert.equal(grantTemporaryCard(match,'rampart'),true);
  player(before).equipped=['rampart'];before.activeMatch!.temporaryCard='rampart';
  assert.deepEqual(p,before);
  const loaded=reload(p),m=loaded.activeMatch!,b=m.battle;
  assert.equal(grantTemporaryCard(m,'recall'),false);
  assert.deepEqual(temporaryChoices(m),[]);
  b.status='running';
  const targetId=b.camps.find(c=>c.owner==='P')!.id;
  assert.ok(applyBattleAction(b,{kind:'card',cardId:'rampart',targetId,faction:'P',sequence:1}).ok);
  assert.ok(player(loaded).readyAt.rampart>0);
  assert.equal(b.maneuverUses?.rampart,1);
  assert.deepEqual(loaded.strategies,before.strategies);
  assert.deepEqual(player(reload(loaded)),player(loaded));
});

test('a day pass plus charges occupies a single slot and cannot be offered again',()=>{
  const p=paused(['rampart']),m=p.activeMatch!;
  p.strategies.rampart={charges:4,passKind:'day',expiresAtMs:now+500};
  m.cardKinds!.rampart='day';
  assert.deepEqual(temporaryChoices(m),['recall']);
  assert.equal(grantTemporaryCard(m,'rampart'),false);
  assert.equal(grantTemporaryCard(m,'recall','rampart'),false);
  assert.ok(grantTemporaryCard(m,'recall'));
  assert.deepEqual(player(reload(p)).equipped,['rampart','recall']);
  assert.deepEqual(m.cardKinds,{rampart:'day'});
  assert.deepEqual(p.strategies.rampart,{charges:4,passKind:'day',expiresAtMs:now+500});
  assert.deepEqual(temporaryChoices(paused(['recall','rampart']).activeMatch!),[]);
});

test('only paused, unfinished, charge-on-use matches can borrow from the defensive pool',()=>{
  const p=paused(['feint']),m=p.activeMatch!;
  for(const excluded of ['feint','supply','mobilize','march','barrage','ambush'] as const){
    assert.equal(canGrantTemporaryCard(m,excluded),false);
    assert.equal(grantTemporaryCard(m,excluded),false);
  }
  for(const status of ['running','finished'] as const){
    m.battle.status=status;
    assert.deepEqual(temporaryChoices(m),[]);
    assert.equal(grantTemporaryCard(m,'recall'),false);
  }
  m.battle.status='paused';delete m.chargeOnUse;
  assert.equal(grantTemporaryCard(m,'recall'),false);
  assert.deepEqual(player(p).equipped,['feint']);
  assert.equal(m.temporaryCard,undefined);
});

test('full deck needs an explicit unused slot and preserves the opening order even when aliased',()=>{
  const p=paused(BASE_ACTIVE_IDS),m=p.activeMatch!,b=m.battle;
  player(p).equipped=p.strategyLoadout;
  b.maneuverUses={march:1};factionOf(b,'P')!.lastActionSequence=1;
  player(p).readyAt.rampart=1;
  assert.deepEqual(replaceableCards(m),['mobilize','supply','feint','barrage']);
  for(const invalid of [undefined,'march','rampart','ambush','recall'] as const){
    assert.equal(canGrantTemporaryCard(m,'recall',invalid),false);
    assert.equal(grantTemporaryCard(m,'recall',invalid),false);
  }
  const before=structuredClone(p);
  assert.ok(grantTemporaryCard(m,'recall','feint'));
  player(before).equipped=BASE_ACTIVE_IDS.map(id=>id==='feint'?'recall':id);
  before.activeMatch!.temporaryCard='recall';
  assert.deepEqual(p,before);
  assert.deepEqual(player(reload(p)).equipped,player(p).equipped);
  assert.deepEqual(replaceableCards(m),[]);
  assert.equal(grantTemporaryCard(m,'recall','mobilize'),false);
  const all=paused(BASE_ACTIVE_IDS).activeMatch!;
  all.battle.maneuverUses=Object.fromEntries(BASE_ACTIVE_IDS.map(id=>[id,1]));
  assert.deepEqual(temporaryChoices(all),[]);
  assert.equal(grantTemporaryCard(all,'recall','feint'),false);
});

test('a temporary wall cannot unlock bonus troops through the supply combo',()=>{
  const partial=paused(['supply']);
  assert.deepEqual(temporaryChoices(partial.activeMatch!),['recall']);
  assert.equal(grantTemporaryCard(partial.activeMatch!,'rampart'),false);
  assert.deepEqual(temporaryChoices(paused(['supply','recall']).activeMatch!),[]);
  const p=paused(['march','feint','mobilize','supply','ambush','recall']),m=p.activeMatch!;
  assert.deepEqual(temporaryChoices(m),['rampart']);
  assert.equal(grantTemporaryCard(m,'rampart','feint'),false);
  const used=structuredClone(m);
  used.battle.maneuverUses={supply:1};
  assert.deepEqual(temporaryChoices(used),[]);
  assert.equal(canGrantTemporaryCard(used,'rampart','supply'),false);
  assert.ok(grantTemporaryCard(m,'rampart','supply'));
  assert.deepEqual(player(reload(p)).equipped,['march','feint','mobilize','rampart','ambush','recall']);
  player(p).equipped=['march','rampart','mobilize','supply','ambush','recall'];
  assert.throws(()=>validateProfile(p),/临时的固若金汤不能与奇兵天降同时使用/);
});

test('load rejects a forged loan, an altered snapshot, reordered slots or a displaced cast',()=>{
  const p=paused(['feint','march']),m=p.activeMatch!;
  assert.ok(grantTemporaryCard(m,'recall'));
  for(const temporaryCard of [null,'march','unknown',false,undefined,'rampart']){
    assert.throws(()=>validateProfile({...p,activeMatch:{...m,temporaryCard}}));
  }
  const forged=structuredClone(p);
  forged.activeMatch!.temporaryCard='supply';player(forged).equipped[2]='supply';
  assert.throws(()=>validateProfile(forged),/临时策略/);
  player(p).equipped=['feint','recall','march'];
  assert.throws(()=>validateProfile(p),/策略快照/);
  const full=paused(BASE_ACTIVE_IDS);
  assert.ok(grantTemporaryCard(full.activeMatch!,'recall','feint'));
  for(const corrupt of [
    (q:Profile)=>{delete q.activeMatch!.cardKinds!.feint;},
    (q:Profile)=>{q.activeMatch!.cardKinds!.recall='day';},
    (q:Profile)=>{q.strategies.feint.charges=0;},
    (q:Profile)=>{player(q).readyAt.feint=1;},
    (q:Profile)=>{q.activeMatch!.battle.maneuverUses={feint:1};factionOf(q.activeMatch!.battle,'P')!.lastActionSequence=1;},
    (q:Profile)=>{player(q).equipped.reverse();},
  ]){
    const q=structuredClone(full);corrupt(q);assert.throws(()=>validateProfile(q));
  }
});

test('spent slots cannot be borrowed back or enable extra supply and a loan survives later depletion',()=>{
  const p=paused(['supply','feint','mobilize','march','ambush','barrage']),m=p.activeMatch!,b=m.battle;
  const spend=(id:'feint'|'supply')=>{
    p.strategies[id].charges=0;
    (b.maneuverUses??={})[id]=1;factionOf(b,'P')!.lastActionSequence++;
    player(p).equipped=player(p).equipped.filter(key=>key!==id);
  };
  spend('supply');
  assert.deepEqual(temporaryChoices(m),['recall']);
  assert.ok(grantTemporaryCard(m,'recall'));
  spend('feint');
  assert.deepEqual(player(reload(p)).equipped,['mobilize','march','ambush','barrage','recall']);
  const q=paused(['recall']);
  q.strategies.recall.charges=0;player(q).equipped=[];
  q.activeMatch!.battle.maneuverUses={recall:1};factionOf(q.activeMatch!.battle,'P')!.lastActionSequence=1;
  assert.deepEqual(temporaryChoices(reload(q).activeMatch!),['rampart']);
});
test('natural settlement removes the loan and only records the video when actually granted',()=>{
  for(const withCard of [true,false]){
    const p=paused(['feint']),m=p.activeMatch!,b=m.battle;
    if(withCard)assert.ok(grantTemporaryCard(m,'recall'));
    b.status='running';
    const home=b.camps.find(c=>c.owner==='P')!;
    const source=b.camps.find(c=>!c.owner&&neighbors(b,home.id).includes(c.id))!;
    home.garrison=1;source.owner='E1';source.garrison=50;
    assert.ok(applyBattleAction(b,{kind:'dispatch',sourceId:source.id,targetId:home.id,faction:'E1',sequence:1}).ok);
    advanceBattle(b,b.armies[0]!.arrivalAtMs);
    const receipt=settleMatch(p,b.id,()=>.5);
    assert.equal(receipt.won,false);
    assert.equal(p.activeMatch,null);assert.deepEqual(p.strategyLoadout,['feint']);
    assert.equal('battleVideo' in receipt,withCard);
    assert.equal(reload(p).latestResult!.battleVideo,withCard?true:undefined);
    for(const battleVideo of [false,1,'true',null])assert.throws(()=>validateProfile({...p,latestResult:{...receipt,battleVideo}}),/视频标记/);
  }
});
