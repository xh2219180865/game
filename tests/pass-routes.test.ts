import assert from 'node:assert/strict';
import test from 'node:test';
import {validateBattle} from '../src/app/validation.ts';
import {advanceSimulation,chooseAiAction} from '../src/core/ai.ts';
import {advanceBattle,applyBattleAction,createBattle,factionOf} from '../src/core/battle.ts';
import {campaignFromBattle,encodeCampaign,parseCampaign} from '../src/core/campaign.ts';
import {weaponInterval} from '../src/core/city-abilities.ts';
import {BASE_ACTIVE_IDS} from '../src/core/config.ts';
import {distance} from '../src/core/geometry.ts';
import {battleMap,neighbors} from '../src/core/maps.ts';
import {generateTopology,riverCrossings,riverDistance,roadId,roadKind,sampleBezier,segmentDistance,validTopology} from '../src/core/topology.ts';
import type {Battle,BattleAction,BattleEvent} from '../src/core/types.ts';
import {planBattlefieldLandforms} from '../src/render/battlefield-landforms.ts';
import {dispatchPreview} from '../src/render/battle-presentation.ts';

const topology={version:7,template:'pass',seed:202} as const;
const id=(name:string)=>'A02-'+name;
const site=(b:Battle,name:string)=>b.camps.find(c=>c.id===id(name))!;
const bridge=roadId(id('N2'),id('N5'));
function setup(difficulty:'beginner'|'normal'='normal'){
  return createBattle('A02',{id:'pass',topology,pace:{version:1,durationMs:180000},ai:{version:2,difficulty},strategyLoadout:BASE_ACTIVE_IDS});
}

test('only fixed pass accepts v7 and its code reproduces the three crossings',()=>{
  const b=setup(),campaign=campaignFromBattle(b)!;
  assert.deepEqual(parseCampaign(encodeCampaign(campaign)),campaign);
  for(const bad of [{...topology,seed:203},{...topology,template:'radial' as const},{...topology,affixIds:[1]}]){
    assert.equal(validTopology(bad),false);
    assert.throws(()=>generateTopology(bad));assert.throws(()=>encodeCampaign({...campaign,topology:bad}));
  }
  const before=structuredClone(b);
  assert.equal(applyBattleAction(b,{kind:'dispatch',sourceId:id('P1'),targetId:id('N5'),faction:'P',sequence:1}).ok,false);
  assert.deepEqual(b,before);
  const map=battleMap(b),water=sampleBezier(map.river!);
  const routes=map.roads.map(([a,z])=>({from:b.camps.find(c=>c.id===a)!,to:b.camps.find(c=>c.id===z)!}));
  for(const [i,c] of map.camps.entries()){
    assert.ok(riverDistance(c,water)>=60);
    for(const other of map.camps.slice(i+1))assert.ok(Math.abs(c.x-other.x)>=120||Math.abs(c.y-other.y)>=128);
    for(const {from,to} of routes)if(c.id!==from.id&&c.id!==to.id)assert.ok(segmentDistance(c,from,to)>=76);
  }
  const crossings=routes.flatMap(({from,to},i)=>riverCrossings(from,to,water).map(p=>({p,i})));
  const ford=map.roads.findIndex(([a,z])=>roadKind(topology,a,z)==='ford');
  const plan=planBattlefieldLandforms(360,540,b.camps,routes,map.id,{river:map.river!,scale:1,ford});
  const key=(index:number)=>roadId(...map.roads[index]!);
  assert.equal(crossings.length,3);
  assert.deepEqual(plan.bridges.map(d=>key(d.routeIndex)),[roadId(id('N6'),id('N7')),bridge]);
  assert.equal(key(plan.ford!.routeIndex),roadId(id('N3'),id('N8')));
  for(const d of [...plan.bridges,plan.ford!]){
    const {from,to}=routes[d.routeIndex]!;
    assert.ok(distance(d,crossings.find(c=>c.i===d.routeIndex)!.p)<.1);
    assert.ok(Math.min(distance(d,from),distance(d,to))>=62);
    assert.ok(segmentDistance(d,from,to)<1e-6);
  }
});

test('each spawn can take either exit and reach the entire map even with any two crossings closed',()=>{
  const map=setup(),homes=map.camps.filter(c=>c.owner);
  assert.equal(homes.length,4);
  for(const home of homes){
    const exits=neighbors(map,home.id);
    assert.equal(exits.length,2);
    for(const targetId of exits){
      const b=setup();
      assert.ok(applyBattleAction(b,{kind:'dispatch',sourceId:home.id,targetId,faction:home.owner!,sequence:1}).ok);
      advanceBattle(b,b.armies[0]!.arrivalAtMs);
      const target=b.camps.find(c=>c.id===targetId)!;
      assert.equal(target.owner,home.owner);assert.equal(target.garrison,2);
    }
    for(const only of [bridge,roadId(id('N6'),id('N7')),roadId(id('N3'),id('N8'))]){
      const seen=new Set([home.id]);
      for(const a of seen)for(const z of neighbors(map,a)){
        const bank=(key:string)=>map.camps.find(c=>c.id===key)!.y<272;
        if(bank(a)===bank(z)||roadId(a,z)===only)seen.add(z);
      }
      assert.equal(seen.size,map.camps.length);
    }
  }
});

// Same departure strength on each bank. Only the middle crossing is ambushed.
for(const [a,z,normal,rush] of [
  ['N2','N5',4600,2875],['N6','N7',5200,3250],['N8','N3',6934,4334],['N4','N2',3630,2269],
] as const)test(a+' to '+z+': both directions, ambush, preview, save and arrival boundary',()=>{
  for(const [from,to] of [[a,z],[z,a]] as const)for(const march of [false,true])for(const trap of [false,true]){
    const b=setup(),source=site(b,from),target=site(b,to);
    source.owner='P';source.garrison=32;
    if(source.ability==='tower')source.nextShotAtMs=weaponInterval('tower',source.tier);
    // Regular AI uses the base six. Equip ambush only in this controlled encounter.
    if(trap){
      factionOf(b,'E1')!.orders!.equipped![0]='ambush';
      assert.ok(applyBattleAction(b,{kind:'card',cardId:'ambush',targetId:bridge,faction:'E1',sequence:1}).ok);
    }
    const preview=dispatchPreview(b,source,target,march);
    const ambushed=trap&&a==='N2';
    assert.ok(preview.valid);assert.equal(preview.ambushed,false);
    const eta=ambushed?(march?4052:6482):from==='N2'&&to==='N4'?(march?3063:4900):march?rush:normal;
    assert.equal(preview.travelMs,ambushed?dispatchPreview({...b,ambushes:[]},source,target,march).travelMs:eta);
    assert.ok(applyBattleAction(b,{kind:'dispatch',sourceId:source.id,targetId:target.id,march,faction:'P',sequence:1}).ok);
    assert.equal(b.armies[0]!.arrivalAtMs,eta);
    const split=JSON.parse(JSON.stringify(b));validateBattle(split);
    if(a==='N8'){
      const bad=structuredClone(split);bad.armies[0].speed=20;bad.armies[0].arrivalAtMs=5200;
      assert.throws(()=>validateBattle(bad),/速度/);
    }
    const early=advanceBattle(split,eta-1);
    assert.equal(split.armies.length,1);
    const events=advanceBattle(b,eta);
    assert.deepEqual([...early,...advanceBattle(split,eta)],events);
    assert.deepEqual(split,b);assert.equal(b.armies.length,0);
    assert.equal(events.some(e=>e.type==='army-loss'&&e.reason==='ambush'),ambushed);
    if(a==='N6'||a==='N8')assert.equal(target.owner,'P');
  }
});

for(const difficulty of ['beginner','normal'] as const)for(const center of [true,false]){
  test(difficulty+' pass: '+(center?'secure the flank then storm the towers':'cross upstream and flank the towers'),()=>{
    const b=setup(difficulty),events:BattleEvent[]=[];
    function play(action:BattleAction){
      const result=applyBattleAction(b,action);assert.ok(result.ok,JSON.stringify(action));
      events.push(...result.events);
    }
    function at(seconds:number){
      events.push(...advanceSimulation(b,Math.round(seconds*1000)));
      return {faction:'P' as const,sequence:factionOf(b,'P')!.lastActionSequence+1};
    }
    function send(s:number,from:string,to:string,march=false){
      play({...at(s),kind:'dispatch',sourceId:id(from),targetId:id(to),march});
    }
    const first=center?'N4':'N6',second=center?'N2':'N7';
    send(0,'P1',first);
    play({...at(1),kind:'card',cardId:'mobilize',targetId:id('P1')});
    send(4,'P1','N6');
    play({...at(6),kind:'card',cardId:'supply',targetId:id(first)});
    play({...at(8),kind:'card',cardId:'feint',targetId:id(center?'E3':'E2')});
    send(10,'P1',first);
    play({...at(12),kind:'card',cardId:'rampart',targetId:id(first)});
    send(16,first,second,true);send(18,'P1',first);
    if(center)send(19,'N6','N2');
    send(20,first,second);send(24,first,second);send(26,'P1','N4');
    if(center){
      play({...at(27),kind:'card',cardId:'supply',targetId:id('N2')});
      play({...at(28),kind:'card',cardId:'mobilize',targetId:id('N2')});
      for(const s of [30,32,34])send(s,'N2','N5');
    }
    for(let s=center?36:28;s<180&&b.status==='running';s+=0.75){
      at(s);if(b.result)break;
      const action=chooseAiAction(b,'P');if(action)play(action);
    }
    if(b.status==='running')at(180);
    const captures=events.filter(e=>e.type==='capture'&&e.faction==='P');
    assert.equal(captures[0]!.targetId,id(first));
    assert.ok(captures.some(e=>e.targetId===id(center?'N5':'N7')));
    assert.ok(events.some(e=>e.type==='tower-shot'&&e.faction==='P'));
    assert.ok(b.result);
    const result=parseCampaign(encodeCampaign(campaignFromBattle(b)!))!;
    assert.deepEqual(result.topology,topology);assert.ok(result.score);
  });
}
