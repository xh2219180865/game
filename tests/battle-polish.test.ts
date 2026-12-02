import test from 'node:test';
import assert from 'node:assert/strict';
import { captureScale, drawCampGlow, drawCaptureWave, drawTacticalRoute, drawMarchDots, impactFrame, TroopGains } from '../src/render/battle-polish.ts';
import { factionColor, campPennant } from '../src/render/art.ts';
import { drawFieldHeader } from '../src/render/battlefield-ui.ts';
import type { BattleEvent } from '../src/core/types.ts';

function canvas(){
  const initial={globalAlpha:.7,fillStyle:'#123456',strokeStyle:'#654321',lineWidth:9};let state:Record<string,unknown>={...initial};const stack:typeof state[]=[],calls:{op:string;args:unknown[];state:typeof state}[]=[];
  const ctx=new Proxy({}, {get(_t,key){if(key in state)return state[String(key)];if(key==='measureText')return (t:string)=>({width:t.length*9});if(key==='createLinearGradient')return ()=>({addColorStop(){}});return (...args:unknown[])=>{
    for(const n of args)if(typeof n==='number')assert.ok(Number.isFinite(n));
    calls.push({op:String(key),args,state:{...state}});if(key==='save')stack.push({...state});if(key==='restore')state=stack.pop()!;
  }},set(_t,key,value){state[String(key)]=value;return true}}) as CanvasRenderingContext2D;
  return {ctx,calls,balanced(){assert.deepEqual(state,initial);assert.equal(stack.length,0)}};
}

test('ownership palette is shared by all five factions and legacy enemy',()=>{
  assert.deepEqual(['P','E1','E2','E3',null].map(id=>factionColor(id as 'P')),['#D93829','#2B73B6','#2E8B57','#78388C','#7A7A7A']);
  assert.equal(factionColor('E'),factionColor('E1'));
});

test('impact is bounded to ±2px and 150ms, damage text expires at 450ms, quiet mode never shakes',()=>{
  for(let age=0;age<450;age++){
    const frame=impactFrame(25,age)!;assert.ok(Math.abs(frame.offsetX)<=2);if(age>=150)assert.equal(frame.offsetX,0);
    assert.ok(frame.rise>=0&&frame.rise<18&&frame.alpha>0&&frame.alpha<=1);
    assert.deepEqual(impactFrame(25,age,true),{offsetX:0,rise:0,alpha:1});
  }
  for(const [amount,age]of [[0,0],[-1,1],[1.5,0],[NaN,0],[25,-1],[25,450],[25,Infinity]])assert.equal(impactFrame(amount!,age!),null);
});

test('march beads follow the real path in groups of 3–5 and remain cosmetic, finite and frame-stable',()=>{
  for(const count of [1,25,50]){
    const traces=[];for(const [clock,reduced]of [[0,false],[100,false],[0,true],[100,true]] as const){
      const d=canvas();drawMarchDots(d.ctx,{x:0,y:10},{x:120,y:10},{x:80,y:10},'P',count,clock,reduced);d.balanced();
      const dots=d.calls.filter(c=>c.op==='arc');assert.equal(dots.length,count<30?3:5);
      for(const dot of dots){assert.ok(Number(dot.args[0])>=0&&Number(dot.args[0])<80);assert.ok(Math.abs(Number(dot.args[1])-10)<=1.7);assert.ok(Number(dot.state.globalAlpha)<=.7);}
      traces.push(d.calls);
    }
    assert.notDeepEqual(traces[0],traces[1]);assert.deepEqual(traces[2],traces[3]);
  }
  for(const head of [0,2]){const d=canvas();drawMarchDots(d.ctx,{x:0,y:0},{x:100,y:0},{x:head,y:0},'P',25,0,false);assert.equal(d.calls.filter(c=>c.op==='arc').length,0);d.balanced();}
  const d=canvas();drawMarchDots(d.ctx,{x:NaN,y:0},{x:100,y:0},{x:80,y:0},'P',25,0,false);assert.equal(d.calls.length,0);
});
test('capture bounce follows its four keyframes, bounds and reduced motion',()=>{
  for(const [age,value]of [[0,1],[120,1.2],[260,.95],[420,1],[-1,1],[NaN,1],[Infinity,1]])assert.equal(captureScale(age!),value);
  for(let age=0;age<800;age++){assert.ok(captureScale(age)>=.95&&captureScale(age)<=1.2);assert.equal(captureScale(age,true),1);}
});
test('ground rings and routes use deterministic game time, static reduction and balanced Canvas state',()=>{
  for(const render of [
    (c:CanvasRenderingContext2D,t:number,r:boolean)=>drawCampGlow(c,{x:50,y:70},3,'P',t,r),
    (c:CanvasRenderingContext2D,t:number,r:boolean)=>drawTacticalRoute(c,{x:20,y:50},{x:170,y:80},'#D93829',t,r,true),
    (c:CanvasRenderingContext2D,t:number,r:boolean)=>campPennant(c,50,70,Number.MAX_SAFE_INTEGER,'P',false,3,true,t,r),
  ]){
    const traces=[];for(const [clock,reduced]of [[0,false],[100,false],[0,true],[100,true]] as const){const d=canvas();render(d.ctx,clock,reduced);d.balanced();traces.push(d.calls);}
    assert.notDeepEqual(traces[0],traces[1]);assert.deepEqual(traces[2],traces[3]);
  }
});
test('capture waves expire exactly, have bounded radii and reject invalid input',()=>{
  for(const age of [-1,0,120,619,620,NaN,Infinity])for(const reduced of [false,true]){
    const d=canvas();drawCaptureWave(d.ctx,{x:40,y:60},'P',age,reduced);d.balanced();
    const arcs=d.calls.filter(c=>c.op==='arc');assert.equal(arcs.length,!reduced&&age>=0&&age<620?1:0);
    for(const arc of arcs)assert.ok(Number(arc.args[2])<=60);
  }
  const d=canvas();drawTacticalRoute(d.ctx,{x:0,y:0},{x:0,y:0},'#fff',0,false,true);drawCampGlow(d.ctx,{x:NaN,y:0},1,'P',0,false);assert.equal(d.calls.length,0);
});
test('gains coalesce actual committed additions and reset on ownership, expiry and restore',()=>{
  const gains=new TroopGains();const event=(type:BattleEvent['type'],amount:number,reason?:string)=>({id:1,atMs:100,type,amount,targetId:'camp',reason} as BattleEvent);
  gains.consume(event('production',1),'P',100);gains.consume(event('production',2),'P',200);
  assert.deepEqual(gains.frame('camp','P',100),{amount:3,rise:0,alpha:1});
  for(const invalid of [NaN,-2,0,Infinity,.5])gains.consume(event('production',invalid),'P',250);
  gains.consume(event('garrison-change',-5),'P',250);assert.equal(gains.frame('camp','P',250)?.amount,3);
  assert.equal(gains.frame('camp','P',800),null);
  gains.consume(event('card',6,'supply'),'P',900);assert.equal(gains.frame('camp','P',900)?.amount,6);
  gains.consume(event('capture',9),'E1',910);assert.equal(gains.frame('camp','E1',910),null);
  gains.consume(event('production',1),'P',1000);assert.equal(gains.frame('camp','E1',1000),null);
  gains.consume(event('production',1),'P',1100);gains.reset();assert.equal(gains.frame('camp','P',1100),null);
});
test('power bar uses owned camps, omits neutral and redistributes after a capture; zero totals stay finite',()=>{
  for(const counts of [[1,1,1,1],[3,1,0,0],[0,0,0,0]]){
    const d=canvas(),ids=['P','E1','E2','E3'] as const;
    drawFieldHeader(d.ctx,375,16,'04:00','1城','地图',false,ids.map((faction,i)=>({faction,camps:counts[i]!})));
    d.balanced();const spans=d.calls.filter(c=>c.op==='fillRect'&&c.args[1]===59&&c.args[3]===5);
    assert.equal(spans.length,counts.filter(Boolean).length);
    for(const span of spans){const id=ids.find(id=>factionColor(id)===span.state.fillStyle)!;assert.equal(span.args[2],120*counts[ids.indexOf(id)]!/counts.reduce((a,b)=>a+b,0));}
  }
});

test('unified badge: ready arrow rises and fades through a repeating loop, breathes, freezes with game time and reduces to a static crown',()=>{
  const draw=(time:number,reduced=false,ready=true,owner:'P'|'E2'='P',tier=1)=>{const d=canvas();campPennant(d.ctx,80,120,30,owner,false,tier,false,time,reduced,ready);d.balanced();return d.calls;};
  for(const time of [0,350,700,1399,1400,1750]){
    const ops=draw(time),arrow=ops.filter(c=>c.op==='moveTo'&&c.state.strokeStyle==='#6C471E');
    assert.ok(Math.abs(Number(arrow[0]!.args[1])-(120-23-(time%1400)/1400*6+4))<1e-8);
    assert.ok(Math.abs(Number(arrow[0]!.state.globalAlpha)-.7*(1-(time%1400)/1400*.6))<1e-8);
    assert.deepEqual(ops,draw(time),'same game time produces identical crown and light');
    assert.ok(ops.some(c=>c.op==='stroke'&&c.state.strokeStyle==='#F2CC78'));
  }
  assert.deepEqual(draw(0,true),draw(800,true));
  for(const ops of [draw(0,false,false),draw(0,false,true,'E2'),draw(0,false,true,'P',3)]){
    assert.ok(!ops.some(c=>c.state.strokeStyle==='#6C471E'),'unready, enemy and tier-3 shields have no upgrade arrow');
    assert.ok(!ops.some(c=>c.op==='stroke'&&c.state.strokeStyle==='#F2CC78'));
  }
});

test('full shields glow gold and twinkle without inventing troop text or leaking shadow state',()=>{
  for(const owner of ['P','E2',null] as const)for(const full of [false,true]){
    const traces=[];
    for(const [clock,reduced]of [[0,false],[300,false],[0,true],[300,true]] as const){
      const d=canvas();campPennant(d.ctx,80,120,140,owner,false,3,full,clock,reduced);d.balanced();
      const outline=d.calls.filter(c=>c.op==='stroke'&&c.state.shadowColor==='#FFD700');
      assert.equal(outline.length,full?1:0);if(full)assert.equal(outline[0]!.state.shadowBlur,6);
      const sparks=d.calls.filter(c=>c.op==='arc'&&c.args[2]===1.2);assert.equal(sparks.length,full?1:0);
      assert.deepEqual(d.calls.filter(c=>c.op==='fillText').map(c=>c.args[0]),['140']);traces.push(d.calls);
    }
    if(full)assert.notDeepEqual(traces[0],traces[1]);assert.deepEqual(traces[2],traces[3]);
  }
});
