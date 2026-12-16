import test from 'node:test';
import assert from 'node:assert/strict';
import {GameSession} from '../src/app/session.ts';
import {validateProfile} from '../src/app/validation.ts';
import {dailyCode,encodeCampaign,parseCampaign,parseInvitation,sameCampaign,scoreOf} from '../src/core/campaign.ts';
import {dailyChallenge} from '../src/core/daily.ts';
import {BASE_ACTIVE_IDS,emptyPassives} from '../src/core/config.ts';
import {syncUnlocks} from '../src/core/progress.ts';
import {factionOf} from '../src/core/battle.ts';
import {neighbors} from '../src/core/maps.ts';
import {advanceSimulation} from '../src/core/ai.ts';
import {reportPayload,shareText} from '../src/platform/sharing.ts';

const midnight=Date.parse('2026-12-17T00:00:00+08:00');
async function setup(veteran=false){
  const slots=new Map<string,string>(),notices:string[]=[];
  let now=midnight-100;
  const make=()=>new GameSession({storage:{
    async read(k){return slots.get(k)??null;},async write(k,v){slots.set(k,v);},async remove(k){slots.delete(k);}
  },now:()=>now,random:()=>.25,notify:m=>notices.push(m),events(){}});
  const s=make();await s.load();
  const p=s.profile!;p.tutorialFirstWins=['L01','L02','L03'];p.firstDragCompleted=true;
  if(veteran){
    p.rankPoints=p.highestRankPoints=1000;p.passiveLevels.logistics=3;p.extraPassiveLevels.stratagem=3;
    p.strategyLoadout=['recall','ambush',...BASE_ACTIVE_IDS.slice(2)];
  }
  syncUnlocks(p);validateProfile(p);s.page='prepare';
  return {s,make,notices,nextDay(){now=midnight;}};
}
async function dispatch(s:GameSession){
  const b=s.match!.battle,sourceId=b.camps.find(c=>c.owner==='P')!.id;
  assert.ok(await s.action({kind:'dispatch',sourceId,targetId:neighbors(b,sourceId)[0]!}),s.error);
}
async function finish(s:GameSession){
  for(let i=0;i<1100&&s.match;i++){
    s.tick(250);
    while(s.busy)await new Promise(resolve=>setImmediate(resolve));
    assert.equal(s.error,'');
  }
  assert.equal(s.page,'result');validateProfile(s.profile);
  return s.profile!.latestResult!;
}
test('fair challenge uses one opening across unlocks, weekly levels and time slices; reload keeps it',async()=>{
  const h=await setup(true),s=h.s,friend=(await setup()).s;
  s.selectMap('pass','random');s.selectDuration(240000);s.selectDifficulty('elite');
  const ordinary=s.preparationCode()!,personal=s.strategyLoadout;
  s.toggleFairChallenge();
  const code=s.preparationShareCode()!,fair=parseCampaign(code)!;
  assert.match(code,/^MF1\./);assert.ok(fair.fair);assert.equal(fair.score,undefined);
  assert.equal(fair.durationMs,240000);assert.equal(fair.difficulty,'elite');
  assert.deepEqual(fair.topology,parseCampaign(ordinary)!.topology);
  assert.deepEqual(s.strategyLoadout,BASE_ACTIVE_IDS);assert.equal(await s.selectStrategies(personal),false);
  assert.deepEqual(s.profile!.strategyLoadout,personal);
  assert.ok(friend.receiveChallenge(code));assert.ok(await friend.acceptChallenge(code));
  assert.ok(await s.startFormal(),s.error);
  assert.deepEqual(s.match!.battle,friend.match!.battle);
  assert.deepEqual(factionOf(s.match!.battle,'P')!.passives,emptyPassives());
  assert.ok(sameCampaign(fair,s.match!.battle));
  await dispatch(s);await dispatch(friend);
  const one=s.match!.battle,split=friend.match!.battle;
  const events=advanceSimulation(one,15000);
  assert.deepEqual([...advanceSimulation(split,3471),...advanceSimulation(split,15000)],events);
  assert.deepEqual(one,split);
  await s.suspend();const restored=h.make();await restored.load();
  assert.equal(restored.match!.challengeCode,code);assert.ok(sameCampaign(fair,restored.match!.battle));
  for(const field of ['layers','cards']){
    const copy=structuredClone(restored.profile!),player=factionOf(copy.activeMatch!.battle,'P')!;
    if(field==='layers')player.passives.logistics=1;else player.orders!.equipped[0]='recall';
    assert.throws(()=>validateProfile(copy),/挑战地图与快照/);
  }
});
test('fair receipts use only local results and never attach to a regular rematch',async()=>{
  const {s}=await setup(true);s.toggleFairChallenge();
  const code=s.preparationCode()!;assert.ok(await s.startFormal());await dispatch(s);
  const r=await finish(s),own=parseCampaign(r.campaignCode)!;
  assert.equal(r.challengeCode,code);assert.equal(own.fair,true);assert.deepEqual(own.score,scoreOf(r.result!));
  assert.equal(s.profile!.weekBest,undefined);assert.equal(s.profile!.passiveLevels.logistics,3);
  assert.equal(s.profile!.extraPassiveLevels.stratagem,3);
  const wrong=structuredClone(s.profile!);
  wrong.latestResult!.campaignCode=encodeCampaign({...own,fair:undefined});
  assert.throws(()=>validateProfile(wrong),/挑战战报配置/);
  const other=(await setup()).s;
  assert.ok(other.importCampaign(shareText(reportPayload(r,s.today,true)!)));
  assert.equal(other.preparationShareCode(),code);
  if(s.profile!.choice?.state==='pending')await s.claim(s.profile!.choice.candidateIds[0]!);
  else await s.acknowledge();
  s.page='prepare';assert.ok(s.importCampaign(code));assert.equal(s.preparationShareCode(),r.campaignCode);
  s.toggleFairChallenge();const regular=parseCampaign(s.preparationShareCode())!;
  assert.equal(regular.fair,undefined);assert.equal(regular.score,undefined);
  assert.deepEqual(s.strategyLoadout,s.profile!.strategyLoadout);assert.ok(regular.passives.logistics>=3);
  s.toggleFairChallenge();s.selectDifficulty('normal');assert.equal(s.challenge,null);
});
test('fair codes reject unsupported revisions, corrupted inputs and weekly bonuses',async()=>{
  const {s}=await setup();s.toggleFairChallenge();
  const code=s.preparationCode()!,c=parseCampaign(code)!;
  for(const value of [code+'x',code.replace('MF1','MF2'),code+'\n战役令：bad\n战役令：'+code]){
    assert.equal(s.receiveChallenge(value),false);assert.equal(s.challengeInvitation,null);
  }
  for(const field of ['farming','stratagem'])assert.throws(()=>encodeCampaign({...c,passives:{...c.passives,[field]:1}}),RangeError);
});
test('daily reports open that day with the real affix, no comparison or transferred bonuses',async()=>{
  const {s,nextDay}=await setup();s.selectDaily();assert.ok(await s.startFormal());await dispatch(s);
  const r=await finish(s),payload=reportPayload(r,s.today,true)!;
  assert.equal(r.campaignCode,undefined);assert.equal(payload.code,dailyCode(s.today));
  assert.equal(parseCampaign(payload.code),null);assert.equal(reportPayload(r,s.today,false)?.code,undefined);
  const receiver=(await setup(true)).s,day=dailyChallenge(s.today);
  assert.ok(receiver.receiveChallenge(shareText(payload)));assert.ok(await receiver.acceptChallenge(payload.code!));
  assert.deepEqual(receiver.match!.battle.topology,day.topology);
  assert.equal(receiver.match!.battle.dailyAffix,day.affix);assert.equal(receiver.match!.challengeCode,undefined);
  assert.equal(factionOf(receiver.match!.battle,'P')!.passives.logistics,3);
  nextDay();assert.equal(reportPayload(r,s.today,true),null);
});
test('expired, future, damaged and stale daily invitations cannot launch or redirect a game',async()=>{
  for(const phase of ['received','saved','prepared','saving']){
    const {s,nextDay,notices}=await setup(),code=dailyCode(s.today),before=structuredClone(s.profile);
    for(const bad of [dailyCode('2026-12-17'),code+'x',code.replace(s.today,'2026-02-30'),code.replace(dailyChallenge(s.today).affix,'bad')]){
      assert.equal(s.receiveChallenge(bad),false);
    }
    assert.equal(parseInvitation('战役令：'+code+'\n战役令：'+code),null);
    assert.ok(s.receiveChallenge(code));
    if(phase==='saved')s.keepChallenge(code);
    if(phase==='prepared'||phase==='saving'){s.keepChallenge(code);assert.ok(await s.continueChallenge());}
    const pending=phase==='saving'?s.startFormal():null;
    nextDay();
    const ok=await (pending??(phase==='prepared'?s.startFormal():phase==='saved'?s.continueChallenge():s.acceptChallenge(code)));
    assert.equal(ok,false,phase);assert.equal(s.match,null);assert.deepEqual(s.profile,before);
    assert.match(notices.at(-1)!,/过期|当天|更新/);assert.equal(s.deferredChallenge,null);
    assert.equal(s.importCampaign(code),false);
  }
});

test('a daily invite cannot start a regular match while a reward is pending',async()=>{
  const {s}=await setup(),code=dailyCode(s.today);
  s.rewardBusy=true;
  assert.ok(s.receiveChallenge(code));assert.equal(await s.acceptChallenge(code),false);
  assert.equal(s.match,null);assert.equal(s.deferredChallenge,code);
  s.rewardBusy=false;assert.ok(await s.continueChallenge());assert.equal(s.mapMode,'daily');
});
