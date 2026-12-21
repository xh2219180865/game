import test from 'node:test';
import assert from 'node:assert/strict';
import {checksum,decodeEnvelope} from '../src/app/storage.ts';
import {validateProfile} from '../src/app/validation.ts';
import {createBattle} from '../src/core/battle.ts';
import {fieldForProfile,matchedField,matchPool} from '../src/core/conquest.ts';
import {freshProfile,recentForm} from '../src/core/progress.ts';
import {battlefield,generateTopology,sameTopology,sideCount} from '../src/core/topology.ts';
import {terrainPalette} from '../src/render/terrain.ts';

test('recent form is bounded, includes 40% and 70% in standard, and prioritizes the latest streak',()=>{
  assert.deepEqual(recentForm([]),{games:0,wins:0,winRate:null,winStreak:0,lossStreak:0});
  assert.deepEqual(recentForm([false,...Array(11).fill(true)]),{games:10,wins:10,winRate:1,winStreak:10,lossStreak:0});
  assert.deepEqual(recentForm([true,true,false,false]),{games:4,wins:2,winRate:.5,winStreak:0,lossStreak:2});
  const pool=(log:string)=>matchPool({recentResults:[...log].map(v=>v==='W'),wonBefore:true});
  assert.equal(pool('LLLWLLWLLW'),'relaxed');
  assert.equal(pool('LLWLWLLWLW'),'standard');
  assert.equal(pool('WWWLWWLWWL'),'standard');
  assert.equal(pool('WWWWLWWWWL'),'challenge');
  assert.equal(pool('WWWWWWWWLL'),'relaxed');
  assert.equal(pool('LLLLLLLWWW'),'challenge');
  assert.equal(pool('WLWLL'),'relaxed');
  assert.equal(pool('LLLWWW'),'challenge');
  assert.equal(pool('W'),'relaxed');
  assert.equal(pool('WW'),'standard');
  assert.equal(pool('WWW'),'challenge');
  assert.equal(pool('L'),'relaxed');
});

test('only missing history is initialized on previous v4 saves, preserving the active battle and its clock',()=>{
  const p=freshProfile(1,'v4');
  for(const recentResults of [null,'LW',[1],[true],Array(11).fill(false),new Array(3)])
    assert.throws(()=>validateProfile({...p,recentResults}),/近期战绩/);
  assert.deepEqual(fieldForProfile(0,p),battlefield(2,0,'relaxed'));
  p.nextMatchSequence=2;p.wonBefore=true;p.careerWins=3;p.lastField=battlefield(3,17);
  p.activeMatch={firstBattle:false,cardKinds:{},chargeOnUse:true,
    battle:createBattle('A03',{id:'v4-1',topology:p.lastField,aiStage:3,strategyLoadout:[]})};
  const {recentResults,...old}=p;
  const body={schemaVersion:4,rulesetId:'tc-v1',contentVersion:'0.1.0',revision:1,writtenAt:1,data:old};
  const read=()=>decodeEnvelope(JSON.stringify({...body,checksum:checksum(JSON.stringify(body))})).data;
  assert.deepEqual(read(),p);
  assert.equal(matchPool(read()),'standard');
  old.activeMatch!.battle.aiStage=2;assert.throws(read,/快照/);
});

test('weighted draws cover the supported layouts and all terrains without forcing a rotation',()=>{
  const groups=[
    ['relaxed',[.70,.30,0],['2:7','2:8','3:9']],
    ['standard',[.30,.40,.30],['2:7','2:8','2:9','3:9','3:10','4:9','4:10','4:12']],
    ['challenge',[.10,.45,.45],['2:7','2:8','2:9','3:9','3:10','4:9','4:10','4:12']],
  ] as const;
  for(const [pool,weights,allowed] of groups){
    const counts=[0,0,0],layouts=new Set<string>(),backgrounds=new Set<string>();
    let previous=0,repeats=0;
    for(let seed=0;seed<1024;seed++){
      const topology=matchedField(seed,pool),sides=sideCount(topology),map=generateTopology(topology);
      if(previous===sides)repeats++;
      previous=sides;counts[sides-2]!++;
      layouts.add(sides+':'+map.camps.length);
      backgrounds.add(sides+':'+terrainPalette({topology,mapId:map.id}));
    }
    assert.ok(repeats>0);
    assert.deepEqual(layouts,new Set(allowed));
    assert.equal(backgrounds.size,weights.filter(Boolean).length*6);
    for(const [i,weight] of weights.entries())assert.ok(Math.abs(counts[i]!/1024-weight)<.05);
  }
});

test('relief changes neutral garrisons only on the same layout, including after a cache swap',()=>{
  const seed=5,normal=battlefield(3,seed,'standard'),easy=battlefield(3,seed,'relaxed');
  assert.equal(sameTopology(normal,easy),false);
  const original=structuredClone(generateTopology(normal));
  assert.equal(original.camps.length,9);
  const reduced=generateTopology(easy);
  assert.deepEqual(reduced.roads,original.roads);
  assert.deepEqual(reduced.camps,original.camps.map(c=>c.owner?c:{...c,garrison:c.garrison-2}));
  assert.equal(generateTopology(battlefield(3,seed,'challenge')).camps.length,10);
  assert.deepEqual(generateTopology(JSON.parse(JSON.stringify(normal))),original);
});
