import { drawArt } from './assets.ts';
import { UI } from './ui-theme.ts';

/** Keep scroll heights and text coordinates independent of the inset. */
export function drawWarmCard(c:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,paper=false):void{
  if(!Number.isFinite(x+y+w+h)||w<=0||h<=0)return;
  const frame=Math.min(4,w/4,h/4),p=UI.panel;
  c.save();
  c.shadowBlur=0;c.fillStyle='#09040299';c.fillRect(x+2,y+4,w,h);
  c.fillStyle=p.wood;c.fillRect(x,y,w,h);
  // Heavy bronze bevel frame
  c.strokeStyle=paper?'#B98B4D':p.edge;c.lineWidth=1.4;c.strokeRect(x+.7,y+.7,w-1.4,h-1.4);
  c.fillStyle='#FFE7AE70';c.fillRect(x+2,y+1,w-4,1);
  const wash=c.createLinearGradient(0,0,w*.2,h);
  wash.addColorStop(0,paper?UI.paper.edge:p.light);
  wash.addColorStop(.28,paper?UI.paper.light:'#2F1D14');
  wash.addColorStop(1,paper?'#E4C897':p.deep);
  c.translate(x+frame,y+frame);const iw=w-frame*2,ih=h-frame*2;
  c.fillStyle=wash;c.fillRect(0,0,iw,ih);
  c.save();c.globalAlpha*=paper?.26:.14;drawArt(c,'silk-texture',0,0,iw,ih,'cover');c.restore();
  c.fillStyle=paper?'#62371652':p.recess;c.fillRect(0,0,iw,2);c.fillRect(0,2,1,ih-2);
  c.fillStyle='#FFE6A74A';c.fillRect(0,ih-1,iw,1);
  // Forged bronze corner brackets on larger cards
  if(iw>=56&&ih>=34){
    const pin=Math.min(8,iw*.14,ih*.2);
    c.strokeStyle=paper?'#8F5C29B8':'#CFA669B8';c.lineWidth=1.3;c.beginPath();
    c.moveTo(2,2+pin);c.lineTo(2,2);c.lineTo(2+pin,2);
    c.moveTo(iw-2-pin,2);c.lineTo(iw-2,2);c.lineTo(iw-2,2+pin);
    c.moveTo(2,ih-2-pin);c.lineTo(2,ih-2);c.lineTo(2+pin,ih-2);
    c.moveTo(iw-2-pin,ih-2);c.lineTo(iw-2,ih-2);c.lineTo(iw-2,ih-2-pin);
    c.stroke();
  }
  c.restore();
}
