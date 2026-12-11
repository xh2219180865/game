import test from 'node:test';
import assert from 'node:assert/strict';
import { CrossScreenFeedback,CROSS_SCREEN_LIMIT } from '../src/render/cross-screen-feedback.ts';
import { createBattle,applyBattleAction,advanceBattle } from '../src/core/battle.ts';
import { canvasRecorder } from './canvas-recorder.ts';
import type { BattleEvent } from '../src/core/types.ts';
const battle=()=>createBattle('A01',{id:'cross',ruleRevision:'1.8',engagementVersion:1,pace:{version:1,durationMs:180000},firstDragCompleted:true});
function pool(f:CrossScreenFeedback){return (f as unknown as {shots:{kind:string;at:number;life:number;x:number;y:number;tx:number;ty:number}[]}).shots;}
test('real barrage uses committed nearest support and damage without waiting for the 30-arrow volley',()=>{
 const b=battle(),fx=new CrossScreenFeedback(),target=b.camps.find(c=>c.id==='A01-N4')!;target.owner='E1';target.garrison=20;
 const r=applyBattleAction(b,{kind:'card',faction:'P',sequence:1,cardId:'barrage',targetId:target.id});assert.ok(r.ok);assert.equal(target.garrison,14);
 for(const e of r.events)fx.consume(b,e,false);const event=r.events.find(e=>e.type==='card')!,source=b.camps.find(c=>c.id===event.sourceId)!;
 const arrows=pool(fx).filter(p=>p.life&&p.kind==='arrow');assert.equal(arrows.length,30);assert.ok(arrows.every(p=>p.x===source.x&&p.y===source.y-18&&Math.hypot(p.tx-target.x,p.ty-target.y)<=38.0001));
 const before=JSON.stringify(b),d=canvasRecorder();for(const t of [0,100,280,350,449,450]){b.gameMs=t;fx.drawProjectiles(d.ctx,b,0,0,1,390,0,760,false);}b.gameMs=0;assert.equal(JSON.stringify(b),before);assert.equal(pool(fx).filter(p=>p.life).length,0);assert.equal(d.depth(),0);
});
test('bounded slots reuse identities; duplicate, stale, future and invalid events cannot create bursts',()=>{
 const b=battle(),fx=new CrossScreenFeedback(),slots=pool(fx).slice();const e:BattleEvent={id:1,type:'card',reason:'barrage',sourceId:b.camps[0]!.id,targetId:b.camps[1]!.id,atMs:0};
 fx.consume(b,e,false);fx.consume(b,e,false);assert.equal(pool(fx).filter(p=>p.life).length,30);
 for(const atMs of [NaN,-1,10])fx.consume(b,{...e,id:2,atMs},false);assert.equal(pool(fx).filter(p=>p.life).length,30);
 for(let id=2;id<200;id++)fx.consume(b,{...e,id},false);assert.equal(pool(fx).length,CROSS_SCREEN_LIMIT);assert.ok(slots.every((p,i)=>p===pool(fx)[i]));fx.reset();assert.ok(pool(fx).every(p=>!p.life));
});
test('reduced barrage stays static and quiet mode suppresses shake, wind and ember loops',()=>{
 const b=battle(),fx=new CrossScreenFeedback(),d=canvasRecorder(),lines:number[][]=[];d.ctx.lineTo=(x,y)=>{lines.push([x,y]);};
 fx.consume(b,{id:1,type:'card',reason:'barrage',atMs:0,sourceId:b.camps[0]!.id,targetId:b.camps[1]!.id},true);assert.equal(pool(fx).filter(p=>p.life).length,4);
 fx.drawProjectiles(d.ctx,b,0,0,1,390,0,760,true);const initial=structuredClone(lines);lines.length=0;b.gameMs=200;fx.drawProjectiles(d.ctx,b,0,0,1,390,0,760,true);assert.deepEqual(lines,initial);
 fx.consume(b,{id:2,type:'card',reason:'feint',atMs:200,targetId:b.camps[1]!.id,faction:'P'},false);assert.equal(fx.shake(475,true),0);assert.ok(Math.abs(fx.shake(475,false))<=1.4);
 b.gameMs=135000;let dots=0;d.ctx.arc=()=>{dots++;};lines.length=0;fx.drawEdges(d.ctx,b,390,844,true);assert.equal(dots,0);assert.equal(lines.length,0);assert.equal(d.depth(),0);
});
test('heat starts at 250ms, lasts 250ms and real march leaves no trail after arrival',()=>{
 const b=battle(),fx=new CrossScreenFeedback(),d=canvasRecorder(),target=b.camps[1]!;
 fx.consume(b,{id:0,type:'card',reason:'feint',atMs:0,targetId:target.id,faction:'P'},false);assert.equal(fx.shake(249,false),0);assert.notEqual(fx.shake(280,false),0);assert.equal(fx.shake(500,false),0);
 const source=b.camps.find(c=>c.owner==='P')!;source.garrison=40;const r=applyBattleAction(b,{kind:'dispatch',faction:'P',sequence:1,sourceId:source.id,targetId:'A01-N2',march:true});assert.ok(r.ok);for(const e of r.events)fx.consume(b,e,false);
 let marks=0;d.ctx.ellipse=()=>{marks++;};b.gameMs=100;fx.drawTrails(d.ctx,b,0,0,1,false);assert.ok(marks>0);marks=0;fx.drawTrails(d.ctx,b,0,0,1,true);assert.equal(marks,0);
 advanceBattle(b,b.armies[0]!.arrivalAtMs);fx.drawTrails(d.ctx,b,0,0,1,false);assert.equal(marks,0);
});
test('edges use only 24px bands and cache radial gradients; both decisive durations are supported',()=>{
 for(const durationMs of [180000,240000] as const){const b=battle();b.pace!.durationMs=durationMs;b.deadlineMs=durationMs;b.gameMs=durationMs*.75;
 const fx=new CrossScreenFeedback(),d=canvasRecorder(),rects:number[][]=[],alphas:number[]=[];let gradients=0;d.ctx.rect=(...v)=>{rects.push(v);};d.ctx.createRadialGradient=()=>{gradients++;return {addColorStop(){}} as CanvasGradient;};d.ctx.fillRect=()=>{alphas.push(d.ctx.globalAlpha);};
 const before=JSON.stringify(b);fx.drawEdges(d.ctx,b,390,844,false);fx.drawEdges(d.ctx,b,390,844,false);assert.equal(gradients,1);assert.ok(rects.every(([x,y,w,h])=>w!<=24||h!<=24));assert.ok(alphas.every(a=>a<=.32));assert.equal(JSON.stringify(b),before);assert.equal(d.depth(),0);
 }
});
