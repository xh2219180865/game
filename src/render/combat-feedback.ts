import type {BannerId} from '../core/cosmetics.ts';
import type { Battle, BattleEvent, FactionId, Point } from '../core/types.ts';
import { factionColor } from './faction-palette.ts';
import { chargeImpact } from './battle-presentation.ts';
import { HIT_MS } from './vfx-budget.ts';

export function rampartHit(e:BattleEvent):boolean{
  return Number.isSafeInteger(e.rampartBlocked)&&e.rampartBlocked!>0&&(
    e.type==='arrival'&&e.reason==='enemy'||e.type==='tower-shot'||e.type==='volley'||
    e.type==='garrison-loss'&&(e.reason==='tower-shot'||e.reason==='volley'));
}

/** Labels describe committed outcomes; never estimate damage or consume randomness. */
export function combatCaption(e:BattleEvent,b:Battle,events:readonly BattleEvent[]):string|null{
  if(e.type==='capture'&&e.cooldownRefundMs){
    const varied=e.orderRefunds&&Object.values(e.orderRefunds).some(ms=>ms!==e.cooldownRefundMs);
    const seconds=e.cooldownRefundMs/1000;
    const count=e.orderRefunds&&Object.keys(e.orderRefunds).length;
    if(b.strategyVersion===1&&count)return `破城 · ${count} 张${varied?'最多':count>1?'各':''}减 ${seconds} 秒`;
    return `破城赏赐 · ${varied?'最多减 ':'冷却 −'}${seconds<.1?seconds:seconds.toFixed(1)} 秒`;
  }
  if(e.type==='dispatch'&&e.ability==='drum')return '战鼓加成';
  if(chargeImpact(e))return `突击 +${e.chargeBonus}（减伤前）`;
  if(e.type==='card'&&e.reason==='barrage'){
    // One cast ends with a card that already carries the garrison loss. Only
    // contiguous army losses immediately preceding that card belong to it.
    if(e.amount===undefined||!Number.isSafeInteger(e.amount)||e.amount<0)return null;
    let total=e.amount,sites=Number(total>0),next=e.id;
    for(let i=events.findIndex(hit=>hit.id===e.id)-1;i>=0;i--){
      const hit=events[i]!;
      if(hit.id!==next-1||hit.atMs!==e.atMs||hit.type!=='army-loss'||hit.reason!=='barrage')break;
      if(!hit.amount||!Number.isSafeInteger(hit.amount)||hit.amount<0)return null;
      total+=hit.amount;sites++;next=hit.id;
    }
    return sites>1&&Number.isSafeInteger(total)?`箭雨共损 ${total} 兵`:null;
  }
  if(e.reason==='feint'||e.reason==='barrage')return null;
  if(e.type==='arrival'&&events.some(x=>x.type==='capture'&&x.targetId===e.targetId&&x.atMs===e.atMs))return null;
  if(e.type==='garrison-loss'&&e.reason==='volley'&&Number.isSafeInteger(e.amount)&&e.amount!>0)return `齐射 -${e.amount}`;
  if(e.ability==='wood'&&(e.type==='garrison-loss'||e.type==='arrival'))return '拒马木垒格挡';
  return null;
}
export function hitScale(age:number|undefined,reduced:boolean):number{
  if(reduced||age===undefined||!Number.isFinite(age)||age<0||age>=HIT_MS)return 1;
  return 1-.1*Math.sin(age/HIT_MS*Math.PI);
}
export function armyScale(count:number):0|1|2{return count>=45?2:count>=15?1:0;}
export function drawBanner(c:CanvasRenderingContext2D,faction:FactionId,banner:BannerId,size:number,wave:number):void{
  c.save();c.lineJoin='round';
  c.beginPath();c.moveTo(0,2);c.lineTo(0,-24);c.strokeStyle='#473222';c.lineWidth=2.6;c.stroke();
  c.strokeStyle='#F1CC86';c.lineWidth=1;c.stroke();
  const end=13+2*size;
  c.beginPath();c.moveTo(0,-23);c.quadraticCurveTo(6,-25-wave,end,-22+wave);
  c.lineTo(end-3,-18+wave);c.lineTo(end,-13+wave);c.quadraticCurveTo(6,-15-wave,0,-13);c.closePath();
  c.fillStyle=banner==='fortification'?'#272C39':factionColor(faction);c.fill();c.strokeStyle='#24180E';c.lineWidth=3;c.stroke();
  c.strokeStyle='#FFE3A0';c.lineWidth=1;c.stroke();
  c.fillStyle='#FFF2C8';c.strokeStyle='#FFE6A3';c.lineWidth=1.1;
  if(banner==='plain'){
    // Keep the faction marks on the waving flag so the count reads as a number.
    c.strokeStyle=faction==='E3'?'#382509':'#FFF6D7';c.lineWidth=1.55;c.lineCap='round';c.beginPath();
    if(faction==='E3'){c.moveTo(4,-20);c.lineTo(8,-16);c.moveTo(8,-20);c.lineTo(4,-16);}
    else if(faction==='E2'){c.moveTo(3,-18);c.lineTo(8,-18);}
    else if(faction==='P'){c.moveTo(6,-20.5);c.lineTo(6,-15.5);}
    else for(const x of [4,7]){c.moveTo(x,-20.5);c.lineTo(x,-15.5);}
    c.stroke();
  }
  else if(banner==='farming'){
    c.beginPath();c.moveTo(3,-16);c.lineTo(7,-22);c.moveTo(4,-18);c.lineTo(3,-21);
    c.moveTo(5,-19);c.lineTo(8,-19);c.stroke();
    c.fillStyle='#F6BE46';c.fillRect(end-3,-15+wave,1.7,5);c.fillRect(end,-14+wave,1.5,3);
  }else if(banner==='logistics'){
    c.beginPath();c.moveTo(2,-16);c.lineTo(4,-20);c.lineTo(end+3,-24+wave);
    c.lineTo(8,-19);c.lineTo(5,-19);c.lineTo(7,-18);c.closePath();c.fill();
  }else{
    c.fillStyle=factionColor(faction);c.fillRect(1,-22,2,7);
    for(const y of [-22,-19]){c.beginPath();c.moveTo(4,y);c.lineTo(6.5,y+2);c.lineTo(9,y);c.stroke();}
  }
  c.restore();
}
export function drawArmyScale(c:CanvasRenderingContext2D,p:Point,count:number,faction:FactionId,inspired:boolean,march:boolean,clock:number,reduced:boolean,banner:BannerId='plain',status=''):void{
  if(![p.x,p.y,count,clock].every(Number.isFinite)||!Number.isSafeInteger(count)||count<=0)return;
  const size=armyScale(count),wave=reduced?0:Math.sin(clock/120+p.x*.02)*2;
  c.save();c.translate(p.x+6,p.y-9);c.scale(-1,1);
  drawBanner(c,faction,banner,size,wave);c.restore();
  if(inspired||march||status){
    c.save();c.font='700 11px sans-serif';c.textAlign='center';c.textBaseline='middle';
    const cue=status||(march?'疾':'');
    const label=inspired&&cue?'鼓·'+cue:inspired?'鼓':cue;
    c.strokeStyle='#3B2419';c.lineWidth=3;c.strokeText(label,p.x,p.y+12);
    c.fillStyle='#FFE096';c.fillText(label,p.x,p.y+12);c.restore();
  }
}
