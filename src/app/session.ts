import {FinaleReview} from './finale-review.ts';
import { DEFAULT_MATCH_DURATION, type MatchDuration } from '../core/pace.ts';
import {campaignFromBattle,encodeCampaign,parseCampaign,type Campaign} from '../core/campaign.ts';
import {newBattleReview,observeReview} from '../core/battle-review.ts';
import {BANNERS,bannerOpen,syncResultUnlocks,type BannerId,bonusAvailable,syncCosmetics,type TitleId,type SkinId} from '../core/cosmetics.ts';
import type {AdService,AdPlacement} from '../platform/ads.ts';
import { AI_CONFIG, type AiDifficulty } from '../core/ai-config.ts';
import { strategyLoadoutOf, validStrategyLoadout, DEFAULT_LOADOUT, validLoadout } from '../core/tactics.ts';
import type { ActiveCardId } from '../core/types.ts';
import { CURRENT_TOPOLOGY, generateTopology, isPreset, PRESET_SEEDS, TEMPLATE_MAPS } from '../core/topology.ts';
import { advanceSimulation } from '../core/ai.ts';
import { applyBattleAction, createBattle, factionOf } from '../core/battle.ts';
import { battleMap, MAPS, nextFormalMap } from '../core/maps.ts';
import { claimChoice, syncUnlocks, freshProfile, lessonOpen, observeTime, settleMatch, weekIdAt } from '../core/progress.ts';
import type { Match, Profile } from '../core/progress.ts';
import type { Battle, BattleAction, BattleEvent, CardId, MapId, PassiveCardId, TopologySpec, TopologyTemplate } from '../core/types.ts';
import { SaveStore } from './storage.ts';
import type { Envelope, StoragePort } from './storage.ts';

export type Page='loading'|'home'|'battle'|'pause'|'result'|'lessons'|'prepare'|'choice'|'library'|'ranks'|'settings'|'about'|'leaderboard'|'wardrobe'|'recovery';
export type PlayerAction=BattleAction extends infer A ? A extends BattleAction ? Omit<A,'faction'|'sequence'> : never : never;
export type SessionPresentation={kind:'passive-start';matchId:string}|{kind:'passive-claim';choiceId:string;cardId:PassiveCardId;before:number;after:number};
export interface SessionOptions {storage:StoragePort;now:()=>number;random:()=>number;notify:(message:string)=>void;events:(events:BattleEvent[])=>void;present?:(event:SessionPresentation)=>void;ads?:AdService;rewardsEnabled?:boolean}
class ActionRejected extends Error {}
export class GameSession {
  readonly finale=new FinaleReview();
  profile:Profile|null=null;
  page:Page='loading';
  mapMode:'preset'|'random'='preset';
  aiDifficulty:AiDifficulty='beginner';
  matchDuration:MatchDuration=DEFAULT_MATCH_DURATION;
  challenge:Campaign|null=null;
  deferredChallenge:string|null=null;
  challengeInvitation:string|null=null;
  private lastInvitation:string|null=null;
  receiveChallenge(input:unknown):boolean{
    const campaign=parseCampaign(input);if(!campaign){this.options.notify('好友战役令无效，请好友重新分享');return false;}
    const code=encodeCampaign(campaign);if(code===this.lastInvitation)return false;
    this.lastInvitation=code;this.challengeInvitation=code;this.deferredChallenge=code;return true;
  }
  get challengeBlocked():boolean{return !this.profile||!!this.error||!!this.match||this.busy>0||this.profile.choice?.state==='pending'||!!(this.profile.latestResult&&!this.profile.latestResult.resultAcknowledged);}
  async acceptChallenge(code:string):Promise<boolean>{
    if(this.challengeInvitation!==code)return false;
    this.challengeInvitation=null;
    if(this.challengeBlocked){this.options.notify('挑战帖已保留，请先处理当前对局或战赏');return false;}
    if(!this.importCampaign(code))return false;
    if(!this.profile!.tutorialFirstWins.includes('L01')){this.deferredChallenge=code;this.options.notify('请先完成首关练兵，再载入挑战帖');return false;}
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
      else if(kind==='banner'&&BANNERS.some(b=>b.id===id)&&bannerOpen(c,id as BannerId))c.banner=id as BannerId;
      else throw new ActionRejected('外观尚未解锁');
    });
  }
  async watchReward(placement:AdPlacement):Promise<boolean>{
    if(!this.rewardsEnabled||this.rewardBusy||this.busy||this.error||!this.profile||this.match||!['merit-double','map-reroll'].includes(placement))return false;
    const p=this.profile,generation=p.generation,matchId=p.latestResult?.matchId;
    if(placement==='merit-double'&&!bonusAvailable(p.latestResult))return false;
    if(placement==='map-reroll'&&(this.page!=='prepare'||this.mapMode!=='random'||this.challenge||p.choice?.state==='pending'||p.latestResult&&!p.latestResult.resultAcknowledged))return false;
    const mapKey=placement==='map-reroll'?JSON.stringify([this.nextTopology,this.matchDuration,this.aiDifficulty]):'';this.rewardBusy=true;
    try{
      const outcome=await this.options.ads!.watch(placement,`${generation}:${placement}:${placement==='merit-double'?matchId:mapKey}`);
      if(outcome!=='completed'){this.options.notify(outcome==='cancelled'?'未完成观看，未发放奖励':'激励暂不可用，请稍后再试');return false;}
      if(this.resetting||this.error||this.profile?.generation!==generation||this.match)return false;
      if(placement==='map-reroll'){
        if(this.page!=='prepare'||this.challenge||this.busy||this.profile.choice?.state==='pending'||this.profile.latestResult&&!this.profile.latestResult.resultAcknowledged||JSON.stringify([this.nextTopology,this.matchDuration,this.aiDifficulty])!==mapKey)return false;
        if(!this.rerollMap())return false;
        this.options.notify(this.rewardDemo?'演示完成，已换一张地图':'已换一张地图');return true;
      }
      const ok=await this.transaction(d=>{
        const r=d.latestResult,amount=bonusAvailable(r);
        if(d.generation!==generation||d.activeMatch||!r||r.matchId!==matchId||!amount)throw new ActionRejected('本局激励已处理或战报已变化');
        if(!Number.isSafeInteger(d.rankPoints+amount))throw new ActionRejected('军功已达记录上限');
        r.bonusMerit=amount;d.rankPoints+=amount;d.highestRankPoints=Math.max(d.highestRankPoints,d.rankPoints);syncResultUnlocks(d,r);
      });
      if(ok)this.options.notify(this.rewardDemo?'演示奖励已保存，仅增加军功':'额外军功已保存');return ok;
    }catch{this.options.notify('激励未完成，未发放奖励');return false;}finally{this.rewardBusy=false;}
  }
  importCampaign(input:unknown):boolean{
    const campaign=parseCampaign(input);if(!campaign){this.options.notify('战役令无效或版本不支持，请检查完整口令');return false;}
    if(!this.profile||this.busy||this.match||this.profile.choice?.state==='pending'||this.profile.latestResult&&!this.profile.latestResult.resultAcknowledged){this.deferredChallenge=encodeCampaign(campaign);this.options.notify('战役令已暂存，请先处理当前对局或战赏');return true;}
    this.challenge=campaign;this.deferredChallenge=null;this.mapTemplate=campaign.topology.template;
    this.mapMode=isPreset(campaign.topology)?'preset':'random';
    // Editing the match conditions leaves the imported map (including old generators) intact.
    this.selectedTopology={...campaign.topology};
    this.matchDuration=campaign.durationMs;this.aiDifficulty=campaign.difficulty;this.page='prepare';
    this.options.notify('同图挑战已载入');return true;
  }
  preparationCode():string|null{
    if(!this.profile||this.match)return null;
    return encodeCampaign(campaignFromBattle(this.formalPreview)!);
  }
  selectDuration(value:MatchDuration):void{if((value===180000||value===240000)&&!this.busy&&!this.match){this.challenge=null;this.matchDuration=value;}}
  selectDifficulty(value:AiDifficulty):void{if(Object.hasOwn(AI_CONFIG,value)&&!this.busy&&!this.match){this.challenge=null;this.aiDifficulty=value;}}
  mapTemplate:TopologyTemplate|null=null;
  private selectedTopology:TopologySpec|null=null;
  private preview:{key:string;battle:Battle}|null=null;
  get selectedTemplate():TopologyTemplate{return this.mapTemplate??({A01:'radial',A02:'pass',A03:'poisson'} as const)[this.nextMap as 'A01'|'A02'|'A03'];}
  get nextTopology():TopologySpec{
    const template=this.selectedTemplate;
    if(this.selectedTopology?.template===template&&isPreset(this.selectedTopology)===(this.mapMode==='preset'))return {...this.selectedTopology};
    if(this.mapMode==='preset')return {version:CURRENT_TOPOLOGY,template,seed:PRESET_SEEDS[template]};
    const seed=Math.floor(this.options.random()*0x100000000)>>>0;
    this.selectedTopology={version:CURRENT_TOPOLOGY,template,seed:seed===PRESET_SEEDS[template]?seed+1:seed};
    return {...this.selectedTopology};
  }
  private formalOptions(p:Profile,topology:TopologySpec|undefined,campaign:Campaign|null){
    return {
      topology,firstDragCompleted:p.firstDragCompleted,passives:p.passiveLevels,inventory:p.activeInventory,
      ruleRevision:'1.8' as const,strategyLoadout:strategyLoadoutOf(p),passiveMilestoneVersion:1 as const,
      ...(!campaign||campaign.tuningVersion?{tuningVersion:1 as const}:{}),
      ...(!campaign||campaign.engagementVersion?{engagementVersion:1 as const}:{}),
      ai:{version:campaign?.aiVersion??2 as const,difficulty:this.aiDifficulty},
      pace:{version:1 as const,durationMs:this.matchDuration},
    };
  }
  /** One game-time-zero snapshot for drawing and sharing. Never advance or save it. */
  get formalPreview():Battle{
    const topology=this.nextTopology,options=this.formalOptions(this.profile!,topology,this.challenge);
    const key=JSON.stringify(options);
    if(this.preview?.key!==key)this.preview={key,battle:createBattle(TEMPLATE_MAPS[topology.template],{id:'preview',...options})};
    return this.preview.battle;
  }
  get formalMap(){return battleMap(this.formalPreview);}
  selectMap(template:TopologyTemplate,mode:'preset'|'random'=this.mapMode):void{
    if(!Object.hasOwn(TEMPLATE_MAPS,template)||!['preset','random'].includes(mode)||this.busy||this.match)return;
    if(this.selectedTemplate===template&&this.mapMode===mode)return;
    this.challenge=null;this.mapTemplate=template;this.mapMode=mode;this.selectedTopology=null;
  }
  rerollMap():boolean{
    if(this.busy||this.match||this.mapMode!=='random')return false;
    const previous=this.nextTopology,map=generateTopology(previous);
    // The generator retries multiple seeds and may reuse a fallback. Compare sites
    // independently of the shuffled factions, so a reroll actually moves cities.
    let seed=Math.floor(this.options.random()*0x100000000)>>>0;
    for(let i=0;i<4;i++,seed=(seed+1)>>>0){
      if(seed===previous.seed||seed===PRESET_SEEDS[previous.template])continue;
      const next:TopologySpec={version:CURRENT_TOPOLOGY,template:previous.template,seed},candidate=generateTopology(next);
      if(map.camps.length===candidate.camps.length&&map.camps.every(a=>candidate.camps.some(b=>a.x===b.x&&a.y===b.y)))continue;
      this.challenge=null;this.selectedTopology=next;return true;
    }
    this.options.notify('未找到新地图，请再试一次');return false;
  }
  async startFormal():Promise<boolean>{if(this.busy)return false;const topology=this.nextTopology,code=this.challenge?encodeCampaign(this.challenge):undefined;const ok=await this.start(TEMPLATE_MAPS[topology.template],false,topology,undefined,true,code);if(ok){this.selectedTopology=null;this.challenge=null;this.preview=null;}return ok;}
  get strategyLoadout():ActiveCardId[]{return strategyLoadoutOf(this.profile??{});}
  async selectStrategies(ids:ActiveCardId[]):Promise<boolean>{
    if(!validStrategyLoadout(ids)||this.match||this.busy)return false;
    return this.transaction(p=>{if(p.activeMatch)throw new ActionRejected('对局已开始');p.strategyLoadout=[...ids];});
  }
  get loadout():[ActiveCardId,ActiveCardId]{return [...(this.profile?.tacticLoadout??DEFAULT_LOADOUT)];}
  async selectLoadout(loadout:[ActiveCardId,ActiveCardId]):Promise<boolean>{
    if(!validLoadout(loadout)||this.match||this.busy)return false;
    return this.transaction(p=>{if(p.activeMatch)throw new ActionRejected('对局已开始');p.tacticLoadout=[...loadout];});
  }
  returnPage:Page='home';
  busy=0;
  error='';
  backup:Envelope|null=null;
  temporary:Match|null=null;
  weekNotice=false;
  savedAt:number|null=null;
  restorationVersion=0;
  private store:SaveStore;
  private options:SessionOptions;
  private queue:Promise<unknown>=Promise.resolve();
  private checkpoint=0;
  private timeCheck=0;
  private inputSequence=0;
  private generationCounter=0;
  private practiceVersion=0;
  private enteringBattle=0;
  private presentationVersion=0;
  private resetting=false;
  private maintenance=new Set<Promise<void>>();
  constructor(options:SessionOptions){this.options=options;this.store=new SaveStore(options.storage);}
  get match():Match|null{return this.temporary??this.profile?.activeMatch??null;}
  get expired():boolean{return !!this.match&&Math.max(this.options.now(),this.profile?.maxObservedTime??0)-this.match.realStartedAt>86400000;}
  private generation():string{return `${this.options.now().toString(36)}-${Math.floor(this.options.random()*4294967296).toString(36)}-${++this.generationCounter}`;}
  private trackMaintenance():()=>void {
    let done:()=>void=()=>{};const pending=new Promise<void>(resolve=>{done=resolve;});this.maintenance.add(pending);
    return ()=>{this.maintenance.delete(pending);done();};
  }
  async load():Promise<void>{
    this.finale.reset();
    if(this.resetting)return;
    this.presentationVersion++;
    const version=this.practiceVersion,done=this.trackMaintenance();
    this.busy++;this.error='';
    try{
      const loaded=await this.store.load();
      if(loaded.kind==='recovery'){this.backup=loaded.backup;throw new Error(loaded.reason);}
      if(loaded.kind==='empty'){
        const p=freshProfile(this.options.now(),this.generation());const e=await this.store.save(p,this.options.now());this.profile=e.data;this.savedAt=e.writtenAt;
      }else{this.profile=loaded.envelope.data;this.savedAt=loaded.envelope.writtenAt;}
      const p=JSON.parse(JSON.stringify(this.profile!)) as Profile,cosmeticsChanged=syncCosmetics(p),migrated=syncUnlocks(p)||cosmeticsChanged,changed=observeTime(p,this.options.now());
      if(changed==='backward')throw new Error('设备时间早于已记录周，请校准时间后重试。原记录已保留。');
      if(p.activeMatch){
        if(p.activeMatch.battle.ai)this.aiDifficulty=p.activeMatch.battle.ai.difficulty;
        this.matchDuration=p.activeMatch.battle.pace?.durationMs??DEFAULT_MATCH_DURATION;
        p.activeMatch.battle.status=p.activeMatch.battle.result?'finished':'paused';
        if(version===this.practiceVersion&&!this.temporary){this.checkpoint=p.activeMatch.battle.gameMs;this.inputSequence=factionOf(p.activeMatch.battle,'P')!.lastActionSequence;}
      }
      if(changed==='changed')this.weekNotice=true;
      if(migrated||changed==='changed'){const e=await this.store.save(p,this.options.now());this.profile=e.data;this.savedAt=e.writtenAt;}else this.profile=p;
      if(version===this.practiceVersion&&!this.temporary)this.page=p.latestResult&&!p.latestResult.resultAcknowledged?'result':p.activeMatch?'pause':'home';
      if(p.activeMatch?.battle.result)await this.finish([],p.activeMatch);
      if(version===this.practiceVersion&&!this.temporary)this.restorationVersion++;
    }catch(e){this.fail(e);}finally{done();this.busy--;}
  }
  private fail(e:unknown,match:Match|null=this.profile?.activeMatch??null):void {
    this.error=e instanceof Error?e.message:'操作未完成';if(match?.battle.status==='running')match.battle.status='paused';
    if(!this.temporary||match===this.temporary)this.page='recovery';
  }
  private transaction(work:(p:Profile)=>void,effectiveNow?:number):Promise<boolean>{
    if(this.resetting)return Promise.resolve(false);
    this.busy++;
    const task=this.queue.then(async()=>{
      if(!this.profile||this.error)throw new Error(this.error||'存档尚未载入');
      let p=JSON.parse(JSON.stringify(this.profile)) as Profile;
      const changed=observeTime(p,effectiveNow??this.options.now());
      if(changed==='backward')throw new Error('设备时间早于已记录周，请校准时间');
      const weekState=changed==='changed'?JSON.parse(JSON.stringify(p)) as Profile:null;
      let rejected:ActionRejected|null=null;
      try{work(p);}catch(e){if(!(e instanceof ActionRejected)||!weekState)throw e;p=weekState;rejected=e;}
      syncCosmetics(p);
      const e=await this.store.save(p,this.options.now());this.profile=e.data;this.savedAt=e.writtenAt;
      if(changed==='changed'){this.weekNotice=true;this.options.notify('新周已开始，旧锦囊到期，本局兵法保留');}
      if(weekIdAt(this.options.now())>this.profile.weekId){
        const rolled=JSON.parse(JSON.stringify(this.profile)) as Profile;observeTime(rolled,this.options.now());
        const next=await this.store.save(rolled,this.options.now());this.profile=next.data;this.savedAt=next.writtenAt;this.weekNotice=true;
        this.options.notify('新周已开始，旧锦囊到期，本局兵法保留');
      }
      if(rejected)throw rejected;
      return true;
    }).catch(e=>{if(e instanceof ActionRejected)this.options.notify(e.message);else this.fail(e);return false;}).finally(()=>{this.busy--;});
    this.queue=task;return task;
  }
  primary():void {
    if(this.busy)return;
    if(this.error){this.page='recovery';return;}
    const p=this.profile;if(!p)return;
    if(p.latestResult&&!p.latestResult.resultAcknowledged){this.page='result';return;}
    if(p.choice?.state==='pending'){this.page='choice';return;}
    if(p.activeMatch){this.page='pause';return;}
    if(!p.tutorialFirstWins.includes('L01')){void this.start('L01');return;}
    void this.startFormal();
  }
  async start(mapId:MapId,temporary=false,topology?:TopologySpec,loadout?:[ActiveCardId,ActiveCardId],openStrategies=false,challengeCode?:string):Promise<boolean>{
    if(this.resetting||loadout&&!validLoadout(loadout))return false;
    const campaign=challengeCode===undefined?null:parseCampaign(challengeCode);
    if(challengeCode!==undefined&&(!campaign||temporary||!openStrategies||mapId!==TEMPLATE_MAPS[campaign.topology.template]||JSON.stringify(topology)!==JSON.stringify(campaign.topology)||this.matchDuration!==campaign.durationMs||this.aiDifficulty!==campaign.difficulty)){this.options.notify('战役令与当前赛制不符，请重新载入');return false;}
    const p=this.profile,map=MAPS[mapId];
    if(!p&&!temporary)return false;
    if(!map.tutorial&&(!p?.tutorialFirstWins.includes('L01')||p.activeMatch||p.choice?.state==='pending'||(p.latestResult&&!p.latestResult.resultAcknowledged))){this.primary();return false;}
    if(map.tutorial&&!temporary&&p&&!lessonOpen(p,mapId)){this.options.notify('请先通关上一课');return false;}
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
      const options=openStrategies?this.formalOptions(d,topology,campaign):{
        firstDragCompleted:d.firstDragCompleted,passives:d.passiveLevels,inventory:d.activeInventory,topology,
        ...(loadout?{ruleRevision:'1.7' as const,loadout}:{}),
      };
      d.activeMatch={battle:createBattle(mapId,{id,...options}),
        modeId:map.tutorial?'tutorial':'arena-four',rankedCommitment:!map.tutorial,meritPolicy:'tiered-v2',realStartedAt:now,startWeekId:d.weekId};
      if(openStrategies)d.activeMatch.review=newBattleReview(d.activeMatch.battle);
      if(challengeCode)d.activeMatch.challengeCode=challengeCode;
    });
    this.enteringBattle--;
    if(ok&&version===this.practiceVersion&&!this.temporary){this.inputSequence=0;this.checkpoint=0;this.page='battle';if(presentationVersion===this.presentationVersion)this.options.present?.({kind:'passive-start',matchId:this.match!.battle.id});}return ok;
  }
  async action(input:PlayerAction):Promise<boolean>{
    const match=this.match;if(!match||this.page!=='battle')return false;
    const action={...input,faction:'P' as const,sequence:(this.inputSequence=Math.max(this.inputSequence,factionOf(match.battle,'P')!.lastActionSequence)+1)} as BattleAction;
    if(this.temporary){const r=applyBattleAction(match.battle,action);if(r.ok)this.options.events(r.events);else this.options.notify(r.reason);return r.ok;}
    const id=match.battle.id,version=this.practiceVersion;let events:BattleEvent[]=[];
    const ok=await this.transaction(p=>{
      if(p.activeMatch?.battle.id!==id)throw new ActionRejected('对局已变化');
      const owners=new Map(p.activeMatch.battle.camps.map(c=>[c.id,c.owner]));
      const r=applyBattleAction(p.activeMatch.battle,action);if(!r.ok)throw new ActionRejected(r.reason);
      observeReview(p.activeMatch.review,owners,r.events);
      events=r.events;p.firstDragCompleted ||= p.activeMatch.battle.hasPlayerDispatch;
      if(p.activeMatch.modeId==='arena-four')p.activeInventory={...factionOf(p.activeMatch.battle,'P')!.inventory};
    });if(ok&&version===this.practiceVersion&&this.match?.battle.id===id&&this.page==='battle')this.options.events(events);return ok;
  }
  tick(deltaMs:number):void {
    if(this.busy||this.page!=='battle'||!this.match||(!this.temporary&&this.error))return;
    const now=this.options.now();
    if(!this.temporary&&now-this.timeCheck>=1000){this.timeCheck=now;
      if(weekIdAt(now)!==this.profile!.weekId){void this.transaction(()=>{});return;}
    }
    const b=this.match.battle;if(b.status!=='running')return;
    try{
      this.finale.observe(b);
      const before=b.gameMs;
      const owners=new Map(b.camps.map(c=>[c.id,c.owner]));
      const events=advanceSimulation(b,b.gameMs+Math.max(0,Math.min(250,Math.floor(deltaMs))));observeReview(this.match.review,owners,events);this.finale.observe(b);this.options.events(events.filter(e=>e.type!=='result'));
      if(b.deadlineMs!==null&&before<b.deadlineMs-30000&&b.gameMs>=b.deadlineMs-30000)this.options.notify('还剩 30 秒：到时城多者胜，同城数比兵力');
      if(b.result){void this.finish(events.filter(e=>e.type==='result'));return;}
      if(!this.temporary&&b.gameMs-this.checkpoint>=5000){this.checkpoint=b.gameMs;void this.transaction(()=>{});}
    }catch(e){this.fail(e,this.match);}
  }
  private async finish(events:BattleEvent[]=[],match:Match|null=this.match):Promise<void>{
    if(!match)return;
    if(match===this.temporary){this.page='result';this.options.events(events);return;}
    const id=match.battle.id,version=this.practiceVersion;
    const settledAt=this.options.now();
    if(await this.transaction(p=>{settleMatch(p,id,settledAt,'natural',this.options.random);},settledAt)&&version===this.practiceVersion&&!this.temporary){this.page='result';this.options.events(events);}
  }
  async pause(destination:Page='pause'):Promise<void>{
    if(this.temporary){
      if(this.match?.battle.status==='running')this.match.battle.status='paused';
      if(destination==='home'){this.temporary=null;this.page=this.profile?'home':'recovery';}else this.page=destination;
      return;
    }
    if(this.error){this.page='recovery';return;}
    const version=this.practiceVersion;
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
  async acknowledge(destination:Page='home'):Promise<void>{
    if(this.temporary){this.temporary=null;this.page=this.profile?destination:'recovery';return;}
    const version=this.practiceVersion;
    if(await this.transaction(p=>{if(p.latestResult)p.latestResult.resultAcknowledged=true;})&&version===this.practiceVersion&&!this.temporary)this.page=destination;
  }
  async claim(id:CardId):Promise<void>{
    const choiceId=this.profile?.choice?.choiceId;if(!choiceId)return;
    const banner=BANNERS.find(b=>b.id===id),wasOpen=banner&&this.profile?.cosmetics&&bannerOpen(this.profile.cosmetics,banner.id);
    const version=this.practiceVersion,presentationVersion=this.presentationVersion;let before:number|null=null;
    if(await this.transaction(p=>{if(id in p.passiveLevels)before=p.passiveLevels[id as PassiveCardId];if(!claimChoice(p,choiceId,id,this.options.now()))throw new ActionRejected('本次选择已处理或已到期');})&&version===this.practiceVersion&&!this.temporary){
      this.options.notify(banner&&!wasOpen&&this.profile?.cosmetics&&bannerOpen(this.profile.cosmetics,banner.id)?`解锁${banner.name}，可在衣柜装备`:'战赏已领');this.page='home';
      const p=this.profile,after=p?.passiveLevels[id as PassiveCardId];
      if(presentationVersion===this.presentationVersion&&before!==null&&after===before+1&&p?.choice?.choiceId===choiceId&&p.choice.state==='claimed'&&p.choice.weekId===p.weekId)this.options.present?.({kind:'passive-claim',choiceId,cardId:id as PassiveCardId,before,after});
    }
  }
  async abandonChoice():Promise<void>{const version=this.practiceVersion;if(await this.transaction(p=>{if(p.choice?.state==='pending')p.choice.state='abandoned';if(p.latestResult)p.latestResult.resultAcknowledged=true;})&&version===this.practiceVersion&&!this.temporary)this.page='home';}
  async forfeit():Promise<void>{
    if(this.temporary){this.temporary=null;this.page=this.profile?'lessons':'recovery';return;}
    const id=this.match?.battle.id,version=this.practiceVersion;if(!id)return;
    let showResult=false;
    if(await this.transaction(p=>{const result=settleMatch(p,id,this.options.now(),'forfeit',this.options.random);showResult=result.settlementKind==='natural'&&!result.resultAcknowledged;})&&version===this.practiceVersion&&!this.temporary)this.page=showResult?'result':'home';
  }
  async setting(key:keyof Profile['settings']):Promise<void>{await this.transaction(p=>{p.settings[key]=!p.settings[key];});}
  async recover():Promise<void>{
    if(this.resetting||!this.backup)return;const done=this.trackMaintenance();this.busy++;
    try{await this.store.recoverBackup(this.backup,this.options.now());this.backup=null;this.error='';await this.load();}catch(e){this.fail(e);}finally{done();this.busy--;}
  }
  async acknowledgeWeeklyHonors(weekId:string):Promise<boolean>{
    if(this.busy||this.error||!this.profile?.weeklyHonors||this.profile.weeklyHonors.weekId!==weekId)return false;
    if(this.profile.weeklyHonors.acknowledged)return true;
    return this.transaction(p=>{if(p.weeklyHonors?.weekId===weekId)p.weeklyHonors.acknowledged=true;});
  }
  async reset():Promise<void>{
    if(this.resetting)return;this.resetting=true;this.busy++;await Promise.all(this.maintenance);await this.queue;this.temporary=null;
    try{const e=await this.store.reset(freshProfile(this.options.now(),this.generation()),this.options.now());this.profile=e.data;this.error='';this.backup=null;this.page='home';this.inputSequence=0;}
    catch(e){this.fail(new Error('清除未完成，请重新读取确认；部分本地记录可能已清除。',{cause:e}));}finally{this.resetting=false;this.busy--;}
  }
  get nextMap():MapId{return nextFormalMap(this.profile?.formalCompleted??0);}
}
