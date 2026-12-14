import test from 'node:test';
import assert from 'node:assert/strict';
import {GameSession} from '../src/app/session.ts';
import {GameView} from '../src/render/game.ts';
import {applyBattleAction} from '../src/core/battle.ts';
import {weaponOf,weaponInterval} from '../src/core/city-abilities.ts';
import {MAPS} from '../src/core/maps.ts';
import {canvasRecorder} from './canvas-recorder.ts';
async function idle(s:GameSession){for(let i=0;i<100;i++){await new Promise(r=>setImmediate(r));if(!s.busy)return;}assert.fail('session busy');}
async function harness(width=375,height=812){
 const data=new Map<string,string>();let fail=false;
 const s=new GameSession({storage:{async read(k){return data.get(k)??null;},async write(k,v){if(fail)throw Error('test write failed');data.set(k,v);},async remove(k){data.delete(k);}},now:()=>Date.parse('2026-12-03T12:00:00+08:00'),random:()=>.3,notify:()=>{},events:()=>{}});
 await s.load();const c=canvasRecorder(),v=new GameView(c.ctx,s);v.viewport={width,height,top:48,bottom:12};let frame=0;
 const draw=()=>{c.texts.length=0;v.draw(++frame*250);};
 const find=(id:string)=>{const r=v.regions.find(r=>r.id===id);assert.ok(r,`missing ${id}`);return r;};
 const tap=(id:string)=>{const r=find(id);v.down(1,r.x+r.w/2,r.y+r.h/2);draw();v.up(1,r.x+r.w/2,r.y+r.h/2);};
 const win=async()=>{const b=s.match!.battle;b.awaitingFirstDispatch=false;b.hasPlayerDispatch=true;s.profile!.firstDragCompleted=true;
 const target=b.camps.find(c=>c.owner==='E')!;for(const c of b.camps){if(c!==target)c.owner='P';c.garrison=c===target?0:40;const weapon=weaponOf(b,c);c.nextShotAtMs=weapon&&c.owner?b.gameMs+weaponInterval(weapon,c.tier):null;}
 const route=MAPS[b.mapId].roads.find(r=>r.includes(target.id))!;const source=route.find(id=>id!==target.id)!;
 assert.ok(applyBattleAction(b,{kind:'dispatch',faction:'P',sequence:100,sourceId:source,targetId:target.id}).ok);
 for(let i=0;i<100&&s.page==='battle';i++){s.tick(250);await idle(s);}draw();assert.equal(s.page,'result',s.error);};
 return {s,v,c,draw,find,tap,win,fail:()=>{fail=true;}};
}
for(const [w,h] of [[320,568],[375,812],[430,932]])test(`tutorial sequence and report ${w}`,async()=>{
 const t=await harness(w,h);await t.s.start('L01');await t.win();
 t.tap('result-details');t.draw();assert.equal(t.find('result-details').label,'返回战报 ‹');
 t.tap('result-details');t.draw();
 for(const next of ['L02','L03'] as const){assert.equal(t.find('again').label,'继续下一课');t.tap('again');await idle(t.s);t.draw();assert.equal(t.s.page,'battle');assert.equal(t.s.match!.battle.mapId,next);await t.win();}
 t.tap('again');await idle(t.s);assert.equal(t.s.page,'prepare');assert.equal(t.s.match,null);
});
test('failed acknowledgement keeps the saved lesson result and cannot start the next lesson',async()=>{
 const t=await harness();await t.s.start('L01');await t.win();const id=t.s.profile!.latestResult!.matchId;t.fail();t.tap('again');await idle(t.s);
 assert.ok(t.s.error);assert.equal(t.s.profile!.latestResult!.matchId,id);assert.equal(t.s.profile!.latestResult!.resultAcknowledged,false);assert.equal(t.s.match,null);
});
test('locked lesson is rejected and a double continuation starts only one next lesson',async()=>{
 const t=await harness();assert.equal(await t.s.start('L03'),false);assert.equal(t.s.match,null);
 await t.s.start('L01');await t.win();const sequence=t.s.profile!.nextMatchSequence;const button=t.find('again');button.run();button.run();await idle(t.s);
 assert.equal(t.s.match!.battle.mapId,'L02');assert.equal(t.s.profile!.nextMatchSequence,sequence+1);assert.equal(t.s.temporary,null);
});
test('temporary practice replays without advancing or replacing saved progress',async()=>{
 const t=await harness();await t.s.start('L01',true);await t.win();const wins=[...t.s.profile!.tutorialFirstWins];t.tap('again');await idle(t.s);
 assert.equal(t.s.temporary!.battle.mapId,'L01');assert.deepEqual(t.s.profile!.tutorialFirstWins,wins);
});
test('teaching defeat retries the same lesson without unlocking the next',async()=>{
 const t=await harness();await t.s.start('L01');const b=t.s.match!.battle;b.awaitingFirstDispatch=false;t.s.profile!.firstDragCompleted=true;
 const target=b.camps.find(c=>c.owner==='P')!;target.garrison=0;const source=b.camps.find(c=>c.id==='L01-N1')!;source.owner='E';source.garrison=40;
 assert.ok(applyBattleAction(b,{kind:'dispatch',faction:'E',sequence:1,sourceId:source.id,targetId:target.id}).ok);
 for(let i=0;i<100&&t.s.page==='battle';i++){t.s.tick(250);await idle(t.s);}t.draw();assert.equal(t.find('again').label,'重试本关');t.tap('again');await idle(t.s);
 assert.equal(t.s.match!.battle.mapId,'L01');assert.deepEqual(t.s.profile!.tutorialFirstWins,[]);
});
for(const [width,height] of [[320,568],[375,812],[430,932]])test(`prepare rules and map selection ${width}`,async()=>{
 const t=await harness(width,height);t.s.profile!.tutorialFirstWins=['L01'];t.s.profile!.conquest!.inherited=2;t.s.page='prepare';t.draw();const before=JSON.stringify(t.s.profile);
 const seek=(id:string)=>{t.v.wheel(-10000);t.draw();for(let i=0;i<150;i++){if(t.v.regions.some(r=>r.id===id))return;t.v.wheel(12);t.draw();}assert.fail(`missing ${id}`);};
 seek('prepare-options');t.tap('prepare-options');t.draw();seek('map-mode');
 assert.equal(t.find('map-mode').label,'固定阵型 · 切换');t.tap('map-mode');t.draw();assert.equal(t.s.mapMode,'random');
 const seed=t.s.nextTopology.seed;seek('map-reroll');t.tap('map-reroll');t.draw();assert.notEqual(t.s.nextTopology.seed,seed);seek('map-pass');t.tap('map-pass');t.draw();assert.equal(t.s.selectedTemplate,'pass');
 seek('map-mode');t.tap('map-mode');t.draw();assert.equal(t.s.mapMode,'preset');
 assert.ok(!t.v.regions.some(r=>r.id==='prepare-rules'||r.id.startsWith('prepare-card-')));assert.equal(JSON.stringify(t.s.profile),before);
});

for(const fail of [false,true])test('first lesson offers direct formal play and waits for saved acknowledgement, fail='+fail,async()=>{
  const h=await harness(390,844);await h.s.start('L01');await h.win();
  const record=h.s.profile!.latestResult!,next=h.s.profile!.nextMatchSequence;
  assert.ok(h.c.texts.some(t=>t.text.includes('已解锁正式对战')));
  assert.equal(h.find('again').label,'继续下一课');
  const start=h.find('start-formal');assert.equal(start.label,'开始正式对战');
  if(fail)h.fail();
  start.run();start.run();await idle(h.s);
  assert.equal(h.s.profile!.latestResult!.matchId,record.matchId);
  assert.equal(h.s.profile!.latestResult!.resultAcknowledged,!fail);
  if(fail){assert.equal(h.s.page,'recovery');assert.equal(h.s.match,null);return;}
  assert.equal(h.s.page,'battle');assert.equal(h.s.match!.modeId,'arena-four');
  assert.equal(h.s.profile!.nextMatchSequence,next+1);
});
