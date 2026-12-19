import test from 'node:test';
import assert from 'node:assert/strict';
import {GameSession} from '../src/app/session.ts';
import {GameView} from '../src/render/game.ts';
import {observeFinale} from '../src/app/finale-review.ts';
import {newBattleReview,standingHighlight} from '../src/core/battle-review.ts';
import {resultHighlight,highlightProgress,drawVictoryHighlight} from '../src/render/result-highlight.ts';
import {createBattle} from '../src/core/battle.ts';
import type {BattleResult} from '../src/core/types.ts';
import {canvasRecorder} from './canvas-recorder.ts';
async function harness(width=375,height=812,top=59,bottom=34){
 const data=new Map<string,string>(),d=canvasRecorder();let fail=false;
 const s=new GameSession({storage:{async read(k){return data.get(k)??null;},async write(k,v){if(fail)throw Error('write failure');data.set(k,v);},async remove(k){data.delete(k);}},now:()=>1796263200000,random:()=>.3,notify:()=>{},events:()=>{}});
 await s.load();const v=new GameView(d.ctx,s);v.viewport={width,height,top,bottom};let clock=0;
 const draw=()=>{d.texts.length=0;v.draw(clock+=100);};
 const find=(id:string)=>{const r=v.regions.find(r=>r.id===id);assert.ok(r,`missing ${id}`);return r;};
 const tap=(id:string)=>{const r=find(id);v.down(1,r.x+r.w/2,r.y+r.h/2);v.up(1,r.x+r.w/2,r.y+r.h/2);draw();};
 const seek=(id:string)=>{for(let i=0;i<150&&!v.regions.some(r=>r.id===id);i++){v.wheel(16);draw();}return find(id);};
 return {s,v,d,data,draw,tap,seek,find,fail:()=>{fail=true;}};
}
async function idle(s:GameSession){for(let i=0;i<100&&s.busy;i++)await new Promise(r=>setImmediate(r));assert.equal(s.busy,0);}
for(const [width,height,top,bottom]of [[280,508,44,28],[320,568,20,16],[375,812,59,34],[430,932,59,34]]){
 test(`first session reaches L01 in one tap, ${width}`,async()=>{
  const h=await harness(width,height,top,bottom);h.draw();assert.equal(h.s.page,'home');assert.equal(h.v.modal,null);
  assert.ok(!h.v.regions.some(r=>r.id==='home-prepare'));assert.ok(!h.d.texts.some(t=>t.text.includes('周一清零')));
  const r=h.find('primary');assert.ok(r.y>=top!&&r.y+r.h<=height!-bottom!);h.tap('primary');await idle(h.s);h.draw();
  assert.equal(h.s.page,'battle');assert.equal(h.s.match!.battle.mapId,'L01');assert.equal(h.v.modal,null);assert.equal(h.s.match!.battle.awaitingFirstDispatch,true);
 });
 test(`preparation disclosure and fixed start obey safe areas, ${width}`,async()=>{
  const h=await harness(width,height,top,bottom);h.s.profile!.tutorialFirstWins=['L01'];h.s.page='prepare';h.draw();
  const before=JSON.stringify(h.s.profile),bytes=[...h.data],start={...h.find('start-arena')};
  assert.equal(start.label,'快速开始');assert.equal(h.s.matchDuration,180000);assert.ok(start.h>=56&&start.y+start.h<=height!-bottom!);
  assert.ok(!h.v.regions.some(r=>['map-mode','campaign-copy','prepare-card-supply'].includes(r.id)));
  h.seek('prepare-duration');h.tap('prepare-duration');assert.equal(h.s.matchDuration,180000);h.tap('prepare-duration-long');assert.equal(h.v.modal,null);assert.equal(h.s.matchDuration,240000);
  h.v.wheel(-10000);h.draw();  h.seek('prepare-options');h.tap('prepare-options');h.seek('campaign-copy');h.tap('campaign-advanced');const stale=h.find('campaign-import');
  h.tap('campaign-advanced');assert.ok(!h.v.regions.some(r=>r.id==='campaign-import'||r.id==='campaign-code'));
  stale.run();h.draw();assert.ok(!h.d.texts.some(t=>t.text.includes('未连接输入接口')));
  h.v.wheel(-10000);h.draw();h.seek('prepare-options');h.tap('prepare-options');
  assert.ok(!h.v.regions.some(r=>r.id==='prepare-rules'||r.id.startsWith('prepare-card-')));
  const end=h.find('start-arena');assert.deepEqual([end.x,end.y,end.w,end.h],[start.x,start.y,start.w,start.h]);
  assert.deepEqual([...h.data],bytes);assert.equal(JSON.stringify(h.s.profile),before);assert.equal(h.s.match,null);
 });
}
test('failed first-session save stays recoverable; pending rewards are not bypassed',async()=>{
 const h=await harness();h.draw();h.fail();h.tap('primary');await idle(h.s);assert.equal(h.s.page,'recovery');assert.equal(h.s.match,null);
 const j=await harness();j.s.profile!.choice={choiceId:'c',matchId:'m',kind:'passive',grantQuantity:1,candidateIds:['farming'],unlockSnapshot:['farming'],weekId:j.s.profile!.weekId,state:'pending',selected:null};j.draw();j.tap('primary');await idle(j.s);assert.equal(j.s.page,'result');assert.equal(j.s.match,null);
});
test('long modal scrolls while confirmation remains safe and cannot tap through',async()=>{
 const h=await harness(280,508,44,28);h.draw();let calls=0;h.v.modal={title:'军情说明',body:'同图挑战，城池与兵力以本局为准。'.repeat(20),label:'接受挑战',run:()=>{calls++;}};h.draw();
 const r=h.find('modal-confirm');assert.ok(r.y+r.h<=480&&r.y>=44);assert.deepEqual(h.v.regions.map(r=>r.id),['modal-cancel','modal-confirm']);
 h.v.down(1,120,210);h.v.move(1,120,90);h.v.up(1,120,90);h.draw();assert.equal(calls,0);assert.ok((h.v as any).modalScroll>0);h.tap('modal-confirm');assert.equal(calls,1);
});
function result():BattleResult{return {reason:'deadline',playerRank:1,independentWinner:'P',ranks:{P:1,E1:2,E2:3,E3:4},atMs:180000,stats:[{faction:'P',camps:4,troops:101,rank:1},{faction:'E1',camps:4,troops:100,rank:2},{faction:'E2',camps:1,troops:99,rank:3},{faction:'E3',camps:0,troops:0,rank:4}]};}
test('highlight uses exact final numbers, excludes ties and defeats, and never mutates results',()=>{
 const r=result(),before=JSON.stringify(r),g=resultHighlight(r,standingHighlight(r,false))!;assert.match(g.title,/兵力险胜/);assert.equal(g.rival.faction,'E1');
 const d=canvasRecorder();for(const t of [0,100,500,900,5000])drawVictoryHighlight(d.ctx,24,80,232,g,t,false);assert.equal(JSON.stringify(r),before);
 assert.ok(d.texts.some(t=>t.text==='总兵力  101 / 100'));assert.equal(highlightProgress(0,false),0);assert.equal(highlightProgress(900,false),1);assert.equal(highlightProgress(0,true),1);assert.equal(highlightProgress(-100,false),0);
 r.independentWinner=null;assert.equal(resultHighlight(r,standingHighlight(r,true)),null);r.independentWinner='E1';r.playerRank=2;assert.equal(resultHighlight(r,standingHighlight(r,true)),null);
 const normal=result();normal.stats[0]!.camps=5;assert.equal(resultHighlight(normal),null);assert.match(resultHighlight(normal,standingHighlight(normal,true))!.title,/逆势夺冠/);
 normal.stats=[];assert.equal(resultHighlight(normal,standingHighlight(normal,true)),null);
});
test('last-ten-second evidence is read-only, game-clock based, match scoped and resettable',()=>{
 const b=createBattle('A01',{id:'late',ruleRevision:'1.8',firstDragCompleted:true}),review=newBattleReview(b);b.deadlineMs=180000;
 b.camps.forEach(c=>{c.owner=null;c.garrison=0;});b.camps[0]!.owner='P';b.camps[0]!.garrison=20;b.camps[1]!.owner='E1';b.camps[1]!.garrison=30;
 b.gameMs=169999;observeFinale(b,review);b.camps[0]!.garrison=40;b.gameMs=170000;observeFinale(b,review);assert.equal(review.reversed,false,'earlier loss does not prove a late reversal');
 b.camps[0]!.garrison=20;b.gameMs=170001;observeFinale(b,review);b.camps[0]!.garrison=40;b.gameMs=179999;const before=JSON.stringify(b);observeFinale(b,review);assert.equal(review.reversed,true);assert.equal(JSON.stringify(b),before);
 b.camps[0]!.garrison=15;observeFinale(b,review);assert.equal(review.reversed,false);b.camps[0]!.garrison=50;observeFinale(b,review);assert.equal(review.reversed,true);
 assert.equal(newBattleReview(b).reversed,false);
});
test('a tie-break win surfaces the banner before pending rewards even on a report without a campaign code',async()=>{
 const h=await harness(),p=h.s.profile!;p.latestResult={matchId:'glory',highlight:{id:'tiebreak'},mapId:'A01',modeId:'arena-four',settledAt:1796263200000,settlementWeek:p.weekId,settlementKind:'natural',qualified:true,result:result(),rankDeltaRequested:30,rankDeltaApplied:30,rankPointsBefore:0,rankPointsAfter:30,highestRankPointsAfter:30,winsBefore:0,winsAfter:1,formalCompletedBefore:0,formalCompletedAfter:1,fixedChoices:['farming'],resultAcknowledged:false};
 p.choice={choiceId:'prize',matchId:'glory',kind:'passive',grantQuantity:1,candidateIds:['farming'],unlockSnapshot:['farming'],weekId:p.weekId,state:'pending',selected:null};
 h.s.page='result';const before=JSON.stringify(p);h.draw();assert.ok(h.d.texts.some(t=>t.text==='同城争锋 · 兵力险胜'));
 h.tap('result-rewards');assert.equal(h.s.page,'result');assert.ok(!h.v.regions.some(r=>r.id==='claim'));
 h.tap('choice-farming');assert.equal(h.find('claim').label,'领取并返回');assert.ok(!h.v.regions.some(r=>r.id==='result-atlas'));assert.equal(h.find('again').label,'领取【屯田积谷】并再战');
 assert.equal(JSON.stringify(p),before);
});
test('session observes the late reversal during real ticks and forgets transient evidence on reload',async()=>{
 const h=await harness();h.s.profile!.tutorialFirstWins=['L01'];h.s.profile!.firstDragCompleted=true;h.s.profile!.unlockedCardIds=['farming','logistics','fortification'];assert.equal(await h.s.startFormal(),true);let b=h.s.match!.battle;
 for(const c of b.camps)if(c.owner)c.garrison=c.owner==='P'?20:c.owner==='E1'?30:10;b.gameMs=b.deadlineMs!-9999;
 for(const f of b.factions)f.nextAiAtMs=b.deadlineMs!+1;
 h.s.tick(0);await idle(h.s);assert.equal(h.s.error,'');assert.equal(h.s.match!.review!.reversed,false);b=h.s.match!.battle;b.camps.find(c=>c.owner==='P')!.garrison=50;h.s.tick(0);await idle(h.s);assert.equal(h.s.error,'');assert.equal(h.s.match!.review!.reversed,true);
 await h.s.pause();await h.s.load();assert.equal(h.s.match!.review!.reversed,true);
});
