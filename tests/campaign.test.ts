import test from 'node:test';
import assert from 'node:assert/strict';
import {encodeCampaign,parseCampaign,campaignFromBattle,sameCampaign,type Campaign} from '../src/core/campaign.ts';
import {newBattleReview,observeReview,highlightTags,victoryReason,validReview} from '../src/core/battle-review.ts';
import {createBattle} from '../src/core/battle.ts';
import {battleMap} from '../src/core/maps.ts';
import {TEMPLATE_MAPS} from '../src/core/topology.ts';
import type {BattleResult,BattleEvent} from '../src/core/types.ts';

const sample=():Campaign=>({topology:{version:3,template:'radial',seed:0xffffffff},durationMs:180000,difficulty:'beginner',aiVersion:2,passives:{farming:0,logistics:2,fortification:3}});
const score={atMs:179999,camps:6,troops:123,rank:1,won:true};
// Captured before adding MD4. Each old format must preserve its exact bytes and combat flags.
for(const [rules,plain,scored] of [
  [{},'MD1.3.0.1z141z3.50.2.0.0.2.3.fmxc2q','MD1.3.0.1z141z3.50.2.0.0.2.3.3uvz.6.3f.1.1.1c8l9c7'],
  [{engagementVersion:1},'MD2.1.3.0.1z141z3.50.2.0.0.2.3.10nog76','MD2.1.3.0.1z141z3.50.2.0.0.2.3.3uvz.6.3f.1.1.bry2av'],
  [{engagementVersion:1,tuningVersion:1},'MD3.1.3.0.1z141z3.50.2.0.0.2.3.1o58ref','MD3.1.3.0.1z141z3.50.2.0.0.2.3.3uvz.6.3f.1.1.10exzje'],
] as const)test(`${plain.slice(0,3)} legacy preparation and result codes are byte-stable`,()=>{
  for(const code of [plain,scored]){
    const expected={...sample(),...rules,...(code===scored?{score}:{})};
    assert.deepEqual(parseCampaign(code),expected);
    assert.equal(encodeCampaign(expected),code);
  }
});
const current=():Campaign=>({...sample(),engagementVersion:1,tuningVersion:1});
test('MD4 encodes each map option independently and together, with and without a score',()=>{
  for(const options of [{themeId:1},{specialNeutralCityId:65535},{affixIds:[2,1]},
    {themeId:65535,specialNeutralCityId:17,affixIds:[1,2,3,4,5,6,7,65535]}]){
    for(const scored of [false,true]){
      const c=current();Object.assign(c.topology,options);if(scored)c.score=score;
      const raw=encodeCampaign(c);assert.match(raw,/^MD4\./);
      const parsed=parseCampaign('同图挑战\n战役令：'+raw)!;
      assert.deepEqual(parsed,c);assert.equal(encodeCampaign(parsed),raw);
      assert.equal(parseCampaign(raw.replace('MD4.1.','MD4.1.1.')),null);
    }
  }
});
test('MD4 rejects unsupported metadata, downgrade attempts and checksummed malformed payloads',()=>{
  for(const options of [{themeId:0},{themeId:'snow'},{specialNeutralCityId:65536},{affixIds:[]},{affixIds:[0]},
    {affixIds:[1,1]},{affixIds:[1.5]},{affixIds:[1,2,3,4,5,6,7,8,9]},{extra:1}]){
    const c=current();Object.assign(c.topology,options);assert.throws(()=>encodeCampaign(c),RangeError);
  }
  const old=sample();old.topology.themeId=1;assert.throws(()=>encodeCampaign(old),RangeError);
  old.engagementVersion=1;assert.throws(()=>encodeCampaign(old),RangeError);
  function signed(body:string){
    let h=2166136261;for(const ch of body)h=Math.imul(h^ch.charCodeAt(0),16777619);
    return body+'.'+(h>>>0).toString(36);
  }
  const payload='3.0.1z141z3.50.2.0.0.2.3';
  for(const header of ['MD5.1.1.0.0','MD4.2.1.0.0','MD4.1.0.0.0','MD4.1.01.0.0','MD4.1.1.0.2.1',
    'MD4.1.1ekg.0.0','MD4.1.1.0.2.3.3','MD4.1.0.0.9.1.2.3.4.5.6.7.8.9','MD3.1.1.0.0']){
    assert.equal(parseCampaign(signed(header+'.'+payload)),null,header);
  }
});
for(const version of [1,2,3,4] as const)for(const template of ['radial','pass','poisson'] as const)test(`campaign v${version} ${template}: round trip reproduces all camps, abilities, roads and river`,()=>{
  for(const seed of [0,101,0xffffffff]){
    const c=sample();c.topology={version,template,seed};c.score={atMs:179999,camps:6,troops:123,rank:1,won:true};
    const code=encodeCampaign(c);assert.ok(code.length<150);assert.deepEqual(parseCampaign(code),c);assert.deepEqual(parseCampaign(`同图挑战！\n战役令：${code}`),c);
    const d=parseCampaign(code)!,b=createBattle(TEMPLATE_MAPS[template],{id:'same',topology:c.topology,ruleRevision:'1.8',pace:{version:1,durationMs:c.durationMs},ai:{version:c.aiVersion,difficulty:c.difficulty},passives:c.passives});
    const other=createBattle(TEMPLATE_MAPS[d.topology.template],{id:'same',topology:d.topology,ruleRevision:'1.8',pace:{version:1,durationMs:d.durationMs},ai:{version:d.aiVersion,difficulty:d.difficulty},passives:d.passives});
    assert.deepEqual(other,b);assert.deepEqual(battleMap(other),battleMap(b));assert.ok(sameCampaign(d,b));assert.equal(campaignFromBattle(b)!.topology.seed,seed);
  }
});
test('campaign invalid input, damaged checksum and unsupported ranges never throw or load a map',()=>{
  const code=encodeCampaign(sample());
  for(const value of [null,undefined,{},[],3,'',JSON.stringify(sample()),'MD2'+code.slice(3),code+'.x',code.slice(0,-1)+'!',code.replace('MD1.3','MD1.4'),'战役令：'+code+'\n战役令：'+code,'x'.repeat(1025),`<script>${code}</script>`])assert.equal(parseCampaign(value),null,String(value));
  for(const variant of [{durationMs:179999},{difficulty:'expert'},{aiVersion:3},{topology:{version:3,template:'nope',seed:1}},{passives:{farming:-1,logistics:0,fortification:0}},{score:{atMs:180001,camps:2,troops:20,rank:1,won:true}}])assert.throws(()=>encodeCampaign({...sample(),...variant} as Campaign));
  let seed=12;for(let i=0;i<500;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const at=seed%code.length;const broken=code.slice(0,at)+'!'+code.slice(at+1);assert.equal(parseCampaign(broken),null);}
});
test('code boundaries allow zero seed and max passive level but reject unsafe numeric counts',()=>{
  const c=sample();c.topology.seed=0;c.passives.farming=Number.MAX_SAFE_INTEGER;assert.deepEqual(parseCampaign(encodeCampaign(c)),c);
  c.passives.farming=Number.MAX_SAFE_INTEGER+1;assert.throws(()=>encodeCampaign(c));
});
function result():BattleResult{return {reason:'deadline',playerRank:1,independentWinner:'P',ranks:{P:1,E1:2,E2:3,E3:4},stats:[{faction:'P',camps:4,troops:20,rank:1},{faction:'E1',camps:3,troops:80,rank:2},{faction:'E2',camps:1,troops:4,rank:3},{faction:'E3',camps:0,troops:0,rank:4}],atMs:180000};}
test('weak-over-strong requires a real city-priority win over second place',()=>{
  const r=result();assert.equal(highlightTags(r)[0]!.title,'以弱胜强');assert.match(victoryReason(r),/4 城领先/);
  r.stats[1]!.troops=10;assert.ok(!highlightTags(r).some(t=>t.title==='以弱胜强'));r.stats[1]!.camps=4;assert.match(victoryReason(r),/总兵力胜出/);
  r.independentWinner=null;r.stats[1]!.rank=1;assert.match(victoryReason(r),/并列第一/);assert.ok(!highlightTags(r).some(t=>t.title==='独占鳌头'));
});
test('review tracks expansion then loss to one city, actual six-strategy use and event deduplication',()=>{
  const b=createBattle('A01',{id:'review'}),before=structuredClone(b),review=newBattleReview(b),owners=new Map(b.camps.map(c=>[c.id,c.owner]));
  const events:BattleEvent[]=[{id:1,atMs:100,type:'capture',targetId:'A01-N4',faction:'P'},{id:2,atMs:200,type:'capture',targetId:'A01-N4',faction:'E1'}];
  const kinds=['mobilize','supply','feint','barrage','rampart','march'] as const;for(let i=0;i<12;i++)events.push({id:i+3,atMs:300+i,type:kinds[i%6]==='march'?'dispatch':'card',reason:kinds[i%6],faction:'P'});
  observeReview(review,owners,events);const saved=structuredClone(review);observeReview(review,owners,events);assert.deepEqual(review,saved);assert.deepEqual(b,before);assert.equal(review.casts,12);assert.equal(review.oneCampAfterExpansion,true);assert.ok(validReview(review));
  const r=result();r.stats[1]!.troops=10;assert.deepEqual(highlightTags(r,review).map(t=>t.title),['百战余生','谋略大师']);
});
test('starting at one city and losing before expansion is not a comeback; old reports do not invent history',()=>{
  const b=createBattle('A01',{id:'new'}),review=newBattleReview(b);assert.equal(review.oneCampAfterExpansion,false);assert.ok(!highlightTags(result()).some(t=>t.title==='百战余生'));
  const r=result();r.reason='last-camp';r.atMs=179999;assert.ok(highlightTags(r).some(t=>t.title==='闪电破局'));r.atMs=180000;assert.ok(!highlightTags(r).some(t=>t.title==='闪电破局'));
  r.independentWinner='E1';r.playerRank=4;r.stats[0]!.camps=0;assert.equal(highlightTags(r,review)[0]!.title,'战至最后');
});
