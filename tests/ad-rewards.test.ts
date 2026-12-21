import assert from 'node:assert/strict';
import test from 'node:test';
import {decodeEnvelope,envelopeFor} from '../src/app/storage.ts';
import {validateProfile} from '../src/app/validation.ts';
import {claimChoice,freshProfile,generateRewards,grantAssistCard,rerollChoice,rewardIdOf,type Profile} from '../src/core/progress.ts';
import {MAX_STRATEGIES,SELECTABLE_ACTIVE_IDS} from '../src/core/tactics.ts';

const now=5000,id='video-1';
function result(won:boolean,firstWin=false){
  const p=freshProfile(now,'video');
  p.nextMatchSequence=2;
  p.careerWins=won?(firstWin?1:2):0;p.wonBefore=won;
  p.recentResults=[won];
  p.latestResult={matchId:id,sides:2,cities:7,atMs:98000,won,firstWin,claimed:null};
  if(won){
    p.choice={id,options:generateRewards(firstWin,0,()=>.99)};
    p.dryWins=firstWin?0:1;
  }
  validateProfile(p);
  return p;
}
function reload(p:Profile){
  return decodeEnvelope(JSON.stringify(envelopeFor(p,1,now))).data;
}
const noDraw=()=>assert.fail('invalid request consumed a random draw');

test('the extra draw replaces all three cards once, keeping the same win and receipt across a save',()=>{
  const p=result(true),old=structuredClone(p);
  assert.ok(!('adBreak' in p)&&!('rerolled' in p.choice!));
  assert.deepEqual(reload(p),p);
  assert.equal(rerollChoice(p,'stale',noDraw),false);
  assert.equal(grantAssistCard(p,id,now,noDraw),null);
  assert.deepEqual(p,old);
  assert.equal(rerollChoice(p,id,()=>.99),true);
  assert.deepEqual(p,{...old,dryWins:0,choice:{id,rerolled:true,options:p.choice!.options}});
  const all=[...old.choice!.options,...p.choice!.options];
  assert.equal(new Set(all.map(rewardIdOf)).size,6);
  assert.deepEqual(p.choice!.options.map(o=>o.kind),['daily','charges','charges']);
  const loaded=reload(p);
  assert.equal(rerollChoice(loaded,id,noDraw),false);
  assert.equal(claimChoice(loaded,id,rewardIdOf(old.choice!.options[0]!),now),false);
  assert.deepEqual(loaded,p);
  const next=rewardIdOf(loaded.choice!.options[1]!);
  assert.ok(claimChoice(loaded,id,next,now));
  assert.equal(rerollChoice(loaded,id,noDraw),false);
  assert.deepEqual(reload(loaded),loaded);
});
test('the first victory and reroll guarantee a daily buff without repeating previous cards',()=>{
  const p=result(true,true);
  p.choice!.options=[{buffId:'prod',kind:'daily'},{cardId:'feint',kind:'charges',charges:2},{cardId:'barrage',kind:'charges',charges:3}];
  assert.ok(rerollChoice(p,id,()=>.999));
  assert.equal(p.choice!.options[0]!.kind,'daily');
  assert.notEqual(rewardIdOf(p.choice!.options[0]!),'prod');
  assert.equal(p.choice!.options[1]!.kind,'charges');
  assert.equal(p.choice!.options[2]!.kind,'charges');
  validateProfile(p);
});
test('daily buff chance is probabilistic on normal wins and guaranteed on reroll',()=>{
  for(const [roll,normal,extra] of [[.34,'daily','daily'],[.35,'charges','daily'],[.99,'charges','daily']] as const){
    const p=result(true);
    assert.equal(generateRewards(false,0,()=>roll)[0]!.kind,normal);
    assert.ok(rerollChoice(p,id,()=>roll));
    assert.equal(p.choice!.options[0]!.kind,extra);
    validateProfile(p);
  }
});
test('an assist consumes one matching defeat, grants exactly one missing charge and leaves the loadout untouched',()=>{
  const p=result(false),before=structuredClone(p);
  assert.equal(rerollChoice(p,id,noDraw),false);
  assert.equal(grantAssistCard(p,'stale',now,noDraw),null);
  assert.equal(grantAssistCard(p,id,now,()=>NaN),null);
  assert.deepEqual(p,before);
  const card=grantAssistCard(p,id,now,()=>.5);
  assert.ok(card);assert.equal(before.strategies[card].charges,0);
  before.strategies[card].charges++;before.latestResult=null;
  assert.equal(grantAssistCard(p,id,now,noDraw),null);
  assert.deepEqual(reload(p),before);
});
test('a full loadout keeps every slot and prioritises equipped charges, including a pass expiring now',()=>{
  const p=result(false);
  p.manualLoadout=true;p.strategyLoadout=SELECTABLE_ACTIVE_IDS.slice(0,MAX_STRATEGIES);
  for(const key of p.strategyLoadout)p.strategies[key]={charges:2,expiresAtMs:now+1,passKind:'day'};
  const timed=structuredClone(p);
  const expired=p.strategyLoadout[1]!;
  p.strategies[expired].expiresAtMs=now;
  assert.equal(grantAssistCard(p,id,now,()=>.99),expired);
  assert.equal(p.strategies[expired].charges,3);
  const card=grantAssistCard(timed,id,now,()=>0);
  assert.ok(card&&timed.strategyLoadout.includes(card));
  assert.deepEqual(timed.strategies[card],{charges:3,expiresAtMs:now+1,passKind:'day'});
  assert.deepEqual(timed.strategyLoadout,p.strategyLoadout);
  validateProfile(p);validateProfile(timed);
});
test('optional ad state rejects corrupt counters, future clocks, invalid flags and lost guarantees',()=>{
  const p=result(true);
  for(const adBreak of [null,[],{}, {games:1}, {games:4,lastAtMs:0}, {games:-1,lastAtMs:0},
    {games:1.5,lastAtMs:0},{games:0,lastAtMs:-1},{games:3,lastAtMs:now+1},{games:1,lastAtMs:0,extra:true}])
    assert.throws(()=>validateProfile({...p,adBreak}),/插屏记录/);
  for(const rerolled of [false,1,'true',null])
    assert.throws(()=>validateProfile({...p,dryWins:0,choice:{...p.choice,rerolled}}),/换批记录/);
  assert.ok(rerollChoice(p,id,()=>.99));
  assert.throws(()=>validateProfile({...p,dryWins:1}),/换批记录/);
  for(const adBreak of [{games:3,lastAtMs:0},{games:0,lastAtMs:now}]){
    p.adBreak=adBreak;
    assert.deepEqual(reload(p),p);
  }
});
