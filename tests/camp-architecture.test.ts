import test from 'node:test';
import assert from 'node:assert/strict';
import { CAMP_ART_BOX, drawCampArchitecture } from '../src/render/camp-architecture.ts';
import { loadArt, type ArtImage } from '../src/render/assets.ts';
import type { CampType } from '../src/core/types.ts';

const kinds=['barracks','archery','relay','fort'] as const;
type Call={op:string;args:unknown[];fill:unknown;alpha:unknown};
function drawing(failImage=false){
  const calls:Call[]=[],initial={globalAlpha:.35,fillStyle:'pink',strokeStyle:'cyan',lineWidth:4,lineCap:'butt',lineJoin:'miter'};
  let state:Record<string,unknown>={...initial};const stack:Record<string,unknown>[]=[];
  const ctx=new Proxy({}, {get(_t,key){if(key in state)return state[String(key)];return(...args:unknown[])=>{
    calls.push({op:String(key),args,fill:state.fillStyle,alpha:state.globalAlpha});
    for(const value of args)if(typeof value==='number')assert.ok(Number.isFinite(value));
    if(key==='save')stack.push({...state});
    if(key==='restore'){assert.ok(stack.length);state=stack.pop()!;}
    if(key==='drawImage'&&failImage)throw Error('image unavailable');
  };},set(_t,key,value){state[String(key)]=value;return true;}}) as CanvasRenderingContext2D;
  return {ctx,calls,balanced(){assert.equal(stack.length,0);assert.deepEqual(state,initial);}};
}
async function loaded(){
  await loadArt(()=>{
    const image={width:656,height:656,onload:null,onerror:null} as unknown as ArtImage;
    Object.defineProperty(image,'src',{set(){queueMicrotask(()=>image.onload?.(new Event('load')));}});return image;
  });
}

test('city frames grow in small steps around a common floor',()=>{
  assert.deepEqual(CAMP_ART_BOX,{1:{width:46,height:39},2:{width:51,height:44},3:{width:55,height:49}});
});

for(const type of kinds)test(`${type} grows from open camp to a court and full-height twin towers without relying on text`,async()=>{
  await loaded();
  for(const size of [14,28,42]){
    const widths:number[]=[],topEdges:number[]=[];
    for(const tier of [1,2,3] as const){
      const d=drawing();drawCampArchitecture(d.ctx,80,90,size,type,tier,'P');d.balanced();
      assert.deepEqual(d.calls.find(c=>c.op==='translate')?.args,[80,90]);
      assert.deepEqual(d.calls.find(c=>c.op==='scale')?.args,[size/28,size/28]);
      const {width:boxW,height:boxH}=CAMP_ART_BOX[tier];
      const images=d.calls.filter(c=>c.op==='drawImage');assert.equal(images.length,1,'each type and tier is one complete settlement');
      const [x,y,w,h]=images[0]!.args.slice(5) as number[];
      assert.ok(w!<=boxW!+1e-10&&h!<=boxH!+1e-10);
      assert.ok(Math.abs(w!-boxW!)<1e-10||Math.abs(h!-boxH!)<1e-10);
      assert.equal(d.calls.some(c=>c.op==='clip'),false,'the roof and flanking towers remain intact');
      assert.ok(Math.abs(x!+w!/2)<1e-10&&Math.abs(y!+h!-22)<1e-10);
      widths.push(w!);
      topEdges.push(Math.min(...images.map(c=>Number(c.args[6]))));
      assert.ok(!d.calls.some(c=>c.op==='stroke'||c.op==='fillRect'),'normal artwork never adds flat Canvas pillars');
      assert.equal(d.calls.filter(c=>c.op==='fill').length,0,'painted tiles remain untouched');
      assert.ok(!d.calls.some(c=>/Text/.test(c.op)));
      const other=drawing();drawCampArchitecture(other.ctx,80,90,size,type,tier,'E1');other.balanced();
      assert.deepEqual(other.calls,d.calls,'ownership cannot tint pixels or change tier geometry');
    }
    assert.ok(widths[1]!>widths[0]!&&widths[2]!>widths[0]!);
    // The tall guard tower is slightly slimmer at tier three. Do not stretch its crop.
    assert.ok(Math.abs(widths[2]!/widths[1]!-1)<.06&&widths[2]! < 1.2*widths[0]!);
    for(const i of [1,2])assert.ok(topEdges[i-1]!-topEdges[i]!>=4&&topEdges[i-1]!-topEdges[i]!<=6);
  }
});

test('painted camps show only the atlas for all owners and neutral territory',async()=>{
  await loaded();
  for(const type of kinds)for(const tier of [1,2,3]){
    for(const owner of ['P','E','E1','E2','E3',null] as const){
      const d=drawing();drawCampArchitecture(d.ctx,0,0,28,type,tier,owner);d.balanced();
      assert.deepEqual(d.calls.map(c=>c.op),['save','translate','scale','drawImage','restore']);
      assert.equal(d.calls.find(c=>c.op==='drawImage')!.alpha,.35);
    }
  }
});

test('raster failure immediately leaves a distinct text caption for each preview',async()=>{
  const geometries=new Set<string>();
  for(const type of kinds)for(const tier of [1,2,3]){
    await loaded();const d=drawing(true);drawCampArchitecture(d.ctx,0,0,28,type,tier,'P');d.balanced();
    assert.equal(d.calls.filter(c=>c.op==='drawImage').length,1,'one failed atlas draw is enough to trigger the caption');
    assert.ok(!d.calls.some(c=>['fillRect','moveTo','stroke','lineTo','clip'].includes(c.op)));
    assert.equal(d.calls.filter(c=>c.op==='fillText').length,1);
    const second=drawing();drawCampArchitecture(second.ctx,0,0,28,type,tier,'P');second.balanced();
    assert.ok(!second.calls.some(c=>c.op==='drawImage'));
    geometries.add(JSON.stringify(second.calls));
  }
  assert.equal(geometries.size,12);
});

test('capturing neutral camps preserves the original roof and wall art',async()=>{
  await loaded();
  for(const type of kinds)for(const tier of [1,2,3]){
    const d=drawing();drawCampArchitecture(d.ctx,0,0,28,type,tier,null);d.balanced();
    const neutral=[...d.calls];
    const start=d.calls.length;drawCampArchitecture(d.ctx,0,0,28,type,tier,'P');d.balanced();
    const captured=d.calls.slice(start),fresh=drawing();drawCampArchitecture(fresh.ctx,0,0,28,type,tier,'P');fresh.balanced();
    assert.deepEqual(captured,fresh.calls);assert.deepEqual(captured,neutral);
  }
});

test('missing previews do not fabricate a different building after ownership changes',async()=>{
  for(const type of kinds)for(const tier of [1,2,3]){
    await loaded();const d=drawing(true);drawCampArchitecture(d.ctx,0,0,28,type,tier,null);d.balanced();
    const other=drawing();drawCampArchitecture(other.ctx,0,0,28,type,tier,'P');other.balanced();
    assert.deepEqual(d.calls.filter(c=>c.op!=='drawImage'),other.calls);
  }
});
test('valid tower aim keeps its world direction and length at each tier, with assets or fallback',async()=>{
  for(const fail of [false,true])for(const tier of [1,2,3])for(const aim of [0,.37,Math.PI/2,Math.PI,-Math.PI/2]){
    await loaded();const d=drawing(fail);drawCampArchitecture(d.ctx,80,90,28,'fort',tier,'P',aim);d.balanced();
    const end=d.calls.filter(c=>c.op==='lineTo').at(-1)!.args as number[];
    assert.ok(Math.abs(end[0]!-Math.cos(aim)*Math.hypot(24,5))<1e-10);
    assert.ok(Math.abs(end[1]!-Math.sin(aim)*Math.hypot(24,5))<1e-10);
    assert.equal(d.calls.filter((c,i)=>c.op==='lineTo'&&d.calls[i-1]?.op==='moveTo'&&d.calls[i-1]!.args.every(value=>value===0)).length,1,'fallback does not paint a second, scaled aim shaft');
  }
});

test('missing towers never fabricate a shaft for absent and non-finite aim',async()=>{
  for(const tier of [1,2,3])for(const aim of [undefined,NaN,Infinity,-Infinity]){
    await loaded();const d=drawing(true);drawCampArchitecture(d.ctx,0,0,28,'fort',tier,'P',aim);d.balanced();
    const shafts=d.calls.filter((c,i)=>c.op==='lineTo'&&d.calls[i-1]?.op==='moveTo'&&d.calls[i-1]!.args.every(value=>value===0));
    assert.equal(shafts.length,0);
  }
});

test('invalid positions, sizes and types do not partially paint; unsupported tiers clamp deterministically',async()=>{
  await loaded();
  for(const [x,y,size]of [[NaN,0,28],[0,Infinity,28],[0,0,0],[0,0,-1],[0,0,Infinity]]){
    const d=drawing();drawCampArchitecture(d.ctx,x!,y!,size!,'fort',1,'P');assert.deepEqual(d.calls,[]);d.balanced();
  }
  const invalid=drawing();drawCampArchitecture(invalid.ctx,0,0,28,'unknown' as CampType,1,'P');assert.deepEqual(invalid.calls,[]);
  for(const [tier,expected]of [[NaN,1],[Infinity,1],[-1,1],[1.9,1],[4,3]]){
    const a=drawing(),b=drawing();drawCampArchitecture(a.ctx,0,0,28,'archery',tier!,'P');drawCampArchitecture(b.ctx,0,0,28,'archery',expected!,'P');
    a.balanced();b.balanced();assert.deepEqual(a.calls,b.calls);
  }
});
