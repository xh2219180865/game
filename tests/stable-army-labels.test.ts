import test from 'node:test';
import assert from 'node:assert/strict';
import { StableArmyLabels, placeArmyLabels, type Rect } from '../src/render/battle-presentation.ts';

const bounds={x:0,y:0,w:375,h:600};
const frame=(gameMs=0,reduced=false)=>({gameMs,reduced,compact:false,pixelRatio:2});
const army=(id='a',x=150,y=200,width=36,routeIndex=1)=>({id,point:{x,y},width,routeIndex});
const overlap=(a:Rect,b:Rect)=>a.x<b.x+b.w+3&&a.x+a.w+3>b.x&&a.y<b.y+b.h+3&&a.y+a.h+3>b.y;
function assertOverhead(r:Rect,item:ReturnType<typeof army>,lift=0){
  assert.ok(r,'the marching count stays visible');
  assert.equal(r.w,item.width);
  assert.equal(r.x+r.w/2,item.point.x);
  assert.equal(r.y+r.h/2,item.point.y-48-lift);
}

test('one marching count stays centred for both directions, near-vertical turns and changed widths',()=>{
  const labels=new StableArmyLabels();
  for(let step=0;step<=100;step++){
    const item=army('a',150+(step%2)*.5,200+Math.abs(step-50)*.5,[44,60,28,39,36][step%5]!);
    assertOverhead(labels.layout([item],bounds,frame(step*16)).get('a')!,item);
  }
});

test('390px gate and 320px compact approach keep a fixed overhead count through the former side detours',()=>{
  const labels=new StableArmyLabels();
  for(const [x,y] of [[298,261],[290,267],[284,272],[252,296]] as const){
    const item=army('yellow',x,y,30);
    assertOverhead(labels.layout([item],bounds,frame()).get(item.id)!,item);
  }
  const item=army('green',171,362,30),field={x:8,y:115,w:304,h:347};
  assert.deepEqual(labels.layout([item],field,{...frame(),compact:true}).get(item.id),{x:156,y:311,w:30,h:24});
});

test('unrelated roads never displace each other, even at an exact crossing or in reversed priority order',()=>{
  const labels=new StableArmyLabels(),original=army();
  for(let i=0;i<=60;i++){
    const other=army('crossing',120+i,200,30,2);
    const result=labels.layout(i%2?[other,original]:[original,other],bounds,frame(i*16));
    assertOverhead(result.get('a')!,original);assertOverhead(result.get(other.id)!,other);
  }
});

test('same-road labels ease vertically in game time, hold their rows through a crossing and release with hysteresis',()=>{
  const labels=new StableArmyLabels(),a=army();
  function check(ms:number,dx:number,dy:number,lift:number,reverse=false){
    const b=army('b',a.point.x+dx,a.point.y+dy);
    const items=reverse?[b,a]:[a,b],result=labels.layout(items,bounds,frame(ms));
    assertOverhead(result.get('a')!,a);assertOverhead(result.get('b')!,b,lift);
    assert.deepEqual(labels.layout(items,bounds,frame(ms)),result,'repainting a paused frame cannot advance the offset');
  }
  check(0,41,0,0);
  check(16,39,0,2);
  check(80,41,0,10,true);
  check(160,39,0,20);
  check(240,0,-1,20,true);
  check(320,0,1,20);
  check(480,-47,0,20,true);
  check(496,-48,0,18);
  check(576,-41,0,8);
  check(640,-42,0,0);
});

test('reduced motion follows physical separation without a timed animation or a jump at contact',()=>{
  const labels=new StableArmyLabels(),lower=army();
  for(const [ms,gap,lift] of [[0,26,0],[1,23,2],[2,22,4],[200,22,4],[201,14,20],[202,23,2],[203,24,0]] as const){
    const upper=army('upper',150,200-gap),result=labels.layout([upper,lower],bounds,frame(ms,true));
    assertOverhead(result.get(upper.id)!,upper,lift);assertOverhead(result.get(lower.id)!,lower);
  }
});

test('completed armies and match reset discard staggered rows even when IDs are reused',()=>{
  for(const clear of [(l:StableArmyLabels)=>l.reset(),(l:StableArmyLabels)=>l.layout([],bounds,frame(50))]){
    const labels=new StableArmyLabels(),items=[army(),army('b')];
    const result=labels.layout(items,bounds,frame());
    assertOverhead(result.get('a')!,items[0]!);assertOverhead(result.get('b')!,items[1]!,20);
    clear(labels);
    assertOverhead(labels.layout([items[1]!],bounds,frame()).get('b')!,items[1]!);
  }
});

test('labels clamp continuously to viewport edges, reject invalid input and never seek distant space',()=>{
  for(const size of [{x:8,y:52,w:304,h:420},{x:0,y:0,w:430,h:740}]){
    const labels=new StableArmyLabels();
    for(const x of [size.x+4,size.x+size.w-4])for(const y of [size.y+4,size.y+size.h-4]){
      const item=army('edge',x,y,44),r=labels.layout([item],size,frame()).get('edge')!;
      assert.ok(r.x>=size.x&&r.y>=size.y&&r.x+r.w<=size.x+size.w&&r.y+r.h<=size.y+size.h);
      assert.ok(Math.abs(r.x+r.w/2-x)<=22);assert.equal(r.y,Math.max(size.y,y-60));
    }
  }
  const labels=new StableArmyLabels();
  assert.equal(labels.layout([army('outside',-500,-500)],bounds,frame()).size,0);
  assert.equal(labels.layout([army()],{...bounds,h:23},frame()).size,0);
  for(const width of [0,-1,NaN,Infinity,400])assert.equal(labels.layout([army('invalid',150,200,width)],bounds,frame()).size,0);
  for(const value of [NaN,Infinity,-Infinity]){
    assert.equal(labels.layout([army('invalid',value,200)],bounds,frame()).size,0);
    assert.equal(labels.layout([army()],{...bounds,y:value},frame()).size,0);
  }
});

test('crowded armies retain separate IDs and non-overlapping local labels with bounded cache',()=>{
  const labels=new StableArmyLabels();
  for(let i=0;i<20;i++){
    const items=Array.from({length:256},(_,j)=>army(`${i}-${j}`,60+(j%16)*16,100+Math.floor(j/16)*16));
    const result=labels.layout(items,bounds,frame(i*16)),rects=[...result.values()];
    assert.ok(result.size>0&&result.size<items.length,'crowding omits labels instead of merging counts or scanning the map');
    for(const [id,r] of result){
      const item=items.find(a=>a.id===id)!;
      assert.equal(r.w,item.width);assert.equal(r.x+r.w/2,item.point.x);
      assert.ok(r.y>=item.point.y-80&&r.y<=item.point.y-60);
    }
    for(let j=0;j<rects.length;j++)for(let k=j+1;k<rects.length;k++)assert.ok(!overlap(rects[j]!,rects[k]!));
    const cache=Object.getOwnPropertyDescriptor(labels,'offsets')!.value as Map<string,unknown>;
    assert.ok(cache.size<=items.length);assert.ok([...cache.keys()].every(id=>id.startsWith(`${i}-`)));
  }
  labels.layout([],bounds,frame(400));
  assert.equal((Object.getOwnPropertyDescriptor(labels,'offsets')!.value as Map<string,unknown>).size,0);
});

test('existing stateless placement remains available for legacy callers',()=>{
  assert.ok(placeArmyLabels([army()],bounds,[]).has('a'));
});

test('a narrow-screen volley receipt uses free roof-side space before drifting beneath another front',()=>{
  const target={x:240.889,y:152.741},city={x:208.889,y:118.741,w:66,h:70};
  const armyCount={x:175,y:94,w:40,h:24};
  const result=placeArmyLabels([{id:'volley',point:target,width:62}],{x:8,y:68,w:304,h:416},[city,armyCount],true);
  const r=result.get('volley')!;assert.ok(r);
  assert.ok(r.y+r.h<=city.y-3,'a free upper corner is preferable to a remote lower callout');
  assert.ok(r.x>=8&&r.x+r.w<=312);assert.ok(!overlap(r,city)&&!overlap(r,armyCount));
});
