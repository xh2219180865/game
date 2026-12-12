import test from 'node:test';
import assert from 'node:assert/strict';
import { canvasRecorder } from './canvas-recorder.ts';
import { loadPaintedFixture } from './painted-fixture.ts';
import { drawControlFace } from '../src/render/ancient-panel.ts';
import { drawRiverFlow } from '../src/render/battle-atmosphere.ts';
import { drawHomeLight, drawReportScene, resultMood } from '../src/render/page-scenes.ts';
import { ART_SOURCES } from '../src/render/assets.ts';
import { UI } from '../src/render/ui-theme.ts';
import type { BattleResult } from '../src/core/types.ts';

await loadPaintedFixture();

test('report palettes follow the actual winner, including tied first and elimination',()=>{
  const d=canvasRecorder();
  for(const [independentWinner,playerRank,mood,art] of [
    ['P',1,'win','drill-yard'],[null,1,'tie','war-table'],['E1',2,'loss','terrain-snow'],[null,4,'loss','terrain-snow'],
  ] as const){
    const result=Object.freeze({independentWinner,playerRank,stats:[]}) as BattleResult;
    assert.equal(resultMood(result),mood);
    d.images.length=0;drawReportScene(d.ctx,390,844,47,34,mood,false);
    assert.deepEqual(d.images,[ART_SOURCES[art]]);assert.equal(d.depth(),0);
  }
  assert.equal(resultMood({reason:'eliminated',playerRank:1} as BattleResult),'loss');
  assert.equal(resultMood({stats:[{faction:'P',camps:0}],playerRank:1} as BattleResult),'loss');
  assert.equal(resultMood(null),'tie');
});

test('the action face moves independently of hit targets, with a non-moving pressed state',()=>{
  const d=canvasRecorder(),c=d.ctx;c.globalAlpha=.75;c.shadowBlur=7;
  for(const kind of ['primary','secondary','selected','danger','quiet'] as const){
    const face=(pressed:boolean,travel?:number)=>drawControlFace(c,20,50,160,48,kind,pressed,travel);
    assert.equal(face(false),74);assert.equal(face(true),76);assert.equal(face(true,0),74);
    assert.equal(c.globalAlpha,.75);assert.equal(c.shadowBlur,7);assert.equal(d.depth(),0);
  }
  assert.equal(new Set([UI.primary.text,UI.secondary.text,UI.danger.text]).size,3);
});

test('river glints use game time, ignore bad geometry and disappear with reduced motion',()=>{
  const d=canvasRecorder(),c=d.ctx;c.globalAlpha=.8;
  const points=Object.freeze([{x:0,y:0},{x:80,y:40},{x:160,y:120}]);
  function marks(at:number,reduced=false,width=16,slots?:number){
    const result:number[][]=[];c.quadraticCurveTo=(...args)=>result.push([c.globalAlpha,...args]);
    assert.equal(drawRiverFlow(c,points,width,at,reduced,slots),result.length);
    assert.equal(c.globalAlpha,.8);assert.equal(d.depth(),0);return result;
  }
  const paused=marks(500);assert.equal(paused.length,2);assert.deepEqual(marks(500),paused);
  assert.notDeepEqual(marks(1200),paused);
  assert.deepEqual(marks(500,false,16,0),[]);assert.deepEqual(marks(500,false,16,1),paused.slice(0,1));
  assert.deepEqual(marks(500,true),[]);assert.deepEqual(marks(500,false,NaN),[]);assert.deepEqual(marks(-1,false,0),[]);
});

test('home light draws no roads or camp circles, and embers hide when motion is reduced',()=>{
  const d=canvasRecorder(),c=d.ctx;c.globalAlpha=.8;c.shadowBlur=0;
  c.setLineDash=segments=>assert.equal(segments.length,0,'no dashed map overlay');
  function scene(t:number,reduced:boolean){
    const sparks:number[][]=[];c.arc=(x,y,r)=>{assert.ok(r<2,'only small embers');sparks.push([x,y,r]);};
    drawHomeLight(c,390,844,t,reduced);
    assert.equal(c.globalAlpha,.8);assert.equal(c.shadowBlur,0);assert.equal(d.depth(),0);return sparks;
  }
  const active=scene(0,false);assert.equal(active.length,14);assert.notDeepEqual(scene(1500,false),active);
  assert.deepEqual(scene(1500,true),[]);
});
