import {loadPaintedFixture} from './painted-fixture.ts';
import {COMBO_RULES} from '../src/core/strategy-combos.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { ComboCinematic } from '../src/render/combo-cinematic.ts';
import { createBattle } from '../src/core/battle.ts';
import type { BattleEvent } from '../src/core/types.ts';
import { canvasRecorder } from './canvas-recorder.ts';

test('ComboCinematic renders Tier 1, Tier 2 and Tier 3 spectacles with balanced Canvas state, game-ms pause freeze and reducedMotion', () => {
  const b = createBattle('A01', { id: 'cinematic', topology: { version: 4, template: 'radial', seed: 101 } });
  const target = b.camps[0]!;
  const fx = new ComboCinematic();
  const project = (x: number, y: number) => ({ x, y });

  // Tier 1: normal strategy cast
  const e1: BattleEvent = { id: 1, atMs: 1000, type: 'card', faction: 'P', targetId: target.id, reason: 'supply', amount: 10 };
  b.gameMs = 1100;
  fx.consume(b, [e1]);
  assert.notEqual(fx.shake(b.gameMs,false),0);assert.equal(fx.shake(1150,false),0);assert.equal(fx.shake(1100,true),0);
  const d1 = canvasRecorder();
  fx.draw(d1.ctx, b, 390, 844, 44, 740, false, project);
  assert.equal(d1.depth(), 0, 'Tier 1 balances save/restore');
  assert.ok(d1.texts.some(t => t.text.includes('奇兵天降')));

  // Tier 2: heavy cast shakes screen when motion is enabled, silent when reduced
  const e2: BattleEvent = { id: 2, atMs: 2000, type: 'card', faction: 'P', targetId: target.id, reason: 'barrage', amount: 6 };
  b.gameMs = 2050;
  fx.consume(b, [e2]);
  assert.notEqual(fx.shake(b.gameMs, false), 0, 'Tier 2 shakes screen');
  assert.equal(fx.shake(b.gameMs, true), 0, 'reducedMotion disables shake');
  const d2 = canvasRecorder();
  fx.draw(d2.ctx, b, 390, 844, 44, 740, false, project);
  assert.equal(d2.depth(), 0, 'Tier 2 balances save/restore');
  assert.ok(d2.texts.some(t => t.text.includes('万箭齐发')));

  // Tier 3: Combo Ultimate displays the ink ribbon and overrides Tier 1/2
  const e3: BattleEvent = { id: 3, atMs: 3000, type: 'card', faction: 'P', targetId: target.id, reason: 'barrage', amount: 10, combo: 'firestorm' };
  b.gameMs = 3100;
  fx.consume(b, [e3]);
  assert.ok(Math.abs(fx.shake(b.gameMs, false)) > 0, 'Tier 3 gives a short pulse');
  const d3 = canvasRecorder();
  fx.draw(d3.ctx, b, 390, 844, 44, 740, false, project);
  assert.equal(d3.depth(), 0, 'Tier 3 balances save/restore');
  assert.ok(d3.texts.some(t => t.text === '【火矢焚天】'));
  assert.equal(d3.texts.find(t=>t.text.includes('火矢焚天'))!.y,target.y-94);

  // Pause freeze: drawing repeatedly at same gameMs produces identical output
  const dFrozen = canvasRecorder();
  fx.draw(dFrozen.ctx, b, 390, 844, 44, 740, true, project);
  assert.equal(dFrozen.depth(), 0);
  assert.ok(dFrozen.texts.some(t => t.text === '【火矢焚天】'));

  const overlap=canvasRecorder();
  fx.draw(overlap.ctx,b,390,844,44,740,true,project,true);
  const strip=overlap.texts.find(t=>t.text==='【火矢焚天】')!;
  assert.ok(strip.y-strip.size/2>44+80&&strip.y+strip.size/2<44+100);
  assert.equal(overlap.depth(),0);

  // Expiry & reset
  b.gameMs = 5000;
  const dAfter = canvasRecorder();
  fx.draw(dAfter.ctx, b, 390, 844, 44, 740, false, project);
  assert.equal(dAfter.depth(), 0);
  assert.equal(dAfter.texts.length, 0, 'expired spectacle draws nothing');
  fx.reset();
  assert.equal(fx.shake(3100, false), 0);
});

test('six combo effects have distinct artwork, freeze with game time and end at 1200 ms',async()=>{
  await loadPaintedFixture();
  const b=createBattle('A01',{id:'combinations'}),effects=new Set<string>();
  for(const combo of ['raid','firestorm','fortress','muster','cutoff','return'] as const){
    b.gameMs=500;
    const fx=new ComboCinematic();
    fx.consume(b,[{type:'card',faction:'P',id:1,atMs:500,combo,targetId:b.camps[0]!.id}]);
    const draw=(age:number,reduced=false)=>{
      b.gameMs=500+age;const d=canvasRecorder(),ops:unknown[]=[];
      for(const key of ['lineTo','ellipse','drawImage'] as const)d.ctx[key]=(...args:unknown[])=>{ops.push([key,...(key==='drawImage'?args.slice(1):args)]);};
      fx.draw(d.ctx,b,390,844,44,700,reduced,()=>({x:200,y:400}));
      assert.equal(d.depth(),0);return {ops,labels:d.texts.map(v=>v.text)};
    };
    const frame=draw(820);
    assert.ok(frame.ops.length);effects.add(JSON.stringify(frame.ops));
    assert.deepEqual(draw(820),frame);
    assert.deepEqual(draw(180,true),draw(850,true));
    if(combo==='return')assert.ok(frame.labels.includes('−'+COMBO_RULES.return.refundMs/1000+'s'));
    if(combo==='muster')assert.ok(!frame.labels.some(t=>/^\+\d+$/.test(t)),'the cinematic must not duplicate the actual troop receipt');
    assert.ok(fx.slots(1699)>0);assert.deepEqual(draw(1200),{ops:[],labels:[]});assert.equal(fx.slots(1700),0);
  }
  assert.equal(effects.size,6);
});

test('combo hits peak at 1.8–2.3px, queue reserves the next effect before drawing, and quiet mode never shakes',()=>{
  const fx=new ComboCinematic(),b=createBattle('A01',{id:'queued'});
  fx.consume(b,[{type:'card',id:1,atMs:0,combo:'raid'},{type:'card',id:2,atMs:0,combo:'firestorm'}]);
  const peak=Math.max(...Array.from({length:220},(_,t)=>Math.abs(fx.shake(t,false))));
  assert.ok(peak>=1.8&&peak<=2.3);assert.equal(fx.shake(11,true),0);assert.equal(fx.shake(220,false),0);
  assert.equal(fx.slots(1199),7);assert.equal(fx.slots(1200),14);assert.equal(fx.slots(2400),0);
});

test('a combo strikes on the first frame and its calligraphy fits the clear space between city counts',()=>{
  const fx=new ComboCinematic(),b=createBattle('A01',{id:'ribbon'});
  fx.consume(b,[{id:1,type:'capture',faction:'P',atMs:0,combo:'raid'}]);
  assert.ok(Math.abs(fx.shake(0,false))>=1);
  assert.ok(fx.shake(0,false)*fx.shake(35,false)<0);
  assert.equal(fx.shake(0,true),0);
  const frame=(at:number,quiet=false)=>{
    b.gameMs=at;
    const d=canvasRecorder(),walls=[{x:0,y:150,w:88,h:400},{x:302,y:150,w:88,h:400}];
    fx.draw(d.ctx,b,390,844,44,704,quiet,()=>({x:52,y:450}),false,false,walls);
    const title=d.texts.find(t=>t.text==='【烈焰奇袭】')!;
    assert.ok(title.visible&&title.left>=88&&title.right<=302);
    assert.ok(walls[2]!.x>=88&&walls[2]!.x+walls[2]!.w<=302);
    assert.equal(d.depth(),0);
    return title;
  };
  const hit=frame(140);
  assert.ok(hit.size>frame(600).size);
  assert.deepEqual(frame(140,true),frame(600,true));
});

test('a marching count blocking the whole centre column pushes the order name aside',()=>{
  const fx=new ComboCinematic(),b=createBattle('A01',{id:'labels'});
  fx.consume(b,[{id:1,atMs:0,type:'dispatch',reason:'march',faction:'P',sourceId:b.camps[0]!.id,targetId:b.camps[1]!.id}]);
  b.gameMs=400;
  const count={x:138,y:180,w:44,h:150},obstacles=[count],d=canvasRecorder();
  fx.draw(d.ctx,b,320,568,16,490,false,()=>({x:160,y:315}),false,false,obstacles);
  const name=obstacles[1]!;
  assert.ok(d.texts[0]?.visible);
  assert.ok(name.x+name.w<count.x||name.x>count.x+count.w);
  assert.equal(d.depth(),0);
});

test('all eight casts get distinct, bounded game-clock accents and respect reduced motion',async()=>{
  await loadPaintedFixture();
  const b=createBattle('A01',{id:'orders'});
  const casts=new Set<string>();
  for(const reason of ['march','recall','supply','barrage','mobilize','feint','rampart','ambush']){
    b.gameMs=0;
    const fx=new ComboCinematic();
    fx.consume(b,[{id:1,atMs:0,type:reason==='march'?'dispatch':'card',faction:'P',sourceId:b.camps[0]!.id,targetId:b.camps[1]!.id,reason}]);
    const peak=Math.max(...Array.from({length:150},(_,i)=>Math.abs(fx.shake(i,false))));
    assert.ok(peak>=.5&&peak<=1,reason);
    assert.equal(fx.shake(150,false),0);
    assert.equal(fx.shake(12,true),0);
    assert.ok(fx.castSlots(10)>0&&fx.castSlots(10)<=6);
    const frame=(time:number,reduced=false)=>{
      b.gameMs=time;
      const d=canvasRecorder(),ops:unknown[]=[];
      for(const op of ['moveTo','lineTo','ellipse','drawImage'] as const)
        d.ctx[op]=(...args:unknown[])=>{ops.push([op,...(op==='drawImage'?args.slice(1):args)]);};
      fx.draw(d.ctx,b,320,568,16,490,reduced,()=>({x:155,y:325}));
      assert.equal(d.depth(),0);
      return {ops,labels:d.texts.map(t=>t.text)};
    };
    const cast=frame(360);
    assert.ok(cast.ops.length,reason);
    assert.deepEqual(frame(360),cast);
    casts.add(JSON.stringify(cast.ops));
    assert.deepEqual(frame(420,true),{ops:[],labels:cast.labels});
    assert.deepEqual(frame(800),{ops:[],labels:[]});
  }
  assert.equal(casts.size,8);
});
