import {newBattleReview} from '../src/core/battle-review.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import {GameSession} from '../src/app/session.ts';
import {SaveStore,decodeEnvelope,envelopeFor} from '../src/app/storage.ts';
import {validateProfile} from '../src/app/validation.ts';
import {createBattle} from '../src/core/battle.ts';
import {CURRENT_RULES,FORTIFICATION_MAX_LAYERS,campCapacity,emptyPassives,passiveGain} from '../src/core/config.ts';
import {fraction} from '../src/core/fraction.ts';
import {canRefreshChoice,claimChoice,freshProfile,nextWeekAt,observeTime,refreshChoice,settleMatch,syncUnlocks,type Profile} from '../src/core/progress.ts';
import {STARTER_WINS,acknowledgeHonors} from '../src/core/weekly-honors.ts';

const now=Date.parse('2026-12-13T23:59:59+08:00');
const last=()=>.999;
function profile(level:number,points=0){
  const p=freshProfile(now,'cap');
  p.firstDragCompleted=true;p.tutorialFirstWins=['L01'];p.tutorialLessons=['L01'];
  p.rankPoints=p.highestRankPoints=points;p.passiveLevels.fortification=level;syncUnlocks(p);
  return p;
}
function reward(p:Profile,{tied=false,roll=last}={}){
  const battle=createBattle('A01',{id:'win'+p.nextMatchSequence++,passives:p.passiveLevels,...CURRENT_RULES});
  battle.status='finished';battle.hasPlayerDispatch=true;
  battle.result={reason:'deadline',atMs:240000,playerRank:1,independentWinner:tied?null:'P',ranks:{P:1},stats:[{faction:'P',rank:1,camps:4,troops:60}]};
  p.activeMatch={battle,modeId:'arena-four',review:newBattleReview(battle),rankedCommitment:true,realStartedAt:p.maxObservedTime,startWeekId:p.weekId};
  settleMatch(p,battle.id,p.maxObservedTime,'natural',roll);
  validateProfile(p);
  return p;
}

test('each fortification layer buys a slot while the original percentages stay exact',()=>{
  const gains=[...[0,10,14,18,22,24,26,28,30].map(p=>fraction(p,100)),fraction(47,150),fraction(8,25),fraction(81,250),fraction(23,70),fraction(1,3),fraction(319,950)];
  const capacities=(fortification:number)=>([1,2,3] as const).map(tier=>campCapacity({tier},{...CURRENT_RULES,passives:{...emptyPassives(),fortification}}));
  assert.equal(FORTIFICATION_MAX_LAYERS,14);
  for(const [n,gain] of gains.entries()){
    assert.deepEqual(passiveGain('fortification',n,CURRENT_RULES),gain);
    if(n>0)assert.ok(capacities(n).some((v,i)=>v>capacities(n-1)[i]!));
  }
  assert.deepEqual([11,12,13,14].map(capacities),[[66,119,185],[66,119,186],[66,120,186],[66,120,187]]);
  for(const n of [15,25,Number.MAX_SAFE_INTEGER]){
    assert.deepEqual(capacities(n),capacities(14));
    assert.deepEqual(passiveGain('fortification',n,CURRENT_RULES),gains[14]);
  }
  assert.deepEqual(passiveGain('fortification',25,{}),passiveGain('fortification',25,CURRENT_RULES));
  for(const n of [-1,14.5,Number.MAX_SAFE_INTEGER+1])assert.throws(()=>passiveGain('fortification',n,CURRENT_RULES),RangeError);
});

test('the last layer remains claimable once, then both pure and mixed draws omit it',()=>{
  const p=reward(profile(13)),id=p.choice!.choiceId;p.cosmetics!.lifetimePassives!.fortification=13;
  assert.ok(claimChoice(p,id,'fortification',now));
  assert.equal(p.passiveLevels.fortification,14);
  assert.equal(p.cosmetics!.lifetimePassives!.fortification,14);
  assert.equal(claimChoice(p,id,'fortification',now),false);
  for(const [state,size] of [[reward(p),2],[reward(profile(25),{tied:true}),2],[reward(profile(14)),2]] as const){
    const c=state.choice!;
    assert.ok(state.unlockedCardIds.includes('fortification'));
    assert.ok(!c.unlockSnapshot.includes('fortification'));
    assert.ok(!c.candidateIds.includes('fortification'));
    assert.deepEqual(state.latestResult!.fixedChoices,c.candidateIds);
    assert.equal(c.candidateIds.length,size);
    assert.equal(canRefreshChoice(c,state.passiveLevels),false);
  }
});

test('new rerolls keep their size and expose another eligible card after the cap',()=>{
  for(const tied of [false,true]){
    const p=reward(profile(14,330),{tied}),c=p.choice!,first=[...c.candidateIds];
    assert.ok(refreshChoice(p,c.choiceId,last));
    assert.equal(new Set(c.candidateIds).size,tied?2:3);
    assert.ok(c.candidateIds.some(id=>!first.includes(id)));
    assert.ok(!c.candidateIds.includes('fortification'));
    assert.equal(refreshChoice(p,c.choiceId,last),false);
    validateProfile(p);
  }
});

test('older pending offers and excess layers survive loading, with another claim still possible',()=>{
  const old=reward(profile(13));old.passiveLevels.fortification=25;
  const p=decodeEnvelope(JSON.stringify(envelopeFor(old,1,now))).data,c=p.choice!;
  assert.deepEqual(c,old.choice);
  const before=structuredClone(p);
  assert.equal(claimChoice(p,c.choiceId,'fortification',now),false);
  assert.deepEqual(p,before);
  assert.ok(claimChoice(p,c.choiceId,'farming',now));
  assert.equal(p.passiveLevels.fortification,25);
  assert.equal(p.passiveLevels.farming,1);
  validateProfile(p);
});

test('a delayed starter can fill layer 14 and a reroll can replace that now-capped offer',()=>{
  const p=profile(0);p.qualifiedArenaWins=STARTER_WINS;
  const monday=nextWeekAt(p.weekId),week=p.weekId;
  observeTime(p,monday);
  p.passiveLevels.fortification=13;
  const c=reward(p,{tied:true}).choice!,original=structuredClone(c);
  assert.ok(c.candidateIds.includes('fortification'));
  assert.ok(acknowledgeHonors(p,week,last));
  assert.equal(p.passiveLevels.fortification,14);
  assert.deepEqual(c,original);
  assert.ok(refreshChoice(p,c.choiceId,last));
  assert.deepEqual(c.candidateIds,['logistics','farming']);
  assert.deepEqual(p.latestResult!.fixedChoices,c.candidateIds);
  validateProfile(p);
});

test('a capped week skips fortification for delayed starters and the next week restores it',()=>{
  const p=profile(14);p.qualifiedArenaWins=STARTER_WINS;
  const week=p.weekId;observeTime(p,nextWeekAt(week));
  p.passiveLevels.fortification=14;
  assert.ok(acknowledgeHonors(p,week,last));
  assert.equal(p.weeklyHonors!.starterBonus,'logistics');
  assert.equal(p.passiveLevels.fortification,14);
  const next=p.weekId;p.qualifiedArenaWins=STARTER_WINS;observeTime(p,nextWeekAt(next));
  assert.equal(p.passiveLevels.fortification,0);
  assert.ok(acknowledgeHonors(p,next,last));
  assert.equal(p.weeklyHonors!.starterBonus,'fortification');
  assert.equal(p.passiveLevels.fortification,1);
  assert.ok(reward(p).choice!.candidateIds.includes('fortification'));
  validateProfile(p);
});

test('an old draw with no eligible alternative cannot start a free or rewarded refresh and can be abandoned',async()=>{
  const p=reward(profile(13),{tied:true,roll:()=>0});
  assert.ok(canRefreshChoice(p.choice,p.passiveLevels));
  p.passiveLevels.fortification=14;
  assert.equal(canRefreshChoice(p.choice,p.passiveLevels),false);
  for(const rewardsEnabled of [false,true]){
    const data=new Map<string,string>();
    const storage={async read(k:string){return data.get(k)??null;},async write(k:string,v:string){data.set(k,v);},async remove(){throw Error('unexpected removal');}};
    await new SaveStore(storage).save(p,now);
    let views=0;
    const s=new GameSession({storage,now:()=>now,random:last,events:()=>{},notify:()=>{},rewardsEnabled,
      ads:{mode:'mock',async watch(){views++;return 'completed';}}});
    await s.load();
    assert.equal(s.error,'');
    assert.equal(rewardsEnabled?await s.watchReward('choice-reroll'):await s.rerollChoice(),false);
    assert.equal(views,0);
    assert.deepEqual(s.profile!.choice,p.choice);
    await s.abandonChoice();await s.load();
    assert.equal(s.profile!.choice!.state,'abandoned');
    assert.equal(s.profile!.passiveLevels.fortification,14);
  }
});
