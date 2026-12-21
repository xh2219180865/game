import type { ActiveCardId } from '../core/types.ts';
import type { AccessKind } from '../core/progress.ts';
import { UI } from './ui-theme.ts';
import { rounded } from './art.ts';
import { drawArt, drawPanelFrame } from './assets.ts';
import { drawStrategyIllustration } from './strategy-illustration.ts';

export const GRADES={
  charges:{name:'次卡',grade:'普通',base:'#302923',edge:'#AE9C7D',light:'#F4E4C8',face:'#352619A8',ink:'#FAEDD4',note:'#DECEB5'},
  day:{name:'日卡',grade:'稀有',base:'#593719',edge:'#D8AD65',light:'#FFE4A5',face:'#F4D49977',ink:'#3D240D',note:'#583812'},
  week:{name:'周卡',grade:'史诗',base:'#822A20',edge:'#D3AA6D',light:'#FFE6B6',face:'#1E5046CC',ink:'#F7E9C6',note:'#E3D5AC'},
} as const;

const tintedSilk=new WeakMap<CanvasRenderingContext2D,CanvasGradient>();

// The mount, inset silk and printed text are separate layers. Scale the original
// painted corners down on narrow tokens so the ornaments stay off the type.
export function drawOrderMaterial(c:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,
  kind:AccessKind,clock:number,reduced:boolean,large:boolean):void{
  if(!Number.isFinite(x+y+w+h+clock)||w<24||h<24)return;
  const metal=GRADES[kind],day=kind==='day',jade=kind==='week';
  const inset=large?Math.round(w*.071):3;
  c.save();c.shadowBlur=0;c.shadowOffsetX=0;c.shadowOffsetY=0;
  c.translate(x,y);
  rounded(c,0,0,w,h,3);c.fillStyle=metal.base;c.fill();
  c.strokeStyle=metal.edge;c.lineWidth=.8;c.stroke();
  c.save();
  if(day){
    c.translate(w,0);c.rotate(Math.PI/2);
    drawArt(c,'bronze-action',0,0,h,w,'stretch');
  }else if(large){
    const k=Math.min(.75,w/(jade?240:190));
    c.scale(k,k);drawPanelFrame(c,0,0,w/k,h/k,jade);
  }else drawArt(c,jade?'wood-dialog':'panel-frame',0,0,w,h,'stretch');
  c.restore();
  const iw=w-2*inset,ih=h-2*inset;
  c.fillStyle=metal.face;c.fillRect(inset,inset,iw,ih);
  c.save();c.globalAlpha*=day?.58:jade?.06:.10;
  drawArt(c,'silk-texture',inset,inset,iw,ih,'cover');c.restore();
  if(!day){
    // A lighter patch of silk separates the dark props from iron or jade.
    let wash=tintedSilk.get(c);
    if(!wash){
      wash=c.createLinearGradient(0,0,0,1);
      wash.addColorStop(0,'#F3DEB200');wash.addColorStop(.52,'#F3DEB244');wash.addColorStop(1,'#F3DEB200');
      tintedSilk.set(c,wash);
    }
    c.save();c.translate(inset,large?h*.104:h*.21);c.scale(iw,h*(large?.35:.6));
    c.fillStyle=wash;c.fillRect(0,0,1,1);c.restore();
  }
  c.strokeStyle=day?'#84501E':metal.edge+'81';c.lineWidth=.8;
  c.strokeRect(inset,inset,iw,ih);
  if(day&&!reduced){
    const phase=clock%6700/6700;
    if(phase<.46){
      const u=w*(phase/.46*2.4-.7),dy=Math.min(h*.07,w*.22);
      const glint=c.createLinearGradient(u-w*.28,h/2-dy*.28,u+w*.28,h/2+dy*.28);
      glint.addColorStop(0,'#FFF0C300');glint.addColorStop(.5,'#FFF0C32C');glint.addColorStop(1,'#FFF0C300');
      c.fillStyle=glint;c.fillRect(1,1,w-2,h-2);
    }
  }
  c.restore();
}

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
export const CARD_STYLE:Record<ActiveCardId,{accent:keyof typeof accents;tag:'内政'|'兵势'|'筑城'}>={
  mobilize:{accent:'support',tag:'内政'},supply:{accent:'support',tag:'内政'},rampart:{accent:'support',tag:'筑城'},
  feint:{accent:'offensive',tag:'兵势'},barrage:{accent:'offensive',tag:'兵势'},
  march:{accent:'tactical',tag:'兵势'},recall:{accent:'tactical',tag:'兵势'},ambush:{accent:'tactical',tag:'兵势'},
};

const glows=new WeakMap<CanvasRenderingContext2D,Partial<Record<keyof typeof accents,CanvasGradient>>>();
/** One glow per family in local coordinates for full-colour cards and passive scrolls. */
export function drawCardGround(c:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,id:ActiveCardId,muted=false):void{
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
  c.shadowBlur=0;c.shadowOffsetX=0;c.shadowOffsetY=0;
  rounded(c,x+1.5,y+1.5,w-3,h-3,2);c.strokeStyle='#E0B56F';c.lineWidth=1.6;c.stroke();
  c.shadowBlur=0;c.strokeStyle='#F4D599';c.lineWidth=1.2;c.beginPath();
  const cut=w<90?5:10;
  for(const dx of [1,-1])for(const dy of [1,-1]){
    const xx=dx===1?x+4:x+w-4,yy=dy===1?y+4:y+h-4;
    c.moveTo(xx+dx*cut,yy);c.lineTo(xx,yy);c.lineTo(xx,yy+dy*cut);
  }
  c.stroke();c.restore();
}

export function drawCardRibbon(c:CanvasRenderingContext2D,id:ActiveCardId,y:number,w:number,h:number):void{
  const ink=accents[CARD_STYLE[id].accent];
  c.save();c.fillStyle=ink.cloth;c.beginPath();c.moveTo(-w/2,y);c.lineTo(w/2,y);
  c.lineTo(w/2-3,y+h*.5);c.lineTo(w/2,y+h);c.lineTo(-w/2,y+h);c.lineTo(3-w/2,y+h*.5);c.closePath();c.fill();
  c.fillStyle='#CBA36999';c.fillRect(-w/2,y,w,.75);c.fillRect(-w/2,y+h-1,w,.75);c.restore();
}

// The dial and refund arc share the centre of the illustrated slot.
export const cooldownCenter=(y:number,h:number)=>y+h/2;
export const cooldownRadius=(w:number,h:number)=>Math.min(w*.32,h*.225);

function drawRackDial(c:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,left:number,total:number,bounce:number):void{
  const cx=x+w/2,cy=cooldownCenter(y,h),r=cooldownRadius(w,h);
  const start=-Math.PI/2,angle=start+2*Math.PI*(1-Math.min(1,left/total));
  c.save();c.setLineDash([]);c.shadowBlur=0;c.shadowOffsetX=0;c.shadowOffsetY=0;
  c.beginPath();c.arc(cx,cy,r,0,Math.PI*2);
  c.fillStyle='#1A1109BF';c.fill();
  c.lineWidth=3;c.strokeStyle='#180E09CF';c.stroke();
  c.lineWidth=1;c.strokeStyle='#DFBE824F';c.stroke();
  if(angle>start){
    c.beginPath();c.arc(cx,cy,r,start,angle);
    c.lineWidth=2;c.lineCap='round';c.strokeStyle='#FFD583';c.stroke();
  }
  c.textAlign='center';c.textBaseline='middle';
  c.font='700 '+Math.round(Math.min(16,r*.8)*bounce)+'px Arial, sans-serif';
  c.fillStyle='#FFE3A6';c.fillText(Math.ceil(left/1000)+'秒',cx,cy+.5,2*r-3);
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
      c.shadowBlur=0;c.shadowOffsetX=0;c.shadowOffsetY=0;
      rounded(c,x+2,y+2,w-4,h-4,3);c.strokeStyle='#E7C075';c.lineWidth=1.5;c.stroke();c.restore();
    }
    return;
  }
  if(left>0){
    const cx=x+w/2,cy=y+(h+18)/2,r=Math.min(w/2-5,(h-25)/2);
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

const SHORT_CARD_NAME:Record<ActiveCardId,string>={
  mobilize:'征兵',march:'急行',supply:'补给',feint:'火攻',
  barrage:'箭雨',rampart:'拒马',recall:'回防',ambush:'伏击',
};

/** Stock, cooldown and input stay with GameView. */
export function drawOrderCard(ctx:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,id:ActiveCardId,selected:boolean,pressed:boolean,available:boolean,reduced=true,layout:'compact'|'wide'='wide',kind:AccessKind='charges',clock=0):void{
  if(![x,y,w,h,x+w,y+h+2].every(Number.isFinite)||w<40||h<40||!['mobilize','march','supply','feint','barrage','rampart','recall','ambush'].includes(id))return;
  const top=y+(pressed&&!reduced?2:0);
  ctx.save();
  if(pressed&&!reduced){ctx.translate(x+w/2,y+h/2);ctx.scale(.94,.94);ctx.translate(-x-w/2,-y-h/2);}
  if(layout==='compact'){
    ctx.shadowColor='#100904B0';ctx.shadowBlur=5;ctx.shadowOffsetY=3;
    rounded(ctx,x+2,top+1,w-4,h-2,4);ctx.fillStyle='#21150E';ctx.fill();
    ctx.shadowBlur=0;ctx.shadowOffsetY=0;
    drawOrderMaterial(ctx,x+2,top+1,w-4,h-2,kind,clock,reduced||!available,false);
    const labelH=14,inset=w>h?5:10;
    drawStrategyIllustration(ctx,x+5,top+inset,w-10,Math.max(18,h-inset-labelH-3),id,available?false:'cooldown',false);
    const ly=top+h-labelH-2;
    ctx.fillStyle='#190E08D8';ctx.fillRect(x+3,ly,w-6,labelH);
    ctx.font=`700 ${w<54?10:11}px sans-serif`;ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillStyle=available?'#FFE8B6':'#B8A890';
    ctx.fillText(SHORT_CARD_NAME[id],x+w/2,ly+labelH/2+.5,w-8);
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
