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
 for(const next of ['L02','L03'] as const){assert.equal(t.find('again').label,'继续下一课');t.tap('again');await idle(t.s);t.draw();assert.equal(t.s.page,'battle');assert.equal(t.s.match!.battle.mapId,next);await t.win();}
 t.tap('again');await idle(t.s);assert.equal(t.s.page,'prepare');assert.equal(t.s.match,null);
});
test('failed acknowledgement keeps the saved lesson result and cannot start the next lesson',async()=>{
 const t=await harness();await t.s.start('L01');await t.win();const id=t.s.profile!.latestResult!.matchId;t.tap('result-details');t.draw();t.fail();t.tap('again');await idle(t.s);
 assert.ok(t.s.error);assert.equal(t.s.profile!.latestResult!.matchId,id);assert.equal(t.s.profile!.latestResult!.resultAcknowledged,false);assert.equal(t.s.match,null);
});
test('locked lesson is rejected and a double continuation starts only one next lesson',async()=>{
 const t=await harness();assert.equal(await t.s.start('L03'),false);assert.equal(t.s.match,null);
 await t.s.start('L01');await t.win();const sequence=t.s.profile!.nextMatchSequence;t.tap('result-details');t.draw();const button=t.find('again');button.run();button.run();await idle(t.s);
 assert.equal(t.s.match!.battle.mapId,'L02');assert.equal(t.s.profile!.nextMatchSequence,sequence+1);assert.equal(t.s.temporary,null);
});
test('temporary practice replays without advancing or replacing saved progress',async()=>{
 const t=await harness();await t.s.start('L01',true);await t.win();const wins=[...t.s.profile!.tutorialFirstWins];
 assert.ok(!t.v.regions.some(r=>r.id==='result-combo'||r.id==='start-formal'));
 t.tap('again');await idle(t.s);
 assert.equal(t.s.temporary!.battle.mapId,'L01');assert.deepEqual(t.s.profile!.tutorialFirstWins,wins);
});
test('teaching defeat retries the same lesson without unlocking the next',async()=>{
 const t=await harness();await t.s.start('L01');const b=t.s.match!.battle;b.awaitingFirstDispatch=false;t.s.profile!.firstDragCompleted=true;
 const target=b.camps.find(c=>c.owner==='P')!;target.garrison=0;const source=b.camps.find(c=>c.id==='L01-N1')!;source.owner='E';source.garrison=40;
 assert.ok(applyBattleAction(b,{kind:'dispatch',faction:'E',sequence:1,sourceId:source.id,targetId:target.id}).ok);
 for(let i=0;i<100&&t.s.page==='battle';i++){t.s.tick(250);await idle(t.s);}t.draw();
 assert.ok(!t.v.regions.some(r=>r.id==='result-combo'||r.id==='start-formal'));
 assert.equal(t.find('again').label,'重试本关');t.tap('again');await idle(t.s);
 assert.equal(t.s.match!.battle.mapId,'L01');assert.deepEqual(t.s.profile!.tutorialFirstWins,[]);
});

for(const [width,height] of [[390,844],[280,508]])test(`optional combo returns to the unacknowledged report at ${width}`,async()=>{
  const h=await harness(width,height);h.s.profile!.settings.reducedMotion=width===280;
  await h.s.start('L01');await h.win();
  const before=structuredClone(h.s.profile),stale=h.find('start-formal');
  assert.match(h.c.texts.filter(t=>t.visible).map(t=>t.text).join(''),/第一关 · 逐鹿中原派兵参战，结算进前二开启渡江争锋/);
  h.tap('result-details');h.draw();
  for(const back of ['escape','about-lessons','back']){
    assert.ok(h.find('result-combo').h>=44);
    h.tap('result-combo');h.draw();stale.run();await idle(h.s);
    assert.equal(h.find('about-lessons').label,'返回战报');
    assert.ok(!h.v.regions.some(r=>r.id==='start-formal'||r.id==='again'));
    const caption=()=>h.c.texts.filter(t=>t.visible).map(t=>t.text).join('');
    assert.match(caption(),/先用火攻/);
    h.tap('about-replay');h.draw();
    if(width===390){assert.match(caption(),/先用火攻/);for(let i=0;i<6;i++)h.draw();}
    assert.match(caption(),/再点急行/);
    if(back==='escape')h.v.escape();else h.tap(back);
    h.draw();assert.equal(h.s.page,'result');assert.deepEqual(h.s.profile,before);
  }
  h.tap('start-formal');await idle(h.s);
  const b=h.s.match!.battle,player=b.factions.find(f=>f.id==='P')!;
  assert.equal(b.mapId,'A01');assert.ok(player.orders!.equipped.includes('feint')&&player.orders!.equipped.includes('march'));
  assert.deepEqual(h.s.profile!.tutorialFirstWins,['L01']);
});

for(const opened of [2,3,4,5,6] as const)test(`replaying lesson one respects ${opened} already open stages`,async()=>{
  const h=await harness();await h.s.start('L01');await h.win();await h.s.acknowledge();
  h.s.profile!.conquest!.inherited=opened===2?2:3;
  if(opened>=4)h.s.profile!.conquest!.best.poisson={rank:1,won:true,camps:6,troops:160,atMs:180000};
  if(opened===6)h.s.profile!.conquest!.best.chibi={...h.s.profile!.conquest!.best.poisson!};
  if(opened>=5)h.s.profile!.conquest!.best.guandu={...h.s.profile!.conquest!.best.poisson!};
  await h.s.start('L01');await h.win();
  const labels=h.c.texts.filter(t=>t.visible).map(t=>t.text).join('');
  assert.doesNotMatch(labels,/开启渡江争锋/);
  assert.match(labels,opened===2?/渡江争锋派兵独胜，开启群雄连营/:opened===3?/群雄连营派兵独胜，开启官渡之战/:opened===4?/官渡之战派兵独胜，开启赤壁之战/:opened===5?/赤壁之战派兵独胜，开启虎牢关/:/主线关卡均已解锁/);
  h.tap('result-details');h.draw();h.tap('result-combo');h.draw();h.tap('about-lessons');h.draw();
  h.tap('again');await idle(h.s);assert.equal(h.s.match!.battle.mapId,'L02');
  assert.deepEqual(h.s.profile!.tutorialFirstWins,['L01']);
});
for(const [width,height] of [[320,568],[375,812],[430,932]])test(`prepare rules and map selection ${width}`,async()=>{
 const t=await harness(width,height);t.s.profile!.tutorialFirstWins=['L01'];t.s.profile!.conquest!.inherited=2;t.s.page='prepare';t.draw();const before=JSON.stringify(t.s.profile);
 const seek=(id:string)=>{t.v.wheel(-10000);t.draw();for(let i=0;i<150;i++){if(t.v.regions.some(r=>r.id===id))return;t.v.wheel(12);t.draw();}assert.fail(`missing ${id}`);};
 seek('prepare-challenges');t.tap('prepare-challenges');seek('atlas-random');
 t.tap('atlas-random');t.draw();assert.equal(t.s.mapMode,'random');
 const seed=t.s.nextTopology.seed;seek('map-reroll');t.tap('map-reroll');t.draw();assert.notEqual(t.s.nextTopology.seed,seed);seek('map-pass');t.tap('map-pass');t.draw();assert.equal(t.s.selectedTemplate,'pass');
 seek('prepare-atlas');t.tap('prepare-atlas');seek('atlas-radial');t.tap('atlas-radial');t.draw();assert.equal(t.s.mapMode,'random');seek('atlas-prepare');t.tap('atlas-prepare');t.draw();assert.equal(t.s.mapMode,'preset');
 assert.ok(!t.v.regions.some(r=>r.id==='prepare-rules'||r.id.startsWith('prepare-card-')));assert.equal(JSON.stringify(t.s.profile),before);
});

for(const fail of [false,true])test('first lesson offers direct formal play and waits for saved acknowledgement, fail='+fail,async()=>{
  const h=await harness(390,844);await h.s.start('L01');await h.win();
  const record=h.s.profile!.latestResult!,next=h.s.profile!.nextMatchSequence;
  assert.ok(h.c.texts.some(t=>t.text.includes('第一关 · 逐鹿中原')));
  assert.equal(h.find('result-details').label,'复盘与练兵 ›');
  assert.ok(!h.v.regions.some(r=>r.id==='again'||r.id==='result-combo'));
  const start=h.find('start-formal');assert.equal(start.label,'迎战 · 逐鹿中原');
  if(fail)h.fail();
  start.run();start.run();await idle(h.s);
  assert.equal(h.s.profile!.latestResult!.matchId,record.matchId);
  assert.equal(h.s.profile!.latestResult!.resultAcknowledged,!fail);
  if(fail){assert.equal(h.s.page,'recovery');assert.equal(h.s.match,null);return;}
  assert.equal(h.s.page,'battle');assert.equal(h.s.match!.modeId,'arena-four');
  assert.equal(h.s.profile!.nextMatchSequence,next+1);
});
