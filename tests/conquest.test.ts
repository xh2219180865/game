import assert from 'node:assert/strict';
import test from 'node:test';
import {GameSession} from '../src/app/session.ts';
import {envelopeFor,SLOT_KEYS} from '../src/app/storage.ts';
import {validateProfile} from '../src/app/validation.ts';
import {advanceBattle,applyBattleAction} from '../src/core/battle.ts';
import {advanceSimulation} from '../src/core/ai.ts';
import {encodeCampaign,parseCampaign} from '../src/core/campaign.ts';
import {conquestProgress,openStages,MAIN_ROUTE} from '../src/core/conquest.ts';
import {neighbors} from '../src/core/maps.ts';
import {freshProfile,observeTime,nextWeekAt,syncUnlocks,type Profile} from '../src/core/progress.ts';
import {PRESET_SEEDS,PRESET_TOPOLOGY,TOPOLOGY_NAMES} from '../src/core/topology.ts';
import {firstLessonCue} from '../src/render/lesson-guidance.ts';
import {conquestSummary} from '../src/render/result-highlight.ts';
import {GameView} from '../src/render/game.ts';
import {SevenStageView} from './atlas-fixture.ts';
import {loadArt,type ArtImage} from '../src/render/assets.ts';
import {canvasRecorder} from './canvas-recorder.ts';

const now=Date.parse('2026-12-14T11:00:00+08:00');
function ready(p:Profile){
  p.firstDragCompleted=true;p.tutorialFirstWins=['L01'];p.tutorialLessons=['L01'];syncUnlocks(p);
}
async function setup(saved?:Profile){
  const slots=new Map<string,string>(),messages:string[]=[];
  let fail=false,failOpening=false;
  if(saved)slots.set(SLOT_KEYS[1],JSON.stringify(envelopeFor(saved,1,now)));
  const make=()=>new GameSession({storage:{
    async read(k){return slots.get(k)??null;},async write(k,v){if(fail||failOpening&&JSON.parse(v).data.activeMatch)throw Error('full');slots.set(k,v);},async remove(){assert.fail('unexpected reset');}
  },now:()=>now,random:()=>.32,notify:m=>messages.push(m),events(){}});
  const s=make();await s.load();
  return {s,make,messages,slots,fail(){fail=true;},failNextOpening(){failOpening=true;}};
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
function view(s:GameSession,View=GameView){
  const d=canvasRecorder(),v=new View(d.ctx,s);
  v.viewport={width:390,height:844,top:47,bottom:34};
  const draw=()=>{d.texts.length=0;v.draw(2000);assert.equal(d.depth(),0);};
  const tap=(id:string)=>{const r=v.regions.find(r=>r.id===id);assert.ok(r,id);v.down(1,r.x+r.w/2,r.y+r.h/2);v.up(1,r.x+r.w/2,r.y+r.h/2);draw();};
  draw();return {d,v,draw,tap};
}

test('the complete route fits the safe area, handles locked previews and returns to the caller',async()=>{
  const {s,slots}=await setup(),before=[...slots],{d,v,tap,draw}=view(s);
  tap('home-atlas');assert.equal(s.page,'atlas');
  for(const key of ['lessons','radial','pass','poisson','guandu','chibi','hulao','random','daily']){
    const r=v.regions.find(r=>r.id==='atlas-'+key)!;
    assert.ok(r.h>=44&&r.y>=47&&r.y+r.h<=810,key);
  }
  const visible=(text:string)=>d.texts.some(t=>t.visible&&t.text===text);
  assert.equal(d.texts.filter(t=>t.text==='未解锁').length,9);
  assert.ok(visible('中心重城 · 环路抢点'));
  tap('atlas-pass');assert.ok(visible('河道桥头 · 扼守要道'));
  tap('atlas-poisson');assert.ok(visible('多路交错 · 箭塔分兵'));
  for(const [i,step] of ['通关新兵演武第 1 课','逐鹿中原派兵进前二','渡江争锋派兵独胜'].entries()){
    assert.ok(visible(`解锁 ${i+1} · ${step}`));
  }
  tap('atlas-prepare');assert.equal(s.page,'atlas');assert.ok(s.lessonsExpanded);v.escape();draw();assert.equal(s.page,'atlas');assert.ok(!s.lessonsExpanded);
  v.wheel(1000);draw();tap('atlas-puzzle');assert.equal(s.page,'atlas');
  tap('atlas-daily');tap('atlas-random');assert.equal(s.page,'atlas');assert.equal(s.mapMode,'preset');
  v.wheel(-1000);ready(s.profile!);draw();assert.ok(!v.regions.some(r=>r.id==='atlas-random'));tap('atlas-poisson');
  assert.ok(visible('解锁 1 · 逐鹿中原派兵进前二')&&visible('解锁 2 · 渡江争锋派兵独胜'));
  assert.ok(visible('先去逐鹿中原'));tap('atlas-prepare');assert.equal(s.page,'prepare');
  tap('prepare-atlas');v.escape();draw();assert.equal(s.page,'prepare');
  tap('prepare-challenges');tap('atlas-random');assert.equal(s.mapMode,'random');
  tap('back');assert.equal(s.page,'atlas');assert.equal(s.mapMode,'preset');tap('atlas-daily');assert.equal(s.mapMode,'daily');
  tap('prepare-atlas');tap('atlas-radial');assert.equal(s.mapMode,'daily');
  tap('atlas-prepare');assert.equal(s.mapMode,'preset');
  assert.deepEqual([...slots],before);
  tap('prepare-atlas');v.viewport={width:240,height:400,top:0,bottom:0};draw();assert.equal(v.regions.length,0);
});

test('a new stage starts directly after claiming, then an ordinary loss replays in one tap',async()=>{
  const {s}=await setup();ready(s.profile!);assert.ok(await s.startFormal());await finish(s,'win');
  const {v,d,tap,draw}=view(s);
  const wait=async()=>{for(let i=0;i<50&&s.busy;i++)await new Promise(resolve=>setImmediate(resolve));assert.equal(s.busy,0);};
  tap('choice-'+s.profile!.choice!.candidateIds[0]);
  assert.equal(v.regions.find(r=>r.id==='again')?.label,'领取并进军渡江争锋');
  tap('again');await wait();assert.equal(s.page,'battle');assert.equal(s.selectedTemplate,'pass');assert.equal(s.match!.battle.mapId,'A02');
  assert.equal(s.profile!.choice!.state,'claimed');assert.deepEqual(s.match!.battle.factions[0]!.passives,s.profile!.passiveLevels);draw();await finish(s,'last');draw();
  assert.ok(d.texts.some(t=>t.visible&&t.text==='同城数，比第一名少 10 兵'));
  assert.equal(v.regions.find(r=>r.id==='again')?.label,'再战渡江争锋');
  tap('again');await wait();assert.equal(s.page,'battle');assert.equal(s.match!.battle.mapId,'A02');
});

test('top two open the river, only a solo win opens the camps, rewards keep priority and best scores persist',async()=>{
  const {s,make}=await setup();ready(s.profile!);
  assert.equal(s.selectMap('bad' as never),false);assert.equal(s.selectMap('pass','preset'),false);
  assert.equal(await s.start('A03',false,s.nextTopology),false);assert.equal(s.error,'');
  assert.equal(await s.start('A03'),false);assert.equal(s.match,null);
  assert.ok(await s.startFormal());await finish(s,'second');assert.equal(s.page,'result',s.error);
  assert.match(view(s).v.regions.find(r=>r.id==='again')!.label,/进军渡江争锋/);
  assert.equal(s.profile!.latestResult!.openedStage,'pass');assert.equal(s.selectedTemplate,'pass');
  assert.equal(s.profile!.conquest!.best.radial!.rank,2);
  assert.equal(await s.startFormal(),false);await s.acknowledge();
  assert.ok(await s.startFormal());await finish(s,'tie');assert.equal(openStages(s.profile!),2);
  assert.ok(view(s).d.texts.some(t=>t.visible&&t.text==='并列第一，不计独胜'));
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
  assert.deepEqual(p.conquest!.best,best);assert.equal(openStages(p),4);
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

test('random, daily and invited wins preserve an existing fixed score across reload and replay',async()=>{
  const {s,make}=await setup();ready(s.profile!);
  assert.ok(await s.startFormal());await finish(s,'second');
  const progress=structuredClone(s.profile!.conquest!);
  assert.equal(progress.best.radial!.rank,2);
  const fixed=s.profile!.latestResult!.campaignCode!;
  await s.acknowledge();
  assert.ok(s.selectMap('radial','random'));
  const random=s.preparationCode()!;
  assert.equal(parseCampaign(random)!.topology.version,5);
  assert.ok(await s.startFormal());await finish(s,'win');
  assert.deepEqual(parseCampaign(s.profile!.latestResult!.campaignCode)!.topology,parseCampaign(random)!.topology);
  assert.deepEqual(s.profile!.conquest,progress);
  await s.abandonChoice();s.selectDaily();
  assert.ok(await s.startFormal());await finish(s,'win');
  const daily=structuredClone(s.profile!.dailyChallenge);
  assert.ok(daily?.best.won);assert.equal(s.profile!.latestResult!.campaignCode,undefined);
  assert.deepEqual(s.profile!.conquest,progress);
  await s.abandonChoice();
  assert.ok(s.importCampaign(fixed));assert.ok(await s.startFormal());await s.pause();
  const guest=make();await guest.load();assert.equal(guest.match!.challengeCode,fixed);
  await guest.resume();await finish(guest,'last');
  assert.ok(await guest.replayChallenge());assert.equal(guest.match!.challengeCode,fixed);
  await finish(guest,'win');await guest.abandonChoice();
  const loaded=make();await loaded.load();assert.equal(loaded.error,'');
  assert.deepEqual(loaded.profile!.conquest,progress);
  assert.deepEqual(loaded.profile!.dailyChallenge,daily);
  assert.equal(loaded.profile!.latestResult!.challengeCode,fixed);
  assert.ok(loaded.selectMap('radial','preset'));assert.ok(await loaded.startFormal());
  assert.equal(loaded.match!.challengeCode,undefined);
  await finish(loaded,'win');assert.ok(loaded.profile!.conquest!.best.radial!.won);
  assert.deepEqual(loaded.profile!.dailyChallenge,daily);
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

for(const [key,first,type,second,tip] of [
  ['radial','A01-N2','archery','A01-N5','先占上方弓兵营，增援后再争中心'],
  ['pass','A02-N4','relay','A02-N2','先占右侧骑兵营，再集兵争桥头'],
  ['poisson','A03-N1','archery','A03-N3','向上抢箭塔，守住路口再分兵'],
] as const)test(`${key} opening follows a real road and can take the suggested camp on the first dispatch`,async()=>{
  const {s}=await setup();ready(s.profile!);s.profile!.conquest!.inherited=3;
  const {v,tap}=view(s);tap('home-prepare');tap('prepare-atlas');tap('atlas-'+key);
  const label=v.regions.find(r=>r.id==='atlas-'+key)!.label;
  assert.ok(label.includes(tip));
  if(key==='poisson')assert.match(label,/派兵独胜，开启官渡之战/);
  else assert.doesNotMatch(label,/，开启/);
  tap('atlas-prepare');
  const b=structuredClone(s.formalPreview),home=b.camps.find(c=>c.owner==='P')!,target=b.camps.find(c=>c.id===first)!;
  assert.equal(target.type,type);assert.equal(target.owner,null);
  if(key==='radial')assert.ok(target.y<home.y);
  else if(key==='pass')assert.ok(target.x>home.x);
  else assert.equal(target.ability,'tower');
  assert.ok(neighbors(b,home.id).includes(first)&&neighbors(b,first).includes(second));
  assert.ok(applyBattleAction(b,{kind:'dispatch',faction:'P',sequence:1,sourceId:home.id,targetId:first}).ok);
  advanceSimulation(b,b.armies[0]!.arrivalAtMs);assert.equal(target.owner,'P');
});

test('the recommended stage, replay choice and preview are distinct, and the hint matches the fixed opening',async()=>{
  const {s,slots}=await setup(),p=s.profile!;ready(p);
  p.conquest!.best.radial={rank:2,won:false,camps:4,troops:129,atMs:180000};
  p.conquest!.best.pass={rank:1,won:true,camps:6,troops:212,atMs:150000};
  const before=[...slots],{v,tap,draw,d}=view(s);
  tap('home-prepare');tap('prepare-atlas');
  const action=()=>v.regions.find(r=>r.id==='atlas-prepare')!;
  const old=action();assert.equal(old.label,'布阵 · 群雄连营');
  const b=s.formalPreview,base=b.camps.find(c=>c.owner==='P')!;
  assert.equal(b.mapId,'A03');assert.equal(b.topology?.version,8);
  assert.deepEqual(neighbors(b,base.id).sort(),['A03-N1','A03-N2']);
  const tower=b.camps.find(c=>c.id==='A03-N1')!,relay=b.camps.find(c=>c.id==='A03-N2')!;
  assert.ok(tower.y<base.y&&relay.x>base.x);
  assert.deepEqual([tower.ability,relay.type,relay.ability],['tower','relay','drum']);
  assert.ok(d.texts.some(t=>t.visible&&t.text.includes('向上抢箭塔，守住路口再分兵')));
  tap('atlas-pass');old.run();assert.equal(s.page,'atlas');assert.equal(s.selectedTemplate,'poisson');
  assert.match(v.regions.find(r=>r.id==='atlas-pass')!.label,/已征服.*派兵独胜.*最佳 · 独胜 · 6 城 212 兵/);
  tap('atlas-radial');assert.match(v.regions.find(r=>r.id==='atlas-radial')!.label,/已解锁.*派兵进前二.*最佳 · 第 2 名 · 4 城 129 兵.*江东火神/);
  tap('atlas-prepare');assert.equal(s.selectedTemplate,'radial');
  tap('prepare-atlas');assert.equal(action().label,'布阵 · 逐鹿中原');
  tap('atlas-poisson');v.escape();draw();assert.equal(s.page,'prepare');assert.equal(s.selectedTemplate,'radial');
  assert.deepEqual([...slots],before);
});

for(const painted of [false,true])for(const [width,height] of [[390,844],[280,508]])test(`seven-stage ${painted?'sand table':'fallback list'} at ${width}×${height} has independent targets and no extra progress`,async()=>{
  if(painted)await loadArt(()=>{
    let source='';
    const image:ArtImage={width:1448,height:1086,onload:null,onerror:null,get src(){return source;},
      set src(value){source=value;image.onload?.call(image as HTMLImageElement,new Event('load'));}};
    return image;
  });
  const {s,slots}=await setup();ready(s.profile!);
  const before=JSON.stringify(s.profile),bytes=[...slots],{v,tap,draw,d}=view(s,SevenStageView);
  tap('home-prepare');tap('prepare-atlas');v.viewport={width,height,top:47,bottom:34};draw();
  const seek=(id:string)=>{
    v.wheel(-9999);draw();
    for(let i=0;i<100;i++){
      const r=v.regions.find(r=>r.id===id);
      if(r){
        assert.ok(r.w>=44&&r.h>=44&&r.x>=0&&r.x+r.w<=width&&r.y>=47&&r.y+r.h<=height-34);
        for(const a of v.regions)if(a!==r)assert.ok(a.x+a.w<=r.x||r.x+r.w<=a.x||a.y+a.h<=r.y||r.y+r.h<=a.y,`${a.id} overlaps ${id}`);
        return r;
      }
      v.wheel(12);draw();
    }
    assert.fail(id);
  };
  for(const id of ['radial','pass','poisson','guandu','chibi','hulao','sample-0']){
    const name='atlas-'+id,r=seek(name);assert.equal(r.w<width/2,painted);
    tap(name);assert.equal(s.page,'atlas');
    const title=d.texts.find(t=>t.visible&&t.text.endsWith((width<380?' ':' · ')+r.label.split('，')[0])&&t.size===(width<310?14:19));
    assert.ok(title,r.label);
    const tags=d.texts.find(t=>t!==title&&t.visible&&t.y===title.y);
    assert.ok(tags&&tags.left-title.right>=6,'stage title and terrain need a readable gap');
    if(id.startsWith('sample')){tap('atlas-prepare');assert.equal(s.page,'atlas');}
  }
  seek('atlas-lessons');tap('back');assert.equal(s.page,'prepare');
  tap('prepare-challenges');for(const id of ['atlas-random','atlas-daily','atlas-puzzle'])seek(id);
  tap('back');assert.equal(s.page,'prepare');tap('back');assert.equal(s.page,'home');assert.equal(JSON.stringify(s.profile),before);assert.deepEqual([...slots],bytes);
});

test('the third solo win opens fixed Guandu, including preview, paused reload, score and an isolated challenge',async()=>{
  const {s,make}=await setup();ready(s.profile!);s.profile!.conquest!.inherited=3;
  assert.equal(s.rewardsEnabled,false);
  assert.equal(s.selectMap('guandu'),false);assert.equal(await s.start('A04'),false);
  assert.ok(await s.startFormal());await finish(s,'tie');assert.equal(openStages(s.profile!),3);
  await s.abandonChoice();assert.ok(await s.startFormal());await finish(s,'win');
  assert.equal(s.profile!.latestResult!.openedStage,'guandu');
  const loaded=make();await loaded.load();assert.equal(loaded.selectedTemplate,'guandu');
  await loaded.abandonChoice();
  const {tap,v}=view(loaded);tap('home-prepare');tap('prepare-atlas');tap('atlas-guandu');tap('atlas-prepare');
  assert.equal(loaded.page,'prepare');
  assert.equal(loaded.selectMap('guandu','random'),false);
  const preview=loaded.formalPreview;
  for(const [key,name] of [['N2','西仓'],['N3','东仓']]){
    assert.ok(v.regions.find(r=>r.id==='preview-A04-'+key)?.label.includes(name));
  }
  assert.ok(await loaded.startFormal());assert.deepEqual(loaded.match!.battle.camps,preview.camps);
  assert.equal(loaded.match!.firstRandom,undefined);
  assert.ok(await loaded.action({kind:'dispatch',sourceId:'A04-P1',targetId:'A04-N2'}));
  advanceSimulation(loaded.match!.battle,6600);await loaded.pause();
  const resumed=make();await resumed.load();assert.equal(resumed.page,'pause');
  assert.deepEqual(resumed.match,loaded.match);
  await resumed.resume();await finish(resumed,'win',false);
  assert.ok(resumed.profile!.conquest!.best.guandu?.won,resumed.error);
  const report=resumed.profile!.latestResult!;
  assert.equal(report.mapId,'A04');assert.equal(report.openedStage,'chibi');assert.equal(openStages(resumed.profile!),5);
  const invalid=structuredClone(resumed.profile!);delete invalid.conquest!.best.poisson;
  assert.throws(()=>validateProfile(invalid),/舆图顺序/);
  const {s:guest}=await setup();ready(guest.profile!);
  assert.ok(guest.importCampaign(report.campaignCode));
  assert.deepEqual(guest.nextTopology,preview.topology);
  assert.ok(await guest.startFormal());await finish(guest,'win');
  assert.equal(openStages(guest.profile!),1);assert.deepEqual(guest.profile!.conquest!.best,{});
});

test('Chibi from the atlas saves a pending warning and secondary burn, settles once and isolates invited play',async()=>{
  const {s,make}=await setup();ready(s.profile!);
  const route=s.profile!.conquest!;route.inherited=3;
  route.best.poisson={rank:1,camps:6,troops:150,atMs:180000,won:true};
  assert.equal(s.selectMap('chibi'),false);assert.equal(await s.start('A05'),false);
  route.best.guandu={...route.best.poisson,won:false};
  assert.equal(s.selectMap('chibi'),false);
  route.best.guandu.won=true;
  const {v,tap}=view(s);tap('home-prepare');tap('prepare-atlas');tap('atlas-chibi');tap('atlas-prepare');
  assert.equal(s.page,'prepare');assert.equal(s.selectMap('chibi','random'),false);
  assert.ok(v.regions.some(r=>r.id==='preview-A05-N6'&&r.label.includes('北中船')));
  const preview=s.formalPreview;
  assert.ok(await s.startFormal());assert.deepEqual(s.match!.battle.camps,preview.camps);
  for(const c of s.match!.battle.camps)if(['A05-N5','A05-N6','A05-N7'].includes(c.id))c.owner='E1';
  assert.ok(await s.action({kind:'card',cardId:'feint',targetId:'A05-N6'}),s.error);
  for(let i=0;i<7;i++)s.tick(250);
  await s.pause();assert.equal(s.match!.battle.fireWarnings?.length,2);
  const first=make();await first.load();assert.deepEqual(first.match,s.match);
  await first.resume();first.tick(250);await first.pause();
  const second=make();await second.load();assert.deepEqual(second.match,first.match);
  assert.equal(second.match!.battle.camps.filter(c=>c.spreadUntil).length,2);
  await second.resume();await finish(second,'win');
  const report=second.profile!.latestResult!;
  assert.equal(report.openedStage,'hulao');assert.equal(report.mapId,'A05');
  assert.equal(openStages(second.profile!),6);assert.equal(second.selectedTemplate,'hulao');
  assert.equal(report.review!.casts,1);assert.equal(report.review!.strategyStats.burned,13);
  assert.ok(second.profile!.conquest!.best.chibi?.won);validateProfile(second.profile!);
  const {s:guest}=await setup();ready(guest.profile!);assert.ok(guest.importCampaign(report.campaignCode));
  assert.deepEqual(guest.nextTopology,preview.topology);assert.ok(await guest.startFormal());await finish(guest,'win');
  assert.equal(openStages(guest.profile!),1);assert.deepEqual(guest.profile!.conquest!.best,{});
});

test('Hulao requires a Chibi solo win, resumes a burning gate and keeps invited results separate',async()=>{
  const {s,make}=await setup();ready(s.profile!);
  const route=s.profile!.conquest!;
  route.inherited=3;
  const win={rank:1,camps:6,troops:150,atMs:180000,won:true};
  route.best={poisson:win,guandu:win,chibi:{...win,won:false}};
  assert.equal(s.selectMap('hulao'),false);assert.equal(await s.start('A06'),false);
  route.best.chibi!.won=true;
  const {v,tap,d}=view(s);tap('home-prepare');tap('prepare-atlas');tap('atlas-hulao');tap('atlas-prepare');
  assert.equal(s.selectMap('hulao','random'),false);
  assert.ok(v.regions.some(r=>r.id==='preview-A06-E3'&&r.label.includes('虎牢关 · 拒马木垒')));
  tap('preview-A06-E3');assert.ok(d.texts.some(t=>t.text.includes('火攻压制木垒')));v.escape();
  const preview=s.formalPreview;
  assert.ok(await s.startFormal());assert.deepEqual(s.match!.battle.camps,preview.camps);
  assert.ok(await s.action({kind:'card',cardId:'feint',targetId:'A06-E3'}));
  assert.ok(await s.action({kind:'dispatch',sourceId:'A06-P1',targetId:'A06-E3'}));
  advanceSimulation(s.match!.battle,1001);await s.pause();
  const resumed=make();await resumed.load();assert.equal(resumed.page,'pause');
  assert.deepEqual(resumed.match,s.match);await resumed.resume();await finish(resumed,'win',false);
  const report=resumed.profile!.latestResult!;
  assert.equal(report.mapId,'A06');assert.equal(report.openedStage,undefined);
  const loaded=make();await loaded.load();
  assert.ok(loaded.profile!.conquest!.best.hulao?.won);assert.equal(openStages(loaded.profile!),6);
  const invalid=structuredClone(loaded.profile!);delete invalid.conquest!.best.chibi;
  assert.throws(()=>validateProfile(invalid),/舆图顺序/);
  const {s:guest}=await setup();ready(guest.profile!);
  assert.ok(guest.importCampaign(report.campaignCode));assert.deepEqual(guest.nextTopology,preview.topology);
  assert.ok(await guest.startFormal());await finish(guest,'win');
  assert.deepEqual(guest.profile!.conquest!.best,{});assert.equal(openStages(guest.profile!),1);
});


test('third place compares the actual second place, including tied cities and skipped ranks',async()=>{
  const {s}=await setup();ready(s.profile!);assert.ok(await s.startFormal());
  await finish(s,'last',true,()=>{
    const owners=['P','P','E1','E1','E1','E1','E2','E2','E2'] as const;
    for(const [i,c] of s.match!.battle.camps.entries()){c.owner=owners[i]!;c.garrison=10;}
  });
  const p=s.profile!,record=p.latestResult!,{d,v,tap}=view(s);
  assert.equal(record.result!.playerRank,3);
  assert.ok(d.texts.some(t=>t.visible&&t.text==='你 2 城，第二名 3 城'));
  assert.ok(d.texts.some(t=>t.visible&&t.text==='未晋级'));
  assert.equal(v.regions.find(r=>r.id==='again')!.label,'再战逐鹿中原');
  tap('result-details');tap('result-details');
  assert.equal(v.regions.find(r=>r.id==='again')!.label,'再战逐鹿中原');
  const sample=structuredClone(record),second=sample.result!.stats.find(st=>st.rank===2)!;
  second.camps=2;second.troops=32;
  assert.equal(conquestSummary(p,sample)!.difference,'同城数，比第二名少 12 兵');
  second.rank=1;
  assert.doesNotMatch(conquestSummary(p,sample)!.difference,/第二名|少|落后/);
  sample.playerDispatched=false;
  assert.equal(conquestSummary(p,sample)!.title,'未派兵');
});

test('second place advances once without a reward, including a real first order and paused reload',async()=>{
  const {s,make}=await setup();ready(s.profile!);assert.ok(await s.startFormal());await finish(s,'second');
  assert.equal(s.profile!.choice?.state,undefined);
  const {v,d}=view(s),again=v.regions.find(r=>r.id==='again')!;
  assert.equal(again.label,'进军渡江争锋');assert.ok(d.texts.some(t=>t.visible&&t.text==='晋级'));
  const seq=s.profile!.nextMatchSequence;
  again.run();again.run();
  for(let i=0;i<50&&s.busy;i++)await new Promise(resolve=>setImmediate(resolve));
  assert.equal(s.profile!.nextMatchSequence,seq+1);assert.equal(s.page,'battle');
  const b=s.match!.battle,sourceId=b.camps.find(c=>c.owner==='P')!.id;
  assert.equal(b.mapId,'A02');assert.ok(await s.action({kind:'dispatch',sourceId,targetId:neighbors(b,sourceId)[0]!}));
  const loaded=make();await loaded.load();assert.equal(loaded.page,'pause');assert.ok(loaded.match!.battle.hasPlayerDispatch);
  assert.equal(conquestProgress(loaded.profile!).cleared,0);
});

test('claim and deploy are separate durable operations even on failure or duplicate input',async()=>{
  const h=await setup(),{s,make}=h;ready(s.profile!);assert.ok(await s.startFormal());await finish(s,'win');
  const choice=s.profile!.choice!;assert.ok(choice.candidateIds.includes('logistics'));
  await s.claim('mobilize','again');assert.equal(s.page,'result');assert.equal(s.profile!.choice!.state,'pending');
  h.failNextOpening();await s.claim('logistics','again');
  assert.equal(s.page,'recovery');assert.equal(s.match,null);
  const restored=make();await restored.load();
  assert.equal(restored.page,'home');assert.equal(restored.selectedTemplate,'pass');
  assert.equal(restored.profile!.choice!.state,'claimed');assert.equal(restored.profile!.passiveLevels.logistics,1);
  await restored.claim('logistics','again');assert.equal(restored.match,null);
  assert.equal(restored.profile!.passiveLevels.logistics,1);
});

for(const [width,height,top,bottom] of [[390,844,47,34],[280,508,48,34],[280,466,44,28]] as const)
test('home and three direct rewards fit without scrolling at '+width+'x'+height,async()=>{
  const {s}=await setup();ready(s.profile!);
  const {v,tap,draw,d}=view(s);v.viewport={width,height,top,bottom};draw();
  for(const id of ['home-radial','home-pass','home-poisson','home-guandu','home-chibi','home-hulao','primary']){
    const r=v.regions.find(r=>r.id===id)!;assert.ok(r.h>=44&&r.y>=top&&r.y+r.h<=height-bottom,id);
  }
  if(height>=508)assert.ok(d.texts.some(t=>t.visible&&t.text.includes('试试 · 先占上方弓兵营')&&t.left>=12&&t.right<=width-12));
  tap('home-hulao');assert.ok(v.modal);v.escape();draw();assert.equal(s.selectedTemplate,'radial');
  assert.ok(await s.startFormal());await finish(s,'win');draw();
  const choices=v.regions.filter(r=>r.id.startsWith('choice-'));
  assert.equal(choices.length,3);assert.ok(choices.every(r=>r.h>=44&&r.y+r.h<=height-bottom-128));
  assert.equal(v.regions.find(r=>r.id==='result-rewards')!.label,'先选一项兵法');
  tap('choice-logistics');assert.ok(d.texts.some(t=>t.visible&&t.text.includes('到期')));
  tap('result-details');v.escape();draw();
  assert.equal(v.regions.find(r=>r.id==='again')!.label,'领取并进军渡江争锋');
  await s.claim('logistics','again');assert.equal(s.match!.battle.factions.find(f=>f.id==='P')!.passives.logistics,1);
});

test('after Hulao the first missed solo victory is offered, then the full route stays complete',async()=>{
  const {s,make}=await setup();ready(s.profile!);
  const win={rank:1,camps:6,troops:150,atMs:180000,won:true};
  s.profile!.conquest!.best={radial:{...win,won:false,rank:2},pass:win,poisson:win,guandu:win,chibi:win};
  assert.ok(await s.startFormal());await finish(s,'win');
  assert.equal(conquestSummary(s.profile!,s.profile!.latestResult!)!.action,'补征逐鹿中原');
  await s.claim(s.profile!.choice!.candidateIds[0]!,'again');assert.equal(s.match!.battle.mapId,'A01');
  await finish(s,'win');assert.equal(conquestSummary(s.profile!,s.profile!.latestResult!)!.action,'挑选战役再战');
  await s.claim(s.profile!.choice!.candidateIds[0]!,'again');assert.equal(s.page,'home');assert.equal(s.match,null);
  const loaded=make();await loaded.load();const {d,v,tap}=view(loaded);
  assert.ok(d.texts.some(t=>t.visible&&t.text==='已征服 6/6'));
  assert.equal(v.regions.find(r=>r.id==='primary')!.label,'挑选战役再战');
  tap('home-pass');assert.equal(v.regions.find(r=>r.id==='primary')!.label,'进军渡江争锋');
  assert.equal(openStages(loaded.profile!),6);
});

test('challenge exits keep puzzles, daily games and regular play distinct',async()=>{
  const {s}=await setup();ready(s.profile!);const {tap,v,draw}=view(s);
  tap('home-daily');tap('atlas-puzzle');tap('puzzle-practice');assert.ok(s.puzzleRun);
  await s.pause();draw();tap('save-home');draw();assert.equal(s.page,'puzzle');
  tap('back');assert.ok(v.regions.some(r=>r.id==='atlas-friends'));
  tap('atlas-daily');assert.equal(s.mapMode,'daily');tap('back');assert.equal(s.page,'atlas');
  tap('atlas-friends');assert.equal(s.page,'prepare');v.escape();draw();tap('back');
  assert.equal(s.page,'atlas');tap('back');assert.equal(s.page,'home');
  assert.equal(s.mapMode,'preset');assert.equal(s.challenge,null);assert.equal(s.selectedTemplate,'radial');
});

test('the first stage compares the second player until the advancing side holds second place',async()=>{
  const {s}=await setup();ready(s.profile!);assert.ok(await s.startFormal());const b=s.match!.battle;
  const {draw,d}=view(s),labels=()=>d.texts.filter(t=>t.visible).map(t=>t.text);
  b.hasPlayerDispatch=true;
  for(const c of b.camps)if(c.owner)c.garrison={P:15,E1:29,E2:20,E3:10}[c.owner]!;
  draw();assert.ok(labels().includes('暂列第 3 名'));assert.ok(labels().includes('距第二名差 5 兵'));
  const player=b.camps.find(c=>c.owner==='P')!;
  player.garrison=21;draw();assert.ok(labels().includes('暂列第 2 名'));assert.ok(labels().includes('保持前二'));
  player.garrison=15;draw();assert.ok(labels().includes('进前二'));
});

const routes=[
  ['radial','N2','N4','先占上方弓兵营','右路步兵营'],
  ['pass','N4','N6','先占右侧骑兵营','左桥绕到敌后'],
  ['poisson','N1','N2','向上抢箭塔','战鼓骑兵营'],
  ['guandu','N2','N4','向上夺西仓','骑兵突袭主城'],
  ['chibi','N8','N1','向右抢船','左岸骑兵营绕行'],
  ['hulao','N4','E3','先占左侧骑兵营','正面关楼'],
] as const;

for(const [stage,first,other,hint,alternative] of routes)test(`${stage} keeps the opening optional and shows a second route only in details`,async()=>{
  const {s}=await setup();const p=s.profile!;ready(p);
  for(const key of MAIN_ROUTE.slice(0,MAIN_ROUTE.indexOf(stage)))p.conquest!.best[key]={won:true,rank:1,camps:5,troops:100,atMs:180000};
  const {v,d,tap,draw}=view(s);
  const visible=()=>d.texts.filter(t=>t.visible).map(t=>t.text).join('');
  assert.ok(visible().includes('试试 · '+hint));assert.ok(!visible().includes(alternative));
  assert.ok(v.regions.find(r=>r.id==='home-'+stage)!.label.includes(hint));
  tap('home-prepare');const b=s.formalPreview,base=b.mapId+'-P1',to=b.mapId+'-'+first;
  tap('preview-'+base);assert.ok(v.modal!.body.includes(hint)&&v.modal!.body.includes(alternative));
  v.escape();draw();
  const roads=neighbors(b,base);assert.ok(roads.includes(to)&&roads.includes(b.mapId+'-'+other));
  if(stage==='hulao'){
    const orders=b.factions.find(f=>f.id==='P')!.orders!,deck=orders.equipped;
    orders.equipped=deck.map(id=>id==='feint'?'recall':id);
    tap('preview-A06-E3');assert.doesNotMatch(v.modal!.body,/火攻/);
    assert.match(v.modal!.body,/绕行/);v.escape();draw();orders.equipped=deck;
  }
  assert.ok(await s.startFormal());draw();const live=s.match!.battle;
  assert.deepEqual(live.topology,b.topology);
  if(stage!=='radial')assert.ok(visible().includes(hint),visible());
  const target=live.camps.find(c=>c.id===to)!,home=live.camps.find(c=>c.id===base)!;
  const garrison=home.garrison;home.garrison=1;draw();assert.ok(!visible().includes(hint));home.garrison=garrison;
  target.owner='E1';draw();assert.ok(!visible().includes(hint));target.owner=null;
  home.owner='E1';target.owner='P';draw();assert.ok(!visible().includes(hint));
  home.owner='P';target.owner=null;
  assert.ok(await s.action({kind:'dispatch',sourceId:base,targetId:b.mapId+'-'+other}));
  draw();assert.ok(!visible().includes(hint));assert.equal(s.match!.battle.armies[0]!.targetId,b.mapId+'-'+other);
});

test('from an empty save through second place, five victories, the missing conquest and reload',async()=>{
  const {s,make}=await setup(),{v,d,tap,draw}=view(s);
  const settle=async()=>{for(let i=0;i<100&&s.busy;i++)await new Promise(resolve=>setImmediate(resolve));assert.equal(s.busy,0);assert.equal(s.error,'');draw();};
  tap('primary');await settle();
  for(let i=0;i<40&&s.match;i++){
    const cue=firstLessonCue(s.match.battle);
    if(cue?.source&&cue.target)assert.ok(await s.action({kind:'dispatch',sourceId:cue.source.id,targetId:cue.target.id}));
    for(let t=0;t<20&&s.match;t++){s.tick(250);if(s.busy)await settle();}
  }
  await settle();assert.equal(s.page,'result');assert.equal(openStages(s.profile!),1);
  tap('start-formal');await settle();
  const previews=['三路渡河','战鼓助骑兵','夺粮仓','同军连船','重兵守关'];
  for(const [i,stage] of [...MAIN_ROUTE,'radial'].entries()){
    assert.equal(s.page,'battle');assert.equal(s.match!.battle.topology!.template,stage);
    // Keep normal orders and settlement. Control only the final standings at the deadline.
    await finish(s,i===0?'second':'win');await settle();
    const record=s.profile!.latestResult!,next=MAIN_ROUTE[i+1];
    assert.equal(record.openedStage,next);assert.equal(conquestProgress(s.profile!).cleared,i);
    assert.equal(openStages(s.profile!),Math.min(i+2,6));
    const lines=d.texts.filter(t=>t.visible).map(t=>t.text).join('');
    if(next)assert.ok(lines.includes('已开启 · '+TOPOLOGY_NAMES[next]+' · '+previews[i]),lines);
    else assert.ok(lines.includes(i===5?'待征服逐鹿中原':'六境皆定'),lines);
    if(i===0)assert.notEqual(s.profile!.choice?.state,'pending');
    else {
      const reward=s.profile!.choice!;assert.equal(reward.state,'pending');
      tap('choice-'+reward.candidateIds[0]);
    }
    const expected=next?'进军'+TOPOLOGY_NAMES[next]:i===5?'补征逐鹿中原':'挑选战役再战';
    assert.ok(v.regions.find(r=>r.id==='again')!.label.endsWith(expected));
    tap('again');await settle();
    if(i>0)assert.equal(s.profile!.choice!.state,'claimed');
  }
  const loaded=make();await loaded.load();assert.equal(loaded.page,'home');assert.equal(loaded.match,null);
  assert.equal(conquestProgress(loaded.profile!).complete,true);
  assert.deepEqual(loaded.profile!.passiveLevels,s.profile!.passiveLevels);
  assert.deepEqual(loaded.profile!.conquest,s.profile!.conquest);
});
