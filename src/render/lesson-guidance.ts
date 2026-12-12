import type { Battle } from '../core/types.ts';
import { UPGRADE } from '../core/config.ts';

export const UPGRADE_TIP='轻点军徽右上角的金箭头升级';

/** Presentation-only cues: never grant cards, pause the clock or change lesson rewards. */
export function firstLessonCue(b:Battle):{id:string;message:string}|null{
  if(b.mapId!=='L01'||b.status==='finished')return null;
  const home=b.camps.find(c=>c.id==='L01-P1')!,front=b.camps.find(c=>c.id==='L01-N1')!;
  if(b.awaitingFirstDispatch){const sent=Math.floor(home.garrison/2);return {id:'first',message:`拖到亮起的中立城：出兵 ${sent}，留守 ${home.garrison-sent}`};}
  if(b.armies.some(a=>a.faction!=='P'&&b.camps.some(c=>c.id===a.targetId&&c.owner==='P')))
    return {id:'defend',message:'敌军来了！从后方城池拖兵增援前线。'};
  if(front.owner==='P'){
    const ready=b.camps.find(c=>c.owner==='P'&&c.tier<3&&c.garrison>=UPGRADE[c.tier as 1|2].threshold);
    if(ready)return {id:`upgrade-${ready.id}-${ready.tier}`,message:`${UPGRADE_TIP}，产兵更快。`};
    return {id:'expand',message:'夺城成功！新城也能产兵，试着从这里继续进攻。'};
  }
  if(b.armies.some(a=>a.faction==='P'&&a.targetId===front.id))
    return {id:'march',message:'半数出征，半数留守。家中继续产兵，随时能再派援军。'};
  return {id:'recover',message:'兵少别急，等后方补好兵，再抢回中间的城。'};
}
