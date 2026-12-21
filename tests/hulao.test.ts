import test from 'node:test';
import assert from 'node:assert/strict';
import {validateBattle} from '../src/app/validation.ts';
import {advanceSimulation,cloneBattle} from '../src/core/ai.ts';
import {advanceBattle,applyBattleAction,createBattle,factionOf} from '../src/core/battle.ts';
import {defenseMultiplier,WOOD_PERCENT} from '../src/core/city-abilities.ts';
import {BASE_ACTIVE_IDS,campCapacity,ENGAGEMENT_V1,FEINT,productionRate} from '../src/core/config.ts';
import {asNumber} from '../src/core/fraction.ts';
import {connected,neighbors} from '../src/core/maps.ts';
import {GATE_ID,generateTopology,HULAO,randomTopology,validTopology} from '../src/core/topology.ts';
import type {Battle,} from '../src/core/types.ts';

const id=(key:string)=>'A06-'+key;
const camp=(b:Battle,key:string)=>b.camps.find(c=>c.id===id(key))!;
const setup=()=>createBattle('A06',{id:'hulao',
  strategyLoadout:BASE_ACTIVE_IDS});

test('Hulao is fixed, rejects altered maps and keeps both outer roads independent of the gate',()=>{
  const b=setup();validateBattle(b);
  assert.deepEqual(b.topology,{template:'hulao',version:11,seed:606});
  for(const altered of [{version:5},{version:10},{seed:607},{template:'chibi'},{themeId:1},{roads:[]}]){
    const spec={...HULAO,...altered};
    assert.equal(validTopology(spec),false);assert.throws(()=>generateTopology(spec),RangeError);
    assert.throws(()=>validateBattle({...b,topology:spec}),/地图生成/);
  }
  assert.throws(()=>validateBattle({...b,topology:undefined}),/地图生成/);
  assert.throws(()=>randomTopology('hulao',606),RangeError);
  for(const path of [['P1','N4','N2','E1','N1'],['P1','N5','N3','E2','N1'],['P1','E3','N1']]){
    for(let i=1;i<path.length;i++)assert.ok(connected(b,id(path[i-1]!),id(path[i]!)));
  }
  for(const home of b.camps.filter(c=>c.owner)){
    const exits=neighbors(b,home.id);assert.ok(exits.length>=2);
    for(const targetId of exits){
      const copy=cloneBattle(b);
      assert.ok(applyBattleAction(copy,{kind:'dispatch',sourceId:home.id,targetId,faction:home.owner!,sequence:1}).ok);
      validateBattle(copy);
    }
  }
  assert.equal(applyBattleAction(b,{kind:'dispatch',sourceId:id('P1'),targetId:id('N1'),faction:'P',sequence:1}).ok,false);
  camp(b,'E3').ability='grain';assert.throws(()=>validateBattle(b));
});

test('fire suppresses gate production and wood, leaves guard armour and expires on the same millisecond after reload',()=>{
  const b=setup(),gate=camp(b,'E3'),home=camp(b,'P1');
  const rate=(c:typeof gate)=>asNumber(productionRate(b,c,factionOf(b,c.owner),b.gameMs));
  assert.equal(gate.id,GATE_ID);assert.equal(gate.tier,3);assert.equal(gate.ability,'wood');
  assert.ok(gate.garrison>home.garrison&&rate(gate)>0&&rate(gate)<rate(home));
  assert.equal(defenseMultiplier(b,gate,false),(100-WOOD_PERCENT)*(100-ENGAGEMENT_V1.guardReductionPercent));
  assert.ok(applyBattleAction(b,{kind:'card',cardId:'feint',targetId:GATE_ID,faction:'P',sequence:1}).ok);
  assert.equal(rate(gate),0);
  const before=gate.garrison,until=FEINT.durationMs;
  const events=advanceSimulation(b,until-1);
  assert.equal(defenseMultiplier(b,gate,false),(100-ENGAGEMENT_V1.guardReductionPercent)*100);
  const restored=cloneBattle(b);validateBattle(restored);
  const final=advanceSimulation(b,until);
  assert.deepEqual(advanceSimulation(restored,until),final);assert.deepEqual(restored,b);
  assert.equal(gate.garrison,before-FEINT.burnPerSecond*until/1000);assert.ok(rate(gate)>0);
  assert.equal(defenseMultiplier(b,gate,false),(100-WOOD_PERCENT)*(100-ENGAGEMENT_V1.guardReductionPercent));
  assert.equal([...events,...final].filter(e=>e.reason==='feint'&&e.type==='garrison-loss').length,until/1000);
  gate.garrison=campCapacity(gate,factionOf(b,gate.owner));
  advanceBattle(b,300000);assert.equal(gate.garrison,campCapacity(gate,factionOf(b,gate.owner)));
});
