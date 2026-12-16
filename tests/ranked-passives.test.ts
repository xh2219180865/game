import {newBattleReview} from '../src/core/battle-review.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createBattle,applyBattleAction,advanceBattle,factionOf} from '../src/core/battle.ts';
import {CURRENT_RULES,emptyPassives,passiveGain,weeklyPassives,volleyDamage} from '../src/core/config.ts';
import {defendedDamage,defenseMultiplier} from '../src/core/city-abilities.ts';
import {fraction} from '../src/core/fraction.ts';
import {consumeOrder,orderReady,rewardCapture,tacticCooldown} from '../src/core/tactics.ts';
import {ALL_PASSIVE_IDS,claimChoice,freshProfile,observeTime,passiveLevel,refreshChoice,settleMatch,syncUnlocks} from '../src/core/progress.ts';
import {weeklyMerit} from '../src/core/weekly-honors.ts';
import {validateProfile,validateBattle} from '../src/app/validation.ts';
import {SaveStore} from '../src/app/storage.ts';
import {GameSession} from '../src/app/session.ts';
import {MockAdService,type AdService} from '../src/platform/ads.ts';
import {GameView} from '../src/render/game.ts';
import {dispatchPreview} from '../src/render/battle-presentation.ts';
import {combatCaption} from '../src/render/combat-feedback.ts';
import {StrategyFeedback} from '../src/render/strategy-feedback.ts';
import {weeklyHonorsBody} from '../src/render/weekly-honors-view.ts';
import {canvasRecorder} from './canvas-recorder.ts';

const MONDAY=Date.parse('2026-12-14T00:00:00+08:00'),NOW=MONDAY-1;
function battle(n:number){
  return createBattle('A01',{id:'ranked',...CURRENT_RULES,firstDragCompleted:true,
    passives:{...emptyPassives(),stratagem:n,bulwark:n,spoils:n}});
}
for(const [n,cd,basis,volley] of [[1,23040,9600,32],[2,22720,9467,33],[3,22560,9400,33],[5,22400,9333,34]] as const){
  test(`ranked passives at ${n} layers use diminishing gains and integer combat values`,()=>{
    const b=battle(n),p=factionOf(b,'P')!,enemy=factionOf(b,'E1')!,home=b.camps.find(c=>c.owner==='P')!;
    for(const id of ['stratagem','bulwark','spoils'] as const){
      assert.deepEqual(passiveGain(id,n,b),fraction((id==='spoils'?16:8)*n,100*(n+1)));
      assert.throws(()=>passiveGain(id,-1,b),RangeError);
    }
    assert.equal(tacticCooldown(b,'march'),cd);
    assert.ok(applyBattleAction(b,{kind:'dispatch',faction:'P',sequence:1,sourceId:home.id,targetId:'A01-N4',march:true}).ok);
    consumeOrder(b,enemy,'march');
    assert.equal(p.orders!.readyAt.march,cd);assert.equal(enemy.orders!.readyAt.march,24000);
    assert.equal(defenseMultiplier(b,home,false),basis);
    assert.equal(defendedDamage(b,home,1),0);assert.equal(home.defenseCredit,basis);
    assert.equal(volleyDamage(100,p),volley);assert.equal(volleyDamage(100,enemy),30);
    assert.equal(rewardCapture(b,p,true),n>=3?7000:n===2?5500:n===1?5000:4000);
    validateBattle(b);
  });
}
test('capture refunds use the equipped order to break ties, skip ready cards and distinguish neutral cities',()=>{
  for(const owner of [null,'E1'] as const){
    const b=battle(3),p=factionOf(b,'P')!,source=b.camps.find(c=>c.owner==='P')!,target=b.camps.find(c=>c.id==='A01-N4')!;
    source.garrison=50;target.garrison=0;target.owner=owner;target.feintUntil=10000;
    assert.ok(applyBattleAction(b,{kind:'dispatch',sourceId:source.id,targetId:target.id,faction:'P',sequence:1}).ok);
    const at=b.armies[0]!.arrivalAtMs,ready=p.orders!.readyAt;
    Object.assign(ready,{supply:at+2000,march:at+6500,feint:at+6500,barrage:at+9000});
    const capture=advanceBattle(b,at).find(e=>e.type==='capture')!;
    assert.equal(ready.supply,at);assert.equal(ready.march,owner?at:at+1500);
    assert.equal(ready.feint,at+1500);assert.equal(ready.barrage,at+4000);
    assert.equal(orderReady(b,p,'march'),!!owner);
    assert.deepEqual(capture.orderRefunds,{supply:2000,march:owner?6500:5000,feint:5000,barrage:5000});
    assert.equal(capture.cooldownRefundMs,owner?6500:5000);
    assert.equal(combatCaption(capture,b,[capture]),owner?'破城 · 4 张最多减 6.5 秒':'破城 · 4 张最多减 5 秒');
    const fx=new StrategyFeedback(),d=canvasRecorder();
    fx.observe(b);fx.consume(b,capture,true);fx.draw(d.ctx,b,8,100,1,390,730,true,100);
    p.orders!.equipped.forEach((id,i)=>fx.drawSlot(d.ctx,id,b.gameMs,8+i*62,730,62,54,true));
    assert.deepEqual(d.texts.filter(item=>item.text.endsWith('s')).map(item=>item.text).sort(),['-2s','-5s','-5s',owner?'-6.5s':'-5s']);
    assert.equal(d.depth(),0);
    assert.equal(rewardCapture(b,p,true),4000);assert.equal(rewardCapture(b,p,true),0);
  }
});
test('loss of a player city triggers backlash only at the milestone and never erases the last survivor',()=>{
  for(const [level,sent,remaining] of [[2,10,10],[3,10,8],[5,1,1]] as const){
    const b=battle(level),source=b.camps.find(c=>c.owner==='E1')!,target=b.camps.find(c=>c.id==='A01-N4')!;
    target.owner='P';target.garrison=0;target.feintUntil=10000;source.garrison=sent*2;
    assert.ok(applyBattleAction(b,{kind:'dispatch',sourceId:source.id,targetId:target.id,faction:'E1',sequence:1}).ok);
    advanceBattle(b,b.armies[0]!.arrivalAtMs);
    assert.equal(target.owner,'E1');assert.equal(target.garrison,remaining);assert.equal(target.defenseCredit,0);
  }
});
test('archer preview matches the simulated volley before garrison protection',()=>{
  const b=battle(3),source=b.camps.find(c=>c.id==='A01-N2')!,target=b.camps.find(c=>c.id==='A01-N5')!;
  source.owner='P';source.garrison=50;target.garrison=30;
  const preview=dispatchPreview(b,source,target,false);
  assert.equal(preview.volleyDamage,8);
  assert.ok(applyBattleAction(b,{kind:'dispatch',sourceId:source.id,targetId:target.id,faction:'P',sequence:1}).ok);
  const volley=advanceBattle(b,b.armies[0]!.volleyCheckAtMs!).find(e=>e.type==='volley');
  assert.equal(volley?.amount,preview.volleyDamage);
});
function rewarded(points:number,tie=false,roll=0){
  const p=freshProfile(NOW,'weekly');p.rankPoints=p.highestRankPoints=points-(tie?20:30);
  p.firstDragCompleted=true;p.tutorialFirstWins=['L01'];p.tutorialLessons=['L01'];syncUnlocks(p);
  const b=battle(0);b.status='finished';b.hasPlayerDispatch=true;
  b.result={reason:'deadline',atMs:240000,playerRank:1,independentWinner:tie?null:'P',ranks:{P:1},stats:[{faction:'P',rank:1,camps:4,troops:60}]};
  p.activeMatch={battle:b,modeId:'arena-four',review:newBattleReview(b),rankedCommitment:true,realStartedAt:NOW,startWeekId:p.weekId};
  settleMatch(p,b.id,NOW,'natural',()=>roll);
  return p;
}
for(const [points,count] of [[89,3],[90,4],[179,4],[180,5],[329,5],[330,6]] as const){
  test(`merit ${points} gives a pool of ${count} on the promotion result`,()=>{
    for(const tie of [false,true]){
      const p=rewarded(points,tie,.999),c=p.choice!,size=tie?2:3;
      assert.deepEqual(p.unlockedPassives,ALL_PASSIVE_IDS.slice(0,count));
      assert.deepEqual(c.candidateIds,ALL_PASSIVE_IDS.slice(0,count).reverse().slice(0,size));
      assert.equal(new Set(c.candidateIds).size,size);validateProfile(p);
      const before=[...c.candidateIds];
      assert.equal(refreshChoice(p,c.choiceId,()=>.999),count>size);
      if(count>size)assert.ok(c.candidateIds.some(id=>!before.includes(id)));
      assert.equal(new Set(c.candidateIds).size,size);assert.equal(c.candidateIds.length,size);
      assert.deepEqual(p.latestResult!.fixedChoices,c.candidateIds);
      assert.equal(refreshChoice(p,c.choiceId,()=>0),false);validateProfile(p);
    }
  });
}
test('claiming each new card persists its own weekly layer without changing the original three or free reroll status',async()=>{
  for(const id of ['stratagem','bulwark','spoils'] as const){
    const {s,make}=await session();
    assert.ok(await s.rerollChoice());
    await s.claim(id);
    const restored=make();await restored.load();assert.equal(restored.error,'');
    const p=restored.profile!;
    assert.equal(p.choice!.selected,id);assert.equal(p.choice!.refreshed,true);
    assert.deepEqual(p.passiveLevels,emptyPassives());assert.deepEqual(p.extraPassiveLevels,{[id]:1});
    assert.deepEqual(weeklyPassives(p),{...emptyPassives(),[id]:1});
    assert.equal(await restored.rerollChoice(),false);
  }
});
test('Beijing Monday settles six passives once, caps total merit and retains the active snapshot',()=>{
  const p=rewarded(330);p.passiveLevels={farming:1,logistics:1,fortification:1};
  p.extraPassiveLevels={stratagem:1,bulwark:2,spoils:3};
  const b=battle(0),levels=weeklyPassives(p);factionOf(b,'P')!.passives=levels;
  p.activeMatch={battle:b,modeId:'arena-four',review:newBattleReview(b),rankedCommitment:true,realStartedAt:NOW,startWeekId:p.weekId};
  assert.equal(observeTime(p,NOW),'same');assert.equal(observeTime(p,MONDAY),'changed');
  assert.equal(p.weeklyHonors!.appliedMerit,32);assert.equal(p.rankPoints,362);
  assert.deepEqual(p.weeklyHonors!.passiveLevels,levels);assert.match(weeklyHonorsBody(p.weeklyHonors!),/奇谋 1／金汤 2／养战 3 · 共 9 层/);
  assert.deepEqual(weeklyPassives(p),emptyPassives());assert.deepEqual(p.extraPassiveLevels,{stratagem:0,bulwark:0,spoils:0});
  assert.deepEqual(p.unlockedPassives,ALL_PASSIVE_IDS);assert.equal(factionOf(b,'P')!.passives.spoils,3);
  assert.equal(observeTime(p,MONDAY),'same');assert.equal(p.rankPoints,362);validateProfile(p);
  assert.equal(weeklyMerit(20,levels),120);assert.equal(weeklyMerit(0,{...emptyPassives(),spoils:Number.MAX_SAFE_INTEGER}),120);
  assert.throws(()=>weeklyMerit(0,{...emptyPassives(),stratagem:-1}));
});
test('invalid rolls, illegal ranked unlocks and corrupt snapshots fail closed',()=>{
  const p=rewarded(330),c=p.choice!,before=structuredClone(p);
  assert.throws(()=>refreshChoice(p,c.choiceId,()=>1),RangeError);assert.deepEqual(p,before);
  assert.throws(()=>validateProfile({...p,choice:{...c,refreshed:2}}));
  assert.throws(()=>validateProfile({...p,extraPassiveLevels:{bulwark:.5}}));
  assert.throws(()=>validateProfile({...p,unlockedPassives:['farming']}));
  const b=battle(1);factionOf(b,'P')!.passives.spoils=-1;assert.throws(()=>validateBattle(b));
  assert.equal(claimChoice(p,c.choiceId,'spoils',NOW),false);
});

async function session(ads?:AdService){
  const data=new Map<string,string>();let time=NOW,fail=false;
  const storage={async read(k:string){return data.get(k)??null;},async write(k:string,v:string){if(fail)throw Error('full');data.set(k,v);},async remove(){throw Error('unexpected deletion');}};
  await new SaveStore(storage).save(rewarded(330),NOW);
  const make=()=>new GameSession({storage,now:()=>time,random:()=>.999,notify:()=>{},events:()=>{},ads,rewardsEnabled:!!ads});
  const s=make();await s.load();assert.equal(s.error,'');s.page='result';
  return {s,make,fail:()=>{fail=true;},monday:()=>{time=MONDAY;}};
}
test('free reroll commits one new set, persists after reload, and a new card reaches the next battle',async()=>{
  const {s,make}=await session();const old=s.profile!.choice!;
  assert.deepEqual(await Promise.all([s.rerollChoice(),s.rerollChoice()]),[true,false]);
  const current=s.profile!.choice!;
  assert.deepEqual(current.candidateIds,['spoils','bulwark','stratagem']);
  assert.deepEqual(current.unlockSnapshot,old.unlockSnapshot);
  const restored=make();await restored.load();assert.equal(restored.error,'');
  assert.deepEqual(restored.profile!.choice,current);assert.equal(await restored.rerollChoice(),false);
  await restored.claim('farming');assert.equal(restored.profile!.choice!.state,'pending');
  await restored.claim('stratagem');await restored.claim('stratagem');
  assert.equal(passiveLevel(restored.profile!,'stratagem'),1);
  assert.ok(await restored.startFormal());assert.equal(tacticCooldown(restored.match!.battle,'march'),23040);
  await restored.pause();await restored.load();assert.equal(restored.page,'pause');
  assert.equal(factionOf(restored.match!.battle,'P')!.passives.stratagem,1);
});
test('cancelled or unavailable ads cannot spend a refresh, and a late completion cannot cross Monday',async()=>{
  for(const outcome of ['cancelled','unavailable'] as const){
    const {s}=await session(new MockAdService(outcome)),before=structuredClone(s.profile);
    assert.equal(await s.rerollChoice(),false);assert.equal(await s.watchReward('choice-reroll'),false);
    assert.deepEqual(s.profile,before);
  }
  let complete!:(value:'completed')=>void;
  const h=await session({mode:'mock',watch:()=>new Promise(resolve=>{complete=resolve;})});
  const watch=h.s.watchReward('choice-reroll');
  assert.equal(await h.s.watchReward('choice-reroll'),false);h.monday();complete('completed');
  assert.equal(await watch,false);assert.equal(h.s.profile!.choice!.state,'expired');
  assert.equal(h.s.profile!.choice!.refreshed,undefined);
});
test('reroll write failure preserves the old candidates and the chance to retry',async()=>{
  const {s,fail,make}=await session(),before=structuredClone(s.profile!.choice);
  fail();assert.equal(await s.rerollChoice(),false);assert.equal(s.page,'recovery');
  assert.deepEqual(s.profile!.choice,before);
  const restored=make();await restored.load();assert.deepEqual(restored.profile!.choice,before);
});
test('390×844 mock confirmation refreshes only the candidates, then disables the button',async()=>{
  const {s}=await session(new MockAdService()),before=weeklyPassives(s.profile!),merit=s.profile!.rankPoints;
  const d=canvasRecorder(),v=new GameView(d.ctx,s);v.viewport={width:390,height:844,top:47,bottom:34};
  const press=(id:string)=>{const r=v.regions.find(r=>r.id===id);assert.ok(r,id);r.run();};
  v.draw(1);press('refresh-choice');v.draw(2);assert.match(v.modal!.body,/演示.*换一批/);
  press('modal-cancel');v.draw(3);assert.equal(s.profile!.choice!.refreshed,undefined);
  press('refresh-choice');v.draw(4);press('modal-confirm');
  for(let i=0;i<100&&(s.busy||s.rewardBusy);i++)await new Promise(r=>setImmediate(r));
  v.draw(5);assert.equal(s.profile!.choice!.refreshed,true);
  assert.deepEqual(weeklyPassives(s.profile!),before);assert.equal(s.profile!.rankPoints,merit);
  assert.ok(!v.regions.some(r=>r.id==='refresh-choice'||r.id==='claim'));
  press('choice-'+s.profile!.choice!.candidateIds[0]);v.draw(6);
  assert.ok(v.regions.some(r=>r.id==='claim'));
  assert.equal(await s.watchReward('choice-reroll'),false);assert.equal(d.depth(),0);
});
test('390×844 pause scrolls to the sixth passive and keeps the resume button fixed',async()=>{
  const {s}=await session();await s.abandonChoice();
  s.profile!.extraPassiveLevels={stratagem:1,bulwark:2,spoils:3};
  assert.ok(await s.startFormal());await s.pause();
  const d=canvasRecorder(),v=new GameView(d.ctx,s);v.viewport={width:390,height:844,top:47,bottom:34};
  v.draw(1);v.regions.find(r=>r.id==='pause-details')!.run();v.draw(2);
  const y=v.regions.find(r=>r.id==='resume')!.y;
  d.texts.length=0;v.wheel(1000);v.draw(3);
  assert.equal(v.regions.find(r=>r.id==='resume')!.y,y);
  const text=d.texts.filter(t=>t.visible).map(t=>t.text).join('');
  assert.match(text,/奇谋 1 层 · 冷却缩减 \+4.00%/);assert.match(text,/金汤 2 层 · 守城减伤 \+5.33%/);
  assert.match(text,/养战 3 层 · 齐射伤害 \+12.00%/);
  assert.ok(d.texts.find(t=>t.text.includes('在途行军'))!.y<y);
  assert.equal(d.depth(),0);
});
