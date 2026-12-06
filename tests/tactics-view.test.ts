import test from 'node:test';
import assert from 'node:assert/strict';
import { GameSession } from '../src/app/session.ts';
import { GameView } from '../src/render/game.ts';
import { CARD_IDS } from '../src/core/progress.ts';
import { applyBattleAction, factionOf } from '../src/core/battle.ts';
import { ALL_ACTIVE_IDS, TACTICS } from '../src/core/tactics.ts';
import { CARDS, PASSIVE_IDS } from '../src/core/progress.ts';

async function harness(width:number,height:number){
  let failWrites=false;const data=new Map<string,string>(),labels:string[]=[];
  const ctx=new Proxy({} as Record<string,unknown>,{get(t,k){if(k in t)return t[String(k)];if(k==='measureText')return (s:string)=>({width:s.length*7});if(k==='fillText')return (s:string)=>labels.push(s);if(k==='createLinearGradient'||k==='createRadialGradient')return ()=>({addColorStop(){}});return ()=>{};},set(t,k,v){t[String(k)]=v;return true;}}) as unknown as CanvasRenderingContext2D;
  const s=new GameSession({storage:{async read(k){return data.get(k)??null;},async write(k,v){if(failWrites)throw new Error("test write failure");data.set(k,v);},async remove(k){data.delete(k);}},now:()=>1796263200000,random:()=>.3,notify:()=>{},events:()=>{}});
  await s.load();s.profile!.tutorialFirstWins=['L01','L02','L03'];s.profile!.unlockedCardIds=[...CARD_IDS];s.profile!.firstDragCompleted=true;
  const v=new GameView(ctx,s);v.viewport={width,height,top:44,bottom:24};let frame=0;
  const draw=()=>{labels.length=0;v.draw(++frame*30);};
  const tap=(id:string)=>{const r=v.regions.find(r=>r.id===id);assert.ok(r,`missing ${id}`);v.down(1,r.x+r.w/2,r.y+r.h/2);v.up(1,r.x+r.w/2,r.y+r.h/2);};
  return {s,v,draw,tap,labels,failWrites:()=>{failWrites=true;}};
}
async function idle(s:GameSession){while(s.busy)await new Promise(r=>setImmediate(r));}
for(const [width,height]of [[280,508],[320,568],[375,812],[430,932]])test(`open strategies view ${width}: six usable orders, direct departure, stale callbacks and cooling safe`,async()=>{
  const {s,v,draw,tap,labels}=await harness(width!,height!);s.page='home';draw();const old=v.regions.find(r=>r.id==='primary')!;tap('primary');old.run();await idle(s);draw();
  assert.equal(s.page,'battle');assert.equal(s.match!.battle.ruleRevision,'1.8');assert.equal(s.profile!.nextMatchSequence,2);
  assert.deepEqual(v.regions.filter(r=>r.id.startsWith('card-')).map(r=>r.id),ALL_ACTIVE_IDS.map(id=>`card-${id}`));
  assert.ok(!v.regions.some(r=>r.id==='orders-next'));
  for(const r of v.regions.filter(r=>r.id.startsWith('card-')))assert.ok(r.w>=44&&r.h>=44&&r.x>=0&&r.x+r.w<=width!&&r.y+r.h<=height!-24);
  assert.ok(!labels.includes('就绪'));
  tap('card-rampart');draw();assert.equal(v.card,'rampart');assert.ok(labels.includes('已选'));v.cancel();draw();
  const city=s.match!.battle.camps.find(c=>c.owner==='P')!;assert.equal(await s.action({kind:'card',cardId:'supply',targetId:city.id}),true);draw();assert.ok(labels.includes('28秒'));assert.ok(!labels.includes('就绪'));
  tap('card-supply');draw();assert.equal(v.card,null);assert.equal(factionOf(s.match!.battle,'P')!.orders!.readyAt.supply,28000);
});

for(const [width,height]of [[280,508],[320,568],[375,812],[430,932]])test(`open strategy catalogue ${width}: every card and current rule remain reachable without writes`,async()=>{
  const {s,v,draw,tap,labels}=await harness(width!,height!);s.page='library';draw();const before=JSON.stringify(s.profile);
  const seek=(id:string)=>{v.wheel(-10000);draw();for(let i=0;i<200&&!v.regions.some(r=>r.id===id);i++){v.wheel(12);draw();}assert.ok(v.regions.some(r=>r.id===id),id);};
  for(const id of [...ALL_ACTIVE_IDS,...PASSIVE_IDS]){
    seek(`library-${id}`);tap(`library-${id}`);draw();seek('library-detail');tap('library-detail');draw();
    assert.ok(labels.includes(CARDS[id].name));assert.ok(!labels.join('').includes('任选其二'));assert.ok(v.regions.some(r=>r.id==='card-sheet-done'));
    seek('card-rules');tap('card-rules');draw();
    if(CARDS[id].kind==='active'){assert.ok(labels.includes('六策皆备，可自由施用。'));assert.ok(labels.join('').includes(TACTICS[id as keyof typeof TACTICS].description));}
    tap('card-sheet-done');draw();assert.equal(s.page,'library');assert.equal(JSON.stringify(s.profile),before);
  }
});

test('arrow rain feedback displays actual capped casualties instead of its nominal damage',async()=>{
  for(const guard of [20,3]){
    const {s,v,draw,labels}=await harness(375,812);await s.startFormal();const b=s.match!.battle,target=b.camps.find(c=>c.id==='A01-N4')!;
    target.owner='E1';target.garrison=guard;target.nextShotAtMs=4800;draw();
    const r=applyBattleAction(b,{kind:'card',cardId:'barrage',targetId:target.id,faction:'P',sequence:1});assert.equal(r.ok,true);v.events(r.events);draw();
    assert.ok(labels.includes(`-${Math.min(6,guard)}`));assert.equal(target.garrison,Math.max(0,guard-6));
  }
});

async function battleHarness(){
  const h=await harness(375,812);await h.s.startFormal();h.draw();
  const point=(id:string)=>(h.v as unknown as {point(c:unknown):{x:number;y:number}}).point(h.s.match!.battle.camps.find(c=>c.id===id)!);
  const drag=(card:string,target:{x:number;y:number},move=true)=>{h.draw();const r=h.v.regions.find(r=>r.id===`card-${card}`)!;h.v.down(7,r.x+r.w/2,r.y+r.h/2);if(move)h.v.move(7,target.x,target.y);h.v.up(7,target.x,target.y);};
  return {...h,point,drag};
}
for(const card of ['mobilize','supply','feint','barrage','rampart'] as const)test(`drag ${card}: casts once without troop dispatch, even without move events`,async()=>{
  const h=await battleHarness(),b=h.s.match!.battle;
  const target=card==='feint'||card==='barrage'?b.camps.find(c=>c.id==='A01-N4')!:b.camps.find(c=>c.owner==='P')!;
  if(card==='feint'||card==='barrage'){target.owner='E1';target.garrison=20;target.nextShotAtMs=4800;}
  h.drag(card,h.point(target.id),false);assert.equal(h.v.card,null);await idle(h.s);h.draw();
  assert.equal(factionOf(h.s.match!.battle,'P')!.orders!.readyAt[card],TACTICS[card].cooldown);
  assert.equal(h.s.match!.battle.armies.length,0);assert.ok(!h.v.regions.some(r=>r.id==='card-hint'));
  h.v.up(7,...Object.values(h.point(target.id)) as [number,number]);await idle(h.s);
  assert.equal(factionOf(h.s.match!.battle,'P')!.orders!.readyAt[card],TACTICS[card].cooldown);
});
for(const mode of ['empty','enemy','full','cancel','second-pointer','march-drag'] as const)test(`strategy release ${mode}: clears selection and spends nothing`,async()=>{
  const h=await battleHarness(),b=h.s.match!.battle,city=b.camps.find(c=>c.owner==='P')!;
  if(mode==='full')city.garrison=999;
  const before=JSON.stringify(b);
  if(mode==='cancel'||mode==='second-pointer'){
    const r=h.v.regions.find(r=>r.id==='card-supply')!;h.v.down(1,r.x+r.w/2,r.y+r.h/2);const p=h.point(city.id);h.v.move(1,p.x,p.y);
    h.v.up(2,p.x,p.y);assert.equal(h.v.card,'supply');h.v.cancel(1);h.v.up(1,p.x,p.y);
  }else h.drag(mode==='march-drag'?'march':'supply',mode==='empty'?{x:2,y:180}:h.point(mode==='enemy'?b.camps.find(c=>c.owner==='E1')!.id:city.id));
  await idle(h.s);h.draw();assert.equal(h.v.card,null);assert.equal(JSON.stringify(h.s.match!.battle),before);assert.ok(!h.v.regions.some(r=>r.id==='card-hint'));
});
test('tap failure clears selection; subsequent upgrade and normal troop drag remain available',async()=>{
  const h=await battleHarness(),city=h.s.match!.battle.camps.find(c=>c.owner==='P')!;city.garrison=50;h.draw();
  h.tap('card-supply');h.draw();const p=h.point(city.id);h.v.down(1,p.x,p.y);h.v.up(1,p.x,p.y);await idle(h.s);h.draw();
  assert.equal(h.v.card,null);assert.ok(h.v.regions.some(r=>r.id===`upgrade-camp-${city.id}`));
  const t=h.point('A01-N4');h.v.down(1,p.x,p.y);h.v.move(1,t.x,t.y);h.v.up(1,t.x,t.y);await idle(h.s);
  assert.equal(h.s.match!.battle.armies.length,1);assert.equal(factionOf(h.s.match!.battle,'P')!.orders!.readyAt.march,0);
});
test('tap march then troop drag preserves accelerated dispatch and consumes its own cooldown',async()=>{
  const h=await battleHarness();h.tap('card-march');h.draw();const p=h.point('A01-P1'),t=h.point('A01-N4');
  h.v.down(1,p.x,p.y);h.v.up(1,t.x,t.y);await idle(h.s);assert.equal(h.v.card,null);
  assert.equal(h.s.match!.battle.armies.length,1);assert.equal(factionOf(h.s.match!.battle,'P')!.orders!.readyAt.march,22000);
});
for(const change of ['full','captured','cooling'] as const)test(`drag release rechecks target and availability after ${change}`,async()=>{
  const h=await battleHarness(),city=h.s.match!.battle.camps.find(c=>c.owner==='P')!,p=h.point(city.id),r=h.v.regions.find(r=>r.id==='card-supply')!;
  h.v.down(1,r.x+r.w/2,r.y+r.h/2);h.v.move(1,p.x,p.y);h.draw();assert.equal(h.v.card,'supply');
  if(change==='full')city.garrison=50;else if(change==='captured')city.owner='E1';else factionOf(h.s.match!.battle,'P')!.orders!.readyAt.supply=28000;
  const before=JSON.stringify(h.s.match!.battle);h.v.up(1,p.x,p.y);await idle(h.s);h.draw();
  assert.equal(h.v.card,null);assert.equal(JSON.stringify(h.s.match!.battle),before);assert.ok(!h.v.regions.some(r=>r.id==='card-hint'));
});
test('storage failure after release cannot leave a selected order or consume cooldown',async()=>{
  const h=await battleHarness();const before=structuredClone(h.s.match!.battle);before.status='paused';
  h.failWrites();h.drag('supply',h.point('A01-P1'));await idle(h.s);h.draw();
  assert.equal(h.v.card,null);assert.deepEqual(h.s.match!.battle,before);assert.ok(h.s.error);assert.ok(!h.v.regions.some(r=>r.id==='card-hint'));
});
