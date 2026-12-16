import { GameSession } from '../src/app/session.ts';
import { AI_NAMES } from '../src/core/ai-config.ts';
import { battleStats, factionOf } from '../src/core/battle.ts';
import { CURRENT_RULES, MILESTONE, passiveGain } from '../src/core/config.ts';
import { asNumber } from '../src/core/fraction.ts';
import { DEFAULT_MATCH_DURATION } from '../src/core/pace.ts';
import { CARDS, freshProfile, PASSIVE_IDS, weekIdAt } from '../src/core/progress.ts';
import { TOPOLOGY_NAMES } from '../src/core/topology.ts';
import type { BasePassiveId } from '../src/core/types.ts';
import { loadBrowserFont } from '../src/platform/fonts.ts';
import { cardSymbol } from '../src/render/art.ts';
import { loadArt } from '../src/render/assets.ts';
import { GameView } from '../src/render/game.ts';
import { depart, ExpeditionStore, layers, phase, retire, slot, stages, type Expedition } from './expedition.ts';

const get=<T extends HTMLElement=HTMLElement>(selector:string)=>document.querySelector<T>(selector)!;
const canvas=get<HTMLCanvasElement>('#game'),ctx=canvas.getContext('2d')!,camp=get('#camp'),controls=get('#controls');
const choices=get('#choices'),actions=get('#actions'),small=get('#small'),reduced=get<HTMLInputElement>('input');
reduced.checked=matchMedia('(prefers-reduced-motion: reduce)').matches;
const store=new ExpeditionStore();
let run:Expedition={legs:[],retired:false},error:'read'|'write'|null=null,confirmExit=false;
try{run=store.load(localStorage);}catch{error='read';}
const current=()=>run.legs.at(-1)?.battle;
let session:GameSession,view:GameView,lastSave=0,lastOrder=0,lastFrame=0,remainder=0;
function bind(){
  const now=Date.now(),battle=current();
  // The only persistent port on this page is the expedition checkpoint.
  session=new GameSession({now:Date.now,random:Math.random,notify:text=>view.notify(text),events:batch=>view.events(batch),
    storage:{async read(){return null;},async write(){throw Error('远征不能写入普通档');},async remove(){throw Error('远征不能删除普通档');}}});
  session.profile=freshProfile(now,'expedition');
  session.profile.settings.reducedMotion=reduced.checked;
  view=new GameView(ctx,session);
  if(battle&&phase(run)==='battle'){
    session.temporary={battle,modeId:'arena-four',rankedCommitment:false,realStartedAt:now,startWeekId:weekIdAt(now)};
    session.page=battle.status==='paused'?'pause':'battle';
    lastSave=battle.gameMs;lastOrder=factionOf(battle,'P')!.lastActionSequence;
  }
  resize();
}
function resize(){
  const {width,height}=canvas.getBoundingClientRect(),ratio=Math.min(3,devicePixelRatio||1);
  const style=getComputedStyle(get('main'));
  canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio);
  ctx.setTransform(ratio,0,0,ratio,0,0);
  view.pixelRatio=ratio;
  view.viewport={width,height,top:Math.max(16,parseFloat(style.getPropertyValue('--top'))||0),
    bottom:Math.max(12,parseFloat(style.getPropertyValue('--bottom'))||0)};
  small.hidden=view.viewportUsable;
  if(!small.hidden&&camp.hidden)pause();
  camp.inert=controls.inert=!small.hidden;
}
function save(){
  try{
    store.save(localStorage,run);
    const b=current();
    if(b){lastSave=b.gameMs;lastOrder=factionOf(b,'P')!.lastActionSequence;}
    error=null;
  }catch{
    error='write';
    void session.suspend();
  }
}
function pause(){
  if(!camp.hidden)return;
  void session.suspend();
  view.cancel();save();panel();
}
function play(){
  if(error||!small.hidden||document.hidden||phase(run)!=='battle')return;
  void session.resume();
  camp.hidden=true;canvas.focus({preventScroll:true});lastFrame=performance.now();remainder=0;
  view.draw(lastFrame);keyboard();
}
function button(parent:HTMLElement,label:string,click:()=>void){
  const el=document.createElement('button');
  el.textContent=label;el.onclick=()=>{if(parent.contains(el))click();};
  parent.append(el);return el;
}
function benefit(id:BasePassiveId,n:number){
  const effect={farming:'产兵',logistics:'普通行军',fortification:'容量'}[id];
  const percent=Number((100*asNumber(passiveGain(id,n,CURRENT_RULES))).toFixed(2));
  const extra={farming:'夺城最多补 '+MILESTONE.captureTroops+' 兵',logistics:'速度上限 '+MILESTONE.speedLimit,
    fortification:'升级门槛减 '+MILESTONE.thresholdReduction+' 兵'};
  return effect+' +'+percent+'%'+(n>=MILESTONE.layers?' · '+extra[id]:'');
}
function pickOrder(index:number){
  const levels=layers(run);
  let picked:BasePassiveId|undefined;
  const launch=button(actions,'出征',()=>{
    if(!picked||!depart(run,index,picked))return;
    bind();save();
    if(error||!small.hidden||document.hidden)panel();else play();
  });
  launch.disabled=true;
  for(const id of PASSIVE_IDS){
    const next=levels[id]+1,el=button(choices,'',()=>{
      picked=id;launch.disabled=false;launch.textContent='携'+CARDS[id].short+'出征';
      for(const candidate of choices.children)candidate.setAttribute('aria-pressed',String(candidate===el));
    });
    el.setAttribute('aria-pressed','false');
    const art=document.createElement('canvas'),info=document.createElement('span');
    art.width=art.height=120;
    const title=document.createElement('strong'),effect=document.createElement('small');
    title.textContent=CARDS[id].name+' · '+next+' 层';
    effect.textContent=benefit(id,next);info.append(title,effect);el.append(art,info);
    void ready.then(()=>cardSymbol(art.getContext('2d')!,60,60,58,id));
  }
}
function panel(){
  camp.hidden=false;controls.replaceChildren();signature='';actions.replaceChildren();choices.replaceChildren();
  const state=phase(run),b=current(),count=run.legs.length,levels=layers(run);
  const done=state==='lost'||state==='retired'||state==='cleared';
  const index=state==='battle'||done?count-1:count;
  const stage=stages[index]!,name=TOPOLOGY_NAMES[stage.topology.template];
  get('#banner').textContent=error?'独立试局':done?'远征战报':'第 '+(index+1)+' 战 · '+AI_NAMES[stage.difficulty]+'电脑';
  get('h1').textContent=error?'存档提示':done?({lost:'远征失利',retired:'已收兵',cleared:'三战全胜'})[state]:state==='start'?'三局远征':name;
  get('#route').textContent=stages.map(s=>TOPOLOGY_NAMES[s.topology.template]).join(' › ');
  const summary=PASSIVE_IDS.filter(id=>levels[id]).map(id=>CARDS[id].short+' '+levels[id]+' 层').join(' · ');
  const title=get('h2'),detail=get('#detail');
  const reports=run.legs.map(({battle,pick},i)=>{
    const stats=battleStats(battle).find(s=>s.faction==='P')!,rank=battle.result?.playerRank;
    const result=!rank?'未完':rank===1&&!battle.result?.independentWinner?'并列第一':'第 '+rank+' 名';
    return TOPOLOGY_NAMES[stages[i]!.topology.template]+' · '+CARDS[pick].short+' · '+result+' · '+stats.camps+' 城 '+stats.troops+' 兵';
  });
  if(error){
    title.textContent='远征已暂停';detail.textContent=error==='read'?'无法读取远征记录，原记录已保留。':'写入失败或其他窗口已更新。进度暂留本页，请重试保存。重新读取将放弃未保存的进度。';
    button(actions,'重新读取',()=>location.reload());
    if(error==='write')button(actions,'重试保存',()=>{save();panel();});
  }else if(confirmExit){
    title.textContent='结束这次远征？';detail.textContent='收兵后不能续战，已选兵法随本次远征结束。';
    button(actions,'返回',()=>{confirmExit=false;panel();});
    button(actions,'确认收兵',()=>{confirmExit=false;retire(run);save();panel();});
  }else if(done){
    title.textContent=summary;
    const reason=state==='cleared'?'三战独胜，远征结束。':state==='lost'?
      (!b!.hasPlayerDispatch?'本局未派兵，无法晋级。':'本局未独胜，远征结束。'):'本次远征已结束。';
    detail.textContent=[...reports,reason+'\n下次从零层开始。'].join('\n');
    button(actions,'再启远征',()=>{run={legs:[],retired:false};bind();save();panel();});
  }else{
    if(b)button(actions,'收兵',()=>{confirmExit=true;panel();});
    if(state==='battle'){
      title.textContent='战局暂停';detail.textContent=summary+'\n剩余 '+Math.ceil((b!.deadlineMs!-b!.gameMs)/1000)+' 秒 · 下次打开可续战';
      button(actions,'继续战斗',play);
    }else{
      title.textContent=b?'独胜 · 任选一项强化':name+' · 选择初始兵法';
      detail.textContent=b?reports.at(-1)+'\n已有 '+summary:
        '每战限时 '+DEFAULT_MATCH_DURATION/60000+' 分钟，派兵并独胜才能晋级。\n胜后可叠加或换选，末战迎战精锐。';
      pickOrder(count);
    }
  }
  camp.scrollTop=0;title.focus({preventScroll:true});
}
let signature='';
function keyboard(){
  const key=view.regions.map(r=>r.id+':'+r.label).join('|');
  if(signature===key)return;
  const focus=controls.contains(document.activeElement)?(document.activeElement as HTMLElement).dataset.id:null;
  controls.replaceChildren();signature=key;
  for(const {id,label} of view.regions){
    const el=button(controls,label,()=>{view.regions.find(r=>r.id===id)?.run();afterInput();});
    el.dataset.id=id;if(focus===id)el.focus();
  }
  if(focus&&!controls.contains(document.activeElement))controls.querySelector('button')?.focus();
}
function afterInput(){
  if(session.page!=='battle'){pause();return;}
  const b=current()!;
  if(lastOrder!==factionOf(b,'P')!.lastActionSequence||b.gameMs-lastSave>=5000){
    save();if(error)panel();
  }
}
function frame(now:number){
  if(camp.hidden&&!document.hidden&&small.hidden){
    const dt=Math.min(250,Math.max(0,now-lastFrame))+remainder;
    remainder=dt%1;lastFrame=now;
    session.tick(Math.floor(dt),view.aiming);afterInput();
    if(camp.hidden){view.draw(now);keyboard();}
  }
  requestAnimationFrame(frame);
}
for(const kind of ['pointerdown','pointermove','pointerup'] as const)canvas.addEventListener(kind,e=>{
  if(!camp.hidden||!small.hidden)return;
  const box=canvas.getBoundingClientRect(),x=e.clientX-box.left,y=e.clientY-box.top;
  if(kind==='pointerdown'){canvas.setPointerCapture(e.pointerId);view.down(e.pointerId,x,y);}
  else if(kind==='pointermove')view.move(e.pointerId,x,y);
  else{view.up(e.pointerId,x,y);afterInput();}
});
canvas.onpointercancel=e=>view.cancel(e.pointerId);
window.onkeydown=e=>{
  if(e.key!=='Escape'||e.repeat||!small.hidden)return;
  if(!camp.hidden){if(confirmExit){confirmExit=false;panel();}else play();}
  else{view.escape();afterInput();}
};
window.onresize=resize;
window.onpagehide=pause;
document.onvisibilitychange=()=>{if(document.hidden)pause();};
window.onstorage=e=>{
  if(e.key!==slot&&e.key!==null)return;
  if(!camp.hidden)pause();
  else if(!error){error='read';confirmExit=false;panel();}
};
reduced.onchange=()=>{session.profile!.settings.reducedMotion=reduced.checked;};
const ready=loadArt(()=>new Image());
void loadBrowserFont();
bind();panel();requestAnimationFrame(frame);
