import test from 'node:test';
import assert from 'node:assert/strict';
import { drawStrategyIllustration } from '../src/render/strategy-illustration.ts';
import { loadArt, ART_SOURCES, type ArtImage } from '../src/render/assets.ts';
import type { CardId } from '../src/core/types.ts';

type Call={op:string;args:unknown[]};
function canvas(failImage=false){
  const initial={globalAlpha:.6,fillStyle:'#123',strokeStyle:'#456',lineWidth:4};
  let state:Record<string,unknown>={...initial};const stack:Record<string,unknown>[]=[];const calls:Call[]=[],styles:{key:string;value:unknown}[]=[];
  const ctx=new Proxy({}, {
    get(_target,key){if(key in state)return state[String(key)];return(...args:unknown[])=>{
      calls.push({op:String(key),args});
      if(key==='createLinearGradient')return {addColorStop(){}};
      if(key==='save')stack.push({...state});if(key==='restore'){assert.ok(stack.length);state=stack.pop()!;}
      if(key==='drawImage'&&failImage)throw Error('image lost');
    };},set(_target,key,value){state[String(key)]=value;styles.push({key:String(key),value});return true;},
  }) as CanvasRenderingContext2D;
  return {ctx,calls,styles,balanced(){assert.equal(stack.length,0);assert.deepEqual(state,initial);}};
}
async function loaded(){
  await loadArt(()=>{
    const image={width:1536,height:1024,onload:null,onerror:null} as unknown as ArtImage;
    Object.defineProperty(image,'src',{set(value:string){Object.defineProperty(image,'src',{value,configurable:true});queueMicrotask(()=>image.onload?.(new Event('load')));},configurable:true});return image;
  });
}
const baseIds=['mobilize','march','supply','feint','farming','logistics','fortification'] as const;
const extraIds=['recall','ambush','barrage','rampart'] as const;
const ids=[...baseIds,...extraIds];
const crops=(d:ReturnType<typeof canvas>)=>d.calls.filter(c=>c.op==='drawImage').map(c=>[(c.args[0] as ArtImage).src,...c.args.slice(1,5)]);

test('ready strategy artwork uses one distinct painted object crop for each of the eleven cards',async()=>{
  await loaded();const windows=new Set<string>();
  for(const id of ids){const d=canvas();drawStrategyIllustration(d.ctx,0,0,70,34,id);d.balanced();const images=crops(d);
    assert.equal(images.length,1);assert.equal(images[0]![0],baseIds.some(card=>card===id)?ART_SOURCES.cards:ART_SOURCES.orders);windows.add(JSON.stringify(images[0]));
    assert.ok(!d.calls.some(c=>c.op==='fillText'),'names and exact stock remain caller-owned');
  }
  assert.equal(windows.size,11,'no strategy borrows another strategy illustration');
});

test('small and album illustrations are clipped, static and restore caller Canvas state',async()=>{
  await loaded();
  for(const [w,h]of [[66,34],[93,34],[44,44],[60,60],[72,64],[112,112],[150,210]])for(const id of ids){
    const a=canvas(),b=canvas();drawStrategyIllustration(a.ctx,9,17,w!,h!,id);drawStrategyIllustration(b.ctx,9,17,w!,h!,id);a.balanced();b.balanced();
    assert.deepEqual(a.calls,b.calls,'no time, random pose or mutable presentation state');
    assert.deepEqual(a.calls.find(c=>c.op==='rect')?.args,[9,17,w,h]);
    assert.ok(a.calls.some(c=>c.op==='clip'));
    assert.equal(crops(a).length,1,'all sizes keep only the intended close subject, without extra background camps');
    for(const c of a.calls)for(const arg of c.args)if(typeof arg==='number')assert.ok(Number.isFinite(arg));
  }
});

test('lost strategy sheets keep eleven distinct short names without substitute art',async()=>{
  const shapes=new Set<string>();
  for(const id of ids){
    await loaded();const fail=canvas(true);drawStrategyIllustration(fail.ctx,0,0,70,34,id);fail.balanced();
    assert.ok(crops(fail).length>0,'tries the correct image first');
    const fallback=canvas();drawStrategyIllustration(fallback.ctx,0,0,70,34,id);fallback.balanced();
    assert.equal(crops(fallback).length,0);assert.equal(fallback.calls.filter(c=>c.op==='fillText').length,1);
    assert.ok(!fallback.calls.some(c=>['moveTo','lineTo','arc','fill','stroke'].includes(c.op)));
    shapes.add(JSON.stringify(fallback.calls));
  }
  assert.equal(shapes.size,11);
});

test('square emblems center their subject while field orders leave room for inventory',async()=>{
  await loaded();
  for(const [w,h]of [[44,44],[60,60],[66,34],[93,34]]){
    const d=canvas();drawStrategyIllustration(d.ctx,9,17,w!,h!,'march');d.balanced();
    const field=h!<=48&&w!/h!>1.4;
    assert.deepEqual(d.calls.find(c=>c.op==='translate')?.args,[9+w!*(field?.36:.5),17+h!*.5]);
    const firstImage=d.calls.findIndex(c=>c.op==='drawImage');
    assert.ok(firstImage>0);
    assert.ok(!d.calls.slice(0,firstImage).some(c=>c.op==='fillRect'),'the vignette does not repaint a rectangular landscape over the caller’s material');
  }
});

test('invalid rectangles and card ids draw nothing',()=>{
  for(const box of [[NaN,0,70,34],[0,Infinity,70,34],[0,0,0,34],[0,0,70,-1],[0,0,Infinity,34],[Number.MAX_VALUE,0,Number.MAX_VALUE,34],[0,Number.MAX_VALUE,70,Number.MAX_VALUE]]){
    const d=canvas();drawStrategyIllustration(d.ctx,box[0]!,box[1]!,box[2]!,box[3]!,'supply');assert.equal(d.calls.length,0);d.balanced();
  }
  const d=canvas();drawStrategyIllustration(d.ctx,0,0,70,34,'unknown' as CardId);assert.equal(d.calls.length,0);d.balanced();
});

test('locked cards use the same original crops with grayscale where available and dimming on both platforms',async()=>{
  await loaded();
  for(const [w,h]of [[66,34],[44,44],[60,60],[150,210]])for(const id of ids){
    const a=canvas(),b=canvas();b.ctx.filter='none';
    for(const d of [a,b]){
      drawStrategyIllustration(d.ctx,9,17,w!,h!,id,true);
      assert.equal(crops(d).length,1);assert.ok(d.styles.some(s=>s.key==='globalAlpha'&&s.value===.3));
      assert.ok(!d.calls.some(c=>['fill','stroke','getImageData','putImageData','fillText'].includes(c.op)));
    }
    a.balanced();assert.equal(b.ctx.filter,'none');assert.deepEqual(crops(a),crops(b));
    assert.ok(b.styles.some(s=>s.key==='filter'&&s.value==='grayscale(100%)'));
  }
});
test('optional muted argument preserves the existing unlocked drawing contract',async()=>{
  await loaded();
  for(const id of ids){
    const a=canvas(),b=canvas();drawStrategyIllustration(a.ctx,0,0,60,60,id);drawStrategyIllustration(b.ctx,0,0,60,60,id,false);
    a.balanced();b.balanced();assert.deepEqual(a.calls,b.calls);assert.deepEqual(a.styles,b.styles);
  }
});

test('modern slots center every painted prop and fallback to text for the missing sheet',async()=>{
  await loaded();
  for(const id of ids){
    const d=canvas();drawStrategyIllustration(d.ctx,5,22,52,30,id,false,false);d.balanced();
    assert.deepEqual(d.calls.find(c=>c.op==='translate')!.args,[31,37]);
    assert.equal(crops(d).length,1);
    assert.ok(!d.calls.some(c=>c.op==='createLinearGradient'));
  }
  for(const id of extraIds){
    await loaded();
    const d=canvas(true);drawStrategyIllustration(d.ctx,5,22,52,30,id,false,false);d.balanced();
    assert.equal(crops(d)[0]![0],ART_SOURCES.orders);
    assert.equal(d.calls.filter(c=>c.op==='createLinearGradient'||c.op==='fill').length,0);
    assert.equal(d.calls.filter(c=>c.op==='fillText').length,1);
    const old=canvas();drawStrategyIllustration(old.ctx,5,22,52,30,'march');old.balanced();
    assert.equal(crops(old)[0]![0],ART_SOURCES.cards);
  }
});
