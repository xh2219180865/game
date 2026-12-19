import test from 'node:test';
import assert from 'node:assert/strict';
import { neighbors } from '../src/core/maps.ts';
import { createBattle, applyBattleAction } from '../src/core/battle.ts';
import { cityBadgeLayout, drawCityPlaque, drawBattleBuilding, visibleWeaponRange, isStrategicCity } from '../src/render/city-identity.ts';
import { CITY_FITTINGS } from '../src/render/camp-architecture.ts';
import { CITY_ABILITIES, CITY_ABILITY_IDS } from '../src/core/city-abilities.ts';
import { loadArt, ART_SOURCES } from '../src/render/assets.ts';
import { CITIES } from '../src/render/assets.ts';
import { drawCityAbilityBadge } from '../src/render/city-abilities.ts';
import { canvasRecorder } from './canvas-recorder.ts';
import { GameSession } from '../src/app/session.ts';
import { GameView } from '../src/render/game.ts';
import { freshProfile } from '../src/core/progress.ts';

test('the six detail slots use distinct short labels, never geometry if PNGs are missing',()=>{
  const seen=new Set<string>();
  for(const ability of CITY_ABILITY_IDS){
    const d=canvasRecorder();
    d.ctx.beginPath=d.ctx.fillRect=()=>assert.fail('no substitute artwork');
    drawCityAbilityBadge(d.ctx,{x:20,y:20},ability);
    assert.equal(d.depth(),0);assert.deepEqual(d.texts.map(t=>t.text),[CITY_ABILITIES[ability].label]);
    seen.add(d.texts[0]!.text);
  }
  assert.equal(seen.size,6);
  const d=canvasRecorder();
  drawCityAbilityBadge(d.ctx,{x:NaN,y:0},'fire');
  drawCityAbilityBadge(d.ctx,{x:1,y:2},'missing' as 'fire');
  assert.deepEqual(d.texts,[]);assert.equal(d.depth(),0);
});
test('only the detail label dims under suppression, the field count has no flanking labels',()=>{
  const seed=createBattle('A01',{id:'detail',ruleRevision:'1.8'}).camps[0]!;
  for(const ability of CITY_ABILITY_IDS)for(const disabled of [false,true]){
    const capture=(field:boolean)=>{
      const d=canvasRecorder(),c=d.ctx,operations:unknown[][]=[];
      c.globalAlpha=.75;
      c.fillText=(...args)=>operations.push([...args,c.font,c.fillStyle,c.globalAlpha]);
      if(field)drawCityPlaque(c,{x:0,y:0,width:36},{...seed,ability,feintUntil:disabled?1:0},50,0,true,false,false);
      else drawCityAbilityBadge(c,{x:0,y:0},ability,disabled);
      assert.equal(d.depth(),0);assert.equal(c.globalAlpha,.75);return operations;
    };
    const detail=capture(false),field=capture(true);
    assert.equal(detail.length,1);assert.equal(field.length,2);assert.equal(field.shift()![0],'★'.repeat(seed.tier));
    assert.equal(detail[0]!.at(-1),.75*(disabled?.4:1));
    assert.equal(field[0]!.at(-1),.75);
    assert.equal(field[0]![0],String(seed.garrison));
    assert.equal(detail[0]![0],CITY_ABILITIES[ability].label);
  }
});
test('city shadow is a cached soft black gradient under every faction and neutral city',()=>{
  const d=canvasRecorder(),stops:string[]=[],shadow={addColorStop(_t:number,color:string){stops.push(color);}} as CanvasGradient;
  const create=d.ctx.createRadialGradient;let paints=0;
  d.ctx.createRadialGradient=(...args)=>args[5]===1?shadow:create(...args);
  d.ctx.fillRect=(x,y,w,h)=>{if(d.ctx.fillStyle===shadow){assert.deepEqual([x,y,w,h],[-1,-1,2,2]);paints++;}};
  for(const owner of [null,'P','E1','E2','E3'] as const)drawBattleBuilding(d.ctx,50,80,28,{owner,tier:1,type:'barracks'},true);
  assert.equal(paints,5);assert.deepEqual(stops,['#000000A6','#00000068','#00000000']);assert.equal(d.depth(),0);
});
test('ability fittings replace the directional cue used by lesson towers',()=>{
  const b=createBattle('A01',{id:'identity',ruleRevision:'1.8'}),camp={...b.camps[0]!,type:'fort' as const};
  function draw(v18:boolean,aim:number){const d=canvasRecorder(),lines:unknown[]=[];d.ctx.lineTo=(...a)=>{lines.push(a);};drawBattleBuilding(d.ctx,100,100,28,camp,v18,aim);assert.equal(d.depth(),0);return lines;}
  assert.deepEqual(draw(true,0),draw(true,Math.PI));assert.notDeepEqual(draw(false,0),draw(false,Math.PI));
});
test('range follows actual weapon, suppression, ownership and proximity; no range for wood guard',()=>{
  const b=createBattle('A01',{id:'range',ruleRevision:'1.8'}),c=b.camps.find(c=>c.owner==='P')!;c.type='fort';c.ability='wood';
  assert.equal(visibleWeaponRange(b,c,true),null);
  for(const [kind,radius] of [['tower',120],['stone',135],['fire',36]] as const){c.ability=kind;assert.equal(visibleWeaponRange(b,c,true),radius);assert.equal(visibleWeaponRange(b,c,false),null);}
  const enemy=b.camps.find(c=>c.owner==='E1')!;applyBattleAction(b,{kind:'dispatch',faction:'E1',sequence:1,sourceId:enemy.id,targetId:neighbors(b,enemy.id)[0]!});
  // Place one existing enemy army at a boundary; this is a display-only fixture.
  const a=b.armies[0];assert.ok(a);a.from={x:c.x+32,y:c.y};a.to={x:a.from.x+1,y:a.from.y};c.ability='fire';
  assert.equal(visibleWeaponRange(b,c,false),36);c.feintUntil=1;assert.equal(visibleWeaponRange(b,c,false),null);assert.equal(visibleWeaponRange(b,c,true),36);
  c.feintUntil=0;c.owner=null;assert.equal(visibleWeaponRange(b,c,false),null);
});
test('formal guard camps use the unsquashed stone fort crop at each tier and draw no shields on the building',async()=>{
  await loadArt(()=>({width:656,height:656,onload:null,onerror:null,get src(){return ART_SOURCES.battlefield;},set src(_v:string){this.onload?.call(this as HTMLImageElement,new Event('load'));}}));
  for(const tier of [1,2,3] as const){
    const d=canvasRecorder(),scales:number[][]=[],images:number[][]=[];
    d.ctx.scale=(x,y)=>scales.push([x,y]);d.ctx.fill=()=>assert.fail('unexpected flat overlay');
    d.ctx.drawImage=(_img,...coords:number[])=>images.push(coords);
    drawBattleBuilding(d.ctx,40,50,28,{type:'fort',tier,owner:'P'},true);
    assert.equal(d.depth(),0);assert.equal(images.length,1);
    CITIES.fort[tier-1]!.forEach((n,i)=>assert.ok(Math.abs(images[0]![i]!-n*656/(i%2?1086:1448))<1e-8));
    assert.deepEqual(scales.slice(1),[[1,1]],'only the ground shadow may have nonuniform scaling');
    const [, ,sw,sh,,,dw,dh]=images[0]!;
    assert.ok(Math.abs(dw!/dh!-sw!/sh!)<1e-8);
  }
});
test('the count has no side frames or troop labels even when textures are loaded',()=>{
  const camp=createBattle('A01',{id:'emblems',ruleRevision:'1.8'}).camps[0]!;
  for(const type of ['barracks','archery','relay','fort'] as const){
    const d=canvasRecorder();
    d.ctx.bezierCurveTo=()=>assert.fail('no additional shield paths');
    drawCityPlaque(d.ctx,{x:100,y:100,width:36},{...camp,type,ability:'grain'},50,0,true,false,false);
    assert.equal(d.depth(),0);assert.equal(d.images.length,1);
    assert.deepEqual(d.texts.map(t=>[t.text,t.x,t.y]),[['★'.repeat(camp.tier),100,86],[String(camp.garrison),100,100]]);
  }
});
for(const map of ['A01','A02','A03','L01','L02','L03'] as const)for(const width of [280,375,390,430])for(const version of (map.startsWith('A')?[1,3]:[1]) as (1|3)[])test(`${map}/${width}/v${version}: renders compact plaques without changing rules or overlapping counts`,()=>{
  const b=createBattle(map,{id:'identity',ruleRevision:'1.8',firstDragCompleted:true,...(map.startsWith('A')?{topology:{version,template:map==='A01'?'radial' as const:map==='A02'?'pass' as const:'poisson' as const,seed:101}}:{})});
  if(version===3)for(const c of b.camps)c.garrison=140;
  const d=canvasRecorder(),s=new GameSession({storage:{async read(){return null;},async write(){},async remove(){}},now:()=>0,random:()=>.3,notify:()=>{},events:()=>{}});s.profile=freshProfile(0,'identity');s.profile.activeMatch={battle:b,modeId:map.startsWith('A')?'arena-four':'tutorial',rankedCommitment:map.startsWith('A'),realStartedAt:0,startWeekId:s.profile.weekId} as NonNullable<typeof s.profile.activeMatch>;s.page='battle';
  const v=new GameView(d.ctx,s);v.viewport={width,height:width===280?508:width===375?812:width===390?844:932,top:44,bottom:24};const before=JSON.stringify(b);v.draw(0);assert.equal(JSON.stringify(b),before);assert.equal(d.depth(),0);
  const badge=(v as unknown as {campBadge(c:typeof b.camps[number]):ReturnType<typeof cityBadgeLayout>}).campBadge.bind(v);
  const slots=b.camps.map(c=>badge(c));
  assert.equal(v.regions.filter(r=>r.id.startsWith('ability-')).length,b.camps.filter(c=>c.ability).length);
  for(const [i,p]of slots.entries()){
    const camp=b.camps[i]!,count=p;
    const k=(v as unknown as {board:{k:number}}).board.k;
    const diameter=2*(33+2*b.camps[i]!.tier)*Math.max(.75,k);
    assert.ok(count.right-count.left<=diameter+1e-8,'the whole plaque fits the ground ring even at 140 troops');
    const allowance=(camp.ability?22:0)+(camp.ability&&k<.8?0:12);
    assert.ok(Math.abs(count.right-count.left-count.width-allowance*count.scale)<1e-8,'unchanged drag footprint');
    const region=v.regions.find(r=>r.id===`ability-${b.camps[i]!.id}`);
    assert.ok(Math.abs(count.x-(count.left+count.right)/2)<1e-8);
    if(camp.ability){
      assert.ok(region);
      const view=v as unknown as {point(c:typeof camp):{x:number};campVisual(c:typeof camp):{scale:number;fit:number;feet:number}};
      const {feet,scale,fit}=view.campVisual(camp),prop=CITY_FITTINGS[camp.tier][camp.ability];
      const px=view.point(camp).x+(prop.x-(camp.ability==='wood'?prop.size*.2:0))*scale*fit,py=feet+(prop.y-22)*scale*fit;
      assert.ok(region.x<=px&&px<=region.x+region.w&&region.y<=py&&py<=region.y+region.h,'tap area covers the fitting');
      assert.equal(region.w,22*count.scale);assert.equal(region.h,region.w);
      assert.ok(region.x>=0&&region.x+region.w<=width);
      const upgrade=v.regions.find(r=>r.id===`upgrade-camp-${b.camps[i]!.id}`);
      if(upgrade)assert.ok(region.x+region.w<=upgrade.x||region.y+region.h<=upgrade.y);
      if(width===390&&version===1){
        assert.equal(region.w,22,'the ability keeps its tap area');
        assert.ok(Math.abs(count.right-count.left-70)<1e-8);
      }
      assert.ok(region.y+region.h<=count.y-16+1e-8);
    }
    assert.ok(count.left>=3&&count.right<=width-3);
    const visual=(v as unknown as {campVisual(c:typeof b.camps[number]):{width:number}}).campVisual(b.camps[i]!);assert.ok(count.width<=visual.width);
    for(const q of slots.slice(i+1))assert.ok(Math.abs(p.x-q.x)>=26||Math.abs(p.y-q.y)>=26);
  }
  assert.equal(b.camps.filter(c=>isStrategicCity(b,c)).length,map==='A01'?1:0);
});
