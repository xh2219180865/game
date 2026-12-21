import test from 'node:test';
import assert from 'node:assert/strict';
import {AD_CONFIG,adUnitId,createAdService,MockAdService,WeChatAdService,type WeChatAdPort} from '../src/platform/ads.ts';

const config={enabled:true,rewardedVideoUnitId:'reward',assistVideoUnitId:'assist',battleVideoUnitId:'battle',interstitialUnitId:'break'};
const flush=()=>new Promise<void>(resolve=>setImmediate(resolve));
function fixture(){
  const calls:string[]=[],loads=new Set<()=>void>(),errors=new Set<()=>void>();
  const closes=new Set<(res?:{isEnded?:boolean})=>void>();
  const ad={
    onLoad:(fn:()=>void)=>loads.add(fn),offLoad:(fn:()=>void)=>loads.delete(fn),
    onError:(fn:()=>void)=>errors.add(fn),offError:(fn:()=>void)=>errors.delete(fn),
    onClose:(fn:(res?:{isEnded?:boolean})=>void)=>closes.add(fn),
    offClose:(fn:(res?:{isEnded?:boolean})=>void)=>closes.delete(fn),
    async load(){calls.push('load');},async show(){calls.push('show');},destroy(){calls.push('destroy');},
  };
  const host:WeChatAdPort={
    createRewardedVideoAd(o){calls.push(o.adUnitId);assert.equal(o.multiton,true);assert.equal(o.disableFallbackSharePage,true);return ad;},
    createInterstitialAd(o){calls.push(o.adUnitId);return ad;},
  };
  return {host,ad,calls,loads,errors,closes,
    close:(res?:{isEnded?:boolean})=>closes.forEach(fn=>fn(res)),
    released(){assert.equal(loads.size+errors.size+closes.size,0);assert.equal(calls.at(-1),'destroy');}};
}

test('default config and explicit off switch do not touch the host, even with all IDs set',async()=>{
  assert.deepEqual(AD_CONFIG,{enabled:false,rewardedVideoUnitId:'',assistVideoUnitId:'',battleVideoUnitId:'',interstitialUnitId:''});
  const f=fixture(),disabled={...config,enabled:false};
  for(const service of [createAdService(f.host),createAdService(f.host,disabled),new WeChatAdService(f.host,disabled),createAdService(undefined,disabled)]){
    for(const placement of ['reroll','assist','battle'] as const)assert.equal(await service.watch(placement,'1'),'unavailable');
    assert.equal(await service.showInterstitial(),false);
  }
  assert.deepEqual(f.calls,[]);
});

test('blank or malformed IDs never show or simulate, even with the master switch enabled',async()=>{
  const f=fixture();
  for(const value of ['', '  ', null, undefined,42]){
    const id=value as string;
    const settings={enabled:true,rewardedVideoUnitId:id,assistVideoUnitId:id,battleVideoUnitId:id,interstitialUnitId:id};
    for(const host of [undefined,f.host]){
      const service=createAdService(host,settings);
      for(const placement of ['reroll','assist','battle'] as const){
        assert.equal(adUnitId(placement,settings),'');
        assert.equal(await service.watch(placement,'1'),'unavailable');
      }
      assert.equal(await service.showInterstitial(),false);
    }
  }
  assert.deepEqual(f.calls,[]);
});

test('one configured video enables only its own placement and blank slots do not start a cooldown',async()=>{
  const slots={reroll:'rewardedVideoUnitId',assist:'assistVideoUnitId',battle:'battleVideoUnitId'} as const;
  for(const key of ['reroll','assist','battle'] as const){
    const f=fixture(),settings={...AD_CONFIG,enabled:true,[slots[key]]:'  '+key+'-id  '};
    const browser=createAdService(undefined,settings),native=createAdService(f.host,settings);
    assert.ok(browser instanceof MockAdService);
    for(const service of [browser,native]){
      assert.equal(await service.showInterstitial(),false);
      for(const other of ['reroll','assist','battle'] as const){
        if(key!==other)assert.equal(await service.watch(other,'1'),'unavailable');
      }
    }
    assert.deepEqual(f.calls,[]);
    assert.equal(await browser.watch(key,'2'),'completed');
    const pending=native.watch(key,'3');await flush();f.close({isEnded:true});
    assert.equal(await pending,'completed');
    assert.deepEqual(f.calls,[key+'-id','load','show','destroy']);f.released();
  }
});

test('an interstitial ID alone cannot unlock a video in either runtime',async()=>{
  const f=fixture(),settings={...AD_CONFIG,enabled:true,interstitialUnitId:' break '};
  for(const host of [undefined,f.host]){
    const service=createAdService(host,settings);
    for(const placement of ['reroll','assist','battle'] as const)assert.equal(await service.watch(placement,'1'),'unavailable');
    assert.equal(await service.showInterstitial(),true);
  }
  f.close();assert.deepEqual(f.calls,['break','load','show','destroy']);f.released();
});

test('browser simulation respects visibility and current config, explicit test doubles remain injectable',async()=>{
  const settings={...config},service=createAdService(undefined,settings);
  assert.equal(await new MockAdService('cancelled').watch('battle','1'),'cancelled');
  assert.equal(await service.showInterstitial(()=>false),false);
  assert.equal(await createAdService(undefined,settings,()=>false).watch('battle','1'),'unavailable');
  const pending=service.watch('assist','1');settings.assistVideoUnitId='new';
  assert.equal(await pending,'unavailable');
  settings.enabled=false;
  assert.equal(await service.watch('reroll','2'),'unavailable');
  assert.equal(await service.showInterstitial(),false);
});

test('broken native SDKs never grant a simulated reward',async()=>{
  const f=fixture();
  const missing=createAdService({},config);
  assert.equal(await missing.watch('assist','1'),'unavailable');
  assert.equal(await createAdService({},config).showInterstitial(),false);
  const throws=createAdService({createRewardedVideoAd(){throw Error('unsupported');}},config);
  assert.equal(await throws.watch('assist','1'),'unavailable');
  const mixed=createAdService(f.host,{...config,interstitialUnitId:''});
  const pending=mixed.watch('reroll','2');await flush();f.close({isEnded:false});
  assert.equal(await pending,'cancelled');f.released();
});

test('a reward requires exactly true on the first close of a shown video',async()=>{
  for(const res of [undefined,{}, {isEnded:false},{isEnded:1},{isEnded:'true'},{isEnded:true}]){
    const f=fixture(),pending=createAdService(f.host,config).watch('assist','3');
    f.loads.forEach(fn=>fn());await flush();f.loads.forEach(fn=>fn());
    const old=[...f.closes][0]!;
    old(res as {isEnded?:boolean});old({isEnded:true});
    assert.equal(await pending,res?.isEnded===true?'completed':'cancelled');
    assert.deepEqual(f.calls,['assist','load','show','destroy']);f.released();
  }
});

test('SDK load and show rejections win against stale or premature success callbacks',async()=>{
  for(const phase of ['load','show','error','early-close'] as const){
    const f=fixture(),deferred=Promise.withResolvers<void>();
    if(phase==='load'||phase==='show')f.ad[phase]=()=>{f.calls.push(phase);return deferred.promise;};
    const pending=createAdService(f.host,config).watch('assist','4');
    if(phase==='load'){f.loads.forEach(fn=>fn());deferred.reject(Error('no inventory'));}
    if(phase==='show'){await flush();f.close({isEnded:true});deferred.reject(Error('show failed'));}
    if(phase==='error')f.errors.forEach(fn=>fn());
    if(phase==='early-close')f.close({isEnded:true});
    assert.equal(await pending,'unavailable');await flush();
    assert.equal(f.calls.includes('show'),phase==='show');f.released();
  }
});

test('synchronous SDK errors abort listener setup and a throwing cleanup cannot leave other hooks attached',async()=>{
  const f=fixture();
  f.ad.onError=fn=>{f.errors.add(fn);fn();return f.errors;};
  f.ad.offLoad=()=>{throw Error('unsupported');};
  assert.equal(await createAdService(f.host,config).watch('reroll','4'),'unavailable');
  assert.deepEqual(f.calls,['reward','destroy']);f.released();
});

test('native requests exclude each other, throttle repeats and discard a prior close handler',async t=>{
  t.mock.timers.enable({apis:['Date'],now:10000});
  const f=fixture(),service=createAdService(f.host,config);
  const pending=service.watch('reroll','5');await flush();
  const stale=[...f.closes][0]!;
  t.mock.timers.tick(5000);
  assert.equal(await service.watch('assist','6'),'unavailable');
  assert.equal(await service.showInterstitial(),false);
  f.close({isEnded:true});assert.equal(await pending,'completed');f.released();
  t.mock.timers.tick(999);assert.equal(await service.watch('assist','6'),'unavailable');
  t.mock.timers.tick(1);
  const next=service.watch('assist','6');await flush();
  stale({isEnded:true});f.close({isEnded:false});
  assert.equal(await next,'cancelled');f.released();
  assert.equal(f.calls.filter(x=>x==='show').length,2);
});

test('background, changed page, changed ID or switch-off during loading cancels presentation',async()=>{
  for(const change of ['background','page','switch','id']){
    let foreground=true,home=true;
    const f=fixture(),settings={...config},service=createAdService(f.host,settings,()=>foreground);
    const pending=change==='page'?service.showInterstitial(()=>home):service.watch('reroll','7');
    if(change==='background')foreground=false;
    if(change==='page')home=false;
    if(change==='switch')settings.enabled=false;
    if(change==='id')settings.rewardedVideoUnitId='new';
    assert.equal(await pending,change==='page'?false:'unavailable');
    assert.ok(!f.calls.includes('show'));f.released();
  }
});

test('switching off or changing the active ID after show invalidates a successful video close',async()=>{
  for(const change of ['switch','id','other']){
    const f=fixture(),settings={...config},service=createAdService(f.host,settings);
    const pending=service.watch('battle','8');await flush();
    assert.deepEqual(f.calls,['battle','load','show']);
    if(change==='switch')settings.enabled=false;
    if(change==='id')settings.battleVideoUnitId='new';
    if(change==='other')settings.assistVideoUnitId='';
    f.close({isEnded:true});
    assert.equal(await pending,change==='other'?'completed':'unavailable');f.released();
  }
});

test('changing the interstitial ID while show is pending cannot confirm the stale placement',async()=>{
  const f=fixture(),settings={...config},shown=Promise.withResolvers<void>();
  f.ad.show=()=>{f.calls.push('show');return shown.promise;};
  const pending=createAdService(f.host,settings).showInterstitial();await flush();
  assert.deepEqual(f.calls,['break','load','show']);
  settings.interstitialUnitId='new';shown.resolve();
  assert.equal(await pending,false);f.close();f.released();
});

test('an auto-loading interstitial confirms display for cooldown before close, keeping the service locked',async()=>{
  const f=fixture();delete (f.ad as Partial<typeof f.ad>).load;
  const service=createAdService(f.host,config),pending=service.showInterstitial();
  assert.deepEqual(f.calls,['break']);
  f.loads.forEach(fn=>fn());await flush();assert.deepEqual(f.calls,['break','show']);
  assert.equal(await Promise.race([pending,flush().then(()=>false)]),true);
  assert.equal(await service.watch('assist','9'),'unavailable');
  f.close();f.released();
  const failed=fixture();failed.ad.show=async()=>{throw Error('blocked');};
  assert.equal(await createAdService(failed.host,config).showInterstitial(),false);
  failed.released();
});

test('lost SDK callbacks time out and late completions cannot grant or show an ad',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const f=fixture(),load=Promise.withResolvers<void>();f.ad.load=()=>load.promise;
  const stalled=createAdService(f.host,config).showInterstitial();
  t.mock.timers.tick(3000);assert.equal(await stalled,false);f.released();
  load.resolve();await flush();assert.ok(!f.calls.includes('show'));
  const video=fixture(),pending=createAdService(video.host,config).watch('assist','8');
  await flush();const stale=[...video.closes][0]!;
  t.mock.timers.tick(180000);stale({isEnded:true});
  assert.equal(await pending,'unavailable');video.released();
});
