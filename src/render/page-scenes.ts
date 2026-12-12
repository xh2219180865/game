import type { BattleResult } from '../core/types.ts';
import { UI, type ResultMood } from './ui-theme.ts';
import {drawArt} from './assets.ts';

export function yardAtmosphere(c:CanvasRenderingContext2D,w:number,h:number,time:number,reduced:boolean):void{
  if(reduced)return;
  c.save();const alpha=c.globalAlpha;
  for(let i=0;i<3;i++){
    const t=((Math.max(0,time)/8000+i*.31)%1);
    c.globalAlpha=alpha*.035*Math.sin(Math.PI*t);c.fillStyle='#E6C38B';
    c.beginPath();c.ellipse(w*(.2+.22*i+.12*t),h*(.5+i*.09),w*.18,5+i,0,0,Math.PI*2);c.fill();
  }
  c.restore();
}

/** Quiet, unframed writing surfaces. All labels remain live Canvas text. */
export function fieldPaper(c:CanvasRenderingContext2D,x:number,y:number,w:number,h:number):void{
  c.save();c.fillStyle='#160E0959';c.fillRect(x+3,y+5,w,h);
  const paper=c.createLinearGradient(x,y,x+w,y+h);
  paper.addColorStop(0,'#CCB18A');paper.addColorStop(.35,'#E9D7B5');paper.addColorStop(1,'#D4BC95');
  c.fillStyle=paper;c.beginPath();c.moveTo(x+2,y);c.lineTo(x+w,y+2);c.lineTo(x+w-2,y+h);c.lineTo(x,y+h-2);c.closePath();c.fill();c.clip();
  drawArt(c,'silk-texture',x,y,w,h,'cover');
  c.fillStyle='#FFE9BA1A';c.fillRect(x,y,w,h);
  c.restore();
  c.save();c.shadowColor='#100705';c.shadowBlur=7;c.shadowOffsetY=3;c.strokeStyle='#462518';c.lineWidth=7;c.strokeRect(x,y,w,h);c.shadowBlur=0;c.strokeStyle='#AD8148';c.lineWidth=1;c.strokeRect(x+3,y+3,w-6,h-6);
  for(const yy of [y-3,y+h-5]){const wood=c.createLinearGradient(0,yy,0,yy+10);wood.addColorStop(0,'#8B4933');wood.addColorStop(.45,'#51251C');wood.addColorStop(1,'#24100B');c.fillStyle=wood;c.fillRect(x-5,yy,w+10,10);c.fillStyle='#BD9459';for(const xx of [x-7,x+w+1])c.fillRect(xx,yy-1,6,12);}
  c.restore();
}

/** Each page selects one painting. Darken the reading area without blanketing all the art. */
export function drawDeskScene(c:CanvasRenderingContext2D,w:number,h:number,art:'war-table'|'order-archive'|'field-tent'|'drill-yard',wash='#170E09A6'):void{
  c.save();c.fillStyle=UI.panel.wood;c.fillRect(0,0,w,h);
  drawArt(c,art,0,0,w,h,art==='war-table'||art==='field-tent'?'stretch':'cover');
  c.fillStyle=wash;c.fillRect(0,0,w,h);
  vignette(c,w,h);c.restore();
}

function vignette(c:CanvasRenderingContext2D,w:number,h:number):void{
  c.save();c.translate(w/2,h*.46);c.scale(w*.68,h*.65);
  const g=c.createRadialGradient(0,0,.22,0,0,1);
  g.addColorStop(0,'#10080200');g.addColorStop(.62,'#13080326');g.addColorStop(1,'#0C0705B5');
  c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore();
}

/** Keep the gate painting clear. Routes belong to the actual preparation preview. */
export function drawHomeLight(c:CanvasRenderingContext2D,w:number,h:number,time:number,reduced:boolean):void{
  c.save();
  vignette(c,w,h);
  if(!reduced){
    const alpha=c.globalAlpha;c.shadowColor='#FF8428';c.shadowBlur=5;c.fillStyle='#FFDB88';
    for(let i=0;i<14;i++){
      const phase=(Math.max(0,time)/(4600+i%5*730)+i*.618)%1;
      const x=w*((i*.3819)%1)+Math.sin(phase*7+i)*9,y=h*(.86-(i%4)*.11-phase*.32);
      c.globalAlpha=alpha*Math.sin(phase*Math.PI)*.92;
      c.beginPath();c.arc(x,y,.65+i%4*.25,0,Math.PI*2);c.fill();
    }
  }
  c.restore();
}

export function resultMood(result:BattleResult|undefined|null):ResultMood{
  if(!result)return 'tie';
  if(result.independentWinner==='P')return 'win';
  if(result.reason==='eliminated'||result.stats.some(s=>s.faction==='P'&&s.camps===0))return 'loss';
  return result.playerRank===1?'tie':'loss';
}

/** The painted yard supplies the victory standards. Light and edge trim are behind all type. */
export function drawReportScene(c:CanvasRenderingContext2D,w:number,h:number,top:number,bottom:number,mood:ResultMood,details:boolean):void{
  const t=UI.result[mood];c.save();
  c.fillStyle=t.shadow;c.fillRect(0,0,w,h);
  const horizon=mood==='win'?h*.38:0;
  drawArt(c,t.art,0,horizon,w,h-horizon,'stretch');
  c.fillStyle=t.veil;c.fillRect(0,0,w,h);
  if(mood==='win'){
    const dawn=c.createRadialGradient(w*.82,0,0,w*.82,0,w*.89);
    dawn.addColorStop(0,'#FFCC72FA');dawn.addColorStop(.45,'#D56F27A3');dawn.addColorStop(1,'#73371800');
    c.fillStyle=dawn;c.fillRect(0,0,w,h);
    const beams=c.createLinearGradient(0,0,w,w*.75);
    beams.addColorStop(0,'#FFE5A000');beams.addColorStop(.35,'#FFE5A000');beams.addColorStop(.41,'#FFE5A052');
    beams.addColorStop(.45,'#FFE5A000');beams.addColorStop(.49,'#FFE5A025');beams.addColorStop(.545,'#FFE5A000');
    c.fillStyle=beams;c.fillRect(0,0,w,h);
  }
  const veil=c.createLinearGradient(0,0,0,h);
  veil.addColorStop(0,t.shadow+'52');veil.addColorStop(.18,t.shadow+'94');
  veil.addColorStop(.38,t.shadow+'FF');veil.addColorStop(.46,t.shadow+'B8');
  veil.addColorStop(.62,t.shadow+(details?'ED':mood==='win'?'24':'4F'));veil.addColorStop(1,t.shadow+'E6');
  c.fillStyle=veil;c.fillRect(0,0,w,h);vignette(c,w,h);
  const trim=c.createLinearGradient(0,top,0,h-bottom);
  trim.addColorStop(0,t.rim+'00');trim.addColorStop(.16,t.rim);trim.addColorStop(.51,t.rim+'60');trim.addColorStop(.86,t.rim+'00');
  if(mood==='win'){
    const silk=c.createLinearGradient(0,top,0,h*.68);
    silk.addColorStop(0,'#961E0D00');silk.addColorStop(.26,'#AC311B96');silk.addColorStop(1,'#6D1F1000');
    c.fillStyle=silk;c.fillRect(0,top,10,h*.68);c.fillRect(w-10,top,10,h*.68);
  }
  c.fillStyle=trim;
  for(const x of [10,w-12]){c.fillRect(x,top,2,h-bottom-top);if(mood==='win')c.fillRect(x+(x===10?5:-4),top,1,h-bottom-top);}
  c.restore();
}

export function meritRuler(c:CanvasRenderingContext2D,x:number,y:number,w:number,progress:number):void{
  c.save();c.fillStyle='#5C4430';c.fillRect(x,y,w,11);c.fillStyle='#B29A6A';c.fillRect(x+1,y+1,w-2,8);
  c.strokeStyle='#4E3B28';c.lineWidth=1;
  for(let i=0;i<=30;i++){const xx=x+2+(w-4)*i/30;c.beginPath();c.moveTo(xx,y+1);c.lineTo(xx,y+(i%5===0?9:5));c.stroke();}
  const px=x+2+(w-4)*Math.max(0,Math.min(1,progress));
  c.fillStyle='#9B3527';c.beginPath();c.moveTo(px-4,y-6);c.lineTo(px+4,y-6);c.lineTo(px,y);c.closePath();c.fill();c.restore();
}
