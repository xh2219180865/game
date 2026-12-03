import { CITY_ABILITIES } from '../core/city-abilities.ts';
import type { Camp, CityAbility, Point } from '../core/types.ts';
import { displayFont } from './typography.ts';

/** Physical fittings share the existing wood, rope, stone and bronze palette. */
export function drawCityFitting(c:CanvasRenderingContext2D,p:Point,camp:Camp,scale:number,clock:number,reduced:boolean):void {
  if(!camp.ability||![p.x,p.y,scale,clock].every(Number.isFinite)||scale<=0)return;
  const active=!!camp.owner&&camp.garrison>0&&camp.feintUntil<=clock;
  c.save();c.translate(p.x,p.y);c.scale(Math.max(.65,scale),Math.max(.65,scale));c.lineJoin='round';c.lineCap='round';
  c.strokeStyle='#493A2B';c.lineWidth=1.2;c.fillStyle='#765537';
  const timber=(x:number,y:number,h:number)=>{c.beginPath();c.moveTo(x-2,y);c.lineTo(x-2,y-h+4);c.lineTo(x,y-h);c.lineTo(x+2,y-h+4);c.lineTo(x+2,y);c.closePath();c.fill();c.stroke();};
  const palisade=camp.ability==='wood'||(camp.rampartUntil??0)>clock;
  if(palisade){
    for(let i=0;i<9;i++)timber(-30+i*7,19+Math.sin(i/8*Math.PI)*5,12+i%2*2);
    c.strokeStyle='#C0A078';c.lineWidth=2;c.beginPath();c.moveTo(-32,15);c.quadraticCurveTo(0,24,32,15);c.stroke();
    c.strokeStyle='#50402F';c.lineWidth=1;c.beginPath();c.moveTo(-32,19);c.quadraticCurveTo(0,28,32,19);c.stroke();
  }
  if(camp.ability==='stone'){
    c.translate(-24,9);c.fillStyle='#715033';c.strokeStyle='#382B23';c.lineWidth=2.8;
    c.beginPath();c.moveTo(-9,7);c.lineTo(2,-9);c.lineTo(10,7);c.moveTo(-12,7);c.lineTo(13,7);c.stroke();
    c.strokeStyle='#A88657';c.lineWidth=3;c.beginPath();c.moveTo(-6,1);c.lineTo(8,-15);c.stroke();
    c.strokeStyle='#4D3C2A';c.lineWidth=.8;c.beginPath();c.moveTo(8,-15);c.lineTo(12,-6);c.stroke();
    c.fillStyle='#7B7970';c.beginPath();c.ellipse(11,-6,4,3,-.5,0,Math.PI*2);c.fill();
    c.fillStyle='#B0A798';c.fillRect(9,-8,3,1);c.fillStyle='#3F3126';for(const x of [-8,9]){c.beginPath();c.arc(x,8,3,0,Math.PI*2);c.fill();}
  }else if(camp.ability==='fire'){
    c.translate(-25,12);c.fillStyle='#4B3226';c.beginPath();c.ellipse(0,1,8,5,0,0,Math.PI*2);c.fill();c.stroke();
    c.strokeStyle='#AC7A45';c.beginPath();c.ellipse(0,-1,8,3,0,0,Math.PI*2);c.stroke();
    if(active){const flicker=reduced?0:Math.sin(clock/95)*2;c.fillStyle='#D16C30';c.beginPath();c.moveTo(-5,-2);c.quadraticCurveTo(-8,-9,0,-17-flicker);c.quadraticCurveTo(0,-9,5,-12);c.quadraticCurveTo(9,-4,4,-1);c.closePath();c.fill();c.fillStyle='#E8BD6B';c.beginPath();c.moveTo(-2,-2);c.quadraticCurveTo(-3,-6,1,-11);c.quadraticCurveTo(6,-4,2,-1);c.fill();}
  }else if(camp.ability==='drum'){
    c.translate(-25,8);c.fillStyle='#7F382B';c.fillRect(-7,-5,14,12);c.strokeRect(-7,-5,14,12);
    c.fillStyle='#CCB487';c.beginPath();c.ellipse(0,-5,8,4,0,0,Math.PI*2);c.fill();c.stroke();
    c.strokeStyle='#CBAD78';for(const x of [-5,0,5]){c.beginPath();c.moveTo(x,-2);c.lineTo(x,6);c.stroke();}
    c.strokeStyle='#64462E';c.lineWidth=2;const lift=active&&!reduced?Math.sin(clock/190)*2:0;c.beginPath();c.moveTo(-10,-6);c.lineTo(-3,-12-lift);c.moveTo(9,-7);c.lineTo(3,-11+lift);c.stroke();
  }else if(camp.ability==='grain'){
    c.translate(-24,12);for(const [x,y]of [[-4,1],[5,2],[0,-5]]){c.fillStyle='#AD9362';c.strokeStyle='#6E5737';c.beginPath();c.ellipse(x!,y!,5,6,-.2,0,Math.PI*2);c.fill();c.stroke();c.strokeStyle='#E1C894';c.beginPath();c.moveTo(x!-2,y!-4);c.lineTo(x!+2,y!-4);c.stroke();}
  }
  c.restore();
}

export function drawCityAbilityBadge(c:CanvasRenderingContext2D,p:Point,ability:CityAbility,suppressed=false):void {
  const info=CITY_ABILITIES[ability];if(!info||![p.x,p.y].every(Number.isFinite))return;
  c.save();c.translate(p.x,p.y);c.fillStyle='#231D17ED';c.strokeStyle=suppressed?'#7B7468':info.color;c.lineWidth=1;
  c.beginPath();c.moveTo(-10,-10);c.lineTo(10,-10);c.lineTo(10,7);c.lineTo(0,11);c.lineTo(-10,7);c.closePath();c.fill();c.stroke();
  c.font=`600 13px ${displayFont()}`;c.fillStyle=suppressed?'#A49784':'#F1DFC0';c.textAlign='center';c.textBaseline='middle';c.fillText(info.label,0,-1);
  if(suppressed){c.strokeStyle='#B86B45';c.beginPath();c.moveTo(-7,7);c.lineTo(7,-7);c.stroke();}c.restore();
}

/** These arcs explain committed hits. They never modify the battle or apply a second hit. */
export function drawCityWeaponHit(c:CanvasRenderingContext2D,from:Point,to:Point,kind:'stone'|'fire',age:number,reduced:boolean):void {
  const duration=kind==='stone'?850:750;if(![from.x,from.y,to.x,to.y,age].every(Number.isFinite)||age<0||age>=duration)return;
  const t=reduced?.7:age/duration,flight=Math.min(1,t/.5);c.save();c.lineCap='round';
  if(kind==='stone'){
    if(flight<1){const x=from.x+(to.x-from.x)*flight,y=from.y+(to.y-from.y)*flight-45*Math.sin(flight*Math.PI);
      c.strokeStyle='#B2A48D66';c.lineWidth=3;c.beginPath();c.moveTo(x-8,y-5);c.lineTo(x,y);c.stroke();c.fillStyle='#5F605B';c.strokeStyle='#CABFA4';c.lineWidth=1.2;c.beginPath();c.moveTo(x-5,y-3);c.lineTo(x+1,y-6);c.lineTo(x+6,y);c.lineTo(x+3,y+5);c.lineTo(x-4,y+4);c.closePath();c.fill();c.stroke();
    }else {const q=(t-.5)*2;c.globalAlpha*=Math.max(0,1-q);for(let i=0;i<7;i++){const a=i*2.399,r=5+q*20;c.fillStyle=i%2?'#9F8D70':'#675F50';c.beginPath();c.ellipse(to.x+Math.cos(a)*r,to.y+Math.sin(a)*r*.5,3+q*3,2+q,0,0,Math.PI*2);c.fill();}c.strokeStyle='#DFCAA1';c.lineWidth=2;c.beginPath();c.moveTo(to.x-9,to.y+4);c.lineTo(to.x-3,to.y);c.lineTo(to.x+3,to.y+5);c.lineTo(to.x+10,to.y);c.stroke();}
  }else{
    const head={x:from.x+(to.x-from.x)*flight,y:from.y+(to.y-from.y)*flight};
    if(flight<1){c.strokeStyle='#9C481A77';c.lineWidth=6;c.beginPath();c.moveTo(head.x-(to.x-from.x)*.12,head.y-(to.y-from.y)*.12);c.lineTo(head.x,head.y);c.stroke();c.strokeStyle='#F0BC64';c.lineWidth=2;c.stroke();}
    const fade=t<.5?1:Math.max(0,(1-t)*2);c.globalAlpha*=fade;
    for(let i=0;i<5;i++){const x=head.x+(i-2)*6,y=head.y+Math.sin(i*2)*5,h=10+(i%3)*4+(reduced?0:Math.sin(age/70+i)*3);c.fillStyle=i%2?'#E7A043':'#B95025';c.beginPath();c.moveTo(x-4,y+3);c.quadraticCurveTo(x-7,y-4,x+1,y-h);c.quadraticCurveTo(x+1,y-4,x+5,y-7);c.quadraticCurveTo(x+7,y+2,x,y+4);c.fill();}
  }c.restore();
}

export function drawArrowRain(c:CanvasRenderingContext2D,from:Point,to:Point,age:number,reduced:boolean):void {
  if(age<0||age>=1100||![from.x,from.y,to.x,to.y,age].every(Number.isFinite))return;
  c.save();c.lineCap='round';
  for(let i=0;i<7;i++){const t=reduced?.84:Math.max(0,Math.min(1,(age-i*45)/480));if(!t)continue;
    const x=from.x+(to.x-from.x)*t+(i-3)*3*t,y=from.y+(to.y-from.y)*t-38*Math.sin(t*Math.PI)+(i%3)*3;
    c.globalAlpha=reduced?1:Math.min(1,(1100-age)/200);c.strokeStyle='#342D24';c.lineWidth=2;c.beginPath();c.moveTo(x-5,y-10);c.lineTo(x+2,y+5);c.stroke();c.strokeStyle='#D9C7A0';c.lineWidth=.8;c.beginPath();c.moveTo(x-4,y-10);c.lineTo(x+3,y+5);c.moveTo(x-1,y+2);c.lineTo(x+3,y+5);c.lineTo(x+3,y);c.stroke();
  }c.restore();
}
