import {conquestProgress,fixedTemplate,lockReason,reportStage,restoreConquest,stageDestination} from '../core/conquest.ts';
import {BOON_BY_ID,resolvePendingBoon,type BoonId} from '../core/boons.ts';
import {claimableRankLevels,rankMilestone} from '../core/rank-road.ts';
import {CHEST_DRAW_COST,MAX_STRATEGY_STAR,rollStrategyChest} from '../core/strategy-growth.ts';
import {observeFinale} from './finale-review.ts';
import {acknowledgeHonors} from '../core/weekly-honors.ts';
import { AIM_SPEED_PERCENT, DEFAULT_MATCH_DURATION, type MatchDuration } from '../core/pace.ts';
import { DAILY_DIFFICULTY, DAILY_DURATION, dailyChallenge, type DailyAffix } from '../core/daily.ts';
import {fairInvitation,campaignFromBattle,encodeCampaign,parseCampaign,parseInvitation,sameCampaign,type Campaign} from '../core/campaign.ts';
import {newBattleReview,observeReview} from '../core/battle-review.ts';
import {BANNERS,bannerOpen,syncResultUnlocks,type BannerId,bonusAvailable,syncCosmetics,type TitleId,type SkinId} from '../core/cosmetics.ts';
import type {AdService,AdPlacement} from '../platform/ads.ts';
import {localLeaderboard,type LeaderboardProvider} from '../platform/leaderboard.ts';
import { AI_DIFFICULTIES, type AiDifficulty } from '../core/ai-config.ts';
import { strategyLoadoutOf, validStrategyLoadout } from '../core/tactics.ts';
import type { ActiveCardId } from '../core/types.ts';
import {CHIBI} from '../core/chibi.ts';
import { GUANDU, HULAO, copyTopology, randomTopology, generateTopology, isPreset, PRESET_SEEDS, PRESET_TOPOLOGY, sameTopology, TEMPLATE_MAPS } from '../core/topology.ts';
import { advanceSimulation } from '../core/ai.ts';
import { applyBattleAction, createBattle, factionOf } from '../core/battle.ts';
import { battleMap, MAPS } from '../core/maps.ts';
import { BASE_ACTIVE_IDS, emptyPassives, weeklyPassives } from '../core/config.ts';
import { CARDS, canRefreshChoice, refreshChoice, passiveLevel, claimChoice, syncManeuverUnlocks, syncUnlocks, freshProfile, lessonOpen, observeTime, settleMatch, weekIdAt } from '../core/progress.ts';
import { beijingDateAt, nextWeekAt, type Match, type Profile } from '../core/progress.ts';
import type { Battle, BattleAction, BattleEvent, CardId, MapId, PassiveCardId, TopologySpec, TopologyTemplate } from '../core/types.ts';
import { RecoveryError, SaveStore } from './storage.ts';
import type { Envelope, StoragePort } from './storage.ts';

export type Page='loading'|'home'|'battle'|'pause'|'result'|'atlas'|'prepare'|'library'|'ranks'|'settings'|'recovery';
export type PlayerAction=BattleAction extends infer A ? A extends BattleAction ? Omit<A,'sequence'|'faction'> : never : never;
export type SessionPresentation={kind:'passive-start';matchId:string}|{kind:'passive-claim';choiceId:string;cardId:PassiveCardId;before:number;after:number};
export interface SessionOptions {storage:StoragePort;now:()=>number;random:()=>number;notify:(message:string)=>void;events:(events:BattleEvent[])=>void;present?:(event:SessionPresentation)=>void;ads?:AdService;rewardsEnabled?:boolean;boonsEnabled?:boolean;leaderboard?:LeaderboardProvider}
class ActionRejected extends Error {}
export class GameSession {
  profile:Profile|null=null;
  page:Page='loading';
  private regularMode:'preset'|'random'='preset';
  private regularDifficulty:AiDifficulty='beginner';
  private regularDuration:MatchDuration=DEFAULT_MATCH_DURATION;
  private dailySelected=false;
  get mapMode(){return this.dailySelected?'daily':this.regularMode;}
  get aiDifficulty(){return this.dailySelected?DAILY_DIFFICULTY:this.challenge?.difficulty??this.profile?.activeMatch?.battle.ai?.difficulty??this.regularDifficulty;}
  get matchDuration(){return this.dailySelected?DAILY_DURATION:this.challenge?.durationMs??this.profile?.activeMatch?.battle.pace?.durationMs??this.regularDuration;}
  challenge:Campaign|null=null;
  deferredChallenge:string|null=null;
  challengeInvitation:string|null=null;
  private invitedDay?:string;
  private expiredInvitation(code:string):boolean{
    if(this.deferredChallenge===code)this.deferredChallenge=null;
    if(this.challengeInvitation===code)this.challengeInvitation=null;
    this.options.notify('每日邀请仅限北京时间当天，请重新邀战');
    return false;
  }
  receiveChallenge(input:unknown):boolean{
    const campaign=parseInvitation(input);if(!campaign){this.options.notify('好友战役令无效，请好友重新分享');return false;}
    if('date' in campaign&&campaign.date!==this.today)return this.expiredInvitation(campaign.code);
    const code='date' in campaign?campaign.code:encodeCampaign(campaign);
    const activeCode=this.profile?.activeMatch?.challengeCode;
    if(code===this.challengeInvitation||code===activeCode||activeCode&&!('date' in campaign)&&activeCode===encodeCampaign(fairInvitation(campaign)))return false;
    this.challengeInvitation=code;
    // Keep an earlier saved invite until the player accepts or saves this one.
    this.deferredChallenge??=code;
    return true;
  }
  cancelChallenge(code?:string):void{
    if(code&&code!==this.challengeInvitation)return;
    this.challengeInvitation=null;
    if(!code||this.deferredChallenge===code)this.deferredChallenge=null;
    if(!code)this.leaveInvitation();
  }
  keepChallenge(code:string):void{
    if(this.challengeInvitation!==code)return;
    this.deferredChallenge=code;this.challengeInvitation=null;
    this.options.notify('挑战帖已暂存，退出游戏后需重新打开');
  }
  get canContinueChallenge():boolean{
    const p=this.profile;
    return !!this.deferredChallenge&&!this.challengeInvitation&&!!p?.tutorialFirstWins.includes('L01')&&
      !this.busy&&!this.rewardBusy&&!this.error&&!this.match&&p.choice?.state!=='pending'&&
      (this.page==='result'||!p.latestResult||p.latestResult.resultAcknowledged);
  }
  async continueChallenge():Promise<boolean>{
    const code=this.deferredChallenge;
    if(!code||!this.canContinueChallenge)return false;
    const invite=parseInvitation(code);
    if(invite&&'date' in invite&&invite.date!==this.today)return this.expiredInvitation(code);
    if(this.page==='result'&&!this.profile!.latestResult?.resultAcknowledged){
      await this.acknowledge('prepare');
      if(this.deferredChallenge!==code||!this.canContinueChallenge)return false;
    }
    return this.importCampaign(code);
  }
  get challengeBlocked():boolean{return !this.profile||!!this.error||!!this.match||this.busy>0||this.rewardBusy||this.profile.choice?.state==='pending'||!!(this.profile.latestResult&&!this.profile.latestResult.resultAcknowledged);}
  async acceptChallenge(code:string):Promise<boolean>{
    if(this.challengeInvitation!==code)return false;
    if(this.challengeBlocked||!this.profile!.tutorialFirstWins.includes('L01')){this.keepChallenge(code);return false;}
    this.challengeInvitation=null;
    if(!this.importCampaign(code))return false;
    const ok=await this.startFormal();if(!ok)this.deferredChallenge=code;return ok;
  }
  rewardBusy=false;
  get rewardsEnabled():boolean{return this.options.rewardsEnabled===true&&!!this.options.ads;}
  get rewardDemo():boolean{return this.options.ads?.mode==='mock';}
  async equipCosmetic(kind:'title'|'skin'|'banner',id:TitleId|SkinId|BannerId):Promise<boolean>{
    if(this.busy||this.match)return false;
    return this.transaction(p=>{syncCosmetics(p);const c=p.cosmetics!;
      if(kind==='title'&&c.unlockedTitles.includes(id as TitleId))c.title=id as TitleId;
      else if(kind==='skin'&&c.unlockedSkins.includes(id as SkinId))c.skin=id as SkinId;
      else if(kind==='banner'&&BANNERS.some(b=>b.id===id)&&bannerOpen(c,id as BannerId,p.highestRankPoints))c.banner=id as BannerId;
      else throw new ActionRejected('外观尚未解锁');
    });
  }
  async rerollChoice():Promise<boolean>{
    if(this.rewardsEnabled||this.busy||this.rewardBusy||this.error||this.match||!this.profile||!canRefreshChoice(this.profile.choice,this.profile.passiveLevels))return false;
    return this.saveReroll(this.profile.generation,this.profile.choice.choiceId);
  }
  private saveReroll(generation:string,choiceId:string):Promise<boolean>{
    return this.transaction(p=>{
      if(p.generation!==generation||!refreshChoice(p,choiceId,this.options.random))throw new ActionRejected('封赏已刷新或已到期');
    });
  }
  async watchReward(placement:AdPlacement):Promise<boolean>{
    if(!this.rewardsEnabled||this.rewardBusy||this.busy||this.error||!this.profile||this.match||!['merit-double','map-reroll','choice-reroll'].includes(placement))return false;
    const p=this.profile,generation=p.generation,matchId=p.latestResult?.matchId;
    const choiceId=p.choice?.choiceId;
    if(placement==='choice-reroll'&&(!canRefreshChoice(p.choice,p.passiveLevels)||p.choice.matchId!==matchId))return false;
    if(placement==='merit-double'&&!bonusAvailable(p.latestResult))return false;
    if(placement==='map-reroll'&&(this.page!=='prepare'||this.mapMode!=='random'||this.challenge||p.choice?.state==='pending'||p.latestResult&&!p.latestResult.resultAcknowledged))return false;
    const mapKey=placement==='map-reroll'?JSON.stringify([this.nextTopology,this.matchDuration,this.aiDifficulty]):'';this.rewardBusy=true;
    try{
      const outcome=await this.options.ads!.watch(placement,`${generation}:${placement}:${placement==='merit-double'?matchId:placement==='choice-reroll'?choiceId:mapKey}`);
      if(outcome!=='completed'){this.options.notify(outcome==='cancelled'?'未完成观看，未发放奖励':'激励暂不可用，请稍后再试');return false;}
      if(this.resetting||this.error||this.profile?.generation!==generation||this.match)return false;
      if(placement==='choice-reroll'){
        if(!choiceId||this.busy||this.profile.choice?.choiceId!==choiceId)return false;
        return await this.saveReroll(generation,choiceId);
      }
      if(placement==='map-reroll'){
        if(this.page!=='prepare'||this.challenge||this.busy||this.profile.choice?.state==='pending'||this.profile.latestResult&&!this.profile.latestResult.resultAcknowledged||JSON.stringify([this.nextTopology,this.matchDuration,this.aiDifficulty])!==mapKey)return false;
        if(!this.replaceRandomMap())return false;
        this.options.notify(this.rewardDemo?'演示完成，已换一张地图':'已换一张地图');return true;
      }
      const ok=await this.transaction(d=>{
        const r=d.latestResult,amount=bonusAvailable(r);
        if(d.generation!==generation||d.activeMatch||!r||r.matchId!==matchId||!amount)throw new ActionRejected('本局激励已处理或战报已变化');
        if(!Number.isSafeInteger(d.rankPoints+amount))throw new ActionRejected('军功已达记录上限');
        r.bonusMerit=amount;d.rankPoints+=amount;d.highestRankPoints=Math.max(d.highestRankPoints,d.rankPoints);syncUnlocks(d,r);syncResultUnlocks(d,r);
      });
      if(ok)this.options.notify(this.rewardDemo?'演示奖励已保存，仅增加军功':'额外军功已保存');return ok;
    }catch{this.options.notify('激励未完成，未发放奖励');return false;}finally{this.rewardBusy=false;}
  }
  importCampaign(input:unknown):boolean{
    const campaign=parseInvitation(input);if(!campaign){this.options.notify('战役令无效或版本不支持，请检查完整口令');return false;}
    if('date' in campaign&&campaign.date!==this.today)return this.expiredInvitation(campaign.code);
    if(this.challengeBlocked){this.deferredChallenge='date' in campaign?campaign.code:encodeCampaign(campaign);this.options.notify('战役令已暂存，请先处理当前对局或战赏');return true;}
    if(!this.profile!.tutorialFirstWins.includes('L01'))return this.receiveChallenge(input);
    if('date' in campaign){
      this.selectDaily();
      this.invitedDay=campaign.date;
      this.options.notify('每日一图已载入');
    }else{
      this.invitedRules=campaign;
      this.configureChallenge(fairInvitation(campaign));
      this.options.notify(this.challenge?.fair?'公平场已载入，基础策阵，无周加成':'同图挑战已载入');
    }
    this.deferredChallenge=null;this.page='prepare';return true;
  }
  private invitedRules?:Campaign;
  enterFairChallenge():void{
    if(this.page!=='prepare'||this.dailySelected||this.challengeBlocked||this.challenge)return;
    const campaign=campaignFromBattle(this.formalPreview);
    if(campaign)this.configureChallenge(fairInvitation(campaign));
  }
  toggleFairChallenge():void{
    if(this.page!=='prepare'||this.dailySelected||this.challengeBlocked)return;
    if(!this.challenge){this.enterFairChallenge();return;}
    if(this.challenge.fair&&this.aiDifficulty==='elite')return;
    const {fair,score,...rules}=this.challenge;
    const original=this.invitedRules;
    this.configureChallenge(fair?original&&!original.fair?original:rules:fairInvitation(original??rules));
  }
  private configureChallenge(campaign:Campaign):void{
    this.invitedDay=undefined;this.challenge=campaign;this.mapTemplate=campaign.topology.template;
    this.dailySelected=false;
    this.regularMode=isPreset(campaign.topology)?'preset':'random';
    // Editing the match conditions leaves the imported map (including old generators) intact.
    this.selectedTopology=copyTopology(campaign.topology);
  }
  preparationCode():string|null{
    if(!this.profile||this.match)return null;
    const campaign=campaignFromBattle(this.formalPreview,this.challenge?.fair);
    return campaign?encodeCampaign(this.challenge?campaign:fairInvitation(campaign)):null;
  }
  preparationShareCode():string|null{
    if(!this.profile||this.match)return null;
    // Never forward the inviter's score or attach a result from a different ruleset.
    const latest=this.profile.latestResult?.campaignCode,own=parseCampaign(latest);
    return own?.score&&!!own.fair===(!this.challenge||!!this.challenge.fair)&&sameCampaign(own,this.formalPreview)?latest!:this.preparationCode();
  }
  /** An invitation grants access to this exact match, never to a subsequent regular game. */
  private leaveInvitation():void{
    this.invitedDay=undefined;
    if(this.selectedTopology?.version===6)this.selectedTopology=null;
    this.invitedRules=undefined;this.challenge=null;
    if(this.profile&&this.regularMode==='preset'&&this.mapTemplate&&lockReason(this.profile,this.mapTemplate)){
      this.mapTemplate=null;this.selectedTopology=null;
    }
  }
  selectDuration(value:MatchDuration):void{
    if(this.dailySelected||this.busy||this.match||value===this.matchDuration||(value!==180000&&value!==240000))return;
    const invited=!!this.challenge;
    this.leaveInvitation();this.regularDuration=value;
    if(this.page==='prepare')this.options.notify((invited?'已退出好友挑战，':'')+`已切换为 ${value/60000} 分钟`);
  }
  selectDifficulty(value:AiDifficulty):void{if(!this.dailySelected&&AI_DIFFICULTIES.includes(value)&&!this.busy&&!this.match){this.leaveInvitation();this.regularDifficulty=value;}}
  selectDaily(enabled=true):void{
    if(this.busy||this.match||this.rewardBusy||enabled===this.dailySelected)return;
    this.leaveInvitation();this.dailySelected=enabled;
  }
  mapTemplate:TopologyTemplate|null=null;
  private selectedTopology:TopologySpec|null=null;
  // Only a locally rolled map can qualify. Re-importing its code creates a new object.
  private randomDraw?:{date:string;map:TopologySpec;rerolled:boolean};
  private savingReroll?:Promise<boolean>;
  get today():string{return beijingDateAt(Math.max(this.options.now(),this.profile?.maxObservedTime??0));}
  private dailyMap?:ReturnType<typeof dailyChallenge>;
  private get daily(){return this.dailySelected?this.todayMap:undefined;}
  get todayMap(){
    const date=this.today;
    if(this.dailyMap?.date!==date)this.dailyMap=dailyChallenge(date);
    return this.dailyMap;
  }
  get firstRandomAvailable():boolean{
    const draw=this.randomDraw;
    return !this.dailySelected&&this.rewardsEnabled&&!!draw&&draw.map===this.selectedTopology&&!draw.rerolled&&draw.date===this.today&&this.profile?.firstRandomUsedOn!==draw.date;
  }
  private preview:{key:string;battle:Battle}|null=null;
  get selectedTemplate():TopologyTemplate{return this.daily?.topology.template??this.mapTemplate??fixedTemplate(this.nextMap)!;}
  get nextTopology():TopologySpec{
    const daily=this.daily;
    if(daily)return copyTopology(daily.topology);
    const template=this.selectedTemplate;
    if(this.selectedTopology?.template===template&&isPreset(this.selectedTopology)===(this.mapMode==='preset'))return copyTopology(this.selectedTopology);
    if(template==='hulao')return {...HULAO};
    if(template==='chibi')return {...CHIBI};
    if(template==='guandu')return {...GUANDU};
    if(this.mapMode==='preset')return {version:template==='poisson'?8:template==='pass'?7:PRESET_TOPOLOGY,template,seed:PRESET_SEEDS[template]};
    const seed=Math.floor(this.options.random()*0x100000000)>>>0;
    this.selectedTopology=randomTopology(template,seed===PRESET_SEEDS[template]?seed+1:seed);
    const date=this.today;
    this.randomDraw={date,map:this.selectedTopology,rerolled:this.randomDraw?.date===date};
    return {...this.selectedTopology};
  }
  private formalOptions(p:Profile,topology:TopologySpec|undefined,campaign:Campaign|null,dailyAffix?:DailyAffix){
    const fair=!!campaign?.fair;
    let loadout=fair?BASE_ACTIVE_IDS:strategyLoadoutOf(p);
    const trial=!fair?p.trialStrategy:null;
    if(trial&&!loadout.includes(trial))loadout=[...loadout.slice(0,5),trial];
    const stars=!fair&&(p.strategyStars||trial)?{...(p.strategyStars??{}),...(trial?{[trial]:MAX_STRATEGY_STAR}:{})}:undefined;
    return {
      dailyAffix,
      topology,firstDragCompleted:p.firstDragCompleted,passives:fair||this.aiDifficulty==='elite'?emptyPassives():weeklyPassives(p),
      strategyLoadout:loadout,
      ai:{version:campaign?.aiVersion??2 as const,difficulty:this.aiDifficulty},
      pace:{version:1 as const,durationMs:this.matchDuration},
      boonsEnabled:!!this.options.boonsEnabled,fair,rewardsEnabled:this.rewardsEnabled,
      ...(stars?{strategyStars:stars}:{}),
      ...(p.cosmetics.skin==='iron'?{}:{skin:p.cosmetics.skin}),
    };
  }
  /** One game-time-zero snapshot for drawing and sharing. Never advance or save it. */
  get formalPreview():Battle{
    const daily=this.daily,topology=daily?.topology??this.nextTopology;
    const options=this.formalOptions(this.profile!,topology,this.challenge,daily?.affix);
    // A preview can stay open over Monday midnight, before the next saved transaction.
    if(this.options.now()>=this.weekBoundary){
      options.passives=emptyPassives();
    }
    const key=JSON.stringify(options);
    if(this.preview?.key!==key)this.preview={key,battle:createBattle(TEMPLATE_MAPS[topology.template],{id:'preview',...options})};
    return this.preview.battle;
  }
  get formalMap(){return battleMap(this.formalPreview);}
  selectMap(template:TopologyTemplate,mode:'preset'|'random'=this.regularMode):boolean{
    if(mode==='random'&&(template==='guandu'||template==='chibi'||template==='hulao')||!Object.prototype.hasOwnProperty.call(TEMPLATE_MAPS,template)||!['preset','random'].includes(mode)||this.busy||this.match||!this.profile)return false;
    const reason=lockReason(this.profile,mode==='preset'?template:'radial');
    if(reason){this.options.notify(reason+'后解锁');return false;}
    if(!this.challenge&&this.selectedTemplate===template&&this.mapMode===mode)return true;
    this.invitedDay=undefined;this.invitedRules=undefined;this.challenge=null;this.dailySelected=false;this.mapTemplate=template;this.regularMode=mode;this.selectedTopology=null;return true;
  }
  rerollMap():boolean{
    if(!this.replaceRandomMap())return false;
    // A manual reroll forfeits today's offer even if the app closes before kickoff.
    const date=this.randomDraw!.date;
    if(this.rewardsEnabled&&this.profile&&this.profile.firstRandomUsedOn!==date){
      this.savingReroll=this.transaction(p=>{p.firstRandomUsedOn=date;}).finally(()=>{this.savingReroll=undefined;});
    }
    return true;
  }
  private replaceRandomMap():boolean{
    if(this.busy||this.match||this.mapMode!=='random')return false;
    const previous=this.nextTopology,map=generateTopology(previous);
    // The generator retries multiple seeds and may reuse a fallback. Compare sites
    // independently of the shuffled factions, so a reroll actually moves cities.
    let seed=Math.floor(this.options.random()*0x100000000)>>>0;
    for(let i=0;i<4;i++,seed=(seed+1)>>>0){
      if(seed===previous.seed||seed===PRESET_SEEDS[previous.template])continue;
      const next=randomTopology(previous.template,seed),candidate=generateTopology(next);
      if(map.camps.length===candidate.camps.length&&map.camps.every(a=>candidate.camps.some(b=>a.x===b.x&&a.y===b.y)))continue;
      this.invitedRules=undefined;this.challenge=null;this.selectedTopology=next;
      this.randomDraw={date:this.today,map:next,rerolled:true};return true;
    }
    this.options.notify('未找到新地图，请再试一次');return false;
  }
  async startFormal():Promise<boolean>{
    if(this.savingReroll&&!await this.savingReroll)return false;
    if(this.busy)return false;
    if(this.invitedDay&&this.invitedDay!==this.today){
      this.invitedDay=undefined;this.options.notify('昨日邀请已过期，请查看今日地图');return false;
    }
    const topology=this.nextTopology,code=this.challenge?encodeCampaign(this.challenge):undefined;
    const ok=await this.start(TEMPLATE_MAPS[topology.template],false,topology,code);
    if(ok){if(!this.dailySelected)this.selectedTopology=null;this.leaveInvitation();this.preview=null;}
    return ok;
  }
  private replayAfterClaim:string|null=null;
  async replayChallenge():Promise<boolean>{
    const record=this.profile?.latestResult;
    if(this.page!=='result'||this.busy||this.rewardBusy||this.error||this.match||!record||(!record.daily&&!parseCampaign(record.challengeCode)))return false;
    if(this.profile!.choice?.state==='pending'){
      this.replayAfterClaim=record.matchId;
      this.options.notify(record.daily&&record.daily.date!==this.today?'领取战赏后查看今日地图':'领取战赏后将自动再战此图');return false;
    }
    const version=this.presentationVersion;
    await this.acknowledge('prepare');
    return version===this.presentationVersion&&this.restartChallenge(record.matchId);
  }
  private async restartChallenge(matchId:string):Promise<boolean>{
    const record=this.profile?.latestResult;
    if(this.challengeBlocked||record?.matchId!==matchId)return false;
    if(record.daily){
      this.selectDaily();
      if(record.daily.date!==this.today){this.page='prepare';return false;}
    }else{
      const campaign=parseCampaign(record.challengeCode);
      if(!campaign)return false;
      this.configureChallenge(campaign);
    }
    return this.startFormal();
  }
  get strategyLoadout():ActiveCardId[]{return this.challenge?.fair?[...BASE_ACTIVE_IDS]:strategyLoadoutOf(this.profile??{});}
  async selectStrategies(ids:ActiveCardId[],recommended=false):Promise<boolean>{
    if(this.challenge?.fair||!validStrategyLoadout(ids)||this.match||this.busy)return false;
    const deck=[...ids];
    return this.transaction(p=>{
      if(p.activeMatch)throw new ActionRejected('对局已开始');
      if(deck.some(id=>!p.unlockedActiveManeuvers.includes(id)))throw new ActionRejected('策略尚未解锁');
      const manual=p.manualLoadout??strategyLoadoutOf(p);
      if(recommended&&deck.some((id,i)=>id!==manual[i]))p.manualLoadout=manual;
      else delete p.manualLoadout;
      p.strategyLoadout=deck;
    });
  }
  returnPage:Page='home';
  busy=0;
  error='';
  recoveryKind:RecoveryError['kind']='integrity';
  get recoveryMessage():string{
    switch(this.recoveryKind){
      case 'clock':return '设备时间早于已记录的周。请校准日期和时间后重新读取，无需清除存档。';
      case 'write':return '本次保存未成功。请检查设备剩余空间，释放空间后重新读取。';
      case 'read':return '暂时无法确认本地记录。请先重新读取，避免重复操作或清除存档。';
      case 'reset':return '清除未完成，部分记录可能已清除。请重新读取确认。';
      case 'integrity':return this.backup?'存档校验异常。请先重新读取，仍有问题可恢复备份。':'存档校验异常，请尝试重新读取，原有记录已为您保留。';
    }
  }
  backup:Envelope|null=null;
  temporary:Match|null=null;
  weekNotice=false;
  get hasWeeklyActivity():boolean{
    const r=this.profile?.weeklyHonors;
    return !!r&&(!!r.best||r.champions>0||r.requestedMerit>0);
  }
  private reportNewWeek():void{
    this.weekNotice=this.hasWeeklyActivity;
    const p=this.profile!,active=p.activeMatch;
    if(active?.modeId==='arena-four'&&active.startWeekId!==p.weekId)this.options.notify('新周已开始，上周兵法到期，本局兵法保留');
    else if(this.weekNotice)this.options.notify('新周已开始，上周兵法已到期');
  }
  savedAt:number|null=null;
  restorationVersion=0;
  private store:SaveStore;
  private options:SessionOptions;
  private queue:Promise<unknown>=Promise.resolve();
  private checkpoint=0;
  private cachedWeek='';
  private cachedBoundary=0;
  /** All foreground pages check the boundary. Parse the date just once per saved week. */
  private get weekBoundary():number{
    const week=this.profile!.weekId;
    if(this.cachedWeek!==week){this.cachedWeek=week;this.cachedBoundary=nextWeekAt(week);}
    return this.cachedBoundary;
  }
  private inputSequence=0;
  private generationCounter=0;
  private practiceVersion=0;
  private enteringBattle=0;
  private presentationVersion=0;
  private resetting=false;
  private maintenance=new Set<Promise<void>>();
  readonly leaderboard:LeaderboardProvider;
  private reporting=false;
  private leaderboardVersion=0;
  constructor(options:SessionOptions){
    this.options=options;this.store=new SaveStore(options.storage);
    this.leaderboard=options.leaderboard??localLeaderboard;
  }
  async setLeaderboardSync(enabled:boolean):Promise<boolean>{
    if(!this.profile||this.busy||this.error||this.profile.leaderboard.optedIn===enabled||enabled&&!this.leaderboard.report)return false;
    this.leaderboardVersion++;
    return this.transaction(p=>{
      p.leaderboard.optedIn=enabled;
      p.leaderboard.syncStatus=enabled?'pending':'off';
      p.leaderboard.pendingWins=enabled?p.qualifiedArenaWins:null;
    });
  }
  refreshLeaderboard():void{
    const p=this.profile;
    if(!p||this.error||this.resetting||this.busy)return;
    if(weekIdAt(this.options.now())>p.weekId){void this.transaction(()=>{});return;}
    if(p.leaderboard.syncStatus!=='synced')void this.reportLeaderboard();
  }
  private async reportLeaderboard():Promise<void>{
    const p=this.profile;
    if(this.reporting||!p?.leaderboard.optedIn||!this.leaderboard.report||this.error||this.resetting)return;
    const version=this.leaderboardVersion,{generation,weekId,qualifiedArenaWins:wins,rankPoints}=p;
    if(weekIdAt(this.options.now())!==weekId)return;
    this.reporting=true;p.leaderboard.syncStatus='pending';
    let ok=false;
    try{ok=await this.leaderboard.report({weekId,wins,rankPoints,...(this.leaderboard.board&&p.weekBest?{best:p.weekBest}:{})});}catch{/* Keep the local result and allow retry. */}
    // Never let a network callback start a save, stall combat, or overwrite a newer result.
    // Pending is durable. The next ordinary save also persists the acknowledgement.
    await this.queue;
    this.reporting=false;
    const current=this.profile;
    if(!current?.leaderboard.optedIn||this.error||this.resetting)return;
    if(this.leaderboardVersion!==version||current.generation!==generation||current.weekId!==weekId||
      current.qualifiedArenaWins!==wins||current.rankPoints!==rankPoints||this.leaderboard.board&&JSON.stringify(current.weekBest)!==JSON.stringify(p.weekBest)){
      void this.reportLeaderboard();return;
    }
    current.leaderboard.syncStatus=ok?'synced':'error';
    current.leaderboard.pendingWins=ok?null:wins;
    if(ok)current.leaderboard.lastSuccessAt=this.options.now();
  }
  get match():Match|null{return this.temporary??this.profile?.activeMatch??null;}
  get expired():boolean{return !!this.match&&Math.max(this.options.now(),this.profile?.maxObservedTime??0)-this.match.realStartedAt>86400000;}
  private generation():string{return `${this.options.now().toString(36)}-${Math.floor(this.options.random()*4294967296).toString(36)}-${++this.generationCounter}`;}
  private trackMaintenance():()=>void {
    let done:()=>void=()=>{};const pending=new Promise<void>(resolve=>{done=resolve;});this.maintenance.add(pending);
    return ()=>{this.maintenance.delete(pending);done();};
  }
  async load():Promise<void>{
    this.leaderboardVersion++;
    this.replayAfterClaim=null;
    if(this.resetting)return;
    this.presentationVersion++;
    const version=this.practiceVersion,done=this.trackMaintenance();
    this.busy++;this.error='';this.backup=null;
    try{
      const loaded=await this.store.load();
      if(loaded.kind==='recovery'){this.backup=loaded.backup;throw new RecoveryError(loaded.readFailed?'read':'integrity',loaded.reason);}
      if(loaded.kind==='empty'){
        const p=freshProfile(this.options.now(),this.generation());const e=await this.store.save(p,this.options.now());this.profile=e.data;this.savedAt=e.writtenAt;
      }else{this.profile=loaded.envelope.data;this.savedAt=loaded.envelope.writtenAt;}
      const p=JSON.parse(JSON.stringify(this.profile!)) as Profile;
      const cosmeticsChanged=syncCosmetics(p),unlocksChanged=syncUnlocks(p);
      const daily=p.dailyChallenge,changed=observeTime(p,this.options.now());
      const changedProgress=restoreConquest(p)||cosmeticsChanged||unlocksChanged||daily!==p.dailyChallenge;
      if(changed==='backward')throw new RecoveryError('clock','设备时间早于已记录周，请校准时间后重试。原记录已保留。');
      this.leaveInvitation();
      this.dailySelected=!!p.activeMatch?.battle.dailyAffix;
      if(p.activeMatch){
        if(!this.dailySelected&&!p.activeMatch.challengeCode){
          if(p.activeMatch.battle.ai)this.regularDifficulty=p.activeMatch.battle.ai.difficulty;
          this.regularDuration=p.activeMatch.battle.pace?.durationMs??DEFAULT_MATCH_DURATION;
        }
        p.activeMatch.battle.status=p.activeMatch.battle.result?'finished':'paused';
        if(version===this.practiceVersion&&!this.temporary){this.checkpoint=p.activeMatch.battle.gameMs;this.inputSequence=factionOf(p.activeMatch.battle,'P')!.lastActionSequence;}
      }
      if(changedProgress||changed==='changed'){const e=await this.store.save(p,this.options.now());this.profile=e.data;this.savedAt=e.writtenAt;}else this.profile=p;
      this.weekNotice=changed==='changed'&&this.hasWeeklyActivity;
      if(version===this.practiceVersion&&!this.temporary)this.page=p.latestResult&&!p.latestResult.resultAcknowledged?'result':p.activeMatch?'pause':'home';
      if(p.activeMatch?.battle.result)await this.finish([],p.activeMatch);
      if(version===this.practiceVersion&&!this.temporary)this.restorationVersion++;
    }catch(e){this.fail(e);}finally{done();this.busy--;}
    this.refreshLeaderboard();
  }
  private fail(e:unknown,match:Match|null=this.profile?.activeMatch??null):void {
    this.recoveryKind=e instanceof RecoveryError?e.kind:'integrity';
    this.error=e instanceof Error?e.message:'操作未完成';if(match?.battle.status==='running')match.battle.status='paused';
    if(!this.temporary||match===this.temporary)this.page='recovery';
  }
  private transaction(work:(p:Profile)=>void,effectiveNow?:number):Promise<boolean>{
    if(this.resetting)return Promise.resolve(false);
    this.busy++;
    const task=this.queue.then(async()=>{
      // A queued pause after a failed write must retain the original recovery guidance.
      if(this.error)throw new RecoveryError(this.recoveryKind,this.error);
      if(!this.profile)throw new Error('存档尚未载入');
      let p=JSON.parse(JSON.stringify(this.profile)) as Profile;
      const changed=observeTime(p,effectiveNow??this.options.now());
      if(changed==='backward')throw new RecoveryError('clock','设备时间早于已记录周，请校准时间');
      syncManeuverUnlocks(p);
      const weekState=changed==='changed'?JSON.parse(JSON.stringify(p)) as Profile:null;
      let rejected:ActionRejected|null=null;
      try{work(p);}catch(e){if(!(e instanceof ActionRejected)||!weekState)throw e;p=weekState;rejected=e;}
      syncCosmetics(p);
      const changedScore=p.leaderboard.optedIn&&(!this.profile.leaderboard.optedIn||p.weekId!==this.profile.weekId||
        p.qualifiedArenaWins!==this.profile.qualifiedArenaWins||p.rankPoints!==this.profile.rankPoints||this.leaderboard.board&&JSON.stringify(p.weekBest)!==JSON.stringify(this.profile.weekBest));
      if(changedScore){p.leaderboard.syncStatus='pending';p.leaderboard.pendingWins=p.qualifiedArenaWins;}
      const e=await this.store.save(p,this.options.now());this.profile=e.data;this.savedAt=e.writtenAt;
      if(changed==='changed')this.reportNewWeek();
      if(weekIdAt(this.options.now())>this.profile.weekId){
        const rolled=JSON.parse(JSON.stringify(this.profile)) as Profile;observeTime(rolled,this.options.now());
        const next=await this.store.save(rolled,this.options.now());this.profile=next.data;this.savedAt=next.writtenAt;
        this.reportNewWeek();
      }
      if(changedScore||this.profile.weekId!==p.weekId)void this.reportLeaderboard();
      if(rejected)throw rejected;
      return true;
    }).catch(e=>{if(e instanceof ActionRejected)this.options.notify(e.message);else this.fail(e);return false;}).finally(()=>{this.busy--;});
    this.queue=task;return task;
  }
  openDailyPreparation():boolean{
    if(this.page!=='home'||this.challengeBlocked||this.rewardBusy||!this.profile?.tutorialFirstWins.includes('L01'))return false;
    this.selectDaily();this.page='prepare';return true;
  }
  lessonsExpanded=false;
  openLessons():void{
    // Leaving via Help must end the same temporary session as the pause menu exit.
    const canReturn=!this.temporary||!!this.profile?.activeMatch;
    this.returnPage=canReturn&&(this.page==='settings'||this.page==='pause')?this.page:'home';
    this.temporary=null;this.lessonsExpanded=true;
    this.page=this.profile&&!this.error?'atlas':'recovery';
  }
  get primaryAction(){
    const p=this.profile;
    if(this.busy||this.rewardBusy)return 'busy';
    if(this.error||!p)return 'recovery';
    if(p.latestResult&&!p.latestResult.resultAcknowledged)return 'report';
    if(p.choice?.state==='pending')return 'reward';
    if(p.activeMatch)return this.expired?'expired':'resume';
    if(!p.tutorialFirstWins.includes('L01'))return 'lesson';
    if(this.page==='home'&&this.canContinueChallenge)return 'invitation';
    if(this.challenge)return 'friend';
    return this.dailySelected?'daily':'formal';
  }
  primary():void {
    switch(this.primaryAction){
      case 'busy':return;
      case 'recovery':this.page='recovery';return;
      case 'report':case 'reward':this.page='result';return;
      case 'expired':case 'resume':this.page='pause';return;
      case 'lesson':void this.start('L01');return;
      case 'invitation':void this.continueChallenge();return;
      case 'friend':case 'daily':case 'formal':void this.startFormal();return;
    }
  }
  async start(mapId:MapId,temporary=false,topology?:TopologySpec,challengeCode?:string):Promise<boolean>{
    if(this.resetting||!Object.prototype.hasOwnProperty.call(MAPS,mapId)||temporary&&!MAPS[mapId].tutorial)return false;
    if(topology&&TEMPLATE_MAPS[topology.template]!==mapId)return false;
    const campaign=challengeCode===undefined?null:parseCampaign(challengeCode);
    if(topology?.version===6&&!campaign)return false;
    if(challengeCode!==undefined&&(!campaign||temporary||MAPS[mapId].tutorial||mapId!==TEMPLATE_MAPS[campaign.topology.template]||!sameTopology(campaign.topology,topology)||this.matchDuration!==campaign.durationMs||this.aiDifficulty!==campaign.difficulty)){this.options.notify('战役令与当前赛制不符，请重新载入');return false;}
    const p=this.profile,map=MAPS[mapId];
    if(!p&&!temporary)return false;
    if(!map.tutorial&&(!p?.tutorialFirstWins.includes('L01')||p.activeMatch||p.choice?.state==='pending'||(p.latestResult&&!p.latestResult.resultAcknowledged))){this.primary();return false;}
    if(!map.tutorial&&!campaign&&(!topology||isPreset(topology))){
      const reason=lockReason(p!,fixedTemplate(mapId)!);
      if(reason){this.options.notify(reason+'后解锁');return false;}
    }
    if(map.tutorial&&(!temporary||mapId==='L04')&&(!p||!lessonOpen(p,mapId))){this.options.notify('请先通关上一课');return false;}
    if(map.tutorial&&(this.error||p?.activeMatch||p?.choice?.state==='pending'||(p?.latestResult&&!p.latestResult.resultAcknowledged)))temporary=true;
    if(temporary){
      this.practiceVersion++;
      const now=this.options.now();
      this.temporary={battle:createBattle(mapId,{id:`practice-${this.generation()}`,firstDragCompleted:p?.firstDragCompleted}),modeId:'tutorial',rankedCommitment:false,realStartedAt:now,startWeekId:weekIdAt(now)};
      this.inputSequence=0;this.page='battle';this.options.notify('临时练兵不影响存档，不计分，也不发奖励');return true;
    }
    const version=this.practiceVersion,presentationVersion=this.presentationVersion;this.enteringBattle++;
    const ok=await this.transaction(d=>{
      if(d.activeMatch)throw new ActionRejected('已有对局，请先继续或放弃');
      const id=`${d.generation}:${d.nextMatchSequence++}`,now=d.maxObservedTime;
      // Midnight can fall between the tap and the queued save. Never mix two days.
      const daily=!map.tutorial&&this.dailySelected?dailyChallenge(beijingDateAt(now)):undefined;
      if(daily&&(campaign||this.invitedDay&&this.invitedDay!==daily.date||!sameTopology(daily.topology,topology)))throw new ActionRejected('每日一图已更新，请查看新地图后再出征');
      const options=map.tutorial?{firstDragCompleted:d.firstDragCompleted}:this.formalOptions(d,topology,campaign,daily?.affix);
      d.activeMatch={battle:createBattle(mapId,{id,...options}),
        modeId:map.tutorial?'tutorial':'arena-four',rankedCommitment:!map.tutorial,realStartedAt:now,startWeekId:d.weekId};
      if(!map.tutorial)d.activeMatch.review=newBattleReview(d.activeMatch.battle);
      if(challengeCode)d.activeMatch.challengeCode=challengeCode;
      const draw=this.randomDraw;
      if(this.rewardsEnabled&&!map.tutorial&&!daily&&!campaign&&draw&&draw.map===this.selectedTopology&&sameTopology(draw.map,topology)){
        // Spend the day at start, in the same transaction as the battle (including rerolls).
        const date=beijingDateAt(now);
        if(!draw.rerolled&&date===draw.date&&d.firstRandomUsedOn!==date)d.activeMatch.firstRandom=true;
        d.firstRandomUsedOn=date;
      }
    });
    this.enteringBattle--;
    if(ok&&version===this.practiceVersion&&!this.temporary){this.inputSequence=0;this.checkpoint=0;this.resetAim();this.page='battle';if(presentationVersion===this.presentationVersion)this.options.present?.({kind:'passive-start',matchId:this.match!.battle.id});}return ok;
  }
  async action(input:PlayerAction):Promise<boolean>{
    const match=this.match;if(!match||this.page!=='battle')return false;
    const action={...input,faction:'P' as const,sequence:(this.inputSequence=Math.max(this.inputSequence,factionOf(match.battle,'P')!.lastActionSequence)+1)} as BattleAction;
    if(this.temporary){
      const r=applyBattleAction(match.battle,action);
      if(!r.ok){this.options.notify(r.reason);return false;}
      this.options.events(r.events);return true;
    }
    const id=match.battle.id,version=this.practiceVersion;let events:BattleEvent[]=[];
    const ok=await this.transaction(p=>{
      if(p.activeMatch?.battle.id!==id)throw new ActionRejected('对局已变化');
      const owners=new Map(p.activeMatch.battle.camps.map(c=>[c.id,c.owner]));
      const r=applyBattleAction(p.activeMatch.battle,action);if(!r.ok)throw new ActionRejected(r.reason);
      observeReview(p.activeMatch.review,owners,r.events);
      events=r.events;p.firstDragCompleted ||= p.activeMatch.battle.hasPlayerDispatch;
    });if(ok&&version===this.practiceVersion&&this.match?.battle.id===id&&this.page==='battle')this.options.events(events);return ok;
  }
  // Hundredths of a game millisecond. Keep fractional frames out of the saved battle.
  private aimRemainder=0;
  private readonly aimWindowMs=2500;
  private aimClock=0;
  private aimWall=0;
  private aimEnd=0;
  private aimReady=0;
  private aimHeld=false;
  fastForward=false;
  toggleFastForward():boolean{
    const b=this.match?.battle;
    if(!b||b.deadlineMs===null){this.fastForward=false;return false;}
    this.fastForward=!this.fastForward;
    return this.fastForward;
  }
  get aimFraction():number{return Math.max(0,Math.min(1,(this.aimEnd-this.aimClock)/this.aimWindowMs));}
  get slowing():boolean{return this.aimClock<this.aimEnd;}
  private resetAim():void{
    this.aimClock=this.aimEnd=this.aimReady=this.aimRemainder=0;
    this.aimHeld=false;this.fastForward=false;this.aimWall=this.options.now();
  }
  private aimElapsed(elapsed:number,aiming:boolean):number{
    const now=this.options.now();
    this.aimClock+=Math.max(elapsed,now-this.aimWall);
    const start=this.aimClock-elapsed;
    this.aimWall=now;
    if(!aiming&&start<this.aimEnd){this.aimEnd=start;this.aimReady=start+6000;}
    if(aiming&&!this.aimHeld&&start>=this.aimReady){
      this.aimEnd=start+this.aimWindowMs;this.aimReady=this.aimEnd+6000;
    }
    this.aimHeld=aiming;
    // Integrate the final 200 ms ramp, even on a frame crossing the limit.
    const area=(left:number)=>left<=0?0:left<200?left*left/400:left-100;
    const left=this.aimEnd-this.aimClock;
    const slow=aiming?area(left+elapsed)-area(left):0;
    const scaled=elapsed*100-slow*(100-AIM_SPEED_PERCENT)+this.aimRemainder;
    this.aimRemainder=scaled%100;
    return Math.floor(scaled/100);
  }
  tick(deltaMs:number,aiming=false):void {
    if(this.busy||(!this.temporary&&this.error))return;
    if(!this.profile&&!this.temporary)return;
    if(!this.temporary){
      const now=this.options.now(),boundary=this.weekBoundary;
      if(now>=boundary||now<boundary-7*86400000){void this.transaction(()=>{});return;}
    }
    if(this.page!=='battle'||!this.match)return;
    const b=this.match.battle;if(b.status!=='running')return;
    if(b.boons?.pending){
      const pick=this.confirmingBoon;
      if(pick&&Number.isFinite(deltaMs)){
        pick.progress+=Math.max(0,deltaMs)/160;
        if(pick.progress>=1){
          this.boonChoice=null;
          this.applyBoon(this.match,pick.id);
        }
      }
      return;
    }
    try{
      observeFinale(b,this.match.review);
      const before=b.gameMs;
      const owners=new Map(b.camps.map(c=>[c.id,c.owner]));
      const elapsed=Math.max(0,Math.min(250,Math.floor(deltaMs)));
      const slow=aiming&&b.deadlineMs!==null&&this.profile?.settings.slowAim!==false;
      const effElapsed=!slow&&this.fastForward&&b.deadlineMs!==null?elapsed*2:elapsed;
      const step=this.aimElapsed(effElapsed,slow);
      const events=advanceSimulation(b,b.gameMs+step);
      observeReview(this.match.review,owners,events);observeFinale(b,this.match.review);this.options.events(events.filter(e=>e.type!=='result'));
      if(b.deadlineMs!==null&&before<b.deadlineMs-30000&&b.gameMs>=b.deadlineMs-30000)this.options.notify('还剩 30 秒：到时城多者胜，同城数比兵力');
      if(b.result){void this.finish(events.filter(e=>e.type==='result'));return;}
      if(!this.temporary&&b.gameMs-this.checkpoint>=5000){this.checkpoint=b.gameMs;void this.transaction(()=>{});}
    }catch(e){this.fail(e,this.match);}
  }
  private async finish(events:BattleEvent[]=[],match:Match|null=this.match):Promise<void>{
    if(!match)return;
    if(match===this.temporary){
      this.page='result';this.options.events(events);return;
    }
    const id=match.battle.id,version=this.practiceVersion;
    const settledAt=this.options.now();
    if(await this.transaction(p=>{settleMatch(p,id,settledAt,'natural',this.options.random);},settledAt)&&version===this.practiceVersion&&!this.temporary){
      if(this.profile?.latestResult?.openedStage)this.mapTemplate=null;
      this.page='result';this.options.events(events);
    }
  }
  async pause(destination:Page='pause'):Promise<void>{
    this.aimElapsed(0,false);
    if(this.temporary){
      if(this.match?.battle.status==='running')this.match.battle.status='paused';
      if(destination==='home'){this.temporary=null;this.page=this.profile?'home':'recovery';}else this.page=destination;
      return;
    }
    if(this.error){this.page='recovery';return;}
    const version=this.practiceVersion;
    // A terminal tick is already saving the receipt. Do not queue an empty pause over it.
    if(this.busy&&this.profile?.activeMatch?.battle.result){
      await this.queue;
      if(version!==this.practiceVersion||this.temporary||this.error||!this.profile?.activeMatch)return;
    }
    const hasMatchOrEntry=!!this.profile?.activeMatch||this.enteringBattle>0;
    if(hasMatchOrEntry)this.page='pause';
    if(hasMatchOrEntry){if(await this.transaction(p=>{if(p.activeMatch&&p.activeMatch.battle.status!=='finished')p.activeMatch.battle.status='paused';})&&version===this.practiceVersion&&!this.temporary)this.page=destination;}else this.page=destination;
  }
  async suspend():Promise<void>{this.presentationVersion++;if(this.page==='battle'||this.enteringBattle>0)await this.pause();}
  async resume():Promise<void>{
    if(!this.match)return;
    if(this.expired&&!this.temporary){this.options.notify('超过 24 小时不能续战，请确认放弃或保留待处理');return;}
    if(this.temporary){this.match.battle.status='running';this.page='battle';return;}
    const version=this.practiceVersion,id=this.match.battle.id;
    this.enteringBattle++;
    const ok=await this.transaction(p=>{
      if(p.activeMatch?.battle.id!==id||p.activeMatch.battle.result)throw new ActionRejected('对局已变化');
      if(Math.max(this.options.now(),p.maxObservedTime)-p.activeMatch.realStartedAt>86400000)throw new ActionRejected('超过 24 小时不能续战，请确认放弃或保留待处理');
      p.activeMatch.battle.status='running';
    });this.enteringBattle--;
    if(ok&&version===this.practiceVersion&&!this.temporary)this.page='battle';
  }
  returnToConquest():void{
    if(this.match||this.busy||this.error||!this.profile)return;
    this.leaveInvitation();
    this.dailySelected=false;this.regularMode='preset';this.mapTemplate=null;this.selectedTopology=null;
  }
  async acknowledge(destination:Page='home'):Promise<void>{
    this.replayAfterClaim=null;
    if(this.temporary){this.temporary=null;this.page=this.profile?destination:'recovery';return;}
    const version=this.practiceVersion;
    if(await this.transaction(p=>{if(p.latestResult)p.latestResult.resultAcknowledged=true;})&&version===this.practiceVersion&&!this.temporary){
      this.page=destination;
      if(destination==='home'&&!this.challengeBlocked)this.returnToConquest();
    }
  }
  async continueResult():Promise<void>{
    const record=this.profile?.latestResult;
    if(!record||this.page!=='result'||this.busy||this.rewardBusy||this.error||this.match||this.profile?.choice?.state==='pending')return;
    const version=this.presentationVersion;
    await this.acknowledge();
    if(version===this.presentationVersion)await this.playAfterResult(record.matchId);
  }
  private async playAfterResult(matchId:string):Promise<void>{
    const p=this.profile,record=p?.latestResult;
    if(!p||!record||record.matchId!==matchId||this.page!=='home'||this.challengeBlocked)return;
    if(record.daily||record.challengeCode){await this.restartChallenge(matchId);return;}
    const stage=reportStage(record);
    if(stage){
      const target=stageDestination(p,stage,record);
      if(!target){this.mapTemplate=null;this.page='home';return;}
      if(!this.selectMap(target,'preset'))return;
    }else{
      const spec=parseCampaign(record.campaignCode)?.topology;
      if(spec&&!isPreset(spec)&&!this.selectMap(spec.template,'random'))return;
    }
    await this.startFormal();
  }
  private boonChoice:{matchId:string;version:number;campId:string;id:BoonId|'all';progress:number}|null=null;
  get confirmingBoon(){
    const pick=this.boonChoice;
    return pick&&pick.version===this.restorationVersion&&pick.matchId===this.match?.battle.id&&pick.campId===this.match.battle.boons?.pending?.campId?pick:null;
  }
  async chooseBoon(choice:BoonId|'all',animate=false):Promise<boolean>{
    const match=this.match;if(this.rewardBusy||this.confirmingBoon||!match||this.page!=='battle'||!match.battle.boons?.pending)return false;
    const pending=match.battle.boons.pending;
    if(choice==='all'){
      if(!this.rewardsEnabled||pending.fair||match.battle.boons.allowAll===false||match.battle.boons.allClaimed)return false;
      if(this.options.ads){
        this.rewardBusy=true;
        try{
          const out=await this.options.ads.watch('boon-all',`${match.battle.id}:boon-all:${pending.campId}`);
          if(out!=='completed'){this.options.notify(out==='cancelled'?'未完成观看，可单选 1 项锦囊':'激励暂不可用');return false;}
        }catch{this.options.notify('激励暂不可用');return false;}finally{this.rewardBusy=false;}
      }
    }
    if(this.match!==match||this.page!=='battle'||match.battle.boons.pending!==pending)return false;
    if(choice!=='all'&&!pending.options.includes(choice))return false;
    if(animate&&!this.profile?.settings.reducedMotion){
      this.boonChoice={matchId:match.battle.id,version:this.restorationVersion,campId:pending.campId,id:choice,progress:0};
      return true;
    }
    return this.applyBoon(match,choice);
  }
  private applyBoon(match:Match,choice:BoonId|'all'):boolean{
    const ok=resolvePendingBoon(match.battle,choice);
    if(!ok)return false;
    this.options.notify(choice==='all'?'我全都要！三道锦囊全部生效！':`锦囊【${BOON_BY_ID[choice].name}】已生效！`);
    if(!this.temporary)void this.transaction(()=>{});
    return true;
  }
  async claimRankMilestone(level:number,doubled=false):Promise<boolean>{
    if(this.busy||this.rewardBusy||this.error||!this.profile)return false;
    const item=rankMilestone(level);
    if(!item||!claimableRankLevels(this.profile.highestRankPoints,this.profile.claimedRankLevels).includes(level))return false;
    if(doubled){
      if(!this.rewardsEnabled)return false;
      this.rewardBusy=true;
      try{
        const out=await this.options.ads!.watch('rank-double',`${this.profile.generation}:rank-double:${level}`);
        if(out!=='completed'){this.options.notify(out==='cancelled'?'未完成观看，未发放双倍奖励':'激励暂不可用');return false;}
      }catch{this.options.notify('激励暂不可用');return false;}finally{this.rewardBusy=false;}
    }
    const mult=doubled?2:1;
    const ok=await this.transaction(d=>{
      const claimed=d.claimedRankLevels??=[];
      if(claimed.includes(level))throw new ActionRejected('该军阶奖励已领取');
      claimed.push(level);d.claimedRankLevels=claimed;
      d.strategyShards=Math.min(Number.MAX_SAFE_INTEGER,(d.strategyShards??0)+item.shards*mult);
      if(item.bonusMerit){
        d.rankPoints=Math.min(Number.MAX_SAFE_INTEGER,d.rankPoints+item.bonusMerit*mult);
        d.highestRankPoints=Math.max(d.highestRankPoints,d.rankPoints);
        syncUnlocks(d);syncCosmetics(d);
      }
    });
    if(ok)this.options.notify(`已领取【${item.chestName}】${doubled?'(双倍)':''}：碎片 +${item.shards*mult}${item.bonusMerit?`，军功 +${item.bonusMerit*mult}`:''}`);
    return ok;
  }
  async drawStrategyChest(source:'shards'|'share'|'ad'):Promise<{cardId:ActiveCardId;newStar:number;newlyUnlocked:boolean;overflowShards:number}|null>{
    if(this.busy||this.rewardBusy||this.error||!this.profile)return null;
    const today=this.today;
    if(source==='shards'&&(this.profile.strategyShards??0)<CHEST_DRAW_COST){this.options.notify(`策略碎片不足 ${CHEST_DRAW_COST}`);return null;}
    if(source==='share'&&this.profile.freeDrawDate===today){this.options.notify('今日分享免费抽策已用完');return null;}
    if(source==='ad'){
      if(!this.rewardsEnabled)return null;
      this.rewardBusy=true;
      try{
        const out=await this.options.ads!.watch('chest-draw',`${this.profile.generation}:chest-draw:${this.options.now()}`);
        if(out!=='completed'){this.options.notify(out==='cancelled'?'未完成观看，未抽策':'激励暂不可用');return null;}
      }catch{this.options.notify('激励暂不可用');return null;}finally{this.rewardBusy=false;}
    }
    let rolled:ReturnType<typeof rollStrategyChest>|null=null;
    const ok=await this.transaction(d=>{
      if(source==='shards'){
        if((d.strategyShards??0)<CHEST_DRAW_COST)throw new ActionRejected('碎片不足');
        d.strategyShards=(d.strategyShards??0)-CHEST_DRAW_COST;
      }else if(source==='share'){
        if(d.freeDrawDate===today)throw new ActionRejected('今日免费抽策已用完');
        d.freeDrawDate=today;
      }
      const res=rollStrategyChest(d.strategyStars,d.unlockedActiveManeuvers,this.options.random);
      rolled=res;
      d.strategyStars??={};
      d.strategyStars[res.cardId]=res.newStar;
      if(!d.unlockedActiveManeuvers.includes(res.cardId))d.unlockedActiveManeuvers.push(res.cardId);
      if(res.overflowShards)d.strategyShards=(d.strategyShards??0)+res.overflowShards;
    });
    if(ok&&rolled){
      const r=rolled as ReturnType<typeof rollStrategyChest>;
      this.options.notify(r.newlyUnlocked?`聚贤得宝！解锁绝技【${CARDS[r.cardId].name}】！`:r.overflowShards?`【${CARDS[r.cardId].name}】已满星，返还碎片 +${r.overflowShards}`:`【${CARDS[r.cardId].name}】升至 ${r.newStar}★！`);
      return r;
    }
    return null;
  }
  async activateTrialStrategy(cardId:ActiveCardId,source:'ad'|'share'):Promise<boolean>{
    if(this.busy||this.rewardBusy||this.error||!this.profile)return false;
    if(source==='ad'){
      if(!this.rewardsEnabled)return false;
      this.rewardBusy=true;
      try{
        const out=await this.options.ads!.watch('trial-strategy',`${this.profile.generation}:trial:${cardId}`);
        if(out!=='completed'){this.options.notify(out==='cancelled'?'未完成观看，未启用试用':'激励暂不可用');return false;}
      }catch{this.options.notify('激励暂不可用');return false;}finally{this.rewardBusy=false;}
    }
    const ok=await this.transaction(d=>{d.trialStrategy=cardId;});
    if(ok)this.options.notify(`已启用【${CARDS[cardId].name}】5★ 满星试用 1 局！`);
    return ok;
  }
  async claim(id:CardId,next:'home'|'again'|'atlas'='home'):Promise<void>{
    const choiceId=this.profile?.choice?.choiceId;if(!choiceId)return;
    const version=this.practiceVersion,presentationVersion=this.presentationVersion;let before:number|null=null;
    if(await this.transaction(p=>{
      if(CARDS[id]?.kind==='passive')before=passiveLevel(p,id as PassiveCardId);
      if(!claimChoice(p,choiceId,id,this.options.now()))throw new ActionRejected('本次选择已处理或已到期');
    })&&version===this.practiceVersion&&!this.temporary){
      this.options.notify('战赏已领');this.page='home';
      const p=this.profile,after=p&&before!==null?passiveLevel(p,id as PassiveCardId):null;
      const replay=this.replayAfterClaim;this.replayAfterClaim=null;
      if(presentationVersion===this.presentationVersion&&p?.choice?.choiceId===choiceId){
        if(next==='atlas'){this.returnPage='home';this.lessonsExpanded=false;this.page='atlas';return;}
        const record=p.latestResult;
        if(next==='again'||replay===p.choice.matchId){
          if(record)await this.playAfterResult(p.choice.matchId);
          return;
        }
      }
      if(!this.challengeBlocked)this.returnToConquest();
      if(presentationVersion===this.presentationVersion&&before!==null&&after===before+1&&p?.choice?.choiceId===choiceId&&p.choice.state==='claimed'&&p.choice.weekId===p.weekId)this.options.present?.({kind:'passive-claim',choiceId,cardId:id as PassiveCardId,before,after});
    }
  }
  async abandonChoice():Promise<void>{
    this.replayAfterClaim=null;
    const version=this.practiceVersion;
    if(await this.transaction(p=>{
      if(p.choice?.state==='pending')p.choice.state='abandoned';
      if(p.latestResult)p.latestResult.resultAcknowledged=true;
    })&&version===this.practiceVersion&&!this.temporary){
      this.page='home';this.returnToConquest();
    }
  }
  async forfeit():Promise<void>{
    if(this.temporary){this.openLessons();return;}
    const id=this.match?.battle.id,version=this.practiceVersion;if(!id)return;
    let showResult=false;
    if(await this.transaction(p=>{
      if(!p.activeMatch&&p.latestResult?.matchId!==id)return;
      const previous=p.latestResult;
      const result=settleMatch(p,id,this.options.now(),'forfeit',this.options.random);
      showResult=result.settlementKind==='natural'&&!result.resultAcknowledged;
      // Keep the complete acknowledged receipt (including any claimed bonus), never its rewards alone.
      if(result.settlementKind==='forfeit'&&previous?.result&&previous.resultAcknowledged)p.latestResult=previous;
    })&&version===this.practiceVersion&&!this.temporary)this.page=showResult?'result':'home';
  }
  async setting(key:keyof Profile['settings']):Promise<void>{await this.transaction(p=>{p.settings[key]=!(p.settings[key]??(key==='doubleUpgrade'||key==='slowAim'));});}
  async recover():Promise<void>{
    if(this.resetting||!this.backup)return;const done=this.trackMaintenance();this.busy++;
    try{await this.store.recoverBackup(this.backup,this.options.now());this.backup=null;this.error='';await this.load();}catch(e){this.fail(e);}finally{done();this.busy--;}
  }
  async acknowledgeWeeklyHonors(weekId:string):Promise<boolean>{
    if(this.busy||this.error||!this.profile?.weeklyHonors||this.profile.weeklyHonors.weekId!==weekId)return false;
    if(this.profile.weeklyHonors.acknowledged)return true;
    return this.transaction(p=>{
      if(!acknowledgeHonors(p,weekId,this.options.random))throw new ActionRejected('周结算已更新，请查看新封赏');
    });
  }
  async reset():Promise<void>{
    if(this.resetting)return;this.resetting=true;this.busy++;await Promise.all(this.maintenance);await this.queue;this.temporary=null;
    try{const e=await this.store.reset(freshProfile(this.options.now(),this.generation()),this.options.now());this.profile=e.data;this.error='';this.backup=null;this.cancelChallenge();this.dailySelected=false;this.regularMode='preset';this.selectedTopology=null;this.mapTemplate=null;this.weekNotice=false;this.page='home';this.inputSequence=0;}
    catch(e){this.fail(new RecoveryError('reset','清除未完成，请重新读取确认；部分本地记录可能已清除。',{cause:e}));}finally{this.resetting=false;this.busy--;}
  }
  get nextMap():MapId{
    const p=this.profile;
    if(!p)return 'A01';
    return TEMPLATE_MAPS[conquestProgress(p).recommended];
  }
}
