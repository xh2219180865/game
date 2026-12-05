import test from 'node:test';
import assert from 'node:assert/strict';
import { drawArrowRain, drawCityWeaponHit, drawCityFitting, CityAbilityFeedback, drawCityAbilityPulse } from '../src/render/city-abilities.ts';
import { TroopGains } from '../src/render/battle-polish.ts';
import { createBattle, applyBattleAction, advanceBattle } from '../src/core/battle.ts';
import { battleAccentCost, selectBattleAccents } from '../src/render/battle-presentation.ts';
import type { BattleEvent } from '../src/core/types.ts';

function record(draw:(c:CanvasRenderingContext2D)=>void){
  const calls:unknown[]=[];let state:Record<string,unknown>={globalAlpha:.7};const stack:typeof state[]=[];
  const c=new Proxy({}, {get(_t,key){if(key in state)return state[String(key)];if(key==='createLinearGradient'||key==='createRadialGradient')return (...args:unknown[])=>{calls.push([key,args]);return {addColorStop(...stops:unknown[]){calls.push(['addColorStop',stops]);}};};return (...args:unknown[])=>{for(const v of args)if(typeof v==='number')assert.ok(Number.isFinite(v));calls.push([key,args,{...state}]);if(key==='save')stack.push({...state});if(key==='restore')state=stack.pop()!;};},set(_t,key,value){state[String(key)]=value;return true;}}) as CanvasRenderingContext2D;
  draw(c);assert.equal(stack.length,0);assert.deepEqual(state,{globalAlpha:.7});// Gradient methods are recorder implementation details; stops are recorded above.
  return JSON.parse(JSON.stringify(calls)) as unknown[];
}
for(const kind of ['tower','stone','fire','barrage'] as const)test(`city feedback ${kind}: deterministic, reduced motion static, lifetime bounded`,()=>{
  const render=(age:number,reduced=false)=>record(c=>kind==='barrage'?drawArrowRain(c,{x:40,y:50},{x:120,y:180},age,reduced):drawCityWeaponHit(c,{x:40,y:50},{x:120,y:180},kind,age,reduced));
  assert.deepEqual(render(180),render(180));assert.notDeepEqual(render(180),render(500));assert.deepEqual(render(180,true),render(600,true));assert.deepEqual(render(-1),[]);assert.deepEqual(render(1100),[]);assert.deepEqual(render(NaN),[]);
});
test('city fittings follow real ability, suppression and rampart expiry without changing state',()=>{
  const b=createBattle('A01',{id:'fittings',ruleRevision:'1.8',topology:{version:1,template:'radial',seed:101}});
  for(const camp of b.camps){camp.owner='P';const before=structuredClone(camp);const render=(clock:number,reduced=true)=>record(c=>drawCityFitting(c,{x:100,y:200},camp,1,clock,reduced));assert.deepEqual(render(100),render(900));assert.deepEqual(camp,before);}
  const c=b.camps[0]!;c.rampartUntil=6000;
  const render=(clock:number)=>record(ctx=>drawCityFitting(ctx,{x:100,y:200},c,1,clock,true));
  assert.deepEqual(render(100),render(5999));assert.notDeepEqual(render(5999),render(6000));
});

test('city feedback shares the existing particle budget even with simultaneous new weapons and orders',()=>{
  const events:BattleEvent[]=Array.from({length:40},(_,i)=>({id:i+1,atMs:0,type:i%2?'card':'tower-shot',targetId:`city-${i}`,reason:i%2?'barrage':undefined,ability:i%2?undefined:'fire'}));
  const selected=selectBattleAccents(events);assert.ok(selected.size>0&&selected.size<40);
  assert.ok(events.filter(e=>selected.has(e.id)).reduce((n,e)=>n+battleAccentCost(e),0)<=80);
});


for(const kind of ['grain','wood','drum'] as const)test(`passive ${kind} cue is bounded, static in reduced motion and restores canvas state`,()=>{
  const draw=(age:number,reduced=false)=>record(c=>drawCityAbilityPulse(c,{x:100,y:120},kind,age,reduced));
  assert.ok(draw(180).length);assert.notDeepEqual(draw(180),draw(600));assert.deepEqual(draw(180,true),draw(600,true));
  for(const age of [-1,900,NaN,Infinity])assert.deepEqual(draw(age),[]);
});
test('grain feedback follows real production, throttles repeats, ignores full/neutral/suppressed cities and clears on restore',()=>{
  const b=createBattle('A01',{id:'grain-cue',ruleRevision:'1.8',topology:{version:1,template:'radial',seed:101}}),c=b.camps[0]!,f=new CityAbilityFeedback();
  const e=advanceBattle(b,1000);assert.ok(e.some(e=>e.ability==='grain'));f.consume(b,e);assert.equal(f.frame(c,b.gameMs)?.kind,'grain');
  const first=f.frame(c,b.gameMs);f.consume(b,e);assert.equal(f.frame(c,b.gameMs),first);
  f.consume(b,advanceBattle(b,2000));assert.equal(f.frame(c,b.gameMs),undefined);
  f.consume(b,advanceBattle(b,4000));assert.equal(f.frame(c,b.gameMs)?.kind,'grain');
  c.feintUntil=6000;assert.equal(f.frame(c,4000),undefined);f.reset();assert.equal(f.frame(c,4000),undefined);
  for(const state of ['full','neutral','suppressed']){const x=createBattle('A01',{id:state,ruleRevision:'1.8',topology:{version:1,template:'radial',seed:101}}),city=x.camps[0]!;if(state==='full')city.garrison=50;if(state==='neutral')city.owner=null;if(state==='suppressed')city.feintUntil=6000;const events=advanceBattle(x,1000);assert.ok(!events.some(e=>e.targetId===city.id&&e.ability==='grain'));}
});
test('drum and wood cues are sourced from actual dispatch and damage, not idle timers',()=>{
  const b=createBattle('A01',{id:'ability-cue',ruleRevision:'1.8',topology:{version:1,template:'radial',seed:101}}),f=new CityAbilityFeedback();
  const source=b.camps.find(c=>c.id==='A01-N4')!,target=b.camps.find(c=>c.id==='A01-P1')!;
  source.owner='E1';source.ability='drum';source.garrison=30;target.ability='wood';target.garrison=30;
  const action=applyBattleAction(b,{kind:'dispatch',sourceId:source.id,targetId:target.id,faction:'E1',sequence:1});assert.ok(action.ok);assert.equal(action.events.find(e=>e.type==='dispatch')?.ability,'drum');
  f.consume(b,action.events);assert.equal(f.frame(source,0)?.kind,'drum');assert.equal(f.frame(target,0),undefined);
  const events=advanceBattle(b,b.armies[0]!.arrivalAtMs);assert.ok(events.some(e=>e.type==='arrival'&&e.ability==='wood'));f.consume(b,events);assert.equal(f.frame(target,b.gameMs)?.kind,'wood');
  target.owner='E2';assert.equal(f.frame(target,b.gameMs),undefined);
  for(const suppress of [true,false]){const x=createBattle('A01',{id:'blocked-cue',ruleRevision:'1.8',topology:{version:1,template:'radial',seed:101}}),s=x.camps.find(c=>c.id==='A01-N4')!,t=x.camps[0]!;s.owner='E1';s.ability='drum';s.garrison=30;s.feintUntil=10000;t.ability='wood';if(suppress)t.feintUntil=10000;else t.rampartUntil=10000;
    const a=applyBattleAction(x,{kind:'dispatch',sourceId:s.id,targetId:t.id,faction:'E1',sequence:1});assert.ok(a.ok);assert.equal(a.events.find(e=>e.type==='dispatch')?.ability,undefined);assert.ok(!advanceBattle(x,x.armies[0]!.arrivalAtMs).some(e=>e.ability==='wood'));
  }
});

test('wood shows a blocked single-point volley without inventing a loss receipt',()=>{
  const b=createBattle('A01',{id:'wood-block',ruleRevision:'1.8',topology:{version:1,template:'radial',seed:101}}),source=b.camps.find(c=>c.id==='A01-N3')!,target=b.camps.find(c=>c.id==='A01-E1')!;
  source.owner='P';source.garrison=8;source.ability='grain';target.ability='wood';
  const result=applyBattleAction(b,{kind:'dispatch',sourceId:source.id,targetId:target.id,faction:'P',sequence:1});assert.ok(result.ok);
  const events=advanceBattle(b,b.armies[0]!.volleyCheckAtMs!);const block=events.find(e=>e.type==='garrison-loss'&&e.targetId===target.id);
  assert.equal(block?.ability,'wood');assert.equal(block?.amount,0);const gains=new TroopGains();gains.consume(block!,target.owner,b.gameMs);assert.deepEqual(gains.frames(target.id,target.owner,b.gameMs),[]);const feedback=new CityAbilityFeedback();feedback.consume(b,events);assert.equal(feedback.frame(target,b.gameMs)?.kind,'wood');
});

test('neutral oil fittings retain orange flames; reduced motion is static and invalid coordinates are rejected',()=>{
  const b=createBattle('A01',{id:'oil',ruleRevision:'1.8',topology:{version:1,template:'radial',seed:101}}),camp=b.camps.find(c=>c.ability==='fire')!,before=structuredClone(camp);
  const draw=(time:number,reduced:boolean)=>record(c=>drawCityFitting(c,{x:50,y:80},camp,1,time,reduced));
  assert.equal(camp.owner,null);assert.ok(JSON.stringify(draw(100,true)).includes('#D86B2BD9'));assert.ok(JSON.stringify(draw(100,true)).includes('#E8C68DB0'));
  assert.deepEqual(draw(100,true),draw(800,true));assert.notDeepEqual(draw(100,false),draw(800,false));assert.deepEqual(camp,before);
  for(const value of [NaN,Infinity])assert.deepEqual(record(c=>drawCityFitting(c,{x:value,y:80},camp,1,100,false)),[]);
});
