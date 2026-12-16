import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceSimulation} from '../src/core/ai.ts';
import {applyBattleAction} from '../src/core/battle.ts';
import {parseCampaign} from '../src/core/campaign.ts';
import {MAIN_ROUTE} from '../src/core/conquest.ts';
import {isPreset} from '../src/core/topology.ts';
import {matrix,opening,runCase} from '../scripts/map-audit.mjs';

test('each fixed map has two distinct legal lines per spawn and difficulty, including the unused radial exit',()=>{
  const cases=matrix();
  assert.equal(cases.length,96);
  for(const template of MAIN_ROUTE)for(const home of ['P1','E1','E2','E3'])for(const difficulty of ['beginner','normal']){
    const pair=cases.filter(c=>c.template===template&&c.home===home&&c.difficulty===difficulty);
    assert.equal(pair.length,2);
    const [left,right]=pair.map(c=>opening(c));
    assert.deepEqual(left.b,right.b);
    assert.notDeepEqual([left.first,left.goal],[right.first,right.goal]);
    if(template==='hulao'){
      assert.equal(left.other,right.first);assert.equal(right.other,left.first);
    }
    assert.ok(isPreset(left.b.topology));
    assert.equal(left.b.ai.difficulty,difficulty);
    for(const [start,targetId] of [[left,left.first],[right,left.other]] as const){
      const {b,source}=start;
      assert.equal(source,b.mapId+'-'+home);
      assert.ok(applyBattleAction(b,{kind:'dispatch',sourceId:source,targetId,faction:'P',sequence:1}).ok);
      const events=advanceSimulation(b,b.armies[0].arrivalAtMs);
      assert.ok(events.some(e=>e.type==='capture'&&e.faction==='P'&&e.targetId===targetId));
    }
  }
});

test('the audit rejects nonexistent routes, invalid clocks and mismatched campaign maps',()=>{
  const spec=matrix()[0]!;
  for(const patch of [{template:'missing'},{home:'N1'},{route:'bank'},{difficulty:'hard'}])
    assert.throws(()=>opening({...spec,...patch}),RangeError);
  for(const ms of [0,-1,NaN,1.5])assert.throws(()=>runCase(spec,ms),RangeError);
  assert.throws(()=>runCase(spec,2000,'base'),RangeError);
  assert.throws(()=>opening(spec,{topology:opening(matrix().at(-1)).b.topology}),RangeError);
});

test('Chibi bank replay retains the opening, first objective, real card outcomes and final score',()=>{
  const result=runCase({template:'chibi',home:'E3',route:'bank',difficulty:'normal'});
  assert.deepEqual(result.rejected,[]);
  assert.equal(result.firstCapture,'A05-N4');
  assert.equal(result.goal,'A05-N2');
  assert.ok(result.firstMs>0&&result.goalMs>result.firstMs);
  assert.ok(result.lostGoalMs>result.goalMs);
  assert.ok(result.casts.supply>0&&result.effects.supplied>0&&result.spreads>0);
  assert.deepEqual(parseCampaign(result.code)!.topology,result.topology);
  assert.ok(result.atMs>=result.goalMs&&result.rank>=1&&result.rank<=4);
});
