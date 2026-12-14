import {newBattleReview} from '../src/core/battle-review.ts';
import { neighbors } from '../src/core/maps.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { GameSession } from '../src/app/session.ts';
import { GameView } from '../src/render/game.ts';
import { applyBattleAction, createBattle } from '../src/core/battle.ts';
import { freshProfile } from '../src/core/progress.ts';
import { dispatchPreview, cardTargetPreview } from '../src/render/battle-presentation.ts';
import { drawFieldHeader } from '../src/render/battlefield-ui.ts';
import { canvasRecorder } from './canvas-recorder.ts';

for(const [width,height]of [[280,508],[320,568],[375,812],[430,932]])test(`target preview ${width}: bounded, live, cancellable and absent for invalid orders`,()=>{
  const d=canvasRecorder(),now=Date.now(),s=new GameSession({storage:{async read(){return null;},async write(){},async remove(){}},now:()=>now,random:()=>.3,notify:()=>{},events:()=>{}});
  s.profile=freshProfile(now,'readability');s.profile.firstDragCompleted=true;
  const b=createBattle('A01',{id:'readability',firstDragCompleted:true,ruleRevision:'1.8',topology:{version:1,template:'radial',seed:101}});
  s.profile.activeMatch={battle:b,modeId:'arena-four',review:newBattleReview(b),rankedCommitment:true,realStartedAt:now,startWeekId:s.profile.weekId};s.page='battle';
  const v=new GameView(d.ctx,s);v.viewport={width:width!,height:height!,top:60,bottom:34};v.draw(0);
  const point=(c:typeof b.camps[number])=>(v as unknown as {point(c:typeof b.camps[number]):{x:number;y:number}}).point(c);
  const source=b.camps.find(c=>c.id==='A01-P1')!,target=b.camps.find(c=>c.id==='A01-N4')!;
  source.garrison=50;target.owner='E1';target.ability='tower';
  const from=point(source),to=point(target);v.down(1,from.x,from.y);v.move(1,to.x,to.y);
  const render=()=>{d.texts.length=0;v.draw(100);return d.texts.filter(t=>/^到达 /.test(t.text));};
  const before=JSON.stringify(s.profile),preview=dispatchPreview(b,source,target,false),bubble=render();
  assert.equal(bubble.length,1);assert.equal(bubble[0]!.text,`到达 ${(preview.travelMs/1000).toFixed(1)} 秒`);
  assert.ok(bubble[0]!.left>=8&&bubble[0]!.right<=width!-8);assert.ok(bubble[0]!.y>=128&&bubble[0]!.y<height!-106);
  assert.ok(d.texts.some(t=>t.text.includes('当心箭塔')));assert.equal(JSON.stringify(s.profile),before);
  source.garrison=52;render();assert.ok(d.texts.some(t=>t.text.includes('步兵营出征 26 / 留守 26')));
  source.garrison=1;assert.equal(render().length,0);assert.ok(d.texts.some(t=>t.text.includes('至少需要 2 兵')));
  source.garrison=50;v.move(1,from.x,from.y);assert.equal(render().length,0);
  v.move(1,to.x,to.y);assert.equal(render().length,1);
  const enemy=b.camps.find(c=>c.id!==source.id&&neighbors(b,target.id).includes(c.id))!;enemy.owner='E2';enemy.garrison=20;
  assert.ok(applyBattleAction(b,{kind:'dispatch',faction:'E2',sourceId:enemy.id,targetId:target.id,sequence:1}).ok);
  const frozen=JSON.stringify(b);render();const warning=d.texts.find(t=>t.text.includes('绿方 10 兵'))!;
  assert.ok(warning);assert.ok(warning.text.includes('当心箭塔'));assert.ok(warning.left>=8&&warning.right<=width!-8);assert.ok(warning.y<height!-150);assert.equal(JSON.stringify(b),frozen);
  assert.match(warning.text,/绿方 10 兵 \d+\.\d 秒到/);
  v.cancel();assert.equal(render().length,0);assert.ok(!d.texts.some(t=>t.text.includes('绿方 10 兵')));assert.equal(d.depth(),0);
});

test('ownership legend keeps zero factions and legacy enemy counts without clipping narrow screens',()=>{
  for(const width of [280,320,375,430]){
    const d=canvasRecorder();drawFieldHeader(d.ctx,width,60,'04:00','1城 · 第2','地图',false,[{faction:'P',camps:1},{faction:'E',camps:12},{faction:'E2',camps:0}]);
    for(const label of ['我 1 城','蓝 12 城','绿 0 城','黄 0 城']){const t=d.texts.find(t=>t.text===label)!;assert.ok(t);assert.ok(t.left>=8&&t.right<=width-8);}
    assert.equal(d.depth(),0);
  }
});

test('strategy selection highlights exactly the legal targets, including suppression and cooldown boundaries',()=>{
  const d=canvasRecorder(),now=Date.now(),s=new GameSession({storage:{async read(){return null;},async write(){},async remove(){}},now:()=>now,random:()=>.3,notify:()=>{},events:()=>{}});
  s.profile=freshProfile(now,'target-warmth');s.profile.firstDragCompleted=true;
  const b=createBattle('A01',{id:'targets',firstDragCompleted:true,ruleRevision:'1.8',topology:{version:1,template:'radial',seed:101}});
  s.profile.activeMatch={battle:b,modeId:'arena-four',review:newBattleReview(b),rankedCommitment:true,realStartedAt:now,startWeekId:s.profile.weekId};s.page='battle';
  const v=new GameView(d.ctx,s);v.viewport={width:280,height:508,top:60,bottom:34};v.draw(0);
  const city=b.camps.find(c=>c.owner==='P')!,neighbor=b.camps.find(c=>neighbors(b,city.id).includes(c.id))!;neighbor.owner='E1';neighbor.garrison=12;
  const point=(c:typeof city)=>(v as unknown as {point(c:typeof city):{x:number;y:number}}).point(c);
  const originalStroke=d.ctx.stroke,originalTranslate=d.ctx.translate;let translated={x:0,y:0};const highlighted:string[]=[];
  d.ctx.translate=(x,y)=>{translated={x,y};originalTranslate.call(d.ctx,x,y);};
  let scrims=0;const fillRect=d.ctx.fillRect;
  d.ctx.fillRect=(x,y,w,h)=>{if(d.ctx.fillStyle==='rgba(0,0,0,0.2)'){assert.deepEqual([x,y,w,h],[0,142,280,260]);scrims++;}fillRect.call(d.ctx,x,y,w,h);};
  d.ctx.stroke=()=>{if(d.ctx.strokeStyle==='#FFDB82'&&d.ctx.lineWidth===1.3){const camp=b.camps.find(c=>{const p=point(c);return Math.abs(p.x-translated.x)<1e-8&&Math.abs(p.y-5-translated.y)<1e-8;});assert.ok(camp);highlighted.push(camp.id);}originalStroke.call(d.ctx);};
  for(const card of ['feint','barrage','rampart','mobilize','supply'] as const)for(const boundary of ['ready','suppressed','active','cooldown'] as const){
    city.feintUntil=boundary==='suppressed'?6000:0;city.rampartUntil=boundary==='active'?6000:0;
    b.factions.find(f=>f.id==='P')!.orders!.readyAt[card]=boundary==='cooldown'?6000:0;
    const before=JSON.stringify(b);highlighted.length=0;scrims=0;v.card=card;v.draw(0);assert.equal(scrims,1);
    assert.deepEqual(highlighted,b.camps.filter(c=>cardTargetPreview(b,card,c).valid).map(c=>c.id));
    const hint=v.regions.find(r=>r.id==='card-hint')!;assert.ok(hint.y>=v.viewport.top+68,'selection instructions clear the faction count row');
    assert.equal(JSON.stringify(b),before);assert.equal(d.depth(),0);
    b.factions.find(f=>f.id==='P')!.orders!.readyAt[card]=0;
  }
  v.cancel();scrims=0;highlighted.length=0;v.draw(0);assert.deepEqual(highlighted,[]);assert.equal(scrims,0);
});
