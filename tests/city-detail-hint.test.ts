import {newBattleReview} from '../src/core/battle-review.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { GameView } from '../src/render/game.ts';
import { GameSession } from '../src/app/session.ts';
import { createBattle } from '../src/core/battle.ts';
import { freshProfile, CARD_IDS } from '../src/core/progress.ts';
import { canvasRecorder } from './canvas-recorder.ts';
import { CAMP_CONFIG } from '../src/core/config.ts';

function harness(){
  const d=canvasRecorder(),b=createBattle('A01',{id:'city-hints',ruleRevision:'1.8',firstDragCompleted:true,topology:{version:1,template:'radial',seed:101}});
  const storage=new Map<string,string>();
  const s=new GameSession({storage:{async read(k){return storage.get(k)??null;},async write(k,v){storage.set(k,v);},async remove(k){storage.delete(k);}},now:()=>1796263200000,random:()=>.3,notify:()=>{},events:()=>{}});
  s.profile=freshProfile(0,'city-hints');s.profile.activeMatch={battle:b,modeId:'arena-four',review:newBattleReview(b),rankedCommitment:true,realStartedAt:0,startWeekId:s.profile.weekId};s.page='battle';
  const v=new GameView(d.ctx,s);v.viewport={width:280,height:508,top:44,bottom:28};
  const draw=(t:number)=>{d.texts.length=0;v.draw(t);return d.texts.map(t=>t.text).join('');};draw(100);
  const tap=(id:string)=>{const r=v.regions.find(r=>r.id===`ability-${id}`)!;v.down(1,r.x+r.w/2,r.y+r.h/2);v.up(1,r.x+r.w/2,r.y+r.h/2);};
  return{v,s,b,d,draw,tap};
}
test('preset southern eight is infantry with stone, independent of ability; four troop bindings remain distinct',()=>{
  const {b}=harness(),c=b.camps.find(c=>c.id==='A01-N4')!;
  assert.deepEqual([c.garrison,c.type,c.ability],[8,'barracks','stone']);
  assert.deepEqual(Object.values(CAMP_CONFIG).map(c=>c.troop),['infantry','archer','cavalry','guard']);
  assert.equal(new Set(b.camps.map(c=>c.ability)).size,6);
});
test('city hints identify every ability, expire after 4000ms, refresh on another tap and never mutate battle',()=>{
  const h=harness(),before=JSON.stringify(h.b);
  for(const [ability,label]of [['tower','射程 120'],['stone','射程 135'],['wood','减少 20%'],['fire','射程 36'],['drum','提高 25%'],['grain','×1.3']]){
    const city=h.b.camps.find(c=>c.ability===ability)!;h.draw(100);h.tap(city.id);assert.ok(h.draw(101).includes(label));assert.ok(h.draw(4099).includes(label));assert.ok(!h.draw(4100).includes(label));
  }
  h.draw(3000);h.tap('A01-N4');assert.ok(h.draw(5000).includes('射程 135'));h.tap('A01-N2');assert.ok(h.draw(6000).includes('射程 36'));assert.ok(!h.draw(9000).includes('射程 36'));assert.equal(JSON.stringify(h.b),before);
});
test('invalid tap, cancelled touch and neutral drag never open a detail hint',()=>{
  const h=harness(),before=JSON.stringify(h.b),r=h.v.regions.find(r=>r.id==='ability-A01-N4')!;
  h.v.down(1,r.x+10,r.y+10);h.v.cancel();h.v.up(1,r.x+10,r.y+10);assert.ok(!h.draw(101).includes('射程 135'));
  h.v.down(2,r.x+10,r.y+10);h.v.up(2,r.x+21,r.y+10);assert.ok(!h.draw(102).includes('射程 135'));
  h.v.down(3,10,200);h.v.up(3,10,200);assert.equal(h.v.selected,null);assert.equal(JSON.stringify(h.b),before);
});
test('drag from troop emblem dispatches through normal session, without opening city hint',async()=>{
  const h=harness();await h.s.load();h.s.profile!.firstDragCompleted=true;h.s.profile!.tutorialFirstWins=['L01','L02','L03'];h.s.profile!.unlockedCardIds=[...CARD_IDS];assert.ok(await h.s.start('A01',false,{version:1,template:'radial',seed:101}));h.draw(100);
  const r=h.v.regions.find(r=>r.id==='ability-A01-P1')!,point=(h.v as unknown as {point(p:{x:number;y:number}):{x:number;y:number}}).point(h.b.camps.find(c=>c.id==='A01-N4')!);
  h.v.down(1,r.x+10,r.y+10);h.v.move(1,point.x,point.y);h.draw(101);h.v.up(1,point.x,point.y);
  for(let i=0;i<100&&h.s.busy;i++)await new Promise(r=>setImmediate(r));
  assert.equal(h.s.match!.battle.armies.length,1);assert.equal(h.v.selected,null);assert.ok(!h.draw(102).includes('射程 135'));
});

test('camp details separate troops from facilities and keep their scope without any loaded art',()=>{
  const h=harness();
  for(const [ability,scope] of [['tower','射程 120'],['stone','射程 135'],['fire','射程 36'],['wood','本城驻军'],['drum','本城出征'],['grain','本城自然产兵']] as const){
    const camp=h.b.camps.find(c=>c.ability===ability)!;
    const before=structuredClone(h.b);
    h.draw(100);h.tap(camp.id);const summary=h.draw(101);
    if(!camp.owner)assert.ok(summary.includes('占领后'),summary);
    assert.ok(summary.includes(scope),summary);
    assert.match(summary,/级驻军.*产速.*兵\/秒/);
    if(ability==='fire')assert.match(summary,/灼伤 15% · 减速 30%/);
    if(ability==='tower'||ability==='stone')assert.match(summary,/连射|范围溅射/);
    assert.deepEqual(h.b,before);h.v.escape();
  }
});

test('inactive range remains a preview and updates in place as fire ends and troops return',()=>{
  const h=harness(),camp=h.b.camps.find(c=>c.ability==='stone')!;
  Object.assign(camp,{owner:'E1',type:'fort',feintUntil:100,garrison:0,tier:3});
  h.draw(100);h.tap(camp.id);
  assert.match(h.draw(101),/投石车.*压制中.*射程 135/);
  assert.match(h.draw(102),/铁卫营 · 3级.*驻军.*产速.*投石车/);
  h.b.gameMs=100;
  assert.match(h.draw(103),/需驻军.*射程 135/);
  camp.garrison=1;
  const active=h.draw(104);
  assert.doesNotMatch(active,/需驻军|压制中/);assert.match(active,/射程 135 · 范围溅射/);
});

test('a camp without a facility has no fitting shortcut or invented range, tapping outside clears selection',()=>{
  const h=harness(),camp=h.b.camps.find(c=>c.ability==='tower')!;
  delete camp.ability;h.draw(100);
  assert.ok(!h.v.regions.some(r=>r.id==='ability-'+camp.id));
  const p=(h.v as unknown as {point(c:typeof camp):{x:number;y:number}}).point(camp);
  h.v.down(1,p.x,p.y);h.v.up(1,p.x,p.y);
  const summary=h.draw(101);assert.match(summary,/兵种特性/);assert.doesNotMatch(summary,/射程/);
  h.v.down(2,10,200);h.v.up(2,10,200);assert.equal(h.v.selected,null);
  assert.doesNotMatch(h.draw(102),/兵种特性/);
});

test('a short slip from empty ground onto the city edge is not a tap',()=>{
  const h=harness(),camp=h.b.camps.find(c=>c.ability==='tower')!;
  const probe=h.v as unknown as {point(c:typeof camp):{x:number;y:number};campAt(x:number,y:number):typeof camp|null};
  const {x,y}=probe.point(camp);
  let edge=x;
  while(edge<h.v.viewport.width&&probe.campAt(edge,y)===camp)edge++;
  assert.equal(probe.campAt(edge,y),null);
  h.v.down(1,edge,y);h.v.up(1,edge-1,y);
  assert.equal(h.v.selected,null);
  h.v.down(2,edge-1,y);h.v.up(2,edge-1,y);
  assert.equal(h.v.selected,camp.id);
});

test('short board keeps the selected summary above the front of every city',()=>{
  const h=harness();
  h.tap('A01-N5');h.draw(101);
  const title=h.d.texts.find(t=>t.text.includes('级'))!,detail=h.d.texts.find(t=>t.text.includes('射程'))!;
  assert.equal(detail.y-title.y,18);assert.ok(title.y>=h.v.viewport.top+55&&title.y<=h.v.viewport.top+91);
  assert.ok(detail.y+18<Math.min(...h.b.camps.map(c=>(h.v as any).point(c).y)));
});
