import type { Army, Battle, Camp, Faction } from './types.ts';
import { CAMP_CONFIG, movementSpeed } from './config.ts';
import { armyPosition, travelTime, volleyOffset } from './geometry.ts';
import { battleMap, connected } from './maps.ts';
import { ambushEntry, planMovement, roadId } from './maneuvers.ts';

/** Detached until an order commits. Planning must never spend troops, IDs or cooldowns. */
export function planDeparture(b:Battle,source:Camp,target:Camp,actor:Faction,count:number,speed:number,duration:number,charging:boolean,origin=source,oilUntil?:number):Army {
  const archer = origin.type === 'archery';
  const army: Army = { id: `${b.id}:army:${b.nextEntityId}`, faction: actor.id, sourceId: source.id, targetId: target.id,
    troopType: CAMP_CONFIG[origin.type].troop, initialCount: count, remainingCount: count, from: { x: source.x, y: source.y }, to: { x: target.x, y: target.y },
    departedAtMs: b.gameMs, arrivalAtMs: b.gameMs + duration, speed,
    inspired:source.ability==='drum'&&source.feintUntil<=b.gameMs,
    ...(b.tuningVersion===1&&charging?{charging:true as const}:{}),
    volleyCheckAtMs: archer ? b.gameMs + volleyOffset(source, target, duration) : null, volleyState: archer ? 'pending' : null, volleySkipReason: null };
  if(oilUntil&&oilUntil>b.gameMs)army.oilUntil=oilUntil;
  if(army.oilUntil||b.maneuverVersion===1&&(b.ambushes??[]).some(z=>z.untilMs>b.gameMs&&z.faction!==army.faction&&z.roadId===roadId(source.id,target.id)))planMovement(b,army,armyPosition(army,b.gameMs));
  return army;
}

interface DispatchRoute {
  stops:Camp[];
  travelMs:number;
  normalMs:number;
  canMarch:boolean;
  ambushed:boolean;
}

/** Find the fastest known path. Hidden ambushes must not influence the route or ETA.
 * Troops and the decisive phase are locked at departure, terrain varies by road. */
export function dispatchRoute(b:Battle,source:Camp,target:Camp,actor:Faction,march:boolean,directOnly=false,viaId?:string):DispatchRoute|null{
  if(source.id===target.id||source.owner!==actor.id)return null;
  const direct=directOnly||actor.id!=='P';
  if(viaId!==undefined&&direct)return null;
  if(direct&&!connected(b,source.id,target.id))return null;
  const zones=b.ambushes?.length?b.ambushes.filter(z=>z.triggered&&z.faction!==actor.id&&z.untilMs>b.gameMs):undefined;
  function leg(from:Camp,to:Camp,start:number,rush:boolean){
    const speed=movementSpeed(b,source,actor,rush,to.id,from.id);
    const base=travelTime(from,to,speed);
    const at=b.gameMs+start;
    if(zones?.some(z=>z.untilMs>at&&z.roadId===roadId(from.id,to.id))){
      const army=planDeparture({...b,gameMs:at,ambushes:zones},from,to,actor,1,speed,base,rush);
      const entry=ambushEntry(army);
      return {base,ms:army.arrivalAtMs-at,slowed:zones.some(z=>z.untilMs>entry&&z.roadId===roadId(from.id,to.id))};
    }
    return {base,ms:base,slowed:false};
  }
  const stops=[target];
  if(viaId!==undefined){
    const via=b.camps.find(c=>c.id===viaId);
    if(!via||via.owner!==actor.id||via.id===source.id||via.id===target.id||!connected(b,source.id,via.id)||!connected(b,via.id,target.id))return null;
    stops.unshift(source,via);
  }else if(!direct){
    const roads=battleMap(b).roads;
    const times=new Map<string,number>([[source.id,0]]),previous=new Map<string,Camp>();
    const visited=new Set<Camp>();
    // Stable map order breaks ties. Only friendly vertices can be expanded.
    while(true){
      let from:Camp|undefined,best=Infinity;
      for(const c of b.camps){
        const time=times.get(c.id)??Infinity;
        if(time<best&&!visited.has(c)){from=c;best=time;}
      }
      if(!from)return null;
      if(from.id===target.id)break;
      visited.add(from);
      for(const [a,z] of roads){
        const id=from.id===a?z:from.id===z?a:null;
        if(!id)continue;
        const to=b.camps.find(c=>c.id===id)!;
        if(visited.has(to)||to.id!==target.id&&to.owner!==actor.id)continue;
        const time=best+leg(from,to,best,march).ms;
        if(time<(times.get(to.id)??Infinity)){times.set(to.id,time);previous.set(to.id,from);}
      }
    }
    while(stops[0]!.id!==source.id)stops.unshift(previous.get(stops[0]!.id)!);
  }else stops.unshift(source);
  let travelMs=0,normalMs=0,canMarch=false,ambushed=false;
  for(let i=1;i<stops.length;i++){
    const from=stops[i-1]!,to=stops[i]!;
    const current=leg(from,to,travelMs,march);
    const ordinary=march?leg(from,to,normalMs,false):current;
    canMarch ||= current.base<ordinary.base;
    ambushed ||= current.slowed;
    travelMs+=current.ms;normalMs+=ordinary.ms;
  }
  return {stops,travelMs,normalMs,canMarch,ambushed};
}

export function passesThrough(a:Army,city:Camp):boolean{
  return !!a.route&&!a.maneuver?.returning&&a.route.index+2<a.route.ids.length&&a.faction===city.owner;
}

/** Start a new road without recruiting, merging, consuming an order or emitting a dispatch. */
export function nextRoad(b:Battle,a:Army,from:Camp,actor:Faction):Army {
  const route=a.route!;
  const origin=b.camps.find(c=>c.id===route.ids[0])!;
  const to=b.camps.find(c=>c.id===route.ids[route.index+2])!;
  const speed=movementSpeed({...b,gameMs:route.startedAtMs},origin,actor,!!a.charging,to.id,from.id);
  const next=planDeparture(b,from,to,actor,a.initialCount,speed,travelTime(from,to,speed),!!a.charging,origin,a.oilUntil);
  next.id=a.id;
  next.route={...route,index:route.index+1};
  next.remainingCount=a.remainingCount;
  next.inspired=a.inspired;
  return next;
}
