import {puzzleCleared} from '../core/puzzles.ts';
import { AI_DIFFICULTIES, AI_NAMES } from '../core/ai-config.ts';
import { fieldGrid, type FieldProjection } from './field-projection.ts';
import {drawAtlasRoute,type AtlasStage} from './atlas-route.ts';
import {linkedShips,SPREAD} from '../core/chibi.ts';
import {conquestProgress,MAIN_ROUTE,STAGE_GOALS,openStages,lockReason} from '../core/conquest.ts';
import { GAME_TITLE } from '../game-title.ts';
import { ambushRadius, roadEndpoints, roadId, recallReason } from '../core/maneuvers.ts';
import { ambushHint, recallHint, strategyOutcomes } from './strategy-outcomes.ts';
import { CENTER_PRODUCTION, ROAD_SPEED, spoilsRefundMs } from '../core/config.ts';
import { CrossScreenFeedback } from './cross-screen-feedback.ts';
import { BARRAGE_FLIGHT_MS, CITY_FLIGHT_MS, CITY_HIT_MS, HIT_MS, VFX_LIMITS } from './vfx-budget.ts';
import { StrategyFeedback } from './strategy-feedback.ts';
import {MANEUVER_UNLOCKS, RANK_MERIT, isRankedPassive, weeklyPassives, BANNER_CLAIMS, CURRENT_RULES, MARCH, MILESTONE, AMBUSH, ENGAGEMENT_V1, FEINT, RECALL, RAMPART, MOBILIZE, SUPPLY_CAP} from '../core/config.ts';
import {weeklyHonorsBody} from './weekly-honors-view.ts';
import { BattleParticles, DecisiveAtmosphere, drawRiverFlow } from './battle-atmosphere.ts';
import { DEFAULT_MATCH_DURATION, AIM_SPEED_PERCENT, DECISIVE_PRODUCTION, DECISIVE_SPEED, decisiveStart, isDecisive, participationMinimumMs, type MatchDuration } from '../core/pace.ts';
import { DAILY_AFFIXES, DAILY_FIRST_WIN_MERIT } from '../core/daily.ts';
import type { WeekBest } from '../core/weekly-honors.ts';
import { STARTER_WINS } from '../core/weekly-honors.ts';
import {parseCampaign,parseInvitation,scoreOf} from '../core/campaign.ts';
import {compareChallenge,formatTime as time} from './challenge-report.ts';
import {conquestSummary,resultHighlight,reportSummary,drawVictoryHighlight} from './result-highlight.ts';
import {HIGHLIGHTS,HIGHLIGHT_RULES,type HighlightId,victoryReason} from '../core/battle-review.ts';
import {COMBOS} from '../core/strategy-combos.ts';
import {BANNERS,bannerOpen,TITLES,SKINS,knownWins,bonusAvailable} from '../core/cosmetics.ts';
import {drawCosmeticTrail} from './cosmetics.ts';
import type {AdPlacement} from '../platform/ads.ts';
import {challengePlace,preparationPayload,reportPayload,type SharingPort,type SharePayload,type ShareOutcome} from '../platform/sharing.ts';
import { drillCue, lessonCue, openingCue } from './lesson-guidance.ts';
import { depotName, cityEffect, hasActiveGarrison, cityBadgeLayout, drawCityPlaque, drawUpgradeArrow, upgradeArrowRect, upgradeTapRect, visibleWeaponRange, isStrategicCity, drawCitySelection } from './city-identity.ts';
import { CITY_FEET_Y, cityBaseLift, drawFieldCity } from './field-city.ts';
import { combatCaption, drawArmyScale, hitScale, rampartHit } from './combat-feedback.ts';
import { CityAbilityFeedback, drawCityAbilityBadge, drawCityAbilityPulse, drawCityWeaponHit } from './city-abilities.ts';
import { CITY_ABILITIES, weaponOf, weaponRange } from '../core/city-abilities.ts';
import { drawFireReflection, drawFireGround, drawRoofFire, drawTacticImpact, drawTacticWindow, tacticImpactDuration, validSupply } from './tactic-impact.ts';
import { TACTICS, SELECTABLE_ACTIVE_IDS, STRATEGY_PRESETS, recommendedDeck, equippedOrders, tacticCooldown, cooldownLeft, orderReady } from '../core/tactics.ts';
import {preparationLayout,strategyPageArt,PASSIVE_LABEL,strategyDetail,passivePercent,passiveRewardPreview} from './strategy-pages.ts';
import {StrategyCarousel} from './strategy-carousel.ts';
import { bronzeMeritCoin } from './result-ornaments.ts';
import { GATE_ID, PRESET_TOPOLOGY, RANDOM_TEMPLATES, isPreset, roadKind, segmentDistance, MAP_THEMES, mapTheme, OUTPOST_GARRISON, spacedSites, SITE_BOUNDS, SITE_GAP, TOPOLOGY_NAMES } from '../core/topology.ts';
import { badgeRadius } from './plaque-material.ts';
import { CAMP_ART_BOX, CITY_FITTINGS } from './camp-architecture.ts';
import { drawDeskScene, drawHomeLight, drawReportScene, resultMood, meritRuler } from './page-scenes.ts';
import { displayFont, getFontRevision } from './typography.ts';
import { drawManualDiagram, LESSON_CHAPTER, MANUAL_STEPS, type ManualChapter } from './field-manual.ts';
import { GameSession } from '../app/session.ts';
import type { Page, SessionPresentation } from '../app/session.ts';
import { battleStats, drillStep, factionOf } from '../core/battle.ts';
import { DEPOT_PERCENT, CAMP_CONFIG, FORTIFICATION_MAX_LAYERS, belowRewardCap, campCapacity, productionRate, mobilizeCapacity, upgradeRule } from '../core/config.ts';
import { asNumber } from '../core/fraction.ts';
import { armyPosition, distance } from '../core/geometry.ts';
import { battleMap, MAPS, neighbors } from '../core/maps.ts';
import { CARDS, beijingDateAt, lessonOpen, lessonWon, TUTORIAL_LESSONS as LESSON_IDS, DRILL_MERIT, nextWeekAt, ALL_PASSIVE_IDS, passiveLevel, cardUnlocked, canRefreshChoice, rankName, rankProgress, MERIT_PER_LEVEL, RANKS, FIRST_RANDOM_MERIT, TIERED_MERIT } from '../core/progress.ts';
import type { ActiveCardId, PassiveCardId, Army, Battle, BattleEvent, Camp, CardId, FactionId, Point } from '../core/types.ts';
import { arrivalAccent, cardSymbol, COLORS, departureAccent, factionColor, factionName, flag, marchingSoldier, passiveRewardSymbol, rounded, soldierHit } from './art.ts';
import { arrivalComparison, battleAccentCost, cardTargetPreview, dispatchPreview, incomingSummary, resultExplanation, resultTitle, standingSummary, isMarching, slowedOnRoad, chargeImpact, LastCampAlerts, StableArmyLabels, placeArmyLabels, placeUpgradeCost, selectBattleAccents, separateMarchCounts } from './battle-presentation.ts';
import type { FieldObstacle, Rect } from './battle-presentation.ts';
import { RetreatPresentation } from './retreat.ts';
import { drawTerrain } from './terrain.ts';
import { CAPTURE_MS, CAPTURE_WAVE_MS, type CaptureChange, drawCaptureFlag, drawCampGlow, drawHitLight, drawStrategyTarget, drawAmbushMarker, drawCaptureWave, captureScale, drawTacticalRoute, impactFrame, TroopGains, marchFormation, drawIncomingFront, drawCaptureGlow, drawThreatRing } from './battle-polish.ts';
import { countdown, finalMargin, drawFieldHeader, drawFieldOrderRack, FIELD_SIDE, fieldOrderLift } from './battlefield-ui.ts';
import { battlefieldLandforms, drawBattlefieldLandforms, drawBattlefieldBridges } from './battlefield-landforms.ts';
import { roadSegment, drawRoads, drawMarchGuide, marchTrail, shotAccent, tacticalAccent, tacticalDuration, upgradeAccent } from './tactical-art.ts';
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
import { drawCardFocus, drawOrderCard, drawOrderCooldown, drawRackGround } from './order-card.ts';
import { drawStrategyIllustration } from './strategy-illustration.ts';
import { drawSampleGround } from './sample-ground.ts';
import { drawCampActivity } from './camp-life.ts';
import { BATTLE_SPRITE_CROPS } from './battle-sprite-regions.ts';
import type { MobileIcon } from './mobile-icons.ts';
import { placeCampPopover } from './mobile-layout.ts';
import { drawCourtyardHeading, drawInkWash } from './courtyard-ui.ts';

export interface Region extends Rect {id:string;label:string;run:()=>void;hint?:Rect;toggle?:{x:number;name:string;enabled:boolean}}
function regionContains(r:Region,x:number,y:number):boolean{
  if(x>=r.x&&x<=r.x+r.w&&y>=r.y&&y<=r.y+r.h)return true;
  const a=r.hint;
  return !!a&&x>=a.x-3&&x<=a.x+a.w+3&&y>=a.y-3&&y<=a.y+a.h+3;
}
export interface Viewport {width:number;height:number;top:number;bottom:number}
type StrategyLayout={k:number;origin:number;clipTop:number;clipBottom:number;first:number};
type Gesture={id:number;x:number;y:number;lastY:number;point:Point;region:Region|null;tapCamp?:string;source:string|null;drag:boolean;page:Page;context:string;started:number;carouselStart:number|null;axis:'pending'|'horizontal'|'vertical';relayVia?:string;relayCandidate?:string;relaySince?:number;order?:ActiveCardId|null;inspect?:ActiveCardId};
type Modal={danger?:boolean;single?:boolean;title:string;body:string;label:string;cancelLabel?:string;emphasis?:string;run:()=>void;dismiss?:()=>void;later?:()=>void};
const rewardTitle=(count:number)=>count===3?'兵法三选一':count===2?'兵法二选一':'领取兵法';
const count=(n:number):string=>n>999?'999+':String(n);
function dailyBestLabel(best:WeekBest):string{
  const place=best.won?'夺冠':best.rank===1?'并列第一':`第 ${best.rank} 名`;
  return `今日最佳 · ${place} · ${best.camps} 城 ${best.troops} 兵 · ${time(best.atMs)}`;
}
const HOME_ACTION:Record<GameSession['primaryAction'],string>={
  busy:'处理中…',recovery:'恢复存档',report:'查看战报',reward:'领取战赏',resume:'继续对战',expired:'结束超时对局',
  lesson:'开始首战 · 拖兵夺城',invitation:'继续好友挑战',friend:'迎战好友',daily:'挑战每日一图',formal:'出征迎战',
};
const STAGE_GUIDE={
  radial:{chapter:'第一关',tags:'中心重城 · 环路抢点',version:PRESET_TOPOLOGY,via:'N2',
    first:'先占上方弓兵营，增援后再争中心',alternative:'也可沿右路步兵营包抄',tease:'外圈包抄',art:'camp-fort-3',prize:TITLES[1]},
  pass:{chapter:'第二关',tags:'河道桥头 · 扼守要道',version:7,via:'N4',
    first:'先占右侧骑兵营，再集兵争桥头',alternative:'也可沿左桥绕到敌后',tease:'三路渡河，浅滩慢行',art:'bridge-plains',prize:SKINS[1]},
  poisson:{chapter:'第三关',tags:'多路交错 · 箭塔分兵',version:8,via:'N1',
    first:'向上抢箭塔，守住路口再分兵',alternative:'也可向右夺战鼓骑兵营',tease:'战鼓助骑兵突袭',art:'camp-archery-3',prize:SKINS[2]},
  guandu:{chapter:'第四关',tags:'两翼争粮 · 骑兵突袭',version:9,via:'N2',
    first:'向上夺西仓，让后方产兵更快',alternative:'也可借右侧骑兵突袭主城',tease:'夺粮仓，断敌补给',art:'camp-barracks-3',prize:TITLES[2]},
  chibi:{chapter:'第五关',tags:'连船传火 · 沿岸绕行',version:10,via:'N8',
    first:'向右抢船，截断敌军传火路线',alternative:'也可沿左岸骑兵营绕行',tease:'同军连船会传火',art:'fx-flame',prize:TITLES[1]},
  hulao:{chapter:'第六关',tags:'正面攻关 · 双翼绕行',version:11,via:'N4',
    first:'先占左侧骑兵营，绕关夺箭塔',alternative:'也可集兵压制正面关楼',tease:'重兵守关，可绕行',art:'camp-fort-3',prize:TITLES[2]},
} as const;
// Only the original spawn on the current fixed layout has these directions.
function stageGuide(b:Battle){
  const spec=b.topology;
  if(!spec||!isPreset(spec)||b.dailyAffix)return;
  const guide=STAGE_GUIDE[spec.template];
  if(spec.version!==guide.version)return;
  const home=b.camps.find(c=>c.id===b.mapId+'-P1'),via=b.camps.find(c=>c.id===b.mapId+'-'+guide.via);
  if(home?.owner!=='P'||!via||via.owner||Math.floor(home.garrison/2)<=via.garrison)return;
  if(neighbors(b,home.id).includes(via.id)&&!b.armies.some(a=>a.targetId===via.id))return guide;
}
const depotLabelX=(x:number,w:number,k:number)=>x+(x<w/2?1:-1)*Math.min(43,24*k+15);
const linkedCampNote='箭塔守路 · 战鼓骑兵突袭';
const fixedRadial=(spec:Battle['topology'])=>spec?.template==='radial'&&spec.version===PRESET_TOPOLOGY&&isPreset(spec);
const WIND_NAMES=MAP_THEMES.map(t=>t.name).join(' · ');
const RELAY_DWELL_MS=220;
const MARCH_MARK_WIDTH=24;
const steepRoad=(a:Point,b:Point)=>Math.abs(a.x-b.x)<Math.abs(a.y-b.y)*.65;
const DRILL_ORDERS=['feint','march'] as const;

const PROFILE_TABS=[['career','生涯'],['chronicle','名战录'],['appearance','外观']] as const;
// Listed in settlement priority order. Rarity is a design label, not player statistics.
const CHRONICLE:Record<HighlightId,[string,string]>={
  diversion:['传奇','末城受袭时反夺敌城并独胜'],
  sharpshooter:['稀有',`一轮箭雨杀伤守军并命中至少 ${HIGHLIGHT_RULES.armies} 队敌军，败局也算`],
  ironWall:['稀有',`守城累计抵挡至少 ${HIGHLIGHT_RULES.blocked} 点伤害并独胜`],
  sweep:['传奇',`用时少于 ${HIGHLIGHT_RULES.sweepMs/1000} 秒，成为唯一有城的一方`],
  reversal:['传奇',`最后 ${HIGHLIGHT_RULES.finaleMs/1000} 秒从落后转为领先并独胜`],
  tiebreak:['普通','截止时与第二名城数相同，凭总兵力独胜'],
};
const CHRONICLE_IDS=Object.keys(CHRONICLE) as HighlightId[];
const APPEARANCE_TABS=[['title','名帖'],['banner','军旗'],['skin','军阵']] as const;
type AppearanceKind=typeof APPEARANCE_TABS[number][0];
const HELP_TABS=[['guide','操作图解'],['rules','核心问答'],['library','兵法图鉴']] as const;

export class GameView {
  regions:Region[]=[];
  soundPreview:(()=>void)|null=null;
  sharing:SharingPort|null=null;
  private sharingBusy=false;
  private async share(payload:SharePayload,copyOnly=false):Promise<void>{
    if(this.sharingBusy)return;if(!this.sharing){this.notify('当前预览未连接分享接口');return;}
    this.sharingBusy=true;this.cancel();
    try{const outcome:ShareOutcome=await (copyOnly?this.sharing.copy(`战役令：${payload.code}`):this.sharing.share(payload));this.notify(outcome==='copied'?'已复制，可粘贴给好友':outcome==='opened'?'已打开分享，请自行选择好友':'可长按文本手动复制');}
    catch{this.notify('分享或复制未完成，请重试');}finally{this.sharingBusy=false;}
  }
  private async importCampaign(deferred?:string):Promise<void>{
    if(this.sharingBusy)return;
    if(deferred){
      if(deferred===this.session.deferredChallenge&&this.session.importCampaign(deferred)){this.prepareOptionsOpen=false;this.scroll=0;}
      return;
    }
    if(!this.sharing){this.notify('当前预览未连接输入接口');return;}
    this.sharingBusy=true;this.cancel();
    try{const text=await this.sharing.requestCode(value=>!!parseInvitation(value));if(text!==null&&this.session.importCampaign(text)){this.prepareOptionsOpen=false;this.scroll=0;}}
    catch{this.notify('未能打开输入，请重试或更新客户端');}finally{this.sharingBusy=false;}
  }
  private shareResult(challenge=false):void{
    const s=this.session,record=s.profile?.latestResult;
    if(s.page!=='result'||s.temporary||!record)return;
    const payload=reportPayload(record,s.today,challenge);
    if(payload)void this.share(payload);
    else if(record.daily)this.notify('每日邀请已过期');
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
  get aiming():boolean{
    const s=this.session,b=s.match?.battle,order=this.gesture?.order??this.card;
    const live=s.page==='battle'&&b?.status==='running'&&b.deadlineMs!==null&&this.viewportUsable&&!this.modal&&!s.puzzleRun?.waitingStart;
    if(!live)return false;
    if(this.campDetailsOpen&&!!this.selected)return true;
    return !!(order&&orderReady(b,factionOf(b,'P')!,order));
  }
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
  private carouselArea:{x:number;y:number;w:number;h:number;scale:number;full:boolean;previewShift:number}|null=null;
  private atlasSelection:string|null=null;
  private atlasSection:'maps'|'more'|'challenges'='maps';
  private fromChallenges=false;
  private openFriends=false;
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
  private toastPage:Page|null=null;
  private noticeBounds:Rect|null=null;
  private troopGains=new TroopGains();
  private readonly cityFeedback=new CityAbilityFeedback();
  private readonly particles=new BattleParticles();
  private readonly strategyFeedback=new StrategyFeedback();
  private readonly crossScreen=new CrossScreenFeedback();
  private readonly decisiveAtmosphere=new DecisiveAtmosphere();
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
  private campDetailsOpen=false;
  private upgradePending=false;
  private profileTab:typeof PROFILE_TABS[number][0]='career';
  private rankRulesOpen=false;
  private appearanceKind:AppearanceKind='title';
  private helpTab:typeof HELP_TABS[number][0]|null=null;
  private lessonOrigin:{page:Page;parent:Page;scroll:number;details:boolean}|null=null;
  private helpScroll=0;
  private resultDetailsOpen=false;
  private reportCache?:{record:import('../core/progress.ts').Settlement;summary:ReturnType<typeof conquestSummary>};
  private reportScroll=0;
  private rewardScroll=0;
  private pauseDetailsOpen=false;
  private cardRulesOpen=false;
  private prepareOptionsOpen:false|'friends'|'advanced'|'presets'=false;
  private editingDeck=false;
  private libraryReturnScroll:number|null=null;
  private clippedStrategyRows:{y:number;end:number;scroll:number}[]=[];
  private preparationScroll=0;
  private strategySwap:ActiveCardId|null=null;
  private aboutSection:number|null=null;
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
  notify(message:string):void{
    // The closing rules live beside the countdown. They must never replace an action error.
    if(this.session.page==='battle'&&message.startsWith('还剩 30 秒：'))return;
    this.toastPage=this.session.page;this.toastText=message;this.toastUntil=Date.now()+3200;
  }
  present(event:SessionPresentation):void{
    this.syncMatch();const s=this.session;
    if(event.kind==='passive-claim'){
      if(this.lastPassiveClaimId===event.choiceId||s.page!=='home'||s.profile?.choice?.choiceId!==event.choiceId||s.profile.choice.state!=='claimed'||passiveLevel(s.profile,event.cardId)!==event.after||event.after!==event.before+1)return;
      this.lastPassiveClaimId=event.choiceId;this.passiveReward={...event,started:null};this.toastText='';
    }else if(this.lastPassiveStartId!==event.matchId&&s.page==='battle'&&s.match?.battle.id===event.matchId&&s.match.battle.gameMs===0){
      this.lastPassiveStartId=event.matchId;this.passiveStart={matchId:event.matchId,started:null};
    }
  }
  events(events:BattleEvent[]):void{
    this.syncMatch();
    const record=this.session.temporary?null:this.session.profile?.latestResult;
    if(events.some(e=>e.type==='result')&&this.session.page==='result'&&record?.modeId==='arena-four'&&record.matchId!==this.lastResultFeedbackId){
      this.lastResultFeedbackId=record.matchId;this.resultFeedback={matchId:record.matchId,started:null};
    }
    for(const event of events)if(['dispatch','arrival','capture','tower-shot','volley','volley-skipped','upgrade','card','fire-spread','garrison-loss','army-loss','garrison-change','overflow','production'].includes(event.type)){
      if(event.type==='capture'&&this.gesture?.relayVia===event.targetId)this.cancelLostRelay();
      const key=`${this.session.match?.battle.id}:${event.id}`;if(this.seenEffects.has(key))continue;this.seenEffects.add(key);
      const battle=this.session.match?.battle,owner=battle?.camps.find(c=>c.id===event.targetId)?.owner;
      if(event.type==='card'&&event.reason==='supply'&&(!battle||!owner||event.faction!==owner||!validSupply(event.amount)||
        !Number.isSafeInteger(event.atMs)||event.atMs<0||event.atMs>battle.gameMs))continue;
      const quiet=!!this.session.profile?.settings.reducedMotion;
      let change:CaptureChange|undefined;
      if(event.type==='capture'){
        const id=event.targetId;
        if(!battle||!id||!event.faction||owner===undefined||!Number.isSafeInteger(event.atMs)||event.atMs<0||event.atMs>battle.gameMs)continue;
        const previous=this.campOwners.get(id);
        this.campOwners.set(id,event.faction);
        // Only the final loss preceding elimination gets the last-city emphasis.
        const last=!!previous&&events.some(e=>e.type==='eliminated'&&e.faction===previous&&e.atMs===event.atMs)
          &&![...this.campOwners.values()].includes(previous);
        const interrupted=this.effects.some(f=>f.change&&f.event.targetId===id&&event.atMs-f.created<CAPTURE_MS);
        change={previous:interrupted||previous===event.faction?undefined:previous,last};
        this.effects=this.effects.filter(f=>f.event.targetId!==id||
          (!f.event.rampartBlocked&&!['rampart','mobilize','supply'].includes(f.event.reason??'')&&f.event.type!=='capture'&&(f.event.type!=='arrival'||f.event.atMs===event.atMs)));
      }
      let delay=!quiet&&event.reason==='barrage'?BARRAGE_FLIGHT_MS:0;
      if(!quiet&&event.reason==='tower-shot'&&battle){
        // Damage is already settled. Time the single combined receipt to the last impact.
        for(const shot of events)if(shot.type==='tower-shot'&&shot.atMs===event.atMs&&shot.targetId===event.targetId&&
          (shot.ability==='stone'||shot.ability==='tower'))delay=Math.max(delay,CITY_FLIGHT_MS[shot.ability]);
      }
      const block=rampartHit(event);
      const flight=!block||quiet?0:event.type==='volley'||event.reason==='volley'?CITY_FLIGHT_MS.volley:
        event.type==='tower-shot'&&(event.ability==='tower'||event.ability==='stone')?CITY_FLIGHT_MS[event.ability]:delay;
      if(battle){
        this.strategyFeedback.consume(battle,event,quiet,flight);
        this.troopGains.consume(event,owner??null,event.atMs,this.strategyFeedback.boosted(battle,event),delay);
        this.crossScreen.consume(battle,event,quiet);
      }
      if(event.type!=='production'){
        if(this.effects.length>=100)this.effects.shift();
        const uniform=!quiet&&event.type==='army-loss'&&event.reason==='barrage'&&event.targetId
          ?this.retreats.lastUniform(event.targetId):undefined;
        this.effects.push({event,created:event.atMs+delay,owner,uniform,change,blockAt:block?event.atMs+flight:undefined,
          caption:battle&&(!change||event.faction==='P'&&event.orderRefunds)?combatCaption(event,battle,events):null});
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
      this.cityFeedback.reset();this.campOwners.clear();
      this.matchId=this.session.match?.battle.id??null;this.restorationVersion=this.session.restorationVersion;
      this.crossScreen.reset();this.strategyFeedback.reset();this.particles.reset();this.decisiveAtmosphere.reset();this.effects=[];this.cityHintUntil=0;this.lastCityTap=null;this.seenEffects.clear();this.troopGains.reset();this.retreats.reset();this.armyLabels.reset();this.armyBadges=undefined;
      if(restored){this.threats=new LastCampAlerts();this.resultFeedback=null;this.passiveReward=null;this.passiveStart=null;}
    }
  }
  private inputContext():string {const s=this.session,p=s.profile,backup=s.backup;return JSON.stringify([s.page,s.page==='puzzle'||s.puzzleRun&&s.page==='result'?s.today:null,s.page==='ranks'?[this.profileTab,this.rankRulesOpen,this.appearanceKind,p?.cosmetics.title,p?.cosmetics.banner,p?.cosmetics.skin]:null,this.helpTab,s.lessonsExpanded,this.atlasSelection,this.atlasSection,s.page==='home'?[s.primaryAction,s.mapMode,s.mapTemplate]:null,this.librarySelection,this.detailRevision,s.page==='prepare'?[this.editingDeck,this.libraryReturnScroll,this.strategySwap,p?.strategyLoadout,s.mapMode==='daily'?s.today:null]:null,this.session.restorationVersion,p?.choice?.state,p?.choice?.candidateIds,p?.generation,s.match?.battle.id,!!s.match?.battle.result,p?.latestResult?.matchId,p?.choice?.choiceId,p?.weekId,backup?.data.generation,backup?.revision,backup?.writtenAt,backup?.checksum,this.viewport.width,this.viewport.height,this.viewport.top,this.viewport.bottom]);}
  private clearInput(clearChoice=true):void {this.inputVersion++;this.gesture=null;this.lastCityTap=null;this.strategyDeck.cancel(this.now,!!this.session.profile?.settings.reducedMotion);this.card=null;this.selected=null;this.cityHintUntil=0;if(clearChoice)this.selectedChoice=null;this.modal=null;this.campDetailsOpen=false;}
  cancel(id?:number):void{if(id!==undefined&&this.gesture?.id!==id)return;this.inputVersion++;this.gesture=null;this.lastCityTap=null;this.strategyDeck.cancel(this.now,!!this.session.profile?.settings.reducedMotion);this.card=null;this.resultFeedback=null;this.passiveReward=null;this.passiveStart=null;}
  escape():void{
    const hasInput=!!(this.gesture||this.card||this.selected||this.modal);
    if(this.renderedContext!==this.inputContext()){this.clearInput();if(!hasInput&&this.session.page==='battle')void this.session.pause();return;}
    this.cancel();
    if(this.modal){this.modal.dismiss?.();this.modal=null;return;}
    if(this.librarySelection){this.closeCardDetails();return;}
    if(this.prepareOptionsOpen){this.togglePreparationOptions();return;}
    if(this.libraryReturnScroll!==null){this.togglePreparationLibrary();return;}
    if(this.session.page==='ranks'&&this.rankRulesOpen){this.rankRulesOpen=false;this.scroll=0;return;}
    if(this.helpTab){this.closeHelp();return;}
    if(this.resultDetailsOpen){this.toggleResultDetails();return;}
    if(this.session.page==='atlas'&&this.session.lessonsExpanded){this.session.lessonsExpanded=false;this.scroll=0;return;}
    if(this.strategySwap){this.strategySwap=null;return;}
    if(this.editingDeck){this.toggleDeck();return;}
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
  private wide(id:string,label:string,y:number,run:()=>void,primary=false):void{this.button(id,label,20,y,this.viewport.width-40,50,run,primary?'primary':'secondary');}
  private startScroll(top:number,bottom:number):number{const first=this.regions.length;this.ctx.save();this.ctx.beginPath();this.ctx.rect(0,top,this.viewport.width,bottom-top);this.ctx.clip();return first;}
  private endScroll(first:number,top:number,bottom:number,end:number,right=this.viewport.width):void{
    this.ctx.restore();this.maxScroll=Math.max(0,end+this.scroll-bottom);
    if(this.maxScroll>0){const track=bottom-top-8,thumb=Math.max(24,track*track/(track+this.maxScroll));this.ctx.fillStyle=this.nightPanel?'#C1A16E99':'#76533177';this.ctx.fillRect(right-7,top+4+(track-thumb)*this.scroll/this.maxScroll,2,thumb);}
    this.regions=this.regions.flatMap((r,i)=>{
      if(i<first)return [r];
      // Subtracting fractional map coordinates can turn an intact 44 px target into a sub-44 px target.
      if(r.y>=top&&r.y+r.h<=bottom)return r.h>=44?[r]:[];
      const y=Math.max(top,r.y),edge=Math.min(bottom,r.y+r.h);
      return edge-y>=44?[{...r,y,h:edge-y}]:[];
    });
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
    const titleWidth=Math.min(w-(back?164:32),Math.max(112,title.length*21+32));
    const titleX=(w-titleWidth)/2;
    drawInkWash(this.ctx,titleX,top+8,titleWidth,38,true,true);
    this.text(title,titleX+titleWidth/2,top+27,title.length>7||title==='战前布阵'&&w<330?20:24,'#F5E9D0',650,'center',true);
    if(back)this.returnPlaque(80,top+5,back);
    return top+72;
  }
  private open(page:Page):void{this.session.returnPage=this.session.page==='battle'?'pause':this.session.page;if(this.session.page==='battle')void this.session.pause(page);else this.session.page=page;this.cancel();}
  private readonly project:FieldProjection=(x,y)=>{
    if(this.grid)({x,y}=this.grid(x,y));
    return {x:this.board.x+x*this.board.kx,y:this.board.y+y*this.board.k};
  };
  private point(c:Point):Point{return this.project(c.x,c.y);}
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
  // Keep the 19px ambush pulse and a small gutter free on both sides of a midpoint.
  // Measure from the feet, including the lift behind a fence and the left-hand tower.
  private fieldScale(camp:Camp,k:number,side=Infinity):number{
    const box=CAMP_ART_BOX[camp.tier],prop=camp.ability&&CITY_FITTINGS[camp.tier][camp.ability];
    const reach=Math.max(box.width/2,prop?Math.abs(prop.x)+prop.size/2:0);
    const rise=SITE_GAP.y/2-21-(3-camp.tier)*7;
    const height=box.height+cityBaseLift(camp);
    const base=Math.min(1.2*k,(SITE_GAP.x/2-21)*k/reach,(rise*k+CITY_FEET_Y)/height);
    if(side===Infinity)return base;
    // The ambush marker stops growing at 19 screen pixels even on tall boards.
    const scale=this.board.k;
    const safeRise=this.grid?64*scale:SITE_GAP.y/2*scale-20*Math.min(1,scale);
    return Math.min(1.18*base,side/reach,safeRise/height);
  }
  private campVisual(camp:Camp){
    const p=this.point(camp),spaced=spacedSites(this.session.match?.battle.topology);
    const artScale=Math.min(this.board.k,(this.viewport.width-16)/360);
    const side=Math.min(p.x,this.viewport.width-p.x)-2;
    const size=spaced?28*this.fieldScale(camp,artScale,side):Math.max(20,30*this.board.k)*1.12,scale=size/28;
    const crop=BATTLE_SPRITE_CROPS[`camp-${camp.type}-${camp.tier}`],box=CAMP_ART_BOX[camp.tier];
    const width=Math.min(box.width,box.height*crop[2]/crop[3])*scale;
    const feet=p.y+CITY_FEET_Y,wall=feet-cityBaseLift(camp)*scale,top=wall-box.height*scale;
    // Fixed lesson sites have no fieldScale budget. Fit the paint without shrinking the drag target.
    const maxScale=spaced||camp.tier===3?1.2:camp.tier===2?1:.86;
    const fit=Math.min(1,maxScale*this.board.k/scale,(feet-this.viewport.top-82)/(feet-top));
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
    if(spacedSites(this.session.match?.battle.topology)){
      const ratio=Math.min(1,Math.max(.58,k)/badge.scale);
      badge.scale*=ratio;badge.width*=ratio;
      const reach=(badge.right-badge.left)*ratio/2;
      badge.x=p.x;badge.left=p.x-reach;badge.right=p.x+reach;
      // Preserve finger room around the smaller count. Keep the compact text floor.
      const shrink=Math.min(1,Math.max(.83,.58/badge.scale));
      badge.scale*=shrink;badge.width*=shrink;
      badge.y=Math.min(badge.y,p.y+27*badge.scale,p.y+(SITE_GAP.y/2-20)*k-badgeRadius(camp.tier)*badge.scale);
    }
    return badge;
  }
  private get cardHintY():number{
    const top=this.viewport.top,b=this.session.match?.battle;
    // Compact boards temporarily use the standings row, leaving northern roads playable.
    if(b&&this.board.k<.8&&b.armies.length>=3)return top+44;
    if(b?.mapId==='L04'&&b.camps.some(c=>this.point(c).y<top+166))return top+42;
    return top+(spacedSites(b?.topology)&&this.board.y+30*this.board.k<top+122?44:82);
  }
  private route(from:Point,to:Point,color:string,animated:boolean,valid=true):void{
    drawTacticalRoute(this.ctx,from,to,color,this.session.match!.battle.gameMs,!animated,valid);
  }
  private relayMarker(camp:Camp):Rect{
    const p=this.campBadge(camp);
    return {x:Math.max(4,Math.min(this.viewport.width-64,p.x-30)),y:Math.max(this.viewport.top+86,this.campVisual(camp).top-22),w:60,h:18};
  }

  private campAt(x:number,y:number,padding=0,allowed?:string[]):Camp|null{
    const candidates=this.session.match?.battle.camps.map(c=>({c,p:this.point(c)})).filter(({c,p})=>{
      if(allowed&&!allowed.includes(c.id))return false;
      // Include the building's painted box above its ground point, plus the existing count/tap area.
      const visual=this.campVisual(c),badge=this.campBadge(c);
      if(spacedSites(this.session.match?.battle.topology)){
        // Include drag forgiveness inside the city's half of the road, never across its middle.
        const k=this.board.k;
        if(Math.abs(x-p.x)>(SITE_GAP.x/2-12)*this.board.kx||Math.abs(y-p.y)>(SITE_GAP.y/2-12)*k)return false;
      }
      // Keep the familiar drag reach when the art shrinks or fits below the header.
      const halfWidth=c.tier===3?38:c.tier===2?30:26,height=c.tier===3?65:c.tier===2?51:44;
      const onBuilding=Math.abs(p.x-x)<=Math.max(28,halfWidth*visual.scale)+padding&&y>=Math.min(p.y-24,visual.feet-height*visual.scale,visual.top)-padding&&y<=p.y+32+padding;
      const onBadge=x>=badge.left-3-padding&&x<=badge.right+3+padding&&Math.abs(y-badge.y)<=Math.max(16,badgeRadius(c.tier)*badge.scale)+padding;
      return onBuilding||onBadge;
    }).sort((a,z)=>distance(a.p,{x,y})-distance(z.p,{x,y}));
    return candidates?.[0]?.c??null;
  }
  private dragTarget(x:number,y:number,sourceId:string,via?:string):Camp|null{
    const hit=this.campAt(x,y);
    if(hit)return hit;
    const allowed=neighbors(this.session.match!.battle,via??sourceId);
    // A release on the waypoint still sends ordinary reinforcements after the dwell.
    if(via)allowed.push(via);
    return this.campAt(x,y,8,allowed);
  }
  draw(now:number):void{
    this.now=now;this.noticeBounds=null;const s=this.session,c=this.ctx,{width:w,height:h}=this.viewport;
    if(s.page!==this.toastPage)this.toastUntil=0;
    this.nightPanel=s.page!=='home'&&s.page!=='battle';
    const artRevision=(getArtRevision()+getFontRevision());
    if(this.renderedArtRevision!==artRevision){this.inputVersion++;this.gesture=null;this.renderedArtRevision=artRevision;}
    if(s.page!==this.previousPage){const keepPauseDetails=this.previousPage==='pause'&&s.page==='settings'||this.previousPage==='settings'&&s.page==='pause';this.atlasSelection=null;this.prepareOptionsOpen=false;this.editingDeck=false;this.libraryReturnScroll=null;this.strategySwap=null;this.scroll=0;this.librarySelection=null;this.maxScroll=0;this.gesture=null;this.selected=null;this.card=null;this.modal=null;this.previousPage=s.page;this.carouselArea=null;this.pageStarted=now;if(!keepPauseDetails)this.pauseDetailsOpen=false;this.helpTab=null;this.resultDetailsOpen=false;this.cardRulesOpen=false;this.campDetailsOpen=false;this.aboutSection=null;this.manualChapter=0;this.manualStarted=null;this.manualChanged=null;this.settingVisuals.clear();
      if(s.page==='battle'&&!s.puzzleRun){this.fromChallenges=false;this.atlasSection='maps';}
      if(s.page==='home'){this.fromChallenges=false;this.atlasSection='maps';this.openFriends=false;}
      if(s.page==='prepare'&&this.openFriends){this.openFriends=false;this.togglePreparationOptions();}
      if(s.page!=='ranks'){this.rankRulesOpen=false;this.profileTab='career';this.appearanceKind='title';}
      if(s.page!=='atlas'&&this.lessonOrigin){
        const origin=this.lessonOrigin;this.lessonOrigin=null;
        if(s.page===origin.page){
          s.returnPage=origin.parent;this.scroll=origin.scroll;this.pauseDetailsOpen=origin.details;
        }
      }
    }
    const held=this.gesture;
    if(s.page==='prepare'&&held?.page==='prepare'&&!held.drag&&!this.modal&&held.context===this.inputContext()&&now-held.started>=500){
      const id=this.loadoutCard(held.region);
      if(id)this.openCardDetails(id);
    }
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
      drawDeskScene(c,w,h,this.libraryReturnScroll===null?'field-tent':'order-archive','#190C06A0');
    }else if(s.page==='loading'){
      drawDeskScene(c,w,h,'order-archive','#150D0660');
    }else if(s.page==='recovery'){
      drawDeskScene(c,w,h,'war-table','#231105B9');
    }else if(s.page==='settings'){
      drawDeskScene(c,w,h,'field-tent','#190D08A8');
    }else if(s.page==='ranks'||s.page==='library'||(s.page==='pause'&&!s.match)){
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
    else if(s.page==='battle')this.battle(!s.match?.battle.result);
    else if(this.helpTab)this.help();
    else if(s.page==='home')this.home();
    else if(s.page==='atlas')this.atlas();
    else if(s.page==='puzzle')this.puzzlePage();
    else if(s.page==='result'&&s.puzzleRun)this.puzzleReport();
    else if(s.page==='prepare'&&!this.librarySelection){if(this.libraryReturnScroll!==null)this.paintedLibrary();else this.prepare();}
    else if(s.page==='pause')this.pause();
    else if(s.page==='result'){c.save();const age=now-this.pageStarted;if(age<200&&!s.profile?.settings.reducedMotion)c.translate(Math.sin(age*.17)*2,Math.cos(age*.19)*1.5);this.result();c.restore();}
    else if(s.page==='library')this.library();
    else if(s.page==='ranks')this.ranks();
    else if(s.page==='settings')this.settings();
    else if(s.page==='recovery')this.recovery();
    if(this.campDetailsOpen&&this.selected&&s.match)this.campDetailCard();
    if(this.librarySelection){
      if(s.page==='library'||this.helpTab==='library')this.drawLibraryCard();
      else if(s.page==='prepare'||s.page==='result')this.drawCardSheet();
    }
    if(s.page!=='battle'&&this.toastText&&Date.now()<this.toastUntil&&!this.modal&&!(s.page==='prepare'&&this.librarySelection)&&!this.toastText.startsWith('新周已开始，')){
      if(s.page==='prepare'||s.page==='result'){
        const report=s.page==='result',y=h-this.viewport.bottom-(report?128:104),height=report?16:26;
        this.box(16,y,w-32,height,'#33291F',3);this.text(this.toastText.slice(0,26),w/2,y+height/2,report?10:Math.min(12,(w-40)/this.toastText.length),'#EED6AB',400,'center');
      }else if(s.page==='settings'){
        // Keep retries and switches reachable even on the shortest supported screens.
        const y=this.viewport.top+Math.ceil(49*Math.max(1,Math.min(1.2,w/375)))+1;
        this.box(16,y,w-32,26,COLORS.ink,4);
        this.text(this.toastText,w/2,y+13,Math.min(13,(w-44)/this.toastText.length),'#FFFFFF',400,'center');
        this.noticeBounds={x:16,y,w:w-32,h:26};
      }else{
        const y=s.page==='home'?this.viewport.top+102:h-this.viewport.bottom-58;
        const lines=this.lines(this.toastText,w-48,13);
        this.box(16,y,w-32,44,COLORS.ink,4);
        lines.slice(0,2).forEach((line,i)=>this.text(line,w/2,y+(lines.length===1?22:13+i*18),13,'#FFFFFF',400,'center'));
        // A visible message owns taps in its bounds, including overlays on a scrolling list.
        this.noticeBounds={x:16,y,w:w-32,h:44};
      }
    }
    if(s.busy&&s.page!=='settings'&&s.page!=='battle'){this.box(w-100,this.viewport.top+54,84,28,COLORS.surface,8);this.text('保存中…',w-58,this.viewport.top+68,12,COLORS.muted,400,'center');}
    const invitation=s.challengeInvitation;
    if(invitation&&!this.modal&&!s.busy&&!['battle','loading','recovery'].includes(s.page)){
      const challenge=parseInvitation(invitation);
      if(challenge){
        const daily='date' in challenge?challenge:null,fair='fair' in challenge&&challenge.fair;
        const score='score' in challenge?challenge.score:undefined,difficulty=AI_NAMES[challenge.difficulty];
        const info=[TOPOLOGY_NAMES[challenge.topology.template],`${challenge.durationMs/60000} 分钟`,difficulty+'电脑'].join(w<310?' ':' · ');
        const blocked=s.challengeBlocked?'请先处理当前对局、战报或战赏。':!s.profile?.tutorialFirstWins.includes('L01')?'请先完成首关练兵。':'';
        const target=score?`${w<310?'好友':'好友战绩 · '}${challengePlace(score.rank,score.won)}\n${score.camps} 城／${score.troops} 兵 · ${time(score.atMs)}\n先比名次，独胜优于并列，再比城数和兵力。若仍打平，双方都独胜才比用时。`:daily?`${daily.date} · ${DAILY_AFFIXES[daily.affix].name}\n北京时间当天有效。`:'好友邀你同图一战。';
        const rules=fair?'公平场固定基础策阵，无周加成。':'双方各自打电脑，各用自己的兵法。';
        const note=`${rules}${score?'战绩仅供参考。':''}${blocked}\n保留后可从首页继续，仅本次游戏有效。`;
        this.modal={title:fair?'公平挑战帖':daily?'每日挑战帖':'好友挑战帖',body:`${info}\n${target}\n${note}`,label:blocked?'保留挑战':'接受挑战',
          dismiss:()=>s.cancelChallenge(invitation),later:blocked?undefined:()=>s.keepChallenge(invitation),
          run:()=>void s.acceptChallenge(invitation)};
      }
    }
    if(this.modal!==this.shownModal){this.shownModal=this.modal;this.modalStarted=now;this.modalScroll=0;}
    if(this.modal){this.nightPanel=true;this.drawModal();}
    const modal=this.modal,choice=this.selectedChoice,campDetails=this.campDetailsOpen,selected=this.selected,prepareOptions=this.prepareOptionsOpen,aboutSection=this.aboutSection,manualChapter=this.manualChapter,manualStarted=this.manualStarted,resultDetails=this.resultDetailsOpen,cardRules=this.cardRulesOpen,pauseDetails=this.pauseDetailsOpen;
    this.regions=this.regions.map(r=>({...r,run:()=>{if(artRevision===(getArtRevision()+getFontRevision())&&context===this.inputContext()&&modal===this.modal&&choice===this.selectedChoice&&campDetails===this.campDetailsOpen&&selected===this.selected&&prepareOptions===this.prepareOptionsOpen&&aboutSection===this.aboutSection&&manualChapter===this.manualChapter&&manualStarted===this.manualStarted&&resultDetails===this.resultDetailsOpen&&cardRules===this.cardRulesOpen&&pauseDetails===this.pauseDetailsOpen)r.run();}}));
  }
  private openWeeklyHonors():void{
    const honors=this.session.profile?.weeklyHonors;if(!honors)return;
    const deadline=!honors.acknowledged&&honors.champions>=STARTER_WINS?'起步礼于'+this.expiry()+'。\n':'';
    this.modal={title:'周结算封赏',emphasis:`永久军功 +${honors.appliedMerit}`,body:deadline+weeklyHonorsBody(honors),
      label:honors.acknowledged?'知道了':'启程新周',cancelLabel:'稍后',run:()=>{
        void this.session.acknowledgeWeeklyHonors(honors.weekId).then(ok=>{
          const receipt=this.session.profile?.weeklyHonors;
          if(!ok||receipt?.weekId!==honors.weekId)return;
          this.session.weekNotice=false;
          if(!honors.acknowledged&&receipt.starterBonus){
            const card=CARDS[receipt.starterBonus];
            this.notify(`起步礼 · ${card.name} +1 层`);
          }
        });
      }};
  }
  private homeHeader():void{
    const s=this.session,p=s.profile!,{width:w,top}=this.viewport;
    const compact=w<340,side=compact?12:20;
    // Keep a full touch row around each slim face, below the platform's menu inset.
    const shortcut=(id:string,label:string,x:number,y:number,width:number,run:()=>void)=>{
      const pressed=this.gesture?.region?.id===id&&!this.gesture.drag;
      this.box(x,y+6,width,32,pressed?'#593C23F5':'#211810DC',4,pressed?'#E3BD78':'#BB945DAD');
      this.text(label,x+width/2,y+22,compact?12:14,UI.text.body,550,'center',true);
      this.regions.push({id,label,x,y,w:width,h:44,run});
    };
    this.text(GAME_TITLE,w/2,top+28,Math.min(38,(w-158)/GAME_TITLE.length),UI.text.title,600,'center',true);
    shortcut('settings','设置',w-side-52,top+6,52,()=>this.open('settings'));
    const rank=rankName(p.rankPoints),title=rank.split(' · ')[0]!;
    shortcut('mansion',title,side,top+6,compact?68:80,()=>this.open('ranks'));
    this.regions[this.regions.length-1]!.label=`主帅资料，${rank}`;
  }
  private homeInvite?:{code:string;campaign:ReturnType<typeof parseInvitation>};
  private homePreparation(y:number,code:string|null):string{
    const s=this.session,{width:w}=this.viewport,compact=w<340;
    const side=compact?16:24,width=w-side*2;
    // A saved invitation leads to its own preview. Never roll the player's random map here.
    if(code&&this.homeInvite?.code!==code)this.homeInvite={code,campaign:parseInvitation(code)};
    const invite=code?this.homeInvite?.campaign:null;
    const mode=invite?('date' in invite?'每日邀战':invite.fair?'公平邀战':'好友邀战'):s.challenge?.fair?'公平挑战':s.challenge?'同图挑战':s.mapMode==='daily'?'每日一图':s.mapMode==='random'?'随机生成':'主线战役';
    const title=mode+' · '+TOPOLOGY_NAMES[invite?.topology.template??s.selectedTemplate];
    const difficulty=AI_NAMES[invite?.difficulty??s.aiDifficulty];
    const summary=`${(invite?.durationMs??s.matchDuration)/60000} 分钟 · ${difficulty}电脑 · ${invite?'先布阵':'已配 '+s.strategyLoadout.length+' 策'}`;
    this.box(side,y,width,62,'#211810E6',4,'#B28B55BD');
    this.text(title,w/2,y+19,compact?16:18,UI.text.title,600,'center',true);
    this.text(summary,w/2,y+43,compact?12:14,UI.text.muted,400,'center');
    return invite?'原有配置':title+'，'+summary;
  }
  private homeNavigation(y:number,preparation:string):void{
    const s=this.session,p=s.profile!,{width:w,height:h}=this.viewport,c=this.ctx,art=this.strategyArt;
    const side=w<340?8:16,completed=LESSON_IDS.filter(id=>lessonWon(p,id)).length;
    const main=!!preparation&&s.primaryAction==='formal'&&s.mapMode==='preset';
    const items:{id:string;title:string;subtitle:string;icon:'nav-lessons'|'nav-library'|'nav-mansion';label?:string;run:()=>void}[]=[
      {id:'home-atlas',title:main?'更多':'战役',subtitle:main?'练兵与帮助':completed?'主线选关':`新兵演武 ${completed}/${LESSON_IDS.length}`,icon:'nav-lessons',run:()=>this.openAtlas(main?'more':'maps')},
    ];
    if(preparation){
      items.push({id:'home-prepare',title:main?'调整布阵':'布阵',subtitle:s.canContinueChallenge?'原有配置':s.mapMode==='daily'?'调整策阵':'换图调策',label:'布阵，'+preparation,icon:'nav-library',
        run:()=>{if(!s.challengeBlocked&&!s.rewardBusy)this.open('prepare');}});
      if(!s.challenge&&!s.canContinueChallenge&&s.mapMode!=='daily'){
        const earned=p.dailyChallenge?.date===s.today&&p.dailyChallenge.best.won;
        const daily=earned?'今日已独胜':`每日首胜 +${DAILY_FIRST_WIN_MERIT} 军功`;
        items.push({id:'home-daily',title:'挑战',subtitle:main?'残局与切磋':daily,
          label:'挑战，今日残局、每日一图、随机生成和好友切磋',icon:'nav-mansion',run:()=>this.openAtlas('challenges')});
      }
    }else{
      items.push({id:'library',title:'兵法图鉴',subtitle:`${SELECTABLE_ACTIVE_IDS.length} 策 · ${ALL_PASSIVE_IDS.length} 兵法`,icon:'nav-library',run:()=>this.open('library')});
    }
    const step=(w-2*side)/items.length;
    c.fillStyle='#17110EED';c.fillRect(0,y,w,h-y);
    art.line(side,y,w-side,y,'#C4A26A80');
    for(const [i,{id,title,subtitle,icon,label,run}]of items.entries()){
      const left=Math.round(side+step*i),cell=Math.round(side+step*(i+1))-left;
      const x=left+cell/2,pressed=this.gesture?.region?.id===id&&!this.gesture.drag;
      if(h-this.viewport.bottom-y<88){
        this.text(title,x,y+24,15,UI.text.body,600,'center',true);
        this.regions.push({id,label:label??title,x:left,y,w:cell,h:48,run});continue;
      }
      if(i)art.line(left,y+16,left,y+72,'#C4A26A44');
      if(pressed)this.box(left+4,y+4,cell-8,80,'#54381D91',4,'#C4A26A66');
      const hasIcon=drawArt(c,icon,x-16,y+7,32,32);
      this.text(title,x,y+(hasIcon?51:33),16,UI.text.body,600,'center',true);
      this.text(subtitle,x,y+(hasIcon?72:57),w<340?10:12,'#D6BC91',400,'center');
      this.regions.push({id,label:label??`${title}，${subtitle}`,x:left,y,w:cell,h:88,run});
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
    const action=s.primaryAction,guide=action==='lesson';
    const canPrepare=action==='formal'||action==='daily'||action==='friend'||action==='invitation';
    const invitation=action==='invitation'?s.deferredChallenge:null;
    const saved=p.activeMatch?.battle;
    const note=action==='resume'&&saved?`${saved.topology?TOPOLOGY_NAMES[saved.topology.template]:MAPS[saved.mapId].name} · 暂停于 ${time(saved.gameMs)}`:
      action==='expired'?'本局已超时，确认后才会结束':action==='reward'?'确认领取后，兵法才会生效':
      action==='report'&&p.choice?.state==='pending'?'本局还有战赏待领':'';
    const condensed=action==='formal'&&s.mapMode==='preset'&&!this.passiveReward&&h-top-bottom<500;
    const navY=h-bottom-(condensed?48:88),primaryY=navY-(condensed?60:70),mapY=primaryY-72;
    const noticeBottom=(canPrepare||guide?mapY:note?primaryY-44:primaryY)-10,noticeTop=top+(condensed?52:70),noticeWidth=Math.min(300,w-48),noticeX=(w-noticeWidth)/2;
    const first=this.startScroll(noticeTop,noticeBottom);let row=noticeTop-this.scroll;
    const honors=p.weeklyHonors;
    if(honors&&s.hasWeeklyActivity&&!honors.acknowledged&&(action!=='formal'||honors.champions>=STARTER_WINS)){
      const action=honors.champions>=STARTER_WINS?'起步礼待领':'查看详情';
      this.button('week-honors',`周封赏 · 军功 +${honors.appliedMerit} · ${action}`,noticeX,row,noticeWidth,48,()=>this.openWeeklyHonors());
      row+=58;
    }
    if(this.passiveReward){
      const reward=this.passiveReward,level=passiveLevel(p,reward.cardId);reward.started??=this.now;
      const rewardWidth=noticeWidth,lines=this.lines(`当前生效 ${level} 层`,rewardWidth-24,14),height=112+lines.length*21+(reward.cardId==='fortification'?22:0);
      this.box(noticeX,row,rewardWidth,height,'#211B16EF',4,'#96734588');passiveRewardSymbol(c,noticeX+24,row+26,15,reward.cardId,(this.now-reward.started)/250,p.settings.reducedMotion);
      this.text(CARDS[reward.cardId].name,noticeX+47,row+26,17,COLORS.ink,650);
      let yy=this.paragraph(`当前生效 ${level} 层`,noticeX+12,row+59,rewardWidth-24,14,COLORS.player,21);
      const label=PASSIVE_LABEL[reward.cardId];
      yy=this.paragraph(`当前${label}${isRankedPassive(reward.cardId)?'':'加成'} +${passivePercent(reward.cardId,level)}%`,noticeX+12,yy+4,rewardWidth-24,12,COLORS.player,20);
      if(reward.cardId==='fortification'){
        const owner={...CURRENT_RULES,passives:p.passiveLevels},capacity=campCapacity({tier:1},owner);
        const increased=capacity>campCapacity({tier:1},{...owner,passives:{...p.passiveLevels,fortification:reward.before}});
        const gain=increased||level>FORTIFICATION_MAX_LAYERS?`当前一级容量 ${capacity}`:passiveRewardPreview('fortification',reward.before,level).bonus;
        this.paragraph(gain,noticeX+12,yy+3,rewardWidth-24,12,COLORS.ink,20);
      }
      this.textButton('dismiss-reward','收起',noticeX+rewardWidth-62,row,60,44,()=>{this.passiveReward=null;this.scroll=0;this.detailRevision++;});
      row+=height+12;
      const banner=BANNERS.find(b=>b.id===reward.cardId);
      if(banner&&p.cosmetics?.lifetimePassives?.[reward.cardId]===BANNER_CLAIMS){
        this.button('reward-banner',banner.name+' · 查看军旗',noticeX,row,noticeWidth,46,()=>this.openWardrobe('banner'),'secondary');row+=58;
      }
    }
    this.endScroll(first,noticeTop,noticeBottom,row+12);
    if(action==='formal'&&s.mapMode==='preset'&&!this.passiveReward){
      this.conquestHome(primaryY,navY,row+12+this.scroll);
      this.nightPanel=false;
      return true;
    }
    const side=w<340?16:24;
    const preparation=canPrepare?this.homePreparation(mapY,invitation):'';
    if(note){
      this.box(side,primaryY-44,w-side*2,36,'#211810E6',4,'#B28B55BD');
      this.text(note,w/2,primaryY-26,w<340?13:15,UI.text.body,500,'center');
    }
    if(guide){
      const wash=c.createLinearGradient(0,mapY-10,0,primaryY);
      wash.addColorStop(0,'#150C0600');wash.addColorStop(.3,'#1E110CCF');wash.addColorStop(.75,'#1E110CDB');wash.addColorStop(1,'#150C0600');
      c.fillStyle=wash;c.fillRect(0,mapY-10,w,82);
      this.text(`夺下蓝城，解锁四方对战`,w/2,mapY+18,w<340?15:18,UI.text.title,600,'center',true);
      this.text('红城拖向邻城，松手出兵',w/2,mapY+45,w<310?13:15,UI.text.body,450,'center');
    }
    this.button('primary',HOME_ACTION[action],side,primaryY,w-side*2,56,()=>{
      if(action!==s.primaryAction||s.challengeInvitation||invitation&&invitation!==s.deferredChallenge)return;
      if(action==='expired')this.confirmForfeit();
      else s.primary();
    },'primary');
    this.homeNavigation(navY,preparation);
    this.nightPanel=false;
    return true;
  }
  private conquestHome(primaryY:number,navY:number,noticesEnd:number):void{
    const s=this.session,p=s.profile!,{width:w,top}=this.viewport;
    const progress=conquestProgress(p),side=w<340?12:20,width=w-2*side;
    const stages=this.atlasStages(),key=s.selectedTemplate,current=stages.find(item=>item.id===key)!;
    const pick=progress.complete&&!s.mapTemplate;
    const subtitle=progress.complete?'六境皆定':progress.finished?'主线已走完':'天下舆图';
    const room=primaryY-top,detailH=room<305?58:room<330?80:room<430?94:120;
    const detailY=primaryY-detailH-8;
    const headerY=noticesEnd;
    const routeY=Math.max(top+84,headerY+30);
    const rowHeight=Math.max(76,Math.min(135,Math.floor((detailY-routeY-22)/2)));
    const compact=detailY-routeY<174;
    const mapTop=compact?Math.max(top+54,noticesEnd-12):routeY;
    if(!compact){
      this.box(side,mapTop-30,width,30,'#20160FE6',3);
      this.text(subtitle,side+10,mapTop-15,15,UI.text.title,600,'left',true);
      this.text(`已征服 ${progress.cleared}/${MAIN_ROUTE.length}`,w-side-10,mapTop-15,14,UI.text.gold,550,'right');
    }
    const route=drawAtlasRoute(this.ctx,stages,pick?'':key,side,mapTop,width,compact?Math.floor((detailY-mapTop-16)/2):rowHeight);
    for(const {stage:item,x,y,w:rw,h} of route.targets){
      this.routeLabel(item,item===current&&!pick,x,y,rw,h);
      const selected=MAIN_ROUTE.find(t=>t===item.id);
      if(!selected)continue;
      const label=[item.title,item.status,item.goal,item.record];
      if(!item.steps.length)label.push('试试 · '+item.tip);
      this.regions.push({id:'home-'+item.id,label:label.join('，'),x,y,w:rw,h,run:()=>{
        if(s.challengeBlocked||s.primaryAction!=='formal')return;
        if(item.steps.length){
          this.modal={title:item.title+' · 未解锁',body:[STAGE_GUIDE[selected].tease,...item.steps].join('\n'),single:true,label:'返回舆图',run:()=>{}};
        }else if(s.selectMap(selected,'preset')){
          s.mapTemplate=selected;
          this.detailRevision++;
        }
      }});
    }
    drawWarmCard(this.ctx,side,detailY,width,detailH);
    const label=compact?`${pick?'六境皆定':current.title} · 已征服 ${progress.cleared}/${MAIN_ROUTE.length}`:pick?'选择任一战役再战':current.chapter+' · '+current.title;
    this.text(label,w/2,detailY+(detailH>=94?23:17),w<340?16:19,UI.text.title,650,'center',true);
    const goal=pick?'点选上方战役，重返战场':progress.finished&&!p.conquest?.best[key]?.won?'补征本关 · 派兵独胜':current.goal;
    this.text(goal,w/2,detailY+(detailH>=94?49:41),w<340?13:15,UI.text.gold,600,'center');
    if(detailH>60&&!pick)this.text('试试 · '+current.tip,w/2,detailY+(detailH>=94?74:63),w<340?12:14,UI.text.body,450,'center');
    if(detailH>100&&!pick)this.text(current.record,w/2,detailY+99,13,UI.text.muted,400,'center');
    this.button('primary',pick?'挑选战役再战':'进军'+current.title,side,primaryY,width,56,()=>{
      if(s.primaryAction!=='formal'||s.challengeInvitation||s.selectedTemplate!==key)return;
      if(pick)this.openAtlas();else s.primary();
    },'primary');
    this.homeNavigation(navY,current.title+'，'+AI_NAMES[s.aiDifficulty]+'电脑');
  }
  private home():void{this.paintedHome();}
  private rewardPrompt(placement:AdPlacement):void{
    const s=this.session;if(!s.rewardsEnabled||s.rewardBusy)return;
    const refresh=placement==='choice-reroll';
    this.modal={title:s.rewardDemo?'激励演示':'观看激励',body:refresh
      ?`${s.rewardDemo?'演示模式，不播放真实广告。':''}完成后换一批兵法，本场仅限一次。取消会保留原候选。`
      :s.rewardDemo?'当前为演示模式，不播放真实广告。完成后仅增加军功或换地图，不增加战斗属性。':'完整观看后领取额外军功或换地图；未完成不发放。不会增加战斗属性。',label:s.rewardDemo?'完成演示':'开始观看',run:()=>void s.watchReward(placement)};
  }
  private openWardrobe(kind:AppearanceKind):void{
    const s=this.session;
    if(s.busy||s.rewardBusy)return;
    if(s.page!=='ranks')this.open('ranks');
    this.profileTab='appearance';this.rankRulesOpen=false;this.appearanceKind=kind;this.scroll=0;
  }
  private ranks():void{
    const s=this.session,{width:w,height:h,bottom}=this.viewport;
    const top=this.header('主帅资料',()=>{s.page=s.returnPage;})-12,edge=h-bottom;
    const width=(w-52)/PROFILE_TABS.length;
    for(const [i,[key,label]] of PROFILE_TABS.entries()){
      this.manualTab('profile-'+key,label,20+i*(width+6),top,width,this.profileTab===key,()=>{
        this.profileTab=key;this.rankRulesOpen=false;this.scroll=0;
      });
    }
    let start=top+54;
    if(this.profileTab==='appearance'){
      const width=(w-52)/APPEARANCE_TABS.length;
      for(const [i,[kind,label]] of APPEARANCE_TABS.entries()){
        this.manualTab('appearance-'+kind,label,20+i*(width+6),start,width,this.appearanceKind===kind,()=>this.openWardrobe(kind));
      }
      start+=54;
    }
    const first=this.startScroll(start,edge),row=start-this.scroll;
    const end=this.profileTab==='appearance'?this.wardrobe(row):
      this.profileTab==='chronicle'?this.chronicle(row):this.career(row);
    this.endScroll(first,start,edge,end+12);
  }
  private chronicle(row:number):number{
    const p=this.session.profile!,w=this.viewport.width,right=w-34;
    const earned=CHRONICLE_IDS.filter(id=>p.highlightCounts[id]>0).length;
    this.text('生涯高光',22,row+17,18,UI.text.title,600,'left',true);
    this.text(`已获 ${earned} / ${CHRONICLE_IDS.length}`,w-22,row+17,15,UI.text.gold,600,'right');
    this.text('正式局自然结束，按下列顺序只记一项',22,row+45,13,UI.text.muted);
    row+=66;
    for(const id of CHRONICLE_IDS){
      const n=p.highlightCounts[id],at=p.firstHighlightAt?.[id],[rarity,condition]=CHRONICLE[id];
      const lines=this.lines(condition,w-68,13),stack=w<300&&n>=1e12;
      const height=44+lines.length*20+(n?24:0)+(stack?20:0);
      drawWarmCard(this.ctx,20,row,w-40,height,!!n);
      this.text(HIGHLIGHTS[id],34,row+22,w<340?14:17,n?UI.paper.ink:UI.text.title,600,'left',true);
      this.text(n?rarity:rarity+'｜未获',right,row+22,w<340?12:13,n?UI.paper.seal:UI.text.gold,600,'right');
      for(const [i,line] of lines.entries())this.text(line,34,row+46+i*20,13,n?UI.paper.note:UI.text.body);
      if(n){
        this.text(at===undefined?'首次日期未记录':`首次 ${beijingDateAt(at)}`,34,row+height-(stack?39:19),12,UI.paper.note);
        this.text(`${n} 次`,right,row+height-19,12,UI.paper.seal,600,'right');
      }
      row+=9+height;
    }
    this.text('策略组合',22,row+20,18,UI.text.title,600,'left',true);
    this.text('不计入高光',w-22,row+20,13,UI.text.muted,400,'right');
    row+=44;
    const last=p.latestResult,combos=last?.settlementKind==='natural'?last.review?.combos:undefined;
    for(const [id,[title,detail]] of Object.entries(COMBOS)){
      this.text(title,32,row+16,16,UI.text.gold,600,'left',true);
      if(combos?.some(c=>c.id===id))this.text('上局达成',right,row+16,13,UI.text.gold,500,'right');
      this.text(detail,32,row+40,13,UI.text.body);
      row+=62;
    }
    return row;
  }
  private rankSummary(row:number):number{
    const points=this.session.profile!.rankPoints,{width:w}=this.viewport;
    const rank=rankProgress(points),wide=w>=340,title=rankName(points);
    drawWarmCard(this.ctx,20,row,w-40,142);
    const long=title.length>10&&this.lines(title,w-(wide?142:124),wide?23:18,true).length>1;
    if(!long)drawArt(this.ctx,'nav-mansion',32,row+10,wide?68:52,60);
    const x=long?w/2:wide?110:92,align=long?'center':'left';
    this.text(title,x,row+28,long?14:wide?23:18,UI.text.title,650,align,true);
    this.text(`军功 ${points}`,x,row+56,wide?17:14,UI.text.gold,600,align);
    meritRuler(this.ctx,34,row+78,w-68,rank.earned/MERIT_PER_LEVEL);
    this.text(rank.remaining===null?'已达最高小级':`下一级还需 ${rank.remaining} 军功`,34,row+113,13,UI.text.muted);
    this.text(`${rank.earned} / ${MERIT_PER_LEVEL}`,w-34,row+113,13,UI.text.gold,600,'right');
    return row+154;
  }
  private rankSheet(row:number):number{
    const {width:w}=this.viewport,points=this.session.profile!.rankPoints,{current,next}=rankProgress(points);
    const goal=next?`晋升${next.name}还需 ${next.points-points} 军功`:`已达最高军衔 · ${current.name}`;
    this.text(goal,w/2,row+18,w<340?16:19,UI.text.gold,650,'center',true);
    this.text(`每 ${MERIT_PER_LEVEL} 军功升一级 · 军衔不影响战力`,w/2,row+46,13,UI.text.body,400,'center');
    row+=70;
    drawWarmCard(this.ctx,20,row,w-40,RANKS.length*43+16,true);
    row+=8;
    for(const rank of RANKS){
      const active=rank===current,color=active?UI.paper.seal:UI.paper.ink;
      if(active)this.box(29,row,w-58,43,'#AC6D3430',2,'#A36D39');
      this.text(rank.name,38,row+22,16,color,600,'left',true);
      this.text(rank.points?`${rank.points} 军功`:'起始',w/2+12,row+22,13,color,500,'center');
      this.text(active?'当前':rank===next?'下一衔':rank.points<points?'已达':'',w-38,row+22,13,color,600,'right');
      row+=43;
    }
    return row+8;
  }
  private career(row:number):number{
    const s=this.session,p=s.profile!,c=p.cosmetics,w=this.viewport.width,score=s.leaderboard.read(p);
    row=this.rankSummary(row);
    this.textButton('profile-rank',this.rankRulesOpen?'收起军衔门槛 ▴':'查看军衔门槛 ▾',20,row,w-40,44,()=>{
      this.rankRulesOpen=!this.rankRulesOpen;this.scroll=0;
    });
    row+=50;
    if(this.rankRulesOpen)row=this.rankSheet(row)+12;
    const stats=[['历史最高',p.highestRankPoints],['累计独胜',knownWins(p)],['本周独胜',score.wins],['出兵完赛',p.formalCompleted]] as const;
    drawWarmCard(this.ctx,20,row,w-40,stats.length*30+20,true);row+=10;
    for(const [label,value]of stats){
      this.text(label,35,row+15,14,UI.paper.note);
      this.text(String(value),w-35,row+15,15,UI.paper.ink,600,'right');row+=30;
    }
    row+=22;
    const half=(w-48)/2;
    if(p.latestResult||p.weeklyHonors){
      if(p.latestResult)this.button('home-result','上局战报',20,row,p.weeklyHonors?half:w-40,44,()=>{s.page='result';});
      if(p.weeklyHonors)this.button('week-honors','周结算封赏',p.latestResult?28+half:20,row,p.latestResult?half:w-40,44,()=>this.openWeeklyHonors());
      row+=54;
    }
    if(p.leaderboard.optedIn){
      const retry=p.leaderboard.syncStatus==='error'&&!!s.leaderboard.report;
      const hint=s.leaderboard.report?score.hint:'当前设备无法同步，战绩保存在本机';
      row=this.paragraph(hint+'。成绩同步不能恢复存档。',24,row+10,w-48,13,UI.text.muted,19)+6;
      this.button('leaderboard-sync','关闭同步',20,row,retry?half:w-40,44,()=>void s.setLeaderboardSync(false),'secondary');
      if(retry)this.button('leaderboard-retry','重试',28+half,row,half,44,()=>s.refreshLeaderboard(),'primary');
      row+=56;
    }
    this.text('当前外观',22,row+19,18,UI.text.title,600,'left',true);row+=40;
    if(s.match)row=this.paragraph('本局进行中，结束后可更换外观。',24,row+8,w-48,13,UI.text.gold,20)+6;
    const equipped={
      title:TITLES.find(item=>item.id===c.title)!,
      banner:BANNERS.find(item=>item.id===(c.banner??'plain'))!,
      skin:SKINS.find(item=>item.id===c.skin)!,
    };
    for(const [kind,label]of APPEARANCE_TABS){
      const name=equipped[kind].name;
      this.box(20,row,w-40,50,'#2D241DEB',4,'#766044');
      this.text(label,35,row+25,14,UI.text.muted);
      this.text(name,w-57,row+25,16,UI.text.gold,600,'right',true);
      this.text('›',w-36,row+25,20,UI.text.body,500,'right');
      this.regions.push({id:'current-'+kind,label:`${label}，已装备${name}，查看外观`,x:20,y:row,w:w-40,h:50,run:()=>this.openWardrobe(kind)});
      row+=56;
    }
    return row;
  }
  private wardrobe(row:number):number{
    const s=this.session,p=s.profile!,c=p.cosmetics,w=this.viewport.width,kind=this.appearanceKind;
    const wins=knownWins(p),narrow=w<340;
    const items=kind==='title'?TITLES:kind==='banner'?BANNERS:SKINS;
    const category=kind==='title'?'主帅名帖':kind==='banner'?'行军战旗':'军阵外观';
    const equipped=c[kind]??'plain';
    this.text(category,22,row+18,17,UI.text.title,600,'left',true);
    this.text(`已装备 · ${items.find(item=>item.id===equipped)!.name}`,w-22,row+18,13,UI.text.gold,500,'right');
    row+=40;
    if(s.match)row=this.paragraph('本局进行中，结束后可更换外观。',24,row+6,w-48,13,UI.text.gold,20)+8;
    for(const item of items){
      const selected=item.id===equipped,skin='detail' in item,title=!skin&&'merit' in item;
      const open=skin?c.unlockedSkins.includes(item.id):'merit' in item?c.unlockedTitles.includes(item.id):bannerOpen(c,item.id);
      const hint='merit' in item?item.merit?
        `最高军功 ${Math.min(p.highestRankPoints,item.merit)} / ${item.merit} 或独胜 ${Math.min(wins,item.wins)} / ${item.wins}`:'初始解锁':
        item.id==='plain'?'初始解锁':`累计领取${CARDS[item.id].short} ${Math.min(BANNER_CLAIMS,c.lifetimePassives?.[item.id]??0)} / ${BANNER_CLAIMS}`;
      const height=skin?111:86;
      this.box(20,row,w-40,height,selected?'#51371EF5':'#281F19F0',4,selected?'#D6A65B':'#71543B');
      if(skin){
        marchingSoldier(this.ctx,56,row+36,'cavalry','P',1.25);
        drawCosmeticTrail(this.ctx,56,row+36,0,item.id,this.now,p.settings.reducedMotion);
      }else if(!('merit' in item)){
        // Reserve this slot for assets/art/banner-{farming,logistics,fortification}.png.
        // Until then show the source card for each unlock.
        drawArt(this.ctx,item.id==='plain'?'nav-mansion':`card-${item.id}`,30,row+6,44,40);
      }
      this.text(item.name,title?34:81,row+27,narrow?15:18,title?item.color:UI.text.title,650,'left',true);
      this.text(hint,34,row+65,narrow?12:14,UI.text.muted);
      if(skin)this.text(item.detail,34,row+89,13,item.color);
      const state=selected?'已装备':!open?'未解锁':s.match?'战后换':'装备';
      const id=kind+'-'+item.id;
      this.button(id,state,w-101,row+5,70,44,()=>{
        if(selected||s.busy)return;
        if(!open){this.notify(hint);return;}
        if(s.match){this.notify('对局结束后可更换外观');return;}
        void s.equipCosmetic(kind,item.id);
      },selected?'selected':open&&!s.match?'primary':'quiet');
      const button=this.regions[this.regions.length-1];
      if(button?.id===id)button.label=`${item.name}，${state}，${hint}`;
      row+=height+10;
    }
    return this.paragraph(kind==='banner'?'领取次数跨周累计，军旗永久保留。':'历史最高军功或累计独胜，满足一项即可解锁。',24,row+10,w-48,13,UI.text.muted,21);
  }
  private drawMapTerrain(b:Battle,point:(p:Point)=>Point,k:number,width:number,height:number,fieldHeight=height){
    const map=battleMap(b),centers=b.camps.map(point);
    const edges=map.roads;
    const routes=edges.flatMap(([a,z])=>{
      const from=centers[b.camps.findIndex(c=>c.id===a)],to=centers[b.camps.findIndex(c=>c.id===z)];
      return from&&to?[{from,to}]:[];
    });
    const landforms=battlefieldLandforms(width,fieldHeight,centers,routes,b.mapId,map.river?{river:map.river.map(point),scale:k,ford:b.topology?.version===7?edges.findIndex(([a,z])=>roadKind(b.topology,a,z)==='ford'):undefined}:undefined);
    const painted=drawTerrain(this.ctx,width,height,centers,b.mapId,routes,true);
    if(landforms){
      this.ctx.save();this.ctx.beginPath();this.ctx.rect(0,0,width,fieldHeight);this.ctx.clip();
      drawBattlefieldLandforms(this.ctx,landforms,painted);this.ctx.restore();
    }
    return {map,landforms,edges};
  }
  private miniature(b:Battle,y:number,height:number,puzzle=false):void{
    const ctx=this.ctx,width=this.viewport.width-40;
    // Fit the occupied part of the board uniformly. Keep the road and river planners
    // in world units so their minimum pixel clearances never erase short links.
    const grid=fieldGrid(b),sites=grid?b.camps.map(c=>grid(c.x,c.y)):b.camps;
    const xs=sites.map(c=>c.x),ys=sites.map(c=>c.y);
    const left=Math.min(...xs),right=Math.max(...xs),top=Math.min(...ys),bottom=Math.max(...ys);
    const k=Math.min(1,(width-76)/(right-left),(height-30)/(bottom-top+86));
    const dx=(width/k-left-right)/2,dy=(height/k-top-bottom)/2-(spacedSites(b.topology)?4/k:0);
    const point=(p:Point)=>{
      const site=grid?grid(p.x,p.y):p;
      return {x:dx+site.x,y:dy+site.y};
    };
    ctx.save();ctx.translate(20,y);rounded(ctx,0,0,width,height,6);ctx.clip();
    ctx.save();ctx.scale(k,k);
    const {landforms}=this.drawMapTerrain(b,point,1,width/k,height/k);
    drawSampleGround(ctx,b,point,1);
    drawRoads(ctx,b,point,null);
    if(landforms)drawBattlefieldBridges(ctx,landforms,undefined,this.pixelRatio*k);
    for(const camp of b.camps){
      const p=point(camp),scale=spacedSites(b.topology)?this.fieldScale(camp,1):1.2;
      drawCampGlow(ctx,p,camp.tier,camp.owner,b.gameMs,true);
      drawFieldCity(ctx,p.x,p.y+CITY_FEET_Y-22*scale,28*scale,camp,!!b.tuningVersion,b.gameMs,true);
    }
    ctx.restore();
    // Keep the shallow crossing legible outside the miniature's scale transform.
    if(landforms.ford)this.fieldText('浅滩',landforms.ford.x*k,landforms.ford.y*k,10,'#FFE9AA');
    for(const camp of b.camps){
      const pos=point(camp),x=pos.x*k,cy=pos.y*k,scale=Math.max(.67,Math.min(.9,k));
      const badge={x,y:cy+CITY_FEET_Y*k+23*scale,width:36*scale,scale};
      if(landforms.ford||((b.topology?.version===8||b.mapId==='A05')&&k<.5)){badge.x+=14;badge.y=cy+9;}
      drawCityPlaque(ctx,badge,camp,campCapacity(camp,factionOf(b,camp.owner)),b.gameMs,true,false,false);
      if(puzzle)continue;
      const name=this.campName(camp);
      const ability=camp.ability?CITY_ABILITIES[camp.ability]:null;
      const depot=depotName(camp);
      if(camp.id===GATE_ID)this.fieldText('虎牢关',x,cy-39*k-10,11,'#FFE9AA');
      if(depot)this.fieldText(depot,x+(camp.x<180?-27:27),cy,11,'#FFE9AA');
      const label=name+(ability?' · '+(depot||ability.name):'');
      this.regions.push({id:'preview-'+camp.id,label:`${label}，驻军 ${camp.garrison}`,x:20+x-22,y:y+cy-19,w:44,h:44,run:()=>{
        if(this.session.formalPreview!==b)return;
        const base=b.camps.find(c=>c.owner==='P')!;
        const adjacent=neighbors(b,base.id);
        const target=b.camps.filter(c=>!c.owner&&adjacent.includes(c.id)).sort((a,b)=>a.garrison-b.garrison)[0];
        const guide=camp===base&&!this.session.challenge?stageGuide(b):undefined;
        const opening=guide?'只能向相邻城派兵。\n'+(this.viewport.width<340?guide.first.replace('，','，\n'):guide.first)+'。\n'+guide.alternative+'。':
          camp===base&&b.topology?.version===8?linkedCampNote:
          camp.id===GATE_ID?(equippedOrders(b,factionOf(b,'P')!).includes('feint')?'关楼产兵慢。火攻压制木垒，铁卫仍有减伤。':'关楼有木垒，铁卫能减伤。可从两翼绕行。'):
          linkedShips(camp.id).length?`初次着火后 ${SPREAD.delayMs/1000} 秒，同军邻船燃烧 ${SPREAD.durationMs/1000} 秒。抢船可断火。`:
          camp===base?target?`可先争夺相邻的 ${target.garrison} 兵中立城，注意留守。`:'先沿路向相邻城池出兵。':
          !adjacent.includes(camp.id)?'与主城不相邻，先沿路占下中间的城。':
          camp.garrison>=Math.floor(base.garrison/2)?'开局一次派兵不占人数优势，可等兵力充足再出发。':'与主城相邻，可以尝试先攻这里。';
        this.modal={title:label,emphasis:`${camp.owner?factionName(camp.owner):'中立'} · ${camp.garrison} 兵`,body:`${cityEffect(b,camp,true)}\n${opening}`,label:'返回布阵',single:true,run:()=>{}};
      }});
    }
    ctx.lineWidth=6;ctx.strokeStyle='#17100B60';rounded(ctx,4,4,width-8,height-8,3);ctx.stroke();
    ctx.lineWidth=2;ctx.strokeStyle='#604926';rounded(ctx,1,1,width-2,height-2,5);ctx.stroke();ctx.restore();
  }
  private routeLabel(item:AtlasStage,active:boolean,x:number,y:number,w:number,h:number):void{
    const ink=active?UI.paper.ink:UI.text.title;
    const accent=active?UI.paper.seal:item.status==='未解锁'?UI.text.muted:UI.text.gold;
    this.text(item.title,x+w/2,y+h-31,this.viewport.width<350?14:16,ink,650,'center',true);
    this.text(item.status,x+w/2,y+h-14,12,accent,550,'center');
  }
  private openAtlas(section:'maps'|'more'|'challenges'='maps'):void{
    const s=this.session;
    if(s.busy||s.rewardBusy)return;
    this.atlasSection=section;
    s.lessonsExpanded=s.challengeBlocked;
    this.open('atlas');
  }
  protected atlasStages():AtlasStage[]{
    const s=this.session,p=s.profile!,opened=openStages(p);
    return MAIN_ROUTE.map((key,index)=>{
      const title=TOPOLOGY_NAMES[key],best=p.conquest?.best[key];
      const {chapter,tags,first:tip,art,prize}=STAGE_GUIDE[key],next=MAIN_ROUTE[index+1];
      const goal=STAGE_GOALS[key]+(next&&lockReason(p,next)?`，开启${TOPOLOGY_NAMES[next]}`:'');
      const steps=MAIN_ROUTE.slice(opened,index+1).map(stage=>lockReason(p,stage)!);
      const status=steps.length?'未解锁':best?.won?'已征服':'已解锁';
      const record=best?`最佳 · ${best.won?'独胜':best.rank===1?'并列第一':`第 ${best.rank} 名`} · ${best.camps} 城 ${count(best.troops)} 兵 · ${time(best.atMs)}`:'最佳 · 暂无战绩';
      const owned=prize.id==='firelord'||prize.id==='tiger'?p.cosmetics.unlockedTitles.includes(prize.id):p.cosmetics.unlockedSkins.includes(prize.id);
      const reward=owned?`独胜军功 +${TIERED_MERIT.champion}`:`累计 ${prize.wins} 冠得「${prize.name}」`;
      const target=steps.length?MAIN_ROUTE[opened-1]:key;
      const action=!target?'去新兵演武':steps.length?`先去${TOPOLOGY_NAMES[target]}`:`布阵 · ${title}`;
      return {id:key,title,status,chapter,tags,tip,goal,art,record,reward,steps,action,run:()=>{
        if(!target){s.lessonsExpanded=true;this.scroll=0;}
        else if(s.selectMap(target,'preset'))s.page='prepare';
      }};
    });
  }
  private atlas():void{
    const s=this.session,p=s.profile!,{width:w,height:h,bottom}=this.viewport,c=this.ctx;
    drawDeskScene(c,w,h,'war-table','#1D1009A8');
    const more=this.atlasSection==='more',challenges=this.atlasSection==='challenges';
    const top=this.header(challenges?'挑战':more?'更多':'征战舆图',()=>{s.page=s.returnPage;})-10,edge=h-bottom;
    const small=w<350,left=small?12:18,right=w-left,width=w-2*left,x=left+14,end=right-14;
    const stages=this.atlasStages(),total=stages.length,opened=openStages(p);
    const first=this.startScroll(top,edge);
    let y=top-this.scroll;
    const cleared=MAIN_ROUTE.filter(key=>p.conquest?.best[key]?.won).length;
    const completed=LESSON_IDS.filter(id=>lessonWon(p,id)).length;
    const available=()=>!s.challengeBlocked&&!s.rewardBusy;
    const entry=(id:string,label:string,height:number,run:()=>void)=>{
      this.regions.push({id,label,x:left,y,w:width,h:height,run:()=>{if(available())run();}});
      y+=height+8;
    };
    if(!challenges){
      if(more){
        this.button('more-help','帮助与图鉴',left,y,width,46,()=>this.showHelp(0));
        y+=58;
      }else{
        this.text('主线舆图',left+2,y+14,17,UI.text.title,650,'left',true);
        this.text(`已解锁 ${opened}/${total}    已征服 ${cleared}/${total}`,right-2,y+14,13,UI.text.gold,500,'right');
        y+=34;
      }
      drawWarmCard(c,left,y,width,66,!opened);
      const lessonHint=!opened?'首课夺城，开启逐鹿中原':completed===LESSON_IDS.length?'四课已通关，可随时重温':`推荐第 ${completed+1} 课 · ${MAPS[LESSON_IDS[completed]!].name}`;
      this.text('序幕 · 新兵演武',x,y+21,17,opened?UI.text.title:UI.paper.ink,600,'left',true);
      this.text(`${completed}/${LESSON_IDS.length} 课 ${s.lessonsExpanded?'▴':'▾'}`,end,y+21,14,opened?UI.text.gold:UI.paper.seal,600,'right');
      this.text(lessonHint,x,y+46,13,opened?UI.text.muted:UI.paper.note);
      this.regions.push({id:'atlas-lessons',label:`新兵演武，已过 ${completed} 课，${lessonHint}`,x:left,y,w:width,h:66,run:()=>{s.lessonsExpanded=!s.lessonsExpanded;this.scroll=0;}});
      y+=74;
      if(s.lessonsExpanded)y=this.lessonRows(y);
      if(!available()){
        y=this.paragraph('这次练兵没有奖励，原对局和待领奖励会保留。',x,y+16,width-28,14,UI.text.body,22)+24;
        this.endScroll(first,top,edge,y);return;
      }
      if(more){this.endScroll(first,top,edge,y);return;}
      const preferred=!s.challenge&&s.mapMode==='preset'?s.selectedTemplate:MAIN_ROUTE[opened-1];
      const stage=stages.find(item=>item.id===(this.atlasSelection??preferred))??stages[0]!;
      const route=drawAtlasRoute(c,stages,stage.id,left,y,width);
      const detailTop=y+route.height+8;
      const detailHeight=(item:AtlasStage)=>142+item.steps.length*20;
      const actionGap=6,actionH=48;
      for(const {stage:item,x:rx,y:ry,w:rw,h:rh} of route.targets){
        const active=item===stage,ink=active?UI.paper.ink:UI.text.title;
        const accent=active?UI.paper.seal:item.status==='未解锁'?UI.text.muted:UI.text.gold;
        if(route.painted||rw<width){
          this.routeLabel(item,active,rx,ry,rw,rh);
        }else{
          this.text(`${item.chapter} · ${item.title}`,x,ry+rh/2,16,ink,650,'left',true);
          this.text(item.status,end,ry+rh/2,13,accent,550,'right');
        }
        const label=[item.title,item.status,...(active?['已选',item.tags,item.tip,item.goal,item.record,item.reward,...item.steps]:[])].join('，');
        this.regions.push({id:'atlas-'+item.id,label,x:rx,y:ry,w:rw,h:rh,run:()=>{
          if(!available())return;
          this.atlasSelection=item.id;
          const overflow=detailTop+detailHeight(item)+actionGap+actionH+6-edge;
          if(overflow>0)this.scroll+=Math.min(overflow,detailTop-top);
        }});
      }
      y=detailTop;
      const detailH=detailHeight(stage);
      drawWarmCard(c,left,y,width,detailH,true);
      const heading=[stage.chapter,stage.title].join(w<380?' ':' · ');
      this.text(heading,x,y+23,w<310?14:w<380?16:19,UI.paper.ink,650,'left',true);
      this.text(stage.tags,end,y+23,small?11:13,UI.paper.seal,600,'right');
      this.text(stage.tip,x,y+48,small?13:14,UI.paper.note);
      this.strategyArt.line(x,y+64,end,y+64,'#784C3266');
      this.text('目标 · '+stage.goal,x,y+81,small?12:14,UI.paper.ink,600);
      this.text(stage.record,x,y+102,small?12:13,UI.paper.note);
      this.text(stage.reward,x,y+122,13,UI.paper.seal,550);
      for(const [i,step] of stage.steps.entries()){
        this.text(`解锁 ${i+1} · ${step}`,x,y+142+i*20,small?12:13,UI.paper.seal,550);
      }
      y+=detailH+actionGap;
      this.button('atlas-prepare',stage.action,left,y,width,actionH,()=>{if(available())stage.run();},'primary');
      y+=actionH+10;
      if(opened){
        this.endScroll(first,top,edge,y);return;
      }
    }
    this.text('拓展挑战',left+2,y+15,17,UI.text.title,650,'left',true);
    this.text(opened?'战绩不计入主线':'首课通关后解锁',right-2,y+15,13,UI.text.muted,500,'right');
    y+=35;
    drawWarmCard(c,left,y,width,58);
    this.text('今日残局',x,y+18,16,UI.text.title,600,'left',true);
    this.text(opened?'查看题面 ›':'未解锁',end,y+18,13,UI.text.gold,550,'right');
    this.text('限时破局 · 不限次数',x,y+40,13,UI.text.muted);
    entry('atlas-puzzle','今日残局，限时破局，不限次数',58,()=>{
      if(!opened)this.notify('请先通关新兵演武第 1 课');else s.openPuzzle();
    });
    const won=p.dailyChallenge?.date===s.today&&p.dailyChallenge.best.won;
    for(const daily of [false,true]){
      const name=daily?'每日一图':'随机生成';
      const desc=daily?(won?'今日已独胜 · 挑战新纪录':`每日换图 · 首胜军功 +${DAILY_FIRST_WIN_MERIT}`):WIND_NAMES;
      drawWarmCard(c,left,y,width,58);
      this.text(name,x,y+18,16,UI.text.title,600,'left',true);
      this.text(!opened?'未解锁':daily?'今日挑战 ›':`${MAP_THEMES.length} 种风向 ›`,end,y+18,13,UI.text.gold,550,'right');
      this.text(desc,x,y+40,small?11:13,UI.text.muted);
      entry(daily?'atlas-daily':'atlas-random',`${name}，${desc}，${opened?'去布阵':'首课通关后解锁'}`,58,()=>{
        if(!opened){this.notify('请先通关新兵演武第 1 课');return;}
        this.fromChallenges=challenges;
        if(daily)s.selectDaily();
        else if(!s.selectMap(RANDOM_TEMPLATES.some(t=>t===s.selectedTemplate)?s.selectedTemplate:'radial','random'))return;
        s.page='prepare';
      });
    }
    if(opened){
      this.button('atlas-friends','好友切磋 · 战役令',left,y,width,50,()=>{
        if(!available())return;
        s.selectDaily(false);this.fromChallenges=true;this.openFriends=true;s.page='prepare';
      });
      y+=58;
    }
    this.endScroll(first,top,edge,y);
  }
  private puzzleSite(b:Battle,id:string):string{
    const c=b.camps.find(c=>c.id===id);
    if(!c)return '';
    if(linkedShips(id).length)return this.campName(c);
    const depot=depotName(c);
    if(depot)return depot;
    if(c.x>=120&&c.x<=240&&c.y>360)return '底部中营';
    return (c.x<120?'左':c.x>240?'右':'')+(c.y<180?'上':c.y>360?'下':'中')+this.campName(c);
  }
  private puzzlePage():void{
    const s=this.session,{width:w,height:h,bottom}=this.viewport;
    const {date,puzzle,opening,best}=s.todayPuzzle;
    drawDeskScene(this.ctx,w,h,'war-table','#1D1009AC');
    const top=this.header('今日残局',()=>{s.page='atlas';})-8,edge=h-bottom;
    if(!opening){this.paragraph('今日题面暂不可用，请返回舆图。',24,top+28,w-48);return;}
    const first=this.startScroll(top,edge-118),small=w<340;
    let y=top-this.scroll;
    drawWarmCard(this.ctx,16,y,w-32,89,true);
    this.text(puzzle.title,30,y+25,21,UI.paper.ink,650,'left',true);
    this.text(TOPOLOGY_NAMES[puzzle.topology.template],w-30,y+25,14,UI.paper.seal,600,'right');
    this.text(`限时 ${puzzle.durationMs/1000} 秒 · ${puzzle.goal}`,30,y+53,small?14:16,UI.paper.ink,600);
    this.text('结算时目标城归你就算过关',30,y+74,13,UI.paper.note);
    y+=99;
    const mh=Math.min(322,Math.max(169,edge-top-384));
    this.miniature(opening,y,mh,true);y+=mh+20;
    const enemy=opening.armies[0];
    if(enemy){
      const total=opening.armies.reduce((sum,a)=>sum+a.remainingCount,0);
      y=this.paragraph(`敌军 ${opening.armies.length} 队共 ${total} 兵，${(enemy.arrivalAtMs/1000).toFixed(1)} 秒后抵达${this.puzzleSite(opening,enemy.targetId)}。`,24,y,w-48,14,UI.text.gold,22);
    }
    y=this.paragraph('可用策略 · '+puzzle.cards.map(id=>CARDS[id].short).join('、'),24,y,w-48,15,UI.text.title,23);
    y=this.paragraph(best?`今日最佳 · ${best.moves} 步过关`:'今日尚未过关',24,y+5,w-48,16,UI.text.gold,24);
    y=this.paragraph('每次有效下令算一步，步数越少越好。北京时间当天完成挑战才记最佳。可无限重试，退出不续局，不发战赏。',24,y+4,w-48,13,UI.text.body,20);
    this.endScroll(first,top,edge-118,y+8);
    this.wide('puzzle-start','挑战残局',edge-110,()=>s.startPuzzle(date,false),true);
    this.wide('puzzle-practice','先练一局 · 不记成绩',edge-54,()=>s.startPuzzle(date,true));
  }
  private puzzleReport():void{
    const s=this.session,run=s.puzzleRun!,b=s.match!.battle,{width:w,height:h,bottom}=this.viewport;
    const {puzzle,steps,date,practice}=run,expired=date!==s.today||run.outcome==='expired';
    const won=puzzleCleared(b,puzzle);
    drawDeskScene(this.ctx,w,h,'war-table','#1D1009B8');
    const leave=()=>void s.acknowledge('puzzle');
    const top=this.header('残局战报',leave)-8,edge=h-bottom;
    const first=this.startScroll(top,edge-118);
    let y=top-this.scroll;
    drawWarmCard(this.ctx,16,y,w-32,110,true);
    this.text(won?'破局成功':'未能破局',w/2,y+27,23,UI.paper.seal,650,'center',true);
    this.text(puzzle.title+' · '+puzzle.goal,w/2,y+57,w<340?14:16,UI.paper.ink,600,'center');
    this.text(`${steps.length} 步 · ${(b.gameMs/1000).toFixed(2)} 秒 · ${won?'目标在手':'目标未守住'}`,w/2,y+84,14,UI.paper.note,500,'center');
    const best=s.profile?.puzzleBest;
    const status=run.outcome==='expired'?'跨日完赛 · 不记成绩':practice?'练习局 · 不记成绩':
      best?.date===date&&best.id===puzzle.id?`当日最佳 · ${best.moves} 步过关`:'本局未过关 · 可再挑战';
    this.text(status,w/2,y+137,16,UI.text.gold,600,'center');
    y+=172;
    const mh=Math.min(278,edge-top-409-steps.length*26);
    if(mh>=180){this.miniature(b,y-12,mh,true);y+=mh+18;}
    if(!won)y=this.paragraph('提示 · '+puzzle.hint,24,y,w-48,14,UI.text.body,22)+12;
    this.text('关键动作',24,y,17,UI.text.title,600,'left',true);y+=28;
    const site=(id:string)=>this.puzzleSite(b,id);
    if(!steps.length)this.text('未下令',24,y,14,UI.text.muted);
    for(const {atMs,move} of steps){
      const action=move.kind==='card'?CARDS[move.cardId].short:move.kind==='dispatch'?(move.march?'急行':'派兵')+site(move.sourceId)+' → ':move.kind==='upgrade'?'升级':'取消续派';
      const target=move.kind==='card'&&move.cardId==='ambush'?roadEndpoints(b,move.targetId)?.map(site).join(' ↔ '):site(move.targetId);
      y=this.paragraph(`${(atMs/1000).toFixed(3)} 秒  ${action}${target}`,24,y,w-48,13,UI.text.body,21)+5;
    }
    this.endScroll(first,top,edge-118,y+24);
    this.wide('puzzle-retry',expired?'查看今日残局':practice?'再练一次':'再次挑战',edge-110,expired?leave:()=>s.startPuzzle(date,practice),true);
    this.wide('puzzle-return',expired?'返回舆图':'返回题面',edge-54,expired?()=>void s.acknowledge('atlas'):leave);
  }
  private lessonRows(y:number):number{
    const s=this.session,p=s.profile!,{width:w}=this.viewport;
    for(const [i,id]of LESSON_IDS.entries()){
      const open=lessonOpen(p,id),won=lessonWon(p,id),chapter=LESSON_CHAPTER[id];
      const topic=id==='L04'&&!s.challengeBlocked?`首通军功 +${DRILL_MERIT}`:['派兵 · 夺城','塔营 · 升级','整编 · 驰援','火攻 · 急行'][i]!;
      drawWarmCard(this.ctx,20,y,w-40,80,true);
      this.text(`${i+1} · ${MAPS[id].name}`,32,y+24,w<340?13:16,UI.paper.ink,650,'left',true);
      this.text(won?'已通关':open?topic:`先通关第 ${i} 课`,32,y+53,12,UI.paper.note,500);
      this.button('demo-'+id,'图解',w-151,y+18,52,44,()=>this.showHelp(chapter),'quiet');
      this.button('lesson-'+id,won?'重玩':open?'进入':'未解锁',w-93,y+18,65,44,()=>{if(open)void s.start(id);else this.notify('先完成上一课，即可解锁');},open?'primary':'quiet');
      y+=88;
    }
    return this.paragraph('首课解锁正式对战。派兵独胜后，可在战报选择屯田、神速、扩军等兵法。',32,y+12,this.viewport.width-64,13,UI.text.body,20)+20;
  }
  private maneuverLock(id:CardId){
    const rule=MANEUVER_UNLOCKS.find(rule=>rule.id===id);
    if(!rule||cardUnlocked(this.session.profile!,rule.id))return null;
    const merit=`${rule.merit} 军功`,rank=rankName(rule.merit),goal='wins' in rule?`正式局胜 ${rule.wins} 场`:`完成 ${rule.completed} 场正式局`;
    const short='wins' in rule?`${rule.wins} 胜`:`${rule.completed} 局`;
    return {merit,goal,rank,short:`${merit}或 ${short}`,condition:`${merit}（${rank}）或${goal}`};
  }
  private loadoutCard(region:Region|null):ActiveCardId|undefined{
    return SELECTABLE_ACTIVE_IDS.find(id=>region?.id==='equipped-'+id||region?.id==='reserve-'+id);
  }
  private togglePreparationLibrary():void{
    if(this.libraryReturnScroll===null){
      this.libraryReturnScroll=this.scroll;this.scroll=0;this.clippedStrategyRows.length=0;
    }else{
      this.scroll=this.libraryReturnScroll;this.libraryReturnScroll=null;
    }
    this.detailRevision++;this.gesture=null;
  }
  private toggleDeck():void{
    this.editingDeck=!this.editingDeck;
    this.strategySwap=null;this.gesture=null;this.detailRevision++;
    // Reveal the reserves even when the map takes up the entire short viewport.
    this.scroll=this.editingDeck?Number.MAX_SAFE_INTEGER:0;
  }
  private chooseStrategy(id:ActiveCardId):void{
    const s=this.session,first=this.strategySwap;
    if(s.busy||s.match)return;
    if(s.challenge?.fair||this.maneuverLock(id)){this.openCardDetails(id);return;}
    if(!this.editingDeck)this.toggleDeck();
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
    const lock=this.maneuverLock(id);
    const key=slot?`equipped-${id}`:`reserve-${id}`,detail=`strategy-detail-${id}`;
    const pressed=this.gesture&&!this.gesture.drag?this.gesture.region?.id:null;
    const center=drawControlFace(this.ctx,x,y,w,h,selected?'selected':slot||lock?'quiet':'secondary',pressed===key,0);
    const cooldown=Number.isInteger(seconds)?seconds+' 秒':'约 '+Math.round(seconds)+' 秒';
    if(!this.editingDeck){
      const icon=Math.min(46,h-6,w*.28),tx=x+icon+8;
      drawStrategyIllustration(this.ctx,x+4,center-icon/2,icon,icon,id,false,false);
      this.text(name,tx,center-10,w<140?14:16,UI.text.title,600);
      const caption=TACTICS[id].role+' · '+cooldown,size=w<140?10:12;
      this.ctx.font=`400 ${size}px sans-serif`;
      this.text(this.ctx.measureText(caption).width<=x+w-tx-4?caption:cooldown,tx,center+10,size,UI.text.muted);
      this.regions.push({id:key,label:`${slot}号位 ${name}，${TACTICS[id].role}，冷却 ${seconds} 秒，${this.session.challenge?.fair?'查看详情':'点选调整'}`,x,y,w,h,run:()=>this.chooseStrategy(id)});
      return;
    }
    const main=w-44,icon=Math.min(46,h-6,main*.35,main-58),tx=x+icon+main*.07;
    const size=Math.min(16,Math.floor((main-(tx-x)-3)/4));
    if(lock){
      const thumb=Math.min(25,icon,h/2);
      drawStrategyIllustration(this.ctx,x+7,center-10-thumb/2,thumb,thumb,id,false,false);
      this.text(name,x+thumb+10,center-10,Math.min(size,15,Math.floor((main-thumb-12)/4)),UI.text.body,600);
      this.text(lock.short,x+main/2,center+10,main>=100?12:10,UI.text.muted,500,'center');
      this.text('锁',x+main+22,center+10,11,UI.text.muted,500,'center');
    }else{
      drawStrategyIllustration(this.ctx,x+main*.035,center-icon/2,icon,icon,id,false,false);
      this.text(name,tx,center-9,size,selected?UI.selected.text:UI.text.title,600);
      const caption=CARDS[id].short+' · '+cooldown,captionSize=Math.min(12,size);
      this.ctx.font=`500 ${captionSize}px sans-serif`;
      const fits=this.ctx.measureText(caption).width<=x+main-tx-5;
      this.text(fits?caption:cooldown,tx,center+10,captionSize,selected?UI.text.gold:UI.text.muted,500);
    }
    this.text('i',x+w-17,y+14,16,pressed===detail?UI.text.title:UI.text.gold,600,'center');
    this.regions.push(
      {id:key,label:lock?`${name}，未解锁，${lock.condition}`:`${selected?'已选 · ':''}${slot?slot+'号位':'备选'} ${name}，冷却 ${seconds} 秒`,x,y,w:main,h,run:()=>this.chooseStrategy(id)},
      {id:detail,label:`${name}详情`,x:x+main,y,w:44,h,run:()=>this.openCardDetails(id)},
    );
  }
  private togglePreparationOptions(sheet:'friends'|'presets'='friends'):void{
    if(!this.prepareOptionsOpen)this.preparationScroll=this.scroll;
    this.prepareOptionsOpen=this.prepareOptionsOpen?false:sheet;
    this.scroll=this.prepareOptionsOpen?0:this.preparationScroll;
    this.gesture=null;
  }
  private preparationPresets(equipped:ActiveCardId[]):void{
    const s=this.session,{width:w,height:h,top,bottom}=this.viewport,p=s.profile!;
    const manual=p.manualLoadout??equipped,owned=p.unlockedActiveManeuvers;
    const locked=MANEUVER_UNLOCKS.filter(r=>!owned.includes(r.id)).map(r=>CARDS[r.id].short);
    const count=STRATEGY_PRESETS.length+Number(!!p.manualLoadout),edge=h-bottom-8;
    const step=Math.min(84,Math.floor((edge-top-144)/count)),y=edge-136-step*count;
    this.regions=[];this.clippedStrategyRows.length=0;this.maxScroll=0;
    this.ctx.fillStyle='#100A06BF';this.ctx.fillRect(0,0,w,h);
    drawWarmCard(this.ctx,12,y,w-24,edge-y);
    this.text('推荐阵容',w/2,y+27,21,UI.text.title,600,'center',true);
    const note=owned.length===equipped.length?'可用策略刚好满槽，三套沿用手配':
      locked.length?locked.join('、')+'未解锁，已按手配补位 · 点选保存':'点选即保存，手动调整会更新手配';
    this.text(note,w/2,y+52,12,UI.text.muted,500,'center');
    const row=(i:number,name:string,hint:string,deck:ActiveCardId[],restore=false)=>{
      const id=restore?'restore-manual':'preset-'+i,yy=y+70+step*i;
      const current=deck.every((card,j)=>card===equipped[j]);
      const center=drawControlFace(this.ctx,24,yy,w-48,step-6,current?'selected':'secondary',this.gesture?.region?.id===id);
      this.text(name,36,center-11,w<340?15:18,UI.text.gold,650,'left',true);
      this.text(hint,w-36,center-11,w<340?12:14,UI.text.body,500,'right');
      const cards=deck.map(card=>CARDS[card].short).join('  ');
      this.text(cards,w/2,center+12,w<340?12:16,current?UI.text.gold:UI.text.body,500,'center');
      this.regions.push({id,x:24,y:yy,w:w-48,h:step-6,label:[name,hint,cards,current?'与当前相同':'点击应用'].join('，'),run:()=>{
        if(s.busy||s.match)return;
        this.togglePreparationOptions();
        if(current&&!restore)return;
        this.strategySwap=null;
        void s.selectStrategies(deck,!restore);
      }});
    };
    STRATEGY_PRESETS.forEach(({name,hint,cards},i)=>row(i,name,hint,recommendedDeck(cards,manual,owned)));
    if(p.manualLoadout)row(count-1,'恢复手配','回到上次手动调整',manual,true);
    this.button('prepare-presets','返回布阵',24,edge-56,w-48,44,()=>this.togglePreparationOptions(),'quiet');
  }
  private preparationOptions():void{
    const s=this.session,{width:w,height:h,top,bottom}=this.viewport,edge=h-bottom-12;
    const deferred=s.deferredChallenge,advanced=this.prepareOptionsOpen==='advanced';
    const extra=54+(deferred?54:0)+(advanced?54:0);
    const y=Math.max(top+4,edge-260-extra),start=y+56,end=edge-74;
    this.regions=[];this.clippedStrategyRows.length=0;
    this.ctx.fillStyle='#100A06BF';this.ctx.fillRect(0,0,w,h);
    drawWarmCard(this.ctx,12,y,w-24,edge-y);
    this.text('好友切磋',w/2,y+30,21,UI.text.title,600,'center',true);
    this.scroll=Math.min(this.scroll,Math.max(0,start+118+extra-end));
    const first=this.startScroll(start,end),row=start-this.scroll,half=(w-60)/2;
    this.button('campaign-copy',s.challenge?.fair?'邀请好友公平挑战':'邀请好友同图挑战',26,row+6,w-52,44,()=>{const code=s.preparationShareCode();if(code)void this.share(preparationPayload(code));},'secondary');
    this.button('campaign-fair',s.challenge?.fair?'退出公平场':'切换公平场 · 无周加成',26,row+60,w-52,44,()=>{
      s.toggleFairChallenge();this.prepareOptionsOpen=false;this.scroll=0;
    },'secondary');
    if(deferred)this.button('campaign-deferred','载入好友挑战帖',26,row+114,w-52,44,()=>void this.importCampaign(deferred),'secondary');
    const toggleY=row+114+(deferred?54:0);
    this.button('campaign-advanced',advanced?'收起高级切磋':'高级切磋 · 战役令',26,toggleY,w-52,44,()=>{
      this.prepareOptionsOpen=advanced?'friends':'advanced';
    },'quiet');
    if(advanced){
      this.button('campaign-import','输入战役令',26,toggleY+54,half,44,()=>void this.importCampaign(),'quiet');
      this.button('campaign-code','复制战役令',34+half,toggleY+54,half,44,()=>{const code=s.preparationShareCode();if(code)void this.share({title:GAME_TITLE,code},true);},'quiet');
    }
    this.endScroll(first,start,end,row+118+extra);
    this.text(s.challenge?'修改地图或赛制将退出挑战':'地图、时长和难度仅本次启动有效',w/2,end+5,12,UI.text.muted,500,'center');
    this.button('prepare-options','返回布阵',26,edge-54,w-52,44,()=>this.togglePreparationOptions(),'primary');
  }
  private prepare():void{
    const s=this.session,{width:w,height:h,top:inset,bottom}=this.viewport,startY=h-bottom-76,edge=startY-48;
    const top=this.header('战前布阵',()=>{
      if(this.fromChallenges){
        s.returnToConquest();
        this.atlasSection='challenges';s.returnPage='home';s.page='atlas';this.fromChallenges=false;
      }else s.page='home';
    })-16,available=edge-top;
    const preview=s.formalPreview,map=battleMap(preview),spec=preview.topology,fair=s.challenge?.fair;
    if(fair){this.editingDeck=false;this.strategySwap=null;}
    const daily=preview.dailyAffix?DAILY_AFFIXES[preview.dailyAffix]:null;
    const best=daily&&s.profile?.dailyChallenge?.date===s.today?s.profile.dailyChallenge.best:null;
    const radial=fixedRadial(spec);
    let mapNote=radial?`争中心箭塔（本城产兵 ×${CENTER_PRODUCTION}）或沿外圈包抄`:
      spec?.version===11?STAGE_GUIDE.hulao.tags:
      spec?.version===10?`金线传火 · ${SPREAD.delayMs/1000} 秒后烧同军邻船，抢船可断`:
      spec?.version===9?`东西两仓各使其他己城自然产兵 +${DEPOT_PERCENT}%`:
      spec?.version===8?linkedCampNote:
      spec?.version===7?`左桥绕后 · 中桥箭塔 · 右侧浅滩 ${ROAD_SPEED.ford}%`:
      spec?.version===6?`驿道 ${ROAD_SPEED.post}% · 山道 ${ROAD_SPEED.mountain}% · 其余常速`:'';
    if(spec?.version===5){
      const town=map.camps.find(c=>c.id===`${map.id}-N${spec.specialNeutralCityId}`);
      const scout=map.camps.find(c=>!c.owner&&c.garrison===OUTPOST_GARRISON);
      mapNote='风向  '+mapTheme(spec.seed).name+(town?` · 含 ${town.tier} 级重镇`:scout?` · ${scout.garrison} 兵骑哨`:'');
    }
    const levels=factionOf(preview,'P')!.passives;
    const gains=ALL_PASSIVE_IDS.filter(id=>levels[id]).map(id=>{
      const label=id==='logistics'&&preview.tuningVersion===1&&levels[id]>=MILESTONE.layers?'神速（普通行军）':CARDS[id].short;
      return `${label} +${Number(passivePercent(id,levels[id]!,preview))}%`;
    });
    const bonus=fair?'公平场无周加成':gains.length?`本周加成 · ${gains.length} 项`:'本周暂无加成';
    const note=daily?`${best?.won?'今日首胜已领':`首胜军功 +${DAILY_FIRST_WIN_MERIT}`} · 北京时间当日开局并结算`:fair?'公平场固定基础策阵，修改地图或赛制会退出。':s.challenge?'换策保留挑战，仅修改地图或赛制才会退出':s.firstRandomAvailable
      ?`今日首图不换图，派兵并自然结算得军功 +${FIRST_RANDOM_MERIT}`:'';
    const rules=()=>{this.modal={title:'布阵说明',body:[note,'夺下所有对手的最后一城即可获胜。时间到先比城数，再比总兵力。',s.aiDifficulty==='elite'&&'精锐电脑用伏兵替换箭雨，会截援和抢城，行动间隔与普通相同。',mapNote,daily?.description,best&&dailyBestLabel(best),'我方为红色，点城查看城防和首攻建议。',bonus,...gains].filter(Boolean).join('\n'),label:'返回布阵',single:true,run:()=>{}};};
    const optionsW=Math.min(110,w/2-60);
    if(daily)this.text('每日一图',w-18,inset+27,w<340?13:16,UI.text.gold,600,'right');
    else this.button('prepare-options','好友切磋',w-10-optionsW,inset+5,optionsW,44,()=>this.togglePreparationOptions(),'quiet');
    // Compress gutters first. On shorter screens keep the map legible and scroll the deck.
    const equipped=s.strategyLoadout,reserves=this.editingDeck?SELECTABLE_ACTIVE_IDS.filter(id=>!equipped.includes(id)):[];
    // On compact boards keep the route tip in rules and the map label, clear of the deck.
    const showNote=daily||mapNote&&((!radial&&spec?.version!==7&&spec?.version!==8&&spec?.version!==9)||available>=540);
    const meta=(showNote?22:0)+(s.mapMode==='random'?48:0);
    const layout=preparationLayout(w,available-meta,equipped.length,reserves.length);
    const {mapH:mh,heading,cardH,side,cell,reserveHeading,end,overflow}=layout;
    // The sheet owns scrolling while the deck stays at the position where it opened.
    const optionsScroll=this.scroll;
    this.scroll=Math.min(this.prepareOptionsOpen?this.preparationScroll:this.scroll,overflow);
    this.clippedStrategyRows.length=0;
    const first=this.startScroll(top,edge);let row=top-this.scroll;
    const modeW=w<340?78:92,mapW=w-48-modeW;
    const label=s.mapMode==='random'?'随机 · '+map.name:daily||mh+meta+88>available?`${map.name} · ${s.matchDuration/60000} 分钟`:map.name;
    this.text(label,21,row+22,w<340?12:16,UI.text.title,600);
    this.text('换图 ›',20+mapW-4,row+22,w<340?12:14,UI.text.gold,600,'right');
    this.regions.push({id:'prepare-atlas',label:`${label}，切换地图，${AI_NAMES[s.aiDifficulty]}电脑${mapNote?'，'+mapNote:''}`,x:20,y:row,w:mapW,h:44,run:()=>this.openAtlas()});
    if(s.mapMode==='random')this.textButton('map-reroll','换一张',w-20-modeW,row,modeW,44,()=>s.rerollMap());
    else if(daily)this.textButton('map-daily','切回常规',w-20-modeW,row,modeW,44,()=>{s.selectDaily(false);this.scroll=0;});
    else this.textButton('prepare-challenges','挑战',w-20-modeW,row,modeW,44,()=>this.openAtlas('challenges'));
    row+=44;
    this.regions.push({id:'map-preview',label:'打开征战舆图',x:20,y:row,w:w-40,h:mh,run:()=>this.openAtlas()});
    this.miniature(preview,row,mh);row+=mh;
    if(s.mapMode==='random'){
      const tw=(w-52)/3;
      for(const [i,template]of RANDOM_TEMPLATES.entries())this.button('map-'+template,TOPOLOGY_NAMES[template],20+i*(tw+6),row,tw,44,()=>s.selectMap(template),s.selectedTemplate===template?'selected':'quiet');
      row+=48;
    }
    if(showNote){
      this.text(daily?`${daily.name} · ${daily.description}`:mapNote,w/2,row+13,w<340?11:13,UI.text.gold,500,'center');row+=22;
    }
    const tag=s.firstRandomAvailable?`今日首图 +${FIRST_RANDOM_MERIT}`:fair?'公平挑战':s.challenge?'同图挑战':daily?best?.won?'已独胜':`首胜 +${DAILY_FIRST_WIN_MERIT}`:'';
    const infoW=daily?w-40:Math.floor((w-52)/3);
    if(!daily){
      this.button('prepare-duration',`${s.matchDuration/60000} 分钟 ›`,20,row,infoW,44,()=>{
        const next=s.matchDuration===180000?240000:180000;
        this.modal={title:'对局时长',body:`推荐快战 ${DEFAULT_MATCH_DURATION/60000} 分钟。`+(s.challenge?'更改时长会退出好友挑战。':''),
          cancelLabel:'保持当前',label:`改为 ${next/60000} 分钟`,run:()=>s.selectDuration(next)};
      },'quiet');
      this.button('prepare-difficulty',AI_NAMES[s.aiDifficulty]+'电脑',26+infoW,row,infoW,44,()=>s.selectDifficulty(AI_DIFFICULTIES[(AI_DIFFICULTIES.indexOf(s.aiDifficulty)+1)%AI_DIFFICULTIES.length]!),'quiet');
    }
    if(daily)this.text(tag,21,row+22,12,UI.text.body,500);
    const infoLabel=daily?'规则说明':tag||'规则说明';
    this.textButton('prepare-info',infoLabel,w-20-Math.min(100,infoW),row,Math.min(100,infoW),44,rules);
    const info=this.regions[this.regions.length-1];if(info?.id==='prepare-info')info.label+=`，${bonus}，规则说明`;
    this.strategyArt.line(20,row+43,w-20,row+43,'#CCA56766');
    row+=44;
    const picked=this.strategySwap;
    const count=s.profile!.unlockedActiveManeuvers.length,noReserve=count===equipped.length;
    const hint=picked?(equipped.includes(picked)?noReserve?'点另一张上阵卡调序':'点备选替换，点上阵调序':'点击要换下的上阵卡'):'';
    const title=this.editingDeck&&!noReserve?`上阵策略（${count} 选 ${equipped.length}）`:`上阵策略（${equipped.length} 张）`;
    const headingY=Math.min(row+heading/2,edge-10);
    if(row+heading/2<=edge)this.text(hint||title,side,headingY,w<340?13:15,UI.text.gold,600);
    if(row+heading/2<=edge&&(picked||gains.length))this.text(picked?`已选 ${CARDS[picked].name}`:bonus,w-side,headingY,w<340?10:12,UI.text.gold,500,'right');
    const origin=top+meta-this.scroll;
    if(reserves.length){
      const center=origin+layout.reserveTop+reserveHeading/2;
      this.text('备选策略',side,center,14,UI.text.gold,600);
      this.text('拖动换位 · 长按看详情',w-side,center,w<340?10:12,UI.text.muted,400,'right');
    }
    for(let i=0;i<equipped.length+reserves.length;i++){
      const id=equipped[i]??reserves[i-equipped.length]!;
      this.preparationCard(preview,id,i<equipped.length?i+1:0,layout.x(i),origin+layout.y(i),cell,cardH);
    }
    // Partially visible rows may reveal their full controls, never select a hidden card.
    for(const r of this.regions){
      if(!r.id.startsWith('equipped-')&&!r.id.startsWith('reserve-'))continue;
      const y=Math.max(top,r.y),end=Math.min(edge,r.y+r.h);
      if(end>y&&end-y<44&&!this.clippedStrategyRows.some(a=>a.y===y)){
        const delta=r.y<top?r.y-top-6:r.y+r.h-edge+6;
        this.clippedStrategyRows.push({y,end,scroll:Math.max(0,Math.min(overflow,this.scroll+delta))});
      }
    }
    this.endScroll(first,top,edge,origin+end);
    this.ctx.fillStyle='#17120FF2';this.ctx.fillRect(0,edge+1,w,h-edge);
    const half=this.editingDeck?(w-56)/3:(w-48)/2;
    if(fair)this.textButton('fair-rules','固定基础策阵',20,edge+1,half,44,rules);
    else this.textButton('prepare-deck',this.editingDeck?'收起备选':'调整策略',20,edge+1,half,44,()=>this.toggleDeck());
    if(this.editingDeck)this.textButton('prepare-presets','推荐阵容',28+half,edge+1,half,44,()=>this.togglePreparationOptions('presets'));
    this.textButton('prepare-library','兵法图鉴',w-20-half,edge+1,half,44,()=>this.togglePreparationLibrary());
    this.button('start-arena',daily?`挑战每日一图 · ${s.matchDuration/60000} 分钟`:fair?'公平挑战 · 无周加成':s.challenge?'接受挑战 · 开始':'快速开始',20,startY,w-40,60,()=>{void s.startFormal();},'primary');
    if(daily)this.regions[this.regions.length-1]!.label+=`，每日词缀 ${daily.name}，${daily.description}，${note}`;
    const drag=this.gesture,dragged=drag&&drag.axis==='horizontal'&&this.loadoutCard(drag.region);
    if(drag&&dragged)drawStrategyIllustration(this.ctx,drag.point.x-25,drag.point.y-52,50,46,dragged,false,false);
    if(this.prepareOptionsOpen==='presets')this.preparationPresets(equipped);
    else if(this.prepareOptionsOpen){this.scroll=optionsScroll;this.preparationOptions();}
  }
  private battle(interactive=true):void{
    const s=this.session,b=s.match!.battle,{width:w,height:h,top,bottom}=this.viewport;
    if(this.campOwners.size!==b.camps.length)for(const camp of b.camps)this.campOwners.set(camp.id,camp.owner);
    this.decisiveAtmosphere.update(b);
    this.strategyFeedback.observe(b);
    const boardTop=top+this.boardHeaderHeight,footer=72,boardHeight=h-bottom-footer-boardTop;
    const fy=h-bottom-footer,lift=fieldOrderLift(h,top,bottom);
    // The shortest usable viewports need the entire city, not just its centre, below the header.
    const spaced=spacedSites(b.topology);
    this.grid=fieldGrid(b);
    const north=SITE_BOUNDS.top-(this.grid?56:46);
    // Leave room for the city summary above and the drag preview below.
    const gutter=Math.max(0,Math.min(10,(h-top-bottom-560)/10));
    const fieldTop=top+84+gutter,fieldBottom=fy-lift-22-gutter;
    const span=SITE_BOUNDS.bottom-north+46;
    const k=spaced?Math.min(w/312,(fieldBottom-fieldTop)/span):this.boardScale;
    // The outer centres keep a 9.5% inset. Limit stretch on short landscape screens.
    const kx=spaced?Math.min(w*.81/(SITE_BOUNDS.right-SITE_BOUNDS.left),k*1.65):k;
    const boardY=boardTop+(boardHeight-540*k)/2;
    const slack=fieldBottom-fieldTop-span*k;
    this.board={x:(w-360*kx)/2,y:spaced?fieldTop-north*k+slack/2:boardY,k,kx};
    const nightPanel=this.nightPanel;this.nightPanel=false;
    const terrainPoint=(p:Point)=>this.point(p);
    const {map,landforms,edges:terrainEdges}=this.drawMapTerrain(b,terrainPoint,k,w,h,h-bottom-footer);
    // Reserve city feedback before cosmetic river and marching particles.
    let pulseCost=0;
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
      this.regions.push({id:'pause',label:'暂停',x:12,y:top+2,w:44,h:44,run:()=>{this.cancel();void s.pause();}});
    }
    const left=b.deadlineMs===null?Infinity:b.deadlineMs-b.gameMs;
    const stats=b.result?.stats??battleStats(b),owned=stats.find(st=>st.faction==='P')!.camps;
    const alert=this.threats.update(b);if(alert.fresh&&s.page==='battle')this.onThreat();
    const main=!s.temporary&&!s.match!.challengeCode&&!b.dailyAffix&&b.topology&&isPreset(b.topology);
    const goal=main?{topTwo:b.topology!.template==='radial',dispatched:b.hasPlayerDispatch}:undefined;
    drawFieldHeader(this.ctx,w,top,b.deadlineMs!==null?countdown(left):map.tutorial?`练兵 · 第 ${Number(b.mapId.slice(1))} 课`:time(b.gameMs),standingSummary(b,stats,!!goal),map.name,pausePressed,stats,
      left<=30000,isDecisive(b)?{remainingMs:left,clock:b.gameMs,reduced:!!s.profile?.settings.reducedMotion}:undefined,
      b.deadlineMs!==null&&b.gameMs>=b.deadlineMs/3,this.aiming,b.result,s.puzzleRun?.puzzle.goal,goal);
    if(s.puzzleRun?.waitingStart)this.fieldText('待开表',76,top+24,12,'#FFE0A0');
    else if(this.aiming)this.fieldText(`×${AIM_SPEED_PERCENT/100}`,76,top+24,12,'#FFE0A0');
    const selected=b.camps.find(c=>c.id===this.selected);
    const g=this.gesture,source=g?.source?b.camps.find(c=>c.id===g.source):undefined;
    if(g)this.updateRelayGesture(g);
    const via=g?.relayVia?b.camps.find(c=>c.id===g.relayVia):undefined;
    const target=g?(g.drag&&g.source?this.dragTarget(g.point.x,g.point.y,g.source,g.relayVia):this.campAt(g.point.x,g.point.y)):null;
    const relayEnd=!!via&&!!target&&target!==source&&target!==via;
    const relayConnected=relayEnd&&neighbors(b,via.id).includes(target.id);
    const relayBusy=relayConnected&&b.armies.some(a=>a.targetId===via.id&&a.relayTargetId);
    const relayValid=relayConnected&&!relayBusy;
    const previewTarget=via??target;
    const preview=source&&g?.drag&&!g.region?.id.startsWith('upgrade-camp-')&&(!this.card||this.card==='march')?dispatchPreview(b,source,previewTarget,this.card==='march'):null;
    const roadSource=this.gesture?.source??(selected?.owner==='P'?selected.id:null);
    drawSampleGround(this.ctx,b,terrainPoint,k);
    drawRoads(this.ctx,b,terrainPoint,roadSource,Math.min(1,k));
    if(landforms?.bridges.length){
      const active=roadSource?landforms.bridges.filter(b=>map.roads[b.routeIndex]!.includes(roadSource)).map(b=>b.routeIndex):undefined;
      this.ctx.save();this.ctx.beginPath();this.ctx.rect(0,0,w,fy);this.ctx.clip();
      drawBattlefieldBridges(this.ctx,landforms,active,this.pixelRatio);
      // Reserve assets/art/ford-snow.png here. Dragging already shows the terrain and ETA.
      if(landforms.ford&&!g?.drag&&this.card!=='ambush')this.fieldText('浅滩',landforms.ford.x,landforms.ford.y,12,'#FFE9AA');
      this.ctx.restore();
    }
    for(const army of b.armies)if(army.relayTargetId){const via=b.camps.find(c=>c.id===army.targetId)!,end=b.camps.find(c=>c.id===army.relayTargetId)!;this.route(this.point(via),this.point(end),'#B59152',false,true);}
    const opening=interactive&&main&&b.topology?.version===PRESET_TOPOLOGY&&b.topology.template==='radial'&&!s.profile?.formalCompleted&&!s.match!.review?.casts&&
      !alert.campId&&!selected&&!this.card&&!g?.drag&&!g?.inspect?openingCue(b):null;
    const cue=interactive&&map.tutorial&&(!selected||b.mapId==='L01')&&!g?.drag?lessonCue(b):opening;
    if(cue?.source&&cue.target)this.route(this.point(cue.source),this.point(cue.target),'#FFE59D',!s.profile?.settings.reducedMotion);
    if(g?.drag&&source?.owner==='P'&&preview){
      const color=preview.valid?(preview.towerIds.length?'#F07943':COLORS.player):COLORS.muted;
      this.route(this.point(source),preview.valid&&previewTarget?this.point(previewTarget):g.point,color,!s.profile?.settings.reducedMotion,preview.valid);
      if(via)this.route(this.point(via),target?this.point(target):g.point,'#D9B66F',!s.profile?.settings.reducedMotion,relayValid);
      for(const id of preview.towerIds){const tower=b.camps.find(c=>c.id===id)!;this.ctx.strokeStyle=COLORS.enemy1;this.ctx.lineWidth=1;this.ctx.setLineDash([3,5]);this.rangePath(tower,weaponRange(weaponOf(b,tower)!));this.ctx.stroke();this.ctx.setLineDash([]);}
    }
    this.ctx.save();this.ctx.beginPath();this.ctx.rect(0,top+82,w,h-bottom-footer-top-82);this.ctx.clip();
    for(const camp of b.camps){const radius=visibleWeaponRange(b,camp,camp===selected);if(radius===null)continue;
      const active=camp===selected;
      const previewOnly=!hasActiveGarrison(b,camp);
      this.ctx.lineWidth=active?1.25:1;this.ctx.strokeStyle=active?'#E5D3ACD9':'#D4C79880';
      this.ctx.setLineDash(previewOnly?[1,5]:[4,4]);this.rangePath(camp,radius);this.ctx.stroke();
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
    const compactStatus=k<.8;
    const moving=b.armies.map(a=>{
      const position=armyPosition(a,b.gameMs),point=this.point(position),from=this.point(a.from),to=this.point(a.to);
      const angle=Math.atan2(to.y-from.y,to.x-from.x);
      // Snap the common HUD origin once. The formation keeps its full-precision world position.
      const anchor={x:Math.round(point.x*pixelRatio)/pixelRatio,y:Math.round(point.y*pixelRatio)/pixelRatio};
      const routeIndex=terrainEdges.findIndex(([from,to])=>from===a.sourceId&&to===a.targetId||from===a.targetId&&to===a.sourceId);
      const corridors=landforms?.bridges.filter(bridge=>bridge.routeIndex===routeIndex).map(bridge=>({x:bridge.x,y:bridge.y,radius:Math.hypot(bridge.length,bridge.width)/2+10}))??[];
      const formation=marchFormation(from,point,angle,a.remainingCount,crowded,corridors);
      // Centre the body and standard on the route point between the plaque and the next roof.
      const steep=steepRoad(a.from,a.to),unitScale=spaced?Math.min(1,k*(steep?.73:1)):1;
      const feetOffset=spaced&&steep?7*k:0;
      if(spaced)for(let i=formation.length-1;i>=0;i--){
        const member=formation[i]!;
        if(i>0&&distance(from,member.point)<50*k){formation.splice(i,1);continue;}
        member.scale*=unitScale;
        member.point.y+=feetOffset;
      }
      const slowed=slowedOnRoad(a,b),forced=isMarching(b,a),march=forced&&!slowed;
      const sideCount=steep&&(spaced||forced||!!a.maneuver);
      let status='';
      if(a.maneuver?.returning)status=slowed?'返·缓':'返';
      else if(slowed)status='缓';
      else if(march)status=b.camps.some(c=>c.id===a.targetId&&c.owner===a.faction)?'疾援':'疾';
      if(steep&&status)status+=to.y<from.y?'↑':'↓';
      const sideCue=compactStatus&&sideCount&&a.maneuver&&!march?status:'';
      return {army:a,point,anchor,routeIndex,march,status:sideCue?'':status,sideCue,walked:distance(a.from,position),angle,formation,sideCount,unitScale,feetOffset};
    });
    const guidedRoutes=new Set<string>();let guides=0;
    for(const {army:a,point:p,march}of [...moving].sort((a,z)=>Number(z.army.faction==='P')-Number(a.army.faction==='P')||a.army.arrivalAtMs-z.army.arrivalAtMs)){
      const key=`${a.faction}:${a.sourceId}:${a.targetId}`;if(guidedRoutes.has(key)||guides>=24)continue;
      guidedRoutes.add(key);guides++;drawMarchGuide(this.ctx,p,this.point(a.to),a.faction,b.gameMs,!!s.profile?.settings.reducedMotion,march,a.faction==='P'&&!crowded);
    }
    this.retreats.observe(b,!s.profile?.settings.reducedMotion);
    const bounds={x:8,y:boardTop,w:w-16,h:boardHeight},obstacles:FieldObstacle[]=[];
    const fireTop=top+this.decisiveAtmosphere.statusTop(b.gameMs,compactStatus);
    const remaining=(deadline:number)=>compactStatus?String(Math.ceil((deadline-b.gameMs)/1000)):(Math.ceil((deadline-b.gameMs)/100)/10).toFixed(1);
    const musterFull=(camp:Camp)=>camp.garrison>=mobilizeCapacity(campCapacity(camp,factionOf(b,camp.owner)));
    const statuses=new Map(b.camps.map(camp=>{
      const p=this.point(camp),suppressed=camp.feintUntil>b.gameMs;
      const items:{value:string;symbol:'feint'|'mobilize'|'rampart';label?:string;x:number;y:number}[]=[];
      const badge=badges.get(camp.id)!,y=Math.min(fy-lift-10,badge.y+badge.radius+10);
      const warning=b.fireWarnings?.find(w=>w.targetId===camp.id);
      if(warning)items.push({value:remaining(warning.atMs)+'s',symbol:'feint',label:'传火',x:p.x,y});
      if(suppressed){
        const inset=compactStatus?31:37;
        items.push({value:`${remaining(camp.feintUntil)}s`,symbol:'feint',label:camp.spreadUntil?'连烧':weaponOf(b,camp)?'停射':'停产',x:Math.max(inset,Math.min(w-inset,p.x)),y});
      }
      if(camp.mobilizeUntil>b.gameMs){
        const frozen=b.strategyVersion===1&&suppressed?camp.feintUntil-b.gameMs:0;
        items.push({value:`${remaining(camp.mobilizeUntil-frozen)}s`,symbol:'mobilize',label:frozen?'停征':musterFull(camp)?'满营':'征兵',x:Math.max(36,Math.min(w-36,p.x)),y});
      }
      const wall=(camp.rampartUntil??0)>b.gameMs;
      const guarding=(camp.recallUntil??0)>b.gameMs;
      if(wall||guarding){
        // Keep the receipt on the defended city, even when the roof is full of loss numbers.
        let blocked=0;
        if(wall)for(const {event,blockAt,owner} of this.effects){
          if(blockAt!==undefined&&owner===camp.owner&&event.targetId===camp.id&&blockAt<=b.gameMs&&b.gameMs-blockAt<700)
            blocked+=event.rampartBlocked!;
        }
        let value=wall?`${suppressed?'铁壁减弱':'铁壁'} ${remaining(camp.rampartUntil!)}s`:`回防 ${remaining(camp.recallUntil!)}s`;
        if(blocked)value+=` · 格挡 ${blocked}`;
        let inset=blocked?77:50;
        if(wall&&guarding){
          value+=` · 回防 ${remaining(camp.recallUntil!)}s`;
          this.ctx.font='600 11px sans-serif';
          inset=Math.ceil(this.ctx.measureText(value).width/2)+10;
        }
        const second=items.length>0,below=y+16<fy-lift-8;
        items.push({value,symbol:'rampart',x:Math.max(inset,Math.min(w-inset,p.x)),y:second?(below?y+16:p.y-20):y});
      }
      if(items.length>=2&&items[1]!.symbol==='mobilize'){
        const offset=compactStatus?28:34,center=Math.max(offset*2+3,Math.min(w-offset*2-3,p.x));
        items[0]!.x=center-offset;items[1]!.x=center+offset;
      }
      return [camp.id,items];
    }));
    const upgradeTargets=new Map<string,Rect&{hint:Rect;arrow:Rect}>();
    let badgeBottom=0,wallBottom=0;
    const showUpgrade=interactive&&!this.card&&(!g||g.region?.id.startsWith('upgrade-camp-'))&&!this.upgradePending&&!s.busy&&b.status==='running'&&!b.awaitingFirstDispatch;
    for(const camp of b.camps){
      const p=this.point(camp),visual=this.campVisual(camp),roofHeight=(visual.feet-visual.roof)*.4;
      const roof=visual.roof,width=visual.width*visual.fit;
      // The upper roof occupies the middle of the transparent sprite, not its empty upper corners.
      obstacles.push({buildingId:camp.id,x:p.x-width*.36-2,y:roof-2,w:width*.72+4,h:roofHeight+2},
        {buildingId:camp.id,x:p.x-width/2-2,y:roof+roofHeight,w:width+4,h:p.y+18-roof-roofHeight});
      const badge=badges.get(camp.id)!,arrow=showUpgrade?badge.arrow:undefined;
      badgeBottom=Math.max(badgeBottom,badge.y+badge.radius+2);
      // Floating feedback must leave the count and upgrade arrow clear.
      const badgeWidth=arrow?Math.max(44,badge.width):Math.max(badge.right-badge.left,2*badge.radius)+4;
      obstacles.push({x:badge.x-badgeWidth/2,y:badge.y-26,w:badgeWidth,h:28+badge.radius});
      if(camp.owner==='P'&&b.armies.some(a=>a.faction==='P'&&a.targetId===camp.id&&a.relayTargetId))obstacles.push(this.relayMarker(camp));
      const status=(value:string,y:number,size:number,symbol=false)=>{this.ctx.font=`600 ${size}px sans-serif`;const width=this.ctx.measureText(value).width+(symbol?14:6);obstacles.push({x:p.x-width/2,y:y-size/2-2,w:width,h:size+4});};
      if(depotName(camp))obstacles.push({x:depotLabelX(p.x,w,k)-14,y:p.y+5,w:28,h:16});
      if(camp.id===GATE_ID)obstacles.push({x:p.x-62,y:p.y+5,w:40,h:16});
      const items=statuses.get(camp.id)!;
      for(const item of items)if(item.symbol==='rampart'||b.mapId==='A05')wallBottom=Math.max(wallBottom,item.y+8);
      for(const item of items){this.ctx.font='600 11px sans-serif';const width=this.ctx.measureText(item.value).width+(item.label?38:14);obstacles.push({x:item.x-width/2,y:item.y-7.5,w:width,h:15});}
      if(camp.owner==='P'&&camp.id===alert.campId)status('末城受袭',items.length||s.puzzleRun?p.y-40:p.y+53,11);
      if(arrow){
        // Keep tapping the numeral plaque for inspection; bind one-tap upgrade to the upper-right gold arrow.
        const hint=upgradeTapRect(badge),ux=badge.x+6*badge.scale;
        const uw=Math.max(hint.x+hint.w-ux,Math.min(34,w-ux));
        const uy=hint.y-2,uh=Math.max(hint.h,Math.min(30,badge.y-4*badge.scale-uy));
        upgradeTargets.set(camp.id,{x:ux,y:uy,w:uw,h:uh,hint,arrow});
        obstacles.push(arrow);
      }
    }

    // On short boards leave space for the lowest count and a readable line above the cards.
    const cueTop=Math.min(fy-lift-17,Math.max(this.openingCueTop,badgeBottom+2,wallBottom+2));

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
    const priority=crowded?[...moving].sort((a,z)=>Number(z.army.faction==='P')-Number(a.army.faction==='P')||a.army.arrivalAtMs-z.army.arrivalAtMs):moving;
    const labels=this.armyLabels.layout(priority.map(({army:a,anchor,routeIndex})=>({
      id:a.id,point:anchor,routeIndex,width:Math.max(28,12+String(a.initialCount).length*9),
    })),bounds,{gameMs:b.gameMs,reduced:quiet,compact:compactStatus,pixelRatio});
    // On steep roads the usual overhead number sits directly on the northern garrison.
    // Choose one side for the entire road, including the reverse trip.
    const lanes=compactStatus&&!spaced&&!crowded&&moving.some(m=>m.army.maneuver)?new Map<number,number>():null;
    if(!crowded)for(const {army:a,anchor,sideCount,routeIndex} of moving){
      const r=labels.get(a.id);
      if(!r||!sideCount)continue;
      const gap=spaced?16:26;
      const marker=!spaced?MARCH_MARK_WIDTH:0;
      const x=a.from.x+a.to.x<360?anchor.x+gap+marker:anchor.x-gap-r.w;
      r.x=Math.max(bounds.x,Math.min(w-8-r.w,x));
      r.y=Math.min(fy-lift-r.h,r.y+(compactStatus?39:48)-4*k);
      if(lanes&&a.maneuver){
        const north=badges.get(a.from.y<a.to.y?a.sourceId:a.targetId)!;
        // Stagger successive columns even when both reach the same plaque.
        r.y=Math.min(fy-lift-r.h-12,Math.max(r.y,lanes.get(routeIndex)??north.y+north.radius+3));
        lanes.set(routeIndex,r.y+r.h+10);
      }
    }
    const markerSide=new Map<string,number>();
    for(const {army:a,angle} of moving){
      const r=labels.get(a.id);
      if(!r)continue;
      // Leave the space between opposing columns clear when they approach each other.
      const outside=steepRoad(a.from,a.to)?r.x+r.w/2>w/2:Math.cos(angle)<0;
      const right=r.x<bounds.x+MARCH_MARK_WIDTH||(outside&&r.x+r.w+MARCH_MARK_WIDTH<=w-8);
      markerSide.set(a.id,right?1:-1);
      if(!right)r.x-=MARCH_MARK_WIDTH;
      r.w+=MARCH_MARK_WIDTH;
      if(labels.size>=3)r.y=Math.max(r.y,top+82);
    }
    const protectedAreas:Rect[]=[];
    if(g?.drag&&target){
      const badge=badges.get(target.id)!,radius=Math.max(16,badge.radius);
      protectedAreas.push({x:badge.left,y:badge.y-radius,w:badge.right-badge.left,h:2*radius},{x:g.point.x-20,y:g.point.y-20,w:40,h:40});
    }
    if(labels.size>=3||via)for(const badge of badges.values()){
      const radius=Math.max(13,badge.radius);
      protectedAreas.push({x:badge.left,y:badge.y-radius,w:badge.right-badge.left,h:2*radius});
    }
    if(this.card&&labels.size&&this.cardHintY>=top+82)protectedAreas.push({x:8,y:this.cardHintY,w:w-16,h:36});
    separateMarchCounts(labels,labels.size>=3?{...bounds,y:top+82,h:fy-top-82}:bounds,protectedAreas);
    for(const {army,sideCue} of moving)if(sideCue){
      const r=labels.get(army.id);
      if(r)obstacles.push({x:r.x,y:r.y+r.h,w:r.w,h:12});
    }
    this.armyBadges=labels;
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
    for(const camp of b.camps)drawCampGlow(this.ctx,this.point(camp),camp.tier,camp.owner,b.gameMs,quiet,Math.min(1,k));
    if(cue?.target||cue?.upgrade)drawStrategyTarget(this.ctx,this.point((cue.target??cue.upgrade)!),b.gameMs,quiet,fxScale);
    if(this.card)for(const camp of b.camps)if(validCities.has(camp.id))drawStrategyTarget(this.ctx,this.point(camp),b.gameMs,quiet,fxScale);
    if(g?.drag&&source?.owner==='P'&&preview&&target&&target!==source)this.targetHalo(this.point(target),preview.valid&&(!relayEnd||relayValid)?(preview.towerIds.length?'#F07943':COLORS.player):COLORS.muted,true);
    // Fixed layers: bridges, ground glows, buildings, badges, then marching units and particles.
    const ignitions=new Map<string,number>(),impacts=new Map<string,number>(),captures=new Map<string,{age:number;change:CaptureChange;strength:number}>(),upgrades=new Map<string,number>();
    for(const {event:e,created,owner,change}of this.effects){
      if(!e.targetId||created>b.gameMs)continue;
      if(e.type==='capture')ignitions.delete(e.targetId);
      if((e.type==='fire-spread'||e.type==='card'&&e.reason==='feint')&&b.gameMs-created<300)ignitions.set(e.targetId,b.gameMs-created);
      if(e.type==='upgrade'&&accents.has(e.id))upgrades.set(e.targetId,b.gameMs-created);
      if(change&&b.gameMs-created<CAPTURE_WAVE_MS&&e.faction===b.camps.find(c=>c.id===e.targetId)?.owner){
        // Excess captures keep only the static ownership marker, never extra field particles.
        const strength=accents.has(e.id)?(change.last?1.2:change.previous===null?.72:1):0;
        captures.set(e.targetId,{age:b.gameMs-created,change,strength});
      }
      if(e.type==='arrival'&&e.reason==='enemy'||e.type==='garrison-loss'&&(e.amount??0)>0){
        const age=b.gameMs-created;
        if(age<HIT_MS&&b.camps.find(c=>c.id===e.targetId)?.owner===owner)impacts.set(e.targetId,age);
      }
    }
    const fieldShake=this.crossScreen.shake(b.gameMs,quiet);
    const actors:{depth:number;draw:()=>void}[]=[];
    for(const camp of b.camps){
      const p=this.point(camp),active=camp.id===this.selected||camp.id===this.gesture?.source;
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
      const scale=age>=0&&age<200?captureScale(age,reduced||crowded||!capture?.strength):hitScale(hitAge,reduced||crowded);
      if(camp.id===alert.campId)drawThreatRing(this.ctx,p,b.gameMs,reduced,alert.emphasized);
      if(capture?.strength&&camp.owner&&!crowded){
        const strength=capture.strength*Math.min(1,k);
        drawCaptureWave(this.ctx,p,camp.owner,age,reduced,strength);
        drawCaptureGlow(this.ctx,p,camp.owner,age,reduced,strength);
      }
      actors.push({depth:visual.feet,draw:()=>{
        this.ctx.save();if(this.card&&!validCities.has(camp.id))this.ctx.globalAlpha*=.7;
        if(fieldShake)this.ctx.translate(fieldShake,fieldShake*.5);
        const shake=hitAge===undefined?0:impactFrame(1,hitAge,reduced||crowded)?.offsetX??0;
        // Keep the touch-size floor in campVisual, but fit the painted city to the board
        // on very short screens. Scale around its feet so roads and labels stay put.
        const {feet,fit}=visual;
        this.ctx.translate(p.x+shake,feet);this.ctx.scale(fit*scale,fit*(age>=0&&age<200?2-scale:scale));this.ctx.translate(-p.x,-feet);
        const aim=towerAims.get(camp.id);
        drawFieldCity(this.ctx,p.x,visual.y,visual.size,camp,!!b.tuningVersion,b.gameMs,reduced||crowded,aim);
        if(camp.owner===null&&camp.garrison>0)this.drawNeutralSentry(p.x,feet,visual.scale,camp.type);
        const pulse=badges.get(camp.id)!.pulse;
        if(pulse?.kind==='grain'){
          const prop=CITY_FITTINGS[camp.tier].grain;
          const center={x:p.x+prop.x*visual.scale,y:visual.y+prop.y*visual.scale};
          drawCityAbilityPulse(this.ctx,center,'grain',b.gameMs-pulse.at,reduced||crowded,visual.scale);
        }
        const flash=upgradeAge===undefined?0:(camp.tier===3?.82:.58)*Math.max(0,1-upgradeAge/200);
        if((hitAge!==undefined||flash>0)&&!reduced&&!crowded){
          this.ctx.save();this.ctx.globalCompositeOperation='screen';this.ctx.globalAlpha*=hitAge===undefined?flash:.86*(1-hitAge/HIT_MS);
          drawFieldCity(this.ctx,p.x,visual.y,visual.size,camp,!!b.tuningVersion,b.gameMs,reduced,aim);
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
    for(const {army:a,point:p,march,angle,formation,walked} of moving){
      this.ctx.save();
      const phase=[...a.id].reduce((n,c)=>(n*31+c.charCodeAt(0))%997,0)/997;
      if(a.inspired&&animateMarch&&trailSlots>0){
        drawCityAbilityPulse(this.ctx,p,'drum',(b.gameMs-a.departedAtMs)%1200,false,.68);
        trailSlots--;
      }
      const cost=march?6:3,showTrail=animateMarch&&trailSlots>=cost;
      if(showTrail)trailSlots-=cost;
      const rear=march&&showTrail&&formation.length>1?Math.min(22,distance(p,formation[formation.length-1]!.point)):0;
      marchTrail(this.ctx,p,angle,a.faction,walked,quiet,!showTrail,march,!guidedRoutes.has(`${a.faction}:${a.sourceId}:${a.targetId}`),rear);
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
        marchingSoldier(this.ctx,member.point.x,member.point.y,a.troopType,a.faction,member.scale,animateMarch?Math.sin(walked/2.75+phase*6.28+i)*(march?1:.8):0,i===0?bowLifts.get(a.id)??0:0,Math.cos(angle)<-.1?-1:1,infantryDistanceFrame(walked,i,animateMarch,phase));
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
      drawCampActivity(this.ctx,p,camp,b.gameMs,Math.min(1.15,k),quiet,crowded||camp.feintUntil>b.gameMs,!musterFull(camp));
    }
    for(const {event:e,created,uniform}of this.effects){
      if(e.type!=='army-loss'||created>b.gameMs||b.gameMs-created>=300)continue;
      const army=b.armies.find(a=>a.id===e.targetId),unit=uniform??army;
      const hit=e.reason==='barrage'?e.position:army&&armyPosition(army,b.gameMs);
      if(!unit||!hit)continue;
      const p=this.point(hit);
      soldierHit(this.ctx,p.x,p.y,unit.troopType,unit.faction,b.gameMs-created,quiet||crowded);
    }
    this.drawCombatAccents(accents);
    this.particles.draw(this.ctx,b,this.board.x,this.board.y,k,!!s.profile?.settings.reducedMotion||crowded,this.project);
    for(const camp of b.camps){
      const capture=captures.get(camp.id);
      if(!capture||!camp.owner||crowded||capture.age>=CAPTURE_MS)continue;
      const p=this.point(camp),size=fxScale*32;
      const roof=Math.max(fireTop+size*.85,this.campVisual(camp).roof);
      drawCaptureFlag(this.ctx,p.x,roof,camp.owner,capture.change,capture.age,quiet||!capture.strength,fxScale);
      obstacles.push({x:p.x-size/2,y:roof-size*.85,w:size,h:size});
    }
    const maneuver=g&&(this.card==='ambush'||this.card==='recall')?this.maneuverTarget(this.card,g.point.x,g.point.y):null;
    if(!groundAmbush)this.drawAmbushes(obstacles,maneuver);
    if(this.card==='recall')for(const {army:a,point} of moving)if(!recallReason(b,a.id,'P')){
      // drawStrategyTarget normally lifts the ring by five pixels above a city's foot.
      const target=spaced?{x:point.x,y:point.y+5}:point;
      drawStrategyTarget(this.ctx,target,b.gameMs,quiet,maneuver===a.id ? .78 : spaced?Math.min(.6,.4*k):.6);
    }
    this.crossScreen.drawProjectiles(this.ctx,b,this.board.x,this.board.y,k,w,top+104,h-bottom-footer,!!s.profile?.settings.reducedMotion,this.project);
    this.strategyFeedback.draw(this.ctx,b,this.board.x,this.board.y,k,w,h-bottom-footer+1-fieldOrderLift(h,top,bottom),!!s.profile?.settings.reducedMotion,top+104,this.project);
    // A rear rank walking past the leader must not cover the drum or march cue.
    for(const {army:a,anchor,march,status,unitScale,feetOffset} of moving){
      if(!crowded){
        this.ctx.save();
        this.ctx.translate(anchor.x*(1-unitScale),anchor.y*(1-unitScale)+feetOffset);
        this.ctx.scale(unitScale,unitScale);
        drawArmyScale(this.ctx,anchor,a.remainingCount,a.faction,!!a.inspired,march,b.gameMs,quiet,a.faction==='P'?s.profile?.cosmetics?.banner:undefined,status);
        this.ctx.restore();
      }
      else if(!labels.has(a.id))flag(this.ctx,anchor.x-6,anchor.y-19,4,a.faction);
    }
    for(const {army:a,anchor,sideCue,angle}of moving){const r=labels.get(a.id);if(!r)continue;
      const hit=this.effects.filter(({event:e,created})=>e.type==='army-loss'&&e.reason!=='barrage'&&e.reason!=='ambush'&&e.targetId===a.id&&created<=b.gameMs&&b.gameMs-created<300).reduce((n,{event:e})=>n+(e.amount??0),0);
      const side=markerSide.get(a.id)!,x=side<0?r.x:r.x+r.w-MARCH_MARK_WIDTH;
      const ink=a.faction==='P'?'#FFE4A2':'#FFF5E0';
      this.fieldText(FIELD_SIDE[a.faction][0]!,x+6,r.y+r.h/2,11,ink);
      this.fieldText('→↘↓↙←↖↑↗'[(Math.round(angle*4/Math.PI)+8)%8]!,x+18,r.y+r.h/2,12,ink);
      const cloth={...r,x:r.x+(side<0?MARCH_MARK_WIDTH:0),w:r.w-MARCH_MARK_WIDTH};
      drawArmyPennant(this.ctx,cloth,anchor,a.faction,a.remainingCount,hit,!!a.inspired);
      if(sideCue)this.fieldText(sideCue,r.x+r.w/2,r.y+r.h+5,11,'#FFE096');
      if(hit)this.text(`−${hit}`,r.x+r.w/2,r.y>=bounds.y+18?r.y-8:r.y+r.h+9,12,COLORS.enemy1,700,'center');
    }
    for(const camp of b.camps){
      const p=this.point(camp),active=camp.id===this.selected||camp.id===this.gesture?.source;
      const owner=camp.owner?factionOf(b,camp.owner):undefined,reduced=!!s.profile?.settings.reducedMotion;
      const badge=badges.get(camp.id)!;
      const {pulse}=badge;
      if(pulse&&pulse.kind!=='grain')drawCityAbilityPulse(this.ctx,p,pulse.kind,b.gameMs-pulse.at,reduced||crowded,fxScale);
      drawCityPlaque(this.ctx,badge,camp,campCapacity(camp,owner),b.gameMs,reduced,active,upgradeTargets.has(camp.id));
      const depot=depotName(camp);
      if(camp.id===GATE_ID)this.fieldText('虎牢关',p.x-42,p.y+13,12,'#FFE9AA');
      if(depot)this.fieldText(depot,depotLabelX(p.x,w,k),p.y+13,12,'#FFE9AA');
      const items=statuses.get(camp.id)!;
      for(const item of items){
        this.ctx.font='600 11px sans-serif';
        const left=item.x-this.ctx.measureText(item.value).width/2-1;
        cardSymbol(this.ctx,left-(item.label?11:0),item.y,4.5,item.symbol);
        if(item.label)this.fieldText(item.label,left+6,item.y,10,item.symbol==='feint'?'#ffac74':'#f1d9a4');
        this.fieldText(item.value,item.x+(item.label?17:5),item.y,11,'#D6C5A4');
      }
      if(camp.owner==='P'&&camp.id===alert.campId){
        const threat=b.armies.some(a=>a.targetId===camp.id&&a.faction!==camp.owner);
        if(threat)this.fieldText(owned===1?'末城受袭':'大军压境',p.x,items.length||s.puzzleRun?p.y-40:p.y+53,11,'#FF9473');
      }
    }
    const departures=this.drawEffects(bounds,[...obstacles,...labels.values(),...moving.map(({point:p})=>({x:p.x-10,y:p.y-22,w:20,h:32}))],accents);
    for(const camp of b.camps){const departure=departures.get(camp.id);if(departure&&camp.owner){const p=this.point(camp);departureAccent(this.ctx,p.x,p.y,this.point(departure.target),camp.owner,departure.age*160/450);}}
    if(!interactive){
      if(b.result){
        drawFieldOrderRack(this.ctx,w,fy,h);
        this.text(s.puzzleRun?'保存残局成绩…':resultTitle(b.result)+' · 保存中…',w/2,fy+30,18,'#FFE09A',650,'center');
      }
      this.nightPanel=nightPanel;return;
    }
    for(const [campId,r]of upgradeTargets){
      const camp=b.camps.find(c=>c.id===campId)!,id=`upgrade-camp-${campId}`;
      const tier=camp.tier,matchId=b.id;
      drawUpgradeArrow(this.ctx,r.arrow,b.gameMs,!!s.profile?.settings.reducedMotion,g?.region?.id===id);
      const {cost}=upgradeRule(b,camp,factionOf(b,camp.owner));
      this.regions.push({id,label:`轻点金箭头升级${this.campName(camp)}，消耗 ${cost} 兵`,...r,run:()=>this.commitUpgrade(campId,tier,matchId)});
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
      this.box(x,y,60,18,'#30271FEF',3,'#B99A60');this.text('已设续派 ›',x+30,y+9,10,'#EED7A5',550,'center');
      if(interactive&&!this.card&&!g?.drag)this.regions.push({id:`relay-mark-${camp.id}`,label:'已设续派，点选取消或从此城拖兵覆盖',x,y:y-10,w:60,h:44,run:()=>this.showCityHint(camp.id)});
    }
    const drill=drillStep(b);
    const notice=Date.now()<this.toastUntil?this.toastText:'';
    const combos=s.match!.review?.combos,latest=combos?.[combos.length-1];
    const combo=latest&&b.gameMs-latest.atMs<1800&&!this.card&&!selected&&!g?.inspect?COMBOS[latest.id].join(' · '):'';
    const feedback=notice||combo||(s.busy?'保存中…':'');
    if(!preview&&map.tutorial&&!drill){this.ctx.fillStyle='#D7C5A1F2';this.ctx.fillRect(0,fy,w,footer+bottom);}
    else drawFieldOrderRack(this.ctx,w,fy-lift,h);
    if(preview){
      if(!map.tutorial||drill)this.battleCards(fy,false);
      // A relay commits only the first leg. Do not compare its ETA with arrivals at the final city.
      const destination=preview.valid?previewTarget:null,arrival=b.gameMs+preview.travelMs;
      const incoming=destination?incomingSummary(b,destination):null;
      const late=destination&&b.deadlineMs!==null&&arrival>b.deadlineMs;
      const aid=late?undefined:incoming?.reinforcement;
      const relayGuidance=!!via||!!g?.relayCandidate;
      const heading=preview.valid?`${this.campName(source!)}出征 ${preview.sent} / 留守 ${preview.retained}${relayGuidance?(via?' · 中转已选':' · 转接蓄力'):'（拖回取消）'}`:`${this.campName(source!)}出征 ${preview.sent}（留守 ${preview.retained}）`;
      const race=late?'预计超过本局时限':aid?`${FIELD_SIDE[aid.faction]}援军 ${aid.remainingCount} 兵 · ${arrivalComparison(aid.arrivalAtMs-arrival)}`:'';
      const fire=!late&&destination&&destination.feintUntil>b.gameMs?(destination.feintUntil>arrival?'抵达时火攻仍有效':'抵达时火攻已结束'):'';
      const risks=[preview.ambushed?'伏兵减速':'',fire].filter(Boolean).join(' · ');
      const volley=preview.volleyDamage===null?'':`齐射基础 ${preview.volleyDamage} 兵`;
      const charge=preview.chargeBonus===null?'':`突击 +${preview.chargeBonus}`;
      const damage=destination&&!relayGuidance&&(volley||charge)?[volley,charge].filter(Boolean).join(' · ')+'（减伤前）':'';
      const committed=incoming?.ownTroops?`我方在途 ${incoming.ownTroops} 兵`:'';
      const override=preview.valid&&!relayBusy&&b.armies.some(a=>a.relayTargetId&&(a.sourceId===source!.id||a.targetId===source!.id));
      const lines=[heading,override?'出兵将取消原续派':'',preview.reason,committed,race,risks,damage].filter(Boolean);
      const size=w<340?12:14,pitch=compactStatus?14:16;
      const height=lines.length*pitch+(compactStatus?4:8);
      const lower=fy-lift-height-(spaced?3:10);
      // Borrow the statistics strip while dragging across the bottom row. Keep the drop site clear.
      const above=!!target&&this.point(target).y+36>lower;
      const y=above?top+42:lower;
      if(above){this.ctx.fillStyle='#211D18';this.ctx.fillRect(0,y,w,Math.max(40,height));}
      this.box(8,y,w-16,height,'rgba(20,18,14,0.85)',4,'#B99A60');
      lines.forEach((line,i)=>{
        const ink=i===0?'#FFF1CF':!preview.valid?'#FFB199':line===race?'#FFDB83':'#E4D6B9';
        this.text(line,w/2,y+height/2+(i-(lines.length-1)/2)*pitch,line===damage?11:size,ink,i===0||line===race?650:500,'center');
      });
      if(destination&&target){
        const close=aid&&aid.arrivalAtMs!==arrival&&Math.abs(aid.arrivalAtMs-arrival)<100;
        const march=this.card==='march';
        const digits=close||march&&(preview.normalMs/1000).toFixed(2)===(preview.travelMs/1000).toFixed(2)?3:march?2:1;
        const seconds=(ms:number)=>(ms/1000).toFixed(digits);
        const eta=march?`普通 ${seconds(preview.normalMs)} → 急行 ${seconds(preview.travelMs)} 秒`:`到达 ${seconds(preview.travelMs)} 秒`;
        const c=this.ctx,threat=preview.towerIds.map(id=>weaponOf(b,b.camps.find(c=>c.id===id)!));
        const danger=threat.includes('stone')?'stone':threat.includes('fire')?'fire':threat[0];
        const other=incoming?.attacker,third=other&&destination.owner&&destination.owner!=='P';
        const warning=other?`${third?'第三方 ':''}${FIELD_SIDE[other.faction]} ${other.remainingCount} 兵 ${((other.arrivalAtMs-b.gameMs)/1000).toFixed(1)} 秒到`:
          aid?`援军 ${seconds(aid.arrivalAtMs-b.gameMs)} 秒到`:
          incoming?`${incoming.teams>1?'首队':FIELD_SIDE[incoming.faction]} ${incoming.count} 兵 ${(incoming.etaMs/1000).toFixed(1)} 秒到`:'';
        const warnings=[danger?`当心${CITY_ABILITIES[danger].name}`:'',warning].filter(Boolean).join(' · ');
        let relayLines:string[]=[];
        if(relayBusy)relayLines=w<340?['中转城已有续派','请先取消']:['中转城已有续派，请先取消'];
        else if(relayValid)relayLines=w<340?['松手设续派','抵达后再派半数']:['松手续派 · 抵达后再派半数'];
        else if(target===via)relayLines=w<340?['继续划向邻城','此处松手仅援兵']:['继续划向邻城，此处松手仅援兵'];
        else if(via)relayLines=w<340?['移到中转邻城','此处松手取消']:['移到中转邻城，此处松手取消'];
        else if(g?.relayCandidate)relayLines=w<340?['在己城稍停','金环满再继续拖']:['在己城稍停，金环满再继续拖'];
        const kind=roadKind(b.topology,source!.id,destination.id);
        const terrain=kind==='plain'?'':(kind==='post'?'驿道':kind==='ford'?'浅滩':'山道')+' '+ROAD_SPEED[kind]+'% · ';
        const targetLines=[terrain+eta,...relayLines,...(warnings?[warnings]:[])];
        c.save();c.font=`700 ${size}px sans-serif`;
        const from=this.point(source!),to=this.point(destination);
        const anchor={x:(from.x+to.x)/2,y:(from.y+to.y)/2};
        const protectedBadges=b.camps.map(camp=>{const a=badges.get(camp.id)!;return {x:a.left-4,y:a.y-35,w:a.right-a.left+30,h:51};});
        if(relayBusy)protectedBadges.push(this.relayMarker(via));
        const bubbleTop=above?Math.max(top+84,y+height+4):top+84,bubbleBottom=above?fy-lift-10:y-8;
        const width=Math.min(w-16,Math.max(...targetLines.map(line=>c.measureText(line).width))+8),boxHeight=targetLines.length*18+2;
        const vertical=Math.abs(to.y-from.y)>Math.abs(to.x-from.x);
        const alongX=vertical?width/2+12:0,alongY=vertical?0:boxHeight/2+12;
        const options=[1,-1].map(side=>({x:anchor.x-width/2+side*alongX,y:anchor.y-boxHeight/2-side*alongY,w:width,h:boxHeight}));
        const avoid=[...protectedBadges,...labels.values()],nearObstacles=[...obstacles,...labels.values()];
        const near=options.find(r=>r.x>=8&&r.x+width<=w-8&&r.y>=bubbleTop&&r.y+boxHeight<=bubbleBottom&&!nearObstacles.some(o=>r.x+width>o.x&&r.x<o.x+o.w&&r.y+boxHeight>o.y&&r.y<o.y+o.h));
        const bubble=near??placeCampPopover(anchor,{x:8,y:bubbleTop,w:w-16,h:Math.max(28,bubbleBottom-bubbleTop)},protectedBadges,{w:width,h:boxHeight},avoid);
        targetLines.forEach((line,i)=>this.fieldText(line,bubble.x+bubble.w/2,bubble.y+10+i*18,size,line.includes('当心')?'#FFAA76':i?'#FFE4B2':'#FFF3C9'));
        c.restore();
      }
    }else if(this.card){
      const hintY=this.cardHintY;
      const target=g&&(!g.region||g.drag)?this.campAt(g.point.x,g.point.y):null;
      this.box(8,hintY,w-16,36,hintY<top+82?'#211D18':'#211D18E6',3,'#B99A60');
      this.regions.push({id:'card-hint',label:'用策提示',x:8,y:hintY,w:w-16,h:36,run:()=>{}});
      if(g?.drag&&g.region?.id===`card-${this.card}`)drawStrategyIllustration(this.ctx,g.point.x-18,g.point.y-44,36,32,this.card);
      const preview=maneuver?(this.card==='recall'?recallHint(b,maneuver):ambushHint(b,maneuver)):undefined;
      const hint=preview??(drill?drillCue(b,true):this.card==='recall'?`点在途己军回援 · 最高 ${RECALL.multiplier} 倍速\n回城减伤 ${RECALL.reduction}% · ${RECALL.guardMs/1000} 秒，与铁壁取高`
        :this.card==='ambush'?`点道路 · 中段设伏 ${AMBUSH.durationMs/1000} 秒，减速 ${AMBUSH.slowPercent}%\n首队折兵 ${AMBUSH.burstPercent}%（最多 ${AMBUSH.maximum} 兵）`
        :this.card==='march'?`从己城拖兵 · 首段最快 ${MARCH.multiplier} 倍\n突击 +${MARCH.chargePercent}%（≤${MARCH.maximum}），含战鼓 ≤${MARCH.combinedPercent}%`
        :target?cardTargetPreview(b,this.card,target).message
        :this.card==='feint'&&b.mapId==='A05'?`点敌营 · 压制 ${FEINT.durationMs/1000} 秒\n${SPREAD.delayMs/1000} 秒后同军邻船烧 ${SPREAD.durationMs/1000} 秒`
        :this.card==='feint'?`点敌营 · 压制 ${FEINT.durationMs/1000} 秒，每秒损失 ${FEINT.burnPerSecond} 兵`
        :this.card==='mobilize'?`点己营 · ${MOBILIZE.durationMs/1000} 秒额外征至多 ${MOBILIZE.budget} 兵`+(b.strategyVersion?'\n火攻期间暂停计时，结束后续征':'')
        :this.card==='barrage'?'点敌营施放箭雨\n相邻己城须有驻军且未受压制'
        :this.card==='rampart'?`点己营 · 铁壁减伤 ${RAMPART.durationMs/1000} 秒\n不防箭雨和火攻灼烧`
        :`点或拖到己营 · 最多补 ${SUPPLY_CAP} 兵`);
      const hintLines=this.lines(hint,w-84,12).slice(0,2);
      hintLines.forEach((line,i)=>this.text(line,20,hintY+(hintLines.length===1?18:10+i*16),12,'#E4D6B9',550));
      this.iconButton('cancel-card','取消',w-56,hintY-4,44,'close',()=>this.cancel());
      this.battleCards(fy);
    }else if(drill){
      const y=this.cardHintY;
      this.box(8,y,w-16,36,y<top+82?'#211D18':'#211D18ED',3,'#B99A60');
      this.text(drillCue(b,false),w/2,y+18,w<340?12:14,'#FFF1D4',550,'center');
      this.battleCards(fy);
    }else if(map.tutorial){
      const hint=cue?.message??(s.temporary?'临时练兵 · 无奖励':MAPS[b.mapId].description);
      this.paragraph(hint,20,fy+15,w-40,13,COLORS.ink,19);
    }else{
      this.battleCards(fy,true,opening?.order);
      // A short opening cue uses the spare strip above the orders, never a persistent panel.
      const waiting=!!s.puzzleRun?.waitingStart;
      if((waiting||(opening||b.gameMs<4500)&&!alert.campId)&&!g?.inspect&&!selected&&!feedback&&(waiting||(!spaced||badgeBottom+2<=cueTop)&&wallBottom+2<=cueTop)){
        const cueHeight=Math.max(20,Math.min(23,fy-lift-cueTop-2));
        const cueY=Math.min(cueTop,fy-lift-cueHeight-2);
        this.box(24,cueY,w-48,cueHeight,'#211D18DB',3,waiting?'#E5BD70':undefined);
        const first=main&&!b.hasPlayerDispatch&&!s.puzzleRun?stageGuide(b)?.first:undefined;
        this.text(waiting?'已暂停观察 · 首次下令或轻点开始计时':opening?.message??first??(s.puzzleRun?s.puzzleRun.puzzle.goal+' · 结算时归你即可':'拖动己城派兵 · 点金箭头升级 · 长按看策'),w/2,cueY+cueHeight/2,11,waiting?'#FFE59D':'#FFF1D4',waiting?600:500,'center');
        if(waiting)this.regions.push({id:'puzzle-begin',label:'开始残局计时',x:24,y:cueY,w:w-48,h:cueHeight,run:()=>{s.beginPuzzleClock();}});
      }
    }
      if(selected&&!this.card&&!g?.drag&&!this.campDetailsOpen)this.campSummary(selected,fy);
    this.decisiveAtmosphere.draw(this.ctx,b,w,h,top,quiet,compactStatus);
    this.crossScreen.drawEdges(this.ctx,b,w,h,quiet);
    if(feedback&&!this.modal&&!g?.drag&&!this.campDetailsOpen){
      const y=Math.min(cueTop,fy-lift-(this.card?26:18)),height=Math.min(24,fy-lift-y-(this.card?8:0)-1);
      const line=this.lines(feedback,w-40,12)[0]??'';
      this.box(12,y,w-24,height,'#211D18',3,'#B99A60');
      this.text(line.length===feedback.length?line:line+'…',w/2,y+height/2,12,'#FFF1D4',550,'center');
      if(notice)this.regions.push({id:'battle-notice',label:'收起提示',x:12,y,w:w-24,h:height,run:()=>{this.toastUntil=0;}});
    }
    if(g?.inspect){
      const id=g.inspect,d=strategyDetail(id),left=cooldownLeft(b,factionOf(b,'P')!,id);
      const title=CARDS[id].name+' · 冷却 '+tacticCooldown(b,id)/1000+' 秒 · '+(left?'剩余 '+Math.ceil(left/1000)+' 秒':'可施策');
      const size=w<320?12:13;
      const lines=this.lines([d.target,d.summary,d.note].join('\n'),w-44,size);
      const height=42+lines.length*19,y=fy-lift-height-22;
      this.box(12,y,w-24,height,'#211A14FA',5,'#BE995B');
      this.text(title,w/2,y+18,13,'#FFDB91',700,'center');
      lines.forEach((line,i)=>this.text(line,w/2,y+41+i*19,size,'#FFF1D4',500,'center'));
    }
    this.nightPanel=nightPanel;
  }
  private battleCards(fy:number,interactive=true,suggested?:ActiveCardId):void{
    const s=this.session,b=s.match!.battle,w=this.viewport.width,lift=fieldOrderLift(this.viewport.height,this.viewport.top,this.viewport.bottom);
    const step=drillStep(b),compact=!step,actor=factionOf(b,'P')!;
    const ids=step?DRILL_ORDERS:equippedOrders(b,actor);
    const c=this.ctx,cw=compact?(w-16)/(s.puzzleRun?Math.max(3,ids.length):6):(w-36)/2,height=54+lift,reduced=!!s.profile?.settings.reducedMotion;
    for(const [i,id]of ids.entries()){
      const x=compact?(w-ids.length*cw)/2+i*cw:14+i*(cw+8),y=this.orderY(id,fy+1-lift);
      const left=cooldownLeft(b,actor,id),ready=orderReady(b,actor,id),seconds=Math.ceil(left/1000);
      const pressed=this.gesture?.region?.id===`card-${id}`&&!this.gesture.drag,top=y+(pressed&&!reduced?2:0);
      const layout=compact?'compact':'wide',cx=x+cw/2;
      const held=this.gesture;
      // Latch only a stationary hold. After inspection even a release over a target is read-only.
      if(interactive&&compact&&held&&pressed&&this.now-held.started>=500)held.inspect=id;
      drawOrderCard(c,x,y,cw,height,id,this.card===id,pressed,step?step===id:ready,reduced,layout);
      if(id===suggested){
        c.save();c.strokeStyle='#FFE59D';c.lineWidth=2;c.strokeRect(x+2,top+2,cw-4,height-4);c.restore();
      }
      if(step){
        const tx=x+cw*.68,current=step===id;
        this.text(CARDS[id].name,tx,top+height*.34,cw<140?13:16,current?'#FFF3D2':'#D1C4AF',700,'center',true);
        this.text(current?this.card===id?'已选中':'点击施策':left?'已施放':'下一步',tx,top+height*.68,12,current?'#FFDC8F':'#B9AA97',500,'center');
        if(!current)continue;
      }else{
          this.text(CARDS[id].short,cx,top+13,cw<54?12:14,ready?'#FFF3D2':'#EBE3D6',700,'center',true);
          this.dimOtherOrder(id,x,top,cw,height);
        drawOrderCooldown(c,x,top,cw,height,left,tacticCooldown(b,id),actor.orders?.readyAt[id]??0,b.gameMs,reduced,layout);
          this.strategyFeedback.drawSlot(c,id,b.gameMs,x,top,cw,height,reduced);
      }
      if(interactive)this.regions.push({id:`card-${id}`,label:`${CARDS[id].name}，${ready?this.card===id?'已选中':'可施策':`冷却 ${seconds} 秒`}`,x,y,w:cw,h:height,run:()=>{
        this.lastCityTap=null;
        const live=s.match!.battle;
        if(!orderReady(live,factionOf(live,'P')!,id)){this.card=null;this.notify('策略正在冷却');return;}
        this.selected=null;this.inputVersion++;this.card=this.card===id?null:id;
      }});
    }
  }
  private targetHalo(p:Point,color:string,active:boolean):void{
    const c=this.ctx;c.save();c.strokeStyle=color;c.fillStyle=color+(active?'25':'14');c.lineWidth=active?2.5:1.5;
    c.beginPath();c.ellipse(p.x,p.y+9,32,18,0,0,Math.PI*2);c.fill();c.stroke();
    for(const side of [-1,1]){c.beginPath();c.moveTo(p.x+side*38,p.y+9);c.lineTo(p.x+side*33,p.y+9);c.stroke();}c.restore();
  }
  private showCityHint(campId:string):void{
    if(!this.session.match?.battle.camps.some(c=>c.id===campId))return;
    this.selected=campId;this.cityHintUntil=this.now+2800;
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
    if(camp.id===GATE_ID)return '虎牢关';
    if(linkedShips(camp.id).length)return (['北首船','北中船','南中船','南首船'][Number(camp.id.slice(-1))-5])+' · '+CAMP_CONFIG[camp.type].name;
    return camp.type==='fort'?'铁卫营':CAMP_CONFIG[camp.type].name;
  }
  private drawNeutralSentry(x:number,feet:number,scale:number,type:Camp['type']):void{
    const c=this.ctx,mounted=type==='relay';
    const w=mounted?25:type==='barracks'?16:19,h=mounted?25:type==='barracks'?24:23;
    const sprite=`unit-${CAMP_CONFIG[type].troop}` as const;
    c.save();c.translate(x+18*scale,feet-scale);c.scale(-scale,scale);c.globalAlpha*=.92;
    c.shadowColor='#140F0AB8';c.shadowBlur=2;c.shadowOffsetY=1;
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
  private campSummary(camp:Camp,_y:number):void{
    const battle=this.session.match!.battle,ready=this.campUpgradeReady(camp);
    if(!ready&&this.now>=this.cityHintUntil)return;
    const {width:w,top}=this.viewport,compact=w<340;
    const y=top+(spacedSites(battle.topology)||this.boardScale<.7?41:82);
    const relay=battle.armies.some(a=>a.faction==='P'&&a.relayTargetId&&(a.sourceId===camp.id||a.targetId===camp.id));
    const actionWidth=ready?(compact?88:106):0,secondaryWidth=relay?76:compact?46:56;
    const secondaryX=w-16-secondaryWidth-actionWidth-(ready?5:0),textWidth=secondaryX-26;
    const kind=camp.ability;
    const heading=this.campName(camp)+(kind?' · '+(depotName(camp)||CITY_ABILITIES[kind].name):'')+(isStrategicCity(battle,camp)&&!compact?' · 重城':'');
    const detail=cityEffect(battle,camp)+(relay?' · 到达后另派半数':'');
    const lines=this.lines(detail,textWidth,11);
    const height=Math.max(46,30+lines.length*15),buttonY=y+(height-44)/2;
    this.box(12,y,w-24,height,'#25251E',4,'#B99A6099');
    this.text(heading,22,y+15,Math.min(compact?12:14,textWidth/heading.length),'#FFF1CC',700);
    lines.forEach((line,i)=>this.text(line,22,y+34+i*15,11,'#E3D3B2',500));
    if(relay)this.button('cancel-relay','取消续派',secondaryX,buttonY,secondaryWidth,44,()=>{this.lastCityTap=null;void this.session.action({kind:'cancel-relay',targetId:camp.id});},'secondary');
    else this.button('open-camp-details','详情',secondaryX,buttonY,secondaryWidth,44,()=>{this.campDetailsOpen=true;},'quiet');
    if(ready)this.upgradeButton(camp,w-16-actionWidth,buttonY,actionWidth,44);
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
    const incoming=b.factions.flatMap(f=>{
      const teams=b.armies.filter(a=>a.targetId===camp.id&&a.faction===f.id&&a.remainingCount>0);
      if(!teams.length||f.eliminated)return [];
      const troops=teams.reduce((n,a)=>n+a.remainingCount,0);
      const first=Math.min(...teams.map(a=>a.arrivalAtMs));
      const eta=(Math.ceil(Math.max(0,first-b.gameMs)/100)/10).toFixed(1);
      return [`${FIELD_SIDE[f.id]} ${count(troops)} · ${eta} 秒`];
    });
    const {width:w,height:h,top,bottom}=this.viewport,pw=Math.min(320,w-24);
    const kind=camp.ability,suppressed=camp.feintUntil>b.gameMs;
    const notes=kind?this.lines(cityEffect(b,camp,true),pw-28,11):[];
    if(b.engagementVersion===1&&camp.type==='fort'){
      const protection=kind==='wood'&&!suppressed?'，与拒马木垒取较高值':'';
      notes.push(`${camp.owner?'铁卫':'占领后铁卫'}减伤 ${ENGAGEMENT_V1.guardReductionPercent}%${protection}`);
    }
    if((camp.rampartUntil??0)>b.gameMs)notes.push(`${suppressed?'铁壁减弱，仍有减伤':'铁壁生效中'} · 剩 ${Math.ceil((camp.rampartUntil!-b.gameMs)/1000)} 秒`);
    if((camp.recallUntil??0)>b.gameMs)notes.push(`回防减伤 ${RECALL.reduction}% · 剩 ${Math.ceil((camp.recallUntil!-b.gameMs)/1000)} 秒，与铁壁取高`);
    if(b.strategyVersion&&suppressed&&camp.mobilizeUntil>b.gameMs)notes.push('征兵计时暂停，火攻结束后继续');
    const ph=230+notes.length*16+(incoming.length?Math.ceil(incoming.length/2)*18+26:0);
    const x=(w-pw)/2,y=Math.min(h-bottom-ph-6,Math.max(top+82,Math.min(top+130,h-bottom-ph-76))),left=x+14,right=x+pw-14;
    const close=()=>{this.campDetailsOpen=false;this.selected=null;};
    this.regions=[{id:'camp-dismiss',label:'关闭营地详情',x:0,y:top,w,h:h-top-bottom,run:close},{id:'camp-detail-surface',label:'营地详情',x,y,w:pw,h:ph,run:()=>{}}];
    const previousNight=this.nightPanel;this.nightPanel=true;
    this.box(x,y,pw,ph,'#211E19E8',4,'#C2A36A');
    this.text('兵种 '+CAMP_CONFIG[camp.type].troopName,left,y+24,pw<300?13:15,'#FFF0CF',700);
    this.text(`${camp.tier} 级`,left+(pw<300?84:106),y+24,13,'#ECD3A0',600);
    this.text(factionName(camp.owner),x+pw-46,y+24,pw<300?10:12,'#ECD3A0',500,'right');
    this.text('×',x+pw-23,y+23,24,'#F4E3BD',500,'center');
    this.regions.push({id:'close-camp',label:'关闭营地详情',x:x+pw-48,y,w:48,h:44,run:close});
    const owner=factionOf(b,camp.owner),capacity=campCapacity(camp,owner);
    const rate=this.campRate(camp,capacity),bar=right-left,filled=bar*Math.min(1,camp.garrison/capacity);
    this.text('驻军 / 容量',left,y+54,13,'#DCCCAA',550);
    if(this.aiming)this.text(`减速 ×${AIM_SPEED_PERCENT/100}`,x+pw/2,y+54,11,'#FFE0A0',550,'center');
    this.text(`${camp.garrison} / ${capacity}`,right,y+54,17,'#FFF5D8',700,'right');
    this.box(left,y+70,bar,8,'#0E0B09B8',4,'#AC926C66');
    if(filled>0)this.box(left,y+70,filled,8,factionColor(camp.owner),4);
    const col=(bar-8)/2,mid=left+col/2,other=right-col/2;
    for(const cx of [mid,other])this.box(cx-col/2,y+92,col,66,'#FFF1CC10',4,'#E5BD703D');
    this.text('产兵速率',mid,y+108,12,'#DCCCAA',500,'center');
    this.text(`${rate.toFixed(2)} 兵/秒`,mid,y+135,16,'#FFF4D3',700,'center');
    this.text(suppressed&&kind?'压制中':'城防能力',other,y+108,12,suppressed&&kind?'#FFAB80':'#DCCCAA',500,'center');
    const defense=kind?depotName(camp)||CITY_ABILITIES[kind].name:'无城防设施';
    const defenseSize=Math.min(16,Math.floor((col-(kind?36:8))/defense.length));
    if(kind)drawCityAbilityBadge(this.ctx,{x:other-defense.length*defenseSize/2-3,y:y+135},kind,suppressed);
    this.text(defense,other+(kind?14:0),y+135,defenseSize,'#FFF4D3',700,'center');
    notes.forEach((line,i)=>this.text(line,left,y+173+i*16,11,'#DCCCAA'));
    const incomingY=y+174+notes.length*16;
    if(incoming.length)this.text('来兵合计 · 首队预计抵达',left,incomingY,11,'#DCCCAA',500);
    incoming.forEach((label,i)=>this.text(label,left+(i%2)*(col+8),incomingY+18+Math.floor(i/2)*18,pw<300?11:12,'#EDCD8D',600));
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
    if(e.type==='arrival'||e.type==='capture')return e.type==='capture'?1100:900;
    if(e.type==='tower-shot'&&(e.ability==='tower'||e.ability==='stone'||e.ability==='fire'))return CITY_HIT_MS[e.ability];
    if(['capture','dispatch','arrival','tower-shot','volley'].includes(e.type))return tacticalDuration(e.type);
    if(e.type==='card')return tacticImpactDuration(e.reason);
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
      }else if(target&&e.type==='card'){drawTacticImpact(this.ctx,this.point(target),target,e,age,reduced||crowded,Math.max(.75,Math.min(1.12,this.board.k)));
      }else if(e.type==='tower-shot'||e.type==='volley'){
        const from=e.type==='volley'?e.position:source,to=e.type==='volley'?target:e.position;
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
    }
    const receipts:{id:string;point:Point;width:number;amount:number;at:number;stone:boolean}[]=[];
    this.ctx.font='700 15px sans-serif';
    for(const {event:e,created} of this.effects){
      if(e.type!=='army-loss'||!e.position||!e.amount||now<created||now-created>=700)continue;
      if(e.reason==='tower-shot'&&b.armies.some(a=>a.id===e.targetId))continue;
      const p=this.point(e.position);
      // Search from the timer side, opposite the column counts on steep roads.
      const offset=e.reason==='ambush'?(p.x<this.viewport.width/2?-28:28):0;
      receipts.push({id:`army:${e.id}`,point:{x:p.x+offset,y:p.y-19},width:this.ctx.measureText(`-${e.amount}`).width+6,amount:-e.amount,at:created,stone:false});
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
          // Incoming armies can occupy every roof position. Keep the committed supply visible.
          let r=placeUpgradeCost(camp.id,x,roof,width,bounds,obstacles);
          if(!r&&supply){
            const badge=this.campBadge(camp),below=badge.y+badgeRadius(camp.tier)*badge.scale+22;
            r=placeArmyLabels([{id:camp.id,point:{x,y:roof},width,below}],bounds,obstacles,true).get(camp.id);
          }
          ctx.font='700 15px sans-serif';
          if(!r)continue;
          obstacles.push(r);
          const rise=reduced?0:8*(1-(1-Math.min(1,age/400))**2);
          ctx.save();ctx.globalAlpha*=reduced?1:Math.min(1,(700-age)/180);
          const y=r.y+r.h/2+4-rise;
          if(supply)this.fieldText('补',r.x+11,y,13,'#C8FFA0');
          this.fieldText(label,r.x+r.w/2+(supply?8:0),y,17,supply?'#C8FFA0':'#FFE496');ctx.restore();
          continue;
        }
        const stone=receipt.amount<0&&this.effects.some(({event:e,created})=>e.type==='tower-shot'&&e.ability==='stone'&&e.targetId===camp.id&&Math.abs(created-receipt.at)<400);
        receipts.push({id:`${camp.id}:${receipt.slot}`,point:{x:this.point(camp).x,y:roof-17-receipt.slot*25},width:this.ctx.measureText(label).width+6,amount:receipt.amount,at:receipt.at+receipt.delay,stone});
      }
    }
    this.ctx.font='700 11px sans-serif';
    const captions:{id:string;point:Point;width:number;label:string;at:number}[]=[];
    const totals:(typeof captions[number]&{below:number})[]=[];
    const captionCities=new Set<string>();
    for(const {event,created,owner,caption} of [...this.effects].reverse()){
      if(!caption||now<created||now-created>=900)continue;
      const camp=b.camps.find(c=>c.id===(event.type==='dispatch'?event.sourceId:event.targetId));
      if(!camp||event.type!=='dispatch'&&camp.owner!==owner)continue;
      // The city receipt already includes this hit. Never repeat a partial loss as a second total.
      if(event.type==='garrison-loss'&&event.reason==='volley'&&
        (now-created>=700||receipts.some(r=>r.amount<0&&r.id.startsWith(camp.id+':'))))continue;
      const label=caption;
      if(event.reason==='barrage'||chargeImpact(event)){
        const badge=this.campBadge(camp);
        totals.push({id:`impact:${event.id}`,point:this.point(camp),below:badge.y+badgeRadius(camp.tier)*badge.scale+7,width:this.ctx.measureText(label).width+12,label,at:created});
        continue;
      }
      if(captions.length>=4||captionCities.has(camp.id))continue;
      captionCities.add(camp.id);const badge=this.campBadge(camp);
      captions.push({id:`caption:${event.id}`,point:{x:badge.x-4,y:badge.y-45-(reduced?0:Math.min(16,(now-created)/50))},width:this.ctx.measureText(label).width+12,label,at:created});
    }
    // Keep resolved bonuses and totals legible alongside the actual losses.
    let area=bounds;
    if(totals.length||captions.length){
      const {top,height,bottom}=this.viewport,y=top+this.decisiveAtmosphere.statusTop(now,this.board.k<.8);
      area={...bounds,y,h:height-bottom-72-fieldOrderLift(height,top,bottom)-y};
    }
    if(totals.length){
      const spots=placeArmyLabels(totals,area,obstacles,true);
      for(const item of totals){
        const r=spots.get(item.id);if(!r)continue;
        this.ctx.save();this.ctx.globalAlpha*=reduced?1:Math.min(1,(900-now+item.at)/180);
        this.box(r.x,r.y,r.w,r.h,'#362117EB',4,'#D3A460');
        this.fieldText(item.label,r.x+r.w/2,r.y+12,11,'#FFE2A1');this.ctx.restore();obstacles.push(r);
      }
    }
    // Reserve damage numbers before descriptive captions compete for the same eaves.
    const placed=placeArmyLabels(receipts,bounds,obstacles);
    const captionPlaces=placeArmyLabels(captions,area,[...obstacles,...placed.values()]);
    for(const item of captions){const r=captionPlaces.get(item.id);if(!r)continue;
      this.ctx.save();this.ctx.globalAlpha*=reduced?1:Math.min(1,(900-now+item.at)/200);
      this.fieldText(item.label,r.x+r.w/2,r.y+12,11,'#FFE2A1');this.ctx.restore();obstacles.push(r);
    }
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
    const b=m.battle,daily=b.dailyAffix?DAILY_AFFIXES[b.dailyAffix]:null;
    const expired=s.expired&&!s.temporary,panelH=Math.min(h-top-bottom-24,(this.pauseDetailsOpen?(daily?584:474):340)+(expired?48:0));
    const pw=Math.min(296,w-32),x=(w-pw)/2,y=top+(h-top-bottom-panelH)/2;
    const previousNight=this.nightPanel;this.nightPanel=true;drawAncientPanel(this.ctx,x,y,pw,panelH);
    drawPanelTitle(this.ctx,x+14,y+16,pw-28,40);
    this.text(expired?'对局已超时':'已暂停',w/2,y+36,expired?21:25,COLORS.ink,650,'center',true);
    const clock=b.deadlineMs===null?`${battleMap(b).name} · ${time(b.gameMs)}`:`剩余 ${countdown(b.deadlineMs-b.gameMs)} · ${s.puzzleRun?.puzzle.goal??standingSummary(b)}`;
    this.text(clock,w/2,y+65,pw<270?12:13,COLORS.muted,500,'center');
    this.ctx.save();this.ctx.strokeStyle='#6e5d44';this.ctx.globalAlpha*=.65;this.ctx.lineWidth=1;
    this.ctx.beginPath();this.ctx.moveTo(x+30,y+79);this.ctx.lineTo(x+pw-30,y+79);this.ctx.stroke();this.ctx.restore();
    // The backdrop has no input regions; closing resumes only through the session transaction.
    this.text('×',x+pw-48,y+46.5,24,'#efe3c8',500,'center',true);
    this.regions.push({id:'back',label:expired?'关闭暂停面板并回首页':'关闭暂停面板并继续对战',x:x+pw-70,y:y+25,w:44,h:44,run:()=>{if(expired)void s.pause('home');else void s.resume();}});
    const contentTop=y+83,contentBottom=y+panelH-82,first=this.startScroll(contentTop,contentBottom);
    let row=contentTop+15-this.scroll;
    const danger=b.armies.filter(a=>a.faction!=='P'&&a.remainingCount>0&&b.camps.some(c=>c.id===a.targetId&&c.owner==='P'))
      .sort((a,z)=>a.arrivalAtMs-z.arrivalAtMs)[0];
    const threatened=danger&&b.camps.find(c=>c.id===danger.targetId);
    const direction=threatened?`${threatened.x<120?'左':threatened.x>240?'右':''}${threatened.y<180?'上':threatened.y>360?'下':'中'}`:'';
    const threat=threatened&&danger?`${FIELD_SIDE[danger.faction]} ${danger.remainingCount} 兵 ${(Math.ceil((danger.arrivalAtMs-b.gameMs)/100)/10).toFixed(1)} 秒后到${direction}${this.campName(threatened)}`:'暂无敌军进攻我方城池';
    const notice=expired?'超过 24 小时不能继续。结束本局不扣军功。回首页可保留本局。'
      :s.puzzleRun?(s.puzzleRun.practice?'残局练习':'残局挑战')+' · 退出不续局':s.temporary?'临时练兵 · 不影响原存档':threat;
    row=this.paragraph(notice,x+16,row,pw-32,13,COLORS.muted,20)+10;
    const gap=(pw-48)/(expired?2:3),actionsX=x+24;
    this.textButton('save-home',s.puzzleRun?'退出残局':s.temporary?'退出练兵':'回首页',actionsX,row,gap-4,44,()=>s.puzzleRun?void s.acknowledge('puzzle'):void s.pause('home'));
    this.textButton('pause-settings','设置',actionsX+gap,row,gap-4,44,()=>{if(s.puzzleRun)s.page='settings';else this.open('settings');});
    const run=s.puzzleRun;
    if(run)this.textButton('puzzle-restart','重试',actionsX+gap*2,row,gap-4,44,()=>s.startPuzzle(run.date,run.practice));
    else if(!expired)this.textButton('forfeit','放弃',actionsX+gap*2,row,gap-4,44,()=>this.confirmForfeit());
    row+=52;
    const half=(pw-56)/2;
    this.textButton('pause-details',this.pauseDetailsOpen?'收起军情':'查看军情 ›',actionsX,row,s.profile?half:pw-48,44,()=>{this.pauseDetailsOpen=!this.pauseDetailsOpen;this.scroll=0;});
    const lesson=LESSON_IDS.find(id=>id===b.mapId);
    if(s.profile)this.textButton('pause-help','帮助与规则',w/2+4,row,half,44,()=>this.showHelp(lesson?LESSON_CHAPTER[lesson]:0));
    row+=48;
    if(this.pauseDetailsOpen){
      const start=decisiveStart(b);
      if(!s.temporary&&!daily&&!m.challengeCode&&b.topology&&isPreset(b.topology)){
        row=this.paragraph(STAGE_GOALS[b.topology.template]+' · 同城比总兵力',x+18,row+5,pw-36,14,UI.text.gold,23);
        for(const st of battleStats(b))row=this.paragraph(`${FIELD_SIDE[st.faction]}　${st.camps} 城　${st.troops} 兵`,x+18,row+5,pw-36,13,UI.text.body,20);
      }
      if(!expired&&notice!==threat)row=this.paragraph(threat,x+18,row+5,pw-36,13,COLORS.muted,20);
      if(start!==null&&b.deadlineMs!==null){
        const stage=isDecisive(b)?'决战中':'决战';
        row=this.paragraph(`${stage} · 最后 ${(b.deadlineMs-start)/1000} 秒\n产兵 ×${DECISIVE_PRODUCTION} · 新出征移速 ×${DECISIVE_SPEED}`,x+18,row+5,pw-36,13,UI.text.gold,20)+8;
      }
      if(daily){
        this.text(`每日词缀 · ${daily.name}`,x+18,row+6,16,UI.text.gold,600);
        row=this.paragraph(daily.description,x+18,row+28,pw-36,14,UI.text.body,21)+5;
      }
      const levels=factionOf(b,'P')!.passives;
      const active=ALL_PASSIVE_IDS.filter(id=>(levels[id]??0)>0);
      if(!active.length)row=this.paragraph('本局暂无被动加成',x+18,row+5,pw-36,13,COLORS.muted,21);
      for(const id of active){
        const level=levels[id]??0,label=PASSIVE_LABEL[id];
        row=this.paragraph(`${CARDS[id].short} ${level} 层 · ${label} +${passivePercent(id,level,m.battle)}%`,x+18,row+5,pw-36,13,COLORS.muted,21);
      }
      this.text(`在途行军 ${m.battle.armies.length} 队`,x+18,row+22,13,COLORS.muted);row+=38;
    }
    this.endScroll(first,contentTop,contentBottom,row+4,x+pw-4);
    if(expired)this.button('forfeit','结束超时对局',x+30,y+panelH-78,pw-60,48,()=>this.confirmForfeit(),'danger');
    else this.button('resume','继续对战',x+30,y+panelH-78,pw-60,48,()=>void s.resume(),'primary');
    this.nightPanel=previousNight;this.ctx.restore();
  }
  private confirmForfeit():void{
    const formal=!this.session.temporary&&this.session.match?.rankedCommitment;
    const expired=this.session.expired&&!this.session.temporary;
    this.modal={danger:true,title:expired?'结束超时对局？':'放弃本局？',body:formal?'放弃不扣军功，不获兵法或周胜。':'本局不计军功。放弃后可重新练兵，不影响已保存的正式进度。',label:expired?'结束超时对局':'确认放弃',run:()=>void this.session.forfeit().then(()=>{if(this.session.page==='home')this.session.returnToConquest();})};
  }
  private toggleResultDetails():void{
    this.detailRevision++;
    if(!this.resultDetailsOpen)this.reportScroll=this.scroll;
    this.resultDetailsOpen=!this.resultDetailsOpen;
    this.scroll=this.resultDetailsOpen?0:this.reportScroll;
  }
  private result():void{
    const s=this.session,p=s.profile,record=s.temporary?null:p?.latestResult,r=s.temporary?s.temporary.battle.result:record?.result;
    const previous=!!record&&!!p?.activeMatch&&p.choice?.state!=='pending';
    const glory=r&&record?.modeId==='arena-four'?resultHighlight(r,record.highlight):null;
    const pending=!s.temporary&&p?.choice?.state==='pending';
    let rewardsOffset=0;
    const toggleDetails=()=>this.toggleResultDetails();
    const {width:w,height:h,top,bottom:safeBottom}=this.viewport,bottom=h-safeBottom,a=this.strategyArt,c=this.ctx;
    if(record&&p&&this.reportCache?.record!==record)this.reportCache={record,summary:conquestSummary(p,record)};
    const main=record?this.reportCache?.summary:undefined;
    const mood=main&&record?.openedStage?'win':resultMood(r);
    const shareable=!!r&&record?.modeId==='arena-four'&&!!(record.campaignCode||record.daily),footer=128;
    const invite=shareable&&(!record.daily||record.daily.date===s.today);
    const challenge=shareable?parseCampaign(record.challengeCode):null;

    drawReportScene(c,w,h,top,safeBottom,mood,this.resultDetailsOpen);this.strategyHeader(this.resultDetailsOpen?'战局复盘':previous?'上局战报':!r&&pending?'待领战赏':'战报',()=>{
      if(this.resultDetailsOpen)toggleDetails();else if(!s.busy&&!s.rewardBusy)void s.acknowledge();
    },false,GAME_TITLE);
    const start=top+62*w/375,contentBottom=bottom-footer,y=start-this.scroll;
    if(!r&&pending){
      // A saved reward can outlive the corresponding report.
      const first=this.startScroll(start,contentBottom);
      const end=this.reportRewards(y+10,start,contentBottom);
      this.endScroll(first,start,contentBottom,end);
      const selected=this.selectedChoice;
      if(selected)this.wide('claim',`领${CARDS[selected].short}回首页`,bottom-108,()=>{if(!s.busy&&!s.rewardBusy)void s.claim(selected);},true);
      this.textButton('result-home','稍后领取，回首页',20,bottom-54,w-40,44,()=>void s.acknowledge());
      return;
    }
    if(!r){
      const note=record?.settlementKind==='forfeit'?'本局已放弃，不扣军功，没有战赏或周胜。':'本局未产生战绩。';
      this.paragraph(note,28,y+30,w-56);this.wide('result-home','返回首页',bottom-70,()=>void s.acknowledge());return;}
    const first=this.startScroll(start,contentBottom),won=r.independentWinner==='P',tied=r.playerRank===1&&!won,compact=pending||contentBottom-start<440;
    const moreLessons=won&&record?.mapId==='L01'&&!previous&&!pending&&!s.canContinueChallenge;
    const heroH=compact?56:92,elapsed=Math.max(0,this.now-this.pageStarted),quiet=!!p?.settings.reducedMotion;
    const own=scoreOf(r),col=(w-56)/3,opponent=challenge?.score;
    const claimAction=record?.daily&&record.daily.date!==s.today?'领赏看今日图':challenge||record?.daily?'领赏再战此图':main?'领取并'+main.action:'领赏再战';
    let row=y+16;
    if(!this.resultDetailsOpen){
      if(main&&record){
        const short=contentBottom-start<470,dense=pending&&contentBottom-start<350;
        const inline=dense&&contentBottom-start<238,heading=dense?18:short?26:34;
        a.text(inline?main.title+' · '+main.rank:main.title,w/2,y+heading,inline?15:heading,UI.result[mood].title);
        row=y+heading+(inline?0:dense?21:short?29:45);
        if(!inline)a.text(main.rank,w/2,row,15,UI.text.body);
        if(previous){row+=22;a.text(`${beijingDateAt(record.settledAt)} · 结算时 ${record.rankPointsAfter} 军功`,w/2,row,13,UI.text.muted);}
        row+=dense?10:short?16:28;
        const panelH=dense?44:short?58:84;
        drawWarmCard(c,20,row,w-40,panelH);
        a.text(main.difference,w/2,row+panelH*.32,w<340?13:17,UI.text.title);
        const preview=record.openedStage?main.tip+' · '+STAGE_GUIDE[record.openedStage].tease:main.tip;
        a.text(preview,w/2,row+panelH*.69,w<340?12:15,UI.text.gold);
        row+=panelH+(dense?13:short?16:27);
        const rank=rankName(record.rankPointsAfter);
        const promotion=rankName(record.rankPointsBefore)!==rank?' · 晋升'+rank:'';
        const credit='军功 +'+record.rankDeltaApplied+promotion;
        a.text(credit,w/2,row,this.lines(credit,w-96,15).length>1?11:15,UI.text.gold);
        this.resultBadge(record.matchId,record.rankPointsBefore,record.rankPointsAfter,w-38,row,row-16);
        row+=dense?12:short?16:28;
        if(record.bonusMerit)row=this.paragraph(`激励军功 +${record.bonusMerit} · 已领取一次`,28,row+8,w-56,13,'#DEC18B',21)+10;
        else if(s.rewardsEnabled&&bonusAvailable(record)){this.button('reward-merit',s.rewardBusy?'激励处理中…':`${s.rewardDemo?'演示 · ':''}军功双倍领取 +${bonusAvailable(record)}`,24,row+6,w-48,44,()=>this.rewardPrompt('merit-double'),'secondary');row+=62;}
      }else{
        a.text(resultTitle(r),w/2,y+heroH*.42,compact?32:42,UI.result[mood].title);
        const date=record?`${beijingDateAt(record.settledAt)} · `:'';
        const margin=record?.modeId==='arena-four'&&!tied?finalMargin(r):'';
        const rank=tied?'并列第 1':`本局第 ${r.playerRank} 名`;
        a.text(date+rank+(margin?' · '+margin:''),w/2,y+heroH-8,w<320?11:12,UI.text.muted);
        row=y+heroH+16;
        a.line(28,row,w-28,row);row+=compact?18:29;
        for(const [i,label]of [`占城 ${own?.camps??0}`,`余兵 ${own?.troops??0}`,`用时 ${time(r.atMs)}`].entries()){
          let size=14;while(size>8&&this.lines(label,col-12,size).length>1)size--;
          a.text(label,28+col*(i+.5),row,size,'#E6D2AF');if(i<2)a.line(28+col*(i+1),row-10,28+col*(i+1),row+10);
        }
        row+=compact?20:28;a.line(28,row,w-28,row);row+=compact?16:25;
        if(record?.modeId==='arena-four'){
          const shown=quiet?record.rankDeltaApplied:Math.round(record.rankDeltaApplied*Math.min(1,elapsed/650));
          const delta=`军功 +${shown}`,pointSize=this.lines(delta,w-104,30).length>1?20:30;
          a.text(delta,w/2,row+8,pointSize,'#E7C887');
          this.resultBadge(record.matchId,record.rankPointsBefore,record.rankPointsAfter,w-42,row+8,row-12);row+=compact?35:43;
          if(record.openedStage){a.text(`征战舆图 · 已解锁${TOPOLOGY_NAMES[record.openedStage]}`,w/2,row,15,UI.text.gold);row+=24;}
          if(record.firstRandomMerit){a.text(`含随机首图军功 +${record.firstRandomMerit}`,w/2,row,14,UI.text.gold);row+=22;}
          if(record.daily){
            const {date,merit}=record.daily;
            const best=p?.dailyChallenge?.date===date&&date===s.today?p.dailyChallenge.best:null;
            a.text(merit?`含每日一图首胜军功 +${merit}`:`每日一图 · ${date}`,w/2,row,14,UI.text.gold);row+=22;
            if(date!==beijingDateAt(record.settledAt))row=this.paragraph('本局跨过北京零点，不计每日首胜及最佳战绩。',28,row,w-56,12,COLORS.muted,19)+6;
            if(best){a.text(dailyBestLabel(best),w/2,row,w<340?11:13,UI.text.body);row+=22;}
          }
          const reportPoints=record.rankPointsAfter+(record.bonusMerit??0);
          const promoted=rankName(record.rankPointsBefore)!==rankName(record.rankPointsAfter);
          for(const label of this.lines(`${promoted?'晋升 · ':''}${rankName(reportPoints)} · 结算时 ${reportPoints}`,w-56,13)){a.text(label,w/2,row,13,UI.text.muted);row+=20;}
          if(record.bonusMerit){row=this.paragraph(`激励军功 +${record.bonusMerit} · 已领取一次`,28,row+8,w-56,13,'#DEC18B',21)+10;}
          else if(s.rewardsEnabled&&bonusAvailable(record)){this.button('reward-merit',s.rewardBusy?'激励处理中…':`${s.rewardDemo?'演示 · ':''}军功双倍领取 +${bonusAvailable(record)}`,24,row+6,w-48,44,()=>this.rewardPrompt('merit-double'),'secondary');row+=62;}
          const {title,detail}=reportSummary(r,glory,record.review);
          const count=won&&record.highlight&&p?`生涯达成 ${p.highlightCounts[record.highlight.id]} 次`:'';
          const caption=[detail,count].filter(Boolean).join(' · ');
          const lines=this.lines(caption,w-72,13);
          row+=compact?2:12;
          const height=40+lines.length*18;
          drawWarmCard(c,24,row,w-48,height);
          this.text(title,w/2,row+19,w<340?16:18,UI.text.gold,600,'center',true);
          lines.forEach((line,i)=>this.text(line,w/2,row+40+i*18,13,UI.text.body,500,'center'));
          row+=height+8;
          const combos=record.review?.combos,latest=combos?.[combos.length-1];
          if(latest){
            const more=combos!.length>1?` 等 ${combos!.length} 种`:'';
            this.text(`组合 · ${COMBOS[latest.id][0]}${more}`,w/2,row+9,14,UI.text.gold,600,'center');
            row+=26;
          }
        }
      }
      if(own&&opponent){
        const {outcome,text}=compareChallenge(own,opponent);
        const color=outcome==='loss'?UI.danger.text:UI.result[outcome].title;
        const size=w<340?13:15,lines=this.lines(text,w-68,size);
        this.text(challenge?.fair?'公平战绩对照':'同图战绩对照',w/2-24,row+10,12,UI.text.muted,500,'center');
        this.text('· 好友',w/2+38,row+10,12,UI.text.muted,500,'center');
        lines.forEach((line,i)=>this.text(line,w/2,row+31+i*20,size,color,650,'center'));
        row+=30+lines.length*20;
      }
      if(pending){
        rewardsOffset=row-y;
        if(challenge?.fair){
          this.text('兵法计入本周，公平场再战不生效',w/2,row+10,13,UI.text.gold,500,'center');row+=26;
        }
        row=this.reportRewards(row,start,contentBottom,claimAction);
      }
      if(won&&record?.mapId==='L04'){
        const reward=!record.firstDrill?'重温奇策 · 不重复发放军功':record.rankDeltaApplied?`首通军功 +${record.rankDeltaApplied}`:'首通达成 · 军功已满';
        a.text(reward,w/2,row+10,20,'#E7C887');row+=44;
      }else if(won&&record?.mapId==='L01'){
        const next=MAIN_ROUTE[openStages(p!)];
        const goal=next===MAIN_ROUTE[1]?`第一关 · ${TOPOLOGY_NAMES.radial}\n派兵参战，结算进前二开启${TOPOLOGY_NAMES[next]}`:
          next?`${lockReason(p!,next)}，开启${TOPOLOGY_NAMES[next]}`:'主线关卡均已解锁';
        row=this.paragraph(goal,24,row,w-48,w<340?13:15,UI.text.gold,24)+10;
      }else if(record?.modeId==='tutorial'||s.temporary)row=this.paragraph(s.temporary?'临时练兵 · 不计军功':won?record?.mapId==='L03'?'已解锁第四课「奇策破敌」':'练兵通关':'可随时重新演武，熟悉节奏',28,row,w-56,14,COLORS.muted,22)+10;
    }else{
      if(moreLessons){
        this.button('again','继续下一课',24,row,w-48,44,()=>{
          if(!s.busy)void s.acknowledge().then(()=>{if(!s.error&&s.page==='home')void s.start('L02');});
        });
        this.button('result-combo','看图解 · 火攻接急行',24,row+52,w-48,44,()=>this.showHelp(LESSON_CHAPTER.L04));
        row+=108;
      }
      if(record?.modeId==='arena-four'){
        if(main)row=this.paragraph(`${beijingDateAt(record.settledAt)} · 用时 ${time(r.atMs)} · 军功 +${record.rankDeltaApplied}`,28,row,w-56,14,UI.text.body,22)+8;
        if(record.newManeuvers?.length)row=this.paragraph('新策略解锁：'+record.newManeuvers.map(id=>CARDS[id].name).join(' / '),28,row,w-56,14,UI.text.gold,22)+8;
        if(main&&glory&&record.highlight&&p)row=this.paragraph(glory.title+' · 生涯达成 '+p.highlightCounts[record.highlight.id]+' 次',28,row,w-56,14,UI.text.gold,22)+8;
        if(rankName(record.rankPointsBefore)!==rankName(record.rankPointsAfter))row=this.paragraph(`军衔晋升：${rankName(record.rankPointsBefore)} → ${rankName(record.rankPointsAfter)}`,28,row,w-56,13,COLORS.player,21)+8;
        a.text(`结算当周 ${record.winsAfter} 胜`,28,row,12,UI.text.muted,'left');row+=30;
      }
      if(shareable){
        const bw=(w-56)/2;
        this.button('result-share','只分享战绩',24,row,invite?bw:w-48,44,()=>this.shareResult(),'secondary');
        if(invite)this.button('result-challenge',record.daily?'邀战今日图':challenge?.fair?'公平邀战':'邀友挑战此图',32+bw,row,bw,44,()=>this.shareResult(true),'secondary');
        row+=62;
        if(opponent){
          for(const text of [`我方：${time(r.atMs)} · ${own?.camps??0} 城 · ${own?.troops??0} 兵`,`邀约：${time(opponent.atMs)} · ${opponent.camps} 城 · ${opponent.troops} 兵`,`我方${won?'夺冠':tied?'并列第一':`第 ${r.playerRank} 名`}／邀约${opponent.won?'夺冠':opponent.rank===1?'并列第一':`第 ${opponent.rank} 名`}`])row=this.paragraph(text,28,row,w-56,12,'#D8C29B',19)+5;
          row=this.paragraph(challenge?.fair?'固定基础策阵，无周加成。邀约成绩未经核验，仅作参考。':'仅作参考：兵法各自携带，邀约成绩未经服务器核验。',28,row,w-56,11,UI.text.muted,18)+12;
        }
      }
      if(glory){drawVictoryHighlight(c,24,row,w-48,glory,elapsed,quiet,true);row+=156;}
      if(record?.review?.combos?.length){
        this.text('组合高光',26,row,15,UI.text.gold,600);row+=26;
        for(const item of record.review.combos){
          const [title,detail]=COMBOS[item.id];
          this.text(time(item.atMs)+' · '+title,28,row,13,UI.text.gold,600);
          row=this.paragraph(detail,28,row+20,w-56,13,UI.text.body,19)+9;
        }
      }
      const outcomes=record?.review?strategyOutcomes(record.review):[];
      if(outcomes.length){
        this.text('本局施策贡献',26,row,15,UI.text.gold,600);row+=27;
        for(const {name,detail} of outcomes){
          this.text(name,28,row,13,UI.text.gold,600);
          row=this.paragraph(detail,72,row,w-100,13,UI.text.body,19)+6;
        }
        row=this.paragraph('行军时间仅统计抵达的部队，回援人数扣除溢出。',28,row,w-56,12,UI.text.muted,18)+24;
      }
      this.text('各方战绩',26,row,15,UI.text.gold,600);row+=32;
      for(const st of [...r.stats].sort((a,b)=>(a.rank??Infinity)-(b.rank??Infinity))){
        const player=st.faction==='P';c.fillStyle=player?'#B18A4530':'#0F0D0A55';c.fillRect(24,row-15,w-48,40);
        if(st.rank!==null)a.text(String(st.rank),42,row+6,19,player?'#E7C887':UI.text.muted);
        else this.text('出局时仍在战斗',w-32,row+4,w<340?10:12,UI.text.muted,400,'right');
        this.text(factionName(st.faction),64,row,12,player?'#EAD7B4':'#B7A58B');
        this.text(`${st.camps} 城 / ${st.troops} 兵`,64,row+18,11,UI.text.muted);
        row+=44;
      }
      if(record?.mapId==='L04'&&won)row=this.paragraph('火攻让箭塔停射、铁壁减弱。骑兵趁机急行，在敌军抵达前夺下了敌城。',28,row,w-56,14,COLORS.muted,22)+10;
      if(record?.modeId==='arena-four'){
        for(const id of record.newCosmetics??[]){
          const skin=SKINS.find(item=>item.id===id),item=skin??TITLES.find(t=>t.id===id)!;
          this.textButton('wardrobe-'+id,`新解锁 · ${item.name} · 查看外观`,24,row,w-48,44,()=>this.openWardrobe(skin?'skin':'title'));
          row+=52;
        }
        row+=compact?6:10;
        if(!won&&record.rankDeltaApplied===(record.firstRandomMerit??0)&&[1,2,3].includes(r.playerRank)){
          const minimum=participationMinimumMs(record.durationMs);
          const reason=!record.playerDispatched?'本局未成功派兵。':r.atMs<minimum?`本局战斗不足 ${minimum/1000} 秒。`:'';
          row=this.paragraph(`${reason}参与军功需成功派兵、战斗满 ${minimum/1000} 秒并自然结算。`,28,row,w-56,12,COLORS.muted,19)+8;
        }
        if(won&&!record.qualified)row=this.paragraph('本局未有效派兵，不获军功、策略或周胜。',28,row,w-56,13,COLORS.muted,21)+10;
      }
      if(!glory&&!(won&&record?.mapId==='L04'))row=this.paragraph(won?victoryReason(r):resultExplanation(r),28,row,w-56,12,'#D8C29B',19)+8;
      if(!won&&!tied){
        const advice=record?.modeId==='tutorial'||s.temporary?'先从后城增援前线，等援兵抵达再进攻。':
          record?.playerDispatched===false?'本局未派兵。开局从红城拖向相邻的中立城。':
          record?.review?.oneCampAfterExpansion?'扩张后曾退到一城。下次先增援前线，再向外扩张。':
          own?.camps===0?'末城失守。敌军接近时，保留守军，尽早调兵增援。':
          r.stats.some(st=>st.rank===1&&st.camps===own?.camps)?'与第一名城数相同。最后阶段优先保住兵力。':'下一局先争守军少的邻城，倒计时结束前守住城数优势。';
        row=this.paragraph(advice,28,row,w-56,13,UI.text.gold,21)+10;
      }
    }
    this.endScroll(first,start,contentBottom,row+10);
    c.fillStyle='#15110FEF';c.fillRect(0,bottom-footer+4,w,footer-4);
    if(previous){
      this.wide('current-match',s.expired?'结束超时对局':'继续当前对局',bottom-112,()=>{if(!s.busy){if(s.expired)this.confirmForfeit();else if(!record.resultAcknowledged)void s.acknowledge('pause');else s.primary();}},true);
    }else if(!s.temporary&&s.canContinueChallenge&&!challenge&&!record?.daily){
      this.wide('continue-challenge','继续好友挑战',bottom-112,()=>void s.continueChallenge(),true);
    }else if(pending){
      if(this.resultDetailsOpen){
        this.wide('result-rewards','返回战报选赏',bottom-112,()=>{
          toggleDetails();this.scroll=this.rewardScroll;
        },true);
        this.textButton('result-home','稍后领 · 回首页',20,bottom-53,w-40,44,()=>{if(!s.busy)void s.acknowledge('home');});
        return;
      }
      // Back restores the reading position. The reward shortcut must also reveal offscreen cards.
      const visible=this.carouselArea?.full;
      this.rewardScroll=visible?this.scroll:Math.min(this.maxScroll,rewardsOffset);
      const selected=this.selectedChoice as PassiveCardId|null;
      const valid=selected&&p.choice!.candidateIds.includes(selected)&&belowRewardCap(selected,p.passiveLevels)&&Number.isSafeInteger(passiveLevel(p,selected)+1);
      if(!valid){
        this.wide('result-rewards',visible?'先选一项兵法':'选择兵法',bottom-112,()=>{
          this.scroll=this.rewardScroll;
          if(visible)this.notify('点选一项兵法，再确认领取');
        },!visible);
      }else{
        this.wide('again',claimAction,bottom-112,()=>{if(!s.busy&&!s.rewardBusy)void s.claim(selected,'again');},true);
      }
    }else if(challenge||record?.daily){
      this.wide('again',record?.daily&&record.daily.date!==s.today?'查看今日地图':'再战此图',bottom-112,()=>void s.replayChallenge(),true);
    }
    else if(won&&record?.mapId==='L01'){
      this.wide('start-formal','迎战 · '+TOPOLOGY_NAMES[conquestProgress(p!).recommended],bottom-112,()=>{
        if(!s.busy)void s.acknowledge('prepare').then(()=>{
          if(s.page==='prepare'&&!s.error){s.returnToConquest();void s.startFormal();}
        });
      },true);
    }else if(won&&record?.mapId==='L03'){
      const bw=(w-48)/2;
      this.button('again','前往战前布阵',20,bottom-112,bw,50,()=>{if(!s.busy)void s.acknowledge('prepare');});
      this.button('next-lesson','第四课 · 奇策破敌',28+bw,bottom-112,bw,50,()=>{
        if(!s.busy)void s.acknowledge().then(()=>{if(!s.error&&s.page==='home')void s.start('L04');});
      },'primary');
    }else if(record?.modeId==='tutorial'||s.temporary){
      const mapId=s.temporary?.battle.mapId??record!.mapId,temporary=!!s.temporary,next=mapId==='L02'?'L03':null;
      this.wide('again',!won?'重试本关':temporary?'再练一次':next?'继续下一课':'前往战前布阵',bottom-112,()=>{if(s.busy)return;void(async()=>{
        await s.acknowledge(won&&!temporary&&!next?'prepare':'home');if(s.error&&!temporary)return;
        if(!won||temporary)await s.start(mapId,temporary);else if(next)await s.start(next);
      })();},true);
    }else this.wide('again',main?.action??'再战一局',bottom-112,()=>void s.continueResult(),true);
    this.textButton('result-details',this.resultDetailsOpen?'返回战报 ‹':shareable?'详情与分享 ›':moreLessons?'复盘与练兵 ›':'战局复盘 ›',20,bottom-53,(w-48)/2,44,toggleDetails);
    if(pending&&this.selectedChoice&&!this.resultDetailsOpen){
      const id=this.selectedChoice;
      this.textButton('claim',`领${CARDS[id].short}回首页`,w/2+4,bottom-53,(w-48)/2,44,()=>{if(!s.busy&&!s.rewardBusy)void s.claim(id);});
    }else this.textButton('result-home',!p?'返回存档恢复':pending?'稍后领 · 回首页':'回首页',w/2+4,bottom-53,(w-48)/2,44,()=>{if(!s.busy)void s.acknowledge('home');});
  }
  private resultBadge(matchId:string,before:number,after:number,x:number,y:number,row:number):void{
    const c=this.ctx,feedback=this.resultFeedback?.matchId===matchId?this.resultFeedback:null;
    const from=rankProgress(before),to=rankProgress(after);
    const promotion=to.level>from.level,cross=promotion&&from.tier!==to.tier;
    const duration=cross?300:promotion?220:0;
    if(feedback&&feedback.started===null)feedback.started=this.now;
    const elapsed=feedback?Math.max(0,this.now-feedback.started!):duration;
    const progress=duration?Math.min(1,elapsed/duration):1;
    if(progress===1)this.resultFeedback=null;
    if(cross&&progress<1){c.save();c.globalAlpha=1-progress;bronzeMeritCoin(c,x,y,12,'赏');c.restore();}
    c.save();c.globalAlpha=cross?progress:1;c.translate(x,y);c.scale(cross?.75+.25*progress:1,1);bronzeMeritCoin(c,0,0,12,'赏');c.restore();
    if(promotion&&progress<1){c.save();c.globalAlpha=(1-progress)*.65;rounded(c,20,row,this.viewport.width-40,78,16);c.strokeStyle=COLORS.player;c.lineWidth=2;c.stroke();c.restore();}
  }
  private expiry():string{const p=this.session.profile!;const date=new Date(nextWeekAt(p.weekId)+8*3600000).toISOString().slice(5,10);return `北京时间 ${date} 周一 00:00 到期`;}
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
  private strategyHeader(title:string,back:()=>void,close=false,caption:string=GAME_TITLE):void{
    const {width,top}=this.viewport;
    this.drawPageHeading(title,caption,width/375);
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
  }
  private selectStrategy(id:CardId,details=false):void{
    if(this.session.busy||this.session.rewardBusy)return;
    const p=this.session.profile!,choice=p.choice;if(choice?.state!=='pending'||!choice.candidateIds.includes(id as PassiveCardId))return;
    const value=passiveLevel(p,id as PassiveCardId);
    if(!belowRewardCap(id,p.passiveLevels)){this.notify('扩军已满层，无法再领取');return;}
    if(!Number.isSafeInteger(value+1)){this.notify('该卡数量超出可保存范围，请选择其他候选');return;}
    this.selectedChoice=id;
    if(!details&&this.carouselArea)this.scroll=Math.min(this.maxScroll,this.scroll+this.carouselArea.previewShift);
    this.strategyDeck.select(id,this.now,!!this.session.profile?.settings.reducedMotion);
    if(details)this.openCardDetails(id);
  }
  private paintedLibrary():void{
    const {height:h,top,bottom}=this.viewport;
    this.strategyHeader('兵法图鉴',()=>{
      if(this.libraryReturnScroll!==null)this.togglePreparationLibrary();
      else this.session.page=this.session.returnPage;
    });
    this.libraryGrid(top+70,h-bottom-12);
  }
  private libraryGrid(start:number,edge:number):void{
    const p=this.session.profile!,w=this.viewport.width,a=this.strategyArt;
    const gap=10,cw=(w-48-gap*2)/3,ch=Math.max(74,Math.min(150,(edge-start-28)/4));
    const first=this.startScroll(start,edge);
    const ids=[...SELECTABLE_ACTIVE_IDS,...ALL_PASSIVE_IDS],activeRows=Math.ceil(SELECTABLE_ACTIVE_IDS.length/3);
    for(const [i,id]of ids.entries()){
      const cell=i>=SELECTABLE_ACTIVE_IDS.length?activeRows*3+i-SELECTABLE_ACTIVE_IDS.length:i,x=24+(cell%3)*(cw+gap),y=start+Math.floor(cell/3)*(ch+gap)-this.scroll;
      const lock=this.maneuverLock(id),passive=CARDS[id].kind==='passive',open=cardUnlocked(p,id);
      const rankLock=!open&&isRankedPassive(id),extra=lock?(ch>=104?32:16):rankLock?16:0;
      drawRackGround(this.ctx,x,y,cw,ch,id,'library');
      if(passive)a.seal('法',x+17,y+16,.52);
      this.ctx.save();this.ctx.globalAlpha*=open?1:.4;
      drawStrategyIllustration(this.ctx,x+6,y+7,cw-12,ch-39-extra,id,false,false);
      this.ctx.fillStyle=passive?'#7D4B2D77':'#FFECBA60';this.ctx.fillRect(x+16,y+ch-31-extra,cw-32,1);this.ctx.restore();
      this.text(CARDS[id].name,x+cw/2,y+ch-18-extra,w<340?11:14,passive?UI.paper.ink:open?'#F5E3BF':'#DEC8A0',600,'center',true);
      if(lock){
        const size=cw<84?9:11;
        if(extra===32)this.text(lock.merit,x+cw/2,y+ch-32,size,UI.text.gold,500,'center');
        this.text(extra===32?'或'+lock.goal:lock.short,x+cw/2,y+ch-16,size,UI.text.gold,500,'center');
      }
      if(rankLock)this.text(`${RANK_MERIT[id]} 军功`,x+cw/2,y+ch-16,cw<84?9:11,UI.paper.seal,600,'center');
      if(this.librarySelection===id)drawCardFocus(this.ctx,x,y,cw,ch);
      if(!open)this.text('锁',x+cw-14,y+17,lock?13:11,lock?UI.text.gold:UI.paper.seal,600,'center');
      this.regions.push({id:`library-${id}`,label:`查看${CARDS[id].name}，${open?'已解锁':'未解锁'}`,x,y,w:cw,h:ch,run:()=>{this.openCardDetails(id);}});
    }
    this.endScroll(first,start,edge,start+(activeRows+Math.ceil(ALL_PASSIVE_IDS.length/3))*(ch+gap)-this.scroll);
  }
  private libraryFacts(id:CardId):string[]{
    const s=this.session,p=s.profile!,card=CARDS[id];
    if(card.kind==='active'){
      const active=id as ActiveCardId,lock=this.maneuverLock(id);
      const ms=s.page==='prepare'?tacticCooldown(s.formalPreview,active):tacticCooldown(CURRENT_RULES,active,weeklyPassives(p));
      const cooldown=`冷却 ${ms/1000} 秒`,uses=`已施放 ${p.maneuverMastery[active].uses} 次`;
      if(lock)return [`解锁条件：${lock.merit}（${lock.rank}）`,`或${lock.goal}`,cooldown+' · '+uses];
      const equipped=s.strategyLoadout.includes(active);
      if(s.page==='prepare')return [(equipped?'上阵':s.challenge?.fair?'公平场不可用':'备选')+' · '+cooldown+' · '+uses];
      return [cooldown+' · '+(equipped?'开战即可用':'前往战前布阵'),uses];
    }
    if(!cardUnlocked(p,id))return [isRankedPassive(id)?`解锁条件：${rankName(RANK_MERIT[id])}（${RANK_MERIT[id]} 军功）`:`解锁条件：通关${MAPS[card.lesson].name}`];
    const passive=id as PassiveCardId,level=passiveLevel(p,passive);
    const next=!belowRewardCap(id,p.passiveLevels)?'本周已满层，退出奖池'
      :level>=Number.MAX_SAFE_INTEGER?'层数已达上限'
      :id==='fortification'?`下一层 · ${passiveRewardPreview(id,level,level+1).bonus}`:`下一层 +${passivePercent(passive,level+1)}%`;
    return [`本周 ${level} 层 · ${PASSIVE_LABEL[passive]} +${passivePercent(passive,level)}%`,next,this.expiry()];
  }
  private drawLibraryCard():void{
    const id=this.librarySelection!,card=CARDS[id],d=strategyDetail(id),p=this.session.profile!,{width:w,height:h,top,bottom}=this.viewport;
    const pw=Math.min(340,w-32),x=(w-pw)/2,a=this.strategyArt;
    const owned=card.kind==='passive'&&cardUnlocked(p,id);
    const summary=owned?'本周兵法 · 公平场不生效':d.summary;
    const fit=(text:string,size:number)=>{
      while(size>11&&this.lines(text,pw-28,size).length>1)size--;
      return size;
    };
    const font=fit(d.note,pw<280?12:14),targetSize=fit(d.target,13),summarySize=fit(summary,font+2);
    const lines=[d.note,...this.libraryFacts(id)].flatMap(line=>this.lines(line,pw-26,font));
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
    this.text(d.target,w/2,y+57,targetSize,'#C8AB78',500,'center');
    this.text(summary,w/2,y+103+artHeight,summarySize,UI.paper.seal,600,'center');
    lines.forEach((line,i)=>this.text(line,w/2,y+130+artHeight+i*22,font,UI.paper.ink,400,'center'));
  }
  private confirmAbandonChoice():void{
    this.modal={danger:true,title:'确定放弃本次奖励？',body:'放弃后本次战赏不再补发。',label:'确认放弃',run:()=>void this.session.abandonChoice()};
  }
  private reportRewards(y:number,top:number,bottom:number,claimAction?:string):number{
    const s=this.session,p=s.profile!,choice=p.choice!,ids=choice.candidateIds,w=this.viewport.width;
    const deck=this.strategyDeck,side=24,gap=6,width=(w-side*2-gap*(ids.length-1))/Math.max(1,ids.length);
    deck.configure(`reward:${p.generation}:${p.weekId}:${choice.choiceId}:${ids.join(',')}`,ids,this.selectedChoice);
    const focus=deck.focus as PassiveCardId|null;
    if(!focus){this.textButton('abandon-choice','放弃奖励',side,y,w-2*side,44,()=>this.confirmAbandonChoice());return y+48;}
    const id=(this.selectedChoice??focus) as PassiveCardId,value=passiveLevel(p,id),after=value+choice.grantQuantity;
    const capped=!belowRewardCap(id,p.passiveLevels),allowed=!capped&&Number.isSafeInteger(after);
    if(!this.selectedChoice&&allowed&&!p.latestResult?.result)this.selectedChoice=id;
    this.text(rewardTitle(ids.length),side,y+20,17,UI.text.gold,600,'left',true);
    if(choice.refreshed||s.rewardBusy)this.text(choice.refreshed?'本场已换':'处理中…',w-side,y+20,13,UI.text.muted,500,'right');
    else if(p.latestResult?.matchId===choice.matchId&&!p.activeMatch&&canRefreshChoice(choice,p.passiveLevels))this.textButton('refresh-choice',s.rewardsEnabled?(s.rewardDemo?'演示 · 换一批':'观看换一批'):'免费换一批',w-side-108,y,108,44,()=>{
      if(s.busy||s.rewardBusy)return;
      if(s.rewardsEnabled)this.rewardPrompt('choice-reroll');else void s.rerollChoice();
    });
    y+=46;
    const small=bottom-top<350;
    const height=small?66:117,visibleTop=Math.max(top,y),visibleBottom=Math.min(bottom,y+height);
    // Keep the same scroll range before and after selection, including the expiry row.
    const previewStart=y+height+18,previewEnd=previewStart+(w<340?4:3)*20-6+46;
    if(visibleBottom-visibleTop>=44){
      const previewShift=Math.max(0,previewEnd-bottom);
      this.carouselArea={x:side,y:visibleTop,w:w-2*side,h:visibleBottom-visibleTop,scale:w/375,full:y>=top&&y+height<=bottom,previewShift};
    }
    const position=deck.sample(this.now,p.settings.reducedMotion);
    for(const [i,key]of ids.entries()){
      const x=side+i*(width+gap),cx=x+width/2,chosen=this.selectedChoice===key;
      const active=chosen||this.gesture?.region?.id==='choice-'+key;
      drawWarmCard(this.ctx,x,y,width,height,active);
      if(!small)drawStrategyIllustration(this.ctx,cx-24,y+5,48,46,key,false,false);
      const ty=small?y-50:y;
      this.text(CARDS[key].name,cx,ty+65,w<340?13:16,active?UI.paper.ink:UI.text.title,600,'center',true);
      const level=passiveLevel(p,key),next=level+choice.grantQuantity;
      const gain=!belowRewardCap(key,p.passiveLevels)?'本周已满层':!Number.isSafeInteger(next)?'数量超出范围':passiveRewardPreview(key,level,next).bonus;
      const split=gain.indexOf(' '),effect=split<0?gain:gain.slice(0,split),change=split<0?'':gain.slice(split+1);
      const ink=active?UI.paper.ink:UI.text.gold;
      this.text(effect,cx,ty+85,width<90?11:12,ink,500,'center');
      this.ctx.font='500 11px sans-serif';this.ctx.fillStyle=ink;this.ctx.textAlign='center';
      this.ctx.fillText(change,cx,ty+102,width-6);
      this.regions.push({id:'choice-'+key,label:`${chosen?'已选，再点查看':'选择'}${CARDS[key].name}，${gain}`,x,y,w:width,h:height,run:()=>this.selectStrategy(key,chosen)});
    }
    if(this.selectedChoice||this.gesture?.axis==='horizontal'){
      const x=side+Math.max(0,Math.min(ids.length-1,position))*(width+gap);
      this.ctx.fillStyle=UI.text.gold;this.ctx.fillRect(x+6,y+height-3,width-12,3);
    }
    y=previewStart;
    if(allowed&&this.selectedChoice){
      const {bonus,milestone}=passiveRewardPreview(id,value,after);
      for(const line of [bonus,`层数 ${value} → ${after}`,milestone]){
        for(const part of this.lines(line,w-48,13)){this.text(part,w/2,y,13,line===bonus?UI.text.gold:UI.text.body,line===bonus?650:500,'center');y+=20;}
      }
    }else{
      const note=capped?'扩军已满层，请选择其他兵法':!allowed?'数量超出可保存范围':claimAction?'稍后领取需在下次出征前处理':'点选兵法，再点查看详情';
      this.text(note,w/2,y,13,UI.text.body,500,'center');y+=20;
    }
    y-=6;
    const expiry=this.expiry(),lines=w<340?expiry.replace(' 周一','\n周一').split('\n'):[expiry];
    lines.forEach((line,i)=>this.text(line,side,y+22+(i-(lines.length-1)/2)*17,12,UI.text.muted));
    this.text('放弃奖励',w-side,y+22,13,UI.text.muted,500,'right');
    this.regions.push({id:'abandon-choice',label:'放弃奖励',x:w-side-68,y,w:68,h:44,run:()=>this.confirmAbandonChoice()});
    return Math.max(y+46,previewEnd);
  }
  private drawCardSheet():void{
    const id=this.librarySelection!,card=CARDS[id],p=this.session.profile!,c=this.ctx,a=this.strategyArt,{width:w,height:h,bottom}=this.viewport;
    const d=strategyDetail(id);
    this.regions=[];this.carouselArea=null;drawDeskScene(c,w,h,'order-archive','#190F09A8');this.strategyHeader('兵法详情',()=>this.closeCardDetails(),true);
    const active=card.kind==='active',level=active?0:passiveLevel(p,id as PassiveCardId);
    const info=this.session.page==='prepare'?this.libraryFacts(id)
      :cardUnlocked(p,id)?[`本周累计 ${level} 层`,`${isRankedPassive(id)||id==='logistics'?PASSIVE_LABEL[id]:'当前增益'} +${passivePercent(id as PassiveCardId,level)}%`]
      :this.libraryFacts(id);
    if(!active&&(this.session.page==='prepare'?this.session.challenge:parseCampaign(p.latestResult?.challengeCode))?.fair)
      info.unshift('公平场不启用周兵法');
    if(id==='spoils'&&level)info.push(`夺敌城时最短冷却再减至多 ${spoilsRefundMs(level)/1000} 秒`);
    if(id==='fortification'&&cardUnlocked(p,id)){
      const capacities=([1,2,3] as const).map(tier=>campCapacity({tier},{...CURRENT_RULES,passives:p.passiveLevels}));
      info.push(`一至三级城容量 ${capacities.join(' / ')}`);
    }
    const ruleLines=this.cardRulesOpen?this.lines(d.description.replace(/。(?=.)/g,'。\n')+(active?'':this.session.page==='prepare'?'\n解锁资格保留。':`\n${this.expiry()}。\n解锁资格保留。`),307,14,true):[];
    const available=this.strategyHeight(64),buttonH=Math.max(46,45/(w/375)),titleH=76;
    const summary=this.lines(d.summary,303,18,true),note=this.lines(d.note,303,14,true);
    const details=info.flatMap(line=>this.lines(line,303,15,true));
    const noteY=54+(summary.length-1)*25,detailsY=noteY+25+(note.length-1)*22;
    const infoH=detailsY-9+details.length*24,ruleH=ruleLines.length?ruleLines.length*22+18:0;
    const fixed=titleH+infoH+buttonH+ruleH;
    // Let the illustration give up space before a short description pushes the title off screen.
    const sceneH=Math.max(this.cardRulesOpen?84:118,Math.min(214,available-fixed-16)),used=fixed+sceneH;
    const gap=Math.max(0,(available-used)/4),infoY=titleH+sceneH+gap*3;
    const ruleY=infoY+infoH,l=this.strategyContent(used,64,true);
    a.text(active&&this.session.page==='prepare'?`${card.name}（${card.short}）`:card.name,187.5,gap+24,active?26:31);
    a.text(d.target,187.5,gap+57,15,'#E0C490');
    a.scene(id,187.5,titleH+gap*2+sceneH/2,sceneH/200);
    drawWarmCard(c,18,infoY,339,infoH+buttonH+ruleH,true);
    summary.forEach((line,i)=>a.text(line,187.5,infoY+26+i*25,18,UI.paper.seal));
    note.forEach((line,i)=>a.text(line,187.5,infoY+noteY+i*22,14,UI.paper.ink));
    details.forEach((line,i)=>a.text(line,187.5,infoY+detailsY+i*24,15,UI.paper.ink));
    a.line(34,ruleY,341,ruleY,'#733C256E');
    const label=this.cardRulesOpen?'收起说明 ▴':'效果说明 ▾';
    a.text(label,187.5,ruleY+buttonH/2,15,UI.paper.seal);
    this.strategyRegion(l,'card-rules',label,95,ruleY,185,buttonH,()=>{this.cardRulesOpen=!this.cardRulesOpen;this.detailScroll=0;});
    ruleLines.forEach((line,i)=>a.text(line,34,ruleY+buttonH+10+i*22,14,UI.paper.ink,'left'));
    this.endStrategyContent(l);c.fillStyle='#15110FEF';c.fillRect(0,h-bottom-64,w,64);
    this.wide('card-sheet-done',this.libraryReturnScroll!==null?'返回兵法图鉴':this.session.page==='prepare'?'返回战前布阵':'返回战报',h-bottom-56,()=>this.closeCardDetails(),true);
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
    const k=Math.max(1,Math.min(1.2,w/375)),start=top+Math.ceil(49*k)+1,rows=retry?7:6;
    const spacing=heading*3+gap*(retry?5:4);
    const rowH=Math.max(48,Math.min(92,Math.floor((edge-start-spacing)/rows)));
    const margin=w<360?16:20,cardW=w-2*margin,left=margin+(w<360?12:18),right=w-left;
    const tight=rowH<64,stacked=w<352,mid=top+Math.round(23*k);
    const pressed=(id:string)=>this.gesture?.region?.id===id&&!this.gesture.drag;
    const backPressed=pressed('back'),travel=this.pressTravel(backPressed);
    this.drawPageHeading('军帐设置',p?(s.busy?'保存中…':'自动保存'):'',k,travel);
    a.text('返回',53*k,mid+travel,14*k,backPressed?UI.text.gold:UI.text.body);
    this.regions.push({id:'back',label:'返回',x:12*k,y:mid-22,w:68*k,h:44,run:()=>{s.page=s.puzzleRun?'pause':s.returnPage;}});
    if(!p){this.paragraph('存档尚未恢复，请返回查看恢复选项。',left,start+32,w-2*left,14,COLORS.muted,23);return;}

    // Fit all normal actions inside the safe area. A separate retry card may need scrolling.
    const contentH=spacing+rows*rowH;
    this.scroll=Math.min(this.scroll,Math.max(0,start+contentH-edge));
    const first=this.startScroll(start,edge);
    let y=start+gap-this.scroll;
    const card=(count:number)=>this.box(margin,y,cardW,count*rowH,'#2D241DEB',4,'#766044');
    const group=(label:string,count:number)=>{
      this.text(label,margin+4,y+heading/2,tight?16:19,'#EAD4A6',600,'left',true);
      y+=heading;
      card(count);
    };
    const labelOffset=tight?9:12,noteOffset=tight?10:13;
    const nameSize=tight?16:17,noteSize=w<360||tight?12:13;
    group('声画与体验',4);
    const controls=[
      ['sound','音效','操作与战斗短音效'],
      ['music','音乐','古风沙盘与战场背景音乐'],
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
      const cy=y+rowH/2;
      if(pressed(id)){c.fillStyle='#F6CC7915';c.fillRect(margin+5,y,cardW-10,rowH-5);}
      a.text(label,left,cy-labelOffset,nameSize,'#EAD5B2','left');
      this.text(note,left,cy+noteOffset,noteSize,'#BEAD90');
      a.text('›',right-5,cy,24,'#C4A26A');
      this.regions.push({id,label,x:margin,y,w:cardW,h:rowH,run});
      y+=rowH+gap;
    };
    y+=gap;
    group('帮助与演武',1);
    entry('about','帮助与规则','操作图解、核心问答与兵法图鉴',()=>this.showHelp(0));
    this.text('存档仅保存在本机',margin+4,y+heading/2,13,UI.text.muted);
    y+=heading;
    this.textButton('reset','清除本地记录 ›',w-margin-142,y+(rowH-44)/2,142,44,()=>{
      this.modal={danger:true,title:'清除全部本地记录？',body:'本机的军功、最高纪录、练兵进度、解锁内容、策略、周进度、当前对局和设置都将清除，且无法恢复。已同步战绩会保留，但不能用于恢复存档。',label:'确认清除',run:()=>void s.reset()};
    });
    y+=rowH+gap;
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
    this.text(label,x+w/2,center,w<80?13:16,UI[style].text,550,'center',true);
    this.regions.push({id,label,x,y,w,h:44,run});
  }
  private quickGuide(start:number,edge:number):void{
    const w=this.viewport.width,chapter=this.manualChapter,cw=(w-78)/4;
    for(const [i,title]of ['派兵','升级','施策','连招'].entries())this.manualTab(`about-chapter-${i}`,title,30+i*(cw+6),start,cw,chapter===i,()=>{if(i!==this.manualChapter)this.manualChanged=this.now;this.manualChapter=i as ManualChapter;this.manualStarted=null;this.scroll=0;});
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
  private showHelp(chapter:ManualChapter):void{
    this.helpScroll=this.scroll;this.scroll=0;this.helpTab='guide';
    this.aboutSection=null;this.manualChapter=chapter;this.manualChanged=this.now;this.manualStarted=null;
  }
  private closeHelp():void{
    this.helpTab=null;this.scroll=this.helpScroll;this.manualStarted=null;
  }
  private help():void{
    const {width:w,height:h,top,bottom}=this.viewport,c=this.ctx;
    drawDeskScene(c,w,h,'order-archive','#21100889');
    this.strategyHeader(this.session.page==='atlas'&&this.atlasSection!=='more'?'演武图解':'帮助与规则',()=>this.closeHelp());
    this.nightPanel=true;
    const s=this.session,start=top+Math.round(66*w/375),edge=h-bottom-76,tabWidth=(w-52)/3;
    const y=start+58;
    for(const [i,[tab,label]] of HELP_TABS.entries()){
      this.manualTab('about-'+tab,label,20+i*(tabWidth+6),start,tabWidth,this.helpTab===tab,()=>{
        if(tab!==this.helpTab)this.manualChanged=this.now;
        this.helpTab=tab;this.aboutSection=null;this.manualStarted=null;this.scroll=0;
      });
    }
    const canReplay=this.helpTab==='guide'&&this.manualChapter!==1;
    c.fillStyle='#15110FEF';c.fillRect(0,h-bottom-68,w,68);
    if(canReplay)this.button('about-replay','播放演示',24,h-bottom-56,102,46,()=>{this.scroll=0;this.manualStarted=this.now;});
    const label=s.page==='result'?'返回战报':s.page==='atlas'?(this.atlasSection==='more'?'返回更多':'返回演武'):s.puzzleRun?'退出残局，去演武':s.temporary?'退出练兵，去演武':'去新兵演武';
    this.button('about-lessons',label,canReplay?138:24,h-bottom-56,w-(canReplay?162:48),46,()=>{
      this.closeHelp();
      if(s.page==='atlas'||s.page==='result')return;
      this.lessonOrigin={page:s.page,parent:s.returnPage,scroll:this.scroll,details:this.pauseDetailsOpen};
      s.openLessons();
    },'primary');
    if(this.helpTab==='library'){this.libraryGrid(y,edge);return;}
    if(this.helpTab==='guide'){this.quickGuide(y,edge);return;}
    const first=this.startScroll(y-8,edge);
    this.ctx.globalAlpha*=this.session.profile?.settings.reducedMotion?1:.55+.45*Math.min(1,Math.max(0,(this.now-(this.manualChanged??this.pageStarted))/120));
    const remaining=(durationMs:MatchDuration)=>Math.ceil((durationMs-decisiveStart({mapId:'A01',ruleRevision:'1.8',deadlineMs:durationMs,pace:{version:1,durationMs}})!)/1000);
    const sections=[
      ['怎样夺城和获胜？',`沿路拖兵攻城，消灭守军后有余兵就能占城。失去最后一座城就会出局。\n练兵不限时，夺下对方最后一城即可获胜。\n正式局时间到，先比城数，再比总兵力。两项都相同则并列。\n快战最后 ${remaining(180000)} 秒，标准局最后 ${remaining(240000)} 秒进入决战。产兵 ×${DECISIVE_PRODUCTION}，新出征移速 ×${DECISIVE_SPEED}，仍受速度上限限制。每日一图以当日规则为准。`],
      ['四类营地有什么区别？','步兵营产兵快，弓兵营出征能齐射。\n骑兵营行军快，铁卫营驻军更耐打。\n占领营地还能获得它的城防能力。\n箭塔连续射击，投石车集中打击。\n猛火油成片灼烧，拒马木垒保护驻军。\n战鼓增强攻城伤害，粮仓加快产兵。'],
      ['每周会清除和保留什么？',`每周一按北京时间结算，未领奖励到期。\n兵法层数和周胜场清零。\n上周夺冠次数和兵法层数折算成永久军功。\n独胜满 ${STARTER_WINS} 次，启程新周时随机获赠 1 层屯田、神速或扩军。扩军满层后不再赠送。\n军功、军衔和历史最高纪录保留。\n解锁资格和永久外观也会保留。`],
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
    const s=this.session,recoveryMessage=s.recoveryMessage,{width:w,height:h,top,bottom}=this.viewport,c=this.ctx,pw=w*.85,x=(w-pw)/2,messageWidth=Math.min(pw-32,15*13),ph=Math.min(h*.6,h-top-bottom-24,30+Math.max(1,this.lines(recoveryMessage,messageWidth,13).length)*18+88+8+44+(s.backup?50:0)),y=top+(h-top-bottom-ph)/2;
    c.fillStyle='#080503B8';c.fillRect(0,0,w,h);drawWarmCard(c,x,y,pw,ph);drawPanelTitle(c,x+6,y+4,pw-12,28);this.nightPanel=true;
    this.text(s.recoveryKind==='clock'?'请检查设备时间':s.recoveryKind==='write'?'存档写入失败':'存档读取异常',w/2,y+18,20,'#dfc491',750,'center',true);
    const first=this.startScroll(y+32,y+ph-44);let row=this.paragraph(recoveryMessage,x+16,y+40-this.scroll,messageWidth,13,'#d8c69e',18)-6;
    this.button('retry-load','重新读取',x+18,row,pw-36,44,()=>void s.load(),'primary');row+=48;
    if(s.backup){this.button('recover-backup','恢复备份',x+18,row,pw-36,44,()=>{this.modal={title:'确定恢复之前的备份？',body:`将恢复到 ${new Date(s.backup!.writtenAt).toLocaleString('zh-CN')}。后续尚未确认的进度可能回退；不会混合两份存档或补发奖励。`,label:'确认恢复',run:()=>void s.recover()};});row+=48;}
    this.button('practice','临时练兵（无奖励）',x+18,row,pw-36,44,()=>void s.start('L01',true),'quiet');row+=46;
    this.endScroll(first,y+32,y+ph-44,row,x+pw-4);
    if(s.recoveryKind!=='integrity')return;
    this.text('清除本地存档',x+pw-18,y+ph-20,11,UI.danger.text,400,'right');
    this.regions.push({id:'recovery-reset',label:'清除本地存档',x:x+pw-108,y:y+ph-44,w:96,h:44,run:()=>{this.modal={danger:true,title:'清除全部本地记录？',body:'将清除本机的军功、最高纪录、教学进度、解锁内容、策略、周进度、当前对局和设置。清除后无法找回。',label:'确认清除',run:()=>void s.reset()};}});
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
    const secondary=m.later?(w-96)*.28:(w-92)/2;
    if(!m.single)this.button('modal-cancel',m.cancelLabel??'取消',40,buttonY,secondary,48,()=>{this.modal=null;m.dismiss?.();},'secondary');
    if(m.later)this.button('modal-later','稍后',48+secondary,buttonY,secondary,48,()=>{this.modal=null;m.later?.();},'secondary');
    const confirmX=m.single?40:m.later?56+secondary*2:52+secondary;
    this.button('modal-confirm',m.label,confirmX,buttonY,w-40-confirmX,48,()=>{this.modal=null;m.run();},m.danger?'danger':'primary');
    this.nightPanel=previousNight;
    this.ctx.restore();
  }
  down(id:number,x:number,y:number):void{
    if(this.session.page==='battle'&&this.session.match?.battle.result)return;
    if(this.renderedArtRevision!==(getArtRevision()+getFontRevision())){this.gesture=null;return;}
    const context=this.inputContext();if(this.renderedContext!==null&&this.renderedContext!==context){this.clearInput();return;}
    if(this.gesture)return;
    const notice=this.noticeBounds;
    if(notice&&!this.modal&&this.toastPage===this.session.page&&Date.now()<this.toastUntil&&x>=notice.x&&x<=notice.x+notice.w&&y>=notice.y&&y<=notice.y+notice.h){this.toastUntil=0;return;}
    if(this.session.page==='battle')this.toastUntil=0;
    this.inputVersion++;
    const region=[...this.regions].reverse().find(r=>!(this.card&&(r.id.startsWith('upgrade-camp-')||r.id.startsWith('ability-')||r.id.startsWith('relay-mark-')))&&regionContains(r,x,y))??null;
    const shortcut=region?.id.startsWith('upgrade-camp-')?this.session.match?.battle.camps.find(c=>c.id===region.id.slice(13)):region?.id.startsWith('ability-')?this.session.match?.battle.camps.find(c=>c.id===region.id.slice(8)):region?.id.startsWith('relay-mark-')?this.session.match?.battle.camps.find(c=>c.id===region.id.slice(11)):null;
    const camp=!this.modal&&!this.campDetailsOpen&&this.card!=='recall'&&this.card!=='ambush'&&this.session.page==='battle'?(shortcut??(!region?this.campAt(x,y):null)):null;
    if(this.card||camp?.id!==this.lastCityTap?.campId||region&&!region.id.startsWith('ability-'))this.lastCityTap=null;
    this.gesture={id,x,y,lastY:y,point:{x,y},region,tapCamp:camp?.id,source:camp?.owner==='P'?camp.id:null,drag:false,page:this.session.page,context,started:this.now,carouselStart:this.carouselArea&&!this.modal&&!this.librarySelection&&x>=this.carouselArea.x&&x<=this.carouselArea.x+this.carouselArea.w&&y>=this.carouselArea.y&&y<=this.carouselArea.y+this.carouselArea.h?Math.max(0,this.strategyDeck.ids.indexOf(this.strategyDeck.focus!)):null,axis:'pending'};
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
    const g=this.gesture;if(!g||g.id!==id||g.inspect)return;
    this.updateRelayGesture(g);
    g.point={x,y};if(distance({x:g.x,y:g.y},g.point)>(g.page==='battle'&&g.region?.id.startsWith('upgrade-camp-')?16:8)){g.drag=true;this.lastCityTap=null;}
    if(g.page==='prepare'&&this.editingDeck&&g.drag&&this.loadoutCard(g.region)&&!this.librarySelection&&!this.modal){
      // A vertical swipe on a scrollable deck still pans the list.
      if(g.axis==='pending')g.axis=this.maxScroll>0&&Math.abs(y-g.y)>Math.abs(x-g.x)?'vertical':'horizontal';
      if(g.axis==='horizontal')return;
    }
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
    if(g.inspect){this.gesture=null;return;}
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
    if(g.page==='prepare'&&g.axis==='horizontal'&&g.drag){
      const from=this.loadoutCard(g.region),to=this.loadoutCard(this.regions.find(r=>regionContains(r,x,y))??null);
      if(from&&to&&from!==to&&!this.maneuverLock(from)&&!this.maneuverLock(to)&&!this.session.busy){
        this.strategySwap=from;this.chooseStrategy(to);
      }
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
    if(g.page==='prepare'&&!this.librarySelection&&!this.modal&&!g.drag&&x>=12&&x<=this.viewport.width-12){
      const clipped=this.clippedStrategyRows.find(row=>y>=row.y&&y<row.end&&g.y>=row.y&&g.y<row.end);
      if(clipped)this.scroll=clipped.scroll;
    }
    if(this.modal||this.campDetailsOpen||this.session.page!=='battle')return;
    if(g.source&&this.session.match?.battle.camps.find(c=>c.id===g.source)?.owner!=='P'){this.cancel();return;}
    if(this.regions.some(r=>!(this.card&&(r.id.startsWith('upgrade-camp-')||r.id.startsWith('ability-')||r.id.startsWith('relay-mark-')))&&!(g.drag&&g.source&&(r.id.startsWith('upgrade-camp-')||r.id.startsWith('ability-')||r.id.startsWith('relay-mark-')))&&x>=r.x&&x<=r.x+r.w&&y>=r.y&&y<=r.y+r.h)){this.cancel();return;}
    if(g.drag&&this.card&&this.card!=='march'){this.cancel();return;}
    if(g.drag&&!g.source){this.card=null;return;}
    const target=g.drag&&g.source?this.dragTarget(x,y,g.source,g.relayVia):this.campAt(x,y);
    if(g.drag&&g.source){if(target&&target.id!==g.source){
      const march=this.card==='march';this.card=null;this.selected=null;
      void this.session.action({kind:'dispatch',sourceId:g.source,targetId:g.relayVia??target.id,march,...(g.relayVia&&target.id!==g.relayVia?{relayTargetId:target.id}:{})});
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
      const zones=(b.ambushes??[]).filter(v=>v.roadId===id&&v.untilMs>b.gameMs);
      if(this.card==='ambush'||zones.length){
        const zone=zones.find(v=>!v.triggered)??zones[0];
        const length=distance(from,to),t=.5+ambushRadius(length)/length;
        const edge=this.project(from.x+(to.x-from.x)*t,from.y+(to.y-from.y)*t);
        drawAmbushMarker(c,p,edge,b.gameMs,quiet,focused===id?scale*1.3:scale,zone?.faction,zone?(zone.untilMs-b.gameMs)/AMBUSH.durationMs:1,zone?.triggered);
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
  private maneuverTarget(card:'recall'|'ambush',x:number,y:number):string|null{
    const b=this.session.match!.battle;
    const {width,height,top,bottom}=this.viewport;
    if(x<0||x>width||y<this.cardHintY+36||y>height-bottom-72-fieldOrderLift(height,top,bottom))return null;
    const finger={x,y};
    let target:string|null=null,best=card==='recall'?40:24;
    if(card==='recall'){
      for(const army of b.armies){
        if(army.faction!=='P'||army.maneuver?.returning)continue;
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
        const segment=roadSegment(from,to,padding);
        if(!segment)continue;
        const d=segmentDistance(finger,segment.from,segment.to);
        if(d<=best){best=d;target=roadId(a,z);}
      }
    }
    return target;
  }
  private commitManeuverAt(card:'recall'|'ambush',x:number,y:number):void{
    this.card=null;this.selected=null;
    const target=this.maneuverTarget(card,x,y);
    if(!target){this.notify(card==='recall'?'请点选或拖到在途己军附近':'请点选或拖到道路上');return;}
    const b=this.session.match!.battle;
    const reason=card==='recall'&&recallReason(b,target,'P');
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

  wheel(delta:number):void{if(this.modal)this.modalScroll=Math.max(0,Math.min(this.modalMaxScroll,this.modalScroll+delta));else if(this.librarySelection)this.detailScroll=Math.max(0,Math.min(this.detailMaxScroll,this.detailScroll+delta));else if(this.session.page!=='battle')this.scroll=Math.max(0,Math.min(this.maxScroll,this.scroll+delta));}
}
