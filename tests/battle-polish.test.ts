import test from 'node:test';
import assert from 'node:assert/strict';
import { captureScale, drawCampGlow, drawStrategyTarget, drawCaptureWave, drawTacticalRoute, impactFrame, TroopGains, marchFormation, drawIncomingFront, drawCaptureStandard } from '../src/render/battle-polish.ts';
import { factionColor, campPennant } from '../src/render/art.ts';
import { drawFieldHeader } from '../src/render/battlefield-ui.ts';
import type { BattleEvent } from '../src/core/types.ts';

function canvas(){
  const initial={globalAlpha:.7,fillStyle:'#123456',strokeStyle:'#654321',lineWidth:9};let state:Record<string,unknown>={...initial};const stack:typeof state[]=[],calls:{op:string;args:unknown[];state:typeof state}[]=[];
  const ctx=new Proxy({}, {get(_t,key){if(key in state)return state[String(key)];if(key==='measureText')return (t:string)=>({width:t.length*9});if(key==='createLinearGradient'||key==='createRadialGradient')return ()=>({addColorStop(){}});return (...args:unknown[])=>{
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

test('capture bounce follows its four keyframes, bounds and reduced motion',()=>{
  for(const [age,value]of [[0,1],[120,1.2],[260,.95],[420,1],[-1,1],[NaN,1],[Infinity,1]])assert.equal(captureScale(age!),value);
  for(let age=0;age<800;age++){assert.ok(captureScale(age)>=.95&&captureScale(age)<=1.2);assert.equal(captureScale(age,true),1);}
});
test('ground rings and routes use deterministic game time, static reduction and balanced Canvas state',()=>{
  for(const render of [
    (c:CanvasRenderingContext2D,t:number,r:boolean)=>drawTacticalRoute(c,{x:20,y:50},{x:170,y:80},'#D93829',t,r,true),
    (c:CanvasRenderingContext2D,t:number,r:boolean)=>campPennant(c,50,70,Number.MAX_SAFE_INTEGER,'P',false,3,true,t,r),
  ]){
    const traces=[];for(const [clock,reduced]of [[0,false],[100,false],[0,true],[100,true]] as const){const d=canvas();render(d.ctx,clock,reduced);d.balanced();traces.push(d.calls);}
    assert.notDeepEqual(traces[0],traces[1]);assert.deepEqual(traces[2],traces[3]);
  }
});
test('city grounding is static earth rather than a rotating ownership ring',()=>{
  const d=canvas(),traces=[0,500].map(t=>{d.calls.length=0;drawCampGlow(d.ctx,{x:50,y:70},3,'P',t,false);d.balanced();return [...d.calls];});
  assert.deepEqual(traces[0],traces[1]);assert.ok(!traces[0]!.some(c=>c.op==='rotate'));
});
test('capture waves expire exactly, have bounded radii and reject invalid input',()=>{
  for(const age of [-1,0,120,619,620,NaN,Infinity])for(const reduced of [false,true]){
    const d=canvas();drawCaptureWave(d.ctx,{x:40,y:60},'P',age,reduced);d.balanced();
    const arcs=d.calls.filter(c=>c.op==='arc');assert.equal(arcs.length,!reduced&&age>=0&&age<620?1:0);
    for(const arc of arcs)assert.ok(Number(arc.args[2])<=60);
  }
  const d=canvas();drawTacticalRoute(d.ctx,{x:0,y:0},{x:0,y:0},'#fff',0,false,true);drawCampGlow(d.ctx,{x:NaN,y:0},1,'P',0,false);assert.equal(d.calls.length,0);
});
test('city receipts merge at 399ms, split at 400ms, stay within two slots and expire by game time',()=>{
  const gains=new TroopGains(),event=(type:BattleEvent['type'],amount:number,reason?:string)=>({id:1,atMs:0,type,amount,targetId:'camp',reason} as BattleEvent);
  gains.consume(event('production',1),'P',0);assert.equal(gains.frames('camp','P',0).length,0);
  gains.consume(event('garrison-change',1),'P',0);gains.consume(event('garrison-change',2),'P',399);assert.equal(gains.frames('camp','P',399)[0]!.amount,3);
  gains.consume(event('garrison-change',4),'P',400);assert.equal(gains.frames('camp','P',400).length,2);
  gains.consume(event('garrison-loss',2),'P',401);gains.consume(event('garrison-loss',3),'P',402);assert.deepEqual(gains.frames('camp','P',402).map(f=>f.amount),[4,-5]);
  assert.equal(new Set(gains.frames('camp','P',402).map(f=>f.slot)).size,2);
  gains.consume(event('upgrade',10),'P',403);assert.deepEqual(gains.frames('camp','P',403).map(f=>f.amount),[-5,-10]);
  assert.equal(gains.frames('camp','P',1103).length,0);
  for(const amount of [NaN,Infinity,.5,0,-2])gains.consume(event('garrison-loss',amount),'P',1200);assert.equal(gains.frames('camp','P',1200).length,0);
  gains.consume(event('card',2,'supply'),'P',1300);assert.equal(gains.frames('camp','P',1300)[0]!.amount,2);assert.equal(gains.frames('camp','E1',1300).length,0);
  gains.consume(event('garrison-change',-3),'P',1400);assert.equal(gains.frames('camp','P',1400)[0]!.amount,-3);gains.consume(event('capture',1),'P',1400);assert.equal(gains.frames('camp','P',1400).length,0);
  gains.consume(event('card',6,'supply'),'P',1500);gains.reset();assert.equal(gains.frames('camp','P',1500).length,0);
});

test('formations keep the true head, grow within the travelled road and stay bounded under pressure',()=>{
  for(const angle of [0,Math.PI/2,Math.PI,-Math.PI/4])for(const travel of [0,10,28,100])for(const count of [1,5,20,50,256]){
    const from={x:40,y:50},head={x:40+Math.cos(angle)*travel,y:50+Math.sin(angle)*travel};
    const before=JSON.stringify({from,head}),members=marchFormation(from,head,angle,count);
    assert.deepEqual(members[0]!.point,head);assert.ok(members.length<=7&&members.length<=count);
    for(const {point}of members){const along=(point.x-from.x)*Math.cos(angle)+(point.y-from.y)*Math.sin(angle);assert.ok(along>=-1e-8&&along<=travel+1e-8);}
    assert.equal(marchFormation(from,head,angle,count,true).length,1);assert.equal(JSON.stringify({from,head}),before);
  }
  for(const count of [0,-1,NaN,Infinity,1.5])assert.deepEqual(marchFormation({x:0,y:0},{x:10,y:0},0,count),[]);
});
test('incoming warnings and planted standards respect expiry, quiet mode and Canvas state',()=>{
  for(const eta of [-1,0,2500,2501,NaN]){const d=canvas();drawIncomingFront(d.ctx,{x:50,y:60},{x:10,y:10},eta,100,false);d.balanced();assert.equal(d.calls.length>0,eta>=0&&eta<=2500);}
  const traces=[0,500].map(clock=>{const d=canvas();drawIncomingFront(d.ctx,{x:50,y:60},{x:10,y:10},1000,clock,true);d.balanced();return d.calls;});assert.deepEqual(traces[0],traces[1]);
  for(const age of [-1,0,1000,1599,1600,NaN]){const d=canvas();drawCaptureStandard(d.ctx,{x:50,y:60},'P',age,false);d.balanced();assert.equal(d.calls.length>0,age>=0&&age<1600);}
});
test('a bridge narrows only the decorative ranks while keeping the actual head and source bounds',()=>{
  const from={x:0,y:0},head={x:80,y:0},corridors=[{x:50,y:0,radius:25}];
  const open=marchFormation(from,head,0,40),bridge=marchFormation(from,head,0,40,false,corridors);
  assert.deepEqual(bridge[0],open[0]);assert.equal(bridge.length,open.length);
  assert.ok(bridge.slice(1).every(m=>Math.abs(m.point.y)<=2.2&&m.point.x>=0&&m.point.x<=80));
  assert.ok(open.some(m=>Math.abs(m.point.y)===18));
  assert.deepEqual(marchFormation(from,head,0,40,false,[{x:NaN,y:0,radius:25}]),open);
});
test('power bar uses owned camps, omits neutral and redistributes after a capture; zero totals stay finite',()=>{
  for(const counts of [[1,1,1,1],[3,1,0,0],[0,0,0,0]]){
    const d=canvas(),ids=['P','E1','E2','E3'] as const;
    drawFieldHeader(d.ctx,375,16,'04:00','1城','地图',false,ids.map((faction,i)=>({faction,camps:counts[i]!})));
    d.balanced();const spans=d.calls.filter(c=>c.op==='fillRect'&&c.args[1]===59&&c.args[3]===5);
    assert.equal(spans.length,counts.filter(Boolean).length);
    for(const span of spans){const id=ids.find(id=>factionColor(id)===span.state.fillStyle)!;assert.equal(span.args[2],240*counts[ids.indexOf(id)]!/counts.reduce((a,b)=>a+b,0));}
  }
});

test('unified badge: ready arrow stays visible through a breathing loop, breathes, freezes with game time and reduces to a static crown',()=>{
  const draw=(time:number,reduced=false,ready=true,owner:'P'|'E2'='P',tier=1)=>{const d=canvas();campPennant(d.ctx,80,120,30,owner,false,tier,false,time,reduced,ready);d.balanced();return d.calls;};
  for(const time of [0,350,700,1399,1400,1750]){
    const ops=draw(time),arrow=ops.filter(c=>c.op==='moveTo'&&c.state.strokeStyle==='#6C471E');
    assert.ok(Math.abs(Number(arrow[0]!.args[1])-(120-25-(Math.sin(time*.005)+1)/2*3+5))<1e-8);
    assert.ok(Math.abs(Number(arrow[0]!.state.globalAlpha)-.7*(.8+(Math.sin(time*.005)+1)/2*.2))<1e-8);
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

test('threat rings animate only on a fresh alert, reduce to a static ring and preserve Canvas state',async()=>{
  const {drawThreatRing}=await import('../src/render/battle-polish.ts');
  const draw=(clock:number,reduced:boolean,emphasized=true)=>{const d=canvas();drawThreatRing(d.ctx,{x:60,y:80},clock,reduced,emphasized);d.balanced();return d.calls;};
  assert.notDeepEqual(draw(0,false),draw(300,false));assert.deepEqual(draw(0,true),draw(300,true));assert.deepEqual(draw(0,false,false),draw(300,false,false));
});

test('ground pigments fade to transparent, cache per context and never colour neutral or invalid camps',()=>{
  const d=canvas(),stops:{offset:number;color:string}[][]=[];
  d.ctx.save();d.ctx.createRadialGradient=()=>{const colors:typeof stops[number]=[];stops.push(colors);return {addColorStop(offset:number,color:string){colors.push({offset,color});}} as CanvasGradient;};
  for(const owner of ['P','E1','E2','E3'] as const){
    for(const clock of [0,600])for(const tier of [1,2,3])drawCampGlow(d.ctx,{x:50+clock,y:70},tier,owner,clock,false,.8);
  }
  assert.equal(stops.length,4,'one gradient per pigment, independent of city position, tier and time');
  assert.equal(new Set(stops.map(s=>s[0]!.color)).size,4);
  for(const s of stops){assert.ok(parseInt(s[0]!.color.slice(-2),16)/255>=.25&&parseInt(s[0]!.color.slice(-2),16)/255<=.35);assert.equal(s.at(-1)!.offset,1);assert.equal(s.at(-1)!.color.slice(-2),'00');}
  d.calls.length=0;drawCampGlow(d.ctx,{x:50,y:70},1,null,0,false);assert.equal(stops.length,4);assert.ok(!d.calls.some(c=>c.op==='stroke'));
  d.calls.length=0;for(const scale of [0,-1,NaN,Infinity])drawCampGlow(d.ctx,{x:50,y:70},1,'P',0,false,scale);assert.equal(d.calls.length,0);d.ctx.restore();d.balanced();
});

test('strategy warmth breathes only with game time and stays static with reduced motion',()=>{
  const d=canvas(),draw=(time:number,reduced:boolean)=>{d.calls.length=0;drawStrategyTarget(d.ctx,{x:50,y:70},time,reduced);d.balanced();return [...d.calls];};
  const start=draw(0,false);assert.deepEqual(start,draw(0,false));assert.notDeepEqual(start,draw(600,false));assert.deepEqual(draw(0,true),draw(600,true));
  d.calls.length=0;drawStrategyTarget(d.ctx,{x:NaN,y:0},0,false);drawStrategyTarget(d.ctx,{x:0,y:0},0,false,0);assert.equal(d.calls.length,0);
});

test('tier edges replace detached blocks while larger exact troop text keeps a dark outline',()=>{
  for(const tier of [1,2,3])for(const value of [0,8,99,140]){
    const d=canvas();campPennant(d.ctx,80,120,value,'P',false,tier);d.balanced();
    assert.ok(!d.calls.some(c=>c.op==='fillRect'||c.op==='strokeRect'));
    const text=d.calls.find(c=>c.op==='fillText')!;assert.equal(text.args[0],String(value));assert.match(String(text.state.font),/^900 14px/);
    assert.ok(d.calls.some(c=>c.op==='strokeText'&&c.state.strokeStyle==='#241B19'));
    assert.ok(d.calls.some(c=>c.op==='stroke'&&c.state.strokeStyle===(tier===1?'#8D795B':tier===2?'#BFA16B':'#AF915B')));
    assert.equal(d.calls.some(c=>c.op==='stroke'&&c.state.strokeStyle==='#79613E'),tier===3);
  }
});
