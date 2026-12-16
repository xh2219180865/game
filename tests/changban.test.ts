import test from 'node:test';
import assert from 'node:assert/strict';
import { checksum } from '../src/app/storage.ts';
import { validateBattle } from '../src/app/validation.ts';
import { createBattle } from '../src/core/battle.ts';
import { connected } from '../src/core/maps.ts';
import { advance, act, createTrial, quit, restore, snapshot, CORE, HOLD_MS, REAR, SOUTH, type Trial } from './changban.ts';
import type { BattleEvent } from '../src/core/types.ts';

const north='A01-N1',west='A01-N2',east='A01-N3';
const send=(sourceId:string,targetId=CORE,march=false)=>({kind:'dispatch',sourceId,targetId,march} as const);
const cast=(cardId:'rampart'|'mobilize'|'supply'|'barrage'|'feint',targetId=CORE)=>({kind:'card',cardId,targetId} as const);
type Step=[number,Parameters<typeof act>[1]];
const cards:Step[]=[
  [0,cast('mobilize')],[10,cast('rampart')],[16,cast('supply')],[35,cast('mobilize')],
  [36,cast('rampart')],[41,cast('supply')],[62,cast('rampart')],[66,cast('supply')],[70,cast('mobilize')],
];
const defence:Step[]=[...cards,[88,cast('rampart')],...[0,15,30,45,60,75].map((s):Step=>[s,send(SOUTH)])];
const counter:Step[]=[
  [0,cast('mobilize')],[1,send(SOUTH)],[2,send(REAR,SOUTH)],[3,cast('supply')],[4,cast('feint',north)],
  [6,send(CORE,north,true)],[7,send(SOUTH)],[8,send(REAR,SOUTH)],[11,cast('rampart')],[12,send(north)],
  [14,send(SOUTH)],[15,cast('barrage',west)],[16,send(CORE,west)],[17,send(REAR,SOUTH)],[18,send(north)],
  [20,send(SOUTH)],[22,send(north)],[23,cast('supply')],[25,send(SOUTH)],[26,send(west)],
  [27,send(REAR,SOUTH)],[29,cast('mobilize')],[31,send(CORE,east,true)],
];
function run(t:Trial,steps:Step[],sliced=false){
  const events:BattleEvent[]=[];
  function until(ms:number){
    while(!t.report&&t.battle.gameMs<ms){
      events.push(...advance(t,Math.min(ms,t.battle.gameMs+(sliced?333:HOLD_MS))));
    }
  }
  for(const [second,command] of [...steps].sort(([a],[b])=>a-b)){
    until(second*1000);
    const action=act(t,command);
    assert.ok(action.ok,JSON.stringify({second,command,action}));
    events.push(...action.events);
    if(sliced){
      const copy=restore(snapshot(t));
      assert.equal(copy.battle.status,'paused');
      assert.deepEqual(advance(copy,HOLD_MS),[]);
      copy.battle.status='running';
      assert.deepEqual(copy,t);t=copy;
    }
  }
  until(HOLD_MS);
  assert.deepEqual(restore(snapshot(t)),t);
  assert.equal(t.battle.result,null);
  assert.ok(t.battle.factions.every(f=>f.rank===null));
  assert.ok(!events.some(e=>e.type==='result'));
  return {t,events};
}

test('fixed three-city trial never changes a normal battle or allows an arena save',()=>{
  const original=createBattle('A01',{id:'control'}),t=createTrial('normal');
  assert.deepEqual(t.battle.camps.filter(c=>c.owner==='P').map(c=>c.id).sort(),[CORE,SOUTH,REAR].sort());
  assert.ok(t.schedule.every(w=>connected(t.battle,w.from,w.to)));
  assert.equal(t.battle.deadlineMs,HOLD_MS);
  assert.throws(()=>validateBattle(t.battle));
  assert.deepEqual(createBattle('A01',{id:'control'}),original);
  validateBattle(original);
});

for(const difficulty of ['beginner','normal'] as const){
  test(difficulty+' idle defence falls on the third front while the player still owns two camps',()=>{
    const {t,events}=run(createTrial(difficulty),[]);
    assert.deepEqual(events.filter(e=>e.type==='dispatch').map(e=>[e.atMs,e.sourceId]),[[5000,north],[13000,west],[21000,east]]);
    assert.deepEqual(t.report,{outcome:'lost',won:false,atMs:25300,garrison:0,cities:2});
  });
  for(const steps of [defence,counter]){
    const hold=steps===defence;
    test(difficulty+(hold?' reinforced defence':' early clearance')+' survives uneven ticks and reloads',()=>{
      const direct=run(createTrial(difficulty),steps),{t,events}=direct;
      assert.deepEqual(run(createTrial(difficulty),steps,true),direct);
      assert.equal(t.report!.outcome,hold?'held':'cleared');assert.equal(t.report!.won,true);
      assert.equal(t.report!.atMs,hold?HOLD_MS:33688);
      assert.ok(t.battle.strategyStats!.blocked>0);
      assert.ok(t.battle.strategyStats!.recruits>0&&t.battle.strategyStats!.supplied>0);
      if(hold){
        assert.equal(t.report!.garrison,difficulty==='normal'?58:72);
        assert.ok(events.some(e=>e.atMs===HOLD_MS&&e.type==='arrival'&&e.targetId===CORE));
      }else{
        assert.deepEqual(events.filter(e=>e.type==='capture').map(e=>e.targetId),[north,west,east]);
        assert.ok(!events.some(e=>e.type==='dispatch'&&e.sourceId===west&&e.atMs===28000));
      }
    });
  }
}

test('loss on the deadline takes precedence, but relief in that same arrival group saves the bridge',()=>{
  const thin:Step[]=[...cards,[0,send(SOUTH)]];
  const {t}=run(createTrial('normal'),thin);
  assert.deepEqual(t.report,{outcome:'lost',atMs:HOLD_MS,won:false,garrison:0,cities:2});
  const relief=run(createTrial('normal'),[...thin,[85.407,send(SOUTH)]]);
  assert.equal(relief.t.report!.outcome,'held');
  assert.deepEqual(relief.events.filter(e=>e.atMs===HOLD_MS&&e.type==='arrival').map(e=>e.faction).sort(),['E3','P']);
  assert.equal(run(createTrial('normal'),[...thin,[85.408,send(SOUTH)]]).t.report!.outcome,'lost');
});

test('losing the rear to the western detachment is not terminal',()=>{
  const {events,t}=run(createTrial('normal'),[...defence.filter(([s])=>s!==41),[2,send(REAR,SOUTH)],[17,send(REAR,SOUTH)],[32,send(REAR,SOUTH)]]);
  assert.ok(events.some(e=>e.type==='capture'&&e.targetId===REAR&&e.atMs===34200));
  assert.equal(t.report!.cities,2);assert.equal(t.report!.outcome,'held');
});

test('paused flight, quit, reload and restart never duplicate an order or award a win',()=>{
  const t=createTrial('normal');
  advance(t,5000);assert.ok(act(t,cast('rampart')).ok);
  const copy=restore(snapshot(t));
  assert.equal(copy.battle.status,'paused');assert.equal(copy.battle.armies.length,1);
  assert.deepEqual(advance(copy,HOLD_MS),[]);assert.equal(act(copy,send(SOUTH)).ok,false);
  quit(copy);assert.equal(copy.report!.outcome,'quit');assert.equal(copy.report!.won,false);
  assert.deepEqual(restore(snapshot(copy)),copy);
  assert.deepEqual(advance(copy,HOLD_MS),[]);assert.equal(act(copy,send(SOUTH)).ok,false);
  assert.equal(createTrial('normal').battle.armies.length,0);
  advance(t,HOLD_MS);quit(t);assert.equal(t.report!.outcome,'lost');
});

test('illegal commands, stale timestamps and altered recordings are rejected',()=>{
  const t=createTrial('normal'),before=snapshot(t);
  assert.throws(()=>createTrial('elite' as never));
  for(const bad of [send(REAR),send(north),cast('rampart',east),cast('feint'),send('unknown'),{kind:'upgrade',targetId:CORE} as never]){
    assert.equal(act(t,bad).ok,false);assert.equal(snapshot(t),before);
  }
  assert.throws(()=>advance(t,1.1));advance(t,1);assert.throws(()=>advance(t,0));
  assert.throws(()=>restore(before+'x'));
  for(const patch of [{atMs:90001},{atMs:30000},{log:[{atMs:0,command:send(REAR)}]},
    {log:[{atMs:1,command:send(SOUTH)}]},{log:[{atMs:0,command:{kind:'card',cardId:'march',targetId:CORE}}]}]){
    const body=JSON.stringify({...JSON.parse(before.slice(8)),...patch});assert.throws(()=>restore(checksum(body)+body));
  }
});
