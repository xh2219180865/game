import {BattleFeedback,feedbackPort} from './feedback.ts';
import { loadBrowserFont } from './fonts.ts';
import { GameSession } from '../app/session.ts';
import {shareBattleResult} from './browser-sharing.ts';
import type { StoragePort } from '../app/storage.ts';
import { GameView } from '../render/game.ts';
import { GameAudio } from './audio.ts';
import { getArtStatus, loadArt, retryArt } from '../render/assets.ts';

function reportArt(){if(getArtStatus().failed)console.warn('部分画面资源未载入，暂用简化画面，可重新载入。');}
void loadArt(()=>new Image()).then(reportArt);
void loadBrowserFont();

const canvas=document.querySelector<HTMLCanvasElement>('#game')!;
const ctx=canvas.getContext('2d');
if(!ctx)throw new Error('当前浏览器不支持 Canvas 2D');
const storage:StoragePort={
  async read(key){return localStorage.getItem(key);},
  async write(key,value){localStorage.setItem(key,value);},
  async remove(key){localStorage.removeItem(key);},
};
const audio=new GameAudio(()=>new AudioContext(),()=>Date.now(),()=>{if(!document.hidden&&session.profile?.settings.sound)view.notify('声音未能播放，请在设置中试听重试');});
if(typeof fetch==='function')audio.setSampleLoader(async path=>{
  const response=await fetch(path);if(!response.ok)throw Error('Audio unavailable');
  return response.arrayBuffer();
});
let view:GameView;
const feedback=feedbackPort({enabled:()=>!document.hidden&&!!session.profile?.settings.vibration,now:Date.now,vibrate:type=>{
  if(typeof navigator.vibrate==='function')navigator.vibrate(type==='heavy'?40:type==='medium'?25:15);
}});
const battleFeedback=new BattleFeedback(feedback);
function vibrate(){feedback.playFeedback('tactic');}
const session=new GameSession({storage,shareResult:shareBattleResult,now:()=>Date.now(),random:()=>Math.random(),notify:text=>view.notify(text),events:events=>{
  view.events(events);
  const battle=session.match?.battle,match=battle?.id??session.profile?.latestResult?.matchId??'';
  // The terminal tick precedes the saved result. Reserve its sound and vibration for that receipt.
  if(battle?.result&&session.page==='battle')return;
  audio.play(events,!document.hidden&&!!session.profile?.settings.sound,match,session.restorationVersion,battle);
  battleFeedback.consume(events,match,session.restorationVersion);
}});
view=new GameView(ctx,session,()=>{if(!document.hidden){audio.warning(session.profile?.settings.sound??false);vibrate();}});
view.haptic=(kind)=>feedback.playFeedback(kind);
view.soundPreview=()=>audio.preview();
view.createTerrainCanvas=()=>document.createElement('canvas');
function resize():void{
  const rect=canvas.getBoundingClientRect(),ratio=Math.min(window.devicePixelRatio||1,3);
  const style=getComputedStyle(canvas),safeTop=parseFloat(style.getPropertyValue('--safe-area-top'))||0,safeBottom=parseFloat(style.getPropertyValue('--safe-area-bottom'))||0;
  const top=Math.max(16,safeTop-rect.top),bottom=Math.max(12,rect.bottom-window.innerHeight+safeBottom);
  canvas.width=Math.round(rect.width*ratio);canvas.height=Math.round(rect.height*ratio);ctx!.setTransform(ratio,0,0,ratio,0,0);
  view.pixelRatio=ratio;
  view.viewport={width:rect.width,height:rect.height,top,bottom};controls.style.top=`${top}px`;view.cancel();
}
const point=(e:PointerEvent)=>{const rect=canvas.getBoundingClientRect();return {x:e.clientX-rect.left,y:e.clientY-rect.top};};
canvas.addEventListener('pointerdown',e=>{audio.unlock();audio.click(session.profile?.settings.sound??false);canvas.setPointerCapture(e.pointerId);const p=point(e);view.down(e.pointerId,p.x,p.y);});
canvas.addEventListener('pointermove',e=>{const p=point(e);view.move(e.pointerId,p.x,p.y);});
canvas.addEventListener('pointerup',e=>{const p=point(e);view.up(e.pointerId,p.x,p.y);if(canvas.hasPointerCapture(e.pointerId))canvas.releasePointerCapture(e.pointerId);});
canvas.addEventListener('pointercancel',e=>view.cancel(e.pointerId));
canvas.addEventListener('wheel',e=>{e.preventDefault();view.wheel(e.deltaY);},{passive:false});
window.addEventListener('resize',resize);
document.addEventListener('visibilitychange',()=>{if(document.hidden){view.cancel();audio.suspend();void session.suspend();}else{last=performance.now();requestAnimationFrame(frame);void retryArt().then(reportArt);}});
window.addEventListener('pagehide',()=>{view.cancel();audio.suspend();void session.suspend();});
window.addEventListener('storage',e=>{if(e.key?.startsWith('territory-conquest:')){view.cancel();session.enterRecovery('read','其他窗口修改了本地记录，请重新读取后继续。');}});
window.addEventListener('keydown',e=>{
  if(session.sharePending)return;
  if(e.key==='Escape'&&!e.repeat){
    e.preventDefault();
    if(!view.modal&&session.page==='home'&&controls.contains(document.activeElement)){
      (document.activeElement as HTMLElement).blur();
    }else view.escape();
  }
  if((e.key==='PageDown'||e.key==='PageUp')&&view.viewportUsable&&
    (view.modal||session.page==='recovery'||session.page==='guide'||session.page==='shop')){
    e.preventDefault();
    const step=Math.floor(view.viewport.height*.4);
    view.wheel(e.key==='PageDown'?step:-step);
  }
});
const controls=document.querySelector<HTMLElement>('#controls')!;
let controlSignature='',controlPage:GameSession['page']|null=null;
let controlModal:GameView['modal']=null,returnFocusAction:string|undefined;
// Button positions follow the Canvas in CSS pixels, including moving order cards.
function locate(button:HTMLButtonElement,region:GameView['regions'][number]){
  const {x,y,w,h}=region;
  const geometry=`left:${x}px;top:${y-view.viewport.top}px;width:${w}px;height:${h}px`;
  if(button.dataset.geometry!==geometry){
    button.style.cssText=geometry;
    button.dataset.geometry=geometry;
  }
}
function accessibleControls():void{
  const signature=view.regions.map(r=>r.id+':'+r.label+':'+r.pressed).join('|');
  const modalChanged=controlModal!==view.modal,pageChanged=controlPage!==session.page;
  if(signature===controlSignature&&!modalChanged&&!pageChanged){
    view.regions.forEach((r,i)=>locate(controls.children[i] as HTMLButtonElement,r));
    return;
  }
  controlSignature=signature;controlPage=session.page;
  // Keep existing controls live across transient targeting hints and label changes.
  // Never reuse handlers from another page or a previous confirmation.
  const existing=new Map<string,HTMLButtonElement>();
  if(!modalChanged&&!pageChanged)for(const button of Array.from(controls.children) as HTMLButtonElement[]){
    existing.set(button.dataset.action!,button);
  }
  const focused=controls.contains(document.activeElement)?(document.activeElement as HTMLButtonElement).dataset.action:undefined,previousModal=controlModal;
  if(!previousModal&&view.modal)returnFocusAction=focused;controlModal=view.modal;
  const buttons=view.regions.map(r=>{
    const button=existing.get(r.id)??document.createElement('button');
    if(button.textContent!==r.label)button.textContent=r.label;
    button.dataset.action=r.id;button.dataset.actionLabel=r.label;
    locate(button,r);
    if(r.pressed!==undefined)button.setAttribute('aria-pressed',String(r.pressed));
    else if(button.hasAttribute('aria-pressed'))button.removeAttribute('aria-pressed');
    if(r.toggle){
      button.setAttribute('role','switch');
      button.setAttribute('aria-label',r.toggle.name);
      button.setAttribute('aria-checked',String(r.toggle.enabled));
    }
    button.onclick=()=>{if(!controls.contains(button))return;audio.unlock();audio.click(session.profile?.settings.sound??false);view.haptic?.('tap');view.regions.find(current=>current.id===r.id)?.run();};
    return button;
  });
  const live=new Set(buttons);
  for(const old of Array.from(controls.children))if(!live.has(old as HTMLButtonElement))controls.removeChild(old);
  buttons.forEach((button,index)=>{
    if(controls.children[index]!==button)controls.insertBefore(button,controls.children[index]??null);
  });
  if(focused){
    const target=view.modal?(modalChanged?'modal-cancel':focused):previousModal?returnFocusAction:focused;
    (buttons.find(button=>button.dataset.action===target)??buttons[0])?.focus({preventScroll:true});
  }
  if(!view.modal)returnFocusAction=undefined;
}
let last=performance.now(),remainder=0,previousPage:GameSession['page']|null=session.page;
function frame(now:number):void{
  if(now===last&&last>0)return;
  const delta=Math.min(250,Math.max(0,now-last))+remainder;remainder=delta-Math.floor(delta);last=now;
  if(!view.viewportUsable){if(session.page==='battle')void session.suspend();}else if(!document.hidden)session.tick(Math.floor(delta),view.aiming);
  if(!session.profile?.settings.sound){if(audio.stopEffects)audio.stopEffects();else audio.stop();}
  audio.musicTick?.(!!session.profile?.settings.music&&!document.hidden&&view.viewportUsable,session.page,session.match?.battle);
  // Resizing can pause a resumed match before its first battle frame.
  const page=view.viewportUsable?session.page:null;
  if(page===null&&previousPage!==null)audio.suspend();
  else if(previousPage==='battle'&&page!=='battle'&&page!=='result')audio.stopEffects();
  previousPage=page;
  view.draw(now);accessibleControls();if(!document.hidden)requestAnimationFrame(frame);
}
resize();document.querySelector('#boot')?.remove();void session.load();requestAnimationFrame(frame);
