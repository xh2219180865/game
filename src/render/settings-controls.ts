import { drawArt } from './assets.ts';
import { chamfer } from './plaque-material.ts';
import { UI } from './ui-theme.ts';

export const SWITCH_WIDTH=56;
export const SWITCH_TRAVEL=28;

/** The rim reflects the saved value, even while the thumb is moving. */
export function drawSettingsSwitch(c:CanvasRenderingContext2D,x:number,cy:number,enabled:boolean,position:number):void{
  c.save();
  c.translate(x,cy);
  if(drawArt(c,'switch-track',0,-14,SWITCH_WIDTH,28,'stretch')){
    const left=3+position*SWITCH_TRAVEL;
    c.save();c.shadowColor=enabled?'#FFB84D':'#0B0805';c.shadowBlur=enabled?6:1;
    if(!enabled)c.globalAlpha*=.52;
    drawArt(c,'switch-thumb',left,-11,22,22);c.restore();
    c.fillStyle=enabled?'#FFE8A8':'#9E9588';c.font='700 13px serif';c.textAlign='center';c.textBaseline='middle';
    c.fillText(enabled?'启':'闭',position>.5?14:42,1);
    c.restore();return;
  }
  const track=c.createLinearGradient(0,-13,0,13);
  track.addColorStop(0,enabled?'#3B220F':'#141517');track.addColorStop(1,enabled?'#6E421B':'#27292C');
  chamfer(c,.5,-13.5,SWITCH_WIDTH-1,27,4);
  c.fillStyle=track;c.fill();c.lineWidth=1.2;c.strokeStyle=enabled?UI.selected.rim:'#63666A';c.stroke();
  const metal=c.createLinearGradient(0,-10,0,10);
  metal.addColorStop(0,enabled?'#F0CA7A':'#8D8B86');
  metal.addColorStop(1,enabled?'#B88136':'#5A5956');
  chamfer(c,3.5+SWITCH_TRAVEL*position,-9.5,SWITCH_WIDTH-SWITCH_TRAVEL-7,19,3);
  c.fillStyle=metal;c.fill();c.strokeStyle=enabled?'#FFE29C':'#9B9993';c.stroke();
  c.restore();
}
