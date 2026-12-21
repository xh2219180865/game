import {BASE_ACTIVE_IDS} from '../src/core/config.ts';
import { CITY_FEET_Y } from '../src/render/field-city.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { GameSession } from '../src/app/session.ts';
import { GameView } from '../src/render/game.ts';
import { applyBattleAction, advanceBattle, createBattle } from '../src/core/battle.ts';
import { armyPosition } from '../src/core/geometry.ts';
import { freshProfile } from '../src/core/progress.ts';
import { loadArt, type ArtImage } from '../src/render/assets.ts';

async function harness(width=375,height=812){
  await loadArt(()=>{
    let src='';const image:ArtImage={width:1536,height:1024,onload:null,onerror:null,get src(){return src;},set src(v){src=v;queueMicrotask(()=>image.onload?.(new Event('load')));}};return image;
  });
  let position={x:0,y:0},state:Record<string,unknown>={globalAlpha:1};
  const stack:{position:typeof position;state:typeof state}[]=[],paints:{src:string;x:number;y:number}[]=[];
  const ctx=new Proxy({}, {get(_t,key){
    if(key in state)return state[String(key)];
    if(key==='measureText')return (s:string)=>({width:s.length*7});
    if(key==='createLinearGradient'||key==='createRadialGradient')return ()=>({addColorStop(){}});
    return (...args:unknown[])=>{
      if(key==='save')stack.push({position:{...position},state:{...state}});
      if(key==='restore')({position,state}=stack.pop()!);
      if(key==='translate'){position.x+=Number(args[0]);position.y+=Number(args[1]);}
      if(key==='drawImage')paints.push({src:(args[0] as ArtImage).src,...position});
    };
  },set(_t,key,value){state[String(key)]=value;return true;}}) as CanvasRenderingContext2D;
  const now=Date.parse('2026-11-03T12:00:00+08:00'),session=new GameSession({storage:{async read(){return null;},async write(){},async remove(){}},now:()=>now,random:()=>.3,notify:()=>{},events:()=>{}});
  session.profile=freshProfile(now,'warfront-audit');
  session.profile.activeMatch={battle:createBattle('A01',{strategyLoadout:BASE_ACTIVE_IDS,id:'warfront'}),firstBattle:false};session.page='battle';
  const view=new GameView(ctx,session);view.viewport={width,height,top:16,bottom:12};
  return {session,view,paints,stack,ctx};
}

for(const [width,height]of [[320,568],[375,812],[430,932]])test(`battle depth ${width}: approaching soldiers use the same feet-depth order as cities; drawing is read-only`,async()=>{
  for(const [faction,sourceId,remaining,front]of [['E2','A01-E2',300,false],['P','A01-P1',1000,true]] as const){
  const h=await harness(width,height),b=h.session.match!.battle;
  const result=applyBattleAction(b,{kind:'dispatch',faction,sequence:1,sourceId,targetId:'A01-N2'});assert.ok(result.ok);
  b.gameMs=b.armies[0]!.arrivalAtMs-remaining;
  const before=JSON.stringify(h.session.profile);h.view.draw(100);
  const point=(h.view as unknown as {point(p:{x:number;y:number}):{x:number;y:number}}).point(b.camps.find(c=>c.id==='A01-N2')!);
  const k=Math.min((width!-16)/360,(height!-16-12-140)/540),roofY=point.y+CITY_FEET_Y-30*Math.max(20,30*k)*1.12/28;
  const roof=h.paints.findIndex(p=>p.src.endsWith('/cities.png')&&Math.abs(p.x-point.x)<.01&&Math.abs(p.y-roofY)<.01);
  const head=(h.view as unknown as {point(p:{x:number;y:number}):{x:number;y:number}}).point(armyPosition(b.armies[0]!,b.gameMs));
  const leader=h.paints.findIndex(p=>Math.abs(p.x-head.x)<.01&&Math.abs(p.y-head.y)<.01);
  assert.ok(roof>=0&&leader>=0,'both authoritative camp and marching head are visible');
  assert.equal(point.y+CITY_FEET_Y<head.y+4,front,'fixtures cover both sides of the city');
  assert.equal(roof<leader,front,'soldiers behind a city are occluded; soldiers in front cover its artwork');
  assert.equal(JSON.stringify(h.session.profile),before);assert.equal(h.stack.length,0);
  }
});

test('strategy feedback remains readable at 400 game ms, freezes with pause, expires, and does not replay events',async()=>{
  const {session:s,view:v}=await harness(),b=s.match!.battle,target=b.camps.find(c=>c.owner==='P')!;
  const event={id:1,atMs:0,type:'card' as const,reason:'mobilize',targetId:target.id,faction:'P' as const,amount:0};
  target.mobilizeUntil=6000;v.draw(0);v.events([event]);b.gameMs=400;
  const subject=v as unknown as {activeAccents():Set<number>;effects:unknown[]};
  assert.ok(subject.activeAccents().has(1),'a successful order must remain visible beyond a 220 ms flash');
  const before=JSON.stringify(s.profile);v.draw(100);v.draw(5000);assert.equal(JSON.stringify(s.profile),before);
  assert.ok(subject.activeAccents().has(1),'wall-clock redraws cannot advance effect age');
  v.events([event]);assert.equal(subject.effects.length,1,'duplicate delivery does not restart an order');
  b.gameMs=1100;assert.ok(!subject.activeAccents().has(1));
});

test('forty ordinary armies and a real fire order respect the shared particle budget without hiding armies or changing the save',async()=>{
  const {session:s,view:v,ctx}=await harness(),b=s.match!.battle;
  const source=b.camps.find(c=>c.owner==='P')!,target=b.camps.find(c=>c.owner==='E1')!;
  for(let sequence=1;sequence<=40;sequence++){
    source.garrison=20;assert.ok(applyBattleAction(b,{kind:'dispatch',faction:'P',sequence,sourceId:source.id,targetId:'A01-N2'}).ok);
  }
  v.draw(0);const fire=applyBattleAction(b,{kind:'card',faction:'P',sequence:41,cardId:'feint',targetId:target.id});assert.ok(fire.ok);v.events(fire.events);
  v.events(advanceBattle(b,300));
  let dust=0,smoke=0,embers=0;
  ctx.ellipse=()=>{if(ctx.fillStyle==='#F5D9A3')dust++;if(ctx.fillStyle==='#302722')smoke++;};
  ctx.arc=()=>{if(ctx.fillStyle==='#FFA237')embers++;};
  const before=JSON.stringify(s.profile);
  for(const time of [300,9999]){
    dust=smoke=embers=0;v.draw(time);
    const burst=(v as unknown as {comboCinematic:{castSlots(t:number):number}}).comboCinematic.castSlots(b.gameMs);
    assert.deepEqual({dust,burst,smoke,embers},{dust:21,burst:6,smoke:1,embers:1},'seven trails, flame burst and fire tick stay inside the original budget while paused');
  }
  assert.equal(b.armies.length,40);assert.equal(JSON.stringify(s.profile),before);
});
