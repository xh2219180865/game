import { weaponOf, weaponRange } from '../core/city-abilities.ts';
import { orderReady } from '../core/tactics.ts';
import { battleStats, factionOf } from '../core/battle.ts';
import { CAMP_CONFIG, CAMP_RADIUS, campCapacity, mobilizeCapacity, movementSpeed } from '../core/config.ts';
import { connected } from '../core/maps.ts';
import { asNumber } from '../core/fraction.ts';
import { armyPosition, distance, travelTime } from '../core/geometry.ts';
import type { ActiveCardId, Army, Battle, BattleEvent, BattleResult, Camp, Point } from '../core/types.ts';

/** Public, current standings; never predicts unissued orders or a guaranteed win. */
export function standingSummary(b:Battle):string {
  const stats=battleStats(b).filter(s=>!factionOf(b,s.faction)?.eliminated);
  const player=stats.find(s=>s.faction==='P');
  if(!player)return '已无营地';
  const ahead=stats.filter(s=>s.camps>player.camps||s.camps===player.camps&&s.troops>player.troops).length;
  const tied=stats.some(s=>s.faction!=='P'&&s.camps===player.camps&&s.troops===player.troops);
  return `${player.camps}城 · ${tied?'并列':''}第${ahead+1}`;
}

export function incomingSummary(b:Battle,target:Camp):{faction:Army['faction'];count:number;etaMs:number;teams:number}|null {
  const incoming=b.armies.filter(a=>a.targetId===target.id&&a.remainingCount>0&&!factionOf(b,a.faction)?.eliminated)
    .sort((a,z)=>a.arrivalAtMs-z.arrivalAtMs||a.id.localeCompare(z.id));
  const first=incoming[0];
  return first?{faction:first.faction,count:first.remainingCount,etaMs:Math.max(0,first.arrivalAtMs-b.gameMs),teams:incoming.length}:null;
}

export function resultExplanation(r:BattleResult):string {
  if(r.reason==='eliminated')return '最后一城失守，在途部队随之撤离；出征时也要留意末城来敌。';
  if(r.reason==='last-camp')return '只剩一方持有营地，本局结束。';
  const duration=r.atMs===180000?'三分钟':'四分钟';
  const player=r.stats.find(s=>s.faction==='P');
  const leader=[...r.stats].filter(s=>s.rank!==null).sort((a,z)=>a.rank!-z.rank!)[0];
  if(player&&leader&&r.playerRank>1)return player.camps<leader.camps
    ?`${duration}截止：你有 ${player.camps} 城，领先方 ${leader.camps} 城；城数优先于兵力。`
    :`${duration}截止：城数相同，你有 ${player.troops} 兵，领先方 ${leader.troops} 兵；含有效在途兵力。`;
  return `${duration}截止：城数优先，同城数比较驻军与有效在途兵力。`;
}

export interface DispatchPreview {
  valid:boolean; reason:string; sent:number; retained:number; normalMs:number; travelMs:number;
  conversion:string; volleyDamage:number|null; towerIds:string[];
}
function segmentDistance(point:Point,start:Point,end:Point):number {
  const dx=end.x-start.x,dy=end.y-start.y,length=dx*dx+dy*dy;
  const t=length?Math.max(0,Math.min(1,((point.x-start.x)*dx+(point.y-start.y)*dy)/length)):0;
  return distance(point,{x:start.x+t*dx,y:start.y+t*dy});
}
export function dispatchPreview(b:Battle,source:Camp,target:Camp|null,march:boolean):DispatchPreview {
  const actor=factionOf(b,'P')!,sent=Math.floor(source.garrison/2);
  const normalMs=target?travelTime(source,target,movementSpeed(b,source,actor)):0;
  const travelMs=target?travelTime(source,target,movementSpeed(b,source,actor,march)):0;
  const reason=b.status!=='running'?'当前不能派兵':source.owner!=='P'?'源营已易主':sent<1?'至少需要 2 兵':
    !target?'移到目标营地，松手派兵':source.id===target.id?'拖回源营，松手取消':
    b.awaitingFirstDispatch&&(source.id!=='L01-P1'||target.id!=='L01-N1')?'请先拖到提示的营地':
    !connected(b,source.id,target.id)?'道路不相连，请先到相邻城池':
    march&&!orderReady(b,actor,'march')?'兼行未携带或不可用':march&&travelMs>=normalMs?'此路线无需加急，松手取消':'';
  let towerIds:string[]=[];
  if(target&&source.id!==target.id&&connected(b,source.id,target.id)){
    const d=distance(source,target),dx=(target.x-source.x)/d,dy=(target.y-source.y)/d;
    const from={x:source.x+dx*CAMP_RADIUS,y:source.y+dy*CAMP_RADIUS},to={x:target.x-dx*CAMP_RADIUS,y:target.y-dy*CAMP_RADIUS};
    towerIds=b.camps.filter(c=>weaponOf(b,c)&&c.owner&&c.owner!=='P'&&segmentDistance(c,from,to)<=weaponRange(weaponOf(b,c)!)).map(c=>c.id);
  }
  return {valid:!reason,reason,sent,retained:source.garrison-sent,normalMs,travelMs,towerIds,
    conversion:target?`${CAMP_CONFIG[source.type].troopName} → ${CAMP_CONFIG[target.type].troopName}（${target.owner==='P'?'到达后':'占领后'}）`:'',
    volleyDamage:source.type==='archery'?Math.floor(sent*3/10):null};
}
export function cardTargetPreview(b:Battle,id:Exclude<ActiveCardId,'march'>,target:Camp):{valid:boolean;message:string} {
  if(id==='recall'||id==='ambush')return {valid:false,message:id==='recall'?'请选择己方在途部队':'请选择道路中段'};
  const actor=factionOf(b,'P')!,room=campCapacity(target,actor)-target.garrison;
  if(b.status!=='running'||actor.eliminated)return {valid:false,message:'当前不能施策'};
  if(!orderReady(b,actor,id))return {valid:false,message:'策略不可用，不消耗'};
  if(id==='barrage'){
    if(b.ruleRevision!=='1.8')return {valid:false,message:'本局不支持此策略'};
    const support=b.camps.some(c=>c.owner==='P'&&c.garrison>0&&c.feintUntil<=b.gameMs&&connected(b,c.id,target.id));
    if(target.owner&&target.owner!=='P'&&support&&target.garrison===0&&!b.armies.some(a=>a.faction!=='P'&&a.remainingCount>0&&distance(armyPosition(a,b.gameMs),target)<=38))return {valid:false,message:'此处没有可打击的敌军'};
    return target.owner&&target.owner!=='P'&&support?{valid:true,message:'箭雨 · 敌营最多 −6，附近三队各 −3（穿透）'}:{valid:false,message:'选择有相邻己城接应的敌营'};
  }
  if(id==='rampart')return target.owner==='P'&&target.feintUntil<=b.gameMs&&(target.rampartUntil??0)<=b.gameMs?{valid:true,message:'坚壁 6 秒 · 本城驻军减伤 40%'}:{valid:false,message:'选择未受火袭、未在坚壁中的己城'};
  if(id==='feint')return target.owner&&target.owner!=='P'
    ?{valid:true,message:`停产 ${Math.max(0,(target.feintUntil-b.gameMs)/1000).toFixed(1)} → ${(Math.max(0,target.feintUntil-b.gameMs)/1000+((b.ruleRevision==='1.7'||b.ruleRevision==='1.8')?6:4)).toFixed(1)} 秒${b.ruleRevision==='1.8'?'，同时压制城池能力':target.type==='fort'?'，同时停射':''}`}
    :{valid:false,message:'请选择敌方营地，不消耗'};
  if(target.owner!=='P')return {valid:false,message:'请选择己方营地，不消耗'};
  if((id==='mobilize'&&b.ruleRevision==='1.8'?mobilizeCapacity(campCapacity(target,actor))-target.garrison:room)<=0)return {valid:false,message:'此营已满，不消耗；移出取消'};
  if(id==='supply'){const added=Math.min(b.ruleRevision==='1.8'?10:b.ruleRevision==='1.7'?12:6,room);return {valid:true,message:`松手补 ${added} 兵：${target.garrison} → ${target.garrison+added}/${campCapacity(target,actor)}`};}
  if(target.feintUntil>b.gameMs)return {valid:false,message:'停产中不能征兵，不消耗'};
  return {valid:true,message:`征兵 ${Math.max(0,(target.mobilizeUntil-b.gameMs)/1000).toFixed(1)} → ${(Math.max(0,target.mobilizeUntil-b.gameMs)/1000+6).toFixed(1)} 秒，额度 ${asNumber(target.bonusBudget).toFixed(1)} → ${(asNumber(target.bonusBudget)+(b.ruleRevision==='1.8'?24:b.ruleRevision==='1.7'?18:8)).toFixed(1)}`};
}
export function isMarching(b:Battle,a:Army):boolean {
  const source=b.camps.find(c=>c.id===a.sourceId),f=factionOf(b,a.faction);
  return !!source&&!!f&&a.speed>movementSpeed(b,source,f)+1e-8;
}
/** Presentation-only edge detection; loading an already threatened save is silent. */
export class LastCampAlerts {
  private matchId:string|null=null;
  private previous=new Set<string>();
  private lastAt=-Infinity;
  private until=0;
  private emphasizedCamp:string|null=null;
  update(b:Battle):{campId:string|null;fresh:boolean;emphasized:boolean}{
    const owned=b.camps.filter(c=>c.owner==='P'),largest=Math.max(0,...owned.map(c=>c.garrison));
    const threats=owned.filter(c=>{
      const incoming=b.armies.filter(a=>a.remainingCount>0&&a.faction!=='P'&&a.targetId===c.id&&!factionOf(b,a.faction)?.eliminated);
      if(owned.length===1)return incoming.length>0;
      if(c.tier<2&&c.garrison<largest)return false;
      return incoming.filter(a=>a.arrivalAtMs-b.gameMs<=5000).reduce((n,a)=>n+a.remainingCount,0)>=Math.max(15,Math.ceil(c.garrison*.6));
    });
    const ids=new Set(threats.map(c=>c.id)),newThreat=threats.find(c=>!this.previous.has(c.id));
    const campId=newThreat?.id??(ids.has(this.emphasizedCamp??'')?this.emphasizedCamp:threats[0]?.id??null);
    if(this.matchId!==b.id){this.matchId=b.id;this.previous=ids;this.lastAt=-Infinity;this.until=0;this.emphasizedCamp=null;return {campId,fresh:false,emphasized:false};}
    const fresh=b.status==='running'&&!!newThreat&&b.gameMs-this.lastAt>=3000;
    if(fresh){this.lastAt=b.gameMs;this.until=b.gameMs+1200;this.emphasizedCamp=campId;}
    this.previous=ids;
    return {campId,fresh,emphasized:campId!==null&&campId===this.emphasizedCamp&&b.gameMs<this.until};
  }
}
export interface Rect {x:number;y:number;w:number;h:number}
export function battleAccentCost(e:BattleEvent):number{
  if(e.type==='tower-shot'&&e.ability==='stone'||e.type==='card'&&(e.reason==='barrage'||e.reason==='rampart'))return 7;
  if(e.type==='tower-shot'&&e.ability==='fire')return 5;
  if(e.type==='tower-shot'&&e.ability==='tower')return 3;
  return e.type==='capture'?11:e.type==='arrival'&&e.reason==='enemy'?8:e.type==='dispatch'?2:['volley','card'].includes(e.type)?3:1;
}
/** One transient accent per destination; the limit is decorative, never a rule cap. */
export function selectBattleAccents(events:BattleEvent[]):Set<number>{
  const priority=(e:BattleEvent)=>e.type==='capture'?10:e.type==='arrival'?9:e.type==='upgrade'?8:e.type==='card'?6:e.type==='volley'||e.type==='tower-shot'?5:e.type==='dispatch'?4:0;
  const selected=new Map<string,BattleEvent>();
  for(const e of events){const key=e.type==='dispatch'?e.sourceId:e.targetId;if(!key||!priority(e))continue;const old=selected.get(key);
    if(!old||priority(e)>priority(old)||priority(e)===priority(old)&&e.id>old.id)selected.set(key,e);
  }
  const result=new Set<number>();let cost=0;
  for(const e of [...selected.values()].sort((a,b)=>priority(b)-priority(a)||b.id-a.id)){
    const next=battleAccentCost(e);if(cost+next>80)continue;cost+=next;result.add(e.id);
  }
  return result;
}
const overlaps=(a:Rect,b:Rect):boolean=>a.x<b.x+b.w+3&&a.x+a.w+3>b.x&&a.y<b.y+b.h+3&&a.y+a.h+3>b.y;
interface ArmyLabelOffset {x:number;y:number;anchor:0|0.5|1}
/** Keeps a label beside its own army. Hidden labels remain individually queryable. */
export class StableArmyLabels {
  private offsets=new Map<string,ArmyLabelOffset>();
  reset():void {this.offsets.clear();}
  layout(items:{id:string;point:Point;width:number}[],bounds:Rect,obstacles:Rect[]):Map<string,Rect> {
    const active=new Set(items.map(item=>item.id));
    for(const id of this.offsets.keys())if(!active.has(id))this.offsets.delete(id);
    const placed=new Map<string,Rect>(),occupied=[...obstacles,...items.map(item=>({x:item.point.x-10,y:item.point.y-22,w:20,h:32}))];
    const candidates:ArmyLabelOffset[]=[
      {x:14,y:-26,anchor:0},{x:-14,y:-26,anchor:1},
      {x:14,y:-38,anchor:0},{x:-14,y:-38,anchor:1},
      {x:14,y:0,anchor:0},{x:-14,y:0,anchor:1},
      {x:0,y:-50,anchor:0.5},{x:0,y:-62,anchor:0.5},{x:0,y:-74,anchor:0.5},
      {x:0,y:14,anchor:0.5},
      {x:14,y:14,anchor:0},{x:-14,y:14,anchor:1},
      {x:32,y:-26,anchor:0},{x:-32,y:-26,anchor:1},
      {x:32,y:-38,anchor:0},{x:-32,y:-38,anchor:1},
      {x:24,y:-50,anchor:0},{x:-24,y:-50,anchor:1},
      {x:24,y:-62,anchor:0},{x:-24,y:-62,anchor:1},
    ];
    const attempt=(item:typeof items[number],offset:ArmyLabelOffset):boolean=>{
      if(![item.point.x,item.point.y,item.width,bounds.x,bounds.y,bounds.w,bounds.h,bounds.x+bounds.w,bounds.y+bounds.h].every(Number.isFinite)||item.width<=0||item.width>bounds.w||bounds.h<24)return false;
      const r={x:Math.max(bounds.x,Math.min(bounds.x+bounds.w-item.width,item.point.x+offset.x-item.width*offset.anchor)),
        y:Math.max(bounds.y,Math.min(bounds.y+bounds.h-24,item.point.y+offset.y)),w:item.width,h:24};
      // Measure the gap to the visible figure, not its feet: a nearby overhead flag is still attached.
      const dx=Math.max(r.x-(item.point.x+10),0,item.point.x-10-r.x-r.w),
        dy=Math.max(r.y-(item.point.y+9),0,item.point.y-27-r.y-r.h);
      if(Math.hypot(dx,dy)>24||occupied.some(o=>overlaps(r,o)))return false;
      occupied.push(r);placed.set(item.id,r);
      // Anchor at the edge nearest the army, so digit growth does not swap sides.
      this.offsets.set(item.id,{x:r.x+item.width*offset.anchor-item.point.x,y:r.y-item.point.y,anchor:offset.anchor});
      return true;
    };
    // Reserve existing placements before new arrivals can take their positions.
    for(const item of items){const previous=this.offsets.get(item.id);if(previous)attempt(item,previous);}
    for(const item of items)if(!placed.has(item.id)){
      // Camp roofs can leave only a narrow strip between two avoidance boxes. Fit that local edge
      // instead of increasing the search radius or dropping an ordinary, uncrowded army count.
      const roofEdges=obstacles.filter(o=>item.point.x+item.width/2>o.x-3.5&&item.point.x-item.width/2<o.x+o.w+3.5)
        .map(o=>({x:0,y:o.y-27.5-item.point.y,anchor:0.5 as const}))
        .filter(o=>o.y<=-49&&o.y>=-75).sort((a,b)=>b.y-a.y);
      const sideEdges=items.length<=40?obstacles.flatMap(o=>[-38,-26,0,14].flatMap(y=>[
        {x:o.x-3.5-item.point.x,y,anchor:1 as const},
        {x:o.x+o.w+3.5-item.point.x,y,anchor:0 as const},
      ])):[];
      for(const candidate of [...candidates.slice(0,6),...roofEdges,...candidates.slice(6),...sideEdges])if(attempt(item,candidate))break;
      if(!placed.has(item.id)&&items.length<=40){
        // Floating plaques create narrow side/bottom pockets. Try exact obstacle corners,
        // retaining the same 24px attachment limit and every collision check.
        const corners=occupied.flatMap(o=>[o.y-27.5-item.point.y,o.y+o.h+3.5-item.point.y].flatMap(y=>[
          {x:o.x-3.5-item.point.x,y,anchor:1 as const},
          {x:o.x+o.w+3.5-item.point.x,y,anchor:0 as const},
          {x:0,y,anchor:.5 as const},
        ]));
        for(const corner of corners)if(attempt(item,corner))break;
      }
    }
    return placed;
  }
}
/** Important armies are passed first. Omitted labels never imply merged forces. */
export function placeArmyLabels(items:{id:string;point:Point;width:number}[],bounds:Rect,obstacles:Rect[],searchBoard=false):Map<string,Rect> {
  const placed=new Map<string,Rect>(),occupied=[...obstacles,...items.map(i=>({x:i.point.x-10,y:i.point.y-22,w:20,h:32}))];
  const boardSlots=new Map<number,Rect[]>();
  for(const item of items){
    if(item.width>bounds.w)continue;
    // Camp receipts can share the roof line without competing with the approaching army's badge.
    const candidates=searchBoard?[[-item.width/2,-69],[14,-69],[-item.width-14,-69]]:[];
    candidates.push(...[[14,-12],[-item.width-14,-12],[42,-12],[-item.width-42,-12],[8,-50],[8,26],[-item.width-8,26],[-item.width-8,-50],[8,54],[-item.width-8,54]]);
    for(const [dx,dy]of candidates){
      const r={x:Math.max(bounds.x,Math.min(bounds.x+bounds.w-item.width,item.point.x+dx!)),y:item.point.y+dy!,w:item.width,h:24};
      if(r.y<bounds.y||r.y+r.h>bounds.y+bounds.h||occupied.some(o=>overlaps(r,o)))continue;
      occupied.push(r);placed.set(item.id,r);break;
    }
    if(searchBoard&&!placed.has(item.id)){
      let slots=boardSlots.get(item.width);
      if(!slots){
        slots=[];
        for(let y=bounds.y;y+24<=bounds.y+bounds.h;y+=24)for(let x=bounds.x;x+item.width<=bounds.x+bounds.w;x+=24)slots.push({x,y,w:item.width,h:24});
      }
      // Occupied space only grows during this placement pass; rejected slots stay unavailable.
      slots=slots.filter(r=>!occupied.some(o=>overlaps(r,o)));boardSlots.set(item.width,slots);
      let nearest:Rect|undefined,best=Infinity;
      for(const r of slots){const d=(r.x+r.w/2-item.point.x)**2+(r.y+r.h/2-item.point.y)**2;if(d<best){best=d;nearest=r;}}
      if(nearest){occupied.push(nearest);placed.set(item.id,nearest);}
    }
  }
  return placed;
}
