import test from 'node:test';
import assert from 'node:assert/strict';
import { advanceBattle, applyBattleAction, battleStats, createBattle, factionOf } from '../src/core/battle.ts';
import { roadId } from '../src/core/maneuvers.ts';
import { tieredMerit } from '../src/core/progress.ts';
import { advance, COOLDOWN_MS, DEPOT, divert, DRUM, exercise, HOME, observedBattle, RESERVE, trial } from './decoy.ts';

const order={kind:'dispatch',sourceId:HOME,targetId:DEPOT,sequence:1,faction:'P'} as const;
function setup(){
  const b=createBattle('A04',{id:'isolation',pace:{version:1,durationMs:180000}});
  const camp=(id:string)=>b.camps.find(c=>c.id===id)!;
  camp(HOME).garrison=41;
  for(const f of b.factions)f.orders!.equipped=['ambush','recall','march','feint','supply','rampart'];
  return {t:trial(b),b,camp};
}

test('both roads must exist, be distinct and attackable before committing either order',()=>{
  const {t,b,camp}=setup();
  assert.throws(()=>trial(createBattle('L01',{id:'lesson'})),RangeError);
  const reject=(cmd:Parameters<typeof divert>[1],other=DRUM)=>{
    const before=structuredClone(t);
    assert.equal(divert(t,cmd,other).ok,false);
    assert.deepEqual(t,before);
  };
  for(const other of [HOME,DEPOT,RESERVE,'missing'])reject(order,other);
  for(const targetId of [HOME,RESERVE,'missing'])reject({...order,targetId});
  reject({...order,sourceId:RESERVE});
  reject({...order,sequence:0});
  reject({...order,march:true});
  reject({...order,relayTargetId:RESERVE});
  camp(DRUM).owner='P';reject(order);
  reject({...order,targetId:DRUM},DEPOT);
  camp(DRUM).owner=null;
  camp(HOME).garrison=1;reject(order);
  camp(HOME).garrison=2;
  b.camps=b.camps.filter(c=>c.id!==DRUM);
  reject(order);
});

test('only the real half leaves, cooldown is independent and expires on the tick',()=>{
  const {b,t,camp}=setup();
  const before=battleStats(b);
  assert.ok(divert(t,order,DRUM).ok);
  assert.equal(camp(HOME).garrison,21);
  assert.deepEqual(battleStats(b),before);
  assert.equal(t.shadows[0]!.initialCount,20);
  assert.equal(b.armies.length,1);
  assert.equal(observedBattle(t,'P').armies.length,1);
  assert.ok(divert(t,{...order,sourceId:'A04-E1',faction:'E1',targetId:'A04-N3'},DRUM).ok);
  assert.equal(t.shadows.length,2);
  advance(t,COOLDOWN_MS-1);
  const again={...order,sequence:2};
  assert.equal(divert(t,again,DRUM).ok,false);
  advance(t,COOLDOWN_MS);
  for(const id of [DRUM,DEPOT])camp(id).owner=null;
  assert.ok(divert(t,again,DRUM).ok);
});

test('pause freezes tracks, real recall leaves a bluff, arrival removes it without combat',()=>{
  const {b,t}=setup();
  assert.ok(divert(t,order,DRUM).ok);
  const shadow=t.shadows[0]!,end=shadow.arrivalAtMs;
  b.status='paused';
  assert.deepEqual(advance(t,end),[]);assert.equal(b.gameMs,0);
  assert.equal(divert(t,{...order,sequence:2},DRUM).ok,false);
  b.status='running';
  assert.throws(()=>advance(t,1.2),RangeError);
  advance(t,250);
  const recall={kind:'card',cardId:'recall',faction:'P',sequence:2,targetId:shadow.id} as const;
  assert.equal(applyBattleAction(b,recall).ok,false);
  assert.ok(applyBattleAction(b,{...recall,targetId:b.armies[0]!.id}).ok);
  advance(t,end-1);
  assert.equal(b.armies.length,0);assert.equal(t.shadows.length,1);
  assert.ok(!advance(t,end).some(e=>e.type==='arrival'||e.type==='capture'));
  assert.deepEqual(t.shadows,[]);
});

test('a decoy never consumes an ambush, takes fire, creates events or affects final merit',()=>{
  const {b,t,camp}=setup();
  camp(DRUM).owner='E1';camp(DRUM).ability='tower';camp(DRUM).nextShotAtMs=2000;
  const ambush={kind:'card',cardId:'ambush',faction:'E1',sequence:1,targetId:roadId(HOME,DRUM)} as const;
  assert.ok(applyBattleAction(b,ambush).ok);
  const control=structuredClone(b);
  assert.deepEqual(divert(t,order,DRUM),applyBattleAction(control,order));
  assert.equal(t.shadows[0]!.maneuver,undefined);
  for(const time of [2000,t.shadows[0]!.arrivalAtMs,b.deadlineMs!]){
    const events=advance(t,time);
    assert.deepEqual(events,advanceBattle(control,time));
    assert.deepEqual(b,control);
    assert.ok(!b.ambushes!.some(z=>z.triggered));
  }
  const merit=(state:typeof b)=>tieredMerit(state.result,state.result!.independentWinner==='P',state.hasPlayerDispatch,state.pace!.durationMs);
  assert.ok(b.result);assert.deepEqual(b.result.ranks,control.result!.ranks);
  assert.equal(merit(b),merit(control));
});

test('deadline cancels outstanding signals and never extends play',()=>{
  const {t,b}=setup();
  advance(t,b.deadlineMs!-1);
  assert.ok(divert(t,order,DRUM).ok);
  advance(t,b.deadlineMs!);
  assert.equal(b.status,'finished');assert.deepEqual(t.shadows,[]);
  assert.equal(divert(t,{...order,sequence:2},DRUM).ok,false);
});

for(const level of ['beginner','normal'] as const){
  test(level+' sees identical threats after swapping truth, with no shared references',()=>{
    const a=exercise(true,500,DEPOT,level),z=exercise(true,500,DRUM,level);
    assert.deepEqual(a.action,z.action);
    const view=observedBattle(a.t,'E1');
    assert.deepEqual(view,observedBattle(z.t,'E1'));
    assert.equal(view.armies.length,3);
    for(const army of view.armies)army.remainingCount=0;
    assert.equal(a.t.shadows[0]!.remainingCount,20);
    assert.equal(a.t.battle.armies[0]!.remainingCount,20);
  });

  test(level+' redirects only when the earlier threat can still be relieved',()=>{
    for(const delay of [500,562,563,600])for(const attack of [DEPOT,DRUM])for(const bluff of [false,true]){
      const {t,start,action}=exercise(bluff,delay,attack,level);
      const b=t.battle,actor=factionOf(b,'E1')!;
      if(attack===DEPOT||bluff||delay<=562){
        assert.equal(action?.kind,'dispatch');
        assert.equal(action.sourceId,RESERVE);
        assert.equal(action.targetId,(bluff||attack===DRUM)&&delay<=562?DRUM:DEPOT);
        assert.ok(action.march);assert.ok(actor.orders!.readyAt.march>b.gameMs);
        if(action.targetId===DRUM)assert.equal(b.armies[1]!.arrivalAtMs,start+delay+3938);
      }
      let sliced=structuredClone(t);
      const events=advance(t,start+6300),parts=[];
      while(sliced.battle.gameMs<start+6300){
        parts.push(...advance(sliced,Math.min(sliced.battle.gameMs+333,start+6300)));
        sliced=JSON.parse(JSON.stringify(sliced));
      }
      assert.deepEqual(parts,events);assert.deepEqual(sliced,JSON.parse(JSON.stringify(t)));
      const taken=attack===DEPOT?bluff&&delay<=562:delay>562;
      assert.equal(b.camps.find(c=>c.id===attack)!.owner,taken?'P':'E1');
      assert.equal(b.camps.find(c=>c.id===(attack===DEPOT?DRUM:DEPOT))!.owner,'E1');
      assert.deepEqual(t.shadows,[]);
    }
  });
}
