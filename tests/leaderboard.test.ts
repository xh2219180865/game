import test from 'node:test';
import assert from 'node:assert/strict';
import {setImmediate as flush} from 'node:timers/promises';
import {GameSession} from '../src/app/session.ts';
import {weaponOf,weaponInterval} from '../src/core/city-abilities.ts';
import {CARD_IDS,TIERED_MERIT,nextWeekAt} from '../src/core/progress.ts';
import {localLeaderboard,type LeaderboardProvider,type WeeklyScore} from '../src/platform/leaderboard.ts';
import {wechatLeaderboard,type WechatLeaderboardApi} from '../src/platform/wechat-leaderboard.ts';

const key='territory_weekly_v1';
const score={weekId:'2026-12-07',wins:7,rankPoints:310};
type Request=Parameters<NonNullable<WechatLeaderboardApi['setUserCloudStorage']>>[0];

async function setup(leaderboard?:LeaderboardProvider){
  let now=Date.parse('2026-12-13T23:59:00+08:00'),failWrites=false;
  const slots=new Map<string,string>();
  const s=new GameSession({leaderboard,storage:{
    async read(k){return slots.get(k)??null;},
    async write(k,v){if(failWrites)throw Error('storage unavailable');slots.set(k,v);},
    async remove(k){slots.delete(k);},
  },now:()=>now,random:()=>.3,notify(){},events(){}});
  await s.load();
  Object.assign(s.profile!,{firstDragCompleted:true,tutorialFirstWins:['L01','L02','L03'],unlockedCardIds:[...CARD_IDS]});
  return {s,nextWeek(){now=nextWeekAt(s.profile!.weekId);},failSave(){failWrites=true;}};
}

async function finish(s:GameSession,winner:'P'|'E1'){
  assert.ok(await s.startFormal(),s.error);
  const b=s.match!.battle,deadline=b.deadlineMs!;
  b.hasPlayerDispatch=true;b.gameMs=deadline-1;
  const others=[winner==='P'?'E1':'P','E2','E3'] as const;
  b.camps.forEach((c,i)=>{
    c.owner=i<4?winner:others[(i-4)%3]!;
    c.garrison=20;
    const weapon=weaponOf(b,c);
    c.nextShotAtMs=weapon?deadline+weaponInterval(weapon,c.tier):null;
  });
  for(const f of b.factions)f.nextAiAtMs=deadline+1;
  s.tick(1);await flush();
  assert.equal(s.error,'');assert.equal(s.page,'result');
  assert.equal(s.profile!.latestResult!.result!.playerRank,winner==='P'?1:2);
}

test('browser and unsupported WeChat runtimes keep honest local scores without an upload action',async()=>{
  let writes=0;
  const write=()=>{writes++;};
  const incomplete:WechatLeaderboardApi[]=[
    {},{setUserCloudStorage:write},{getOpenDataContext:()=>({postMessage(){}})},
    {getOpenDataContext(){throw Error('unavailable');},setUserCloudStorage:write},
    {getOpenDataContext:()=>({} as ReturnType<NonNullable<WechatLeaderboardApi['getOpenDataContext']>>),setUserCloudStorage:write},
  ];
  for(const provider of [undefined,...incomplete.map(wechatLeaderboard)]){
    const {s}=await setup(provider);
    Object.assign(s.profile!,{qualifiedArenaWins:score.wins,rankPoints:score.rankPoints,highestRankPoints:999});
    assert.deepEqual(s.leaderboard.read(s.profile!),{...score,hint:'好友榜暂未开放 · 战绩保存在本机'});
    assert.equal(s.leaderboard.report,undefined);
    assert.equal(await s.setLeaderboardSync(true),false);
  }
  assert.equal(writes,0);
});

test('WeChat sends only the local weekly score and notifies the open domain after storage confirms it',async()=>{
  const requests:Request[]=[],messages:unknown[]=[];
  const provider=wechatLeaderboard({
    getOpenDataContext:()=>({postMessage:m=>messages.push(m)}),
    setUserCloudStorage(r){requests.push(r);},
  });
  const input={...score,challengeCode:'private',highestRankPoints:999};
  const pending=provider.report!(input);
  assert.deepEqual(messages,[]);
  assert.equal(requests.length,1);
  const request=requests[0]!;
  assert.equal(request.KVDataList.length,1);
  const item=request.KVDataList[0]!;
  assert.equal(item.key,key);
  assert.deepEqual(JSON.parse(item.value),{...score,rulesetId:'tc-v1',modeId:'arena-four'});
  request.success();
  assert.equal(await pending,true);
  assert.deepEqual(messages,[{type:'weekly-score-updated',key,weekId:score.weekId}]);
});

test('WeChat handles thrown and asynchronous failures separately from display errors',async()=>{
  let posts=0;
  const getOpenDataContext=()=>({postMessage(){posts++;throw Error('display unavailable');}});
  for(const write of [()=>{throw Error('storage unavailable');},(r:Request)=>queueMicrotask(r.fail),async()=>{throw Error('rejected');}]){
    const provider=wechatLeaderboard({getOpenDataContext,setUserCloudStorage:write});
    assert.equal(await provider.report!(score),false);
  }
  assert.equal(posts,0);
  const provider=wechatLeaderboard({getOpenDataContext,setUserCloudStorage:r=>r.success()});
  assert.equal(await provider.report!(score),true);
  assert.equal(posts,1);
});

test('only opted-in, committed results report weekly wins and current merit, including merit-only changes',async()=>{
  const sent:WeeklyScore[]=[];
  const provider={...localLeaderboard,async report(value:WeeklyScore){sent.push(value);return true;}};
  const {s}=await setup(provider),{weekId}=s.profile!;
  s.refreshLeaderboard();
  assert.equal(s.profile!.leaderboard.optedIn,false);
  assert.equal(sent.length,0);
  assert.ok(await s.setLeaderboardSync(true));
  await finish(s,'P');await s.abandonChoice();
  await finish(s,'E1');
  assert.deepEqual(sent,[
    {weekId,wins:0,rankPoints:0},
    {weekId,wins:1,rankPoints:TIERED_MERIT.champion},
    {weekId,wins:1,rankPoints:TIERED_MERIT.champion+TIERED_MERIT.second},
  ]);
  assert.ok(await s.setLeaderboardSync(false));
  await s.acknowledge();await finish(s,'P');s.refreshLeaderboard();
  assert.equal(s.profile!.qualifiedArenaWins,2);
  assert.equal(sent.length,3);
  const blocked=await setup(provider);blocked.failSave();
  assert.equal(await blocked.s.setLeaderboardSync(true),false);
  assert.equal(blocked.s.page,'recovery');assert.equal(sent.length,3);
});

test('failed sync can retry without blocking a result, duplicating a request or reopening a closed preference',async()=>{
  const requests:Request[]=[];
  const {s}=await setup(wechatLeaderboard({
    getOpenDataContext:()=>({postMessage(){}}),
    setUserCloudStorage(r){requests.push(r);},
  }));
  assert.ok(await s.setLeaderboardSync(true));
  requests[0]!.success();await flush();
  await finish(s,'P');
  assert.equal(s.profile!.leaderboard.syncStatus,'pending');
  requests[1]!.fail();await flush();
  assert.equal(s.profile!.leaderboard.syncStatus,'error');
  assert.equal(s.profile!.leaderboard.pendingWins,1);
  assert.equal(s.page,'result');assert.equal(s.error,'');
  s.refreshLeaderboard();s.refreshLeaderboard();
  assert.equal(requests.length,3);
  assert.deepEqual(requests[2]!.KVDataList,requests[1]!.KVDataList);
  requests[2]!.success();await flush();s.refreshLeaderboard();
  assert.equal(s.profile!.leaderboard.syncStatus,'synced');
  assert.equal(s.profile!.leaderboard.pendingWins,null);
  assert.equal(requests.length,3);
  await s.abandonChoice();await finish(s,'P');
  assert.ok(await s.setLeaderboardSync(false));
  requests[3]!.success();await flush();
  assert.equal(s.profile!.leaderboard.syncStatus,'off');
  assert.equal(requests.length,4);
});

test('an open local weekly page rolls over without navigating away or polling the cloud',async()=>{
  const {s,nextWeek}=await setup();
  s.page='leaderboard';s.profile!.qualifiedArenaWins=2;
  nextWeek();s.tick(16);await flush();
  assert.equal(s.profile!.weekId,'2026-12-14');assert.equal(s.profile!.qualifiedArenaWins,0);
  assert.equal(s.page,'leaderboard');assert.equal(s.error,'');
});
test('a late prior-week success cannot acknowledge the next week or replace its queued score',async()=>{
  const pending:{score:WeeklyScore;finish:(ok:boolean)=>void}[]=[];
  const {s,nextWeek}=await setup({...localLeaderboard,report:score=>new Promise(finish=>pending.push({score,finish}))});
  s.profile!.qualifiedArenaWins=2;
  assert.ok(await s.setLeaderboardSync(true));
  assert.equal(pending[0]!.score.wins,2);
  nextWeek();s.refreshLeaderboard();await flush();
  assert.equal(s.profile!.weekId,'2026-12-14');
  assert.equal(pending.length,1);
  pending[0]!.finish(true);await flush();
  assert.equal(s.profile!.leaderboard.syncStatus,'pending');
  assert.equal(s.profile!.leaderboard.lastSuccessAt,null);
  assert.deepEqual(pending[1]!.score,{weekId:'2026-12-14',wins:0,rankPoints:s.profile!.rankPoints});
  pending[1]!.finish(true);await flush();
  assert.equal(s.profile!.leaderboard.syncStatus,'synced');
  assert.equal(pending.length,2);
});
