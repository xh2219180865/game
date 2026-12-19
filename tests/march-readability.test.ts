import test from 'node:test';
import assert from 'node:assert/strict';
import { GameSession } from '../src/app/session.ts';
import { GameView } from '../src/render/game.ts';
import { StableArmyLabels } from '../src/render/battle-presentation.ts';
import { CARD_IDS } from '../src/core/progress.ts';
import { advanceBattle, applyBattleAction, createBattle } from '../src/core/battle.ts';
import { armyPosition } from '../src/core/geometry.ts';
import { canvasRecorder } from './canvas-recorder.ts';

async function harness(pixelRatio=2){
  const data=new Map<string,string>(),texts:{value:string;font:string;align:string;x:number;y:number}[]=[];
  const recorder=canvasRecorder(),{ctx}=recorder,fill=ctx.fillText,translate=ctx.translate;
  const origins:{x:number;y:number}[]=[];
  ctx.scale(pixelRatio,pixelRatio);
  ctx.translate=(x,y)=>{origins.push({x,y});translate(x,y);};
  ctx.fillText=(value,x,y,width)=>{
    fill(value,x,y,width);
    const point=recorder.texts.at(-1)!;
    texts.push({value,font:ctx.font,align:ctx.textAlign,x:point.x,y:point.y});
  };
  const session=new GameSession({storage:{async read(k){return data.get(k)??null;},async write(k,v){data.set(k,v);},async remove(k){data.delete(k);}},now:()=>Date.parse('2026-09-19T10:00:00+08:00'),random:()=>.3,notify(){},events(){}});
  await session.load();session.profile!.firstDragCompleted=true;session.profile!.tutorialFirstWins=['L01','L02','L03'];session.profile!.unlockedCardIds=[...CARD_IDS];
  assert.equal(await session.start('A01'),true);
  const view=new GameView(ctx,session);view.pixelRatio=pixelRatio;view.viewport={width:390,height:844,top:16,bottom:12};
  const labels=Object.getOwnPropertyDescriptor(view,'armyLabels')!.value as StableArmyLabels;
  let items:Parameters<StableArmyLabels['layout']>[0]=[];
  const layout=labels.layout.bind(labels);
  labels.layout=(input,bounds,frame)=>{items=input;return layout(input,bounds,frame);};
  const draw=()=>{texts.length=0;origins.length=0;recorder.texts.length=0;view.draw(2000);assert.equal(recorder.depth(),0);return items;};
  function checkCount(index=0){
    const b=session.match!.battle,a=b.armies[index]!,world=armyPosition(a,b.gameMs);
    const board=(view as unknown as {board:{x:number;y:number;k:number}}).board;
    const x=Math.round((board.x+world.x*board.k)*pixelRatio),y=Math.round((board.y+world.y*board.k)*pixelRatio);
    const badge=texts.filter(t=>t.font.includes('monospace'))[index]!;
    assert.equal(badge.value,String(a.remainingCount));
    const rect=(view as any).armyBadges.get(a.id);
    assert.equal(rect.h,17);
    assert.ok(Math.abs(badge.x-(rect.x+(rect.w+7)/2)*pixelRatio)<.01);
    assert.ok(Math.abs(badge.y-(rect.y+8.5)*pixelRatio)<.01);
    assert.ok(Math.abs(x-badge.x)<90*pixelRatio&&Math.abs(y-badge.y)<130*pixelRatio);
    for(const c of b.camps){
      const guard=(view as any).campBadge(c);
      assert.ok(rect.x>=guard.right||rect.x+rect.w<=guard.left||Math.abs(badge.y/pixelRatio-guard.y)>=21);
    }
    assert.ok(origins.some(o=>o.x===x/pixelRatio+6&&o.y===y/pixelRatio-9),'the flag pole stays on the same side');
    return {x,y,lift:(labels as any).offsets.get(a.id).lift};
  }
  return {session,view,draw,texts,checkCount};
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
  assert.equal(after,count===10?34:43);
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

for(const [mapId,from,to,ratio] of [['A01','P1','N2',2],['L03','N2','E1',3]] as const)
test(`${mapId} ${ratio}x: the gate, bridge and rear-rank changes never redirect a lone count`,async()=>{
  const h=await harness(ratio),b=createBattle(mapId,{id:'march',firstDragCompleted:true});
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
  const h=await harness(3),b=createBattle('A01',{id:'return',ruleRevision:'1.8',firstDragCompleted:true,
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
  const h=await harness(),b=createBattle('A01',{id:'crossing',firstDragCompleted:true});h.session.match!.battle=b;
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
