import { GAME_TITLE } from '../game-title.ts';
import { roadId, recallReason } from '../core/maneuvers.ts';
import { CrossScreenFeedback } from './cross-screen-feedback.ts';
import { BARRAGE_FLIGHT_MS, CITY_FLIGHT_MS, CITY_HIT_MS, HIT_MS, VFX_LIMITS } from './vfx-budget.ts';
import { StrategyFeedback } from './strategy-feedback.ts';
import {BANNER_CLAIMS, CURRENT_RULES, MARCH, MILESTONE, AMBUSH, ENGAGEMENT_V1, FEINT, RECALL, RAMPART, ambushDuration, feintDuration, mobilizeRule, SUPPLY_CAP} from '../core/config.ts';
import {weeklyHonorsBody} from './weekly-honors-view.ts';
import { BattleParticles, DecisiveAtmosphere, drawRiverFlow } from './battle-atmosphere.ts';
import { isDecisive } from '../core/pace.ts';
import {parseCampaign} from '../core/campaign.ts';
import {resultHighlight,drawVictoryHighlight} from './result-highlight.ts';
import {highlightTags,victoryReason} from '../core/battle-review.ts';
import {BANNERS,bannerOpen,TITLES,SKINS,defaultCosmetics,knownWins,bonusAvailable} from '../core/cosmetics.ts';
import {drawCommanderSeal,drawCosmeticTrail} from './cosmetics.ts';
import type {AdPlacement} from '../platform/ads.ts';
import type {SharingPort,SharePayload,ShareOutcome} from '../platform/sharing.ts';
import { firstLessonCue, UPGRADE_TIP } from './lesson-guidance.ts';
import { cityBadgeLayout, drawCityPlaque, drawUpgradeArrow, upgradeArrowRect, upgradeTapRect, visibleWeaponRange, isStrategicCity, drawCitySelection } from './city-identity.ts';
import { CITY_FEET_Y, cityBaseLift, drawFieldCity } from './field-city.ts';
import { combatCaption, drawArmyScale, drawBanner, hitScale } from './combat-feedback.ts';
import { CityAbilityFeedback, drawCityAbilityBadge, drawCityAbilityPulse, drawCityWeaponHit } from './city-abilities.ts';
import { CITY_ABILITIES, weaponOf, weaponRange } from '../core/city-abilities.ts';
import { drawTacticImpact, drawTacticWindow, tacticImpactDuration } from './tactic-impact.ts';
import { ALL_ACTIVE_IDS, SELECTABLE_ACTIVE_IDS, equippedOrders, TACTICS, tacticCooldown, cooldownLeft, orderReady } from '../core/tactics.ts';
import {strategyPageArt,STRATEGY_DETAILS,strategyDetail,passivePercent,passiveRewardPreview} from './strategy-pages.ts';
import {StrategyCarousel} from './strategy-carousel.ts';
import { bronzeMeritCoin } from './result-ornaments.ts';
import { SITE_BOUNDS, SITE_GAP, TOPOLOGY_NAMES } from '../core/topology.ts';
import { CAMP_RADIUS as BADGE_RADIUS } from './plaque-material.ts';
import { CAMP_LABELS } from './scheme-a-buildings.ts';
import { CAMP_ART_BOX, CITY_FITTINGS } from './camp-architecture.ts';
import { drawDeskScene, drawHomeLight, drawReportScene, resultMood, meritRuler, yardAtmosphere } from './page-scenes.ts';
import { displayFont, getFontRevision } from './typography.ts';
import { drawManualDiagram, MANUAL_STEPS, type ManualChapter } from './field-manual.ts';
import { GameSession } from '../app/session.ts';
import type { Page, SessionPresentation } from '../app/session.ts';
import { battleStats, factionOf } from '../core/battle.ts';
import { CAMP_CONFIG, campCapacity, productionRate, GRAIN_PERCENT, mobilizeCapacity, upgradeRule } from '../core/config.ts';
import { asNumber } from '../core/fraction.ts';
import { armyPosition, distance } from '../core/geometry.ts';
import { battleMap, MAPS, neighbors } from '../core/maps.ts';
import { ACTIVE_IDS, CARD_IDS, CARDS, lessonOpen, nextWeekAt, PASSIVE_IDS, rankName, TIERED_MERIT } from '../core/progress.ts';
import type { ActiveCardId, PassiveCardId, Battle, BattleEvent, Camp, CardId, Point } from '../core/types.ts';
import { arrivalAccent, arrow, building, cardAccent, cardSymbol, COLORS, departureAccent, factionColor, factionName, flag, marchingSoldier, passiveRewardSymbol, rankBadge, rounded, soldierHit } from './art.ts';
import { battleAccentCost, cardTargetPreview, dispatchPreview, incomingSummary, resultExplanation, resultTitle, standingSummary, isMarching, LastCampAlerts, StableArmyLabels, placeArmyLabels, placeUpgradeCost, selectBattleAccents } from './battle-presentation.ts';
import type { FieldObstacle, Rect } from './battle-presentation.ts';
import { RetreatPresentation } from './retreat.ts';
import { drawTerrain } from './terrain.ts';
import { drawCampGlow, drawHitLight, drawStrategyTarget, drawAmbushMarker, drawCaptureWave, captureScale, drawTacticalRoute, impactFrame, TroopGains, marchFormation, drawIncomingFront, drawCaptureGlow, drawThreatRing } from './battle-polish.ts';
import { drawFieldHeader, drawFieldOrderRack, fieldOrderLift } from './battlefield-ui.ts';
import { battlefieldLandforms, drawBattlefieldLandforms, drawBattlefieldBridges } from './battlefield-landforms.ts';
import { drawRoads, drawMarchGuide, marchTrail, shotAccent, tacticalAccent, tacticalDuration, upgradeAccent } from './tactical-art.ts';
import { drawHomeScene } from './home-scene.ts';
import { drawHomeAtmosphere } from './home-atmosphere.ts';
import { drawArt, getArtStatus, getArtRevision, retryArt } from './assets.ts';
import { drawAncientPanel, drawAncientPanelControl, drawControlFace, drawPanelTitle } from './ancient-panel.ts';
import { UI, type ButtonStyle } from './ui-theme.ts';
import { drawWarmCard } from './warm-card.ts';
import { drawSettingsSwitch, SWITCH_TRAVEL, SWITCH_WIDTH } from './settings-controls.ts';
import { drawMobileIcon } from './mobile-icons.ts';
import { drawGameControl } from './game-controls.ts';
import { infantryDistanceFrame } from './sample-sprite-regions.ts';
import { drawArmyPennant } from './army-pennant.ts';
import { cooldownCenter, drawCardFocus, drawCardGround, drawOrderCard, drawOrderCooldown, drawOrderMount } from './order-card.ts';
import { drawStrategyIllustration } from './strategy-illustration.ts';
import { drawSampleGround } from './sample-ground.ts';
import { drawCampActivity } from './camp-life.ts';
import { BATTLE_SPRITE_CROPS } from './battle-sprite-regions.ts';
import type { MobileIcon } from './mobile-icons.ts';
import { placeCampPopover } from './mobile-layout.ts';
import { drawRankStandard } from './scheme-a.ts';
import { drawCourtyardHeading, drawInkWash } from './courtyard-ui.ts';

export interface Region extends Rect {id:string;label:string;run:()=>void;hint?:Rect;toggle?:{x:number;name:string;enabled:boolean}}
function regionContains(r:Region,x:number,y:number):boolean{
  if(x>=r.x&&x<=r.x+r.w&&y>=r.y&&y<=r.y+r.h)return true;
  const a=r.hint;
  return !!a&&x>=a.x-3&&x<=a.x+a.w+3&&y>=a.y-3&&y<=a.y+a.h+3;
}
export interface Viewport {width:number;height:number;top:number;bottom:number}
type StrategyLayout={k:number;origin:number;clipTop:number;clipBottom:number;first:number};
type Gesture={id:number;x:number;y:number;lastY:number;point:Point;region:Region|null;source:string|null;drag:boolean;page:Page;context:string;started:number;carouselStart:number|null;axis:'pending'|'horizontal'|'vertical';relayVia?:string;relayCandidate?:string;relaySince?:number;order?:ActiveCardId|null};
type Modal={danger?:boolean;title:string;body:string;label:string;cancelLabel?:string;emphasis?:string;run:()=>void};
const recoveryMessage='存档校验异常，请尝试重新读取，原有记录已为您保留。';
const rewardTitle=(count:number)=>count===3?'兵法三选一':count===2?'兵法二选一':'领取兵法';
const count=(n:number):string=>n>999?'999+':String(n);
const RELAY_DWELL_MS=220;
const steepRoad=(a:Point,b:Point)=>Math.abs(a.x-b.x)<Math.abs(a.y-b.y)*.65;
const LESSON_IDS=['L01','L02','L03'] as const;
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
  private async importCampaign(deferred?:string):Promise<void>{
    if(this.sharingBusy)return;
    if(deferred){
      if(deferred===this.session.deferredChallenge&&this.session.importCampaign(deferred))this.scroll=0;
      return;
    }
    if(!this.sharing){this.notify('当前预览未连接输入接口');return;}
    this.sharingBusy=true;this.cancel();
    try{const text=await this.sharing.requestCode();if(text!==null&&this.session.importCampaign(text))this.scroll=0;}
    catch{this.notify('未能打开输入，请重试或更新客户端');}finally{this.sharingBusy=false;}
  }
  private shareResult(challenge=false):void{
    const record=this.session.profile?.latestResult,r=record?.result;if(!r)return;
    const tags=highlightTags(r,record.review),p=r.stats.find(s=>s.faction==='P');if(!p){this.notify('旧战报数据不完整，无法生成分享');return;}
    const title=challenge?`${GAME_TITLE} · 同图挑战：${p.camps} 城 ${p.troops} 兵，用时 ${time(r.atMs)}`:`${GAME_TITLE} · ${tags.map(t=>t.title).join('／')} · ${r.playerRank===1&&r.independentWinner!=='P'?'并列第一':`第 ${r.playerRank} 名`}`;
    void this.share({title,code:record.campaignCode});
  }
  pixelRatio=1;
  private currentViewport:Viewport={width:375,height:812,top:16,bottom:16};
  get viewport():Viewport{return this.currentViewport;}
  set viewport(value:Viewport){const wasUsable=this.viewportUsable;this.currentViewport=value;this.clearInput();this.regions=[];if(!this.viewportUsable&&(wasUsable||this.session.page==='battle'))void this.session.suspend();}
  private get boardHeaderHeight():number{const {height,top,bottom}=this.viewport;return 52+Math.max(0,Math.min(16,height-top-bottom-394));}
  private get boardScale():number{const {width,height,top,bottom}=this.viewport;return Math.min((width-16)/360,(height-top-bottom-this.boardHeaderHeight-72)/540);}
  get viewportUsable():boolean{return this.viewport.width>=280&&this.boardScale>=.5;}
  selected:string|null=null;
  private cityHintUntil=0;
  private lastCityTap:{campId:string;tier:number;at:number;point:Point;context:string}|null=null;
  private activeCard:ActiveCardId|null=null;
  private cardSelectedAt=0;
  get card():ActiveCardId|null{return this.activeCard;}
  set card(id:ActiveCardId|null){
    if(id!==this.activeCard)this.cardSelectedAt=this.now;
    this.activeCard=id;
  }
  selectedChoice:CardId|null=null;
  private strategyArt:ReturnType<typeof strategyPageArt>;
  private strategyDeck=new StrategyCarousel();
  private detailRevision=0;
  private rewardIdentity='';
  private carouselArea:{x:number;y:number;w:number;h:number;bottom:number;scale:number}|null=null;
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
  private readonly cityFeedback=new CityAbilityFeedback();
  private readonly particles=new BattleParticles();
  private readonly strategyFeedback=new StrategyFeedback();
  private readonly crossScreen=new CrossScreenFeedback();
  private readonly decisiveAtmosphere=new DecisiveAtmosphere();
  private effects:{event:BattleEvent;created:number;owner:string|null|undefined;caption?:string|null}[]=[];
  private board={x:0,y:0,k:1};
  private now=0;
  private matchId:string|null=null;
  private restorationVersion=-1;
  private seenEffects=new Set<string>();
  private retreats=new RetreatPresentation();
  private armyLabels=new StableArmyLabels();
  private campDetailsOpen=false;
  private upgradePending=false;
  private rankRulesOpen=false;
  private resultDetailsOpen=false;
  private pauseDetailsOpen=false;
  private cardRulesOpen=false;
  private prepareOptionsOpen=false;
  private strategySwap:ActiveCardId|null=null;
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
      const quiet=!!this.session.profile?.settings.reducedMotion;
      let delay=quiet?0:event.reason==='barrage'&&event.type!=='card'?BARRAGE_FLIGHT_MS:0;
      if(!quiet&&event.reason==='tower-shot'&&battle?.ruleRevision==='1.8'){
        // Damage is already settled. Time the single combined receipt to the last impact.
        for(const shot of events)if(shot.type==='tower-shot'&&shot.atMs===event.atMs&&shot.targetId===event.targetId&&
          (shot.ability==='stone'||shot.ability==='tower'))delay=Math.max(delay,CITY_FLIGHT_MS[shot.ability]);
      }
      if(battle){
        this.strategyFeedback.consume(battle,event,quiet);
        this.troopGains.consume(event,owner??null,event.atMs,this.strategyFeedback.boosted(battle,event),delay);
        this.crossScreen.consume(battle,event,quiet);
      }
      if(event.type!=='production'){
        if(this.effects.length>=100)this.effects.shift();
        this.effects.push({event,created:event.atMs+delay,owner,caption:battle?combatCaption(event,battle,events):null});
      }
    }
    if(this.seenEffects.size>400)this.seenEffects=new Set([...this.seenEffects].slice(-200));
    const battle=this.session.match?.battle;
    if(battle)this.strategyFeedback.observe(battle);
    if(battle)this.particles.consume(battle,events,!!this.session.profile?.settings.reducedMotion);
    if(battle)this.cityFeedback.consume(battle,events,!!this.session.profile?.settings.reducedMotion);
    if(battle)this.retreats.consume(battle,events,!this.session.profile?.settings.reducedMotion);else this.retreats.reset();
  }
  private syncMatch():void {
    const restored=this.restorationVersion!==this.session.restorationVersion;
    if(restored||this.matchId!==this.session.match?.battle.id){
      this.cityFeedback.reset();
      this.matchId=this.session.match?.battle.id??null;this.restorationVersion=this.session.restorationVersion;
      this.crossScreen.reset();this.strategyFeedback.reset();this.particles.reset();this.decisiveAtmosphere.reset();this.effects=[];this.cityHintUntil=0;this.lastCityTap=null;this.seenEffects.clear();this.troopGains.reset();this.retreats.reset();this.armyLabels.reset();
      if(restored){this.threats=new LastCampAlerts();this.resultFeedback=null;this.passiveReward=null;this.passiveStart=null;}
    }
  }
  private inputContext():string {const s=this.session,p=s.profile,backup=s.backup;return JSON.stringify([s.page,this.librarySelection,this.detailRevision,s.page==='prepare'?[this.strategySwap,p?.strategyLoadout]:null,this.session.restorationVersion,p?.choice?.state,p?.choice?.candidateIds,p?.generation,s.match?.battle.id,p?.latestResult?.matchId,p?.choice?.choiceId,p?.weekId,backup?.data.generation,backup?.revision,backup?.writtenAt,backup?.checksum,this.viewport.width,this.viewport.height,this.viewport.top,this.viewport.bottom]);}
  private clearInput(clearChoice=true):void {this.inputVersion++;this.gesture=null;this.lastCityTap=null;this.strategyDeck.cancel(this.now,!!this.session.profile?.settings.reducedMotion);this.card=null;this.selected=null;this.cityHintUntil=0;if(clearChoice)this.selectedChoice=null;this.modal=null;this.campDetailsOpen=false;}
  cancel(id?:number):void{if(id!==undefined&&this.gesture?.id!==id)return;this.inputVersion++;this.gesture=null;this.lastCityTap=null;this.strategyDeck.cancel(this.now,!!this.session.profile?.settings.reducedMotion);this.card=null;this.resultFeedback=null;this.passiveReward=null;this.passiveStart=null;}
  escape():void{
    const hasInput=!!(this.gesture||this.card||this.selected||this.modal);
    if(this.renderedContext!==this.inputContext()){this.clearInput();if(!hasInput&&this.session.page==='battle')void this.session.pause();return;}
    this.cancel();
    if(this.modal){this.modal=null;return;}
    if(this.librarySelection){this.closeCardDetails();return;}
    if(this.strategySwap){this.strategySwap=null;return;}
    if(this.campDetailsOpen){this.campDetailsOpen=false;return;}
    if(hasInput){this.selected=null;return;}
    if(this.session.page==='battle'){void this.session.pause();return;}
    this.regions.find(r=>r.id==='back')?.run();
  }
  private nightPanel=false;
  private panelText(color:string):string{
    if(!this.nightPanel)return color;
    if(color===COLORS.ink)return UI.text.body;
    if(color===COLORS.muted)return UI.text.muted;
    if(color===COLORS.player)return UI.text.gold;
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
  private pressTravel(pressed:boolean):number{
    if(!pressed||!this.gesture||this.session.profile?.settings.reducedMotion)return 0;
    return 2*Math.min(1,Math.max(0,(this.now-this.gesture.started)/80));
  }
  private button(id:string,label:string,x:number,y:number,w:number,h:number,run:()=>void,style:ButtonStyle='secondary'):void{
    const c=this.ctx,pressed=this.gesture?.region?.id===id&&!this.gesture.drag;
    const center=drawControlFace(c,x,y,w,h,style,pressed,this.pressTravel(pressed));
    const symbol=id==='pause'?'Ⅱ':id==='back'?'‹':id==='close-camp'?'×':null;
    let size=id==='primary'?24:id.startsWith('modal-')?18:symbol?25:style==='primary'&&w>=140?20:w<90?14:16;
    const weight=style==='primary'?700:600;
    c.save();c.font=`${weight} ${size}px ${displayFont()}`;
    if(!symbol)size=Math.min(size,size*(w-20)/Math.max(1,c.measureText(label).width));
    c.font=`${weight} ${size}px ${symbol?'sans-serif':displayFont()}`;c.textAlign='center';c.textBaseline='middle';
    c.fillStyle=UI[style].text;c.fillText(symbol??label,x+w/2,center);
    c.restore();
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
    const style=id==='forfeit'||id==='abandon-choice'?'danger':'secondary';
    const center=drawControlFace(this.ctx,x,y+3,w,h-6,style,pressed);
    this.text(label,x+w/2,center,14,UI[style].text,550,'center',true);
    this.regions.push({id,label,x,y,w,h,run});
  }
  /** Use the same eased top edge for the face, label and pointer region. */
  private orderY(id:ActiveCardId,y:number):number{
    if(this.card!==id)return y;
    const t=this.session.profile?.settings.reducedMotion?1:Math.max(0,Math.min(1,(this.now-this.cardSelectedAt)/160));
    return y-8*(1-(1-t)**3);
  }
  private dimOtherOrder(id:ActiveCardId,x:number,y:number,w:number,h:number):void{
    if(!this.card||this.card===id)return;
    this.ctx.save();this.box(x+1,y+1,w-2,h-2,'#100D0C38',4);this.ctx.restore();
  }
  private orderButton(id:ActiveCardId,label:string,x:number,y:number,w:number,run:()=>void):void{
    y=this.orderY(id,y);
    const c=this.ctx,selected=this.card===id,split=label.lastIndexOf(' '),inventory=label.slice(split+1);
    const reduced=!!this.session.profile?.settings.reducedMotion,pressed=this.gesture?.region?.id===`card-${id}`&&!this.gesture.drag,yy=y+(pressed&&!reduced?2:0);
    const height=54+fieldOrderLift(this.viewport.height,this.viewport.top,this.viewport.bottom);
    const available=inventory!=='锁'&&inventory!=='0';
    drawOrderCard(c,x,y,w,height,id,selected,pressed,available,reduced);
    this.text(label.slice(0,split),x+w/2,yy+14,height>70?18:15,available?'#FFF1CB':'#D1D1D1',600,'center',true);
    const badge=inventory==='锁'?'锁':`×${inventory}`;
    this.text(badge,x+w-10,yy+height-13,12,available?'#F8E6C0':'#D1D1D1',650,'right');
    this.dimOtherOrder(id,x,y,w,height);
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
    const tagY=drawControlFace(this.ctx,x,y+7,width,30,'quiet',pressed)-15;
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
  private open(page:Page):void{this.session.returnPage=this.session.page==='battle'?'pause':this.session.page;if(this.session.page==='battle')void this.session.pause(page);else this.session.page=page;this.cancel();}
  private point(c:Point):Point{return {x:this.board.x+c.x*this.board.k,y:this.board.y+c.y*this.board.k};}
  // Keep the 19px ambush pulse and a small gutter free on both sides of a midpoint.
  // Measure from the feet, including the lift behind a fence and the left-hand tower.
  private fieldScale(camp:Camp,k:number):number{
    const box=CAMP_ART_BOX[camp.tier],prop=camp.ability&&CITY_FITTINGS[camp.tier][camp.ability];
    const reach=Math.max(box.width/2,prop?Math.abs(prop.x)+prop.size/2:0);
    const rise=SITE_GAP.y/2-21-(3-camp.tier)*6;
    return Math.min(1.2*k,(SITE_GAP.x/2-21)*k/reach,(rise*k+CITY_FEET_Y)/(box.height+cityBaseLift(camp)));
  }
  private campVisual(camp:Camp){
    const p=this.point(camp),spaced=this.session.match?.battle.topology?.version===4;
    const size=spaced?28*this.fieldScale(camp,this.board.k):Math.max(20,30*this.board.k)*1.12,scale=size/28;
    const crop=BATTLE_SPRITE_CROPS[`camp-${camp.type}-${camp.tier}`],box=CAMP_ART_BOX[camp.tier];
    const width=Math.min(box.width,box.height*crop[2]/crop[3])*scale;
    const feet=p.y+(camp.ability?CITY_FEET_Y:16),wall=feet-cityBaseLift(camp)*scale,top=wall-box.height*scale;
    const fit=Math.min(1,1.2*this.board.k/scale,(feet-this.viewport.top-82)/(feet-top));
    const roof=feet-(feet-wall+width*crop[3]/crop[2])*fit;
    return {size,scale,fit,feet,y:feet-22*scale,top,roof,width};
  }
  private campUpgradeReady(camp:Camp):boolean{return camp.owner==='P'&&camp.tier<3&&camp.garrison>=upgradeRule(this.session.match!.battle,camp,factionOf(this.session.match!.battle,camp.owner)).threshold&&!this.session.match?.battle.awaitingFirstDispatch;}
  private get openingCueTop():number{
    const {height,top,bottom}=this.viewport;
    return height-bottom-72-fieldOrderLift(height,top,bottom)-28;
  }
  private campBadge(camp:Camp){
    // Keep taps stable when the opening cue fades.
    const p=this.point(camp),k=this.board.k;
    const badge=cityBadgeLayout(this.ctx,camp,p,k,this.viewport.width,this.openingCueTop);
    if(this.session.match?.battle.topology?.version===4){
      const ratio=Math.min(1,Math.max(.58,k)/badge.scale);
      badge.scale*=ratio;badge.width*=ratio;
      badge.left=p.x+(badge.left-p.x)*ratio;badge.right=p.x+(badge.right-p.x)*ratio;
      badge.y=Math.min(badge.y,p.y+27*badge.scale,p.y+(SITE_GAP.y/2-20)*k-BADGE_RADIUS*badge.scale);
    }
    return badge;
  }
  private get cardHintY():number{
    const top=this.viewport.top;
    // Compact boards temporarily use the standings row, leaving northern roads playable.
    return top+(this.session.match?.battle.topology?.version===4&&this.board.y+30*this.board.k<top+122?44:82);
  }
  private route(from:Point,to:Point,color:string,animated:boolean,valid=true):void{
    drawTacticalRoute(this.ctx,from,to,color,this.session.match!.battle.gameMs,!animated,valid);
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
      if(this.session.match?.battle.topology?.version===4){
        // Include drag forgiveness inside the city's half of the road, never across its middle.
        const k=this.board.k;
        if(Math.abs(x-p.x)>(SITE_GAP.x/2-12)*k||Math.abs(y-p.y)>(SITE_GAP.y/2-12)*k)return false;
      }
      // Keep the familiar drag reach when the art shrinks or fits below the header.
      const halfWidth=c.tier===3?38:c.tier===2?30:26,height=c.tier===3?65:c.tier===2?51:44;
      const onBuilding=Math.abs(p.x-x)<=Math.max(28,halfWidth*visual.scale)+padding&&y>=Math.min(p.y-24,visual.feet-height*visual.scale,visual.top)-padding&&y<=p.y+32+padding;
      const onBadge=x>=badge.left-3-padding&&x<=badge.right+3+padding&&y>=badge.y-16-padding&&y<=badge.y+16+padding;
      return onBuilding||onBadge;
    }).sort((a,z)=>distance(a.p,{x,y})-distance(z.p,{x,y}));
    return candidates?.[0]?.c??null;
  }
  private dragTarget(x:number,y:number,sourceId:string):Camp|null{
    return this.campAt(x,y)??this.campAt(x,y,8,sourceId);
  }
  draw(now:number):void{
    this.now=now;const s=this.session,c=this.ctx,{width:w,height:h}=this.viewport;
    if(s.page==='battle'&&s.page!==this.previousPage&&/^(演示|额外军功|已换一张地图|激励|未完成观看)/.test(this.toastText))this.toastUntil=0;
    this.nightPanel=s.page!=='home'&&s.page!=='battle';
    const artRevision=(getArtRevision()+getFontRevision());
    if(this.renderedArtRevision!==artRevision){this.inputVersion++;this.gesture=null;this.renderedArtRevision=artRevision;}
    if(s.page!==this.previousPage){this.prepareOptionsOpen=false;this.strategySwap=null;this.scroll=0;this.librarySelection=null;this.maxScroll=0;this.gesture=null;this.selected=null;this.card=null;this.modal=null;this.previousPage=s.page;this.carouselArea=null;this.pageStarted=now;this.pauseDetailsOpen=false;this.rankRulesOpen=false;this.resultDetailsOpen=false;this.cardRulesOpen=false;this.campDetailsOpen=false;this.aboutSection=null;this.aboutRulesOpen=false;this.manualChapter=0;this.manualStarted=null;this.manualChanged=null;this.settingVisuals.clear();}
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
    if(!this.viewportUsable){
      // A single high-contrast paper surface, even while the session is suspending.
      this.nightPanel=false;
      this.clearInput();if(s.page==='battle')void s.suspend();
      this.text('请竖屏使用',w/2,h/2-16,16,COLORS.ink,500,'center');this.text('或调大窗口后继续',w/2,h/2+16,14,COLORS.ink,400,'center');return;
    }
    if(s.page==='prepare'&&!this.librarySelection){
      drawDeskScene(c,w,h,'field-tent','#190C06A0');
    }else if(s.page==='loading'){
      drawDeskScene(c,w,h,'order-archive','#150D0660');
    }else if(s.page==='choice'||s.page==='recovery'){
      drawDeskScene(c,w,h,'war-table',s.page==='choice'?'#231105A1':'#231105B9');
    }else if(s.page==='settings'){
      drawDeskScene(c,w,h,'field-tent','#190D08A8');
    }else if(s.page==='ranks'||s.page==='wardrobe'||s.page==='leaderboard'||s.page==='library'||s.page==='about'||(s.page==='pause'&&!s.match)){
      drawDeskScene(c,w,h,'order-archive','#21100889');
    }
    if(s.page==='loading'){
      const titleWidth=Math.min(w-40,240);
      drawCourtyardHeading(c,(w-titleWidth)/2,h*.38-27,titleWidth,54);
      this.text(GAME_TITLE,w/2,h*.38,34,'#F4DFC0',750,'center',true);
      this.text('正在读取本地记录',w/2,h*.68,16,COLORS.ink,400,'center');
      const art=getArtStatus();
      this.text(art.failed?'部分画面暂用简图':`载入画面 ${art.ready}/${art.total}`,w/2,h*.68+30,13,COLORS.muted,400,'center');
    }
    else if(s.page==='battle')this.battle();
    else if(s.page==='home')this.home();
    else if(s.page==='lessons')this.lessons();
    else if(s.page==='prepare'&&!this.librarySelection)this.prepare();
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
    if(this.campDetailsOpen&&this.selected&&s.match)this.campDetailCard();
    if(this.librarySelection&&(['library','prepare','result','choice'].includes(s.page))){if(s.page==='library')this.drawLibraryCard();else this.drawCardSheet();}
    if(this.toastText&&Date.now()<this.toastUntil&&!this.modal&&!(s.page==='prepare'&&this.librarySelection)){
      if(this.toastText.startsWith('还剩 30 秒：')||this.toastText.startsWith('新周已开始，')||this.toastText.startsWith('已升至')){
        if(s.page==='battle'){this.box(8,this.viewport.top+48,w-16,14,COLORS.paper,0);this.text(this.toastText,w/2,this.viewport.top+55,12,COLORS.ink,500,'center');}
      }else if(/^(已复制|已打开分享|同图挑战已载入|战役令|分享或复制|未能打开输入|可长按|演示|额外军功|已换一张地图|激励|未完成观看)/.test(this.toastText)&&(s.page==='prepare'||s.page==='result')){
        const report=s.page==='result',y=h-this.viewport.bottom-(report?128:104),height=report?16:26;
        this.box(16,y,w-32,height,'#33291FEE',3);this.text(this.toastText.slice(0,26),w/2,y+height/2,report?10:12,'#EED6AB',400,'center');
      }else{const y=h-this.viewport.bottom-58;this.box(16,y,w-32,44,COLORS.ink,12);this.text(this.toastText.length>26?this.toastText.slice(0,26)+'…':this.toastText,w/2,y+22,14,'#FFFFFF',400,'center');}
    }
    if(s.busy&&s.page!=='settings'){this.box(w-100,this.viewport.top+54,84,28,COLORS.surface,8);this.text('保存中…',w-58,this.viewport.top+68,12,COLORS.muted,400,'center');}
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
    const modal=this.modal,choice=this.selectedChoice,campDetails=this.campDetailsOpen,selected=this.selected,rankRules=this.rankRulesOpen,prepareOptions=this.prepareOptionsOpen,aboutSection=this.aboutSection,aboutRules=this.aboutRulesOpen,manualChapter=this.manualChapter,manualStarted=this.manualStarted,resultDetails=this.resultDetailsOpen,cardRules=this.cardRulesOpen,pauseDetails=this.pauseDetailsOpen;
    this.regions=this.regions.map(r=>({...r,run:()=>{if(artRevision===(getArtRevision()+getFontRevision())&&context===this.inputContext()&&modal===this.modal&&choice===this.selectedChoice&&campDetails===this.campDetailsOpen&&selected===this.selected&&rankRules===this.rankRulesOpen&&prepareOptions===this.prepareOptionsOpen&&aboutSection===this.aboutSection&&aboutRules===this.aboutRulesOpen&&manualChapter===this.manualChapter&&manualStarted===this.manualStarted&&resultDetails===this.resultDetailsOpen&&cardRules===this.cardRulesOpen&&pauseDetails===this.pauseDetailsOpen)r.run();}}));
  }
  private openWeeklyHonors():void{
    const honors=this.session.profile?.weeklyHonors;if(!honors)return;
    this.modal={title:'周结算封赏',emphasis:`永久军功 +${honors.appliedMerit}`,body:weeklyHonorsBody(honors),label:'启程新周',cancelLabel:'稍后',run:()=>{void this.session.acknowledgeWeeklyHonors(honors.weekId).then(ok=>{if(ok)this.session.weekNotice=false;});}};
  }
  private homeHeader():void{
    const s=this.session,p=s.profile!,{width:w,top}=this.viewport,c=this.ctx;
    const compact=w<340,side=compact?16:20,y=top+52;
    // Keep a full touch row around each slim face, below the platform's menu inset.
    const shortcut=(id:string,label:string,x:number,y:number,width:number,run:()=>void)=>{
      const pressed=this.gesture?.region?.id===id&&!this.gesture.drag;
      this.box(x,y+6,width,32,pressed?'#593C23F5':'#211810DC',4,pressed?'#E3BD78':'#BB945DAD');
      this.text(label,x+width/2,y+22,compact?12:14,UI.text.body,550,'center',true);
      this.regions.push({id,label,x,y,w:width,h:44,run});
    };
    this.text(GAME_TITLE,w/2,top+28,Math.min(38,(w-158)/GAME_TITLE.length),UI.text.title,600,'center',true);
    shortcut('settings','设置',w-side-52,top+6,52,()=>this.open('settings'));
    let right=w-side;
    if(!s.busy&&p.weeklyHonors){
      const width=compact?60:90;
      shortcut('week-honors',compact?'周封赏':'周结算封赏',right-width,y,width,()=>this.openWeeklyHonors());
      right-=width+6;
    }
    if(!s.busy&&(p.latestResult||p.choice?.state==='pending')){
      const width=compact?64:76,label=p.choice?.state==='pending'?'待领战赏':'查看战报';
      shortcut('home-result',label,right-width,y,width,()=>{s.page=p.latestResult?'result':'choice';});
      right-=width+6;
    }
    const rank=rankName(p.rankPoints),room=(s.busy?w-106:right)-side;
    c.font=`500 ${compact?12:14}px ${displayFont()}`;
    const naturalWidth=Math.ceil(c.measureText(rank).width)+18;
    if(naturalWidth<=room){
      this.box(side,y+6,naturalWidth,32,'#1B1610C9',4);
      this.strategyArt.text(rank,side+9,y+22,compact?12:14,'#E8C790','left');
    }else{
      const [title,level]=rank.split(' · ');
      this.box(side,y+3,room,38,'#1B1610DB',4);
      this.text(title!,side+room/2,y+13,12,UI.text.gold,500,'center',true);
      this.text(level!,side+room/2,y+30,10,UI.text.muted,500,'center');
    }
  }
  private homePreparation(y:number):void{
    const s=this.session,{width:w}=this.viewport,compact=w<340;
    const side=compact?16:24,width=w-side*2,x=side+(compact?12:16),adjust=w-side-(compact?62:76);
    // Reading formalPreview here would generate a seed before the player opens a random map.
    const title=`战前布阵 · ${TOPOLOGY_NAMES[s.selectedTemplate]}`;
    const summary=`${s.matchDuration/60000} 分钟 · ${s.aiDifficulty==='beginner'?'入门':'普通'}电脑 · 已配 ${s.strategyLoadout.length} 策`;
    const pressed=this.gesture?.region?.id==='home-prepare'&&!this.gesture.drag;
    this.box(side,y,width,62,pressed?'#4A321FF5':'#211810E6',4,pressed?'#F0CA84':'#B28B55BD');
    this.text(title,x,y+19,compact?15:17,UI.text.title,600,'left',true);
    this.text(summary,x,y+43,compact?11:13,UI.text.muted);
    this.strategyArt.line(adjust,y+12,adjust,y+50,'#CEA86966');
    const center=(adjust+w-side)/2;
    if(s.challenge)this.text('同图挑战',center,y+18,compact?11:12,UI.text.gold,550,'center');
    this.text('调整 ›',center,y+(s.challenge?42:31),compact?14:16,UI.text.gold,600,'center',true);
    this.regions.push({id:'home-prepare',label:`${title}，${summary}${s.challenge?'，好友同图挑战':''}，调整`,x:side,y,w:width,h:62,
      run:()=>{if(!s.challengeBlocked)this.open('prepare');}});
  }
  private homeNavigation(y:number):void{
    const p=this.session.profile!,{width:w,height:h}=this.viewport,c=this.ctx,art=this.strategyArt;
    const side=w<340?8:16,cell=(w-2*side)/3,completed=p.tutorialFirstWins.length;
    const progress=`${completed===LESSON_IDS.length?'演武重温':'新兵演武'} ${completed}/${LESSON_IDS.length}`;
    const catalogue=`${SELECTABLE_ACTIVE_IDS.length} 策 · ${PASSIVE_IDS.length} 兵法`;
    c.fillStyle='#17110EED';c.fillRect(0,y,w,h-y);
    art.line(side,y,w-side,y,'#C4A26A80');
    for(const [i,[id,title,subtitle,page]]of ([
      ['lessons','练兵',progress,'lessons'],
      ['library','兵法图鉴',catalogue,'library'],
      ['mansion','将府','军衔 · 战旗外观','ranks'],
    ] as const).entries()){
      const left=side+cell*i,x=left+cell/2,pressed=this.gesture?.region?.id===id&&!this.gesture.drag;
      if(i)art.line(left,y+16,left,y+72,'#C4A26A44');
      if(pressed)this.box(left+4,y+4,cell-8,80,'#54381D91',4,'#C4A26A66');
      const hasIcon=drawArt(c,`nav-${id}`,x-16,y+7,32,32);
      this.text(title,x,y+(hasIcon?51:33),16,UI.text.body,600,'center',true);
      this.text(subtitle,x,y+(hasIcon?72:57),w<340?10:12,'#D6BC91',400,'center');
      this.regions.push({id,label:`${title}，${subtitle}`,x:left,y,w:cell,h:88,run:()=>this.open(page)});
    }
  }
  private paintedHome():boolean{
    const s=this.session,p=s.profile!,{width:w,height:h,top,bottom}=this.viewport,c=this.ctx;
    if(drawArt(c,'home',0,0,w,h,'cover'))drawHomeAtmosphere(c,w,h,this.now-this.pageStarted,p.settings.reducedMotion);
    else drawHomeScene(c,0,0,w,h);
    drawHomeLight(c,w,h,this.now-this.pageStarted,p.settings.reducedMotion);
    const shade=c.createLinearGradient(0,0,0,h);shade.addColorStop(0,'#161310B8');shade.addColorStop(.23,'#18141012');shade.addColorStop(.69,'#18141000');shade.addColorStop(1,'#171311ED');c.fillStyle=shade;c.fillRect(0,0,w,h);
    this.nightPanel=true;
    this.homeHeader();
    const ready=p.tutorialFirstWins.includes('L01'),canPrepare=ready&&!s.challengeBlocked;
    const guide=!ready&&!s.challengeBlocked&&!s.weekNotice;
    const navY=h-bottom-88,primaryY=navY-70,mapY=primaryY-72;
    const noticeBottom=(canPrepare||guide?mapY:primaryY)-10,noticeTop=top+100,noticeWidth=Math.min(300,w-48),noticeX=(w-noticeWidth)/2;
    const first=this.startScroll(noticeTop,noticeBottom);let row=noticeTop-this.scroll;
    if(this.passiveReward){
      const reward=this.passiveReward,level=p.passiveLevels[reward.cardId];reward.started??=this.now;
      const rewardWidth=noticeWidth,lines=this.lines(`当前生效 ${level} 层`,rewardWidth-24,14),height=112+lines.length*21+(reward.cardId==='fortification'?22:0);
      this.box(noticeX,row,rewardWidth,height,'#211B16EF',4,'#96734588');passiveRewardSymbol(c,noticeX+24,row+26,15,reward.cardId,(this.now-reward.started)/250,p.settings.reducedMotion);
      this.text(CARDS[reward.cardId].name,noticeX+47,row+26,17,COLORS.ink,650);
      let yy=this.paragraph(`当前生效 ${level} 层`,noticeX+12,row+59,rewardWidth-24,14,COLORS.player,21);
      const label=reward.cardId==='farming'?'产兵':reward.cardId==='logistics'?'普通移速':'容量';
      yy=this.paragraph(`当前${label}加成 +${passivePercent(reward.cardId,level)}%`,noticeX+12,yy+4,rewardWidth-24,12,COLORS.player,20);
      if(reward.cardId==='fortification'){const capacity=(level:number)=>campCapacity({tier:1},{...CURRENT_RULES,passives:{...p.passiveLevels,fortification:level}});this.paragraph(`当前一级容量 ${capacity(level)}`,noticeX+12,yy+3,rewardWidth-24,12,COLORS.ink,20);}
      row+=height+12;
      const banner=BANNERS.find(b=>b.id===reward.cardId);
      if(banner&&p.cosmetics?.lifetimePassives?.[reward.cardId]===BANNER_CLAIMS){
        const equipped=p.cosmetics.banner===banner.id;
        this.button('reward-banner',banner.name+(equipped?' · 已装备':' · 立即装备'),noticeX,row,noticeWidth,46,()=>{if(!equipped)void s.equipCosmetic('banner',banner.id);},'secondary');row+=58;
      }
    }
    if(s.weekNotice){
      const nw=noticeWidth;this.box(noticeX,row,nw,168,'#211B16EF',4,'#96734588');this.text('新周开启',noticeX+12,row+25,17,COLORS.ink,650);
      this.paragraph('上周兵法、库存和奖励已到期',noticeX+12,row+54,nw-24,13,COLORS.muted,20);
      this.paragraph('军功与历史最高保留',noticeX+12,row+88,nw-24,12,COLORS.player,18);
      this.text('外观永久收藏',noticeX+12,row+110,11,'#E6CE9C');
      this.textButton('dismiss-week','知道了',noticeX+12,row+120,nw-24,44,()=>{s.weekNotice=false;});row+=180;
    }
    this.endScroll(first,noticeTop,noticeBottom,row+12);
    const action=s.error?'恢复存档':p.latestResult&&!p.latestResult.resultAcknowledged?'查看战报':p.choice?.state==='pending'?'领取战赏':p.activeMatch?'继续对战':ready?'出征迎战':'开始首战 · 拖兵夺城';
    const side=w<340?16:24;
    if(canPrepare)this.homePreparation(mapY);
    if(guide){
      const wash=c.createLinearGradient(0,mapY-10,0,primaryY);
      wash.addColorStop(0,'#150C0600');wash.addColorStop(.3,'#1E110CCF');wash.addColorStop(.75,'#1E110CDB');wash.addColorStop(1,'#150C0600');
      c.fillStyle=wash;c.fillRect(0,mapY-10,w,82);
      this.text('第一课 · 拖兵夺城',w/2,mapY+18,19,UI.text.title,600,'center',true);
      this.text('按住己方城池，拖向邻城即可出兵。',w/2,mapY+45,w<310?13:15,UI.text.body,450,'center');
    }
    this.button('primary',action,side,primaryY,w-side*2,56,()=>s.primary(),'primary');
    this.homeNavigation(navY);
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
  private mansionHeader(page:'ranks'|'wardrobe'):number{
    const y=this.header('将府',()=>{this.session.page=this.session.returnPage;}),w=this.viewport.width,half=(w-48)/2;
    for(const [i,[id,label]]of ([['ranks','军衔荣誉'],['wardrobe','外观收藏']] as const).entries())this.button(`mansion-${id}`,label,20+i*(half+8),y,half,44,()=>{this.session.page=id;},page===id?'selected':'secondary');
    return y+58;
  }
  private wardrobe():void{
    const s=this.session,p=s.profile!,c=p.cosmetics??defaultCosmetics(),w=this.viewport.width,top=this.mansionHeader('wardrobe'),bottom=this.viewport.height-this.viewport.bottom-8;
    const first=this.startScroll(top-8,bottom);let row=top-this.scroll;
    row=this.paragraph('永久收藏 · 军旗进度跨周累计',24,row,w-48,14,'#E9CD8D',22)+10;
    row=this.paragraph(`历史最高 ${p.highestRankPoints} 军功 · 已记录累计 ${knownWins(p)} 冠`,24,row,w-48,12,'#B8A68A',20)+12;
    if(s.match)row=this.paragraph('本局进行中，结束后可更换外观。',24,row,w-48,12,'#D3B581',20)+12;
    this.text('行军战旗',24,row,20,'#EAD4A6',600,'left',true);row+=20;
    for(const banner of BANNERS){
      const id=banner.id,open=bannerOpen(c,id),selected=(c.banner??'plain')===id;
      const hint=id==='plain'?'初始解锁':`${CARDS[id].short} · 累计 ${Math.min(BANNER_CLAIMS,c.lifetimePassives?.[id]??0)} / ${BANNER_CLAIMS}`;
      this.box(20,row,w-40,70,'#2D241DEB',4,selected?'#BD9B60':'#766044');
      this.ctx.save();this.ctx.translate(35,row+55);this.ctx.scale(1.65,1.65);drawBanner(this.ctx,'P',id,2,0);this.ctx.restore();
      this.text(banner.name,73,row+23,16,'#EAD5B2',600,'left',true);
      this.text(hint,73,row+47,w<340?10:12,'#BEAD90');
      this.button('banner-'+id,selected?'已装备':open?'装备':'未解锁',w-106,row+13,76,44,()=>{
        if(!open)this.notify(`累计领取 ${BANNER_CLAIMS} 张同名兵法解锁`);
        else if(!s.match&&!selected)void s.equipCosmetic('banner',id);
      },selected?'secondary':'quiet');row+=78;
    }
    row+=20;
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
  private drawMapTerrain(b:Battle,point:(p:Point)=>Point,k:number,width:number,height:number,fieldHeight=height){
    const map=battleMap(b),centers=b.camps.map(point);
    const edges=b.ruleRevision!=='1.5'?map.roads:b.camps.flatMap((c,i)=>b.camps.slice(i+1).map(z=>[c.id,z.id] as const));
    const routes=edges.flatMap(([a,z])=>{
      const from=centers[b.camps.findIndex(c=>c.id===a)],to=centers[b.camps.findIndex(c=>c.id===z)];
      return from&&to?[{from,to}]:[];
    });
    const landforms=b.ruleRevision!=='1.5'?battlefieldLandforms(width,fieldHeight,centers,routes,b.mapId,map.river?{river:map.river.map(point),scale:k}:undefined):null;
    const painted=drawTerrain(this.ctx,width,height,centers,b.mapId,routes,true);
    if(landforms){
      this.ctx.save();this.ctx.beginPath();this.ctx.rect(0,0,width,fieldHeight);this.ctx.clip();
      drawBattlefieldLandforms(this.ctx,landforms,painted);this.ctx.restore();
    }
    return {map,landforms,edges};
  }
  private miniature(b:Battle,y:number,height:number):void{
    const ctx=this.ctx,width=this.viewport.width-40;
    // Fit the occupied part of the board uniformly. Keep the road and river planners
    // in world units so their minimum pixel clearances never erase short links.
    const xs=b.camps.map(c=>c.x),ys=b.camps.map(c=>c.y);
    const left=Math.min(...xs),right=Math.max(...xs),top=Math.min(...ys),bottom=Math.max(...ys);
    const k=Math.min(1,(width-76)/(right-left),(height-30)/(bottom-top+86));
    const dx=(width/k-left-right)/2,dy=(height/k-top-bottom)/2-(b.topology?.version===4?4/k:0);
    const point=(p:Point)=>({x:dx+p.x,y:dy+p.y});
    ctx.save();ctx.translate(20,y);rounded(ctx,0,0,width,height,6);ctx.clip();
    ctx.save();ctx.scale(k,k);
    const {landforms}=this.drawMapTerrain(b,point,1,width/k,height/k);
    drawSampleGround(ctx,b,point,1);
    drawRoads(ctx,b,point,null);
    if(landforms)drawBattlefieldBridges(ctx,landforms,undefined,this.pixelRatio*k);
    for(const camp of b.camps){
      const p=point(camp),scale=b.topology?.version===4?this.fieldScale(camp,1):1.2;
      drawFieldCity(ctx,p.x,p.y+CITY_FEET_Y-22*scale,28*scale,camp,b.ruleRevision==='1.8',b.gameMs,true);
    }
    ctx.restore();
    for(const camp of b.camps){
      const x=(dx+camp.x)*k,cy=(dy+camp.y)*k,scale=Math.max(.67,Math.min(.9,k));
      const badge={x,y:cy+CITY_FEET_Y*k+23*scale,width:36*scale,scale};
      drawCityPlaque(ctx,badge,camp,campCapacity(camp,factionOf(b,camp.owner)),b.gameMs,true,false,false);
      if(camp.ability){
        const label=CAMP_LABELS[camp.type]+(k<.65?'·':' · ')+CITY_ABILITIES[camp.ability].label;
        this.fieldText(label,x,cy-34*k,k<.65?11:13,'#FFF0C5');
      }
    }
    ctx.lineWidth=6;ctx.strokeStyle='#17100B60';rounded(ctx,4,4,width-8,height-8,3);ctx.stroke();
    ctx.lineWidth=2;ctx.strokeStyle='#604926';rounded(ctx,1,1,width-2,height-2,5);ctx.stroke();ctx.restore();
  }
  private lessons():void{
    const s=this.session,p=s.profile,{width:w,height:h,bottom}=this.viewport,c=this.ctx;
    drawDeskScene(c,w,h,'drill-yard','#1B110CAE');
    yardAtmosphere(c,w,h,this.now-this.pageStarted,!!p?.settings.reducedMotion);
    const y=this.header('练兵场');
    const start=y+28,edge=h-bottom,spacing=138,ids=LESSON_IDS;
    this.text('新兵演武',22,y+5,14,COLORS.ink,550);this.text(`已通关 ${p?.tutorialFirstWins.length??0} / ${ids.length}`,w-22,y+5,13,COLORS.muted,500,'right');
    const first=this.startScroll(start,edge);
    for(const [i,id]of ids.entries()){
      const row=start+i*spacing-this.scroll,open=p?lessonOpen(p,id):id==='L01',won=p?.tutorialFirstWins.includes(id),tx=122,tw=w-tx-36;
      drawWarmCard(c,16,row,w-32,124,true);
      c.fillStyle='#93836826';c.beginPath();c.ellipse(72,row+91,39,12,0,0,Math.PI*2);c.fill();
      building(c,68,row+80,38,(['barracks','fort','relay'] as const)[i]!,i===0?1:2,open?'P':null);
      this.text(['壹','贰','叁'][i]!,43,row+26,14,UI.paper.seal,650,'center',true);
      this.text(MAPS[id].name,tx,row+28,w<340?16:18,UI.paper.ink,650,'left',true);
      this.text(won?'已通关':open?['派兵 · 夺城','塔营 · 升级','整编 · 驰援'][i]!: `先通关第 ${i} 关`,tx,row+52,12,won?UI.paper.seal:UI.paper.note,500);
      this.button(`lesson-${id}`,won?'重玩':open?'进入':'未解锁',tx,row+67,Math.min(112,tw),44,()=>{if(open)void s.start(id);else this.notify('先完成上一课，即可解锁');},won?'secondary':open?'primary':'quiet');
    }
    let end=start+ids.length*spacing-this.scroll;
    end=this.paragraph('通过第一关后，战后封赏可选屯田、神速、扩军。',26,end+8,w-52,13,COLORS.muted,21)+20;
    if(s.error||p?.activeMatch||p?.choice?.state==='pending'||(p?.latestResult&&!p.latestResult.resultAcknowledged))end=this.paragraph('这次练兵没有奖励，原对局和待领奖励会保留。',24,end,w-48,13,COLORS.muted,21)+12;
    this.endScroll(first,start,edge,end+12);
  }
  private chooseStrategy(id:ActiveCardId):void{
    const s=this.session,first=this.strategySwap;
    if(s.busy||s.match)return;
    if(!first||first===id){this.strategySwap=first?null:id;return;}
    const next=s.strategyLoadout,a=next.indexOf(first),b=next.indexOf(id);
    if(a<0&&b<0){this.strategySwap=id;return;}
    // Only equipped cards have a slot. A reserve takes the other card's slot in either order.
    if(a>=0)next[a]=id;
    if(b>=0)next[b]=first;
    this.strategySwap=null;
    void s.selectStrategies(next);
  }
  private preparationCard(preview:Battle,id:ActiveCardId,slot:number,x:number,y:number,w:number,h:number):void{
    const name=CARDS[id].name,seconds=tacticCooldown(preview,id)/1000,selected=this.strategySwap===id;
    const key=slot?`equipped-${id}`:`reserve-${id}`,detail=`strategy-detail-${id}`;
    const pressed=this.gesture&&!this.gesture.drag?this.gesture.region?.id:null;
    const center=drawControlFace(this.ctx,x,y,w,h,selected?'selected':slot?'quiet':'secondary',pressed===key,0);
    const main=w-44,icon=Math.min(46,h-6,main*.35,main-58),tx=x+icon+main*.07;
    const size=Math.min(16,Math.floor((main-(tx-x)-3)/4));
    drawStrategyIllustration(this.ctx,x+main*.035,center-icon/2,icon,icon,id,false,false);
    this.text(name,tx,center-9,size,selected?UI.selected.text:UI.text.title,600);
    this.text(`${slot?slot+'号 · ':'冷却 '}${seconds}s`,tx,center+10,Math.min(12,size),selected?UI.text.gold:UI.text.muted,500);
    this.ctx.fillStyle='#DBB07155';this.ctx.fillRect(x+main,y+9,1,h-19);
    if(pressed===detail){this.ctx.fillStyle='#FFD88333';this.ctx.fillRect(x+main+1,y+2,41,h-6);}
    this.text('详情',x+main+22,center,13,UI.text.gold,550,'center');
    this.regions.push(
      {id:key,label:`${selected?'已选 · ':''}${slot?slot+'号位':'备选'} ${name}，冷却 ${seconds} 秒`,x,y,w:main,h,run:()=>this.chooseStrategy(id)},
      {id:detail,label:`${name}详情`,x:x+main,y,w:44,h,run:()=>this.openCardDetails(id)},
    );
  }
  private prepare():void{
    const s=this.session,{width:w,height:h,top:inset,bottom}=this.viewport,startY=h-bottom-76,edge=startY-32;
    const top=this.header('战前布阵')-16,available=edge-top;
    const preview=s.formalPreview,map=battleMap(preview),deferred=s.deferredChallenge;
    const difficulty=`${s.aiDifficulty==='beginner'?'入门':'普通'}电脑`;
    const status=s.challenge?(w<310?'同图挑战':'好友同图挑战'):w<340?difficulty:`${difficulty} · 自选六策`;
    this.text(status,(w+48)/2,inset+27,w<340?11:13,UI.text.muted,500,'center');
    const levels=s.profile!.passiveLevels;
    const gains=PASSIVE_IDS.filter(id=>levels[id]).map(id=>{
      const label=id==='logistics'&&preview.tuningVersion===1&&levels[id]>=MILESTONE.layers?'神速（普通行军）':CARDS[id].short;
      return `${label} +${Number(passivePercent(id,levels[id],preview))}%`;
    });
    const gainLines=this.lines(gains.join(' · '),w-44,12);
    const extra=gainLines.length*19+(deferred?52:0),panelHeight=224;
    // Budget for the four card rows first. Small screens scroll without shrinking the city labels or tap targets.
    const heading=w<350?50:34,reserveHeading=26,gap=5,toggle=46;
    const room=available-extra-6-toggle-heading-2*gap-reserveHeading-6;
    const cardH=Math.max(46,Math.min(60,Math.floor((room-258)/4)));
    const mh=Math.max(216,room-cardH*4),panelSpace=panelHeight+8,toggleTop=mh+6+extra;
    const overflow=Math.max(0,mh+cardH*4-room)+(this.prepareOptionsOpen?panelSpace:0);
    this.scroll=Math.min(this.scroll,overflow);
    const first=this.startScroll(top,edge);let row=top-this.scroll;
    this.miniature(preview,row,mh);row+=mh+6;
    for(const line of gainLines){this.text(line,w/2,row+7,12,UI.text.body,500,'center');row+=19;}
    if(deferred){this.button('campaign-deferred','载入好友挑战帖',22,row,w-44,44,()=>void this.importCampaign(deferred));row+=52;}
    this.button('prepare-options',this.prepareOptionsOpen?'地图与赛制 · 收起 ▴':`地图与赛制 · ${map.name} ${s.matchDuration/60000} 分钟 ▾`,20,row,w-40,toggle,()=>{
      this.prepareOptionsOpen=!this.prepareOptionsOpen;
      this.scroll=this.prepareOptionsOpen?Math.min(toggleTop,Math.max(0,toggleTop+toggle+panelSpace-available)):0;
    },this.prepareOptionsOpen?'selected':'secondary');row+=toggle;
    if(this.prepareOptionsOpen){
      row+=8;
      drawWarmCard(this.ctx,20,row,w-40,panelHeight);
      const templates=['radial','pass','poisson'] as const,tw=(w-64)/3;
      for(const [i,template]of templates.entries())this.button(`map-${template}`,TOPOLOGY_NAMES[template],26+i*(tw+6),row+10,tw,44,()=>s.selectMap(template),s.selectedTemplate===template?'selected':'quiet');
      const half=(w-60)/2;
      this.button('map-mode',s.mapMode==='preset'?'固定阵型 · 切换':'随机生成 · 切换',26,row+64,half,44,()=>s.selectMap(s.selectedTemplate,s.mapMode==='preset'?'random':'preset'),'quiet');
      if(s.mapMode==='random')this.button('map-reroll','随机换一张',34+half,row+64,half,44,()=>s.rerollMap(),'secondary');
      else this.text('切到随机可换图',34+half*1.5,row+86,w<340?12:14,UI.text.muted,500,'center');
      this.button('prepare-duration',s.matchDuration===180000?'快战 3 分钟':'标准 4 分钟',26,row+118,half,44,()=>s.selectDuration(s.matchDuration===180000?240000:180000),'quiet');
      this.button('prepare-difficulty',s.aiDifficulty==='beginner'?'入门 · 切换':'普通 · 切换',34+half,row+118,half,44,()=>s.selectDifficulty(s.aiDifficulty==='beginner'?'normal':'beginner'),'quiet');
      this.button('campaign-import','输入地图码',26,row+172,half,44,()=>void this.importCampaign(),'quiet');
      this.button('campaign-copy','分享战役',34+half,row+172,half,44,()=>{const code=s.preparationCode();if(code)void this.share({title:`${GAME_TITLE} · 同图挑战`,code});},'quiet');row+=panelHeight;
    }
    const equipped=s.strategyLoadout,side=w<340?12:20,cell=(w-2*side-8)/2,picked=this.strategySwap;
    const hint=!picked?'点两张卡替换或调序':equipped.includes(picked)?'点备选替换，点上阵调序':'点击要换下的上阵卡';
    this.text(`上阵策略（${SELECTABLE_ACTIVE_IDS.length} 选 ${equipped.length}）`,20,row+17,16,UI.text.gold,600);
    this.text(hint,w<350?20:w-20,row+(w<350?37:17),12,picked?UI.text.title:UI.text.muted,500,w<350?'left':'right');
    row+=heading;
    for(const [i,id]of equipped.entries()){
      this.preparationCard(preview,id,i+1,side+(i%2)*(cell+8),row+Math.floor(i/2)*(cardH+gap),cell,cardH);
    }
    row+=3*cardH+2*gap;
    this.text('备选策略',20,row+12,14,UI.text.gold,600);
    if(picked)this.text(`已选 ${CARDS[picked].name} · 再点取消`,w-20,row+12,12,UI.text.gold,500,'right');
    row+=reserveHeading;
    for(const [i,id]of SELECTABLE_ACTIVE_IDS.filter(id=>!equipped.includes(id)).entries()){
      this.preparationCard(preview,id,0,side+i*(cell+8),row,cell,cardH);
    }
    this.endScroll(first,top,edge,row+cardH+6);
    this.ctx.fillStyle='#17120FF2';this.ctx.fillRect(0,edge+1,w,h-edge);
    this.text(s.challenge?'换策保留挑战，仅修改地图或赛制才会退出':'红色为我方 · 数字为兵力 · 城上标注兵种与能力',w/2,startY-15,w<340?11:12,'#D8BD85',500,'center');
    this.button('start-arena',s.challenge?'接受挑战 · 开始':'快速开始',20,startY,w-40,60,()=>{void s.startFormal();},'primary');
  }
  private battle(interactive=true):void{
    const s=this.session,b=s.match!.battle,{width:w,height:h,top,bottom}=this.viewport;
    this.decisiveAtmosphere.update(b);
    this.strategyFeedback.observe(b);
    const boardTop=top+this.boardHeaderHeight,footer=72,boardHeight=h-bottom-footer-boardTop;
    const fy=h-bottom-footer,lift=fieldOrderLift(h,top,bottom);
    // The shortest usable viewports need the entire city, not just its centre, below the header.
    const spaced=b.topology?.version===4,north=SITE_BOUNDS.top-(SITE_GAP.y/2-21);
    const k=spaced?Math.min(this.boardScale,(fy-lift-top-84)/(SITE_BOUNDS.bottom-north+52)):this.boardScale;
    const boardY=boardTop+(boardHeight-540*k)/2;
    this.board={x:(w-360*k)/2,y:spaced?Math.max(boardY,top+84-north*k):boardY,k};
    const nightPanel=this.nightPanel;this.nightPanel=false;
    const terrainPoint=(p:Point)=>this.point(p);
    const {map,landforms,edges:terrainEdges}=this.drawMapTerrain(b,terrainPoint,k,w,h,h-bottom-footer);
    // Reserve city feedback before cosmetic river and marching particles.
    let pulseCost=0;
    const badges=new Map(b.camps.map(camp=>{
      const badge=this.campBadge(camp);
      const pulse=camp.ability&&pulseCost<VFX_LIMITS.field?this.cityFeedback.frame(camp,b.gameMs):undefined;
      if(pulse)pulseCost++;
      // Keep arrow clearance during gestures so the road approach stays fixed.
      const arrow=this.campUpgradeReady(camp)?upgradeArrowRect(badge):undefined;
      return [camp.id,{...badge,arrow,pulse}];
    }));
    const accents=this.activeAccents(VFX_LIMITS.field-pulseCost);
    const accentCost=this.effects.reduce((n,{event})=>n+(accents.has(event.id)?battleAccentCost(event):0),0);
    let trailSlots=VFX_LIMITS.field-pulseCost-accentCost;
    if(landforms){this.ctx.save();this.ctx.beginPath();this.ctx.rect(0,0,w,h-bottom-footer);this.ctx.clip();
      if(landforms.river)trailSlots-=drawRiverFlow(this.ctx,landforms.river.points,landforms.river.width,b.gameMs,!!s.profile?.settings.reducedMotion,trailSlots);
      this.ctx.restore();}
    const pausePressed=this.gesture?.region?.id==='pause'&&!this.gesture.drag;
    if(interactive){
      this.regions.push({id:'pause',label:'暂停',x:12,y:top+2,w:44,h:44,run:()=>{this.cancel();void s.pause();}});
    }
    const stats=battleStats(b),owned=stats.find(st=>st.faction==='P')!.camps;
    const alert=this.threats.update(b);if(alert.fresh&&s.page==='battle')this.onThreat();
    drawFieldHeader(this.ctx,w,top,b.deadlineMs!==null?time(b.deadlineMs-b.gameMs):map.tutorial?`练兵 · 第 ${Number(b.mapId.slice(1))} 课`:time(b.gameMs),standingSummary(b),b.ruleRevision==='1.5'?'':map.name,pausePressed,stats,b.deadlineMs!==null&&b.deadlineMs-b.gameMs<=30000,isDecisive(b)?{clock:b.gameMs,reduced:!!s.profile?.settings.reducedMotion}:undefined);
    if(b.ruleRevision==='1.5')this.text('旧版直达',w/2,top+49,10,COLORS.muted,500,'center');
    const selected=b.camps.find(c=>c.id===this.selected);
    const g=this.gesture,source=g?.source?b.camps.find(c=>c.id===g.source):undefined;
    if(g)this.updateRelayGesture(g);
    const via=g?.relayVia?b.camps.find(c=>c.id===g.relayVia):undefined;
    const target=g?(g.drag&&g.source?this.dragTarget(g.point.x,g.point.y,via?.id??g.source):this.campAt(g.point.x,g.point.y)):null;
    const relayValid=!!via&&!!target&&target.id!==source?.id&&target.id!==via.id&&neighbors(b,via.id).includes(target.id);
    const previewTarget=via??target;
    const preview=source&&g?.drag&&!g.region?.id.startsWith('upgrade-camp-')&&(!this.card||this.card==='march')?dispatchPreview(b,source,previewTarget,this.card==='march'):null;
    const roadSource=this.gesture?.source??(selected?.owner==='P'?selected.id:null);
    drawSampleGround(this.ctx,b,terrainPoint,k);
    drawRoads(this.ctx,b,terrainPoint,roadSource,k,badges);
    if(landforms?.bridges.length){
      const active=roadSource?landforms.bridges.filter(b=>map.roads[b.routeIndex]!.includes(roadSource)).map(b=>b.routeIndex):undefined;
      this.ctx.save();this.ctx.beginPath();this.ctx.rect(0,0,w,fy);this.ctx.clip();
      drawBattlefieldBridges(this.ctx,landforms,active,this.pixelRatio);this.ctx.restore();
    }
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
    this.ctx.save();this.ctx.beginPath();this.ctx.rect(0,top+82,w,h-bottom-footer-top-82);this.ctx.clip();
    for(const camp of b.camps){const radius=visibleWeaponRange(b,camp,camp===selected);if(radius===null)continue;
      const p=this.point(camp),active=camp===selected;
      this.ctx.lineWidth=active?1.25:1;this.ctx.strokeStyle=active?'#E5D3ACD9':'#D4C79880';
      this.ctx.setLineDash([4,4]);this.ctx.beginPath();this.ctx.arc(p.x,p.y,radius*k,0,Math.PI*2);this.ctx.stroke();
    }this.ctx.restore();
    const crowded=b.armies.length>40,animateMarch=!crowded&&!s.profile?.settings.reducedMotion;
    if(crowded||s.profile?.settings.reducedMotion)this.retreats.reset();
    const towerAims=new Map<string,number>(),bowLifts=new Map<string,number>();
    if(!s.profile?.settings.reducedMotion)for(const {event:e,created}of this.effects){
      const age=b.gameMs-created;if(age<0||age>=300||!accents.has(e.id))continue;
      if(e.type==='tower-shot'&&e.sourceId&&e.position){
        const source=b.camps.find(c=>c.id===e.sourceId);if(source&&source.owner===e.faction){const p=this.point(source),q=this.point(e.position);towerAims.set(source.id,Math.atan2(q.y-p.y+6,q.x-p.x));}
      }
      if(e.type==='volley'&&e.sourceId&&(e.amount??0)>0&&!crowded)bowLifts.set(e.sourceId,2*Math.sin(Math.PI*age/300));
    }
    const pixelRatio=this.pixelRatio;
    const moving=b.armies.map(a=>{
      const point=this.point(armyPosition(a,b.gameMs)),angle=Math.atan2(a.to.y-a.from.y,a.to.x-a.from.x);
      // Snap the common HUD origin once. The formation keeps its full-precision world position.
      const anchor={x:Math.round(point.x*pixelRatio)/pixelRatio,y:Math.round(point.y*pixelRatio)/pixelRatio};
      const routeIndex=terrainEdges.findIndex(([from,to])=>from===a.sourceId&&to===a.targetId||from===a.targetId&&to===a.sourceId);
      const corridors=landforms?.bridges.filter(bridge=>bridge.routeIndex===routeIndex).map(bridge=>({x:bridge.x,y:bridge.y,radius:Math.hypot(bridge.length,bridge.width)/2+10}))??[];
      const from=this.point(a.from),formation=marchFormation(from,point,angle,a.remainingCount,crowded,corridors);
      // Centre the body and standard on the route point between the plaque and the next roof.
      const steep=spaced&&steepRoad(a.from,a.to),unitScale=spaced?Math.min(1,k*(steep?.73:1)):1;
      const feetOffset=steep?7*k:0;
      if(spaced)for(let i=formation.length-1;i>=0;i--){
        const member=formation[i]!;
        if(i>0&&distance(from,member.point)<50*k){formation.splice(i,1);continue;}
        member.scale*=unitScale;
        member.point.y+=feetOffset;
      }
      return {army:a,point,anchor,routeIndex,march:isMarching(b,a),angle,formation,steep,unitScale,feetOffset};
    });
    const guidedRoutes=new Set<string>();let guides=0;
    for(const {army:a,point:p,march}of [...moving].sort((a,z)=>Number(z.army.faction==='P')-Number(a.army.faction==='P')||a.army.arrivalAtMs-z.army.arrivalAtMs)){
      const key=`${a.faction}:${a.sourceId}:${a.targetId}`;if(guidedRoutes.has(key)||guides>=24)continue;
      guidedRoutes.add(key);guides++;drawMarchGuide(this.ctx,p,this.point(a.to),a.faction,b.gameMs,!!s.profile?.settings.reducedMotion,march,a.faction==='P'&&!crowded);
    }
    this.retreats.observe(b,!s.profile?.settings.reducedMotion);
    const bounds={x:8,y:boardTop,w:w-16,h:boardHeight},obstacles:FieldObstacle[]=[];
    const compactStatus=k<.8;
    const remaining=(deadline:number)=>compactStatus?String(Math.ceil((deadline-b.gameMs)/1000)):((deadline-b.gameMs)/1000).toFixed(1);
    const statuses=new Map(b.camps.map(camp=>{
      const p=this.point(camp),suppressed=camp.feintUntil>b.gameMs;
      const items:{value:string;symbol:'feint'|'mobilize'|'fortification';x:number;y:number}[]=[];
      if(suppressed)items.push({value:`${remaining(camp.feintUntil)}s`,symbol:'feint',x:p.x,y:p.y+53});
      else if((camp.rampartUntil??0)>b.gameMs)items.push({value:`${remaining(camp.rampartUntil!)}s`,symbol:'fortification',x:p.x,y:p.y+53});
      if(camp.mobilizeUntil>b.gameMs)items.push({value:`${remaining(camp.mobilizeUntil)}s`,symbol:'mobilize',x:p.x,y:p.y+53});
      if(items.length===2){
        const offset=compactStatus?17:23;items[0]!.x-=offset;items[1]!.x+=offset;
      }
      return [camp.id,items];
    }));
    const upgradeTargets=new Map<string,Rect&{hint:Rect;arrow:Rect}>();
    let badgeBottom=0;
    const showUpgrade=interactive&&!this.card&&(!g||g.region?.id.startsWith('upgrade-camp-'))&&!this.upgradePending&&!s.busy&&b.status==='running'&&!b.awaitingFirstDispatch;
    for(const camp of b.camps){
      const p=this.point(camp),visual=this.campVisual(camp),roofHeight=(visual.feet-visual.roof)*.4;
      const roof=visual.roof,width=visual.width*visual.fit;
      // The upper roof occupies the middle of the transparent sprite, not its empty upper corners.
      obstacles.push({buildingId:camp.id,x:p.x-width*.36-2,y:roof-2,w:width*.72+4,h:roofHeight+2},
        {buildingId:camp.id,x:p.x-width/2-2,y:roof+roofHeight,w:width+4,h:p.y+18-roof-roofHeight});
      const badge=badges.get(camp.id)!,arrow=showUpgrade?badge.arrow:undefined;
      badgeBottom=Math.max(badgeBottom,badge.y+19*badge.scale);
      // Floating feedback must leave the count and upgrade arrow clear.
      const badgeWidth=arrow?Math.max(44,badge.width):badge.right-badge.left+4;
      obstacles.push({x:badge.x-badgeWidth/2,y:badge.y-26,w:badgeWidth,h:45});
      if(camp.owner==='P'&&b.armies.some(a=>a.faction==='P'&&a.targetId===camp.id&&a.relayTargetId))obstacles.push(this.relayMarker(camp));
      const status=(value:string,y:number,size:number,symbol=false)=>{this.ctx.font=`600 ${size}px sans-serif`;const width=this.ctx.measureText(value).width+(symbol?14:6);obstacles.push({x:p.x-width/2,y:y-size/2-2,w:width,h:size+4});};
      const items=statuses.get(camp.id)!;
      for(const item of items){this.ctx.font='600 11px sans-serif';const width=this.ctx.measureText(item.value).width+14;obstacles.push({x:item.x-width/2,y:item.y-7.5,w:width,h:15});}
      if(camp.owner==='P'&&camp.id===alert.campId)status('末城受袭',p.y+(items.length?69:53),11);
      if(arrow){
        // On a compressed board the rim can be less than 15px below the city centre.
        upgradeTargets.set(camp.id,{x:badge.x-badgeWidth/2,y:Math.max(p.y+1,badge.y-15),w:badgeWidth,h:31,hint:upgradeTapRect(badge),arrow});
        obstacles.push(arrow);
      }
    }

    // On short boards leave space for the lowest count and a readable line above the cards.
    const cueTop=Math.min(fy-lift-17,Math.max(this.openingCueTop,badgeBottom+2));

    // Rear ranks affect floating receipts only, never the marching count.
    for(const {army,formation} of moving){
      const mounted=army.troopType==='cavalry',half=mounted?15:8,top=mounted?30:21;
      for(let i=1;i<formation.length;i++){
        const p=formation[i]!.point;
        obstacles.push({x:p.x-half,y:p.y-top,w:2*half,h:top+8});
      }
    }
    const quiet=!!s.profile?.settings.reducedMotion,fxScale=Math.max(.75,Math.min(1.12,k));
    // Reserve the dispatched column's digit width: real tower losses must not shrink or relocate its banner.
    const labels=this.armyLabels.layout(moving.map(({army:a,anchor,routeIndex})=>({
      id:a.id,point:anchor,routeIndex,width:Math.max(28,12+String(a.initialCount).length*9),
    })),bounds,{gameMs:b.gameMs,reduced:quiet,compact:compactStatus,pixelRatio});
    // On steep roads the usual overhead number sits directly on the northern garrison.
    // Choose one side for the entire road, including the reverse trip.
    if(spaced&&!crowded)for(const {army:a,anchor,steep} of moving){
      const r=labels.get(a.id);
      if(!r||!steep)continue;
      const x=a.from.x+a.to.x<360?anchor.x+16:anchor.x-16-r.w;
      r.x=Math.max(bounds.x,Math.min(w-8-r.w,x));
      r.y=Math.min(fy-lift-r.h,r.y+(compactStatus?39:48)-4*k);
    }
    const validCities=new Set<string>();
    if(this.card){
      this.ctx.save();this.ctx.fillStyle='rgba(0,0,0,0.2)';
      this.ctx.fillRect(0,top+82,w,h-bottom-footer-top-82);this.ctx.restore();
      for(const camp of b.camps){
        const valid=this.card==='march'?camp.owner==='P'&&b.camps.some(target=>dispatchPreview(b,camp,target,true).valid):cardTargetPreview(b,this.card,camp).valid;
        if(valid)validCities.add(camp.id);
      }
    }
    // Ground target marks stay below city artwork and every authoritative count.
    for(const camp of b.camps)drawCampGlow(this.ctx,this.point(camp),camp.tier,camp.owner,b.gameMs,quiet,k);
    if(this.card)for(const camp of b.camps)if(validCities.has(camp.id))drawStrategyTarget(this.ctx,this.point(camp),b.gameMs,quiet,fxScale);
    if(g?.drag&&source?.owner==='P'&&preview&&target&&target!==source)this.targetHalo(this.point(target),preview.valid?(preview.towerIds.length?'#F07943':COLORS.player):COLORS.muted,true);
    // Fixed layers: bridges, ground glows, buildings, badges, then marching units and particles.
    const impacts=new Map<string,number>(),captures=new Map<string,number>(),upgrades=new Map<string,number>();
    for(const {event:e,created,owner}of this.effects){
      if(!e.targetId||created>b.gameMs)continue;
      if(e.type==='upgrade'&&accents.has(e.id))upgrades.set(e.targetId,b.gameMs-created);
      if(e.type==='capture'&&e.faction===b.camps.find(c=>c.id===e.targetId)?.owner)captures.set(e.targetId,b.gameMs-created);
      if(e.type==='arrival'&&e.reason==='enemy'||e.type==='garrison-loss'&&(e.amount??0)>0){
        const age=b.gameMs-created;
        if(age<HIT_MS&&b.camps.find(c=>c.id===e.targetId)?.owner===owner)impacts.set(e.targetId,age);
      }
    }
    const fieldShake=this.crossScreen.shake(b.gameMs,quiet);
    const actors:{depth:number;draw:()=>void}[]=[];
    for(const camp of b.camps){
      const p=this.point(camp),active=camp.id===this.selected||camp.id===this.gesture?.source;
      if(active)drawCitySelection(this.ctx,p);
      const visual=this.campVisual(camp);
      const reduced=!!s.profile?.settings.reducedMotion;
      const upgradeAge=upgrades.get(camp.id);
      if(upgradeAge!==undefined)upgradeAccent(this.ctx,p,camp.tier,k,upgradeAge,reduced);
      if(camp.owner==='P'&&!crowded){
        const incoming=b.armies.filter(a=>a.targetId===camp.id&&a.faction!==camp.owner&&a.remainingCount>0)
          .sort((a,z)=>a.arrivalAtMs-z.arrivalAtMs)[0];
        if(incoming)drawIncomingFront(this.ctx,p,this.point(incoming.from),incoming.arrivalAtMs-b.gameMs,b.gameMs,reduced);
      }
      const age=captures.get(camp.id)??-1,hitAge=impacts.get(camp.id);
      const scale=age>=0&&age<200?captureScale(age,reduced||crowded):hitScale(hitAge,reduced||crowded);
      if(camp.id===alert.campId)drawThreatRing(this.ctx,p,b.gameMs,reduced,alert.emphasized);
      if(age>=0&&camp.owner&&!crowded)drawCaptureWave(this.ctx,p,camp.owner,age,reduced);
      actors.push({depth:visual.feet,draw:()=>{
        this.ctx.save();if(this.card&&!validCities.has(camp.id))this.ctx.globalAlpha*=.7;
        if(fieldShake)this.ctx.translate(fieldShake,fieldShake*.5);
        const shake=hitAge===undefined?0:impactFrame(1,hitAge,reduced||crowded)?.offsetX??0;
        // Keep the touch-size floor in campVisual, but fit the painted city to the board
        // on very short screens. Scale around its feet so roads and labels stay put.
        const {feet,fit}=visual;
        this.ctx.translate(p.x+shake,feet);this.ctx.scale(fit*scale,fit*(age>=0&&age<200?2-scale:scale));this.ctx.translate(-p.x,-feet);
        const aim=towerAims.get(camp.id);
        drawFieldCity(this.ctx,p.x,visual.y,visual.size,camp,b.ruleRevision==='1.8',b.gameMs,reduced||crowded,aim);
        const pulse=badges.get(camp.id)!.pulse;
        if(pulse?.kind==='grain'){
          const prop=CITY_FITTINGS[camp.tier].grain;
          const center={x:p.x+prop.x*visual.scale,y:visual.y+prop.y*visual.scale};
          drawCityAbilityPulse(this.ctx,center,'grain',b.gameMs-pulse.at,reduced||crowded,visual.scale);
        }
        const flash=upgradeAge===undefined?0:(camp.tier===3?.82:.58)*Math.max(0,1-upgradeAge/200);
        if((hitAge!==undefined||flash>0)&&!reduced&&!crowded){
          this.ctx.save();this.ctx.globalCompositeOperation='screen';this.ctx.globalAlpha*=hitAge===undefined?flash:.86*(1-hitAge/HIT_MS);
          drawFieldCity(this.ctx,p.x,visual.y,visual.size,camp,b.ruleRevision==='1.8',b.gameMs,reduced,aim);
          if(hitAge!==undefined)drawHitLight(this.ctx,p.x,visual.y,visual.size);
          this.ctx.restore();
        }
        this.ctx.restore();
      }});
    }
    for(const ghost of this.retreats.frames(b.gameMs)){
      const p=this.point(ghost.position);this.ctx.save();this.ctx.globalAlpha=ghost.alpha;
      marchingSoldier(this.ctx,p.x,p.y,ghost.troopType,ghost.faction);flag(this.ctx,p.x-6,p.y-19,4,ghost.faction);this.ctx.restore();
    }
    for(const {army:a,point:p,march,angle,formation} of moving){
      this.ctx.save();
      const walked=distance(a.from,armyPosition(a,b.gameMs)),phase=[...a.id].reduce((n,c)=>(n*31+c.charCodeAt(0))%997,0)/997;
      if(a.inspired&&animateMarch&&trailSlots>0){
        drawCityAbilityPulse(this.ctx,p,'drum',(b.gameMs-a.departedAtMs)%1200,false,.68);
        trailSlots--;
      }
      const cost=march?6:3,showTrail=animateMarch&&trailSlots>=cost;
      if(showTrail)trailSlots-=cost;
      marchTrail(this.ctx,p,angle,a.faction,b.gameMs,quiet,!showTrail,march,!guidedRoutes.has(`${a.faction}:${a.sourceId}:${a.targetId}`));
      const skin=s.profile?.cosmetics?.skin??'iron';
      if(a.faction==='P'&&skin!=='iron'&&trailSlots>=4){
        drawCosmeticTrail(this.ctx,p.x,p.y,angle,skin,b.gameMs,quiet);trailSlots-=4;
      }
      for(const [i,member]of formation.map((member,i)=>[i,member] as const).sort((a,z)=>a[1].point.y-z[1].point.y)){
        actors.push({depth:member.point.y+4,draw:()=>{
        this.ctx.save();
        const color=factionColor(a.faction),radius=(a.troopType==='cavalry'?9:7)*member.scale;
        this.ctx.beginPath();this.ctx.ellipse(member.point.x,member.point.y+5*member.scale,radius,2.5*member.scale,0,0,Math.PI*2);
        this.ctx.fillStyle=color+'88';this.ctx.fill();
        this.ctx.strokeStyle='#21170EB3';this.ctx.lineWidth=2.2;this.ctx.stroke();
        this.ctx.strokeStyle=color;this.ctx.lineWidth=1.2;this.ctx.stroke();
        marchingSoldier(this.ctx,member.point.x,member.point.y,a.troopType,a.faction,member.scale,animateMarch?Math.sin(walked/2.75+phase*6.28+i)*.8:0,i===0?bowLifts.get(a.id)??0:0,Math.cos(angle)<-.1?-1:1,infantryDistanceFrame(walked,i,animateMarch,phase));
        this.ctx.restore();
        }});
      }
      this.ctx.restore();
    }
    // An active trap stays on the ground under passing troops. Selection rings stay on top.
    const groundAmbush=spaced&&this.card!=='ambush';
    if(groundAmbush&&b.ambushes?.length)this.drawAmbushes();
    for(const actor of actors.sort((a,z)=>a.depth-z.depth))actor.draw();
    for(const camp of b.camps){
      const p=this.point(camp);
      drawTacticWindow(this.ctx,p,camp,b.gameMs,quiet,fxScale,feintDuration(b));
      // Smoke and embers belong to the strategy pool. Show the painted order at the stores.
      drawCampActivity(this.ctx,p,camp,b.gameMs,Math.min(1.15,k),quiet,crowded||camp.feintUntil>b.gameMs,camp.garrison<campCapacity(camp,factionOf(b,camp.owner)));
    }
    for(const {event:e,created}of this.effects){
      if(e.type!=='army-loss'||created>b.gameMs||b.gameMs-created>=300)continue;
      const a=b.armies.find(a=>a.id===e.targetId);if(!a)continue;
      const p=this.point(armyPosition(a,b.gameMs));soldierHit(this.ctx,p.x,p.y,a.troopType,a.faction,b.gameMs-created,!!s.profile?.settings.reducedMotion||crowded);
    }
    this.drawCombatAccents(accents);
    this.particles.draw(this.ctx,b,this.board.x,this.board.y,k,!!s.profile?.settings.reducedMotion||crowded);
    for(const camp of b.camps){
      const age=captures.get(camp.id);
      if(age!==undefined&&camp.owner&&!crowded)drawCaptureGlow(this.ctx,this.point(camp),camp.owner,age,quiet);
    }
    if(!groundAmbush&&(this.card==='ambush'||b.ambushes?.length))this.drawAmbushes();
    if(this.card==='recall')for(const {army:a,point} of moving)if(!recallReason(b,a.id,'P')){
      // drawStrategyTarget normally lifts the ring by five pixels above a city's foot.
      const target=spaced?{x:point.x,y:point.y+5}:point;
      drawStrategyTarget(this.ctx,target,b.gameMs,quiet,spaced?Math.min(.6,.4*k):.6);
    }
    this.crossScreen.drawProjectiles(this.ctx,b,this.board.x,this.board.y,k,w,top+104,h-bottom-footer,!!s.profile?.settings.reducedMotion);
    this.strategyFeedback.draw(this.ctx,b,this.board.x,this.board.y,k,w,h-bottom-footer+1-fieldOrderLift(h,top,bottom),!!s.profile?.settings.reducedMotion,top+104);
    // A rear rank walking past the leader must not cover the drum or march cue.
    for(const {army:a,anchor,march,unitScale,feetOffset} of moving){
      if(!crowded){
        this.ctx.save();
        this.ctx.translate(anchor.x*(1-unitScale),anchor.y*(1-unitScale)+feetOffset);
        this.ctx.scale(unitScale,unitScale);
        drawArmyScale(this.ctx,anchor,a.remainingCount,a.faction,!!a.inspired,march,b.gameMs,quiet,a.faction==='P'?s.profile?.cosmetics?.banner:undefined);
        this.ctx.restore();
      }
      else if(!labels.has(a.id))flag(this.ctx,anchor.x-6,anchor.y-19,4,a.faction);
    }
    for(const camp of b.camps){
      const p=this.point(camp),active=camp.id===this.selected||camp.id===this.gesture?.source;
      const owner=camp.owner?factionOf(b,camp.owner):undefined,reduced=!!s.profile?.settings.reducedMotion;
      const badge=badges.get(camp.id)!;
      const {pulse}=badge;
      if(pulse&&pulse.kind!=='grain')drawCityAbilityPulse(this.ctx,p,pulse.kind,b.gameMs-pulse.at,reduced||crowded,fxScale);
      drawCityPlaque(this.ctx,badge,camp,campCapacity(camp,owner),b.gameMs,reduced,active,upgradeTargets.has(camp.id));
      const items=statuses.get(camp.id)!;
      for(const item of items){
        this.ctx.font='600 11px sans-serif';
        cardSymbol(this.ctx,item.x-this.ctx.measureText(item.value).width/2-1,item.y,4.5,item.symbol);
        this.fieldText(item.value,item.x+5,item.y,11,'#D6C5A4');
      }
      if(camp.owner==='P'&&camp.id===alert.campId){
        const threat=b.armies.some(a=>a.targetId===camp.id&&a.faction!==camp.owner);
        if(threat)this.fieldText(owned===1?'末城受袭':'大军压境',p.x,p.y+(items.length?69:53),11,'#FF9473');
      }
    }
    const departures=this.drawEffects(bounds,[...obstacles,...labels.values(),...moving.map(({point:p})=>({x:p.x-10,y:p.y-22,w:20,h:32}))],accents);
    for(const camp of b.camps){const departure=departures.get(camp.id);if(departure&&camp.owner){const p=this.point(camp);departureAccent(this.ctx,p.x,p.y,this.point(departure.target),camp.owner,departure.age*160/450);}}
    for(const {army:a,anchor}of moving){const r=labels.get(a.id);if(!r)continue;
      const hit=this.effects.filter(({event:e,created})=>e.type==='army-loss'&&e.reason!=='barrage'&&e.reason!=='ambush'&&e.targetId===a.id&&created<=b.gameMs&&b.gameMs-created<300).reduce((n,{event:e})=>n+(e.amount??0),0);
      drawArmyPennant(this.ctx,r,anchor,a.faction,a.remainingCount,hit,!!a.inspired);
      if(hit)this.text(`−${hit}`,r.x+r.w/2,r.y>=bounds.y+18?r.y-8:r.y+r.h+9,12,COLORS.enemy1,700,'center');
    }
    if(!interactive){this.nightPanel=nightPanel;return;}
    for(const [campId,r]of upgradeTargets){
      const camp=b.camps.find(c=>c.id===campId)!,id=`upgrade-camp-${campId}`;
      const tier=camp.tier,matchId=b.id;
      drawUpgradeArrow(this.ctx,r.arrow,b.gameMs,!!s.profile?.settings.reducedMotion,g?.region?.id===id);
      const {cost}=upgradeRule(b,camp,factionOf(b,camp.owner));
      this.regions.push({id,label:`轻点金箭头或军徽升级${this.campName(camp)}，消耗 ${cost} 兵`,...r,run:()=>this.commitUpgrade(campId,tier,matchId)});
    }
    if(!this.card&&!g?.drag)for(const camp of b.camps){if(!camp.ability)continue;
      const badge=badges.get(camp.id)!,visual=this.campVisual(camp),scale=visual.scale*visual.fit;
      const prop=CITY_FITTINGS[camp.tier][camp.ability],side=22*badge.scale;
      // Target the left section of the fence, keeping the gate and upgrade action clear.
      const cx=this.point(camp).x+(prop.x-(camp.ability==='wood'?prop.size*.2:0))*scale;
      const cy=visual.feet+(prop.y-22)*scale;
      const x=Math.max(0,Math.min(w-side,cx-side/2)),y=Math.min(cy-side/2,badge.y-16-side);
      this.regions.push({id:`ability-${camp.id}`,label:`查看${this.campName(camp)}，${CITY_ABILITIES[camp.ability].name}${camp.feintUntil>b.gameMs?'压制中':''}`,x,y,w:side,h:side,run:()=>this.showCityHint(camp.id)});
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
    if(!preview&&MAPS[b.mapId].tutorial){this.ctx.fillStyle='#D7C5A1F2';this.ctx.fillRect(0,fy,w,footer+bottom);}
    else drawFieldOrderRack(this.ctx,w,fy-lift,h);
    if(preview){
      if(!MAPS[b.mapId].tutorial)this.battleCards(fy,false);
      const digits=(preview.normalMs/1000).toFixed(2)===(preview.travelMs/1000).toFixed(2)?3:2;
      const eta=this.card==='march'?`普通 ${(preview.normalMs/1000).toFixed(digits)} → 急行 ${(preview.travelMs/1000).toFixed(digits)} 秒`:`行军：${(preview.travelMs/1000).toFixed(1)} 秒`;
      const relayGuidance=!!via||!!g?.relayCandidate;
      const heading=preview.valid?`${this.campName(source!)}出征 ${preview.sent} / 留守 ${preview.retained}${relayGuidance?(via?' · 中转已选':' · 转接蓄力'):'（拖回取消）'}`:`${this.campName(source!)}出征 ${preview.sent}（留守 ${preview.retained}）`;
      const note=preview.valid?(via?(target?.id===via.id?'中转已选，继续划向邻城；此处松手仅援兵':relayValid?'松手设续派：到达后另派半数；从中转城拖兵可覆盖':'移到中转城的邻城；此处松手取消'):g?.relayCandidate?'正在蓄力转接，金环满后继续划向下一城':''):preview.reason;
      const incoming=target?incomingSummary(b,target):null;
      const volley=preview.valid&&preview.volleyDamage!==null?(b.engagementVersion===1?`齐射基础 ${preview.volleyDamage} 兵 · 铁卫与城防可减伤`:`齐射按本队人数取整 · 当前预计 ${preview.volleyDamage} 兵`):'';
      const charge=preview.chargeBonus===null?'':`突击敌城 · 按当前兵力追加 ${preview.chargeBonus} 点（减伤前）`;
      const detail=[volley,charge].filter(Boolean).flatMap(t=>this.lines(t,w-56,11));
      const lines=relayGuidance?[heading]:[...this.lines(heading,w-56,14),...(note?this.lines(note,w-56,12):[]),...detail];
      const height=relayGuidance?26:lines.length*19+16,y=relayGuidance?top+82:fy-lift-height-10;
      this.box(16,y,w-32,height,'rgba(20,18,14,0.85)',4,'#B99A60');
      this.ctx.strokeStyle='#D6B878';this.ctx.lineWidth=1;for(const x of [20,w-20]){this.ctx.beginPath();this.ctx.moveTo(x,y+5);this.ctx.lineTo(x,y+height-5);this.ctx.stroke();}
      lines.forEach((line,i)=>this.text(line,28,y+(relayGuidance?13:16)+i*19,relayGuidance&&w<340?10:!relayGuidance&&i>=lines.length-detail.length?11:14,i===0?'#FFF1CF':preview.valid?'#E4D6B9':'#FFB199',i===0?650:400));
      if(preview.valid&&target){
        const c=this.ctx,threat=preview.towerIds.map(id=>weaponOf(b,b.camps.find(c=>c.id===id)!));
        const danger=threat.includes('stone')?'stone':threat.includes('fire')?'fire':threat[0];
        const warnings=[danger?`当心${CITY_ABILITIES[danger].name}`:'',incoming?`另有${incoming.faction==='P'?'援军':'敌军'} ${(incoming.etaMs/1000).toFixed(1)}秒到`:''].filter(Boolean).join(' · ');
        const relayNote=via?(target.id===via.id?'继续划向邻城；此处松手仅援兵':relayValid?'松手续派 · 抵达后再派半数':'移到中转邻城；此处松手取消'):g?.relayCandidate?'金环满后，继续划向下一城':'';
        const relayLines=w<340&&relayGuidance?(via?(relayValid?['松手设续派','抵达后再派半数']:target.id===via.id?['继续划向邻城','此处松手仅援兵']:['移到中转邻城','此处松手取消']):['金环满后','继续划向下一城']):relayNote?[relayNote]:[];
        const targetLines=[this.card==='march'?eta:`到达 ${(preview.travelMs/1000).toFixed(1)} 秒`,...relayLines,...(warnings?[warnings]:[])];
        c.save();c.font='600 14px sans-serif';
        const from=this.point(source!),to=this.point(previewTarget!);
        const anchor={x:(from.x+to.x)/2,y:(from.y+to.y)/2};
        const protectedBadges=b.camps.map(camp=>{const a=badges.get(camp.id)!;return {x:a.left-4,y:a.y-35,w:a.right-a.left+30,h:51};});
        const bubbleTop=relayGuidance?top+112:top+68,bubbleBottom=relayGuidance?fy-lift-10:y-8;
        const width=Math.min(w-16,Math.max(...targetLines.map(line=>c.measureText(line).width))+8),boxHeight=targetLines.length*18+2;
        const vertical=Math.abs(to.y-from.y)>Math.abs(to.x-from.x);
        const alongX=vertical?width/2+12:0,alongY=vertical?0:boxHeight/2+12;
        const options=[1,-1].map(side=>({x:anchor.x-width/2+side*alongX,y:anchor.y-boxHeight/2-side*alongY,w:width,h:boxHeight}));
        const near=options.find(r=>r.x>=8&&r.x+width<=w-8&&r.y>=bubbleTop&&r.y+boxHeight<=bubbleBottom&&!obstacles.some(o=>r.x+width>o.x&&r.x<o.x+o.w&&r.y+boxHeight>o.y&&r.y<o.y+o.h));
        const bubble=near??placeCampPopover(anchor,{x:8,y:bubbleTop,w:w-16,h:Math.max(28,bubbleBottom-bubbleTop)},protectedBadges,{w:width,h:boxHeight},protectedBadges);
        targetLines.forEach((line,i)=>this.fieldText(line,bubble.x+bubble.w/2,bubble.y+10+i*18,14,line.includes('当心')?'#FFAA76':i?'#FFE4B2':'#FFF3C9'));
        c.restore();
      }
    }else if(this.card){
      const hintY=this.cardHintY;
      const target=g&&(!g.region||g.drag)?this.campAt(g.point.x,g.point.y):null;
      this.box(8,hintY,w-16,36,hintY<top+82?'#211D18':'#211D18E6',3,'#B99A60');
      this.regions.push({id:'card-hint',label:'用策提示',x:8,y:hintY,w:w-16,h:36,run:()=>{}});
      if(g?.drag&&g.region?.id===`card-${this.card}`)drawStrategyIllustration(this.ctx,g.point.x-18,g.point.y-44,36,32,this.card);
      const hint=this.card==='recall'?b.tuningVersion?`点亮圈内己军 · 最高 ${RECALL.multiplier} 倍速回援，上限 ${RECALL.speedLimit}`:'点或拖到亮圈内己军 · 原路回援'
        :this.card==='ambush'?b.tuningVersion?`路中设伏 ${AMBUSH.durationMs/1000} 秒，减速 ${AMBUSH.slowPercent}%\n首队折兵 ${AMBUSH.burstPercent}%（最多 ${AMBUSH.maximum} 兵）`:`点或拖到道路中段 · 设伏 ${ambushDuration(b)/1000} 秒`
        :this.card==='march'?b.tuningVersion?`从己城拖兵 · 最高 ${MARCH.multiplier} 倍速，突击敌城 +${MARCH.chargePercent}%（最多 +${MARCH.maximum}）`:'已选急行强袭 · 从己城拖兵，下一队加速'
        :target?cardTargetPreview(b,this.card,target).message
        :this.card==='feint'?b.tuningVersion?`点敌营 · 压制 ${FEINT.durationMs/1000} 秒，每秒损失 ${FEINT.burnPerSecond} 兵`:`点或拖到敌营 · 火攻压制 ${feintDuration(b)/1000} 秒`
        :this.card==='mobilize'?`点或拖到己营 · ${mobilizeRule(b).durationMs/1000} 秒最多征 ${mobilizeRule(b).budget} 兵`
        :this.card==='barrage'?'点或拖到相邻敌营 · 箭雨打击'
        :this.card==='rampart'?`点或拖到己营 · 铁壁减伤 ${RAMPART.durationMs/1000} 秒`
        :`点或拖到己营 · 最多补 ${SUPPLY_CAP[b.ruleRevision]} 兵`;
      const hintLines=this.lines(hint,w-84,12).slice(0,2);
      hintLines.forEach((line,i)=>this.text(line,20,hintY+(hintLines.length===1?18:10+i*16),12,'#E4D6B9',550));
      this.iconButton('cancel-card','取消',w-56,hintY-4,44,'close',()=>this.cancel());
      this.battleCards(fy);
    }else if(MAPS[b.mapId].tutorial){
      const cue=firstLessonCue(b);
      const upgradeCue=b.mapId==='L02'&&!selected?b.camps.find(c=>c.tier===1&&upgradeTargets.has(c.id)):null;
      const hint=cue?.message??(upgradeCue?`已达 ${upgradeRule(b,upgradeCue,factionOf(b,'P')).threshold} 兵，${UPGRADE_TIP}`:s.temporary?'临时练兵 · 无奖励':MAPS[b.mapId].description);
      this.paragraph(hint,20,fy+19,w-40,13,COLORS.ink,20);
    }else{
      this.battleCards(fy);
      // A short opening cue uses the spare strip above the orders, never a persistent panel.
      if(b.gameMs<4500&&!selected&&(!spaced||badgeBottom+2<=cueTop)){
        const cueHeight=Math.min(23,fy-lift-cueTop-2);
        this.box(24,cueTop,w-48,cueHeight,'#211D18DB',3);
        this.text('拖动己城派兵 · 轻点金箭头升级',w/2,cueTop+cueHeight/2,11,'#FFF1D4',500,'center');
      }
    }
      if(selected&&!this.card&&!g?.drag&&!this.campDetailsOpen)this.campSummary(selected,fy);
    this.decisiveAtmosphere.draw(this.ctx,b,w,h,top,!!s.profile?.settings.reducedMotion);
    this.crossScreen.drawEdges(this.ctx,b,w,h,quiet);
    this.nightPanel=nightPanel;
  }
  private battleCards(fy:number,interactive=true):void{
      const first=this.regions.length;
      const s=this.session,b=s.match!.battle,w=this.viewport.width,inv=factionOf(b,'P')!.inventory,bw=(w-40)/4,lift=fieldOrderLift(this.viewport.height,this.viewport.top,this.viewport.bottom);
      if(b.ruleRevision==='1.8'||b.ruleRevision==='1.7'){
        const compact=b.ruleRevision==='1.8',actor=factionOf(b,'P')!,ids=compact?equippedOrders(b,actor):actor.orders!.loadout;
        const c=this.ctx,cw=compact?(w-16)/6:(w-36)/2,height=54+lift,reduced=!!s.profile?.settings.reducedMotion;
        for(const [i,id]of ids.entries()){
          const x=compact?8+i*cw:14+i*(cw+8),y=this.orderY(id,fy+1-lift);
          const left=cooldownLeft(b,actor,id),ready=orderReady(b,actor,id),seconds=Math.ceil(left/1000);
          const pressed=this.gesture?.region?.id===`card-${id}`&&!this.gesture.drag,top=y+(pressed&&!reduced?2:0);
          const layout=compact?'compact':'wide',cx=x+cw/2;
          drawOrderCard(c,x,y,cw,height,id,this.card===id,pressed,!compact||ready,reduced,layout);
          if(compact){
            this.text(CARDS[id].short,cx,top+13,cw<54?12:14,ready?'#FFF3D2':'#EBE3D6',700,'center',true);
            this.dimOtherOrder(id,x,top,cw,height);
          }
          drawOrderCooldown(c,x,top,cw,height,left,tacticCooldown(b,id),actor.orders?.readyAt[id]??0,b.gameMs,reduced,layout);
          if(compact){
            this.strategyFeedback.drawSlot(c,id,b.gameMs,x,top,cw,height,reduced);
          }else{
            const tx=x+cw*.68;
            this.text(CARDS[id].short,tx,top+(ready?height*.34:14),17,'#FFF3D2',700,'center',true);
            if(ready)this.text(TACTICS[id].role,tx,top+height*.68,12,'#F4E0B7',500,'center');
            if(left>0){
              const text=`${seconds} 秒`,cy=cooldownCenter(top,height);
              c.save();c.font=`700 ${cw<54?13:16}px sans-serif`;c.textBaseline='middle';c.textAlign='center';
              c.strokeStyle='#110D0B';c.lineJoin='round';c.lineWidth=3.5;c.strokeText(text,cx,cy);
              c.fillStyle='#FFFAE9';c.fillText(text,cx,cy);c.restore();
            }
            this.dimOtherOrder(id,x,top,cw,height);
          }
          if(interactive)this.regions.push({id:`card-${id}`,label:`${CARDS[id].name}，${ready?'可施策':`冷却 ${seconds} 秒`}`,x,y,w:cw,h:height,run:()=>{
            this.lastCityTap=null;
            const live=s.match!.battle;
            if(!orderReady(live,factionOf(live,'P')!,id)){this.card=null;this.notify('策略正在冷却');return;}
            this.selected=null;this.inputVersion++;this.card=this.card===id?null:id;
          }});
        }
        return;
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
  private campName(camp:Camp):string{
    return camp.type==='fort'&&this.session.match!.battle.ruleRevision==='1.8'?'铁卫营':CAMP_CONFIG[camp.type].name;
  }
  private campRate(camp:Camp,capacity:number):number{
    const b=this.session.match!.battle,rate=asNumber(productionRate(b,camp,factionOf(b,camp.owner),b.gameMs));
    if(!rate)return 0;
    const recruiting=camp.mobilizeUntil>b.gameMs&&asNumber(camp.bonusBudget)>0;
    if(b.ruleRevision==='1.8'){
      const bonus=recruiting&&camp.garrison<mobilizeCapacity(capacity)?mobilizeRule(b).perSecond!:0;
      return (camp.garrison<capacity?rate:0)+bonus;
    }
    return camp.garrison>=capacity?0:rate+(recruiting?(mobilizeRule(b).perSecond??rate):0);
  }
  private campSummary(camp:Camp,_y:number):void{
    const battle=this.session.match!.battle,modern=battle.ruleRevision==='1.8',ready=this.campUpgradeReady(camp);
    if(modern||ready){
      if(!ready&&this.now>=this.cityHintUntil)return;
      const {width:w,top}=this.viewport,y=top+82,compact=w<340;
      const relay=battle.armies.some(a=>a.faction==='P'&&a.relayTargetId&&(a.sourceId===camp.id||a.targetId===camp.id));
      const actionWidth=ready?(compact?88:106):0,secondaryWidth=relay?76:!modern?44:compact?46:56;
      const secondaryX=w-16-secondaryWidth-actionWidth-(ready?5:0),textWidth=secondaryX-26;
      let heading:string,detail:string;
      if(relay){
        heading='已设续派';detail='到达后另派半数';
      }else if(!modern){
        const capacity=campCapacity(camp,factionOf(battle,camp.owner));
        heading=`产兵 ${this.campRate(camp,capacity).toFixed(2)} 兵/秒`;
        detail=`容量 ${capacity} · ${CAMP_CONFIG[camp.type].troopName}`;
      }else{
        const kind=camp.ability,weapon=weaponOf(battle,camp);
        heading=`${this.campName(camp)}${kind?' · '+CITY_ABILITIES[kind].name:''}${isStrategicCity(battle,camp)&&!compact?' · 重城':''}`;
        if(camp.feintUntil>battle.gameMs)detail='火攻压制中';
        else if(weapon)detail=`射程 ${weaponRange(weapon)} · ${weapon==='tower'?'持续射击':weapon==='fire'?'范围灼烧':'集中打击'}`;
        else if(kind==='grain')detail=`自然产兵 ×${1+GRAIN_PERCENT/100}`;
        else if(ready&&kind==='wood')detail='拒马木垒保护驻军';
        else if(ready&&kind==='drum')detail='擂鼓出征，攻城增伤';
        else detail=kind?CITY_ABILITIES[kind].description:'普通城池';
      }
      const lines=this.lines(detail,textWidth,11);
      const height=Math.max(50,30+lines.length*15),buttonY=y+(height-44)/2;
      this.box(12,y,w-24,height,'#25251EEB',4,'#B99A6099');
      this.text(heading,22,y+15,Math.min(compact?12:14,textWidth/heading.length),'#FFF1CC',700);
      lines.forEach((line,i)=>this.text(line,22,y+34+i*15,11,'#E3D3B2',500));
      if(relay)this.button('cancel-relay','取消续派',secondaryX,buttonY,secondaryWidth,44,()=>{this.lastCityTap=null;void this.session.action({kind:'cancel-relay',targetId:camp.id});},'secondary');
      else if(modern)this.button('open-camp-details','详情',secondaryX,buttonY,secondaryWidth,44,()=>{this.campDetailsOpen=true;},'quiet');
      else{
        this.regions.push({id:'camp-surface',label:'城池军情',x:12,y,w:secondaryX+secondaryWidth-12,h:height,run:()=>{this.campDetailsOpen=true;}});
        this.button('close-camp','收起',secondaryX,buttonY,secondaryWidth,44,()=>{this.selected=null;},'quiet');
      }
      if(ready)this.upgradeButton(camp,w-16-actionWidth,buttonY,actionWidth,44);
      return;
    }
    const {width:w,height:h,top:inset,bottom}=this.viewport,b=this.session.match!.battle,point=this.point(camp);
    const bounds={x:8,y:inset+66,w:w-16,h:h-bottom-72-inset-70};
    const obstacles=b.camps.filter(c=>c.id!==camp.id).map(c=>{const p=this.point(c);return{x:p.x-29,y:p.y-32,w:58,h:68};});
    const relayPending=b.armies.some(a=>a.relayTargetId&&(a.sourceId===camp.id||a.targetId===camp.id));
    const shortcuts=this.regions.filter(r=>r.id.startsWith('upgrade-camp-')).flatMap(r=>r.hint?[r,r.hint]:[r]);
    obstacles.push(...shortcuts);
    const panel=placeCampPopover(point,bounds,obstacles,{w:Math.min(160,w-32),h:64+(relayPending?44:0)},shortcuts);
    if(panel.x<point.x+34&&panel.x+panel.w>point.x-34&&panel.y<point.y+34&&panel.y+panel.h>point.y-34)return;
    const {x,y,w:pw,h:ph}=panel;
    this.box(x,y,pw,ph,'#EFE3C8F2',3);
    this.ctx.strokeStyle='#A79C7B80';this.ctx.lineWidth=.7;this.ctx.beginPath();this.ctx.moveTo(x+9,y+ph-1);this.ctx.lineTo(x+pw-9,y+ph-1);this.ctx.stroke();
    this.regions.push({id:'camp-surface',label:'城池军情',...panel,run:()=>{this.campDetailsOpen=true;}});
    const owner=factionOf(b,camp.owner),capacity=campCapacity(camp,owner);
    const rate=this.campRate(camp,capacity);
    this.text(`产兵 ${rate.toFixed(2)} 兵/秒`,x+10,y+21,12,COLORS.ink);
    this.text(isStrategicCity(b,camp)?`重城产兵翻倍 · 容量 ${capacity}`:`容量 ${capacity} · ${CAMP_CONFIG[camp.type].troopName}`,x+10,y+46,12,COLORS.muted);
    if(relayPending)this.button('cancel-relay','取消此城续派',x+4,y+ph-44,pw-8,44,()=>{void this.session.action({kind:'cancel-relay',targetId:camp.id});},'quiet');
    drawMobileIcon(this.ctx,x+pw-19,y+21,12,'close',COLORS.muted);
    this.regions.push({id:'close-camp',label:'收起',x:x+pw-44,y,w:44,h:44,run:()=>{this.selected=null;}});
  }
  private upgradeFace({x,y,w,h}:Rect,label:string,enabled:boolean,pressed:boolean):void{
    drawAncientPanelControl(this.ctx,x,y,w,h,pressed);
    const size=!enabled?13:w<100?14:w<140?16:18;
    this.text(label,x+w/2,y+h/2,size,enabled?'#FFE5A0':'#E7D6B4',700,'center');
  }
  private upgradeButton(camp:Camp,x:number,y:number,w:number,h:number):void{
    if(camp.tier===3||camp.owner!=='P')return;
    const b=this.session.match!.battle,tier=camp.tier,matchId=b.id;
    const u=upgradeRule(b,camp,factionOf(b,camp.owner)),ready=this.campUpgradeReady(camp);
    const label=this.upgradePending?'升级中…':b.awaitingFirstDispatch?'首次出征后可升级':!ready?`还差 ${u.threshold-camp.garrison} 兵 · 升级消耗 ${u.cost} 兵`:`升级 -${u.cost} 兵`;
    const enabled=ready&&!this.upgradePending&&!this.session.busy&&b.status==='running';
    const pressed=this.gesture?.region?.id==='upgrade'&&!this.gesture.drag;
    this.upgradeFace({x,y,w,h},label,enabled,pressed);
    this.regions.push({id:'upgrade',label,x,y,w,h,run:()=>{if(enabled)this.commitUpgrade(camp.id,tier,matchId);}});
  }
  private commitUpgrade(campId:string,tier:number,expectedMatchId:string):void{
      if(tier!==1&&tier!==2)return;
      const s=this.session,current=s.match?.battle.camps.find(c=>c.id===campId);
      if(s.match?.battle.id!==expectedMatchId||s.match.battle.awaitingFirstDispatch||this.card)return;
      if(this.upgradePending||s.busy||s.page!=='battle'||!current||current.owner!=='P'||current.tier!==tier||s.match?.battle.status!=='running')return;
      const u=upgradeRule(s.match.battle,current,factionOf(s.match.battle,current.owner));
      if(current.garrison<u.threshold){this.notify(`还差 ${u.threshold-current.garrison} 兵，驻军达到 ${u.threshold} 可升级`);return;}
      const matchId=s.match.battle.id,version=this.inputVersion;this.upgradePending=true;
      void s.action({kind:'upgrade',targetId:campId}).then(ok=>{
        if(ok&&s.page==='battle'&&s.match?.battle.id===matchId){
          if(version===this.inputVersion&&this.selected===campId){this.selected=null;this.campDetailsOpen=false;}
        }
      }).finally(()=>{this.upgradePending=false;});
  }
  private campDetailCard():void{
    const s=this.session,b=s.match!.battle,camp=b.camps.find(c=>c.id===this.selected);
    if(!camp){this.campDetailsOpen=false;return;}
    let allies=0,enemies=0;
    for(const a of b.armies)if(a.targetId===camp.id){if(a.faction===camp.owner)allies+=a.remainingCount;else enemies+=a.remainingCount;}
    const incoming=[allies?`友军 ${count(allies)}`:'',enemies?`敌军 ${count(enemies)}`:''].filter(Boolean).join(' · ');
    const {width:w,height:h,top,bottom}=this.viewport,pw=Math.min(320,w-24);
    const kind=camp.ability??weaponOf(b,camp),suppressed=camp.feintUntil>b.gameMs;
    const notes=kind&&kind!=='grain'&&!suppressed?this.lines(CITY_ABILITIES[kind].description,pw-28,11):[];
    if(b.engagementVersion===1&&camp.type==='fort'){
      const protection=kind==='wood'&&!suppressed?'，与拒马木垒取较高值':'';
      notes.push(`${camp.owner?'铁卫':'占领后铁卫'}减伤 ${ENGAGEMENT_V1.guardReductionPercent}%${protection}`);
    }
    const ph=230+notes.length*16+(incoming?22:0);
    const x=(w-pw)/2,y=Math.max(top+82,Math.min(top+130,h-bottom-ph-76)),left=x+14,right=x+pw-14;
    const close=()=>{this.campDetailsOpen=false;this.selected=null;};
    this.regions=[{id:'camp-dismiss',label:'关闭营地详情',x:0,y:top,w,h:h-top-bottom,run:close},{id:'camp-detail-surface',label:'营地详情',x,y,w:pw,h:ph,run:()=>{}}];
    const previousNight=this.nightPanel;this.nightPanel=true;
    this.box(x,y,pw,ph,'#211E19E8',4,'#C2A36A');
    this.text(this.campName(camp),left,y+24,17,'#FFF0CF',700);
    this.text(`${camp.tier} 级`,left+62,y+24,13,'#ECD3A0',600);
    this.text(factionName(camp.owner),x+pw-46,y+24,pw<300?10:12,'#ECD3A0',500,'right');
    this.text('×',x+pw-23,y+23,24,'#F4E3BD',500,'center');
    this.regions.push({id:'close-camp',label:'关闭营地详情',x:x+pw-48,y,w:48,h:44,run:close});
    const owner=factionOf(b,camp.owner),capacity=campCapacity(camp,owner);
    const rate=this.campRate(camp,capacity),bar=right-left,filled=bar*Math.min(1,camp.garrison/capacity);
    this.text('驻军 / 容量',left,y+54,13,'#DCCCAA',550);
    this.text(`${camp.garrison} / ${capacity}`,right,y+54,17,'#FFF5D8',700,'right');
    this.box(left,y+70,bar,8,'#0E0B09B8',4,'#AC926C66');
    if(filled>0)this.box(left,y+70,filled,8,factionColor(camp.owner),4);
    const col=(bar-8)/2,mid=left+col/2,other=right-col/2;
    for(const cx of [mid,other])this.box(cx-col/2,y+92,col,66,'#FFF1CC10',4,'#E5BD703D');
    this.text('产兵速率',mid,y+108,12,'#DCCCAA',500,'center');
    this.text(`${rate.toFixed(2)} 兵/秒`,mid,y+135,16,'#FFF4D3',700,'center');
    this.text('城防能力',other,y+108,12,'#DCCCAA',500,'center');
    const defense=suppressed?'压制中':kind?CITY_ABILITIES[kind].name:'普通城防';
    const defenseSize=Math.min(16,Math.floor((col-(kind?36:8))/defense.length));
    if(kind)drawCityAbilityBadge(this.ctx,{x:other-defense.length*defenseSize/2-3,y:y+135},kind,suppressed);
    this.text(defense,other+(kind?14:0),y+135,defenseSize,'#FFF4D3',700,'center');
    notes.forEach((line,i)=>this.text(line,left,y+173+i*16,11,'#DCCCAA'));
    if(incoming)this.text(`来兵　${incoming}`,left,y+174+notes.length*16,12,'#EDCD8D',550);
    const actionY=y+ph-58;
    if(camp.owner==='P'&&camp.tier!==3&&s.page==='battle')this.upgradeButton(camp,left,actionY,bar,44);
    else{
      const status=camp.tier===3?'已达最高等级':camp.owner==='P'?'继续对战后可升级':'占领后可升级';
      this.box(left,actionY,bar,44,'#15130E88',4,'#856F4B80');
      this.text(status,x+pw/2,actionY+22,14,'#DEC89F',600,'center');
    }
    this.nightPanel=previousNight;
  }
  private effectDuration(e:BattleEvent):number{
    if(e.type==='army-loss'&&e.reason==='ambush')return 700;
    if((this.session.match!.battle.ruleRevision==='1.7'||this.session.match!.battle.ruleRevision==='1.8')&&(e.type==='arrival'||e.type==='capture'))return e.type==='capture'?1100:900;
    if(e.type==='tower-shot'&&(e.ability==='tower'||e.ability==='stone'||e.ability==='fire'))return CITY_HIT_MS[e.ability];
    if(['capture','dispatch','arrival','tower-shot','volley'].includes(e.type))return tacticalDuration(e.type);
    if(e.type==='card'&&(this.session.match!.battle.ruleRevision==='1.7'||this.session.match!.battle.ruleRevision==='1.8'))return tacticImpactDuration(e.reason);
    if(e.type==='card'){
      const b=this.session.match!.battle,target=b.camps.find(c=>c.id===e.targetId);
      const renewed=e.reason==='mobilize'&&(target?.mobilizeUntil??0)>e.atMs+mobilizeRule(b).durationMs
        ||e.reason==='feint'&&(target?.feintUntil??0)>e.atMs+feintDuration(b);
      return renewed?280:600;
    }
    return e.type==='upgrade'?500:160;
  }
  private fieldText(value:string,x:number,y:number,size:number,color:string):void{
    const c=this.ctx;c.save();c.font=`${size===11?600:700} ${size}px sans-serif`;c.textAlign='center';c.textBaseline='middle';
    c.lineJoin='round';c.strokeStyle='#26180FEF';c.lineWidth=3;c.strokeText(value,x,y);c.fillStyle=color;c.fillText(value,x,y);c.restore();
  }
  private activeAccents(budget?:number):Set<number>{
    const b=this.session.match!.battle;
    return selectBattleAccents(this.effects.filter(({event:e,created,owner})=>b.gameMs-created<this.effectDuration(e)&&(!['card','upgrade'].includes(e.type)||b.camps.find(c=>c.id===e.targetId)?.owner===owner)).map(e=>e.event),budget);
  }
  private drawCombatAccents(accents:Set<number>):void{
    const b=this.session.match!.battle,reduced=!!this.session.profile?.settings.reducedMotion,crowded=b.armies.length>40;
    for(const {event:e,created}of this.effects){
      const age=b.gameMs-created;if(age<0||!accents.has(e.id))continue;
      const target=b.camps.find(c=>c.id===e.targetId),source=b.camps.find(c=>c.id===e.sourceId);
      if(e.type==='card'&&(e.reason==='barrage'||e.reason==='feint')){continue;
      }else if(e.type==='tower-shot'&&source&&e.position&&(e.ability==='tower'||e.ability==='stone'||e.ability==='fire')){
        const prop=CITY_FITTINGS[source.tier][e.ability],visual=this.campVisual(source),scale=visual.scale*visual.fit;
        const origin={x:this.point(source).x+prop.x*scale,y:visual.feet+(prop.y-22-prop.size*.22)*scale};
        drawCityWeaponHit(this.ctx,origin,this.point(e.position),e.ability,age,reduced||crowded,this.board.k);
      }else if(target&&e.type==='card'&&(b.ruleRevision==='1.7'||b.ruleRevision==='1.8')){drawTacticImpact(this.ctx,this.point(target),target,e,age,reduced||crowded);
      }else if(e.type==='tower-shot'||e.type==='volley'){
        const from=e.type==='volley'?e.position:source,to=e.type==='volley'?target:e.position;
        if(from&&to)shotAccent(this.ctx,this.point(from),this.point(to),e.faction??null,age,e.type==='volley',reduced,crowded);
      }else if(target&&e.type==='card'&&e.reason==='supply'&&e.faction){
        const p=this.point(target);cardAccent(this.ctx,p.x,p.y,'supply',CAMP_CONFIG[target.type].troop,e.faction,e.amount??0,age,reduced||crowded,this.effectDuration(e));
      }else if(target&&e.type==='arrival'&&e.reason==='enemy'&&e.faction){
        tacticalAccent(this.ctx,'arrival',this.point(target),source?this.point(source):null,e.faction,(b.ruleRevision==='1.7'||b.ruleRevision==='1.8')?age*550/900:age,reduced,crowded,source?{troop:CAMP_CONFIG[source.type].troop,count:e.amount??0,defender:target.owner!==e.faction?target.owner:null,defenderTroop:CAMP_CONFIG[target.type].troop}:undefined);
      }else if(target&&e.type==='capture'&&e.faction&&e.faction===target.owner){
        // Capture is one combined sequence: retain the actual contact before the flag flourish.
        const arrival=this.effects.find(({event:a})=>a.type==='arrival'&&a.reason==='enemy'&&a.targetId===e.targetId&&a.faction===e.faction&&a.atMs===e.atMs)?.event;
        const origin=arrival&&b.camps.find(c=>c.id===arrival.sourceId);
        if(arrival)tacticalAccent(this.ctx,'arrival',this.point(target),origin?this.point(origin):null,e.faction,(b.ruleRevision==='1.7'||b.ruleRevision==='1.8')?age*550/900:age,reduced,crowded,origin?{troop:CAMP_CONFIG[origin.type].troop,count:arrival.amount??0,captured:true,survivors:target.garrison}:undefined);
      }
    }
  }
  private drawEffects(bounds:Rect,obstacles:FieldObstacle[],accents:Set<number>):Map<string,{target:Point;age:number}>{
    const b=this.session.match!.battle,now=b.gameMs,reduced=this.session.profile?.settings.reducedMotion;
    const departures=new Map<string,{target:Point;age:number}>();
    this.effects=this.effects.filter(e=>now-e.created<(e.event.type==='capture'?1600:e.event.type==='card'?1400:e.event.type==='arrival'?1100:1000));
    for(const {event:e,created,owner}of this.effects){
      const target=b.camps.find(c=>c.id===e.targetId),source=b.camps.find(c=>c.id===e.sourceId),age=now-created;
      if(target&&target.owner!==owner&&(e.type==='card'||e.type==='upgrade'))continue;
      const motion=accents.has(e.id);
      if(age<0)continue;
      if(e.type==='dispatch'&&source&&target&&source.owner===e.faction&&motion){
        tacticalAccent(this.ctx,'dispatch',this.point(source),this.point(target),e.faction!,age,!!reduced,b.armies.length>40);
        if(!reduced&&b.armies.length<=40)departures.set(source.id,{target,age});
      }
      if(target&&source&&e.type==='arrival'&&e.reason==='friendly'&&e.faction===target.owner&&motion&&!reduced&&b.armies.length<=40&&this.effects.some(({event:a})=>a.type==='garrison-change'&&a.targetId===e.targetId&&a.atMs===e.atMs&&(a.amount??0)>0)){
        const p=this.point(target);arrivalAccent(this.ctx,p.x,p.y,CAMP_CONFIG[source.type].troop,CAMP_CONFIG[target.type].troop,e.faction!,age*160/550,this.point(source));
      }
    }
    const receipts:{id:string;point:Point;width:number;amount:number;at:number;stone:boolean}[]=[];
    this.ctx.font='700 15px sans-serif';
    for(const {event:e,created} of this.effects){
      if(e.type!=='army-loss'||!e.position||!e.amount||now<created||now-created>=700)continue;
      if(e.reason==='tower-shot'&&b.armies.some(a=>a.id===e.targetId))continue;
      const p=this.point(e.position);
      receipts.push({id:`army:${e.id}`,point:{x:p.x,y:p.y-19},width:this.ctx.measureText(`-${e.amount}`).width+6,amount:-e.amount,at:created,stone:false});
    }
    for(const camp of b.camps){
      for(const receipt of this.troopGains.frames(camp.id,camp.owner,now)){
        if(receipt.at+receipt.delay>now)continue;
        const {roof}=this.campVisual(camp);
        const label=`${receipt.amount>0?'+':''}${receipt.amount}`;
        if(receipt.kind==='upgrade'){
          const age=now-receipt.at,ctx=this.ctx;
          ctx.font='700 17px sans-serif';
          const width=Math.ceil(ctx.measureText(label).width)+10,x=this.point(camp).x;
          const r=placeUpgradeCost(camp.id,x,roof,width,bounds,obstacles);
          ctx.font='700 15px sans-serif';
          if(!r)continue;
          obstacles.push(r);
          const rise=reduced?0:8*(1-(1-Math.min(1,age/400))**2);
          ctx.save();ctx.globalAlpha*=reduced?1:Math.min(1,(700-age)/180);
          this.fieldText(label,r.x+r.w/2,r.y+r.h/2+4-rise,17,'#FFE496');ctx.restore();
          continue;
        }
        const stone=receipt.amount<0&&this.effects.some(({event:e,created})=>e.type==='tower-shot'&&e.ability==='stone'&&e.targetId===camp.id&&Math.abs(created-receipt.at)<400);
        receipts.push({id:`${camp.id}:${receipt.slot}`,point:{x:this.point(camp).x,y:roof-17-receipt.slot*25},width:this.ctx.measureText(label).width+6,amount:receipt.amount,at:receipt.at+receipt.delay,stone});
      }
    }
    this.ctx.font='700 11px sans-serif';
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
      this.fieldText(item.label,r.x+r.w/2,r.y+12,11,'#FFE2A1');this.ctx.restore();obstacles.push(r);
    }
    // Local candidates only: when crowded, omit the receipt rather than send it across the map.
    const placed=placeArmyLabels(receipts,bounds,obstacles);
    for(const receipt of receipts){
      const r=placed.get(receipt.id);if(!r)continue;
      const age=now-receipt.at,rise=reduced?0:Math.min(1,age/650)*10;
      const label=`${receipt.amount>0?'+':''}${receipt.amount}`,x=r.x+r.w/2,y=r.y+17-rise;
      this.ctx.save();this.ctx.globalAlpha*=reduced?1:Math.min(1,(700-age)/200);
      this.fieldText(label,x,y,15,receipt.amount>0?'#FFE571':receipt.stone?'#FFA279':'#FF9780');this.ctx.restore();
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
    drawPanelTitle(this.ctx,x+14,y+16,pw-28,40);
    this.text('已暂停',w/2,y+36,25,COLORS.ink,650,'center',true);
    this.text(`${battleMap(m.battle).name} · ${time(m.battle.gameMs)}`,w/2,y+65,13,COLORS.muted,500,'center');
    this.ctx.save();this.ctx.strokeStyle='#6e5d44';this.ctx.globalAlpha*=.65;this.ctx.lineWidth=1;
    this.ctx.beginPath();this.ctx.moveTo(x+30,y+79);this.ctx.lineTo(x+pw-30,y+79);this.ctx.stroke();this.ctx.restore();
    // The backdrop has no input regions; closing resumes only through the session transaction.
    this.text('×',x+pw-48,y+46.5,24,'#efe3c8',500,'center',true);
    this.regions.push({id:'back',label:expired?'关闭暂停面板并回首页':'关闭暂停面板并继续对战',x:x+pw-70,y:y+25,w:44,h:44,run:()=>{if(expired)void s.pause('home');else void s.resume();}});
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
      for(const id of PASSIVE_IDS){const level=factionOf(m.battle,'P')!.passives[id];row=this.paragraph(`${CARDS[id].short} ${level} 层 · ${id==='farming'?'产兵':id==='logistics'?m.battle.tuningVersion?'普通移速':'移速':'容量'} +${passivePercent(id,level,m.battle)}%`,x+18,row+5,pw-36,13,COLORS.muted,21);}
      this.text(`在途行军 ${m.battle.armies.length} 队`,x+18,row+22,13,COLORS.muted);row+=38;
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
    this.modal={danger:true,title:'放弃本局？',body:formal&&this.session.match?.meritPolicy!==undefined?((this.session.match?.battle.ruleRevision==='1.7'||this.session.match?.battle.ruleRevision==='1.8')?'放弃不扣军功，不获兵法或周胜。':'放弃不扣军功，不获策略或周胜。已用锦囊不返还。'):formal?`军功 ${p!.rankPoints} → ${Math.max(0,p!.rankPoints-10)}，实际扣 ${Math.min(10,p!.rankPoints)}。已用锦囊不返还。`:'本局不计军功。放弃后可重新练兵，不影响已保存的正式进度。',label:'确认放弃',run:()=>void this.session.forfeit()};
  }
  private result():void{
    const s=this.session,p=s.profile,r=s.temporary?.battle.result??p?.latestResult?.result,record=s.temporary?null:p?.latestResult;
    const glory=r?resultHighlight(r,record?.matchId===s.finale.matchId&&s.finale.reversed):null;
    const pending=!s.temporary&&p?.choice?.state==='pending';
    const rewardOnResult=pending&&record&&p.choice?.matchId===record.matchId&&((record.qualified&&r?.independentWinner==='P')||(record.meritPolicy==='tiered-v2'&&r?.playerRank===1&&r.independentWinner===null&&record.rankDeltaApplied===20));
    if(rewardOnResult&&!glory&&!record?.campaignCode&&!record?.newCosmetics?.length&&!this.resultDetailsOpen&&!s.rewardsEnabled){this.paintedChoice();return;}
    const returnToChoice=()=>{this.scroll=0;if(rewardOnResult&&!glory&&!record?.campaignCode&&!record?.newCosmetics?.length)this.resultDetailsOpen=false;else s.page='choice';};
    const {width:w,height:h,top,bottom:safeBottom}=this.viewport,bottom=h-safeBottom,a=this.strategyArt,c=this.ctx;
    const mood=resultMood(r);
    drawReportScene(c,w,h,top,safeBottom,mood,this.resultDetailsOpen);this.strategyHeader('战报',()=>{if(rewardOnResult)returnToChoice();else void s.acknowledge();});
    const shareable=!!record?.campaignCode&&record.modeId==='arena-four'&&!!r,footer=128;
    const start=top+62*w/375,contentBottom=bottom-footer,y=start-this.scroll;
    if(!r){this.paragraph('本局已处理，记录已保存。',28,y+30,w-56);this.wide('result-home','返回首页',bottom-70,()=>void s.acknowledge());return;}
    const first=this.startScroll(start,contentBottom),won=r.independentWinner==='P',tied=r.playerRank===1&&!won,compact=contentBottom-start<440;
    const heroH=compact?56:72,elapsed=Math.max(0,this.now-this.pageStarted),quiet=!!p?.settings.reducedMotion;
    a.text(resultTitle(r),w/2,y+heroH*.42,compact?32:42,UI.result[mood].title);
    a.text(tied?'并列第 1':`本局第 ${r.playerRank} 名`,w/2,y+heroH-8,12,UI.text.muted);
    let row=y+heroH+12;const own=r.stats.find(st=>st.faction==='P'),col=(w-56)/3;
    if(glory){const tight=contentBottom-start<230;drawVictoryHighlight(c,24,row,w-48,glory,elapsed,quiet,tight);row+=tight?144:166;}
    a.line(28,row,w-28,row);row+=compact?18:29;
    for(const [i,label]of [`占城 ${own?.camps??0}`,`余兵 ${own?.troops??0}`,`用时 ${time(r.atMs)}`].entries()){
      let size=14;while(size>8&&this.lines(label,col-12,size).length>1)size--;
      a.text(label,28+col*(i+.5),row,size,'#E6D2AF');if(i<2)a.line(28+col*(i+1),row-10,28+col*(i+1),row+10);
    }
    row+=compact?20:28;a.line(28,row,w-28,row);row+=compact?16:25;
    if(record?.modeId==='arena-four'){
      const shown=quiet||record.rankDeltaApplied<=0?record.rankDeltaApplied:Math.round(record.rankDeltaApplied*Math.min(1,elapsed/650));
      const delta=`军功 ${shown>=0?'+':''}${shown}`,pointSize=this.lines(delta,w-104,30).length>1?20:30;
      a.text(delta,w/2,row+8,pointSize,'#E7C887');
      this.resultBadge(record.matchId,record.rankPointsBefore,record.rankPointsAfter,w-42,row+8,row-12);row+=compact?35:43;
      const reportPoints=record.rankPointsAfter+(record.bonusMerit??0);
      for(const label of this.lines(`${rankName(reportPoints)} · 当前 ${reportPoints}`,w-56,13)){a.text(label,w/2,row,13,UI.text.muted);row+=20;}
      if(record.bonusMerit){row=this.paragraph(`激励军功 +${record.bonusMerit} · 已领取一次`,28,row+8,w-56,13,'#DEC18B',21)+10;}
      else if(s.rewardsEnabled&&bonusAvailable(record)){this.button('reward-merit',s.rewardBusy?'激励处理中…':`${s.rewardDemo?'演示 · ':''}军功双倍领取 +${bonusAvailable(record)}`,24,row+6,w-48,44,()=>this.rewardPrompt('merit-double'),'secondary');row+=62;}
      for(const id of record.newCosmetics??[]){
        const skin=SKINS.find(item=>item.id===id),title=TITLES.find(item=>item.id===id);
        const equipped=p?.cosmetics?.skin===id||p?.cosmetics?.title===id;
        this.box(24,row,w-48,60,'#352518E6',4,'#BE925A');
        if(title)drawCommanderSeal(c,51,row+30,17,title.id);
        if(skin){
          marchingSoldier(c,54,row+37,'cavalry','P',.9);
          drawCosmeticTrail(c,54,row+37,0,skin.id,this.now,quiet);
        }
        this.text('新解锁',78,row+18,11,'#E8BD78');
        this.text((skin??title)!.name,78,row+39,w<320?14:17,'#F4DBAE',600,'left',true);
        this.button('equip-'+id,equipped?'已装备':'立即装备',w-123,row+8,91,44,()=>{
          if(!equipped&&!s.busy)void s.equipCosmetic(skin?'skin':'title',id);
        },equipped?'quiet':'secondary');row+=72;
      }
      row+=compact?6:10;
      if((record.meritPolicy==='tiered-v1'||record.meritPolicy==='tiered-v2')&&!won&&record.rankDeltaApplied===0&&[1,2,3].includes(r.playerRank))row=this.paragraph('参与军功需成功派兵、战斗满 60 秒并自然结算。',28,row,w-56,12,COLORS.muted,19)+8;
      if(won&&!record.qualified)row=this.paragraph('本局未有效派兵，不获军功、策略或周胜。',28,row,w-56,13,COLORS.muted,21)+10;
    }else row=this.paragraph(s.temporary?'临时练兵不记首胜，不计军功，也不发奖励。':won?record?.mapId==='L01'?'第一关通过！战后封赏可选屯田、神速、扩军。':'练兵通关！你可以继续练兵或参加正式对战。':'练兵不扣军功，可以免费重试。',28,row,w-56,14,COLORS.muted,22)+10;
    // Keep the earned merit above secondary explanations, even with a comparison banner.
    if(!glory)row=this.paragraph(won?victoryReason(r):resultExplanation(r),28,row,w-56,12,'#D8C29B',19)+8;
    const tags=highlightTags(r,record?.review).filter(tag=>!['独占鳌头','寸土必争','战至最后'].includes(tag.title));
    if(tags.length)row=this.paragraph(tags.map(tag=>tag.title).join(' · '),28,row,w-56,13,'#E8C985',20)+10;
    const detailsY=row,teaching=record?.modeId==='tutorial'||!!s.temporary;
    const toggleDetails=()=>{
      this.resultDetailsOpen=!this.resultDetailsOpen;
      if(!this.resultDetailsOpen)this.scroll=0;
      else if(teaching)this.scroll+=Math.max(0,Math.min(detailsY-start,detailsY+81+r.stats.length*44-contentBottom));
    };
    if(this.resultDetailsOpen){
      a.line(28,row-4,w-28,row-4);row+=17;
      if(record?.modeId==='arena-four'){
        if(record.rankDeltaRequested<record.rankDeltaApplied)row=this.paragraph(`军功最低为 0，本次实际扣除 ${-record.rankDeltaApplied}。`,28,row,w-56,13,COLORS.muted,21)+10;
        const oldLevel=Math.floor(record.rankPointsBefore/30),newLevel=Math.floor(record.rankPointsAfter/30);
        if(newLevel!==oldLevel)row=this.paragraph(`${newLevel>oldLevel?'军衔晋升':'当前军衔调整'}：${rankName(record.rankPointsBefore)} → ${rankName(record.rankPointsAfter)}`,28,row,w-56,13,COLORS.player,21)+8;
        a.text(`本周 ${record.winsAfter} 胜`,28,row,12,UI.text.muted,'left');row+=30;
      }
      if(shareable){
        const bw=(w-56)/2;
        this.button('result-share','分享战绩',24,row,bw,44,()=>this.shareResult(),'secondary');
        this.button('result-challenge','邀友挑战此图',32+bw,row,bw,44,()=>this.shareResult(true),'secondary');row+=62;
        const opponent=parseCampaign(record.challengeCode)?.score;
        if(opponent){
          a.text('同图战绩对照',28,row,15,'#E8C985','left');row+=24;
          for(const text of [`我方：${time(r.atMs)} · ${own?.camps??0} 城 · ${own?.troops??0} 兵`,`邀约：${time(opponent.atMs)} · ${opponent.camps} 城 · ${opponent.troops} 兵`,`我方${won?'夺冠':tied?'并列第一':`第 ${r.playerRank} 名`}／邀约${opponent.won?'夺冠':opponent.rank===1?'并列第一':`第 ${opponent.rank} 名`}`])row=this.paragraph(text,28,row,w-56,12,'#D8C29B',19)+5;
          row=this.paragraph('仅作参考：兵法各自携带，邀约成绩未经服务器核验。',28,row,w-56,11,UI.text.muted,18)+12;
        }
      }
      for(const st of r.stats){
        const player=st.faction==='P';c.fillStyle=player?'#B18A4530':'#0F0D0A55';c.fillRect(24,row-15,w-48,40);
        a.text(st.rank===null?'·':String(st.rank),42,row+6,19,player?'#E7C887':UI.text.muted);
        this.text(factionName(st.faction),64,row,12,player?'#EAD7B4':'#B7A58B');
        this.text(`${st.camps} 城 / ${st.troops} 兵`,64,row+18,11,UI.text.muted);
        row+=44;
      }
    }
    this.endScroll(first,start,contentBottom,row+10);
    c.fillStyle='#15110FEF';c.fillRect(0,bottom-footer+4,w,footer-4);
    if(pending)this.wide('result-rewards',record?.campaignCode||record?.newCosmetics?.length?'领取战赏':'返回战后封赏',bottom-112,returnToChoice,true);
    else if(record?.modeId==='tutorial'||s.temporary){
      const mapId=s.temporary?.battle.mapId??record!.mapId,temporary=!!s.temporary,next=mapId==='L01'?'L02':mapId==='L02'?'L03':null;
      this.wide('again',!won?'重试本关':temporary?'再练一次':next?'继续下一课':'前往战前布阵',bottom-112,()=>{if(s.busy)return;void(async()=>{
        await s.acknowledge(won&&!temporary&&!next?'prepare':'home');if(s.error&&!temporary)return;
        if(!won||temporary)await s.start(mapId,temporary);else if(next)await s.start(next);
      })();},true);
    }else this.wide('again','再战一局',bottom-112,()=>{if(s.busy)return;void(async()=>{await s.acknowledge('prepare');if(s.page==='prepare'&&!s.error)void s.startFormal();})();},true);
    this.textButton('result-details',this.resultDetailsOpen?'收起详情 ‹':shareable?'战绩与分享 ›':'各方战绩 ›',20,bottom-53,(w-48)/2,44,toggleDetails);
    this.textButton('result-home',!p?'返回存档恢复':'回首页',w/2+4,bottom-53,(w-48)/2,44,()=>{if(!s.busy)void s.acknowledge('home');});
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
    const y=this.header('战后封赏',()=>void this.session.acknowledge());this.paragraph('奖励已领取或已过期。',22,y+30,this.viewport.width-44);
  }
  private library():void{this.paintedLibrary();}
  private openCardDetails(id:CardId):void{this.detailRevision++;this.librarySelection=id;this.detailScroll=0;this.detailMaxScroll=0;this.cardRulesOpen=false;this.gesture=null;}
  private closeCardDetails():void{this.detailRevision++;this.librarySelection=null;this.detailScroll=0;this.detailMaxScroll=0;this.cardRulesOpen=false;this.gesture=null;}
  private drawPageHeading(title:string,caption:string,k:number,backTravel=0):void{
    const {width,top}=this.viewport,w=width/k,a=this.strategyArt,c=this.ctx;
    c.save();c.translate(0,top);c.scale(k,k);
    a.text('‹',28,23+backTravel/k,29,'#C4A26A');a.text(title,w/2,22,18);
    a.text(caption,w-29,23,10,UI.text.muted,'right');a.line(24,49,w-24,49);
    c.restore();
  }
  private strategyHeader(title:string,back:()=>void,close=false):void{
    const {width,top}=this.viewport;
    this.drawPageHeading(title,GAME_TITLE,width/375);
    this.regions.push({id:close?'card-sheet-close':'back',label:'返回',x:8,y:top,w:48,h:44,run:back});
  }
  // Coordinates below the header use the same 375-unit canvas as the carousel.
  private strategyHeight(footer:number):number{
    const {width,height,top,bottom}=this.viewport;
    return Math.floor((height-top-bottom-footer)/(width/375)-54);
  }
  private strategyContent(logicalEnd:number,footer:number,detail=false):StrategyLayout{
    const {width:w,height:h,top,bottom}=this.viewport,k=w/375,clipTop=top+54*k,offset=clipTop,clipBottom=h-bottom-footer;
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
  private selectStrategy(id:CardId,details=false):void{
    if(this.session.busy)return;
    const p=this.session.profile!,choice=p.choice;if(choice?.state!=='pending'||!choice.candidateIds.includes(id))return;
    const value=CARDS[id].kind==='active'?(p.activeInventory[id as ActiveCardId]??0):p.passiveLevels[id as PassiveCardId];
    if(!Number.isSafeInteger(value+1)){this.notify('该卡数量超出可保存范围，请选择其他候选');return;}
    this.selectedChoice=id;
    this.strategyDeck.select(id,this.now,!!this.session.profile?.settings.reducedMotion);
    if(details)this.openCardDetails(id);
  }
  private strategyCarousel(l:StrategyLayout,y:number,height:number,ids:readonly CardId[]):void{
    const deck=this.strategyDeck,position=deck.sample(this.now,this.session.profile!.settings.reducedMotion),a=this.strategyArt,focus=deck.focus;
    const ordered=ids.map((id,i)=>({id,d:i-position})).filter(o=>Math.abs(o.d)<2.5).sort((x,z)=>Math.abs(z.d)-Math.abs(x.d));
    for(const {id,d}of ordered){
      const t=Math.min(1,Math.abs(d)),w=165-t*51,h=height*(1-t*.28);
      a.card(id,187.5+d*132-w/2,y+(height-h)/2,w,h,id===focus&&t<.5,d*.13,false);
    }
    const index=focus?ids.indexOf(focus):0;
    if(ids.length>1){
      if(this.session.page==='result')a.ornament(y+height+16,rewardTitle(ids.length));
      else a.text(`‹   ${index+1} / ${ids.length}   ›`,187.5,y+height+16,13,'#E4CAA1');
    }
    this.carouselArea={x:0,y:l.origin+y*l.k,w:this.viewport.width,h:height*l.k,bottom:l.origin+(y+height)*l.k,scale:l.k};
    for(const [i,id]of ids.entries()){
      const rel=i-index;if(Math.abs(rel)>1)continue;
      const x=rel<0?6:rel>0?278:102,w=rel===0?171:91,h=rel===0?height:height*.72;
      this.strategyRegion(l,`choice-${id}`,`选择${CARDS[id].name}`,x,y+(height-h)/2,w,h,()=>this.selectStrategy(id,rel===0));
    }
  }
  private paintedLibrary():void{
    const p=this.session.profile!,{width:w,height:h,top,bottom}=this.viewport,a=this.strategyArt;
    this.strategyHeader('兵法图鉴',()=>{this.session.page=this.session.returnPage;});
    const start=top+70,gap=10,cw=(w-48-gap*2)/3,ch=Math.max(74,Math.min(150,(h-bottom-start-40)/4));
    const first=this.startScroll(start,h-bottom-12);
    for(const [i,id]of [...SELECTABLE_ACTIVE_IDS,...PASSIVE_IDS].entries()){
      const cell=i>=8?i+1:i,x=24+(cell%3)*(cw+gap),y=start+Math.floor(cell/3)*(ch+gap)-this.scroll,open=CARDS[id].kind==='active'||p.unlockedCardIds.includes(id);
      const passive=CARDS[id].kind==='passive';
      drawCardGround(this.ctx,x,y,cw,ch,id);
      if(passive)a.seal('法',x+17,y+16,.52);
      this.ctx.save();this.ctx.globalAlpha*=open?1:.4;
      drawStrategyIllustration(this.ctx,x+6,y+7,cw-12,ch-39,id,false,false);
      this.ctx.fillStyle=passive?'#7D4B2D77':'#FFECBA60';this.ctx.fillRect(x+16,y+ch-31,cw-32,1);this.ctx.restore();
      this.text(CARDS[id].name,x+cw/2,y+ch-18,w<340?11:14,passive?UI.paper.ink:open?'#F5E3BF':'#B2A184',600,'center',true);
      if(this.librarySelection===id)drawCardFocus(this.ctx,x,y,cw,ch);
      if(!open)this.text('锁',x+cw-14,y+17,11,UI.paper.seal,500,'center');
      this.regions.push({id:`library-${id}`,label:`查看${CARDS[id].name}，${open?'已解锁':'未解锁'}`,x,y,w:cw,h:ch,run:()=>{this.openCardDetails(id);}});
    }
    this.endScroll(first,start,h-bottom-12,start+4*(ch+gap)-this.scroll);
  }
  private drawLibraryCard():void{
    const id=this.librarySelection!,card=CARDS[id],d=STRATEGY_DETAILS[id],p=this.session.profile!,{width:w,height:h,top,bottom}=this.viewport;
    const pw=Math.min(340,w-32),x=(w-pw)/2,a=this.strategyArt;
    const status=card.kind==='active'
      ?`冷却 ${tacticCooldown(CURRENT_RULES,id as ActiveCardId)/1000} 秒 · ${this.session.strategyLoadout.includes(id as ActiveCardId)?'开战即可用':'前往战前布阵'}`
      :`${p.unlockedCardIds.includes(id)?'已解锁':'解锁条件'}：通关${MAPS[card.lesson].name}`;
    const font=pw<280?12:14,lines=[d.note,status].flatMap(line=>this.lines(line,pw-32,font));
    const artHeight=Math.min(176,(pw-24)*.55,h-top-bottom-156-lines.length*22);
    const ph=134+artHeight+lines.length*22,y=top+(h-top-bottom-ph)/2;
    this.regions=[{id:'card-dismiss',label:'关闭兵法详情',x:0,y:top,w,h:h-top-bottom,run:()=>this.closeCardDetails()},{id:'card-surface',label:card.name,x,y,w:pw,h:ph,run:()=>{}}];
    this.ctx.fillStyle='#0D0906A6';this.ctx.fillRect(0,0,w,h);
    drawWarmCard(this.ctx,x,y,pw,ph);
    drawPanelTitle(this.ctx,x+4,y+7,pw-8,40);
    drawWarmCard(this.ctx,x+3,y+78+artHeight,pw-6,ph-78-artHeight,true);
    a.line(x+18,y+77,x+pw-18,y+77);
    a.scene(id,w/2,y+78+artHeight/2,artHeight/200);
    a.line(x+18,y+78+artHeight,x+pw-18,y+78+artHeight);
    a.text(card.name,w/2,y+30,23,'#F4E3BD');
    this.text('×',x+pw-24,y+24,24,'#F4E3BD',500,'center');
    this.regions.push({id:'card-sheet-close',label:'关闭兵法详情',x:x+pw-48,y,w:48,h:44,run:()=>this.closeCardDetails()});
    this.text(d.target,w/2,y+57,13,'#C8AB78',500,'center');
    this.text(d.summary,w/2,y+103+artHeight,font+2,UI.paper.seal,600,'center');
    lines.forEach((line,i)=>this.text(line,w/2,y+130+artHeight+i*22,font,UI.paper.ink,400,'center'));
  }
  private confirmAbandonChoice():void{
    this.modal={danger:true,title:'确定放弃本次奖励？',body:'放弃后本次战赏不再补发。',label:'确认放弃',run:()=>void this.session.abandonChoice()};
  }
  private paintedChoice():void{
    const s=this.session,p=s.profile!,choice=p.choice!,{width:w,height:h,bottom}=this.viewport,a=this.strategyArt,c=this.ctx;
    const result=s.page==='result',record=result?p.latestResult:null,r=record?.result,own=r?.stats.find(st=>st.faction==='P');
    this.strategyDeck.configure(`reward:${p.generation}:${p.weekId}:${choice.choiceId}:${choice.candidateIds.join(',')}`,choice.candidateIds,this.selectedChoice);
    if(result)drawReportScene(c,w,h,this.viewport.top,bottom,resultMood(r),false);
    this.strategyHeader('战后封赏',()=>void s.acknowledge());
    if(choice.candidateIds.length===0){
      this.paragraph('暂无可领取的奖励。',24,this.viewport.top+100,w-48);
      this.button('abandon-choice','放弃奖励',20,h-bottom-56,w-40,50,()=>this.confirmAbandonChoice(),'danger');
      return;
    }
    const focus=this.strategyDeck.focus&&choice.candidateIds.includes(this.strategyDeck.focus)?this.strategyDeck.focus:choice.candidateIds[Math.floor(choice.candidateIds.length/2)]!;
    const id=this.selectedChoice&&choice.candidateIds.includes(this.selectedChoice)?this.selectedChoice:focus,card=CARDS[id],value=card.kind==='active'?(p.activeInventory[id as ActiveCardId]??0):p.passiveLevels[id as PassiveCardId],receivable=Number.isSafeInteger(value+choice.grantQuantity);
    if(!this.selectedChoice&&receivable)this.selectedChoice=id;
    const stock=receivable?`${card.kind==='active'?'库存':'层数'} ${value} → ${value+choice.grantQuantity}`:'数量超出可保存范围';
    const {bonus,milestone}=card.kind==='passive'&&receivable
      ?passiveRewardPreview(id as PassiveCardId,value,value+choice.grantQuantity):{bonus:'',milestone:''};
    const stockLines=this.lines(stock,321,15,true),available=this.strategyHeight(114);
    const compact=available<480,heading=result?(compact?73:130):(compact?43:96);
    const infoHeight=49+stockLines.length*23+(choice.candidateIds.some(key=>CARDS[key].kind==='passive')?46:0),pager=choice.candidateIds.length>1?34:12;
    const cardHeight=Math.max(115,Math.min(250,available-heading-infoHeight-pager-12));
    const used=heading+cardHeight+pager+infoHeight,gap=Math.max(0,(available-used)/4);
    const l=this.strategyContent(used,114),cardY=heading+gap*2;
    if(result&&record&&r){
      if(!compact)a.text(resultTitle(r),187.5,gap+27,38,UI.result[resultMood(r)].title);
      a.text(`占城 ${own?.camps??0} · 余兵 ${own?.troops??0} · ${time(r.atMs)}`,187.5,gap+heading-56,14,'#F3DFC0');
      const delta=p.settings.reducedMotion||record.rankDeltaApplied<=0?record.rankDeltaApplied:Math.round(record.rankDeltaApplied*Math.min(1,Math.max(0,this.now-this.pageStarted)/650));
      const meritY=gap+heading-25;
      a.text(`军功 ${delta>=0?'+':''}${delta}`,187.5,meritY,24,'#E7C887');this.resultBadge(record.matchId,record.rankPointsBefore,record.rankPointsAfter,315,meritY,meritY-20);
    }else{
      const title=rewardTitle(choice.candidateIds.length);
      if(compact)a.ornament(gap+20,title);
      else{a.text(title,187.5,gap+36,32);a.seal('赏',300,gap+36);a.line(80,gap+78,295,gap+78);}
    }
    this.strategyCarousel(l,cardY,cardHeight,choice.candidateIds);
    const infoY=cardY+cardHeight+pager+gap;
    drawWarmCard(c,16,infoY,343,infoHeight);
    const summaryY=infoY+(infoHeight-stockLines.length*23-(bonus?46:0))/2;
    a.text(bonus?card.name+' · 下局生效':STRATEGY_DETAILS[id].summary,187.5,summaryY,18,'#F6E1B6');
    let row=summaryY+27;
    for(const line of stockLines){a.text(line,187.5,row,15,receivable?'#E4C186':'#E7A282');row+=23;}
    if(bonus)a.text(bonus,187.5,row,15,'#E4C186');
    if(bonus)a.text(milestone,187.5,row+24,13,'#E1CDAB');
    this.endStrategyContent(l);
    const selected=this.selectedChoice&&choice.candidateIds.includes(this.selectedChoice)?this.selectedChoice:null;
    const allowed=selected&&receivable;
    c.fillStyle='#15110FEF';c.fillRect(0,h-bottom-114,w,114);
    const buttonId=result?'choose-reward':'claim';this.wide(buttonId,selected?`领赏 · ${CARDS[selected].short} ×${choice.grantQuantity}`:'请先选择兵法',h-bottom-106,()=>{if(selected&&!s.busy)void s.claim(selected);},!!allowed);
    if(!allowed)this.regions=this.regions.filter(r=>r.id!==buttonId);
    if(result){
      this.textButton('result-details','查看战报 ›',20,h-bottom-52,(w-48)/2,44,()=>{this.resultDetailsOpen=true;this.scroll=0;});
      this.textButton('result-home','回首页',28+(w-48)/2,h-bottom-52,(w-48)/2,44,()=>void s.acknowledge());
    }else this.textButton('abandon-choice','放弃奖励',20,h-bottom-52,w-40,44,()=>this.confirmAbandonChoice());
  }
  private drawCardSheet():void{
    const id=this.librarySelection!,card=CARDS[id],p=this.session.profile!,c=this.ctx,a=this.strategyArt,{width:w,height:h,bottom}=this.viewport;
    const rules=this.session.page==='prepare'?this.session.formalPreview:CURRENT_RULES,d=strategyDetail(id,rules);
    this.regions=[];this.carouselArea=null;drawDeskScene(c,w,h,'order-archive','#190F09A8');this.strategyHeader('兵法详情',()=>this.closeCardDetails(),true);
    const active=card.kind==='active',level=active?0:p.passiveLevels[id as PassiveCardId];
    const info=active?[`冷却 ${tacticCooldown(rules,id as ActiveCardId)/1000} 秒`]
      :p.unlockedCardIds.includes(id)?[`本周累计 ${level} 层`,`${id==='logistics'?'普通移速':'当前增益'} +${passivePercent(id as PassiveCardId,level)}%${id==='fortification'?` · 一级容量 ${campCapacity({tier:1},{...CURRENT_RULES,passives:p.passiveLevels})}`:''}`]
      :[`通关「${MAPS[card.lesson].name}」解锁`];
    const ruleLines=this.cardRulesOpen?this.lines(d.description.replace(/。(?=.)/g,'。\n')+(active?'':`\n${this.expiry()}。\n解锁资格保留。`),307,14,true):[];
    const available=this.strategyHeight(64),buttonH=Math.max(46,45/(w/375)),titleH=76;
    const infoH=70+info.length*24,ruleH=ruleLines.length?ruleLines.length*22+18:0;
    const fixed=titleH+infoH+buttonH+ruleH;
    const sceneH=Math.max(118,Math.min(214,available-fixed-16)),used=fixed+sceneH;
    const gap=Math.max(0,(available-used)/4),infoY=titleH+sceneH+gap*3;
    const ruleY=infoY+infoH,l=this.strategyContent(used,64,true);
    a.text(card.name,187.5,gap+24,31);
    a.text(d.target,187.5,gap+57,15,'#E0C490');
    a.scene(id,187.5,titleH+gap*2+sceneH/2,sceneH/200);
    drawWarmCard(c,18,infoY,339,infoH+buttonH+ruleH,true);
    a.text(d.summary,187.5,infoY+26,18,UI.paper.seal);
    a.text(d.note,187.5,infoY+54,14,UI.paper.ink);
    info.forEach((line,i)=>a.text(line,187.5,infoY+79+i*24,15,UI.paper.ink));
    a.line(34,ruleY,341,ruleY,'#733C256E');
    const label=this.cardRulesOpen?'收起说明 ▴':'效果说明 ▾';
    a.text(label,187.5,ruleY+buttonH/2,15,UI.paper.seal);
    this.strategyRegion(l,'card-rules',label,95,ruleY,185,buttonH,()=>{this.cardRulesOpen=!this.cardRulesOpen;this.detailScroll=0;});
    ruleLines.forEach((line,i)=>a.text(line,34,ruleY+buttonH+10+i*22,14,UI.paper.ink,'left'));
    this.endStrategyContent(l);c.fillStyle='#15110FEF';c.fillRect(0,h-bottom-64,w,64);
    this.wide('card-sheet-done',this.session.page==='prepare'?'返回战前布阵':'返回战后封赏',h-bottom-56,()=>this.closeCardDetails(),true);
  }
  private ranks():void{
    const p=this.session.profile!,w=this.viewport.width,start=this.mansionHeader('ranks'),y=start-this.scroll,bottom=this.viewport.height-this.viewport.bottom,first=this.startScroll(start-10,bottom);
    const title=rankName(p.rankPoints),titleSize=this.lines(title,w-56,26).length>1?20:26;
    const bannerHeight=Math.round(Math.max(86,Math.min(136,(bottom-start)*.23)));
    drawRankStandard(this.ctx,w/2,y+bannerHeight/2,bannerHeight,p.rankPoints);
    this.text('军',w/2,y+bannerHeight*.515,Math.round(bannerHeight*.29),UI.text.title,550,'center',true);
    let row=y+bannerHeight+24;
    for(const line of this.lines(title,w-56,titleSize)){this.text(line,w/2,row,titleSize,COLORS.ink,650,'center',true);row+=30;}
    const merit=`军功 ${p.rankPoints}`,meritSize=this.lines(merit,w-56,26).length>1?18:26;
    this.text(merit,w/2,row+6,meritSize,COLORS.player,650,'center');row+=38;
    this.text('晋阶进度',32,row,12,COLORS.muted);this.text(`${p.rankPoints%30} / 30`,w-32,row,12,COLORS.muted,500,'right');
    meritRuler(this.ctx,32,row+17,w-64,(p.rankPoints%30)/30);
    this.text(`下一级还需 ${30-p.rankPoints%30} 军功`,w/2,row+47,14,COLORS.ink,500,'center');

    const paperTop=row+69,left=32,right=w-32,inner=w-64;
    const historyLines=this.lines(rankName(p.highestRankPoints),inner,18);
    const metrics=[{label:'最高军功',value:String(p.highestRankPoints)},{label:'本周冠军',value:`${p.qualifiedArenaWins} 胜`}];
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
    const points=TIERED_MERIT;
    const ruleNotes=this.lines(`派兵出战，独占鳌头得军功 +${points.champion}，记周胜一场。战斗满 ${points.minimumMs/1000} 秒并自然结算，并列第一 +${points.tied}，可再选一张兵法，第二 +${points.second}、第三 +${points.third}。第四或放弃不扣军功。`,inner,13);
    const names=['军司马','都尉','校尉','中郎将','偏将军','车骑将军','骠骑将军','大将军'];
    const routes=names.map((name,i)=>({name,points:30+i*150,lines:this.lines(i===7?'1080 军功起 · 小级持续增加':`${30+i*150} 军功起 · 每衔五级`,inner-28,12)}));
    const historyHeight=58+historyLines.length*25+metricRows[0]!.height+metricRows[1]!.height;
    const weekHeight=p.weeklyRecord?62+weekLines.length*18+metricRows.slice(2).reduce((n,r)=>n+r.height,0):0;
    const rulesHeight=this.rankRulesOpen?routes.reduce((n,r)=>n+32+r.lines.length*18,0)+4+ruleNotes.length*22:0;
    const paperHeight=historyHeight+weekHeight+84+rulesHeight;
    drawWarmCard(this.ctx,16,paperTop,w-32,paperHeight,true);this.nightPanel=true;
    const divider=(yy:number)=>{this.ctx.strokeStyle='#8D73523D';this.ctx.lineWidth=1;this.ctx.beginPath();this.ctx.moveTo(left,yy);this.ctx.lineTo(right,yy);this.ctx.stroke();};
    const metric=(item:typeof metricRows[number],yy:number)=>{
      this.text(item.label,left,yy,13,UI.paper.note);
      item.lines.forEach((line,i)=>this.text(line,item.stacked?left:right,yy+(item.stacked?22+i*22:0),16,UI.paper.ink,600,item.stacked?'left':'right'));
      return yy+item.height;
    };
    row=paperTop+27;this.text('历史最高',left,row,13,UI.paper.note,600);row+=27;
    for(const line of historyLines){this.text(line,left,row,18,UI.paper.ink,600);row+=25;}
    row=metric(metricRows[0]!,row+4);row=metric(metricRows[1]!,row);
    if(p.weeklyRecord){
      divider(row+2);row+=29;this.text('周战绩纪念',left,row,14,UI.paper.ink,600);row+=23;
      for(const line of weekLines){this.text(line,left,row,12,UI.paper.note);row+=18;}
      row+=10;
      for(const item of metricRows.slice(2))row=metric(item,row);
    }
    divider(row+2);row+=12;
    const rulesLabel=this.rankRulesOpen?'收起军衔路线与规则':'查看军衔路线与规则',pressed=this.gesture?.region?.id==='rank-rules'&&!this.gesture.drag;
    drawAncientPanelControl(this.ctx,left,row,inner,44,pressed||this.rankRulesOpen);
    this.text(rulesLabel,w/2,row+22+(pressed?2:0),14,pressed?'#efe3c8':'#d8c69e',550,'center');
    this.regions.push({id:'rank-rules',label:rulesLabel,x:left,y:row,w:inner,h:44,run:()=>{this.rankRulesOpen=!this.rankRulesOpen;if(!this.rankRulesOpen)this.scroll=0;}});row+=60;
    if(this.rankRulesOpen){
      for(const route of routes){
        rankBadge(this.ctx,left+9,row,9,route.points);this.text(route.name,left+28,row,15,UI.paper.ink,600);
        route.lines.forEach((line,i)=>this.text(line,left+28,row+21+i*18,12,UI.paper.note));row+=32+route.lines.length*18;
      }
      row+=4;for(const line of ruleNotes){this.text(line,left,row,13,UI.paper.note);row+=22;}
    }
    this.nightPanel=true;
    this.endScroll(first,start-10,bottom,Math.max(row+12,paperTop+paperHeight+12));
  }

  private settingPosition(id:string,enabled:boolean,reduced:boolean):number{
    const target=Number(enabled),g=this.gesture;
    if(reduced){this.settingVisuals.delete(id);return target;}
    if(g?.region?.id===id&&g.axis==='horizontal'){
      const from=Math.max(0,Math.min(1,target+(g.point.x-g.x)/SWITCH_TRAVEL));
      this.settingVisuals.set(id,{enabled,from,started:this.now});
      return from;
    }
    const visual=this.settingVisuals.get(id);
    if(!visual){this.settingVisuals.set(id,{enabled,from:target,started:this.now});return target;}
    const progress=Math.min(1,Math.max(0,(this.now-visual.started)/100));
    const position=visual.from+(Number(visual.enabled)-visual.from)*progress;
    if(visual.enabled!==enabled)this.settingVisuals.set(id,{enabled,from:position,started:this.now});
    return position;
  }

  private settings():void{
    const s=this.session,p=s.profile,{width:w,height:h,top,bottom}=this.viewport,c=this.ctx,a=this.strategyArt;
    const retry=!!getArtStatus().failed,edge=h-bottom,available=edge-top;
    const space=Math.max(0,Math.min(1,(available-(retry?460:394))/340));
    const gap=6+Math.round(18*space),heading=26+Math.round(22*space);
    // Match the report header while keeping the labelled back action usable on narrow screens.
    const k=Math.max(1,Math.min(1.2,w/375)),start=top+Math.ceil(49*k)+1,rows=retry?6:5;
    const spacing=heading*3+gap*(retry?5:4);
    const rowH=Math.max(48,Math.min(92,Math.floor((edge-start-spacing)/rows)));
    const margin=w<360?16:20,cardW=w-2*margin,left=margin+(w<360?12:18),right=w-left;
    const tight=rowH<64,stacked=w<352,mid=top+Math.round(23*k);
    const pressed=(id:string)=>this.gesture?.region?.id===id&&!this.gesture.drag;
    const backPressed=pressed('back'),travel=this.pressTravel(backPressed);
    this.drawPageHeading('军帐设置',p?(s.busy?'保存中…':'自动保存'):'',k,travel);
    a.text('返回',53*k,mid+travel,14*k,backPressed?UI.text.gold:UI.text.body);
    this.regions.push({id:'back',label:'返回',x:12*k,y:mid-22,w:68*k,h:44,run:()=>{s.page=s.returnPage;}});
    if(!p){this.paragraph('存档尚未恢复，请返回查看恢复选项。',left,start+32,w-2*left,14,COLORS.muted,23);return;}

    // Fit all normal actions inside the safe area. A separate retry card may need scrolling.
    const contentH=spacing+rows*rowH;
    this.scroll=Math.min(this.scroll,Math.max(0,start+contentH-edge));
    const first=this.startScroll(start,edge);
    let y=start+gap-this.scroll;
    const card=(count:number,danger=false)=>this.box(margin,y,cardW,count*rowH,'#2D241DEB',4,danger?'#894B40':'#766044');
    const group=(label:string,count:number,danger=false)=>{
      this.text(label,margin+4,y+heading/2,tight?16:19,'#EAD4A6',600,'left',true);
      y+=heading;
      card(count,danger);
    };
    const labelOffset=tight?9:12,noteOffset=tight?10:13;
    const nameSize=tight?16:17,noteSize=w<360||tight?12:13;
    group('声画与体验',3);
    const controls=[
      ['sound','声音','操作与战斗音效'],
      ['vibration','震动','夺城、施策、升级与胜负提醒'],
      ['reducedMotion','减少动态','减弱震屏与装饰动效'],
    ] as const;
    for(const [key,name,description]of controls){
      const id='setting-'+key,cy=y+rowH/2,enabled=p.settings[key],state=enabled?'已开启':'已关闭';
      const trackX=right-SWITCH_WIDTH,preview=key==='sound'&&enabled&&this.soundPreview;
      if(key!=='sound')a.line(left,y,right,y,'#CB9D5B47');
      if(pressed(id)){c.fillStyle='#F6CC7910';c.fillRect(margin+5,y,cardW-10,rowH-5);}
      a.text(name,left,cy-labelOffset,nameSize,'#EAD5B2','left');
      this.text(description,left,cy+noteOffset,noteSize,'#BEAD90');
      const position=this.settingPosition(id,enabled,p.settings.reducedMotion);
      drawSettingsSwitch(c,trackX,cy-(stacked?8:0),enabled,position);
      const stateY=stacked?cy+Math.min(15,rowH/2-11):cy;
      a.text(state,stacked?trackX+SWITCH_WIDTH/2:trackX-10,stateY,stacked?11:14,enabled?UI.text.gold:'#BDB8AF',stacked?'center':'right');

      // Split the sound row into two tap areas around the independent preview button.
      const previewX=left+(w<360?88:104),previewW=w<360?50:56;
      const x=preview?previewX+previewW:margin;
      const hint=preview?{x:margin+3,y:Math.max(start,y)+3,w:previewX-margin-6,h:Math.min(edge,y+rowH)-Math.max(start,y)-6}:undefined;
      this.regions.push({id,label:name+'：'+state,x,y,w:w-margin-x,h:rowH,hint,toggle:{x:trackX,name,enabled},
        run:()=>{if(s.profile?.settings[key]===enabled)void s.setting(key);}});
      if(preview){
        const active=pressed('test-sound');
        const center=drawControlFace(c,previewX+2,cy-15,previewW-4,30,'quiet',active,this.pressTravel(active));
        a.text('试听',previewX+previewW/2,center,14,UI.quiet.text);
        this.regions.push({id:'test-sound',label:'试听',x:previewX,y,w:previewW,h:rowH,run:()=>{if(s.profile?.settings.sound)this.soundPreview?.();}});
      }
      y+=rowH;
    }

    const entry=(id:string,label:string,note:string,run:()=>void)=>{
      const danger=id==='reset',cy=y+rowH/2,x=left+(danger?30:0);
      if(pressed(id)){c.fillStyle=danger?'#E66A4722':'#F6CC7915';c.fillRect(margin+5,y,cardW-10,rowH-5);}
      // Reserved 24 px slot for assets/art/settings-warning.png. Use a text glyph until supplied.
      if(danger)this.text('⚠︎',left+11,cy,20,'#DC907B',500,'center');
      a.text(label,x,cy-labelOffset,nameSize,danger?'#E8AD99':'#EAD5B2','left');
      this.text(note,x,cy+noteOffset,noteSize,'#BEAD90');
      a.text('›',right-5,cy,24,'#C4A26A');
      this.regions.push({id,label,x:margin,y,w:cardW,h:rowH,run});
      y+=rowH+gap;
    };
    y+=gap;
    group('帮助与演武',1);
    entry('about','玩法说明','查看操作图解与核心问答',()=>{s.page='about';});
    group('数据管理',1,true);
    entry('reset','清除本地游戏记录','清除后无法恢复',()=>{
      this.modal={danger:true,title:'清除全部本地记录？',body:'本机的军功、最高纪录、练兵进度、解锁内容、策略、周进度、当前对局和设置都将清除，且无法恢复。好友榜成绩会保留，但不能用于恢复存档。',label:'确认清除',run:()=>void s.reset()};
    });
    if(retry){
      card(1);
      entry('retry-art','重新载入画面资源','部分画面未载入，可重新载入。',()=>{
        void retryArt().then(()=>this.notify(getArtStatus().failed?'部分画面仍未载入，可稍后重试':'画面资源已载入'));
      });
    }
    this.endScroll(first,start,edge,y);
  }

  private manualTab(id:string,label:string,x:number,y:number,w:number,selected:boolean,run:()=>void):void{
    const c=this.ctx,pressed=this.gesture?.region?.id===id&&!this.gesture.drag;
    const style=selected?'selected':'secondary';
    const center=drawControlFace(c,x,y+3,w,38,style,pressed);
    this.text(label,x+w/2,center,16,UI[style].text,550,'center',true);
    this.regions.push({id,label,x,y,w,h:44,run});
  }
  private quickGuide(start:number,edge:number):void{
    const w=this.viewport.width,chapter=this.manualChapter,cw=(w-72)/3;
    for(const [i,title]of ['派兵','升级','施策'].entries())this.manualTab(`about-chapter-${i}`,title,30+i*(cw+6),start,cw,chapter===i,()=>{if(i!==this.manualChapter)this.manualChanged=this.now;this.manualChapter=i as ManualChapter;this.manualStarted=null;this.scroll=0;});
    const top=start+52,first=this.startScroll(top,edge),y=top-this.scroll;
    const progress=Math.min(1,Math.max(0,(this.now-(this.manualChanged??this.pageStarted))/(this.manualChanged===null?160:120)));
    this.ctx.globalAlpha*=this.session.profile?.settings.reducedMotion?1:.55+.45*progress;
    const diagramHeight=chapter===1?(this.viewport.height<650?226:258):this.viewport.height<650?124:180;
    const lines=MANUAL_STEPS[chapter].reduce((sum,step,i)=>sum+this.lines(`${i+1}. ${step}`,w-68,15).length,0);
    drawWarmCard(this.ctx,24,y-4,w-48,diagramHeight+lines*25+44);
    drawManualDiagram(this.ctx,32,y,w-64,diagramHeight,chapter,this.manualStarted===null?null:this.now-this.manualStarted,!!this.session.profile?.settings.reducedMotion);
    let row=y+diagramHeight+23;
    for(const [i,step]of MANUAL_STEPS[chapter].entries())row=this.paragraph(`${i+1}. ${step}`,34,row,w-68,15,'#E5D3B4',25)+3;
    this.endScroll(first,top,edge,row+6);
  }
  private about():void{
    const {width:w,height:h,top,bottom}=this.viewport,c=this.ctx;
    this.strategyHeader('玩法说明',()=>{this.session.page='settings';});
    this.nightPanel=true;
    const start=top+Math.round(66*w/375),edge=h-bottom-76,tabWidth=(w-72)/2;
    const y=start+58;
    const change=(rules:boolean)=>{if(rules!==this.aboutRulesOpen)this.manualChanged=this.now;this.aboutRulesOpen=rules;this.aboutSection=null;this.manualStarted=null;this.scroll=0;};
    this.manualTab('about-guide','操作图解',30,start,tabWidth,!this.aboutRulesOpen,()=>change(false));
    this.manualTab('about-rules','核心问答',42+tabWidth,start,tabWidth,this.aboutRulesOpen,()=>change(true));
    const canReplay=!this.aboutRulesOpen&&this.manualChapter!==1;
    c.fillStyle='#15110FEF';c.fillRect(0,h-bottom-68,w,68);
    if(canReplay)this.button('about-replay','播放演示',24,h-bottom-56,102,46,()=>{this.manualStarted=this.now;});
    this.button('about-lessons','去练兵场',canReplay?138:24,h-bottom-56,w-(canReplay?162:48),46,()=>{this.session.page='lessons';},'primary');
    if(!this.aboutRulesOpen){this.quickGuide(y,edge);return;}
    const first=this.startScroll(y-8,edge);
    this.ctx.globalAlpha*=this.session.profile?.settings.reducedMotion?1:.55+.45*Math.min(1,Math.max(0,(this.now-(this.manualChanged??this.pageStarted))/120));
    const sections=[
      ['怎样夺城和获胜？','沿路拖兵攻城，消灭守军后有余兵就能占城。\n失去最后一座城就会出局。\n时间到，先比城数，再比总兵力。\n两项都相同则并列。'],
      ['四类营地有什么区别？','步兵营产兵快，弓兵营出征能齐射。\n骑兵营行军快，铁卫营驻军更耐打。\n占领营地还能获得它的城防能力。\n箭塔连续射击，投石车集中打击。\n猛火油成片灼烧，拒马木垒保护驻军。\n战鼓增强攻城伤害，粮仓加快产兵。'],
      ['每周会清除和保留什么？','每周一按北京时间结算，未领奖励到期。\n兵法层数、库存和周胜场清零。\n上周夺冠次数和兵法层数折算成永久军功。\n军功、军衔和历史最高纪录保留。\n解锁资格和永久外观也会保留。'],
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
      if(this.aboutSection===i){
        drawWarmCard(c,20,row-10,w-40,this.lines(body!,w-60,15).length*24+16,true);
        row=this.paragraph(body!,30,row+8,w-60,15,UI.paper.ink,24)+10;
      }
    }
    this.ctx.restore();
    this.regions=this.regions.filter((r,i)=>i<first||r.y>=y-8&&r.y+r.h<=edge);
  }

  private recovery():void{
    const s=this.session,{width:w,height:h,top,bottom}=this.viewport,c=this.ctx,pw=w*.85,x=(w-pw)/2,messageWidth=Math.min(pw-32,15*13),ph=Math.min(h*.6,h-top-bottom-24,30+Math.max(1,this.lines(recoveryMessage,messageWidth,13).length)*18+88+8+44+(s.backup?50:0)),y=top+(h-top-bottom-ph)/2;
    c.fillStyle='#080503B8';c.fillRect(0,0,w,h);drawWarmCard(c,x,y,pw,ph);drawPanelTitle(c,x+6,y+4,pw-12,28);this.nightPanel=true;
    this.text('存档读取异常',w/2,y+18,20,'#dfc491',750,'center',true);
    const first=this.startScroll(y+32,y+ph-44);let row=this.paragraph(recoveryMessage,x+16,y+40-this.scroll,messageWidth,13,'#d8c69e',18)-6;
    this.button('retry-load','重新读取',x+18,row,pw-36,44,()=>void s.load(),'primary');row+=48;
    if(s.backup){this.button('recover-backup','恢复备份',x+18,row,pw-36,44,()=>{this.modal={title:'确定恢复之前的备份？',body:`将恢复到 ${new Date(s.backup!.writtenAt).toLocaleString('zh-CN')}。后续尚未确认的进度可能回退；不会混合两份库存或补发奖励。`,label:'确认恢复',run:()=>void s.recover()};});row+=48;}
    this.button('practice','临时练兵（无奖励）',x+18,row,pw-36,44,()=>void s.start('L01',true),'quiet');row+=46;
    this.endScroll(first,y+32,y+ph-44,row);
    this.text('清除本地存档',x+pw-18,y+ph-20,11,UI.danger.text,400,'right');
    this.regions.push({id:'recovery-reset',label:'清除本地存档',x:x+pw-108,y:y+ph-44,w:96,h:44,run:()=>{this.modal={danger:true,title:'清除全部本地记录？',body:'将清除本机的军功、最高纪录、教学进度、解锁内容、策略、周进度、当前对局和设置。清除后无法找回。',label:'确认清除',run:()=>void s.reset()};}});
  }

  private leaderboard():void{
    const s=this.session,p=s.profile,{width:w,height:h,bottom:safeBottom}=this.viewport,start=this.header('好友周榜');
    const cw=Math.min(340,w-40),x=(w-cw)/2,inner=cw-36;
    const intro=this.lines('四方争雄，按独胜场次排名，同分并列。',inner,14);
    const wanted=174+intro.length*24;
    const ph=Math.min(wanted,h-safeBottom-start-24),y=start+Math.max(12,(h-safeBottom-start-ph)/2);
    drawWarmCard(this.ctx,x,y,cw,ph);
    const first=this.startScroll(y+12,y+ph-12);let row=y+30-this.scroll;
    this.text('本周夺魁',w/2,row,16,COLORS.muted,500,'center');
    this.text(`${p?.qualifiedArenaWins??0} 胜`,w/2,row+42,30,COLORS.ink,650,'center');
    for(const line of intro){this.text(line,w/2,row+84,14,COLORS.muted,400,'center');row+=24;}
    row+=92;
    this.ctx.fillStyle='rgba(176, 144, 88, 0.3)';this.ctx.fillRect(x+18,row,inner,1);
    this.text('好友榜暂未开放 · 战绩保存在本机',w/2,row+28,12,'#dfc491',500,'center');
    this.endScroll(first,y+12,y+ph-12,row+44);
  }
  private drawModal():void{
    const m=this.modal!,{width:w,height:h}=this.viewport,reset=this.session.page==='settings'&&m.danger;
    this.ctx.save();this.regions=[];this.ctx.fillStyle=reset?'#0C0605C9':'#19130FA0';this.ctx.fillRect(0,0,w,h);
    this.ctx.globalAlpha*=this.session.profile?.settings.reducedMotion?1:.82+.18*Math.min(1,Math.max(0,(this.now-this.modalStarted)/180));
    const previousNight=this.nightPanel;this.nightPanel=false;
    const available=h-this.viewport.top-this.viewport.bottom;
    let bodySize=15,lineHeight=23,lines=this.lines(m.body,w-88,bodySize,true);
    if(166+(m.emphasis?46:0)+lines.length*lineHeight>available-24){bodySize=14;lineHeight=21;lines=this.lines(m.body,w-88,bodySize,true);}
    const emphasisHeight=m.emphasis?46:0,panelH=Math.min(available-24,Math.max(230,166+emphasisHeight+lines.length*lineHeight));
    const y=this.viewport.top+Math.max(12,(available-panelH)/2),buttonY=y+panelH-74;
    if(panelH-12<=(w-48)*1.3)drawAncientPanel(this.ctx,24,y+4,w-48,panelH-12);
    else drawWarmCard(this.ctx,24,y+4,w-48,panelH-12);
    drawPanelTitle(this.ctx,38,y+20,w-76,44);
    const c=this.ctx;c.save();c.font=`400 21px ${displayFont()}`;c.fillStyle='#F0DDB8';c.textAlign='center';c.textBaseline='middle';c.shadowBlur=0;c.shadowOffsetX=0;c.shadowOffsetY=0;c.fillText(m.title,w/2,y+43);c.restore();
    const divider=c.createLinearGradient(44,0,w-44,0);divider.addColorStop(0,'#B49A6E00');divider.addColorStop(.5,'#B49A6E30');divider.addColorStop(1,'#B49A6E00');
    c.fillStyle=divider;c.fillRect(44,y+64,w-88,1);
    if(m.emphasis)this.text(m.emphasis,w/2,y+92,Math.min(25,(w-88)/Math.max(1,m.emphasis.length)), '#F1CD7D',600,'center',true);
    const bodyTop=y+74+emphasisHeight,bodyBottom=buttonY-14;
    this.modalMaxScroll=Math.max(0,lines.length*lineHeight-(bodyBottom-bodyTop));this.modalScroll=Math.min(this.modalScroll,this.modalMaxScroll);
    c.fillStyle=UI.panel.recess;c.fillRect(38,bodyTop-4,w-76,bodyBottom-bodyTop+6);
    c.save();c.beginPath();c.rect(40,bodyTop,w-80,bodyBottom-bodyTop);c.clip();
    for(const [i,line]of lines.entries())this.text(line,44,bodyTop+lineHeight/2+i*lineHeight-this.modalScroll,bodySize,'#E4D1AF',400,'left',true);c.restore();
    if(this.modalMaxScroll>0){this.text('上下滑动查看',w/2,buttonY-5,10,'#BFA77C',400,'center');}
    this.button('modal-cancel',m.cancelLabel??'取消',40,buttonY,(w-92)/2,48,()=>{this.modal=null;},'secondary');
    this.button('modal-confirm',m.label,52+(w-92)/2,buttonY,(w-92)/2,48,()=>{this.modal=null;m.run();},m.danger?'danger':'primary');
    this.nightPanel=previousNight;
    this.ctx.restore();
  }
  down(id:number,x:number,y:number):void{
    if(this.renderedArtRevision!==(getArtRevision()+getFontRevision())){this.gesture=null;return;}
    const context=this.inputContext();if(this.renderedContext!==null&&this.renderedContext!==context){this.clearInput();return;}
    if(this.gesture)return;
    this.inputVersion++;
    const region=[...this.regions].reverse().find(r=>!(this.card&&(r.id.startsWith('upgrade-camp-')||r.id.startsWith('ability-')||r.id.startsWith('relay-mark-')))&&regionContains(r,x,y))??null;
    const shortcut=region?.id.startsWith('upgrade-camp-')?this.session.match?.battle.camps.find(c=>c.id===region.id.slice(13)):region?.id.startsWith('ability-')?this.session.match?.battle.camps.find(c=>c.id===region.id.slice(8)):region?.id.startsWith('relay-mark-')?this.session.match?.battle.camps.find(c=>c.id===region.id.slice(11)):null;
    const camp=!this.modal&&!this.campDetailsOpen&&this.session.page==='battle'?(shortcut??(!region?this.campAt(x,y):null)):null;
    if(this.card||camp?.id!==this.lastCityTap?.campId||region&&!region.id.startsWith('ability-'))this.lastCityTap=null;
    this.gesture={id,x,y,lastY:y,point:{x,y},region,source:camp?.owner==='P'?camp.id:null,drag:false,page:this.session.page,context,started:this.now,carouselStart:this.carouselArea&&!this.modal&&!this.librarySelection&&x>=this.carouselArea.x&&x<=this.carouselArea.x+this.carouselArea.w&&y>=this.carouselArea.y&&y<=this.carouselArea.y+this.carouselArea.h?Math.max(0,this.strategyDeck.ids.indexOf(this.strategyDeck.focus!)):null,axis:'pending'};
    if(this.session.page==='battle'&&region?.id.startsWith('card-')){
      const order=region.id.slice(5) as ActiveCardId,b=this.session.match!.battle;
      this.gesture.order=SELECTABLE_ACTIVE_IDS.includes(order)&&orderReady(b,factionOf(b,'P')!,order)?order:null;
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
    const toggle=g.region?.toggle;
    if(toggle&&g.drag&&g.x>=toggle.x-6&&g.x<=toggle.x+SWITCH_WIDTH+6){
      if(g.axis==='pending')g.axis=Math.abs(x-g.x)>Math.abs(y-g.y)*1.5?'horizontal':'vertical';
      if(g.axis==='horizontal')return;
    }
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
      if(card==='march'){this.notify('先点急行，再从己方营地拖兵出征');return;}
      if(card==='recall'||card==='ambush'){this.commitManeuverAt(card,x,y);return;}
      const blocked=this.regions.some(r=>!r.id.startsWith('upgrade-camp-')&&!r.id.startsWith('ability-')&&!r.id.startsWith('relay-mark-')&&x>=r.x&&x<=r.x+r.w&&y>=r.y&&y<=r.y+r.h);
      const target=blocked?null:this.campAt(x,y);
      if(card&&target)this.commitCard(card,target);
      return;
    }
    if(g.region?.toggle&&g.axis==='horizontal'){
      const towardOther=(x-g.x)*(g.region.toggle.enabled?-1:1);
      if(towardOther>=SWITCH_TRAVEL/2&&Math.abs(y-g.y)<20&&regionContains(g.region,x,y))g.region.run();
      return;
    }
    if(g.carouselStart!==null&&g.axis==='horizontal'&&this.carouselArea){
      const a=this.carouselArea,selected=this.strategyDeck.release(g.carouselStart,x-g.x,a.scale,this.now,!!this.session.profile?.settings.reducedMotion);
      if(selected&&Math.abs(x-g.x)>=45*a.scale)this.selectStrategy(selected);return;
    }
    if(g.page==='battle'&&(this.card==='recall'||this.card==='ambush')&&!g.region){this.commitManeuverAt(this.card,x,y);return;}
    if(g.region){const r=g.region;if(!g.drag&&regionContains(r,x,y)){
      const camp=r.id.startsWith('ability-')?this.session.match?.battle.camps.find(c=>c.id===r.id.slice(8)):null;
      if(camp&&!this.card)this.tapCity(camp,g);else{this.lastCityTap=null;r.run();}
    }return;}
    if(this.modal||this.campDetailsOpen||this.session.page!=='battle')return;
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
    this.tapCity(target,g);
  }
  private drawAmbushes():void{
    const b=this.session.match!.battle,c=this.ctx,quiet=!!this.session.profile?.settings.reducedMotion;
    const spaced=b.topology?.version===4,scale=Math.max(spaced?0:.72,Math.min(1,this.board.k));c.save();
    for(const [a,z]of battleMap(b).roads){const from=b.camps.find(c=>c.id===a)!,to=b.camps.find(c=>c.id===z)!,p=this.point({x:(from.x+to.x)/2,y:(from.y+to.y)/2}),id=roadId(a,z);
      const zones=(b.ambushes??[]).filter(v=>v.roadId===id&&v.untilMs>b.gameMs);
      if(this.card==='ambush'||zones.length){
        const zone=zones[0];
        drawAmbushMarker(c,p,b.gameMs,quiet,scale,zone?.faction,zone?(zone.untilMs-b.gameMs)/ambushDuration(b):1);
        // On steep roads the army count is on the inward side. Reserve the other side for the timer.
        const steep=spaced&&steepRoad(from,to);
        const x=steep?p.x+(from.x+to.x<360?-1:1)*(15+18*scale):p.x;
        const y=steep?p.y:spaced?p.y+19*scale+6:p.y-21*scale;
        zones.forEach((z,i)=>this.fieldText(`${z.faction==='P'?'己':'敌'} ${Math.ceil((z.untilMs-b.gameMs)/1000)}s`,x,y+(spaced?1:-1)*i*14,10,z.faction==='P'?'#FFE0AA':'#FFAC82'));
      }
    }
    c.restore();
  }
  private commitManeuverAt(card:'recall'|'ambush',x:number,y:number):void{
    const b=this.session.match!.battle;this.card=null;this.selected=null;
    if(y<this.cardHintY+36||y>this.viewport.height-this.viewport.bottom-72)return;
    let target:string|null=null,best=28;
    if(card==='recall'){for(const a of b.armies){if(a.faction!=='P'||recallReason(b,a.id,'P'))continue;const p=this.point(armyPosition(a,b.gameMs)),d=Math.hypot(x-p.x,y-(p.y-(b.topology?.version===4?0:5)));if(d<=best){best=d;target=a.id;}}}
    else for(const [a,z]of battleMap(b).roads){const from=b.camps.find(c=>c.id===a)!,to=b.camps.find(c=>c.id===z)!,p=this.point({x:(from.x+to.x)/2,y:(from.y+to.y)/2}),d=Math.hypot(x-p.x,y-p.y);if(d<=best){best=d;target=roadId(a,z);}}
    if(!target){this.notify(card==='recall'?'请选择亮圈内的己方在途部队':'请选择道路中段亮圈');return;}
    void this.session.action({kind:'card',cardId:card,targetId:target});
  }
  private commitCard(card:Exclude<ActiveCardId,'march'>,target:Camp):void{
    this.card=null;this.selected=null;
    const preview=cardTargetPreview(this.session.match!.battle,card,target);
    if(!preview.valid){this.notify(preview.message);return;}
    void this.session.action({kind:'card',cardId:card,targetId:target.id});
  }

  wheel(delta:number):void{if(this.modal)this.modalScroll=Math.max(0,Math.min(this.modalMaxScroll,this.modalScroll+delta));else if(this.librarySelection)this.detailScroll=Math.max(0,Math.min(this.detailMaxScroll,this.detailScroll+delta));else if(this.session.page!=='battle')this.scroll=Math.max(0,Math.min(this.maxScroll,this.scroll+delta));}
}
