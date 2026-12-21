import test from 'node:test';
import assert from 'node:assert/strict';
import { GameSession } from '../src/app/session.ts';
import { createBattle } from '../src/core/battle.ts';
import { battleMap } from '../src/core/maps.ts';
import { freshProfile } from '../src/core/progress.ts';
import { battlefield, TEMPLATE_MAPS } from '../src/core/topology.ts';
import { ART_SOURCES } from '../src/render/assets.ts';
import { GameView } from '../src/render/game.ts';
import { terrainPalette } from '../src/render/terrain.ts';
import { canvasRecorder } from './canvas-recorder.ts';
import { loadPaintedFixture } from './painted-fixture.ts';

const cases=[
  [2,'A01','terrain-plains'],
  [8,'A02','terrain-snow'],
  [0,'A03','terrain-desert'],
  [9,'marsh','terrain-marsh'],
  [7,'autumn','terrain-autumn'],
  [4,'night','terrain-night'],
] as const;
const sides=[2,3,4] as const;

test('pooled terrain is reproducible across sides and pools, while existing maps keep their own art',()=>{
  for(const n of sides)for(const [seed,key] of cases){
    const original=battlefield(n,seed),mapId=TEMPLATE_MAPS[original.template];
    assert.equal(terrainPalette({topology:original,mapId}),mapId);
    for(const pool of ['relaxed','standard','challenge'] as const){
      const battle=createBattle(mapId,{id:'resume',topology:battlefield(n,seed,pool)});
      assert.equal(terrainPalette(battle),key);
      assert.equal(terrainPalette(JSON.parse(JSON.stringify(battle))),key);
    }
  }
  for(const mapId of ['A01','A02','A03','A04','A05','A06'] as const)
    assert.equal(terrainPalette(createBattle(mapId,{id:'preset'})),mapId);
});

test('one viewport switches between all nine combinations without stale ground or changes to roads and camps',async()=>{
  await loadPaintedFixture();
  const s=new GameSession({storage:{async read(){return null;},async write(){},async remove(){}},
    now:()=>0,random:()=>.3,notify(){},events(){}});
  s.profile=freshProfile(0,'terrain');s.page='battle';
  const screen=canvasRecorder(),layer=canvasRecorder(),view=new GameView(screen.ctx,s);
  view.viewport={width:390,height:844,top:44,bottom:34};view.pixelRatio=2;
  view.createTerrainCanvas=(width,height)=>({width,height,getContext:()=>layer.ctx} as HTMLCanvasElement);
  for(const n of sides)for(const [seed,,art] of cases){
    const topology=battlefield(n,seed,'standard'),mapId=TEMPLATE_MAPS[topology.template];
    const battle=createBattle(mapId,{id:'test',topology});
    const before=structuredClone({battle,map:battleMap(battle)});
    s.profile.activeMatch={battle,firstBattle:false};
    screen.images.length=layer.images.length=0;
    view.draw(0);
    assert.deepEqual(layer.images.filter(src=>cases.some(([,,id])=>ART_SOURCES[id]===src)),[ART_SOURCES[art]]);
    assert.equal(screen.images.filter(src=>src===(art==='terrain-snow'?ART_SOURCES.snowCities:ART_SOURCES.cities)).length,battle.camps.length);
    layer.images.length=0;
    view.draw(16);
    assert.equal(layer.images.length,0,'unchanged ground should reuse the cached canvas');
    assert.equal(screen.depth(),0);assert.equal(layer.depth(),0);
    assert.deepEqual({battle,map:battleMap(battle)},before);
  }
});
