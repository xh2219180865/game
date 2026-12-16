import test from 'node:test';
import assert from 'node:assert/strict';
import { chooseAiAction, advanceSimulation } from '../src/core/ai.ts';
import { applyBattleAction, createBattle, factionOf } from '../src/core/battle.ts';
import { newBattleReview } from '../src/core/battle-review.ts';
import { freshProfile, nextWeekAt, observeTime, settleMatch } from '../src/core/progress.ts';
import { SELECTABLE_ACTIVE_IDS, strategyLoadoutOf } from '../src/core/tactics.ts';
import { act, advance, aiOrder, createTrial, deck, enemy, front, home, preview, restore, unlocked, type Trial } from './empty-city-trial.ts';

const city=(t:Trial,id=front)=>t.battle.camps.find(c=>c.id===id)!;
const cast={kind:'card',cardId:'emptyCity',targetId:front,faction:'P',sequence:1} as const;
const attack={kind:'dispatch',faction:'E1',sourceId:enemy,targetId:front,sequence:1} as const;
const aid={...attack,faction:'P',sourceId:home} as const;
const relay={...aid,relayTargetId:enemy} as const;
const reload=(t:Trial)=>restore(JSON.stringify(t));
function rejected(t:Trial,a:Parameters<typeof act>[1]){
  const before=structuredClone(t),p=preview(t,a);
  assert.equal(p.ok,false);
  assert.deepEqual(act(t,a),p);
  assert.deepEqual(t,before);
}

test('only the trial offers a six-card swap after four valid formal finishes, even across weeks',()=>{
  const p=freshProfile(0,'trial');
  for(const formalCompleted of [3,4,5,6]){
    p.formalCompleted=formalCompleted;
    const before=structuredClone(p);
    assert.equal(unlocked(p),formalCompleted>=4);
    const control=createTrial(formalCompleted);
    assert.equal(deck(control,'P').includes('emptyCity'),false);
    rejected(control,cast);
    if(unlocked(p)){
      const t=createTrial(formalCompleted,true);
      assert.deepEqual(deck(t,'P'),['emptyCity','march','recall','feint','barrage','rampart']);
      rejected(t,{...cast,cardId:'mobilize'});
      assert.deepEqual(deck(reload(t),'P'),deck(t,'P'));
    }
    assert.deepEqual(p,before);
    assert.deepEqual(strategyLoadoutOf(p),strategyLoadoutOf(before));
  }
  assert.equal(observeTime(p,nextWeekAt(p.weekId)),'changed');
  assert.ok(unlocked(JSON.parse(JSON.stringify(p))));
  for(const n of [-1,3,4.5,Infinity])assert.throws(()=>createTrial(n,true));
  assert.equal(SELECTABLE_ACTIVE_IDS.length,8);
  assert.equal(applyBattleAction(createTrial(4).battle,cast as never).ok,false);
});

test('no dispatch or a forfeit cannot unlock the trial, a played non-win counts once',()=>{
  for(const [dispatched,forfeit,eligible] of [[false,false,false],[true,true,false],[true,false,true]] as const){
    const p=freshProfile(0,'trial'),b=createBattle('A01',{id:'trial:1'});
    p.formalCompleted=3;
    p.activeMatch={battle:b,modeId:'arena-four',rankedCommitment:true,realStartedAt:0,startWeekId:p.weekId,review:newBattleReview(b)};
    if(dispatched)assert.ok(applyBattleAction(b,aid).ok);
    if(!forfeit)advanceSimulation(b,b.deadlineMs!);
    assert.notEqual(b.result?.independentWinner,'P');
    for(let i=0;i<2;i++)settleMatch(p,b.id,0,forfeit?'forfeit':'natural',()=>0);
    assert.equal(unlocked(p),eligible);
    assert.equal(p.formalCompleted,eligible?4:3);
  }
});

test('control group advances with the same AI decisions and event order as the unmodified simulator',()=>{
  const t=createTrial(4),b=structuredClone(t.battle);
  assert.deepEqual(advance(t,35000),advanceSimulation(b,35000));
  assert.deepEqual(t.battle,b);
});

test('invalid targets, duplicate taps and recasts spend neither a sequence nor a cooldown',()=>{
  const t=createTrial(4,true);
  for(const targetId of [enemy,'A01-N5','missing'])rejected(t,{...cast,targetId});
  for(const sequence of [0,NaN,1.5])rejected(t,{...cast,sequence});
  const before=structuredClone(t),p=preview(t,cast);
  assert.ok(p.ok);
  assert.deepEqual(t,before);
  assert.deepEqual(act(t,cast),p);
  rejected(t,cast);
  rejected(t,{...cast,sequence:2});
  rejected(t,{...cast,sequence:2,targetId:home});
  assert.equal(t.ready.P,35000);
  advance(t,34999);
  rejected(t,{...cast,sequence:2,targetId:home});
  advance(t,35000);
  assert.ok(act(t,{...cast,sequence:2,targetId:home}).ok);
});

test('bidirectional block covers charges and outbound aid, while incoming aid and alternate targets remain legal',()=>{
  const t=createTrial(4,true);
  assert.ok(act(t,cast).ok);
  for(const march of [false,true]){
    rejected(t,{...attack,march});
    for(const targetId of [enemy,home])rejected(t,{...aid,sourceId:front,targetId,march,sequence:2});
  }
  assert.ok(act(t,{...aid,sequence:2,march:true}).ok);
  assert.ok(act(t,{...attack,targetId:'A01-N3'}).ok);
  assert.ok(advance(t,3200).some(e=>e.type==='arrival'&&e.reason==='friendly'));
});

test('an earlier order at the same millisecond can take the sealed city and end its effect immediately',()=>{
  const t=createTrial(4,true);
  assert.ok(act(t,{...attack,march:true}).ok);
  const army=structuredClone(t.battle.armies[0]);
  assert.ok(act(t,cast).ok);
  assert.deepEqual(t.battle.armies[0],army);
  advance(t,3124);
  assert.equal(t.seals.length,1);
  assert.ok(advance(t,3125).some(e=>e.type==='capture'&&e.targetId===front));
  assert.equal(city(t).owner,'E1');
  assert.deepEqual(reload(t).seals,[]);
  assert.ok(act(t,{...aid,sequence:2}).ok);
  assert.equal(t.ready.P,35000);
});

test('rampart, fire and barrage coexist with the seal and still inflict real losses',()=>{
  const t=createTrial(4,true);
  assert.ok(act(t,cast).ok);
  assert.ok(act(t,{...cast,sequence:2,cardId:'rampart'}).ok);
  const before=city(t).garrison;
  for(const [i,cardId] of (['feint','barrage'] as const).entries())
    assert.ok(act(t,{...cast,faction:'E1',cardId,sequence:i+1}).ok);
  assert.ok(city(t).garrison<before);
  const hit=city(t).garrison;
  advance(t,1000);
  assert.ok(city(t).garrison<hit);
  rejected(reload(t),{...attack,sequence:3});
});

test('recall back to the sealed origin cancels a relay and still grants guard',()=>{
  const t=createTrial(4,true);
  assert.ok(act(t,relay).ok);
  advance(t,700);
  assert.ok(act(t,{...cast,sequence:2,targetId:home}).ok);
  const a=t.battle.armies[0]!;
  assert.ok(act(t,{...cast,sequence:3,cardId:'recall',targetId:a.id}).ok);
  assert.equal(a.relayTargetId,undefined);
  const r=reload(t);
  advance(r,a.arrivalAtMs);
  assert.ok(city(r,home).recallUntil!>r.battle.gameMs);
  assert.equal(r.seals.length,1);
});

for(const end of [false,true])test(`relay rechecks the ${end?'destination':'intermediate city'} at departure, including exact expiry`,()=>{
  for(const offset of [-1,0,1]){
    const t=createTrial(4,true,true);
    assert.ok(act(t,relay).ok);
    const at=t.battle.armies[0]!.arrivalAtMs;
    advance(t,at-5000+offset);
    assert.ok(act(t,end?{...cast,faction:'E1',targetId:enemy}:{...cast,sequence:2}).ok);
    advance(t,at-1);
    const r=reload(t);
    assert.equal(r.battle.armies[0]!.relayTargetId,enemy);
    const events=advance(r,at+1);
    assert.equal(events.some(e=>e.type==='dispatch'&&e.sourceId===front),offset<=0);
    assert.equal(r.battle.armies.length,offset<=0?1:0);
    assert.equal(factionOf(r.battle,'P')!.orders!.readyAt.march,0);
    assert.ok(!advance(r,at+100).some(e=>e.type==='dispatch'));
  }
});

test('a sealed relay can receive its first leg without spending a second march or leaving a delayed order',()=>{
  const t=createTrial(4,true);
  assert.ok(act(t,cast).ok);
  assert.ok(act(t,{...relay,sequence:2,march:true}).ok);
  const ready=factionOf(t.battle,'P')!.orders!.readyAt.march;
  assert.ok(ready>0);
  const events=advance(t,5001);
  assert.ok(events.some(e=>e.type==='arrival'&&e.targetId===front));
  assert.ok(!events.some(e=>e.type==='dispatch'));
  assert.equal(factionOf(t.battle,'P')!.orders!.readyAt.march,ready);
});

test('pause and restore at expiry minus one, then compare exact expiry and sliced simulation',()=>{
  const t=createTrial(4,true);
  assert.ok(act(t,cast).ok);
  const once=structuredClone(t),expected=advance(once,16000);
  const events=advance(t,4999);
  rejected(t,attack);
  t.battle.status='paused';
  assert.deepEqual(advance(t,9000),[]);
  rejected(t,{...aid,sequence:2});
  const r=reload(t);
  r.battle.status='running';
  for(const at of [5000,5001]){
    events.push(...advance(r,at));
    assert.ok(preview(r,attack).ok);
    assert.ok(preview(r,{...aid,sequence:2,sourceId:front,targetId:home}).ok);
  }
  for(let at=5018;at<16000;at+=17)events.push(...advance(r,at));
  events.push(...advance(r,16000));
  assert.deepEqual(events,expected);
  assert.deepEqual(r,once);
});

test('reject malformed trial saves without changing the valid source',()=>{
  const t=createTrial(4,true);
  assert.ok(act(t,cast).ok);
  for(const corrupt of [
    (r:Trial)=>r.completed=3,(r:Trial)=>r.ready.P=35001,(r:Trial)=>delete r.ready.P,
    (r:Trial)=>r.seals[0]!.targetId=enemy,(r:Trial)=>r.seals[0]!.until=0,
    (r:Trial)=>r.seals[0]!.until=5001,(r:Trial)=>r.seals.push(r.seals[0]!),
    (r:Trial)=>city(r).garrison=-1,(r:Trial)=>r.battle.factions[0]!.orders!.equipped.pop(),
  ]){
    const r=structuredClone(t);corrupt(r);assert.throws(()=>reload(r));
  }
  assert.deepEqual(reload(t),t);
});

test('AI cannot issue a blocked attack, and can issue it again at the expiry boundary',()=>{
  const t=createTrial(4,true);
  city(t).garrison=1;
  city(t,enemy).garrison=22;
  Object.assign(city(t,'A01-N3'),{owner:'E1',garrison:1});
  factionOf(t.battle,'E1')!.orders!.readyAt.mobilize=25000;
  const action=aiOrder(t,'E1');
  assert.deepEqual(action,{...attack,march:true});
  assert.ok(act(t,cast).ok);
  assert.deepEqual(chooseAiAction(t.battle,'E1'),action);
  assert.equal(aiOrder(t,'E1'),null);
  rejected(t,action!);
  advance(t,5000);
  assert.deepEqual(aiOrder(t,'E1'),action);
  assert.ok(act(t,action!).ok);
});

test('an existing assault captures the sealed relay destination on the same tick, allowing reinforcement',()=>{
  const t=createTrial(4,true,true);
  city(t).garrison=40;
  city(t,enemy).garrison=1;
  city(t,'A01-N3').owner='E1';
  assert.ok(act(t,{...aid,sourceId:front,targetId:enemy}).ok);
  advance(t,1867);
  assert.ok(act(t,{...relay,sequence:2,march:true}).ok);
  assert.deepEqual(t.battle.armies.map(a=>a.arrivalAtMs),[5000,5000]);
  assert.ok(act(t,{...cast,faction:'E1',targetId:enemy}).ok);
  assert.ok(act(t,{...cast,sequence:3,targetId:home}).ok);
  const r=reload(t);
  const events=advance(r,5000);
  assert.deepEqual(events.filter(e=>e.atMs===5000&&e.targetId===enemy).map(e=>e.type),['arrival','capture','dispatch']);
  assert.equal(city(r,enemy).owner,'P');
  assert.deepEqual(r.seals.map(s=>s.targetId),[home]);
  assert.equal(reload(r).ready.P,32867);
});
