import test from 'node:test';
import assert from 'node:assert/strict';
import {campPennant} from '../src/render/art.ts';
import {campCapacity,emptyPassives} from '../src/core/config.ts';
import {PLAQUE} from '../src/render/plaque-material.ts';
import {canvasRecorder} from './canvas-recorder.ts';
import {drawCityPlaque} from '../src/render/city-identity.ts';
import {createBattle} from '../src/core/battle.ts';

test('capacity only changes number ink at 85% of effective capacity; no progress bar',()=>{
  const capacity=campCapacity({tier:1},{passives:{...emptyPassives(),fortification:4}});assert.ok(capacity>50);
  for(const value of [0,Math.ceil(capacity*.85)-1,Math.ceil(capacity*.85),capacity,capacity+10]){
    const d=canvasRecorder();let ink='',bars=0;const text=d.ctx.fillText.bind(d.ctx);d.ctx.fillText=(s,x,y)=>{ink=String(d.ctx.fillStyle);text(s,x,y);};d.ctx.fillRect=(_x,_y,_w,h)=>{if(h<=2)bars++;};
    campPennant(d.ctx,100,100,value,'P',false,2,false,0,true,false,capacity);
    assert.equal(ink,value/capacity>=.85?PLAQUE.warmText:PLAQUE.paper);assert.equal(bars,0);assert.equal(d.depth(),0);assert.equal(d.texts[0]!.size,14);
  }
  for(const capacity of [0,-1,NaN,Infinity]){const d=canvasRecorder();let ink='';d.ctx.fillText=()=>{ink=String(d.ctx.fillStyle);};campPennant(d.ctx,100,100,30,'P',false,1,false,0,true,false,capacity);assert.equal(ink,PLAQUE.paper);assert.equal(d.depth(),0);}
});
test('plaque contains only count and ability, stays inside 22px and never mutates the battle',()=>{
  const b=createBattle('A01',{id:'slim',ruleRevision:'1.8'}),camp=b.camps[0]!;const before=JSON.stringify(b),d=canvasRecorder();let minY=Infinity,maxY=-Infinity,arcs=0;
  const point=(_x:number,y:number)=>{minY=Math.min(minY,y);maxY=Math.max(maxY,y);};d.ctx.moveTo=point;d.ctx.lineTo=point;d.ctx.arc=()=>{arcs++;};
  drawCityPlaque(d.ctx,{x:100,y:100,width:36},camp,50,0,false,false,true);
  assert.deepEqual(d.texts.map(t=>t.text),[String(camp.garrison),'粮']);assert.ok(maxY-minY<=22);assert.equal(arcs,0);assert.equal(JSON.stringify(b),before);assert.equal(d.depth(),0);
});

test('loaded plaque keeps exact counts inside the safe area, shares text baseline and only pulses when eligible',async()=>{
  const {loadArt}=await import('../src/render/assets.ts');
  const {campPennantWidth}=await import('../src/render/art.ts');
  await loadArt(()=>({width:115,height:44,onload:null,onerror:null,get src(){return 'assets/art/plaque-frame.png';},set src(_value:string){this.onload?.call(this as HTMLImageElement,new Event('load'));}}));
  const b=createBattle('A01',{id:'textured',ruleRevision:'1.8'}),camp=b.camps[0]!;
  camp.owner='P';camp.tier=1;camp.ability='grain';
  let priorWidth=0;
  for(const value of [8,43,140]){
    camp.garrison=value;const before=JSON.stringify(b),d=canvasRecorder(),width=campPennantWidth(d.ctx,value,true),inks:string[]=[];
    const fill=d.ctx.fillText.bind(d.ctx);d.ctx.fillText=(s,x,y)=>{inks.push(String(d.ctx.fillStyle));fill(s,x,y);};
    drawCityPlaque(d.ctx,{x:100,y:100,width},camp,50,0,false,false,true);
    assert.equal(d.images.length,3);assert.ok(width>priorWidth);priorWidth=width;
    assert.equal(d.texts[0]!.text,String(value));assert.equal(d.texts[1]!.text,'粮');assert.equal(d.texts[0]!.y,d.texts[1]!.y);
    assert.ok(d.texts[0]!.left>=100-width/2+7.5);assert.ok(d.texts[1]!.right<=100+width/2-7.5);
    assert.equal(inks[0],value>=42.5?'#f0c46c':'#efe3c8');assert.equal(JSON.stringify(b),before);assert.equal(d.depth(),0);
  }
  function glow(clock:number,reduced:boolean,ready:boolean,tier=1){
    const d=canvasRecorder();const alphas:number[]=[];d.ctx.stroke=()=>{if(d.ctx.strokeStyle==='#e5c87b')alphas.push(d.ctx.globalAlpha);};
    campPennant(d.ctx,100,100,43,'P',false,tier,false,clock,reduced,ready,50);return alphas;
  }
  assert.notDeepEqual(glow(0,false,true),glow(500,false,true));assert.deepEqual(glow(0,true,true),glow(500,true,true));
  assert.deepEqual(glow(0,false,false),[]);assert.deepEqual(glow(0,false,true,3),[]);
});
