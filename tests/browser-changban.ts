import { factionOf } from '../src/core/battle.ts';
import { BASE_ACTIVE_IDS } from '../src/core/config.ts';
import { armyPosition } from '../src/core/geometry.ts';
import { CARDS } from '../src/core/progress.ts';
import { cooldownLeft } from '../src/core/tactics.ts';
import type { ActiveCardId, Point } from '../src/core/types.ts';
import { building, campPennant, cardSymbol, marchingSoldier } from '../src/render/art.ts';
import { drawArt, loadArt } from '../src/render/assets.ts';
import { drawRoads } from '../src/render/tactical-art.ts';
import { act, advance, CORE, createTrial, HOLD_MS, names, quit, restore, snapshot } from './changban.ts';

const get=<T extends HTMLElement=HTMLButtonElement>(selector:string)=>document.querySelector<T>(selector)!;
const canvas=get<HTMLCanvasElement>('#board'),ctx=canvas.getContext('2d')!;
const pause=get('#pause'),start=get('#start'),hint=get('#hint'),panel=get('aside'),sites=get('#sites');
const difficulty=get<HTMLSelectElement>('select'),reduced=get<HTMLInputElement>('input');
const small=matchMedia('(max-width:279px),(max-height:393px),(orientation:landscape)');
reduced.checked=matchMedia('(prefers-reduced-motion:reduce)').matches;
const slot='changban-trial:v1';
let trial=createTrial('beginner'),preview=true,lastSave=0;
function warning(){get('#warning').textContent='试局读写失败，当前进度仅在内存中';}
try{
  const raw=sessionStorage.getItem(slot);
  if(raw){trial=restore(raw);preview=false;}
}catch{warning();}
function save(){
  if(preview)return;
  try{sessionStorage.setItem(slot,snapshot(trial));lastSave=trial.battle.gameMs;}catch{warning();}
}
let source='',card:ActiveCardId|undefined,drag='',message='',until=0;
const running=()=>!preview&&trial.battle.status==='running'&&!small.matches;
const seconds=(ms:number)=>Math.ceil(ms/1000)+' 秒';
function clear(){source=drag=message='';card=undefined;}
function pauseTrial(){
  clear();
  if(!preview&&!trial.report){trial.battle.status='paused';save();}
  refresh();
  if(!panel.hidden&&!small.matches)get('#resume').focus();
}
pause.onclick=pauseTrial;
window.addEventListener('pagehide',pauseTrial);
document.addEventListener('visibilitychange',()=>{if(document.hidden)pauseTrial();});
small.onchange=pauseTrial;
window.onkeydown=e=>{
  if(e.key!=='Escape'||preview||trial.report)return;
  if(source||card){clear();refresh();}
  else if(running())pauseTrial();
  else if(!small.matches)get('#resume').click();
};
let previous=performance.now();
function resume(){
  if(small.matches||document.hidden||trial.report)return;
  previous=performance.now();preview=false;trial.battle.status='running';save();refresh();pause.focus();
}
get('#resume').onclick=resume;
get('#quit').onclick=()=>{quit(trial);save();refresh();start.focus();};
function setup(){
  clear();trial=createTrial(difficulty.value==='normal'?'normal':'beginner');
  preview=true;refresh();
}
difficulty.value=trial.difficulty;
difficulty.onchange=setup;
start.onclick=()=>{setup();resume();};
function target(id:string){
  if(!running())return;
  message='';
  const c=trial.battle.camps.find(c=>c.id===id)!;
  if((!card||card==='march')&&!source){
    if(c.owner==='P')source=id;
    else{message='先选我方城，再点相邻城';until=trial.battle.gameMs+2000;}
  }else if(id===source)clear();
  else{
    const result=act(trial,card&&card!=='march'?{kind:'card',cardId:card,targetId:id}:
      {kind:'dispatch',sourceId:source,targetId:id,march:card==='march'});
    const label=card&&card!=='march'?CARDS[card].name:'派出 '+result.events[0]?.amount+' 兵';
    clear();message=result.ok?names[id]+' · '+label:result.reason;until=trial.battle.gameMs+2000;
    if(result.ok)save();
  }
  refresh();
}
const buttons=new Map<string,HTMLButtonElement>();
const xPct=(x:number)=>x/360*100,yPct=(y:number)=>(y-30)/480*100;
for(const c of [...trial.battle.camps].sort((a,b)=>a.y-b.y||a.x-b.x)){
  const el=document.createElement('button');buttons.set(c.id,el);
  el.style.left=xPct(c.x)+'%';el.style.top=yPct(c.y)+'%';
  el.onpointerdown=e=>{if(e.isPrimary&&e.button===0){el.setPointerCapture(e.pointerId);drag=c.id;}};
  el.onpointercancel=()=>{drag='';};
  el.onpointerup=e=>{
    if(!e.isPrimary)return;
    const from=drag;drag='';
    const hit=document.elementFromPoint(e.clientX,e.clientY);
    const to=[...buttons].find(([,node])=>node===hit)?.[0];
    if(!from||!to)return;
    if(from!==to){
      if(card&&card!=='march')return;
      source=from;
    }
    target(to);
  };
  el.onclick=e=>{if(e.detail===0)target(c.id);};
  sites.append(el);
}
const cards=new Map<ActiveCardId,HTMLButtonElement>();
for(const id of BASE_ACTIVE_IDS){
  const el=document.createElement('button'),icon=document.createElement('canvas');
  icon.width=icon.height=108;el.append(icon,document.createElement('span'));
  el.title=CARDS[id].description;
  el.onclick=()=>{const next=card===id?undefined:id;clear();card=next;refresh();};
  cards.set(id,el);get('nav').append(el);
}
function draw(){
  const b=trial.battle,w=canvas.clientWidth,h=canvas.clientHeight;
  if(!w||!h)return;
  if(canvas.width!==w*2||canvas.height!==h*2){canvas.width=w*2;canvas.height=h*2;}
  const point=({x,y}:Point)=>({x:w*xPct(x)/100,y:h*yPct(y)/100});
  const scale=Math.min(1.25,w/330,h/335);
  ctx.save();ctx.scale(2,2);
  drawArt(ctx,'terrain-plains',0,0,w,h,'cover');
  drawRoads(ctx,b,point,source||null,scale);
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round';ctx.lineWidth=4;ctx.strokeStyle='#1a110b';
  function label(text:string,x:number,y:number,color='#fff1cb'){
    ctx.strokeText(text,x,y);ctx.fillStyle=color;ctx.fillText(text,x,y);
  }
  // Draw troops beneath city labels. Keep vertical traffic counts beside the road.
  for(const a of b.armies){
    const {x,y}=point(armyPosition(a,b.gameMs)),frame=reduced.checked?0:Math.floor(b.gameMs/110)%6;
    marchingSoldier(ctx,x,y-3,a.troopType,a.faction,scale,0,0,a.to.x>=a.from.x?1:-1,frame);
    ctx.font='bold 12px system-ui';
    const vertical=a.from.x===a.to.x;
    const tx=vertical?x+(x>w*.7?-1:1)*Math.min(w*.17,51):x;
    label((a.faction==='P'?'我':'敌')+a.remainingCount,tx,vertical?y:y-23,a.faction==='P'?'#ffe395':'#fff');
  }
  for(const c of b.camps){
    const {x,y}=point(c),core=c.id===CORE;
    building(ctx,x,y-14*scale,(core?39:34)*scale,c.type,c.tier,c.owner);
    campPennant(ctx,x,y+7*scale,c.garrison,c.owner,source===c.id);
    ctx.font='bold '+(core?15:13)+'px "Songti SC",serif';
    const side=c.owner==='P'?'我':c.owner?'敌':'中';
    label(side+' · '+names[c.id],x,y+Math.max(32,37*scale),core?'#ffdb70':'#fff1cb');
    const effects=[[c.rampartUntil,'壁'],[c.mobilizeUntil,'征'],[c.feintUntil,'火']] as const;
    const active=effects.flatMap(([end,id])=>end&&end>b.gameMs?[id+Math.ceil((end-b.gameMs)/1000)]:[]);
    if(active.length)label(active.join(' '),x,y-39*scale,'#ffda89');
  }
  ctx.restore();
}
const titles={lost:'长坂桥失守',held:'坚守成功',cleared:'提前清敌',quit:'已退出试局'};
function refresh(){
  const {battle:b,report}=trial,live=running(),left=HOLD_MS-b.gameMs;
  get('time').textContent=report?'终局':'余 '+seconds(left);
  get('#objective').textContent='守住长坂桥 '+seconds(HOLD_MS)+' · 失守即败，清敌即胜';
  pause.disabled=!live;pause.textContent=preview?'试局':report?'战报':live?'暂停':'已暂停';
  start.disabled=!preview&&!report;start.textContent=preview?'开始坚守':report?'再战一局':'坚守中';
  difficulty.disabled=!preview&&!report;
  panel.hidden=preview||live;
  get('#resume').hidden=get('#quit').hidden=!!report;
  get('h2').textContent=report?titles[report.outcome]:'战局暂停';
  const stats=b.strategyStats!;
  const timing=report?.outcome==='lost'&&report.atMs===HOLD_MS?'截止时敌军夺桥':'用时 '+b.gameMs/1000+' 秒';
  if(!panel.hidden)get('#detail').textContent=report?
    [timing+' · 余城 '+report.cities+' 座','桥头守军 '+report.garrison+' 兵 · 铁壁挡下 '+stats.blocked+' 兵',
      '征兵 '+stats.recruits+' · 驰援 '+stats.supplied,'试局不计排名、军功或战赏'].join('\n'):
    '守住长坂桥即可，其他城池可以放弃。\n截止时先结算抵达的部队。\n刷新可续战，退出不计成绩。';
  for(const c of b.camps){
    const el=buttons.get(c.id)!;el.disabled=!live;
    el.setAttribute('aria-label',names[c.id]+'，'+(c.owner==='P'?'我方':c.owner?'敌方':'中立')+'，'+c.garrison+' 兵');
    el.setAttribute('aria-pressed',String(source===c.id));
  }
  for(const [id,el] of cards){
    const left=cooldownLeft(b,factionOf(b,'P')!,id);
    el.disabled=!live||left>0;el.setAttribute('aria-pressed',String(card===id));
    el.lastElementChild!.textContent=left?seconds(left):CARDS[id].short;
    el.setAttribute('aria-label',CARDS[id].name+(left?'，冷却 '+seconds(left):''));
  }
  const next=trial.schedule.find(w=>w.atMs>b.gameMs&&b.camps.some(c=>c.id===w.from&&c.owner!=='P'));
  const wave=next?names[next.from]+'将在 '+seconds(next.atMs-b.gameMs)+'后进攻'+names[next.to]:'守住桥头，等候最后一击';
  const text=preview?'拖动己城派兵，点策略再选城。试局不计奖。':report?'仅保留本标签页的最近一局':!live?'已暂停，倒计时和行军已冻结':
    message&&until>b.gameMs?message:source?names[source]+'出兵 · 点相邻城，或再点原城取消':
    card?CARDS[card].name+' · '+(card==='march'?'从己城拖向邻城':card==='feint'||card==='barrage'?'选择敌城':'选择己城'):wave;
  if(hint.textContent!==text)hint.textContent=text;
  draw();
}
function tick(now:number){
  if(running()){
    const b=trial.battle,dt=Math.min(250,Math.max(0,Math.floor(now-previous)));
    previous=now-Math.max(0,now-previous)%1;
    const events=advance(trial,b.gameMs+dt);
    if(trial.report||b.gameMs-lastSave>=5000)save();
    if(trial.report){clear();refresh();start.focus();}
    else if(events.length||Math.floor((b.gameMs-dt)/100)!==Math.floor(b.gameMs/100))refresh();
    else if(b.armies.length)draw();
  }
  requestAnimationFrame(tick);
}
refresh();
new ResizeObserver(draw).observe(canvas);
void loadArt(()=>new Image()).then(()=>{
  for(const [id,el] of cards)cardSymbol(el.querySelector('canvas')!.getContext('2d')!,54,54,53,id);
  draw();
});
requestAnimationFrame(tick);
