import assert from 'node:assert/strict';
import test from 'node:test';
import {GameSession} from '../src/app/session.ts';
import {validateBattle} from '../src/app/validation.ts';
import {advanceSimulation,chooseAiAction,cloneBattle} from '../src/core/ai.ts';
import {aiInterval} from '../src/core/ai-config.ts';
import {advanceBattle,applyBattleAction,createBattle,factionOf} from '../src/core/battle.ts';
import {campaignFromBattle,encodeCampaign,parseCampaign,sameCampaign} from '../src/core/campaign.ts';
import {BASE_ACTIVE_IDS} from '../src/core/config.ts';
import {randomTopology} from '../src/core/topology.ts';
import {roadId} from '../src/core/maneuvers.ts';
import {tacticCooldown,validStrategyLoadout} from '../src/core/tactics.ts';
import type {Battle,BattleAction,FactionId,MapId} from '../src/core/types.ts';

const game=(mapId:MapId='A01',difficulty:'normal'|'elite'='elite')=>createBattle(mapId,{
  id:'elite',ai:{version:2,difficulty},pace:{version:1,durationMs:180000},
});
const camp=(b:Battle,key:string)=>b.camps.find(c=>c.id===b.mapId+'-'+key)!;
const choose=(b:Battle)=>chooseAiAction(b,'E1');
function issue(b:Battle,action:BattleAction){
  const result=applyBattleAction(b,action);
  if(!result.ok)assert.fail(result.reason);
}
function send(b:Battle,faction:FactionId,n:number,march=false){
  const source=camp(b,faction==='P'?'P1':'E1');
  source.garrison=n;
  issue(b,{faction,kind:'dispatch',sourceId:source.id,targetId:camp(b,'N4').id,sequence:1,march});
}

test('elite uses faster clocks, equal garrisons and modifiers with exactly six legal orders',()=>{
  const elite=game('A04'),normal=game('A04','normal');
  assert.deepEqual(elite.camps,normal.camps);
  assert.equal(aiInterval(elite),3200);assert.equal(aiInterval(normal),3500);
  for(const f of elite.factions){
    const other=factionOf(normal,f.id)!;
    assert.equal(f.nextAiAtMs,other.nextAiAtMs-1500);
    assert.deepEqual(f.passives,other.passives);
    assert.deepEqual(f.orders!.readyAt,other.orders!.readyAt);
    assert.ok(validStrategyLoadout(f.orders!.equipped));
    assert.deepEqual(f.orders!.equipped,BASE_ACTIVE_IDS.map(c=>c==='barrage'&&f.id!=='P'?'ambush':c));
  }
  validateBattle(elite);
  factionOf(elite,'E1')!.orders!.equipped=[...BASE_ACTIVE_IDS];
  assert.throws(()=>validateBattle(elite),/精锐/);
});

test('Guandu depot outweighs the nearby drum when both can be taken',()=>{
  for(const difficulty of ['normal','elite'] as const){
    const b=game('A04',difficulty);
    factionOf(b,'E1')!.orders!.readyAt.mobilize=12000;
    camp(b,'E1').garrison=32;
    camp(b,'N3').garrison=camp(b,'N4').garrison=5;
    const before=cloneBattle(b),action=choose(b);
    assert.deepEqual(b,before);
    assert.equal(action?.kind,'dispatch');
    assert.equal(action.targetId,difficulty==='elite'?'A04-N3':'A04-N4');
    issue(b,action);advanceBattle(b,8000);
    assert.equal(b.camps.find(c=>c.id===action.targetId)!.owner,'E1');
  }
});

test('waiting for the rival to hit first beats an earlier forced march',()=>{
  const b=game();
  camp(b,'E1').garrison=20;camp(b,'N3').garrison=50;camp(b,'N4').garrison=5;
  send(b,'P',20);advanceBattle(b,800);
  const action=choose(b);
  assert.equal(action?.kind,'dispatch');
  assert.equal(action.targetId,'A01-N4');assert.equal(action.march,false);
  const fast=cloneBattle(b);
  issue(fast,{...action,march:true});issue(b,action);
  assert.ok(fast.armies[1]!.arrivalAtMs<b.armies[0]!.arrivalAtMs&&b.armies[0]!.arrivalAtMs<b.armies[1]!.arrivalAtMs);
  advanceBattle(fast,4800);advanceBattle(b,4800);
  assert.equal(camp(fast,'N4').owner,'P');assert.equal(camp(b,'N4').owner,'E1');
});

for(const card of ['feint','ambush'] as const)test(card+' turns a lost assault into a held capture using actual combat and cooldowns',()=>{
  const b=game(),target=camp(b,'N4'),actor=factionOf(b,'E1')!;
  target.owner='P';target.garrison=card==='feint'?6:0;
  send(b,'E1',12,true);
  if(card==='ambush'){
    send(b,'P',14);
    actor.orders!.readyAt.feint=12000;
  }
  const before=cloneBattle(b),action=choose(b);
  assert.equal(action?.kind,'card');assert.equal(action.cardId,card);
  assert.equal(action.targetId,card==='feint'?target.id:roadId('A01-P1',target.id));
  assert.deepEqual(b,before);
  issue(b,action);
  assert.equal(actor.orders!.readyAt[card],tacticCooldown(b,card,actor.passives));
  assert.equal(applyBattleAction(b,{...action,sequence:3}).ok,false);
  if(card==='ambush')assert.ok(b.armies[1]!.arrivalAtMs>before.armies[1]!.arrivalAtMs);
  advanceBattle(before,8500);advanceBattle(b,8500);
  assert.equal(camp(before,'N4').owner,'P');assert.equal(target.owner,'E1');
});

test('no private hand reads and no ambush against absent relief or on cooldown',()=>{
  const b=game(),actor=factionOf(b,'E1')!;
  camp(b,'N4').owner='P';camp(b,'N4').garrison=0;
  actor.orders!.readyAt.feint=12000;
  send(b,'E1',12,true);
  const ambush={kind:'card',cardId:'ambush',targetId:roadId('A01-P1','A01-N4'),sequence:2,faction:'E1'};
  assert.notDeepEqual(choose(b),ambush);
  send(b,'P',14);
  for(const f of b.factions)if(f!==actor)Object.defineProperty(f,'orders',{get(){throw Error('private orders');}});
  assert.deepEqual(choose(b),ambush);
  actor.orders!.readyAt.ambush=1;
  assert.notDeepEqual(choose(b),ambush);
  b.status='paused';assert.equal(choose(b),null);
});

function closing(ms:number){
  const b=game();b.gameMs=b.deadlineMs!-ms;
  for(const c of b.camps)c.garrison=c.owner==='P'?30:c.owner==='E1'?24:15;
  camp(b,'N4').garrison=3;camp(b,'N3').garrison=40;
  return b;
}
test('deadline compares cities first, then troops when too late to arrive',()=>{
  for(const ms of [3000,1]){
    const b=closing(ms),idle=cloneBattle(b),action=choose(b);
    assert.ok(action);
    if(ms===1)assert.ok(action.kind==='card'&&action.cardId==='supply');
    else assert.ok(action.kind==='dispatch'&&action.targetId==='A01-N4');
    issue(b,action);advanceBattle(b,b.deadlineMs!);advanceBattle(idle,idle.deadlineMs!);
    assert.equal(idle.result!.independentWinner,'P');assert.equal(b.result!.independentWinner,'E1');
    assert.equal(b.result!.stats.find(s=>s.faction==='E1')!.camps,ms===1?1:2);
  }
});
test('a late dispatch cannot win by counting the same troops twice',()=>{
  const b=closing(1),f=factionOf(b,'E1')!;
  for(const key of f.orders!.equipped)if(key!=='march')f.orders!.readyAt[key]=b.deadlineMs!;
  assert.equal(choose(b),null);
  advanceBattle(b,b.deadlineMs!);
  assert.equal(choose(b),null);
});

test('elite campaign uses its own field, rejects malformed policy and roundtrips MD3/MD4',()=>{
  const b=game('A04'),campaign=campaignFromBattle(b)!;
  for(const topology of [campaign.topology,randomTopology('radial',112)]){
    const c={...campaign,topology},code=encodeCampaign(c);
    assert.equal(code.slice(0,3),topology.version===5?'MD4':'MD3');
    assert.deepEqual(parseCampaign(code),c);
    assert.equal(parseCampaign(code+'x'),null);
  }
  assert.equal(sameCampaign({...campaign,difficulty:'normal'},b),false);
  for(const ai of [{version:1,difficulty:'elite'},{version:2,difficulty:'bad'},{version:2,difficulty:['elite']}]){
    assert.throws(()=>createBattle('A01',{id:'bad',ai:ai as never}));
    assert.throws(()=>encodeCampaign({...campaign,aiVersion:ai.version,difficulty:ai.difficulty} as never));
    b.ai=ai as never;assert.throws(()=>validateBattle(b));
  }
});

test('invitation, daily isolation, save and split resume keep the requested AI',async()=>{
  const data=new Map<string,string>();
  const make=()=>new GameSession({storage:{async read(k){return data.get(k)??null;},async write(k,v){data.set(k,v);},async remove(k){data.delete(k);}},
    now:()=>1796263200000,random:()=>.3,notify:()=>{},events:()=>{}});
  const s=make();await s.load();s.profile!.firstDragCompleted=true;s.profile!.tutorialFirstWins=['L01'];
  s.profile!.unlockedCardIds=['farming','logistics','fortification'];
  s.selectDifficulty('elite');s.selectDifficulty('bad' as never);assert.equal(s.aiDifficulty,'elite');
  const code=s.preparationCode()!;
  assert.equal(parseCampaign(code)?.difficulty,'elite');
  s.selectDaily();s.selectDifficulty('elite');assert.equal(s.aiDifficulty,'normal');
  s.selectDaily(false);assert.equal(s.aiDifficulty,'elite');
  s.selectDifficulty('normal');assert.ok(s.importCampaign(code));assert.equal(s.aiDifficulty,'elite');
  assert.ok(await s.startFormal());s.selectDifficulty('beginner');
  const restored=make();await restored.load();assert.equal(restored.aiDifficulty,'elite');
  const b=s.match!.battle,other=restored.match!.battle;
  assert.equal(b.ai!.difficulty,'elite');assert.equal(other.ai!.difficulty,'elite');
  other.status='running';
  const events=advanceSimulation(other,8701),split=cloneBattle(other);
  validateBattle(split);events.push(...advanceSimulation(split,31000));
  assert.deepEqual(advanceSimulation(b,31000),events);assert.deepEqual(split,b);validateBattle(b);
});
