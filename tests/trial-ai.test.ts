import test from 'node:test';
import assert from 'node:assert/strict';
import { factionOf } from '../src/core/battle.ts';
import { act, advance, aiOrder, createTrial, deck, enemy, equipBoats, front, home, preview, restore, type Trial, type TrialAction } from './empty-city-trial.ts';
import { boatStats } from './straw-boats.ts';

const flank='A01-N3';
const city=(t:Trial,id:string)=>t.battle.camps.find(c=>c.id===id)!;
const orders=(t:Trial)=>factionOf(t.battle,'E1')!.orders!;
const reload=(t:Trial)=>restore(JSON.stringify(t));
const seal={kind:'card',cardId:'emptyCity',targetId:front,faction:'P',sequence:1} as const;
const boats={...seal,cardId:'strawBoats'} as const;
const attack={kind:'dispatch',sourceId:enemy,targetId:front,faction:'E1',sequence:1} as const;
const shoot={kind:'card',cardId:'barrage',faction:'E1',targetId:front,sequence:2} as const;
function layout(e:number,f:number){
  const t=createTrial(6,true,true);
  equipBoats(t,'E1');
  city(t,enemy).garrison=e;
  city(t,front).garrison=f;
  return t;
}
function expectPlan(t:Trial,expected:TrialAction|null){
  const before=structuredClone(t);
  assert.deepEqual(aiOrder(t,'E1'),expected);
  assert.deepEqual(aiOrder(reload(t),'E1'),expected);
  if(expected)assert.ok(preview(t,expected).ok);
  assert.deepEqual(t,before);
}

test('the scheduled defender seals before dispatch, prepares boats, then marches after expiry across a reload',()=>{
  const t=layout(7,40);
  assert.deepEqual(deck(t,'E1'),['emptyCity','march','strawBoats','feint','barrage','rampart']);
  const once=structuredClone(t),events=advance(once,16000);
  const parts=advance(t,7999);
  assert.equal(t.seals.length,0);
  parts.push(...advance(t,8000));
  const raid={...attack,sourceId:front,targetId:enemy,faction:'P'} as const;
  assert.equal(preview(t,raid).ok,false);
  const r=reload(t);
  parts.push(...advance(r,11500),...advance(r,12999));
  assert.equal(preview(r,raid).ok,false);
  parts.push(...advance(r,13000));
  assert.equal(preview(r,raid).ok,true);
  parts.push(...advance(r,16000));
  assert.deepEqual(parts,events);
  assert.deepEqual(r,once);
  assert.deepEqual(events.filter(e=>e.faction==='E1'&&(e.type==='card'||e.type==='dispatch')).map(e=>[e.atMs,e.reason,e.targetId]),
    [[8000,'emptyCity',enemy],[11500,'strawBoats',enemy],[15000,'march',flank]]);
});

test('visible pressure triggers boats without reading the opposing cooldown, hidden slots or future schedule',()=>{
  const t=layout(14,20);
  const protect={...boats,faction:'E1',targetId:enemy} as const;
  expectPlan(t,protect);
  const p=factionOf(t.battle,'P')!;
  p.orders!.readyAt.barrage=30000;
  p.nextAiAtMs=30000;
  equipBoats(t);
  expectPlan(t,protect);
  assert.ok(act(t,protect).ok);
  assert.notDeepEqual(aiOrder(t,'E1'),{...protect,sequence:2});
  const hit=layout(14,20);
  assert.ok(act(hit,protect).ok);
  assert.ok(act(hit,{...shoot,faction:'P',targetId:enemy,sequence:1}).ok);
  assert.deepEqual(boatStats(reload(hit).boats,0,'E1'),{casts:1,unused:0,blocked:3,deaths:3,converted:3,net:0});
});

test('a possible shot alone does not displace a winning march',()=>{
  const t=layout(13,25);
  const events=advance(t,8000);
  assert.ok(events.some(e=>e.type==='dispatch'&&e.faction==='E1'&&e.targetId===flank&&e.reason==='march'));
  assert.equal(t.boats.casts.length,0);
});

test('no boat on an exposed city without an active support camp, no seal against an army already on the road',()=>{
  const t=layout(10,18);
  assert.ok(act(t,{...shoot,cardId:'feint',sequence:1}).ok);
  expectPlan(t,null);
  const r=layout(5,40);
  assert.ok(act(r,{...attack,sourceId:front,targetId:enemy,faction:'P'}).ok);
  const plan=aiOrder(r,'E1');
  assert.notEqual(plan?.kind==='card'&&plan.cardId,'emptyCity');
  const locked=createTrial(3);
  city(locked,enemy).garrison=5;
  city(locked,front).garrison=40;
  expectPlan(locked,{...seal,cardId:'mobilize',faction:'E1',targetId:enemy});
  assert.equal(aiOrder(locked,'E'),null);
  locked.battle.status='paused';
  assert.equal(aiOrder(locked,'E1'),null);
});

test('both expired effects stay unavailable during cooldown despite renewed pressure',()=>{
  const t=layout(5,40);
  assert.ok(act(t,{...seal,targetId:enemy,faction:'E1'}).ok);
  assert.ok(act(t,{...boats,targetId:enemy,faction:'E1',sequence:2}).ok);
  advance(t,6000);
  expectPlan(t,null);
  const ready=layout(city(t,enemy).garrison,city(t,front).garrison);
  expectPlan(ready,{...seal,faction:'E1',targetId:enemy});
});

test('a seal just before the first scheduled move changes the captured city, not the decision time',()=>{
  const t=layout(40,1);
  Object.assign(city(t,flank),{owner:'P',garrison:8});
  advance(t,6501);
  const control=reload(t);
  assert.ok(act(t,seal).ok);
  for(const [trial,target] of [[control,front],[t,flank]] as const){
    const events=advance(trial,12000).filter(e=>e.faction==='E1');
    assert.ok(events.some(e=>e.type==='dispatch'&&e.atMs===8000&&e.targetId===target));
    assert.ok(events.some(e=>e.type==='capture'&&e.targetId===target));
  }
});

test('two decisions on a sealed approach take a winning flank, then recompute when it opens',()=>{
  const t=layout(40,1);
  Object.assign(city(t,flank),{owner:'P',garrison:8});
  const main={...attack,march:true},alt={...main,targetId:flank};
  expectPlan(t,main);
  assert.ok(act(t,seal).ok);
  expectPlan(t,alt);
  const alternate=structuredClone(t);
  assert.ok(act(alternate,alt).ok);
  assert.ok(advance(alternate,5000).some(e=>e.type==='capture'&&e.targetId===flank&&e.faction==='E1'));
  advance(t,4999);
  expectPlan(t,alt);
  advance(t,5000);
  expectPlan(t,main);
});

test('reroute honors march cooldown, sealed sources and losing alternatives',()=>{
  const t=layout(40,1);
  Object.assign(city(t,flank),{owner:'P',garrison:8});
  orders(t).readyAt.march=10000;
  assert.ok(act(t,seal).ok);
  expectPlan(t,{...attack,march:false,targetId:flank});
  city(t,flank).garrison=45;
  expectPlan(t,null);
  city(t,flank).garrison=8;
  assert.ok(act(t,{...seal,targetId:enemy,faction:'E1'}).ok);
  expectPlan(t,null);
});

function assault(){
  const t=layout(38,12);
  equipBoats(t);
  assert.ok(act(t,attack).ok);
  assert.ok(act(t,boats).ok);
  return t;
}
test('zero-net arrows give way to fire or a better shot, respecting support and cooldown',()=>{
  const t=assault();
  expectPlan(t,{...shoot,cardId:'feint'});
  Object.assign(city(t,flank),{owner:'P',garrison:12});
  expectPlan(t,{...shoot,targetId:flank});
  orders(t).readyAt.barrage=30000;
  expectPlan(t,{...shoot,cardId:'feint'});
});

test('a protected garrison can still be worth targeting for actual army casualties',()=>{
  const t=assault();
  assert.ok(act(t,{...attack,sourceId:front,targetId:home,faction:'P',sequence:2}).ok);
  expectPlan(t,shoot);
  const events=act(t,shoot).events;
  assert.equal(events.find(e=>e.type==='army-loss')?.amount,2);
  assert.equal(boatStats(t.boats,0).net,0);
});

test('retain arrows while taking another road, then fire at exact boat expiry',()=>{
  const t=layout(46,9);
  equipBoats(t);
  assert.ok(act(t,boats).ok);
  advance(t,3000);
  assert.ok(act(t,attack).ok);
  orders(t).readyAt.feint=7500;
  advance(t,5999);
  expectPlan(t,{...attack,targetId:flank,sequence:2,march:true});
  advance(t,6000);
  expectPlan(t,shoot);
  assert.ok(act(t,shoot).ok);
  assert.equal(boatStats(t.boats,6000).unused,1);
});
