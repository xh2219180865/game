import test from 'node:test';
import assert from 'node:assert/strict';
import {GameSession} from '../src/app/session.ts';
import {validateBattle} from '../src/app/validation.ts';
import {advanceSimulation} from '../src/core/ai.ts';
import {encodeCampaign,parseCampaign} from '../src/core/campaign.ts';
import {isDecisive} from '../src/core/pace.ts';
import {dispatchPreview} from '../src/render/battle-presentation.ts';
import {advanceBattle,applyBattleAction,factionOf} from '../src/core/battle.ts';
import {armyPosition} from '../src/core/geometry.ts';
import {battleMap,neighbors} from '../src/core/maps.ts';
import {placeAmbush,roadId} from '../src/core/maneuvers.ts';
import {syncUnlocks} from '../src/core/progress.ts';
import {cooldownLeft} from '../src/core/tactics.ts';
import type {Point} from '../src/core/types.ts';
import {GameView} from '../src/render/game.ts';
import {canvasRecorder} from './canvas-recorder.ts';

async function field(challenge?:string){
  const slots=new Map<string,string>();
  const s=new GameSession({storage:{
    async read(k){return slots.get(k)??null;},async write(k,v){slots.set(k,v);},async remove(){throw Error('unexpected reset');}
  },now:()=>1796263200000,random:()=>.3,notify(){},events(){}});
  await s.load();
  Object.assign(s.profile!,{firstDragCompleted:true,tutorialFirstWins:['L01'],tutorialLessons:['L01'],highestRankPoints:180});
  syncUnlocks(s.profile!);
  assert.ok(await s.selectStrategies(['ambush','recall','feint','march','mobilize','rampart']));
  s.selectMap('radial','preset');
  if(challenge)assert.ok(s.importCampaign(challenge));
  assert.ok(await s.startFormal());
  const d=canvasRecorder(),v=new GameView(d.ctx,s);
  v.viewport={width:390,height:844,top:47,bottom:34};v.draw(0);
  const probe=v as unknown as {point(p:Point):Point;maneuverTarget(card:'ambush'|'recall',x:number,y:number):string|null};
  function center(id:string){
    const r=v.regions.find(r=>r.id===id)!;
    return {x:r.x+r.w/2,y:r.y+r.h/2};
  }
  function tap({x,y}:Point){v.down(1,x,y);v.up(1,x,y);}
  async function idle(){
    for(let i=0;i<100&&s.busy;i++)await new Promise(resolve=>setImmediate(resolve));
    assert.equal(s.busy,0);assert.equal(s.error,'');
  }
  return {s,v,d,probe,tap,center,idle};
}

test('aim uses one fractional simulation clock for cooldown, AI and deadline, cancel restores normal ticks',async()=>{
  const {s,v,center,tap,probe,idle}=await field();
  const home=s.match!.battle.camps.find(c=>c.owner==='P')!;
  const p=probe.point(home);
  v.down(1,p.x,p.y);assert.equal(v.aiming,false);v.cancel();
  tap(center('card-mobilize'));v.draw(10);tap(p);await idle();v.draw(20);
  assert.equal(v.aiming,false);
  const b=s.match!.battle,player=factionOf(b,'P')!;
  const left=cooldownLeft(b,player,'mobilize');
  tap(center('card-mobilize'));assert.equal(v.aiming,false);v.draw(30);
  const card=center('card-feint');
  v.down(1,card.x,card.y);assert.ok(v.aiming);
  for(let i=0;i<60;i++)s.tick(i%3===0?16:17,v.aiming);
  assert.equal(b.gameMs,350);assert.equal(cooldownLeft(b,player,'mobilize'),left-350);
  v.up(1,card.x,card.y);assert.ok(v.aiming);v.draw(1030);
  s.tick(100,v.aiming);assert.equal(b.gameMs,385);
  v.escape();assert.equal(v.aiming,false);s.tick(100,v.aiming);assert.equal(b.gameMs,485);
  assert.equal(b.deadlineMs,180000);
  const reference=structuredClone(b);advanceSimulation(reference,5100);
  advanceSimulation(b,5000);v.draw(1100);tap(center('card-march'));assert.ok(v.aiming);
  s.tick(100,v.aiming);await idle();assert.deepEqual(s.match!.battle,reference);
  await s.pause();v.draw(1200);assert.equal(v.aiming,false);s.tick(250,true);
  await s.resume();v.draw(1300);assert.equal(v.card,null);s.tick(100,v.aiming);
  assert.equal(s.match!.battle.gameMs,5200);
});

for(const drag of [false,true])test(`ambush ${drag?'drag':'tap'} snaps along the visible road and rejects city centres and UI`,async()=>{
  const {s,v,probe,tap,center,idle}=await field(),b=s.match!.battle;
  const roads=battleMap(b).roads;
  let far:Point|undefined,expected='';
  for(const [a,z] of roads){
    const [p,q]=[a,z].map(id=>probe.point(b.camps.find(c=>c.id===id)!));
    const length=Math.hypot(p.x-q.x,p.y-q.y);
    assert.equal(probe.maneuverTarget('ambush',p.x,p.y),null);
    for(const ratio of [.25,.5,.75]){
      const x=p.x+(q.x-p.x)*ratio,y=p.y+(q.y-p.y)*ratio;
      assert.equal(probe.maneuverTarget('ambush',x,y),roadId(a,z));
      if(length>160&&ratio===.75){far={x,y};expected=roadId(a,z);}
    }
  }
  assert.ok(far);const card=center('card-ambush');
  v.down(1,card.x,card.y);v.move(1,20,50);v.up(1,20,50);
  assert.equal(v.aiming,false);assert.equal(b.ambushes!.length,0);v.draw(50);
  if(drag){v.down(1,card.x,card.y);v.move(1,far.x,far.y);v.draw(150);assert.ok(v.aiming);v.up(1,far.x,far.y);}
  else{tap(card);v.draw(150);tap(far);}
  await idle();assert.equal(v.aiming,false);
  assert.deepEqual(s.match!.battle.ambushes!.map(z=>z.roadId),[expected]);validateBattle(s.match!.battle);
});

for(const badge of [false,true])test(`recall prioritizes the moving column via ${badge?'its pennant':'a near-city drag'}`,async()=>{
  const {s,v,d,probe,center,tap,idle}=await field();
  const home=s.match!.battle.camps.find(c=>c.owner==='P')!;
  assert.ok(await s.action({kind:'dispatch',sourceId:home.id,targetId:neighbors(s.match!.battle,home.id)[0]!}));
  const b=s.match!.battle,a=b.armies[0]!;
  // On the expanded road, sample the same 28–40 px recall annulus earlier.
  advanceSimulation(b,badge?3000:750);v.draw(50);
  const p=probe.point(armyPosition(a,b.gameMs)),city=probe.point(home),card=center('card-recall');
  if(badge){
    tap(card);d.texts.length=0;v.draw(100);
    const label=d.texts.find(t=>t.text===String(a.remainingCount)&&Math.abs(t.x-p.x)<12)!;
    assert.ok(Math.hypot(label.x-p.x,label.y-p.y)>40);tap(label);
  }else{
    const dist=Math.hypot(p.x-city.x,p.y-city.y);
    assert.ok(dist>28&&dist<40);
    v.down(1,card.x,card.y);v.move(1,city.x,city.y);v.draw(100);v.up(1,city.x,city.y);
  }
  await idle();assert.equal(v.aiming,false);
  const live=s.match!.battle;
  assert.equal(live.armies[0]!.maneuver?.returning,true);assert.equal(live.armies[0]!.targetId,home.id);
  assert.equal(probe.maneuverTarget('recall',p.x,p.y),null);validateBattle(live);
});

test('ordinary short-road ETA matches preview, saved departure speed and the reaction window',async()=>{
  const {s}=await field(),b=s.match!.battle;
  const home=b.camps.find(c=>c.owner==='P')!,target=b.camps.find(c=>c.id==='A01-N4')!;
  const eta=dispatchPreview(b,home,target,false).travelMs;
  assert.ok(eta>=4750&&eta<=5250,`short edge took ${eta}ms`);
  assert.ok(await s.action({kind:'dispatch',sourceId:home.id,targetId:target.id}));
  const live=s.match!.battle;
  assert.equal(live.armies[0]!.arrivalAtMs,eta);validateBattle(live);
  live.armies[0]!.speed=48.01;
  assert.throws(()=>validateBattle(live),/速度/);
});

for(const march of [false,true])test(`departure with known traps matches the actual arrival event (march=${march})`,async()=>{
  for(const [lifetime,slowed] of [[0,false],[1,false],[2500,true],[10000,true]] as const){
    const {s}=await field(),b=s.match!.battle;
    const source=b.camps.find(c=>c.owner==='P')!,target=b.camps.find(c=>c.id==='A01-N4')!;
    advanceBattle(b,753);
    const road=roadId(source.id,target.id);
    placeAmbush(b,road,'P');
    const base=dispatchPreview(b,source,target,march);
    assert.equal(base.ambushed,false);
    b.ambushes!.push({roadId:road,faction:'E1',untilMs:b.gameMs+lifetime,triggered:true});
    const before=structuredClone(b),preview=dispatchPreview(b,source,target,march);
    assert.ok(preview.valid);
    assert.equal(preview.ambushed,slowed);
    if(slowed)assert.ok(preview.travelMs>base.travelMs);
    assert.equal(preview.normalMs,dispatchPreview(b,source,target,false).travelMs);
    assert.deepEqual(b,before);
    const at=b.gameMs+preview.travelMs;
    assert.ok(applyBattleAction(b,{kind:'dispatch',faction:'P',sequence:1,sourceId:source.id,targetId:target.id,march}).ok);
    assert.equal(b.armies[0]!.arrivalAtMs,at);
    assert.ok(!advanceBattle(b,at-1).some(e=>e.type==='arrival'));
    assert.deepEqual(advanceBattle(b,at).filter(e=>e.type==='arrival').map(e=>[e.targetId,e.atMs]),[[target.id,at]]);
  }
});

async function raceField(width=390){
  const {s,v,d,probe,center,tap}=await field(),b=s.match!.battle;
  const city=(id:string)=>b.camps.find(c=>c.id==='A01-'+id)!;
  const source=city('P1'),target=city('N4');
  advanceBattle(b,500);
  target.owner='E1';
  const send=(id:string,sequence:number)=>{
    const from=city(id);
    assert.ok(applyBattleAction(b,{kind:'dispatch',faction:from.owner!,sourceId:from.id,targetId:target.id,sequence}).ok);
    return b.armies.at(-1)!;
  };
  const aid=send('E1',1);
  v.viewport={width,height:width===280?508:844,top:16,bottom:12};
  let clock=0;
  const draw=()=>{
    d.texts.length=0;v.draw(++clock);assert.equal(d.depth(),0);
    return d.texts.map(t=>t.text).join('|');
  };
  function drag(march=false){
    draw();
    if(march){tap(center('card-march'));draw();}
    const p=probe.point(source),q=probe.point(target);
    v.down(1,p.x,p.y);v.move(1,q.x,q.y);
  }
  return {b,v,d,probe,city,source,target,aid,send,draw,drag};
}

test('same displayed tenth distinguishes one millisecond either way and exact fire expiry',async()=>{
  const {b,source,target,aid,draw,drag,v}=await raceField();
  const at=b.gameMs+dispatchPreview(b,source,target,false).travelMs;
  drag();
  for(const [delta,label] of [[1,'早到 1 毫秒'],[0,'同时抵达'],[-1,'晚到 1 毫秒']] as const){
    target.feintUntil=aid.arrivalAtMs=at+delta;
    const before=structuredClone(b),text=draw();
    assert.ok(text.includes(label));
    if(delta){
      assert.ok(text.includes(`到达 ${((at-b.gameMs)/1000).toFixed(3)} 秒`));
      assert.ok(text.includes(`援军 ${((at+delta-b.gameMs)/1000).toFixed(3)} 秒到`));
    }
    assert.ok(text.includes(delta>0?'抵达时火攻仍有效':'抵达时火攻已结束'));
    assert.doesNotMatch(text,/必胜|保证|早到 0\.0 秒|晚到 0\.0 秒/);
    assert.deepEqual(b,before);
  }
  source.garrison=1;
  const invalid=draw();
  assert.match(invalid,/至少需要/);assert.doesNotMatch(invalid,/援军|抵达时|同时抵达/);
  v.cancel();
});

test('an arrival at the deadline counts, a later order cannot race it',async()=>{
  const {b,source,target,aid,draw,drag}=await raceField();
  b.pace=undefined;
  const at=b.gameMs+dispatchPreview(b,source,target,false).travelMs;
  aid.arrivalAtMs=b.deadlineMs=at;
  drag();assert.match(draw(),/同时抵达/);
  aid.arrivalAtMs++;assert.doesNotMatch(draw(),/援军/);
  aid.arrivalAtMs=b.deadlineMs=at-1;
  const late=draw();assert.match(late,/超过本局时限/);assert.doesNotMatch(late,/早到|晚到|同时抵达/);
});

test('new orders, losses and ownership changes select the first live defender independently of third parties',async()=>{
  const {b,source,target,city,aid,send,draw,drag}=await raceField();
  const at=b.gameMs+dispatchPreview(b,source,target,false).travelMs;
  aid.arrivalAtMs=at+800;
  drag();assert.match(draw(),/蓝方援军.*早到 0.8 秒/);
  const own=send('P1',1);own.arrivalAtMs=at-2000;
  const other=city('N5');other.owner='E2';other.garrison=20;
  const green=send('N5',1);green.arrivalAtMs=at-1000;
  const next=send('E1',2);next.arrivalAtMs=at-500;
  const mixed=draw();
  assert.match(mixed,/蓝方援军.*晚到 0.5 秒/);assert.match(mixed,/第三方 绿方 10 兵/);
  next.remainingCount=0;assert.match(draw(),/蓝方援军.*早到 0.8 秒/);
  target.owner='E2';assert.match(draw(),/绿方援军.*晚到 1.0 秒/);
  factionOf(b,'E2')!.eliminated=true;assert.doesNotMatch(draw(),/援军|同时抵达/);
  for(const owner of [null,'P'] as const){
    target.owner=owner;assert.doesNotMatch(draw(),/援军|第三方|同时抵达/);
  }
});

for(const width of [280,390])test(`switch to march replans ambush, fire and race without covering the drop site at ${width}`,async()=>{
  const {b,v,d,probe,source,target,aid,draw,drag}=await raceField(width);
  placeAmbush(b,roadId(source.id,target.id),'E1');b.ambushes![0]!.triggered=true;
  const p=dispatchPreview(b,source,target,true);
  target.feintUntil=aid.arrivalAtMs=b.gameMs+Math.floor((p.normalMs+p.travelMs)/2);
  const before=structuredClone(b);
  drag();assert.match(draw(),/晚到.*伏兵减速.*火攻已结束/);
  v.escape();assert.doesNotMatch(draw(),/援军|伏兵减速|抵达时/);
  drag(true);assert.match(draw(),/早到.*伏兵减速.*火攻仍有效/);
  for(const t of d.texts.filter(t=>/援军|伏兵减速|出征 |普通 .*急行/.test(t.text))){
    assert.ok(t.left>=8&&t.right<=width-8,t.text);
    assert.ok(Math.abs(t.y-probe.point(target).y)>32,t.text);
  }
  const q=probe.point(source);v.move(1,q.x,q.y);v.up(1,q.x,q.y);
  assert.doesNotMatch(draw(),/援军|伏兵减速|抵达时/);assert.deepEqual(b,before);
});

for(const durationMs of [180000,240000] as const)test(`aim crosses decisive and challenge deadline in game time at ${durationMs}`,async()=>{
  const challenge=encodeCampaign({fair:true,engagementVersion:1,tuningVersion:1,topology:{version:4,template:'radial',seed:101},
    durationMs,difficulty:'normal',aiVersion:2,passives:{farming:0,logistics:0,fortification:0},
    score:{atMs:durationMs-1000,camps:5,troops:75,rank:1,won:true}});
  const {s,v,center,tap,idle}=await field(challenge);
  const b=s.match!.battle;for(const f of b.factions)f.nextAiAtMs=durationMs+1;
  advanceSimulation(b,durationMs*.75-35);v.draw(100);
  tap(center('card-feint'));assert.ok(v.aiming);
  s.tick(99,v.aiming);await idle();assert.equal(isDecisive(s.match!.battle),false);
  s.tick(1,v.aiming);assert.equal(isDecisive(s.match!.battle),true);
  advanceSimulation(s.match!.battle,durationMs-35);v.draw(200);
  s.tick(99,v.aiming);await idle();assert.equal(s.match!.battle.gameMs,durationMs-1);
  s.tick(1,v.aiming);await idle();
  const record=s.profile!.latestResult!;
  assert.equal(record.challengeCode,challenge);
  assert.equal(parseCampaign(record.campaignCode)!.score!.atMs,durationMs);
  assert.equal(v.aiming,false);
});

test('aim expires at 2500 real ms, stays selected and needs a fresh selection after six seconds',async()=>{
  const {s,v,tap,center,idle}=await field();
  tap(center('card-feint'));
  for(let i=0;i<10;i++)s.tick(250,v.aiming);
  assert.equal(s.slowing,false);assert.equal(v.card,'feint');
  const before=s.match!.battle.gameMs;
  assert.equal(before,940);
  v.escape();s.tick(100,false);tap(center('card-feint'));s.tick(100,v.aiming);
  assert.equal(s.match!.battle.gameMs,before+200);
  v.escape();
  for(let i=0;i<23;i++){s.tick(250,false);await idle();}
  s.tick(50,false);tap(center('card-feint'));s.tick(100,v.aiming);assert.ok(s.slowing);
});

test('pausing a live aim starts cooldown and cannot immediately refill slow time',async()=>{
  const {s,v,center,tap}=await field();
  tap(center('card-feint'));s.tick(100,v.aiming);assert.equal(s.match!.battle.gameMs,35);
  await s.pause();v.draw(100);assert.equal(s.slowing,false);
  await s.resume();v.draw(120);tap(center('card-feint'));s.tick(100,v.aiming);
  assert.equal(s.match!.battle.gameMs,135);assert.ok(!s.slowing);
});

test('disabling slow aim keeps selection and the full simulation clock',async()=>{
  const {s,v,tap,center}=await field();
  s.profile!.settings.slowAim=false;
  tap(center('card-feint'));v.draw(10);
  const before=s.match!.battle.gameMs;
  s.tick(200,v.aiming);assert.equal(s.match!.battle.gameMs,before+200);
  assert.equal(s.slowing,false);assert.equal(v.card,'feint');
});
