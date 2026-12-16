import {newBattleReview} from '../src/core/battle-review.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceBattle,applyBattleAction,createBattle} from '../src/core/battle.ts';
import {selectHighlight} from '../src/core/battle-review.ts';
import {freshProfile,observeTime,settleMatch,syncUnlocks,tieredMerit} from '../src/core/progress.ts';
import {decodeEnvelope,envelopeFor,SLOT_KEYS} from '../src/app/storage.ts';
import {validateBattle,validateProfile} from '../src/app/validation.ts';
import {GameSession} from '../src/app/session.ts';
import {GameView} from '../src/render/game.ts';
import {canvasRecorder} from './canvas-recorder.ts';
import type {Battle,BattleResult} from '../src/core/types.ts';

const now=Date.parse('2026-12-12T12:00:00+08:00');
function field(durationMs:180000|240000=180000){
  return createBattle('A01',{id:'test',ruleRevision:'1.8',tuningVersion:1,pace:{version:1,durationMs}});
}
function report(atMs:number,rank=1,won=rank===1):BattleResult{
  return {reason:won?'last-camp':'eliminated',atMs,independentWinner:won?'P':null,playerRank:rank,
    ranks:{P:rank,E1:won?2:1},stats:[{faction:'P',camps:won?2:0,troops:50,rank},{faction:'E1',camps:won?0:2,troops:0,rank:won?2:1}]};
}
function profile(b:Battle){
  const p=freshProfile(now,'career');p.firstDragCompleted=true;p.tutorialFirstWins=['L01'];syncUnlocks(p);
  p.activeMatch={battle:b,modeId:'arena-four',review:newBattleReview(b),rankedCommitment:true,realStartedAt:now,startWeekId:p.weekId};
  return p;
}
function draw(p:ReturnType<typeof profile>,review=false){
  const session=new GameSession({now:()=>now,random:()=>.3,notify(){},events(){},storage:{
    async read(){return null;},async write(){assert.fail('drawing must be read-only');},async remove(){assert.fail();}}});
  session.profile=p;session.page='result';
  const d=canvasRecorder(),v=new GameView(d.ctx,session);v.viewport={width:390,height:844,top:44,bottom:34};v.draw(0);if(review)v.regions.find(r=>r.id==='result-details')!.run();d.texts.length=0;v.draw(2000);
  return d.texts.filter(t=>t.visible).map(t=>t.text).join('');
}
function enemyCamp(b:Battle){return b.camps.find(c=>c.id==='A01-N4')!;}
function raid(b:Battle,sequence=1){
  assert.ok(applyBattleAction(b,{kind:'dispatch',sourceId:'A01-N4',targetId:'A01-P1',faction:'E1',sequence}).ok);
}
function charge(b:Battle){
  assert.ok(applyBattleAction(b,{kind:'dispatch',sourceId:'A01-P1',targetId:'A01-N4',march:true,faction:'P',sequence:1}).ok);
}

test('sweep requires a solo last-camp win strictly before 120 seconds; standing highlights remain fallbacks',()=>{
  assert.equal(selectHighlight(report(119999))?.id,'sweep');
  assert.equal(selectHighlight(report(120000)),undefined);
  assert.equal(selectHighlight(report(119999,2)),undefined);
  const r=report(119999);r.reason='deadline';assert.equal(selectHighlight(r),undefined);
  r.stats[1]!.camps=2;assert.equal(selectHighlight(r)?.id,'tiebreak');
  assert.equal(selectHighlight(r,undefined,true)?.id,'reversal');
  r.independentWinner=null;assert.equal(selectHighlight(r,undefined,true),undefined);
});
test('chronicle follows settlement priority and records only the first natural award across weeks',()=>{
  for(const id of ['diversion','sharpshooter','ironWall','sweep','reversal','tiebreak'] as const){
    const b=field(),p=profile(b),deadline=id==='reversal'||id==='tiebreak';
    b.status='finished';b.result=report(deadline?180000:119999);
    if(deadline){b.result.reason='deadline';b.result.stats[1]!.camps=2;}
    b.highlights={diversion:id==='diversion',barrageArmies:['diversion','sharpshooter'].includes(id)?2:0,
      blocked:deadline||id==='sweep'?0:25};
    if(id!=='tiebreak')Object.assign(p.activeMatch!.review!,{trailing:true,reversed:true});
    const match=structuredClone(p.activeMatch!),first=now+12345;
    assert.equal(settleMatch(p,b.id,first,'natural',()=>0).highlight?.id,id);
    const q=decodeEnvelope(JSON.stringify(envelopeFor(p,1,first))).data;
    assert.deepEqual(q.firstHighlightAt,{[id]:first});
    assert.equal(settleMatch(q,b.id,first+1,'natural',()=>0),q.latestResult);
    const before=structuredClone(q);draw(q);draw(q,true);assert.deepEqual(q,before);
    const later=first+7*86400000;
    assert.equal(observeTime(q,later),'changed');
    match.realStartedAt=later;match.startWeekId=q.weekId;match.battle.id='second';
    q.activeMatch=match;settleMatch(q,'second',later+1,'natural',()=>0);
    validateProfile(q);
    assert.deepEqual(q.firstHighlightAt,{[id]:first});
    assert.equal(q.highlightCounts[id],2);assert.deepEqual(q.medals,[id]);
  }
});
test('failed settlement leaves no first date, then retry and reload commit exactly once',async()=>{
  const b=field(),p=profile(b);
  b.highlights={diversion:false,barrageArmies:2,blocked:0};
  b.gameMs=b.deadlineMs!-1;
  for(const f of b.factions)f.nextAiAtMs=b.deadlineMs!+1;
  const data=new Map([[SLOT_KEYS[1],JSON.stringify(envelopeFor(p,1,now))]]);
  let clock=now,fail=false;
  const session=new GameSession({now:()=>clock,random:()=>.1,notify(){},events(){},storage:{
    async read(key){return data.get(key)??null;},async remove(){assert.fail();},
    async write(key,value){if(fail)throw Error('write failed');data.set(key,value);},
  }});
  for(const attempt of [1,2]){
    fail=false;await session.load();await session.resume();assert.equal(session.page,'battle',session.error);
    fail=attempt===1;clock+=1000;session.tick(1);
    for(let i=0;i<50&&session.busy;i++)await new Promise(resolve=>setImmediate(resolve));
    assert.equal(session.page,fail?'recovery':'result');
    assert.equal(session.profile!.firstHighlightAt?.sharpshooter,fail?undefined:clock);
  }
  clock+=1000;await session.load();
  assert.deepEqual(session.profile!.firstHighlightAt,{sharpshooter:now+2000});
  assert.equal(session.profile!.highlightCounts.sharpshooter,1);
});
test('chronicle rejects invalid, unearned and future dates in saved profiles',()=>{
  const p=profile(field());p.activeMatch=null;p.medals=['sweep'];p.highlightCounts.sweep=1;
  for(const first of [null,[],{unknown:now},{constructor:now},{ironWall:now},{sweep:-1},{sweep:now+1},{sweep:0.5},{sweep:'today'}]){
    assert.throws(()=>envelopeFor({...p,firstHighlightAt:first as never},1,now),/高光首次/);
  }
  p.firstHighlightAt={sweep:now};p.highlightCounts.sweep=0;
  assert.throws(()=>validateProfile(p),/高光首次/);
});
test('the selected highlight survives a reload and only that career counter advances',()=>{
  for(const [id,title] of [['sweep','秋风扫落叶'],['ironWall','铜墙铁壁'],['sharpshooter','箭无虚发'],['reversal','逆势夺冠'],['tiebreak','兵力险胜']] as const){
    const b=field(),p=profile(b),deadline=id==='reversal'||id==='tiebreak';
    b.result=report(deadline?180000:119999);b.status='finished';b.hasPlayerDispatch=true;
    if(deadline){b.result.reason='deadline';b.result.stats[1]!.camps=2;}
    if(id==='ironWall'||id==='sharpshooter')b.highlights={blocked:25,barrageArmies:id==='sharpshooter'?2:0,diversion:false};
    p.highlightCounts[id]=1;p.medals=[id];
    if(id==='reversal')Object.assign(p.activeMatch!.review!,{trailing:true,reversed:true});
    const r=settleMatch(p,b.id,now,'natural',()=>.1);
    assert.equal(r.highlight?.id,id);assert.equal(r.rankDeltaApplied,30);
    const saved=decodeEnvelope(JSON.stringify(envelopeFor(p,1,now))).data;
    assert.equal(saved.highlightCounts[id],2);assert.deepEqual(saved.medals,[id]);
    assert.equal(saved.firstHighlightAt,undefined,'an earlier undated award stays undated');
    assert.equal(Object.values(saved.highlightCounts).reduce((s,n)=>s+n,0),2);
    const text=draw(saved);assert.ok(text.includes(title));assert.match(text,/生涯达成 2 次/);
    if(id==='ironWall')assert.match(text,/抵挡 25 点伤害/);
    if(id==='sweep')assert.match(text,/119 秒全歼/);
  }
});
test('barrage measures one cast, needs a real garrison loss, and works even in defeat',()=>{
  for(const [armies,guard,hit] of [[1,10,false],[2,0,false],[2,10,true],[3,12,true]] as const){
    const b=field(),target=enemyCamp(b);target.owner='E1';target.garrison=40;
    for(let i=1;i<=armies;i++)raid(b,i);
    target.garrison=guard;
    assert.ok(applyBattleAction(b,{kind:'card',cardId:'barrage',targetId:target.id,sequence:1,faction:'P'}).ok);
    validateBattle(b);
    assert.equal(b.highlights?.barrageArmies??0,hit?armies:0);
    const lost=report(35000,3);
    assert.equal(selectHighlight(lost,b.highlights)?.id,hit?'sharpshooter':undefined);
    if(hit){
      const p=profile(b);b.result=lost;b.status='finished';
      settleMatch(p,b.id,now,'natural',()=>0);validateProfile(p);
      assert.match(draw(p),/箭无虚发.*守军和 [23] 支敌军/);assert.equal(p.highlightCounts.sharpshooter,1);
    }
  }
});
test('wall mitigation counts real grouped losses, excludes overkill, checks 24 / 25 and requires victory',()=>{
  for(const [troops,blocked] of [[106,24],[110,25]] as const){
    const b=field(),source=enemyCamp(b),home=b.camps[0]!;
    Object.assign(source,{owner:'E1',tier:3,feintUntil:6000,garrison:troops});
    Object.assign(home,{tier:2,garrison:60});
    raid(b);
    assert.ok(applyBattleAction(b,{kind:'card',cardId:'rampart',targetId:home.id,faction:'P',sequence:1}).ok);
    advanceBattle(b,b.armies[0]!.arrivalAtMs);validateBattle(b);
    assert.equal(b.highlights?.blocked,blocked);
    assert.equal(selectHighlight(report(125000),b.highlights)?.id,blocked===25?'ironWall':undefined);
    assert.equal(selectHighlight(report(125000,2),b.highlights),undefined);
  }
  const b=field();Object.assign(enemyCamp(b),{owner:'E1',tier:3,garrison:140});
  Object.assign(b.camps[0]!,{garrison:1,rampartUntil:6000});raid(b);advanceBattle(b,6000);
  assert.equal(b.highlights?.blocked??0,0);
});
test('wood and guard damage add across attacks; suppressing wood removes its contribution',()=>{
  const b=field(),home=b.camps[0]!;Object.assign(home,{ability:'wood',tier:3,garrison:120});
  const source=enemyCamp(b);Object.assign(source,{owner:'E1',tier:3,feintUntil:20000,garrison:100});raid(b);
  advanceBattle(b,b.armies[0]!.arrivalAtMs);assert.equal(b.highlights?.blocked,10);
  home.feintUntil=b.gameMs+6000;source.garrison=100;raid(b,2);
  advanceBattle(b,b.armies[0]!.arrivalAtMs);assert.equal(b.highlights?.blocked,10);
  home.garrison=90;home.type='fort';home.ability='grain';source.garrison=100;raid(b,3);
  advanceBattle(b,b.armies[0]!.arrivalAtMs);assert.equal(b.highlights?.blocked,15);
});
test('passive mitigation alone earns nothing and a volley and its subsequent arrival each count once',()=>{
  for(const rampart of [false,true]){
    const b=field(),home=b.camps[0]!,source=enemyCamp(b);
    b.factions.find(f=>f.id==='P')!.passives.bulwark=rampart?0:4;
    Object.assign(home,{tier:3,garrison:118,rampartUntil:rampart?6000:0});
    Object.assign(source,{type:'archery',owner:'E1',tier:3,garrison:100,ability:'grain'});
    raid(b);
    const a=b.armies[0]!,events=advanceBattle(b,a.volleyCheckAtMs!);
    const volley=events.find(e=>e.type==='volley')!.amount!;
    const lost=events.find(e=>e.type==='garrison-loss'&&e.reason==='volley')?.amount??0;
    assert.ok(volley>lost);assert.equal(b.highlights?.blocked??0,rampart?volley-lost:0);
    const hit=advanceBattle(b,a.arrivalAtMs).find(e=>e.type==='arrival')!;
    assert.equal(b.highlights?.blocked??0,rampart?volley-lost+hit.amount!-hit.defenderLoss!:0);
  }
});
test('diversion is sampled at capture, excludes neutral and safe captures, persists and wins priority exactly once',()=>{
  for(const mode of ['threat','safe','neutral','two'] as const){
    const b=field();for(const c of b.camps)if(c.owner!=='P')c.owner=null;
    const target=enemyCamp(b);target.owner='E1';target.garrison=6;b.camps[0]!.garrison=48;
    if(mode!=='safe')raid(b);
    if(mode==='neutral')target.owner=null;
    if(mode==='two')b.camps[1]!.owner='P';
    charge(b);advanceBattle(b,5000);
    assert.equal(target.owner,'P');assert.equal(b.result?.independentWinner,'P');
    assert.equal(b.highlights?.diversion??false,mode==='threat');
    if(mode!=='threat')continue;
    assert.equal(selectHighlight(report(150000,2),b.highlights),undefined);
    Object.assign(b.highlights!,{blocked:27,barrageArmies:2});
    const p=profile(b),r=settleMatch(p,b.id,now,'natural',()=>.2);
    assert.equal(r.highlight?.id,'diversion');
    assert.equal(settleMatch(p,b.id,now,'natural',()=>.5),r);
    const saved=decodeEnvelope(JSON.stringify(envelopeFor(p,1,now))).data;
    assert.deepEqual(saved.medals,['diversion']);assert.deepEqual(saved.highlightCounts,{diversion:1,sharpshooter:0,ironWall:0,sweep:0,reversal:0,tiebreak:0});
    const text=draw(saved);assert.match(text,/军功 \+30.*围魏救赵.*生涯达成 1 次/);
    assert.doesNotMatch(text,/箭无虚发|秋风扫落叶|闪电破局|铜墙铁壁/);
  }
});
test('malformed highlight evidence and forged rewards are rejected, forfeits are never credited',()=>{
  const b=field();b.highlights={blocked:-1,barrageArmies:0,diversion:false};assert.throws(()=>validateBattle(b),/高光/);
  b.highlights={blocked:0,barrageArmies:4,diversion:false};assert.throws(()=>validateBattle(b),/高光/);
  b.highlights.barrageArmies=2;const p=profile(b);settleMatch(p,b.id,now,'forfeit',()=>0);
  assert.equal(p.firstHighlightAt,undefined);
  assert.deepEqual(p.medals,[]);p.latestResult!.highlight={id:'sweep'};assert.throws(()=>validateProfile(p),/高光/);
});
for(const [duration,min] of [[180000,35000],[240000,60000]] as const)test(`${duration}: merit at exact cutoff, legacy receipt and report explanation`,()=>{
  for(const [rank,award] of [[1,20],[2,15],[3,5],[4,0]] as const){
    const r=report(min,rank,false);
    assert.equal(tieredMerit(r,false,true,duration),award);
    assert.equal(tieredMerit(r,false,false,duration),0);
    assert.equal(tieredMerit({...r,atMs:min-1},false,true,duration),0);
  }
  assert.equal(tieredMerit(report(1),true,true,duration),30);
  for(const at of [min-1,min]){
    const b=field(duration),p=profile(b);b.hasPlayerDispatch=true;b.result=report(at,2);b.status='finished';
    const r=settleMatch(p,b.id,now,'natural',()=>0);
    assert.equal(r.rankDeltaApplied,at===min?15:0);validateProfile(p);
    assert.equal(r.durationMs,duration);
    if(at<min){assert.ok(!draw(p).includes('战斗满'));assert.ok(draw(p,true).includes(`战斗满 ${min/1000} 秒`));}
    if(duration===180000&&at===min){delete r.durationMs;assert.throws(()=>validateProfile(p),/阶梯军功/);}
    if(at<min){delete r.durationMs;validateProfile(p);}
  }
});
