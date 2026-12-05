import test from 'node:test';
import assert from 'node:assert/strict';
import {GameSession} from '../src/app/session.ts';
import {CARD_IDS} from '../src/core/progress.ts';
import {encodeCampaign,parseCampaign,campaignFromBattle} from '../src/core/campaign.ts';
import {validateProfile} from '../src/app/validation.ts';
const code=()=>encodeCampaign({topology:{version:2,template:'pass',seed:321},durationMs:240000,difficulty:'normal',aiVersion:2,passives:{farming:9,logistics:8,fortification:7},score:{atMs:200000,camps:5,troops:75,rank:1,won:true}});
async function harness(){
  const data=new Map<string,string>(),notices:string[]=[];let fail=false;
  const make=()=>new GameSession({storage:{async read(k){return data.get(k)??null;},async write(k,v){if(fail)throw Error('injected');data.set(k,v);},async remove(k){data.delete(k);}},now:()=>1796263200000,random:()=>.3,notify:m=>notices.push(m),events:()=>{}});
  const s=make();await s.load();s.profile!.tutorialFirstWins=['L01','L02','L03'];s.profile!.firstDragCompleted=true;s.profile!.unlockedCardIds=[...CARD_IDS];
  return {s,make,notices,fail:()=>{fail=true;}};
}
async function idle(s:GameSession){for(let i=0;i<100&&s.busy;i++)await new Promise(r=>setImmediate(r));assert.equal(s.busy,0);}
test('imported campaign preserves old topology version, match conditions and saved comparison through reload',async()=>{
  const h=await harness();assert.ok(h.s.importCampaign(code()));assert.equal(h.s.page,'prepare');assert.equal(h.s.nextTopology.version,2);assert.equal(h.s.matchDuration,240000);assert.equal(h.s.aiDifficulty,'normal');
  assert.ok(await h.s.startFormal());const b=h.s.match!.battle;assert.deepEqual(b.topology,parseCampaign(code())!.topology);assert.deepEqual(b.factions[0]!.passives,{farming:0,logistics:0,fortification:0},'shared numbers never grant assets');
  assert.equal(h.s.match!.challengeCode,code());assert.ok(await h.s.action({kind:'card',cardId:'rampart',targetId:b.camps.find(c=>c.owner==='P')!.id}));assert.equal(h.s.match!.review!.casts,1);await h.s.pause();
  const restored=h.make();await restored.load();assert.equal(restored.page,'pause');assert.equal(restored.match!.challengeCode,code());assert.equal(restored.match!.review!.casts,1);validateProfile(restored.profile);
  await restored.resume();restored.match!.battle.gameMs=239999;for(const f of restored.match!.battle.factions)f.nextAiAtMs=240001;restored.tick(1);await idle(restored);
  const r=restored.profile!.latestResult!;assert.equal(restored.match,null);assert.equal(r.challengeCode,code());assert.equal(r.review!.casts,1);assert.equal(parseCampaign(r.campaignCode)!.score!.atMs,240000);validateProfile(restored.profile);
});
test('copy before departure matches the exact new map; invalid imports and active-game links do not replace play',async()=>{
  const h=await harness();h.s.selectMap('poisson','random');const copied=h.s.preparationCode()!;assert.equal(h.s.preparationCode(),copied);assert.equal(h.s.importCampaign('broken'),false);assert.equal(h.s.preparationCode(),copied);
  const profile=structuredClone(h.s.profile);assert.equal(await h.s.start('A03',false,h.s.nextTopology,undefined,true,'broken'),false);assert.equal(await h.s.start('A03',false,h.s.nextTopology,undefined,true,code()),false);assert.deepEqual(h.s.profile,profile);assert.equal(h.s.error,'');
  await h.s.startFormal();assert.deepEqual(campaignFromBattle(h.s.match!.battle),parseCampaign(copied));const before=structuredClone(h.s.match);
  assert.ok(h.s.importCampaign(code()));assert.deepEqual(h.s.match,before);assert.equal(h.s.deferredChallenge,code());
});
test('changing imported settings exits comparison; failed action does not count a cast',async()=>{
  const h=await harness();h.s.importCampaign(code());h.s.selectDuration(180000);assert.equal(h.s.challenge,null);await h.s.startFormal();assert.equal(h.s.match!.challengeCode,undefined);
  const p=h.s.match!.battle.camps.find(c=>c.owner==='P')!;assert.equal(await h.s.action({kind:'card',cardId:'feint',targetId:p.id}),false);assert.equal(h.s.match!.review!.casts,0);
  h.fail();assert.equal(await h.s.action({kind:'card',cardId:'rampart',targetId:p.id}),false);assert.equal(h.s.match!.review!.casts,0);
});
test('old snapshots without review remain valid, malformed new summaries are rejected, forfeiting challenge stays valid',async()=>{
  const h=await harness();h.s.importCampaign(code());await h.s.startFormal();const p=structuredClone(h.s.profile!);delete p.activeMatch!.review;delete p.activeMatch!.challengeCode;validateProfile(p);
  p.activeMatch!.review={version:1,lastEventId:999,peakCamps:1,casts:0,kinds:[],oneCampAfterExpansion:false};assert.throws(()=>validateProfile(p));
  await h.s.forfeit();assert.equal(h.s.match,null);assert.equal(h.s.profile!.latestResult!.settlementKind,'forfeit');validateProfile(h.s.profile);
});
