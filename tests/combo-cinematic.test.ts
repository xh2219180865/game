import {loadPaintedFixture} from './painted-fixture.ts';
import {COMBO_RULES} from '../src/core/strategy-combos.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { ComboCinematic } from '../src/render/combo-cinematic.ts';
import { createBattle } from '../src/core/battle.ts';
import type { BattleEvent } from '../src/core/types.ts';
import { drawFieldHeader } from '../src/render/battlefield-ui.ts';
import { canvasRecorder } from './canvas-recorder.ts';

test('ComboCinematic renders Tier 1, Tier 2 and Tier 3 spectacles with balanced Canvas state, game-ms pause freeze and reducedMotion', () => {
  const b = createBattle('A01', { id: 'cinematic', firstDragCompleted: true, topology: { version: 4, template: 'radial', seed: 101 }, pace: { version: 1, durationMs: 180000 } });
  const target = b.camps[0]!;
  const fx = new ComboCinematic();
  const project = (x: number, y: number) => ({ x, y });

  // Tier 1: normal strategy cast
  const e1: BattleEvent = { id: 1, atMs: 1000, type: 'card', faction: 'P', targetId: target.id, reason: 'supply', amount: 10 };
  b.gameMs = 1100;
  fx.consume(b, [e1]);
  assert.equal(fx.shake(b.gameMs, false), 0, 'Tier 1 does not shake screen');
  const d1 = canvasRecorder();
  fx.draw(d1.ctx, b, 390, 844, 44, 740, false, project);
  assert.equal(d1.depth(), 0, 'Tier 1 balances save/restore');
  assert.ok(d1.texts.some(t => t.text.includes('奇兵驰援')));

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

  // Tier 3: Combo Ultimate slams calligraphy ribbon and overrides Tier 1/2
  const e3: BattleEvent = { id: 3, atMs: 3000, type: 'card', faction: 'P', targetId: target.id, reason: 'barrage', amount: 10, combo: 'firestorm' };
  b.gameMs = 3100;
  fx.consume(b, [e3]);
  assert.ok(Math.abs(fx.shake(b.gameMs, false)) > 0, 'Tier 3 shakes strongly');
  const d3 = canvasRecorder();
  fx.draw(d3.ctx, b, 390, 844, 44, 740, false, project);
  assert.equal(d3.depth(), 0, 'Tier 3 balances save/restore');
  assert.ok(d3.texts.some(t => t.text === '【火矢焚天】'));
  assert.equal(d3.texts.find(t=>t.text.includes('火矢焚天'))!.y,44+66+17);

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
    if(combo==='muster')assert.ok(frame.labels.includes('+'+COMBO_RULES.muster.extraTroops));
    assert.ok(fx.slots(1699)>0);assert.deepEqual(draw(1200),{ops:[],labels:[]});assert.equal(fx.slots(1700),0);
  }
  assert.equal(effects.size,6);
});

test('combo hits peak at 4–6px, queue reserves the next effect before drawing, and quiet mode never shakes',()=>{
  const fx=new ComboCinematic(),b=createBattle('A01',{id:'queued'});
  fx.consume(b,[{type:'card',id:1,atMs:0,combo:'raid'},{type:'card',id:2,atMs:0,combo:'firestorm'}]);
  const peak=Math.max(...Array.from({length:150},(_,t)=>Math.abs(fx.shake(t,false))));
  assert.ok(peak>=4&&peak<=6);assert.equal(fx.shake(11,true),0);assert.equal(fx.shake(150,false),0);
  assert.equal(fx.slots(1199),7);assert.equal(fx.slots(1200),14);assert.equal(fx.slots(2400),0);
});

test('decisive clock pulses only at each of the last ten seconds and stays still in reduced motion',()=>{
  const size=(remainingMs:number,reduced=false)=>{
    const d=canvasRecorder();
    drawFieldHeader(d.ctx,320,47,'00:10','','',false,[],true,{clock:180000-remainingMs,remainingMs,reduced});
    assert.equal(d.depth(),0);return d.texts.find(v=>v.text==='00:10')!.size;
  };
  const base=size(10001);
  for(let n=1;n<=10;n++){
    assert.ok(size(n*1000)>base);
    assert.equal(size(n*1000,true),base);assert.equal(size(n*1000-320),base);
  }
  assert.equal(size(0),base);
});
