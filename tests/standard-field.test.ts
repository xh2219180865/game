import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceSimulation,chooseAiAction} from '../src/core/ai.ts';
import {advanceBattle,applyBattleAction,createBattle,factionOf} from '../src/core/battle.ts';
import {campCapacity,isStrategicCity,movementSpeed,productionRate} from '../src/core/config.ts';
import {nextField,preset} from '../src/core/conquest.ts';
import {distance,travelTime} from '../src/core/geometry.ts';
import {DECISIVE_START_MS} from '../src/core/pace.ts';
import {neighbors} from '../src/core/maps.ts';
import {claimChoice,DRY_LIMIT,freshProfile,rewardIdOf,settleMatch,type Profile} from '../src/core/progress.ts';
import {battlefield,generateTopology,roadKind,sideCount,validTopology,type SideCount} from '../src/core/topology.ts';
import {checksum,decodeEnvelope} from '../src/app/storage.ts';
import {validateBattle,validateProfile} from '../src/app/validation.ts';
import {applyRankOutcome,rankProgress} from '../src/core/ranks.ts';

const sizes=[2,3,4] as const;
function board(n:SideCount,seed:number,id='field'){
  const topology=battlefield(n,seed);
  return createBattle(generateTopology(topology).id,{id,topology});
}
for(const n of sizes)test(`${n} factions have symmetric expansion costs, facilities, and connected roads across 200 seeds`,()=>{
  const counts=new Set<number>(),first=board(n,0);
  for(let seed=0;seed<200;seed++){
    const b=board(n,seed),map=generateTopology(b.topology!);
    validateBattle(b);
    const ids=['P','E1','E2','E3'].slice(0,n);
    assert.deepEqual(b.factions.map(f=>f.id),ids);
    const homes=b.camps.filter(c=>c.owner);
    assert.deepEqual(homes.map(c=>c.owner),ids);
    const count=b.camps.length;
    counts.add(count);
    assert.ok(count>=(n===2?7:9)&&count<=(n===2?9:n===3?11:12));
    const bonus=b.camps.filter(c=>isStrategicCity(b,c));
    if(n===2)assert.ok(bonus.length>0);else assert.equal(bonus.length,0);
    for(const c of bonus)assert.equal(distance(c,homes[0]!),distance(c,homes[1]!));
    const seen=new Set([homes[0]!.id]);
    for(const id of seen)for(const other of neighbors(b,id))seen.add(other);
    assert.equal(seen.size,count);
    assert.equal(new Set(map.roads.map(pair=>[...pair].sort().join('|'))).size,map.roads.length);
    for(const c of b.camps){
      assert.ok(seen.has(c.id)&&neighbors(b,c.id).length>=2);
      for(const other of b.camps)if(c!==other)assert.ok(distance(c,other)>=86);
    }
    const openings=homes.map(home=>{
      const f=factionOf(b,home.owner!)!;
      const stats=(c:typeof home)=>[c.type,c.ability,c.garrison,c.tier,campCapacity(c,f),
        productionRate(b,{...c,owner:f.id},f,0)];
      const exits=neighbors(b,home.id).map(id=>{
        const c=b.camps.find(site=>site.id===id)!;
        assert.equal(c.owner,null);
        return [stats(c),travelTime(home,c,movementSpeed(b,home,f,false,id)),neighbors(b,id).length];
      });
      assert.ok(exits.length>=2);
      return [stats(home),exits.sort()];
    });
    for(const row of openings)assert.deepEqual(row,openings[0]);
    if(seed===0)assert.ok(advanceSimulation(b,20000).some(e=>e.type==='capture'));
  }
  assert.ok(counts.size>=2);
  assert.deepEqual(board(n,0),first);
});
test('rerolls advance the seed even at zero entropy, and invalid layouts cannot enter the simulation',()=>{
  const zero=()=>0,p={wonBefore:true,recentResults:[true,false]},a=nextField(zero),b=nextField(zero,a,p),c=nextField(zero,b,p);
  assert.deepEqual([a,b,c,nextField(zero,c,p)].map(f=>f.seed),[0,1,2,3]);
  assert.equal(sideCount(a),2);
  for(const invalid of [{...a,seed:-1},{...a,seed:2**32},{...a,seed:.2},{...a,template:'guandu'},{...a,difficulty:'easy'},{...a,pool:'bogus'}]){
    assert.equal(validTopology(invalid),false);
    assert.throws(()=>generateTopology(invalid as typeof a));
  }
  const forged=board(3,3);forged.factions.pop();assert.throws(()=>validateBattle(forged));
});
test('a duel leaves time to expand even after the computer has a second city',()=>{
  const duel=board(2,123);
  assert.equal(duel.factions[1]!.nextAiAtMs,7500);
  const enemy=duel.camps.find(c=>c.owner==='E1')!;
  for(const c of duel.camps)if(!c.owner){c.owner='P';c.garrison=1;}
  duel.camps.find(c=>c.id===neighbors(duel,enemy.id)[0])!.owner='E1';
  enemy.garrison=48;
  duel.gameMs=14999;
  assert.notEqual(chooseAiAction(duel,'E1')?.kind,'dispatch');
  duel.gameMs++;
  assert.equal(chooseAiAction(duel,'E1')?.kind,'dispatch');
});

function finish(p:Profile,sides:SideCount,won:boolean){
  const id=p.generation+'-'+p.nextMatchSequence++,b=board(sides,p.nextMatchSequence,id);
  p.activeMatch={battle:b,firstBattle:false};p.latestResult=null;
  const target=b.camps.find(c=>c.owner===(won?'E1':'P'))!;
  if(won)for(const f of b.factions.slice(2)){
    b.camps.find(c=>c.owner===f.id)!.owner='P';f.eliminated=true;
  }
  const source=b.camps.find(c=>c.id===neighbors(b,target.id)[0])!;
  source.owner=won?'P':'E1';source.garrison=50;target.garrison=1;
  assert.ok(applyBattleAction(b,{kind:'dispatch',faction:source.owner,sourceId:source.id,targetId:target.id,sequence:1}).ok);
  advanceBattle(b,b.armies[0]!.arrivalAtMs);
  assert.equal(b.status,'finished');
  const result=settleMatch(p,id,()=>.99);
  assert.equal(result.won,won);assert.equal(result.sides,sides);assert.equal(result.cities,b.camps.length);
  assert.equal(settleMatch(p,id,()=>assert.fail('rerolled')),result);
  validateProfile(p);
  return result;
}
test('each promotion pays the opening rate once and the next loss uses the higher rate',()=>{
  let previous=1;
  for(const [wins,name,pay] of [[0,'伍长',1],[3,'什长',2],[10,'百夫长',3],[20,'校尉',4],[40,'都尉',5],[70,'偏将军',6],[120,'大将军',8],[200,'大元帅',10]] as const){
    const p=freshProfile(0,'promotion');
    if(wins){
      p.careerWins=wins-1;p.wonBefore=true;
      const before=rankProgress(wins-1);
      assert.equal(before.remaining,1);assert.equal(before.next!.name,name);
      const receipt=finish(p,2,true);
      assert.equal(receipt.coinsEarned,previous+10);assert.equal(p.coins,previous+10);
      assert.ok(claimChoice(p,receipt.matchId,rewardIdOf(p.choice!.options[0]!),0));
    }
    const rank=rankProgress(p.careerWins);
    assert.equal(rank.current.name,name);assert.equal(rank.progress,wins===200?1:0);
    const balance=p.coins;
    assert.equal(finish(p,3,false).coinsEarned,pay);assert.equal(p.coins,balance+pay);
    assert.equal(p.careerWins,wins);assert.equal(p.choice,null);
    assert.equal(finish(p,4,true).coinsEarned,pay+10);assert.equal(p.coins,balance+2*pay+10);
    previous=pay;
  }
  assert.equal(rankProgress(5).progress,2/7);
  assert.equal(rankProgress(201).next,undefined);assert.equal(rankProgress(201).progress,1);
});
test('defeat deducts progress within the current rank without demoting, and max rank stays full',()=>{
  assert.equal(applyRankOutcome(0,false),0);
  assert.equal(applyRankOutcome(2,false),1);
  assert.equal(applyRankOutcome(3,false),3);
  assert.equal(applyRankOutcome(14,false),13);
  assert.equal(applyRankOutcome(10,false),10);
  assert.equal(applyRankOutcome(200,false),200);
  assert.equal(applyRankOutcome(205,false),205);
  const p=freshProfile(0,'floor');
  p.careerWins=14;p.rankPoints=14;p.wonBefore=true;
  assert.equal(finish(p,2,false).coinsEarned,3);
  assert.equal(p.careerWins,14);assert.equal(p.rankPoints,13);
  assert.equal(rankProgress(p.rankPoints).current.name,'百夫长');
  p.rankPoints=10;
  assert.equal(finish(p,2,false).coinsEarned,3);
  assert.equal(p.rankPoints,10);assert.equal(rankProgress(p.rankPoints).current.name,'百夫长');
  assert.throws(()=>validateProfile({...p,rankPoints:15}),/军衔进度/);
  assert.throws(()=>validateProfile({...p,rankPoints:-1}),/军衔进度/);
});
test('invalid balances, mismatched payouts and overflow are rejected without granting a reward',()=>{
  const p=freshProfile(0,'pay');
  for(const n of [-1,1.5,NaN,Number.MAX_SAFE_INTEGER+1]){
    assert.throws(()=>rankProgress(n));assert.throws(()=>validateProfile({...p,coins:n}),/金币/);
  }
  p.coins=Number.MAX_SAFE_INTEGER;
  assert.throws(()=>finish(p,2,true),/超出范围/);
  assert.equal(p.careerWins,0);assert.equal(p.choice,null);assert.equal(p.coins,Number.MAX_SAFE_INTEGER);
  p.coins=0;
  const r=settleMatch(p,p.activeMatch!.battle.id,()=>.5);
  assert.throws(()=>validateProfile({...p,coins:10}),/军饷/);
  assert.throws(()=>validateProfile({...p,latestResult:{...r,coinsEarned:1}}),/军饷/);
});
test('v4 pending victory keeps rank and choice but receives no retroactive gold',()=>{
  const p=freshProfile(0,'prior');p.careerWins=9;p.wonBefore=true;
  const result=finish(p,2,true);
  const {coins,...data}=p;delete result.coinsEarned;
  const body={schemaVersion:4,rulesetId:'tc-v1',contentVersion:'0.1.0',revision:7,writtenAt:10,data};
  const restored=decodeEnvelope(JSON.stringify({...body,checksum:checksum(JSON.stringify(body))})).data;
  assert.equal(restored.coins,0);assert.equal(rankProgress(restored.careerWins).current.name,'百夫长');
  assert.deepEqual(restored.choice,p.choice);
  assert.ok(claimChoice(restored,result.matchId,rewardIdOf(restored.choice!.options[0]!),10));
  assert.equal(restored.coins,0);
});
test('a repeated settlement counts once, and the eleventh natural result drops the oldest one',()=>{
  const p=freshProfile(0,'window');
  const results=[true,false,true,true,false,false,true,false,true,false,false,true];
  for(const [i,won] of results.entries()){
    const receipt=finish(p,sizes[i%3]!,won);
    assert.deepEqual(p.recentResults,results.slice(0,i+1).slice(-10));
    if(won)assert.ok(claimChoice(p,receipt.matchId,rewardIdOf(p.choice!.options[0]!),0));
  }
  assert.equal(p.careerWins,6);
});
test('wins share a single first daily buff and dry streak across sizes, defeats and reloads',()=>{
  let p=freshProfile(0,'standard');
  for(const n of sizes){finish(p,n,false);assert.equal(p.choice,null);assert.equal(p.wonBefore,false);}
  for(let i=0;i<=DRY_LIMIT+1;i++){
    const result=finish(p,sizes[i%3]!,true);
    assert.equal(result.firstWin,i===0);
    const daily=i===0||i>DRY_LIMIT;
    assert.equal(p.choice!.options.some(o=>o.kind==='daily'),daily);
    assert.equal(p.dryWins,daily?0:i);
    const id=rewardIdOf(p.choice!.options.at(-1)!);
    assert.ok(claimChoice(p,result.matchId,id,0));
    assert.equal(claimChoice(p,result.matchId,id,0),false);
    p=structuredClone(p);
    if(i===3){finish(p,2,false);assert.equal(p.dryWins,i);}
  }
  assert.throws(()=>validateProfile({...p,dryWins:DRY_LIMIT+1}));
});
test('v3 migration retains a paid match or pending choice and removes level and AI selections',()=>{
  const migrate=(data:unknown)=>{
    const body={schemaVersion:3,rulesetId:'tc-v1',contentVersion:'0.1.0',revision:7,writtenAt:10,data};
    return decodeEnvelope(JSON.stringify({...body,checksum:checksum(JSON.stringify(body))}));
  };
  const {wonBefore,dryWins,...base}=freshProfile(10,'prior');
  const data={...base,conquest:{cleared:['radial']},nextMatchSequence:2,strategyLoadout:['march']};
  const battle=createBattle('A01',{topology:preset('radial'),strategyLoadout:['march'],id:'prior-1'});
  battle.factions[1]!.orders!.equipped=[];battle.status='paused';
  const activeMatch={firstBattle:false,battle:{...battle,ai:{difficulty:'elite'}},cardKinds:{march:'charges'}};
  const env=migrate({...data,activeMatch});
  assert.equal(env.schemaVersion,4);assert.ok(env.data.wonBefore);assert.ok(!('conquest' in env.data));
  const saved=env.data.activeMatch!.battle;
  assert.ok(!('ai' in saved));assert.deepEqual(saved.camps,battle.camps);
  assert.deepEqual(saved.factions[0]!.orders!.equipped,['march']);assert.equal(env.data.strategies.march.charges,0);
  const choice={id:battle.id,options:[{buffId:'prod',kind:'daily'},{cardId:'supply',kind:'charges',charges:3},{cardId:'feint',kind:'charges',charges:2}]};
  const latestResult={matchId:battle.id,mapId:'A01',won:true,firstWin:true,atMs:45000,unlocked:'pass',claimed:null};
  const pending=migrate({...data,choice,latestResult}).data;
  assert.deepEqual(pending.choice,choice);assert.ok(claimChoice(pending,battle.id,'prod',10));
  assert.ok(!('unlocked' in pending.latestResult!));validateProfile(pending);
});

test('on a four-way grid the decisive phase gives a supplied push priority over upgrades but never sacrifices an isolated army',()=>{
  const b=board(4,1);
  for(const c of b.camps)c.garrison=49;
  const home=b.camps.find(c=>c.owner==='E1')!;
  const [front,flank]=neighbors(b,home.id).map(id=>b.camps.find(c=>c.id===id)!);
  front!.owner='E1';flank!.owner='P';flank!.tier=2;flank!.garrison=55;
  b.gameMs=DECISIVE_START_MS-1;
  assert.equal(chooseAiAction(b,'E1')?.kind,'upgrade');
  b.gameMs=DECISIVE_START_MS;
  const push=chooseAiAction(b,'E1');
  assert.ok(push?.kind==='dispatch'&&push.sourceId===front!.id);
  assert.ok(applyBattleAction(structuredClone(b),push).ok);
  home.garrison=1;
  assert.notEqual(chooseAiAction(b,'E1')?.kind,'dispatch');
});

test('all 7 new v12 layouts surface across seeds with per-edge road kinds and pool gating',()=>{
  const signature=(n:SideCount,seed:number,pool?:'relaxed'|'standard'|'challenge')=>{
    const spec=battlefield(n,seed,pool),map=generateTopology(spec);
    const kinds=new Set(map.roads.map(([a,z])=>roadKind(spec,a,z)));
    return {spec,map,camps:map.camps.length,roads:map.roads.length,kinds};
  };
  // 2-faction: hourglass-7 (mountain), twin-bridges-8 (post+plain, 10 roads), staggered-bastions-9 (post+plain, 12 roads)
  const duelSeen=new Set<string>();
  for(let seed=0;seed<120;seed++){
    const s=signature(2,seed);
    if(s.camps===7&&s.kinds.has('mountain'))duelSeen.add('hourglass-7');
    if(s.camps===8&&s.roads===10&&s.kinds.has('plain')&&s.kinds.has('post'))duelSeen.add('twin-bridges-8');
    if(s.camps===9&&s.roads===12&&s.kinds.has('plain')&&s.kinds.has('post'))duelSeen.add('staggered-bastions-9');
    assert.ok(signature(2,seed,'relaxed').camps<=8);
  }
  assert.deepEqual([...duelSeen].sort(),['hourglass-7','staggered-bastions-9','twin-bridges-8']);

  // 3-faction: trident-rush-10 (10 camps, post+plain), tri-citadel-9 (9 camps, mountain+post+plain)
  const triSeen=new Set<string>();
  for(let seed=0;seed<120;seed++){
    const s=signature(3,seed);
    if(s.camps===10&&s.kinds.has('post')&&s.kinds.has('plain'))triSeen.add('trident-rush-10');
    if(s.camps===9&&s.kinds.has('mountain')&&s.kinds.has('post')&&s.kinds.has('plain'))triSeen.add('tri-citadel-9');
    assert.equal(signature(3,seed,'relaxed').camps,9);
  }
  assert.deepEqual([...triSeen].sort(),['tri-citadel-9','trident-rush-10']);

  // 4-faction: concentric-12 (12 camps, post+plain, 16 roads), quadrant-fords-10 (10 camps, ford+post+plain, 15 roads)
  const quadSeen=new Set<string>();
  let fordCheck=false;
  for(let seed=0;seed<120;seed++){
    const s=signature(4,seed);
    if(s.camps===12&&s.roads===16&&s.kinds.has('post')&&s.kinds.has('plain'))quadSeen.add('concentric-12');
    if(s.camps===10&&s.roads===15&&s.kinds.has('ford')&&s.kinds.has('post')&&s.kinds.has('plain')){
      quadSeen.add('quadrant-fords-10');
      if(!fordCheck){
        const b=createBattle(s.map.id,{id:'ford-speed',topology:s.spec});
        const fordEdge=s.map.roads.find(([a,z])=>roadKind(s.spec,a,z)==='ford')!;
        const postEdge=s.map.roads.find(([a,z])=>roadKind(s.spec,a,z)==='post')!;
        const fromF=b.camps.find(c=>c.id===fordEdge[0])!,fromP=b.camps.find(c=>c.id===postEdge[0])!;
        assert.ok(movementSpeed(b,fromF,'P',false,fordEdge[1])<movementSpeed(b,fromP,'P',false,postEdge[1]));
        fordCheck=true;
      }
    }
    assert.ok(signature(4,seed,'relaxed').camps<=10);
  }
  assert.deepEqual([...quadSeen].sort(),['concentric-12','quadrant-fords-10']);
  assert.ok(fordCheck);
});
