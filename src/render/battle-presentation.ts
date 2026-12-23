import { defenseMultiplier, drumBonus, weaponOf, weaponRange } from '../core/city-abilities.ts';
import { orderReady } from '../core/tactics.ts';
import { CARDS } from '../core/progress.ts';
import { barrageVictims, factionOf, reinforcementPlan } from '../core/battle.ts';
import { barrageLoss, chargeDamage, MOBILIZE, RAMPART, FEINT, SURRENDER, CAMP_CONFIG, CAMP_RADIUS, campCapacity, movementSpeed, volleyDamage } from '../core/config.ts';
import { dispatchRoute, passesThrough } from '../core/dispatch.ts';
import { ambushRadius, roadId } from '../core/maneuvers.ts';
import { connected } from '../core/maps.ts';
import { asNumber } from '../core/fraction.ts';
import { distance } from '../core/geometry.ts';
import type { ActiveCardId, Army, Battle, BattleEvent, Camp, Point } from '../core/types.ts';
import { VFX_LIMITS } from './vfx-budget.ts';

export function incomingSummary(b:Battle,target:Camp) {
  let first:Army|undefined,reinforcement:Army|undefined,attacker:Army|undefined,teams=0,ownTroops=0;
  const earlier=(a:Army,z?:Army)=>!z||a.arrivalAtMs<z.arrivalAtMs||a.arrivalAtMs===z.arrivalAtMs&&a.id.localeCompare(z.id)<0;
  for(const a of b.armies){
    if(a.targetId!==target.id||a.remainingCount<=0||a.arrivalAtMs<b.gameMs||factionOf(b,a.faction)?.eliminated)continue;
    if(passesThrough(a,target))continue;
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

export interface DispatchPreview {
  stops:Camp[]; valid:boolean; reason:string; sent:number; retained:number; normalMs:number; travelMs:number;
  conversion:string; chargeBonus:number|null; volleyDamage:number|null; towerIds:string[]; ambushed:boolean;
}
function segmentDistance(point:Point,start:Point,end:Point):number {
  const dx=end.x-start.x,dy=end.y-start.y,length=dx*dx+dy*dy;
  const t=length?Math.max(0,Math.min(1,((point.x-start.x)*dx+(point.y-start.y)*dy)/length)):0;
  return distance(point,{x:start.x+t*dx,y:start.y+t*dy});
}
export function dispatchPreview(b:Battle,source:Camp,target:Camp|null,march:boolean,directOnly=false,viaId?:string):DispatchPreview {
  const actor=factionOf(b,'P')!,sent=Math.floor(source.garrison/2);
  const route=target?dispatchRoute(b,source,target,actor,march,directOnly,viaId):null;
  const stops=route?.stops??[],travelMs=route?.travelMs??0,normalMs=route?.normalMs??0;
  const reason=b.status!=='running'||actor.eliminated?'当前不可出兵':source.owner!=='P'?'出发城已失守':sent<1?'至少需 2 兵':
    !target?'拖至目标城出兵':source.id===target.id?'松手取消':!route?'未通路':
    march&&!orderReady(b,actor,'march')?CARDS.march.name+'冷却中':march&&!route.canMarch?'已满速':'';
  const ambushed=!!route?.ambushed,towerIds:string[]=[];
  for(let i=1;i<stops.length;i++){
    const start=stops[i-1]!,end=stops[i]!;
    const d=distance(start,end),dx=(end.x-start.x)/d,dy=(end.y-start.y)/d;
    const from={x:start.x+dx*CAMP_RADIUS,y:start.y+dy*CAMP_RADIUS},to={x:end.x-dx*CAMP_RADIUS,y:end.y-dy*CAMP_RADIUS};
    for(const c of b.camps){
      const kind=weaponOf(b,c);
      if(!kind||!c.owner||c.owner==='P'||c.feintUntil>=b.gameMs+travelMs||towerIds.includes(c.id))continue;
      if(segmentDistance(c,from,to)<=weaponRange(kind))towerIds.push(c.id);
    }
  }
  const chargeBonus=!reason&&march&&b.tuningVersion===1&&target?.owner&&target.owner!=='P'
    ?chargeDamage(sent,sent,drumBonus(source.ability==='drum'&&source.feintUntil<=b.gameMs?sent:0)):null;
  return {stops,valid:!reason,reason,sent,retained:source.garrison-sent,normalMs,travelMs,towerIds,chargeBonus,ambushed,
    conversion:target?`${CAMP_CONFIG[source.type].troopName} → ${CAMP_CONFIG[target.type].troopName}（${target.owner==='P'?'到达后':'占领后'}）`:'',
    volleyDamage:source.type==='archery'?volleyDamage(sent,actor):null};
}
export function cardTargetPreview(b:Battle,id:Exclude<ActiveCardId,'march'>,target:Camp):{valid:boolean;message:string} {
  if(id==='recall'||id==='ambush'||id==='defection')return {valid:false,message:id==='recall'?'选己方在途军':id==='defection'?'选敌方在途军':'选道路'};
  const actor=factionOf(b,'P')!;
  if(b.status!=='running'||actor.eliminated)return {valid:false,message:'当前不可用'};
  if(!orderReady(b,actor,id))return {valid:false,message:'冷却中'};
  if(id==='barrage'){
    const support=b.camps.some(c=>c.owner==='P'&&c.garrison>0&&c.feintUntil<=b.gameMs&&connected(b,c.id,target.id));
    if(!target.owner||target.owner==='P')return {valid:false,message:'选敌城'};
    if(!support)return {valid:false,message:'邻城无兵'};
    const victims=barrageVictims(b,target,actor.id);
    if(!target.garrison&&!victims.length)return {valid:false,message:'无目标敌军'};
    const splash=victims.length?`，溅射 −${victims.reduce((total,v)=>total+v.loss,0)}`:'';
    return {valid:true,message:`守军 −${barrageLoss(b,target.garrison)}${splash}`};
  }
  if(id==='surrender'){
    if(!target.owner||target.owner==='P')return {valid:false,message:'选敌城'};
    if((target.surrenderUntil??0)>b.gameMs&&target.surrenderFaction==='P')return {valid:false,message:'已挂招降'};
    return {valid:true,message:`招降 ${SURRENDER.durationMs/1000}秒 · 破城收编 ${SURRENDER.percent}%`};
  }
  if(id==='breach'){
    if(!target.owner||target.owner==='P')return {valid:false,message:'选敌城'};
    if(target.tier<=1)return {valid:false,message:'仅限2或3级敌城'};
    const nextTier=target.tier===3?2:1;
    const newCap=campCapacity({...target,tier:nextTier},factionOf(b,target.owner),b);
    const dispersed=Math.max(0,target.garrison-newCap);
    return {valid:true,message:`降为 ${nextTier} 级${dispersed?` · 溃散 −${dispersed} 兵`:''}`};
  }
  if(id==='rampart')return target.owner==='P'&&target.feintUntil<=b.gameMs&&(target.rampartUntil??0)<=b.gameMs?{valid:true,message:`减伤 ${(10000-defenseMultiplier(b,target,true,Math.max(1,target.garrison)))/100}% · ${RAMPART.durationMs/1000}秒`}:{valid:false,message:target.owner!=='P'?'选己城':target.feintUntil>b.gameMs?'火攻压制中':'已生效'};
  if(id==='feint')return target.owner&&target.owner!=='P'
    ?{valid:true,message:`停产 ${(Math.max(0,target.feintUntil-b.gameMs)/1000+FEINT.durationMs/1000).toFixed(0)}秒 · 烧兵`}
    :{valid:false,message:'选敌城'};
  if(target.owner!=='P')return {valid:false,message:'选己城'};
  const {limit,added,extensionMs}=reinforcementPlan(b,actor,target,id);
  if(target.garrison>=limit)return {valid:false,message:'驻军已满'};
  if(id==='supply')return {valid:true,message:`+${added} 兵（${target.garrison+added}/${limit}）`};
  if(target.feintUntil>b.gameMs)return {valid:false,message:'停产中'};
  const rule=MOBILIZE,left=Math.max(0,target.mobilizeUntil-b.gameMs);
  return {valid:true,message:`增援 ${((left+rule.durationMs+extensionMs)/1000).toFixed(0)}秒 · +${(asNumber(target.bonusBudget)+rule.budget).toFixed(0)}兵${added?`（立+${added}）`:''}`};
}
export function isMarching(b:Battle,a:Army):boolean {
  if(a.maneuver?.returning)return false;
  if(a.charging)return true;
  if(a.route)return false;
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
  const collides=(a:Rect,b:Rect)=>a.x<b.x+b.w+2&&a.x+a.w+2>b.x&&a.y<b.y+b.h+1&&a.y+a.h+1>b.y;
  // Only the row pinned against the standings needs priority. Preserve formation order below it.
  const priority=(r:Rect)=>Math.min(r.y,bounds.y+ROW_GAP);
  for(const r of [...labels.values()].sort((a,b)=>priority(a)-priority(b))){
    const blocked=(candidate:Rect)=>protectedAreas.some(o=>overlaps(candidate,o))||placed.some(o=>collides(candidate,o));
    if(blocked(r)){
      // Prefer the smallest continuous edge-clearing shift so badges glide around city plaques instead of snapping.
      const xs=new Set<number>([r.x]),ys=new Set<number>([r.y]);
      const addEdges=(o:Rect,mx:number,my:number)=>{
        xs.add(o.x-r.w-mx);xs.add(o.x+o.w+mx);
        ys.add(o.y-r.h-my);ys.add(o.y+o.h+my);
      };
      for(const o of protectedAreas)if(overlaps(r,o))addEdges(o,3,3);
      for(const o of placed)if(collides(r,o))addEdges(o,2,1);
      let bestX=r.x,bestY=r.y,bestDist=Infinity;
      const test=(cx:number,cy:number)=>{
        if(cx<bounds.x||cx+r.w>bounds.x+bounds.w||cy<bounds.y||cy+r.h>bounds.y+bounds.h)return;
        const dist=(cx-r.x)**2+(cy-r.y)**2;
        if(dist>=bestDist)return;
        if(!blocked({x:cx,y:cy,w:r.w,h:r.h})){bestX=cx;bestY=cy;bestDist=dist;}
      };
      for(const cx of xs)for(const cy of ys)test(cx,cy);
      if(!Number.isFinite(bestDist)){
        // At the edge of a short board a row can be boxed in by city counts.
        for(const dx of [0,16,-16,32,-32,48,-48,60,-60])for(const dy of [0,-ROW_GAP,ROW_GAP,-2*ROW_GAP,2*ROW_GAP,-3*ROW_GAP,3*ROW_GAP]){
          test(r.x+dx,r.y+dy);
        }
      }
      if(Number.isFinite(bestDist)){r.x=bestX;r.y=bestY;}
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
      // Try the narrow gaps just beyond a city's unit badge before moving to a flank.
      if(searchBoard)for(const gap of [12,8,4])candidates.unshift([x,y+gap],[x-10,y+gap],[x+10,y+gap]);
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
