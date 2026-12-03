import test from 'node:test';
import assert from 'node:assert/strict';
import { GameSession } from '../src/app/session.ts';
import { GameView } from '../src/render/game.ts';
import { createBattle } from '../src/core/battle.ts';
import { freshProfile } from '../src/core/progress.ts';
import { dispatchPreview } from '../src/render/battle-presentation.ts';
import { drawFieldHeader } from '../src/render/battlefield-ui.ts';
import { canvasRecorder } from './canvas-recorder.ts';

for(const [width,height]of [[280,508],[320,568],[375,812],[430,932]])test(`target preview ${width}: bounded, live, cancellable and absent for invalid orders`,()=>{
  const d=canvasRecorder(),now=Date.now(),s=new GameSession({storage:{async read(){return null;},async write(){},async remove(){}},now:()=>now,random:()=>.3,notify:()=>{},events:()=>{}});
  s.profile=freshProfile(now,'readability');s.profile.firstDragCompleted=true;
  const b=createBattle('A01',{id:'readability',firstDragCompleted:true,ruleRevision:'1.8',topology:{version:1,template:'radial',seed:101}});
  s.profile.activeMatch={battle:b,modeId:'arena-four',rankedCommitment:true,realStartedAt:now,startWeekId:s.profile.weekId};s.page='battle';
  const v=new GameView(d.ctx,s);v.viewport={width:width!,height:height!,top:60,bottom:34};v.draw(0);
  const point=(c:typeof b.camps[number])=>(v as unknown as {point(c:typeof b.camps[number]):{x:number;y:number}}).point(c);
  const source=b.camps.find(c=>c.id==='A01-P1')!,target=b.camps.find(c=>c.id==='A01-N4')!;
  source.garrison=50;target.owner='E1';target.ability='tower';
  const from=point(source),to=point(target);v.down(1,from.x,from.y);v.move(1,to.x,to.y);
  const render=()=>{d.texts.length=0;v.draw(100);return d.texts.filter(t=>/^出兵 \d+ ·/.test(t.text));};
  const before=JSON.stringify(s.profile),preview=dispatchPreview(b,source,target,false),bubble=render();
  assert.equal(bubble.length,1);assert.equal(bubble[0]!.text,`出兵 25 · ${(preview.travelMs/1000).toFixed(1)} 秒`);
  assert.ok(bubble[0]!.left>=8&&bubble[0]!.right<=width!-8);assert.ok(bubble[0]!.y>=128&&bubble[0]!.y<height!-106);
  assert.ok(d.texts.some(t=>t.text==='!'));assert.equal(JSON.stringify(s.profile),before);
  source.garrison=52;assert.ok(render()[0]!.text.startsWith('出兵 26 ·'));
  source.garrison=1;assert.equal(render().length,0);assert.ok(d.texts.some(t=>t.text.includes('至少需要 2 兵')));
  source.garrison=50;v.move(1,from.x,from.y);assert.equal(render().length,0);
  v.move(1,to.x,to.y);assert.equal(render().length,1);v.cancel();assert.equal(render().length,0);assert.equal(d.depth(),0);
});

test('ownership legend keeps zero factions and legacy enemy counts without clipping narrow screens',()=>{
  for(const width of [280,320,375,430]){
    const d=canvasRecorder();drawFieldHeader(d.ctx,width,60,'04:00','1城 · 第2','地图',false,[{faction:'P',camps:1},{faction:'E',camps:12},{faction:'E2',camps:0}]);
    for(const label of ['我 1 城','蓝 12 城','绿 0 城','紫 0 城']){const t=d.texts.find(t=>t.text===label)!;assert.ok(t);assert.ok(t.left>=8&&t.right<=width-8);}
    assert.equal(d.depth(),0);
  }
});
