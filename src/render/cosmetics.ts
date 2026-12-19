import {BANNERS,TITLES,SKINS,type BannerId,type TitleId,type SkinId} from '../core/cosmetics.ts';
import type {TroopType} from '../core/types.ts';
import {drawArt} from './assets.ts';

/** Small bronze seals and short trails: faction colours, units and hit regions are preserved. */
export function drawCommanderSeal(c:CanvasRenderingContext2D,x:number,y:number,r:number,id:TitleId):void{
  const t=TITLES.find(t=>t.id===id)??TITLES[0];c.save();c.translate(x,y);c.scale(r/20,r/20);
  const metal=c.createLinearGradient(-18,-18,18,20);metal.addColorStop(0,'#544331');metal.addColorStop(.5,'#28231E');metal.addColorStop(1,'#423323');
  c.fillStyle=metal;c.strokeStyle=t.color;c.lineWidth=1.2;c.beginPath();c.moveTo(-18,-13);c.lineTo(-12,-19);c.lineTo(12,-19);c.lineTo(18,-13);c.lineTo(18,12);c.lineTo(0,21);c.lineTo(-18,12);c.closePath();c.fill();c.stroke();
  c.strokeStyle='#8B734E';c.lineWidth=.6;c.strokeRect(-13,-13,26,24);c.fillStyle='#E4CD9F';
  const shape=(points:number[][])=>{c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x!,y!):c.moveTo(x!,y!));c.closePath();c.fill();};
  if(id==='firelord')shape([[-9,8],[-10,1],[-4,-5],[-2,-14],[4,-8],[5,-2],[9,-6],[11,2],[7,11],[-3,13]]);
  else if(id==='tiger')shape([[-10,11],[-6,3],[-10,-2],[-4,-5],[-2,-13],[3,-9],[8,-10],[7,-2],[12,4],[8,7],[3,3],[5,13]]);
  else if(id==='stargazer'){
    for(let i=-2;i<=2;i++){c.save();c.rotate(i*.28);shape([[-1,12],[-4,-7],[0,-13],[4,-7],[1,12]]);c.restore();}
  }else{shape([[-10,3],[-8,-7],[0,-12],[8,-7],[10,3],[6,1],[6,10],[2,12],[2,0],[-2,0],[-2,12],[-6,10],[-6,1]]);}
  c.fillStyle='#A78B59';for(const px of [-15,15]){c.beginPath();c.arc(px,-10,1,0,Math.PI*2);c.fill();}c.restore();
}

/** Class-tailored legion skin marching trails for ALL 4 troop types (infantry, archer, cavalry, guard). */
export function drawCosmeticTrail(c:CanvasRenderingContext2D,x:number,y:number,angle:number,id:SkinId,clock:number,reduced:boolean,troopType:TroopType='cavalry'):void{
  if(id==='iron')return;
  c.save();c.translate(x,y);c.rotate(angle);c.setLineDash([]);c.globalAlpha=reduced?.62:.82;
  const silver=id==='silver',dragon=id==='dragon',obsidian=id==='obsidian',color=SKINS.find(s=>s.id===id)!.color;
  if(troopType==='guard'){
    // Heavy iron guard: forged bastion ground shield-arc trailing behind
    c.strokeStyle=color;c.lineWidth=dragon?2.4:obsidian?2.1:1.7;
    const pulse=reduced?1:.88+.12*Math.sin(clock/180);
    c.beginPath();c.arc(-3,0,11*pulse,-Math.PI*.68,Math.PI*.68);c.stroke();
    if(obsidian||dragon){
      c.strokeStyle=dragon?'#FF6B35':'#2A1C11';c.lineWidth=1.2;
      c.beginPath();c.arc(-6,0,14*pulse,-Math.PI*.55,Math.PI*.55);c.stroke();
    }
    c.restore();return;
  }
  if(troopType==='archer'){
    // Archer squad: feathered wind/flame/gold arrow-wake streaks
    c.strokeStyle=color;c.lineWidth=dragon?1.7:1.3;
    for(const dy of [-5,0,5]){
      const shift=reduced?0:Math.sin(clock/150+dy)*2.5;
      c.beginPath();c.moveTo(-7,dy);c.lineTo(-22-shift,dy*1.15);c.stroke();
    }
    if(id==='ember'||dragon){
      c.fillStyle=dragon?'#FFE896':'#FF7030';
      c.beginPath();c.arc(-23,reduced?0:Math.sin(clock/160)*2,1.8,0,Math.PI*2);c.fill();
    }
    c.restore();return;
  }
  if(troopType==='infantry'){
    // Infantry formation: disciplined vanguard chevrons & shield-rim sheen
    c.strokeStyle=color;c.lineWidth=dragon?2.1:1.6;
    for(let i=0;i<2;i++){
      const off=-9-i*8-(reduced?0:Math.sin(clock/200+i)*2);
      c.beginPath();c.moveTo(off+4,-6);c.lineTo(off,0);c.lineTo(off+4,6);c.stroke();
    }
    if(dragon){
      c.strokeStyle='#FF7A38';c.lineWidth=1.1;c.beginPath();c.moveTo(-6,0);c.lineTo(-24,0);c.stroke();
    }
    c.restore();return;
  }
  // Cavalry charge: signature galloping ember/silver/obsidian/dragon wake
  c.fillStyle=color;
  for(let i=0;i<3;i++){
    const pulse=reduced?0:Math.sin(clock/180+i*2)*2,tail=-10-i*6.5;
    c.beginPath();c.moveTo(tail+3,i%2?3.5:-3.5);c.lineTo(tail-6-pulse,i%2?6.5:-6.5);c.lineTo(tail-1,i%2?1:-1);c.closePath();c.fill();
  }
  if(silver){
    c.strokeStyle='#3E6F82CC';c.lineWidth=2.6;c.beginPath();c.moveTo(-9,0);c.lineTo(-30,0);c.stroke();
    c.strokeStyle='#E6F7F4';c.lineWidth=1.4;c.beginPath();c.moveTo(-9,0);c.lineTo(-30,0);c.stroke();
  }else if(dragon){
    c.strokeStyle='#D63022D9';c.lineWidth=3.0;c.beginPath();c.moveTo(-8,0);c.lineTo(-32,reduced?0:Math.sin(clock/140)*3);c.stroke();
    c.strokeStyle='#FFE27A';c.lineWidth=1.6;c.beginPath();c.moveTo(-8,0);c.lineTo(-32,reduced?0:Math.sin(clock/140)*3);c.stroke();
    if(!reduced){c.fillStyle='#FF5B2E';c.beginPath();c.arc(-33,Math.sin(clock/140)*3,2.3,0,Math.PI*2);c.fill();}
  }else if(obsidian){
    c.strokeStyle='#26180FD9';c.lineWidth=2.6;c.beginPath();c.moveTo(-10,-3);c.lineTo(-24,-3);c.moveTo(-10,3);c.lineTo(-24,3);c.stroke();
    c.strokeStyle='#E8C06E';c.lineWidth=1.4;c.beginPath();c.moveTo(-10,-3);c.lineTo(-24,-3);c.moveTo(-10,3);c.lineTo(-24,3);c.stroke();
  }else if(!reduced){
    c.fillStyle='#FFC25C';c.beginPath();c.arc(-30,Math.sin(clock/260)*3,2.0,0,Math.PI*2);c.fill();
  }
  c.restore();
}

const glows=new WeakMap<CanvasRenderingContext2D,Map<SkinId,CanvasGradient>>();
function skinGlow(c:CanvasRenderingContext2D,x:number,y:number,rx:number,ry:number,skin:SkinId,alpha:number){
  let palette=glows.get(c);
  if(!palette){palette=new Map();glows.set(c,palette);}
  let shade=palette.get(skin);
  if(!shade){
    const color=SKINS.find(s=>s.id===skin)?.color;if(!color)return;
    shade=c.createRadialGradient(0,0,0,0,0,1);
    shade.addColorStop(0,color+'80');shade.addColorStop(1,color+'00');palette.set(skin,shade);
  }
  c.save();c.translate(x,y);c.scale(rx,ry);c.globalAlpha*=alpha;
  c.fillStyle=shade;c.fillRect(-1,-1,2,2);c.restore();
}
export function drawUnitSkinAura(c:CanvasRenderingContext2D,x:number,y:number,troopType:TroopType,skin:SkinId|undefined,clock:number,reduced:boolean,scale=1):void{
  if(!skin||skin==='iron'||![x,y,clock,scale].every(Number.isFinite)||scale<=0)return;
  const rx=(troopType==='cavalry'?14:troopType==='guard'?13:11)*scale,ry=rx*.44,ay=y+5*scale;
  const pulse=reduced?.75:.72+.16*Math.sin(clock/260);
  skinGlow(c,x,ay,rx,ry,skin,pulse);
  if(skin==='obsidian'||skin==='dragon'||skin==='silver'){
    c.save();c.globalAlpha*=pulse;
    c.strokeStyle=skin==='dragon'?'#D63022D9':skin==='silver'?'#3E6F82CC':'#26180FD9';c.lineWidth=(skin==='dragon'?1.8:1.6)*scale;
    c.beginPath();c.ellipse(x,ay,rx*.95,ry*.95,0,0,Math.PI*2);c.stroke();
    c.strokeStyle=skin==='dragon'?'#FFE27AE8':skin==='silver'?'#D4F1F5D9':'#E8C06ED9';c.lineWidth=1*scale;
    c.beginPath();c.ellipse(x,ay,rx*.7,ry*.7,0,0,Math.PI*2);c.stroke();
    c.restore();
  }
}

export function drawSkinCampAura(c:CanvasRenderingContext2D,x:number,y:number,tier:number,skin:SkinId|undefined,clock:number,reduced:boolean,scale=1):void{
  if(!skin||skin==='iron'||![x,y,clock,scale].every(Number.isFinite)||scale<=0)return;
  const rx=(29+3*tier)*scale,ry=rx*.56;
  const pulse=reduced?.7:.66+.14*Math.sin(clock/340);
  skinGlow(c,x,y,rx,ry,skin,pulse);
  if(skin==='obsidian'||skin==='dragon'||skin==='silver'){
    c.save();c.globalAlpha*=pulse*.88;
    c.strokeStyle=skin==='dragon'?'#D63022C4':skin==='silver'?'#3E6F82B8':'#26180FD0';c.lineWidth=1.9*scale;
    c.beginPath();c.ellipse(x,y,rx*.92,ry*.92,0,0,Math.PI*2);c.stroke();
    if(skin==='dragon'){
      c.strokeStyle='#FFE27AC8';c.lineWidth=1.0*scale;
      c.beginPath();c.ellipse(x,y,rx*.76,ry*.76,0,0,Math.PI*2);c.stroke();
    }
    c.restore();
  }
}

/** Realistic HD transparent PNG rank war banner with gentle wind-sway & prestige aura. */
export function drawRankBannerArt(c:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,banner:BannerId='plain',clock=0,reduced=true,fit:'contain'|'bottom'='bottom'):boolean{
  if(![x,y,w,h,clock].every(Number.isFinite)||w<=0||h<=0)return false;
  const meta=BANNERS.find(b=>b.id===banner)??BANNERS[0];
  const sway=reduced?0:Math.sin(clock/280+x*.03)*(banner==='dragon'||banner==='phoenix'?.032:.022);
  c.save();
  if(sway){
    const px=x+w/2,py=y+h;
    c.translate(px,py);c.rotate(sway);c.translate(-px,-py);
  }
  if(banner==='dragon'||banner==='phoenix'||banner==='xuanwu'){
    c.shadowColor=meta.color+'AA';c.shadowBlur=h>50?8:4;c.shadowOffsetY=1;
  }else{
    c.shadowColor='#160B04BB';c.shadowBlur=3;c.shadowOffsetY=1;
  }
  const phase=Math.floor(Math.max(0,clock)/215)%4;
  const frame=reduced||phase===0?0:phase===2?2:1;
  const ok=drawArt(c,`silk-${banner}-${frame}`,x,y,w,h,fit)||drawArt(c,`rank-banner-${banner}`,x,y,w,h,fit);
  c.restore();
  return ok;
}

/** Rank-tier flag-planting prestige ceremony when player captures a camp (bound to capture age). */
export function drawBannerCaptureBurst(c:CanvasRenderingContext2D,x:number,y:number,banner:BannerId,age:number,reduced:boolean,scale=1):void{
  if(banner==='plain'||age<220||age>=600||![x,y,age,scale].every(Number.isFinite)||scale<=0)return;
  const meta=BANNERS.find(b=>b.id===banner);if(!meta)return;
  const t=reduced?.45:Math.min(1,(age-220)/380),fade=reduced?.75:1-t;
  c.save();c.translate(x,y);c.setLineDash([]);c.globalAlpha*=fade;
  if(banner==='dragon'){
    // Imperial Lv.10 golden sky-pillar & double dragon ground wave
    const pw=30*scale*(1-.3*t),ph=92*scale;
    const beam=c.createLinearGradient(0,-ph,0,8);
    beam.addColorStop(0,'#FFE47A00');beam.addColorStop(.5,'#FFE07880');beam.addColorStop(1,'#FF6E35AA');
    c.fillStyle=beam;c.fillRect(-pw/2,-ph,pw,ph+6);
    for(const ring of [1,1.45]){
      c.strokeStyle=ring===1?'#FFE580':'#FF6A33';c.lineWidth=2.2*scale;
      c.beginPath();c.ellipse(0,4,(16+34*t)*ring*scale,(8+15*t)*ring*scale,0,0,Math.PI*2);c.stroke();
    }
  }else if(banner==='phoenix'){
    // Lv.8 blazing crimson-gold phoenix arc wave
    c.strokeStyle='#FF6D4A';c.lineWidth=2.4*scale;
    c.beginPath();c.ellipse(0,2,(14+36*t)*scale,(7+16*t)*scale,0,0,Math.PI*2);c.stroke();
    c.strokeStyle='#FFE38A';c.lineWidth=1.4*scale;
    c.beginPath();c.arc(0,-8*scale,(12+24*t)*scale,-Math.PI*.85,-Math.PI*.15);c.stroke();
  }else if(banner==='xuanwu'){
    // Lv.6 heavy bronze-gold bastion ground seal
    c.strokeStyle='#D9B66C';c.lineWidth=2.5*scale;
    c.beginPath();c.ellipse(0,3,(18+28*t)*scale,(9+13*t)*scale,0,0,Math.PI*2);c.stroke();
    c.strokeStyle='#2A1A0E';c.lineWidth=1.2*scale;
    c.beginPath();c.ellipse(0,3,(14+22*t)*scale,(7+10*t)*scale,0,0,Math.PI*2);c.stroke();
  }else if(banner==='tiger'){
    // Lv.4 crisp silver wind ring
    c.strokeStyle='#D7F4FA';c.lineWidth=2*scale;c.setLineDash([7*scale,4*scale]);
    c.beginPath();c.ellipse(0,3,(14+30*t)*scale,(7+14*t)*scale,0,0,Math.PI*2);c.stroke();
  }else if(banner==='ember'){
    // Lv.2 crimson-gold spark petals
    c.strokeStyle='#FF9442';c.lineWidth=1.8*scale;
    c.beginPath();c.ellipse(0,3,(12+24*t)*scale,(6+11*t)*scale,0,0,Math.PI*2);c.stroke();
  }
  c.restore();
}
