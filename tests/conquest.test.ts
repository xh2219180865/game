import assert from 'node:assert/strict';
import test from 'node:test';
import {GameSession} from '../src/app/session.ts';
import {envelopeFor,SLOT_KEYS} from '../src/app/storage.ts';
import {validateProfile} from '../src/app/validation.ts';
import {advanceBattle,applyBattleAction} from '../src/core/battle.ts';
import {advanceSimulation} from '../src/core/ai.ts';
import {encodeCampaign,parseCampaign} from '../src/core/campaign.ts';
import {openStages} from '../src/core/conquest.ts';
import {neighbors} from '../src/core/maps.ts';
import {freshProfile,observeTime,nextWeekAt,syncUnlocks,type Profile} from '../src/core/progress.ts';
import {PRESET_SEEDS,PRESET_TOPOLOGY} from '../src/core/topology.ts';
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
  v.wheel(1000);draw();tap('atlas-puzzle');assert.equal(s.page,'atlas');v.wheel(-1000);draw();
  tap('atlas-random');tap('atlas-daily');assert.equal(s.page,'atlas');assert.equal(s.mapMode,'preset');
  ready(s.profile!);draw();assert.ok(visible('4 种风向 ›'));tap('atlas-poisson');
  assert.ok(visible('解锁 1 · 逐鹿中原派兵进前二')&&visible('解锁 2 · 渡江争锋派兵独胜'));
  assert.ok(visible('先去逐鹿中原'));tap('atlas-prepare');assert.equal(s.page,'prepare');
  tap('prepare-atlas');v.escape();draw();assert.equal(s.page,'prepare');
  tap('prepare-atlas');tap('atlas-random');assert.equal(s.mapMode,'random');
  tap('prepare-atlas');tap('atlas-daily');assert.equal(s.mapMode,'daily');
  tap('prepare-atlas');tap('atlas-radial');assert.equal(s.mapMode,'daily');
  tap('atlas-prepare');assert.equal(s.mapMode,'preset');
  assert.deepEqual([...slots],before);
  tap('prepare-atlas');v.viewport={width:240,height:400,top:0,bottom:0};draw();assert.equal(v.regions.length,0);
});

test('a new stage leads to preparation after claiming, then an ordinary loss replays in one tap',async()=>{
  const {s}=await setup();ready(s.profile!);assert.ok(await s.startFormal());await finish(s,'win');
  const {v,d,tap,draw}=view(s);
  const wait=async()=>{for(let i=0;i<50&&s.busy;i++)await new Promise(resolve=>setImmediate(resolve));assert.equal(s.busy,0);};
  tap('choice-'+s.profile!.choice!.candidateIds[0]);
  assert.equal(v.regions.find(r=>r.id==='again')?.label,'领赏去布阵');
  tap('again');await wait();assert.equal(s.page,'prepare');assert.equal(s.selectedTemplate,'pass');
  assert.equal(s.profile!.choice!.state,'claimed');assert.ok(await s.startFormal());draw();await finish(s,'last');draw();
  assert.ok(d.texts.some(t=>t.visible&&t.text==='城数相同，少 10 兵'));
  assert.equal(v.regions.find(r=>r.id==='again')?.label,'再战一局');
  tap('again');await wait();assert.equal(s.page,'battle');assert.equal(s.match!.battle.mapId,'A02');
});

test('top two open the river, only a solo win opens the camps, rewards keep priority and best scores persist',async()=>{
  const {s,make}=await setup();ready(s.profile!);
  assert.equal(s.selectMap('bad' as never),false);assert.equal(s.selectMap('pass','preset'),false);
  assert.equal(await s.start('A03',false,s.nextTopology),false);assert.equal(s.error,'');
  assert.equal(await s.start('A03'),false);assert.equal(s.match,null);
  assert.ok(await s.startFormal());await finish(s,'second');assert.equal(s.page,'result',s.error);
  assert.match(view(s).v.regions.find(r=>r.id==='again')!.label,/布阵.*渡江争锋/);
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
  ['radial','A01-N4','barracks','A01-N5','先占右侧步兵营，增援后再争中心'],
  ['pass','A02-N4','relay','A02-N2','先占右侧骑兵营，再集兵争桥头'],
  ['poisson','A03-N1','archery','A03-N3','向上抢箭塔，向右夺骑兵营'],
] as const)test(`${key} opening follows a real road and can take the suggested camp on the first dispatch`,async()=>{
  const {s}=await setup();ready(s.profile!);s.profile!.conquest!.inherited=3;
  const {v,tap}=view(s);tap('home-atlas');tap('atlas-'+key);
  const label=v.regions.find(r=>r.id==='atlas-'+key)!.label;
  assert.ok(label.includes(tip));
  if(key==='poisson')assert.match(label,/派兵独胜，开启官渡之战/);
  else assert.doesNotMatch(label,/，开启/);
  tap('atlas-prepare');
  const b=structuredClone(s.formalPreview),home=b.camps.find(c=>c.owner==='P')!,target=b.camps.find(c=>c.id===first)!;
  assert.equal(target.type,type);assert.equal(target.owner,null);
  if(key!=='poisson')assert.ok(target.x>home.x);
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
  tap('home-atlas');
  const action=()=>v.regions.find(r=>r.id==='atlas-prepare')!;
  const old=action();assert.equal(old.label,'布阵 · 群雄连营');
  const b=s.formalPreview,base=b.camps.find(c=>c.owner==='P')!;
  assert.equal(b.mapId,'A03');assert.equal(b.topology?.version,8);
  assert.deepEqual(neighbors(b,base.id).sort(),['A03-N1','A03-N2']);
  const tower=b.camps.find(c=>c.id==='A03-N1')!,relay=b.camps.find(c=>c.id==='A03-N2')!;
  assert.ok(tower.y<base.y&&relay.x>base.x);
  assert.deepEqual([tower.ability,relay.type,relay.ability],['tower','relay','drum']);
  assert.ok(d.texts.some(t=>t.visible&&t.text.includes('向上抢箭塔，向右夺骑兵营')));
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
  tap('home-atlas');v.viewport={width,height,top:47,bottom:34};draw();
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
  for(const id of ['atlas-random','atlas-daily','atlas-lessons'])seek(id);
  tap('back');assert.equal(s.page,'home');assert.equal(JSON.stringify(s.profile),before);assert.deepEqual([...slots],bytes);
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
  const {tap,v}=view(loaded);tap('home-atlas');tap('atlas-guandu');tap('atlas-prepare');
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
  const {v,tap}=view(s);tap('home-atlas');tap('atlas-chibi');tap('atlas-prepare');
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
  const {v,tap,d}=view(s);tap('home-atlas');tap('atlas-hulao');tap('atlas-prepare');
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
