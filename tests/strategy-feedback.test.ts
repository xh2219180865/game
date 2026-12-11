import test from 'node:test';
import assert from 'node:assert/strict';
import { StrategyFeedback, STRATEGY_PARTICLE_LIMIT } from '../src/render/strategy-feedback.ts';
import { createBattle, factionOf, applyBattleAction, advanceBattle } from '../src/core/battle.ts';
import { rewardCapture } from '../src/core/tactics.ts';
function harness(){
 const b=createBattle('A01',{id:'fx',ruleRevision:'1.8',engagementVersion:1}),fx=new StrategyFeedback(),labels:string[]=[];
 const ctx=new Proxy({globalAlpha:1},{get(t,k){if(k in t)return t[k];if(k==='fillText')return s=>labels.push(s);return ()=>{};},set(t,k,v){t[k]=v;return true;}}) as unknown as CanvasRenderingContext2D;
 const pool=()=> (fx as unknown as {pool:{active:boolean;kind:string;slot:number;at:number}[]}).pool;
 const draw=(reduced=false)=>fx.draw(ctx,b,8,100,1,390,730,reduced,100);
 return {b,fx,ctx,labels,pool,draw};
}
test('capture routes only cooling cards including cards reduced to zero; rendering is read only',()=>{
 const {b,fx,ctx,labels,pool,draw}=harness(),orders=factionOf(b,'P')!.orders!;b.gameMs=1000;orders.readyAt.supply=3000;orders.readyAt.march=9000;fx.observe(b);
 const refund=rewardCapture(b,factionOf(b,'P')!);fx.consume(b,{id:1,type:'capture',atMs:1000,targetId:b.camps[0]!.id,faction:'P',cooldownRefundMs:refund},false);
 assert.deepEqual(pool().filter(p=>p.active).map(p=>p.slot),[1,2]);b.gameMs=1600;const before=JSON.stringify(b);draw();assert.deepEqual(labels,['-4s','-4s']);assert.equal(JSON.stringify(b),before);
 b.gameMs=2500;draw();assert.equal(pool().filter(p=>p.active).length,0);
});
test('reduced motion retains immediate refund receipt, rejects invalid and irrelevant events, reset clears',()=>{
 const {b,fx,ctx,labels,pool,draw}=harness();factionOf(b,'P')!.orders!.readyAt.supply=9000;fx.observe(b);
 const event={id:1,type:'capture' as const,atMs:0,targetId:b.camps[0]!.id,faction:'P' as const,cooldownRefundMs:4000};
 fx.consume(b,{...event,atMs:NaN},false);fx.consume(b,{...event,faction:'E1'},false);assert.equal(pool().filter(p=>p.active).length,0);
 fx.consume(b,event,true);draw(true);assert.deepEqual(labels,['-4s']);assert.equal(pool().filter(p=>p.active&&p.kind!=='refund').length,0);fx.reset();assert.equal(pool().filter(p=>p.active).length,0);
});
test('pool stays bounded under bursts and reserves slots for refunds',()=>{
 const {b,fx,pool}=harness(),city=b.camps[0]!;for(let i=0;i<500;i++)fx.consume(b,{id:i,type:'card',reason:'supply',faction:'P',atMs:0,targetId:city.id,amount:10},false);
 factionOf(b,'P')!.orders!.readyAt.march=9000;fx.observe(b);fx.consume(b,{id:501,type:'capture',faction:'P',atMs:0,targetId:city.id,cooldownRefundMs:4000},false);
 assert.equal(pool().length,STRATEGY_PARTICLE_LIMIT);assert.equal(pool().filter(p=>p.active&&p.kind==='refund').length,1); // only the authoritative march cooldown
});
test('real production drives one drum ring per second, including last tick; suppression is silent',()=>{
 const {b,fx,pool,draw}=harness(),city=b.camps.find(c=>c.owner==='P')!;city.garrison=1;
 const result=applyBattleAction(b,{kind:'card',cardId:'mobilize',faction:'P',sequence:1,targetId:city.id});assert.equal(result.ok,true);for(const e of result.events)fx.consume(b,e,false);
 for(let t=1000;t<=6000;t+=1000){draw();for(const e of advanceBattle(b,t))fx.consume(b,e,false);assert.ok(pool().some(p=>p.active&&p.kind==='ring'&&p.at===t),`tick ${t}`);}
 city.feintUntil=9000;city.mobilizeUntil=9000;fx.consume(b,{id:999,type:'production',atMs:7000,targetId:city.id,amount:4},false);assert.ok(!pool().some(p=>p.active&&p.at===7000));
});
test('shield responds to arrival and projectile losses, smoke stops when suppression expires',()=>{
 const {b,fx,pool,draw}=harness(),city=b.camps[0]!;city.rampartUntil=6000;
 for(const type of ['arrival','garrison-loss'] as const)fx.consume(b,{id:1,type,reason:'enemy',atMs:0,targetId:city.id},false);
 assert.equal(pool().filter(p=>p.active&&p.kind==='hit').length,2);city.feintUntil=6000;draw();assert.ok(pool().some(p=>p.active&&p.kind==='smoke'));b.gameMs=6000;draw();assert.ok(!pool().some(p=>p.active&&p.kind==='smoke'));
});
