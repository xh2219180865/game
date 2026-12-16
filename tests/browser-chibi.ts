import { SPREAD, CHIBI_SEED, chibiLayout, linkedShips } from '../src/core/chibi.ts';
import { CAMP_CONFIG } from '../src/core/config.ts';
import { MAP_SIZE, sampleBezier } from '../src/core/topology.ts';
import type { CampSeed } from '../src/core/types.ts';
import { building, campPennant } from '../src/render/art.ts';
import { drawArt, loadArt } from '../src/render/assets.ts';
import { drawBattlefieldLandforms } from '../src/render/battlefield-landforms.ts';

declare const __CHIBI_SHIP__:string;
const ship=new Image();
const map=chibiLayout(CHIBI_SEED);
const board=document.querySelector<HTMLElement>('#map')!,ctx=document.querySelector('canvas')!.getContext('2d')!;
const output=document.querySelector('output')!,modes=document.querySelectorAll<HTMLButtonElement>('nav button');
const {width,height}=MAP_SIZE;
const inset=20,visibleHeight=height-2*inset;
ctx.canvas.width=width*2;ctx.canvas.height=visibleHeight*2;
const labels:Record<string,string>={
  P1:'我方',E1:'蓝军',E2:'绿军',E3:'黄军',N1:'西南营',N2:'东南营',N3:'西北营',N4:'东北营',
  N5:'北首船',N6:'北中船',N7:'南中船',N8:'南首船',
};
const label=(id:string)=>labels[id.slice(4)]!;
const camp=(id:string)=>map.camps.find(c=>c.id===id)!;
const isShip=(id:string)=>linkedShips(id).length>0;
const routes=map.roads.map(([a,b])=>({
  from:camp(a),to:camp(b),kind:linkedShips(a).includes(b)?'chain':isShip(a)||isShip(b)?'ferry':'bank',
}));
let mode='all',selected:CampSeed|undefined;

function caption(x:number,y:number,text:string,gold=false){
  ctx.font='bold 18px "Songti SC",serif';
  ctx.textBaseline='middle';ctx.textAlign='center';
  const w=ctx.measureText(text).width+16;
  ctx.fillStyle=gold?'#452614':'#261c14';
  ctx.fillRect(x-w/2,y-13,w,26);
  ctx.strokeStyle=gold?'#ffc55e':'#c2a06c';ctx.lineWidth=1.5;
  ctx.strokeRect(x-w/2,y-13,w,26);
  ctx.fillStyle=gold?'#ffda7f':'#fff5d9';ctx.fillText(text,x,y+1);
}

function draw(){
  ctx.save();ctx.scale(2,2);ctx.translate(0,-inset);
  ctx.fillStyle='#52432f';ctx.fillRect(0,0,width,height);
  drawArt(ctx,'terrain-plains',0,0,width,height,'cover');
  drawBattlefieldLandforms(ctx,{
    climate:'plains',scale:1,river:{points:sampleBezier(map.river),width:112,bank:6},
    bridges:[],mountains:[],details:[],
  },true);
  const adjacent=new Set<string>();
  for(const {from,to,kind} of routes){
    const active=selected?from===selected||to===selected:mode==='all'||mode===kind;
    if(active){adjacent.add(from.id);adjacent.add(to.id);}
    const chain=kind==='chain';
    ctx.save();ctx.globalAlpha=active?1:.2;
    ctx.beginPath();ctx.moveTo(from.x,from.y);ctx.lineTo(to.x,to.y);
    ctx.strokeStyle='#251a11';ctx.lineWidth=chain?11:6;ctx.stroke();
    if(!chain)ctx.setLineDash([8,5]);
    ctx.strokeStyle=chain?'#ffbd50':'#fff1d4';ctx.lineWidth=chain?7:3;ctx.stroke();
    if(chain){ctx.strokeStyle='#57321e';ctx.lineWidth=2.5;ctx.stroke();}
    ctx.restore();
  }
  for(const c of map.camps){
    const {x,y,id}=c,boat=isShip(id);
    ctx.save();
    if(!adjacent.has(id))ctx.globalAlpha=.76;
    if(c===selected){
      ctx.strokeStyle='#342218';ctx.lineWidth=7;ctx.strokeRect(x-47,y-48,94,96);
      ctx.strokeStyle='#ffdb77';ctx.lineWidth=3;ctx.strokeRect(x-47,y-48,94,96);
    }
    if(!boat)building(ctx,x,y-17,40,c.type,c.tier,c.owner);
    else if(ship.naturalWidth)ctx.drawImage(ship,x-44,y-42,88,66);
    campPennant(ctx,x,boat&&!ship.naturalWidth?y-13:y+5,c.garrison,c.owner);
    caption(x,y+(boat&&!ship.naturalWidth?22:31),label(id),boat);
    ctx.restore();
  }
  ctx.restore();
}

const controls=new Map<CampSeed,HTMLButtonElement>();
function refresh(){
  for(const button of Array.from(modes))button.setAttribute('aria-pressed',String(!selected&&button.id===mode));
  for(const [c,button] of controls)button.setAttribute('aria-pressed',String(selected===c));
  if(selected){
    const {id,type,garrison}=selected,links=linkedShips(id);
    const normal=routes.flatMap(({from,to,kind})=>kind==='chain'?[]:from.id===id?[to.id]:to.id===id?[from.id]:[]);
    const connection=links.length?'连至'+links.map(label).join('、'):'未连船';
    output.textContent=label(id)+' · '+CAMP_CONFIG[type].name+' · '+garrison+' 兵 · '+connection+'。普通路通往'+normal.map(label).join('、')+'。';
  }else{
    output.textContent=mode==='chain'?`金线相连的同军邻船在 ${SPREAD.delayMs/1000} 秒后起火，持续 ${SPREAD.durationMs/1000} 秒。抢船可断火。`:
      mode==='bank'?'沿任一岸的虚线经过骑兵营，就能绕开全部连环船。':
      '点据点查看相邻路线。可从我方抢南首船，也可沿西岸绕行。';
  }
  draw();
}
for(const c of [...map.camps].sort((a,b)=>a.y-b.y||a.x-b.x)){
  const button=document.createElement('button');
  button.style.left=c.x/width*100+'%';button.style.top=(c.y-inset)/visibleHeight*100+'%';
  button.setAttribute('aria-label',label(c.id)+'，'+CAMP_CONFIG[c.type].name+'，'+c.garrison+' 兵');
  button.onclick=()=>{selected=selected===c?undefined:c;refresh();};
  board.append(button);controls.set(c,button);
}
for(const button of Array.from(modes))button.onclick=()=>{mode=button.id;selected=undefined;refresh();};
function reset(){mode='all';selected=undefined;refresh();}
window.addEventListener('keydown',e=>{if(e.key==='Escape')reset();});
const small=matchMedia('(max-width:279px),(max-height:393px)');
small.addEventListener('change',()=>{if(small.matches)reset();});
if(__CHIBI_SHIP__){ship.onload=draw;ship.src=__CHIBI_SHIP__;}
refresh();
void loadArt(()=>new Image()).then(draw);
