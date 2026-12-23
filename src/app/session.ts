import {advanceSimulation} from '../core/ai.ts';
import {applyBattleAction,createBattle,factionOf} from '../core/battle.ts';
import {careerStage,nextField} from '../core/conquest.ts';
import {AIM_SPEED_PERCENT} from '../core/pace.ts';
import {activeDailyBuffs,isDailyBuffId,localDayKey,type DailyBuffId} from '../core/daily-buffs.ts';
import {accessKind,availableStrategies,canGrantTemporaryCard,CARDS,claimChoice,drawSharedStrategy,freshProfile,grantAssistCard,grantTemporaryCard,INTERSTITIAL_GAMES,purchaseStrategy,rankPointsOf,removeSpentOrders,rerollChoice,settleMatch,strategyLoadoutOf,temporaryChoices,type Profile,type RewardId,type Settlement} from '../core/progress.ts';
import {applyRankOutcome} from '../core/ranks.ts';
import {isBattlefield,TEMPLATE_MAPS,type Battlefield} from '../core/topology.ts';
import type {ActiveCardId,BattleAction,BattleEvent} from '../core/types.ts';
import {AD_CONFIG,adUnitId,createAdService,type AdService} from '../platform/ads.ts';
import {GAME_TITLE} from '../game-title.ts';
import { RecoveryError, SaveStore } from './storage.ts';
import type { Envelope, StoragePort } from './storage.ts';

export type Page='loading'|'home'|'battle'|'pause'|'result'|'guide'|'shop'|'settings'|'recovery';
export type PlayerAction=BattleAction extends infer A ? A extends BattleAction ? Omit<A,'sequence'|'faction'> : never : never;
export interface SessionOptions {
  storage:StoragePort;now:()=>number;random:()=>number;
  notify:(message:string)=>void;events:(events:BattleEvent[])=>void;
  ads?:AdService;
  shareResult?:(title:string)=>Promise<'completed'|'confirm'|'cancelled'|'unavailable'>;
}
const INTERSTITIAL_COOLDOWN_MS=3*60_000;
class ActionRejected extends Error {}
export class GameSession {
  profile:Profile|null=null;
  page:Page='loading';
  returnPage:Page='home';
  busy=0;
  error='';
  recoveryKind:RecoveryError['kind']='integrity';
  get recoveryMessage():string{
    switch(this.recoveryKind){
      case 'clock':return '设备时间异常。请校准日期和时间后重新读取，无需清除存档。';
      case 'write':return '本次保存未成功。请检查设备剩余空间，释放空间后重新读取。';
      case 'read':return '暂时无法确认本地记录。请先重新读取，避免重复操作或清除存档。';
      case 'reset':return '清除未完成，部分记录可能已清除。请重新读取确认。';
      case 'integrity':return this.backup?'存档校验异常。请先重新读取，仍有问题可恢复备份。':'存档校验异常，请尝试重新读取，原有记录已为您保留。';
    }
  }
  backup:Envelope|null=null;
  savedAt:number|null=null;
  restorationVersion=0;
  private store:SaveStore;
  private options:SessionOptions;
  private ads?:AdService;
  private videoPending=false;
  private sharing=false;
  private shareDialog?:Settlement;
  private videoMatchId?:string;
  private queue:Promise<unknown>=Promise.resolve();
  private checkpoint=0;
  private inputSequence=0;
  private upgradedMatchId?:string;
  private generationCounter=0;
  private enteringBattle=0;
  private resetting=false;
  private maintenance=new Set<Promise<void>>();
  constructor(options:SessionOptions){
    this.options=options;this.store=new SaveStore(options.storage);this.ads=options.ads;
  }
  private field?:Battlefield;
  get match(){return this.profile?.activeMatch??null;}
  get hasPlayerUpgrade():boolean{return this.upgradedMatchId!==undefined&&this.upgradedMatchId===this.match?.battle.id;}
  get now(){return Math.max(this.options.now(),this.profile?.maxObservedTime??0);}
  private rollField(){return nextField(this.options.random,this.field??this.profile?.lastField,this.profile??undefined);}
  get preview(){return this.field??=this.rollField();}
  get available(){return this.profile?availableStrategies(this.profile,this.now):[];}
  get strategyLoadout(){return this.profile?strategyLoadoutOf(this.profile,this.now):[];}
  get dailyBuffs():Partial<Record<DailyBuffId,number>>{return this.profile?activeDailyBuffs(this.profile.dailyBuffs,this.now):{};}
  reroll():boolean{
    if(this.busy||this.page!=='home'||!this.profile||this.match||this.profile.choice)return false;
    this.field=this.rollField();
    return true;
  }
  async buyStrategy(id:RewardId):Promise<boolean>{
    if(this.busy||this.page!=='shop'||!this.profile)return false;
    const day=localDayKey(this.now),matchId=this.profile.shop?.matchId;
    return this.transaction(p=>{
      if(isDailyBuffId(id)&&localDayKey(p.maxObservedTime)!==day)throw new ActionRejected('日卡已重置，请重新确认');
      if(this.page!=='shop'||matchId!==p.shop?.matchId||!purchaseStrategy(p,id,p.maxObservedTime))throw new ActionRejected('当前无法购买该策略');
    });
  }
  private generation():string{return `${this.options.now().toString(36)}-${Math.floor(this.options.random()*4294967296).toString(36)}-${++this.generationCounter}`;}
  private trackMaintenance():()=>void {
    let done:()=>void=()=>{};const pending=new Promise<void>(resolve=>{done=resolve;});this.maintenance.add(pending);
    return ()=>{this.maintenance.delete(pending);done();};
  }
  async load():Promise<void>{
    if(this.resetting)return;
    const done=this.trackMaintenance();
    this.busy++;this.error='';this.backup=null;
    try{
      const loaded=await this.store.load();
      if(loaded.kind==='recovery'){this.backup=loaded.backup;throw new RecoveryError(loaded.readFailed?'read':'integrity',loaded.reason);}
      if(loaded.kind==='empty'){
        const p=freshProfile(this.options.now(),this.generation());const e=await this.store.save(p,this.options.now(),true);this.profile=e.data;this.savedAt=e.writtenAt;
      }else{this.profile=loaded.envelope.data;this.savedAt=loaded.envelope.writtenAt;}
      const p=this.profile;
      this.resetAim();
      this.field=undefined;
      this.checkpoint=this.inputSequence=0;
      if(p.activeMatch){
        removeSpentOrders(p);
        const b=p.activeMatch.battle;
        if(isBattlefield(b.topology))this.field=b.topology;
        this.checkpoint=b.gameMs;
        this.inputSequence=factionOf(b,'P')!.lastActionSequence;
        if(b.result)await this.finish();
        else{b.status='paused';this.page='pause';}
      }else this.page=p.latestResult?'result':'home';
      this.restorationVersion++;
    }catch(e){this.fail(e);}finally{done();this.busy--;}
  }
  enterRecovery(kind:RecoveryError['kind'],message:string):void{
    this.aimElapsed(0,false);
    this.recoveryKind=kind;
    this.error=message;
    if(this.match?.battle.status==='running')this.match.battle.status='paused';
    this.page='recovery';
  }
  private fail(e:unknown):void{
    this.enterRecovery(e instanceof RecoveryError?e.kind:'integrity',e instanceof Error?e.message:'操作未完成');
  }
  private transaction(work:(p:Profile)=>void):Promise<boolean>{
    if(this.resetting)return Promise.resolve(false);
    this.busy++;
    const task=this.queue.then(async()=>{
      // A queued pause after a failed write must retain the original recovery guidance.
      if(this.error)throw new RecoveryError(this.recoveryKind,this.error);
      if(!this.profile)throw new Error('存档尚未载入');
      const p=JSON.parse(JSON.stringify(this.profile)) as Profile;
      p.maxObservedTime=Math.max(this.options.now(),p.maxObservedTime);
      work(p);
      const e=await this.store.save(p,this.options.now(),true);this.profile=e.data;this.savedAt=e.writtenAt;
      return true;
    }).catch(e=>{if(e instanceof ActionRejected)this.options.notify(e.message);else this.fail(e);return false;}).finally(()=>{this.busy--;});
    this.queue=task;return task;
  }

  async startFormal():Promise<boolean>{
    if(!this.profile||this.match||this.busy||this.profile.choice)return false;
    return this.begin(this.preview);
  }
  async restart():Promise<boolean>{
    if(this.busy||this.page!=='pause'||this.match?.battle.status!=='paused')return false;
    const topology=isBattlefield(this.match.battle.topology)?this.match.battle.topology:this.preview;
    return this.begin(topology,{restartId:this.match.battle.id});
  }
  async replay(reward?:RewardId):Promise<boolean>{
    const r=this.profile?.latestResult;
    if(this.busy||this.page!=='result'||!r)return false;
    return this.begin(this.rollField(),{reward});
  }
  get adPending(){return this.videoPending;}
  get sharePending(){return this.sharing;}
  get shareEnabled(){
    return AD_CONFIG.enabled===true&&!!this.options.shareResult&&this.page==='result'&&
      !!this.profile?.latestResult&&!this.match&&!this.error;
  }
  get sharePrompt(){
    const r=this.profile?.latestResult;
    return this.shareEnabled&&r&&this.shareDialog===r?(r.shareCard?'reward':'confirm'):null;
  }
  closeShare(){this.shareDialog=undefined;}
  async shareForDraw():Promise<boolean>{
    const r=this.profile?.latestResult,share=this.options.shareResult;
    if(!r||!share||!this.shareEnabled||this.busy||this.sharePrompt||r.shareCard)return false;
    this.sharing=true;this.busy++;
    try{
      const title=r.won?`我在《${GAME_TITLE}》攻下了最后一城，来一决高下！`:`《${GAME_TITLE}》我没守住最后一座城，换你来试试！`;
      const outcome=await share(title);
      if(!this.shareEnabled||this.resetting||this.busy!==1||this.profile?.latestResult!==r)return false;
      if(outcome==='confirm'){this.shareDialog=r;return false;}
      if(outcome==='completed')return await this.saveDraw(r);
      if(outcome==='unavailable')this.options.notify('转发暂不可用，请稍后重试');
      return false;
    }catch{
      if(this.profile?.latestResult===r&&this.shareEnabled)this.options.notify('转发未完成，请重试');
      return false;
    }finally{this.sharing=false;this.busy--;}
  }
  async confirmShare():Promise<boolean>{
    if(this.busy||this.sharePrompt!=='confirm'||!this.shareDialog)return false;
    const r=this.shareDialog;
    this.closeShare();
    return this.saveDraw(r);
  }
  private async saveDraw(r:Settlement):Promise<boolean>{
    const ok=await this.transaction(p=>{
      if(!this.shareEnabled||this.profile?.latestResult!==r||!drawSharedStrategy(p,r.matchId,this.options.random))
        throw new ActionRejected('本局暂时无法抽卡');
    });
    if(ok)this.shareDialog=this.profile!.latestResult!;
    return ok;
  }
  private get videoNotice(){return this.ads?.mode==='mock'?'模拟完播，':'';}
  get canRerollRewards():boolean{
    const choice=this.profile?.choice,r=this.profile?.latestResult;
    return !!adUnitId('reroll')&&this.page==='result'&&!!r?.won&&!r.claimed&&choice?.id===r.matchId&&!choice.rerolled;
  }
  get canAssistReplay():boolean{
    return !!adUnitId('assist')&&this.page==='result'&&this.profile?.latestResult?.won===false&&!this.profile.choice&&!this.profile.latestResult.claimed;
  }
  get battleOffers():ActiveCardId[]{
    return adUnitId('battle')&&this.page==='pause'&&this.match?temporaryChoices(this.match):[];
  }
  rerollRewards(){return this.watchReward({placement:'reroll'});}
  assistReplay(){return this.watchReward({placement:'assist'});}
  requestBattleCard(card:ActiveCardId,replace?:ActiveCardId){
    return this.watchReward({placement:'battle',card,replace});
  }
  private async watchReward(request:{placement:'reroll'|'assist'}|{placement:'battle';card:ActiveCardId;replace?:ActiveCardId}):Promise<boolean>{
    const {placement}=request,current=this.profile,unit=adUnitId(placement);
    const id=placement==='battle'?current?.activeMatch?.battle.id:current?.latestResult?.matchId;
    if(!unit||!id||this.busy||this.videoPending||this.error)return false;
    const eligible=()=>request.placement==='battle'
      ?this.page==='pause'&&!!this.match&&this.match.battle.id===id&&canGrantTemporaryCard(this.match,request.card,request.replace)
      :placement==='reroll'?this.canRerollRewards:this.canAssistReplay;
    if(!eligible())return false;
    this.videoPending=true;this.busy++;
    try{
      const ads=this.ads??=createAdService();
      const result=await ads.watch(placement,id+':'+placement);
      // Recheck the exact slot and saved match after the platform returns from video.
      if(adUnitId(placement)!==unit||this.profile!==current||this.resetting||this.busy!==1||this.error||!eligible())return false;
      if(result!=='completed'){
        this.options.notify(result==='cancelled'?'视频未看完，未领取奖励':'视频暂时无法播放，请稍后再试');
        return false;
      }
      this.videoMatchId=id;
      if(request.placement==='battle'){
        const ok=await this.transaction(p=>{
          if(p.activeMatch?.battle.id!==id||!grantTemporaryCard(p.activeMatch,request.card,request.replace))
            throw new ActionRejected('本局可用的策略卡已变化');
        });
        if(ok)this.options.notify(this.videoNotice+'「'+CARDS[request.card].name+'」已上阵，仅本局可用');
        return ok;
      }
      if(placement==='assist')return await this.begin(this.rollField(),{assistId:id});
      const ok=await this.transaction(p=>{
        if(!rerollChoice(p,id,this.options.random))throw new ActionRejected('本局无法再换一批奖励');
      });
      if(ok)this.options.notify(this.videoNotice+'已换一批策略');
      return ok;
    }catch{
      this.options.notify('视频暂时无法播放，请稍后再试');
      return false;
    }finally{
      this.videoPending=false;this.busy--;
    }
  }
  // Freeze the type of access for this match. A pass can expire during play.
  private async begin(topology:Battlefield,{restartId,reward,assistId}:{
    restartId?:string;reward?:RewardId;assistId?:string;
  }={}):Promise<boolean>{
    const mapId=TEMPLATE_MAPS[topology.template];
    let assistName='';
    this.enteringBattle++;
    const ok=await this.transaction(p=>{
      if(reward&&!claimChoice(p,p.choice?.id??'',reward,p.maxObservedTime))throw new ActionRejected('请选择本局奖励');
      if(p.activeMatch?.battle.id!==restartId||p.choice)throw new ActionRejected('当前无法开战');
      if(restartId)p.rankPoints=applyRankOutcome(rankPointsOf(p),false);
      if(assistId){
        const assist=grantAssistCard(p,assistId,p.maxObservedTime,this.options.random);
        if(!assist)throw new ActionRejected('当前无法领取助力卡');
        assistName=CARDS[assist].name;
      }
      const firstBattle=p.nextMatchSequence===1&&!p.wonBefore;
      const id=p.generation+'-'+p.nextMatchSequence++;
      const strategyLoadout=strategyLoadoutOf(p,p.maxObservedTime);
      delete p.manualLoadout;
      p.strategyLoadout=strategyLoadout;
      p.lastField=topology;
      const playerBuffs=activeDailyBuffs(p.dailyBuffs,p.maxObservedTime);
      const battle=createBattle(mapId,{id,topology,strategyLoadout,playerBuffs,aiStage:topology.pool?undefined:careerStage(p.careerWins)});
      const cardKinds=Object.fromEntries(strategyLoadout.map(key=>[key,accessKind(p.strategies[key],p.maxObservedTime)]));
      p.activeMatch={battle,firstBattle,cardKinds,chargeOnUse:true};
      p.latestResult=null;
    });
    this.enteringBattle--;
    if(ok){
      this.field=topology;
      this.resetAim();
      this.inputSequence=this.checkpoint=0;
      this.page='battle';
      if(assistName)this.options.notify(this.videoNotice+'获得「'+assistName+'」次卡');
    }
    return ok;
  }
  async action(input:PlayerAction):Promise<boolean>{
    return this.actions([input]);
  }
  async actions(inputs:readonly PlayerAction[]):Promise<boolean>{
    const match=this.match;if(!match||this.page!=='battle'||!inputs.length)return false;
    let seq=Math.max(this.inputSequence,factionOf(match.battle,'P')!.lastActionSequence);
    const batch=inputs.map(input=>({...input,faction:'P' as const,sequence:++seq}) as BattleAction);
    this.inputSequence=seq;
    const id=match.battle.id;
    let events:BattleEvent[]=[];
    let upgraded=false;
    const ok=await this.transaction(p=>{
      if(p.activeMatch?.battle.id!==id)throw new ActionRejected('对局已变化');
      const current=p.activeMatch;
      const collected:BattleEvent[]=[];
      let applied=0,firstReason='';
      for(const action of batch){
        const card=action.kind==='card'?action.cardId:action.kind==='dispatch'&&action.march?'march':null;
        const stock=card&&current.chargeOnUse&&current.cardKinds?.[card]==='charges'?p.strategies[card]:null;
        if(stock&&stock.charges<1){if(!firstReason)firstReason='策略次数不足';continue;}
        const r=applyBattleAction(current.battle,action);
        if(!r.ok){if(!firstReason)firstReason=r.reason;continue;}
        applied++;
        // Cast, debit and removal commit together, including a march attached to dispatch.
        if(stock){
          stock.charges--;
          if(!stock.charges)removeSpentOrders(p);
        }
        if(action.kind==='upgrade')upgraded=true;
        collected.push(...r.events);
      }
      if(!applied)throw new ActionRejected(firstReason||'当前无法执行该操作');
      events=collected;
    });
    if(ok&&this.match?.battle.id===id){
      if(upgraded)this.upgradedMatchId=id;
      if(this.page==='battle')this.options.events(events);
    }
    return ok;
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
    if(!b||this.page!=='battle'){this.fastForward=false;return false;}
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
    // Double only the part of the frame outside the aim window, including its expiry frame.
    const extra=this.fastForward?Math.max(0,Math.min(elapsed,-left)):0;
    const scaled=(elapsed+extra)*100-slow*(100-AIM_SPEED_PERCENT)+this.aimRemainder;
    this.aimRemainder=scaled%100;
    return Math.floor(scaled/100);
  }
  tick(deltaMs:number,aiming=false):void {
    if(this.busy||this.error||!Number.isFinite(deltaMs)||this.page!=='battle'||!this.match)return;
    const b=this.match.battle;
    if(b.status!=='running')return;
    try{
      const elapsed=Math.max(0,Math.min(250,Math.floor(deltaMs)));
      const slow=aiming&&this.profile?.settings.slowAim!==false;
      const step=this.aimElapsed(elapsed,slow);
      const events=advanceSimulation(b,b.gameMs+step);
      this.options.events(events.filter(e=>e.type!=='result'));
      if(b.result){void this.finish(events.filter(e=>e.type==='result'));return;}
      if(b.gameMs-this.checkpoint>=5000){this.checkpoint=b.gameMs;void this.transaction(()=>{});}
    }catch(e){this.fail(e);}
  }
  private async finish(events:BattleEvent[]=[]):Promise<void>{
    const id=this.match!.battle.id;
    if(await this.transaction(p=>{
      const fresh=p.latestResult?.matchId!==id;
      settleMatch(p,id,this.options.random);
      if(fresh&&adUnitId('interstitial')){
        const cooldown=p.adBreak??={games:0,lastAtMs:0};
        cooldown.games=Math.min(INTERSTITIAL_GAMES,cooldown.games+1);
      }
    })){
      this.page='result';this.options.events(events);
    }
  }
  async pause(destination:Page='pause'):Promise<void>{
    this.aimElapsed(0,false);
    if(this.error){this.page='recovery';return;}
    if(this.match?.battle.result){await this.queue;return;}
    if(!this.match&&!this.enteringBattle)return;
    this.page='pause';
    if(await this.transaction(p=>{if(p.activeMatch)p.activeMatch.battle.status='paused';}))this.page=destination;
  }
  async suspend(){if(this.page==='battle'||this.enteringBattle)await this.pause();}
  async resume():Promise<void>{
    if(!this.match||this.busy||this.match.battle.status!=='paused')return;
    this.enteringBattle++;
    const ok=await this.transaction(p=>{p.activeMatch!.battle.status='running';});
    this.enteringBattle--;
    if(ok)this.page='battle';
  }
  async claim(rewardId:RewardId):Promise<boolean>{
    const id=this.profile?.choice?.id;
    if(!id||this.busy)return false;
    return this.transaction(p=>{
      if(!claimChoice(p,id,rewardId,p.maxObservedTime))throw new ActionRejected('请选择本局奖励');
    });
  }
  async acknowledge(reward?:RewardId){
    if(this.busy||!this.profile?.latestResult)return;
    const skipAd=this.profile.choice?.rerolled||this.profile.latestResult.battleVideo||this.videoMatchId===this.profile.latestResult.matchId;
    if(await this.transaction(p=>{
      if(reward&&!claimChoice(p,p.choice?.id??'',reward,p.maxObservedTime))throw new ActionRejected('请选择本局奖励');
      if(p.choice)throw new ActionRejected('请先选择一张策略卡');
      p.latestResult=null;
    })){
      this.field=this.rollField();
      this.page='home';
      if(!skipAd&&adUnitId('interstitial'))await this.homeInterstitial();
    }
  }
  private async homeInterstitial():Promise<void>{
    const profile=this.profile,cooldown=profile?.adBreak;
    if(!cooldown||cooldown.games<INTERSTITIAL_GAMES||
      (cooldown.lastAtMs>0&&this.now-cooldown.lastAtMs<=INTERSTITIAL_COOLDOWN_MS))return;
    // Never force the player to wait on the home screen for an interstitial.
    const eligible=()=>!!adUnitId('interstitial')&&this.page==='home'&&this.profile===profile&&!this.busy&&!this.error;
    if(!eligible())return;
    const ads=this.ads??=createAdService();
    let shown=false;
    try{shown=await ads.showInterstitial(eligible);}catch{return;}
    if(shown&&eligible())await this.transaction(p=>{p.adBreak={games:0,lastAtMs:p.maxObservedTime};});
  }
  async forfeit(){
    if(this.busy||!this.match||this.match.battle.result)return;
    if(await this.transaction(p=>{p.rankPoints=applyRankOutcome(rankPointsOf(p),false);p.activeMatch=null;})){this.field=this.rollField();this.page='home';}
  }
  async setting(key:keyof Profile['settings']){
    await this.transaction(p=>{p.settings[key]=!p.settings[key];});
  }
  async recover():Promise<void>{
    if(this.resetting||!this.backup)return;const done=this.trackMaintenance();this.busy++;
    try{await this.store.recoverBackup(this.backup,this.options.now());this.backup=null;this.error='';await this.load();}catch(e){this.fail(e);}finally{done();this.busy--;}
  }
  async reset():Promise<void>{
    if(this.resetting)return;this.resetting=true;this.busy++;await Promise.all(this.maintenance);await this.queue;
    try{const e=await this.store.reset(freshProfile(this.options.now(),this.generation()),this.options.now());this.profile=e.data;this.error='';this.backup=null;this.field=undefined;this.page='home';this.inputSequence=0;}
    catch(e){this.fail(new RecoveryError('reset','清除未完成，请重新读取确认；部分本地记录可能已清除。',{cause:e}));}finally{this.resetting=false;this.busy--;}
  }
}
