import {newBattleReview} from '../src/core/battle-review.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import {acknowledgeHonors,weeklyMerit,recordWeekBest} from '../src/core/weekly-honors.ts';
import {freshProfile,observeTime,CARD_IDS,settleMatch} from '../src/core/progress.ts';
import {createBattle} from '../src/core/battle.ts';
import {defendedDamage,weaponOf,weaponInterval} from '../src/core/city-abilities.ts';
import {syncCosmetics} from '../src/core/cosmetics.ts';
import {validateProfile} from '../src/app/validation.ts';
import {SaveStore} from '../src/app/storage.ts';
import {GameSession} from '../src/app/session.ts';
import {GameView} from '../src/render/game.ts';
import {weeklyHonorsBody} from '../src/render/weekly-honors-view.ts';
import {canvasRecorder} from './canvas-recorder.ts';
import type {BattleResult} from '../src/core/types.ts';
const SUNDAY=Date.parse('2026-12-06T23:59:59+08:00'),MONDAY=SUNDAY+1000;
function profile(){const p=freshProfile(SUNDAY,'weekly');p.firstDragCompleted=true;p.tutorialFirstWins=['L01','L02','L03'];p.unlockedCardIds=[...CARD_IDS];p.passiveLevels={farming:3,logistics:2,fortification:1};p.cosmetics!.lifetimePassives={...p.passiveLevels};p.qualifiedArenaWins=4;p.rankPoints=90;p.highestRankPoints=120;p.formalCompleted=8;p.weekBest={rank:1,won:true,camps:5,troops:137,atMs:180000};syncCosmetics(p);return p;}
function result(rank=1,camps=5,troops=137,won=true):BattleResult{return {reason:'deadline',playerRank:rank,independentWinner:won?'P':null,ranks:{P:rank},atMs:180000,stats:[{faction:'P',camps,troops,rank}]};}
async function harness(){
 const data=new Map<string,string>();let now=SUNDAY,fail:'none'|'before'|'after'='none';
 const storage={async read(k:string){return data.get(k)??null;},async write(k:string,v:string){if(fail==='before')throw Error('disk full');data.set(k,v);if(fail==='after')throw Error('lost callback');},async remove(k:string){data.delete(k);}};
 const seed=new SaveStore(storage);await seed.load();await seed.save(profile(),now);
 const make=()=>new GameSession({storage,now:()=>now,random:()=>.3,notify:()=>{},events:()=>{}}),s=make();await s.load();
 return {s,make,data,time:(v:number)=>{now=v;},fail:(v:typeof fail)=>{fail=v;}};
}
test('Monday exactly once archives the best, all cleared layers and champions; grants only permanent merit',()=>{
 const p=profile(),before=structuredClone(p);assert.equal(observeTime(p,MONDAY-1),'same');assert.equal(p.weeklyHonors,undefined);
 assert.equal(observeTime(p,MONDAY),'changed');assert.equal(p.rankPoints,128);assert.equal(p.highestRankPoints,128);assert.deepEqual(p.passiveLevels,{farming:0,logistics:0,fortification:0});assert.equal(p.qualifiedArenaWins,0);assert.equal(p.weekBest,undefined);
 const r=p.weeklyHonors!;assert.equal(r.appliedMerit,38);assert.deepEqual(r.best,before.weekBest);assert.deepEqual(r.passiveLevels,before.passiveLevels);assert.equal(r.champions,4);assert.equal(r.acknowledged,false);assert.equal(p.choice,null);validateProfile(p);
 const once=JSON.stringify(p);assert.equal(observeTime(p,MONDAY),'same');assert.equal(JSON.stringify(p),once);assert.equal(observeTime(p,SUNDAY),'backward');assert.equal(JSON.stringify(p),once);
});
test('empty old profiles and skipped calendar weeks never invent wins or best scores',()=>{
 const p=freshProfile(SUNDAY,'old');observeTime(p,MONDAY+28*86400000);assert.equal(p.rankPoints,0);assert.equal(p.weeklyHonors!.best,null);assert.equal(p.weeklyHonors!.champions,0);assert.equal(p.weeklyRecord!.archivedWeeks,1);assert.match(weeklyHonorsBody(p.weeklyHonors!),/本周暂无有效战绩/);validateProfile(p);
 const active=profile();observeTime(active,MONDAY+28*86400000);assert.equal(active.weeklyHonors!.appliedMerit,38);observeTime(active,MONDAY+35*86400000);assert.equal(active.rankPoints,128);assert.equal(active.weeklyHonors!.appliedMerit,0);
});
test('reward cap and safe-integer limit do not overflow; malformed inputs and receipts are rejected',()=>{
 const max=Number.MAX_SAFE_INTEGER,levels={farming:max,logistics:max,fortification:max};assert.equal(weeklyMerit(max,levels),120);assert.equal(weeklyMerit(0,{farming:0,logistics:0,fortification:0}),0);assert.throws(()=>weeklyMerit(-1,levels));assert.throws(()=>weeklyMerit(1,{...levels,farming:NaN}));
 const p=profile();p.rankPoints=max-1;p.highestRankPoints=max-1;p.passiveLevels=levels;observeTime(p,MONDAY);assert.equal(p.weeklyHonors!.requestedMerit,120);assert.equal(p.weeklyHonors!.appliedMerit,1);assert.equal(p.rankPoints,max);validateProfile(p);assert.match(weeklyHonorsBody(p.weeklyHonors!),/27021597764222973/);
 const bad=structuredClone(p);bad.weeklyHonors!.appliedMerit=120;assert.throws(()=>validateProfile(bad));bad.weeklyHonors=structuredClone(p.weeklyHonors);bad.weeklyHonors!.weekId=bad.weekId;assert.throws(()=>validateProfile(bad));
});
test('best record is ranked by placing, independent win, cities then troops; only eligible formal settlement records it',()=>{
 const p=profile();delete p.weekBest;recordWeekBest(p,result(3,8,200,false));recordWeekBest(p,result(2,2,20,false));assert.equal(p.weekBest!.rank,2);recordWeekBest(p,result(1,3,50,false));recordWeekBest(p,result(1,2,40,true));assert.equal(p.weekBest!.won,true);recordWeekBest(p,result(1,1,300,true));assert.equal(p.weekBest!.camps,2);recordWeekBest(p,result(1,2,60,true));assert.equal(p.weekBest!.troops,60);
 for(const mode of ['tutorial','abandoned','idle','formal'] as const){const q=profile();delete q.weekBest;const b=createBattle(mode==='tutorial'?'L01':'A01',{id:mode,firstDragCompleted:true});b.hasPlayerDispatch=mode!=='idle';if(mode!=='abandoned'){b.status='finished';b.result=result();}
 q.activeMatch={battle:b,modeId:mode==='tutorial'?'tutorial':'arena-four',rankedCommitment:mode!=='tutorial',realStartedAt:SUNDAY,startWeekId:q.weekId,review:mode==='tutorial'?undefined:newBattleReview(b)};
 settleMatch(q,b.id,SUNDAY,mode==='abandoned'?'forfeit':'natural',()=>.2);assert.equal(!!q.weekBest,mode==='formal');
 }
});
for(const fail of ['none','before','after'] as const)test(`rollover is atomic and idempotent when storage=${fail}`,async()=>{
 const h=await harness(),before=JSON.stringify(h.s.profile),bytes=[...h.data];h.time(MONDAY);h.fail(fail);await h.s.load();
 if(fail==='before'){assert.equal(h.s.page,'recovery');assert.equal(JSON.stringify(h.s.profile),before);assert.deepEqual([...h.data],bytes);}else{assert.equal(h.s.error,'');assert.equal(h.s.profile!.rankPoints,128);}
 h.fail('none');const restored=h.make();await restored.load();assert.equal(restored.profile!.rankPoints,128);assert.equal(restored.profile!.weeklyRecord!.archivedWeeks,1);const disk=[...h.data];await restored.load();assert.deepEqual([...h.data],disk);assert.equal(restored.profile!.weeklyHonors!.appliedMerit,38);
});
test('acknowledgement never grants again, save failure keeps the receipt pending, stale week and clock rollback cannot duplicate it',async()=>{
 const h=await harness();h.time(MONDAY);await h.s.load();const week=h.s.profile!.weeklyHonors!.weekId;
 assert.equal(await h.s.acknowledgeWeeklyHonors('1900-01-01'),false);h.fail('before');assert.equal(await h.s.acknowledgeWeeklyHonors(week),false);assert.equal(h.s.profile!.weeklyHonors!.acknowledged,false);assert.equal(h.s.profile!.rankPoints,128);
 h.fail('none');await h.s.load();assert.equal(await h.s.acknowledgeWeeklyHonors(week),true);const disk=[...h.data];assert.equal(await h.s.acknowledgeWeeklyHonors(week),true);assert.deepEqual([...h.data],disk);await h.s.load();assert.equal(h.s.profile!.weeklyHonors!.acknowledged,true);
 h.time(SUNDAY);await h.s.load();assert.equal(h.s.page,'recovery');assert.equal(h.s.profile!.rankPoints,128);assert.deepEqual([...h.data],disk);
});
test('ongoing battle keeps inherited passives, cooldown deadlines and guard remainder over a week',()=>{
 const p=profile(),b=createBattle('A01',{id:'old-match',ruleRevision:'1.8',engagementVersion:1,firstDragCompleted:true,passives:p.passiveLevels});b.factions[0]!.orders!.readyAt.march=20000;
 const guard=b.camps.find(c=>c.type==='fort')!;guard.owner='P';guard.garrison=20;const weapon=weaponOf(b,guard);guard.nextShotAtMs=weapon?weaponInterval(weapon,guard.tier):null;defendedDamage(b,guard,1);const remainder=guard.defenseCredit;assert.ok(remainder!>0);
 p.activeMatch={battle:b,modeId:'arena-four',review:newBattleReview(b),rankedCommitment:true,realStartedAt:SUNDAY,startWeekId:p.weekId};const inherited=structuredClone(b.factions[0]!.passives),orders=structuredClone(b.factions.map(f=>f.orders));observeTime(p,MONDAY);
 assert.deepEqual(b.factions[0]!.passives,inherited);assert.deepEqual(b.factions.map(f=>f.orders),orders);assert.equal(guard.defenseCredit,remainder);validateProfile(p);
});
test('ceremony wrapping keeps a numeric award intact when punctuation overflows the line',async()=>{
 const h=await harness(),d=canvasRecorder(),v=new GameView(d.ctx,h.s);
 const lines=v['lines']('每周至多 120。',82,14,true);
 assert.ok(lines.includes('120。'));assert.equal(lines.join(''),'每周至多 120。');
});
for(const [width,height]of [[280,508],[375,812],[390,844],[430,932]])test(`weekly summary safe-area layout ${width}, dismissal and reload`,async()=>{
 const h=await harness();h.time(MONDAY);await h.s.load();const d=canvasRecorder(),v=new GameView(d.ctx,h.s);v.viewport={width:width!,height:height!,top:59,bottom:34};v.draw(0);
 const summary=()=>v.regions.find(r=>r.id==='week-honors');
 assert.equal(v.modal,null);assert.ok(v.regions.some(r=>r.id==='primary'));
 assert.equal(summary()?.label,'周封赏 · 军功 +38 · 起步礼待领');
 assert.ok(summary()!.h>=44&&summary()!.y>=59&&summary()!.y+summary()!.h<=height!-34);
 const disk=[...h.data];summary()!.run();v.draw(0);
 assert.match(v.modal!.body,/起步礼于北京时间 12-14 周一 00:00 到期/);
 assert.equal(v.modal?.title,'周结算封赏');assert.ok(d.texts.some(t=>t.text==='永久军功 +38'));assert.match(v.modal!.body,/5 城／137 兵/);assert.match(v.modal!.body,/屯田 3／神速 2／扩军 1/);
 for(const r of v.regions){assert.ok(r.y>=59&&r.y+r.h<=height!-34&&r.h>=44);}
 const before=JSON.stringify(h.s.profile);v.regions.find(r=>r.id==='modal-cancel')!.run();v.draw(1);assert.equal(v.modal,null);assert.equal(JSON.stringify(h.s.profile),before);
 assert.ok(summary());assert.deepEqual([...h.data],disk);
 await h.s.load();v.draw(2);assert.equal(v.modal,null);assert.ok(summary());assert.deepEqual([...h.data],disk);
 summary()!.run();v.draw(2);assert.equal(v.modal?.title,'周结算封赏');v.regions.find(r=>r.id==='modal-confirm')!.run();for(let i=0;i<100&&h.s.busy;i++)await new Promise(r=>setImmediate(r));assert.equal(h.s.profile!.weeklyHonors!.acknowledged,true);
 v.draw(3);assert.equal(v.modal,null);assert.ok(d.texts.some(t=>t.text==='新周起步礼已领 · 【屯田积谷】+1 层'));
 assert.equal(h.s.profile!.passiveLevels.farming,1);assert.equal(h.s.profile!.weeklyStarterBonusClaimed,true);
 await h.s.load();v.draw(4);assert.equal(v.modal,null);assert.equal(summary(),undefined);assert.equal(h.s.profile!.rankPoints,128);
});

test('skipping weeks keeps the starter available after a one-tap start, without changing the ongoing battle',async()=>{
 const h=await harness(),s=h.s,v=new GameView(canvasRecorder().ctx,s);
 v.viewport={width:390,height:844,top:47,bottom:34};
 h.time(MONDAY-1);await s.load();v.draw(0);assert.ok(!v.regions.some(r=>r.id==='week-honors'));
 h.time(MONDAY+28*86400000);await s.load();v.draw(1);
 const week=s.profile!.weeklyHonors!.weekId;
 assert.equal(v.modal,null);assert.ok(v.regions.some(r=>r.id==='week-honors'));
 v.regions.find(r=>r.id==='primary')!.run();await new Promise(resolve=>setImmediate(resolve));
 assert.equal(s.page,'battle');assert.equal(s.profile!.weeklyHonors!.acknowledged,false);
 assert.equal(s.profile!.weeklyStarterBonusClaimed,false);assert.equal(s.profile!.rankPoints,128);
 await s.pause('home');v.draw(2);assert.ok(v.regions.some(r=>r.id==='week-honors'));
 assert.ok(await s.acknowledgeWeeklyHonors(week));assert.equal(s.profile!.passiveLevels.farming,1);
 assert.equal(s.match!.battle.factions[0]!.passives.farming,0);
});
test('empty weeks stay quiet and below-threshold summaries never promise a starter',async()=>{
 const h=await harness(),s=h.s,v=new GameView(canvasRecorder().ctx,s);
 v.viewport={width:280,height:508,top:44,bottom:28};
 s.profile!.qualifiedArenaWins=2;h.time(MONDAY);await s.setting('sound');v.draw(0);
 const summary=()=>v.regions.find(r=>r.id==='week-honors');
 assert.equal(summary(),undefined);v.regions.find(r=>r.id==='mansion')!.run();v.draw(0);v.wheel(1000);v.draw(0);
 assert.equal(summary()?.label,'周结算封赏');
 summary()!.run();v.draw(1);assert.match(v.modal!.emphasis!,/军功 \+28/);const stale=v.regions.find(r=>r.id==='modal-confirm')!;
 h.time(MONDAY+7*86400000);await s.setting('sound');stale.run();v.draw(2);
 assert.equal(v.modal,null);s.page='home';v.draw(3);assert.equal(summary(),undefined);
 assert.equal(s.profile!.weeklyHonors!.acknowledged,false);assert.equal(s.profile!.weeklyStarterBonusClaimed,false);
});

for(const [wins,roll,expected] of [[2,0,null],[3,0,'farming'],[3,.4,'logistics'],[6,.9999,'fortification']] as const){
 test(`weekly starter: ${wins} archived wins, roll ${roll}, grants only ${expected}`,()=>{
  const p=profile();p.qualifiedArenaWins=wins;
  const b=createBattle('A01',{id:'live',passives:p.passiveLevels});
  p.activeMatch={battle:b,modeId:'arena-four',review:newBattleReview(b),rankedCommitment:true,realStartedAt:SUNDAY,startWeekId:p.weekId};
  const inherited=structuredClone(b.factions[0]!.passives),week=p.weekId;
  observeTime(p,MONDAY);p.qualifiedArenaWins=7;
  assert.equal(p.weeklyStarterBonusClaimed,false);
  const previous=structuredClone(p.weeklyHonors!.passiveLevels);
  let rolls=0;const random=()=>{rolls++;return roll;};
  assert.ok(acknowledgeHonors(p,week,random));validateProfile(p);
  assert.equal(p.weeklyHonors!.starterBonus,expected??undefined);
  assert.equal(p.weeklyStarterBonusClaimed,!!expected);
  assert.deepEqual(p.weeklyHonors!.passiveLevels,previous);assert.deepEqual(b.factions[0]!.passives,inherited);
  for(const id of ['farming','logistics','fortification'] as const)assert.equal(p.passiveLevels[id],Number(id===expected));
  const snapshot=structuredClone(p);assert.ok(acknowledgeHonors(p,week,random));assert.deepEqual(p,snapshot);assert.equal(rolls,Number(!!expected));
  const next=p.weekId;observeTime(p,MONDAY+7*86400000);assert.equal(p.weeklyStarterBonusClaimed,false);
  assert.equal(acknowledgeHonors(p,week,random),false);
  assert.ok(acknowledgeHonors(p,next,random));assert.equal(p.weeklyStarterBonusClaimed,true);validateProfile(p);
 });
}
test('bad starter sample, failed write, retry and duplicate acknowledgement keep a single layer',async()=>{
 const p=profile();observeTime(p,MONDAY);const before=structuredClone(p);
 assert.throws(()=>acknowledgeHonors(p,p.weeklyHonors!.weekId,()=>1),/random/);assert.deepEqual(p,before);
 const h=await harness();h.time(MONDAY);await h.s.load();const week=h.s.profile!.weeklyHonors!.weekId;
 h.fail('before');assert.equal(await h.s.acknowledgeWeeklyHonors(week),false);assert.equal(h.s.profile!.passiveLevels.farming,0);
 h.fail('after');await h.s.load();await h.s.acknowledgeWeeklyHonors(week);h.fail('none');
 const restored=h.make();await restored.load();assert.equal(restored.profile!.passiveLevels.farming,1);
 assert.equal(restored.profile!.weeklyHonors!.starterBonus,'farming');assert.ok(await restored.acknowledgeWeeklyHonors(week));
 assert.equal(restored.profile!.passiveLevels.farming,1);assert.equal(restored.profile!.cosmetics!.lifetimePassives!.farming,4);
 assert.ok(await restored.startFormal());assert.equal(restored.match!.battle.factions[0]!.passives.farming,1);
 const invalid=structuredClone(restored.profile!);invalid.weeklyHonors!.starterBonus='stratagem' as never;
 assert.throws(()=>validateProfile(invalid),/起步礼/);
});
