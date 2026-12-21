import { PLAQUE, badgeMetal, plaquePigment, plaqueGradient } from './plaque-material.ts';
import type { ActiveCardId, CampType, FactionId, TroopType, Point } from '../core/types.ts';
import { drawCampArchitecture } from './camp-architecture.ts';
import { drawArt } from './assets.ts';
import { roadAngle } from './road-curve.ts';
import { drawStrategyIllustration } from './strategy-illustration.ts';
import { displayFont } from './typography.ts';
import { HIT_MS } from './vfx-budget.ts';
import { FACTION_COLORS, factionColor } from './faction-palette.ts';
export { factionColor } from './faction-palette.ts';

export const COLORS={paper:'#E9E3D5',ink:'#303832',...FACTION_COLORS,surface:'#F4EFE3',muted:'#5F6055'};
export function factionName(id:FactionId|null):string{return id==='P'?'赤旗军 · 你':id==='E2'?'绿旗军 · 电脑乙':id==='E3'?'黄旗军 · 电脑丙':id?'蓝旗军 · 电脑甲':'中立营地';}
export function rounded(ctx:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,r=12):void{
  const k=Math.min(r,w/2,h/2);ctx.beginPath();ctx.moveTo(x+k,y);ctx.lineTo(x+w-k,y);ctx.quadraticCurveTo(x+w,y,x+w,y+k);ctx.lineTo(x+w,y+h-k);ctx.quadraticCurveTo(x+w,y+h,x+w-k,y+h);ctx.lineTo(x+k,y+h);ctx.quadraticCurveTo(x,y+h,x,y+h-k);ctx.lineTo(x,y+k);ctx.quadraticCurveTo(x,y,x+k,y);ctx.closePath();
}
export function flag(ctx:CanvasRenderingContext2D,x:number,y:number,size:number,id:FactionId|null):void{
  if(![x,y,size].every(Number.isFinite)||size<=0)return;
  ctx.save();ctx.translate(x,y);ctx.scale(size,size);ctx.setLineDash([]);ctx.lineJoin='round';ctx.lineCap='round';
  ctx.fillStyle=factionColor(id);ctx.strokeStyle='#665C43';ctx.lineWidth=.12;
  // The same woven standard for every army; the border and simple stitched devices survive greyscale.
  ctx.beginPath();ctx.moveTo(-.82,-.85);ctx.quadraticCurveTo(-.15,-1.02,.96,-.66);
  ctx.lineTo(.7,-.04);ctx.lineTo(.96,.53);ctx.quadraticCurveTo(.08,.27,-.82,.44);ctx.closePath();ctx.fill();ctx.stroke();
  ctx.strokeStyle=id==='E3'?'#3B2D10':id?'#F4E5B9':'#CED2D9';ctx.lineWidth=.14;
  ctx.beginPath();ctx.moveTo(-.62,-.64);ctx.quadraticCurveTo(.06,-.72,.69,-.53);
  ctx.moveTo(-.62,.22);ctx.quadraticCurveTo(.03,.11,.66,.3);ctx.stroke();
  ctx.lineWidth=.19;ctx.beginPath();
  if(id==='P'){ctx.moveTo(-.05,-.5);ctx.lineTo(-.05,.08);}
  else if(id==='E2'){ctx.moveTo(-.34,-.18);ctx.lineTo(.42,-.12);}
  else if(id==='E3'){ctx.moveTo(-.29,-.5);ctx.lineTo(.32,.1);ctx.moveTo(.32,-.46);ctx.lineTo(-.29,.1);}
  else if(id){for(const dx of [-.22,.21]){ctx.moveTo(dx,-.47);ctx.lineTo(dx,.08);}}
  else{ctx.moveTo(-.13,-.29);ctx.lineTo(.13,-.27);}
  ctx.stroke();ctx.strokeStyle='#655B44';ctx.lineWidth=.15;
  ctx.beginPath();ctx.moveTo(-.85,-1);ctx.lineTo(-.85,1);ctx.stroke();ctx.restore();
}
export function departureAccent(ctx:CanvasRenderingContext2D,x:number,y:number,target:Point,_id:FactionId,age:number):void{
  const progress=Math.max(0,Math.min(1,age/160));
  const angle=Math.atan2(target.y-y,target.x-x);
  const dx=Math.cos(angle),dy=Math.sin(angle);
  ctx.save();ctx.globalAlpha*=.85*(1-progress);ctx.lineCap='round';
  ctx.fillStyle=COLORS.muted;ctx.strokeStyle='#FFF2B3';ctx.lineWidth=1.8;
  for(const side of [-1,1]){
    const along=31+side*2+progress*3,across=side*3+1;
    const px=x+dx*along-dy*across,py=y+dy*along+dx*across;
    ctx.beginPath();ctx.arc(px,py,1.2,0,Math.PI*2);ctx.fill();
    ctx.beginPath();ctx.moveTo(px,py);ctx.lineTo(px+dx*14,py+dy*14);ctx.stroke();
  }
  ctx.restore();
}
export function building(ctx:CanvasRenderingContext2D,x:number,y:number,size:number,type:CampType,tier:number,id:FactionId|null,aim?:number):void{
  drawCampArchitecture(ctx,x,y,size,type,tier,id,aim);
}

export function pageOrnament(ctx:CanvasRenderingContext2D,w:number,h:number,architecture=false):void{
  ctx.save();ctx.strokeStyle='#D7C8AA';ctx.lineWidth=1;
  for(const x of [8,w-8]){const direction=x<w/2?1:-1;ctx.beginPath();ctx.moveTo(x,18);ctx.lineTo(x,8);ctx.lineTo(x+direction*22,8);ctx.moveTo(x,h-18);ctx.lineTo(x,h-8);ctx.lineTo(x+direction*22,h-8);ctx.stroke();}
  if(architecture){
    const center=w/2;ctx.strokeStyle='#BBC3B6';
    ctx.beginPath();ctx.moveTo(center-44,14);ctx.quadraticCurveTo(center-26,12,center-13,5);ctx.lineTo(center+13,5);ctx.quadraticCurveTo(center+26,12,center+44,14);ctx.quadraticCurveTo(center,17,center-44,14);ctx.stroke();
    ctx.beginPath();for(const dx of [-24,-12,0,12,24]){ctx.moveTo(center+dx*.5,7);ctx.lineTo(center+dx,14);}ctx.stroke();
    ctx.strokeStyle='#D2C4A9';ctx.strokeRect(36,h-16,w-72,10);ctx.beginPath();ctx.moveTo(36,h-11);ctx.lineTo(w-36,h-11);
    for(let x=48;x<w-36;x+=24){ctx.moveTo(x,h-16);ctx.lineTo(x,h-11);if(x+12<w-36){ctx.moveTo(x+12,h-11);ctx.lineTo(x+12,h-6);}}ctx.stroke();
  }
  ctx.restore();
}

export function cardSymbol(ctx:CanvasRenderingContext2D,x:number,y:number,size:number,id:ActiveCardId,spread=1):void{
  const r=size*spread;
  if(![x,y,r].every(Number.isFinite)||r<=0)return;
  ctx.save();ctx.translate(x,y);ctx.scale(r/16,r/16);
  drawStrategyIllustration(ctx,-16,-16,32,32,id,false,false);
  ctx.restore();
}

export function arrivalAccent(ctx:CanvasRenderingContext2D,x:number,y:number,from:TroopType,to:TroopType,faction:FactionId,ageMs:number,origin:Point={x:x-1,y}):void{
  if(!Number.isFinite(ageMs+x+y+origin.x+origin.y)||ageMs<0||ageMs>=160)return;
  const progress=ageMs/160,ease=1-(1-progress)**2;
  const angle=roadAngle({x,y},origin,0),radius=37-18*ease;
  const ux=Math.cos(angle),uy=Math.sin(angle);
  ctx.save();ctx.globalAlpha*=1-progress*progress;
  soldier(ctx,x+ux*radius,y+uy*radius,progress<.5?from:to,faction,.74-.24*ease,0,0,ux>.1?-1:1);
  ctx.globalAlpha*=.7*ease;
  ctx.strokeStyle='#DFCAA0';ctx.lineWidth=1.6-progress;
  ctx.beginPath();ctx.ellipse(x+ux*18,y+uy*18+4,6+17*ease,3+8*ease,0,0,Math.PI*2);ctx.stroke();
  ctx.restore();
}

/** Short local card feedback; the caller controls lifetime with the game clock. */
export function cardAccent(ctx:CanvasRenderingContext2D,x:number,y:number,id:ActiveCardId,troop:TroopType,faction:FactionId,amount:number,ageMs:number,reduced:boolean,duration=220):void{
  if(reduced){cardSymbol(ctx,x,y,10,id);return;}
  const progress=Math.max(0,Math.min(1,ageMs/duration));
  ctx.save();
  ctx.globalAlpha*=Math.min(1,(1-progress)*3);
  if(id==='supply'){
    // Actual recruits run across the forecourt and disappear into the gate.
    const gather=progress*progress*(3-2*progress);
    for(let i=0;i<Math.min(3,amount);i++){
      const px=x-39+gather*35-i*7*(1-gather),py=y+19-i*6-gather*9;
      ctx.fillStyle='#49372533';ctx.beginPath();ctx.ellipse(px,py+5,6,2,0,0,Math.PI*2);ctx.fill();
      soldier(ctx,px,py,troop,faction,.92,Math.sin(progress*Math.PI*8+i),0,1,Math.floor(progress*12+i)%6);
    }
  }else if(id==='mobilize'){
    const strike=Math.sin(Math.PI*Math.min(1,progress/.38));cardSymbol(ctx,x,y+strike*2,14*(1+.03*strike),id);ctx.globalAlpha*=1-progress;ctx.strokeStyle='#BD9455';ctx.lineWidth=1.5;
    const radius=12+progress*8;for(const direction of [-1,1]){const angle=direction<0?Math.PI:0;ctx.beginPath();ctx.arc(x,y,radius,angle-.45,angle+.45);ctx.stroke();}
  }else if(id==='feint'){
    cardSymbol(ctx,x,y,14*(1+.03*Math.sin(Math.PI*progress)),id);ctx.globalAlpha*=1-progress;ctx.fillStyle='#6D6A60';ctx.beginPath();ctx.ellipse(x-3+progress*3,y-14-progress*5,4+progress,3,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#CB7051';for(const dx of [-7,7]){ctx.beginPath();ctx.arc(x+dx+(dx<0?-2:2)*progress,y-9-progress*7,1.2,0,Math.PI*2);ctx.fill();}
  }else{
    cardSymbol(ctx,x+progress*2,y,10,id);ctx.globalAlpha*=1-progress;ctx.strokeStyle='#D3B574';ctx.lineWidth=1.5;
    for(const dy of [-5,0]){ctx.beginPath();ctx.moveTo(x-9-progress*3,y+dy);ctx.quadraticCurveTo(x-15-progress*4,y+dy-2,x-20-progress*2,y+dy);ctx.stroke();}
  }
  ctx.restore();
}

/** Retain the measured width for the existing drag and upgrade hit regions. */
export const CAMP_COUNT_FONT='900 19px Arial, sans-serif';
const RIMS={P:'#E77155',E:'#7FAEE0',E1:'#7FAEE0',E2:'#83C09C',E3:'#EFC262',neutral:'#C7BBA4'};
export const campRim=(id:FactionId|null)=>RIMS[id??'neutral'];
export function campPennantWidth(ctx:CanvasRenderingContext2D,value:number):number{
  ctx.save();ctx.font=CAMP_COUNT_FONT;
  const width=Math.max(36,Math.ceil(ctx.measureText(String(value)).width)+14);
  ctx.restore();return width;
}
export function campBadgeMaterial(id:FactionId|null):{enamel:string;metal:string}{return {enamel:plaquePigment(id)[0],metal:badgeMetal(id)};}

export function campPennant(ctx:CanvasRenderingContext2D,x:number,y:number,value:number,id:FactionId|null,selected=false,tier?:number,full=false,clock=0,reduced=true,upgradeReady=false,capacity?:number,width?:number):void{
  if(![x,y,value,clock].every(Number.isFinite)||!Number.isSafeInteger(value)||value<0)return;
  if(width!==undefined&&(!Number.isFinite(width)||width<=0))return;
  const ratio=capacity===undefined?Number(full):Number.isFinite(capacity)&&capacity>0?Math.min(1,value/capacity):0;
  const radius=value>=100?18:16;
  const ready=upgradeReady&&id==='P'&&tier!==3;
  ctx.save();ctx.translate(x,y);ctx.setLineDash([]);
  ctx.beginPath();ctx.arc(0,0,radius,0,Math.PI*2);
  ctx.fillStyle=plaqueGradient(ctx,id);ctx.fill();
  ctx.strokeStyle='#2B1A0EE6';ctx.lineWidth=4.2;ctx.stroke();
  ctx.strokeStyle='#E4CE9F5C';ctx.lineWidth=1.8;ctx.stroke();
  if(ratio>0){
    ctx.beginPath();ctx.arc(0,0,radius,-Math.PI/2,Math.PI*(2*ratio-.5));
    ctx.strokeStyle=campRim(id);ctx.lineWidth=2.7;ctx.stroke();
  }
  if(selected||ready){
    const pulse=selected||reduced?1:(1+Math.sin(clock/325))*.5;
    ctx.save();ctx.globalAlpha*=.58+.42*pulse;
    ctx.beginPath();ctx.arc(0,0,radius+3+pulse,0,Math.PI*2);
    ctx.strokeStyle=selected?PLAQUE.paper:PLAQUE.upgrade;ctx.lineWidth=1.35;ctx.stroke();ctx.restore();
  }
  if(tier===1||tier===2||tier===3){
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 10px serif';
    const stars='★'.repeat(tier),starX=ready?-3:0,strip=tier*8.5;
    ctx.strokeStyle=PLAQUE.ink;ctx.lineWidth=2.2;ctx.strokeText(stars,starX,-18,strip);
    ctx.fillStyle=tier===3?'#FFDF81':'#E9CA89';ctx.fillText(stars,starX,-18,strip);
  }
  ctx.font=CAMP_COUNT_FONT;ctx.textAlign='center';ctx.textBaseline='middle';
  const text=String(value);
  ctx.shadowColor=PLAQUE.ink;ctx.shadowBlur=1;ctx.shadowOffsetX=0;ctx.shadowOffsetY=1;
  ctx.lineJoin='round';ctx.lineWidth=3.2;ctx.strokeStyle=PLAQUE.ink;ctx.strokeText(text,0,0,2*radius-5);
  ctx.fillStyle='#FFF3D9';ctx.fillText(text,0,0,2*radius-5);
  ctx.restore();
}

const TROOP_LABELS={infantry:'步',archer:'弓',cavalry:'骑',guard:'铁卫'} as const;

/** World troops are smaller than the city gate; card illustrations use soldier directly. */
export function marchingSoldier(ctx:CanvasRenderingContext2D,x:number,y:number,type:TroopType,id:FactionId,scale=1,step=0,bowLift=0,facing=1,walkFrame=0,flash=false):void {
  soldier(ctx,x,y,type,id,scale*.72,step,bowLift,facing,walkFrame,true,flash);
}

export function soldier(ctx:CanvasRenderingContext2D,x:number,y:number,type:TroopType,id:FactionId,scale=1,step=0,bowLift=0,facing=1,walkFrame=0,marching=false,flash=false):void {
  if(![x,y,scale].every(Number.isFinite)||scale<=0)return;
  const stride=Number.isFinite(step)?Math.max(-1,Math.min(1,step)):0,lift=Number.isFinite(bowLift)?Math.max(0,Math.min(2,bowLift)):0;
  ctx.save();ctx.translate(x,y);ctx.scale(scale*(Number.isFinite(facing)&&facing<0?-1:1),scale);
  // Add white through the original PNG silhouette, with no second sprite or particle.
  if(flash){
    ctx.globalCompositeOperation='lighter';ctx.shadowColor='#FFF';ctx.shadowBlur=2;
    ctx.shadowOffsetX=0;ctx.shadowOffsetY=0;
  }
  const mounted=marching&&type==='cavalry';
  if(mounted)ctx.scale(1.14,1.14);
  const frame=(Number.isFinite(walkFrame)?Math.max(0,Math.min(5,Math.floor(walkFrame))):0) as 0|1|2|3|4|5;
  // The static archer is already at full draw. Use that pose during the volley.
  if(type==='archer'&&lift>0&&drawArt(ctx,'unit-archer',-15,-27,30,36,'bottom')){
    ctx.restore();return;
  }
  const width=type==='infantry'?24:type==='cavalry'?38:30,height=type==='cavalry'?39:36;
  const sprite=type==='infantry'?`sample-infantry-${frame}` as const:`motion-${type}-${frame}` as const;
  const stepHeight=marching?Math.abs(stride)*(mounted?1.55:.76):0;
  if(drawArt(ctx,sprite,-width/2,9-height-stepHeight,width,height,'bottom')){
    ctx.restore();return;
  }
  const spriteWidth=type==='cavalry'?38:30,spriteHeight=type==='cavalry'?39:36;
  const bob=Math.abs(stride)*.8;
  ctx.save();ctx.rotate(stride*.035);
  if(!drawArt(ctx,`unit-${type}`,-spriteWidth/2,9-spriteHeight-bob,spriteWidth,spriteHeight,'bottom')){
    // Both animation and static art failed. Keep the formation readable, including mirrored marches.
    ctx.scale(facing<0?-1:1,1);
    ctx.font='bold 15px '+displayFont();ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillStyle=factionColor(id);ctx.shadowColor=PLAQUE.ink;ctx.shadowBlur=1;
    ctx.fillText(TROOP_LABELS[type],0,-4);
  }
  ctx.restore();ctx.restore();
}

/** One representative casualty from an already confirmed army loss, never a moving army head. */
export function soldierHit(ctx:CanvasRenderingContext2D,x:number,y:number,type:TroopType,id:FactionId,ageMs:number,reduced:boolean):void{
  if(![x,y,ageMs].every(Number.isFinite)||ageMs<0||ageMs>=300)return;
  const progress=ageMs/300;
  ctx.save();ctx.lineCap='round';ctx.strokeStyle='#F5DC9F';ctx.lineWidth=1.6;
  if(!reduced){
    ctx.globalAlpha*=.65*(1-progress);
    // The mounted frame is wider. Keep its rotated corners inside the same 32px effect radius.
    ctx.save();ctx.translate(x-5-progress*7,y+progress*5);ctx.rotate(-progress*.55);
    soldier(ctx,0,0,type,id,type==='cavalry'?.63:.7,0,0,1,0,false,ageMs<HIT_MS);ctx.restore();
    ctx.globalAlpha/=.65; // The short strike remains slightly stronger than the retreating figure.
  }
  ctx.beginPath();ctx.moveTo(x-8,y-10);ctx.lineTo(x-3,y-5);ctx.moveTo(x+1,y-11);ctx.lineTo(x-1,y-7);ctx.stroke();ctx.restore();
}

export function arrow(ctx:CanvasRenderingContext2D,from:{x:number;y:number},to:{x:number;y:number},color:string,width=2):void {
  const angle=Math.atan2(to.y-from.y,to.x-from.x);ctx.strokeStyle=color;ctx.fillStyle=color;ctx.lineWidth=width;
  ctx.beginPath();ctx.moveTo(from.x,from.y);ctx.lineTo(to.x,to.y);ctx.stroke();
  ctx.beginPath();ctx.moveTo(to.x,to.y);ctx.lineTo(to.x-8*Math.cos(angle-.5),to.y-8*Math.sin(angle-.5));ctx.lineTo(to.x-8*Math.cos(angle+.5),to.y-8*Math.sin(angle+.5));ctx.closePath();ctx.fill();
}
