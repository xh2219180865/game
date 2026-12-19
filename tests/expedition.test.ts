import test from 'node:test';
import assert from 'node:assert/strict';
import { SLOT_KEYS } from '../src/app/storage.ts';
import { advanceSimulation, chooseAiAction, cloneBattle } from '../src/core/ai.ts';
import { applyBattleAction, factionOf } from '../src/core/battle.ts';
import { emptyPassives, passiveMilestone } from '../src/core/config.ts';
import { freshProfile, nextWeekAt, observeTime } from '../src/core/progress.ts';
import { depart, ExpeditionStore, layers, phase, restore, retire, slot, snapshot, type Expedition } from './expedition.ts';

const fresh=():Expedition=>({legs:[],retired:false});
const first=()=>{
  const run=fresh();
  assert.ok(depart(run,0,'logistics'));
  return run;
};

test('expedition accepts one base passive per departure and no weekly or ranked picks',()=>{
  const run=fresh();
  assert.equal(phase(run),'start');
  assert.equal(retire(run),false);
  for(const pick of ['spoils','unknown',null,'march'])assert.equal(depart(run,0,pick),false);
  assert.equal(depart(run,1,'farming'),false);
  assert.equal(depart(run,0,'farming'),true);
  assert.equal(depart(run,0,'farming'),false);
  assert.equal(depart(run,1,'logistics'),false);
  assert.deepEqual(layers(run),{...emptyPassives(),farming:1});
  assert.ok(retire(run));
  assert.equal(retire(run),false);
  assert.equal(phase(restore(snapshot(run))),'retired');
  assert.equal(depart(run,1,'logistics'),false);
});

test('three real wins, reloading before each reinforcement, cannot double claim or enter a fourth leg',()=>{
  let run=fresh();
  for(const [index,target] of ['N4','N6','N2'].entries()){
    assert.ok(depart(run,index,'farming'));
    const b=run.legs[index]!.battle;
    assert.equal(b.ai?.difficulty,['beginner','normal','elite'][index]);
    assert.equal(passiveMilestone(b,factionOf(b,'P'),'farming'),index===2);
    assert.deepEqual(factionOf(b,'P')!.passives,{...emptyPassives(),farming:index+1});
    assert.ok(b.factions.filter(f=>f.id!=='P').every(f=>f.passives.farming===0));
    assert.ok(applyBattleAction(b,{kind:'dispatch',sourceId:b.mapId+'-P1',targetId:b.mapId+'-'+target,sequence:1,faction:'P'}).ok);
    for(let at=1500;!b.result;at+=index===0?1200:1000){
      advanceSimulation(b,at);
      if(b.result)break;
      const copy=cloneBattle(b);delete copy.ai;
      const order=chooseAiAction(copy,'P');
      if(order)assert.ok(applyBattleAction(b,order).ok);
    }
    run=restore(snapshot(run));
    assert.equal(phase(run),index===2?'cleared':'upgrade');
    assert.equal(depart(run,index,'logistics'),false);
    assert.equal(layers(run).farming,index+1);
    if(index===0){
      const mixed=restore(snapshot(run));
      assert.ok(depart(mixed,1,'fortification'));
      assert.deepEqual(layers(mixed),{farming:1,logistics:0,fortification:1});
      const retired=restore(snapshot(run));
      assert.ok(retire(retired));assert.equal(phase(restore(snapshot(retired))),'retired');
    }
  }
  assert.equal(depart(run,3,'farming'),false);
  assert.equal(retire(run),false);
  assert.deepEqual(layers(fresh()),emptyPassives());
});

test('waiting loses the expedition, including after reload',()=>{
  const run=first(),b=run.legs[0].battle;
  advanceSimulation(b,b.deadlineMs);
  assert.ok(b.result);
  assert.equal(phase(restore(snapshot(run))),'lost');
  assert.equal(depart(run,1,'logistics'),false);
});

test('reload mid-march across a week preserves the order, time, AI events and layers independently',()=>{
  const profile=freshProfile(Date.UTC(2026,11,16),'control');
  profile.passiveLevels.farming=3;
  const run=first(),b=run.legs[0].battle;
  assert.ok(applyBattleAction(b,{kind:'dispatch',sourceId:'A01-P1',targetId:'A01-N4',sequence:1,faction:'P'}).ok);
  advanceSimulation(b,1000);
  const raw=snapshot(run);
  assert.equal(observeTime(profile,nextWeekAt(profile.weekId)),'changed');
  assert.deepEqual(profile.passiveLevels,emptyPassives());
  const resumed=restore(raw).legs[0].battle;
  assert.equal(resumed.status,'paused');assert.equal(resumed.armies.length,1);
  assert.deepEqual(advanceSimulation(resumed,2000),[]);
  resumed.status='running';
  const events=[];
  for(let at=1333;at<15000;at+=333)events.push(...advanceSimulation(resumed,at));
  events.push(...advanceSimulation(resumed,15000));
  assert.deepEqual(events,advanceSimulation(b,15000));
  assert.deepEqual(resumed,b);
});

test('bad checksum, switched deck, extra layers, skipped win and wrong difficulty are rejected',()=>{
  const run=first(),raw=snapshot(run);
  assert.throws(()=>restore(raw+' '));
  for(const change of [
    b=>b.ai.difficulty='elite',b=>factionOf(b,'P').passives.farming++,
    b=>factionOf(b,'P').orders.equipped.reverse(),b=>b.topology.seed++,
    b=>b.gameMs=-1,
  ]){
    const bad=first();change(bad.legs[0].battle);
    assert.throws(()=>restore(snapshot(bad)));
  }
  run.legs.push(run.legs[0]);
  assert.throws(()=>restore(snapshot(run)));
});

test('storage failures, retries and stale windows never overwrite the regular slots or a newer run',()=>{
  const db=new Map(SLOT_KEYS.map(key=>[key,'regular:'+key]));
  const port={getItem:key=>db.get(key)??null,setItem:(key,value)=>db.set(key,value)};
  const store=new ExpeditionStore(),other=new ExpeditionStore();
  assert.deepEqual(store.load(port),fresh());other.load(port);
  const run=first();
  assert.throws(()=>store.save({...port,setItem(){throw Error('quota');}},run));
  assert.throws(()=>store.save({...port,setItem(){}},run));
  store.save(port,run);
  assert.throws(()=>other.save(port,fresh()));
  assert.equal(phase(other.load(port)),'battle');
  retire(run);store.save(port,run);
  assert.equal(phase(store.load(port)),'retired');
  db.set(slot,'broken');
  assert.throws(()=>store.load(port));
  assert.throws(()=>store.save(port,fresh()));
  assert.throws(()=>store.load({...port,getItem(){throw Error('read');}}));
  assert.equal(db.get(slot),'broken');
  for(const key of SLOT_KEYS)assert.equal(db.get(key),'regular:'+key);
});
