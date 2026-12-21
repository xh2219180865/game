import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { PNG } from 'pngjs';
import { GameSession } from '../src/app/session.ts';
import { createBattle } from '../src/core/battle.ts';
import { CITY_ABILITY_IDS } from '../src/core/city-abilities.ts';
import { battlefield, PRESET_SEEDS, PRESET_TOPOLOGY, TEMPLATE_MAPS } from '../src/core/topology.ts';
import { freshProfile } from '../src/core/progress.ts';
import type { Camp } from '../src/core/types.ts';
import { ART_SOURCES, CITY_ART_SLOTS, CITY_BADGE_SLOTS, refreshCityArt, loadArt, type ArtImage } from '../src/render/assets.ts';
import { CAMP_ART_BOX, CITY_FITTINGS } from '../src/render/camp-architecture.ts';
import { drawCityAbilityBadge, drawCityPlaque, upgradeArrowRect } from '../src/render/city-identity.ts';
import { CITIES } from "../src/render/assets.ts";
import { BATTLE_SPRITE_CROPS } from '../src/render/battle-sprite-regions.ts';
import { CITY_FEET_Y, cityBaseLift, drawFieldCity } from '../src/render/field-city.ts';
import { GameView } from '../src/render/game.ts';
import { canvasRecorder } from './canvas-recorder.ts';

const seed=createBattle('A01',{id:'field-city',ruleRevision:'1.8'}).camps[0]!;

function render(camp:Camp,clock=0,reduced=true,v18=true,size=28){
  const d=canvasRecorder(),c=d.ctx,ops:string[]=[],fills:string[]=[],clips:number[][]=[],crops:number[][]=[];
  const fittings:{x:number;bottom:number;reach:number}[]=[];
  c.globalAlpha=.7;c.fillStyle='#FEFEFE';
  for(const key of ['moveTo','lineTo','quadraticCurveTo','ellipse','bezierCurveTo','fillRect','rotate'] as const){
    c[key]=(...args:number[])=>{
      assert.ok(args.every(Number.isFinite));ops.push(key+args.join(',')+'@'+c.globalAlpha);
    };
  }
  c.fill=()=>{fills.push(String(c.fillStyle)+'@'+c.globalAlpha);};
  c.stroke=()=>assert.fail('no outlines on the painted building, fittings or standard');
  const rect=c.rect,drawImage=c.drawImage;
  c.rect=(...args)=>{clips.push(args);rect(...args);};
  c.drawImage=(image,...coords:number[])=>{
    crops.push(coords.slice(0,4));
    if((image as HTMLImageElement).src===ART_SOURCES.fleet){
      const [left,top,w,h]=coords.slice(4) as [number,number,number,number];
      fittings.push({x:left+w/2,bottom:top+h,reach:Math.abs(left+w/2)+w/2});
    }
    Reflect.apply(drawImage,c,[image,...coords]);
  };
  drawFieldCity(c,120,90,size,camp,v18,clock,reduced);
  assert.equal(d.depth(),0);assert.equal(c.globalAlpha,.7);assert.equal(c.fillStyle,'#FEFEFE');
  assert.equal(d.texts.length,0);
  return {ops,fills,clips,crops,fittings,images:d.images};
}
test('missing base art never revives a cartoon building or flanking labels',()=>{
  const camp={...seed,owner:null,ability:'drum' as const};
  const fallback=render(camp);
  assert.deepEqual(fallback.images,[]);assert.deepEqual(fallback.fills,[]);
  assert.deepEqual(fallback.ops,['fillRect-1,-1,2,2@0.7'],'only the contact shadow remains');
  const d=canvasRecorder();
  drawCityPlaque(d.ctx,{x:50,y:50,width:36},camp,50,0,true,false,false);
  assert.deepEqual(d.texts.map(t=>t.text),['★'.repeat(camp.tier),String(camp.garrison)]);assert.deepEqual(d.images,[]);
  assert.equal(new Set(Object.values(CITY_ART_SLOTS)).size,10);
});

test('all six RGBA fittings have clear gutters, clean edges and clearance for the gate and count',()=>{
  const k=(390-16)/360,scale=1.2*k;
  for(const ability of CITY_ABILITY_IDS){
    assert.equal(CITY_ART_SLOTS[ability],`assets/props/prop_${ability}.png`);
    const png=PNG.sync.read(readFileSync(CITY_ART_SLOTS[ability]));
    assert.deepEqual([png.width,png.height,png.colorType],[128,128,6]);
    let solid=0,soft=0;
    const columns=new Set<number>();
    for(let y=0;y<128;y++)for(let x=0;x<128;x++){
      const i=(y*128+x)*4,a=png.data[i+3]!;
      if(!a)continue;
      assert.ok(x>=4&&x<124&&y>=4&&y<124,'clear margin on all sides');
      assert.ok(Math.min(png.data[i]!,png.data[i+2]!)-png.data[i+1]!<=8,'no magenta spill');
      if(ability==='fire')assert.ok(png.data[i+2]!<=png.data[i+1]!,'neutral smoke and warm flame');
      if(a===255){solid++;columns.add(x);}else soft++;
      for(const tier of [1,2,3] as const){
        const prop=CITY_FITTINGS[tier][ability];
        const px=prop.x+((x+.5)/128-.5)*prop.size,py=prop.y+((y+1)/128-.5)*prop.size;
        assert.ok(Math.abs(px)*scale<40&&py>22-CAMP_ART_BOX[tier].height,'including attachments each side stays within 40px at 390px');
        assert.ok(CITY_FEET_Y+(py-22)*scale<27-26,'above the level strip and arrow');
        const door=[0,10,13,11][tier]!;
        if(ability==='stone')assert.ok(px>6,'catapult clears the centre on the right');
        else if(ability==='drum')assert.ok(px< -3&&py<19,'drum clears the left side of the gate');
        else if(ability!=='wood')assert.ok(px<door-3,'left fittings clear the doorway');
      }
    }
    if(ability==='wood'){
      assert.ok(solid>1000&&columns.size>=112,'continuous fence with two complete ends');
      assert.equal(columns.size,Math.max(...columns)-Math.min(...columns)+1);
    }
    else assert.ok(solid>4000,ability);
    assert.ok(soft>100,ability);
  }
});

test('the continuous fence stays below all twelve original doorways',()=>{
  const atlas=PNG.sync.read(readFileSync(ART_SOURCES.battlefield));
  const fence=PNG.sync.read(readFileSync(CITY_ART_SLOTS.wood));
  for(const tier of [1,2,3] as const)for(const type of ['barracks','archery','relay','fort'] as const){
    const [u,v,w,h]=BATTLE_SPRITE_CROPS[`camp-${type}-${tier}`],box=CAMP_ART_BOX[tier];
    const scale=Math.min(box.width/(w*atlas.width),box.height/(h*atlas.height));
    const base=22-cityBaseLift({ability:'wood'}),prop=CITY_FITTINGS[tier].wood;
    const door=[0,10,13,11][tier]!;
    for(let x=0;x<fence.width;x++){
      const px=prop.x+((x+.5)/fence.width-.5)*prop.size;
      if(Math.abs(px-door)>3)continue;
      const sx=Math.floor((u+w/2)*atlas.width+px/scale),bottom=(v+h)*atlas.height;
      let row=Math.floor(bottom)-1;
      while(row>=v*atlas.height&&atlas.data[(row*atlas.width+sx)*4+3]!<64)row--;
      assert.ok(row>=v*atlas.height,'door column contains original art');
      const threshold=base-(bottom-row-1)*scale;
      for(let y=0;y<fence.height;y++){
        if(fence.data[(y*fence.width+x)*4+3]!<64)continue;
        const py=prop.y+((y+.5)/fence.height-.5)*prop.size;
        assert.ok(py>threshold&&py<threshold+6,`${type} Lv${tier} fence sits just below the gate`);
        break;
      }
    }
  }
});

test('72 combinations share the 12 painted sprite cuts and get distinct, static PNG fittings',async()=>{
  const requests:string[]=[];
  await loadArt(()=>{
    let src='';
    const image:ArtImage={width:656,height:656,onload:null,onerror:null,get src(){return src;},set src(v){src=v;requests.push(v);queueMicrotask(()=>image.onload?.(new Event('load')));}};
    return image;
  });
  assert.deepEqual(requests,Object.values(ART_SOURCES),'absent PNG slots are not requested');
  const versions=Object.fromEntries(CITY_ABILITY_IDS.map(id=>[id,'1']));
  assert.ok(await refreshCityArt(versions));
  const shapes=new Set<string>(),cuts=new Set<string>(),combinations=new Set<string>();
  for(const type of ['barracks','archery','relay','fort'] as const)for(const tier of [1,2,3] as const)for(const ability of CITY_ABILITY_IDS){
    const camp=Object.freeze({...seed,type,tier,ability,owner:null});
    const a=render(camp);
    assert.deepEqual(a.images,[ART_SOURCES.cities,CITY_ART_SLOTS[ability]+'?v=1']);
    assert.deepEqual(a.crops[1],[0,0,656,656]);
    CITIES[type][tier-1]!.forEach((v,i)=>assert.ok(Math.abs(a.crops[0]![i]!-v*656/(i%2?1086:1448))<1e-8));
    assert.deepEqual(a.clips,[],'integrated camp art has no overlaid troop cutout');
    assert.deepEqual(a.fills,[],'no flat illustration');
    assert.equal(a.ops.length,ability==='wood'?4:2,'the curved fence has two side shadows and a centre shadow');
    cuts.add(JSON.stringify(a.crops[0]));shapes.add(a.images[1]!);
    combinations.add(JSON.stringify([a.crops,a.images]));
    assert.deepEqual(a,render(camp,733));
  }
  assert.equal(cuts.size,12);assert.equal(shapes.size,6);assert.equal(combinations.size,72);
  for(const ability of CITY_ABILITY_IDS){
    const d=canvasRecorder();
    drawCityAbilityBadge(d.ctx,{x:50,y:50},ability);
    assert.ok(d.images.includes(CITY_ART_SLOTS[ability]+'?v=1'));
    assert.deepEqual(d.texts,[]);assert.equal(d.depth(),0);
  }
  await refreshCityArt({});
  const d=canvasRecorder();
  drawCityAbilityBadge(d.ctx,{x:50,y:50},'fire',true);
  assert.deepEqual(d.texts.map(t=>t.text),['火']);assert.equal(d.depth(),0);
});

test('bundled fittings keep their footprint under suppression and across factions',()=>{
  for(const tier of [1,2,3] as const)for(const ability of CITY_ABILITY_IDS)for(const owner of ['P','E','E1','E2','E3',null] as const){
    const camp=Object.freeze({...seed,tier,owner,ability,feintUntil:900});
    const ready=render(camp,900);
    assert.deepEqual(render(camp,899),ready);
    const animated=render(camp,650,false);
    assert.deepEqual(animated.crops,ready.crops);assert.equal(animated.fills.length,ability==='fire'?2:0);
    assert.deepEqual(animated.fittings,ready.fittings);
    const anchor=CITY_FITTINGS[tier][ability].x;
    assert.deepEqual(ready.fittings.map(f=>Math.round(f.x)),ability==='fire'?[anchor,-anchor]:[anchor]);
    assert.ok(ready.fittings.every(f=>f.bottom>=19&&f.bottom<=22&&f.reach<40),'props touch the gate line and leave the stars clear');
    assert.deepEqual(ready.images,[ART_SOURCES.cities,ART_SOURCES.fleet,...ability==='fire'?[ART_SOURCES.fleet]:[]]);
    assert.deepEqual(ready,render({...camp,owner:null}));
    assert.deepEqual(ready.fills,[]);assert.equal(ready.ops.length,ability==='fire'?3:2,'one contact shadow per building and fitting');
  }
});
test('all tiers anchor their PNGs independently, only defenses dim and detail frames stay off the count',async()=>{
  const versions=Object.fromEntries([...Object.keys(CITY_ART_SLOTS),...Object.keys(CITY_BADGE_SLOTS)].map(k=>[k,'a']));
  assert.deepEqual(Object.keys(CITY_BADGE_SLOTS).sort(),CITY_ABILITY_IDS.map(id=>'badge-'+id).sort());
  assert.equal(new Set(Object.values(CITY_BADGE_SLOTS)).size,CITY_ABILITY_IDS.length);
  assert.ok(await refreshCityArt(versions));assert.equal(await refreshCityArt(versions),false);
  for(const type of ['barracks','archery','relay','fort'] as const)for(const tier of [1,2,3] as const)for(const ability of CITY_ABILITY_IDS){
    const camp={...seed,type,tier,ability,feintUntil:300};
    for(const clock of [299,300]){
      const d=canvasRecorder(),layers:{src:string;alpha:number;box:number[];blur:number}[]=[];
      d.ctx.drawImage=(img,...coords:number[])=>layers.push({src:(img as HTMLImageElement).src,alpha:d.ctx.globalAlpha,box:coords.slice(4),blur:d.ctx.shadowBlur});
      drawFieldCity(d.ctx,0,0,28,camp,true,clock,true);
      assert.deepEqual(d.texts,[]);assert.equal(d.depth(),0);
      drawCityPlaque(d.ctx,{x:0,y:27,width:36},camp,50,clock,true,false,false);
      assert.deepEqual(d.texts.map(t=>t.text),['★'.repeat(camp.tier),String(camp.garrison)]);
      assert.equal(layers.length,3,'the capacity gauge uses no decorative frame');
      drawCityAbilityBadge(d.ctx,{x:0,y:0},ability,clock<300);
      const props=layers.slice(1,3),marks=layers.slice(3).filter(l=>l.src!==ART_SOURCES['plaque-frame']);
      assert.equal(layers.length,7);assert.equal(marks.length,1);assert.equal(d.depth(),0);
      const x=11+tier*2,size=12+tier*2;
      const prop=CITY_FITTINGS[tier][ability];
      const rounded=(box:number[])=>box.map(v=>Number(v.toFixed(9)));
      assert.deepEqual(props.map(l=>rounded(l.box)),[[x-size/2,10-size,size,size],rounded([prop.x-prop.size/2,prop.y-prop.size/2,prop.size,prop.size])]);
      assert.ok(x+size/2<CAMP_ART_BOX[tier].width/2&&10-size>=22-CAMP_ART_BOX[tier].height);
      assert.deepEqual([...props,...marks].map(l=>l.src),[CITY_ART_SLOTS[type],CITY_ART_SLOTS[ability],CITY_BADGE_SLOTS[`badge-${ability}`]].map(src=>src+'?v=a'));
      assert.deepEqual([...props,...marks].map(l=>l.alpha),[.96,clock<300?.32*.96:.96,clock<300?.4:1]);
      assert.ok([...props,...marks].every(l=>typeof l.blur!=='number'||l.blur===0));
    }
  }
  await refreshCityArt({});
  assert.deepEqual(render(seed).images,[ART_SOURCES.cities,ART_SOURCES.fleet]);
});

test('the level strip leaves room for a three-digit count and the actual upgrade arrow at every scale',()=>{
  for(const scale of [.67,.72,1])for(const tier of [1,2,3] as const){
    const d=canvasRecorder(),badge={x:100,y:120,width:44*scale,scale};
    const arrow=upgradeArrowRect(badge);
    drawCityPlaque(d.ctx,badge,{...seed,owner:'P',tier,garrison:140},140,30,false,false,tier!==3);
    const [stars,count]=d.texts;
    assert.equal(stars!.text,'★'.repeat(tier));assert.equal(count!.text,'140');
    if(tier!==3)assert.ok(stars!.right<arrow.x);
    assert.ok(stars!.y+stars!.size/2<count!.y-count!.size/2);
    assert.equal(d.depth(),0);
  }
});

test('390×844: each site grows at both upgrades and leaves its gate above the count',()=>{
  for(const template of ['radial','pass','poisson'] as const){
    const b=createBattle(TEMPLATE_MAPS[template],{id:'tiers',ruleRevision:'1.8',
      ...(template?{topology:{version:PRESET_TOPOLOGY,template,seed:PRESET_SEEDS[template]}}:{})});
    const s=new GameSession({storage:{async read(){return null;},async write(){},async remove(){}},now:()=>0,random:()=>.3,notify(){},events(){}});
    s.profile=freshProfile(0,'tiers');s.page='battle';
    s.profile.activeMatch={battle:b,firstBattle:false};
    const d=canvasRecorder(),v=new GameView(d.ctx,s);
    v.viewport={width:390,height:844,top:47,bottom:34};v.pixelRatio=2;v.draw(0);
    const probe=v as unknown as {campVisual(c:Camp):{roof:number;feet:number};campBadge(c:Camp):{y:number;scale:number}};
    for(const camp of b.camps){
      let previous=0;
      for(const tier of [1,2,3] as const){
        const sample={...camp,tier,garrison:42},art=probe.campVisual(sample),badge=probe.campBadge(sample);
        const height=art.feet-art.roof;
        assert.ok(height>=previous+5,`${camp.id} tier ${tier}: ${previous} -> ${height}`);
        assert.ok(badge.y-25*badge.scale>=art.feet-3,'at most the bottom gutter meets the strip');
        previous=height;
      }
    }
    assert.equal(d.depth(),0);
  }
});

test('standard fields keep tier III, its fittings and three-digit counts clear of neighbouring roads',()=>{
  const home=new Map<number,{width:number;ring:number}>();
  for(const [sides,seed,count] of [[2,1,7],[2,0,8],[2,5,9],[2,12,7],[2,6,8],[2,3,9],[3,1,10],[3,3,9],[3,12,10],[4,1,9],[4,0,12],[4,3,10],[4,12,12]] as const){
    const topology=battlefield(sides,seed),b=createBattle(TEMPLATE_MAPS[topology.template],{id:'dense',topology});
    assert.equal(b.camps.length,count);
    for(const camp of b.camps){camp.tier=3;camp.garrison=140;}
    const before=JSON.stringify(b);
    const s=new GameSession({storage:{async read(){return null;},async write(){},async remove(){}},now:()=>0,random:()=>.3,notify(){},events(){}});
    s.profile=freshProfile(0,'dense');s.page='battle';s.profile.activeMatch={battle:b,firstBattle:false};
    const d=canvasRecorder(),v=new GameView(d.ctx,s);
    const view=v as unknown as {
      point(c:Camp):{x:number;y:number};campAt(x:number,y:number):Camp|null;
      campVisual(c:Camp):{width:number;scale:number;fit:number;roof:number;feet:number};
      campBadge(c:Camp):{x:number;y:number;scale:number};
    };
    for(const [width,height,top,bottom] of [[390,844,47,34],[280,508,44,24],[390,844,47,34]] as const){
      v.viewport={width,height,top,bottom};v.pixelRatio=2;v.draw(0);
      const sites=b.camps.map(camp=>{
        const p=view.point(camp),badge=view.campBadge(camp);
        const art=view.campVisual(camp),second=view.campVisual({...camp,tier:2});
        assert.ok(art.width*art.fit<=second.width*second.fit*1.05,'gold roof instead of a wider sprite');
        assert.ok(art.feet-art.roof<=(second.feet-second.roof)*1.1);
        assert.ok(badge.scale>=.62);
        assert.equal(view.campAt(badge.x,badge.y),camp);
        if(sides===4&&width===390&&camp.owner==='P')home.set(count,{width:art.width*art.fit,ring:badge.scale});
        const prop=camp.ability&&CITY_FITTINGS[camp.tier][camp.ability];
        const reach=Math.max(art.width/2,prop?(Math.abs(prop.x)+prop.size/2)*art.scale:0)*art.fit;
        assert.ok(p.x-reach>=0&&p.x+reach<=width);
        return {...p,upper:Math.hypot(reach,p.y-art.roof),lower:badge.y+22*badge.scale-p.y};
      });
      for(const a of sites)for(const z of sites)if(a!==z){
        const gap=Math.hypot(a.x-z.x,a.y-z.y)-a.lower-z.upper;
        assert.ok(gap>=(width===390?(count===12?20:10):3),`${width}px / ${count} cities: ${gap}px free`);
      }
      assert.equal(d.depth(),0);assert.equal(JSON.stringify(b),before);
    }
  }
  assert.ok(home.get(12)!.ring<home.get(9)!.ring);
  assert.ok(home.get(12)!.width<home.get(9)!.width);
});

test('invalid dimensions and game time paint nothing, old revisions do not acquire abilities',async()=>{
  for(const value of [0,-1,NaN,Infinity]){
    const result=render(seed,0,true,true,value);
    assert.deepEqual(result,{ops:[],fills:[],clips:[],crops:[],fittings:[],images:[]});
  }
  assert.equal(render(seed,NaN).images.length,0);
  assert.deepEqual(render({...seed,ability:'wood'},0,true,false),render({...seed,ability:undefined},0,true,false));
  await refreshCityArt({wood:'1'});
  assert.notDeepEqual(render({...seed,ability:'wood'}),render({...seed,ability:undefined}));
  assert.deepEqual(render({...seed,ability:'wood'},0,true,false),render({...seed,ability:undefined}));
  await refreshCityArt({});
});

test('a short board fits the painted fortress below the header without shrinking its drag target',()=>{
  const b=createBattle('A01',{id:'short-board',ruleRevision:'1.8'});
  const camp=b.camps.find(c=>c.owner==='E2')!;
  camp.tier=3;camp.ability='grain';camp.garrison=123;
  const s=new GameSession({storage:{async read(){return null;},async write(){},async remove(){}},now:()=>0,random:()=>.3,notify:()=>{},events:()=>{}});
  s.profile=freshProfile(0,'field-city');s.profile.activeMatch={battle:b,firstBattle:false};
  s.page='battle';
  const d=canvasRecorder(),v=new GameView(d.ctx,s);
  const probe=v as unknown as {point(c:Camp):{x:number;y:number};campAt(x:number,y:number):Camp|null};
  const drawImage=d.ctx.drawImage;
  d.ctx.drawImage=(image:CanvasImageSource,...coords:number[])=>{
    // The recorder transforms text into screen coordinates. Mark the actual sprite's top edge.
    const crop=CITIES[camp.type][camp.tier-1]!;
    if((image as HTMLImageElement).src===ART_SOURCES.cities&&crop.every((n,i)=>Math.abs(n*656/(i%2?1086:1448)-coords[i]!)<1e-7))d.ctx.fillText('roof',0,coords[5]!);
    Reflect.apply(drawImage,d.ctx,[image,...coords]);
  };
  v.viewport={width:280,height:428,top:16,bottom:18};
  const before=JSON.stringify(b);v.draw(0);
  const roof=d.texts.find(t=>t.text==='roof')!,count=d.texts.find(t=>t.text==='123')!;
  assert.ok(roof.y>=v.viewport.top+80&&roof.y<count.y&&count.visible);
  const p=probe.point(camp);
  assert.ok(roof.y>p.y-34);assert.equal(probe.campAt(p.x,p.y-34),camp);
  assert.equal(JSON.stringify(b),before);assert.equal(d.depth(),0);
});
