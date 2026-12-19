import { SOUND_ROOT } from './sound-bank.ts';
import { GAME_TITLE } from '../game-title.ts';
import {BattleFeedback,feedbackPort} from './feedback.ts';
import { loadWechatFont } from './fonts.ts';
import {wechatSharing,type WechatSharingApi} from './wechat-sharing.ts';
import {wechatLeaderboard,type WechatLeaderboardApi} from './wechat-leaderboard.ts';
import {preparationPayload,reportPayload,launchCampaign} from './sharing.ts';
import {MockAdService,REWARD_CONFIG} from './ads.ts';
import { GameSession } from '../app/session.ts';
import type { StoragePort } from '../app/storage.ts';
import { GameView } from '../render/game.ts';
import { GameAudio, type AudioContextPort } from './audio.ts';
import { getArtStatus, loadArt, loadSubpackageArt, retryArt, setArtSubpackagePrefix, type ArtImage } from '../render/assets.ts';
import { WECHAT_SUBPACKAGE_NAME, WECHAT_SUBPACKAGE_ROOT } from '../render/subpackage-art.ts';

interface Touch {identifier:number;clientX:number;clientY:number}
interface TouchEvent {changedTouches:Touch[]}
interface WindowInfo {windowWidth:number;windowHeight:number;pixelRatio:number;statusBarHeight?:number;safeArea?:{top:number;bottom:number}}
interface WechatPort extends WechatSharingApi,WechatLeaderboardApi {
  getLaunchOptionsSync?():{query?:unknown};
  loadFont?(path:string):string|null;
  createCanvas():HTMLCanvasElement;
  createOffscreenCanvas?(options:{type:'2d';width:number;height:number}):HTMLCanvasElement;
  createImage():ArtImage;
  createWebAudioContext?():AudioContextPort;
  getFileSystemManager?():{readFile(options:{filePath:string;success:(result:{data:ArrayBuffer})=>void;fail:()=>void}):void};
  getWindowInfo?():WindowInfo;
  getSystemInfoSync():WindowInfo;
  getMenuButtonBoundingClientRect?():{bottom:number};
  getStorageSync(key:string):unknown;
  setStorage(options:{key:string;data:string;success:()=>void;fail:(error:unknown)=>void}):void;
  removeStorage(options:{key:string;success:()=>void;fail:(error:unknown)=>void}):void;
  onTouchStart(callback:(e:TouchEvent)=>void):void;
  onTouchMove(callback:(e:TouchEvent)=>void):void;
  onTouchEnd(callback:(e:TouchEvent)=>void):void;
  onTouchCancel(callback:(e:TouchEvent)=>void):void;
  onHide(callback:()=>void):void;
  onShow(callback:(options?:{query?:unknown})=>void):void;
  onWindowResize?(callback:()=>void):void;
  loadSubpackage?(options:{name:string;success?:()=>void;fail?:(error:unknown)=>void}):void;
  vibrateShort?(options:{type:'light'|'medium'|'heavy';fail?:()=>void}):void;
}
declare const wx:WechatPort;
let session:GameSession,view:GameView,audio:GameAudio;
// Also safe when this entry is accidentally imported by a browser or a partial host.
if(typeof wx!=='undefined'&&wx&&['createCanvas','createImage','getStorageSync','setStorage','removeStorage','onTouchStart','onTouchMove','onTouchEnd','onTouchCancel','onHide','onShow'].every(key=>typeof (wx as unknown as Record<string,unknown>)[key]==='function')&&(typeof wx.getWindowInfo==='function'||typeof wx.getSystemInfoSync==='function')){
loadWechatFont(wx);
function reportArt(){if(getArtStatus().failed)console.warn('部分画面资源未载入，暂用简化画面，可重新载入。');}
const failedPacks=new Set<string>(),inFlight=new Map<string,Promise<void>>();
function requestPack(name:string,ready:()=>void|Promise<void>):Promise<void>{
  const pending=inFlight.get(name);if(pending)return pending;
  const request=new Promise<void>(resolve=>{
    let settled=false;
    const fail=()=>{if(!settled){settled=true;clearTimeout(timer);failedPacks.add(name);resolve();}};
    const timer=setTimeout(fail,15000);
    try{wx.loadSubpackage!({name,fail,success:()=>{
      if(settled)return;
      settled=true;clearTimeout(timer);
      Promise.resolve().then(ready).then(()=>failedPacks.delete(name),()=>failedPacks.add(name)).finally(resolve);
    }});}catch{fail();}
  }).finally(()=>inFlight.delete(name));
  inFlight.set(name,request);return request;
}
const loadHD=()=>requestPack(WECHAT_SUBPACKAGE_NAME,()=>loadSubpackageArt().then(reportArt));
if(typeof wx.loadSubpackage==='function')setArtSubpackagePrefix(WECHAT_SUBPACKAGE_ROOT+'/',true);
void loadArt(()=>wx.createImage()).then(reportArt);
if(typeof wx.loadSubpackage==='function')void loadHD();
const canvas=wx.createCanvas(),ctx=canvas.getContext('2d');
if(!ctx)throw new Error('Canvas 2D unavailable');
const storage:StoragePort={
  async read(key){const data=wx.getStorageSync(key);return data===''||data===undefined||data===null?null:typeof data==='string'?data:JSON.stringify(data);},
  write(key,data){return new Promise((resolve,reject)=>wx.setStorage({key,data,success:resolve,fail:reject}));},
  remove(key){return new Promise((resolve,reject)=>wx.removeStorage({key,success:resolve,fail:reject}));},
};
audio=new GameAudio(()=>{if(typeof wx.createWebAudioContext!=='function')throw new Error('WebAudio unavailable');return wx.createWebAudioContext();},()=>Date.now(),()=>{if(!hidden&&session.profile?.settings.sound)view.notify('声音未能播放，请在设置中试听重试');});
const loadSounds=()=>requestPack('audio',()=>{
  audio.setSampleLoader(path=>new Promise((resolve,reject)=>{
    wx.getFileSystemManager!().readFile({filePath:SOUND_ROOT+'/'+path,success:res=>resolve(res.data),fail:reject});
  }));
});
if(typeof wx.loadSubpackage==='function'&&typeof wx.getFileSystemManager==='function')void loadSounds();
async function reloadResources(){
  await Promise.all([failedPacks.has(WECHAT_SUBPACKAGE_NAME)?loadHD():null,failedPacks.has('audio')?loadSounds():null,retryArt()]);
  reportArt();
}
const feedback=feedbackPort({enabled:()=>!hidden&&!!session.profile?.settings.vibration,now:Date.now,vibrate:type=>{
  if(typeof wx!=='undefined'&&typeof wx.vibrateShort==='function')wx.vibrateShort({type,fail:()=>{}});
}});
const battleFeedback=new BattleFeedback(feedback);
function vibrate(){feedback.playFeedback('tactic');}
session=new GameSession({storage,leaderboard:wechatLeaderboard(wx),ads:new MockAdService(),rewardsEnabled:REWARD_CONFIG.enabled,boonsEnabled:true,now:()=>Date.now(),random:()=>Math.random(),notify:text=>view.notify(text),present:event=>view.present(event),events:events=>{
  view.events(events);
  const battle=session.match?.battle,match=battle?.id??session.profile?.latestResult?.matchId??'';
  // The terminal tick precedes the saved result. Reserve its sound and vibration for that receipt.
  if(battle?.result&&session.page==='battle')return;
  audio.play(events,!hidden&&!!session.profile?.settings.sound,match,session.restorationVersion,battle);
  battleFeedback.consume(events,match,session.restorationVersion);
}});
view=new GameView(ctx,session,()=>{if(!hidden){audio.warning(session.profile?.settings.sound??false);vibrate();}});
if(typeof wx.createOffscreenCanvas==='function')view.createTerrainCanvas=(width,height)=>wx.createOffscreenCanvas!({type:'2d',width,height});
view.resources={failed:()=>failedPacks.size>0,reload:reloadResources};
view.soundPreview=()=>audio.preview();
view.sharing=wechatSharing(wx,()=>{
  const record=session.temporary?null:session.profile?.latestResult;
  if(session.page==='result'&&record){
    const payload=reportPayload(record,session.today,true);
    if(payload)return payload;
  }
  const code=session.page==='prepare'&&session.mapMode!=='daily'?session.preparationShareCode():null;
  return code?preparationPayload(code):{title:`${GAME_TITLE} · 来试试拖兵夺城`};
});
let loaded=false,incoming:string|null=null,lastIncoming:string|null=null;
try{incoming=launchCampaign(typeof wx.getLaunchOptionsSync==='function'?wx.getLaunchOptionsSync().query:undefined);}catch{/* Launch metadata is optional on old runtimes. */}
function receiveCampaign(code:string|null):void{
  if(code===null||code===lastIncoming)return;
  if(!loaded){incoming=code;return;}
  lastIncoming=code;
  if(session.receiveChallenge(code))void session.suspend();
}
function resize():void{
  const info=(typeof wx.getWindowInfo==='function'?wx.getWindowInfo():wx.getSystemInfoSync()),ratio=Math.min(info.pixelRatio,3);
  const validY=(y?:number):y is number=>typeof y==='number'&&Number.isFinite(y)&&y>=0&&y<=info.windowHeight;
  const safeTop=Math.max(validY(info.safeArea?.top)?info.safeArea.top:16,validY(info.statusBarHeight)?info.statusBarHeight:0);
  let menuBottom:number|undefined;
  try{menuBottom=(typeof wx.getMenuButtonBoundingClientRect==='function'?wx.getMenuButtonBoundingClientRect():undefined)?.bottom;}catch{/* Some runtimes cannot report menu geometry. */}
  const top=validY(menuBottom)&&menuBottom>safeTop?menuBottom+12:safeTop+44;
  const bottom=validY(info.safeArea?.bottom)&&info.safeArea.bottom>safeTop?info.windowHeight-info.safeArea.bottom:0;
  canvas.width=Math.round(info.windowWidth*ratio);canvas.height=Math.round(info.windowHeight*ratio);ctx!.setTransform(ratio,0,0,ratio,0,0);
  view.pixelRatio=ratio;
  view.viewport={width:info.windowWidth,height:info.windowHeight,top,bottom};
  view.cancel();
}
wx.onTouchStart(e=>{if(hidden)return;if(session.profile?.settings.sound||session.profile?.settings.music){audio.unlock();if(session.profile?.settings.sound)audio.click(true);}for(const t of e.changedTouches)view.down(t.identifier,t.clientX,t.clientY);});
wx.onTouchMove(e=>{for(const t of e.changedTouches)view.move(t.identifier,t.clientX,t.clientY);});
wx.onTouchEnd(e=>{for(const t of e.changedTouches)view.up(t.identifier,t.clientX,t.clientY);});
wx.onTouchCancel(e=>{for(const t of e.changedTouches)view.cancel(t.identifier);});
let hidden=false,last=Date.now(),previousPage:GameSession['page']|null=session.page;
wx.onHide(()=>{hidden=true;lastIncoming=null;view.cancel();audio.suspend();void session.suspend();});
wx.onShow(options=>{
  hidden=false;last=Date.now();resize();void reloadResources();
  receiveCampaign(launchCampaign(options?.query));
  if(loaded)session.refreshLeaderboard();
});
if(typeof wx.onWindowResize==='function')wx.onWindowResize(resize);
function frame():void{
  const now=Date.now();if(!view.viewportUsable){if(session.page==='battle')void session.suspend();}else if(!hidden)session.tick(Math.min(250,Math.max(0,now-last)),view.aiming);last=now;
  if(!session.profile?.settings.sound){if(audio.stopEffects)audio.stopEffects();else audio.stop();}
  audio.musicTick?.(!!session.profile?.settings.music&&!hidden&&view.viewportUsable,session.page,session.match?.battle);
  // Resizing can pause a resumed match before its first battle frame.
  const page=view.viewportUsable?session.page:null;
  if(page===null?previousPage!==null:previousPage==='battle'&&page!=='battle'&&page!=='result')audio.suspend();
  previousPage=page;
  view.draw(now);requestAnimationFrame(frame);
}
resize();void session.load().then(()=>{loaded=true;receiveCampaign(incoming);});requestAnimationFrame(frame);

}
