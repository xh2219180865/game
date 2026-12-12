import type { Battle, Camp } from '../core/types.ts';
import { CAMP_CONFIG, upgradeRule } from '../core/config.ts';
import { drillStep, factionOf } from '../core/battle.ts';

export function drillCue(b:Battle,selected:boolean):string{
  switch(drillStep(b)){
    case 'feint':return selected?'点上方敌城，让箭塔停射、铁壁减弱。':'先点「火烧连营」，再点上方敌城。';
    case 'march':return selected?'从下方己城拖向敌城，松手出击。':'箭塔停射，铁壁减弱。点「急行强袭」。';
    case 'watch':return '骑兵已出发，趁城防受压抢先夺城！';
    default:return '';
  }
}

export const UPGRADE_TIP='轻点军徽右上角的金箭头升级';

interface LessonCue {
  id:string;message:string;source?:Camp;target?:Camp;upgrade?:Camp;landmark?:Camp;
}
function marchTo(b:Battle,target:Camp):boolean{
  return b.armies.some(a=>a.targetId===target.id&&a.faction==='P'&&a.remainingCount>0);
}
function upgradeCue(b:Battle,camp:Camp):LessonCue|null{
  if(camp.owner!=='P'||camp.tier===3)return null;
  const {threshold,cost}=upgradeRule(b,camp,factionOf(b,'P'));
  if(camp.garrison<threshold)return null;
  return {id:`upgrade-${camp.id}-${camp.tier}`,upgrade:camp,message:`${UPGRADE_TIP}。\n花 ${cost} 兵，升级后产兵更快。`};
}

/** Presentation-only cues: never grant cards, pause the clock or change lesson rewards. */
export function firstLessonCue(b:Battle):LessonCue|null{
  if(b.mapId!=='L01'||b.status==='finished')return null;
  const front=b.camps.find(c=>c.id==='L01-N1')!;
  const home=b.camps.find(c=>c.id!==front.id&&c.owner==='P');
  const enemy=b.camps.find(c=>c.id!==front.id&&c.owner==='E');
  const threatened=b.camps.find(c=>c.owner==='P'&&b.armies.some(a=>a.targetId===c.id&&a.faction!=='P'));
  if(threatened){
    const source=b.camps.find(c=>c.owner==='P'&&c!==threatened&&c.garrison>=2);
    if(!source)return {id:'defend',message:b.camps.filter(c=>c.owner==='P').length===1?'守住最后一城！先留兵防守，击退蓝军再反攻。':'敌军来袭，先留兵守城。'};
    if(!marchTo(b,threatened))return {id:'defend',message:'敌军来了！沿亮线拖兵增援受袭的城。',source,target:threatened};
    if(front.garrison<(enemy?.garrison??0))return {id:'defend',message:'援军正在路上，等两军会合再出击。'};
  }
  if(front.owner!=='P'){
    if(marchTo(b,front))return {id:'march',message:'半数出征，半数留守。等队伍抵达中城。'};
    if(!home||home.garrison<2)return {id:'wait',message:'等城里有足够的兵再出发。'};
    const sent=Math.floor(home.garrison/2);
    if(front.owner===null)return {id:'first',message:`拖到亮起的中立城，出兵 ${sent}，留守 ${home.garrison-sent}`,source:home,target:front};
    return {id:'recover',message:'沿亮线反攻中城，打通进攻路线。',source:home,target:front};
  }
  if(!enemy)return null;
  if(home){
    const upgrade=upgradeCue(b,home);
    if(upgrade&&!threatened)return upgrade;
    const capture=factionOf(b,'P')!.lastActionSequence<=1?'夺城成功！':'';
    if(marchTo(b,front)&&front.garrison<enemy.garrison)
      return {id:'expand',message:capture+'等后方援军到达中城再进攻。'};
    if(home.garrison>=2&&home.garrison>=front.garrison&&!marchTo(b,front))
      return {id:'expand',message:capture+'从后城拖到中城补兵，再从中城进攻。',source:home,target:front};
  }
  if(front.garrison<2)return {id:'wait',message:'等中城补兵，再进攻蓝城。'};
  return {id:'attack',message:'从中城拖向蓝城进攻。交替补兵、进攻，直到夺城。',source:front,target:enemy};
}

export function lessonCue(b:Battle):LessonCue|null{
  if(b.mapId==='L01')return firstLessonCue(b);
  if(b.status==='finished'||(b.mapId!=='L02'&&b.mapId!=='L03'))return null;
  const home=b.camps.find(c=>c.id===`${b.mapId}-P1`)!;
  if(home.owner!=='P')return null;
  if(b.mapId==='L02'){
    const tower=b.camps.find(c=>c.id==='L02-N2')!,upgrade=upgradeCue(b,home);
    if(tower.owner===null&&!b.hasPlayerDispatch){
      const sent=Math.floor(home.garrison/2);
      if(sent<=tower.garrison)return {id:'wait',message:`右侧塔营守军 ${tower.garrison}，现在只能派 ${sent}。等兵力超过守军再出发。`,landmark:tower};
      const cost=upgrade?upgradeRule(b,home,factionOf(b,'P')).cost:0;
      const tradeoff=upgrade?`\n若${UPGRADE_TIP}，\n会花 ${cost} 兵，升级后能派 ${Math.floor((home.garrison-cost)/2)}。`:'';
      return {id:'tower',message:`先打右侧塔营，派 ${sent} 对 ${tower.garrison}。${tradeoff}`,source:home,target:tower,landmark:tower};
    }
    if(upgrade)return upgrade;
    if(marchTo(b,tower))return {id:'march',message:'塔营能射击路过的敌军。后城继续产兵，金箭头亮起时再升级。',landmark:tower};
    if(tower.owner==='P'&&home.tier===1)return {id:'hold',message:`塔营已占领！后城攒到 ${upgradeRule(b,home).threshold} 兵再升级。`,landmark:tower};
    return null;
  }
  const relay=b.camps.find(c=>c.id==='L03-N1')!,enemy=b.camps.find(c=>c.id==='L03-E2')!;
  const speed=CAMP_CONFIG.relay.speed;
  if(marchTo(b,relay))return {id:'march',message:`等部队抵达。再从骑兵营派兵，移速变为步兵的 ${speed} 倍。`,landmark:relay};
  if(relay.owner!=='P'&&home.garrison>=2)return {id:'relay',message:'从左下步兵营拖到左侧骑兵营，先占领它。',source:home,target:relay,landmark:relay};
  if(relay.owner==='P'&&enemy.owner!=='P'){
    if(home.garrison>=2&&home.garrison>relay.garrison)
      return {id:'reinforce',message:'从左下步兵营给骑兵营补兵，抵达后再出征。',source:home,target:relay,landmark:relay};
    if(relay.garrison>=2)return {id:'cavalry',message:`从骑兵营拖到左上蓝城，体验 ${speed} 倍移速。`,source:relay,target:enemy,landmark:relay};
  }
  return null;
}
