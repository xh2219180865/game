import { displayFont } from './typography.ts';
import { createBattle } from '../core/battle.ts';
import { MAPS } from '../core/maps.ts';
import { BASE_CAPACITY, ENGAGEMENT_V1, RECALL, SUPPLY_CAP, UPGRADE } from '../core/config.ts';
import { building, campPennant, marchingSoldier } from './art.ts';
import { drawUpgradeArrow, upgradeArrowRect } from './city-identity.ts';
import { UPGRADE_TIP } from './lesson-guidance.ts';
import { drawRoads } from './tactical-art.ts';
import { drawStrategyIllustration } from './strategy-illustration.ts';
import { infantryDistanceFrame } from './sample-sprite-regions.ts';

export type ManualChapter=0|1|2;
export const MANUAL_STEPS=[
  ['按住己城，沿路拖到邻城，松手派出一半。拖回原城松手可取消。','先从后城补给前城，等援兵入城再从前城进攻。','正式局续派：在相邻己城停到金环蓄满，再拖向下一座邻城松手。','点中转城可取消续派。直接从这里派兵也会取消原计划。'],
  [UPGRADE_TIP,'也可点军徽、双击己城或选城后点升级','军徽顶部亮起 1～3 格表示等级','三格全亮即满级，出兵不会降级'],
  ['点底部策略，再点亮起的目标。','驰援立即补兵，最多补到满营。火攻会暂停征兵，火熄后继续。','先点急行，再拖兵，下一队加速。',
    `收兵回到己城后，驻军减伤 ${RECALL.reduction}%，持续 ${RECALL.guardMs/1000} 秒，与铁壁取较高值。`,
    `夺城时（含中立城），冷却中的每张策略默认减 ${ENGAGEMENT_V1.captureCooldownMs/1000} 秒，最低减至零。战报详情可看施策贡献。`],
] as const;
// Isolated, static road geometry; this illustration never receives a player session.
const roads=createBattle('L01',{id:'manual-illustration'});
const [rear,front,enemy]=MAPS.L01.camps;
const rearCount=rear!.garrison,frontCount=front!.garrison,enemyCount=enemy!.garrison;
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
    const reinforced=age>=1500,captured=age>=3000,playing=elapsed!==null;
    const counts=[playing?rearCount-first:rearCount,reinforced?frontCount+first-second:frontCount,captured?second-enemyCount:enemyCount];
    drawRoads(c,roads,p=>positions[roads.camps.findIndex(camp=>camp===p)]!,null,.72);
    positions.forEach(({x:px,y:py},index)=>{
      const owner=index===2&&!captured?'E':'P';
      building(c,px,py,Math.min(w*.095,26),'barracks',1,owner);
      campPennant(c,px,py+25,counts[index]!,owner,false,1);
    });
    if(playing&&!captured){
      const leg=reinforced?1:0,source=positions[leg]!,dest=positions[leg+1]!,t=(age%1500)/1500;
      marchingSoldier(c,source.x+(dest.x-source.x)*t,source.y+6,'infantry','P',1,0,0,1,infantryDistanceFrame(age/40,0,true));
    }
    label(captured?'占领敌城，继续从后方补兵':reinforced?'援兵已到，再从前城出发':'从左侧后城增援中间的前城',w/2,14);
  }else{
    drawRoads(c,supplyRoad,p=>p===supplyRoad.camps[0]?a:z,null,1);
    const moving=elapsed!==null,capacity=BASE_CAPACITY[1],room=Math.min(2,capacity,SUPPLY_CAP['1.8']),before=capacity-room;
    building(c,a.x,a.y,30,'barracks',1,'P');building(c,z.x,z.y,30,'archery',1,'P');
    campPennant(c,a.x,a.y+28,rearCount,'P',false,1);
    campPennant(c,z.x,z.y+28,moving?capacity:before,'P',false,1);
    drawStrategyIllustration(c,w*.38,6,w*.22,h*.32,'supply');
    label(moving?`${before} / ${capacity} → ${capacity}，实际补入 ${room}`:`一级营容量 ${capacity}，当前 ${before}`,w/2,h-11,12);
  }
  c.restore();
}
