import test from 'node:test';
import assert from 'node:assert/strict';
import { drawMarchGuide, marchGuideGeometry } from '../src/render/tactical-art.ts';
import { drawTacticImpact, drawTacticWindow, tacticImpactDuration } from '../src/render/tactic-impact.ts';
import { createBattle } from '../src/core/battle.ts';
import type { BattleEvent } from '../src/core/types.ts';

function drawing(){
  let state:Record<string,unknown>={globalAlpha:.6,lineWidth:1};const stack:typeof state[]=[],calls:unknown[]=[];
  const ctx=new Proxy({},{get(_t,key){if(key in state)return state[String(key)];return (...args:unknown[])=>{
    for(const value of args)if(typeof value==='number')assert.ok(Number.isFinite(value));
    calls.push([key,args,{...state}]);if(key==='save')stack.push({...state});if(key==='restore'){assert.ok(stack.length);state=stack.pop()!;}
    if(key==='createRadialGradient')return {addColorStop(){}};
  };},set(_t,key,value){state[String(key)]=value;return true;}}) as CanvasRenderingContext2D;
  return {ctx,calls,balanced(){assert.equal(stack.length,0);assert.deepEqual(state,{globalAlpha:.6,lineWidth:1});}};
}
test('remaining march guides follow all headings, stop outside the camp, and separate opposing lanes',()=>{
  for(const angle of [0,Math.PI/4,Math.PI/2,Math.PI,Math.PI*1.5])for(const full of [false,true]){
    const from={x:80,y:100},to={x:80+160*Math.cos(angle),y:100+160*Math.sin(angle)},g=marchGuideGeometry(from,to,full)!;
    const projection=(p:{x:number;y:number})=>(p.x-from.x)*Math.cos(angle)+(p.y-from.y)*Math.sin(angle);
    assert.ok(projection(g.from)>=16.99);assert.ok(projection(g.to)<=129.01);if(!full)assert.ok(g.length<=48);
    const opposite=marchGuideGeometry(to,from,true)!,lane=(p:{x:number;y:number})=>(p.y-from.y)*Math.cos(angle)-(p.x-from.x)*Math.sin(angle);
    assert.ok(lane(g.from)>0&&lane(opposite.from)<0);
  }
  for(const target of [{x:0,y:0},{x:48,y:0},{x:NaN,y:0}])assert.equal(marchGuideGeometry({x:0,y:0},target,true),null);
});
test('route drawing freezes with game time and reduced motion retains a static direction',()=>{
  const draw=(clock:number,reduced:boolean)=>{const d=drawing();drawMarchGuide(d.ctx,{x:20,y:30},{x:210,y:190},'P',clock,reduced,true,true);d.balanced();return d.calls;};
  assert.deepEqual(draw(400,false),draw(400,false));assert.notDeepEqual(draw(400,false),draw(900,false));assert.deepEqual(draw(400,true),draw(900,true));
  const bad=drawing();drawMarchGuide(bad.ctx,{x:0,y:0},{x:0,y:0},'P',0,false,false,true);assert.deepEqual(bad.calls,[]);
});
for(const reason of ['mobilize','supply','feint'])test(`${reason}: committed feedback expires, is read-only and respects reduced motion`,()=>{
  const camp=createBattle('A01',{id:'art'}).camps[0]!,event:BattleEvent={id:1,type:'card',reason,amount:reason==='supply'?2:0,faction:'P',targetId:camp.id,atMs:0},before=JSON.stringify({camp,event});
  const draw=(age:number,reduced:boolean)=>{const d=drawing();drawTacticImpact(d.ctx,{x:100,y:200},camp,event,age,reduced);d.balanced();return d.calls;};
  assert.deepEqual(draw(-1,false),[]);assert.deepEqual(draw(tacticImpactDuration(reason),false),[]);assert.ok(draw(400,false).length>0);
  assert.deepEqual(draw(100,true),draw(600,true));assert.equal(JSON.stringify({camp,event}),before);
  if(reason==='supply'){
    for(const amount of [0,-1,NaN,Infinity,1.5,100]){event.amount=amount;assert.deepEqual(draw(200,false),[]);}
    event.amount=2;
  }
  if(reason!=='feint'){
    camp.feintUntil=1000;
    assert.equal(draw(200,false).length>0,reason==='supply');
    camp.owner='E1';camp.feintUntil=0;assert.deepEqual(draw(200,false),[]);
  }
});


test('rampart keeps its own dome and deadline while suppression is active',()=>{
  const camp=createBattle('A01',{id:'window',ruleRevision:'1.8'}).camps[0]!;camp.rampartUntil=6000;camp.mobilizeUntil=12000;
  const d=drawing();drawTacticWindow(d.ctx,{x:100,y:200},camp,3000,true);d.balanced();
  const arcs=d.calls as [string,number[],Record<string,unknown>][];
  const active=arcs.find(([op,,state])=>op==='ellipse'&&state.strokeStyle==='#d4c798')!;assert.ok(active);assert.deepEqual(active[1].slice(2,4),[35,38]);
  assert.ok(!arcs.some(([,args])=>args.some(v=>typeof v==='number'&&!Number.isFinite(v))));
  camp.feintUntil=5000;const suppressed=drawing();drawTacticWindow(suppressed.ctx,{x:100,y:200},camp,3000,true);suppressed.balanced();
  assert.ok((suppressed.calls as [string,unknown[],Record<string,unknown>][]).some(([op,,state])=>op==='fillText'&&state.fillStyle==='#ead5ae'));
  assert.ok((suppressed.calls as [string,unknown[],Record<string,unknown>][]).some(([op,,state])=>op==='ellipse'&&state.strokeStyle==='#d4c798'));
  camp.mobilizeUntil=0;camp.feintUntil=0;const expired=drawing();drawTacticWindow(expired.ctx,{x:100,y:200},camp,6000,false);assert.equal(expired.calls.length,0);
});

test('rampart edge fades on the battle clock, remains static in reduced motion and breaks under fire',()=>{
  const camp=createBattle('A01',{id:'edge'}).camps[0]!;
  camp.rampartUntil=6000;
  const edge=(clock:number,reduced=false)=>{
    const d=drawing();drawTacticWindow(d.ctx,camp,camp,clock,reduced);d.balanced();
    return d.calls as [string,unknown[],{globalAlpha:number}][];
  };
  const alpha=(clock:number)=>edge(clock).find(([op])=>op==='ellipse')![2].globalAlpha;
  assert.ok(alpha(5400)>alpha(5800)&&alpha(5800)>alpha(5999));
  assert.deepEqual(edge(5400,true),edge(5999,true));
  assert.deepEqual(edge(6000,true),[]);
  camp.feintUntil=5000;
  assert.ok(edge(4999).some(([op,args])=>op==='setLineDash'&&Array.isArray(args[0])&&args[0].length));
  assert.ok(alpha(4999)<alpha(5000));
});

test('the rampart cast flare stops on suppression, loss of the city, reduced motion or expiry',()=>{
  const camp=createBattle('A01',{id:'cast'}).camps[0]!;
  const event:BattleEvent={type:'card',reason:'rampart',faction:'P',targetId:camp.id,id:1,atMs:100};
  const flare=(age:number,reduced=false)=>{
    const d=drawing();drawTacticImpact(d.ctx,camp,camp,event,age,reduced,.75);d.balanced();return d.calls;
  };
  camp.rampartUntil=7100;
  assert.ok(flare(120).length);assert.deepEqual(flare(120,true),[]);
  assert.deepEqual(flare(tacticImpactDuration('rampart')),[]);
  camp.feintUntil=5000;assert.deepEqual(flare(120),[]);
  camp.feintUntil=0;camp.owner='E1';assert.deepEqual(flare(120),[]);
});
