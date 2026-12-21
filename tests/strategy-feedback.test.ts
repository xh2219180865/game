import {BASE_ACTIVE_IDS} from '../src/core/config.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { StrategyFeedback, STRATEGY_PARTICLE_LIMIT, STRATEGY_REFUND_LIMIT } from '../src/render/strategy-feedback.ts';
import { createBattle, factionOf, applyBattleAction, advanceBattle } from '../src/core/battle.ts';
import { rewardCapture } from '../src/core/tactics.ts';
function harness(){
 const b=createBattle('A01',{strategyLoadout:BASE_ACTIVE_IDS,id:'fx',ruleRevision:'1.8'}),fx=new StrategyFeedback(),labels:string[]=[];
 const ctx=new Proxy({globalAlpha:1},{get(t,k){if(k in t)return t[k];if(k==='fillText')return s=>labels.push(s);return ()=>{};},set(t,k,v){t[k]=v;return true;}}) as unknown as CanvasRenderingContext2D;
 const pool=()=> (fx as unknown as {pool:{active:boolean;kind:string;slot:number;at:number}[]}).pool;
 const refundPool=()=> (fx as unknown as {refundPool:{active:boolean;kind:string;slot:number;at:number}[]}).refundPool;
 const draw=(reduced=false)=>{
   fx.draw(ctx,b,8,100,1,390,730,reduced,100);
   const ids=factionOf(b,'P')!.orders!.equipped;
   ids.forEach((id,i)=>fx.drawSlot(ctx,id,b.gameMs,8+i*62,730,62,54,reduced));
 };
 return {b,fx,ctx,labels,pool,refundPool,draw};
}
test('capture routes only cooling cards including cards reduced to zero; rendering is read only',()=>{
 const {b,fx,labels,refundPool,draw}=harness(),orders=factionOf(b,'P')!.orders!;b.gameMs=1000;orders.readyAt.supply=3000;orders.readyAt.march=9000;fx.observe(b);
 const orderRefunds={};const refund=rewardCapture(b,factionOf(b,'P')!,false,orderRefunds);fx.consume(b,{id:1,type:'capture',atMs:1000,targetId:b.camps[0]!.id,faction:'P',cooldownRefundMs:refund,orderRefunds},false);
 assert.deepEqual(refundPool().filter(p=>p.active).map(p=>p.slot),[1,2]);b.gameMs=1600;const before=JSON.stringify(b);draw();assert.deepEqual(labels,['-4s','-2s']);assert.equal(JSON.stringify(b),before);
 b.gameMs=2500;draw();assert.equal(refundPool().filter(p=>p.active).length,0);
});
test('reduced motion retains immediate refund receipt, rejects invalid and irrelevant events, reset clears',()=>{
 const {b,fx,labels,pool,refundPool,draw}=harness();factionOf(b,'P')!.orders!.readyAt.supply=9000;fx.observe(b);
 const event={id:1,type:'capture' as const,atMs:0,targetId:b.camps[0]!.id,faction:'P' as const,cooldownRefundMs:4000,orderRefunds:{supply:4000}};
 fx.consume(b,{...event,atMs:NaN},false);fx.consume(b,{...event,faction:'E1'},false);assert.equal(pool().filter(p=>p.active).length,0);assert.equal(refundPool().filter(p=>p.active).length,0);
 fx.consume(b,event,true);draw(true);assert.deepEqual(labels,['-4s']);assert.equal(pool().filter(p=>p.active).length,0);assert.equal(refundPool().filter(p=>p.active).length,1);fx.reset();assert.equal(pool().filter(p=>p.active).length,0);assert.equal(refundPool().filter(p=>p.active).length,0);
});
test('pool stays bounded under bursts and reserves dedicated refundPool for refunds',()=>{
 const {b,fx,pool,refundPool}=harness(),city=b.camps[0]!;for(let i=0;i<500;i++)fx.consume(b,{id:i,type:'card',reason:'supply',faction:'P',atMs:0,targetId:city.id,amount:10},false);
 factionOf(b,'P')!.orders!.readyAt.march=9000;fx.observe(b);fx.consume(b,{id:501,type:'capture',faction:'P',atMs:0,targetId:city.id,cooldownRefundMs:4000,orderRefunds:{march:4000}},false);
 assert.equal(pool().length,STRATEGY_PARTICLE_LIMIT);assert.equal(refundPool().length,STRATEGY_REFUND_LIMIT);assert.equal(refundPool().filter(p=>p.active&&p.kind==='refund').length,1); // only the authoritative march cooldown
});
test('real production drives one drum ring per second, including last tick; suppression is silent',()=>{
 const {b,fx,pool,draw}=harness(),city=b.camps.find(c=>c.owner==='P')!;city.garrison=1;
 const result=applyBattleAction(b,{kind:'card',cardId:'mobilize',faction:'P',sequence:1,targetId:city.id});assert.equal(result.ok,true);for(const e of result.events)fx.consume(b,e,false);
 const rings=()=>pool().filter(p=>p.active&&p.kind==='ring').map(p=>p.at);
 assert.deepEqual(rings(),[],'casting has not produced any soldiers yet');
 for(let t=1000;t<=5000;t+=1000){
   draw();
   const batch=advanceBattle(b,t),first=batch.find(e=>e.type==='production'&&e.targetId===city.id)!;
   for(const e of batch)fx.consume(b,e,false);
   assert.deepEqual(rings().filter(at=>at>t-1000),[first.atMs],`exact production time in second ending at ${t}`);
 }
 b.gameMs=7000;
 city.feintUntil=9000;city.mobilizeUntil=9000;fx.consume(b,{id:999,type:'production',atMs:7000,targetId:city.id,amount:4},false);assert.ok(!pool().some(p=>p.active&&p.at===7000));
});
test('restored recruitment can pulse on the exact deadline but never on the next natural gain',()=>{
 const {b,fx,pool}=harness(),city=b.camps[0]!;
 b.gameMs=5999;city.mobilizeUntil=6000;fx.observe(b);
 const event={id:1,type:'production' as const,atMs:6000,targetId:city.id,amount:1};
 city.mobilizeUntil=0;b.gameMs=6001;
 fx.consume(b,event,false);fx.consume(b,{...event,id:2,atMs:6001},false);
 assert.deepEqual(pool().filter(p=>p.active).map(p=>p.at),[6000]);
 fx.reset();assert.equal(fx.boosted(b,event),false);
});
test('only confirmed arrival and projectile blocks spark, smoke stops when suppression expires',()=>{
 const {b,fx,pool,draw}=harness(),city=b.camps[0]!;city.rampartUntil=6000;
 const hit={id:1,type:'arrival' as const,reason:'enemy',atMs:0,targetId:city.id,rampartBlocked:1};
 const hits=()=>pool().filter(p=>p.active&&p.kind==='hit');
 for(const rampartBlocked of [undefined,0,-1,NaN,1.5])fx.consume(b,{...hit,rampartBlocked},false);
 for(const reason of ['barrage','feint'])fx.consume(b,{...hit,type:'garrison-loss',reason},false);
 fx.consume(b,{...hit,reason:'friendly'},false);fx.consume(b,hit,true);
 assert.equal(hits().length,0);
 fx.consume(b,hit,false);
 fx.consume(b,{...hit,id:2,type:'garrison-loss',reason:'tower-shot'},false,300);
 assert.deepEqual(hits().map(p=>p.at),[0,0,0,300,300,300]);
 city.feintUntil=6000;draw();assert.ok(pool().some(p=>p.active&&p.kind==='smoke'));
 b.gameMs=300;draw();assert.equal(hits().length,3);
 city.owner='E1';fx.consume(b,{id:3,type:'capture',faction:'E1',targetId:city.id,atMs:300},false);
 assert.equal(hits().length,0);
 b.gameMs=480;draw();assert.ok(pool().some(p=>p.active&&p.kind==='smoke'));
 b.gameMs=6000;draw();assert.ok(!pool().some(p=>p.active&&p.kind==='smoke'));
});

test('only actual equipped refunds produce receipts, and a lost city stops its flight',()=>{
 const {b,fx,labels,draw,pool}=harness();
 const city=b.camps[0]!,capture={id:1,type:'capture' as const,atMs:0,targetId:city.id,faction:'P' as const,cooldownRefundMs:4000};
 factionOf(b,'P')!.orders!.readyAt.supply=10000;fx.observe(b);
 for(const orderRefunds of [undefined,{recall:4000},{march:NaN},{march:-2},{march:5000},{march:0}]){
   fx.consume(b,{...capture,orderRefunds},false);
   assert.ok(pool().every(p=>!p.active));
 }
 const actual={...capture,orderRefunds:{supply:1750,march:4000}};
 fx.consume(b,actual,false);fx.consume(b,actual,false);
 b.gameMs=125;draw();assert.deepEqual(labels,[]);
 city.owner='E2';fx.consume(b,{id:2,type:'capture',targetId:city.id,atMs:125,faction:'E2'},false);
 draw();assert.deepEqual(labels,['-4s','-1.75s']);
 b.gameMs=850;labels.length=0;draw();assert.deepEqual(labels,[]);
});

test('only the credited card bounces after exactly 350 ms, never during reduced motion',()=>{
 const {b,fx,draw,labels}=harness();fx.observe(b);
 fx.consume(b,{id:1,type:'capture',atMs:0,targetId:b.camps[0]!.id,faction:'P',cooldownRefundMs:4000,orderRefunds:{march:4000}},false);
 b.gameMs=349;draw();assert.deepEqual(labels,[]);
 b.gameMs=350;draw();assert.deepEqual(labels,['-4s']);
 assert.equal(fx.digitScale('march',349,false),1);assert.ok(fx.digitScale('march',480,false)>1);
 assert.equal(fx.digitScale('supply',480,false),1);assert.equal(fx.digitScale('march',480,true),1);
 assert.equal(fx.digitScale('march',610,false),1);fx.reset();assert.equal(fx.digitScale('march',480,false),1);
});
