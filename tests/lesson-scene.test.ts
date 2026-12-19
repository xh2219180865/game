import test from 'node:test';
import assert from 'node:assert/strict';
import {GameView,type Region} from '../src/render/game.ts';
import {GameSession} from '../src/app/session.ts';
import {freshProfile,CARD_IDS,type Profile} from '../src/core/progress.ts';
import {SLOT_KEYS,envelopeFor} from '../src/app/storage.ts';
import {createWechatAuditProfile} from './wechat-audit-fixture.ts';

const NOW=Date.parse('2026-09-13T12:00:00+08:00');
const SIZES=[[320,568],[375,812],[430,932],[280,454]] as const;
function completedProfile():Profile{
  const p=freshProfile(NOW,'lesson-scene-complete');p.firstDragCompleted=true;p.tutorialFirstWins=['L01','L02','L03'];p.unlockedCardIds=[...CARD_IDS];return p;
}
async function idle(s:GameSession){for(let i=0;i<60&&s.busy;i++)await new Promise(resolve=>setImmediate(resolve));assert.equal(s.busy,0);}
async function harness(width:number,height:number,p=freshProfile(NOW,'lesson-scene-new')){
  let writes=0,frame=0;const data=new Map<string,string>([[SLOT_KEYS[1],JSON.stringify(envelopeFor(p,1,NOW))]]),labels:{text:string;y:number}[]=[],state:Record<string,unknown>={globalAlpha:1};
  let offsetY=0;const stack:number[]=[];
  const ctx=new Proxy(state,{get(t,key){
    if(key==='save')return ()=>stack.push(offsetY);
    if(key==='restore')return ()=>{offsetY=stack.pop()??0;};
    if(key==='translate')return (_x:number,y:number)=>{offsetY+=y;};
    if(key in t)return t[String(key)];if(key==='measureText')return (text:string)=>({width:[...text].length*8});
    if(key==='fillText')return (text:string,_x:number,y:number)=>labels.push({text,y:y+offsetY});
    if(key==='createLinearGradient'||key==='createRadialGradient')return ()=>({addColorStop(){}});return ()=>{};
  },set(t,key,value){t[String(key)]=value;return true;}}) as unknown as CanvasRenderingContext2D;
  const s=new GameSession({storage:{async read(k){return data.get(k)??null;},async write(k,v){writes++;data.set(k,v);},async remove(k){writes++;data.delete(k);}},now:()=>NOW,random:()=>.3,notify:()=>{},events:()=>{}});
  const v=new GameView(ctx,s);v.viewport={width,height,top:48,bottom:12};await s.load();
  const draw=()=>{labels.length=0;v.draw(++frame*200);};
  const find=(id:string)=>{const r=v.regions.find(r=>r.id===id);assert.ok(r,`missing ${id} at ${width}×${height}`);return r;};
  const tap=(r:Region)=>{v.down(1,r.x+r.w/2,r.y+r.h/2);v.up(1,r.x+r.w/2,r.y+r.h/2);};
  const seek=(id:string)=>{v.wheel(-10000);draw();for(let step=0;step<160;step++){const r=v.regions.find(r=>r.id===id);if(r)return r;v.wheel(12);draw();}assert.fail(`unreachable ${id} at ${width}×${height}`);};
  const scan=()=>{const seen=new Set<string>();v.wheel(-10000);for(let i=0;i<160;i++){draw();for(const l of labels)if(l.y>=48+64&&l.y<=height-12)seen.add(l.text);v.wheel(12);}return [...seen].join('');};
  const snapshot=()=>({profile:JSON.stringify(s.profile),data:[...data],writes});
  const openLessons=()=>{s.page='home';draw();tap(find('home-atlas'));draw();if(!s.lessonsExpanded){tap(find('atlas-lessons'));draw();}assert.equal(s.page,'atlas');assert.equal(s.lessonsExpanded,true);};
  return {s,v,draw,find,tap,seek,scan,snapshot,openLessons};
}

test('a lesson diagram returns to the same row in the atlas and preserves the preparation route',async()=>{
  const h=await harness(320,568,completedProfile());h.s.page='prepare';h.draw();
  h.tap(h.find('prepare-atlas'));h.draw();h.tap(h.find('atlas-lessons'));h.draw();
  const before=h.snapshot(),row=h.seek('demo-L04');
  h.tap(row);h.draw();assert.equal(h.s.page,'atlas');h.find('about-chapter-2');
  assert.ok(!h.v.regions.some(r=>r.id.startsWith('lesson-')));
  h.v.escape();h.draw();assert.equal(h.find('demo-L04').y,row.y);
  h.tap(h.find('back'));h.draw();assert.equal(h.s.page,'prepare');assert.deepEqual(h.snapshot(),before);
});

for(const [width,height]of SIZES){
  test(`lesson scene ${width}×${height}: every lesson and reward note are reachable, locked taps and scrolling cannot start play`,async()=>{
    const h=await harness(width,height);assert.equal(h.v.viewportUsable,true);h.openLessons();const before=h.snapshot();
    for(const id of ['L01','L02','L03','L04']){
      const r=h.seek(`lesson-${id}`);assert.ok(r.w>=44&&r.h>=44);assert.ok(r.x>=0&&r.x+r.w<=width&&r.y>=48&&r.y+r.h<=height-12);
      if(id!=='L01'){h.tap(r);await idle(h.s);h.draw();assert.equal(h.s.page,'atlas');assert.equal(h.s.match,null);assert.deepEqual(h.snapshot(),before);}
      const current=h.seek(`lesson-${id}`);h.v.down(2,current.x+current.w/2,current.y+current.h/2);h.v.move(2,current.x+current.w/2,current.y-60);h.v.up(2,current.x+current.w/2,current.y-60);h.draw();
      assert.equal(h.s.page,'atlas');assert.equal(h.s.match,null);assert.deepEqual(h.snapshot(),before);
    }
    assert.ok(h.scan().includes('可在战报选择屯田、神速、扩军'),'the first lesson reward pool can be read through actual scrolling');
    h.tap(h.find('back'));h.draw();assert.equal(h.s.page,'home');assert.deepEqual(h.snapshot(),before);
  });

  for(const id of ['L01','L02','L03','L04'] as const)test(`lesson scene ${width}×${height}: one tap starts the chosen unlocked ${id}`,async()=>{
    const h=await harness(width,height,completedProfile());h.openLessons();const original=h.s.profile!;
    const rewards=JSON.stringify({points:original.rankPoints,cards:original.unlockedActiveManeuvers,passives:original.passiveLevels,choice:original.choice,wins:original.qualifiedArenaWins});
    h.tap(h.seek(`lesson-${id}`));await idle(h.s);h.draw();assert.equal(h.s.page,'battle');assert.equal(h.s.match!.battle.mapId,id);assert.equal(h.s.temporary,null);assert.equal(h.s.profile!.nextMatchSequence,2);
    const p=h.s.profile!;assert.equal(JSON.stringify({points:p.rankPoints,cards:p.unlockedActiveManeuvers,passives:p.passiveLevels,choice:p.choice,wins:p.qualifiedArenaWins}),rewards);
  });
}

test('lesson scene: naturally winning an already completed lesson does not grant cards, merit or new qualifications',async()=>{
  const h=await harness(375,812,completedProfile());h.openLessons();h.tap(h.seek('lesson-L01'));await idle(h.s);
  const p=h.s.profile!,before=JSON.stringify({rank:p.rankPoints,highest:p.highestRankPoints,cards:p.unlockedActiveManeuvers,passives:p.passiveLevels,choice:p.choice,unlocks:p.unlockedCardIds,lessons:p.tutorialFirstWins,wins:p.qualifiedArenaWins});
  // Controlled memory setup places a legal final attack within one march; settlement still uses the real session.
  const b=h.s.match!.battle;Object.assign(b.camps.find(c=>c.id==='L01-N1')!,{owner:'P',tier:3,garrison:100});b.camps.find(c=>c.id==='L01-E1')!.garrison=0;
  assert.equal(await h.s.action({kind:'dispatch',sourceId:'L01-N1',targetId:'L01-E1'}),true);
  for(let i=0;i<60&&h.s.page==='battle';i++){h.s.tick(250);await idle(h.s);}
  assert.equal(h.s.page,'result');assert.equal(h.s.profile!.latestResult!.result!.independentWinner,'P');
  const after=h.s.profile!;assert.equal(JSON.stringify({rank:after.rankPoints,highest:after.highestRankPoints,cards:after.unlockedActiveManeuvers,passives:after.passiveLevels,choice:after.choice,unlocks:after.unlockedCardIds,lessons:after.tutorialFirstWins,wins:after.qualifiedArenaWins}),before);
});

for(const origin of ['formal','pending-choice'] as const)test(`lesson scene: starting from ${origin} creates only temporary practice and preserves all original bytes`,async()=>{
  const p=origin==='pending-choice'?createWechatAuditProfile('reward',NOW):completedProfile(),h=await harness(320,568,p);
  if(origin==='formal'){assert.equal(await h.s.start('A01'),true);await h.s.pause('home');}else await h.s.acknowledge('home');
  h.openLessons();const before=h.snapshot(),notice=h.scan();assert.ok(notice.includes('这次练兵没有奖励')&&notice.includes('原对局和待领奖励会保留'),'the no-reward and original-record preservation notice remains readable');
  h.tap(h.seek('lesson-L02'));await idle(h.s);h.draw();assert.equal(h.s.page,'battle');assert.equal(h.s.temporary!.battle.mapId,'L02');assert.deepEqual(h.snapshot(),before);
  assert.equal(await h.s.action({kind:'dispatch',sourceId:'L02-P1',targetId:'L02-N1'}),true);h.s.tick(250);await idle(h.s);await h.s.pause();assert.deepEqual(h.snapshot(),before);
  await h.s.forfeit();h.draw();assert.equal(h.s.temporary,null);assert.equal(h.s.page,'atlas');assert.deepEqual(h.snapshot(),before);
});

test('lesson scene: reduced-motion frames and scrolling leave progress untouched and register only visible lesson targets',async()=>{
  const p=completedProfile();p.settings.reducedMotion=true;const h=await harness(280,454,p);h.openLessons();const before=h.snapshot();
  for(let i=0;i<20;i++){h.v.wheel(12);h.draw();for(const r of h.v.regions){assert.ok(r.w>=44&&r.h>=44);assert.ok(r.y>=48&&r.y+r.h<=454-12);assert.ok(r.id==='back'||r.id.startsWith('atlas-')||/^(lesson|demo)-L0[1234]$/.test(r.id));}}
  assert.deepEqual(h.snapshot(),before);assert.equal(h.s.page,'atlas');
});

for(const [width,height] of [[390,844],[280,454]] as const)test(`L04: actual fire and march gestures, pause and one-time reward at ${width}`,async()=>{
  const h=await harness(width,height,completedProfile()),{s,v,draw,tap,find}=h;
  const point=(owner:string)=>v['point'](s.match!.battle.camps.find(c=>c.owner===owner)!);
  const cards=()=>v.regions.filter(r=>r.id.startsWith('card-')).map(r=>r.id);
  for(const reward of [15,0]){
    assert.ok(await s.start('L04'));draw();
    const b=s.match!.battle,enemy=b.camps.find(c=>c.owner==='E')!;
    assert.equal(enemy.ability,'tower');assert.ok(enemy.rampartUntil!>0);assert.equal(b.armies[0]!.targetId,'L04-P1');
    assert.deepEqual(cards(),['card-feint']);
    const order={kind:'dispatch' as const,sourceId:'L04-P1',targetId:'L04-E1',march:true};
    assert.equal(await s.action(order),false);
    assert.equal(await s.action({kind:'card',cardId:'feint',targetId:'L04-P1'}),false);
    s.tick(250);assert.equal(b.gameMs,0);draw();
    tap(find('card-feint'));draw();const target=point('E'),hint=find('card-hint');
    assert.ok(hint.y+hint.h<=target.y-40,'fire instruction must leave the enemy flag and tower visible');
    v.down(2,target.x,target.y);v.up(2,target.x,target.y);
    await idle(s);draw();assert.deepEqual(cards(),['card-march']);
    assert.equal(await s.action({...order,march:false}),false);
    await s.pause();await s.load();assert.equal(s.page,'pause');await s.resume();draw();
    assert.ok(s.match!.battle.camps.find(c=>c.owner==='E')!.feintUntil>0);
    s.tick(250);assert.equal(s.match!.battle.gameMs,0);
    tap(find('card-march'));draw();const source=point('P');
    v.down(3,source.x,source.y);v.move(3,target.x,target.y);draw();v.up(3,target.x,target.y);await idle(s);
    assert.equal(s.match!.battle.armies.find(a=>a.faction==='P')?.charging,true);
    for(let i=0;i<40&&s.page==='battle';i++){s.tick(250);await idle(s);}
    assert.equal(s.page,'result',s.error);draw();const p=s.profile!;
    assert.equal(p.latestResult!.rankDeltaApplied,reward);assert.equal(p.rankPoints,15);
    assert.equal(!!p.latestResult!.firstDrill,reward>0);
    assert.equal(p.latestResult!.highlight,undefined);assert.deepEqual(p.medals,[]);
    assert.equal(p.formalCompleted,0);assert.equal(p.qualifiedArenaWins,0);assert.equal(p.choice,null);
    assert.deepEqual(p.tutorialFirstWins,['L01','L02','L03','L04']);assert.deepEqual(p.tutorialLessons,p.tutorialFirstWins);
    await s.load();assert.equal(s.profile!.rankPoints,15);await s.acknowledge();
  }
});
test('L04: prerequisites apply to practice too, while L01 alone still opens formal play',async()=>{
  const {s}=await harness(390,844);
  assert.equal(await s.start('L04'),false);assert.equal(await s.start('L04',true),false);
  s.profile!.firstDragCompleted=true;s.profile!.tutorialFirstWins=['L01'];
  assert.equal(await s.start('L04'),false);
  s.profile!.unlockedCardIds=['farming','logistics','fortification'];
  assert.equal(await s.startFormal(),true);assert.equal(s.match!.modeId,'arena-four');
});
test('L04: a completed completion, temporary session or capped balance cannot grant extra merit',async()=>{
  for(const mode of ['completed','temporary','cap'] as const){
    const p=completedProfile();
    if(mode==='completed')p.tutorialFirstWins=p.tutorialLessons=['L01','L02','L03','L04'];
    if(mode==='cap')p.rankPoints=p.highestRankPoints=Number.MAX_SAFE_INTEGER-1;
    const {s,snapshot}=await harness(390,844,p),before=snapshot();
    assert.ok(await s.start('L04',mode==='temporary'));
    assert.ok(await s.action({kind:'card',cardId:'feint',targetId:'L04-E1'}));
    assert.ok(await s.action({kind:'dispatch',march:true,sourceId:'L04-P1',targetId:'L04-E1'}));
    for(let i=0;i<40&&s.page==='battle';i++){s.tick(250);await idle(s);}
    assert.equal(s.page,'result',s.error);
    if(mode==='temporary')assert.deepEqual(snapshot(),before);
    else{
      await s.load();assert.equal(s.profile!.latestResult!.rankDeltaApplied,mode==='cap'?1:0);
      assert.equal(s.profile!.rankPoints,mode==='cap'?Number.MAX_SAFE_INTEGER:0);
    }
  }
});

test('locked lessons preview cavalry and the fire/march sequence without unlocking or starting a battle',async()=>{
  for(const [id,pattern] of [['L03',/骑兵营/],['L04',/火烧连营.*急行强袭/]] as const){
    const h=await harness(280,508);h.openLessons();const before=h.snapshot();
    const row=h.seek('demo-'+id);h.tap(row);h.draw();
    assert.match(h.scan(),pattern);h.tap(h.find('about-library'));h.draw();
    h.tap(h.seek('library-march'));h.draw();h.find('card-sheet-close');
    h.v.escape();h.draw();h.v.escape();h.draw();
    assert.equal(h.find('demo-'+id).y,row.y);
    h.tap(h.find('lesson-'+id));h.draw();assert.equal(h.s.match,null);assert.deepEqual(h.snapshot(),before);
  }
});

for(const origin of ['formal','pending-choice'] as const)test(`temporary practice help leaves ${origin} intact on return and on exit`,async()=>{
  const p=origin==='pending-choice'?createWechatAuditProfile('reward',NOW):completedProfile();
  const h=await harness(390,844,p),{s,v,draw,find,tap,snapshot}=h;
  if(origin==='formal'){assert.ok(await s.startFormal());await s.pause('home');}else await s.acknowledge('home');
  const before=snapshot();h.openLessons();tap(h.seek('lesson-L02'));await idle(s);draw();
  await s.pause();draw();const practice=s.temporary;
  assert.ok(practice);tap(find('pause-help'));draw();assert.ok(h.scan().includes('双击'));
  v.escape();draw();assert.equal(s.temporary,practice);assert.equal(practice.battle.status,'paused');
  tap(find('pause-help'));draw();assert.match(find('about-lessons').label,/退出练兵/);
  tap(find('about-lessons'));draw();assert.equal(s.temporary,null);assert.equal(s.page,'atlas');
  tap(find('back'));draw();assert.equal(s.page,origin==='formal'?'pause':'home');assert.deepEqual(snapshot(),before);
  if(origin==='formal'){find('resume');assert.equal(s.match!.battle.status,'paused');}
  else{s.primary();draw();assert.equal(s.page,'result');assert.equal(s.profile!.choice!.state,'pending');}
  assert.deepEqual(snapshot(),before);
});
