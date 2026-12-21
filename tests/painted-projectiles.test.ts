import {BASE_ACTIVE_IDS} from '../src/core/config.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { GameSession } from '../src/app/session.ts';
import { GameView } from '../src/render/game.ts';
import { createBattle, advanceBattle, applyBattleAction } from '../src/core/battle.ts';
import { freshProfile } from '../src/core/progress.ts';
import { loadArt, type ArtImage } from '../src/render/assets.ts';
import { roadPoint } from '../src/render/road-curve.ts';
import { CITY_FLIGHT_MS, CITY_HIT_MS } from '../src/render/vfx-budget.ts';
import type { Point } from '../src/core/types.ts';

const NOW=Date.parse('2026-09-12T12:00:00+08:00');
function drawing(){
  const shafts:Point[][]=[],heads:Point[][]=[],shadows:Point[][]=[];let path:Point[]=[];const state:Record<string,unknown>={lineWidth:1,globalAlpha:1},stack:Record<string,unknown>[]=[];
  const ctx=new Proxy(state,{get:(object,key)=>{
    if(key in object)return object[String(key)];
    if(key==='beginPath')return ()=>{path=[];};
    if(key==='moveTo'||key==='lineTo')return (x:number,y:number)=>{assert.ok(Number.isFinite(x)&&Number.isFinite(y));path.push({x,y});};
    if(key==='stroke')return ()=>{if(path.length!==2)return;
      if(state.strokeStyle==='#D5AF71')shafts.push(structuredClone(path));
      if(state.strokeStyle==='#35281842')shadows.push(structuredClone(path));};
    if(key==='fill')return ()=>{if(state.lineWidth===1.7&&path.length===3)heads.push(structuredClone(path));};
    if(key==='save')return ()=>stack.push({...state});
    if(key==='restore')return ()=>{assert.ok(stack.length);const saved=stack.pop()!;for(const key of Object.keys(state))delete state[key];Object.assign(state,saved);};
    if(key==='measureText')return (text:string)=>({width:[...text].length*8});
    if(key==='createLinearGradient'||key==='createRadialGradient')return ()=>({addColorStop(){}});
    return ()=>{};
  }}) as unknown as CanvasRenderingContext2D;
  return {ctx,shafts,heads,shadows,clear(){shafts.length=0;heads.length=0;shadows.length=0;},depth:()=>stack.length};
}
function close(actual:number,expected:number){assert.ok(Math.abs(actual-expected)<1e-8,`${actual} != ${expected}`);}

for(const kind of ['tower-shot','volley'] as const)for(const [width,height]of [[320,568],[375,812],[430,932]])for(const reduced of [false,true])test(`painted projectile ${kind} ${width}×${height}: game-clock flight, count, expiry and reduced=${reduced}`,async()=>{
  await loadArt(()=>{const image:ArtImage={width:1774,height:1086,onload:null,onerror:null,get src(){return '';},set src(_value:string){image.onload?.call(image as HTMLImageElement,new Event('load'));}};return image;});
  let writes=0;const s=new GameSession({storage:{async read(){return null;},async write(){writes++;},async remove(){writes++;}},now:()=>NOW,random:()=>.3,notify:()=>{},events:()=>{}});
  const profile=freshProfile(NOW,'projectile-test'),battle=createBattle('A01',{strategyLoadout:BASE_ACTIVE_IDS,id:`flight-${kind}`});
  profile.settings.reducedMotion=reduced;
  profile.activeMatch={battle,firstBattle:false};s.profile=profile;s.page='battle';
  const source=battle.camps.find(c=>c.id==='A01-N2')!,tower=battle.camps.find(c=>c.id==='A01-N5')!;source.owner='P';source.garrison=20;tower.owner='E1';tower.nextShotAtMs=2000;
  if(kind==='volley'){
    tower.feintUntil=10000;
    assert.ok(applyBattleAction(battle,{kind:'dispatch',faction:'P',sequence:1,sourceId:source.id,targetId:tower.id}).ok);
  }
  const d=drawing(),view=new GameView(d.ctx,s);view.viewport={width:width!,height:height!,top:16,bottom:12};view.draw(0);
  const firedAt=kind==='volley'?battle.armies[0]!.volleyCheckAtMs!:2000,events=advanceBattle(battle,firedAt),shot=events.find(event=>event.type===kind)!;
  assert.ok(shot&&shot.position&&shot.amount!>0,'the projectile comes from a real damaging rules event');
  view.events([shot]);
  const renderer=view as unknown as {board:{x:number;y:number;k:number};activeAccents():Set<number>;drawCombatAccents(accents:Set<number>):unknown};
  const {k}=renderer.board;
  const point=(p:Point)=>({x:renderer.board.x+p.x*k,y:renderer.board.y+p.y*k});
  const progress=(shot.position!.x-source.x)/(tower.x-source.x);
  const origin=roadPoint(point(source),point(tower),progress);
  const target=point(kind==='volley'?tower:source);
  const flight=CITY_FLIGHT_MS[kind==='volley'?'volley':'tower'];
  const expiry=kind==='volley'?300:flight+(CITY_HIT_MS.tower-flight)*.4;
  let first:Point[]|undefined,landing:Point[]|undefined;
  for(const age of [0,80,240,299,300,459,460,700]){
    advanceBattle(battle,firedAt+age);const before=JSON.stringify(profile);d.clear();
    renderer.drawCombatAccents(renderer.activeAccents());
    assert.equal(JSON.stringify(profile),before,'painting cannot change damage, ownership, armies, inventory or timers');assert.equal(writes,0);
    const expectedCount=age>=expiry?0:kind==='volley'?5:reduced?0:1;
    assert.equal(d.shafts.length,expectedCount);assert.equal(d.heads.length,0);
    assert.equal(d.shadows.length,expectedCount,'each painted arrow has a separate ground projection');
    const tips=d.shafts.map(path=>path[1]!);
    if(!age)first=tips;
    if(age===flight)landing=tips;
    if(reduced&&age<expiry)assert.deepEqual(tips,first,'static direction markers');
    if(!reduced&&age>flight&&age<expiry)assert.deepEqual(tips,landing,'landed arrows fade without drifting');
    const f=reduced?.8:Math.min(1,age/flight);
    for(let i=0;i<expectedCount;i++){
      const shaft=d.shafts[i]!,tip=tips[i]!,shadow=d.shadows[i]![1]!;
      const length=Math.hypot(tip.x-shaft[0]!.x,tip.y-shaft[0]!.y);
      assert.ok(length>0&&length<=Math.max(24,21*k)+1e-8,'short arrow never becomes a full-route beam');
      const volley=kind==='volley',lane=volley?i-2:0,start=volley?origin:first![0]!;
      const ground=start.y+(target.y-start.y)*f,lift=volley?27+3*lane:23*k;
      close(tip.x,start.x+(target.x+lane*5-start.x)*f);
      close(tip.y,ground-4*lift*f*(1-f));
      close(shadow.x,tip.x);close(shadow.y,ground+2+(volley?0:16*k*(1-f)));
      assert.ok(tip.y<shadow.y,'the arrow flies above its own shadow');
    }
    assert.equal(d.depth(),0);
  }
  assert.deepEqual(d.shafts,[],'no residual arrow or shadow after impact');
});
