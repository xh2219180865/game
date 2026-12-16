import { building } from '../src/render/art.ts';
import { drawArt, loadArt } from '../src/render/assets.ts';
import { advance, DEPOT, DRUM, exercise, HOME, RESERVE } from './decoy.ts';

const ctx=document.querySelector('canvas')!.getContext('2d')!;
const groups=Array.from(document.querySelectorAll('nav'),n=>Array.from(n.querySelectorAll('button')));
const guard=matchMedia('(max-width:279px),(max-height:393px)');
// Derive the last viable order from the current road and march rules.
const reference=exercise(true,0);
const drumTravel=reference.fade!-reference.start;
const lastOrder=reference.fade!-reference.t.battle.armies[1]!.arrivalAtMs;
const delays=[lastOrder,lastOrder+1];
const sites:Record<string,[number,number,string]>={
  [DEPOT]:[62,73,'西仓'],[RESERVE]:[298,73,'箭塔'],[HOME]:[62,252,'我军'],[DRUM]:[298,252,'战鼓营'],
};
const gold='#ffce6b',blue='#a1dcff',white='#fff0cf';
const ms=(value:number)=>value.toLocaleString('zh-CN')+' 毫秒';
let step=0,bluff=true,late=false;

function label(x:number,y:number,text:string,color:string){
  ctx.font='bold 19px "Songti SC",serif';ctx.textAlign='center';ctx.textBaseline='middle';
  const w=ctx.measureText(text).width+14;
  ctx.fillStyle='#241913';ctx.fillRect(x-w/2,y-15,w,30);
  ctx.strokeStyle=color;ctx.lineWidth=1;ctx.strokeRect(x-w/2,y-15,w,30);
  ctx.fillStyle=color;ctx.fillText(text,x,y+1);
}
function route(from:string,to:string,text:string,color:string,dashed=false){
  const [x,y]=sites[from]!,[u,v]=sites[to]!;
  ctx.save();ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u,v);
  ctx.lineWidth=7;ctx.strokeStyle='#301e13';ctx.stroke();
  if(dashed)ctx.setLineDash([8,6]);
  ctx.lineWidth=4;ctx.strokeStyle=color;ctx.stroke();ctx.restore();
  if(text)label((x+u)/2,(y+v)/2,text,color);
}

function render(){
  const delay=delays[Number(late)]!;
  const {t,start,arrival,decision}=exercise(bluff,delay);
  const b=t.battle,attack=b.armies[0]!,aid=b.armies[1]!;
  const fade=start+drumTravel;
  const destination=sites[aid.targetId]![2],defends=aid.targetId===DEPOT;
  const due=aid.arrivalAtMs;
  advance(t,[decision,fade,arrival][step]!);
  const camp=(id:string)=>b.camps.find(c=>c.id===id)!;
  const taken=camp(DEPOT).owner==='P';
  const headline=step===0?'急行救'+destination:step===1?(bluff?'疑兵消散':'援军入城'):taken?'我军夺下西仓':'敌军守住西仓';
  const notice=step===0?
    (bluff?'战鼓营先告急。'+(defends?'援军已赶不及，改救西仓。':'援军能与疑兵同时到达。'):'只有西仓告急。')+
      '箭塔派出 '+aid.initialCount+' 兵，出兵后 '+ms(due-start)+'到达'+destination+'。':
    step===1?(bluff?'疑兵到营即散，不伤守军。':'战鼓营没有遭到攻击。')+
      destination+'已获援，真兵还需 '+ms(arrival-fade)+'抵达西仓。':
    '西仓现有 '+camp(DEPOT).garrison+' 兵。'+(taken?'敌军救错了城。把下令时机调晚 '+ms(delays[1]!-delays[0]!)+'，再看西仓。':
      bluff?'援军没去战鼓营，疑兵未能引开守军。':'试试加派疑兵，比较同一时刻的守军。');
  document.querySelector('strong')!.textContent=headline;
  document.querySelector('time')!.textContent='出兵后 '+ms(b.gameMs-start);
  document.querySelector('output')!.textContent=notice;
  ctx.canvas.setAttribute('aria-label','我军攻西仓，'+(bluff?'佯攻战鼓营，':'')+'箭塔驰援'+destination+'。'+headline);
  ctx.save();ctx.scale(2,2);
  ctx.fillStyle='#534230';ctx.fillRect(0,0,360,344);drawArt(ctx,'terrain-plains',0,0,360,344,'cover');
  ctx.fillStyle='rgba(32,19,9,.23)';ctx.fillRect(0,0,360,344);
  for(const id of [DEPOT,DRUM])route(RESERVE,id,id===aid.targetId?(step?'已增援':(defends?'← ':'↓ ')+'援 '+aid.initialCount):'',id===aid.targetId?blue:'#8b7858');
  route(HOME,DEPOT,step===2?'已交战':'↑ 真 '+attack.initialCount,gold);
  if(bluff&&step===0)route(HOME,DRUM,'疑 '+attack.initialCount+' →',white,true);
  else if(bluff)label(180,252,'已消散',white);
  for(const [id,[x,y,name]] of Object.entries(sites)){
    const c=camp(id);
    building(ctx,x,y-9,51,c.type,c.tier,c.owner);
    label(x,y+37,name+' '+c.garrison,c.owner==='P'?gold:blue);
  }
  ctx.restore();
  const selected=[step,Number(bluff),Number(late)];
  groups.forEach((row,i)=>row.forEach((btn,j)=>{
    btn.setAttribute('aria-pressed',String(j===selected[i]));
    if(i===0&&j===1)btn.textContent=bluff?'消散':'入城';
    if(i===2)btn.textContent=ms(delays[j]!)+'下令';
  }));
}
function reset(){step=0;bluff=true;late=false;render();}
groups.forEach((row,i)=>row.forEach((btn,j)=>btn.onclick=()=>{
  if(guard.matches)return;
  if(i===0)step=j;
  if(i===1)bluff=!!j;
  if(i===2)late=!!j;
  render();
}));
guard.addEventListener('change',()=>{if(guard.matches)reset();});
window.addEventListener('keydown',e=>{if(e.key==='Escape')reset();});
render();
void loadArt(()=>new Image()).then(render);
