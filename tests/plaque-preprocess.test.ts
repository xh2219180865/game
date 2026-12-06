import test from 'node:test';
import assert from 'node:assert/strict';
import {PNG} from 'pngjs';
import {preparePlaque} from '../scripts/prepare-plaque.mjs';

function fixture(frame=true){
  const p=new PNG({width:240,height:160});p.data.fill(255);
  for(let y=50;y<110;y++)for(let x=20;x<220;x++){
    const edge=x<28||x>=212||y<58||y>=102,noise=(x*7+y*11)%22;
    const rgb=edge&&frame?[130,104,67]:[50+noise,54+noise,58+noise];p.data.set([...rgb,255],(y*240+x)*4);
  }
  // Detached dark corner stamp must be cropped, not treated as a second plaque.
  for(let y=140;y<150;y++)for(let x=210;x<230;x++)p.data.set([120,120,120,255],(y*240+x)*4);
  return PNG.sync.write(p);
}
test('center component excludes watermark, alpha is real, core is neutral and texture survives',()=>{
  const input=fixture(),copy=Buffer.from(input),result=preparePlaque(input),m=result.metadata,p=PNG.sync.read(result.png);
  assert.deepEqual(input,copy);assert.deepEqual(m.crop,{x:20,y:50,width:200,height:60});assert.equal(m.height,44);assert.equal(m.width,147);
  assert.equal(m.slices.left+m.slices.center+m.slices.right,m.width);assert.ok(m.slices.center>0);assert.ok(m.excludedComponents>=1);
  const tones=new Set();for(let y=m.insets.top;y<m.height-m.insets.bottom;y++)for(let x=m.insets.left;x<m.width-m.insets.right;x++){
    const i=(y*p.width+x)*4;assert.equal(p.data[i],p.data[i+1]);assert.equal(p.data[i+1],p.data[i+2]);assert.equal(p.data[i+3],82);tones.add(p.data[i]);
  }
  assert.ok(tones.size>1);assert.ok(p.data[3]>0&&p.data[3]<255);assert.ok(p.data.some((v,i)=>i%4===3&&v===255));
  assert.deepEqual(preparePlaque(input).png,result.png);
});
test('rejects invalid parameters, malformed images and ambiguous non-framed sources',()=>{
  for(const height of [0,15,44.5,257,NaN])assert.throws(()=>preparePlaque(fixture(),{height}),/Height/);
  for(const coreAlpha of [.1,.36,NaN])assert.throws(()=>preparePlaque(fixture(),{coreAlpha}),/alpha/);
  assert.throws(()=>preparePlaque(Buffer.from('invalid')));
  const blank=new PNG({width:64,height:64});blank.data.fill(255);assert.throws(()=>preparePlaque(PNG.sync.write(blank)),/central plaque/);
  assert.throws(()=>preparePlaque(fixture(false)),/gold rails/);
});

test('panel keeps opaque original stone, crops the watermark and reserves square corner caps',async()=>{
  const {preparePanel}=await import('../scripts/prepare-panel.mjs');
  const {readFile}=await import('node:fs/promises');
  const input=await readFile(new URL('../raw_assets/panel_raw.png',import.meta.url));
  const result=preparePanel(input),m=result.metadata,p=PNG.sync.read(result.png);
  assert.deepEqual(m.crop,{x:26,y:299,width:971,height:428});assert.equal(m.width,400);assert.equal(m.height,176);
  assert.deepEqual(m.slices,{top:60,right:60,bottom:60,left:60});
  const tones=new Set();for(let y=60;y<116;y++)for(let x=60;x<340;x++){const i=(y*400+x)*4;assert.equal(p.data[i+3],255);tones.add(p.data[i]);}
  assert.ok(tones.size>20);assert.equal(p.data[3],0);assert.ok(m.excludedComponents>0);
  assert.deepEqual(result.png,preparePanel(input).png);
  for(const width of [0,63,513,NaN,400.5])assert.throws(()=>preparePanel(input,{width}));
});
