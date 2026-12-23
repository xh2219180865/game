import { roadAngle, roadDistance, roadPoint, traceRoad } from './road-curve.ts';
import {drawHomeAtmosphere} from './home-atmosphere.ts';
import {CrossScreenFeedback} from './cross-screen-feedback.ts';
import {LOAN_SWAP_THRESHOLD,SHOP_SIZE,CARDS,DAY_MS,DURATION_MS,accessKind,canGrantTemporaryCard,rankPointsOf,recentForm,replaceableCards,rewardIdOf,shopOffer,type AccessKind,type Reward,type RewardId} from '../core/progress.ts';
import {DAILY_BUFF_IDS,DAILY_BUFFS,MAX_DAILY_BUFF_STACKS,formatDailyBuffBonus,isDailyBuffId,localDayKey,type DailyBuffId} from '../core/daily-buffs.ts';
import {drawStrategyIllustration} from './strategy-illustration.ts';
import { fieldGrid, type FieldProjection } from './field-projection.ts';
import {linkedShips,SPREAD} from '../core/chibi.ts';
import { GAME_TITLE } from '../game-title.ts';
import { ambushRadius, roadId, recallReason, defectionReason } from '../core/maneuvers.ts';
import { ambushHint, recallHint, defectionHint } from './strategy-outcomes.ts';
import { CAMP_RADIUS, CENTER_PRODUCTION, ROAD_SPEED, BASE_PRODUCTION, MOVEMENT, BARRAGE, RECALL } from '../core/config.ts';
import { BARRAGE_FLIGHT_MS, CITY_FLIGHT_MS, CITY_HIT_MS, HIT_MS, VFX_LIMITS } from './vfx-budget.ts';
import { StrategyFeedback,orderCardHeight,orderTrackMetrics } from './strategy-feedback.ts';
import {MARCH, AMBUSH, ENGAGEMENT_V1, FEINT, RAMPART, MOBILIZE, SUPPLY_CAP, DEFECTION, SURRENDER} from '../core/config.ts';
import { BattleParticles, DecisiveAtmosphere, drawRiverFlow } from './battle-atmosphere.ts';
import { AIM_SPEED_PERCENT, decisiveSiegePercent } from '../core/pace.ts';
import { forecastSiege, type SiegeEstimate } from '../core/siege-preview.ts';
import {COMBOS,COMBO_RECIPES,COMBO_WINDOW_MS,activeComboHints} from '../core/strategy-combos.ts';
import {ComboCinematic,COMBO_TAB_HEIGHT,COMPACT_COMBO_TAB_HEIGHT,drawComboTab} from './combo-cinematic.ts';
import { openingCue, upgradeCue } from './lesson-guidance.ts';
import { isStrategicCity, depotName, cityEffect, hasActiveGarrison, cityBadgeLayout, drawCityPlaque, drawUpgradeArrow, upgradeArrowRect, visibleWeaponRange, drawCitySelection } from './city-identity.ts';
import { CITY_FEET_Y, cityBaseLift, drawFieldCity } from './field-city.ts';
import { combatCaption, drawArmyScale, hitScale, rampartHit, siegeCaption } from './combat-feedback.ts';
import { CityAbilityFeedback, drawCityAbilityPulse, drawCityWeaponHit } from './city-abilities.ts';
import { CITY_ABILITIES, weaponOf, weaponRange, weaponInterval, weaponDamage, } from '../core/city-abilities.ts';
import { drawFireReflection, drawFireGround, drawRoofFire, drawTacticImpact, drawTacticWindow, tacticImpactDuration, validSupply } from './tactic-impact.ts';
import { TACTICS, SELECTABLE_ACTIVE_IDS, equippedOrders, tacticCooldown, cooldownLeft, orderReady } from '../core/tactics.ts';
import { GATE_ID, FIELD_CENTER_Y, fieldLabel, roadKind, spacedSites, SITE_BOUNDS, SITE_GAP } from '../core/topology.ts';
import { badgeRadius } from './plaque-material.ts';
import { CAMP_ART_BOX, CITY_FITTINGS,campSize } from './camp-architecture.ts';
import { drawDeskScene } from './page-scenes.ts';
import { displayFont, getFontRevision } from './typography.ts';
import { GameSession } from '../app/session.ts';
import type { Page, PlayerAction } from '../app/session.ts';
import { battleStats, factionOf } from '../core/battle.ts';
import { VOLLEY_PERCENT, CAMP_CONFIG, campCapacity, productionRate, mobilizeCapacity, upgradeRule } from '../core/config.ts';
import { asNumber } from '../core/fraction.ts';
import { armyPosition, distance } from '../core/geometry.ts';
import { battleMap, neighbors } from '../core/maps.ts';
import type { ActiveCardId, Army, Battle, BattleEvent, Camp, FactionId, Point } from '../core/types.ts';
import { arrivalAccent, campRim, COLORS, departureAccent, marchingSoldier, rounded, soldierHit } from './art.ts';
import { battleAccentCost, cardTargetPreview, dispatchPreview, incomingSummary, isMarching, slowedOnRoad, chargeImpact, LastCampAlerts, StableArmyLabels, placeArmyLabels, placeUpgradeCost, selectBattleAccents, separateMarchCounts } from './battle-presentation.ts';
import type { FieldObstacle, Rect } from './battle-presentation.ts';
import { RetreatPresentation } from './retreat.ts';
import { drawTerrain, terrainPalette } from './terrain.ts';
import { CAPTURE_MS, CAPTURE_WAVE_MS, type CaptureChange, drawCaptureFlag, drawCampGlow, drawHitLight, drawStrategyTarget, drawAmbushMarker, drawCaptureWave, captureScale, drawTacticalRoute, impactFrame, TroopGains, marchFormation, drawIncomingFront, drawCaptureGlow, drawThreatRing } from './battle-polish.ts';
import { formatTime as time, drawFieldHeader, drawFieldOrderRack, fieldOrderLift } from './battlefield-ui.ts';
import { battlefieldLandforms, gridChannel, drawBattlefieldLandforms, drawBattlefieldBridges } from './battlefield-landforms.ts';
import { ChainFire, drawRoads, drawMarchGuide, marchTrail, shotAccent, tacticalAccent, tacticalDuration, upgradeAccent } from './tactical-art.ts';
import { drawArt, getArtStatus, getArtRevision, retryArt } from './assets.ts';
import { drawAncientPanel, drawAncientPanelControl, drawControlFace, drawPanelTitle } from './ancient-panel.ts';
import { UI, type ButtonStyle } from './ui-theme.ts';
import { drawWarmCard } from './warm-card.ts';
import {battlePay,rankProgress} from '../core/ranks.ts';
import { drawMobileIcon } from './mobile-icons.ts';
import { drawGameControl } from './game-controls.ts';
import { infantryDistanceFrame } from './sample-sprite-regions.ts';
import { drawOrderCard, drawOrderCooldown, drawOrderMaterial, GRADES } from './order-card.ts';
import { drawSampleGround } from './sample-ground.ts';
import { drawCampActivity } from './camp-life.ts';
import type { MobileIcon } from './mobile-icons.ts';
import { drawCourtyardHeading, drawInkWash } from './courtyard-ui.ts';

export interface Region extends Rect {id:string;label:string;run:()=>void;hint?:Rect;pressed?:boolean;toggle?:{x:number;name:string;enabled:boolean}}
function regionContains(r:Region,x:number,y:number):boolean{
  if(x>=r.x&&x<=r.x+r.w&&y>=r.y&&y<=r.y+r.h)return true;
  const a=r.hint;
  return !!a&&x>=a.x-3&&x<=a.x+a.w+3&&y>=a.y-3&&y<=a.y+a.h+3;
}
export interface Viewport {width:number;height:number;top:number;bottom:number;rightInset?:number}
const TROOP_MARK={infantry:'步',archer:'弓',cavalry:'骑',guard:'卫'} as const;
type Gesture={id:number;x:number;y:number;lastX:number;lastY:number;rackTrack?:boolean;point:Point;region:Region|null;tapCamp?:string;upgradeTier?:number;inspectingCity?:boolean;source:string|null;chainSources?:string[];dragPath?:Point[];routePref?:{targetId:string;directOnly:boolean;viaId?:string};drag:boolean;page:Page;context:string;started:number;axis:'pending'|'horizontal'|'vertical';snapId?:string;snapAt?:number;relayVia?:string;relayCandidate?:string;relaySince?:number;order?:ActiveCardId|null;inspect?:ActiveCardId};
type LoanModal={loan:ActiveCardId;replace?:ActiveCardId};
type Modal=LoanModal|{share:'confirm'|'reward'}|{purchase:RewardId}|{reference:RewardId}|{title:string;body:string;label:string;danger?:boolean;single?:boolean;run:()=>void};
const RELAY_DWELL_MS=220,CITY_HOLD_MS=350,CITY_HINT_MS=4000;
const TEMPORARY_BADGE={...GRADES.charges,name:'本局',base:'#10433F',edge:'#94CEC1',light:'#CFFFEA'};
const REWARD_EFFECT:Record<ActiveCardId,string>={
  recall:`收兵回城，守军减伤 ${RECALL.reduction}%`,
  ambush:`道路设伏，敌军减速 ${AMBUSH.slowPercent}%`,
  barrage:'箭雨直击守军，无视减伤',
  rampart:`守城 ${RAMPART.durationMs/1000} 秒，减伤 ${RAMPART.reduction}%`,
  mobilize:`${MOBILIZE.durationMs/1000} 秒内每秒多征 ${MOBILIZE.perSecond} 兵`,
  march:`最快 ${MARCH.multiplier} 倍速突袭敌城`,
  supply:`立即为己城增援最多 ${SUPPLY_CAP} 兵`,
  feint:`敌城停产 ${FEINT.durationMs/1000} 秒，守军持续折损`,
  defection:`策反行军敌军 ${DEFECTION.percent}% 返攻敌城`,
  surrender:`标记敌城 ${SURRENDER.durationMs/1000} 秒，破城收编 ${SURRENDER.percent}%`,
  breach:'将2或3级敌城降1级，超容溃散',
};
const steepRoad=(a:Point,b:Point)=>Math.abs(a.x-b.x)<Math.abs(a.y-b.y)*.65;
const fmtNum=(n:number)=>n.toLocaleString('en-US');
export class GameView {
  regions:Region[]=[];
  private underAttackUntil=0;
  private microShake:{until:number;amp:number}|null=null;
  private homeShade?:{h:number;g:CanvasGradient};
  private homeGold?:{cy:number;size:number;g:CanvasGradient};
  private aimVignetteGrad?:CanvasGradient;
  private attackEdgeGrads?:{w:number;h:number;grads:CanvasGradient[]};
  private rackFadeGrads?:{left:CanvasGradient;right:CanvasGradient};
  resources?:{failed:()=>boolean;reload:()=>Promise<void>};
  soundPreview:(()=>void)|null=null;
  haptic?:(event:'tap'|'snap'|'dispatch'|'capture'|'tactic'|'upgrade'|'combo')=>void;
  pixelRatio=1;
  private currentViewport:Viewport={width:375,height:812,top:16,bottom:16};
  get viewport():Viewport{return this.currentViewport;}
  set viewport(value:Viewport){const wasUsable=this.viewportUsable;this.currentViewport=value;this.clearInput();this.regions=[];this.resetOrderRack();if(!this.viewportUsable&&(wasUsable||this.session.page==='battle'))void this.session.suspend();}
  private get boardHeaderHeight():number{const {height,top,bottom}=this.viewport;return 52+Math.max(0,Math.min(16,height-top-bottom-394));}
  private get orderCount(){
    const b=this.session.match?.battle;
    return b?equippedOrders(b,factionOf(b,'P')!).length:0;
  }
  private get footerHeight(){
    if(!this.orderCount)return 32;
    const {width,height,top,bottom}=this.viewport;
    return orderCardHeight(width,height-top-bottom)+11-fieldOrderLift(height,top,bottom);
  }
  private get boardScale():number{const {width,height,top,bottom}=this.viewport;return Math.min((width-16)/360,(height-top-bottom-this.boardHeaderHeight-72)/540);}
  get viewportUsable():boolean{return this.viewport.width>=280&&this.boardScale>=.5;}
  selected:string|null=null;
  private cityHintUntil=0;
  private activeCard:ActiveCardId|null=null;
  private cardSelectedAt=0;
  get aiming():boolean{
    const s=this.session,b=s.match?.battle,order=this.gesture?.order??this.card;
    const live=s.page==='battle'&&b?.status==='running'&&this.viewportUsable&&!this.modal;
    if(!live)return false;
    if(this.gesture?.inspect)return false;
    return !!(order&&orderReady(b,factionOf(b,'P')!,order));
  }
  get card():ActiveCardId|null{return this.activeCard;}
  set card(id:ActiveCardId|null){
    if(id!==this.activeCard)this.cardSelectedAt=this.session.match?.battle.gameMs??0;
    this.activeCard=id;
  }
  modal:Modal|null=null;
  private modalPanelBounds:Rect|null=null;
  private modalDismissible=false;
  private ctx:CanvasRenderingContext2D;
  private session:GameSession;
  private gesture:Gesture|null=null;
  private forecast?:{key:string;at:number;estimate:SiegeEstimate|null};
  private scroll=0;
  private maxScroll=0;
  private orderScrollX=0;
  private orderScrollTarget=0;
  private maxOrderScrollX=0;
  private readonly orderPositions=new Map<ActiveCardId,number>();
  private readonly orderOffsets=new Map<ActiveCardId,number>();
  private orderShiftAt=0;
  private resetOrderRack():void{
    this.orderScrollX=this.orderScrollTarget=this.maxOrderScrollX=0;
    this.orderPositions.clear();this.orderOffsets.clear();
  }
  private previousPage:Page='loading';
  private pageStarted=0;
  private cardWasCooling=new Set<ActiveCardId>();
  private cardReadyFlash=new Map<ActiveCardId,number>();
  private captureStreak=0;
  private lastCaptureAt=-99999;
  private streakBanner:{text:string;at:number}|null=null;
  private dailyBuffIntroDismissed=false;
  private popScale(ageMs:number,reduced:boolean):number{
    if(reduced||ageMs>=180)return 1;
    const t=Math.max(0,ageMs)/180;
    return t<.65?.9+.125*(t/.65):1.025-.025*((t-.65)/.35);
  }
  private toastText='';
  private toastUntil=0;
  private toastPage:Page|null=null;
  private toastAtTop=false;
  private noticeBounds:Rect|null=null;
  private troopGains=new TroopGains();
  private readonly cityFeedback=new CityAbilityFeedback();
  private readonly particles=new BattleParticles();
  private readonly crossScreen=new CrossScreenFeedback();
  private readonly strategyFeedback=new StrategyFeedback();
  private readonly decisiveAtmosphere=new DecisiveAtmosphere();
  private readonly chainFire=new ChainFire();
  private readonly comboCinematic=new ComboCinematic();
  private readonly campOwners=new Map<string,FactionId|null>();
  private effects:{event:BattleEvent;created:number;blockAt?:number;change?:CaptureChange;owner:string|null|undefined;caption?:string|null;uniform?:Pick<Army,'troopType'|'faction'>}[]=[];
  private board={x:0,y:0,k:1,kx:1};
  private grid?:FieldProjection;
  private now=0;
  private matchId:string|null=null;
  private restorationVersion=-1;
  private seenEffects=new Set<string>();
  private retreats=new RetreatPresentation();
  private armyLabels=new StableArmyLabels();
  private armyBadges?:Map<string,Rect>;
  private upgradePending=false;
  private guideTab:'troops'|'strategies'='troops';
  private picked:RewardId|null=null;
  private choosingFor:string|null=null;
  private pickedAt=0;
  private inputVersion=0;
  private renderedContext:string|null=null;
  private renderedArtRevision=(getArtRevision()+getFontRevision());
  private threats=new LastCampAlerts();
  private onThreat:()=>void;
  constructor(ctx:CanvasRenderingContext2D,session:GameSession,onThreat:()=>void=()=>{}){this.ctx=ctx;this.session=session;this.onThreat=onThreat;}
  notify(message:string):void{
    this.toastPage=this.session.page;this.toastText=message;this.toastUntil=Date.now()+1800;
    // Keep resume and result actions tappable after a reward or cancellation.
    this.toastAtTop=this.toastPage==='shop'||this.toastPage==='home'||(this.toastPage==='result'||this.toastPage==='pause')&&this.session.adPending;
  }
  events(events:BattleEvent[]):void{
    this.syncMatch();
    for(const event of events)if(['dispatch','arrival','capture','tower-shot','volley','volley-skipped','upgrade','card','fire-spread','garrison-loss','army-loss','garrison-change','overflow','production'].includes(event.type)){
      if(event.type==='capture'&&this.gesture?.relayVia===event.targetId)this.cancelLostRelay();
      const key=`${this.session.match?.battle.id}:${event.id}`;if(this.seenEffects.has(key))continue;this.seenEffects.add(key);
      const battle=this.session.match?.battle,owner=battle?.camps.find(c=>c.id===event.targetId)?.owner;
      if(event.type==='army-loss'&&(!event.targetId||!event.position||!Number.isFinite(event.position.x+event.position.y)||
        !Number.isSafeInteger(event.amount)||(event.amount??0)<=0||!Number.isSafeInteger(event.atMs)||event.atMs<0||!battle||event.atMs>battle.gameMs))continue;
      if(event.type==='card'&&event.reason==='supply'&&(!battle||!owner||event.faction!==owner||!validSupply(event.amount)||
        !Number.isSafeInteger(event.atMs)||event.atMs<0||event.atMs>battle.gameMs))continue;
      const quiet=!!this.session.profile?.settings.reducedMotion;
      let change:CaptureChange|undefined;
      if(event.type==='capture'){
        const id=event.targetId;
        if(!battle||!id||!event.faction||owner===undefined||!Number.isSafeInteger(event.atMs)||event.atMs<0||event.atMs>battle.gameMs)continue;
        const previous=this.campOwners.get(id);
        if(previous==='P'&&event.faction!=='P')this.underAttackUntil=Math.max(this.underAttackUntil,event.atMs+1400);
        this.campOwners.set(id,event.faction);
        // Only the final loss preceding elimination gets the last-city emphasis.
        const last=!!previous&&events.some(e=>e.type==='eliminated'&&e.faction===previous&&e.atMs===event.atMs)
          &&![...this.campOwners.values()].includes(previous);
        const interrupted=this.effects.some(f=>f.change&&f.event.targetId===id&&event.atMs-f.created<CAPTURE_MS);
        change={previous:interrupted||previous===event.faction?undefined:previous,last};
        if(event.faction==='P'){
          this.microShake={until:event.atMs+140,amp:2.5};
          this.captureStreak=event.atMs-this.lastCaptureAt<=9000?this.captureStreak+1:1;
          this.lastCaptureAt=event.atMs;
          if(this.captureStreak>=2){
            const text=this.captureStreak===2?'✦ 连夺二城！ ✦':this.captureStreak===3?'✦ 三连破城！ ✦':`✦ 势如破竹 · ${this.captureStreak}连夺！ ✦`;
            this.streakBanner={text,at:event.atMs};
          }
        }
        this.effects=this.effects.filter(f=>f.event.targetId!==id||f.event.type==='arrival'&&f.event.atMs===event.atMs||
          (!f.event.rampartBlocked&&!['rampart','mobilize','supply'].includes(f.event.reason??'')&&f.event.type!=='capture'&&f.event.type!=='arrival'));
      }else if((event.type==='arrival'||event.type==='garrison-loss')&&owner==='P'&&event.faction&&event.faction!=='P'){
        this.underAttackUntil=Math.max(this.underAttackUntil,event.atMs+1100);
      }
      let delay=!quiet&&event.reason==='barrage'?BARRAGE_FLIGHT_MS:0;
      if(!quiet&&event.type==='card'&&(event.reason==='barrage'||event.reason==='feint')){
        this.microShake={until:event.atMs+delay+180,amp:3.5};
      }
      if(!quiet&&event.reason==='tower-shot'&&event.type!=='army-loss'&&battle){
        // City receipts wait for the projectile. Marching losses must coincide with the count change.
        for(const shot of events)if(shot.type==='tower-shot'&&shot.atMs===event.atMs&&shot.targetId===event.targetId&&
          (shot.ability==='stone'||shot.ability==='tower'))delay=Math.max(delay,CITY_FLIGHT_MS[shot.ability]);
      }
      const block=rampartHit(event);
      const flight=!block||quiet?0:event.type==='volley'||event.reason==='volley'?CITY_FLIGHT_MS.volley:
        event.type==='tower-shot'&&(event.ability==='tower'||event.ability==='stone')?CITY_FLIGHT_MS[event.ability]:delay;
      if(battle){
        this.strategyFeedback.consume(battle,event,quiet,flight);
        const chargeReceipt=event.type==='garrison-change'&&event.reason==='arrival'&&events.some(e=>
          e.atMs===event.atMs&&e.targetId===event.targetId&&chargeImpact(e)&&e.defenderLoss===-event.amount!);
        if(!chargeReceipt)this.troopGains.consume(event,owner??null,event.atMs,this.strategyFeedback.boosted(battle,event),delay);
        this.crossScreen.consume(battle,event,quiet);
      }
      if(event.type!=='production'){
        if(this.effects.length>=100)this.effects.shift();
        const uniform=!quiet&&event.type==='army-loss'&&event.targetId
          ?this.retreats.lastUniform(event.targetId):undefined;
        // Put a surprise capture in the usual +1 receipt instead of adding another floater.
        const impact=change&&event.faction==='P'?events.find(e=>e.siege&&e.targetId===event.targetId&&e.atMs===event.atMs&&e.faction==='P'):undefined;
        this.effects.push({event,created:event.atMs+delay,owner,uniform,change,blockAt:block?event.atMs+flight:undefined,
          caption:impact?siegeCaption(impact):battle&&!change?combatCaption(event,battle,events):null});
      }
    }
    if(this.seenEffects.size>400)this.seenEffects=new Set([...this.seenEffects].slice(-200));
    const battle=this.session.match?.battle;
    if(battle)this.strategyFeedback.observe(battle);
    if(battle)this.comboCinematic.consume(battle,events);
    if(battle)this.particles.consume(battle,events,!!this.session.profile?.settings.reducedMotion);
    if(battle)this.cityFeedback.consume(battle,events,!!this.session.profile?.settings.reducedMotion);
    if(battle)this.retreats.consume(battle,events,!this.session.profile?.settings.reducedMotion);else this.retreats.reset();
  }
  private syncMatch():void {
    const restored=this.restorationVersion!==this.session.restorationVersion;
    if(restored||this.matchId!==this.session.match?.battle.id){
      this.cityFeedback.reset();this.campOwners.clear();this.forecast=undefined;
      this.matchId=this.session.match?.battle.id??null;this.restorationVersion=this.session.restorationVersion;
      if(this.terrainLayer){this.terrainLayer.image.width=0;this.terrainLayer.image.height=0;}
      this.crossScreen.reset();this.strategyFeedback.reset();this.particles.reset();this.decisiveAtmosphere.reset();this.chainFire.reset();this.comboCinematic.reset();this.comboLifts.clear();this.launches.clear();this.terrainLayer=undefined;this.ground=undefined;this.effects=[];this.cityHintUntil=0;this.seenEffects.clear();this.troopGains.reset();this.retreats.reset();this.armyLabels.reset();this.armyBadges=undefined;
      this.underAttackUntil=0;this.microShake=null;this.cardWasCooling.clear();this.cardReadyFlash.clear();this.captureStreak=0;this.lastCaptureAt=-99999;this.streakBanner=null;this.dailyBuffIntroDismissed=false;this.resetOrderRack();
      if(restored){this.threats=new LastCampAlerts();}
    }
  }
  private inputContext(){
    const s=this.session;
    if(s.page==='battle')return `battle|${s.match?.battle.id??''}|${this.orderCount}|${s.profile?.choice?.id??''}|${this.picked??''}|${s.profile?.generation??''}|${s.restorationVersion}`;
    const controls=s.page==='result'?[s.profile?.latestResult?.matchId,this.choosingFor,s.canRerollRewards,s.canAssistReplay,s.adPending,
      s.shareEnabled,s.sharePending,s.sharePrompt,s.profile?.latestResult?.shareCard]:
      s.page==='shop'?[s.profile?.shop,s.profile?.coins,localDayKey(s.now)]:
      s.page==='pause'?[s.battleOffers,s.match?.temporaryCard,s.adPending]:
      s.page==='guide'||s.page==='home'?[this.guideTab,s.preview]:null;
    return JSON.stringify([s.page,s.match?.battle.id,s.profile?.choice?.id,this.picked,s.profile?.generation,s.restorationVersion,controls]);
  }
  private clearInput():void {this.cancel();this.selected=null;this.cityHintUntil=0;this.modal=null;}
  cancel(id?:number):void{if(id!==undefined&&this.gesture?.id!==id)return;this.inputVersion++;this.gesture=null;this.card=null;this.forecast=undefined;}
  escape(){
    const s=this.session;
    if(s.adPending||s.sharePending)return;
    if(s.sharePrompt){s.closeShare();this.modal=null;return;}
    if(this.modal){this.modal=null;return;}
    if(s.page==='battle'){
      if(this.card||this.selected){this.clearInput();return;}
      void s.pause();
    }else if(s.page==='pause')void s.resume();
    else if(s.page==='shop')s.page=s.profile?.latestResult?'result':'home';
    else if(s.page==='settings')s.page=s.returnPage;
    else if(s.page==='guide'){
      if(s.match)s.page='pause';
      else s.page='home';
    }
    else if(s.page==='result'&&!s.profile?.choice)void s.acknowledge();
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
  private isLightInk(color:string):boolean{
    const m=/^#([0-9a-f]{6})/i.exec(color);
    if(!m)return /^#[DEFdef]/.test(color);
    const n=parseInt(m[1]!,16);
    return ((n>>16)&255)*.299+((n>>8)&255)*.587+(n&255)*.114>=130;
  }
  private text(value:string,x:number,y:number,size=16,color=COLORS.ink,weight=400,align:CanvasTextAlign='left',display=false):void{
    const c=this.ctx,rx=display?Math.round(x):x,ry=display?Math.round(y):y,fs=display?Math.round(size*2)/2:size;
    c.font=`${weight} ${fs}px ${display?displayFont():'-apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif'}`;c.fillStyle=this.panelText(color);c.textAlign=align;c.textBaseline='middle';
    if(display&&fs>=18){c.save();const light=this.isLightInk(String(c.fillStyle));c.shadowColor=light?'#000000CC':'#FFF1CE88';c.shadowBlur=light?4:1;c.shadowOffsetY=light?2:1;c.strokeStyle=light?'#642519':'#AB805455';c.lineWidth=.6;c.strokeText(value,rx+1,ry+1);c.fillText(value,rx,ry);c.restore();}else c.fillText(value,rx,ry);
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
    const tokens=(value.match(/[+\-−]?[A-Za-z0-9]+(?:[./][A-Za-z0-9]+)*%?|[\s\S]/gu)??[]).flatMap(token=>this.ctx.measureText(token).width>w?[...token]:[token]);
    let current='';for(const char of tokens){if(char==='\n'||this.ctx.measureText(current+char).width>w){
      if(char!=='\n'&&/[，。！？、；：]/.test(char)&&current.length>1){
        const tail=current.match(/[+\-−]?[A-Za-z0-9]+(?:[./][A-Za-z0-9]+)*%?$|.$/u)![0];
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
  private button(id:string,label:string,x:number,y:number,w:number,h:number,run:()=>void,style:ButtonStyle='secondary',accessibleLabel=label):void{
    const c=this.ctx,pressed=this.gesture?.region?.id===id&&!this.gesture.drag;
    const scaleDown=pressed&&!this.session.profile?.settings.reducedMotion;
    c.save();
    if(scaleDown){c.translate(x+w/2,y+h/2);c.scale(.94,.94);c.translate(-x-w/2,-y-h/2);}
    const center=drawControlFace(c,x,y,w,h,style,pressed,this.pressTravel(pressed));
    if(style==='primary'&&!pressed&&!this.session.profile?.settings.reducedMotion&&w>=70){
      const phase=(this.now%3400)/3400;
      if(phase<.26){
        const p=phase/.26,sx=x-36+(w+72)*p;
        c.save();c.beginPath();c.rect(x+3,y+3,w-6,h-6);c.clip();
        const g=c.createLinearGradient(sx-22,y,sx+22,y+h);
        g.addColorStop(0,'rgba(255,244,200,0)');g.addColorStop(.5,'rgba(255,248,214,0.12)');g.addColorStop(1,'rgba(255,244,200,0)');
        c.fillStyle=g;c.beginPath();c.moveTo(sx-12,y);c.lineTo(sx+18,y);c.lineTo(sx+2,y+h);c.lineTo(sx-28,y+h);c.closePath();c.fill();
        c.restore();
      }
    }
    const symbol=id==='pause'?'Ⅱ':id==='back'?'‹':id==='close-camp'?'×':null;
    const iconKind=(id==='ad-battle'||id==='ad-reroll'||id==='ad-assist'||id==='loan-watch')&&!label.startsWith('视频准备中')?'video'
      :id==='share-draw'&&!label.startsWith('转发中')?'share':null;
    let size=id==='primary'?Math.min(30,h*.48):id==='choose-strategy'?Math.min(25,h*.43):id.startsWith('modal-')?18:symbol?25:style==='primary'&&w>=140?20:w<90?14:16;
    const weight=style==='primary'?700:600;
    c.save();c.font=`${weight} ${size}px ${displayFont()}`;
    if(!symbol){
      const iconReserve=iconKind?Math.round(size*1.25)+6:0;
      size=Math.min(size,size*(w-20-iconReserve)/Math.max(1,c.measureText(label).width));
    }
    size=Math.max(10,Math.floor(size));
    const textY=Math.round(center);
    c.font=`${weight} ${size}px ${symbol?'sans-serif':displayFont()}`;c.textBaseline='middle';
    c.fillStyle=UI[style].text;
    if(iconKind){
      const textW=c.measureText(label).width;
      const iw=Math.round(size*1.15),ih=Math.round(size*.86),gap=5;
      const startX=Math.round(x+(w-(iw+gap+textW))/2);
      c.save();
      c.strokeStyle=UI[style].text;c.fillStyle=UI[style].text;c.lineWidth=Math.max(1.3,size*.09);
      if(iconKind==='video'){
        rounded(c,startX,textY-ih/2,iw,ih,3);c.stroke();
        c.beginPath();
        c.moveTo(startX+iw*.38,textY-ih*.26);
        c.lineTo(startX+iw*.72,textY);
        c.lineTo(startX+iw*.38,textY+ih*.26);
        c.closePath();c.fill();
      }else{
        const sx=startX+iw*.12,sy=textY-ih*.42,sw=iw*.76,sh=ih*.84;
        c.beginPath();
        c.moveTo(sx+sw*.45,sy+sh*.28);c.lineTo(sx,sy+sh*.28);c.lineTo(sx,sy+sh);c.lineTo(sx+sw*.82,sy+sh);c.lineTo(sx+sw*.82,sy+sh*.6);
        c.stroke();
        c.beginPath();
        c.moveTo(sx+sw*.35,sy+sh*.64);c.quadraticCurveTo(sx+sw*.45,sy+sh*.18,sx+sw,sy+sh*.22);
        c.stroke();
        c.beginPath();
        c.moveTo(sx+sw*.72,sy);c.lineTo(sx+sw,sy+sh*.22);c.lineTo(sx+sw*.72,sy+sh*.44);
        c.closePath();c.fill();
      }
      c.restore();
      c.textAlign='left';c.fillText(label,startX+iw+gap,textY);
    }else{
      c.textAlign='center';c.fillText(symbol??label,Math.round(x+w/2),textY);
    }
    c.restore();
    c.restore();
    if(y+h>this.viewport.top&&y<this.viewport.height-this.viewport.bottom)this.regions.push({id,label:accessibleLabel,x,y,w,h,run});
  }
  private iconButton(id:string,label:string,x:number,y:number,size:number,icon:MobileIcon,run:()=>void,caption=false):void{
    const pressed=this.gesture?.region?.id===id&&!this.gesture.drag,yy=y+(pressed?2:0);
    drawGameControl(this.ctx,x,y,size,icon,pressed);
    if(caption)this.text(label,x+size/2,yy+size+13,12,COLORS.ink,650,'center',true);
    this.regions.push({id,label,x,y,w:size,h:size+(caption?24:0),run});
  }
  /** Use the same eased top edge for the face, label and pointer region. */
  private orderY(id:ActiveCardId,y:number):number{
    if(this.card!==id)return y;
    const t=this.session.profile?.settings.reducedMotion?1:Math.max(0,Math.min(1,((this.session.match?.battle.gameMs??0)-this.cardSelectedAt)/160));
    return y-8*(1-(1-t)**3);
  }
  private dimOtherOrder(id:ActiveCardId,x:number,y:number,w:number,h:number):void{
    if(!this.card||this.card===id)return;
    this.ctx.save();this.box(x+1,y+1,w-2,h-2,'#100D0C38',4);this.ctx.restore();
  }
  private contentBox(pad=20,maxW=460):{x:number;width:number}{
    const width=Math.min(this.viewport.width-pad*2,maxW);
    return {x:(this.viewport.width-width)/2,width};
  }
  private wide(id:string,label:string,y:number,run:()=>void,primary=false):void{
    const box=this.contentBox(20,460);
    this.button(id,label,box.x,y,box.width,50,run,primary?'primary':'secondary');
  }
  private startScroll(top:number,bottom:number):number{const first=this.regions.length;this.ctx.save();this.ctx.beginPath();this.ctx.rect(0,top,this.viewport.width,bottom-top);this.ctx.clip();return first;}
  private endScroll(first:number,top:number,bottom:number,end:number,right=this.viewport.width):void{
    const feather=true;
    this.ctx.restore();this.maxScroll=Math.max(0,end+this.scroll-bottom+(feather?24:0));
    if(feather&&this.maxScroll>0){
      const c=this.ctx;c.save();
      for(const upper of [true,false]){
        if(upper?this.scroll<=0:this.scroll>=this.maxScroll)continue;
        const y=upper?top:bottom,dy=upper?20:-20,mask=c.createLinearGradient(0,y,0,y+dy);
        mask.addColorStop(0,'#21140D');mask.addColorStop(1,'#21140D00');
        c.fillStyle=mask;c.fillRect(0,y,right,dy);
      }
      c.restore();
    }
    if(this.maxScroll>0){
      const c=this.ctx,track=bottom-top-8,thumb=Math.max(28,track*track/(track+this.maxScroll));
      const tx=right-8,ty=top+4,thumbY=ty+(track-thumb)*this.scroll/this.maxScroll;
      c.save();
      rounded(c,tx,ty,4,track,2);c.fillStyle='#FFFFFF24';c.fill();
      rounded(c,tx,thumbY,4,thumb,2);c.fillStyle='#E5BC74D8';c.fill();
      c.restore();
      if(this.scroll<this.maxScroll-4&&bottom-top>=140){
        const pillW=108,pillH=20,px=(this.viewport.width-pillW)/2,py=bottom-pillH-4;
        this.box(px,py,pillW,pillH,'#21140DE8',10,'#C99F5A88');
        this.text('▾ 下滑查看更多',this.viewport.width/2,py+pillH/2,11,'#F0D39C',600,'center');
      }
    }
    this.regions=this.regions.flatMap((r,i)=>{
      if(i<first)return [r];
      // Subtracting fractional map coordinates can turn an intact 44 px target into a sub-44 px target.
      if(r.y>=top&&r.y+r.h<=bottom)return r.h>=44?[r]:[];
      const y=Math.max(top,r.y),edge=Math.min(bottom,r.y+r.h);
      return edge-y>=44?[{...r,y,h:edge-y}]:[];
    });
  }
  private returnPlaque(right:number,y:number,run:()=>void,label='返回',id='back'):void{
    const width=68,x=right-width;
    const pressed=this.gesture?.region?.id===id&&!this.gesture.drag;
    const center=drawControlFace(this.ctx,x,y+7,width,30,'quiet',pressed,this.pressTravel(pressed));
    drawMobileIcon(this.ctx,x+15,center,13,'back',this.nightPanel?'#E2C395':'#563A23');
    this.text('返回',x+43,center,15,this.nightPanel?'#F5E9D0':'#563A23',650,'center',true);
    this.regions.push({id,label,x,y,w:width,h:44,run});
  }
  private header(title:string,back:(()=>void)|null=()=>{this.session.page='home';}):number{
    const {top,width:w,rightInset=0}=this.viewport;
    const left=back?84:16,right=Math.max(16,rightInset),avail=Math.max(88,w-left-right);
    const titleWidth=Math.min(avail,Math.max(112,title.length*21+32));
    const titleX=Math.max(left,Math.min(w-right-titleWidth,(w-titleWidth)/2));
    drawInkWash(this.ctx,titleX,top+8,titleWidth,38,true,true);
    this.text(title,titleX+titleWidth/2,top+27,title.length>7?20:24,'#F5E9D0',650,'center',true);
    if(back)this.returnPlaque(80,top+5,back);
    return top+72;
  }
  private open(page:Page):void{this.session.returnPage=this.session.page==='battle'?'pause':this.session.page;if(this.session.page==='battle')void this.session.pause(page);else this.session.page=page;this.cancel();}
  private readonly project:FieldProjection=(x,y)=>{
    if(this.grid)({x,y}=this.grid(x,y));
    return {x:this.board.x+x*this.board.kx,y:this.board.y+y*this.board.k};
  };
  // Combat events carry linear world coordinates. Resolve their original road before
  // applying the board transform, including on non-uniform grids and reversed marches.
  private readonly projectOnRoad:FieldProjection=(x,y)=>{
    if(this.ground)for(const r of this.ground.routes){
      const rx=x-r.a.x,ry=y-r.a.y;
      if(Math.abs(rx*r.dy-ry*r.dx)>1e-6)continue;
      const t=(rx*r.dx+ry*r.dy)/r.length2;
      if(t>0&&t<1)return roadPoint(r.from,r.to,t,r.chain);
    }
    return this.project(x,y);
  };
  private point(c:Point):Point{return 'id' in c?this.project(c.x,c.y):this.projectOnRoad(c.x,c.y);}
  private rangePath(camp:Camp,radius:number):void{
    const c=this.ctx,p=this.point(camp),{kx,k}=this.board;
    c.beginPath();
    if(this.grid){
      // Trace the real range through the same sectors as the marching units.
      for(let i=0;i<64;i++){
        const a=i*Math.PI/32,q=this.project(camp.x+radius*Math.cos(a),camp.y+radius*Math.sin(a));
        if(i)c.lineTo(q.x,q.y);else c.moveTo(q.x,q.y);
      }
      c.closePath();
    }else if(kx===k)c.arc(p.x,p.y,radius*k,0,Math.PI*2);
    else c.ellipse(p.x,p.y,radius*kx,radius*k,0,0,Math.PI*2);
  }
  // Budget in projected pixels once per terrain layout, including the three-way stretch.
  private cityLayout(centers:Point[],k:number,width:number){
    let nearest=Infinity;
    for(let i=1;i<centers.length;i++)for(let j=0;j<i;j++)nearest=Math.min(nearest,distance(centers[i]!,centers[j]!));
    const density=centers.length>=10?.86:1;
    // Two 48px envelopes leave 14px of open road at unit scale.
    const scale=Math.min(density*Math.min(1,k,(width-16)/360),nearest/110);
    const badge=Math.max(.64,scale);
    // Prioritise legible counts on short boards. The ring reaches 26 + 22 below centre.
    return {scale,badge,radius:Math.min(48*scale,nearest-48*badge-3)};
  }
  private fieldScale(camp:Camp,k:number,side:number,sprite:ReturnType<typeof campSize>):number{
    const prop=camp.ability&&CITY_FITTINGS[camp.tier][camp.ability];
    const fitting=prop?Math.abs(prop.x)+prop.size/2:0;
    const layout=this.ground?.cityLayout;
    if(layout){
      // Tier III already has the carved wall and gilt roof in both city atlases.
      // Fit the sprite and its fittings inside the same envelope after either upgrade.
      const reach=Math.max(sprite.width/2,fitting),rise=sprite.paintHeight+cityBaseLift(camp);
      const widthLimit=camp.type==='relay'?57:50;
      return Math.min(layout.scale,widthLimit*layout.scale/sprite.width,side/reach,40*layout.scale/rise,layout.radius/Math.hypot(reach,rise));
    }
    const box=CAMP_ART_BOX[camp.tier],reach=Math.max(box.width/2,fitting);
    const rise=SITE_GAP.y/2-21-(3-camp.tier)*7;
    const height=box.height+cityBaseLift(camp);
    const base=Math.min(1.2*k,(SITE_GAP.x/2-21)*k/reach,(rise*k+CITY_FEET_Y)/height);
    // The ambush marker stops growing at 19 screen pixels even on tall boards.
    const scale=this.board.k;
    // Reserve a visible height step for each remaining upgrade on compact boards.
    const safeRise=this.grid?64*scale:SITE_GAP.y/2*scale-(20+(3-camp.tier)*6)*Math.min(1,scale);
    return Math.min(1.18*base,side/reach,safeRise/height);
  }
  private campVisual(camp:Camp){
    const p=this.point(camp),spaced=spacedSites(this.session.match?.battle.topology);
    const artScale=Math.min(this.board.k,(this.viewport.width-16)/360);
    const side=Math.min(p.x,this.viewport.width-p.x)-2;
    const box=campSize(camp.type,camp.tier),ship=camp.id.startsWith('A05-')&&linkedShips(camp.id).length>0;
    const size=spaced?28*this.fieldScale(camp,artScale,side,box):Math.max(20,30*this.board.k)*1.12,scale=size/28;
    const width=scale*(ship?48+camp.tier*8:box.width);
    const feet=p.y+CITY_FEET_Y,wall=feet-cityBaseLift(camp)*scale;
    const naturalHeight=feet-wall+(ship?width*.78:box.paintHeight*scale);
    // Fixed lesson sites have no fieldScale budget. Fit the paint without shrinking the drag target.
    const maxScale=spaced||camp.tier===3?1.2:camp.tier===2?1:.86;
    const safeHeight=spaced&&!this.grid&&!this.ground?.cityLayout?(SITE_GAP.y/2-20-6*(3-camp.tier))*this.board.k:Infinity;
    const fit=Math.min(1,maxScale*this.board.k/scale,(feet-this.viewport.top-82)/naturalHeight,safeHeight/naturalHeight);
    const roof=feet-naturalHeight*fit,top=spaced?roof:feet-naturalHeight;
    return {size,scale,fit,feet,y:feet-22*scale,top,roof,width};
  }
  private campUpgradeReady(camp:Camp):boolean{return camp.owner==='P'&&camp.tier<3&&camp.garrison>=upgradeRule(this.session.match!.battle,camp,factionOf(this.session.match!.battle,camp.owner)).threshold;}
  private get openingCueTop():number{
    const {height,top,bottom}=this.viewport;
    return height-bottom-this.footerHeight-fieldOrderLift(height,top,bottom)-28;
  }
  private campBadge(camp:Camp){
    // Keep taps stable when the opening cue fades.
    const p=this.point(camp),k=this.board.k;
    const badge=cityBadgeLayout(this.ctx,camp,p,k,this.viewport.width,this.openingCueTop);
    if(spacedSites(this.session.match?.battle.topology)){
      const ratio=Math.min(1,(this.ground?.cityLayout?.badge??Math.max(.76,k))/badge.scale);
      badge.scale*=ratio;badge.width*=ratio;
      const reach=(badge.right-badge.left)*ratio/2;
      badge.x=p.x;badge.left=p.x-reach;badge.right=p.x+reach;
      badge.y=Math.min(badge.y,p.y+26*badge.scale);
    }
    return badge;
  }
  private get cardHintY():number{
    const top=this.viewport.top,b=this.session.match?.battle;
    if(b&&this.comboCinematic.slots(b.gameMs))return top+106;
    // Compact boards temporarily use the standings row, leaving northern roads playable.
    if(b&&this.board.k<.8&&b.armies.length>=3)return top+44;
    return top+(spacedSites(b?.topology)&&this.board.y+30*this.board.k<top+122?44:82);
  }
  private route(from:Point,to:Point,color:string,animated:boolean,valid=true):void{
    drawTacticalRoute(this.ctx,from,to,color,this.session.match!.battle.gameMs,!animated,valid);
  }
  private relayMarker(camp:Camp):Rect{
    const p=this.campBadge(camp);
    const {width,height,top,bottom}=this.viewport;
    const limit=height-bottom-this.footerHeight-fieldOrderLift(height,top,bottom)-30;
    const y=p.y+badgeRadius(camp.tier)*p.scale+4;
    const x=y>limit?(p.x<width/2?p.right+5:p.left-59):p.x-27;
    return {x:Math.max(4,Math.min(width-58,x)),y:Math.min(y,limit),w:54,h:20};
  }

  private touchRadius(camp:Camp):number{
    const p=this.point(camp);
    let radius=1.2*Math.max(28,this.campVisual(camp).size);
    for(const other of this.session.match!.battle.camps)if(other!==camp)radius=Math.min(radius,.42*distance(p,this.point(other)));
    return radius;
  }
  private campAt(x:number,y:number,padding=0,allowed?:string[]):Camp|null{
    const candidates=this.session.match?.battle.camps.map(c=>({c,p:this.point(c)})).filter(({c,p})=>{
      if(allowed&&!allowed.includes(c.id))return false;
      if(distance(p,{x,y})<=this.touchRadius(c)*(padding&&allowed?1.49:1))return true;
      if(padding)return false;
      // Painted roofs and the numeral are also direct touch targets.
      const badge=this.campBadge(c),visual=this.campVisual(c);
      return (Math.abs(x-p.x)<=Math.max(visual.width*visual.fit/2,22)&&y>=visual.top&&y<=p.y)||
        (x>=badge.left-3&&x<=badge.right+3&&Math.abs(y-badge.y)<=Math.max(14,badgeRadius(c.tier)*badge.scale));
    }).sort((a,z)=>distance(a.p,{x,y})-distance(z.p,{x,y}));
    return candidates?.[0]?.c??null;
  }
  private dragTarget(x:number,y:number,sourceId:string,via?:string):Camp|null{
    const b=this.session.match!.battle,origin=b.camps.find(c=>c.id===(via??sourceId));
    if(!origin)return null;
    const allowed=neighbors(b,origin.id),hit=this.campAt(x,y);
    if(hit&&hit.id!==origin.id)return (!via||allowed.includes(hit.id))&&hit.id!==sourceId?hit:null;
    const from=this.point(origin),len=distance(from,{x,y});
    if(len<28||via&&hit===origin)return via?origin:null;
    const direct=this.campAt(x,y,1,allowed.filter(id=>id!==sourceId));
    if(direct)return direct;
    let best:Camp|null=null,score=Math.cos(Math.PI/12);
    for(const site of b.camps){
      if(!allowed.includes(site.id)||site.id===sourceId)continue;
      const p=this.point(site),d=distance(from,p);
      const cos=((x-from.x)*(p.x-from.x)+(y-from.y)*(p.y-from.y))/(len*d);
      if(cos>score&&len<=d+this.touchRadius(site)){best=site;score=cos;}
    }
    return best;
  }
  private resolveDragRoute(b:Battle,g:Gesture,source:Camp,target:Camp|null):{directOnly:boolean;viaId?:string}{
    if(g.relayVia)return {directOnly:true};
    if(!target||target.id===source.id)return {directOnly:false};
    const sourceNeighbors=neighbors(b,source.id);
    if(!sourceNeighbors.includes(target.id))return {directOnly:false};
    const viaCamps=b.camps.filter(c=>c.owner==='P'&&c.id!==source.id&&c.id!==target.id&&sourceNeighbors.includes(c.id)&&neighbors(b,c.id).includes(target.id));
    if(!viaCamps.length)return {directOnly:false};
    // Preserve quick-swipe multi-city coordinated dispatch when a friendly neighbor of target was swiped.
    if(g.chainSources?.some(id=>id!==source.id&&id!==target.id&&neighbors(b,id).includes(target.id))){
      g.routePref={targetId:target.id,directOnly:true};
      return {directOnly:true};
    }
    const pA=this.point(source),pC=this.point(target);
    const isChain=(aId:string,zId:string)=>b.mapId==='A05'&&linkedShips(aId).includes(zId);
    const directChain=isChain(source.id,target.id);
    const viaPoints=viaCamps.map(c=>({camp:c,p:this.point(c),chainA:isChain(source.id,c.id),chainC:isChain(c.id,target.id)}));
    const distDirect=(pt:Point)=>roadDistance(pt,pA,pC,0,directChain);
    const distVia=(pt:Point,v:typeof viaPoints[number])=>Math.min(roadDistance(pt,pA,v.p,0,v.chainA),roadDistance(pt,v.p,pC,0,v.chainC));
    const prev=g.routePref?.targetId===target.id?g.routePref:undefined;
    const nearCenter=distance(g.point,pC)<=10;
    if(nearCenter&&prev)return {directOnly:prev.directOnly,viaId:prev.viaId};
    let dDirect:number,bestVia:Camp|undefined,bestViaDist=Infinity;
    if(!nearCenter&&distance(g.point,pA)>10){
      dDirect=distDirect(g.point);
      for(const v of viaPoints){
        const d=distVia(g.point,v);
        if(d<bestViaDist){bestViaDist=d;bestVia=v.camp;}
      }
    }else{
      const mid=(g.dragPath??[]).filter(pt=>distance(pt,pA)>10&&distance(pt,pC)>10).slice(-12);
      if(!mid.length){
        g.routePref={targetId:target.id,directOnly:true};
        return {directOnly:true};
      }
      dDirect=mid.reduce((sum,pt)=>sum+distDirect(pt),0)/mid.length;
      for(const v of viaPoints){
        const d=mid.reduce((sum,pt)=>sum+distVia(pt,v),0)/mid.length;
        if(d<bestViaDist){bestViaDist=d;bestVia=v.camp;}
      }
    }
    const margin=prev?5:0;
    let next:{directOnly:boolean;viaId?:string};
    if(prev){
      if(prev.directOnly){
        next=bestVia&&bestViaDist+margin<dDirect?{directOnly:false,viaId:bestVia.id}:{directOnly:true};
      }else{
        next=dDirect+margin<bestViaDist?{directOnly:true}:bestVia?{directOnly:false,viaId:bestVia.id}:{directOnly:true};
      }
    }else{
      next=bestVia&&bestViaDist<dDirect?{directOnly:false,viaId:bestVia.id}:{directOnly:true};
    }
    g.routePref={targetId:target.id,...next};
    return next;
  }
  draw(now:number):void{
    this.now=now;this.noticeBounds=null;const s=this.session,c=this.ctx,{width:w,height:h}=this.viewport;
    if(s.page!==this.toastPage)this.toastUntil=0;
    this.nightPanel=s.page!=='home'&&s.page!=='battle';
    const artRevision=(getArtRevision()+getFontRevision());
    if(this.renderedArtRevision!==artRevision){this.inputVersion++;this.gesture=null;this.renderedArtRevision=artRevision;}
    if(s.page!==this.previousPage){
      this.clearInput();this.maxScroll=0;
      this.scroll=0;
      this.previousPage=s.page;this.pageStarted=now;this.picked=null;this.choosingFor=null;
    }
    const context=this.inputContext();
    if(this.renderedContext!==context)this.clearInput();
    this.renderedContext=context;
    this.syncMatch();
    if(this.gesture?.source&&s.match?.battle.camps.find(c=>c.id===this.gesture!.source)?.owner!=='P')this.cancel();
    this.regions=[];c.clearRect(0,0,w,h);c.fillStyle=COLORS.paper;c.fillRect(0,0,w,h);
    if(!this.viewportUsable){
      this.clearInput();if(s.page==='battle')void s.suspend();
      drawDeskScene(c,w,h,'order-archive','#211008AB');
      this.box(8,10,w-16,h-20,'#21150FEB',3,'#BD9258');
      this.box(12,14,w-24,h-28,'#27180D77',3,'#775737');
      drawArt(c,'nav-lessons',w/2-27,h/2-94,54,54);
      this.text('当前窗口过小',w/2,h/2,Math.min(17,(w-34)/7),'#FFE1A7',600,'center');
      this.text('请竖屏使用或调大窗口',w/2,h/2+26,Math.min(15,(w-34)/11),'#FFE1A7',500,'center');return;
    }
    if(s.page!=='battle'&&s.page!=='home'&&s.page!=='loading')drawDeskScene(c,w,h,s.page==='result'?'order-archive':'field-tent','#140A05B5');
    if(s.page==='loading'){
      c.fillStyle='#24150E';c.fillRect(0,0,w,h);
      drawArt(c,'home',0,0,w,h,'cover');
      const shade=c.createLinearGradient(0,0,0,h);
      shade.addColorStop(0,'#29150873');shade.addColorStop(1,'#150B04CF');c.fillStyle=shade;c.fillRect(0,0,w,h);
    }
    if(s.page==='loading'){
      const titleWidth=Math.min(w-40,240);
      drawCourtyardHeading(c,(w-titleWidth)/2,h*.38-27,titleWidth,54);
      this.text(GAME_TITLE,w/2,h*.38,34,'#F4DFC0',750,'center',true);
      const art=getArtStatus(),x=Math.max(22,(w-282)/2),y=h*.66;
      this.box(x,y,w-2*x,12,'#231409',5,'#BB8448');
      c.fillStyle='#F4A246';c.fillRect(x+3,y+3,(w-2*x-6)*(art.ready+art.failed)/Math.max(1,art.total),6);
      this.text(art.failed?'部分画面暂用简图':`载入画面 ${art.ready}/${art.total}`,w/2,y+32,13,'#FFE0A3',500,'center');
      const tips=[`破城减冷却 ${ENGAGEMENT_V1.captureCooldownMs/1000} 秒`,'拖到远城，可借道己城直达','拖到己城稍停可续派','点亮城升级，长按看详情'];
      this.text('提示：'+tips[Math.floor((now-this.pageStarted)/3200)%tips.length],w/2,y+62,w<340?11:13,'#FCE5BE',500,'center');
      const noticeSize=Math.min(11,Math.max(9,(w-24)/26)),noticeBottom=h-this.viewport.bottom-14;
      this.text('抵制不良游戏，拒绝盗版游戏。注意自我保护，谨防受骗上当。',w/2,noticeBottom-noticeSize-4,noticeSize,'#D9C3A3C8',400,'center');
      this.text('适度游戏益脑，沉迷游戏伤身。合理安排时间，享受健康生活。',w/2,noticeBottom,noticeSize,'#D9C3A3C8',400,'center');
    }
    else if(s.page==='battle')this.battle(!s.match?.battle.result);
    else if(s.page==='recovery')this.recovery();
    else this.pages();
    if(s.page!=='battle'&&this.toastText&&Date.now()<this.toastUntil&&!this.modal){
      const homeTop=s.page==='home'&&this.toastAtTop;
      const y=homeTop?this.fullWidthTop+Math.round((h-this.fullWidthTop-this.viewport.bottom)*.22):this.toastAtTop?this.viewport.top:h-this.viewport.bottom-105;
      const span=homeTop?Math.min(w-32,420):w-(s.page==='shop'?86:16)-Math.max(16,this.toastAtTop?this.viewport.rightInset??0:0);
      const x=homeTop?(w-span)/2:s.page==='shop'?86:16;
      this.box(x,y,span,44,'#21160DF5',5,'#D0AA6C');
      this.text(this.toastText,x+span/2,y+22,Math.min(14,(span-12)/this.toastText.length),'#FFE3AC',500,'center');
      this.noticeBounds={x,y,w:span,h:44};
    }
    if(s.sharePrompt&&!this.modal)this.modal={share:s.sharePrompt};
    if(this.modal)this.drawModal();
    const modal=this.modal;
    this.regions=this.regions.map(region=>({...region,run:()=>{
      if(!s.adPending&&context===this.inputContext()&&this.modal===modal&&(!s.busy||s.page==='battle'))region.run();
    }}));
  }
  private pages():void {
    switch(this.session.page){
      case 'home':return this.home();
      case 'shop':return this.shop();
      case 'guide':return this.guide();
      case 'settings':return this.settings();
      case 'pause':return this.pauseMenu();
      case 'result':return this.result();
    }
  }
  private enterGuide(tab:GameView['guideTab']):void{
    this.guideTab=tab;this.scroll=this.maxScroll=0;
    this.session.page='guide';
  }
  private orderKind(id:ActiveCardId):AccessKind{
    const s=this.session;
    // Borrowed cards use the plain mount, with their own badge instead of inventory.
    return s.match?.temporaryCard===id?'charges':s.match?.cardKinds?.[id]??accessKind(s.profile!.strategies[id],s.now);
  }
  private accessLabel(id:ActiveCardId):string{
    const s=this.session,card=s.profile!.strategies[id],now=s.now;
    if(s.match?.temporaryCard===id)return '本局限定';
    const kind=this.orderKind(id);
    if(kind==='charges')return `次卡剩 ${card.charges} 次`;
    if(card.expiresAtMs<=now)return GRADES[kind].name+'·本局';
    const ms=card.expiresAtMs-now;
    const left=ms>=DAY_MS*2?Math.floor(ms/DAY_MS)+' 天':ms>=3600000?Math.floor(ms/3600000)+' 时':Math.ceil(ms/60000)+' 分';
    return GRADES[kind].name+' '+left;
  }
  private comboSummary(id:ActiveCardId):string{
    return COMBO_RECIPES.filter(r=>r.first===id||r.second===id)
      .map(r=>`\n连携：配${CARDS[r.first===id?r.second:r.first].name}→${r.name}`).join('');
  }
  private rankBar(x:number,y:number,w:number,h:number,progress:number):void{
    this.box(x,y,w,h,'#100905',h/2,'#886136');
    if(progress>0)this.box(x+1,y+1,(w-2)*progress,h-2,'#F0B858',h/2);
  }
  // Full-width headings sit below the shared WeChat menu row (up to 34 px).
  private get fullWidthTop():number{return this.viewport.top+(this.viewport.rightInset?36:0);}
  private home():void{
    const s=this.session,p=s.profile!,c=this.ctx,{width:w,height:h,bottom}=this.viewport,top=this.fullWidthTop;
    const span=h-top-bottom,cx=w/2,reduced=p.settings.reducedMotion;
    const compact=span<520;
    drawArt(c,'home',0,0,w,h,'cover');
    drawHomeAtmosphere(c,w,h,this.now,reduced);
    if(!this.homeShade||this.homeShade.h!==h){
      const g=c.createLinearGradient(0,0,0,h);
      g.addColorStop(0,'#100A0ABB');g.addColorStop(.27,'#20110418');
      g.addColorStop(.57,'#15090100');g.addColorStop(.81,'#130905AE');g.addColorStop(1,'#0C0605F5');
      this.homeShade={h,g};
    }
    c.fillStyle=this.homeShade.g;c.fillRect(0,0,w,h);

    // The title sits in the sky. Leave the troops and the torchlit gate unobscured.
    const size=Math.min(w*.82/Math.max(3,GAME_TITLE.length),span*.136,112),cy=top+span*.106;
    c.save();c.font=`900 ${size}px ${displayFont()}`;c.textAlign='center';c.textBaseline='middle';c.lineJoin='round';
    c.shadowColor='#060201';c.shadowOffsetY=4;c.shadowBlur=9;
    c.strokeStyle='#351606';c.lineWidth=size*.068;c.strokeText(GAME_TITLE,cx,cy+2);
    c.shadowOffsetY=0;c.shadowBlur=0;
    if(!this.homeGold||this.homeGold.cy!==cy||this.homeGold.size!==size){
      const g=c.createLinearGradient(cx,cy-size*.48,cx,cy+size*.47);
      g.addColorStop(0,'#FFF9D9');g.addColorStop(.32,'#FFDF95');g.addColorStop(.64,'#F6BA57');g.addColorStop(1,'#A45216');
      this.homeGold={cy,size,g};
    }
    c.strokeStyle='#FFE6AB';c.lineWidth=1.35;c.strokeText(GAME_TITLE,cx,cy);
    c.fillStyle=this.homeGold.g;c.fillText(GAME_TITLE,cx,cy);c.restore();

    const btnH=Math.min(82,span*.112,w*.213),btnW=Math.min(w*.83,376),action=h-bottom-btnH-span*.038;
    const stripH=compact?42:48,stripY=action-(compact?8:14)-stripH;
    const navH=compact?44:48,navGap=compact?6:8,navW=(btnW-2*navGap)/3;
    const navY=stripY-navH-(compact?6:10);
    for(const [i,id,title,art] of [[0,'troops','兵种图鉴','nav-mansion'],[1,'library','策略库','nav-library'],[2,'settings','设置','switch-thumb']] as const){
      const x=cx-btnW/2+i*(navW+navGap),y=navY;
      const pressed=this.gesture?.region?.id===id&&!this.gesture.drag,dy=pressed?2:0;
      const font=compact?12:13,icon=compact?20:24,textW=title.length*font;
      const groupW=icon+4+textW,gx=x+(navW-groupW)/2;
      this.box(x,y+dy,navW,navH,'#24130BE6',4,'#AA814C');
      c.save();c.shadowColor='#160A03';c.shadowBlur=4;c.shadowOffsetY=1;
      if(id==='settings'){
        const gcx=gx+icon/2,gcy=y+dy+navH/2,ro=icon*.4,ri=icon*.27,rc=icon*.14;
        c.beginPath();
        for(let t=0;t<16;t++){const a=t*Math.PI/8,r=t%2===0?ro:ri;const px=gcx+Math.cos(a)*r,py=gcy+Math.sin(a)*r;if(t===0)c.moveTo(px,py);else c.lineTo(px,py);}
        c.closePath();c.fillStyle='#E8BE74';c.fill();c.strokeStyle='#7A4B1A';c.lineWidth=1;c.stroke();
        c.beginPath();c.arc(gcx,gcy,rc,0,Math.PI*2);c.fillStyle='#24130B';c.fill();c.strokeStyle='#F6D79A';c.lineWidth=1;c.stroke();
      }else drawArt(c,art,gx,y+dy+(navH-icon)/2,icon,icon);
      c.restore();
      this.text(title,gx+icon+4,y+dy+navH/2,font,'#FFE7B3',650,'left',true);
      this.regions.push({id,label:title,x,y,w:navW,h:navH,run:()=>id==='settings'?this.open('settings'):this.enterGuide(id==='troops'?'troops':'strategies')});
    }
    const rank=rankProgress(rankPointsOf(p)),left=cx-btnW/2,pad=w<350?10:16;
    const mid=stripY+stripH/2,small=btnW<310,rankW=btnW*(small?.565:.53);
    this.box(left,stripY,btnW,stripH,'#190E07E3',4,'#896339');
    this.text(rank.current.name,left+pad,mid,small?15:19,'#FFE4A4',700,'left',true);
    const progressX=left+pad+(small?49:64);
    this.rankBar(progressX,mid-4,left+rankW-progressX,8,rank.progress);
    const coinsText=fmtNum(p.coins),balance='金币  '+coinsText,shopW=Math.max(44,btnW*.17),shopX=left+btnW-shopW-5;
    const balanceW=shopX-left-rankW;
    const balanceSize=Math.min(small?13:16,(balanceW-6)/(2.6+coinsText.length*.61));
    if(balanceSize>=10)this.text(balance,shopX-balanceW/2,mid,balanceSize,'#FFD17A',650,'center');
    else{
      this.text('金币',shopX-balanceW/2,mid-7,11,'#EBCB91',500,'center');
      this.text(coinsText,shopX-balanceW/2,mid+7,Math.min(14,(balanceW-3)/(coinsText.length*.61)),'#FFD17A',650,'center');
    }
    const pressed=this.gesture?.region?.id==='shop'&&!this.gesture.drag;
    const shopY=drawControlFace(c,shopX,stripY+3,shopW,stripH-6,'primary',pressed,this.pressTravel(pressed));
    this.text('商店',shopX+shopW/2,shopY,small?14:16,UI.primary.text,700,'center',true);
    this.regions.push({id:'shop',label:'策略商店，'+balance,x:left+rankW,y:mid-22,w:btnW-rankW,h:44,run:()=>{
      this.open('shop');
    }});
    const glow=reduced?0:Math.sin(this.now/610);
    c.save();c.shadowColor='#FFAD32A0';c.shadowBlur=16+glow*4;
    this.box(cx-btnW/2+6,action+4,btnW-12,btnH-9,'#C88729',4);c.restore();
    this.button('primary','开始征战',cx-btnW/2,action,btnW,btnH,()=>void s.startFormal(),'primary');
  }
  private guide():void{
    const s=this.session,{width:w,height:h,top,bottom}=this.viewport,tab=this.guideTab;
    const paused=!!s.match,end=h-bottom-10,btn=Math.max(44,Math.min(62,(end-top)*.105));
    this.returnPlaque(80,top,()=>this.escape());
    const tabs=['troops','strategies'] as const;
    const step=(w-100-(this.viewport.rightInset??0))/tabs.length;
    tabs.forEach((key,i)=>{
      const x=90+step*i,active=key===tab,title={troops:'兵种图鉴',strategies:'策略库'}[key];
      this.text(title,x+step/2,top+22,Math.min(active?20:16,(step-6)/title.length),active?'#FFDB84':'#E1C8AE',650,'center',true);
      if(active)this.box(x+step*.21,top+41,step*.58,2,'#F5C768',0);
      this.regions.push({id:'tab-'+key,label:title,pressed:active,x,y:top,w:step,h:44,run:()=>this.enterGuide(key)});
    });
    const start=top+56,limit=end-btn-12;
    if(tab==='troops')this.troops(start,limit);
    else this.library(start,limit);
    const cta=this.contentBox(18,460);
    this.button('challenge',paused?'返回暂停':'开始征战',cta.x,end-btn,cta.width,btn,()=>paused?this.escape():void s.startFormal(),'primary');
  }
  private drawDailyBuffArt(id:DailyBuffId,x:number,y:number,size:number):void{
    const c=this.ctx;
    const artId=({prod:'card-farming',speed:'card-logistics',guard:'card-fortification',strike:'buff-strike',cooldown:'buff-cooldown',spoils:'buff-spoils',thrift:'buff-thrift',granary:'buff-granary',ordnance:'buff-ordnance'} as Partial<Record<DailyBuffId,'card-farming'|'card-logistics'|'card-fortification'|'buff-strike'|'buff-cooldown'|'buff-spoils'|'buff-thrift'|'buff-granary'|'buff-ordnance'>>)[id];
    c.save();c.shadowColor='#100700A8';c.shadowOffsetY=2;c.shadowBlur=4;
    const drawn=artId?drawArt(c,artId,x,y,size,size,'contain'):false;
    c.restore();
    if(!drawn)this.drawDailyBuffEmblem(id,x+size/2,y+size/2,size*.45);
  }
  private drawDailyBuffEmblem(id:DailyBuffId,cx:number,cy:number,r:number,stacks?:number):void{
    const c=this.ctx,meta=DAILY_BUFFS[id];
    c.save();
    const bg=c.createRadialGradient(cx-r*.25,cy-r*.25,r*.12,cx,cy,r);
    bg.addColorStop(0,'#4B2D15');bg.addColorStop(.72,'#26140A');bg.addColorStop(1,'#160B05');
    c.beginPath();c.arc(cx,cy,r,0,Math.PI*2);c.fillStyle=bg;c.fill();
    c.lineWidth=Math.max(1.8,r*.09);c.strokeStyle=meta.accent;c.stroke();
    c.beginPath();c.arc(cx,cy,r*.82,0,Math.PI*2);c.lineWidth=1;c.strokeStyle='#FAD58180';c.stroke();
    this.text(meta.badge,cx,cy+(stacks?-(r*.1):0),Math.max(11,Math.round(r*.62)),'#FFF2CC',800,'center',true);
    if(stacks){
      const badgeW=Math.max(24,r*.88),badgeH=Math.max(13,r*.42);
      this.box(cx-badgeW/2,cy+r*.42,badgeW,badgeH,'#6B3510F2',3,meta.accent);
      this.text(`×${stacks}`,cx,cy+r*.42+badgeH/2,Math.max(9,Math.round(badgeH*.75)),'#FFF3C8',700,'center');
    }
    c.restore();
  }
  private dailyBuffsTab(start:number,end:number):void{
    const s=this.session,c=this.ctx,w=this.viewport.width,buffs=s.dailyBuffs;
    const pad=14,cw=w-pad*2,bannerH=46,cardH=82,gap=10;
    const totalH=bannerH+12+DAILY_BUFF_IDS.length*(cardH+gap);
    const first=totalH>end-start?this.startScroll(start,end):null;
    const top=start-this.scroll;
    this.box(pad,top,cw,bannerH,'#28180EEB',6,'#C5964CB8');
    this.text('日卡加成 · 次日零点重置',w/2,top+16,w<340?12:13,'#FFE5A3',700,'center');
    this.text(`日卡自动生效，同一种日卡最多叠加 ${MAX_DAILY_BUFF_STACKS} 层`,w/2,top+34,w<340?10:11,'#D9C09A',500,'center');
    DAILY_BUFF_IDS.forEach((id,i)=>{
      const meta=DAILY_BUFFS[id],stacks=buffs[id]??0,active=stacks>0;
      const y=top+bannerH+12+i*(cardH+gap);
      drawWarmCard(c,pad,y,cw,cardH);
      if(active){
        c.save();rounded(c,pad,y,cw,cardH,6);c.lineWidth=1.4;c.strokeStyle=meta.accent+'B8';c.stroke();c.restore();
      }
      this.drawDailyBuffEmblem(id,pad+36,y+cardH/2,24,active?stacks:undefined);
      const tx=pad+72,rightX=pad+cw-12;
      this.text(meta.name,tx,y+21,16,active?'#FFE7AA':'#E5CEAA',700,'left',true);
      const status=active?formatDailyBuffBonus(id,stacks):'未激活';
      const pillW=Math.max(58,status.length*8+14);
      this.box(rightX-pillW,y+11,pillW,20,active?'#6B3510F0':'#261B15D0',10,active?meta.accent:'#7A624B');
      this.text(status,rightX-pillW/2,y+21,11,active?'#FFF3C8':'#BFA88B',650,'center');
      const desc=`${meta.role} · 满层 ${formatDailyBuffBonus(id,MAX_DAILY_BUFF_STACKS)}（当日有效）`;
      this.text(desc,tx,y+44,w<340?11:12,'#E5D1B2',500);
      const pipW=16,pipH=6,pipGap=5,pipY=y+62;
      for(let k=0;k<MAX_DAILY_BUFF_STACKS;k++){
        this.box(tx+k*(pipW+pipGap),pipY,pipW,pipH,k<stacks?meta.accent:'#38271DC8',3,k<stacks?'#FFF1C2':'#6E543D80');
      }
      this.text(`${stacks}/${MAX_DAILY_BUFF_STACKS} 层`,rightX,pipY+3,11,active?'#FFD98A':'#9F886E',600,'right');
    });
    if(first!==null)this.endScroll(first,start,end,totalH);
  }
  private troops(start:number,end:number):void{
    const w=this.viewport.width,c=this.ctx,available=end-start,height=Math.max(304,available);
    this.scroll=Math.min(this.scroll,height-available);
    const first=height>available?this.startScroll(start,end):null,top=start-this.scroll;
    const edge0=Math.min(16,(w-264)/2),width=Math.min(w-edge0*2,460),edge=(w-width)/2,gap=Math.min(12,height*.018);
    const diagram=height*.21,footer=height*.18,col=(width-gap)/2,row=(height-diagram-footer-3*gap)/2;
    const small=row<110,font=Math.min(small?11:14,col*.086);
    // Only cavalry attacking a defended camp has a type-specific impact modifier.
    drawWarmCard(c,edge,top,width,diagram);
    const size=Math.min(width*.22,diagram*.6);
    for(const [i,[sprite,name]] of ([['camp-fort-1','铁卫营'],['unit-cavalry','骑兵'],['camp-archery-1','弓兵营']] as const).entries()){
      const cx=edge+width*(.14+i*.36);
      drawArt(c,sprite,cx-size/2,top+diagram*.075,size,size,'bottom');
      this.text(name,cx,top+diagram*.8,font+2,'#FFE7B4',650,'center',true);
      if(i===2)continue;
      const mid=cx+width*.18,plate=width*.175;
      drawPanelTitle(c,mid-plate/2,top+diagram*.34,plate,font+11);
      this.text('克制 →',mid,top+diagram*.34+(font+11)/2,font,'#FFDB89',700,'center');
    }
    const units=Object.values(CAMP_CONFIG),fastest=Math.max(...units.map(u=>u.speed)),most=Math.max(...units.map(u=>asNumber(u.rate)));
    const traits={barracks:'产兵最快',archery:'远程齐射',relay:'极速突袭',fort:'守城减伤'};
    for(const [i,key] of (['barracks','archery','relay','fort'] as const).entries()){
      const unit=CAMP_CONFIG[key],x=edge+i%2*(col+gap),y=top+diagram+gap+Math.floor(i/2)*(row+gap);
      const art=Math.min(row*.49,col*.47),cx=x+col*.71;
      drawWarmCard(c,x,y,col,row);
      drawArt(c,`unit-${unit.troop}`,x+col*.27-art/2,y+row*.30-art/2,art,art);
      this.text(key==='fort'?'铁卫':unit.troopName,cx,y+row*.205,Math.min(26,col*.15,row*.21),'#FFE2A2',700,'center',true);
      this.text(traits[key],cx,y+row*.426,font,'#EBC896',600,'center');
      const rate=asNumber(unit.rate);
      const metrics=[
        ['card-farming','产速',rate/most,+(rate*asNumber(BASE_PRODUCTION)).toFixed(2)+'/秒','#F1BC58'],
        ['card-march','移速',unit.speed/fastest,String(unit.speed*MOVEMENT.base),'#89CBB6'],
      ] as const;
      for(const [j,[icon,label,fraction,value,color]] of metrics.entries()){
        const cy=y+row*(.655+j*.195),left=x+col*.065,right=x+col*.935,side=Math.min(row*.17,font*1.5);
        const bar=left+side+2*font+6,length=right-bar-font*4,thickness=Math.min(7,row*.05);
        drawArt(c,icon,left,cy-side/2,side,side);
        this.text(label,left+side+2,cy,font,'#E8D4B5',550);
        this.box(bar,cy-thickness/2,length,thickness,'#100A07',2,'#715034');
        this.box(bar,cy-thickness/2,length*fraction,thickness,color,2);
        this.text(value,right,cy,font,'#FFF0D5',600,'right');
      }
    }
    const y=top+height-footer,head=footer>=76?22:0,area=footer-head,step=width/6;
    if(head)this.text('城防设施',w/2,y+8,14,'#E8C99B',600,'center',true);
    this.box(edge,y+head,width,area,'#1F130CE3',4,'#926638');
    for(const [i,key] of (['tower','stone','wood','fire','drum','grain'] as const).entries()){
      const x=edge+step*i,ability=CITY_ABILITIES[key],size=Math.min(step-6,area*.58);
      drawArt(c,`badge-${key}`,x+step/2-size/2,y+head+area*.37-size/2,size,size);
      this.text(['箭塔','投石车','木垒','火油','战鼓','粮仓'][i]!,x+step/2,y+head+area*.795,Math.min(14,step*.27),'#FFF0CC',600,'center');
      this.regions.push({id:'facility-'+key,label:ability.name,x,y:y+head,w:step,h:area,run:()=>{
        this.modal={title:ability.name,body:ability.description,label:'知道了',single:true,run:()=>{}};
      }});
    }
    // The facility rack already has a bottom inset. Omit endScroll's 24px tail.
    if(first!==null)this.endScroll(first,start,end,top+height-24);
    else this.maxScroll=0;
  }
  private strategyHeading(title:string,sub:string,margin:number,y:number):void{
    const w=this.viewport.width;
    this.text(title,margin+2,y,Math.min(20,w*.052),'#FFDC94',700,'left',true);
    if(sub)this.text(sub,w-margin-2,y,Math.min(13,w*.036),'#E5C8A0',550,'right');
  }
  private library(start:number,end:number):void{
    const available=end-start,tight=available<560,compact=available<660;
    const c=this.ctx,w=this.viewport.width,inner=Math.min(w-32,460),margin=(w-inner)/2,gap=tight?5:compact?6:9;
    const col=(inner-3*gap)/4,rows=Math.ceil(SELECTABLE_ACTIVE_IDS.length/4);
    const row=Math.min(tight?92:compact?104:120,col+(tight?20:28)),headingH=tight?28:compact?34:40,buffH=tight?45:compact?50:54;
    const gridH=rows*(row+gap)-gap,buffsH=DAILY_BUFF_IDS.length*(buffH+gap)-gap;
    const total=headingH*2+gridH+gap+buffsH;
    const first=total>available?this.startScroll(start,end):null;
    this.scroll=Math.min(this.scroll,first===null?0:total-available+24);
    const top=start-this.scroll,gridY=top+headingH,buffY=gridY+gridH+gap+headingH;
    this.strategyHeading('主动策略','',margin,gridY-headingH/2);
    for(const [i,id] of SELECTABLE_ACTIVE_IDS.entries()){
      const x=margin+i%4*(col+gap),y=gridY+Math.floor(i/4)*(row+gap),cx=x+col/2;
      const nameSize=Math.min(16,(col-8)/4),artH=row-nameSize-14;
      drawOrderMaterial(c,x,y,col,row,'charges',0,true,false);
      drawStrategyIllustration(c,x+3,y+4,col-6,artH,id,false,false);
      this.text(CARDS[id].name,cx,y+row-10-nameSize/2,nameSize,'#FFEDC9',700,'center',true);
      this.regions.push({id:'select-'+id,label:CARDS[id].name,x,y,w:col,h:row,run:()=>{this.modal={reference:id};}});
    }
    this.strategyHeading('日卡加成','次日零点重置',margin,buffY-headingH/2);
    const buffArt=Math.min(44,buffH-6);
    for(const [i,id] of DAILY_BUFF_IDS.entries()){
      const meta=DAILY_BUFFS[id],y=buffY+i*(buffH+gap);
      const effect=meta.role+' · 满层 '+formatDailyBuffBonus(id,MAX_DAILY_BUFF_STACKS);
      drawWarmCard(c,margin,y,inner,buffH);
      this.drawDailyBuffArt(id,margin+10,y+(buffH-buffArt)/2,buffArt);
      this.text(meta.name,margin+20+buffArt,y+buffH/2-(tight?8:10),tight?14:15,'#FFE7AA',700,'left',true);
      this.text(effect,margin+20+buffArt,y+buffH/2+(tight?9:10),w<340?11:12,'#E5D1B2',500);
      this.regions.push({id:'daily-buff-'+id,label:meta.name+'，'+effect,x:margin,y,w:inner,h:buffH,run:()=>{this.modal={reference:id};}});
    }
    if(first!==null)this.endScroll(first,start,end,top+total,Math.min(w,margin+inner+12));
    else this.maxScroll=0;
  }
  private shopArt(id:RewardId,x:number,y:number,size:number):void{
    if(isDailyBuffId(id))this.drawDailyBuffArt(id,x,y,size);
    else drawStrategyIllustration(this.ctx,x,y,size,size,id,false,false);
  }
  private shop():void{
    const s=this.session,p=s.profile!,c=this.ctx,{width:w,height:h,top,bottom}=this.viewport;
    const narrow=w<340,pad=narrow?12:16,width=Math.min(w-2*pad,460),edge=(w-width)/2,short=h-top-bottom<650;
    const start=this.header('策略商店',()=>this.escape())-10,end=h-bottom-10,now=s.now;
    const menu=!!this.viewport.rightInset;
    const balanceWidth=menu?width/2:Math.min(width/2,w/2-66-pad);
    const coinsText=fmtNum(p.coins);
    this.text('金币  '+coinsText,edge+width,menu?start+22:top+27,Math.min(16,balanceWidth/(2.6+coinsText.length*.61)),'#FFD681',650,'right');
    const offers=p.shop?.offers??[],purchased=p.shop?.purchased,gap=short?6:10;
    const listY=start+48;
    const status=!offers.length?`每局刷新 ${SHOP_SIZE} 张`:purchased?'下局刷新':'本局限购 1 张';
    this.text(status,menu?edge:w/2,start+22,narrow?14:16,'#F3D297',600,menu?'left':'center',true);
    const stock=s.dailyBuffs,charges=SELECTABLE_ACTIVE_IDS.filter(id=>p.strategies[id].charges>0);
    const buffs=DAILY_BUFF_IDS.filter(id=>stock[id]);
    const labelW=narrow?40:46,stockCols=narrow?3:4,buffCols=width-labelW>=285?5:stockCols;
    const stockRow=Math.max(62,Math.min(74,Math.floor((end-listY)/9)));
    const stockH=(count:number,columns:number)=>Math.max(1,Math.ceil(count/columns))*stockRow;
    // Reserve space for a full collection so buying a card never shifts the offers.
    const reserve=stockH(SELECTABLE_ACTIVE_IDS.length,stockCols)+stockH(DAILY_BUFF_IDS.length,buffCols)+68;
    const row=Math.max(80,Math.min(112,Math.floor((end-listY-reserve-(SHOP_SIZE-1)*gap)/SHOP_SIZE)));
    const emptyH=84;
    const gridH=offers.length?offers.length*(row+gap)-gap:emptyH;
    const buffsColsActual=buffs.length>stockCols?buffCols:stockCols;
    const total=gridH+56+stockH(charges.length,stockCols)+12+stockH(buffs.length,buffsColsActual)+12;
    const overflow=total>end-listY;
    this.scroll=Math.min(this.scroll,overflow?total-(end-listY)+24:0);
    const first=overflow?this.startScroll(listY,end):null;
    const gridY=listY-this.scroll;
    if(!offers.length){
      drawWarmCard(c,edge,gridY,width,emptyH);
      this.text('完成一局对战后刷新策略商品',edge+width/2,gridY+emptyH/2-11,15,'#F3D297',650,'center',true);
      this.text(`每次刷新 ${SHOP_SIZE} 张，本局限购 1 张`,edge+width/2,gridY+emptyH/2+13,12,'#D5BC96',500,'center');
    }
    for(const [i,id] of offers.entries()){
      const y=gridY+i*(row+gap),offer=shopOffer(p,id,now)!,daily=isDailyBuffId(id);
      const name=daily?DAILY_BUFFS[id].name:CARDS[id].name,type=daily?'日卡':'次卡';
      const key='offer-'+id,pressed=this.gesture?.region?.id===key&&!this.gesture.drag;
      const cy=y+row/2+this.pressTravel(pressed),side=Math.min(row-16,width*.235);
      const priceW=narrow?68:86,priceX=edge+width-priceW-10;
      const tx=edge+side+14,tw=priceX-tx-6;
      const bought=purchased===id,locked=!!purchased&&!bought;
      const price=bought?'已购买':offer.full?'已满':fmtNum(offer.price)+' 金币';
      const effect=daily?formatDailyBuffBonus(id,1):REWARD_EFFECT[id];
      c.save();
      if(locked)c.globalAlpha*=.58;
      drawWarmCard(c,edge,cy-row/2,width,row);
      this.shopArt(id,edge+8,cy-side/2,side);
      const font=Math.min(21,(tw-4)/6),baseDesc=narrow?12:13;
      c.font=`500 ${baseDesc}px -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif`;
      const effectW=c.measureText(effect).width;
      const descSize=effectW>tw&&effectW<=tw*1.16?Math.max(10.5,Math.floor(baseDesc*tw/effectW*10)/10):baseDesc;
      const lines=effectW<=tw*1.16?[effect]:this.lines(effect,tw,descSize);
      const multi=lines.length>1;
      this.text(name,tx,cy-(multi?17:12),font,'#FFEDC6',700,'left',true);
      this.text(type,tx+font*4+5,cy-(multi?16:11),Math.min(14,font*.85),daily?'#FFD37F':'#DBBF99',600);
      lines.forEach((line,j)=>this.text(line,tx,cy+(multi?14:15)+(j-(lines.length-1)/2)*14,descSize,'#E2CCA6',500));
      const canBuy=offer.affordable&&!offer.full&&!purchased;
      const center=purchased?cy:drawControlFace(c,priceX,cy-18,priceW,36,canBuy?'primary':'quiet',pressed);
      this.text(price,priceX+priceW/2,center,narrow?14:16,canBuy?UI.primary.text:bought?'#FFDA82':'#D9C19B',650,'center');
      c.restore();
      if(!purchased)this.regions.push({id:key,label:[name,type,price].join('，'),x:edge,y,w:width,h:row,run:()=>{this.modal={purchase:id};}});
    }
    const heading=gridY+gridH+30,stockY=heading+26;
    drawPanelTitle(c,edge,heading-16,width,32);
    this.text('我的策略',w/2,heading,19,'#FFE4A6',700,'center',true);
    const group=(title:string,items:readonly RewardId[],columns:number,y:number)=>{
      const cell=(width-labelW)/columns;
      this.text(title,edge+labelW/2,y+stockH(items.length,columns)/2,16,'#EDCE94',650,'center',true);
      if(!items.length)this.text('暂无',edge+labelW+12,y+stockRow/2,14,'#B59D7C',500);
      for(const [i,id] of items.entries()){
        const x=edge+labelW+i%columns*cell,sy=y+Math.floor(i/columns)*stockRow;
        const buff=isDailyBuffId(id),name=buff?DAILY_BUFFS[id].name:CARDS[id].name;
        const count=String(buff?stock[id]:p.strategies[id].charges);
        const size=Math.min(cell-8,stockRow-22),cx=x+cell/2;
        this.shopArt(id,cx-size/2,sy+2,size);
        const badge=Math.min(cell-2,14+count.length*6);
        this.box(x+cell-badge-1,sy+2,badge,18,'#251406F5',3,'#BE914A');
        this.text(count,x+cell-1-badge/2,sy+11,Math.min(12,(badge-4)/(count.length*.62)),'#FFE4A1',650,'center');
        this.text(name,cx,sy+stockRow-11,Math.min(14,(cell-4)/4),'#F8E3C1',600,'center',true);
        this.regions.push({id:'owned-'+id,label:name+'，'+count+(buff?' 层':' 次'),x,y:sy,w:cell,h:stockRow,run:()=>{this.modal={reference:id};}});
      }
    };
    group('次卡',charges,stockCols,stockY);
    const divider=stockY+stockH(charges.length,stockCols)+6;
    this.box(edge+4,divider,width-8,1,'#896742',0);
    group('日卡',buffs,buffs.length>stockCols?buffCols:stockCols,divider+6);
    if(first!==null)this.endScroll(first,listY,end,gridY+total,Math.min(w,edge+width+12));
    else this.maxScroll=0;
  }
  private purchaseDialog(id:RewardId):void{
    const s=this.session,p=s.profile!,{width:w,height:h,top,bottom}=this.viewport;
    const daily=isDailyBuffId(id),offer=shopOffer(p,id,s.now);
    if(!offer||p.shop?.purchased){this.modal=null;return;}
    const {price,owned,full,affordable}=offer,canBuy=affordable&&!full;
    const name=daily?DAILY_BUFFS[id].name:CARDS[id].name,compact=w<340||h-top-bottom<480;
    const width=Math.min(354,w-24),height=compact?292:338,x=(w-width)/2,y=top+(h-top-bottom-height)/2;
    const left=x+22,area=width-44,side=compact?62:84,tx=left+side+10,cy=y+22+side/2;
    this.modalPanelBounds={x,y,w:width,h:height};
    drawAncientPanel(this.ctx,x,y,width,height);
    this.shopArt(id,left,y+22,side);
    this.text(name,tx,cy-13,compact?21:26,'#FFE09C',700,'left',true);
    this.text(daily?'日卡 · 次日零点重置':'次卡 · 每次施放扣 1 次',tx,cy+15,compact?11:14,'#E4C492',550);
    const effect=daily?formatDailyBuffBonus(id,owned)+(full?'':'  →  '+formatDailyBuffBonus(id,owned+1))
      :id==='recall'?`召回行军部队，回城后守军减伤 ${RECALL.reduction}%`:REWARD_EFFECT[id];
    this.text(effect,w/2,y+side+(compact?49:60),Math.min(16,area/effect.length),'#FFE9C8',600,'center');
    const quantity=full?String(owned):`${owned}  →  ${owned+1}`;
    const lineY=y+height-154;
    this.box(left,lineY,area,1,'#937245',0);
    this.text('已拥有',left,lineY+24,15,'#D8C3A6',550);
    this.text(quantity,left+area,lineY+24,Math.min(15,(area-42)/(quantity.length*.65)),'#F6DFBC',600,'right');
    const amount=canBuy?fmtNum(p.coins)+'  →  '+fmtNum(p.coins-price):fmtNum(p.coins);
    this.text('金币',left,lineY+58,15,'#D8C3A6',550);
    this.text(amount,left+area,lineY+58,Math.min(17,(area-42)/(amount.length*.65)),'#FFDA80',650,'right');
    const action=y+height-68,bw=(area-10)/2;
    if(!canBuy){
      this.text(full?(daily?'今日达到上限':'库存已满'):'还差 '+fmtNum(price-p.coins)+' 金币',left+bw/2,action+23,14,'#FFBC9A',600,'center');
      this.button('modal-cancel','返回',left+bw+10,action,bw,46,()=>{this.modal=null;});
      return;
    }
    this.button('modal-cancel','取消',left,action,bw,46,()=>{this.modal=null;});
    this.button('modal-ok',fmtNum(price)+' 金币购买',left+bw+10,action,bw,46,()=>{
      this.modal=null;
      void s.buyStrategy(id);
    },'primary');
  }
  private strategyReference(id:RewardId):void{
    const {width:w,height:h,top,bottom}=this.viewport,compact=h-top-bottom<510||w<320;
    const width=Math.min(w-24,370),x=(w-width)/2,left=x+20,area=width-40;
    const daily=isDailyBuffId(id),meta=daily?DAILY_BUFFS[id]:CARDS[id];
    const subtitle=daily?'日卡 · 自动生效':`主动策略 · 基础冷却 ${TACTICS[id].cooldown/1000} 秒`;
    const font=compact?13:15,lineH=font+5,side=compact?48:64;
    const lines=this.lines(meta.description+(daily?'':this.comboSummary(id)),area,font);
    const height=side+116+lines.length*lineH,y=top+(h-top-bottom-height)/2;
    this.modalPanelBounds={x,y,w:width,h:height};
    drawAncientPanel(this.ctx,x,y,width,height);
    if(daily)this.drawDailyBuffArt(id,left,y+18,side);
    else drawStrategyIllustration(this.ctx,left,y+18,side,side,id,false,false);
    const tx=left+side+10,cy=y+18+side/2;
    this.text(meta.name,tx,cy-11,compact?20:24,'#FFE09C',700,'left',true);
    this.text(subtitle,tx,cy+14,compact?11:13,'#EAD1A5',500);
    lines.forEach((line,i)=>this.text(line,left,y+side+39+i*lineH,font,line.startsWith('连携')?'#FFDB91':'#F5E4C8'));
    this.button('modal-cancel','知道了',left,y+height-65,area,44,()=>{this.modal=null;},'primary');
  }
  private settings():void{
    const s=this.session,p=s.profile!,{width:w,height:h,bottom}=this.viewport;
    const y=this.header('设置',()=>this.escape())-10,end=h-bottom-10;
    const labels={sound:'音效',music:'音乐',vibration:'震动',reducedMotion:'减少动态',slowAim:'选卡自动慢放'};
    const rows=Object.keys(labels).length,room=end-y;
    const space=Math.min(20,Math.max(0,(room-rows*44-96)/4));
    const gap=Math.min(82,(room-96-space*4)/rows);
    const box=this.contentBox(20,460);
    this.box(box.x,y,box.width,gap*3,'#1F130CDB',4,'#866340');
    this.box(box.x,y+gap*3+space,box.width,gap*2,'#1F130CDB',4,'#866340');
    for(const [i,key] of (Object.keys(labels) as (keyof typeof labels)[]).entries()){
      const on=p.settings[key],cy=y+gap*(i+.5)+(i>=3?space:0),x=box.x+box.width-56;
      if(i&&i!==3)this.box(box.x+14,cy-gap/2,box.width-28,1,'#F4C07B29',0);
      this.text(labels[key],box.x+18,cy,17,'#FCE4BF',600);
      this.box(x-9,cy-12,48,24,on?'#BA8236':'#362D25',4,on?'#FBC56C':'#836F58');
      this.box(x+(on?15:-6),cy-9,21,18,on?'#FFF2CE':'#AB9985',4);
      this.regions.push({id:'setting-'+key,label:labels[key]+(on?' 已开启':' 已关闭'),x:box.x,y:cy-gap/2,w:box.width,h:gap,toggle:{x,name:labels[key],enabled:on},run:()=>{
        if(key==='sound'&&!p.settings.sound)this.soundPreview?.();
        void s.setting(key);
      }});
    }
    const retry=this.resources?.failed()||getArtStatus().failed;
    const actionW=box.width-4,action=y+gap*rows+space*2+2;
    if(retry)this.button('retry-art','重新加载资源',box.x+2,action,actionW,44,()=>void (this.resources?.reload()??retryArt()));
    this.button('reset','清除本地存档',w/2-88,end-46,176,44,()=>this.confirmReset(),'danger');
  }
  private dailyBuffLine(prefix:string,maxWidth:number,size:number,empty=''):string{
    const buffs=this.session.match?.battle.playerBuffs??this.session.dailyBuffs;
    const items:string[]=[];
    for(const id of DAILY_BUFF_IDS){
      const stacks=buffs[id]??0;
      if(stacks>0)items.push(formatDailyBuffBonus(id,stacks).replace(/\s+/g,''));
    }
    if(!items.length)return empty;
    const c=this.ctx;
    c.font=`600 ${size}px -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif`;
    const full=prefix+items.join(' · ');
    if(c.measureText(full).width<=maxWidth)return full;
    for(let count=items.length-1;count>=1;count--){
      const candidate=`${prefix}${items.slice(0,count).join(' · ')} 等${items.length}项`;
      if(c.measureText(candidate).width<=maxWidth)return candidate;
    }
    return `${prefix}共${items.length}项生效`;
  }
  private pauseMenu():void{
    const s=this.session;
    if(!s.match)return; // A background event can interrupt the first save before a battle exists.
    const b=s.match.battle,{width:w,height:h,bottom}=this.viewport,top=this.fullWidthTop;
    const offer=s.battleOffers[0],span=h-bottom-top,box=this.contentBox(20,460);
    const gap=offer?Math.min(73,(span-102)/6):Math.min(77,span*.119);
    const start=offer?Math.min(span*.29,span-gap*6-6):span*.32;
    const buttonH=Math.min(50,gap-(offer?4:2));
    let y=top+start;
    const row=(id:string,label:string,run:()=>void,style:ButtonStyle='secondary')=>{
      this.button(id,label,box.x,y,box.width,buttonH,run,style);y+=gap;
    };
    this.text('战斗暂停',w/2,top+(offer?start*.27:span*.115),35,'#FFE2A6',700,'center',true);
    this.text(battleMap(b).name+'   ·   '+time(b.gameMs),w/2,top+(offer?start*.55:span*.195),16,'#EBC592',600,'center');
    const buffSize=w<340?11:12,buffs=b.playerBuffs??s.dailyBuffs;
    const activeBuffs=DAILY_BUFF_IDS.filter(id=>(buffs[id]??0)>0);
    const buffText=this.dailyBuffLine('今日日卡：',Math.min(w-32,440)-(activeBuffs.length?18:0),buffSize,'今日日卡：暂无');
    const buffY=Math.min(top+start-13,top+(offer?start*.80:span*.26));
    this.text(activeBuffs.length?buffText+' ⓘ':buffText,w/2,buffY,buffSize,activeBuffs.length?'#FFD98A':'#B59D7C',600,'center');
    if(activeBuffs.length&&buffY-22>=top&&buffY+22<=top+start){
      const bw=Math.min(w-32,440);
      this.regions.push({id:'pause-buffs',label:'查看今日日卡详情',x:(w-bw)/2,y:buffY-22,w:bw,h:44,run:()=>{
        const details=activeBuffs.map(id=>{
          const stacks=buffs[id]??0;
          return `${DAILY_BUFFS[id].name}（${stacks}/${MAX_DAILY_BUFF_STACKS} 层）：${formatDailyBuffBonus(id,stacks)}`;
        }).join('；');
        this.modal={title:'今日日卡加成',body:details+'。次日零点重置。',label:'知道了',single:true,run:()=>{}};
      }});
    }
    row('resume','继续战斗',()=>void s.resume(),'primary');
    if(offer)row('ad-battle',s.adPending?'视频准备中…':'看视频领临时策略卡',()=>{this.modal={loan:offer};});
    row('restart','重开本局',()=>void s.restart());
    row('troops','图鉴与策略',()=>this.enterGuide('troops'));
    row('settings','设置',()=>this.open('settings'));
    y+=Math.min(10,Math.max(0,h-bottom-y-buttonH-4));
    row('forfeit','放弃本局',()=>{
      this.modal={title:'放弃本局？',body:'放弃将按战败扣减当前军衔进度（不降军衔），并返回首页。次卡未用不扣，已用不退。',label:'放弃本局',danger:true,run:()=>void s.forfeit()};
    },'danger');
  }
  private battleLoan(m:LoanModal):void{
    const s=this.session,match=s.match!,offers=s.battleOffers;
    const {width:w,height:h,top,bottom}=this.viewport,span=h-top-bottom;
    const full=equippedOrders(match.battle,factionOf(match.battle,'P')!).length>=LOAN_SWAP_THRESHOLD;
    const width=Math.min(w-20,370),x=(w-width)/2,left=x+20,inner=width-40;
    const space=Math.min(76,Math.max(0,(span-400)*.32)),height=(full?364:244)+space;
    const y=top+(span-height)/2,cy=y+73,cardH=56+space*.65,action=y+height-66;
    drawAncientPanel(this.ctx,x,y,width,height);
    this.text('本局临时策略卡',w/2,y+29,23,'#FFDE98',700,'center',true);
    this.text('仅本局有效，重开后失效，不扣次数',w/2,y+55,Math.min(14,inner/16),'#EAD2AB',500,'center');
    const step=(inner+8)/offers.length;
    for(const [i,id] of offers.entries()){
      const ax=left+i*step,aw=step-8,selected=m.loan===id;
      const size=Math.min(aw*.36,cardH-6);
      drawOrderMaterial(this.ctx,ax,cy,aw,cardH,'charges',this.now,true,false);
      if(selected)this.box(ax+1,cy+1,aw-2,cardH-2,'#E9A4411A',3,'#FFD275');
      const font=Math.min(17,(aw-size-18)/4);
      const content=size+font*4+4,ix=ax+(aw-content)/2;
      drawStrategyIllustration(this.ctx,ix,cy+(cardH-size)/2,size,size,id,false,false);
      this.text(CARDS[id].name,ix+size+4,cy+cardH/2,font,selected?'#FFE39B':'#E5D4B8',700,'left',true);
      this.regions.push({id:'loan-'+id,label:CARDS[id].name+'，'+REWARD_EFFECT[id],pressed:selected,x:ax,y:cy,w:aw,h:cardH,
        run:()=>{if(!selected)this.modal={loan:id};}});
    }
    const foot=cy+cardH;
    this.text(REWARD_EFFECT[m.loan],w/2,foot+19,14,'#FFE1A1',600,'center');
    if(full){
      const slots=replaceableCards(match).filter(id=>canGrantTemporaryCard(match,m.loan,id));
      const cols=slots.length>6?4:Math.min(3,slots.length),bw=(inner+6)/cols;
      const message=m.loan==='rampart'&&slots.includes('supply')?`借${CARDS.rampart.name}需换下${CARDS.supply.name}`:'请选择一张未使用的卡临时替换';
      this.text(message,w/2,foot+46+space*.1,14,'#EDD9BC',550,'center');
      for(const [i,id] of slots.entries()){
        const row=Math.floor(i/cols),n=Math.min(cols,slots.length-row*cols);
        this.button('swap-'+id,CARDS[id].name,left+((cols-n)/2+i%cols)*bw,foot+62+space*.1+row*49,bw-6,44,
          ()=>{this.modal={loan:m.loan,replace:id};},m.replace===id?'selected':'secondary',
          (m.replace===id?'已选中，临时换下':'临时换下')+CARDS[id].name);
      }
    }
    const cancel=Math.min(94,inner*.33),okX=left+cancel+8,okW=inner-cancel-8;
    this.button('modal-cancel','取消',left,action,cancel,44,()=>{this.modal=null;},'quiet');
    if(canGrantTemporaryCard(match,m.loan,m.replace)){
      this.button('loan-watch','看视频领'+CARDS[m.loan].name,okX,action,okW,44,()=>{
        this.modal=null;void s.requestBattleCard(m.loan,m.replace);
      },'primary','看完视频，本局获得'+CARDS[m.loan].name+(m.replace?'，临时换下'+CARDS[m.replace].name:''));
    }else{
      this.box(okX,action,okW,44,'#1D140FB8',3,'#73583B');
      this.text('请先选择要换下的卡',okX+okW/2,action+22,15,'#C6AD89',550,'center');
    }
  }
  private shareButton(x:number,y:number,w:number,h:number):void{
    const s=this.session,card=s.profile!.latestResult!.shareCard;
    if(card){
      const size=Math.min(36,h-8);
      this.shopArt(card,x,y+(h-size)/2,size);
      this.text(CARDS[card].name+' +1',x+size+3,y+h/2,Math.min(16,(w-size-3)/7.6),'#FFDC90',650);
      return;
    }
    const title=w>=198?'转发战报，抽一张策略卡':w>=130?'转发战报抽卡':'转发抽卡';
    this.button('share-draw',s.sharePending?'转发中…':title,x,y,w,h,()=>void s.shareForDraw(),
      'secondary','转发战报，额外抽一张次卡');
  }
  private shareDialog(prompt:'confirm'|'reward'):void{
    const s=this.session,c=this.ctx,{width:w,height:h,top,bottom}=this.viewport;
    const width=Math.min(w-28,340),x=(w-width)/2,left=x+20,area=width-40,cx=w/2;
    const height=prompt==='confirm'?224:Math.min(434,h-top-bottom-22),y=top+(h-top-bottom-height)/2;
    const action=y+height-70;
    drawAncientPanel(c,x,y,width,height);
    drawPanelTitle(c,left,y+23,area,40);
    this.text(prompt==='confirm'?'转发战报':'获得策略卡',cx,y+43,23,'#FFE2A1',700,'center',true);
    if(prompt==='confirm'){
      this.text('已发给好友？',cx,y+105,17,'#F5E0B8',600,'center');
      const cancel=area*.33;
      this.button('modal-cancel','取消',left,action,cancel,48,()=>this.escape());
      this.button('modal-ok','已转发，立即抽卡',left+cancel+8,action,area-cancel-8,48,()=>void s.confirmShare(),'primary');
      return;
    }
    const r=s.profile!.latestResult!,id=r.shareCard!;
    const size=height-266,artY=y+73;
    const glow=c.createRadialGradient(cx,artY+size/2,0,cx,artY+size/2,size*.72);
    glow.addColorStop(0,'#F8BE5966');glow.addColorStop(1,'#D0983300');
    c.fillStyle=glow;c.fillRect(left,artY-8,area,size+16);
    this.shopArt(id,cx-size/2,artY,size);
    this.text(CARDS[id].name,cx,action-95,27,'#FFE09A',700,'center',true);
    this.text(REWARD_EFFECT[id],cx,action-64,Math.min(15,area/REWARD_EFFECT[id].length),'#EFDBB7',550,'center');
    this.text('次卡 +1   ·   下局可用',cx,action-30,15,'#FFD47F',650,'center');
    this.button('modal-cancel',r.won&&!r.claimed?'继续选卡':'返回战报',left,action,area,48,()=>{
      this.escape();
      if(r.won&&!r.claimed&&this.choosingFor!==r.matchId){this.choosingFor=r.matchId;this.pageStarted=this.now;}
    },'primary');
  }
  private settlement(formation:string):void{
    const s=this.session,p=s.profile!,r=p.latestResult!,c=this.ctx;
    const points=rankPointsOf(p),rank=rankProgress(points),pay=battlePay(points-Number(r.won),r.won);
    const promoted=pay.rank!==rank.current.name,assist=!r.won&&s.canAssistReplay;
    const {width:w,height:h,bottom}=this.viewport,top=this.fullWidthTop,span=h-top-bottom,cx=w/2;
    const width=Math.min(w-36,370),x=cx-width/2,buttonH=r.won?Math.min(64,span*.115):50;
    const buttons=r.won?buttonH+(s.shareEnabled?58:0):assist?174:112;
    const room=span-buttons,head=Math.min(154,room*.26),gap=Math.min(32,room*.05);
    const tipH=!r.won&&room>=385?44:0;
    const height=Math.min(r.won?396:338,room-head-gap*2-tipH);
    const y=top+(room+head-height-gap-tipH)/2,action=y+height+gap+tipH;
    const tight=height<260,inset=Math.min(34,width*.1),left=x+inset,right=x+width-inset;
    this.text(r.won?'战斗胜利':'战斗失败',cx,y-head*.68,Math.min(46,head*.43),r.won?'#FFDA85':'#FFE2BC',750,'center',true);
    this.text(formation+'   ·   用时 '+time(r.atMs),cx,y-head*.27,tight?12:15,'#E9CA97',550,'center');
    drawAncientPanel(c,x,y,width,height);

    const heroY=y+height*(r.won?.245:.28),flagH=height*.35;
    const rankX=left+width*.27,rankW=right-rankX;
    drawArt(c,promoted?'flag-promotion':r.won?'flag-victory':'flag-defeat',left-4,heroY-flagH/2,width*.24,flagH);
    const title=(promoted?'晋升 · ':'')+rank.current.name;
    this.text(title,rankX,heroY-flagH*.14,Math.min(31,rankW/(promoted?6:3),flagH*.32),'#FFDE93',700,'left',true);
    this.rankBar(rankX,heroY+flagH*.12,rankW,tight?7:10,rank.progress);

    const line=y+height*(r.won?.46:.51),font=Math.min(18,height*.066);
    this.box(left,line,right-left,1,'#926A3A',0);
    if(r.coinsEarned!==undefined){
      const row=(label:string,amount:number,at:number)=>{
        this.text(label,left,at,font,'#F0D9B3',500);
        this.text('+'+fmtNum(amount),right,at,font+1,'#FFDF9A',650,'right');
      };
      row('军饷 · '+pay.rank,pay.salary,line+height*.09);
      if(r.won)row('胜利奖励',pay.bonus,line+height*.195);
      const sum=y+height*(r.won?.805:.74),band=height*.125;
      drawPanelTitle(c,left-10,sum-band/2,right-left+20,band);
      this.text('金币合计',left,sum,font+2,'#FFE6AC',700,'left',true);
      this.text('+'+fmtNum(r.coinsEarned),right,sum,font*1.46,'#FFDA73',750,'right');
    }
    const nextPay=promoted?'下局军饷 +'+fmtNum(rank.current.pay)+'   ·   ':'';
    const coinsText=fmtNum(p.coins);
    const balanceSize=Math.min(tight?12:14,(right-left)/((promoted?14:5)+coinsText.length*.62));
    this.text(nextPay+'金币余额  '+coinsText,cx,y+height*(r.coinsEarned===undefined?.73:.915),balanceSize,'#E2C293',500,'center');
    const shopW=p.shop?Math.min(126,width*.38):0,mainW=shopW?width-shopW-10:width;
    if(shopW)this.button('result-shop','策略商店',x,action,shopW,buttonH,()=>this.open('shop'));
    if(r.won){
      this.button('choose-strategy','免费选卡',x+width-mainW,action,mainW,buttonH,()=>{
        this.choosingFor=r.matchId;this.pageStarted=this.now;
      },'primary');
      if(s.shareEnabled){
        const sw=r.shareCard?168:width;
        this.shareButton(cx-sw/2,action+buttonH+10,sw,48);
      }
      return;
    }
    if(tipH){
      const {lossStreak}=recentForm(p.recentResults);
      const tip=lossStreak>=2?'下一局难度会降低，再试一次吧'
        :r.atMs<90000?'先抢守军少的中立城，满兵后点城升级'
        :r.sides>=3?'先守住边城，等对手交战再出兵'
        :'集中多城兵力，优先攻破弱城';
      this.text(tip,cx,y+height+(gap+tipH)/2,Math.min(15,(w-32)/tip.length),'#FFEDCB',550,'center');
    }
    this.button('continue','再战一局',x+width-mainW,action,mainW,buttonH,()=>void s.replay(),'primary');
    if(assist)this.wide('ad-assist',s.adPending?'视频准备中…':'看视频领卡再战',action+62,()=>void s.assistReplay());
    const homeY=action+(assist?124:62);
    if(s.shareEnabled){
      const box=this.contentBox(20,460),homeW=Math.min(140,(box.width-10)*.38);
      this.button('result-home','回首页',box.x,homeY,homeW,50,()=>void s.acknowledge());
      this.shareButton(box.x+homeW+10,homeY,box.width-homeW-10,50);
    }else this.wide('result-home','回首页',homeY,()=>void s.acknowledge());
  }
  private result():void{
    const s=this.session,p=s.profile!,r=p.latestResult!,formation=fieldLabel(r.sides,r.cities);
    const {width:w,height:h,bottom}=this.viewport,top=this.fullWidthTop,span=h-top-bottom,cx=w/2;
    const record=(r.stats?`占城 ${r.stats.camps}   ·   余兵 ${fmtNum(r.stats.troops)}   ·   `:'')+'用时 '+time(r.atMs);
    if(!r.won||(r.coinsEarned!==undefined&&!r.claimed&&this.choosingFor!==r.matchId)){
      this.settlement(formation);return;
    }
    const options=p.choice?.options??(r.claimed?[r.claimed]:[]);
    const picked=(r.claimed?rewardIdOf(r.claimed):null)??this.picked;
    const quiet=p.settings.reducedMotion;
    const age=quiet||r.claimed?1:Math.min(1,Math.max(0,(this.now-this.pickedAt)/270));
    const pulse=Math.sin(Math.PI*age)*(1-age);
    // Three broad tokens share a fixed centreline. Leave room for a selected card's
    // golden rim on both sides and keep both actions in the bottom safe area.
    const reroll=s.canRerollRewards,share=s.shareEnabled&&!r.shareCard,tight=(reroll||share)&&span<450;
    const width=Math.min(w-2*Math.max(13,w*.055),402),gap=Math.min(16,span*(tight?.012:.021));
    const head=Math.min(164,span*(tight?.13:span<450?.165:.18)),buttonH=Math.max(44,Math.min(64,span*.081));
    const action=h-bottom-48-buttonH,rerollY=action-gap-44,cardEnd=(reroll||share?rerollY:action)-gap;
    const cardH=Math.min(164,(cardEnd-top-head-2*gap)/3);
    const centre=(top+head+cardEnd)/2;
    const titleY=top+head*.5;
    if(span>=450){
      drawPanelTitle(this.ctx,cx-104,top+head*.16-11,208,22);
      const firstDaily=r.firstWin&&options.some(option=>option.kind==='daily');
      this.text(firstDaily?'首次获胜 · 日卡可选':formation,cx,top+head*.16,13,'#FFE7AB',650,'center');
    }
    this.text(r.claimed?'已领取策略卡':'胜利奖励 · 三选一',cx,span>=450?titleY:top+head*.31,
      Math.min(36,w*.086,head*.305),'#FFE4A4',750,'center',true);
    this.text(record,cx,top+head*.8,w<350?12:14,'#EAD6B1',500,'center');
    options.forEach((reward,i)=>{
      const y=centre-cardH/2+(i-(options.length-1)/2)*(cardH+gap);
      this.rewardCard(reward,i,{x:cx-width/2,y,w:width,h:cardH},picked,pulse);
    });
    const pair=reroll&&share,adW=pair?(width-8)*.56:Math.min(260,width);
    if(share)this.shareButton(pair?cx-width/2+adW+8:cx-adW/2,rerollY,pair?width-adW-8:adW,44);
    if(reroll){
      this.button('ad-reroll',s.adPending?'视频准备中…':'看视频换一批',pair?cx-width/2:cx-adW/2,rerollY,adW,44,()=>{
        void s.rerollRewards().then(ok=>{if(ok)this.picked=null;});
      });
    }
    const verb=r.claimed?'再战一局':'领取并再战',label=r.claimed?'回首页':'领取并回首页';
    if(!picked){
      const mid=drawControlFace(this.ctx,cx-width/2,action,width,buttonH,'quiet',false);
      this.text(verb,cx,mid,20,'#AD9576',650,'center',true);
      this.text(label,cx,h-bottom-22,15,'#AD9576',550,'center');
      return;
    }
    const choice=r.claimed?undefined:picked;
    const btnW=width*(1-.1*(1-age)**3+.04*pulse);
    const y=action+3*(1-age)**3;
    this.button('continue',verb,cx-btnW/2,y,btnW,buttonH,()=>void s.replay(choice),'primary');
    const homePressed=this.gesture?.region?.id==='result-home'&&!this.gesture.drag;
    const homeCenter=drawControlFace(this.ctx,cx-78,h-bottom-41,156,38,'quiet',homePressed,this.pressTravel(homePressed));
    this.text(label,cx,homeCenter,15,'#F1D4A6',600,'center');
    this.regions.push({id:'result-home',label,x:cx-78,y:h-bottom-44,w:156,h:44,run:()=>void s.acknowledge(choice)});
  }
  private rewardCard(reward:Reward,index:number,bounds:Rect,picked:RewardId|null,pulse:number):void{
    const c=this.ctx,s=this.session,p=s.profile!,id=rewardIdOf(reward),day=reward.kind==='daily';
    const grade=GRADES[day?'day':'charges'],selected=picked===id;
    const still=p.settings.reducedMotion,clock=this.now-this.pageStarted;
    const t=still||!p.choice?1:Math.min(1,Math.max(0,(clock-index*105)/420));
    if(t<=0)return;
    const scale=selected?1.04+.03*pulse:1;
    const w=bounds.w*scale,h=bounds.h*scale,x=bounds.x+(bounds.w-w)/2,y=bounds.y+(bounds.h-h)/2+10*(1-t)**3;
    const compact=h<100||w<300;
    const rim=selected?'#FFDA70':day?'#BC9053':'#A48B6F';
    const inset=Math.max(6,Math.round(h*.069));
    c.save();
    c.globalAlpha*=Math.min(1,t*2)*(picked&&!selected?.77:1);
    c.save();
    if(selected){c.shadowColor='#FFB123';c.shadowBlur=still?9:15+3*Math.sin(clock/220);}
    rounded(c,x,y,w,h,5);c.fillStyle=day?'#E9BD76':'#35261F';c.fill();
    c.restore();
    drawArt(c,day?'bronze-action':'panel-frame',x,y,w,h,'stretch');
    if(day&&!selected){
      c.fillStyle='#2C180FC9';c.fillRect(x,y,w,h);
    }
    const tint=c.createLinearGradient(x,y,x+w,y+h*.2);
    const bright=day&&selected;
    tint.addColorStop(0,bright?'#E5B36136':'#6A503040');
    tint.addColorStop(.5,bright?'#FFDE99CB':'#301B10DA');
    tint.addColorStop(1,bright?'#F2C77B85':'#332317AA');
    c.fillStyle=tint;c.fillRect(x+inset,y+inset,w-2*inset,h-2*inset);
    rounded(c,x,y,w,h,5);c.lineWidth=selected?2.6:day?1.5:1;
    c.strokeStyle=rim;c.stroke();
    if(!still&&selected){
      const u=x-52+(w+104)*((clock+index*720)%2800)/2800;
      const shine=c.createLinearGradient(u-52,y,u+52,y+h*.18);
      shine.addColorStop(0,'#FFF3AF00');shine.addColorStop(.5,'#FFFBEA');shine.addColorStop(1,'#FFF3AF00');
      c.strokeStyle=shine;c.lineWidth=3.5;c.stroke();
    }
    const art=Math.min(w*.34,h*.88),ax=x+inset+art/2;
    let title:string,effect:string,tag:string,seal:string;
    if(reward.kind==='daily'){
      const meta=DAILY_BUFFS[reward.buffId];
      const cur=s.dailyBuffs[reward.buffId]??0,next=Math.min(MAX_DAILY_BUFF_STACKS,cur+1);
      this.drawDailyBuffArt(reward.buffId,ax-art/2,y+(h-art)/2,art);
      title=meta.name;
      effect=`${formatDailyBuffBonus(reward.buffId,next)}（${cur} → ${next} 层）`;
      tag='次日零点重置';
      seal='日卡';
    }else{
      c.save();c.shadowColor='#100700A8';c.shadowOffsetY=3;c.shadowBlur=4;
      drawStrategyIllustration(c,ax-art/2,y+(h-art)/2,art,art,reward.cardId,false,false);
      c.restore();
      title=CARDS[reward.cardId].name;
      effect=REWARD_EFFECT[reward.cardId];
      tag=String(reward.charges);
      seal='次卡';
    }
    const tx=ax+art/2+w*.033,space=x+w-tx-inset-4;
    const sealW=compact?34:42,sealH=compact?18:22,sealX=x+w-sealW-inset-3;
    const nameY=y+h*.26;
    this.box(sealX,nameY-sealH/2,sealW,sealH,day?'#773D16':'#49342D',2,grade.edge);
    this.text(seal,sealX+sealW/2,nameY,compact?11:13,'#FFE8BB',650,'center');
    const face=bright?grade:GRADES.charges;
    this.text(title,tx,nameY,Math.min(27,Math.max(16,h*.21),(space-sealW-4)/4),face.ink,700,'left',true);
    c.font='500 15px sans-serif';
    const size=Math.min(15,Math.max(12,h*.125),15*space/Math.max(1,c.measureText(effect).width));
    this.text(effect,tx,y+h*.52,size,face.note,550);
    const tagH=compact?17:22,tagY=y+h*.755,tagW=day?(compact?84:102):tagH+4;
    this.box(tx,tagY-tagH/2,tagW,tagH,day?'#63330FE6':'#21140ED9',3,grade.edge);
    this.text(tag,tx+tagW/2,tagY,compact?11:13,'#FFE3AE',650,'center');
    if(selected&&p.choice)this.text('已选',x+w-inset-4,tagY,compact?11:13,day?'#66260F':'#FFE293',700,'right');
    c.restore();
    if(p.choice&&t>.4)this.regions.push({id:'claim-'+id,label:[title,seal,effect,tag].join('，'),pressed:selected,x,y,w,h,
      run:()=>{if(selected&&p.choice){void s.replay(id);return;}this.picked=id;this.pickedAt=this.now;}});
  }
  private confirmReset(){
    this.modal={title:'清除本地存档？',body:'军衔、金币、策略卡、战绩、当前对局和设置都将清除，无法恢复。',label:'确认清除',danger:true,run:()=>void this.session.reset()};
  }
  private drawModal(){
    const m=this.modal!,{width:w,height:h}=this.viewport;
    this.regions=[];
    this.modalPanelBounds=null;
    this.modalDismissible=('purchase' in m)||('reference' in m)||(!('share' in m)&&!('loan' in m)&&!!m.single);
    this.box(0,0,w,h,'#090503BC',0);
    if('share' in m)return this.shareDialog(m.share);
    if('purchase' in m)return this.purchaseDialog(m.purchase);
    if('reference' in m)return this.strategyReference(m.reference);
    if('loan' in m)return this.battleLoan(m);
    const mw=Math.min(w-40,400),mx=(w-mw)/2;
    const lines=this.lines(m.body,mw-46,14),height=140+lines.length*21,y=(h-height)/2;
    this.modalPanelBounds={x:mx,y,w:mw,h:height};
    drawAncientPanel(this.ctx,mx,y,mw,height);
    this.text(m.title,w/2,y+34,18,'#FFE2AA',700,'center',true);
    lines.forEach((line,i)=>this.text(line,mx+23,y+72+i*21,14,'#FFEED3'));
    const width=m.single?mw-40:(mw-48)/2;
    if(!m.single)this.button('modal-cancel','取消',mx+20,y+height-61,width,44,()=>{this.modal=null;});
    this.button('modal-ok',m.label,mx+mw-20-width,y+height-61,width,44,()=>{this.modal=null;m.run();},m.danger?'danger':'primary');
  }
  // One static layer per view. The landform plan identifies map geometry, including safe insets.
  createTerrainCanvas?:(width:number,height:number)=>HTMLCanvasElement;
  private terrainLayer?:{image:HTMLCanvasElement;plan:ReturnType<typeof battlefieldLandforms>;height:number;revision:number;ratio:number};
  private ground?:ReturnType<GameView['planGround']>;
  private planGround(b:Battle,point:(p:Point)=>Point,k:number,width:number,fieldHeight:number){
    const map=battleMap(b),edges=map.roads,centers=b.camps.map(point);
    const routes=edges.flatMap(([source,target])=>{
      const i=b.camps.findIndex(c=>c.id===source),j=b.camps.findIndex(c=>c.id===target);
      if(i<0||j<0)return [];
      const a={x:b.camps[i]!.x,y:b.camps[i]!.y},z=b.camps[j]!,dx=z.x-a.x,dy=z.y-a.y;
      const chain=b.mapId==='A05'&&linkedShips(source).includes(target);
      return [{from:centers[i]!,to:centers[j]!,a,dx,dy,length2:dx*dx+dy*dy,chain}];
    });
    const grid=b.topology?.version===12&&b.topology.template==='radial';
    const geography=map.river?{river:map.river.map(point),scale:k,ford:b.topology?.version===7?edges.findIndex(([a,z])=>roadKind(b.topology,a,z)==='ford'):undefined}
      :grid?gridChannel(width,centers,k):undefined;
    const palette=terrainPalette(b);
    const landforms=battlefieldLandforms(width,fieldHeight,centers,routes,palette,geography);
    const lanes=routes.map((r,index)=>({...r,corridors:landforms.bridges.filter(bridge=>bridge.routeIndex===index)
      .map(bridge=>({x:bridge.x,y:bridge.y,radius:Math.hypot(bridge.length,bridge.width)/2+5}))}));
    const cityLayout=b.topology?.version===12?this.cityLayout(centers,k,width):undefined;
    return {map,palette,edges,centers,routes:lanes,landforms,width,fieldHeight,board:this.board,cityLayout};
  }
  private drawMapTerrain(b:Battle,point:(p:Point)=>Point,k:number,width:number,height:number,fieldHeight=height){
    const last=this.ground,board=this.board;
    if(!last||last.map!==battleMap(b)||last.width!==width||last.fieldHeight!==fieldHeight||
        last.board.x!==board.x||last.board.y!==board.y||last.board.k!==k||last.board.kx!==board.kx){
      this.ground=this.planGround(b,point,k,width,fieldHeight);
    }
    const {map,palette,edges,centers,routes,landforms}=this.ground!;
    const paint=(c:CanvasRenderingContext2D)=>{
      const river=b.mapId==='A05'&&drawArt(c,'river',0,0,width,height,'stretch');
      const painted=river||drawTerrain(c,width,height,centers,palette,routes,true);
      if(landforms&&!river){
        c.save();c.beginPath();c.rect(0,0,width,fieldHeight);c.clip();
        drawBattlefieldLandforms(c,landforms,painted);c.restore();
      }
      drawSampleGround(c,b,point,k,palette);
      drawRoads(c,b,point,null,Math.min(1,k));
    };
    const ratio=this.pixelRatio,revision=getArtRevision();
    // Miniatures use a different transform. Limit the optional backing store to 12 MiB.
    if(this.createTerrainCanvas&&fieldHeight<height&&width*height*ratio*ratio<=3*1024*1024){
      try{
        let layer=this.terrainLayer;
        if(!layer||layer.plan!==landforms||layer.height!==height||layer.revision!==revision||layer.ratio!==ratio){
          const pw=Math.round(width*ratio),ph=Math.round(height*ratio);
          const image=layer?.image??this.createTerrainCanvas(pw,ph);
          const context=image.getContext('2d');
          if(!context||context===this.ctx)throw Error('No independent terrain context');
          if(image.width!==pw)image.width=pw;
          if(image.height!==ph)image.height=ph;
          context.setTransform(ratio,0,0,ratio,0,0);context.clearRect(0,0,width,height);
          paint(context);
          this.terrainLayer=layer={image,plan:landforms,height,revision,ratio};
        }
        this.ctx.drawImage(layer.image,0,0,layer.image.width/ratio,layer.image.height/ratio);
      }catch{
        this.createTerrainCanvas=undefined;this.terrainLayer=undefined;paint(this.ctx);
      }
    }else paint(this.ctx);
    return {map,palette,landforms,edges,routes};
  }
  private battle(interactive=true):void{
    const s=this.session,b=s.match!.battle,{width:w,height:h,top,bottom}=this.viewport;
    if(this.campOwners.size!==b.camps.length)for(const camp of b.camps)this.campOwners.set(camp.id,camp.owner);
    this.decisiveAtmosphere.update(b);
    this.strategyFeedback.observe(b);
    const boardTop=top+this.boardHeaderHeight,footer=this.footerHeight,boardHeight=h-bottom-footer-boardTop;
    const fy=h-bottom-footer,lift=fieldOrderLift(h,top,bottom);
    // The shortest usable viewports need the entire city, not just its centre, below the header.
    const spaced=spacedSites(b.topology);
    this.grid=fieldGrid(b);
    const north=SITE_BOUNDS.top-(this.grid?56:46);
    // Leave room for the city summary above and the drag preview below.
    const gutter=Math.max(0,Math.min(45,(h-top-bottom-565)*.4));
    const fieldTop=top+84+gutter,fieldBottom=fy-lift-22-gutter;
    const span=SITE_BOUNDS.bottom-north+46;
    let k=spaced?Math.min(w/312,(fieldBottom-fieldTop)/span):this.boardScale;
    // The outer centres keep an 11% inset to reduce accidental edge back-swipes. Limit stretch on short landscape screens.
    const triangle=b.topology?.version===12&&b.factions.length===3;
    const kxRatio=triangle?.685:b.camps.length>=12&&w>=340?.74:.78;
    const kx=spaced?Math.min(w*kxRatio/(SITE_BOUNDS.right-SITE_BOUNDS.left),k*1.65):k;
    const boardY=boardTop+(boardHeight-540*k)/2;
    const slack=fieldBottom-fieldTop-span*k;
    this.board={x:(w-360*kx)/2,y:spaced?fieldTop-north*k+slack/2:boardY,k,kx};
    if(triangle){
      // Stretch the three-way ring vertically on screen without changing travel distances.
      const scale=1.32;
      this.board.y-=FIELD_CENTER_Y*k*(scale-1);this.board.k*=scale;k=this.board.k;
    }
    const nightPanel=this.nightPanel;this.nightPanel=false;
    const terrainPoint=(p:Point)=>this.project(p.x,p.y);
    const micro=!s.profile?.settings.reducedMotion&&this.microShake&&b.gameMs<this.microShake.until?Math.sin((this.microShake.until-b.gameMs)*.14)*this.microShake.amp*((this.microShake.until-b.gameMs)/180):0;
    const fieldShake=this.comboCinematic.shake(b.gameMs,!!s.profile?.settings.reducedMotion)+micro;
    if(fieldShake){
      this.ctx.save();this.ctx.translate(fieldShake,fieldShake*.3);
    }
    const {map,palette,landforms,edges:terrainEdges,routes}=this.drawMapTerrain(b,terrainPoint,k,w,h,h-bottom-footer);
    if(fieldShake)this.ctx.restore();
    // Reserve city feedback before cosmetic river and marching particles.
    const reducedFx=!!s.profile?.settings.reducedMotion;
    const comboSlots=this.comboCinematic.slots(b.gameMs);
    let pulseCost=reducedFx?0:comboSlots+this.comboCinematic.castSlots(b.gameMs)+this.chainFire.slots(b);
    const badges=new Map(b.camps.map(camp=>{
      const badge=this.campBadge(camp);
      const pulse=camp.ability&&pulseCost<VFX_LIMITS.field?this.cityFeedback.frame(camp,b.gameMs):undefined;
      if(pulse)pulseCost++;
      const arrow=this.campUpgradeReady(camp)?upgradeArrowRect(badge):undefined;
      return [camp.id,{...badge,arrow,pulse,radius:badgeRadius(camp.tier)*badge.scale}];
    }));
    const accents=this.activeAccents(VFX_LIMITS.field-pulseCost);
    const accentCost=this.effects.reduce((n,{event})=>n+(accents.has(event.id)?battleAccentCost(event):0),0);
    let trailSlots=VFX_LIMITS.field-pulseCost-accentCost;
    if(landforms){this.ctx.save();this.ctx.beginPath();this.ctx.rect(0,0,w,h-bottom-footer);this.ctx.clip();
      if(landforms.river)trailSlots-=drawRiverFlow(this.ctx,landforms.river.points,landforms.river.width,b.gameMs,!!s.profile?.settings.reducedMotion,trailSlots);
      this.ctx.restore();}
    const pausePressed=this.gesture?.region?.id==='pause'&&!this.gesture.drag;
    if(interactive){
      this.regions.push({id:'pause',label:'暂停',x:10,y:top,w:44,h:44,run:()=>{this.cancel();void s.pause();}});
    }
    const stats=b.result?.stats??battleStats(b),owned=stats.find(st=>st.faction==='P')!.camps;
    const alert=this.threats.update(b);if(alert.fresh&&s.page==='battle')this.onThreat();
    drawFieldHeader(this.ctx,w,top,pausePressed,stats,b.result,b,!!(this.gesture?.drag&&this.gesture.source),b.camps.length,this.viewport.rightInset??0,
      reducedFx?0:this.decisiveAtmosphere.badgePulse(b.gameMs));
    if(this.aiming&&s.slowing){
      const c=this.ctx,f=s.aimFraction,fieldY=top+62,fieldH=fy-lift-fieldY;
      if(!this.aimVignetteGrad){
        const g=c.createRadialGradient(0,0,.45,0,0,1.38);
        g.addColorStop(0,'#130F1500');g.addColorStop(.58,'#18151240');g.addColorStop(1,'#0F0F0C94');
        this.aimVignetteGrad=g;
      }
      c.save();c.globalAlpha*=reducedFx?1:Math.min(1,f*12,.35+(1-f)*20);
      c.translate(w/2,fieldY+fieldH/2);c.scale(w/2,fieldH/2);
      c.fillStyle=this.aimVignetteGrad;c.fillRect(-1,-1,2,2);
      c.restore();
    }else if(alert.campId||b.gameMs<this.underAttackUntil){
      const c=this.ctx,quiet=!!s.profile?.settings.reducedMotion;
      const remain=b.gameMs<this.underAttackUntil?Math.min(1,(this.underAttackUntil-b.gameMs)/450):1;
      const pulse=quiet?.24:(.18+.14*Math.sin(b.gameMs/140))*remain;
      const specs=[[0,0,26,0],[w,0,-26,0],[0,0,0,26],[0,h,0,-26]] as const;
      if(!this.attackEdgeGrads||this.attackEdgeGrads.w!==w||this.attackEdgeGrads.h!==h){
        this.attackEdgeGrads={w,h,grads:specs.map(([x,y,dx,dy])=>{
          const edge=c.createLinearGradient(x,y,x+dx,y+dy);
          edge.addColorStop(0,'#B81B14E0');edge.addColorStop(.45,'#8F140E66');edge.addColorStop(1,'#8F140E00');
          return edge;
        })};
      }
      c.save();c.globalAlpha*=Math.max(0,Math.min(.42,pulse));
      specs.forEach(([x,y,dx,dy],i)=>{
        c.fillStyle=this.attackEdgeGrads!.grads[i]!;c.fillRect(x,y,dx||w,dy||h);
      });
      c.restore();
    }
    if(this.aiming&&s.slowing){this.box(58,top+3,42,28,'#4E3010E8',14,'#FFD87A');this.text(`×${AIM_SPEED_PERCENT/100}`,79,top+17,13,'#FFF0B8',700,'center');}
    else if(interactive&&!b.result){
      const fast=s.fastForward,spPressed=this.gesture?.region?.id==='speed-toggle'&&!this.gesture.drag;
      this.box(58,top+3,42,28,spPressed?'#5A3412F0':fast?'#6D380EE8':'#1F1711CC',14,fast?'#FFD87A':'#8A6A3E88');
      this.text(fast?'×2':'×1',79,top+17,13,fast?'#FFF0B8':'#D6C39E',fast?700:600,'center');
      this.regions.push({id:'speed-toggle',label:fast?'切回常速 ×1':'开启倍速 ×2',x:56,y:top,w:46,h:44,run:()=>{s.toggleFastForward();}});
    }
    const held=this.gesture;
    if(interactive&&held?.tapCamp&&!held.drag&&!this.card&&!held.region?.id.startsWith('relay-mark-')&&this.now-held.started>=CITY_HOLD_MS){
      if(!held.inspectingCity)this.showCityHint(held.tapCamp);
      held.inspectingCity=true;
      this.cityHintUntil=this.now+CITY_HINT_MS;
    }
    if(this.selected&&this.cityHintUntil&&this.now>=this.cityHintUntil)this.selected=null;
    const selected=b.camps.find(c=>c.id===this.selected);
    if(!selected)this.selected=null;
    const g=this.gesture,source=g?.source?b.camps.find(c=>c.id===g.source):undefined;
    if(g)this.updateRelayGesture(g);
    const via=g?.relayVia?b.camps.find(c=>c.id===g.relayVia):undefined;
    const target=g?(g.drag&&g.source?this.dragTarget(g.point.x,g.point.y,g.source,g.relayVia):this.campAt(g.point.x,g.point.y)):null;
    const relayEnd=!!via&&!!target&&target!==source&&target!==via;
    const relayConnected=relayEnd&&neighbors(b,via.id).includes(target.id);
    const relayBusy=relayConnected&&b.armies.some(a=>a.targetId===via.id&&a.relayTargetId);
    const relayValid=relayConnected&&!relayBusy;
    const previewTarget=via??target;
    const routeChoice=source&&g?.drag&&(!this.card||this.card==='march')?this.resolveDragRoute(b,g,source,previewTarget):{directOnly:!!via};
    const preview=source&&g?.drag&&(!this.card||this.card==='march')?dispatchPreview(b,source,previewTarget,this.card==='march',routeChoice.directOnly,routeChoice.viaId):null;
    const roadSource=this.gesture?.source??(selected?.owner==='P'?selected.id:null);
    if(roadSource&&!g?.drag)drawRoads(this.ctx,b,terrainPoint,roadSource,Math.min(1,k),true);
    if(b.mapId!=='A05'&&landforms?.bridges.length){
      const active=roadSource?landforms.bridges.filter(b=>map.roads[b.routeIndex]!.includes(roadSource)).map(b=>b.routeIndex):undefined;
      this.ctx.save();this.ctx.beginPath();this.ctx.rect(0,0,w,fy);this.ctx.clip();
      drawBattlefieldBridges(this.ctx,landforms,active,this.pixelRatio);
      // Reserve assets/art/ford-snow.png here. Dragging already shows the terrain and ETA.
      if(landforms.ford&&!g?.drag&&this.card!=='ambush')this.fieldText('浅滩',landforms.ford.x,landforms.ford.y,12,'#FFE9AA');
      this.ctx.restore();
    }
    if(b.mapId==='A05')this.chainFire.draw(this.ctx,b,terrainPoint,!!s.profile?.settings.reducedMotion);
    for(const army of b.armies)if(army.relayTargetId){const via=b.camps.find(c=>c.id===army.targetId)!,end=b.camps.find(c=>c.id===army.relayTargetId)!;const a=this.point(via),z=this.point(end),c=this.ctx;
      c.save();c.globalAlpha*=.7;c.setLineDash([6,5]);c.lineDashOffset=s.profile?.settings.reducedMotion?0:-b.gameMs/65;
      c.strokeStyle='#E5C289';c.lineWidth=2;traceRoad(c,a,z);c.stroke();c.restore();
      const angle=roadAngle(a,z,.55),mid=roadPoint(a,z,.55);
      this.fieldText('→↘↓↙←↖↑↗'[(Math.round(angle*4/Math.PI)+8)%8]!,mid.x,mid.y,18,'#FFDB82');}
    const opening=interactive&&s.match!.firstBattle&&!alert.campId&&!selected&&!this.card&&!g?.drag?openingCue(b):null;
    const upgrade=interactive&&(s.match!.firstBattle||s.profile!.careerWins===0)&&!opening&&!alert.campId&&!selected&&!this.card&&!g?.drag?upgradeCue(b,s.hasPlayerUpgrade):null;
    const cue=opening;
    if(cue?.source&&cue.target){
      const fromP=this.point(cue.source),toP=this.point(cue.target);
      this.route(fromP,toP,'#FFE59D',!s.profile?.settings.reducedMotion);
      if(!s.profile?.settings.reducedMotion){
        const u=(b.gameMs%1400)/1400,e=u<.5?2*u*u:1-(-2*u+2)**2/2;
        const gx=fromP.x+(toP.x-fromP.x)*e,gy=fromP.y+(toP.y-fromP.y)*e;
        const ang=Math.atan2(toP.y-fromP.y,toP.x-fromP.x),c=this.ctx;
        c.save();c.globalAlpha*=u<.15?u/.15:u>.85?(1-u)/.15:1;
        c.beginPath();c.arc(gx,gy,9,0,Math.PI*2);c.fillStyle='#FFE89E55';c.fill();
        c.beginPath();c.arc(gx,gy,4.5,0,Math.PI*2);c.fillStyle='#FFF6CC';c.fill();
        c.translate(gx,gy);c.rotate(ang);
        c.beginPath();c.moveTo(9,0);c.lineTo(2,-5);c.lineTo(2,5);c.closePath();c.fillStyle='#FFE28A';c.fill();
        c.restore();
      }
    }
    const chainCamps=g?.drag&&!via&&source?.owner==='P'&&g.chainSources?.length&&preview?.valid&&preview.stops.length===2
      ?g.chainSources.map(id=>b.camps.find(c=>c.id===id)).filter((c):c is NonNullable<typeof c>=>!!c&&c.owner==='P'&&c.id!==source.id&&c.id!==target?.id&&c.garrison>=2):[];
    const extras=chainCamps.filter(c=>!target||neighbors(b,c.id).includes(target.id));
    const sent=(preview?.sent??0)+extras.reduce((sum,c)=>sum+Math.floor(c.garrison/2),0);
    const locked=preview?.valid&&target&&(!via||target===via||relayValid)?target:null;
    // Reuse the isolated forecast while the finger rests on the same order.
    if(locked&&source&&preview&&!via&&locked.owner!=='P'){
      const sources=[source.id,...extras.map(c=>c.id)],march=this.card==='march';
      const key=[b.id,b.nextEventId,locked.id,locked.owner,locked.garrison,sent,sources.join(','),
        march,routeChoice.viaId,routeChoice.directOnly,decisiveSiegePercent(b,b.gameMs+preview.travelMs)].join(':');
      if(this.forecast?.key!==key||b.gameMs<this.forecast.at||b.gameMs-this.forecast.at>=200){
        this.forecast={key,at:b.gameMs,estimate:forecastSiege(b,sources,locked.id,march,routeChoice)};
      }
    }else this.forecast=undefined;
    const estimate=this.forecast?.estimate;
    const routeColor=!locked?'#DEA17D':via||locked.owner==='P'||estimate?.result==='援防'?'#EAC785':
      estimate?.result==='优势'?'#B7DA9B':estimate?.result==='险胜'?'#EBD08C':'#EE9369';
    if(g?.drag&&source?.owner==='P'&&preview){
      const snapKey=locked?`${locked.id}:${routeChoice.viaId??(routeChoice.directOnly?'d':'a')}`:undefined;
      if(g.snapId!==snapKey){g.snapId=snapKey;g.snapAt=b.gameMs;if(locked)this.haptic?.('snap');}
      if(preview.valid){
        for(let i=1;i<preview.stops.length;i++){
          this.route(this.point(preview.stops[i-1]!),this.point(preview.stops[i]!),routeColor,!reducedFx);
        }
      }else this.route(this.point(source),g.point,routeColor,!reducedFx,false);
      for(const extra of chainCamps){
        const ok=extras.includes(extra);
        this.route(this.point(extra),target&&ok?this.point(target):g.point,ok?routeColor:COLORS.muted,!reducedFx,ok);
      }
      if(via)this.route(this.point(via),target?this.point(target):g.point,routeColor,!reducedFx,relayValid);
      this.ctx.save();
      for(const id of preview.towerIds){const tower=b.camps.find(c=>c.id===id)!;this.ctx.strokeStyle=COLORS.enemy1;this.ctx.lineWidth=1;this.ctx.setLineDash([3,5]);this.rangePath(tower,weaponRange(weaponOf(b,tower)!));this.ctx.stroke();}
      this.ctx.restore();
    }
    this.ctx.save();this.ctx.beginPath();this.ctx.rect(0,top+82,w,h-bottom-footer-top-82);this.ctx.clip();
    for(const camp of b.camps){const radius=visibleWeaponRange(b,camp,camp===selected);if(radius===null)continue;
      const active=camp===selected;
      const previewOnly=!hasActiveGarrison(b,camp);
      this.ctx.lineWidth=active?1.25:1;this.ctx.strokeStyle=active?'#E5D3ACD9':'#D4C79880';
      this.ctx.setLineDash(previewOnly?[1,5]:[4,4]);this.rangePath(camp,radius);this.ctx.stroke();
    }this.ctx.restore();
    if(!s.profile?.settings.reducedMotion){
      const c=this.ctx;c.save();c.beginPath();c.rect(0,top+82,w,h-bottom-footer-top-82);c.clip();
      c.setLineDash([5,4]);c.lineWidth=2.5;c.strokeStyle=palette==='A02'?'#5B3317':'#FFDF8B';
      for(const {event:e} of this.effects){
        const age=b.gameMs-e.atMs;
        if(e.type!=='tower-shot'||e.splash||age<0||age>=400)continue;
        const source=b.camps.find(city=>city.id===e.sourceId);
        if(!source||source.owner!==e.faction||!weaponOf(b,source))continue;
        c.globalAlpha=.25*Math.min(1,(400-age)/200);this.rangePath(source,weaponRange(weaponOf(b,source)!));c.stroke();
      }
      c.restore();
    }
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
    const compactStatus=k<.8;
    const moving=b.armies.map(a=>{
      const position=armyPosition(a,b.gameMs),from=this.project(a.from.x,a.from.y),to=this.project(a.to.x,a.to.y);
      const walked=distance(a.from,position),length=distance(a.from,a.to),t=walked/length;
      const chain=b.mapId==='A05'&&linkedShips(a.sourceId).includes(a.targetId);
      const point=roadPoint(from,to,t,chain),angle=roadAngle(from,to,t,chain);
      // Snap the common HUD origin once. The formation keeps its full-precision world position.
      const anchor={x:Math.round(point.x*pixelRatio)/pixelRatio,y:Math.round(point.y*pixelRatio)/pixelRatio};
      const routeIndex=terrainEdges.findIndex(([from,to])=>from===a.sourceId&&to===a.targetId||from===a.targetId&&to===a.sourceId);
      const corridors=routes[routeIndex]?.corridors;
      const formation=marchFormation(from,point,angle,a.remainingCount,crowded,corridors,{
        to,t,chain,scale:Math.min(1,k),gate:CAMP_RADIUS/length,age:b.gameMs-a.departedAtMs,mounted:a.troopType==='cavalry',
      });
      // Centre the body and standard on the route point between the plaque and the next roof.
      const steep=steepRoad(a.from,a.to),unitScale=spaced?Math.min(1.06,Math.max(.64,k*(steep?.94:1))):1;
      const feetOffset=spaced&&steep?7*k:0;
      if(spaced)for(const member of formation){
        member.scale*=unitScale;
        member.point.y+=feetOffset;
      }
      const slowed=slowedOnRoad(a,b),forced=isMarching(b,a),march=forced&&!slowed;
      const sideCount=steep&&(spaced||forced||!!a.maneuver);
      let status='';
      if(a.maneuver?.returning)status=slowed?'返·缓':'返';
      else if(slowed)status='缓';
      else if(march)status=b.camps.some(c=>c.id===a.targetId&&c.owner===a.faction)?'疾援':'';
      if(steep&&status)status+=to.y<from.y?'↑':'↓';
      const sideCue=compactStatus&&sideCount&&a.maneuver&&!march?status:'';
      return {army:a,point,anchor,routeIndex,march,status:sideCue?'':status,sideCue,walked,from,to,t,chain,remaining:distance(position,a.to),angle,formation,sideCount,unitScale,feetOffset};
    });
    const guidedRoutes=new Set<string>();let guides=0;
    for(const {army:a,point:p,march,from,to,t,chain}of [...moving].sort((a,z)=>Number(z.army.faction==='P')-Number(a.army.faction==='P')||a.army.arrivalAtMs-z.army.arrivalAtMs)){
      const key=`${a.faction}:${a.sourceId}:${a.targetId}`;if(guidedRoutes.has(key)||guides>=24)continue;
      guidedRoutes.add(key);guides++;drawMarchGuide(this.ctx,p,to,a.faction,b.gameMs,!!s.profile?.settings.reducedMotion,march,a.faction==='P'&&!crowded,from,t,chain);
    }
    this.retreats.observe(b,!s.profile?.settings.reducedMotion);
    const bounds={x:8,y:boardTop,w:w-16,h:boardHeight},obstacles:FieldObstacle[]=[];
    const fireTop=top+this.decisiveAtmosphere.statusTop(b.gameMs);
    let badgeBottom=0;
    const unitBadges:Rect[]=[];
    for(const camp of b.camps){
      const p=this.point(camp),visual=this.campVisual(camp),roofHeight=(visual.feet-visual.roof)*.4;
      const roof=visual.roof,width=visual.width*visual.fit;
      // The upper roof occupies the middle of the transparent sprite, not its empty upper corners.
      obstacles.push({buildingId:camp.id,x:p.x-width*.36-2,y:roof-2,w:width*.72+4,h:roofHeight+2},
        {buildingId:camp.id,x:p.x-width/2-2,y:roof+roofHeight,w:width+4,h:p.y+18-roof-roofHeight});
      const badge=badges.get(camp.id)!,arrow=badge.arrow;
      badgeBottom=Math.max(badgeBottom,badge.y+badge.radius+2);
      // Floating feedback must leave the count and upgrade arrow clear.
      const badgeWidth=arrow?Math.max(44,badge.width):Math.max(badge.right-badge.left,2*badge.radius)+4;
      obstacles.push({x:badge.x-badgeWidth/2,y:badge.y-26,w:badgeWidth,h:28+badge.radius});
      if(camp.owner==='P'&&b.armies.some(a=>a.faction==='P'&&a.targetId===camp.id&&a.relayTargetId))obstacles.push(this.relayMarker(camp));
      const status=(value:string,y:number,size:number,symbol=false)=>{this.ctx.font=`600 ${size}px sans-serif`;const width=this.ctx.measureText(value).width+(symbol?14:6);obstacles.push({x:p.x-width/2,y:y-size/2-2,w:width,h:size+4});};
      const size=w<340?16:18,side=badge.x<w/2?1:-1;
      const center=badge.x+side*((camp.garrison>=100?19:17)*badge.scale+size/2+1);
      const unit={x:center-size/2,y:badge.y-size/2,w:size,h:size};
      unitBadges.push(unit);obstacles.push(unit);
      if(camp.id===GATE_ID)obstacles.push({x:p.x-62,y:p.y+5,w:40,h:16});
      if(camp.owner==='P'&&camp.id===alert.campId)status('末城受袭',p.y-40,11);
      if(arrow)obstacles.push(arrow);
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
    const struck=new Set<string>();
    for(const {event:e,created} of this.effects){
      if(e.type==='army-loss'&&e.targetId&&created<=b.gameMs&&b.gameMs-created<HIT_MS)struck.add(e.targetId);
    }
    // Reserve the entire column's dispatched digit width, including merged rear ranks.
    const digitWidth=9,minBadgeWidth=34;
    const groups=new Map<string,{count:number;initial:number;teams:number;last:Point;slow:string;hit:boolean}>();
    const columns=new Map<string,NonNullable<ReturnType<typeof groups.get>>>();
    for(const {army:a,point,status,sideCue} of [...moving].sort((a,b)=>a.remaining-b.remaining)){
      const key=a.faction+':'+a.sourceId+':'+a.targetId,front=columns.get(key);
      const slow=(sideCue||status).includes('缓')?sideCue||status:'';
      if(front&&distance(front.last,point)<24){
        front.count+=a.remainingCount;front.initial+=a.initialCount;front.teams++;front.last=point;front.slow||=slow;front.hit||=struck.has(a.id);
      }else{
        const group={count:a.remainingCount,initial:a.initialCount,teams:1,last:point,slow,hit:struck.has(a.id)};
        columns.set(key,group);groups.set(a.id,group);
      }
    }
    const priority=crowded?[...moving].sort((a,z)=>Number(z.army.faction==='P')-Number(a.army.faction==='P')||a.army.arrivalAtMs-z.army.arrivalAtMs):moving;
    const labels=this.armyLabels.layout(priority.filter(m=>groups.has(m.army.id)).map(({army:a,anchor,routeIndex})=>{
      const group=groups.get(a.id)!;
      const width=Math.max(minBadgeWidth,20+String(group.initial).length*digitWidth)+(group.teams>1?18:0);
      return {id:a.id,point:anchor,routeIndex,width};
    }),bounds,{gameMs:b.gameMs,reduced:quiet,compact:compactStatus,pixelRatio});
    for(const {army:a,point,anchor,angle,sideCount} of priority){
      const r=labels.get(a.id);if(!r)continue;
      const from=this.point(a.from),to=this.point(a.to);
      const gap=distance(to,point),back=Math.max(0,28-gap);
      r.h=17;
      r.x+=-Math.cos(angle)*back;
      const grouped=groups.get(a.id)!.teams>1;
      r.y+=3.5-Math.sin(angle)*back;
      if(sideCount&&!grouped){
        r.x=(from.x+to.x)/2<w/2?anchor.x+22:anchor.x-22-r.w;
        r.y=anchor.y-20-Math.sin(angle)*back;
      }
      r.x=Math.max(8,Math.min(w-8-r.w,r.x));
      r.y=Math.max(top+62,Math.min(fy-lift-r.h,r.y));
    }
    const protectedAreas:Rect[]=[...unitBadges];
    if(g?.drag&&target){
      const badge=badges.get(target.id)!,radius=Math.max(16,badge.radius);
      protectedAreas.push({x:badge.left,y:badge.y-radius,w:badge.right-badge.left,h:2*radius},{x:g.point.x-20,y:g.point.y-20,w:40,h:40});
    }
    for(const camp of b.camps)if(b.armies.some(a=>a.targetId===camp.id&&a.relayTargetId))protectedAreas.push(this.relayMarker(camp));
    for(const badge of badges.values()){
      const radius=Math.max(13,badge.radius);
      protectedAreas.push({x:badge.left,y:badge.y-radius,w:badge.right-badge.left,h:2*radius});
    }
    if(this.card&&labels.size)protectedAreas.push({x:8,y:this.cardHintY,w:w-16,h:44});
    separateMarchCounts(labels,labels.size>=3?{...bounds,y:top+62,h:fy-lift-top-62}:bounds,protectedAreas);
    for(const {army,sideCue} of moving)if(sideCue){
      const r=labels.get(army.id);
      if(r)obstacles.push({x:r.x,y:r.y+r.h,w:r.w,h:12});
    }
    this.armyBadges=labels;
    const validCities=new Set<string>();
    if(this.card&&!preview){
      for(const camp of b.camps){
        const valid=this.card==='march'?camp.owner==='P'&&b.camps.some(target=>dispatchPreview(b,camp,target,true).valid):cardTargetPreview(b,this.card,camp).valid;
        if(valid)validCities.add(camp.id);
      }
    }
    // Ground target marks stay below city artwork and every authoritative count.
    const comboHints=activeComboHints(b);
    for(const camp of b.camps){
      const cp=this.point(camp);
      drawCampGlow(this.ctx,cp,camp.tier,camp.owner,b.gameMs,quiet,Math.min(1,k));
      const hint=comboHints.targets.get(camp.id);
      if(hint&&hint.untilMs>b.gameMs){
        const frac=Math.max(0,Math.min(1,(hint.untilMs-b.gameMs)/Math.max(1,hint.durationMs)));
        const pulse=quiet?1:.92+.08*Math.sin(b.gameMs/110);
        const rx=33*Math.min(1.08,k)*pulse,ry=18*Math.min(1.08,k)*pulse;
        this.ctx.save();
        this.ctx.strokeStyle='#FFE38A';this.ctx.lineWidth=2.4;
        this.ctx.beginPath();this.ctx.ellipse(cp.x,cp.y+7,rx,ry,0,-Math.PI/2,-Math.PI/2+Math.PI*2*frac);this.ctx.stroke();
        this.ctx.restore();
      }
    }
    if(cue)drawStrategyTarget(this.ctx,this.point(cue.target),b.gameMs,quiet,fxScale);
    if(this.card)for(const camp of b.camps)if(validCities.has(camp.id))drawStrategyTarget(this.ctx,this.point(camp),b.gameMs,quiet,fxScale);
    if(g?.drag&&source?.owner==='P'&&preview&&target&&target!==source)this.targetHalo(this.point(target),routeColor,true);
    // Fixed layers: bridges, ground glows, buildings, badges, then marching units and particles.
    const launches=this.launches;launches.clear();
    const ignitions=new Map<string,number>(),impacts=new Map<string,number>(),captures=new Map<string,{age:number;change:CaptureChange;strength:number}>(),upgrades=new Map<string,number>();
    for(const {event:e,created,owner,change}of this.effects){
      if(!e.targetId||created>b.gameMs)continue;
      if(e.type==='dispatch'&&e.sourceId&&e.faction==='P'&&!quiet&&!crowded&&accents.has(e.id)&&b.gameMs-created<280)
        launches.set(e.sourceId,b.gameMs-created);
      if(e.type==='capture')ignitions.delete(e.targetId);
      if((e.type==='fire-spread'||e.type==='card'&&e.reason==='feint')&&b.gameMs-created<300)ignitions.set(e.targetId,b.gameMs-created);
      if(e.type==='upgrade'&&accents.has(e.id))upgrades.set(e.targetId,b.gameMs-created);
      if(change&&b.gameMs-created<CAPTURE_WAVE_MS&&e.faction===b.camps.find(c=>c.id===e.targetId)?.owner){
        // Excess captures keep only the static ownership marker, never extra field particles.
        const strength=accents.has(e.id)?(change.last?1.2:change.previous===null?.92:1):0;
        captures.set(e.targetId,{age:b.gameMs-created,change,strength});
      }
      if(e.type==='arrival'&&e.reason==='enemy'||e.type==='garrison-loss'&&(e.amount??0)>0){
        const age=b.gameMs-created;
        if(age<HIT_MS&&b.camps.find(c=>c.id===e.targetId)?.owner===owner)impacts.set(e.targetId,age);
      }
    }

    const actors:{depth:number;draw:()=>void}[]=[];
    for(const camp of b.camps){
      const p=this.point(camp),active=camp.id===this.selected||camp.id===this.gesture?.source||chainCamps.some(c=>c.id===camp.id);
      if(camp.feintUntil>b.gameMs)drawFireGround(this.ctx,p,fxScale,b.gameMs,quiet);
      if(camp.spreadUntil&&!quiet)drawFireReflection(this.ctx,p,fxScale,b.gameMs);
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
      const capture=captures.get(camp.id),age=capture?.age??-1,hitAge=impacts.get(camp.id);
      const launch=camp.owner==='P'&&hitAge===undefined?launches.get(camp.id):undefined;
      const recoil=launch===undefined?1:1+.025*Math.sin(launch*Math.PI/140)*(1-launch/280);
      const snapAge=b.gameMs-(g?.snapAt??b.gameMs);
      const snap=locked===camp&&!reduced?1.025+.03*Math.sin(Math.min(1,snapAge/170)*Math.PI):1;
      const upBounce=upgradeAge!==undefined&&upgradeAge<220&&!reduced?1+.16*Math.sin(upgradeAge/220*Math.PI):1;
      const scale=(age>=0&&age<200?captureScale(age,reduced||crowded||!capture?.strength):hitAge!==undefined?hitScale(hitAge,reduced||crowded):recoil)*upBounce;
      if(camp.id===alert.campId)drawThreatRing(this.ctx,p,b.gameMs,reduced,alert.emphasized);
      if(capture?.strength&&camp.owner&&!crowded){
        const strength=capture.strength*fxScale;
        drawCaptureWave(this.ctx,p,camp.owner,age,reduced,strength,false);
        drawCaptureGlow(this.ctx,p,camp.owner,age,reduced,strength);
      }
      actors.push({depth:visual.feet,draw:()=>{
        this.ctx.save();if(this.card&&!preview&&!validCities.has(camp.id))this.ctx.globalAlpha*=.45;
        if(fieldShake)this.ctx.translate(fieldShake,fieldShake*.3);
        const shake=hitAge===undefined?0:impactFrame(1,hitAge,reduced||crowded)?.offsetX??0;
        // Keep the touch-size floor in campVisual, but fit the painted city to the board
        // on very short screens. Scale around its feet so roads and labels stay put.
        const {feet,fit}=visual;
        this.ctx.translate(p.x+shake,feet);this.ctx.scale(fit*snap*scale,fit*snap*(age>=0&&age<200||launch!==undefined?2-scale:scale));this.ctx.translate(-p.x,-feet);
        const aim=towerAims.get(camp.id);
        // Allocate ambient oil smoke only after moving formations have claimed their trails.
        const quietFitting=reduced||crowded||camp.ability==='fire'&&trailSlots<2;
        if(camp.ability==='fire'&&!quietFitting)trailSlots-=2;
        drawFieldCity(this.ctx,p.x,visual.y,visual.size,camp,!!b.tuningVersion,b.gameMs,quietFitting,aim,palette);
        if(camp.owner===null&&camp.garrison>0)this.drawNeutralSentry(p.x,feet,visual.scale,camp.type,camp.ability);
        const pulse=badges.get(camp.id)!.pulse;
        if(pulse?.kind==='grain'){
          const prop=CITY_FITTINGS[camp.tier].grain;
          const center={x:p.x+prop.x*visual.scale,y:visual.y+prop.y*visual.scale};
          drawCityAbilityPulse(this.ctx,center,'grain',b.gameMs-pulse.at,reduced||crowded,visual.scale);
        }
        const flash=upgradeAge===undefined?0:(camp.tier===3?.3:.22)*Math.max(0,1-upgradeAge/200);
        if((hitAge!==undefined||flash>0)&&!reduced&&!crowded){
          this.ctx.save();this.ctx.globalCompositeOperation='screen';this.ctx.globalAlpha*=hitAge===undefined?flash:.25*(1-hitAge/HIT_MS);
          drawFieldCity(this.ctx,p.x,visual.y,visual.size,camp,!!b.tuningVersion,b.gameMs,true,aim,palette);
          if(hitAge!==undefined)drawHitLight(this.ctx,p.x,visual.y,visual.size);
          this.ctx.restore();
        }
        this.ctx.restore();
      }});
    }
    for(const ghost of this.retreats.frames(b.gameMs)){
      const p=this.point(ghost.position);this.ctx.save();this.ctx.globalAlpha=ghost.alpha;
      marchingSoldier(this.ctx,p.x,p.y,ghost.troopType,ghost.faction);drawArt(this.ctx,`flag-${ghost.faction}`,p.x-4,p.y-24,17,17);this.ctx.restore();
    }
    for(const {army:a,point:p,march,angle,formation,walked} of moving){
      this.ctx.save();
      const phase=[...a.id].reduce((n,c)=>(n*31+c.charCodeAt(0))%997,0)/997;
      if(a.inspired&&animateMarch&&trailSlots>0){
        drawCityAbilityPulse(this.ctx,p,'drum',(b.gameMs-a.departedAtMs)%1200,false,.68);
        trailSlots--;
      }
      const cost=march?6:3,showTrail=animateMarch&&trailSlots>=cost;
      if(showTrail)trailSlots-=cost;
      const rear=showTrail&&formation.length>1?Math.min(48,distance(p,formation[formation.length-1]!.point)):0;
      marchTrail(this.ctx,p,angle,a.faction,walked,quiet,!showTrail,march,!guidedRoutes.has(`${a.faction}:${a.sourceId}:${a.targetId}`),rear);
      for(let i=0;i<formation.length;i++){
        const member=formation[i]!;
        actors.push({depth:member.point.y+4,draw:()=>{
        this.ctx.save();
        const radius=(a.troopType==='cavalry'?10:7)*member.scale;
        this.ctx.beginPath();this.ctx.ellipse(member.point.x,member.point.y+5*member.scale,radius,2.5*member.scale,0,0,Math.PI*2);
        this.ctx.fillStyle='#160F0A55';this.ctx.fill();
        marchingSoldier(this.ctx,member.point.x,member.point.y,a.troopType,a.faction,member.scale,animateMarch?Math.sin(walked/(a.troopType==='cavalry'?2.2:2.95)+phase*6.28+i*1.4)*(march?1:.8):0,i===0?bowLifts.get(a.id)??0:0,Math.cos(member.angle)<-.1?-1:1,infantryDistanceFrame(walked,i,animateMarch,phase),!quiet&&struck.has(a.id));
        this.ctx.restore();
        }});
      }
      this.ctx.restore();
    }
    // An active trap stays on the ground under passing troops. Selection rings stay on top.
    const groundAmbush=this.card!=='ambush';
    if(groundAmbush&&b.ambushes?.length)this.drawAmbushes(obstacles,null,actors);
    for(const actor of actors.sort((a,z)=>a.depth-z.depth))actor.draw();
    for(const camp of b.camps){
      const p=this.point(camp);
      drawTacticWindow(this.ctx,p,camp,b.gameMs,quiet,fxScale,camp.spreadUntil?SPREAD.durationMs:FEINT.durationMs,fireTop,w);
      if(camp.feintUntil>b.gameMs)drawRoofFire(this.ctx,p,this.campVisual(camp).roof,fireTop,fxScale,b.gameMs,ignitions.get(camp.id),quiet||crowded);
      // Smoke and embers belong to the strategy pool. Show the painted order at the stores.
      drawCampActivity(this.ctx,p,camp,b.gameMs,Math.min(1.15,k),quiet,crowded||camp.feintUntil>b.gameMs,camp.garrison<mobilizeCapacity(campCapacity(camp,factionOf(b,camp.owner),b)));
    }
    for(const {event:e,created,uniform}of this.effects){
      if(e.type!=='army-loss'||created>b.gameMs||b.gameMs-created>=300)continue;
      const army=b.armies.find(a=>a.id===e.targetId),unit=uniform??army;
      const hit=army&&e.reason!=='barrage'?armyPosition(army,b.gameMs):e.position;
      if(!unit||!hit)continue;
      const p=this.point(hit);
      soldierHit(this.ctx,p.x,p.y,unit.troopType,unit.faction,b.gameMs-created,quiet||crowded);
    }
    this.drawCombatAccents(accents);
    this.particles.draw(this.ctx,b,this.board.x,this.board.y,k,!!s.profile?.settings.reducedMotion||crowded,this.projectOnRoad);
    for(const camp of b.camps){
      const capture=captures.get(camp.id);
      if(!camp.owner)continue;
      const layout=this.ground?.cityLayout,flagScale=layout?.scale??fxScale;
      const p=this.point(camp),visual=this.campVisual(camp),size=flagScale*34;
      const x=Math.min(w-size*.45,p.x+visual.width*visual.fit*(camp.type==='archery'?.22:.33));
      const roof=Math.max(fireTop+size*.72,visual.roof+size*(camp.type==='archery'?.36:.28),
        layout?p.y-layout.radius+size*.72:-Infinity);
      drawCaptureFlag(this.ctx,x,roof,camp.owner,capture?.change??{previous:null,last:false},capture?.age??CAPTURE_MS+b.gameMs,
        quiet||crowded||!!capture&&!capture.strength,flagScale);
      if(capture)obstacles.push({x:x-size*.4,y:roof-size*.72,w:size*.8,h:size*.8});
    }
    // Projectiles and combo lettering stay behind all authoritative counts.
    obstacles.push(...labels.values());
    this.crossScreen.drawProjectiles(this.ctx,b,this.board.x,this.board.y,k,w,top+104,h-bottom-footer,!!s.profile?.settings.reducedMotion,this.projectOnRoad);
    if(!preview&&(!this.card||comboSlots))this.comboCinematic.draw(this.ctx,b,w,h,top,fy-lift,quiet,this.projectOnRoad,this.decisiveAtmosphere.bannerAge(b.gameMs)!==null,false,obstacles);
    const maneuver=g&&(this.card==='ambush'||this.card==='recall'||this.card==='defection')?this.maneuverTarget(this.card,g.point.x,g.point.y):null;
    if(!groundAmbush)this.drawAmbushes(obstacles,maneuver);
    if(this.card==='recall'||this.card==='defection')for(const {army:a,point} of moving)if(this.card==='recall'?!recallReason(b,a.id,'P'):!defectionReason(b,a.id,'P')){
      // drawStrategyTarget normally lifts the ring by five pixels above a city's foot.
      const target=spaced?{x:point.x,y:point.y+5}:point;
      drawStrategyTarget(this.ctx,target,b.gameMs,quiet,maneuver===a.id ? .78 : spaced?Math.min(.6,.4*k):.6);
    }
    this.strategyFeedback.draw(this.ctx,b,this.board.x,this.board.y,k,w,h-bottom-footer+1-fieldOrderLift(h,top,bottom),!!s.profile?.settings.reducedMotion,top+104,this.projectOnRoad,this.orderScrollX);
    // A rear rank walking past the leader must not cover the drum or march cue.
    for(const {army:a,anchor,march,status,unitScale,feetOffset} of moving){
      if(!crowded){
        if(!groups.has(a.id))continue;
        this.ctx.save();
        this.ctx.translate(anchor.x*(1-unitScale),anchor.y*(1-unitScale)+feetOffset);
        this.ctx.scale(unitScale,unitScale);
        drawArmyScale(this.ctx,anchor,a.remainingCount,a.faction,!!a.inspired,march,b.gameMs,quiet,status);
        this.ctx.restore();
      }
      else if(!labels.has(a.id))drawArt(this.ctx,`flag-${a.faction}`,anchor.x-4,anchor.y-24,17,17);
    }
    let uniformDigits:boolean|undefined;
    for(const {army:a,status,sideCue}of moving){const r=labels.get(a.id);if(!r)continue;
      const group=groups.get(a.id)!;
      const emblem=TROOP_MARK[a.troopType];
      this.box(r.x,r.y,r.w,r.h,'#191511E0',8,group.hit?'#FF514C':'#C6A676');
      this.text(emblem,r.x+8,r.y+9,11,'#FFE098',800,'center');
      const c=this.ctx;c.save();c.textAlign='center';c.textBaseline='middle';c.font='600 14px monospace';c.fillStyle='#FFF9EA';
      const count=String(group.count),suffix=group.teams>1?18:0,center=r.x+(r.w+12-suffix)/2;
      // Some mobile canvases silently substitute a proportional system font for monospace.
      uniformDigits??=c.measureText('1').width===c.measureText('8').width;
      if(uniformDigits)c.fillText(count,center,r.y+8.5,r.w-16-suffix);
      else for(let i=0;i<count.length;i++)c.fillText(count[i]!,center+(i-(count.length-1)/2)*digitWidth,r.y+8.5,digitWidth);
      c.restore();
      if(group.teams>1)this.text('×'+group.teams,r.x+r.w-10,r.y+8,10,'#FFDA87',600,'center');
      const cue=sideCue||(!status&&group.slow);
      if(cue)this.fieldText(cue,r.x+r.w/2,r.y+r.h+5,11,'#FFE096');
    }
    for(const [index,camp] of b.camps.entries()){
      const p=this.point(camp),active=camp.id===this.selected||camp.id===this.gesture?.source;
      const owner=camp.owner?factionOf(b,camp.owner):undefined,reduced=!!s.profile?.settings.reducedMotion;
      const badge=badges.get(camp.id)!;
      const {pulse}=badge;
      if(pulse&&pulse.kind!=='grain')drawCityAbilityPulse(this.ctx,p,pulse.kind,b.gameMs-pulse.at,reduced||crowded,fxScale);
      if(upgrade?.camp===camp){
        const c=this.ctx;
        c.save();c.globalAlpha*=reduced?.85:.75+.25*Math.sin(b.gameMs/240);
        c.beginPath();c.ellipse(p.x,p.y+6,33*fxScale,17*fxScale,0,0,Math.PI*2);
        c.strokeStyle='#F5A6234D';c.lineWidth=6;c.stroke();
        c.strokeStyle='#FFE07A';c.lineWidth=2.5;c.stroke();
        c.restore();
      }
      drawCityPlaque(this.ctx,badge,camp,campCapacity(camp,owner,b),b.gameMs,reduced,active,!!badge.arrow);
      const mark=TROOP_MARK[CAMP_CONFIG[camp.type].troop];
      const unit=unitBadges[index]!;
      this.box(unit.x,unit.y,unit.w,unit.h,'#180F09F5',4,campRim(camp.owner));
      this.text(mark,unit.x+unit.w/2,badge.y+.5,unit.w-5,'#FFF0CA',750,'center');
      if(camp.id===GATE_ID)this.fieldText('虎牢关',p.x-42,p.y+13,12,'#FFE9AA');
      if(badge.arrow)drawUpgradeArrow(this.ctx,badge.arrow,b.gameMs,reduced,false);
      if(camp.owner==='P'&&camp.id===alert.campId){
        const threat=b.armies.some(a=>a.targetId===camp.id&&a.faction!==camp.owner);
        if(threat)this.fieldText(owned===1?'末城受袭':'大军压境',p.x,p.y-40,11,'#FF9473');
      }
    }

    this.drawEffects(bounds,[...obstacles,...moving.map(({point:p})=>({x:p.x-10,y:p.y-22,w:20,h:32}))],accents);
    if(!interactive){
      if(b.result){
        drawFieldOrderRack(this.ctx,w,fy,h);
        this.text(b.result.independentWinner==='P'?'战斗胜利':'战斗失败',w/2,fy+footer/2,18,'#FFE09A',650,'center');
      }
      this.nightPanel=nightPanel;return;
    }
    if(!this.card&&!g?.drag)for(const camp of b.camps){if(!camp.ability)continue;
      const badge=badges.get(camp.id)!,visual=this.campVisual(camp),scale=visual.scale*visual.fit;
      const prop=CITY_FITTINGS[camp.tier][camp.ability],side=22*badge.scale;
      // Target the left section of the fence, keeping the gate and upgrade action clear.
      const cx=this.point(camp).x+(prop.x-(camp.ability==='wood'?prop.size*.2:0))*scale;
      const cy=visual.feet+(prop.y-22)*scale;
      const x=Math.max(0,Math.min(w-side,cx-side/2)),y=Math.min(cy-side/2,badge.y-16-side);
      this.regions.push({id:`ability-${camp.id}`,label:`查看${this.campName(camp)}，${depotName(camp)||CITY_ABILITIES[camp.ability].name}${camp.feintUntil>b.gameMs?'压制中':''}`,x,y,w:side,h:side,run:()=>this.showCityHint(camp.id)});
    }
    if(g?.relayCandidate&&!g.relayVia){
      const camp=b.camps.find(c=>c.id===g.relayCandidate)!;const p=this.point(camp),c=this.ctx;
      const progress=Math.min(1,Math.max(0,(this.now-(g.relaySince??this.now))/RELAY_DWELL_MS));
      c.save();c.strokeStyle='#30281DCC';c.lineWidth=5;c.beginPath();c.arc(p.x,p.y,31,0,Math.PI*2);c.stroke();
      c.strokeStyle='#F1D49A';c.lineWidth=3;c.beginPath();c.arc(p.x,p.y,31,-Math.PI/2,-Math.PI/2+Math.PI*2*progress);c.stroke();c.restore();
    }
    for(const camp of b.camps.filter(c=>c.owner==='P'&&b.armies.some(a=>a.faction==='P'&&a.targetId===c.id&&a.relayTargetId))){
      const {x,y}=this.relayMarker(camp);
      if(preview)continue;
      this.box(x,y,54,20,'#30271FEF',9,'#B99A60');this.text('续派 ×',x+27,y+10,11,'#EED7A5',550,'center');
      if(interactive&&!this.card&&!g?.drag)this.regions.push({id:`relay-mark-${camp.id}`,label:'取消续派',x,y:y-2,w:54,h:24,run:()=>void s.action({kind:'cancel-relay',targetId:camp.id})});
    }
    const feedback=Date.now()<this.toastUntil?this.toastText:'';
    if(footer>32)drawFieldOrderRack(this.ctx,w,fy-lift,h);
    if(preview){
      this.battleCards(fy,false,comboHints.cards);
      // The attack estimate shares the existing header. A relay only guarantees its first leg.
      const destination=preview.valid?previewTarget:null;
      const override=b.armies.some(a=>a.relayTargetId&&(a.sourceId===source!.id||a.targetId===source!.id));
      const march=this.card==='march',seconds=(ms:number)=>(ms/1000).toFixed(march?2:1);
      const through=preview.stops.length>2;
      const kind=destination&&!through?roadKind(b.topology,source!.id,destination.id):'plain';
      const danger=preview.towerIds.length?weaponOf(b,b.camps.find(c=>c.id===preview.towerIds[0])!):null;
      const risk=preview.ambushed?'伏兵减速':danger?'当心'+CITY_ABILITIES[danger].name:
        destination&&incomingSummary(b,destination)?.reinforcement?'援军在途':
        kind!=='plain'?({post:'驿道',ford:'浅滩',mountain:'山道'}[kind]+' '+ROAD_SPEED[kind]+'%'):'';
      const command=!preview.valid?preview.reason:relayBusy?'中转城已有续派，请先取消':
        via?relayValid?'中转已选 · 松手续派':target===via?'中转已选 · 继续划向邻城':'移到中转邻城 · 松手取消':
        override?'出兵将取消原续派':g?.relayCandidate?'稍停可续派':
        march&&destination?.owner&&destination.owner!=='P'&&destination.feintUntil>b.gameMs+preview.travelMs?'可连携烈焰奇袭':risk;
      const amount=(march?CARDS.march.name+' · ':'')+(extras.length?`${extras.length+1} 城合出 ${sent}`:`出 ${sent}  留 ${preview.retained}`);
      const eta=destination?(via?'首程 ':through?'全程 ':'')+(march&&!via?seconds(preview.normalMs)+' → ':'')+seconds(preview.travelMs)+' 秒':'';
      const c=this.ctx,cy=top+55;
      c.save();c.font='700 14px sans-serif';c.textAlign='center';c.textBaseline='middle';
      const parts=[amount,eta,command].filter(Boolean);
      if(c.measureText(parts.join('   ·   ')).width>w-40&&eta&&command)parts[1]=seconds(preview.travelMs)+' 秒';
      const label=parts.join('   ·   '),hit=estimate?.hit;
      const odds=hit?`预计${estimate!.waves>1?'末波':''}伤害 ${hit.damage}  ·  守军 ${hit.defenders}  ·  ${estimate!.result}`:
        estimate?'预计'+estimate.result:'';
      const width=Math.min(w-14,Math.max(c.measureText(label).width,c.measureText(odds).width)+34);
      rounded(c,(w-width)/2,cy-(odds?19:16),width,odds?38:32,odds?10:16);c.fillStyle='#140E0AF7';c.fill();
      c.strokeStyle=routeColor;c.lineWidth=1.7;c.stroke();
      c.fillStyle='#FFF6DB';c.fillText(label,w/2,cy-(odds?8:0),width-18);
      if(odds){c.font='700 12px sans-serif';c.fillStyle=routeColor;c.fillText(odds,w/2,cy+9,width-18);}
      c.restore();
    }else if(this.card){
      const hintY=this.cardHintY;
      const target=g&&(!g.region||g.drag)?this.campAt(g.point.x,g.point.y):null;
      this.box(8,hintY,w-16,44,hintY<top+82?'#211D18':'#211D18E6',3,'#B99A60');
      if(g?.drag&&g.region?.id===`card-${this.card}`)drawStrategyIllustration(this.ctx,g.point.x-18,g.point.y-44,36,32,this.card);
      const preview=maneuver?(this.card==='recall'?recallHint(b,maneuver):this.card==='defection'?defectionHint(b,maneuver):ambushHint(b,maneuver)):undefined;
      const hint=preview??(this.card==='recall'?'点行军部队召回'
        :this.card==='defection'?`点行军敌军策反 · ${DEFECTION.percent}%返攻`
        :this.card==='ambush'?`点道路设伏 · 首队-${AMBUSH.burstPercent}%`
        :this.card==='march'?`从己城拖兵 · ${MARCH.multiplier}倍速`
        :target?cardTargetPreview(b,this.card,target).message
        :this.card==='surrender'?`点敌城挂招降 · ${SURRENDER.durationMs/1000}秒内破城收编`
        :this.card==='breach'?'点2或3级敌城降1级拆城'
        :this.card==='feint'&&b.mapId==='A05'?`点敌城放火 · 停产${FEINT.durationMs/1000}秒并传火`
        :this.card==='feint'?`点敌城放火 · 停产${FEINT.durationMs/1000}秒`
        :this.card==='mobilize'?`点己城征兵 · ${MOBILIZE.durationMs/1000}秒`
        :this.card==='barrage'?'点敌城放箭 · 需邻城'
        :this.card==='rampart'?`点己城固守 · ${RAMPART.durationMs/1000}秒`
        :`点己城增援 · 最多+${SUPPLY_CAP}`);
      const name=CARDS[this.card].name;
      this.regions.push({id:'card-hint',label:name+'，'+hint,x:8,y:hintY,w:w-64,h:44,run:()=>{}});
      // Target previews may need both lines for the projected effect.
      const showName=!target&&!preview;
      if(showName)this.text(name,18,hintY+22,13,'#FFDB91',700,'left',true);
      const hintX=showName?80:18;
      const hintLines=this.lines(hint,w-hintX-62,12).slice(0,2);
      hintLines.forEach((line,i)=>this.text(line,hintX,hintY+(hintLines.length===1?22:14+i*16),12,'#E4D6B9',550));
      const cancelPressed=this.gesture?.region?.id==='cancel-card'&&!this.gesture.drag;
      drawGameControl(this.ctx,w-48,hintY+8,28,'close',cancelPressed);
      this.regions.push({id:'cancel-card',label:'取消',x:w-56,y:hintY,w:44,h:44,run:()=>this.cancel()});
      this.battleCards(fy,true,comboHints.cards);
    }else{
      this.battleCards(fy,true,comboHints.cards);
      // A short opening or upgrade cue uses the spare strip above the orders, never a persistent panel.
      const stripCue=opening??upgrade;
      if(!comboSlots&&!this.comboCinematic.castSlots(b.gameMs)&&stripCue&&!alert.campId&&!comboHints.cards.size&&!g?.inspect&&!selected&&!feedback&&(!spaced||badgeBottom+2<=cueTop)){
        const cueHeight=Math.max(20,Math.min(23,fy-lift-cueTop-2));
        const cueY=Math.min(cueTop,fy-lift-cueHeight-2);
        this.ctx.font='500 11px sans-serif';
        const pillW=Math.min(w-48,Math.ceil(this.ctx.measureText(stripCue.message).width)+36);
        this.box((w-pillW)/2,cueY,pillW,cueHeight,'#211D18DB',10,'#B99A6080');
        this.text(stripCue.message,w/2,cueY+cueHeight/2,11,'#FFF1D4',500,'center');
      }
    }
      if(selected&&!this.card&&!g?.drag)this.campSummary(selected,fy);
    this.decisiveAtmosphere.draw(this.ctx,b,w,h,top,quiet,!!preview||!!this.card||!!b.result);
    this.crossScreen.drawEdges(this.ctx,b,w,h,quiet);

    if(feedback&&!(comboSlots&&comboHints.cards.size)&&!this.modal&&!g?.drag&&(!selected||this.point(selected).y>Math.min(...b.camps.map(c=>this.point(c).y))+46)){
      const lines=feedback.split('\n');
      if(lines.length===1){
        const line=this.lines(feedback,w-40,12)[0]??'';
        if(line.length<feedback.length)lines[0]=line+'…';
      }
      const extra=16*(lines.length-1);
      const y=comboHints.cards.size?top+68:Math.min(cueTop,fy-lift-(this.card?26:18))-extra;
      const height=Math.min(24+extra,fy-lift-y-(this.card?8:0)-1);
      this.box(12,y,w-24,height,'#211D18',3,'#B99A60');
      lines.forEach((line,i)=>this.text(line,w/2,y+(height-extra)/2+16*i,12,'#FFF1D4',550,'center'));
      const hitH=Math.max(44,height);
      this.regions.push({id:'battle-notice',label:'收起提示',x:12,y:y+(height-hitH)/2,w:w-24,h:hitH,run:()=>{this.toastUntil=0;}});
    }
    if(g?.inspect){
      const id=g.inspect,d=CARDS[id],left=cooldownLeft(b,factionOf(b,'P')!,id);
      const title=CARDS[id].name+' · 冷却 '+tacticCooldown(b,id,'P')/1000+' 秒 · '+(left?'剩余 '+Math.ceil(left/1000)+' 秒':'可使用');
      const size=w<320?12:13;
      const lines=this.lines(d.description,w-44,size);
      const height=42+lines.length*19,y=fy-lift-height-22;
      this.box(12,y,w-24,height,'#211A14FA',5,'#BE995B');
      this.text(title,w/2,y+18,13,'#FFDB91',700,'center');
      lines.forEach((line,i)=>this.text(line,w/2,y+41+i*19,size,'#FFF1D4',500,'center'));
    }
    if(!preview&&!this.card&&!comboSlots&&this.decisiveAtmosphere.bannerAge(b.gameMs)===null&&this.streakBanner&&b.gameMs-this.streakBanner.at<1800){
      const age=b.gameMs-this.streakBanner.at,reducedFx=!!s.profile?.settings.reducedMotion;
      const alpha=reducedFx?1:age<180?age/180:age>1400?(1800-age)/400:1;
      const by=top+68,bw=Math.min(220,w-88),bx=(w-bw)/2;
      this.ctx.save();this.ctx.globalAlpha*=Math.max(0,Math.min(1,alpha));
      const sc=this.popScale(age,reducedFx);
      this.ctx.translate(w/2,by+14);this.ctx.scale(sc,sc);this.ctx.translate(-w/2,-(by+14));
      this.box(bx,by,bw,28,'#6F1E10F2',14,'#FFE17D');
      this.text(this.streakBanner.text,w/2,by+14,13,'#FFF3BD',700,'center',true);
      this.ctx.restore();
    }
    if(!preview&&!this.card&&!comboSlots&&!selected&&!feedback&&!this.dailyBuffIntroDismissed&&!b.result&&b.gameMs<2600&&!this.streakBanner){
      const buffLabel=this.dailyBuffLine('今日日卡：',w-44,11);
      if(buffLabel){
        const alpha=reducedFx?1:b.gameMs<180?.25+.75*(b.gameMs/180):b.gameMs>2100?(2600-b.gameMs)/500:1;
        const c=this.ctx,by=top+64,bh=24;
        c.save();c.globalAlpha*=Math.max(0,Math.min(1,alpha));
        c.font='600 11px -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif';
        const bw=Math.min(w-24,Math.ceil(c.measureText(buffLabel).width)+24),bx=(w-bw)/2;
        this.box(bx,by,bw,bh,'#21160DE6',12,'#C89D58CC');
        this.text(buffLabel,w/2,by+12,11,'#FFE7A8',600,'center');
        c.restore();
      }
    }
    this.nightPanel=nightPanel;
  }
  private readonly launches=new Map<string,number>();
  private comboLifts=new Map<ActiveCardId,{at:number;from:number;to:number}>();
  private comboLift(id:ActiveCardId,active:boolean,now:number,reduced:boolean):number{
    const last=this.comboLifts.get(id),to=active?8:0;
    const value=last?last.from+(last.to-last.from)*Math.max(0,Math.min(1,(now-last.at)/150)):0;
    if((last?.to??0)!==to)this.comboLifts.set(id,{from:value,to,at:now});
    return reduced?to:value;
  }
  private battleCards(fy:number,interactive=true,comboReady?:ReturnType<typeof activeComboHints>['cards']):void{
    const s=this.session,b=s.match!.battle,w=this.viewport.width,lift=fieldOrderLift(this.viewport.height,this.viewport.top,this.viewport.bottom);
    const actor=factionOf(b,'P')!,ids=equippedOrders(b,actor);
    if(!ids.length){this.resetOrderRack();return;}
    const rackW=Math.min(w,480),rackLeft=(w-rackW)/2;
    const c=this.ctx,m=orderTrackMetrics(rackW,ids.length),cw=m.cardWidth;
    const reduced=!!s.profile?.settings.reducedMotion;
    this.maxOrderScrollX=m.maxScroll;
    this.orderScrollX=Math.min(m.maxScroll,this.orderScrollX);
    this.orderScrollTarget=Math.max(0,Math.min(m.maxScroll,this.orderScrollTarget));
    if(reduced||this.gesture?.axis==='horizontal'||Math.abs(this.orderScrollTarget-this.orderScrollX)<.5){
      this.orderScrollX=Math.max(0,Math.min(m.maxScroll,this.gesture?.axis==='horizontal'?this.orderScrollX:this.orderScrollTarget));
    }else{
      this.orderScrollX+=(this.orderScrollTarget-this.orderScrollX)*.28;
    }
    const rackHeight=orderCardHeight(w,this.viewport.height-this.viewport.top-this.viewport.bottom);
    const base=fy+1-lift;
    // Remember even off-screen cards when a spent order changes the scroll limit.
    const firstX=rackLeft+m.startX-this.orderScrollX;
    if(this.orderPositions.size!==ids.length){
      this.orderOffsets.clear();
      if(this.orderPositions.size>ids.length){
        this.orderShiftAt=b.gameMs;
        ids.forEach((id,i)=>{
          const from=this.orderPositions.get(id);
          if(from!==undefined)this.orderOffsets.set(id,from-(firstX+i*m.step));
        });
      }
      this.orderPositions.clear();
    }
    const elapsed=b.gameMs-this.orderShiftAt;
    if(reduced||elapsed>=160||this.gesture?.axis==='horizontal')this.orderOffsets.clear();
    const shift=this.orderOffsets.size?(1-elapsed/160)**3:0;
    let offLeft:{id:ActiveCardId;idx:number}|null=null;
    let offRight:{id:ActiveCardId;idx:number}|null=null;
    c.save();
    c.beginPath();c.rect(rackLeft,fy-lift-36,rackW,this.footerHeight+lift+36);c.clip();
    for(const [i,id]of ids.entries()){
      const x=firstX+i*m.step+(this.orderOffsets.get(id)??0)*shift;
      this.orderPositions.set(id,x);
      const left=cooldownLeft(b,actor,id),ready=orderReady(b,actor,id),seconds=Math.ceil(left/1000);
      if(left>0)this.cardWasCooling.add(id);
      else if(ready&&this.cardWasCooling.has(id)){this.cardWasCooling.delete(id);this.cardReadyFlash.set(id,b.gameMs);}
      const combo=ready?comboReady?.get(id):undefined;
      const centerX=x+cw/2;
      const rx=Math.max(rackLeft,x),rw=Math.min(rackLeft+rackW,x+cw)-rx;
      if(combo&&m.scrollable&&rw<44){
        if(centerX<w/2&&!offLeft)offLeft={id,idx:i};
        else if(centerX>=w/2&&!offRight)offRight={id,idx:i};
      }
      if(x+cw<=rackLeft||x>=rackLeft+rackW)continue;
      const flashAt=this.cardReadyFlash.get(id),flashAge=flashAt!==undefined?b.gameMs-flashAt:-1;
      const fresh=ready&&flashAge>=0&&flashAge<500;
      const raised=Math.min(this.orderY(id,base),base-this.comboLift(id,!!combo,b.gameMs,reduced));
      // Keep combo tabs inside the rack on short screens, clear of the lowest garrison.
      const compactTab=this.viewport.height-this.viewport.top-this.viewport.bottom<630;
      const tab=combo?(compactTab?COMPACT_COMBO_TAB_HEIGHT:COMBO_TAB_HEIGHT):0;
      const y=compactTab&&combo?base:raised,height=rackHeight;
      const pressed=this.gesture?.region?.id===`card-${id}`&&!this.gesture.drag,top=y;
      const layout='compact';
      const held=this.gesture;
      // Latch only a stationary hold. After inspection even a release over a target is read-only.
      if(interactive&&held&&pressed&&this.now-held.started>=500)held.inspect=id;
      const temporary=s.match!.temporaryCard===id;
      const kind=this.orderKind(id);
      const badge=temporary?TEMPORARY_BADGE:GRADES[kind];
      drawOrderCard(c,x,pressed&&!reduced?y-2:y,cw,height,id,this.card===id,pressed,ready,reduced,layout,kind,b.gameMs);
      if(fresh){
        c.save();c.strokeStyle='#ECC688';c.lineWidth=1.5;
        c.globalAlpha*=reduced?1:1-flashAge/500;c.strokeRect(x+2,top+1,cw-4,height-2);
        c.restore();
      }
      this.dimOtherOrder(id,x,top,cw,height);
      const total=tacticCooldown(b,id,'P');
      drawOrderCooldown(c,x,top,cw,height,left,total,actor.orders?.readyAt[id]??0,b.gameMs,reduced,layout,this.strategyFeedback.digitScale(id,b.gameMs,reduced));
      this.strategyFeedback.drawSlot(c,id,b.gameMs,x,top,cw,height,reduced,left,total);
      const charges=s.profile!.strategies[id].charges;
      const stock=temporary?'本局':kind!=='charges'?'∞':String(charges);
      const compact=cw<54||height<64,sealH=compact?14:16;
      const size=sealH-(temporary?4:3);
      c.save();c.font='700 '+size+'px sans-serif';
      const sealW=Math.min(cw-8,Math.max(sealH+2,Math.ceil(c.measureText(stock).width)+7));
      const sealX=x+cw-4-sealW,sealY=top+2;
      this.box(sealX,sealY,sealW,sealH,temporary?badge.base:'#211509F2',3,temporary?badge.edge:'#D9AE6A');
      c.textAlign='center';c.textBaseline='middle';c.fillStyle=temporary?badge.light:'#FFE6AD';
      c.fillText(stock,sealX+sealW/2,sealY+sealH/2+.5,sealW-4);c.restore();
      if(combo)drawComboTab(c,x,y,cw,height,COMBOS[combo.combo][0],(combo.untilMs-b.gameMs)/COMBO_WINDOW_MS,b.gameMs,reduced,tab);
      if(this.card===id&&s.slowing){
        c.fillStyle='#1C120BD8';c.fillRect(x+2,top-tab-4,cw-4,3);
        c.fillStyle='#F5CA6A';c.fillRect(x+2,top-tab-4,(cw-4)*s.aimFraction,3);
      }
      const access=this.accessLabel(id);
      if(interactive&&rw>=44)this.regions.push({id:`card-${id}`,pressed:this.card===id,label:`${CARDS[id].name}，${access}，${ready?this.card===id?'已选中':'可使用':`冷却 ${seconds} 秒`}${combo?`，可连携·${COMBOS[combo.combo][0]}`:''}`,x:rx,y:y-tab,w:rw,h:height+tab,run:()=>{
        const live=s.match!.battle;
        if(!orderReady(live,factionOf(live,'P')!,id)){this.card=null;this.notify('策略正在冷却');return;}
        this.selected=null;this.inputVersion++;this.card=this.card===id?null:id;
      }});
    }
    c.restore();
    if(m.scrollable){
      if(!this.rackFadeGrads){
        const leftG=c.createLinearGradient(0,0,1,0);
        leftG.addColorStop(0,'#180E08B8');leftG.addColorStop(1,'#180E0800');
        const rightG=c.createLinearGradient(0,0,1,0);
        rightG.addColorStop(0,'#180E0800');rightG.addColorStop(1,'#180E08B8');
        this.rackFadeGrads={left:leftG,right:rightG};
      }
      const maskY=base-2,maskH=rackHeight+4,fadeW=14;
      if(this.orderScrollX>2){
        c.save();c.translate(rackLeft,maskY);c.scale(fadeW,maskH);c.fillStyle=this.rackFadeGrads.left;c.fillRect(0,0,1,1);c.restore();
        this.text('‹',rackLeft+7,base+rackHeight/2,16,'#FFE098D0',700,'center',true);
      }
      if(this.orderScrollX<m.maxScroll-2){
        c.save();c.translate(rackLeft+rackW-fadeW,maskY);c.scale(fadeW,maskH);c.fillStyle=this.rackFadeGrads.right;c.fillRect(0,0,1,1);c.restore();
        this.text('›',rackLeft+rackW-7,base+rackHeight/2,16,'#FFE098D0',700,'center',true);
      }
      const trackW=64,trackH=4,trackX=(w-trackW)/2,trackY=base+rackHeight+2;
      const thumbW=Math.max(16,trackW*(rackW/m.totalWidth));
      const ratio=m.maxScroll>0?this.orderScrollX/m.maxScroll:0;
      const thumbX=trackX+(trackW-thumbW)*ratio;
      c.save();
      rounded(c,trackX,trackY,trackW,trackH,2);c.fillStyle='#FFFFFF34';c.fill();
      rounded(c,thumbX,trackY,thumbW,trackH,2);c.fillStyle='#FFE098E0';c.fill();
      c.restore();
      const drawJump=(entry:{id:ActiveCardId;idx:number},side:'left'|'right')=>{
        const label=side==='left'?`◀ 可连携·${CARDS[entry.id].name}`:`可连携·${CARDS[entry.id].name} ▶`;
        c.save();c.font='700 11px sans-serif';
        const pw=Math.min(136,Math.ceil(c.measureText(label).width)+18),ph=22;
        const px=side==='left'?rackLeft+8:rackLeft+rackW-pw-8,py=base-46;
        const pressed=this.gesture?.region?.id===`combo-jump-${entry.id}`&&!this.gesture.drag;
        this.box(px,py,pw,ph,pressed?'#5A280FF2':'#3B1A0AE8',11,'#FFE29A');
        c.textAlign='center';c.textBaseline='middle';c.fillStyle='#FFF0C2';
        c.fillText(label,px+pw/2,py+ph/2+.5,pw-10);c.restore();
        if(interactive)this.regions.push({id:`combo-jump-${entry.id}`,label:`定位并选中${label}`,x:px,y:py+ph/2-22,w:Math.max(44,pw),h:44,run:()=>{
          const target=m.startX+entry.idx*m.step+cw/2-rackW/2;
          this.orderScrollTarget=Math.max(0,Math.min(m.maxScroll,target));
          if(reduced)this.orderScrollX=this.orderScrollTarget;
          this.selected=null;this.inputVersion++;this.card=entry.id;
        }});
      };
      if(offLeft)drawJump(offLeft,'left');
      if(offRight)drawJump(offRight,'right');
    }
  }
  private targetHalo(p:Point,color:string,active:boolean):void{
    const c=this.ctx;c.save();c.strokeStyle=color;c.fillStyle=color+(active?'18':'0D');c.lineWidth=active?2.5:1.5;
    c.beginPath();c.ellipse(p.x,p.y+9,32,18,0,0,Math.PI*2);c.fill();c.stroke();
    for(const side of [-1,1]){c.beginPath();c.moveTo(p.x+side*38,p.y+9);c.lineTo(p.x+side*33,p.y+9);c.stroke();}c.restore();
  }
  private showCityHint(campId:string):void{
    if(!this.session.match?.battle.camps.some(c=>c.id===campId))return;
    this.selected=campId;this.cityHintUntil=this.now+CITY_HINT_MS;
  }
  private tapCity(camp:Camp,g:Gesture):void{
    this.selected=null;
    if(g.upgradeTier!==undefined)this.commitUpgrade(camp.id,g.upgradeTier,this.session.match!.battle.id);
  }
  private campName(camp:Camp):string{
    if(camp.id===GATE_ID)return '虎牢关';
    if(linkedShips(camp.id).length)return (['北首船','北中船','南中船','南首船'][Number(camp.id.slice(-1))-5])+' · '+CAMP_CONFIG[camp.type].name;
    return camp.type==='fort'?'铁卫营':CAMP_CONFIG[camp.type].name;
  }
  private drawNeutralSentry(x:number,feet:number,scale:number,type:Camp['type'],ability:Camp['ability']):void{
    const c=this.ctx,mounted=type==='relay';
    const w=mounted?25:type==='barracks'?16:19,h=mounted?25:type==='barracks'?24:23;
    const sprite=`unit-${CAMP_CONFIG[type].troop}` as const;
    c.save();c.translate(x+(ability==='stone'?-18:ability==='fire'?0:18)*scale,feet-scale);c.scale(-scale,scale);c.globalAlpha*=.92;
    drawArt(c,sprite,-w/2,-h,w,h,'bottom');
    c.restore();
  }
  private campRate(camp:Camp,capacity:number):number{
    const b=this.session.match!.battle,rate=asNumber(productionRate(b,camp,factionOf(b,camp.owner),b.gameMs));
    if(!rate)return 0;
    const recruiting=camp.mobilizeUntil>b.gameMs&&asNumber(camp.bonusBudget)>0;
    const bonus=recruiting&&camp.garrison<mobilizeCapacity(capacity)?MOBILIZE.perSecond!:0;
    return (camp.garrison<capacity?rate:0)+bonus;
  }
  private campSummary(camp:Camp,fy:number):void{
    const s=this.session,b=s.match!.battle,ready=this.campUpgradeReady(camp),p=this.point(camp);
    const {width:w,height,top,bottom}=this.viewport,c=this.ctx,tier=camp.tier;
    const owner=factionOf(b,camp.owner),capacity=campCapacity(camp,owner,b);
    const north=p.y<=Math.min(...b.camps.map(site=>this.point(site).y))+46;
    const trait=camp.type==='archery'?`弓兵 · 齐射 ${VOLLEY_PERCENT}% · 怕骑兵`:camp.type==='relay'?'骑兵 · 移速快 · 克弓兵':
      camp.type==='fort'?`铁卫 · 守城减伤 ${ENGAGEMENT_V1.guardReductionPercent}% · 克骑兵`:'步兵 · 产兵快 · 持续增援';
    const first=Math.min(...b.camps.map(site=>this.campVisual(site).roof));
    const last=Math.max(...b.camps.map(site=>{const badge=this.campBadge(site);return badge.y+badgeRadius(site.tier)*badge.scale;}));
    const vis=this.campVisual(camp),badge=this.campBadge(camp),foot=badge.y+badgeRadius(camp.tier)*badge.scale;
    const minY=top+68,maxY=fy-fieldOrderLift(height,top,bottom)-74;
    const placeAbove=vis.roof-76>=minY;
    const nearY=placeAbove?vis.roof-76:Math.min(maxY,foot+10);
    // On short screens borrow the standings row or the upper card artwork, keeping cities visible.
    const tall=height-top-bottom>=600;
    let y=tall?Math.max(minY,Math.min(maxY,nearY)):
      (north?Math.max(fy-fieldOrderLift(height,top,bottom)-76,Math.min(last+3,fy-33)):Math.max(top+34,Math.min(top+70,first-70)));
    if(tall){
      const cands=[nearY,placeAbove?foot+10:vis.roof-76,minY,maxY].map(cy=>Math.max(minY,Math.min(maxY,cy)));
      let best=y,bestScore=Infinity;
      for(const [idx,cy] of cands.entries()){
        let score=idx*.15;
        for(const site of b.camps){
          const sv=this.campVisual(site),sb=this.campBadge(site),sf=sb.y+badgeRadius(site.tier)*sb.scale;
          if(cy<sf&&cy+68>sv.roof)score+=site.id===camp.id?5:1;
        }
        if(score<bestScore){bestScore=score;best=cy;}
      }
      y=best;
    }
    const action=ready?82:0,space=w-55-action;
    const weapon=weaponOf(b,camp),kind=camp.ability;
    const suppressed=camp.feintUntil>b.gameMs,suppressSec=suppressed?Math.max(1,Math.ceil((camp.feintUntil-b.gameMs)/1000)):0;
    const bonus=b.topology?.version===12&&isStrategicCity(b,camp);
    const detail=bonus&&!suppressed?`中线产兵 ×${CENTER_PRODUCTION} · ${CITY_ABILITIES[kind!].name}`:kind?(depotName(camp)||CITY_ABILITIES[kind].name)+' · '+(weapon==='tower'&&camp.owner&&camp.garrison&&!suppressed?
      `射程内每 ${weaponInterval(weapon,tier,b,camp.owner)/1000} 秒削敌 ${weaponDamage(weapon,tier)} 兵`:cityEffect(b,camp))+(suppressed?`（余 ${suppressSec} 秒）`:''):
      suppressed?`火攻压制中（余 ${suppressSec} 秒）· 停产 · ${trait}`:'兵种特性 · '+trait;
    c.save();
    if(!s.profile?.settings.reducedMotion&&this.cityHintUntil)c.globalAlpha*=Math.max(0,Math.min(1,(this.cityHintUntil-this.now)/300));
    this.box(12,y,w-24,68,'#1E1914F2',5,suppressed?'#CD7453':'#BE9E67');
    if(tall&&(y>p.y?y-foot:vis.roof-(y+68))<=24){
      const ax=Math.max(28,Math.min(w-28,p.x)),belowCity=y>p.y;
      c.beginPath();
      if(belowCity){c.moveTo(ax-6,y);c.lineTo(ax,y-6);c.lineTo(ax+6,y);}
      else{c.moveTo(ax-6,y+68);c.lineTo(ax,y+74);c.lineTo(ax+6,y+68);}
      c.closePath();c.fillStyle='#24190FEC';c.fill();c.strokeStyle=suppressed?'#E26A45':'#C39D5F';c.lineWidth=1;c.stroke();
    }
    drawArt(c,`unit-${CAMP_CONFIG[camp.type].troop}`,15,y+3,30,30,'contain');
    c.fillStyle=campRim(camp.owner);c.fillRect(15,y+6,2,22);
    c.textAlign='left';c.textBaseline='middle';c.fillStyle='#FFEBC0';c.font='600 13px sans-serif';
    const name=`${this.campName(camp)} · ${tier}级`;
    c.fillText(name,47,y+21,space*.35-17);
    const neutral=!camp.owner;
    const rate=neutral?asNumber(productionRate(b,{...camp,owner:'P'},factionOf(b,'P'),b.gameMs)):this.campRate(camp,capacity);
    c.fillText('驻军',32+space*.35,y+21,space*.1);
    c.fillText(`${camp.garrison} / ${capacity}`,32+space*.46,y+21,space*.18);
    c.fillText(neutral?'占后产速':'产速',32+space*(neutral?.62:.66),y+21,space*(neutral?.15:.1));
    c.fillText(`${rate.toFixed(2)} 兵/秒`,32+space*(neutral?.78:.77),y+21,space*(neutral?.22:.23));
    c.fillStyle=suppressed?'#FF9B73':'#EFDBB5';c.font='500 12px sans-serif';
    if(kind)drawArt(c,`badge-${kind}`,20,y+37,20,20);
    const extra=!!kind;
    const upgradeHint=!ready&&camp.owner==='P'&&tier<3?`满 ${upgradeRule(b,camp,owner).threshold} 兵可升 ${tier+1} 级`:'';
    const hintW=upgradeHint?112:0;
    c.fillText(detail,kind?43:22,y+(extra?39:47),space+(kind?-11:10)-hintW);
    if(upgradeHint){c.textAlign='right';c.fillStyle='#FFD892';c.fillText(upgradeHint,w-20,y+(extra?39:47),hintW-4);c.textAlign='left';}
    if(extra){c.fillStyle='#FFD892';c.fillText(trait,43,y+55,space-11);}
    if(ready)this.upgradeButton(camp,w-98,y+12,78,44);
    c.restore();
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
    const label=this.upgradePending?'升级中…':!ready?`还差 ${u.threshold-camp.garrison} 兵 · 升级消耗 ${u.cost} 兵`:`升级 -${u.cost} 兵`;
    const enabled=ready&&!this.upgradePending&&!this.session.busy&&b.status==='running';
    const pressed=this.gesture?.region?.id==='upgrade'&&!this.gesture.drag;
    this.upgradeFace({x,y,w,h},label,enabled,pressed);
    this.regions.push({id:'upgrade',label,x,y,w,h,run:()=>{if(enabled)this.commitUpgrade(camp.id,tier,matchId);}});
  }
  private commitUpgrade(campId:string,tier:number,expectedMatchId:string):void{
      if(tier!==1&&tier!==2)return;
      const s=this.session,current=s.match?.battle.camps.find(c=>c.id===campId);
      if(s.match?.battle.id!==expectedMatchId||this.card)return;
      if(this.upgradePending||s.busy||s.page!=='battle'||!current||current.owner!=='P'||current.tier!==tier||s.match?.battle.status!=='running')return;
      const u=upgradeRule(s.match.battle,current,factionOf(s.match.battle,current.owner));
      if(current.garrison<u.threshold){this.notify(`差 ${u.threshold-current.garrison} 兵升级`);return;}
      const matchId=s.match.battle.id,version=this.inputVersion;this.upgradePending=true;
      void s.action({kind:'upgrade',targetId:campId}).then(ok=>{
        if(ok&&s.page==='battle'&&s.match?.battle.id===matchId){
          if(version===this.inputVersion&&this.selected===campId){this.selected=null;}
        }
      }).finally(()=>{this.upgradePending=false;});
  }
  private effectDuration(e:BattleEvent):number{
    if(e.type==='army-loss'&&e.reason==='ambush')return 700;
    if(e.type==='arrival'||e.type==='capture')return e.type==='capture'?1100:900;
    if(e.type==='tower-shot'&&(e.ability==='tower'||e.ability==='stone'||e.ability==='fire'))return CITY_HIT_MS[e.ability];
    if(['capture','dispatch','arrival','tower-shot','volley'].includes(e.type))return tacticalDuration(e.type);
    if(e.type==='card')return tacticImpactDuration(e.reason);
    return e.type==='upgrade'?450:160;
  }
  private fieldText(value:string,x:number,y:number,size:number,color:string):void{
    const c=this.ctx;c.save();c.font=`${size===11?600:700} ${size}px sans-serif`;c.textAlign='center';c.textBaseline='middle';
    c.lineJoin='round';c.strokeStyle='#26180F';c.lineWidth=1.5;c.strokeText(value,x,y);c.fillStyle=color;c.fillText(value,x,y);c.restore();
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
      }else if(target&&e.type==='card'){drawTacticImpact(this.ctx,this.point(target),target,e,age,reduced||crowded,Math.max(.75,Math.min(1.12,this.board.k)));
      }else if(e.type==='tower-shot'||e.type==='volley'){
        const outgoing=e.type==='volley'&&e.reason!=='intercept',from=outgoing?e.position:source,to=outgoing?target:e.position;
        if(from&&to)shotAccent(this.ctx,this.point(from),this.point(to),e.faction??null,age,e.type==='volley',reduced,crowded);
      }else if(target&&source&&e.type==='arrival'&&e.reason==='friendly'&&e.faction===target.owner&&!reduced&&!crowded&&this.effects.some(({event:a})=>a.type==='garrison-change'&&a.targetId===e.targetId&&a.atMs===e.atMs&&(a.amount??0)>0)){
        const p=this.point(target);arrivalAccent(this.ctx,p.x,p.y,CAMP_CONFIG[source.type].troop,CAMP_CONFIG[target.type].troop,e.faction!,age*160/550,this.point(source));
      }else if(target&&e.type==='arrival'&&e.reason==='enemy'&&e.faction){
        tacticalAccent(this.ctx,'arrival',this.point(target),source?this.point(source):null,e.faction,age*550/900,reduced,crowded,source?{troop:CAMP_CONFIG[source.type].troop,count:e.amount??0,charged:chargeImpact(e),defender:target.owner!==e.faction?target.owner:null,defenderTroop:CAMP_CONFIG[target.type].troop}:undefined);
      }else if(target&&e.type==='capture'&&e.faction&&e.faction===target.owner){
        // Capture is one combined sequence: retain the actual contact before the flag flourish.
        let arrival:BattleEvent|undefined;
        for(const {event:a} of this.effects){
          if(a.type!=='arrival'||a.reason!=='enemy'||a.targetId!==e.targetId||a.faction!==e.faction||a.atMs!==e.atMs)continue;
          arrival=a;
          if(chargeImpact(a))break;
        }
        const origin=arrival&&b.camps.find(c=>c.id===arrival.sourceId);
        if(arrival)tacticalAccent(this.ctx,'arrival',this.point(target),origin?this.point(origin):null,e.faction,age*550/900,reduced,crowded,origin?{troop:CAMP_CONFIG[origin.type].troop,count:arrival.amount??0,charged:chargeImpact(arrival),captured:true,survivors:target.garrison}:undefined);
      }
    }
  }
  private drawEffects(bounds:Rect,obstacles:FieldObstacle[],accents:Set<number>):void{
    const b=this.session.match!.battle,now=b.gameMs,reduced=this.session.profile?.settings.reducedMotion;
    let write=0;
    for(let i=0;i<this.effects.length;i++){
      const e=this.effects[i]!;
      const keep=e.blockAt!==undefined&&now-e.blockAt<900||now-e.created<(e.event.type==='capture'?1600:e.event.type==='card'?1400:e.event.type==='arrival'?1100:1000);
      if(keep)this.effects[write++]=e;
    }
    this.effects.length=write;
    for(const {event:e,created,owner}of this.effects){
      const target=b.camps.find(c=>c.id===e.targetId),source=b.camps.find(c=>c.id===e.sourceId),age=now-created;
      if(target&&target.owner!==owner&&(e.type==='card'||e.type==='upgrade'))continue;
      const motion=accents.has(e.id);
      if(age<0)continue;
      if(e.type==='dispatch'&&source&&target&&source.owner===e.faction&&motion){
        tacticalAccent(this.ctx,'dispatch',this.point(source),this.point(target),e.faction!,age,!!reduced,b.armies.length>40);
        if(!reduced&&b.armies.length<=40){
          const p=this.point(source);
          departureAccent(this.ctx,p.x,p.y,this.point(target),e.faction!,age*160/450);
        }
      }
    }
    const receipts:{id:string;point:Point;width:number;amount:number;at:number;stone:boolean;army?:boolean;recruit?:boolean;burn?:boolean}[]=[];
    this.ctx.font='700 15px sans-serif';
    for(const {event:e,created} of this.effects){
      if(e.type!=='army-loss'||!e.position||!e.amount||now<created||now-created>=700)continue;
      const p=this.point(e.position);
      // Search from the timer side, opposite the column counts on steep roads.
      const offset=e.reason==='ambush'?(p.x<this.viewport.width/2?-28:28):0;
      receipts.push({id:`army:${e.id}`,point:{x:p.x+offset,y:p.y-19},width:this.ctx.measureText(`-${e.amount}`).width+6,amount:-e.amount,at:created,stone:false,army:true});
    }
    for(const camp of b.camps){
      for(const receipt of this.troopGains.frames(camp.id,camp.owner,now)){
        if(receipt.at+receipt.delay>now)continue;
        if(receipt.kind==='recruit'&&camp.feintUntil>now)continue;
        const {roof}=this.campVisual(camp);
        const supply=receipt.kind==='supply';
        const label=`${receipt.amount>0?'+':''}${receipt.amount}`;
        if(supply||receipt.kind==='upgrade'){
          const age=now-receipt.at,ctx=this.ctx;
          ctx.font='700 17px sans-serif';
          const width=Math.ceil(ctx.measureText(label).width)+(supply?27:10),x=this.point(camp).x;
          // Incoming armies can occupy every roof position. Keep supply and upgrade costs visible.
          let r=placeUpgradeCost(camp.id,x,roof,width,bounds,obstacles);
          if(!r||(supply&&Math.abs(r.x+r.w/2-x)>width/2)){
            const badge=this.campBadge(camp),below=badge.y+badgeRadius(camp.tier)*badge.scale+22;
            r=placeArmyLabels([{id:camp.id,point:{x,y:roof},width,below}],bounds,obstacles,true).get(camp.id)??r;
          }
          ctx.font='700 15px sans-serif';
          if(!r)continue;
          obstacles.push(r);
          const rise=reduced?0:8*(1-(1-Math.min(1,age/400))**2);
          ctx.save();ctx.globalAlpha*=reduced?1:Math.min(1,(700-age)/180);
          const y=r.y+r.h/2+4-rise;
          if(supply)this.fieldText('补',r.x+11,y,13,'#B8E696');
          this.fieldText(label,r.x+r.w/2+(supply?8:0),y,17,supply?'#B8E696':'#FFE496');ctx.restore();
          continue;
        }
        const stone=receipt.amount<0&&this.effects.some(({event:e,created})=>e.type==='tower-shot'&&e.ability==='stone'&&e.targetId===camp.id&&Math.abs(created-receipt.at)<400);
        const burn=receipt.amount<0&&!stone&&camp.feintUntil>now;
        receipts.push({id:`${camp.id}:${receipt.slot}`,point:{x:this.point(camp).x,y:roof-17-receipt.slot*25},width:this.ctx.measureText(label).width+6,amount:receipt.amount,at:receipt.at+receipt.delay,stone,recruit:receipt.kind==='recruit',burn});
      }
    }
    this.ctx.font='700 11px sans-serif';
    for(const {event,created,blockAt,caption} of this.effects){
      const charge=chargeImpact(event)&&caption,block=blockAt!==undefined&&now>=blockAt&&now-blockAt<900;
      if(!charge&&!block&&!event.counterPercent)continue;
      const camp=b.camps.find(c=>c.id===event.targetId);if(!camp)continue;
      const p=this.point(camp),c=this.ctx;
      const float=(label:string,at:number,color:string,offset:number)=>{
        const t=(now-at)/900;if(t<0||t>=1)return;
        c.save();c.globalAlpha*=reduced?1:Math.min(1,(1-t)*3);c.textAlign='center';c.textBaseline='middle';c.font='700 15px sans-serif';
        const half=c.measureText(label).width/2+4;
        let x=Math.max(56,Math.min(this.viewport.width-56,p.x));
        let y=Math.max(this.viewport.top+70,p.y-48+offset-(reduced?0:18*t));
        if(charge){
          // A fiery assault can land below another city's garrison. Reserve a clear lane.
          const r=placeArmyLabels([{id:camp.id,point:p,width:2*half,below:p.y-60+offset}],bounds,obstacles,true).get(camp.id);
          if(!r){c.restore();return;}
          obstacles.push(r);x=r.x+half;y=r.y+12+(reduced?0:3-6*t);
        }else obstacles.push({x:x-half,y:y-12,w:2*half,h:24});
        c.lineWidth=2.2;c.strokeStyle='#1F120A';c.strokeText(label,x,y);c.fillStyle=color;c.fillText(label,x,y);c.restore();
      };
      if(event.counterPercent){
        const odds=event.counterPercent;
        float(odds>0?`克制 +${odds}%`:`被克 ${odds}%`,created,odds>0?'#F5D276':'#C4D5E6',charge||block?-21:0);
      }
      if(charge)float(charge,created,event.flaming?'#F5D276':'#E89260',0);
      if(block)float(`格挡 -${event.rampartBlocked}`,blockAt!,'#8AC7E8',charge?18:0);
    }
    const captions:{id:string;point:Point;width:number;label:string;at:number;capture?:boolean}[]=[];
    const totals:(typeof captions[number]&{below:number})[]=[];
    const captionCities=new Set<string>();
    for(const {event,created,owner,caption} of [...this.effects].reverse()){
      const capture=event.type==='capture'&&event.faction==='P'&&owner==='P';
      const outcome=event.siege&&event.siege.damage<=event.siege.defenders?siegeCaption(event):null;
      if((!caption&&!capture&&!outcome)||now<created||now-created>=900)continue;
      const camp=b.camps.find(c=>c.id===(event.type==='dispatch'?event.sourceId:event.targetId));
      if(!camp||event.type!=='dispatch'&&camp.owner!==owner)continue;
      // The city receipt already includes this hit. Never repeat a partial loss as a second total.
      if(event.type==='garrison-loss'&&event.reason==='volley'&&
        (now-created>=700||receipts.some(r=>r.amount<0&&r.id.startsWith(camp.id+':'))))continue;
      if(capture){
        if(totals.length>=4)continue;
        // Receipts stay in their own card slots, including partial and simultaneous refunds.
        const below=this.campVisual(camp).roof-39;
        totals.push({id:`capture:${event.id}`,point:this.point(camp),below,width:caption?102:54,label:caption?caption+' +1 城':'+1 城',at:created,capture});
        continue;
      }
      if(outcome&&!captionCities.has(camp.id)&&totals.length<4){
        captionCities.add(camp.id);
        totals.push({id:`siege:${event.id}`,point:this.point(camp),below:this.campVisual(camp).roof-39,width:64,label:outcome,at:created});
        continue;
      }
      if(!caption)continue;
      const label=caption!;
      if(chargeImpact(event))continue;
      if(event.reason==='barrage'){
        if(totals.length>=4)continue;
        const badge=this.campBadge(camp);
        totals.push({id:`impact:${event.id}`,point:this.point(camp),below:badge.y+badgeRadius(camp.tier)*badge.scale+7,width:this.ctx.measureText(label).width+6,label,at:created});
        continue;
      }
      if(captions.length>=4||captionCities.has(camp.id))continue;
      captionCities.add(camp.id);const badge=this.campBadge(camp);
      captions.push({id:`caption:${event.id}`,point:{x:badge.x-4,y:badge.y-45-(reduced?0:Math.min(16,(now-created)/50))},width:this.ctx.measureText(label).width+12,label,at:created});
    }
    // Keep resolved bonuses and totals legible alongside the actual losses.
    let area=bounds;
    if(totals.length||captions.length){
      const {top,height,bottom}=this.viewport,y=top+this.decisiveAtmosphere.statusTop(now);
      area={...bounds,y,h:height-bottom-this.footerHeight-fieldOrderLift(height,top,bottom)-y};
    }
    if(totals.length){
      const spots=placeArmyLabels(totals,area,obstacles,true);
      for(const item of totals){
        const r=spots.get(item.id);
        if(!r)continue;
        this.ctx.save();this.ctx.globalAlpha*=reduced?1:Math.min(1,(900-now+item.at)/180);
        if(item.capture){
          // Bounce inside the fixed collision box so neighbouring counts never move.
          const age=now-item.at,bounce=reduced||age>=360?0:Math.sin(age*Math.PI/180)*(1-age/360)**2;
          this.box(r.x,r.y,r.w,r.h,'#711C0CF5',4,'#FFCE67');
          this.fieldText(item.label,r.x+r.w/2,r.y+r.h/2-2*bounce,item.width>54?13+2*bounce:17+5*bounce,'#FFF196');
        }else{
          this.box(r.x,r.y,r.w,r.h,'#362117EB',4,'#D3A460');
          this.fieldText(item.label,r.x+r.w/2,r.y+12,11,'#FFE2A1');
        }
        this.ctx.restore();obstacles.push(r);
      }
    }
    // Reserve damage numbers before descriptive captions compete for the same eaves.
    const placed=placeArmyLabels(receipts,bounds,obstacles);
    // Keep each real hit visible even when the cast title occupies the usual roof slot.
    if(placed.size<receipts.length){
      const missed=receipts.filter(r=>r.amount<0&&!placed.has(r.id));
      if(missed.length)for(const [id,r] of placeArmyLabels(missed,bounds,[...obstacles,...placed.values()],true))placed.set(id,r);
    }
    const captionPlaces=placeArmyLabels(captions,area,[...obstacles,...placed.values()]);
    for(const item of captions){const r=captionPlaces.get(item.id);if(!r)continue;
      this.ctx.save();this.ctx.globalAlpha*=reduced?1:Math.min(1,(900-now+item.at)/200);
      this.fieldText(item.label,r.x+r.w/2,r.y+12,11,'#FFE2A1');
      this.ctx.restore();obstacles.push(r);
    }
    for(const receipt of receipts){
      const r=placed.get(receipt.id);if(!r)continue;
      const age=now-receipt.at,rise=reduced?0:Math.min(1,age/650)*10;
      const label=`${receipt.amount>0?'+':''}${receipt.amount}`,x=r.x+r.w/2,y=r.y+17-rise;
      this.ctx.save();this.ctx.globalAlpha*=reduced?1:Math.min(1,(700-age)/200);
      const color=receipt.army?'#FF514C':receipt.amount>0?(receipt.recruit?'#B8E696':'#FFE571'):receipt.stone?'#FFA279':receipt.burn?'#FF825C':'#FF6B63';
      this.fieldText(label,x,y,15,color);this.ctx.restore();
    }
  }
  private recovery():void{
    const s=this.session,recoveryMessage=s.recoveryMessage,{width:w,height:h,top,bottom}=this.viewport,c=this.ctx,pw=Math.min(w*.85,440),x=(w-pw)/2,messageWidth=Math.min(pw-32,360),ph=Math.min(h*.6,h-top-bottom-24,30+Math.max(1,this.lines(recoveryMessage,messageWidth,13).length)*18+88+8+44+(s.backup?50:0)),y=top+(h-top-bottom-ph)/2;
    c.fillStyle='#080503B8';c.fillRect(0,0,w,h);drawAncientPanel(c,x,y,pw,ph);drawPanelTitle(c,x+6,y+4,pw-12,28);this.nightPanel=true;
    this.text(s.recoveryKind==='clock'?'请检查设备时间':s.recoveryKind==='write'?'存档写入失败':'存档读取异常',w/2,y+18,20,'#dfc491',750,'center',true);
    const first=this.startScroll(y+32,y+ph-44);let row=this.paragraph(recoveryMessage,x+16,y+40-this.scroll,messageWidth,13,'#d8c69e',18)-6;
    this.button('retry-load','重新读取',x+18,row,pw-36,44,()=>void s.load(),'primary');row+=48;
    if(s.backup){this.button('recover-backup','恢复备份',x+18,row,pw-36,44,()=>{this.modal={title:'确定恢复之前的备份？',body:`将恢复到 ${new Date(s.backup!.writtenAt).toLocaleString('zh-CN')}。后续尚未确认的进度可能回退；不会混合两份存档或补发奖励。`,label:'确认恢复',run:()=>void s.recover()};});row+=48;}
    this.endScroll(first,y+32,y+ph-44,row,x+pw-4);
    if(s.recoveryKind!=='integrity')return;
    this.text('清除本地存档',x+pw-18,y+ph-20,11,UI.danger.text,400,'right');
    this.regions.push({id:'recovery-reset',label:'清除本地存档',x:x+pw-114,y:y+ph-44,w:110,h:44,run:()=>this.confirmReset()});
  }
  down(id:number,x:number,y:number):void{
    if(this.session.page==='battle'&&this.session.match?.battle.result)return;
    if(this.renderedArtRevision!==(getArtRevision()+getFontRevision())){this.gesture=null;return;}
    const context=this.inputContext();if(this.renderedContext!==null&&this.renderedContext!==context){this.clearInput();return;}
    if(this.gesture)return;
    const notice=this.noticeBounds;
    if(notice&&!this.modal&&this.toastPage===this.session.page&&Date.now()<this.toastUntil&&x>=notice.x&&x<=notice.x+notice.w&&y>=notice.y&&y<=notice.y+notice.h){this.toastUntil=0;return;}
    if(this.session.page==='battle'){this.toastUntil=0;this.dailyBuffIntroDismissed=true;}
    this.inputVersion++;
    let region=[...this.regions].reverse().find(r=>!(this.card&&(r.id.startsWith('ability-')||r.id.startsWith('relay-mark-')))&&regionContains(r,x,y))??null;
    const shortcut=region?.id.startsWith('ability-')?this.session.match?.battle.camps.find(c=>c.id===region.id.slice(8)):region?.id.startsWith('relay-mark-')?this.session.match?.battle.camps.find(c=>c.id===region.id.slice(11)):null;
    const camp=!this.modal&&this.card!=='recall'&&this.card!=='ambush'&&this.card!=='defection'&&this.session.page==='battle'?(shortcut??(!region?this.campAt(x,y):null)):null;
    // Only a city already glowing at touch-down may spend troops on release.
    const upgradeTier=camp&&!this.card&&this.campUpgradeReady(camp)?camp.tier:undefined;
    const rackTop=this.viewport.height-this.viewport.bottom-this.footerHeight-fieldOrderLift(this.viewport.height,this.viewport.top,this.viewport.bottom)-18;
    const rackTrack=this.session.page==='battle'&&!this.modal&&this.maxOrderScrollX>0&&y>=rackTop&&!region?.id.startsWith('combo-jump-');
    this.gesture={id,x,y,lastX:x,lastY:y,rackTrack,point:{x,y},region,tapCamp:camp?.id,upgradeTier,source:camp?.owner==='P'?camp.id:null,drag:false,page:this.session.page,context,started:this.now,axis:'pending'};
    if(this.session.page==='battle'&&region?.id.startsWith('card-')){
      const order=region.id.slice(5) as ActiveCardId,b=this.session.match!.battle;
      this.gesture.order=SELECTABLE_ACTIVE_IDS.includes(order)&&orderReady(b,factionOf(b,'P')!,order)?order:null;
    }
  }
  private cancelLostRelay():void{this.cancel();this.notify('中转城易主，已取消拖动');}
  private updateRelayGesture(g:Gesture):void{
    const b=this.session.match?.battle;
    if(!b||g.page!=='battle'||!g.drag||!g.source||g.region||this.card&&this.card!=='march')return;
    if(g.relayVia){
      if(b.camps.find(c=>c.id===g.relayVia)?.owner!=='P'){this.cancelLostRelay();return;}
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
    const g=this.gesture;if(!g||g.id!==id||g.inspect||g.inspectingCity)return;
    this.updateRelayGesture(g);
    g.point={x,y};
    if(g.rackTrack){
      if(g.axis==='pending'&&Math.hypot(x-g.x,y-g.y)>=8){
        const rackTop=this.viewport.height-this.viewport.bottom-this.footerHeight-fieldOrderLift(this.viewport.height,this.viewport.top,this.viewport.bottom)-18;
        g.axis=y>=rackTop&&Math.abs(x-g.x)>=Math.abs(y-g.y)*1.15?'horizontal':'vertical';
      }
      if(g.axis==='horizontal'){
        g.drag=true;g.order=null;this.card=null;
        this.orderScrollX=Math.max(0,Math.min(this.maxOrderScrollX,this.orderScrollX+g.lastX-x));
        this.orderScrollTarget=this.orderScrollX;
        g.lastX=x;g.lastY=y;
        return;
      }
    }
    g.lastX=x;
    const travel=distance({x:g.x,y:g.y},g.point);
    if(travel>=9&&g.upgradeTier!==undefined)delete g.upgradeTier;
    if(travel>=(g.page==='battle'&&g.tapCamp?12:9))g.drag=true;
    if(g.drag&&g.page==='battle'&&g.region?.id.startsWith('card-')){
      const order=g.order,b=this.session.match!.battle;
      this.selected=null;this.card=order&&orderReady(b,factionOf(b,'P')!,order)?order:null;
      return;
    }
    if(g.drag&&g.source&&(g.region?.id===`ability-${g.source}`||g.region?.id===`relay-mark-${g.source}`))g.region=null;
    if(g.drag&&g.source&&!g.region){
      this.selected=null;this.updateRelayGesture(g);
      const path=g.dragPath??=[{x:g.x,y:g.y}];
      if(distance(path[path.length-1]!,g.point)>=6){
        path.push({x,y});
        if(path.length>48)path.shift();
      }
      const b=this.session.match?.battle;
      if(b&&!g.relayVia&&(!this.card||this.card==='march')){
        const hit=this.campAt(x,y);
        if(hit&&hit.owner==='P'&&hit.id!==g.source&&hit.garrison>=2){
          const list=g.chainSources??=[];
          if(!list.includes(hit.id)&&list.length<6)list.push(hit.id);
        }
      }
    }
    if(g.drag&&this.session.page!=='battle'&&!this.modal){this.scroll=Math.max(0,Math.min(this.maxScroll,this.scroll+g.lastY-y));}g.lastY=y;
  }
  up(id:number,x:number,y:number):void{
    if(this.renderedArtRevision!==(getArtRevision()+getFontRevision())){this.gesture=null;return;}
    const g=this.gesture;if(!g||g.id!==id)return;
    if(g.context!==this.inputContext()){this.clearInput();return;}
    if(g.page!==this.session.page){this.gesture=null;return;}
    if(g.inspect||g.inspectingCity){this.gesture=null;return;}
    // Some native gestures omit move events; the release still carries the final position.
    this.move(id,x,y);this.gesture=null;
    if(g.rackTrack&&g.axis==='horizontal')return;
    if(g.page==='battle'&&g.drag&&g.region?.id.startsWith('card-')){
      const card=this.card;this.card=null;this.selected=null;
      // An order drag never becomes a troop dispatch and never falls through to UI buttons.
      if(card==='march'){this.notify(`先点「${CARDS.march.name}」，再从己方营地拖兵出征`);return;}
      if(card==='recall'||card==='ambush'||card==='defection'){this.commitManeuverAt(card,x,y);return;}
      const blocked=this.regions.some(r=>!r.id.startsWith('ability-')&&!r.id.startsWith('relay-mark-')&&x>=r.x&&x<=r.x+r.w&&y>=r.y&&y<=r.y+r.h);
      const target=blocked?null:this.campAt(x,y);
      if(card&&target)this.commitCard(card,target);
      return;
    }
    if(g.page==='battle'&&(this.card==='recall'||this.card==='ambush'||this.card==='defection')&&!g.region){this.commitManeuverAt(this.card,x,y);return;}
    if(g.region){
      const r=g.region;
      if(g.drag)return;
      const camp=r.id.startsWith('ability-')?this.session.match?.battle.camps.find(c=>c.id===r.id.slice(8)):null;
      // A tap may leave the tiny facility badge while still ending on its city.
      if(camp&&!this.card&&(regionContains(r,x,y)||Math.hypot(x-g.x,y-g.y)<=6&&this.campAt(x,y)===camp))this.tapCity(camp,g);
      else if(regionContains(r,x,y)){this.haptic?.('tap');r.run();}
      return;
    }
    if(this.modal){
      if(!g.drag&&this.modalDismissible&&this.modalPanelBounds){
        const b=this.modalPanelBounds;
        if(x<b.x||x>b.x+b.w||y<b.y||y>b.y+b.h)this.modal=null;
      }
      return;
    }
    if(this.session.page!=='battle')return;
    if(g.source&&this.session.match?.battle.camps.find(c=>c.id===g.source)?.owner!=='P'){this.cancel();return;}
    if(this.regions.some(r=>!(this.card&&(r.id.startsWith('ability-')||r.id.startsWith('relay-mark-')))&&!(g.drag&&g.source&&(r.id.startsWith('ability-')||r.id.startsWith('relay-mark-')))&&x>=r.x&&x<=r.x+r.w&&y>=r.y&&y<=r.y+r.h)){this.cancel();return;}
    if(g.drag&&this.card&&this.card!=='march'){this.cancel();return;}
    if(g.drag&&!g.source){this.card=null;return;}
    const target=g.drag&&g.source?this.dragTarget(x,y,g.source,g.relayVia):this.campAt(x,y);
    if(g.drag&&g.source){if(target&&target.id!==g.source){
      const march=this.card==='march';this.card=null;this.selected=null;
      const b=this.session.match?.battle;
      const source=b?.camps.find(c=>c.id===g.source);
      const routeChoice=b&&source&&!g.relayVia?this.resolveDragRoute(b,g,source,target):{directOnly:!!g.relayVia};
      const batch:PlayerAction[]=[{kind:'dispatch',sourceId:g.source,targetId:g.relayVia??target.id,march,
        ...(g.relayVia&&target.id!==g.relayVia?{relayTargetId:target.id}:{}),
        ...(!g.relayVia&&routeChoice.directOnly?{directOnly:true}:{}),
        ...(!g.relayVia&&routeChoice.viaId?{viaId:routeChoice.viaId}:{})}];
      // A quick swipe over a transit city must not recruit its garrison.
      if(b&&source&&!g.relayVia&&g.chainSources?.length){
        const preview=dispatchPreview(b,source,target,march,routeChoice.directOnly,routeChoice.viaId);
        if(!preview.valid){this.notify(preview.reason);return;}
        if(preview.stops.length>2){void this.session.actions(batch);return;}
        for(const extraId of g.chainSources){
          if(extraId===g.source||extraId===target.id)continue;
          const camp=b.camps.find(c=>c.id===extraId);
          if(camp&&camp.owner==='P'&&camp.garrison>=2&&neighbors(b,extraId).includes(target.id)){
            batch.push({kind:'dispatch',sourceId:extraId,targetId:target.id,march:false,directOnly:true});
          }
        }
      }
      void this.session.actions(batch);
      if(batch.length>1)this.notify(`✦ ${batch.length} 城协同出征！`);
    }else this.card=null;return;}
    if(this.card){
      const card=this.card;this.card=null;this.selected=null;
      if(card!=='march'&&target)this.commitCard(card,target);
      return;
    }
    if(!target||target.id!==g.tapCamp){this.selected=null;this.card=null;return;}
    this.tapCity(target,g);
  }
  private drawAmbushes(obstacles:FieldObstacle[],focused:string|null,actors?:{depth:number;draw:()=>void}[]):void{
    const b=this.session.match!.battle,c=this.ctx,quiet=!!this.session.profile?.settings.reducedMotion;
    const spaced=spacedSites(b.topology),scale=Math.max(spaced?0:.72,Math.min(1,this.board.k));c.save();
    for(const [a,z]of battleMap(b).roads){const from=b.camps.find(c=>c.id===a)!,to=b.camps.find(c=>c.id===z)!,p=this.point({x:(from.x+to.x)/2,y:(from.y+to.y)/2}),id=roadId(a,z);
      const zones=(b.ambushes??[]).filter(v=>(v.faction==='P'||v.triggered)&&v.roadId===id&&v.untilMs>b.gameMs);
      if(this.card==='ambush'||zones.length){
        const zone=zones.find(v=>!v.triggered)??zones[0];
        const length=distance(from,to),t=.5+ambushRadius(length)/length;
        const start=this.point(from),end=this.point(to),chain=b.mapId==='A05'&&linkedShips(a).includes(z);
        // A selectable road is not yet an occupied ambush. Reserve standards for real traps.
        if(!zone&&focused!==id){
          c.save();c.lineCap='round';c.setLineDash([]);
          traceRoad(c,start,end,1-t,t,chain);
          c.strokeStyle='#38271C99';c.lineWidth=6*scale;c.stroke();
          c.globalAlpha*=quiet?.84:.78+.12*Math.sin(b.gameMs/380);
          c.strokeStyle='#F4D499';c.lineWidth=2.4*scale;c.stroke();
          c.beginPath();c.arc(p.x,p.y,5*scale,0,Math.PI*2);
          c.fillStyle='#392B1F';c.fill();c.lineWidth=1.5;c.stroke();c.restore();
          continue;
        }
        const edge=roadPoint(start,end,t,chain);
        drawAmbushMarker(c,p,edge,b.gameMs,quiet,focused===id?scale:scale*.85,zone?.faction,zone?(zone.untilMs-b.gameMs)/AMBUSH.durationMs:1,zone?.triggered);
        // On steep roads the army count is on the inward side. Reserve the other side for the timer.
        const steep=steepRoad(from,to);
        const x=steep?Math.max(24,Math.min(this.viewport.width-24,p.x+(from.x+to.x<360?-1:1)*(27+18*scale))):p.x;
        const y=steep?p.y:spaced?p.y+19*scale+6:p.y-21*scale;
        zones.forEach((z,i)=>{
          const row=y+(spaced?1:-1)*i*14;
          obstacles.push({x:x-23,y:row-7,w:46,h:14});
          const draw=()=>this.fieldText(`${z.faction==='P'?'己':'敌'}${z.triggered?'缓':'伏'} ${Math.ceil((z.untilMs-b.gameMs)/1000)}s`,x,row,10,z.faction==='P'?'#FFE0AA':'#FFAC82');
          if(actors)actors.push({depth:Infinity,draw});else draw();
        });
      }
    }
    c.restore();
  }
  private maneuverTarget(card:'recall'|'ambush'|'defection',x:number,y:number):string|null{
    const b=this.session.match!.battle;
    const {width,height,top,bottom}=this.viewport;
    if(x<0||x>width||y<this.cardHintY+44||y>height-bottom-this.footerHeight-fieldOrderLift(height,top,bottom))return null;
    const finger={x,y};
    let target:string|null=null,best=card==='ambush'?24:40;
    if(card==='recall'||card==='defection'){
      for(const army of b.armies){
        if(card==='recall'?(army.faction!=='P'||army.maneuver?.returning):(army.faction==='P'||army.remainingCount<=0))continue;
        const badge=this.armyBadges?.get(army.id);
        if(badge&&x>=badge.x&&x<=badge.x+badge.w&&y>=badge.y&&y<=badge.y+badge.h)return army.id;
        const p=this.point(armyPosition(army,b.gameMs));
        if(!spacedSites(b.topology))p.y-=5;
        const d=distance(finger,p);
        if(d<=best){best=d;target=army.id;}
      }
    }else{
      const padding=Math.max(16,28*this.board.k);
      for(const [a,z]of battleMap(b).roads){
        const from=this.point(b.camps.find(c=>c.id===a)!),to=this.point(b.camps.find(c=>c.id===z)!);
        // Avoid snapping a tap on a city centre to an arbitrary incident road.
        if(Math.min(distance(finger,from),distance(finger,to))<padding*.75)continue;
        const d=roadDistance(finger,from,to,padding,b.mapId==='A05'&&linkedShips(a).includes(z));
        if(d<=best){best=d;target=roadId(a,z);}
      }
    }
    return target;
  }
  private commitManeuverAt(card:'recall'|'ambush'|'defection',x:number,y:number):void{
    this.card=null;this.selected=null;
    const target=this.maneuverTarget(card,x,y);
    if(!target){this.notify(card==='recall'?'请点选或拖到在途己军附近':card==='defection'?'请点选或拖到在途敌军附近':'请点选或拖到道路上');return;}
    const b=this.session.match!.battle;
    const reason=card==='recall'?recallReason(b,target,'P'):card==='defection'?defectionReason(b,target,'P'):null;
    if(reason){this.notify(reason);return;}
    const hint=card==='ambush'&&b.strategyVersion===1?ambushHint(b,target):undefined;
    void this.session.action({kind:'card',cardId:card,targetId:target}).then(ok=>{
      if(ok&&hint&&this.session.match?.battle.id===b.id&&this.session.page==='battle')this.notify(hint);
    });
  }
  private commitCard(card:Exclude<ActiveCardId,'march'>,target:Camp):void{
    this.card=null;this.selected=null;
    const preview=cardTargetPreview(this.session.match!.battle,card,target);
    if(!preview.valid){this.notify(preview.message);return;}
    void this.session.action({kind:'card',cardId:card,targetId:target.id});
  }

  wheel(delta:number):void{
    if(this.modal)return;
    if(this.session.page==='battle'&&this.maxOrderScrollX>0){
      this.orderScrollX=Math.max(0,Math.min(this.maxOrderScrollX,this.orderScrollX+delta));
      this.orderScrollTarget=this.orderScrollX;
      return;
    }
    this.scroll=Math.max(0,Math.min(this.maxScroll,this.scroll+delta));
  }
}
