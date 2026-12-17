import test from 'node:test';
import assert from 'node:assert/strict';
import {dailyPuzzle,preparePuzzle,puzzleCleared,PUZZLES} from '../src/core/puzzles.ts';
import {applyBattleAction,factionOf} from '../src/core/battle.ts';
import {advanceSimulation} from '../src/core/ai.ts';
import {depotSources,emptyPassives} from '../src/core/config.ts';
import {syncUnlocks} from '../src/core/progress.ts';
import {GameSession} from '../src/app/session.ts';
import {validateProfile} from '../src/app/validation.ts';
import {GameView} from '../src/render/game.ts';
import {canvasRecorder} from './canvas-recorder.ts';

const midnight=Date.parse('2026-12-16T00:00:00+08:00');
async function setup(now=midnight){
  const data=new Map<string,string>(),events=[],messages=[];
  let offline=false;
  const make=()=>new GameSession({storage:{
    async read(k){return data.get(k)??null;},
    async write(k,v){if(offline)throw Error('offline');data.set(k,v);},
    async remove(k){data.delete(k);},
  },now:()=>now,random:()=>.42,events:batch=>events.push(...batch),notify:m=>messages.push(m)});
  const s=make();await s.load();
  Object.assign(s.profile,{firstDragCompleted:true,tutorialFirstWins:['L01'],tutorialLessons:['L01']});
  syncUnlocks(s.profile);s.page='atlas';
  assert.ok(s.openPuzzle());
  return {s,make,data,events,messages,fail(){offline=true;},time(t){now=t;}};
}
function advance(s,until){
  s.beginPuzzleClock();
  while(s.page==='battle'&&!s.busy&&s.match.battle.gameMs<until)s.tick(Math.min(137,until-s.match.battle.gameMs));
}
async function finish(s){
  advance(s,s.match.battle.deadlineMs);
  for(let i=0;i<50&&s.busy;i++)await new Promise(resolve=>setImmediate(resolve));
  assert.equal(s.busy,0);
}
async function solve(s){
  for(const {atMs,move} of s.puzzleRun.puzzle.solution){
    advance(s,atMs);assert.ok(await s.action(move));
  }
  await finish(s);
}

test('invalid dates, positions, objectives, maps, unavailable orders and unproven solutions are rejected',()=>{
  assert.throws(()=>dailyPuzzle('2026-02-30'));
  const p=PUZZLES.find(p=>p.id==='west-v2');
  for(const change of [{targetId:'missing'},{durationMs:-1},{durationMs:1e9},{cards:[]},{cards:['feint','feint']},
    {cards:['empty-city']},{cards:['feint']},{cards:['march']},{solution:[]},{solution:[{atMs:0,move:{kind:'dispatch',sourceId:'A01-P1',targetId:'A01-N4'}}]},
    {topology:{...p.topology,seed:102}},{positions:[...p.positions,p.positions[0]]},
    {positions:[{...p.positions[0],owner:'E'}]},{positions:[{...p.positions[0],garrison:99}]},
    {raid:{sourceId:'A01-P1',targetId:'A01-N4'}},{solution:[{...p.solution[0],atMs:p.durationMs}]}]){
    assert.throws(()=>preparePuzzle({...p,...change}),RangeError,JSON.stringify(change));
  }
});

test('ten distinct puzzles rotate once per cycle and each opens, retries and saves its own score',async()=>{
  const titles=['一兵之差','火烧连营','围魏救赵','绝地反击','断其援路','箭无虚发','空城退敌','千里驰援','乌巢劫粮','赤壁借火'];
  assert.deepEqual(PUZZLES.map(p=>p.title),titles);
  assert.equal(new Set(PUZZLES.map(p=>p.id)).size,titles.length);
  for(const [i,p] of PUZZLES.entries()){
    const day=midnight+(i-3)*86400000;
    const {s,make}=await setup(day);
    assert.equal(s.todayPuzzle.puzzle,p);
    assert.equal(dailyPuzzle(new Date(day+8*3600000+10*86400000).toISOString().slice(0,10)),p);
    const before=structuredClone(s.profile),d=canvasRecorder(),v=new GameView(d.ctx,s);
    v.viewport={width:390,height:844,top:47,bottom:34};v.draw(0);
    assert.ok(d.texts.some(t=>t.text===p.title));
    if(p.id==='arrows-v1')assert.ok(d.texts.some(t=>t.text.includes('3 队共 17 兵')&&t.text.includes('底部中营')));
    assert.ok(s.startPuzzle(s.today,false));v.draw(1);
    assert.deepEqual(v.regions.filter(r=>r.id.startsWith('card-')).map(r=>r.id),p.cards.map(id=>'card-'+id));
    await finish(s);assert.equal(s.puzzleRun.outcome,'failed');v.draw(2000);
    assert.ok(d.texts.some(t=>t.text.startsWith('提示 · ')));
    assert.deepEqual(s.profile,before);
    assert.ok(s.startPuzzle(s.today,false));await solve(s);v.draw(4000);
    assert.equal(s.puzzleRun.outcome,'cleared');
    if(p.cards.includes('ambush'))assert.ok(d.texts.some(t=>t.text.includes('↔')));
    if(p.id==='chain-v1'){
      assert.ok(d.texts.some(t=>t.text.includes('火攻南中船')));
      assert.ok(d.texts.some(t=>t.text.includes('→ 南首船')));
    }
    if(p.id==='grain-v1')assert.ok(d.texts.some(t=>t.text.includes('箭雨西仓')));
    const best={date:s.today,id:p.id,moves:p.solution.length};
    assert.deepEqual(s.profile,{...before,puzzleBest:best});
    const reload=make();await reload.load();assert.deepEqual(reload.todayPuzzle.best,best);
  }
});

test('opening waves reject invalid counts and cannot dispatch more than the source can afford',()=>{
  const p=PUZZLES.find(p=>p.id==='arrows-v1');
  for(const waves of [0,-1,1.5,5,Infinity]){
    assert.throws(()=>preparePuzzle({...p,raid:{...p.raid,waves}}),RangeError);
  }
});

// Change one decision at a time. Counterexamples must be legal orders, not rejected input.
const ordinary=step=>({...step,move:{...step.move,march:false}});
const at=(step,atMs)=>({...step,atMs});
const cases={
  'one-v1':{
    miss:([raise,send])=>[raise,at(send,3200)],
    proof:({events},miss)=>{
      assert.equal(events.find(e=>e.type==='capture'&&e.faction==='P').amount,1);
      assert.equal(events.find(e=>e.type==='dispatch').amount,miss.events.find(e=>e.type==='dispatch').amount+1);
    },
  },
  'west-v2':{miss:([,send])=>[send],proof:({events})=>assert.ok(events.some(e=>e.combo==='raid'))},
  'divert-v1':{
    miss:([send])=>[ordinary(send)],
    proof:({b})=>{assert.ok(b.highlights.diversion);assert.equal(b.camps.find(c=>c.id==='A01-P1').owner,'E2');},
  },
  'south-v1':{
    miss:()=>[{atMs:2000,move:{kind:'card',cardId:'barrage',targetId:'A01-N4'}}],
    proof:({events})=>assert.ok(events.some(e=>e.rampartBlocked>0)),
  },
  'cut-v1':{miss:([,send])=>[send],proof:({events})=>assert.ok(events.some(e=>e.combo==='cutoff'))},
  'arrows-v1':{
    miss:([send,arrows])=>[send,at(arrows,3000)],
    proof:({b,events})=>{
      assert.equal(b.highlights.barrageArmies,3);
      assert.equal(events.filter(e=>e.type==='army-loss'&&e.reason==='barrage').length,3);
    },
  },
  'delay-v1':{
    miss:([ambush])=>[at(ambush,4200)],
    proof:({b})=>assert.ok(b.armies.some(a=>a.targetId==='A01-P1'&&a.arrivalAtMs>b.deadlineMs)),
  },
  'relief-v1':{miss:([send])=>[ordinary(send)],proof:({events})=>assert.ok(events.some(e=>e.combo==='relief'))},
  'grain-v1':{
    miss:([,send])=>[send],
    proof:({b},miss)=>{
      const supply=(b,id)=>depotSources(b,b.camps.find(c=>c.id===id),b.gameMs);
      assert.equal(supply(miss.b,'A04-E2'),1);assert.equal(supply(b,'A04-E2'),0);
      assert.equal(supply(b,'A04-P1'),1);
    },
  },
  'chain-v1':{
    miss:([fire,send])=>[send,at(fire,6000)],
    proof:({events})=>assert.ok(events.some(e=>e.type==='fire-spread'&&e.sourceId==='A05-N7'&&e.targetId==='A05-N8')),
  },
};

for(const p of PUZZLES)test(p.id+' solution and losing alternative replay identically across slices, waiting fails',()=>{
  const run=(steps,slice)=>{
    const b=preparePuzzle(p),events=[];
    const to=(t)=>{while(b.gameMs<t&&!b.result)events.push(...advanceSimulation(b,Math.min(t,b.gameMs+slice)));};
    assert.deepEqual(factionOf(b,'P').orders.equipped,p.cards);
    for(const {atMs,move} of steps){
      to(atMs);
      const r=applyBattleAction(b,{...move,faction:'P',sequence:factionOf(b,'P').lastActionSequence+1});
      assert.ok(r.ok,r.reason);events.push(...r.events);
    }
    to(p.durationMs);assert.ok(b.result);return {b,events};
  };
  const replay=(steps,won)=>{
    const direct=run(steps,Infinity);
    assert.deepEqual(run(steps,113),direct);
    assert.equal(puzzleCleared(direct.b,p),won);
    return direct;
  };
  const {miss,proof}=cases[p.id];
  proof(replay(p.solution,true),replay(miss(p.solution),false));
  const idle=preparePuzzle(p);advanceSimulation(idle,p.durationMs);
  assert.ok(idle.result);assert.equal(puzzleCleared(idle,p),false);
});

test('last millisecond before the opening raid can save the city, arrival first closes input',async()=>{
  for(const offset of [-1,0]){
    const {s}=await setup();assert.ok(s.startPuzzle(s.today,true));
    const b=s.match.battle;
    advance(s,b.armies[0].arrivalAtMs+offset);
    assert.equal(await s.action(s.puzzleRun.puzzle.solution[0].move),offset<0);
    await finish(s);assert.equal(s.puzzleRun.outcome,offset<0?'cleared':'failed');
  }
});

test('practice ignores loadout and weekly bonuses, rejects illegal actions, never changes saves or scores',async()=>{
  const {s,data,make,events}=await setup(midnight-1);
  s.profile.passiveLevels.farming=3;s.selectDifficulty('elite');
  const slots=[...data],before=structuredClone(s.profile);
  assert.ok(s.startPuzzle(s.today,true));const b=s.match.battle;
  assert.deepEqual(factionOf(b,'P').passives,emptyPassives());assert.equal(b.ai.difficulty,'normal');
  assert.equal(await s.action({kind:'card',cardId:'supply',targetId:'A01-P1'}),false);
  assert.equal(await s.action({kind:'dispatch',sourceId:'missing',targetId:'A01-N2'}),false);
  assert.equal(await s.startFormal(),false);
  await solve(s);assert.equal(s.puzzleRun.outcome,'cleared');assert.deepEqual(s.puzzleRun.steps,s.puzzleRun.puzzle.solution);
  assert.equal(events.at(-1).faction,'P');assert.deepEqual(s.profile,before);
  assert.ok(!s.startPuzzle(s.today,false));assert.ok(s.startPuzzle(s.today,true));
  assert.deepEqual(s.puzzleRun.steps,[]);assert.equal(s.match.battle.gameMs,0);
  await s.pause();await s.forfeit();assert.equal(s.match,null);assert.equal(s.page,'puzzle');
  assert.deepEqual([...data],slots);
  const reload=make();await reload.load();assert.equal(reload.match,null);
});

test('same-day challenge saves fewer successful orders only, no settlement, prize or resume slot',async()=>{
  const {s,make,data}=await setup(),profile=structuredClone(s.profile);
  const start=()=>assert.ok(s.startPuzzle(s.today,false));
  start();await finish(s);assert.equal(s.puzzleRun.outcome,'failed');assert.equal(s.profile.puzzleBest,undefined);
  start();assert.ok(await s.action({kind:'card',cardId:'barrage',targetId:'A01-N4'}));
  await solve(s);assert.equal(s.profile.puzzleBest.moves,2);
  start();await solve(s);assert.equal(s.puzzleRun.outcome,'cleared');
  const best={date:s.today,id:'south-v1',moves:1};assert.deepEqual(s.profile,{...profile,puzzleBest:best});
  const previous=[...data];start();await solve(s);assert.deepEqual([...data],previous);
  await s.resume();assert.equal(s.page,'result');
  const reload=make();await reload.load();assert.deepEqual(reload.profile.puzzleBest,best);assert.equal(reload.page,'home');
  for(const invalid of [{moves:0},{moves:-1},{moves:.5},{date:'2026-12-17'},{id:''},{steps:[]}]){
    assert.throws(()=>validateProfile({...s.profile,puzzleBest:{...best,...invalid}}),/残局成绩/);
  }
});

test('midnight changes preview, rejects stale starts and expires an ongoing game even across a week',async()=>{
  for(const next of [midnight,midnight+5*86400000]){
    const {s,time,data}=await setup(midnight-1);const old=s.today,preview=s.todayPuzzle,slots=[...data];
    assert.ok(s.startPuzzle(old,false));await s.suspend();time(next);await s.resume();await solve(s);
    assert.equal(s.puzzleRun.outcome,'expired');assert.deepEqual([...data],slots);
    assert.ok(!s.startPuzzle(old,false));assert.equal(s.page,'puzzle');assert.equal(s.match,null);
    if(next===midnight)assert.notEqual(s.todayPuzzle.puzzle.id,preview.puzzle.id);
    assert.ok(!s.startPuzzle(old,true));assert.ok(s.startPuzzle(s.today,true));
  }
});

test('next day clears the best on load, failed writes enter recovery without losing a previous save',async()=>{
  const {s,make,time,fail,data}=await setup();
  assert.ok(s.startPuzzle(s.today,false));await solve(s);
  time(midnight+86400000);const reload=make();await reload.load();assert.equal(reload.profile.puzzleBest,undefined);
  reload.page='atlas';reload.openPuzzle();const slots=[...data];fail();
  assert.ok(reload.startPuzzle(reload.today,false));await solve(reload);
  assert.equal(reload.page,'recovery');assert.equal(reload.recoveryKind,'write');assert.equal(reload.match,null);
  assert.deepEqual([...data],slots);assert.equal(reload.profile.puzzleBest,undefined);
});

test('paused regular game and pending choice block puzzle entry without overwriting the save',async()=>{
  const {s,data}=await setup();s.page='prepare';assert.ok(await s.startFormal());await s.pause('home');
  const slots=[...data],id=s.match.battle.id;s.page='atlas';assert.ok(!s.openPuzzle());assert.ok(!s.startPuzzle(s.today,true));
  assert.equal(s.match.battle.id,id);assert.deepEqual([...data],slots);
  const other=(await setup()).s;other.profile.choice={state:'pending'};
  assert.ok(!other.startPuzzle(other.today,false));
});

test('portrait controls, Escape pause, protected viewport, retry and result report follow the puzzle goal',async()=>{
  const {s}=await setup(),d=canvasRecorder(),v=new GameView(d.ctx,s);
  const draw=()=>{d.texts.length=0;v.draw(2000);assert.equal(d.depth(),0);};
  const tap=id=>{const r=v.regions.find(r=>r.id===id);assert.ok(r,id);r.run();draw();};
  v.viewport={width:390,height:844,top:47,bottom:34};draw();tap('puzzle-start');
  assert.equal(s.puzzleRun.waitingStart,true);
  assert.ok(d.texts.some(t=>t.text==='待开表'));
  assert.ok(v.regions.some(r=>r.id==='puzzle-begin'));
  s.tick(500);assert.equal(s.match.battle.gameMs,0,'puzzle clock stays frozen before first move or tap');
  assert.deepEqual(v.regions.filter(r=>r.id.startsWith('card-')).map(r=>r.id),['card-rampart','card-barrage']);
  assert.ok(!d.texts.some(t=>t.text==='城多者胜'));
  tap('puzzle-begin');assert.equal(s.puzzleRun.waitingStart,false);
  advance(s,300);v.escape();draw();assert.equal(s.page,'pause');
  s.returnPage='prepare';tap('pause-settings');tap('back');assert.equal(s.page,'pause');assert.equal(s.returnPage,'prepare');
  const frozen=structuredClone(s.match);s.tick(250);assert.deepEqual(s.match,frozen);
  tap('resume');assert.equal(s.match.battle.gameMs,300);
  v.viewport={width:240,height:400,top:0,bottom:0};draw();assert.equal(v.regions.length,0);assert.equal(s.page,'pause');
  v.viewport={width:280,height:508,top:16,bottom:12};draw();tap('puzzle-restart');assert.equal(s.match.battle.gameMs,0);assert.equal(s.puzzleRun.waitingStart,true);
  // First valid action also unfreezes the puzzle clock automatically.
  assert.ok(await s.action(s.puzzleRun.puzzle.solution[0].move));assert.equal(s.puzzleRun.waitingStart,false);
  v.escape();draw();tap('puzzle-restart');assert.equal(s.puzzleRun.waitingStart,true);
  await solve(s);draw();assert.ok(d.texts.some(t=>t.visible&&t.text==='破局成功'));
  assert.ok(d.texts.some(t=>t.text.includes('铁壁')));tap('puzzle-retry');await finish(s);draw();
  assert.ok(d.texts.some(t=>t.text==='未能破局'));v.escape();draw();assert.equal(s.page,'puzzle');
  v.escape();draw();assert.equal(s.page,'atlas');v.escape();assert.equal(s.page,'prepare');
});
