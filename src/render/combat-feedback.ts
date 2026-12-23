import {drawArt} from './assets.ts';
import type { Battle, BattleEvent, FactionId, Point } from '../core/types.ts';
import { chargeImpact } from './battle-presentation.ts';
import { HIT_MS } from './vfx-budget.ts';

export function rampartHit(e:BattleEvent):boolean{
  return Number.isSafeInteger(e.rampartBlocked)&&e.rampartBlocked!>0&&(
    e.type==='arrival'&&e.reason==='enemy'||e.type==='tower-shot'||e.type==='volley'||
    e.type==='garrison-loss'&&(e.reason==='tower-shot'||e.reason==='volley'));
}

/** Only the impact event carries the combined strength after simultaneous arrivals. */
export function siegeCaption(e:BattleEvent):string|null{
  const hit=e.siege;
  if(e.type!=='arrival'||!hit||!hit.defenders||!hit.attackers||!e.faction)return null;
  if(e.faction!=='P'&&hit.owner!=='P')return null;
  if(hit.damage===hit.defenders)return '守军耗尽';
  if(hit.damage>hit.defenders&&e.faction==='P'&&hit.attackers<hit.defenders)return '奇袭破城';
  if(hit.damage<hit.defenders&&hit.owner==='P'&&hit.attackers>hit.defenders)return '坚守成功';
  return null;
}

/** Labels describe committed outcomes; never estimate damage or consume randomness. */
export function combatCaption(e:BattleEvent,b:Battle,events:readonly BattleEvent[]):string|null{
  if(e.type==='capture'&&e.cooldownRefundMs){
    const varied=e.orderRefunds&&Object.values(e.orderRefunds).some(ms=>ms!==e.cooldownRefundMs);
    const seconds=e.cooldownRefundMs/1000;
    const secText=Number.isInteger(seconds)?String(seconds):seconds.toFixed(1);
    const count=e.orderRefunds&&Object.keys(e.orderRefunds).length;
    if(b.strategyVersion===1&&count)return `破城 冷却-${secText}s`;
    return `破城 冷却${varied?'最多':''}-${secText}s`;
  }
  if(e.type==='dispatch'&&e.ability==='drum')return '战鼓加成';
  if(chargeImpact(e))return e.defenderLoss?`${e.flaming?'烈焰':''}突击 -${e.defenderLoss}`:null;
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
    return sites>1&&Number.isSafeInteger(total)?`箭雨 -${total}兵`:null;
  }
  if(e.reason==='feint'||e.reason==='barrage')return null;
  if(e.type==='arrival'&&events.some(x=>x.type==='capture'&&x.targetId===e.targetId&&x.atMs===e.atMs))return null;
  if(e.type==='garrison-loss'&&e.reason==='volley'&&Number.isSafeInteger(e.amount)&&e.amount!>0)return `齐射 -${e.amount}`;
  if(e.ability==='wood'&&(e.type==='garrison-loss'||e.type==='arrival'))return '拒马格挡';
  return null;
}
export function hitScale(age:number|undefined,reduced:boolean):number{
  if(reduced||age===undefined||!Number.isFinite(age)||age<0||age>=HIT_MS)return 1;
  return 1-.035*Math.sin(age/HIT_MS*Math.PI);
}
export function armyScale(count:number):0|1|2{return count>=45?2:count>=15?1:0;}
export function drawArmyScale(c:CanvasRenderingContext2D,p:Point,count:number,faction:FactionId,inspired:boolean,march:boolean,clock:number,reduced:boolean,status=''):void{
  if(![p.x,p.y,count,clock].every(Number.isFinite)||!Number.isSafeInteger(count)||count<=0)return;
  const size=armyScale(count);
  c.save();c.translate(p.x+6,p.y-9);
  if(faction!=='P')c.scale(-1,1);
  if(!reduced)c.rotate(.045*Math.sin(clock/(march?112:164)));
  const height=21+2*size;
  drawArt(c,`flag-${faction}`,-height/2,-height+3,height,height);
  c.restore();
  if(inspired||status){
    c.save();c.font='700 11px sans-serif';c.textAlign='center';c.textBaseline='middle';
    const cue=status;
    const label=inspired&&cue?'鼓·'+cue:inspired?'鼓':cue;
    c.strokeStyle='#3B2419';c.lineWidth=3;c.strokeText(label,p.x,p.y+12);
    c.fillStyle='#FFE096';c.fillText(label,p.x,p.y+12);c.restore();
  }
}
