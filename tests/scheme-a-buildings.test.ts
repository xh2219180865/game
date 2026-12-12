import test from 'node:test';
import assert from 'node:assert/strict';
import { drawCampCaption, CAMP_LABELS } from '../src/render/scheme-a-buildings.ts';
import { drawCampArchitecture } from '../src/render/camp-architecture.ts';
import { canvasRecorder } from './canvas-recorder.ts';

for(const type of ['barracks','archery','relay','fort'] as const)test(type+' uses a bounded caption in missing previews and no replacement art on the field',()=>{
  for(const tier of [1,2,3] as const)for(const owner of [null,'P','E1','E2','E3'] as const){
    const d=canvasRecorder(),c=d.ctx;
    c.globalAlpha=.4;c.fillStyle='#123456';c.shadowBlur=0;
    c.beginPath=c.fillRect=c.drawImage=()=>assert.fail('no geometric building or wrong atlas');
    drawCampCaption(c,type,tier);
    assert.equal(d.texts[0]!.text,CAMP_LABELS[type]+' '+tier+'级');
    assert.equal(c.globalAlpha,.4);assert.equal(c.fillStyle,'#123456');assert.equal(c.shadowBlur,0);
    for(const size of [14,28,42]){
      const x=90,y=120;
      drawCampArchitecture(c,x,y,size,type,tier,owner,undefined,'field');
      assert.equal(d.texts.length,1,'no extra caption behind the count');
      drawCampArchitecture(c,x,y,size,type,tier,owner);
      const text=d.texts.pop()!;
      assert.equal(text.text,d.texts[0]!.text);assert.equal(text.x,x);assert.equal(text.y,y+4*size/28);
      assert.ok(text.left>=x-24*size/28&&text.right<=x+24*size/28);
      assert.equal(d.depth(),0);
    }
  }
});
test('invalid positions never draw and unsupported tiers resolve to a valid caption',()=>{
  const d=canvasRecorder();
  for(const value of [NaN,Infinity,-Infinity])drawCampArchitecture(d.ctx,value,0,28,'barracks',2,null);
  assert.deepEqual(d.texts,[]);
  drawCampArchitecture(d.ctx,0,0,28,'barracks',NaN,null);
  assert.equal(d.texts[0]!.text,'步 1级');assert.equal(d.depth(),0);
});
