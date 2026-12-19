import {recordConquest,restoreConquest,type Conquest} from './conquest.ts';
import {betterScore,grantBasePassive,makeWeeklyHonors,recordWeekBest,type WeeklyHonors,type WeekBest} from './weekly-honors.ts';
import { CURRENT_RULES, FORTIFICATION_MAX_LAYERS, belowRewardCap, emptyPassives, fortifiedUpgrade, MANEUVER_UNLOCKS, MILESTONE, ENGAGEMENT_V1, RANKED_PASSIVES, RANK_MERIT, isRankedPassive, spoilsRefundMs } from './config.ts';
import { ALL_ACTIVE_IDS, SELECTABLE_ACTIVE_IDS, TACTICS } from './tactics.ts';
import {campaignFromBattle,encodeCampaign,parseCampaign,scoreOf} from './campaign.ts';
import {DAILY_FIRST_WIN_MERIT} from './daily.ts';
import {selectHighlight,type BattleReview,type BattleHighlight,type HighlightId} from './battle-review.ts';
export {HIGHLIGHTS,type HighlightId} from './battle-review.ts';
import {participationMinimumMs,type MatchDuration} from './pace.ts';
import {BANNERS,defaultCosmetics,knownWins,SKINS,syncCosmetics,syncResultUnlocks,type BannerId,type Cosmetics,type TitleId,type SkinId} from './cosmetics.ts';
import type { ActiveCardId, Battle, BattleResult, CardId, MapId, TopologyTemplate, BasePassiveId, PassiveCardId, PassiveLevels } from './types.ts';

export const PASSIVE_IDS: BasePassiveId[] = ['farming','logistics','fortification'];
export const ALL_PASSIVE_IDS: PassiveCardId[] = [...PASSIVE_IDS,...RANKED_PASSIVES];
export const CARD_IDS: CardId[] = [...PASSIVE_IDS];
const tierTwo=fortifiedUpgrade(CURRENT_RULES,1),tierThree=fortifiedUpgrade(CURRENT_RULES,2);
export const CARDS: Record<CardId,{ name:string; short:string; kind:'active'|'passive'; lesson:MapId; description:string }> = {
  recall:{name:'鸣金收兵',short:'收兵',kind:'active',lesson:'L01',description:TACTICS.recall.description},
  ambush:{name:'伏兵截道',short:'伏兵',kind:'active',lesson:'L01',description:TACTICS.ambush.description},
  barrage:{name:'万箭齐发',short:'箭雨',kind:'active',lesson:'L01',description:TACTICS.barrage.description},
  rampart:{name:'铁壁固守',short:'铁壁',kind:'active',lesson:'L01',description:TACTICS.rampart.description},
  mobilize:{name:'鸣鼓征兵',short:'征兵',kind:'active',lesson:'L01',description:TACTICS.mobilize.description},
  march:{name:'急行强袭',short:'急行',kind:'active',lesson:'L03',description:TACTICS.march.description},
  supply:{name:'奇兵驰援',short:'驰援',kind:'active',lesson:'L01',description:TACTICS.supply.description},
  feint:{name:'火烧连营',short:'火攻',kind:'active',lesson:'L02',description:TACTICS.feint.description},
  farming:{name:'屯田积谷',short:'屯田',kind:'passive',lesson:'L01',description:`本周所有城池产兵更快。满 ${MILESTONE.layers} 层后，新对局夺城时最多补 ${MILESTONE.captureTroops} 兵。空位不足时，只补到满营。`},
  logistics:{name:'兵贵神速',short:'神速',kind:'passive',lesson:'L01',description:`本周新出征的部队行军更快。满 ${MILESTONE.layers} 层后，普通行军加成再提高 ${MILESTONE.ordinarySpeedPoints} 个百分点。普通移速上限升至 ${MILESTONE.speedLimit}。急行只享受基础加成。`},
  fortification:{name:'扩军屯兵',short:'扩军',kind:'passive',lesson:'L01',description:`提高己城容量，本周最多 ${FORTIFICATION_MAX_LAYERS} 层。满层后退出本周奖池。满 ${MILESTONE.layers} 层后，升级所需驻军减少。升二级和三级分别需要 ${tierTwo.threshold} 和 ${tierThree.threshold} 兵。升级仍分别消耗 ${tierTwo.cost} 和 ${tierThree.cost} 兵。`},
  stratagem:{name:'奇谋百出',short:'奇谋',kind:'passive',lesson:'L01',description:`缩短所有主动策略的冷却。满 ${MILESTONE.layers} 层后，夺城时每张策略的冷却各减 ${(ENGAGEMENT_V1.captureCooldownMs+MILESTONE.extraCaptureMs)/1000} 秒。含原有的 ${ENGAGEMENT_V1.captureCooldownMs/1000} 秒，最低减至零。占领中立城也生效。`},
  bulwark:{name:'固若金汤',short:'金汤',kind:'passive',lesson:'L01',description:`己城驻军减伤，可与其他防护叠加。无法抵挡箭雨和火攻灼烧。满 ${MILESTONE.layers} 层后，失守时反震攻方残兵。最多再损失 ${MILESTONE.backlash} 兵，保留最后一兵。`},
  spoils:{name:'以战养战',short:'养战',kind:'passive',lesson:'L01',description:`夺取敌城后，先结算通用夺城奖励。剩余冷却最短的一张策略再减时。已就绪的跳过，并列时优先靠前的槽位。首层减 ${spoilsRefundMs(1)/1000} 秒，第二层减 ${spoilsRefundMs(2)/1000} 秒，满 ${MILESTONE.layers} 层减 ${MILESTONE.shortestOrderMs/1000} 秒，最低减至零。每层还提升弓兵齐射伤害，不影响万箭齐发。`},
};
export function unlockedCards(lessons:MapId[]):CardId[]{
  return CARD_IDS.filter(id=>lessons.includes(CARDS[id].lesson));
}
/** Permanent unlocks use the career high and archived plus current formal wins. */
export function syncManeuverUnlocks(p:Profile,result?:Settlement):boolean{
  let changed=false;
  for(const rule of MANEUVER_UNLOCKS){
    if(p.unlockedActiveManeuvers.includes(rule.id))continue;
    const earned='wins' in rule?knownWins(p)>=rule.wins:p.formalCompleted>=rule.completed;
    if(p.highestRankPoints<rule.merit&&!earned)continue;
    p.unlockedActiveManeuvers.push(rule.id);
    if(result)(result.newManeuvers??=[]).push(rule.id);
    changed=true;
  }
  return changed;
}
export function syncUnlocks(p:Profile,result?:Settlement):boolean{
  const ids=unlockedCards(p.tutorialFirstWins);
  const changed=ids.length!==p.unlockedCardIds.length;
  if(changed){
    p.unlockedCardIds=ids;
    for(const id of PASSIVE_IDS)if(ids.includes(id)&&!p.unlockedPassives.includes(id))p.unlockedPassives.push(id);
  }
  const gained=syncManeuverUnlocks(p,result);
  return syncRankUnlocks(p)||gained||changed;
}
function syncRankUnlocks(p:Profile):boolean{
  if(!p.tutorialFirstWins.includes('L01'))return false;
  let changed=false;
  for(const id of RANKED_PASSIVES){
    if(p.rankPoints<RANK_MERIT[id]||p.unlockedPassives.includes(id))continue;
    p.unlockedPassives.push(id);changed=true;
  }
  return changed;
}
export function cardUnlocked(p:Profile,id:CardId):boolean{
  if(CARDS[id].kind==='active')return p.unlockedActiveManeuvers.includes(id as ActiveCardId);
  return isRankedPassive(id)?p.unlockedPassives.includes(id):p.unlockedCardIds.includes(id);
}
export function passiveLevel(p:Profile,id:PassiveCardId):number{
  return isRankedPassive(id)?p.extraPassiveLevels[id]??0:p.passiveLevels[id];
}
export interface Choice {
  choiceId:string; matchId:string; kind:'passive'; grantQuantity:1; candidateIds:PassiveCardId[]; unlockSnapshot:PassiveCardId[];
  refreshed?:true;
  weekId:string; state:'pending'|'claimed'|'abandoned'|'expired'; selected:PassiveCardId|null;
}
export interface Match {
  firstRandom?:true;
  review?:BattleReview;
  challengeCode?:string;
  battle:Battle; modeId:'arena-four'|'tutorial'; realStartedAt:number; startWeekId:string; rankedCommitment:boolean;
}
export interface Settlement {
  openedStage?:Exclude<TopologyTemplate,'radial'>;
  firstDrill?:true;
  daily?:{date:string;merit:number};
  durationMs?:MatchDuration;
  highlight?:BattleHighlight;
  firstRandomMerit?:number;
  newManeuvers?:ActiveCardId[];
  newCosmetics?:(TitleId|SkinId)[];
  newBanners?:BannerId[];
  bonusMerit?:number;
  review?:BattleReview & {strategyStats:NonNullable<Battle['strategyStats']>};
  campaignCode?:string;
  challengeCode?:string;
  matchId:string; mapId:MapId; modeId:Match['modeId']; settledAt:number; settlementWeek:string; settlementKind:'natural'|'forfeit'|'technical_void';
  result:BattleResult|null; qualified:boolean; rankDeltaRequested:number; rankDeltaApplied:number; rankPointsBefore:number; rankPointsAfter:number;
  highestRankPointsAfter:number; winsBefore:number; winsAfter:number; formalCompletedBefore:number; formalCompletedAfter:number;
  fixedChoices:PassiveCardId[]; resultAcknowledged:boolean;
  playerDispatched:boolean;
}
export interface WeeklyRecord {
  archivedWeeks:number; totalWins:number; bestWins:number; lastWeekId:string; lastWeekWins:number;
}
export const TUTORIAL_LESSONS=['L01','L02','L03','L04'] as const;
export const DRILL_MERIT=15;
export type TutorialLessonId=typeof TUTORIAL_LESSONS[number];
export interface ManeuverMastery {uses:number;qualifiedTriggers:number;masteryMark:boolean}
export interface ProgressFields {
  conquest?:Conquest;
  unlockedActiveManeuvers:ActiveCardId[];
  maneuverMastery:Record<ActiveCardId,ManeuverMastery>;
  unlockedPassives:string[];
  /** Rank-gated layers and reserved IDs, separate from the original banner counters. */
  extraPassiveLevels:Record<string,number>;
  lastHighlightAt?:Partial<Record<HighlightId,number>>;
  comboCounts?:Partial<Record<import("./strategy-combos.ts").ComboId,number>>;
  highlightCounts:Record<HighlightId,number>;
  firstHighlightAt?:Partial<Record<HighlightId,number>>;
  medals:HighlightId[];
  dailyChallenge:{date:string;best:WeekBest}|null;
  weeklyStarterBonusClaimed:boolean;
  tutorialLessons:TutorialLessonId[];
  claimedRankLevels?:number[];
  strategyShards?:number;
  strategyStars?:Partial<Record<ActiveCardId,number>>;
  freeDrawDate?:string;
  trialStrategy?:ActiveCardId|null;
}
interface BaseProfile {
  firstRandomUsedOn?:string;
  cosmetics:Cosmetics;
  generation:string; nextMatchSequence:number; rankPoints:number; highestRankPoints:number; tutorialFirstWins:MapId[]; unlockedCardIds:CardId[];
  firstDragCompleted:boolean; formalCompleted:number; weekId:string; passiveLevels:PassiveLevels; qualifiedArenaWins:number;
  maxObservedWeek:string; maxObservedTime:number; activeMatch:Match|null; latestResult:Settlement|null; choice:Choice|null;
  settings:{sound:boolean;music:boolean;vibration:boolean;reducedMotion:boolean;doubleUpgrade?:boolean;slowAim?:boolean;compactDamage?:boolean};
  strategyLoadout?:ActiveCardId[];
  manualLoadout?:ActiveCardId[];
  weeklyRecord?:WeeklyRecord;
  weekBest?:WeekBest;
  weeklyHonors?:WeeklyHonors;
  leaderboard:{optedIn:boolean;pendingWins:number|null;syncStatus:'off'|'pending'|'synced'|'error';lastSuccessAt:number|null};
}
export interface Profile extends BaseProfile,ProgressFields {}

function initialProgress(active:ActiveCardId[],lessons:MapId[]):ProgressFields {
  return {
    conquest:{inherited:1,best:{}},unlockedActiveManeuvers:[...active],
    maneuverMastery:Object.fromEntries(SELECTABLE_ACTIVE_IDS.map(id=>[id,{uses:0,qualifiedTriggers:0,masteryMark:false}])) as ProgressFields['maneuverMastery'],
    unlockedPassives:PASSIVE_IDS.filter(id=>lessons.includes(CARDS[id].lesson)),extraPassiveLevels:{},
    highlightCounts:{diversion:0,sharpshooter:0,ironWall:0,sweep:0,reversal:0,tiebreak:0},medals:[],
    dailyChallenge:null,weeklyStarterBonusClaimed:false,
    tutorialLessons:TUTORIAL_LESSONS.filter(id=>lessons.includes(id)),
  };
}

function beijingTime(now:number):Date {
  if(!Number.isSafeInteger(now)||now<0)throw new RangeError('Invalid wall time');
  return new Date(now+8*3600000);
}
export function beijingDateAt(now:number):string {return beijingTime(now).toISOString().slice(0,10);}
export function weekIdAt(now:number):string {
  const d=beijingTime(now);d.setUTCHours(0,0,0,0);d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7);
  return d.toISOString().slice(0,10);
}
export function nextWeekAt(weekId:string):number { return Date.parse(`${weekId}T00:00:00+08:00`)+7*86400000; }
export function freshProfile(now:number,generation:string):Profile {
  const weekId=weekIdAt(now);
  return {...initialProgress(ALL_ACTIVE_IDS,[]),generation,nextMatchSequence:1,rankPoints:0,highestRankPoints:0,tutorialFirstWins:[],unlockedCardIds:[],firstDragCompleted:false,formalCompleted:0,
    weekId,passiveLevels:emptyPassives(),qualifiedArenaWins:0,maxObservedWeek:weekId,maxObservedTime:now,
    activeMatch:null,latestResult:null,choice:null,cosmetics:defaultCosmetics(),settings:{sound:true,music:true,vibration:false,reducedMotion:false},
    leaderboard:{optedIn:false,pendingWins:null,syncStatus:'off',lastSuccessAt:null}};
}
export function observeTime(p:Profile,now:number):'same'|'changed'|'backward' {
  const week=weekIdAt(now);
  if(week<p.maxObservedWeek)return 'backward';
  p.maxObservedTime=Math.max(p.maxObservedTime,now);p.maxObservedWeek=week;
  if(p.dailyChallenge&&p.dailyChallenge.date<beijingDateAt(p.maxObservedTime))p.dailyChallenge=null;
  if(week===p.weekId)return 'same';
  const previous=p.weeklyRecord,honors=makeWeeklyHonors(p);
  syncCosmetics(p);
  p.weeklyRecord={archivedWeeks:increment(previous?.archivedWeeks??0),totalWins:increment(previous?.totalWins??0,p.qualifiedArenaWins),
    bestWins:Math.max(previous?.bestWins??0,p.qualifiedArenaWins),lastWeekId:p.weekId,lastWeekWins:p.qualifiedArenaWins};
  p.weeklyHonors=honors;p.rankPoints=honors.meritAfter;p.highestRankPoints=Math.max(p.highestRankPoints,p.rankPoints);delete p.weekBest;
  p.weekId=week;p.passiveLevels=emptyPassives();p.qualifiedArenaWins=0;
  for(const id of Object.keys(p.extraPassiveLevels))p.extraPassiveLevels[id]=0;
  p.weeklyStarterBonusClaimed=false;
  if(p.choice?.state==='pending')p.choice.state='expired';
  p.leaderboard.pendingWins=p.leaderboard.optedIn?0:null;p.leaderboard.syncStatus=p.leaderboard.optedIn?'pending':'off';
  syncRankUnlocks(p);syncCosmetics(p);
  syncManeuverUnlocks(p);
  return 'changed';
}
export function lessonOpen(p:Profile,id:MapId):boolean {
  const index=TUTORIAL_LESSONS.findIndex(key=>key===id);
  return index===0||index>0&&p.tutorialFirstWins.includes(TUTORIAL_LESSONS[index-1]!);
}
export function lessonWon(p:Profile,id:MapId):boolean{
  return p.tutorialFirstWins.includes(id);
}
function increment(n:number,amount=1):number {
  if(!Number.isSafeInteger(n+amount))throw new RangeError('记录数值超出安全范围，请恢复存档');
  return n+amount;
}
function randomIndex(size:number,random:()=>number):number{
  const r=random();
  if(!Number.isFinite(r)||r<0||r>=1)throw new RangeError('Invalid random sample');
  return Math.floor(r*size);
}
function sample<T>(source:T[],count:number,random:()=>number):T[] {
  const pool=[...source],out:T[]=[];
  while(out.length<count&&pool.length)out.push(pool.splice(randomIndex(pool.length,random),1)[0]!);
  return out;
}
function passiveCandidates(ids:CardId[],levels:PassiveLevels):PassiveCardId[]{
  return ALL_PASSIVE_IDS.filter(id=>ids.includes(id)&&belowRewardCap(id,levels));
}
export function canRefreshChoice(c:Choice|null,levels:PassiveLevels):c is Choice{
  if(!c||c.state!=='pending'||c.refreshed||![2,3].includes(c.candidateIds.length)||!c.candidateIds.every(id=>ALL_PASSIVE_IDS.includes(id)))return false;
  // A saved offer can contain a card that has since reached its cap.
  const pool=passiveCandidates(c.unlockSnapshot,levels);
  return pool.length>=c.candidateIds.length&&pool.some(id=>!c.candidateIds.includes(id));
}
export function refreshChoice(p:Profile,choiceId:string,random:()=>number):boolean{
  const c=p.choice,r=p.latestResult;
  if(!canRefreshChoice(c,p.passiveLevels)||c.choiceId!==choiceId||c.weekId!==p.weekId||p.activeMatch||r?.matchId!==c.matchId)return false;
  const pool=passiveCandidates(c.unlockSnapshot,p.passiveLevels),size=c.candidateIds.length;
  const next=sample(pool,size,random);
  // A refresh must reveal at least one different card, even with a constant RNG.
  if(next.every(id=>c.candidateIds.includes(id))){
    const replacement=sample(pool.filter(id=>!c.candidateIds.includes(id)),1,random)[0]!;
    next[randomIndex(size,random)]=replacement;
  }
  c.candidateIds=next;c.refreshed=true;r.fixedChoices=[...next];
  return true;
}
export const FIRST_RANDOM_MERIT=5;
export function firstRandomAward(pointsBefore:number,base:number):number{
  return Math.min(FIRST_RANDOM_MERIT,Math.max(0,Number.MAX_SAFE_INTEGER-pointsBefore-base));
}
export function dailyFirstWinAward(pointsBefore:number,base:number):number{
  return Math.min(DAILY_FIRST_WIN_MERIT,Math.max(0,Number.MAX_SAFE_INTEGER-pointsBefore-base));
}
export const COMBO_BONUS_MERIT = 5;
export const TIERED_MERIT = { champion:30, tied:20, second:15, third:8, fourth:5, minimumMs:participationMinimumMs() } as const;
/** Participation rewards use simulation time; background and paused time never qualify. */
export function tieredMerit(result:BattleResult|null,champion:boolean,participated:boolean,durationMs?:MatchDuration,uniqueCombos=0):number {
  if(!result||!participated||!Number.isSafeInteger(result.atMs)||result.atMs<0)return 0;
  const comboExtra=Math.min(3,Math.max(0,uniqueCombos))*COMBO_BONUS_MERIT;
  if(champion)return TIERED_MERIT.champion+comboExtra;
  if(result.atMs<participationMinimumMs(durationMs))return 0;
  if(result.playerRank===1&&result.independentWinner===null)return TIERED_MERIT.tied+comboExtra;
  const rank=result.playerRank===2?TIERED_MERIT.second:result.playerRank===3?TIERED_MERIT.third:TIERED_MERIT.fourth;
  return rank+comboExtra;
}

export function settleMatch(p:Profile,matchId:string,now:number,kind:Settlement['settlementKind'],random:()=>number):Settlement {
  if(p.latestResult?.matchId===matchId)return p.latestResult;
  const match=p.activeMatch;
  if(!match||match.battle.id!==matchId)throw new Error('对局已变化');
  if(observeTime(p,now)==='backward')throw new Error('设备时间早于已记录周，请校准时间');
  const b=match.battle;
  if(b.result)kind='natural';
  if(kind==='natural'&&!b.result)throw new Error('对局尚未结束');
  syncCosmetics(p);
  syncUnlocks(p);
  const formal=match.modeId==='arena-four'&&match.rankedCommitment;
  const qualified=formal&&kind==='natural'&&b.result?.independentWinner==='P'&&b.hasPlayerDispatch;
  const lessonVictory=match.modeId==='tutorial'&&kind==='natural'&&b.result?.independentWinner==='P';
  const firstDrill=lessonVictory&&b.mapId==='L04'&&lessonOpen(p,b.mapId)&&!lessonWon(p,b.mapId);
  const uniqueCombos=formal&&kind==='natural'?(match.review?.combos?.length??0):0;
  const delta=firstDrill?Math.min(DRILL_MERIT,Number.MAX_SAFE_INTEGER-p.rankPoints):
    formal&&kind==='natural'?tieredMerit(b.result,qualified,b.hasPlayerDispatch,b.pace?.durationMs,uniqueCombos):0;
  const tiedReward=formal&&kind==='natural'&&b.result?.playerRank===1&&b.result.independentWinner===null&&b.hasPlayerDispatch&&b.result.atMs>=participationMinimumMs(b.pace?.durationMs);
  const daily=b.dailyAffix!==undefined?{date:beijingDateAt(match.realStartedAt),merit:0}:undefined;
  const firstRandomMerit=!daily&&match.firstRandom&&formal&&kind==='natural'&&b.hasPlayerDispatch&&
    !match.challengeCode&&b.topology?.version===5&&p.firstRandomUsedOn===beijingDateAt(match.realStartedAt)
    ?firstRandomAward(p.rankPoints,delta):0;
  let dailyBest:Profile['dailyChallenge']=null;
  if(daily&&daily.date===beijingDateAt(now)&&daily.date===beijingDateAt(p.maxObservedTime)&&
    formal&&kind==='natural'&&b.hasPlayerDispatch&&b.result){
    const next=scoreOf(b.result),previous=p.dailyChallenge?.date===daily.date?p.dailyChallenge.best:undefined;
    if(!next)throw new Error('每日一图缺少玩家战绩');
    // An outright victory always outranks a tie, so the best score also records the first win.
    if(qualified&&!previous?.won)daily.merit=dailyFirstWinAward(p.rankPoints,delta);
    if(betterScore(next,previous,true))dailyBest={date:daily.date,best:next};
  }
  const merit=daily?Math.min(delta,Number.MAX_SAFE_INTEGER-p.rankPoints)+daily.merit:delta+firstRandomMerit;
  const points=increment(p.rankPoints,merit);
  // Include promotions earned by this result. A pending draw keeps its own frozen pool.
  const snapshot=passiveCandidates(p.unlockedCardIds,p.passiveLevels);
  if(p.tutorialFirstWins.includes('L01')){
    for(const id of RANKED_PASSIVES)if(points>=RANK_MERIT[id]||cardUnlocked(p,id))snapshot.push(id);
  }
  const candidates=qualified||tiedReward?sample(snapshot,tiedReward?2:3,random):[];
  const completion=formal&&kind==='natural'&&b.hasPlayerDispatch?increment(p.formalCompleted):p.formalCompleted;
  const wins=qualified?increment(p.qualifiedArenaWins):p.qualifiedArenaWins;
  const result:Settlement={matchId,mapId:b.mapId,modeId:match.modeId,settledAt:now,settlementWeek:p.weekId,settlementKind:kind,result:b.result,
    qualified,rankDeltaRequested:merit,rankDeltaApplied:points-p.rankPoints,rankPointsBefore:p.rankPoints,rankPointsAfter:points,highestRankPointsAfter:Math.max(p.highestRankPoints,points),
    winsBefore:p.qualifiedArenaWins,winsAfter:wins,formalCompletedBefore:p.formalCompleted,formalCompletedAfter:completion,playerDispatched:b.hasPlayerDispatch,fixedChoices:candidates,resultAcknowledged:kind!=='natural'};
  restoreConquest(p);
  const opened=recordConquest(p);
  if(opened)result.openedStage=opened;
  if(firstDrill)result.firstDrill=true;
  if(daily)result.daily=daily;
  if(formal&&b.pace)result.durationMs=b.pace.durationMs;
  if(formal){
    if(!match.review||!b.strategyStats)throw new Error('正式局战报记录不完整');
    result.review={...match.review,kinds:[...match.review.kinds],strategyStats:{...b.strategyStats}};
  }
  if(formal&&kind==='natural'&&b.result){
    const shardGain=qualified?15:b.result.playerRank<=2?10:6;
    p.strategyShards=Math.min(Number.MAX_SAFE_INTEGER,(p.strategyShards??0)+shardGain);
    if(p.trialStrategy)p.trialStrategy=null;
    for(const combo of match.review?.combos??[]){
      const counts=p.comboCounts??={};
      counts[combo.id]=Math.min(Number.MAX_SAFE_INTEGER,(counts[combo.id]??0)+(combo.count??1));
    }
    const highlight=selectHighlight(b.result,b.highlights,result.review!.reversed);
    if(highlight){
      result.highlight=highlight;
      (p.lastHighlightAt??={})[highlight.id]=result.settledAt;
      // An existing medal without a date has no recoverable first settlement.
      if(p.highlightCounts[highlight.id]===0&&!p.medals.includes(highlight.id)){
        (p.firstHighlightAt??={})[highlight.id]=result.settledAt;
      }
      p.highlightCounts[highlight.id]=Math.min(Number.MAX_SAFE_INTEGER,p.highlightCounts[highlight.id]+1);
      if(!p.medals.includes(highlight.id))p.medals.push(highlight.id);
    }
  }
  if(firstRandomMerit)result.firstRandomMerit=firstRandomMerit;
  const campaign=campaignFromBattle(b,parseCampaign(match.challengeCode)?.fair);if(campaign&&b.result)result.campaignCode=encodeCampaign(campaign);
  if(match.challengeCode&&campaign&&b.result)result.challengeCode=match.challengeCode;
  if(lessonVictory){
    if(!p.tutorialFirstWins.includes(b.mapId)){
      p.tutorialFirstWins.push(b.mapId);
      p.tutorialLessons=TUTORIAL_LESSONS.filter(id=>lessonWon(p,id));
    }
    syncUnlocks(p);
  }
  if(candidates.length)p.choice={choiceId:`${matchId}:choice`,matchId,kind:'passive',grantQuantity:1,candidateIds:candidates,unlockSnapshot:snapshot,weekId:p.weekId,state:'pending',selected:null};
  p.rankPoints=points;p.highestRankPoints=result.highestRankPointsAfter;p.formalCompleted=completion;p.qualifiedArenaWins=wins;
  syncRankUnlocks(p);
  if(qualified&&p.leaderboard.optedIn){p.leaderboard.pendingWins=wins;p.leaderboard.syncStatus='pending';}
  if(!campaign?.fair&&formal&&kind==='natural'&&b.hasPlayerDispatch&&b.result)recordWeekBest(p,b.result);
  if(dailyBest)p.dailyChallenge=dailyBest;
  p.latestResult=result;p.activeMatch=null;
  if(kind==='natural'&&(formal||firstDrill))syncManeuverUnlocks(p,result);
  if(kind==='natural'&&b.maneuverUses){
    for(const id of SELECTABLE_ACTIVE_IDS){
      const count=b.maneuverUses[id];
      if(count)p.maneuverMastery[id].uses=Math.min(Number.MAX_SAFE_INTEGER,p.maneuverMastery[id].uses+count);
    }
  }
  syncResultUnlocks(p,result);
  return result;
}
export function claimChoice(p:Profile,id:string,cardId:CardId,now:number):boolean {
  if(observeTime(p,now)==='backward')throw new Error('请先校准设备时间');
  const c=p.choice;
  if(!c||c.choiceId!==id||c.state!=='pending'||c.weekId!==p.weekId||CARDS[cardId]?.kind!=='passive'||!c.candidateIds.includes(cardId as PassiveCardId))return false;
  if(isRankedPassive(cardId)){
    if(!cardUnlocked(p,cardId))return false;
    p.extraPassiveLevels[cardId]=increment(passiveLevel(p,cardId));
  }else if(!grantBasePassive(p,cardId as BasePassiveId))return false;
  c.selected=cardId as PassiveCardId;c.state='claimed';if(p.latestResult?.matchId===c.matchId)p.latestResult.resultAcknowledged=true;
  return true;
}
export const COMMANDER_LEVELS=[
  {level:1,name:'新卒',points:0},
  {level:2,name:'伍长',points:30},
  {level:3,name:'军司马',points:70},
  {level:4,name:'都尉',points:120},
  {level:5,name:'校尉',points:180},
  {level:6,name:'中郎将',points:260},
  {level:7,name:'偏将军',points:360},
  {level:8,name:'车骑将军',points:480},
  {level:9,name:'骠骑将军',points:620},
  {level:10,name:'镇国大将军',points:800},
] as const;
export function commanderProgress(points:number){
  let idx=0;
  for(let i=COMMANDER_LEVELS.length-1;i>=0;i--)if(points>=COMMANDER_LEVELS[i]!.points){idx=i;break;}
  const current=COMMANDER_LEVELS[idx]!,next=COMMANDER_LEVELS[idx+1]??null;
  const span=next?next.points-current.points:1;
  const earned=next?points-current.points:span;
  const remaining=next?Math.max(0,next.points-points):0;
  const nextSkin=SKINS.find(s=>s.merit>points)??null;
  const nextBanner=BANNERS.find(b=>b.merit>points)??null;
  return {level:current.level,maxLevel:COMMANDER_LEVELS.length,name:current.name,nextName:next?.name??null,earned,needed:span,progress:next?Math.min(1,earned/span):1,remaining,nextSkin,nextBanner};
}
export const MERIT_PER_LEVEL=30;
const LEVELS_PER_RANK=5;
export const RANKS=['新卒','军司马','都尉','校尉','中郎将','偏将军','车骑将军','骠骑将军','大将军'].map((name,index)=>({
  name,points:index===0?0:(1+(index-1)*LEVELS_PER_RANK)*MERIT_PER_LEVEL,
}));
export function rankProgress(points:number){
  const level=Math.floor(points/MERIT_PER_LEVEL);
  const tier=Math.min(RANKS.length-1,Math.ceil(level/LEVELS_PER_RANK));
  const current=RANKS[tier]!,next=RANKS[tier+1];
  const grade=level===0?0:level-current.points/MERIT_PER_LEVEL+1;
  const earned=points%MERIT_PER_LEVEL,remaining=MERIT_PER_LEVEL-earned;
  return {level,tier,current,next,grade,earned,remaining:remaining<=Number.MAX_SAFE_INTEGER-points?remaining:null};
}
export function rankName(points:number):string {
  const cp=commanderProgress(points);
  return `Lv.${cp.level} ${cp.name}`;
}
