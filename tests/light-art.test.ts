import test from 'node:test';
import assert from 'node:assert/strict';
import {campPennant,CAMP_COUNT_FONT} from '../src/render/art.ts';
import {PLAQUE,plaquePigment,plaqueGradient} from '../src/render/plaque-material.ts';
import {canvasRecorder} from './canvas-recorder.ts';

test('carved plaques retain every exact digit with parchment serif text and ink outline',()=>{
  for(const value of [0,23,9999,Number.MAX_SAFE_INTEGER]){
    const d=canvasRecorder();let outlined=false;d.ctx.strokeText=(text)=>{outlined=text===String(value)&&d.ctx.strokeStyle===PLAQUE.ink;};
    campPennant(d.ctx,100,200,value,'P');assert.equal(d.texts.length,1);assert.equal(d.texts[0]!.text,String(value));assert.equal(d.texts[0]!.x,100);assert.equal(d.texts[0]!.y,200);assert.ok(outlined);assert.equal(d.depth(),0);
  }
  assert.ok(CAMP_COUNT_FONT.includes('Songti SC'));
});
test('five mineral pigments have exactly the specified vertical gradient and reuse resources',()=>{
  const d=canvasRecorder(),stops:string[][]=[];d.ctx.createLinearGradient=()=>{const colors:string[]=[];stops.push(colors);return {addColorStop(_at:number,color:string){colors.push(color);}} as CanvasGradient;};
  for(const id of ['P','E1','E2','E3',null] as const){const first=plaqueGradient(d.ctx,id);for(let frame=0;frame<100;frame++)assert.equal(plaqueGradient(d.ctx,id),first);assert.deepEqual(stops.at(-1),[...plaquePigment(id)]);}
  assert.equal(stops.length,5);assert.equal(new Set(stops.map(s=>s.join(':'))).size,5);
});
test('invalid values do not draw, round or leak state',()=>{
  for(const value of [-1,.5,NaN,Infinity,Number.MAX_SAFE_INTEGER+1]){const d=canvasRecorder();campPennant(d.ctx,100,200,value,'P');assert.equal(d.texts.length,0);assert.equal(d.depth(),0);}
});
test('quiet level rims add neither nails nor extra text',()=>{
  for(const owner of ['P','E1','E2','E3',null] as const)for(const tier of [1,2,3]){
    const d=canvasRecorder();let nails=0;d.ctx.moveTo=(_x,y)=>{if(y===-14)nails++;};campPennant(d.ctx,100,200,140,owner,false,tier);assert.equal(nails,0);assert.equal(d.texts.length,1);assert.equal(d.depth(),0);
  }
});
test('parchment counts retain at least 4.5 contrast against both ends of every pigment',()=>{
  const lum=(hex:string)=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((n,v,i)=>n+v*[.2126,.7152,.0722][i]!,0);
  for(const owner of ['P','E1','E2','E3',null] as const)for(const base of plaquePigment(owner))assert.ok((lum(PLAQUE.paper)+.05)/(lum(base)+.05)>=4.5);
});
