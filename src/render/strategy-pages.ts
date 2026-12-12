import { UI } from './ui-theme.ts';
import {displayFont} from './typography.ts';
import {drawStrategyIllustration} from './strategy-illustration.ts';
import {CARD_STYLE,drawCardFocus,drawCardRibbon,drawRackGround} from './order-card.ts';
import {building,marchingSoldier} from './art.ts';
import {drawCampActivity} from './camp-life.ts';
import {createBattle} from '../core/battle.ts';
import {asNumber, fraction} from '../core/fraction.ts';
import {CURRENT_RULES, ENGAGEMENT_V1, AMBUSH, BARRAGE, BASE_CAPACITY, FEINT, FORTIFICATION_MAX_LAYERS, MARCH, MILESTONE, MOBILIZE, RAMPART, RECALL, SUPPLY_CAP, ambushDuration, barrageLoss, barrageSplash, campCapacity, emptyPassives, feintDuration, mobilizeCapacity, mobilizeRule, passiveGain, rampartRule, spoilsRefundMs} from '../core/config.ts';
import {TUNED_ORDER_TEXT} from '../core/tactics.ts';
import {CARDS} from '../core/progress.ts';
import type {Battle,CardId,PassiveCardId} from '../core/types.ts';

export function passivePercent(id:PassiveCardId,level:number,rules:Pick<Battle,'tuningVersion'>=CURRENT_RULES):string {
  return (asNumber(passiveGain(id,level,rules))*100).toFixed(2);
}
export const PASSIVE_LABEL:Record<PassiveCardId,string>={
 farming:'产兵',logistics:'普通移速',fortification:'容量',stratagem:'冷却缩减',bulwark:'守城减伤',spoils:'齐射伤害',
};
const PASSIVE_PERK:Record<PassiveCardId,string>={
 stratagem:`夺城时每张策略冷却最多减 ${(ENGAGEMENT_V1.captureCooldownMs+MILESTONE.extraCaptureMs)/1000} 秒`,
 bulwark:`失守时反震至多 ${MILESTONE.backlash} 兵`,
 spoils:`夺敌城，最短冷却再减 ${MILESTONE.shortestOrderMs/1000} 秒`,
 farming:`夺城补至多 ${MILESTONE.captureTroops} 兵`,
 logistics:`普通移速加成提高 ${MILESTONE.ordinarySpeedPoints} 个百分点`,
 fortification:`升级所需驻军减少 ${MILESTONE.thresholdReduction} 兵`,
};
export function passiveRewardPreview(id:PassiveCardId,before:number,after:number) {
  const perk=PASSIVE_PERK[id];
  const milestone=after<MILESTONE.layers?`再领 ${MILESTONE.layers-after} 张，${perk}`:
    before<MILESTONE.layers?`本次激活 · ${perk}`:`已激活 · ${perk}`;
  if(id==='fortification'){
    if(before>=FORTIFICATION_MAX_LAYERS)return {bonus:'容量已达上限',milestone:'本周已满层'};
    // A higher tier can gain a real slot even when the first tier rounds down.
    const owner=(fortification:number)=>({...CURRENT_RULES,passives:{...emptyPassives(),fortification}});
    const from=owner(before),to=owner(after);
    for(const tier of [1,2,3] as const){
      const old=campCapacity({tier},from),next=campCapacity({tier},to);
      if(old!==next)return {bonus:`${['一','二','三'][tier-1]}级城容量 ${old} → ${next}`,milestone:after>=FORTIFICATION_MAX_LAYERS?'本次满层，扩军退出本周奖池':milestone};
    }
  }
  const label=id==='farming'?'产速':PASSIVE_LABEL[id];
  const bonus=`${label} +${passivePercent(id,before)}% → +${passivePercent(id,after)}%`;
  if(id==='spoils'&&before<MILESTONE.layers){
    return {bonus,milestone:`夺敌城，最短冷却额外减 ${spoilsRefundMs(before)/1000} → ${spoilsRefundMs(after)/1000} 秒`};
  }
  return {bonus,milestone};
}
const firstPercent=(id:PassiveCardId)=>`+${Number(passivePercent(id,1))}%`;
const firstCapacity=campCapacity({tier:1},{...CURRENT_RULES,passives:{...emptyPassives(),fortification:1}});
const maxBarrage=BARRAGE.maximum+BARRAGE.armies*BARRAGE.perArmy;

export const STRATEGY_DETAILS:Record<CardId,{target:string;summary:string;note:string}>={
 recall:{target:'在途己军 · 原城在手 · 每队限一次',summary:`最高 ${RECALL.multiplier} 倍速回援出发城`,note:`上限 ${RECALL.speedLimit}，回城减伤 ${RECALL.reduction}% 持续 ${RECALL.guardMs/1000} 秒`},
 ambush:{target:'军令 · 道路中段',summary:`首队遇伏，折兵 ${AMBUSH.burstPercent}%`,note:`首击至多 ${AMBUSH.maximum} 兵，守道 ${AMBUSH.durationMs/1000} 秒，敌军减速 ${AMBUSH.slowPercent}%`},
 barrage:{target:'敌营 · 相邻己城须有驻军且未受压制',summary:`无视城防，最多歼敌 ${maxBarrage} 兵`,note:`守军 −${BARRAGE.percent}%（${BARRAGE.minimum}～${BARRAGE.maximum}），近 ${BARRAGE.armies} 队各至多 −${BARRAGE.perArmy}`},
 rampart:{target:'军令 · 己城',summary:`减伤 ${RAMPART.reduction}%，不防箭雨和火攻灼烧`,note:`持续 ${RAMPART.durationMs/1000} 秒，叠加上限 ${RAMPART.maximum}%，火攻时降至 ${RAMPART.suppressed}%`},
 mobilize:{target:'军令 · 己城 · 火攻冻结征兵计时',summary:`${MOBILIZE.durationMs/1000} 秒额外征兵至多 ${MOBILIZE.budget} 兵`,note:`每秒额外征 ${MOBILIZE.perSecond} 兵，可达容量的 ${mobilizeCapacity(100)}%`},
 march:{target:'军令 · 下次出征',summary:`首段最快 ${MARCH.multiplier} 倍，移速上限 ${MARCH.speedLimit}`,note:`突击敌城 +${MARCH.chargePercent}%（至多 +${MARCH.maximum}），含战鼓 ≤${MARCH.combinedPercent}%`},
 supply:{target:'军令 · 己城',summary:`立即驰援，最多补 ${SUPPLY_CAP['1.8']} 兵`,note:'选择缺兵的己城，最多补到满营'},
 feint:{target:'军令 · 敌城 · 冻结征兵计时',summary:`停产并压制城池能力 ${FEINT.durationMs/1000} 秒`,note:`守军每秒损失 ${FEINT.burnPerSecond} 兵，已有铁壁降至 ${RAMPART.suppressed}%`},
 stratagem:{target:'兵法 · 主动策略',summary:`首张冷却缩减 ${firstPercent('stratagem')}`,note:`满 ${MILESTONE.layers} 层，${PASSIVE_PERK.stratagem}`},
 bulwark:{target:'己城减伤 · 不防箭雨和火攻灼烧',summary:`首张守城减伤 ${firstPercent('bulwark')}`,note:`满 ${MILESTONE.layers} 层，${PASSIVE_PERK.bulwark}`},
 spoils:{target:'兵法 · 夺敌城与弓兵齐射',summary:`首张齐射伤害 ${firstPercent('spoils')}`,note:`夺敌城，最短冷却再减 ${spoilsRefundMs(1)/1000}／${spoilsRefundMs(2)/1000}／${MILESTONE.shortestOrderMs/1000} 秒`},
 farming:{target:'兵法 · 己方诸城',summary:`屯田养兵，首张产兵速度 ${firstPercent('farming')}`,note:`满 ${MILESTONE.layers} 层，${PASSIVE_PERK.farming}`},
 logistics:{target:'兵法 · 新出征部队',summary:`加快行军，首张移速 ${firstPercent('logistics')}`,note:`满 ${MILESTONE.layers} 层，${PASSIVE_PERK.logistics}`},
 fortification:{target:`兵法 · 己方诸城 · 本周上限 ${FORTIFICATION_MAX_LAYERS} 层`,summary:`扩军屯兵，首张容量 ${firstPercent('fortification')}`,note:`满 ${MILESTONE.layers} 层，${PASSIVE_PERK.fortification}`},
};

/** Imported challenges can use the original formal rules, including the effects before tuning. */
export function strategyDetail(id:CardId,rules:Pick<Battle,'ruleRevision'|'tuningVersion'|'strategyVersion'>){
  const detail={...STRATEGY_DETAILS[id],description:CARDS[id].description};
  if(rules.strategyVersion===1)return detail;
  if(id==='recall')detail.target='军令 · 在途己军';
  if(id==='mobilize')detail.target='军令 · 己城';
  if(id==='feint')detail.target='军令 · 敌城';
  if(id==='spoils'){
    if(!rules.tuningVersion)return {...detail,target:'兵法 · 以战养战',summary:'本局不生效',note:'旧战役令不启用此兵法',description:'以战养战仅对支持该兵法的正式局生效。'};
    return {...detail,target:'兵法 · 弓兵部队',note:`满 ${MILESTONE.layers} 层，${PASSIVE_PERK.spoils}`,
      description:`提升弓兵齐射伤害，不影响万箭齐发。满 ${MILESTONE.layers} 层后，夺敌城时先结算通用奖励，剩余冷却最短的一张策略再减至多 ${MILESTONE.shortestOrderMs/1000} 秒。并列时优先靠前的槽位。`};
  }
  if(rules.tuningVersion){
    if(id==='recall')return {...detail,note:`移速上限 ${RECALL.speedLimit}，出发城须在手，每队限一次`,description:TUNED_ORDER_TEXT.recall};
    if(id==='mobilize'||id==='feint')return {...detail,description:TUNED_ORDER_TEXT[id]+'停产期间征兵暂停，倒计时继续。'};
    return detail;
  }
  const wall=rampartRule(rules);
  switch(id){
    case 'recall':return {...detail,summary:'原路回援出发城',note:'出发城须在手，每队限一次',
      description:'己军按原速返回出发城，仍受伏兵影响。折返会取消待发齐射和续派。'};
    case 'ambush':return {...detail,summary:`道路中段设伏 ${ambushDuration(rules)/1000} 秒`,note:`经过的敌军减速 ${AMBUSH.slowPercent}%`,
      description:'仅在道路中段减速，己军不受影响。重复设伏延长时间，不叠加减速。'};
    case 'barrage':{
      const loss=barrageLoss(rules,Number.MAX_SAFE_INTEGER),splash=barrageSplash(rules);
      return {...detail,summary:`无视城防，守军至多损失 ${loss} 兵`,note:`附近 ${BARRAGE.armies} 队敌军各至多损失 ${splash} 兵`,
        description:`相邻己城须有驻军且未受压制。还可击中半径 ${BARRAGE.radius} 内最近的 ${BARRAGE.armies} 队敌军。`};
    }
    case 'rampart':return {...detail,summary:`铁壁护城，驻军减伤 ${wall.reduction}%`,note:`持续 ${wall.durationMs/1000} 秒，叠加上限 ${wall.maximum}%`,
      description:`受到火攻时，铁壁减伤降至 ${wall.suppressed}%。无法抵挡万箭齐发。`};
    case 'mobilize':{
      const rule=mobilizeRule(rules);
      return {...detail,summary:`擂鼓聚兵，${rule.durationMs/1000} 秒最多增加 ${rule.budget} 兵`,note:`每秒额外征 ${rule.perSecond} 兵，可达容量的 ${mobilizeCapacity(100)}%`,
        description:'停产时无法开始征兵。征兵期间若停产，暂停征兵，倒计时继续。'};
    }
    case 'march':return {...detail,note:'从己城拖兵出征，下一队加速',description:'急行只加快首段行军，不追加突击伤害。'};
    case 'feint':return {...detail,summary:`火攻敌城，停产 ${feintDuration(rules)/1000} 秒`,note:`压制城防，铁壁减伤降至 ${wall.suppressed}%`,
      description:'敌城停产期间无法施放铁壁。火攻本身不会烧伤守军。'};
    default:return detail;
  }
}

/** Shared painted cards and read-only effect scenes. No DOM, storage or live battle mutations. */
export function strategyPageArt(c:CanvasRenderingContext2D){
 const {title:cream,gold,muted:soft}=UI.text;
 const sampleCamps=createBattle('A01',{id:'strategy-illustration',firstDragCompleted:true}).camps;
function text(t:string,x:number,y:number,size=16,col:string=cream,align:CanvasTextAlign='center'){
 c.font=`500 ${size}px ${displayFont()}`;c.fillStyle=col;c.textAlign=align;c.textBaseline='middle';c.fillText(t,x,y);
}
function line(x:number,y:number,x2:number,y2:number,col='#B18C5055') {c.strokeStyle=col;c.lineWidth=.7;c.beginPath();c.moveTo(x,y);c.lineTo(x2,y2);c.stroke();}
function glow(x:number,y:number,r:number,color='#C48D3638') {const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,color);g.addColorStop(1,'#AC772000');c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);}
function ornament(y:number,label:string){line(36,y,128,y);line(247,y,339,y);text(label,187.5,y,13,gold);}
function seal(label:string,x:number,y:number,k=1){c.save();c.translate(x,y);c.scale(k,k);c.rotate(-.06);c.fillStyle='#873324';c.fillRect(-15,-15,30,30);c.strokeStyle='#CC9973';c.lineWidth=.7;c.strokeRect(-12,-12,24,24);text(label,0,0,18,'#EDD1AA');c.restore();}
function card(id:CardId,x:number,y:number,w:number,h:number,selected=false,angle=0,locked=false){
 c.save();c.translate(x+w/2,y+h/2);c.rotate(angle);x=-w/2;y=-h/2;
 const small=h<130,tagH=small?16:20,titleY=small?33:46,artY=small?44:62;
 const scroll=CARD_STYLE[id].accent==='passive';
 drawRackGround(c,x,y,w,h,id,'library');
 drawStrategyIllustration(c,x+8,y+artY,w-16,h-artY-10,id,locked,false);
 if(selected)drawCardFocus(c,x,y,w,h);
 drawCardRibbon(c,id,y+7,small?40:48,tagH);
 text(CARD_STYLE[id].tag,0,y+7+tagH/2,small?10:12,'#F4DFB6');
 text(CARDS[id].name,0,y+titleY,small?14:w<135?15:20,scroll?UI.paper.ink:locked?soft:'#F7E4BF');
 if(locked)seal('封',x+w-17,y+h-18);
 c.restore();
}
function ground(){
 c.save();c.translate(187,424);c.scale(1,.72);
 const g=c.createRadialGradient(0,0,20,0,0,180);g.addColorStop(0,'#9D895956');g.addColorStop(.6,'#806C3F30');g.addColorStop(1,'#806C3F00');c.fillStyle=g;c.fillRect(-180,-180,360,360);c.restore();
}
function troops(x:number,y:number,n:number,scale=1){for(let i=0;i<n;i++)marchingSoldier(c,x+(i%3)*12,y+Math.floor(i/3)*12,'infantry','P',scale,0,0,1,i%6);}
function maneuver(id:'recall'|'ambush'){
 c.save();c.lineCap='round';c.lineJoin='round';
 // The track stays under the units. The command arrow and slowdown badge sit above it.
 c.beginPath();c.moveTo(43,442);c.bezierCurveTo(120,447,238,394,332,408);
 c.strokeStyle='#A88D60';c.lineWidth=25;c.stroke();c.strokeStyle='#624A31';c.lineWidth=21;c.stroke();
 c.setLineDash([7,8]);c.strokeStyle='#D6B57C';c.lineWidth=2;c.stroke();c.setLineDash([]);
 if(id==='recall'){
  building(c,85,429,46,'barracks',2,'P');
  for(let i=0;i<3;i++)marchingSoldier(c,254+i*23,418-i*3,'infantry','P',2.1,0,0,-1,i);
  c.beginPath();c.moveTo(273,364);c.bezierCurveTo(250,318,156,327,124,387);
  c.strokeStyle='#5F351C';c.lineWidth=11;c.stroke();c.strokeStyle='#FFD98C';c.lineWidth=6;c.stroke();
  c.fillStyle='#FFD98C';c.beginPath();c.moveTo(116,398);c.lineTo(121,367);c.lineTo(143,382);c.closePath();c.fill();
  text('出发城',85,483,17,cream);text('原路回援',278,460,17,cream);
 }else{
  c.fillStyle='#AA422840';c.beginPath();c.ellipse(188,421,71,39,-.15,0,Math.PI*2);c.fill();
  c.strokeStyle='#DC9660';c.lineWidth=2;c.setLineDash([5,5]);c.stroke();c.setLineDash([]);
  for(let i=0;i<3;i++)marchingSoldier(c,164+i*24,439-i*5,'infantry','E1',1.9,0,0,1,i);
  for(let i=0;i<2;i++){
   marchingSoldier(c,78+i*22,405,'infantry','P',1.7,0,0,1,i);
   marchingSoldier(c,272+i*22,471,'infantry','P',1.7,0,0,-1,i);
  }
  c.beginPath();c.arc(188,355,24,0,Math.PI*2);c.fillStyle='#872D20';c.fill();c.strokeStyle='#EFC283';c.stroke();
  c.lineWidth=4;c.strokeStyle='#FFE2A7';
  for(const y of [346,357]){c.beginPath();c.moveTo(177,y);c.lineTo(188,y+8);c.lineTo(199,y);c.stroke();}
  text('敌军减速',188,482,17,cream);
 }
 c.restore();
}
function scene(id:CardId,x:number,y:number,scale:number){
 c.save();c.translate(x,y);c.scale(scale,scale);c.translate(-187.5,-410);
 ground();
 if(id==='recall'||id==='ambush'){
  maneuver(id);
 }else if(id==='barrage'||id==='rampart'){
  drawStrategyIllustration(c,75,325,225,170,id);
 }else if(id==='feint'||id==='mobilize'){
  const camp={...sampleCamps.find(x=>x.type===(id==='feint'?'fort':'barracks'))!};
  camp.owner=id==='feint'?'E1':'P';camp.feintUntil=id==='feint'?FEINT.durationMs:0;camp.mobilizeUntil=id==='mobilize'?MOBILIZE.durationMs:0;camp.bonusBudget=fraction(MOBILIZE.budget);
  const pos={x:172,y:424};building(c,pos.x,pos.y,60,camp.type,2,camp.owner);
  if(id==='feint'){drawCampActivity(c,{x:pos.x+17,y:pos.y+6},camp,1650,1.4,false,false);text('敌方营地',170,333,12,gold);}
  else{drawCampActivity(c,pos,camp,1650,1.8,true,false);troops(146,480,3,1.05);text('己方营地',170,333,12,gold);}
 }else if(id==='supply'){
  const room=Math.min(2,SUPPLY_CAP['1.8'],BASE_CAPACITY[1]);
  building(c,203,409,58,'barracks',1,'P');troops(88,468,room,1.5);line(126,468,173,445,'#D5B476');
  text(`${BASE_CAPACITY[1]-room} / ${BASE_CAPACITY[1]}`,203,331,16,cream);text(`+${room}`,156,469,22,'#E5C383');
 }else if(id==='march'||id==='logistics'){
  const bonus=id==='march'?MARCH.multiplier:1+asNumber(passiveGain('logistics',1,CURRENT_RULES));
  for(let i=0;i<2;i++){
   const y=385+i*91;line(42,y+7,334,y+7,'#CAAF7C77');line(327,y+2,334,y+7,'#CAAF7C77');line(327,y+12,334,y+7,'#CAAF7C77');
   text(i===0?'普通行军':id==='march'?'使用急行':'首张神速',34,y-30,12,i===0?soft:cream,'left');
   const x=42+108*(i?bonus:1);troops(x-24,y,3,1.25);text(i===0?'×1':`×${bonus}`,322,y-30,15,gold,'right');
  }
 }else if(id==='stratagem'||id==='bulwark'||id==='spoils'){
  drawStrategyIllustration(c,96,320,183,145,id,false,false);
  text(`示例 ${MILESTONE.layers} 层 · ${PASSIVE_LABEL[id]} +${Number(passivePercent(id,MILESTONE.layers))}%`,187.5,488,17,gold);
 }else if(id==='farming'){
  building(c,121,414,43,'barracks',1,'P');building(c,257,414,43,'archery',1,'P');
  drawStrategyIllustration(c,153,423,70,63,'farming');text(firstPercent('farming'),121,340,23,gold);text(firstPercent('farming'),257,340,23,gold);text('自然产速',121,472,12,soft);text('自然产速',257,472,12,soft);
 }else if(id==='fortification'){
  building(c,99,417,43,'barracks',1,'P');building(c,277,417,43,'barracks',1,'P');
  const garrison=sampleCamps.find(camp=>camp.owner==='P')!.garrison;
  text('领取前',99,335,15,cream);text('首张扩军',277,335,15,cream);text(`${garrison} / ${BASE_CAPACITY[1]}`,99,473,22,cream);text(`${garrison} / ${firstCapacity}`,277,473,22,cream);text('→',187,400,27,gold);
 }
 c.restore();
}

 return {text,line,glow,ornament,seal,card,scene};
}
