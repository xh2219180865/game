import { createBattle } from '../src/core/battle.ts';
import { CITY_ABILITIES } from '../src/core/city-abilities.ts';
import { BASE_CAPACITY, CAMP_CONFIG } from '../src/core/config.ts';
import type { Camp, CityAbility, FactionId, Tier } from '../src/core/types.ts';
import { drawTerrain } from '../src/render/terrain.ts';
import { loadArt } from '../src/render/assets.ts';
import { drawCampGlow } from '../src/render/battle-polish.ts';
import { cityBadgeLayout, drawCityPlaque } from '../src/render/city-identity.ts';
import { CITY_FEET_Y, drawFieldCity } from '../src/render/field-city.ts';

const main=document.querySelector('main')!,sheet=document.querySelector<HTMLElement>('#sheet')!;
const grid=document.querySelector('main canvas') as HTMLCanvasElement;
const dialog=document.querySelector('dialog')!,detail=dialog.querySelector('canvas')!;
const faction=document.querySelector<HTMLSelectElement>('#faction')!;
const terrain=document.querySelector<HTMLSelectElement>('#terrain')!;
const capacity=document.querySelector<HTMLSelectElement>('#capacity')!;
const suppressed=document.querySelector<HTMLInputElement>('#suppression')!;
const plaque=document.querySelector<HTMLInputElement>('#plaque')!;
const reduced=document.querySelector<HTMLInputElement>('#motion')!;
const types=['barracks','archery','relay','fort'] as const;
const abilities:CityAbility[]=['tower','stone','fire','wood','drum','grain'];
const factions=['P','E1','E2','E3'] as const;
const seed=createBattle('A01',{id:'matrix',ruleRevision:'1.8'}).camps[0]!;
const camps:Camp[]=types.flatMap((type,i)=>[1,2,3].flatMap(level=>abilities.map((ability,j)=>({
  ...seed,type,ability,tier:level as Tier,owner:factions[i]!,x:i*80+level*20,y:j*80
}))));
const ground={x:0,y:0};
let selected:Camp|undefined;

function label(camp:Camp):string{return camp.type==='fort'?'铁卫营':CAMP_CONFIG[camp.type].troopName+'营';}
function updateCamps(){
  for(const [i,camp] of camps.entries()){
    camp.owner=faction.value==='mixed'?factions[Math.floor(i/18)]!:faction.value==='neutral'?null:faction.value as FactionId;
    camp.feintUntil=suppressed.checked?Infinity:0;
    const percent=capacity.value==='mixed'?[50,90,100][camp.tier-1]!:Number(capacity.value);
    camp.garrison=Math.ceil(BASE_CAPACITY[camp.tier]*percent/100);
  }
}

// Same actor, glow and final badge as the field, at the 390 px board scale.
function city(c:CanvasRenderingContext2D,camp:Camp,x:number,y:number,zoom:number,time:number){
  const k=(390-16)/360,size=30*k*1.12;
  c.save();c.translate(x,y);c.scale(zoom,zoom);
  drawCampGlow(c,ground,camp.tier,camp.owner,time,reduced.checked,k);
  drawFieldCity(c,0,CITY_FEET_Y-22*size/28,size,camp,true,time,reduced.checked);
  if(plaque.checked){
    const badge=cityBadgeLayout(c,camp,ground,k);
    drawCityPlaque(c,badge,camp,BASE_CAPACITY[camp.tier],time,reduced.checked,false,false);
  }
  c.restore();
}

function surface(canvas:HTMLCanvasElement){
  const {width:w,height:h}=canvas.getBoundingClientRect(),dpr=window.devicePixelRatio||1;
  if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){
    canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
  }
  const c=canvas.getContext('2d')!;
  c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,w,h);
  drawTerrain(c,w,h,[],terrain.value,[],true);
  return {c,w,h};
}

// Only the sheet scrolls. Keep a viewport-sized backing store even at 2× on high-DPI phones.
function layout(){
  const zoom=Number(document.querySelector<HTMLInputElement>('input[name=zoom]:checked')!.value)||0;
  const w=main.clientWidth,h=main.clientHeight,tall=w<h;
  const left=tall?Math.min(88,w*.135):Math.min(78,w*.067),top=tall?Math.min(40,h*.055):Math.min(58,h*.105);
  const cols=tall?6:12,rows=tall?12:6;
  // Include the projecting left flank and the tallest roof above the board point.
  const slotWidth=116,slotHeight=plaque.checked?144:112;
  const dx=Math.max((w-left)/cols,slotWidth*zoom),dy=Math.max((h-top)/rows,slotHeight*zoom);
  return {w,h,tall,left,top,cols,rows,dx,dy,zoom:zoom||Math.min(dx/slotWidth,dy/slotHeight)};
}
let view=layout();
function resize(){
  const prior=view;
  view=layout();
  const {w,h,left,top,dx,dy,cols,rows}=view;
  sheet.style.width=Math.round(left+cols*dx)+'px';
  sheet.style.height=Math.round(top+rows*dy)+'px';
  grid.style.width=w+'px';grid.style.height=h+'px';
  main.scrollTo(main.scrollLeft*dx/prior.dx,main.scrollTop*dy/prior.dy);
  redraw();
}

function draw(time:number){
  if(dialog.open&&selected){
    const {c,w,h}=surface(detail);
    city(c,selected,w/2,h*(plaque.checked?.64:.76),w/148,time);return;
  }
  const {c,w,h}=surface(grid),{tall,left,top,dx,dy,zoom}=view;
  const size=Math.min(17,dx*.21,dy*.29,left/3.5,top/(tall?1.5:2.6));
  const x0=left-main.scrollLeft,y0=top-main.scrollTop;
  c.textBaseline='middle';c.textAlign='center';
  for(let j=0;j<6;j++)for(let i=0;i<12;i++){
    const x=x0+dx*(tall?j:i),y=y0+dy*(tall?i:j);
    if(x+dx<=left||x>=w||y+dy<=top||y>=h)continue;
    city(c,camps[i*6+j]!,x+dx/2,y+dy/2+(plaque.checked?22:39)*zoom,zoom,time);
  }
  c.fillStyle='#554432';c.fillRect(0,0,w,top);c.fillRect(0,top,left,h-top);
  for(let i=0;i<4;i++){
    const x=tall?0:x0+i*dx*3,y=tall?y0+i*dy*3:0;
    c.fillStyle='#FFF2D1';c.font='600 '+size+'px system-ui';
    c.fillText(label(camps[i*18]!),tall?left/2:x+1.5*dx,tall?y+dy*1.5-size*.6:top*.31);
    c.fillStyle='#DEC392';c.font='500 '+size*.82+'px system-ui';
    for(let level=1;level<=3;level++){
      const offset=level-.5;
      c.fillText('Lv'+level,tall?left/2:x+offset*dx,tall?y+offset*dy+size*.6:top*.76);
    }
    if(i>0){c.fillStyle='#BFA575';c.fillRect(x,y,tall?w:1,tall?1:h);}
  }
  for(const [j,ability] of abilities.entries()){
    const x=x0+dx*j,y=y0+dy*j;
    c.fillStyle='#FFECCC';c.font='600 '+size+'px system-ui';
    c.fillText(CITY_ABILITIES[ability].name,tall?x+dx/2:left/2,tall?top/2:y+dy/2);
    if(j>0){c.fillStyle='#9B7A4E4F';c.fillRect(tall?x:0,tall?0:y,tall?1:w,tall?h:1);}
  }
  c.fillStyle='#554432';c.fillRect(0,0,left,top);
}

let frame=0;
function redraw(time=0){
  cancelAnimationFrame(frame);draw(time);
  if(!reduced.checked)frame=requestAnimationFrame(redraw);
}
grid.onclick=e=>{
  const {tall,left,top,dx,dy}=view;
  if(e.offsetX<left||e.offsetY<top)return;
  const x=Math.floor((e.offsetX-left+main.scrollLeft)/dx),y=Math.floor((e.offsetY-top+main.scrollTop)/dy);
  if(x<0||y<0||x>=(tall?6:12)||y>=(tall?12:6))return;
  selected=camps[tall?y*6+x:x*6+y]!;
  dialog.querySelector('strong')!.textContent=label(selected)+' · Lv'+selected.tier+' · '+CITY_ABILITIES[selected.ability!].name;
  dialog.showModal();redraw();
};
dialog.onclick=()=>dialog.close();
dialog.onclose=()=>redraw();
main.onscroll=()=>redraw();
document.querySelector('nav')!.onchange=()=>{updateCamps();resize();};
await loadArt(()=>new Image());
updateCamps();resize();
window.addEventListener('city-art-change',()=>redraw());
new ResizeObserver(resize).observe(main);
