import test from 'node:test';
import assert from 'node:assert/strict';
import {GameSession} from '../src/app/session.ts';
import {validateProfile} from '../src/app/validation.ts';
import {advanceBattle} from '../src/core/battle.ts';
import {bonusAvailable} from '../src/core/cosmetics.ts';
import {neighbors} from '../src/core/maps.ts';
import {CARD_IDS,FIRST_RANDOM_MERIT,settleMatch,TIERED_MERIT} from '../src/core/progress.ts';
import {mapTheme} from '../src/core/topology.ts';
import {MockAdService,REWARD_CONFIG} from '../src/platform/ads.ts';
import {GameView} from '../src/render/game.ts';
import {canvasRecorder} from './canvas-recorder.ts';

async function setup(enabled=true,seed=12){
  const data=new Map<string,string>();
  let now=Date.parse('2026-12-12T23:50:00+08:00'),fail=false;
  const make=()=>new GameSession({storage:{async read(k){return data.get(k)??null;},async write(k,v){
    if(fail)throw Error('failed write');data.set(k,v);
  },async remove(k){data.delete(k);}},now:()=>now,random:()=>seed/2**32,events(){},notify(){},ads:new MockAdService(),rewardsEnabled:enabled});
  const s=make();await s.load();
  Object.assign(s.profile!,{firstDragCompleted:true,tutorialFirstWins:['L01','L02','L03'],unlockedCardIds:[...CARD_IDS]});
  s.profile!.conquest!.inherited=2;
  s.page='prepare';s.selectMap('pass','random');
  return {s,make,tomorrow(){now+=600000;},fail(){fail=true;}};
}

function view(s:GameSession,width=390,height=844){
  const d=canvasRecorder(),v=new GameView(d.ctx,s);
  v.viewport={width,height,top:width===390?47:16,bottom:width===390?34:12};v.draw(0);
  assert.equal(d.depth(),0);
  return {v,texts:d.texts.filter(t=>t.visible)};
}

async function dispatch(s:GameSession){
  const b=s.match!.battle;
  const sourceId=b.mapId+'-P1',targetId=neighbors(b,sourceId)[0]!;
  assert.ok(await s.action({kind:'dispatch',sourceId,targetId}),s.error);
  advanceBattle(s.match!.battle,12000);
  assert.ok(s.match!.battle.hasPlayerDispatch);
}

async function finish(s:GameSession,tie=false){
  const b=s.match!.battle;
  for(const f of b.factions)f.nextAiAtMs=b.deadlineMs!+1;
  advanceBattle(b,b.deadlineMs!-1);
  if(tie)for(const c of b.camps){
    if(c.id.endsWith('-N1'))c.owner=null;
    if(c.owner)c.garrison=20;
  }
  s.tick(1);
  while(s.busy)await new Promise(resolve=>setImmediate(resolve));
  assert.equal(s.error,'');assert.equal(s.page,'result');
  validateProfile(s.profile);
  return s.profile!.latestResult!;
}

test('wind and actual town or scout stay visible below the miniature, with an accessible label',async()=>{
  for(const seed of [12,26,5,3]){
    const {s}=await setup(false,seed);
    for(const [w,h] of [[390,844],[320,568],[280,508]] as const){
      const {v,texts}=view(s,w,h),wind=texts.find(t=>t.text.startsWith('风向'))!;
      assert.ok(wind&&wind.left>=0&&wind.right<=w&&wind.text.includes(mapTheme(seed).name));
      const atlas=v.regions.find(r=>r.id==='prepare-atlas')!,preview=v.regions.find(r=>r.id==='map-preview')!;
      assert.ok(wind.y-wind.size/2>=preview.y+preview.h&&atlas.label.includes(mapTheme(seed).name));
      assert.equal(wind.text.includes('含 2 级重镇'),seed===12);
      assert.equal(wind.text.includes('4 兵骑哨'),seed===26);
      assert.ok(!texts.some(t=>t.text.includes('今日首图')));
      if(w===390){
        assert.equal(v.regions.filter(r=>r.id.startsWith('equipped-')).length,6);
        v.regions.find(r=>r.id==='prepare-deck')!.run();v.draw(1);
        assert.equal(v.regions.filter(r=>r.id.startsWith('reserve-')).length,2);
      }
    }
    const code=s.preparationCode()!;
    s.selectMap('pass','preset');assert.ok(!view(s).texts.some(t=>t.text.startsWith('风向')));
    assert.ok(s.importCampaign(code));
    assert.ok(view(s).texts.some(t=>t.text.includes(mapTheme(seed).name)));
    assert.ok(s.rerollMap());assert.ok(view(s).texts.some(t=>t.text.includes(mapTheme(s.nextTopology.seed).name)));
  }
});

test('first draw survives pause and reload, adds merit once and cannot be doubled by ads',async()=>{
  const h=await setup(),{s}=h;
  assert.ok(view(s).texts.some(t=>t.text.includes('今日首图')));
  const before=structuredClone(s.formalPreview.camps);
  s.selectDifficulty('normal');assert.ok(s.firstRandomAvailable);
  assert.ok(await s.startFormal(),s.error);
  assert.deepEqual(s.match!.battle.camps,before);
  await dispatch(s);await s.pause();
  const restored=h.make();await restored.load();assert.equal(restored.match!.firstRandom,true);
  await restored.resume();const r=await finish(restored);
  assert.equal(r.firstRandomMerit,FIRST_RANDOM_MERIT);
  assert.equal(r.rankDeltaApplied,TIERED_MERIT.champion+FIRST_RANDOM_MERIT);
  assert.equal(restored.profile!.rankPoints,r.rankDeltaApplied);
  assert.ok(view(restored).texts.some(t=>t.text==='含随机首图军功 +5'));
  assert.equal(bonusAvailable(r),TIERED_MERIT.champion);
  assert.ok(await restored.watchReward('merit-double'));
  assert.equal(restored.profile!.rankPoints,TIERED_MERIT.champion*2+FIRST_RANDOM_MERIT);
  const second=h.make();await second.load();assert.equal(second.error,'');
  assert.equal(settleMatch(second.profile!,r.matchId,r.settledAt,'natural',()=>0).matchId,r.matchId);
  assert.equal(second.profile!.rankPoints,TIERED_MERIT.champion*2+FIRST_RANDOM_MERIT);
  const bad=structuredClone(second.profile!);bad.latestResult!.firstRandomMerit=6;
  assert.throws(()=>validateProfile(bad),/首图/);
  await second.abandonChoice();second.selectMap('poisson','random');
  assert.ok(await second.startFormal());assert.equal(second.match!.firstRandom,undefined);
  await dispatch(second);assert.equal((await finish(second)).firstRandomMerit,undefined);
});

test('rerolls, imports, invalid dispatches, abandonment, disabled rewards and preset maps give no bonus',async()=>{
  assert.equal(REWARD_CONFIG.enabled,false);
  for(const mode of ['reroll','import','invalid','forfeit','disabled','preset']){
    const {s}=await setup(mode!=='disabled');
    if(mode==='reroll'){
      assert.ok(s.rerollMap());assert.equal(s.firstRandomAvailable,false);
      s.selectMap('pass','preset');s.selectMap('radial','random');
    }
    if(mode==='import'){assert.ok(s.importCampaign(s.preparationCode()));s.selectDuration(240000);}
    if(mode==='preset')s.selectMap('radial','preset');
    assert.ok(await s.startFormal(),s.error);
    if(mode==='invalid')assert.equal(await s.action({kind:'dispatch',sourceId:'bad',targetId:'bad'}),false);
    else await dispatch(s);
    if(mode==='forfeit')await s.forfeit();else await finish(s);
    assert.equal(s.profile!.latestResult!.firstRandomMerit,undefined,mode);
    if(mode==='invalid'||mode==='forfeit')assert.equal(s.profile!.rankPoints,0);
    if(mode==='disabled'||mode==='preset'||mode==='import')assert.equal(s.profile!.firstRandomUsedOn,undefined);
    else assert.equal(s.profile!.firstRandomUsedOn,'2026-12-12');
  }
});

test('Beijing midnight uses the start day, keeps tied choices, and a failed save consumes nothing',async()=>{
  const h=await setup(),{s}=h;
  assert.ok(await s.startFormal());await dispatch(s);h.tomorrow();
  const r=await finish(s,true);
  assert.equal(r.rankDeltaApplied,TIERED_MERIT.tied+FIRST_RANDOM_MERIT);
  assert.equal(r.fixedChoices.length,2);assert.equal(s.profile!.firstRandomUsedOn,'2026-12-12');
  await s.abandonChoice();assert.equal(s.mapMode,'preset');assert.ok(s.selectMap('pass','random'));
  assert.ok(await s.startFormal());assert.equal(s.match!.firstRandom,true);
  assert.equal(s.profile!.firstRandomUsedOn,'2026-12-13');
  const bad=structuredClone(s.profile!);bad.firstRandomUsedOn='2026-12-12';
  assert.throws(()=>validateProfile(bad),/首图/);
  const failed=await setup();failed.fail();
  assert.equal(await failed.s.startFormal(),false);
  assert.equal(failed.s.profile!.firstRandomUsedOn,undefined);assert.equal(failed.s.profile!.activeMatch,null);
});

test('manual reroll survives closing preparation and cannot be undone by switching templates',async()=>{
  const {s,make}=await setup();
  assert.ok(s.rerollMap());
  while(s.busy)await new Promise(resolve=>setImmediate(resolve));
  assert.equal(s.error,'');
  const replay=make();await replay.load();
  replay.selectMap('poisson','random');void replay.formalPreview;
  assert.equal(replay.firstRandomAvailable,false);
  assert.ok(await replay.startFormal());await dispatch(replay);
  assert.equal((await finish(replay)).firstRandomMerit,undefined);
});

test('first draw awards only the safe remainder without overflowing an otherwise valid settlement',async()=>{
  const {s}=await setup();
  const points=Number.MAX_SAFE_INTEGER-TIERED_MERIT.champion-2;
  s.profile!.rankPoints=points;s.profile!.highestRankPoints=points;
  assert.ok(await s.startFormal(),s.error);await dispatch(s);
  const r=await finish(s);
  assert.equal(r.firstRandomMerit,2);
  assert.equal(r.rankPointsAfter,Number.MAX_SAFE_INTEGER);
  validateProfile(s.profile);
});
