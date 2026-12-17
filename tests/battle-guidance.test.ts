import test from 'node:test';
import assert from 'node:assert/strict';
import {GameSession} from '../src/app/session.ts';
import {applyBattleAction,createBattle} from '../src/core/battle.ts';
import {advanceSimulation} from '../src/core/ai.ts';
import {CARD_IDS} from '../src/core/progress.ts';
import {DECISIVE_PRODUCTION,DECISIVE_SPEED} from '../src/core/pace.ts';
import type {BattleEvent,Camp} from '../src/core/types.ts';
import {GameView} from '../src/render/game.ts';
import {lessonCue,openingCue} from '../src/render/lesson-guidance.ts';
import {canvasRecorder} from './canvas-recorder.ts';

async function harness(played=true){
  const data=new Map<string,string>(),d=canvasRecorder(),events:BattleEvent[]=[];let now=1796356800000;
  const s=new GameSession({storage:{async read(k){return data.get(k)??null;},async write(k,v){data.set(k,v);},async remove(k){data.delete(k);}},
    now:()=>now,random:()=>.3,notify:message=>v.notify(message),events:batch=>{events.push(...batch);v.events(batch);}});
  const v=new GameView(d.ctx,s);v.viewport={width:390,height:844,top:44,bottom:28};
  await s.load();
  if(played){s.profile!.firstDragCompleted=true;s.profile!.tutorialFirstWins=['L01','L02','L03'];s.profile!.unlockedCardIds=[...CARD_IDS];}
  const draw=(now=s.match?.battle.gameMs??0)=>{d.texts.length=0;v.draw(now);assert.equal(d.depth(),0);return d.texts.filter(t=>t.visible).map(t=>t.text).join('');};
  const point=(camp:Camp)=>(v as unknown as {point(c:Camp):{x:number;y:number}}).point(camp);
  const find=(id:string)=>{const r=v.regions.find(r=>r.id===id);assert.ok(r,id);return r;};
  const tap=(id:string)=>{const r=find(id),x=r.x+r.w/2,y=r.y+r.h/2;v.down(1,x,y);v.up(1,x,y);draw();};
  const tapCity=(camp:Camp)=>{const {x,y}=point(camp);v.down(1,x,y);v.up(1,x,y);draw();};
  const idle=async()=>{for(let i=0;i<100&&s.busy;i++)await new Promise(resolve=>setImmediate(resolve));assert.equal(s.busy,0);};
  const follow=async()=>{
    const cue=lessonCue(s.match!.battle)!;assert.ok(cue);
    const text=draw();assert.ok(text.includes(cue.message.replaceAll('\n','')),text);
    if(cue.source&&cue.target){
      const a=point(cue.source),z=point(cue.target);
      v.down(1,a.x,a.y);v.move(1,z.x,z.y);v.up(1,z.x,z.y);
    }else if(cue.upgrade)tap(`upgrade-camp-${cue.upgrade.id}`);
    await idle();return cue.id;
  };
  const tick=async(ms:number)=>{for(let t=0;t<ms&&s.match;t+=250){s.tick(Math.min(250,ms-t));await idle();}};
  return {s,v,d,events,draw,point,find,tap,tapCity,idle,follow,tick,expire:()=>{now+=86400001;}};
}

for(const [width,height] of [[390,844],[280,508]] as const){
  async function firstCapture(top=44,bottom=28){
    const h=await harness(false),{s,v,point,draw,follow,tick}=h;
    v.viewport={width,height,top,bottom};s.profile!.settings.reducedMotion=width===280;
    assert.ok(await s.start('L01'));assert.equal(await follow(),'first');
    await tick(6000);draw();
    const camp=(id:string)=>s.match!.battle.camps.find(c=>c.id===id)!;
    assert.equal(camp('L01-N1').owner,'P');
    const home=point(camp('L01-P1')),mid=point(camp('L01-N1')),enemy=point(camp('L01-E1'));
    const hold=(start:number)=>{
      draw(start);v.down(1,home.x,home.y);v.move(1,mid.x,mid.y);
      assert.match(draw(start+219),/转接蓄力/);
      assert.match(draw(start+220),/中转已选/);
    };
    return {...h,mid,enemy,hold};
  }

  test(`first reinforcement at ${width}px keeps the eight-pixel drop margin after a relay hold`,async()=>{
    const {s,v,draw,mid,hold,idle,events}=await firstCapture();
    const probe=v as unknown as {campAt(x:number,y:number):Camp|null};
    let edge=mid.x;
    while(edge<width&&probe.campAt(edge+1,mid.y)?.id==='L01-N1')edge++;
    assert.equal(probe.campAt(edge+1,mid.y),null);
    hold(6000);v.move(1,edge+9,mid.y);
    assert.doesNotMatch(draw(6250),/仅援兵/);v.up(1,edge+9,mid.y);await idle();
    assert.equal(s.match!.battle.armies.length,0);
    hold(6300);v.move(1,edge+8,mid.y);
    assert.match(draw(6550),/仅援兵/);v.up(1,edge+8,mid.y);await idle();
    const armies=s.match!.battle.armies;
    assert.equal(armies.length,1);assert.equal(armies[0]!.targetId,'L01-N1');
    assert.equal(armies[0]!.relayTargetId,undefined);
    assert.equal(events.filter(e=>e.type==='dispatch'&&e.faction==='P').length,2);
  });

  test(`first lesson at ${width}px warns before releasing a duplicate relay and preserves the original`,async()=>{
    const {s,v,d,draw,enemy,hold,idle,follow,tick}=await firstCapture(16,12);
    assert.equal(await follow(),'expand');await tick(500);
    hold(6500);v.move(1,enemy.x,enemy.y);assert.match(draw(6750),/松手设?续派/);
    v.up(1,enemy.x,enemy.y);await idle();await tick(500);
    const queued=structuredClone(s.match!.battle);
    assert.equal(queued.armies.length,2);assert.equal(queued.armies[1]!.relayTargetId,'L01-E1');
    hold(7000);v.move(1,enemy.x,enemy.y);
    const warning=draw(7250);
    assert.doesNotMatch(warning,/松手设?续派/);assert.match(warning,/已有续派.*先取消/);
    const mark=d.texts.find(t=>t.text==='已设续派 ›')!;
    for(const t of d.texts.filter(t=>/已有续派|先取消|^到达 |^我方 .*秒到/.test(t.text))){
      assert.ok(t.left>=mark.x+30||t.right<=mark.x-30||Math.abs(t.y-mark.y)>=9+t.size/2,t.text);
    }
    v.up(1,enemy.x,enemy.y);await idle();assert.deepEqual(s.match!.battle,queued);
  });
}

for(const retry of [false,true])test(`first lesson includes the supply route and wins with one touch every five seconds, retry=${retry}`,async()=>{
  const h=await harness(false),{s,draw,follow,tick}=h;
  assert.ok(await s.start('L01'));
  if(retry){
    assert.equal(await follow(),'first');await s.pause();await s.forfeit();assert.ok(await s.start('L01'));
    assert.equal(s.match!.battle.awaitingFirstDispatch,false);
  }
  assert.match(draw(),/夺下蓝方末城/);assert.doesNotMatch(draw(),/城数优先|抢回/);
  const steps:string[]=[];
  for(let i=0;i<24&&s.match;i++){steps.push(await follow());await tick(5000);}
  assert.deepEqual(steps.slice(0,3),['first','march','expand']);assert.ok(steps.includes('attack'));
  assert.equal(s.profile!.latestResult!.result!.independentWinner,'P');
  assert.ok(s.profile!.latestResult!.result!.atMs<120000);assert.ok(s.profile!.tutorialFirstWins.includes('L01'));
  if(!retry){
    const player=h.events.filter(e=>e.faction==='P');
    const first=player.find(e=>e.type==='dispatch')!,capture=player.find(e=>e.type==='capture')!;
    const support=player.find(e=>e.type==='dispatch'&&e.atMs>capture.atMs)!;
    assert.deepEqual([first.targetId,capture.targetId,support.targetId],['L01-N1','L01-N1','L01-N1']);
    assert.deepEqual([first.atMs,capture.atMs,support.atMs,s.profile!.latestResult!.result!.atMs],[0,5209,10000,57226]);
  }
});

test('a single camp under attack never asks a nonexistent ally to send troops and L01 AI stays tier 1',()=>{
  const b=createBattle('L01',{id:'last'});
  assert.ok(applyBattleAction(b,{kind:'dispatch',sourceId:'L01-P1',targetId:'L01-N1',faction:'P',sequence:1}).ok);
  advanceSimulation(b,180000);
  assert.equal(b.camps.find(c=>c.id==='L01-E1')!.tier,1,'L01 AI never snowballs to higher tiers');
  const mid=b.camps.find(c=>c.id==='L01-N1')!;mid.owner='E';mid.garrison=20;
  assert.ok(applyBattleAction(b,{kind:'dispatch',sourceId:'L01-N1',targetId:'L01-P1',faction:'E',sequence:999}).ok);
  assert.equal(b.camps.filter(c=>c.owner==='P').length,1);
  const cue=lessonCue(b)!;assert.match(cue.message,/守住最后一城/);assert.equal(cue.source,undefined);
});

test('second lesson compares tower defence and upgrade cost before spending troops',async()=>{
  const {s,v,draw,follow,tick}=await harness();v.viewport={width:280,height:508,top:44,bottom:28};
  assert.ok(await s.start('L02'));assert.match(draw(),/先打右侧塔营，派 15 对 12。.*会花 10 兵，升级后能派 10/);
  assert.equal(await follow(),'tower');await tick(10000);
  assert.equal(s.match!.battle.camps.find(c=>c.id==='L02-N2')!.owner,'P');
  assert.match(draw(),/攒到 30 兵再升级/);await tick(7500);assert.match(await follow(),/^upgrade/);
  assert.equal(s.match!.battle.camps.find(c=>c.id==='L02-P1')!.tier,2);
});

test('third lesson directs a real infantry reinforcement followed by faster cavalry',async()=>{
  const {s,d,draw,follow,tick}=await harness();assert.ok(await s.start('L03'));assert.match(draw(),/骑兵营/);
  assert.deepEqual(d.texts.filter(t=>/^(?:步|弓|骑|卫|铁卫)(?:兵?营)?$/.test(t.text)),[]);
  assert.equal(await follow(),'relay');await tick(5000);
  assert.equal(await follow(),'reinforce');const speed=s.match!.battle.armies.find(a=>a.faction==='P')!.speed;
  await tick(5000);assert.equal(await follow(),'cavalry');
  const a=s.match!.battle.armies.find(a=>a.faction==='P')!;assert.equal(a.sourceId,'L03-N1');assert.ok(a.speed>speed);
});

test('fourth lesson keeps the weakened rampart and its live duration beside the fire effect',async()=>{
  const {s,draw,tap,tapCity,idle}=await harness();assert.ok(await s.start('L04'));
  assert.match(draw(),/铁壁 \d+\.\ds/);tap('card-feint');tapCity(s.match!.battle.camps.find(c=>c.owner==='E')!);await idle();
  const b=s.match!.battle,wall=b.camps.find(c=>c.owner==='E')!;
  assert.ok(wall.feintUntil>b.gameMs);assert.ok(wall.rampartUntil!>b.gameMs);
  assert.match(draw(),/铁壁减弱 \d+\.\ds/);assert.ok(draw().includes('封'));
});

for(const duration of [180000,240000] as const)test(`${duration}ms countdown rounds up through the final playable millisecond; pause reports the right phase`,async()=>{
  const {s,draw,tap}=await harness();assert.ok(await s.startFormal());
  const b=createBattle('A01',{id:'pace',ruleRevision:'1.8',pace:{version:1,durationMs:duration}});s.match!.battle=b;
  for(const remaining of [1000,999,500,1,0]){
    b.gameMs=duration-remaining;
    const text=draw();assert.ok(text.includes(remaining?'00:01':'00:00'));assert.equal(text.includes('00:00'),remaining===0);
  }
  b.gameMs=duration-1;s.page='pause';draw();tap('pause-details');
  const text=draw();assert.ok(text.includes('剩余 00:01'));assert.match(text,/并列第1/);
  assert.ok(text.includes(`决战中 · 最后 ${duration/4000} 秒`));
  assert.ok(text.includes(`产兵 ×${DECISIVE_PRODUCTION} · 新出征移速 ×${DECISIVE_SPEED}`));
  assert.ok(text.includes('本局暂无被动加成'));assert.ok(!text.includes(' 0 层'));
});

for(const [width,height] of [[280,466],[320,568],[390,844]] as const)test(`${width}px: opening guidance and card errors never block orders or survive a page change`,async()=>{
  const {s,v,draw,tap,tapCity,find}=await harness();v.viewport={width,height,top:44,bottom:28};
  s.page='prepare';v.notify('同图挑战已载入');assert.ok(await s.startFormal());
  const opened=draw();assert.match(opened,/拖到亮起的邻城/);assert.doesNotMatch(opened,/点「征兵」/);assert.doesNotMatch(opened,/(?:步|弓|骑|卫)\s*·\s*[粮塔石木火鼓]/);assert.doesNotMatch(opened,/挑战已载入/);
  const neutral=s.match!.battle.camps.find(c=>!c.owner)!;
  tap('card-supply');assert.equal(v.card,'supply');tapCity(neutral);
  assert.match(draw(),/请选择己方营地，不消耗/);const notice=find('battle-notice');
  const cards=v.regions.filter(r=>r.id.startsWith('card-'));assert.equal(cards.length,6);
  assert.ok(cards.every(c=>c.y>=notice.y+notice.h));tap('battle-notice');assert.equal(v.card,null);
  assert.doesNotMatch(draw(),/请选择己方营地/);
  tap('card-supply');tapCity(neutral);tap('card-mobilize');assert.equal(v.card,'mobilize');assert.doesNotMatch(draw(),/请选择己方营地/);
  tapCity(neutral);assert.match(draw(),/请选择己方营地/);await s.pause();assert.doesNotMatch(draw(),/请选择己方营地/);
  await s.resume();assert.doesNotMatch(draw(),/请选择己方营地/);
});

test('expired pause has one explicit exit that opens confirmation and allows cancellation',async()=>{
  const {s,v,draw,tap,find,expire}=await harness();assert.ok(await s.startFormal());await s.pause();expire();
  assert.match(draw(),/结束本局不扣军功/);assert.equal(find('forfeit').label,'结束超时对局');
  assert.ok(!v.regions.some(r=>r.id==='resume'));assert.equal(v.regions.filter(r=>r.id==='forfeit').length,1);
  const before=JSON.stringify(s.profile);tap('forfeit');assert.ok(v.modal);tap('modal-cancel');
  assert.equal(JSON.stringify(s.profile),before);assert.equal(s.page,'pause');
});

test('three formations sharing a road retain distinct counts and visible player markers',async()=>{
  const {s,v,d,draw,tap}=await harness();assert.ok(await s.startFormal());const b=s.match!.battle;
  for(let sequence=1;sequence<=3;sequence++)assert.ok(applyBattleAction(b,{kind:'dispatch',sourceId:'A01-P1',targetId:'A01-N4',faction:'P',sequence}).ok);
  for(const [width,height] of [[280,466],[320,568],[390,844]] as const){
    v.viewport={width,height,top:44,bottom:28};draw();
    const labels=d.texts.filter(t=>t.text==='我'&&t.visible).sort((a,z)=>a.y-z.y);
    assert.equal(labels.length,3);
    for(const [i,label] of labels.entries()){
      assert.ok(d.texts.some(t=>t.y===label.y&&/^\d+$/.test(t.text)&&t.left>label.right));
      if(i)assert.ok(label.y-labels[i-1]!.y>=19);
    }
    assert.equal(d.texts.filter(t=>t.visible&&/^[我蓝绿黄] \d+ 城$/.test(t.text)&&t.size>=12).length,4);
    assert.ok(!d.texts.some(t=>t.visible&&/^\d+ 兵$/.test(t.text)));
  }
  await s.pause();draw();tap('pause-details');
  assert.equal(d.texts.filter(t=>t.visible&&/方　\d+ 城　\d+ 兵/.test(t.text)).length,4);
});

test('neutral, blue and friendly camp details retain player-relative incoming totals and first arrival times',async()=>{
  const {s,draw,tap,tapCity}=await harness();assert.ok(await s.startFormal());const b=s.match!.battle;
  const target=b.camps.find(c=>c.id==='A01-N4')!;
  for(const [sourceId,faction,sequence] of [['A01-P1','P',1],['A01-P1','P',2],['A01-E1','E1',1]] as const){
    assert.ok(applyBattleAction(b,{kind:'dispatch',sourceId,targetId:target.id,faction,sequence}).ok);
  }
  for(const owner of [null,'E1','P'] as const){
    target.owner=owner;draw();tapCity(target);tap('open-camp-details');
    const text=draw();assert.match(text,/我方 15 · \d+\.\d 秒/);assert.match(text,/蓝方 10 · \d+\.\d 秒/);
    tap('close-camp');
  }
  s.page='pause';assert.match(draw(),/蓝方 10 兵 .*秒后到/);
});

test('opening adjusts to legal targets and equipped cards without steering the first dispatch',async()=>{
  const {s,v,point,draw,tap,tapCity,idle}=await harness();assert.ok(await s.startFormal());
  let b=s.match!.battle;const home=b.camps.find(c=>c.owner==='P')!;
  const upper=openingCue(b)!.target!;assert.equal(upper.id,'A01-N2');
  upper.owner='E1';const other=openingCue(b)!.target!;assert.equal(other.id,'A01-N4');
  home.garrison=1;assert.equal(openingCue(b),null);home.garrison=20;upper.owner=null;
  draw();tapCity(home);assert.doesNotMatch(draw(),/拖到亮起的邻城/);
  const a=point(home),z=point(other);v.down(1,a.x,a.y);v.move(1,z.x,z.y);v.up(1,z.x,z.y);await idle();
  b=s.match!.battle;const orders=b.factions.find(f=>f.id==='P')!.orders!;
  assert.equal(b.armies[0]!.targetId,other.id);
  assert.match(draw(),/点「征兵」再点红城/);
  const later=structuredClone(b);later.gameMs=16000;
  later.armies[0]!.arrivalAtMs+=later.gameMs;
  assert.equal(openingCue(later)?.order,'mobilize');later.armies=[];assert.equal(openingCue(later),null);
  const saved=orders.equipped;orders.equipped=['supply','march','feint','barrage','rampart','recall'];
  assert.equal(openingCue(b)?.order,'supply');
  orders.equipped[0]='ambush';assert.equal(openingCue(b),null);orders.equipped=saved;
  tap('card-mobilize');tapCity(home);await idle();assert.ok(s.match!.review!.casts);
  assert.doesNotMatch(draw(),/点「征兵」|点「驰援」/);
});

test('repeated dispatch preview separates current split from surviving troops already en route',async()=>{
  const {s,v,draw,point}=await harness();assert.ok(await s.startFormal());
  const home=s.match!.battle.camps.find(c=>c.owner==='P')!,target=openingCue(s.match!.battle)!.target!;
  for(let i=0;i<2;i++)assert.ok(await s.action({kind:'dispatch',sourceId:home.id,targetId:target.id}));
  const b=s.match!.battle;draw();const a=point(home),z=point(target);
  v.down(1,a.x,a.y);v.move(1,z.x,z.y);const preview=draw();
  assert.match(preview,/出征 2 \/ 留守 3.*我方在途 15 兵/);assert.match(preview,/首队 10 兵/);
  b.armies[0]!.remainingCount=3;assert.match(draw(),/我方在途 8 兵/);
  b.armies[0]!.arrivalAtMs=b.deadlineMs!+1;assert.match(draw(),/我方在途 5 兵/);
  v.cancel();assert.equal(b.armies.length,2);assert.doesNotMatch(draw(),/我方在途/);
});
