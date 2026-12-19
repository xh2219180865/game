import test from 'node:test';
import assert from 'node:assert/strict';
import { GameSession } from '../src/app/session.ts';
import { canvasRecorder } from './canvas-recorder.ts';
import { COMBO_TAB_HEIGHT } from '../src/render/combo-cinematic.ts';
import { GameView } from '../src/render/game.ts';
import { CARD_IDS } from '../src/core/progress.ts';
import { advanceBattle, applyBattleAction, createBattle, factionOf } from '../src/core/battle.ts';
import { cardTargetPreview } from '../src/render/battle-presentation.ts';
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
  tap('card-rampart');draw();assert.equal(v.card,'rampart');assert.ok(!labels.includes('已选'));v.cancel();draw();
  const city=s.match!.battle.camps.find(c=>c.owner==='P')!;assert.equal(await s.action({kind:'card',cardId:'supply',targetId:city.id}),true);draw();
  const title=labels.indexOf(CARDS.supply.short);assert.ok(title>=0);
  assert.deepEqual(labels.slice(title+1,title+3),['24','s']);assert.ok(!labels.includes('就绪'));
  assert.equal(v.regions.find(r=>r.id==='card-supply')!.label,`${CARDS.supply.name}，冷却 24 秒`);
  tap('card-supply');draw();assert.equal(v.card,null);assert.equal(factionOf(s.match!.battle,'P')!.orders!.readyAt.supply,24000);
});

for(const revision of ['1.8'] as const)test(`selected ${revision} order eases up with its hit region at 390×844`,async()=>{
  const {s,v,draw,tap}=await harness(390,844);
  await s.start('A01');s.profile!.settings.reducedMotion=false;
  const b=createBattle('A01',{id:'lift',ruleRevision:revision,firstDragCompleted:true});
  s.match!.battle=b;draw();
  const find=()=>v.regions.find(r=>r.id==='card-march')!;
  const initial=find(),state=JSON.stringify(b);
  tap('card-march');assert.equal(v.card,'march');
  v.draw(110);assert.equal(initial.y-find().y,7);
  v.draw(190);assert.equal(initial.y-find().y,8);
  const lifted=find();assert.equal(lifted.x,initial.x);assert.equal(lifted.h,initial.h);
  v.down(2,lifted.x+lifted.w/2,lifted.y+2);v.up(2,lifted.x+lifted.w/2,lifted.y+2);
  assert.equal(v.card,null);v.draw(220);assert.equal(find().y,initial.y);
  s.profile!.settings.reducedMotion=true;tap('card-march');v.draw(221);assert.equal(find().y,initial.y-8);
  assert.equal(JSON.stringify(b),state);
});

for(const [revision,cap] of [['1.8',10]] as const){
  test(`supply ${revision}: selection, target preview and execution share the same limit`,async()=>{
    const h=await harness(390,844);
    await h.s.start('A01');
    const b=createBattle('A01',{id:'supply',ruleRevision:revision,firstDragCompleted:true});
    h.s.match!.battle=b;
    h.draw();h.tap('card-supply');h.draw();
    assert.equal(h.v.card,'supply');assert.ok(h.labels.join('').includes(`最多补 ${cap} 兵`));
    const city=b.camps.find(c=>c.owner==='P')!;
    for(const [count,expected] of [[20,cap],[48,2],[50,0]] as const){
      const copy=structuredClone(b),target=copy.camps.find(c=>c.id===city.id)!;target.garrison=count;
      const preview=cardTargetPreview(copy,'supply',target);
      assert.equal(preview.valid,expected>0);
      if(expected)assert.ok(preview.message.includes(`松手补 ${expected} 兵`));
      const before=JSON.stringify(copy);
      const result=applyBattleAction(copy,{kind:'card',cardId:'supply',targetId:city.id,faction:'P',sequence:1});
      assert.equal(result.ok,preview.valid);assert.equal(target.garrison,count+expected);
      if(!expected)assert.equal(JSON.stringify(copy),before);
    }
  });
}

test('home routes outstanding rewards and reports directly and handles failed battle saves',async()=>{
  const h=await harness(390,844);
  await h.s.startFormal();await h.s.forfeit();
  const p=h.s.profile!,report=p.latestResult!;report.resultAcknowledged=false;
  p.choice={choiceId:'pending',matchId:report.matchId,kind:'passive',grantQuantity:1,candidateIds:['farming'],unlockSnapshot:[...CARD_IDS],weekId:p.weekId,state:'pending',selected:null};
  h.draw();h.tap('primary');assert.equal(h.s.page,'result');assert.equal(h.s.match,null);
  report.resultAcknowledged=true;h.s.page='home';
  h.draw();h.tap('primary');assert.equal(h.s.page,'result');assert.equal(h.s.match,null);
  p.choice=null;h.s.page='home';h.draw();h.failWrites();h.tap('primary');await idle(h.s);
  assert.equal(h.s.page,'recovery');assert.equal(h.s.match,null);
});

test('profile shows weekly wins without duplicate ranking controls without cloud or multiplayer disclaimers',async()=>{
  const h=await harness(390,844);h.s.profile!.qualifiedArenaWins=7;h.s.page='ranks';h.draw();
  assert.match(h.labels.join(''),/本周独胜7/);
  assert.doesNotMatch(h.labels.join(''),/不是真人对战|云存档|不会上传|开启微信同步/);
});

for(const [width,height]of [[280,508],[320,568],[375,812],[430,932]])test(`open strategy catalogue ${width}: every card and current rule remain reachable without writes`,async()=>{
  const {s,v,draw,tap,labels}=await harness(width!,height!);s.page='library';draw();const before=JSON.stringify(s.profile);
  const seek=(id:string)=>{v.wheel(-10000);draw();for(let i=0;i<200&&!v.regions.some(r=>r.id===id);i++){v.wheel(12);draw();}assert.ok(v.regions.some(r=>r.id===id),id);};
  for(const id of [...ALL_ACTIVE_IDS,...PASSIVE_IDS]){
    seek(`library-${id}`);tap(`library-${id}`);draw();
    assert.ok(labels.includes(CARDS[id].name));assert.ok(!labels.join('').includes('任选其二'));assert.ok(v.regions.some(r=>r.id==='card-sheet-close'));assert.ok(!v.regions.some(r=>r.id==='card-rules'));
    if(CARDS[id].kind==='active'){assert.ok(labels.join('').includes(`冷却 ${TACTICS[id as keyof typeof TACTICS].cooldown/1000} 秒 · 开战即可用`));}
    tap('card-sheet-close');draw();assert.equal(s.page,'library');assert.equal(JSON.stringify(s.profile),before);
  }
});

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
  const drag=(card:string,target:{x:number;y:number},move=true)=>{h.draw();const r=h.v.regions.find(r=>r.id===`card-${card}`)!;h.v.down(7,r.x+r.w/2,r.y+r.h/2);if(move)h.v.move(7,target.x,target.y);h.v.up(7,target.x,target.y);};
  return {...h,point,drag};
}
for(const card of ['mobilize','supply','feint','barrage','rampart'] as const)test(`drag ${card}: casts once without troop dispatch, even without move events`,async()=>{
  const h=await battleHarness(),b=h.s.match!.battle;
  const target=card==='feint'||card==='barrage'?b.camps.find(c=>c.id==='A01-N4')!:b.camps.find(c=>c.owner==='P')!;
  if(card==='feint'||card==='barrage'){target.owner='E1';target.garrison=20;target.nextShotAtMs=4500;}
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
  assert.equal(h.v.card,null);h.v.down(2,p.x,p.y);h.v.up(2,p.x,p.y);h.draw();assert.ok(h.v.regions.some(r=>r.id==='upgrade'));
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
  v.viewport={width:390,height:844,top:89,bottom:34};s.page='prepare';draw();
  const friend=v.regions.find(r=>r.id==='prepare-options')!;
  assert.ok(friend.y>=83+52&&friend.y===v.regions.find(r=>r.id==='prepare-atlas')!.y);
  assert.ok(await s.startFormal());draw();
  const card=(id:string)=>v.regions.find(r=>r.id==='card-'+id)!;
  const base=card('march').y;
  for(let i=0;i<20;i++){
    const id=ALL_ACTIVE_IDS[i%6]!,r=card(id);assert.ok(r.y+r.h<=844-34-8);
    tap(r.id);assert.equal(v.card,id);v.escape();draw();
  }
  assert.ok(await s.action({kind:'card',cardId:'feint',targetId:'A01-E1'}));draw();
  const b=s.match!.battle;
  b.gameMs=150;draw();assert.ok(labels.includes('火矢焚天')&&labels.includes('烈焰奇袭'));
  assert.equal(labels.filter(t=>t==='可连携·').length,2);
  assert.match(card('march').label,/可连携·烈焰奇袭/);assert.match(card('barrage').label,/可连携·火矢焚天/);
  for(const id of ['march','barrage'])assert.equal(card(id).y,base-8-COMBO_TAB_HEIGHT);
  const r=card('barrage');v.down(1,r.x+r.w/2,r.y+4);v.up(1,r.x+r.w/2,r.y+4);
  assert.equal(v.card,'barrage');v.escape();
  b.gameMs=5999;draw();assert.ok(labels.includes('火矢焚天'));
  b.gameMs=6000;draw();assert.ok(!labels.some(t=>t.startsWith('可连携·')));
  b.gameMs=6150;draw();assert.equal(card('march').y,base);assert.equal(card('barrage').y,base);
});

for(const width of [320,390])test('capture receipt and card refund obey quiet and compact settings at '+width,async()=>{
  const {s,v,draw,labels}=await harness(width,width===320?568:844);
  await s.start('A01');
  const b=createBattle('A01',{id:'capture-juice',firstDragCompleted:true,topology:{version:4,template:'radial',seed:101}});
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
  s.profile!.settings.compactDamage=true;draw();assert.ok(!labels.includes('+1 城'));assert.ok(labels.includes('-4s'));
  assert.equal(JSON.stringify(b),before);
  s.profile!.settings.compactDamage=false;v.events(advanceBattle(b,at+900));draw();
  assert.ok(!labels.includes('+1 城'));assert.ok(!labels.includes('-4s'));
});

test('terrain reuses one canvas while effects animate, repaints on resize and falls back after a platform error',async()=>{
  const {s,v,draw,labels}=await harness(390,844);await s.start('A01');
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
  assert.ok(labels.includes(CARDS.feint.short));assert.ok(v.regions.some(r=>r.id==='card-feint'));
});
