import { PLAQUE, PLAQUE_CAP, PLAQUE_ABILITY_WIDTH } from './plaque-material.ts';
import type { Battle, Camp, CityAbility, Point } from '../core/types.ts';
import { weaponOf, weaponRange } from '../core/city-abilities.ts';
import { armyPosition, distance } from '../core/geometry.ts';
import { building, campPennant } from './art.ts';

/** Glyphs use silhouettes rather than colour alone. Coordinates fit a 16px square. */
export function drawIdentityGlyph(c:CanvasRenderingContext2D,kind:CityAbility):void{
  c.save();c.lineWidth=1.6;c.lineCap='round';c.lineJoin='round';
  const line=(points:number[][])=>{c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x!,y!):c.moveTo(x!,y!));c.stroke();};
  if(kind==='tower'){
    c.strokeRect(-4,-2,8,9);line([[-6,-3],[-6,-7],[-2,-7],[-2,-4],[2,-4],[2,-7],[6,-7],[6,-3]]);line([[0,5],[0,-1],[7,-1],[4,-4]]);
  }else if(kind==='stone'){
    line([[-6,6],[0,-3],[5,6],[-6,6]]);line([[-4,1],[5,-6],[7,-2]]);c.beginPath();c.arc(5,-6,2,0,Math.PI*2);c.fill();
  }else if(kind==='fire'){
    c.beginPath();c.moveTo(-5,2);c.quadraticCurveTo(-7,-2,0,-8);c.quadraticCurveTo(-1,-1,4,-4);c.quadraticCurveTo(9,3,3,5);c.lineTo(-3,5);c.closePath();c.fill();line([[-6,7],[6,7]]);
  }else if(kind==='wood'){
    for(const x of [-5,0,5])line([[x,7],[x,-5],[x+1,-7]]);line([[-7,-1],[7,-1]]);line([[-7,4],[7,4]]);
  }else if(kind==='drum'){
    c.strokeRect(-6,-3,12,9);c.beginPath();c.ellipse(0,-3,6,3,0,0,Math.PI*2);c.stroke();line([[-7,-7],[-1,-4]]);line([[7,-7],[2,-4]]);line([[-3,0],[-3,4],[0,1],[3,4],[3,0]]);
  }else if(kind==='grain'){
    line([[0,7],[0,-7]]);for(const y of [-4,0,4]){c.beginPath();c.ellipse(-3,y,3,1.5,.6,0,Math.PI*2);c.ellipse(3,y-2,3,1.5,-.6,0,Math.PI*2);c.fill();}
  }
  c.restore();
}
/** Selection is neutral information, distinct from faction and danger colours. */
export function drawCitySelection(c:CanvasRenderingContext2D,p:Point):void{
  c.save();c.strokeStyle='#DCC69B26';c.lineWidth=4;c.beginPath();c.ellipse(p.x,p.y+8,31,20,0,0,Math.PI*2);c.stroke();
  c.strokeStyle='#E5D3ACD9';c.lineWidth=1;c.setLineDash([3,3]);c.stroke();c.restore();
}
/** In v1.8 the guard camp is a low store-and-shield court; weapons are separate ability fittings. */
export function drawBattleBuilding(c:CanvasRenderingContext2D,x:number,y:number,size:number,camp:Pick<Camp,'type'|'tier'|'owner'>,v18:boolean,aim?:number):void{
  if(![x,y,size].every(Number.isFinite)||size<=0)return;
  if(!v18||camp.type!=='fort'){building(c,x,y,size,camp.type,camp.tier,camp.owner,aim);return;}
  c.save();c.translate(x,y+size*.2);c.scale(1,.72);building(c,0,0,size,'barracks',camp.tier,camp.owner);c.restore();
  c.save();c.translate(x,y+size*.2);c.scale(size/28,size/28);c.translate(10,6);c.fillStyle='#625742';c.strokeStyle='#A18D67';c.lineWidth=.8;c.beginPath();c.moveTo(-4,-6);c.lineTo(4,-6);c.lineTo(3,2);c.lineTo(0,5);c.lineTo(-3,2);c.closePath();c.fill();c.stroke();c.strokeStyle='#C0A778';c.beginPath();c.moveTo(0,-4);c.lineTo(0,2);c.stroke();c.restore();
}
export function visibleWeaponRange(b:Battle,camp:Camp,selected:boolean):number|null{
  const kind=weaponOf(b,camp);if(!kind)return null;
  const range=weaponRange(kind);if(selected)return range;
  if(!camp.owner||camp.garrison<=0||camp.feintUntil>b.gameMs)return null;
  return b.armies.some(a=>a.faction!==camp.owner&&a.remainingCount>0&&distance(camp,armyPosition(a,b.gameMs))<=range+15)?range:null;
}
export function isStrategicCity(b:Pick<Battle,'topology'|'mapId'>,camp:Pick<Camp,'id'>):boolean{return b.topology?.template==='radial'&&camp.id===`${b.mapId}-N5`;}
export function drawStrategicBase(c:CanvasRenderingContext2D,p:Point,scale:number):void{
  if(![p.x,p.y,scale].every(Number.isFinite)||scale<=0)return;
  c.save();c.translate(p.x,p.y+12);c.scale(scale,scale);c.fillStyle='#89734D55';c.strokeStyle='#C7AD75';c.lineWidth=1.5;
  c.beginPath();for(let i=0;i<8;i++){const a=i*Math.PI/4,x=Math.cos(a)*38,y=Math.sin(a)*15;i?c.lineTo(x,y):c.moveTo(x,y);}c.closePath();c.fill();c.stroke();
  // Three bronze steps signify a strategic seat, without a pulsing magic halo.
  for(let i=0;i<3;i++)c.fillRect(-10+i*2,11-i*3,20-i*4,1.5);c.restore();
}

/** Query target follows the small ability letter, not a separate troop emblem. */
export function plaqueAbilityPoint(badge:Point&{width:number}):Point{return{x:badge.x+badge.width/2-PLAQUE_CAP-PLAQUE_ABILITY_WIDTH/2,y:badge.y};}

const ABILITY_SEALS={tower:'塔',stone:'石',fire:'火',wood:'木',drum:'鼓',grain:'粮'} as const;
/** Two fields only; troop identity is disclosed by the interaction hint. */
export function drawCityPlaque(c:CanvasRenderingContext2D,p:Point&{width:number},camp:Camp,capacity:number,clock:number,reduced:boolean,selected:boolean,ready:boolean):void{
  if(![p.x,p.y,p.width,clock].every(Number.isFinite)||p.width<=0)return;
  const side=camp.ability?PLAQUE_ABILITY_WIDTH:0;
  campPennant(c,p.x,p.y,camp.garrison,camp.owner,selected,camp.tier,camp.garrison>=capacity,clock,reduced,ready,capacity,{width:p.width,side});
  if(!camp.ability)return;
  c.save();c.translate(p.x,p.y);const x=p.width/2-PLAQUE_CAP-side;
  c.strokeStyle=PLAQUE.iron;c.lineWidth=1;c.beginPath();c.moveTo(x,-5);c.lineTo(x,5);c.stroke();
  c.globalAlpha*=camp.feintUntil>clock?.45:1;c.fillStyle=PLAQUE.paper;c.font=`500 10px ${PLAQUE.serif}`;c.textAlign='center';c.textBaseline='middle';c.strokeStyle=PLAQUE.ink;c.lineWidth=1;c.strokeText(ABILITY_SEALS[camp.ability],x+side/2,0);c.fillText(ABILITY_SEALS[camp.ability],x+side/2,0);c.restore();
}
