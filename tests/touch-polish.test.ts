import {loadFourSideProfile} from './four-side-fixture.ts';
import {BASE_ACTIVE_IDS} from '../src/core/config.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import {GameSession} from '../src/app/session.ts';
import {GameView} from '../src/render/game.ts';
import {factionOf} from '../src/core/battle.ts';
import {weaponOf,weaponInterval} from '../src/core/city-abilities.ts';
import {canvasRecorder} from './canvas-recorder.ts';

const A='A01-P1',B='A01-N4',C='A01-E1';
async function idle(s:GameSession){for(let i=0;i<100&&s.busy;i++)await new Promise(r=>setImmediate(r));assert.equal(s.busy,0);}
async function harness(width=375,height=812,bottom=34){
  const data=new Map<string,string>();let fail=false;
  const s=new GameSession({storage:{async read(k){return data.get(k)??null;},async write(k,v){if(fail)throw Error('injected save failure');data.set(k,v);},async remove(k){data.delete(k);}},now:()=>1796263200000,random:()=>.694,notify:()=>{},events:()=>{}});
  await loadFourSideProfile(s);for(const id of BASE_ACTIVE_IDS)s.profile!.strategies[id].charges=10;await s.startFormal();
  const d=canvasRecorder(),v=new GameView(d.ctx,s);v.viewport={width,height,top:44,bottom};
  const city=(id=A)=>s.match!.battle.camps.find(c=>c.id===id)!;
  const point=(id=A)=>(v as any).point(city(id)) as {x:number;y:number};
  const draw=(t:number)=>{d.texts.length=0;v.draw(t);};
  const tap=(id=A,t=0)=>{draw(t);const p=point(id);v.down(1,p.x,p.y);v.up(1,p.x,p.y);};
  const region=(id:string)=>{const r=v.regions.find(r=>r.id===id);assert.ok(r,id);return {x:r.x+r.w/2,y:r.y+r.h/2};};
  city().garrison=40;draw(0);
  return {s,v,d,city,point,draw,tap,region,fail:()=>{fail=true;}};
}

for(const [width,height]of [[280,508],[320,568],[375,812],[430,932]])test(`touch ${width}: single tap upgrades exactly once, safe strategy rack`,async()=>{
  const h=await harness(width,height);h.tap();h.draw(80);assert.equal(h.v.selected,null);
  assert.ok(!h.d.texts.some(t=>/保存中|双击|拖动己城派兵/.test(t.text)));await idle(h.s);assert.equal(h.city().tier,2);assert.equal(h.city().garrison,32);assert.equal(h.s.match!.battle.armies.length,0);
  h.v.up(1,h.point().x,h.point().y);await idle(h.s);assert.equal(h.city().garrison,32);
  h.draw(240);const cards=h.v.regions.filter(r=>r.id.startsWith('card-'));assert.ok(cards.length>=4&&cards.length<=5);
  for(const r of cards)assert.ok(r.w>=44&&r.h>=44&&r.y+r.h<=height!-34-8);
  const seen=new Set(cards.map(r=>r.id));h.v.wheel(240);h.draw(250);for(const r of h.v.regions)if(r.id.startsWith('card-'))seen.add(r.id);assert.equal(seen.size,6);
});
test('an ability badge allows a tap but cancels upgrade after a short swipe',async()=>{
  for(const offset of [0,6,9,11]){
    const h=await harness(),p=h.region('ability-'+A);
    h.v.down(1,p.x,p.y);h.v.move(1,p.x+offset,p.y);
    h.v.up(1,p.x,p.y);await idle(h.s);
    assert.deepEqual([h.city().tier,h.city().garrison],offset<9?[2,32]:[1,40]);
    assert.equal(h.s.match!.battle.armies.length,0);
  }
});
test('short swipes cannot spend troops even when they return to the same city',async()=>{
  for(const offset of [6,9,11]){
    const h=await harness(),p=h.point();
    h.v.down(1,p.x,p.y);
    if(offset===9)h.v.move(1,p.x+offset,p.y);
    h.v.up(1,offset===9?p.x:p.x+offset,p.y);await idle(h.s);
    assert.equal(h.city().tier,offset===6?2:1);
    assert.equal(h.s.match!.battle.armies.length,0);
  }
});
for(const duration of [349,350,4200])test(`stationary press for ${duration} ms separates upgrade from inspection`,async()=>{
  const h=await harness(),p=h.point(),q=h.point(B);
  h.v.down(1,p.x,p.y);h.draw(duration);
  const held=duration>=350;
  assert.equal(h.v.selected,held?A:null);
  if(held)h.v.move(1,q.x,q.y);
  h.v.up(1,held?q.x:p.x,held?q.y:p.y);await idle(h.s);
  assert.deepEqual([h.city().tier,h.city().garrison,h.s.match!.battle.armies.length],held?[1,40,0]:[2,32,0]);
});
for(const mode of ['drag','cancel','other-city','owner','tier','threshold','newly-ready','viewport','page'] as const)test(`tap interrupted by ${mode} never upgrades`,async()=>{
  const h=await harness(),p=h.point();
  if(mode==='newly-ready')h.city().garrison=24;
  h.v.down(1,p.x,p.y);
  if(mode==='drag')h.v.move(1,p.x+15,p.y);
  if(mode==='cancel')h.v.cancel();
  if(mode==='other-city'){h.v.cancel();h.tap(B,100);assert.equal(h.v.selected,null);}
  if(mode==='owner')h.city().owner='E1';
  if(mode==='tier')h.city().tier=2;
  if(mode==='threshold')h.city().garrison=24;
  if(mode==='newly-ready')h.city().garrison=25;
  if(mode==='viewport')h.v.viewport={...h.v.viewport};
  if(mode==='page'){h.s.page='pause';h.draw(110);h.s.page='battle';h.draw(120);}
  const before=structuredClone(h.s.match!.battle);h.v.up(1,p.x,p.y);await idle(h.s);
  assert.deepEqual(h.s.match!.battle,before);
});
test('a drag without intermediate moves sends half instead of upgrading',async()=>{
  const h=await harness(),p=h.point(),q=h.point(B);
  h.v.down(1,p.x,p.y);h.v.up(1,q.x,q.y);await idle(h.s);
  assert.equal(h.city().tier,1);assert.equal(h.city().garrison,20);assert.equal(h.s.match!.battle.armies.length,1);
});
test('single tap saves atomically and failed save leaves tier and soldiers unchanged',async()=>{
  const h=await harness();h.fail();h.tap(A,150);await idle(h.s);
  assert.equal(h.city().tier,1);assert.equal(h.city().garrison,40);assert.equal(h.s.match!.battle.status,'paused');
});
test('a second finger cannot complete the first finger tap',async()=>{
  const h=await harness(),p=h.point();h.v.down(1,p.x,p.y);h.v.up(2,p.x,p.y);await idle(h.s);
  assert.equal(h.city().tier,1);h.v.cancel(1);h.v.up(1,p.x,p.y);await idle(h.s);assert.equal(h.city().tier,1);
});
for(const drag of [true,false])test(`casting on an eligible city takes precedence over upgrades (drag=${drag})`,async()=>{
  const h=await harness();h.v.wheel(200);h.draw(0);const r=h.region('card-rampart'),p=h.point();
  h.v.down(1,r.x,r.y);
  if(!drag){h.v.up(1,r.x,r.y);h.draw(100);h.v.down(1,p.x,p.y);h.draw(500);assert.equal(h.v.selected,null);}
  h.v.up(1,p.x,p.y);await idle(h.s);
  assert.equal(h.city().tier,1);assert.equal(h.city().garrison,40);assert.equal(h.s.match!.battle.armies.length,0);assert.ok(factionOf(h.s.match!.battle,'P')!.orders!.readyAt.rampart>0);
});
test('accessible strategy buttons close inspection and restore single taps when toggled off',async()=>{
  const h=await harness(),p=h.point();h.v.down(1,p.x,p.y);h.draw(350);h.v.up(1,p.x,p.y);assert.equal(h.v.selected,A);
  h.v.regions.find(r=>r.id==='card-march')!.run();assert.equal(h.v.card,'march');assert.equal(h.v.selected,null);
  h.draw(400);h.v.regions.find(r=>r.id==='card-march')!.run();
  assert.equal(h.v.card,null);h.tap(A,500);await idle(h.s);assert.equal(h.city().tier,2);
});
test('a card cooling at touch start cannot become armed halfway through a drag',async()=>{
  const h=await harness(),actor=factionOf(h.s.match!.battle,'P')!;actor.orders!.readyAt.rampart=1000;h.v.wheel(200);h.draw(0);
  const r=h.region('card-rampart'),p=h.point();h.v.down(1,r.x,r.y);h.s.match!.battle.gameMs=1000;
  const before=structuredClone(h.s.match!.battle);h.v.up(1,p.x,p.y);await idle(h.s);assert.deepEqual(h.s.match!.battle,before);assert.equal(h.v.card,null);
});
for(const [width,height]of [[280,508],[320,568],[375,812],[430,932]])for(const mode of ['cancel','overwrite'] as const)test(`relay marker ${width} supports ${mode} without upgrade conflicts`,async()=>{
  const h=await harness(width,height);h.city(B).owner='P';h.city(B).garrison=40;
  const weapon=weaponOf(h.s.match!.battle,h.city(B));h.city(B).nextShotAtMs=weapon?weaponInterval(weapon,1):null;
  assert.ok(await h.s.action({kind:'dispatch',sourceId:A,targetId:B,relayTargetId:C}));h.draw(0);
  assert.ok(h.d.texts.some(t=>t.text==='续派 ×'));
  const mark=h.v.regions.find(r=>r.id===`relay-mark-${B}`)!;
  for(const card of h.v.regions.filter(r=>r.id.startsWith('card-')))assert.ok(mark.y+mark.h<=card.y||mark.x+mark.w<=card.x||card.x+card.w<=mark.x,'relay touch target must not overlap a strategy card');
  const r=h.region(`relay-mark-${B}`);h.v.down(1,r.x,r.y);
  if(mode==='cancel'){
    assert.deepEqual([mark.w,mark.h],[54,24]);h.v.up(1,r.x,r.y);
  }else{const q=h.point(C);h.v.up(1,q.x,q.y);}
  await idle(h.s);h.draw(100);
  assert.equal(h.city(B).tier,1);assert.equal(h.s.match!.battle.armies.find(a=>a.sourceId===A)!.relayTargetId,undefined);
  assert.equal(h.s.match!.battle.armies.filter(a=>a.sourceId===B).length,mode==='overwrite'?1:0);
  assert.ok(!h.v.regions.some(r=>r.id.startsWith('relay-mark-')));
});
test('relay dwell resets when leaving B and cannot arm on a quick return',async()=>{
  const h=await harness();h.city(B).owner='P';h.draw(0);const a=h.point(),b=h.point(B),c=h.point(C);
  h.v.down(1,a.x,a.y);h.v.move(1,b.x,b.y);h.draw(180);h.v.move(1,1,300);h.draw(200);h.v.move(1,b.x,b.y);h.draw(419);
  assert.equal((h.v as any).gesture.relayVia,undefined);
  const before=h.city(B).garrison;
  h.v.up(1,c.x,c.y);await idle(h.s);
  const armies=h.s.match!.battle.armies;
  assert.equal(armies.length,1);
  assert.equal(armies[0]!.relayTargetId,undefined);
  assert.deepEqual(armies[0]!.route?.ids,[A,B,C]);
  assert.equal(h.city(B).garrison,before);
});
