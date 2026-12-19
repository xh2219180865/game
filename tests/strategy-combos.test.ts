import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceBattle,applyBattleAction,createBattle,factionOf} from '../src/core/battle.ts';
import {newBattleReview,observeReview,validReview} from '../src/core/battle-review.ts';
import {weaponInterval,weaponOf} from '../src/core/city-abilities.ts';
import {COMBOS,type ComboId} from '../src/core/strategy-combos.ts';
import {roadId} from '../src/core/maneuvers.ts';
import type {ActiveCardId,Battle,BattleEvent,FactionId} from '../src/core/types.ts';
import {validateBattle,validateProfile} from '../src/app/validation.ts';
import {decodeEnvelope,envelopeFor} from '../src/app/storage.ts';
import {freshProfile,settleMatch,syncUnlocks} from '../src/core/progress.ts';
import {GameSession} from '../src/app/session.ts';
import {GameView} from '../src/render/game.ts';
import {canvasRecorder} from './canvas-recorder.ts';

const target='A01-N5',road=roadId('A01-N3',target);
const camp=(b:Battle,id=target)=>b.camps.find(c=>c.id===id)!;
function field(defending=false,garrison=25,extra?:'ambush'|'recall'){
  const b=createBattle('A01',{id:'combos',topology:{version:4,template:'radial',seed:101},
    pace:{version:1,durationMs:180000},strategyLoadout:extra?[extra,'march','supply','feint','barrage','rampart']:undefined});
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
    advanceBattle(b,miss?923:924);cast(b,'recall',a.id);
    advanceBattle(b,a.arrivalAtMs);
    assert.equal(camp(b).recallUntil,at+(miss?0:2));
    return {b,at};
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
// Replay each batch twice to exercise the same cursor as GameSession.
for(const id of Object.keys(COMBOS) as ComboId[])test(id+' uses actual outcomes and survives pause and duplicate delivery',()=>{
  for(const miss of [false,true]){
    const sc=scenario(id,miss) as {b:Battle;at:number;castNow?:()=>BattleEvent[]};
    const {b,at,castNow}=sc;
    const review=newBattleReview(b),owners=new Map(b.camps.map(c=>[c.id,c.owner]));
    if(castNow){
      const events=castNow();validateBattle(b);
      assert.deepEqual(hits(events),miss?[]:[id]);
      observeReview(review,owners,events);const copy=structuredClone(review);
      observeReview(review,owners,events);assert.deepEqual(review,copy);assert.ok(validReview(review,b.gameMs));
      assert.deepEqual(review.combos??[],miss?[]:[{id,atMs:b.gameMs,eventId:events.find(e=>e.combo)!.id,targetId:target}]);
      continue;
    }
    const ref=structuredClone(b),expected=advanceBattle(ref,at);
    const events=advanceBattle(b,at-1);
    b.status='paused';assert.deepEqual(advanceBattle(b,at),[]);
    const restored:Battle=JSON.parse(JSON.stringify(b));validateBattle(restored);
    restored.status='running';events.push(...advanceBattle(restored,at));validateBattle(restored);
    assert.deepEqual(events,expected);assert.deepEqual(restored,ref);
    assert.deepEqual(hits(events),miss?[]:[id]);
    observeReview(review,owners,events);const copy=structuredClone(review);
    observeReview(review,owners,events);assert.deepEqual(review,copy);assert.ok(validReview(review,at));
    assert.deepEqual(review.combos??[],miss?[]:[{id,atMs:at,eventId:events.find(e=>e.combo)!.id,targetId:target}]);
    if(id!=='firestorm')assert.equal(camp(restored).owner,'P');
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

test('tampered pending evidence and invalid or duplicate review records fail validation',()=>{
  const {b}=scenario('fortress');b.armies[0]!.suppliedAgainst=b.nextEventId;
  assert.throws(()=>validateBattle(b),/援军组合/);
  const {b:fire}=scenario('firestorm');advanceBattle(fire,1000);camp(fire).fireHit!.kind='both';
  assert.throws(()=>validateBattle(fire),/火攻组合/);
  const review=newBattleReview(fire),item={id:'raid',eventId:1,targetId:target,atMs:1};
  for(const combos of [[item,item],[{...item,count:-1}],[{...item,count:2}],[{...item,id:'constructor'}],[{...item,eventId:999}],[{...item,atMs:2}],[null]]){
    assert.equal(validReview({...review,combos},1),false);
  }
});

test('the saved battle notice, report and review agree without changing any career award',()=>{
  const now=Date.parse('2026-12-15T12:00:00+08:00'),{b,at}=scenario('raid');
  const p=freshProfile(now,'combo');p.firstDragCompleted=true;p.tutorialFirstWins=['L01'];syncUnlocks(p);
  const review=newBattleReview(b),owners=new Map(b.camps.map(c=>[c.id,c.owner]));
  p.activeMatch={battle:b,review,modeId:'arena-four',rankedCommitment:true,realStartedAt:now,startWeekId:p.weekId};
  const events=advanceBattle(b,at);observeReview(review,owners,events);
  const reload=()=>decodeEnvelope(JSON.stringify(envelopeFor(p,1,now))).data;
  const session=new GameSession({now:()=>now,random:()=>.2,notify(){},events(){},storage:{
    async read(){return null;},async write(){assert.fail('rendering must not save');},async remove(){assert.fail();}}});
  const d=canvasRecorder(),v=new GameView(d.ctx,session);
  const draw=(ms:number)=>{d.texts.length=0;v.draw(ms);return d.texts.filter(t=>t.visible).map(t=>t.text).join('');};
  session.profile=reload();session.page='battle';
  for(const [width,height] of [[390,844],[280,508]] as const){
    v.viewport={width,height,top:0,bottom:0};session.profile.settings.reducedMotion=width===280;
    assert.match(draw(0),/烈焰奇袭/);
    assert.match(draw(5000),/烈焰奇袭/);
  }
  session.match!.battle.gameMs+=1800;
  assert.doesNotMatch(draw(5001),/烈焰奇袭/);
  b.hasPlayerDispatch=true;b.status='finished';
  b.result={reason:'last-camp',atMs:at,playerRank:1,independentWinner:'P',ranks:{P:1,E1:2},
    stats:[{faction:'P',camps:3,troops:40,rank:1},{faction:'E1',camps:0,troops:0,rank:2}]};
  const control=structuredClone(p);delete control.activeMatch!.review!.combos;
  settleMatch(control,b.id,now,'natural',()=>.2);
  const r=settleMatch(p,b.id,now,'natural',()=>.2);
  assert.equal(settleMatch(p,b.id,now,'natural',()=>.5),r);
  assert.deepEqual(p.comboCounts,{raid:1});assert.equal(p.lastHighlightAt?.sweep,now);
  const invalid=reload();invalid.comboCounts!.raid=-1;assert.throws(()=>validateProfile(invalid),/连携次数/);
  assert.equal(p.rankPoints,control.rankPoints+5);assert.equal(p.medals.includes('sweep'),true);assert.equal(p.highlightCounts.sweep,1);
  session.profile=reload();session.page='result';v.viewport={width:390,height:844,top:44,bottom:34};
  assert.match(draw(6000),/烈焰奇袭/);v.regions.find(r=>r.id==='result-details')!.run();
  assert.match(draw(6100),/烈焰奇袭/);
  r.review!.combos![0]!.atMs=at+1;
  assert.throws(()=>validateProfile(p),/战报过程/);
});

test('repeat combos keep their last timestamp, count each committed event once',()=>{
  const {b}=scenario('raid'),review=newBattleReview(b);
  const first=review.lastEventId+1;
  const events:BattleEvent[]=[0,1].map(i=>({type:'card',combo:'raid',faction:'P',id:first+i,targetId:target,atMs:10+i}));
  observeReview(review,new Map(),events);observeReview(review,new Map(),events);
  assert.deepEqual(review.combos,[{id:'raid',count:2,eventId:first+1,targetId:target,atMs:11}]);
  assert.ok(validReview(review,12));
});
