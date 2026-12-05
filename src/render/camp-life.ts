import type { Camp, Point } from '../core/types.ts';
import { asNumber } from '../core/fraction.ts';
import { CAMP_CONFIG } from '../core/config.ts';
import { factionColor, marchingSoldier } from './art.ts';

/** Scenery uses the camp footprint; it neither blocks roads nor represents extra units. */
export function drawCampOutworks(c:CanvasRenderingContext2D,p:Point,camp:Camp,scale:number,separateAbility=false):void{
  if(![p.x,p.y,scale].every(Number.isFinite)||scale<=0)return;
  c.save();c.translate(p.x,p.y);c.scale(separateAbility?-scale:scale,scale);c.lineJoin='round';
  const face=(color:string,points:number[][])=>{c.fillStyle=color;c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x!,y!):c.moveTo(x!,y!));c.closePath();c.fill();};
  if(!separateAbility){
  // A low supply shed at the right-hand gate gives fire a physical target.
  face('#28211735',[[15,15],[35,12],[40,18],[21,23]]);
  face('#63503C',[[21,2],[33,0],[33,14],[21,17]]);
  face('#887257',[[16,-1],[21,2],[21,17],[16,13]]);
  face('#786B51',[[14,-1],[23,-6],[35,-1],[21,5]]);
  c.strokeStyle='#3E362A';c.lineWidth=.65;
  for(let i=0;i<5;i++){
    c.beginPath();c.moveTo(17+i*3,-1-i*.45);c.lineTo(22+i*3,2-i*.65);c.stroke();
    c.beginPath();c.moveTo(22+i*2,3-i*.3);c.lineTo(22+i*2,15-i*.3);c.stroke();
  }
  c.strokeStyle='#AE9870';c.lineWidth=.5;c.beginPath();c.moveTo(14,0);c.lineTo(21,5);c.lineTo(35,0);c.moveTo(17,5);c.lineTo(20,7);c.moveTo(17,9);c.lineTo(20,11);c.stroke();
  c.fillStyle='#312B24';c.fillRect(25,7,4,7);
  }
  if(camp.type==='archery'){
    for(const x of [-25]){
      c.strokeStyle='#5A4932';c.lineWidth=1.5;c.beginPath();c.moveTo(x-3,15);c.lineTo(x,2);c.lineTo(x+4,14);c.stroke();
      c.fillStyle='#C3AC7B';c.beginPath();c.ellipse(x,4,4.5,6,0,0,Math.PI*2);c.fill();
      c.strokeStyle='#8D4230';c.lineWidth=1.3;c.beginPath();c.ellipse(x,4,2.5,3.5,0,0,Math.PI*2);c.stroke();
    }
  }else if(camp.type==='relay'){
    c.strokeStyle='#67543A';c.lineWidth=2;
    for(let x=-31;x<=-13;x+=6){c.beginPath();c.moveTo(x,4);c.lineTo(x,18);c.stroke();}
    c.beginPath();c.moveTo(-32,9);c.lineTo(-12,13);c.moveTo(-32,14);c.lineTo(-12,18);c.stroke();
  }else if(camp.type==='barracks'){
    for(const x of [-29,-24,-19]){
      c.strokeStyle='#6F5739';c.lineWidth=1.3;c.beginPath();c.moveTo(x,15);c.lineTo(x+2,-3);c.stroke();
      face('#A4A896',[[x+2,-7],[x+1,-2],[x+3,-2]]);
      face('#65533F',[[x-2,5],[x+3,6],[x+2,14],[x-1,16],[x-3,12]]);
      c.fillStyle=factionColor(camp.owner);c.fillRect(x,7,1,6);
    }
  }else{
    for(const x of [-30,-21]){
      face('#746D5D',[[x,4],[x+6,1],[x+9,5],[x+9,16],[x,16]]);
      face('#978B73',[[x,4],[x+6,1],[x+9,5],[x+3,8]]);
      c.fillStyle='#4E483D';c.fillRect(x+3,9,2,4);
      c.strokeStyle='#514B40';c.lineWidth=.5;c.beginPath();c.moveTo(x,12);c.lineTo(x+9,12);c.moveTo(x+6,7);c.lineTo(x+6,12);c.stroke();
    }
  }
  c.restore();
}

/** Persistent effects follow actual deadlines, so pause/restore/ownership changes stay truthful. */
export function drawCampActivity(c:CanvasRenderingContext2D,p:Point,camp:Camp,clock:number,scale:number,reduced:boolean,crowded:boolean,acceptingRecruits=true):void{
  if(![p.x,p.y,clock,scale].every(Number.isFinite)||scale<=0)return;
  const burning=camp.feintUntil>clock,mustering=camp.mobilizeUntil>clock&&asNumber(camp.bonusBudget)>0;
  if(!burning&&!mustering)return;
  c.save();c.translate(p.x,p.y);c.scale(scale,scale);
  if(burning){
    // Fire stays on stores, never on the whole city: this card suppresses production, not health.
    c.fillStyle='#EC78213B';c.beginPath();c.ellipse(24,13,19,9,0,0,Math.PI*2);c.fill();
    const time=reduced?0:clock;
    if(!reduced&&!crowded)for(let i=0;i<4;i++){
      const t=((time/1500+i/4)%1+1)%1;
      c.save();c.globalAlpha*=.36*(1-t);c.fillStyle='#3A3430';c.beginPath();
      c.ellipse(24+t*11+Math.sin(t*5+i)*2,-5-t*31,6+t*9,5+t*8,-.3,0,Math.PI*2);c.fill();c.restore();
    }
    for(let i=0;i<3;i++){
      const x=18+i*6,h=13+(reduced?3:Math.sin(time/90+i*2)*4),sway=reduced?0:Math.sin(time/130+i)*3;
      c.save();c.globalAlpha*=.85;c.fillStyle=i===1?'#E89036':'#C95A29';c.beginPath();c.moveTo(x-4,10);
      c.bezierCurveTo(x-9,2,x+3,-h*.4,x+sway,-h);
      c.bezierCurveTo(x+2,-h*.3,x+9,3,x+4,10);c.closePath();c.fill();
      c.fillStyle='#F6CF77';c.beginPath();c.moveTo(x-2,9);c.quadraticCurveTo(x-4,3,x+1,-3);c.quadraticCurveTo(x+5,4,x+2,10);c.fill();c.restore();
    }
  }else if(mustering&&camp.owner){
    // A drum crew and visible gathering at the gate persist for the actual recruitment window.
    c.strokeStyle='#5C422F';c.lineWidth=2;c.beginPath();c.moveTo(-28,6);c.lineTo(-31,19);c.moveTo(-18,6);c.lineTo(-15,19);c.stroke();
    c.fillStyle='#8E3C2D';c.fillRect(-29,1,12,10);c.fillStyle='#DEC28D';c.beginPath();c.ellipse(-23,1,7,3,0,0,Math.PI*2);c.fill();
    const beat=reduced||crowded?0:Math.sin(clock/110)*3;
    c.strokeStyle='#DBBA7E';c.lineWidth=1.8;c.beginPath();c.moveTo(-33,-7-beat);c.lineTo(-26,1);c.moveTo(-15,-6+beat);c.lineTo(-21,1);c.stroke();
    if(!crowded&&acceptingRecruits)for(let i=0;i<3;i++){
      const t=reduced?.5:((clock/1800+i/3)%1+1)%1;
      c.save();c.globalAlpha*=reduced?.8:Math.min(1,t*5,(1-t)*5);
      marchingSoldier(c,-35+t*29,27-i*4,CAMP_CONFIG[camp.type].troop,camp.owner,1.02,reduced?0:Math.sin(clock/90+i),0,1,reduced?0:Math.floor(clock/90+i)%6);c.restore();
    }
  }
  c.restore();
}
