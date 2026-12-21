import {BASE_ACTIVE_IDS} from '../src/core/config.ts';
import assert from 'node:assert/strict';
import test from 'node:test';
import {advanceBattle,applyBattleAction,createBattle,factionOf} from '../src/core/battle.ts';
import {productionRate} from '../src/core/config.ts';
import {asNumber} from '../src/core/fraction.ts';
import {neighbors} from '../src/core/maps.ts';
import {PRESET_SEEDS,PRESET_TOPOLOGY} from '../src/core/topology.ts';
import type {Battle,} from '../src/core/types.ts';
import {cityEffect} from '../src/render/city-identity.ts';

const center='A01-N5';
function setup(){
  return createBattle('A01',{strategyLoadout:BASE_ACTIVE_IDS,id:'radial',
    topology:{template:'radial',version:PRESET_TOPOLOGY,seed:PRESET_SEEDS.radial}});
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
