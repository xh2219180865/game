import {DECISIVE_START_MS} from '../src/core/pace.ts';
import {SELECTABLE_ACTIVE_IDS} from '../src/core/tactics.ts';
import {BASE_ACTIVE_IDS} from '../src/core/config.ts';
import { ART_SOURCES } from '../src/render/assets.ts';
import { loadPaintedFixture } from './painted-fixture.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import {BattleParticles,DecisiveAtmosphere,drawRiverFlow} from '../src/render/battle-atmosphere.ts';
import {createBattle} from '../src/core/battle.ts';
import {canvasRecorder} from './canvas-recorder.ts';
import {drawTacticWindow} from '../src/render/tactic-impact.ts';
import {combatCaption} from '../src/render/combat-feedback.ts';
import type {BattleEvent} from '../src/core/types.ts';
import {drawCityWeaponHit,drawArrowRain} from '../src/render/city-abilities.ts';
import {GameSession} from '../src/app/session.ts';
import {GameView} from '../src/render/game.ts';
import {freshProfile} from '../src/core/progress.ts';
import { CrossScreenFeedback } from '../src/render/cross-screen-feedback.ts';
import { StrategyFeedback } from '../src/render/strategy-feedback.ts';
import { VFX_LIMITS } from '../src/render/vfx-budget.ts';

await loadPaintedFixture();

test('particle pool is bounded, idempotent, immutable, pause-stable and resettable',()=>{
  const b=createBattle('A01',{strategyLoadout:BASE_ACTIVE_IDS,id:'pool',ruleRevision:'1.8'}),pool=new BattleParticles(),c=b.camps[0]!;
  const event:BattleEvent=Object.freeze({id:1,atMs:0,type:'capture',targetId:c.id,faction:'P'});
  const before=JSON.stringify(b),slots=(pool as unknown as {pool:unknown[]}).pool.slice();
  pool.consume(b,[event],false);assert.equal(pool.active(0),12);pool.consume(b,[event],false);assert.equal(pool.active(0),12);
  for(let id=2;id<100;id++)pool.consume(b,[{...event,id}],false);
  assert.equal(pool.active(0),pool.capacity);assert.equal(pool.capacity,24);
  const d=canvasRecorder();for(let frame=0;frame<100;frame++)pool.draw(d.ctx,b,0,0,1,false);
  assert.equal(JSON.stringify(b),before);assert.equal(d.depth(),0);assert.equal(pool.active(900),0);
  assert.ok(slots.every((p,i)=>p===(pool as unknown as {pool:unknown[]}).pool[i]));
  pool.reset();assert.equal(pool.active(0),0);pool.consume(b,[event],true);assert.equal(pool.active(0),0);
  pool.consume(b,[{...event,id:2,atMs:100}],false);assert.equal(pool.active(0),0,'future events cannot flash');
});

for(const ids of [BASE_ACTIVE_IDS,SELECTABLE_ACTIVE_IDS])
test(`simultaneous bursts with ${ids.length} cards saturate fixed slots without consuming the field allowance`,()=>{
  const b=createBattle('A01',{strategyLoadout:ids,id:'budget',ruleRevision:'1.8'}),target=b.camps[0]!;
  const impacts=new BattleParticles(),shots=new CrossScreenFeedback(),strategy=new StrategyFeedback();
  const player=b.factions.find(f=>f.id==='P')!;
  for(const id of Object.keys(player.orders!.readyAt))player.orders!.readyAt[id]=5000;
  strategy.observe(b);
  const before=JSON.stringify(b);
  for(let i=0;i<240;i++){
    const base={atMs:0,targetId:target.id,faction:'P' as const};
    const capture={...base,type:'capture' as const,id:i*3+1,cooldownRefundMs:4000,orderRefunds:Object.fromEntries(player.orders!.equipped.map(id=>[id,4000]))};
    impacts.consume(b,[capture],false);strategy.consume(b,capture,false);
    strategy.consume(b,{...base,id:i*3+2,type:'card',reason:'supply',amount:5},false);
    shots.consume(b,{...base,id:i*3+3,type:'card',reason:'barrage',sourceId:b.camps[1]!.id},false);
  }
  const active=()=>{
    const arrows=(shots as unknown as {shots:{life:number}[]}).shots.filter(p=>p.life>0).length;
    const sparks=(strategy as unknown as {pool:{active:boolean}[]}).pool.filter(p=>p.active).length;
    return [impacts.active(b.gameMs),arrows,sparks];
  };
  assert.deepEqual(active(),[VFX_LIMITS.impacts,VFX_LIMITS.projectiles,VFX_LIMITS.strategy]);
  assert.ok(active().reduce((sum,n)=>sum+n,VFX_LIMITS.field)<=100);assert.equal(JSON.stringify(b),before);
  impacts.reset();shots.reset();strategy.reset();assert.deepEqual(active(),[0,0,0]);
});
test(`decisive: crossing shows one 1.2s banner, restore is silent`,()=>{
  const b=createBattle('A01',{strategyLoadout:BASE_ACTIVE_IDS,id:'phase',ruleRevision:'1.8'}),phase=new DecisiveAtmosphere(),at=DECISIVE_START_MS;
  b.gameMs=at-1;phase.update(b);b.gameMs=at;phase.update(b);assert.equal(phase.bannerAge(at),0);
  phase.update(b);assert.equal(phase.bannerAge(at+1199),1199);assert.equal(phase.bannerAge(at+1200),null);
  phase.reset();phase.update(b);assert.equal(phase.bannerAge(at),null);
  const d=canvasRecorder(),before=JSON.stringify(b);phase.draw(d.ctx,b,280,568,16,true);assert.equal(JSON.stringify(b),before);assert.equal(d.depth(),0);
});
test('suppression and shield obey exact snapshot deadlines; volley caption uses actual loss',()=>{
  const b=createBattle('A01',{strategyLoadout:BASE_ACTIVE_IDS,id:'status',ruleRevision:'1.8'}),camp=b.camps[0]!;camp.rampartUntil=6000;camp.feintUntil=3000;
  const before=JSON.stringify(b),d=canvasRecorder();drawTacticWindow(d.ctx,camp,camp,2999,true);assert.equal(d.texts.length,0);
  d.texts.length=0;drawTacticWindow(d.ctx,camp,camp,3000,true);assert.equal(d.texts.length,0);
  assert.equal(combatCaption({id:1,atMs:0,type:'volley',amount:6},b,[]),null);
  assert.equal(combatCaption({id:2,atMs:0,type:'garrison-loss',targetId:camp.id,reason:'volley',amount:3},b,[]),'齐射 -3');
  assert.equal(JSON.stringify(b),before);assert.equal(d.depth(),0);
});

test('weapon phases retain stone shadow, impact rings and bounded fire radius, then expire',()=>{
  const d=canvasRecorder(),ellipses:number[][]=[],dots:number[][]=[];
  d.ctx.ellipse=(...args)=>{ellipses.push(args);};d.ctx.arc=(...args)=>{dots.push(args.slice(0,3));};
  const source={x:20,y:120},target={x:120,y:120};
  drawCityWeaponHit(d.ctx,source,target,'stone',212.5,false);
  assert.equal(dots.length,1);assert.equal(ellipses.length,1);
  assert.ok(dots[0]![1]!<ellipses[0]![1]!-40,'stone is above its moving ground shadow');
  assert.equal(dots[0]![0],ellipses[0]![0]);
  ellipses.length=0;dots.length=0;drawCityWeaponHit(d.ctx,source,target,'stone',500,false);
  assert.equal(dots.length,0);assert.equal(ellipses[0]![0],target.x,'dust ring lands at committed impact');
  ellipses.length=0;drawCityWeaponHit(d.ctx,source,target,'fire',300,false);
  assert.ok(ellipses[0]![2]!<=36);assert.equal(ellipses[0]![0],target.x);
  ellipses.length=0;
  for(const kind of ['tower','stone','fire'] as const){
    drawCityWeaponHit(d.ctx,source,target,kind,-1,false);
    drawCityWeaponHit(d.ctx,source,target,kind,kind==='stone'?850:750,false);
    drawCityWeaponHit(d.ctx,source,target,kind,100,false,0);
  }
  assert.equal(ellipses.length,0);assert.equal(dots.length,0);assert.equal(d.depth(),0);
});

test('barrage trails are finite, reduced motion is static, and invalid or expired frames are empty',()=>{
  const d=canvasRecorder(),lines:number[][]=[];d.ctx.lineTo=(x,y)=>{lines.push([x,y]);};
  drawArrowRain(d.ctx,{x:0,y:0},{x:100,y:100},200,false);
  assert.ok(lines.length>0&&lines.length<=18);
  lines.length=0;drawArrowRain(d.ctx,{x:0,y:0},{x:100,y:100},0,true);const still=structuredClone(lines);
  assert.equal(still.length,4);lines.length=0;drawArrowRain(d.ctx,{x:0,y:0},{x:100,y:100},900,true);
  assert.deepEqual(lines,still);lines.length=0;
  for(const age of [-1,1100,NaN])drawArrowRain(d.ctx,{x:0,y:0},{x:100,y:100},age,false);
  assert.equal(lines.length,0);assert.equal(d.depth(),0);
});

test('stone city hit reuses one actual-loss receipt instead of duplicating damage or displaying raw power',()=>{
  const s=new GameSession({storage:{async read(){return null;},async write(){throw Error('render must not save');},async remove(){}},now:()=>0,random:()=>.3,notify:()=>{},events:()=>{}});
  const p=freshProfile(0,'stone-receipt'),b=createBattle('A01',{strategyLoadout:BASE_ACTIVE_IDS,id:'stone-receipt',ruleRevision:'1.8'});
  p.activeMatch={battle:b,firstBattle:false};s.profile=p;s.page='battle';
  const d=canvasRecorder(),view=new GameView(d.ctx,s),target=b.camps[0]!,source=b.camps[1]!;
  view.viewport={width:375,height:812,top:16,bottom:12};view.draw(0);
  view.events([{id:1,type:'tower-shot',atMs:0,sourceId:source.id,targetId:target.id,ability:'stone',amount:5,position:{x:target.x,y:target.y}},
    {id:2,type:'garrison-loss',atMs:0,targetId:target.id,amount:3,reason:'tower-shot'}]);
  b.gameMs=450;const before=JSON.stringify(p);d.texts.length=0;view.draw(450);
  assert.equal(d.texts.filter(t=>t.text==='-3'||t.text==='−3').length,1);
  assert.ok(!d.texts.some(t=>t.text==='-5'||t.text==='−5'));assert.equal(JSON.stringify(p),before);assert.equal(d.depth(),0);
});

test('fire, event particles and river evaluate the same game time independently of render cadence',()=>{
  const render=(step:number)=>{
    const b=createBattle('A01',{strategyLoadout:BASE_ACTIVE_IDS,id:'cadence',ruleRevision:'1.8'}),pool=new BattleParticles(),d=canvasRecorder(),marks:unknown[]=[];
    b.camps[0]!.feintUntil=3000;pool.consume(b,[{id:1,atMs:0,type:'capture',targetId:b.camps[0]!.id,faction:'E3'}],false);
    d.ctx.arc=(...args)=>{marks.push([d.ctx.fillStyle,d.ctx.globalAlpha,...args]);};
    for(let t=0;t<500;t+=step){b.gameMs=t;pool.draw(d.ctx,b,0,0,1,false);}
    b.gameMs=500;marks.length=0;const before=JSON.stringify(b);pool.draw(d.ctx,b,0,0,1,false);
    d.ctx.lineTo=(...args)=>{marks.push(args);};drawRiverFlow(d.ctx,[{x:0,y:0},{x:20,y:30},{x:40,y:60}],12,500,false);
    assert.equal(JSON.stringify(b),before);assert.equal(d.depth(),0);return marks;
  };
  assert.deepEqual(render(16),render(33));assert.deepEqual(render(16),render(500));
});
test('late delivery uses event timestamp and hostile arrival alone emits contact particles',()=>{
  const b=createBattle('A01',{strategyLoadout:BASE_ACTIVE_IDS,id:'late',ruleRevision:'1.8'}),pool=new BattleParticles(),targetId=b.camps[0]!.id;
  b.gameMs=600;pool.consume(b,[{id:1,atMs:0,type:'arrival',reason:'friendly',targetId}],false);assert.equal(pool.active(600),0);
  pool.consume(b,[{id:2,atMs:0,type:'arrival',reason:'enemy',targetId}],false);assert.equal(pool.active(600),6);assert.equal(pool.active(900),0);
  pool.reset();assert.equal(pool.active(600),0);
});

test('hostile contact brightens only the building for 150 game ms; quiet and friendly frames do not flash',()=>{
  for(const reduced of [false,true])for(const reason of ['enemy','friendly']){
    const s=new GameSession({storage:{async read(){return null;},async write(){throw Error('no writes');},async remove(){}},now:()=>0,random:()=>.3,notify:()=>{},events:()=>{}});
    const p=freshProfile(0,'flash'),b=createBattle('A01',{strategyLoadout:BASE_ACTIVE_IDS,id:'flash',ruleRevision:'1.8'});p.settings.reducedMotion=reduced;
    p.activeMatch={battle:b,firstBattle:false};s.profile=p;s.page='battle';
    const d=canvasRecorder(),v=new GameView(d.ctx,s);v.viewport={width:375,height:812,top:16,bottom:12};v.draw(0);
    v.events([{id:1,type:'arrival',atMs:0,targetId:b.camps[0]!.id,reason,defenderLoss:0}]);
    let flashes=0;const draw=d.ctx.drawImage;
    d.ctx.drawImage=(img,...args:number[])=>{
      if(d.ctx.globalCompositeOperation==='screen'){assert.equal((img as HTMLImageElement).src,ART_SOURCES.battlefield);flashes++;}
      Reflect.apply(draw,d.ctx,[img,...args]);
    };
    for(const age of [0,149,150]){flashes=0;b.gameMs=age;const before=JSON.stringify(b);v.draw(age);assert.equal(flashes>0,!reduced&&reason==='enemy'&&age<150);assert.equal(JSON.stringify(b),before);assert.equal(d.depth(),0);}
  }
});

test('decisive: a delayed render still shows the full notice once',()=>{
  const b=createBattle('A01',{strategyLoadout:BASE_ACTIVE_IDS,id:'late-phase',ruleRevision:'1.8'}),phase=new DecisiveAtmosphere();
  b.gameMs=DECISIVE_START_MS-1;phase.update(b);b.gameMs=DECISIVE_START_MS+18000;phase.update(b);assert.equal(phase.bannerAge(b.gameMs),0);
  phase.update(b);assert.equal(phase.bannerAge(b.gameMs+1199),1199);assert.equal(phase.bannerAge(b.gameMs+1200),null);
});

test('decisive edge beacon persists after banner fades and stays static in reduced motion',()=>{
  const b=createBattle('A01',{strategyLoadout:BASE_ACTIVE_IDS,id:'edge-beacon',ruleRevision:'1.8'}),phase=new DecisiveAtmosphere();
  b.gameMs=145000;phase.update(b);assert.equal(phase.bannerAge(b.gameMs),null);
  const draw=(at:number,reduced:boolean)=>{
    b.gameMs=at;const d=canvasRecorder(),rects:number[]=[];
    const fillRect=d.ctx.fillRect;d.ctx.fillRect=(...args)=>{rects.push(d.ctx.globalAlpha);Reflect.apply(fillRect,d.ctx,args);};
    phase.draw(d.ctx,b,390,844,48,reduced);assert.equal(d.depth(),0);return rects;
  };
  const a=draw(145000,false),c=draw(145400,false);
  assert.equal(a.length,2);assert.notDeepEqual(a,c);
  assert.deepEqual(draw(145000,true),draw(145400,true));
});

test('player strategy cast caption lasts 800 game ms, freezes on pause and clears on restore',()=>{
  const s=new GameSession({storage:{async read(){return null;},async write(){throw Error('render must not save');},async remove(){}},now:()=>0,random:()=>.3,notify:()=>{},events:()=>{}});
  const p=freshProfile(0,'cast-seal'),b=createBattle('A01',{strategyLoadout:BASE_ACTIVE_IDS,id:'cast-seal',ruleRevision:'1.8'});
  p.activeMatch={battle:b,firstBattle:false};s.profile=p;s.page='battle';
  const d=canvasRecorder(),v=new GameView(d.ctx,s);v.viewport={width:390,height:844,top:48,bottom:16};v.draw(0);
  const checkCaption=(id:'supply'|'feint',name:string,expected:boolean)=>{
    const slot=v.regions.find(r=>r.id==='card-'+id)!;
    const labels=d.texts.filter(t=>t.text===name);
    assert.equal(labels.filter(t=>t.y>=slot.y&&t.y<=slot.y+slot.h).length,1,'the full card title stays after the cast caption expires');
    assert.ok(slot.label.includes(name),'the accessible name stays available');
    assert.equal(labels.filter(t=>t.y<slot.y).length,expected?1:0,'only the field caption expires');
  };
  v.events([{id:1,type:'card',reason:'supply',faction:'P',targetId:b.camps[0]!.id,amount:10,atMs:0}]);
  d.texts.length=0;b.gameMs=200;v.draw(200);checkCaption('supply','奇兵天降',true);
  d.texts.length=0;b.gameMs=799;v.draw(900);checkCaption('supply','奇兵天降',true);
  d.texts.length=0;b.gameMs=800;v.draw(901);checkCaption('supply','奇兵天降',false);
  b.gameMs=1000;
  v.events([{id:2,type:'card',reason:'feint',faction:'P',targetId:b.camps[1]!.id,atMs:b.gameMs}]);
  d.texts.length=0;b.gameMs=1050;v.draw(1050);checkCaption('feint','火烧连营',true);
  s.restorationVersion++;d.texts.length=0;b.gameMs=1100;v.draw(1100);checkCaption('feint','火烧连营',false);
});
