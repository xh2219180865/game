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
import { tacticCooldown, SELECTABLE_ACTIVE_IDS } from '../src/core/tactics.ts';
import { strategyDetail } from '../src/render/strategy-pages.ts';
import { createStatePressure } from './pressure-fixture.ts';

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

function battlefield(b:ReturnType<typeof createBattle>,width:number,reduced:boolean){
  const d=canvasRecorder(),s=new GameSession({storage:{async read(){return null;},async write(){throw Error('unexpected save');},async remove(){}},now:()=>0,random:()=>.3,notify:()=>{},events:()=>{}});
  s.profile=freshProfile(0,'battlefield');s.profile.settings.reducedMotion=reduced;
  s.profile.activeMatch={battle:b,modeId:'arena-four',review:newBattleReview(b),rankedCommitment:true,realStartedAt:0,startWeekId:s.profile.weekId};s.page='battle';
  const v=new GameView(d.ctx,s);v.viewport={width,height:width===280?508:844,top:47,bottom:34};
  function draw(now:number){
    d.texts.length=0;v.draw(now);assert.equal(d.depth(),0);
    return d.texts.filter(t=>t.visible).map(t=>t.text);
  }
  draw(0);
  return {v,d,draw};
}

for(const width of [280,390])for(const reduced of [false,true]){
  test(`six slots inspect ready and cooling orders without casting or losing selection at ${width}, reduced=${reduced}`,()=>{
    for(const id of SELECTABLE_ACTIVE_IDS){
      const b=createBattle('A01',{id:'inspect',dailyAffix:'strategy',firstDragCompleted:true});
      const orders=b.factions.find(f=>f.id==='P')!.orders!;
      if(!orders.equipped.includes(id))orders.equipped[0]=id;
      const {v,d,draw}=battlefield(b,width,reduced);
      v.card='march';draw(200);
      for(const left of [0,1001]){
        orders.readyAt[id]=left;
        const before=structuredClone(b),start=left+300;
        draw(start);
        const slots=v.regions.filter(r=>SELECTABLE_ACTIVE_IDS.some(key=>r.id==='card-'+key));
        assert.equal(slots.length,6);
        const r=slots.find(r=>r.id==='card-'+id)!,x=r.x+r.w/2,y=r.y+r.h/2;
        const detail=strategyDetail(id),title=`冷却 ${tacticCooldown(b,id)/1000} 秒`;
        v.down(1,x,y);
        assert.ok(!draw(start+499).some(t=>t.includes(title)));
        const text=draw(start+500).join('');
        for(const line of [detail.target,detail.summary,detail.note,title,left?'剩余 2 秒':'可施策'])assert.ok(text.includes(line),line);
        assert.ok(d.texts.filter(t=>t.text.includes(title)).every(t=>t.left>=8&&t.right<=width-8&&t.y<r.y));
        v.move(1,width/2,250);v.up(1,width/2,250);
        assert.ok(!draw(start+600).some(t=>t.includes(title)));
        assert.equal(v.card,'march');assert.deepEqual(b,before);
      }
    }
  });
  test(`crowded roads preserve four faction markers and directions at ${width}, reduced=${reduced}`,()=>{
    const {battle:b}=createStatePressure(),before=structuredClone(b);
    const {draw,d}=battlefield(b,width,reduced),text=draw(1);
    for(const mark of ['我','蓝','绿','黄'])assert.ok(text.includes(mark),mark);
    const directions=d.texts.filter(t=>/^[↑↗→↘↓↙←↖]$/.test(t.text));
    assert.ok(directions.length>=4);
    assert.ok(directions.every(t=>t.visible&&t.left>=0&&t.right<=width));
    assert.deepEqual(b,before);
  });
}
test('header prioritizes the leader after the opening, then compares the player with first or second at the decisive boundary',()=>{
  const b=createBattle('A01',{id:'header',firstDragCompleted:true,pace:{version:1,durationMs:180000}});
  const {draw}=battlefield(b,280,true);
  const blue=b.camps.find(c=>c.owner==='E1')!;
  blue.garrison=30;
  b.gameMs=59999;assert.ok(draw(0).includes('城数优先'));
  b.gameMs++;assert.ok(draw(1).includes('当前领先：蓝方'));
  b.gameMs=135000;assert.ok(draw(2).includes('我落后 10 兵'));
  blue.garrison=20;assert.ok(draw(3).includes('当前并列领先'));
  b.camps.find(c=>!c.owner)!.owner='P';assert.ok(draw(4).includes('我领先 1 城'));
  const texts=draw(5);
  assert.equal(texts.filter(t=>/ 兵$/.test(t)&&/^\d/.test(t)).length,4);
});
test('small volley losses share one city total and do not reappear after the receipt expires',()=>{
  const b=createBattle('A01',{id:'loss',firstDragCompleted:true});
  const {v,draw}=battlefield(b,390,true),targetId=b.camps[0]!.id;
  v.events([1,2].map(id=>({id,type:'garrison-loss',atMs:0,targetId,reason:'volley',amount:id})));
  const losses=()=>draw(1).filter(t=>/-\d/.test(t));
  assert.deepEqual(losses(),['-3']);
  b.gameMs=700;assert.deepEqual(losses(),[]);
});

for(const map of ['A01','A02'] as const)test(`opposing counts clear the selected order hint and each other on a narrow ${map} field`,()=>{
  const b=createBattle(map,{id:'crossing',firstDragCompleted:true});
  for(const c of b.camps)if(c.owner){
    c.garrison=c.owner==='E1'?52:38;
    for(const [i,targetId] of neighbors(b,c.id).slice(0,2).entries()){
      assert.ok(applyBattleAction(b,{kind:'dispatch',sourceId:c.id,targetId,faction:c.owner,sequence:i+1}).ok);
    }
  }
  b.gameMs=2300;
  const {v,draw}=battlefield(b,280,true);
  for(const selected of [false,true]){
    v.card=selected?'feint':null;
    draw(1);
    const hint=v.regions.find(r=>r.id==='card-hint');
    const badges=[...(v as unknown as {armyBadges:Map<string,{x:number;y:number;w:number;h:number}>}).armyBadges.values()];
    assert.equal(badges.length,8);
    for(const [i,a] of badges.entries()){
      if(hint)assert.ok(a.y+3>=hint.y+hint.h||a.y+a.h-3<=hint.y);
      for(const z of badges.slice(0,i))assert.ok(a.x>=z.x+z.w||z.x>=a.x+a.w||Math.abs(a.y-z.y)>=a.h-6,JSON.stringify([a,z]));
    }
  }
});

test('a hold consumes release on its own slot, Escape and cancellation clear it, an earlier drag still aims',()=>{
  const b=createBattle('A01',{id:'hold',firstDragCompleted:true}),before=structuredClone(b);
  const {v,draw}=battlefield(b,390,false);
  const r=v.regions.find(r=>r.id==='card-supply')!,x=r.x+r.w/2,y=r.y+r.h/2;
  const line=strategyDetail('supply').summary;
  for(const [i,release] of [()=>v.up(1,x,y),()=>v.escape(),()=>v.cancel(1)].entries()){
    draw(i*1000);v.down(1,x,y);
    assert.ok(draw(i*1000+500).includes(line));
    release();v.up(1,x,y);
    assert.ok(!draw(i*1000+600).includes(line));assert.equal(v.card,null);
  }
  v.down(1,x,y);v.move(1,x,y-20);
  assert.ok(!draw(4000).includes(line));assert.equal(v.card,'supply');
  v.cancel(1);assert.deepEqual(b,before);
});

test('camp troop plaques render above passing army banners and crowded crossings keep banners clear of badges',()=>{
  const b=createBattle('A01',{id:'avoid-badge',firstDragCompleted:true});
  const source=b.camps.find(c=>c.id==='A01-P1')!,target=b.camps.find(c=>c.id==='A01-N2')!;
  assert.ok(applyBattleAction(b,{kind:'dispatch',faction:'P',sourceId:source.id,targetId:target.id,sequence:1}).ok);
  const {v,d,draw}=battlefield(b,390,true);
  b.gameMs=1200;draw(1200);
  const armyIdx=d.texts.findIndex(t=>t.text==='10');
  const campIdx=d.texts.findIndex(t=>t.text===String(target.garrison));
  assert.ok(armyIdx>=0&&campIdx>armyIdx,'camp garrison numbers draw above passing army pennants');
  for(const [i,id] of ['A01-E1','A01-E2'].entries()){
    const c=b.camps.find(camp=>camp.id===id)!;
    assert.ok(applyBattleAction(b,{kind:'dispatch',faction:c.owner!,sourceId:c.id,targetId:neighbors(b,c.id)[0]!,sequence:i+1}).ok);
  }
  b.gameMs=1600;draw(1600);
  const probe=v as unknown as {
    armyBadges:Map<string,{x:number;y:number;w:number;h:number}>;
    campBadge(c:typeof source):{x:number;y:number;scale:number};
  };
  for(const armyRect of probe.armyBadges.values()){
    for(const camp of b.camps){
      const badge=probe.campBadge(camp),r=17*badge.scale;
      const box={x:badge.x-r,y:badge.y-r,w:2*r,h:2*r};
      const hit=armyRect.x<box.x+box.w&&armyRect.x+armyRect.w>box.x&&armyRect.y<box.y+box.h&&armyRect.y+armyRect.h>box.y;
      assert.equal(hit,false,`crowded army label must not cover ${camp.id} troop count`);
    }
  }
});

test('neutral camps render troop-type sentries from battlefield unit sprites without adding floating text',async()=>{
  const {ART_SOURCES,loadArt}=await import('../src/render/assets.ts');
  const {BATTLE_SPRITE_CROPS}=await import('../src/render/battle-sprite-regions.ts');
  await loadArt(()=>{
    const image={width:256,height:256,onload:null as ((e:Event)=>void)|null,onerror:null,src:''};
    queueMicrotask(()=>image.onload?.(new Event('load')));
    return image as unknown as HTMLImageElement;
  });
  const b=createBattle('A02',{id:'neutral-sentry',firstDragCompleted:true});
  const {d,draw}=battlefield(b,390,true);
  const crops:string[]=[];
  const orig=d.ctx.drawImage.bind(d.ctx);
  d.ctx.drawImage=((img:CanvasImageSource,...args:number[])=>{
    if((img as HTMLImageElement).src===ART_SOURCES.battlefield)crops.push(args.slice(0,4).map(n=>Math.round(n)).join(','));
    return orig(img,...args as [number,number]);
  }) as typeof d.ctx.drawImage;
  const texts=draw(0);
  assert.deepEqual(texts.filter(t=>/^(?:步|弓|骑|卫|铁卫)$/.test(t)),[]);
  for(const unit of ['unit-infantry','unit-cavalry','unit-guard'] as const){
    const expected=BATTLE_SPRITE_CROPS[unit].map(v=>Math.round(v*256)).join(',');
    assert.ok(crops.includes(expected),`neutral ${unit} sentry sprite drawn`);
  }
});
