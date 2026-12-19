import test from 'node:test';
import assert from 'node:assert/strict';
import { GameSession } from '../src/app/session.ts';
import { advanceSimulation } from '../src/core/ai.ts';
import { cityAbilityLayout, weaponInterval } from '../src/core/city-abilities.ts';
import { armyPosition, distance } from '../src/core/geometry.ts';
import { roadId } from '../src/core/maneuvers.ts';
import { battleMap } from '../src/core/maps.ts';
import { CARD_IDS } from '../src/core/progress.ts';
import { generateTopology, PRESET_SEEDS, riverDistance, sampleBezier, segmentDistance } from '../src/core/topology.ts';
import type { Point, TopologyTemplate } from '../src/core/types.ts';
import { planBattlefieldLandforms } from '../src/render/battlefield-landforms.ts';
import { badgeRadius } from '../src/render/plaque-material.ts';
import { GameView } from '../src/render/game.ts';
import { canvasRecorder } from './canvas-recorder.ts';

const midpoint=(a:Point,b:Point)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
const templates=['radial','pass','poisson'] as const;
for(const template of templates)test(template+' v4 fixed sites retain their opening, roads and real bridge count',()=>{
  const seed=PRESET_SEEDS[template],original=generateTopology({version:1,template,seed}),map=generateTopology({version:4,template,seed});
  assert.deepEqual(map.roads,original.roads);
  assert.deepEqual(map.camps.map(({x,y,...c})=>c),original.camps.map(({x,y,...c})=>c));
  assert.deepEqual(cityAbilityLayout(map,seed,4),cityAbilityLayout(original,seed,1));
  const samples=sampleBezier(map.river!);
  for(const [i,c] of map.camps.entries()){
    assert.ok(c.x>=52&&c.x<=308&&c.y>=74&&c.y<=470&&riverDistance(c,samples)>=60);
    for(const other of map.camps.slice(i+1))assert.ok(Math.abs(c.x-other.x)>=120||Math.abs(c.y-other.y)>=128);
  }
  const routes=map.roads.map(([a,b])=>({from:map.camps.find(c=>c.id===a)!,to:map.camps.find(c=>c.id===b)!}));
  for(const {from,to} of routes){
    assert.ok(distance(from,to)>=122&&distance(from,to)<=235);
    for(const c of map.camps)if(c!==from&&c!==to)assert.ok(segmentDistance(c,from,to)>=76);
  }
  const plan=planBattlefieldLandforms(360,540,map.camps,routes,map.id,{river:map.river!,scale:1});
  assert.equal(plan.bridges.length,template==='pass'?1:2);
  for(const bridge of plan.bridges){
    const {from,to}=routes[bridge.routeIndex]!;
    assert.ok(Math.min(distance(from,bridge),distance(to,bridge))>=62);
  }
});

async function board(template:TopologyTemplate,random=false,maxTier=true){
  const data=new Map<string,string>();
  const s=new GameSession({storage:{async read(k){return data.get(k)??null;},async write(k,v){data.set(k,v);},async remove(k){data.delete(k);}},now:()=>1796263200000,random:()=>4/2**32,notify(){},events(){}});
  await s.load();
  Object.assign(s.profile!,{firstDragCompleted:true,tutorialFirstWins:['L01','L02','L03'],unlockedCardIds:[...CARD_IDS]});
  s.profile!.unlockedActiveManeuvers.push('ambush','recall');
  s.profile!.conquest!.inherited=3;assert.ok(s.selectMap(template,random?'random':'preset'));
  assert.ok(await s.selectStrategies(['recall','march','supply','feint','barrage','ambush']));
  assert.ok(await s.startFormal());
  const b=s.match!.battle;
  if(maxTier)for(const camp of b.camps)camp.tier=3;
  const recorder=canvasRecorder(),v=new GameView(recorder.ctx,s);
  const probe=v as unknown as {board:{k:number};point(p:Point):Point;campAt(x:number,y:number,padding:number):unknown;
    campBadge(c:Point):Point&{scale:number};campVisual(c:Point):{top:number;width:number};gesture?:{relayVia?:string}};
  return {s,b,v,probe,recorder};
}

test('390px radial grid keeps both bridges and road progress without city tags after the opening cue',async()=>{
  const {s,b,v,probe,recorder}=await board('radial',false,false);
  v.viewport={width:390,height:844,top:47,bottom:34};
  // Without loaded artwork a marching soldier can be represented by a single character.
  v.draw(0);
  assert.deepEqual(recorder.texts.filter(t=>t.visible&&/^(?:步|弓|骑|卫|铁卫)(?:\s*·|$)/.test(t.text)),[]);
  recorder.texts.length=0;
  advanceSimulation(b,5000);
  const before=JSON.stringify(b);
  v.draw(0);
  const map=battleMap(b),sites=b.camps.map(c=>probe.point(c));
  const columns=[...new Set(sites.map(p=>Math.round(p.x)))].sort((a,z)=>a-z);
  assert.deepEqual(columns,[43,195,347]);
  assert.equal(new Set(sites.map(p=>Math.round(p.y))).size,3);
  const city=(id:string)=>b.camps.find(c=>c.id===id)!;
  const routes=map.roads.map(([a,z])=>({from:probe.point(city(a)),to:probe.point(city(z))}));
  const plan=planBattlefieldLandforms(390,738,sites,routes,map.id,{river:map.river!.map(p=>probe.point(p)),scale:probe.board.k});
  assert.deepEqual(plan.bridges.map(bridge=>bridge.routeIndex),[0,7]);
  for(const [a,z] of map.roads){
    const p=city(a),q=city(z),from=probe.point(p),to=probe.point(q);
    for(const t of [.1,.25,.5,.75,.9]){
      const at=probe.point({x:p.x+(q.x-p.x)*t,y:p.y+(q.y-p.y)*t});
      assert.ok(distance(at,{x:from.x+(to.x-from.x)*t,y:from.y+(to.y-from.y)*t})<1e-6);
    }
    const m=midpoint(from,to);
    assert.equal(probe.campAt(m.x,m.y,8),null);
  }
  assert.deepEqual(recorder.texts.filter(t=>t.visible&&/^(?:步|弓|骑|卫|铁卫)\s*·/.test(t.text)),[]);
  for(const [i,c] of b.camps.entries()){
    const p=sites[i]!,badge=probe.campBadge(c);
    assert.equal(probe.campAt(p.x,probe.campVisual(c).top-14,0),null,'empty space above the roof is not a city target');
    assert.ok(badge.scale>=.8&&badge.scale<=.85);
    for(const hit of [p,badge]){
      v.down(1,hit.x,hit.y);v.up(1,hit.x,hit.y);assert.equal(v.selected,c.id);v.cancel();
    }
  }
  assert.equal(JSON.stringify(b),before);
  const home=probe.point(city('A01-P1')),target=probe.point(city('A01-N4'));
  v.down(2,home.x,home.y);v.move(2,target.x,target.y);v.draw(100);v.up(2,target.x,target.y);
  while(s.busy)await new Promise(resolve=>setImmediate(resolve));
  const army=s.match!.battle.armies.find(a=>a.faction==='P')!;
  assert.deepEqual([army.sourceId,army.targetId],['A01-P1','A01-N4']);
});

for(const template of templates)test(template+' current preset and random map keep each ambush midpoint out of tier-three art and padded drag targets',async()=>{
  for(const random of [false,true]){
    const {s,b,v,probe,recorder}=await board(template,random);
    const routes=battleMap(b).roads.map(([a,z])=>midpoint(b.camps.find(c=>c.id===a)!,b.camps.find(c=>c.id===z)!));
    for(const [i,p] of routes.entries())for(const q of routes.slice(i+1))assert.ok(distance(p,q)>=60);
    for(const [width,height,top,bottom] of [[390,844,47,34],[320,568,16,12],[280,428,16,18]] as const){
      v.viewport={width,height,top,bottom};v.draw(0);v.card='ambush';v.draw(1);
      const hint=v.regions.find(r=>r.id==='card-hint')!,rack=v.regions.find(r=>r.id==='card-ambush')!;
      const radius=19*Math.min(1,probe.board.k);
      for(const c of b.camps){
        const a=probe.point(c),badge=probe.campBadge(c),art=probe.campVisual(c);
        assert.ok(art.top>=hint.y+hint.h&&badge.y+badgeRadius(c.tier)*badge.scale<rack.y);
        assert.ok(a.x-art.width/2>0&&a.x+art.width/2<width);
        for(const mid of routes){
          const p=probe.point(mid);
          assert.ok(distance(badge,p)>badgeRadius(c.tier)*badge.scale+radius);
          assert.ok(Math.abs(a.x-p.x)>art.width/2+radius||p.y+radius<art.top||p.y-radius>a.y+4);
        }
      }
      for(const mid of routes){
        const p=probe.point(mid);
        assert.equal(probe.campAt(p.x,p.y,8),null);
      }
      assert.equal(recorder.depth(),0);
      if(width===280){
        const north=routes.reduce((a,b)=>a.y<b.y?a:b),pos=probe.point(north);
        v.down(1,pos.x,pos.y);v.up(1,pos.x,pos.y);
        while(s.busy)await new Promise(resolve=>setImmediate(resolve));
        assert.equal(s.match!.battle.ambushes![0]!.roadId,roadId(...battleMap(b).roads[routes.indexOf(north)]!));
      }
    }
  }
});

test('a road dwell does not arm relay, a city dwell does, and the army can be recalled at mid-road',async()=>{
  const {s,b,v,probe}=await board('radial');
  const source=b.camps[0]!,via=b.camps.find(c=>c.id==='A01-N2')!,end=b.camps.find(c=>c.id==='A01-N5')!;
  via.owner='P';via.nextShotAtMs=weaponInterval('fire',via.tier);
  v.viewport={width:390,height:844,top:47,bottom:34};v.draw(0);
  const [a,m,t,z]=[source,midpoint(source,via),via,end].map(c=>probe.point(c));
  v.down(1,a.x,a.y);v.move(1,m.x,m.y);v.draw(300);
  assert.equal(probe.gesture?.relayVia,undefined);
  v.move(1,t.x,t.y);v.draw(520);
  assert.equal(probe.gesture?.relayVia,via.id);
  v.up(1,z.x,z.y);while(s.busy)await new Promise(resolve=>setImmediate(resolve));
  assert.equal(s.error,'');const live=s.match!.battle,army=live.armies[0]!;
  assert.equal(army.relayTargetId,end.id);
  advanceSimulation(live,Math.round(army.arrivalAtMs/2));
  const p=probe.point(armyPosition(army,live.gameMs));
  v.draw(600);v.card='recall';v.draw(601);v.down(2,p.x,p.y);v.up(2,p.x,p.y);
  while(s.busy)await new Promise(resolve=>setImmediate(resolve));
  assert.equal(s.match!.battle.armies[0]!.maneuver?.returning,true);
});

test('short northbound road keeps a readable count and a tappable recall at compact scale',async()=>{
  const {s,v,probe,recorder}=await board('pass');
  assert.ok(await s.action({kind:'dispatch',sourceId:'A02-P1',targetId:'A02-N6'}));
  const b=s.match!.battle,a=b.armies[0]!;
  advanceSimulation(b,Math.round(a.arrivalAtMs/2));
  v.viewport={width:320,height:568,top:16,bottom:12};v.draw(0);
  const p=probe.point(armyPosition(a,b.gameMs)),badge=probe.campBadge(b.camps.find(c=>c.id===a.targetId)!);
  recorder.texts.length=0;v.card='recall';v.draw(1);
  const count=recorder.texts.find(t=>t.visible&&t.text===String(a.remainingCount)&&Math.abs(t.y-p.y)<48&&t.size===14);
  assert.ok(count&&count.left>p.x&&(count.left>badge.x+17*badge.scale||count.y-count.size/2>badge.y+17*badge.scale));
  v.down(1,p.x,p.y);v.up(1,p.x,p.y);
  while(s.busy)await new Promise(resolve=>setImmediate(resolve));
  assert.equal(s.match!.battle.armies[0]!.maneuver?.returning,true);
  assert.equal(recorder.depth(),0);
});

test('v4 radial seed that exhausts the retry budget still produces its ten-city layout',()=>{
  const map=generateTopology({version:4,template:'radial',seed:726292865});
  assert.deepEqual(map.camps.map(c=>[c.x,c.y]),[
    [52,77],[303,74],[58,467],[305,467],[52,205],[302,206],[59,336],[302,339],[181,196],[180,371],
  ]);
});

test('fixed pass: all three crossings stay clear and accept the correct ambush on a short board',async()=>{
  for(const [from,to] of [['N6','N7'],['N2','N5'],['N8','N3']]){
    const {s,b,v,probe,recorder}=await board('pass',false,false);
    const camp=(id:string)=>b.camps.find(c=>c.id==='A02-'+id)!;
    const a=camp(from!),z=camp(to!);
    v.viewport={width:280,height:508,top:16,bottom:12};v.draw(0);
    assert.ok(recorder.texts.some(t=>t.visible&&t.text==='浅滩'));
    const p=probe.point(midpoint(a,z));
    assert.equal(probe.campAt(p.x,p.y,8),null);
    v.card='ambush';v.draw(1);v.down(1,p.x,p.y);v.up(1,p.x,p.y);
    while(s.busy)await new Promise(resolve=>setImmediate(resolve));
    assert.equal(s.match!.battle.ambushes![0]!.roadId,roadId(a.id,z.id));
    assert.equal(recorder.depth(),0);
  }
});
