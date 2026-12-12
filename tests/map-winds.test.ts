import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {validateBattle} from '../src/app/validation.ts';
import {createBattle} from '../src/core/battle.ts';
import {encodeCampaign,parseCampaign,campaignFromBattle} from '../src/core/campaign.ts';
import {cityAbilityLayout} from '../src/core/city-abilities.ts';
import {generateTopology,mapTheme,randomTopology,riverCrossings,sampleBezier,TEMPLATE_MAPS,validTopology} from '../src/core/topology.ts';
import type {TopologySpec} from '../src/core/types.ts';

const templates=['radial','pass','poisson'] as const;
function opening(topology:TopologySpec){
  return createBattle(TEMPLATE_MAPS[topology.template],{topology,id:'opening',ruleRevision:'1.8',tuningVersion:1,
    pace:{version:1,durationMs:180000},ai:{version:2,difficulty:'normal'}});
}

test('v4 fixed and random openings keep the pre-theme maps and abilities, even with MD4 metadata',()=>{
  const data=templates.flatMap(template=>[0,101,202,303,726292865,0xffffffff].map(seed=>{
    const spec={version:4 as const,template,seed},m=generateTopology(spec);
    assert.deepEqual(generateTopology({...spec,themeId:2,specialNeutralCityId:5}),m);
    return [m,[...cityAbilityLayout(m,seed,4)]];
  }));
  assert.equal(createHash('sha256').update(JSON.stringify(data)).digest('hex'),'601c21cbf0caccc29196a62a62deacea73f77d62fb64e21344a683dd091e963b');
});

test('v5 rejects malformed seeds and mismatched MD4 theme or town, including after caching',()=>{
  for(const seed of [-1,1.5,NaN,2**32])assert.throws(()=>randomTopology('pass',seed),RangeError);
  const spec=randomTopology('pass',12),b=opening(spec);
  assert.ok(spec.specialNeutralCityId);
  const campaign=campaignFromBattle(b)!;
  for(const topology of [{...spec,themeId:1},{...spec,specialNeutralCityId:1},{...spec,affixIds:[1]},
    {version:5 as const,template:spec.template,seed:spec.seed,themeId:spec.themeId}]){
    assert.equal(validTopology(topology),false);
    assert.throws(()=>generateTopology(topology),RangeError);
    assert.throws(()=>encodeCampaign({...campaign,topology}),RangeError);
    assert.throws(()=>validateBattle({...b,topology}));
  }
  validateBattle(b);
});

// A replay must also match the released seed mapping after future refactors.
const v5Openings={
  radial:'63a307297e2f7c52e75befbdc03e005ccfec0b395e22f1ae606169f5557b9627',
  pass:'c816a8daa2687d652b6c6c869192db4403e14fe79e86a5e23a91edc6ec0d8702',
  poisson:'e8027d6f0e554a0e7027627b548635ecca1a5b7d728f35b0ea94716e68c3195b',
};
for(const template of templates){
  test(template+' reproduces each campaign ten times, including after cache eviction',()=>{
    const openings=[];
    for(const seed of [0,1,3,6,12,13,726292865,0xffffffff]){
      const spec=randomTopology(template,seed),expected=opening(spec),code=encodeCampaign(campaignFromBattle(expected)!);
      let map=generateTopology(spec);
      openings.push([spec,map.camps,map.roads,map.river,[...cityAbilityLayout(map,seed,5)].sort()]);
      for(let i=0;i<10;i++){
        // Force actual regeneration. Object identity alone would mask a broken PRNG.
        for(let j=0;j<25;j++)randomTopology(template,10000+25*i+j);
        const received=parseCampaign(code)!,next=generateTopology(received.topology);
        assert.notEqual(next,map);
        assert.deepEqual(next,map);
        assert.deepEqual(randomTopology(template,seed),spec);
        const replay=opening(received.topology);
        validateBattle(replay);
        assert.deepEqual(replay,expected);
        assert.equal(encodeCampaign(campaignFromBattle(replay)!),code);
        map=next;
      }
    }
    assert.equal(createHash('sha256').update(JSON.stringify(openings)).digest('hex'),v5Openings[template]);
  });

  test(template+' 1000 seeds keep reachable roads, fair starts and measurable theme weights',()=>{
    const stats=Array.from({length:4},()=>({maps:0,total:0,fort:0,tower:0,stone:0,relay:0,drum:0,barracks:0,grain:0}));
    let towns=0,scouts=0;
    for(let i=0;i<1000;i++){
      const seed=Math.imul(i,2654435761)>>>0,spec=randomTopology(template,seed);
      const m=generateTopology(spec),abilities=cityAbilityLayout(m,seed,5),river=sampleBezier(m.river!);
      const n=stats[spec.themeId!-1]!;
      assert.equal(mapTheme(seed).id,spec.themeId);
      n.maps++;
      const byId=new Map(m.camps.map(c=>[c.id,c])),adj=new Map(m.camps.map(c=>[c.id,new Set<string>()]));
      let bridges=0;
      for(const [a,b] of m.roads){
        const from=byId.get(a)!,to=byId.get(b)!;
        assert.ok(from&&to&&from!==to&&!adj.get(a)!.has(b));
        adj.get(a)!.add(b);adj.get(b)!.add(a);
        if(!riverCrossings(from,to,river).length)continue;
        bridges++;
        if(template==='pass'){
          assert.deepEqual([from.tier,from.garrison,from.type,abilities.get(a)],[1,8,to.type,abilities.get(b)]);
          assert.equal(to.tier,1);assert.equal(to.garrison,8);
          assert.ok(['grain','wood','drum'].includes(abilities.get(a)!));
        }
      }
      assert.ok(bridges>=1&&bridges<=(template==='pass'?1:2));
      const visited=new Set([m.camps[0]!.id]);
      for(const id of visited)for(const next of adj.get(id)!)visited.add(next);
      assert.equal(visited.size,m.camps.length);
      const born=m.camps.filter(c=>c.owner),first=m.camps.slice(4,8);
      assert.deepEqual(born.map(c=>c.owner),['P','E1','E2','E3']);
      const lengths=born.map((c,index)=>{
        assert.deepEqual([c.tier,c.garrison,c.type,abilities.get(c.id)],[1,20,'barracks','grain']);
        const near=first[index]!;
        assert.ok(!near.owner&&adj.get(c.id)!.has(near.id)&&!riverCrossings(c,near,river).length);
        assert.deepEqual([near.tier,near.garrison,near.type,abilities.get(near.id)],[1,8,first[0]!.type,abilities.get(first[0]!.id)]);
        assert.ok(['grain','wood','drum'].includes(abilities.get(near.id)!));
        return Math.hypot(c.x-near.x,c.y-near.y);
      });
      assert.ok(Math.max(...lengths)<=175&&Math.max(...lengths)-Math.min(...lengths)<=35&&Math.max(...lengths)/Math.min(...lengths)<=1.35);
      if(template==='radial'){
        const hub=byId.get('A01-N5')!;
        assert.deepEqual([hub.type,hub.tier,hub.garrison,abilities.get(hub.id)],['fort',3,25,'tower']);
      }
      assert.ok(m.camps.slice(template==='radial'?9:8).some(c=>['stone','fire','tower'].includes(abilities.get(c.id)!)));
      const special=m.camps.filter(c=>!c.owner&&c.tier===2);
      assert.equal(special.length,spec.specialNeutralCityId?1:0);
      for(const c of special){
        assert.equal(c.id,m.id+'-N'+spec.specialNeutralCityId);
        assert.ok(c.garrison>=18&&c.garrison<=24&&adj.get(c.id)!.size>=2&&Math.hypot(c.x-180,c.y-272)<=150);
        towns++;
      }
      for(const c of m.camps.filter(c=>!c.owner)){
        if(c.garrison===4){
          scouts++;
          assert.equal(c.type,'relay');assert.equal(c.tier,1);
          assert.ok(Math.hypot(c.x-180,c.y-272)>=120);
          assert.notEqual(born.filter(b=>adj.get(b.id)!.has(c.id)).length,1);
        }
        n.total++;
        const a=abilities.get(c.id)!;
        if(c.type!=='archery')n[c.type]++;
        if(a!=='wood'&&a!=='fire')n[a]++;
      }
    }
    assert.ok(towns>300&&towns<500&&scouts>40&&scouts<250);
    for(const group of stats)assert.ok(group.maps>=200&&group.maps<=300);
    const [regular,defense,raid,production]=stats;
    for(const key of ['fort','stone','tower'] as const)assert.ok(defense![key]/defense!.total>regular![key]/regular!.total*1.15,key);
    for(const key of ['relay','drum'] as const)assert.ok(raid![key]/raid!.total>regular![key]/regular!.total*1.8,key);
    for(const key of ['barracks','grain'] as const)assert.ok(production![key]/production!.total>regular![key]/regular!.total*1.8,key);
  });
}
