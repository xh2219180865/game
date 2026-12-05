import type { Battle, Camp, CityAbility, CampType, Point } from '../core/types.ts';
import { weaponOf, weaponRange } from '../core/city-abilities.ts';
import { armyPosition, distance } from '../core/geometry.ts';
import { building } from './art.ts';

/** Glyphs use silhouettes rather than colour alone. Coordinates fit a 16px square. */
export function drawIdentityGlyph(c:CanvasRenderingContext2D,kind:CityAbility|CampType):void{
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
  }else drawTroopRelief(c,kind);
  c.restore();
}
/** Small cast reliefs: tapered metal silhouettes, with a recessed lower edge. */
function drawTroopRelief(c:CanvasRenderingContext2D,type:CampType):void{
  const polygon=(points:number[][])=>{c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x!,y!):c.moveTo(x!,y!));c.closePath();c.fill();};
  const silhouette=()=>{
    if(type==='barracks'){
      for(const angle of [-.64,.64]){c.save();c.rotate(angle);
        polygon([[-.55,-3],[.5,-3],[.35,6],[-.4,6]]);
        polygon([[0,-8],[-1.7,-4.5],[0,-2.5],[1.6,-4.5]]);
        polygon([[-.85,5],[.8,5],[.55,7],[-.55,7]]);c.restore();}
    }else if(type==='archery'){
      // Recurved limbs taper into turned tips, with a separate bowstring and fletched arrow.
      c.beginPath();c.moveTo(-3.5,-7);c.bezierCurveTo(-6,-6,-2,-4,-1.5,-1);c.bezierCurveTo(-.8,1,-2,4,-4,5.5);c.quadraticCurveTo(-5,7,-3,7.5);c.quadraticCurveTo(-3.5,6,-2,5);c.bezierCurveTo(1,2,1,-1,-.8,-4);c.quadraticCurveTo(-3.5,-6,-3.5,-7);c.closePath();c.fill();
      polygon([[-3.4,-6.6],[-2.9,-6.6],[-2.8,6.6],[-3.3,6.6]]);
      polygon([[-6,-.4],[4,-.6],[4,.4],[-6,.6]]);
      polygon([[7.5,-.1],[3,-2.1],[3,1.7]]);
      polygon([[-7,-2.5],[-4,-1],[-3.5,0],[-6,-.5]]);polygon([[-7,2.5],[-4,1],[-3.5,0],[-6,.5]]);
    }else if(type==='relay'){
      polygon([[-5.8,7],[-5.2,1],[-6,-.5],[-4.5,-.2],[-5,-2.2],[-3.5,-1.7],[-3,-4],[-.8,-5.4],[-.5,-8],[1,-6.8],[2,-7.5],[2.5,-5],[4.2,-3.5],[6.7,-1],[6.2,1.2],[4.8,2.2],[2,1],[1.2,2.7],[3,7]]);
    }else{
      c.beginPath();c.moveTo(-5.8,-5.8);c.quadraticCurveTo(0,-8,5.8,-5.8);c.lineTo(4.8,2.5);c.quadraticCurveTo(2.7,5.8,0,7.5);c.quadraticCurveTo(-3,6,-4.8,2.5);c.closePath();c.fill();
    }
  };
  c.save();c.translate(0,1);c.fillStyle='#352418';silhouette();c.restore();
  const ivory=c.createLinearGradient(-3,-7,3,7);ivory.addColorStop(0,'#EEDAB2');ivory.addColorStop(.45,'#DCC393');ivory.addColorStop(1,'#C9A96E');c.fillStyle=ivory;silhouette();
  c.fillStyle='#705333';
  if(type==='relay'){
    polygon([[2,-3.6],[3.1,-3.2],[2.8,-2.2],[1.8,-2.5]]);
    polygon([[-2,-3.5],[-3.2,1],[-1.7,5.4],[-2.4,1]]);
    polygon([[1.5,-.2],[5.8,1],[5.3,1.6],[1.3,.4]]);
  }else if(type==='fort'){
    polygon([[-.45,-5.8],[.45,-5.8],[.7,3.8],[0,6],[-.7,3.8]]);
    for(const x of [-3.5,3.5]){c.beginPath();c.arc(x,-3.7,.65,0,Math.PI*2);c.fill();}
  }
}
export function drawTroopBadge(c:CanvasRenderingContext2D,p:Point,type:CampType):void{
  if(![p.x,p.y].every(Number.isFinite)||!['barracks','archery','relay','fort'].includes(type))return;
  c.save();c.translate(p.x,p.y);
  // The 18px visible seal is about 69% of the count shield's 26px silhouette.
  const bronze=c.createRadialGradient(-2,-3,1,0,0,8.7);bronze.addColorStop(0,'#3A2C20');bronze.addColorStop(.65,'#302318');bronze.addColorStop(1,'#211811');
  c.shadowColor='#24180D70';c.shadowBlur=1.5;c.shadowOffsetY=1;
  c.fillStyle=bronze;c.strokeStyle='#B69358';c.lineWidth=.6;c.beginPath();c.arc(0,0,8.7,0,Math.PI*2);c.fill();c.stroke();
  c.shadowBlur=0;c.shadowOffsetY=0;
  c.strokeStyle='#C5A76D70';c.lineWidth=.45;c.beginPath();c.arc(0,0,7.7,Math.PI*1.06,Math.PI*1.7);c.stroke();
  c.strokeStyle='#5B422995';c.beginPath();c.arc(0,0,7.6,.15,1.3);c.stroke();
  // Tiny irregular patina marks stay at the rim, away from the troop silhouette.
  c.fillStyle='#8F704330';for(const [x,y]of [[-6,-3],[5,-5],[6,3],[-4,6]])c.fillRect(x!,y!,.8,.5);
  c.scale(.8,.8);drawTroopRelief(c,type);c.restore();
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

/** Fixed to the count plaque; independent of buildings, abilities and upgrade tier. */
export function troopBadgePoint(badge:Point&{width:number}):Point{return{x:badge.x+badge.width/2+9.5,y:badge.y-3};}
