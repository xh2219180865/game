import assert from 'node:assert/strict';
import test from 'node:test';
import {validateBattle} from '../src/app/validation.ts';
import {advanceBattle,applyBattleAction,createBattle,factionOf} from '../src/core/battle.ts';
import {BASE_ACTIVE_IDS} from '../src/core/config.ts';
import {travelTime} from '../src/core/geometry.ts';
import {battleMap,neighbors} from '../src/core/maps.ts';
import {generateTopology,riverCrossings,roadId,sampleBezier,segmentDistance,validTopology} from '../src/core/topology.ts';
import type {Battle,} from '../src/core/types.ts';
import {dispatchPreview} from '../src/render/battle-presentation.ts';

const topology={version:8,template:'poisson',seed:303} as const;
const id=(name:string)=>'A03-'+name;
const site=(b:Battle,name:string)=>b.camps.find(c=>c.id===id(name))!;
function setup(){
  return createBattle('A03',{id:'linked',topology,strategyLoadout:BASE_ACTIVE_IDS});
}

test('linked camps are exclusive to fixed seed 303 and leave the previous layout intact',()=>{
  const b=setup();
  for(const bad of [{...topology,seed:304},{...topology,template:'pass' as const,seed:202},{...topology,themeId:1},{...topology,affixIds:[2]}]){
    assert.equal(validTopology(bad),false);
    assert.throws(()=>generateTopology(bad));
  }
  const old=createBattle('A03',{strategyLoadout:BASE_ACTIVE_IDS,id:'old',topology:{...topology,version:4}});
  assert.deepEqual(neighbors(old,id('P1')),[id('N1')]);
  assert.ok(!old.camps.some(c=>c.type==='relay'));
  const map=battleMap(b),water=sampleBezier(map.river!);
  assert.equal(map.roads.length,17);
  assert.deepEqual(map.camps.map(c=>[c.id,c.x,c.y]),old.camps.map(c=>[c.id,c.x,c.y]));
  const crossings=[];
  for(const [i,edge] of map.roads.entries()){
    const [a,z]=edge.map(key=>b.camps.find(c=>c.id===key)!);
    if(riverCrossings(a,z,water).length)crossings.push(roadId(...edge));
    for(const c of b.camps)if(c!==a&&c!==z)assert.ok(segmentDistance(c,a,z)>=76);
    for(const other of map.roads.slice(i+1)){
      assert.notEqual(roadId(...edge),roadId(...other));
      if(!other.some(key=>edge.includes(key)))assert.equal(riverCrossings(a,z,other.map(key=>b.camps.find(c=>c.id===key)!)).length,0);
    }
  }
  assert.deepEqual(crossings.sort(),[roadId(id('N1'),id('N6')),roadId(id('N3'),id('N5'))]);
});

test('all four homes can capture either exit and bypass a single ambushed road',()=>{
  const initial=setup(),homes=initial.camps.filter(c=>c.owner);
  assert.equal(homes.length,4);
  for(const home of homes){
    const exits=neighbors(initial,home.id);
    assert.equal(exits.length,2);
    for(const targetId of exits){
      const blocked=roadId(home.id,exits.find(key=>key!==targetId)!);
      const seen=new Set([home.id]);
      for(const a of seen)for(const z of neighbors(initial,a))if(roadId(a,z)!==blocked)seen.add(z);
      assert.equal(seen.size,initial.camps.length);
      const b=setup(),enemy=home.owner==='E1'?'E2':'E1';
      factionOf(b,enemy)!.orders!.equipped![0]='ambush';
      assert.ok(applyBattleAction(b,{kind:'card',cardId:'ambush',faction:enemy,targetId:blocked,sequence:1}).ok);
      assert.ok(applyBattleAction(b,{kind:'dispatch',sourceId:home.id,targetId,faction:home.owner!,sequence:1}).ok);
      const events=advanceBattle(b,b.armies[0]!.arrivalAtMs);
      assert.ok(!events.some(e=>e.reason==='ambush'));
      const target=b.camps.find(c=>c.id===targetId)!;
      assert.deepEqual([target.owner,target.garrison],[home.owner,2]);
    }
  }
});

for(const [home,via,goal] of [['P1','N2','N3'],['E2','N7','N4']] as const){
  test(via+' relay re-arms as inspired cavalry and survives a save on either leg',()=>{
    const b=setup(),source=site(b,home),relay=site(b,via),target=site(b,goal);
    for(const f of b.factions)f.nextAiAtMs=Number.MAX_SAFE_INTEGER; // isolate relay physics
    assert.deepEqual([relay.type,relay.ability,target.ability],['relay','drum','stone']);
    if(home==='E2'){source.owner='P';site(b,'P1').owner='E2';}
    const action={kind:'dispatch',sourceId:source.id,targetId:relay.id,relayTargetId:target.id,faction:'P',sequence:1} as const;
    const before=structuredClone(b);
    assert.equal(applyBattleAction(b,action).ok,false);
    assert.equal(applyBattleAction(b,{...action,targetId:target.id,relayTargetId:undefined}).ok,false);
    assert.deepEqual(b,before);
    relay.owner='P';relay.garrison=24;
    const preview=dispatchPreview(b,relay,target,false);
    assert.ok(preview.valid);
    assert.ok(applyBattleAction(b,action).ok);
    const first=b.armies[0]!;
    assert.equal(first.troopType,'infantry');assert.equal(first.inspired,false);
    const split=JSON.parse(JSON.stringify(b));validateBattle(split);
    const events=advanceBattle(split,first.arrivalAtMs);
    const restored=JSON.parse(JSON.stringify(split));validateBattle(restored);
    const second=restored.armies[0];
    assert.equal(second.troopType,'cavalry');assert.equal(second.inspired,true);
    assert.equal(second.speed,27);assert.equal(second.arrivalAtMs,first.arrivalAtMs+preview.travelMs);
    split.armies[0].speed=20;split.armies[0].arrivalAtMs=first.arrivalAtMs+travelTime(relay,target,20);
    assert.throws(()=>validateBattle(split),/速度/);
    events.push(...advanceBattle(restored,second.arrivalAtMs-1));
    assert.equal(site(restored,goal).owner,null);
    events.push(...advanceBattle(restored,second.arrivalAtMs));
    assert.deepEqual(events,advanceBattle(b,second.arrivalAtMs));
    assert.deepEqual(restored,b);assert.equal(target.owner,'P');
  });
}

// Force hostile columns into range on both banks. A winning line can go
// the entire game without an enemy approaching the player's tower.
for(const [left,tower,right,stone] of [['P1','N1','E3','N3'],['E2','N6','E1','N4']] as const){
  test(tower+' and '+stone+' defend opposite ends of the same road',()=>{
    const b=setup();
    function send(from:string,to:string,sequence:number){
      assert.ok(applyBattleAction(b,{kind:'dispatch',faction:site(b,from).owner!,sourceId:id(from),targetId:id(to),sequence}).ok);
    }
    send(left,tower,1);send(right,stone,1);
    advanceBattle(b,14000);
    send(tower,stone,2);send(stone,tower,2);
    const shots=advanceBattle(b,20000).filter(e=>e.type==='tower-shot');
    assert.ok(shots.some(e=>e.faction===site(b,left).owner&&e.sourceId===id(tower)&&e.ability==='tower'));
    assert.ok(shots.some(e=>e.faction===site(b,right).owner&&e.sourceId===id(stone)&&e.ability==='stone'));
  });
}

// Identical timing, both exits secured. The first camp leads the attack.
