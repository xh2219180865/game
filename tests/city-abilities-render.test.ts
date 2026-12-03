import test from 'node:test';
import assert from 'node:assert/strict';
import { drawArrowRain, drawCityWeaponHit, drawCityFitting } from '../src/render/city-abilities.ts';
import { createBattle } from '../src/core/battle.ts';
import { battleAccentCost, selectBattleAccents } from '../src/render/battle-presentation.ts';
import type { BattleEvent } from '../src/core/types.ts';

function record(draw:(c:CanvasRenderingContext2D)=>void){
  const calls:unknown[]=[];let state:Record<string,unknown>={globalAlpha:.7};const stack:typeof state[]=[];
  const c=new Proxy({}, {get(_t,key){if(key in state)return state[String(key)];return (...args:unknown[])=>{for(const v of args)if(typeof v==='number')assert.ok(Number.isFinite(v));calls.push([key,args,{...state}]);if(key==='save')stack.push({...state});if(key==='restore')state=stack.pop()!;};},set(_t,key,value){state[String(key)]=value;return true;}}) as CanvasRenderingContext2D;
  draw(c);assert.equal(stack.length,0);assert.deepEqual(state,{globalAlpha:.7});return calls;
}
for(const kind of ['stone','fire','barrage'] as const)test(`city feedback ${kind}: deterministic, reduced motion static, lifetime bounded`,()=>{
  const render=(age:number,reduced=false)=>record(c=>kind==='barrage'?drawArrowRain(c,{x:40,y:50},{x:120,y:180},age,reduced):drawCityWeaponHit(c,{x:40,y:50},{x:120,y:180},kind,age,reduced));
  assert.deepEqual(render(180),render(180));assert.notDeepEqual(render(180),render(500));assert.deepEqual(render(180,true),render(700,true));assert.deepEqual(render(-1),[]);assert.deepEqual(render(1100),[]);assert.deepEqual(render(NaN),[]);
});
test('city fittings follow real ability, suppression and rampart expiry without changing state',()=>{
  const b=createBattle('A01',{id:'fittings',ruleRevision:'1.8',topology:{version:1,template:'radial',seed:101}});
  for(const camp of b.camps){camp.owner='P';const before=structuredClone(camp);const render=(clock:number,reduced=true)=>record(c=>drawCityFitting(c,{x:100,y:200},camp,1,clock,reduced));assert.deepEqual(render(100),render(900));assert.deepEqual(camp,before);}
  const c=b.camps[0]!;c.rampartUntil=6000;
  const render=(clock:number)=>record(ctx=>drawCityFitting(ctx,{x:100,y:200},c,1,clock,true));
  assert.deepEqual(render(100),render(5999));assert.notDeepEqual(render(5999),render(6000));
});

test('city feedback shares the existing particle budget even with simultaneous new weapons and orders',()=>{
  const events:BattleEvent[]=Array.from({length:40},(_,i)=>({id:i+1,atMs:0,type:i%2?'card':'tower-shot',targetId:`city-${i}`,reason:i%2?'barrage':undefined,ability:i%2?undefined:'fire'}));
  const selected=selectBattleAccents(events);assert.ok(selected.size>0&&selected.size<40);
  assert.ok(events.filter(e=>selected.has(e.id)).reduce((n,e)=>n+battleAccentCost(e),0)<=80);
});
