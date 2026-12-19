import {syncCosmetics} from '../src/core/cosmetics.ts';
import {newBattleReview,emptyStrategyStats} from '../src/core/battle-review.ts';
import {encodeCampaign} from '../src/core/campaign.ts';
import { PRESET_SEEDS, TEMPLATE_MAPS } from '../src/core/topology.ts';
import {loadBrowserFont} from '../src/platform/fonts.ts';
import { GameSession } from '../src/app/session.ts';
import type { Page } from '../src/app/session.ts';
import { GameView } from '../src/render/game.ts';
import { createBattle, applyBattleAction, advanceBattle, factionOf } from '../src/core/battle.ts';
import { advanceSimulation } from '../src/core/ai.ts';
import { freshProfile, CARD_IDS,TIERED_MERIT,observeTime,nextWeekAt } from '../src/core/progress.ts';
import { fraction } from '../src/core/fraction.ts';
import type { BattleEvent } from '../src/core/types.ts';
import { COLORS, building, campPennantWidth, marchingSoldier, soldier } from '../src/render/art.ts';
import { CAMP_EMBLEM_WIDTH, drawBattleBuilding, drawCityPlaque } from '../src/render/city-identity.ts';
import { BASE_CAPACITY, CAMP_CONFIG, CURRENT_RULES } from '../src/core/config.ts';
import { createStatePressure } from './pressure-fixture.ts';
import { loadArt } from '../src/render/assets.ts';
import { infantryWalkFrame, infantryDistanceFrame } from '../src/render/sample-sprite-regions.ts';

await loadArt(()=>new Image());
await loadBrowserFont();

const canvas=document.querySelector<HTMLCanvasElement>('canvas')!,ctx=canvas.getContext('2d')!,now=Date.now(),params=new URLSearchParams(location.search),scene=params.get('scene');
if(params.get('grayscale')==='true')canvas.style.filter='grayscale(1)';
// Interactive previews write only to memory for this tab's current load.
const settingsPreview=params.get('screen')==='settings'?new Map<string,string>():null;
const previewStorage=settingsPreview??(scene==='weekly-honors'?new Map<string,string>():null);
let sessionNow=now;
const session=new GameSession({storage:{
  async read(key){return previewStorage?.get(key)??null;},
  async write(key,value){previewStorage?.set(key,value);},
  async remove(key){previewStorage?.delete(key);},
},now:()=>sessionNow,random:()=>.2,notify:()=>{},events:()=>{}});
const p=freshProfile(now,'visual-only');p.firstDragCompleted=true;p.tutorialFirstWins=['L01','L02','L03'];p.unlockedCardIds=[...CARD_IDS];p.rankPoints=480;p.highestRankPoints=480;
p.passiveLevels={farming:3,logistics:1,fortification:10};p.qualifiedArenaWins=8;
p.settings.reducedMotion=params.get('motion')==='reduced';
if(scene==='high-count'){p.passiveLevels.farming=999999999999;}
if(scene==='record-boundary'){
  p.passiveLevels.farming=Number.MAX_SAFE_INTEGER;p.passiveLevels.fortification=Number.MAX_SAFE_INTEGER;
  p.rankPoints=Number.MAX_SAFE_INTEGER-30;p.highestRankPoints=Number.MAX_SAFE_INTEGER;
}
let b=createBattle('L03',{id:'visual-battle',firstDragCompleted:true});const feedback:BattleEvent[]=[];let retreatAt=0;
applyBattleAction(b,{kind:'dispatch',faction:'P',sequence:1,sourceId:'L03-P2',targetId:'L03-N2'});
advanceBattle(b,700);
if(scene==='lesson-upgrade'){
  b=createBattle('L02',{id:'lesson-upgrade',firstDragCompleted:true});advanceSimulation(b,15000);
  b.camps.find(c=>c.id==='L02-P1')!.garrison=30;
}
if(scene==='formal-ground'){
  const map=params.get('map');b=createBattle(map==='A02'||map==='A03'?map:'A01',{id:'ground-only',firstDragCompleted:true});
}
const topologyParam=params.get('topology');
if(topologyParam==='radial'||topologyParam==='pass'||topologyParam==='poisson'){
  const seedParam=Number(params.get('seed')),seed=params.has('seed')&&Number.isSafeInteger(seedParam)&&seedParam>=0&&seedParam<=0xffffffff?seedParam:PRESET_SEEDS[topologyParam];
  b=createBattle(TEMPLATE_MAPS[topologyParam],{id:'topology-preview',firstDragCompleted:true,topology:{version:1,template:topologyParam,seed}});
  session.mapTemplate=topologyParam;
}
if(scene==='persistent-status'){b=createStatePressure().battle;advanceBattle(b,3000);}
if(scene==='upgrade'){
  b=createBattle('A01',{id:'upgrade-fixture',firstDragCompleted:true});const camp=b.camps.find(c=>c.id==='A01-P1')!;
  if(params.get('tier')==='3'){camp.tier=2;camp.garrison=70;}else camp.garrison=30;
  const result=applyBattleAction(b,{kind:'upgrade',faction:'P',sequence:1,targetId:camp.id});if(!result.ok)throw new Error(result.reason);feedback.push(...result.events);
}
if(scene==='clash'){
  b=createBattle('A01',{id:'clash-fixture',firstDragCompleted:true});const target=b.camps.find(c=>c.id==='A01-N4')!;target.owner='E1';target.garrison=40;
  const result=applyBattleAction(b,{kind:'dispatch',faction:'P',sequence:1,sourceId:'A01-P1',targetId:target.id});if(!result.ok)throw new Error(result.reason);const at=b.armies[0]!.arrivalAtMs;advanceBattle(b,at-1);feedback.push(...advanceBattle(b,at));
}
if(scene==='retreat'){
  b=createBattle('A01',{id:'retreat-fixture',firstDragCompleted:true});const source=b.camps.find(c=>c.id==='A01-N2')!,tower=b.camps.find(c=>c.id==='A01-N5')!;
  source.owner='P';source.garrison=20;b.camps.find(c=>c.id==='A01-E1')!.owner='E3';tower.owner='E1';tower.garrison=20;tower.nextShotAtMs=2000;
  for(const action of [{kind:'dispatch',faction:'E1',sequence:1,sourceId:tower.id,targetId:'A01-N4'},{kind:'dispatch',faction:'P',sequence:1,sourceId:source.id,targetId:tower.id}] as const){const result=applyBattleAction(b,action);if(!result.ok)throw new Error(result.reason);}
  retreatAt=b.armies.find(a=>a.faction==='P')!.arrivalAtMs;advanceBattle(b,retreatAt-1);
}
if(scene==='army-hit'){
  b=createBattle('A01',{id:'army-hit-fixture',firstDragCompleted:true});
  const source=b.camps.find(c=>c.id==='A01-N2')!,tower=b.camps.find(c=>c.id==='A01-N5')!;
  source.owner='P';source.garrison=40;tower.owner='E1';tower.garrison=30;tower.nextShotAtMs=2000;
  const dispatched=applyBattleAction(b,{kind:'dispatch',faction:'P',sequence:1,sourceId:source.id,targetId:tower.id});
  if(!dispatched.ok)throw new Error(dispatched.reason);
  advanceBattle(b,1999);feedback.push(...advanceBattle(b,2000));
}
if(scene==='tower-pose'||scene==='volley-pose'){
  b=createBattle('A01',{id:'shot-fixture',firstDragCompleted:true});
  const archer=b.camps.find(c=>c.id==='A01-N2')!,tower=b.camps.find(c=>c.id==='A01-N5')!;archer.owner='P';archer.garrison=20;tower.owner='E1';tower.nextShotAtMs=2000;
  if(scene==='tower-pose'){advanceBattle(b,tower.nextShotAtMs!-1);feedback.push(...advanceBattle(b,tower.nextShotAtMs!));}
  else{tower.feintUntil=10000;const result=applyBattleAction(b,{kind:'dispatch',faction:'P',sequence:1,sourceId:archer.id,targetId:tower.id});if(!result.ok)throw new Error(result.reason);const at=b.armies[0]!.volleyCheckAtMs!;advanceBattle(b,at-1);feedback.push(...advanceBattle(b,at));}
}
if(scene==='tower-drag'||scene==='dual-status'){
  const tower=b.camps.find(c=>c.type==='fort')!;tower.owner='E';
  if(scene==='tower-drag'){const source=b.camps.find(c=>c.id==='L03-N2')!;source.owner='P';source.type='archery';source.garrison=20;}
  if(scene==='dual-status'){tower.feintUntil=b.gameMs+4000;tower.mobilizeUntil=b.gameMs+6000;tower.bonusBudget=fraction(8);}
}
if(['reinforce','capture','supply','mobilize','feint','dispatch','march'].includes(scene??'')){
  b=createBattle('A01',{id:'visual-feedback',firstDragCompleted:true});
  const source=b.camps.find(c=>c.id==='A01-P1')!,target=b.camps.find(c=>c.id==='A01-N2')!;
  if(scene==='dispatch'||scene==='march'){
    source.garrison=40;
    const result=applyBattleAction(b,{kind:'dispatch',faction:'P',sequence:1,sourceId:source.id,targetId:scene==='march'?'A01-N2':'A01-N4',march:scene==='march'});if(!result.ok)throw new Error(result.reason);feedback.push(...result.events);
  }else if(scene==='reinforce'||scene==='capture'){
    source.garrison=40;if(scene==='reinforce')target.owner='P';
    for(const c of b.camps)if(c.owner)c.feintUntil=1000000;
    const result=applyBattleAction(b,{kind:'dispatch',faction:'P',sequence:1,sourceId:source.id,targetId:target.id});if(!result.ok)throw new Error(result.reason);const at=b.armies[0]!.arrivalAtMs;advanceBattle(b,at-1);feedback.push(...advanceBattle(b,at));
  }else{
    if(scene==='supply')source.garrison=48;
    const result=applyBattleAction(b,{kind:'card',faction:'P',sequence:1,cardId:scene as 'supply'|'mobilize'|'feint',targetId:scene==='feint'?'A01-E1':source.id});
    if(!result.ok)throw new Error(result.reason);feedback.push(...result.events);
  }
}
if(scene==='readability-live'){
  const map=params.get('map');
  b=createBattle(map==='A02'||map==='A03'?map:'A01',{id:'readability-live',...CURRENT_RULES,firstDragCompleted:true});
}
// Isolated art fixture: synthetic committed-event samples, never persisted or ranked.
if(scene==='fx-showcase'||scene==='fx-weapons'){
 b=createBattle('A01',{id:'fx-showcase',ruleRevision:'1.8',pace:{version:1,durationMs:180000}});b.gameMs=135000;
 const [a,z,t,u]=b.camps; a!.rampartUntil=141000;z!.feintUntil=141000;
 if(scene==='fx-weapons')feedback.push(
 {id:100,atMs:135000,type:'tower-shot',sourceId:a!.id,targetId:t!.id,position:{x:t!.x,y:t!.y},faction:'P',ability:'stone',amount:5},
 {id:101,atMs:135000,type:'garrison-loss',targetId:t!.id,amount:3,reason:'tower-shot'},
 {id:102,atMs:135000,type:'tower-shot',sourceId:t!.id,targetId:u!.id,position:{x:u!.x,y:u!.y},faction:'P',ability:'fire',amount:2},
 {id:103,atMs:135000,type:'tower-shot',sourceId:a!.id,targetId:z!.id,position:{x:z!.x,y:z!.y},faction:'P',ability:'tower',amount:1});
 else feedback.push({id:100,atMs:135000,type:'capture',targetId:t!.id,faction:t!.owner??'P'},
 {id:101,atMs:135000,type:'volley',targetId:z!.id,position:{x:z!.x-65,y:z!.y+20},faction:'P',amount:6},
 {id:102,atMs:135000,type:'garrison-loss',targetId:z!.id,amount:3,reason:'volley'},
 {id:103,atMs:135000,type:'tower-shot',sourceId:a!.id,targetId:t!.id,position:{x:t!.x,y:t!.y},faction:'P',ability:'stone',amount:3},
 {id:104,atMs:135000,type:'tower-shot',sourceId:t!.id,targetId:u!.id,position:{x:u!.x,y:u!.y},faction:'P',ability:'fire',amount:2},
 {id:105,atMs:135000,type:'card',reason:'barrage',sourceId:t!.id,targetId:u!.id,faction:'P'});
}
p.activeMatch={battle:b,review:newBattleReview(b),modeId:b.mapId.startsWith('A')?'arena-four':'tutorial',rankedCommitment:b.mapId.startsWith('A'),realStartedAt:now,startWeekId:p.weekId};
p.choice={choiceId:'visual-choice',matchId:'visual-result',kind:'passive',grantQuantity:1,candidateIds:['logistics','fortification','farming'],unlockSnapshot:['logistics','fortification','farming'],weekId:p.weekId,state:'pending',selected:null};
p.latestResult={playerDispatched:true,review:{...newBattleReview(b),strategyStats:emptyStrategyStats()},matchId:'visual-result',mapId:'A01',modeId:'arena-four',settledAt:now,settlementWeek:p.weekId,settlementKind:'natural',qualified:true,rankDeltaRequested:30,rankDeltaApplied:30,rankPointsBefore:450,rankPointsAfter:480,highestRankPointsAfter:480,winsBefore:7,winsAfter:8,formalCompletedBefore:7,formalCompletedAfter:8,fixedChoices:p.choice.candidateIds,resultAcknowledged:false,
  result:{reason:'deadline',playerRank:1,independentWinner:'P',ranks:{P:1,E1:2,E2:3,E3:4},stats:[{faction:'P',camps:4,troops:163,rank:1},{faction:'E1',camps:2,troops:90,rank:2},{faction:'E2',camps:1,troops:54,rank:3},{faction:'E3',camps:0,troops:0,rank:4}],atMs:240000}};
session.profile=p;
if(scene==='lesson-upgrade')session.temporary=p.activeMatch;
const allowed:Page[]=['loading','home','battle','pause','result','atlas','prepare','library','ranks','settings','recovery'];
const requested=new URLSearchParams(location.search).get('screen') as Page;session.page=allowed.includes(requested)?requested:'home';session.returnPage='home';
if(session.page==='prepare')p.activeMatch=null;
if(settingsPreview){
  const profile=freshProfile(now,'visual-settings');
  profile.settings.reducedMotion=params.get('motion')==='reduced';
  session.profile=profile;
}
if(session.page==='recovery')session.error='存档校验异常，请尝试重新读取，原有记录已为您保留。';
if(session.page==='pause'){b.status='paused';p.activeMatch!.realStartedAt=now-86400001;}
if(scene==='friend-invite'){
 p.activeMatch=null;p.choice=null;p.latestResult=null;session.page='home';
 session.receiveChallenge(encodeCampaign({engagementVersion:1,tuningVersion:1,topology:{version:3,template:'pass',seed:998},durationMs:180000,difficulty:'normal',aiVersion:2,passives:{farming:0,logistics:0,fortification:0},score:{atMs:180000,camps:7,troops:123,rank:1,won:true}}));
}
if(scene==='first-session'){p.rankPoints=0;p.highestRankPoints=0;p.activeMatch=null;p.choice=null;p.latestResult=null;p.firstDragCompleted=false;p.tutorialFirstWins=[];session.page='home';}
if(scene?.startsWith('result-')){
 p.activeMatch=null;const r=p.latestResult!;
 if(scene==='result-tie'){
   const result=r.result!,own=result.stats[0]!;
   result.independentWinner=null;result.ranks.E1=1;
   Object.assign(result.stats[1]!,{camps:own.camps,troops:own.troops,rank:1});
   r.qualified=false;r.winsAfter=r.winsBefore;r.playerDispatched=true;
   r.rankDeltaApplied=r.rankDeltaRequested=TIERED_MERIT.tied;r.rankPointsBefore=r.rankPointsAfter-r.rankDeltaApplied;
   p.choice!.candidateIds=r.fixedChoices=['logistics','fortification'];
 }
 if(scene==='result-reversal'){r.result!.stats[1]!.camps=4;r.result!.stats[1]!.troops=158;}
 if(scene==='result-reversal'){r.highlight={id:'reversal'};p.highlightCounts.reversal=1;p.medals=['reversal'];r.review!.trailing=r.review!.reversed=true;}
 if(scene==='result-loss'){p.choice=null;r.result!.playerRank=2;r.result!.independentWinner='E1';r.result!.stats[0]!.camps=2;r.result!.stats[0]!.rank=2;r.result!.stats[1]!.camps=4;r.result!.stats[1]!.rank=1;r.result!.ranks={P:2,E1:1,E2:3,E3:4};r.qualified=false;r.winsAfter=r.winsBefore;r.fixedChoices=[];r.rankDeltaApplied=r.rankDeltaRequested=TIERED_MERIT.second;r.rankPointsBefore=r.rankPointsAfter-r.rankDeltaApplied;}
 r.campaignCode=encodeCampaign({engagementVersion:1,tuningVersion:1,topology:{version:3,template:'radial',seed:101},durationMs:240000,difficulty:'beginner',aiVersion:2,passives:p.passiveLevels});
 r.challengeCode=encodeCampaign({engagementVersion:1,tuningVersion:1,topology:{version:3,template:'radial',seed:101},durationMs:240000,difficulty:'beginner',aiVersion:2,passives:p.passiveLevels,score:{atMs:150000,camps:5,troops:70,rank:1,won:true}});
 session.page='result';
}
if(scene==='catalog'||scene==='catalog-decisive'){
 p.latestResult=null;p.choice=null;
 if(session.page==='ranks'){
  p.formalCompleted=15;p.highestRankPoints=Math.max(p.highestRankPoints,120);syncCosmetics(p);p.cosmetics.title='tiger';p.cosmetics.skin='ember';
  p.cosmetics.lifetimePassives={farming:3,logistics:2,fortification:1};p.cosmetics.banner='tiger';
 }
 if(session.page==='battle'||session.page==='pause'){
  const map=params.get('map');b=map==='L01'||map==='L02'||map==='L03'?createBattle(map,{id:'catalog-lesson',firstDragCompleted:true}):createBattle('A01',{id:'catalog-battle',ruleRevision:'1.8',engagementVersion:1,firstDragCompleted:true,pace:{version:1,durationMs:180000}});
  if(session.page==='pause')b.status='paused';
  if(scene==='catalog-decisive')b.gameMs=134999;
  p.activeMatch={battle:b,review:newBattleReview(b),modeId:b.mapId.startsWith('L')?'tutorial':'arena-four',rankedCommitment:!b.mapId.startsWith('L'),realStartedAt:now,startWeekId:p.weekId};
 }else p.activeMatch=null;
}
if(scene==='weekly-honors'){
 p.activeMatch=null;p.choice=null;p.latestResult=null;p.rankPoints=90;p.highestRankPoints=120;p.qualifiedArenaWins=4;p.passiveLevels={farming:3,logistics:2,fortification:1};p.weekBest={rank:1,won:true,camps:5,troops:137,atMs:180000};sessionNow=nextWeekAt(p.weekId);observeTime(p,sessionNow);session.page='home';
}
if(scene==='guard-rule'){
 b=createBattle('A02',{id:'guard-preview',ruleRevision:'1.8',engagementVersion:1,firstDragCompleted:true,topology:{version:1,template:'pass',seed:101}});
 const c=b.camps.find(c=>c.type==='fort'&&c.ability==='wood')!;c.owner='P';c.garrison=35;
 p.activeMatch={battle:b,modeId:'arena-four',review:newBattleReview(b),rankedCommitment:true,realStartedAt:now,startWeekId:p.weekId};p.choice=null;p.latestResult=null;session.page='battle';
}
const view=new GameView(ctx,session);
if(scene==='claimed-home'){p.choice!.state='claimed';p.choice!.selected='farming';p.passiveLevels.farming=1;}
function resize(){const r=canvas.getBoundingClientRect(),dpr=devicePixelRatio||1;canvas.width=r.width*dpr;canvas.height=r.height*dpr;ctx.setTransform(dpr,0,0,dpr,0,0);view.viewport={width:r.width,height:r.height,top:Number(params.get('safeTop')??16),bottom:Number(params.get('safeBottom')??18)};view.cancel();if(scene==='claimed-home')view.present({kind:'passive-claim',choiceId:p.choice!.choiceId,cardId:'farming',before:0,after:1});view.draw(0);
  if(session.page==='battle'&&(scene==='archer-drag'||scene==='tower-drag')){
    const boardTop=78,boardHeight=r.height-18-148-boardTop,k=Math.min((r.width-16)/360,boardHeight/540),x=(r.width-360*k)/2,y=boardTop+(boardHeight-540*k)/2;
    const source=b.camps.find(c=>c.id===(scene==='tower-drag'?'L03-N2':'L03-P2'))!,target=scene==='tower-drag'?b.camps.find(c=>c.type==='fort')!:b.camps.find(c=>c.id==='L03-N2')!;
    view.down(99,x+source.x*k,y+source.y*k);view.move(99,x+target.x*k,y+target.y*k);
  }
}
function point(e:PointerEvent){const r=canvas.getBoundingClientRect();return{x:e.clientX-r.left,y:e.clientY-r.top};}
canvas.addEventListener('pointerdown',e=>{const p=point(e);canvas.setPointerCapture(e.pointerId);view.down(e.pointerId,p.x,p.y);});
canvas.addEventListener('pointermove',e=>{const p=point(e);view.move(e.pointerId,p.x,p.y);});
canvas.addEventListener('pointerup',e=>{const p=point(e);view.up(e.pointerId,p.x,p.y);});
canvas.addEventListener('pointercancel',e=>view.cancel(e.pointerId));
canvas.addEventListener('wheel',e=>{e.preventDefault();view.wheel(e.deltaY);},{passive:false});
window.addEventListener('resize',resize);resize();
if(scene==='catalog-decisive'){b.gameMs=135000;view.draw(1);}
if(scene==='retreat'){view.events(advanceBattle(b,retreatAt));const at=Number(params.get('at'));view.events(advanceBattle(b,retreatAt+(params.has('at')&&[0,80,159,160].includes(at)?at:80)));}
if(scene==='fx-showcase'||scene==='fx-weapons'){b.gameMs=134999;view.draw(0);b.gameMs=135000;}
if(feedback.length){view.events(feedback);const at=Number(params.get('at'));view.events(advanceBattle(b,b.gameMs+(params.has('at')&&[0,80,120,159,160,180,219,220,279,280,300,400,449,450,549,550,799,800].includes(at)?at:scene==='march'?400:80)));}
function identitySheet(){
  const {width:w,height:h}=view.viewport;
  const heading=Math.min(76,h*.09),rowHeight=(h-heading-20)/4;
  const unit=Math.min(w/440,rowHeight/118),font=Math.min(24,w/27);
  ctx.save();ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.fillStyle='#F6F0E2';ctx.fillRect(0,0,w,h);
  ctx.fillStyle='#352D23';ctx.fillRect(0,0,w,heading);
  ctx.font=`600 ${font}px sans-serif`;ctx.fillStyle='#F9E8C6';
  ['一级城池','二级城池','三级城池','行军兵种'].forEach((label,i)=>ctx.fillText(label,w*(i+.5)/4,heading/2));
  for(const [row,type]of (['barracks','archery','relay','fort'] as const).entries()){
    const top=heading+row*rowHeight,mid=top+rowHeight/2;
    if(row%2){ctx.fillStyle='#EEE6D6';ctx.fillRect(0,top,w,rowHeight);}
    for(const tier of [1,2,3] as const){
      const camp={...b.camps[0]!,type,tier,owner:'P' as const,ability:undefined};
      ctx.save();ctx.translate(w*(tier-.5)/4,mid+11*unit);ctx.scale(unit,unit);
      drawBattleBuilding(ctx,0,16-22*1.2,33.6,camp,true);
      drawCityPlaque(ctx,{x:CAMP_EMBLEM_WIDTH/2,y:27,width:campPennantWidth(ctx,camp.garrison)},camp,BASE_CAPACITY[tier],0,true,false,false);
      ctx.restore();
    }
    const cfg=CAMP_CONFIG[type],x=w*7/8;
    marchingSoldier(ctx,x,mid+6*unit,cfg.troop,'P',unit*2.4,0,0,1,1);
    ctx.fillStyle='#563D28';ctx.font=`600 ${font}px sans-serif`;
    const name=type==='fort'?'铁卫营':cfg.troopName+'营';
    ctx.fillText(w>=700?`${name} · ${cfg.troopName}`:cfg.troopName,x,mid+34*unit);
  }
  ctx.restore();
}
function sampleSheet(t:number){
  const {width:w,height:h}=view.viewport;
  ctx.fillStyle=COLORS.paper;ctx.fillRect(0,0,w,h);ctx.fillStyle=COLORS.ink;ctx.textAlign='center';ctx.font='600 22px sans-serif';ctx.fillText('步兵营 · 战场样板',w/2,42);
  ctx.font='13px sans-serif';ctx.fillStyle=COLORS.muted;ctx.fillText('看建筑轮廓，也看士兵真正迈步',w/2,69);
  for(const tier of [1,2,3]){
    const x=w*(tier-.5)/3;building(ctx,x,155,36,'barracks',tier,'P');
    ctx.fillStyle=COLORS.ink;ctx.font='600 15px sans-serif';ctx.fillText(['一级 · 木栅营','二级 · 门楼院','三级 · 双塔堡'][tier-1]!,x,216);
  }
  ctx.font='600 17px sans-serif';ctx.fillText('连续迈步',w/2,283);
  const clock=params.has('at')?Math.max(0,Number(params.get('at'))||0):t;
  for(let i=0;i<3;i++)soldier(ctx,w/2+(i-1)*52,350,'infantry','P',1.8,0,0,1,infantryWalkFrame(clock,i,params.get('motion')!=='reduced'));
  ctx.fillStyle=COLORS.muted;ctx.font='13px sans-serif';ctx.fillText('抬腿、落脚，队员错开步点',w/2,404);
  ctx.fillText('实际战场尺寸',w/2,474);
  for(let i=0;i<3;i++)marchingSoldier(ctx,w/2+(i-1)*30,518,'infantry','P',1,0,0,-1,infantryWalkFrame(clock,i,params.get('motion')!=='reduced'));
}
function troopSheet(t:number){
  const {width:w,height:h}=view.viewport;
  ctx.fillStyle=COLORS.paper;ctx.fillRect(0,0,w,h);ctx.fillStyle=COLORS.ink;ctx.textAlign='center';ctx.font='600 20px sans-serif';ctx.fillText('四军行进 · 动作验收',w/2,40);
  const clock=params.has('at')?Math.max(0,Number(params.get('at'))||0):t;
  const moving=params.get('motion')!=='reduced',speed=params.get('speed')==='2'?2:1;
  const rowHeight=Math.min(165,(h-110)/4);
  for(const [row,type]of (['infantry','archer','cavalry','guard'] as const).entries()){
    const y=105+row*rowHeight;
    ctx.fillStyle=COLORS.ink;ctx.font='600 14px sans-serif';ctx.fillText(['步兵','弓兵','骑兵','铁卫兵'][row]!,w/2,y-15);
    for(let col=0;col<6;col++)soldier(ctx,w*(col+.5)/6,y+35,type,'P',1.2,0,0,1,col);
    const distance=clock/1000*24*speed;
    for(let slot=0;slot<3;slot++)marchingSoldier(ctx,w/2+(slot-1)*33,y+88,type,'P',1,0,0,-1,infantryDistanceFrame(distance,slot,moving));
  }
}
function frame(t:number){if(scene==='identity')identitySheet();else if(scene==='sample-art')sampleSheet(t);else if(scene==='troop-motion')troopSheet(t);else {if(scene==='guard-rule'){const c=b.camps.find(c=>c.type==='fort'&&c.ability==='wood')!;(view as unknown as {showCityHint:(id:string)=>void}).showCityHint(c.id);}view.draw(t);}ctx.font='10px sans-serif';ctx.fillStyle='#6D746C';ctx.textAlign='center';ctx.fillText('布局测试 · 不保存、不计奖',view.viewport.width/2,view.viewport.height-5);requestAnimationFrame(frame);}
// A test-only driver for the maintained screenshot catalog. No real profile storage or sharing.
if(params.get('catalog')==='1'){
 const draw=()=>view.draw(2000);
 Object.assign(window,{uiCatalog:{
  info:()=>({page:session.page,regions:view.regions.map(({id,label,x,y,w,h})=>({id,label,x,y,w,h}))}),
  click:(id:string)=>{draw();const r=view.regions.find(r=>r.id===id);if(!r)throw Error(`Missing catalog control: ${id}`);view.down(1,r.x+r.w/2,r.y+r.h/2);view.up(1,r.x+r.w/2,r.y+r.h/2);draw();},
  scroll:(dy:number)=>{view.wheel(dy);draw();},
  camp:()=>{draw();const c=b.camps.find(c=>c.owner==='P')!,board=(view as unknown as {board:{x:number;y:number;k:number}}).board;const x=board.x+c.x*board.k,y=board.y+c.y*board.k-12;view.down(1,x,y);view.up(1,x,y);draw();},
 }});
}
requestAnimationFrame(frame);
