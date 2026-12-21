import test from 'node:test';
import assert from 'node:assert/strict';
import {createBattle,applyBattleAction,factionOf} from '../src/core/battle.ts';
import {chooseAiAction,advanceSimulation,cloneBattle} from '../src/core/ai.ts';
import {aiInterval,strategicSituation,strategicTargetBonus} from '../src/core/ai-config.ts';
import {validateBattle} from '../src/app/validation.ts';

const battle=()=>createBattle('A01',{id:'balance',ruleRevision:'1.8',topology:{version:1,template:'radial',seed:101}});

test('standard first minute limits expansion and upgrades without altering shared rules',()=>{
 const b=battle(),events=advanceSimulation(b,60000);validateBattle(b);
 for(const f of b.factions.filter(f=>f.id!=='P')){
  const own=events.filter(e=>e.faction===f.id),captures=own.filter(e=>e.type==='capture'&&e.atMs<16000);
  assert.ok(captures.length<=1);assert.ok(own.every(e=>e.atMs>=8000));
  assert.ok(own.filter(e=>e.type==='upgrade').every(e=>e.atMs>=24000));
  // A captured keep starts at tier three. Only player-built upgrades count.
  assert.ok(!b.camps.some(c=>c.owner===f.id&&c.id!=='A01-N5'&&c.tier===3));
  assert.ok(own.filter(e=>e.type==='dispatch'&&e.reason==='march').every(e=>e.atMs>=20000));
  assert.ok(own.filter(e=>e.type==='card'&&e.reason==='mobilize').every(e=>e.atMs>=18000));
 }
 assert.equal(aiInterval(b),4200);
 const p=battle();p.camps[0]!.garrison=70;p.camps[0]!.tier=2;
 assert.ok(applyBattleAction(p,{kind:'upgrade',faction:'P',sequence:1,targetId:p.camps[0]!.id}).ok,'human upgrades have no AI timing restriction');
});
test('AI tier-three upgrades and spacing obey policy; late tactics remain available',()=>{
 const b=battle(),events=advanceSimulation(b,120000);validateBattle(b);const tiers=new Map(b.camps.map(c=>[c.id,c.id==='A01-N5'?3:1]));let third=0;
 for(const f of b.factions.filter(f=>f.id!=='P')){let previous=-Infinity;for(const e of events.filter(e=>e.faction===f.id&&e.type==='upgrade')){assert.ok(e.atMs-previous>=12000);previous=e.atMs;const tier=tiers.get(e.targetId!)!+1;tiers.set(e.targetId!,tier);if(tier===3){assert.ok(e.atMs>=65000);third++;}}}
 assert.ok(third>0);assert.ok(events.some(e=>e.type==='dispatch'&&e.atMs>80000));
});
function layout(leader:'P'|'E2'){
 const b=battle(),other=leader==='P'?'E2':'P';
 for(const [i,c]of b.camps.entries()){c.owner=i<4?leader:i<6?'E1':i<8?other:'E3';c.garrison=c.owner===leader?40:10;}
 return b;
}
test('unique leader bonus is symmetric, weak targets get lower weight, and scoring is read only',()=>{
 for(const leader of ['P','E2'] as const){const b=layout(leader),before=JSON.stringify(b),s=strategicSituation(b);assert.equal(s.leader,leader);
 assert.ok(strategicTargetBonus(b,'E1',b.camps[0]!,s)>0);assert.ok(strategicTargetBonus(b,'E1',b.camps[8]!,s)<0);assert.equal(JSON.stringify(b),before);}
});
test('incoming pressure reduces dogpiling, moving troops count once, and no leader is invented for ties',()=>{
 const b=layout('P');const target=b.camps[3]!;
 // Public army fixture for scoring only; never passed to battle simulation.
 b.armies.push({faction:'E1',targetId:target.id,remainingCount:160} as never);
 assert.equal(strategicTargetBonus(b,'E2',target),0);assert.equal(strategicSituation(b).live.find(f=>f.id==='E1')!.troops,180);
 b.armies=[];for(const c of b.camps)c.owner=null;
 for(let i=0;i<4;i++){b.camps[i]!.owner=b.factions[i]!.id;b.camps[i]!.garrison=20;}
 assert.equal(strategicSituation(b).leader,null);assert.equal(strategicTargetBonus(b,'E1',b.camps[0]!),-40);
});
test('two rival factions already marching on the leader zero out a third AI leader bonus symmetrically',()=>{
 for(const leader of ['P','E2'] as const){
  const b=layout(leader),target=b.camps[0]!;
  const attackers=leader==='P'?(['E1','E2'] as const):(['P','E1'] as const);
  b.armies.push({faction:attackers[0],targetId:target.id,remainingCount:12} as never);
  assert.ok(strategicTargetBonus(b,'E3',target)>0,'single light attacker still leaves reduced leader pressure');
  b.armies.push({faction:attackers[1],targetId:target.id,remainingCount:12} as never);
  assert.equal(strategicTargetBonus(b,'E3',target),0,'third rival drops leader dogpile bonus once two rivals are already marching');
 }
});
test('two-side endgame removes weak protection and impossible targets never bypass road checks',()=>{
 const b=layout('P');for(const f of b.factions)if(f.id!=='P'&&f.id!=='E1')f.eliminated=true;
 for(const c of b.camps)c.owner='P';b.camps[0]!.owner='E1';
 assert.equal(strategicSituation(b).leader,null);assert.ok(strategicTargetBonus(b,'P',b.camps[0]!)>0);
 const clean=battle();const action=chooseAiAction(clean,'E1');if(action?.kind==='dispatch')assert.notEqual(action.targetId,'A01-P1');
});
test('new AI policy and upgrade history survive roundtrip and frame partitioning',()=>{
 const b=battle();advanceSimulation(b,65000);validateBattle(b);const restored=cloneBattle(b);
 advanceSimulation(b,120000);for(let at=65250;at<=120000&&restored.status==='running';at+=250)advanceSimulation(restored,at);
 assert.deepEqual(restored,b);validateBattle(restored);
});
test('an AI eliminated before its turn keeps the same clock across a mid-step reload',()=>{
 const b=createBattle('A04',{id:'clock'});
 const source=b.camps.find(c=>c.id==='A04-N4')!,target=b.camps.find(c=>c.owner==='E1')!;
 source.owner='P';source.garrison=40;target.garrison=1;
 assert.ok(applyBattleAction(b,{kind:'dispatch',sourceId:source.id,targetId:target.id,faction:'P',sequence:1}).ok);
 const due=factionOf(b,'E1')!.nextAiAtMs,arrival=b.armies[0]!.arrivalAtMs;
 assert.ok(arrival<due);
 const split=cloneBattle(b),events=advanceSimulation(split,arrival);
 assert.ok(factionOf(split,'E1')!.eliminated);
 const restored=cloneBattle(split);validateBattle(restored);
 events.push(...advanceSimulation(restored,due));
 assert.deepEqual(advanceSimulation(b,due),events);
 assert.equal(factionOf(b,'E1')!.nextAiAtMs,due);
 assert.deepEqual(b,restored);
});
test('standard battle has no saved difficulty and rejects injected AI settings',()=>{
 const old=createBattle('A01',{id:'old',ruleRevision:'1.8'});assert.equal(old.ai,undefined);assert.equal(factionOf(old,'E1')!.nextAiAtMs,9000);validateBattle(old);
 for(const bad of [{version:3,difficulty:'beginner'},{version:1,difficulty:'unknown'},null]){const b=battle();(b as any).ai=bad;assert.throws(()=>validateBattle(b));}
 const b=battle();b.factions[1]!.aiLastUpgradeAt=1;assert.throws(()=>validateBattle(b));
 assert.throws(()=>createBattle('A01',{id:'bad',ai:{version:3,difficulty:'beginner'}}));
});
test('actual attack selection favours an accessible leader over a weak last city',()=>{
 const b=battle();b.gameMs=90000;
 for(const f of b.factions)for(const key of Object.keys(f.orders!.readyAt))f.orders!.readyAt[key as keyof typeof f.orders.readyAt]=120000;
 for(const c of b.camps){c.owner='E2';c.garrison=5;c.nextShotAtMs=null;c.ability='grain';}
 const source=b.camps.find(c=>c.id==='A01-E1')!;source.owner='E1';source.tier=3;source.garrison=100;
 const weak=b.camps.find(c=>c.id==='A01-N4')!;weak.owner='P';b.camps.find(c=>c.id==='A01-P1')!.owner='E3';
 const before=JSON.stringify(b),action=chooseAiAction(b,'E1');assert.equal(action?.kind,'dispatch');assert.equal(action?.targetId,'A01-N3');assert.equal(JSON.stringify(b),before);
});
test('opening expansion limits do not suppress urgent supply defence',()=>{
 const b=battle();advanceSimulation(b,13000);b.factions.find(f=>f.id==='E1')!.orders!.equipped=['supply'];const target=b.camps.find(c=>c.owner==='E1')!;
 target.garrison=1;const enemy=b.camps.find(c=>c.owner==='P')!;enemy.x=target.x;enemy.y=target.y+10;
 b.armies.push({id:'defence-probe',faction:'P',sourceId:enemy.id,targetId:target.id,troopType:'infantry',initialCount:5,remainingCount:5,from:{x:enemy.x,y:enemy.y},to:{x:target.x,y:target.y},departedAtMs:b.gameMs,arrivalAtMs:b.gameMs+1000,speed:24,volleyState:null,volleyCheckAtMs:null,volleySkipReason:null});
 const action=chooseAiAction(b,'E1');assert.equal(action?.kind,'card');assert.equal(action&&'cardId'in action?action.cardId:null,'supply');
});
for(const template of ['pass','poisson'] as const)test(`${template}: policy runs and saves on other formal maps`,()=>{
 const b=createBattle(template==='pass'?'A02':'A03',{id:template,ruleRevision:'1.8',topology:{version:1,template,seed:123}});
 for(let at=5000;at<=90000&&b.status==='running';at+=5000){advanceSimulation(b,at);validateBattle(b);}
 assert.ok(b.gameMs>0);
});
test('standard AI opens on the precise stagger without waiting for a second decision',()=>{
 const first=[9000,9800,10600],interval=4500;
 const b=createBattle('A01',{id:'wake'});
 const sides=b.factions.filter(f=>f.id!=='P');
 assert.deepEqual(sides.map(f=>f.nextAiAtMs),first);
 const events=advanceSimulation(b,first[2]);
 assert.deepEqual(sides.map(f=>f.nextAiAtMs),first.map(t=>t+interval));
 assert.deepEqual(sides.map(f=>events.find(e=>e.faction===f.id&&['card','dispatch'].includes(e.type))?.atMs),first);
});
