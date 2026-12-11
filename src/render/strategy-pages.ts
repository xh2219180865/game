import {drawArt} from './assets.ts';
import {displayFont} from './typography.ts';
import {drawStrategyIllustration} from './strategy-illustration.ts';
import {drawOrderCard,drawOrderMount} from './order-card.ts';
import {building,marchingSoldier} from './art.ts';
import {drawCampActivity,drawCampOutworks} from './camp-life.ts';
import {createBattle} from '../core/battle.ts';
import {fraction} from '../core/fraction.ts';
import {CARDS} from '../core/progress.ts';
import type {CardId,ActiveCardId} from '../core/types.ts';

export const STRATEGY_CAPTIONS:Record<CardId,string>={recall:'鸣金止战，回师守城',ambush:'伏兵据道，迟滞敌军',barrage:'箭落敌阵，截断援势',rampart:'立木固守，护住城中兵',mobilize:'鸣鼓聚兵，短时加速增募',march:'疾行赴战，抢先抵达',supply:'召集乡勇，立即补充驻军',feint:'焚其粮秣，断其援势',farming:'积谷备战，持续增产',logistics:'兵行贵速，疾赴战场',fortification:'增筑营垒，扩充驻军'};
export const STRATEGY_DETAILS:Record<CardId,{target:string;stats:string[];note:string;sceneLabel:string}>={
 recall:{target:'军令 · 己方在途部队',stats:['原路返回','原速','冷却','24 秒'],note:'出发城失守或已在返程时不可用',sceneLabel:'鸣金回师'},
 ambush:{target:'军令 · 连接道路中段',stats:['敌军减速','45%','持续','8 秒'],note:'己军无影响；重复施放延长持续时间',sceneLabel:'据道设伏'},
 barrage:{target:'军令 · 须有邻城接应',stats:['守军伤害','最多 6','附近敌军','三队各 3'],note:'穿透减伤，合计最多 15 兵',sceneLabel:'邻城齐射'},
 rampart:{target:'军令 · 己城',stats:['驻军减伤','40%','持续','6 秒'],note:'乘算减伤最多 50%，火袭下木障为 25%',sceneLabel:'列木固守'},
 mobilize:{target:'军令 · 己城',stats:['持续增募','6 秒','额外额度','最多 24'],note:'每秒增募 4 兵，可达容量 120%',sceneLabel:'鸣鼓聚兵'},
 march:{target:'军令 · 下次出征',stats:['本队速度','最高×1.6','作用范围','本次出征'],note:'临时移速上限 64，不增伤害',sceneLabel:'倍道兼行'},
 supply:{target:'军令 · 己城',stats:['立即补兵','最多 10 兵','容量示例','48 → 50'],note:'满营不可施策',sceneLabel:'乡勇入营 · 此例补 2 兵'},
 feint:{target:'军令 · 敌城',stats:['停产','6 秒','城池能力','同时压制'],note:'断其兵源，不伤现有守军',sceneLabel:'焚粮断援'},
 farming:{target:'兵法 · 己方诸城',stats:['首张产速','+4%','生效方式','每局自动'],note:'满 3 层额外效果：夺城补 2 兵',sceneLabel:'首卷示例 · 屯田养兵'},
 logistics:{target:'兵法 · 新出征部队',stats:['首张速度','+3%','生效方式','每局自动'],note:'满 3 层额外效果：基础上限 52',sceneLabel:'首卷示例 · 兵贵神速'},
 fortification:{target:'兵法 · 己方诸城',stats:['首张容量','+4%','一级示例','50 → 52'],note:'不补兵、不减伤；满 3 层额外效果：门槛 −3',sceneLabel:'首卷示例 · 扩营不增兵'},
};

/** Shared painted cards and read-only effect scenes. No DOM, storage or live battle mutations. */
export function strategyPageArt(c:CanvasRenderingContext2D){
 const cream='#F1DFB9',gold='#C4A26A',soft='#AA987D';
 const sampleCamps=createBattle('L02',{id:'strategy-illustration',firstDragCompleted:true}).camps;
function text(t:string,x:number,y:number,size=16,col=cream,align:CanvasTextAlign='center'){
 c.font=`500 ${size}px ${displayFont()}`;c.fillStyle=col;c.textAlign=align;c.textBaseline='middle';c.fillText(t,x,y);
}
function line(x:number,y:number,x2:number,y2:number,col='#B18C5055') {c.strokeStyle=col;c.lineWidth=.7;c.beginPath();c.moveTo(x,y);c.lineTo(x2,y2);c.stroke();}
function glow(x:number,y:number,r:number,color='#C48D3638') {const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,color);g.addColorStop(1,'#AC772000');c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);}
function background(width:number,height:number,art:'order-archive'|'home'|'field-tent'='order-archive'){
 const W=width,H=height;
 c.fillStyle='#191611';c.fillRect(0,0,W,H);drawArt(c,art,0,0,W,H,'cover');c.fillStyle='rgba(16, 12, 8, 0.55)';c.fillRect(0,0,W,H);

}
function ornament(y:number,label:string){line(36,y,128,y);line(247,y,339,y);text(label,187.5,y,13,gold);}
function seal(label:string,x:number,y:number){c.save();c.translate(x,y);c.rotate(-.06);c.fillStyle='#873324';c.fillRect(-15,-15,30,30);c.strokeStyle='#CC9973';c.lineWidth=.7;c.strokeRect(-12,-12,24,24);text(label,0,0,18,'#EDD1AA');c.restore();}
function card(id:CardId,x:number,y:number,w:number,h:number,selected=false,angle=0,locked=false){
 c.save();c.translate(x+w/2,y+h/2);c.rotate(angle);x=-w/2;y=-h/2;
 c.shadowColor='#000B';c.shadowBlur=16;c.shadowOffsetY=10;
 // Same image, dark wood and brass frame as the actual battlefield card.
 if(CARDS[id].kind==='active')drawOrderCard(c,x,y,w,h,id as ActiveCardId,false,false,true,0,true);
 else {drawOrderMount(c,x,y,w,h,false);c.shadowColor='transparent';c.fillStyle='#302319EF';c.fillRect(x+4,y+4,w-8,h-10);c.strokeStyle='#96734435';c.lineWidth=.7;for(let i=0;i<6;i++){c.beginPath();c.moveTo(x+6,y+8+i*(h-16)/6);c.lineTo(x+w-6,y+9+i*(h-16)/6);c.stroke();}drawStrategyIllustration(c,x+5,y+32,w-10,h-42,id,false);c.strokeStyle='#B1945B';c.strokeRect(x+3,y+3,w-6,h-6);}
 c.shadowColor='transparent';
 if(locked){c.fillStyle='#1C171380';c.fillRect(x+4,y+4,w-8,h-8);}
 c.fillStyle='#30261DD9';c.fillRect(x+7,y+7,w-14,h<130?20:30);
 text(w<90?CARDS[id].short:CARDS[id].name,0,y+(h<130?17:23),w<90?14:w<135?15:20,locked?soft:cream);
 if(selected){c.strokeStyle='#E5C27F';c.lineWidth=1.4;c.strokeRect(x+3,y+3,w-6,h-6);line(x+13,y+h-7,x+w-13,y+h-7,'#E0AE5B');}
 if(locked)seal('封',x+w-17,y+h-18);
 c.restore();
}
function ground(){
 c.save();c.translate(187,424);c.scale(1,.72);
 const g=c.createRadialGradient(0,0,20,0,0,180);g.addColorStop(0,'#9D895956');g.addColorStop(.6,'#806C3F30');g.addColorStop(1,'#806C3F00');c.fillStyle=g;c.fillRect(-180,-180,360,360);c.restore();
}
function troops(x:number,y:number,n:number,scale=1){for(let i=0;i<n;i++)marchingSoldier(c,x+(i%3)*12,y+Math.floor(i/3)*12,'infantry','P',scale,0,0,1,i%6);}
function scene(id:CardId){
 ground();
 if(id==='barrage'||id==='rampart'){
  drawStrategyIllustration(c,75,325,225,170,id);
 }else if(id==='feint'||id==='mobilize'){
  const camp={...sampleCamps.find(x=>x.type===(id==='feint'?'fort':'barracks'))!};
  camp.owner=id==='feint'?'E1':'P';camp.feintUntil=id==='feint'?6000:0;camp.mobilizeUntil=id==='mobilize'?6000:0;camp.bonusBudget=fraction(8);
  const pos={x:172,y:424};drawCampOutworks(c,pos,camp,2.1);building(c,pos.x,pos.y,60,camp.type,2,camp.owner);
  if(id==='feint'){drawCampActivity(c,{x:pos.x+17,y:pos.y+6},camp,1650,1.4,false,false);text('敌方塔营',170,333,12,gold);}
  else{drawCampActivity(c,pos,camp,1650,1.8,true,false);troops(146,480,3,1.05);text('己方营地',170,333,12,gold);}
 }else if(id==='supply'){
  building(c,203,409,58,'barracks',1,'P');troops(88,468,2,1.5);line(126,468,173,445,'#D5B476');text('48 / 50',203,331,14,gold);text('+2',156,469,22,'#E5C383');
 }else if(id==='march'||id==='logistics'){
  const bonus=id==='march'?1.6:1.03;
  for(let i=0;i<2;i++){
   const y=385+i*91;line(42,y+7,334,y+7,'#CAAF7C77');line(327,y+2,334,y+7,'#CAAF7C77');line(327,y+12,334,y+7,'#CAAF7C77');
   text(i===0?'普通行军':id==='march'?'使用兼行':'首张神速',34,y-30,12,i===0?soft:cream,'left');
   const x=42+108*(i?bonus:1);troops(x-24,y,3,1.25);text(i===0?'×1':`×${bonus}`,322,y-30,15,gold,'right');
  }
 }else if(id==='farming'){
  building(c,121,414,43,'barracks',1,'P');building(c,257,414,43,'archery',1,'P');
  drawStrategyIllustration(c,153,423,70,63,'farming');text('+4%',121,340,23,gold);text('+4%',257,340,23,gold);text('自然产速',121,472,12,soft);text('自然产速',257,472,12,soft);
 }else{
  building(c,99,417,43,'barracks',1,'P');building(c,277,417,43,'barracks',1,'P');
  text('领取前',99,335,12,soft);text('首张扩营',277,335,12,soft);text('20 / 50',99,460,22,cream);text('20 / 52',277,460,22,cream);text('→',187,400,27,gold);
 }
 text(STRATEGY_DETAILS[id].sceneLabel,187.5,518,12,gold);
}

 return {text,line,glow,background,ornament,seal,card,scene};
}
