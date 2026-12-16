import test from 'node:test';
import assert from 'node:assert/strict';
import {CHIBI_SEED,chibiLayout,linkedShips,validChibiLinks} from '../src/core/chibi.ts';
import {encodeCampaign,parseCampaign} from '../src/core/campaign.ts';
import {MAIN_ROUTE} from '../src/core/conquest.ts';
import {MAPS} from '../src/core/maps.ts';
import {generateTopology,randomTopology,riverDistance,sampleBezier,segmentDistance,SITE_BOUNDS,SITE_GAP,validTopology} from '../src/core/topology.ts';

const map=chibiLayout(CHIBI_SEED);
const camp=(id:string)=>map.camps.find(c=>c.id===id)!;
const neighbors=(id:string)=>map.roads.flatMap(([a,b])=>a===id?[b]:b===id?[a]:[]);

test('Chibi preview is reproducible and mutations cannot leak across reloads',()=>{
  const copy=chibiLayout(505);
  assert.deepEqual(copy,map);
  assert.ok(validChibiLinks(JSON.parse(JSON.stringify(copy.links))));
  copy.camps[0]!.x=0;copy.roads.pop();copy.links[0]![0]='bad';copy.river.reverse();
  assert.deepEqual(chibiLayout(505),map);
  for(const seed of [504,506,NaN,Infinity,-1,505.5,'505',null,undefined])assert.throws(()=>chibiLayout(seed),RangeError);
});

test('only the fixed fifth stage can reproduce the preview and its map code',()=>{
  assert.equal(MAIN_ROUTE[4],'chibi');
  const spec={template:'chibi',version:10,seed:CHIBI_SEED} as const;
  assert.equal(validTopology(spec),true);
  assert.deepEqual(generateTopology(spec),MAPS.A05);
  for(const key of ['camps','roads','river'] as const)assert.deepEqual(MAPS.A05[key],map[key]);
  assert.throws(()=>randomTopology('chibi',CHIBI_SEED),RangeError);
  const campaign={topology:spec,tuningVersion:1,engagementVersion:1,durationMs:180000,
    difficulty:'normal',aiVersion:2,passives:{farming:0,logistics:0,fortification:0}} as const;
  assert.deepEqual(parseCampaign(encodeCampaign(campaign)),campaign);
  for(const bad of [{seed:504},{version:9},{version:5},{template:'guandu'},{themeId:1},{links:map.links}]){
    const topology={...spec,...bad};
    assert.equal(validTopology(topology),false);
    assert.throws(()=>generateTopology(topology),RangeError);
    assert.throws(()=>encodeCampaign({...campaign,topology}),/Invalid campaign/);
  }
});

test('only immediate ship neighbors link, with deterministic north to south order',()=>{
  const ids=['A05-N5','A05-N6','A05-N7','A05-N8'];
  for(const [i,id] of ids.entries()){
    assert.deepEqual(linkedShips(id),ids.filter((_,j)=>Math.abs(i-j)===1));
    for(const to of linkedShips(id))assert.ok(neighbors(id).includes(to));
  }
  for(const id of [...map.camps.map(c=>c.id),'missing','A04-N5'])if(!ids.includes(id))assert.deepEqual(linkedShips(id),[]);
});

test('link validation accepts undirected permutations and rejects tampered connections',()=>{
  const [a,b,c]=map.links;
  assert.ok(validChibiLinks(map.links.map(pair=>[...pair].reverse()).reverse()));
  for(const value of [null,{},[],[a,b],[a,b,c,a],new Array(3),[a,b,null],[a,b,'N5'],[a,b,[...c,1]],
    [a,b,a],[a,b,[...a].reverse()],[a,b,['A05-N7','A05-N7']],[a,b,['A05-N7','bad']],
    [a,b,['A05-N5','A05-N8']],[a,b,['A05-P1','A05-N8']],[a,b,['A05-P1','A05-N1']]]){
    assert.equal(validChibiLinks(value),false,JSON.stringify(value));
  }
});

test('river contains only ships, all roads have clearance, endpoints and unique pairs',()=>{
  const river=sampleBezier(map.river);
  assert.equal(new Set(map.camps.map(c=>c.id)).size,12);
  for(const p of map.camps){
    assert.ok(p.x>=SITE_BOUNDS.left&&p.x<=SITE_BOUNDS.right&&p.y>=SITE_BOUNDS.top&&p.y<=SITE_BOUNDS.bottom);
    assert.ok(linkedShips(p.id).length?riverDistance(p,river)<10:riverDistance(p,river)>110);
    for(const q of map.camps)if(q!==p)assert.ok(Math.abs(p.x-q.x)>=SITE_GAP.x||Math.abs(p.y-q.y)>=SITE_GAP.y);
  }
  assert.equal(new Set(map.roads.map(pair=>[...pair].sort().join(':'))).size,17);
  assert.equal(map.roads.length,17);
  for(const [a,b] of map.roads){
    const p=camp(a),q=camp(b);
    assert.ok(p&&q&&p!==q);
    assert.ok(Math.hypot(p.x-q.x,p.y-q.y)<=130);
    for(const r of map.camps)if(r!==p&&r!==q)assert.ok(segmentDistance(r,p,q)>=120);
  }
});

test('all four starts can contest a ship or bypass all ships via two distinct cavalry posts',()=>{
  const starts=map.camps.filter(c=>c.owner),posts=new Set<string>();
  assert.equal(starts.length,4);
  for(const home of starts){
    const exits=neighbors(home.id).map(camp);
    assert.equal(exits.length,2);
    assert.ok(exits.every(c=>!c.owner&&c.garrison<Math.floor(home.garrison/2)));
    const first=exits.find(c=>!linkedShips(c.id).length)!;
    posts.add(first.id);
    assert.equal(first.type,'relay');
    assert.ok(exits.some(c=>linkedShips(c.id).length===1));
    const second=neighbors(first.id).map(camp).find(c=>c.type==='relay')!;
    const destination=starts.find(c=>c!==home&&c.x===home.x)!;
    assert.ok(!linkedShips(second.id).length&&neighbors(second.id).includes(destination.id));
  }
  assert.equal(posts.size,4);
});
