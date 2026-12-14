import test from 'node:test';
import assert from 'node:assert/strict';
import {GameSession} from '../src/app/session.ts';
import {checksum,decodeEnvelope,SaveStore,SLOT_KEYS,type StoragePort} from '../src/app/storage.ts';
import {validateProfile} from '../src/app/validation.ts';
import {createBattle} from '../src/core/battle.ts';
import {beijingDateAt,CARD_IDS,freshProfile,observeTime,PASSIVE_IDS,settleMatch,
  TUTORIAL_LESSONS} from '../src/core/progress.ts';
import {ALL_ACTIVE_IDS,SELECTABLE_ACTIVE_IDS} from '../src/core/tactics.ts';

const NOW=Date.parse('2026-12-12T23:59:59.999+08:00'),SUNDAY=NOW+1,MONDAY=SUNDAY+86400000;
const best={atMs:180000,camps:5,troops:120,rank:1,won:true};
function current(){
  const p=freshProfile(NOW,'current');
  p.firstDragCompleted=true;p.tutorialFirstWins=[...TUTORIAL_LESSONS];p.tutorialLessons=[...TUTORIAL_LESSONS];
  p.formalCompleted=2;p.qualifiedArenaWins=1;p.unlockedActiveManeuvers=[...SELECTABLE_ACTIVE_IDS];
  p.unlockedCardIds=[...CARD_IDS];p.unlockedPassives=[...PASSIVE_IDS];p.passiveLevels={farming:3,logistics:1,fortification:0};
  return p;
}
function raw(data:unknown,revision=1){
  const body={schemaVersion:2,rulesetId:'tc-v1',contentVersion:'0.1.0',revision,writtenAt:NOW,data};
  return JSON.stringify({...body,checksum:checksum(JSON.stringify(body))});
}
function harness(){
  const slots=new Map<string,string>();let now=NOW,fail=false;
  const storage:StoragePort={
    async read(key){return slots.get(key)??null;},
    async write(key,value){if(fail)throw Error('disk full');slots.set(key,value);},
    async remove(){throw Error('migration must not reset storage');},
  };
  const session=()=>new GameSession({storage,now:()=>now,random:()=>.5,events:()=>{},notify:()=>{}});
  return {slots,storage,session,time:(n:number)=>{now=n;},fail:(v:boolean)=>{fail=v;}};
}

test('a fresh session persists six orders, eight independent mastery records and empty career progress',async()=>{
  const h=harness(),s=h.session();await s.load();const p=s.profile!;
  assert.deepEqual(p.unlockedActiveManeuvers,['mobilize','march','supply','feint','barrage','rampart']);
  assert.deepEqual(Object.keys(p.maneuverMastery),SELECTABLE_ACTIVE_IDS);
  for(const id of SELECTABLE_ACTIVE_IDS)assert.deepEqual(p.maneuverMastery[id],{uses:0,qualifiedTriggers:0,masteryMark:false});
  assert.deepEqual(p.unlockedPassives,[]);assert.deepEqual(p.extraPassiveLevels,{});
  assert.deepEqual(p.highlightCounts,{diversion:0,sharpshooter:0,ironWall:0,sweep:0,reversal:0,tiebreak:0});assert.deepEqual(p.medals,[]);
  assert.equal(p.dailyChallenge,null);assert.equal(p.weeklyStarterBonusClaimed,false);assert.deepEqual(p.tutorialLessons,[]);
  const restored=h.session();await restored.load();assert.deepEqual(restored.profile,p);assert.equal(h.slots.size,1);
  p.maneuverMastery.march.uses++;p.unlockedActiveManeuvers.push('ambush');
  assert.equal(p.maneuverMastery.supply.uses,0);assert.deepEqual(freshProfile(NOW,p.generation),restored.profile);
});

test('development slots are isolated, including on write failure and retry',async()=>{
  const h=harness(),s=h.session(),key='territory-conquest:slot:1';
  h.slots.set(key,'old development data');h.fail(true);await s.load();
  assert.equal(s.page,'recovery');assert.equal(h.slots.get(key),'old development data');
  h.fail(false);await s.load();assert.equal(s.page,'home');assert.equal(s.profile!.formalCompleted,0);
  assert.equal(h.slots.get(key),'old development data');assert.equal(h.slots.size,2);
});
test('all four lesson records follow actual first wins',()=>{
  const p=freshProfile(NOW,'tutorial');p.firstDragCompleted=true;
  for(const mapId of TUTORIAL_LESSONS){
    const b=createBattle(mapId,{id:mapId,firstDragCompleted:true});b.status='finished';
    b.result={reason:'last-camp',playerRank:1,independentWinner:'P',atMs:0,stats:[],ranks:{P:1}};
    p.activeMatch={battle:b,modeId:'tutorial',realStartedAt:NOW,startWeekId:p.weekId,rankedCommitment:false};
    settleMatch(p,b.id,NOW,'natural',()=>0);validateProfile(p);
    assert.deepEqual(p.tutorialLessons,p.tutorialFirstWins);assert.deepEqual(p.unlockedPassives,PASSIVE_IDS);
  }
  const restored=decodeEnvelope(raw(p)).data;
  assert.deepEqual(restored.tutorialLessons,TUTORIAL_LESSONS);assert.deepEqual(restored.tutorialFirstWins,TUTORIAL_LESSONS);
  assert.deepEqual(restored.unlockedCardIds,CARD_IDS);
});
test('Beijing midnight clears only daily results, Monday resets every layer and the starter flag exactly once',async()=>{
  assert.equal(beijingDateAt(NOW),'2026-12-12');assert.equal(beijingDateAt(SUNDAY),'2026-12-13');
  const h=harness(),p=current();
  p.unlockedPassives.push('scout','engineer');p.extraPassiveLevels={scout:4,engineer:2};
  p.maneuverMastery.march={uses:10,qualifiedTriggers:5,masteryMark:true};
  p.highlightCounts.diversion=3;p.medals=['diversion'];
  p.dailyChallenge={date:beijingDateAt(NOW),best};p.weeklyStarterBonusClaimed=true;
  const store=new SaveStore(h.storage);await store.save(p,NOW);
  const s=h.session();await s.load();assert.equal(s.error,'');
  assert.deepEqual(s.profile!.dailyChallenge,p.dailyChallenge);assert.deepEqual(s.profile!.extraPassiveLevels,p.extraPassiveLevels);
  h.time(SUNDAY);await s.load();assert.equal(s.profile!.dailyChallenge,null);assert.equal(s.weekNotice,false);
  assert.equal(s.profile!.weeklyStarterBonusClaimed,true);assert.deepEqual(s.profile!.extraPassiveLevels,p.extraPassiveLevels);
  const disk=[...h.slots];await s.load();assert.deepEqual([...h.slots],disk);
  assert.ok(await s.startFormal());const inherited=structuredClone(s.match!.battle.factions[0]!.passives);
  assert.deepEqual(inherited,p.passiveLevels);
  h.time(MONDAY);await s.load();const q=s.profile!;assert.equal(s.page,'pause');validateProfile(q);
  assert.deepEqual(q.passiveLevels,{farming:0,logistics:0,fortification:0});assert.deepEqual(q.extraPassiveLevels,{scout:0,engineer:0});
  assert.deepEqual(q.weeklyHonors!.passiveLevels,inherited);assert.equal(q.weeklyHonors!.appliedMerit,17);
  assert.deepEqual(s.match!.battle.factions[0]!.passives,inherited);assert.equal(q.weeklyStarterBonusClaimed,false);
  assert.deepEqual(q.unlockedPassives,p.unlockedPassives);assert.deepEqual(q.tutorialLessons,TUTORIAL_LESSONS);
  assert.deepEqual(q.maneuverMastery,p.maneuverMastery);assert.deepEqual(q.highlightCounts,p.highlightCounts);assert.deepEqual(q.medals,p.medals);
  const after=structuredClone(q);assert.equal(observeTime(q,SUNDAY),'backward');assert.deepEqual(q,after);
  const restored=h.session();await restored.load();assert.deepEqual(restored.profile,after);
});
test('checksummed invalid progress is never defaulted, rewritten or treated as an empty save',async()=>{
  const p=current();
  for(const patch of [
    {maneuverMastery:undefined},{unlockedActiveManeuvers:null},{unlockedActiveManeuvers:[...ALL_ACTIVE_IDS,'march']},
    {unlockedActiveManeuvers:[...ALL_ACTIVE_IDS,'missing']},{unlockedActiveManeuvers:['ambush']},
    {maneuverMastery:{}},{maneuverMastery:{...p.maneuverMastery,recall:{uses:-1,qualifiedTriggers:0,masteryMark:false}}},
    {maneuverMastery:{...p.maneuverMastery,ambush:{uses:1,qualifiedTriggers:0.5,masteryMark:'yes'}}},
    {unlockedPassives:['march']},{unlockedPassives:['farming','farming']},{extraPassiveLevels:{farming:3}},
    {extraPassiveLevels:{scout:1}},{extraPassiveLevels:{constructor:0}},{extraPassiveLevels:{scout:-1}},
    {highlightCounts:undefined},{highlightCounts:{...p.highlightCounts,reversal:undefined}},{highlightCounts:{...p.highlightCounts,tiebreak:undefined}},
    {highlightCounts:{...p.highlightCounts,sweep:Number.MAX_SAFE_INTEGER+1}},{medals:['diversion','diversion']},{medals:['other']},
    {dailyChallenge:{date:'2026-02-29',best}},{dailyChallenge:{date:'2026-12-13',best}},
    {dailyChallenge:{date:'2026-12-12',best:{...best,rank:2}}},{weeklyStarterBonusClaimed:1},
    {tutorialLessons:['L01','L04']},{tutorialLessons:['L01','L01']},{tutorialLessons:[...TUTORIAL_LESSONS,'L05']},
  ]){
    const h=harness(),bytes=raw({...p,...patch});h.slots.set(SLOT_KEYS[1],bytes);
    const store=new SaveStore(h.storage),result=await store.load();
    assert.equal(result.kind,'recovery',JSON.stringify(patch));assert.equal(result.backup,null);
    await assert.rejects(store.save(p,NOW),/尚待恢复/);assert.deepEqual([...h.slots],[[SLOT_KEYS[1],bytes]]);
  }
});
test('two current slots with different data at the same revision conflict',async()=>{
  const old=current(),h=harness();h.slots.set(SLOT_KEYS[0],raw(old));h.slots.set(SLOT_KEYS[1],raw({...old,formalCompleted:5}));
  const before=[...h.slots],result=await new SaveStore(h.storage).load();
  assert.equal(result.kind,'recovery');assert.match(result.reason,/冲突版本/);assert.deepEqual([...h.slots],before);
});
test('a corrupt newest slot requires explicit recovery from the verified current backup',async()=>{
  const h=harness(),old={...current(),highestRankPoints:100},valid=raw(old);
  const broken=raw(old,2).replace('"formalCompleted":2','"formalCompleted":8');
  h.slots.set(SLOT_KEYS[1],valid);h.slots.set(SLOT_KEYS[0],broken);
  const before=[...h.slots],s=h.session();await s.load();
  assert.equal(s.page,'recovery');assert.match(s.error,/校验失败/);assert.deepEqual([...h.slots],before);
  assert.equal(s.backup!.revision,1);assert.deepEqual(s.backup!.data.unlockedActiveManeuvers,SELECTABLE_ACTIVE_IDS);
  await s.recover();assert.equal(s.error,'');assert.equal(s.page,'home');assert.equal(s.profile!.formalCompleted,2);
  assert.deepEqual(s.profile!.unlockedActiveManeuvers,SELECTABLE_ACTIVE_IDS);
  const restored=h.session();await restored.load();assert.deepEqual(restored.profile,s.profile);
});
