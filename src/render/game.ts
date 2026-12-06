import {ENGAGEMENT_V1} from '../core/config.ts';
import {weeklyHonorsBody} from './weekly-honors-view.ts';
import { BattleParticles, DecisiveAtmosphere, drawRiverFlow } from './battle-atmosphere.ts';
import { isDecisive } from '../core/pace.ts';
import {parseCampaign} from '../core/campaign.ts';
import {resultHighlight,drawVictoryHighlight} from './result-highlight.ts';
import {highlightTags,victoryReason} from '../core/battle-review.ts';
import {TITLES,SKINS,defaultCosmetics,knownWins,bonusAvailable} from '../core/cosmetics.ts';
import {drawCommanderSeal,drawCosmeticTrail} from './cosmetics.ts';
import type {AdPlacement} from '../platform/ads.ts';
import type {SharingPort,SharePayload,ShareOutcome} from '../platform/sharing.ts';
import { firstLessonCue } from './lesson-guidance.ts';
import { drawBattleBuilding, drawCityPlaque, visibleWeaponRange, isStrategicCity, drawStrategicBase, plaqueAbilityPoint, drawCitySelection } from './city-identity.ts';
import { combatCaption, drawContactBurst, drawArmyScale, hitScale } from './combat-feedback.ts';
import { drawCityAbilityBadge, drawCityWeaponHit, drawArrowRain } from './city-abilities.ts';
import { CITY_ABILITIES, CITY_ABILITY_IDS, cityAbilityLayout, weaponOf, weaponRange, weaponInterval } from '../core/city-abilities.ts';
import { drawTacticImpact, drawTacticWindow, tacticImpactDuration } from './tactic-impact.ts';
import { ALL_ACTIVE_IDS, TACTICS, cooldownLeft, orderReady } from '../core/tactics.ts';
import {strategyPageArt,STRATEGY_CAPTIONS,STRATEGY_DETAILS} from './strategy-pages.ts';
import {StrategyCarousel} from './strategy-carousel.ts';
import { bronzeMeritCoin } from './result-ornaments.ts';
import { TOPOLOGY_NAMES } from '../core/topology.ts';
import { CAMP_ROOF_PANELS } from './camp-architecture.ts';
import { drawDeskScene, drawNoticeScene, meritRuler, yardAtmosphere } from './page-scenes.ts';
import { displayFont, getFontRevision } from './typography.ts';
import { drawManualDiagram, MANUAL_STEPS, type ManualChapter } from './field-manual.ts';
import { GameSession } from '../app/session.ts';
import type { Page, SessionPresentation } from '../app/session.ts';
import { battleStats, factionOf } from '../core/battle.ts';
import { BASE_CAPACITY, CAMP_CONFIG, campCapacity, productionRate, passiveBonus, TIER_RATE, movementSpeed, UPGRADE } from '../core/config.ts';
import { asNumber } from '../core/fraction.ts';
import { armyPosition, distance } from '../core/geometry.ts';
import { battleMap, MAPS, neighbors } from '../core/maps.ts';
import { ACTIVE_IDS, CARD_IDS, CARDS, lessonOpen, nextWeekAt, PASSIVE_IDS, rankName } from '../core/progress.ts';
import type { ActiveCardId, BattleEvent, Camp, CardId, MapId, Point } from '../core/types.ts';
import { arrivalAccent, arrow, building, campPennant, campPennantWidth, cardAccent, cardSymbol, COLORS, departureAccent, factionColor, factionName, flag, marchingSoldier, passiveRewardSymbol, rankBadge, rounded, soldierHit } from './art.ts';
import { battleAccentCost, cardTargetPreview, dispatchPreview, incomingSummary, resultExplanation, standingSummary, isMarching, LastCampAlerts, StableArmyLabels, placeArmyLabels, selectBattleAccents } from './battle-presentation.ts';
import type { Rect } from './battle-presentation.ts';
import { RetreatPresentation } from './retreat.ts';
import { drawTerrain } from './terrain.ts';
import { drawCampGlow, drawStrategyTarget, drawCaptureWave, captureScale, drawTacticalRoute, impactFrame, TroopGains, marchFormation, drawIncomingFront, drawCaptureStandard, drawThreatRing } from './battle-polish.ts';
import { drawFieldHeader, drawFieldOrderRack, fieldOrderLift } from './battlefield-ui.ts';
import { battlefieldLandforms, drawBattlefieldLandforms, drawBattlefieldBridges } from './battlefield-landforms.ts';
import { drawRoads, drawMarchGuide, marchTrail, shotAccent, tacticalAccent, tacticalDuration, upgradeAccent } from './tactical-art.ts';
import { drawHomeScene } from './home-scene.ts';
import { drawHomeAtmosphere } from './home-atmosphere.ts';
import { drawArt, getArtStatus, getArtRevision, retryArt } from './assets.ts';
import { drawAncientPanel, drawAncientPanelControl } from './ancient-panel.ts';
import { drawWarmCard } from './warm-card.ts';
import { drawMobileIcon } from './mobile-icons.ts';
import { drawGameControl, drawHomeEntryIcon } from './game-controls.ts';
import { infantryDistanceFrame } from './sample-sprite-regions.ts';
import { drawArmyPennant } from './army-pennant.ts';
import { drawOrderCard, drawOrderMount } from './order-card.ts';
import { drawStrategyIllustration } from './strategy-illustration.ts';
import { drawSampleGround } from './sample-ground.ts';
import { drawCampOutworks, drawCampActivity } from './camp-life.ts';
import { BATTLE_SPRITE_CROPS } from './battle-sprite-regions.ts';
import type { MobileIcon } from './mobile-icons.ts';
import { placeCampPopover } from './mobile-layout.ts';
import { drawRankStandard } from './scheme-a.ts';
import { drawCourtyardHeading, commandOutline, drawCommandButton, drawInkWash } from './courtyard-ui.ts';

export interface Region {id:string;label:string;x:number;y:number;w:number;h:number;run:()=>void}
export interface Viewport {width:number;height:number;top:number;bottom:number}
type StrategyLayout={k:number;origin:number;clipTop:number;clipBottom:number;first:number};
type Gesture={id:number;x:number;y:number;lastY:number;point:Point;region:Region|null;source:string|null;drag:boolean;page:Page;context:string;started:number;carouselStart:number|null;axis:'pending'|'horizontal'|'vertical';relayVia?:string;relayCandidate?:string;relaySince?:number;order?:ActiveCardId|null};
type Modal={title:string;body:string;label:string;cancelLabel?:string;emphasis?:string;run:()=>void};
const count=(n:number):string=>n>999?'999+':String(n);
const RELAY_DWELL_MS=220;
const time=(ms:number):string=>`${Math.floor(ms/60000).toString().padStart(2,'0')}:${Math.floor(ms/1000)%60<10?'0':''}${Math.floor(ms/1000)%60}`;

export class GameView {
  regions:Region[]=[];
  soundPreview:(()=>void)|null=null;
  sharing:SharingPort|null=null;
  private sharingBusy=false;
  private shownInvitation:string|null=null;
  private shownWeeklyHonors:string|null=null;
  private async share(payload:SharePayload,copyOnly=false):Promise<void>{
    if(this.sharingBusy)return;if(!this.sharing){this.notify('当前预览未连接分享接口');return;}
    this.sharingBusy=true;this.cancel();
    try{const outcome:ShareOutcome=await (copyOnly?this.sharing.copy(`战役令：${payload.code}`):this.sharing.share(payload));this.notify(outcome==='copied'?'已复制，可粘贴给好友':outcome==='opened'?'已打开分享，请自行选择好友':'可长按文本手动复制');}
    catch{this.notify('分享或复制未完成，请重试');}finally{this.sharingBusy=false;}
  }
  private async importCampaign():Promise<void>{
    if(this.sharingBusy)return;
    if(this.session.deferredChallenge){this.session.importCampaign(this.session.deferredChallenge);this.scroll=0;return;}
    if(!this.sharing){this.notify('当前预览未连接输入接口');return;}
    this.sharingBusy=true;this.cancel();
    try{const text=await this.sharing.requestCode();if(text!==null&&this.session.importCampaign(text))this.scroll=0;}
    catch{this.notify('未能打开输入，请重试或更新客户端');}finally{this.sharingBusy=false;}
  }
  private shareResult(challenge=false):void{
    const record=this.session.profile?.latestResult,r=record?.result;if(!r)return;
    const tags=highlightTags(r,record.review),p=r.stats.find(s=>s.faction==='P');if(!p){this.notify('旧战报数据不完整，无法生成分享');return;}
    const title=challenge?`谋定山河 · 同图挑战：${p.camps} 城 ${p.troops} 兵，用时 ${time(r.atMs)}`:`谋定山河 · ${tags.map(t=>t.title).join('／')} · ${r.playerRank===1&&r.independentWinner!=='P'?'并列第一':`第 ${r.playerRank} 名`}`;
    void this.share({title,code:record.campaignCode});
  }
  private currentViewport:Viewport={width:375,height:812,top:16,bottom:16};
  get viewport():Viewport{return this.currentViewport;}
  set viewport(value:Viewport){const wasUsable=this.viewportUsable;this.currentViewport=value;this.clearInput();this.regions=[];if(!this.viewportUsable&&(wasUsable||this.session.page==='battle'))void this.session.suspend();}
  private get boardHeaderHeight():number{const {height,top,bottom}=this.viewport;return 52+Math.max(0,Math.min(16,height-top-bottom-394));}
  private get boardScale():number{const {width,height,top,bottom}=this.viewport;return Math.min((width-16)/360,(height-top-bottom-this.boardHeaderHeight-72)/540);}
  get viewportUsable():boolean{return this.viewport.width>=280&&this.boardScale>=.5;}
  selected:string|null=null;
  private cityHintUntil=0;
  private lastCityTap:{campId:string;tier:number;at:number;point:Point;context:string}|null=null;
  card:ActiveCardId|null=null;
  selectedChoice:CardId|null=null;
  private strategyArt:ReturnType<typeof strategyPageArt>;
  private strategyDeck=new StrategyCarousel();
  private libraryFocus:CardId='mobilize';
  private detailRevision=0;
  private rewardIdentity='';
  private carouselArea:{x:number;y:number;w:number;h:number;bottom:number;scale:number;reward:boolean}|null=null;
  private librarySelection:CardId|null=null;
  private detailScroll=0;
  private settingVisuals=new Map<string,{enabled:boolean;from:number;started:number}>();
  private detailMaxScroll=0;
  modal:Modal|null=null;
  private ctx:CanvasRenderingContext2D;
  private session:GameSession;
  private gesture:Gesture|null=null;
  private scroll=0;
  private maxScroll=0;
  private previousPage:Page='loading';
  private pageStarted=0;
  private shownModal:Modal|null=null;
  private modalStarted=0;
  private modalScroll=0;
  private modalMaxScroll=0;
  private toastText='';
  private toastUntil=0;
  private troopGains=new TroopGains();
  private readonly particles=new BattleParticles();
  private readonly decisiveAtmosphere=new DecisiveAtmosphere();
  private effects:{event:BattleEvent;created:number;owner:string|null|undefined;caption?:string|null}[]=[];
  private board={x:0,y:0,k:1};
  private now=0;
  private matchId:string|null=null;
  private restorationVersion=-1;
  private seenEffects=new Set<string>();
  private retreats=new RetreatPresentation();
  private queryOffset=0;
  private armyPage:number|null=null;
  private armyLabels=new StableArmyLabels();
  private campDetailsOpen=false;
  private upgradePending=false;
  private rankRulesOpen=false;
  private resultDetailsOpen=false;
  private pauseDetailsOpen=false;
  private cardRulesOpen=false;
  private prepareRulesOpen=false;
  private prepareOptionsOpen=false;
  private aboutSection:number|null=null;
  private aboutRulesOpen=false;
  private manualChapter:ManualChapter=0;
  private manualStarted:number|null=null;
  private manualChanged:number|null=null;
  private inputVersion=0;
  private renderedContext:string|null=null;
  private renderedArtRevision=(getArtRevision()+getFontRevision());
  private preparedWeek:string|null=null;
  private threats=new LastCampAlerts();
  private onThreat:()=>void;
  private resultFeedback:{matchId:string;started:number|null}|null=null;
  private lastResultFeedbackId:string|null=null;
  private passiveReward:(Extract<SessionPresentation,{kind:'passive-claim'}>&{started:number|null})|null=null;
  private passiveStart:{matchId:string;started:number|null}|null=null;
  private lastPassiveClaimId:string|null=null;
  private lastPassiveStartId:string|null=null;
  constructor(ctx:CanvasRenderingContext2D,session:GameSession,onThreat:()=>void=()=>{}){this.ctx=ctx;this.session=session;this.onThreat=onThreat;this.strategyArt=strategyPageArt(ctx);}
  notify(message:string):void{this.toastText=message;this.toastUntil=Date.now()+3200;}
  present(event:SessionPresentation):void{
    this.syncMatch();const s=this.session;
    if(event.kind==='passive-claim'){
      if(this.lastPassiveClaimId===event.choiceId||s.page!=='home'||s.profile?.choice?.choiceId!==event.choiceId||s.profile.choice.state!=='claimed'||s.profile.passiveLevels[event.cardId]!==event.after||event.after!==event.before+1)return;
      this.lastPassiveClaimId=event.choiceId;this.passiveReward={...event,started:null};this.toastText='';
    }else if(this.lastPassiveStartId!==event.matchId&&s.page==='battle'&&s.match?.battle.id===event.matchId&&s.match.battle.gameMs===0){
      this.lastPassiveStartId=event.matchId;this.passiveStart={matchId:event.matchId,started:null};
    }
  }
  events(events:BattleEvent[]):void{
    this.syncMatch();
    const record=this.session.profile?.latestResult;
    if(events.some(e=>e.type==='result')&&this.session.page==='result'&&record?.modeId==='arena-four'&&record.matchId!==this.lastResultFeedbackId){
      this.lastResultFeedbackId=record.matchId;this.resultFeedback={matchId:record.matchId,started:null};
    }
    for(const event of events)if(['dispatch','arrival','capture','tower-shot','volley','volley-skipped','upgrade','card','garrison-loss','army-loss','garrison-change','overflow','production'].includes(event.type)){
      if(event.type==='capture'&&this.gesture?.relayVia===event.targetId)this.cancel();
      const key=`${this.session.match?.battle.id}:${event.id}`;if(this.seenEffects.has(key))continue;this.seenEffects.add(key);
      const battle=this.session.match?.battle,owner=battle?.camps.find(c=>c.id===event.targetId)?.owner;
      if(battle)this.troopGains.consume(event,owner??null,battle.gameMs);
      if(event.type!=='production')this.effects.push({event,created:event.atMs,owner,caption:battle?combatCaption(event,battle,events):null});
    }
    if(this.seenEffects.size>400)this.seenEffects=new Set([...this.seenEffects].slice(-200));
    if(this.effects.length>100)this.effects=this.effects.slice(-100);
    const battle=this.session.match?.battle;
    if(battle)this.particles.consume(battle,events,!!this.session.profile?.settings.reducedMotion);
    if(battle)this.retreats.consume(battle,events,!this.session.profile?.settings.reducedMotion);else this.retreats.reset();
  }
  private syncMatch():void {
    const restored=this.restorationVersion!==this.session.restorationVersion;
    if(restored||this.matchId!==this.session.match?.battle.id){
      this.matchId=this.session.match?.battle.id??null;this.restorationVersion=this.session.restorationVersion;
      this.particles.reset();this.decisiveAtmosphere.reset();this.effects=[];this.cityHintUntil=0;this.lastCityTap=null;this.seenEffects.clear();this.troopGains.reset();this.retreats.reset();this.armyLabels.reset();
      if(restored){this.threats=new LastCampAlerts();this.resultFeedback=null;this.passiveReward=null;this.passiveStart=null;}
    }
  }
  private inputContext():string {const s=this.session,p=s.profile,backup=s.backup;return JSON.stringify([s.page,this.librarySelection,this.detailRevision,this.session.restorationVersion,p?.choice?.state,p?.choice?.candidateIds,p?.generation,s.match?.battle.id,p?.latestResult?.matchId,p?.choice?.choiceId,p?.weekId,backup?.data.generation,backup?.revision,backup?.writtenAt,backup?.checksum,this.viewport.width,this.viewport.height,this.viewport.top,this.viewport.bottom]);}
  private clearInput(clearChoice=true):void {this.inputVersion++;this.gesture=null;this.lastCityTap=null;this.strategyDeck.cancel(this.now,!!this.session.profile?.settings.reducedMotion);this.card=null;this.selected=null;this.cityHintUntil=0;if(clearChoice)this.selectedChoice=null;this.modal=null;this.armyPage=null;this.campDetailsOpen=false;}
  cancel(id?:number):void{if(id!==undefined&&this.gesture?.id!==id)return;this.inputVersion++;this.gesture=null;this.lastCityTap=null;this.strategyDeck.cancel(this.now,!!this.session.profile?.settings.reducedMotion);this.card=null;this.resultFeedback=null;this.passiveReward=null;this.passiveStart=null;}
  escape():void{
    const hasInput=!!(this.gesture||this.card||this.selected||this.modal);
    if(this.renderedContext!==this.inputContext()){this.clearInput();if(!hasInput&&this.session.page==='battle')void this.session.pause();return;}
    this.cancel();
    if(this.modal){this.modal=null;return;}
    if(this.librarySelection){this.closeCardDetails();return;}
    if(this.campDetailsOpen){this.campDetailsOpen=false;return;}
    if(this.armyPage!==null){this.armyPage=null;return;}
    if(hasInput){this.selected=null;return;}
    if(this.session.page==='battle'){void this.session.pause();return;}
    this.regions.find(r=>r.id==='back')?.run();
  }
  private nightPanel=false;
  private panelText(color:string):string{
    if(!this.nightPanel)return color;
    if(color===COLORS.ink)return '#F3DFC0';
    if(color===COLORS.muted)return '#D6BFA0';
    if(color===COLORS.player)return '#EAC27D';
    if(color===COLORS.enemy1)return '#FFAC95';
    return color;
  }
  private text(value:string,x:number,y:number,size=16,color=COLORS.ink,weight=400,align:CanvasTextAlign='left',display=false):void{
    const c=this.ctx;c.font=`${weight} ${size}px ${display?displayFont():'-apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif'}`;c.fillStyle=this.panelText(color);c.textAlign=align;c.textBaseline='middle';if(display&&size>=18){c.save();const light=/^#[DEFdef]/.test(String(c.fillStyle));c.shadowColor=light?'#000000CC':'#FFF1CE88';c.shadowBlur=light?4:1;c.shadowOffsetY=light?2:1;c.strokeStyle=light?'#642519':'#AB805455';c.lineWidth=.6;c.strokeText(value,x+1,y+1);c.fillText(value,x,y);c.restore();}else c.fillText(value,x,y);
  }
  private box(x:number,y:number,w:number,h:number,fill=COLORS.surface,r=16,stroke?:string):void{
    if(this.nightPanel&&fill===COLORS.surface){
      drawWarmCard(this.ctx,x,y,w,h);
      return;
    }
    rounded(this.ctx,x,y,w,h,Math.min(r,4));this.ctx.fillStyle=fill;this.ctx.fill();
    if(stroke){this.ctx.strokeStyle=stroke;this.ctx.lineWidth=1;this.ctx.stroke();}
  }
  private paragraph(value:string,x:number,y:number,w:number,size=15,color=COLORS.ink,line=24):number{
    for(const text of this.lines(value,w,size)){this.text(text,x,y,size,color);y+=line;}return y;
  }
  private lines(value:string,w:number,size:number,display=false):string[]{
    this.ctx.font=`400 ${size}px ${display?displayFont():'-apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif'}`;
    const lines:string[]=[];
    const tokens=(value.match(/[A-Za-z0-9]+(?:[./][A-Za-z0-9]+)*|[\s\S]/gu)??[]).flatMap(token=>this.ctx.measureText(token).width>w?[...token]:[token]);
    let current='';for(const char of tokens){if(char==='\n'||this.ctx.measureText(current+char).width>w){
      if(char!=='\n'&&/[，。！？、；：]/.test(char)&&current.length>1){
        const tail=current.match(/[A-Za-z0-9]+(?:[./][A-Za-z0-9]+)*$|.$/u)![0];
        if(tail.length<current.length){lines.push(current.slice(0,-tail.length));current=tail+char;}
        else{lines.push(current);current=char;}
      }
      else{lines.push(current);current=char==='\n'?'':char;}
    }else current+=char;}
    if(current)lines.push(current);return lines;
  }
  private button(id:string,label:string,x:number,y:number,w:number,h:number,run:()=>void,style:'primary'|'secondary'|'quiet'|'danger'='secondary'):void{
    const primary=style==='primary'||style==='danger',pressed=this.gesture?.region?.id===id&&!this.gesture.drag;
    const homePrimary=this.session.page==='home'&&id==='primary',confirmation=id==='modal-confirm'||id==='modal-cancel',matte=homePrimary||confirmation;
    const yy=y+(pressed&&!this.session.profile?.settings.reducedMotion?2*Math.min(1,Math.max(0,(this.now-this.gesture!.started)/80)):0);
    this.ctx.save();
    if(pressed&&!this.session.profile?.settings.reducedMotion){const scale=1-.025*Math.min(1,Math.max(0,(this.now-this.gesture!.started)/80));this.ctx.translate(x+w/2,yy+h/2);this.ctx.scale(scale,scale);this.ctx.translate(-x-w/2,-yy-h/2);}
    drawAncientPanelControl(this.ctx,x,yy,w,h,pressed||primary,style==='danger');
    if(!matte&&primary&&['primary','start-arena','claim','choose-reward'].includes(id)&&!this.session.profile?.settings.reducedMotion){const c=this.ctx;c.save();commandOutline(c,x+3,yy+3,w-6,h-8);c.clip();const phase=(this.now%2600)/2600,xx=x-w*.5+phase*w*2;const shine=c.createLinearGradient(xx,0,xx+w*.3,0);shine.addColorStop(0,'#FFE68000');shine.addColorStop(.5,'#FFE68024');shine.addColorStop(1,'#FFE68000');c.fillStyle=shine;c.fillRect(x,yy,w,h);c.restore();}
    const symbol=id==='pause'?'Ⅱ':id==='back'?'‹':id==='close-camp'?'×':null;
    let size=homePrimary?24:confirmation?18:symbol?25:primary&&w>=140?20:w<90?14:16;
    if(!symbol){this.ctx.font=`${matte?400:650} ${size}px ${displayFont()}`;size=Math.min(size,size*(w-20)/Math.max(1,this.ctx.measureText(label).width));}
    if(matte){const c=this.ctx;c.save();c.font=`400 ${size}px ${displayFont()}`;c.fillStyle=pressed?'#DFC9A5':'#F0DDB8';c.textAlign='center';c.textBaseline='middle';c.shadowBlur=0;c.shadowOffsetX=0;c.shadowOffsetY=0;c.fillText(label,x+w/2,yy+h/2);c.restore();}
    else this.text(symbol??label,x+w/2,yy+h/2,size,primary?'#FFF9EB':'#F3DFC0',650,'center',!symbol);

    this.ctx.restore();
    if(y+h>this.viewport.top&&y<this.viewport.height-this.viewport.bottom)this.regions.push({id,label,x,y,w,h,run});
  }
  private iconButton(id:string,label:string,x:number,y:number,size:number,icon:MobileIcon,run:()=>void,caption=false):void{
    const pressed=this.gesture?.region?.id===id&&!this.gesture.drag,yy=y+(pressed?2:0);
    drawGameControl(this.ctx,x,y,size,icon,pressed);
    if(caption)this.text(label,x+size/2,yy+size+13,12,COLORS.ink,650,'center',true);
    this.regions.push({id,label,x,y,w:size,h:size+(caption?24:0),run});
  }
  private textButton(id:string,label:string,x:number,y:number,w:number,h:number,run:()=>void):void{
    const pressed=this.gesture?.region?.id===id&&!this.gesture.drag;
    drawAncientPanelControl(this.ctx,x,y+3,w,h-6,pressed,id==='forfeit');
    this.text(label,x+w/2,y+h/2+(pressed?2:0),14,pressed?'#efe3c8':'#d8c69e',550,'center',true);
    this.regions.push({id,label,x,y,w,h,run});
  }
  private orderButton(id:ActiveCardId,label:string,x:number,y:number,w:number,run:()=>void):void{
    const c=this.ctx,selected=this.card===id,split=label.lastIndexOf(' '),inventory=label.slice(split+1);
    const pressed=this.gesture?.region?.id===`card-${id}`&&!this.gesture.drag,yy=y+(pressed?2:0);
    const height=54+fieldOrderLift(this.viewport.height,this.viewport.top,this.viewport.bottom);
    const available=inventory!=='锁'&&inventory!=='0';
    c.save();if(!available&&typeof c.filter==='string')c.filter='grayscale(100%)';
    drawOrderCard(c,x,y,w,height,id,selected,pressed,available,this.session.match!.battle.gameMs,!!this.session.profile?.settings.reducedMotion);
    this.text(label.slice(0,split),x+w/2,yy+13,height>70?18:15,available?'#F8E6C0':'#D1D1D1',600,'center',true);
    const badge=inventory==='锁'?'锁':`×${inventory}`;
    this.text(badge,x+w-10,yy+height-13,12,available?'#F8E6C0':'#D1D1D1',650,'right');
    c.restore();
    if(available)this.regions.push({id:`card-${id}`,label,x,y,w,h:height+2,run});
  }

  private wide(id:string,label:string,y:number,run:()=>void,primary=false):void{this.button(id,label,20,y,this.viewport.width-40,50,run,primary?'primary':'secondary');}
  private startScroll(top:number,bottom:number):number{const first=this.regions.length;this.ctx.save();this.ctx.beginPath();this.ctx.rect(0,top,this.viewport.width,bottom-top);this.ctx.clip();return first;}
  private endScroll(first:number,top:number,bottom:number,end:number):void{
    this.ctx.restore();this.maxScroll=Math.max(0,end+this.scroll-bottom);
    if(this.maxScroll>0){const track=bottom-top-8,thumb=Math.max(24,track*track/(track+this.maxScroll));this.ctx.fillStyle=this.nightPanel?'#C1A16E99':'#76533177';this.ctx.fillRect(this.viewport.width-7,top+4+(track-thumb)*this.scroll/this.maxScroll,2,thumb);}
    this.regions=this.regions.flatMap((r,i)=>{if(i<first)return [r];const y=Math.max(top,r.y),edge=Math.min(bottom,r.y+r.h);return edge-y>=44?[{...r,y,h:edge-y}]:[];});
  }
  private returnPlaque(right:number,y:number,run:()=>void,label='返回'):void{
    const width=68,x=right-width;
    const pressed=this.gesture?.region?.id==='back'&&!this.gesture.drag;
    const tagY=y+7+(pressed?2:0);
    drawCommandButton(this.ctx,x,tagY,width,30,false,pressed,this.nightPanel);
    drawMobileIcon(this.ctx,x+15,tagY+15,13,'back',this.nightPanel?'#E2C395':'#563A23');
    this.text('返回',x+43,tagY+15,15,this.nightPanel?'#F5E9D0':'#563A23',650,'center',true);
    this.regions.push({id:'back',label,x,y,w:width,h:44,run});
  }
  private header(title:string,back:(()=>void)|null=()=>{this.session.page='home';}):number{
    const {top,width:w}=this.viewport;
    const titleWidth=Math.min(w-(back?112:32),Math.max(112,title.length*21+32));
    const titleX=back?16:(w-titleWidth)/2;
    if(this.session.page!=='lessons'&&this.session.page!=='leaderboard')drawInkWash(this.ctx,titleX,top+8,titleWidth,38,true,true);
    this.text(title,titleX+titleWidth/2,top+27,title.length>7?20:24,'#F5E9D0',650,'center',true);
    if(back)this.returnPlaque(w-16,top+5,back);
    return top+72;
  }
  private courtyardBackdrop():void{
    const c=this.ctx,{width:w,height:h}=this.viewport;
    if(!drawArt(c,'home',0,0,w,h,'cover'))drawHomeScene(c,0,0,w,h);
    c.fillStyle='rgba(16, 12, 8, 0.55)';c.fillRect(0,0,w,h);
  }
  private open(page:Page):void{this.session.returnPage=this.session.page==='battle'?'pause':this.session.page;if(this.session.page==='battle')void this.session.pause(page);else this.session.page=page;this.cancel();}
  private point(c:Point):Point{return {x:this.board.x+c.x*this.board.k,y:this.board.y+c.y*this.board.k};}
  private campVisual(camp:Camp):{size:number;scale:number;y:number;top:number;roof:number;width:number}{
    const p=this.point(camp),size=Math.max(20,30*this.board.k)*1.12,scale=size/28;
    const artType=this.session.match?.battle.ruleRevision==='1.8'&&camp.type==='fort'?'barracks':camp.type;
    const crop=BATTLE_SPRITE_CROPS[`camp-${artType}-${camp.tier}`],height=([44,51,56] as const)[camp.tier-1]!;
    const width=Math.min(([52,60,66] as const)[camp.tier-1]!,height*crop[2]/crop[3])*scale,paintedHeight=width*crop[3]/crop[2];
    const ridge=Math.min(...CAMP_ROOF_PANELS[artType][camp.tier].flatMap(panel=>panel.map(p=>p[1])));
    return {size,scale,y:p.y+16-22*scale,top:p.y+16-height*scale,roof:p.y+16-paintedHeight*(1-ridge),width};
  }
  private campUpgradeReady(camp:Camp):boolean{return camp.owner==='P'&&camp.tier<3&&camp.garrison>=UPGRADE[camp.tier as 1|2].threshold&&!this.session.match?.battle.awaitingFirstDispatch;}
  private campBadge(camp:Camp):Point&{width:number}{
    const p=this.point(camp);
    // Compact plaque at the gate; keep the building silhouette clear.
    const width=Math.min(this.campVisual(camp).width,campPennantWidth(this.ctx,camp.garrison,!!camp.ability)),margin=width/2+3;
    return {x:Math.max(margin,Math.min(this.viewport.width-margin,p.x+4)),y:p.y+27,width};
  }
  private route(from:Point,to:Point,color:string,animated:boolean,valid=true):void{
    drawTacticalRoute(this.ctx,from,to,color,this.now,!animated,valid);
  }
  private relayMarker(camp:Camp):Rect{
    const p=this.campBadge(camp);
    return {x:Math.max(4,Math.min(this.viewport.width-64,p.x-30)),y:Math.max(this.viewport.top+86,this.campVisual(camp).top-22),w:60,h:18};
  }

  private campAt(x:number,y:number,padding=0,sourceId?:string):Camp|null{
    const candidates=this.session.match?.battle.camps.map(c=>({c,p:this.point(c)})).filter(({c,p})=>{
      if(sourceId&&!neighbors(this.session.match!.battle,sourceId).includes(c.id))return false;
      // Include the building's painted box above its ground point, plus the existing count/tap area.
      const visual=this.campVisual(c),badge=this.campBadge(c);
      const onBuilding=Math.abs(p.x-x)<=Math.max(28,visual.width/2)+padding&&y>=Math.min(p.y-24,visual.top)-padding&&y<=p.y+32+padding;
      // The gate plaque hangs below the building; its tap band starts under the ground line so
      // blank-origin drags beside the camp never select it (see camp touch regression).
      const onBadge=x>=badge.x-badge.width/2-3-padding&&x<=badge.x+badge.width/2+3+padding&&y>=Math.max(p.y+13,badge.y-15)-padding&&y<=badge.y+16+padding;
      return onBuilding||onBadge;
    }).sort((a,z)=>distance(a.p,{x,y})-distance(z.p,{x,y}));
    return candidates?.[0]?.c??null;
  }
  private dragTarget(x:number,y:number,sourceId:string):Camp|null{
    return this.campAt(x,y)??this.campAt(x,y,8,sourceId);
  }
  draw(now:number):void{
    this.now=now;const s=this.session,c=this.ctx,{width:w,height:h}=this.viewport;
    if(s.page==='battle'&&s.page!==this.previousPage&&/^(演示|额外军功|已换一张军图|激励|未完成观看)/.test(this.toastText))this.toastUntil=0;
    this.nightPanel=s.page!=='home'&&s.page!=='battle';
    const artRevision=(getArtRevision()+getFontRevision());
    if(this.renderedArtRevision!==artRevision){this.inputVersion++;this.gesture=null;this.renderedArtRevision=artRevision;}
    if(s.page!==this.previousPage){this.prepareOptionsOpen=false;this.prepareRulesOpen=false;this.scroll=0;this.librarySelection=null;this.maxScroll=0;this.gesture=null;this.selected=null;this.card=null;this.modal=null;this.previousPage=s.page;this.carouselArea=null;this.pageStarted=now;this.pauseDetailsOpen=false;this.rankRulesOpen=false;this.resultDetailsOpen=false;this.cardRulesOpen=false;this.campDetailsOpen=false;this.aboutSection=null;this.aboutRulesOpen=false;this.manualChapter=0;this.manualStarted=null;this.manualChanged=null;this.settingVisuals.clear();}
    const rewardIdentity=JSON.stringify([s.profile?.generation,s.profile?.weekId,s.profile?.choice?.choiceId,s.profile?.choice?.state,s.profile?.choice?.candidateIds,s.restorationVersion]);
    if(this.rewardIdentity!==rewardIdentity){this.rewardIdentity=rewardIdentity;this.selectedChoice=null;}
    const context=this.inputContext();if(this.renderedContext!==null&&this.renderedContext!==context)this.clearInput(false);this.renderedContext=context;this.carouselArea=null;
    this.syncMatch();
    if(s.page!=='home'||s.profile?.choice?.choiceId!==this.passiveReward?.choiceId||s.profile?.choice?.state!=='claimed')this.passiveReward=null;
    if(s.page!=='battle'||s.match?.battle.id!==this.passiveStart?.matchId)this.passiveStart=null;
    if(s.page!=='result'||s.profile?.settings.reducedMotion)this.resultFeedback=null;
    if(this.gesture?.source&&s.match?.battle.camps.find(c=>c.id===this.gesture!.source)?.owner!=='P')this.cancel();
    if(this.preparedWeek!==s.profile?.weekId){if(this.preparedWeek!==null)this.cancel();this.preparedWeek=s.profile?.weekId??null;}
    this.regions=[];c.clearRect(0,0,w,h);c.fillStyle=COLORS.paper;c.fillRect(0,0,w,h);
    if(s.page!=='battle'&&s.page!=='home'&&s.page!=='settings'&&s.page!=='about'&&s.page!=='library'&&s.page!=='lessons'&&(s.page!=='pause'||!s.match))this.courtyardBackdrop();
    if(s.page==='prepare'){this.strategyArt.background(w,h,'field-tent');this.nightPanel=true;}
    if(s.page==='choice'||s.page==='recovery'){drawDeskScene(c,w,h,this.viewport.top,this.viewport.bottom,s.page==='choice'?'orders':'records');this.nightPanel=true;}
    if(s.page==='leaderboard'){drawNoticeScene(c,w,h,this.viewport.top,this.viewport.bottom);this.nightPanel=true;}
    if(!this.viewportUsable){
      if(s.page==='settings'||s.page==='about'||s.page==='library')this.courtyardBackdrop();
      this.clearInput();if(s.page==='battle')void s.suspend();
      this.text('请竖屏使用',w/2,h/2-16,16,COLORS.ink,500,'center');this.text('或调大窗口后继续',w/2,h/2+16,14,COLORS.ink,400,'center');return;
    }
    if(s.page==='loading'){
      const titleWidth=Math.min(w-40,240);
      drawCourtyardHeading(c,(w-titleWidth)/2,h*.38-27,titleWidth,54);
      this.text('谋定山河',w/2,h*.38,34,'#F4DFC0',750,'center',true);
      this.text('正在读取本地记录',w/2,h*.68,16,COLORS.ink,400,'center');
      const art=getArtStatus();
      this.text(art.failed?'部分画面暂用简图':`载入画面 ${art.ready}/${art.total}`,w/2,h*.68+30,13,COLORS.muted,400,'center');
    }
    else if(s.page==='battle')this.battle();
    else if(s.page==='home')this.home();
    else if(s.page==='lessons')this.lessons();
    else if(s.page==='prepare')this.prepare();
    else if(s.page==='loadout')this.loadout();
    else if(s.page==='pause')this.pause();
    else if(s.page==='result'){c.save();const age=now-this.pageStarted;if(age<200&&!s.profile?.settings.reducedMotion)c.translate(Math.sin(age*.17)*2,Math.cos(age*.19)*1.5);this.result();c.restore();}
    else if(s.page==='choice')this.choice();
    else if(s.page==='library')this.library();
    else if(s.page==='ranks')this.ranks();
    else if(s.page==='wardrobe')this.wardrobe();
    else if(s.page==='settings')this.settings();
    else if(s.page==='about')this.about();
    else if(s.page==='recovery')this.recovery();
    else if(s.page==='leaderboard')this.leaderboard();
    if(this.armyPage!==null&&s.page==='pause')this.armyPanel();
    if(this.campDetailsOpen&&this.selected&&s.match)this.campDetailScreen();
    if(this.librarySelection&&(['library','prepare','loadout','result','choice'].includes(s.page)))this.drawCardSheet();
    if(this.toastText&&Date.now()<this.toastUntil&&!this.modal){
      if(this.toastText.startsWith('还剩 30 秒：')||this.toastText.startsWith('新周已开始，')||this.toastText.startsWith('已升至')){
        if(s.page==='battle'){this.box(8,this.viewport.top+48,w-16,14,COLORS.paper,0);this.text(this.toastText,w/2,this.viewport.top+55,12,COLORS.ink,500,'center');}
      }else if(/^(已复制|已打开分享|同图挑战已载入|战役令|分享或复制|未能打开输入|可长按|演示|额外军功|已换一张军图|激励|未完成观看)/.test(this.toastText)&&(s.page==='prepare'||s.page==='result')){
        const report=s.page==='result',y=h-this.viewport.bottom-(report?128:104),height=report?16:26;
        this.box(16,y,w-32,height,'#33291FEE',3);this.text(this.toastText.slice(0,26),w/2,y+height/2,report?10:12,'#EED6AB',400,'center');
      }else{const y=h-this.viewport.bottom-58;this.box(16,y,w-32,44,COLORS.ink,12);this.text(this.toastText.length>26?this.toastText.slice(0,26)+'…':this.toastText,w/2,y+22,14,'#FFFFFF',400,'center');}
    }
    if(s.busy){this.box(w-100,this.viewport.top+54,84,28,COLORS.surface,8);this.text('保存中…',w-58,this.viewport.top+68,12,COLORS.muted,400,'center');}
    const invitation=s.challengeInvitation;
    if(invitation&&invitation!==this.shownInvitation&&!this.modal&&!s.busy&&!['battle','loading','recovery'].includes(s.page)){
      const challenge=parseCampaign(invitation);
      if(challenge){
        this.shownInvitation=invitation;
        const score=challenge.score,info=`${TOPOLOGY_NAMES[challenge.topology.template]} · ${challenge.durationMs/60000} 分钟 · ${challenge.difficulty==='beginner'?'入门':'普通'}电脑`;
        this.modal={title:'好友挑战帖',body:`${info}。${score?`好友目标：${score.camps} 城／${score.troops} 兵。`:'邀你同图一战。'}${s.challengeBlocked?'当前有对局或战赏待处理，挑战帖已保留。':!s.profile?.tutorialFirstWins.includes('L01')?'请先完成首关练兵。':'按相同地图和种子开局，兵法各自携带。'}`,label:s.challengeBlocked?'保留挑战':'接受挑战',run:()=>void s.acceptChallenge(invitation)};
      }
    }
    const honors=s.profile?.weeklyHonors,honorsKey=honors?`${s.profile!.generation}:${honors.weekId}:${s.restorationVersion}`:null;
    if(honors&&!honors.acknowledged&&honorsKey!==this.shownWeeklyHonors&&!this.modal&&!s.busy&&!['battle','loading','recovery'].includes(s.page)){
      this.shownWeeklyHonors=honorsKey;this.openWeeklyHonors();
    }
    if(this.modal!==this.shownModal){this.shownModal=this.modal;this.modalStarted=now;this.modalScroll=0;}
    if(this.modal){this.nightPanel=true;this.drawModal();}
    const modal=this.modal,armyPage=this.armyPage,choice=this.selectedChoice,campDetails=this.campDetailsOpen,selected=this.selected,rankRules=this.rankRulesOpen,prepareRules=this.prepareRulesOpen,prepareOptions=this.prepareOptionsOpen,aboutSection=this.aboutSection,aboutRules=this.aboutRulesOpen,manualChapter=this.manualChapter,manualStarted=this.manualStarted,resultDetails=this.resultDetailsOpen,cardRules=this.cardRulesOpen,pauseDetails=this.pauseDetailsOpen;
    this.regions=this.regions.map(r=>({...r,run:()=>{if(artRevision===(getArtRevision()+getFontRevision())&&context===this.inputContext()&&modal===this.modal&&armyPage===this.armyPage&&choice===this.selectedChoice&&campDetails===this.campDetailsOpen&&selected===this.selected&&rankRules===this.rankRulesOpen&&prepareRules===this.prepareRulesOpen&&prepareOptions===this.prepareOptionsOpen&&aboutSection===this.aboutSection&&aboutRules===this.aboutRulesOpen&&manualChapter===this.manualChapter&&manualStarted===this.manualStarted&&resultDetails===this.resultDetailsOpen&&cardRules===this.cardRulesOpen&&pauseDetails===this.pauseDetailsOpen)r.run();}}));
  }
  private openWeeklyHonors():void{
    const honors=this.session.profile?.weeklyHonors;if(!honors)return;
    this.modal={title:'周结算封赏',emphasis:`永久军功 +${honors.appliedMerit}`,body:weeklyHonorsBody(honors),label:'启程新周',cancelLabel:'稍后',run:()=>{void this.session.acknowledgeWeeklyHonors(honors.weekId).then(ok=>{if(ok)this.session.weekNotice=false;});}};
  }
  private primaryAction():void{
    const s=this.session;if(s.busy)return;s.primary();
    if(s.page==='prepare')void s.startFormal();
  }
  private paintedHome():boolean{
    const s=this.session,p=s.profile!,{width:w,height:h,top,bottom}=this.viewport,c=this.ctx;
    if(!drawArt(c,'home',0,0,w,h,'cover'))drawHomeScene(c,0,0,w,h);
    drawHomeAtmosphere(c,w,h,this.now-this.pageStarted,p.settings.reducedMotion);
    const shade=c.createLinearGradient(0,0,0,h);shade.addColorStop(0,'#161310B8');shade.addColorStop(.23,'#18141012');shade.addColorStop(.69,'#18141000');shade.addColorStop(1,'#171311ED');c.fillStyle=shade;c.fillRect(0,0,w,h);
    this.nightPanel=true;
    const art=this.strategyArt;
    art.text('谋定山河',w/2-12,top+29,Math.min(38,(w-100)/5),'#F1DFB9');
    this.textButton('settings','设置',w-64,top+7,48,44,()=>this.open('settings'));
    const rank=rankName(p.rankPoints),rankWidth=w-168;
    art.text(rank,28,top+79,this.lines(rank,rankWidth-8,14).length>1?11:14,'#D5B980','left');
    this.regions.push({id:'rank-card',label:rank,x:24,y:top+57,w:rankWidth,h:44,run:()=>this.open('ranks')});
    art.line(24,top+106,w-24,top+106,'#C4A26A55');
    if(p.latestResult||p.choice?.state==='pending'){
      const label=p.choice?.state==='pending'?'待领战赏':'查看战报';
      this.textButton('home-result',label,w-132,top+57,108,44,()=>{s.page=p.latestResult?'result':'choice';});
    }
    const navY=h-bottom-78,navWidth=(w-48)/4;
    c.fillStyle='#16120FC9';c.fillRect(0,navY-8,w,86);art.line(24,navY-8,w-24,navY-8,'#C4A26A55');
    for(const [i,[id,label,kind,page]]of ([['lessons','练兵','lessons','lessons'],['library','兵法','cards','library'],['wardrobe','武库','cards','wardrobe'],['leaderboard','周榜','leaderboard','leaderboard']] as const).entries()){
      const x=24+navWidth*(i+.5),pressed=this.gesture?.region?.id===id&&!this.gesture.drag;
      drawAncientPanelControl(c,24+navWidth*i+2,navY,navWidth-4,66,pressed);
      if(id==='wardrobe')drawCommanderSeal(c,x,navY+18,14,p.cosmetics?.title??'rookie');else drawHomeEntryIcon(c,x,navY+18,28,kind,pressed);art.text(label,x,navY+49+(pressed?1:0),15,'#F1DFB9');
      if(i<3)art.line(24+navWidth*(i+1),navY+10,24+navWidth*(i+1),navY+52,'#C4A26A33');
      this.regions.push({id,label,x:24+navWidth*i,y:navY,w:navWidth,h:66,run:()=>this.open(page)});
    }
    const primaryY=h-bottom-158,mapY=primaryY-52,noticeBottom=mapY-10,noticeTop=top+116,noticeWidth=Math.min(300,w-48),noticeX=(w-noticeWidth)/2;
    this.nightPanel=true;
    const first=this.startScroll(noticeTop,noticeBottom);let row=noticeTop-this.scroll;
    if(!p.tutorialFirstWins.includes('L01')&&!s.weekNotice){
      this.text('第一课 · 拖兵夺城',w/2,row+35,22,'#F0D9AD',600,'center',true);
      row=this.paragraph('按住己方城池，拖向邻城即可出兵。',noticeX+12,row+68,noticeWidth-24,15,'#E6CE9C',25)+16;
    }else if(!s.weekNotice){row=this.paragraph('周一清零：兵法、库存、周胜',noticeX+8,row+14,noticeWidth-16,12,'#C6B493',19)+2;
    row=this.paragraph('军功与历史最高保留；外观永存',noticeX+8,row,noticeWidth-16,12,'#E6CE9C',19)+16;}
    if(p.weeklyHonors){this.button('week-honors','查阅周结算封赏',noticeX,row,noticeWidth,46,()=>this.openWeeklyHonors());row+=58;}
    if(this.passiveReward){
      const reward=this.passiveReward,level=p.passiveLevels[reward.cardId];reward.started??=this.now;
      const rewardWidth=noticeWidth,lines=this.lines(`当前生效 ${level} 层`,rewardWidth-24,14),height=112+lines.length*21+(reward.cardId==='fortification'?22:0);
      this.box(noticeX,row,rewardWidth,height,'#211B16EF',4,'#96734588');passiveRewardSymbol(c,noticeX+24,row+26,15,reward.cardId,(this.now-reward.started)/250,p.settings.reducedMotion);
      this.text(CARDS[reward.cardId].name,noticeX+47,row+26,17,COLORS.ink,650);
      let yy=this.paragraph(`当前生效 ${level} 层`,noticeX+12,row+59,rewardWidth-24,14,COLORS.player,21);
      const limit=reward.cardId==='logistics'?15:20,label=reward.cardId==='farming'?'产兵':reward.cardId==='logistics'?'移速':'容量';
      yy=this.paragraph(`当前${label}加成 +${(asNumber(passiveBonus(limit,level))*100).toFixed(2)}%`,noticeX+12,yy+4,rewardWidth-24,12,COLORS.player,20);
      if(reward.cardId==='fortification'){const capacity=(level:number)=>campCapacity({tier:1},{passives:{...p.passiveLevels,fortification:level}});this.paragraph(`当前一级容量 ${capacity(level)}`,noticeX+12,yy+3,rewardWidth-24,12,COLORS.ink,20);}
      row+=height+12;
    }
    if(s.weekNotice){
      const nw=noticeWidth;this.box(noticeX,row,nw,168,'#211B16EF',4,'#96734588');this.text('新周开启',noticeX+12,row+25,17,COLORS.ink,650);
      this.paragraph('旧锦囊、兵法、待选已到期',noticeX+12,row+54,nw-24,13,COLORS.muted,20);
      this.paragraph('军功与历史最高保留',noticeX+12,row+88,nw-24,12,COLORS.player,18);
      this.text('外观永久收藏 · 周一不清零',noticeX+12,row+110,11,'#E6CE9C');
      this.textButton('dismiss-week','知道了',noticeX+12,row+120,nw-24,44,()=>{s.weekNotice=false;});row+=180;
    }
    this.endScroll(first,noticeTop,noticeBottom,row+12);
    this.button('primary',s.error?'恢复军册':p.activeMatch?'继续对战':!p.tutorialFirstWins.includes('L01')?'开始首战 · 拖兵夺城':'出征迎战',24,primaryY,w-48,56,()=>{if(s.error||p.activeMatch||!p.tutorialFirstWins.includes('L01'))this.primaryAction();else if(p.choice?.state==='pending'||p.latestResult&&!p.latestResult.resultAcknowledged)this.open('prepare');else this.primaryAction();},'primary');
    if(p.tutorialFirstWins.includes('L01'))this.textButton('home-prepare','帐前军议  ›',w/2-70,mapY,140,44,()=>this.open('prepare'));
    else this.text('无需配置 · 点击即入战场',w/2,mapY+22,13,'#D4BF9A',400,'center');
    this.nightPanel=false;
    return true;
  }
  private cardPainting(id:CardId,x:number,y:number,w:number,h:number):void{
    drawOrderMount(this.ctx,x,y,w,h);
    drawStrategyIllustration(this.ctx,x+4,y+4,w-8,h-8,id);
  }
  private home():void{this.paintedHome();}
  private commanderPlate(y:number):void{
    const p=this.session.profile,c=p?.cosmetics??defaultCosmetics(),title=TITLES.find(t=>t.id===c.title)!,skin=SKINS.find(s=>s.id===c.skin)!,w=this.viewport.width;
    this.box(24,y,w-48,42,'#2C241EE8',3,'#96784B');drawCommanderSeal(this.ctx,46,y+20,15,c.title);
    this.text(title.name,70,y+14,14,'#E9D2A6',600,'left',true);this.text(`军阵 · ${skin.name}`,70,y+31,10,'#C4B394');
  }
  private rewardPrompt(placement:AdPlacement):void{
    const s=this.session;if(!s.rewardsEnabled||s.rewardBusy)return;
    this.modal={title:s.rewardDemo?'激励演示':'观看激励',body:s.rewardDemo?'当前为演示模式，不播放真实广告。完成后仅增加军功或换地图，不增加战斗属性。':'完整观看后领取额外军功或换地图；未完成不发放。不会增加战斗属性。',label:s.rewardDemo?'完成演示':'开始观看',run:()=>void s.watchReward(placement)};
  }
  private wardrobe():void{
    const s=this.session,p=s.profile!,c=p.cosmetics??defaultCosmetics(),w=this.viewport.width,top=this.header('武库 · 名将录'),bottom=this.viewport.height-this.viewport.bottom-8;
    const first=this.startScroll(top-8,bottom);let row=top-this.scroll;
    row=this.paragraph('只添风采，不加兵力、产速或伤害。',24,row,w-48,13,'#DDC89F',21)+8;
    row=this.paragraph('永久收藏 · 周一不清零',24,row,w-48,14,'#E9CD8D',22)+10;
    row=this.paragraph(`历史最高 ${p.highestRankPoints} 军功 · 已记录累计 ${knownWins(p)} 冠`,24,row,w-48,12,'#B8A68A',20)+12;
    if(s.match)row=this.paragraph('本局进行中，结束后可更换外观。',24,row,w-48,12,'#D3B581',20)+12;
    this.commanderPlate(row);row+=66;
    this.text('主帅名帖',24,row,20,'#EAD4A6',600,'left',true);row+=23;
    for(const t of TITLES){
      const open=c.unlockedTitles.includes(t.id),selected=c.title===t.id;
      this.box(20,row,w-40,126,'#2D241DEB',4,selected?'#BD9B60':'#766044');drawCommanderSeal(this.ctx,49,row+31,20,t.id);
      this.text(t.name,80,row+25,18,'#EAD5B2',600,'left',true);
      this.text(t.merit?`最高 ${t.merit} 军功 或 累计 ${t.wins} 冠`:'初始解锁 · 永久拥有',80,row+49,w<340?10:12,'#BEAD90');
      this.button(`title-${t.id}`,selected?'已佩戴':open?'佩戴名帖':'尚未解锁',32,row+70,w-64,44,()=>{if(open&&!s.match)void s.equipCosmetic('title',t.id);else if(!open)this.notify('达到任一条件即可永久解锁');},selected?'secondary':'quiet');row+=138;
    }
    this.text('军阵外观',24,row+10,20,'#EAD4A6',600,'left',true);row+=34;
    for(const skin of SKINS){
      const open=c.unlockedSkins.includes(skin.id),selected=c.skin===skin.id;
      this.box(20,row,w-40,160,'#2D241DEB',4,selected?'#BD9B60':'#766044');
      marchingSoldier(this.ctx,58,row+42,'cavalry','P',1.1);drawCosmeticTrail(this.ctx,58,row+42,0,skin.id,this.now,p.settings.reducedMotion);
      this.text(skin.name,94,row+25,18,'#EAD5B2',600,'left',true);
      this.text(skin.merit?`最高 ${skin.merit} 军功 或 ${skin.wins} 冠`:'初始解锁',94,row+49,w<340?10:12,'#BEAD90');
      this.text(skin.detail,32,row+81,w<340?11:12,'#CDBB9C');
      this.button(`skin-${skin.id}`,selected?'已披挂':open?'披挂军阵':'尚未解锁',32,row+103,w-64,44,()=>{if(open&&!s.match)void s.equipCosmetic('skin',skin.id);else if(!open)this.notify('达到任一条件即可永久解锁');},selected?'secondary':'quiet');row+=174;
    }
    this.endScroll(first,top-8,bottom,row);
  }
  private miniature(mapId:MapId,y:number,height:number):void{
    const m=mapId.startsWith('A')?this.session.formalMap:MAPS[mapId],w=this.viewport.width,k=Math.min((w-56)/360,height/540),x=(w-360*k)/2;
    const centers=m.camps.map(c=>({x:x+c.x*k-20,y:c.y*k}));
    const routes=m.roads.map(([a,z])=>({from:centers[m.camps.findIndex(c=>c.id===a)]!,to:centers[m.camps.findIndex(c=>c.id===z)]!}));
    const landforms=battlefieldLandforms(w-40,height,centers,routes,mapId,m.river?{river:m.river.map(p=>({x:x+p.x*k-20,y:p.y*k})),scale:k}:undefined);
    this.ctx.save();rounded(this.ctx,20,y,w-40,height,12);this.ctx.clip();this.ctx.translate(20,y);const paintedTerrain=drawTerrain(this.ctx,w-40,height,centers,mapId,routes);drawBattlefieldLandforms(this.ctx,landforms,mapId,paintedTerrain);this.ctx.restore();
    drawRoads(this.ctx,{mapId,ruleRevision:'1.6',camps:m.camps,...(mapId.startsWith('A')?{topology:this.session.nextTopology}:{})},p=>({x:x+p.x*k,y:y+p.y*k}),null,Math.max(.55,k));
    this.ctx.save();rounded(this.ctx,20,y,w-40,height,12);this.ctx.clip();this.ctx.translate(20,y);drawBattlefieldBridges(this.ctx,landforms);this.ctx.restore();
    this.ctx.save();this.ctx.strokeStyle='#604926';this.ctx.lineWidth=2;rounded(this.ctx,20,y,w-40,height,4);this.ctx.stroke();this.ctx.strokeStyle='#17100B60';this.ctx.lineWidth=6;rounded(this.ctx,24,y+4,w-48,height-8,3);this.ctx.stroke();this.ctx.restore();
    const abilities=mapId.startsWith('A')?cityAbilityLayout(m,this.session.nextTopology.seed,this.session.nextTopology.version):null;
    for(const c of m.camps){drawBattleBuilding(this.ctx,x+c.x*k,y+c.y*k,Math.min(28,Math.max(20,height*.09)),c,!!abilities);if(abilities){this.ctx.save();this.ctx.translate(x+c.x*k+12,y+c.y*k-10);this.ctx.scale(.72,.72);drawCityAbilityBadge(this.ctx,{x:0,y:0},abilities.get(c.id)!);this.ctx.restore();}}
  }
  private lessons():void{
    const s=this.session,p=s.profile,{width:w,height:h,bottom}=this.viewport,c=this.ctx;
    if(!drawArt(c,'drill-yard',0,0,w,h,'cover'))this.courtyardBackdrop();
    yardAtmosphere(c,w,h,this.now-this.pageStarted,!!p?.settings.reducedMotion);
    c.fillStyle='rgba(16, 12, 8, 0.55)';c.fillRect(0,0,w,h);
    const y=this.header('练兵场');
    const start=y+28,edge=h-bottom,spacing=138,ids=['L01','L02','L03'] as const;
    this.text('三关习兵',22,y+5,14,COLORS.ink,550);this.text(`已通关 ${p?.tutorialFirstWins.length??0} / 3`,w-22,y+5,13,COLORS.muted,500,'right');
    const first=this.startScroll(start,edge);
    for(const [i,id]of ids.entries()){
      const row=start+i*spacing-this.scroll,open=p?lessonOpen(p,id):id==='L01',won=p?.tutorialFirstWins.includes(id),tx=122,tw=w-tx-36;
      drawWarmCard(c,16,row,w-32,124);
      c.fillStyle='#93836826';c.beginPath();c.ellipse(72,row+91,39,12,0,0,Math.PI*2);c.fill();
      building(c,68,row+80,38,(['barracks','fort','relay'] as const)[i]!,i===0?1:2,open?'P':null);
      this.text(['壹','贰','叁'][i]!,43,row+26,14,'#E4B675',650,'center',true);
      this.text(MAPS[id].name,tx,row+28,w<340?16:18,COLORS.ink,650,'left',true);
      this.text(won?'已通关':open?['派兵 · 夺城','塔营 · 升级','整编 · 驰援'][i]!: `先通关第 ${i} 关`,tx,row+52,12,won?COLORS.player:COLORS.muted,500);
      this.button(`lesson-${id}`,won?'重玩':open?'进入':'未解锁',tx,row+67,Math.min(112,tw),44,()=>{if(open)void s.start(id);else this.notify('先完成上一课，即可解锁');},open?'primary':'quiet');
    }
    let end=start+ids.length*spacing-this.scroll;
    end=this.paragraph('首胜解锁选策资格，不直接赠卡。',26,end+8,w-52,13,COLORS.muted,21)+20;
    if(s.error||p?.activeMatch||p?.choice?.state==='pending'||(p?.latestResult&&!p.latestResult.resultAcknowledged))end=this.paragraph('本次为无奖励练兵，原对局和待领策略保留。',24,end,w-48,13,COLORS.muted,21)+12;
    this.endScroll(first,start,edge,end+12);
  }
  private prepare():void{
    const s=this.session,p=s.profile!,{width:w,height:h,bottom}=this.viewport,top=this.header('帐前军议'),startY=h-bottom-76,edge=startY-32;
    const first=this.startScroll(top-8,edge);let row=top-this.scroll;
    this.text(s.challenge?'好友同图挑战':s.formalMap.name,26,row+14,24,'#E9CC91',650,'left',true);
    this.text(`四方争雄 · ${s.aiDifficulty==='beginner'?'入门':'普通'}电脑 · 六策皆备`,26,row+42,13,'#C9B693');
    const mh=Math.max(108,Math.min(220,(edge-top)*.38));
    this.miniature(s.formalMap.id,row+58,mh);row+=mh+72;
    if(s.challenge)row=this.paragraph('同地图、同种子 · 兵法各自携带',26,row,w-52,12,'#E5C98B',19)+8;
    if(s.deferredChallenge){this.button('campaign-deferred','载入好友挑战帖',22,row,w-44,44,()=>void this.importCampaign());row+=52;}
    this.button('prepare-options',this.prepareOptionsOpen?'军图与赛制 · 收起 ▴':'军图与赛制 · 自定义 ▾',22,row,w-44,46,()=>{this.prepareOptionsOpen=!this.prepareOptionsOpen;this.scroll=0;},this.prepareOptionsOpen?'primary':'secondary');row+=54;
    if(this.prepareOptionsOpen){
      drawWarmCard(this.ctx,20,row,w-40,242);
      const templates=['radial','pass','poisson'] as const,tw=(w-64)/3;
      for(const [i,template]of templates.entries())this.button(`map-${template}`,TOPOLOGY_NAMES[template],26+i*(tw+6),row+10,tw,44,()=>s.selectMap(template),s.selectedTemplate===template?'primary':'quiet');
      const half=(w-60)/2;
      this.button('map-mode',s.mapMode==='preset'?'固定阵型 · 切换':'随机生成 · 切换',26,row+64,half,44,()=>s.selectMap(s.selectedTemplate,s.mapMode==='preset'?'random':'preset'),'quiet');
      this.button('map-reroll','随机换一张',34+half,row+64,half,44,()=>s.rerollMap(),'quiet');
      this.button('prepare-duration',s.matchDuration===180000?'快战 3 分钟':'标准 4 分钟',26,row+118,half,44,()=>s.selectDuration(s.matchDuration===180000?240000:180000),'quiet');
      this.button('prepare-difficulty',s.aiDifficulty==='beginner'?'入门 · 切换':'普通 · 切换',34+half,row+118,half,44,()=>s.selectDifficulty(s.aiDifficulty==='beginner'?'normal':'beginner'),'quiet');
      this.button('campaign-import','输入地图码',26,row+180,half,44,()=>void this.importCampaign(),'quiet');
      this.button('campaign-copy','分享战役',34+half,row+180,half,44,()=>{const code=s.preparationCode();if(code)void this.share({title:'谋定山河 · 同图挑战',code});},'quiet');row+=254;
      if(s.rewardsEnabled&&!s.challenge){this.button('reward-map',s.rewardBusy?'激励处理中…':s.rewardDemo?'演示激励 · 换一张军图':'观看激励 · 换一张军图',22,row,w-44,44,()=>this.rewardPrompt('map-reroll'),'quiet');row+=56;}
      row=this.paragraph(s.challenge?'改动地图或赛制将退出好友挑战。':s.formalMap.description,26,row,w-52,12,'#C9B693',20)+12;
      this.commanderPlate(row);row+=60;
    }
    this.button('prepare-rules',this.prepareRulesOpen?'兵法与军规 · 收起 ▴':'兵法与军规 · 查看 ▾',22,row,w-44,46,()=>{this.prepareRulesOpen=!this.prepareRulesOpen;this.scroll=0;},this.prepareRulesOpen?'primary':'secondary');row+=58;
    if(this.prepareRulesOpen){
      if(!s.challenge||s.challenge.engagementVersion===1)row=this.paragraph(`破城赏赐：每占一城，己方各冷却中的六策立即减 ${ENGAGEMENT_V1.captureCooldownMs/1000} 秒；守备营驻军减伤 ${ENGAGEMENT_V1.guardReductionPercent}%，与木垒／坚壁取较强值。`,26,row,w-52,13,'#E7C886',22)+12;
      row=this.paragraph('城多者胜，城数相同则较兵力。六策独立冷却，不消耗库存；城防能力随占领转移。',26,row,w-52,13,'#E7D1AD',22)+12;
      const half=(w-52)/2;
      for(const [i,id]of ALL_ACTIVE_IDS.entries()){
        this.button(`prepare-card-${id}`,`${CARDS[id].short} · ${TACTICS[id].cooldown/1000} 秒`,22+(i%2)*(half+8),row+Math.floor(i/2)*52,half,44,()=>this.openCardDetails(id),'quiet');
      }
      row+=166;
      for(const id of PASSIVE_IDS){this.button(`prepare-card-${id}`,`${CARDS[id].name} · ${count(p.passiveLevels[id])} 层`,22,row,w-44,44,()=>this.openCardDetails(id),'quiet');row+=52;}
      row=this.paragraph(`最后 ${s.matchDuration/4000} 秒进入决战：自然产兵 ×1.5，新出征移速 ×1.25（上限 48）。独立冠军 +30 并选兵法；第二 +15、第三 +5，需成功派兵且战斗满 60 秒自然结算；第四、并列第一与放弃为 0。`,26,row,w-52,13,'#C9B693',22)+16;
      for(const id of CITY_ABILITY_IDS){drawCityAbilityBadge(this.ctx,{x:34,y:row+12},id);row=this.paragraph(CITY_ABILITIES[id].description,54,row+12,w-80,12,'#C9B693',19)+18;}
      this.wide('prepare-library','详阅兵法',row,()=>this.open('library'));row+=60;
    }
    this.endScroll(first,top-8,edge,row);
    this.regions=this.regions.filter(r=>r.h>=44);
    this.ctx.fillStyle='#17120FF2';this.ctx.fillRect(0,edge+1,w,h-edge);
    this.text(`${s.formalMap.name} · ${s.matchDuration/60000} 分钟`,w/2,startY-12,12,'#D8BD85',500,'center');
    this.button('start-arena',s.challenge?'接受挑战 · 开始':'快速开始',20,startY,w-40,60,()=>{void s.startFormal();},'primary');
  }
  private loadout():void{
    const s=this.session,{width:w,height:h,top,bottom}=this.viewport,a=this.strategyArt;
    a.background(w,h,'field-tent');this.nightPanel=true;this.strategyHeader('军令一览',()=>{s.page='prepare';});
    const start=top+66,end=h-bottom-76,first=this.startScroll(start,end),y=start-this.scroll,half=(w-48)/2;
    this.text('六策皆可用，临阵自由施策',w/2,y+10,16,'#F2D7A7',600,'center',true);
    for(const [i,id]of ALL_ACTIVE_IDS.entries()){
      const x=20+(i%2)*(half+8),cy=y+42+Math.floor(i/2)*166;
      a.card(id,x,cy,half,112);this.text(TACTICS[id].role,x+half/2,cy+130,14,'#F1D9AF',600,'center');
      this.text(`${TACTICS[id].cooldown/1000} 秒冷却`,x+half/2,cy+150,12,'#BDA887',400,'center');
      this.regions.push({id:`loadout-card-${id}`,label:`查看${CARDS[id].name}`,x,y:cy,w:half,h:158,run:()=>this.openCardDetails(id)});
    }
    this.endScroll(first,start,end,y+550);
    this.wide('loadout-start','出征',h-bottom-54,()=>{if(!s.busy)void s.startFormal();},true);
  }
  private battle(interactive=true):void{
    const s=this.session,b=s.match!.battle,{width:w,height:h,top,bottom}=this.viewport;
    this.decisiveAtmosphere.update(b);
    // Preserve the existing board framing and header clearance.
    const boardTop=top+this.boardHeaderHeight,footer=72,boardHeight=h-bottom-footer-boardTop;const k=this.boardScale;
    this.board={x:(w-360*k)/2,y:boardTop+(boardHeight-540*k)/2,k};
    const nightPanel=this.nightPanel;this.nightPanel=false;
    const terrainPoint=(p:Point)=>this.point(p);
    const map=battleMap(b);
    const terrainEdges=b.ruleRevision!=='1.5'?map.roads:b.camps.flatMap((c,i)=>b.camps.slice(i+1).map(z=>[c.id,z.id] as const));
    const terrainRoutes=terrainEdges.flatMap(([a,z])=>{const from=b.camps.find(c=>c.id===a),to=b.camps.find(c=>c.id===z);return from&&to?[{from:terrainPoint(from),to:terrainPoint(to)}]:[];});
    const centers=b.camps.map(terrainPoint),landforms=b.ruleRevision!=='1.5'?battlefieldLandforms(w,h-bottom-footer,centers,terrainRoutes,b.mapId,map.river?{river:map.river.map(terrainPoint),scale:k}:undefined):null;
    const paintedTerrain=drawTerrain(this.ctx,w,h,centers,b.mapId,terrainRoutes,true);
    if(landforms){this.ctx.save();this.ctx.beginPath();this.ctx.rect(0,0,w,h-bottom-footer);this.ctx.clip();drawBattlefieldLandforms(this.ctx,landforms,b.mapId,paintedTerrain);this.ctx.restore();}
    const pausePressed=this.gesture?.region?.id==='pause'&&!this.gesture.drag;
    if(interactive){
      this.regions.push({id:'pause',label:'暂停',x:12,y:top+2,w:44,h:44,run:()=>{this.cancel();void s.pause();}});
    }
    const stats=battleStats(b),owned=stats.find(st=>st.faction==='P')!.camps;
    const alert=this.threats.update(b);if(alert.fresh&&s.page==='battle')this.onThreat();
    drawFieldHeader(this.ctx,w,top,b.deadlineMs!==null?time(b.deadlineMs-b.gameMs):time(b.gameMs),standingSummary(b),b.ruleRevision==='1.5'?'':map.name,pausePressed,stats,b.deadlineMs!==null&&b.deadlineMs-b.gameMs<=30000,isDecisive(b)?{clock:b.gameMs,reduced:!!s.profile?.settings.reducedMotion}:undefined);
    const order=[...this.effects].reverse().find(({event:e,created})=>e.faction==='P'&&b.gameMs>=created&&b.gameMs-created<600&&ALL_ACTIVE_IDS.includes(e.reason as ActiveCardId)&&(e.type==='card'||e.type==='dispatch'&&e.reason==='march'));
    if(order&&!isDecisive(b)&&!(b.deadlineMs!==null&&b.deadlineMs-b.gameMs<=30000)){const id=order.event.reason as ActiveCardId;this.box(w/2-58,top+82,116,20,'#F1E9D8E3',8);cardSymbol(this.ctx,w/2-45,top+92,8,id);this.text(CARDS[id].name,w/2+9,top+92,12,COLORS.ink,650,'center');}
    else if(b.ruleRevision==='1.5')this.text('旧版直达',w/2,top+49,10,COLORS.muted,500,'center');
    const selected=b.camps.find(c=>c.id===this.selected);
    const g=this.gesture,source=g?.source?b.camps.find(c=>c.id===g.source):undefined;
    if(g)this.updateRelayGesture(g);
    const via=g?.relayVia?b.camps.find(c=>c.id===g.relayVia):undefined;
    const target=g?(g.drag&&g.source?this.dragTarget(g.point.x,g.point.y,via?.id??g.source):this.campAt(g.point.x,g.point.y)):null;
    const relayValid=!!via&&!!target&&target.id!==source?.id&&target.id!==via.id&&neighbors(b,via.id).includes(target.id);
    const previewTarget=via??target;
    const preview=source&&g?.drag&&!g.region?.id.startsWith('upgrade-camp-')&&(!this.card||this.card==='march')?dispatchPreview(b,source,previewTarget,this.card==='march'):null;
    const roadSource=this.gesture?.source??(selected?.owner==='P'?selected.id:null);
    drawRoads(this.ctx,b,p=>this.point(p),roadSource,k);
    for(const army of b.armies)if(army.relayTargetId){const via=b.camps.find(c=>c.id===army.targetId)!,end=b.camps.find(c=>c.id===army.relayTargetId)!;this.route(this.point(via),this.point(end),'#B59152',false,true);}
    if(b.awaitingFirstDispatch){
      const source=this.point(b.camps.find(c=>c.id==='L01-P1')!),target=this.point(b.camps.find(c=>c.id==='L01-N1')!);
      this.ctx.strokeStyle=COLORS.player;this.ctx.lineWidth=3;this.ctx.setLineDash([5,6]);this.ctx.beginPath();this.ctx.moveTo(source.x,source.y);this.ctx.lineTo(target.x,target.y);this.ctx.stroke();this.ctx.setLineDash([]);
      const t=s.page!=='battle'||s.profile?.settings.reducedMotion?.5:(this.now%1700)/1700;this.ctx.fillStyle=COLORS.player;this.ctx.beginPath();this.ctx.arc(source.x+(target.x-source.x)*t,source.y+(target.y-source.y)*t,6,0,Math.PI*2);this.ctx.fill();
    }
    if(g?.drag&&source?.owner==='P'&&preview){
      const color=preview.valid?(preview.towerIds.length?'#F07943':COLORS.player):COLORS.muted;
      this.route(this.point(source),preview.valid&&previewTarget?this.point(previewTarget):g.point,color,!s.profile?.settings.reducedMotion,preview.valid);
      if(via)this.route(this.point(via),target?this.point(target):g.point,'#D9B66F',!s.profile?.settings.reducedMotion,relayValid);
      for(const id of preview.towerIds){const tower=b.camps.find(c=>c.id===id)!,p=this.point(tower);this.ctx.strokeStyle=COLORS.enemy1;this.ctx.lineWidth=1;this.ctx.setLineDash([3,5]);this.ctx.beginPath();this.ctx.arc(p.x,p.y,weaponRange(weaponOf(b,tower)!)*k,0,Math.PI*2);this.ctx.stroke();this.ctx.setLineDash([]);}
    }
    if(landforms?.river)drawRiverFlow(this.ctx,landforms.river.points,landforms.river.width,b.gameMs,!!s.profile?.settings.reducedMotion);
    if(landforms){this.ctx.save();this.ctx.beginPath();this.ctx.rect(0,0,w,h-bottom-footer);this.ctx.clip();drawBattlefieldBridges(this.ctx,landforms,map.roads.flatMap(([a,z],i)=>a===roadSource||z===roadSource?[i]:[]));this.ctx.restore();}
    drawSampleGround(this.ctx,b,p=>this.point(p),k);
    this.ctx.save();this.ctx.beginPath();this.ctx.rect(0,top+82,w,h-bottom-footer-top-82);this.ctx.clip();
    for(const camp of b.camps){const radius=visibleWeaponRange(b,camp,camp===selected);if(radius===null)continue;
      const p=this.point(camp);this.ctx.strokeStyle=camp===selected?'#E8D6A8CC':factionColor(camp.owner)+'66';this.ctx.fillStyle=camp===selected?'#E8D6A810':factionColor(camp.owner)+'0A';this.ctx.lineWidth=camp===selected?1.5:1;this.ctx.beginPath();this.ctx.arc(p.x,p.y,radius*k,0,Math.PI*2);this.ctx.fill();this.ctx.setLineDash([5,5]);this.ctx.stroke();this.ctx.setLineDash([]);
    }this.ctx.restore();
    const crowded=b.armies.length>40,animateMarch=!crowded&&!s.profile?.settings.reducedMotion;
    if(crowded||s.profile?.settings.reducedMotion)this.retreats.reset();
    const accents=this.activeAccents(),towerAims=new Map<string,number>(),bowLifts=new Map<string,number>();
    if(!s.profile?.settings.reducedMotion)for(const {event:e,created}of this.effects){
      const age=b.gameMs-created;if(age<0||age>=300||!accents.has(e.id))continue;
      if(e.type==='tower-shot'&&e.sourceId&&e.position){
        const source=b.camps.find(c=>c.id===e.sourceId);if(source&&source.owner===e.faction){const p=this.point(source),q=this.point(e.position);towerAims.set(source.id,Math.atan2(q.y-p.y+6,q.x-p.x));}
      }
      if(e.type==='volley'&&e.sourceId&&(e.amount??0)>0&&!crowded)bowLifts.set(e.sourceId,2*Math.sin(Math.PI*age/300));
    }
    const moving=b.armies.map(a=>({army:a,point:this.point(armyPosition(a,b.gameMs)),march:isMarching(b,a)}));
    const guidedRoutes=new Set<string>();let guides=0;
    for(const {army:a,point:p,march}of [...moving].sort((a,z)=>Number(z.army.faction==='P')-Number(a.army.faction==='P')||a.army.arrivalAtMs-z.army.arrivalAtMs)){
      const key=`${a.faction}:${a.sourceId}:${a.targetId}`;if(guidedRoutes.has(key)||guides>=24)continue;
      guidedRoutes.add(key);guides++;drawMarchGuide(this.ctx,p,this.point(a.to),a.faction,b.gameMs,!!s.profile?.settings.reducedMotion,march,a.faction==='P'&&!crowded);
    }
    this.retreats.observe(b,!s.profile?.settings.reducedMotion);
    const bounds={x:8,y:boardTop,w:w-16,h:boardHeight},obstacles:Rect[]=[];
    const compactStatus=k<.8;
    const remaining=(deadline:number)=>compactStatus?String(Math.ceil((deadline-b.gameMs)/1000)):((deadline-b.gameMs)/1000).toFixed(1);
    const statuses=new Map(b.camps.map(camp=>{
      const p=this.point(camp),suppressed=camp.feintUntil>b.gameMs;
      const items:{value:string;symbol:'feint'|'mobilize'|'fortification';x:number;y:number}[]=[];
      if(suppressed)items.push({value:`${remaining(camp.feintUntil)}s`,symbol:'feint',x:p.x,y:p.y+48});
      else if((camp.rampartUntil??0)>b.gameMs)items.push({value:`${remaining(camp.rampartUntil!)}s`,symbol:'fortification',x:p.x,y:p.y+48});
      if(camp.mobilizeUntil>b.gameMs)items.push({value:`${remaining(camp.mobilizeUntil)}s`,symbol:'mobilize',x:p.x,y:p.y+48});
      if(items.length===2){
        const offset=compactStatus?17:23;items[0]!.x-=offset;items[1]!.x+=offset;
      }
      return [camp.id,items];
    }));
    const upgradeTargets=new Map<string,Rect>();
    const showUpgrade=interactive&&!this.card&&(!g||g.region?.id.startsWith('upgrade-camp-'))&&!this.upgradePending&&!s.busy&&b.status==='running'&&!b.awaitingFirstDispatch;
    for(const camp of b.camps){
      const p=this.point(camp),visual=this.campVisual(camp),roofHeight=(p.y+16-visual.top)*.4;
      // The upper roof occupies the middle of the transparent sprite, not its empty upper corners.
      obstacles.push({x:p.x-visual.width*.36-2,y:visual.top-2,w:visual.width*.72+4,h:roofHeight+2},
        {x:p.x-visual.width/2-2,y:visual.top+roofHeight,w:visual.width+4,h:p.y+18-visual.top-roofHeight});
      const badge=this.campBadge(camp);
      obstacles.push({x:badge.x-badge.width/2-3,y:badge.y-11,w:badge.width+6,h:22});
      if(camp.owner==='P'&&b.armies.some(a=>a.faction==='P'&&a.targetId===camp.id&&a.relayTargetId))obstacles.push(this.relayMarker(camp));
      const status=(value:string,y:number,size:number,symbol=false)=>{this.ctx.font=`600 ${size}px sans-serif`;const width=this.ctx.measureText(value).width+(symbol?14:6);obstacles.push({x:p.x-width/2,y:y-size/2-2,w:width,h:size+4});};
      const items=statuses.get(camp.id)!;
      for(const item of items){this.ctx.font='600 11px sans-serif';const width=this.ctx.measureText(item.value).width+14;obstacles.push({x:item.x-width/2,y:item.y-7.5,w:width,h:15});}
      if(camp.owner==='P'&&camp.id===alert.campId)status('末城受袭',p.y+(items.length?64:48),11);
      if(showUpgrade&&this.campUpgradeReady(camp)){
        // Only the front badge upgrades; the building remains available for query and dragging.
        const width=Math.max(44,badge.width*.56+8),r={x:badge.x-width/2,y:badge.y-15,w:width,h:31};
        upgradeTargets.set(camp.id,r);obstacles.push(r);
      }
    }
    const identities=new Map(b.camps.map(c=>[`${c.id}:ability`,plaqueAbilityPoint(this.campBadge(c))]));

    const priority=(a:typeof moving[number])=>a.army.targetId===this.selected||a.army.sourceId===this.gesture?.source?0:a.army.arrivalAtMs-b.gameMs<=1000?1:a.army.targetId===alert.campId?2:3;
    const sorted=[...moving].sort((a,z)=>priority(a)-priority(z)||a.army.arrivalAtMs-z.army.arrivalAtMs||a.army.id.localeCompare(z.army.id));
    // Reserve the dispatched column's digit width: real tower losses must not shrink or relocate its banner.
    const labels=this.armyLabels.layout(sorted.map(({army:a,point:p})=>({id:a.id,point:p,width:Math.max(36,22+String(a.initialCount).length*9)})),bounds,obstacles);
    const accentCost=this.effects.reduce((n,{event})=>n+(accents.has(event.id)?battleAccentCost(event):0),0);
    const smoking=b.camps.filter(c=>c.feintUntil>b.gameMs);
    const smokeIds=new Set(smoking.slice(0,crowded?0:Math.floor(Math.max(0,80-accentCost)/4)).map(c=>c.id));
    const activityCost=smokeIds.size*4;
    const particleSlots=Math.max(0,80-accentCost-activityCost);
    const dustSlots=Math.floor(particleSlots/3);
    const statusText=(value:string,x:number,y:number,size:number,color:string,symbol?:'feint'|'mobilize'|'fortification')=>{
      this.ctx.font=`600 ${size}px sans-serif`;const width=this.ctx.measureText(value).width+(symbol?14:6);
      this.ctx.fillStyle=symbol?'#30271FE6':COLORS.surface;this.ctx.fillRect(x-width/2,y-size/2-2,width,size+4);
      if(symbol)cardSymbol(this.ctx,x-width/2+6,y,4.5,symbol);
      this.text(value,x+(symbol?5:0),y,size,color,600,'center');
    };
    // Ground target marks stay below city artwork and every authoritative count.
    for(const camp of b.camps)if(isStrategicCity(b,camp))drawStrategicBase(this.ctx,this.point(camp),Math.max(.65,k));
    for(const camp of b.camps)drawCampGlow(this.ctx,this.point(camp),camp.tier,camp.owner,b.gameMs,!!s.profile?.settings.reducedMotion,Math.max(.75,k));
    if(this.card)for(const camp of b.camps){
      const valid=this.card==='march'?camp.owner==='P'&&b.camps.some(target=>dispatchPreview(b,camp,target,true).valid):cardTargetPreview(b,this.card,camp).valid;
      if(valid)drawStrategyTarget(this.ctx,this.point(camp),b.gameMs,!!s.profile?.settings.reducedMotion,Math.max(.75,k));
    }
    if(g?.drag&&source?.owner==='P'&&preview&&target&&target!==source)this.targetHalo(this.point(target),preview.valid?(preview.towerIds.length?'#F07943':COLORS.player):COLORS.muted,true);
    // Fixed layers: bridges, ground glows, buildings, badges, then marching units and particles.
    const impacts=new Map(b.camps.map(camp=>{
      const hit=[...this.effects].reverse().find(({event:e,owner})=>e.type==='arrival'&&e.reason==='enemy'&&e.targetId===camp.id&&owner===camp.owner);
      return [camp.id,hit?{amount:hit.event.defenderLoss??0,age:b.gameMs-hit.created,frame:impactFrame(Math.max(1,hit.event.defenderLoss??0),b.gameMs-hit.created,!!s.profile?.settings.reducedMotion||crowded)}:null];
    }));
    const actors:{depth:number;draw:()=>void}[]=[];
    for(const camp of b.camps){
      const p=this.point(camp),active=camp.id===this.selected||camp.id===this.gesture?.source;
      if(active)drawCitySelection(this.ctx,p);
      const visual=this.campVisual(camp);
      const reduced=!!s.profile?.settings.reducedMotion;
      if(camp.owner==='P'&&!crowded){
        const incoming=b.armies.filter(a=>a.targetId===camp.id&&a.faction!==camp.owner&&a.remainingCount>0)
          .sort((a,z)=>a.arrivalAtMs-z.arrivalAtMs)[0];
        if(incoming)drawIncomingFront(this.ctx,p,this.point(incoming.from),incoming.arrivalAtMs-b.gameMs,b.gameMs,reduced);
      }
      const captured=[...this.effects].reverse().find(({event:e,created})=>e.type==='capture'&&e.targetId===camp.id&&e.faction===camp.owner&&b.gameMs-created<620);
      const age=captured?b.gameMs-captured.created:-1,scale=captureScale(age,reduced||crowded)*hitScale(impacts.get(camp.id)?.frame?.alpha,reduced||crowded);
      if(camp.id===alert.campId)drawThreatRing(this.ctx,p,b.gameMs,reduced,alert.emphasized);
      if(captured&&camp.owner&&!crowded)drawCaptureWave(this.ctx,p,camp.owner,age,reduced);
      actors.push({depth:p.y+16,draw:()=>{
        this.ctx.save();if(this.card&&!(this.card==='march'?camp.owner==='P'&&b.camps.some(t=>dispatchPreview(b,camp,t,true).valid):cardTargetPreview(b,this.card,camp).valid))this.ctx.globalAlpha*=.45;this.ctx.translate(p.x+(impacts.get(camp.id)?.frame?.offsetX??0),p.y+16);this.ctx.scale(scale,age>=0&&age<200&&!reduced&&!crowded?2-scale:scale);this.ctx.translate(-p.x,-p.y-16);
        drawBattleBuilding(this.ctx,p.x,visual.y,visual.size,camp,b.ruleRevision==='1.8',towerAims.get(camp.id));
        const hitAge=impacts.get(camp.id)?.age;
        if(hitAge!==undefined&&hitAge>=0&&hitAge<130&&!reduced&&!crowded){
          this.ctx.save();this.ctx.globalCompositeOperation='screen';this.ctx.globalAlpha*=.7*(1-hitAge/130);
          drawBattleBuilding(this.ctx,p.x,visual.y,visual.size,camp,b.ruleRevision==='1.8',towerAims.get(camp.id));this.ctx.restore();
        }
        drawCampOutworks(this.ctx,p,camp,Math.min(1.15,k),b.ruleRevision==='1.8');
        // Ability identity stays on the plaque; no oversized side fittings.
        this.ctx.restore();
      }});
    }
    for(const ghost of this.retreats.frames(b.gameMs)){
      const p=this.point(ghost.position);this.ctx.save();this.ctx.globalAlpha=ghost.alpha;
      marchingSoldier(this.ctx,p.x,p.y,ghost.troopType,ghost.faction);flag(this.ctx,p.x-6,p.y-19,4,ghost.faction);this.ctx.restore();
    }
    for(const [armyIndex,{army:a,point:p,march}] of moving.entries()){
      this.ctx.save();
      const angle=Math.atan2(a.to.y-a.from.y,a.to.x-a.from.x);
      const walked=distance(a.from,armyPosition(a,b.gameMs)),phase=[...a.id].reduce((n,c)=>(n*31+c.charCodeAt(0))%997,0)/997;
      marchTrail(this.ctx,p,angle,a.faction,b.gameMs,!!s.profile?.settings.reducedMotion,crowded||armyIndex>=dustSlots,march,!guidedRoutes.has(`${a.faction}:${a.sourceId}:${a.targetId}`));
      if(a.faction==='P')drawCosmeticTrail(this.ctx,p.x,p.y,angle,s.profile?.cosmetics?.skin??'iron',b.gameMs,!!s.profile?.settings.reducedMotion);
      const routeIndex=terrainEdges.findIndex(([from,to])=>from===a.sourceId&&to===a.targetId||from===a.targetId&&to===a.sourceId);
      const corridors=landforms?.bridges.filter(bridge=>bridge.routeIndex===routeIndex).map(bridge=>({x:bridge.x,y:bridge.y,radius:Math.hypot(bridge.length,bridge.width)/2+10}))??[];
      drawArmyScale(this.ctx,p,a.remainingCount,a.faction,!!a.inspired,march,b.gameMs,!!s.profile?.settings.reducedMotion);
      const formation=marchFormation(this.point(a.from),p,angle,a.remainingCount,crowded,corridors);
      if(march&&animateMarch){
        this.ctx.strokeStyle='#e9d9ae99';this.ctx.lineWidth=1;this.ctx.beginPath();
        this.ctx.moveTo(p.x-16*Math.cos(angle),p.y-16*Math.sin(angle));this.ctx.lineTo(p.x-30*Math.cos(angle),p.y-30*Math.sin(angle));
        this.ctx.moveTo(p.x-18*Math.cos(angle)-4*Math.sin(angle),p.y-18*Math.sin(angle)+4*Math.cos(angle));this.ctx.lineTo(p.x-26*Math.cos(angle)-4*Math.sin(angle),p.y-26*Math.sin(angle)+4*Math.cos(angle));this.ctx.stroke();
      }
      for(const [i,member]of formation.map((member,i)=>[i,member] as const).sort((a,z)=>a[1].point.y-z[1].point.y)){
        actors.push({depth:member.point.y+4,draw:()=>{
        this.ctx.save();
        this.ctx.fillStyle=factionColor(a.faction)+'55';this.ctx.beginPath();this.ctx.ellipse(member.point.x,member.point.y+4,8,3,0,0,Math.PI*2);this.ctx.fill();
        marchingSoldier(this.ctx,member.point.x,member.point.y,a.troopType,a.faction,member.scale,animateMarch?Math.sin(walked/2.75+phase*6.28+i)*.8:0,i===0?bowLifts.get(a.id)??0:0,Math.cos(angle)<-.1?-1:1,infantryDistanceFrame(walked,i,animateMarch,phase));
        this.ctx.restore();
        }});
      }
      if(!labels.has(a.id))flag(this.ctx,p.x-6,p.y-19,4,a.faction);
      this.ctx.restore();
    }
    for(const actor of actors.sort((a,z)=>a.depth-z.depth))actor.draw();
    if((b.ruleRevision==='1.7'||b.ruleRevision==='1.8'))for(const camp of b.camps)drawTacticWindow(this.ctx,this.point(camp),camp,b.gameMs,!!s.profile?.settings.reducedMotion);
    for(const camp of b.camps)drawCampActivity(this.ctx,this.point(camp),camp,b.gameMs,Math.min(1.15,k),!!s.profile?.settings.reducedMotion,crowded||camp.feintUntil>b.gameMs&&!smokeIds.has(camp.id),camp.garrison<campCapacity(camp,factionOf(b,camp.owner)));
    for(const {event:e,created}of this.effects){
      if(e.type!=='army-loss'||b.gameMs-created>=300)continue;
      const a=b.armies.find(a=>a.id===e.targetId);if(!a)continue;
      const p=this.point(armyPosition(a,b.gameMs));soldierHit(this.ctx,p.x,p.y,a.troopType,a.faction,b.gameMs-created,!!s.profile?.settings.reducedMotion||crowded);
    }
    this.drawCombatAccents(accents);
    this.particles.draw(this.ctx,b,this.board.x,this.board.y,k,!!s.profile?.settings.reducedMotion||crowded);
    for(const camp of b.camps){
      const captured=[...this.effects].reverse().find(({event:e,created})=>e.type==='capture'&&e.targetId===camp.id&&e.faction===camp.owner&&b.gameMs-created<1600);
      if(captured&&camp.owner&&!crowded)drawCaptureStandard(this.ctx,this.point(camp),camp.owner,b.gameMs-captured.created,!!s.profile?.settings.reducedMotion);
    }
    for(const camp of b.camps){
      const p=this.point(camp),active=camp.id===this.selected||camp.id===this.gesture?.source;
      const owner=camp.owner?factionOf(b,camp.owner):undefined,reduced=!!s.profile?.settings.reducedMotion;
      const badge=this.campBadge(camp);
      drawCityPlaque(this.ctx,badge,camp,campCapacity(camp,owner),b.gameMs,reduced,active,this.campUpgradeReady(camp)&&!this.card);
      const items=statuses.get(camp.id)!;
      for(const item of items)statusText(item.value,item.x,item.y,11,'#D6C5A4',item.symbol);
      if(camp.owner==='P'&&camp.id===alert.campId){
        const threat=b.armies.some(a=>a.targetId===camp.id&&a.faction!==camp.owner);
        if(threat)statusText(owned===1?'末城受袭':'大军压境',p.x,p.y+(items.length?64:48),11,'#A33225');
      }
    }
    const departures=this.drawEffects(bounds,[...obstacles,...labels.values(),...moving.map(({point:p})=>({x:p.x-10,y:p.y-22,w:20,h:32}))],accents);
    for(const camp of b.camps){const departure=departures.get(camp.id);if(departure&&camp.owner){const p=this.point(camp);departureAccent(this.ctx,p.x,p.y,this.point(departure.target),camp.owner,departure.age*160/450);}}
    for(const {army:a,point:p}of sorted){const r=labels.get(a.id);if(!r)continue;
      const hit=this.effects.filter(({event:e,created})=>e.type==='army-loss'&&e.targetId===a.id&&b.gameMs-created<300).reduce((n,{event:e})=>n+(e.amount??0),0);
      drawArmyPennant(this.ctx,r,p,a.faction,a.remainingCount,hit,animateMarch?Math.sin(b.gameMs/140+a.departedAtMs)*1.2:0,!!a.inspired);
      if(hit)this.text(`−${hit}`,r.x+r.w/2,r.y>=bounds.y+18?r.y-8:r.y+r.h+9,12,COLORS.enemy1,700,'center');
    }
    if(!interactive){this.nightPanel=nightPanel;return;}
    for(const [campId,r]of upgradeTargets){
      const camp=b.camps.find(c=>c.id===campId)!,id=`upgrade-camp-${campId}`;
      const tier=camp.tier,matchId=b.id;
      this.regions.push({id,label:`点击军徽升级${CAMP_CONFIG[camp.type].name}，消耗 ${UPGRADE[tier as 1|2].cost} 兵`,...r,run:()=>this.commitUpgrade(campId,tier,matchId)});
    }
    if(!this.card&&!g?.drag)for(const camp of b.camps){if(!camp.ability)continue;const p=identities.get(`${camp.id}:ability`)!;
      this.regions.push({id:`ability-${camp.id}`,label:`查看${CAMP_CONFIG[camp.type].troopName}营详情`,x:p.x-5,y:p.y-10,w:10,h:20,run:()=>this.showCityHint(camp.id)});
    }
    if(g?.relayCandidate&&!g.relayVia){
      const camp=b.camps.find(c=>c.id===g.relayCandidate)!;const p=this.point(camp),c=this.ctx;
      const progress=Math.min(1,Math.max(0,(this.now-(g.relaySince??this.now))/RELAY_DWELL_MS));
      c.save();c.strokeStyle='#30281DCC';c.lineWidth=5;c.beginPath();c.arc(p.x,p.y,31,0,Math.PI*2);c.stroke();
      c.strokeStyle='#F1D49A';c.lineWidth=3;c.beginPath();c.arc(p.x,p.y,31,-Math.PI/2,-Math.PI/2+Math.PI*2*progress);c.stroke();c.restore();
    }
    for(const camp of b.camps.filter(c=>c.owner==='P'&&b.armies.some(a=>a.faction==='P'&&a.targetId===c.id&&a.relayTargetId))){
      const {x,y}=this.relayMarker(camp);
      this.box(x,y,60,18,'#30271FEF',3,'#B99A60');this.text('已设续派 ›',x+30,y+9,10,'#EED7A5',550,'center');
      if(interactive&&!this.card&&!g?.drag)this.regions.push({id:`relay-mark-${camp.id}`,label:'已设续派，点选取消或从此城拖兵覆盖',x,y:y-10,w:60,h:44,run:()=>this.showCityHint(camp.id)});
    }
    const fy=h-bottom-footer,lift=fieldOrderLift(h,top,bottom);
    if(!preview&&MAPS[b.mapId].tutorial){this.ctx.fillStyle='#D7C5A1F2';this.ctx.fillRect(0,fy,w,footer+bottom);}
    else drawFieldOrderRack(this.ctx,w,fy-lift,h);
    if(preview){
      if(!MAPS[b.mapId].tutorial)this.battleCards(fy,false);
      const digits=(preview.normalMs/1000).toFixed(2)===(preview.travelMs/1000).toFixed(2)?3:2;
      const eta=this.card==='march'?`普通 ${(preview.normalMs/1000).toFixed(digits)} → 加急 ${(preview.travelMs/1000).toFixed(digits)} 秒`:`行军：${(preview.travelMs/1000).toFixed(1)} 秒`;
      const relayGuidance=!!via||!!g?.relayCandidate;
      const heading=preview.valid?`${CAMP_CONFIG[source!.type].name}出征 ${preview.sent} / 留守 ${preview.retained}${relayGuidance?(via?' · 中转已选':' · 转接蓄力'):'（拖回取消）'}`:`${CAMP_CONFIG[source!.type].name}出征 ${preview.sent}（留守 ${preview.retained}）`;
      const note=preview.valid?(via?(target?.id===via.id?'中转已选，继续划向邻城；此处松手仅援兵':relayValid?'松手设续派：到达后另派半数；从中转城拖兵可覆盖':'移到中转城的邻城；此处松手取消'):g?.relayCandidate?'正在蓄力转接，金环满后继续划向下一城':''):preview.reason;
      const incoming=target?incomingSummary(b,target):null;
      const detail=preview.valid&&preview.volleyDamage!==null?(b.engagementVersion===1?`齐射基础 ${preview.volleyDamage} 兵 · 守备与城防可减伤`:`齐射按本队人数取整 · 当前预计 ${preview.volleyDamage} 兵`):'';
      const lines=relayGuidance?[heading]:[...this.lines(heading,w-56,14),...(note?this.lines(note,w-56,12):[]),...(detail?this.lines(detail,w-56,11):[])];
      const height=relayGuidance?26:lines.length*19+16,y=relayGuidance?top+82:fy-lift-height-10;
      this.box(16,y,w-32,height,'rgba(20,18,14,0.85)',4,'#B99A60');
      this.ctx.strokeStyle='#D6B878';this.ctx.lineWidth=1;for(const x of [20,w-20]){this.ctx.beginPath();this.ctx.moveTo(x,y+5);this.ctx.lineTo(x,y+height-5);this.ctx.stroke();}
      lines.forEach((line,i)=>this.text(line,28,y+(relayGuidance?13:16)+i*19,relayGuidance&&w<340?10:i===lines.length-1&&detail?11:14,i===0?'#FFF1CF':preview.valid?'#E4D6B9':'#FFB199',i===0?650:400));
      if(preview.valid&&target){
        const c=this.ctx,danger=preview.towerIds.length>0;
        const warnings=[danger?(preview.towerIds.some(id=>weaponOf(b,b.camps.find(c=>c.id===id)!)==='stone')?'当心投石':'当心箭塔'):'',incoming?`另有${incoming.faction==='P'?'援军':'敌军'} ${(incoming.etaMs/1000).toFixed(1)}秒到`:''].filter(Boolean).join(' · ');
        const relayNote=via?(target.id===via.id?'继续划向邻城；此处松手仅援兵':relayValid?'松手续派 · 抵达后再派半数':'移到中转邻城；此处松手取消'):g?.relayCandidate?'金环满后，继续划向下一城':'';
        const relayLines=w<340&&relayGuidance?(via?(relayValid?['松手设续派','抵达后再派半数']:target.id===via.id?['继续划向邻城','此处松手仅援兵']:['移到中转邻城','此处松手取消']):['金环满后','继续划向下一城']):relayNote?[relayNote]:[];
        const targetLines=[this.card==='march'?eta:`到达 ${(preview.travelMs/1000).toFixed(1)} 秒`,...relayLines,...(warnings?[warnings]:[])];
        c.save();c.font='600 14px sans-serif';
        const badge=this.campBadge(target),protectedBadges=b.camps.map(camp=>{const a=this.campBadge(camp);return {x:a.x-a.width/2-26,y:a.y-35,w:a.width+52,h:51};});
        const anchor={x:badge.x,y:this.campVisual(target).top-4};
        const bubbleTop=relayGuidance?top+112:top+68,bubbleBottom=relayGuidance?fy-lift-10:y-8;
        const bubble=placeCampPopover(anchor,{x:8,y:bubbleTop,w:w-16,h:Math.max(28,bubbleBottom-bubbleTop)},protectedBadges,{w:Math.min(w-16,Math.max(...targetLines.map(line=>c.measureText(line).width))+24),h:30+(targetLines.length-1)*18},protectedBadges);
        c.strokeStyle='#B99A60';c.lineWidth=1;c.beginPath();
        c.moveTo(Math.max(bubble.x+8,Math.min(bubble.x+bubble.w-8,badge.x)),bubble.y+bubble.h/2);c.lineTo(anchor.x,anchor.y);c.stroke();
        this.box(bubble.x,bubble.y,bubble.w,bubble.h,'#211D18F2',7,'#B99A60');
        targetLines.forEach((line,i)=>this.text(line,bubble.x+12,bubble.y+15+i*18,14,line.includes('当心')?'#FF986C':i?'#E8D3AD':'#FFF0D4',600));
        c.restore();
      }
    }else if(this.card){
      const hintY=top+82;
      const target=g&&(!g.region||g.drag)?this.campAt(g.point.x,g.point.y):null;
      this.box(8,hintY,w-16,36,'#211D18E6',3,'#B99A60');
      this.regions.push({id:'card-hint',label:'用策提示',x:8,y:hintY,w:w-16,h:36,run:()=>{}});
      if(g?.drag&&g.region?.id===`card-${this.card}`)cardSymbol(this.ctx,g.point.x,g.point.y-28,13,this.card);
      const hint=this.card==='march'?'倍道兼行已点亮 · 从己城拖兵，下一队加速':target?cardTargetPreview(b,this.card,target).message:this.card==='feint'?((b.ruleRevision==='1.7'||b.ruleRevision==='1.8')?'点或拖到敌营 · 火袭压制 6 秒':'点敌营 · 停产停射4秒'):this.card==='mobilize'?'点或拖到己营 · 松手征兵':this.card==='barrage'?'点或拖到相邻敌营 · 箭雨打击':this.card==='rampart'?'点或拖到己营 · 坚壁减伤 6 秒':((b.ruleRevision==='1.7'||b.ruleRevision==='1.8')?'点或拖到己营 · 立即补 12 兵':'点己营 · 补6兵');
      const hintLines=this.lines(hint,w-84,12).slice(0,2);
      hintLines.forEach((line,i)=>this.text(line,20,hintY+(hintLines.length===1?18:10+i*16),12,'#E4D6B9',550));
      this.iconButton('cancel-card','取消',w-56,hintY-4,44,'close',()=>this.cancel());
      this.battleCards(fy);
    }else if(MAPS[b.mapId].tutorial){
      const cue=firstLessonCue(b);
      const upgradeCue=b.mapId==='L02'&&!selected?b.camps.find(c=>c.owner==='P'&&c.tier===1&&c.garrison>=UPGRADE[1].threshold):null;
      const hint=cue?.message??(upgradeCue?`${CAMP_CONFIG[upgradeCue.type].name}已达${UPGRADE[1].threshold}兵，双击城池升级`:s.temporary?'临时练兵 · 无奖励':MAPS[b.mapId].description);
      this.paragraph(hint,20,fy+19,w-40,13,COLORS.ink,20);
    }else{
      this.battleCards(fy);
      // A short opening cue uses the spare strip above the orders, never a persistent panel.
      if(b.gameMs<4500&&!selected){
        const y=fy-lift-28;this.box(24,y,w-48,23,'#211D18DB',3);
        this.text('拖动己城派兵 · 轻点军牌升级',w/2,y+12,11,'#FFF1D4',500,'center');
      }
    }
      if(selected&&!this.card&&!g?.drag)this.campSummary(selected,fy);
    this.decisiveAtmosphere.draw(this.ctx,b,w,h,top,!!s.profile?.settings.reducedMotion);
    this.nightPanel=nightPanel;
  }
  private battleCards(fy:number,interactive=true):void{
      const first=this.regions.length;
      const s=this.session,b=s.match!.battle,w=this.viewport.width,inv=factionOf(b,'P')!.inventory,bw=(w-40)/4,lift=fieldOrderLift(this.viewport.height,this.viewport.top,this.viewport.bottom);
      if(b.ruleRevision==='1.8'){
        const actor=factionOf(b,'P')!,ids=ALL_ACTIVE_IDS,cw=(w-16)/6,height=54+lift;
        for(const [i,id]of ids.entries()){
          const x=8+i*cw,y=fy+1-lift,left=cooldownLeft(b,actor,id),ready=orderReady(b,actor,id);
          drawOrderCard(this.ctx,x,y,cw,height,id,this.card===id,this.gesture?.region?.id===`card-${id}`&&!this.gesture.drag,ready,b.gameMs,!!s.profile?.settings.reducedMotion);
          if(!ready){this.ctx.fillStyle='#171D254D';this.ctx.fillRect(x+4,y+23,cw-8,(height-44)*Math.min(1,left/TACTICS[id].cooldown));}
          this.text(CARDS[id].short,x+cw/2,y+14,cw<54?11:12,'#FFE5B4',650,'center',true);
          if(this.card===id||!ready){
            this.ctx.fillStyle='#1D1713D9';this.ctx.fillRect(x+5,y+height-20,cw-10,14);
            this.text(this.card===id?'已选':`${Math.ceil(left/1000)}秒`,x+cw/2,y+height-13,11,'#E7CFAB',500,'center');
          }
          this.ctx.fillStyle='#D7AF6B';this.ctx.fillRect(x+6,y+height-5,(cw-12)*Math.max(0,1-left/TACTICS[id].cooldown),2);
          if(interactive)this.regions.push({id:`card-${id}`,label:`${CARDS[id].name}，${ready?'可施策':`冷却 ${Math.ceil(left/1000)} 秒`}`,x,y,w:cw,h:height,run:()=>{this.lastCityTap=null;if(!orderReady(b,actor,id)){this.card=null;this.notify('策略正在冷却');return;}this.selected=null;this.inputVersion++;this.card=this.card===id?null:id;}});
        }
        if(!interactive)this.regions.length=first;return;
      }
      if(b.ruleRevision==='1.7'){
        const actor=factionOf(b,'P')!,width=(w-36)/2,height=54+lift;
        for(const [i,id]of actor.orders!.loadout.entries()){
          const x=14+i*(width+8),y=fy+1-lift,left=cooldownLeft(b,actor,id),ready=orderReady(b,actor,id),c=this.ctx;
          drawOrderCard(c,x,y,width,height,id,this.card===id,this.gesture?.region?.id===`card-${id}`&&!this.gesture.drag,ready,b.gameMs,!!s.profile?.settings.reducedMotion);
          c.fillStyle='#18140EC9';c.fillRect(x+5,y+height-25,width-10,20);
          this.text(CARDS[id].short,x+12,y+15,17,'#FFE2A1',650,'left',true);
          this.text(ready?'可施策':`${Math.ceil(left/1000)} 秒`,x+width-11,y+15,12,ready?'#E8D5A4':'#CFBDA2',500,'right');
          this.text(this.card===id?'已选 · 点营地或拖兵':TACTICS[id].role,x+width/2,y+height-15,12,'#F4E0B7',500,'center');
          c.fillStyle='#3F3327';c.fillRect(x+7,y+height-5,width-14,3);c.fillStyle=ready?'#E3BE74':'#AA8B58';c.fillRect(x+7,y+height-5,(width-14)*(1-left/TACTICS[id].cooldown),3);
          if(interactive)this.regions.push({id:`card-${id}`,label:`${CARDS[id].name}，${ready?'可施策':`冷却 ${Math.ceil(left/1000)} 秒`}`,x,y,w:width,h:height,run:()=>{this.lastCityTap=null;if(!orderReady(s.match!.battle,factionOf(s.match!.battle,'P')!,id)){this.card=null;this.notify('策略尚在冷却');return;}this.selected=null;this.inputVersion++;this.card=this.card===id?null:id;}});
        }return;
      }
      for(const [i,id]of ACTIVE_IDS.entries()){
        const unlocked=s.profile!.unlockedCardIds.includes(id),label=`${CARDS[id].short} ${unlocked?count(inv[id]??0):'锁'}`;
        this.orderButton(id,label,14+i*(bw+4),fy+1-lift,bw,()=>{
          this.lastCityTap=null;this.selected=null;if(!unlocked){this.notify(`通关 ${MAPS[CARDS[id].lesson].name} 解锁`);return;}if((inv[id]??0)<1){this.notify('暂无库存，获胜后可选择获得');return;}this.inputVersion++;this.card=this.card===id?null:id;
        });
      }
      if(!interactive)this.regions.length=first;
  }
  private targetHalo(p:Point,color:string,active:boolean):void{
    const c=this.ctx;c.save();c.strokeStyle=color;c.fillStyle=color+(active?'25':'14');c.lineWidth=active?2.5:1.5;
    c.beginPath();c.ellipse(p.x,p.y+9,32,18,0,0,Math.PI*2);c.fill();c.stroke();
    for(const side of [-1,1]){c.beginPath();c.moveTo(p.x+side*38,p.y+9);c.lineTo(p.x+side*33,p.y+9);c.stroke();}c.restore();
  }
  private showCityHint(campId:string):void{
    if(!this.session.match?.battle.camps.some(c=>c.id===campId))return;
    this.selected=this.session.match.battle.ruleRevision==='1.8'?campId:this.selected===campId?null:campId;this.cityHintUntil=this.now+2800;
  }
  private tapCity(camp:Camp,g:Gesture):void{
    const previous=this.lastCityTap;this.lastCityTap=null;
    const short=this.now-g.started<=240,ready=this.campUpgradeReady(camp);
    if(short&&ready&&previous?.campId===camp.id&&previous.tier===camp.tier&&previous.context===g.context&&g.started-previous.at>=0&&g.started-previous.at<=320&&distance(previous.point,g.point)<=24){
      this.commitUpgrade(camp.id,camp.tier,this.session.match!.battle.id);return;
    }
    if(short&&ready)this.lastCityTap={campId:camp.id,tier:camp.tier,at:this.now,point:{...g.point},context:g.context};
    this.showCityHint(camp.id);
  }
  private campSummary(camp:Camp,_y:number):void{
    const battle=this.session.match!.battle;
    if(battle.ruleRevision==='1.8'&&this.now>=this.cityHintUntil)return;
    if(battle.ruleRevision==='1.8'&&battle.armies.some(a=>a.faction==='P'&&a.relayTargetId&&(a.sourceId===camp.id||a.targetId===camp.id))){
      const {width:w,top}=this.viewport;
      this.box(8,top+82,w-16,48,'#30271FEF',3,'#B99A60');
      this.text('已设续派 · 到达后另派半数',18,top+96,w<340?10:12,'#EED7A5',550);
      this.text('从中转城拖兵可覆盖',18,top+115,11,'#D3BE98');
      this.button('cancel-relay','取消续派',w-92,top+84,76,44,()=>{this.lastCityTap=null;void this.session.action({kind:'cancel-relay',targetId:camp.id});},'secondary');
      return;
    }
    // Keep the existing cancel-route action available while inspecting a pending relay.
    if(battle.ruleRevision==='1.8'&&!battle.armies.some(a=>a.relayTargetId&&(a.sourceId===camp.id||a.targetId===camp.id))){
      const {width:w,top}=this.viewport,b=this.session.match!.battle;
      const names={barracks:'步兵营',archery:'弓兵营',relay:'骑兵营',fort:'守备营'};
      const descriptions={tower:'射程 120 · 持续射击',stone:'射程 105 · 单次伤害 3～5',wood:'驻军所受伤害 −20%',fire:'射程 82 · 灼伤至多三队',drum:'出征部队接战伤害 +25%',grain:'自然产兵 ×1.3'};
      const heading=`${names[camp.type]} · ${camp.ability?CITY_ABILITIES[camp.ability].name:'普通城池'}${isStrategicCity(b,camp)?' · 产兵 ×2':''}`;
      const detail=camp.feintUntil>b.gameMs?'火袭压制中，暂不产兵或触发能力':camp.ability?descriptions[camp.ability]:'无特殊能力';
      const guard=b.engagementVersion===1&&camp.type==='fort'?`｜${camp.owner?'守备':'占领后守备'}减伤 ${ENGAGEMENT_V1.guardReductionPercent}%，与城防取强 · 出城不继承`:'';
      const text=`${heading}｜${detail}${guard}`,lines=this.lines(text,w-44,11),height=lines.length*16+12;
      this.box(12,top+82,w-24,height,'#25291FEB',5,'#AE956655');
      lines.forEach((line,i)=>this.text(line,22,top+95+i*16,11,'#F4E3BD',500));
      return;
    }
    const {width:w,height:h,top:inset,bottom}=this.viewport,b=this.session.match!.battle,point=this.point(camp);
    const bounds={x:8,y:inset+66,w:w-16,h:h-bottom-72-inset-70};
    const obstacles=b.camps.filter(c=>c.id!==camp.id).map(c=>{const p=this.point(c);return{x:p.x-29,y:p.y-32,w:58,h:68};});
    const relayPending=b.armies.some(a=>a.relayTargetId&&(a.sourceId===camp.id||a.targetId===camp.id));
    const shortcuts=this.regions.filter(r=>r.id.startsWith('upgrade-camp-'));
    obstacles.push(...shortcuts);
    const badge=this.campBadge(camp),protectedAreas=b.ruleRevision==='1.8'?[...shortcuts,{x:badge.x-badge.width/2-26,y:badge.y-15,w:badge.width+52,h:31}]:shortcuts;
    const panel=placeCampPopover(point,bounds,obstacles,{w:Math.min(b.ruleRevision==='1.8'?196:160,w-32),h:(b.ruleRevision==='1.8'?78:64)+(relayPending?44:0)},protectedAreas);
    if(panel.x<point.x+34&&panel.x+panel.w>point.x-34&&panel.y<point.y+34&&panel.y+panel.h>point.y-34)return;
    const {x,y,w:pw,h:ph}=panel;
    this.box(x,y,pw,ph,'#EFE3C8F2',3);
    this.ctx.strokeStyle='#A79C7B80';this.ctx.lineWidth=.7;this.ctx.beginPath();this.ctx.moveTo(x+9,y+ph-1);this.ctx.lineTo(x+pw-9,y+ph-1);this.ctx.stroke();
    this.regions.push({id:'camp-surface',label:'城池军情',...panel,run:()=>{}});
    const owner=factionOf(b,camp.owner),capacity=campCapacity(camp,owner);
    const rate=camp.garrison>=capacity?0:asNumber(productionRate(b,camp,owner,b.gameMs))+(camp.feintUntil<=b.gameMs&&camp.mobilizeUntil>b.gameMs&&asNumber(camp.bonusBudget)>0?((b.ruleRevision==='1.7'||b.ruleRevision==='1.8')?3:asNumber(productionRate(b,camp,owner,b.gameMs))):0);
    if(camp.ability){
      this.text(`产兵 ${rate.toFixed(2)}/秒 · 容量 ${capacity}`,x+10,y+21,11,COLORS.ink);
      this.text(`${CAMP_CONFIG[camp.type].troopName} · ${CITY_ABILITIES[camp.ability].name}${b.topology?.template==='radial'&&camp.id===`${b.mapId}-N5`?' · 重城 ×2':''}`,x+10,y+42,12,'#78542E',650);
      this.paragraph(CITY_ABILITIES[camp.ability].description,x+10,y+59,pw-20,10,'#665440',12);
    }else{
      this.text(`产兵 ${rate.toFixed(2)} 兵/秒`,x+10,y+21,12,COLORS.ink);
      this.text(b.topology?.template==='radial'&&camp.id===`${b.mapId}-N5`?`重城产兵 ×2 · 容量 ${capacity}`:`容量 ${capacity} · ${CAMP_CONFIG[camp.type].troopName}`,x+10,y+46,12,COLORS.muted);
    }
    if(relayPending)this.button('cancel-relay','取消此城续派',x+4,y+ph-44,pw-8,44,()=>{void this.session.action({kind:'cancel-relay',targetId:camp.id});},'quiet');
    drawMobileIcon(this.ctx,x+pw-19,y+21,12,'close',COLORS.muted);
    this.regions.push({id:'close-camp',label:'收起',x:x+pw-44,y,w:44,h:44,run:()=>{this.selected=null;}});
  }
  private upgradeButton(camp:Camp,x:number,y:number,w:number,h:number):void{
    if(camp.tier===3)return;
    const tier=camp.tier,u=UPGRADE[tier],ready=camp.garrison>=u.threshold,next=tier===1?'二级':'三级';
    const label=this.upgradePending?'升级中…':!ready?`还差 ${u.threshold-camp.garrison} 兵`:`升至${next} · 消耗 ${u.cost} · 留 ${camp.garrison-u.cost}`;
    const matchId=this.session.match!.battle.id;
    this.button('upgrade',label,x,y,w,h,()=>this.commitUpgrade(camp.id,tier,matchId),ready&&!this.upgradePending?'primary':'quiet');
  }
  private commitUpgrade(campId:string,tier:number,expectedMatchId:string):void{
      if(tier!==1&&tier!==2)return;
      const s=this.session,u=UPGRADE[tier],current=s.match?.battle.camps.find(c=>c.id===campId);
      if(s.match?.battle.id!==expectedMatchId||s.match.battle.awaitingFirstDispatch||this.card)return;
      if(this.upgradePending||s.busy||s.page!=='battle'||!current||current.owner!=='P'||current.tier!==tier||s.match?.battle.status!=='running')return;
      if(current.garrison<u.threshold){this.notify(`还差 ${u.threshold-current.garrison} 兵，驻军达到 ${u.threshold} 可升级`);return;}
      const matchId=s.match.battle.id,version=this.inputVersion;this.upgradePending=true;
      void s.action({kind:'upgrade',targetId:campId}).then(ok=>{
        if(ok&&s.page==='battle'&&s.match?.battle.id===matchId){
          if(version===this.inputVersion&&this.selected===campId){this.selected=null;this.campDetailsOpen=false;}
        }
      }).finally(()=>{this.upgradePending=false;});
  }
  private campDetailScreen():void{
    this.nightPanel=true;
    const b=this.session.match!.battle,camp=b.camps.find(c=>c.id===this.selected);if(!camp){this.campDetailsOpen=false;return;}
    const w=this.viewport.width,h=this.viewport.height;this.regions=[];this.courtyardBackdrop();
    const y=this.header('营地详情',()=>{this.campDetailsOpen=false;});
    building(this.ctx,w/2,y+48,48,camp.type,camp.tier,camp.owner);
    campPennant(this.ctx,w/2,y+99,camp.garrison,camp.owner,true,camp.tier);
    this.box(16,y+132,w-32,151);
    this.campPanel(camp,y+139);
    this.text(this.session.page==='pause'?'已暂停 · 返回后可继续对战':'查询中战斗继续',w/2,y+309,12,COLORS.muted,400,'center');
  }

  private armyButton(y:number):void{
    this.button('army-list',`${this.session.match!.battle.ruleRevision!=='1.5'?'沿路行军':'旧版直达'} · ${this.session.match!.battle.armies.length} 队`,22,y,this.viewport.width-44,44,()=>{this.cancel();this.selected=null;this.armyPage=0;});
  }
  private armyPanel():void{
    const b=this.session.match!.battle,{width:w,height:h,top,bottom}=this.viewport;
    this.regions=[];this.courtyardBackdrop();
    const y=this.header('行军军情',()=>{this.armyPage=null;});
    const armies=[...b.armies].sort((a,z)=>a.arrivalAtMs-z.arrivalAtMs||a.id.localeCompare(z.id));
    const size=Math.max(1,Math.floor((h-bottom-56-y-34+8)/88)),pages=Math.max(1,Math.ceil(armies.length/size));
    this.armyPage=Math.min(this.armyPage!,pages-1);
    this.text(`共 ${armies.length} 队 · 已暂停 · 点队伍查看目标`,22,y+10,13,COLORS.muted);
    const location=(id:string)=>{const c=b.camps.find(c=>c.id===id)!;return `${c.y<210?'上':c.y>350?'下':'中'}${c.x<120?'左':c.x>240?'右':'央'}${CAMP_CONFIG[c.type].name}`;};
    for(const [i,a]of armies.slice(this.armyPage*size,(this.armyPage+1)*size).entries()){
      const row=y+34+i*88,type={infantry:'步兵',archer:'弓兵',cavalry:'骑兵',guard:'守备兵'}[a.troopType];
      this.box(16,row,w-32,80,COLORS.surface,6,'#CABB9F');flag(this.ctx,29,row+18,5,a.faction);
      this.text(`${factionName(a.faction).split(' · ')[0]} ${type} ${a.remainingCount} 人`,42,row+18,14,COLORS.ink,600);
      this.text(`${location(a.sourceId)} → ${location(a.targetId)}`,28,row+40,13,COLORS.ink);
      const volley=a.troopType==='archer'?a.volleyState==='pending'?' · 待齐射':a.volleyState==='fired'?' · 已齐射':' · 已跳过齐射':'';
      this.text(`${Math.max(0,(a.arrivalAtMs-b.gameMs)/1000).toFixed(2)} 秒到达${a.inspired?' · 战鼓':''}${volley}`,28,row+62,13,COLORS.muted);
      this.regions.push({id:`army-target-${a.id}`,label:`${factionName(a.faction)} ${type} ${a.remainingCount} 人，查看${location(a.targetId)}`,x:16,y:row,w:w-32,h:80,run:()=>{if(!b.armies.some(current=>current.id===a.id))return;this.armyPage=null;this.selected=a.targetId;this.queryOffset=0;this.campDetailsOpen=true;}});
    }
    if(!armies.length)this.text('当前没有行军部队',w/2,y+76,16,COLORS.muted,400,'center');
    const footer=h-bottom-56;
    if(this.armyPage>0)this.button('army-prev','上一页',20,footer,86,44,()=>{this.armyPage=this.armyPage!-1;});
    this.text(`${this.armyPage+1} / ${pages}`,w/2,footer+22,14,COLORS.ink,600,'center');
    if(this.armyPage<pages-1)this.button('army-next','下一页',w-106,footer,86,44,()=>{this.armyPage=this.armyPage!+1;});
  }
  private campPanel(camp:Camp,y:number):void{
    const b=this.session.match!.battle,w=this.viewport.width,owner=factionOf(b,camp.owner),capacity=campCapacity(camp,owner),rate=asNumber(productionRate(b,camp,owner,b.gameMs));
    this.text(`${CAMP_CONFIG[camp.type].name} ${['I','II','III'][camp.tier-1]}`,22,y+22,18,COLORS.ink,650);
    this.button('close-camp','收起',w-72,y+3,56,44,()=>{this.campDetailsOpen=false;},'quiet');
    const incoming=b.armies.filter(a=>a.targetId===camp.id);
    const bonus=b.topology?.template==='radial'&&camp.id===`${b.mapId}-N5`?2:1;
    const baseRate=asNumber(CAMP_CONFIG[camp.type].rate)*asNumber(TIER_RATE[camp.tier])*(b.ruleRevision!=='1.5'?.75:1)*bonus;
    const currentRate=camp.garrison>=capacity?0:rate+(rate>0&&camp.mobilizeUntil>b.gameMs&&asNumber(camp.bonusBudget)>0?((b.ruleRevision==='1.7'||b.ruleRevision==='1.8')?3:rate):0);
    const conversion=[`友援或占领后转为${CAMP_CONFIG[camp.type].troopName}`,'存活兵力 1∶1 转换，途中不换兵'],weapon=weaponOf(b,camp);
    const pages:string[][]=[
      [`${factionName(camp.owner)} · ${CAMP_CONFIG[camp.type].troopName}`,`驻军 ${camp.garrison}/${capacity} · 来兵 ${incoming.length} 队`],
      [`产速：基础 ${baseRate.toFixed(2)} → ${currentRate.toFixed(2)}/秒`,`容量：基础 ${BASE_CAPACITY[camp.tier]} → ${capacity}`],
      [`速度：基础 ${((b.ruleRevision!=='1.5'?24:80)*CAMP_CONFIG[camp.type].speed).toFixed(2)} → ${(owner?movementSpeed(b,camp,owner):(b.ruleRevision!=='1.5'?24:80)*CAMP_CONFIG[camp.type].speed).toFixed(2)}/秒`,'当前营地升级不改变已在途部队'],
      weapon?[`${CITY_ABILITIES[weapon].label}：${weaponRange(weapon)} 范围 · ${weaponInterval(weapon,camp.tier)/1000} 秒/发`,camp.feintUntil>b.gameMs?'当前停射，现有驻军仍可出征':camp.garrison>0?(weapon==='fire'?'近距离喷火，最多打击三队敌军':'可打路过敌军与范围内敌营'):'驻军为零，按后续节拍检查开火']:
        camp.type==='archery'?['出征齐射一次 · 驻营不自动射击','70 范围，准备 0.5 秒，30%向下取整']:conversion,
    ];
    if(weapon||camp.type==='archery')pages.push(conversion);
    if(weapon&&camp.type==='archery')pages.push(['出征齐射一次 · 70 范围','准备 0.5 秒，人数的 30%向下取整']);
    if(b.engagementVersion===1&&camp.type==='fort')pages.splice(1,0,[`守备驻军减伤 ${ENGAGEMENT_V1.guardReductionPercent}% · 出城不继承`,'与木垒／坚壁取较强值，箭塔是独立城防能力']);
    if(camp.ability)pages.splice(1,0,[`${CAMP_CONFIG[camp.type].troopName} · ${CITY_ABILITIES[camp.ability].name}`,CITY_ABILITIES[camp.ability].description]);
    if(b.ruleRevision!=='1.5')pages.splice(1,0,[`道路出口 ${neighbors(b,camp.id).length} 条 · 仅能向相邻城市派兵`,MAPS[b.mapId].tutorial?'抵达后再次派兵，不能越过中间城池':battleMap(b).description]);
    if(camp.mobilizeUntil>b.gameMs||camp.feintUntil>b.gameMs)pages.push([
      camp.mobilizeUntil>b.gameMs?`征兵剩 ${((camp.mobilizeUntil-b.gameMs)/1000).toFixed(1)} 秒 · 额度 ${asNumber(camp.bonusBudget).toFixed(2)}`:'当前无征兵效果',
      camp.feintUntil>b.gameMs?`停产剩 ${((camp.feintUntil-b.gameMs)/1000).toFixed(1)} 秒`:'当前未受火袭',
    ]);
    if(camp.owner==='P'&&camp.tier!==3){const tier=camp.tier,u=UPGRADE[tier],upgradeRate=asNumber(productionRate(b,{...camp,feintUntil:0},owner,b.gameMs));pages.push([`升级需 ${u.threshold} 兵，消耗 ${u.cost}，留 ${Math.max(0,camp.garrison-u.cost)}`,`自然产速 ${upgradeRate.toFixed(2)} → ${(upgradeRate*asNumber(TIER_RATE[tier===1?2:3])/asNumber(TIER_RATE[tier])).toFixed(2)}/秒`,`升级容量：${capacity} → ${campCapacity({tier:tier===1?2:3},owner)}`]);}
    for(const a of incoming){
      const state=a.volleyState==='pending'?`待齐射：${Math.max(0,(a.volleyCheckAtMs!-b.gameMs)/1000).toFixed(2)} 秒后`:
        a.volleyState==='fired'?'已齐射，本次不再射击':a.volleyState==='skipped'?`已跳过：${a.volleySkipReason==='friendly'?'当时为友方':a.volleySkipReason==='empty'?'当时为空营':'取整伤害为零'}`:'到达后按当时归属结算／整编';
      pages.push([`${factionName(a.faction)} ${a.remainingCount} 兵 · ${( (a.arrivalAtMs-b.gameMs)/1000).toFixed(2)} 秒`,state]);
    }
    this.ctx.font='400 13px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
    const readable:string[][]=[];
    for(const lines of pages){const wrapped:string[]=[];for(const line of lines){let part='';for(const char of line){if(this.ctx.measureText(part+char).width>w-44){wrapped.push(part);part=char;}else part+=char;}if(part)wrapped.push(part);}for(let i=0;i<wrapped.length;i+=2)readable.push(wrapped.slice(i,i+2));}
    const page=this.queryOffset%readable.length;
    this.button('camp-details',`${page+1}/${readable.length} ▸`,w-136,y+3,60,44,()=>{this.queryOffset++;},'quiet');
    this.text(readable[page]![0]!,22,y+53,13,COLORS.muted);if(readable[page]![1])this.text(readable[page]![1]!,22,y+76,13,COLORS.muted);
    if(this.session.page==='battle'&&camp.owner==='P'&&camp.tier!==3)this.upgradeButton(camp,22,y+91,w-44,44);
    else this.text(this.session.page==='pause'?'已暂停，继续对战后可升级':camp.tier===3?'已达最高等级':'敌方与中立营地不可升级',22,y+118,13,COLORS.muted);
  }
  private effectDuration(e:BattleEvent):number{
    if((this.session.match!.battle.ruleRevision==='1.7'||this.session.match!.battle.ruleRevision==='1.8')&&(e.type==='arrival'||e.type==='capture'))return e.type==='capture'?1100:900;
    if(e.type==='tower-shot'&&e.ability==='tower')return 700;
    if(e.type==='tower-shot'&&e.ability==='stone')return 850;
    if(e.type==='tower-shot'&&e.ability==='fire')return 750;
    if(['capture','dispatch','arrival','tower-shot','volley'].includes(e.type))return tacticalDuration(e.type);
    if(e.type==='card'&&(this.session.match!.battle.ruleRevision==='1.7'||this.session.match!.battle.ruleRevision==='1.8'))return tacticImpactDuration(e.reason);
    if(e.type==='card'){const target=this.session.match!.battle.camps.find(c=>c.id===e.targetId);const renewed=e.reason==='mobilize'&&(target?.mobilizeUntil??0)>e.atMs+6000||e.reason==='feint'&&(target?.feintUntil??0)>e.atMs+((this.session.match!.battle.ruleRevision==='1.7'||this.session.match!.battle.ruleRevision==='1.8')?6000:4000);return renewed?280:600;}
    return e.type==='upgrade'?500:160;
  }
  private activeAccents():Set<number>{
    const b=this.session.match!.battle;
    return selectBattleAccents(this.effects.filter(({event:e,created,owner})=>b.gameMs-created<this.effectDuration(e)&&(!['card','upgrade'].includes(e.type)||b.camps.find(c=>c.id===e.targetId)?.owner===owner)).map(e=>e.event));
  }
  private drawCombatAccents(accents:Set<number>):void{
    const b=this.session.match!.battle,reduced=!!this.session.profile?.settings.reducedMotion,crowded=b.armies.length>40;
    for(const {event:e,created}of this.effects){
      const age=b.gameMs-created;if(age<0||!accents.has(e.id))continue;
      const target=b.camps.find(c=>c.id===e.targetId),source=b.camps.find(c=>c.id===e.sourceId);
      if(target&&source&&e.type==='card'&&e.reason==='barrage'){drawArrowRain(this.ctx,this.point(source),this.point(target),age,reduced||crowded);
      }else if(e.type==='tower-shot'&&source&&e.position&&(e.ability==='tower'||e.ability==='stone'||e.ability==='fire')){drawCityWeaponHit(this.ctx,this.point(source),this.point(e.position),e.ability,age,reduced||crowded,this.board.k);
      }else if(target&&e.type==='card'&&(b.ruleRevision==='1.7'||b.ruleRevision==='1.8')){drawTacticImpact(this.ctx,this.point(target),target,e,age,reduced||crowded);
      }else if(e.type==='tower-shot'||e.type==='volley'){
        const from=e.type==='volley'?e.position:source,to=e.type==='volley'?target:e.position;
        if(from&&to)shotAccent(this.ctx,this.point(from),this.point(to),e.faction??null,age,e.type==='volley',reduced,crowded);
      }else if(target&&e.type==='card'&&e.reason==='supply'&&e.faction){
        const p=this.point(target);cardAccent(this.ctx,p.x,p.y,'supply',CAMP_CONFIG[target.type].troop,e.faction,e.amount??0,age,reduced||crowded,this.effectDuration(e));
      }else if(target&&e.type==='arrival'&&e.reason==='enemy'&&e.faction){
        drawContactBurst(this.ctx,this.point(target),age,reduced||crowded);
        tacticalAccent(this.ctx,'arrival',this.point(target),source?this.point(source):null,e.faction,(b.ruleRevision==='1.7'||b.ruleRevision==='1.8')?age*550/900:age,reduced,crowded,source?{troop:CAMP_CONFIG[source.type].troop,count:e.amount??0,defender:target.owner!==e.faction?target.owner:null,defenderTroop:CAMP_CONFIG[target.type].troop}:undefined);
      }else if(target&&e.type==='capture'&&e.faction&&e.faction===target.owner){
        drawContactBurst(this.ctx,this.point(target),age,reduced||crowded);
        // Capture is one combined sequence: retain the actual contact before the flag flourish.
        const arrival=this.effects.find(({event:a})=>a.type==='arrival'&&a.reason==='enemy'&&a.targetId===e.targetId&&a.faction===e.faction&&a.atMs===e.atMs)?.event;
        const origin=arrival&&b.camps.find(c=>c.id===arrival.sourceId);
        if(arrival)tacticalAccent(this.ctx,'arrival',this.point(target),origin?this.point(origin):null,e.faction,(b.ruleRevision==='1.7'||b.ruleRevision==='1.8')?age*550/900:age,reduced,crowded,origin?{troop:CAMP_CONFIG[origin.type].troop,count:arrival.amount??0,captured:true,survivors:target.garrison}:undefined);
      }
    }
  }
  private drawEffects(bounds:Rect,obstacles:Rect[],accents:Set<number>):Map<string,{target:Point;age:number}>{
    const b=this.session.match!.battle,now=b.gameMs,reduced=this.session.profile?.settings.reducedMotion;
    const departures=new Map<string,{target:Point;age:number}>();
    this.effects=this.effects.filter(e=>now-e.created<(e.event.type==='capture'?1600:e.event.type==='card'?1400:e.event.type==='arrival'?1100:1000));
    for(const {event:e,created,owner}of this.effects){
      const target=b.camps.find(c=>c.id===e.targetId),source=b.camps.find(c=>c.id===e.sourceId),age=now-created;
      if(target&&target.owner!==owner&&(e.type==='card'||e.type==='upgrade'))continue;
      const motion=accents.has(e.id);
      if(age<0)continue;
      if(e.type==='army-loss'&&e.reason==='tower-shot'&&(e.amount??0)>0&&age>=380&&age<900&&this.effects.some(({event:shot})=>shot.type==='tower-shot'&&shot.ability==='stone'&&shot.targetId===e.targetId&&shot.atMs===e.atMs)){
        const at=e.position??target;if(at){const p=this.point(at);this.ctx.save();this.ctx.strokeStyle='#21150f';this.ctx.lineWidth=2;this.ctx.font='600 12px serif';this.ctx.textAlign='center';this.ctx.strokeText(`−${e.amount}`,p.x,p.y-18-(reduced?0:(age-380)/40));this.ctx.fillStyle='#d98a70';this.ctx.fillText(`−${e.amount}`,p.x,p.y-18-(reduced?0:(age-380)/40));this.ctx.restore();}
      }
      if(e.type==='dispatch'&&source&&target&&source.owner===e.faction&&motion){
        tacticalAccent(this.ctx,'dispatch',this.point(source),this.point(target),e.faction!,age,!!reduced,b.armies.length>40);
        if(!reduced&&b.armies.length<=40)departures.set(source.id,{target,age});
      }
      if(target&&source&&e.type==='arrival'&&e.reason==='friendly'&&e.faction===target.owner&&motion&&!reduced&&b.armies.length<=40&&this.effects.some(({event:a})=>a.type==='garrison-change'&&a.targetId===e.targetId&&a.atMs===e.atMs&&(a.amount??0)>0)){
        const p=this.point(target);arrivalAccent(this.ctx,p.x,p.y,CAMP_CONFIG[source.type].troop,CAMP_CONFIG[target.type].troop,e.faction!,age*160/550,this.point(source));
      }
      if(target&&e.type==='upgrade'&&motion)upgradeAccent(this.ctx,this.point(target),target.tier,Math.max(20,30*this.board.k)/28,age,!!reduced);
    }
    const receipts:{id:string;point:Point;width:number;amount:number;at:number;stone:boolean}[]=[];
    this.ctx.font='600 11px sans-serif';
    for(const camp of b.camps){
      const badge=this.campBadge(camp);
      for(const receipt of this.troopGains.frames(camp.id,camp.owner,now)){
        const label=`${receipt.amount>0?'+':''}${receipt.amount}`;
        const stone=receipt.amount<0&&this.effects.some(({event:e,created})=>e.type==='tower-shot'&&e.ability==='stone'&&e.targetId===camp.id&&Math.abs(created-receipt.at)<400);
        receipts.push({id:`${camp.id}:${receipt.slot}`,point:{x:badge.x,y:badge.y-12-receipt.slot*18},width:this.ctx.measureText(label).width+6,amount:receipt.amount,at:receipt.at,stone});
      }
    }
    const captions:{id:string;point:Point;width:number;label:string;at:number}[]=[];
    const captionCities=new Set<string>();
    for(const {event,created,owner,caption} of [...this.effects].reverse()){
      if(now<created||now-created>=900||captions.length>=4)continue;
      const camp=b.camps.find(c=>c.id===(event.type==='dispatch'?event.sourceId:event.targetId));
      if(!camp||captionCities.has(camp.id)||event.type!=='dispatch'&&camp.owner!==owner)continue;
      const label=caption;if(!label)continue;
      captionCities.add(camp.id);const badge=this.campBadge(camp);
      captions.push({id:`caption:${event.id}`,point:{x:badge.x-4,y:badge.y-45-(reduced?0:Math.min(16,(now-created)/50))},width:this.ctx.measureText(label).width+12,label,at:created});
    }
    const captionPlaces=placeArmyLabels(captions,bounds,obstacles);
    for(const item of captions){const r=captionPlaces.get(item.id);if(!r)continue;
      this.ctx.save();this.ctx.globalAlpha*=reduced?1:Math.min(1,(900-now+item.at)/200);
      this.ctx.fillStyle='#241E18E8';this.ctx.fillRect(r.x,r.y,r.w,r.h);
      this.text(item.label,r.x+r.w/2,r.y+12,11,'#FFE2A1',600,'center');this.ctx.restore();obstacles.push(r);
    }
    // Local candidates only: when crowded, omit the receipt rather than send it across the map.
    const placed=placeArmyLabels(receipts,bounds,obstacles);
    for(const receipt of receipts){
      const r=placed.get(receipt.id);if(!r)continue;
      const label=`${receipt.amount>0?'+':''}${receipt.amount}`,x=r.x+r.w/2,y=r.y+12;
      this.ctx.save();this.ctx.globalAlpha*=Math.min(1,(700-(now-receipt.at))/200);this.ctx.textAlign='center';this.ctx.textBaseline='middle';this.ctx.font='600 11px sans-serif';
      this.ctx.lineWidth=2;this.ctx.strokeStyle='#30271F';this.ctx.strokeText(label,x,y);this.ctx.fillStyle=receipt.amount>0?'#D4C49D':receipt.stone?'#d98a70':'#CBA58A';this.ctx.fillText(label,x,y);this.ctx.restore();
    }
    return departures;
  }
  private pause():void{
    const s=this.session,m=s.match,{width:w,height:h,top,bottom}=this.viewport;
    if(!m){const y=this.header('对局已暂停');this.wide('home','返回首页',y+50,()=>{s.page='home';});return;}
    this.battle(false);this.regions=[];
    this.ctx.fillStyle='#19130FBD';this.ctx.fillRect(0,0,w,h);
    this.ctx.save();this.ctx.globalAlpha*=s.profile?.settings.reducedMotion?1:.7+.3*Math.min(1,Math.max(0,(this.now-this.pageStarted)/140));
    const expired=s.expired&&!s.temporary,panelH=Math.min(h-top-bottom-24,(this.pauseDetailsOpen?474:340)+(expired?48:0));
    const pw=Math.min(296,w-32),x=(w-pw)/2,y=top+(h-top-bottom-panelH)/2;
    const previousNight=this.nightPanel;this.nightPanel=true;drawAncientPanel(this.ctx,x,y,pw,panelH);
    this.text('已暂停',w/2,y+36,25,COLORS.ink,650,'center',true);
    this.text(`${battleMap(m.battle).name} · ${time(m.battle.gameMs)}`,w/2,y+65,13,COLORS.muted,500,'center');
    this.ctx.save();this.ctx.strokeStyle='#6e5d44';this.ctx.globalAlpha*=.65;this.ctx.lineWidth=1;
    this.ctx.beginPath();this.ctx.moveTo(x+30,y+79);this.ctx.lineTo(x+pw-30,y+79);this.ctx.stroke();this.ctx.restore();
    // The backdrop has no input regions; closing resumes only through the session transaction.
    drawCommandButton(this.ctx,x+pw-66,y+32,36,29,false,false,true);
    this.text(expired?'返回':'继续',x+pw-48,y+46.5,13,'#efe3c8',500,'center',true);
    this.regions.push({id:'back',label:expired?'回首页':'继续对战',x:x+pw-70,y:y+25,w:44,h:44,run:()=>{if(expired)void s.pause('home');else void s.resume();}});
    const contentTop=y+83,contentBottom=y+panelH-82,first=this.startScroll(contentTop,contentBottom);
    let row=contentTop+15-this.scroll;
    row=this.paragraph(expired?(s.match?.meritPolicy!==undefined?'超过 24 小时不能继续。放弃不扣军功；回首页可保留本局。':'超过 24 小时不能继续。旧局放弃扣 10 军功，最低 0；回首页可保留本局。'):s.temporary?'临时练兵 · 不影响原存档':s.match?.modeId==='arena-four'&&!s.match.meritPolicy?'旧局计分：第2/3/4名扣5/8/10，放弃扣10。':'已暂停，战场为你保留',x+16,row,pw-32,13,COLORS.muted,20)+18;
    const gap=(pw-48)/3,actionsX=x+24;
    this.textButton('save-home',s.temporary?'退出练兵':'回首页',actionsX,row,gap-4,44,()=>void s.pause('home'));
    this.textButton('pause-settings','设置',actionsX+gap,row,gap-4,44,()=>this.open('settings'));
    this.textButton('forfeit','放弃',actionsX+gap*2,row,gap-4,44,()=>this.confirmForfeit());
    row+=52;
    this.textButton('pause-details',this.pauseDetailsOpen?'收起军情':'查看军情 ›',w/2-70,row,140,44,()=>{this.pauseDetailsOpen=!this.pauseDetailsOpen;this.scroll=0;});row+=48;
    if(this.pauseDetailsOpen){
      for(const id of PASSIVE_IDS){const level=factionOf(m.battle,'P')!.passives[id];row=this.paragraph(`${CARDS[id].short} ${level} 层 · ${id==='farming'?'产兵':id==='logistics'?'移速':'容量'} +${(asNumber(passiveBonus(id==='logistics'?15:20,level))*100).toFixed(2)}%`,x+18,row+5,pw-36,13,COLORS.muted,21);}
      this.button('army-list',`查看行军 · ${m.battle.armies.length} 队`,x+18,row+8,pw-36,44,()=>{this.cancel();this.selected=null;this.armyPage=0;});row+=60;
    }
    this.endScroll(first,contentTop,contentBottom,row+4);
    if(expired){
      // Status only: the top exit returns home and keeps the battle; no continue hit target.
      this.ctx.fillStyle='rgba(20, 15, 11, 0.28)';this.ctx.fillRect(x+30,y+panelH-78,pw-60,48);
      this.text('已超时，保留待处理',w/2,y+panelH-54,14,'#b9aa90',500,'center');
    }else this.button('resume','继续对战',x+30,y+panelH-78,pw-60,48,()=>void s.resume(),'primary');
    this.nightPanel=previousNight;this.ctx.restore();
  }
  private confirmForfeit():void{
    const p=this.session.profile,m=this.session.match,formal=!this.session.temporary&&m?.rankedCommitment;
    this.modal={title:'放弃本局？',body:formal&&this.session.match?.meritPolicy!==undefined?((this.session.match?.battle.ruleRevision==='1.7'||this.session.match?.battle.ruleRevision==='1.8')?'放弃不扣军功，不获兵法或周胜。':'放弃不扣军功，不获策略或周胜。已用锦囊不返还。'):formal?`军功 ${p!.rankPoints} → ${Math.max(0,p!.rankPoints-10)}，实际扣 ${Math.min(10,p!.rankPoints)}。已用锦囊不返还。`:'本局不计军功。放弃后可重新练兵，不影响已保存的正式进度。',label:'确认放弃',run:()=>void this.session.forfeit()};
  }
  private result():void{
    const s=this.session,p=s.profile,r=s.temporary?.battle.result??p?.latestResult?.result,record=s.temporary?null:p?.latestResult;
    const glory=r?resultHighlight(r,record?.matchId===s.finale.matchId&&s.finale.reversed):null;
    const pending=!s.temporary&&p?.choice?.state==='pending';
    const rewardOnResult=pending&&record?.qualified&&r?.independentWinner==='P'&&p.choice?.matchId===record.matchId;
    if(rewardOnResult&&!glory&&!record?.campaignCode&&!this.resultDetailsOpen&&!s.rewardsEnabled){this.paintedChoice();return;}
    const returnToChoice=()=>{this.scroll=0;if(rewardOnResult&&!glory&&!record?.campaignCode)this.resultDetailsOpen=false;else s.page='choice';};
    const {width:w,height:h,top,bottom:safeBottom}=this.viewport,bottom=h-safeBottom,a=this.strategyArt,c=this.ctx;
    a.background(w,h,'home');this.strategyHeader('战报',()=>{if(rewardOnResult)returnToChoice();else void s.acknowledge();});
    const shareable=!!record?.campaignCode&&record.modeId==='arena-four'&&!!r,footer=shareable?184:128;
    const start=top+62*w/375,contentBottom=bottom-footer,y=start-this.scroll;
    if(!r){this.paragraph('本局已处理，记录已保存。',28,y+30,w-56);this.wide('result-home','返回首页',bottom-70,()=>void s.acknowledge(),true);return;}
    const first=this.startScroll(start,contentBottom),won=r.independentWinner==='P',tied=r.playerRank===1&&!won,compact=contentBottom-start<440;
    const heroH=glory&&compact&&shareable?36:compact?(shareable?44:56):84,elapsed=Math.max(0,this.now-this.pageStarted),quiet=!!p?.settings.reducedMotion;
    a.text(won?'大 胜':tied?'势 均':'惜 败',w/2,y+heroH*(glory&&compact&&shareable?.5:compact&&shareable?.30:.42),compact?(shareable?26:36):46,won?'#F1DFB9':'#D6C5AA');
    if(!(glory&&compact&&shareable))a.text(tied?'并列第 1':`本局第 ${r.playerRank} 名`,w/2,y+heroH-8,12,'#AA987D');
    let row=y+heroH+(compact&&shareable?8:12);const own=r.stats.find(st=>st.faction==='P'),col=(w-56)/3;
    if(glory){const tight=contentBottom-start<230;drawVictoryHighlight(c,24,row,w-48,glory,elapsed,quiet,tight);row+=tight?144:166;}
    a.line(28,row,w-28,row);row+=compact?18:29;
    for(const [i,label]of [`占城 ${own?.camps??0}`,`余兵 ${own?.troops??0}`,`用时 ${time(r.atMs)}`].entries()){
      let size=14;while(size>8&&this.lines(label,col-12,size).length>1)size--;
      a.text(label,28+col*(i+.5),row,size,'#E6D2AF');if(i<2)a.line(28+col*(i+1),row-10,28+col*(i+1),row+10);
    }
    row+=compact?20:28;a.line(28,row,w-28,row);row+=compact?16:25;
    if(shareable){
      row=this.paragraph(victoryReason(r),28,row,w-56,12,'#E6D2AF',18)+8;
      for(const tag of highlightTags(r,record.review)){
        this.box(24,row-7,w-48,48,'#392B1FE8',4,'#A8854E');
        a.text(tag.title,36,row+6,16,'#E8C985','left');a.text(tag.detail,36,row+27,w<340?10:11,'#CFB994','left');row+=57;
      }
      row=this.paragraph('排名规则：先比占城数，再比总兵力。',28,row,w-56,12,'#E6D2AF',19)+6;
      const opponent=parseCampaign(record.challengeCode)?.score;
      if(opponent){
        a.text('同图战绩对照',28,row,15,'#E8C985','left');row+=24;
        for(const text of [`我方：${time(r.atMs)} · ${own!.camps} 城 · ${own!.troops} 兵`,`邀约：${time(opponent.atMs)} · ${opponent.camps} 城 · ${opponent.troops} 兵`,`我方${won?'夺冠':tied?'并列第一':`第 ${r.playerRank} 名`}／邀约${opponent.won?'夺冠':opponent.rank===1?'并列第一':`第 ${opponent.rank} 名`}`]){row=this.paragraph(text,28,row,w-56,12,'#D8C29B',19)+5;}
        row=this.paragraph('仅作参考：兵法各自携带，邀约成绩未经服务器核验。',28,row,w-56,11,'#AA987D',18)+12;
      }
    }
    if(shareable){this.commanderPlate(row);row+=55;}
    row=this.paragraph(resultExplanation(r),28,row,w-56,12,COLORS.muted,20)+(compact?12:18);
    if(record?.modeId==='arena-four'){
      const shown=quiet||record.rankDeltaApplied<=0?record.rankDeltaApplied:Math.round(record.rankDeltaApplied*Math.min(1,elapsed/650));
      const delta=`军功 ${shown>=0?'+':''}${shown}`,pointSize=this.lines(delta,w-104,30).length>1?20:30;
      a.text(delta,w/2,row+8,pointSize,'#E7C887');
      this.resultBadge(record.matchId,record.rankPointsBefore,record.rankPointsAfter,w-42,row+8,row-12);row+=compact?35:43;
      const reportPoints=record.rankPointsAfter+(record.bonusMerit??0);
      for(const label of this.lines(`${rankName(reportPoints)} · 当前 ${reportPoints}`,w-56,13)){a.text(label,w/2,row,13,'#AA987D');row+=20;}
      if(record.bonusMerit){row=this.paragraph(`激励军功 +${record.bonusMerit} · 已领取一次`,28,row+8,w-56,13,'#DEC18B',21)+10;}
      else if(s.rewardsEnabled&&bonusAvailable(record)){this.button('reward-merit',s.rewardBusy?'激励处理中…':`${s.rewardDemo?'演示 · ':''}军功双倍领取 +${bonusAvailable(record)}`,24,row+6,w-48,44,()=>this.rewardPrompt('merit-double'),'secondary');row+=62;}
      row+=compact?6:10;
      if(record.meritPolicy==='tiered-v1'&&!won&&record.rankDeltaApplied===0&&[2,3].includes(r.playerRank))row=this.paragraph('参与军功需成功派兵、战斗满 60 秒并自然结算。',28,row,w-56,12,COLORS.muted,19)+8;
      if(won&&!record.qualified)row=this.paragraph('本局未有效派兵，不获军功、策略或周胜。',28,row,w-56,13,COLORS.muted,21)+10;
    }else row=this.paragraph(s.temporary?'临时练兵 · 不写首胜，不计军功、不发策略':won?'教学首胜解锁新的候选资格，不直接赠卡。':'练兵不扣军功，可以免费重试。',28,row,w-56,14,COLORS.muted,22)+10;
    const detailsY=row,teaching=record?.modeId==='tutorial'||!!s.temporary;
    const toggleDetails=()=>{
      this.resultDetailsOpen=!this.resultDetailsOpen;
      if(!this.resultDetailsOpen)this.scroll=0;
      else if(teaching)this.scroll+=Math.max(0,Math.min(detailsY-start,detailsY+81+r.stats.length*44-contentBottom));
    };
    if(!shareable){this.textButton('result-details',this.resultDetailsOpen?'收起详情 ‹':'各方战绩 ›',w/2-70,row,140,44,toggleDetails);row+=54;}
    if(this.resultDetailsOpen){
      a.line(28,row-4,w-28,row-4);row+=17;
      if(record?.modeId==='arena-four'){
        if(record.rankDeltaRequested<record.rankDeltaApplied)row=this.paragraph(`军功最低为 0，本次实际扣除 ${-record.rankDeltaApplied}。`,28,row,w-56,13,COLORS.muted,21)+10;
        const oldLevel=Math.floor(record.rankPointsBefore/30),newLevel=Math.floor(record.rankPointsAfter/30);
        if(newLevel!==oldLevel)row=this.paragraph(`${newLevel>oldLevel?'军衔晋升':'当前军衔调整'}：${rankName(record.rankPointsBefore)} → ${rankName(record.rankPointsAfter)}`,28,row,w-56,13,COLORS.player,21)+8;
        a.text(`本周 ${record.winsAfter} 胜`,28,row,12,'#AA987D','left');row+=30;
      }
      for(const st of r.stats){
        const player=st.faction==='P';c.fillStyle=player?'#B18A4530':'#0F0D0A55';c.fillRect(24,row-15,w-48,40);
        a.text(st.rank===null?'·':String(st.rank),42,row+6,19,player?'#E7C887':'#AA987D');
        this.text(factionName(st.faction),64,row,12,player?'#EAD7B4':'#B7A58B');
        this.text(`${st.camps} 城 / ${st.troops} 兵`,64,row+18,11,'#AA987D');
        row+=44;
      }
    }
    this.endScroll(first,start,contentBottom,row+10);
    c.fillStyle='#15110FEF';c.fillRect(0,bottom-footer+4,w,footer-4);
    if(shareable){
      const bw=(w-48)/2;
      this.button('result-share','炫耀战绩',20,bottom-174,bw,44,()=>this.shareResult(),'secondary');
      this.button('result-challenge','邀友挑战此图',28+bw,bottom-174,bw,44,()=>{if(record.campaignCode)this.shareResult(true);else this.notify('旧战报未保存地图码，请新开一局');},record.campaignCode?'secondary':'quiet');
    }
    if(pending)this.wide('result-rewards',record?.campaignCode?'领取战赏':'返回择赏',bottom-112,returnToChoice,true);
    else if(record?.modeId==='tutorial'||s.temporary){
      const mapId=s.temporary?.battle.mapId??record!.mapId,temporary=!!s.temporary,next=mapId==='L01'?'L02':mapId==='L02'?'L03':null;
      this.wide('again',!won?'重试本关':temporary?'再练一次':next?'继续下一课':'前往帐前军议',bottom-112,()=>{if(s.busy)return;void(async()=>{
        await s.acknowledge(won&&!temporary&&!next?'prepare':'home');if(s.error&&!temporary)return;
        if(!won||temporary)await s.start(mapId,temporary);else if(next)await s.start(next);
      })();},true);
    }else this.wide('again','再战一局',bottom-112,()=>{if(s.busy)return;void(async()=>{await s.acknowledge('prepare');if(s.page==='prepare'&&!s.error)void s.startFormal();})();},true);
    if(shareable)this.textButton('result-details',this.resultDetailsOpen?'收起详情 ‹':'各方战绩 ›',20,bottom-53,(w-48)/2,44,toggleDetails);
    this.textButton('result-home',!p?'返回记录处理':'回首页',shareable?w/2+4:w/2-80,bottom-53,shareable?(w-48)/2:160,44,()=>{if(!s.busy)void s.acknowledge('home');});
  }
  private resultBadge(matchId:string,before:number,after:number,x:number,y:number,row:number):void{
    const c=this.ctx,feedback=this.resultFeedback?.matchId===matchId?this.resultFeedback:null;
    const level=(points:number)=>Math.floor(points/30),tier=(points:number)=>level(points)===0?0:level(points)>=36?8:Math.floor((level(points)-1)/5)+1;
    const changed=level(before)!==level(after),promotion=after>before&&changed,cross=promotion&&tier(before)!==tier(after);
    const duration=cross?300:promotion?220:after<before?150:0;
    if(feedback&&feedback.started===null)feedback.started=this.now;
    const elapsed=feedback?Math.max(0,this.now-feedback.started!):duration;
    const progress=duration?Math.min(1,elapsed/duration):1;
    if(progress===1)this.resultFeedback=null;
    if(cross&&progress<1){c.save();c.globalAlpha=1-progress;bronzeMeritCoin(c,x,y,12,'赏');c.restore();}
    c.save();c.globalAlpha=cross?progress:after<before?.65+.35*progress:1;c.translate(x,y);c.scale(cross?.75+.25*progress:1,1);bronzeMeritCoin(c,0,0,12,'赏');c.restore();
    if(promotion&&progress<1){c.save();c.globalAlpha=(1-progress)*.65;rounded(c,20,row,this.viewport.width-40,78,16);c.strokeStyle=COLORS.player;c.lineWidth=2;c.stroke();c.restore();}
  }
  private expiry():string{const p=this.session.profile!;const date=new Date(nextWeekAt(p.weekId)+8*3600000).toISOString().slice(5,10);return `北京时间 ${date} 周一 00:00 到期`;}
  private choice():void{
    if(this.session.profile?.choice?.state==='pending'){this.paintedChoice();return;}
    const y=this.header('择赏',()=>void this.session.acknowledge());this.paragraph('此赏已领，或已过期。',22,y+30,this.viewport.width-44);
  }
  private library():void{this.paintedLibrary();}
  private openCardDetails(id:CardId):void{this.detailRevision++;this.librarySelection=id;this.detailScroll=0;this.detailMaxScroll=0;this.cardRulesOpen=false;this.gesture=null;}
  private closeCardDetails():void{this.detailRevision++;this.librarySelection=null;this.detailScroll=0;this.detailMaxScroll=0;this.cardRulesOpen=false;this.gesture=null;}
  private strategyHeader(title:string,back:()=>void,close=false):void{
    const {width:w,top}=this.viewport,k=w/375,a=this.strategyArt,c=this.ctx;
    c.save();c.translate(0,top);c.scale(k,k);a.text('‹',28,23,29,'#C4A26A');a.text(title,187.5,22,18);a.text('谋定山河',346,23,10,'#AA987D','right');a.line(24,49,351,49);c.restore();
    this.regions.push({id:close?'card-sheet-close':'back',label:'返回',x:8,y:top,w:48,h:44,run:back});
  }
  private strategyContent(logicalEnd:number,footer:number,detail=false):StrategyLayout{
    const {width:w,height:h,top,bottom}=this.viewport,k=w/375,offset=top-26*k,clipTop=top+54*k,clipBottom=h-bottom-footer;
    const max=Math.max(0,offset+logicalEnd*k-clipBottom);
    if(detail){this.detailMaxScroll=max;this.detailScroll=Math.min(this.detailScroll,max);}else{this.maxScroll=max;this.scroll=Math.min(this.scroll,max);}
    const origin=offset-(detail?this.detailScroll:this.scroll),first=this.regions.length,c=this.ctx;
    c.save();c.beginPath();c.rect(0,clipTop,w,Math.max(0,clipBottom-clipTop));c.clip();c.translate(0,origin);c.scale(k,k);
    return {k,origin,clipTop,clipBottom,first};
  }
  private strategyRegion(l:StrategyLayout,id:string,label:string,x:number,y:number,w:number,h:number,run:()=>void):void{
    this.regions.push({id,label,x:x*l.k,y:l.origin+y*l.k,w:w*l.k,h:Math.max(44,h*l.k),run});
  }
  private endStrategyContent(l:StrategyLayout):void{
    this.ctx.restore();const width=this.viewport.width;
    this.regions=this.regions.flatMap((r,i)=>{if(i<l.first)return[r];const x=Math.max(0,r.x),right=Math.min(width,r.x+r.w),y=Math.max(l.clipTop,r.y),bottom=Math.min(l.clipBottom,r.y+r.h);return right-x>=44&&bottom-y>=44?[{...r,x,y,w:right-x,h:bottom-y}]:[];});
    if(this.carouselArea){const a=this.carouselArea;a.y=Math.max(a.y,l.clipTop);a.h=Math.max(0,Math.min(a.bottom,l.clipBottom)-a.y);}
  }
  private selectStrategy(id:CardId,reward:boolean,details=false):void{
    if(this.session.busy)return;
    if(reward){
      const p=this.session.profile!,choice=p.choice;if(choice?.state!=='pending'||!choice.candidateIds.includes(id))return;
      const value=CARDS[id].kind==='active'?(p.activeInventory[id as ActiveCardId]??0):p.passiveLevels[id as 'farming'];
      if(!Number.isSafeInteger(value+1)){this.notify('该卡数量超出可保存范围，请选择其他候选');return;}
      this.selectedChoice=id;
    }else this.libraryFocus=id;
    this.strategyDeck.select(id,this.now,!!this.session.profile?.settings.reducedMotion);
    if(details)this.openCardDetails(id);
  }
  private strategyCarousel(l:StrategyLayout,y:number,ids:readonly CardId[],reward:boolean):void{
    const p=this.session.profile!,key=reward?`reward:${p.generation}:${p.weekId}:${p.choice!.choiceId}:${ids.join(',')}`:'library';
    this.strategyDeck.configure(key,ids,reward?this.selectedChoice:this.libraryFocus);
    const deck=this.strategyDeck,position=deck.sample(this.now,!!p.settings.reducedMotion),a=this.strategyArt,focus=deck.focus;
    const ordered=ids.map((id,i)=>({id,d:i-position})).filter(o=>Math.abs(o.d)<2.5).sort((x,z)=>Math.abs(z.d)-Math.abs(x.d));
    for(const {id,d}of ordered){const t=Math.min(1,Math.abs(d)),w=165-t*51,h=229-t*65;a.card(id,187.5+d*132-w/2,y+t*37,w,h,Math.abs(d)<.3,d*.13,!reward&&CARDS[id].kind!=='active'&&!p.unlockedCardIds.includes(id));}
    const index=focus?ids.indexOf(focus):0;a.text(`‹   ${index+1} / ${ids.length}   ›`,187.5,y+248,11,'#AA987D');
    this.carouselArea={x:0,y:l.origin+y*l.k,w:this.viewport.width,h:229*l.k,bottom:l.origin+(y+229)*l.k,scale:l.k,reward};
    for(const [i,id]of ids.entries()){
      const rel=i-index;if(Math.abs(rel)>1)continue;
      const x=rel<0?6:rel>0?278:102,w=rel===0?171:91;
      this.strategyRegion(l,`${reward?'choice':'library-focus'}-${id}`,`${reward?'选择':'查看'}${CARDS[id].name}`,x,y+(rel===0?0:35),w,rel===0?229:164,()=>this.selectStrategy(id,reward,rel===0));
    }
  }
  private paintedLibrary():void{
    const p=this.session.profile!,{width:w,height:h}=this.viewport,a=this.strategyArt;
    a.background(w,h);this.strategyHeader('兵法录',()=>{this.session.page=this.session.returnPage;});
    const l=this.strategyContent(875,10);a.text('兵 法 军 令',187.5,111,29);a.text('滑动选策 · 点选详阅',187.5,146,12,'#AA987D');a.glow(187,300,150,'#D7A75A38');
    this.strategyCarousel(l,185,[...ALL_ACTIVE_IDS,...PASSIVE_IDS],false);
    const id=this.strategyDeck.focus??this.libraryFocus;
    a.line(40,444,335,444,'#BB966266');a.text(STRATEGY_CAPTIONS[id],187.5,464,16,'#D6BE94');a.text((CARDS[id].kind==='active'||p.unlockedCardIds.includes(id))?'详阅此策  ›':'尚未解锁 · 查看条件',187.5,494,12,'#C4A26A');
    this.strategyRegion(l,'library-detail',`查看${CARDS[id].name}详情`,95,473,185,44,()=>this.openCardDetails(id));
    for(const [title,ids,y,columns]of [['军令',ALL_ACTIVE_IDS,556,3],['兵法',PASSIVE_IDS,781,3]] as const){
      a.text(title,26,y-18,13,'#AA987D','left');a.line(92,y-18,349,y-18,'#8F70403D');
      const cw=101,gap=10,ch=82;
      for(const [i,cardId]of ids.entries()){
        const x=26+(i%columns)*(cw+gap),rowY=y+Math.floor(i/columns)*100,open=CARDS[cardId].kind==='active'||p.unlockedCardIds.includes(cardId),c=this.ctx;
        c.fillStyle=id===cardId?'#65503466':'#100E0C90';c.fillRect(x,rowY,cw,ch);c.strokeStyle=id===cardId?'#E2B575':'#82613D88';c.lineWidth=id===cardId?1.2:.6;c.strokeRect(x+.5,rowY+.5,cw-1,ch-1);
        c.save();c.globalAlpha*=open?1:.4;drawStrategyIllustration(c,x+4,rowY+3,cw-8,ch-25,cardId,false);c.restore();
        a.text(CARDS[cardId].name,x+cw/2,rowY+ch-13,12,open?'#F1DFB9':'#AA987D');if(!open)a.text('封',x+cw-9,rowY+12,10,'#AA987D');
        this.strategyRegion(l,`library-${cardId}`,`选择${CARDS[cardId].name}，${open?'已解锁':'未解锁'}`,x,rowY,cw,ch,()=>this.selectStrategy(cardId,false));
      }
    }
    this.endStrategyContent(l);
  }
  private paintedChoice():void{
    const s=this.session,p=s.profile!,choice=p.choice!,{width:w,height:h,bottom}=this.viewport,a=this.strategyArt,c=this.ctx;
    const result=s.page==='result',record=result?p.latestResult:null,r=record?.result,own=r?.stats.find(st=>st.faction==='P');
    this.strategyDeck.configure(`reward:${p.generation}:${p.weekId}:${choice.choiceId}:${choice.candidateIds.join(',')}`,choice.candidateIds,this.selectedChoice);
    a.background(w,h,'home');this.strategyHeader(result?'战役告捷':'择赏',()=>void s.acknowledge());
    if(choice.candidateIds.length===0){
      this.paragraph('暂无可领战赏。',24,this.viewport.top+100,w-48);
      this.wide('abandon-choice','辞赏',h-bottom-56,()=>{this.modal={title:'辞去此赏？',body:'辞赏后不再补发。',label:'确认放弃',run:()=>void s.abandonChoice()};},true);
      return;
    }
    const focus=this.strategyDeck.focus&&choice.candidateIds.includes(this.strategyDeck.focus)?this.strategyDeck.focus:choice.candidateIds[Math.floor(choice.candidateIds.length/2)]!;
    const id=this.selectedChoice&&choice.candidateIds.includes(this.selectedChoice)?this.selectedChoice:focus,card=CARDS[id],value=card.kind==='active'?(p.activeInventory[id as ActiveCardId]??0):p.passiveLevels[id as 'farming'],receivable=Number.isSafeInteger(value+1);
    const stock=receivable?`${card.kind==='active'?'库存':'层数'} ${value} → ${value+1}`:'数量超出可保存范围';
    const bonus=card.kind==='passive'&&receivable?`${id==='farming'?'产速':id==='logistics'?'移速':'容量'} +${(asNumber(passiveBonus(id==='logistics'?15:20,value))*100).toFixed(2)}% → +${(asNumber(passiveBonus(id==='logistics'?15:20,value+1))*100).toFixed(2)}%`:'';
    const shortEffect=id==='mobilize'?'己营增募 6 秒':id==='march'?'旧局出征速度 ×1.4':id==='supply'?'旧局立即补充最多 6 兵':id==='feint'?'旧局停产 4 秒，塔营同时停射':id==='farming'?'本周每局提高自然产速':id==='logistics'?'本周每局提高新出征速度':'本周每局提高驻军容量';
    const textLines=this.lines(stock,327,14),bonusLines=bonus?this.lines(bonus,327,12):[];
    const compact=(h-this.viewport.top-bottom)/(w/375)<700,shift=(compact?-110:0)-(result?0:54);
    const detailY=650+shift+textLines.length*21+bonusLines.length*20;
    const l=this.strategyContent(detailY+10,114);
    a.text(result?'大 胜':'战 赏',187.5,compact?104:126,compact?38:58);if(!compact){a.seal(result?'捷':'赏',291,126);a.line(74,177,301,177);}
    if(r)a.text(`占城 ${own?.camps??0} · 余兵 ${own?.troops??0} · ${time(r.atMs)}`,187.5,compact?145:202,13,'#BDAA8C');
    if(record){
      const delta=p.settings.reducedMotion||record.rankDeltaApplied<=0?record.rankDeltaApplied:Math.round(record.rankDeltaApplied*Math.min(1,Math.max(0,this.now-this.pageStarted)/650));
      a.text(`军功 ${delta>=0?'+':''}${delta}`,187.5,compact?177:246,compact?23:30,'#E7C887');this.resultBadge(record.matchId,record.rankPointsBefore,record.rankPointsAfter,334,compact?177:246,compact?158:227);
    }
    a.ornament(303+shift,`${choice.candidateIds.length} 策 · 择一领赏`);this.strategyCarousel(l,337+shift,choice.candidateIds,true);
    a.text(shortEffect,187.5,611+shift,17);let row=646+shift;
    for(const line of textLines){a.text(line,187.5,row,14,receivable?'#C4A26A':'#E7A282');row+=21;}
    for(const line of bonusLines){a.text(line,187.5,row,12,'#C4A26A');row+=20;}
    this.endStrategyContent(l);
    const selected=this.selectedChoice&&choice.candidateIds.includes(this.selectedChoice)?this.selectedChoice:null;
    const allowed=selected&&Number.isSafeInteger((CARDS[selected].kind==='active'?(p.activeInventory[selected as ActiveCardId]??0):p.passiveLevels[selected as 'farming'])+1);
    c.fillStyle='#15110FEF';c.fillRect(0,h-bottom-114,w,114);
    const buttonId=result?'choose-reward':'claim';this.wide(buttonId,selected?`领赏 · ${CARDS[selected].short} ×1`:'请先择一策',h-bottom-106,()=>{if(selected&&!s.busy)void s.claim(selected);},!!allowed);
    if(!allowed)this.regions=this.regions.filter(r=>r.id!==buttonId);
    if(result){
      this.textButton('result-details','查看战报 ›',20,h-bottom-52,(w-48)/2,44,()=>{this.resultDetailsOpen=true;this.scroll=0;});
      this.textButton('result-home','回首页',28+(w-48)/2,h-bottom-52,(w-48)/2,44,()=>void s.acknowledge());
    }else this.textButton('abandon-choice','辞赏',20,h-bottom-52,w-40,44,()=>{this.modal={title:'辞去此赏？',body:'辞赏后，本次战赏不再补发。',label:'确认放弃',run:()=>void s.abandonChoice()};});
  }
  private drawCardSheet():void{
    const id=this.librarySelection!,card=CARDS[id],d=STRATEGY_DETAILS[id],p=this.session.profile!,c=this.ctx,a=this.strategyArt,{width:w,height:h,bottom}=this.viewport;
    this.regions=[];this.carouselArea=null;a.background(w,h,'field-tent');this.strategyHeader('计策详解',()=>this.closeCardDetails(),true);
    const catalogue=this.session.page==='library',open=card.kind==='active'||p.unlockedCardIds.includes(id),value=card.kind==='active'?(p.activeInventory[id as ActiveCardId]??0):p.passiveLevels[id as 'farming'];
    const stock=card.kind==='active'?`再施间隔 ${TACTICS[id as ActiveCardId].cooldown/1000} 秒` :catalogue||!open?'':`本周累计 ${value} 层`;
    const bonus=!catalogue&&open&&card.kind==='passive'?`当前增益 +${(asNumber(passiveBonus(id==='logistics'?15:20,value))*100).toFixed(2)}%${id==='fortification'?` · 一级容量 ${campCapacity({tier:1},{passives:p.passiveLevels})}`:''}`:'';
    const extra=[...this.lines(stock,327,13),...this.lines(bonus,327,13)];
    const ruleLines=this.cardRulesOpen?[...this.lines(card.kind==='active'?TACTICS[id as ActiveCardId].description:card.description,327,14),...this.lines(card.kind==='active'?'六策皆备，可自由施用。':`${this.expiry()}，解锁资格保留。`,327,12)]:[];
    const ruleY=716+extra.length*22,end=ruleY+Math.max(48,44/(w/375))+12+ruleLines.length*23;
    const l=this.strategyContent(end,64,true);
    a.text(d.target,187.5,105,12,'#C4A26A');a.text(card.name,187.5,148,35);a.text(STRATEGY_CAPTIONS[id],187.5,185,15,'#AA987D');a.card(id,150,212,75,94,false,0,!open);a.scene(id);a.ornament(552,card.kind==='passive'?'首卷示例':'施策之效');
    a.text(d.stats[0]!,102,584,14,'#AA987D');a.text(d.stats[1]!,102,620,d.stats[1]!.length>5?27:33);a.line(187,574,187,643,'#AD8C5455');a.text(d.stats[2]!,272,584,14,'#AA987D');a.text(d.stats[3]!,272,620,d.stats[3]!.length>5?23:25);
    a.text(d.note,187.5,670,12,'#AA987D');if(card.kind==='passive')a.text(`通关「${MAPS[card.lesson].name}」解锁`,187.5,697,11,'#AA987D');
    let row=721;for(const line of extra){a.text(line,187.5,row,13,'#C4A26A');row+=22;}
    a.text(this.cardRulesOpen?'收起细则':'施策细则 ›',187.5,ruleY+22,13,'#C4A26A');this.strategyRegion(l,'card-rules',this.cardRulesOpen?'收起细则':'施策细则 ›',95,ruleY,185,44,()=>{this.cardRulesOpen=!this.cardRulesOpen;});
    row=ruleY+57;for(const line of ruleLines){a.text(line,24,row,14,'#D5BE99','left');row+=23;}
    this.endStrategyContent(l);c.fillStyle='#15110FEF';c.fillRect(0,h-bottom-64,w,64);
    this.wide('card-sheet-done',catalogue?'返回兵法录':this.session.page==='prepare'?'返回军议':'返回择赏',h-bottom-56,()=>this.closeCardDetails(),true);
  }
  private ranks():void{
    const p=this.session.profile!,w=this.viewport.width,start=this.header('军衔册',()=>{this.session.page=this.session.returnPage;}),y=start-this.scroll,bottom=this.viewport.height-this.viewport.bottom,first=this.startScroll(start-10,bottom);
    const title=rankName(p.rankPoints),titleSize=this.lines(title,w-56,26).length>1?20:26;
    const bannerHeight=Math.max(86,Math.min(136,(bottom-start)*.23));
    drawRankStandard(this.ctx,w/2,y+bannerHeight/2,bannerHeight,p.rankPoints);
    this.text('军',w/2,y+bannerHeight*.515,Math.round(bannerHeight*.29),'#E3C797',550,'center',true);
    let row=y+bannerHeight+24;
    for(const line of this.lines(title,w-56,titleSize)){this.text(line,w/2,row,titleSize,COLORS.ink,650,'center',true);row+=30;}
    const merit=`军功 ${p.rankPoints}`,meritSize=this.lines(merit,w-56,26).length>1?18:26;
    this.text(merit,w/2,row+6,meritSize,COLORS.player,650,'center');row+=38;
    this.text('晋阶进度',32,row,12,COLORS.muted);this.text(`${p.rankPoints%30} / 30`,w-32,row,12,COLORS.muted,500,'right');
    meritRuler(this.ctx,32,row+17,w-64,(p.rankPoints%30)/30);
    this.text(`下一级还需 ${30-p.rankPoints%30} 军功`,w/2,row+47,14,COLORS.ink,500,'center');

    const paperTop=row+69,left=32,right=w-32,inner=w-64;
    const historyLines=this.lines(rankName(p.highestRankPoints),inner,18);
    const metrics=[{label:'最高军功',value:String(p.highestRankPoints)}];
    if(p.weeklyRecord)metrics.push(
      {label:'上周胜场',value:`${p.weeklyRecord.lastWeekWins} 胜`},
      {label:'已归档',value:`${p.weeklyRecord.archivedWeeks} 周`},
      {label:'冠军累计',value:String(p.weeklyRecord.totalWins)},
      {label:'最佳单周',value:`${p.weeklyRecord.bestWins} 胜`},
    );
    // Measure actual values before painting the paper: large saved integers never collide with labels.
    const metricRows=metrics.map(metric=>{
      this.ctx.font='600 16px sans-serif';const stacked=this.ctx.measureText(metric.value).width>inner-80;
      const lines=this.lines(metric.value,stacked?inner:inner-80,16);
      return {...metric,lines,stacked,height:stacked?22+lines.length*22:34};
    });
    const weekLines=p.weeklyRecord?this.lines(`${p.weeklyRecord.lastWeekId} 起的一周`,inner,12):[];
    const ruleNotes=this.lines('军衔为游戏化设计，并非历史统一晋升制度。军衔没有战斗属性。新局独立冠军 +30；第二 +15、第三 +5，需成功派兵、战斗满 60 秒并自然结算；第四、并列第一与放弃为 0，不扣军功。军衔与历史最高保留；旧局仍按开局时约定计分。',inner,13);
    const names=['军司马','都尉','校尉','中郎将','偏将军','车骑将军','骠骑将军','大将军'];
    const routes=names.map((name,i)=>({name,points:30+i*150,lines:this.lines(i===7?'1080 军功起 · 小级持续增加':`${30+i*150} 军功起 · 每衔五级`,inner-28,12)}));
    const historyHeight=58+historyLines.length*25+metricRows[0]!.height;
    const weekHeight=p.weeklyRecord?62+weekLines.length*18+metricRows.slice(1).reduce((n,r)=>n+r.height,0):0;
    const rulesHeight=this.rankRulesOpen?routes.reduce((n,r)=>n+32+r.lines.length*18,0)+4+ruleNotes.length*22:0;
    const paperHeight=historyHeight+weekHeight+84+rulesHeight;
    drawWarmCard(this.ctx,16,paperTop,w-32,paperHeight);this.nightPanel=true;
    const divider=(yy:number)=>{this.ctx.strokeStyle='#8D73523D';this.ctx.lineWidth=1;this.ctx.beginPath();this.ctx.moveTo(left,yy);this.ctx.lineTo(right,yy);this.ctx.stroke();};
    const metric=(item:typeof metricRows[number],yy:number)=>{
      this.text(item.label,left,yy,13,'#c5b393');
      item.lines.forEach((line,i)=>this.text(line,item.stacked?left:right,yy+(item.stacked?22+i*22:0),16,'#efe3c8',600,item.stacked?'left':'right'));
      return yy+item.height;
    };
    row=paperTop+27;this.text('历史最高',left,row,13,'#c5b393',600);row+=27;
    for(const line of historyLines){this.text(line,left,row,18,'#efe3c8',600);row+=25;}
    row=metric(metricRows[0]!,row+4);
    if(p.weeklyRecord){
      divider(row+2);row+=29;this.text('周战绩纪念',left,row,14,'#efe3c8',600);row+=23;
      for(const line of weekLines){this.text(line,left,row,12,'#c5b393');row+=18;}
      row+=10;
      for(const item of metricRows.slice(1))row=metric(item,row);
    }
    divider(row+2);row+=12;
    const rulesLabel=this.rankRulesOpen?'收起军衔路线与规则':'查看军衔路线与规则',pressed=this.gesture?.region?.id==='rank-rules'&&!this.gesture.drag;
    drawAncientPanelControl(this.ctx,left,row,inner,44,pressed||this.rankRulesOpen);
    this.text(rulesLabel,w/2,row+22+(pressed?2:0),14,pressed?'#efe3c8':'#d8c69e',550,'center');
    this.regions.push({id:'rank-rules',label:rulesLabel,x:left,y:row,w:inner,h:44,run:()=>{this.rankRulesOpen=!this.rankRulesOpen;if(!this.rankRulesOpen)this.scroll=0;}});row+=60;
    if(this.rankRulesOpen){
      for(const route of routes){
        rankBadge(this.ctx,left+9,row,9,route.points);this.text(route.name,left+28,row,15,'#efe3c8',600);
        route.lines.forEach((line,i)=>this.text(line,left+28,row+21+i*18,12,'#c5b393'));row+=32+route.lines.length*18;
      }
      row+=4;for(const line of ruleNotes){this.text(line,left,row,13,'#c5b393');row+=22;}
    }
    this.nightPanel=true;
    this.endScroll(first,start-10,bottom,Math.max(row+12,paperTop+paperHeight+12));
  }

  private settings():void{
    const s=this.session,p=s.profile,{width:w,height:h,top,bottom}=this.viewport,c=this.ctx,a=this.strategyArt;
    const close=()=>{s.page=s.returnPage;};
    a.background(w,h,'field-tent');this.strategyHeader('军帐设置',close);
    const start=top+Math.round(80*w/375),edge=h-bottom-76,first=this.startScroll(top+56*w/375,edge),row=start-this.scroll,art=getArtStatus();
    let end=row+70;
    if(!p)this.paragraph('存档尚未恢复，可关闭查看恢复选项。',28,row+22,w-56,14,COLORS.muted,23);
    else{
      a.text('声画',28,row+16,13,'#C4A26A','left');
      if(p.settings.sound&&this.soundPreview)this.textButton('test-sound','试听',w-92,row-6,64,44,()=>{if(this.session.profile?.settings.sound)this.soundPreview?.();});
      const controlsY=row+44,rowHeight=78;
      drawWarmCard(c,24,controlsY,w-48,rowHeight*3);
      const controls=[['sound','声音',''],['vibration','震动','夺城、施策、升级与胜负提醒'],['reducedMotion','减少动态','减少装饰动效']] as const;
      for(const [i,[key,name,description]]of controls.entries()){
        const yy=controlsY+i*rowHeight,enabled=p.settings[key],sx=w-112;
        const pressed=this.gesture?.region?.id===`setting-${key}`&&!this.gesture.drag;
        if(pressed)drawInkWash(c,25,yy,w-50,rowHeight,true,true);
        a.text(name,40,yy+(description?26:39),18,'#F1DFB9','left');if(description)this.text(description,40,yy+51,12,'#AA987D');
        if(i>0)a.line(40,yy,w-40,yy,'#96734544');
        const sealY=yy+22+(pressed?2:0);
        let visual=this.settingVisuals.get(key);
        if(!visual)visual={enabled,from:enabled?1:0,started:this.now};
        else if(visual.enabled!==enabled){const progress=Math.min(1,Math.max(0,(this.now-visual.started)/100));visual={enabled,from:visual.from+((visual.enabled?1:0)-visual.from)*progress,started:this.now};}
        this.settingVisuals.set(key,visual);
        const progress=p.settings.reducedMotion?1:Math.min(1,Math.max(0,(this.now-visual.started)/100)),position=visual.from+((enabled?1:0)-visual.from)*progress;
        rounded(c,sx-3,sealY-3,72,36,18);c.fillStyle='#100E0BC9';c.fill();c.strokeStyle='#96734577';c.lineWidth=.7;c.stroke();
        const sealX=sx+34*position;c.beginPath();c.arc(sealX+16,sealY+15,15,0,Math.PI*2);c.fillStyle=enabled?'#8C3426':'#514638';c.fill();c.strokeStyle=enabled?'#D2A375':'#8C7859';c.lineWidth=1;c.stroke();
        for(const [on,dx]of [[false,0],[true,34]] as const)a.text(on?'开':'关',sx+dx+16,sealY+15,16,on===enabled?'#F1DFB9':'#8F806C');
        this.regions.push({id:`setting-${key}`,label:`${name}：${enabled?'开启':'关闭'}`,x:24,y:yy,w:w-48,h:rowHeight,run:()=>void s.setting(key)});
      }
      a.text('军务',28,row+318,13,'#C4A26A','left');
      const utility=(id:string,label:string,yy:number,color:string,run:()=>void)=>{
        const pressed=this.gesture?.region?.id===id&&!this.gesture.drag;
        drawAncientPanelControl(c,24,yy,w-48,54,pressed,id==='reset');
        a.text(label,40,yy+27,16,color,'left');a.text('›',w-43,yy+27,22,'#AA987D');
        this.regions.push({id,label,x:24,y:yy,w:w-48,h:54,run});
      };
      utility('about','行军须知',row+342,'#F1DFB9',()=>{s.page='about';});
      utility('reset','清除本地游戏记录',row+414,'#C98B74',()=>{
        this.modal={title:'清除全部本地记录？',body:'军功、最高、教学、解锁、策略、周进度、当前对局和设置全部清除，无法从好友榜找回。仅影响本游戏本机记录，不删除本人托管成绩。',label:'确认清除本地',run:()=>void s.reset()};
      });
      end=row+486;
    }
    if(p&&art.failed){end=this.paragraph('部分画面未载入，可重新载入。',28,end,w-56,14,COLORS.muted,24)+12;this.button('retry-art','重新载入画面资源',24,end,w-48,48,()=>{void retryArt().then(()=>this.notify(getArtStatus().failed?'部分画面仍未载入，可稍后重试':'画面资源已载入'));});end+=60;}
    this.endScroll(first,top+56*w/375,edge,end);
    c.fillStyle='#15110FEF';c.fillRect(0,h-bottom-68,w,68);this.wide('settings-done','完成',h-bottom-56,close,true);
  }

  private manualTab(id:string,label:string,x:number,y:number,w:number,selected:boolean,run:()=>void):void{
    const c=this.ctx,pressed=this.gesture?.region?.id===id&&!this.gesture.drag;
    drawAncientPanelControl(c,x,y+3,w,38,selected||pressed);
    if(selected){c.save();c.strokeStyle='#b8944a';c.lineWidth=1;c.strokeRect(x+1.5,y+4.5,w-3,35);c.restore();}
    this.text(label,x+w/2,y+22,16,selected?'#F1DFB9':'#AA987D',550,'center',true);
    this.regions.push({id,label,x,y,w,h:44,run});
  }
  private quickGuide(start:number,edge:number):void{
    const w=this.viewport.width,chapter=this.manualChapter,cw=(w-72)/3;
    for(const [i,title]of ['派兵','升级','施策'].entries())this.manualTab(`about-chapter-${i}`,title,30+i*(cw+6),start,cw,chapter===i,()=>{if(i!==this.manualChapter)this.manualChanged=this.now;this.manualChapter=i as ManualChapter;this.manualStarted=null;this.scroll=0;});
    const top=start+52,first=this.startScroll(top,edge),y=top-this.scroll;
    const progress=Math.min(1,Math.max(0,(this.now-(this.manualChanged??this.pageStarted))/(this.manualChanged===null?160:120)));
    this.ctx.globalAlpha*=this.session.profile?.settings.reducedMotion?1:.55+.45*progress;
    const diagramHeight=chapter===1?(this.viewport.height<650?226:258):this.viewport.height<650?124:180;
    drawWarmCard(this.ctx,24,y-4,w-48,diagramHeight+132);
    drawManualDiagram(this.ctx,32,y,w-64,diagramHeight,chapter,this.manualStarted===null?null:this.now-this.manualStarted,!!this.session.profile?.settings.reducedMotion);
    let row=y+diagramHeight+23;
    for(const [i,step]of MANUAL_STEPS[chapter].entries())row=this.paragraph(`${i+1}. ${step}`,34,row,w-68,15,'#E5D3B4',25)+3;
    this.endScroll(first,top,edge,row+6);
  }
  private about():void{
    const {width:w,height:h,top,bottom}=this.viewport,c=this.ctx;
    this.strategyArt.background(w,h,'field-tent');this.strategyHeader('行军须知',()=>{this.session.page='settings';});
    this.nightPanel=true;
    const start=top+Math.round(66*w/375),edge=h-bottom-76,tabWidth=(w-72)/2;
    const y=start+58;
    const change=(rules:boolean)=>{if(rules!==this.aboutRulesOpen)this.manualChanged=this.now;this.aboutRulesOpen=rules;this.aboutSection=null;this.manualStarted=null;this.scroll=0;};
    this.manualTab('about-guide','操作图解',30,start,tabWidth,!this.aboutRulesOpen,()=>change(false));
    this.manualTab('about-rules','详细规则',42+tabWidth,start,tabWidth,this.aboutRulesOpen,()=>change(true));
    const canReplay=!this.aboutRulesOpen&&this.manualChapter!==1;
    c.fillStyle='#15110FEF';c.fillRect(0,h-bottom-68,w,68);
    if(canReplay)this.button('about-replay','操演一次',24,h-bottom-56,102,46,()=>{this.manualStarted=this.now;});
    this.button('about-lessons','前往演武',canReplay?138:24,h-bottom-56,w-(canReplay?162:48),46,()=>{this.session.page='lessons';},'primary');
    if(!this.aboutRulesOpen){this.quickGuide(y,edge);return;}
    const first=this.startScroll(y-8,edge);
    this.ctx.globalAlpha*=this.session.profile?.settings.reducedMotion?1:.55+.45*Math.min(1,Math.max(0,(this.now-(this.manualChanged??this.pageStarted))/120));
    const sections=[
      ['夺城与守城','拖到道路相连的邻城，派出当前一半兵力。v1.8 可在相邻己城停留 0.35 秒选中中转，再划到它的邻城松手：首队到达后，从中转城当前总驻军另派一半，仅续派一次。兼行只用于首段。拖回起点或空地松手取消；已发出后，点起点或中转城可取消续派。起点或中转城易主、首队消灭、手动改派、终局均会作废，已出发部队不撤回。暂停冻结，读档后需继续才执行。轻点查询产速与容量，点军徽升级；最后一城失守即淘汰。旧版进行中对局仍可直达，结束后新局采用道路规则。'],
      ['四类营地',`一级基础产速：步营每秒 0.9 兵，弓／骑营 0.6，守备营 0.3；粮能力再提高 30%。基础移速 24，骑兵 33.6。兵种取决于出发营地，到达友营或占领后整编。新局守备驻军减伤 ${ENGAGEMENT_V1.guardReductionPercent}%，与木垒／坚壁取强者；出城不继承，箭塔是独立城防能力。行军不会自然增兵。`],
      ['弓兵与城防','弓兵出发至少 0.5 秒、进入目的营地 70 范围后，只检查齐射一次，伤害为当时人数的 30%向下取整。友方、空营、人数不足均跳过且不补射。新局按城池能力开火：塔持续射箭、石集中重击、火近距灼伤多队。驻营弓兵不自动齐射。'],
      ['到达与整编','到达按 1∶1 交战，相等只清零，不占领。增援和攻城存活者按目标营地整编；只有从骑营再次派兵才变快。多个攻击阵营同刻到达时，只有大于其他攻击方总和的一方留下差额攻城。'],
      ['驻兵升级','一级达到 30 兵可花 10 升二级，二级达到 70 兵可花 25 升三级。容量 50／90／140，产速倍率 1／1.3／1.6。出兵不降级，易主保留等级。'],
      ['四方与军功','正式局默认快战三分钟，战前可切换标准四分钟；最后四分之一时间进入决战，自然产兵 ×1.5，新出征移速 ×1.25（上限 48）。到时按城数、总兵力排序，两项都同则并列。成功派兵的独立冠军得 30 军功、一次兵法选取和一次周胜。第二／第三名（含并列）需成功派兵、实际战斗满 60 秒并自然结算，得 15／5 军功；第四、并列第一、无派兵、提前放弃均为 0。暂停和后台不计时，不扣已有军功。旧局仍按开局约定计分。'],
      ['策略与周界','新正式局六种主动全部可用，底部六策平铺，分别冷却；拖动策略到合法营地松手施放，兼行轻点后拖兵出征。城池有塔、石、木、火、鼓、粮六种能力，随占领转移。冠军从已解锁兵法中选一张，被动每周累计、每局自动生效。旧对局保留各自规则。北京时间周一清库存、被动层数、旧待选和周胜；军功、最高和永久解锁保留，已知周胜归档为永久纪念。'],
      ['保存与隐私','每 5 游戏秒保存检查点，消费、升级、结果、领奖立即完整保存。后台不补算；恢复需明确继续，现实超过 24 小时不能续战。离线核心使用本机存储；好友榜不等于云存档。'],
      ['关于山河','谋定山河 · 城池争夺。单人对战电脑，进度存于本机。'],
    ];
    const scrollLimit=(section:number|null)=>Math.max(0,y+sections.length*60+(section===null?0:this.lines(sections[section]![1]!,w-60,15).length*24+18)-edge+12);
    this.maxScroll=scrollLimit(this.aboutSection);this.scroll=Math.min(this.scroll,this.maxScroll);
    let row=y-this.scroll;
    for(const [i,[title,body]]of sections.entries()){
      const label=`${title} ${this.aboutSection===i?'−':'+'}`;
      drawAncientPanelControl(c,24,row,w-48,48,this.aboutSection===i);
      this.text(label,34,row+24,17,'#E5D3B4',550,'left',true);
      this.regions.push({id:`about-section-${i}`,label,x:24,y:row,w:w-48,h:48,run:()=>{
        this.aboutSection=this.aboutSection===i?null:i;
        this.scroll=Math.min(i*60,scrollLimit(this.aboutSection));
      }});
      row+=60;
      if(this.aboutSection===i)row=this.paragraph(body!,30,row,w-60,15,'#C7B598',24)+18;
    }
    this.ctx.restore();
    this.regions=this.regions.filter((r,i)=>i<first||r.y>=y-8&&r.y+r.h<=edge);
  }

  private recovery():void{
    const s=this.session,{width:w,height:h,top,bottom}=this.viewport,c=this.ctx,pw=w*.85,x=(w-pw)/2,ph=Math.min(h*.6,h-top-bottom-24,30+Math.max(1,this.lines('军机营战册核验受阻，请重新归档。原册保留。',pw-32,13).length)*18+88+8+44+(s.backup?50:0)),y=top+(h-top-bottom-ph)/2;
    c.fillStyle='#080503B8';c.fillRect(0,0,w,h);drawWarmCard(c,x,y,pw,ph);this.nightPanel=true;
    this.text('军情有变',w/2,y+18,20,'#dfc491',750,'center',true);
    const first=this.startScroll(y+32,y+ph-44);let row=this.paragraph('军机营战册核验受阻，请重新归档。原册保留。',x+16,y+40-this.scroll,pw-32,13,'#d8c69e',18)-6;
    this.button('retry-load','重新归档',x+18,row,pw-36,44,()=>void s.load(),'primary');row+=48;
    if(s.backup){this.button('recover-backup','恢复可用副本',x+18,row,pw-36,44,()=>{this.modal={title:'恢复较早的完整副本？',body:`将恢复到 ${new Date(s.backup!.writtenAt).toLocaleString('zh-CN')}。后续尚未确认的进度可能回退；不会混合两份库存或补发奖励。`,label:'确认恢复',run:()=>void s.recover()};});row+=48;}
    this.button('practice','临时无奖励练兵',x+18,row,pw-36,44,()=>void s.start('L01',true),'quiet');row+=46;
    this.endScroll(first,y+32,y+ph-44,row);
    this.text('重建军册',x+pw-18,y+ph-20,11,'#8B8174',400,'right');
    this.regions.push({id:'recovery-reset',label:'重建军册',x:x+pw-108,y:y+ph-44,w:96,h:44,run:()=>{this.modal={title:'清除全部本地记录？',body:'当前军功、最高、教学、解锁、策略、周进度、快照和设置全部清除，无法云找回。',label:'确认清除本地',run:()=>void s.reset()};}});
  }

  private leaderboard():void{
    const s=this.session,p=s.profile,{width:w,height:h,bottom:safeBottom}=this.viewport,start=this.header('好友周榜');
    const cw=Math.min(340,w-40),x=(w-cw)/2,inner=cw-36;
    const intro='比较本周标准四方对电脑的独立冠军次数。同分并列，不是真人对战。';
    const note='当前平台未启用微信好友能力。你仍可离线对战，军功与策略照常保存在本机。';
    const privacy='榜单不是云存档；不开启不会上传你的成绩，也不会请求好友资料。';
    const wanted=236+this.lines(intro,inner,14).length*24+this.lines(note,inner,14).length*24+this.lines(privacy,inner,13).length*22;
    const ph=Math.min(wanted,h-safeBottom-start-24),y=start+Math.max(12,(h-safeBottom-start-ph)/2);
    drawWarmCard(this.ctx,x,y,cw,ph);
    const first=this.startScroll(y+12,y+ph-12);let row=y+30-this.scroll;
    this.text('本机本周',w/2,row,16,COLORS.muted,500,'center');
    this.text(`${p?.qualifiedArenaWins??0} 胜`,w/2,row+42,30,COLORS.ink,650,'center');
    row=this.paragraph(intro,x+18,row+84,inner,14,COLORS.muted,24)+16;
    this.ctx.fillStyle='rgba(176, 144, 88, 0.3)';this.ctx.fillRect(x+18,row,inner,1);row+=32;
    this.text('微信好友榜未启用',w/2,row,19,'#dfc491',600,'center');
    row=this.paragraph(note,x+18,row+34,inner,14,COLORS.ink,24)+16;
    row=this.paragraph(privacy,x+18,row,inner,13,COLORS.muted,22);
    this.endScroll(first,y+12,y+ph-12,row+12);
  }
  private drawModal():void{
    const m=this.modal!,{width:w,height:h}=this.viewport;this.ctx.save();this.regions=[];this.ctx.fillStyle='#19130FA0';this.ctx.fillRect(0,0,w,h);
    this.ctx.globalAlpha*=this.session.profile?.settings.reducedMotion?1:.82+.18*Math.min(1,Math.max(0,(this.now-this.modalStarted)/180));
    const previousNight=this.nightPanel;this.nightPanel=false;
    const available=h-this.viewport.top-this.viewport.bottom;
    let bodySize=15,lineHeight=23,lines=this.lines(m.body,w-88,bodySize,true);
    if(166+(m.emphasis?46:0)+lines.length*lineHeight>available-24){bodySize=14;lineHeight=21;lines=this.lines(m.body,w-88,bodySize,true);}
    const emphasisHeight=m.emphasis?46:0,panelH=Math.min(available-24,Math.max(230,166+emphasisHeight+lines.length*lineHeight));
    const y=this.viewport.top+Math.max(12,(available-panelH)/2),buttonY=y+panelH-74;
    if(panelH-12<=(w-48)*1.3)drawAncientPanel(this.ctx,24,y+4,w-48,panelH-12);
    else drawWarmCard(this.ctx,24,y+4,w-48,panelH-12);
    const c=this.ctx;c.save();c.font=`400 21px ${displayFont()}`;c.fillStyle='#F0DDB8';c.textAlign='center';c.textBaseline='middle';c.shadowBlur=0;c.shadowOffsetX=0;c.shadowOffsetY=0;c.fillText(m.title,w/2,y+43);c.restore();
    const divider=c.createLinearGradient(44,0,w-44,0);divider.addColorStop(0,'#B49A6E00');divider.addColorStop(.5,'#B49A6E30');divider.addColorStop(1,'#B49A6E00');
    c.fillStyle=divider;c.fillRect(44,y+64,w-88,1);
    if(m.emphasis)this.text(m.emphasis,w/2,y+92,Math.min(25,(w-88)/Math.max(1,m.emphasis.length)), '#F1CD7D',600,'center',true);
    const bodyTop=y+74+emphasisHeight,bodyBottom=buttonY-14;
    this.modalMaxScroll=Math.max(0,lines.length*lineHeight-(bodyBottom-bodyTop));this.modalScroll=Math.min(this.modalScroll,this.modalMaxScroll);
    c.save();c.beginPath();c.rect(40,bodyTop,w-80,bodyBottom-bodyTop);c.clip();
    for(const [i,line]of lines.entries())this.text(line,44,bodyTop+lineHeight/2+i*lineHeight-this.modalScroll,bodySize,'#E4D1AF',400,'left',true);c.restore();
    if(this.modalMaxScroll>0){this.text('上下滑动查看',w/2,buttonY-5,10,'#BFA77C',400,'center');}
    this.button('modal-cancel',m.cancelLabel??'取消',40,buttonY,(w-92)/2,48,()=>{this.modal=null;},'secondary');
    this.button('modal-confirm',m.label,52+(w-92)/2,buttonY,(w-92)/2,48,()=>{this.modal=null;m.run();},'danger');
    this.nightPanel=previousNight;
    this.ctx.restore();
  }
  down(id:number,x:number,y:number):void{
    if(this.renderedArtRevision!==(getArtRevision()+getFontRevision())){this.gesture=null;return;}
    const context=this.inputContext();if(this.renderedContext!==null&&this.renderedContext!==context){this.clearInput();return;}
    if(this.gesture)return;
    this.inputVersion++;
    const region=[...this.regions].reverse().find(r=>!(this.card&&(r.id.startsWith('upgrade-camp-')||r.id.startsWith('ability-')||r.id.startsWith('relay-mark-')))&&x>=r.x&&x<=r.x+r.w&&y>=r.y&&y<=r.y+r.h)??null;
    const shortcut=region?.id.startsWith('upgrade-camp-')?this.session.match?.battle.camps.find(c=>c.id===region.id.slice(13)):region?.id.startsWith('ability-')?this.session.match?.battle.camps.find(c=>c.id===region.id.slice(8)):region?.id.startsWith('relay-mark-')?this.session.match?.battle.camps.find(c=>c.id===region.id.slice(11)):null;
    const camp=!this.modal&&!this.campDetailsOpen&&this.armyPage===null&&this.session.page==='battle'?(shortcut??(!region?this.campAt(x,y):null)):null;
    if(this.card||camp?.id!==this.lastCityTap?.campId||region&&!region.id.startsWith('ability-'))this.lastCityTap=null;
    this.gesture={id,x,y,lastY:y,point:{x,y},region,source:camp?.owner==='P'?camp.id:null,drag:false,page:this.session.page,context,started:this.now,carouselStart:this.carouselArea&&!this.modal&&!this.librarySelection&&x>=this.carouselArea.x&&x<=this.carouselArea.x+this.carouselArea.w&&y>=this.carouselArea.y&&y<=this.carouselArea.y+this.carouselArea.h?Math.max(0,this.strategyDeck.ids.indexOf(this.strategyDeck.focus!)):null,axis:'pending'};
    if(this.session.page==='battle'&&region?.id.startsWith('card-')){
      const order=region.id.slice(5) as ActiveCardId,b=this.session.match!.battle;
      this.gesture.order=ALL_ACTIVE_IDS.includes(order)&&orderReady(b,factionOf(b,'P')!,order)?order:null;
    }
  }
  private updateRelayGesture(g:Gesture):void{
    const b=this.session.match?.battle;
    if(!b||b.ruleRevision!=='1.8'||g.page!=='battle'||!g.drag||!g.source||g.region||this.card&&this.card!=='march')return;
    if(g.relayVia){
      if(b.camps.find(c=>c.id===g.relayVia)?.owner!=='P'){this.cancel();return;}
      if(this.campAt(g.point.x,g.point.y)?.id===g.source){delete g.relayVia;delete g.relayCandidate;delete g.relaySince;}
      return;
    }
    // Require a brief dwell on the actual city; a fast pass-through does not arm a waypoint.
    const hit=this.campAt(g.point.x,g.point.y),candidate=hit?.owner==='P'&&hit.id!==g.source&&neighbors(b,g.source).includes(hit.id)?hit.id:undefined;
    if(!candidate){delete g.relayCandidate;delete g.relaySince;return;}
    if(g.relayCandidate!==candidate){g.relayCandidate=candidate;g.relaySince=this.now;return;}
    if(this.now-(g.relaySince??this.now)>=RELAY_DWELL_MS)g.relayVia=candidate;
  }
  move(id:number,x:number,y:number):void{
    const g=this.gesture;if(!g||g.id!==id)return;
    this.updateRelayGesture(g);
    g.point={x,y};if(distance({x:g.x,y:g.y},g.point)>(g.page==='battle'&&g.region?.id.startsWith('upgrade-camp-')?16:8)){g.drag=true;this.lastCityTap=null;}
    if(g.carouselStart!==null&&this.carouselArea&&!this.librarySelection&&!this.modal){
      const dx=x-g.x,dy=y-g.y;
      if(g.axis==='pending'&&g.drag)g.axis=Math.abs(dx)>Math.abs(dy)*1.2?'horizontal':'vertical';
      if(g.axis==='horizontal'){this.strategyDeck.drag(g.carouselStart,dx,this.carouselArea.scale);g.lastY=y;return;}
    }
    if(g.drag&&g.page==='battle'&&g.region?.id.startsWith('card-')){
      const order=g.order,b=this.session.match!.battle;
      this.selected=null;this.card=order&&orderReady(b,factionOf(b,'P')!,order)?order:null;
      return;
    }
    if(g.drag&&g.source&&(g.region?.id===`upgrade-camp-${g.source}`||g.region?.id===`ability-${g.source}`||g.region?.id===`relay-mark-${g.source}`))g.region=null;
    if(g.drag&&g.source&&!g.region){this.selected=null;this.updateRelayGesture(g);}
    if(g.drag&&this.modal){this.modalScroll=Math.max(0,Math.min(this.modalMaxScroll,this.modalScroll+g.lastY-y));g.lastY=y;return;}
    if(g.drag&&this.librarySelection&&!this.modal)this.detailScroll=Math.max(0,Math.min(this.detailMaxScroll,this.detailScroll+g.lastY-y));
    else if(g.drag&&this.session.page!=='battle'&&!this.modal){this.scroll=Math.max(0,Math.min(this.maxScroll,this.scroll+g.lastY-y));}g.lastY=y;
  }
  up(id:number,x:number,y:number):void{
    if(this.renderedArtRevision!==(getArtRevision()+getFontRevision())){this.gesture=null;return;}
    const g=this.gesture;if(!g||g.id!==id)return;
    if(g.context!==this.inputContext()){this.clearInput();return;}
    if(g.page!==this.session.page){this.gesture=null;return;}
    // Some native gestures omit move events; the release still carries the final position.
    this.move(id,x,y);this.gesture=null;
    if(g.page==='battle'&&g.drag&&g.region?.id.startsWith('card-')){
      const card=this.card;this.card=null;this.selected=null;
      // An order drag never becomes a troop dispatch and never falls through to UI buttons.
      if(card==='march'){this.notify('兼行需轻点策略，再从己营拖兵出征');return;}
      const blocked=this.regions.some(r=>!r.id.startsWith('upgrade-camp-')&&!r.id.startsWith('ability-')&&!r.id.startsWith('relay-mark-')&&x>=r.x&&x<=r.x+r.w&&y>=r.y&&y<=r.y+r.h);
      const target=blocked?null:this.campAt(x,y);
      if(card&&target)this.commitCard(card,target);
      return;
    }
    if(g.carouselStart!==null&&g.axis==='horizontal'&&this.carouselArea){
      const a=this.carouselArea,selected=this.strategyDeck.release(g.carouselStart,x-g.x,a.scale,this.now,!!this.session.profile?.settings.reducedMotion);
      if(selected&&Math.abs(x-g.x)>=45*a.scale)this.selectStrategy(selected,a.reward);return;
    }
    if(g.region){const r=g.region;if(!g.drag&&x>=r.x&&x<=r.x+r.w&&y>=r.y&&y<=r.y+r.h){
      const camp=r.id.startsWith('ability-')?this.session.match?.battle.camps.find(c=>c.id===r.id.slice(8)):null;
      if(camp&&!this.card)this.tapCity(camp,g);else{this.lastCityTap=null;r.run();}
    }return;}
    if(this.modal||this.campDetailsOpen||this.armyPage!==null||this.session.page!=='battle')return;
    if(g.source&&this.session.match?.battle.camps.find(c=>c.id===g.source)?.owner!=='P'){this.cancel();return;}
    if(this.regions.some(r=>!(this.card&&(r.id.startsWith('upgrade-camp-')||r.id.startsWith('ability-')||r.id.startsWith('relay-mark-')))&&!(g.drag&&g.source&&(r.id.startsWith('upgrade-camp-')||r.id.startsWith('ability-')||r.id.startsWith('relay-mark-')))&&x>=r.x&&x<=r.x+r.w&&y>=r.y&&y<=r.y+r.h)){this.cancel();return;}
    if(g.drag&&this.card&&this.card!=='march'){this.cancel();return;}
    if(g.drag&&!g.source){this.card=null;return;}
    const target=g.drag&&g.source?this.dragTarget(x,y,g.relayVia??g.source):this.campAt(x,y);
    if(g.drag&&g.source){if(target&&target.id!==g.source){
      const march=this.card==='march';this.card=null;this.selected=null;
      void this.session.action({kind:'dispatch',sourceId:g.source,targetId:g.relayVia??target.id,march,...(g.relayVia&&target.id!==g.relayVia?{relayTargetId:target.id}:{})});
    }else this.card=null;return;}
    if(this.card){
      const card=this.card;this.card=null;this.selected=null;
      if(card!=='march'&&target)this.commitCard(card,target);
      return;
    }
    if(!target){this.selected=null;this.card=null;return;}
    this.queryOffset=0;this.tapCity(target,g);
  }
  private commitCard(card:Exclude<ActiveCardId,'march'>,target:Camp):void{
    this.card=null;this.selected=null;
    const preview=cardTargetPreview(this.session.match!.battle,card,target);
    if(!preview.valid){this.notify(preview.message);return;}
    void this.session.action({kind:'card',cardId:card,targetId:target.id});
  }

  wheel(delta:number):void{if(this.modal)this.modalScroll=Math.max(0,Math.min(this.modalMaxScroll,this.modalScroll+delta));else if(this.librarySelection)this.detailScroll=Math.max(0,Math.min(this.detailMaxScroll,this.detailScroll+delta));else if(this.session.page!=='battle')this.scroll=Math.max(0,Math.min(this.maxScroll,this.scroll+delta));}
}
