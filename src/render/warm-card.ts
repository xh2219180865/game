import { drawArt } from './assets.ts';
import { UI } from './ui-theme.ts';

/** Keep scroll heights and text coordinates independent of the inset. */
export function drawWarmCard(c:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,paper=false):void{
  if(!Number.isFinite(x+y+w+h)||w<=0||h<=0)return;
  const frame=Math.min(4,w/4,h/4),p=UI.panel;
  c.save();
  c.shadowBlur=0;c.fillStyle='#0F080672';c.fillRect(x+1,y+3,w,h);
  c.fillStyle=p.wood;c.fillRect(x,y,w,h);
  c.fillStyle=p.edge;c.fillRect(x,y,w,1);
  const wash=c.createLinearGradient(0,0,w*.25,h);
  wash.addColorStop(0,paper?UI.paper.edge:p.light);
  wash.addColorStop(.25,paper?UI.paper.light:'#3B261A');
  wash.addColorStop(1,paper?'#EAD1A5':p.deep);
  c.translate(x+frame,y+frame);w-=frame*2;h-=frame*2;
  c.fillStyle=wash;c.fillRect(0,0,w,h);
  c.save();c.globalAlpha*=paper?.26:.07;drawArt(c,'silk-texture',0,0,w,h,'cover');c.restore();
  c.fillStyle=paper?'#62371652':p.recess;c.fillRect(0,0,w,2);c.fillRect(0,2,1,h-2);
  c.fillStyle='#FFE6A745';c.fillRect(0,h-1,w,1);c.restore();
}
