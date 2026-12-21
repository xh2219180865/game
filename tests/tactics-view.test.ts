import {loadFourSideProfile} from './four-side-fixture.ts';
import {BASE_ACTIVE_IDS} from '../src/core/config.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { GameSession } from '../src/app/session.ts';
import { canvasRecorder } from './canvas-recorder.ts';
import { badgeRadius } from '../src/render/plaque-material.ts';
import { COMBO_TAB_HEIGHT } from '../src/render/combo-cinematic.ts';
import { GameView } from '../src/render/game.ts';
import { advanceBattle, applyBattleAction, createBattle, factionOf } from '../src/core/battle.ts';
import { cardTargetPreview } from '../src/render/battle-presentation.ts';
import { ALL_ACTIVE_IDS, TACTICS } from '../src/core/tactics.ts';
import { CARDS } from '../src/core/progress.ts';

async function harness(width:number,height:number){
  let failWrites=false;const data=new Map<string,string>(),labels:string[]=[];
  const ctx=new Proxy({} as Record<string,unknown>,{get(t,k){if(k in t)return t[String(k)];if(k==='measureText')return (s:string)=>({width:s.length*7});if(k==='fillText')return (s:string)=>labels.push(s);if(k==='createLinearGradient'||k==='createRadialGradient')return ()=>({addColorStop(){}});return ()=>{};},set(t,k,v){t[String(k)]=v;return true;}}) as unknown as CanvasRenderingContext2D;
  const s=new GameSession({storage:{async read(k){return data.get(k)??null;},async write(k,v){if(failWrites)throw new Error("test write failure");data.set(k,v);},async remove(k){data.delete(k);}},now:()=>1796263200000,random:()=>.694,notify:()=>{},events:()=>{}});
  await loadFourSideProfile(s);for(const id of BASE_ACTIVE_IDS)s.profile!.strategies[id].charges=10;
  const v=new GameView(ctx,s);v.viewport={width,height,top:44,bottom:24};let frame=0;
  const draw=()=>{labels.length=0;v.draw(++frame*30);};
  const tap=(id:string)=>{const r=v.regions.find(r=>r.id===id);assert.ok(r,`missing ${id}`);v.down(1,r.x+r.w/2,r.y+r.h/2);v.up(1,r.x+r.w/2,r.y+r.h/2);};
  return {s,v,draw,tap,labels,failWrites:()=>{failWrites=true;}};
}
async function idle(s:GameSession){while(s.busy)await new Promise(r=>setImmediate(r));}
for(const revision of ['1.8'] as const)test(`selected ${revision} order eases up with its hit region at 390×844`,async()=>{
  const {s,v,draw,tap}=await harness(390,844);
  await s.startFormal();s.profile!.settings.reducedMotion=false;
  const b=createBattle('A01',{strategyLoadout:BASE_ACTIVE_IDS,id:'lift',ruleRevision:revision});
  s.match!.battle=b;draw();
  const find=()=>v.regions.find(r=>r.id==='card-march')!;
  const initial=find(),state=structuredClone(b);
  tap('card-march');assert.equal(v.card,'march');
  v.draw(110);assert.equal(find().y,initial.y,'wall time alone cannot lift the order while battle time is paused');
  b.gameMs=80;v.draw(140);assert.equal(initial.y-find().y,7);
  v.draw(170);assert.equal(initial.y-find().y,7,'both hit region and card freeze with the match');
  b.gameMs=160;v.draw(190);assert.equal(initial.y-find().y,8);
  const lifted=find();assert.equal(lifted.x,initial.x);assert.equal(lifted.h,initial.h);
  v.down(2,lifted.x+lifted.w/2,lifted.y+2);v.up(2,lifted.x+lifted.w/2,lifted.y+2);
  assert.equal(v.card,null);v.draw(220);assert.equal(find().y,initial.y);
  s.profile!.settings.reducedMotion=true;tap('card-march');v.draw(221);assert.equal(find().y,initial.y-8);
  assert.deepEqual(b,{...state,gameMs:160});
});

for(const [revision,cap] of [['1.8',10]] as const){
  test(`supply ${revision}: selection, target preview and execution share the same limit`,async()=>{
    const h=await harness(390,844);
    await h.s.startFormal();
    const b=createBattle('A01',{strategyLoadout:BASE_ACTIVE_IDS,id:'supply',ruleRevision:revision});
    h.s.match!.battle=b;
    h.draw();h.tap('card-supply');h.draw();
    assert.equal(h.v.card,'supply');assert.ok(h.labels.join('').includes(`最多+${cap}`));
    const city=b.camps.find(c=>c.owner==='P')!;
    for(const [count,expected] of [[20,cap],[48,2],[50,0]] as const){
      const copy=structuredClone(b),target=copy.camps.find(c=>c.id===city.id)!;target.garrison=count;
      const preview=cardTargetPreview(copy,'supply',target);
      assert.equal(preview.valid,expected>0);
      if(expected)assert.ok(preview.message.includes(`+${expected} 兵`));
      const before=JSON.stringify(copy);
      const result=applyBattleAction(copy,{kind:'card',cardId:'supply',targetId:city.id,faction:'P',sequence:1});
      assert.equal(result.ok,preview.valid);assert.equal(target.garrison,count+expected);
      if(!expected)assert.equal(JSON.stringify(copy),before);
    }
  });
}

test('arrow rain feedback displays actual capped casualties instead of its nominal damage',async()=>{
  for(const [guard,loss] of [[20,6],[3,3],[41,9]] as const){
    const {s,v,draw,labels}=await harness(375,812);await s.startFormal();const b=s.match!.battle,target=b.camps.find(c=>c.id==='A01-N4')!;
    target.owner='E1';target.garrison=guard;target.nextShotAtMs=4500;draw();
    const r=applyBattleAction(b,{kind:'card',cardId:'barrage',targetId:target.id,faction:'P',sequence:1});assert.equal(r.ok,true);v.events(r.events);draw();
    assert.equal(target.garrison,guard-loss);
    assert.equal(r.events.find(e=>e.type==='garrison-loss')?.amount,loss);
    b.gameMs=279;draw();assert.ok(!labels.includes(`-${loss}`));
    for(const t of [280,355,979]){b.gameMs=t;draw();assert.equal(labels.filter(value=>value===`-${loss}`).length,1);}
    b.gameMs=980;draw();assert.ok(!labels.includes(`-${loss}`));
  }
});

async function battleHarness(){
  const h=await harness(375,812);await h.s.startFormal();h.draw();
  const point=(id:string)=>(h.v as unknown as {point(c:unknown):{x:number;y:number}}).point(h.s.match!.battle.camps.find(c=>c.id===id)!);
  const drag=(card:string,target:{x:number;y:number},move=true)=>{h.draw();let r=h.v.regions.find(r=>r.id===`card-${card}`);if(!r){h.v.wheel(200);h.draw();r=h.v.regions.find(r=>r.id===`card-${card}`);}assert.ok(r,`missing card-${card}`);h.v.down(7,r.x+r.w/2,r.y+r.h/2);if(move)h.v.move(7,target.x,target.y);h.v.up(7,target.x,target.y);};
  return {...h,point,drag};
}
test('supply through the card gesture fills a mobilized full camp and saves at the raised limit',async()=>{
  const h=await battleHarness(),city=h.s.match!.battle.camps.find(c=>c.owner==='P')!;
  city.garrison=50;
  h.drag('mobilize',h.point(city.id));await idle(h.s);
  const b=h.s.match!.battle,home=b.camps.find(c=>c.id===city.id)!;
  advanceBattle(b,100); // A partial recruit must not survive a refill to the hard limit.
  const expires=home.mobilizeUntil;
  assert.match(cardTargetPreview(b,'supply',home).message,/\+10 兵（60\/60）/);
  h.drag('supply',h.point(city.id));await idle(h.s);
  const saved=h.s.match!.battle,after=saved.camps.find(c=>c.id===city.id)!;
  assert.equal(h.s.page,'battle');assert.equal(after.garrison,60);
  assert.equal(after.mobilizeUntil,expires+2000);
  assert.equal(saved.strategyStats!.supplied,10);
  assert.equal(factionOf(saved,'P')!.orders!.readyAt.supply,100+TACTICS.supply.cooldown);
});

for(const card of ['mobilize','supply','feint','barrage','rampart'] as const)test(`drag ${card}: casts once without troop dispatch, even without move events`,async()=>{
  const h=await battleHarness(),b=h.s.match!.battle;
  const target=card==='feint'||card==='barrage'?b.camps.find(c=>c.id==='A01-N4')!:b.camps.find(c=>c.owner==='P')!;
  if(card==='feint'||card==='barrage'){target.owner='E1';target.garrison=20;target.nextShotAtMs=null;}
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
  assert.equal(h.v.card,null);h.v.down(2,p.x,p.y);h.v.up(2,p.x,p.y);await idle(h.s);h.draw();assert.equal(h.s.match!.battle.camps.find(c=>c.id===city.id)!.tier,2);
  const t=h.point('A01-N4');h.v.down(1,p.x,p.y);h.v.move(1,t.x,t.y);h.v.up(1,t.x,t.y);await idle(h.s);
  assert.equal(h.s.match!.battle.armies.length,1);assert.equal(factionOf(h.s.match!.battle,'P')!.orders!.readyAt.march,0);
});
test('tap march then troop drag preserves accelerated dispatch and consumes its own cooldown',async()=>{
  const h=await battleHarness();h.tap('card-march');h.draw();const p=h.point('A01-P1'),t=h.point('A01-N4');
  h.v.down(1,p.x,p.y);h.v.up(1,t.x,t.y);await idle(h.s);assert.equal(h.v.card,null);
  assert.equal(h.s.match!.battle.armies.length,1);assert.equal(factionOf(h.s.match!.battle,'P')!.orders!.readyAt.march,24000);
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

test('safe areas, fast card taps and the six-second combo window share the same card positions',async()=>{
  const {s,v,draw,tap,labels}=await harness(390,844);
  v.viewport={width:390,height:844,top:89,bottom:34};s.page='home';draw();
  assert.ok(await s.startFormal());draw();
  const card=(id:string)=>v.regions.find(r=>r.id==='card-'+id)!;
  const base=card('march').y;
  for(let i=0;i<20;i++){
    const id=ALL_ACTIVE_IDS[i%6]!;
    let r=card(id);
    if(!r){v.wheel(id==='rampart'?200:-200);draw();r=card(id);}
    assert.ok(r&&r.y+r.h<=844-34-8);
    tap(r.id);assert.equal(v.card,id);v.escape();draw();
  }
  v.wheel(-200);draw();
  assert.ok(await s.action({kind:'card',cardId:'feint',targetId:'A01-E1'}));draw();
  const b=s.match!.battle;
  b.gameMs=150;draw();assert.ok(labels.includes('火矢焚天')&&labels.includes('烈焰奇袭'));
  assert.equal(labels.filter(t=>t==='可连携·').length,2);
  assert.match(card('march').label,/可连携·烈焰奇袭/);assert.match(card('barrage').label,/可连携·火矢焚天/);
  for(const id of ['march','barrage'])assert.equal(card(id).y,base-8-COMBO_TAB_HEIGHT);
  const r=card('barrage');v.down(1,r.x+r.w/2,r.y+4);v.up(1,r.x+r.w/2,r.y+4);
  assert.equal(v.card,'barrage');v.escape();
  b.gameMs=5999;draw();assert.ok(labels.includes('火矢焚天'));
  b.gameMs=6000;draw();assert.ok(!labels.includes('火矢焚天')&&labels.includes('烈焰奇袭'));
  b.gameMs=7000;draw();assert.ok(!labels.some(t=>t.startsWith('可连携·')));
  b.gameMs=7150;draw();assert.equal(card('march').y,base);assert.equal(card('barrage').y,base);
});

for(const width of [320,390])test('capture receipt and card refund expire even with reduced motion at '+width,async()=>{
  const {s,v,draw,labels}=await harness(width,width===320?568:844);
  await s.startFormal();
  const b=createBattle('A01',{strategyLoadout:BASE_ACTIVE_IDS,id:'capture-juice',topology:{version:4,template:'radial',seed:101}});
  s.match!.battle=b;s.profile!.settings.reducedMotion=true;
  const source=b.camps.find(c=>c.id==='A01-N4')!,target=b.camps.find(c=>c.id==='A01-N5')!;
  Object.assign(source,{owner:'P',garrison:40});Object.assign(target,{owner:'E1',garrison:4});
  draw();
  const result=applyBattleAction(b,{kind:'dispatch',march:true,sequence:1,faction:'P',sourceId:source.id,targetId:target.id});
  assert.ok(result.ok);v.events(result.events);draw();
  const at=b.armies[0]!.arrivalAtMs;
  v.events(advanceBattle(b,at-1));const events=advanceBattle(b,at);
  assert.equal(events.find(e=>e.type==='capture')?.cooldownRefundMs,4000);
  v.events(events);const before=JSON.stringify(b);draw();
  assert.ok(labels.includes('+1 城'));assert.ok(labels.includes('-4s'));
  assert.equal(JSON.stringify(b),before);
  v.events(advanceBattle(b,at+900));draw();
  assert.ok(!labels.includes('+1 城'));assert.ok(!labels.includes('-4s'));
});

test('terrain reuses one canvas while effects animate, repaints on resize and falls back after a platform error',async()=>{
  const {s,v,draw,labels}=await harness(390,844);await s.startFormal();
  const d=canvasRecorder();let allocated=0,painted=0;
  d.ctx.setTransform=()=>{painted++;};
  const image={width:0,height:0,getContext:()=>d.ctx};
  v.createTerrainCanvas=()=>{allocated++;return image as unknown as HTMLCanvasElement;};
  v.pixelRatio=2;draw();assert.deepEqual([image.width,image.height],[780,1688]);
  const b=s.match!.battle;b.gameMs+=40;draw();v.card='feint';draw();
  assert.equal(allocated,1);assert.equal(painted,1);
  v.viewport={...v.viewport,width:320,height:568};draw();
  assert.equal(allocated,1);assert.equal(painted,2);assert.equal(d.depth(),0);
  assert.deepEqual([image.width,image.height],[640,1136]);
  d.ctx.setTransform=()=>{throw Error('unsupported');};
  v.pixelRatio=1;draw();draw();
  assert.equal(v.createTerrainCanvas,undefined);
  assert.ok(labels.includes(CARDS.feint.name));assert.ok(v.regions.some(r=>r.id==='card-feint'));
});

for(const [width,height] of [[320,568],[390,844]])test(width+'px march preview is a single capsule and combo tabs clear the bottom garrison',async()=>{
  const {s,v,draw,tap,labels}=await harness(width,height);
  await s.startFormal();draw();
  const b=s.match!.battle,scene=v as unknown as {point(c:unknown):{x:number;y:number};campBadge(c:unknown):{y:number;scale:number}};
  const source=b.camps.find(c=>c.id==='A01-P1')!,target=b.camps.find(c=>c.id==='A01-N2')!;
  const p=scene.point(source),q=scene.point(target);
  tap('card-march');draw();
  v.down(1,p.x,p.y);v.move(1,q.x,q.y);draw();
  const lines=labels.filter(t=>t.includes('出 ')||t.includes('留 ')||t.includes(' → '));
  assert.equal(lines.length,1);
  assert.match(lines[0]!,/^兵贵神速 · 出 \d+ +留 \d+.* → .*秒/);
  assert.equal(b.armies.length,0);
  v.escape();draw();
  assert.ok(await s.action({kind:'card',cardId:'feint',targetId:'A01-E1'}));draw();
  s.match!.battle.gameMs=150;draw();
  const badge=scene.campBadge(source);
  const tab=v.regions.find(r=>r.id==='card-march')!;
  assert.match(tab.label,/可连携/);
  assert.ok(tab.y>badge.y+badgeRadius(source.tier)*badge.scale);
});
