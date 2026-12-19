import test from 'node:test';
import assert from 'node:assert/strict';
import {installWeeklyBoard,weeklyRows} from '../src/platform/wechat-open-data.ts';
import {wechatLeaderboard,WEEKLY_KEY} from '../src/platform/wechat-leaderboard.ts';
import {BattleFeedback,feedbackPort} from '../src/platform/feedback.ts';
const weekId='2026-12-14',score={weekId,modeId:'arena-four',rulesetId:'tc-v1',wins:2,rankPoints:88};
const best={rank:1,won:true,camps:4,troops:23,atMs:90000};
const row=(nickname:string,patch={})=>({nickname,KVDataList:[{key:WEEKLY_KEY,value:JSON.stringify({...score,...patch})}]});
test('only this week and mode are shown, sorted by wins then best result',()=>{
 const list=weeklyRows([row('old',{weekId:'2026-12-07'}),row('wrong',{modeId:'training'}),row('bad',{wins:-1}),
   row('malformed',{best:{rank:0}}),row('first',{wins:5}),row('fourth'),row('third',{best}),row('second',{best:{...best,camps:5}})],weekId);
 assert.deepEqual(list.map(r=>r.name),['first','second','third','fourth']);
});
test('shared board paginates, refreshes and ignores stale cloud reads and image callbacks',async()=>{
 let receive,uploaded,avatar;const reads=[],labels=[],images=[];
 const ctx=new Proxy({fillText:t=>labels.push(t),drawImage:()=>images.push(1),clearRect:()=>labels.length=0},{get:(t,k)=>t[k]??(()=>{})});
 const canvas={width:1,height:1,getContext:()=>ctx};
 installWeeklyBoard({getSharedCanvas:()=>canvas,onMessage(fn){receive=fn;},createImage(){avatar={};return avatar;},getFriendCloudStorage(req){reads.push(req);}});
 const provider=wechatLeaderboard({getOpenDataContext:()=>({canvas,postMessage:m=>receive(m)}),
   setUserCloudStorage(req){uploaded=JSON.parse(req.KVDataList[0].value);req.success();}});
 const step=action=>provider.board!(weekId,action);
 assert.equal(step('open'),canvas);assert.deepEqual(reads[0].keyList,[WEEKLY_KEY]);
 assert.equal(uploaded,undefined);
 const data=Array.from({length:6},(_,i)=>row('row'+i));data[0].avatarUrl='https://example.invalid/avatar';
 reads[0].success({data});assert.ok(labels.includes('row0'));assert.ok(!labels.includes('row5'));
 step('next');avatar.onload();assert.equal(images.length,0);assert.ok(labels.includes('row5'));
 step('previous');avatar.onload();assert.equal(images.length,1);
 assert.ok(await provider.report!({...score,best:{...best,private:'skip'}}));assert.deepEqual(uploaded,{...score,best});
 step('open');reads[2].fail();reads[1].success({data});assert.ok(labels.includes('读取失败，请点刷新重试'));
 step('open');step('close');reads[3].success({data});assert.deepEqual(labels,[]);
});
test('native feedback distinguishes upgrade, capture and combo and ignores duplicates and disabled mode',()=>{
 let now=0,enabled=true;const calls=[];
 const feedback=new BattleFeedback(feedbackPort({enabled:()=>enabled,now:()=>now,vibrate:type=>calls.push(type)}));
 for(const [i,type] of ['upgrade','capture','card','capture'].entries()){
   enabled=i!==3;const e={id:i+1,type,atMs:now,faction:'P',...(i===2?{combo:'raid'}:{})};
   feedback.consume([e,e],'match',1);now+=1000;
 }
 assert.deepEqual(calls,['light','medium','heavy']);
});
