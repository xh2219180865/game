import test from 'node:test';
import assert from 'node:assert/strict';
import { GameSession } from '../src/app/session.ts';
import { advanceSimulation } from '../src/core/ai.ts';
import {advanceBattle, applyBattleAction, battleStats} from '../src/core/battle.ts';
import {scenario as createBattle} from './combat-fixture.ts';
import { BASE_ACTIVE_IDS, MARCH, FEINT, MOBILIZE, RAMPART, RECALL } from '../src/core/config.ts';
import { COMBO_RULES } from '../src/core/strategy-combos.ts';
import { defenseMultiplier } from '../src/core/city-abilities.ts';
import { placeAmbush, roadId } from '../src/core/maneuvers.ts';
import { DECISIVE_START_MS } from '../src/core/pace.ts';
import { freshProfile} from '../src/core/progress.ts';
import { recallHint } from '../src/render/strategy-outcomes.ts';
import type { BattleAction, BattleEvent } from '../src/core/types.ts';
import { battleAccentCost, cardTargetPreview, chargeImpact, selectBattleAccents, slowedOnRoad } from '../src/render/battle-presentation.ts';
import { combatCaption } from '../src/render/combat-feedback.ts';
import { drawRoofFire } from '../src/render/tactic-impact.ts';
import { GameView } from '../src/render/game.ts';
import { BARRAGE_FLIGHT_MS, VFX_LIMITS } from '../src/render/vfx-budget.ts';
import { fxSnapshot, prepareFxOverlap } from './fx-pressure-fixture.ts';
import { canvasRecorder } from './canvas-recorder.ts';
import { loadPaintedFixture } from './painted-fixture.ts';

await loadPaintedFixture();

function scene(reduced=false){
  const session=new GameSession({
    storage:{async read(){return null;},async write(){assert.fail('unexpected save');},async remove(){assert.fail('unexpected deletion');}},
    now:()=>0,random:()=>.3,notify:()=>{},events:()=>{},
  });
  // VFX scenes inject transient effects and synthetic cities, so freeze them in memory.
  session.pause=async(destination='pause')=>{session.match!.battle.status='paused';session.page=destination;if(destination==='home')session.profile!.activeMatch=null;};
  session.resume=async()=>{session.match!.battle.status='running';session.page='battle';};
  session.profile=freshProfile(0,'fx');
  session.profile.settings.reducedMotion=reduced;
  const canvas={...canvasRecorder(),rings:new Map<string,number>()},view=new GameView(canvas.ctx,session);
  const ellipse=canvas.ctx.ellipse.bind(canvas.ctx);
  canvas.ctx.ellipse=(...args)=>{
    if(canvas.ctx.lineWidth===3)canvas.rings.set(String(canvas.ctx.strokeStyle),args[6]-args[5]);
    ellipse(...args);
  };
  view.viewport={width:390,height:844,top:0,bottom:0};
  function enter(id:string,maneuvers=false){
    const battle=createBattle('A01',{id,
      strategyLoadout:maneuvers?['ambush','recall','march','feint','barrage','supply']:BASE_ACTIVE_IDS});
    session.profile!.activeMatch={battle,firstBattle:false};
    session.page='battle';
    return battle;
  }
  function draw(now:number){
    canvas.rings.clear();canvas.texts.length=canvas.images.length=0;
    view.draw(now);
    assert.equal(canvas.depth(),0);
  }
  return {session,view,enter,draw,canvas};
}

// Synthetic simultaneous events stress the renderer only. No commands enter the simulation.
for(const reduced of [false,true])test(`decisive overlap, suspend and restart (reduced=${reduced})`,async()=>{
  const {session,view,enter,draw}=scene(reduced),b=enter('overlap');
  const {start,events}=prepareFxOverlap(b,()=>draw(0));

  // Inspect existing slots without adding counters or allocations to the production frame.
  const fx=view as unknown as {
    comboCinematic:{castSlots(at:number):number};
    crossScreen:{shake(at:number,reduced:boolean):number};
    strategyFeedback:{pool:{active:boolean;kind:string;at:number;life:number}[]};
    drawCombatAccents(selected:Set<number>):void;
    effects:unknown[];seenEffects:Set<string>;
  };
  const counts=()=>{
    const {impacts,projectiles,orders}=fxSnapshot(view,b.gameMs);
    return [impacts,projectiles,orders];
  };
  let cost=0;
  const drawAccents=fx.drawCombatAccents.bind(view);
  fx.drawCombatAccents=selected=>{
    cost=events.filter(e=>selected.has(e.id)).reduce((n,e)=>n+battleAccentCost(e),0);
    drawAccents(selected);
  };
  const before=structuredClone(b);
  view.events(events);draw(1);
  assert.deepEqual(b,before);
  // Cross the next 240 ms smoke tick while the shots and receipts are still live.
  b.gameMs=start+120;draw(121);
  const castCost=reduced?0:fx.comboCinematic.castSlots(b.gameMs);
  assert.equal(cost+castCost,VFX_LIMITS.field);
  assert.deepEqual(counts(),reduced?[0,10,0]:[VFX_LIMITS.impacts,VFX_LIMITS.projectiles,22]);
  assert.equal(fxSnapshot(view,b.gameMs).refunds,6);
  assert.ok(counts().reduce((n,x)=>n+x,cost+castCost)<=100);
  if(reduced)assert.ok(fx.strategyFeedback.pool.every(p=>!p.active));
  b.gameMs=start+300;draw(301);
  const frozen=counts(),shake=fx.crossScreen.shake(b.gameMs,reduced);
  assert.equal(shake===0,reduced);
  await session.suspend();session.tick(250);draw(8000);
  assert.equal(b.status,'paused');assert.equal(b.gameMs,start+300);
  await session.resume();draw(9000);
  assert.equal(b.status,'running');assert.deepEqual(counts(),frozen);
  assert.equal(fx.crossScreen.shake(b.gameMs,reduced),shake);
  assert.equal(fx.effects.length,events.length);
  await session.pause('home');draw(9100);
  assert.deepEqual(counts(),[0,0,0]);assert.equal(fx.seenEffects.size,0);assert.equal(fx.effects.length,0);
  assert.equal(fx.crossScreen.shake(b.gameMs,false),0);
  const next=enter('restart');draw(9200);
  view.events([{...events[0]!,atMs:next.gameMs}]);draw(9201);
  assert.equal(fx.effects.length,1,'the next match can reuse event IDs');
});

for(const reduced of [false,true])for(const height of [508,600])
test(`decisive banner clears capture receipts at 280x${height} (reduced=${reduced})`,()=>{
  const {enter,view,draw,canvas}=scene(reduced),b=enter('compact-overlap');
  view.viewport={width:280,height,top:16,bottom:12};
  let shown=0;
  const {start,events}=prepareFxOverlap(b,()=>draw(0));
  view.events(events);draw(1);
  for(const age of [120,300,600]){
    b.gameMs=start+age;draw(age+1);
    const banner=canvas.texts.find(t=>t.text.startsWith('决战总攻'))!;
    const captions=canvas.texts.filter(t=>t.text==='+1 城'||t.text.endsWith('策略冷却'));
    assert.ok(captions.every(t=>t.visible));
    assert.ok(banner.visible);
    shown+=captions.filter(t=>t.text==='+1 城').length;
    for(const t of captions)assert.ok(t.y-t.size/2>banner.y+9,`${t.text} at ${t.y} overlaps banner at ${banner.y}`);
    if(age===600)assert.equal(canvas.texts.filter(t=>t.visible&&t.text==='-5s').length,view.regions.filter(r=>r.id.startsWith('card-')).length);
  }
  // With no space, per-card amounts take precedence. A taller field still shows the summary.
  if(height===600)assert.ok(shown>0);
});

test('restarts alternate motion modes without carrying pending slots or suppressing repeated IDs',async()=>{
  const {session,view,enter,draw}=scene();
  for(let i=0;i<12;i++){
    const reduced=session.profile!.settings.reducedMotion=i%2===1;
    const b=enter('repeat-'+i),{start,events}=prepareFxOverlap(b,()=>draw(0));
    view.events(events);
    for(const age of [0,60,120,240,279,280,300,399,400,449,450,500,599,600,1450]){
      b.gameMs=start+age;draw(age);
      const frame=fxSnapshot(view,b.gameMs);
      assert.ok(frame.upperBound<=100);
      if(age===120){assert.equal(frame.fixed,reduced?10:66);assert.equal(frame.refunds,6);}
      if(age===300){
        await session.suspend();draw(3000);await session.resume();view.events(events);draw(3100);
        assert.deepEqual(fxSnapshot(view,b.gameMs),frame);
        if(i%4<2)break; // Leave mid-flight as well as after the receipt expires.
      }
    }
    await session.pause('home');draw(5000);
    const exit=fxSnapshot(view,b.gameMs);
    assert.equal(exit.occupied,false);
    assert.deepEqual([exit.fixed,exit.effects,exit.seen],[0,0,0]);
  }
});

test('drawing the battle with either motion setting preserves every event and the final state',()=>{
  for(const reduced of [false,true]){
    const {view,enter,draw}=scene(reduced),b=enter('timeline'),control=structuredClone(b);
    draw(0);
    // The idle four-way fixture resolves at 351.248 s with the 50% siege cap.
    for(let t=1000;t<=360000&&control.status==='running';t+=1000){
      const expected=advanceSimulation(control,t),events=advanceSimulation(b,t);
      view.events(events);draw(t);
      assert.deepEqual(events,expected);
    }
    assert.ok(control.result);
    assert.deepEqual(b,control);
  }
});

for(const reduced of [false,true])test(`chained fire preserves burn cadence, recruitment, wall and tower timing (reduced=${reduced})`,()=>{
  const {view,enter,draw,canvas}=scene(reduced),b=enter('fire');
  const tower=b.camps.find(c=>c.id==='A01-N5')!;
  Object.assign(tower,{owner:'E1',garrison:18,nextShotAtMs:2000});
  b.camps.find(c=>c.id==='A01-N2')!.owner='P';
  const control=structuredClone(b),timeline:BattleEvent[]=[];
  function frame(events:BattleEvent[],expected:BattleEvent[]){
    view.events(events);draw(b.gameMs);
    assert.deepEqual(events,expected);
    assert.deepEqual(b,control);
    timeline.push(...events);
  }
  function cast(faction:'P'|'E1'|'E2'|'E3',cardId:'feint'|'mobilize'|'rampart',sequence:number,targetId=tower.id){
    const action={kind:'card' as const,faction,cardId,sequence,targetId};
    const actual=applyBattleAction(b,action),expected=applyBattleAction(control,action);
    assert.ok(actual.ok&&expected.ok);
    frame(actual.events,expected.events);
  }
  draw(0);cast('E1','mobilize',1);cast('E1','rampart',2);
  const end=250+2*FEINT.durationMs;
  for(let t=250;t<=21000;t+=250){
    frame(advanceBattle(b,t),advanceBattle(control,t));
    if(t===250)cast('P','feint',1);
    if(t===750)cast('E2','feint',1);
    if(t===1250)cast('E3','feint',1,'A01-P1');
    const labels=canvas.texts.map(r=>r.text);
    assert.ok(!labels.some(t=>/停射|停征|铁壁减弱/.test(t)));
    assert.equal(canvas.rings.has('#BF5D39'),t<end);
    assert.equal(canvas.rings.has('#D3B273'),t<RAMPART.durationMs);
    if(t<RAMPART.durationMs)assert.equal(defenseMultiplier(b,tower,true,tower.garrison,false),100*(100-RAMPART.suppressed));
    if(t>=750&&t<end){
      assert.equal(tower.mobilizeUntil,MOBILIZE.durationMs+2*FEINT.durationMs);
      assert.equal(canvas.rings.get('#AABA7D'),2*Math.PI*(MOBILIZE.durationMs-250)/MOBILIZE.durationMs);
    }
  }
  const atTower=timeline.filter(e=>e.targetId===tower.id);
  assert.deepEqual(atTower.filter(e=>e.type==='garrison-loss'&&e.reason==='feint').map(e=>e.atMs),
    Array.from({length:14},(_,i)=>1250+1000*i));
  assert.equal(atTower.find(e=>e.type==='production')?.atMs,14294);
  assert.equal(timeline.find(e=>e.type==='tower-shot'&&e.sourceId===tower.id)?.atMs,16000);
  assert.equal(timeline.length,149);
  assert.deepEqual(battleStats(b).map(s=>s.troops),[47,65,44,44]);
});

test('compact banner clears the seal, and a capture cancels the incoming jar and heat',()=>{
  const {view,enter,draw,canvas}=scene(),b=enter('capture'),start=DECISIVE_START_MS;
  view.viewport={width:280,height:508,top:0,bottom:0};
  b.gameMs=start-1;draw(0);
  const city=b.camps.find(c=>c.id==='A01-E2')!;
  b.gameMs=start;
  const cast=applyBattleAction(b,{kind:'card',faction:'P',sequence:1,cardId:'feint',targetId:city.id});
  assert.ok(cast.ok);view.events(cast.events);
  // Cross the first smoke tick while the jar is in flight.
  b.gameMs=start+150;draw(151);
  const fx=view as unknown as {crossScreen:{shots:{life:number}[];shake(at:number,reduced:boolean):number};
    strategyFeedback:{pool:{active:boolean;kind:string}[]}};
  assert.ok(canvas.rings.has('#BF5D39'));
  assert.ok(!canvas.texts.some(t=>t.text==='封'));
  assert.ok(fx.crossScreen.shots.some(s=>s.life>0));
  assert.ok(fx.strategyFeedback.pool.some(p=>p.active&&p.kind==='smoke'));
  b.gameMs+=50;city.owner='P';city.feintUntil=0;
  view.events([{id:b.nextEventId++,type:'capture',targetId:city.id,atMs:b.gameMs,faction:'P'}]);
  b.gameMs=start+300;draw(301);
  assert.ok(!canvas.texts.some(t=>t.text==='封'));
  assert.ok(fx.crossScreen.shots.every(s=>!s.life));
  assert.equal(fx.crossScreen.shake(b.gameMs,false),0);
  assert.ok(!fx.strategyFeedback.pool.some(p=>p.active&&p.kind==='smoke'));
});

test('natural expiry leaves only fading smoke, while invalid fire cannot ignite a city',()=>{
  const {view,enter,draw,canvas}=scene(),b=enter('embers');
  const cast=(targetId:string)=>applyBattleAction(b,{kind:'card',faction:'P',sequence:1,cardId:'feint',targetId});
  const bad=cast('A01-P1');assert.ok(!bad.ok);view.events(bad.events);draw(0);
  assert.ok(!canvas.texts.some(t=>t.text==='封'));
  const good=cast('A01-E1');assert.ok(good.ok);view.events(good.events);
  const fx=view as unknown as {strategyFeedback:{pool:{active:boolean;kind:string}[]}};
  const live=()=>fx.strategyFeedback.pool.filter(p=>p.active).map(p=>p.kind);
  for(const time of [FEINT.durationMs-1,FEINT.durationMs,FEINT.durationMs+1000]){
    view.events(advanceBattle(b,time));draw(time);
    assert.equal(canvas.rings.has('#BF5D39'),time<FEINT.durationMs);
    assert.deepEqual(live(),time<FEINT.durationMs?['smoke','spark']:time===FEINT.durationMs?['smoke']:[]);
  }
});

test('roof flare is event-only, respects banner clearance and freezes under reduced motion',()=>{
  const canvas=canvasRecorder(),images:number[][]=[];
  canvas.ctx.drawImage=(_image,...coords:number[])=>images.push(coords);
  let base=0;
  const translate=canvas.ctx.translate;
  canvas.ctx.translate=(x,y)=>{base=y;translate(x,y);};
  function frame(clock:number,age:number|undefined,reduced=false,top=0){
    images.length=0;
    drawRoofFire(canvas.ctx,{x:86,y:133},112,top,.75,clock,age,reduced);
    assert.equal(canvas.depth(),0);
    assert.equal(images.length,2);
    for(const [sx,sy,sw,sh,,y,,h] of images){
      assert.deepEqual([sx,sy,sw,sh],[522,198,48,36]);
      assert.ok(base+y!>=top&&base+y!+h!<133);
    }
    return structuredClone(images);
  }
  const steady=frame(150,undefined);
  assert.ok(frame(150,150)[0]![7]!>steady[0]![7]!);
  assert.deepEqual(frame(150,300),steady);
  assert.deepEqual(frame(150,NaN),steady);
  assert.deepEqual(frame(150,150,true),frame(1500,undefined,true));
  frame(150,150,false,101);
});

function arrowScene(reduced=false,guardsOnly=false){
  const sceneView=scene(reduced),{view,enter,canvas,draw}=sceneView,b=enter('arrows');
  const city=b.camps.find(c=>c.id==='A01-N5')!,support=b.camps.find(c=>c.id==='A01-N4')!;
  Object.assign(city,{owner:'E1',garrison:16,nextShotAtMs:2000});
  support.owner='P';
  if(!guardsOnly)for(const [i,targetId] of ['A01-N2','A01-N3','A01-N1'].entries()){
    const order=applyBattleAction(b,{kind:'dispatch',sequence:i+1,sourceId:city.id,targetId,faction:'E1'});
    assert.ok(order.ok);
  }
  advanceBattle(b,850);draw(0);
  const action={kind:'card',sequence:1,cardId:'barrage',targetId:city.id,faction:'P'} as const;
  const fx=view as unknown as {
    crossScreen:{shots:{life:number;primary:boolean;x:number;y:number;tx:number;ty:number}[]};
    effects:{event:BattleEvent;uniform?:{troopType:string;faction:string}}[];
    particles:{active(time:number):number};
  };
  const arrows=()=>fx.crossScreen.shots.filter(p=>p.life>0);
  const totals=()=>canvas.texts.filter(t=>t.visible&&t.text.startsWith('箭雨 -'));
  return {...sceneView,b,city,support,action,fx,arrows,totals};
}

for(const reduced of [false,true])for(const armyOnly of [false,true]){
  test(`barrage pins all committed sites and counts each loss once (armyOnly=${armyOnly}, reduced=${reduced})`,async()=>{
    const {b,city,support,action,fx,arrows,totals,session,view,draw}=arrowScene(reduced);
    view.viewport={width:280,height:508,top:0,bottom:0};
    if(armyOnly)city.garrison=0;
    const control=structuredClone(b),at=b.gameMs;
    const expected=applyBattleAction(control,action),shot=applyBattleAction(b,action);
    assert.ok(shot.ok);assert.deepEqual(shot,expected);
    const victims=shot.events.filter(e=>e.type==='army-loss');
    assert.equal(victims.length,3);
    assert.equal(b.armies.length,2);
    const total=armyOnly?6:8;
    assert.equal(b.strategyStats!.barrage,total);
    view.events(shot.events);view.events(shot.events);draw(1);
    assert.deepEqual(b,control);
    assert.equal(arrows().length,reduced?4:15);
    assert.ok(arrows().every(p=>p.x===support.x&&p.y===support.y-18));
    const sites=arrows().filter(p=>p.primary);
    assert.equal(sites.length,armyOnly?3:4);
    for(const hit of victims)assert.ok(sites.some(p=>p.tx===hit.position!.x&&p.ty===hit.position!.y));
    if(armyOnly)assert.ok(arrows().every(p=>victims.some(e=>e.position!.x===p.tx&&e.position!.y===p.ty)));
    else assert.ok(sites.some(p=>p.tx===city.x&&p.ty===city.y-8));
    const removed=fx.effects.find(f=>f.event.type==='army-loss'&&!b.armies.some(a=>a.id===f.event.targetId))!;
    assert.equal(removed.uniform?.faction,reduced?undefined:'E1');
    assert.equal(totals().length,reduced?1:0);
    const step=(age:number)=>{
      const events=advanceBattle(b,at+age);
      view.events(events);draw(age);
      assert.deepEqual(events,advanceBattle(control,at+age));
      assert.deepEqual(b,control);
    };
    step(BARRAGE_FLIGHT_MS-1);
    assert.equal(totals().length,reduced?1:0);assert.equal(fx.particles.active(b.gameMs),0);
    step(BARRAGE_FLIGHT_MS);
    assert.equal(fx.particles.active(b.gameMs),reduced?0:sites.length*5);
    assert.deepEqual(totals().map(t=>t.text),[`箭雨 -${total}兵`]);
    assert.ok(Math.abs(totals()[0]!.x-view.viewport.width/2)<=10,'total stays by the central target');
    const frozen=structuredClone(totals());
    await session.suspend();session.tick(200);draw(8000);await session.resume();draw(9000);
    assert.deepEqual(totals(),frozen);
    step(1250);assert.equal(totals().length,0);assert.equal(arrows().length,0);
    step(6000-at);
    assert.deepEqual(shot,expected);
    if(!armyOnly)assert.deepEqual(battleStats(b).map(s=>s.troops),[40,29,27,27]);
  });
}

test('preview and failed support checks never launch arrows, consume cooldown or show damage',()=>{
  const {b,city,support,action,fx,arrows,totals,view,draw,canvas}=arrowScene(false,true);
  assert.equal(cardTargetPreview(b,'barrage',city).valid,true);
  for(const invalid of [{feintUntil:900,garrison:8},{feintUntil:0,garrison:0},{feintUntil:0,garrison:8}]){
    Object.assign(support,invalid);
    city.garrison=invalid.feintUntil||!invalid.garrison?16:0;
    const before=structuredClone(b);
    assert.equal(cardTargetPreview(b,'barrage',city).valid,false);
    const result=applyBattleAction(b,action);assert.equal(result.ok,false);
    view.events(result.events);draw(9000);
    assert.deepEqual(b,before);assert.equal(arrows().length+fx.effects.length+totals().length,0);
  }
  city.garrison=4;
  const result=applyBattleAction(b,action);assert.ok(result.ok);assert.equal(city.garrison,0);
  view.events(result.events);draw(9001);
  assert.equal(arrows().filter(p=>p.primary).length,1);
  assert.ok(!canvas.texts.some(t=>t.text==='-4'));
  view.events(advanceBattle(b,b.gameMs+BARRAGE_FLIGHT_MS));draw(9002);
  assert.equal(canvas.texts.filter(t=>t.text==='-4').length,1);
  assert.equal(totals().length,0,'a single loss already has its own receipt');
});

test('two same-tick barrages separate their own clipped losses without counting the garrison twice',()=>{
  const {b,action,city}=arrowScene();
  b.armies[2]!.remainingCount=1;
  const first=applyBattleAction(b,action);assert.ok(first.ok);
  const other=b.camps.find(c=>c.id==='A01-N1')!;
  other.owner='E2';other.garrison=8;
  const second=applyBattleAction(b,{...action,faction:'E2'});assert.ok(second.ok);
  const events=[...first.events,...second.events],cards=events.filter(e=>e.type==='card');
  assert.equal(city.garrison,0);
  assert.deepEqual(cards.map(e=>combatCaption(e,b,events)),['箭雨 -7兵','箭雨 -4兵']);
});

// Same departure and checkpoints with and without a view. The wooden barricade
// makes the nominal charge bonus different from the actual extra casualties.
for(const [mode,arrival,bonus,loss,extra,totals] of [
  ['attack',3875,3,18,2,[24,36,24,24]],
  ['ambush',5104,2,13,1,[25,43,25,25]],
  ['recall',3716,0,0,0,[43,54,24,24]],
  ['aid',3875,0,0,0,[74,24,24,24]],
  ['capture',3875,3,7,0,[36,24,24,24]],
] as const)for(const reduced of [false,true])test(`march ${mode} keeps exact arrivals and damage (reduced=${reduced})`,async()=>{
  const {enter,draw,view,session,canvas}=scene(reduced),b=enter('fx',true);
  if(reduced)view.viewport={width:280,height:508,top:0,bottom:0};
  const from=b.camps.find(c=>c.id==='A01-P1')!,to=b.camps.find(c=>c.id==='A01-N2')!;
  // Isolate the wood and march interaction from the archer interception.
  to.type='relay';from.garrison=40;to.owner=mode==='aid'?'P':'E1';to.garrison=mode==='capture'?5:28;
  const trapped=mode==='ambush'||mode==='recall';
  if(trapped)placeAmbush(b,roadId(from.id,to.id),'E1');
  const control=structuredClone(b);
  const compare=(events:BattleEvent[],expected:BattleEvent[])=>{
    view.events(events);draw(b.gameMs);
    assert.deepEqual(events,expected);assert.deepEqual(b,control);
    return events;
  };
  const step=(at:number)=>compare(advanceBattle(b,at),advanceBattle(control,at));
  const captions=()=>canvas.texts.filter(t=>t.text.startsWith('突击 -')).map(t=>t.text);
  const cue=(text:string)=>assert.ok(canvas.texts.some(t=>t.text===text&&t.visible),text);
  draw(0);
  const action={kind:'dispatch',faction:'P',sequence:1,sourceId:from.id,targetId:to.id,march:true} as const;
  compare(applyBattleAction(b,action).events,applyBattleAction(control,action).events);
  const a=b.armies[0]!;
  step(1187);if(mode==='aid')cue('疾援↑');else assert.ok(!canvas.texts.some(t=>t.text==='疾↑'));
  if(trapped){
    const hits=step(1188);assert.equal(hits.find(e=>e.reason==='ambush')?.amount,5);
    cue('缓↑');assert.equal(a.remainingCount,15);
  }
  step(2100);
  const badge=(view as any).armyBadges.get(a.id)!;
  const guard=(view as any).campBadge(to);
  assert.ok(badge.x>guard.right||badge.x+badge.w<guard.left||Math.abs(badge.y+badge.h/2-guard.y)>badge.h/2+13);
  if(mode==='recall'){
    const recall={kind:'card',faction:'P',sequence:2,cardId:'recall',targetId:a.id} as const;
    compare(applyBattleAction(b,recall).events,applyBattleAction(control,recall).events);
    cue('返·缓↓');assert.ok(!a.charging);
    step(2801);cue('返·缓↓');step(2802);cue('返↓');
  }else if(mode==='ambush'){
    step(3915);cue('缓↑');step(3916);assert.ok(!canvas.texts.some(t=>t.text==='疾↑'||t.text==='缓↑'));
  }
  assert.equal(a.arrivalAtMs,arrival);
  step(arrival-1);assert.deepEqual(captions(),[]);
  const events=step(arrival),hit=events.find(e=>e.type==='arrival')!;
  assert.equal(hit.atMs,arrival);assert.equal(hit.chargeBonus??0,bonus);
  assert.equal(hit.defenderLoss??0,loss);assert.equal(b.strategyStats!.charge,extra);
  assert.deepEqual(battleStats(b).map(s=>s.troops),totals);
  view.events(events);draw(8000);
  const labels=bonus&&loss?[`突击 -${loss}`]:[];assert.ok(!canvas.texts.some(t=>t.text.includes('减伤前')));
  assert.deepEqual(captions(),labels);
  if(bonus)assert.ok(!canvas.texts.some(t=>t.text==='-'+loss),'the assault already shows the full net damage');
  await session.suspend();session.tick(200);await session.resume();draw(9000);
  assert.deepEqual(captions(),labels);assert.deepEqual(b,control);
  step(arrival+900);assert.deepEqual(captions(),[]);
});

for(const reduced of [false,true])for(const returning of [false,true])
test(`ambush on ${returning?'return':'successive departures'} preserves the timeline (reduced=${reduced})`,async()=>{
  const {enter,view,draw,canvas,session}=scene(reduced),b=enter('road',true);
  if(reduced)view.viewport={width:280,height:508,top:0,bottom:0};
  const home=b.camps.find(c=>c.id==='A01-P1')!,target=b.camps.find(c=>c.id==='A01-N2')!;
  target.type='relay';home.garrison=40;target.owner='E1';target.garrison=28;
  const sourceId=home.id,targetId=target.id,road=roadId(sourceId,targetId);
  const control=structuredClone(b),timeline:BattleEvent[]=[];
  const particles=(view as unknown as {particles:{active(at:number):number}}).particles;
  const count=(pattern:RegExp)=>canvas.texts.filter(t=>t.visible&&pattern.test(t.text)).length;
  const frame=(events:BattleEvent[],expected:BattleEvent[])=>{
    view.events(events);draw(b.gameMs);timeline.push(...events);
    assert.deepEqual(events,expected);assert.deepEqual(b,control);
    if(b.armies.length===2){
      const badges=(view as any).armyBadges;
      if(badges.size===1){
        assert.equal(count(/^×2$/),1);
        assert.ok(canvas.texts.some(t=>t.text===String(b.armies.reduce((sum,a)=>sum+a.remainingCount,0))));
      }else{
        assert.equal(badges.size,2);
        const [a,z]=[...badges.values()];
        assert.ok(a.x+a.w<=z.x||z.x+z.w<=a.x||a.y+a.h<=z.y||z.y+z.h<=a.y);
      }
    }
    return events;
  };
  const step=(at:number)=>frame(advanceBattle(b,at),advanceBattle(control,at));
  function issue(action:BattleAction){
    const actual=applyBattleAction(b,action),expected=applyBattleAction(control,action);
    assert.ok(actual.ok&&expected.ok);frame(actual.events,expected.events);
  }
  const trap=()=>{for(const battle of [b,control])placeAmbush(battle,road,'E1');};
  if(!returning)trap();
  draw(0);
  issue({kind:'dispatch',faction:'P',sourceId,targetId,sequence:1,march:returning});
  const first=b.armies[0]!;
  if(returning){
    step(3400);
    issue({kind:'card',faction:'P',sequence:2,cardId:'recall',targetId:first.id});
    assert.ok(!first.charging);trap();
  }else{
    step(1300);issue({kind:'dispatch',faction:'P',sourceId,targetId,sequence:2});
  }
  const hitAt=returning?3949:1900;
  step(hitAt-1);assert.equal(count(/^敌伏 /),0);assert.equal(count(/缓[↑↓]/),0);
  const hits=step(hitAt);
  assert.equal(first.remainingCount,15);assert.equal(count(/^敌缓 /),1);
  assert.equal(count(returning?/^返·缓↓$/:/^缓↑$/),1);
  assert.equal(count(/^-5$/),1);
  view.events(hits);draw(hitAt+1);
  assert.equal(particles.active(hitAt),reduced?0:8);
  await session.suspend();session.tick(250);draw(8000);
  assert.equal(b.gameMs,hitAt);await session.resume();draw(9000);
  assert.equal(particles.active(hitAt),reduced?0:8);
  step(hitAt+700);assert.equal(count(/^-5$/),0);assert.equal(particles.active(b.gameMs),0);
  if(returning){
    step(6046);assert.equal(count(/^返·缓↓$/),1);
    step(6047);assert.equal(count(/^返↓$/),1);
    step(6960);assert.equal(canvas.texts.filter(t=>t.visible&&t.y<view.regions.find(r=>r.id==='card-recall')!.y&&/回防/.test(t.text)).length,0);
    step(6961);assert.equal(home.recallUntil,6961+RECALL.guardMs+COMBO_RULES.return.extendMs);assert.ok(canvas.rings.has('#93B6A9'));
    step(9960);assert.ok(canvas.rings.has('#93B6A9'));
    step(9961);assert.ok(canvas.rings.has('#93B6A9'));
  }else{
    step(3200);assert.equal(count(/^缓↑$/),1);assert.equal(count(/^×2$/),1);assert.equal(b.armies[1]!.remainingCount,10);
    assert.equal(particles.active(b.gameMs),0);assert.equal(count(/^-\d+$/),0);
    step(6264);assert.equal(count(/^缓↑$/),1);
    step(7564);assert.equal(count(/^缓↑$/),0);
    step(10000);assert.equal(count(/^敌缓 /),0);
  }
  assert.deepEqual(timeline.filter(e=>e.reason==='ambush').map(e=>[e.atMs,e.amount]),[[hitAt,5]]);
  assert.deepEqual(battleStats(b).map(f=>f.troops),returning?[50,64,31,31]:[21,45,31,31]);
  if(returning){
    step(12960);assert.ok(canvas.rings.has('#93B6A9'));
    step(12961);assert.ok(!canvas.rings.has('#93B6A9'));
  }
});

test('the final millisecond in a hostile zone is slow, expiry and a friendly zone are not',()=>{
  const {enter,draw,view,canvas}=scene(),b=enter('expiry',true);
  const sourceId='A01-P1',targetId='A01-N2',id=roadId(sourceId,targetId);
  placeAmbush(b,id,'E1');b.ambushes![0]!.untilMs=1901;
  placeAmbush(b,id,'P');
  draw(0);
  view.events(applyBattleAction(b,{kind:'dispatch',faction:'P',sequence:1,sourceId,targetId}).events);
  for(const at of [1899,1900,1901,2000]){
    view.events(advanceBattle(b,at));draw(at);
    assert.equal(canvas.texts.some(t=>t.text==='缓↑'),at===1900);
    assert.ok(canvas.texts.some(t=>t.text.startsWith('己伏 ')));
  }
});

for(const lost of ['before','during','never'])test(`recall of a charging archer with a relay, home lost: ${lost}`,()=>{
  const {enter,view,canvas,draw}=scene(),b=enter('archer',true);
  const home=b.camps.find(c=>c.id==='A01-N2')!;
  home.owner='P';home.garrison=28;draw(0);
  view.events(applyBattleAction(b,{kind:'dispatch',faction:'P',sequence:1,sourceId:home.id,targetId:'A01-P1',march:true,relayTargetId:'A01-N4'}).events);
  view.events(advanceBattle(b,500));draw(500);
  const a=b.armies[0]!;
  assert.ok(a.charging&&a.volleyState==='pending'&&a.relayTargetId);
  const action={kind:'card',faction:'P',cardId:'recall',sequence:2,targetId:a.id} as const;
  if(lost==='before'){
    home.owner='E1';draw(501);
    const before=structuredClone(b);
    const badge=(view as unknown as {armyBadges:Map<string,{x:number;y:number;w:number;h:number}>}).armyBadges.get(a.id)!;
    view.card='recall';draw(502);
    const x=badge.x+badge.w/2,y=badge.y+badge.h/2;
    view.down(1,x,y);view.up(1,x,y);draw(503);
    assert.ok(canvas.texts.some(t=>t.text.includes('出发城已失守')));
    assert.match(recallHint(b,a.id),/失守/);assert.equal(applyBattleAction(b,action).ok,false);
    assert.deepEqual(b,before);return;
  }
  view.events(applyBattleAction(b,action).events);draw(501);
  assert.deepEqual([a.charging,a.volleyState,a.volleyCheckAtMs,a.relayTargetId],[undefined,null,null,undefined]);
  if(lost==='during')home.owner='E1';
  else home.rampartUntil=500+RAMPART.durationMs;
  const arrivals=advanceBattle(b,885);view.events(arrivals);draw(885);
  assert.equal(arrivals.find(e=>e.type==='arrival')?.reason,lost==='during'?'enemy':'friendly');
  assert.equal(canvas.rings.has('#93B6A9'),lost==='never');
  assert.equal(home.recallUntil,lost==='never'?885+RECALL.guardMs+COMBO_RULES.return.extendMs:undefined);
  if(lost==='never')assert.ok(canvas.rings.has('#D3B273')&&canvas.rings.has('#93B6A9'));
  const later=advanceBattle(b,6000);view.events(later);draw(6000);
  assert.ok(!later.some(e=>e.type==='volley'||e.type==='dispatch'));
  assert.ok(!canvas.texts.some(t=>t.y<view.regions.find(r=>r.id==='card-recall')!.y&&t.text.includes('回防')));
});

test('recall hint and arrival use the departure speed across the decisive phase boundary',()=>{
  for(const march of [false,true]){
    const b=scene().enter('cross-phase',true),home=b.camps.find(c=>c.id==='A01-P1')!;
    b.gameMs=DECISIVE_START_MS-300;
    home.garrison=30;
    assert.ok(applyBattleAction(b,{kind:'dispatch',faction:'P',sequence:1,sourceId:home.id,targetId:'A01-N2',march}).ok);
    const a=b.armies[0]!;
    advanceBattle(b,b.gameMs+500);
    assert.match(recallHint(b,a.id),march?/回城减伤 .* · 6 秒$/:/回城减伤 .* · 4 秒$/);
    assert.ok(applyBattleAction(b,{kind:'card',faction:'P',sequence:2,cardId:'recall',targetId:a.id}).ok);
    advanceBattle(b,a.arrivalAtMs);
    assert.equal(home.recallUntil,a.arrivalAtMs+(march?6000:4000));
  }
});

test('speed-capped recall and fractional road rounding do not invent slow segments',()=>{
  const {enter,draw,view,canvas}=scene(),b=enter('cap',true);
  b.gameMs=DECISIVE_START_MS;
  const from=b.camps.find(c=>c.id==='A01-P1')!,to=b.camps.find(c=>c.id==='A01-N2')!;
  from.type='relay';from.garrison=40;to.owner='E1';
  draw(0);
  view.events(applyBattleAction(b,{kind:'dispatch',faction:'P',sequence:1,sourceId:from.id,targetId:to.id,march:true}).events);
  const a=b.armies[0]!;assert.equal(a.speed,MARCH.speedLimit);
  view.events(advanceBattle(b,b.gameMs+501));draw(501);
  assert.match(recallHint(b,a.id),/回城减伤 .* · 6 秒$/);
  assert.ok(!canvas.texts.some(t=>t.text==='疾↑'));
  view.events(applyBattleAction(b,{kind:'card',faction:'P',sequence:2,cardId:'recall',targetId:a.id}).events);draw(502);
  assert.equal(a.speed,MARCH.speedLimit);assert.ok(!slowedOnRoad(a,b));
  assert.ok(canvas.texts.some(t=>t.text==='返↓'));
  const before=structuredClone(b);
  const invalid=applyBattleAction(b,{kind:'card',faction:'P',sequence:3,cardId:'recall',targetId:a.id});
  assert.equal(invalid.ok,false);view.events(invalid.events);draw(503);assert.deepEqual(b,before);
});

test('only a committed hostile bonus wins the simultaneous arrival accent',()=>{
  const hit:BattleEvent={id:1,type:'arrival',atMs:4000,reason:'enemy',targetId:'N2',chargeBonus:3};
  const aid={...hit,id:2,reason:'friendly'};
  assert.deepEqual([...selectBattleAccents([hit,aid])],[hit.id]);
  assert.equal(chargeImpact(aid),false);
  for(const chargeBonus of [-1,0,1.5,NaN,Infinity,undefined])assert.equal(chargeImpact({...hit,chargeBonus}),false);
});

function captureScene(reduced=false){
  const h=scene(reduced),b=h.enter('flags');
  const flags:{column:number;y:number;size:number}[]=[];
  const drawImage=h.canvas.ctx.drawImage;
  h.canvas.ctx.drawImage=((image:{src:string},...coords:number[])=>{
    if(image.src.endsWith('capture-flags.png')&&coords[5]!>0&&coords[6]!>=20)flags.push({column:coords[0]!/coords[2]!,y:coords[5]!,size:coords[6]!});

    Reflect.apply(drawImage,h.canvas.ctx,[image,...coords]);
  }) as CanvasRenderingContext2D['drawImage'];
  const frame=(now:number)=>{flags.length=0;h.draw(now);return flags.map(f=>f.column);};
  return {...h,b,flags,frame};
}

for(const reduced of [false,true])test(`combined fire, arrows, charge and capture stay in sync (reduced=${reduced})`,async()=>{
  const {b,session,view,frame,canvas}=captureScene(reduced);
  if(reduced)view.viewport={width:280,height:508,top:0,bottom:0};
  const [home,,burn,,,city,target,support,tower]=b.camps;
  home!.garrison=40;city!.owner='E1';city!.garrison=5;support!.owner='P';
  Object.assign(tower!,{owner:'E1',garrison:22,nextShotAtMs:2000});
  const control=structuredClone(b);
  const compare=(events:BattleEvent[],expected:BattleEvent[])=>{
    view.events(events);view.events(events);
    const columns=frame(b.gameMs);
    assert.deepEqual(events,expected);assert.deepEqual(b,control);return columns;
  };
  const command=(action:Parameters<typeof applyBattleAction>[1])=>{
    const actual=applyBattleAction(b,action),expected=applyBattleAction(control,action);
    assert.ok(actual.ok&&expected.ok);compare(actual.events,expected.events);
  };
  const step=(at:number)=>compare(advanceBattle(b,at),advanceBattle(control,at));
  const refunds=()=>canvas.texts.filter(t=>/^-\d+(\.\d+)?s$/.test(t.text));
  frame(0);
  command({kind:'dispatch',sourceId:home!.id,targetId:city!.id,march:true,faction:'P',sequence:1});
  command({kind:'dispatch',sourceId:tower!.id,targetId:target!.id,faction:'E1',sequence:1});
  step(3830);
  command({kind:'card',cardId:'feint',targetId:burn!.id,faction:'P',sequence:2});
  command({kind:'card',cardId:'barrage',targetId:tower!.id,faction:'P',sequence:3});
  // The blue column reached N3 at 3450. Its flag remains after the entrance animation.
  assert.equal(target!.owner,'E1');
  assert.deepEqual(step(3874),[0,1,2,3,1,1,0,1]);
  const at=3875,events=advanceBattle(b,at);
  assert.deepEqual(compare(events,advanceBattle(control,at)),[0,1,2,3,reduced?0:1,1,0,1]);
  assert.deepEqual(events.find(e=>e.type==='capture')?.orderRefunds,{march:4000,feint:4000,barrage:4000});
  assert.equal(city!.owner,'P');assert.equal(city!.garrison,11);
  assert.equal(refunds().length,reduced?3:0);
  assert.deepEqual(step(at+249),[0,1,2,3,reduced?0:1,1,0,1]);
  assert.deepEqual(step(at+250),reduced?[0,1,2,3,0,1,0,1]:[0,1,2,3,1,0,1]);
  assert.deepEqual(step(at+355),[0,1,2,3,0,1,0,1]);
  assert.ok(canvas.texts.some(t=>t.text===`突击 -${events.find(e=>e.chargeBonus)!.defenderLoss}`));
  await session.suspend();session.tick(250);frame(8000);await session.resume();
  assert.deepEqual(frame(9000),[0,1,2,3,0,1,0,1]);assert.deepEqual(b,control);
  assert.deepEqual(step(at+599),[0,1,2,3,0,1,0,1]);assert.deepEqual(step(at+600),[0,1,2,3,0,1,0,1]);
  const credits=refunds();
  assert.deepEqual(credits.map(t=>t.text),['-4s','-4s','-4s']);
  for(const [i,id] of ['march','feint','barrage'].entries()){
    const region=view.regions.find(r=>r.id==='card-'+id);
    if(!region)continue;
    const t=credits[i]!;
    assert.ok(t.visible&&Math.abs(t.x-region.x-region.w/2)<1);
    const bottom=region.y+region.h;
    assert.ok(t.y-t.size/2>=bottom-16&&t.y+t.size/2<bottom&&bottom<=view.viewport.height-8);
    const dial=canvas.texts.find(label=>/^\d+秒$/.test(label.text)&&label.y>region.y&&Math.abs(label.x-t.x)<1);
    assert.ok(dial?.visible&&dial.y+dial.size/2<t.y-t.size/2,'refund sits below the visible countdown');
  }
  step(at+1450);assert.deepEqual(refunds(),[]);
});

test('interrupted changes drop prior flags and captions, including a return to the same faction',()=>{
  const {b,view,frame,canvas}=captureScene(),city=b.camps[1]!;
  frame(0);
  function capture(id:number,atMs:number,faction:'P'|'E2'){
    b.gameMs=atMs;city.owner=faction;
    view.events([{id,type:'capture',atMs,targetId:city.id,faction,...(id===1?{cooldownRefundMs:2000,orderRefunds:{march:2000}}:{})}]);
  }
  capture(1,0,'P');assert.deepEqual(frame(0),[0,1,2,3]);
  capture(2,120,'E2');assert.deepEqual(frame(120),[0,2,3]);
  b.gameMs=450;assert.deepEqual(frame(450),[0,2,2,3]);
  capture(3,480,'P');assert.deepEqual(frame(480),[0,2,3]);
  b.gameMs=800;assert.deepEqual(frame(800),[0,0,2,3]);
  assert.ok(!canvas.texts.some(t=>t.text.startsWith('破城')));
  b.gameMs=1080;assert.deepEqual(frame(1080),[0,0,2,3]);
});

test('two real simultaneous transfers combine each card once, including a partial second refund',()=>{
  const {b,view,canvas,frame}=captureScene(),home=b.camps[0]!,first=b.camps[5]!,second=b.camps[7]!;
  home.garrison=50;first.garrison=second.garrison=0;
  const send=applyBattleAction(b,{kind:'dispatch',faction:'P',sequence:1,sourceId:home.id,targetId:first.id});assert.ok(send.ok);
  const a=b.armies[0]!,at=a.arrivalAtMs;
  b.armies.push({...structuredClone(a),id:'second',targetId:second.id,to:{x:second.x,y:second.y}});
  const ready=b.factions.find(f=>f.id==='P')!.orders!.readyAt;
  Object.assign(ready,{march:at+7500,supply:at+1750,feint:at+9000});
  const control=structuredClone(b);frame(0);
  const events=advanceBattle(b,at);
  assert.equal(events.filter(e=>e.type==='capture').length,2);
  view.events(events);view.events(events);assert.deepEqual(frame(at),[0,1,2,3]);
  assert.deepEqual(events,advanceBattle(control,at));
  for(const age of [450,600]){
    const next=advanceBattle(b,at+age);view.events(next);
    assert.deepEqual(frame(at+age),[0,1,2,3,0,0]);
    assert.deepEqual(next,advanceBattle(control,at+age));assert.deepEqual(b,control);
  }
  assert.deepEqual(canvas.texts.filter(t=>t.text.startsWith('-')&&t.text.endsWith('s')).map(t=>t.text),['-7.5s','-1.75s','-8s']);
});

test('neutral, enemy and last-camp captures use increasingly prominent standards only for the real owner',()=>{
  const sizes:number[]=[];
  for(const mode of ['neutral','enemy','last']){
    const {b,view,frame,flags}=captureScene(),home=b.camps[0]!,other=b.camps[1]!,city=b.camps[5]!;
    home.garrison=40;city.owner=mode==='neutral'?null:'E1';city.garrison=5;
    if(mode==='last')other.owner='E3';
    frame(0);
    const result=applyBattleAction(b,{kind:'dispatch',faction:'P',sequence:1,sourceId:home.id,targetId:city.id,march:true});
    assert.ok(result.ok);view.events(result.events);
    const at=b.armies[0]!.arrivalAtMs,events=advanceBattle(b,at);
    assert.equal(events.some(e=>e.type==='eliminated'&&e.faction==='E1'),mode==='last');
    const base=[0,mode==='last'?3:1,2,3];
    view.events(events);assert.deepEqual(frame(at),mode==='neutral'?base:[...base,1]);
    const oldY=flags[4]?.y;
    view.events(advanceBattle(b,at+190));frame(at+190);
    if(oldY!==undefined)assert.ok(flags[4]!.y>oldY);
    view.events(advanceBattle(b,at+300));assert.deepEqual(frame(at+300),[...base,0]);
    const falling=flags[4]!.y;
    view.events(advanceBattle(b,at+450));assert.deepEqual(frame(at+450),[...base,0]);
    assert.ok(flags[4]!.y>falling);sizes.push(flags[4]!.size);
    view.events(advanceBattle(b,at+600));assert.deepEqual(frame(at+600),[...base,0]);
    view.events(advanceBattle(b,at+1000));assert.deepEqual(frame(at+1000),[...base,0]);
    const resting=flags[4]!.size;
    if(mode==='enemy')assert.ok(Math.abs(resting/sizes.at(-1)!-.8)<.001);
    view.events(advanceBattle(b,at+4000));assert.deepEqual(frame(at+4000),[...base,0]);
    assert.equal(flags[4]!.size,resting);
  }
  assert.ok(sizes[0]!<sizes[1]!&&sizes[1]!<sizes[2]!);
});

for(const reduced of [false,true])for(const burn of [false,true])
test(`rampart counts only actual saves on the defending badge (fire=${burn}, reduced=${reduced})`,async()=>{
  const {session,view,enter,draw,canvas}=scene(reduced),b=enter('rampart');
  if(reduced)view.viewport={width:280,height:508,top:0,bottom:0};
  const home=b.camps[0]!,source=b.camps.find(c=>c.id==='A01-N4')!;
  home.garrison=40;Object.assign(source,{owner:'E1',ability:'grain',garrison:40});
  const control=structuredClone(b),timeline:BattleEvent[]=[];
  const label=()=>canvas.texts.find(t=>t.visible&&/^格挡 -/.test(t.text));
  const sparks=()=> (view as unknown as {strategyFeedback:{pool:{active:boolean;kind:string}[]}})
    .strategyFeedback.pool.filter(p=>p.active&&p.kind==='hit').length;
  function frame(events:BattleEvent[],expected:BattleEvent[]){
    view.events(events);view.events(events);draw(b.gameMs);
    assert.deepEqual(events,expected);assert.deepEqual(b,control);timeline.push(...events);
  }
  function act(action:Parameters<typeof applyBattleAction>[1]){
    const a=applyBattleAction(b,action),c=applyBattleAction(control,action);assert.ok(a.ok&&c.ok);
    frame(a.events,c.events);
  }
  const step=(t:number)=>frame(advanceBattle(b,t),advanceBattle(control,t));
  const targetId=home.id;
  draw(0);
  act({kind:'card',cardId:'rampart',faction:'P',sequence:1,targetId});
  act({kind:'dispatch',sourceId:source.id,targetId,faction:'E1',sequence:1});
  if(burn){
    act({kind:'card',cardId:'feint',targetId,faction:'E1',sequence:2});
    act({kind:'card',cardId:'barrage',targetId,faction:'E1',sequence:3});
  }
  const at=b.armies[0]!.arrivalAtMs;
  step(at-1);assert.equal(sparks(),0);assert.equal(label(),undefined);
  step(at);step(at+82);
  const saves=timeline.filter(e=>e.rampartBlocked);
  assert.deepEqual(saves.map(e=>[e.type,e.atMs,e.defenderLoss,e.rampartBlocked]),[['arrival',3474,burn?14:11,burn?6:9]]);
  if(burn)for(const reason of ['barrage','feint'])assert.ok(timeline.some(e=>e.type==='garrison-loss'&&e.reason===reason));
  const receipt=label()!;
  assert.equal(receipt.text,burn?'格挡 -6':'格挡 -9');
  assert.ok(receipt.left>=0&&receipt.right<=view.viewport.width);
  assert.ok(canvas.texts.every(t=>!t.text.includes('拖动己城')||t.y>receipt.y+10));
  assert.equal(sparks(),reduced?0:3);
  await session.suspend();session.tick(250);draw(at+5000);
  assert.equal(b.gameMs,at+82);await session.resume();draw(at+6000);
  assert.deepEqual(label(),receipt);assert.deepEqual(b,control);
  step(at+700);assert.equal(sparks(),0);assert.ok(label());step(at+900);assert.equal(label(),undefined);
  step(RAMPART.durationMs-1);assert.ok(canvas.rings.has('#D3B273'));step(RAMPART.durationMs);assert.ok(!canvas.rings.has('#D3B273'));
});

test('rampart separates rounding, return protection, simultaneous attacks and capture',()=>{
  for(const [troops,credit,recall,defenders,expected] of [
    [2,9999,false,40,0],[40,0,true,40,3],[40,0,false,1,0],[40,0,false,40,9],
  ] as const){
    const {enter}=scene(),b=enter('group'),home=b.camps[0]!,source=b.camps.find(c=>c.id==='A01-N4')!;
    Object.assign(home,{rampartUntil:7000,garrison:defenders,defenseCredit:credit,recallUntil:recall?5000:undefined});
    Object.assign(source,{owner:'E1',ability:'grain',garrison:troops});
    assert.ok(applyBattleAction(b,{kind:'dispatch',faction:'E1',sequence:1,sourceId:source.id,targetId:home.id}).ok);
    const army=b.armies[0]!;
    if(troops===40){
      army.remainingCount=10;b.armies.push({...army,id:'second'});
    }
    const events=advanceBattle(b,army.arrivalAtMs);
    assert.deepEqual(events.filter(e=>e.rampartBlocked).map(e=>e.rampartBlocked),expected?[expected]:[]);
    assert.equal(home.owner,defenders===1?'E1':'P');
    if(!expected)assert.ok(events.filter(e=>e.type==='arrival').every(e=>combatCaption(e,b,events)===null));
  }
});

test('a fully absorbed tower shot keeps its original event, sparks on impact and clears on ownership change',()=>{
  const {view,enter,draw,canvas}=scene(),b=enter('tower-block'),home=b.camps[0]!;
  Object.assign(home,{rampartUntil:7000,garrison:40});
  Object.assign(b.camps.find(c=>c.id==='A01-N4')!,{owner:'E1',ability:'tower',garrison:40,nextShotAtMs:100});
  const read=(t:number)=>{
    const events=advanceBattle(b,t);view.events(events);draw(t);
    return {events,blocked:canvas.texts.some(t=>t.text.includes('格挡 -1'))};
  };
  draw(0);const shot=read(100);
  assert.deepEqual(shot.events.map(e=>[e.id,e.type,e.rampartBlocked]),[[1,'tower-shot',1]]);
  assert.equal(home.garrison,40);assert.equal(read(399).blocked,false);assert.equal(read(400).blocked,true);
  home.owner='E1';home.rampartUntil=0;
  view.events([{id:5,type:'capture',targetId:home.id,faction:'E1',atMs:400}]);
  home.owner='P';home.rampartUntil=7400;
  view.events([{id:6,type:'capture',targetId:home.id,faction:'P',atMs:400}]);
  assert.equal(read(401).blocked,false);
});

test('archer volley and arrival attribute each saving once, including a fully absorbed volley',()=>{
  for(const troops of [8,40]){
    const {enter}=scene(),b=enter('volley'),home=b.camps[0]!;
    Object.assign(home,{rampartUntil:7000,garrison:40});
    Object.assign(b.camps.find(c=>c.id==='A01-N4')!,{type:'archery',owner:'E1',ability:'grain',garrison:troops});
    assert.ok(applyBattleAction(b,{kind:'dispatch',faction:'E1',sequence:1,sourceId:'A01-N4',targetId:home.id}).ok);
    const a=b.armies[0]!,events=advanceBattle(b,a.volleyCheckAtMs!);
    const raw=events.find(e=>e.type==='volley')!.amount!,loss=events.find(e=>e.type==='garrison-loss')?.amount??0;
    assert.deepEqual(events.filter(e=>e.rampartBlocked).map(e=>[e.type,e.rampartBlocked]),[[troops===8?'volley':'garrison-loss',raw-loss]]);
    const hit=advanceBattle(b,a.arrivalAtMs).find(e=>e.type==='arrival')!;
    assert.equal(hit.rampartBlocked,hit.amount!-hit.defenderLoss!);
  }
});

function musterScene(reduced:boolean,garrison:number,attack=false){
  const {enter,view,draw,canvas}=scene(reduced),b=enter('muster'),home=b.camps[0]!;
  home.garrison=garrison;
  if(attack)Object.assign(b.camps.find(c=>c.id==='A01-N2')!,{owner:'E1',garrison:50});
  if(reduced)view.viewport={width:280,height:508,top:0,bottom:0};
  const control=structuredClone(b);
  const fx=view as unknown as {
    strategyFeedback:{pool:{active:boolean;kind:string;city:string;at:number}[]};
    effects:{event:BattleEvent}[];
  };
  const live=(kind:string)=>fx.strategyFeedback.pool.filter(p=>p.active&&p.city===home.id&&p.kind===kind);
  const labels=()=>canvas.texts.filter(t=>t.visible).map(t=>t.text);
  function frame(input:BattleAction|number,ok=true){
    function run(state:typeof b){
      if(typeof input==='number')return advanceBattle(state,input);
      const result=applyBattleAction(state,input);assert.equal(result.ok,ok);return result.events;
    }
    const batch=run(b),expected=run(control);
    view.events(batch);draw(b.gameMs);
    assert.deepEqual(batch,expected);assert.deepEqual(b,control);
    return batch.filter(e=>e.targetId===home.id);
  }
  function cast(cardId:'mobilize'|'supply'|'feint',sequence=1,ok=true){
    return frame({kind:'card',cardId,sequence,faction:cardId==='feint'?'E1':'P',targetId:home.id},ok);
  }
  draw(0);
  return {b,home,live,labels,frame,cast,view,draw,fx,canvas};
}

for(const reduced of [false,true]){
  test(`muster shows only the troops that fit, with both card orders (reduced=${reduced})`,()=>{
    for(const [start,added] of [[41,15],[50,10],[59,1]] as const){
      const {home,cast,frame,labels}=musterScene(reduced,start);
      cast('mobilize');frame(100);
      const supply=cast('supply',2)[0]!;
      assert.deepEqual([supply.combo,supply.amount,home.garrison],['muster',added,start+added]);
      frame(285);
      assert.deepEqual(labels().filter(t=>/^\+\d+$/.test(t)),['+'+added]);
    }
    const reverse=musterScene(reduced,48);
    reverse.cast('supply');reverse.frame(800);
    const recruit=reverse.cast('mobilize',2)[0]!;
    assert.equal(recruit.combo,'muster');assert.equal(recruit.amount,COMBO_RULES.muster.extraTroops);
    assert.deepEqual(reverse.labels().filter(t=>/^\+\d+$/.test(t)),['+'+recruit.amount]);
  });

  test(`supply shows only the committed room, separate from arrivals, even under fire (reduced=${reduced})`,()=>{
    for(const [start,added] of [[48,2],[49,1],[12,10]] as const){
      const {b,home,labels,live,cast,frame,view,draw}=musterScene(reduced,start);
      if(start===12){
        cast('feint');
        assert.equal(cardTargetPreview(b,'mobilize',home).valid,false);
        cast('mobilize',1,false);
      }
      const preview=cardTargetPreview(b,'supply',home);
      assert.ok(preview.valid&&preview.message.includes(`+${added} 兵`));
      const events=cast('supply');
      assert.equal(events[0]!.amount,added);assert.equal(home.garrison,start+added);
      assert.equal(b.strategyStats!.supplied,added);
      assert.equal(live('supply').length,reduced?0:6);assert.equal(live('ring').length,0);
      view.events([...events,{id:1000,atMs:0,type:'garrison-change',targetId:home.id,amount:2}]);
      draw(1);
      const visible=labels(),index=visible.indexOf('补');
      assert.deepEqual(visible.slice(index,index+2),['补',`+${added}`]);
      assert.equal(visible.lastIndexOf('补'),index);
      assert.equal(live('supply').length,reduced?0:6);
      frame(700);assert.equal(live('supply').length,0);assert.ok(!labels().includes('补'));
    }
  });

  test(`ordinary capacity still accepts recruits, fire freezes the clock and the next gain restarts it (reduced=${reduced})`,()=>{
    const {canvas,b,home,cast,frame,labels,live}=musterScene(reduced,50);
    assert.equal(cardTargetPreview(b,'supply',home).valid,false);
    assert.deepEqual(cast('supply',1,false),[]);
    assert.ok(cardTargetPreview(b,'mobilize',home).valid);cast('mobilize');
    assert.equal(live('ring').length,0);
    const first=frame(504).find(e=>e.type==='production')!;
    assert.equal(home.garrison,51);assert.deepEqual(live('ring').map(p=>p.at),reduced?[]:[first.atMs]);
    cast('feint');const budget=structuredClone(home.bonusBudget);
    for(const at of [800,3500,7503]){
      assert.ok(!frame(at).some(e=>e.type==='production'));
      assert.deepEqual(home.bonusBudget,budget);assert.equal(live('ring').length,0);
        assert.ok(!labels().includes('停征'));assert.ok(canvas.rings.has('#BF5D39'));
        assert.equal(canvas.rings.get('#AABA7D'),Math.PI*2*(MOBILIZE.durationMs-504)/MOBILIZE.durationMs);
    }
    frame(7504);assert.ok(!labels().includes('停征'));assert.equal(live('ring').length,0);
    const next=frame(7860).find(e=>e.type==='production')!;
    assert.ok(next.atMs>7504);assert.deepEqual(live('ring').map(p=>p.at),reduced?[]:[next.atMs]);
    assert.equal(home.mobilizeUntil,MOBILIZE.durationMs+FEINT.durationMs);
    frame(home.mobilizeUntil);assert.equal(home.mobilizeUntil,0);assert.equal(home.garrison,59);
  });

  test(`last recruit fills the expanded capacity, no false success at either limit (reduced=${reduced})`,()=>{
    const {home,cast,frame,live,labels}=musterScene(reduced,59);
    cast('mobilize');assert.equal(frame(334)[0]!.amount,1);
    assert.deepEqual(frame(1100),[]);assert.equal(home.garrison,60);assert.ok(!labels().includes('满营'));assert.equal(live('ring').length,0);
    const full=musterScene(reduced,60),before=structuredClone(full.b);
    for(const id of ['supply','mobilize'] as const){
      assert.equal(cardTargetPreview(full.b,id,full.home).valid,false);
      assert.deepEqual(full.cast(id,1,false),[]);
    }
    assert.deepEqual(full.b,before);assert.equal(full.fx.effects.length,0);
    assert.equal(full.live('supply').length+full.live('ring').length,0);
  });

  test(`real capture removes the previous owner's recruitment, supply and cast effects (reduced=${reduced})`,()=>{
    const {home,b,frame,cast,labels,live,fx,canvas}=musterScene(reduced,1,true);
    frame({kind:'dispatch',faction:'E1',sourceId:'A01-N2',targetId:home.id,sequence:1});
    const arrival=b.armies[0]!.arrivalAtMs;
    frame(arrival-500);cast('mobilize');frame(arrival-200);cast('supply',2);
    assert.ok(labels().includes('补')&&labels().includes('+15'));assert.equal(live('ring').length,reduced?0:1);
    const count=canvas.texts.find(t=>t.text==='+15')!,badge=canvas.texts.find(t=>t.text===String(home.garrison)&&t.size>=12)!;
    assert.ok(count.visible&&Math.abs(count.x-badge.x)<24,'the receipt stays anchored to its target city');
    assert.ok(frame(arrival).some(e=>e.type==='capture'));
    assert.equal(home.owner,'E1');assert.equal(home.mobilizeUntil,0);
    assert.equal(live('ring').length+live('supply').length,0);
    assert.ok(!fx.effects.some(({event:e})=>e.type==='card'&&e.targetId===home.id));
    assert.ok(!labels().includes('补')&&!labels().includes('+15'));
  });
}

test('malformed, future or wrong-side supply cannot emit a receipt or particles',()=>{
  const {home,view,draw,fx,live,labels}=musterScene(false,20);
  let id=0;
  for(const change of [{amount:0},{amount:NaN},{amount:-1},{amount:1.5},{amount:17},{atMs:1},{faction:'E1' as const}]){
    view.events([{id:++id,type:'card',reason:'supply',atMs:0,faction:'P',targetId:home.id,amount:2,...change}]);
  }
  draw(0);assert.equal(fx.effects.length,0);assert.equal(live('supply').length,0);
  assert.ok(!labels().includes('补')&&!labels().includes('+2'));
});
