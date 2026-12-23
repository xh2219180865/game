import test from 'node:test';
import assert from 'node:assert/strict';
import {GameSession} from '../src/app/session.ts';
import {checksum,decodeEnvelope,SLOT_KEYS} from '../src/app/storage.ts';
import {validateProfile} from '../src/app/validation.ts';
import {applyBattleAction,createBattle,factionOf} from '../src/core/battle.ts';
import {weaponInterval,weaponOf} from '../src/core/city-abilities.ts';
import {careerStage,matchedField,nextField} from '../src/core/conquest.ts';
import {neighbors} from '../src/core/maps.ts';
import {freshProfile,rewardIdOf} from '../src/core/progress.ts';
import {battlefield,sideCount} from '../src/core/topology.ts';

function fixture(){
  const slots=new Map<string,string>(),state={fail:false};
  const make=()=>new GameSession({
    now:()=>1800000000000,random:()=>.99,notify(){},events(){},
    storage:{
      async read(k){return slots.get(k)??null;},
      async write(k,v){if(state.fail)throw Error('write failed');slots.set(k,v);},
      async remove(k){slots.delete(k);},
    },
  });
  return {make,slots,state};
}
function fire(s:GameSession){
  return {kind:'card',cardId:'feint',targetId:s.match!.battle.camps.find(c=>c.owner==='E1')!.id} as const;
}
async function wait(s:GameSession){while(s.busy)await new Promise(resolve=>setImmediate(resolve));}
async function takeLastCity(s:GameSession){
  const b=s.match!.battle;
  for(const f of b.factions){
    if(f.id==='P'||f.id==='E1')continue;
    b.camps.find(c=>c.owner===f.id)!.owner='P';f.eliminated=true;
  }
  const enemy=b.camps.find(c=>c.owner==='E1')!;
  const source=b.camps.find(c=>!c.owner&&neighbors(b,enemy.id).includes(c.id))!;
  source.owner='P';source.garrison=50;enemy.garrison=1;
  const weapon=weaponOf(b,source);
  source.nextShotAtMs=weapon?weapon==='fire'?0:weaponInterval(weapon,source.tier):null;
  assert.ok(applyBattleAction(b,{kind:'dispatch',faction:'P',sequence:1,sourceId:source.id,targetId:enemy.id}).ok);
  for(let i=0;i<50&&s.page==='battle';i++){s.tick(250);await wait(s);}
  assert.equal(s.page,'result',s.error);assert.equal(s.profile!.latestResult!.won,true);
}

test('repeated rolls advance the seed without changing the selected difficulty pool',()=>{
  for(const bad of [-1,NaN,1.5,Infinity,Number.MAX_SAFE_INTEGER+1])assert.throws(()=>careerStage(bad));
  for(const random of [()=>0,()=>.99]){
    let map=nextField(random);
    for(const [recentResults,pool] of [[[false],'relaxed'],[[true,false],'standard'],[[true,true],'standard'],[[true,true,true],'challenge']] as const){
      for(let i=0;i<10;i++){
        const last=map;map=nextField(random,last,{recentResults:[...recentResults],wonBefore:true});
        assert.notEqual(map.seed,last.seed);
        assert.deepEqual(map,matchedField(map.seed,pool));
      }
    }
  }
});

test('only settled matches enter the pool history across replay, home, result reload and forfeits',async()=>{
  const {make}=fixture();let s=make();await s.load();
  for(let i=0;i<4;i++){
    assert.equal(sideCount(s.preview),2);assert.ok(await s.startFormal());
    assert.equal(s.match!.battle.topology!.pool,'relaxed');await s.forfeit();
    assert.deepEqual(s.profile!.recentResults,[]);
  }
  assert.equal(s.profile!.careerWins,0);assert.equal(s.profile!.coins,0);assert.ok(await s.startFormal());
  for(let wins=1;wins<=4;wins++){
    await takeLastCity(s);
    assert.equal(s.profile!.careerWins,wins);
    assert.equal(s.profile!.latestResult!.firstWin,wins===1);
    assert.equal(s.profile!.strategies.feint.charges,2);
    const id=rewardIdOf(s.profile!.choice!.options.find(o=>rewardIdOf(o)!=='feint')!);
    s=make();await s.load();assert.equal(s.profile!.careerWins,wins);
    assert.equal(s.profile!.coins,[0,11,22,33,45][wins]);
    assert.deepEqual(s.profile!.recentResults,Array(wins).fill(true));
    if(wins%2){
      assert.ok(await s.replay(id));assert.equal(await s.replay(id),false);
    }else{
      await s.acknowledge(id);const sides=sideCount(s.preview);
      s=make();await s.load();assert.equal(sideCount(s.preview),sides);assert.ok(await s.startFormal());
    }
    if(wins===1){
      assert.equal(s.match!.battle.topology!.pool,'relaxed');
      assert.ok(s.match!.battle.factions.length===2||s.match!.battle.factions.length===3);
    }else{
      const expected=matchedField(s.preview.seed,wins<3?'standard':'challenge');
      assert.deepEqual(s.match!.battle.topology,expected);
      assert.equal(s.match!.battle.factions.length,sideCount(expected));
    }
    assert.equal(s.match!.battle.aiStage,undefined);
    assert.equal(s.profile!.careerWins,wins);
  }
  await s.forfeit();assert.equal(s.preview.pool,'challenge');
  assert.equal(s.profile!.coins,45);
  assert.deepEqual(s.profile!.recentResults,[true,true,true,true]);
});

test('invalid fire, unused restart and failed writes cost nothing; each successful cast spends one charge in the same match',async()=>{
  const {make,state}=fixture();let s=make();await s.load();assert.ok(await s.startFormal());
  const map=s.preview;
  assert.equal(await s.action({...fire(s),targetId:s.match!.battle.camps.find(c=>c.owner==='P')!.id}),false);
  await s.pause();assert.ok(await s.restart());assert.deepEqual(s.preview,map);
  assert.equal(s.profile!.coins,0);
  assert.deepEqual(s.profile!.recentResults,[]);
  assert.equal(s.profile!.strategies.feint.charges,2);
  state.fail=true;assert.equal(await s.action(fire(s)),false);assert.equal(s.page,'recovery');
  assert.equal(s.profile!.strategies.feint.charges,2);assert.equal(s.match!.battle.maneuverUses?.feint,undefined);
  state.fail=false;s=make();await s.load();await s.resume();
  assert.deepEqual(await Promise.all([s.action(fire(s)),s.action(fire(s))]),[true,false]);
  assert.equal(s.profile!.strategies.feint.charges,1);
  await s.pause();s=make();await s.load();await s.resume();
  assert.equal(s.profile!.strategies.feint.charges,1);assert.equal(s.match!.battle.maneuverUses?.feint,1);
  const ready=factionOf(s.match!.battle,'P')!.orders!.readyAt.feint;
  for(let i=0;i<Math.ceil(ready/250);i++){s.tick(250);await wait(s);}
  assert.ok(await s.action(fire(s)));assert.equal(s.match!.battle.maneuverUses?.feint,2);
  assert.equal(s.profile!.strategies.feint.charges,0);
  assert.deepEqual(factionOf(s.match!.battle,'P')!.orders!.equipped,[]);
  await s.pause();s=make();await s.load();await s.resume();
  assert.deepEqual(factionOf(s.match!.battle,'P')!.orders!.equipped,[]);
  assert.equal(await s.action(fire(s)),false);
  await s.pause();assert.ok(await s.restart());assert.equal(s.profile!.strategies.feint.charges,0);
  assert.equal(await s.action(fire(s)),false);
  await s.forfeit();s=make();await s.load();assert.deepEqual(s.available,[]);
  assert.ok(await s.startFormal());assert.deepEqual(s.match!.cardKinds,{});
});

test('old saves count only confirmed wins and an already paid match is never charged twice',async()=>{
  const {make,slots}=fixture(),s=make();await s.load();assert.ok(await s.startFormal());
  const p=structuredClone(s.profile!);p.wonBefore=true;p.dryWins=1;p.strategies.feint.charges=1;
  delete (p as Partial<typeof p>).careerWins;delete p.lastField;
  delete (p as Partial<typeof p>).recentResults;
  delete p.activeMatch!.chargeOnUse;
  p.activeMatch!.battle=createBattle('A02',{id:p.activeMatch!.battle.id,topology:battlefield(2,17),strategyLoadout:['feint']});
  const body={schemaVersion:4,rulesetId:'tc-v1',contentVersion:'0.1.0',revision:7,writtenAt:p.maxObservedTime,data:p};
  const raw=JSON.stringify({...body,checksum:checksum(JSON.stringify(body))});
  slots.set(SLOT_KEYS[1],raw);
  assert.equal(decodeEnvelope(raw).data.careerWins,2);
  const restored=make();await restored.load();await restored.resume();
  assert.deepEqual(restored.profile!.recentResults,[]);
  assert.deepEqual(restored.preview,battlefield(2,17));
  assert.ok(await restored.action(fire(restored)));assert.equal(restored.profile!.strategies.feint.charges,1);
  await restored.pause();assert.ok(await restored.restart());
  assert.equal(restored.match!.battle.aiStage,2);assert.ok(await restored.action(fire(restored)));
  assert.equal(restored.profile!.strategies.feint.charges,0);
  await restored.forfeit();assert.equal(restored.preview.pool,'standard');
});

test('career snapshots reject invalid counters, unmatched AI tiers, missing access or empty unused stock',async()=>{
  const p=freshProfile(0,'bad');
  for(const careerWins of [-1,.25,NaN,1])assert.throws(()=>validateProfile({...p,careerWins}));
  assert.throws(()=>validateProfile({...p,lastField:{version:12,template:'pass',seed:-1}}));
  const s=fixture().make();await s.load();await s.startFormal();
  for(const aiStage of [-1,0,1,4]){
    const q=structuredClone(s.profile!);Object.assign(q.activeMatch!.battle,{aiStage});assert.throws(()=>validateProfile(q));
  }
  const mismatch=structuredClone(s.profile!);mismatch.lastField!.seed++;
  assert.throws(()=>validateProfile(mismatch),/快照/);
  const changed=structuredClone(s.profile!);
  changed.careerWins=1;changed.wonBefore=true;changed.recentResults=[true];
  assert.throws(()=>validateProfile(changed),/快照/);
  const q=structuredClone(s.profile!);delete q.activeMatch!.chargeOnUse;assert.throws(()=>validateProfile(q));
  q.activeMatch!.chargeOnUse=true;q.strategies.feint.charges=0;assert.throws(()=>validateProfile(q));
});
