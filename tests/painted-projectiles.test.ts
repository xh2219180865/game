import {newBattleReview} from '../src/core/battle-review.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { GameSession } from '../src/app/session.ts';
import { GameView } from '../src/render/game.ts';
import { createBattle, advanceBattle, applyBattleAction } from '../src/core/battle.ts';
import { freshProfile, CARD_IDS } from '../src/core/progress.ts';
import { loadArt, type ArtImage } from '../src/render/assets.ts';
import type { Point } from '../src/core/types.ts';

const NOW=Date.parse('2026-09-12T12:00:00+08:00');
function drawing(){
  const shafts:Point[][]=[],heads:Point[][]=[];let path:Point[]=[];const state:Record<string,unknown>={lineWidth:1,globalAlpha:1},stack:Record<string,unknown>[]=[];
  const ctx=new Proxy(state,{get:(object,key)=>{
    if(key in object)return object[String(key)];
    if(key==='beginPath')return ()=>{path=[];};
    if(key==='moveTo'||key==='lineTo')return (x:number,y:number)=>{assert.ok(Number.isFinite(x)&&Number.isFinite(y));path.push({x,y});};
    if(key==='stroke')return ()=>{if((state.lineWidth===1.6||state.lineWidth===1.8)&&path.length===2)shafts.push(structuredClone(path));};
    if(key==='fill')return ()=>{if(state.lineWidth===1.7&&path.length===3)heads.push(structuredClone(path));};
    if(key==='save')return ()=>stack.push({...state});
    if(key==='restore')return ()=>{assert.ok(stack.length);const saved=stack.pop()!;for(const key of Object.keys(state))delete state[key];Object.assign(state,saved);};
    if(key==='measureText')return (text:string)=>({width:[...text].length*8});
    if(key==='createLinearGradient'||key==='createRadialGradient')return ()=>({addColorStop(){}});
    return ()=>{};
  }}) as unknown as CanvasRenderingContext2D;
  return {ctx,shafts,heads,clear(){shafts.length=0;heads.length=0;},depth:()=>stack.length};
}
function close(actual:number,expected:number){assert.ok(Math.abs(actual-expected)<1e-8,`${actual} != ${expected}`);}

for(const kind of ['tower-shot','volley'] as const)for(const [width,height]of [[320,568],[375,812],[430,932]])for(const reduced of [false,true])test(`painted projectile ${kind} ${width}×${height}: game-clock flight, count, expiry and reduced=${reduced}`,async()=>{
  await loadArt(()=>{const image:ArtImage={width:1774,height:1086,onload:null,onerror:null,get src(){return '';},set src(_value:string){image.onload?.call(image as HTMLImageElement,new Event('load'));}};return image;});
  let writes=0;const s=new GameSession({storage:{async read(){return null;},async write(){writes++;},async remove(){writes++;}},now:()=>NOW,random:()=>.3,notify:()=>{},events:()=>{}});
  const profile=freshProfile(NOW,'projectile-test'),battle=createBattle('A01',{id:`flight-${kind}`,firstDragCompleted:true});
  profile.firstDragCompleted=true;profile.tutorialFirstWins=['L01','L02','L03'];profile.unlockedCardIds=[...CARD_IDS];profile.settings.reducedMotion=reduced;
  profile.activeMatch={battle,modeId:'arena-four',review:newBattleReview(battle),rankedCommitment:true,realStartedAt:NOW,startWeekId:profile.weekId};s.profile=profile;s.page='battle';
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
  const from=kind==='volley'?shot.position!:battle.camps.find(c=>c.id===shot.sourceId)!,to=kind==='volley'?battle.camps.find(c=>c.id===shot.targetId)!:shot.position!;
  const point=(p:Point)=>({x:renderer.board.x+p.x*renderer.board.k,y:renderer.board.y+p.y*renderer.board.k}),p=point(from),q=point(to),dx=q.x-p.x,dy=q.y-p.y;
  const snapshots:Point[][]=[];
  for(const age of [0,80,240,299,300]){
    advanceBattle(battle,firedAt+age);const before=JSON.stringify(profile);d.clear();
    renderer.drawCombatAccents(renderer.activeAccents());
    assert.equal(JSON.stringify(profile),before,'painting cannot change damage, ownership, armies, inventory or timers');assert.equal(writes,0);
    const expectedCount=age===300?0:kind==='volley'?5:reduced?0:1;
    assert.equal(d.shafts.length,expectedCount);assert.equal(d.heads.length,0);
    const tips=d.shafts.map(path=>path[1]!);snapshots.push(tips);
    for(let i=0;i<expectedCount;i++){
      const shaft=d.shafts[i]!,tip=tips[i]!;assert.deepEqual(shaft[1],tip,'shaft meets the visible arrowhead');
      const length=Math.hypot(tip.x-shaft[0]!.x,tip.y-shaft[0]!.y);assert.ok(length<=Math.max(24,21*renderer.board.k)+1e-8,'short arrow never becomes a full-route beam');
      if(age>0)assert.ok(length>0,'in-flight arrows have a shaft');
      if(i>0){close(tip.x-tips[i-1]!.x,3*(reduced?.8:Math.min(1,age/240)));close(tip.y-tips[i-1]!.y,0);}
    }
    assert.equal(d.depth(),0);
  }
  if(kind==='tower-shot'&&!reduced){
    const start=snapshots[0]![0]!,mid=snapshots[1]![0]!,f=80/300;
    close(mid.x,start.x+(q.x-start.x)*f);
    close(mid.y,start.y+(q.y-start.y)*f-32*renderer.board.k*f*(1-f));
  }else if(!reduced){
    for(let i=0;i<snapshots[0]!.length;i++){
      const offset=kind==='volley'?(i-2)*3:0,start=snapshots[0]![i]!,middle=snapshots[1]![i]!,end=snapshots[2]![i]!;
      close(start.x,p.x);close(start.y,p.y);close(end.x,q.x+offset);close(end.y,q.y);
      close(middle.x-start.x,(dx+offset)/3);close(middle.y-start.y,dy/3-Math.sin(Math.PI/3)*(kind==='volley'?28:5));
      assert.deepEqual(snapshots[3],snapshots[2],'impact position remains legible while fading');
    }
  }else for(const frame of snapshots.slice(1,4))assert.deepEqual(frame,snapshots[0],'reduced motion keeps a static direction marker');
  assert.deepEqual(snapshots[4],[],'the 300 ms frame contains no projectile');
});
