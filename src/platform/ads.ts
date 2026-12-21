export interface AdConfig {
  enabled:boolean;
  rewardedVideoUnitId:string;
  assistVideoUnitId:string;
  battleVideoUnitId:string;
  interstitialUnitId:string;
}
export const AD_CONFIG:AdConfig={
  enabled:false,
  rewardedVideoUnitId:'', // 胜利换策
  assistVideoUnitId:'',   // 战败助力
  battleVideoUnitId:'',   // 暂停页本局策略
  interstitialUnitId:'',  // 结算回首页
};

export type AdPlacement='reroll'|'assist'|'battle';
const unitKeys={
  reroll:'rewardedVideoUnitId',assist:'assistVideoUnitId',
  battle:'battleVideoUnitId',interstitial:'interstitialUnitId',
} as const;
/** UI and both runtimes must agree on whether this specific placement exists. */
export function adUnitId(placement:AdPlacement|'interstitial',config=AD_CONFIG):string{
  if(config.enabled!==true)return '';
  const id=config[unitKeys[placement]];
  return typeof id==='string'?id.trim():'';
}

export type AdOutcome='completed'|'cancelled'|'unavailable';
export interface AdService {
  readonly mode:'mock'|'native';
  watch(placement:AdPlacement,requestId:string):Promise<AdOutcome>;
  showInterstitial(canShow?:()=>boolean):Promise<boolean>;
}

const ALWAYS_VISIBLE=()=>true;
export class MockAdService implements AdService {
  readonly mode='mock' as const;
  private outcome:AdOutcome;
  private config?:AdConfig;
  private isVisible:()=>boolean;
  constructor(outcome:AdOutcome='completed',config?:AdConfig,isVisible=ALWAYS_VISIBLE){
    this.outcome=outcome;this.config=config;this.isVisible=isVisible;
  }
  private async simulate(placement:AdPlacement|'interstitial'):Promise<AdOutcome>{
    if(!this.config)return this.outcome; // Explicitly injected test double.
    const id=adUnitId(placement,this.config);
    if(!id||!this.isVisible())return 'unavailable';
    await Promise.resolve();
    return id===adUnitId(placement,this.config)&&this.isVisible()?this.outcome:'unavailable';
  }
  watch(placement:AdPlacement,_requestId:string):Promise<AdOutcome>{return this.simulate(placement);}
  async showInterstitial(canShow=ALWAYS_VISIBLE):Promise<boolean>{
    return await this.simulate('interstitial')==='completed'&&canShow();
  }
}

type CloseListener=(res?:{isEnded?:boolean})=>void;
interface NativeAd {
  onLoad(listener:()=>void):void;
  onError(listener:()=>void):void;
  onClose(listener:CloseListener):void;
  offLoad?(listener:()=>void):void;
  offError?(listener:()=>void):void;
  offClose?(listener:CloseListener):void;
  load?():Promise<unknown>;
  show():Promise<unknown>;
  destroy?():void;
}
export interface WeChatAdPort {
  createRewardedVideoAd?(options:{adUnitId:string;multiton:true;disableFallbackSharePage:true}):NativeAd;
  createInterstitialAd?(options:{adUnitId:string}):NativeAd;
}

/** One set of callbacks per presentation. Only a confirmed show followed by a
 * full video close can result in a reward, even if the SDK settles out of order. */
function present(ad:NativeAd,video:boolean,canShow:()=>boolean,onShown?:()=>void):Promise<AdOutcome>{
  return new Promise(resolve=>{
    let done=false,loading=false,started=false,shown=false,closed:AdOutcome|undefined;
    let timer=setTimeout(fail,video?12000:3000);
    function finish(outcome:AdOutcome){
      if(done)return;
      done=true;clearTimeout(timer);
      for(const release of [()=>ad.offLoad?.(onLoad),()=>ad.offError?.(fail),()=>ad.offClose?.(onClose),()=>ad.destroy?.()]){
        try{release();}catch{/* A failed cleanup must not strand the session. */}
      }
      resolve(outcome);
    }
    function fail(){
      // A visible interstitial counts towards the cooldown even if its close event is lost.
      finish(!video&&shown?'completed':'unavailable');
    }
    function onClose(res?:{isEnded?:boolean}){
      if(done||closed)return;
      if(!started){fail();return;}
      closed=!video||res?.isEnded===true?'completed':'cancelled';
      if(shown)finish(closed);
    }
    function onLoad(){
      if(done||started||loading)return;
      try{
        if(!canShow()){fail();return;}
        started=true;
        ad.show().then(()=>{
          if(done)return;
          shown=true;
          onShown?.();
          if(closed){finish(closed);return;}
          clearTimeout(timer);
          timer=setTimeout(fail,180000);
        },fail);
      }catch{fail();}
    }
    try{
      ad.onError(fail);
      if(done)return;
      ad.onClose(onClose);
      if(done)return;
      ad.onLoad(onLoad);
      // Earlier interstitial SDKs auto-load and only expose onLoad. When
      // load() exists wait for its promise, including a late rejection.
      if(!done&&!started&&ad.load){
        loading=true;
        ad.load().then(()=>{loading=false;onLoad();},fail);
      }
    }catch{fail();}
  });
}

export class WeChatAdService implements AdService {
  readonly mode='native' as const;
  private host:WeChatAdPort;
  private config:AdConfig;
  private isVisible:()=>boolean;
  private running=false;
  private nextAllowedAt=0;
  constructor(host:WeChatAdPort,config=AD_CONFIG,isVisible=ALWAYS_VISIBLE){
    this.host=host;this.config=config;this.isVisible=isVisible;
  }
  watch(placement:AdPlacement,_requestId:string):Promise<AdOutcome>{
    return this.run(placement,ALWAYS_VISIBLE);
  }
  showInterstitial(canShow=ALWAYS_VISIBLE):Promise<boolean>{
    // Persist the cooldown as soon as the SDK confirms display. Keep the service
    // locked and the close handler attached until dismissal, even in the background.
    return new Promise(resolve=>{
      void this.run('interstitial',canShow,resolve)
        .then(outcome=>resolve(outcome==='completed'),()=>resolve(false));
    });
  }
  private async run(placement:AdPlacement|'interstitial',canShow:()=>boolean,onShown?:(shown:boolean)=>void):Promise<AdOutcome>{
    const id=adUnitId(placement,this.config);
    if(!id||this.running||Date.now()<this.nextAllowedAt)return 'unavailable';
    const configured=()=>id===adUnitId(placement,this.config);
    const permitted=()=>configured()&&this.isVisible()&&canShow();
    this.running=true;
    try{
      if(!permitted())return 'unavailable';
      const video=placement!=='interstitial';
      // Request an isolated video so a stale close cannot complete the next request.
      const ad=video?this.host.createRewardedVideoAd?.({adUnitId:id,multiton:true,disableFallbackSharePage:true}):
        this.host.createInterstitialAd?.({adUnitId:id});
      if(!ad)return 'unavailable';
      const outcome=await present(ad,video,permitted,()=>onShown?.(configured()));
      return configured()?outcome:'unavailable';
    }catch{return 'unavailable';}
    finally{this.running=false;this.nextAllowedAt=Date.now()+1000;}
  }
}

export function createAdService(host?:WeChatAdPort,config=AD_CONFIG,isVisible=ALWAYS_VISIBLE):AdService{
  return host?new WeChatAdService(host,config,isVisible):new MockAdService('completed',config,isVisible);
}
