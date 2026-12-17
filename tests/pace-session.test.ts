import test from 'node:test';
import assert from 'node:assert/strict';
import { applyBattleAction } from '../src/core/battle.ts';
import { GameSession, type SessionOptions } from '../src/app/session.ts';
import { decisiveStart, isDecisive } from '../src/core/pace.ts';
import { validateBattle } from '../src/app/validation.ts';
import { GameView } from '../src/render/game.ts';
import { canvasRecorder } from './canvas-recorder.ts';
import { drawFieldHeader, finalMargin } from '../src/render/battlefield-ui.ts';
import { resultExplanation } from '../src/render/battle-presentation.ts';
async function setup(){
  const data=new Map<string,string>(),messages:string[]=[];let fail=false;
  const options:SessionOptions={storage:{async read(k:string){return data.get(k)??null;},async write(k:string,v:string){if(fail)throw Error('write blocked');data.set(k,v);},async remove(k:string){data.delete(k);}},now:()=>1796263200000,random:()=>.3,notify:(s:string)=>messages.push(s),events:()=>{}};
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
  const h=await setup(),d=canvasRecorder(),v=new GameView(d.ctx,h.s);v.viewport={width,height:width===280?508:width===375?812:932,top:44,bottom:28};h.s.page='prepare';v.draw(0);
  // Scroll the preparation page until the duration control is visible.
  for(let i=0;i<8&&!v.regions.some(r=>r.id==='prepare-duration');i++){v.wheel(120);v.draw(i+1);}
  const r=v.regions.find(r=>r.id==='prepare-duration');assert.ok(r);r.run();v.draw(10);assert.equal(h.s.matchDuration,180000);v.regions.find(item=>item.id==='modal-confirm')!.run();v.draw(11);assert.equal(h.s.matchDuration,240000);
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

for(const [width,duration,affix] of [[390,180000,undefined],[280,240000,undefined],[280,180000,'decisive'],[390,180000,'swift'],[280,180000,'strategy']] as const){
  test(`closing cues follow game time at ${width}, ${duration} ms, ${affix??'ordinary'}`,async()=>{
    const {s}=await setup();s.selectDuration(duration);assert.ok(await s.startFormal());
    const b=s.match!.battle,d=canvasRecorder(),v=new GameView(d.ctx,s);
    v.viewport={width,height:width===280?508:844,top:44,bottom:28};
    if(affix)b.dailyAffix=affix;
    s.profile!.settings.reducedMotion=width===280;
    const blue=b.camps.find(c=>c.owner==='E1')!;blue.garrison=25;
    const frame=(left:number)=>{
      b.gameMs=duration-left;const before=structuredClone(b);d.texts.length=0;
      v.draw(b.gameMs);assert.deepEqual(b,before);assert.equal(d.depth(),0);
      const labels=d.texts.filter(t=>t.visible).map(t=>t.text);
      return {labels,size:d.texts.find(t=>/^\d\d:\d\d$/.test(t.text))!.size};
    };
    const start=decisiveStart(b)!;
    assert.equal(start,affix==='decisive'?duration/2:duration*.75);
    assert.equal(frame(duration-start+1).labels.includes('我落后 5 兵'),!affix,'main route compares equal cities before decisive time');
    assert.ok(frame(duration-start).labels.some(t=>t.startsWith('决战时刻')));
    assert.ok(!frame(30001).labels.includes('同城比兵'));
    const thirty=frame(30000);assert.ok(thirty.labels.includes('同城比兵')&&thirty.labels.includes('我落后 5 兵'));
    const normal=frame(10001),ten=frame(10000);
    assert.ok(ten.size>normal.size);assert.ok(ten.labels.includes('00:10'));
    assert.ok(frame(3001).labels.includes('城多者胜'));
    const three=frame(3000);assert.ok(three.size>ten.size);assert.ok(three.labels.includes('我落后 5 兵'));
    assert.ok(!three.labels.some(t=>/城多者胜|同城比兵|当前领先/.test(t)));
    b.camps.find(c=>c.owner==='E2')!.garrison=25;
    assert.ok(frame(2000).labels.includes('我落后 5 兵'),'opponents sharing first are still ahead');
    b.camps.find(c=>c.owner==='P')!.garrison=25;
    assert.ok(frame(1000).labels.includes('我方并列第一'));
    b.camps.find(c=>!c.owner)!.owner='P';
    v.notify('目标无效');const end=frame(1);
    assert.ok(end.labels.includes('我领先 1 城')&&end.labels.includes('目标无效'));
    assert.equal(v.regions.filter(r=>r.id.startsWith('card-')).length,6);
  });
}

for(const outcome of ['reversal','tie','loss','write failure'] as const){
  test(`last playable millisecond, frozen board and committed report: ${outcome}`,async()=>{
    const {s,options,fail}=await setup(),d=canvasRecorder(),v=new GameView(d.ctx,s);
    v.viewport={width:280,height:508,top:44,bottom:28};
    let results=0;options.events=events=>{results+=events.filter(e=>e.type==='result').length;v.events(events);};
    assert.ok(await s.startFormal());
    const b=s.match!.battle,own=b.camps.find(c=>c.owner==='P')!;
    b.gameMs=b.deadlineMs!-1;b.hasPlayerDispatch=true;
    for(const f of b.factions)f.nextAiAtMs=b.deadlineMs!+1;
    for(const c of b.camps)if(c.owner)c.garrison=c.owner==='P'?20:c.owner==='E1'?outcome==='tie'?20:25:15;
    s.tick(0);await idle(s);
    const draw=()=>{d.texts.length=0;v.draw(100);return d.texts.map(t=>t.text);};
    assert.ok(draw().includes('00:01'));
    if(outcome==='reversal'){
      assert.ok(await s.action({kind:'card',cardId:'supply',targetId:own.id}),s.error);
      assert.ok(draw().includes('我领先 5 兵'));
    }
    const card=v.regions.find(r=>r.id==='card-rampart')!;
    v.down(1,card.x+10,card.y+10);
    if(outcome==='write failure')fail();
    s.tick(1);s.tick(250);
    const frozen=draw(),margin=outcome==='tie'?'我方并列第一':outcome==='reversal'?'我领先 5 兵':'我落后 5 兵';
    assert.ok(frozen.includes(margin)&&frozen.some(t=>t.includes('保存中')));
    assert.equal(v.regions.length,0);assert.equal(v.card,null);assert.equal(results,0);
    v.up(1,card.x+10,card.y+10);
    await idle(s);s.tick(250);
    if(outcome==='write failure'){
      assert.equal(s.page,'recovery');assert.equal(results,0);assert.ok(!s.profile?.latestResult);return;
    }
    assert.equal(s.error,'');assert.equal(s.page,'result');assert.equal(results,1);
    const report=draw();
    assert.ok(report.some(t=>t.includes(outcome==='tie'?'并列第一':outcome==='loss'?'已进前二':'领先 5 兵')));
    assert.ok(report.includes('已开启 · 渡江争锋 · 三路渡河，浅滩慢行'));
    if(outcome==='reversal'){v.regions.find(r=>r.id==='result-details')!.run();assert.ok(draw().some(t=>t.includes('最后十秒 · 逆势夺冠')));}
    assert.equal(s.profile!.formalCompleted,1);
    assert.equal(s.profile!.qualifiedArenaWins,outcome==='reversal'?1:0);
    const saved=structuredClone(s.profile!.latestResult);
    await s.load();assert.deepEqual(s.profile!.latestResult,saved);assert.equal(results,1);
  });
}

test('early termination uses the last city instead of a projected deadline margin',async()=>{
  const {s}=await setup();assert.ok(await s.start('A01'));const b=s.match!.battle;
  for(const c of b.camps)if(c.owner==='E2'||c.owner==='E3')c.owner='P';
  for(const f of b.factions)if(f.id==='E2'||f.id==='E3'){f.eliminated=true;f.rank=3;}
  b.camps.find(c=>c.owner==='E1')!.owner='P';
  const last=b.camps.find(c=>c.id==='A01-N4')!;last.owner='E1';last.garrison=0;
  b.camps.find(c=>c.id==='A01-P1')!.garrison=50;
  assert.ok(await s.action({kind:'dispatch',sourceId:'A01-P1',targetId:last.id}),s.error);
  for(let n=0;n<40&&s.page==='battle';n++){s.tick(250);await idle(s);}
  assert.equal(s.page,'result');const r=s.profile!.latestResult!.result!;
  assert.equal(r.reason,'last-camp');assert.equal(finalMargin(r),'夺下末城');
  assert.equal(finalMargin({...r,stats:[]}),'');
});

test('final seconds keep the incoming warning and report elimination before the deadline',async()=>{
  const {s}=await setup();assert.ok(await s.start('A01'));
  const b=s.match!.battle,home=b.camps.find(c=>c.owner==='P')!,enemy=b.camps.find(c=>c.id==='A01-N4')!;
  for(const f of b.factions)f.nextAiAtMs=b.deadlineMs!+1;
  home.garrison=0;enemy.owner='E1';enemy.garrison=50;
  b.gameMs=b.deadlineMs!-5000;
  assert.ok(applyBattleAction(b,{kind:'dispatch',faction:'E1',sequence:1,sourceId:enemy.id,targetId:home.id}).ok);
  const arrival=b.armies[0]!.arrivalAtMs;
  assert.ok(arrival>b.deadlineMs!-3000&&arrival<b.deadlineMs!);
  const d=canvasRecorder(),v=new GameView(d.ctx,s);v.viewport={width:280,height:508,top:44,bottom:28};
  b.gameMs=arrival-1;v.draw(0);
  assert.ok(d.texts.some(t=>t.visible&&t.text==='末城受袭'));
  s.tick(1);await idle(s);assert.equal(s.error,'');assert.equal(s.page,'result');
  const r=s.profile!.latestResult!.result!;
  assert.equal(r.reason,'eliminated');assert.equal(r.atMs,arrival);
  assert.equal(finalMargin(r),'末城失守');
  d.texts.length=0;v.draw(1);assert.ok(d.texts.some(t=>t.visible&&t.text.includes('末城失守')));
});
