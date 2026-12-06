import type { Battle, BattleEvent, FactionId, Point } from '../core/types.ts';
import { factionColor } from './faction-palette.ts';
import { flag } from './art.ts';

/** Labels describe committed outcomes; never estimate damage or consume randomness. */
export function combatCaption(e:BattleEvent,b:Battle,events:readonly BattleEvent[]):string|null{
  if(e.type==='capture'&&e.cooldownRefundMs)return `破城赏赐 · 冷却 −${(e.cooldownRefundMs/1000).toFixed(1)} 秒`;
  if(e.type==='dispatch'&&e.ability==='drum')return '战鼓加成';
  if(e.type==='card'&&e.reason==='feint')return '火袭压制';
  if(e.type==='card'&&e.reason==='rampart')return '坚壁护城';
  if(e.type==='card'&&e.reason==='supply'&&Number.isSafeInteger(e.amount)&&e.amount!>0)return `乡勇 +${e.amount}`;
  if(e.type==='garrison-loss'&&e.reason==='volley'&&Number.isSafeInteger(e.amount)&&e.amount!>0)return `齐射 -${e.amount}`;
  if(e.ability==='wood'&&(e.type==='garrison-loss'||e.type==='arrival'))return '木垒格挡';
  const camp=b.camps.find(c=>c.id===e.targetId);
  if(camp&&(camp.rampartUntil??0)>e.atMs&&camp.feintUntil<=e.atMs&&camp.owner&&
    (e.type==='garrison-loss'||e.type==='arrival'&&e.reason==='enemy'&&e.defenderLoss!==undefined)&&
    !events.some(x=>x.type==='capture'&&x.targetId===camp.id&&x.atMs===e.atMs))return '坚壁格挡';
  return null;
}
export function hitScale(alpha:number|undefined,reduced:boolean):number{
  return reduced||alpha===undefined||!Number.isFinite(alpha)?1:1-.045*Math.sin(Math.max(0,Math.min(1,alpha))*Math.PI);
}
export function drawContactBurst(c:CanvasRenderingContext2D,p:Point,age:number,reduced:boolean):void{
  if(reduced||![p.x,p.y,age].every(Number.isFinite)||age<0||age>=360)return;
  const t=age/360;c.save();c.globalAlpha*=1-t;c.strokeStyle='#F5DCAC';c.lineWidth=2;
  for(let i=0;i<6;i++){const a=i*Math.PI/3+.3,r=7+t*19;c.beginPath();c.moveTo(p.x+Math.cos(a)*r,p.y+Math.sin(a)*r*.65);c.lineTo(p.x+Math.cos(a)*(r+5),p.y+Math.sin(a)*(r+5)*.65);c.stroke();}
  c.strokeStyle='#FFF2DA';c.lineWidth=2.5;c.beginPath();c.moveTo(p.x-12,p.y+8);c.lineTo(p.x+12,p.y-10);c.moveTo(p.x-10,p.y-9);c.lineTo(p.x+10,p.y+8);c.stroke();c.restore();
}
export function armyScale(count:number):0|1|2{return count>=45?2:count>=15?1:0;}
export function drawArmyScale(c:CanvasRenderingContext2D,p:Point,count:number,faction:FactionId,inspired:boolean,march:boolean,clock:number,reduced:boolean):void{
  if(![p.x,p.y,count,clock].every(Number.isFinite)||!Number.isSafeInteger(count)||count<=0)return;
  const size=armyScale(count);c.save();
  if(size){flag(c,p.x+13,p.y-8,size===2?7:5,faction);if(size===2){c.strokeStyle=factionColor(faction);c.lineWidth=2;c.beginPath();c.ellipse(p.x,p.y+5,21,7,0,0,Math.PI*2);c.stroke();}}
  if(inspired||march){c.fillStyle=inspired?'#842D24':'#294C50';c.fillRect(p.x-13,p.y+9,26,13);c.fillStyle='#FFF0CC';c.font='600 10px sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillText(inspired&&march?'鼓·疾':inspired?'鼓':'疾',p.x,p.y+15);}
  c.restore();
}
