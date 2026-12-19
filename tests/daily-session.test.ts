import test from 'node:test';
import assert from 'node:assert/strict';
import {GameSession} from '../src/app/session.ts';
import {validateProfile} from '../src/app/validation.ts';
import {advanceBattle,factionOf} from '../src/core/battle.ts';
import {advanceSimulation} from '../src/core/ai.ts';
import {bonusAvailable} from '../src/core/cosmetics.ts';
import {DAILY_AFFIXES,DAILY_FIRST_WIN_MERIT,dailyChallenge} from '../src/core/daily.ts';
import {neighbors} from '../src/core/maps.ts';
import {CARD_IDS,settleMatch,TIERED_MERIT} from '../src/core/progress.ts';
import {tacticCooldown} from '../src/core/tactics.ts';
import {MockAdService} from '../src/platform/ads.ts';
import {GameView} from '../src/render/game.ts';
import {canvasRecorder} from './canvas-recorder.ts';

const midnight=Date.parse('2026-12-13T00:00:00+08:00');
async function setup(now=midnight-1,random=()=>.2,ads=false){
  const data=new Map<string,string>(),notices:string[]=[];
  let fail=false;
  const make=()=>new GameSession({storage:{
    async read(k){return data.get(k)??null;},
    async write(k,v){if(fail)throw Error('offline');data.set(k,v);},
    async remove(k){data.delete(k);},
  },now:()=>now,random,events(){},notify:m=>notices.push(m),ads:new MockAdService(),rewardsEnabled:ads});
  const s=make();await s.load();
  Object.assign(s.profile!,{firstDragCompleted:true,tutorialFirstWins:['L01','L02','L03'],unlockedCardIds:[...CARD_IDS]});
  s.page='prepare';
  return {s,make,notices,time(t:number){now=t;},failWrites(value:boolean){fail=value;}};
}
async function idle(s:GameSession){
  for(let i=0;i<50&&s.busy;i++)await new Promise(resolve=>setImmediate(resolve));
  assert.equal(s.busy,0);
}
async function dispatch(s:GameSession){
  const b=s.match!.battle,sourceId=b.camps.find(c=>c.owner==='P')!.id;
  assert.ok(await s.action({kind:'dispatch',sourceId,targetId:neighbors(b,sourceId)[0]!}),s.error);
}
// Isolate settlement from AI choices. Keep the real dispatch, deadline and persistence paths.
async function playToDeadline(s:GameSession,troops:number,enemy=20){
  const b=s.match!.battle;
  for(const f of b.factions)f.nextAiAtMs=b.deadlineMs!+1;
  advanceBattle(b,b.deadlineMs!-1);
  for(const c of b.camps){
    if(c.id.includes('-N'))c.owner=null;
    if(c.owner)c.garrison=c.owner==='P'?troops:enemy;
  }
  s.tick(1);await idle(s);
}
async function finish(s:GameSession,troops:number,enemy=20){
  await playToDeadline(s,troops,enemy);
  assert.equal(s.error,'');assert.equal(s.page,'result');validateProfile(s.profile);
  return s.profile!.latestResult!;
}

test('different local settings and RNG yield the same daily opening without spending the random offer',async()=>{
  const {s}=await setup(midnight-1,()=>.73,true),other=(await setup()).s;
  s.selectMap('pass','random');s.selectDuration(240000);
  const regular=structuredClone(s.formalPreview),code=s.preparationCode();
  assert.ok(s.firstRandomAvailable);
  other.profile!.formalCompleted=7;
  s.selectDaily();other.selectDaily();
  const preview=s.formalPreview;
  assert.deepEqual(preview,other.formalPreview);
  assert.deepEqual(preview.ai,{version:2,difficulty:'normal'});
  assert.equal(preview.deadlineMs,180000);assert.equal(preview.dailyAffix,'swift');
  assert.equal(s.preparationCode(),null);assert.equal(s.preparationShareCode(),null);
  assert.equal(s.rerollMap(),false);assert.equal(await s.watchReward('map-reroll'),false);
  s.selectDuration(240000);s.selectDifficulty('beginner');
  assert.equal(s.formalPreview,preview);assert.equal(s.firstRandomAvailable,false);
  assert.ok(await s.startFormal(),s.error);
  assert.deepEqual(s.match!.battle,{...preview,id:s.match!.battle.id});
  assert.equal(s.match!.firstRandom,undefined);assert.equal(s.profile!.firstRandomUsedOn,undefined);
  await s.forfeit();assert.equal(s.profile!.dailyChallenge,null);
  s.selectDaily(false);
  assert.ok(s.firstRandomAvailable);assert.deepEqual(s.formalPreview,regular);
  s.selectDaily();assert.ok(s.importCampaign(code));
  assert.equal(s.formalPreview.dailyAffix,undefined);assert.equal(s.preparationCode(),code);
  assert.ok(await s.startFormal());assert.equal(s.match!.battle.dailyAffix,undefined);
  await dispatch(s);const result=await finish(s,30);
  assert.equal(result.daily,undefined);assert.equal(result.rankDeltaApplied,TIERED_MERIT.champion);
  assert.equal(s.profile!.dailyChallenge,null);
});

test('a tie, first win, reload, stronger win and weaker attempt keep only one first-win award',async()=>{
  const h=await setup(),s=h.s;s.selectDaily();
  assert.ok(await s.startFormal());await dispatch(s);
  const tied=await finish(s,20);
  assert.equal(tied.daily!.merit,0);assert.equal(s.profile!.dailyChallenge!.best.won,false);
  assert.equal(await s.replayChallenge(),false);assert.equal(s.page,'result');
  await s.claim(s.profile!.choice!.candidateIds[0]!);
  assert.equal(s.page,'battle');assert.equal(s.match!.battle.dailyAffix,'swift');
  await dispatch(s);const first=await finish(s,30);
  assert.deepEqual(first.daily,{date:'2026-12-12',merit:DAILY_FIRST_WIN_MERIT});
  assert.equal(first.rankDeltaApplied,TIERED_MERIT.champion+20);
  assert.equal(first.campaignCode,undefined);assert.equal(first.firstRandomMerit,undefined);
  assert.equal(s.profile!.dailyChallenge!.best.won,true);
  const restored=h.make();await restored.load();assert.equal(restored.page,'result');
  const p=restored.profile!;
  assert.deepEqual(settleMatch(p,first.matchId,first.settledAt,'natural',()=>0),first);
  assert.equal(p.rankPoints,first.rankPointsAfter);
  for(const troops of [40,10,29]){
    await restored.replayChallenge();
    if(restored.page==='result')await restored.claim(restored.profile!.choice!.candidateIds[0]!);
    assert.equal(restored.page,'battle');assert.equal(restored.match!.battle.dailyAffix,'swift');
    await dispatch(restored);const result=await finish(restored,troops);
    assert.equal(result.daily!.merit,0);
    assert.equal(restored.profile!.dailyChallenge!.best.troops,40);
  }
  assert.equal(restored.profile!.rankPoints,TIERED_MERIT.tied+3*TIERED_MERIT.champion+TIERED_MERIT.fourth+20);
  h.time(midnight);
  await restored.replayChallenge();await restored.claim(restored.profile!.choice!.candidateIds[0]!);
  assert.equal(restored.page,'prepare');assert.equal(restored.formalPreview.dailyAffix,'strategy');
  assert.equal(restored.profile!.dailyChallenge,null);
  assert.ok(await restored.startFormal());await dispatch(restored);
  assert.deepEqual((await finish(restored,36)).daily,{date:'2026-12-13',merit:20});
});

test('midnight invalidates queued starts, never changes a resumed battle or awards yesterday to today',async()=>{
  const h=await setup(),s=h.s;s.selectDaily();
  const old=s.formalPreview,start=s.startFormal();h.time(midnight);
  assert.equal(await start,false);assert.equal(s.match,null);assert.equal(s.error,'');
  assert.match(h.notices.at(-1)!,/已更新/);
  assert.notEqual(s.formalPreview.topology!.seed,old.topology!.seed);
  const overnight=await setup();overnight.s.selectDaily();assert.ok(await overnight.s.startFormal());
  await dispatch(overnight.s);await overnight.s.pause();overnight.time(midnight);
  const resumed=overnight.make();await resumed.load();
  assert.equal(resumed.page,'pause');assert.equal(resumed.match!.battle.dailyAffix,'swift');
  assert.deepEqual(resumed.match!.battle.topology,old.topology);
  await resumed.resume();const r=await finish(resumed,33);
  assert.deepEqual(r.daily,{date:'2026-12-12',merit:0});
  assert.equal(r.rankDeltaApplied,TIERED_MERIT.champion);assert.equal(resumed.profile!.dailyChallenge,null);
  const report=view(resumed);
  assert.match(report.text(),/跨过北京零点/);
  report.find('choice-'+resumed.profile!.choice!.candidateIds[0]).run();report.draw();
  assert.equal(report.find('again').label,'领取【屯田积谷】并看今日图');
  report.find('again').run();await idle(resumed);
  assert.equal(resumed.profile!.choice!.state,'claimed');assert.equal(resumed.page,'prepare');
  assert.equal(resumed.formalPreview.dailyAffix,'strategy');assert.equal(resumed.match,null);
});

test('no dispatch, failed save, malformed snapshots and ad doubling cannot award extra daily merit',async()=>{
  const h=await setup(midnight,()=>.4,true),s=h.s;s.selectDaily();
  assert.ok(await s.startFormal());const stale=structuredClone(s.profile!);
  stale.activeMatch!.battle.dailyAffix='swift';
  assert.throws(()=>validateProfile(stale),/每日一图/);
  const idleWin=await finish(s,30);
  assert.equal(idleWin.rankDeltaApplied,0);assert.equal(s.profile!.dailyChallenge,null);
  assert.ok(await s.replayChallenge());await dispatch(s);
  h.failWrites(true);await playToDeadline(s,30);assert.equal(s.page,'recovery');
  assert.equal(s.profile!.dailyChallenge,null);assert.equal(s.profile!.rankPoints,0);
  h.failWrites(false);const restored=h.make();await restored.load();
  assert.equal(restored.profile!.dailyChallenge,null);await restored.resume();
  const win=await finish(restored,30);
  assert.equal(win.daily!.merit,20);assert.equal(bonusAvailable(win),TIERED_MERIT.champion);
  assert.ok(await restored.watchReward('merit-double'));
  assert.equal(restored.profile!.rankPoints,2*TIERED_MERIT.champion+20);
  const bad=structuredClone(restored.profile!);bad.latestResult!.daily!.merit++;
  assert.throws(()=>validateProfile(bad));
  const missing=structuredClone(restored.profile!);missing.dailyChallenge=null;
  assert.throws(()=>validateProfile(missing),/最佳战绩/);
});

test('daily bonus respects the remaining safe integer space',async()=>{
  const {s}=await setup();
  s.profile!.highestRankPoints=s.profile!.rankPoints=Number.MAX_SAFE_INTEGER-TIERED_MERIT.champion-2;
  s.selectDaily();assert.ok(await s.startFormal());await dispatch(s);
  const r=await finish(s,35);
  assert.equal(r.daily!.merit,2);assert.equal(r.rankPointsAfter,Number.MAX_SAFE_INTEGER);
});

test('an open Sunday preview rolls over to Monday without carrying expired weekly bonuses',async()=>{
  const monday=midnight+86400000,h=await setup(monday-1),s=h.s;
  s.profile!.passiveLevels.logistics=2;
  s.selectDaily();assert.equal(s.formalPreview.dailyAffix,'strategy');
  h.time(monday);
  const preview=s.formalPreview;assert.equal(preview.dailyAffix,'decisive');
  assert.equal(s.profile!.passiveLevels.logistics,2);
  assert.ok(await s.startFormal(),s.error);
  assert.deepEqual(s.match!.battle,{...preview,id:s.match!.battle.id});
});

function view(s:GameSession,width=390,height=844){
  const d=canvasRecorder(),v=new GameView(d.ctx,s);
  v.viewport={width,height,top:47,bottom:34};
  const draw=()=>{d.texts.length=0;v.draw(2000);assert.equal(d.depth(),0);};
  const find=(id:string)=>{const r=v.regions.find(r=>r.id===id);assert.ok(r,'missing '+id);return r;};
  const text=()=>d.texts.filter(t=>t.visible).map(t=>t.text).join(' ');
  draw();return {v,d,draw,find,text};
}

test('a narrow screen keeps the entire daily switch and description reachable after changing mode',async()=>{
  const {s}=await setup();const h=view(s,280,508);
  h.v.wheel(50);h.draw();h.v.wheel(-50);h.draw();h.find('back').run();h.draw();h.find('home-daily').run();h.draw();h.find('atlas-daily').run();h.draw();
  assert.equal(h.find('map-daily').label,'切回常规');
  h.v.wheel(50);h.draw();assert.ok(h.text().includes(DAILY_AFFIXES.swift.description));
  h.v.wheel(-50);h.draw();
  h.find('map-daily').run();h.draw();assert.equal(h.find('prepare-options').label,'好友切磋');
});

test('daily cooldowns use approximate previews and exact details with stratagem',async()=>{
  const {s}=await setup(midnight);
  s.profile!.extraPassiveLevels.stratagem=8;s.profile!.unlockedPassives=['stratagem'];
  s.profile!.highestRankPoints=s.profile!.rankPoints=480;
  s.selectDaily();
  const seconds=tacticCooldown(s.formalPreview,'mobilize')/1000;
  assert.equal(seconds,22.108);
  for(const [w,h] of [[280,508],[320,568],[390,844]] as const){
    const ui=view(s,w,h);ui.v.wheel(10000);ui.draw();
    const card=ui.find('equipped-mobilize');
    assert.ok(card.label.includes('冷却 '+seconds+' 秒'));
    card.run();ui.draw();assert.ok(ui.v.modal!.body.includes('冷却 '+seconds+' 秒'));
    for(const from of ['prepare-deck','prepare-library']){
      const pane=view(s,w,h);pane.v.wheel(10000);pane.draw();pane.find(from).run();pane.draw();
      if(from==='prepare-deck'){
        const r=pane.find('equipped-mobilize');assert.ok(r.label.includes('冷却 '+seconds+' 秒'));
        pane.v.down(1,r.x+10,r.y+10);pane.v.draw(10000);pane.v.up(1,r.x+10,r.y+10);
      }else pane.find('library-mobilize').run();
      pane.draw();
      assert.ok(pane.text().includes('冷却 '+seconds+' 秒'));assert.equal(tacticCooldown(s.formalPreview,'mobilize'),22108);
    }
  }
});

test('preparation, live AI simulation, pause details, recovery and the report read the battle affix',async()=>{
  for(let day=0;day<3;day++){
    const h=await setup(midnight-1+day*86400000),s=h.s,ui=view(s);
    ui.find('back').run();ui.draw();ui.find('home-daily').run();ui.draw();ui.find('atlas-daily').run();ui.draw();
    const affix=DAILY_AFFIXES[dailyChallenge(s.today).affix];
    assert.ok(ui.text().includes(affix.description));
    assert.ok(ui.find('start-arena').label.includes(affix.name));
    assert.ok(ui.find('equipped-march').label.includes(tacticCooldown(s.formalPreview,'march')/1000+' 秒'));
    ui.find('start-arena').run();await idle(s);ui.draw();
    await dispatch(s);advanceSimulation(s.match!.battle,12000);ui.draw();
    assert.ok(s.match!.battle.factions.filter(f=>f.id!=='P').every(f=>f.lastActionSequence>0));
    ui.v.escape();await idle(s);
    const resumed=h.make();await resumed.load();assert.equal(resumed.page,'pause');
    const panel=view(resumed);panel.find('pause-details').run();panel.draw();
    assert.ok(panel.text().includes('每日词缀 · '+affix.name));assert.ok(panel.text().includes(affix.description));
    assert.equal(factionOf(resumed.match!.battle,'P')!.lastActionSequence,1);
    await resumed.resume();await finish(resumed,30);panel.draw();
    assert.match(panel.text(),/含每日一图首胜军功 \+20/);assert.match(panel.text(),/今日最佳/);
    panel.find('result-rewards').run();panel.draw();
    panel.find('choice-'+resumed.profile!.choice!.candidateIds[0]).run();panel.draw();
    assert.equal(panel.find('again').label,'领取【屯田积谷】并再战');
  }
});
