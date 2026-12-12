import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {generateTopology,validTopology,sampleBezier,riverCrossings,riverDistance,segmentDistance,TEMPLATE_MAPS,siteCount,NODE_SPACING,NODE_VERTICAL_SPACING} from '../src/core/topology.ts';
import {cityAbilityLayout} from '../src/core/city-abilities.ts';
import {createBattle,applyBattleAction,advanceBattle,factionOf} from '../src/core/battle.ts';
import {advanceSimulation} from '../src/core/ai.ts';
import {battleMap,neighbors} from '../src/core/maps.ts';
import {productionRate} from '../src/core/config.ts';
import {asNumber} from '../src/core/fraction.ts';
import {validateBattle} from '../src/app/validation.ts';
import type {Point} from '../src/core/types.ts';
const distance=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.y-b.y);

// Map snapshots include display names and descriptions. Ability snapshots are independent.
test('version 1 maps retain their exact geometry, ids, initial state and roads',()=>{
  const hashes={radial:'91781304ec89f58c233cd4fd85a1610d1e35a177199020cbd69a32f857515821',pass:'d228167c0e3af64c770789c12e415ef4c98b3dac17021f3d5d379223264cd946',poisson:'feb2e7529f96f2ec88f5d3486415693d36482b79f616f6bca197dbb1fed816d0'};
  for(const template of ['radial','pass','poisson'] as const){
    const maps=[0,1,101,202,303,4294967295].map(seed=>generateTopology({version:1,template,seed}));
    assert.equal(createHash('sha256').update(JSON.stringify(maps)).digest('hex'),hashes[template]);
  }
});

for(const version of [2,3,4] as const)for(const template of ['radial','pass','poisson'] as const)test(`constrained v${version} ${template}: 500 seeds satisfy physical and opening-fairness constraints`,()=>{
  const layouts=new Set<string>(),graphs=new Set<string>(),births=new Set<string>(),types=new Set<string>(),abilitiesSeen=new Set<string>();
  for(const seed of [0xffffffff,...Array.from({length:500},(_,i)=>Math.imul(i,2654435761)>>>0)]){
    const spec={version,template,seed},m=generateTopology(spec),abilities=cityAbilityLayout(m,seed,version),river=sampleBezier(m.river!);
    assert.equal(JSON.stringify(m),JSON.stringify(generateTopology(JSON.parse(JSON.stringify(spec)))));
    assert.ok(Object.isFrozen(m)&&Object.isFrozen(m.camps)&&Object.isFrozen(m.roads));assert.ok(m.camps.length>=9&&m.camps.length<=12);
    const born=m.camps.filter(c=>c.owner);assert.deepEqual(born.map(c=>c.owner),['P','E1','E2','E3']);
    assert.equal(new Set(m.camps.map(c=>c.id)).size,m.camps.length);
    for(const c of born){assert.equal(c.garrison,20);assert.equal(c.tier,1);assert.equal(c.type,'barracks');assert.equal(abilities.get(c.id),'grain');}
    if(version===4)assert.equal(m.camps.length,siteCount(template,seed));
    for(const [i,c]of m.camps.entries()){
      if(version===4){
        assert.ok(c.x>=52&&c.x<=308&&c.y>=74&&c.y<=470);
        assert.ok(riverDistance(c,river)>=60);
        for(const other of m.camps.slice(i+1))assert.ok(Math.abs(c.x-other.x)>=120||Math.abs(c.y-other.y)>=128);
      }else{
        assert.ok(c.x>=46&&c.x<=314&&c.y>=100&&c.y<=464);assert.ok(riverDistance(c,river)>42);
      }
      for(const other of m.camps.slice(i+1))assert.ok(Math.hypot((c.x-other.x)/NODE_SPACING,(c.y-other.y)/NODE_VERTICAL_SPACING)>1);
    }
    if(version>=3){const weaponSites=m.camps.filter(c=>!c.owner&&!/N[1-4]$/.test(c.id)&&['tower','stone','fire'].includes(abilities.get(c.id)!));assert.ok(weaponSites.length>=(template==='radial'?2:1));}
    const first=[1,2,3,4].map(i=>m.camps.find(c=>c.id===`${m.id}-N${i}`)!);
    assert.equal(new Set(first.map(c=>c.type)).size,1);assert.equal(new Set(first.map(c=>abilities.get(c.id))).size,1);
    const distances=first.map((c,i)=>{
      assert.ok(!c.owner&&c.tier===1&&c.garrison===8);assert.ok(['grain','wood','drum'].includes(abilities.get(c.id)!));
      const source=born[i]!;assert.ok(m.roads.some(e=>e.includes(source.id)&&e.includes(c.id)));assert.equal(riverCrossings(source,c,river).length,0);
      const d=distance(source,c);assert.ok(d<=175);for(const other of born)if(other!==source)assert.ok(distance(other,c)>=d*.9);return d;
    });
    assert.ok(Math.max(...distances)-Math.min(...distances)<=35);assert.ok(Math.max(...distances)/Math.min(...distances)<=1.35);
    const segments=m.roads.map(([a,b])=>[m.camps.find(c=>c.id===a)!,m.camps.find(c=>c.id===b)!] as const),crossings=segments.flatMap(([a,b])=>riverCrossings(a,b,river));
    const visited=new Set([m.camps[0]!.id]);for(let pass=0;pass<m.camps.length;pass++)for(const [a,b]of m.roads){if(visited.has(a))visited.add(b);if(visited.has(b))visited.add(a);}assert.equal(visited.size,m.camps.length);
    assert.ok(m.roads.length<=m.camps.length+3);assert.ok(crossings.length>=1&&crossings.length<=(template==='pass'?1:2));
    for(const [i,[a,b]]of segments.entries()){
      assert.ok(!(a.owner&&b.owner));assert.ok(distance(a,b)<=235);assert.ok(m.roads.filter(e=>e.includes(a.id)).length<=4);
      const bridge=riverCrossings(a,b,river);assert.ok(bridge.length<=1);
      for(const crossing of bridge){assert.ok(crossing.sin>=.5);assert.ok(Math.min(distance(a,crossing),distance(b,crossing))>=(version===4?62:46));assert.ok(!a.owner&&!b.owner);}
      if(template==='pass'&&bridge.length){assert.equal(abilities.get(a.id),abilities.get(b.id));assert.equal(a.garrison,b.garrison);assert.equal(a.type,b.type);assert.ok(!['tower','stone','fire'].includes(abilities.get(a.id)!));}
      for(const c of m.camps)if(c!==a&&c!==b)assert.ok(segmentDistance(c,a,b)>=(version===4?76:38));
      for(const [c,d]of segments.slice(i+1))if(a!==c&&a!==d&&b!==c&&b!==d)assert.equal(riverCrossings(a,b,[c,d]).length,0);
    }
    if(template==='radial'){const hub=m.camps.find(c=>c.id==='A01-N5')!;assert.equal(hub.type,'fort');assert.equal(hub.tier,3);assert.equal(hub.garrison,25);assert.equal(abilities.get(hub.id),'tower');assert.ok(distance(hub,{x:180,y:280})<=100);assert.ok(m.roads.filter(e=>e.includes(hub.id)).length>=3);}
    layouts.add(JSON.stringify(m.camps.map(c=>[c.x,c.y])));graphs.add(JSON.stringify(m.roads));births.add(`${born[0]!.x<180?'left':'right'}-${born[0]!.y<280?'top':'bottom'}`);types.add(first[0]!.type);abilitiesSeen.add(abilities.get(first[0]!.id)!);
  }
  assert.ok(layouts.size>400,'variety is more than the fixed fallback layouts');assert.ok(graphs.size>100,'road connectivity changes, not only positions');assert.equal(births.size,4);assert.equal(types.size,3);assert.equal(abilitiesSeen.size,3);
});

test('new descriptors reject invalid versions, extra fields, invalid seeds and template/map mismatches',()=>{
  for(const value of [null,{},[],{version:5,template:'radial',seed:0},{version:2,template:'radial',seed:-1},{version:2,template:'radial',seed:2**32},{version:2,template:'radial',seed:1.5},{version:2,template:'unknown',seed:0},{version:2,template:'radial',seed:0,extra:1}]){assert.equal(validTopology(value),false);assert.throws(()=>generateTopology(value as never));}
  assert.throws(()=>createBattle('A02',{id:'wrong-map',topology:{version:2,template:'radial',seed:1}}));
});

for(const version of [3,4] as const)for(const template of ['radial','pass','poisson'] as const)test(`v${version} ${template} graph: real dispatch, simulation, serialization and ability validation share one seed`,()=>{
  for(const seed of [0,37,0xffffffff]){
    const spec={version,template,seed},b=createBattle(TEMPLATE_MAPS[template],{id:'v2',topology:spec,ruleRevision:'1.8',ai:{version:1,difficulty:seed===37?'normal':'beginner'}});validateBattle(b);
    const source=b.camps[0]!,target=b.camps.find(c=>c.id===`${b.mapId}-N1`)!;
    const invalid=b.camps.find(c=>c!==source&&!neighbors(b,source.id).includes(c.id))!,snapshot=JSON.stringify(b);
    assert.equal(applyBattleAction(b,{kind:'dispatch',sourceId:source.id,targetId:invalid.id,faction:'P',sequence:1}).ok,false);assert.equal(JSON.stringify(b),snapshot);
    assert.equal(applyBattleAction(b,{kind:'dispatch',sourceId:source.id,targetId:target.id,faction:'P',sequence:1}).ok,true);
    advanceSimulation(b,12000);validateBattle(b);const restored=JSON.parse(JSON.stringify(b));validateBattle(restored);assert.deepEqual(battleMap(restored),generateTopology(spec));
    const bad=structuredClone(b);bad.camps[0]!.ability='fire';assert.throws(()=>validateBattle(bad));
    const wrong=structuredClone(b);wrong.topology!.version=1;assert.throws(()=>validateBattle(wrong));
    advanceSimulation(b,240000);validateBattle(b);assert.equal(b.status,'finished');assert.ok(b.result);
  }
});

test('random radial hub retains the actual capture and doubled-production rule',()=>{
  const b=createBattle('A01',{id:'new-hub',ruleRevision:'1.8',topology:{version:2,template:'radial',seed:62}}),hub=b.camps.find(c=>c.id==='A01-N5')!;
  const source=b.camps.find(c=>/^A01-N[1-4]$/.test(c.id)&&neighbors(b,hub.id).includes(c.id))!;assert.ok(source);source.owner='P';source.tier=3;source.garrison=100;
  assert.ok(applyBattleAction(b,{kind:'dispatch',faction:'P',sourceId:source.id,targetId:hub.id,sequence:1}).ok);advanceBattle(b,b.armies[0]!.arrivalAtMs);assert.equal(hub.owner,'P');
  assert.equal(asNumber(productionRate(b,hub,factionOf(b,'P'),b.gameMs)),asNumber(productionRate({...b,topology:undefined},hub,factionOf(b,'P'),b.gameMs))*2);
  hub.feintUntil=b.gameMs+1000;assert.equal(asNumber(productionRate(b,hub,factionOf(b,'P'),b.gameMs)),0);
});


test('version 2 saves keep their geometry and ability assignment',()=>{
  const abilities={radial:'9482fb9438f0b48f4f4702a17a9df4a8157223f1147bc02125d88c3faa4852ed',pass:'0feba8226f05ab1869ec57eec6fb69920ca8a297a5b3a9ea5a7c1a8419e6a56f',poisson:'64feab46d5b7668856f13a30777c31b98bb9b54c4eaef7686005122df8f82841'};
  const hashes={radial:'143985252ca887b4ea765e7b97b054d02c113d7fb12bc12f378fb5d30ede4f4e',pass:'2c0d235cba1def74c5470cae117f2ff40b53e7c32bca295fec2b33bcad0810b7',poisson:'e50b35a352c68106a33d40a4b25ecbff08c3264bcccef7477fb4099d232fa610'};
  for(const template of ['radial','pass','poisson'] as const){
    const maps=[0,1,37,101,4294967295].map(seed=>generateTopology({version:2,template,seed}));
    assert.equal(createHash('sha256').update(JSON.stringify(maps)).digest('hex'),hashes[template]);
    assert.equal(createHash('sha256').update(JSON.stringify([0,1,37,101,4294967295].map(seed=>[...cityAbilityLayout(generateTopology({version:2,template,seed}),seed,2)]))).digest('hex'),abilities[template]);
    for(const seed of [0,37,4294967295]){const b=createBattle(TEMPLATE_MAPS[template],{id:'old-v2',ruleRevision:'1.8',topology:{version:2,template,seed}});validateBattle(JSON.parse(JSON.stringify(b)));}
  }
});

test('v3 topology snapshots remain reproducible after the v4 sampler change',()=>{
  const hashes={radial:'396ec061d7d9469c3af089e47fcdd5dcc0acd7e01d34a136012556f5615e6e68',pass:'858a1bf0bf58ce9f41ee60fc0101e09bb9ba59228f6111a7553de47e5c8cce23',poisson:'7acae097f8026130e6c57584610197e9016b37d9c68efd78893517cdba850d7a'};
  for(const template of ['radial','pass','poisson'] as const){
    const maps=[0,1,37,101,202,303,0xffffffff].map(seed=>generateTopology({version:3,template,seed}));
    assert.equal(createHash('sha256').update(JSON.stringify(maps)).digest('hex'),hashes[template]);
  }
});
