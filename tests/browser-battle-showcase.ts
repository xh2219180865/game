import { GameSession } from '../src/app/session.ts';
import { GameView } from '../src/render/game.ts';
import { CARD_IDS } from '../src/core/progress.ts';
import { PRESET_SEEDS } from '../src/core/topology.ts';
import { SHOT_INTERVAL } from '../src/core/config.ts';
import { loadArt } from '../src/render/assets.ts';
import { loadBrowserFont } from '../src/platform/fonts.ts';

// Isolated presentation playground, excluded from both production entry points.
await loadArt(()=>new Image());await loadBrowserFont();
const canvas=document.querySelector<HTMLCanvasElement>('canvas')!,ctx=canvas.getContext('2d')!;
const label=document.querySelector<HTMLElement>('#caption')!,params=new URLSearchParams(location.search);
let session:GameSession,view:GameView,working=false,running=params.get('clock')!=='manual',last=performance.now();
const data=new Map<string,string>();
const storage={async read(k:string){return data.get(k)??null;},async write(k:string,v:string){data.set(k,v);},async remove(k:string){data.delete(k);}};
function resize(){
  const width=Math.min(430,Math.max(280,Number(params.get('width'))||375)),height=width===320?568:width===430?932:812;
  canvas.style.width=`${width}px`;canvas.style.height=`${height}px`;
  const dpr=devicePixelRatio||1;canvas.width=width*dpr;canvas.height=height*dpr;ctx.setTransform(dpr,0,0,dpr,0,0);
  if(view)view.viewport={width,height,top:16,bottom:12};
}
async function reset(){
  data.clear();
  session=new GameSession({storage,now:()=>Date.now(),random:()=>.3,notify:message=>view?.notify(message),events:events=>view.events(events),present:event=>view.present(event)});
  view=new GameView(ctx,session);resize();await session.load();
  const p=session.profile!;p.firstDragCompleted=true;p.tutorialFirstWins=['L01','L02','L03'];p.unlockedCardIds=[...CARD_IDS];
  p.activeInventory={mobilize:9,march:9,supply:9,feint:9};p.settings.reducedMotion=params.get('motion')==='reduced';p.settings.sound=false;
  await session.start('A01',false,{version:1,template:'radial',seed:PRESET_SEEDS.radial});
  const b=session.match!.battle,home=b.camps.find(c=>c.id==='A01-P1')!,target=b.camps.find(c=>c.id==='A01-N4')!,center=b.camps.find(c=>c.id==='A01-N5')!;
  home.tier=3;home.garrison=80;target.owner='E1';target.garrison=12;center.owner='E1';center.nextShotAtMs=SHOT_INTERVAL[center.tier];
  for(const f of b.factions)f.nextAiAtMs=240001;
  await session.pause();await session.resume();
  label.textContent='可直接拖兵或使用下方锦囊。';view.draw(0);last=performance.now();
}
async function show(scene:string){
  if(working)return;working=true;
  try{
    await reset();
    if(scene==='clash'){const target=session.match!.battle.camps.find(c=>c.id==='A01-N4')!;target.tier=2;target.garrison=70;}
    if(scene==='fire')await session.action({kind:'card',cardId:'feint',targetId:'A01-N5'});
    else if(scene==='muster')await session.action({kind:'card',cardId:'mobilize',targetId:'A01-P1'});
    else if(scene==='supply')await session.action({kind:'card',cardId:'supply',targetId:'A01-P1'});
    else if(scene!=='reset')await session.action({kind:'dispatch',sourceId:'A01-P1',targetId:'A01-N4',march:scene==='march'});
    label.textContent=({fire:'火烧连营',muster:'营门征兵',supply:'奇兵驰援',march:'急行强袭',clash:'攻城受阻',capture:'行军与夺城',reset:'自由试玩'} as Record<string,string>)[scene]??'自由试玩';
    view.draw(performance.now());
  }finally{working=false;last=performance.now();}
}
document.querySelectorAll<HTMLButtonElement>('[data-scene]').forEach(button=>button.onclick=()=>void show(button.dataset.scene!));
document.querySelector<HTMLButtonElement>('#clock')!.onclick=()=>{running=!running;document.querySelector('#clock')!.textContent=running?'定格画面':'继续播放';last=performance.now();};
document.querySelector<HTMLButtonElement>('#step')!.onclick=()=>{if(!working&&!session.busy){session.tick(100);view.draw(performance.now());}};
function point(e:PointerEvent){const r=canvas.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top};}
canvas.addEventListener('pointerdown',e=>{if(working)return;const p=point(e);canvas.setPointerCapture(e.pointerId);view.down(e.pointerId,p.x,p.y);});
canvas.addEventListener('pointermove',e=>{const p=point(e);view.move(e.pointerId,p.x,p.y);});
canvas.addEventListener('pointerup',e=>{const p=point(e);view.up(e.pointerId,p.x,p.y);if(canvas.hasPointerCapture(e.pointerId))canvas.releasePointerCapture(e.pointerId);});
canvas.addEventListener('pointercancel',()=>view.cancel());
window.addEventListener('keydown',e=>{if(e.key==='Escape')view.escape();});
await show('capture');
function frame(now:number){
  if(running&&!working&&!document.hidden)session.tick(Math.min(100,Math.max(0,now-last)));
  last=now;view.draw(now);requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
