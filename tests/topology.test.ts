import test from 'node:test';
import assert from 'node:assert/strict';
import {generateTopology,delaunayEdges,poissonPoints,sampleBezier,riverDistance,riverCrossings,NODE_SPACING,NODE_VERTICAL_SPACING,PRESET_SEEDS,TEMPLATE_MAPS} from '../src/core/topology.ts';
import {battleMap,connected,MAPS,neighbors} from '../src/core/maps.ts';
import {createBattle,applyBattleAction,advanceBattle,factionOf} from '../src/core/battle.ts';
import {advanceSimulation} from '../src/core/ai.ts';
import {productionRate} from '../src/core/config.ts';
import {fraction} from '../src/core/fraction.ts';
import {validateBattle} from '../src/app/validation.ts';
import {planBattlefieldLandforms} from '../src/render/battlefield-landforms.ts';
import {GameSession} from '../src/app/session.ts';
import {CARD_IDS} from '../src/core/progress.ts';
import type {Point} from '../src/core/types.ts';

for(const template of ['radial','pass','poisson'] as const)test(`${template}: 500 deterministic seeds stay spaced, connected, planar, bounded, with only 1–2 genuine crossings`,()=>{
  for(const seed of [PRESET_SEEDS[template],0xffffffff,...Array.from({length:500},(_,i)=>i)]){
    const spec={version:1 as const,template,seed},m=generateTopology(spec),river=sampleBezier(m.river!),seen=new Set([m.camps[0]!.id]);
    assert.equal(JSON.stringify(m),JSON.stringify(generateTopology(JSON.parse(JSON.stringify(spec)))));
    assert.ok(m.camps.length>=9&&m.camps.length<=12);assert.equal(m.camps.filter(c=>c.owner).length,4);
    for(const [i,c]of m.camps.entries()){
      assert.ok(c.x>=40&&c.x<=320&&c.y>=100&&c.y<=485);
      assert.ok(riverDistance(c,river)>40,`${template}/${seed} river touches ${c.id}`);
      for(const other of m.camps.slice(i+1))assert.ok(Math.hypot(c.x-other.x,c.y-other.y)>(template==='poisson'?NODE_SPACING:80),`${template}/${seed} camps overlap`);
    }
    for(let i=0;i<m.camps.length;i++)for(const [a,b]of m.roads){if(seen.has(a))seen.add(b);if(seen.has(b))seen.add(a);}
    assert.equal(seen.size,m.camps.length);assert.ok(m.roads.length<=m.camps.length+3);
    const roads=m.roads.map(([a,b])=>[m.camps.find(c=>c.id===a)!,m.camps.find(c=>c.id===b)!] as const);
    const crossings=roads.flatMap(([a,b])=>riverCrossings(a,b,river));
    assert.ok(crossings.length>=1&&crossings.length<=2);if(template==='pass')assert.equal(crossings.length,1);
    for(const [i,[a,b]]of roads.entries())for(const [c,d]of roads.slice(i+1))if(a!==c&&a!==d&&b!==c&&b!==d)assert.equal(riverCrossings(a,b,[c,d]).length,0,'no road intersections without a city');
    for(const [a,b]of roads)for(let t=0;t<=1;t+=.025){const p={x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t};if(riverDistance(p,river)<9)assert.ok(riverCrossings(a,b,river).some(c=>Math.hypot(p.x-c.x,p.y-c.y)<12/c.sin+2),'no unbridged bank travel');}
    if(template==='poisson'){
      const triangulation=new Set(delaunayEdges(m.camps).map(e=>e.join(':')));
      for(const [a,b]of m.roads){const edge=[m.camps.findIndex(c=>c.id===a),m.camps.findIndex(c=>c.id===b)].sort((a,b)=>a-b);assert.ok(triangulation.has(edge.join(':')));}
      for(const [i,a]of m.camps.entries())for(const b of m.camps.slice(i+1))assert.ok(Math.hypot((a.x-b.x)/NODE_SPACING,(a.y-b.y)/NODE_VERTICAL_SPACING)>1);
      assert.deepEqual({x:m.camps[0]!.x,y:m.camps[0]!.y},{x:60,y:450});
    }
  }
});

test('Delaunay handles triangles, cocircular and collinear points; invalid geometry and malformed descriptors fail explicitly',()=>{
  assert.equal(delaunayEdges([{x:0,y:0},{x:2,y:0},{x:0,y:2}]).length,3);
  assert.equal(delaunayEdges([{x:0,y:0},{x:1,y:0},{x:1,y:1},{x:0,y:1}]).length,5);
  assert.equal(delaunayEdges([{x:0,y:0},{x:1,y:0},{x:2,y:0},{x:3,y:0}]).length,3);
  assert.throws(()=>delaunayEdges([{x:0,y:0},{x:0,y:0},{x:0,y:1}]));
  for(const spec of [{version:5,template:'radial',seed:0},{version:1,template:'unknown',seed:0},{version:1,template:'poisson',seed:-1},{version:1,template:'poisson',seed:NaN},{version:1,template:'poisson',seed:2**32}])assert.throws(()=>generateTopology(spec as never));
  assert.throws(()=>poissonPoints(0,13,[]));assert.throws(()=>sampleBezier([{x:0,y:NaN}]));
});

test('radial centre: 25 neutral troops, large tier-3 fort; real capture doubles the same fort production, suppression remains authoritative',()=>{
  const b=createBattle('A01',{id:'radial-capture',topology:{version:1,template:'radial',seed:101}}),hub=b.camps.find(c=>c.id==='A01-N5')!,source=b.camps.find(c=>c.id==='A01-N4')!;
  assert.equal(hub.garrison,25);assert.equal(hub.tier,3);assert.equal(hub.type,'fort');assert.equal(neighbors(b,hub.id).length,4);
  assert.deepEqual(productionRate(b,hub,undefined,0),fraction(0));source.owner='P';source.garrison=50;
  assert.equal(applyBattleAction(b,{kind:'dispatch',sequence:1,faction:'P',sourceId:source.id,targetId:hub.id}).ok,true);
  // Supply from a second attack ensures the 25-garrison fort is really captured.
  source.garrison=50;assert.equal(applyBattleAction(b,{kind:'dispatch',sequence:2,faction:'P',sourceId:source.id,targetId:hub.id}).ok,true);
  advanceBattle(b,b.armies[0]!.arrivalAtMs);assert.equal(hub.owner,'P');
  assert.deepEqual(productionRate(b,hub,factionOf(b,'P'),b.gameMs),fraction(33,25));
  assert.deepEqual(productionRate({...b,topology:undefined},hub,factionOf(b,'P'),b.gameMs),fraction(33,50));
  const troops=hub.garrison;advanceBattle(b,b.gameMs+1042);assert.equal(hub.garrison,troops+1);
  hub.feintUntil=b.gameMs+1000;assert.deepEqual(productionRate(b,hub,factionOf(b,'P'),b.gameMs),fraction(0));
});

for(const template of ['radial','pass','poisson'] as const)test(`${template}: rendering and simulation use the generated graph; viewport bridges are never decorative shortcuts`,()=>{
  const b=createBattle(TEMPLATE_MAPS[template],{id:'generated',topology:{version:1,template,seed:PRESET_SEEDS[template]}}),map=battleMap(b);
  validateBattle(b);
  for(const [a,c]of map.roads)assert.equal(connected(b,a,c),true);
  const player=b.camps[0]!,illegal=b.camps.find(c=>c!==player&&!connected(b,player.id,c.id))!;
  assert.equal(applyBattleAction(b,{kind:'dispatch',sequence:1,faction:'P',sourceId:player.id,targetId:illegal.id}).ok,false);
  assert.equal(applyBattleAction(b,{kind:'dispatch',sequence:2,faction:'P',sourceId:player.id,targetId:neighbors(b,player.id)[0]!}).ok,true);
  const original=JSON.parse(JSON.stringify(b));validateBattle(original);assert.deepEqual(battleMap(original),map);
  for(const width of [320,375,430]){
    const k=(width-16)/360,point=(p:Point)=>({x:8+p.x*k,y:90+p.y*k}),camps=map.camps.map(point),routes=map.roads.map(([a,c])=>({from:point(map.camps.find(n=>n.id===a)!),to:point(map.camps.find(n=>n.id===c)!)}));
    const plan=planBattlefieldLandforms(width,800,camps,routes,map.id,{river:map.river!.map(point),scale:k});assert.ok(plan.river);assert.ok(plan.bridges.length>=1&&plan.bridges.length<=2);
    for(const bridge of plan.bridges)assert.ok(riverDistance(bridge,plan.river!.points)<.05);
  }
  advanceSimulation(b,12000);validateBattle(b);
  const wrong=JSON.parse(JSON.stringify(b));wrong.topology.seed++;assert.throws(()=>validateBattle(wrong));
  const bad=JSON.parse(JSON.stringify(b));bad.topology.version=5;assert.throws(()=>validateBattle(bad));
  const old=createBattle(map.id,{id:'old'});assert.equal(battleMap(old),MAPS[map.id]);validateBattle(old);
});

function sessionHarness(){
  const data=new Map<string,string>();let fail=false;
  const options={storage:{async read(k:string){return data.get(k)??null;},async write(k:string,v:string){if(fail)throw new Error('test write failure');data.set(k,v);},async remove(k:string){data.delete(k);}},now:()=>Date.parse('2026-12-02T09:00:00+08:00'),random:()=>.371,notify:()=>{},events:()=>{}};
  return {data,make:()=>new GameSession(options),fail:()=>{fail=true;}};
}
for(const template of ['radial','pass','poisson'] as const)test(`${template}: preset/random preview matches committed topology; pause and reload preserve seed, roads, counts and in-flight travel`,async()=>{
  const h=sessionHarness(),s=h.make();await s.load();s.profile!.firstDragCompleted=true;s.profile!.tutorialFirstWins=['L01','L02','L03'];s.profile!.unlockedCardIds=[...CARD_IDS];
  s.profile!.conquest!.inherited=3;assert.ok(s.selectMap(template));const fixed=s.formalMap;s.selectMap(template,'random');const first=s.formalMap;s.rerollMap();const preview=s.formalMap,spec=s.nextTopology;
  assert.notDeepEqual(first.camps,preview.camps);assert.notDeepEqual(fixed.camps,preview.camps);assert.deepEqual(s.formalMap,preview);
  assert.equal(await s.startFormal(),true);const b=s.match!.battle;assert.deepEqual(b.topology,spec);assert.deepEqual(battleMap(b),preview);
  assert.equal(await s.action({kind:'dispatch',sourceId:b.camps[0]!.id,targetId:neighbors(b,b.camps[0]!.id)[0]!}),true);
  s.tick(200);await s.pause();const frozen=JSON.parse(JSON.stringify(s.match));const restored=h.make();await restored.load();assert.equal(restored.error,'');assert.deepEqual(restored.match,frozen);await restored.resume();assert.deepEqual(battleMap(restored.match!.battle),preview);
});
test('new topology save failure keeps existing profile and does not claim battle entry',async()=>{
  const h=sessionHarness(),s=h.make();await s.load();s.profile!.firstDragCompleted=true;s.profile!.tutorialFirstWins=['L01'];
  // Use the production lesson-to-card mapping rather than fabricating an unlock list.
  const {CARDS}=await import('../src/core/progress.ts');s.profile!.unlockedCardIds=CARD_IDS.filter(id=>CARDS[id].lesson==='L01');
  h.fail();assert.equal(await s.startFormal(),false);assert.equal(s.profile!.activeMatch,null);assert.equal(s.page,'recovery');
});
