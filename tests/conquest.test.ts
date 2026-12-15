import assert from 'node:assert/strict';
import test from 'node:test';
import {GameSession} from '../src/app/session.ts';
import {envelopeFor,SLOT_KEYS} from '../src/app/storage.ts';
import {validateProfile} from '../src/app/validation.ts';
import {advanceBattle} from '../src/core/battle.ts';
import {encodeCampaign} from '../src/core/campaign.ts';
import {openStages} from '../src/core/conquest.ts';
import {neighbors} from '../src/core/maps.ts';
import {freshProfile,observeTime,nextWeekAt,syncUnlocks,type Profile} from '../src/core/progress.ts';
import {PRESET_SEEDS,PRESET_TOPOLOGY} from '../src/core/topology.ts';
import {GameView} from '../src/render/game.ts';
import {canvasRecorder} from './canvas-recorder.ts';

const now=Date.parse('2026-12-14T11:00:00+08:00');
function ready(p:Profile){
  p.firstDragCompleted=true;p.tutorialFirstWins=['L01'];p.tutorialLessons=['L01'];syncUnlocks(p);
}
async function setup(saved?:Profile){
  const slots=new Map<string,string>(),messages:string[]=[];
  let fail=false;
  if(saved)slots.set(SLOT_KEYS[1],JSON.stringify(envelopeFor(saved,1,now)));
  const make=()=>new GameSession({storage:{
    async read(k){return slots.get(k)??null;},async write(k,v){if(fail)throw Error('full');slots.set(k,v);},async remove(){assert.fail('unexpected reset');}
  },now:()=>now,random:()=>.32,notify:m=>messages.push(m),events(){}});
  const s=make();await s.load();
  return {s,make,messages,slots,fail(){fail=true;}};
}
async function finish(s:GameSession,score:'win'|'second'|'tie'|'last',dispatch=true,beforeTick=()=>{}){
  const initial=s.match!.battle,sourceId=initial.camps.find(c=>c.owner==='P')!.id;
  if(dispatch)assert.ok(await s.action({kind:'dispatch',sourceId,targetId:neighbors(initial,sourceId)[0]!}));
  const b=s.match!.battle;
  for(const f of b.factions)f.nextAiAtMs=b.deadlineMs!+1;
  advanceBattle(b,b.deadlineMs!-1);
  for(const c of b.camps){
    if(c.id.includes('-N'))c.owner=null;
    if(c.owner)c.garrison=c.owner==='P'?(score==='last'?10:30):score==='tie'||score==='second'&&c.owner==='E1'?(score==='tie'?30:40):20;
  }
  beforeTick();s.tick(1);
  for(let i=0;i<50&&s.busy;i++)await new Promise(resolve=>setImmediate(resolve));
  assert.equal(s.busy,0);
}
function view(s:GameSession){
  const d=canvasRecorder(),v=new GameView(d.ctx,s);
  v.viewport={width:390,height:844,top:47,bottom:34};
  const draw=()=>{d.texts.length=0;v.draw(2000);assert.equal(d.depth(),0);};
  const tap=(id:string)=>{const r=v.regions.find(r=>r.id===id);assert.ok(r,id);v.down(1,r.x+r.w/2,r.y+r.h/2);v.up(1,r.x+r.w/2,r.y+r.h/2);draw();};
  draw();return {d,v,draw,tap};
}

test('the complete route fits the safe area, handles locked previews and returns to the caller',async()=>{
  const {s,slots}=await setup(),before=[...slots],{d,v,tap,draw}=view(s);
  tap('home-atlas');assert.equal(s.page,'atlas');
  for(const key of ['lessons','radial','pass','poisson','random','daily']){
    const r=v.regions.find(r=>r.id==='atlas-'+key)!;
    assert.ok(r.h>=44&&r.y>=47&&r.y+r.h<=810,key);
  }
  for(const tag of ['中心重城 · 环路抢点','河道桥头 · 扼守要道','多路交错 · 骑兵转线'])assert.ok(d.texts.some(t=>t.visible&&t.text===tag));
  assert.equal(d.texts.filter(t=>t.text==='未解锁').length,5);
  tap('atlas-poisson');assert.match(v.modal!.body,/通关新兵演武第 1 课\n逐鹿中原派兵进前二\n渡江争锋派兵独胜/);
  tap('modal-confirm');assert.equal(s.page,'atlas');assert.ok(s.lessonsExpanded);v.escape();draw();assert.equal(s.page,'atlas');assert.ok(!s.lessonsExpanded);
  tap('atlas-random');tap('atlas-daily');assert.equal(s.page,'atlas');assert.equal(s.mapMode,'preset');
  ready(s.profile!);draw();assert.ok(d.texts.some(t=>t.visible&&t.text==='4 种风向 ›'));tap('atlas-poisson');assert.match(v.modal!.body,/逐鹿中原派兵进前二\n渡江争锋派兵独胜/);
  assert.equal(v.modal!.label,'去逐鹿中原');tap('modal-confirm');assert.equal(s.page,'prepare');
  tap('prepare-atlas');v.escape();draw();assert.equal(s.page,'prepare');
  tap('prepare-atlas');tap('atlas-random');assert.equal(s.mapMode,'random');
  tap('prepare-atlas');tap('atlas-daily');assert.equal(s.mapMode,'daily');
  tap('prepare-atlas');tap('atlas-radial');assert.equal(s.mapMode,'preset');
  assert.deepEqual([...slots],before);
  tap('prepare-atlas');v.viewport={width:240,height:400,top:0,bottom:0};draw();assert.equal(v.regions.length,0);
});

test('top two open the river, only a solo win opens the camps, rewards keep priority and best scores persist',async()=>{
  const {s,make}=await setup();ready(s.profile!);
  assert.equal(s.selectMap('bad' as never),false);assert.equal(s.selectMap('pass','preset'),false);
  assert.equal(await s.start('A03',false,s.nextTopology),false);assert.equal(s.error,'');
  assert.equal(await s.start('A03'),false);assert.equal(s.match,null);
  assert.ok(await s.startFormal());await finish(s,'second');assert.equal(s.page,'result',s.error);
  assert.equal(s.profile!.latestResult!.openedStage,'pass');assert.equal(s.selectedTemplate,'pass');
  assert.equal(s.profile!.conquest!.best.radial!.rank,2);
  assert.equal(await s.startFormal(),false);await s.acknowledge();
  assert.ok(await s.startFormal());await finish(s,'tie');assert.equal(openStages(s.profile!),2);
  assert.equal(s.profile!.conquest!.best.pass!.won,false);await s.abandonChoice();
  assert.ok(await s.startFormal());await finish(s,'win');assert.equal(s.profile!.latestResult!.openedStage,'poisson');
  const restored=make();await restored.load();assert.equal(restored.page,'result');
  assert.equal(restored.selectedTemplate,'poisson');await restored.acknowledge();
  restored.primary();assert.equal(restored.page,'result');assert.equal(restored.match,null);
  await restored.claim(restored.profile!.choice!.candidateIds[0]!);assert.equal(restored.page,'home');
  assert.ok(await restored.startFormal());assert.equal(restored.match!.battle.mapId,'A03');
  await finish(restored,'win');await restored.abandonChoice();
  const best=structuredClone(restored.profile!.conquest!.best);
  assert.ok(best.pass?.won&&best.poisson?.won&&!best.radial?.won);
  assert.ok(restored.selectMap('radial','preset'));assert.ok(await restored.startFormal());await finish(restored,'last');
  const p=restored.profile!;observeTime(p,nextWeekAt(p.weekId));validateProfile(p);
  assert.deepEqual(p.conquest!.best,best);assert.equal(openStages(p),3);
});

test('old wins and career merit grant access once without manufacturing victories or changing the old slot',async()=>{
  for(const [wins,merit,expected] of [[0,0,1],[1,0,2],[0,5,2],[2,0,3],[0,60,3]] as const){
    const p=freshProfile(now,'old');ready(p);delete p.conquest;p.qualifiedArenaWins=wins;p.highestRankPoints=merit;
    if(wins===2){
      p.qualifiedArenaWins=0;
      p.weeklyRecord={archivedWeeks:1,totalWins:wins,bestWins:wins,lastWeekId:'2026-12-07',lastWeekWins:wins};
    }
    const {s,slots,make}=await setup(p);
    assert.equal(s.error,'');assert.equal(openStages(s.profile!),expected);assert.deepEqual(s.profile!.conquest!.best,{});
    assert.equal(slots.get(SLOT_KEYS[1]),JSON.stringify(envelopeFor(p,1,now)));
    const bytes=[...slots],again=make();await again.load();assert.deepEqual([...slots],bytes);
  }
});

test('an exact challenge bypasses only the map gate, including replay, never the first lesson',async()=>{
  const code=encodeCampaign({tuningVersion:1,engagementVersion:1,aiVersion:2,durationMs:180000,difficulty:'beginner',
    topology:{version:PRESET_TOPOLOGY,template:'poisson',seed:PRESET_SEEDS.poisson},passives:{farming:0,fortification:0,logistics:0}});
  const {s}=await setup();assert.ok(s.receiveChallenge(code));assert.equal(await s.acceptChallenge(code),false);assert.equal(s.match,null);
  ready(s.profile!);assert.ok(await s.continueChallenge());s.selectDifficulty('normal');
  assert.equal(s.challenge,null);assert.equal(s.selectedTemplate,'radial');
  assert.ok(s.importCampaign(code));assert.ok(await s.startFormal());assert.equal(s.match!.battle.mapId,'A03');
  await finish(s,'last');assert.ok(await s.replayChallenge());assert.equal(s.match!.challengeCode,code);
  await finish(s,'win');assert.equal(openStages(s.profile!),1);assert.deepEqual(s.profile!.conquest!.best,{});
  await s.abandonChoice();assert.equal(s.selectedTemplate,'radial');
});

test('unplayed, abandoned, daily and random games never advance the route, even after reload',async()=>{
  const {s,make}=await setup();ready(s.profile!);
  assert.ok(await s.startFormal());await finish(s,'win',false);await s.acknowledge();
  assert.ok(await s.startFormal());await s.forfeit();
  s.selectMap('radial','random');assert.ok(await s.startFormal());await finish(s,'win');await s.abandonChoice();
  s.selectDaily();assert.ok(await s.startFormal());await finish(s,'win');
  const restored=make();await restored.load();assert.equal(restored.error,'');assert.equal(restored.profile!.qualifiedArenaWins,2);
  assert.equal(openStages(restored.profile!),1);assert.deepEqual(restored.profile!.conquest!.best,{});
});

test('a failed settlement does not publish an unlock, malformed route records fail validation',async()=>{
  const {s,make,fail}=await setup();ready(s.profile!);assert.ok(await s.startFormal());await finish(s,'win',true,fail);
  assert.equal(s.page,'recovery');const restored=make();await restored.load();assert.equal(restored.page,'pause');
  assert.equal(openStages(restored.profile!),1);
  const score={rank:1,won:true,camps:3,troops:11,atMs:140000};
  for(const route of [null,{inherited:4,best:{}},{inherited:1,best:{unknown:score}},{inherited:1,best:{pass:score}},{inherited:1,best:{radial:{...score,rank:3}}}]){
    assert.throws(()=>validateProfile({...restored.profile,conquest:route}),/舆图/);
  }
});

test('a pre-route fixed game resumes on its original map and its verified result survives migration with the pending choice',async()=>{
  const {s}=await setup();ready(s.profile!);s.profile!.conquest!.inherited=2;
  assert.ok(s.selectMap('pass','preset'));assert.ok(await s.startFormal());await s.pause();
  const old=structuredClone(s.profile!);delete old.conquest;
  const {s:resumed}=await setup(old);
  assert.equal(resumed.page,'pause');assert.deepEqual(resumed.match,old.activeMatch);
  assert.equal(openStages(resumed.profile!),2);assert.equal(resumed.selectedTemplate,'pass');
  await resumed.resume();await finish(resumed,'win');
  const report=structuredClone(resumed.profile!);delete report.conquest;delete report.latestResult!.openedStage;
  const {s:migrated}=await setup(report);
  assert.equal(migrated.page,'result');assert.equal(openStages(migrated.profile!),3);
  assert.equal(migrated.profile!.conquest!.best.pass?.won,true);
  assert.equal(migrated.profile!.conquest!.best.radial,undefined);
  assert.deepEqual(migrated.profile!.choice,report.choice);assert.deepEqual(migrated.profile!.latestResult,report.latestResult);
  await migrated.acknowledge();migrated.primary();assert.equal(migrated.page,'result');
});
