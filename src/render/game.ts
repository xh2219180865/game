import {BOON_BY_ID,type BoonId} from '../core/boons.ts';
import {claimableRankLevels,RANK_ROAD_REWARDS} from '../core/rank-road.ts';
import {CHEST_DRAW_COST,MAX_STRATEGY_STAR,STRATEGY_GROWTH,strategyStar,starCooldownMultiplier} from '../core/strategy-growth.ts';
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
import {MANEUVER_UNLOCKS, RANK_MERIT, isRankedPassive, weeklyPassives, CURRENT_RULES, MARCH, MILESTONE, AMBUSH, ENGAGEMENT_V1, FEINT, RECALL, RAMPART, MOBILIZE, SUPPLY_CAP} from '../core/config.ts';
import {weeklyHonorsBody} from './weekly-honors-view.ts';
import { BattleParticles, DecisiveAtmosphere, drawRiverFlow } from './battle-atmosphere.ts';
import { DEFAULT_MATCH_DURATION, AIM_SPEED_PERCENT, DECISIVE_PRODUCTION, DECISIVE_SPEED, decisiveStart, isDecisive, participationMinimumMs, type MatchDuration } from '../core/pace.ts';
import { DAILY_AFFIXES, DAILY_FIRST_WIN_MERIT } from '../core/daily.ts';
import type { WeekBest } from '../core/weekly-honors.ts';
import { STARTER_WINS,totalPassiveLayers } from '../core/weekly-honors.ts';
import {parseCampaign,parseInvitation,scoreOf} from '../core/campaign.ts';
import {compareChallenge,formatTime as time} from './challenge-report.ts';
import {conquestSummary,resultHighlight,reportSummary,drawVictoryHighlight} from './result-highlight.ts';
import {HIGHLIGHTS,HIGHLIGHT_RULES,type HighlightId,victoryReason} from '../core/battle-review.ts';
import {COMBOS,COMBO_RECIPES,COMBO_WINDOW_MS,activeComboHints} from '../core/strategy-combos.ts';
import {BANNERS,bannerOpen,TITLES,SKINS,knownWins,bonusAvailable} from '../core/cosmetics.ts';
import {drawCosmeticTrail,drawRankBannerArt,drawSkinCampAura,drawUnitSkinAura} from './cosmetics.ts';
import {ComboCinematic,COMBO_TAB_HEIGHT,drawComboTab} from './combo-cinematic.ts';
import type {AdPlacement} from '../platform/ads.ts';
import {challengePlace,preparationPayload,reportPayload,type SharingPort,type SharePayload,type ShareOutcome} from '../platform/sharing.ts';
import { drillCue, lessonCue, openingCue } from './lesson-guidance.ts';
import { depotName, cityEffect, hasActiveGarrison, cityBadgeLayout, drawCityPlaque, drawUpgradeArrow, upgradeArrowRect, visibleWeaponRange, isStrategicCity, drawCitySelection } from './city-identity.ts';
import { CITY_FEET_Y, cityBaseLift, drawFieldCity } from './field-city.ts';
import { combatCaption, drawArmyScale, hitScale, rampartHit } from './combat-feedback.ts';
import { CityAbilityFeedback, drawCityAbilityBadge, drawCityAbilityPulse, drawCityWeaponHit } from './city-abilities.ts';
import { CITY_ABILITIES, weaponOf, weaponRange, weaponInterval, weaponDamage, FIRE_OIL, STONE } from '../core/city-abilities.ts';
import { drawFireReflection, drawFireGround, drawRoofFire, drawTacticImpact, drawTacticWindow, tacticImpactDuration, validSupply } from './tactic-impact.ts';
import { TACTICS, SELECTABLE_ACTIVE_IDS, STRATEGY_PRESETS, recommendedDeck, equippedOrders, tacticCooldown, cooldownLeft, orderReady } from '../core/tactics.ts';
import {preparationLayout,strategyPageArt,PASSIVE_LABEL,strategyDetail,passivePercent,passiveRewardPreview} from './strategy-pages.ts';
import {StrategyCarousel} from './strategy-carousel.ts';
import { GATE_ID, PRESET_TOPOLOGY, RANDOM_TEMPLATES, isPreset, roadKind, segmentDistance, MAP_THEMES, mapTheme, OUTPOST_GARRISON, spacedSites, SITE_BOUNDS, SITE_GAP, TOPOLOGY_NAMES } from '../core/topology.ts';
import { badgeRadius,plaquePigment } from './plaque-material.ts';
import { CAMP_ART_BOX, CITY_FITTINGS,campSize } from './camp-architecture.ts';
import { drawDeskScene, drawHomeLight, drawReportScene, resultMood, meritRuler } from './page-scenes.ts';
import { displayFont, getFontRevision } from './typography.ts';
import { drawManualDiagram, LESSON_CHAPTER, RELAY_DWELL_MS, type ManualChapter } from './field-manual.ts';
import { GameSession } from '../app/session.ts';
import type { Page, SessionPresentation } from '../app/session.ts';
import { battleStats, drillStep, factionOf } from '../core/battle.ts';
import { VOLLEY_PERCENT, DEPOT_PERCENT, CAMP_CONFIG, FORTIFICATION_MAX_LAYERS, belowRewardCap, campCapacity, productionRate, mobilizeCapacity, upgradeRule } from '../core/config.ts';
import { asNumber } from '../core/fraction.ts';
import { armyPosition, distance } from '../core/geometry.ts';
import { battleMap, MAPS, neighbors } from '../core/maps.ts';
import { CARDS, beijingDateAt, lessonOpen, lessonWon, TUTORIAL_LESSONS as LESSON_IDS, DRILL_MERIT, nextWeekAt, ALL_PASSIVE_IDS, passiveLevel, cardUnlocked, canRefreshChoice, COMMANDER_LEVELS, commanderProgress, rankName, rankProgress, MERIT_PER_LEVEL, RANKS, FIRST_RANDOM_MERIT, TIERED_MERIT } from '../core/progress.ts';
import type { ActiveCardId, PassiveCardId, Army, Battle, BattleEvent, Camp, CardId, FactionId, Point } from '../core/types.ts';
import { arrivalAccent, COLORS, departureAccent, factionColor, factionName, flag, marchingSoldier, passiveRewardSymbol, rounded, soldierHit } from './art.ts';
import { arrivalComparison, battleAccentCost, cardTargetPreview, dispatchPreview, incomingSummary, resultExplanation, resultTitle, standingSummary, isMarching, slowedOnRoad, chargeImpact, LastCampAlerts, StableArmyLabels, placeArmyLabels, placeUpgradeCost, selectBattleAccents, separateMarchCounts } from './battle-presentation.ts';
import type { FieldObstacle, Rect } from './battle-presentation.ts';
import { RetreatPresentation } from './retreat.ts';
import { drawTerrain } from './terrain.ts';
import { CAPTURE_MS, CAPTURE_WAVE_MS, type CaptureChange, drawCaptureFlag, drawCampGlow, drawHitLight, drawStrategyTarget, drawAmbushMarker, drawCaptureWave, captureScale, drawTacticalRoute, impactFrame, TroopGains, marchFormation, drawIncomingFront, drawCaptureGlow, drawThreatRing } from './battle-polish.ts';
import { countdown, finalMargin, drawFieldHeader, drawFieldOrderRack, FIELD_SIDE, fieldOrderLift } from './battlefield-ui.ts';
import { battlefieldLandforms, drawBattlefieldLandforms, drawBattlefieldBridges } from './battlefield-landforms.ts';
import { ChainFire,roadSegment, drawRoads, drawMarchGuide, marchTrail, shotAccent, tacticalAccent, tacticalDuration, upgradeAccent } from './tactical-art.ts';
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
import { drawCardFocus, drawOrderCard, drawOrderCooldown, drawRackGround } from './order-card.ts';
import { drawStrategyIllustration } from './strategy-illustration.ts';
import { drawSampleGround } from './sample-ground.ts';
import { drawCampActivity } from './camp-life.ts';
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
type Gesture={id:number;x:number;y:number;lastY:number;point:Point;region:Region|null;tapCamp?:string;source:string|null;chainSources?:string[];drag:boolean;page:Page;context:string;started:number;carouselStart:number|null;axis:'pending'|'horizontal'|'vertical';relayVia?:string;relayCandidate?:string;relaySince?:number;order?:ActiveCardId|null;inspect?:ActiveCardId};
const BOON_ART:Record<BoonId,CardId>={
  'cavalry-rush':'logistics','supply-surge':'supply','fire-fury':'feint','iron-bastion':'rampart',
  'rapid-orders':'stratagem','war-drums':'mobilize','archer-storm':'barrage','forced-blitz':'march',
};
type Modal={danger?:boolean;single?:boolean;title:string;body:string;label:string;cancelLabel?:string;emphasis?:string;showcase?:{cardId:ActiveCardId;rarityColor:string;rarityLabel:string;star:number;previousStar?:number;tag?:string};run:()=>void;dismiss?:()=>void;later?:()=>void};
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
    first:'先占上方弓兵营，增援后再争中心',alternative:'也可沿右路步兵营包抄',tease:'外圈包抄',art:'camp-barracks-2',prize:TITLES[1]},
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
const linkedCampNote='箭塔守路 · 战鼓骑兵突袭';
const fixedRadial=(spec:Battle['topology'])=>spec?.template==='radial'&&spec.version===PRESET_TOPOLOGY&&isPreset(spec);
const steepRoad=(a:Point,b:Point)=>Math.abs(a.x-b.x)<Math.abs(a.y-b.y)*.65;
const DRILL_ORDERS=['feint','march'] as const;

const PROFILE_TABS=[['career','生涯'],['vault','领赏'],['chronicle','名战录'],['appearance','外观']] as const;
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
  private friendBoard?:{week:string;canvas:HTMLCanvasElement|null};
  private underAttackUntil=0;
  private chainTipShown=false;
  resources?:{failed:()=>boolean;reload:()=>Promise<void>};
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
  private lastCityTap:{campId:string;tier:number;at:number;context:string}|null=null;
  private activeCard:ActiveCardId|null=null;
  private cardSelectedAt=0;
  get aiming():boolean{
    const s=this.session,b=s.match?.battle,order=this.gesture?.order??this.card;
    const live=s.page==='battle'&&b?.status==='running'&&b.deadlineMs!==null&&this.viewportUsable&&!this.modal;
    if(!live)return false;
    if(this.gesture?.inspect)return false;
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
  private boonModalStarted=0;
  private boonModalOpen=false;
  private cardWasCooling=new Set<ActiveCardId>();
  private cardReadyFlash=new Map<ActiveCardId,number>();
  private captureStreak=0;
  private lastCaptureAt=-99999;
  private streakBanner:{text:string;at:number}|null=null;
  private popScale(ageMs:number,reduced:boolean):number{
    if(reduced||ageMs>=180)return 1;
    const t=Math.max(0,ageMs)/180;
    return t<.65?.9+.125*(t/.65):1.025-.025*((t-.65)/.35);
  }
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
  private quickCity=false;
  private upgradePending=false;
  private profileTab:typeof PROFILE_TABS[number][0]='career';
  private rankRulesOpen=false;
  private appearanceKind:AppearanceKind='title';
  private previewPlant=-Infinity;
  private showcaseTroop:'all'|'infantry'|'archer'|'cavalry'|'guard'='all';
  private previewSkin:import('../core/cosmetics.ts').SkinId|null=null;
  private previewBanner:import('../core/cosmetics.ts').BannerId|null=null;
  private helpTab:typeof HELP_TABS[number][0]|null=null;
  private lessonOrigin:{page:Page;parent:Page;scroll:number;details:boolean}|null=null;
  private helpScroll=0;
  private resultDetailsOpen=false;
  private reportCache?:{record:import('../core/progress.ts').Settlement;summary:ReturnType<typeof conquestSummary>};
  private reportScroll=0;
  private rewardScroll=0;
  private pauseDetailsOpen=false;
  private cardRulesOpen=false;
  private prepareOptionsOpen:false|'friends'|'advanced'|'presets'|'combos'=false;
  private editingDeck=false;
  private pendingReserve:ActiveCardId|null=null;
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
    this.toastPage=this.session.page;this.toastText=message;this.toastUntil=Date.now()+(this.session.page==='prepare'&&message.includes('已切换为')?1400:3200);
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
        if(previous==='P'&&event.faction!=='P')this.underAttackUntil=Math.max(this.underAttackUntil,this.now+1400);
        this.campOwners.set(id,event.faction);
        // Only the final loss preceding elimination gets the last-city emphasis.
        const last=!!previous&&events.some(e=>e.type==='eliminated'&&e.faction===previous&&e.atMs===event.atMs)
          &&![...this.campOwners.values()].includes(previous);
        const interrupted=this.effects.some(f=>f.change&&f.event.targetId===id&&event.atMs-f.created<CAPTURE_MS);
        change={previous:interrupted||previous===event.faction?undefined:previous,last};
        this.effects=this.effects.filter(f=>f.event.targetId!==id||f.event.type==='arrival'&&f.event.atMs===event.atMs||
          (!f.event.rampartBlocked&&!['rampart','mobilize','supply'].includes(f.event.reason??'')&&f.event.type!=='capture'&&f.event.type!=='arrival'));
      }else if((event.type==='arrival'||event.type==='garrison-loss')&&owner==='P'&&event.faction&&event.faction!=='P'){
        this.underAttackUntil=Math.max(this.underAttackUntil,this.now+1100);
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
        const chargeReceipt=event.type==='garrison-change'&&event.reason==='arrival'&&events.some(e=>
          e.atMs===event.atMs&&e.targetId===event.targetId&&chargeImpact(e)&&e.defenderLoss===-event.amount!);
        if(!chargeReceipt)this.troopGains.consume(event,owner??null,event.atMs,this.strategyFeedback.boosted(battle,event),delay);
        this.crossScreen.consume(battle,event,quiet);
      }
      if(event.type!=='production'){
        if(this.effects.length>=100)this.effects.shift();
        const uniform=!quiet&&event.type==='army-loss'&&event.reason==='barrage'&&event.targetId
          ?this.retreats.lastUniform(event.targetId):undefined;
        this.effects.push({event,created:event.atMs+delay,owner,uniform,change,blockAt:block?event.atMs+flight:undefined,
          caption:battle&&!change&&!(this.session.profile?.settings.compactDamage&&['arrival','garrison-loss','army-loss','garrison-change','volley','tower-shot'].includes(event.type))?combatCaption(event,battle,events):null});
      }
    }
    if(this.seenEffects.size>400)this.seenEffects=new Set([...this.seenEffects].slice(-200));
    const battle=this.session.match?.battle;
    if(battle)this.strategyFeedback.observe(battle);
    if(battle)this.comboCinematic.consume(battle,events);
    if(battle)this.particles.consume(battle,events,!!this.session.profile?.settings.reducedMotion);
    if(battle)this.cityFeedback.consume(battle,events,!!this.session.profile?.settings.reducedMotion);
    if(battle)this.retreats.consume(battle,events,!this.session.profile?.settings.reducedMotion);else this.retreats.reset();
    if(battle){
      for(const e of events){
        if(e.type==='capture'&&e.faction==='P'){
          this.captureStreak=battle.gameMs-this.lastCaptureAt<=9000?this.captureStreak+1:1;
          this.lastCaptureAt=battle.gameMs;
          if(this.captureStreak>=2){
            const text=this.captureStreak===2?'✦ 连夺二城！ ✦':this.captureStreak===3?'✦ 三连破城！ ✦':`✦ 势如破竹 · ${this.captureStreak}连夺！ ✦`;
            this.streakBanner={text,at:battle.gameMs};
          }
          if(!this.chainTipShown&&!battleMap(battle).tutorial&&battle.camps.filter(c=>c.owner==='P').length>=2){
            try{if(globalThis.localStorage?.getItem('four-banners:chain-tip'))this.chainTipShown=true;}catch{}
            if(!this.chainTipShown){
              this.chainTipShown=true;
              try{globalThis.localStorage?.setItem('four-banners:chain-tip','1');}catch{}
              this.notify('技巧：拖兵时顺势扫过多个己城，可多城齐发');
            }
          }
        }
      }
    }
  }
  private syncMatch():void {
    const restored=this.restorationVersion!==this.session.restorationVersion;
    if(restored||this.matchId!==this.session.match?.battle.id){
      this.cityFeedback.reset();this.campOwners.clear();
      this.matchId=this.session.match?.battle.id??null;this.restorationVersion=this.session.restorationVersion;
      this.crossScreen.reset();this.strategyFeedback.reset();this.particles.reset();this.decisiveAtmosphere.reset();this.chainFire.reset();this.comboCinematic.reset();this.comboLifts.clear();this.launches.clear();this.terrainLayer=undefined;this.effects=[];this.cityHintUntil=0;this.lastCityTap=null;this.seenEffects.clear();this.troopGains.reset();this.retreats.reset();this.armyLabels.reset();this.armyBadges=undefined;
      this.boonModalOpen=false;this.cardWasCooling.clear();this.cardReadyFlash.clear();this.captureStreak=0;this.lastCaptureAt=-99999;this.streakBanner=null;
      if(restored){this.threats=new LastCampAlerts();this.resultFeedback=null;this.passiveReward=null;this.passiveStart=null;}
    }
  }
  private inputContext():string {const s=this.session,p=s.profile,backup=s.backup;return JSON.stringify([s.page,this.friendBoard?.week,s.page==='ranks'?[this.profileTab,this.rankRulesOpen,this.appearanceKind,p?.cosmetics.title,p?.cosmetics.banner,p?.cosmetics.skin]:null,this.helpTab,s.lessonsExpanded,this.atlasSelection,this.atlasSection,s.page==='home'?[s.primaryAction,s.mapMode,s.mapTemplate]:null,this.librarySelection,this.detailRevision,s.page==='prepare'?[this.editingDeck,this.libraryReturnScroll,this.strategySwap,p?.strategyLoadout,s.mapMode==='daily'?s.today:null]:null,this.session.restorationVersion,p?.choice?.state,p?.choice?.candidateIds,p?.generation,s.match?.battle.id,s.match?.battle.boons?.pending?.campId,!!s.match?.battle.result,p?.latestResult?.matchId,p?.choice?.choiceId,p?.weekId,backup?.data.generation,backup?.revision,backup?.writtenAt,backup?.checksum,this.viewport.width,this.viewport.height,this.viewport.top,this.viewport.bottom]);}
  private clearInput(clearChoice=true):void {this.inputVersion++;this.gesture=null;this.lastCityTap=null;this.strategyDeck.cancel(this.now,!!this.session.profile?.settings.reducedMotion);this.card=null;this.selected=null;this.cityHintUntil=0;if(clearChoice)this.selectedChoice=null;this.modal=null;this.quickCity=false;}
  cancel(id?:number):void{if(id!==undefined&&this.gesture?.id!==id)return;this.inputVersion++;this.gesture=null;this.lastCityTap=null;this.strategyDeck.cancel(this.now,!!this.session.profile?.settings.reducedMotion);this.card=null;this.resultFeedback=null;this.passiveReward=null;this.passiveStart=null;}
  escape():void{
    if(this.friendBoard&&!this.modal){this.boardAction('close');return;}
    const hasInput=!!(this.gesture||this.card||this.selected||this.modal);
    if(this.renderedContext!==this.inputContext()){this.clearInput();if(!hasInput&&this.session.page==='battle')void this.session.pause();return;}
    this.cancel();
    if(this.modal){const dismiss=this.modal.dismiss;this.modal=null;dismiss?.();return;}
    if(this.librarySelection){this.closeCardDetails();return;}
    if(this.prepareOptionsOpen){this.togglePreparationOptions();return;}
    if(this.libraryReturnScroll!==null){this.togglePreparationLibrary();return;}
    if(this.session.page==='ranks'&&this.rankRulesOpen){this.rankRulesOpen=false;this.scroll=0;return;}
    if(this.helpTab){this.closeHelp();return;}
    if(this.resultDetailsOpen){this.toggleResultDetails();return;}
    if(this.session.page==='atlas'&&this.session.lessonsExpanded){this.session.lessonsExpanded=false;this.scroll=0;return;}
    if(this.strategySwap){this.strategySwap=null;return;}
    if(this.editingDeck){this.toggleDeck();return;}
    if(this.quickCity&&this.selected){this.quickCity=false;this.selected=null;return;}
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
  private button(id:string,label:string,x:number,y:number,w:number,h:number,run:()=>void,style:ButtonStyle='secondary'):void{
    const c=this.ctx,pressed=this.gesture?.region?.id===id&&!this.gesture.drag;
    const center=drawControlFace(c,x,y,w,h,style,pressed,this.pressTravel(pressed));
    if(style==='primary'&&!pressed&&!this.helpTab&&!this.session.profile?.settings.reducedMotion&&w>=70){
      const phase=(this.now%3400)/3400;
      if(phase<.26){
        const p=phase/.26,sx=x-36+(w+72)*p;
        c.save();c.beginPath();c.rect(x+3,y+3,w-6,h-6);c.clip();
        const g=c.createLinearGradient(sx-22,y,sx+22,y+h);
        g.addColorStop(0,'rgba(255,244,200,0)');g.addColorStop(.5,'rgba(255,248,214,0.34)');g.addColorStop(1,'rgba(255,244,200,0)');
        c.fillStyle=g;c.beginPath();c.moveTo(sx-12,y);c.lineTo(sx+18,y);c.lineTo(sx+2,y+h);c.lineTo(sx-28,y+h);c.closePath();c.fill();
        c.restore();
      }
    }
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
    this.text(label,x+w/2,center,Math.min(14,(w-12)/Math.max(1,[...label].length)),UI[style].text,550,'center',true);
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
    const feather=['ranks','library','atlas','settings'].includes(this.session.page)||this.helpTab==='library'||this.libraryReturnScroll!==null;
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
    if(this.maxScroll>0){const track=bottom-top-8,thumb=Math.max(26,track*track/(track+this.maxScroll));this.ctx.fillStyle=this.nightPanel?'#D2B078B8':'#8B643D99';this.ctx.fillRect(right-8,top+4+(track-thumb)*this.scroll/this.maxScroll,3,thumb);}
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
    // Reserve a visible height step for each remaining upgrade on compact boards.
    const safeRise=this.grid?64*scale:SITE_GAP.y/2*scale-(20+(3-camp.tier)*6)*Math.min(1,scale);
    return Math.min(1.18*base,side/reach,safeRise/height);
  }
  private campVisual(camp:Camp){
    const p=this.point(camp),spaced=spacedSites(this.session.match?.battle.topology);
    const artScale=Math.min(this.board.k,(this.viewport.width-16)/360);
    const side=Math.min(p.x,this.viewport.width-p.x)-2;
    const size=spaced?28*this.fieldScale(camp,artScale,side):Math.max(20,30*this.board.k)*1.12,scale=size/28;
    const box=campSize(camp.type,camp.tier),ship=camp.id.startsWith('A05-')&&linkedShips(camp.id).length>0;
    const width=scale*(ship?48+camp.tier*8:box.width);
    const feet=p.y+CITY_FEET_Y,wall=feet-cityBaseLift(camp)*scale;
    const naturalHeight=feet-wall+(ship?width*.78:box.paintHeight*scale);
    // Fixed lesson sites have no fieldScale budget. Fit the paint without shrinking the drag target.
    const maxScale=spaced||camp.tier===3?1.2:camp.tier===2?1:.86;
    const safeHeight=spaced&&!this.grid?(SITE_GAP.y/2-20-6*(3-camp.tier))*this.board.k:Infinity;
    const fit=Math.min(1,maxScale*this.board.k/scale,(feet-this.viewport.top-82)/naturalHeight,safeHeight/naturalHeight);
    const roof=feet-naturalHeight*fit,top=spaced?roof:feet-naturalHeight;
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
    if(b&&this.comboCinematic.slots(b.gameMs))return top+106;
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
    const {width,height,top,bottom}=this.viewport;
    const limit=height-bottom-72-fieldOrderLift(height,top,bottom)-30;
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
      if(distance(p,{x,y})<=this.touchRadius(c)*(padding&&allowed?1.35:1))return true;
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
    if(hit&&hit.id!==origin.id)return allowed.includes(hit.id)&&hit.id!==sourceId?hit:null;
    const direct=this.campAt(x,y,1,allowed.filter(id=>id!==sourceId));
    if(direct)return direct;
    const from=this.point(origin),len=distance(from,{x,y});
    if(len<28||via&&hit===origin)return via?origin:null;
    let best:Camp|null=null,score=Math.cos(Math.PI/12);
    for(const site of b.camps){
      if(!allowed.includes(site.id)||site.id===sourceId)continue;
      const p=this.point(site),d=distance(from,p);
      const cos=((x-from.x)*(p.x-from.x)+(y-from.y)*(p.y-from.y))/(len*d);
      if(cos>score&&len<=d+this.touchRadius(site)){best=site;score=cos;}
    }
    return best;
  }
  draw(now:number):void{
    this.now=now;this.noticeBounds=null;const s=this.session,c=this.ctx,{width:w,height:h}=this.viewport;
    if(s.page!==this.toastPage)this.toastUntil=0;
    this.nightPanel=s.page!=='home'&&s.page!=='battle';
    const artRevision=(getArtRevision()+getFontRevision());
    if(this.renderedArtRevision!==artRevision){this.inputVersion++;this.gesture=null;this.renderedArtRevision=artRevision;}
    if(s.page!==this.previousPage){if(this.friendBoard)this.boardAction('close');const keepPauseDetails=this.previousPage==='pause'&&s.page==='settings'||this.previousPage==='settings'&&s.page==='pause';this.atlasSelection=null;this.prepareOptionsOpen=false;this.editingDeck=false;this.libraryReturnScroll=null;this.strategySwap=null;this.scroll=0;this.librarySelection=null;this.maxScroll=0;this.gesture=null;this.selected=null;this.card=null;this.modal=null;this.previousPage=s.page;this.carouselArea=null;this.pageStarted=now;this.underAttackUntil=0;if(!keepPauseDetails)this.pauseDetailsOpen=false;this.helpTab=null;this.resultDetailsOpen=false;this.cardRulesOpen=false;this.quickCity=false;this.aboutSection=null;this.manualChapter=0;this.manualStarted=null;this.manualChanged=null;this.settingVisuals.clear();
      if(s.page==='battle'){this.fromChallenges=false;this.atlasSection='maps';}
      if(s.page==='home'){this.fromChallenges=false;this.atlasSection='maps';this.openFriends=false;}
      if(s.page==='prepare'&&this.pendingReserve){this.editingDeck=true;this.strategySwap=this.pendingReserve;this.pendingReserve=null;this.scroll=Number.MAX_SAFE_INTEGER;}
      if(s.page==='prepare'&&this.openFriends){this.openFriends=false;this.togglePreparationOptions();}
      if(s.page!=='ranks'){this.rankRulesOpen=false;this.profileTab='career';this.appearanceKind='title';this.showcaseTroop='all';this.previewSkin=null;this.previewBanner=null;}
      if(s.page!=='atlas'&&this.lessonOrigin){
        const origin=this.lessonOrigin;this.lessonOrigin=null;
        if(s.page===origin.page){
          s.returnPage=origin.parent;this.scroll=origin.scroll;this.pauseDetailsOpen=origin.details;
        }
      }
    }
    const held=this.gesture;
    if(s.page==='prepare'&&held?.page==='prepare'&&!held.drag&&!this.modal&&held.context===this.inputContext()&&now-held.started>=400){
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
      this.clearInput();if(s.page==='battle')void s.suspend();
      drawDeskScene(c,w,h,'order-archive','#211008AB');
      this.box(8,10,w-16,h-20,'#21150FEB',3,'#BD9258');
      this.box(12,14,w-24,h-28,'#27180D77',3,'#775737');
      drawArt(c,'nav-lessons',w/2-27,h/2-94,54,54);
      this.text('当前窗口过窄，请竖屏全屏',w/2,h/2,Math.min(15,(w-34)/11),'#FFE1A7',600,'center');
      this.text('或拉宽画面以展开三国沙盘',w/2,h/2+26,Math.min(15,(w-34)/11),'#FFE1A7',500,'center');return;
    }
    if(s.page==='prepare'&&!this.librarySelection){
      drawDeskScene(c,w,h,this.libraryReturnScroll===null?'field-tent':'order-archive','#140A0576');
    }else if(s.page==='loading'){
      c.fillStyle='#24150E';c.fillRect(0,0,w,h);
      drawArt(c,'home',0,0,w,h,'cover');
      const shade=c.createLinearGradient(0,0,0,h);
      shade.addColorStop(0,'#29150873');shade.addColorStop(1,'#150B04CF');c.fillStyle=shade;c.fillRect(0,0,w,h);
    }else if(s.page==='recovery'){
      drawDeskScene(c,w,h,'war-table','#1E0F0596');
    }else if(s.page==='settings'){
      drawDeskScene(c,w,h,'field-tent','#12090562');
    }else if(this.friendBoard||s.page==='ranks'||s.page==='library'||(s.page==='pause'&&!s.match)){
      drawDeskScene(c,w,h,'order-archive','#180C0674');
    }
    if(s.page==='loading'){
      const titleWidth=Math.min(w-40,240);
      drawCourtyardHeading(c,(w-titleWidth)/2,h*.38-27,titleWidth,54);
      this.text(GAME_TITLE,w/2,h*.38,34,'#F4DFC0',750,'center',true);
      const art=getArtStatus(),x=Math.max(22,(w-282)/2),y=h*.66;
      this.box(x,y,w-2*x,12,'#231409',5,'#BB8448');
      c.fillStyle='#F4A246';c.fillRect(x+3,y+3,(w-2*x-6)*(art.ready+art.failed)/Math.max(1,art.total),6);
      this.text(art.failed?'部分画面暂用简图':`载入画面 ${art.ready}/${art.total}`,w/2,y+32,13,'#FFE0A3',500,'center');
      const tips=[`夺城可使冷却中策略立减 ${ENGAGEMENT_V1.captureCooldownMs/1000} 秒`,'拖到己城停顿片刻可设置续派','发光己城可轻点选择升级'];
      this.text('提示：'+tips[Math.floor((now-this.pageStarted)/3200)%tips.length],w/2,y+62,w<340?11:13,'#FCE5BE',500,'center');
    }
    else if(this.friendBoard)this.drawFriendBoard();
    else if(s.page==='battle')this.battle(!s.match?.battle.result);
    else if(this.helpTab)this.help();
    else if(s.page==='home')this.home();
    else if(s.page==='atlas')this.atlas();
    else if(s.page==='prepare'&&!this.librarySelection){if(this.libraryReturnScroll!==null)this.paintedLibrary();else this.prepare();}
    else if(s.page==='pause')this.pause();
    else if(s.page==='result'){c.save();const age=now-this.pageStarted;if(age<200&&!s.profile?.settings.reducedMotion)c.translate(Math.sin(age*.17)*2,Math.cos(age*.19)*1.5);this.result();c.restore();}
    else if(s.page==='library')this.library();
    else if(s.page==='ranks')this.ranks();
    else if(s.page==='settings')this.settings();
    else if(s.page==='recovery')this.recovery();

    if(this.librarySelection){
      if(s.page==='library'||this.helpTab==='library')this.drawLibraryCard();
      else if(s.page==='prepare'||s.page==='result')this.drawCardSheet();
    }
    if(s.page!=='battle'&&this.toastText&&Date.now()<this.toastUntil&&!this.modal&&!(s.page==='prepare'&&this.librarySelection)&&!this.toastText.startsWith('新周已开始，')){
      if(s.page==='prepare'||s.page==='result'){
        const report=s.page==='result',y=report?h-this.viewport.bottom-128:this.viewport.top+14,height=report?16:28;
        const toastX=report?16:84,toastW=w-toastX-16;
        this.box(toastX,y,toastW,height,'#33291F',3);this.text(this.toastText.slice(0,26),toastX+toastW/2,y+height/2,report?10:Math.min(12,(toastW-8)/this.toastText.length),'#EED6AB',400,'center');
      }else if(s.page==='settings'){
        // Keep retries and switches reachable even on the shortest supported screens.
        const y=this.viewport.top+Math.ceil(49*Math.max(1,Math.min(1.2,w/375)))+1;
        this.box(16,y,w-32,26,COLORS.ink,4);
        this.text(this.toastText,w/2,y+13,Math.min(13,(w-44)/this.toastText.length),'#FFFFFF',400,'center');
        this.noticeBounds={x:16,y,w:w-32,h:26};
      }else{
        const gift=s.page==='home'&&this.toastText.startsWith('新周起步礼已领')&&s.profile?.weeklyHonors?.starterBonus;
        const fade=gift?Math.min(1,(this.toastUntil-Date.now())/300):1;
        const y=s.page==='home'?Math.max(240,this.viewport.top+151)-(s.profile?.settings.reducedMotion?0:8*(1-fade)):h-this.viewport.bottom-58;
        if(gift){
          this.ctx.save();this.ctx.globalAlpha*=fade;
          this.box(18,y,w-36,46,'#291C11F5',5,'#D4A857');
          this.box(21,y+3,w-42,40,'#392516',4,'#896A3B');
          passiveRewardSymbol(this.ctx,43,y+23,15,gift,1,true);
          this.text(this.toastText,w/2+18,y+23,Math.min(13,(w-86)/this.toastText.length),'#FFE4A7',600,'center');
          this.ctx.restore();
          this.noticeBounds={x:18,y,w:w-36,h:46};
        }else{
        const lines=this.lines(this.toastText,w-48,13);
        this.box(16,y,w-32,44,COLORS.ink,4);
        lines.slice(0,2).forEach((line,i)=>this.text(line,w/2,y+(lines.length===1?22:13+i*18),13,'#FFFFFF',400,'center'));
        // A visible message owns taps in its bounds, including overlays on a scrolling list.
        this.noticeBounds={x:16,y,w:w-32,h:44};
        }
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
        const rules=daily?'每日一图固定地图、时长和难度，可自选策阵，周兵法生效。':fair?'公平场固定基础策阵，无周加成。':'默认公平切磋，可在布阵切换周兵法娱乐场。';
        const note=`${rules}${score?'战绩仅供参考。':''}${blocked}\n保留后可从首页继续，仅本次游戏有效。`;
        this.modal={title:fair?'公平挑战帖':daily?'每日挑战帖':'好友挑战帖',body:`${info}\n${target}\n${note}`,label:blocked?'保留挑战':'接受挑战',
          dismiss:()=>s.cancelChallenge(invitation),later:blocked?undefined:()=>s.keepChallenge(invitation),
          run:()=>void s.acceptChallenge(invitation)};
      }
    }
    if(this.modal!==this.shownModal){this.shownModal=this.modal;this.modalStarted=now;this.modalScroll=0;}
    if(this.modal){this.nightPanel=true;this.drawModal();}
    const modal=this.modal,choice=this.selectedChoice,campDetails=this.quickCity,selected=this.selected,prepareOptions=this.prepareOptionsOpen,aboutSection=this.aboutSection,manualChapter=this.manualChapter,manualStarted=this.manualStarted,resultDetails=this.resultDetailsOpen,cardRules=this.cardRulesOpen,pauseDetails=this.pauseDetailsOpen;
    this.regions=this.regions.map(r=>({...r,run:()=>{if(artRevision===(getArtRevision()+getFontRevision())&&context===this.inputContext()&&modal===this.modal&&choice===this.selectedChoice&&campDetails===this.quickCity&&selected===this.selected&&prepareOptions===this.prepareOptionsOpen&&aboutSection===this.aboutSection&&manualChapter===this.manualChapter&&manualStarted===this.manualStarted&&resultDetails===this.resultDetailsOpen&&cardRules===this.cardRulesOpen&&pauseDetails===this.pauseDetailsOpen)r.run();}}));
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
            this.notify(`新周起步礼已领 · 【${card.name}】+1 层`);
            this.toastUntil=Date.now()+3000;
          }
        });
      }};
  }
  private drawRedDot(x:number,y:number):void{
    const c=this.ctx,quiet=!!this.session.profile?.settings.reducedMotion;
    const pulse=quiet?0:(Math.sin(this.now/320)+1)/2;
    c.save();
    if(!quiet){
      c.globalAlpha*=.28+.24*pulse;c.fillStyle='#FF6B3D';
      c.beginPath();c.arc(x,y,5.2+pulse*2.2,0,Math.PI*2);c.fill();c.globalAlpha=1;
    }
    c.fillStyle='#E83B28';c.shadowColor='#FF813BB0';c.shadowBlur=5;
    c.beginPath();c.arc(x,y,4,0,Math.PI*2);c.fill();
    c.shadowBlur=0;c.strokeStyle='#FFE8B8CC';c.lineWidth=1;c.stroke();c.restore();
  }
  private homeHeader():void{
    const s=this.session,p=s.profile!,{width:w,height:h,top}=this.viewport,c=this.ctx;
    const compact=w<340,side=compact?10:16,spacious=h-top>=620;
    const prog=commanderProgress(p.rankPoints);
    const bannerId=p.cosmetics.banner??'plain';
    const crestW=compact?104:138;
    const mansionPressed=this.gesture?.region?.id==='mansion'&&!this.gesture.drag;
    const mansionCenter=drawControlFace(c,side,top+6,crestW,34,'quiet',mansionPressed,this.pressTravel(mansionPressed));
    const drewFlag=drawRankBannerArt(c,side+6,top+8,20,26,bannerId,this.now,p.settings.reducedMotion,'contain');
    const rank=rankName(p.rankPoints);
    const textX=drewFlag?side+26+(crestW-30)/2:side+crestW/2;
    this.text(rank,textX,mansionCenter-2,compact?11:13,UI.text.title,650,'center',true);
    // Mini gold commander EXP bar embedded along bottom edge of crest
    const barX=side+8,barY=top+35,barW=crestW-16,barFrac=prog.progress;
    c.save();
    c.fillStyle='#1C1009CC';c.fillRect(barX,barY,barW,3);
    c.fillStyle='#F5CA6A';c.fillRect(barX,barY,Math.max(2,barW*barFrac),3);
    c.restore();
    const rankClaims=claimableRankLevels(p.highestRankPoints,p.claimedRankLevels).length;
    const canDrawVault=(p.strategyShards??0)>=CHEST_DRAW_COST;
    const hasNewCosmetic=!!((p.latestResult?.newCosmetics?.length||p.latestResult?.newBanners?.length)&&!p.latestResult?.resultAcknowledged);
    const hasWeeklyHonor=!!(p.weeklyHonors&&s.hasWeeklyActivity&&!p.weeklyHonors.acknowledged);
    const floatingUrgent=s.primaryAction==='formal'&&s.mapMode==='preset'&&!this.passiveReward&&(rankClaims>0||canDrawVault||hasNewCosmetic);
    const hasClaim=s.primaryAction!=='lesson'&&((rankClaims>0||canDrawVault||hasNewCosmetic)&&!floatingUrgent||hasWeeklyHonor);
    if(hasClaim)this.drawRedDot(side+crestW-4,top+8);
    this.regions.push({id:'mansion',label:`主帅资料，${rank}`,x:side,y:top+6,w:crestW,h:44,run:()=>this.open('ranks')});
    // Place Settings beside the top-left commander crest so the WeChat top-right capsule zone stays 100% clear!
    const setX=side+crestW+6,setW=compact?46:52;
    const setPressed=this.gesture?.region?.id==='settings'&&!this.gesture.drag;
    const setCenter=drawControlFace(c,setX,top+6,setW,34,'quiet',setPressed,this.pressTravel(setPressed));
    this.text('设置',setX+setW/2,setCenter,compact?12:13,UI.text.body,600,'center',true);
    this.regions.push({id:'settings',label:'设置',x:setX,y:top+6,w:setW,h:44,run:()=>this.open('settings')});
    // Hero calligraphic masthead floating cleanly over the sunlit battlefield sky
    const titleY=spacious?top+86:top+66;
    const fontSize=spacious?Math.min(46,Math.floor((w-48)/GAME_TITLE.length)):Math.min(30,Math.floor((w-64)/GAME_TITLE.length));
    c.save();
    c.font=`700 ${fontSize}px ${displayFont()}`;
    c.textAlign='center';c.textBaseline='middle';
    const textW=c.measureText(GAME_TITLE).width;
    const wing=Math.min(44,Math.max(14,(w-textW-44)/2));
    if(wing>=14){
      const lineGrad=(x1:number,x2:number)=>{const g=c.createLinearGradient(x1,titleY,x2,titleY);g.addColorStop(0,'#E7BC6E00');g.addColorStop(1,'#F6D07ECC');return g;};
      c.fillStyle=lineGrad(w/2-textW/2-12-wing,w/2-textW/2-12);c.fillRect(w/2-textW/2-12-wing,titleY-.75,wing,1.5);
      c.fillStyle=lineGrad(w/2+textW/2+12+wing,w/2+textW/2+12);c.fillRect(w/2+textW/2+12,titleY-.75,wing,1.5);
    }
    c.shadowColor='#120502EE';c.shadowBlur=10;c.shadowOffsetY=4;
    c.strokeStyle='#4A180D';c.lineWidth=3;c.strokeText(GAME_TITLE,w/2,titleY);
    const gold=c.createLinearGradient(0,titleY-fontSize*.5,0,titleY+fontSize*.5);
    gold.addColorStop(0,'#FFFBEB');gold.addColorStop(.45,'#F8CE70');gold.addColorStop(1,'#C47D26');
    c.fillStyle=gold;c.fillText(GAME_TITLE,w/2,titleY);
    c.restore();
  }
  private homeInvite?:{code:string;campaign:ReturnType<typeof parseInvitation>};
  private homePreparation(y:number,code:string|null):string{
    const s=this.session,{width:w}=this.viewport,compact=w<340;
    const side=compact?16:24,width=w-side*2;
    // A saved invitation leads to its own preview. Never roll the player's random map here.
    if(code&&this.homeInvite?.code!==code)this.homeInvite={code,campaign:parseInvitation(code)};
    const invite=code?this.homeInvite?.campaign:null;
    const mode=invite?('date' in invite?'每日邀战':invite.fair?'公平邀战':'好友邀战'):s.challenge?.fair?'公平切磋':s.challenge?'周兵法娱乐场':s.mapMode==='daily'?'每日一图':s.mapMode==='random'?'随机生成':'主线战役';
    const title=mode+' · '+TOPOLOGY_NAMES[invite?.topology.template??s.selectedTemplate];
    const difficulty=AI_NAMES[invite?.difficulty??s.aiDifficulty];
    const summary=`${(invite?.durationMs??s.matchDuration)/60000} 分钟 · ${difficulty}电脑 · ${invite?'先布阵':'已配 '+s.strategyLoadout.length+' 策'}`;
    drawWarmCard(this.ctx,side,y,width,62);
    this.ctx.save();this.ctx.fillStyle='#8F281A';this.ctx.fillRect(side+5,y+6,3,50);this.ctx.restore();
    this.text(title,w/2,y+21,compact?16:18,UI.text.title,650,'center',true);
    this.text(summary,w/2,y+44,compact?12:14,UI.text.gold,450,'center');
    return invite?'原有配置':title+'，'+summary;
  }
  private homeNavigation(y:number,preparation:string):void{
    const s=this.session,p=s.profile!,{width:w,height:h}=this.viewport,c=this.ctx,art=this.strategyArt;
    const side=w<340?6:12,completed=LESSON_IDS.filter(id=>lessonWon(p,id)).length;
    const main=!!preparation&&s.primaryAction==='formal'&&s.mapMode==='preset';
    const skinDot=!!(p.latestResult?.newCosmetics?.length||p.latestResult?.newBanners?.length)&&!p.latestResult?.resultAcknowledged;
    const pending=p.choice?.state==='pending';
    const items:{id:string;title:string;icon:'nav-lessons'|'nav-library'|'nav-mansion'|'card-barrage';label?:string;dot?:boolean;run:()=>void}[]=[
      {id:'home-atlas',title:'战役',label:main?`战役，新兵演武 ${completed}/${LESSON_IDS.length}`:`战役，新兵演武 ${completed}/${LESSON_IDS.length}`,icon:'nav-lessons',run:()=>this.openAtlas('maps')},
    ];
    if(preparation){
      items.push({id:'home-prepare',title:'策阵',label:'布阵，'+preparation,icon:'nav-library',
        run:()=>{if(!s.challengeBlocked&&!s.rewardBusy)this.open('prepare');}});
      items.push({id:'home-skins',title:'皮肤',label:'皮肤外观，成长解锁军团外观',icon:'nav-mansion',dot:skinDot,
        run:()=>this.openWardrobe('skin')});
      if(!s.challenge&&!s.canContinueChallenge&&s.mapMode!=='daily'){
        items.push({id:'home-daily',title:'挑战',
          label:'挑战，每日一图、随机演武与好友切磋',icon:'card-barrage',run:()=>this.openAtlas('challenges')});
      }
    }else{
      items.push({id:'home-skins',title:'皮肤',label:'皮肤外观，查看成长解锁皮肤',icon:'nav-mansion',dot:skinDot,run:()=>this.openWardrobe('skin')});
      if(pending)items.push({id:'home-daily',title:'挑战',label:'挑战',icon:'card-barrage',run:()=>this.openAtlas('challenges')});
      items.push({id:'library',title:'兵法图鉴',label:`兵法图鉴，${SELECTABLE_ACTIVE_IDS.length} 策 · ${ALL_PASSIVE_IDS.length} 兵法`,icon:'nav-library',run:()=>this.open('library')});
    }
    const step=(w-2*side)/items.length,dockH=Math.max(48,h-this.viewport.bottom-y);
    c.save();
    const bg=c.createLinearGradient(0,y,0,h);
    bg.addColorStop(0,'#27170FF7');bg.addColorStop(1,'#140B07FC');
    c.fillStyle=bg;c.fillRect(0,y,w,h-y);
    c.fillStyle='#D6AA60CC';c.fillRect(0,y,w,1.5);
    c.fillStyle='#3E2514';c.fillRect(0,y+1.5,w,1.5);
    c.restore();
    for(const [i,{id,title,icon,label,dot,run}]of items.entries()){
      const left=Math.round(side+step*i),cell=Math.round(side+step*(i+1))-left;
      const x=left+cell/2,pressed=this.gesture?.region?.id===id&&!this.gesture.drag;
      if(dockH<62){
        this.text(title,x,y+dockH/2,w<320?13:14,UI.text.body,600,'center',true);
        if(dot)this.drawRedDot(x+18,y+10);
        this.regions.push({id,label:label??title,x:left,y,w:cell,h:Math.max(44,dockH),run});continue;
      }
      if(i)art.line(left,y+14,left,y+dockH-14,'#C9A46B48');
      if(pressed)this.box(left+3,y+5,cell-6,dockH-10,'#63401F96',4,'#DFB36B88');
      const hasIcon=drawArt(c,icon,x-14,y+7,28,28);
      if(dot)this.drawRedDot(x+14,y+10);
      this.text(title,x,y+(hasIcon?48:dockH/2),w<320?12:14,UI.text.body,600,'center',true);
      this.regions.push({id,label:label??title,x:left,y,w:cell,h:dockH,run});
    }
  }
  private paintedHome():boolean{
    const s=this.session,p=s.profile!,{width:w,height:h,top,bottom}=this.viewport,c=this.ctx;
    if(drawArt(c,'home',0,0,w,h,'cover'))drawHomeAtmosphere(c,w,h,this.now-this.pageStarted,p.settings.reducedMotion);
    else drawHomeScene(c,0,0,w,h);
    drawHomeLight(c,w,h,this.now-this.pageStarted,p.settings.reducedMotion);
    const shade=c.createLinearGradient(0,0,0,h);shade.addColorStop(0,'#140A06AA');shade.addColorStop(.24,'#160F0B08');shade.addColorStop(.60,'#160F0B00');shade.addColorStop(.82,'#140C08B8');shade.addColorStop(1,'#110906F2');c.fillStyle=shade;c.fillRect(0,0,w,h);
    this.nightPanel=true;
    this.homeHeader();
    const action=s.primaryAction,guide=action==='lesson';
    const canPrepare=action==='formal'||action==='daily'||action==='friend'||action==='invitation';
    const invitation=action==='invitation'?s.deferredChallenge:null;
    const saved=p.activeMatch?.battle;
    const note=action==='resume'&&saved?`${saved.topology?TOPOLOGY_NAMES[saved.topology.template]:MAPS[saved.mapId].name} · 暂停于 ${time(saved.gameMs)}`:
      action==='expired'?'本局已超时，确认后才会结束':action==='reward'?'待领战赏（1）':
      action==='report'&&p.choice?.state==='pending'?'待领战赏（1）':'';
    const condensed=h-top-bottom<500;
    const navY=h-bottom-(condensed?48:66),primaryY=navY-(condensed?60:72),mapY=primaryY-74;
    const noticeBottom=(canPrepare||guide?mapY:note?primaryY-44:primaryY)-10,noticeTop=top+(h-top>=620?116:86),noticeWidth=Math.min(300,w-48),noticeX=(w-noticeWidth)/2;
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
    }
    this.endScroll(first,noticeTop,noticeBottom,row+12);
    if(action==='formal'&&s.mapMode==='preset'&&!this.passiveReward){
      this.conquestHome(primaryY,navY,row+12+this.scroll);
      this.nightPanel=false;
      return true;
    }
    const side=w<340?16:24;
    const preparation=canPrepare?this.homePreparation(mapY,invitation):'';
    if(action==='reward'){
      this.button('primary',HOME_ACTION.reward,side,primaryY,w-side*2,56,()=>{
        if(s.primaryAction==='reward')s.primary();
      },'primary');
      this.drawRedDot(w-side-18,primaryY+14);
      this.homeNavigation(navY,'');this.nightPanel=false;return true;
    }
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
  private conquestHome(primaryY:number,navY:number,_noticesEnd:number):void{
    const s=this.session,p=s.profile!,{width:w}=this.viewport,c=this.ctx;
    const progress=conquestProgress(p),side=w<340?14:22,width=w-2*side;
    const stages=this.atlasStages(),key=s.selectedTemplate,current=stages.find(item=>item.id===key)!;
    const pick=progress.complete&&!s.mapTemplate;
    // Keep the siege-gate hero artwork completely open: show one forged war-decree banner above CTA.
    const decreeH=62,decreeY=primaryY-decreeH-10;
    drawWarmCard(c,side,decreeY,width,decreeH);
    c.save();c.fillStyle='#8F281A';c.fillRect(side+5,decreeY+6,3,decreeH-12);c.restore();
    const heading=pick?'六境皆定 · 挑选战役':`${current.chapter} · ${current.title}`;
    const goal=pick?`已征服 ${progress.cleared}/${MAIN_ROUTE.length} 境`:progress.finished&&!p.conquest?.best[key]?.won?'补征本关 · 派兵独胜':`已定 ${progress.cleared}/${MAIN_ROUTE.length} 境 · ${current.goal}`;
    this.text(heading,side+18,decreeY+21,w<340?15:18,UI.text.title,650,'left',true);
    this.text(goal,side+18,decreeY+44,w<340?11:13,UI.text.gold,500,'left');
    this.text('换关 ›',side+width-14,decreeY+decreeH/2,14,UI.text.gold,600,'right',true);
    this.regions.push({id:'home-stage',label:`${heading}，${goal}，点选切换战役`,x:side,y:decreeY,w:width,h:decreeH,run:()=>this.openAtlas('maps')});
    const prog=commanderProgress(p.highestRankPoints),next=prog.nextSkin,won=p.dailyChallenge?.date===s.today&&p.dailyChallenge.best.won;
    const newSkin=!p.latestResult?.resultAcknowledged&&!!p.latestResult?.newCosmetics?.length;
    const newBanner=!p.latestResult?.resultAcknowledged&&!!p.latestResult?.newBanners?.length;
    const rankClaims=claimableRankLevels(p.highestRankPoints,p.claimedRankLevels);
    const canDrawVault=(p.strategyShards??0)>=CHEST_DRAW_COST;
    const urgent=newSkin||newBanner||rankClaims.length>0||canDrawVault;
    const text=newSkin?'★ 新军团皮肤已解锁 · 点此前往穿戴 ›':newBanner?'⚑ 新军衔战旗已解锁 · 点此前往佩戴 ›':
      rankClaims.length?`★ 军阶领赏 · ${rankClaims.length} 份军饷箱待领取 ›`:
      canDrawVault?`★ 聚贤抽策 · 策略碎片已满 (${p.strategyShards}) 可抽策 ›`:
      !won?`每日一图 · 首胜 +${DAILY_FIRST_WIN_MERIT} 军功${prog.nextName?`（差 ${prog.remaining} 升 Lv.${prog.level+1}）`:''} ›`:
      next?`晋级目标 · 差 ${Math.max(0,next.merit-p.highestRankPoints)} 军功解锁【${next.name}】›`:'已达满级统帅 · 查看主帅外观 ›';
    const openFeature=()=>{if(newSkin)this.openWardrobe('skin');else if(newBanner)this.openWardrobe('banner');else if(rankClaims.length||canDrawVault){this.open('ranks');this.profileTab='vault';this.scroll=0;}else if(won)this.openWardrobe('skin');else s.openDailyPreparation();};
    if(urgent){
      // Floating upper-right treasure badge keeps the siege-gate hero artwork wide open (well below WeChat capsule).
      const quiet=!!p.settings.reducedMotion,bob=quiet?0:Math.sin(this.now/420)*2.5,glow=quiet?.5:(Math.sin(this.now/320)+1)/2;
      const fx=w-side-74,fy=this.viewport.top+68+bob,fw=74,fh=56;
      c.save();c.shadowColor='#FFBE55';c.shadowBlur=6+glow*8;
      this.box(fx,fy,fw,fh,'#561E10F2',8,'#F6CA6E');c.restore();
      const shortLabel=newSkin?'新皮肤':newBanner?'新战旗':rankClaims.length?`领赏(${rankClaims.length})`:'去抽策';
      this.text('★',fx+fw/2,fy+19,18,'#FFE68C',700,'center',true);
      this.text(shortLabel,fx+fw/2,fy+40,11.5,'#FFF2C8',700,'center',true);
      this.drawRedDot(fx+fw-5,fy+6);
      this.regions.push({id:'home-feature',label:text,x:fx,y:this.viewport.top+64,w:fw,h:64,run:openFeature});
    }else if(decreeY>=this.viewport.top+132&&_noticesEnd<=decreeY-34){
      this.box(side,decreeY-30,width,24,'#1E120BC8',12,'#D6A85E66');
      if(prog.nextName){
        c.save();c.fillStyle='#D6A85E38';c.fillRect(side+10,decreeY-8,(width-20)*prog.progress,2);c.restore();
      }
      c.save();c.fillStyle='#F2D8A2';c.font='500 11.5px sans-serif';c.textAlign='center';c.textBaseline='middle';
      c.fillText(text,w/2,decreeY-18,width-20);c.restore();
      this.regions.push({id:'home-feature',label:text,x:side,y:decreeY-40,w:width,h:44,run:openFeature});
    }
    this.button('primary',pick?'挑选战役再战':'进军'+current.title,side,primaryY,width,58,()=>{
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
    const s=this.session,p=s.profile!,{width:w,height:h,bottom}=this.viewport;
    const top=this.header('主帅资料',()=>{s.page=s.returnPage;})-12,edge=h-bottom;
    const width=(w-40-(PROFILE_TABS.length-1)*6)/PROFILE_TABS.length;
    const vaultAlert=claimableRankLevels(p.highestRankPoints,p.claimedRankLevels).length>0||(p.strategyShards??0)>=CHEST_DRAW_COST||(p.formalCompleted>0&&p.freeDrawDate!==s.today);
    for(const [i,[key,label]] of PROFILE_TABS.entries()){
      const tx=20+i*(width+6);
      this.manualTab('profile-'+key,label,tx,top,width,this.profileTab===key,()=>{
        this.profileTab=key;this.rankRulesOpen=false;this.scroll=0;
      });
      if(key==='vault'&&vaultAlert)this.drawRedDot(tx+width-6,top+8);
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
      this.profileTab==='chronicle'?this.chronicle(row):
      this.profileTab==='vault'?this.drawRankRoadAndVault(row):this.career(row);
    this.endScroll(first,start,edge,end+12);
  }
  private chronicle(row:number):number{
    const p=this.session.profile!,w=this.viewport.width,right=w-34;
    const earned=CHRONICLE_IDS.filter(id=>p.highlightCounts[id]>0).length;
    this.text('生涯高光',22,row+17,18,UI.text.title,600,'left',true);
    this.text(`已获 ${earned} / ${CHRONICLE_IDS.length}`,w-22,row+17,15,UI.text.gold,600,'right');
    this.text('每场正式战局完赛后，按优先级铭记一项高光',22,row+45,13,UI.text.muted);
    row+=66;
    const icons=['feint','barrage','rampart','march','recall','mobilize'] as const;
    for(const [i,id] of CHRONICLE_IDS.entries()){
      const n=p.highlightCounts[id],at=p.lastHighlightAt?.[id],first=p.firstHighlightAt?.[id],[rarity,condition]=CHRONICLE[id];
      const colors=rarity==='传奇'?['#872E1A','#FFDA77']:rarity==='稀有'?['#56314F','#F4D6FF']:['#70472C','#FFF0CC'];
      const splitDate=!!n&&(w<340||n>=1000000);
      const lines=this.lines(condition,w-116,12),height=(splitDate?79:61)+lines.length*18;
      drawWarmCard(this.ctx,16,row,w-32,height);
      this.box(24,row+(height-44)/2,44,44,n?'#5D381D':'#201D19',5,n?'#E1AF53':'#675C50');
      drawStrategyIllustration(this.ctx,26,row+(height-40)/2,40,40,icons[i]!,!n,false);
      this.text(HIGHLIGHTS[id],78,row+19,w<340?14:16,n?UI.text.gold:UI.text.title,600,'left',true);
      this.box(right-34,row+8,44,21,colors[0]!,4);
      this.text(rarity,right-12,row+19,12,colors[1]!,600,'center');
      lines.forEach((line,j)=>this.text(line,78,row+41+j*18,12,UI.text.body));
      const date=at!==undefined?'最近 '+beijingDateAt(at):first!==undefined?'首次 '+beijingDateAt(first):'首次日期未记录';
      const c=this.ctx;c.save();c.fillStyle=n?'#E6BA76':'#AD9D87';c.font='500 12px sans-serif';c.textAlign='left';
      if(splitDate){
        c.fillText(`已获 · ${n} 次`,78,row+height-35,w-110);
        c.fillText(date,78,row+height-17,w-110);
      }else c.fillText(n?`已获 · ${n} 次  ${date}`:'尚未获得',78,row+height-17,w-110);
      c.restore();
      row+=height+8;
    }
    this.text('策略组合',22,row+20,18,UI.text.title,600,'left',true);
    this.text('不计入高光',w-22,row+20,13,UI.text.muted,400,'right');
    row+=44;
    const cw=(w-40)/2;
    for(const [i,recipe] of COMBO_RECIPES.entries()){
      const x=16+i%2*(cw+8),y=row+Math.floor(i/2)*84,n=p.comboCounts?.[recipe.id]??0;
      this.box(x,y,cw,76,n?'#442811F2':'#211912ED',4,n?'#C4974B':'#624831');
      const size=w<340?20:26;
      [recipe.first,recipe.second].forEach((id,j)=>drawStrategyIllustration(this.ctx,x+6+size*j,y+9,size,size,id,!n,false));
      this.text(recipe.name,x+10+size*2,y+22,w<340?12:14,n?UI.text.gold:UI.text.body,600);
      this.text(n?`累计触发 ${count(n)} 次`:'尚未触发',x+cw/2,y+55,12,n?UI.text.gold:UI.text.muted,500,'center');
    }
    row+=252;
    const n=p.comboCounts?.relief??0;
    this.text('千里驰援 · 战术高光 · 急行增援守城',w/2,row+16,w<340?12:14,UI.text.gold,600,'center');
    this.text(n?`累计触发 ${count(n)} 次`:'尚未触发',w/2,row+41,12,UI.text.body,500,'center');
    return row+62;
  }
  private rankSummary(row:number):number{
    const points=this.session.profile!.rankPoints,{width:w}=this.viewport;
    const prog=commanderProgress(points),wide=w>=340,title=rankName(points);
    const hasTeaser=!!prog.nextSkin;
    const cardH=hasTeaser?164:142;
    drawWarmCard(this.ctx,20,row,w-40,cardH);
    const long=title.length>10&&this.lines(title,w-(wide?142:124),wide?22:17,true).length>1;
    if(!long)drawArt(this.ctx,'nav-mansion',32,row+10,wide?64:50,58);
    const x=long?w/2:wide?106:88,align=long?'center':'left';
    this.text(title,x,row+27,long?14:wide?22:17,UI.text.title,650,align,true);
    const meritLabel=`军功 ${points}`,meritMax=long?w-60:w-x-30;
    let meritSize=wide?15:13;
    while(meritSize>9&&this.lines(meritLabel,meritMax,meritSize).length>1)meritSize--;
    this.text(meritLabel,x,row+54,meritSize,UI.text.gold,600,align);
    meritRuler(this.ctx,34,row+76,w-68,prog.progress);
    const leftText=!prog.nextName?'已达满级统帅':`下一级还需 ${prog.remaining} 军功`;
    const rightText=prog.nextName?`${prog.earned} / ${prog.needed}`:'MAX';
    this.text(leftText,34,row+111,wide?13:11,UI.text.muted);
    this.text(rightText,w-34,row+111,wide?13:11,UI.text.gold,600,'right');
    if(prog.nextSkin){
      this.box(32,row+128,w-64,26,'#3B1911E0',4,'#D6A85EA6');
      const teaser=`Lv.${prog.nextSkin.level}【${prog.nextSkin.name}】· ${prog.nextSkin.effect}`;
      let tSize=wide?11:10;
      while(tSize>8&&this.lines(teaser,w-76,tSize).length>1)tSize--;
      this.text(teaser,w/2,row+141,tSize,'#FFE49E',600,'center');
    }
    return row+cardH+12;
  }
  private rankSheet(row:number):number{
    const {width:w}=this.viewport,points=this.session.profile!.rankPoints,prog=commanderProgress(points);
    const goal=prog.nextName?`升至 Lv.${prog.level+1} ${prog.nextName}还需 ${prog.remaining} 军功`:`已达最高等级 · Lv.${prog.level} ${prog.name}`;
    this.text(goal,w/2,row+18,w<340?15:18,UI.text.gold,650,'center',true);
    this.text('晋升解锁军团外观，不改变实战数值',w/2,row+44,w<340?10:12,UI.text.body,400,'center');
    row+=66;
    const rowH=40;
    drawWarmCard(this.ctx,20,row,w-40,COMMANDER_LEVELS.length*rowH+16,true);
    row+=8;
    for(const item of COMMANDER_LEVELS){
      const active=item.level===prog.level,color=active?UI.paper.seal:UI.paper.ink;
      const skin=SKINS.find(s=>s.level===item.level&&s.level>1);
      const banner=BANNERS.find(b=>b.level===item.level&&b.level>1);
      const unlockTag=skin&&banner?`★ ${skin.name.slice(0,2)}+龙旗`:skin?`★ ${skin.name}`:banner?`⚑ ${banner.name}`:item.points?`${item.points} 军功`:'起始';
      const hasUnlock=!!(skin||banner);
      if(active)this.box(29,row,w-58,rowH,'#AC6D3430',2,'#A36D39');
      this.text(`Lv.${item.level} ${item.name}`,34,row+rowH/2,w<320?11:w<340?13:15,color,600,'left',true);
      this.text(unlockTag,w<320?w*.58:w/2+18,row+rowH/2,w<340?10:12,hasUnlock?UI.paper.seal:color,hasUnlock?650:500,'center');
      this.text(active?'当前':item.level===prog.level+1?'下一级':item.points<=points?'已达':`${item.points}`,w-34,row+rowH/2,w<320?10:12,color,600,'right');
      row+=rowH;
    }
    return row+8;
  }
  private boardAction(step:'open'|'next'|'previous'|'close'):void{
    const s=this.session,week=s.profile?.weekId??this.friendBoard?.week;
    if(!week)return;
    const canvas=s.leaderboard.board?.(week,step)??null;
    this.friendBoard=step==='close'?undefined:{week,canvas};
    this.scroll=0;this.maxScroll=0;this.gesture=null;
  }
  private drawFriendBoard():void{
    const s=this.session,p=s.profile!,{width:w,height:h,bottom}=this.viewport;
    const top=this.header('好友周榜',()=>this.boardAction('close'));
    if(this.friendBoard!.week!==p.weekId)this.boardAction('open');
    const width=Math.min(354,w-32,(h-bottom-top-148)*330/402),height=width*402/330;
    const x=(w-width)/2,y=top+34;
    this.text(p.weekId+' 起 · 先比独胜次数，再比最佳战绩',w/2,top+12,w<360?11:13,UI.text.gold,550,'center');
    this.box(x-2,y-2,width+4,height+4,'#281A10',5,'#B48B4B');
    const canvas=this.friendBoard!.canvas;
    try{if(!canvas)throw Error();this.ctx.drawImage(canvas,x,y,width,height);}
    catch{this.text('暂时无法读取，稍后可刷新',w/2,y+height/2,14,UI.text.body,500,'center');}
    const cy=y+height+10,step=(w-40)/3;
    for(const [i,label]of ['上一页','刷新','下一页'].entries()){
      this.button('board-'+i,label,16+i*(step+4),cy,step,44,()=>this.boardAction(i===0?'previous':i===1?'open':'next'));
    }
    this.button('board-sync',p.leaderboard.optedIn?'关闭战绩同步':'开启战绩同步',16,cy+50,w-32,44,()=>{
      if(p.leaderboard.optedIn)void s.setLeaderboardSync(false);
      else this.modal={title:'开启好友榜同步？',body:'仅同步本周独胜次数、最佳战绩和当前军功。好友可以在榜中看到你的成绩，可随时关闭后续同步。',label:'开启同步',run:()=>void s.setLeaderboardSync(true)};
    });
  }
  private drawRankRoadAndVault(row:number):number{
    const s=this.session,p=s.profile!,w=this.viewport.width,narrow=w<340;
    const shards=p.strategyShards??0,claimed=new Set(p.claimedRankLevels??[]),curLv=commanderProgress(p.highestRankPoints).level;
    const claimable=claimableRankLevels(p.highestRankPoints,p.claimedRankLevels);
    const focus=RANK_ROAD_REWARDS.filter(m=>claimable.includes(m.level)||m.level===curLv+1).slice(0,3);
    const roadList=focus.length?focus:RANK_ROAD_REWARDS.slice(-2);
    // 1. 军阶之路 · 手动开箱领赏
    const roadH=50+roadList.length*60;
    drawWarmCard(this.ctx,20,row,w-40,roadH);
    this.text(narrow?'军阶领赏':'军阶领赏 · 开箱晋级',34,row+22,narrow?15:17,UI.text.title,650,'left',true);
    this.text(`策略碎片 ${shards}`,w-34,row+22,narrow?12:13,UI.text.gold,650,'right');
    let y=row+44;
    for(const m of roadList){
      const canClaim=claimable.includes(m.level),done=claimed.has(m.level);
      this.box(30,y,w-60,52,canClaim?'#4C2012EE':'#251811D8',4,canClaim?'#F6CA6E':'#7F623F');
      this.text(`Lv.${m.level} ${m.chestName}`,40,y+17,narrow?12:14,canClaim?'#FFE89E':UI.text.title,650,'left',true);
      this.text(`碎片 +${m.shards}${m.bonusMerit?` · 军功 +${m.bonusMerit}`:''}`,40,y+36,11,UI.text.body);
      if(canClaim){
        const bw=s.rewardsEnabled?68:82;
        this.button(`rank-claim-${m.level}`,'领取',w-36-bw,y+4,bw,44,()=>void s.claimRankMilestone(m.level,false),'primary');
        if(s.rewardsEnabled)this.button(`rank-double-${m.level}`,'双倍',w-42-bw*2,y+4,bw,44,()=>void s.claimRankMilestone(m.level,true),'secondary');
      }else{
        this.text(done?'已领取':`Lv.${m.level}可领`,w-42,y+26,12,done?UI.text.gold:UI.text.muted,600,'right');
      }
      y+=60;
    }
    row+=roadH+10;
    // 2. 聚贤抽策阁 · 永久升星 + 分享/激励预留位
    const freeReady=p.freeDrawDate!==s.today,adOpen=s.rewardsEnabled;
    const vaultH=138+Math.ceil(SELECTABLE_ACTIVE_IDS.length/2)*64;
    drawWarmCard(this.ctx,20,row,w-40,vaultH);
    this.text(narrow?'聚贤抽策':'聚贤抽策 · 永久升星',34,row+22,narrow?15:17,UI.text.title,650,'left',true);
    this.text(`碎片 ${shards}/${CHEST_DRAW_COST}`,w-34,row+22,narrow?12:13,shards>=CHEST_DRAW_COST?'#B8E696':UI.text.gold,650,'right');
    const runDraw=(source:'shards'|'share'|'ad')=>{void s.drawStrategyChest(source).then(res=>{
      if(!res||s.page!=='ranks')return;
      const {cardId,newStar,newlyUnlocked,overflowShards}=res,name=CARDS[cardId].name,meta=STRATEGY_GROWTH[cardId];
      const previousStar=newlyUnlocked?0:overflowShards?newStar:newStar-1;
      const seconds=(star:number)=>Math.round(tacticCooldown(CURRENT_RULES,cardId)*starCooldownMultiplier({[cardId]:star},cardId))/1000;
      this.modal={
        title:newlyUnlocked?'聚贤得宝 · 解锁绝技':overflowShards?'满星转化':`策略升星 · ${name}`,
        showcase:{cardId,rarityColor:meta.color,rarityLabel:meta.rarityLabel,star:newStar,previousStar,
          tag:newlyUnlocked?'新解锁':overflowShards?`+${overflowShards} 碎片`:`升至 ${newStar} 星`},
        emphasis:newlyUnlocked||overflowShards?undefined:`冷却 ${seconds(previousStar)}s → ${seconds(newStar)}s`,
        body:newlyUnlocked?`获得【${name}】（${meta.rarityLabel}）！\n${strategyDetail(cardId).summary}\n已可前往「策阵」配置出战。`:
          overflowShards?`【${name}】已满星，转化为策略碎片 +${overflowShards}。`:'常规冷却永久缩短。未计周兵法，公平场不生效。',
        label:'收下',single:true,run:()=>{},
      };
    });};
    const cols=adOpen?3:2,gap=6,btnW=(w-60-gap*(cols-1))/cols;
    this.button('vault-draw',adOpen?`抽策(${CHEST_DRAW_COST})`:`开箱抽策(${CHEST_DRAW_COST})`,30,row+42,btnW,44,()=>runDraw('shards'),shards>=CHEST_DRAW_COST?'primary':'secondary');
    this.button('vault-share',freeReady?(adOpen?'分享免费抽':'分享免费抽(1)'):'今日已抽',30+btnW+gap,row+42,btnW,44,()=>{
      if(this.sharing&&freeReady){void this.sharing.share({title:`${GAME_TITLE} · 快节奏三国夺城策略，点开即战！`}).then(()=>runDraw('share'),()=>runDraw('share'));return;}
      runDraw('share');
    },'secondary');
    if(adOpen)this.button('vault-ad','激励抽策',30+(btnW+gap)*2,row+42,btnW,44,()=>runDraw('ad'),'secondary');
    let gy=row+96;
    const cw=(w-68)/2,iconSize=40;
    for(const [i,id] of SELECTABLE_ACTIVE_IDS.entries()){
      const gx=30+(i%2)*(cw+8),rowY=gy+Math.floor(i/2)*64;
      const meta=STRATEGY_GROWTH[id],owned=p.unlockedActiveManeuvers.includes(id),star=strategyStar(p.strategyStars,id),trial=p.trialStrategy===id;
      const cardPressed=this.gesture?.region?.id===`trial-${id}`&&!this.gesture.drag;
      this.box(gx,rowY,cw,56,cardPressed?'#5C2F16F5':trial?'#4D2412F2':owned?'#2A1A11EB':'#1C1410E0',5,cardPressed||trial?'#FFE17D':meta.color+'B8');
      // Hand-painted strategy portrait framed by rarity color
      this.box(gx+6,rowY+8,iconSize,iconSize,'#160E09',4,trial?'#FFE17D':meta.color+'CC');
      drawStrategyIllustration(this.ctx,gx+8,rowY+10,iconSize-4,iconSize-4,id,!owned&&!trial,false);
      const tx=gx+iconSize+12;
      this.text(CARDS[id].short,tx,rowY+18,narrow?12:13,owned||trial?UI.text.title:UI.text.muted,650,'left',true);
      // Rarity pill badge
      this.box(gx+cw-34,rowY+9,28,16,meta.color+'2E',3,meta.color+'99');
      this.text(meta.rarityLabel,gx+cw-20,rowY+17,9.5,meta.color,700,'center');
      if(trial){
        this.text('★ 5★试用中',tx,rowY+39,10.5,'#FFE896',700);
      }else if(owned){
        const stars='★'.repeat(star)+'☆'.repeat(Math.max(0,MAX_STRATEGY_STAR-star));
        this.text(stars,tx,rowY+39,11,'#F7CA63',650);
      }else{
        this.text('未解锁·点试用',tx,rowY+39,10,UI.text.muted,500);
      }
      if(!trial&&(!owned||star<MAX_STRATEGY_STAR)){
        this.regions.push({id:`trial-${id}`,label:`试用满星${CARDS[id].name}`,x:gx,y:rowY,w:cw,h:56,run:()=>{
          const activate=()=>{void s.activateTrialStrategy(id,s.rewardsEnabled?'ad':'share').then(ok=>{if(!ok)return;const canPrep=!s.match&&!s.challengeBlocked&&s.primaryAction==='formal';this.modal={title:'✦ 5★ 满星试用已启用 ✦',showcase:{cardId:id,rarityColor:'#FFE17D',rarityLabel:'5★满星',star:MAX_STRATEGY_STAR,tag:'下局自动上阵'},body:`下局常规对战将自动携带 5★ 满星【${CARDS[id].name}】！
公平切磋模式不生效。`,label:canPrep?'去备战出征':'知道了',single:!canPrep,cancelLabel:'留在此页',run:()=>{if(canPrep)this.open('prepare');}};});};
          if(!s.rewardsEnabled&&this.sharing){void this.sharing.share({title:`${GAME_TITLE} · 试用满星【${CARDS[id].name}】，一起来夺城！`}).then(activate,activate);return;}
          activate();
        }});
      }
    }
    this.text('点击未满星策略可试用 5★ 满星（公平场不生效）',w/2,row+vaultH-14,10,UI.text.muted,500,'center');
    return row+vaultH+10;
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
    drawWarmCard(this.ctx,20,row,w-40,104);
    const cw=(w-40)/2;
    this.strategyArt.line(20+cw,row+10,20+cw,row+94,'#C99A5533');
    this.strategyArt.line(32,row+52,w-32,row+52,'#C99A5533');
    for(const [i,[label,value]]of stats.entries()){
      const cx=20+(i%2)*cw,cy=row+Math.floor(i/2)*52,val=String(value);
      const vSize=Math.max(8,Math.min(16,Math.floor((cw-18)/Math.max(1,val.length*.68))));
      this.text(label,cx+cw/2,cy+16,11,UI.text.muted,500,'center');
      this.text(val,cx+cw/2,cy+36,vSize,UI.text.gold,650,'center',true);
    }
    row+=114;
    const half=(w-48)/2;
    if(p.latestResult||p.weeklyHonors){
      if(p.latestResult)this.button('home-result','上局战报',20,row,p.weeklyHonors?half:w-40,44,()=>{s.page='result';});
      if(p.weeklyHonors)this.button('week-honors','周结算封赏',p.latestResult?28+half:20,row,p.latestResult?half:w-40,44,()=>this.openWeeklyHonors());
      row+=52;
    }
    if(s.leaderboard.board){this.button('profile-friends','好友周榜',20,row,w-40,44,()=>this.boardAction('open'));row+=52;}
    if(p.leaderboard.optedIn){
      const retry=p.leaderboard.syncStatus==='error'&&!!s.leaderboard.report;
      const hint=s.leaderboard.report?score.hint:'当前设备无法同步，战绩保存在本机';
      row=this.paragraph(hint+'。成绩同步不能恢复存档。',24,row+10,w-48,13,UI.text.muted,19)+6;
      this.button('leaderboard-sync','关闭同步',20,row,retry?half:w-40,44,()=>void s.setLeaderboardSync(false),'secondary');
      if(retry)this.button('leaderboard-retry','重试',28+half,row,half,44,()=>s.refreshLeaderboard(),'primary');
      row+=54;
    }
    this.text('当前外观',22,row+14,15,UI.text.title,600,'left',true);row+=28;
    if(s.match)row=this.paragraph('本局进行中，结束后可更换外观。',24,row+6,w-48,12,UI.text.gold,18)+4;
    const equipped={
      title:TITLES.find(item=>item.id===c.title)!,
      banner:BANNERS.find(item=>item.id===(c.banner??'plain'))!,
      skin:SKINS.find(item=>item.id===c.skin)!,
    };
    const chipGap=6,chipW=(w-40-chipGap*2)/3;
    for(const [i,[kind,label]]of APPEARANCE_TABS.entries()){
      const cx=20+i*(chipW+chipGap),name=equipped[kind].name;
      this.box(cx,row,chipW,50,'#2D241DEB',6,'#766044');
      this.text(label,cx+chipW/2,row+15,11,UI.text.muted,500,'center');
      const nSize=Math.min(13,(chipW-12)/Math.max(1,[...name].length));
      this.text(name,cx+chipW/2,row+34,nSize,UI.text.gold,600,'center',true);
      this.regions.push({id:'current-'+kind,label:`${label}，已装备${name}，查看外观`,x:cx,y:row,w:chipW,h:50,run:()=>this.openWardrobe(kind)});
    }
    row+=58;
    return row;
  }
  private drawReviewDais(row:number,skinId:import('../core/cosmetics.ts').SkinId,bannerId:import('../core/cosmetics.ts').BannerId,kind:AppearanceKind):number{
    const p=this.session.profile!,w=this.viewport.width,c=this.ctx,narrow=w<340,reduced=p.settings.reducedMotion;
    const skin=SKINS.find(s=>s.id===skinId)??SKINS[0],banner=BANNERS.find(b=>b.id===bannerId)??BANNERS[0];
    const daisH=kind==='banner'?140:narrow?178:206,left=20,dw=w-40;
    drawWarmCard(c,left,row,dw,daisH);
    c.save();
    if(kind==='banner'){
      drawArt(c,'home',left+4,row+4,dw-8,daisH-8,'cover');
      c.fillStyle='#21110A88';c.fillRect(left+4,row+4,dw-8,daisH-8);
    }else{
      const bg=c.createLinearGradient(0,row+4,0,row+daisH-4);
      bg.addColorStop(0,'#271D17');bg.addColorStop(.65,'#1A130F');bg.addColorStop(1,'#120C09');
      c.fillStyle=bg;c.fillRect(left+4,row+4,dw-8,daisH-8);
    }
    // Dark war-table spotlight so gold/silver/obsidian skins stand out clearly
    const spot=c.createRadialGradient(w/2,row+daisH*.56,8,w/2,row+daisH*.56,dw*.52);
    spot.addColorStop(0,(kind==='banner'?banner.color:skin.color)+'3C');
    spot.addColorStop(.65,'#26181038');
    spot.addColorStop(1,'#120A0600');
    c.fillStyle=spot;c.fillRect(left+4,row+4,dw-8,daisH-8);
    // Stone platform edge
    const floorY=row+daisH-30;
    c.fillStyle='#3A291CD8';c.fillRect(left+12,floorY,dw-24,4);
    c.fillStyle='#D6AE6877';c.fillRect(left+12,floorY,dw-24,1.2);
    c.restore();
    // Top showcase title strip
    const isPreview=kind==='banner'?banner.id!==(p.cosmetics.banner??'plain'):skin.id!==p.cosmetics.skin;
    const prefix=isPreview?(narrow?'试看 · ':'大帅点兵台 · 试看 '):(narrow?'点兵台 · ':'大帅点兵台 · ');
    const headerTitle=kind==='banner'?`${prefix}${banner.name}`:`${prefix}${skin.name}`;
    this.text(headerTitle,left+14,row+16,narrow?11:13,isPreview?'#FFE896':UI.text.gold,650,'left',true);
    this.text(kind==='banner'?`Lv.${banner.level} ${banner.rankTitle}`:skin.effect,left+dw-14,row+16,narrow?9:11,kind==='banner'?banner.color:'#FFE49E',600,'right');
    if(kind==='banner'){
      const age=this.now-this.previewPlant;
      drawArt(c,'camp-fort-3',left+6,row+62,124,74,'contain');
      c.save();c.beginPath();c.rect(left+3,row+23,dw-6,daisH-27);c.clip();
      drawCaptureFlag(c,left+95,row+101,'P',{previous:null,last:false},age<CAPTURE_MS?age:CAPTURE_MS+this.now,reduced,3.65,banner.id);
      c.restore();
      this.button('preview-plant','试看破城插旗',w-20-Math.min(142,dw*.5)-8,row+64,Math.min(142,dw*.5),46,()=>{this.previewPlant=this.now;});
      return row+daisH+8;
    }
    // Right dais: 4-Troop Legion Parade OR zoomed single-troop live showcase
    const troops:[import('../core/types.ts').TroopType,string][]=[['infantry','步兵'],['archer','弓兵'],['cavalry','骑兵'],['guard','铁卫']];
    const stageX=left+6,stageW=dw-12;
    if(kind==='skin'&&this.showcaseTroop!=='all'){
      const chosen=troops.find(([t])=>t===this.showcaseTroop)??troops[0]!;
      const cx=stageX+stageW*.48,cy=floorY-14;
      drawUnitSkinAura(c,cx,cy,chosen[0],skin.id,this.now,reduced,1.35);
      const phase=reduced?0:this.now%1800,attack=phase>1300;
      c.save();
      const trail=c.createLinearGradient(cx-80,0,cx,0);
      trail.addColorStop(0,skin.color+'00');trail.addColorStop(1,skin.color+'AC');
      c.fillStyle=trail;c.fillRect(cx-80,cy-5,80,3);c.restore();
      this.regions.push({id:'inspect-all',label:'返回全军',x:stageX,y:row+32,w:stageW,h:daisH-62,run:()=>{this.showcaseTroop='all';}});
      if(chosen[0]==='archer'){
        const age=reduced?120:this.now%300;
        shotAccent(c,{x:cx+8,y:cy-12},{x:left+dw-18,y:cy-16},'P',age,true,reduced,false,skin.id);
      }
      const step=reduced?0:Math.sin(this.now/180);
      marchingSoldier(c,cx+(attack?12*Math.sin((phase-1300)*Math.PI/500):0),cy,chosen[0],'P',narrow?2.7:3.35,step,attack?1:0,1,reduced?0:Math.floor(this.now/110)%6,skin.id);
      const classNote=chosen[0]==='infantry'?'刀盾步阵 · 锋锐护盾流光':chosen[0]==='archer'?'劲弩神弓 · 专属齐射箭矢':chosen[0]==='cavalry'?'精锐突骑 · 专属疾驰尾迹':'重甲铁卫 · 专属玄铁盾环';
      this.text(`${chosen[1]} · ${classNote}`,stageX+stageW/2,floorY+15,narrow?10:11,skin.color,600,'center');
    }else{
      const stepW=stageW/4;
      for(const [i,[tt,label]]of troops.entries()){
        const ux=stageX+stepW*(i+.5),uy=floorY-(tt==='cavalry'?17:13);
        this.regions.push({id:'inspect-'+tt,label:'特写 · '+label,x:ux-stepW/2,y:row+30,w:stepW,h:daisH-58,run:()=>{this.showcaseTroop=tt;}});
        c.save();c.fillStyle='#140B0666';c.beginPath();c.ellipse(ux,floorY-3,tt==='cavalry'?22:16,5,0,0,Math.PI*2);c.fill();c.restore();
        drawUnitSkinAura(c,ux,uy,tt,skin.id,this.now,reduced,narrow?.82:1);
        const step=reduced?0:Math.sin(this.now/200+i*1.3);
        marchingSoldier(c,ux,uy,tt,'P',narrow?1.72:2.02,step,tt==='archer'&&!reduced&&((this.now%1600)<420)?1:0,1,reduced?0:Math.floor(this.now/120+i)%6,skin.id);
        this.text(label,ux,floorY+15,narrow?10:11,UI.text.body,550,'center');
      }
    }
    row+=daisH+8;
    // 5 tactile troop inspection pills (all >= 44px touch target even at 280px width!)
    if(kind==='skin'){
      const pills:[typeof this.showcaseTroop,string][]=[['all','全军'],['infantry','步兵'],['archer','弓兵'],['cavalry','骑兵'],['guard','铁卫']];
      const gap=4,pw=(dw-gap*(pills.length-1))/pills.length;
      for(const [i,[key,label]]of pills.entries()){
        const px=left+i*(pw+gap),active=this.showcaseTroop===key;
        const center=drawControlFace(c,px,row+4,pw,36,active?'selected':'quiet',this.gesture?.region?.id==='troop-'+key);
        this.text(label,px+pw/2,center,narrow?11:13,active?UI.selected.text:UI.text.body,600,'center',true);
        this.regions.push({id:'troop-'+key,label:`检阅${label}外观`,x:px,y:row,w:pw,h:44,run:()=>{this.showcaseTroop=key;}});
      }
      row+=50;
    }
    return row;
  }
  private wardrobe(row:number):number{
    const s=this.session,p=s.profile!,c=p.cosmetics,w=this.viewport.width,kind=this.appearanceKind;
    const wins=knownWins(p),narrow=w<340;
    const items=kind==='title'?TITLES:kind==='banner'?BANNERS:SKINS;
    const category=kind==='title'?'主帅名帖':kind==='banner'?'军衔战旗':'主帅皮肤';
    const equipped=c[kind]??'plain';
    this.text(category,22,row+18,17,UI.text.title,600,'left',true);
    this.text(`已装备 · ${items.find(item=>item.id===equipped)!.name}`,w-22,row+18,13,UI.text.gold,500,'right');
    row+=34;
    if(kind==='skin'||kind==='banner'){
      row=this.drawReviewDais(row,this.previewSkin??c.skin,this.previewBanner??c.banner??'plain',kind);
    }
    if(kind==='skin'){
      row=this.paragraph('纯外观展示 · 军功或独胜免费解锁，不影响实战数值',22,row+2,w-44,narrow?11:12,UI.text.gold,17)+6;
    }else if(kind==='banner'){
      row=this.paragraph('随军衔晋升自动解锁 · 破城插旗仪式与领军帅旗专属特效',22,row+2,w-44,narrow?11:12,UI.text.gold,17)+6;
    }
    if(s.match)row=this.paragraph('本局进行中，结束后可更换外观。',24,row+6,w-48,13,UI.text.gold,20)+8;
    for(const item of items){
      const selected=item.id===equipped,skin='effect' in item,banner='rankTitle' in item,title=!skin&&!banner;
      const open=skin?c.unlockedSkins.includes(item.id):banner?bannerOpen(c,item.id,p.highestRankPoints):c.unlockedTitles.includes(item.id);
      const hint=skin?(item.merit?`Lv.${item.level}（${Math.min(p.highestRankPoints,item.merit)}/${item.merit} 军功）或 ${Math.min(wins,item.wins)}/${item.wins} 胜`:'Lv.1 初始拥有')
        :banner?(item.merit?`Lv.${item.level} ${item.rankTitle}（${Math.min(p.highestRankPoints,item.merit)}/${item.merit} 军功）`:'Lv.1 新卒初始拥有')
        :item.merit?`最高军功 ${Math.min(p.highestRankPoints,item.merit)} / ${item.merit} 或独胜 ${Math.min(wins,item.wins)} / ${item.wins}`:'初始解锁';
      const height=skin?126:banner?112:86;
      const previewing=skin?(this.previewSkin===item.id):banner?(this.previewBanner===item.id):false;
      const rimColor=selected?'#F5CA6A':previewing?'#FFE896':open?item.color+'AA':'#614B36';
      drawWarmCard(this.ctx,20,row,w-40,height);
      if(selected||previewing){
        this.ctx.save();
        this.ctx.fillStyle=selected?'#F5CA6A18':'#FFE89612';
        this.ctx.fillRect(23,row+3,w-46,height-6);
        this.ctx.strokeStyle=rimColor;this.ctx.lineWidth=1.5;this.ctx.strokeRect(21.5,row+1.5,w-43,height-3);
        this.ctx.fillStyle=rimColor;this.ctx.fillRect(21,row+8,3,height-16);
        this.ctx.restore();
      }
      if(skin||banner){
        this.regions.push({id:`preview-${kind}-${item.id}`,label:`点兵台试看${item.name}`,x:20,y:row,w:w-125,h:height,run:()=>{
          if(skin)this.previewSkin=item.id;
          else if(banner){this.previewBanner=item.id;this.previewPlant=-Infinity;}
          this.scroll=0;
        }});
      }
      if(skin){
        // Mini 4-troop crest box showing infantry/archer/cavalry/guard together
        const boxW=w<320?44:54,boxX=w<320?26:28;
        this.box(boxX,row+10,boxW,48,'#1B120CE8',4,item.color+'AA');
        marchingSoldier(this.ctx,boxX+boxW*.34,row+38,'infantry','P',w<320?.68:.78,0,0,1,0,item.id);
        marchingSoldier(this.ctx,boxX+boxW*.68,row+38,'cavalry','P',w<320?.76:.88,0,0,1,0,item.id);
      }else if(banner){
        // Real HD transparent PNG rank war banner showcase niche
        const boxW=w<320?44:54,boxX=w<320?26:28;
        this.box(boxX,row+10,boxW,56,'#19110BE8',4,item.color+'AA');
        if(!drawRankBannerArt(this.ctx,boxX+2,row+12,boxW-4,52,item.id,this.now,p.settings.reducedMotion,'contain')){
          drawArt(this.ctx,'nav-mansion',boxX+5,row+14,boxW-10,44);
        }
      }
      if(title){
        const fs=narrow?15:18,tw=Math.max(88,item.name.length*fs+24);
        this.box(32,row+12,tw,30,'#1A120DE8',4,selected?'#E8BF6E':'#7F6344');
        this.text(item.name,32+tw/2,row+27,fs,item.color,650,'center',true);
      }else if(skin){
        const tx=w<320?76:90,btnLeft=w-101;
        this.text(`Lv.${item.level} ${item.name}`,tx,row+23,w<320?12:narrow?15:17,UI.text.title,650,'left',true);
        const bText=item.level>1?`★ ${item.effect}`:item.effect,maxPillW=btnLeft-tx-6;
        let bSize=w<320?9:narrow?10:11;
        while(bSize>8&&this.lines(bText,maxPillW-14,bSize).length>1)bSize--;
        const textW=[...bText].reduce((n,ch)=>n+(/[^\x00-\x7F]/.test(ch)?1:.6),0)*bSize;
        const pillW=Math.min(maxPillW,Math.max(76,Math.ceil(textW)+18));
        this.box(tx,row+38,pillW,22,item.level>1?'#591D14E8':'#2B2118E0',3,item.level>1?'#D8A85B':'#8D7452');
        this.text(bText,tx+pillW/2,row+49,bSize,item.level>1?'#FFE8A3':UI.text.muted,650,'center');
      }else if(banner){
        const tx=w<320?76:90,btnLeft=w-101;
        const bTitle=`Lv.${item.level} ${item.name}`;
        let tSize=w<320?11:narrow?14:16;
        while(tSize>10&&this.lines(bTitle,btnLeft-tx-4,tSize,true).length>1)tSize--;
        this.text(bTitle,tx,row+24,tSize,UI.text.title,650,'left',true);
        const rankText=`军衔 · ${item.rankTitle}`,rSize=narrow?10:11;
        const rW=[...rankText].reduce((n,ch)=>n+(/[^\x00-\x7F]/.test(ch)?1:.6),0)*rSize;
        const pillW=Math.min(btnLeft-tx-6,Math.max(76,Math.ceil(rW)+18));
        this.box(tx,row+38,pillW,20,'#241710E8',3,item.color+'AA');
        this.text(rankText,tx+pillW/2,row+48,rSize,item.color,600,'center');
      }
      let hSize=narrow?10:12;
      while(hSize>9&&this.lines(hint,w-64,hSize).length>1)hSize--;
      this.text(hint,32,row+(skin?77:banner?78:65),hSize,open?UI.text.gold:UI.text.muted);
      if(skin||banner){
        const dText=item.detail;
        let dSize=narrow?10:12;
        while(dSize>8&&this.lines(dText,w-64,dSize).length>1)dSize--;
        this.text(dText,32,row+(skin?102:98),dSize,item.color);
      }
      const state=selected?'已装备':!open?'未解锁':s.match?'战后换':'装备';
      const id=kind+'-'+item.id;
      this.button(id,state,w-101,row+10,70,44,()=>{
        if(selected||s.busy)return;
        if(!open){this.notify(hint);return;}
        if(s.match){this.notify('对局结束后可更换外观');return;}
        if(skin)this.previewSkin=null;
        else if(banner)this.previewBanner=null;
        void s.equipCosmetic(kind,item.id);
      },selected?'selected':open&&!s.match?'primary':'quiet');
      const button=this.regions[this.regions.length-1];
      if(button?.id===id)button.label=`${item.name}，${state}，${hint}`;
      row+=height+10;
    }
    return this.paragraph(kind==='banner'?'军旗随历史最高军功对应的军衔永久解锁，纯荣誉视觉排面不影响战力数值。':kind==='title'?'全部主帅名帖均通过局内军功或累计独胜免费解锁，仅作主帅身份与战报荣誉展示，不改变实战数值。':'全军四兵种专属外观套装，全部通过局内军功或独胜免费解锁，纯外观展示不影响实战数值。',24,row+10,w-48,13,UI.text.muted,21);
  }
  // One static layer per view. The landform plan identifies map geometry, including safe insets.
  createTerrainCanvas?:(width:number,height:number)=>HTMLCanvasElement;
  private terrainLayer?:{image:HTMLCanvasElement;plan:ReturnType<typeof battlefieldLandforms>;height:number;revision:number;ratio:number};
  private drawMapTerrain(b:Battle,point:(p:Point)=>Point,k:number,width:number,height:number,fieldHeight=height){
    const map=battleMap(b),centers=b.camps.map(point);
    const edges=map.roads;
    const routes=edges.flatMap(([a,z])=>{
      const from=centers[b.camps.findIndex(c=>c.id===a)],to=centers[b.camps.findIndex(c=>c.id===z)];
      return from&&to?[{from,to}]:[];
    });
    const landforms=battlefieldLandforms(width,fieldHeight,centers,routes,b.mapId,map.river?{river:map.river.map(point),scale:k,ford:b.topology?.version===7?edges.findIndex(([a,z])=>roadKind(b.topology,a,z)==='ford'):undefined}:undefined);
    const paint=(c:CanvasRenderingContext2D)=>{
      const river=b.mapId==='A05'&&drawArt(c,'river',0,0,width,height,'stretch');
      const painted=river||drawTerrain(c,width,height,centers,b.mapId,routes,true);
      if(landforms&&!river){
        c.save();c.beginPath();c.rect(0,0,width,fieldHeight);c.clip();
        drawBattlefieldLandforms(c,landforms,painted);c.restore();
      }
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
    return {map,landforms,edges};
  }
  private miniature(b:Battle,y:number,height:number):void{
    const ctx=this.ctx,width=this.viewport.width-40;
    // Spread compact columns in the same projection used by roads and hit targets.
    const grid=fieldGrid(b),sites=grid?b.camps.map(c=>grid(c.x,c.y)):b.camps;
    const xs=sites.map(c=>c.x),ys=sites.map(c=>c.y);
    const left=Math.min(...xs),right=Math.max(...xs),top=Math.min(...ys),bottom=Math.max(...ys);
    const k=Math.min(1,(width-76)/(right-left),(height-30)/(bottom-top+86));
    const spacing=Math.max(1,112/((right-left)*k));
    const dx=(width/k-(left+right)*spacing)/2,dy=(height/k-top-bottom)/2-(spacedSites(b.topology)?4/k:0);
    const point=(p:Point)=>{
      const site=grid?grid(p.x,p.y):p;
      return {x:dx+site.x*spacing,y:dy+site.y};
    };
    ctx.save();ctx.translate(20,y);rounded(ctx,0,0,width,height,6);ctx.clip();
    ctx.save();ctx.scale(k,k);
    const {landforms}=this.drawMapTerrain(b,point,1,width/k,height/k);
    drawSampleGround(ctx,b,point,1);
    drawRoads(ctx,b,point,null);
    if(b.mapId!=='A05'&&landforms)drawBattlefieldBridges(ctx,landforms,undefined,this.pixelRatio*k);
    for(const camp of b.camps){
      const p=point(camp),scale=spacedSites(b.topology)?this.fieldScale(camp,1):1.2;
      drawCampGlow(ctx,p,camp.tier,camp.owner,b.gameMs,true);
      drawFieldCity(ctx,p.x,p.y+CITY_FEET_Y-22*scale,28*scale,camp,!!b.tuningVersion,b.gameMs,true,undefined,b.mapId);
    }
    ctx.restore();
    // Keep the shallow crossing legible outside the miniature's scale transform.
    if(landforms.ford)this.fieldText('浅滩',landforms.ford.x*k,landforms.ford.y*k,10,'#FFE9AA');
    for(const camp of b.camps){
      const pos=point(camp),x=pos.x*k,cy=pos.y*k,scale=Math.max(.67,Math.min(.9,k));
      const badge={x,y:cy+CITY_FEET_Y*k+23*scale,width:36*scale,scale};
      if(landforms.ford||((b.topology?.version===8||b.mapId==='A05')&&k<.5)){badge.x+=14;badge.y=cy+9;}
      drawCityPlaque(ctx,badge,camp,campCapacity(camp,factionOf(b,camp.owner)),b.gameMs,true,false,false);
      const name=this.campName(camp);
      const ability=camp.ability?CITY_ABILITIES[camp.ability]:null;
      const depot=depotName(camp);
      if(camp.id===GATE_ID)this.fieldText('虎牢关',x,cy-39*k-10,11,'#FFE9AA');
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
    const i=MAIN_ROUTE.findIndex(k=>k===item.id),cy=y+h/2;
    const title=i===3?'官渡粮道':i===5?'虎牢雄关':item.title;
    const current=conquestProgress(this.session.profile!).recommended===item.id;
    const status=item.status==='未解锁'?'未解锁':item.status==='已征服'?'已定 ✓':current?'当前主线':'已解锁';
    this.text(item.chapter+' · '+title,x+60,cy-10,15,active?'#FFDE8B':'#FFF1CE',650,'left',true);
    this.text(['中心重城','三路渡河','战鼓突袭','粮仓供粮','铁索连船','绕关夺塔'][i]??item.tags.slice(0,4),x+60,cy+11,12,'#D8BE95');
    if(status==='未解锁')drawArt(this.ctx,'bronze-lock',x+32,cy-5,22,26);
    this.text(status,x+w-10,cy+11,12,status==='未解锁'?'#C1B8A8':'#FFD279',600,'right');
  }
  private openAtlas(section:'maps'|'more'|'challenges'='maps'):void{
    const s=this.session;
    if(s.busy||s.rewardBusy)return;
    this.atlasSection=section;
    s.lessonsExpanded=s.challengeBlocked||section==='more';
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
      this.regions.push({id,label,x:left,y,w:width,h:height,run:()=>{if(available())run();else if(p.choice?.state==='pending')this.notify('先领取战赏，再开新的正式局');}});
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
      drawWarmCard(c,left,y,width,56,!opened);
      const lessonHint=!opened?'首课夺城，开启逐鹿中原':completed===LESSON_IDS.length?'四课已通关，可随时重温':`推荐第 ${completed+1} 课 · ${MAPS[LESSON_IDS[completed]!].name}`;
      this.text('序幕 · 新兵演武',x,y+18,16,opened?UI.text.title:UI.paper.ink,600,'left',true);
      this.text(`${completed}/${LESSON_IDS.length} 课 ${s.lessonsExpanded?'▴':'▾'}`,end,y+18,13,opened?UI.text.gold:UI.paper.seal,600,'right');
      this.text(lessonHint,x,y+40,12,opened?UI.text.muted:UI.paper.note);
      this.regions.push({id:'atlas-lessons',label:`新兵演武，已过 ${completed} 课，${lessonHint}`,x:left,y,w:width,h:56,run:()=>{s.lessonsExpanded=!s.lessonsExpanded;this.scroll=0;}});
      y+=64;
      if(s.lessonsExpanded)y=this.lessonRows(y);
      if(!available()){
        y=this.paragraph('这次练兵没有奖励，原对局和待领奖励会保留。',x,y+16,width-28,14,UI.text.body,22)+24;
        this.endScroll(first,top,edge,y);return;
      }
      if(more){this.endScroll(first,top,edge,y);return;}
      const preferred=!s.challenge&&s.mapMode==='preset'?s.selectedTemplate:MAIN_ROUTE[opened-1];
      const stage=stages.find(item=>item.id===(this.atlasSelection??preferred))??stages[0]!;
      const routeRowH=Math.max(64,Math.min(76,Math.floor((edge-top-326)/total)));
      const route=drawAtlasRoute(c,stages,stage.id,left,y,width,routeRowH);
      const detailTop=y+route.height+8;
      const detailHeight=(item:AtlasStage)=>142+item.steps.length*20;
      const actionGap=6,actionH=48;
      for(const {stage:item,x:rx,y:ry,w:rw,h:rh} of route.targets){
        const active=item===stage;
        this.routeLabel(item,active,rx,ry,rw,rh);
        const label=[item.title,item.status,...(active?['已选']:[]),item.tags,item.tip,item.goal,item.record,item.reward,...item.steps].join('，');
        this.regions.push({id:'atlas-'+item.id,label,x:rx,y:ry,w:rw,h:rh,run:()=>{
          if(!available())return;
          if(item.status!=='未解锁'){item.run();return;}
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
        this.button('more-help','帮助与图鉴',left,y,width,44,()=>this.showHelp(0));
        y+=54;
        this.endScroll(first,top,edge,y);return;
      }
    }
    if(challenges&&s.leaderboard.board){this.button('challenge-friends','好友周榜',left,y,width,44,()=>this.boardAction('open'));y+=54;}
    this.text('拓展挑战',left+2,y+15,17,UI.text.title,650,'left',true);
    this.text(opened?'战绩不计入主线':'首课通关后解锁',right-2,y+15,13,UI.text.muted,500,'right');
    y+=35;
    const today=s.todayMap,affix=DAILY_AFFIXES[today.affix];
    const won=p.dailyChallenge?.date===s.today&&p.dailyChallenge.best.won;
    const cardH=Math.max(146,Math.min(188,Math.floor((edge-top-154)/2)));
    const cards=[
      ['atlas-daily','每日一图',won?'今日首胜已获 ✓':`今日首胜待领 · +${DAILY_FIRST_WIN_MERIT} 军功`,`${TOPOLOGY_NAMES[today.topology.template]} · 【${affix.name}】${affix.description}`,'立即挑战 ›','terrain-snow'],
      ['atlas-random','随机演武',`${MAP_THEMES.length} 种风向`,'随机四方地形与兵种布局 · 每局皆是新变数','随机开局 ›','terrain-plains'],
    ] as const;
    for(const [id,name,status,desc,action,art] of cards){
      drawArt(c,art,left,y,width,cardH,'cover');
      const shade=c.createLinearGradient(left,y,right,y+cardH);
      shade.addColorStop(0,'#1B0D05ED');shade.addColorStop(1,'#29170891');c.fillStyle=shade;c.fillRect(left,y,width,cardH);
      this.box(left,y,width,cardH,'#30180126',3,'#A9824A');
      this.text(name,x,y+27,small?17:21,UI.text.title,650,'left',true);
      this.text(opened?status:'首课后解锁',end,y+27,small?11:13,UI.text.gold,600,'right');
      const icon=id==='atlas-daily'?32:0;
      if(icon)drawStrategyIllustration(c,x,y+48,30,30,today.affix==='swift'?'march':today.affix==='strategy'?'stratagem':'mobilize',false,false);
      this.paragraph(desc,x+icon,y+61,end-x-icon,small?12:14,UI.text.body,19);
      this.box(x,y+cardH-49,132,36,'#331B0DD9',4,'#BA8D51');
      this.text(opened?action:'通关首课后开放',x+66,y+cardH-31,15,UI.text.gold,600,'center');
      entry(id,opened?`${name}，${status}，${desc}，${action}`:name+'，通关首课后开放',cardH,()=>{
        if(!opened)return;
        this.fromChallenges=challenges;
        if(id==='atlas-daily')s.selectDaily();
        else if(!s.selectMap(RANDOM_TEMPLATES.some(t=>t===s.selectedTemplate)?s.selectedTemplate:'radial','random'))return;
        s.page='prepare';
      });
      y+=6;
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
    // The editor has its own short, scrollable layout.
    this.scroll=0;
  }
  private chooseStrategy(id:ActiveCardId):void{
    const s=this.session,first=this.strategySwap;
    if(s.busy||s.match)return;
    const lock=this.maneuverLock(id);
    if(lock){this.showUnlock(id);return;}
    if(s.challenge?.fair){this.openCardDetails(id);return;}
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
  private showUnlock(id:ActiveCardId):void{
    const rule=MANEUVER_UNLOCKS.find(item=>item.id===id),lock=this.maneuverLock(id);
    if(!rule||!lock)return;
    this.modal={title:CARDS[id].name,body:`可前往「聚贤抽策」提前抽得，或免费试用 5★ 满星 1 局。\n解锁条件：${lock.condition}（尚需 ${Math.max(0,rule.merit-this.session.profile!.highestRankPoints)} 军功）。`,label:'去抽策 / 试用',cancelLabel:'知道了',run:()=>{this.prepareOptionsOpen=false;this.editingDeck=false;this.open('ranks');this.profileTab='vault';this.scroll=0;}};
  }
  private preparationCard(preview:Battle,id:ActiveCardId,slot:number,x:number,y:number,w:number,h:number):void{
    const c=this.ctx,name=CARDS[id].name,seconds=tacticCooldown(preview,id)/1000,selected=this.strategySwap===id;
    const key=slot?`equipped-${id}`:`reserve-${id}`,lock=this.maneuverLock(id);
    const p=this.session.profile,fair=!!this.session.challenge?.fair;
    const trial=!fair&&p?.trialStrategy===id,star=!fair?strategyStar(p?.strategyStars,id):1;
    const badge=trial?'试5★':star>1?`${star}★`:'';
    const cooldown=`${seconds} 秒`,role=id==='ambush'?`首队折损${AMBUSH.burstPercent}%并减速`:id==='recall'?'撤回在途部队回防':TACTICS[id].role;
    const label=`${slot?slot+'号位':'备选'} ${name}，${role}，冷却 ${cooldown}`;
    if(!this.editingDeck){
      const size=Math.min(52,w-2,h-20),left=x+(w-size)/2;
      this.box(left,y,size,size,'#24160EFE',4,trial?'#FFE17D':'#AD844C');
      drawStrategyIllustration(c,left+2,y+2,size-4,size-4,id,false,false);
      if(badge){
        const bw=trial?28:20;
        this.box(left+size-bw-1,y+1,bw,13,trial?'#7B2412F2':'#3B220EE8',2,trial?'#FFE17D':'#E6B85C');
        this.text(badge,left+size-bw/2-1,y+7.5,9,'#FFF1B8',700,'center');
      }
      this.text(CARDS[id].short,x+w/2,y+size+12,13,UI.text.title,600,'center');
      const starNote=trial?' · 5★ 满星试用中':star>1?` · ${star}★ 策略`:'';
      this.regions.push({id:key,label,x,y,w,h,run:()=>{this.modal={title:name+starNote,body:`冷却 ${cooldown}\n${TACTICS[id].description}`,label:'知道了',single:true,run:()=>{}};}});
      return;
    }
    const replacing=slot&&this.strategySwap&&!this.session.strategyLoadout.includes(this.strategySwap);
    const icon=Math.min(46,w*.3,h-30),ink=selected?'#FFE79F':UI.text.title;
    this.box(x,y,w,h,selected?'#603814F5':'#291C14F5',5,selected||replacing?'#FFCF63':'#876641');
    drawStrategyIllustration(c,x+6,y+6,icon,icon,id,false,false);
    this.text(name,x+icon+12,y+19,w<140?13:16,ink,650);
    this.text(replacing?'点此替换':badge?`${cooldown} · ${badge}`:cooldown,x+icon+12,y+39,12,replacing||badge?UI.text.gold:UI.text.muted,500);
    if(lock){
      c.fillStyle='#2112098C';c.fillRect(x+1,y+1,w-2,h-2);
      this.box(x+icon/2-8,y+icon/2-7,28,26,'#382516ED',5,'#BA9055');
      if(!drawArt(c,'bronze-lock',x+icon/2-5,y+icon/2-6,22,23))this.text('锁',x+icon/2+6,y+icon/2+6,16,'#F5CA88',650,'center');
    }
    const rule=MANEUVER_UNLOCKS.find(r=>r.id===id);
    const text=lock&&rule?`${rule.merit} 军功或${'wins' in rule?' '+rule.wins+' 场独胜':'完成 '+rule.completed+' 局'}解锁`:role;
    c.save();c.font='500 12px sans-serif';c.fillStyle=lock?'#EDC994':UI.text.body;c.textAlign='center';c.textBaseline='middle';
    c.font=`500 ${Math.min(12,12*(w-10)/Math.max(1,c.measureText(text).width))}px sans-serif`;c.fillText(text,x+w/2,y+h-14,w-8);c.restore();
    this.regions.push({id:key,label:lock?`${name}，未解锁，${lock.condition}`:(selected?'已选 · ':'')+label,x,y,w,h,run:()=>this.chooseStrategy(id)});
  }
  private togglePreparationOptions(sheet:'friends'|'presets'|'combos'='friends'):void{
    if(!this.prepareOptionsOpen&&sheet==='friends'&&!this.editingDeck)this.session.enterFairChallenge();
    if(!this.prepareOptionsOpen)this.preparationScroll=this.scroll;
    this.prepareOptionsOpen=this.prepareOptionsOpen?false:sheet;
    this.scroll=this.prepareOptionsOpen?0:this.preparationScroll;
    this.gesture=null;
  }
  private preparationCombos(equipped:ActiveCardId[]):void{
    const {width:w,height:h,top,bottom}=this.viewport,edge=h-bottom-8;
    const count=COMBO_RECIPES.length,step=Math.max(62,Math.min(80,Math.floor((edge-top-144)/count)));
    const y=Math.max(top+4,edge-132-step*count),c=this.ctx;
    this.regions=[];this.clippedStrategyRows.length=0;
    c.fillStyle='#100A06D8';c.fillRect(0,0,w,h);drawWarmCard(c,10,y,w-20,edge-y);
    this.text('六大自动连携大招',w/2,y+23,20,UI.text.title,700,'center',true);
    this.text(`${COMBO_WINDOW_MS/1000} 秒窗口或状态期间搭配两策自动触发 · 无需额外按键`,w/2,y+47,w<340?10:12,UI.text.gold,550,'center');
    const start=y+62,end=edge-62,first=this.startScroll(start,end);
    for(const [i,recipe]of COMBO_RECIPES.entries()){
      const yy=start+step*i-this.scroll,missing=[recipe.first,recipe.second].filter(id=>!equipped.includes(id));
      const absent=missing.find(id=>this.maneuverLock(id))??missing[0],locked=absent&&this.maneuverLock(absent);
      const status=!absent?'已配齐 ✓':locked?`缺「${CARDS[absent].short}」· 未解锁`:this.session.challenge?.fair?'公平场固定':'去配齐 ›';
      this.box(18,yy,w-36,step-5,!absent?'#4A2112F2':'#241A13E8',4,!absent?'#CF9A4C':'#6F553C');
      const icon=w<340?23:32,tx=26+icon*2+4;
      [recipe.first,recipe.second].forEach((id,j)=>drawStrategyIllustration(c,23+j*(icon+2),yy+(step-icon-5)/2,icon,icon,id,false,false));
      this.text(recipe.name,tx,yy+16,w<340?12:15,UI.text.title,700);
      this.text(status,w-24,yy+16,w<340?10:12,locked?UI.text.muted:UI.text.gold,600,'right');
      const lines=this.lines(recipe.detail,w-tx-26,11);
      lines.forEach((line,j)=>this.text(line,tx,yy+33+j*14,11,UI.text.body));
      if(absent&&(locked||!this.session.challenge?.fair))this.regions.push({id:'combo-'+recipe.id,label:recipe.name+'，'+status,x:18,y:yy,w:w-36,h:step-5,run:()=>{
        if(locked){this.showUnlock(absent);return;}
        this.togglePreparationOptions();
        if(this.helpTab)this.closeHelp();
        if(this.session.page!=='prepare'){if(this.session.challengeBlocked){this.notify('请在布阵时调整策略');return;}this.session.page='prepare';this.pendingReserve=absent;return;}
        if(!this.editingDeck)this.toggleDeck();this.strategySwap=absent;this.scroll=Number.MAX_SAFE_INTEGER;
      }});
    }
    this.endScroll(first,start,end,start+count*step-this.scroll);
    this.button('prepare-combos-close',this.helpTab?'返回帮助':'返回布阵',24,edge-56,w-48,44,()=>this.togglePreparationOptions(),'primary');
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
    const y=Math.max(top+4,edge-280-extra),start=y+56,end=edge-74;
    this.regions=[];this.clippedStrategyRows.length=0;
    this.ctx.fillStyle='#100A06BF';this.ctx.fillRect(0,0,w,h);
    drawWarmCard(this.ctx,12,y,w-24,edge-y);
    this.text('好友切磋',w/2,y+30,21,UI.text.title,600,'center',true);
    this.scroll=Math.min(this.scroll,Math.max(0,start+118+extra-end));
    const first=this.startScroll(start,end),row=start-this.scroll,half=(w-60)/2;
    this.button('campaign-copy',s.challenge&&!s.challenge.fair?'邀请好友周兵法娱乐':'邀请好友公平挑战',26,row+6,w-52,44,()=>{const code=s.preparationShareCode();if(code)void this.share(preparationPayload(code));},'secondary');
    this.button('campaign-fair',s.aiDifficulty==='elite'?'精锐锁定公平竞技':s.challenge&&!s.challenge.fair?'切回公平切磋':'开启周兵法娱乐场',26,row+60,w-52,44,()=>{
      s.enterFairChallenge();s.toggleFairChallenge();this.scroll=0;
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
    const preview=s.formalPreview,map=battleMap(preview),spec=preview.topology,fair=s.challenge?.fair;
    if(fair){this.editingDeck=false;this.strategySwap=null;}
    const equipped=s.strategyLoadout;
    if(this.editingDeck){
      const reserves=SELECTABLE_ACTIVE_IDS.filter(id=>!equipped.includes(id));
      const top=inset+56,area=h-bottom-68,layout=preparationLayout(w,area-top,6,reserves.length);
      this.textButton('prepare-deck','‹ 完成布阵',16,inset+4,116,44,()=>this.toggleDeck());
      this.textButton('prepare-library','兵法图鉴',w-118,inset+4,102,44,()=>this.togglePreparationLibrary());
      this.scroll=Math.min(this.scroll,layout.overflow);
      const first=this.startScroll(top,area),origin=top-this.scroll;
      this.box(16,origin,w-32,32,'#291C14E8',3,'#755537');
      this.text('当前战场：'+map.name+(s.aiDifficulty==='elite'?' · 公平竞技':''),w/2,origin+16,14,UI.text.body,500,'center');
      this.text('上阵策略（'+equipped.length+' 张）',layout.side,origin+54,15,UI.text.gold,600);
      this.text(this.strategySwap?equipped.includes(this.strategySwap)?'已选 '+CARDS[this.strategySwap].name:'点击要换下的上阵卡':'拖动换位 · 长按看详情',w-layout.side,origin+54,11,UI.text.body,500,'right');
      this.text('备选策略',layout.side,origin+layout.reserveTop+19,15,UI.text.gold,600);
      this.text('点选备选，再点上阵槽',w-layout.side,origin+layout.reserveTop+19,11,UI.text.body,500,'right');
      this.clippedStrategyRows.length=0;
      [...equipped,...reserves].forEach((id,i)=>{
        const yy=origin+layout.y(i);
        this.preparationCard(preview,id,i<6?i+1:0,layout.x(i),yy,layout.cell,layout.cardH);
        const y=Math.max(top,yy),end=Math.min(area,yy+layout.cardH);
        if(end>y&&end-y<44)this.clippedStrategyRows.push({y,end,scroll:Math.max(0,this.scroll+(yy<top?yy-top:yy+layout.cardH-area))});
      });
      this.endScroll(first,top,area,origin+layout.end);
      this.button('prepare-presets','推荐阵容',20,area+6,w-40,48,()=>this.togglePreparationOptions('presets'));
      const drag=this.gesture,dragged=drag&&drag.axis==='horizontal'&&this.loadoutCard(drag.region);
      if(drag&&dragged&&!this.maneuverLock(dragged))drawStrategyIllustration(this.ctx,drag.point.x-25,drag.point.y-52,50,46,dragged,false,false);
      if(this.prepareOptionsOpen==='presets')this.preparationPresets(equipped);
      return;
    }
    const top=this.header('战前布阵',()=>{
      if(this.fromChallenges){
        s.returnToConquest();
        this.atlasSection='challenges';s.returnPage='home';s.page='atlas';this.fromChallenges=false;
      }else s.page='home';
    })-16,available=edge-top;
    const daily=preview.dailyAffix?DAILY_AFFIXES[preview.dailyAffix]:null;
    const best=daily&&s.profile?.dailyChallenge?.date===s.today?s.profile.dailyChallenge.best:null;
    const radial=fixedRadial(spec);
    let mapNote=radial?`争中心箭塔（本城产兵 ×${CENTER_PRODUCTION}）或沿外圈包抄`:
      spec?.version===11?STAGE_GUIDE.hulao.tags:
      spec?.version===10?`铁索传火 · ${SPREAD.delayMs/1000} 秒后烧同军邻船，抢船可断`:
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
    const noBonus=fair||s.aiDifficulty==='elite';
    const bonus=noBonus?'公平竞技 · 本局不带周加成':gains.length?`本周加成 · ${gains.length} 项`:'本周暂无加成';
    const note=daily?`${best?.won?'今日首胜已领':`首胜军功 +${DAILY_FIRST_WIN_MERIT}`} · 北京时间当日开局并结算`:fair?'公平场固定基础策阵，修改地图或赛制会退出。':s.challenge?'换策保留挑战，仅修改地图或赛制才会退出':s.firstRandomAvailable
      ?`今日首图不换图，派兵并自然结算得军功 +${FIRST_RANDOM_MERIT}`:'';
    const rules=()=>{this.modal={title:'布阵说明',body:[note,'夺下所有对手的最后一城即可获胜。时间到先比城数，再比总兵力。',s.aiDifficulty==='elite'&&'精锐电脑用伏兵替换箭雨，会截援和抢城，精锐难度不带周加成。',mapNote,daily?.description,best&&dailyBestLabel(best),'我方为红色，点城查看城防和首攻建议。',bonus,...gains].filter(Boolean).join('\n'),label:'返回布阵',cancelLabel:'帮助与规则',run:()=>{}};};
    // Compress gutters first. On shorter screens keep the map legible and scroll the deck.

    // On compact boards keep the route tip in rules and the map label, clear of the deck.
    const showNote=daily||mapNote&&((!radial&&spec?.version!==7&&spec?.version!==8&&spec?.version!==9)||available>=540);
    const meta=(showNote?22:0)+(s.mapMode==='random'?48:0);
    const layout=preparationLayout(w,available-meta,equipped.length,0,!!spec&&isPreset(spec)&&preview.camps.length>9);
    const {mapH:mh,heading,cardH,side,cell,end,overflow}=layout;
    // The sheet owns scrolling while the deck stays at the position where it opened.
    const optionsScroll=this.scroll;
    this.scroll=Math.min(this.prepareOptionsOpen?this.preparationScroll:this.scroll,overflow);
    this.clippedStrategyRows.length=0;
    const first=this.startScroll(top,edge);let row=top-this.scroll;
    const modeW=w<340?78:92,mapW=w-48-modeW;
    const label=s.mapMode==='random'?'随机 · '+map.name:daily||mh+meta+88>available?`${map.name} · ${s.matchDuration/60000} 分钟`:map.name;
    this.text(label,21,row+22,w<340?12:16,UI.text.title,600);
    const chipW=w<340?50:58,chipX=20+mapW-chipW-2;
    this.box(chipX,row+9,chipW,26,'#2A1F18E0',4,'#9C7A49B8');
    this.text('换图 ›',chipX+chipW/2,row+22,w<340?11:13,UI.text.gold,600,'center');
    this.regions.push({id:'prepare-atlas',label:`${label}，切换地图，${AI_NAMES[s.aiDifficulty]}电脑${mapNote?'，'+mapNote:''}`,x:20,y:row,w:mapW,h:44,run:()=>this.openAtlas()});
    if(s.mapMode==='random')this.textButton('map-reroll','换一张',w-20-modeW,row,modeW,44,()=>s.rerollMap());
    else if(daily)this.textButton('map-daily','切回常规',w-20-modeW,row,modeW,44,()=>{s.selectDaily(false);this.scroll=0;});
    else this.textButton('prepare-options','好友切磋',w-20-modeW,row,modeW,44,()=>this.togglePreparationOptions());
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
    const tag=s.firstRandomAvailable?`今日首图 +${FIRST_RANDOM_MERIT}`:fair?'公平切磋':s.challenge?'周兵法娱乐场':daily?best?.won?'已独胜':`首胜 +${DAILY_FIRST_WIN_MERIT}`:'';
    const durationW=Math.max(88,Math.floor((w-52)/3)),infoW=daily?w-40:(w-52-durationW)/2;
    const drawPill=(id:string,label:string,px:number,py:number,pw:number,run:()=>void,accent=false,quietLink=false)=>{
      const pressed=this.gesture?.region?.id===id&&!this.gesture.drag;
      const fill=pressed?'#3D2818F0':quietLink?'#1B120C66':'#20150EC8';
      const stroke=pressed?'#F2C978':quietLink?'#8A6A3E44':accent?'#D6A85E99':'#8A6A3E77';
      const color=quietLink?(accent?'#E8C680':'#DFC9A1'):accent?'#FFE6A3':UI.text.body;
      this.box(px,py+8,pw,28,fill,14,stroke);
      this.text(label,px+pw/2,py+22,Math.min(12,(pw-12)/Math.max(1,[...label].length)),color,quietLink?500:550,'center');
      this.regions.push({id,label,x:px,y:py,w:pw,h:44,run});
    };
    if(!daily){
      const c=this.ctx;
      rounded(c,20,row+6,durationW,32,16);c.fillStyle='#170E09E8';c.fill();c.strokeStyle='#B18A55';c.lineWidth=1;c.stroke();
      for(const [index,duration] of ([DEFAULT_MATCH_DURATION,240000] as const).entries()){
        const selected=s.matchDuration===duration,x=20+index*durationW/2,name=`${duration/60000} 分钟`;
        if(selected){rounded(c,x+2,row+8,durationW/2-4,28,14);c.fillStyle='#F0C47C';c.fill();}
        this.text(name,x+durationW/4,row+22,durationW<100?11:13,selected?'#351A08':'#F5E0BE',650,'center');
        this.regions.push({id:index?'prepare-duration-long':'prepare-duration',label:name+(selected?'，已选':s.challenge?'，切换将退出好友挑战':''),
          x,y:row,w:durationW/2,h:44,run:()=>s.selectDuration(duration)});
      }
      drawPill('prepare-difficulty',AI_NAMES[s.aiDifficulty]+'电脑 ›',26+durationW,row,infoW,()=>s.selectDifficulty(AI_DIFFICULTIES[(AI_DIFFICULTIES.indexOf(s.aiDifficulty)+1)%AI_DIFFICULTIES.length]!));
    }
    if(daily)this.text(tag,21,row+22,12,UI.text.body,500);
    const infoLabel=daily?'规则说明':tag||'规则说明';
    if(daily)drawPill('prepare-info',infoLabel,w-20-Math.min(100,infoW),row,Math.min(100,infoW),rules);
    else drawPill('prepare-info',infoLabel,w-20-infoW,row,infoW,rules,!!tag);
    const info=this.regions[this.regions.length-1];if(info?.id==='prepare-info')info.label+=`，${bonus}，规则说明`;
    this.strategyArt.line(20,row+43,w-20,row+43,'#CCA56744');
    row+=44;
    if(heading){
      this.text(noBonus?bonus:'上阵策略'+(gains.length?' · '+bonus:''),side,row+heading/2,w<340?12:14,noBonus?UI.text.muted:UI.text.gold,600);
      if(fair)drawPill('fair-rules','固定基础策阵',w-side-102,row,102,rules);
      else drawPill('prepare-deck','调整 ›',w-side-74,row,74,()=>this.toggleDeck(),true);
    }
    const origin=top+meta-this.scroll;
    const previewDeck=!fair&&s.profile?.trialStrategy&&!equipped.includes(s.profile.trialStrategy)?[...equipped.slice(0,5),s.profile.trialStrategy]:equipped;
    previewDeck.forEach((id,i)=>this.preparationCard(preview,id,i+1,layout.x(i),origin+layout.y(i),cell,cardH));
    const sy=origin+layout.y(0);
    if(sy<edge&&sy+44>edge)this.clippedStrategyRows.push({y:sy,end:edge,scroll:overflow});
    this.endScroll(first,top,edge,origin+end);
    this.ctx.fillStyle='#17120FF2';this.ctx.fillRect(0,edge+1,w,h-edge);
    const slotW=heading?(w-48)/2:(w-56)/3,ready=COMBO_RECIPES.filter(r=>previewDeck.includes(r.first)&&previewDeck.includes(r.second)).length;
    drawPill('prepare-combos',w<350?`连携 ${ready}/${COMBO_RECIPES.length}`:`连携大招（已配齐 ${ready}/${COMBO_RECIPES.length}）`,20,edge+1,slotW,()=>this.togglePreparationOptions('combos'),ready>0,true);
    if(!heading){
      if(fair)drawPill('fair-rules','固定基础策阵',28+slotW,edge+1,slotW,rules);
      else drawPill('prepare-deck','调整 ›',28+slotW,edge+1,slotW,()=>this.toggleDeck(),true);
    }
    drawPill('prepare-library','兵法图鉴',w-20-slotW,edge+1,slotW,()=>this.togglePreparationLibrary(),false,true);
    this.button('start-arena',daily?`挑战每日一图 · ${s.matchDuration/60000} 分钟`:fair?'公平挑战 · 无周加成':s.challenge?'接受挑战 · 开始':'快速开始',20,startY,w-40,60,()=>{void s.startFormal();},'primary');
    if(daily)this.regions[this.regions.length-1]!.label+=`，每日词缀 ${daily.name}，${daily.description}，${note}`;
    if(this.prepareOptionsOpen==='combos'){this.scroll=optionsScroll;this.preparationCombos(equipped);}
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
    const gutter=Math.max(0,Math.min(45,(h-top-bottom-565)*.4));
    const fieldTop=top+84+gutter,fieldBottom=fy-lift-22-gutter;
    const span=SITE_BOUNDS.bottom-north+46;
    const k=spaced?Math.min(w/312,(fieldBottom-fieldTop)/span):this.boardScale;
    // The outer centres keep an 11% inset to reduce accidental edge back-swipes. Limit stretch on short landscape screens.
    const kxRatio=b.camps.length>=12&&w>=340?.74:.78;
    const kx=spaced?Math.min(w*kxRatio/(SITE_BOUNDS.right-SITE_BOUNDS.left),k*1.65):k;
    const boardY=boardTop+(boardHeight-540*k)/2;
    const slack=fieldBottom-fieldTop-span*k;
    this.board={x:(w-360*kx)/2,y:spaced?fieldTop-north*k+slack/2:boardY,k,kx};
    const nightPanel=this.nightPanel;this.nightPanel=false;
    const terrainPoint=(p:Point)=>this.point(p);
    const {map,landforms,edges:terrainEdges}=this.drawMapTerrain(b,terrainPoint,k,w,h,h-bottom-footer);
    // Reserve city feedback before cosmetic river and marching particles.
    const reducedFx=!!s.profile?.settings.reducedMotion;
    const comboSlots=this.comboCinematic.slots(b.gameMs);
    let pulseCost=(reducedFx?0:comboSlots)+(reducedFx?0:this.chainFire.slots(b));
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
    const left=b.deadlineMs===null?Infinity:b.deadlineMs-b.gameMs;
    const stats=b.result?.stats??battleStats(b),owned=stats.find(st=>st.faction==='P')!.camps;
    const alert=this.threats.update(b);if(alert.fresh&&s.page==='battle')this.onThreat();
    const main=!s.temporary&&!s.match!.challengeCode&&!b.dailyAffix&&b.topology&&isPreset(b.topology);
    const goal=main?{topTwo:b.topology!.template==='radial',dispatched:b.hasPlayerDispatch}:undefined;
    drawFieldHeader(this.ctx,w,top,b.deadlineMs!==null?countdown(left):map.tutorial?`练兵 · 第 ${Number(b.mapId.slice(1))} 课`:time(b.gameMs),standingSummary(b,stats,!!goal),map.name,pausePressed,stats,
      left<=30000,isDecisive(b)?{remainingMs:left,entryAge:this.decisiveAtmosphere.bannerAge(b.gameMs),clock:b.gameMs,reduced:!!s.profile?.settings.reducedMotion}:undefined,
      b.deadlineMs!==null&&b.gameMs>=b.deadlineMs/3,this.aiming&&s.slowing,b.result,goal);
    if(this.aiming&&s.slowing){
      const c=this.ctx,f=s.aimFraction,fieldY=top+62,fieldH=fy-lift-fieldY;
      c.save();c.globalAlpha*=reducedFx?1:Math.min(1,f*12,.35+(1-f)*20);
      c.translate(w/2,fieldY+fieldH/2);c.scale(w/2,fieldH/2);
      const edge=c.createRadialGradient(0,0,.45,0,0,1.38);
      edge.addColorStop(0,'#130F1500');edge.addColorStop(.58,'#130D1A50');edge.addColorStop(1,'#090615C9');
      c.fillStyle=edge;c.fillRect(-1,-1,2,2);
      c.restore();
    }else if(alert.campId||this.now<this.underAttackUntil){
      const c=this.ctx,quiet=!!s.profile?.settings.reducedMotion;
      const remain=this.now<this.underAttackUntil?Math.min(1,(this.underAttackUntil-this.now)/450):1;
      const pulse=quiet?.24:(.18+.14*Math.sin(this.now/140))*remain;
      c.save();c.globalAlpha*=Math.max(0,Math.min(.42,pulse));
      for(const [x,y,dx,dy] of [[0,0,26,0],[w,0,-26,0],[0,0,0,26],[0,h,0,-26]] as const){
        const edge=c.createLinearGradient(x,y,x+dx,y+dy);
        edge.addColorStop(0,'#B81B14E0');edge.addColorStop(.45,'#8F140E66');edge.addColorStop(1,'#8F140E00');
        c.fillStyle=edge;c.fillRect(x,y,dx||w,dy||h);
      }
      c.restore();
    }
    if(this.aiming&&s.slowing)this.fieldText(`×${AIM_SPEED_PERCENT/100}`,76,top+18,12,'#FFE0A0');
    else if(interactive&&b.deadlineMs!==null&&!map.tutorial&&!b.result){
      const fast=s.fastForward,spPressed=this.gesture?.region?.id==='speed-toggle'&&!this.gesture.drag;
      this.box(58,top+8,42,28,spPressed?'#5A3412F0':fast?'#6D380EE8':'#1F1711CC',14,fast?'#FFD87A':'#8A6A3E88');
      this.text(fast?'×2':'×1',79,top+22,12,fast?'#FFF0B8':'#D6C39E',fast?700:600,'center');
      this.regions.push({id:'speed-toggle',label:fast?'切回常速 ×1':'开启倍速 ×2',x:56,y:top,w:46,h:44,run:()=>{s.toggleFastForward();}});
    }
    if(this.selected&&this.cityHintUntil&&this.now>=this.cityHintUntil){this.selected=null;this.quickCity=false;}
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
    const preview=source&&g?.drag&&(!this.card||this.card==='march')?dispatchPreview(b,source,previewTarget,this.card==='march'):null;
    const roadSource=this.gesture?.source??(selected?.owner==='P'?selected.id:null);
    drawSampleGround(this.ctx,b,terrainPoint,k);
    drawRoads(this.ctx,b,terrainPoint,roadSource,Math.min(1,k));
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
      c.strokeStyle='#FFDB82';c.lineWidth=2;c.beginPath();c.moveTo(a.x,a.y);c.lineTo(z.x,z.y);c.stroke();c.restore();
      const angle=Math.atan2(z.y-a.y,z.x-a.x);
      this.fieldText('→↘↓↙←↖↑↗'[(Math.round(angle*4/Math.PI)+8)%8]!,a.x*.45+z.x*.55,a.y*.45+z.y*.55,18,'#FFDB82');}
    const opening=interactive&&main&&b.topology?.version===PRESET_TOPOLOGY&&b.topology.template==='radial'&&!s.profile?.formalCompleted&&!s.match!.review?.casts&&!b.hasPlayerDispatch&&b.gameMs<5000&&
      !alert.campId&&!selected&&!this.card&&!g?.drag&&!g?.inspect?openingCue(b):null;
    const cue=interactive&&map.tutorial&&(!selected||b.mapId==='L01')&&!g?.drag?lessonCue(b):opening;
    if(cue?.source&&cue.target)this.route(this.point(cue.source),this.point(cue.target),'#FFE59D',!s.profile?.settings.reducedMotion);
    const chainCamps=g?.drag&&!via&&source?.owner==='P'&&g.chainSources?.length
      ?g.chainSources.map(id=>b.camps.find(c=>c.id===id)).filter((c):c is NonNullable<typeof c>=>!!c&&c.owner==='P'&&c.id!==source.id&&c.id!==target?.id&&c.garrison>=2):[];
    if(g?.drag&&source?.owner==='P'&&preview){
      const color=preview.valid?'#FFE18B':COLORS.muted;
      this.route(this.point(source),preview.valid&&previewTarget?this.point(previewTarget):g.point,color,!s.profile?.settings.reducedMotion,preview.valid);
      for(const extra of chainCamps){
        const ok=!target||neighbors(b,extra.id).includes(target.id);
        this.route(this.point(extra),target&&ok?this.point(target):g.point,ok?'#FFD77A':COLORS.muted,!s.profile?.settings.reducedMotion,ok);
      }
      if(via)this.route(this.point(via),target?this.point(target):g.point,'#D9B66F',!s.profile?.settings.reducedMotion,relayValid);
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
      c.setLineDash([5,4]);c.lineWidth=2.5;c.strokeStyle=b.mapId==='A02'?'#5B3317':'#FFDF8B';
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
      else if(march)status=b.camps.some(c=>c.id===a.targetId&&c.owner===a.faction)?'疾援':'';
      if(steep&&status)status+=to.y<from.y?'↑':'↓';
      const sideCue=compactStatus&&sideCount&&a.maneuver&&!march?status:'';
      return {army:a,point,anchor,routeIndex,march,status:sideCue?'':status,sideCue,walked:distance(a.from,position),remaining:distance(position,a.to),angle,formation,sideCount,unitScale,feetOffset};
    });
    const guidedRoutes=new Set<string>();let guides=0;
    for(const {army:a,point:p,march}of [...moving].sort((a,z)=>Number(z.army.faction==='P')-Number(a.army.faction==='P')||a.army.arrivalAtMs-z.army.arrivalAtMs)){
      const key=`${a.faction}:${a.sourceId}:${a.targetId}`;if(guidedRoutes.has(key)||guides>=24)continue;
      guidedRoutes.add(key);guides++;drawMarchGuide(this.ctx,p,this.point(a.to),a.faction,b.gameMs,!!s.profile?.settings.reducedMotion,march,a.faction==='P'&&!crowded);
    }
    this.retreats.observe(b,!s.profile?.settings.reducedMotion);
    const bounds={x:8,y:boardTop,w:w-16,h:boardHeight},obstacles:FieldObstacle[]=[];
    const fireTop=top+this.decisiveAtmosphere.statusTop(b.gameMs);
    let badgeBottom=0;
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
    // Reserve the dispatched column's digit width: real tower losses must not shrink or relocate its banner.
    const groups=new Map<string,{count:number;teams:number;last:Point;slow:string}>();
    const columns=new Map<string,NonNullable<ReturnType<typeof groups.get>>>();
    for(const {army:a,point,status,sideCue} of [...moving].sort((a,b)=>a.remaining-b.remaining)){
      const key=a.faction+':'+a.sourceId+':'+a.targetId,front=columns.get(key);
      const slow=(sideCue||status).includes('缓')?sideCue||status:'';
      if(front&&distance(front.last,point)<24){
        front.count+=a.remainingCount;front.teams++;front.last=point;front.slow||=slow;
      }else{
        const group={count:a.remainingCount,teams:1,last:point,slow};
        columns.set(key,group);groups.set(a.id,group);
      }
    }
    const priority=crowded?[...moving].sort((a,z)=>Number(z.army.faction==='P')-Number(a.army.faction==='P')||a.army.arrivalAtMs-z.army.arrivalAtMs):moving;
    const labels=this.armyLabels.layout(priority.filter(m=>groups.has(m.army.id)).map(({army:a,anchor,routeIndex})=>{
      const group=groups.get(a.id)!;
      const width=Math.max(29,16+Math.max(String(a.initialCount).length,String(group.count).length)*9)+(group.teams>1?18:0);
      return {id:a.id,point:anchor,routeIndex,width};
    }),bounds,{gameMs:b.gameMs,reduced:quiet,compact:compactStatus,pixelRatio});
    for(const {army:a,point,anchor,angle,sideCount} of priority){
      const r=labels.get(a.id);if(!r)continue;
      const from=this.point(a.from),to=this.point(a.to),near=distance(from,point)<36;
      const gap=distance(to,point),back=gap<28?30-gap:0,side=near?(Math.cos(angle)>0?-12:12):0;
      r.h=17;
      r.x+=-Math.cos(angle)*back-Math.sin(angle)*side;
      const grouped=groups.get(a.id)!.teams>1;
      const rise=grouped||near?(compactStatus?39:48)-(near?36:34):0;
      r.y+=3.5+rise-Math.sin(angle)*back+Math.cos(angle)*side;
      if(sideCount&&!grouped){
        r.x=anchor.x<w/2?anchor.x+22:anchor.x-22-r.w;
        r.y=anchor.y-20-Math.sin(angle)*back;
      }
      r.x=Math.max(8,Math.min(w-8-r.w,r.x));
      r.y=Math.max(top+62,Math.min(fy-lift-r.h,r.y));
    }
    const protectedAreas:Rect[]=[];
    if(g?.drag&&target){
      const badge=badges.get(target.id)!,radius=Math.max(16,badge.radius);
      protectedAreas.push({x:badge.left,y:badge.y-radius,w:badge.right-badge.left,h:2*radius},{x:g.point.x-20,y:g.point.y-20,w:40,h:40});
    }
    for(const camp of b.camps)if(b.armies.some(a=>a.targetId===camp.id&&a.relayTargetId))protectedAreas.push(this.relayMarker(camp));
    for(const badge of badges.values()){
      const radius=Math.max(13,badge.radius);
      protectedAreas.push({x:badge.left,y:badge.y-radius,w:badge.right-badge.left,h:2*radius});
    }
    if(this.card&&labels.size)protectedAreas.push({x:8,y:this.cardHintY,w:w-16,h:36});
    separateMarchCounts(labels,labels.size>=3?{...bounds,y:top+62,h:fy-lift-top-62}:bounds,protectedAreas);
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
    const comboHints=activeComboHints(b);
    const activeSkin=b.playerSkin??s.profile?.cosmetics?.skin??'iron';
    for(const camp of b.camps){
      const cp=this.point(camp);
      drawCampGlow(this.ctx,cp,camp.tier,camp.owner,b.gameMs,quiet,Math.min(1,k));
      if(camp.owner==='P'&&activeSkin!=='iron')drawSkinCampAura(this.ctx,cp.x,cp.y,camp.tier,activeSkin,b.gameMs,quiet,Math.min(1,k));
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
    if(cue?.target||cue?.upgrade)drawStrategyTarget(this.ctx,this.point((cue.target??cue.upgrade)!),b.gameMs,quiet,fxScale);
    if(this.card)for(const camp of b.camps)if(validCities.has(camp.id))drawStrategyTarget(this.ctx,this.point(camp),b.gameMs,quiet,fxScale);
    if(g?.drag&&source?.owner==='P'&&preview&&target&&target!==source)this.targetHalo(this.point(target),preview.valid&&(!relayEnd||relayValid)?'#FFDA72':COLORS.muted,true);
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
        const strength=accents.has(e.id)?(change.last?1.2:change.previous===null?.72:1):0;
        captures.set(e.targetId,{age:b.gameMs-created,change,strength});
      }
      if(e.type==='arrival'&&e.reason==='enemy'||e.type==='garrison-loss'&&(e.amount??0)>0){
        const age=b.gameMs-created;
        if(age<HIT_MS&&b.camps.find(c=>c.id===e.targetId)?.owner===owner)impacts.set(e.targetId,age);
      }
    }
    const fieldShake=this.comboCinematic.shake(b.gameMs,quiet)||this.crossScreen.shake(b.gameMs,quiet);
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
      const recoil=launch===undefined?1:1+.085*Math.sin(launch*Math.PI/140)*(1-launch/280);
      const scale=age>=0&&age<200?captureScale(age,reduced||crowded||!capture?.strength):hitAge!==undefined?hitScale(hitAge,reduced||crowded):recoil;
      if(camp.id===alert.campId)drawThreatRing(this.ctx,p,b.gameMs,reduced,alert.emphasized);
      if(capture?.strength&&camp.owner&&!crowded){
        const strength=capture.strength*Math.min(1,k);
        drawCaptureWave(this.ctx,p,camp.owner,age,reduced,strength,camp.owner==='P'&&activeSkin==='obsidian');
        drawCaptureGlow(this.ctx,p,camp.owner,age,reduced,strength);
      }
      actors.push({depth:visual.feet,draw:()=>{
        this.ctx.save();if(this.card&&!validCities.has(camp.id))this.ctx.globalAlpha*=.7;
        if(fieldShake)this.ctx.translate(fieldShake,fieldShake*.5);
        const shake=hitAge===undefined?0:impactFrame(1,hitAge,reduced||crowded)?.offsetX??0;
        // Keep the touch-size floor in campVisual, but fit the painted city to the board
        // on very short screens. Scale around its feet so roads and labels stay put.
        const {feet,fit}=visual;
        this.ctx.translate(p.x+shake,feet);this.ctx.scale(fit*scale,fit*(age>=0&&age<200||launch!==undefined?2-scale:scale));this.ctx.translate(-p.x,-feet);
        const aim=towerAims.get(camp.id);
        // Allocate ambient oil smoke only after moving formations have claimed their trails.
        const quietFitting=reduced||crowded||camp.ability==='fire'&&trailSlots<2;
        if(camp.ability==='fire'&&!quietFitting)trailSlots-=2;
        drawFieldCity(this.ctx,p.x,visual.y,visual.size,camp,!!b.tuningVersion,b.gameMs,quietFitting,aim,b.mapId);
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
          drawFieldCity(this.ctx,p.x,visual.y,visual.size,camp,!!b.tuningVersion,b.gameMs,true,aim,b.mapId);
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
      const skin=b.playerSkin??s.profile?.cosmetics?.skin??'iron';
      if(a.faction==='P'&&skin!=='iron'&&trailSlots>=4){
        drawCosmeticTrail(this.ctx,p.x,p.y,angle,skin,b.gameMs,quiet,a.troopType);trailSlots-=4;
      }
      for(const [i,member]of formation.map((member,i)=>[i,member] as const).sort((a,z)=>a[1].point.y-z[1].point.y)){
        actors.push({depth:member.point.y+4,draw:()=>{
        this.ctx.save();
        if(a.faction==='P'&&skin!=='iron')drawUnitSkinAura(this.ctx,member.point.x,member.point.y,a.troopType,skin,b.gameMs,quiet,member.scale);
        const radius=(a.troopType==='cavalry'?10:7)*member.scale;
        this.ctx.beginPath();this.ctx.ellipse(member.point.x,member.point.y+5*member.scale,radius,2.5*member.scale,0,0,Math.PI*2);
        this.ctx.fillStyle='#160F0A55';this.ctx.fill();
        marchingSoldier(this.ctx,member.point.x,member.point.y,a.troopType,a.faction,member.scale,animateMarch?Math.sin(walked/2.75+phase*6.28+i)*(march?1:.8):0,i===0?bowLifts.get(a.id)??0:0,Math.cos(angle)<-.1?-1:1,infantryDistanceFrame(walked,i,animateMarch,phase),skin);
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
      drawCampActivity(this.ctx,p,camp,b.gameMs,Math.min(1.15,k),quiet,crowded||camp.feintUntil>b.gameMs,camp.garrison<mobilizeCapacity(campCapacity(camp,factionOf(b,camp.owner))));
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
      if(!camp.owner)continue;
      const p=this.point(camp),visual=this.campVisual(camp),size=fxScale*34;
      const x=Math.min(w-size*.45,p.x+visual.width*.33);
      const roof=Math.max(fireTop+size*.72,visual.roof+size*.28);
      drawCaptureFlag(this.ctx,x,roof,camp.owner,capture?.change??{previous:null,last:false},capture?.age??CAPTURE_MS+b.gameMs,
        quiet||crowded||!!capture&&!capture.strength,fxScale,s.profile?.cosmetics.banner??'plain');
      if(capture)obstacles.push({x:x-size*.4,y:roof-size*.72,w:size*.8,h:size*.8});
    }
    // Projectiles and combo lettering stay behind all authoritative counts.
    if(!this.card||comboSlots)this.comboCinematic.draw(this.ctx,b,w,h,top,fy-lift,quiet,this.project,this.decisiveAtmosphere.bannerAge(b.gameMs)!==null,!!s.profile?.settings.compactDamage);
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
        if(!groups.has(a.id))continue;
        this.ctx.save();
        this.ctx.translate(anchor.x*(1-unitScale),anchor.y*(1-unitScale)+feetOffset);
        this.ctx.scale(unitScale,unitScale);
        drawArmyScale(this.ctx,anchor,a.remainingCount,a.faction,!!a.inspired,march,b.gameMs,quiet,a.faction==='P'?s.profile?.cosmetics?.banner:undefined,status);
        this.ctx.restore();
      }
      else if(!labels.has(a.id))flag(this.ctx,anchor.x-6,anchor.y-19,4,a.faction);
    }
    for(const {army:a,status,sideCue,angle}of moving){const r=labels.get(a.id);if(!r)continue;
      const hit=this.effects.filter(({event:e,created})=>e.type==='army-loss'&&e.reason!=='barrage'&&e.reason!=='ambush'&&e.targetId===a.id&&created<=b.gameMs&&b.gameMs-created<300).reduce((n,{event:e})=>n+(e.amount??0),0);
      const group=groups.get(a.id)!;
      const arrow='→↘↓↙←↖↑↗'[(Math.round(angle*4/Math.PI)+8)%8]!;
      this.box(r.x,r.y,r.w,r.h,'#1A120DD9',6,hit?'#FFAD85':'#A78A58');
      this.box(r.x+1,r.y+1,r.w-2,r.h-2,plaquePigment(a.faction)[0]+'D9',5);
      drawArt(this.ctx,'bronze-frame',r.x-2,r.y-2,r.w+4,r.h+4,'stretch');
      this.text(arrow,r.x+5,r.y+9,10,'#FFF0CA',700,'center');
      const c=this.ctx;c.save();c.textAlign='center';c.textBaseline='middle';c.font='600 14px monospace';c.fillStyle='#FFF2CD';
      c.fillText(String(group.count),r.x+(r.w+7-(group.teams>1?18:0))/2,r.y+8.5,r.w-12-(group.teams>1?18:0));c.restore();
      if(group.teams>1)this.text('×'+group.teams,r.x+r.w-10,r.y+8,10,'#FFDA87',600,'center');
      const cue=sideCue||(!status&&group.slow);
      if(cue)this.fieldText(cue,r.x+r.w/2,r.y+r.h+5,11,'#FFE096');
      if(hit)this.text(`−${hit}`,r.x+r.w/2,r.y>=bounds.y+18?r.y-8:r.y+r.h+9,12,COLORS.enemy1,700,'center');
    }
    for(const camp of b.camps){
      const p=this.point(camp),active=camp.id===this.selected||camp.id===this.gesture?.source;
      const owner=camp.owner?factionOf(b,camp.owner):undefined,reduced=!!s.profile?.settings.reducedMotion;
      const badge=badges.get(camp.id)!;
      const {pulse}=badge;
      if(pulse&&pulse.kind!=='grain')drawCityAbilityPulse(this.ctx,p,pulse.kind,b.gameMs-pulse.at,reduced||crowded,fxScale);
      if(badge.arrow){
        const c=this.ctx;c.save();c.globalAlpha*=reduced?.8:.7+.25*Math.sin(b.gameMs/250);
        c.strokeStyle='#FFD371';c.lineWidth=2;c.shadowColor='#E79E31';c.shadowBlur=5;
        c.beginPath();c.ellipse(p.x,p.y+6,32*fxScale,16*fxScale,0,0,Math.PI*2);c.stroke();c.restore();
      }
      if(b.boons&&b.boons.sites.includes(camp.id)&&!b.boons.claimed.includes(camp.id)){
        const c=this.ctx,pulse=reduced?.85:.66+.30*Math.sin(b.gameMs/240),bob=reduced?0:Math.sin(b.gameMs/320)*2.8;
        c.save();
        const beam=c.createLinearGradient(p.x,p.y-42*fxScale,p.x,p.y+8);
        beam.addColorStop(0,'rgba(255,222,120,0)');beam.addColorStop(.65,`rgba(255,214,108,${(.14+.1*pulse).toFixed(2)})`);beam.addColorStop(1,'rgba(255,214,108,0)');
        c.fillStyle=beam;c.fillRect(p.x-16*fxScale,p.y-42*fxScale,32*fxScale,50*fxScale);
        c.globalAlpha*=pulse;c.strokeStyle='#FFD970';c.lineWidth=2.2;c.setLineDash([5,3]);
        c.beginPath();c.ellipse(p.x,p.y+7,35*fxScale,18*fxScale,0,0,Math.PI*2);c.stroke();
        c.setLineDash([]);c.lineWidth=1.2;c.globalAlpha*=.65;
        c.beginPath();c.ellipse(p.x,p.y+7,(38+pulse*4)*fxScale,(19+pulse*2)*fxScale,0,0,Math.PI*2);c.stroke();c.restore();
        const tagX=Math.min(w-24,p.x+14*fxScale),tagY=p.y-34*fxScale+bob,tw=38,th=15;
        this.box(tagX-tw/2,tagY-th/2,tw,th,'#5B1F10E6',7.5,'#FFE17D');
        this.text('✦锦囊',tagX,tagY,9.5,'#FFF2BA',700,'center');
      }
      drawCityPlaque(this.ctx,badge,camp,campCapacity(camp,owner),b.gameMs,reduced,active,!!badge.arrow);
      if(camp.id===GATE_ID)this.fieldText('虎牢关',p.x-42,p.y+13,12,'#FFE9AA');
      if(badge.arrow)drawUpgradeArrow(this.ctx,badge.arrow,b.gameMs,reduced,false);
      if(camp.owner==='P'&&camp.id===alert.campId){
        const threat=b.armies.some(a=>a.targetId===camp.id&&a.faction!==camp.owner);
        if(threat)this.fieldText(owned===1?'末城受袭':'大军压境',p.x,p.y-40,11,'#FF9473');
      }
    }
    if(comboSlots)obstacles.push({x:0,y:top+62,w,h:42});
    this.drawEffects(bounds,[...obstacles,...labels.values(),...moving.map(({point:p})=>({x:p.x-10,y:p.y-22,w:20,h:32}))],accents);
    if(!interactive){
      if(b.result){
        drawFieldOrderRack(this.ctx,w,fy,h);
        this.text(resultTitle(b.result)+' · 保存中…',w/2,fy+30,18,'#FFE09A',650,'center');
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
      this.box(x,y,54,20,'#30271FEF',9,'#B99A60');this.text('续派 ×',x+27,y+10,11,'#EED7A5',550,'center');
      if(interactive&&!this.card&&!g?.drag)this.regions.push({id:`relay-mark-${camp.id}`,label:'取消续派',x,y:y-2,w:54,h:24,run:()=>void s.action({kind:'cancel-relay',targetId:camp.id})});
    }
    const drill=drillStep(b);
    const notice=Date.now()<this.toastUntil?this.toastText:'';
    // A restored match has a review but no live effects. Never replay its sound or shake.
    const combos=s.match!.review?.combos,latest=combos?.[combos.length-1];
    const savedCombo=!comboSlots&&latest&&b.gameMs-latest.atMs<1100&&!this.card&&!selected&&!g?.inspect?COMBOS[latest.id].join(' · '):'';
    const feedback=notice||savedCombo||(s.busy?'保存中…':'');
    if(!preview&&map.tutorial&&!drill){}
    else{
      drawFieldOrderRack(this.ctx,w,fy-lift,h);
      this.ctx.save();this.ctx.globalAlpha*=.38;
      drawArt(this.ctx,'war-table',0,h-bottom-8,w,bottom+8,'cover');this.ctx.restore();
    }
    if(preview){
      if(!map.tutorial||drill)this.battleCards(fy,false,undefined,comboHints.cards);
      // A relay commits only the first leg. Do not compare its ETA with arrivals at the final city.
      let fingerPill:Rect|null=null;
      if(g){
        const locked=preview.valid&&target&&(!via||relayValid);
        const readyExtras=chainCamps.filter(c=>!target||neighbors(b,c.id).includes(target.id));
        const totalSent=preview.sent+readyExtras.reduce((sum,c)=>sum+Math.floor(c.garrison/2),0);
        const label=via?'续派就绪 → 选终点':readyExtras.length?`集结 ${1+readyExtras.length} 城 · 共出 ${totalSent}`:locked?`出 ${preview.sent} → ${(preview.travelMs/1000).toFixed(1)}s`:`出 ${preview.sent} · 留 ${preview.retained}`;
        const width=via||readyExtras.length?148:116,x=Math.max(width/2+4,Math.min(w-width/2-4,g.point.x)),y=Math.max(top+12,g.point.y-48);
        fingerPill={x:x-width/2-4,y:y-17,w:width+8,h:34};
        this.box(x-width/2,y-13,width,26,'#231709ED',7,'#FFD57F');
        this.text(label,x,y,13,'#FFE7AF',650,'center');
      }
      const destination=preview.valid?previewTarget:null,arrival=b.gameMs+preview.travelMs;
      const incoming=destination?incomingSummary(b,destination):null;
      const late=destination&&b.deadlineMs!==null&&arrival>b.deadlineMs;
      const aid=late?undefined:incoming?.reinforcement;
      const relayGuidance=!!via||!!g?.relayCandidate;
      const heading=preview.valid?`${this.campName(source!)}出征 ${preview.sent} / 留守 ${preview.retained}${relayGuidance?(via?' · 中转已选':' · 转接蓄力'):'（拖回取消）'}`:`${this.campName(source!)}出征 ${preview.sent}（留守 ${preview.retained}）`;
      const race=late?'预计超过本局时限':aid?`${FIELD_SIDE[aid.faction]}援军 ${aid.remainingCount} 兵 · ${arrivalComparison(aid.arrivalAtMs-arrival)}`:'';
      const fireStrike=this.card==='march'&&!!destination&&!!destination.owner&&destination.owner!=='P'&&destination.feintUntil>arrival;
      const fire=!late&&destination&&destination.feintUntil>b.gameMs?(destination.feintUntil>arrival?'抵达时火攻仍有效':'抵达时火攻已结束'):'';
      const risks=[preview.ambushed?'伏兵减速':'',fire].filter(Boolean).join(' · ');
      const damage=destination&&!relayGuidance?[preview.volleyDamage!==null?'临近齐射':'',preview.chargeBonus!==null?'急行突击':'',fireStrike?'可触发烈焰奇袭':''].filter(Boolean).join(' · '):'';
      const committed=incoming?.ownTroops?`我方在途 ${incoming.ownTroops} 兵`:'';
      const override=preview.valid&&!relayBusy&&b.armies.some(a=>a.relayTargetId&&(a.sourceId===source!.id||a.targetId===source!.id));
      const lines=[heading,override?'出兵将取消原续派':'',preview.reason,committed,race,risks,damage].filter(Boolean);
      const size=w<340?12:14,pitch=compactStatus?14:16;
      const height=lines.length*pitch+(compactStatus?4:8);
      const lower=fy-lift-height-(spaced?3:10);
      // Borrow the statistics strip while dragging across the bottom row. Keep the drop site clear.
      const above=!!target&&this.point(target).y+36>lower;
      const y=above?top+66:lower;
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
        if(fingerPill)protectedBadges.push(fingerPill);
        const bubbleTop=above?Math.max(top+84,y+height+4):top+84,bubbleBottom=above?fy-lift-10:y-8;
        const width=Math.min(w-16,Math.max(...targetLines.map(line=>c.measureText(line).width))+8),boxHeight=targetLines.length*18+2;
        const vertical=Math.abs(to.y-from.y)>Math.abs(to.x-from.x);
        const alongX=vertical?width/2+12:0,alongY=vertical?0:boxHeight/2+12;
        const options=[1,-1].map(side=>({x:anchor.x-width/2+side*alongX,y:anchor.y-boxHeight/2-side*alongY,w:width,h:boxHeight}));
        const avoid=[...protectedBadges,...labels.values()],nearObstacles=[...obstacles,...labels.values(),...(fingerPill?[fingerPill]:[])];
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
      const hint=preview??(drill?drillCue(b,true):this.card==='recall'?'点在途己军回援 · 加速回城减伤'
        :this.card==='ambush'?`点道路设伏 · 首队折兵${AMBUSH.burstPercent}%并减速`
        :this.card==='march'?`从己城拖兵 · ${MARCH.multiplier}倍速突击增伤`
        :target?cardTargetPreview(b,this.card,target).message
        :this.card==='feint'&&b.mapId==='A05'?`点敌营放火 · 封城${FEINT.durationMs/1000}秒并连船传火`
        :this.card==='feint'?`点敌营放火 · 封城${FEINT.durationMs/1000}秒持续烧兵`
        :this.card==='mobilize'?`点己营征兵 · ${MOBILIZE.durationMs/1000}秒额外增兵`
        :this.card==='barrage'?'点敌营齐射 · 邻城协同削敌'
        :this.card==='rampart'?`点己营固守 · 铁壁减伤${RAMPART.durationMs/1000}秒`
        :`点或拖到己营 · 最多补 ${SUPPLY_CAP} 兵`);
      const hintLines=this.lines(hint,w-84,12).slice(0,2);
      hintLines.forEach((line,i)=>this.text(line,20,hintY+(hintLines.length===1?18:10+i*16),12,'#E4D6B9',550));
      this.iconButton('cancel-card','取消',w-56,hintY-4,44,'close',()=>this.cancel());
      this.battleCards(fy,true,undefined,comboHints.cards);
    }else if(drill){
      const hint=this.lines(drillCue(b,false),w-32,13),height=20+hint.length*19;
      const y=fy-lift-height-4;
      this.box(8,y,w-16,height,'#211D18ED',3,'#B99A60');
      hint.forEach((line,i)=>this.text(line,w/2,y+19.5+i*19,13,'#FFF1D4',550,'center'));
      this.battleCards(fy,true,undefined,comboHints.cards);
    }else if(map.tutorial){
      const hint=cue?.message??(s.temporary?'临时练兵 · 无奖励':MAPS[b.mapId].description);
      const lines=this.lines(hint,w-32,13),end=h-bottom-(bottom?8:10);
      const barY=Math.min(fy,end-20-lines.length*19);
      const bg=this.ctx.createLinearGradient(0,barY,0,h);bg.addColorStop(0,'#1C120BF4');bg.addColorStop(1,'#100906FA');
      this.ctx.fillStyle=bg;this.ctx.fillRect(0,barY,w,h-barY);
      this.ctx.fillStyle='#D4AD69CC';this.ctx.fillRect(0,barY,w,1.5);
      this.ctx.fillStyle='#3E2514';this.ctx.fillRect(0,barY+1.5,w,1);
      const textH=lines.length*19,textY=barY+(h-bottom-barY-textH)/2+9.5;
      lines.forEach((line,i)=>this.text(line,w/2,textY+i*19,13,'#FFF0CC',550,'center'));
    }else{
      this.battleCards(fy,true,opening?.order,comboHints.cards);
      // A short opening cue uses the spare strip above the orders, never a persistent panel.
      if(!b.hasPlayerDispatch&&b.gameMs<5000&&!alert.campId&&!comboHints.cards.size&&!g?.inspect&&!selected&&!feedback&&(!spaced||badgeBottom+2<=cueTop)){
        const cueHeight=Math.max(20,Math.min(23,fy-lift-cueTop-2));
        const cueY=Math.min(cueTop,fy-lift-cueHeight-2);
        this.ctx.save();if(!quiet)this.ctx.globalAlpha*=Math.min(1,(5000-b.gameMs)/350);
        this.box(24,cueY,w-48,cueHeight,'#211D18DB',3);
        const first=main&&!b.hasPlayerDispatch?stageGuide(b)?.first:undefined;
        this.text(opening?.message??first??'拖动己城派兵 · 双击发光城升级 · 长按看策',w/2,cueY+cueHeight/2,11,'#FFF1D4',500,'center');
        this.ctx.restore();
      }
    }
      if(selected&&!this.card&&!g?.drag)this.campSummary(selected,fy);
    this.decisiveAtmosphere.draw(this.ctx,b,w,h,top,quiet);
    this.crossScreen.drawEdges(this.ctx,b,w,h,quiet);
    if(feedback&&!(comboSlots&&comboHints.cards.size)&&!this.modal&&!g?.drag&&(!selected||this.point(selected).y>Math.min(...b.camps.map(c=>this.point(c).y))+46)){
      const y=comboHints.cards.size?top+68:Math.min(cueTop,fy-lift-(this.card?26:18)),height=Math.min(24,fy-lift-y-(this.card?8:0)-1);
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
    const boonNotice=b.boons?.notice,hasBoonNotice=!!(boonNotice&&b.gameMs-boonNotice.atMs<2600);
    if(!comboSlots&&hasBoonNotice&&boonNotice){
      const own=boonNotice.faction==='P';
      const title=own?`✦ 锦囊生效 · ${BOON_BY_ID[boonNotice.boon].name} ✦`:`【${FIELD_SIDE[boonNotice.faction]}夺得锦囊 · ${BOON_BY_ID[boonNotice.boon].name}】`;
      this.box(24,top+64,w-48,26,own?'#6B240EF2':'#541B0EE8',4,own?'#FFE484':'#F2C56B');
      this.text(title,w/2,top+77,12,own?'#FFF4C4':'#FFE9A3',700,'center');
    }
    if(!comboSlots&&this.streakBanner&&b.gameMs-this.streakBanner.at<1800&&!b.boons?.pending){
      const age=b.gameMs-this.streakBanner.at,reducedFx=!!s.profile?.settings.reducedMotion;
      const alpha=reducedFx?1:age<180?age/180:age>1400?(1800-age)/400:1;
      const by=top+(hasBoonNotice?96:68),bw=Math.min(220,w-88),bx=(w-bw)/2;
      this.ctx.save();this.ctx.globalAlpha*=Math.max(0,Math.min(1,alpha));
      const sc=this.popScale(age,reducedFx);
      this.ctx.translate(w/2,by+14);this.ctx.scale(sc,sc);this.ctx.translate(-w/2,-(by+14));
      this.box(bx,by,bw,28,'#6F1E10F2',14,'#FFE17D');
      this.text(this.streakBanner.text,w/2,by+14,13,'#FFF3BD',700,'center',true);
      this.ctx.restore();
    }
    const hasPending=!!(interactive&&b.boons?.pending);
    if(hasPending&&!this.boonModalOpen){this.boonModalOpen=true;this.boonModalStarted=this.now;}
    else if(!hasPending&&this.boonModalOpen){this.boonModalOpen=false;}
    if(hasPending&&b.boons?.pending){
      this.drawBoonModal(b.boons.pending,b.boons.allowAll!==false&&!b.boons.allClaimed);
    }
    this.nightPanel=nightPanel;
  }
  private drawBoonModal(pending:{campId:string;options:BoonId[];fair:boolean},allowAll:boolean):void{
    const s=this.session,{width:w,height:h,top,bottom}=this.viewport,c=this.ctx,quiet=!!s.profile?.settings.reducedMotion;
    this.regions=[];
    const age=Math.max(0,this.now-this.boonModalStarted),showAll=s.rewardsEnabled&&!pending.fair&&allowAll;
    const pick=s.confirmingBoon,closing=pick?.progress??0;
    const choose=(id:BoonId|'all')=>{
      if(s.match?.battle.boons?.pending===pending)void s.chooseBoon(id,true);
    };
    c.save();c.fillStyle='#0F0906DA';c.fillRect(0,0,w,h);
    const mw=Math.min(388,w-16),left=(w-mw)/2,available=h-top-bottom;
    const extra=showAll?64:0,ch=Math.min(w<340?226:258,available-106-extra);
    const y=top+(available-ch-90-extra)/2+78,gap=6,cw=(mw-gap*2)/3;
    this.text('破城得锦囊',w/2,y-53,32,'#FFDF93',700,'center',true);
    this.text(pending.fair?'公平切磋 · 同图同策，三选一':'临阵三选一 · 立即生效',w/2,y-20,14,'#F0D6AE',500,'center');
    for(const [i,id] of pending.options.entries()){
      const spec=BOON_BY_ID[id],red=spec.rarity==='red',accent=red?'#FF7057':'#FFBA52';
      const active=pick?.id==='all'||pick?.id===id||this.gesture?.region?.id==='boon-pick-'+id;
      const t=quiet?180:Math.max(0,age-i*75),scale=this.popScale(t,quiet)*(1+(active ? .035 : -.065)*closing);
      const width=cw*scale,height=ch*scale,cx=left+cw/2+i*(cw+gap),x=cx-width/2;
      const cy=y+ch/2+12*(1-Math.min(1,t/160)),ty=cy-height/2;
      c.save();c.globalAlpha*=Math.min(1,.25+t/150)*(active?1:1-closing*.7);
      c.translate(cx,cy);c.scale(scale,scale);c.translate(-cw/2,-ch/2);
      c.save();c.shadowColor=active?'#FFF385':accent;c.shadowBlur=active?20:6;
      this.box(0,0,cw,ch,red?'#321011':'#29190D',5,active?'#FFFBB1':accent);c.restore();
      const band=c.createLinearGradient(0,0,0,ch*.61);
      band.addColorStop(0,red?'#DA3928':'#BD6118');band.addColorStop(.24,red?'#89201D':'#87400D');band.addColorStop(1,'#34170900');
      c.fillStyle=band;c.fillRect(1,1,cw-2,ch*.61);
      this.box(3,3,cw-6,ch-6,active?'#FFCE5430':'#FFFFFF00',3,active?'#FFF3AE':accent+'80');
      const mid=cw/2,icon=Math.min(cw-9,ch*.36);
      this.text(red?'红 · 绝':'橙 · 策',mid,17,13,'#FFF0C8',700,'center');
      drawStrategyIllustration(c,mid-icon/2,ch*.30-icon/2,icon,icon,BOON_ART[id],false,false);
      this.text(spec.name,mid,ch*.535,Math.min(22,(cw-14)/4),'#FFF0C5',700,'center',true);
      this.box(6,ch*.606,cw-12,ch*.147,'#130B0ABF',3);
      c.font=`750 ${Math.min(21,(cw-16)/4)}px sans-serif`;c.textAlign='center';c.fillStyle=red?'#98FFE3':'#FFE075';
      c.fillText(spec.headline,mid,ch*.68,cw-20);
      for(const [n,line] of spec.detail.entries()){
        c.font='500 12px sans-serif';c.textAlign='center';c.fillStyle='#F1DEBB';c.fillText(line,mid,ch*(.826+n*.09),cw-12);
      }
      c.restore();
      if(!pick&&!s.rewardBusy)this.regions.push({id:'boon-pick-'+id,label:`选择锦囊${spec.name}，${spec.desc}`,x,y:ty,w:width,h:height,run:()=>choose(id)});
    }
    if(showAll&&!pick){
      const bw=mw-28,by=y+ch+16;
      c.save();c.shadowColor='#FFC447';c.shadowBlur=12;
      this.box(left+12,by-2,bw+4,52,'#A4661D',4,'#FFE592');c.restore();
      if(s.rewardBusy)this.text('激励处理中…',w/2,by+24,16,'#FFF1CA',600,'center');
      else this.button('boon-all',s.rewardDemo?'演示激励 · 三项全领':'观看激励 · 三项全领',left+14,by,bw,48,()=>choose('all'),'primary');
    }
    c.restore();
  }
  private readonly launches=new Map<string,number>();
  private comboLifts=new Map<ActiveCardId,{at:number;from:number;to:number}>();
  private comboLift(id:ActiveCardId,active:boolean,now:number,reduced:boolean):number{
    const last=this.comboLifts.get(id),to=active?8:0;
    const value=last?last.from+(last.to-last.from)*Math.max(0,Math.min(1,(now-last.at)/150)):0;
    if((last?.to??0)!==to)this.comboLifts.set(id,{from:value,to,at:now});
    return reduced?to:value;
  }
  private battleCards(fy:number,interactive=true,suggested?:ActiveCardId,comboReady?:ReturnType<typeof activeComboHints>['cards']):void{
    const s=this.session,b=s.match!.battle,w=this.viewport.width,lift=fieldOrderLift(this.viewport.height,this.viewport.top,this.viewport.bottom);
    const step=drillStep(b),compact=!step,actor=factionOf(b,'P')!;
    const ids=step?DRILL_ORDERS:equippedOrders(b,actor);
    const c=this.ctx,cw=compact?(w-16)/6:(w-36)/2,height=(this.viewport.bottom?63:61)+lift,reduced=!!s.profile?.settings.reducedMotion;
    for(const [i,id]of ids.entries()){
      const x=compact?(w-ids.length*cw)/2+i*cw:14+i*(cw+8);
      const left=cooldownLeft(b,actor,id),ready=orderReady(b,actor,id),seconds=Math.ceil(left/1000);
      if(left>0)this.cardWasCooling.add(id);
      else if(ready&&this.cardWasCooling.has(id)){this.cardWasCooling.delete(id);this.cardReadyFlash.set(id,b.gameMs);}
      const flashAt=this.cardReadyFlash.get(id),flashAge=flashAt!==undefined?b.gameMs-flashAt:-1;
      const fresh=ready&&flashAge>=0&&flashAge<500;
      const flashPop=!reduced&&fresh?4*Math.sin(Math.PI*(flashAge/500)):0;
      const combo=ready&&!step?comboReady?.get(id):undefined;
      const base=fy+1-lift,y=Math.min(this.orderY(id,base),base-this.comboLift(id,!!combo,b.gameMs,reduced))-flashPop;
      const pressed=this.gesture?.region?.id===`card-${id}`&&!this.gesture.drag,top=y;
      const layout=compact?'compact':'wide',cx=x+cw/2;
      const held=this.gesture;
      // Latch only a stationary hold. After inspection even a release over a target is read-only.
      if(interactive&&compact&&held&&pressed&&this.now-held.started>=500)held.inspect=id;
      if(combo&&!reduced){
        const breath=1+.018*(1+Math.sin(b.gameMs/150));
        c.save();c.translate(cx,y+height/2);c.scale(breath,breath);c.translate(-cx,-y-height/2);
      }
      drawOrderCard(c,x,pressed&&!reduced?y-2:y,cw,height,id,this.card===id,pressed,step?step===id:ready,reduced,layout);
      if(combo&&!reduced)c.restore();
      if(fresh){
        const t=flashAge/500,alpha=reduced?1:Math.sin(Math.PI*t);
        c.save();c.strokeStyle='#FFE79E';c.lineWidth=2.4;c.globalAlpha*=alpha;c.strokeRect(x+1.5,top+1.5,cw-3,height-3);
        if(!reduced){
          const sy=top+height+14-(height+28)*t;
          const g=c.createLinearGradient(0,sy-15,0,sy+15);
          g.addColorStop(0,'#FFF4C400');g.addColorStop(.48,'#FFF9DBCC');g.addColorStop(1,'#FFB43500');
          c.fillStyle=g;c.fillRect(x+2,top+2,cw-4,height-4);
        }
        c.restore();
      }
      if(id===suggested&&!combo){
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
        drawOrderCooldown(c,x,top,cw,height,left,tacticCooldown(b,id),actor.orders?.readyAt[id]??0,b.gameMs,reduced,layout,this.strategyFeedback.digitScale(id,b.gameMs,reduced));
          this.strategyFeedback.drawSlot(c,id,b.gameMs,x,top,cw,height,reduced);
          if(!b.boons?.fair&&!combo){
            const trial=s.profile?.trialStrategy===id,st=trial?MAX_STRATEGY_STAR:strategyStar(s.profile?.strategyStars,id);
            if(trial||st>1){
              const bw=trial?26:17;
              this.box(x+cw-bw-2,top+height-14,bw,12,trial?'#7B2412E8':'#3B1F0CE6',2,trial?'#FFE17D':'#E8B95B');
              this.text(trial?'试5★':`${st}★`,x+cw-bw/2-2,top+height-8,8.5,'#FFEBA8',700,'center');
            }
          }
      }
      const tab=combo?COMBO_TAB_HEIGHT:0;
      if(combo)drawComboTab(c,x,y,cw,height,COMBOS[combo.combo][0],(combo.untilMs-b.gameMs)/COMBO_WINDOW_MS,b.gameMs,reduced);
      if(this.card===id&&s.slowing){
        c.fillStyle='#1C120BD8';c.fillRect(x+2,top-tab-4,cw-4,3);
        c.fillStyle='#F5CA6A';c.fillRect(x+2,top-tab-4,(cw-4)*s.aimFraction,3);
      }
      if(interactive)this.regions.push({id:`card-${id}`,label:`${CARDS[id].name}，${ready?this.card===id?'已选中':'可施策':`冷却 ${seconds} 秒`}${combo?`，可连携·${COMBOS[combo.combo][0]}`:''}`,x,y:y-tab,w:cw,h:height+tab,run:()=>{
        this.lastCityTap=null;
        const live=s.match!.battle;
        if(!orderReady(live,factionOf(live,'P')!,id)){this.card=null;this.notify('策略正在冷却');return;}
        this.selected=null;this.quickCity=false;this.inputVersion++;this.card=this.card===id?null:id;
      }});
    }
  }
  private targetHalo(p:Point,color:string,active:boolean):void{
    const c=this.ctx;c.save();c.strokeStyle=color;c.fillStyle=color+(active?'25':'14');c.lineWidth=active?4:1.5;
    c.beginPath();c.ellipse(p.x,p.y+9,32,18,0,0,Math.PI*2);c.fill();c.stroke();
    for(const side of [-1,1]){c.beginPath();c.moveTo(p.x+side*38,p.y+9);c.lineTo(p.x+side*33,p.y+9);c.stroke();}c.restore();
  }
  private showCityHint(campId:string):void{
    if(!this.session.match?.battle.camps.some(c=>c.id===campId))return;
    this.lastCityTap=null;this.quickCity=false;this.selected=campId;this.cityHintUntil=this.now+4000;
  }
  private tapCity(camp:Camp,g:Gesture):void{
    const previous=this.lastCityTap;this.lastCityTap=null;
    const short=this.now-g.started<250,ready=this.campUpgradeReady(camp);
    if(this.session.profile?.settings.doubleUpgrade!==false&&short&&ready&&previous?.campId===camp.id&&previous.tier===camp.tier&&previous.context===g.context&&g.started-previous.at>=0&&this.now-previous.at<=300){
      this.commitUpgrade(camp.id,camp.tier,this.session.match!.battle.id);return;
    }
    this.showCityHint(camp.id);
    if(short&&ready)this.lastCityTap={campId:camp.id,tier:camp.tier,at:this.now,context:g.context};
    if(short&&ready){this.quickCity=true;this.cityHintUntil=this.now+3000;}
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
  private campSummary(camp:Camp,fy:number):void{
    const s=this.session,b=s.match!.battle,ready=this.campUpgradeReady(camp),p=this.point(camp);
    const {width:w,height,top,bottom}=this.viewport,c=this.ctx,tier=camp.tier;
    const owner=factionOf(b,camp.owner),capacity=campCapacity(camp,owner);
    const north=p.y<=Math.min(...b.camps.map(site=>this.point(site).y))+46;
    if(this.quickCity&&ready){
      const x=Math.max(56,Math.min(w-56,p.x)),y=north||p.y-94<top+62?p.y+74:p.y-74;
      const cost=upgradeRule(b,camp,owner).cost;
      for(const i of [0,1]){
        const cx=x+(i?30:-30),id=i?'open-camp-details':'upgrade';
        c.save();c.beginPath();c.arc(cx,y,23,0,Math.PI*2);
        c.fillStyle=i?'#3E2B1D':'#EBC375';c.strokeStyle=i?'#C0975C':'#FFF0AD';c.lineWidth=2;c.fill();c.stroke();c.restore();
        this.text(i?'城情':'升级',cx,y+(i?0:-7),14,i?'#FFF0D3':'#432810',700,'center');
        if(!i)this.text(`-${cost} 兵`,cx,y+8,11,'#432810',600,'center');
        this.regions.push({id,label:i?'城情':`升级（-${cost} 兵）`,x:cx-23,y:y-23,w:46,h:46,run:()=>{
          this.lastCityTap=null;
          if(i)this.showCityHint(camp.id);else this.commitUpgrade(camp.id,tier,b.id);
        }});
      }
      return;
    }
    const first=Math.min(...b.camps.map(site=>this.campVisual(site).roof));
    const last=Math.max(...b.camps.map(site=>{const badge=this.campBadge(site);return badge.y+badgeRadius(site.tier)*badge.scale;}));
    const vis=this.campVisual(camp),badge=this.campBadge(camp),foot=badge.y+badgeRadius(camp.tier)*badge.scale;
    const minY=top+68,maxY=fy-fieldOrderLift(height,top,bottom)-74;
    const placeAbove=vis.roof-76>=minY;
    const nearY=placeAbove?vis.roof-76:Math.min(maxY,foot+10);
    // On short screens borrow the standings row or the upper card artwork, keeping cities visible.
    const tall=height-top-bottom>=600;
    const y=tall?Math.max(minY,Math.min(maxY,nearY)):
      (north?Math.max(fy-fieldOrderLift(height,top,bottom)-76,Math.min(last+3,fy-33)):Math.max(top+34,Math.min(top+70,first-70)));
    const action=ready?82:0,space=w-55-action;
    const weapon=weaponOf(b,camp),kind=camp.ability;
    const trait=camp.type==='archery'?`齐射 ${VOLLEY_PERCENT}% · 守城迎击 · 攻城穿甲`:camp.type==='relay'?`攻弓营 +${ENGAGEMENT_V1.cavalryPercent}% · 攻铁卫 -${ENGAGEMENT_V1.cavalryPercent}%`:
      camp.type==='fort'?`驻城减伤 ${ENGAGEMENT_V1.guardReductionPercent}% · 可叠拒马 · 出征箭伤减半`:'步兵营产兵快，适合持续增援';
    const suppressed=camp.feintUntil>b.gameMs,suppressSec=suppressed?Math.max(1,Math.ceil((camp.feintUntil-b.gameMs)/1000)):0;
    const detail=kind?(depotName(camp)||CITY_ABILITIES[kind].name)+' · '+(weapon==='tower'&&camp.owner&&camp.garrison&&!suppressed?
      `射程内每 ${weaponInterval(weapon,tier)/1000} 秒削敌 ${weaponDamage(weapon,tier)} 兵`:cityEffect(b,camp))+(suppressed?`（余 ${suppressSec} 秒）`:''):
      suppressed?`火攻压制中（余 ${suppressSec} 秒）· 停产 · ${trait}`:'兵种特性 · '+trait;
    c.save();
    if(!s.profile?.settings.reducedMotion&&this.cityHintUntil)c.globalAlpha*=Math.max(0,Math.min(1,(this.cityHintUntil-this.now)/300));
    this.box(12,y,w-24,68,'#24190FEC',5,suppressed?'#E26A45':'#C39D5F');
    if(tall){
      const ax=Math.max(28,Math.min(w-28,p.x)),belowCity=y>p.y;
      c.beginPath();
      if(belowCity){c.moveTo(ax-6,y);c.lineTo(ax,y-6);c.lineTo(ax+6,y);}
      else{c.moveTo(ax-6,y+68);c.lineTo(ax,y+74);c.lineTo(ax+6,y+68);}
      c.closePath();c.fillStyle='#24190FEC';c.fill();c.strokeStyle=suppressed?'#E26A45':'#C39D5F';c.lineWidth=1;c.stroke();
    }
    c.fillStyle=factionColor(camp.owner);c.fillRect(21,y+16,6,10);
    c.textAlign='left';c.textBaseline='middle';c.fillStyle='#FFEBC0';c.font='600 13px sans-serif';
    const name=`${this.campName(camp)} · ${tier}级`;
    c.fillText(name,32,y+21,space*.33);
    c.fillText('驻军',32+space*.35,y+21,space*.1);
    c.fillText(`${camp.garrison} / ${capacity}`,32+space*.46,y+21,space*.18);
    c.fillText('产速',32+space*.66,y+21,space*.1);
    c.fillText(`${this.campRate(camp,capacity).toFixed(2)} 兵/秒`,32+space*.77,y+21,space*.23);
    c.fillStyle=suppressed?'#FF9B73':'#EFDBB5';c.font='500 12px sans-serif';
    if(kind)drawArt(c,`badge-${kind}`,20,y+37,20,20);
    const extra=kind&&camp.type!=='barracks';
    const upgradeHint=!ready&&camp.owner==='P'&&tier<3&&!b.awaitingFirstDispatch?`满 ${upgradeRule(b,camp,owner).threshold} 兵可升 ${tier+1} 级`:'';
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
          if(version===this.inputVersion&&this.selected===campId){this.selected=null;this.quickCity=false;}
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
        if(from&&to)shotAccent(this.ctx,this.point(from),this.point(to),e.faction??null,age,e.type==='volley',reduced,crowded,b.playerSkin??this.session.profile?.cosmetics?.skin);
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
    this.effects=this.effects.filter(e=>e.blockAt!==undefined&&now-e.blockAt<900||now-e.created<(e.event.type==='capture'?1600:e.event.type==='card'?1400:e.event.type==='arrival'?1100:1000));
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
    const receipts:{id:string;point:Point;width:number;amount:number;at:number;stone:boolean}[]=[];
    this.ctx.font='700 15px sans-serif';
    for(const {event:e,created} of this.effects){
      if(this.session.profile?.settings.compactDamage||e.type!=='army-loss'||!e.position||!e.amount||now<created||now-created>=700)continue;
      if(e.reason==='tower-shot'&&b.armies.some(a=>a.id===e.targetId))continue;
      const p=this.point(e.position);
      // Search from the timer side, opposite the column counts on steep roads.
      const offset=e.reason==='ambush'?(p.x<this.viewport.width/2?-28:28):0;
      receipts.push({id:`army:${e.id}`,point:{x:p.x+offset,y:p.y-19},width:this.ctx.measureText(`-${e.amount}`).width+6,amount:-e.amount,at:created,stone:false});
    }
    for(const camp of b.camps){
      for(const receipt of this.troopGains.frames(camp.id,camp.owner,now)){
        if(receipt.at+receipt.delay>now||receipt.kind==='loss'&&this.session.profile?.settings.compactDamage)continue;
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
          if(supply)this.fieldText('补',r.x+11,y,13,'#B8E696');
          this.fieldText(label,r.x+r.w/2+(supply?8:0),y,17,supply?'#B8E696':'#FFE496');ctx.restore();
          continue;
        }
        const stone=receipt.amount<0&&this.effects.some(({event:e,created})=>e.type==='tower-shot'&&e.ability==='stone'&&e.targetId===camp.id&&Math.abs(created-receipt.at)<400);
        receipts.push({id:`${camp.id}:${receipt.slot}`,point:{x:this.point(camp).x,y:roof-17-receipt.slot*25},width:this.ctx.measureText(label).width+6,amount:receipt.amount,at:receipt.at+receipt.delay,stone});
      }
    }
    this.ctx.font='700 11px sans-serif';
    for(const {event,created,blockAt,caption} of this.effects){
      const charge=chargeImpact(event)&&caption,block=blockAt!==undefined&&now>=blockAt&&now-blockAt<900;
      if(this.session.profile?.settings.compactDamage||!charge&&!block&&!event.counterPercent)continue;
      const camp=b.camps.find(c=>c.id===event.targetId);if(!camp)continue;
      const p=this.point(camp),c=this.ctx;
      const float=(label:string,at:number,color:string,offset:number)=>{
        const t=(now-at)/900;if(t<0||t>=1)return;
        const y=Math.max(this.viewport.top+70,p.y-48+offset-(reduced?0:18*t));
        const x=Math.max(56,Math.min(this.viewport.width-56,p.x));
        c.save();c.globalAlpha*=reduced?1:Math.min(1,(1-t)*3);c.textAlign='center';c.textBaseline='middle';c.font='700 15px sans-serif';
        const half=c.measureText(label).width/2+4;
        obstacles.push({x:x-half,y:y-12,w:2*half,h:24});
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
      if((!caption&&!capture)||now<created||now-created>=900)continue;
      if(capture&&this.session.profile?.settings.compactDamage)continue;
      const camp=b.camps.find(c=>c.id===(event.type==='dispatch'?event.sourceId:event.targetId));
      if(!camp||event.type!=='dispatch'&&camp.owner!==owner)continue;
      // The city receipt already includes this hit. Never repeat a partial loss as a second total.
      if(event.type==='garrison-loss'&&event.reason==='volley'&&
        (now-created>=700||receipts.some(r=>r.amount<0&&r.id.startsWith(camp.id+':'))))continue;
      if(capture){
        if(totals.length>=4)continue;
        const refund=event.cooldownRefundMs;
        const varied=event.orderRefunds&&Object.values(event.orderRefunds).some(ms=>ms!==refund);
        const label=refund?`${varied?'最多':''}-${refund/1000}s 策略冷却`:'';
        const below=this.campVisual(camp).roof-36-(reduced?0:Math.min(18,(now-created)/40));
        totals.push({id:`capture:${event.id}`,point:this.point(camp),below,width:this.ctx.measureText(label).width+54,label,at:created,capture});
        continue;
      }
      const label=caption!;
      if(chargeImpact(event))continue;
      if(event.reason==='barrage'){
        if(totals.length>=4)continue;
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
      const {top,height,bottom}=this.viewport,y=top+this.decisiveAtmosphere.statusTop(now);
      area={...bounds,y,h:height-bottom-72-fieldOrderLift(height,top,bottom)-y};
    }
    if(totals.length){
      const spots=placeArmyLabels(totals,area,obstacles,true);
      for(const item of totals){
        let r=spots.get(item.id);
        if(!r&&item.capture){
          // Narrow maps can fit the city count alone. The exact refund also appears on each card.
          item.label='';item.width=54;
          r=placeArmyLabels([item],area,[...obstacles,...spots.values()],true).get(item.id);
        }
        if(!r)continue;
        this.ctx.save();this.ctx.globalAlpha*=reduced?1:Math.min(1,(900-now+item.at)/180);
        if(item.capture){
          this.box(r.x,r.y,r.w,r.h,'#391A08F5',4,'#FFCC58');
          this.fieldText('+1 城',r.x+26,r.y+r.h/2,16,'#FFF196');
          if(item.label)this.fieldText(item.label,r.x+(r.w+44)/2,r.y+r.h/2,11,'#FFF5D2');
        }else{
          this.box(r.x,r.y,r.w,r.h,'#362117EB',4,'#D3A460');
          this.fieldText(item.label,r.x+r.w/2,r.y+12,11,'#FFE2A1');
        }
        this.ctx.restore();obstacles.push(r);
      }
    }
    // Reserve damage numbers before descriptive captions compete for the same eaves.
    const placed=placeArmyLabels(receipts,bounds,obstacles);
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
      this.fieldText(label,x,y,15,receipt.amount>0?'#FFE571':receipt.stone?'#FFA279':'#FF9780');this.ctx.restore();
    }
  }
  private pause():void{
    const s=this.session,m=s.match,{width:w,height:h,top,bottom}=this.viewport,quiet=!!s.profile?.settings.reducedMotion;
    if(!m){const y=this.header('对局已暂停');this.wide('home','返回首页',y+50,()=>{s.page='home';});return;}
    this.battle(false);this.regions=[];
    const age=Math.max(0,this.now-this.pageStarted),sc=this.popScale(age,quiet);
    this.ctx.fillStyle='#19130FBD';this.ctx.fillRect(0,0,w,h);
    this.ctx.save();this.ctx.globalAlpha*=quiet?1:.7+.3*Math.min(1,age/140);
    const b=m.battle,daily=b.dailyAffix?DAILY_AFFIXES[b.dailyAffix]:null;
    const expired=s.expired&&!s.temporary,panelH=Math.min(h-top-bottom-24,(this.pauseDetailsOpen?(daily?584:474):340)+(expired?48:0));
    const pw=Math.min(296,w-32),x=(w-pw)/2,y=top+(h-top-bottom-panelH)/2;
    this.ctx.translate(w/2,y+panelH/2);this.ctx.scale(sc,sc);this.ctx.translate(-w/2,-(y+panelH/2));
    const previousNight=this.nightPanel;this.nightPanel=true;drawAncientPanel(this.ctx,x,y,pw,panelH);
    drawPanelTitle(this.ctx,x+14,y+16,pw-28,40);
    this.text(expired?'对局已超时':'已暂停',w/2,y+36,expired?21:25,COLORS.ink,650,'center',true);
    const clock=b.deadlineMs===null?`${battleMap(b).name} · ${time(b.gameMs)}`:`剩余 ${countdown(b.deadlineMs-b.gameMs)} · ${standingSummary(b)}`;
    this.text(clock,w/2,y+65,pw<270?12:13,COLORS.muted,500,'center');
    this.ctx.save();this.ctx.strokeStyle='#6e5d44';this.ctx.globalAlpha*=.65;this.ctx.lineWidth=1;
    this.ctx.beginPath();this.ctx.moveTo(x+30,y+79);this.ctx.lineTo(x+pw-30,y+79);this.ctx.stroke();this.ctx.restore();
    // The backdrop has no input regions; closing resumes only through the session transaction.
    this.text('×',x+pw-48,y+36,24,'#efe3c8',500,'center',true);
    this.regions.push({id:'back',label:expired?'关闭暂停面板并回首页':'关闭暂停面板并继续对战',x:x+pw-70,y:y+14,w:44,h:44,run:()=>{if(expired)void s.pause('home');else void s.resume();}});
    const contentTop=y+83,contentBottom=y+panelH-82,first=this.startScroll(contentTop,contentBottom);
    let row=contentTop+15-this.scroll;
    const danger=b.armies.filter(a=>a.faction!=='P'&&a.remainingCount>0&&b.camps.some(c=>c.id===a.targetId&&c.owner==='P'))
      .sort((a,z)=>a.arrivalAtMs-z.arrivalAtMs)[0];
    const threatened=danger&&b.camps.find(c=>c.id===danger.targetId);
    const direction=threatened?`${threatened.x<120?'左':threatened.x>240?'右':''}${threatened.y<180?'上':threatened.y>360?'下':'中'}`:'';
    const threat=threatened&&danger?`${FIELD_SIDE[danger.faction]} ${danger.remainingCount} 兵 ${(Math.ceil((danger.arrivalAtMs-b.gameMs)/100)/10).toFixed(1)} 秒后到${direction}${this.campName(threatened)}`:'暂无敌军进攻我方城池';
    const notice=expired?'超过 24 小时不能继续。结束本局不扣军功。回首页可保留本局。'
      :s.temporary?'临时练兵 · 不影响原存档':threat;
    row=this.paragraph(notice,x+16,row,pw-32,13,COLORS.muted,20)+10;
    const gap=(pw-48)/(expired?2:3),actionsX=x+24;
    this.textButton('save-home',s.temporary?'退出练兵':'回首页',actionsX,row,gap-4,44,()=>void s.pause('home'));
    this.textButton('pause-settings','设置',actionsX+gap,row,gap-4,44,()=>{this.open('settings');});
    if(!expired)this.textButton('forfeit','放弃',actionsX+gap*2,row,gap-4,44,()=>this.confirmForfeit());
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
  private defeatTrialCard(p:NonNullable<GameSession['profile']>):ActiveCardId|null{
    const pool:ActiveCardId[]=['ambush','feint','barrage','mobilize','march','rampart'];
    const unowned=pool.find(id=>!p.unlockedActiveManeuvers.includes(id));
    if(unowned)return unowned;
    return pool.filter(id=>strategyStar(p.strategyStars,id)<MAX_STRATEGY_STAR)
      .sort((a,b)=>strategyStar(p.strategyStars,a)-strategyStar(p.strategyStars,b))[0]??null;
  }
  private defeatRevengeButton(row:number,w:number,pick:ActiveCardId):number{
    const s=this.session,name=CARDS[pick].name;
    const run=()=>{
      const activate=()=>{void s.activateTrialStrategy(pick,s.rewardsEnabled?'ad':'share').then(ok=>{
        if(!ok)return;
        this.notify(`已借得满星【${name}】！正在开启复仇战…`);
        void s.startFormal();
      });};
      if(this.sharing&&!s.rewardsEnabled){void this.sharing.share({title:`${GAME_TITLE} · 借满星【${name}】来一场翻盘复仇！`}).then(activate,activate);return;}
      activate();
    };
    this.button('result-revenge-trial',`⚔ 借5★【${name}】复仇再战`,24,row+4,w-48,44,run,'primary');
    return row+54;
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

    let row=y+16;
    if(!this.resultDetailsOpen){
      if(record?.modeId==='arena-four'){
        const dense=contentBottom-start<390,tiny=contentBottom-start<265;
        const heading=dense?27:40,heroTitle=main?.title??resultTitle(r);
        const flag=dense?36:56;
        if(won){
          for(const x of [18,w-18-flag])drawRankBannerArt(c,x,y+4,flag,flag,p?.cosmetics?.banner??'plain',this.now,quiet,'contain');
        }
        const size=Math.min(heading,(w-2*flag-42)/heroTitle.length);
        this.text(heroTitle,w/2,y+(dense?22:36),size,UI.result[mood].title,750,'center',true);
        row=y+(dense?44:76);
        const statsH=dense?32:46,statsW=w-40;
        const shown=Math.round(record.rankDeltaApplied*(quiet?1:1-Math.pow(1-Math.min(1,elapsed/650),3)));
        const place=main?.rank??(tied?'并列第一':`第 ${r.playerRank} 名`);
        rounded(c,20,row,statsW,statsH,statsH/2);c.fillStyle='#241308E8';c.fill();
        c.strokeStyle='#C7954C99';c.lineWidth=1;c.stroke();
        const centerY=row+statsH/2;
        for(const [i,label] of [`占城 ${own?.camps??0}`,place,`军功 +${shown}`].entries()){
          const x=20+statsW*(i+.5)/3;
          if(i)a.line(x-statsW/6,row+8,x-statsW/6,row+statsH-8);
          c.font=`650 ${dense?14:18}px sans-serif`;c.fillStyle=i===2?'#FFD670':'#F6E6C6';c.textAlign='center';c.textBaseline='middle';
          c.fillText(label,x,centerY,statsW/3-8);
        }
        this.resultBadge(record.matchId,record.rankPointsBefore,record.rankPointsAfter,row,statsH);
        row+=statsH+(dense?4:10);
        if(previous){a.text(`${beijingDateAt(record.settledAt)} · 结算时 ${record.rankPointsAfter} 军功`,w/2,row+10,13,UI.text.muted);row+=22;}
        const summary=main?null:reportSummary(r,glory,record.review);
        const highlight=main?.difference??(!own?.camps?finalMargin(r):summary!.title);
        const count=won&&record.highlight&&p?`生涯达成 ${p.highlightCounts[record.highlight.id]} 次`:'';
        const subtitle=main?record.openedStage?main.tip+' · '+STAGE_GUIDE[record.openedStage].tease:main.tip:
          [summary?.detail,count].filter(Boolean).join(' · ');
        this.text(highlight,w/2,row+11,w<340?13:15,UI.text.title,600,'center');
        row+=23;
        if(subtitle){
          const lines=this.lines(subtitle,w-44,dense?11:13);
          for(const line of lines){this.text(line,w/2,row+10,dense?11:13,main?UI.text.gold:UI.text.muted,500,'center');row+=20;}
        }
        const after=record.rankPointsAfter+(record.bonusMerit??0),level=commanderProgress(after).level;
        const unlocks=(record.newCosmetics?.length??0)+(record.newBanners?.length??0)+(record.newManeuvers?.length??0);
        if(!won){
          const promoted=level>commanderProgress(record.rankPointsBefore).level||rankName(record.rankPointsBefore)!==rankName(after);
          const note=`${promoted?'晋升 · ':''}${rankName(after)} · 结算时 ${after} · 用时 ${time(r.atMs)}`;
          for(const line of this.lines(note,w-44,12)){this.text(line,w/2,row+10,12,UI.text.muted,500,'center');row+=20;}
        }
        if(record.firstRandomMerit){a.text(`含随机首图军功 +${record.firstRandomMerit}`,w/2,row+10,14,UI.text.gold);row+=22;}
        if(record.daily){
          const {date,merit}=record.daily;
          const best=p?.dailyChallenge?.date===date&&date===s.today?p.dailyChallenge.best:null;
          a.text(merit?`含每日一图首胜军功 +${merit}`:`每日一图 · ${date}`,w/2,row+10,14,UI.text.gold);row+=22;
          if(date!==beijingDateAt(record.settledAt))row=this.paragraph('本局跨过北京零点，不计每日首胜及最佳战绩。',28,row+8,w-56,12,COLORS.muted,19)+6;
          if(best){a.text(dailyBestLabel(best),w/2,row+10,w<340?11:13,UI.text.body);row+=22;}
        }
        const combos=record.review?.combos,latest=combos?.[combos.length-1];
        const badges=[
          level>commanderProgress(record.rankPointsBefore).level?`升级 Lv.${level}`:'',
          unlocks?`解锁 ${unlocks} 项`:'',
          latest?`合击 · ${COMBOS[latest.id][0]}`:'',
        ].filter(Boolean);
        if(badges.length&&!tiny&&(!pending||!dense)){
          const bw=Math.min((w-38)/badges.length,116);
          for(const [i,label] of badges.entries()){
            const x=(w-bw*badges.length)/2+i*bw;
            this.box(x+2,row+3,bw-4,22,'#4B2C14D9',4,'#A37A41');
            drawArt(c,'milestone',x+6,row+5,16,18,'contain');
            c.font='600 12px sans-serif';c.fillStyle='#FFDA91';c.textAlign='center';
            c.fillText(label,x+bw/2+8,row+14,bw-28);
          }
          row+=28;
        }
        row+=dense?3:12;
      }else{
        if(won&&!compact&&w>=340){
          drawRankBannerArt(c,26,y+heroH*.48-26,48,48,p?.cosmetics?.banner??'plain',this.now,quiet,'contain');
          drawRankBannerArt(c,w-74,y+heroH*.48-26,48,48,p?.cosmetics?.banner??'plain',this.now+420,quiet,'contain');
        }
        a.text(resultTitle(r),w/2,y+heroH*.42,compact?32:42,UI.result[mood].title);
        const date=record?`${beijingDateAt(record.settledAt)} · `:'';
        const rank=tied?'并列第 1':`本局第 ${r.playerRank} 名`;
        a.text(date+rank,w/2,y+heroH-8,w<320?11:12,UI.text.muted);
        row=y+heroH+16;
        a.line(28,row,w-28,row);row+=compact?18:29;
        for(const [i,label]of [`占城 ${own?.camps??0}`,`余兵 ${own?.troops??0}`,`用时 ${time(r.atMs)}`].entries()){
          let size=14;while(size>8&&this.lines(label,col-12,size).length>1)size--;
          a.text(label,28+col*(i+.5),row,size,'#E6D2AF');if(i<2)a.line(28+col*(i+1),row-10,28+col*(i+1),row+10);
        }
        row+=compact?20:28;a.line(28,row,w-28,row);row+=compact?16:25;
      }
      if(own&&opponent){
        const {text}=compareChallenge(own,opponent);
        const lines=this.lines(text,w-68,12),height=30+lines.length*18;
        this.box(22,row,w-44,height,'#453C33DB',4,'#AD946B');
        this.text(challenge?.fair?'公平切磋':'周兵法娱乐场',w/2,row+13,12,'#E9CE96',550,'center');
        lines.forEach((line,i)=>this.text(line,w/2,row+32+i*18,12,'#EFE4D2',500,'center'));
        row+=height+8;
      }
      if(pending){
        rewardsOffset=row-y;
        if(challenge?.fair){
          this.text('兵法计入本周，公平场再战不生效',w/2,row+10,13,UI.text.gold,500,'center');row+=26;
        }
        row=this.reportRewards(row,start,contentBottom);
      }
      if(record?.modeId==='arena-four'){
        let rewardCta=false;
        const unlockedSkin=pending?undefined:record.newCosmetics?.find(id=>SKINS.some(item=>item.id===id));
        if(unlockedSkin){
          const skinItem=SKINS.find(item=>item.id===unlockedSkin)!;
          this.button('wardrobe-'+unlockedSkin,`★ 解锁皮肤【${skinItem.name}】· 去穿戴`,24,row+2,w-48,44,()=>this.openWardrobe('skin'),'secondary');
          row+=54;rewardCta=true;
        }
        const unlockedBanner=!pending&&!rewardCta?record.newBanners?.[0]:undefined;
        if(unlockedBanner){
          const bannerItem=BANNERS.find(item=>item.id===unlockedBanner);
          if(bannerItem){
            this.button('wardrobe-banner-'+unlockedBanner,`⚑ 解锁战旗【${bannerItem.name}】· 去佩戴`,24,row+2,w-48,44,()=>this.openWardrobe('banner'),'secondary');
            row+=54;rewardCta=true;
          }
        }
        if(record.bonusMerit){row=this.paragraph(`激励军功 +${record.bonusMerit} · 已领取一次`,28,row+8,w-56,13,'#DEC18B',21)+10;}
        else if(!rewardCta&&s.rewardsEnabled&&bonusAvailable(record)){this.button('reward-merit',s.rewardBusy?'激励处理中…':`${s.rewardDemo?'演示 · ':''}军功双倍领取 +${bonusAvailable(record)}`,24,row+6,w-48,44,()=>this.rewardPrompt('merit-double'),'secondary');row+=58;rewardCta=true;}
        if(!rewardCta&&!pending&&p&&(!compact||!!main)){
          const rc=claimableRankLevels(p.highestRankPoints,p.claimedRankLevels).length,sh=p.strategyShards??0;
          if(rc>0||sh>=CHEST_DRAW_COST){
            const label=rc>0?`★ 军阶领赏 (${rc}箱) / 抽策 · 前往领取`:`★ 策略碎片已满 (${sh}/${CHEST_DRAW_COST}) · 去聚贤抽策`;
            this.button('result-vault',label,24,row+4,w-48,44,()=>{this.open('ranks');this.profileTab='vault';this.scroll=0;},'secondary');
            row+=54;rewardCta=true;
          }
        }
        if(!rewardCta&&!won&&!tied&&!previous&&!pending&&!s.temporary&&!record.challengeCode&&p&&!p.trialStrategy&&!compact){
          const pick=this.defeatTrialCard(p);
          if(pick){row=this.defeatRevengeButton(row,w,pick);rewardCta=true;}
        }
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
        row=this.paragraph(`${beijingDateAt(record.settledAt)} · 用时 ${time(r.atMs)} · 军功 +${record.rankDeltaApplied}`,28,row,w-56,14,UI.text.body,22)+8;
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
        row=this.paragraph('仅计入抵达的出征与实际补入的回援兵力。',28,row,w-56,12,UI.text.muted,18)+24;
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
        for(const id of record.newBanners??[]){
          const item=BANNERS.find(b=>b.id===id);
          if(!item)continue;
          this.textButton('wardrobe-banner-'+id,`新战旗 · ${item.name} · 查看战旗`,24,row,w-48,44,()=>this.openWardrobe('banner'));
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
        const next=record?.daily&&record.daily.date!==s.today?'看今日图':main?.action??'再战';
        this.wide('again',`领取并${next==='再战'?'再战一局':next}`,bottom-112,()=>{if(!s.busy&&!s.rewardBusy)void s.claim(selected,'again');},true);
        this.regions[this.regions.length-1]!.label=`领取【${CARDS[selected].name}】并${next}`;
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
      this.textButton('claim','领取并返回',w/2+4,bottom-53,(w-48)/2,44,()=>{if(!s.busy&&!s.rewardBusy)void s.claim(id);});
    }else this.textButton('result-home',!p?'返回存档恢复':pending?'稍后领 · 回首页':'回首页',w/2+4,bottom-53,(w-48)/2,44,()=>{if(!s.busy)void s.acknowledge('home');});
  }
  private resultBadge(matchId:string,before:number,after:number,row:number,height:number):void{
    const c=this.ctx,feedback=this.resultFeedback?.matchId===matchId?this.resultFeedback:null;
    const from=rankProgress(before),to=rankProgress(after);
    const promotion=to.level>from.level,cross=promotion&&from.tier!==to.tier;
    const duration=cross?300:promotion?220:0;
    if(feedback&&feedback.started===null)feedback.started=this.now;
    const elapsed=feedback?Math.max(0,this.now-feedback.started!):duration;
    const progress=duration?Math.min(1,elapsed/duration):1;
    if(progress===1)this.resultFeedback=null;
    if(promotion&&progress<1){c.save();c.globalAlpha=(1-progress)*.65;rounded(c,20,row,this.viewport.width-40,height,height/2);c.strokeStyle=COLORS.player;c.lineWidth=2;c.stroke();c.restore();}
  }
  private expiry():string{const p=this.session.profile!;const date=new Date(nextWeekAt(p.weekId)+8*3600000).toISOString().slice(5,10);return `北京时间 ${date} 周一 00:00 到期`;}
  private library():void{this.paintedLibrary();}
  private openCardDetails(id:CardId):void{this.detailRevision++;this.librarySelection=id;this.detailScroll=0;this.detailMaxScroll=0;this.cardRulesOpen=false;this.gesture=null;}
  private closeCardDetails():void{this.detailRevision++;this.librarySelection=null;this.detailScroll=0;this.detailMaxScroll=0;this.cardRulesOpen=false;this.gesture=null;}
  private drawPageHeading(title:string,caption:string,k:number):void{
    const {width,top}=this.viewport,w=width/k,a=this.strategyArt,c=this.ctx;
    c.save();c.translate(0,top);c.scale(k,k);
    a.text(title,w/2,22,18);
    a.text(caption,w-29,23,10,UI.text.muted,'right');a.line(24,49,w-24,49);
    c.restore();
  }
  private strategyHeader(title:string,back:()=>void,close=false,caption:string=GAME_TITLE):void{
    const {width,top}=this.viewport;
    this.drawPageHeading(title,caption,width/375);
    this.returnPlaque(80,top+3,back,'返回',close?'card-sheet-close':'back');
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
      if(passive)drawWarmCard(this.ctx,x,y,cw,ch);else drawRackGround(this.ctx,x,y,cw,ch,id,'library');
      if(passive)a.seal('法',x+17,y+16,.52);
      this.ctx.save();this.ctx.globalAlpha*=open?1:.4;
      drawStrategyIllustration(this.ctx,x+6,y+7,cw-12,ch-39-extra,id,false,false);
      this.ctx.fillStyle=passive?'#7D4B2D77':'#FFECBA60';this.ctx.fillRect(x+16,y+ch-31-extra,cw-32,1);this.ctx.restore();
      this.text(CARDS[id].name,x+cw/2,y+ch-18-extra,w<340?11:14,passive?'#F0D9B1':open?'#F5E3BF':'#DEC8A0',600,'center',true);
      if(lock){
        const size=cw<84?9:11;
        if(extra===32)this.text(lock.merit,x+cw/2,y+ch-32,size,UI.text.gold,500,'center');
        this.text(extra===32?'或'+lock.goal:lock.short,x+cw/2,y+ch-16,size,UI.text.gold,500,'center');
      }
      if(rankLock)this.text(`${RANK_MERIT[id]} 军功`,x+cw/2,y+ch-16,cw<84?9:11,'#E1B780',600,'center');
      if(this.librarySelection===id)drawCardFocus(this.ctx,x,y,cw,ch);
      if(!open)this.text('锁',x+cw-14,y+17,lock?13:11,lock?UI.text.gold:'#E1B780',600,'center');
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
  private reportRewards(y:number,top:number,bottom:number):number{
    const s=this.session,p=s.profile!,choice=p.choice!,ids=choice.candidateIds,w=this.viewport.width;
    const deck=this.strategyDeck,side=w<340?14:20,gap=6,width=(w-side*2-gap*(ids.length-1))/Math.max(1,ids.length);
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
    const small=bottom-top<390;
    const height=w<300?110:small?Math.min(142,Math.max(116,Math.floor(bottom-top-180))):bottom-top<490?164:194;
    const visibleTop=Math.max(top,y),visibleBottom=Math.min(bottom,y+height);
    // Keep the same scroll range before and after selection, including the expiry row.
    const concise=!!p.latestResult?.result&&w>=300&&ids.every(key=>passiveLevel(p,key)<10000);
    const previewStart=y+height+18,previewEnd=previewStart+(concise?2:w<340?4:3)*20-6+46;
    if(visibleBottom-visibleTop>=44){
      const previewShift=w<300||value>=10000?Math.max(0,previewEnd-bottom):Math.max(0,y+height-bottom);
      this.carouselArea={x:side,y:visibleTop,w:w-2*side,h:visibleBottom-visibleTop,scale:w/375,full:y>=top&&y+height<=bottom,previewShift};
    }
    const position=deck.sample(this.now,p.settings.reducedMotion);
    for(const [i,key]of ids.entries()){
      const x=side+i*(width+gap),cx=x+width/2,chosen=this.selectedChoice===key;
      const active=chosen||this.gesture?.region?.id==='choice-'+key;
      const c=this.ctx;
      drawWarmCard(c,x,y,width,height);
      if(active){
        c.save();c.shadowColor='#FFD76E';c.shadowBlur=8;c.strokeStyle='#FFDC7A';c.lineWidth=2;
        c.strokeRect(x+1,y+1,width-2,height-2);c.fillStyle='#FFBB3226';c.fillRect(x+2,y+2,width-4,height-4);c.restore();
      }
      const icon=Math.min(width-8,height*.4);
      drawStrategyIllustration(c,cx-icon/2,y+height*.23-icon/2,icon,icon,key,false,false);
      const level=passiveLevel(p,key),next=level+choice.grantQuantity;
      const gain=!belowRewardCap(key,p.passiveLevels)?'本周已满层':!Number.isSafeInteger(next)?'数量超出范围':passiveRewardPreview(key,level,next).bonus;
      const split=gain.indexOf(' '),effect=split<0?gain:gain.slice(0,split),change=split<0?'':gain.slice(split+1);
      const tiny=height===110;
      this.text(CARDS[key].name,cx,y+height*.5,Math.min(small?15:19,(width-10)/4),'#FFE5A2',700,'center',true);
      c.textAlign='center';c.font=`500 ${tiny?10:12}px sans-serif`;c.fillStyle='#DAC5A4';
      c.fillText(`${level} 层 → ${next} 层`,cx,y+height*.63,width-10);
      c.fillStyle='#F3E6CD';c.font=`600 ${small?11:14}px sans-serif`;
      c.fillText(effect,cx,y+height*.755,width-10);
      c.font=`700 ${small?12:16}px sans-serif`;c.fillStyle='#8DFFC0';
      c.fillText(change,cx,y+height*.883,width-10);
      this.regions.push({id:'choice-'+key,label:`${chosen?'已选，再点查看':'选择'}${CARDS[key].name}，${gain}`,x,y,w:width,h:height,run:()=>this.selectStrategy(key,chosen)});
    }
    if(this.selectedChoice||this.gesture?.axis==='horizontal'){
      const x=side+Math.max(0,Math.min(ids.length-1,position))*(width+gap);
      this.ctx.fillStyle=UI.text.gold;this.ctx.fillRect(x+6,y+height-3,width-12,3);
    }
    y=previewStart;
    if(allowed&&this.selectedChoice){
      const {bonus,milestone}=passiveRewardPreview(id,value,after);
      for(const line of concise?[milestone]:[bonus,`层数 ${value} → ${after}`,milestone]){
        for(const part of this.lines(line,w-48,13)){this.text(part,w/2,y,13,line===bonus?UI.text.gold:UI.text.body,line===bonus?650:500,'center');y+=20;}
      }
    }else{
      const note=capped?'扩军已满层，请选择其他兵法':!allowed?'数量超出可保存范围':'点选兵法即可领取并再战';
      this.text(note,w/2,y,13,UI.text.body,500,'center');y+=20;
    }
    y-=6;
    const expiry=this.expiry(),lines=w<340?expiry.replace(' 周一','\n周一').split('\n'):[expiry];
    lines.forEach((line,i)=>this.text(line,side,y+22+(i-(lines.length-1)/2)*17,12,UI.text.muted));
    this.text('放弃奖励',w-side,y+22,12,'#BBA68E',500,'right');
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
    const retry=!!getArtStatus().failed||!!this.resources?.failed(),edge=h-bottom;
    const k=Math.max(1,Math.min(1.2,w/375)),start=top+Math.ceil(49*k)+1;
    const compact=edge-start<520;
    const gap=compact?4:6,heading=compact?20:24,slimH=compact?44:46,detailH=compact?48:52;
    const margin=w<360?16:20,cardW=w-2*margin,left=margin+(w<360?12:18),right=w-left;
    const pressed=(id:string)=>this.gesture?.region?.id===id&&!this.gesture.drag;
    this.drawPageHeading('军帐设置',p?(s.busy?'保存中…':'自动保存'):'',k);
    this.returnPlaque(80,top+3,()=>{s.page=s.returnPage;});
    if(!p){this.paragraph('存档尚未恢复，请返回查看恢复选项。',left,start+32,w-2*left,14,COLORS.muted,23);return;}

    const contentH=gap*5+heading*4+slimH*5+detailH*(retry?4:3)+52;
    const maxSettingsScroll=Math.max(0,start+contentH-edge);
    this.scroll=Math.min(this.scroll,maxSettingsScroll);
    const first=this.startScroll(start,edge);
    let y=start+gap-this.scroll;
    const group=(label:string,cardH:number)=>{
      this.text(label,margin+4,y+heading/2,14,'#EAD4A6',600,'left',true);
      y+=heading;
      drawWarmCard(c,margin,y,cardW,cardH);
    };
    const nameSize=15,noteSize=11;
    group('声画与体验',4*slimH);
    const controls=[
      ['sound','音效',''],
      ['music','音乐',''],
      ['vibration','震动',''],
      ['reducedMotion','减少动态',''],
      ['doubleUpgrade','双击发光城升级','双击发光己城直接升级'],
      ['slowAim','选策慢速瞄准',`选策短时 ×${AIM_SPEED_PERCENT/100} 慢速`],
      ['compactDamage','精简战斗飘字','隐藏次要伤亡飘字'],
    ] as const;
    for(const [key,name,description]of controls){
      if(key==='doubleUpgrade'){y+=gap;group('操作偏好',3*detailH);}
      const fallback=key==='doubleUpgrade'||key==='slowAim';
      const rh=description?detailH:slimH;
      const id='setting-'+key,cy=y+rh/2,enabled=p.settings[key]??fallback,state=enabled?'已开启':'已关闭';
      const trackX=right-SWITCH_WIDTH,preview=key==='sound'&&enabled&&this.soundPreview;
      if(key!=='sound'&&key!=='doubleUpgrade')a.line(left,y,right,y,'#CB9D5B47');
      if(pressed(id)){c.fillStyle='#F6CC7910';c.fillRect(margin+5,y,cardW-10,rh-4);}
      if(description){
        a.text(name,left,cy-8,nameSize,'#EAD5B2','left');
        c.save();c.font=`400 ${noteSize}px sans-serif`;c.fillStyle='#CEBC9D';c.textAlign='left';c.textBaseline='middle';
        c.fillText(description,left,cy+10,trackX-left-12);c.restore();
      }else{
        a.text(name,left,cy,nameSize,'#EAD5B2','left');
      }
      const position=this.settingPosition(id,enabled,p.settings.reducedMotion);
      drawSettingsSwitch(c,trackX,cy,enabled,position);

      const previewX=left+(w<360?68:82),previewW=w<360?48:54;
      const x=preview?previewX+previewW:margin;
      const hint=preview?{x:margin+3,y:Math.max(start,y)+3,w:previewX-margin-6,h:Math.min(edge,y+rh)-Math.max(start,y)-6}:undefined;
      this.regions.push({id,label:name+'：'+state,x,y,w:w-margin-x,h:rh,hint,toggle:{x:trackX,name,enabled},
        run:()=>{if((s.profile?.settings[key]??fallback)===enabled)void s.setting(key);}});
      if(preview){
        const active=pressed('test-sound');
        const center=drawControlFace(c,previewX+2,cy-14,previewW-4,28,'quiet',active,this.pressTravel(active));
        a.text('试听',previewX+previewW/2,center,13,UI.quiet.text);
        this.regions.push({id:'test-sound',label:'试听',x:previewX,y,w:previewW,h:rh,run:()=>{if(s.profile?.settings.sound)this.soundPreview?.();}});
      }
      y+=rh;
    }

    const entry=(id:string,label:string,note:string,run:()=>void)=>{
      const rh=note?detailH:slimH,cy=y+rh/2;
      if(pressed(id)){c.fillStyle='#F6CC7915';c.fillRect(margin+5,y,cardW-10,rh-4);}
      if(note){
        a.text(label,left,cy-8,nameSize,'#EAD5B2','left');
        this.text(note,left,cy+10,noteSize,'#BEAD90');
      }else{
        a.text(label,left,cy,nameSize,'#EAD5B2','left');
      }
      a.text('›',right-5,cy,22,'#C4A26A');
      this.regions.push({id,label,x:margin,y,w:cardW,h:rh,run});
      y+=rh+gap;
    };
    y+=gap;
    group('帮助与演武',slimH);
    entry('about','帮助与规则','',()=>this.showHelp(0));
    if(retry){
      drawWarmCard(c,margin,y,cardW,detailH);
      entry('retry-art','重新载入画面资源',this.resources?.failed()?'画面或音效未载入，联网后重试。':'部分画面未载入，可重新载入。',()=>{
        void (this.resources?.reload()??retryArt()).then(()=>this.notify(getArtStatus().failed||this.resources?.failed()?'部分资源仍未载入，可稍后重试':'画面资源已载入'));
      });
    }
    this.text('存档仅保存在本机',margin+4,y+heading/2,12,UI.text.muted);
    y+=heading;
    this.box(margin,y,cardW,44,'#311311E8',5,'#9B4035');
    this.text('清除本地存档（不可恢复）',w/2,y+22,14,'#E98A78',600,'center');
    this.regions.push({id:'reset',label:'清除本地存档（不可恢复）',x:margin,y,w:cardW,h:44,run:()=>{
      this.modal={danger:true,title:'清除全部本地记录？',body:'本机的军功、最高纪录、练兵进度、解锁内容、策略、周进度、当前对局和设置都将清除，且无法恢复。已同步战绩会保留，但不能用于恢复存档。',label:'确认清除',run:()=>void s.reset()};
    }});
    y+=52;
    this.endScroll(first,start,edge,y);
    if(maxSettingsScroll>4&&this.scroll<maxSettingsScroll-6){
      const cueW=112,cueH=22,cueY=edge-cueH-4;
      this.box((w-cueW)/2,cueY,cueW,cueH,'#21140CE6',11,'#C99A52B8');
      this.text('↓ 下滑查看更多',w/2,cueY+cueH/2,11,'#F0D39A',600,'center');
    }
  }

  private manualTab(id:string,label:string,x:number,y:number,w:number,selected:boolean,run:()=>void):void{
    const c=this.ctx,pressed=this.gesture?.region?.id===id&&!this.gesture.drag;
    const style=selected?'selected':'secondary';
    const center=drawControlFace(c,x,y+3,w,38,style,pressed);
    this.text(label,x+w/2,center,w<80?13:16,UI[style].text,550,'center',true);
    this.regions.push({id,label,x,y,w,h:44,run});
  }
  private quickGuide(start:number,edge:number):void{
    const w=this.viewport.width,chapter=this.manualChapter,cw=(w-60)/3;
    const tabs=['调兵与续派','夺城与升级','策略与连携'];
    tabs.forEach((title,i)=>this.manualTab(`about-chapter-${i}`,title,24+i*(cw+6),start,cw,chapter===i,()=>{
      this.manualChapter=i as ManualChapter;this.manualChanged=this.now;this.manualStarted=null;this.scroll=0;
    }));
    const top=start+55,first=this.startScroll(top,edge),y=top-this.scroll;
    const height=Math.max(chapter===1?226:155,Math.min(320,edge-top-126));
    const text=[
      ['拖城出兵一半，在己城停顿','再拖，可设两段自动续派。'],
      [`夺城全策立减 ${ENGAGEMENT_V1.captureCooldownMs/1000} 秒冷却`,this.session.profile?.settings.doubleUpgrade===false?'轻点发光己城，花兵升级。':'双击发光己城，花兵升级。'],
      [`${COMBO_WINDOW_MS/1000} 秒窗口或状态期间搭配特定两策，`,'自动触发强力合击秘策。'],
    ][chapter]!;
    drawWarmCard(this.ctx,20,y,w-40,height+106);
    const c=this.ctx;
    drawArt(c,'terrain-plains',26,y+6,w-52,height,'cover');
    c.fillStyle='#1B120BC4';c.fillRect(26,y+6,w-52,height);
    const age=this.manualStarted===null?null:Math.max(0,this.now-this.manualStarted),quiet=!!this.session.profile?.settings.reducedMotion;
    c.globalAlpha*=quiet?1:.55+.45*Math.min(1,Math.max(0,(this.now-(this.manualChanged??this.pageStarted))/120));
    drawManualDiagram(c,32,y+10,w-64,height-10,chapter,age,quiet);
    text.forEach((line,i)=>this.text(line,w/2,y+height+31+i*23,w<340?14:16,UI.text.body,500,'center'));
    this.text(`‹    ${chapter+1} / 3    ›`,w/2,y+height+83,13,UI.text.gold,600,'center');
    if(chapter!==1){
      this.text('点图播放',w-37,y+height+83,11,UI.text.gold,500,'right');
      this.regions.push({id:'about-replay',label:'播放演示',x:26,y:y+6,w:w-52,h:height+90,run:()=>{this.manualStarted=this.now;this.scroll=0;}});
    }
    this.endScroll(first,top,edge,y+height+114);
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
    this.nightPanel=true;
    this.strategyHeader(this.session.page==='atlas'&&this.atlasSection!=='more'?'演武图解':'帮助与规则',()=>this.closeHelp());
    const s=this.session,start=top+Math.round(66*w/375),edge=h-bottom-76,tabWidth=(w-52)/3;
    const y=start+58;
    for(const [i,[tab,label]] of HELP_TABS.entries()){
      this.manualTab('about-'+tab,label,20+i*(tabWidth+6),start,tabWidth,this.helpTab===tab,()=>{
        if(tab!==this.helpTab)this.manualChanged=this.now;
        this.helpTab=tab;this.aboutSection=null;this.manualStarted=null;this.scroll=0;
      });
    }
    const guide=this.helpTab==='guide';
    c.fillStyle='#15110FEF';c.fillRect(0,h-bottom-68,w,68);
    const half=(w-46)/2;
    if(guide)this.button('about-combos','查看六大连携配方',20,h-bottom-58,half,46,()=>this.togglePreparationOptions('combos'));
    const label=s.page==='result'?'返回战报':s.temporary?'退出练兵，去演武':'重温练兵教学';
    this.button('about-lessons',label,guide?26+half:20,h-bottom-58,guide?half:w-40,46,()=>{
      this.closeHelp();
      if(s.page==='result')return;
      if(s.page==='atlas'){this.atlasSection='maps';s.lessonsExpanded=true;this.scroll=0;return;}
      this.lessonOrigin={page:s.page,parent:s.returnPage,scroll:this.scroll,details:this.pauseDetailsOpen};
      s.openLessons();
    },'primary');
    if(this.helpTab==='library'){this.libraryGrid(y,edge);return;}
    if(guide){this.quickGuide(y,edge);if(this.prepareOptionsOpen==='combos')this.preparationCombos(s.strategyLoadout);return;}
    const first=this.startScroll(y-8,edge);
    this.ctx.globalAlpha*=this.session.profile?.settings.reducedMotion?1:.55+.45*Math.min(1,Math.max(0,(this.now-(this.manualChanged??this.pageStarted))/120));
    const remaining=(durationMs:MatchDuration)=>Math.ceil((durationMs-decisiveStart({mapId:'A01',ruleRevision:'1.8',deadlineMs:durationMs,pace:{version:1,durationMs}})!)/1000);
    const sections=[
      ['怎样夺城和获胜？',`沿路拖兵攻城，消灭守军后有余兵就能占城。失去最后一座城就会出局。\n练兵不限时，夺下对方最后一城即可获胜。\n正式局时间到，先比城数，再比总兵力。两项都相同则并列。\n快战最后 ${remaining(180000)} 秒，标准局最后 ${remaining(240000)} 秒进入决战。产兵 ×${DECISIVE_PRODUCTION}，新出征移速 ×${DECISIVE_SPEED}，仍受速度上限限制。每日一图以当日规则为准。`],
      ['四类营地有什么区别？',`步兵营产兵快，骑兵营行军快。\n骑兵撞敌弓营 +${ENGAGEMENT_V1.cavalryPercent}%，撞铁卫营 -${ENGAGEMENT_V1.cavalryPercent}%。\n弓营迎击临城来军一次，伤害为驻军的 ${VOLLEY_PERCENT}%。\n弓兵出征齐射穿透铁卫驻防，拒马仍有效。\n铁卫营产速较慢，驻城减伤 ${ENGAGEMENT_V1.guardReductionPercent}%，可与拒马叠加。\n出征受箭塔与迎击齐射伤害减半，最低 1 伤。`],
      ['猛火油和投石车如何触发？',`${CITY_ABILITIES.fire.description}\n冷却 ${FIRE_OIL.interval/1000} 秒，最多 ${FIRE_OIL.targets} 队，急行额外损失 ${FIRE_OIL.charge} 兵。\n投石车每 ${STONE.interval/1000} 秒造成兵力的 ${STONE.percent}% 向上取整再加 ${STONE.bonus}，上限 ${STONE.max} 兵。\n落点半径 ${STONE.radius} 内溅射 ${STONE.splashPercent}%。无在途敌军时每 ${STONE.siegeMs/1000} 秒削减邻近敌城 ${STONE.siegeDamage} 兵，至少留一兵。`],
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
    c.fillStyle='#080503B8';c.fillRect(0,0,w,h);drawAncientPanel(c,x,y,pw,ph);drawPanelTitle(c,x+6,y+4,pw-12,28);this.nightPanel=true;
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
    const m=this.modal!,{width:w,height:h}=this.viewport,reset=this.session.page==='settings'&&m.danger,quiet=!!this.session.profile?.settings.reducedMotion;
    const age=Math.max(0,this.now-this.modalStarted),sc=m.showcase?1:this.popScale(age,quiet);
    this.ctx.save();this.regions=[];this.ctx.fillStyle=reset?'#0C0605C9':'#19130FA0';this.ctx.fillRect(0,0,w,h);
    this.ctx.globalAlpha*=quiet?1:.82+.18*Math.min(1,age/180);
    const previousNight=this.nightPanel;this.nightPanel=false;
    const available=h-this.viewport.top-this.viewport.bottom;
    const honors=m.title==='周结算封赏'&&this.session.profile?.weeklyHonors;
    if(honors){
      const c=this.ctx,ph=Math.min(374,available-16),y=this.viewport.top+(available-ph)/2,small=w<340;
      this.modalMaxScroll=0;
      c.translate(w/2,y+ph/2);c.scale(sc,sc);c.translate(-w/2,-(y+ph/2));
      drawAncientPanel(c,14,y,w-28,ph);
      this.text(m.title,w/2,y+27,20,'#FFE6AC',600,'center',true);
      this.textButton('weekly-rules','?',w-68,y+6,44,44,()=>{
        this.modal={title:'周结算细则',body:weeklyHonorsBody(honors),label:'返回封赏',single:true,run:()=>this.openWeeklyHonors(),dismiss:()=>this.openWeeklyHonors()};
      });
      this.text(m.emphasis!,w/2,y+ph*.22,small?23:30,'#FFD578',700,'center',true);
      this.text(`上周独胜 ${honors.champions} 次 · 周兵法 ${totalPassiveLayers(honors.passiveLevels)} 层折算`,w/2,y+ph*.32,small?12:14,'#ECD6B0',500,'center');
      const best=honors.best;
      this.box(26,y+ph*.39,w-52,ph*.12,'#19120CD9',4,'#835D38');
      this.text(best?`上周最佳：${best.won?'独胜':'第 '+best.rank+' 名'} · ${best.camps} 城 / ${count(best.troops)} 兵`:'上周暂无有效战绩',w/2,y+ph*.45,small?11:14,'#EAD5AE',550,'center');
      this.box(26,y+ph*.54,w-52,ph*.20,'#543415D9',4,'#B38C4B');
      drawStrategyIllustration(c,30,y+ph*.64-20,40,40,honors.starterBonus??'farming',false,false);
      const eligible=!honors.acknowledged&&honors.champions>=STARTER_WINS;
      this.text(honors.starterBonus?'已领 · '+CARDS[honors.starterBonus].name:eligible?'启程新周礼 · 随机获赠 1 层':`上周独胜满 ${STARTER_WINS} 次可领起步礼`,74,y+ph*.60,small?11:14,'#FFE29F',600);
      this.text(eligible?'屯田 / 神速 / 扩军 · 周一 00:00 到期':'军功永久保留 · 点击 ? 查看细则',74,y+ph*.68,small?10:12,'#E1CBA6');
      this.button('modal-cancel','稍后',26,y+ph-59,(w-60)/2,46,()=>{this.modal=null;});
      this.button('modal-confirm',m.label,w/2+4,y+ph-59,(w-60)/2,46,()=>{this.modal=null;m.run();},'primary');
      this.nightPanel=previousNight;c.restore();return;
    }
    let bodySize=15,lineHeight=23,lines=this.lines(m.body,w-88,bodySize,true);
    const showcaseH=m.showcase?(available<430?118:available<500?142:182):0;
    if(166+(m.emphasis?46:0)+showcaseH+lines.length*lineHeight>available-24){bodySize=14;lineHeight=21;lines=this.lines(m.body,w-88,bodySize,true);}
    const emphasisHeight=m.emphasis?46:0,panelH=Math.min(available-24,Math.max(230,166+emphasisHeight+showcaseH+lines.length*lineHeight));
    const y=this.viewport.top+Math.max(12,(available-panelH)/2),buttonY=y+panelH-74;
    this.ctx.translate(w/2,y+panelH/2);this.ctx.scale(sc,sc);this.ctx.translate(-w/2,-(y+panelH/2));
    drawAncientPanel(this.ctx,24,y+4,w-48,panelH-12);
    drawPanelTitle(this.ctx,38,y+20,w-76,44);
    const c=this.ctx;c.save();c.font=`400 21px ${displayFont()}`;c.fillStyle='#F0DDB8';c.textAlign='center';c.textBaseline='middle';c.shadowBlur=0;c.shadowOffsetX=0;c.shadowOffsetY=0;c.fillText(m.title,w/2,y+43,w-92);c.restore();
    const divider=c.createLinearGradient(44,0,w-44,0);divider.addColorStop(0,'#B49A6E00');divider.addColorStop(.5,'#B49A6E30');divider.addColorStop(1,'#B49A6E00');
    c.fillStyle=divider;c.fillRect(44,y+64,w-88,1);
    if(m.showcase){
      const scY=y+74,cx=w/2,cy=scY+showcaseH*.37,color=m.showcase.rarityColor,radius=showcaseH*.29;
      c.save();c.beginPath();c.rect(38,scY-4,w-76,showcaseH-4);c.clip();
      const glow=c.createRadialGradient(cx,cy,0,cx,cy,showcaseH*.62);
      glow.addColorStop(0,'#FFF9A7');glow.addColorStop(.48,'#F7A92E88');glow.addColorStop(1,'#DC6C0000');
      c.fillStyle=glow;c.fillRect(38,scY,w-76,showcaseH);
      c.save();c.translate(cx,cy);c.scale(Math.min(1,(w-76)/290),showcaseH*.39/145);c.rotate(quiet?0:age/3600);
      const ray=c.createRadialGradient(0,0,0,0,0,145);
      ray.addColorStop(0,'#FFF2A8DE');ray.addColorStop(.52,'#FFDC718C');ray.addColorStop(1,'#FFD06600');
      c.fillStyle=ray;
      for(let i=0;i<18;i++){
        c.rotate(Math.PI/9);c.beginPath();c.moveTo(0,0);c.lineTo(-10,-145);c.lineTo(10,-145);c.closePath();c.fill();
      }
      c.restore();
      // Opening shockwave ring
      if(!quiet&&age<420){
        const rt=age/420;c.save();c.strokeStyle=color;c.lineWidth=2.5*(1-rt);c.globalAlpha*=1-rt;
        c.beginPath();c.arc(cx,cy,26+rt*56,0,Math.PI*2);c.stroke();c.restore();
      }
      // Framed large strategy artwork
      c.save();c.shadowColor=color;c.shadowBlur=14;
      this.box(cx-radius,cy-radius,2*radius,2*radius,'#1B110B',8,color);
      c.restore();
      drawStrategyIllustration(c,cx-radius+4,cy-radius+4,2*radius-8,2*radius-8,m.showcase.cardId,false,false);
      // Rarity + tag pill on card corner
      const badgeTxt=m.showcase.tag?`${m.showcase.rarityLabel} · ${m.showcase.tag}`:m.showcase.rarityLabel;
      const bw=Math.min(126,badgeTxt.length*11+16);
      this.box(cx-bw/2,cy+radius-10,bw,20,'#4E1B0FF5',9,color);
      this.text(badgeTxt,cx,cy+radius,12,'#FFF3C4',700,'center');
      const previous=m.showcase.previousStar??m.showcase.star;
      for(let i=1;i<=MAX_STRATEGY_STAR;i++){
        const t=quiet?1:Math.max(0,Math.min(1,(age-230-100*(i-previous-1))/360));
        const fresh=i>previous&&i<=m.showcase.star,lit=i<=previous||fresh&&t>0;
        const size=21+(fresh?10*Math.sin(t*Math.PI):0);
        c.save();
        if(fresh&&lit){c.shadowColor='#FFAE23';c.shadowBlur=10;}
        this.text(lit?'★':'☆',cx+(i-(MAX_STRATEGY_STAR+1)/2)*29,scY+showcaseH-21,size,lit?'#FFDA6E':'#B09675',700,'center');
        c.restore();
      }
      c.restore();
    }
    if(m.emphasis)this.text(m.emphasis,w/2,y+92+showcaseH,Math.min(25,(w-88)/(m.emphasis.length*(m.showcase ? .7 : 1))), m.showcase?'#A4F5BD':'#F1CD7D',600,'center',true);
    const bodyTop=y+74+showcaseH+emphasisHeight,bodyBottom=buttonY-14;
    this.modalMaxScroll=Math.max(0,lines.length*lineHeight-(bodyBottom-bodyTop));this.modalScroll=Math.min(this.modalScroll,this.modalMaxScroll);
    c.fillStyle=UI.panel.recess;c.fillRect(38,bodyTop-4,w-76,bodyBottom-bodyTop+6);
    c.save();c.beginPath();c.rect(40,bodyTop,w-80,bodyBottom-bodyTop);c.clip();
    for(const [i,line]of lines.entries())this.text(line,44,bodyTop+lineHeight/2+i*lineHeight-this.modalScroll,bodySize,'#E4D1AF',400,'left',true);c.restore();
    if(this.modalMaxScroll>0){this.text('上下滑动查看',w/2,buttonY-5,10,'#BFA77C',400,'center');}
    const secondary=m.later?(w-96)*.28:(w-92)/2;
    if(!m.single)this.button('modal-cancel',m.cancelLabel??'取消',40,buttonY,secondary,48,()=>{this.modal=null;if(m.title==='布阵说明')this.showHelp(0);else m.dismiss?.();},'secondary');
    if(m.later)this.button('modal-later','稍后',48+secondary,buttonY,secondary,48,()=>{this.modal=null;m.later?.();},'secondary');
    const confirmX=m.single?40:m.later?56+secondary*2:52+secondary;
    const delay=reset?Math.ceil((3000-this.now+this.modalStarted)/1000):0;
    if(delay>0){
      drawControlFace(c,confirmX,buttonY,w-40-confirmX,48,'quiet',false);
      this.text(`请等待 ${delay} 秒`,(confirmX+w-40)/2,buttonY+24,13,'#C5A38F',600,'center');
    }else this.button('modal-confirm',m.label,confirmX,buttonY,w-40-confirmX,48,()=>{this.modal=null;m.run();},m.danger?'danger':'primary');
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
    let region=[...this.regions].reverse().find(r=>!(this.card&&(r.id.startsWith('ability-')||r.id.startsWith('relay-mark-')))&&regionContains(r,x,y))??null;
    // Irregular random maps can put two cities within a finger's width.
    if(region?.id.startsWith('preview-')){
      let nearest=Infinity;
      for(const r of this.regions){
        if(!r.id.startsWith('preview-')||!regionContains(r,x,y))continue;
        const distance=Math.hypot(x-r.x-r.w/2,y-r.y-r.h/2);
        if(distance<nearest){nearest=distance;region=r;}
      }
    }
    if(this.session.page==='battle'&&this.session.match?.battle.boons?.pending&&!region?.id.startsWith('boon-'))return;
    const shortcut=region?.id.startsWith('ability-')?this.session.match?.battle.camps.find(c=>c.id===region.id.slice(8)):region?.id.startsWith('relay-mark-')?this.session.match?.battle.camps.find(c=>c.id===region.id.slice(11)):null;
    const camp=!this.modal&&this.card!=='recall'&&this.card!=='ambush'&&this.session.page==='battle'?(shortcut??(!region?this.campAt(x,y):null)):null;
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
    g.point={x,y};if(distance({x:g.x,y:g.y},g.point)>=(g.page==='battle'&&g.tapCamp?12:9)){g.drag=true;this.lastCityTap=null;}
    if(g.drag&&(g.region?.id.startsWith('inspect-')||this.helpTab==='guide'&&!this.prepareOptionsOpen&&!this.modal)){
      if(g.axis==='pending')g.axis=Math.abs(x-g.x)>Math.abs(y-g.y)*1.3?'horizontal':'vertical';
      if(g.axis==='horizontal')return;
    }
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
    if(g.drag&&g.source&&(g.region?.id===`ability-${g.source}`||g.region?.id===`relay-mark-${g.source}`))g.region=null;
    if(g.drag&&g.source&&!g.region){
      this.quickCity=false;this.selected=null;this.updateRelayGesture(g);
      const b=this.session.match?.battle;
      if(b&&!g.relayVia&&(!this.card||this.card==='march')&&!battleMap(b).tutorial){
        const hit=this.campAt(x,y);
        if(hit&&hit.owner==='P'&&hit.id!==g.source&&hit.garrison>=2){
          const list=g.chainSources??=[];
          if(!list.includes(hit.id)&&list.length<6)list.push(hit.id);
        }
      }
    }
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
    if(g.axis==='horizontal'&&g.drag&&Math.abs(x-g.x)>=32){
      const step=x<g.x?1:-1;
      if(g.region?.id.startsWith('inspect-')){
        const troops=['infantry','archer','cavalry','guard'] as const;
        const i=troops.findIndex(t=>t===this.showcaseTroop);
        this.showcaseTroop=troops[i<0?step===1?0:3:(i+step+4)%4]!;return;
      }
      if(this.helpTab==='guide'&&!this.prepareOptionsOpen&&!this.modal){
        this.manualChapter=((this.manualChapter+step+3)%3) as ManualChapter;this.manualStarted=this.now;this.scroll=0;return;
      }
    }
    if(g.page==='battle'&&g.drag&&g.region?.id.startsWith('card-')){
      const card=this.card;this.card=null;this.selected=null;
      // An order drag never becomes a troop dispatch and never falls through to UI buttons.
      if(card==='march'){this.notify('先点急行，再从己方营地拖兵出征');return;}
      if(card==='recall'||card==='ambush'){this.commitManeuverAt(card,x,y);return;}
      const blocked=this.regions.some(r=>!r.id.startsWith('ability-')&&!r.id.startsWith('relay-mark-')&&x>=r.x&&x<=r.x+r.w&&y>=r.y&&y<=r.y+r.h);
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
    if(this.modal||this.session.page!=='battle')return;
    if(g.source&&this.session.match?.battle.camps.find(c=>c.id===g.source)?.owner!=='P'){this.cancel();return;}
    if(this.regions.some(r=>!(this.card&&(r.id.startsWith('ability-')||r.id.startsWith('relay-mark-')))&&!(g.drag&&g.source&&(r.id.startsWith('ability-')||r.id.startsWith('relay-mark-')))&&x>=r.x&&x<=r.x+r.w&&y>=r.y&&y<=r.y+r.h)){this.cancel();return;}
    if(g.drag&&this.card&&this.card!=='march'){this.cancel();return;}
    if(g.drag&&!g.source){this.card=null;return;}
    const target=g.drag&&g.source?this.dragTarget(x,y,g.source,g.relayVia):this.campAt(x,y);
    if(g.drag&&g.source){if(target&&target.id!==g.source){
      const march=this.card==='march';this.card=null;this.selected=null;
      const b=this.session.match?.battle;
      void this.session.action({kind:'dispatch',sourceId:g.source,targetId:g.relayVia??target.id,march,...(g.relayVia&&target.id!==g.relayVia?{relayTargetId:target.id}:{})});
      if(b&&!g.relayVia&&g.chainSources?.length){
        let extraCount=0;
        for(const extraId of g.chainSources){
          if(extraId===g.source||extraId===target.id)continue;
          const camp=b.camps.find(c=>c.id===extraId);
          if(camp&&camp.owner==='P'&&camp.garrison>=2&&neighbors(b,extraId).includes(target.id)){
            void this.session.action({kind:'dispatch',sourceId:extraId,targetId:target.id,march:false});
            extraCount++;
          }
        }
        if(extraCount>0)this.notify(`✦ ${1+extraCount} 城协同出征！`);
      }
    }else this.card=null;return;}
    if(this.card){
      const card=this.card;this.card=null;this.selected=null;
      if(card!=='march'&&target)this.commitCard(card,target);
      return;
    }
    if(!target||target.id!==g.tapCamp){this.lastCityTap=null;this.quickCity=false;this.selected=null;this.card=null;return;}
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
