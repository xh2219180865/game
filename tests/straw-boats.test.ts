import test from 'node:test';
import assert from 'node:assert/strict';
import { advanceSimulation } from '../src/core/ai.ts';
import { applyBattleAction, factionOf } from '../src/core/battle.ts';
import { newBattleReview } from '../src/core/battle-review.ts';
import { weaponInterval } from '../src/core/city-abilities.ts';
import { freshProfile, nextWeekAt, observeTime, settleMatch } from '../src/core/progress.ts';
import { SELECTABLE_ACTIVE_IDS } from '../src/core/tactics.ts';
import { act, advance, createTrial, deck, enemy, equipBoats, front, home, preview, restore, type Trial, type TrialAction } from './empty-city-trial.ts';
import { activeBoat, boatStats, boatsUnlocked, quota } from './straw-boats.ts';

const cast={kind:'card',cardId:'strawBoats',targetId:front,faction:'P',sequence:1} as const;
const arrows={...cast,cardId:'barrage',faction:'E1'} as const;
const aid={kind:'dispatch',faction:'P',sourceId:home,targetId:front,sequence:1,march:true} as const;
const city=(t:Trial,id=front)=>t.battle.camps.find(c=>c.id===id)!;
const reload=(t:Trial)=>restore(JSON.stringify(t));
const stats=(t:Trial)=>boatStats(t.boats,t.battle.gameMs);
function trial(n=25,both=false){
  const t=createTrial(6,both);
  equipBoats(t);city(t).garrison=n;
  return t;
}
function issue(t:Trial,a:TrialAction){
  const before=structuredClone(t),p=preview(t,a);
  assert.deepEqual(t,before);
  const result=act(t,a);
  assert.deepEqual(result,p);
  if(!result.ok)assert.fail(result.reason);
  return result.events;
}
function rejected(t:Trial,a:TrialAction){
  const before=structuredClone(t);
  assert.equal(preview(t,a).ok,false);
  assert.equal(act(t,a).ok,false);
  assert.deepEqual(t,before);
}

test('six formal finishes unlock a trial option, without editing the original deck or profile',()=>{
  for(const formalCompleted of [3,4,5,6]){
    const p=freshProfile(0,'trial');p.formalCompleted=formalCompleted;
    observeTime(p,nextWeekAt(p.weekId));
    const t=createTrial(p.formalCompleted),before=structuredClone(p);
    assert.equal(boatsUnlocked(JSON.parse(JSON.stringify(p))),formalCompleted===6);
    rejected(t,cast);
    assert.equal(deck(t,'P')[2],'recall');
    if(formalCompleted<6)assert.throws(()=>equipBoats(t));
    else{
      equipBoats(t);
      assert.deepEqual(deck(reload(t),'P'),['mobilize','march','strawBoats','feint','barrage','rampart']);
      rejected(t,{...cast,cardId:'recall'});
    }
    assert.deepEqual(p,before);
  }
  assert.equal(SELECTABLE_ACTIVE_IDS.length,8);
  assert.equal(applyBattleAction(trial().battle,cast as never).ok,false);
});

test('only natural settlement with a departure counts toward the sixth finish',()=>{
  for(const [played,forfeit] of [[false,false],[true,true],[true,false]]){
    const p=freshProfile(0,'trial'),b=createTrial(5).battle;
    p.formalCompleted=5;
    p.activeMatch={battle:b,modeId:'arena-four',rankedCommitment:true,realStartedAt:0,startWeekId:p.weekId,review:newBattleReview(b)};
    if(played)assert.ok(applyBattleAction(b,aid).ok);
    if(!forfeit)advanceSimulation(b,b.deadlineMs!);
    settleMatch(p,b.id,0,forfeit?'forfeit':'natural',()=>0);
    assert.equal(boatsUnlocked(p),played&&!forfeit);
  }
});

test('invalid targets, duplicates, cooldown and rejected arrows never spend an action',()=>{
  const t=trial();
  for(const targetId of [enemy,'A01-N5','missing'])rejected(t,{...cast,targetId});
  rejected(t,{...cast,sequence:NaN});
  issue(t,cast);rejected(t,cast);rejected(t,{...cast,sequence:2});
  rejected(t,{...cast,sequence:2,targetId:home});
  assert.throws(()=>equipBoats(t));
  city(t,enemy).garrison=0;rejected(t,arrows);
  assert.equal(t.boats.ready.P,35000);
  advance(t,34999);
  rejected(t,{...cast,sequence:2,targetId:home});
  advance(t,35000);issue(t,{...cast,sequence:2,targetId:home});
});

test('loss and card events count deaths once, conversion never dispatches troops',()=>{
  for(const [n,blocked,deaths,converted] of [[1,0,1,0],[5,2,3,2],[25,3,3,3],[50,5,5,5],[52,5,6,4],[60,6,6,0]] as const){
    const t=trial(n);
    issue(t,cast);
    const events=issue(t,arrows);
    assert.deepEqual(events.map(e=>[e.type,e.amount]),[['garrison-loss',deaths],['card',deaths],...(converted?[['garrison-change',converted]]:[])]);
    assert.equal(city(t).garrison,n-deaths+converted);
    assert.deepEqual(stats(t),{casts:1,unused:0,blocked,deaths,converted,net:deaths-converted});
    assert.equal(t.battle.hasPlayerDispatch,false);
    assert.equal(t.battle.armies.length,0);
    assert.deepEqual(reload(t),t);
  }
});

test('a single high-tier hit also respects the conversion cap',()=>{
  const t=trial(90);city(t).tier=2;
  issue(t,cast);issue(t,arrows);
  assert.deepEqual(stats(t),{casts:1,unused:0,blocked:7,deaths:7,converted:6,net:1});
  assert.equal(city(reload(t)).garrison,89);
});

test('three different adjacent opponents at the same instant share one quota even across reloads',()=>{
  let t=trial(50);
  city(t,home).owner='E2';
  Object.assign(city(t,'A01-N5'),{owner:'E3',nextShotAtMs:weaponInterval('tower',1)});
  issue(t,cast);
  for(const faction of ['E1','E2','E3'] as const){
    issue(t,{...arrows,faction});
    t=reload(t);
  }
  const d=t.boats.casts[0]!;
  assert.deepEqual(d.hits.map(h=>[h.blocked,h.deaths,h.converted]),[[5,5,5],[5,5,1],[5,5,0]]);
  assert.equal(quota(d),0);
  assert.equal(stats(t).net,9);
  assert.equal(city(t).garrison,41);
});

test('empty camp rejects an empty shot and never converts losses of nearby reinforcements',()=>{
  const t=trial(0);issue(t,cast);rejected(t,arrows);
  issue(t,{...aid,sequence:2});
  issue(t,{...arrows,cardId:'feint'});
  advance(t,2600);
  const events=issue(t,{...arrows,sequence:2});
  assert.deepEqual(events.map(e=>[e.type,e.amount]),[['army-loss',2],['card',0]]);
  assert.equal(city(t).garrison,0);
  assert.equal(t.battle.armies[0]!.remainingCount,8);
  advance(t,6000);
  assert.equal(stats(reload(t)).unused,1);
});

test('an arrow hitting both garrison and incoming army only converts garrison loss',()=>{
  const t=trial();issue(t,cast);issue(t,{...aid,sequence:2});
  advance(t,2600);
  const control=structuredClone(t.battle);
  const expected=applyBattleAction(control,arrows);
  const events=issue(t,arrows);
  assert.ok(events.some(e=>e.type==='army-loss'));
  assert.deepEqual(events.filter(e=>e.type==='army-loss'),expected.events.filter(e=>e.type==='army-loss'));
  assert.deepEqual(t.battle.armies,control.armies);
  assert.equal(stats(t).net,0);
  assert.equal(stats(t).converted,3);
});

test('attacking a protected opponent credits actual kills and preserves the fire combo',()=>{
  const t=createTrial(6);equipBoats(t,'E1');
  issue(t,{...cast,faction:'E1',targetId:enemy});
  issue(t,{...cast,cardId:'feint',targetId:enemy});
  advance(t,1000);
  const events=issue(t,{...cast,cardId:'barrage',targetId:enemy,sequence:2});
  assert.equal(events.find(e=>e.type==='card')!.combo,'firestorm');
  assert.equal(reload(t).battle.strategyStats!.barrage,3);
  assert.equal(boatStats(t.boats,1000,'E1').converted,3);
  assert.equal(stats(t).casts,0);
});

test('empty city, rampart, fire and boats have independent lifetimes and effects',()=>{
  const t=trial(25,true);
  assert.deepEqual(deck(t,'P'),['emptyCity','march','strawBoats','feint','barrage','rampart']);
  issue(t,{...cast,cardId:'emptyCity'});
  issue(t,{...cast,cardId:'rampart',sequence:2});
  issue(t,{...arrows,cardId:'feint'});
  issue(t,{...cast,sequence:3});
  rejected(t,{...aid,faction:'E1',sourceId:enemy,sequence:2});
  issue(t,{...arrows,sequence:2});
  advance(t,5000);
  assert.equal(city(t).garrison,20);
  assert.equal(t.seals.length,0);
  assert.ok(activeBoat(reload(t).boats,front,5000));
  advance(t,6000);
  assert.equal(city(t).garrison,19);
  assert.ok(city(t).rampartUntil!>6000&&city(t).feintUntil>6000);
  assert.equal(stats(t).blocked,3);
});

test('casting after a shot never heals it, an expired unused cast counts once',()=>{
  const t=trial();issue(t,arrows);issue(t,cast);
  assert.equal(city(t).garrison,19);
  assert.equal(stats(t).unused,0);
  const baseline=structuredClone(t.battle);
  advance(t,7000);advanceSimulation(baseline,7000);
  assert.deepEqual(t.battle,baseline);
  assert.deepEqual(stats(reload(t)),{casts:1,unused:1,blocked:0,deaths:0,converted:0,net:0});
});

test('one millisecond either side of expiry, pause, reload and time slicing agree',()=>{
  for(const now of [5999,6000,6001]){
    const t=trial();issue(t,cast);
    const once=structuredClone(t),expected=advance(once,now);
    const events=advance(t,5998);
    t.battle.status='paused';rejected(t,arrows);
    assert.deepEqual(advance(t,7000),[]);
    const r=reload(t);r.battle.status='running';
    for(let i=5999;i<=now;i++)events.push(...advance(r,i));
    assert.deepEqual(events,expected);
    assert.deepEqual(r,once);
    issue(r,arrows);
    assert.equal(stats(r).converted,now===5999?3:0);
    assert.equal(stats(r).unused,now===5999?0:1);
  }
});

test('capture ends protection before expiry, the new owner cannot borrow it',()=>{
  const t=trial(8);
  issue(t,cast);issue(t,{...aid,faction:'E1',sourceId:enemy});
  advance(t,3125);
  assert.equal(city(t).owner,'E1');
  const r=reload(t);
  assert.equal(activeBoat(r.boats,front,3125),undefined);
  assert.equal(stats(r).unused,1);
  const n=city(r).garrison;
  issue(r,{...cast,cardId:'barrage',sequence:2});
  assert.equal(city(r).garrison,Math.max(0,n-6));
});

test('reject malformed timers, identity, quota, duplicate hit records and locked decks',()=>{
  const t=trial();issue(t,cast);issue(t,arrows);
  for(const corrupt of [
    (r:Trial)=>r.completed=5,(r:Trial)=>delete r.boats.ready.P,(r:Trial)=>r.boats.ready.P=35001,(r:Trial)=>r.boats.ready.P=0,
    (r:Trial)=>r.boats.casts[0]!.targetId=enemy,(r:Trial)=>r.boats.casts[0]!.atMs=1,
    (r:Trial)=>r.boats.casts[0]!.hits[0]!.converted=7,(r:Trial)=>r.boats.casts[0]!.hits[0]!.blocked=-1,
    (r:Trial)=>r.boats.casts[0]!.hits.push(r.boats.casts[0]!.hits[0]!),
  ]){
    const copy=structuredClone(t);corrupt(copy);assert.throws(()=>reload(copy));
  }
  assert.deepEqual(reload(t),t);
});

test('protecting another city does not change a shot or a subsequent assault on the front',()=>{
  for(const targetId of [home,front]){
    const t=trial(25);issue(t,{...cast,targetId});
    const control=structuredClone(t.battle);
    if(targetId===home)assert.deepEqual(act(t,arrows),applyBattleAction(control,arrows));
    const attack={...aid,faction:'E1',sourceId:enemy,sequence:2} as const;
    assert.deepEqual(act(t,attack),applyBattleAction(control,attack));
    assert.deepEqual(advance(t,6000),advanceSimulation(control,6000));
    assert.deepEqual(t.battle,control);
    assert.equal(stats(t).unused,1);
  }
});

test('capture refunds the boat cooldown, a fresh deployment has a fresh quota',()=>{
  const t=trial(50);
  city(t,enemy).garrison=1;
  issue(t,cast);issue(t,arrows);
  issue(t,{...aid,sourceId:front,targetId:enemy,sequence:2});
  const events=advance(t,3200);
  assert.ok(events.some(e=>e.type==='capture'&&e.faction==='P'));
  assert.equal(reload(t).boats.ready.P,31000);
  assert.equal(quota(t.boats.casts[0]!),1);
  advance(t,31000);
  issue(t,{...cast,sequence:3,targetId:home});
  assert.equal(quota(reload(t).boats.casts[1]!),6);
});
