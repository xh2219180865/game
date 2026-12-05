import { CITY_ABILITIES } from '../core/city-abilities.ts';
import type { Battle, BattleEvent, Camp, CityAbility, Point } from '../core/types.ts';
import { drawIdentityGlyph } from './city-identity.ts';

/** Physical ability fittings; all animation reads state without advancing the simulation. */
export function drawCityFitting(c:CanvasRenderingContext2D,p:Point,camp:Camp,scale:number,clock:number,reduced:boolean,activityAge=-1):void{
  if(!camp.ability||![p.x,p.y,scale,clock].every(Number.isFinite)||scale<=0)return;
  c.save();c.translate(p.x,p.y);c.scale(Math.max(.72,scale),Math.max(.72,scale));c.lineCap='round';c.lineJoin='round';
  const face=(color:string,points:number[][])=>{
    const lo=Math.min(...points.map(p=>p[1]!)),hi=Math.max(...points.map(p=>p[1]!)),left=Math.min(...points.map(p=>p[0]!)),right=Math.max(...points.map(p=>p[0]!));
    const shade=c.createLinearGradient(left,lo,right,hi+1);shade.addColorStop(0,color);const rgb=[1,3,5].map(i=>Math.round(parseInt(color.slice(i,i+2),16)*.72).toString(16).padStart(2,'0'));shade.addColorStop(1,'#'+rgb.join(''));
    c.fillStyle=shade;c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x!,y!):c.moveTo(x!,y!));c.closePath();c.fill();
    c.strokeStyle='#382F2555';c.lineWidth=.65;c.stroke();c.save();c.clip();
    for(let i=0;i<14;i++){const x=left+(right-left)*((i*7%17)/17),y=lo+(hi-lo)*((i*11%19)/19);c.strokeStyle=i%2?'#D4C5A021':'#30271F2B';c.lineWidth=.5;c.beginPath();c.moveTo(x,y);c.lineTo(x+2+i%3,y-.4);c.stroke();}c.restore();
  };
  const line=(color:string,w:number,points:number[][])=>{c.strokeStyle=color;c.lineWidth=w;c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x!,y!):c.moveTo(x!,y!));c.stroke();};
  const oval=(color:string,x:number,y:number,rx:number,ry:number)=>{c.fillStyle=color;c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);c.fill();};
  const shadow=(x:number,y:number,rx:number,ry:number)=>oval('#30291C40',x,y,rx,ry);
  const sack=(x:number,y:number)=>{oval('#44382640',x+1,y+5,5,2);oval('#9F8A5E',x,y,4.5,6);line('#C5AD7B',.8,[[x-2,y-4],[x+2,y-4]]);line('#76623F',.6,[[x,y-3],[x-1,y+3]]);};
  if(camp.ability==='wood'||(camp.rampartUntil??0)>clock){
    for(const side of [-1,1]){
      for(let i=0;i<5;i++){const x=side*(19+i*4),y=13-i*1.5;shadow(x,y+3,3,2);face(i%2?'#806343':'#6D533A',[[x-2,y+3],[x-2,y-13],[x,y-17],[x+2,y-13],[x+2,y+3]]);line('#B19365',.7,[[x-1,y-12],[x-1,y+1]]);}
      line('#4C3D2B',2,[[side*18,9],[side*37,3]]);line('#AE8C5C',.8,[[side*18,8],[side*37,2]]);
    }
    if(camp.ability==='wood'){c.restore();return;}
  }
  // Keep the engine within the city shoulder, above road entry and the number plaque.
  c.translate(camp.ability==='stone'?-23:-28,camp.ability==='stone'?-5:5);c.scale(camp.ability==='stone'?.76:.9,camp.ability==='stone'?.76:.9);shadow(0,10,19,6);
  if(camp.ability==='tower'){
    // Timber watch platform: roof, cross-braced legs and a visible mounted bow.
    for(const x of [-8,7]){face('#58452E',[[x,-18],[x+3,-19],[x+3,13],[x,15]]);line('#9C8058',1,[[x,-16],[x,12]]);}
    line('#725837',2,[[-7,-9],[9,10]]);line('#9F8156',1.5,[[8,-9],[-7,10]]);
    face('#856943',[[-13,-17],[4,-22],[14,-17],[-3,-12]]);face('#4A3A29',[[-13,-17],[-3,-12],[-3,-8],[-13,-13]]);
    face('#68766B',[[-15,-28],[-3,-36],[15,-28],[1,-22]]);face('#3F4D43',[[1,-22],[15,-28],[15,-25],[1,-19]]);
    line('#ACAD89',1,[[-15,-28],[-3,-36],[15,-28]]);for(let i=0;i<4;i++)line('#85917A',.6,[[-10+i*5,-29],[i*5-1,-24]]);
    line('#4B3825',3,[[-2,-15],[15,-20]]);line('#D1B887',.8,[[-2,-16],[15,-21]]);line('#6C5234',2,[[10,-26],[15,-20],[12,-13]]);
  }else if(camp.ability==='stone'){
    face('#725334',[[-15,8],[10,5],[16,10],[-8,14]]);
    for(const x of [-11,10]){oval('#40362A',x,12,4,4);oval('#91724A',x,12,2.5,2.5);}
    line('#503C27',4,[[-10,7],[-1,-13],[9,8]]);line('#A28657',2,[[-10,6],[-1,-14],[9,7]]);
    line('#60452C',5,[[-12,0],[12,-29]]);line('#C0A174',1,[[-13,-1],[11,-30]]);
    face('#6C6656',[[-16,-3],[-9,-5],[-6,2],[-13,5]]);face('#96917B',[[-16,-3],[-9,-5],[-8,-1],[-14,1]]);
    line('#A89369',.8,[[12,-29],[17,-13],[10,-11]]);oval('#6E6C5B',14,-11,5,3);
    for(const [x,y]of [[-15,14],[-20,12],[-18,17]]){oval('#6B6857',x!,y!,3,2.5);line('#A59B7D',.7,[[x!-2,y!-1],[x!+1,y!-2]]);}
  }else if(camp.ability==='grain'){
    face('#806644',[[-13,-6],[4,-11],[15,-5],[-2,1]]);face('#685032',[[-13,-6],[-2,1],[-2,14],[-13,7]]);face('#8C704A',[[-2,1],[15,-5],[15,9],[-2,14]]);
    for(let i=0;i<5;i++)line('#665034',.8,[[-1+i*3,1-i*.9],[-1+i*3,11-i*.9]]);
    face('#84704D',[[-16,-8],[1,-18],[18,-8],[-1,0]]);line('#B09A70',1,[[-16,-8],[1,-18],[18,-8]]);
    for(let i=0;i<6;i++)line(i%2?'#9D885F':'#756442',.8,[[-10+i*4,-10-i*.2],[-5+i*4,-4-i*.6]]);
    sack(-10,13);sack(-17,10);sack(-16,17);
  }else if(camp.ability==='drum'){
    line('#4E3A27',3,[[-11,13],[-6,-12],[7,-12],[13,12]]);line('#A18455',1,[[-11,12],[-6,-13],[7,-13]]);
    face('#803D2A',[[-10,-5],[9,-8],[10,4],[-8,8]]);oval('#BAA274',0,-6,11,7);oval('#D0BC8B',0,-7,8.5,5);
    for(let i=0;i<7;i++){const a=i*Math.PI*2/7;oval('#725639',Math.cos(a)*9,-6+Math.sin(a)*5.5,.7,.7);}
    const lift=!reduced&&camp.owner&&camp.feintUntil<=clock&&activityAge>=0&&activityAge<900?Math.sin(Math.min(1,activityAge/230)*Math.PI)*7:0;
    line('#C3A26C',1,[[-7,1],[-5,6],[-1,1],[3,5],[7,-1]]);line('#59422D',2,[[-12,-9],[-4,-14-lift]]);line('#A58B5F',1,[[7,-12],[14,-17+lift]]);
  }else if(camp.ability==='fire'){
    // A dark iron basin and oil jars stay identifiable even when unoccupied.
    for(const x of [-8,7])line('#514534',2,[[x,2],[x+2,13]]);
    oval('#514536',0,4,13,6);face('#65533B',[[-13,3],[-8,10],[7,11],[13,3]]);oval('#A48656',0,2,13,5);oval('#302B23',0,1,10,3.5);
    for(const x of [-15,13]){oval('#806040',x,11,5,7);oval('#A18154',x,5,3,2);oval('#3B3024',x,4.5,2,1);}
    // A pilot flame identifies neutral oil fittings; it does not represent a weapon hit.
    const suppressed=camp.feintUntil>clock,time=reduced?0:clock;
    const glow=c.createRadialGradient(0,-5,1,0,-5,22);glow.addColorStop(0,suppressed?'#E778181B':'#FF8B253B');glow.addColorStop(1,'#FF8B2500');
    c.fillStyle=glow;c.beginPath();c.arc(0,-5,22,0,Math.PI*2);c.fill();
    // Low-opacity soot and layered translucent flame share the card artwork's ember palette.
    for(let i=0;i<2;i++){
      const t=reduced?.45:(time/2200+i*.5)%1,x=-3+i*5+t*4,y=-13-t*17;
      const smoke=c.createRadialGradient(x,y,0,x,y,4+t*3);smoke.addColorStop(0,'#51463B18');smoke.addColorStop(1,'#51463B00');
      c.fillStyle=smoke;c.beginPath();c.ellipse(x,y,4+t*3,6+t*3,.2,0,Math.PI*2);c.fill();
    }
    for(let i=0;i<3;i++){
      const x=(i-1)*4.4,h=(i===1?18:12)*(suppressed?.45:1)+(reduced?0:Math.sin(time/150+i)*1.2),sway=reduced?0:Math.sin(time/210+i)*1.5;
      const flame=c.createLinearGradient(x,2,x,-h);flame.addColorStop(0,'#8E3521C4');flame.addColorStop(.35,'#D86B2BD9');flame.addColorStop(.7,'#E99A49BB');flame.addColorStop(1,'#B64C2520');
      c.fillStyle=flame;c.beginPath();c.moveTo(x-4,2);c.bezierCurveTo(x-7,-3,x-1+sway,-h*.55,x+sway,-h);c.bezierCurveTo(x+5+sway,-h*.6,x+1,-h*.45,x+4,-h*.25);c.quadraticCurveTo(x+6,0,x+2,2);c.closePath();c.fill();
      const core=c.createLinearGradient(x,2,x,-h*.65);core.addColorStop(0,'#EDAF5BC9');core.addColorStop(.45,'#E8C68DB0');core.addColorStop(1,'#EBAF6320');
      c.fillStyle=core;c.beginPath();c.moveTo(x-1.7,1);c.quadraticCurveTo(x-3,-3,x+sway,-h*.65);c.quadraticCurveTo(x+1,-h*.25,x+2,1);c.closePath();c.fill();
    }
    if(!suppressed)for(let i=0;i<2;i++){const t=reduced?.35:(time/1700+i*.5)%1;c.save();c.globalAlpha*=.65*(1-t);oval('#DDA45F',-5+i*9+Math.sin(t*4+i)*2,-10-t*17,.65,.9);c.restore();}


  }
  c.restore();
}

export function drawCityAbilityBadge(c:CanvasRenderingContext2D,p:Point,ability:CityAbility,suppressed=false):void {
  const info=CITY_ABILITIES[ability];if(!info||![p.x,p.y].every(Number.isFinite))return;
  c.save();c.translate(p.x,p.y);c.fillStyle='#231D17ED';c.strokeStyle=suppressed?'#7B7468':info.color;c.lineWidth=1;
  c.beginPath();c.moveTo(-10,-10);c.lineTo(10,-10);c.lineTo(10,7);c.lineTo(0,11);c.lineTo(-10,7);c.closePath();c.fill();c.stroke();
  c.strokeStyle=suppressed?'#A49784':'#F1DFC0';c.fillStyle=c.strokeStyle;drawIdentityGlyph(c,ability);
  if(suppressed){c.strokeStyle='#B86B45';c.beginPath();c.moveTo(-7,7);c.lineTo(7,-7);c.stroke();}c.restore();
}

/** Committed hits only: the flight explains a hit already resolved by the rules. */
export function drawCityWeaponHit(c:CanvasRenderingContext2D,from:Point,to:Point,kind:'tower'|'stone'|'fire',age:number,reduced:boolean,scale=1):void {
  const duration=kind==='tower'?700:kind==='stone'?850:750;
  if(![from.x,from.y,to.x,to.y,age,scale].every(Number.isFinite)||scale<=0||age<0||age>=duration)return;
  const t=reduced?.7:age/duration,flight=Math.min(1,t/.55);
  // Launch from the physical fitting, not from the centre of the troop-count badge.
  const k=Math.max(.72,scale);
  const sx=from.x+(kind==='stone'?-23+12*.76:kind==='tower'?-28+15*.9:-28)*k;
  const sy=from.y+(kind==='stone'?-5-29*.76:kind==='tower'?5-20*.9:5-8*.9)*k;
  const dx=to.x-sx,dy=to.y-sy,length=Math.hypot(dx,dy)||1;
  const x=sx+dx*flight,y=sy+dy*flight-(kind==='stone'?40:kind==='fire'?16:5)*Math.sin(flight*Math.PI);
  c.save();c.lineCap='round';
  if(flight<1){
    // Subtle dark underlay keeps the arrow/ember legible against pale roads.
    if(kind==='tower'){
      const ux=dx/length,uy=dy/length;
      c.strokeStyle='#382D22';c.lineWidth=2.6;c.beginPath();c.moveTo(x-ux*16,y-uy*16);c.lineTo(x,y);c.stroke();
      c.strokeStyle='#C6AD7F';c.lineWidth=1;c.beginPath();c.moveTo(x-ux*16,y-uy*16);c.lineTo(x,y);c.moveTo(x-ux*4-uy*2,y-uy*4+ux*2);c.lineTo(x,y);c.lineTo(x-ux*4+uy*2,y-uy*4-ux*2);c.stroke();
    }else if(kind==='stone'){
      c.strokeStyle='#A5947466';c.lineWidth=2;c.beginPath();c.moveTo(x-dx/length*10,y-dy/length*10);c.lineTo(x,y);c.stroke();
      c.fillStyle='#625E50';c.strokeStyle='#C1AF8B';c.lineWidth=1;c.beginPath();c.moveTo(x-4,y-3);c.lineTo(x+1,y-5);c.lineTo(x+5,y);c.lineTo(x+2,y+4);c.lineTo(x-4,y+3);c.closePath();c.fill();c.stroke();
    }else{
      for(let i=0;i<3;i++){c.fillStyle=i?'#86634B88':'#B87C48';c.beginPath();c.ellipse(x-dx/length*i*5,y-dy/length*i*5,3-i*.5,2,Math.atan2(dy,dx),0,Math.PI*2);c.fill();}
    }
  }else{
    const q=reduced?.4:(t-.55)/.45;c.globalAlpha*=reduced?.8:1-q;
    // Earth, soot and short ember flecks; no stylized flame outline or bright ring.
    if(kind==='fire'){c.fillStyle='#49362666';c.beginPath();c.ellipse(to.x,to.y+2,13+q*5,4+q*2,0,0,Math.PI*2);c.fill();}
    if(kind==='tower'){c.strokeStyle='#493B28';c.lineWidth=2.4;c.beginPath();c.moveTo(to.x-6,to.y-9);c.lineTo(to.x+2,to.y+2);c.stroke();c.strokeStyle='#BEA57C';c.lineWidth=.8;c.stroke();}
    const n=kind==='stone'||kind==='fire'?5:3;
    for(let i=0;i<n;i++){
      const a=i*2.399,r=4+q*(kind==='stone'?17:11),px=to.x+Math.cos(a)*r,py=to.y+Math.sin(a)*r*.5-q*4;
      c.fillStyle=kind==='fire'?(i===0?'#AE7547':'#77655299'):(i%2?'#A18D6B':'#70634F');
      c.beginPath();c.ellipse(px,py,kind==='tower'?1.8:3+q*2,kind==='tower'?1:2+q,0,0,Math.PI*2);c.fill();
    }
    if(kind==='fire'){c.strokeStyle='#C69B61';c.lineWidth=1;for(let i=0;i<3;i++){const px=to.x+(i-1)*6;c.beginPath();c.moveTo(px,to.y-2);c.lineTo(px+1,to.y-6-q*7);c.stroke();}}
  }
  c.restore();
}

type PassiveAbility='grain'|'wood'|'drum';
type AbilityPulse={kind:PassiveAbility;at:number;owner:Camp['owner']};
/** Bounded, transient view state. Production is throttled; restore never replays feedback. */
export class CityAbilityFeedback {
  private pulses=new Map<string,AbilityPulse>();
  private grainAt=new Map<string,number>();
  private seen=0;
  reset():void{this.pulses.clear();this.grainAt.clear();this.seen=0;}
  consume(b:Battle,events:readonly BattleEvent[]):void{
    if(b.ruleRevision!=='1.8')return;
    for(const e of events){
      if(e.id<=this.seen)continue;this.seen=e.id;
      const kind=e.ability;
      if(kind!=='grain'&&kind!=='wood'&&kind!=='drum'||b.gameMs-e.atMs>=900||e.atMs>b.gameMs)continue;
      if(kind==='grain'&&(e.type!=='production'||!(e.amount!>0))||kind==='drum'&&e.type!=='dispatch'||kind==='wood'&&!['arrival','garrison-loss'].includes(e.type))continue;
      const id=kind==='drum'?e.sourceId:e.targetId,c=b.camps.find(c=>c.id===id);
      if(!c?.owner||c.ability!==kind||c.feintUntil>b.gameMs||events.some(x=>x.type==='capture'&&x.targetId===id&&x.atMs>=e.atMs))continue;
      if(kind==='grain'){if(e.atMs-(this.grainAt.get(c.id)??-Infinity)<2400)continue;this.grainAt.set(c.id,e.atMs);}
      this.pulses.set(c.id,{kind,at:e.atMs,owner:c.owner});
    }
  }
  frame(c:Camp,now:number):AbilityPulse|undefined{
    const p=this.pulses.get(c.id);
    if(!p||now<p.at||now-p.at>=900||p.owner!==c.owner||p.kind!==c.ability||c.feintUntil>now||p.kind==='wood'&&(c.rampartUntil??0)>now)return;
    return p;
  }
}

export function drawCityAbilityPulse(c:CanvasRenderingContext2D,p:Point,kind:PassiveAbility,age:number,reduced:boolean,scale=1):void{
  if(![p.x,p.y,age,scale].every(Number.isFinite)||age<0||age>=900||scale<=0)return;
  const t=reduced?.35:age/900;
  c.save();c.translate(p.x,p.y);c.scale(Math.max(.65,Math.min(1.15,scale)),Math.max(.65,Math.min(1.15,scale)));
  c.globalAlpha*=reduced?.75:Math.min(1,age/80)*(1-t);c.lineCap='round';
  if(kind==='wood'){
    // Brief highlights on the existing palisade, interrupted at the gate/count badge.
    c.strokeStyle='#C1A375';c.lineWidth=1.2;
    for(const x of [-29,-22,22,29]){c.beginPath();c.moveTo(x,19);c.lineTo(x,8);c.stroke();}
    c.fillStyle='#9B8462';for(let i=0;i<3;i++){const x=-27+i*5-t*7,y=17-t*(5+i*3);c.fillRect(x,y,2,1.5);}
  }else{
    const x=-25,y=kind==='grain'?10:3;c.strokeStyle='#C5AC79';c.lineWidth=1.2;
    for(let i=0;i<3;i++){const px=x+(i-1)*5,py=y-t*(10+i*2);c.beginPath();c.moveTo(px-1,py+2);c.lineTo(px+1,py-2);c.stroke();}
    if(kind==='grain'){
      // One sack moves from the existing stores toward the gate; no extra troop or number is implied.
      const sx=-27+t*15,sy=12-Math.sin(t*Math.PI)*3;
      c.fillStyle='#B09A70';c.strokeStyle='#675239';c.lineWidth=1;c.beginPath();c.ellipse(sx,sy,4.5,6,-.2,0,Math.PI*2);c.fill();c.stroke();
      c.strokeStyle='#D0B987';c.beginPath();c.moveTo(sx-2,sy-4);c.lineTo(sx+2,sy-4);c.stroke();
    }
    if(kind==='drum'){c.strokeStyle='#D0B382';c.lineWidth=1.5;c.beginPath();c.ellipse(x,-5,8,3.5,0,0,Math.PI*2);c.stroke();}
  }
  c.restore();
}

export function drawArrowRain(c:CanvasRenderingContext2D,from:Point,to:Point,age:number,reduced:boolean):void {
  if(age<0||age>=1100||![from.x,from.y,to.x,to.y,age].every(Number.isFinite))return;
  c.save();c.lineCap='round';
  for(let i=0;i<7;i++){const t=reduced?.84:Math.max(0,Math.min(1,(age-i*45)/480));if(!t)continue;
    const x=from.x+(to.x-from.x)*t+(i-3)*3*t,y=from.y+(to.y-from.y)*t-38*Math.sin(t*Math.PI)+(i%3)*3;
    c.globalAlpha=reduced?1:Math.min(1,(1100-age)/200);c.strokeStyle='#342D24';c.lineWidth=2;c.beginPath();c.moveTo(x-5,y-10);c.lineTo(x+2,y+5);c.stroke();c.strokeStyle='#D9C7A0';c.lineWidth=.8;c.beginPath();c.moveTo(x-4,y-10);c.lineTo(x+3,y+5);c.moveTo(x-1,y+2);c.lineTo(x+3,y+5);c.lineTo(x+3,y);c.stroke();
  }c.restore();
}
