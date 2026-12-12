import test from 'node:test';
import assert from 'node:assert/strict';
import {GameSession} from '../src/app/session.ts';
import {checksum,decodeEnvelope,SaveStore,SLOT_KEYS,type StoragePort} from '../src/app/storage.ts';
import {validateProfile} from '../src/app/validation.ts';
import {createBattle} from '../src/core/battle.ts';
import {beijingDateAt,CARD_IDS,freshProfile,migrateProgress,observeTime,PASSIVE_IDS,settleMatch,
  TUTORIAL_LESSONS,type StoredProfile} from '../src/core/progress.ts';
import {ALL_ACTIVE_IDS,SELECTABLE_ACTIVE_IDS} from '../src/core/tactics.ts';

const NOW=Date.parse('2026-12-12T23:59:59.999+08:00'),SUNDAY=NOW+1,MONDAY=SUNDAY+86400000;
const best={atMs:180000,camps:5,troops:120,rank:1,won:true};
function legacy():StoredProfile {
  // The shipped shape, independent of future changes to freshProfile.
  return {
    generation:'v1',nextMatchSequence:6,rankPoints:20,highestRankPoints:99,formalCompleted:2,
    firstDragCompleted:true,tutorialFirstWins:['L01','L02','L03'],unlockedCardIds:[...CARD_IDS],
    weekId:'2026-12-07',maxObservedWeek:'2026-12-07',maxObservedTime:NOW,qualifiedArenaWins:1,
    activeInventory:{mobilize:0,march:0,supply:1,feint:0},passiveLevels:{farming:3,logistics:1,fortification:0},
    strategyLoadout:['recall','ambush','supply','feint','barrage','rampart'],
    activeMatch:null,latestResult:null,choice:null,settings:{sound:true,vibration:false,reducedMotion:false},
    leaderboard:{optedIn:false,pendingWins:null,syncStatus:'off',lastSuccessAt:null},
  };
}
function raw(data:unknown,revision=1){
  const body={schemaVersion:1,rulesetId:'tc-v1',contentVersion:'0.1.0',revision,writtenAt:NOW,data};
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
  assert.deepEqual(p.highlightCounts,{diversion:0,sharpshooter:0,ironWall:0,sweep:0});assert.deepEqual(p.medals,[]);
  assert.equal(p.dailyChallenge,null);assert.equal(p.weeklyStarterBonusClaimed,false);assert.deepEqual(p.tutorialLessons,[]);
  const restored=h.session();await restored.load();assert.deepEqual(restored.profile,p);assert.equal(h.slots.size,1);
  p.maneuverMastery.march.uses++;p.unlockedActiveManeuvers.push('ambush');
  assert.equal(p.maneuverMastery.supply.uses,0);assert.deepEqual(freshProfile(NOW,p.generation),restored.profile);
});

for(const [highest,completed] of [[99,2],[100,2],[99,3],[100,3]] as const){
  test(`legacy progress migration at highest merit ${highest}, formal completions ${completed}`,async()=>{
    const old={...legacy(),highestRankPoints:highest,formalCompleted:completed},bytes=raw(old);
    const h=harness();h.slots.set(SLOT_KEYS[1],bytes);
    const decoded=decodeEnvelope(bytes),p=decoded.data;validateProfile(p);
    assert.deepEqual(p.unlockedActiveManeuvers,SELECTABLE_ACTIVE_IDS);
    assert.deepEqual(p.unlockedPassives,PASSIVE_IDS);assert.deepEqual(p.tutorialLessons,old.tutorialFirstWins);
    assert.deepEqual(p.strategyLoadout,old.strategyLoadout);assert.deepEqual(p.passiveLevels,old.passiveLevels);
    assert.equal(migrateProgress(p),p);assert.deepEqual(decodeEnvelope(JSON.stringify(decoded)),decoded);
    const read=await new SaveStore(h.storage).load();assert.equal(read.kind,'ready');
    assert.deepEqual(read.envelope,decoded);assert.equal(read.migrated,true);assert.equal(h.slots.size,1);
    const s=h.session();await s.load();assert.equal(s.error,'');assert.equal(h.slots.get(SLOT_KEYS[1]),bytes);
    const saved=decodeEnvelope(h.slots.get(SLOT_KEYS[0])!);assert.equal(saved.revision,2);
    assert.deepEqual(saved.data,s.profile);assert.deepEqual(saved.data.unlockedActiveManeuvers,p.unlockedActiveManeuvers);
    const disk=[...h.slots];await s.load();assert.deepEqual([...h.slots],disk);
  });
}
test('pre-gating saves retain every strategy even with no merit, victories, matches or custom deck',async()=>{
  const h=harness(),old={...legacy(),highestRankPoints:0,rankPoints:0,formalCompleted:0,qualifiedArenaWins:0};
  delete old.strategyLoadout;
  h.slots.set(SLOT_KEYS[1],raw(old));
  const s=h.session();await s.load();
  assert.equal(s.error,'');assert.deepEqual(s.profile!.unlockedActiveManeuvers,SELECTABLE_ACTIVE_IDS);
  assert.ok(await s.selectStrategies(legacy().strategyLoadout!));
  const restored=h.session();await restored.load();
  assert.deepEqual(restored.strategyLoadout,legacy().strategyLoadout);
});
test('defaults preserve the legacy maxMerit alias and never overwrite an explicit list',()=>{
  const old={...legacy(),maxMerit:100};assert.deepEqual(decodeEnvelope(raw(old)).data.unlockedActiveManeuvers,SELECTABLE_ACTIVE_IDS);
  const partial={...old,unlockedActiveManeuvers:[...ALL_ACTIVE_IDS,'recall'],weeklyStarterBonusClaimed:true};
  const p=decodeEnvelope(raw(partial)).data;
  assert.deepEqual(p.unlockedActiveManeuvers,partial.unlockedActiveManeuvers);assert.equal(p.weeklyStarterBonusClaimed,true);
  assert.equal(p.maneuverMastery.recall.uses,0);
});
test('the fourth lesson is a progress slot only, and three actual first wins still unlock the original cards',()=>{
  const p=freshProfile(NOW,'tutorial');p.firstDragCompleted=true;
  for(const mapId of ['L01','L02','L03'] as const){
    const b=createBattle(mapId,{id:mapId,firstDragCompleted:true});b.status='finished';
    b.result={reason:'last-camp',playerRank:1,independentWinner:'P',atMs:0,stats:[],ranks:{P:1}};
    p.activeMatch={battle:b,modeId:'tutorial',realStartedAt:NOW,startWeekId:p.weekId,rankedCommitment:false};
    settleMatch(p,b.id,NOW,'natural',()=>0);validateProfile(p);
    assert.deepEqual(p.tutorialLessons,p.tutorialFirstWins);assert.deepEqual(p.unlockedPassives,PASSIVE_IDS);
  }
  p.tutorialLessons.push('L04');const restored=decodeEnvelope(raw(p)).data;
  assert.deepEqual(restored.tutorialLessons,TUTORIAL_LESSONS);assert.deepEqual(restored.tutorialFirstWins,['L01','L02','L03']);
  assert.deepEqual(restored.unlockedCardIds,CARD_IDS);
});
test('Beijing midnight clears only daily results, Monday resets every layer and the starter flag exactly once',async()=>{
  assert.equal(beijingDateAt(NOW),'2026-12-12');assert.equal(beijingDateAt(SUNDAY),'2026-12-13');
  const h=harness(),p=migrateProgress(legacy());
  p.unlockedPassives.push('scout','engineer');p.extraPassiveLevels={scout:4,engineer:2};
  p.maneuverMastery.march={uses:10,qualifiedTriggers:5,masteryMark:true};
  p.highlightCounts.diversion=3;p.medals=['diversion'];p.tutorialLessons.push('L04');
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
test('migration writes one alternate slot, allows retry after failure and keeps a live legacy battle intact',async()=>{
  const h=harness(),p=legacy(),battle=createBattle('A01',{id:'legacy',passives:p.passiveLevels,inventory:p.activeInventory});
  battle.status='paused';p.activeMatch={battle,modeId:'arena-four',realStartedAt:NOW,startWeekId:p.weekId,rankedCommitment:true};
  const bytes=raw(p);h.slots.set(SLOT_KEYS[1],bytes);h.fail(true);
  const s=h.session();await s.load();assert.equal(s.page,'recovery');assert.deepEqual([...h.slots],[[SLOT_KEYS[1],bytes]]);
  h.fail(false);await s.load();assert.equal(s.page,'pause');assert.deepEqual(s.match!.battle,battle);
  assert.equal(h.slots.get(SLOT_KEYS[1]),bytes);assert.deepEqual(decodeEnvelope(h.slots.get(SLOT_KEYS[0])!).data,s.profile);
});
test('checksummed invalid progress is never defaulted, rewritten or treated as an empty save',async()=>{
  const p=migrateProgress(legacy());
  for(const patch of [
    {maxMerit:'100'},{unlockedActiveManeuvers:null},{unlockedActiveManeuvers:[...ALL_ACTIVE_IDS,'march']},
    {unlockedActiveManeuvers:[...ALL_ACTIVE_IDS,'missing']},{unlockedActiveManeuvers:['ambush']},
    {maneuverMastery:{}},{maneuverMastery:{...p.maneuverMastery,recall:{uses:-1,qualifiedTriggers:0,masteryMark:false}}},
    {maneuverMastery:{...p.maneuverMastery,ambush:{uses:1,qualifiedTriggers:0.5,masteryMark:'yes'}}},
    {unlockedPassives:['march']},{unlockedPassives:['farming','farming']},{extraPassiveLevels:{farming:3}},
    {extraPassiveLevels:{scout:1}},{extraPassiveLevels:{constructor:0}},{extraPassiveLevels:{scout:-1}},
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
test('slot conflicts use original checksums even when migration would produce identical profiles',async()=>{
  const old=legacy(),h=harness();h.slots.set(SLOT_KEYS[0],raw(old));h.slots.set(SLOT_KEYS[1],raw(migrateProgress(old)));
  const before=[...h.slots],result=await new SaveStore(h.storage).load();
  assert.equal(result.kind,'recovery');assert.match(result.reason,/冲突版本/);assert.deepEqual([...h.slots],before);
});
test('a corrupt newest slot requires explicit recovery from the verified legacy backup',async()=>{
  const h=harness(),old={...legacy(),highestRankPoints:100},valid=raw(old);
  const broken=raw(old,2).replace('"formalCompleted":2','"formalCompleted":8');
  h.slots.set(SLOT_KEYS[1],valid);h.slots.set(SLOT_KEYS[0],broken);
  const before=[...h.slots],s=h.session();await s.load();
  assert.equal(s.page,'recovery');assert.match(s.error,/校验失败/);assert.deepEqual([...h.slots],before);
  assert.equal(s.backup!.revision,1);assert.deepEqual(s.backup!.data.unlockedActiveManeuvers,SELECTABLE_ACTIVE_IDS);
  await s.recover();assert.equal(s.error,'');assert.equal(s.page,'home');assert.equal(s.profile!.formalCompleted,2);
  assert.deepEqual(s.profile!.unlockedActiveManeuvers,SELECTABLE_ACTIVE_IDS);
  const restored=h.session();await restored.load();assert.deepEqual(restored.profile,s.profile);
});
