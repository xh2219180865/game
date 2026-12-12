import test from 'node:test';
import assert from 'node:assert/strict';
import {createBattle,applyBattleAction,advanceBattle,factionOf} from '../src/core/battle.ts';
import {advanceSimulation} from '../src/core/ai.ts';
import {ENGAGEMENT_V1} from '../src/core/config.ts';
import {defendedDamage,weaponOf,weaponInterval} from '../src/core/city-abilities.ts';
import {ALL_ACTIVE_IDS,rewardCapture} from '../src/core/tactics.ts';
import {connected} from '../src/core/maps.ts';
import {validateBattle} from '../src/app/validation.ts';
import {GameSession} from '../src/app/session.ts';
import {parseCampaign,encodeCampaign,campaignFromBattle,sameCampaign} from '../src/core/campaign.ts';
import {CARD_IDS} from '../src/core/progress.ts';
import type {Battle,Camp,FactionId} from '../src/core/types.ts';
const fresh=(enabled=true)=>createBattle('A01',{id:'conquest',ruleRevision:'1.8',firstDragCompleted:true,topology:{version:1,template:'radial',seed:101},...(enabled?{engagementVersion:1}:{}),pace:{version:1,durationMs:180000},ai:{version:2,difficulty:'normal'}});
function assault(owner:FactionId|null=null,enabled=true,actor:FactionId='P'){
 const b=fresh(enabled),source=b.camps.find(c=>c.owner===actor)!,target=b.camps.find(c=>c.owner===null&&connected(b,source.id,c.id))!;
 source.garrison=50;target.owner=owner;target.garrison=0;const weapon=weaponOf(b,target);target.nextShotAtMs=owner&&weapon?weaponInterval(weapon,target.tier):null;
 const action=applyBattleAction(b,{kind:'dispatch',faction:actor,sequence:1,sourceId:source.id,targetId:target.id});assert.ok(action.ok);
 const at=b.armies[0]!.arrivalAtMs;return {b,source,target,at,f:factionOf(b,actor)!};
}
for(const owner of [null,'E1'] as const)for(const actor of ['P','E2'] as const)test(`${actor} capture of ${owner??'neutral'} refunds all cooling tactics once`,()=>{
 const {b,target,at,f}=assault(owner,true,actor);
 for(const id of ALL_ACTIVE_IDS)f.orders!.readyAt[id]=at+6000;f.orders!.readyAt.supply=at+2000;f.orders!.readyAt.march=0;
 const other=structuredClone(factionOf(b,'E3')!.orders),events=advanceBattle(b,at),capture=events.find(e=>e.type==='capture'&&e.targetId===target.id)!;
 assert.ok(capture);assert.equal(capture.faction,actor);assert.equal(capture.cooldownRefundMs,4000);
 for(const id of ALL_ACTIVE_IDS)assert.equal(f.orders!.readyAt[id],id==='march'?0:id==='supply'?at:at+2000);
 assert.deepEqual(factionOf(b,'E3')!.orders,other);const saved=structuredClone(b);assert.deepEqual(advanceBattle(b,at),[]);assert.deepEqual(b,saved);validateBattle(b);
});
test('friendly arrival, failed assault, old rules and a tied three-way attack never refund',()=>{
 const old=assault(null,false);old.f.orders!.readyAt.supply=old.at+10000;advanceBattle(old.b,old.at);assert.equal(old.f.orders!.readyAt.supply,old.at+10000);
 for(const mode of ['friendly','failed','contested'] as const){const h=assault();h.f.orders!.readyAt.supply=h.at+10000;
  if(mode==='friendly')h.target.owner='P';if(mode==='failed'){h.target.owner='E1';h.target.garrison=50;}
  if(mode==='contested')h.b.armies.push({...structuredClone(h.b.armies[0]!),id:'rival',faction:'E1',sourceId:h.b.camps.find(c=>c.owner==='E1')!.id});
  const events=advanceBattle(h.b,h.at);assert.ok(!events.some(e=>e.type==='capture'));assert.equal(h.f.orders!.readyAt.supply,h.at+10000);
 }
});
test('two simultaneous conquests stack, floor at current time and survive restore',()=>{
 const h=assault(),target=h.b.camps.find(c=>!c.owner&&c!==h.target&&connected(h.b,h.source.id,c.id))!;assert.ok(target);target.garrison=0;
 const first=h.b.armies[0]!;h.b.armies.push({...structuredClone(first),id:'second',targetId:target.id,to:{x:target.x,y:target.y}});
 h.f.orders!.readyAt.supply=h.at+10000;h.f.orders!.readyAt.barrage=h.at+6000;
 assert.equal(advanceBattle(h.b,h.at).filter(e=>e.type==='capture').length,2);assert.equal(h.f.orders!.readyAt.supply,h.at+2000);assert.equal(h.f.orders!.readyAt.barrage,h.at);
 const restored=JSON.parse(JSON.stringify(h.b)) as Battle;validateBattle(restored);assert.deepEqual(restored,h.b);
 const ready=factionOf(restored,'P')!.orders!.readyAt;rewardCapture(restored,factionOf(restored,'P')!);assert.equal(ready.barrage,h.at);assert.equal(ready.supply,h.at);
});
function guard():{b:Battle;c:Camp}{const b=fresh(),c=b.camps.find(c=>c.type==='fort')!;assert.ok(c);c.owner='P';c.garrison=40;c.ability='grain';c.nextShotAtMs=null;return {b,c};}
test('guard armour has exact split-hit accounting, multiplicative stacking, physical suppression and neutral/empty boundaries',()=>{
 const {b,c}=guard();assert.equal(ENGAGEMENT_V1.guardReductionPercent,10);assert.equal(defendedDamage(b,c,10),9);
 assert.equal(Array.from({length:10},()=>defendedDamage(b,c,1)).reduce((a,z)=>a+z,0),9);assert.equal(c.defenseCredit,0);
 c.ability='wood';assert.equal(defendedDamage(b,c,10),8);c.rampartUntil=6000;assert.equal(defendedDamage(b,c,10),5);
 c.feintUntil=6000;assert.equal(defendedDamage(b,c,10),6,'suppression weakens rampart and keeps guard identity');
 c.owner=null;assert.equal(defendedDamage(b,c,10),10);c.owner='P';c.garrison=0;assert.equal(defendedDamage(b,c,1),1,'an empty fort cannot defeat the last attacker through rounding');assert.equal(defendedDamage(b,c,10,10),7,'same-timestamp reinforcements can defend an initially empty fort');
 c.garrison=20;c.feintUntil=0;c.ability='grain';c.rampartUntil=0;delete b.engagementVersion;assert.equal(defendedDamage(b,c,10),10);
});
test('guard remainder survives rampart expiry and is cleared on capture; unknown versions are rejected',()=>{
 const {b,c}=guard();c.rampartUntil=1;defendedDamage(b,c,1);const rem=c.defenseCredit;advanceBattle(b,1);assert.equal(c.defenseCredit,rem);
 assert.throws(()=>createBattle('L01',{id:'bad',engagementVersion:1}));assert.throws(()=>createBattle('A01',{id:'bad',ruleRevision:'1.8',engagementVersion:2 as 1}));
 const saved=fresh();saved.engagementVersion=2 as 1;assert.throws(()=>validateBattle(saved));
 const h=assault('E1');h.target.defenseCredit=90;h.target.rampartUntil=h.at+10;h.target.garrison=0;advanceBattle(h.b,h.at);assert.equal(h.target.owner,'P');assert.equal(h.target.defenseCredit,0);assert.equal(h.target.rampartUntil,0);
});
test('new combat simulation is deterministic across frame partitions and a serialized checkpoint',()=>{
 const a=fresh(),b=structuredClone(a),c=structuredClone(a);
 const source=a.camps.find(c=>c.owner==='P')!,target=a.camps.find(c=>!c.owner&&connected(a,source.id,c.id))!;
 for(const battle of [a,b,c]){assert.ok(applyBattleAction(battle,{kind:'card',faction:'P',sequence:1,cardId:'rampart',targetId:source.id}).ok);assert.ok(applyBattleAction(battle,{kind:'dispatch',faction:'P',sequence:2,sourceId:source.id,targetId:target.id}).ok);}
 advanceSimulation(a,60000);for(let at=17;at<60000;at+=17)advanceSimulation(b,at);advanceSimulation(b,60000);
 advanceSimulation(c,30000);validateBattle(c);const resumed=JSON.parse(JSON.stringify(c)) as Battle;advanceSimulation(resumed,60000);assert.deepEqual(a,b);assert.deepEqual(a,resumed);validateBattle(a);
});
test('MD3 records tuning, MD1 and MD2 keep their own combat rules and fail closed on invalid versions',async()=>{
 const data=new Map<string,string>(),s=new GameSession({storage:{async read(k){return data.get(k)??null;},async write(k,v){data.set(k,v);},async remove(k){data.delete(k);}},now:()=>1796263200000,random:()=>.3,notify:()=>{},events:()=>{}});await s.load();s.profile!.tutorialFirstWins=['L01','L02','L03'];s.profile!.firstDragCompleted=true;s.profile!.unlockedCardIds=[...CARD_IDS];
 const code=s.preparationCode()!;assert.ok(code.startsWith('MD3.'));assert.equal(parseCampaign(code)!.engagementVersion,1);assert.equal(s.importCampaign(code),true);assert.ok(await s.startFormal());assert.equal(s.match!.battle.tuningVersion,1);assert.equal(s.match!.battle.engagementVersion,1);assert.deepEqual(campaignFromBattle(s.match!.battle),parseCampaign(code));
 const campaign=parseCampaign(code)!;delete campaign.tuningVersion;
 const md2=encodeCampaign(campaign);assert.ok(md2.startsWith('MD2.'));assert.equal(sameCampaign(campaign,s.match!.battle),false);
 await s.forfeit();assert.ok(s.importCampaign(md2));assert.ok(await s.startFormal());assert.equal(s.match!.battle.tuningVersion,undefined);assert.equal(s.match!.battle.engagementVersion,1);
 delete campaign.engagementVersion;const legacy=encodeCampaign(campaign);assert.ok(legacy.startsWith('MD1.'));assert.equal(sameCampaign(campaign,s.match!.battle),false);
 await s.forfeit();assert.ok(s.importCampaign(legacy));assert.ok(await s.startFormal());assert.equal(s.match!.battle.engagementVersion,undefined);await s.pause();await s.load();assert.equal(s.match!.battle.engagementVersion,undefined);
 assert.throws(()=>encodeCampaign({...campaign,engagementVersion:2 as 1}));assert.equal(parseCampaign(md2.replace('MD2.1.','MD2.2.')),null);assert.equal(parseCampaign(code.replace('MD3.1.','MD3.2.')),null);
});
