import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceSimulation,cloneBattle} from '../src/core/ai.ts';
import {createBattle,factionOf} from '../src/core/battle.ts';
import {newBattleReview,observeReview,validReview} from '../src/core/battle-review.ts';
import {STRATEGY_PRESETS} from '../src/core/tactics.ts';
import {act,advance,aiOrder,createTrial,enemy,equipBoats,front,restore} from './empty-city-trial.ts';
import {boatStats} from './straw-boats.ts';
import {runCase,summarize,usage} from '../scripts/counterplay-audit.mjs';

function fixture(e:number,f:number){
  const t=createTrial(6,true,true);
  equipBoats(t,'E1');
  t.battle.camps.find(c=>c.id===front)!.garrison=f;
  t.battle.camps.find(c=>c.id===enemy)!.garrison=e;
  return t;
}

test('unmodified trial AI follows native schedules and orders for both difficulties and three openings',()=>{
  for(const difficulty of ['beginner','normal'] as const)for(const preset of STRATEGY_PRESETS){
    const t=createTrial(6);
    t.battle=createBattle('A01',{id:'audit',topology:{version:4,template:'radial',seed:101},
      pace:{version:1,durationMs:180000},ai:{version:2,difficulty},strategyLoadout:[...preset.cards]});
    const native=cloneBattle(t.battle);
    assert.deepEqual(advance(t,30000,{}),advanceSimulation(native,30000));
    assert.deepEqual(t.battle,native);
  }
});

test('holding the replacement slots idle never re-enables the displaced orders',()=>{
  for(const [e,f,card] of [[5,40,'emptyCity'],[14,20,'strawBoats']] as const){
    const t=fixture(e,f),before=structuredClone(t);
    assert.equal(aiOrder(t,'E1',{withholdDefense:'E1'}),null);
    const order=aiOrder(t,'E1');
    assert.ok(order?.kind==='card'&&order.cardId===card);
    for(const cardId of ['mobilize','supply'] as const)
      assert.equal(act(t,{kind:'card',cardId,faction:'E1',sequence:1,targetId:enemy}).ok,false);
    assert.deepEqual(t,before);
  }
});

test('incoming-only boats still protect a threatened city, preserving actual losses and cooldown across reload',()=>{
  const t=fixture(14,20),audit={incomingOnly:true};
  assert.equal(aiOrder(t,'E1',audit),null);
  assert.ok(act(t,{kind:'dispatch',sourceId:front,targetId:enemy,faction:'P',sequence:1}).ok);
  const defense=aiOrder(t,'E1',audit);
  assert.ok(defense?.kind==='card'&&defense.cardId==='strawBoats');
  assert.ok(act(t,defense).ok);
  const r=restore(JSON.stringify(t)),before=structuredClone(r);
  for(const targetId of [front,enemy])assert.equal(act(r,{...defense,sequence:2,targetId}).ok,false);
  assert.deepEqual(r,before);
  const review=newBattleReview(r.battle),owners=new Map(r.battle.camps.map(c=>[c.id,c.owner]));
  const hit=act(r,{kind:'card',cardId:'barrage',targetId:enemy,faction:'P',sequence:2});
  assert.ok(hit.ok);
  observeReview(review,owners,hit.events);
  observeReview(review,owners,hit.events);
  assert.ok(validReview(review,0));
  assert.equal(review.casts,1);
  const after=restore(JSON.stringify(r));
  const stats=boatStats(after.boats,0,'E1');
  assert.equal(stats.blocked,3);
  assert.equal(stats.net,0);
  assert.equal(after.battle.strategyStats!.barrage,stats.deaths);
  assert.equal(factionOf(after.battle,'E1')!.orders!.readyAt.supply,0);
  assert.equal(after.boats.ready.E1,before.boats.ready.E1);
  assert.deepEqual(advance(after,15000,audit),advance(r,15000,audit));
  assert.deepEqual(after,r);
});

test('blocked plans count source and target separately, and only before expiry',()=>{
  for(const [faction,targetId,side] of [['P',front,'target'],['E1',enemy,'source']] as const){
    const t=fixture(40,1);
    Object.assign(t.battle.camps.find(c=>c.id==='A01-N3')!,{owner:'P',garrison:8});
    assert.ok(act(t,{kind:'card',cardId:'emptyCity',targetId,faction,sequence:1}).ok);
    const blocks:unknown[]=[];
    const audit={onBlocked:(...args:unknown[])=>blocks.push(args)};
    advance(t,4999);
    aiOrder(t,'E1',audit);
    advance(t,5000);
    aiOrder(t,'E1',audit);
    assert.deepEqual(blocks,[[side,'E1',4999]]);
  }
});

test('usage excludes withheld slots and retuned duplicates, counting multiple casts once per game',()=>{
  const base={deck:['mobilize','supply'],used:[]};
  const counts=usage([{base,seal:{deck:['emptyCity'],used:[]},boats:{deck:['strawBoats'],used:[]},
    both:{deck:['emptyCity','strawBoats'],used:['strawBoats','strawBoats']},noMuster:base,boatsIncoming:base}],true);
  assert.deepEqual(counts.east.strawBoats,{eligible:4,equipped:2,played:1});
  assert.deepEqual(counts.east.emptyCity,{eligible:4,equipped:2,played:0});
});

test('paired deadlines keep both directions even if totals tie',()=>{
  assert.throws(()=>runCase({},'unknown'),/Unknown variant/);
  assert.throws(()=>runCase({player:99},'base'),/Unknown preset/);
  const row=(deadline:boolean)=>({deadline,ms:deadline?180000:160000,rank:2,used:[],blocks:[],hitCasts:0,hits:0,
    boats:boatStats({ready:{},casts:[]},0)});
  const summary=summarize([true,false].map(d=>({base:row(d),noSupply:row(true),boats:row(!d),boatsIncoming:row(d)})),'boatsIncoming');
  assert.equal(summary.deadline,1);
  assert.equal(summary.vsBase.addedDeadline,0);
  assert.equal(summary.vsBlank.removedDeadline,1);
  assert.equal(summary.vsBlank.deltaMs,-20000);
  assert.equal(summary.vsBefore.addedDeadline,1);
  assert.equal(summary.vsBefore.removedDeadline,1);
});
