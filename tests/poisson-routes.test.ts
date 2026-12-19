import assert from 'node:assert/strict';
import test from 'node:test';
import {validateBattle} from '../src/app/validation.ts';
import {advanceSimulation,chooseAiAction} from '../src/core/ai.ts';
import {advanceBattle,applyBattleAction,createBattle,factionOf} from '../src/core/battle.ts';
import {campaignFromBattle,encodeCampaign,parseCampaign} from '../src/core/campaign.ts';
import {BASE_ACTIVE_IDS} from '../src/core/config.ts';
import {travelTime} from '../src/core/geometry.ts';
import {battleMap,neighbors} from '../src/core/maps.ts';
import {generateTopology,riverCrossings,roadId,sampleBezier,segmentDistance,validTopology} from '../src/core/topology.ts';
import type {Battle,BattleAction,BattleEvent} from '../src/core/types.ts';
import {dispatchPreview} from '../src/render/battle-presentation.ts';

const topology={version:8,template:'poisson',seed:303} as const;
const id=(name:string)=>'A03-'+name;
const site=(b:Battle,name:string)=>b.camps.find(c=>c.id===id(name))!;
function setup(difficulty:'beginner'|'normal'='normal'){
  return createBattle('A03',{id:'linked',topology,pace:{version:1,durationMs:180000},ai:{version:2,difficulty},strategyLoadout:BASE_ACTIVE_IDS});
}

test('linked camps are exclusive to fixed seed 303 and leave the previous layout intact',()=>{
  const b=setup(),campaign=campaignFromBattle(b)!;
  assert.deepEqual(parseCampaign(encodeCampaign(campaign)),campaign);
  for(const bad of [{...topology,seed:304},{...topology,template:'pass' as const,seed:202},{...topology,themeId:1},{...topology,affixIds:[2]}]){
    assert.equal(validTopology(bad),false);
    assert.throws(()=>generateTopology(bad));
    assert.throws(()=>encodeCampaign({...campaign,topology:bad}));
  }
  const old=createBattle('A03',{id:'old',topology:{...topology,version:4}});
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
    for(const f of b.factions)f.nextAiAtMs=b.deadlineMs!+1; // isolate relay physics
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
for(const difficulty of ['beginner','normal'] as const)for(const cavalry of [false,true]){
  test(difficulty+' linked camps: '+(cavalry?'rush the eastern base':'use the tower to take the catapult'),()=>{
    const b=setup(difficulty),events:BattleEvent[]=[];
    const first=cavalry?'N2':'N1',other=cavalry?'N1':'N2',goal=cavalry?'E3':'N3';
    function at(seconds:number){
      events.push(...advanceSimulation(b,seconds*1000));
      return {faction:'P' as const,sequence:factionOf(b,'P')!.lastActionSequence+1};
    }
    function play(action:BattleAction){
      const result=applyBattleAction(b,action);
      assert.ok(result.ok,JSON.stringify(action));events.push(...result.events);
    }
    function send(seconds:number,from:string,to:string,march=false){
      play({...at(seconds),kind:'dispatch',sourceId:id(from),targetId:id(to),march});
    }
    send(0,'P1',first);
    play({...at(1),kind:'card',cardId:'mobilize',targetId:id('P1')});
    send(4,'P1',other);
    play({...at(6),kind:'card',cardId:'supply',targetId:id(first)});
    play({...at(8),kind:'card',cardId:'feint',targetId:id('E3')});
    send(10,'P1',first);
    play({...at(12),kind:'card',cardId:'rampart',targetId:id(first)});
    send(16,first,goal,true);send(18,'P1',first);
    send(20,first,goal);send(24,first,goal);send(26,'P1',other);
    for(let s=28;s<=180&&b.status==='running';s+=2){
      at(s);if(b.result)break;
      const action=chooseAiAction(b,'P');if(action)play(action);
    }
    const captures=events.filter(e=>e.type==='capture'&&e.faction==='P');
    assert.deepEqual(captures.slice(0,2).map(e=>e.targetId),[id(first),id(other)]);
    assert.equal(captures.find(e=>e.targetId===id(goal))?.atMs,
      cavalry?(difficulty==='normal'?37265:18041):18941);
    assert.ok(events.some(e=>e.faction==='P'&&e.type==='dispatch'&&e.atMs===16000&&
      e.sourceId===id(first)&&e.targetId===id(goal)&&e.ability===(cavalry?'drum':undefined)));
    if(!cavalry){
      // The earlier normal opening leaves the catapult undefended by the first volley.
      const early=events.some(e=>e.faction==='P'&&e.type==='volley'&&e.targetId===id(goal)&&e.atMs<19000);
      assert.equal(early,difficulty==='beginner');
      if(difficulty==='normal')assert.ok(events.some(e=>e.faction==='P'&&e.type==='volley'&&e.targetId===id('N5')&&e.atMs===33297));
    }
    assert.equal(b.result?.independentWinner,'P');
    const result=parseCampaign(encodeCampaign(campaignFromBattle(b)!))!;
    assert.deepEqual(result.topology,topology);assert.equal(result.score?.rank,1);
  });
}
