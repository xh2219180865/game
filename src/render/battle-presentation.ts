import { defenseMultiplier, drumBonus, weaponOf, weaponRange } from '../core/city-abilities.ts';
import { orderReady } from '../core/tactics.ts';
import { barrageVictims, battleStats, drillStep, factionOf, planDeparture } from '../core/battle.ts';
import { barrageLoss, chargeDamage, MOBILIZE, RAMPART, FEINT, SUPPLY_CAP, CAMP_CONFIG, CAMP_RADIUS, campCapacity, mobilizeCapacity, movementSpeed, volleyDamage } from '../core/config.ts';
import { ambushEntry, ambushRadius, roadId } from '../core/maneuvers.ts';
import { connected } from '../core/maps.ts';
import { asNumber } from '../core/fraction.ts';
import { distance, travelTime } from '../core/geometry.ts';
import type { ActiveCardId, Army, Battle, BattleEvent, BattleResult, Camp, Point } from '../core/types.ts';
import { VFX_LIMITS } from './vfx-budget.ts';

/** Public, current standings; never predicts unissued orders or a guaranteed win. */
export function standingSummary(b:Battle,scores=battleStats(b),rankOnly=false):string {
  const stats=scores.filter(s=>!factionOf(b,s.faction)?.eliminated);
  const player=stats.find(s=>s.faction==='P');
  if(!player)return '已无营地';
  const ahead=stats.filter(s=>s.camps>player.camps||s.camps===player.camps&&s.troops>player.troops).length;
  const tied=stats.some(s=>s.faction!=='P'&&s.camps===player.camps&&s.troops===player.troops);
  if(rankOnly)return `${tied?'并列':'暂列'}第 ${ahead+1} 名`;
  return `${player.camps}城 · ${tied?'并列':''}第${ahead+1}`;
}

export function incomingSummary(b:Battle,target:Camp) {
  let first:Army|undefined,reinforcement:Army|undefined,attacker:Army|undefined,teams=0,ownTroops=0;
  const earlier=(a:Army,z?:Army)=>!z||a.arrivalAtMs<z.arrivalAtMs||a.arrivalAtMs===z.arrivalAtMs&&a.id.localeCompare(z.id)<0;
  for(const a of b.armies){
    if(a.targetId!==target.id||a.remainingCount<=0||a.arrivalAtMs<b.gameMs||a.arrivalAtMs>(b.deadlineMs??Infinity)||factionOf(b,a.faction)?.eliminated)continue;
    teams++;
    if(earlier(a,first))first=a;
    if(a.faction==='P'){ownTroops+=a.remainingCount;continue;}
    if(a.faction===target.owner){
      if(earlier(a,reinforcement))reinforcement=a;
    }else if(earlier(a,attacker))attacker=a;
  }
  return first?{faction:first.faction,count:first.remainingCount,etaMs:first.arrivalAtMs-b.gameMs,teams,ownTroops,reinforcement,attacker}:null;
}

export function arrivalComparison(deltaMs:number):string {
  if(!deltaMs)return '预计同时抵达';
  const gap=Math.abs(deltaMs);
  return `预计我方${deltaMs>0?'早':'晚'}到 ${gap<100?gap+' 毫秒':(Math.round(gap/100)/10).toFixed(1)+' 秒'}`;
}

export function resultTitle(r:BattleResult):string {
  if(r.independentWinner==='P')return '大胜';
  if(r.reason==='eliminated'||r.stats.some(s=>s.faction==='P'&&s.camps===0))return '败北';
  if(r.playerRank===1)return '平局';
  return r.playerRank===2?'惜败':r.playerRank===3?'落败':'败北';
}

export function resultExplanation(r:BattleResult):string {
  if(r.reason==='eliminated')return '最后一城失守，在途部队已撤离。下次出征记得留兵守城。';
  if(r.reason==='last-camp')return '只剩一方持有营地，本局结束。';
  if(r.playerRank===1&&r.independentWinner===null)return '时间到，城数和总兵力都相同，并列第一。';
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
  conversion:string; chargeBonus:number|null; volleyDamage:number|null; towerIds:string[]; ambushed:boolean;
}
function segmentDistance(point:Point,start:Point,end:Point):number {
  const dx=end.x-start.x,dy=end.y-start.y,length=dx*dx+dy*dy;
  const t=length?Math.max(0,Math.min(1,((point.x-start.x)*dx+(point.y-start.y)*dy)/length)):0;
  return distance(point,{x:start.x+t*dx,y:start.y+t*dy});
}
export function dispatchPreview(b:Battle,source:Camp,target:Camp|null,march:boolean):DispatchPreview {
  const actor=factionOf(b,'P')!,sent=Math.floor(source.garrison/2),step=drillStep(b);
  const ordinary=movementSpeed(b,source,actor,false,target?.id),speed=march?movementSpeed(b,source,actor,true,target?.id):ordinary;
  let normalMs=target?travelTime(source,target,ordinary):0;
  let travelMs=march&&target?travelTime(source,target,speed):normalMs;
  const reason=b.status!=='running'||actor.eliminated?'当前不能派兵':source.owner!=='P'?'源营已易主':sent<1?'至少需要 2 兵':
    !target?'移到目标营地，松手派兵':source.id===target.id?'拖回源营，松手取消':
    step==='feint'?'先用火烧连营压制敌城':
    step==='march'&&!march?'先点急行强袭，再拖兵出征':
    step==='watch'?'急行部队已出发':
    b.mapId==='L01'&&b.awaitingFirstDispatch&&(source.id!=='L01-P1'||target.id!=='L01-N1')?'请先拖到提示的营地':
    !connected(b,source.id,target.id)?'道路不相连，请先到相邻城池':
    march&&!orderReady(b,actor,'march')?'急行未上阵或正在冷却':march&&travelMs>=normalMs?'这条路线无法再加速，松手取消':'';
  // March eligibility uses base travel time. The actual route may cross a slowing zone.
  let ambushed=false;
  if(!reason&&target&&b.ambushes?.length){
    const visible={...b,ambushes:b.ambushes.filter(z=>z.faction===actor.id||z.triggered)};
    const army=planDeparture(visible,source,target,actor,sent,speed,travelMs,march);
    if(army.maneuver){
      travelMs=army.arrivalAtMs-b.gameMs;
      normalMs=march?planDeparture(visible,source,target,actor,sent,ordinary,normalMs,false).arrivalAtMs-b.gameMs:travelMs;
      const entry=ambushEntry(army);
      ambushed=visible.ambushes.some(z=>z.faction!==actor.id&&z.roadId===roadId(source.id,target.id)&&z.untilMs>entry);
    }
  }
  let towerIds:string[]=[];
  if(target&&source.id!==target.id&&connected(b,source.id,target.id)){
    const d=distance(source,target),dx=(target.x-source.x)/d,dy=(target.y-source.y)/d;
    const from={x:source.x+dx*CAMP_RADIUS,y:source.y+dy*CAMP_RADIUS},to={x:target.x-dx*CAMP_RADIUS,y:target.y-dy*CAMP_RADIUS};
    towerIds=b.camps.filter(c=>{
      const kind=weaponOf(b,c);
      if(!kind||!c.owner||c.owner==='P'||c.feintUntil>=b.gameMs+travelMs)return false;
      return segmentDistance(c,from,to)<=weaponRange(kind);
    }).map(c=>c.id);
  }
  const chargeBonus=!reason&&march&&b.tuningVersion===1&&target?.owner&&target.owner!=='P'
    ?chargeDamage(sent,sent,drumBonus(source.ability==='drum'&&source.feintUntil<=b.gameMs?sent:0)):null;
  return {valid:!reason,reason,sent,retained:source.garrison-sent,normalMs,travelMs,towerIds,chargeBonus,ambushed,
    conversion:target?`${CAMP_CONFIG[source.type].troopName} → ${CAMP_CONFIG[target.type].troopName}（${target.owner==='P'?'到达后':'占领后'}）`:'',
    volleyDamage:source.type==='archery'?volleyDamage(sent,actor):null};
}
export function cardTargetPreview(b:Battle,id:Exclude<ActiveCardId,'march'>,target:Camp):{valid:boolean;message:string} {
  if(id==='recall'||id==='ambush')return {valid:false,message:id==='recall'?'请选择己方在途部队':'请选择道路'};
  const actor=factionOf(b,'P')!,room=campCapacity(target,actor)-target.garrison;
  if(b.status!=='running'||actor.eliminated)return {valid:false,message:'当前不能施策'};
  if(!orderReady(b,actor,id))return {valid:false,message:'策略不可用，不消耗'};
  if(id==='barrage'){
    const support=b.camps.some(c=>c.owner==='P'&&c.garrison>0&&c.feintUntil<=b.gameMs&&connected(b,c.id,target.id));
    if(!target.owner||target.owner==='P')return {valid:false,message:'请选择敌方营地'};
    if(!support)return {valid:false,message:'相邻己城须有驻军且未受压制'};
    const victims=barrageVictims(b,target,actor.id);
    if(!target.garrison&&!victims.length)return {valid:false,message:'此处没有可打击的敌军'};
    const splash=victims.length?`，附近 ${victims.length} 队共 −${victims.reduce((total,v)=>total+v.loss,0)}`:'';
    return {valid:true,message:`箭雨穿透 · 守军 −${barrageLoss(b,target.garrison)}${splash}`};
  }
  if(id==='rampart')return target.owner==='P'&&target.feintUntil<=b.gameMs&&(target.rampartUntil??0)<=b.gameMs?{valid:true,message:`铁壁 ${RAMPART.durationMs/1000} 秒 · 有驻军时合计减伤 ${(10000-defenseMultiplier(b,target,true,Math.max(1,target.garrison)))/100}%`}:{valid:false,message:target.owner!=='P'?'请选择己方城池':target.feintUntil>b.gameMs?'受到火攻时，无法施放铁壁':'铁壁仍在生效'};
  if(id==='feint')return target.owner&&target.owner!=='P'
    ?{valid:true,message:`停产 ${Math.max(0,(target.feintUntil-b.gameMs)/1000).toFixed(1)} → ${(Math.max(0,target.feintUntil-b.gameMs)/1000+FEINT.durationMs/1000).toFixed(1)} 秒，每秒损失 ${FEINT.burnPerSecond} 兵并压制城防`}
    :{valid:false,message:'请选择敌方营地，不消耗'};
  if(target.owner!=='P')return {valid:false,message:'请选择己方营地，不消耗'};
  if((id==='mobilize'?mobilizeCapacity(campCapacity(target,actor))-target.garrison:room)<=0)return {valid:false,message:'此营已满，不消耗；移出取消'};
  if(id==='supply'){const added=Math.min(SUPPLY_CAP,room);return {valid:true,message:`松手补 ${added} 兵：${target.garrison} → ${target.garrison+added}/${campCapacity(target,actor)}`};}
  if(target.feintUntil>b.gameMs)return {valid:false,message:'停产中不能征兵，不消耗'};
  const rule=MOBILIZE;
  return {valid:true,message:`征兵 ${Math.max(0,(target.mobilizeUntil-b.gameMs)/1000).toFixed(1)} → ${(Math.max(0,target.mobilizeUntil-b.gameMs)/1000+rule.durationMs/1000).toFixed(1)} 秒，额度 ${asNumber(target.bonusBudget).toFixed(1)} → ${(asNumber(target.bonusBudget)+rule.budget).toFixed(1)}`};
}
export function isMarching(b:Battle,a:Army):boolean {
  if(a.maneuver?.returning)return false;
  if(a.charging)return true;
  const source=b.camps.find(c=>c.id===a.sourceId),f=factionOf(b,a.faction);
  return !!source&&!!f&&a.speed>movementSpeed(b,source,f,false,a.targetId)+1e-8;
}
/** Legs split at entry, exit and expiry. A one-millisecond leg has no reliable measured speed. */
export function slowedOnRoad(a:Army,b:Battle):boolean {
  if(!a.maneuver||!b.ambushes?.length)return false;
  const leg=a.maneuver.segments.find(s=>s.atMs<=b.gameMs&&b.gameMs<s.untilMs);
  if(!leg)return false;
  const length=distance(a.from,a.to),offset=distance(a.from,leg.from)-length/2+1e-9,r=ambushRadius(length);
  if(offset< -r||offset>=r)return false;
  const id=roadId(a.sourceId,a.targetId);
  return b.ambushes.some(z=>z.roadId===id&&z.faction!==a.faction&&z.untilMs>b.gameMs);
}

export function chargeImpact(e:BattleEvent):boolean {
  return e.type==='arrival'&&e.reason==='enemy'&&Number.isSafeInteger(e.chargeBonus)&&e.chargeBonus!>0;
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
  if(e.type==='upgrade')return 2; // Ground wave and brief building highlight.
  if(e.type==='volley')return 5;
  if(e.type==='card'&&(e.reason==='barrage'||e.reason==='rampart'))return 7;
  // Chips, embers and sparks already have their own slots in the impact pool.
  if(e.type==='tower-shot'&&e.ability)return e.ability==='fire'?2:3;
  return e.type==='capture'?11:e.type==='arrival'&&e.reason==='enemy'?8:e.type==='dispatch'?2:e.type==='card'?3:1;
}
/** One accent per destination and one projectile per firing city. */
export function selectBattleAccents(events:BattleEvent[],budget:number=VFX_LIMITS.field):Set<number>{
  const priority=(e:BattleEvent)=>e.type==='capture'?10:chargeImpact(e)?9.5:e.type==='arrival'?9:e.type==='upgrade'?8:e.type==='card'?6:e.type==='volley'||e.type==='tower-shot'?5:e.type==='dispatch'?4:0;
  const selected=new Map<string,BattleEvent>();
  for(const e of events){
    if(e.splash)continue;
    const key=e.type==='dispatch'?e.sourceId:e.type==='tower-shot'&&e.sourceId?`shot:${e.sourceId}`:e.targetId;
    if(!key||!priority(e))continue;const old=selected.get(key);
    if(!old||priority(e)>priority(old)||priority(e)===priority(old)&&e.id>old.id)selected.set(key,e);
  }
  const result=new Set<number>();let cost=0;
  for(const e of [...selected.values()].sort((a,b)=>priority(b)-priority(a)||b.id-a.id)){
    const next=battleAccentCost(e);if(cost+next>Math.min(budget,VFX_LIMITS.field))continue;cost+=next;result.add(e.id);
  }
  return result;
}
const overlaps=(a:Rect,b:Rect):boolean=>a.x<b.x+b.w+3&&a.x+a.w+3>b.x&&a.y<b.y+b.h+3&&a.y+a.h+3>b.y;
interface ArmyLabel {id:string;point:Point;width:number;routeIndex:number}
interface LabelFrame {gameMs:number;reduced:boolean;compact:boolean;pixelRatio:number}
interface ArmyLabelOffset {above?:string;lift:number}
const PENNANT_HEIGHT=24,ROW_GAP=20; // The cloth has a 3px inset on each edge.
const ENTER_GAP=4,RELEASE_GAP=12,STAGGER_MS=160;

/** Only two nearby columns on the same road may stagger. Never search around scenery or soldiers. */
export class StableArmyLabels {
  private offsets=new Map<string,ArmyLabelOffset>();
  private lastMs=0;
  reset():void {this.offsets.clear();this.lastMs=0;}
  layout(items:ArmyLabel[],bounds:Rect,frame:LabelFrame):Map<string,Rect> {
    const placed=new Map<string,Rect>(),right=bounds.x+bounds.w,bottom=bounds.y+bounds.h;
    if(![bounds.x,bounds.y,right,bottom].every(Number.isFinite)||bounds.h<PENNANT_HEIGHT||bounds.w<=0){
      this.reset();return placed;
    }
    const visible=items.filter(({point:p,width})=>Number.isFinite(width)&&width>0&&width<=bounds.w&&
      p.x>=bounds.x&&p.x<=right&&p.y>=bounds.y&&p.y<=bottom);
    const next=new Map<string,ArmyLabelOffset>();
    for(const item of visible)next.set(item.id,{lift:0});
    // Route indices are undirected, including when recall reverses the endpoints.
    for(let i=0;i<visible.length;i++){
      const a=visible[i]!,offsetA=next.get(a.id)!;
      if(a.routeIndex<0)continue;
      for(let j=0;j<i;j++){
        const b=visible[j]!;
        if(a.routeIndex!==b.routeIndex)continue;
        const offsetB=next.get(b.id)!;
        if(offsetB.above!==undefined)continue;
        const keepA=this.offsets.get(a.id)?.above===b.id,keepB=this.offsets.get(b.id)?.above===a.id;
        // Enter near contact, release with 8px extra clearance. Keep the same side through a crossing.
        const clearance=Math.max(Math.abs(a.point.x-b.point.x)-(a.width+b.width)/2,Math.abs(a.point.y-b.point.y)-ROW_GAP);
        if(clearance>=(keepA||keepB?RELEASE_GAP:ENTER_GAP))continue;
        const raiseA=keepA||(!keepB&&(a.point.y<b.point.y||a.point.y===b.point.y&&a.id>b.id));
        const upper=raiseA?offsetA:offsetB;
        upper.above=raiseA?b.id:a.id;
        // Reduced motion follows actual proximity with no timed animation or sudden row change.
        upper.lift=frame.reduced?Math.min(ROW_GAP,Math.max(0,ENTER_GAP-clearance)*2):ROW_GAP;
        if(raiseA)break;
      }
    }
    const step=Math.max(0,frame.gameMs-this.lastMs)*ROW_GAP/STAGGER_MS;
    const centreHeight=frame.compact?39:48;
    this.lastMs=frame.gameMs;
    const occupied:Rect[]=[];
    for(const {id,point:p,width} of visible){
      const offset=next.get(id)!,previous=this.offsets.get(id);
      if(previous&&!frame.reduced)offset.lift=previous.lift+Math.max(-step,Math.min(step,offset.lift-previous.lift));
      const y=p.y-centreHeight-PENNANT_HEIGHT/2-Math.round(offset.lift*frame.pixelRatio)/frame.pixelRatio;
      const rect={x:Math.max(bounds.x,Math.min(right-width,p.x-width/2)),
        y:Math.max(bounds.y,Math.min(bottom-PENNANT_HEIGHT,y)),w:width,h:PENNANT_HEIGHT};
      // Under heavy load keep the existing omission policy, never move a count across the board.
      if(items.length>40){
        if(occupied.some(other=>overlaps(rect,other)))continue;
        occupied.push(rect);
      }
      placed.set(id,rect);
    }
    this.offsets=next;
    return placed;
  }
}
export interface FieldObstacle extends Rect {buildingId?:string}

/** Keep the gradual two-army stagger. At a busy crossing, unstack additional
 * banners in the nearest free row without covering the active city or finger. */
export function separateMarchCounts(labels:Map<string,Rect>,bounds:Rect,protectedAreas:Rect[]):void{
  if(labels.size<3&&!protectedAreas.length)return;
  const placed:Rect[]=[];
  const collides=(a:Rect,b:Rect)=>a.x<b.x+b.w+2&&a.x+a.w+2>b.x&&a.y<b.y+b.h-5&&a.y+a.h-5>b.y;
  // Only the row pinned against the standings needs priority. Preserve formation order below it.
  const priority=(r:Rect)=>Math.min(r.y,bounds.y+ROW_GAP);
  for(const r of [...labels.values()].sort((a,b)=>priority(a)-priority(b))){
    const blocked=(candidate:Rect)=>protectedAreas.some(o=>overlaps(candidate,o))||placed.some(o=>collides(candidate,o));
    if(blocked(r)){
      // At the edge of a short board a row can be boxed in by city counts.
      const candidate={...r};
      search:for(const dx of [0,16,-16,32,-32])for(const dy of [0,-ROW_GAP,ROW_GAP,-2*ROW_GAP,2*ROW_GAP]){
        candidate.x=r.x+dx;candidate.y=r.y+dy;
        if(candidate.x<bounds.x||candidate.x+r.w>bounds.x+bounds.w||
          candidate.y<bounds.y||candidate.y+r.h>bounds.y+bounds.h||blocked(candidate))continue;
        r.x=candidate.x;r.y=candidate.y;break search;
      }
    }
    placed.push(r);
  }
}

/** Reserve the whole rise above the roof before placing combat captions or losses. */
export function placeUpgradeCost(campId:string,x:number,roof:number,width:number,bounds:Rect,obstacles:FieldObstacle[]):Rect|undefined{
  if(!Number.isFinite(x)||!Number.isFinite(roof)||!Number.isFinite(width)||width<=0||width>bounds.w)return;
  // On crowded maps the upper storey of this city can back the price. Counts always win.
  for(const [dx,dy] of [[0,-34],[width+4,-34],[-width-4,-34],[0,-14],[0,6],[width+12,-10],[-width-12,-10]] as const){
    const r={x:Math.max(bounds.x,Math.min(bounds.x+bounds.w-width,x+dx-width/2)),y:Math.max(bounds.y,roof+dy),w:width,h:28};
    if(r.y+r.h<=bounds.y+bounds.h&&!obstacles.some(o=>o.buildingId!==campId&&overlaps(r,o)))return r;
  }
}

/** Important armies are passed first. Omitted labels never imply merged forces. */
export function placeArmyLabels(items:{id:string;point:Point;width:number;below?:number}[],bounds:Rect,obstacles:Rect[],searchBoard=false):Map<string,Rect> {
  const placed=new Map<string,Rect>(),occupied=[...obstacles,...items.map(i=>({x:i.point.x-10,y:i.point.y-22,w:20,h:32}))];
  const boardSlots=new Map<number,Rect[]>();
  for(const item of items){
    if(item.width>bounds.w)continue;
    // Camp receipts can share the roof line without competing with the approaching army's badge.
    const candidates=searchBoard?[[-item.width/2,-69],[14,-69],[-item.width-14,-69]]:[];
    if(item.below!==undefined){
      const x=-item.width/2,y=item.below-item.point.y;
      candidates.unshift([x,y],[x-10,y],[x+10,y]);
    }
    candidates.push(...[[14,-12],[-item.width-14,-12],[42,-12],[-item.width-42,-12],[8,-50],[8,26],[-item.width-8,26],[-item.width-8,-50],[8,54],[-item.width-8,54],[8,-62],[-item.width-8,-62]]);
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
