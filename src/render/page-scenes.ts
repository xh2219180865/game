import { UI } from './ui-theme.ts';
import {drawArt} from './assets.ts';

/** Each page selects one painting. Darken the reading area without blanketing all the art. */
export function drawDeskScene(c:CanvasRenderingContext2D,w:number,h:number,art:'war-table'|'order-archive'|'field-tent',wash='#140B0784'):void{
  c.save();c.fillStyle=UI.panel.wood;c.fillRect(0,0,w,h);
  drawArt(c,art,0,0,w,h,art==='war-table'||art==='field-tent'?'stretch':'cover');
  c.fillStyle=wash;c.fillRect(0,0,w,h);
  vignette(c,w,h);c.restore();
}

function vignette(c:CanvasRenderingContext2D,w:number,h:number):void{
  c.save();c.translate(w/2,h*.44);c.scale(w*.66,h*.62);
  const g=c.createRadialGradient(0,0,.18,0,0,1);
  g.addColorStop(0,'#10080200');g.addColorStop(.58,'#13080338');g.addColorStop(1,'#090402D4');
  c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore();
}
