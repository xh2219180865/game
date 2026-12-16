import { factionOf } from '../src/core/battle.ts';
import { armyPosition } from '../src/core/geometry.ts';
import { CARDS } from '../src/core/progress.ts';
import type { BattleAction, FactionId } from '../src/core/types.ts';
import { building, campPennant, marchingSoldier } from '../src/render/art.ts';
import { drawArt, loadArt } from '../src/render/assets.ts';
import { activeBoat, boatRules, boatStats, boatsUnlocked, BOATS, quota } from './straw-boats.ts';
import { act, advance, createTrial, deck, description, EMPTY_CITY, enemy, equipBoats, front, home, preview, restore, type TrialAction, unlocked } from './empty-city-trial.ts';

const get=<T extends HTMLElement=HTMLButtonElement>(id:string)=>document.getElementById(id) as T;
const canvas=document.querySelector('canvas')!, ctx=canvas.getContext('2d')!;
const count=get<HTMLSelectElement>('count'),hint=get('hint'),cast=get('cast');
for(const n of [3,4,5,6])count.add(new Option(`${n} 场`,String(n)));
const boats=new URLSearchParams(location.search).get('card')==='boats';
const name=boats?'草船借箭':'空城疑兵',threshold=boats?BOATS.completed:EMPTY_CITY.completed;
const eligible=boats?boatsUnlocked:unlocked;
if(boats){
  document.title=document.title.replace('空城疑兵',name);
  document.querySelector('h1')!.textContent=name;
  const link=get<HTMLAnchorElement>('switch');
  link.href='?card=empty';link.textContent='试空城';
}
count.value=String(threshold);
get('rules').textContent=boats?boatRules:description;
function setup(){
  const n=Number(count.value),equip=eligible({formalCompleted:n});
  const trial=createTrial(n,!boats&&equip);
  if(boats&&equip)equipBoats(trial);
  return trial;
}
let t=setup();
const seconds=(ms:number)=>(ms/1000).toFixed(3)+' 秒';
const next=(id:FactionId)=>factionOf(t.battle,id)!.lastActionSequence+1;
const order=():TrialAction=>({kind:'card',cardId:boats?'strawBoats':'emptyCity',targetId:front,faction:'P',sequence:next('P')} as const);
const commands:[string,()=>BattleAction][]=[
  ['敌军进攻',()=>({kind:'dispatch',sourceId:enemy,targetId:front,faction:'E1',sequence:next('E1'),march:true})],
  ['前哨出兵',()=>({kind:'dispatch',sourceId:front,targetId:enemy,faction:'P',sequence:next('P'),march:true})],
  ['本营增援',()=>({kind:'dispatch',sourceId:home,targetId:front,faction:'P',sequence:next('P'),march:true})],
  ['敌施火攻',()=>({kind:'card',cardId:'feint',targetId:front,faction:'E1',sequence:next('E1')})],
  ['敌施箭雨',()=>({kind:'card',cardId:'barrage',targetId:front,faction:'E1',sequence:next('E1')})],
  boats?['前哨铁壁',()=>({kind:'card',cardId:'rampart',targetId:front,faction:'P',sequence:next('P')})]:
  ['收兵回防',()=>({kind:'card',cardId:'recall',targetId:t.battle.armies.find(a=>a.faction==='P'&&!a.maneuver?.returning)?.id??'',faction:'P',sequence:next('P')})],
];
const names=new Map([[home,'本营'],[front,'前哨'],[enemy,'东营']]);
function draw(){
  const b=t.battle;
  ctx.save();
  ctx.scale(2,2);
  ctx.fillStyle='#52432f';ctx.fillRect(0,0,360,171);
  drawArt(ctx,'terrain-plains',0,0,360,171,'cover');
  ctx.translate(0,-350);
  ctx.lineWidth=5;ctx.strokeStyle='#c4a777';
  ctx.beginPath();
  for(const id of names.keys()){
    const c=b.camps.find(c=>c.id===id)!;ctx.lineTo(c.x,c.y);
  }
  ctx.stroke();
  for(const [id,name] of names){
    const c=b.camps.find(c=>c.id===id)!;
    building(ctx,c.x,c.y,68,c.type,c.tier,c.owner);
    campPennant(ctx,c.x,c.y+9,c.garrison,c.owner,false,c.tier);
    ctx.font='bold 15px "Songti SC",serif';ctx.textAlign='center';ctx.lineWidth=4;ctx.strokeStyle='#261a13';
    const label=(c.owner==='P'?'我':'敌')+' · '+name;
    ctx.strokeText(label,c.x,c.y+36);ctx.fillStyle='#fff2d1';ctx.fillText(label,c.x,c.y+36);
  }
  for(const a of b.armies){
    if(!names.has(a.sourceId)||!names.has(a.targetId))continue;
    const p=armyPosition(a,b.gameMs);
    marchingSoldier(ctx,p.x,p.y-17,a.troopType,a.faction,.85,0,0,a.to.x>a.from.x?1:-1);
  }
  ctx.restore();
}
function timing(){
  const d=activeBoat(t.boats,front,t.battle.gameMs);
  const until=boats?(d&&d.atMs+BOATS.durationMs):t.seals[0]?.until;
  const ready=boats?t.boats.ready.P:t.ready.P;
  return {d,until,ready};
}
function refresh(message?:string){
  const b=t.battle,{d,until,ready}=timing(),left=Math.max(0,(ready??0)-b.gameMs);
  document.querySelector('time')!.textContent=seconds(b.gameMs);
  const p=preview(t,order()),locked=!eligible({formalCompleted:t.completed});
  cast.disabled=!p.ok;
  const owner=b.camps.find(c=>c.id===front)?.owner,lost=owner!=='P';
  cast.textContent=lost?'前哨已失守，无法施策':locked?`正式完赛 ${threshold} 场解锁`:p.ok?'在前哨施放'+name:p.reason;
  get('status').textContent=until?(boats?'草船余 ':'封锁余 ')+seconds(until-b.gameMs):boats?'前哨未布船':'前哨未封锁';
  get('ready').textContent=locked?'未解锁':left?'冷却 '+seconds(left):name.slice(0,2)+'就绪';
  get('expiry').disabled=b.status!=='running'||!until&&!left;
  get('expiry').textContent=until?(boats?'草船到期':'封锁到期'):'冷却结束';
  get('slots').textContent=deck(t,'P').map(id=>id==='emptyCity'?'空城':id==='strawBoats'?'草船':CARDS[id].short).join(' · ');
  if(boats){
    const s=boatStats(t.boats,b.gameMs);
    get('totals').textContent=`草船累计 · 抵消 ${s.blocked} · 阵亡 ${s.deaths} · 转化 ${s.converted} · 净损 ${s.net}`;
    get('slots').textContent+=`。布置 ${s.casts} 次，空置 ${s.unused} 次。`+(d?`本次还可转化 ${quota(d)} 兵。`:'');
  }
  for(const [button,command] of controls){
    const a=command();
    const p=preview(t,a);
    button.dataset.valid=String(p.ok);
    button.title=p.ok?'可执行':p.reason;
    if(a.kind==='dispatch'){
      if(a.sourceId===enemy)button.textContent=owner==='E1'?'敌军增援':'敌军进攻';
      if(a.sourceId===home)button.textContent=lost?'本营反攻':'本营增援';
    }
  }
  if(message)hint.textContent=message;
  draw();
}
function issue(a:TrialAction,label:string){
  const result=act(t,a);
  if(!result.ok)return refresh(label+'未执行。'+result.reason+'。');
  if(boats&&a.kind==='card'&&a.cardId==='barrage'){
    const deaths=result.events.find(e=>e.type==='garrison-loss')?.amount??0;
    const armyLoss=result.events.filter(e=>e.type==='army-loss').reduce((n,e)=>n+e.amount!,0);
    const hit=deaths?activeBoat(t.boats,front,t.battle.gameMs)?.hits.at(-1):undefined;
    return refresh(`本轮抵消 ${hit?.blocked??0}，阵亡 ${deaths}，转化 ${hit?.converted??0}。在途损失 ${armyLoss} 兵。`);
  }
  const army=a.kind==='dispatch'?t.battle.armies.at(-1):undefined;
  refresh(label+'已执行。'+(army?`${army.remainingCount} 兵预计于 ${seconds(army.arrivalAtMs)}抵达。`:''));
}
cast.onclick=()=>issue(order(),name);
const controls=new Map<HTMLButtonElement,()=>BattleAction>();
for(const [label,command] of commands){
  const button=document.createElement('button');
  button.textContent=label;
  controls.set(button,command);
  button.onfocus=()=>{hint.textContent=button.textContent+' · '+button.title;};
  button.onclick=()=>issue(command(),button.textContent!);
  document.querySelector('nav')!.append(button);
}
function step(at:number){
  const events=advance(t,at);
  const capture=events.find(e=>e.type==='capture'&&e.targetId===front);
  refresh(t.battle.status==='finished'?'对局已结束，可重开试验。':capture?'前哨易主，原有守城效果解除。':events.some(e=>e.type==='arrival'&&e.targetId===front)?'部队已抵达前哨。':'已推进至 '+seconds(t.battle.gameMs)+'。');
}
for(const button of document.querySelectorAll<HTMLButtonElement>('[data-step]')){
  button.onclick=()=>step(t.battle.gameMs+Number(button.dataset.step));
}
get('expiry').onclick=()=>{const {until,ready}=timing();step(until??ready!);};
get('reload').onclick=()=>{t=restore(JSON.stringify(t));refresh('已从内存重载，战局时间保持不变。');};
function guidance(){
  if(!eligible({formalCompleted:t.completed}))return '未达试验门槛，保留原阵容。';
  return boats?'草船替换收兵。先布船，再点敌施箭雨。重开后试试调换顺序。':'试验阵容用空城替换征兵。先施策，再试敌军进攻。';
}
function restart(){
  t=setup();
  refresh(guidance());
}
count.onchange=restart;
get('restart').onclick=restart;
document.onkeydown=e=>{if(e.key==='Escape'){cast.disabled?get('restart').focus():cast.focus();hint.textContent='已返回试验操作区。';}};
refresh(guidance());
void loadArt(()=>new Image()).then(draw);
