import test from 'node:test';
import assert from 'node:assert/strict';
import {GameSession} from '../src/app/session.ts';
import {GameView} from '../src/render/game.ts';
import {CARD_IDS} from '../src/core/progress.ts';
import {createBattle,applyBattleAction,factionOf} from '../src/core/battle.ts';
import {firstLessonCue} from '../src/render/lesson-guidance.ts';
import {weaponOf,weaponInterval} from '../src/core/city-abilities.ts';
import {canvasRecorder} from './canvas-recorder.ts';

const A='A01-P1',B='A01-N4',C='A01-E1';
async function idle(s:GameSession){for(let i=0;i<100&&s.busy;i++)await new Promise(r=>setImmediate(r));assert.equal(s.busy,0);}
async function harness(width=375,height=812,bottom=34){
  const data=new Map<string,string>();let fail=false;
  const s=new GameSession({storage:{async read(k){return data.get(k)??null;},async write(k,v){if(fail)throw Error('injected save failure');data.set(k,v);},async remove(k){data.delete(k);}},now:()=>1796263200000,random:()=>.3,notify:()=>{},events:()=>{}});
  await s.load();s.profile!.firstDragCompleted=true;s.profile!.tutorialFirstWins=['L01','L02','L03'];s.profile!.unlockedCardIds=[...CARD_IDS];await s.startFormal();
  const d=canvasRecorder(),v=new GameView(d.ctx,s);v.viewport={width,height,top:44,bottom};
  const city=(id=A)=>s.match!.battle.camps.find(c=>c.id===id)!;
  const point=(id=A)=>(v as any).point(city(id)) as {x:number;y:number};
  const draw=(t:number)=>{d.texts.length=0;v.draw(t);};
  const tap=(id=A,t=0)=>{draw(t);const p=point(id);v.down(1,p.x,p.y);v.up(1,p.x,p.y);};
  const region=(id:string)=>{const r=v.regions.find(r=>r.id===id);assert.ok(r,id);return {x:r.x+r.w/2,y:r.y+r.h/2};};
  city().garrison=40;draw(0);
  return {s,v,d,city,point,draw,tap,region,fail:()=>{fail=true;}};
}

for(const [width,height]of [[280,508],[320,568],[375,812],[430,932]])test(`touch ${width}: single tap queries, double tap upgrades exactly once, safe strategy rack`,async()=>{
  const h=await harness(width,height);h.tap();assert.equal(h.city().tier,1);assert.equal(h.v.selected,A);
  h.tap(A,200);await idle(h.s);assert.equal(h.city().tier,2);assert.equal(h.city().garrison,30);assert.equal(h.s.match!.battle.armies.length,0);
  h.v.up(1,h.point().x,h.point().y);await idle(h.s);assert.equal(h.city().garrison,30);
  h.draw(240);const cards=h.v.regions.filter(r=>r.id.startsWith('card-'));assert.equal(cards.length,6);
  for(const r of cards)assert.ok(r.w>=44&&r.h>=44&&r.y+r.h<=height!-34-17);
});
for(const gap of [320,321])test(`double tap window ${gap} ms uses the exact boundary`,async()=>{
  const h=await harness();h.tap();h.tap(A,gap);await idle(h.s);assert.equal(h.city().tier,gap===320?2:1);
});
for(const mode of ['drag','cancel','other-city','long-press','owner','tier','threshold','viewport','page','card'] as const)test(`double tap interrupted by ${mode} never upgrades`,async()=>{
  const h=await harness();h.tap();h.draw(100);const p=h.point();
  if(mode==='drag'){h.v.down(1,p.x,p.y);h.v.move(1,p.x+15,p.y);h.v.up(1,p.x,p.y);}
  if(mode==='cancel')h.v.cancel();
  if(mode==='other-city')h.tap(B,100);
  if(mode==='long-press'){h.v.down(1,p.x,p.y);h.draw(341);h.v.up(1,p.x,p.y);h.draw(350);}
  if(mode==='owner')h.city().owner='E1';
  if(mode==='tier')h.city().tier=2;
  if(mode==='threshold')h.city().garrison=29;
  if(mode==='viewport')h.v.viewport={...h.v.viewport};
  if(mode==='page'){h.s.page='pause';h.draw(110);h.s.page='battle';h.draw(120);}
  if(mode==='card'){const r=h.region('card-rampart');h.v.down(1,r.x,r.y);h.v.up(1,r.x,r.y);h.v.cancel();}
  const before=structuredClone(h.s.match!.battle);h.tap(A,mode==='long-press'?360:200);await idle(h.s);
  assert.deepEqual(h.s.match!.battle,before);
});
test('tap then drag sends half; dragging back does not become a double tap',async()=>{
  const h=await harness();h.tap();h.draw(100);const p=h.point(),q=h.point(B);
  h.v.down(1,p.x,p.y);h.v.up(1,q.x,q.y);await idle(h.s);
  assert.equal(h.city().tier,1);assert.equal(h.city().garrison,20);assert.equal(h.s.match!.battle.armies.length,1);
});
test('double tap saves atomically and failed save leaves tier and soldiers unchanged',async()=>{
  const h=await harness();h.tap();h.fail();h.tap(A,150);await idle(h.s);
  assert.equal(h.city().tier,1);assert.equal(h.city().garrison,40);assert.equal(h.s.match!.battle.status,'paused');
});
test('a second finger cannot complete the first finger tap',async()=>{
  const h=await harness();h.tap();h.draw(100);const p=h.point();h.v.down(1,p.x,p.y);h.v.up(2,p.x,p.y);await idle(h.s);assert.equal(h.city().tier,1);h.v.cancel(1);h.tap(A,200);await idle(h.s);assert.equal(h.city().tier,1);
});
test('strategy drag to an eligible city casts its order instead of upgrading or dispatching',async()=>{
  const h=await harness();h.tap();h.draw(150);const r=h.region('card-rampart'),p=h.point();
  h.v.down(1,r.x,r.y);h.v.up(1,p.x,p.y);await idle(h.s);
  assert.equal(h.city().tier,1);assert.equal(h.city().garrison,40);assert.equal(h.s.match!.battle.armies.length,0);assert.ok(factionOf(h.s.match!.battle,'P')!.orders!.readyAt.rampart>0);
  h.tap(A,250);await idle(h.s);assert.equal(h.city().tier,1);
});
test('accessible strategy buttons also clear a preceding city tap when toggled off',async()=>{
  const h=await harness();h.tap();h.draw(50);h.v.regions.find(r=>r.id==='card-march')!.run();assert.equal(h.v.card,'march');
  h.draw(100);h.v.regions.find(r=>r.id==='card-march')!.run();
  assert.equal(h.v.card,null);h.tap(A,200);await idle(h.s);assert.equal(h.city().tier,1);
});
test('a card cooling at touch start cannot become armed halfway through a drag',async()=>{
  const h=await harness(),actor=factionOf(h.s.match!.battle,'P')!;actor.orders!.readyAt.rampart=1000;h.draw(0);
  const r=h.region('card-rampart'),p=h.point();h.v.down(1,r.x,r.y);h.s.match!.battle.gameMs=1000;
  const before=structuredClone(h.s.match!.battle);h.v.up(1,p.x,p.y);await idle(h.s);assert.deepEqual(h.s.match!.battle,before);assert.equal(h.v.card,null);
});
for(const [width,height]of [[280,508],[320,568],[375,812],[430,932]])for(const mode of ['cancel','overwrite'] as const)test(`relay marker ${width} supports ${mode} without upgrade conflicts`,async()=>{
  const h=await harness(width,height);h.city(B).owner='P';h.city(B).garrison=40;
  const weapon=weaponOf(h.s.match!.battle,h.city(B));h.city(B).nextShotAtMs=weapon?weaponInterval(weapon,1):null;
  assert.ok(await h.s.action({kind:'dispatch',sourceId:A,targetId:B,relayTargetId:C}));h.draw(0);
  assert.ok(h.d.texts.some(t=>t.text==='已设续派 ›'));
  const mark=h.v.regions.find(r=>r.id===`relay-mark-${B}`)!;
  for(const card of h.v.regions.filter(r=>r.id.startsWith('card-')))assert.ok(mark.y+mark.h<=card.y||mark.x+mark.w<=card.x||card.x+card.w<=mark.x,'relay touch target must not overlap a strategy card');
  const r=h.region(`relay-mark-${B}`);h.v.down(1,r.x,r.y);
  if(mode==='cancel'){
    h.v.up(1,r.x,r.y);h.draw(50);const cancel=h.region('cancel-relay');h.v.down(1,cancel.x,cancel.y);h.v.up(1,cancel.x,cancel.y);
  }else{const q=h.point(C);h.v.up(1,q.x,q.y);}
  await idle(h.s);h.draw(100);
  assert.equal(h.city(B).tier,1);assert.equal(h.s.match!.battle.armies.find(a=>a.sourceId===A)!.relayTargetId,undefined);
  assert.equal(h.s.match!.battle.armies.filter(a=>a.sourceId===B).length,mode==='overwrite'?1:0);
  assert.ok(!h.v.regions.some(r=>r.id.startsWith('relay-mark-')));
});
test('relay dwell resets when leaving B and cannot arm on a quick return',async()=>{
  const h=await harness();h.city(B).owner='P';h.draw(0);const a=h.point(),b=h.point(B),c=h.point(C);
  h.v.down(1,a.x,a.y);h.v.move(1,b.x,b.y);h.draw(180);h.v.move(1,1,300);h.draw(200);h.v.move(1,b.x,b.y);h.draw(419);
  assert.equal((h.v as any).gesture.relayVia,undefined);h.v.up(1,c.x,c.y);await idle(h.s);assert.equal(h.s.match!.battle.armies.length,0);
});
test('L01 cues follow actual first dispatch, expansion, defence and finishing attack without changing battle state',()=>{
  const b=createBattle('L01',{id:'lesson',ruleRevision:'1.8'}),hint=()=>{const before=structuredClone(b),cue=firstLessonCue(b);assert.deepEqual(b,before);return cue!;};
  assert.match(hint().message,/出兵 12，留守 12/);
  assert.ok(applyBattleAction(b,{kind:'dispatch',faction:'P',sequence:1,sourceId:'L01-P1',targetId:'L01-N1'}).ok);assert.equal(hint().id,'march');
  b.camps[1]!.owner='P';assert.equal(hint().id,'expand');
  b.camps[2]!.garrison=20;assert.ok(applyBattleAction(b,{kind:'dispatch',faction:'E',sequence:1,sourceId:'L01-E1',targetId:'L01-N1'}).ok);assert.equal(hint().id,'defend');
  b.armies=[];b.camps[0]!.garrison=30;assert.equal(hint().id,'expand');assert.match(hint().message,/金环/);
  b.camps[1]!.garrison=24;b.camps[2]!.garrison=2;
  assert.equal(hint().id,'attack');assert.equal(hint().target,b.camps[2]);
  b.camps[1]!.owner='E';assert.equal(hint().id,'recover');
  b.camps[0]!.garrison=1;assert.equal(hint().id,'wait');
  for(const id of ['L02','L03','A01'] as const)assert.equal(firstLessonCue(createBattle(id,{id:'other'})),null);
});
test('L01 keeps teaching guidance without pausing or adding strategy controls',async()=>{
  const h=await harness(280,508);await h.s.start('L01');h.s.match!.battle.awaitingFirstDispatch=false;h.s.match!.battle.camps[1]!.owner='P';h.draw(0);
  assert.ok(h.d.texts.some(t=>t.text.includes('夺城成功')));assert.ok(!h.v.regions.some(r=>r.id.startsWith('card-')));
  h.s.match!.battle.gameMs=6001;h.draw(6001);assert.ok(h.d.texts.some(t=>t.text.includes('夺城成功')));assert.equal(h.s.match!.battle.status,'running');
});
