import test from 'node:test';
import assert from 'node:assert/strict';
import {campPennant,CAMP_COUNT_FONT} from '../src/render/art.ts';
import {PLAQUE,plaquePigment,plaqueGradient} from '../src/render/plaque-material.ts';
import {canvasRecorder} from './canvas-recorder.ts';

test('round troop badges retain every exact digit with bold text and ink outline',()=>{
  for(const value of [0,23,9999,Number.MAX_SAFE_INTEGER]){
    const d=canvasRecorder();let outlined=false;d.ctx.strokeText=(text)=>{outlined=text===String(value)&&d.ctx.strokeStyle===PLAQUE.ink;};
    campPennant(d.ctx,100,200,value,'P');assert.equal(d.texts.length,1);assert.equal(d.texts[0]!.text,String(value));assert.equal(d.texts[0]!.x,100);assert.equal(d.texts[0]!.y,200);assert.ok(outlined);assert.equal(d.depth(),0);
  }
  assert.match(CAMP_COUNT_FONT,/^800 18px /);
});
test('five mineral pigments have exactly the specified vertical gradient and reuse resources',()=>{
  const d=canvasRecorder(),stops:string[][]=[];d.ctx.createLinearGradient=()=>{const colors:string[]=[];stops.push(colors);return {addColorStop(_at:number,color:string){colors.push(color);}} as CanvasGradient;};
  for(const id of ['P','E1','E2','E3',null] as const){const first=plaqueGradient(d.ctx,id);for(let frame=0;frame<100;frame++)assert.equal(plaqueGradient(d.ctx,id),first);assert.deepEqual(stops.at(-1),[...plaquePigment(id)]);}
  assert.equal(stops.length,5);assert.equal(new Set(stops.map(s=>s.join(':'))).size,5);
});
test('invalid values do not draw, round or leak state',()=>{
  for(const value of [-1,.5,NaN,Infinity,Number.MAX_SAFE_INTEGER+1]){const d=canvasRecorder();campPennant(d.ctx,100,200,value,'P');assert.equal(d.texts.length,0);assert.equal(d.depth(),0);}
});
test('three fixed slots light from left to right for all owners, unknown tiers have no marks',()=>{
  for(const owner of ['P','E','E1','E2','E3',null] as const)for(const tier of [1,2,3,0,1.5,4,NaN,undefined]){
    const d=canvasRecorder(),cells:string[]=[];
    d.ctx.fillRect=(x,y,w,h)=>{if(w===6&&h===5){assert.equal(x,-11+cells.length*8);assert.equal(y,-23);cells.push(String(d.ctx.fillStyle));}};
    campPennant(d.ctx,100,200,140,owner,false,tier);
    const lit=tier===3?'#FFC342':tier===2?'#E0EDF5':'#EBA65E';
    assert.deepEqual(cells,tier===1||tier===2||tier===3?[1,2,3].map(i=>i<=tier?lit:'#514537'):[]);
    assert.deepEqual(d.texts.map(t=>t.text),['140']);assert.equal(d.depth(),0);
  }
});
test('white counts retain at least 4.5 contrast against both ends of every pigment',()=>{
  const lum=(hex:string)=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((n,v,i)=>n+v*[.2126,.7152,.0722][i]!,0);
  for(const owner of ['P','E1','E2','E3',null] as const)for(const base of plaquePigment(owner))assert.ok((lum('#FFFFFF')+.05)/(lum(base)+.05)>=4.5);
});
