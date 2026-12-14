import test from 'node:test';
import assert from 'node:assert/strict';
import { GameSession } from '../src/app/session.ts';
import { isDecisive } from '../src/core/pace.ts';
import { validateBattle } from '../src/app/validation.ts';
import { GameView } from '../src/render/game.ts';
import { canvasRecorder } from './canvas-recorder.ts';
import { drawFieldHeader } from '../src/render/battlefield-ui.ts';
import { resultExplanation } from '../src/render/battle-presentation.ts';
async function setup(){
  const data=new Map<string,string>(),messages:string[]=[];let fail=false;
  const options={storage:{async read(k:string){return data.get(k)??null;},async write(k:string,v:string){if(fail)throw Error('write blocked');data.set(k,v);},async remove(k:string){data.delete(k);}},now:()=>1796263200000,random:()=>.3,notify:(s:string)=>messages.push(s),events:()=>{}};
  const s=new GameSession(options);await s.load();s.profile!.firstDragCompleted=true;s.profile!.tutorialFirstWins=['L01'];s.profile!.unlockedCardIds=['farming','logistics','fortification'];return{s,options,messages,fail:()=>{fail=true;}};
}
async function idle(s:GameSession){for(let i=0;i<100&&s.busy;i++)await new Promise(r=>setImmediate(r));assert.equal(s.busy,0);}
for(const duration of [180000,240000] as const)test(`formal ${duration}: snapshots duration and AI, rejects changes during match and restores exact phase`,async()=>{
  const h=await setup(),s=h.s;assert.equal(s.matchDuration,180000);s.selectDuration(170000 as never);assert.equal(s.matchDuration,180000);s.selectDuration(duration);assert.ok(await s.startFormal());
  const b=s.match!.battle;assert.equal(b.deadlineMs,duration);assert.deepEqual(b.pace,{version:1,durationMs:duration});assert.deepEqual(b.ai,{version:2,difficulty:'beginner'});s.selectDuration(duration===180000?240000:180000);assert.equal(s.matchDuration,duration);
  b.gameMs=duration*.75-1;for(const f of b.factions)f.nextAiAtMs=duration+1;await s.pause();const snapshot=structuredClone(s.match!.battle);
  const restored=new GameSession(h.options);await restored.load();assert.equal(restored.matchDuration,duration);assert.deepEqual(restored.match!.battle,snapshot);restored.tick(250);assert.deepEqual(restored.match!.battle,snapshot);
  await restored.resume();restored.tick(1);await idle(restored);assert.equal(isDecisive(restored.match!.battle),true);assert.equal(restored.match!.battle.gameMs,duration*.75);validateBattle(restored.match!.battle);
});
test('failed save cannot create a fast match or overwrite the chosen duration',async()=>{
  const h=await setup();h.s.selectDuration(240000);h.fail();assert.equal(await h.s.startFormal(),false);assert.equal(h.s.match,null);assert.equal(h.s.matchDuration,240000);assert.ok(h.s.error);
});
test('30-second notice follows actual deadline, emits once and excludes tutorials',async()=>{
  const h=await setup();assert.ok(await h.s.startFormal());const b=h.s.match!.battle;b.gameMs=149999;for(const f of b.factions)f.nextAiAtMs=180001;
  h.s.tick(1);await idle(h.s);h.s.tick(250);await idle(h.s);assert.equal(h.messages.filter(m=>m.includes('还剩 30 秒')).length,1);
  const lesson=await setup();assert.ok(await lesson.s.start('L01'));assert.equal(lesson.s.match!.battle.pace,undefined);assert.equal(lesson.s.match!.battle.ai,undefined);assert.equal(lesson.s.match!.battle.deadlineMs,null);assert.equal(lesson.messages.length,0);
});
for(const width of [280,375,430])test(`UI ${width}: duration selector and phase banner are truthful, unclipped and read-only`,async()=>{
  const h=await setup(),d=canvasRecorder(),v=new GameView(d.ctx,h.s);v.viewport={width,height:width===280?508:width===375?812:932,top:44,bottom:28};h.s.page='prepare';v.draw(0);v.regions.find(r=>r.id==='prepare-options')!.run();v.draw(1);
  // Scroll the existing settings panel until the duration control is visible.
  for(let i=0;i<8&&!v.regions.some(r=>r.id==='prepare-duration');i++){v.wheel(120);v.draw(i+1);}
  const r=v.regions.find(r=>r.id==='prepare-duration');assert.ok(r);r.run();v.draw(10);assert.equal(h.s.matchDuration,240000);
  h.s.selectDuration(180000);await h.s.startFormal();const b=h.s.match!.battle;b.gameMs=134999;v.draw(19);b.gameMs=135000;for(const f of b.factions)f.nextAiAtMs=180001;
  let bannerAlpha=0;const fill=d.ctx.fillText.bind(d.ctx);d.ctx.fillText=(text,x,y)=>{if(text.includes('决战时刻'))bannerAlpha=d.ctx.globalAlpha;fill(text,x,y);};
  const before=JSON.stringify(b);d.texts.length=0;v.draw(20);assert.ok(bannerAlpha>0,'entry frame must visibly paint the banner');const text=d.texts.find(t=>t.text.includes('决战时刻'));assert.ok(text);assert.ok(text.left>=12&&text.right<=width-12);assert.equal(JSON.stringify(b),before);assert.ok(d.texts.some(t=>t.text==='00:45'));
  b.gameMs=180000;b.status='finished';b.result={reason:'deadline',playerRank:1,independentWinner:'P',ranks:{P:1},stats:[],atMs:180000};assert.ok(resultExplanation(b.result).startsWith('三分钟截止'));
});
test('reduced-motion decisive clock remains static and preserves canvas state',()=>{
  const d=canvasRecorder();drawFieldHeader(d.ctx,280,44,'00:45','','',false,[],false,{clock:135000,reduced:true});assert.equal(d.depth(),0);assert.ok(d.texts.some(t=>t.text==='00:45'));
});

for(const map of ['L01','L02','L03'] as const)test(`lesson ${map}: header shows lesson instead of an unlimited timer`,async()=>{
  const {s}=await setup();assert.ok(await s.start(map,true));
  const d=canvasRecorder(),v=new GameView(d.ctx,s);v.viewport={width:280,height:508,top:44,bottom:28};
  for(const elapsed of [0,1000]){s.match!.battle.gameMs=elapsed;const before=JSON.stringify(s.match!.battle);d.texts.length=0;v.draw(elapsed);
    assert.ok(d.texts.some(t=>t.text===`练兵 · 第 ${Number(map.slice(1))} 课`&&t.visible));assert.ok(!d.texts.some(t=>/^00:0[01]$/.test(t.text)));assert.equal(JSON.stringify(s.match!.battle),before);
  }
});
