import test from 'node:test';
import assert from 'node:assert/strict';
import {GameSession} from '../src/app/session.ts';
import {GameView} from '../src/render/game.ts';
import {CARD_IDS} from '../src/core/progress.ts';
import {UPGRADE} from '../src/core/config.ts';
import {createBattle} from '../src/core/battle.ts';
import {PRESET_SEEDS,TEMPLATE_MAPS,segmentDistance} from '../src/core/topology.ts';
import {battleMap} from '../src/core/maps.ts';
import {roadSegment} from '../src/render/tactical-art.ts';
import {CAMP_RADIUS,PLAQUE} from '../src/render/plaque-material.ts';
import {drawUpgradeArrow,upgradeArrowRect} from '../src/render/city-identity.ts';
import {ART_SOURCES,loadArt,type ArtImage} from '../src/render/assets.ts';
import {canvasRecorder} from './canvas-recorder.ts';

async function harness(width=375,height=812){
  const data=new Map<string,string>(),texts:string[]=[],state:Record<string,unknown>={};let fail=false;const committed:import('../src/core/types.ts').BattleEvent[]=[];
  const ctx=new Proxy(state,{get(t,k){
    if(k in t)return t[String(k)];
    if(k==='measureText')return (s:string)=>({width:s.length*7});
    if(k==='fillText')return (s:string)=>texts.push(s);
    if(k==='createLinearGradient'||k==='createRadialGradient')return ()=>({addColorStop(){}});
    return ()=>{};
  },set(t,k,v){t[String(k)]=v;return true;}}) as CanvasRenderingContext2D;
  let view:GameView;
  const session=new GameSession({storage:{async read(k){return data.get(k)??null;},async write(k,v){if(fail)throw Error('write blocked');data.set(k,v);},async remove(k){data.delete(k);}},now:()=>Date.parse('2026-09-19T20:00:00+08:00'),random:()=>.3,notify:m=>view.notify(m),events:e=>{committed.push(...e);view.events(e);}});
  view=new GameView(ctx,session);view.viewport={width,height,top:16,bottom:12};await session.load();
  session.profile!.firstDragCompleted=true;session.profile!.tutorialFirstWins=['L01','L02','L03'];session.profile!.unlockedCardIds=[...CARD_IDS];await session.start('A01');
  const draw=()=>{texts.length=0;view.draw(0);};
  const shortcuts=()=>view.regions.filter(r=>r.id.startsWith('upgrade-camp-'));
  const camp=()=>session.match!.battle.camps.find(c=>c.owner==='P')!;
  const tap=(id:string)=>{const r=view.regions.find(r=>r.id===id)!;assert.ok(r);view.down(1,r.x+r.w/2,r.y+r.h/2);draw();view.up(1,r.x+r.w/2,r.y+r.h/2);};
  return {committed,session,view,draw,shortcuts,camp,tap,texts,data,fail:()=>{fail=true;}};
}
async function idle(s:GameSession){for(let i=0;i<100&&s.busy;i++)await new Promise(r=>setImmediate(r));await new Promise(r=>setImmediate(r));assert.equal(s.busy,0);}

test('unified badge: captured northern camps leave the title clear at every ready tier',async()=>{
  for(const [width,height]of [[320,568],[375,812],[430,932]])for(const template of ['radial','pass','poisson'] as const){
    const h=await harness(width,height),b=createBattle(TEMPLATE_MAPS[template],{id:'northern-badge',firstDragCompleted:true,topology:{version:1,template,seed:PRESET_SEEDS[template]}});
    h.session.match!.battle=b;
    for(const tier of [1,2] as const){
      for(const c of b.camps){c.owner='P';c.tier=tier;c.garrison=70;}
      h.draw();assert.equal(h.shortcuts().length,b.camps.length);
      for(const r of h.shortcuts()){
        const belowTitle=r.x<width!/2+28&&r.x+r.w>width!/2-28;
        assert.ok(r.y>=h.view.viewport.top+(belowTitle?66:40),`${template} ${width} ${r.id}: arrow and touch area clear the header text`);
      }
    }
  }
});

for(const [width,height]of [[320,568],[375,812],[430,932]])test(`upgrade shortcut ${width}: exact eligibility, unobstructed camp centre and one-tap commit`,async()=>{
  const h=await harness(width,height),b=h.session.match!.battle,c=h.camp();c.garrison=29;h.draw();assert.equal(h.shortcuts().length,0);
  c.garrison=30;h.draw();assert.equal(h.shortcuts().length,1);assert.ok(!h.texts.some(t=>['I','II','III'].includes(t)));
  const r=h.shortcuts()[0]!,point=(h.view as unknown as {point(p:{x:number;y:number}):{x:number;y:number}}).point(c);
  const plaque=(h.view as unknown as {campBadge(c:typeof c):{x:number;y:number;width:number}}).campBadge(c);
  const visual=(h.view as unknown as {campVisual(c:typeof c):{top:number;roof:number}}).campVisual(c);
  assert.equal(plaque.y,point.y+27,'badge sits in front of the gate, below the roof');
  assert.ok(plaque.y-14>visual.roof,'the roof silhouette remains clear');
  assert.ok(r.x>plaque.x&&r.y+r.h<plaque.y,'upgrade shortcut sits on the upper-right gold arrow, clear of the troop count centre');
  assert.ok(r.w>=22&&r.h>=18);
  assert.equal((h.view as unknown as {campAt(x:number,y:number):typeof c}).campAt(plaque.x,plaque.y)?.id,c.id,'the floating number remains a camp target');
  // Tapping the troop count badge inspects the camp instead of silently spending troops.
  h.view.down(2,plaque.x,plaque.y);h.view.up(2,plaque.x,plaque.y);await idle(h.session);h.draw();
  assert.equal(h.camp().tier,1);assert.equal(h.camp().garrison,30);assert.equal(h.view.selected,c.id);
  h.view.selected=null;h.draw();
  assert.ok(r.y>=68);
  const before=JSON.stringify(h.session.profile),saved=[...h.data];h.view.draw(800);assert.equal(JSON.stringify(h.session.profile),before);assert.deepEqual([...h.data],saved);
  h.tap(r.id);await idle(h.session);h.draw();assert.equal(h.camp().tier,2);assert.equal(h.camp().garrison,20);assert.equal(h.shortcuts().length,0);assert.ok(!h.texts.includes('已升至二级'));
  h.camp().garrison=70;h.draw();assert.equal(h.shortcuts().length,1);h.tap(h.shortcuts()[0]!.id);await idle(h.session);h.draw();assert.equal(h.camp().tier,3);assert.equal(h.camp().garrison,45);assert.equal(h.shortcuts().length,0);
});

for(const finalOnly of [false,true])test(`upgrade eave can dispatch without upgrading, release-only=${finalOnly}`,async()=>{
  const h=await harness(),c=h.camp();c.garrison=30;h.draw();
  const r=h.shortcuts()[0]!,target=h.session.match!.battle.camps.find(c=>c.id==='A01-N2')!;
  const point=(h.view as unknown as {point(p:{x:number;y:number}):{x:number;y:number}}).point(target);
  h.view.down(9,r.x+r.w/2,r.y+15);
  if(!finalOnly){h.view.move(9,point.x,point.y);h.draw();assert.equal(h.shortcuts().length,0);}
  h.view.up(9,point.x,point.y);await idle(h.session);h.draw();
  assert.equal(h.camp().tier,1);assert.equal(h.camp().garrison,15);
  assert.equal(h.session.match!.battle.armies.length,1);assert.equal(h.session.match!.battle.armies[0]!.targetId,target.id);
});

test('upgrade shortcut: stale threshold, ownership, tier, paused page and replaced match cannot spend',async()=>{
  for(const mode of ['loss','owner','tier','pause','match'] as const){
    const h=await harness(),c=h.camp();c.garrison=30;h.draw();const old=h.shortcuts()[0]!;
    if(mode==='loss')c.garrison=29;else if(mode==='owner')c.owner='E1';else if(mode==='tier')c.tier=3;else if(mode==='pause')h.session.page='pause';else h.session.match!.battle.id+='-other';
    const before=JSON.stringify(h.session.profile),saved=[...h.data];old.run();await idle(h.session);assert.equal(JSON.stringify(h.session.profile),before);assert.deepEqual([...h.data],saved);
  }
});

for(const move of [false,true])test(`friendly eave accepts dispatch through stale upgrade touch regions, move=${move}`,async()=>{
  const h=await harness(),c=h.camp(),target=h.session.match!.battle.camps.find(c=>c.id==='A01-N2')!;
  c.garrison=30;target.owner='P';target.garrison=30;h.draw();
  const source=h.shortcuts().find(r=>r.id===`upgrade-camp-${c.id}`)!,dest=h.shortcuts().find(r=>r.id===`upgrade-camp-${target.id}`)!;
  h.view.down(8,source.x+source.w/2,source.y+15);
  if(move)h.view.move(8,dest.x+dest.w/2,dest.y+15);
  // No draw between down and up: native input may arrive within the same frame.
  h.view.up(8,dest.x+dest.w/2,dest.y+15);await idle(h.session);
  assert.equal(h.camp().tier,1);assert.equal(h.camp().garrison,15);
  assert.equal(h.session.match!.battle.armies.length,1);assert.equal(h.session.match!.battle.armies[0]!.targetId,target.id);
  const receiver=h.session.match!.battle.camps.find(c=>c.id===target.id)!;assert.equal(receiver.tier,1);assert.equal(receiver.garrison,30);
});

test('upgrade shortcut: double invocation spends once and failed storage never paints upgraded success',async()=>{
  for(const fail of [false,true]){
    const h=await harness(),c=h.camp();c.garrison=30;h.draw();const button=h.shortcuts()[0]!,saved=[...h.data];
    if(fail)h.fail();button.run();button.run();await idle(h.session);h.draw();
    if(fail){assert.equal(h.committed.filter(e=>e.type==='upgrade').length,0);assert.equal(h.session.page,'recovery');assert.deepEqual([...h.data],saved);assert.equal(h.camp().tier,1);assert.equal(h.camp().garrison,30);assert.ok(!h.texts.includes('已升至二级'));}
    else{assert.equal(h.committed.filter(e=>e.type==='upgrade').length,1);assert.equal(h.camp().tier,2);assert.equal(h.camp().garrison,30-UPGRADE[1].cost);}
  }
});

test('upgrade shortcut: camp drag, card targeting and first-dispatch gate hide shortcuts, selected metrics retain their own eave',async()=>{
  const h=await harness(),c=h.camp();c.garrison=30;h.draw();
  const p=(h.view as unknown as {point(p:{x:number;y:number}):{x:number;y:number}}).point(c);
  h.view.down(1,p.x,p.y);h.view.move(1,p.x,p.y-12);h.draw();assert.equal(h.shortcuts().length,0);h.view.cancel();
  const other=h.session.match!.battle.camps.find(camp=>camp.id==='A01-N2')!;other.owner='P';other.garrison=30;
  h.view.selected=c.id;h.draw();assert.equal(h.shortcuts().length,2);
  const surface=h.view.regions.find(r=>r.id==='open-camp-details')!,arrow=h.shortcuts()[0]!;
  assert.ok(surface.x+surface.w<=arrow.x||arrow.x+arrow.w<=surface.x||surface.y+surface.h<=arrow.y||arrow.y+arrow.h<=surface.y);
  h.view.selected=null;h.draw();assert.equal(h.shortcuts().length,2);
  h.view.regions.find(r=>r.id==='card-supply')!.run();h.draw();assert.equal(h.shortcuts().length,0);h.view.cancel();
  await h.session.start('L01');h.session.match!.battle.camps.find(c=>c.owner==='P')!.garrison=30;
  h.session.match!.battle.awaitingFirstDispatch=true;h.draw();assert.equal(h.shortcuts().length,0);
});

test('holding the eave seal does not replace strategies with a dispatch preview before dragging',async()=>{
  const h=await harness();h.camp().garrison=30;h.draw();const r=h.shortcuts()[0]!;
  h.view.down(1,r.x+r.w/2,r.y+15);h.draw();
  assert.ok(!h.texts.some(t=>t.startsWith('派 ')));assert.ok(h.view.regions.some(r=>r.id==='card-supply'));
  h.view.cancel(1);h.draw();assert.equal(h.camp().garrison,30);assert.equal(h.camp().tier,1);
});

test('ready cities keep one upper-right arrow clear of digits and roads across layouts',async()=>{
  const h=await harness();
  for(const template of ['radial','pass','poisson'] as const){
    const b=createBattle(TEMPLATE_MAPS[template],{id:'arrow',ruleRevision:'1.8',topology:{version:3,template,seed:PRESET_SEEDS[template]}});
    h.session.match!.battle=b;
    const board=h.view as unknown as {board:{k:number};point(c:typeof b.camps[number]):{x:number;y:number};campBadge(c:typeof b.camps[number]):{x:number;y:number;scale:number}};
    for(const [width,height,top,bottom] of [[280,428,16,18],[320,568,16,12],[390,844,47,34],[430,932,44,34],[768,600,16,16],[844,480,16,12],[1024,768,24,20]] as const){
      h.view.viewport={width,height,top,bottom};
      for(const tier of [1,2] as const){
        for(const c of b.camps){c.owner='P';c.tier=tier;c.garrison=tier===1?30:140;}
        h.draw();assert.equal(h.shortcuts().length,b.camps.length);assert.ok(!h.texts.includes('升级'));
        const targets=new Map(h.shortcuts().map(r=>[r.id.slice(13),r.hint!]));
        const arrows=new Map(b.camps.map(c=>[c.id,upgradeArrowRect(board.campBadge(c))]));
        const point=(id:string)=>board.point(b.camps.find(c=>c.id===id)!);
        const roads=battleMap(b).roads.map(([a,z])=>roadSegment(point(a),point(z),Math.max(16,28*board.board.k),arrows.get(a),arrows.get(z)));
        for(const c of b.camps){
          const r=arrows.get(c.id)!,badge=board.campBadge(c),s=badge.scale;
          const tap=targets.get(c.id)!;
          assert.ok(tap.x>=0&&tap.x+tap.w<=width&&tap.y>top&&tap.y+tap.h<height-bottom-72);
          assert.equal(tap.w,22*s);assert.equal(tap.h,tap.w);
          assert.ok(Math.abs((tap.x+tap.w/2-badge.x)/s-(CAMP_RADIUS+2))<1e-8);
          assert.ok(Math.abs((tap.y+tap.h/2-badge.y)/s+(CAMP_RADIUS-2))<1e-8);
          assert.ok(tap.x<=r.x+1e-8&&tap.y<=r.y+1e-8&&tap.x+tap.w>=r.x+r.w&&tap.y+tap.h>=r.y+r.h);
          assert.ok(r&&r.x>=0&&r.x+r.w<=width&&r.y>top&&r.y+r.h<height-bottom-72);
          const center={x:r.x+r.w/2,y:r.y+r.h/2};
          const dx=(center.x-badge.x)/s,dy=(center.y-badge.y)/s;
          assert.ok(Math.abs(dx-(CAMP_RADIUS-1))<1e-8&&Math.abs(dy+(CAMP_RADIUS+1))<1e-8);
          assert.equal(r.w,r.h);assert.equal(r.w,16*s);
          assert.ok(Math.hypot(dx,dy+r.h/(2*s))<=CAMP_RADIUS+2,'the stem meets the upgrade accent');
          assert.ok(r.y+r.h<badge.y-9*s,'the whole sprite sits above three digits');
          assert.ok(Math.hypot(dx-(CAMP_RADIUS-4),-dy-9)*s>=r.w/2,'arrow clears the full numeral box');
          for(const road of roads){
            assert.ok(road);
            assert.ok(segmentDistance(center,road.from,road.to)>r.w/2,`${template} ${width}×${height} ${c.id} covers a road`);
          }
        }
      }
    }
  }
});

test('both bottom shortcuts clear the painted opening cue, including raised cards and safe insets',async()=>{
  const h=await harness();
  const view=h.view as unknown as {box(x:number,y:number,w:number,height:number,fill:string,r?:number,stroke?:string):void};
  const box=view.box.bind(view);
  let cueTop=NaN,cueHeight=NaN;
  view.box=(...args)=>{
    if(args[4]==='#211D18DB'){cueTop=args[1];cueHeight=args[3];}
    box(...args);
  };
  for(const map of ['A01','A02','A03'] as const){
    const b=createBattle(map,{id:'bottom-upgrades',ruleRevision:'1.8',firstDragCompleted:true});
    h.session.match!.battle=b;
    for(const c of b.camps)if(c.owner==='P'||c.owner==='E1'){
      c.owner='P';c.tier=1;c.garrison=UPGRADE[1].threshold;
    }
    for(const [width,height,bottom] of [[390,844,18],[390,734,18],[375,740,34],[375,667,12],[360,680,18],[320,568,12],[280,428,18]] as const){
      h.view.viewport={width,height,top:16,bottom};
      b.gameMs=4499;cueTop=cueHeight=NaN;h.draw();
      const hints=h.shortcuts().map(r=>r.hint);
      assert.equal(hints.length,2);assert.ok(cueHeight>=15);
      assert.ok(h.texts.includes('拖动己城派兵 · 点金箭头升级 · 长按看策'));
      for(const hint of hints){
        assert.ok(hint,`${map} ${width}×${height} keeps the nearby upgrade action`);
        assert.ok(hint.x>=4&&hint.x+hint.w<=width-4);
        assert.ok(hint.y+hint.h<=cueTop-8+1e-8,`${map} ${width}×${height} leaves an 8px gap`);
      }
      b.gameMs=4500;h.draw();
      assert.ok(!h.texts.includes('拖动己城派兵 · 点金箭头升级 · 长按看策'));
      assert.deepEqual(h.shortcuts().map(r=>r.hint),hints,'the target does not jump when the cue expires');
    }
  }
});

test('390×844 gold arrow upgrades on tap, allows dispatch and never spends on drag',async()=>{
  for(const mode of ['drag','tap','drift','tip'] as const){
    const drag=mode==='drag';
    const h=await harness(390,844),b=createBattle('A01',{id:'local-upgrade',ruleRevision:'1.8',firstDragCompleted:true});
    h.session.match!.battle=b;
    const camp=h.camp();camp.garrison=UPGRADE[1].threshold;h.draw();
    const r=h.shortcuts()[0]!,hint=r.hint!;assert.ok(hint&&!h.texts.includes('升级'));
    assert.ok(r.label.includes('金箭头')&&!r.label.includes('军徽'));
    assert.ok(hint.x>=0&&hint.x+hint.w<=390&&hint.y>82&&hint.y+hint.h<844-72);
    const badge=(h.view as unknown as {campBadge(c:typeof camp):{x:number;y:number;scale:number}}).campBadge(camp);
    const arrow=upgradeArrowRect(badge);
    const x=mode==='tip'?arrow.x+arrow.w/2:hint.x+hint.w*.8,y=mode==='tip'?arrow.y+1:hint.y+hint.h/2;
    assert.ok(x>=r.x&&x<=r.x+r.w&&y>=r.y&&y<=r.y+r.h,'gold arrow hit target stays inside the decoupled region');
    h.view.down(2,x,y);h.draw();
    if(drag){
      const target=b.camps.find(c=>c.id==='A01-N4')!;
      const point=(h.view as unknown as {point(c:typeof target):{x:number;y:number}}).point(target);
      h.view.move(2,point.x,point.y);h.draw();assert.equal(h.shortcuts().length,0);
      h.view.up(2,point.x,point.y);
    }else if(mode==='drift')h.view.up(2,x-10,y+10);
    else h.view.up(2,x,y);
    await idle(h.session);h.draw();
    assert.equal(h.camp().tier,drag?1:2);
    assert.equal(h.camp().garrison,drag?15:UPGRADE[1].threshold-UPGRADE[1].cost);
    assert.equal(h.session.match!.battle.armies.length,drag?1:0);
    assert.equal(h.committed.filter(e=>e.type==='upgrade').length,drag?0:1);
  }
});

test('the arrow keeps its position, freezes its shadow in reduced motion and brightens on press',async()=>{
  await loadArt(()=>{
    const image:ArtImage={width:96,height:96,onload:null,onerror:null,src:''};
    queueMicrotask(()=>image.onload?.(new Event('load')));
    return image;
  });
  const d=canvasRecorder(),frames:{color:string;blur:number;rect:number[]}[]=[];
  d.ctx.drawImage=((image:HTMLImageElement,...args:number[])=>{
    assert.equal(image.src,ART_SOURCES['upgrade-arrow']);
    frames.push({color:d.ctx.shadowColor,blur:d.ctx.shadowBlur,rect:args.slice(-4)});
  }) as typeof d.ctx.drawImage;
  const arrow=upgradeArrowRect({x:100,y:100});
  for(const reduced of [false,true])for(const clock of [0,450]){
    drawUpgradeArrow(d.ctx,arrow,clock,reduced);
    assert.equal(d.depth(),0);
  }
  drawUpgradeArrow(d.ctx,arrow,450,true,true);
  assert.equal(d.depth(),0);
  assert.equal(frames.length,5);
  for(const frame of frames)assert.deepEqual(frame.rect,[108,74,16,16]);
  assert.notEqual(frames[0]!.blur,frames[1]!.blur);assert.deepEqual(frames[2],frames[3]);
  assert.ok(frames.slice(0,4).every(frame=>frame.color===PLAQUE.upgrade));
  assert.equal(frames[4]!.color,'#FFF6CC');assert.ok(frames[4]!.blur>frames[2]!.blur);
});
