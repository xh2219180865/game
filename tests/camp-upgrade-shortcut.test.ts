import {preset} from '../src/core/conquest.ts';
import {BASE_ACTIVE_IDS} from '../src/core/config.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import {GameSession} from '../src/app/session.ts';
import {GameView} from '../src/render/game.ts';
import {createBattle} from '../src/core/battle.ts';
import {neighbors} from '../src/core/maps.ts';
import {PLAQUE} from '../src/render/plaque-material.ts';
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
  const session=new GameSession({storage:{async read(k){return data.get(k)??null;},async write(k,v){if(fail)throw Error('write blocked');data.set(k,v);},async remove(k){data.delete(k);}},now:()=>Date.parse('2026-09-19T20:00:00+08:00'),random:()=>.694,notify:m=>view.notify(m),events:e=>{committed.push(...e);view.events(e);}});
  view=new GameView(ctx,session);view.viewport={width,height,top:16,bottom:12};await session.load();for(const id of BASE_ACTIVE_IDS)session.profile!.strategies[id].charges=10;
  await session.startFormal();
  const draw=()=>{texts.length=0;view.draw(0);};
  const camp=()=>session.match!.battle.camps.find(c=>c.owner==='P')!;
  const tap=(id:string)=>{const r=view.regions.find(r=>r.id===id)!;assert.ok(r);view.down(1,r.x+r.w/2,r.y+r.h/2);draw();view.up(1,r.x+r.w/2,r.y+r.h/2);};
  return {committed,session,view,draw,camp,tap,texts,data,fail:()=>{fail=true;}};
}
async function idle(s:GameSession){for(let i=0;i<100&&s.busy;i++)await new Promise(r=>setImmediate(r));await new Promise(r=>setImmediate(r));assert.equal(s.busy,0);}

function point(h:Awaited<ReturnType<typeof harness>>,camp=h.camp()){
  return (h.view as any).point(camp) as {x:number;y:number};
}
for(const [width,height]of [[320,568],[390,844],[430,932]])for(const north of [true,false]){
  test(`${width}: holding a glowing city shows details without spending troops, north=${north}`,async()=>{
    const h=await harness(width,height),b=h.session.match!.battle;
    const c=north?b.camps.reduce((a,z)=>a.y<z.y?a:z):h.camp();
    c.owner='P';c.tier=1;c.garrison=40;h.draw();
    const p=point(h,c);assert.ok(!h.view.regions.some(r=>r.id.startsWith('upgrade')));
    h.view.down(1,p.x,p.y);h.view.draw(350);h.view.up(1,p.x+4,p.y);
    const upgrade=h.view.regions.find(r=>r.id==='upgrade')!;
    assert.ok(upgrade.w>=44&&upgrade.h>=44&&upgrade.x>=0&&upgrade.x+upgrade.w<=width&&upgrade.y>=16);
    assert.equal(h.view.selected,c.id);assert.ok(!h.view.regions.some(r=>r.id==='open-camp-details'));
    h.view.draw(4349);assert.ok(h.view.regions.some(r=>r.id==='upgrade'));
    h.view.draw(4350);assert.equal(h.view.selected,null);assert.equal(c.garrison,40);
  });
}
for(const mode of ['owner','tier','threshold','pause','duplicate','failure'] as const){
  test('upgrade rechecks '+mode+' before spending or showing effects',async()=>{
    const h=await harness(),b=h.session.match!.battle,c=h.camp();c.garrison=40;
    h.draw();const p=point(h);h.view.down(1,p.x,p.y);h.view.draw(350);h.view.up(1,p.x,p.y);
    const r=h.view.regions.find(r=>r.id==='upgrade');
    assert.ok(r);
    if(mode==='owner')c.owner='E1';
    if(mode==='tier')c.tier=2;
    if(mode==='threshold')c.garrison=24;
    if(mode==='pause')h.session.page='pause';
    if(mode==='failure')h.fail();
    const before=structuredClone(b),bytes=[...h.data];
    r.run();r.run();await idle(h.session);
    assert.equal(h.committed.filter(e=>e.type==='upgrade').length,mode==='duplicate'?1:0);
    if(mode==='duplicate'){assert.deepEqual([h.camp().tier,h.camp().garrison],[2,32]);return;}
    if(mode==='failure')before.status='paused';
    assert.deepEqual(h.session.match!.battle,before);assert.deepEqual([...h.data],bytes);
  });
}
for(const topology of [{version:7,template:'pass',seed:202},{version:10,template:'chibi',seed:505}] as const){
  test(topology.template+': 30 consecutive diagonal dispatches and relays never upgrade',async()=>{
    const h=await harness(390,844),v=h.view;
    v.viewport={width:390,height:844,top:89,bottom:34};
    for(let i=0;i<30;i++){
      const stage=topology.template,map=stage==='pass'?'A02':'A05',profile=h.session.profile!;
      const b=createBattle(map,{id:profile.generation+'-'+profile.nextMatchSequence++,strategyLoadout:profile.strategyLoadout,aiStage:0,topology:preset(stage)});
      h.session.profile!.activeMatch={...h.session.profile!.activeMatch!,battle:b};
      const a=b.camps.find(c=>c.owner==='P')!,ids=neighbors(b,a.id);
      const middle=b.camps.find(c=>c.id===ids[i%ids.length])!;
      const end=b.camps.find(c=>c!==a&&neighbors(b,middle.id).includes(c.id))!;
      const relay=i>=20;
      if(relay)middle.owner='P';
      a.garrison=40;v.draw(i*500);
      const p=point(h,a),q=point(h,middle),z=point(h,end);
      v.down(1,p.x,p.y);v.move(1,q.x+(i%3-1)*9,q.y+5);v.draw(i*500+220);
      if(relay)v.move(1,z.x,z.y);
      v.up(1,relay?z.x:q.x+5,relay?z.y:q.y+4);await idle(h.session);
      const sent=h.session.match!.battle.armies[0]!;
      assert.equal(sent?.targetId,middle.id);assert.equal(sent.relayTargetId,relay?end.id:undefined);
      assert.equal(a.tier,1);assert.equal(v.selected,null);
    }
  });
}

test('the arrow keeps its position, freezes its halo in reduced motion and brightens on press without shadowBlur',async()=>{
  await loadArt(()=>{
    const image:ArtImage={width:96,height:96,onload:null,onerror:null,src:''};
    queueMicrotask(()=>image.onload?.(new Event('load')));
    return image;
  });
  const d=canvasRecorder(),frames:{color:string;alpha:number;blur:number;rect:number[]}[]=[];
  let haloColor='',haloAlpha=0;
  d.ctx.fill=()=>{haloColor=String(d.ctx.fillStyle);haloAlpha=d.ctx.globalAlpha;};
  d.ctx.drawImage=((image:HTMLImageElement,...args:number[])=>{
    assert.equal(image.src,ART_SOURCES['upgrade-arrow']);
    frames.push({color:haloColor,alpha:haloAlpha,blur:typeof d.ctx.shadowBlur==='number'?d.ctx.shadowBlur:0,rect:args.slice(-4)});
  }) as typeof d.ctx.drawImage;
  const arrow=upgradeArrowRect({x:100,y:100});
  for(const reduced of [false,true])for(const clock of [0,450]){
    drawUpgradeArrow(d.ctx,arrow,clock,reduced);
    assert.equal(d.depth(),0);
  }
  drawUpgradeArrow(d.ctx,arrow,450,true,true);
  assert.equal(d.depth(),0);
  assert.equal(frames.length,5);
  for(const frame of frames){assert.deepEqual(frame.rect,[108,74,16,16]);assert.ok(typeof frame.blur!=='number'||frame.blur===0);}
  assert.notEqual(frames[0]!.alpha,frames[1]!.alpha);assert.deepEqual(frames[2],frames[3]);
  assert.ok(frames.slice(0,4).every(frame=>frame.color==='#FFE08A'));
  assert.equal(frames[4]!.color,'#FFF6CC');assert.ok(frames[4]!.alpha>frames[2]!.alpha);
});

test('legacy double tap preference does not suppress a single upgrade and its cost',async()=>{
  const h=await harness(390,844),c=h.camp();
  h.session.profile!.settings.doubleUpgrade=false;
  c.owner='P';c.tier=1;c.garrison=40;h.draw();
  const p=point(h,c);
  h.view.down(1,p.x,p.y);h.view.up(1,p.x+4,p.y);await idle(h.session);h.draw();
  assert.equal(h.committed.filter(e=>e.type==='upgrade').length,1);
  assert.deepEqual([h.camp().tier,h.camp().garrison],[2,32]);
  assert.ok(h.texts.includes('-8'));assert.ok(!h.view.regions.some(r=>r.id==='upgrade'));
});

test('a single tap at the second threshold upgrades from the troop ring and charges only once',async()=>{
  const h=await harness(390,844),c=h.camp();
  c.tier=2;c.garrison=70;h.draw();
  const p=(h.view as any).campBadge(c);
  h.view.down(1,p.x,p.y);h.view.up(1,p.x,p.y);h.view.up(1,p.x,p.y);
  await idle(h.session);h.draw();
  assert.deepEqual([h.camp().tier,h.camp().garrison],[3,45]);
  assert.deepEqual(h.committed.filter(e=>e.type==='upgrade').map(e=>e.amount),[25]);
  assert.ok(h.texts.includes('-25'));
  h.view.down(2,p.x,p.y);h.view.up(2,p.x,p.y);await idle(h.session);
  assert.equal(h.view.selected,null);assert.equal(h.camp().garrison,45);
});
