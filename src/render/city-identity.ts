import { UI } from './ui-theme.ts';
import { CAMP_RADIUS, PLAQUE, PLAQUE_ABILITY_WIDTH } from './plaque-material.ts';
import type { Rect } from './battle-presentation.ts';
import type { Battle, Camp, CityAbility, Point } from '../core/types.ts';
import { CITY_ABILITIES, DRUM_PERCENT, FIRE_OIL, STONE, WOOD_PERCENT, weaponDamage, weaponOf, weaponRange } from '../core/city-abilities.ts';
import { CENTER_PRODUCTION, depotBit, depotBonus, depotSources, DEPOT_PERCENT, GRAIN_PERCENT, isStrategicCity } from '../core/config.ts';
import { armyPosition, distance } from '../core/geometry.ts';
import { campRingRadius } from './battle-polish.ts';
import { campPennant, campPennantWidth } from './art.ts';
import { CAMP_ART_BOX, drawCampArchitecture } from './camp-architecture.ts';
import { drawArt, drawPlaqueFrame } from './assets.ts';
import { displayFont } from './typography.ts';

/** Independent defence badge for the detail panel. */
export function drawCityAbilityBadge(c:CanvasRenderingContext2D,p:Point,kind:CityAbility,suppressed=false):void{
  const label=CITY_ABILITIES[kind]?.label;
  if(!label||!Number.isFinite(p.x)||!Number.isFinite(p.y))return;
  c.save();c.translate(p.x,p.y);
  const size=PLAQUE_ABILITY_WIDTH,half=size/2,side=size-4;
  drawPlaqueFrame(c,-half,-half,size,size);
  if(suppressed)c.globalAlpha*=.4;
  c.shadowColor=PLAQUE.ink;c.shadowBlur=2;c.shadowOffsetX=0;c.shadowOffsetY=1;
  if(!drawArt(c,`badge-${kind}`,-side/2,-side/2,side,side)&&!drawArt(c,kind,-side/2,-side/2,side,side)){
    c.font='bold '+Math.min(size-7,side/label.length)+'px '+displayFont();
    c.textAlign='center';c.textBaseline='middle';c.fillStyle=UI.text.title;
    c.strokeStyle='#160D08';c.lineJoin='round';c.lineWidth=3;c.strokeText(label,0,0,side);
    c.fillText(label,0,0,side);
  }
  c.restore();
}

/** Selection is neutral information, distinct from faction and danger colours. */
export function drawCitySelection(c:CanvasRenderingContext2D,p:Point):void{
  c.save();c.strokeStyle='#DCC69B26';c.lineWidth=4;c.beginPath();c.ellipse(p.x,p.y+8,31,20,0,0,Math.PI*2);c.stroke();
  c.strokeStyle='#E5D3ACD9';c.lineWidth=1;c.setLineDash([3,3]);c.stroke();c.restore();
}
const cityShadows=new WeakMap<CanvasRenderingContext2D,CanvasGradient>();
/** Reuse a unit shadow for walls, gatehouses and the smaller fittings at their feet. */
export function drawGarrisonShadow(c:CanvasRenderingContext2D,x:number,y:number,radius:number):void{
  let shadow=cityShadows.get(c);
  if(!shadow){
    shadow=c.createRadialGradient(0,0,0,0,0,1);
    shadow.addColorStop(0,'#000000A6');shadow.addColorStop(.54,'#00000068');shadow.addColorStop(1,'#00000000');
    cityShadows.set(c,shadow);
  }
  c.save();c.translate(x,y);c.scale(radius,radius*.28);
  c.fillStyle=shadow;c.fillRect(-1,-1,2,2);c.restore();
}
export function drawBattleBuilding(c:CanvasRenderingContext2D,x:number,y:number,size:number,camp:Pick<Camp,'type'|'tier'|'owner'>,withAbilities:boolean,aim?:number,mapId?:string):void{
  if(![x,y,size].every(Number.isFinite)||size<=0)return;
  const footprint=camp.type==='archery'?.66:camp.type==='relay'?1.13:1;
  drawGarrisonShadow(c,x,y+size*.74,CAMP_ART_BOX[camp.tier].width*size/52*footprint);
  // Use the transparent roofline as the mask, with no extra sprite pass.
  c.save();
  const cold=mapId==='A02',sand=mapId==='A03';
  c.shadowColor=cold?'#35475A99':sand?'#975D27A8':UI.field.shadow;
  c.shadowOffsetX=size*.05;c.shadowOffsetY=size*.055;c.shadowBlur=size*.07;
  drawCampArchitecture(c,x,y,size,camp.type,camp.tier,camp.owner,withAbilities?undefined:aim,withAbilities?'field':'lesson',mapId);
  c.restore();
}
export function hasActiveGarrison(b:Battle,camp:Camp):boolean{
  return !!camp.owner&&camp.garrison>0&&camp.feintUntil<=b.gameMs;
}

const depots=['','西仓','东仓','东西两仓'] as const;
export const depotName=(camp:Camp)=>depots[depotBit(camp)];

export function cityEffect(b:Battle,camp:Camp,full=false):string{
  const effect=facilityEffect(b,camp,full),sources=depotSources(b,camp,b.gameMs);
  if(!sources)return effect;
  const from=depots[sources];
  return effect+(full?'\n':' · ')+from+`供粮，自然产兵 +${depotBonus(sources)}%`;
}

function facilityEffect(b:Battle,camp:Camp,full:boolean):string{
  const kind=camp.ability;
  if(!kind)return '无城防设施';
  let state='';
  if(camp.feintUntil>b.gameMs)state=full?'解除压制后 · ':'火攻压制中 · ';
  else if(!camp.owner)state='占领后 · ';
  if(depotName(camp))return state+`其他己城自然产兵 +${DEPOT_PERCENT}%`+(full?'，受火攻时断供':'');
  if(kind==='grain')return state+`本城自然产兵 ×${1+GRAIN_PERCENT/100}`;
  if(kind==='wood')return state+`本城驻军受伤减少 ${WOOD_PERCENT}%`;
  if(isStrategicCity(b,camp)){
    if(!full&&kind!=='drum'&&camp.feintUntil>b.gameMs)return state+'停产停射';
    state+=`本城产兵 ×${CENTER_PRODUCTION} · `;
  }
  if(kind==='drum')return state+`本城出征攻城伤害提高 ${DRUM_PERCENT}%`;
  if(camp.owner&&!camp.garrison&&camp.feintUntil<=b.gameMs)state+='需驻军 · ';
  const range=state+`射程 ${weaponRange(kind)} · `;
  if(kind==='fire')return range+`灼伤 ${FIRE_OIL.percent}% · 减速 ${FIRE_OIL.slowPercent}%`+(full?`\n最多 ${FIRE_OIL.targets} 队，急行额外损失 ${FIRE_OIL.charge} 兵`:'');
  if(kind==='stone')return range+'范围溅射'+(full?`\n空闲每 ${STONE.siegeMs/1000} 秒轰击邻城，最多削减 ${STONE.siegeDamage} 兵`:'');
  return range+'连射'+(full?`\n优先在途敌军，其次敌城，基础伤害 ${weaponDamage(kind,camp.tier)} 兵`:'');
}

export function visibleWeaponRange(b:Battle,camp:Camp,selected:boolean):number|null{
  const kind=weaponOf(b,camp);if(!kind)return null;
  const range=weaponRange(kind);if(selected)return range;
  if(!hasActiveGarrison(b,camp))return null;
  return b.armies.some(a=>a.faction!==camp.owner&&a.remainingCount>0&&distance(camp,armyPosition(a,b.gameMs))<=range+15)?range:null;
}
export { isStrategicCity };

// Keep the original horizontal allowance for taps and drags.
export const CAMP_EMBLEM_WIDTH=12;

type CityBadge=Point&{width:number;scale?:number};

/** Centre the count without shrinking the previous tap and drag area. */
export function cityBadgeLayout(c:CanvasRenderingContext2D,camp:Camp,p:Point,k:number,viewportWidth?:number,cueTop=Infinity){
  const countWidth=campPennantWidth(c,camp.garrison),compact=camp.ability&&k<.8;
  const padding=(camp.ability?PLAQUE_ABILITY_WIDTH:0)+(compact?0:CAMP_EMBLEM_WIDTH);
  const diameter=2*campRingRadius(camp.tier,Math.max(.75,k));
  const scale=Math.min(1,Math.max(.72,1.32*k),diameter/(countWidth+padding));
  const width=countWidth*scale,span=(countWidth+padding)*scale;
  const center=viewportWidth===undefined?p.x:Math.max(4+span/2,Math.min(viewportWidth-4-span/2,p.x));
  const left=center-span/2,right=center+span/2;
  // On very short boards keep the entire badge within the city's road approach.
  const front=p.y+Math.min(27,38*k);
  const y=camp.ability?Math.max(p.y+16,Math.min(front,cueTop-13*scale-1)):front;
  return {x:center,y,width,scale,left,right};
}

/** Seat the base of the arrow on the existing rim, above the numeral box. */
export function upgradeArrowRect({x,y,scale=1}:Point&{scale?:number}):Rect{
  const side=16*scale;
  return {x:x+(CAMP_RADIUS-1)*scale-side/2,y:y-(CAMP_RADIUS+1)*scale-side/2,w:side,h:side};
}

/** Keep the previous outer reach for fingers even as the sprite moves inward. */
export function upgradeTapRect({x,y,scale=1}:Point&{scale?:number}):Rect{
  const side=22*scale;
  return {x:x+(CAMP_RADIUS+2)*scale-side/2,y:y-(CAMP_RADIUS-2)*scale-side/2,w:side,h:side};
}

export function drawUpgradeArrow(c:CanvasRenderingContext2D,{x,y,w,h}:Rect,clock:number,reduced:boolean,pressed=false):void{
  c.save();
  c.shadowColor=pressed?'#FFF6CC':PLAQUE.upgrade;
  c.shadowBlur=pressed?3.5:reduced?2:2+.65*Math.sin(clock/420);
  c.shadowOffsetX=0;c.shadowOffsetY=0;
  if(!drawArt(c,'upgrade-arrow',x,y,w,h)){
    c.font=`bold ${h}px sans-serif`;c.textAlign='center';c.textBaseline='middle';
    c.lineWidth=3;c.strokeStyle=PLAQUE.ink;c.fillStyle=PLAQUE.upgrade;
    c.strokeText('↑',x+w/2,y+h/2);c.fillText('↑',x+w/2,y+h/2);
  }
  c.restore();
}

export function drawCityPlaque(c:CanvasRenderingContext2D,p:CityBadge,camp:Camp,capacity:number,clock:number,reduced:boolean,selected:boolean,ready:boolean):void{
  const scale=p.scale??1;
  if(![p.x,p.y,p.width,scale,clock].every(Number.isFinite)||p.width<=0||scale<=0)return;
  c.save();c.translate(p.x,p.y);c.scale(scale,scale);
  const width=p.width/scale;
  campPennant(c,0,0,camp.garrison,camp.owner,selected,camp.tier,camp.garrison>=capacity,clock,reduced,ready,capacity,width);
  c.restore();
}
