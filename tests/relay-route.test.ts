import {loadFourSideProfile} from './four-side-fixture.ts';
import {preset} from '../src/core/conquest.ts';
import {BASE_ACTIVE_IDS} from '../src/core/config.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createBattle, applyBattleAction, advanceBattle} from '../src/core/battle.ts';
import { weaponOf, weaponInterval } from '../src/core/city-abilities.ts';
import { validateBattle } from '../src/app/validation.ts';
import { GameSession } from '../src/app/session.ts';
import { GameView } from '../src/render/game.ts';
import { canvasRecorder } from './canvas-recorder.ts';
const A='A01-P1',B='A01-N4',C='A01-E1';
function fixture(){
  const b=createBattle('A01',{strategyLoadout:BASE_ACTIVE_IDS,id:'relay',topology:preset('radial'),ruleRevision:'1.8'});
  const source=b.camps.find(c=>c.id===A)!,via=b.camps.find(c=>c.id===B)!;source.garrison=48;via.owner='P';via.garrison=10;
  const weapon=weaponOf(b,via);via.nextShotAtMs=weapon?weaponInterval(weapon,via.tier):null;
  for(const f of b.factions)f.nextAiAtMs=240001;
  // Suppress hostile fire, so comparison isolates arrival and dispatch semantics.
  for(const c of b.camps)if(c.owner&&c.owner!=='P')c.feintUntil=200000;
  return b;
}
const order={kind:'dispatch',faction:'P',sequence:1,sourceId:A,targetId:B,relayTargetId:C} as const;
for(const march of [false,true])test(`one-shot relay matches two real manual dispatches, first-leg march=${march}`,()=>{
  const b=fixture();assert.ok(applyBattleAction(b,{...order,march}).ok);assert.equal(b.armies[0]!.initialCount,24);assert.equal(b.camps.find(c=>c.id===A)!.garrison,24);
  const manual=structuredClone(b);delete manual.armies[0]!.relayTargetId;
  const at=b.armies[0]!.arrivalAtMs;advanceBattle(manual,at);const expected=Math.floor(manual.camps.find(c=>c.id===B)!.garrison/2);
  assert.ok(applyBattleAction(manual,{kind:'dispatch',faction:'P',sequence:2,sourceId:B,targetId:C}).ok);
  const events=advanceBattle(b,at);assert.deepEqual(b,manual);assert.equal(b.armies[0]!.initialCount,expected);assert.equal(b.armies[0]!.relayTargetId,undefined);
  assert.equal(events.filter(e=>e.type==='dispatch').length,1);assert.equal(advanceBattle(b,at).length,0);validateBattle(b);
});
test('invalid routes and duplicate intermediate reservations reject without changing armies, inventory or sequence',()=>{
  for(const variant of [{targetId:C},{relayTargetId:A},{relayTargetId:B},{relayTargetId:'missing'},{relayTargetId:'A01-E3'}]){
    const b=fixture(),before=structuredClone(b);assert.equal(applyBattleAction(b,{...order,...variant}).ok,false);assert.deepEqual(b,before);
  }
  const b=fixture();assert.ok(applyBattleAction(b,order).ok);const before=structuredClone(b);assert.equal(applyBattleAction(b,{...order,sequence:2}).ok,false);assert.deepEqual(b,before);
  b.armies[0]!.relayTargetId='missing';assert.throws(()=>validateBattle(b),/续派路线/);
});
test('explicit cancel and successful manual redispatch cancel only pending orders; invalid redispatch leaves them intact',()=>{
  for(const targetId of [A,B]){const b=fixture();applyBattleAction(b,order);assert.ok(applyBattleAction(b,{kind:'cancel-relay',faction:'P',sequence:2,targetId}).ok);const at=b.armies[0]!.arrivalAtMs;assert.ok(!advanceBattle(b,at).some(e=>e.type==='dispatch'));}
  const b=fixture();applyBattleAction(b,order);assert.equal(applyBattleAction(b,{kind:'dispatch',faction:'P',sequence:2,sourceId:B,targetId:'A01-E3'}).ok,false);assert.equal(b.armies[0]!.relayTargetId,C);
  assert.ok(applyBattleAction(b,{kind:'dispatch',faction:'P',sequence:3,sourceId:B,targetId:C}).ok);assert.equal(b.armies.find(a=>a.sourceId===A)!.relayTargetId,undefined);
});
test('intermediate capture cancels a queued relay permanently, even after recapture',()=>{
  const b=fixture();applyBattleAction(b,order);const at=b.armies[0]!.arrivalAtMs;
  const enemy=b.camps.find(c=>c.id===C)!;enemy.garrison=90;b.camps.find(c=>c.id===B)!.garrison=0;
  assert.ok(applyBattleAction(b,{kind:'dispatch',faction:'E1',sequence:1,sourceId:C,targetId:B}).ok);
  b.armies.find(a=>a.faction==='E1')!.arrivalAtMs=1;advanceBattle(b,1);
  assert.equal(b.camps.find(c=>c.id===B)!.owner,'E1');assert.equal(b.armies.find(a=>a.sourceId===A)!.relayTargetId,undefined);
  b.camps.find(c=>c.id===B)!.owner='P';assert.ok(!advanceBattle(b,at).some(e=>e.type==='dispatch'));
});
test('first-army destruction, insufficient survivors  never produce a delayed extra order',()=>{
  const lost=fixture();applyBattleAction(lost,order);lost.armies=[];assert.ok(!advanceBattle(lost,10000).some(e=>e.type==='dispatch'));
  const weak=fixture();applyBattleAction(weak,order);weak.armies[0]!.remainingCount=1;const via=weak.camps.find(c=>c.id===B)!;via.garrison=0;via.feintUntil=200000;assert.ok(!advanceBattle(weak,weak.armies[0]!.arrivalAtMs).some(e=>e.type==='dispatch'));
});

async function sessionFixture(){
  const data=new Map<string,string>();let fail=false;const now=1796263200000;
  const make=()=>new GameSession({storage:{async read(k){return data.get(k)??null;},async write(k,v){if(fail)throw Error('injected write failure');data.set(k,v);},async remove(k){data.delete(k);}},now:()=>now,random:()=>.694,notify:()=>{},events:()=>{}});
  const s=make();await loadFourSideProfile(s);for(const id of BASE_ACTIVE_IDS)s.profile!.strategies[id].charges=2;await s.startFormal();
  const b=fixture();b.id=s.match!.battle.id;b.aiStage=3;s.profile!.activeMatch!.battle=b;return {s,make,data,fail:(v:boolean)=>{fail=v;}};
}
async function idle(s:GameSession){while(s.busy)await new Promise(r=>setImmediate(r));}
test('queued relay survives pause/reload, does not run offline, and next manual action uses the current sequence',async()=>{
  const h=await sessionFixture(),s=h.s;assert.ok(await s.action({kind:'dispatch',sourceId:A,targetId:B,relayTargetId:C}));await s.pause();
  const restored=h.make();await restored.load();assert.equal(restored.page,'pause');const before=JSON.stringify(restored.match!.battle);restored.tick(250);assert.equal(JSON.stringify(restored.match!.battle),before);
  await restored.resume();const at=restored.match!.battle.armies[0]!.arrivalAtMs;
  while(restored.match!.battle.gameMs<at){restored.tick(Math.min(250,at-restored.match!.battle.gameMs));await idle(restored);}
  assert.equal(restored.match!.battle.armies[0]!.sourceId,B);assert.equal(restored.match!.battle.armies[0]!.relayTargetId,undefined);
  assert.ok(await restored.action({kind:'dispatch',sourceId:A,targetId:B}));await restored.pause();const saved=JSON.stringify(restored.match!.battle);const again=h.make();await again.load();assert.equal(JSON.stringify(again.match!.battle),saved);
});
test('failed initial save cannot leak a route or first-leg troop deduction',async()=>{
  const h=await sessionFixture(),before=structuredClone(h.s.match!.battle);h.fail(true);assert.equal(await h.s.action({kind:'dispatch',sourceId:A,targetId:B,relayTargetId:C}),false);before.status='paused';assert.deepEqual(h.s.match!.battle,before);
});
for(const [width,height]of [[280,508],[320,568],[375,812],[430,932]])test(`relay gesture ${width}: dwell required, two-stage release, explicit cancellation`,async()=>{
  const h=await sessionFixture(),d=canvasRecorder(),v=new GameView(d.ctx,h.s);v.viewport={width:width!,height:height!,top:16,bottom:12};v.draw(0);
  const point=(id:string)=>(v as unknown as {point(c:unknown):{x:number;y:number}}).point(h.s.match!.battle.camps.find(c=>c.id===id)!);
  const a=point(A),b=point(B),c=point(C);
  v.down(1,a.x,a.y);v.move(1,b.x,b.y);v.draw(219);assert.equal((v as any).gesture.relayVia,undefined);v.draw(220);assert.equal((v as any).gesture.relayVia,B);
  v.move(1,c.x,c.y);v.draw(360);assert.ok(d.texts.some(t=>t.text.includes('中转已选')));v.up(1,c.x,c.y);v.up(1,c.x,c.y);await idle(h.s);
  assert.equal(h.s.match!.battle.armies.length,1);assert.equal(h.s.match!.battle.armies[0]!.relayTargetId,C);
  v.draw(380);v.down(1,a.x,a.y);v.move(1,b.x,b.y);v.draw(390);
  assert.ok(d.texts.some(t=>t.text.includes('出兵将取消原续派')));v.cancel();
  assert.equal(h.s.match!.battle.armies[0]!.relayTargetId,C);
  v.draw(400);v.down(2,b.x,b.y);v.up(2,b.x,b.y);v.draw(401);const cancel=v.regions.find(r=>r.id===`relay-mark-${B}`);assert.ok(cancel);assert.ok(cancel.x>=0&&cancel.y+cancel.h<=height!-12);cancel.run();await idle(h.s);assert.equal(h.s.match!.battle.armies[0]!.relayTargetId,undefined);
});
for(const ending of ['cancel','back','blank','pause','via-lost'] as const)test(`uncommitted gesture ${ending} sends no troops or route`,async()=>{
  const h=await sessionFixture(),d=canvasRecorder(),v=new GameView(d.ctx,h.s);v.viewport={width:375,height:812,top:16,bottom:12};v.draw(0);
  const point=(id:string)=>(v as any).point(h.s.match!.battle.camps.find(c=>c.id===id));const a=point(A),b=point(B),c=point(C);
  v.down(1,a.x,a.y);v.move(1,b.x,b.y);v.draw(350);
  if(ending==='cancel')v.cancel();else if(ending==='pause'){await h.s.pause();v.draw(400);}else if(ending==='via-lost'){h.s.match!.battle.camps.find(c=>c.id===B)!.owner='E1';v.draw(400);v.draw(401);assert.ok(d.texts.some(t=>t.text.includes('中转城易主')));}
  const end=ending==='back'?a:ending==='blank'?{x:1,y:300}:c;v.up(1,end.x,end.y);await idle(h.s);assert.equal(h.s.match!.battle.armies.length,0);
});

test('same-tick hostile arrival resolves before relay; surviving garrison is halved and loss aborts',()=>{
  for(const attackers of [5,100]){
    const b=fixture();applyBattleAction(b,order);const at=b.armies[0]!.arrivalAtMs,enemy=b.camps.find(c=>c.id===C)!;enemy.garrison=200;
    assert.ok(applyBattleAction(b,{kind:'dispatch',faction:'E1',sequence:1,sourceId:C,targetId:B}).ok);const army=b.armies.find(a=>a.faction==='E1')!;army.arrivalAtMs=at;army.remainingCount=attackers;
    const manual=structuredClone(b);delete manual.armies.find(a=>a.faction==='P')!.relayTargetId;advanceBattle(manual,at);
    const via=manual.camps.find(c=>c.id===B)!,expected=via.owner==='P'?Math.floor(via.garrison/2):0;
    const events=advanceBattle(b,at),sent=events.find(e=>e.type==='dispatch'&&e.sourceId===B);
    assert.equal(sent?.amount??0,expected);if(sent)assert.ok(events.findIndex(e=>e.type==='arrival')<events.indexOf(sent));
  }
});
test('release on the armed intermediate remains a single ordinary dispatch; secondary pointers do not commit',async()=>{
  const h=await sessionFixture(),d=canvasRecorder(),v=new GameView(d.ctx,h.s);v.viewport={width:320,height:568,top:16,bottom:12};v.draw(0);
  const p=(id:string)=>(v as any).point(h.s.match!.battle.camps.find(c=>c.id===id)),a=p(A),b=p(B),c=p(C);
  v.down(1,a.x,a.y);v.move(1,b.x,b.y);v.draw(350);v.down(2,c.x,c.y);v.up(2,c.x,c.y);assert.equal(h.s.match!.battle.armies.length,0);
  v.up(1,b.x,b.y);await idle(h.s);assert.equal(h.s.match!.battle.armies.length,1);assert.equal(h.s.match!.battle.armies[0]!.relayTargetId,undefined);
});

for(const swipe of [false,true])test('direct long drag sends only the original column, passing over a friendly city='+swipe,async()=>{
  const h=await sessionFixture(),d=canvasRecorder(),v=new GameView(d.ctx,h.s);
  v.viewport={width:390,height:844,top:16,bottom:12};v.draw(0);
  const point=(id:string)=>(v as any).point(h.s.match!.battle.camps.find(c=>c.id===id));
  const a=point(A),b=point(B),c=point(C);
  v.down(1,a.x,a.y);
  if(swipe){v.move(1,b.x,b.y);v.draw(90);}
  v.move(1,c.x,c.y);v.draw(140);
  assert.ok(d.texts.some(t=>t.text.includes('全程')&&t.text.includes('出 24')));
  v.up(1,c.x,c.y);await idle(h.s);
  const battle=h.s.match!.battle;
  assert.equal(battle.armies.length,1);
  assert.equal(battle.armies[0]!.relayTargetId,undefined);
  assert.deepEqual(battle.armies[0]!.route?.ids,[A,B,C]);
  assert.equal(battle.camps.find(c=>c.id===B)!.garrison,10);
  advanceBattle(battle,battle.armies[0]!.arrivalAtMs);
  await h.s.pause();
  const restored=h.make();await restored.load();
  assert.equal(restored.page,'pause');
  assert.deepEqual(restored.match!.battle.armies,battle.armies);
  assert.equal(battle.armies[0]!.targetId,C);
});
