import { chamfer } from './plaque-material.ts';
import { UI } from './ui-theme.ts';

export const SWITCH_WIDTH=56;
export const SWITCH_TRAVEL=28;

/** The rim reflects the saved value, even while the thumb is moving. */
export function drawSettingsSwitch(c:CanvasRenderingContext2D,x:number,cy:number,enabled:boolean,position:number):void{
  c.save();
  c.translate(x,cy);
  const track=c.createLinearGradient(0,-13,0,13);
  track.addColorStop(0,'#120E0B');track.addColorStop(1,enabled?'#49331F':'#302D29');
  chamfer(c,.5,-13.5,SWITCH_WIDTH-1,27,4);
  c.fillStyle=track;c.fill();c.lineWidth=1;c.strokeStyle=enabled?UI.selected.rim:'#746F66';c.stroke();
  const metal=c.createLinearGradient(0,-10,0,10);
  metal.addColorStop(0,enabled?'#D7B570':'#9B978E');
  metal.addColorStop(1,enabled?'#A47638':'#67645F');
  chamfer(c,3.5+SWITCH_TRAVEL*position,-9.5,SWITCH_WIDTH-SWITCH_TRAVEL-7,19,3);
  c.fillStyle=metal;c.fill();c.strokeStyle=enabled?'#E5C484':'#A6A196';c.stroke();
  c.restore();
}
