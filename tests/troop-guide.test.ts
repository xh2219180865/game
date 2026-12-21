import test from 'node:test';
import assert from 'node:assert/strict';
import {GameSession} from '../src/app/session.ts';
import {BASE_PRODUCTION,CAMP_CONFIG,MOVEMENT} from '../src/core/config.ts';
import {asNumber} from '../src/core/fraction.ts';
import {CITY_ABILITIES,CITY_ABILITY_IDS} from '../src/core/city-abilities.ts';
import {GameView} from '../src/render/game.ts';
import {ART_SOURCES} from '../src/render/assets.ts';
import {canvasRecorder} from './canvas-recorder.ts';
import {loadPaintedFixture} from './painted-fixture.ts';

async function guide(width:number,height:number,top:number,bottom:number){
  const data=new Map<string,string>(),s=new GameSession({
    storage:{async read(k){return data.get(k)??null;},async write(k,v){data.set(k,v);},async remove(k){data.delete(k);}},
    now:()=>1800000000000,random:()=>.01,notify(){},events(){},
  });
  await s.load();s.page='guide';
  const canvas=canvasRecorder(),v=new GameView(canvas.ctx,s);
  v.viewport={width,height,top,bottom};
  let now=0;
  const draw=()=>{
    canvas.texts.length=canvas.images.length=0;v.draw(now+=20);assert.equal(canvas.depth(),0);
    return canvas.texts.filter(t=>t.visible).map(t=>t.text);
  };
  const tap=(id:string)=>{
    const r=v.regions.find(r=>r.id===id);assert.ok(r,id);
    const x=r.x+r.w/2,y=r.y+r.h/2;
    v.down(1,x,y);v.up(1,x,y);draw();
  };
  return {s,v,canvas,draw,tap};
}

for(const [width,height,top,bottom] of [[390,844,47,34],[320,568,20,12],[280,508,44,28]] as const){
  test(`troop guide at ${width}px shows the siege counters, four paired stats and six independent facility buttons`,async()=>{
    await loadPaintedFixture();
    const {s,v,draw,tap,canvas}=await guide(width,height,top,bottom);
    const before=structuredClone(s.profile),labels=draw();
    const first=labels.indexOf('铁卫营');
    assert.deepEqual(labels.slice(first,first+5),['铁卫营','克制 →','骑兵','克制 →','弓兵营']);
    assert.equal(labels.some(t=>/怕骑兵|怕铁卫/.test(t)),false);
    for(const item of canvas.texts)assert.ok(item.left>=0&&item.right<=width&&item.visible,item.text);
    const labelsByType={barracks:'产兵最快',archery:'远程齐射',relay:'极速突袭',fort:'守城减伤'};
    for(const key of ['barracks','archery','relay','fort'] as const){
      const unit=CAMP_CONFIG[key],i=labels.indexOf(labelsByType[key]);
      assert.ok(i>first);
      const rate=+(asNumber(unit.rate)*asNumber(BASE_PRODUCTION)).toFixed(2);
      assert.deepEqual(labels.slice(i+1,i+5),['产速',rate+'/秒','移速',String(unit.speed*MOVEMENT.base)]);
    }
    assert.equal(canvas.images.filter(src=>src===ART_SOURCES.cards).length,8);
    assert.equal(canvas.images.filter(src=>src===ART_SOURCES.battlefield).length,7);
    for(const key of CITY_ABILITY_IDS){
      const r=v.regions.find(item=>item.id==='facility-'+key)!;
      assert.ok(r.w>=44&&r.h>=44&&r.x>=0&&r.x+r.w<=width&&r.y>=top&&r.y+r.h<=height-bottom);
      for(const other of v.regions)if(other!==r){
        assert.ok(r.x+r.w<=other.x+.01||other.x+other.w<=r.x+.01||r.y+r.h<=other.y||other.y+other.h<=r.y,other.id);
      }
      tap(r.id);
      assert.equal(v.modal?.title,CITY_ABILITIES[key].name);
      assert.equal(v.modal?.body,CITY_ABILITIES[key].description);
      tap('modal-ok');assert.equal(v.modal,null);
    }
    assert.deepEqual(s.profile,before);
  });
}

test('shortest usable troop page clips offscreen buttons, scrolls the facilities into view and resets on resize',async()=>{
  const {v,draw,tap}=await guide(280,394,0,0);
  draw();
  assert.equal(v.regions.some(r=>r.id.startsWith('facility-')),false);
  v.down(1,130,250);v.move(1,130,110);v.up(1,130,110);draw();
  assert.equal(v.modal,null);
  assert.equal(v.regions.filter(r=>r.id.startsWith('facility-')).length,6);
  tap('facility-grain');assert.equal(v.modal?.title,CITY_ABILITIES.grain.name);v.escape();
  v.viewport={width:390,height:844,top:47,bottom:34};
  const labels=draw();assert.ok(labels.includes('铁卫营')&&labels.includes('粮仓'));
});
