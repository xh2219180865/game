import type { ActiveCardId, CardId } from '../core/types.ts';
import { UI } from './ui-theme.ts';
import { rounded } from './art.ts';
import { drawArt } from './assets.ts';
import { drawStrategyIllustration } from './strategy-illustration.ts';

/** An unlettered cloth order held between two worn battens; content and input stay caller-owned. */
export function drawOrderMount(ctx:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,muted=false):void{
  if(![x,y,w,h,x+w,y+h].every(Number.isFinite)||w<24||h<24)return;
  ctx.save();ctx.setLineDash([]);ctx.lineJoin='round';
  ctx.shadowBlur=0;ctx.shadowOffsetX=0;ctx.shadowOffsetY=0;
  ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip();
  ctx.fillStyle=muted?'#10101070':'#100D0A70';ctx.fillRect(x+3,y+3,w-3,h-3);
  ctx.beginPath();ctx.moveTo(x+4,y+3);ctx.lineTo(x+w-4,y+3);ctx.lineTo(x+w-5,y+h-5);
  ctx.lineTo(x+w*.73,y+h-7);ctx.lineTo(x+w*.45,y+h-5);ctx.lineTo(x+5,y+h-7);ctx.closePath();
  ctx.fillStyle=muted?'#C6C6C6':'#D7C09A';ctx.fill();
  ctx.save();ctx.clip();
  if(!muted)drawArt(ctx,'silk-texture',x+4,y+3,w-8,h-8,'cover');
  ctx.fillStyle=muted?'#74747418':'#70502C17';ctx.fillRect(x+4,y+3,w-8,h-8);ctx.restore();
  for(const yy of [y+1,y+h-6]){
    ctx.fillStyle=muted?'#515151':'#3C2A1D';ctx.fillRect(x,yy,w,5);
    ctx.fillStyle=muted?'#898989':'#A18154';ctx.fillRect(x+1,yy+.5,w-2,.7);
    ctx.fillStyle=muted?'#13131380':'#130E0B80';ctx.fillRect(x+2,yy+3,w-4,1);
    for(const xx of [x+7,x+w-9]){ctx.fillStyle=muted?'#797979':'#8F422F';ctx.fillRect(xx,yy-1,2,8);}
  }
  ctx.restore();
}

const accents=UI.orders;
export const CARD_STYLE:Record<CardId,{accent:keyof typeof accents;tag:'内政'|'兵势'|'筑城'}>={
  mobilize:{accent:'support',tag:'内政'},supply:{accent:'support',tag:'内政'},rampart:{accent:'support',tag:'筑城'},
  feint:{accent:'offensive',tag:'兵势'},barrage:{accent:'offensive',tag:'兵势'},
  march:{accent:'tactical',tag:'兵势'},recall:{accent:'tactical',tag:'兵势'},ambush:{accent:'tactical',tag:'兵势'},
  stratagem:{accent:'passive',tag:'兵势'},bulwark:{accent:'passive',tag:'筑城'},spoils:{accent:'passive',tag:'兵势'},
  farming:{accent:'passive',tag:'内政'},logistics:{accent:'passive',tag:'兵势'},fortification:{accent:'passive',tag:'筑城'},
};

const glows=new WeakMap<CanvasRenderingContext2D,Partial<Record<keyof typeof accents,CanvasGradient>>>();
/** One glow per family in local coordinates for full-colour cards and passive scrolls. */
export function drawCardGround(c:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,id:CardId,muted=false):void{
  const key=CARD_STYLE[id].accent,ink=accents[key];
  c.save();c.setLineDash([]);c.shadowBlur=0;c.shadowOffsetX=0;c.shadowOffsetY=0;
  const scroll=key==='passive';
  if(scroll)drawOrderMount(c,x,y,w,h,muted);
  rounded(c,x+2,y+2,w-4,h-4,2);
  c.fillStyle=muted?'#383838':scroll?'#FCE1A97A':ink.base+'EE';c.fill();
  if(!muted){
    let cache=glows.get(c);
    if(!cache){cache={};glows.set(c,cache);}
    let glow=cache[key];
    c.save();c.clip();c.translate(x+w/2,y+h*.58);c.scale(w*.66,h*.53);
    if(!glow){
      glow=c.createRadialGradient(0,0,0,0,0,1);
      glow.addColorStop(0,ink.glow);glow.addColorStop(1,ink.glow.slice(0,7)+'00');
      cache[key]=glow;
    }
    c.fillStyle=glow;c.fillRect(-1,-1,2,2);c.restore();
  }
  c.strokeStyle=muted?'#888888':ink.thread;c.lineWidth=1.4;c.stroke();
  if(scroll){
    c.fillStyle=UI.paper.seal;c.fillRect(x+5,y+3,3,h-6);
    c.fillStyle='#845122';c.fillRect(x+w-7,y+3,2,h-6);
  }
  // Two turns of dyed thread over the top rail remain visible at battle-bar size.
  const wrap=Math.min(14,w*.22);
  for(const xx of [x+6,x+w-6-wrap]){
    c.fillStyle=muted?'#777777':ink.thread;c.fillRect(xx,y+1,wrap,4);
    c.fillStyle=muted?'#555555':'#24170D70';c.fillRect(xx+wrap*.55,y+1,1,4);
    c.fillStyle=muted?'#BEBEBE':'#E0BF8280';c.fillRect(xx,y+1,wrap,.8);
  }
  c.restore();
}

export function drawCardFocus(c:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,strength=1):void{
  c.save();c.setLineDash([]);c.globalAlpha*=strength;
  c.shadowColor='#D69742A6';c.shadowBlur=h>100?5:3;c.shadowOffsetX=0;c.shadowOffsetY=0;
  rounded(c,x+1.5,y+1.5,w-3,h-3,2);c.strokeStyle='#E0B56F';c.lineWidth=1.6;c.stroke();
  c.shadowBlur=0;c.strokeStyle='#F4D599';c.lineWidth=1.2;c.beginPath();
  const cut=w<90?5:10;
  for(const dx of [1,-1])for(const dy of [1,-1]){
    const xx=dx===1?x+4:x+w-4,yy=dy===1?y+4:y+h-4;
    c.moveTo(xx+dx*cut,yy);c.lineTo(xx,yy);c.lineTo(xx,yy+dy*cut);
  }
  c.stroke();c.restore();
}

export function drawCardRibbon(c:CanvasRenderingContext2D,id:CardId,y:number,w:number,h:number):void{
  const ink=accents[CARD_STYLE[id].accent];
  c.save();c.fillStyle=ink.cloth;c.beginPath();c.moveTo(-w/2,y);c.lineTo(w/2,y);
  c.lineTo(w/2-3,y+h*.5);c.lineTo(w/2,y+h);c.lineTo(-w/2,y+h);c.lineTo(3-w/2,y+h*.5);c.closePath();c.fill();
  c.fillStyle='#CBA36999';c.fillRect(-w/2,y,w,.75);c.fillRect(-w/2,y+h-1,w,.75);c.restore();
}

export const cooldownCenter=(y:number,h:number)=>y+(h+18)/2;

/** Active orders share the dark grain. The library colours the rim, the battle rack only the top edge. */
export function drawRackGround(c:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,id:CardId,layout:'library'|'compact'):void{
  const family=CARD_STYLE[id].accent;
  if(family==='passive')return drawCardGround(c,x,y,w,h,id);
  c.save();c.setLineDash([]);c.shadowBlur=0;c.shadowOffsetX=0;c.shadowOffsetY=0;
  // Grounded shadow beneath each cast-bronze war order token
  rounded(c,x+2,y+3,w-3,h-3,4);c.fillStyle='#080402A6';c.fill();
  rounded(c,x+1.5,y+1.5,w-3,h-3,4);
  const topTone=family==='offensive'?'#3B1913':family==='tactical'?'#153028':'#182836';
  const lowTone=family==='offensive'?'#1B0C09':family==='tactical'?'#0D1B17':'#0F1720';
  const body=c.createLinearGradient(0,y,0,y+h);
  body.addColorStop(0,topTone);body.addColorStop(.55,'#1C140F');body.addColorStop(1,lowTone);
  c.fillStyle=body;c.fill();
  c.save();c.clip();
  c.globalAlpha*=.15;drawArt(c,'silk-texture',x+1,y+1,w-2,h-2,'cover');
  // Subtle spotlight behind painted strategy prop
  c.globalAlpha=1;
  const spot=c.createRadialGradient(x+w/2,y+h*.62,2,x+w/2,y+h*.62,w*.56);
  spot.addColorStop(0,accents[family].glow.slice(0,7)+'38');spot.addColorStop(1,accents[family].glow.slice(0,7)+'00');
  c.fillStyle=spot;c.fillRect(x,y+16,w,h-16);
  if(layout==='compact'){
    c.fillStyle='#10090696';c.fillRect(x+2,y+2,w-4,19);
    c.fillStyle=family==='offensive'?'#C85538':family==='tactical'?'#4B8575':'#C49C57';
    c.fillRect(x+3,y+2,w-6,2.5);
    c.fillStyle='#FFE8B24A';c.fillRect(x+4,y+2,w-8,.8);
    c.fillStyle='#9C7A4955';c.fillRect(x+4,y+21,w-8,1);
  }
  c.restore();
  c.strokeStyle=layout==='library'?accents[family].thread:'#A4824E';c.lineWidth=1.2;c.stroke();
  c.restore();
}

function drawRackDial(c:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,left:number,total:number,bounce:number):void{
  const cx=x+w/2,cy=cooldownCenter(y,h),r=Math.min(w/2-5,(h-26)/2);
  const start=-Math.PI/2,end=start+2*Math.PI,angle=start+(end-start)*(1-Math.min(1,left/total));
  c.save();c.setLineDash([]);c.shadowBlur=0;c.shadowOffsetX=0;c.shadowOffsetY=0;
  rounded(c,x+1,y+1,w-2,h-2,3);c.fillStyle='#100F0E69';c.fill();c.clip();
  // Lift the dark mask clockwise from noon, across the illustration only.
  c.save();c.beginPath();c.rect(x+1,y+21,w-2,h-22);c.clip();
  c.beginPath();c.moveTo(cx,cy);c.arc(cx,cy,Math.hypot(w,h),angle,end);c.closePath();
  c.fillStyle='#0504039C';c.fill();c.restore();
  // Keep the type on opaque charcoal at every angle.
  c.beginPath();c.arc(cx,cy,r*.79,0,Math.PI*2);c.fillStyle='#171411';c.fill();
  c.beginPath();c.arc(cx,cy,r,0,Math.PI*2);
  c.lineWidth=2;c.strokeStyle='#504638';c.stroke();
  if(angle>start){
    c.beginPath();c.arc(cx,cy,r,start,angle);c.lineCap='round';c.strokeStyle='#BF9B5E';c.stroke();
  }
  const digits=String(Math.ceil(left/1000)),size=Math.floor(r*.86*bounce),unit=Math.round(size*.62);
  c.textAlign='center';c.textBaseline='middle';
  c.shadowColor='#000000CC';c.shadowBlur=2;c.shadowOffsetY=1;
  c.font='600 '+unit+'px Arial, sans-serif';
  const suffix=c.measureText('s').width;
  c.font='700 '+size+'px Arial, sans-serif';
  const width=Math.min(c.measureText(digits).width,r*1.34-suffix-1);
  c.fillStyle='#FFF3D9';c.fillText(digits,cx-(suffix+1)/2,cy+.5,width);
  c.font='600 '+unit+'px Arial, sans-serif';c.fillStyle='#E7D8BA';
  c.fillText('s',cx+(width+1)/2,cy+(size-unit)*.35);
  c.restore();
}

/** Simulation time drives the dial and the one-shot ready highlight, including during pause. */
export function drawOrderCooldown(c:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,left:number,total:number,readyAt:number,now:number,reduced:boolean,layout:'compact'|'wide'='compact',bounce=1):void{
  if(!Number.isFinite(x+y+w+h+left+total+now+readyAt)||w<40||h<40||left<0||total<=0)return;
  if(layout==='compact'){
    const age=now-readyAt;
    if(left>0)drawRackDial(c,x,y,w,h,left,total,bounce);
    else if(!reduced&&readyAt>0&&age>=0&&age<300){
      c.save();c.setLineDash([]);c.globalAlpha*=.8*(1-age/300)**2;
      c.shadowColor='#E5B459';c.shadowBlur=4;c.shadowOffsetX=0;c.shadowOffsetY=0;
      rounded(c,x+2,y+2,w-4,h-4,3);c.strokeStyle='#E7C075';c.lineWidth=1.5;c.stroke();c.restore();
    }
    return;
  }
  if(left>0){
    const cx=x+w/2,cy=cooldownCenter(y,h),r=Math.min(w/2-5,(h-25)/2);
    const start=-Math.PI/2,end=start+2*Math.PI*Math.min(1,left/total);
    c.save();c.fillStyle='#090B10BD';c.fillRect(x+1,y+1,w-2,h-2);
    c.beginPath();c.arc(cx,cy,r,0,2*Math.PI);c.fillStyle='#0B0F18CE';c.fill();
    c.lineWidth=1.5;c.strokeStyle='#787878';c.stroke();
    c.beginPath();c.moveTo(cx,cy);c.arc(cx,cy,r,start,end);c.closePath();c.fillStyle='#655640D6';c.fill();
    c.beginPath();c.arc(cx,cy,r,start,end);c.lineWidth=2.5;c.strokeStyle='#FFDC8F';c.stroke();
    c.restore();
  }else if(!reduced&&readyAt>0&&now>=readyAt&&now-readyAt<200){
    drawCardFocus(c,x,y,w,h,1-(now-readyAt)/200);
  }
}

/** Live title, cooldown and input stay with GameView. */
export function drawOrderCard(ctx:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,id:ActiveCardId,selected:boolean,pressed:boolean,available:boolean,reduced=true,layout:'compact'|'wide'='wide'):void{
  if(![x,y,w,h,x+w,y+h+2].every(Number.isFinite)||w<40||h<40||!['mobilize','march','supply','feint','barrage','rampart','recall','ambush'].includes(id))return;
  const top=y+(pressed&&!reduced?2:0);
  ctx.save();
  if(pressed&&!reduced){ctx.translate(x+w/2,y+h/2);ctx.scale(.975,.975);ctx.translate(-x-w/2,-y-h/2);}
  if(layout==='compact'){
    drawRackGround(ctx,x,top,w,h,id,layout);
    drawStrategyIllustration(ctx,x+3,top+21,w-6,h-24,id,available?false:'cooldown',false);
  }else{
    const nativeGray=!available&&typeof ctx.filter==='string';
    if(nativeGray)ctx.filter='grayscale(100%)';
    drawOrderMount(ctx,x,top,w,h,!available);
    drawCardGround(ctx,x,top,w,h,id,!available);
    const size=Math.min(w*.36,h-12);
    drawStrategyIllustration(ctx,x+6,top+(h-size)/2,size,size,id,!available&&!nativeGray);
  }
  if(selected&&available)drawCardFocus(ctx,x,top,w,h);
  ctx.restore();
}
