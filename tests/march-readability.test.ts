import {loadFourSideProfile} from './four-side-fixture.ts';
import {BASE_ACTIVE_IDS} from '../src/core/config.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { GameSession } from '../src/app/session.ts';
import { GameView } from '../src/render/game.ts';
import { StableArmyLabels } from '../src/render/battle-presentation.ts';
import {scenario as createBattle} from './combat-fixture.ts';
import { advanceBattle, applyBattleAction} from '../src/core/battle.ts';
import { neighbors } from '../src/core/maps.ts';
import { armyPosition } from '../src/core/geometry.ts';
import { roadId } from '../src/core/maneuvers.ts';
import { HIT_MS } from '../src/render/vfx-budget.ts';
import { canvasRecorder } from './canvas-recorder.ts';
import { loadPaintedFixture } from './painted-fixture.ts';

async function harness(pixelRatio=2){
  const data=new Map<string,string>(),texts:{value:string;font:string;align:string;x:number;y:number;color:CanvasRenderingContext2D['fillStyle']}[]=[];
  const recorder=canvasRecorder(),{ctx}=recorder,fill=ctx.fillText,translate=ctx.translate;
  const origins:{x:number;y:number}[]=[];
  ctx.scale(pixelRatio,pixelRatio);
  ctx.translate=(x,y)=>{origins.push({x,y});translate(x,y);};
  ctx.fillText=(value,x,y,width)=>{
    fill(value,x,y,width);
    const point=recorder.texts.at(-1)!;
    texts.push({value,font:ctx.font,align:ctx.textAlign,x:point.x,y:point.y,color:ctx.fillStyle});
  };
  const session=new GameSession({storage:{async read(k){return data.get(k)??null;},async write(k,v){data.set(k,v);},async remove(k){data.delete(k);}},now:()=>Date.parse('2026-09-19T10:00:00+08:00'),random:()=>.694,notify(){},events(){}});
  await loadFourSideProfile(session);for(const id of BASE_ACTIVE_IDS)session.profile!.strategies[id].charges=10;
  assert.equal(await session.startFormal(),true);
  const view=new GameView(ctx,session);view.pixelRatio=pixelRatio;view.viewport={width:390,height:844,top:16,bottom:12};
  const labels=Object.getOwnPropertyDescriptor(view,'armyLabels')!.value as StableArmyLabels;
  let items:Parameters<StableArmyLabels['layout']>[0]=[];
  const layout=labels.layout.bind(labels);
  labels.layout=(input,bounds,frame)=>{items=input;return layout(input,bounds,frame);};
  const draw=()=>{texts.length=0;origins.length=0;recorder.texts.length=0;view.draw(2000);assert.equal(recorder.depth(),0);return items;};
  function checkCount(index=0){
    const b=session.match!.battle,a=b.armies[index]!,world=armyPosition(a,b.gameMs);
    const projected=(view as any).point(world),x=Math.round(projected.x*pixelRatio),y=Math.round(projected.y*pixelRatio);
    const badge=texts.filter(t=>t.font.includes('monospace'))[index]!;
    assert.equal(badge.value,String(a.remainingCount));
    const rect=(view as any).armyBadges.get(a.id);
    assert.equal(rect.h,17);
    const mark={infantry:'步',archer:'弓',cavalry:'骑',guard:'卫'}[a.troopType];
    assert.ok(texts.some(t=>t.value===mark&&Math.abs(t.x-(rect.x+8)*pixelRatio)<.01&&Math.abs(t.y-(rect.y+9)*pixelRatio)<.01));
    assert.ok(Math.abs(badge.x-(rect.x+(rect.w+12)/2)*pixelRatio)<.01);
    assert.ok(Math.abs(badge.y-(rect.y+8.5)*pixelRatio)<.01);
    assert.ok(Math.abs(x-badge.x)<90*pixelRatio&&Math.abs(y-badge.y)<130*pixelRatio);
    for(const c of b.camps){
      const guard=(view as any).campBadge(c);
      assert.ok(rect.x>=guard.right||rect.x+rect.w<=guard.left||Math.abs(badge.y/pixelRatio-guard.y)>=21);
    }
    assert.ok(origins.some(o=>o.x===x/pixelRatio+6&&o.y===y/pixelRatio-9),'the flag pole stays on the same side');
    return {x,y,lift:(labels as any).offsets.get(a.id).lift};
  }
  return {session,view,draw,texts,checkCount,ctx};
}

for(const count of [10,100])test(`real tower loss ${count}→${count-1} keeps the marching banner width reserved for the dispatched army`,async()=>{
  const h=await harness(),b=h.session.match!.battle;
  const source=b.camps.find(c=>c.id==='A01-N2')!,tower=b.camps.find(c=>c.id==='A01-N5')!;
  source.owner='P';source.garrison=count*2;tower.owner='E1';tower.tier=3;tower.garrison=150;tower.nextShotAtMs=2000;
  assert.ok(applyBattleAction(b,{kind:'dispatch',faction:'P',sequence:1,sourceId:source.id,targetId:tower.id}).ok);
  const army=b.armies[0]!,original=b.id;
  advanceBattle(b,1999);const before=h.draw().find(i=>i.id===army.id)!.width;
  assert.equal(h.checkCount().lift,0);
  const events=advanceBattle(b,2000);assert.equal(army.remainingCount,count-1);assert.equal(army.initialCount,count);
  h.view.events(events);const after=h.draw().find(i=>i.id===army.id)!.width;
  assert.equal(h.checkCount().lift,0);
  assert.equal(after,before,'damage must change the truthful text, not the banner width and collision footprint');
  assert.equal(after,count===10?38:47);
  assert.ok(h.texts.some(t=>t.value===String(count-1)&&t.font.includes('monospace')&&t.align==='center'),'the actual GameView banner shows the centred remaining count after the hit');
  h.view.events(events);h.draw();
  const effects=Object.getOwnPropertyDescriptor(h.view,'effects')!.value as {event:{id:number;type:string}}[];
  assert.equal(effects.filter(e=>e.event.type==='army-loss').length,1,'replayed feedback does not duplicate casualty notices');
  assert.equal(army.remainingCount,count-1,'rendering and replay do not mutate the count');
  // A new match with a reused army ID must derive its width from its own dispatch, not prior presentation state.
  b.id=`${original}-new`;army.initialCount=2;army.remainingCount=2;
  const fresh=h.draw().find(i=>i.id===army.id)!;assert.ok(fresh.width<before);
  assert.equal((Object.getOwnPropertyDescriptor(h.view,'effects')!.value as unknown[]).length,0);
});

for(const [mapId,from,to,ratio] of [['A01','P1','N2',2],['front','N2','E1',3]] as const)
test(`${mapId} ${ratio}x: the gate, bridge and rear-rank changes never redirect a lone count`,async()=>{
  const h=await harness(ratio),b=createBattle(mapId,{id:'march'});
  h.session.match!.battle=b;
  const source=b.camps.find(c=>c.id===`${mapId}-${from}`)!;source.owner='P';source.garrison=50;
  assert.ok(applyBattleAction(b,{kind:'dispatch',faction:'P',sequence:1,sourceId:source.id,targetId:`${mapId}-${to}`}).ok);
  const arrival=b.armies[0]!.arrivalAtMs;
  for(let t=0;t<arrival;t+=32){
    h.view.events(advanceBattle(b,t));h.draw();
    assert.equal(h.checkCount().lift,0,`${t}ms`);
  }
});

for(const [drum,march,cue] of [[true,false,'鼓'],[false,true,''],[true,true,'鼓']] as const)
test(`3x: ${march?'rush':'normal'} ${cue}, archer volley and recall share a fixed origin, even when the route reverses`,async()=>{
  const h=await harness(3),b=createBattle('A01',{id:'return',ruleRevision:'1.8',
    strategyLoadout:['recall','march','supply','feint','barrage','ambush']});
  h.session.match!.battle=b;
  const source=b.camps.find(c=>c.id==='A01-N2')!,target=b.camps.find(c=>c.id==='A01-N5')!;
  source.owner='P';source.garrison=50;source.ability=drum?'drum':'grain';target.owner='E1';target.garrison=100;
  const send=applyBattleAction(b,{kind:'dispatch',faction:'P',sequence:1,sourceId:source.id,targetId:target.id,march});
  assert.ok(send.ok);h.view.events(send.events);
  const a=b.armies[0]!,volley=a.volleyCheckAtMs!;
  const recallAt=Math.max(1200,volley+150);
  for(const t of [0,volley-1,volley,volley+150,recallAt]){
    h.view.events(advanceBattle(b,t));h.draw();
    const {x,y,lift}=h.checkCount();assert.equal(lift,0);
    const buff=h.texts.find(text=>text.value===cue)!;
    assert.ok(!h.texts.some(t=>t.value.includes('疾')));
    if(cue){assert.equal(buff.x,x);assert.equal(buff.y,y+12*3);}
  }
  assert.equal(a.volleyState,'fired');
  const before=h.checkCount(),recall=applyBattleAction(b,{kind:'card',cardId:'recall',targetId:a.id,faction:'P',sequence:2});
  assert.ok(recall.ok);h.view.events(recall.events);h.draw();
  assert.deepEqual(h.checkCount(),before);
  assert.equal(h.texts.some(t=>t.value.includes('疾')),false);
  for(const t of [recallAt+1,recallAt+200,a.arrivalAtMs-1]){
    h.view.events(advanceBattle(b,t));h.draw();assert.equal(h.checkCount().lift,0);
  }
});

test('opposing columns on one road stagger by at most one row and keep separate count labels',async()=>{
  const h=await harness(),b=createBattle('A01',{id:'crossing'});h.session.match!.battle=b;
  const a=b.camps.find(c=>c.id==='A01-N2')!,z=b.camps.find(c=>c.id==='A01-N5')!;
  a.owner='P';a.garrison=50;z.owner='E1';z.garrison=36;z.nextShotAtMs=4000;
  for(const [from,to] of [[a,z],[z,a]] as const){
    assert.ok(applyBattleAction(b,{kind:'dispatch',faction:from.owner!,sequence:1,sourceId:from.id,targetId:to.id}).ok);
  }
  const end=Math.min(...b.armies.map(a=>a.arrivalAtMs));
  let last=[0,0],peak=0;
  for(let t=0;t<end;t+=16){
    h.view.events(advanceBattle(b,t));h.draw();
    const lifts=[h.checkCount(0).lift,h.checkCount(1).lift];
    for(const [i,lift] of lifts.entries()){
      assert.ok(lift>=0&&lift<=20);assert.ok(Math.abs(lift-last[i]!)<=2);
      peak=Math.max(peak,lift);
    }
    last=lifts;
  }
  assert.equal(peak,20);assert.deepEqual(last,[0,0]);
});

for(const kind of ['tower','stone','volley','ambush','lethal','reduced'] as const)
test(`${kind}: real march loss has one immediate receipt and only the damaged soldiers flash`,async()=>{
  await loadPaintedFixture();
  const h=await harness(),b=createBattle('A01',{id:'hit'});h.session.match!.battle=b;
  const reduced=kind==='reduced';h.session.profile!.settings.reducedMotion=reduced;
  const source=b.camps.find(c=>c.id==='A01-N2')!,target=b.camps.find(c=>c.id==='A01-N5')!;
  source.owner='P';source.type='barracks';source.garrison=kind==='lethal'?2:48;
  target.owner='E1';target.type=kind==='volley'?'archery':'barracks';target.garrison=24;
  target.ability=kind==='volley'||kind==='ambush'?'grain':kind==='stone'||kind==='lethal'?'stone':'tower';
  target.nextShotAtMs=target.ability==='grain'?null:2000;
  if(kind==='ambush')b.ambushes=[{faction:'E1',roadId:roadId(source.id,target.id),untilMs:5000}];
  assert.ok(applyBattleAction(b,{kind:'dispatch',faction:'P',sequence:1,sourceId:source.id,targetId:target.id}).ok);
  const a=b.armies[0]!,at=advanceBattle(structuredClone(b),a.arrivalAtMs-1).find(e=>e.type==='army-loss')!.atMs;
  let flashes=0;
  const drawImage=h.ctx.drawImage;
  h.ctx.drawImage=((...args:Parameters<typeof drawImage>)=>{
    if(h.ctx.globalCompositeOperation==='lighter'&&h.ctx.shadowColor==='#FFF')flashes++;
    drawImage(...args);
  }) as typeof drawImage;
  const draw=()=>{flashes=0;h.draw();return h.texts.filter(t=>/^[-−]\d+$/.test(t.value));};
  advanceBattle(b,at-1);assert.deepEqual(draw(),[]);assert.equal(flashes,0);
  const events=advanceBattle(b,at),loss=events.find(e=>e.type==='army-loss')!;
  h.view.events(events);h.view.events(events);
  const frozen=structuredClone(b),receipts=draw();
  assert.deepEqual(receipts.map(t=>t.value),[`-${loss.amount}`]);
  assert.equal(receipts[0]!.color,'#FF514C');
  if(kind==='lethal'){assert.equal(b.armies.length,0);assert.equal(loss.amount,1);}
  if(reduced)assert.equal(flashes,0);
  else assert.ok(flashes>=(kind==='lethal'?1:2),'surviving formation and representative casualty flash on impact');
  assert.deepEqual(draw(),receipts);assert.deepEqual(b,frozen);
  advanceBattle(b,at+HIT_MS);assert.equal(draw().length,1);assert.equal(flashes,0);
  advanceBattle(b,at+700);assert.deepEqual(draw(),[]);
});

test('same-route columns reserve their combined original digit width after a rear-rank loss',async()=>{
  const h=await harness(),b=createBattle('A01',{id:'group'});h.session.match!.battle=b;
  const source=b.camps.find(c=>c.id==='A01-N2')!,target=b.camps.find(c=>c.id==='A01-N5')!;
  source.owner='P';source.type='barracks';source.garrison=100;
  target.owner='E1';target.nextShotAtMs=2000;
  assert.ok(applyBattleAction(b,{kind:'dispatch',faction:'P',sequence:1,sourceId:source.id,targetId:target.id}).ok);
  b.armies.push({...b.armies[0]!,id:'2'});
  advanceBattle(b,1999);const before=h.draw();assert.equal(before.length,1);
  const number=()=>h.texts.find(t=>t.font.includes('monospace'))!;
  const original=number();assert.equal(original.value,'100');
  const events=advanceBattle(b,2000);assert.ok(events.some(e=>e.type==='army-loss'&&e.targetId==='2'));
  h.view.events(events);const after=h.draw();
  assert.equal(number().value,'99');assert.equal(after[0]!.width,before[0]!.width);
  assert.ok(Math.abs(number().x-original.x)<=1);
});

test('a proportional mobile font fallback still centres the number in fixed digit slots',async()=>{
  const h=await harness(),b=createBattle('A01',{id:'font'});h.session.match!.battle=b;
  const source=b.camps.find(c=>c.id==='A01-P1')!;source.garrison=36;
  assert.ok(applyBattleAction(b,{kind:'dispatch',faction:'P',sequence:1,sourceId:source.id,targetId:'A01-N2'}).ok);
  const measure=h.ctx.measureText;
  h.ctx.measureText=value=>value==='1'&&h.ctx.font.includes('monospace')?{width:4} as TextMetrics:measure(value);
  h.draw();
  const digits=h.texts.filter(t=>t.font.includes('monospace')),badge=(h.view as any).armyBadges.get(b.armies[0]!.id);
  assert.deepEqual(digits.map(t=>t.value),['1','8']);
  assert.equal(digits[1]!.x-digits[0]!.x,9*h.view.pixelRatio);
  assert.equal((digits[0]!.x+digits[1]!.x)/2,(badge.x+(badge.w+12)/2)*h.view.pixelRatio);
});

test('raw shot power and malformed losses cannot create a false march receipt',async()=>{
  const h=await harness(),b=createBattle('A01',{id:'no-loss'});h.session.match!.battle=b;
  assert.ok(applyBattleAction(b,{kind:'dispatch',faction:'P',sequence:1,sourceId:'A01-P1',targetId:'A01-N2'}).ok);
  const a=b.armies[0]!,base={atMs:0,targetId:a.id,position:armyPosition(a,0)},saved=structuredClone(b);
  h.draw();
  h.view.events([{...base,id:1,type:'tower-shot',amount:8},
    ...[0,-1,1.1,NaN].map((amount,i)=>({...base,id:i+2,type:'army-loss' as const,amount,reason:'tower-shot'})),
    {...base,id:6,type:'army-loss',amount:1,position:undefined},
    {...base,id:7,type:'army-loss',amount:1,position:{x:NaN,y:2}},
    {...base,id:8,type:'army-loss',amount:1,atMs:1}]);
  h.draw();
  assert.ok(!(h.view as any).effects.some(({event}:any)=>event.type==='army-loss'));
  assert.ok(!h.texts.some(t=>/^[-−]\d/.test(t.value)));assert.deepEqual(b,saved);
});

test('departing army count badge glides smoothly without jumping after leaving a city',async()=>{
  const h=await harness(),b=h.session.match!.battle;
  const home=b.camps.find(c=>c.owner==='P')!;
  const neighborId=neighbors(b,home.id)[0]!;
  home.garrison=40;
  assert.ok(applyBattleAction(b,{kind:'dispatch',faction:'P',sequence:1,sourceId:home.id,targetId:neighborId}).ok);
  const a=b.armies[0]!,end=a.arrivalAtMs;
  let prev:{x:number;y:number}|null=null;
  let maxStep=0;
  for(let t=0;t<end;t+=32){
    h.view.events(advanceBattle(b,t));h.draw();
    const rect=(h.view as any).armyBadges.get(a.id) as {x:number;y:number;w:number;h:number}|undefined;
    assert.ok(rect,`badge missing at ${t}ms`);
    if(prev){
      const step=Math.hypot(rect.x-prev.x,rect.y-prev.y);
      maxStep=Math.max(maxStep,step);
      assert.ok(step<=6,`badge jumped ${step.toFixed(1)}px at ${t}ms (${prev.x.toFixed(1)},${prev.y.toFixed(1)} -> ${rect.x.toFixed(1)},${rect.y.toFixed(1)})`);
    }
    prev={x:rect.x,y:rect.y};
  }
  assert.ok(maxStep>0&&maxStep<=6,`expected smooth motion, maxStep=${maxStep.toFixed(2)}`);
});
