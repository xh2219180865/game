import type { Battle, BattleEvent, Camp, Point } from '../core/types.ts';
import { FIRE_OIL } from '../core/city-abilities.ts';
import { CITY_FLIGHT_MS, CITY_HIT_MS } from './vfx-budget.ts';
import { drawFlightArrow } from './cross-screen-feedback.ts';
import { CITY_FITTINGS } from './camp-architecture.ts';
import { drawCityAbilityBadge, drawGarrisonShadow } from './city-identity.ts';
import { drawCityAttachment,drawArt,hasPreviewArt } from './assets.ts';
export { drawCityAbilityBadge };

export function drawCityFitting(c:CanvasRenderingContext2D,p:Point,camp:Pick<Camp,'tier'|'ability'|'feintUntil'|'rampartUntil'>,scale:number,clock:number,reduced:boolean,firing=false):void{
  const {ability,tier}=camp;
  if(!ability||![p.x,p.y,scale,clock].every(Number.isFinite)||scale<=0)return;
  const {x,y,size}=CITY_FITTINGS[tier][ability];
  c.save();c.translate(p.x,p.y);c.scale(scale,scale);
  const opacity=c.globalAlpha;
  if(camp.feintUntil>clock)c.globalAlpha*=.32;
  else if(ability==='wood'&&(camp.rampartUntil??0)>clock)c.globalAlpha*=.85;
  if(hasPreviewArt(ability)){
    drawCityAttachment(c,ability,x,y+size/2,size);c.restore();return;
  }
  const side=Math.abs(x),width=(ability==='wood'?size:ability==='grain'?size*1.28:ability==='stone'?size*1.30:ability==='fire'?size*.88:size*1.08);
  const h=ability==='tower'?size*1.28:ability==='wood'?size*.38:width;
  const bottom=ability==='wood'?22:20;
  const art=ability==='stone'?(firing&&!reduced?'stone-high':'stone-low'):`prop-${ability}` as const;
  if(!drawArt(c,art,x-width/2,bottom-h,width,h,'bottom')){
    drawCityAttachment(c,ability,x,y+size/2,size);c.restore();return;
  }
  if(ability==='fire'){
    drawArt(c,art,side-width/2,bottom-h,width,h,'bottom');
    if(!reduced)for(const dx of [-side,side]){
      const t=(clock/1100+(dx>0?.5:0))%1;
      c.save();c.globalAlpha*=.42*(1-t);c.fillStyle='#291F17';
      c.beginPath();c.arc(dx+3*t,bottom-h-8*t,1.5+2*t,0,2*Math.PI);c.fill();c.restore();
    }
  }
  // Anchor the bottom edge of each painted fitting, even while its effect is suppressed.
  c.globalAlpha=opacity*.68;
  const radius=width*(ability==='tower'?.36:ability==='wood'?.4:.53);
  drawGarrisonShadow(c,x,bottom,radius);
  if(ability==='fire')drawGarrisonShadow(c,side,bottom,radius);
  c.restore();
}

/** Committed hits only: the flight explains a hit already resolved by the rules. */
export function drawCityWeaponHit(c:CanvasRenderingContext2D,from:Point,to:Point,kind:'tower'|'stone'|'fire',age:number,reduced:boolean,scale=1):void {
  const duration=CITY_HIT_MS[kind],flight=CITY_FLIGHT_MS[kind];
  if(![from.x,from.y,to.x,to.y,age,scale].every(Number.isFinite)||scale<=0||age<0||age>=duration)return;
  const f=reduced||!flight?1:Math.min(1,age/flight),sx=from.x,sy=from.y,dx=to.x-sx,dy=to.y-sy;
  const lift=(kind==='stone'?52:23)*scale;
  const x=sx+dx*f,ground=sy+dy*f,y=ground-4*lift*f*(1-f);
  c.save();c.lineCap='round';
  if(kind==='fire'){
    const q=reduced?.35:age/duration,r=FIRE_OIL.radius*scale;
    c.globalAlpha*=1-q;c.strokeStyle='#A84D2A';c.lineWidth=1.8;
    c.beginPath();c.ellipse(to.x,to.y,r,r,0,0,Math.PI*2);c.fillStyle='#94342248';c.fill();c.stroke();
    c.strokeStyle='#DCAE6E';c.lineWidth=1.2;
    c.beginPath();c.ellipse(to.x,to.y,r*(.45+.55*q),r*(.25+.45*q),0,0,Math.PI*2);c.stroke();
  }else if(f<1){
    if(kind==='stone'){
      c.fillStyle='#231d1655';c.beginPath();c.ellipse(x,ground+3,5+f*2,2.5,0,0,Math.PI*2);c.fill();
      const tail=Math.max(0,f-.1);
      c.strokeStyle='#CCAF805F';c.lineWidth=2.6;c.beginPath();
      c.moveTo(sx+tail*dx,sy+tail*dy-4*lift*tail*(1-tail));
      c.quadraticCurveTo(sx+(tail+f)*dx/2,sy+(tail+f)*dy/2-2*lift*(tail+f-2*tail*f),x,y);c.stroke();
      c.fillStyle='#B8A48A';c.strokeStyle='#432F22';c.lineWidth=1.5;
      c.beginPath();c.arc(x,y,4*scale,0,Math.PI*2);c.fill();c.stroke();
    }else{
      drawFlightArrow(c,x,y,ground+16*(1-f)*scale,dx,dy-4*lift*(1-2*f),Math.min(22,18*scale));
    }
  }else{
    const q=reduced?.4:(age-flight)/(duration-flight);
    c.globalAlpha*=1-q;c.strokeStyle=kind==='stone'?'#C5A77B':'#DBC18E';c.lineWidth=kind==='stone'?2:1.2;
    c.beginPath();c.ellipse(to.x,to.y+3,(4+q*(kind==='stone'?25:9))*scale,(2+q*(kind==='stone'?12:5))*scale,0,0,Math.PI*2);
    if(kind==='stone'){c.fillStyle='#926F4D70';c.fill();}c.stroke();
    if(kind==='tower'&&!reduced&&q<.4){
      c.globalAlpha*=1-q/.4;
      drawFlightArrow(c,to.x,to.y,to.y,dx,dy+4*lift,14*scale);
    }
  }c.restore();
}

type PassiveAbility='grain'|'wood'|'drum'|'guard';
type AbilityPulse={kind:PassiveAbility;at:number;owner:Camp['owner']};
/** Bounded, transient view state. Production is throttled; restore never replays feedback. */
export class CityAbilityFeedback {
  private pulses=new Map<string,AbilityPulse>();
  private grainAt=new Map<string,number>();
  private seen=0;
  reset():void{this.pulses.clear();this.grainAt.clear();this.seen=0;}
  consume(b:Battle,events:readonly BattleEvent[],reduced=false):void{
    for(const e of events){
      if(e.id<=this.seen||!Number.isFinite(e.atMs)||e.atMs<0||e.atMs>b.gameMs)continue;
      this.seen=e.id;
      if(e.type==='capture'&&e.targetId){this.pulses.delete(e.targetId);this.grainAt.delete(e.targetId);continue;}
      const kind=e.protection??e.ability;
      if(kind!=='grain'&&kind!=='wood'&&kind!=='drum'&&kind!=='guard')continue;
      if(kind==='grain'&&(e.type!=='production'||!(e.amount!>0))||kind==='drum'&&e.type!=='dispatch')continue;
      if((kind==='wood'||kind==='guard')&&(!['arrival','garrison-loss','tower-shot','volley'].includes(e.type)||e.reason==='feint'||e.reason==='barrage'))continue;
      const id=kind==='drum'?e.sourceId:e.targetId,c=b.camps.find(c=>c.id===id);
      if(!c?.owner||(kind==='guard'?c.type!=='fort'||b.engagementVersion!==1:c.ability!==kind||c.feintUntil>b.gameMs))continue;
      const old=this.pulses.get(c.id);
      // A projectile and its aggregate loss share one defence flash, even on a zero-loss hit.
      if(e.type==='garrison-loss'&&old&&old.at>=e.atMs)continue;
      if(kind==='grain'&&old?.kind==='guard'&&e.atMs-old.at<600)continue;
      const delay=!reduced&&(e.ability==='stone'||e.ability==='tower')?CITY_FLIGHT_MS[e.ability]:0;
      if(b.gameMs-e.atMs-delay>=900)continue;
      if(kind==='grain'){if(e.atMs-(this.grainAt.get(c.id)??-Infinity)<2400)continue;this.grainAt.set(c.id,e.atMs);}
      this.pulses.set(c.id,{kind,at:e.atMs+delay,owner:c.owner});
    }
  }
  frame(c:Camp,now:number):AbilityPulse|undefined{
    const p=this.pulses.get(c.id);
    if(!p||now<p.at||now-p.at>=900||p.owner!==c.owner)return;
    if(p.kind==='guard'?c.type!=='fort':p.kind!==c.ability||c.feintUntil>now)return;
    return p;
  }
}

export function drawCityAbilityPulse(c:CanvasRenderingContext2D,p:Point,kind:PassiveAbility,age:number,reduced:boolean,scale=1):void{
  if(![p.x,p.y,age,scale].every(Number.isFinite)||age<0||age>=900||scale<=0)return;
  const t=reduced?.35:age/900;
  c.save();c.translate(p.x,p.y);c.scale(Math.max(.65,Math.min(1.15,scale)),Math.max(.65,Math.min(1.15,scale)));
  c.globalAlpha*=reduced?.85:Math.min(1,(age+35)/80)*(1-t);c.lineCap='round';
  if(kind==='grain'){
    c.shadowColor='#B28542';c.shadowBlur=2;
    c.font='bold 14px sans-serif';c.textAlign='center';c.textBaseline='middle';
    c.fillStyle='#F4DEA3';c.strokeStyle='#503109';c.lineWidth=2.5;
    c.strokeText('+',0,-9-5*t);c.fillText('+',0,-9-5*t);
  }else if(kind==='drum'){
    c.strokeStyle='#DEB670';c.lineWidth=2-1.25*t;
    c.beginPath();c.ellipse(0,4,10+27*t,5+12*t,0,0,Math.PI*2);c.stroke();
  }else{
    const guard=kind==='guard',r=28+6*t;
    c.shadowColor=guard?'#747C85':'#996229';c.shadowBlur=2;
    c.strokeStyle=guard?'#DBD7C6':'#E1BF87';c.lineWidth=2.5-1.2*t;
    c.beginPath();c.ellipse(0,-5,r,guard?r*.82:r*.48,0,.04,Math.PI-.04);c.stroke();
  }
  c.restore();
}

export function drawArrowRain(c:CanvasRenderingContext2D,from:Point,to:Point,age:number,reduced:boolean):void {
  if(age<0||age>=1100||![from.x,from.y,to.x,to.y,age].every(Number.isFinite))return;
  c.save();c.lineCap='round';c.strokeStyle='#ead4a0';c.lineWidth=1.2;
  c.save();c.globalAlpha*=reduced?.5:Math.max(0,1-age/650);c.strokeStyle='#F06748';c.fillStyle='#B7312422';c.lineWidth=2;c.beginPath();c.ellipse(to.x,to.y+5,34,19,0,0,Math.PI*2);c.fill();c.stroke();c.restore();
  for(let i=0;i<(reduced?4:18);i++){
    const t=reduced?.8:Math.max(0,Math.min(1,(age-i*22)/430));if(!t)continue;
    const lx=to.x+(i%6-2.5)*8,ly=to.y+Math.floor(i/6)*6-6;
    const x=lx-50*(1-t),y=ly-90*(1-t);
    if(t<1){c.beginPath();c.moveTo(x-7,y-13);c.lineTo(x,y);c.stroke();}
    else{c.save();c.globalAlpha*=Math.max(0,(1100-age)/900)*.4;c.beginPath();c.ellipse(lx,ly,4+(age%150)/30,2,0,0,Math.PI*2);c.stroke();c.restore();}
  }c.restore();
}
