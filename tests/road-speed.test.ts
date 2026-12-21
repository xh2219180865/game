import test from 'node:test';
import assert from 'node:assert/strict';
import {validateBattle} from '../src/app/validation.ts';
import {chooseAiAction} from '../src/core/ai.ts';
import {createBattle,applyBattleAction,advanceBattle,factionOf} from '../src/core/battle.ts';
import {armyPosition,distance,travelTime} from '../src/core/geometry.ts';
import {roadId,placeAmbush} from '../src/core/maneuvers.ts';
import type {Battle,TopologySpec} from '../src/core/types.ts';
import {dispatchPreview,isMarching} from '../src/render/battle-presentation.ts';

const trial={version:6,template:'pass',seed:202} as const;

function setup(topology:TopologySpec=trial){
  return createBattle('A02',{id:'roads',topology,
    strategyLoadout:['march','recall','ambush','feint','supply','barrage']});
}
const camp=(b:Battle,id:string)=>b.camps.find(c=>c.id==='A02-'+id)!;
function send(b:Battle,from:string,to:string,march=false,via?:string){
  const result=applyBattleAction(b,{kind:'dispatch',faction:'P',sequence:factionOf(b,'P')!.lastActionSequence+1,
    sourceId:camp(b,from).id,targetId:camp(b,to).id,march,relayTargetId:via&&camp(b,via).id});
  assert.ok(result.ok,result.reason);
  return b.armies.at(-1)!;
}

for(const [start,end,multiplier] of [['P1','N4',1.2],['P1','N2',.75],['N4','N2',.75],['N2','N5',1],['N3','N5',.75]] as const){
  test(start+' to '+end+' in both directions: drag, charge, actual ETA and arrival use one speed',()=>{
    for(const [from,to] of [[start,end],[end,start]] as const)for(const march of [false,true]){
      const b=setup(),s=camp(b,from),t=camp(b,to);
      s.owner='P';s.garrison=40;
      const preview=dispatchPreview(b,s,t,march),army=send(b,from,to,march);
      const speed=20*(s.type==='relay'?1.35:1)*multiplier;
      const delay=(v:number)=>Math.max(1000,Math.ceil((distance(s,t)-36)*1000/v));
      assert.ok(preview.valid);
      assert.equal(preview.normalMs,delay(speed));
      assert.equal(preview.travelMs,delay(Math.min(48,speed*(march?1.6:1))));
      assert.equal(army.arrivalAtMs,preview.travelMs);
      assert.equal(isMarching(b,army),march);
      advanceBattle(b,army.arrivalAtMs-1);assert.ok(b.armies.includes(army));
      advanceBattle(b,army.arrivalAtMs);assert.ok(!b.armies.includes(army));
      assert.equal(b.strategyStats!.marchMs,preview.normalMs-preview.travelMs);
    }
  });
}

for(const target of ['N2','N4'])test(target+' ambush entry, expiry, extension, return and saved route never compound terrain',()=>{
  for(const march of [false,true]){
    const b=setup(),s=camp(b,'P1'),t=camp(b,target),id=roadId(t.id,s.id);
    b.ambushes=[{faction:'E1',roadId:id,untilMs:1800}];
    const preview=dispatchPreview(b,s,t,march),a=send(b,'P1',target,march),speed=a.speed;
    assert.equal(preview.ambushed,false);assert.ok(a.arrivalAtMs>preview.travelMs);
    assert.ok(a.maneuver!.segments.some(leg=>leg.untilMs===1800));
    const split=structuredClone(b),events=advanceBattle(b,1900);
    const steps=[];for(let ms=19;ms<=1900;ms+=19)steps.push(...advanceBattle(split,ms));
    assert.deepEqual(steps,events);assert.deepEqual(split,b);
    const position=armyPosition(a,b.gameMs);
    assert.ok(applyBattleAction(b,{kind:'card',faction:'P',sequence:2,cardId:'recall',targetId:a.id}).ok);
    assert.ok(distance(position,armyPosition(a,b.gameMs))<1e-8);
    placeAmbush(b,id,'E1');placeAmbush(b,id,'E1');
    assert.equal(a.speed,Math.min(48,speed*1.3));
    const restored=JSON.parse(JSON.stringify(b));validateBattle(restored);
    const bad=structuredClone(restored);bad.armies[0].maneuver.segments[0].untilMs++;
    assert.throws(()=>validateBattle(bad));
    assert.deepEqual(advanceBattle(restored,a.arrivalAtMs),advanceBattle(b,a.arrivalAtMs));
    assert.deepEqual(restored,b);
  }
});

test('relay begins a fresh ordinary cavalry leg on the mountain road',()=>{
  const b=setup(),via=camp(b,'N4');via.owner='P';via.nextShotAtMs=500;
  const first=send(b,'P1','N4',true,'N2');
  assert.equal(first.arrivalAtMs,2344);
  advanceBattle(b,first.arrivalAtMs);
  const second=b.armies[0]!;
  assert.equal(second.sourceId,via.id);assert.equal(second.departedAtMs,first.arrivalAtMs);
  assert.equal(second.speed,20*1.35*.75);assert.equal(second.charging,undefined);
  assert.equal(second.arrivalAtMs-second.departedAtMs,travelTime(via,camp(b,'N2'),second.speed));
  validateBattle(b);
});

test('standard AI forecasts the slower road before choosing a capture',()=>{
  {
    const b=setup(trial);camp(b,'N1').garrison=50;
    factionOf(b,'E1')!.orders!.readyAt.mobilize=10000;
    const action=chooseAiAction(b,'E1');
    assert.ok(action?.kind==='dispatch'&&action.targetId==='A02-N3');
    assert.ok(applyBattleAction(b,action).ok);
    const arrival=b.armies[0]!.arrivalAtMs;
    assert.equal(arrival,6535);
    advanceBattle(b,arrival);assert.equal(camp(b,'N3').owner,'E1');
  }
});
