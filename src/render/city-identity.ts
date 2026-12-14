import { UI } from './ui-theme.ts';
import { CAMP_RADIUS, PLAQUE, PLAQUE_ABILITY_WIDTH } from './plaque-material.ts';
import type { Rect } from './battle-presentation.ts';
import type { Battle, Camp, CityAbility, Point } from '../core/types.ts';
import { CITY_ABILITIES, weaponOf, weaponRange } from '../core/city-abilities.ts';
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
  if(!drawArt(c,`badge-${kind}`,-side/2,-side/2,side,side)){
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
/** The guard uses the painted tower at its natural aspect ratio. In 1.8 ability cues are separate. */
export function drawBattleBuilding(c:CanvasRenderingContext2D,x:number,y:number,size:number,camp:Pick<Camp,'type'|'tier'|'owner'>,withAbilities:boolean,aim?:number):void{
  if(![x,y,size].every(Number.isFinite)||size<=0)return;
  let shadow=cityShadows.get(c);
  if(!shadow){
    shadow=c.createRadialGradient(0,0,0,0,0,1);
    shadow.addColorStop(0,'#000000A6');shadow.addColorStop(.54,'#00000068');shadow.addColorStop(1,'#00000000');
    cityShadows.set(c,shadow);
  }
  const radius=CAMP_ART_BOX[camp.tier].width*size/56;
  c.save();c.translate(x,y+size*.68);c.scale(radius,radius*.36);
  c.fillStyle=shadow;c.fillRect(-1,-1,2,2);c.restore();
  // Use the transparent roofline as the mask, with no extra sprite pass.
  c.save();
  c.shadowColor=camp.tier===3?'#FFDA75':camp.tier===2?'#E6EDF2':UI.field.shadow;
  c.shadowOffsetX=0;c.shadowOffsetY=camp.tier===1?size*.08:-size*.06;c.shadowBlur=size*.1;
  drawCampArchitecture(c,x,y,size,camp.type,camp.tier,camp.owner,withAbilities?undefined:aim,withAbilities?'field':'lesson');
  c.restore();
}
export function visibleWeaponRange(b:Battle,camp:Camp,selected:boolean):number|null{
  const kind=weaponOf(b,camp);if(!kind)return null;
  const range=weaponRange(kind);if(selected)return range;
  if(!camp.owner||camp.garrison<=0||camp.feintUntil>b.gameMs)return null;
  return b.armies.some(a=>a.faction!==camp.owner&&a.remainingCount>0&&distance(camp,armyPosition(a,b.gameMs))<=range+15)?range:null;
}
export function isStrategicCity(b:Pick<Battle,'topology'|'mapId'>,camp:Pick<Camp,'id'>):boolean{return b.topology?.template==='radial'&&camp.id===`${b.mapId}-N5`;}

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
  c.shadowBlur=pressed?6:reduced?4:3.5+1.5*Math.sin(clock/320);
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
