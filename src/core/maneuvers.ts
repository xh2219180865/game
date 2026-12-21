import type { Army, Battle, Camp, Faction, FactionId, MotionSegment, Point } from './types.ts';
import { FIRE_OIL } from './city-abilities.ts';
import { armyPosition, distance } from './geometry.ts';
import { roadId } from './topology.ts';
import { battleMap } from './maps.ts';
import { AMBUSH, RECALL, CAMP_RADIUS, VOLLEY_RANGE, VOLLEY_PREPARATION_MS, movementSpeed } from './config.ts';

export {roadId};
export function roadEndpoints(b:Battle,id:string):readonly [string,string]|undefined{return battleMap(b).roads.find(([a,z])=>roadId(a,z)===id);}
export function ambushRadius(length:number):number{return Math.min(24,Math.max(0,(length-2*CAMP_RADIUS)/4));}
export function recallReason(b:Battle,id:string,faction:FactionId):string|null{
 const a=b.armies.find(a=>a.id===id);
 if(!a||a.faction!==faction||a.remainingCount<=0||a.arrivalAtMs<=b.gameMs)return '请选择正在行军的己方部队';
 if(a.maneuver?.returning)return '该部队已经在返程';
 if(b.camps.find(c=>c.id===a.sourceId)?.owner!==faction)return '出发城已失守，无法收兵';
 return null;
}
export function defectionReason(b:Battle,id:string,faction:FactionId):string|null{
 const a=b.armies.find(a=>a.id===id);
 if(!a||a.faction===faction||a.remainingCount<=0||a.arrivalAtMs<=b.gameMs)return '请选择正在行军的敌方部队';
 return null;
}
/** Plan immutable, integer-time legs at road entry/exit and expiry boundaries. Replanned only on orders. */
export function planMovement(b:Battle,a:Army,start:Point,returning=false):void{
 const length=distance(a.from,a.to),ux=(a.to.x-a.from.x)/length,uy=(a.to.y-a.from.y)/length;
 const finish=length-CAMP_RADIUS,mid=length/2,r=ambushRadius(length),lo=mid-r,hi=mid+r;
 let pos=Math.max(CAMP_RADIUS,Math.min(finish,(start.x-a.from.x)*ux+(start.y-a.from.y)*uy)),clock=b.gameMs;
 const segments:MotionSegment[]=[],zones=(b.ambushes??[]).filter(z=>z.roadId===roadId(a.sourceId,a.targetId)&&z.faction!==a.faction&&z.untilMs>clock);
 const at=(v:number):Point=>({x:a.from.x+ux*v,y:a.from.y+uy*v});
 while(pos<finish-1e-9){
   const active=zones.some(z=>z.untilMs>clock),slowed=active&&pos>=lo-1e-9&&pos<hi-1e-9,oiled=(a.oilUntil??0)>clock,
     speed=a.speed*(oiled?(100-FIRE_OIL.slowPercent)/100:1)*(slowed?(100-AMBUSH.slowPercent)/100:1);
   const edge=active&&pos<lo-1e-9?lo:active&&pos<hi-1e-9?hi:finish;
   const expiry=zones.reduce((n,z)=>z.untilMs>clock?Math.min(n,z.untilMs):n,oiled?a.oilUntil!:Infinity);
   const travel=Math.max(1,Math.ceil((edge-pos)*1000/speed-1e-9)),end=Math.min(clock+travel,expiry);
   const next=end===clock+travel?edge:Math.min(edge,pos+(end-clock)*speed/1000);
   segments.push({atMs:clock,untilMs:end,from:at(pos),to:at(next)});clock=end;pos=next;
 }
 if(!segments.length){segments.push({atMs:clock,untilMs:clock+1,from:at(pos),to:at(finish)});clock++;}
 a.maneuver={homeId:a.maneuver?.homeId??a.sourceId,returning,segments};a.arrivalAtMs=clock;
 if(returning){delete a.charging;a.volleyState=null;a.volleyCheckAtMs=null;a.volleySkipReason=null;delete a.relayTargetId;}
 else if(a.volleyState==='pending'){
   const threshold=length-VOLLEY_RANGE;
   let due=clock;
   for(const leg of segments){const x=(leg.from.x-a.from.x)*ux+(leg.from.y-a.from.y)*uy,y=(leg.to.x-a.from.x)*ux+(leg.to.y-a.from.y)*uy;
     if(y>=threshold){due=x>=threshold?leg.atMs:leg.atMs+Math.ceil((threshold-x)/(y-x)*(leg.untilMs-leg.atMs));break;}}
   a.volleyCheckAtMs=Math.max(b.gameMs+1,a.departedAtMs+VOLLEY_PREPARATION_MS,due);
 }
}
export const recallSpeed=(speed:number)=>Math.min(RECALL.speedLimit,speed*RECALL.multiplier);
// A through column keeps the origin's troop type and departure phase on every road.
export function armyRoadSpeed(b:Battle,a:Army,actor:Faction,march:boolean):number{
 const returning=a.maneuver?.returning;
 const from=returning?a.targetId:a.sourceId,to=returning?a.sourceId:a.targetId;
 const origin=b.camps.find(c=>c.id===(a.route?.ids[0]??from))!;
 return movementSpeed({...b,gameMs:a.route?.startedAtMs??a.departedAtMs},origin,actor,march,to,from);
}
/** Recall reverses the road and clears charging. Its locked speed survives replans and saves.
 * Ordinary recalls cannot hit the speed cap, so the two departure modes remain distinct. */
export function recalledFromMarch(b:Battle,a:Army,home:Camp,actor:Faction):boolean{
 if(!a.maneuver?.returning||a.maneuver.homeId!==home.id)return false;
 return a.speed===recallSpeed(armyRoadSpeed(b,a,actor,true));
}
export function recallArmy(b:Battle,a:Army):void{
 const p=armyPosition(a,b.gameMs),home=a.sourceId;a.sourceId=a.targetId;a.targetId=home;
 const from=a.from;a.from=a.to;a.to=from;
 // Save the accelerated speed once. Ambush replans and reloads reuse it.
 a.speed=recallSpeed(a.speed);
 a.maneuver={homeId:home,returning:true,segments:[]};planMovement(b,a,p,true);
}
export function placeAmbush(b:Battle,id:string,faction:FactionId):void{
 const zones=b.ambushes??(b.ambushes=[]);const old=zones.find(z=>z.roadId===id&&z.faction===faction);
 if(old){
   if(old.untilMs<=b.gameMs)delete old.triggered;
   old.untilMs=Math.max(b.gameMs,old.untilMs)+AMBUSH.durationMs;
 }else zones.push({roadId:id,faction,untilMs:b.gameMs+AMBUSH.durationMs});
 for(const a of b.armies)if(a.faction!==faction&&roadId(a.sourceId,a.targetId)===id)planMovement(b,a,armyPosition(a,b.gameMs),!!a.maneuver?.returning);
}
/** Segment boundaries already include the exact time a column enters the slowed stretch. */
export function ambushEntry(a:Army):number{
 const legs=a.maneuver?.segments;
 if(!legs)return Infinity;
 const length=distance(a.from,a.to),r=ambushRadius(length);
 for(const leg of legs){
   const x=distance(a.from,leg.from);
   if(x>=length/2-r-1e-9&&x<length/2+r-1e-9)return leg.atMs;
 }
 return Infinity;
}
export function nextAmbush(b:Battle):number{
 let next=Infinity;
 for(const z of b.ambushes??[]){
   if(z.triggered||z.untilMs<=b.gameMs)continue;
   for(const a of b.armies){
     if(a.faction===z.faction||roadId(a.sourceId,a.targetId)!==z.roadId)continue;
     const entry=ambushEntry(a);
     if(entry>b.gameMs&&entry<z.untilMs)next=Math.min(next,entry);
   }
 }
 return next;
}
/** Save validation stays in core with the movement rules; old snapshots may not carry these fields. */
export function validManeuverState(b:Battle):boolean{
 if(b.maneuverVersion!==1||!b.mapId.startsWith('A')||!Array.isArray(b.ambushes))return false;
 if(b.ambushes.length>battleMap(b).roads.length*b.factions.length)return false;
 const keys=new Set<string>();for(const z of b.ambushes){if(!z||z.triggered!==undefined&&(z.triggered!==true||b.tuningVersion!==1)||!roadEndpoints(b,z.roadId)||!b.factions.some(f=>f.id===z.faction)||!Number.isSafeInteger(z.untilMs)||z.untilMs<0||keys.has(z.roadId+z.faction))return false;keys.add(z.roadId+z.faction);}
 for(const a of b.armies){const m=a.maneuver;
   if(a.oilUntil!==undefined&&(!m||!Number.isSafeInteger(a.oilUntil)||a.oilUntil<(a.route?.startedAtMs??a.departedAtMs)+FIRE_OIL.slowMs||a.oilUntil>b.gameMs+FIRE_OIL.slowMs))return false;
   if(!m)continue;
   if(!m||typeof m.returning!=='boolean'||!b.camps.some(c=>c.id===m.homeId)||m.homeId!==(m.returning?a.targetId:a.sourceId)||!Array.isArray(m.segments)||!m.segments.length||m.segments.length>20)return false;
   const length=distance(a.from,a.to),ux=(a.to.x-a.from.x)/length,uy=(a.to.y-a.from.y)/length;
   let last:MotionSegment|undefined;for(const s of m.segments){if(!s||!Number.isSafeInteger(s.atMs)||!Number.isSafeInteger(s.untilMs)||s.atMs<0||s.untilMs<=s.atMs||!s.from||!s.to||![s.from.x,s.from.y,s.to.x,s.to.y].every(Number.isFinite))return false;
     const x=(s.from.x-a.from.x)*ux+(s.from.y-a.from.y)*uy,y=(s.to.x-a.from.x)*ux+(s.to.y-a.from.y)*uy;
     if(x<CAMP_RADIUS-1e-6||y>length-CAMP_RADIUS+1e-6||y<x||Math.abs((s.from.x-a.from.x)*uy-(s.from.y-a.from.y)*ux)>1e-6||Math.abs((s.to.x-a.from.x)*uy-(s.to.y-a.from.y)*ux)>1e-6)return false;
     if(last&&(last.untilMs!==s.atMs||distance(last.to,s.from)>1e-6))return false;last=s;
   }
   const first=m.segments[0]!;
   const expected:Army={...a,maneuver:{...m,segments:[]}};planMovement({...b,gameMs:first.atMs},expected,first.from,m.returning);
   const planned=expected.maneuver!.segments;
   if(planned.length!==m.segments.length||planned.some((s,i)=>{const v=m.segments[i]!;return s.atMs!==v.atMs||s.untilMs!==v.untilMs||distance(s.from,v.from)>1e-6||distance(s.to,v.to)>1e-6;})||expected.arrivalAtMs!==a.arrivalAtMs||a.volleyState==='pending'&&expected.volleyCheckAtMs!==a.volleyCheckAtMs)return false;
   if(m.segments[0]!.atMs<a.departedAtMs||m.segments[0]!.atMs>b.gameMs||last!.untilMs!==a.arrivalAtMs||distance(last!.to,a.to)<CAMP_RADIUS-1e-6||Math.abs(distance(last!.to,a.to)-CAMP_RADIUS)>1e-6)return false;
 }
 return true;
}
