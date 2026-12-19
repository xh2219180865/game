import test from 'node:test';
import assert from 'node:assert/strict';
import {GameSession} from '../src/app/session.ts';
import {GameView} from '../src/render/game.ts';
import {CARD_IDS} from '../src/core/progress.ts';
import {encodeCampaign,parseCampaign} from '../src/core/campaign.ts';
import {weaponOf,weaponInterval} from '../src/core/city-abilities.ts';
import {canvasRecorder} from './canvas-recorder.ts';
import {passiveRewardPreview} from '../src/render/strategy-pages.ts';
async function idle(s:GameSession){for(let i=0;i<100&&s.busy;i++)await new Promise(r=>setImmediate(r));assert.equal(s.busy,0);}
async function harness(width:number,height:number){
  const data=new Map<string,string>(),d=canvasRecorder(),shares:{title:string;code?:string}[]=[],notices:string[]=[];
  const s=new GameSession({storage:{async read(k){return data.get(k)??null;},async write(k,v){data.set(k,v);},async remove(k){data.delete(k);}},now:()=>1796263200000,random:()=>.3,notify:m=>notices.push(m),events:()=>{}});
  await s.load();s.profile!.firstDragCompleted=true;s.profile!.tutorialFirstWins=['L01','L02','L03'];s.profile!.unlockedCardIds=[...CARD_IDS];
  const v=new GameView(d.ctx,s);v.viewport={width,height,top:44,bottom:34};v.sharing={async copy(){return 'copied';},async share(p){shares.push(p);return 'opened';},async requestCode(){return 'broken';}};
  const draw=()=>{d.texts.length=0;v.draw(1000);};
  const code=encodeCampaign({engagementVersion:1,tuningVersion:1,topology:{version:3,template:'radial',seed:101},durationMs:180000,aiVersion:2,difficulty:'beginner',passives:{farming:0,logistics:0,fortification:0},score:{atMs:150000,camps:5,troops:70,rank:1,won:true}});
  s.importCampaign(code);await s.startFormal();const b=s.match!.battle;b.hasPlayerDispatch=true;b.gameMs=179999;
  b.camps.forEach((c,i)=>{c.owner=i<4?'P':(['E1','E2','E3'] as const)[(i-4)%3]!;c.garrison=i<4?5:30;const w=weaponOf(b,c);c.nextShotAtMs=w?180000+weaponInterval(w,c.tier):null;});b.factions.forEach(f=>f.nextAiAtMs=180001);s.tick(1);await idle(s);draw();
  return {s,v,d,shares,notices,draw};
}
function seek(h:Awaited<ReturnType<typeof harness>>,id:string){
  for(let i=0;i<100;i++){h.draw();const r=h.v.regions.find(r=>r.id===id);if(r)return r;h.v.wheel(16);}
  assert.fail(`missing reachable ${id}`);
}
function scan(h:Awaited<ReturnType<typeof harness>>){
  h.v.wheel(-10000);const seen=new Set<string>();
  for(let i=0;i<100;i++){h.draw();for(const t of h.d.texts)if(t.visible)seen.add(t.text);h.v.wheel(16);}
  return [...seen].join('');
}
for(const [width,height]of [[280,508],[320,568],[375,812],[390,844],[430,932]])test(`compact report ${width}: safe primary action, reachable sharing and unchanged reward`,async()=>{
  const h=await harness(width!,height!);assert.equal(h.s.page,'result');assert.equal(h.s.profile!.choice!.state,'pending');
  assert.ok(!h.v.regions.some(r=>['result-share','result-challenge'].includes(r.id)));
  const ids=['result-rewards','result-details','result-home'],regions=ids.map(id=>seek(h,id));
  for(const r of regions){assert.ok(r.w>=44&&r.h>=44&&r.x>=0&&r.x+r.w<=width!&&r.y+r.h<=height!-34);for(const q of regions)if(q!==r)assert.ok(r.x+r.w<=q.x||q.x+q.w<=r.x||r.y+r.h<=q.y||q.y+q.h<=r.y,`${r.id} overlaps ${q.id}`);}
  const collapsed=scan(h);assert.match(collapsed,/以弱胜强/);assert.doesNotMatch(collapsed,/夺冠原因|各方战绩|本局施策贡献/);assert.ok(!collapsed.includes('排名规则'));assert.ok(!collapsed.includes('当前穿戴'));
  const before=JSON.stringify(h.s.profile);seek(h,'result-details').run();assert.equal(scan(h).split('夺冠原因').length-1,1);h.v.wheel(-10000);seek(h,'result-challenge').run();await new Promise(r=>setImmediate(r));
  assert.equal(h.shares.length,1);assert.equal(h.shares[0]!.code,h.s.profile!.latestResult!.campaignCode);assert.equal(JSON.stringify(h.s.profile),before);h.draw();assert.ok(h.d.texts.some(t=>t.text==='已打开分享，请自行选择好友'));
  seek(h,'result-rewards').run();assert.equal(h.s.page,'result');h.draw();assert.equal(h.s.profile!.choice!.state,'pending','sharing does not claim or discard rewards');
});
test('expanded comparison retains exact metrics and does not label a quicker defeat as a win',async()=>{
  const h=await harness(375,812);seek(h,'result-details').run();const text=scan(h);
  assert.match(text,/我方：03:00/);assert.match(text,/邀约：02:30/);assert.match(text,/固定基础策阵，无周加成/);assert.ok(!text.includes('战胜好友'));
});
for(const reversal of [false,true])for(const reduced of [false,true])test(`390×844 comparison keeps earned merit above footer: reversal=${reversal}, reduced=${reduced}`,async()=>{
  const h=await harness(390,844),p=h.s.profile!,record=p.latestResult!,r=record.result!;
  p.settings.reducedMotion=reduced;record.highlight={id:'tiebreak'};r.stats[1]!.camps=r.stats[0]!.camps;r.stats[1]!.troops=r.stats[0]!.troops-1;
  record.review!.trailing=record.review!.reversed=reversal;record.highlight={id:reversal?'reversal':'tiebreak'};
  const before=JSON.stringify(p);h.draw();h.d.texts.length=0;h.v.draw(2000);
  const footer=844-34-128;
  for(const match of [reversal?'最后十秒 · 逆势夺冠':'同城争锋 · 兵力险胜',`军功 +${record.rankDeltaApplied}`]){
    const t=h.d.texts.find(t=>t.text===match);assert.ok(t?.visible,`${match} fully visible`);assert.ok(t.y+t.size/2<footer);
  }
  assert.ok(!h.d.texts.some(t=>t.text.startsWith('总兵力')));
  assert.ok(!h.d.texts.some(t=>t.text.includes('排名规则')||t.text.includes('夺冠原因')));
  seek(h,'result-details').run();const text=scan(h);assert.match(text,/总兵力/);assert.match(text,/结算当周 \d+ 胜/);assert.match(text,/邀约：02:30/);
  seek(h,'result-rewards').run();h.draw();assert.ok(h.d.texts.some(t=>t.text.startsWith('军功 +')&&t.visible));assert.equal(JSON.stringify(p),before);
});
test('narrow review distinguishes returning to the report from going directly to unclaimed cards',async()=>{
  const h=await harness(280,508),before=structuredClone(h.s.profile);
  const cards=()=>h.v.regions.filter(r=>r.id.startsWith('choice-'));
  assert.equal(cards().length,0);
  seek(h,'result-details').run();h.draw();h.v.wheel(10000);h.draw();h.v.escape();h.draw();
  assert.equal(cards().length,0);assert.ok(h.d.texts.some(t=>t.visible&&t.text.startsWith('军功 +')));
  seek(h,'result-details').run();h.draw();h.v.wheel(10000);h.draw();
  const stale=seek(h,'result-home');
  seek(h,'result-rewards').run();h.draw();stale.run();
  assert.equal(cards().length,h.s.profile!.choice!.candidateIds.length);
  assert.ok(cards().every(r=>r.h===110));assert.equal(h.v.selectedChoice,null);
  assert.equal(h.s.busy,0);assert.equal(h.s.page,'result');assert.deepEqual(h.s.profile,before);
});
test('narrow report can scroll every comparison, merit and standing above a fixed primary action',async()=>{
  const h=await harness(280,508),record=h.s.profile!.latestResult!,r=record.result!;h.s.profile!.settings.reducedMotion=true;
  record.highlight={id:'tiebreak'};r.stats[1]!.camps=r.stats[0]!.camps;r.stats[1]!.troops=r.stats[0]!.troops-1;h.draw();
  const primary={...seek(h,'result-rewards')},collapsed=scan(h);assert.match(collapsed,/同城争锋/);assert.match(collapsed,new RegExp(`军功 [＋+]${record.rankDeltaApplied}`));
  seek(h,'result-details').run();const expanded=scan(h);assert.match(expanded,/邀约：02:30/);for(const st of r.stats)assert.ok(expanded.includes(`${st.camps} 城 / ${st.troops} 兵`));
  assert.equal(seek(h,'result-rewards').y,primary.y);
});
test('collapsed challenge report shows the decisive margin and replays the invitation after claiming a reward',async()=>{
  const h=await harness(390,844),s=h.s,record=s.profile!.latestResult!;
  const firstCard=h.v.regions.find(r=>r.id.startsWith('choice-'))!;
  assert.ok(h.d.texts.some(t=>t.visible&&t.text.includes('好友')&&t.y<firstCard.y));
  assert.ok(h.d.texts.some(t=>t.visible&&t.text==='公平切磋'));
  assert.match(scan(h),/好友最佳 5 城 .*还差 1 城超越/);assert.doesNotMatch(scan(h),/惜败/);
  const before=structuredClone(s.profile),selected=s.profile!.choice!.candidateIds[0]!;
  seek(h,'choice-'+selected).run();h.draw();
  const again=seek(h,'again');assert.ok(!h.v.regions.some(r=>r.id==='result-atlas'));
  assert.equal(again.label,'领取【屯田积谷】并再战');
  assert.ok(again.h>=44&&again.x+again.w<=390&&again.w>=340);
  assert.equal(s.page,'result');assert.deepEqual(s.profile,before);
  again.run();again.run();await idle(s);
  assert.equal(s.profile!.choice!.selected,selected);assert.equal(s.profile!.choice!.state,'claimed');
  assert.equal(s.page,'battle');assert.notEqual(s.match!.battle.id,record.matchId);
  assert.equal(s.match!.battle.topology!.seed,101);assert.equal(s.match!.battle.gameMs,0);
  assert.equal(s.match!.challengeCode,record.challengeCode);
  assert.equal(s.profile!.nextMatchSequence,before!.nextMatchSequence+1);
});
test('visible cards compare real gains in place without selecting or spending a reward',async()=>{
  const h=await harness(390,844),p=h.s.profile!,before=structuredClone(p);
  const ids=p.choice!.candidateIds,card='choice-'+ids[0];
  const y=seek(h,card).y,compare=seek(h,'result-rewards');
  assert.equal(compare.label,'先选一项兵法');compare.run();compare.run();h.draw();
  assert.equal(seek(h,card).y,y);assert.equal(seek(h,'result-rewards').label,'先选一项兵法');
  for(const id of ids){const gain=passiveRewardPreview(id,0,1).bonus;assert.ok(seek(h,'choice-'+id).label.includes(gain));
    assert.ok(h.d.texts.filter(t=>t.visible).map(t=>t.text).join(' ').includes(gain));}
  assert.equal(h.v.selectedChoice,null);assert.ok(!h.v.regions.some(r=>r.id==='again'||r.id==='claim'));
  seek(h,'result-rewards').run();h.draw();assert.equal(seek(h,card).y,y);
  assert.deepEqual(h.s.profile,before);
});
test('280px reward shortcut, selection and replay need only three taps, with a visible gain',async()=>{
  const h=await harness(280,508),s=h.s,id=s.profile!.choice!.candidateIds[0]!;
  // No unlock notices below the offer to provide extra scroll space.
  delete s.profile!.latestResult!.newCosmetics;delete s.profile!.latestResult!.newManeuvers;h.draw();
  const tap=(key:string)=>{
    const r=h.v.regions.find(r=>r.id===key);assert.ok(r&&r.h>=44,key);
    const x=r.x+r.w/2,y=r.y+r.h/2;h.v.down(1,x,y);h.v.up(1,x,y);h.draw();
  };
  assert.ok(h.v.regions.some(r=>r.label==='选择兵法'));
  tap('result-rewards');tap('choice-'+id);
  assert.ok(h.d.texts.some(t=>t.visible&&t.text===passiveRewardPreview(id,0,1).bonus));
  assert.ok(h.d.texts.some(t=>t.visible&&t.text.includes('到期')));
  assert.ok(h.v.regions.some(r=>r.id==='abandon-choice'&&r.h>=44));
  assert.equal(s.profile!.choice!.state,'pending');
  tap('again');await idle(s);assert.equal(s.page,'battle');assert.equal(s.profile!.choice!.selected,id);
});
test('deferring a reward preserves candidates and cancellation keeps the same choice until confirmed',async()=>{
  const h=await harness(390,844),s=h.s,choice=structuredClone(s.profile!.choice);
  seek(h,'result-home').run();await idle(s);assert.equal(s.page,'home');
  seek(h,'primary').run();seek(h,'abandon-choice').run();seek(h,'modal-cancel').run();h.draw();
  assert.deepEqual(s.profile!.choice,choice);assert.equal(s.page,'result');
  seek(h,'abandon-choice').run();seek(h,'modal-confirm').run();await idle(s);await s.load();
  assert.equal(s.profile!.choice!.state,'abandoned');assert.equal(s.page,'home');
});
test('a standalone reward cannot refresh without its matching report or replay a missing game',async()=>{
  const h=await harness(390,844),p=h.s.profile!;
  p.latestResult=null;p.choice!.candidateIds=['farming','logistics'];p.choice!.unlockSnapshot=[...CARD_IDS];
  const before=structuredClone(p);h.draw();
  assert.ok(h.d.texts.some(t=>t.visible&&t.text==='待领战赏'));
  assert.ok(!h.v.regions.some(r=>['refresh-choice','again','result-details'].includes(r.id)));
  assert.equal(seek(h,'claim').label,'领神速回首页');assert.deepEqual(p,before);
  seek(h,'claim').run();await idle(h.s);assert.equal(h.s.page,'home');
  assert.equal(h.s.profile!.choice!.selected,'logistics');assert.equal(h.s.profile!.passiveLevels.logistics,1);
});
test('Escape cancels the requested replay without consuming the pending reward or deferring a surprise restart',async()=>{
  const h=await harness(390,844),s=h.s,sequence=s.profile!.nextMatchSequence;
  seek(h,'choice-'+s.profile!.choice!.candidateIds[0]).run();h.draw();h.v.escape();await idle(s);
  assert.equal(s.page,'home');assert.equal(s.profile!.choice!.state,'pending');assert.equal(s.match,null);
  seek(h,'primary').run();seek(h,'claim').run();await idle(s);
  assert.equal(s.profile!.choice!.state,'claimed');assert.equal(s.page,'home');assert.equal(s.match,null);
  assert.equal(s.profile!.nextMatchSequence,sequence);
});
test('an invitation shared before play offers a replay without inventing an opponent score',async()=>{
  const h=await harness(390,844),record=h.s.profile!.latestResult!;
  record.challengeCode=encodeCampaign({...parseCampaign(record.challengeCode)!,score:undefined});
  seek(h,'choice-'+h.s.profile!.choice!.candidateIds[0]).run();
  assert.equal(seek(h,'again').label,'领取【屯田积谷】并再战');
  assert.ok(!h.d.texts.some(t=>t.text==='公平切磋'));
  seek(h,'result-details').run();
  assert.doesNotMatch(scan(h),/邀约：|同图战绩对照/);
});
