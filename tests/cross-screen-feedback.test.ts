import {BASE_ACTIVE_IDS} from '../src/core/config.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { CrossScreenFeedback,CROSS_SCREEN_LIMIT } from '../src/render/cross-screen-feedback.ts';
import { createBattle,applyBattleAction,advanceBattle } from '../src/core/battle.ts';
import { canvasRecorder } from './canvas-recorder.ts';
import type { BattleEvent } from '../src/core/types.ts';
import { GameView } from '../src/render/game.ts';
import { GameSession } from '../src/app/session.ts';
import { freshProfile } from '../src/core/progress.ts';
import { loadPaintedFixture } from './painted-fixture.ts';
import { ART_SOURCES } from '../src/render/assets.ts';
import { BARRAGE_FLIGHT_MS } from '../src/render/vfx-budget.ts';
const battle=()=>createBattle('A01',{strategyLoadout:BASE_ACTIVE_IDS,id:'cross',ruleRevision:'1.8'});
function pool(f:CrossScreenFeedback){return (f as unknown as {shots:{kind:string;at:number;life:number;x:number;y:number;tx:number;ty:number}[]}).shots;}
test('real barrage uses committed nearest support and damage without waiting for the 15-arrow volley',()=>{
 const b=battle(),fx=new CrossScreenFeedback(),target=b.camps.find(c=>c.id==='A01-N4')!;target.owner='E1';target.garrison=20;
 const r=applyBattleAction(b,{kind:'card',faction:'P',sequence:1,cardId:'barrage',targetId:target.id});assert.ok(r.ok);assert.equal(target.garrison,14);
 for(const e of r.events)fx.consume(b,e,false);const event=r.events.find(e=>e.type==='card')!,source=b.camps.find(c=>c.id===event.sourceId)!;
 const arrows=pool(fx).filter(p=>p.life&&p.kind==='arrow');assert.equal(arrows.length,15);assert.ok(arrows.every(p=>p.x===source.x&&p.y===source.y-18&&Math.hypot(p.tx-target.x,p.ty-target.y)<=38.0001));
 const before=JSON.stringify(b),d=canvasRecorder();for(const t of [0,100,280,350,449,450]){b.gameMs=t;fx.drawProjectiles(d.ctx,b,0,0,1,390,0,760,false);}b.gameMs=0;assert.equal(JSON.stringify(b),before);assert.equal(pool(fx).filter(p=>p.life).length,0);assert.equal(d.depth(),0);
});

test('painted arrow ranks clear the ground, pin their real target and fade in place',async()=>{
 await loadPaintedFixture();
 const b=battle(),fx=new CrossScreenFeedback(),source=b.camps[0]!,target=b.camps[1]!;
 Object.assign(source,{x:50,y:400});Object.assign(target,{x:195,y:400});
 fx.consume(b,{id:1,type:'card',reason:'barrage',atMs:0,sourceId:source.id,targetId:target.id},false);
 const frame=(time:number)=>{
   const d=canvasRecorder(),ends:{x:number;y:number}[]=[];
   d.ctx.lineTo=(x,y)=>{ends.push({x,y});};
   b.gameMs=time;fx.drawProjectiles(d.ctx,b,0,0,1,390,0,760,false);
   assert.equal(d.depth(),0);
   assert.deepEqual(d.images,Array(ends.length/2).fill(ART_SOURCES.cards),'one isolated arrow per projectile');
   return ends;
 };
 const flight=frame(BARRAGE_FLIGHT_MS/2);
 assert.equal(flight.length,30);
 const tips=flight.filter((_,i)=>i%2).map(p=>p.y);
 assert.ok(Math.max(...tips)-Math.min(...tips)>30,'even a horizontal volley opens into distinct ranks');
 for(let i=0;i<flight.length;i+=2){
   assert.equal(flight[i]!.x,flight[i+1]!.x);
   assert.ok(flight[i]!.y-flight[i+1]!.y>20,'the first stroke follows the ground, the second is above it');
 }
 assert.deepEqual(frame(BARRAGE_FLIGHT_MS/2),flight);
 const impact=frame(BARRAGE_FLIGHT_MS);
 assert.ok(impact.some(p=>p.x===target.x&&p.y===target.y-8));
 const landed=frame(375);
 assert.equal(landed.length,30);
 for(let i=0;i<landed.length;i+=2)assert.equal(landed[i]!.y-landed[i+1]!.y,2);
 assert.deepEqual(frame(430),landed);assert.deepEqual(frame(450),[]);
});

test('arrows and actual damage meet at the recorded position even if the last soldier fell',()=>{
 const b=battle(),target=b.camps.find(c=>c.id==='A01-N4')!,home=b.camps.find(c=>c.owner==='P')!;
 target.owner='E1';target.garrison=4;
 const move=applyBattleAction(b,{kind:'dispatch',sourceId:target.id,targetId:home.id,faction:'E1',sequence:1});
 assert.ok(move.ok);
 const d=canvasRecorder(),s=new GameSession({storage:{async read(){return null;},async write(){},async remove(){}},now:()=>0,random:()=>.3,notify:()=>{},events:()=>{}});
 const profile=freshProfile(0,'barrage');s.profile=profile;s.page='battle';profile.settings.reducedMotion=false;
 profile.activeMatch={battle:b,firstBattle:false};
 const view=new GameView(d.ctx,s);view.viewport={width:390,height:844,top:47,bottom:34};view.draw(0);
 const shot=applyBattleAction(b,{kind:'card',cardId:'barrage',targetId:target.id,faction:'P',sequence:1});
 assert.ok(shot.ok);assert.equal(b.armies.length,0);
 const loss=shot.events.find(e=>e.type==='army-loss')!;assert.equal(loss.amount,2);assert.ok(loss.position);
 const before=JSON.stringify(b);view.events(shot.events);
 const fx=(view as unknown as {crossScreen:CrossScreenFeedback}).crossScreen;
 assert.ok(pool(fx).some(a=>a.life&&a.tx===loss.position!.x&&a.ty===loss.position!.y));
 d.texts.length=0;view.draw(9999);assert.ok(!d.texts.some(t=>t.text==='-2'));
 assert.equal(JSON.stringify(b),before);
 b.gameMs=355;d.texts.length=0;view.draw(10000);
 assert.equal(d.texts.filter(t=>t.text==='-2').length,2,'one receipt each for city and army');
 assert.equal(d.depth(),0);
});
test('bounded slots reuse identities; duplicate, stale, future and invalid events cannot create bursts',()=>{
 const b=battle(),fx=new CrossScreenFeedback(),slots=pool(fx).slice();const e:BattleEvent={id:1,type:'card',reason:'barrage',sourceId:b.camps[0]!.id,targetId:b.camps[1]!.id,atMs:0};
 fx.consume(b,e,false);fx.consume(b,e,false);assert.equal(pool(fx).filter(p=>p.life).length,15);
 for(const atMs of [NaN,-1,10])fx.consume(b,{...e,id:2,atMs},false);assert.equal(pool(fx).filter(p=>p.life).length,15);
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
 const s=new GameSession({storage:{async read(){return null;},async write(){},async remove(){}},now:()=>0,random:()=>.3,notify:()=>{},events:()=>{}});
 const profile=freshProfile(0,'march');s.profile=profile;s.page='battle';
 profile.activeMatch={battle:b,firstBattle:false};
 const view=new GameView(d.ctx,s);view.viewport={width:390,height:844,top:47,bottom:34};view.events(r.events);
 let marks=0;const stroke=d.ctx.stroke;d.ctx.stroke=()=>{if(d.ctx.strokeStyle==='#F1DBAE')marks++;stroke.call(d.ctx);};
 b.gameMs=100;profile.settings.reducedMotion=false;view.draw(100);assert.equal(marks,3);
 marks=0;profile.settings.reducedMotion=true;view.draw(100);assert.equal(marks,0);
 advanceBattle(b,b.armies[0]!.arrivalAtMs);profile.settings.reducedMotion=false;view.draw(200);assert.equal(marks,0);
});
test('edges use only 24px bands and cache radial gradients; decisive phase',()=>{
 {const b=battle();b.gameMs=120000;
 const fx=new CrossScreenFeedback(),d=canvasRecorder(),rects:number[][]=[],alphas:number[]=[];let gradients=0;d.ctx.rect=(...v)=>{rects.push(v);};d.ctx.createRadialGradient=()=>{gradients++;return {addColorStop(){}} as CanvasGradient;};d.ctx.fillRect=()=>{alphas.push(d.ctx.globalAlpha);};
 const before=JSON.stringify(b);fx.drawEdges(d.ctx,b,390,844,false);fx.drawEdges(d.ctx,b,390,844,false);assert.equal(gradients,1);assert.ok(rects.every(([x,y,w,h])=>w!<=24||h!<=24));assert.ok(alphas.every(a=>a<=.32));assert.equal(JSON.stringify(b),before);assert.equal(d.depth(),0);
 }
});
