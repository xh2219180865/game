import assert from 'node:assert/strict';
import test from 'node:test';
import { roadAngle, roadDistance, roadPoint, traceRoad } from '../src/render/road-curve.ts';
import { marchFormation } from '../src/render/battle-polish.ts';
import { gridChannel, planBattlefieldLandforms } from '../src/render/battlefield-landforms.ts';
import { battlefield, generateTopology } from '../src/core/topology.ts';
import type { Point } from '../src/core/types.ts';

const distance=(p:Point,q:Point)=>Math.hypot(p.x-q.x,p.y-q.y);

test('drag paths, marching tangents, recall and ambush targeting share the identical cropped curve',()=>{
  const a={x:27,y:126};
  for(const b of [{x:293,y:126},{x:27,y:535},{x:280,y:345}])for(const chain of [true,false]){
    const start=.17,end=.78,points:Point[]=[];
    const ctx={
      beginPath(){points.length=0;},
      moveTo(x:number,y:number){points.push({x,y});},
      quadraticCurveTo(x:number,y:number,endX:number,endY:number){points.push({x,y},{x:endX,y:endY});},
    } as CanvasRenderingContext2D;
    traceRoad(ctx,a,b,start,end,chain);
    assert.equal(points.length,3);
    for(const fraction of [0,.2,.45,.7,1]){
      const t=start+fraction*(end-start),p=roadPoint(a,b,t,chain);
      const [v,w,z]=[(1-fraction)**2,2*fraction*(1-fraction),fraction**2] as const;
      const coord=(axis:'x'|'y')=>v*points[0]![axis]+w*points[1]![axis]+z*points[2]![axis];
      assert.ok(distance(p,{x:coord('x'),y:coord('y')})<1e-8);
      assert.ok(distance(p,roadPoint(b,a,1-t,chain))<1e-8);
      assert.ok(roadDistance(p,a,b,15,chain)<.5);
      const next=roadPoint(a,b,t+.00001,chain),direction=Math.atan2(next.y-p.y,next.x-p.x);
      assert.ok(Math.cos(direction-roadAngle(a,b,t,chain))>.999999);
    }
    assert.ok(roadDistance(a,a,b,28,chain)>=28);
  }
  assert.equal(roadDistance(a,a,a,12),Infinity);
  assert.equal(roadDistance(a,a,{x:29,y:129},3),Infinity);
});

test('troops unfold from the gate, follow local tangents, narrow at bridges and file in at arrival',()=>{
  const from={x:35,y:114},to={x:35,y:342},gate=.08;
  function deploy(t:number,age:number,count=55,bridge=false){
    const p=roadPoint(from,to,t),angle=roadAngle(from,to,t);
    const ranks=marchFormation(from,p,angle,count,false,bridge?[{...p,radius:90}]:[],
      {to,t,gate,age,scale:1,mounted:true,chain:false});
    assert.deepEqual(ranks[0]!.point,p);
    return ranks;
  }
  assert.equal(deploy(gate,0).length,1);
  assert.equal(deploy(.55,60).length,2);
  assert.equal(deploy(.55,950,4).length,3);
  assert.equal(deploy(.55,950,17).length,5);
  const open=deploy(.55,950),bridge=deploy(.55,950,55,true);
  assert.equal(open.length,7);
  assert.equal(deploy(1-gate,2000).length,1);
  for(let i=1;i<open.length;i++){
    const t=.55-i*11/(to.y-from.y),center=roadPoint(from,to,t);
    assert.ok(Math.abs(distance(open[i]!.point,center)-10)<1e-7);
    assert.equal(open[i]!.angle,roadAngle(from,to,t));
    assert.ok(distance(bridge[i]!.point,center)<1.3);
  }
  assert.deepEqual(open,deploy(.55,950),'paused game time must preserve formation');
});

test('four-way thumbnail and field bridges sit on their own curved tracks, off city bases',()=>{
  const sizes=new Set<number>(),riverSizes=new Set<number>();
  for(const seed of [0,1,3,5,8,10,11,15,23,44])for(const [width,k]of [[320,.61],[390,1.08],[300,.35]] as const){
    const map=generateTopology(battlefield(4,seed));
    const camps=map.camps.map(c=>({x:width/2+(c.x-180)*width/360,y:(c.y+42)*k}));
    sizes.add(camps.length);
    const at=(id:string)=>camps[map.camps.findIndex(c=>c.id===id)]!;
    const routes=map.roads.map(([a,z])=>({from:at(a),to:at(z)}));
    const channel=gridChannel(width,camps,k);
    const plan=planBattlefieldLandforms(width,650*k,camps,routes,map.id,channel);
    if(!channel){assert.equal(plan.river,null);continue;}
    riverSizes.add(camps.length);
    assert.ok(plan.river);assert.equal(plan.bridges.length,3);
    for(const deck of plan.bridges){
      const {from,to}=routes[deck.routeIndex]!;
      const t=(deck.y-from.y)/(to.y-from.y);
      assert.ok(distance(deck,roadPoint(from,to,t))<1e-6);
      assert.ok(camps.every(p=>distance(p,deck)>deck.length/2+20*channel.scale));
    }
  }
  assert.deepEqual([...riverSizes].sort((a,b)=>a-b),[9,12]);
  assert.deepEqual([...sizes].sort((a,b)=>a-b),[9,10,12]);
  assert.equal(gridChannel(320,[],1),undefined);
});
