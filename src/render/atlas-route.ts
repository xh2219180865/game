import {drawArt,type ArtId} from './assets.ts';
import {drawWarmCard} from './warm-card.ts';

export interface AtlasStage {
  id:string;title:string;status:'未解锁'|'已解锁'|'已征服';art:ArtId;
  chapter:string;tags:string;tip:string;goal:string;record:string;reward:string;
  steps:string[];action:string;run:()=>void;
}

/** The same bounds drive painting and hit testing. Keep a complete text list if a texture fails. */
export function drawAtlasRoute(c:CanvasRenderingContext2D,stages:AtlasStage[],selected:string,x:number,y:number,w:number,rowHeight=76){
  const step=Math.max(64,rowHeight),height=stages.length*step+14,cell=Math.min(w-12,222);
  drawWarmCard(c,x,y,w,height);
  const painted=drawArt(c,'terrain-plains',x+3,y+3,w-6,height-6,'cover');
  c.save();
  c.fillStyle='#2414094A';c.fillRect(x+3,y+3,w-6,height-6);
  const targets=stages.map((stage,i)=>({stage,x:x+6+(w-cell-12)*[.04,.78,.95,.25,0,.72][i%6]!,y:y+9+i*step,w:cell,h:step-4}));
  c.lineCap='round';c.setLineDash([6,4]);
  for(let i=1;i<targets.length;i++){
    const a=targets[i-1]!,b=targets[i]!;
    c.beginPath();c.moveTo(a.x+30,a.y+a.h/2);
    c.bezierCurveTo(a.x+30,a.y+a.h+14,b.x+30,b.y-14,b.x+30,b.y+b.h/2);
    c.lineWidth=5;c.strokeStyle='#321B07B8';c.stroke();
    c.lineWidth=2.5;c.strokeStyle=b.stage.status==='未解锁'?'#C99A62':'#F36537';c.stroke();
  }
  c.restore();
  for(const r of targets){
    const active=selected===r.stage.id;
    c.save();
    c.fillStyle=active?'#643612EB':'#2E1A0DD9';c.strokeStyle=active?'#FFD885':'#C29B63CC';
    c.fillRect(r.x+48,r.y+(r.h-46)/2,r.w-48,46);c.strokeRect(r.x+48.5,r.y+(r.h-45)/2,r.w-49,45);
    c.shadowBlur=5;c.shadowColor='#2D180FBC';c.shadowOffsetY=3;
    const mark=`landmark-${r.stage.id}` as ArtId;
    if(!drawArt(c,mark,r.x-4,r.y+(r.h-62)/2,64,62,'contain'))
      drawArt(c,r.stage.art,r.x,r.y+(r.h-56)/2,58,56,'contain');
    c.restore();
  }
  return {targets,height,painted};
}
