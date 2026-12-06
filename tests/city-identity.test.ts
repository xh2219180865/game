import test from 'node:test';
import assert from 'node:assert/strict';
import { neighbors } from '../src/core/maps.ts';
import { createBattle, applyBattleAction } from '../src/core/battle.ts';
import { drawBattleBuilding, drawIdentityGlyph, visibleWeaponRange, isStrategicCity, plaqueAbilityPoint } from '../src/render/city-identity.ts';
import { drawCityAbilityBadge } from '../src/render/city-abilities.ts';
import { canvasRecorder } from './canvas-recorder.ts';
import { GameSession } from '../src/app/session.ts';
import { GameView } from '../src/render/game.ts';
import { freshProfile } from '../src/core/progress.ts';

test('ability glyphs are distinct, text-free, bounded canvas state',()=>{
  const shapes=[];
  for(const kind of ['tower','stone','wood','fire','drum','grain'] as const){
    const d=canvasRecorder(),calls:unknown[]=[];
    for(const op of ['lineTo','moveTo','arc','ellipse','strokeRect','quadraticCurveTo']){const c=d.ctx as unknown as Record<string,unknown>;c[op]=(...a:unknown[])=>calls.push([op,...a]);}
    drawIdentityGlyph(d.ctx,kind);assert.equal(d.depth(),0);assert.equal(d.texts.length,0);shapes.push(JSON.stringify(calls));
  }
  assert.equal(new Set(shapes).size,6);
  const d=canvasRecorder();drawCityAbilityBadge(d.ctx,{x:20,y:20},'tower',true);assert.equal(d.texts.length,0);assert.equal(d.depth(),0);
});
test('v1.8 guard court never draws a tower aiming shaft, legacy tower retains it',()=>{
  const b=createBattle('A01',{id:'identity',ruleRevision:'1.8'}),camp={...b.camps[0]!,type:'fort' as const};
  function draw(v18:boolean,aim:number){const d=canvasRecorder(),lines:unknown[]=[];d.ctx.lineTo=(...a)=>{lines.push(a);};drawBattleBuilding(d.ctx,100,100,28,camp,v18,aim);assert.equal(d.depth(),0);return lines;}
  assert.deepEqual(draw(true,0),draw(true,Math.PI));assert.notDeepEqual(draw(false,0),draw(false,Math.PI));
});
test('range follows actual weapon, suppression, ownership and proximity; no range for wood guard',()=>{
  const b=createBattle('A01',{id:'range',ruleRevision:'1.8'}),c=b.camps.find(c=>c.owner==='P')!;c.type='fort';c.ability='wood';
  assert.equal(visibleWeaponRange(b,c,true),null);
  for(const [kind,radius] of [['tower',120],['stone',105],['fire',82]] as const){c.ability=kind;assert.equal(visibleWeaponRange(b,c,true),radius);assert.equal(visibleWeaponRange(b,c,false),null);}
  const enemy=b.camps.find(c=>c.owner==='E1')!;applyBattleAction(b,{kind:'dispatch',faction:'E1',sequence:1,sourceId:enemy.id,targetId:neighbors(b,enemy.id)[0]!});
  // Place one existing enemy army at a boundary; this is a display-only fixture.
  const a=b.armies[0];assert.ok(a);a.from={x:c.x+78,y:c.y};a.to={x:a.from.x+1,y:a.from.y};c.ability='fire';
  assert.equal(visibleWeaponRange(b,c,false),82);c.feintUntil=1;assert.equal(visibleWeaponRange(b,c,false),null);assert.equal(visibleWeaponRange(b,c,true),82);
  c.feintUntil=0;c.owner=null;assert.equal(visibleWeaponRange(b,c,false),null);
});
for(const map of ['A01','A02','A03','L01','L02','L03'] as const)for(const width of [280,375,430])for(const version of (map.startsWith('A')?[1,3]:[1]) as (1|3)[])test(`${map}/${width}/v${version}: renders compact plaques without changing rules or overlapping counts`,()=>{
  const b=createBattle(map,{id:'identity',ruleRevision:map.startsWith('A')?'1.8':'1.6',firstDragCompleted:true,...(map.startsWith('A')?{topology:{version,template:map==='A01'?'radial' as const:map==='A02'?'pass' as const:'poisson' as const,seed:101}}:{})});
  if(version===3)for(const c of b.camps)c.garrison=140;
  const d=canvasRecorder(),s=new GameSession({storage:{async read(){return null;},async write(){},async remove(){}},now:()=>0,random:()=>.3,notify:()=>{},events:()=>{}});s.profile=freshProfile(0,'identity');s.profile.activeMatch={battle:b,modeId:map.startsWith('A')?'arena-four':'tutorial',rankedCommitment:map.startsWith('A'),realStartedAt:0,startWeekId:s.profile.weekId} as NonNullable<typeof s.profile.activeMatch>;s.page='battle';
  const v=new GameView(d.ctx,s);v.viewport={width,height:width===280?508:width===375?812:932,top:44,bottom:24};const before=JSON.stringify(b);v.draw(0);assert.equal(JSON.stringify(b),before);assert.equal(d.depth(),0);
  const badge=(v as unknown as {campBadge(c:typeof b.camps[number]):{x:number;y:number;width:number}}).campBadge.bind(v);
  const slots=b.camps.map(c=>plaqueAbilityPoint(badge(c)));
  assert.equal(v.regions.filter(r=>r.id.startsWith('ability-')).length,b.camps.filter(c=>c.ability).length);
  for(const [i,p]of slots.entries()){
    const count=badge(b.camps[i]!);
    assert.ok(Math.abs(p.x-count.x-count.width/2+13.5)<1e-8);assert.equal(p.y,count.y);
    assert.ok(p.x>=3&&p.x<=width-3);
    const visual=(v as unknown as {campVisual(c:typeof b.camps[number]):{width:number}}).campVisual(b.camps[i]!);assert.ok(count.width<=visual.width);
    for(const q of slots.slice(i+1))assert.ok(Math.abs(p.x-q.x)>=26||Math.abs(p.y-q.y)>=26);
  }
  assert.equal(b.camps.filter(c=>isStrategicCity(b,c)).length,map==='A01'?1:0);
});
