import assert from 'node:assert/strict';
import test from 'node:test';
import {advanceBattle,applyBattleAction,createBattle,factionOf} from '../src/core/battle.ts';
import {campaignFromBattle,sameCampaign} from '../src/core/campaign.ts';
import {CURRENT_RULES,movementSpeed} from '../src/core/config.ts';
import {DAILY_AFFIXES,DAILY_DIFFICULTY,DAILY_DURATION,dailyChallenge} from '../src/core/daily.ts';
import {fraction} from '../src/core/fraction.ts';
import {travelTime} from '../src/core/geometry.ts';
import {neighbors} from '../src/core/maps.ts';
import {decisiveStart,isDecisive} from '../src/core/pace.ts';
import {beijingDateAt} from '../src/core/progress.ts';
import {ALL_ACTIVE_IDS,SELECTABLE_ACTIVE_IDS,TACTICS,orderReady,tacticCooldown} from '../src/core/tactics.ts';
import {TEMPLATE_MAPS,validTopology} from '../src/core/topology.ts';

function opening(date:string,daily=true){
  const {topology,affix}=dailyChallenge(date);
  return createBattle(TEMPLATE_MAPS[topology.template],{
    ...CURRENT_RULES,id:'test',topology,strategyLoadout:ALL_ACTIVE_IDS,
    ai:{version:2,difficulty:DAILY_DIFFICULTY},pace:{version:1,durationMs:DAILY_DURATION},
    ...(daily?{dailyAffix:affix}:{}),
  });
}

test('Beijing midnight changes the hashed v5 seed and rotation even across a year boundary',()=>{
  const midnight=Date.parse('2026-12-31T16:00:00Z');
  const before=dailyChallenge(beijingDateAt(midnight-1)),after=dailyChallenge(beijingDateAt(midnight));
  assert.deepEqual([before.date,before.topology.seed],['2026-12-31',1294366724]);
  assert.deepEqual([after.date,after.topology.seed],['2027-01-01',1431789288]);
  assert.equal(after.topology.version,5);
  assert.ok(validTopology(after.topology));
  assert.deepEqual(dailyChallenge(beijingDateAt(midnight+86399999)),after);
  assert.deepEqual(opening(after.date),opening(after.date));
  assert.deepEqual(new Set([before.affix,after.affix,dailyChallenge('2027-01-02').affix]),new Set(Object.keys(DAILY_AFFIXES)));
  assert.equal(dailyChallenge('2027-01-03').affix,before.affix);
  for(const bad of ['','2026-02-29','2026-2-01','2026-12-32','2026-12-31Z'])assert.throws(()=>dailyChallenge(bad),RangeError);
});

test('swift affects every faction at departure, stacks with decisive speed and keeps both limits',()=>{
  const b=opening('2026-12-12'),ordinary=opening('2026-12-12',false);
  assert.equal(b.dailyAffix,'swift');
  for(const f of b.factions){
    const source=b.camps.find(c=>c.owner===f.id)!,targetId=neighbors(b,source.id)[0]!;
    const target=b.camps.find(c=>c.id===targetId)!;
    assert.ok(applyBattleAction(b,{kind:'dispatch',faction:f.id,sourceId:source.id,targetId,sequence:1}).ok);
    const army=b.armies.at(-1)!;
    assert.equal(army.speed,25);
    assert.equal(army.arrivalAtMs,travelTime(source,target,25));
    assert.equal(movementSpeed(b,source,f,true),40);
    assert.equal(movementSpeed(ordinary,source,f),20);
  }
  const source=b.camps[0]!,player=factionOf(b,'P')!;
  b.gameMs=135000;
  assert.equal(movementSpeed(b,source,player),33.75);
  assert.equal(movementSpeed(b,{...source,type:'relay'},player),36);
  assert.equal(movementSpeed(b,{...source,type:'relay'},player,true),48);
});

test('strategy reduces all eight cooldowns for both sides and rounds once after passive stacking',()=>{
  const b=opening('2026-12-13'),ordinary=opening('2026-12-13',false);
  assert.equal(b.dailyAffix,'strategy');
  for(const id of SELECTABLE_ACTIVE_IDS){
    assert.equal(tacticCooldown(b,id),TACTICS[id].cooldown*.7);
    assert.equal(tacticCooldown(ordinary,id),TACTICS[id].cooldown);
  }
  const player=factionOf(b,'P')!;
  player.passives.stratagem=8;
  assert.equal(tacticCooldown(b,'mobilize'),22108);
  for(const f of b.factions){
    const targetId=b.camps.find(c=>c.owner===f.id)!.id;
    assert.ok(applyBattleAction(b,{kind:'card',faction:f.id,cardId:'mobilize',targetId,sequence:1}).ok);
    assert.equal(f.orders!.readyAt.mobilize,f.id==='P'?22108:23800);
  }
  b.gameMs=22107;assert.equal(orderReady(b,player,'mobilize'),false);
  b.gameMs=22108;assert.equal(orderReady(b,player,'mobilize'),true);
  assert.equal(orderReady(b,factionOf(b,'E1')!,'mobilize'),false);
});

test('decisive splits production at exactly half time and leaves an ordinary copy on the last quarter',()=>{
  const b=opening('2026-12-14'),ordinary=opening('2026-12-14',false);
  assert.equal(b.dailyAffix,'decisive');
  assert.equal(decisiveStart(b),90000);
  assert.equal(decisiveStart(ordinary),135000);
  assert.equal(isDecisive(b,89999),false);
  assert.equal(isDecisive(b,90000),true);
  assert.equal(isDecisive(b,180000),false);
  for(const battle of [b,ordinary]){
    battle.gameMs=89000;
    advanceBattle(battle,91000);
  }
  assert.deepEqual(b.camps[0]!.credit,fraction(287,500));
  assert.deepEqual(ordinary.camps[0]!.credit,fraction(17,50));
  assert.equal(movementSpeed(b,b.camps[0]!,factionOf(b,'P')!),27);
  assert.equal(movementSpeed(ordinary,ordinary.camps[0]!,factionOf(ordinary,'P')!),20);
});

test('affixes cannot enter tutorials or legacy battles and cannot be dropped by a campaign round trip',()=>{
  for(const dailyAffix of ['unknown','toString',null,1])assert.throws(()=>createBattle('A01',{...CURRENT_RULES,id:'bad',dailyAffix:dailyAffix as never}),RangeError);
  assert.throws(()=>createBattle('A01',{id:'obsolete',ruleRevision:'1.7',dailyAffix:'swift'}),RangeError);
  assert.throws(()=>createBattle('L04',{...CURRENT_RULES,id:'drill',dailyAffix:'swift'}),RangeError);
  const daily=opening('2026-12-12'),ordinary=opening('2026-12-12',false),campaign=campaignFromBattle(ordinary)!;
  assert.equal('dailyAffix' in ordinary,false);
  assert.equal(campaignFromBattle(daily),null);
  assert.equal(sameCampaign(campaign,daily),false);
  assert.equal(sameCampaign(campaign,ordinary),true);
});
