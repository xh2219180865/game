import test from 'node:test';
import assert from 'node:assert/strict';
import {campPennant} from '../src/render/art.ts';
import {campCapacity,emptyPassives} from '../src/core/config.ts';
import {PLAQUE,CAMP_RADIUS,capacityRim} from '../src/render/plaque-material.ts';
import {canvasRecorder} from './canvas-recorder.ts';
import {drawCityPlaque} from '../src/render/city-identity.ts';
import {createBattle} from '../src/core/battle.ts';

test('capacity tracks the effective limit clockwise, turns amber at 90% and clamps excess troops',()=>{
  const expanded=campCapacity({tier:1},{passives:{...emptyPassives(),fortification:4}});assert.ok(expanded>50);
  for(const capacity of [100,expanded,0,-1,NaN,Infinity]){
    for(const value of [0,1,50,85,89,90,99,100,140,Math.ceil(expanded*.9)-1,Math.ceil(expanded*.9)]){
      const d=canvasRecorder(),c=d.ctx,arcs:number[][]=[];
      let current:number[]=[],ink='',bars=0;
      const text=c.fillText.bind(c);c.fillText=(s,x,y)=>{ink=String(c.fillStyle);text(s,x,y);};
      c.fillRect=(_x,_y,_w,h)=>{if(h<=2)bars++;};
      const fraction=Number.isFinite(capacity)&&capacity>0?Math.min(1,value/capacity):0;
      c.arc=(...args:number[])=>{current=args;};
      c.stroke=()=>{
        if(c.lineWidth!==2.5)return;
        assert.equal(c.strokeStyle,fraction>=.9?PLAQUE.warmRim:capacityRim('P'));
        arcs.push(current);
      };
      campPennant(c,100,100,value,'P',false,2,false,0,true,false,capacity);
      assert.equal(arcs.length,fraction>0?1:0);
      if(fraction>0){
        const [x,y,r,start,end]=arcs[0]!;
        assert.deepEqual([x,y,r+1.25,start],[0,0,CAMP_RADIUS,-Math.PI/2]);
        assert.ok(Math.abs((end-start)/(2*Math.PI)-fraction)<1e-9);
      }
      assert.equal(ink,'#FFFFFF');assert.equal(bars,0);assert.equal(d.depth(),0);
      assert.equal(d.texts[0]!.size,18);assert.equal(d.texts[0]!.text,String(value));
    }
  }
});
test('round troop badge alone keeps the same radius for one, two and three digits',()=>{
  const b=createBattle('A01',{id:'compact',ruleRevision:'1.8'}),before=JSON.stringify(b);
  for(const garrison of [8,43,140]){
    const camp={...b.camps[0]!,ability:'tower' as const,garrison},d=canvasRecorder(),arcs:number[]=[];
    d.ctx.arc=(x,y,r)=>{assert.equal(x,0);assert.equal(y,0);arcs.push(r);};
    drawCityPlaque(d.ctx,{x:100,y:100,width:36},camp,50,0,false,false,true);
    assert.deepEqual(d.texts.map(t=>t.text),[String(garrison)]);
    assert.deepEqual(arcs,[CAMP_RADIUS,CAMP_RADIUS-2.9,CAMP_RADIUS-1.25,CAMP_RADIUS+1],'inner bronze ring, capacity arc and upgrade rim');
    assert.equal(JSON.stringify(b),before);assert.equal(d.depth(),0);
  }
});

test('the troop badge never shares the text area and upgrade glow only pulses when eligible',async()=>{
  const {loadArt}=await import('../src/render/assets.ts');
  const {campPennantWidth}=await import('../src/render/art.ts');
  await loadArt(()=>({width:115,height:44,onload:null,onerror:null,get src(){return 'assets/art/plaque-frame.png';},set src(_value:string){this.onload?.call(this as HTMLImageElement,new Event('load'));}}));
  const b=createBattle('A01',{id:'textured',ruleRevision:'1.8'}),camp=b.camps[0]!;
  camp.owner='P';camp.tier=1;camp.ability='grain';
  let priorWidth=0;
  for(const value of [8,43,140]){
    camp.garrison=value;const before=JSON.stringify(b),d=canvasRecorder(),width=campPennantWidth(d.ctx,value),inks:string[]=[];
    const fill=d.ctx.fillText.bind(d.ctx);d.ctx.fillText=(s,x,y)=>{inks.push(String(d.ctx.fillStyle));fill(s,x,y);};
    drawCityPlaque(d.ctx,{x:100,y:100,width},camp,50,0,false,false,true);
    assert.deepEqual(d.images,[]);assert.ok(width>=priorWidth);priorWidth=width;
    assert.deepEqual(d.texts.map(t=>t.text),[String(value)]);assert.equal(d.texts[0]!.x,100);
    assert.ok(d.texts[0]!.left>=100-width/2+6);assert.ok(d.texts[0]!.right<=100+width/2-6);
    assert.deepEqual(inks,['#FFFFFF']);assert.equal(JSON.stringify(b),before);assert.equal(d.depth(),0);
  }
  function glow(clock:number,reduced:boolean,ready:boolean,tier=1){
    const d=canvasRecorder();const alphas:number[]=[];d.ctx.stroke=()=>{if(d.ctx.strokeStyle===PLAQUE.upgrade)alphas.push(d.ctx.globalAlpha);};
    campPennant(d.ctx,100,100,43,'P',false,tier,false,clock,reduced,ready,50);return alphas;
  }
  assert.notDeepEqual(glow(0,false,true),glow(500,false,true));assert.deepEqual(glow(0,true,true),glow(500,true,true));
  assert.deepEqual(glow(0,false,false),[]);assert.deepEqual(glow(0,false,true,3),[]);
});

test('each recruiting faction uses its own rim until the same amber warning threshold',()=>{
  const rims=new Set<string>();
  for(const owner of ['P','E1','E2','E3'] as const)for(const value of [89,90,100,101]){
    const d=canvasRecorder(),arcs:string[]=[];
    d.ctx.stroke=()=>{if(d.ctx.lineWidth===2.5)arcs.push(String(d.ctx.strokeStyle));};
    campPennant(d.ctx,0,0,value,owner,false,2,false,0,true,false,100);
    assert.deepEqual(arcs,[value<90?capacityRim(owner):PLAQUE.warmRim]);
    if(value<90)rims.add(arcs[0]!);
    assert.equal(d.depth(),0);
  }
  assert.equal(rims.size,4);assert.equal(capacityRim('E'),capacityRim('E1'));
  assert.ok(!rims.has(capacityRim(null)));
});

test('neutral cities always have a single cool iron rim, even when selected or over capacity',()=>{
  for(const value of [0,50,89,90,100,140])for(const capacity of [100,undefined,NaN,0])for(const selected of [false,true]){
    const d=canvasRecorder(),strokes:string[]=[],radii:number[]=[];
    d.ctx.arc=(_x,_y,r)=>radii.push(r);
    d.ctx.stroke=()=>{assert.ok(d.ctx.lineWidth<=1.5);strokes.push(String(d.ctx.strokeStyle));};
    campPennant(d.ctx,0,0,value,null,selected,1,true,0,false,true,capacity);
    assert.deepEqual(radii,[CAMP_RADIUS]);
    assert.deepEqual(strokes,['#71808E']);
    assert.deepEqual(d.texts.map(t=>t.text),[String(value)]);assert.equal(d.depth(),0);
  }
});
