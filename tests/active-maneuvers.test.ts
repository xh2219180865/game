import {fairCode} from './fair-code.ts';
import {newBattleReview} from '../src/core/battle-review.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { GameSession } from '../src/app/session.ts';
import { validateBattle,validateProfile } from '../src/app/validation.ts';
import { advanceBattle,applyBattleAction,createBattle,factionOf } from '../src/core/battle.ts';
import { advanceSimulation } from '../src/core/ai.ts';
import { encodeCampaign } from '../src/core/campaign.ts';
import { roadId } from '../src/core/maneuvers.ts';
import { battleMap } from '../src/core/maps.ts';
import { freshProfile,nextWeekAt,observeTime,rankName,settleMatch,syncUnlocks,type Profile } from '../src/core/progress.ts';
import { ALL_ACTIVE_IDS,SELECTABLE_ACTIVE_IDS } from '../src/core/tactics.ts';
import type {ActiveCardId} from '../src/core/types.ts';
import { GameView } from '../src/render/game.ts';
import { canvasRecorder } from './canvas-recorder.ts';

const now=Date.parse('2026-12-12T08:00:00+08:00');
function ready(p=freshProfile(now,'new')){
  p.firstDragCompleted=true;p.tutorialFirstWins=['L01'];p.tutorialLessons=['L01'];syncUnlocks(p);
  return p;
}
function sessionHarness(){
  const slots=new Map<string,string>();let fail=false;
  const make=()=>new GameSession({storage:{
    async read(k){return slots.get(k)??null;},
    async write(k,v){if(fail)throw Error('disk full');slots.set(k,v);},
    async remove(){throw Error('unexpected reset');},
  },now:()=>now,random:()=>.2,notify(){},events(){}});
  return {make,slots,fail:()=>{fail=true;}};
}
function finish(p:Profile,rank:1|2|4,dispatched=true){
  const b=createBattle('A01',{id:'match-'+p.nextMatchSequence++,ruleRevision:'1.8',tuningVersion:1,strategyLoadout:[...ALL_ACTIVE_IDS]});
  b.hasPlayerDispatch=dispatched;b.status='finished';b.gameMs=b.deadlineMs!;
  b.result={atMs:b.gameMs,reason:'deadline',playerRank:rank,independentWinner:rank===1?'P':'E1',
    ranks:{P:rank,E1:rank===1?2:1},stats:[{faction:'P',rank,camps:rank===1?4:1,troops:60},{faction:'E1',rank:rank===1?2:1,camps:3,troops:40}]};
  p.activeMatch={battle:b,modeId:'arena-four',review:newBattleReview(b),rankedCommitment:true,startWeekId:p.weekId,realStartedAt:now};
  return settleMatch(p,b.id,now,'natural',()=>.1);
}

test('career merit and formal participation are independent, inclusive and permanent',()=>{
  assert.equal(rankName(60),'Lv.2 伍长');assert.equal(rankName(120),'Lv.4 都尉');
  for(const [high,completed,wins,expected] of [
    [59,2,0,[]],[60,0,0,['ambush']],[119,2,0,['ambush']],[120,0,0,['ambush','recall']],
    [0,1,1,['ambush']],[0,3,0,['recall']],[0,3,1,['ambush','recall']],
  ] as const){
    const p=ready();p.highestRankPoints=high;p.formalCompleted=completed;p.qualifiedArenaWins=wins;
    syncUnlocks(p);assert.deepEqual(p.unlockedActiveManeuvers,[...ALL_ACTIVE_IDS,...expected]);
    assert.equal(syncUnlocks(p),false);
    observeTime(p,nextWeekAt(p.weekId));
    assert.deepEqual(p.unlockedActiveManeuvers,[...ALL_ACTIVE_IDS,...expected]);
  }
  const p=ready();p.weeklyRecord={archivedWeeks:1,lastWeekId:'2026-11-30',lastWeekWins:1,totalWins:1,bestWins:1};
  assert.ok(syncUnlocks(p));assert.deepEqual(p.unlockedActiveManeuvers,[...ALL_ACTIVE_IDS,'ambush']);
  p.rankPoints=p.highestRankPoints=119;p.passiveLevels.farming=1;
  observeTime(p,nextWeekAt(p.weekId));assert.ok(p.unlockedActiveManeuvers.includes('recall'));
});

test('only newly earned strategies appear on a result, including two earned at once',()=>{
  const p=ready();
  assert.equal(finish(p,1,false).newManeuvers,undefined);assert.equal(p.formalCompleted,0);
  assert.equal(finish(p,4).newManeuvers,undefined);
  assert.equal(finish(p,4).newManeuvers,undefined);
  const r=finish(p,1);
  assert.equal(p.rankPoints,40);assert.deepEqual(r.newManeuvers,['ambush','recall']);
  assert.equal(settleMatch(p,r.matchId,now,'natural',()=>0),r);
  assert.deepEqual(p.unlockedActiveManeuvers,SELECTABLE_ACTIVE_IDS);
  validateProfile(p);
  for(const ids of [['ambush','ambush'],['mobilize'],['bogus']]){
    assert.throws(()=>validateProfile({...p,latestResult:{...r,newManeuvers:ids}}),/策略解锁/);
  }
  p.choice!.state='abandoned';r.resultAcknowledged=true;
  assert.equal(finish(p,4).newManeuvers,undefined);
  const q=ready();q.rankPoints=q.highestRankPoints=45;
  assert.deepEqual(finish(q,2).newManeuvers,['ambush']);
  q.rankPoints=q.highestRankPoints=105;
  assert.deepEqual(finish(q,2).newManeuvers,['recall']);
  const first=ready();assert.deepEqual(finish(first,1).newManeuvers,['ambush']);
  const third=ready();third.formalCompleted=2;
  assert.deepEqual(finish(third,4).newManeuvers,['recall']);
});

test('first victory persists its report and lets the player equip only the seventh strategy',async()=>{
  const h=sessionHarness(),s=h.make();await s.load();
  finish(ready(s.profile!),1);await s.setting('sound');
  const resumed=h.make();await resumed.load();assert.equal(resumed.page,'result');
  assert.deepEqual(resumed.profile!.latestResult!.newManeuvers,['ambush']);
  assert.deepEqual(resumed.profile!.unlockedActiveManeuvers,[...ALL_ACTIVE_IDS,'ambush']);
  await resumed.abandonChoice();
  const deck=[...ALL_ACTIVE_IDS];deck[0]='ambush';
  assert.ok(await resumed.selectStrategies(deck));
  assert.equal(await resumed.selectStrategies(['recall',...deck.slice(1)]),false);
  const again=h.make();await again.load();assert.equal(again.page,'home');
  assert.deepEqual(again.strategyLoadout,deck);
  assert.ok(await again.startFormal());
  assert.deepEqual(factionOf(again.match!.battle,'P')!.orders!.equipped,deck);
});

test('a locked deck cannot be saved and a stale slot cannot block either challenge entry',async()=>{
  for(const invitation of [true,false]){
    const h=sessionHarness(),s=h.make();await s.load();const p=ready(s.profile!),before=[...h.slots];
    const deck:ActiveCardId[]=['recall','supply','march','feint','barrage','rampart'];
    assert.equal(await s.selectStrategies(deck),false);assert.deepEqual([...h.slots],before);
    assert.equal(s.error,'');assert.deepEqual(s.strategyLoadout,ALL_ACTIVE_IDS);
    p.strategyLoadout=[...deck];
    const expected=ALL_ACTIVE_IDS;
    const code=invitation?s.preparationCode()!:encodeCampaign({engagementVersion:1,tuningVersion:1,topology:{version:1,template:'pass',seed:32},
      aiVersion:1,durationMs:240000,difficulty:'normal',passives:p.passiveLevels});
    if(invitation){assert.ok(s.receiveChallenge(code));assert.ok(await s.acceptChallenge(code));}
    else {assert.ok(s.importCampaign(code));assert.deepEqual(factionOf(s.formalPreview,'P')!.orders!.equipped,expected);assert.ok(await s.startFormal());}
    assert.equal(s.match!.challengeCode,fairCode(code));assert.deepEqual(factionOf(s.match!.battle,'P')!.orders!.equipped,expected);
    assert.deepEqual(s.profile!.unlockedActiveManeuvers,ALL_ACTIVE_IDS);
    assert.equal(await s.action({kind:'card',cardId:'ambush',targetId:roadId(...battleMap(s.match!.battle).roads[0]!)}),false);
  }
});

test('successful player orders survive pause and reload and are credited exactly once at settlement',async()=>{
  const h=sessionHarness(),s=h.make();await s.load();const p=ready(s.profile!);
  p.rankPoints=p.highestRankPoints=120;syncUnlocks(p);p.maneuverMastery.march.uses=8;
  assert.ok(await s.selectStrategies(['march','ambush','recall','feint','rampart','supply']));
  assert.ok(await s.startFormal());
  const b=s.match!.battle,home=b.camps.find(c=>c.owner==='P')!,enemy=b.camps.find(c=>c.owner==='E1')!;
  const road=battleMap(b).roads.find(r=>r.includes(home.id))!,targetId=road.find(id=>id!==home.id)!;
  assert.equal(await s.action({kind:'card',cardId:'feint',targetId:home.id}),false);
  assert.equal(await s.action({kind:'card',cardId:'recall',targetId:'missing'}),false);
  assert.ok(await s.action({kind:'dispatch',sourceId:home.id,targetId,march:true}));
  assert.ok(await s.action({kind:'card',cardId:'ambush',targetId:roadId(...road)}));
  assert.equal(await s.action({kind:'card',cardId:'ambush',targetId:roadId(...road)}),false);
  s.tick(150);
  assert.ok(await s.action({kind:'card',cardId:'recall',targetId:s.match!.battle.armies[0]!.id}));
  assert.ok(await s.action({kind:'card',cardId:'rampart',targetId:home.id}));
  assert.equal(s.match!.review!.casts,4);assert.equal(s.profile!.maneuverMastery.march.uses,8);
  await s.pause();const restored=h.make();await restored.load();assert.equal(restored.page,'pause');
  const snapshot=restored.match!.battle;
  assert.deepEqual(snapshot.maneuverUses,{march:1,ambush:1,recall:1,rampart:1});
  for(const bad of [{march:-1},{feint:0.5},{mobilize:1},{ambush:999},{bad:1},null])
    assert.throws(()=>validateBattle({...snapshot,maneuverUses:bad}),/施放/);
  await restored.resume();
  const live=restored.match!.battle;
  assert.ok(applyBattleAction(live,{kind:'card',faction:'E1',sequence:1,cardId:'rampart',targetId:enemy.id}).ok);
  advanceSimulation(live,27000);
  assert.ok(await restored.action({kind:'card',cardId:'rampart',targetId:home.id}));
  advanceSimulation(restored.match!.battle,live.deadlineMs!);
  assert.ok(restored.match!.battle.result);
  await restored.forfeit(); // A completed battle must settle naturally even on a simultaneous exit.
  assert.equal(restored.error,'');assert.equal(restored.page,'result');
  const result=restored.profile!.latestResult!,mastery=restored.profile!.maneuverMastery;
  assert.equal(result.settlementKind,'natural');
  assert.equal(mastery.march.uses,9);assert.equal(mastery.rampart.uses,2);
  assert.deepEqual(mastery.ambush,{uses:1,qualifiedTriggers:0,masteryMark:false});
  assert.equal(mastery.recall.uses,1);assert.equal(mastery.feint.uses,0);
  settleMatch(restored.profile!,result.matchId,now,'natural',()=>0);
  const again=h.make();await again.load();assert.deepEqual(again.profile!.maneuverMastery,mastery);
  assert.equal(mastery.rampart.uses,2);
});

test('failed writes, forfeits and void battles never add mastery or formal completions',async()=>{
  const h=sessionHarness(),s=h.make();await s.load();ready(s.profile!);
  assert.ok(await s.startFormal());
  const targetId=s.match!.battle.camps.find(c=>c.owner==='P')!.id;
  assert.ok(await s.action({kind:'card',cardId:'rampart',targetId}));
  h.fail();assert.equal(await s.action({kind:'card',cardId:'supply',targetId}),false);
  assert.equal(s.page,'recovery');assert.deepEqual(s.match!.battle.maneuverUses,{rampart:1});
  for(const kind of ['forfeit','technical_void'] as const){
    const p=structuredClone(s.profile!);settleMatch(p,p.activeMatch!.battle.id,now,kind,()=>0);
    assert.equal(p.maneuverMastery.rampart.uses,0);assert.equal(p.formalCompleted,0);
    assert.equal(p.latestResult!.newManeuvers,undefined);
  }
});

test('locked cards explain both routes without equipping, and the report precedes reward selection',async()=>{
  const h=sessionHarness(),s=h.make();await s.load();const p=ready(s.profile!);
  const d=canvasRecorder(),v=new GameView(d.ctx,s);
  const draw=()=>{d.texts.length=0;v.draw(1000);assert.equal(d.depth(),0);};
  const find=(id:string)=>{const region=v.regions.find(r=>r.id===id);assert.ok(region,id);return region;};
  const text=()=>d.texts.filter(t=>t.visible).map(t=>t.text).join('');
  const before=[...h.slots];
  for(const [width,height] of [[280,568],[390,844]] as const){
    v.viewport={width,height,top:width===390?47:16,bottom:width===390?34:12};
    s.page='prepare';draw();v.wheel(9999);draw();find('prepare-deck').run();draw();v.wheel(9999);draw();
    assert.equal(d.texts.filter(t=>t.visible&&t.text==='锁').length,2);
    const r=find('reserve-recall'),condition=d.texts.find(t=>t.visible&&t.text.includes('120 军功'))!;
    assert.ok(condition.left>=r.x&&condition.right<=r.x+r.w);
    find('equipped-feint').run();draw();find('reserve-ambush').run();draw();
    assert.match(text(),/解锁条件.*60 军功.*Lv\.2 伍长.*或正式局胜 1 场/);
    v.escape();draw();assert.match(find('equipped-feint').label,/已选/);
    v.escape();draw();find('reserve-recall').run();draw();
    assert.match(text(),/120 军功.*Lv\.4 都尉.*或完成 3 场正式局/);
    v.escape();draw();assert.deepEqual(s.strategyLoadout,ALL_ACTIVE_IDS);
    s.page='library';draw();
    assert.match(find('library-ambush').label,/未解锁/);assert.match(find('library-recall').label,/未解锁/);
    find('library-recall').run();draw();
    assert.match(text(),/解锁条件.*120 军功.*或完成 3 场正式局.*已施放 0 次/);
    assert.doesNotMatch(text(),/开战即可用|前往战前布阵/);
    v.escape();draw();p.maneuverMastery.march.uses=17;find('library-march').run();draw();
    assert.match(text(),/已施放 17 次/);v.escape();draw();
  }
  assert.deepEqual([...h.slots],before);
  p.formalCompleted=2;const result=finish(p,1);
  assert.ok(result.newCosmetics?.length);s.page='result';draw();
  assert.doesNotMatch(text(),/新策略解锁/);find('result-details').run();draw();
  assert.match(text(),/新策略解锁：伏兵截道 \/ 鸣金收兵/);
  assert.ok(find('result-rewards'));find('result-rewards').run();assert.equal(s.page,'result');
  s.page='prepare';draw();v.wheel(9999);draw();find('prepare-deck').run();draw();find('reserve-ambush').run();draw();assert.match(find('reserve-ambush').label,/已选/);
});

test('basic lessons reject forced marches and invalid use logs',()=>{
  const b=createBattle('L01',{id:'lesson',ruleRevision:'1.8'});
  assert.ok(!applyBattleAction(b,{kind:'dispatch',faction:'P',sequence:1,sourceId:'L01-P1',targetId:'L01-N1',march:true}).ok);
  assert.equal(b.maneuverUses,undefined);validateBattle(b);
  assert.throws(()=>validateBattle({...b,maneuverUses:{ambush:1}}),/施放/);
});

test('a merit award from the fourth lesson can cross a threshold without a formal win',()=>{
  const p=ready();p.rankPoints=p.highestRankPoints=45;
  p.tutorialFirstWins=['L01','L02','L03'];p.tutorialLessons=['L01','L02','L03'];syncUnlocks(p);
  const b=createBattle('L04',{id:'drill',firstDragCompleted:true});
  assert.ok(applyBattleAction(b,{kind:'card',faction:'P',sequence:1,cardId:'feint',targetId:'L04-E1'}).ok);
  validateBattle(b);
  assert.ok(applyBattleAction(b,{kind:'dispatch',faction:'P',sequence:2,sourceId:'L04-P1',targetId:'L04-E1',march:true}).ok);
  advanceBattle(b,9500);assert.equal(b.result?.independentWinner,'P');
  p.activeMatch={battle:b,modeId:'tutorial',rankedCommitment:false,startWeekId:p.weekId,realStartedAt:now};
  const r=settleMatch(p,b.id,now,'natural',()=>0);
  assert.deepEqual(r.newManeuvers,['ambush']);assert.equal(p.qualifiedArenaWins,0);assert.equal(p.formalCompleted,0);
  assert.equal(p.maneuverMastery.march.uses,1);assert.equal(p.maneuverMastery.feint.uses,1);
  assert.equal(p.maneuverMastery.rampart.uses,0);
  validateProfile(p);
});
