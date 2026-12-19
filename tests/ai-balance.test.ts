import test from 'node:test';
import assert from 'node:assert/strict';
import {createBattle,applyBattleAction,factionOf} from '../src/core/battle.ts';
import {chooseAiAction,advanceSimulation,cloneBattle} from '../src/core/ai.ts';
import {aiInterval,strategicSituation,strategicTargetBonus} from '../src/core/ai-config.ts';
import {validateBattle} from '../src/app/validation.ts';
import {GameSession} from '../src/app/session.ts';
const battle=(difficulty:'beginner'|'normal'='beginner')=>createBattle('A01',{id:'balance',ruleRevision:'1.8',firstDragCompleted:true,topology:{version:1,template:'radial',seed:101},ai:{version:1,difficulty}});

test('beginner first minute limits expansion and upgrades without altering shared rules',()=>{
 const b=battle(),events=advanceSimulation(b,60000);validateBattle(b);
 for(const f of b.factions.filter(f=>f.id!=='P')){
  const own=events.filter(e=>e.faction===f.id),captures=own.filter(e=>e.type==='capture'&&e.atMs<25000);
  assert.ok(captures.length<=1);assert.ok(own.every(e=>e.atMs>=12000));
  assert.ok(own.filter(e=>e.type==='upgrade').every(e=>e.atMs>=30000));
  assert.ok(!b.camps.some(c=>c.owner===f.id&&c.tier===3));
  assert.ok(own.filter(e=>e.type==='dispatch'&&e.reason==='march').every(e=>e.atMs>=25000));
  assert.ok(own.filter(e=>e.type==='card'&&e.reason==='mobilize').every(e=>e.atMs>=20000));
 }
 assert.equal(aiInterval(b),3500);
 const p=battle();p.camps[0]!.garrison=70;p.camps[0]!.tier=2;
 assert.ok(applyBattleAction(p,{kind:'upgrade',faction:'P',sequence:1,targetId:p.camps[0]!.id}).ok,'human upgrades have no AI timing restriction');
});
test('AI tier-three upgrades and spacing obey policy; late tactics remain available',()=>{
 const b=battle(),events=advanceSimulation(b,120000);validateBattle(b);const tiers=new Map(b.camps.map(c=>[c.id,c.id==='A01-N5'?3:1]));let third=0;
 for(const f of b.factions.filter(f=>f.id!=='P')){let previous=-Infinity;for(const e of events.filter(e=>e.faction===f.id&&e.type==='upgrade')){assert.ok(e.atMs-previous>=15000);previous=e.atMs;const tier=tiers.get(e.targetId!)!+1;tiers.set(e.targetId!,tier);if(tier===3){assert.ok(e.atMs>=80000);third++;}}}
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
 const b=createBattle('A04',{id:'clock',ai:{version:2,difficulty:'beginner'}});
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
test('legacy battle has original cadence and rejects malformed new AI state',()=>{
 const old=createBattle('A01',{id:'old',ruleRevision:'1.8',firstDragCompleted:true});assert.equal(old.ai,undefined);assert.equal(factionOf(old,'E1')!.nextAiAtMs,8000);validateBattle(old);
 for(const bad of [{version:3,difficulty:'beginner'},{version:1,difficulty:'unknown'},null]){const b=battle();(b as any).ai=bad;assert.throws(()=>validateBattle(b));}
 const b=battle();b.factions[1]!.aiLastUpgradeAt=1;assert.throws(()=>validateBattle(b));
 assert.throws(()=>createBattle('L01',{id:'bad',ai:{version:1,difficulty:'beginner'}}));
});
test('formal session snapshots selected difficulty and reload preserves battle behaviour',async()=>{
 const data=new Map<string,string>(),options={storage:{async read(k:string){return data.get(k)??null;},async write(k:string,v:string){data.set(k,v);},async remove(k:string){data.delete(k);}},now:()=>Date.parse('2026-12-03T12:00:00+08:00'),random:()=>.3,notify:()=>{},events:()=>{}};
 const s=new GameSession(options);await s.load();s.profile!.firstDragCompleted=true;s.profile!.tutorialFirstWins=['L01'];s.profile!.unlockedCardIds=['farming','logistics','fortification'];
 s.selectDifficulty('normal');assert.ok(await s.startFormal());assert.equal(s.match!.battle.ai!.difficulty,'normal');s.selectDifficulty('beginner');assert.equal(s.aiDifficulty,'normal');
 const restored=new GameSession(options);await restored.load();assert.equal(restored.match!.battle.ai!.difficulty,'normal');assert.equal(restored.aiDifficulty,'normal');validateBattle(restored.match!.battle);
});
test('actual attack selection favours an accessible leader over a weak last city',()=>{
 const b=battle('normal');b.gameMs=90000;
 for(const f of b.factions)for(const key of Object.keys(f.orders!.readyAt))f.orders!.readyAt[key as keyof typeof f.orders.readyAt]=120000;
 for(const c of b.camps){c.owner='E2';c.garrison=5;c.nextShotAtMs=null;c.ability='grain';}
 const source=b.camps.find(c=>c.id==='A01-E1')!;source.owner='E1';source.tier=3;source.garrison=100;
 const weak=b.camps.find(c=>c.id==='A01-N4')!;weak.owner='P';b.camps.find(c=>c.id==='A01-P1')!.owner='E3';
 const before=JSON.stringify(b),action=chooseAiAction(b,'E1');assert.equal(action?.kind,'dispatch');assert.equal(action?.targetId,'A01-N3');assert.equal(JSON.stringify(b),before);
});
test('opening expansion limits do not suppress urgent supply defence',()=>{
 const b=battle();advanceSimulation(b,13000);const target=b.camps.find(c=>c.owner==='E1')!;
 target.garrison=1;const enemy=b.camps.find(c=>c.owner==='P')!;enemy.x=target.x;enemy.y=target.y+10;
 b.armies.push({id:'defence-probe',faction:'P',sourceId:enemy.id,targetId:target.id,troopType:'infantry',initialCount:5,remainingCount:5,from:{x:enemy.x,y:enemy.y},to:{x:target.x,y:target.y},departedAtMs:b.gameMs,arrivalAtMs:b.gameMs+1000,speed:24,volleyState:null,volleyCheckAtMs:null,volleySkipReason:null});
 const action=chooseAiAction(b,'E1');assert.equal(action?.kind,'card');assert.equal(action&&'cardId'in action?action.cardId:null,'supply');
});
for(const template of ['pass','poisson'] as const)test(`${template}: policy runs and saves on other formal maps`,()=>{
 const b=createBattle(template==='pass'?'A02':'A03',{id:template,ruleRevision:'1.8',firstDragCompleted:true,topology:{version:1,template,seed:123},ai:{version:1,difficulty:'beginner'}});
 for(let at=5000;at<=90000&&b.status==='running';at+=5000){advanceSimulation(b,at);validateBattle(b);}
 assert.ok(b.gameMs>0);
});
test('failed formal save does not create an AI match or change selected difficulty',async()=>{
 let fail=false;const data=new Map<string,string>();const s=new GameSession({storage:{async read(k){return data.get(k)??null;},async write(k,v){if(fail)throw Error('write failed');data.set(k,v);},async remove(k){data.delete(k);}},now:()=>Date.parse('2026-12-03T12:00:00+08:00'),random:()=>.3,notify:()=>{},events:()=>{}});
 await s.load();s.profile!.firstDragCompleted=true;s.profile!.tutorialFirstWins=['L01'];s.profile!.unlockedCardIds=['farming','logistics','fortification'];
 s.selectDifficulty('normal');s.selectDifficulty('unknown' as never);assert.equal(s.aiDifficulty,'normal');fail=true;
 assert.equal(await s.startFormal(),false);assert.equal(s.match,null);assert.ok(s.error);assert.equal(s.aiDifficulty,'normal');
});

for(const [difficulty,first,interval] of [['beginner',[5000,5500,6000],7000],['normal',[3000,3700,4400],3500],['elite',[1500,2200,2900],3200]] as const)
test(difficulty+' opens on the precise stagger without waiting for a second decision',()=>{
 const b=createBattle('A01',{id:'wake',ai:{version:2,difficulty}});
 const sides=b.factions.filter(f=>f.id!=='P');
 assert.deepEqual(sides.map(f=>f.nextAiAtMs),first);
 const events=advanceSimulation(b,first[2]);
 assert.deepEqual(sides.map(f=>f.nextAiAtMs),first.map(t=>t+interval));
 if(difficulty!=='beginner')assert.deepEqual(sides.map(f=>events.find(e=>e.faction===f.id&&['card','dispatch'].includes(e.type))?.atMs),first);
});
