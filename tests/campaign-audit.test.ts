import test from 'node:test';
import assert from 'node:assert/strict';
import {AI_DIFFICULTIES} from '../src/core/ai-config.ts';
import {MAIN_ROUTE} from '../src/core/conquest.ts';
import {SELECTABLE_ACTIVE_IDS} from '../src/core/tactics.ts';
import {campaignCases,simulate} from '../scripts/campaign-audit.mjs';
import {opening} from '../scripts/map-audit.mjs';
import {CORE,HOLD_MS,advance as defend,createTrial as bridge} from './changban.ts';
import {EMPTY_CITY,act,advance,createTrial,deck} from './empty-city-trial.ts';

const cases=campaignCases();
test('campaign pairs cover the six real starts, three difficulties and all playable orders',()=>{
  assert.equal(cases.length,93);
  assert.equal(new Set(cases.map(c=>JSON.stringify(c))).size,cases.length);
  for(const difficulty of AI_DIFFICULTIES){
    const rows=cases.filter(s=>s.difficulty===difficulty);
    for(const template of MAIN_ROUTE){
      const group=rows.filter(s=>s.template===template);
      const main=group.filter(s=>s.group==='main');
      assert.equal(new Set(main.map(s=>s.route)).size,2);
      assert.ok(main.every(s=>s.home==='P1'));
      assert.deepEqual(group.filter(s=>s.group==='stop'),[{...main[0],group:'stop'}]);
    }
    const cards=new Set();
    for(const s of rows){
      const {b,source}=opening(s);
      assert.equal(b.ai.difficulty,difficulty);
      if(s.group==='swap'){
        assert.equal(s.template,'hulao');
        assert.notEqual(s.home,'P1');
        assert.equal(b.camps.find(c=>c.owner==='P').id,source);
      }
      if(s.group==='main'||s.group==='preset')for(const card of b.factions.find(f=>f.id==='P').orders.equipped)cards.add(card);
    }
    assert.deepEqual(cards,new Set(SELECTABLE_ACTIVE_IDS));
  }
});

test('invalid, duplicate and experimental cards cannot enter the campaign audit',()=>{
  const spec=cases.find(s=>s.group==='preset');
  for(const invalid of ['emptyCity','strawBoats','chencang','decoy',spec.deck[1]])
    assert.throws(()=>opening({...spec,deck:[invalid,...spec.deck.slice(1)]}),RangeError);
  assert.throws(()=>opening({...spec,deck:spec.deck.slice(1)}),RangeError);
});

test('the same elite center opening can unlock the river as runner-up or win outright',()=>{
  const pair=cases.filter(s=>s.difficulty==='elite'&&s.route==='center'&&s.group!=='stop')
    .map(s=>simulate(s.group==='tempo'?{...s,interval:1200}:s));
  assert.deepEqual(pair.map(r=>r.rank),[2,1]);
  assert.equal(pair[1].won,true);
  assert.equal(pair[0].code,pair[1].code);
  assert.equal(pair[0].goalMs,pair[1].goalMs);
});

test('the bridge preset uses both reserves while the same six slots can withhold them',()=>{
  const [active,control]=cases.filter(s=>s.difficulty==='beginner'&&s.route==='bridge'&&s.deck).map(s=>simulate({...s,interval:1500}));
  assert.deepEqual(active.deck,control.deck);
  assert.equal(active.code,control.code);
  assert.ok(active.effects.ambush>0||active.effects.returned>0);
  for(const card of ['ambush','recall']){
    assert.ok(active.casts[card]>0);
    assert.equal(control.casts[card],0);
  }
  assert.ok(active.rank<=2);
});

test('beginner Hulao holds the bridgehead after the opening, dropping fire changes the rival troop count',()=>{
  const [fire,plain]=cases.filter(s=>s.template==='hulao'&&s.difficulty==='beginner'&&s.group.startsWith('stop')).map(simulate);
  assert.equal(fire.openingFire,fire.goal);
  assert.equal(plain.openingFire,null);
  assert.equal(fire.goalMs,plain.goalMs);
  assert.equal(fire.lostGoalMs,null);
  assert.equal(plain.lostGoalMs,null);
  assert.equal(fire.standings.find(r=>r.faction==='E1')!.troops,90);
  assert.equal(plain.standings.find(r=>r.faction==='E1')!.troops,86);
  assert.ok(fire.rank<=plain.rank);
  assert.notDeepEqual(fire.standings,plain.standings);
});

// Play only the first scheduled departure through the trial's order filter.
// The seal has expired before the second wave and no other orders intervene.
for(const difficulty of ['beginner','normal'] as const)test(difficulty+' bridge seal blocks a new wave but never cancels an existing column',()=>{
  function play(atMs:number){
    const t=bridge(difficulty),wave=t.schedule[0]!;
    const trial={...createTrial(EMPTY_CITY.completed,true),battle:t.battle};
    assert.ok(deck(trial,'P').includes('emptyCity')&&!deck(trial,'P').includes('mobilize'));
    assert.equal(wave.atMs,EMPTY_CITY.durationMs);
    assert.ok(t.schedule[1]!.atMs>wave.atMs+EMPTY_CITY.durationMs);
    const seal=()=>assert.ok(act(trial,{kind:'card',targetId:CORE,cardId:'emptyCity',faction:'P',sequence:1}).ok);
    advance(trial,atMs);
    if(atMs<wave.atMs)seal();
    advance(trial,wave.atMs);
    const sent=act(trial,{kind:'dispatch',sourceId:wave.from,targetId:wave.to,faction:'E1',sequence:1});
    if(atMs===wave.atMs)seal();
    if(!sent.ok)assert.match(sent.reason!,/疑兵/);
    defend(t,HOLD_MS);
    return [sent.ok,t.report!.outcome,t.report!.atMs];
  }
  for(const at of [0,5000])assert.deepEqual(play(at),[true,'lost',25300]);
  for(const at of [1,4999])assert.deepEqual(play(at),[false,'lost',39200]);
});
