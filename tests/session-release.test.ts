import test from 'node:test';
import assert from 'node:assert/strict';
import {GameSession} from '../src/app/session.ts';
import {SLOT_KEYS} from '../src/app/storage.ts';
import {validateProfile} from '../src/app/validation.ts';
import {syncUnlocks} from '../src/core/progress.ts';
import {factionOf} from '../src/core/battle.ts';
import {campCapacity,CURRENT_RULES,emptyPassives} from '../src/core/config.ts';
import {MockAdService} from '../src/platform/ads.ts';
import {GameView} from '../src/render/game.ts';
import {canvasRecorder} from './canvas-recorder.ts';

const monday=Date.parse('2026-12-14T00:00:00+08:00');
async function setup(ready=true,rewardsEnabled=false){
  const slots=new Map<string,string>(),notices:string[]=[];
  let now=monday-1,problem:'read'|'write'|'reset'|null=null,gate:(()=>Promise<void>)|undefined;
  const make=()=>new GameSession({
    storage:{
      async read(k){if(problem==='read'&&k===SLOT_KEYS[0])throw Error('read');return slots.get(k)??null;},
      async write(k,v){if(gate)await gate();if(problem==='write')throw Error('storage full');slots.set(k,v);},
      async remove(k){if(problem==='reset'&&k===SLOT_KEYS[1])throw Error('reset');slots.delete(k);},
    },
    now:()=>now,random:()=>.2,notify:t=>notices.push(t),events(){},ads:new MockAdService(),rewardsEnabled,
  });
  const s=make();await s.load();
  if(ready){
    Object.assign(s.profile!,{tutorialFirstWins:['L01'],firstDragCompleted:true,tutorialLessons:['L01']});
    syncUnlocks(s.profile!);await s.setting('sound');
  }
  return {s,slots,notices,make,time(t:number){now=t;},fail(reason:typeof problem){problem=reason;},
    deferWrite(){
      const entered=Promise.withResolvers<void>(),release=Promise.withResolvers<void>();
      gate=()=>{gate=undefined;entered.resolve();return release.promise;};
      return {entered:entered.promise,release:()=>release.resolve()};
    }};
}
async function idle(s:GameSession){
  for(let i=0;s.busy&&i<100;i++)await new Promise(done=>setImmediate(done));
  assert.equal(s.busy,0);assert.equal(s.error,'');
}
// Freeze just the last millisecond so the real deadline, settlement and storage all run.
async function nearWin(s:GameSession){
  assert.ok(await s.startFormal());
  const b=s.match!.battle;
  b.gameMs=b.deadlineMs!-1;b.hasPlayerDispatch=true;
  for(const f of b.factions)f.nextAiAtMs=b.deadlineMs!+1;
  for(const c of b.camps){
    if(c.owner)c.garrison=c.owner==='P'?40:20;
    if(c.nextShotAtMs!==null)c.nextShotAtMs=b.deadlineMs!+1;
  }
  validateProfile(s.profile);
}

test('recovery distinguishes clock, read, write and integrity failures without editing saved bytes',async()=>{
  const h=await setup(),s=h.s,original=[...h.slots];
  h.time(monday-8*86400000);await s.load();
  assert.equal(s.recoveryKind,'clock');assert.match(s.recoveryMessage,/校准/);
  h.time(monday-1);h.fail('read');await s.load();
  assert.equal(s.recoveryKind,'read');assert.ok(s.backup);assert.match(s.recoveryMessage,/重新读取/);
  h.fail(null);await s.load();assert.equal(s.backup,null);
  h.fail('write');await s.setting('sound');
  assert.equal(s.recoveryKind,'write');assert.match(s.recoveryMessage,/空间/);assert.deepEqual([...h.slots],original);
  h.fail(null);h.slots.set(SLOT_KEYS[0],'{broken');await s.load();
  assert.equal(s.recoveryKind,'integrity');assert.match(s.recoveryMessage,/恢复备份/);
  assert.equal(h.slots.get(SLOT_KEYS[0]),'{broken');await s.recover();assert.equal(s.page,'home');
  h.fail('reset');await s.reset();
  assert.equal(s.recoveryKind,'reset');assert.match(s.recoveryMessage,/部分记录可能已清除/);
});

test('a queued suspension retains the write failure instead of reporting a damaged save',async()=>{
  const h=await setup(),s=h.s,before=[...h.slots];h.fail('write');
  const starting=s.startFormal(),hidden=s.suspend();
  assert.equal(await starting,false);await hidden;
  assert.equal(s.page,'recovery');assert.equal(s.recoveryKind,'write');
  assert.match(s.recoveryMessage,/空间/);assert.deepEqual([...h.slots],before);
});

test('older JS runtimes can validate a real save, preview a river, share and resume without hasOwn or at',async()=>{
  const h=await setup(),s=h.make(),own=Object.hasOwn,at=Array.prototype.at;
  try{
    Object.hasOwn=undefined as never;Array.prototype.at=undefined as never;
    await s.load();assert.equal(s.page,'home');
    s.page='prepare';s.selectMap('pass','random');s.selectDifficulty('normal');
    const d=canvasRecorder(),view=new GameView(d.ctx,s);
    view.viewport={width:390,height:844,top:93,bottom:34};view.draw(1000);
    assert.ok(view.regions.some(r=>r.id==='start-arena'));assert.equal(d.depth(),0);
    assert.ok(s.importCampaign(s.preparationCode()));assert.ok(await s.startFormal());
    await s.pause();await s.load();assert.equal(s.page,'pause');await s.resume();assert.equal(s.page,'battle');
    assert.ok(campCapacity({tier:1},{...CURRENT_RULES,passives:{...emptyPassives(),fortification:10}})>50);
    const bad=structuredClone(s.profile!);bad.medals=['constructor' as never];
    assert.throws(()=>validateProfile(bad),/勋章/);
  }finally{Object.hasOwn=own;Array.prototype.at=at;}
});

test('regular preparation and a new match agree across Monday even before a foreground tick',async()=>{
  const h=await setup(),s=h.s;s.profile!.passiveLevels.logistics=1;s.page='prepare';
  const levels=()=>factionOf(s.formalPreview,'P')!.passives.logistics;
  s.tick(16);assert.equal(levels(),1);h.time(monday);assert.equal(levels(),0);
  assert.ok(await s.startFormal());assert.equal(factionOf(s.match!.battle,'P')!.passives.logistics,0);
  assert.ok(h.notices.every(t=>!t.includes('本局兵法保留')));
  assert.equal(s.profile!.weekId,'2026-12-14');assert.equal(s.weekNotice,true);
});

test('foreground rollover expires visible rewards once and skips empty weekly notices',async()=>{
  const fresh=await setup(false);fresh.time(monday);fresh.s.tick(16);await idle(fresh.s);
  assert.equal(fresh.s.weekNotice,false);assert.equal(fresh.s.hasWeeklyActivity,false);
  const h=await setup(),s=h.s;await nearWin(s);s.tick(1);await idle(s);s.page='result';
  const id=s.profile!.choice!.candidateIds[0]!;
  s.tick(16);h.time(monday);s.tick(16);await idle(s);
  assert.equal(s.profile!.choice!.state,'expired');assert.equal(s.hasWeeklyActivity,true);
  const before=[...h.slots];await s.claim(id);
  for(let i=0;i<120;i++)s.tick(16);
  assert.deepEqual([...h.slots],before);assert.deepEqual(s.profile!.passiveLevels,emptyPassives());
});

test('leaving a temporary lesson via help restores the original pending reward',async()=>{
  const {s}=await setup();await nearWin(s);s.tick(1);await idle(s);await s.acknowledge();
  const won=s.profile!.latestResult!.matchId;
  assert.ok(await s.start('L01'));assert.ok(s.temporary);await s.pause();s.page='settings';s.openLessons();
  assert.equal(s.page,'atlas');assert.equal(s.temporary,null);s.page='home';s.primary();
  assert.equal(s.page,'result');assert.equal(s.profile!.choice!.matchId,won);
  await s.claim(s.profile!.choice!.candidateIds[0]!);assert.equal(s.page,'home');assert.equal(s.profile!.choice!.state,'claimed');
});

test('forfeiting a later game keeps a previous report without replaying bonuses or reopening the claim',async()=>{
  const h=await setup(true,true),s=h.s;await nearWin(s);s.tick(1);await idle(s);
  assert.equal(await s.watchReward('merit-double'),true);
  const id=s.profile!.choice!.candidateIds[0]!;await s.claim(id);
  const snapshot=structuredClone(s.profile!);assert.ok(await s.startFormal());await s.pause();
  await Promise.all([s.forfeit(),s.forfeit()]);assert.equal(s.error,'');
  const restored=h.make();await restored.load();
  assert.equal(restored.page,'home');assert.equal(restored.match,null);
  assert.deepEqual(restored.profile!.latestResult,snapshot.latestResult);
  assert.equal(await restored.watchReward('merit-double'),false);await restored.claim(id);
  assert.deepEqual(restored.profile!.choice,snapshot.choice);
  assert.deepEqual(restored.profile!.passiveLevels,snapshot.passiveLevels);
  assert.equal(restored.profile!.rankPoints,snapshot.rankPoints);validateProfile(restored.profile);
});

for(const fail of [false,true])test('suspension during a slow terminal save never produces an empty pause page, failure='+fail,async()=>{
  const h=await setup(),s=h.s;await nearWin(s);const deferred=h.deferWrite();s.tick(1);await deferred.entered;
  const hidden=s.suspend();if(fail)h.fail('write');deferred.release();await hidden;
  if(fail){assert.equal(s.page,'recovery');assert.equal(s.recoveryKind,'write');return;}
  await idle(s);assert.equal(s.page,'result');assert.equal(s.match,null);
  assert.equal(s.profile!.latestResult!.resultAcknowledged,false);
  const restored=h.make();await restored.load();assert.equal(restored.page,'result');
  assert.equal(restored.profile!.qualifiedArenaWins,1);
});

test('home daily shortcut previews only after the first lesson and cannot interrupt an active match',async()=>{
  const fresh=await setup(false);assert.equal(fresh.s.openDailyPreparation(),false);
  const h=await setup(),s=h.s,before=[...h.slots];
  assert.equal(s.openDailyPreparation(),true);assert.equal(s.page,'prepare');
  assert.ok(s.formalPreview.dailyAffix);assert.deepEqual([...h.slots],before);
  assert.ok(await s.startFormal());await s.pause('home');assert.equal(s.openDailyPreparation(),false);
  assert.equal(s.page,'home');s.primary();assert.equal(s.page,'pause');
});

function ui(s:GameSession,width=390,height=844,top=16,bottom=12){
  const d=canvasRecorder(),v=new GameView(d.ctx,s);v.viewport={width,height,top,bottom};
  let frame=0;
  const draw=()=>{d.texts.length=0;v.draw(++frame*250);assert.equal(d.depth(),0);};
  const shown=()=>d.texts.filter(t=>t.visible).map(t=>t.text).join('');
  const find=(id:string)=>{const r=v.regions.find(r=>r.id===id);assert.ok(r,'missing '+id);return r;};
  const click=(x:number,y:number)=>{v.down(7,x,y);v.up(7,x,y);draw();};
  const tap=(id:string)=>{const r=find(id);click(r.x+r.w/2,r.y+r.h/2);};
  const scroll=(dy:number)=>{v.wheel(dy);draw();};
  draw();return {v,d,draw,shown,find,click,tap,scroll};
}
test('home help opens without changing the return route, daily preview explains eligibility and the miniature is read-only',async()=>{
  const {s}=await setup(),h=ui(s),before=structuredClone(s.profile);
  h.tap('settings');h.tap('about');assert.equal(s.page,'settings');assert.match(h.shown(),/取消续派/);
  h.tap('about-rules');h.tap('about-section-0');assert.match(h.shown(),/快战最后 45 秒.*标准局最后 60 秒/);
  h.tap('back');assert.equal(s.page,'settings');h.tap('back');assert.equal(s.page,'home');h.tap('home-daily');h.tap('atlas-daily');
  assert.equal(s.mapMode,'daily');assert.doesNotMatch(h.shown(),/北京时间当日开局并结算/);
  h.tap('prepare-info');assert.match(h.v.modal!.body,/北京时间当日开局并结算/);h.tap('modal-confirm');
  h.tap('map-daily');const base=s.formalPreview.camps.find(c=>c.owner==='P')!;
  h.tap('preview-'+base.id);assert.match(h.v.modal!.title,/粮仓/);assert.match(h.v.modal!.body,/相邻/);
  assert.ok(!h.v.regions.some(r=>r.id==='start-arena'));h.tap('modal-confirm');
  h.tap('prepare-options');assert.match(h.shown(),/仅本次启动有效/);
  h.tap('prepare-options');assert.match(h.find('prepare-duration').label,/分钟/);
  assert.deepEqual(s.profile,before);
});

test('a clipped strategy row scrolls into full view before selection and ignores drags',async()=>{
  const {s}=await setup();s.page='prepare';s.profile!.passiveLevels.logistics=1;
  const h=ui(s,320,568),before=structuredClone(s.profile);
  const edge=h.find('prepare-deck').y-1;
  // Move the first card just above the bottom edge by varying the upper safe inset.
  h.v.viewport={width:320,height:568,top:42,bottom:12};h.draw();
  const title=h.d.texts.find(t=>t.text==='鸣鼓征兵')!;
  assert.ok(title.y<edge&&title.y+22>edge);
  assert.ok(!h.v.regions.some(r=>r.id==='equipped-mobilize'));
  h.click(title.x,title.y);
  const r=h.find('equipped-mobilize');
  assert.ok(r.h>=44&&r.y+r.h<=edge);assert.doesNotMatch(r.label,/已选/);
  h.tap('equipped-mobilize');assert.match(h.find('equipped-mobilize').label,/已选/);
  h.v.escape();h.draw();
  h.v.down(8,r.x+8,r.y+20);h.v.move(8,r.x+8,r.y-80);h.v.up(8,r.x+8,r.y-80);h.draw();
  assert.ok(!h.v.regions.some(r=>r.label.startsWith('已选')));assert.deepEqual(s.profile,before);
});

test('historical report keeps its date, sorted standings and current game instead of replaying the old map',async()=>{
  const {s}=await setup();await nearWin(s);s.tick(1);await idle(s);
  await s.claim(s.profile!.choice!.candidateIds[0]!);await s.startFormal();await s.pause('home');
  const r=s.profile!.latestResult!;
  r.result!.stats.reverse();
  const h=ui(s),before=structuredClone(s.profile);
  h.tap('mansion');h.tap('home-result');assert.match(h.shown(),/上局战报.*2026-12-13.*结算时/);
  h.tap('result-details');h.scroll(9999);assert.match(h.shown(),/结算当周/);
  const printed=h.d.texts.filter(t=>t.size===19&&/^\d$/.test(t.text)).map(t=>Number(t.text));
  assert.deepEqual(printed,r.result!.stats.map(st=>st.rank).sort());
  assert.ok(!h.v.regions.some(r=>r.id==='again'));h.tap('current-match');
  assert.equal(s.page,'pause');assert.deepEqual(s.profile,before);
});

test('a recoverable clock error offers rereading without an erasure action',async()=>{
  const h=await setup();h.time(monday-8*86400000);await h.s.load();
  const v=ui(h.s,320,568);assert.match(v.shown(),/校准/);v.find('retry-load');
  assert.ok(!v.v.regions.some(r=>r.id==='recovery-reset'));
});

test('a timed-out game can be kept after cancel or explicitly ended with a clear receipt',async()=>{
  const h=await setup(),s=h.s;await s.startFormal();await s.pause('home');
  h.time(monday+86400000);const v=ui(s);
  assert.match(v.find('primary').label,/超时/);v.tap('primary');assert.match(v.v.modal!.body,/不扣军功/);
  v.tap('modal-cancel');assert.ok(s.match);v.tap('primary');v.tap('modal-confirm');await idle(s);v.draw();
  assert.equal(s.match,null);v.tap('mansion');v.tap('home-result');assert.match(v.shown(),/本局已放弃，不扣军功/);
});
