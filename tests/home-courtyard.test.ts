import {fairCode} from './fair-code.ts';
import { GAME_TITLE } from '../src/game-title.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import {GameSession} from '../src/app/session.ts';
import {GameView} from '../src/render/game.ts';
import {CARD_IDS} from '../src/core/progress.ts';
import {encodeCampaign} from '../src/core/campaign.ts';
import {makeWeeklyHonors} from '../src/core/weekly-honors.ts';
import {ART_SOURCES,drawArt,loadArt,type ArtImage} from '../src/render/assets.ts';

const NOW=Date.parse('2026-09-19T12:00:00+08:00');
const SIZES=[[280,508],[320,568],[375,812],[390,844],[430,932]] as const;
const ENTRIES=['settings','primary','home-prepare','home-atlas','mansion','home-daily'] as const;
type Rect={x:number;y:number;w:number;h:number};
type Mark={text:string;visible:boolean};

function drawing(){
  const marks:Mark[]=[],state:Record<string,any>={font:'16px sans-serif'};
  let clip=[-Infinity,Infinity],path:number[]|null=null;
  const stack:{state:Record<string,any>;clip:number[]}[]=[];
  const size=()=>Number(String(state.font).match(/(\d+(?:\.\d+)?)px/)?.[1]??16);
  const measure=(text:string)=>[...String(text)].reduce((sum,c)=>sum+(/[^\x00-\x7F]/.test(c)?1:.55),0)*size();
  const ctx=new Proxy(state,{get(target,key){
    if(key in target)return target[String(key)];
    if(key==='save')return ()=>stack.push({state:{...state},clip:[...clip]});
    if(key==='restore')return ()=>{const saved=stack.pop();assert.ok(saved);for(const k of Object.keys(state))delete state[k];Object.assign(state,saved.state);clip=saved.clip;};
    if(key==='beginPath')return ()=>{path=null;};
    if(key==='rect')return (_x:number,y:number,_w:number,h:number)=>{path=[y,y+h];};
    if(key==='clip')return ()=>{if(path)clip=[Math.max(clip[0]!,path[0]!),Math.min(clip[1]!,path[1]!)];};
    if(key==='fillText')return (text:string,_x:number,y:number)=>marks.push({text,visible:y-size()/2>=clip[0]!&&y+size()/2<=clip[1]!});
    if(key==='measureText')return (text:string)=>({width:measure(text)});
    if(key==='createLinearGradient'||key==='createRadialGradient')return ()=>({addColorStop(){}});
    return ()=>{};
  },set(target,key,value){target[String(key)]=value;return true;}}) as unknown as CanvasRenderingContext2D;
  return {ctx,marks,depth:()=>stack.length};
}
async function harness(width=375,height=812,top=16,random=()=>.3){
  const data=new Map<string,string>();let writes=0,view:GameView,frame=0;
  const d=drawing();
  const session=new GameSession({storage:{async read(k){return data.get(k)??null;},async write(k,v){writes++;data.set(k,v);},async remove(k){writes++;data.delete(k);}},now:()=>NOW,random,notify:m=>view.notify(m),events:e=>view.events(e),present:e=>view.present(e)});
  view=new GameView(d.ctx,session);view.viewport={width,height,top,bottom:28};await session.load();
  const draw=()=>{d.marks.length=0;view.draw(++frame*200);assert.equal(d.depth(),0);};
  const find=(id:string)=>{const region=view.regions.find(r=>r.id===id);assert.ok(region,`missing ${id}`);return region;};
  const tap=(id:string)=>{const r=find(id);view.down(1,r.x+r.w/2,r.y+r.h/2);view.up(1,r.x+r.w/2,r.y+r.h/2);};
  const snapshot=()=>({profile:JSON.stringify(session.profile),data:[...data],writes});
  draw();return {session,view,d,draw,find,tap,snapshot};
}
async function idle(s:GameSession){for(let i=0;i<50&&s.busy;i++)await new Promise(r=>setImmediate(r));assert.equal(s.busy,0);}
function ready(s:GameSession){s.profile!.firstDragCompleted=true;s.profile!.tutorialFirstWins=['L01','L02','L03'];s.profile!.unlockedCardIds=[...CARD_IDS];}
function invitation(s:GameSession){return encodeCampaign({engagementVersion:1,tuningVersion:1,topology:{version:3,template:'pass',seed:998},durationMs:240000,difficulty:'normal',aiVersion:2,passives:s.profile!.passiveLevels});}
function overlap(a:Rect,b:Rect){return a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y;}

test('home follows preparation settings without rolling a random map or changing the saved profile',async()=>{
  let rolls=0;
  const h=await harness(390,844,93,()=>{rolls++;return .3;}),s=h.session;
  const visible=(label:string)=>h.d.marks.some(m=>m.visible&&m.text===label);
  assert.ok(visible('战役'));assert.ok(visible('兵法图鉴'));assert.ok(!h.view.regions.some(r=>r.id==='home-prepare'));
  s.profile!.tutorialFirstWins=['L01'];h.draw();
  assert.ok(visible('第一关 · 逐鹿中原'));
  assert.ok(visible('已定 0/6 境 · 派兵进前二，开启渡江争锋'));assert.ok(!h.view.regions.some(r=>r.id==='library'));
  ready(s);s.selectMap('poisson','random');s.selectDuration(240000);s.selectDifficulty('normal');
  const before=h.snapshot(),initialRolls=rolls;h.draw();h.draw();
  assert.equal(rolls,initialRolls);assert.deepEqual(before,h.snapshot());
  for(const text of ['随机生成 · 群雄连营','4 分钟 · 普通电脑 · 已配 6 策','战役','策阵','皮肤','挑战'])assert.ok(visible(text),text);
  const card=h.find('home-prepare'),skins=h.find('home-skins'),daily=h.find('home-daily');
  assert.equal(card.y,skins.y);assert.equal(skins.y,daily.y);assert.match(card.label,/布阵.*群雄连营.*普通电脑/);
  const x=card.x+card.w-18,y=card.y+card.h/2;
  h.view.down(1,x,y);h.view.up(1,x,y);h.draw();
  assert.equal(s.page,'prepare');assert.equal(s.formalMap.name,'群雄连营');assert.deepEqual(before,h.snapshot());
});

test('returning home from an imported campaign keeps the challenge until the conditions change',async()=>{
  const h=await harness(280,508,60),s=h.session;ready(s);
  const code=invitation(s);
  assert.ok(s.importCampaign(code));h.draw();h.tap('back');h.draw();
  assert.match(h.find('home-prepare').label,/公平切磋.*渡江争锋.*4 分钟.*普通电脑/);
  assert.ok(h.d.marks.some(m=>m.visible&&m.text==='公平切磋 · 渡江争锋'));
  h.tap('home-prepare');h.draw();assert.equal(s.page,'prepare');assert.equal(s.challenge?.topology.seed,998);
  s.selectDuration(180000);h.tap('back');h.draw();
  assert.doesNotMatch(h.find('home-prepare').label,/挑战/);assert.match(h.find('home-prepare').label,/3 分钟/);
  const stale=h.find('home-prepare');s.busy++;h.draw();stale.run();
  assert.equal(s.page,'home');assert.ok(!h.view.regions.some(r=>r.id==='home-prepare'));s.busy--;
  await s.startFormal();await s.pause('home');h.draw();
  assert.equal(h.find('primary').label,'继续对战');assert.ok(!h.view.regions.some(r=>r.id==='home-prepare'));
});

for(const [width,height]of SIZES)for(const top of [16,60])test(`courtyard layout ${width}, safe top ${top}: six usable entries never overlap and the three lower entries share a row`,async()=>{
  const h=await harness(width,height,top);ready(h.session);h.draw();const before=h.snapshot(),regions=ENTRIES.map(h.find);
  assert.ok(h.d.marks.some(mark=>mark.text===GAME_TITLE&&mark.visible));
  assert.ok(!h.d.marks.some(mark=>mark.text==='四方夺城'));
  for(const [i,r]of regions.entries()){
    assert.ok(r.w>=44&&r.h>=44,`${r.id} touch target`);
    assert.ok(r.x>=0&&r.x+r.w<=width&&r.y>=top&&r.y+r.h<=height-28,`${r.id} safe bounds`);
    for(const other of regions.slice(i+1))assert.ok(!overlap(r,other),`${r.id} overlaps ${other.id}`);
  }
  const lessons=h.find('home-atlas'),prepare=h.find('home-prepare'),board=h.find('home-daily');
  assert.equal(lessons.y,prepare.y);assert.equal(prepare.y,board.y);assert.ok(lessons.x<prepare.x&&prepare.x<board.x);
  assert.ok(h.find('primary').y+h.find('primary').h<lessons.y,'the main action is above the bottom entries');
  assert.ok(!h.view.regions.some(r=>r.id==='library'),'ready players use the preparation library');
  h.view.wheel(10000);h.draw();assert.deepEqual(h.snapshot(),before);
  for(const r of regions){const now=h.find(r.id);assert.deepEqual([now.x,now.y,now.w,now.h],[r.x,r.y,r.w,r.h],'ordinary scrolling does not move fixed entries');}
});

for(const [width,height]of SIZES)for(const maximum of [false,true])test(`courtyard notices ${width}, maximum ${maximum}: full weekly and passive reward text remains scrollable above fixed controls`,async()=>{
  const h=await harness(width,height,60);ready(h.session);const p=h.session.profile!,beforeLevel=maximum?Number.MAX_SAFE_INTEGER-1:3,afterLevel=beforeLevel+1;
  p.passiveLevels.fortification=afterLevel;
  p.choice={choiceId:'courtyard-reward',matchId:'memory-reward-display',kind:'passive',grantQuantity:1,candidateIds:['fortification'],unlockSnapshot:[...CARD_IDS],weekId:p.weekId,state:'claimed',selected:'fortification'};
  h.view.present({kind:'passive-claim',choiceId:'courtyard-reward',cardId:'fortification',before:beforeLevel,after:afterLevel});h.session.weekNotice=true;h.draw();
  const before=h.snapshot(),texts=new Set<string>(),fixed=ENTRIES.map(h.find);
  for(let frame=0;frame<100;frame++){
    for(const mark of h.d.marks)if(mark.visible)texts.add(mark.text);
    assert.ok(!h.view.regions.some(r=>r.id==='dismiss-week'),'no duplicate weekly receipt');
    for(const r of fixed){const now=h.find(r.id);assert.deepEqual([now.x,now.y],[r.x,r.y]);}
    h.view.wheel(12);h.draw();
  }
  const visible=[...texts].join('');
  for(const text of [String(afterLevel),'当前容量加成 +','一级容量'])assert.ok(visible.includes(text),`missing visible text: ${text}`);
  if(!maximum)assert.ok(visible.includes('当前一级容量 61'));
  assert.deepEqual(h.snapshot(),before);
});

for(const [width,height]of SIZES)test(`courtyard routing ${width}: each secondary entry returns home without saving, and old departure callbacks expire`,async()=>{
  const h=await harness(width,height,60);ready(h.session);h.draw();
  for(const [id,page]of [['settings','settings'],['home-prepare','prepare'],['home-atlas','atlas'],['mansion','ranks']] as const){
    const before=h.snapshot(),oldPrimary=h.find('primary');
    h.tap(id);h.draw();assert.equal(h.session.page,page);assert.equal(h.session.returnPage,'home');
    oldPrimary.run();await idle(h.session);h.draw();assert.equal(h.session.page,page);assert.deepEqual(h.snapshot(),before);
    h.tap('back');h.draw();assert.equal(h.session.page,'home');assert.deepEqual(h.snapshot(),before);
  }
});

for(const [width,height]of SIZES)test(`courtyard primary ${width}: first lesson and saved battle resume use the real session without duplicate starts`,async()=>{
  const h=await harness(width,height,60);assert.equal(h.find('primary').label,'开始首战 · 拖兵夺城');
  h.tap('primary');h.tap('primary');await idle(h.session);h.draw();
  assert.equal(h.session.page,'battle');assert.equal(h.session.match!.battle.mapId,'L01');assert.equal(h.session.profile!.nextMatchSequence,2);
  await h.session.pause('home');h.draw();assert.equal(h.find('primary').label,'继续对战');
  const before=h.snapshot();h.tap('primary');await idle(h.session);h.draw();
  assert.equal(h.session.page,'pause');assert.deepEqual(h.snapshot(),before);assert.equal(h.session.profile!.nextMatchSequence,2);
});

test('courtyard primary preserves unacknowledged result, reward and recovery priority',async()=>{
  const h=await harness();ready(h.session);assert.equal(await h.session.start('A01'),true);
  for(let i=0;i<1000&&h.session.page==='battle';i++){h.session.tick(250);if(h.session.busy)await idle(h.session);}
  await idle(h.session);assert.equal(h.session.page,'result');
  assert.ok(h.session.profile!.latestResult);h.session.page='home';h.draw();
  assert.equal(h.find('primary').label,'查看战报');assert.ok(!h.view.regions.some(r=>r.id==='home-prepare'));
  assert.ok(!h.view.regions.some(r=>r.id==='home-result'));const resultState=h.snapshot();
  h.tap('primary');h.draw();assert.equal(h.session.page,'result');assert.deepEqual(h.snapshot(),resultState);
  // A pending reward is a separate saved UI state; this does not manufacture a reward claim.
  const p=h.session.profile!;p.latestResult!.resultAcknowledged=true;
  p.choice={choiceId:'courtyard-pending',matchId:p.latestResult!.matchId,kind:'passive',grantQuantity:1,candidateIds:['farming'],unlockSnapshot:[...CARD_IDS],weekId:p.weekId,state:'pending',selected:null};
  h.session.page='home';h.draw();assert.ok(!h.view.regions.some(r=>r.id==='home-result'));const rewardState=h.snapshot();
  assert.equal(h.find('primary').label,'领取战赏');assert.ok(!h.view.regions.some(r=>r.id==='home-prepare'));
  assert.ok(!h.view.regions.some(r=>r.id==='home-puzzle'));
  for(const entry of ['settings','home-daily']){
    h.tap(entry);h.draw();
    assert.equal(h.session.page,entry==='settings'?'settings':'atlas');
    h.tap('back');h.draw();assert.equal(h.session.page,'home');assert.deepEqual(h.snapshot(),rewardState);
  }
  h.tap('primary');h.draw();assert.equal(h.session.page,'result');assert.deepEqual(h.snapshot(),rewardState);
  h.session.error='local test storage unavailable';h.session.page='home';h.draw();assert.equal(h.find('primary').label,'恢复存档');const failureState=h.snapshot();
  assert.ok(!h.view.regions.some(r=>r.id==='home-prepare'));
  h.tap('primary');h.draw();assert.equal(h.session.page,'recovery');assert.deepEqual(h.snapshot(),failureState);
});

test('an unread report still opens before an expired match, even with a saved invitation',async()=>{
  const h=await harness(),s=h.session;ready(s);
  await s.startFormal();await s.pause();await s.forfeit();
  await s.startFormal();await s.pause('home');
  const code=invitation(s);
  assert.ok(s.receiveChallenge(code));h.draw();h.tap('modal-confirm');
  s.match!.realStartedAt=NOW-86400000;h.draw();
  const resume=h.find('primary');assert.equal(resume.label,'继续对战');
  s.match!.realStartedAt--;resume.run();assert.equal(s.page,'home');assert.equal(h.view.modal,null);
  h.draw();assert.equal(h.find('primary').label,'结束超时对局');
  const stale=h.find('primary');s.profile!.latestResult!.resultAcknowledged=false;
  stale.run();assert.equal(h.view.modal,null);h.draw();
  const before=h.snapshot();assert.equal(h.find('primary').label,'查看战报');
  h.tap('primary');h.draw();assert.equal(s.page,'result');assert.equal(h.view.modal,null);
  assert.equal(s.deferredChallenge,code);assert.deepEqual(h.snapshot(),before);
});

test('a deferred invite previews its own match, then starts that exact campaign from home',async()=>{
  const h=await harness(280,508,60),s=h.session;ready(s);h.draw();
  const code=invitation(s);
  const before=h.snapshot(),old=h.find('primary');
  assert.ok(s.receiveChallenge(code));old.run();await idle(s);assert.equal(s.match,null);
  h.draw();h.tap('modal-later');h.draw();
  assert.equal(s.receiveChallenge('bad code'),false);assert.equal(s.deferredChallenge,code);
  assert.equal(h.find('primary').label,'继续好友挑战');
  for(const t of ['好友邀战 · 渡江争锋','4 分钟 · 普通电脑 · 先布阵'])assert.ok(h.d.marks.some(m=>m.visible&&m.text===t));
  assert.ok(!h.view.regions.some(r=>r.id==='home-daily'));
  h.tap('primary');h.draw();assert.equal(s.page,'prepare');assert.equal(s.challenge?.topology.seed,998);
  h.tap('back');h.draw();assert.equal(h.find('primary').label,'迎战好友');assert.deepEqual(h.snapshot(),before);
  h.tap('primary');h.tap('primary');await idle(s);assert.equal(s.page,'battle');
  assert.equal(s.match!.challengeCode,fairCode(code));assert.equal(s.profile!.nextMatchSequence,2);
});

test('challenge lists daily preparation and restores the main route on return',async()=>{
  const h=await harness(390,844,47),s=h.session;ready(s);h.draw();
  const before=h.snapshot();assert.match(h.find('home-daily').label,/挑战，.*每日一图/);
  h.tap('home-daily');h.draw();assert.equal(s.page,'atlas');h.tap('atlas-daily');h.draw();assert.equal(s.page,'prepare');assert.equal(s.mapMode,'daily');
  const expected=s.nextTopology;h.tap('back');h.draw();assert.deepEqual(h.snapshot(),before);
  assert.equal(s.page,'atlas');assert.equal(s.mapMode,'preset');h.tap('back');h.draw();assert.equal(h.find('primary').label,'进军逐鹿中原');
  h.tap('home-daily');h.draw();h.tap('atlas-daily');h.draw();h.tap('start-arena');await idle(s);assert.equal(s.page,'battle');assert.ok(s.match!.battle.dailyAffix);
  assert.deepEqual(s.match!.battle.topology,expected);
});

test('weekly honors and a report share a fixed row with separate full-size tap targets',async()=>{
  const h=await harness(),s=h.session;ready(s);
  await s.startFormal();await s.pause();await s.forfeit();
  const p=s.profile!;assert.ok(p.latestResult);p.latestResult.resultAcknowledged=true;
  p.weeklyHonors={...makeWeeklyHonors(p),acknowledged:true};s.page='home';
  const before=h.snapshot();
  for(const [width,height,top,bottom] of [[280,508,60,28],[390,844,93,34]] as const){
    h.view.viewport={width,height,top,bottom};h.draw();
    h.find('home-prepare');h.tap('mansion');h.draw();
    for(let i=0;i<40&&!h.view.regions.some(r=>r.id==='week-honors');i++){h.view.wheel(20);h.draw();}
    const honors=h.find('week-honors'),report=h.find('home-result');
    assert.equal(honors.y,report.y);assert.ok(report.x+report.w<honors.x);
    assert.ok(honors.y>=top+44&&honors.y+honors.h<=height-bottom);
    for(const r of [honors,report])assert.ok(r.w>=44&&r.h>=44&&r.x+r.w<=width-16);
    h.tap('week-honors');h.draw();assert.equal(h.view.modal?.title,'周结算封赏');
    h.tap('modal-cancel');h.draw();h.tap('back');h.draw();assert.deepEqual(h.snapshot(),before);
  }
});

test('courtyard home remains operable after the background fails, and image recovery invalidates held input',async()=>{
  const broken={drawImage(){throw new Error('memory-only image failure');}} as unknown as CanvasRenderingContext2D;
  for(const id of Object.keys(ART_SOURCES))drawArt(broken,id as keyof typeof ART_SOURCES,0,0,10,10);
  await loadArt(()=>{throw new Error('memory-only unavailable image');});
  const h=await harness(320,568,60);ready(h.session);h.draw();const before=h.snapshot();for(const id of ENTRIES)h.find(id);
  h.tap('home-prepare');h.draw();h.tap('prepare-library');h.draw();h.find('library-mobilize');
  h.tap('back');h.draw();assert.equal(h.session.page,'prepare');h.tap('back');h.draw();assert.equal(h.session.page,'home');assert.deepEqual(h.snapshot(),before);
  const old=h.find('primary');h.view.down(4,old.x+old.w/2,old.y+old.h/2);
  await loadArt(()=>{let src='';const image:ArtImage={width:1024,height:1792,onload:null,onerror:null,get src(){return src;},set src(value){src=value;queueMicrotask(()=>image.onload?.(new Event('load')));}};return image;});
  h.view.up(4,old.x+old.w/2,old.y+old.h/2);old.run();await idle(h.session);h.draw();
  assert.equal(h.session.page,'home');assert.deepEqual(h.snapshot(),before);assert.equal(h.session.match,null);
});

test('read-only library stays available before the first lesson and with a saved game',async()=>{
  const h=await harness(280,508,60),s=h.session;
  for(const saved of [false,true]){
    if(saved){ready(s);await s.startFormal();await s.pause('home');h.draw();}
    const before=h.snapshot();
    assert.ok(!h.view.regions.some(r=>r.id==='home-prepare'));
    h.tap('library');h.draw();assert.equal(s.page,'library');h.tap('library-mobilize');h.draw();
    h.view.escape();h.draw();h.tap('back');h.draw();
    assert.equal(s.page,'home');assert.deepEqual(h.snapshot(),before);
  }
});

test('opening atlas from campaign home shows six-stage conquest map and help entry',async()=>{
  const h=await harness(390,844,47),s=h.session;ready(s);h.draw();
  h.tap('home-atlas');h.draw();
  assert.equal(s.page,'atlas');
  assert.ok(h.view.regions.some(r=>r.id==='atlas-radial'));
  h.view.wheel(400);h.draw();
  assert.ok(h.view.regions.some(r=>r.id==='more-help'));
});
