import {PLAQUE} from '../src/render/plaque-material.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { captureScale, drawCampGlow, drawStrategyTarget, drawCaptureWave, drawTacticalRoute, impactFrame, TroopGains, marchFormation, drawIncomingFront, drawCaptureGlow } from '../src/render/battle-polish.ts';
import { campRim, factionColor, campPennant } from '../src/render/art.ts';
import { drawFieldHeader } from '../src/render/battlefield-ui.ts';
import type { BattleEvent } from '../src/core/types.ts';

function canvas(){
  const initial={globalAlpha:.7,fillStyle:'#123456',strokeStyle:'#654321',lineWidth:9};let state:Record<string,unknown>={...initial};const stack:typeof state[]=[],calls:{op:string;args:unknown[];state:typeof state}[]=[];
  const ctx=new Proxy({}, {get(_t,key){if(key in state)return state[String(key)];if(key==='measureText')return (t:string)=>({width:t.length*9});if(key==='createLinearGradient'||key==='createRadialGradient')return ()=>({addColorStop(){}});return (...args:unknown[])=>{
    for(const n of args)if(typeof n==='number')assert.ok(Number.isFinite(n));
    calls.push({op:String(key),args,state:{...state,fillStyle:typeof state.fillStyle==='object'?'gradient':state.fillStyle}});if(key==='save')stack.push({...state});if(key==='restore')state=stack.pop()!;
  }},set(_t,key,value){state[String(key)]=value;return true}}) as CanvasRenderingContext2D;
  return {ctx,calls,balanced(){assert.deepEqual(state,initial);assert.equal(stack.length,0)}};
}

test('ownership palette is shared by all five factions and legacy enemy',()=>{
  assert.deepEqual(['P','E1','E2','E3',null].map(id=>factionColor(id as 'P')),['#BB4734','#3C6596','#428368','#CE9A39','#8E8779']);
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
  for(const [age,value]of [[0,1],[60,1.025],[130,.99],[200,1],[-1,1],[NaN,1],[Infinity,1]])assert.equal(captureScale(age!),value);
  for(let age=0;age<800;age++){assert.ok(captureScale(age)>=.99&&captureScale(age)<=1.025);assert.equal(captureScale(age,true),1);}
});
test('ground rings and routes use deterministic game time, static reduction and balanced Canvas state',()=>{
  for(const render of [
    (c:CanvasRenderingContext2D,t:number,r:boolean)=>drawTacticalRoute(c,{x:20,y:50},{x:170,y:80},'#D93829',t,r,true),
  ]){
    const traces=[];for(const [clock,reduced]of [[0,false],[100,false],[0,true],[100,true]] as const){const d=canvas();render(d.ctx,clock,reduced);d.balanced();traces.push(d.calls);}
    assert.notDeepEqual(traces[0],traces[1]);assert.deepEqual(traces[2],traces[3]);
  }
});
test('all cities have a static ownership ring and grounded shadow',()=>{
  const d=canvas(),traces=[0,500].map(t=>{d.calls.length=0;drawCampGlow(d.ctx,{x:50,y:70},3,'P',t,false);d.balanced();return [...d.calls];});
  assert.deepEqual(traces[0],traces[1]);assert.ok(!traces[0]!.some(c=>c.op==='rotate'));
  for(const owner of ['P','E1','E2','E3',null] as const)for(const tier of [1,2,3]){
    d.calls.length=0;drawCampGlow(d.ctx,{x:50,y:70},tier,owner,500,true);d.balanced();
    assert.equal(d.calls.filter(c=>c.op==='ellipse').length,1);
    assert.ok(d.calls.some(c=>c.op==='stroke'&&c.state.strokeStyle===campRim(owner)));
    const radius=27+3*tier;
    assert.deepEqual(d.calls.filter(c=>c.op==='scale').at(-1)?.args,[radius,radius*.5]);
    assert.equal(d.calls.filter(c=>c.op==='fillRect'&&c.state.fillStyle==='gradient').length,owner?2:1);
  }
});
test('capture waves expire exactly, have bounded radii and reject invalid input',()=>{
  for(const age of [-1,0,120,649,650,999,1000,NaN,Infinity])for(const reduced of [false,true]){
    const d=canvas();drawCaptureWave(d.ctx,{x:40,y:60},'P',age,reduced);d.balanced();
    const arcs=d.calls.filter(c=>c.op==='arc');assert.equal(arcs.length,!reduced&&age>=650&&age<1000?1:0);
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
test('incoming warnings and capture glows respect expiry, quiet mode and Canvas state',()=>{
  for(const eta of [-1,0,2500,2501,NaN]){const d=canvas();drawIncomingFront(d.ctx,{x:50,y:60},{x:10,y:10},eta,100,false);d.balanced();assert.equal(d.calls.length>0,eta>=0&&eta<=2500);}
  const traces=[0,500].map(clock=>{const d=canvas();drawIncomingFront(d.ctx,{x:50,y:60},{x:10,y:10},1000,clock,true);d.balanced();return d.calls;});assert.deepEqual(traces[0],traces[1]);
  for(const age of [-1,0,449,450,599,600,1000,1599,1600,NaN]){const d=canvas();drawCaptureGlow(d.ctx,{x:50,y:60},'P',age,false);d.balanced();assert.equal(d.calls.length>0,age>=0&&age<1000);}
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
    drawFieldHeader(d.ctx,375,16,false,ids.map((faction,i)=>({faction,camps:counts[i]!})),null);
    d.balanced();const spans=d.calls.filter(c=>c.op==='fillRect'&&c.args[1]===51&&c.args[3]===4);
    assert.equal(spans.length,counts.filter(Boolean).length);
    for(const span of spans){const id=ids.find(id=>factionColor(id)===span.state.fillStyle)!;assert.equal(span.args[2],347*counts[ids.indexOf(id)]!/counts.reduce((a,b)=>a+b,0));}
    const pips=d.calls.filter(c=>c.op==='fillRect'&&c.args[1]===62&&c.args[2]===6&&c.args[3]===7);
    const labels=d.calls.filter(c=>c.op==='fillText'&&c.args[2]===66);
    assert.equal(pips.length,4);assert.equal(labels.length,4);
    for(let i=0;i<4;i++)assert.equal(labels[i]!.args[1]-pips[i]!.args[0],9,'faction colour pip stays snugly adjacent to label');
  }
});

test('upgrade rim pulses only when eligible; capacity remains a static full circle',()=>{
  const draw=(clock:number,reduced=false,ready=true,tier=1,owner:'P'|'E2'='P')=>{const d=canvas();campPennant(d.ctx,80,120,140,owner,false,tier,true,clock,reduced,ready,140);d.balanced();return d.calls;};
  assert.deepEqual(draw(0,false,false),draw(300,false,false));assert.deepEqual(draw(0),draw(0));assert.notDeepEqual(draw(0),draw(300));assert.deepEqual(draw(0,true),draw(300,true));
  for(const ops of [draw(0,false,false),draw(0,false,true,3),draw(0,false,true,1,'E2')])assert.ok(!ops.some(c=>c.state.strokeStyle===PLAQUE.upgrade||c.state.fillStyle===PLAQUE.upgrade));
  for(const ops of [draw(0),draw(300,true)]){assert.ok(ops.some(c=>c.op==='stroke'&&c.state.strokeStyle===PLAQUE.upgrade));assert.ok(ops.some(c=>c.op==='arc'&&c.args[3]===-Math.PI/2&&c.args[4]===1.5*Math.PI));assert.ok(ops.filter(c=>c.op==='stroke').every(c=>!c.state.shadowBlur));assert.equal(ops.find(c=>c.op==='fillText'&&c.args[0]==='140')!.state.shadowOffsetY,1);assert.deepEqual(ops.filter(c=>c.op==='fillText').map(c=>c.args[0]),['★','140']);}
});

test('threat rings animate only on a fresh alert, reduce to a static ring and preserve Canvas state',async()=>{
  const {drawThreatRing}=await import('../src/render/battle-polish.ts');
  const draw=(clock:number,reduced:boolean,emphasized=true)=>{const d=canvas();drawThreatRing(d.ctx,{x:60,y:80},clock,reduced,emphasized);d.balanced();return d.calls;};
  assert.notDeepEqual(draw(0,false),draw(300,false));assert.deepEqual(draw(0,true),draw(300,true));assert.deepEqual(draw(0,false,false),draw(300,false,false));
});

test('ground pigments fade to transparent, cache per context and use a grey outline for neutral camps',()=>{
  const d=canvas(),stops:{offset:number;color:string}[][]=[];
  d.ctx.save();d.ctx.createRadialGradient=()=>{const colors:typeof stops[number]=[];stops.push(colors);return {addColorStop(offset:number,color:string){colors.push({offset,color});}} as CanvasGradient;};
  for(const owner of ['P','E1','E2','E3'] as const){
    for(const clock of [0,600])for(const tier of [1,2,3])drawCampGlow(d.ctx,{x:50+clock,y:70},tier,owner,clock,false,.8);
  }
  assert.equal(stops.length,5,'one gradient per pigment, independent of city position, tier and time');
  assert.equal(new Set(stops.map(s=>s[0]!.color)).size,5);
  for(const s of stops){assert.ok(parseInt(s[0]!.color.slice(-2),16)/255>=.25&&parseInt(s[0]!.color.slice(-2),16)/255<=.35);assert.equal(s.at(-1)!.offset,1);assert.equal(s.at(-1)!.color.slice(-2),'00');}
  d.calls.length=0;drawCampGlow(d.ctx,{x:50,y:70},1,null,0,false);assert.equal(stops.length,5);assert.equal(d.calls.filter(c=>c.op==='fillRect').length,1);assert.ok(d.calls.some(c=>c.op==='stroke'&&c.state.strokeStyle===campRim(null)));
  d.calls.length=0;for(const scale of [0,-1,NaN,Infinity])drawCampGlow(d.ctx,{x:50,y:70},1,'P',0,false,scale);assert.equal(d.calls.length,0);d.ctx.restore();d.balanced();
});

test('strategy warmth breathes only with game time and stays static with reduced motion',()=>{
  const d=canvas(),draw=(time:number,reduced:boolean)=>{d.calls.length=0;drawStrategyTarget(d.ctx,{x:50,y:70},time,reduced);d.balanced();return [...d.calls];};
  const start=draw(0,false);assert.deepEqual(start,draw(0,false));assert.notDeepEqual(start,draw(600,false));assert.deepEqual(draw(0,true),draw(600,true));
  d.calls.length=0;drawStrategyTarget(d.ctx,{x:NaN,y:0},0,false);drawStrategyTarget(d.ctx,{x:0,y:0},0,false,0);assert.equal(d.calls.length,0);
});

test('simultaneous losses and gains never merge with or displace the committed upgrade price',()=>{
  const gains=new TroopGains();
  const send=(id:number,type:BattleEvent['type'],amount:number)=>gains.consume({id,type,amount,targetId:'camp',atMs:id},'P',id);
  send(1,'upgrade',17);send(2,'garrison-loss',3);send(3,'garrison-change',9);
  assert.deepEqual(gains.frames('camp','P',3).map(r=>r.amount),[-17,9]);
  send(4,'upgrade',13);send(5,'garrison-loss',2);
  assert.deepEqual(gains.frames('camp','P',5).map(r=>r.amount),[-17,-13]);
  assert.deepEqual(gains.frames('camp','P',701).map(r=>r.amount),[-13]);
  assert.deepEqual(gains.frames('camp','P',704),[]);
  for(const amount of [0,-1,.5,NaN,Infinity])send(800,'upgrade',amount);
  assert.deepEqual(gains.frames('camp','P',800),[]);
});

test('single high contrast count beneath tier stars for every faction',()=>{
  for(const owner of ['P','E1','E2','E3',null] as const)for(const tier of [1,2,3])for(const value of [0,8,99,140]){
    const d=canvas();campPennant(d.ctx,80,120,value,owner,false,tier);d.balanced();
    const labels=d.calls.filter(c=>c.op==='fillText');
    assert.deepEqual(labels.map(c=>c.args[0]),['★'.repeat(tier),String(value)]);
    assert.match(String(labels[1]!.state.font),/^900 19px/);assert.equal(labels[1]!.state.fillStyle,'#FFF3D9');
    assert.ok(d.calls.some(c=>c.op==='strokeText'&&c.args[0]===String(value)&&c.state.strokeStyle===PLAQUE.ink));
    assert.ok(d.calls.some(c=>c.op==='arc'));assert.ok(d.calls.some(c=>c.op==='strokeText'&&c.args[0]===String(value)&&Number(c.state.lineWidth)>=3));
  }
});

test('capacity sweep uses the real garrison and clamps recruitment overflow for every owner',()=>{
  for(const owner of [null,'P','E1','E2','E3'] as const)for(const value of [0,20,50,60]){
    const d=canvas();campPennant(d.ctx,80,120,value,owner,false,1,false,0,false,false,50);d.balanced();
    const arc=d.calls.find(c=>c.op==='arc'&&c.args[3]===-Math.PI/2);
    assert.equal(!!arc,value>0);
    if(arc)assert.equal(arc.args[4],Math.PI*(Math.min(value/50,1)*2-.5));
  }
});
