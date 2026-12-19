import test from 'node:test';
import assert from 'node:assert/strict';
import {GameView} from '../src/render/game.ts';
import {GameSession} from '../src/app/session.ts';
import {createBattle} from '../src/core/battle.ts';
import {freshProfile} from '../src/core/progress.ts';
import {ART_SOURCES,loadArt,type ArtImage} from '../src/render/assets.ts';
import {canvasRecorder} from './canvas-recorder.ts';

test('full-page scenes never load the iron panel into their layout; pause keeps its nine slices',async()=>{
  await loadArt(()=>{let src='';const image:ArtImage={width:400,height:176,onload:null,onerror:null,get src(){return src;},set src(value){src=value;queueMicrotask(()=>image.onload?.call(image as HTMLImageElement,new Event('load')));}};return image;});
  const session=new GameSession({storage:{async read(){return null;},async write(){},async remove(){}},now:()=>0,random:()=>.3,notify:()=>{},events:()=>{}});
  session.profile=freshProfile(0,'warm-ui');
  session.profile.activeMatch={battle:createBattle('A01',{id:'warm',ruleRevision:'1.8'}),modeId:'arena-four',rankedCommitment:true,realStartedAt:0,startWeekId:session.profile.weekId};
  for(const width of [280,375])for(const page of ['lessons','leaderboard','about','prepare','settings','library','pause'] as const){
    session.page=page;const before=JSON.stringify(session.profile),d=canvasRecorder(),v=new GameView(d.ctx,session);
    v.viewport={width,height:width===280?568:812,top:16,bottom:18};
    let slices=0;const draw=d.ctx.drawImage;
    d.ctx.drawImage=(image,...args:number[])=>{
      if((image as ArtImage).src===ART_SOURCES.court&&args[0]!<400*.4&&args[1]!>176*.8)slices++;
      Reflect.apply(draw,d.ctx,[image,...args]);
    };
    v.draw(0);
    assert.ok(!d.images.some(path=>path.endsWith('/panel-frame.png')));
    assert.equal(slices,page==='pause'?9:0,`${page}/${width}`);
    assert.equal(JSON.stringify(session.profile),before);assert.equal(d.depth(),0);
  }
});
