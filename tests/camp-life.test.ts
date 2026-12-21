import test from 'node:test';
import assert from 'node:assert/strict';
import { createBattle } from '../src/core/battle.ts';
import { fraction } from '../src/core/fraction.ts';
import { drawCampActivity } from '../src/render/camp-life.ts';

function drawing(){
  const initial={globalAlpha:.7,fillStyle:'#000',strokeStyle:'#111',lineWidth:1};let state:Record<string,unknown>={...initial};
  const stack:typeof state[]=[],calls:{op:string;args:unknown[];fill:unknown}[]=[];
  const ctx=new Proxy({},{get(_t,key){if(key in state)return state[String(key)];return (...args:unknown[])=>{
    for(const v of args)if(typeof v==='number')assert.ok(Number.isFinite(v));
    calls.push({op:String(key),args,fill:state.fillStyle});
    if(key==='save')stack.push({...state});if(key==='restore')state=stack.pop()!;
  };},set(_t,key,value){state[String(key)]=value;return true;}}) as CanvasRenderingContext2D;
  return {ctx,calls,check(){assert.equal(stack.length,0);assert.deepEqual(state,initial);}};
}

test('granary fire follows the actual deadline, freezes, reduces motion and never changes the camp',()=>{
  const camp=createBattle('A01',{id:'fire'}).camps[0]!;camp.feintUntil=4000;const original=structuredClone(camp);
  const render=(clock:number,reduced=false,crowded=false)=>{const d=drawing();drawCampActivity(d.ctx,{x:100,y:200},camp,clock,1,reduced,crowded);d.check();return d.calls;};
  assert.deepEqual(render(400),render(400));assert.notDeepEqual(render(400),render(900));
  assert.deepEqual(render(400,true),render(900,true));
  for(const clock of [0,600,3999])assert.deepEqual(render(clock).filter(c=>c.op==='fillText').map(c=>c.args[0]),['火烧连营']);
  assert.ok(!render(0).some(c=>['bezierCurveTo','fill','stroke'].includes(c.op)));
  assert.deepEqual(render(4000),[]);assert.deepEqual(render(NaN),[]);
  for(const calls of [render(400,true),render(400,false,true)])assert.equal(calls.filter(c=>c.fill==='#3A3430').length,0);
  assert.deepEqual(camp,original);
});

test('drum crew only gathers during usable recruitment, and fire suppresses the gathering',()=>{
  const camp=createBattle('A01',{id:'muster'}).camps[0]!;camp.mobilizeUntil=6000;camp.bonusBudget=fraction(8);
  const render=(clock:number)=>{const d=drawing();drawCampActivity(d.ctx,{x:0,y:0},camp,clock,1,false,false);d.check();return d.calls;};
  assert.equal(render(100).filter(c=>c.op==='scale'&&c.args[0]===1.02*.72).length,3,'three recruits gather at the current soldier scale');
  camp.bonusBudget=fraction(0);assert.deepEqual(render(100),[]);
  camp.bonusBudget=fraction(8);assert.deepEqual(render(6000),[]);
  camp.feintUntil=2000;assert.ok(!render(100).some(c=>c.op==='scale'&&c.args[0]===1.02*.72));
});

test('inactive camps never paint forecourt overlays and invalid scales skip activity',()=>{
  const camp=createBattle('A01',{id:'ground'}).camps[0]!;
  for(const type of ['barracks','archery','relay','fort'] as const){
    camp.type=type;const d=drawing(),before=structuredClone(camp);
    drawCampActivity(d.ctx,{x:50,y:70},camp,100,1,false,false);
    d.check();assert.deepEqual(d.calls,[]);assert.deepEqual(camp,before);
  }
  camp.feintUntil=1000;
  for(const scale of [0,-1,NaN,Infinity]){
    const d=drawing();drawCampActivity(d.ctx,{x:0,y:0},camp,100,scale,false,false);d.check();assert.deepEqual(d.calls,[]);
  }
});
