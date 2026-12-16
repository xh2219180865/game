import { displayFont } from './typography.ts';
import { createBattle } from '../core/battle.ts';
import { CARDS, type TutorialLessonId } from '../core/progress.ts';
import { MAPS } from '../core/maps.ts';
import { BASE_CAPACITY, CAMP_CONFIG, ENGAGEMENT_V1, SUPPLY_CAP, UPGRADE } from '../core/config.ts';
import { building, campPennant, marchingSoldier } from './art.ts';
import { drawUpgradeArrow, upgradeArrowRect } from './city-identity.ts';
import { UPGRADE_TIP } from './lesson-guidance.ts';
import { drawRoads } from './tactical-art.ts';
import { drawStrategyIllustration } from './strategy-illustration.ts';
import { infantryDistanceFrame } from './sample-sprite-regions.ts';

export type ManualChapter=0|1|2|3;
export const LESSON_CHAPTER:Record<TutorialLessonId,ManualChapter>={L01:0,L02:1,L03:0,L04:3};
export const MANUAL_STEPS=[
  ['按住己城，沿路拖到邻城，松手派出一半。拖回原城松手可取消。','先增援前城。若前城是骑兵营，援兵入城后再派出就会变成骑兵。','正式局续派：在相邻己城停到金环蓄满，再拖向下一座邻城松手。','点中转城可取消续派。直接从这里派兵也会取消原计划。'],
  [UPGRADE_TIP,'也可点军徽、双击己城或选城后点升级','军徽顶部亮起 1～3 格表示等级','三格全亮即满级，出兵不会降级'],
  ['点底部策略，再点亮起的目标。也可以把卡直接拖到目标上。','试试驰援，选一座缺兵的己城，看看还能补进多少兵。',
    `夺城时（含中立城），每张冷却中的策略默认减 ${ENGAGEMENT_V1.captureCooldownMs/1000} 秒，最低减至零。`,
    '点「兵法图鉴」查效果和解锁条件。战后可在复盘里查看施策贡献。'],
  [`点「${CARDS.feint.name}」，再点有箭塔的敌城。箭塔停射，铁壁减弱。`,
    `点「${CARDS.march.name}」，从相邻己城拖向敌城，加速抢攻。`,
    '首课通关后，正式局就能用这两策。通关第三课后，可在第四课练习。'],
] as const;
// Isolated, static road geometry; this illustration never receives a player session.
const roads=createBattle('L01',{id:'manual-illustration'});
const [rear,front,enemy]=MAPS.L01.camps;
const rearCount=rear!.garrison,frontCount=front!.garrison,enemyCount=enemy!.garrison;
const drillRoad={mapId:'L04',ruleRevision:'1.8',camps:MAPS.L04.camps} as const;
const supplyRoad={...roads,camps:roads.camps.slice(0,2)};

/** A one-shot storyboard, using the same architecture, pennants, roads and troops as battle. */
export function drawManualDiagram(c:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,chapter:ManualChapter,elapsed:number|null,reduced:boolean):void{
  c.save();c.beginPath();c.rect(x,y,w,h);c.clip();c.translate(x,y);
  const label=(value:string,px:number,py:number,size=13)=>{c.font=`500 ${size}px ${displayFont()}`;c.textAlign='center';c.textBaseline='middle';c.fillStyle='#E5D3B4';c.fillText(value,px,py);};
  const age=elapsed===null?0:reduced?3000:Math.max(0,Math.min(3000,elapsed));
  const a={x:w*.19,y:h*.61},z={x:w*.8,y:h*.42};
  if(chapter===1){
    for(const tier of [1,2] as const){
      const row=(tier-1)*h/2,py=row+h/4-21,rule=UPGRADE[tier];
      for(const [px,level,count]of [[w*.22,tier,rule.threshold],[w*.83,tier+1,rule.threshold-rule.cost]]){
        c.fillStyle='#71502A18';c.beginPath();c.ellipse(px!,py+17,29,7,0,0,Math.PI*2);c.fill();
        building(c,px!,py-11,Math.min(32,w/8.6),'barracks',level!,'P');
        const ready=level===tier;
        campPennant(c,px!,py+30,count!,'P',false,level!,false,0,true,ready);
        if(ready)drawUpgradeArrow(c,upgradeArrowRect({x:px!,y:py+30}),0,true);
      }
      label(tier===1?'升二级':'升三级',w*.52,py-14,15);
      label(`消耗 ${rule.cost} 兵`,w*.52,py+8,12);
      c.strokeStyle='#C4A26A';c.lineWidth=1.4;c.beginPath();c.moveTo(w*.43,py+29);c.lineTo(w*.61,py+29);c.lineTo(w*.61-4,py+25);c.moveTo(w*.61,py+29);c.lineTo(w*.61-4,py+33);c.stroke();
      label('升级前',w*.22,row+h/2-13,11);label('升级后',w*.83,row+h/2-13,11);
      if(tier===1){c.strokeStyle='#C4A26A40';c.lineWidth=.7;c.beginPath();c.moveTo(12,h/2-1);c.lineTo(w-12,h/2-1);c.stroke();}
    }
  }else if(chapter===0){
    const positions=[.15,.5,.85].map(t=>({x:w*t,y:h*.55}));
    const first=Math.floor(rearCount/2),second=Math.floor((frontCount+first)/2);
    const reinforced=age>=1500,ride=(age-1500)*CAMP_CONFIG.relay.speed/1500,captured=ride>=1,playing=elapsed!==null;
    const counts=[playing?rearCount-first:rearCount,reinforced?frontCount+first-second:frontCount,captured?second-enemyCount:enemyCount];
    drawRoads(c,roads,p=>positions[roads.camps.findIndex(camp=>camp===p)]!,null,.72);
    positions.forEach(({x:px,y:py},index)=>{
      const owner=index===2&&!captured?'E':'P';
      building(c,px,py,Math.min(w*.095,26),index===1?'relay':'barracks',1,owner);
      campPennant(c,px,py+25,counts[index]!,owner,false,1);
    });
    if(playing&&!captured){
      const leg=reinforced?1:0,source=positions[leg]!,dest=positions[leg+1]!,t=reinforced?ride:age/1500;
      marchingSoldier(c,source.x+(dest.x-source.x)*t,source.y+6,reinforced?'cavalry':'infantry','P',1,0,0,1,infantryDistanceFrame(age/40,0,true));
    }
    label(captured?'占领敌城，继续从后方补兵':reinforced?'援兵已到，从骑兵营出击':'从左侧后城增援中间的骑兵营',w/2,14);
  }else if(chapter===3){
    const marching=age>=1500,t=Math.max(0,(age-1500)/1500);
    const first=drillRoad.camps[0]!,last=drillRoad.camps[1]!;
    drawRoads(c,drillRoad,p=>p===first?a:z,null,1);
    building(c,a.x,a.y,Math.min(30,w/9),first.type,first.tier,'P');
    building(c,z.x,z.y,Math.min(30,w/9),last.type,last.tier,'E');
    drawStrategyIllustration(c,w*.39,4,w*.22,h*.32,marching?'march':'feint',false,false);
    if(marching)marchingSoldier(c,a.x+(z.x-a.x)*t,a.y+(z.y-a.y)*t+8,'cavalry','P',1,0,0,1,infantryDistanceFrame(age/40,0,true));
    label(marching?'再点急行，拖兵攻城':'先用火攻压制右侧敌城',w/2,h-14);
  }else{
    drawRoads(c,supplyRoad,p=>p===supplyRoad.camps[0]?a:z,null,1);
    const moving=elapsed!==null,capacity=BASE_CAPACITY[1],room=Math.min(2,capacity,SUPPLY_CAP),before=capacity-room;
    building(c,a.x,a.y,30,'barracks',1,'P');building(c,z.x,z.y,30,'archery',1,'P');
    campPennant(c,a.x,a.y+28,rearCount,'P',false,1);
    campPennant(c,z.x,z.y+28,moving?capacity:before,'P',false,1);
    drawStrategyIllustration(c,w*.38,6,w*.22,h*.32,'supply');
    label(moving?`${before} / ${capacity} → ${capacity}，实际补入 ${room}`:`一级营容量 ${capacity}，当前 ${before}`,w/2,h-11,12);
  }
  c.restore();
}
