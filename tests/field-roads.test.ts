import test from 'node:test';
import assert from 'node:assert/strict';
import {createBattle} from '../src/core/battle.ts';
import {MAPS} from '../src/core/maps.ts';
import {loadPaintedFixture} from './painted-fixture.ts';
import {drawRoads,roadPoint,ChainFire} from '../src/render/tactical-art.ts';

await loadPaintedFixture();
function drawing(){
  const stack:unknown[]=[],segments:number[][]=[],images:number[][]=[],smoke:number[][]=[];
  const ctx=new Proxy({globalAlpha:1} as unknown as CanvasRenderingContext2D,{get(obj,key){
    if(key==='createRadialGradient')return ()=>({addColorStop(){}});
    if(key in obj)return Reflect.get(obj,key);
    return (...args:number[])=>{
      if(key==='save')stack.push({...obj});
      if(key==='restore'){assert.ok(stack.length);Object.assign(obj,stack.pop());}
      if(key==='translate')segments.push(args);
      if(key==='drawImage')images.push(args.slice(1));
      if(key==='fillRect')smoke.push(args);
    };
  }});
  return {ctx,segments,images,smoke,balanced(){assert.equal(stack.length,0);assert.equal(ctx.globalAlpha,1);}};
}

for(const id of Object.keys(MAPS) as (keyof typeof MAPS)[])test(`${id}: every real road follows a reversible curved texture strip, with no invented branch or state mutation`,()=>{
  const b=createBattle(id,{id:'roads-art',firstDragCompleted:true}),before=JSON.stringify(b);
  for(const scale of [.6,1,1.15]){
    const d=drawing(),point=(p:{x:number;y:number})=>({x:p.x*scale,y:p.y*scale});drawRoads(d.ctx,b,point,null,scale);d.balanced();
    const edges=MAPS[id].roads;
    assert.equal(d.segments.length,edges.length*6);
    let ferries=0;
    for(const [i,[a,z]] of edges.entries()){
      const from=point(b.camps.find(c=>c.id===a)!),to=point(b.camps.find(c=>c.id===z)!);
      const dx=to.x-from.x,dy=to.y-from.y,length=Math.hypot(dx,dy);
      const ship=(id:string)=>/^A05-N[5-8]$/.test(id),chain=ship(a)&&ship(z);
      if(ship(a)!==ship(z))ferries++;
      for(let j=0;j<6;j++){
        const [x,y]=d.segments[i*6+j]!,reverse=roadPoint(to,from,1-j/6,chain);
        assert.ok(Math.hypot(x!-reverse.x,y!-reverse.y)<1e-8);
        const along=((x!-from.x)*dx+(y!-from.y)*dy)/(length*length);
        const bend=Math.abs((x!-from.x)*dy-(y!-from.y)*dx)/(length*length);
        assert.ok(Math.abs(along-j/6)<1e-8&&bend<=.1);
        if(j===3)assert.ok(bend>=.05);
      }
    }
    assert.equal(d.images.length,(edges.length-ferries)*6);
    for(const [sx,sy,w,h] of d.images)assert.ok(sx!>=0&&sy!>=0&&w!>0&&h!>0&&sx!+w!<=840&&sy!+h!<=560);
    assert.equal(JSON.stringify(b),before);
    const repeat=drawing();drawRoads(repeat.ctx,b,point,null,scale);assert.deepEqual(repeat.images,d.images);
  }
});

test('fire uses the same chain in reverse, freezes in place and only smokes on an early break',()=>{
  const b=createBattle('A05',{id:'chain'}),fx=new ChainFire();
  const draw=(at:number,reduced=false)=>{
    b.gameMs=at;const d=drawing(),before=JSON.stringify(b);
    fx.draw(d.ctx,b,p=>p,reduced);d.balanced();assert.equal(JSON.stringify(b),before);return d;
  };
  b.fireWarnings=[{sourceId:'A05-N6',targetId:'A05-N5',owner:'E1',faction:'P',atMs:2000}];
  const start=draw(0),mid=draw(1000);
  assert.ok(start.images[0]![5]!>mid.images[0]![5]!);
  assert.deepEqual(draw(1000).images,mid.images);
  b.fireWarnings=[];const broken=draw(1000);
  assert.equal(broken.images.length,0);assert.equal(broken.smoke.length,1);
  assert.equal(draw(1360).smoke.length,0);
  b.fireWarnings=[{sourceId:'A05-N6',targetId:'A05-N7',owner:'E1',faction:'P',atMs:4000}];
  assert.deepEqual(draw(2000,true).images,draw(3500,true).images);
  b.fireWarnings=[];assert.equal(draw(4000).smoke.length,0);
  fx.reset();assert.equal(draw(0).images.length,0);
});
