import test from 'node:test';import assert from 'node:assert/strict';
import {GameSession} from '../src/app/session.ts';import {CARD_IDS} from '../src/core/progress.ts';import {validateProfile} from '../src/app/validation.ts';import {weaponOf,weaponInterval} from '../src/core/city-abilities.ts';
import {MockAdService,REWARD_CONFIG,type AdService,type AdOutcome} from '../src/platform/ads.ts';import {bonusAvailable} from '../src/core/cosmetics.ts';
async function harness(ads:AdService=new MockAdService(),enabled=true){
 const data=new Map<string,string>(),notices:string[]=[];let failing=false,afterWrite=false,unknown=false,readFailure=false;
 const make=()=>new GameSession({storage:{async read(k){if(readFailure){readFailure=false;throw Error('confirmation lost');}return data.get(k)??null;},async write(k,v){if(failing)throw Error('injected');data.set(k,v);if(unknown){unknown=false;readFailure=true;}if(afterWrite){afterWrite=false;throw Error('write callback lost');}},async remove(k){data.delete(k);}},now:()=>1796356800000,random:()=>.3,notify:m=>notices.push(m),events:()=>{},ads,rewardsEnabled:enabled});
 const s=make();await s.load();s.profile!.firstDragCompleted=true;s.profile!.tutorialFirstWins=['L01','L02','L03'];s.profile!.unlockedCardIds=[...CARD_IDS];return {s,make,data,notices,fail:()=>{failing=true;},loseWriteCallback:()=>{afterWrite=true;},loseConfirmation:()=>{unknown=true;}};
}
async function finish(s:GameSession){await s.startFormal();const b=s.match!.battle;b.hasPlayerDispatch=true;b.gameMs=b.deadlineMs!-1;
 b.camps.forEach((c,i)=>{c.owner=i<4?'P':(['E1','E2','E3'] as const)[(i-4)%3]!;c.garrison=20;const w=weaponOf(b,c);c.nextShotAtMs=w?b.deadlineMs!+weaponInterval(w,c.tier):null;});b.factions.forEach(f=>f.nextAiAtMs=b.deadlineMs!+1);s.tick(1);for(let i=0;i<100&&s.busy;i++)await new Promise(r=>setImmediate(r));assert.equal(s.error,'');assert.equal(s.page,'result');assert.equal(s.profile!.rankPoints,30);}
test('default disabled; demo double merit is atomic and idempotent across reload without granting cards or crowns',async()=>{
 assert.equal(REWARD_CONFIG.enabled,false);const disabled=await harness(new MockAdService(),false);await finish(disabled.s);assert.equal(await disabled.s.watchReward('merit-double'),false);assert.equal(disabled.s.profile!.rankPoints,30);
 const h=await harness();await finish(h.s);const before=structuredClone(h.s.profile!);assert.equal(await h.s.watchReward('merit-double'),true);const after=h.s.profile!;assert.equal(after.rankPoints,60);assert.equal(after.highestRankPoints,60);assert.equal(after.latestResult!.rankDeltaApplied,30);assert.equal(after.latestResult!.bonusMerit,30);assert.equal(after.latestResult!.rankPointsAfter,30);
 for(const key of ['unlockedActiveManeuvers','passiveLevels','qualifiedArenaWins','choice','leaderboard','tutorialFirstWins'] as const)assert.deepEqual(after[key],before[key]);assert.equal(await h.s.watchReward('merit-double'),false);validateProfile(after);
 const restored=h.make();await restored.load();assert.equal(await restored.watchReward('merit-double'),false);assert.equal(restored.profile!.rankPoints,60);assert.equal(bonusAvailable(restored.profile!.latestResult),0);
});
test('cancel, unavailable and rejected service grant nothing; no positive merit means no offer',async()=>{
 for(const ads of [new MockAdService('cancelled'),new MockAdService('unavailable'),{mode:'native' as const,async watch():Promise<AdOutcome>{throw Error('ad failed');}}]){const h=await harness(ads);await finish(h.s);const before=structuredClone(h.s.profile);assert.equal(await h.s.watchReward('merit-double'),false);assert.deepEqual(h.s.profile,before);assert.equal(h.s.rewardBusy,false);}
 const h=await harness();assert.equal(await h.s.watchReward('merit-double'),false);for(const r of [null,{modeId:'tutorial',settlementKind:'natural',rankDeltaApplied:30},{modeId:'arena-four',settlementKind:'forfeit',rankDeltaApplied:30},{modeId:'arena-four',settlementKind:'natural',rankDeltaApplied:0}])assert.equal(bonusAvailable(r as any),0);
});
test('duplicate clicks, late completion after new match, failed save and overflow cannot mint rewards',async()=>{
 let complete!:(o:AdOutcome)=>void,calls=0;const h=await harness({mode:'mock',watch(){calls++;return new Promise(r=>complete=r);}});await finish(h.s);const pending=h.s.watchReward('merit-double');assert.equal(await h.s.watchReward('merit-double'),false);assert.equal(calls,1);await h.s.abandonChoice();await h.s.startFormal();complete('completed');assert.equal(await pending,false);assert.equal(h.s.profile!.rankPoints,30);
 const failing=await harness();await finish(failing.s);const before=structuredClone(failing.s.profile);failing.fail();assert.equal(await failing.s.watchReward('merit-double'),false);assert.equal(failing.s.profile!.rankPoints,30);assert.equal(failing.s.profile!.latestResult!.bonusMerit,undefined);assert.deepEqual(failing.s.profile!.choice,before!.choice);assert.equal(failing.s.page,'recovery');
 const full=await harness();await finish(full.s);full.s.profile!.rankPoints=Number.MAX_SAFE_INTEGER;full.s.profile!.highestRankPoints=Number.MAX_SAFE_INTEGER;assert.equal(await full.s.watchReward('merit-double'),false);assert.equal(full.s.profile!.latestResult!.bonusMerit,undefined);
});
test('map demo changes only preparation topology, preserves assets, rejects stale map and active challenge',async()=>{
 const h=await harness();h.s.page='prepare';const fixed=h.s.nextTopology,before=structuredClone(h.s.profile);
 assert.equal(await h.s.watchReward('map-reroll'),false);assert.deepEqual(h.s.nextTopology,fixed);
 h.s.selectMap('radial','random');const seed=h.s.nextTopology.seed;
 assert.equal(await h.s.watchReward('map-reroll'),true);assert.notEqual(h.s.nextTopology.seed,seed);assert.deepEqual(h.s.profile,before);
 const code=h.s.preparationCode()!;h.s.importCampaign(code);assert.equal(await h.s.watchReward('map-reroll'),false);
 let complete!:(o:AdOutcome)=>void;const delayed=await harness({mode:'mock',watch(){return new Promise(r=>complete=r);}});delayed.s.page='prepare';delayed.s.selectMap('radial','random');
 const pending=delayed.s.watchReward('map-reroll');delayed.s.selectMap('pass','random');const chosen=structuredClone(delayed.s.nextTopology);complete('completed');assert.equal(await pending,false);assert.deepEqual(delayed.s.nextTopology,chosen);
});

test('lost write callback confirms exactly once; unknown save outcome recovers the committed bonus without replay',async()=>{
 for(const unknown of [false,true]){const h=await harness();await finish(h.s);if(unknown)h.loseConfirmation();else h.loseWriteCallback();assert.equal(await h.s.watchReward('merit-double'),!unknown);if(unknown){assert.equal(h.s.page,'recovery');assert.equal(h.s.profile!.rankPoints,30);}else assert.equal(h.s.profile!.rankPoints,60);
 const restored=h.make();await restored.load();assert.equal(restored.error,'');assert.equal(restored.profile!.rankPoints,60);assert.equal(restored.profile!.latestResult!.bonusMerit,30);assert.equal(await restored.watchReward('merit-double'),false);validateProfile(restored.profile);}
});
