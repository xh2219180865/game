import {fairCode} from './fair-code.ts';
import {encodeCampaign,parseCampaign,sameCampaign,scoreOf} from '../src/core/campaign.ts';
import {randomTopology} from '../src/core/topology.ts';
import {CARD_IDS} from '../src/core/progress.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createContext, runInContext } from 'node:vm';
import { buildSync } from 'esbuild';
import type { GameSession } from '../src/app/session.ts';
import type { GameView } from '../src/render/game.ts';
import type { GameAudio } from '../src/platform/audio.ts';
import type {WechatLeaderboardApi} from '../src/platform/wechat-leaderboard.ts';
import type { BattleEvent } from '../src/core/types.ts';
import { ART_SOURCES } from '../src/render/assets.ts';

const ART_PATHS=Object.values(ART_SOURCES),ART_COUNT=ART_PATHS.length;

// The complete production entry and dependencies run in a VM without DOM globals.
// Test-only exports expose state; storage, rendering and native audio are contract doubles.
const source=readFileSync(new URL('../src/platform/wechat.ts',import.meta.url),'utf8');
const bundle=buildSync({stdin:{contents:source+'\nexport {session,view,audio,getArtStatus};',resolveDir:fileURLToPath(new URL('../src/platform/',import.meta.url)),loader:'ts'},bundle:true,format:'iife',globalName:'WechatEntryProbe',target:'es2022',write:false}).outputFiles[0]!.text;
type AudioMode='available'|'missing'|'create-failure'|'start-failure'|'suspend-rejection';
type WindowProbe={width:number;height:number;safeTop:number;safeBottom:number;statusBarHeight?:number;menu:'missing'|(()=>unknown)};
async function idle(s:GameSession){for(let i=0;i<100;i++){await new Promise(resolve=>setImmediate(resolve));if(!s.busy)return;}assert.equal(s.busy,0);}

async function harness(mode:AudioMode='available',artMode:'success'|'failure'|'pending'='success',windowOptions:Partial<WindowProbe>={},launchQuery?:unknown,leaderboard:WechatLeaderboardApi={}){
  const geometry:WindowProbe={width:375,height:812,safeTop:44,safeBottom:778,menu:()=>({bottom:60}),...windowOptions};
  let now=Date.parse('2026-09-12T12:00:00+08:00'),writes=0,failWrites=false,creates=0,resumes=0,suspends=0,holdWrite=false,vibrations=0,pendingWrite:(()=>void)|null=null;
  const frames:(()=>void)[]=[],listeners:Record<string,(e?:unknown)=>void>={},data=new Map<string,string>(),texts:string[]=[],oscillators:{disconnected:boolean;started:boolean;onended:(()=>void)|null}[]=[];
  const context=new Proxy({measureText:(text:string)=>({width:[...text].length*8}),fillText:(text:string)=>texts.push(String(text)),createLinearGradient:()=>({addColorStop(){}}),createRadialGradient:()=>({addColorStop(){}})},{get:(target,key)=>key in target?target[key as keyof typeof target]:()=>{}});
  const canvas={width:0,height:0,getContext:(kind:string)=>{assert.equal(kind,'2d');return context;}};
  const params=()=>({setValueAtTime(){},exponentialRampToValueAtTime(){}});
  const sound={state:'running',currentTime:0,destination:{connect(){},disconnect(){}},
    async resume(){resumes++;sound.state='running';},
    async suspend(){suspends++;if(mode==='suspend-rejection')throw new Error('native suspension failed');sound.state='suspended';},
    createGain:()=>({gain:params(),connect(){},disconnect(){}}),
    createOscillator(){const osc={type:'sine',frequency:params(),disconnected:false,started:false,onended:null as (()=>void)|null,
      start(){if(mode==='start-failure')throw new Error('native start failed');osc.started=true;},stop(){},connect(){},disconnect(){osc.disconnected=true;}};oscillators.push(osc);return osc;},
  };
  const imagePaths:string[]=[],pendingImages:{onload:(()=>void)|null;onerror:(()=>void)|null}[]=[];
  const shares:{title:string;query:string}[]= [];let shareMenu:(()=>{title:string;query:string})|undefined;
  const wx={...leaderboard,getLaunchOptionsSync:()=>({query:launchQuery}),shareAppMessage:(o:{title:string;query:string})=>shares.push(o),onShareAppMessage:(fn:()=>{title:string;query:string})=>{shareMenu=fn;},showShareMenu:()=>{},createCanvas:()=>canvas,createImage(){
    const image={width:800,height:600,onload:null as (()=>void)|null,onerror:null as (()=>void)|null,
      set src(path:string){imagePaths.push(path);if(artMode==='pending')pendingImages.push(image);else if(artMode==='failure')image.onerror?.();else image.onload?.();},
    };return image;
  },getWindowInfo:()=>({windowWidth:geometry.width,windowHeight:geometry.height,pixelRatio:2,statusBarHeight:geometry.statusBarHeight,safeArea:{top:geometry.safeTop,bottom:geometry.safeBottom}}),getMenuButtonBoundingClientRect:geometry.menu==='missing'?undefined:()=>geometry.menu==='missing'?undefined:geometry.menu(),
    getStorageSync:(key:string)=>data.get(key)??'',
    setStorage({key,data:value,success,fail}:{key:string;data:string;success:()=>void;fail:(e:Error)=>void}){writes++;if(failWrites)fail(new Error('storage full'));else if(holdWrite){holdWrite=false;pendingWrite=()=>{data.set(key,value);success();};}else{data.set(key,value);success();}},
    removeStorage({key,success}:{key:string;success:()=>void}){data.delete(key);success();},
    onTouchStart:(fn:(e?:unknown)=>void)=>{listeners.start=fn;},onTouchMove:(fn:(e?:unknown)=>void)=>{listeners.move=fn;},onTouchEnd:(fn:(e?:unknown)=>void)=>{listeners.end=fn;},onTouchCancel:(fn:(e?:unknown)=>void)=>{listeners.cancel=fn;},
    onHide:(fn:()=>void)=>{listeners.hide=fn;},onShow:(fn:()=>void)=>{listeners.show=fn;},onWindowResize:(fn:()=>void)=>{listeners.resize=fn;},vibrateShort(){vibrations++;},
    ...(mode==='missing'?{}:{createWebAudioContext(){creates++;if(mode==='create-failure')throw new Error('audio unavailable');return sound;}}),
  };
  class Clock extends Date{static override now(){return now;}}
  const vm=createContext({wx,Date:Clock,setTimeout,clearTimeout,requestAnimationFrame:(fn:()=>void)=>{frames.push(fn);}});
  runInContext(bundle,vm);const {session:s,view:v,audio}=vm.WechatEntryProbe as {session:GameSession;view:GameView;audio:GameAudio};await idle(s);
  const frame=(delta=16)=>{now+=delta;sound.currentTime+=delta/1000;const fn=frames.shift();assert.ok(fn,'entry schedules next animation frame');fn();};
  const touch=(kind:'start'|'move'|'end'|'cancel',x:number,y:number)=>listeners[kind]!({changedTouches:[{identifier:1,clientX:x,clientY:y}]});
  const tap=async(id:string)=>{frame();const r=v.regions.find(r=>r.id===id);assert.ok(r,`missing ${id}`);touch('start',r.x+r.w/2,r.y+r.h/2);touch('end',r.x+r.w/2,r.y+r.h/2);await idle(s);};
  const start=async()=>{frame();assert.equal(s.page,'home');const primary=v.regions.find(r=>r.id==='primary');assert.ok(primary);await tap(primary.id);assert.equal(s.page,'battle');frame();};
  const dispatch=async(move=true)=>{
    frame();const b=s.match!.battle,from=b.camps.find(c=>c.owner==='P')!,to=b.camps.find(c=>c.owner===null)!,board=(v as unknown as {board:{x:number;y:number;k:number}}).board;
    assert.ok(to,'tutorial has a neutral destination');const x=board.x+from.x*board.k,y=board.y+from.y*board.k,tx=board.x+to.x*board.k,ty=board.y+to.y*board.k;
    touch('start',x,y);if(move)touch('move',tx,ty);touch('end',tx,ty);await idle(s);assert.equal(s.match!.battle.armies.length,1,'native touch dispatch reaches real rules');
  };
  return {s,v,audio,vm,data,shares,shareMenu:()=>shareMenu?.(),canvas,texts,sound,oscillators,listeners,frame,tap,touch,start,dispatch,imagePaths,
    setWindow:(next:Partial<WindowProbe>)=>{Object.assign(geometry,next);wx.getMenuButtonBoundingClientRect=geometry.menu==='missing'?undefined:()=>geometry.menu==='missing'?undefined:geometry.menu();},
    artStatus:()=>vm.WechatEntryProbe.getArtStatus() as {ready:number;loading:number;failed:number;total:number},
    finishImages:()=>{artMode='success';pendingImages.forEach(image=>image.onload?.());},
    stats:()=>({writes,creates,resumes,suspends,vibrations}),failWrites:()=>{failWrites=true;},holdNextWrite:()=>{holdWrite=true;},hasPendingWrite:()=>pendingWrite!==null,releaseWrite:()=>{assert.ok(pendingWrite);const release=pendingWrite;pendingWrite=null;release();}};
}

for(const hidden of [false,true])test(`WeChat entry: delayed audio resume preserves dispatch sound and cancels it on hide=${hidden}`,async()=>{
  const h=await harness();await h.start();h.frame(120);h.audio.stop();const baseline=h.oscillators.length;
  const observed:BattleEvent[]=[],present=h.v.events.bind(h.v);h.v.events=events=>{observed.push(...events);present(events);};
  h.sound.state='suspended';let complete!:()=>void;
  h.sound.resume=()=>new Promise<void>(resolve=>{complete=()=>{h.sound.state='running';resolve();};});
  await h.dispatch();assert.equal(h.oscillators.length,baseline,'no native node starts before resume');
  const events=observed.filter(e=>e.type==='dispatch');assert.ok(events.length>0);
  if(hidden){h.listeners.hide!();await idle(h.s);}
  complete();await new Promise(resolve=>setImmediate(resolve));
  assert.equal(h.oscillators.length,baseline+(hidden?0:2),'touch and committed dispatch each produce one sound unless hidden');
  const played=h.oscillators.length;h.audio.play(events,!hidden,h.s.match!.battle.id,h.s.restorationVersion);assert.equal(h.oscillators.length,played,'committed dispatch does not replay');
});

for(const [name,menu]of [
  ['missing','missing'],['empty',()=>({})],['nan',()=>({bottom:NaN})],['infinity',()=>({bottom:Infinity})],
  ['below-safe-top',()=>({bottom:20})],['equal-safe-top',()=>({bottom:47})],['beyond-window',()=>({bottom:845})],['throwing',()=>{throw new Error('native menu unavailable');}],
] as const)test(`WeChat viewport: ${name} menu coordinates reserve the menu row and keep home and battle controls below it`,async()=>{
  const h=await harness('available','success',{width:390,height:844,safeTop:47,safeBottom:810,menu});h.frame();
  assert.equal(h.v.viewport.top,91);assert.equal(h.v.viewport.bottom,34);assert.equal(h.canvas.width,780);assert.equal(h.canvas.height,1688);
  const settings=h.v.regions.find(r=>r.id==='settings')!;assert.ok(settings);assert.ok(settings.y>=91,'home settings stay below the fallback menu row');
  const bytes=[...h.data],writes=h.stats().writes;h.frame();h.frame();assert.deepEqual([...h.data],bytes);assert.equal(h.stats().writes,writes);
  await h.start();const pause=h.v.regions.find(r=>r.id==='pause')!;assert.ok(pause);assert.ok(pause.y>=91,'battle pause also stays below the menu row');
});

test('WeChat home uses the larger top inset, remeasures the capsule on show and keeps settings tappable',async()=>{
  const h=await harness('available','success',{width:390,height:844,safeTop:0,safeBottom:810,statusBarHeight:59,menu:()=>({bottom:42})});
  h.frame();assert.equal(h.v.viewport.top,59+44);
  for(const [safeTop,statusBarHeight,bottom,expected] of [
    [47,59,95,107],[59,47,0,103],[47,NaN,0,91],[NaN,47,86,98],[47,900,86,98],
  ] as const){
    h.setWindow({safeTop,statusBarHeight,menu:()=>({bottom})});h.listeners.show!();h.frame();
    assert.equal(h.v.viewport.top,expected);
    const r=h.v.regions.find(r=>r.id==='settings')!;
    assert.ok(r.y>=expected&&r.y>=bottom+12&&r.x+r.w<=390-16&&r.w>=44&&r.h>=44);
  }
  await h.tap('settings');assert.equal(h.s.page,'settings');
});

test('WeChat viewport: valid finite menu bottoms retain the measured bottom plus twelve pixels, including the window edge',async()=>{
  for(const bottom of [48,60,120,844]){
    const h=await harness('available','success',{width:390,height:844,safeTop:47,safeBottom:810,menu:()=>({bottom})});
    assert.equal(h.v.viewport.top,bottom+12);assert.equal(h.v.viewport.bottom,34);
  }
});

for(const event of ['resize','show'] as const)test(`WeChat viewport: ${event} recalculates menu fallback and cancels old home and troop touches without storage effects`,async()=>{
  const h=await harness();h.frame();assert.equal(h.v.viewport.top,72);
  const settings=h.v.regions.find(r=>r.id==='settings')!,sx=settings.x+settings.w/2,sy=settings.y+settings.h/2;
  h.touch('start',sx,sy);const bytes=[...h.data],writes=h.stats().writes;
  h.setWindow({width:390,height:844,safeTop:47,safeBottom:810,menu:()=>({})});h.listeners[event]!();h.frame();h.touch('end',sx,sy);await idle(h.s);
  assert.equal(h.v.viewport.top,91);assert.equal(h.s.page,'home');assert.deepEqual([...h.data],bytes);assert.equal(h.stats().writes,writes);
  await h.start();const b=h.s.match!.battle,from=b.camps.find(c=>c.owner==='P')!,to=b.camps.find(c=>c.owner===null)!;
  const point=(c:{x:number;y:number})=>{const board=(h.v as unknown as {board:{x:number;y:number;k:number}}).board;return {x:board.x+c.x*board.k,y:board.y+c.y*board.k};};
  const a=point(from),z=point(to);h.touch('start',a.x,a.y);h.touch('move',z.x,z.y);
  const battleBefore=JSON.stringify(b),saved=[...h.data],battleWrites=h.stats().writes;
  h.setWindow({safeTop:60,menu:()=>({bottom:110})});h.listeners[event]!();h.frame();const target=point(to);h.touch('end',target.x,target.y);await idle(h.s);
  assert.equal(h.v.viewport.top,122);assert.equal(h.s.match!.battle.armies.length,0);assert.equal(JSON.stringify(h.s.match!.battle),battleBefore);assert.deepEqual([...h.data],saved);assert.equal(h.stats().writes,battleWrites);
});

test('WeChat art: native image factory loads the complete registered package without DOM or remote URLs',async()=>{
  const h=await harness();assert.equal(h.artStatus().ready,ART_COUNT);
  assert.deepEqual(h.imagePaths,ART_PATHS);assert.ok(h.imagePaths.every(path=>/^assets\/art\/[a-z-]+\.(png|jpg)$/.test(path)));
  assert.equal(new Set(h.imagePaths).size,ART_COUNT);assert.equal('Image' in h.vm,false);
  h.listeners.show!();await idle(h.s);assert.deepEqual(h.imagePaths,ART_PATHS,'foreground retains decoded images');
});

test('WeChat art: delayed images do not block storage or touch and failed images retry on foreground',async()=>{
  const pending=await harness('available','pending');assert.equal(pending.artStatus().loading,ART_COUNT);assert.deepEqual(pending.imagePaths,ART_PATHS);
  await pending.start();await pending.dispatch();assert.ok(pending.stats().writes>0);
  pending.finishImages();await idle(pending.s);assert.equal(pending.artStatus().ready,ART_COUNT);
  const failed=await harness('available','failure');assert.equal(failed.artStatus().failed,ART_COUNT);assert.deepEqual(failed.imagePaths,ART_PATHS);
  await failed.start();await failed.dispatch();assert.ok(failed.stats().writes>0);
  failed.finishImages();failed.listeners.show!();await idle(failed.s);assert.equal(failed.artStatus().ready,ART_COUNT);
  assert.deepEqual(failed.imagePaths,[...ART_PATHS,...ART_PATHS]);
});

for(const mode of ['available','missing','create-failure','start-failure'] as const)test(`WeChat entry: ${mode} audio preserves DOM-free startup, native touch dispatch and atomic storage`,async()=>{
  const h=await harness(mode);assert.equal(h.s.page,'home');for(const name of ['window','document','localStorage','AudioContext','navigator'])assert.equal(name in h.vm,false,name);
  assert.equal(h.canvas.width,750);assert.equal(h.canvas.height,1624);assert.equal(h.v.viewport.top,72);assert.equal(h.v.viewport.bottom,34);
  await h.start();await h.dispatch();assert.ok(h.data.size>0);assert.ok(h.stats().writes>0);assert.equal(h.s.error,'');
  if(mode==='available')assert.ok(h.oscillators.some(o=>o.started));
  if(mode==='missing'||mode==='create-failure')assert.equal(h.oscillators.length,0);
  if(mode==='start-failure')assert.ok(h.oscillators.length>0&&h.oscillators.every(o=>o.disconnected));
});

for(const mode of ['available','suspend-rejection'] as const)test(`WeChat entry: ${mode} stops voices synchronously on hide, freezes rules and resumes only by touch`,async()=>{
  const h=await harness(mode);await h.start();await h.dispatch();h.frame(100);await idle(h.s);const before=JSON.stringify(h.s.match!.battle),sounded=h.oscillators.length;
  h.listeners.hide!();assert.ok(h.oscillators.every(o=>o.disconnected),'hide cleanup does not require a frame or successful native suspend');assert.equal(h.stats().suspends,1);await idle(h.s);
  const paused=JSON.stringify(h.s.match!.battle);assert.equal(JSON.parse(paused).gameMs,JSON.parse(before).gameMs);assert.equal(h.s.page,'pause');
  h.frame(5000);await idle(h.s);assert.equal(JSON.stringify(h.s.match!.battle),paused);h.touch('start',10,10);assert.equal(h.oscillators.length,sounded);
  await h.s.load();assert.equal(JSON.stringify(h.s.match!.battle),paused);h.listeners.show!();h.frame(16);await idle(h.s);
  assert.equal(h.s.page,'pause');assert.equal(h.oscillators.length,sounded);assert.equal(h.stats().resumes,0);assert.equal(JSON.stringify(h.s.match!.battle),paused);
  await h.tap('resume');assert.equal(h.s.page,'battle');assert.equal(h.s.match!.battle.gameMs,JSON.parse(paused).gameMs);if(mode==='available')assert.equal(h.stats().resumes,1);
  h.frame(100);await idle(h.s);assert.ok(h.s.match!.battle.gameMs>JSON.parse(paused).gameMs);
});

test('WeChat entry: action committed after hide stays silent even if native suspend rejects',async()=>{
  const h=await harness('suspend-rejection');await h.start();await h.dispatch();h.frame(120);await idle(h.s);h.holdNextWrite();
  const b=h.s.match!.battle,action=h.s.action({kind:'dispatch',sourceId:b.camps.find(c=>c.owner==='P')!.id,targetId:b.camps.find(c=>c.owner===null)!.id});
  for(let i=0;i<30&&!h.hasPendingWrite();i++)await new Promise(resolve=>setImmediate(resolve));assert.ok(h.hasPendingWrite());
  h.listeners.hide!();const sounded=h.oscillators.length;assert.ok(h.oscillators.every(o=>o.disconnected));h.releaseWrite();assert.equal(await action,true);await idle(h.s);
  assert.equal(h.s.page,'pause');assert.equal(h.s.match!.battle.armies.length,2);assert.equal(h.oscillators.length,sounded,'late committed dispatch cannot emit while hidden');
  h.listeners.show!();h.frame();assert.equal(h.oscillators.length,sounded);assert.equal(h.s.page,'pause');
});

test('WeChat entry: normal pause suspends audio on the next frame and real victory retains its result sound',async()=>{
  const paused=await harness();await paused.start();await paused.dispatch();await paused.s.pause();assert.equal(paused.s.page,'pause');paused.frame();assert.ok(paused.oscillators.every(o=>o.disconnected));assert.equal(paused.stats().suspends,1);
  const win=await harness();await win.start();await win.dispatch();await win.s.setting('vibration');
  for(let i=0;i<30&&win.s.match!.battle.camps.find(c=>c.id==='L01-N1')!.owner!=='P';i++){win.frame(250);await idle(win.s);}
  const b=win.s.match!.battle,from=b.camps.find(c=>c.id==='L01-N1')!,target=b.camps.find(c=>c.owner!==null&&c.owner!=='P')!;assert.equal(from.owner,'P');
  from.garrison=40;target.garrison=0;for(const faction of b.factions)faction.nextAiAtMs=100000;
  await win.s.pause();await win.s.resume();assert.equal(await win.s.action({kind:'dispatch',sourceId:from.id,targetId:target.id}),true);
  const prior=win.stats().vibrations;
  for(let i=0;i<60&&win.s.page==='battle';i++){win.frame(250);await idle(win.s);}
  assert.equal(win.s.page,'result');assert.equal(win.s.profile!.latestResult!.result!.playerRank,1);assert.equal(win.stats().suspends,0);
  assert.equal(win.stats().vibrations-prior,1,'the final capture and committed victory share a single vibration');
  assert.equal(win.oscillators.filter(o=>!o.disconnected).length,1,'the final capture leaves room for the result alone');
  const sounded=win.oscillators.length;assert.ok(win.oscillators.some(o=>o.started&&!o.disconnected));win.frame(16);assert.equal(win.oscillators.length,sounded);assert.equal(win.stats().suspends,0,'battle to result preserves the committed result sound');
});

for(const moves of [true,false])test(`WeChat entry: native swipes ${moves?'with moves':'end-only'} scroll an expanded settled war report across live frames without writing or pressing the fixed action`,async()=>{
  const h=await harness('available','success',{width:320,height:568,safeBottom:534});
  // Memory-only setup opens a formal game; its deadline uses the normal settlement transaction.
  h.s.profile!.tutorialFirstWins=['L01'];h.s.profile!.unlockedCardIds=['farming','logistics','fortification'];h.s.profile!.firstDragCompleted=true;
  assert.equal(await (h.s.selectDuration(240000),h.s.start('A01')),true);
  const battle=h.s.match!.battle;battle.gameMs=239999;
  for(const faction of battle.factions)faction.nextAiAtMs=300000;
  h.frame(1);await idle(h.s);h.frame();assert.equal(h.s.page,'result');
  await h.tap('result-details');h.frame();
  const state=h.v as unknown as {scroll:number;maxScroll:number};assert.ok(state.maxScroll>0,'full four-faction report overflows the safe content area');
  const before=JSON.stringify(h.s.profile),writes=h.stats().writes,action=h.v.regions.find(r=>r.id==='again')!;
  assert.ok(action);const actionY=action.y;
  h.touch('start',160,380);
  if(moves)for(const y of [350,320,285,250]){h.touch('move',160,y);h.frame();}
  h.touch('end',160,250);h.frame();
  assert.ok(state.scroll>0,'native touch move scrolls the report');assert.ok(state.scroll<=state.maxScroll);
  const scrolled=state.scroll;for(let i=0;i<5;i++)h.frame();assert.equal(state.scroll,scrolled,'subsequent frames preserve the scroll');
  assert.equal(h.v.regions.find(r=>r.id==='again')!.y,actionY,'primary action stays fixed');
  h.touch('start',160,250);if(moves)for(const y of [285,320,350,380]){h.touch('move',160,y);h.frame();}h.touch('end',160,380);h.frame();
  assert.equal(state.scroll,0);assert.equal(h.s.page,'result');assert.equal(JSON.stringify(h.s.profile),before);assert.equal(h.stats().writes,writes);
});

test('WeChat entry: end-only drags dispatch troops and cannot masquerade as a button tap',async()=>{
  const h=await harness();h.frame();const r=h.v.regions.find(r=>r.id==='primary')!;
  h.touch('start',r.x+r.w/2-20,r.y+r.h/2);h.touch('end',r.x+r.w/2+20,r.y+r.h/2);await idle(h.s);h.frame();
  assert.equal(h.s.page,'home','a drag inside the same button is not a tap');
  await h.start();await h.dispatch(false);assert.equal(h.s.match!.battle.armies[0]!.remainingCount,12);
});

test('WeChat entry: settings silence active audio, and failed pause storage cannot postpone sound cleanup',async()=>{
  const h=await harness();await h.start();await h.dispatch();assert.ok(h.oscillators.some(o=>!o.disconnected));
  await h.s.setting('sound');await h.s.setting('music');h.frame();assert.equal(h.s.profile!.settings.sound,false);assert.equal(h.s.profile!.settings.music,false);assert.ok(h.oscillators.every(o=>o.disconnected));
  const played=h.oscillators.length;await h.s.action({kind:'dispatch',sourceId:h.s.match!.battle.camps.find(c=>c.owner==='P')!.id,targetId:h.s.match!.battle.camps.find(c=>c.owner===null)!.id});assert.equal(h.oscillators.length,played);
  await h.s.setting('sound');h.touch('start',10,10);h.touch('cancel',10,10);h.frame(120);h.audio.click(true);assert.ok(h.oscillators.some(o=>!o.disconnected));
  h.failWrites();h.listeners.hide!();assert.ok(h.oscillators.every(o=>o.disconnected));await idle(h.s);assert.equal(h.s.page,'recovery');assert.ok(h.s.error);assert.ok(h.data.size>0,'previous committed slots remain available');
});


test('WeChat haptics: only player captures vibrate, hidden or disabled feedback stays silent',async()=>{
  const h=await harness();await h.start();await h.s.setting('vibration');
  const emit=(h.s as unknown as {options:{events:(events:BattleEvent[])=>void}}).options.events;
  const capture=(faction:'P'|'E1',id:number):BattleEvent=>({id,atMs:0,type:'capture',targetId:'L01-N1',faction});
  emit([capture('E1',10001)]);assert.equal(h.stats().vibrations,0);
  emit([capture('P',10002)]);assert.equal(h.stats().vibrations,1);
  emit([capture('P',10003)]);assert.equal(h.stats().vibrations,1,'rate limited');
  h.listeners.hide!();await idle(h.s);emit([capture('P',10004)]);assert.equal(h.stats().vibrations,1);
  h.listeners.show!();await h.s.setting('vibration');emit([capture('P',10005)]);assert.equal(h.stats().vibrations,1);
});

const invitationCode=()=>encodeCampaign({engagementVersion:1,tuningVersion:1,topology:{version:3,template:'pass',seed:998},durationMs:180000,difficulty:'normal',aiVersion:2,passives:{farming:0,logistics:0,fortification:0},score:{atMs:180000,camps:7,troops:123,rank:1,won:true}});
test('WeChat entry is inert with missing wx or an incomplete runtime',()=>{
 for(const globals of [{},{wx:{}},{wx:{createCanvas:3}}])assert.doesNotThrow(()=>runInContext(bundle,createContext(globals)));
});
test('cold launch challenge displays friend target without bypassing first lesson',async()=>{
 const h=await harness('available','success',{}, {campaign:invitationCode()});h.frame();
 assert.equal(h.v.modal?.title,'好友挑战帖');assert.match(h.v.modal!.body,/7 城／123 兵/);assert.match(h.v.modal!.body,/首关/);
 assert.match(h.v.modal!.body,/第 1 名（独胜）/);assert.match(h.v.modal!.body,/先比名次/);assert.match(h.v.modal!.body,/默认公平切磋/);
 assert.match(h.v.modal!.body,/仅本次游戏有效/);
 assert.equal(h.v.modal?.label,'保留挑战');
 await h.tap('modal-confirm');assert.equal(h.s.match,null);assert.equal(h.s.deferredChallenge,invitationCode());
 assert.equal(h.s.page,'home');assert.equal(h.s.challenge,null);
});
test('a saved invite continues from the first lesson report and acknowledges it before preparing',async()=>{
  const h=await harness('available','success',{}, {campaign:invitationCode()});
  await h.tap('modal-confirm');assert.equal(h.s.canContinueChallenge,false);
  await h.start();assert.equal(h.s.match!.battle.mapId,'L01');await h.dispatch();
  for(let i=0;i<30&&h.s.match!.battle.camps.find(c=>c.id==='L01-N1')!.owner!=='P';i++){h.frame(250);await idle(h.s);}
  const b=h.s.match!.battle,source=b.camps.find(c=>c.id==='L01-N1')!,enemy=b.camps.find(c=>c.owner==='E')!;
  assert.equal(source.owner,'P');source.garrison=20;enemy.garrison=0;
  assert.ok(await h.s.action({kind:'dispatch',sourceId:source.id,targetId:enemy.id}));
  for(let i=0;i<60&&h.s.page==='battle';i++){h.frame(250);await idle(h.s);}
  assert.equal(h.s.page,'result');assert.equal(h.s.canContinueChallenge,true);
  assert.equal(h.s.profile!.latestResult!.resultAcknowledged,false);
  await h.tap('continue-challenge');assert.equal(h.s.page,'prepare');
  assert.equal(h.s.profile!.latestResult!.resultAcknowledged,true);assert.equal(h.s.deferredChallenge,null);
  assert.equal(h.s.challenge!.topology.seed,998);assert.equal(h.s.match,null);
  await h.tap('start-arena');assert.equal(h.s.match!.challengeCode,fairCode(invitationCode()));
});
test('pending invite survives background, cancel drops it, reopening allows deferral and home continuation',async()=>{
  const h=await harness('available','success',{width:280,height:508,safeTop:20,safeBottom:496,menu:()=>({bottom:50})});
  unlockArena(h.s);
  const query={campaign:invitationCode()},before=JSON.stringify(h.s.profile);
  h.listeners.show!({query});h.frame();assert.equal(h.v.modal?.title,'好友挑战帖');
  h.listeners.hide!();h.listeners.show!();h.frame();assert.equal(h.v.modal?.title,'好友挑战帖');
  await h.tap('modal-cancel');h.frame();assert.equal(h.s.deferredChallenge,null);assert.equal(h.v.modal,null);
  h.listeners.hide!();h.listeners.show!({query});h.frame();assert.equal(h.v.modal?.title,'好友挑战帖');
  h.v.escape();h.frame();assert.equal(h.s.deferredChallenge,null);assert.equal(h.v.modal,null);
  h.listeners.show!({query});h.frame();assert.equal(h.v.modal,null,'ignore repeated callbacks within the foreground session');
  h.listeners.hide!();h.listeners.show!({query});h.frame();
  const buttons=h.v.regions.filter(r=>r.id.startsWith('modal-'));
  assert.equal(buttons.length,3);assert.ok(buttons.every(r=>r.w>=44&&r.h>=44&&r.x>=0&&r.x+r.w<=280));
  await h.tap('modal-later');h.frame();assert.equal(h.s.deferredChallenge,invitationCode());
  assert.equal(h.s.canContinueChallenge,true);assert.equal(h.v.regions.find(r=>r.id==='primary')!.label,'继续好友挑战');
  await h.tap('primary');assert.equal(h.s.page,'prepare');assert.equal(h.s.deferredChallenge,null);
  assert.equal(h.s.challenge!.topology.seed,998);assert.equal(JSON.stringify(h.s.profile),before);
});
test('menu invites promise a matching map only when the current page can issue a code',async()=>{
  const h=await harness();unlockArena(h.s);
  const generic=()=>{const menu=h.shareMenu()!;assert.equal(menu.query,'');assert.doesNotMatch(menu.title,/同图|挑战/);};
  generic();await h.tap('home-prepare');
  assert.match(h.shareMenu()!.title,/公平挑战/);assert.match(h.shareMenu()!.query,/^campaign=MF/);
  await h.tap('back');await h.tap('home-daily');await h.tap('atlas-daily');generic();await h.tap('start-arena');generic();
  await h.tap('pause');generic();
});
test('hot challenge confirms one-click same-map start, no duplicate popup or overwrite',async()=>{
 const h=await harness();h.s.profile!.tutorialFirstWins=['L01','L02','L03'];h.s.profile!.firstDragCompleted=true;h.s.profile!.unlockedCardIds=[...CARD_IDS];
 const before=JSON.stringify(h.s.profile);h.listeners.show!({query:{campaign:invitationCode()}});h.frame();assert.equal(h.v.modal?.title,'好友挑战帖');assert.equal(JSON.stringify(h.s.profile),before);
 await h.tap('modal-confirm');assert.equal(h.s.page,'battle');const b=h.s.match!.battle;assert.equal(b.topology!.seed,998);assert.equal(b.ai!.difficulty,'normal');assert.equal(b.deadlineMs,180000);assert.equal(parseCampaign(h.s.match!.challengeCode)?.score?.troops,123);
 h.listeners.hide!();await idle(h.s);h.listeners.show!({query:{campaign:invitationCode()}});h.frame();assert.notEqual(h.v.modal?.title,'好友挑战帖');assert.equal(h.s.match!.battle.id,b.id);
});
test('ongoing battle keeps its save and buffers a different incoming challenge',async()=>{
 const h=await harness();await h.start();const id=h.s.match!.battle.id;
 h.listeners.show!({query:{campaign:invitationCode()}});await idle(h.s);h.frame();assert.equal(h.v.modal?.title,'好友挑战帖');assert.equal(h.v.modal?.label,'保留挑战');
 await h.tap('modal-confirm');assert.equal(h.s.match!.battle.id,id);assert.equal(h.s.deferredChallenge,invitationCode());assert.equal(h.s.page,'pause');
});
test('preparation share and menu share contain identical valid encoded campaign',async()=>{
 const h=await harness();h.s.profile!.tutorialFirstWins=['L01'];h.s.page='prepare';h.frame();
 let clipboard='';
 h.vm.wx.setClipboardData=(o:{data:string;success():void})=>{clipboard=o.data;o.success();};
 await h.tap('prepare-options');await h.tap('campaign-advanced');for(let i=0;i<60&&!h.v.regions.some(r=>r.id==='campaign-code');i++){h.v.wheel(20);h.frame();}
 assert.equal(h.v.regions.find(r=>r.id==='campaign-import')!.label,'输入战役令');
 await h.tap('campaign-code');assert.equal(h.shares.length,0);assert.equal(clipboard,`战役令：${h.s.preparationShareCode()}`);
 for(let i=0;i<60&&!h.v.regions.some(r=>r.id==='campaign-copy');i++){h.v.wheel(20);h.frame();}await h.tap('campaign-copy');assert.equal(h.shares.length,1);const card=h.shares[0]!,menu=h.shareMenu()!;
 assert.equal(menu.query,card.query);const code=decodeURIComponent(card.query.slice('campaign='.length));assert.ok(parseCampaign(code));assert.equal(h.s.match,null);
});
test('a foreground challenge during the initial save pauses the new battle before showing the invitation',async()=>{
  const h=await harness();unlockArena(h.s);h.holdNextWrite();
  const entering=h.s.startFormal();
  await new Promise(resolve=>setImmediate(resolve));assert.ok(h.hasPendingWrite());
  h.listeners.show!({query:{campaign:invitationCode()}});h.releaseWrite();await entering;await idle(h.s);h.frame();
  assert.equal(h.s.page,'pause');assert.equal(h.s.match!.battle.status,'paused');
  assert.equal(h.v.modal?.label,'保留挑战');assert.equal(h.s.deferredChallenge,invitationCode());
});
test('career hides new sync offers, keeps existing users’ retry and opt-out even after platform fallback',async()=>{
  const local=await harness();await local.tap('mansion');local.frame();
  assert.ok(local.texts.some(t=>t.includes('本周独胜')));
  assert.ok(!local.v.regions.some(r=>r.id==='leaderboard-sync'));
  local.s.profile!.leaderboard.optedIn=true;local.s.profile!.leaderboard.syncStatus='error';local.frame();
  assert.ok(local.texts.some(t=>t.includes('当前设备无法同步')));
  assert.ok(!local.v.regions.some(r=>r.id==='leaderboard-retry'));
  await local.tap('leaderboard-sync');assert.equal(local.s.profile!.leaderboard.optedIn,false);
  local.v.escape();assert.equal(local.s.page,'home');
  const writes:string[]=[],messages:unknown[]=[];
  const h=await harness('available','success',{width:390,height:844},undefined,{
    getOpenDataContext:()=>({postMessage:message=>messages.push(message)}),
    setUserCloudStorage(o){writes.push(o.KVDataList[0]!.value);if(writes.length<=2)o.fail();else o.success();},
  });
  await h.tap('mansion');h.texts.length=0;h.frame();
  const intro=h.texts.join('');assert.match(intro,/主帅资料.*本周独胜/);
  assert.doesNotMatch(intro,/只上传|开启微信同步|好友榜|好友排名|同分并列/);
  assert.ok(!h.v.regions.some(r=>r.id.startsWith('leaderboard-')));assert.equal(writes.length,0);
  // Seed an existing opt-in through the session, then drive the real touch controls.
  assert.ok(await h.s.setLeaderboardSync(true));await idle(h.s);h.frame();
  assert.match(h.texts.join(''),/同步未完成.*不能恢复存档/);
  assert.equal(h.s.profile!.leaderboard.syncStatus,'error');assert.equal(messages.length,0);
  h.listeners.hide!();h.listeners.show!();await idle(h.s);h.frame();
  assert.equal(writes.length,2);assert.equal(h.s.profile!.leaderboard.syncStatus,'error');
  await h.tap('leaderboard-retry');h.frame();
  assert.equal(h.s.profile!.leaderboard.syncStatus,'synced');assert.equal(writes.length,3);
  assert.ok(!h.v.regions.some(r=>r.id==='leaderboard-retry'));
  assert.equal(messages.length,1);assert.ok(h.texts.some(t=>t.includes('成绩已同步到微信')));
  await h.tap('leaderboard-sync');assert.equal(h.s.profile!.leaderboard.optedIn,false);
  h.listeners.show!();await idle(h.s);h.frame();assert.equal(writes.length,3);
  assert.ok(!h.v.regions.some(r=>r.id.startsWith('leaderboard-')));
});

function unlockArena(s:GameSession){
  const p=s.profile!;p.tutorialFirstWins=['L01','L02','L03'];p.firstDragCompleted=true;p.unlockedCardIds=[...CARD_IDS];
}
async function finishedChallenge(loss=false){
  const h=await harness();unlockArena(h.s);
  const code=encodeCampaign({...parseCampaign(invitationCode())!,topology:randomTopology('pass',998),tuningVersion:1,engagementVersion:1});
  assert.ok(h.s.importCampaign(code));assert.ok(await h.s.startFormal());
  const b=h.s.match!.battle;
  if(loss)for(const c of b.camps)if(c.owner==='P')c.owner='E1';
  b.hasPlayerDispatch=true;b.gameMs=b.deadlineMs!-1;
  for(const f of b.factions)f.nextAiAtMs=b.deadlineMs!+1;
  for(const c of b.camps)if(c.nextShotAtMs!==null)c.nextShotAtMs=b.deadlineMs!+1;
  h.frame(1);await idle(h.s);h.frame();
  assert.equal(h.s.page,'result',h.s.error);assert.equal(h.s.profile!.latestResult!.challengeCode,fairCode(code));
  return h;
}
test('same-map preparation shares only the latest matching local score and strips it when rules change',async()=>{
  const h=await finishedChallenge(true),record=h.s.profile!.latestResult!;
  await h.s.acknowledge('prepare');assert.ok(h.s.importCampaign(record.challengeCode));
  assert.equal(h.s.preparationShareCode(),record.campaignCode);
  assert.equal(new URLSearchParams(h.shareMenu()!.query).get('campaign'),record.campaignCode);
  h.s.selectDuration(240000);
  const changed=parseCampaign(h.s.preparationShareCode())!;
  assert.equal(changed.durationMs,240000);assert.equal(changed.score,undefined);
});
test('a lost challenge replays once with the full original MD4 campaign and keeps another pending invitation',async()=>{
  const h=await finishedChallenge(true),record=h.s.profile!.latestResult!;
  assert.equal(h.s.profile!.choice?.state,undefined);assert.ok(record.challengeCode!.startsWith('MF1.'));
  h.listeners.show!({query:{campaign:invitationCode()}});await h.tap('modal-confirm');
  h.frame();const replay=h.v.regions.find(r=>r.id==='again')!;
  assert.equal(replay.label,'再战此图');replay.run();replay.run();await idle(h.s);
  assert.equal(h.s.page,'battle');assert.equal(h.s.match!.challengeCode,record.challengeCode);
  assert.ok(sameCampaign(parseCampaign(record.challengeCode)!,h.s.match!.battle));
  assert.equal(h.s.profile!.nextMatchSequence,3);assert.equal(h.s.deferredChallenge,invitationCode());
});
test('hiding while replay saves the report does not start a match in the background',async()=>{
  const h=await finishedChallenge(true);
  h.holdNextWrite();const replay=h.s.replayChallenge();
  await new Promise(resolve=>setImmediate(resolve));assert.ok(h.hasPendingWrite());
  h.listeners.hide!();h.releaseWrite();
  assert.equal(await replay,false);assert.equal(h.s.match,null);assert.equal(h.s.profile!.nextMatchSequence,2);
});
test('replay never starts a different map when the result acknowledgement cannot be saved',async()=>{
  const h=await finishedChallenge(true),before=JSON.stringify(h.s.profile);
  h.failWrites();await h.tap('again');
  assert.equal(h.s.page,'recovery');assert.equal(h.s.match,null);assert.equal(JSON.stringify(h.s.profile),before);
});
test('a report invite opens the same map in a second WeChat session with the sender’s own score',async()=>{
  const sender=await finishedChallenge(),record=sender.s.profile!.latestResult!;
  const before=JSON.stringify(sender.s.profile);
  await sender.tap('result-details');
  for(let i=0;i<60&&!sender.v.regions.some(r=>r.id==='result-challenge');i++){sender.v.wheel(20);sender.frame();}
  await sender.tap('result-challenge');
  assert.equal(sender.shares.length,1);assert.equal(JSON.stringify(sender.s.profile),before);
  const {query}=sender.shares[0]!;
  assert.equal(sender.shareMenu()!.query,query);
  const params=Object.fromEntries(new URLSearchParams(query)),campaign=parseCampaign(params.campaign);
  assert.ok(campaign?.score);assert.equal(params.campaign,record.campaignCode);
  assert.deepEqual(campaign.score,scoreOf(record.result!));
  assert.notDeepEqual(campaign.score,parseCampaign(record.challengeCode)!.score);

  const friend=await harness('available','success',{},params);unlockArena(friend.s);
  friend.listeners.show!({query:params});friend.frame();
  assert.equal(friend.v.modal?.title,'公平挑战帖');assert.equal(friend.s.match,null);
  assert.ok(friend.v.modal!.body.includes(`${campaign.score.camps} 城／${campaign.score.troops} 兵`));
  await friend.tap('modal-confirm');
  assert.equal(friend.s.page,'battle',friend.s.error);
  assert.ok(sameCampaign(campaign,friend.s.match!.battle));
  assert.equal(friend.s.match!.challengeCode,record.campaignCode);
});
test('sharing only the result omits the challenge even when a map invite is also available',async()=>{
  const h=await finishedChallenge(true),result=h.s.profile!.latestResult!.result!;
  await h.tap('result-details');
  for(let i=0;i<60&&!h.v.regions.some(r=>r.id==='result-share');i++){h.v.wheel(20);h.frame();}
  await h.tap('result-share');assert.equal(h.shares.length,1);
  const card=h.shares[0]!;assert.equal(card.query,'');assert.doesNotMatch(card.title,/公平挑战/);
  assert.ok(card.title.includes(`第 ${result.playerRank} 名`));assert.match(card.title,/城.+兵/);
  await h.tap('result-challenge');assert.ok(h.shares[1]!.query);assert.match(h.shares[1]!.title,/公平挑战/);
});
test('a temporary lesson report cannot forward the previous arena result from the WeChat menu',async()=>{
  const h=await finishedChallenge();
  assert.ok(h.shareMenu()!.query);assert.ok(await h.s.start('L01',true));
  const b=h.s.temporary!.battle,source=b.camps.find(c=>c.owner===null)!,enemy=b.camps.find(c=>c.owner==='E')!;
  source.owner='P';source.garrison=20;enemy.garrison=0;
  assert.ok(await h.s.action({kind:'dispatch',sourceId:source.id,targetId:enemy.id}));
  for(let i=0;i<60&&h.s.page==='battle';i++)h.frame(250);
  assert.equal(h.s.page,'result');assert.ok(h.s.temporary!.battle.result);
  assert.equal(h.shareMenu()!.query,'');
});

test('invalid shared query and failed challenge save cannot replace player progress',async()=>{
 const h=await harness();h.s.profile!.tutorialFirstWins=['L01'];h.s.profile!.unlockedCardIds=['farming','logistics','fortification'];
 const before=JSON.stringify(h.s.profile);h.listeners.show!({query:{campaign:'MD1.broken'}});h.frame();assert.equal(h.s.challengeInvitation,null);assert.equal(JSON.stringify(h.s.profile),before);
 h.listeners.show!({query:{campaign:invitationCode()}});h.frame();h.failWrites();await h.tap('modal-confirm');assert.equal(h.s.page,'recovery');assert.equal(h.s.match,null);assert.equal(h.s.deferredChallenge,invitationCode());
});
test('wechat bootstrap is safe to evaluate outside WeChat',()=>{
 const boot=buildSync({entryPoints:[fileURLToPath(new URL('../src/platform/wechat-boot.ts',import.meta.url))],bundle:true,external:['./game-core.js'],format:'cjs',target:'es2015',write:false}).outputFiles[0]!.text;
 for(const globals of [{},{wx:{}},{wx:{createCanvas:3,getSystemInfoSync:4}}])assert.doesNotThrow(()=>runInContext(boot,createContext(globals)));
});

test('pending reward keeps its exact contents when an incoming challenge is acknowledged',async()=>{
 const h=await harness(),p=h.s.profile!;p.tutorialFirstWins=['L01'];p.unlockedCardIds=['farming','logistics','fortification'];
 p.choice={choiceId:'pending-reward',matchId:'finished',kind:'passive',grantQuantity:1,candidateIds:['farming'],unlockSnapshot:[...p.unlockedCardIds],weekId:p.weekId,state:'pending',selected:null};
 const before=JSON.stringify(p),bytes=[...h.data];h.listeners.show!({query:{campaign:invitationCode()}});h.frame();assert.equal(h.v.modal?.label,'保留挑战');await h.tap('modal-confirm');
 assert.equal(h.s.canContinueChallenge,false);assert.equal(await h.s.continueChallenge(),false);
 assert.equal(JSON.stringify(h.s.profile),before);assert.deepEqual([...h.data],bytes);assert.equal(h.s.deferredChallenge,invitationCode());
});

test('FX-09: muted play still vibrates, then an enabled sound works without vibration',async()=>{
  const h=await harness();await h.start();await h.s.setting('sound');await h.s.setting('vibration');h.frame();
  const emit=(h.s as unknown as {options:{events:(events:BattleEvent[])=>void}}).options.events;
  const capture:BattleEvent={id:10000,type:'capture',faction:'P',targetId:'L01-N1',atMs:0};
  const initial=h.oscillators.length;
  emit([capture]);assert.equal(h.stats().vibrations,1);assert.equal(h.oscillators.length,initial);
  await h.s.setting('vibration');await h.s.setting('sound');h.frame(600);
  emit([capture]);assert.equal(h.oscillators.length,initial);
  emit([{...capture,id:10001}]);assert.equal(h.oscillators.length,initial+2);assert.equal(h.stats().vibrations,1);
});

test('FX-09: a small viewport pauses audio even before the first resumed battle frame',async()=>{
  const h=await harness();await h.start();await h.s.pause();h.frame(200);
  assert.equal(h.sound.state,'suspended');
  await h.tap('resume');assert.equal(h.sound.state,'running');
  h.setWindow({width:240,height:400});h.listeners.resize!();h.frame();await idle(h.s);
  assert.equal(h.s.page,'pause');assert.equal(h.sound.state,'suspended');
  assert.ok(h.oscillators.every(o=>o.disconnected));
});

test('fair invites from preparation and the report use the native menu payload, with no automatic send',async()=>{
  const sender=await harness();unlockArena(sender.s);
  await sender.tap('home-prepare');await sender.tap('prepare-options');await sender.tap('prepare-options');
  sender.frame();assert.equal(sender.s.challenge?.fair,true);
  assert.ok(!sender.v.regions.some(r=>r.id==='prepare-deck'));
  assert.equal(sender.shares.length,0);
  await sender.tap('prepare-options');await sender.tap('campaign-copy');
  const first=sender.shares[0]!;
  assert.match(first.title,/公平挑战/);assert.equal(first.query,sender.shareMenu()!.query);
  const cold=await harness('available','success',{},Object.fromEntries(new URLSearchParams(first.query)));
  cold.frame();assert.equal(cold.v.modal?.title,'公平挑战帖');assert.match(cold.v.modal!.body,/无周加成/);
  await cold.tap('modal-confirm');assert.equal(cold.s.match,null);assert.ok(cold.s.deferredChallenge);
  await sender.tap('prepare-options');await sender.tap('start-arena');
  const b=sender.s.match!.battle;
  b.hasPlayerDispatch=true;b.gameMs=b.deadlineMs!-1;
  for(const f of b.factions)f.nextAiAtMs=b.deadlineMs!+1;
  for(const c of b.camps)if(c.nextShotAtMs!==null)c.nextShotAtMs=b.deadlineMs!+1;
  sender.frame(1);await idle(sender.s);sender.frame();assert.equal(sender.s.page,'result',sender.s.error);
  const before=JSON.stringify(sender.s.profile);
  await sender.tap('result-details');await sender.tap('result-challenge');await sender.tap('result-rewards');
  assert.equal(sender.shares.length,2);assert.equal(JSON.stringify(sender.s.profile),before);
  const card=sender.shares[1]!,menu=sender.shareMenu()!;
  assert.equal(menu.query,card.query);assert.equal(menu.title,card.title);assert.match(card.title,/公平挑战/);
  const query=Object.fromEntries(new URLSearchParams(card.query)),own=parseCampaign(query.campaign)!;
  assert.ok(own.fair);assert.deepEqual(own.score,scoreOf(sender.s.profile!.latestResult!.result!));
  assert.ok(sender.texts.includes('兵法计入本周，公平场再战不生效'));
  const reward=sender.s.profile!.choice!.candidateIds[0]!;
  await sender.tap('choice-'+reward);await sender.tap('again');await idle(sender.s);
  assert.equal(sender.s.profile!.choice!.state,'claimed');
  assert.ok(sameCampaign(own,sender.s.match!.battle));
  assert.equal(sender.s.match!.challengeCode,new URLSearchParams(first.query).get('campaign'));
  const hot=await harness();unlockArena(hot.s);hot.s.profile!.passiveLevels.logistics=3;
  hot.listeners.show!({query});hot.frame();assert.equal(hot.v.modal?.title,'公平挑战帖');
  await hot.tap('modal-confirm');assert.ok(sameCampaign(own,hot.s.match!.battle));
  assert.equal(hot.s.profile!.passiveLevels.logistics,3);assert.equal(hot.shares.length,0);
});
test('report shortcut preserves the scored invitation and prioritizes the recorded highlight',async()=>{
  const h=await finishedChallenge(),record=h.s.profile!.latestResult!;
  record.highlight={id:'sharpshooter',armies:2};
  const before=JSON.stringify(h.s.profile);
  await h.tap('result-details');await h.tap('result-challenge');assert.equal(JSON.stringify(h.s.profile),before);
  assert.match(h.shares[0]!.title,/箭无虚发/);assert.equal(h.shares[0]!.title,h.shareMenu()!.title);
  assert.equal(new URLSearchParams(h.shares[0]!.query).get('campaign'),record.campaignCode);
});

test('offline art and audio retry downloads both packs, preserving the profile',async()=>{
  const calls:string[]=[];
  let offline=true;
  const packs={
    loadSubpackage(o:{name:string;success():void;fail():void}){calls.push(o.name);if(offline)o.fail();else o.success();},
    getFileSystemManager(){return {readFile(){}};},
  };
  const h=await harness('available','success',{},undefined,packs as WechatLeaderboardApi);
  const before=JSON.stringify(h.s.profile);
  h.s.page='settings';h.frame();
  assert.ok(h.v.resources?.failed());assert.deepEqual(calls,['art-hd','audio']);
  offline=false;await h.tap('retry-art');await new Promise(resolve=>setImmediate(resolve));h.frame();
  assert.deepEqual(calls,['art-hd','audio','art-hd','audio']);
  assert.equal(h.v.resources?.failed(),false);
  assert.ok(!h.v.regions.some(r=>r.id==='retry-art'));assert.equal(JSON.stringify(h.s.profile),before);
});
