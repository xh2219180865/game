import test from 'node:test';
import assert from 'node:assert/strict';
import {validateBattle} from '../src/app/validation.ts';
import {advanceSimulation,chooseAiAction} from '../src/core/ai.ts';
import {advanceBattle,applyBattleAction,createBattle,factionOf} from '../src/core/battle.ts';
import {campaignFromBattle,encodeCampaign,parseCampaign} from '../src/core/campaign.ts';
import {BASE_ACTIVE_IDS,campCapacity,FEINT,MOBILIZE,mobilizeCapacity,productionRate,SUPPLY_CAP} from '../src/core/config.ts';
import {fraction,ZERO} from '../src/core/fraction.ts';
import {neighbors} from '../src/core/maps.ts';
import {generateTopology,GUANDU,randomTopology,validTopology} from '../src/core/topology.ts';
import type {Battle,BattleAction,BattleEvent} from '../src/core/types.ts';
import {cityEffect} from '../src/render/city-identity.ts';

const id=(name:string)=>'A04-'+name;
const site=(b:Battle,name:string)=>b.camps.find(c=>c.id===id(name))!;
function setup(difficulty:'normal'|'beginner'='normal'){
  return createBattle('A04',{id:'guandu',pace:{version:1,durationMs:180000},ai:{version:2,difficulty},strategyLoadout:BASE_ACTIVE_IDS});
}
function rate(b:Battle,name:string,ms=b.gameMs){
  const c=site(b,name);
  return productionRate(b,c,factionOf(b,c.owner),ms);
}

test('Guandu has a single fixed layout and rejects missing, mismatched and random specifications',()=>{
  const b=setup(),code=campaignFromBattle(b)!;
  assert.deepEqual(b.topology,{version:9,template:'guandu',seed:404});
  validateBattle(b);
  assert.deepEqual(parseCampaign(encodeCampaign(code)),code);
  for(const bad of [{...GUANDU,seed:405},{...GUANDU,template:'pass',seed:202},{...GUANDU,themeId:1},{...GUANDU,version:4},{...GUANDU,version:5}]){
    assert.equal(validTopology(bad),false);
    assert.throws(()=>generateTopology(bad));
    assert.throws(()=>encodeCampaign({...code,topology:bad}));
    assert.throws(()=>validateBattle({...b,topology:bad}));
  }
  assert.throws(()=>randomTopology('guandu',44));
  assert.throws(()=>validateBattle({...b,topology:undefined}));
  site(b,'N2').ability='drum';assert.throws(()=>validateBattle(b));
});

test('all four homes have the same two openers and a second approach via the center',()=>{
  const initial=setup();
  for(const home of initial.camps.filter(c=>c.owner)){
    const exits=neighbors(initial,home.id);
    assert.deepEqual(exits.map(key=>initial.camps.find(c=>c.id===key)!.ability).sort(),['drum','grain']);
    for(const targetId of exits){
      const b=setup();
      assert.ok(neighbors(b,targetId).includes(id('N5')));
      assert.ok(applyBattleAction(b,{kind:'dispatch',sourceId:home.id,targetId,sequence:1,faction:home.owner!}).ok);
      advanceBattle(b,b.armies[0]!.arrivalAtMs);
      const c=b.camps.find(c=>c.id===targetId)!;
      assert.deepEqual([c.owner,c.garrison],[home.owner,2]);
    }
  }
});

test('only the other allied cities receive depot production, with additive stacking and live names',()=>{
  const b=setup(),west=site(b,'N2'),east=site(b,'N3'),home=site(b,'P1');
  assert.deepEqual(rate(b,'P1'),fraction(117,100));
  assert.deepEqual(rate(b,'N2'),ZERO);
  assert.match(cityEffect(b,west,true),/占领后.*其他己城自然产兵 \+10%/);
  west.owner='P';east.owner='E1';
  assert.deepEqual(rate(b,'N2'),fraction(9,10));
  assert.deepEqual(rate(b,'P1'),fraction(1287,1000));
  assert.deepEqual(rate(b,'E1'),rate(b,'P1'));
  assert.match(cityEffect(b,home),/西仓供粮.*\+10%/);
  east.owner='P';
  assert.deepEqual(rate(b,'P1'),fraction(1404,1000));
  assert.deepEqual(rate(b,'E1'),fraction(117,100));
  assert.deepEqual(rate(b,'N2'),fraction(99,100));
  assert.deepEqual(rate(b,'N3'),rate(b,'N2'));
  assert.deepEqual(rate(b,'P1',135000),fraction(1404*6,5000));
  assert.match(cityEffect(b,home),/东西两仓供粮.*\+20%/);
  assert.match(cityEffect(b,west),/东仓供粮/);
  home.feintUntil=1;assert.deepEqual(rate(b,'P1'),ZERO);
  assert.doesNotMatch(cityEffect(b,home),/供粮/);
});

test('fire cuts supply until the exact end of suppression, including across save and different time slices',()=>{
  const b=setup(),west=site(b,'N2');west.owner='P';west.garrison=20;
  assert.ok(applyBattleAction(b,{kind:'card',cardId:'feint',faction:'E2',targetId:west.id,sequence:1}).ok);
  const end=FEINT.durationMs;
  assert.deepEqual(rate(b,'P1',end-1),fraction(117,100));
  assert.deepEqual(rate(b,'P1',end),fraction(1287,1000));
  const split=structuredClone(b),events=advanceBattle(split,end-1);
  validateBattle(split);
  const restored=JSON.parse(JSON.stringify(split));validateBattle(restored);
  events.push(...advanceBattle(restored,end),...advanceBattle(restored,end+4000));
  assert.deepEqual(advanceBattle(b,end+4000),events);
  assert.deepEqual(b,restored);
  assert.deepEqual(site(b,'P1').credit,fraction(338,1000));
});

test('capturing a burning depot immediately switches supply without backdating credit',()=>{
  const b=setup(),west=site(b,'N2');west.owner='E2';west.garrison=3;
  assert.ok(applyBattleAction(b,{kind:'card',cardId:'feint',faction:'P',targetId:west.id,sequence:1}).ok);
  assert.ok(applyBattleAction(b,{kind:'dispatch',faction:'P',sourceId:id('P1'),targetId:west.id,sequence:2}).ok);
  const split=structuredClone(b),arrival=b.armies[0]!.arrivalAtMs;
  advanceBattle(split,arrival-1);validateBattle(split);
  assert.equal(site(split,'N2').owner,'E2');
  advanceBattle(split,arrival);assert.equal(site(split,'N2').owner,'P');
  assert.equal(site(split,'N2').feintUntil,0);
  assert.deepEqual(rate(split,'P1'),fraction(1287,1000));
  assert.deepEqual(site(split,'P1').credit,fraction(371,1000));
  advanceBattle(split,arrival+1000);advanceBattle(b,arrival+1000);
  assert.deepEqual(b,split);
  assert.deepEqual(site(b,'P1').credit,fraction(658,1000));
});

for(const n of [0,1,2])test(n+' depots never boost supply, recruitment or capacity',()=>{
  const b=setup(),home=site(b,'P1'),cap=campCapacity(home,factionOf(b,'P'));
  for(const name of ['N2','N3'].slice(0,n))site(b,name).owner='P';
  const cast=(cardId:'supply'|'mobilize',sequence:number)=>applyBattleAction(b,{kind:'card',cardId,faction:'P',sequence,targetId:home.id});
  assert.ok(cast('supply',1).ok);assert.equal(home.garrison,20+SUPPLY_CAP);
  home.garrison=cap-1;
  advanceBattle(b,1000);assert.equal(home.garrison,cap);assert.deepEqual(home.credit,ZERO);
  assert.ok(cast('mobilize',2).ok);advanceBattle(b,2000);
  assert.equal(home.garrison,cap+MOBILIZE.perSecond);
  assert.deepEqual(home.bonusBudget,fraction(MOBILIZE.budget-MOBILIZE.perSecond));
  advanceBattle(b,1000+MOBILIZE.durationMs);
  assert.equal(home.garrison,mobilizeCapacity(cap));assert.deepEqual(home.credit,ZERO);
});

// Compare the original rush with one extra barrage against a prepared defender.
for(const difficulty of ['beginner','normal'] as const)for(const line of ['depot','rush','barrage']){
  if(line==='barrage'&&difficulty==='beginner')continue;
  test(difficulty+' Guandu: '+line+' opening and counterplay',()=>{
    const grain=line==='depot';
    const b=setup(difficulty),events:BattleEvent[]=[];
    const first=grain?'N2':'N4',other=grain?'N4':'N2',goal=grain?'N5':'E1';
    function at(t:number){
      events.push(...advanceSimulation(b,t*1000));
      return {faction:'P' as const,sequence:factionOf(b,'P')!.lastActionSequence+1};
    }
    function play(action:BattleAction){
      const result=applyBattleAction(b,action);
      assert.ok(result.ok,JSON.stringify(action));events.push(...result.events);
    }
    function send(t:number,from:string,to:string,march=false){
      play({...at(t),kind:'dispatch',sourceId:id(from),targetId:id(to),march});
    }
    send(0,'P1',first);
    play({...at(1),kind:'card',cardId:'mobilize',targetId:id('P1')});
    send(4,'P1',other);
    play({...at(7),kind:'card',cardId:'supply',targetId:id(first)});
    send(9,'P1',first);
    play({...at(12),kind:'card',cardId:'rampart',targetId:id(first)});
    if(line==='rush'&&difficulty==='normal'){
      const quiet=structuredClone(b);
      assert.ok(advanceSimulation(quiet,15000).some(e=>e.type==='upgrade'&&e.targetId===id(goal)));
    }
    if(!grain)play({...at(14),kind:'card',cardId:'feint',targetId:id(goal)});
    if(line==='rush'&&difficulty==='normal'){
      const previous=structuredClone(b);
      previous.ai!.version=1;
      assert.ok(advanceSimulation(previous,15000).some(e=>e.type==='upgrade'&&e.targetId===id(goal)));
    }
    send(16,first,goal,true);
    if(!grain&&difficulty==='normal'){
      assert.equal(site(b,'E1').tier,1);
      assert.ok(site(b,'E1').feintUntil>b.gameMs);
      if(line==='barrage')play({...at(17),kind:'card',cardId:'barrage',targetId:id(goal)});
    }
    send(18,'P1',first);send(20,first,goal);send(24,first,goal);
    const thirdArrival=b.armies.at(-1)!.arrivalAtMs;
    send(26,'P1',other);
    for(let t=28;t<=180&&b.status==='running';t+=2){
      at(t);if(b.result)break;
      const action=chooseAiAction(b,'P');if(action)play(action);
    }
    const taken=events.filter(e=>e.type==='capture');
    const ours=taken.filter(e=>e.faction==='P');
    if(difficulty==='normal'&&line==='rush'){
      assert.deepEqual(ours.slice(0,4).map(e=>e.targetId),[first,other,'N5','N5'].map(id));
      assert.equal(ours.find(e=>e.targetId===id(goal))?.atMs,66084);
    }else{
      assert.deepEqual(ours.slice(0,3).map(e=>e.targetId),[first,other,goal].map(id));
      if(line==='barrage'){
        assert.equal(thirdArrival,27334);
        assert.equal(ours[2]!.atMs,thirdArrival);
      }
    }
    if(!grain){
      const contested=difficulty==='normal'?'N2':'N3';
      assert.deepEqual(taken.filter(e=>e.targetId===id(contested)).slice(0,3).map(e=>e.faction),
        difficulty==='normal'?['P','E2','P']:['E1','P','E3']);
    }
    assert.equal(b.result?.independentWinner,'P');
    const report=parseCampaign(encodeCampaign(campaignFromBattle(b)!))!;
    assert.deepEqual(report.topology,GUANDU);assert.ok(report.score?.won);
  });
}

test('an unburned depot changes both sides’ production at the capture boundary',()=>{
  const b=setup(),west=site(b,'N2');west.owner='P';west.garrison=1;
  assert.ok(applyBattleAction(b,{kind:'dispatch',faction:'E2',sourceId:id('E2'),targetId:west.id,sequence:1}).ok);
  const split=structuredClone(b),arrival=b.armies[0]!.arrivalAtMs;
  advanceBattle(split,arrival-1);assert.equal(site(split,'N2').owner,'P');
  advanceBattle(split,arrival);assert.equal(site(split,'N2').owner,'E2');
  assert.deepEqual(rate(split,'P1'),fraction(117,100));
  assert.deepEqual(rate(split,'E2'),fraction(1287,1000));
  advanceBattle(split,arrival+1200);advanceBattle(b,arrival+1200);
  assert.deepEqual(b,split);
});

test('a full depot can still supply another city but cannot exceed its own capacity',()=>{
  const b=setup(),depot=site(b,'N2');depot.owner='P';depot.garrison=campCapacity(depot,factionOf(b,'P'));
  const capacity=depot.garrison;
  advanceBattle(b,800);
  assert.equal(depot.garrison,capacity);assert.deepEqual(depot.credit,ZERO);
  assert.equal(site(b,'P1').garrison,21);
});
