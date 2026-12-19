import assert from 'node:assert/strict';
import test from 'node:test';
import {validateBattle} from '../src/app/validation.ts';
import {advanceSimulation,chooseAiAction} from '../src/core/ai.ts';
import {advanceBattle,applyBattleAction,createBattle,factionOf} from '../src/core/battle.ts';
import {productionRate} from '../src/core/config.ts';
import {asNumber} from '../src/core/fraction.ts';
import {neighbors} from '../src/core/maps.ts';
import {PRESET_SEEDS,PRESET_TOPOLOGY} from '../src/core/topology.ts';
import type {Battle,BattleAction,BattleEvent} from '../src/core/types.ts';
import {dispatchPreview} from '../src/render/battle-presentation.ts';
import {cityEffect} from '../src/render/city-identity.ts';

const center='A01-N5';
function setup(difficulty:'beginner'|'normal'='normal'){
  return createBattle('A01',{id:'radial',firstDragCompleted:true,pace:{version:1,durationMs:180000},
    topology:{template:'radial',version:PRESET_TOPOLOGY,seed:PRESET_SEEDS.radial},ai:{version:2,difficulty}});
}
const site=(b:Battle,id:string)=>b.camps.find(c=>c.id===id)!;

test('each spawn can take either ring exit directly but cannot skip straight to the tower',()=>{
  const map=setup(),homes=map.camps.filter(c=>c.owner);
  assert.equal(homes.length,4);
  for(const home of homes){
    const exits=neighbors(map,home.id);
    assert.equal(new Set(exits).size,2);
    const send=(b:Battle,targetId:string)=>applyBattleAction(b,{kind:'dispatch',sequence:1,faction:home.owner!,sourceId:home.id,targetId});
    const blocked=setup();
    assert.equal(send(blocked,center).ok,false);
    assert.deepEqual(blocked,map);
    for(const id of exits){
      const b=setup(),target=site(b,id);
      assert.equal(target.owner,null);
      assert.ok(neighbors(b,id).includes(center));
      assert.ok(send(b,id).ok);
      const eta=b.armies[0]!.arrivalAtMs;
      advanceBattle(b,eta-1);assert.equal(target.owner,null);
      advanceBattle(b,eta);assert.equal(target.owner,home.owner);
      assert.equal(target.garrison,2);
    }
  }
});

test('only the central guard doubles its own production, suppression stops both benefits',()=>{
  const b=setup(),tower=site(b,center),owner=factionOf(b,'P')!;
  assert.deepEqual([tower.type,tower.tier,tower.ability],['fort',3,'tower']);
  assert.equal(asNumber(productionRate(b,tower,undefined,0)),0);
  assert.equal(tower.nextShotAtMs,null);
  tower.owner='P';
  const rate=(ms:number)=>asNumber(productionRate(b,tower,owner,ms));
  const ordinary={...tower,id:'A01-N4'};
  assert.equal(rate(0),1.32);
  assert.equal(rate(0),2*asNumber(productionRate(b,ordinary,owner,0)));
  assert.doesNotMatch(cityEffect(b,ordinary),/本城产兵/);
  tower.feintUntil=1000;
  assert.equal(rate(999),0);
  assert.match(cityEffect(b,tower),/停产停射/);
  assert.match(cityEffect(b,tower,true),/解除压制后.*本城产兵 ×2/);
  b.gameMs=1000;tower.garrison=0;
  assert.equal(rate(1000),1.32);
  assert.match(cityEffect(b,tower),/本城产兵 ×2.*需驻军.*射程/);
});

// Same legal opening and cadence. Change only the objective from the tower to
// the eastern base, then let the public AI play, skipping tower orders on the ring.
for(const difficulty of ['beginner','normal'] as const)for(const route of ['center','ring'] as const){
  test(`fixed radial ${difficulty}: ${route} has a winning line`,()=>{
    const b=setup(difficulty),events:BattleEvent[]=[],objective=route==='center'?center:'A01-E1';
    function play(action:BattleAction){
      const result=applyBattleAction(b,action);
      assert.ok(result.ok,`${b.gameMs}: ${JSON.stringify(action)}`);
      events.push(...result.events);
    }
    function at(seconds:number){
      events.push(...advanceSimulation(b,seconds*1000));
      return {faction:'P' as const,sequence:factionOf(b,'P')!.lastActionSequence+1};
    }
    function send(seconds:number,sourceId:string,targetId:string,march=false){
      const actor=at(seconds);
      const preview=dispatchPreview(b,site(b,sourceId),site(b,targetId),march);
      assert.ok(preview.valid,preview.reason);
      play({...actor,kind:'dispatch',sourceId,targetId,march});
      assert.equal(b.armies.at(-1)!.arrivalAtMs,b.gameMs+preview.travelMs);
    }
    const home='A01-P1',south='A01-N4';
    send(0,home,south);
    play({...at(1),kind:'card',cardId:'mobilize',targetId:home});
    send(4,home,south);
    play({...at(6),kind:'card',cardId:'supply',targetId:south});
    play({...at(8),kind:'card',cardId:'feint',targetId:'A01-E1'});
    send(10,home,south);
    play({...at(12),kind:'card',cardId:'rampart',targetId:south});
    send(16,south,objective,true);
    send(18,home,south);
    send(20,south,objective);
    send(24,south,objective);
    send(26,home,'A01-N2');
    for(let ms=28000;ms<=b.deadlineMs!&&b.status==='running';ms+=difficulty==='normal'?800:2000){
      events.push(...advanceSimulation(b,ms));
      if(ms===30000)validateBattle(JSON.parse(JSON.stringify(b)));
      if(b.result)break;
      const action=chooseAiAction(b,'P');
      if(action&&(route==='center'||action.targetId!==center))play(action);
    }
    const captures=events.filter(e=>e.type==='capture'&&e.faction==='P');
    assert.equal(captures[0]!.targetId,south);
    assert.equal(captures[1]!.targetId,objective);
    if(route==='center'){
      assert.ok(events.some(e=>e.type==='tower-shot'&&e.sourceId===center&&e.faction==='P'));
    }else{
      assert.ok(!captures.some(e=>e.targetId===center));
      assert.ok(captures.some(e=>e.targetId==='A01-N3'));
    }
    assert.equal(b.result?.independentWinner,'P');
  });
}
